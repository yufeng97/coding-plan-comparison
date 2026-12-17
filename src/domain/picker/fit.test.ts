import { describe, expect, test } from "vitest";
import { APP_DEFAULTS } from "../../state/app";
import { apiForUsageModel, COST_PRESETS } from "../workload";
import { estimateRoutine, validRoutine } from "./routine";
import { routineNotes } from "./routine-questions";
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

describe("问答估算与限额建议", () => {
    test("保留跳题，拒绝未识别的版本和矛盾的追问", () => {
        for (const code of ["v1000000", "v1412300", "v1233320", "v1233333"]) expect(validRoutine(code)).toBe(true);
        for (const code of ["v2123333", "v10", "v1233334", "v1233313", "v1433330", "v1433301"])
            expect(validRoutine(code)).toBe(false);
    });
    test("用法、任务、天数、时长各自影响估算，恢复时间不虚增需求", () => {
        expect(estimateRoutine("v1111110").monthlyM).toBeCloseTo(0.06);
        expect(estimateRoutine("v1233331").monthlyM).toBe(88);
        for (const code of ["v1133331", "v1223331", "v1232331", "v1233231"])
            expect(estimateRoutine(code).monthlyM).toBeLessThan(88);
        expect(estimateRoutine("v1333331").monthlyM).toBeGreaterThan(88);
        expect(estimateRoutine("v1000000").monthlyM).toBeGreaterThan(0);
        expect(routineNotes("v1000000", false).basis).toContain("示例补齐");
        expect(routineNotes("v1233331", false).tip).toContain("短时限流");
        expect(routineNotes("v1233332", true).tip).toContain("周限额");
        expect(routineNotes("v1233333", true).basis).toContain("算账页");
    });
    test("仅经常提前耗尽月额度才留余量，不能抬高月用量、按量月费或预算", () => {
        const profile = (routine: string, extra = {}) =>
            choose("daily", { routine, ...extra }, "example", estimateRoutine(routine).values);
        const basic = profile("v1233331"), buffered = profile("v1233333");
        expect(basic.row?.p.id).toBe("plan-0167");
        expect(profile("v1233323").row?.p.id).toBe(basic.row?.p.id);
        expect(buffered.reserveMet).toBe(true);
        expect(buffered.row?.c.moLow).toBeGreaterThanOrEqual(110);
        expect(buffered.monthlyM).toBe(88);
        expect(buffered.reserveExtra).toBeGreaterThan(0);
        const normal = profile("v1233333", { reserve: "off" });
        expect(normal.row?.p.id).toBe(basic.row?.p.id);
        const samePlan = choose("daily", {}, "example", estimateRoutine("v1233333").values, [buffered.row!.p.id]);
        expect(buffered.row?.apiMonthlyCNY).toBeCloseTo(samePlan.row!.apiMonthlyCNY!);
        const constrained = profile("v1233333", { budget: "50" });
        expect(constrained.row?.p.id).toBe(basic.row?.p.id);
        expect(constrained.reserveMet).toBe(false);
        expect(routineNotes("v1233333", false, constrained).tip).toContain("加购费用");
    });
    test("新人可以先试，已经碰到限额的用户不因低估算量被建议再用免费档", () => {
        expect(choose("daily", { routine: "v1423300" }).free).toBeDefined();
        expect(choose("light", { routine: "v1111131" }).free).toBeUndefined();
    });
});
