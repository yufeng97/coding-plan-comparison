import { usageCoverageRows } from "@app/calculator";
import { planTitle } from "@domain/core";
import { fmtTok } from "@domain/metrics";
import { BUDGET_EPS } from "@domain/picker/payment";
import { fmtCalcCNY, usageModelKey, type WorkloadState } from "@domain/workload";
import { calcState, pickerState } from "@state/app";
import { currentPickerRoutes, pickerDefault, matchesPickerPurchase, pickerPaymentTerms } from "@state/picker";

/** Browser control ids for the workload calculator. Calculation rules only use field names. */
export const COST_CONTROLS = {
    model: 'costModel', requests: 'costRequests', tokens: 'costTokens', days: 'costDays',
    input: 'costInput', cache: 'costCache', cachePrice: 'costCachePrice', budget: 'costBudget',
} as const;

/** 在同一精确型号的额度行内比较，先保留原套餐作为基线，再判断是否有更合适的档位。 */
export function workloadAdvice(model: string, monthlyM: number, state: WorkloadState) {
    const primary = pickerDefault.value;
    if (!primary) return currentPickerRoutes().fit?.reason || "当前选购条件没有可推荐的套餐。";
    if (monthlyM === 0) return "当前月用量为 0 tokens，暂时没有按用量购买或升级套餐的依据。";
    if (!model) return "具体模型版本待核实，暂无法按同一模型比较套餐。";
    const rows = usageCoverageRows(0, state, model);
    const base = rows.find(row => row.p.id === primary.plan.id);
    const costLimit = pickerState.budget === "any" && !calcState.budget ? Infinity : Number(state.budget) + BUDGET_EPS;
    const best = rows.find(row => row.c.moLow >= monthlyM && row.quote.monthlyCNY <= costLimit && matchesPickerPurchase(row.p));
    const switchedModel = primary.model && usageModelKey(primary.model) !== usageModelKey(model);
    const volume = "只比较订阅档位，" + (switchedModel ? `默认模型为 ${primary.model}，本次改按 ${model}` : `按 ${model}`) + ` 承担每月 ${monthlyM.toLocaleString("zh-CN", { maximumFractionDigits: 6 })}M tokens 测算`;
    const original = planTitle(primary.plan);
    let reason: string;
    if (!base) {
        reason = `${original} 缺少适用于当前输入占比 ${state.input}%、缓存命中 ${state.cache}% 和每次 ${state.tokens} tokens 的同模型额度依据`;
    } else if (base.c.moLow < monthlyM) {
        reason = `${original} 的参考月额度下限为 ${fmtTok(base.c.moLow)} tokens，低于输入用量`;
    } else if (base.quote.monthlyCNY > costLimit) {
        reason = `${original} 月均 ${fmtCalcCNY(base.quote.monthlyCNY)}，超过计算预算 ${fmtCalcCNY(Number(state.budget))}`;
    } else if (best && best.quote.monthlyCNY < base.quote.monthlyCNY - 0.005) {
        reason = `原方案 ${original} 也能覆盖，改选每月可省约 ${fmtCalcCNY(base.quote.monthlyCNY - best.quote.monthlyCNY)}`;
    } else {
        return `${volume}，可保留 ${original}。该模型的参考月额度下限为 ${fmtTok(base.c.moLow)} tokens。付款条件为 ${pickerPaymentTerms(base.p)}。`;
    }
    return `${volume}。${reason}。` + (best
        ? `按用量建议 ${planTitle(best.p)}，同模型参考月额度下限 ${fmtTok(best.c.moLow)} tokens。付款条件为 ${pickerPaymentTerms(best.p)}。`
        : "在所选地区、工具、付款方式和预算内，暂无可确认覆盖该用量的替代档位。");
}
