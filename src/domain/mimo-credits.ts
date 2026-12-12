import { MIMO_TOKEN_RATES, resolvedField } from "../generated/catalog";
import { usageModelKey } from "./workload";

export function mimoCreditPool(plan: Plan) {
    if (plan.vendor !== "小米 MiMo" || plan.seat || plan.quotaSharing !== "shared" || plan.windowPeriod !== "month") return null;
    const match = /^每月 ([\d.]+) 亿 Credits。$/.exec(resolvedField(plan, "quota"));
    return match ? Number(match[1]) * 1e8 : null;
}

/** 按普通时段计算。夜间优惠不用于承诺覆盖。缓存写入纳入未命中输入，不再重复加总。 */
export function mimoCredits(model: string, input: number, cached: number, output: number) {
    const rates = MIMO_TOKEN_RATES.rates.find(r => usageModelKey(r.model) === usageModelKey(model));
    return rates ? (input - cached) * rates.input + cached * rates.cached + output * rates.output : null;
}
