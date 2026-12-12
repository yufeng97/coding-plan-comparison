import { usageToCalculator as calculateUsageInputs, apiModelId, calculateWorkload, compareMonthlyCost, COST_PRESETS, usageModelKey, metricApiCNYPerM, quotaUsesRequestTokenAssumption } from '../domain/workload';
import type { CalcState, UsageSummary, UsageCalculatorValues, WorkloadState, WorkloadResult } from '../domain/workload';
import { API_PRICES, isPersonalMonthly, findPlanReference } from '../generated/catalog';
import { pickerState, calcState, calcUiState } from '../state/app';
import { METRICS_ALL, metricOfferOk } from '../domain/core';
import type { MetricRow } from '../domain/core';
import { updateAppState } from '../browser/url-state';
import type { PaymentQuote } from '../domain/picker/payment';
import { recommendablePlan, matchesTool } from '../domain/picker/profile';
import { matchesApiRegion } from '../domain/picker/routes';
import { pickerDefault, matchesPickerRegion, pickerPaymentQuote } from '../state/picker';
import { byId } from '../browser/dom';
import { navigateToSection } from './navigation';
import { computeMetrics, fromCNY, isFlagshipModelName, toCNY, TOKENS_PER_REQ, WEEKS_PER_MONTH, type MetricsResult } from '../domain/metrics';
import { provenance } from '../domain/provenance';
import { publicModelIncluded } from '../domain/benchmarks';
import { mimoCreditPool, mimoCredits } from '../domain/mimo-credits';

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

/** 未指定的型号和预算跟随选购条件，明确选择的报价保留到用户主动重置。 */
export function effectiveWorkload() {
    return { ...calcState, model: calcState.model || pickerDefault.value?.apiKey || "",
        budget: calcState.budget || (pickerState.budget === "any" ? "200" : pickerState.budget) };
}

export function setWorkloadPreset(id: string) {
    updateAppState(() => {
        calcUiState.usage = "example";
        calcUiState.feedback = "";
        Object.assign(calcState, COST_PRESETS[id]);
    });
}

/** 首页、摘要与计算器都拿实际选中的牌价与首选档对照，不能把跨型号、混合用量当成节省。 */
export function workloadComparison(state: WorkloadState = effectiveWorkload()) {
    const primary = pickerDefault.value;
    if (!primary || primary.plan.priceM === 0) return null;
    if (calcUiState.usage === "mixed" || calcUiState.usage === "unknown")
        return { unavailable: "导入的用量尚未归到单一型号，请先在计算器中确认。" };
    const api = API_PRICES.find(row => row.vendor + "|" + row.model === state.model);
    if (api && !matchesApiRegion(api, pickerState))
        return { unavailable: "所选 API 报价超出套餐地区范围，仅展示独立试算结果。" };
    if (!api || !primary.model) return { unavailable: "当前范围没有匹配首选档的同型号 API 报价，暂时无法比较差价。" };
    const model = apiModelId(api);
    if (usageModelKey(model) !== usageModelKey(primary.model))
        return { unavailable: "计算器选用的型号与首选档不同，暂不比较差价。" };
    const quote = pickerPaymentQuote(primary.plan);
    const result = calculateWorkload(state, api);
    if (!result || !quote.available) return null;
    const row = usageCoverageRows(0, state, model).find(item => item.p.id === primary.plan.id);
    const cost = compareMonthlyCost(result, quote.monthlyCNY, row?.c.moLow ?? null);
    const cache = result.cacheBasis === "none" ? "未录入缓存价，按普通输入计" :
        `缓存命中 ${state.cache}%${result.cacheBasis === "custom" ? "（自填价）" : ""}`;
    return { ...cost, model: primary.modelLabel, source: api,
        monthlyM: result.monthlyM, basis: `输入 ${state.input}% · ${cache}`,
        usage: calcUiState.usage === "input" ? "当前用量" : "示例用量" };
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
    calcUiState.feedback = !primary ? "当前条件没有匹配套餐，可选择 API 模型单独算账。"
        : primary.apiKey ? "已带入默认套餐与同名的 API 模型。"
        : "当前默认方案没有可精确匹配的 API 报价，可手动选择对照模型。";
    resumeWorkloadCalculator();
}

export function resumeWorkloadCalculator() {
    byId("costCalculator")?.setAttribute("open", "");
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
        const pool = mimoCreditPool(p);
        const input = Number(state.input) / 100;
        const perM = pool && mimoCredits(m.model, input * 1e6, input * Number(state.cache) * 1e4, (1 - input) * 1e6);
        const isConfirmed = credits || !!perM || (isBaseline && (!quotaUsesRequestTokenAssumption(m) || Number(state.tokens ?? TOKENS_PER_REQ) === TOKENS_PER_REQ));
        if (mode === "confirmed" ? !isConfirmed : isConfirmed)
            continue;
        const apiPerM = metricApiCNYPerM(m, p, state);
        const creditCNY = m.creditCNY ?? (m.creditUSD != null ? toCNY(m.creditUSD, "USD") : null);
        const moLow = pool && perM ? pool / perM : credits ? creditCNY != null && apiPerM != null ? creditCNY / apiPerM : null : baseline.moLow;
        if (moLow == null || moLow < monthlyM)
            continue;
        const c = credits || perM ? { ...baseline, moLow, moHigh: moLow, moMidM: moLow,
            fLow: null, fHigh: null,
            wkLowM: moLow / WEEKS_PER_MONTH, wkHighM: moLow / WEEKS_PER_MONTH,
            blend: apiPerM == null ? baseline.blend : fromCNY(apiPerM, p.cur), costPerM: baseline.priceCNY / moLow,
        } : { ...baseline, moLow };
        const row = { p, m, c, conf, quote, flagship: isFlagshipModelName(m.model), quotaBasis: credits || perM ? "workload" as const : "reference" as const };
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

/** 同档有多个型号时先取正在试算的型号，API 费用与回本点沿用用户选择的供应商和缓存价。 */
export function coverageForQuote(model: string, result: WorkloadResult, state: WorkloadState) {
    const same = usageCoverageRows(result.monthlyM, state, model).map(row => ({
        ...row, apiMonthlyCNY: result.costCNY,
        breakEvenM: result.costCNY > 0 ? row.quote.monthlyCNY * result.monthlyM / result.costCNY : null,
    }));
    const seen = new Set(same.map(row => row.p.id));
    const others = usageCoverageRows(result.monthlyM, state).filter(row => !seen.has(row.p.id));
    return { same, others };
}

/** 仅按 80% 输入、95% 缓存页面基准折算的参考行（用户修改比例后无法按当前结构重算，单独列出、不作够用保证）。 */
export function usageReferenceRows(monthlyM: number, state: UsageMix = calcState): UsageCoverageRow[] {
    return collectCoverageRows(monthlyM, state, "reference");
}

/** 导入的用量折成计算器输入；默认沿用当前计算器的请求数与天数。 */
export function usageToCalculator(usage: UsageSummary, state: WorkloadState = calcState): UsageCalculatorValues {
    return calculateUsageInputs(usage, state);
}
