import { describe, expect, test } from "vitest";
import { PLANS, matchModelRoles, resolvedField } from "../../generated/catalog";
import { planProtocolScore, publicModelIncluded } from "../benchmarks";
import { usageCoverageRows, usageReferenceRows } from "../../application/calculator";
import { pickerState, APP_DEFAULTS } from "../../state/app";
import { createPickerRules, type PickerCriteria } from "./rules";
import { buildPickerRoutes, includedModelFamilies } from "./routes";

function runRoutes(overrides: Partial<PickerCriteria> = {}, onlyPlanId?: string) {
  const criteria = {
    budget: "200",
    region: "cn",
    tool: "any",
    task: "both",
    billing: "M",
    priority: "quota",
    mainland: "all",
    protocol: "deepswe-v1-1",
    ...overrides,
  };
  const rules = createPickerRules(criteria);
  const pool = rules.eligibleProfiles().filter(({ p }) => !onlyPlanId || p.id === onlyPlanId);
  return buildPickerRoutes(pool, criteria, {
    monthlyCNY: rules.pickerMonthlyCNY,
    quote: rules.pickerPaymentQuote,
    priceLine: rules.priceLine,
    ownVendorPlan: rules.ownVendorPlan,
  });
}

describe("evidence-based multi-route picker (Codex #1-#10 acceptance)", () => {
  test.each([
    ["quota", "quota", ["公开评测领先", "低门槛入门"]],
    ["ability", "benchmark", ["公开额度最大", "低门槛入门"]],
    ["price", "value", ["公开评测领先", "公开额度最大"]],
  ] as const)("同一档同时命中三条路线，%s 优先决定主卡，其余依据只出现一次", (priority, kind, extraBadges) => {
    const result = runRoutes({ region: "all", budget: "any", protocol: "deepswe-v1-1", priority }, "plan-0010");
    expect(result.routes).toHaveLength(1);
    expect(result.routes[0]).toMatchObject({ kind, extraBadges, plan: { id: "plan-0010" } });
    expect(result.scoreCount).toBe(1);
    expect(result.quotaCount).toBe(1);
  });

  test("同一组选购规则切换付款方式后重排同厂商同型号的代表档，不改动原候选池", () => {
    const criteria = { ...APP_DEFAULTS.picker, budget: "any", priority: "price", billing: "M" };
    const rules = createPickerRules(criteria);
    const model = rules.eligibleProfiles().find(({ p }) => p.id === "plan-0158")!;
    const tier = (priceM: number, annualTotal: number) => ({
      ...model, p: { ...model.p, priceM, singleMonthPrice: priceM, priceY: annualTotal / 12, annualTotal },
    });
    const monthly = tier(80, 900);
    const yearly = tier(100, 720);
    const pool = [yearly, monthly];
    expect(rules.chooseHardMain(pool)).toBe(monthly);
    criteria.billing = "Y";
    expect(rules.chooseHardMain(pool)).toBe(yearly);
    expect(pool).toEqual([yearly, monthly]);
  });

  test.each(["M", "A", "Y"])("低价优先按整个可购买池的 %s 报价排序，其他偏好不改变资格", billing => {
    const criteria = { budget: "500", region: "cn", tool: "any", task: "both", billing, priority: "price" };
    const rules = createPickerRules(criteria);
    const pool = rules.eligibleProfiles();
    const price = runRoutes(criteria);
    expect(price.poolCount).toBe(pool.length);
    expect(price.routes[0]?.kind).toBe("value");
    expect(rules.pickerMonthlyCNY(price.routes[0]!.plan)).toBe(Math.min(...pool.map(x => rules.pickerMonthlyCNY(x.p))));
    for (const priority of ["quota", "ability"]) {
      const result = runRoutes({ ...criteria, priority });
      expect(result.poolCount).toBe(pool.length);
      expect(result.routes[0]?.kind).toBe(priority === "quota" ? "quota" : "benchmark");
      expect(result.routes.filter(r => [r.badge, ...r.extraBadges].includes("公开额度最大"))).toHaveLength(1);
    }
  });

  test("#3 & #10: cn / ≤¥200 shows distinct evidence routes with flagship quota model and real candidates", () => {
    const res = runRoutes();
    expect(res.poolCount).toBeGreaterThan(10);
    const byKind = new Map(res.routes.map((r) => [r.kind, r]));

    const bench = byKind.get("benchmark");
    expect(bench).toBeTruthy();
    expect(bench!.benchmarkHit).not.toBeNull();
    expect(bench!.benchmarkHit!.row.score).toBeGreaterThan(60);

    const quota = byKind.get("quota");
    expect(quota).toBeTruthy();
    expect(quota!.quotaEvidence).not.toBeNull();
    expect(quota!.plan.id).toBe("plan-0168");
    /* 优先取主力旗舰行 mimo-v2.6-pro (~82M/月)，不拿 Flash (~242M/月) 冒充 */
    expect(quota!.quotaEvidence!.model).toMatch(/pro/i);
    expect(quota!.quotaEvidence!.tokens).toBeGreaterThan(70);
    expect(quota!.quotaEvidence!.tokens).toBeLessThan(120);

    const multi = byKind.get("multi");
    expect(multi).toBeTruthy();
    expect(multi!.families.length).toBeGreaterThanOrEqual(3);
    /* plan-0175 仅记录 API 入口不进候选池 */
    expect(res.routes.some((r) => r.plan.id === "plan-0175")).toBe(false);

    expect(res.apiRef.items.length).toBeGreaterThanOrEqual(1);
    expect(res.apiRef.isFreeBudget).toBe(false);
  });

  test("#1 [P1]: Freebuff free plan excludes removed & paid-only models across recommendations, benchmarks, and families", () => {
    const freebuff = PLANS.find((p) => p.id === "plan-0225")!;
    expect(freebuff).toBeTruthy();
    expect(publicModelIncluded(freebuff, "Gemini 3.8 Flash")).toBe(false);
    expect(publicModelIncluded(freebuff, "GPT-6 Luna")).toBe(false);
    expect(publicModelIncluded(freebuff, "MiMo 2.6 Pro")).toBe(false);
    expect(publicModelIncluded(freebuff, "DeepSeek V4.1 Flash")).toBe(true);
    const hit = planProtocolScore(freebuff, null, "deepswe-v1-1");
    expect(hit?.row.model).not.toBe("gemini-3-8-flash");
    expect(hit?.row.model).not.toBe("gpt-5-6-luna");
    const roles = matchModelRoles(resolvedField(freebuff, "models")).map((r) => r.id);
    expect(roles).not.toContain("gpt-sol");
    expect(roles).not.toContain("mimo-pro");
    expect(roles).not.toContain("gemini-argon");
    const families = includedModelFamilies(freebuff);
    expect(families).not.toContain("MiMo");
    expect(families).not.toContain("Gemini");
    expect(families).toContain("DeepSeek");
  });

  test("MiMo Pro 按官方系数重算，零缓存时 Standard 无法覆盖 40M，不能借用 Flash 额度", () => {
    Object.assign(pickerState, APP_DEFAULTS.picker, { region: "cn", tool: "any", billing: "M" });
    const confirmed = usageCoverageRows(40, { input: "80", cache: "0" }, "mimo-v2.6-pro");
    expect(confirmed.some((r) => r.p.id === "plan-0168")).toBe(false);
    const reference = usageReferenceRows(40, { input: "80", cache: "0" });
    expect(reference.some((r) => r.p.id === "plan-0168")).toBe(false);
    const standard = usageCoverageRows(0, { input: "80", cache: "0" }, "mimo-v2.6-pro").find(r => r.p.id === "plan-0168");
    expect(standard!.c.moLow).toBeCloseTo(11000 / 360, 5);
  });

  test("#6 [P1]: team seat (plan-0171) and India renewal-only (plan-0097) are excluded from all generic pools", () => {
    for (const overrides of [
      { budget: "200", region: "cn" },
      { budget: "any", region: "all" },
      { budget: "0", region: "all" },
    ]) {
      const criteria = { tool: "any", task: "both", billing: "M", priority: "quota", mainland: "all", protocol: "deepswe-v1-1", ...overrides };
      const poolIds = createPickerRules(criteria).eligibleProfiles().map((x) => x.p.id);
      expect(poolIds).not.toContain("plan-0171");
      expect(poolIds).not.toContain("plan-0097");
    }
  });

  test.each(["M", "A", "Y"])("免费 Codex 档即使也是原生对照，也保留首选资格（%s）", billing => {
    const result = runRoutes({ budget: "0", region: "intl", tool: "codex", billing, protocol: "cursorbench-4-1" });
    expect(result.poolCount).toBeGreaterThan(0);
    expect(result.routes[0]!.reference).toBeFalsy();
    expect(result.routes[0]!.plan.priceM).toBe(0);
    expect(new Set(result.routes.map(r => r.plan.id)).size).toBe(result.routes.length);
  });

  test("#7 [P1]: free BYOK tools exclude team/seat entries and flag international fallback under cn", () => {
    const res = runRoutes({ budget: "0", region: "cn" });
    expect(res.apiRef.isFreeBudget).toBe(true);
    expect(res.apiRef.freeByokTools.length).toBeGreaterThan(0);
    for (const tool of res.apiRef.freeByokTools) {
      expect(tool.seat).toBe(false);
      expect(tool.cat).not.toBe("team");
    }
    if (res.apiRef.freeByokTools.every((t) => t.region === "intl")) {
      expect(res.apiRef.freeByokIntlFallback).toBe(true);
    }
    for (const r of res.routes) {
      expect(r.plan.region).toBe("cn");
      expect(r.plan.priceM).toBe(0);
    }
  });

  test("#8 [P2]: region=intl + mainland=usable preserves exact subset distinct from region=all + mainland=usable", () => {
    const intlUsable = runRoutes({ budget: "200", region: "intl", mainland: "usable" });
    const allUsable = runRoutes({ budget: "200", region: "all", mainland: "usable" });
    expect(intlUsable.poolCount).toBeLessThan(allUsable.poolCount);
    for (const r of intlUsable.routes) {
      expect(r.plan.region).toBe("intl");
    }
  });
});
