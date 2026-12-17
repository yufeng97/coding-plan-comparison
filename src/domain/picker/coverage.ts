import { mimoCreditPool, mimoCredits } from '../mimo-credits';
import { findPlanReference, isPersonalMonthly } from "../../generated/catalog";
import { METRICS_ALL, metricOfferOk, type MetricRow } from "../core";
import { metricApiCNYPerM, quotaUsesRequestTokenAssumption, usageModelKey, type WorkloadState } from "../workload";
import { computeMetrics, creditBudgetCNY, fromCNY, isFlagshipModelName, TOKENS_PER_REQ, WEEKS_PER_MONTH, type MetricsResult } from "../metrics";
import { provenance } from "../provenance";
import { publicModelIncluded } from "../benchmarks";
import { recommendablePlan } from "./profile";
import type { PaymentQuote } from "./payment";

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
export type UsageMix = Pick<WorkloadState, "input" | "cache"> & Partial<Pick<WorkloadState, "tokens">>;

export function collectCoverageRows(
    monthlyM: number, state: UsageMix, mode: "confirmed" | "reference",
    quoteFor: (p: Plan) => PaymentQuote | undefined, model?: string, flagshipOnly = false, preferLargest = false,
    billableM = monthlyM,
): UsageCoverageRow[] {
    const isBaseline = Number(state.input) === 80 && Number(state.cache) === 95;
    const byPlan = new Map<string, Omit<UsageCoverageRow, "apiMonthlyCNY" | "breakEvenM">>();
    for (const m of METRICS_ALL) {
        if (model && usageModelKey(model) !== usageModelKey(m.model)) continue;
        const p = findPlanReference(m.ref);
        if (!p || m.referenceOnly || !metricOfferOk(m) || !recommendablePlan(p) || !isPersonalMonthly(p) || !publicModelIncluded(p, m.model))
            continue;
        if (flagshipOnly && !isFlagshipModelName(m.model))
            continue;
        const quote = quoteFor(p);
        const baseline = computeMetrics(m), conf = provenance(m).conf;
        if (!quote?.available || !baseline || baseline.moLow == null || !(conf === "高" || conf === "中"))
            continue;
        const credits = m.creditCNY != null || m.creditUSD != null;
        const pool = mimoCreditPool(p);
        const input = Number(state.input) / 100;
        const perM = pool && mimoCredits(m.model, input * 1e6, input * Number(state.cache) * 1e4, (1 - input) * 1e6);
        const isConfirmed = credits || !!perM || (isBaseline && (!quotaUsesRequestTokenAssumption(m) || Number(state.tokens ?? TOKENS_PER_REQ) === TOKENS_PER_REQ));
        if (mode === "confirmed" ? !isConfirmed : isConfirmed)
            continue;
        const apiPerM = metricApiCNYPerM(m, p, state);
        const creditCNY = creditBudgetCNY(m);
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
        if (!previous || (preferLargest || row.flagship === previous.flagship
            ? row.c.moLow > previous.c.moLow : row.flagship))
            byPlan.set(p.id, row);
    }
    return [...byPlan.values()].map((row) => {
        const apiPerM = metricApiCNYPerM(row.m, row.p, state);
        return { ...row, apiMonthlyCNY: apiPerM == null ? null : apiPerM * billableM, breakEvenM: apiPerM == null ? null : row.quote.monthlyCNY / apiPerM };
    }).sort((a, b) => a.quote.monthlyCNY - b.quote.monthlyCNY || b.c.moLow - a.c.moLow);
}
