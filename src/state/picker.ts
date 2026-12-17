import { computed, watch } from 'vue';
import { pickerAbilityCache } from '../domain/picker/ability';
import { buildPickerRoutes, matchesApiRegion } from '../domain/picker/routes';
import { createPickerGuidance, createPickerRules } from '../domain/picker/rules';
import { pickerState, calcState, calcUiState } from './app';
import { dataRevision } from './maintenance';
import { API_PRICES, isPriceConfirmed } from '../generated/catalog';
import { publicModelDisplayName, publicModelIncluded } from '../domain/benchmarks';
import { displayModelName } from '../domain/core';
import { apiModelId, usageModelKey } from '../domain/workload';

/* 「模型能力优先」按套餐缓存首屏评测摘要里的成绩；摘要更新（dataRevision.benchmark 递增）时同步作废，
   推荐计算本身不再负责清缓存。 */
watch(() => dataRevision.benchmark, () => pickerAbilityCache.clear(), { flush: "sync" });

/** 把依赖选购条件的推荐规则绑定到共享的「帮我选」条件；不依赖条件的套餐画像与付款口径直接从 domain/picker 导入。 */
const rules = createPickerRules(pickerState);
export const {
    matchesPickerRegion, pickerPaymentQuote, pickerMonthlyCNY, pickerFirstPaymentText, matchesPickerPurchase, pickerMetricInput, pickerToolRelationship, priceLine, windowStats, betterWindow, withinBudget, eligibleProfiles, representatives, betterDailyTier, pickerPriority, cheaperThen, hardMainOrder, hardRepresentatives, chooseHardMain, priceDecidedMain, dailyRepresentatives, dailyOrder, dailyMainOrder, chooseDailyMain, chooseMain, cheaperTiers, upgradeBudgetCeiling, ownVendorPlan, pickerEmptyReason,
} = rules;

export const pickerGuidance = /* @__PURE__ */ createPickerGuidance(pickerState, rules);

const eligible = computed(eligibleProfiles);
const selection = computed(() => {
    void dataRevision.benchmark;
    const pool = eligible.value;
    return { pool, main: chooseMain(pool) };
});

const routes = computed(() => {
    void dataRevision.benchmark;
    return buildPickerRoutes(eligible.value, pickerState, {
        workload: { state: calcState, usage: calcUiState.usage },
        monthlyCNY: pickerMonthlyCNY,
        quote: pickerPaymentQuote,
        priceLine,
        ownVendorPlan,
    });
});

/** 当前选购条件下的候选池与主计划；候选池由多处共用，不要原地修改。 */
export function currentPickerSelection() {
    return selection.value;
}

/** 证据驱动的多路线推荐结果（公开评测领先 / 公开额度最大 / 多模型或原生官方 / 低门槛与 API 对照）。 */
export function currentPickerRoutes() {
    return routes.value;
}

export function pickerPaymentTerms(plan: Plan) {
    const quote = pickerPaymentQuote(plan);
    if (plan.priceM === 0) return "免费";
    return [quote.label, priceLine(plan) + (quote.available && quote.inferred ? "（按标价估算）" : ""),
        quote.mode === "Y" && quote.available ? "首付 " + pickerFirstPaymentText(plan) : ""].filter(Boolean).join(" · ");
}

/** 使用第一张可购卡及其对应的精确模型。参考卡不参与默认选择。 */
export const pickerDefault = computed(() => {
    const route = routes.value.routes.find(row => !row.reference);
    if (!route) return null;
    const plan = route.plan;
    const quotaModel = route.quotaEvidence?.model;
    const quota = quotaModel && publicModelIncluded(plan, quotaModel) ? displayModelName(quotaModel) : "";
    const scored = route.benchmarkHit ? publicModelDisplayName(route.benchmarkHit.row.model) : "";
    let model = route.kind === "quota" || route.kind === "fit" ? quota || scored : scored || quota;
    const prices = API_PRICES.filter(api => matchesApiRegion(api, pickerState) && isPriceConfirmed(api, "api") && (model
        ? usageModelKey(apiModelId(api)) === usageModelKey(model)
        : publicModelIncluded(plan, apiModelId(api))));
    const selected = route.kind === "fit" ? prices.find(row => row.vendor + "|" + row.model === calcState.model) : undefined;
    const api = selected ?? prices.find(row => row.vendor === plan.vendor) ?? prices.find(row => row.region === plan.region) ?? prices[0];
    if (!model && api) model = displayModelName(apiModelId(api));
    return { plan, model, modelLabel: model || "具体模型版本待核实", apiKey: api ? api.vendor + "|" + api.model : "", terms: pickerPaymentTerms(plan) };
});
