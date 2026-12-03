import { usageToCalculator as calculateUsageInputs, usageModelKey, metricApiCNYPerM, quotaUsesRequestTokenAssumption } from '../domain/workload';
import type { CalcState, UsageSummary, UsageCalculatorValues, WorkloadState } from '../domain/workload';
import { isPersonalMonthly, findPlanReference } from '../generated/catalog';
import { pickerState, calcState, calcUiState } from '../state/app';
import { METRICS_ALL, metricOfferOk } from '../domain/core';
import type { MetricRow } from '../domain/core';
import { updateAppState } from '../browser/url-state';
import type { PaymentQuote } from '../domain/picker/payment';
import { recommendablePlan, matchesTool } from '../domain/picker/profile';
import { pickerDefault, matchesPickerRegion, pickerPaymentQuote } from '../state/picker';
import { byId } from '../browser/dom';
import { navigateToSection } from './navigation';
import { computeMetrics, fromCNY, isFlagshipModelName, toCNY, TOKENS_PER_REQ, WEEKS_PER_MONTH, type MetricsResult } from '../domain/metrics';
import { provenance } from '../domain/provenance';
import { publicModelIncluded } from '../domain/benchmarks';

/* 费用计算器与用量导入由 CostCalculator.vue 实现；挂载时登记重算与导入入口，供推荐卡、导航与历史恢复调用。 */
export const calculatorView: { render?: () => void; advice?: () => string } = {};

/* 费用计算器按共享状态重算（其余控件由 Vue 直接绑定）。 */
export function renderCostCalculator() {
    calculatorView.render?.();
}

/* 恢复 URL 状态后，让费用计算器按恢复的条件重算（其余控件由 Vue 直接绑定共享状态）。 */
export function syncControlsFromState() {
    renderCostCalculator();
}

export function setCostInputs(values: Partial<CalcState>) {
    Object.assign(calcState, values);
}

export function openWorkloadCalculator() {
    const primary = pickerDefault.value;
    updateAppState(() => {
        if (calcState.model && calcState.model !== primary?.apiKey) {
            calcState.cachePrice = "";
            if (calcUiState.usage === "input") calcUiState.usage = "unknown";
        }
        // 自填缓存价和已归属单一模型的实际用量，应继续绑定到对应报价。
        if (calcState.model !== primary?.apiKey || (!calcState.cachePrice && calcUiState.usage !== "input")) calcState.model = "";
        if (pickerState.budget !== "any") calcState.budget = "";
    }, renderCostCalculator);
    byId("costCalculator")?.setAttribute("open", "");
    calcUiState.feedback = !primary ? "当前条件没有匹配套餐，可选择 API 模型单独算账。"
        : primary.apiKey ? "已带入默认套餐与同名的 API 模型。"
        : "当前默认方案没有可精确匹配的 API 报价，可手动选择对照模型。";
    navigateToSection("#calculator");
}

/** 用量反查的一行：能覆盖本月用量的套餐额度，以及同模型按量费用与回本点。 */
export interface UsageCoverageRow {
    p: Plan;
    m: MetricRow;
    c: MetricsResult & { moLow: number };
    conf: string;
    quote: Extract<PaymentQuote, { available: true }>;
    flagship: boolean;
    apiMonthlyCNY: number | null;
    breakEvenM: number | null;
    quotaBasis: "workload" | "reference";
}

/* 月额度对照：credits 月池按当前输入/缓存比例重算；其他行仅在用户使用相同基准（80% 输入、95% 缓存）时计入对照，
   用户修改输入/缓存比例后不再把固定基准行当成已确认覆盖，改由 usageReferenceRows 单独列出参考。 */
type UsageMix = Pick<WorkloadState, "input" | "cache"> & Partial<Pick<WorkloadState, "tokens">>;

function collectCoverageRows(monthlyM: number, state: UsageMix, mode: "confirmed" | "reference", model?: string): UsageCoverageRow[] {
    const isBaseline = Number(state.input) === 80 && Number(state.cache) === 95;
    const byPlan = new Map<string, Omit<UsageCoverageRow, "apiMonthlyCNY" | "breakEvenM">>();
    for (const m of METRICS_ALL) {
        if (model && usageModelKey(model) !== usageModelKey(m.model)) continue;
        const p = findPlanReference(m.ref);
        if (!p || m.referenceOnly || !metricOfferOk(m) || !recommendablePlan(p) || !isPersonalMonthly(p) || !publicModelIncluded(p, m.model))
            continue;
        if (!matchesPickerRegion(p) || !matchesTool(p, pickerState.tool))
            continue;
        const quote = pickerPaymentQuote(p);
        const baseline = computeMetrics(m), conf = provenance(m).conf;
        if (!quote.available || !baseline || baseline.moLow == null || !(conf === "高" || conf === "中"))
            continue;
        const credits = m.creditCNY != null || m.creditUSD != null;
        const isConfirmed = credits || (isBaseline && (!quotaUsesRequestTokenAssumption(m) || Number(state.tokens ?? TOKENS_PER_REQ) === TOKENS_PER_REQ));
        if (mode === "confirmed" ? !isConfirmed : isConfirmed)
            continue;
        const apiPerM = metricApiCNYPerM(m, p, state);
        const creditCNY = m.creditCNY ?? (m.creditUSD != null ? toCNY(m.creditUSD, "USD") : null);
        const moLow = credits ? creditCNY != null && apiPerM != null ? creditCNY / apiPerM : null : baseline.moLow;
        if (moLow == null || moLow < monthlyM)
            continue;
        const c = credits ? { ...baseline, moLow, moHigh: moLow, moMidM: moLow,
            fLow: null, fHigh: null,
            wkLowM: moLow / WEEKS_PER_MONTH, wkHighM: moLow / WEEKS_PER_MONTH,
            blend: fromCNY(apiPerM!, p.cur), costPerM: baseline.priceCNY / moLow,
        } : { ...baseline, moLow };
        const row = { p, m, c, conf, quote, flagship: isFlagshipModelName(m.model), quotaBasis: credits ? "workload" as const : "reference" as const };
        const previous = byPlan.get(p.id);
        if (!previous || (row.flagship && !previous.flagship) || (row.flagship === previous.flagship && row.c.moLow > previous.c.moLow))
            byPlan.set(p.id, row);
    }
    return [...byPlan.values()].map((row) => {
        const apiPerM = metricApiCNYPerM(row.m, row.p, state);
        return { ...row, apiMonthlyCNY: apiPerM == null ? null : apiPerM * monthlyM, breakEvenM: apiPerM == null ? null : row.quote.monthlyCNY / apiPerM };
    }).sort((a, b) => a.quote.monthlyCNY - b.quote.monthlyCNY || b.c.moLow - a.c.moLow);
}

export function usageCoverageRows(monthlyM: number, state: UsageMix = calcState, model?: string): UsageCoverageRow[] {
    return collectCoverageRows(monthlyM, state, "confirmed", model);
}

/** 仅按 80% 输入、95% 缓存页面基准折算的参考行（用户修改比例后无法按当前结构重算，单独列出、不作够用保证）。 */
export function usageReferenceRows(monthlyM: number, state: UsageMix = calcState): UsageCoverageRow[] {
    return collectCoverageRows(monthlyM, state, "reference");
}

/** 导入的用量折成计算器输入；默认沿用当前计算器的请求数与天数。 */
export function usageToCalculator(usage: UsageSummary, state: WorkloadState = calcState): UsageCalculatorValues {
    return calculateUsageInputs(usage, state);
}
