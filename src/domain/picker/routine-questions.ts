import { firstQuestion, type Question } from "./first-question";
import { estimateRoutine } from "./routine";
import { fmtCNY } from "../core";
import type { FitDecision } from "./fit";

const questions: Question[] = [
    firstQuestion,
    { title: "最常让 AI 做哪类任务？", options: [
        ["解答小问题", "读懂代码、改几行报错"],
        ["写功能或测试", "补函数、写接口、加测试"],
        ["跨文件改项目", "排查问题、重构一整块"],
        ["复杂推理", "首选只考虑旗舰型号"],
    ] },
    { title: "一周大概有几天会用 AI？", options: [
        ["1–2 天", "有需要才打开"], ["3–4 天", "隔天用一次"],
        ["5 天", "基本每个工作日"], ["6–7 天", "周末也会用"],
    ] },
    { title: "用 AI 的那天，加起来用多久？", options: [
        ["半小时以内", "零碎用几次"], ["半小时到 1 小时", "集中处理一个小任务"],
        ["1–3 小时", "分几轮一起写"], ["3 小时以上", "大半天都在用"],
    ] },
    { title: "最近常遇到使用限额吗？", options: [
        ["没遇到过", "一直能正常用"], ["偶尔遇到", "一个月一两次"],
        ["经常遇到", "每周都有，或每月都提前用完"],
    ] },
    { title: "达到限额后，通常多久能再用？", options: [
        ["几小时后", "稍等一会儿就恢复"], ["隔天或下周", "等日额度或周额度重置"],
        ["下个计费月", "月额度用完，得等续费或加购"],
    ] },
];

export function questionAt(index: number, beginner: boolean) {
    const q = questions[index]!;
    const title = beginner && ["", "最想让 AI 帮你做什么？", "预计一周会用几天？", "用 AI 的那天，预计会用多久？"][index];
    return title ? { ...q, title } : q;
}

export const topics = ["用法", "任务", "每周", "每天", "限额", "恢复"];
export function answerLabel(index: number, choice: number) {
    return questions[index]?.options[choice - 1]?.[0] ?? "不确定";
}

export function routineNotes(code: string, manual: boolean, fit?: FitDecision) {
    const [mode, job, days, time, limits, cycle] = code.slice(2).split("").map(Number);
    const profile = [mode, job, days, time, limits].map((value, i) => {
        if (!value) return "";
        const text = answerLabel(i, value);
        if (i === 2) return "每周 " + text;
        if (i === 3) return "每天 " + text;
        if (i === 4) return text + "限额";
        return text;
    }).filter(Boolean);
    const { rate, hours, values } = estimateRoutine(code);
    const basis = manual ? "沿用算账页的用量，问答不覆盖手填或导入的数据。" :
        ([mode, job, days, time].includes(0) ? "不确定的部分按示例补齐。" : "") +
        "假设每月 " + values.days + " 天，每天 " + hours + " 小时，每小时约 " + rate +
        " 次模型调用，取整为每天 " + values.requests + " 次。按任务大小假设每次 " +
        Number(values.tokens).toLocaleString("zh-CN") + " tokens。实际消耗会随工具和上下文变化。";
    let tip = "";
    if (cycle === 1) tip = "几小时就恢复，更像是短时限流。先查每几小时能用多少次、能否并发，加大月包未必有效。";
    else if (cycle === 2) tip = "隔天或下周恢复，先查日限额、周限额和重置时间，月总量够也可能中途停用。";
    else if (cycle === 3 && limits === 3 && fit?.row) {
        if (fit.reserveMet)
            tip = "月额度经常提前用完，优先留出 25% 余量。" + (fit.reserveExtra
                ? "相比刚够用的档位，月均多付约 " + fmtCNY(fit.reserveExtra) + "。" : "无需为此多付月费。");
        else tip = fit.reserveMet === false ? "预算内没有可多留 25% 用量的档位，请先核对加购费用。"
            : "已按原用量筛选，月额度仍有可能提前用完。";
    }
    else if (cycle === 3) tip = "月额度曾提前用完，先核对剩余额度与加购单价，再决定是否升档。";
    else if (limits && limits > 1) tip = "先查限额提示里的恢复时间，分清是短时限流还是月额度耗尽。";
    return { profile: profile.join(" · ") || "暂时不确定用法", basis, tip };
}
