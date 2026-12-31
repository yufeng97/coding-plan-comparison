
/* 数据语义与审计校验回归：直接载入生产 TypeScript 模块；候选源码经校验器的 source 参数在内存验证。 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { test, vi } from "vitest";
import type { MetricsInput } from "@domain/metrics";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const dataSource = fs.readFileSync(path.join(root, "data/sources/data.js"), "utf8");
interface ValidationOptions { now?: string | number | Date; }
interface ValidationReport { errors: string[]; warns: string[]; notes: string[]; summary: string; }
const { validateData } = createRequire(import.meta.url)("../../scripts/build/validate-data.js") as {
  validateData(options: ValidationOptions & { workspace: string; source: string }): ValidationReport;
};
async function load() {
  vi.resetModules();
  const catalog = await import("../generated/catalog");
  const metrics = await import("@domain/metrics");
  return { ...catalog, ...metrics };
}
type Data = Awaited<ReturnType<typeof load>>;
const near = (actual: unknown, expected: unknown) => {
  assert.ok(typeof actual === "number");
  assert.ok(typeof expected === "number");
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
};
function positive(value: number | null) { assert.ok(value !== null && value > 0); return value; }
function plan(d: Data, vendor: string, name: string) {
  const found = d.PLANS.find((p) => p.vendor === vendor && p.plan === name);
  assert.ok(found, `缺少计划 ${vendor}|${name}`);
  return found;
}
function fixture(overrides: Partial<Plan>): Plan {
  return { id: "fixture", vendor: "Fixture", plan: "Fixture", cat: "official", region: "cn", cur: "CNY", priceM: 1, priceY: null, seat: false, quota: "", models: "", tools: "", note: "", url: "https://example.com", ...overrides };
}
function withPrice(d: Data, m: MetricsInput & { ref?: string | [string, string] } | undefined): MetricsInput {
  assert.ok(m);
  const p = d.findPlanReference(m.ref);
  assert.ok(p, `未解析的价格引用 ${JSON.stringify(m.ref)}`);
  assert.ok(typeof p.priceM === "number");
  return { ...m, priceM: p.priceM, cur: p.cur, windowPeriod: p.windowPeriod };
}
function validateFixture(mutation: string, options: ValidationOptions = {}) {
  const result = validateData({ workspace: root, source: dataSource + "\n;\n" + mutation, ...options });
  return { exitCode: result.errors.length ? 1 : 0, output: [result.summary, ...result.errors, ...result.warns, ...result.notes].join("\n") };
}

test("模拟额度标记只接受布尔值，避免字符串绕过数据口径", () => {
  const invalid = validateFixture('METRICS_RAW[0].referenceOnly = "true";');
  assert.equal(invalid.exitCode, 1);
  assert.match(invalid.output, /referenceOnly 必须为布尔值/);
  assert.equal(validateFixture("METRICS_RAW[0].referenceOnly = true;").exitCode, 0);
});

test("明确目标不邻近时仍解析，保留追加权益和限制", async () => {
  const d = await load();
  const plus = plan(d, "OpenCode (Anomaly/SST)", "OpenCode Go Plus");
  const plusTools = d.resolvedField(plus, "tools");
  assert.match(plusTools, /Claude Code/);
  assert.match(plusTools, /经验证兼容客户端/);
  assert.match(plusTools, /稳定会话标识/);
  assert.doesNotMatch(plusTools, /任意\s*agent\s*可用/);
  assert.match(d.resolvedField(plan(d, "Google", "Google AI Ultra（20x）"), "models"), /Project Genie/);
  assert.match(d.resolvedField(plan(d, "OpenAI", "ChatGPT Pro（$500）"), "models"), /Ultrafast（GPT-6\.2 Astra \/ GPT-6\.2 Sol）/);
  const base = fixture({ vendor: "Fixture", plan: "Starter", models: "Claude Opus / Sonnet" });
  const next = fixture({ vendor: "Fixture", plan: "Pro", models: "同 Starter；不含 Opus" });
  d.PLANS.push(base, next);
  const text = d.resolvedField(next, "models");
  assert.match(text, /不含 Opus/);
  assert.ok(!d.matchModelRoles(text).some((r) => r.id === "claude-opus"));
});

test("JetBrains 个人额度和组织迁移后的共享用量分别解析", async () => {
  const d = await load();
  const quota = (name: string) => d.resolvedField(plan(d, "JetBrains AI", name), "quota");
  assert.match(quota("AI Pro（个人）"), /每30天 10 AI credits/);
  assert.match(quota("AI Pro（个人）"), /BYOK/);
  assert.match(quota("AI Ultimate（个人）"), /每30天 35 AI credits/);
  const organizationPro = quota("AI Pro（商业）");
  assert.match(organizationPro, /每30天 20 credits/);
  assert.match(organizationPro, /组织共享池，管理员分配限额/);
  assert.doesNotMatch(organizationPro, /每30天 (?:10|35|70) /);
  assert.match(quota("AI Ultimate（商业）"), /每30天 70 credits/);
  assert.match(quota("AI Ultimate（商业）"), /组织共享池，管理员分配限额/);
});

test("fieldRefs 双向和自循环安全返回空串", async () => {
  const d = await load();
  const a = fixture({ vendor: "Cycle", plan: "A", models: "同错误目标", fieldRefs: { models: ["Cycle", "B"] } });
  const b = fixture({ vendor: "Cycle", plan: "B", models: "同 A", fieldRefs: { models: ["Cycle", "A"] } });
  d.PLANS.push(a, b);
  assert.equal(d.resolvedField(a, "models"), "");
  a.fieldRefs!.models = ["Cycle", "A"];
  assert.equal(d.resolvedField(a, "models"), "");
});

test("Gemini Pro、连字符 Kimi 为旗舰，轻量变体仍排除", async () => {
  const d = await load();
  for (const name of ["Gemini 3.1 Pro", "Gemini-3.1-Pro", "Kimi-K2.6", "Kimi K2.6", "kimi-k3"]) assert.ok(d.isFlagshipModelName(name), name);
  for (const name of ["Gemini 3.1 Flash", "Kimi-K2.6-mini", "Kimi-K3-Flash"]) assert.equal(d.isFlagshipModelName(name), false, name);
});

test("排行旗舰与帮我选复杂任务共用 MODEL_ROLES，连字符/空格写法一致，口径差异只剩 Sonnet 与上一代主力", async () => {
  const d = await load();
  const ids = (text: string) => d.matchModelRoles(text).map((r) => r.id);
  for (const [text, id] of [["Gemini-3.1-Pro", "gemini-pro"], ["Gemini 3.1 Pro", "gemini-pro"], ["MiMo Pro", "mimo-pro"], ["MiMo V2.5 Pro", "mimo-pro"], ["MiMo-V2.5-Pro", "mimo-pro"],
    ["Doubao Seed 2.0 Pro", "doubao-pro"], ["doubao-seed-2.1-pro", "doubao-pro"], ["Doubao-Seed-Code", "doubao-pro"], ["Step 5 Preview", "step-5"], ["step-5", "step-5"], ["Qwen 3.7 Max", "qwen-max"]]) {
    assert.ok(ids(text).includes(id), `${text} 应匹配 ${id}`);
    assert.ok(d.isFlagshipModelName(text), `${text} 应算排行旗舰`);
  }
  for (const text of ["Step 50", "MiMo Flash", "Seed-2.1-Turbo", "GLM-5.3-Flash"]) assert.equal(ids(text).some((id) => ["step-5", "mimo-pro", "doubao-pro", "glm-5"].includes(id)), false, text);
  /* 真实额度行：两处结论不同的只允许是 Sonnet、Kimi K2.x、GPT-5.x（非轻量、但不是复杂任务首选）。 */
  const rows = [...d.METRICS_RAW, ...d.ESTIMATES].filter((m) => m.model);
  const differs = rows.filter((m) => d.isFlagshipModelName(m.model) !== d.matchModelRoles(m.model).some((r) => r.task === "hard"));
  assert.ok(differs.length > 0);
  for (const m of differs) assert.match(m.model, /sonnet|kimi[\s-]*k2|gpt-5/i, `${m.model} 的口径差异未登记`);
});

const modelRanges: [string, number][] = [["GPT-6 Sol", 150], ["GPT-6.1 Sol", 160]];
for (const [model, upper] of modelRanges) {
  test(model + " Plus 使用条数 × 单次 tokens 派生区间", async () => {
    const d = await load();
    const row = d.ESTIMATES.find((m) => m.plan === "ChatGPT Plus" && m.model === model);
    assert.ok(row);
    assert.equal(row.reqLowPer5h, 15);
    assert.equal(row.reqHighPer5h, upper);
    assert.equal(row.tokensLowPerReq, 20000);
    assert.equal(row.tokensHighPerReq, 40000);
    const c = d.computeMetrics(withPrice(d, row));
    assert.ok(c);
    near(c.fLow, 15 * 20000 / 1e6);
    near(c.fHigh, upper * 40000 / 1e6);
    near(c.wkLowM, 1.5);
    near(c.wkHighM, upper * 40000 * 5 / 1e6);
    near(c.moHigh, positive(c.wkHighM) * 4.33);
  });
}

test("Cursor 用户消费场景不再作为套餐额度，说明保留", async () => {
  const d = await load();
  assert.ok(!d.ESTIMATES.some((m) => m.vendor === "Cursor"));
  assert.ok(d.UNCERTAIN.some((text) => text.includes("Cursor") && text.includes("消费情景") && text.includes("$60–100")));
});

for (const period of ["none", "month"]) {
  test(period + " 不生成5h限制，同时保留月量与成本", async () => {
    const d = await load();
    const input = { priceM: 49, cur: "CNY", creditCNY: 400, apiIn: 1.35, apiOut: 8.1, apiCache: 0.27 };
    const baseline = d.computeMetrics(input);
    const c = d.computeMetrics({ ...input, windowPeriod: period });
    assert.ok(c && baseline);
    for (const key of (["fLow", "fHigh", "val5h", "val5hHi", "r5h", "r5hHi"] as const)) assert.equal(c[key], null, key);
    for (const key of (["moLow", "moHigh", "moMidM", "valMo", "rmo", "costPerM"] as const)) near(c[key], baseline[key]);
  });
}

test("月credits未标周期或周期未知也不生成伪5h上限", async () => {
  const d = await load();
  for (const period of [undefined, "unknown"]) {
    const c = d.computeMetrics({ priceM: 10, cur: "USD", creditUSD: 70, apiIn: 0.15, apiOut: 0.6, apiCache: 0.003, windowPeriod: period });
    assert.ok(c);
    for (const key of (["fLow", "fHigh", "val5h", "val5hHi", "r5h", "r5hHi"] as const)) assert.equal(c[key], null, key);
    positive(c.moMidM); positive(c.costPerM);
  }
});

test("4周订阅保留完整表，排除按月价格图与个人月付推荐", async () => {
  const d = await load();
  const rows = d.PLANS.filter((p) => p.vendor === "AIGoCode");
  assert.equal(rows.length, 3);
  for (const p of rows) {
    assert.equal(d.isFourWeekPlan(p), true);
    assert.equal(d.isPersonalMonthly(p), false);
    assert.equal(d.isOnSalePlan(p), true);
  }
  assert.equal(d.isPersonalMonthly(plan(d, "OpenAI", "ChatGPT Plus")), true);
});

test("真实 Step 月池与 Pro 无5h标记正确", async () => {
  const d = await load();
  const step = d.METRICS_RAW.find((m) => m.vendor === "阶跃星辰 StepFun" && m.model === "step-3.7-flash");
  const c = d.computeMetrics(withPrice(d, step))!;
  assert.equal(c.fLow, null);
  near(c.valMo, 400);
  near(c.priceCNY, 49);
  near(c.rmo, 400 / 49);
  near(c.costPerM, 49 * 1.8792 / 400);
  for (const p of d.PLANS.filter((p) => p.vendor === "OpenAI" && /^ChatGPT Pro/.test(p.plan))) assert.equal(p.windowPeriod, "none");
});

test("MiMo、TokenHub与Canopy真实月额度不输出伪5h，并保留月量与成本", async () => {
  const d = await load();
  const vendors = ["小米 MiMo", "腾讯云 TokenHub", "Canopy Wave"];
  const rows = d.METRICS_RAW.filter((m) => vendors.includes(m.vendor));
  assert.equal(rows.length, 19);
  for (const row of rows) {
    const input = withPrice(d, row);
    assert.equal(input.windowPeriod, "month", String(row.ref));
    const c = d.computeMetrics(input);
    assert.ok(c, String(row.ref));
    for (const field of (["fLow", "fHigh", "val5h", "val5hHi", "r5h", "r5hHi"] as const)) assert.equal(c[field], null, String(row.ref) + " " + field);
    const windows = d.windowTokens(input)!;
    near(c.moLow, windows.moLow);
    positive(c.costPerM); positive(c.valMo); positive(c.rmo);
  }
  const lite = rows.find((m) => m.ref === "plan-0167" && m.model === "mimo-v2.6-flash");
  const c = d.computeMetrics(withPrice(d, lite))!;
  near(c.moLow, 90.070495);
  near(c.costPerM, 39 / 90.070495);
  for (const p of d.PLANS.filter((p) => p.vendor === "小米 MiMo")) assert.equal(p.windowPeriod, "month", p.id);
});

test("credits 面值与API牌价跨币种时先换算，价值列保持标价币种", async () => {
  const d = await load();
  const common = { apiIn: 1, apiOut: 4, apiCache: 0.25 };
  const cny = d.computeMetrics({ ...common, priceM: 10, cur: "CNY", creditUSD: 10 })!;
  near(cny.valMo, 10 * d.RATE_USD_CNY);
  near(cny.moMidM, 10 * d.RATE_USD_CNY / 1.03);
  near(cny.costPerM, 10 / positive(cny.moMidM));
  const usd = d.computeMetrics({ ...common, priceM: 2, cur: "USD", creditCNY: 10 * d.RATE_USD_CNY })!;
  near(usd.valMo, 10);
  near(usd.moMidM, 10 / 1.03);
  near(usd.priceCNY, 2 * d.RATE_USD_CNY);
  near(usd.rmo, 5);
});

test("无效价、额度、缓存价格与不完整区间直接拒绝", async () => {
  const d = await load();
  const base = { priceM: 49, cur: "CNY", creditCNY: 400, apiIn: 1.35, apiOut: 8.1, apiCache: 0.27 };
  for (const field of ["priceM", "creditCNY", "apiIn", "apiOut", "apiCache"]) {
    for (const bad of [NaN, Infinity, -1]) assert.equal(d.computeMetrics({ ...base, [field]: bad }), null, field + "=" + bad);
  }
  assert.equal(d.computeMetrics({ ...base, apiCache: 2 }), null);
  assert.equal(d.computeMetrics({ ...base, apiOut: undefined }), null);
  assert.equal(d.computeMetrics({ ...base, creditUSD: 1 }), null);
  assert.equal(d.windowTokens({ reqLowPer5h: 15, reqHighPer5h: 10, tokensLowPerReq: 20000, tokensHighPerReq: 40000 }), null);
  assert.equal(d.windowTokens({ reqLowPer5h: 15 }), null);
  assert.equal(d.windowTokens({ wkLowM: Infinity }), null);
  assert.equal(d.windowTokens({ reqPer5h: -1 }), null);
});

test("国家限定档默认不满足，印度明确满足；BYOK不计免费推理", async () => {
  const d = await load();
  const start = plan(d, "Cursor", "Start（印度专属，老用户续费）");
  assert.equal(start.windowPeriod, "month");
  assert.equal(d.isPurchaseCountryAllowed(start, undefined), false);
  assert.equal(d.isPurchaseCountryAllowed(start, "US"), false);
  assert.equal(d.isPurchaseCountryAllowed(start, "in"), true);
  assert.equal(d.isPurchaseCountryAllowed(plan(d, "xAI", "X Subscription Premium"), undefined), true);
  assert.equal(d.hasIncludedModelQuota(plan(d, "Kilo Code", "Free（BYOK/零加价）")), false);
  for (const [vendor, name] of [["Zed", "Free"], ["Roo Code（Roomote）", "自托管（开源版）"]]) {
    assert.equal(d.hasIncludedModelQuota(plan(d, vendor, name)), false, vendor);
  }
  const cline = d.findPlanReference("plan-0117");
  const legacyClinePass = d.findPlanReference("plan-0118");
  assert.ok(cline && legacyClinePass);
  assert.equal(d.hasIncludedModelQuota(cline), false);
  assert.equal(d.isRetiredPlan(legacyClinePass), true);
  assert.equal(d.hasIncludedModelQuota(plan(d, "OpenAI", "ChatGPT Plus")), true);
  for (const id of ["plan-0016", "plan-0246"]) {
    assert.equal(d.findPlanReference(id)!.codingSurface, false);
  }
});

test("明确附赠编码工具的计划保持编程入口资格", async () => {
  const d = await load();
  for (const name of ["SuperGrok（老用户续费）", "SuperGrok Plus（老用户续费）", "SuperGrok Heavy", "X Subscription Premium"]) {
    const p = plan(d, "xAI", name);
    assert.equal(p.codingSurface, true, name);
    assert.match(p.tools, /Grok Build/);
    assert.equal(d.hasIncludedModelQuota(p), true);
  }
  const canopy = plan(d, "Canopy Wave", "Coding Plan Pro Bundle");
  assert.equal(canopy.codingSurface, true);
  assert.match(canopy.tools, /Kilo Code.*OpenCode.*Cline.*Roo Code/);
  assert.equal(d.hasIncludedModelQuota(canopy), true);
  assert.notEqual(plan(d, "xAI", "SuperGrok Lite").codingSurface, true);
});

test("Lumo Code 的自备密钥档与内含 API 额度档分开计算", async () => {
  const d = await load();
  for (const name of ["Lumo Free", "Lumo Basic", "Lumo Plus"]) {
    const tier = plan(d, "Proton", name);
    assert.equal(tier.modelAccess, "byok", name);
    assert.equal(d.hasIncludedModelQuota(tier), false, name);
  }
  for (const name of ["Lumo Ultra", "Lumo Professional"]) {
    const tier = plan(d, "Proton", name);
    assert.equal(d.hasIncludedModelQuota(tier), true, name);
    assert.match(tier.quota, /API credits/);
  }
});

test("模型继承展开可检索，局部排除不混淆模型可用性", async () => {
  const d = await load();
  for (const name of ["Pro+", "Max"]) {
    const text = d.resolvedField(plan(d, "GitHub Copilot", name), "models");
    assert.match(text, /Luna/);
    assert.match(text, /Grok/);
    assert.match(text, /Opus/);
  }
  const small = plan(d, "火山引擎方舟（字节）", "方舟 Agent Plan（Small）");
  assert.ok(!d.matchModelRoles(small.models).some((r) => r.id === "kimi-k3"));
  assert.deepEqual(small.modelExcludes, ["Kimi-K3"]);
  assert.ok(small.modelIncludes?.includes("DeepSeek-V4.1-Flash-1214"));
  assert.ok(!small.modelIncludes?.includes("DeepSeek-V4.1-Flash"));
  for (const id of ["plan-0212", "plan-0255", "plan-0256", "plan-0257"]) {
    const tier = d.PLANS.find(p => p.id === id)!;
    // 展示文本也包含排除项，资格应按各档明确列出的模型核对。
    const models = tier.models;
    assert.match(models, /DeepSeek-V4\.1-Flash-Economy/);
    for (const model of ["Doubao-Embedding-Vision", "Doubao-Seed-TTS-2.0", "Doubao-Seed-ASR-2.0"]) {
      assert.ok(models.includes(model), id + " 应包含 " + model);
    }
    const versions = models.split("、").filter(m => m === "DeepSeek-V4.1-Flash" || m === "DeepSeek-V4.1-Flash-1214");
    assert.deepEqual(versions, ["DeepSeek-V4.1-Flash-1214"], id);
    assert.equal(models.includes("Doubao-Seedance"), id === "plan-0256" || id === "plan-0257");
  }
  for (const name of ["SuperGrok（老用户续费）", "SuperGrok Plus（老用户续费）", "X Subscription Plus"]) assert.ok(d.hasOwnClient(plan(d, "xAI", name)));
  const a = fixture({ vendor: "Model Cycle", plan: "A", id: "model-cycle-a", models: "A", modelBaseRef: "model-cycle-b" });
  const b = fixture({ vendor: "Model Cycle", plan: "B", id: "model-cycle-b", models: "B", modelBaseRef: "model-cycle-a" });
  d.PLANS.push(a, b);
  assert.equal(d.resolvedField(a, "models"), "");
});

test("永久 ID 在改名和重排后保持引用与权益继承", async () => {
  const d = await load();
  const original = d.PLANS.find((p) => p.id === "plan-0098");
  assert.ok(original, "Cursor Pro 的永久 ID");
  const inherited = d.PLANS.find((p) => p.fieldRefs?.models === original.id);
  assert.ok(inherited);
  const before = d.resolvedField(inherited, "models");
  original.vendor = "改名厂商";
  original.plan = "改名计划";
  d.PLANS.reverse();
  assert.equal(d.findPlanReference(original.id), original);
  assert.equal(d.resolvedField(inherited, "models"), before);
  assert.equal(d.findPlanReference(["改名厂商", "改名计划"]), original);
  assert.equal(d.findPlanReference("plan-missing"), null);
});

test("所有继承权益在整表更名重排后保持不变", async () => {
  const d = await load();
  const previous = new Map();
  for (const p of d.PLANS) for (const field of (["models", "tools", "quota"] as const)) previous.set(p.id + "|" + field, d.resolvedField(p, field));
  d.PLANS.reverse();
  for (const p of d.PLANS) { p.vendor = "厂商 " + p.id; p.plan = "档位 " + p.id; }
  for (const p of d.PLANS) for (const field of (["models", "tools", "quota"] as const)) assert.equal(d.resolvedField(p, field), previous.get(p.id + "|" + field));
});

test("真实数据校验通过（内存运行）", async () => {
  const result = validateFixture("");
  assert.equal(result.exitCode, 0, result.output);
});

test("讯飞官方请求额度先除模型系数2，异版本牌价代理留在低置信估算", async () => {
  const d = await load();
  assert.equal(d.METRICS_RAW.some(m => m.ref === "plan-0082"), false);
  const rows = d.ESTIMATES.filter(m => m.ref === "plan-0082");
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(row.model, "deepseek-v4-flash");
  assert.deepEqual([row.reqPer5h, row.reqPerWk, row.reqPerMo], [6000 / 2, 45000 / 2, 90000 / 2]);
  assert.equal(row.isEst, true);
  assert.equal(row.confidence, "低");
  assert.match(row.confidenceReason!, /旧版.*未核实/);
  assert.match(row.note, /0\.8.*未折入/);
  assert.match(row.note, /不同版本.*V4\.1/);
  near(row.apiIn, 0.15 * d.RATE_USD_CNY);
  near(row.apiOut, 0.60 * d.RATE_USD_CNY);
  near(row.apiCache, 0.003 * d.RATE_USD_CNY);
  const c = d.computeMetrics(withPrice(d, row));
  assert.ok(c);
  near(c.fLow, 60);
  near(c.wkLowM, 450);
  near(c.moLow, 900);
  near(c.costPerM, 199 / 900);
});
test("ref解析后的牌价数值锚点校验能发现合法数值漂移", async () => {
  const result = validateFixture("METRICS_RAW[0].apiIn=9;");
  assert.equal(result.exitCode, 0, result.output);
  assert.match(result.output, /指标行牌价与 API_PRICES 同厂商同型号条目数值不同/);
});
const invalidFixtures: [string, string, RegExp][] = [
  ["全年金额与折月价冲突", "PLANS.find(p=>p.id==='plan-0002').annualTotal=20;", /annualTotal/],
  ["负自动续费金额", "PLANS.find(p=>p.id==='plan-0157').autoRenewMonthly=-1;", /autoRenewMonthly/],
  ["重复永久ID", "PLANS[1].id=PLANS[0].id;", /重复 id/],
  ["缺失永久ID", "delete PLANS[0].id;", /缺有效永久 id/],
  ["无效ID引用", "METRICS_RAW[0].ref='plan-missing';", /ref 无法解析/],
  ["ref计划与API锚点币种不一致", "PLANS.find(p=>p.id==='plan-0157').cur='USD';", /指标行牌价币种与 API_PRICES/],
  ["原始币种不能覆盖ref计划币种", "PLANS.find(p=>p.id==='plan-0157').cur='USD';METRICS_RAW[0].cur='CNY';", /指标行牌价币种与 API_PRICES/],
  ["NaN 月费", "PLANS.find(p=>p.vendor==='Google'&&p.plan==='Google AI Pro').priceM=NaN;", /priceM 必须为有限非负数/],
  ["Infinity 月费", "PLANS.find(p=>p.vendor==='Google'&&p.plan==='Google AI Pro').priceM=Infinity;", /priceM 必须为有限非负数/],
  ["负月费", "PLANS.find(p=>p.vendor==='Google'&&p.plan==='Google AI Pro').priceM=-1;", /priceM 必须为有限非负数/],
  ["Infinity API 价", "API_PRICES[0].inUSD=Infinity;", /缺有限非负/],
  ["负输出价", "METRICS_RAW[0].apiOut=-1;", /缺完整有限牌价/],
  ["过高缓存价", "METRICS_RAW[0].apiCache=METRICS_RAW[0].apiIn+1;", /缺完整有限牌价/],
  ["倒置官方条数区间", "ESTIMATES.find(m=>m.model==='GPT-6.1 Sol').reqHighPer5h=1;", /区间上下限颠倒/],
  ["用户可见文字含内部字段名", "PLANS.find(p=>p.id==='plan-0149').quota='按席位订阅（priceY=null）';", /内部字段名或开发用语/],
  ["核查说明含开发用语", "PRICE_CHECKS.rows['plan:plan-0002'].reason='确认后 seat 会使其退出 isPersonalMonthly';", /内部字段名或开发用语/],
  ["核查说明含未改写的开发用语", "PRICE_CHECKS.rows['plan:plan-0002'].reason='模型继承改用 fieldRefs 指向 plan-0001';", /内部字段名或开发用语/],
  ["晚于今天的数据版本", "META.updated='2062-10-09';", /META\.updated 2062-10-09 晚于今天/],
  ["晚于今天的逐行核查日期", "PRICE_CHECKS.rows['plan:plan-0002'].checkedAt='2062-10-09';", /核查日期晚于今天/],
  ["sameAs 指向不存在的主条目", "PLANS.find(p=>p.id==='plan-0109').sameAs='plan-9999';", /sameAs 必须指向/],
  ["sameAs 与主条目价格不一致", "PLANS.find(p=>p.id==='plan-0109').priceM=25;", /sameAs 的主条目价格与币种必须相同/],
  ["单月价低于连续包月标价", "PLANS.find(p=>p.id==='plan-0197').singleMonthPrice=5;", /singleMonthPrice/],
  ["非法售罄标记", "PLANS.find(p=>p.id==='plan-0043').availability='maybe';", /availability 只能是 sold-out/],
  ["厂商自估周额度不成对", "delete METRICS_RAW.find(m=>m.ref==='plan-0031'&&m.model==='GLM-5.3').vendorWkHighM;", /vendorWkLowM\/vendorWkHighM/],
];
for (const [label, mutation, expected] of invalidFixtures) {
  test("校验器拒绝 " + label + " fixture", async () => {
    const result = validateFixture(mutation);
    assert.equal(result.exitCode, 1, result.output);
    assert.match(result.output, expected);
  });
}

test("校验器提示已结束的限时活动与复制周额度，Vue 首页日期直接读取版本", async () => {
  // 无年份区间按数据版本当年解释，固定在该年年末复核，避免元旦回到活动开始前。
  const year = Number(/updated: "(\d{4})-/.exec(dataSource)?.[1]);
  const result = validateFixture([
    'META.updated = META.updated.slice(0, 4) + "-12-31";',
    // 校验器仅展示前六个活动。将两个夹具放到最前，避免真套餐的过期活动挤掉断言目标。
    "const promoFixtures = ['plan-0157', 'plan-0066'];",
    "PLANS.sort((a, b) => Number(promoFixtures.includes(b.id)) - Number(promoFixtures.includes(a.id)));",
    "PLANS.find(p=>p.id==='plan-0157').note='双节活动（09-25~10-07）全天按非高峰消耗';",
    "PLANS.find(p=>p.id==='plan-0066').note='截至 2026-10-04 的用量说明';",
    "METRICS_RAW.find(m=>m.ref==='plan-0032'&&m.model==='GLM-5.3').wkLowM=METRICS_RAW.find(m=>m.ref==='plan-0031'&&m.model==='GLM-5.3').wkLowM;",
    "METRICS_RAW.find(m=>m.ref==='plan-0032'&&m.model==='GLM-5.3').wkHighM=METRICS_RAW.find(m=>m.ref==='plan-0031'&&m.model==='GLM-5.3').wkHighM;",
  ].join("\n"), { now: Date.UTC(year, 11, 31) });
  assert.equal(result.exitCode, 0, result.output);
  assert.match(result.output, /已结束的限时活动日期.*plan-0157（09-25~10-07）/);
  assert.doesNotMatch(result.output, /plan-0066（至/, "「截至」是时点说明，不是活动截止");
  assert.match(result.output, /相同周额度但额度原文不同.*plan-0031.*plan-0032/);
  assert.doesNotMatch(result.output, /#heroDate 的静态日期 .* 不一致/);
  assert.match(fs.readFileSync(path.join(root, 'src/sections/site/SiteHero.vue'), 'utf8'), /id="heroDate">\{\{ META\.updated \}\}/, '首页日期绑定审计版本，无静态日期漂移');
});

test("核查说明改写去掉字段名与「库存」术语，保留真实商品库存的说法", async () => {
  const { displayPriceReason, INTERNAL_TEXT_RE, PRICE_CHECKS } = await load();
  assert.equal(displayPriceReason("官方订阅表未列年付价，保持 priceY=null。"), "官方订阅表未列年付价，保持 年付折月价为空（官方未列）。");
  assert.equal(displayPriceReason("确认美元正常月费与库存相同"), "确认美元正常月费与本站原记录相同");
  assert.equal(displayPriceReason("实际库存及活动以下单页为准"), "实际库存及活动以下单页为准");
  const kiro = displayPriceReason(PRICE_CHECKS.rows["plan:plan-0075"].reason);
  assert.doesNotMatch(kiro, INTERNAL_TEXT_RE);
  assert.ok(kiro.trim().length > 0);
  assert.match(displayPriceReason("月费与库存相同"), /本站原记录/);
  assert.doesNotMatch(displayPriceReason("full seat $40/月；flex seat 无固定费"), INTERNAL_TEXT_RE, "产品席位名称仍可正常显示");
  for (const row of Object.values(PRICE_CHECKS.rows)) assert.doesNotMatch(displayPriceReason(row.reason), INTERNAL_TEXT_RE);
});

test("逐档复核分清促销、团队整包、按席位和仅供体验的免费资格", async () => {
  const d = await load();
  const byId = (id: string) => { const p = d.PLANS.find(row => row.id === id); assert.ok(p); return p; };
  assert.equal(byId("plan-0179").priceM, 39);
  assert.equal(byId("plan-0272").priceM, 100);
  assert.match(byId("plan-0272").note!, /首购 ¥49\.9/);
  assert.equal(byId("plan-0273").seat, false);
  assert.equal(byId("plan-0273").priceM, 80);
  assert.equal(d.isPriceConfirmed(byId("plan-0107")), false);
  assert.match(byId("plan-0120").quota, /取消 10 人上限/);
  for (const id of ["plan-0121", "plan-0122", "plan-0123"]) {
    assert.equal(d.isPriceConfirmed(byId(id)), false, id);
    assert.equal(d.priceCheckOf(byId(id))?.checkedAt, "2026-10-04", id);
  }
  assert.equal(d.isFreeCodingEntry(byId("plan-0150")), false);
  assert.equal(d.isFreeCodingEntry(byId("plan-0266")), true);
  assert.deepEqual(["plan-0278", "plan-0279", "plan-0280", "plan-0281"].map(key => byId(key).priceM), [39, 98, 198, 898]);
  assert.equal(byId("plan-0282").seat, true);
  assert.equal(d.isPersonalMonthly(byId("plan-0282")), false);
  assert.equal(byId("plan-0138").annualTotal, 216);
  assert.equal(byId("plan-0139").annualTotal, 324);
});

test("同一订阅的重复条目、售罄预付包与已停止的 Gemini CLI 免费档不再作为可购或免费入口", async () => {
  const d = await load();
  const byId = (id: string) => { const row = d.PLANS.find((p) => p.id === id); assert.ok(row); return row; };
  for (const id of ["plan-0108", "plan-0109", "plan-0110"]) {
    assert.ok(d.isDuplicateListing(byId(id)), id);
    assert.equal(d.isFreeCodingEntry(byId(id)) || d.isOnSalePlan(byId(id)) || d.isPersonalMonthly(byId(id)) || d.offerable(byId(id)), false, id);
  }
  assert.ok(d.isFreeCodingEntry(byId("plan-0104")) && d.isOnSalePlan(byId("plan-0105")), "Devin Desktop 主条目保留");
  for (const id of ["plan-0043", "plan-0044", "plan-0045", "plan-0264", "plan-0265"]) {
    const pack = byId(id);
    assert.ok(!d.isSoldOut(pack) && d.offerable(pack) && d.isOnSalePlan(pack) && d.isOneTimePlan(pack), id);
    assert.ok(!d.offerable({ ...pack, availability: "sold-out" }));
  }
  assert.equal(byId("plan-0263").priceM, null);
  assert.equal(byId("plan-0263").annualTotal, 2500);
  assert.ok(d.isRetiredPlan(byId("plan-0020")) && !d.isFreeCodingEntry(byId("plan-0020")), "Gemini CLI 个人免费档 2026-06-18 已停止服务");
  assert.equal(byId("plan-0197").singleMonthPrice, null);
});

test("核查日期容差按北京时间跨日，注入无效时间报告校验错误", async () => {
  /* 以数据版本日 U 为基准（数据每天更新，不能写死日历日期）：版本改为 U+1，上海 U-1 23:59:59 拒绝、U 00:00 起接受。 */
  const updated = String(/updated: "(\d{4}-\d{2}-\d{2})"/.exec(dataSource)?.[1]);
  const day = (offset: number) => new Date(Date.parse(updated + "T00:00:00Z") + offset * 86400000).toISOString().slice(0, 10);
  const mutation = `META.updated='${day(1)}';`;
  const beforeMidnight = validateFixture(mutation, { now: day(-1) + "T15:59:59Z" });
  assert.equal(beforeMidnight.exitCode, 1, beforeMidnight.output);
  assert.match(beforeMidnight.output, new RegExp(`META\\.updated ${day(1)} 晚于今天`));
  const afterMidnight = validateFixture(mutation, { now: day(-1) + "T16:00:00Z" });
  assert.equal(afterMidnight.exitCode, 0, afterMidnight.output);
  assert.match(validateFixture("", { now: "invalid" }).output, /校验时间无效/);
  assert.doesNotMatch(validateFixture("", { now: 0 }).output, /校验时间无效/, "Unix epoch 是有效的注入时间");
});

