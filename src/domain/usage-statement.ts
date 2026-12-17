import { MIMO_TOKEN_RATES } from "../generated/catalog";
import { publicModelIncluded } from "./benchmarks";
import { mimoCreditPool, mimoCredits } from "./mimo-credits";
import type { PaymentQuote } from "./picker/payment";
import type { ModelUsage, UsageSummary } from "./usage-import";
import { apiForUsageModel, apiModelId, costModelKey, priceTokenVolume, usageModelKey } from "./workload";

/** 所有型号共用整批的观察期，不能将各自出现过的月份分别当分母。 */
export function usageStatement(usage: UsageSummary, days: number, current: string, region = "all") {
    const factor = usage.activeDays ? days / usage.activeDays : 1 / Math.max(1, usage.months);
    const rows = usage.byModel.map(part => {
        const api = apiForUsageModel(part.model, current, region);
        const amount = api && priceTokenVolume(api, part.total / 1e6, part.input / part.total,
            part.input ? part.cacheRead / part.input : 0);
        return { part, api, amount, monthly: amount ? amount.costCNY * factor : null };
    });
    rows.sort((a, b) => (b.monthly ?? -1) - (a.monthly ?? -1) || b.part.total - a.part.total);
    const priced = rows.filter(row => row.amount != null);
    const subtotal = priced.reduce((sum, row) => sum + row.amount!.costCNY, 0);
    const unknown = usage.total - priced.reduce((sum, row) => sum + row.part.total, 0);
    return { rows, factor, subtotal, monthly: subtotal * factor, unknown, priced: priced.length };
}

/** 只把这一行送入单型号试算。保留全批的日期分母，防止对偶尔使用的型号重复放大。 */
export function isolateUsage(usage: UsageSummary, part: ModelUsage): UsageSummary {
    return { ...usage, ...part, modelShare: 1, byModel: [part], monthlyGroups: [],
        inputShare: part.input / part.total * 100, cacheRate: part.input ? part.cacheRead / part.input * 100 : 0 };
}

function creditModel(name: string) {
    const api = apiForUsageModel(name);
    const id = api ? usageModelKey(apiModelId(api)) : costModelKey(name);
    return MIMO_TOKEN_RATES.rates.find(row => usageModelKey(row.model) === id)?.model;
}

/** 混合账单只有所有行都能映射到同一个官方池时，才对整批作档位判断。 */
export function sharedPoolReview(usage: UsageSummary, factor: number, plans: Plan[], quoteFor: (plan: Plan) => PaymentQuote) {
    const models = new Map(usage.byModel.map(part => [part.model, creditModel(part.model)]));
    if ([...models.values()].some(model => !model)) return null;
    const credits = (parts: ModelUsage[]) => parts.reduce((sum, part) => sum +
        mimoCredits(models.get(part.model)!, part.input, part.cacheRead, part.output)!, 0);
    const average = credits(usage.byModel) * factor;
    const peak = usage.monthlyGroups.reduce((max, parts) => Math.max(max, credits(parts)), average);
    const tiers = plans.flatMap(plan => {
        const capacity = mimoCreditPool(plan);
        if (!capacity || ![...models.values()].every(model => publicModelIncluded(plan, model!))) return [];
        const quote = quoteFor(plan);
        return quote.available ? [{ plan, quote, capacity, fits: capacity >= peak }] : [];
    }).sort((a, b) => a.quote.monthlyCNY - b.quote.monthlyCNY);
    return { average, peak, tiers, best: tiers.find(tier => tier.fits),
        reliablePeriod: usage.months > 0 && usage.monthlyGroups.length === usage.months };
}

export function renewalDecision(review: NonNullable<ReturnType<typeof sharedPoolReview>>, planId: string) {
    const anchor = review.tiers.find(tier => tier.plan.id === planId);
    if (!anchor) return null;
    const best = review.best;
    const difference = best ? anchor.quote.monthlyCNY - best.quote.monthlyCNY : null;
    const action = !best ? "over" : !anchor.fits ? "upgrade" : difference! > 0.005 ? "downgrade" : "keep";
    return { anchor, best, difference, action, utilization: review.peak / anchor.capacity * 100 };
}
