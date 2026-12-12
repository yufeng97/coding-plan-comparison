import { describe, expect, test } from "vitest";
import { PLANS } from "../generated/catalog";
import { createPickerRules } from "./picker/rules";
import { parseUsageExport } from "./usage-import";
import { isolateUsage, renewalDecision, sharedPoolReview, usageStatement } from "./usage-statement";
import { usageToCalculator } from "./workload";
import { APP_DEFAULTS } from "../state/app";

const pro = "mimo-v2.6-pro", flash = "mimo-v2.6-flash";
const read = (monthly: object[]) => parseUsageExport(JSON.stringify({ monthly }));
const plans = PLANS.filter(p => ["plan-0167", "plan-0168", "plan-0169", "plan-0170"].includes(p.id));
const quote = (billing = "M") => createPickerRules({ ...APP_DEFAULTS.picker, billing }).pickerPaymentQuote;

describe("真实用量的多模型账单", () => {
  test("只接受和父项完全对得上的型号分项，命中输入只计一次", () => {
    const parent = { month: "2026-11", modelsUsed: [pro, flash], inputTokens: 24000000, cachedInputTokens: 22800000, outputTokens: 6000000,
      modelBreakdowns: [
        { modelName: pro, inputTokens: 8000000, cachedInputTokens: 7600000, outputTokens: 2000000 },
        { modelName: flash, inputTokens: 16000000, cachedInputTokens: 15200000, outputTokens: 4000000 },
      ] };
    const usage = read([parent]);
    expect(usage.total).toBe(30000000);
    expect(usage.byModel).toHaveLength(2);
    const bill = usageStatement(usage, 22, "");
    expect(bill.rows[0]!.part.model).toBe(pro);
    expect(bill.subtotal).toBeCloseTo(22.494, 6);
    const review = sharedPoolReview(usage, bill.factor, plans, quote())!;
    expect(review.peak).toBe(2249400000);
    expect(renewalDecision(review, "plan-0168")).toMatchObject({ action: "downgrade", difference: 60 });
    expect(renewalDecision(review, "plan-0167")!.action).toBe("keep");
    for (const mismatch of [{ cachedInputTokens: 0 }, { modelBreakdowns: [] }, { modelBreakdowns: parent.modelBreakdowns.slice(1) }]) {
      const unmatched = read([{ ...parent, ...mismatch }]);
      expect(usageStatement(unmatched, 22, "")).toMatchObject({ priced: 0, unknown: 30000000 });
      expect(sharedPoolReview(unmatched, 1, plans, quote())).toBeNull();
    }
  });

  test("跨月分摊用整批作分母，按消耗峰值选档，不能由月均推出可降档", () => {
    const usage = read([{ month: "2026-10", model: pro, inputTokens: 10000000 }, { month: "2026-11", model: flash, inputTokens: 50000000 }]);
    const bill = usageStatement(usage, 22, "");
    expect(bill).toMatchObject({ subtotal: 80, monthly: 40 });
    const isolated = isolateUsage(usage, bill.rows[0]!.part);
    const values = usageToCalculator(isolated, APP_DEFAULTS.calc);
    expect(Number(values.requests) * Number(values.tokens) * Number(values.days)).toBeCloseTo(25000000, -4);
    const review = sharedPoolReview(usage, bill.factor, plans, quote("Y"))!;
    expect(review).toMatchObject({ average: 4e9, peak: 5e9, best: { plan: { id: "plan-0168" }, quote: { annualNative: 1044 } } });
    expect(renewalDecision(review, "plan-0167")).toMatchObject({ action: "upgrade", difference: -53 });
    expect(renewalDecision(review, "plan-0168")!.action).toBe("keep");
  });

  test("未知版本只显示已匹配小计，未归属用量不能算作免费或覆盖", () => {
    const usage = read([{ month: "2026-11", model: pro, inputTokens: 1e6 }, { month: "2026-11", model: "mimo-v2.6-pro-v3", inputTokens: 2e6 }]);
    expect(usageStatement(usage, 22, "")).toMatchObject({ unknown: 2e6, priced: 1, subtotal: 3 });
    expect(sharedPoolReview(usage, 1, plans, quote())).toBeNull();
    const variant = read([{ month: "2026-11", model: pro + " (other)", inputTokens: 1e6 }]);
    expect(sharedPoolReview(variant, 1, plans, quote())).toBeNull();
  });

  test("按日导入和缺少账期的记录只给估算，不标成完整月报", () => {
    const daily = parseUsageExport(JSON.stringify({ daily: [{ date: "2026-11-01", model: pro, inputTokens: 1e6 }] }));
    expect(usageStatement(daily, 22, "")).toMatchObject({ subtotal: 3, monthly: 66 });
    expect(sharedPoolReview(daily, 22, plans, quote())).toMatchObject({ average: 6.6e9, reliablePeriod: false });
    const missing = read([{ month: "2026-11", model: flash, inputTokens: 1e6 }, { model: flash, inputTokens: 1e6 }]);
    expect(sharedPoolReview(missing, 1, plans, quote())!.reliablePeriod).toBe(false);
  });

  test("极速版只按明确包含它的套餐估量，无法覆盖时不计算节省", () => {
    const speed = (n: number) => read([{ month: "2026-11", model: "mimo-v2.6-pro-ultraspeed", inputTokens: n }]);
    const review = sharedPoolReview(speed(1e6), 1, plans, quote())!;
    expect(review.tiers.map(tier => tier.plan.id)).toEqual(["plan-0169", "plan-0170"]);
    expect(renewalDecision(sharedPoolReview(speed(100e6), 1, plans, quote())!, "plan-0170")).toMatchObject({ action: "over", difference: null });
  });
});
