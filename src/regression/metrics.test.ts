/* 额度换算与模型分类：用手算基准值锁定公式。改动换算假设（缓存率、80/20、4.33 等）或旗舰正则后必须通过。
 * 原 scripts/tests/test-metrics.js（经典脚本 VM），现直接导入业务模块。 */
import assert from "node:assert";
import { describe, test, vi } from "vitest";
import { blendPrice, computeMetrics, fmtTok, isFlagshipModelName, periodRates, windowTokens } from "@domain/metrics";
import { metricMatchesPlan, multiplier } from "@domain/picker/profile";
import { PLANS, RATE_USD_CNY, hasOwnClient, isOnSalePlan, isPersonalMonthly, matchModelRoles, offerable, resolvedField } from "../generated/catalog";
import { auditProfiles } from "../test/runtime";

/** 缺失值必须让数值断言失败，不能被隐式转换为 0。 */
const near = (a: number | null | undefined, b: number | null | undefined, eps = 1e-6) =>
  typeof a === "number" && typeof b === "number" && Math.abs(a - b) < eps;

test("高峰双倍扣减只影响对应模型，API 牌价不变，非法倍率不出结果", () => {
  const row = { creditCNY: 8000, apiIn: 7, apiOut: 20, apiCache: .35, priceM: 199, cur: "CNY" };
  const base = computeMetrics(row)!, peak = computeMetrics({ ...row, peakCreditMultiplier: 2 })!;
  assert.ok(near(base.moLow! / 2, peak.moLow));
  assert.equal(base.blend, peak.blend);
  assert.equal(computeMetrics({ ...row, peakCreditMultiplier: .5 }), null);
});

test("额度引用按目录套餐身份匹配，兼容永久 ID 和旧厂商档名", () => {
  const [plan, other] = PLANS;
  assert.ok(plan && other);
  const row = { vendor: plan.vendor, plan: plan.plan, ref: plan.id };
  assert.strictEqual(metricMatchesPlan(row, plan), true);
  assert.strictEqual(metricMatchesPlan(row, { ...plan }), false);
  assert.strictEqual(metricMatchesPlan({ ...row, ref: other.id }, plan), false);
  assert.strictEqual(metricMatchesPlan({ ...row, ref: [plan.vendor, plan.plan] }, plan), true);
});

describe("blendPrice（80/20 + 95% 缓存）", () => {
  test("GLM-5.3 国内牌价 ¥8/¥28/缓存¥2 → 混合价 7.44", () => {
    assert.ok(near(blendPrice({ apiIn: 8, apiOut: 28, apiCache: 2 }), 7.44));
  });
  test("Claude Sonnet 5 牌价 $2/$10/缓存$0.2 → 混合价 2.232", () => {
    assert.ok(near(blendPrice({ apiIn: 2, apiOut: 10, apiCache: 0.2 }), 2.232));
  });
  test("缓存价越高混合价越高", () => {
    assert.ok(blendPrice({ apiIn: 2, apiOut: 10, apiCache: 0.2 }) < blendPrice({ apiIn: 2, apiOut: 10, apiCache: 2 }));
  });
});

describe("windowTokens（周 tokens → 5h/月展开）", () => {
  test("48–104M/周 → 5h 9.6–20.8M、月 207.84–450.32M", () => {
    const w = windowTokens({ wkLowM: 48, wkHighM: 104 })!;
    assert.ok(near(w.fLow, 9.6) && near(w.fHigh, 20.8));
    assert.ok(near(w.moLow, 207.84) && near(w.moHigh, 450.32));
  });
  test("wkHighM 缺省时视为单值区间", () => {
    const w = windowTokens({ wkLowM: 10 })!;
    assert.ok(near(w.wkHighM, 10) && near(w.fHigh, 2));
  });
  test("请求数制：reqPerWk=2 → 0.04M/周（20K/请求）", () => {
    const w = windowTokens({ reqPerWk: 2 })!;
    assert.ok(near(w.wkLowM, 0.04) && near(w.moLow, 0.1732, 1e-9));
  });
  test("请求数制：只有 reqPer5h=100 → 2M/5h、10M/周", () => {
    const w = windowTokens({ reqPer5h: 100 })!;
    assert.ok(near(w.wkLowM, 10) && near(w.fLow, 2) && near(w.moLow, 43.3, 1e-9));
  });
  test("无任何口径 → null", () => {
    assert.strictEqual(windowTokens({}), null);
  });
});

describe("periodRates（分母为时段分摊月费）", () => {
  test("月费 21.65、各时段价值 1 → r5h=1、rwk=0.2、rmo≈0.0462", () => {
    const r = periodRates(1, 1, 1, 21.65)!;
    assert.ok(near(r.r5h, 1));
    assert.ok(near(r.rwk, 4.33 / 21.65));
    assert.ok(near(r.rmo, 1 / 21.65));
  });
  test("月费非正 → null", () => {
    assert.strictEqual(periodRates(1, 1, 1, 0), null);
  });
});

describe("computeMetrics（周 tokens 制端到端）", () => {
  test("GLM V3 Lite（¥118、48–104M/周）→ 每 M ≈ ¥0.3586、月倍率 ≈ 20.75×", () => {
    const c = computeMetrics({ priceM: 118, cur: "CNY", wkLowM: 48, wkHighM: 104, apiIn: 8, apiOut: 28, apiCache: 2 });
    assert.ok(c, "应返回结果");
    assert.ok(near(c.priceCNY, 118));
    assert.ok(near(c.moMidM, 329.08, 1e-9), "moMidM=" + c.moMidM);
    assert.ok(near(c.costPerM, 118 / 329.08, 1e-9));
    assert.ok(near(c.rmo, (207.84 * 7.44) / 118, 1e-9), "月倍率按 moLow 折算，实际 " + c.rmo);
    assert.ok(c.r5hHi != null && c.r5h != null, "已知窗口应有上下限倍率");
    assert.ok(near(c.r5hHi / c.r5h, 104 / 48, 1e-9), "上限/下限倍率应等于区间比");
  });
  test("缺 api 牌价 → null（无法折算）", () => {
    assert.strictEqual(computeMetrics({ priceM: 118, cur: "CNY", wkLowM: 48 }), null);
  });
  test("未知周期的周参考不生成5h额度，明确官方5h周均摊仍保留", () => {
    const base = { priceM: 118, cur: "CNY", wkLowM: 48, wkHighM: 104, apiIn: 8, apiOut: 28, apiCache: 2 };
    const known = computeMetrics({ ...base, windowPeriod: "5h" });
    const unknown = computeMetrics({ ...base, windowPeriod: "unknown" });
    assert.ok(known && unknown);
    assert.ok(near(known.fLow, 9.6) && near(known.fHigh, 20.8));
    for (const field of ["fLow", "fHigh", "val5h", "r5h", "r5hHi"] as const) assert.strictEqual(unknown[field], null, field);
    assert.ok("val5hHi" in unknown, "上限价值字段也应明确保留");
    assert.strictEqual(unknown.val5hHi, null);
    for (const field of ["wkLowM", "moLow", "costPerM", "valMo", "rmo"] as const) assert.ok(near(unknown[field], known[field]), field);
  });
  test("仅月/周请求保留月成本，不推导5h；明确5h请求仍使用自身上限", () => {
    const base = { priceM: 30, cur: "USD", reqPerMo: 10000, reqPerWk: 2310, apiIn: 0.65, apiOut: 3.41, apiCache: 0.15 };
    const monthly = computeMetrics(base);
    const windowed = computeMetrics({ ...base, reqPer5h: 500, windowPeriod: "unknown" });
    assert.ok(monthly && windowed);
    assert.strictEqual(monthly.fLow, null);
    assert.strictEqual(monthly.val5h, null);
    assert.strictEqual(monthly.r5h, null);
    assert.ok(near(monthly.moLow, 200));
    assert.ok(near(windowed.fLow, 10));
    assert.ok(near(windowed.moLow, monthly.moLow) && near(windowed.costPerM, monthly.costPerM));
  });
});

describe("computeMetrics（credits 制）", () => {
  test("Command Code Go（$1、$10 credits、有牌价）→ 每 M ≈ $0.0753×汇率、月倍率 = 杠杆 10×", () => {
    const c = computeMetrics({ priceM: 1, cur: "USD", creditUSD: 10, apiIn: 0.15, apiOut: 0.47, apiCache: 0.016 });
    assert.ok(c, "应返回结果");
    assert.ok(near(c.rmo, 10), "月倍率应等于面值杠杆 10，实际 " + c.rmo);
    assert.ok(near(c.costPerM, RATE_USD_CNY / (10 / blendPrice({ apiIn: 0.15, apiOut: 0.47, apiCache: 0.016 })), 1e-9));
  });
  test("无牌价美元 credits：每 M 按假设均价 ¥10/M → $1 买 $10 credits ≈ ¥1/M", () => {
    const c = computeMetrics({ priceM: 1, cur: "USD", creditUSD: 10 });
    assert.ok(c);
    assert.strictEqual(c.moLow, null, "无牌价不出 token 列");
    assert.ok(near(c.costPerM, 1));
  });
  test("credits 面值非正 → null", () => {
    assert.strictEqual(computeMetrics({ priceM: 1, cur: "USD", creditUSD: 0 }), null);
  });
});

describe("fmtTok", () => {
  test("207.84 → 208M；2047 → 2.0B；0.092 → 0.09M", () => {
    assert.strictEqual(fmtTok(207.84), "208M");
    assert.strictEqual(fmtTok(2047), "2.0B");
    assert.strictEqual(fmtTok(0.092), "0.09M");
  });
});

describe("isFlagshipModelName（旗舰判定）", () => {
  const flagship = ["Claude Opus 5.5", "Claude Sonnet 5", "Claude Fable 5.1", "GPT-6 Sol", "GPT-6.1 Sol", "GPT-5.6", "Kimi K3", "kimi-k3", "DeepSeek V4 Pro", "deepseek-v4-pro", "MiniMax M3", "MiMo Pro", "Qwen3-Max", "qwen3-coder-plus", "qwen3-coder-next", "Doubao Seed 2.0 Pro", "GLM-5.3", "GLM 5.2", "Step 5", "Hy3", "hy4"];
  const lightweight = ["GLM-5.3-Flash", "Claude Haiku 4.5", "GPT-6 Luna", "GPT-5 mini", "Gemini Flash", "Luna", "nano"];
  for (const m of flagship) {
    test("旗舰：" + m, () => assert.ok(isFlagshipModelName(m), m + " 应判为旗舰"));
  }
  for (const m of lightweight) {
    test("轻量：" + m, () => assert.ok(!isFlagshipModelName(m), m + " 不应判为旗舰"));
  }
  test("混合列表任一旗舰即整体算旗舰", () => {
    assert.ok(isFlagshipModelName("GLM-5.3-Flash、Kimi K3"));
  });
  test("空值安全", () => {
    assert.strictEqual(isFlagshipModelName(""), false);
    assert.strictEqual(isFlagshipModelName(null), false);
  });
});

describe("matchModelRoles（「不含旗舰」等否定语义回归）", () => {
  test("仅 Flash 的写法不匹配 GLM-5 复杂角色", () => {
    const ids = matchModelRoles("GLM-5.3-Flash").map((r) => r.id);
    assert.ok(ids.includes("flash") && !ids.includes("glm-5"));
  });
  test("「不含 Opus」的套餐不匹配 Opus", () => {
    const ids = matchModelRoles("Claude Sonnet 5 / Haiku 4.5（不含 Opus）").map((r) => r.id);
    assert.ok(!ids.includes("claude-opus") && ids.includes("sonnet"));
  });
  test("需另购 credits 的 Fable 不算进套餐", () => {
    const ids = matchModelRoles("Claude Opus 5.5 / Sonnet 5 / Haiku 4.5（Fable 5.1 需 usage credits）").map((r) => r.id);
    assert.ok(ids.includes("claude-opus") && !ids.includes("claude-fable"));
  });
});

describe("计划口径（在售 / 同字段 / 自家客户端）", () => {
  test("额度倍率使用现行口径，区分套餐旧称和现行档位标记", () => {
    const example = PLANS.find((p) => p.id === "plan-0004")!;
    assert.equal(multiplier({ ...example, plan: "Ultra（原 Max 20x）", quota: "每周额度为 10× Pro" }), 10);
    assert.equal(multiplier({ ...example, plan: "Ultra（原 Max 20x）", quota: "每周限额未公布" }), 0);
    assert.equal(multiplier({ ...example, plan: "Ultra（20x）", quota: "每周限额未公布" }), 20);
  });
  test("无月费档不算在售有标价", () => {
    assert.ok(PLANS.some((p) => p.priceM == null));
    assert.ok(PLANS.filter((p) => p.priceM == null).every((p) => !isOnSalePlan(p)));
  });
  test("老用户续费不算个人月付", () => {
    const rows = PLANS.filter((p) => /老用户/.test(p.plan));
    assert.ok(rows.length >= 6);
    assert.ok(rows.every((p) => !isPersonalMonthly(p)));
  });
  test("OpenCode Go Plus 继承 Go 的工具", () => {
    const plus = PLANS.find((p) => p.plan === "OpenCode Go Plus");
    assert.ok(/Claude Code/i.test(resolvedField(plus, "tools")));
  });
  test("自家客户端认 Desktop，不认纯 API", () => {
    assert.ok(hasOwnClient(PLANS.find((p) => p.plan === "Droid Pro")));
    assert.ok(!hasOwnClient(PLANS.find((p) => p.plan === "通用 Token Plan Lite")));
  });
  test("限量只看计划名", () => {
    assert.ok(offerable(PLANS.find((p) => p.plan === "方舟 Coding Plan Lite")));
    assert.ok(!offerable(PLANS.find((p) => /限量抢购/.test(p.plan))));
  });
});

describe("auditProfiles（帮我选）", () => {
  test("默认数据下 auditProfiles 不报错", () => {
    const errors: string[] = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => { errors.push(args.join(" ")); });
    auditProfiles();
    assert.deepStrictEqual(errors, [], errors.join("\n"));
  });

  test("INR 计划可计算 token 成本，美元 credits 面值保持原币一致", () => {
    const p = PLANS.find((p) => p.id === "plan-0097");
    assert.ok(p && p.priceM != null, "INR 套餐应存在且保留月费");
    const weekly = { priceM:p.priceM, cur:p.cur, wkLowM:48, wkHighM:104, apiIn:1, apiOut:2, apiCache:0.1 };
    const c = computeMetrics(weekly);
    assert.ok(c && Number.isFinite(c.priceCNY) && c.costPerM != null && c.costPerM > 0);
    const usd = computeMetrics({ ...weekly, cur:"USD", priceM:649 })!;
    assert.ok(near(c.moMidM, usd.moMidM));
    const credits = computeMetrics({ priceM:649, cur:"INR", creditUSD:20, apiCur:"USD", apiIn:1, apiOut:2, apiCache:0.1 });
    const equivalent = computeMetrics({ priceM:20, cur:"USD", creditUSD:20, apiIn:1, apiOut:2, apiCache:0.1 });
    assert.ok(credits && equivalent && near(credits.moMidM, equivalent.moMidM));
    assert.ok(near(credits.rmo, 20 * RATE_USD_CNY / credits.priceCNY));
    assert.equal(computeMetrics({ ...weekly, cur:"XYZ" }), null);
  });
});
