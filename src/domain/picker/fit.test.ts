import { describe, expect, test } from "vitest";
import { APP_DEFAULTS } from "../../state/app";
import { apiForUsageModel, COST_PRESETS } from "../workload";
import { createPurchaseRules } from "./purchase";
import { decideFit, type UsageInput } from "./fit";

function choose(preset: string, overrides = {}, usage: UsageInput["usage"] = "example",
    custom = {}, allowed = ["plan-0167", "plan-0085", "plan-0086"]) {
    const criteria = { ...APP_DEFAULTS.picker, priority: "fit", ...overrides };
    const rules = createPurchaseRules(criteria);
    const rows = rules.eligibleProfiles().filter(row => allowed.includes(row.p.id));
    return decideFit(criteria, { state: { ...APP_DEFAULTS.calc, ...COST_PRESETS[preset], ...custom }, usage },
        new Map(rows.map(({ p }) => [p, rules.pickerPaymentQuote(p)])));
}

describe("工作量与可核对的单型号额度", () => {
    test("相同预算先找可覆盖的型号，再选月均价更低的套餐", () => {
        const light = choose("light"), daily = choose("daily"), heavy = choose("heavy");
        expect(light.monthlyM).toBe(2);
        expect(light.free?.priceM).toBe(0);
        expect(light.row?.p.id).toBe("plan-0167");
        expect(light.row?.flagship).toBe(true);
        expect(daily.row?.p.id).toBe("plan-0167");
        expect(daily.monthlyM).toBe(44);
        expect(daily.row?.m.model).toMatch(/flash/i);
        expect(daily.row!.c.moLow).toBeGreaterThanOrEqual(daily.monthlyM);
        expect(heavy.monthlyM).toBe(312);
        expect(heavy.row?.p.id).toBe("plan-0085");
        expect(heavy.free).toBeUndefined();
        expect(heavy.alternative).toContain("多付");
        const hard = choose("heavy", { task: "hard" });
        expect(hard.row?.p.id).toBe("plan-0086");
        expect(hard.row?.flagship).toBe(true);
        expect(hard.alternative).toContain("少付");
    });
    test("已选型号、预算、地区与工具限制不可隐式放宽", () => {
        const cursor = choose("heavy", { tool: "cursor" }, "example", {}, ["plan-0157"]);
        expect(cursor.count).toBe(0);
        expect(cursor.reason).toContain("无法确认够用");
        expect(choose("daily", { budget: "10" }).row).toBeUndefined();
        expect(choose("daily", { region: "intl" }).row).toBeUndefined();
        const pinned = choose("daily", {}, "input", { model: "智谱 BigModel|GLM-5.3" }, ["plan-0157", "plan-0167"]);
        expect(pinned.row?.p.id).toBe("plan-0157");
        expect(pinned.row?.m.model).toBe("GLM-5.3");
        expect(pinned.free).toBeUndefined();
    });
    test("账单中同名型号优先保留实际选中的供应商，再按服务范围查价", () => {
        expect(apiForUsageModel("GLM-5.3", "", "cn")?.vendor).toBe("智谱 BigModel");
        expect(apiForUsageModel("GLM-5.3", "", "intl")?.vendor).toBe("Z.ai");
        expect(apiForUsageModel("GLM-5.3", "Z.ai|GLM-5.3", "cn")?.vendor).toBe("Z.ai");
    });
    test("混用、型号不明与零用量不推出收费首选", () => {
        for (const usage of ["mixed", "unknown"] as const) expect(choose("daily", {}, usage).row).toBeUndefined();
        expect(choose("daily", {}, "input", { requests: "0" }).reason).toContain("不用买");
        expect(choose("light", {}, "input").free).toBeUndefined();
        expect(choose("light", { tool: "cursor" }, "example", {}, ["plan-0157"]).free).toBeUndefined();
    });
});
