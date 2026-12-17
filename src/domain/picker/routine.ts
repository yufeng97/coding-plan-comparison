import { COST_PRESETS, workloadVolume } from "../workload";

/** 六位依次记录使用方式、任务、天数、时长、限额频率和恢复周期。0 表示没把握。
 * 选项编号是分享协议，文字可更新，含义变化须升级版本。 */
export function validRoutine(value: string) {
    if (!/^v1[0-4]{4}[0-3]{2}$/.test(value)) return false;
    if (value[2] === "4" && value[6] !== "0") return false;
    return value[7] === "0" || value[6] === "2" || value[6] === "3";
}

/** 回到确认页只调预算或工具时，保留结果页手动切换的型号和余量偏好。 */
export function routinePreferences(code: string, current: { routine: string; reserve: string; task: string }) {
    return {
        routine: code,
        reserve: code && code === current.routine ? current.reserve : "auto",
        task: code && code[3] !== current.routine[3] ? (code[3] === "4" ? "hard" : "both") : current.task,
    };
}

export function routinePolicy(value = "") {
    const often = value[6] === "3";
    return {
        monthly: often && value[7] === "3",
        hitsLimit: often || value[6] === "2",
        beginner: value[2] === "4",
    };
}

/** 仅供试算的可编辑假设。请求数指模型调用次数，不是对话条数。
 * 小问题、功能开发、项目改动沿用计算器的单次上下文示例。 */
export function estimateRoutine(code: string) {
    const [mode = 0, job, days = 0, time = 0] = code.slice(2).split("").map(Number);
    const rate = [24, 8, 50, 75, 8][mode] ?? 24;
    const hours = [1, .25, .75, 2, 4][time] ?? 1;
    const preset = job === 1 ? "light" : job === 3 || job === 4 ? "heavy" : "daily";
    const values = { requests: String(Math.round(rate * hours)), tokens: COST_PRESETS[preset]!.tokens,
        days: String([14, 6, 15, 22, 28][days] ?? 14) };
    return { values, rate, hours, monthlyM: workloadVolume(values) };
}
