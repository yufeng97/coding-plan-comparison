import { API_PRICES } from "../../generated/catalog";
import { displayModelName, fmtCNY, planTitle } from "../core";
import { fmtTok } from "../metrics";
import { apiModelId, COST_PRESETS, matchesWorkloadPreset, workloadVolume, type WorkloadState } from "../workload";
import { collectCoverageRows, type UsageCoverageRow } from "./coverage";
import { createPurchaseRules } from "./purchase";
import type { PaymentQuote } from "./payment";
import { routinePolicy } from "./routine";
import type { PickerCriteria } from "./rules";

export interface UsageInput {
    state: WorkloadState;
    usage: "" | "example" | "input" | "unknown" | "mixed";
}

export interface FitDecision {
    monthlyM: number;
    count: number;
    reserveMet?: boolean;
    reserveExtra?: number;
    alternative?: string;
    reason: string;
    tradeoff?: string;
    row?: UsageCoverageRow;
    free?: Plan;
}

/** 先逐型号核对，再按实付口径排序。不能先挑每档最大的旗舰型号，否则会漏掉能覆盖的轻量型号。 */
export function decideFit(criteria: PickerCriteria, { state, usage }: UsageInput,
    offers: Map<Plan, PaymentQuote>): FitDecision {
    const monthlyM = workloadVolume(state);
    const stop = (reason: string) => ({ monthlyM, count: 0, reason });
    if (usage === "mixed" || usage === "unknown")
        return stop("这份用量还没归到单一型号。请在算账页分开核对，再选套餐。");
    if (!monthlyM) return stop("当前用量为零，暂时不用买套餐。");
    const api = state.model && API_PRICES.find(a => a.vendor + "|" + a.model === state.model);
    const model = api ? apiModelId(api) : undefined;
    const flagship = criteria.task === "hard";
    const rows = (min: number, hard = flagship) => collectCoverageRows(min, state, "confirmed", p => offers.get(p), model, hard, min === 0, monthlyM);
    const policy = routinePolicy(criteria.routine);
    // 常在月内耗尽时，先找能额外留出约四分之一月用量的档位。
    // 余量只影响挑选，不增加实际用量或 API 账单，也不向上突破预算。
    const regular = rows(monthlyM);
    const wantsReserve = policy.monthly && criteria.reserve !== "off";
    const threshold = monthlyM * 1.25;
    const reserve = wantsReserve ? rows(threshold) : [];
    const target = reserve.length ? threshold : monthlyM;
    const fits = reserve.length ? reserve : regular;
    const row = fits[0] ?? rows(0).sort((a, b) => b.c.moLow - a.c.moLow)[0];
    if (!row) return stop("预算内没有能按当前用量核对" + (model || (flagship ? "旗舰型号" : "单个型号")) + "额度的套餐。可以按价格浏览，购买前先确认限额。");

    const need = usage === "input" ? "当前用量" : criteria.routine ? "估算用量" : "示例用量";
    const name = displayModelName(row.m.model);
    const limit = fmtTok(row.c.moLow);
    const reason = fits.length
        ? "按" + need + "，预计用掉 " + name + " 参考月额度的 " + Math.ceil(monthlyM / row.c.moLow * 100) +
            "%。" + (reserve.length ? "在可多留 25% 用量的档位中，它的月均价最低。" :
                fits.length === 1 ? "只有这档有足够的额度依据。" : "在预计够用的 " + fits.length + " 档中，它的月均价最低。")
        : need + "约 " + fmtTok(monthlyM) + " tokens/月，超过 " + name + " 的参考下限 " + limit + "。暂时无法确认够用，建议先核对超额收费。";

    const cheaper = [...offers].flatMap(([plan, q]) =>
        q.available && q.monthlyCNY < row.quote.monthlyCNY ? [{ plan, price: q.monthlyCNY }] : [])
        .sort((a, b) => a.price - b.price)[0];
    const cheaperRow = cheaper && rows(0).find(r => r.p === cheaper.plan);
    const tradeoff = cheaper ? planTitle(cheaper.plan) + " 每月少付约 " + fmtCNY(row.quote.monthlyCNY - cheaper.price) +
        (cheaperRow ? "，但可核对的月额度参考下限仅 " + fmtTok(cheaperRow.c.moLow) + "。" : "，但缺少可按相同条件核对的额度。")
        : "已是当前条件下月均价最低的付费档。";
    const free = criteria.billing === "M" && !model && !flagship && (!usage || usage === "example") && !policy.hitsLimit &&
        (criteria.routine ? policy.beginner || monthlyM <= workloadVolume(COST_PRESETS.light!) : matchesWorkloadPreset(state, "light"))
        ? createPurchaseRules({ ...criteria, billing: "M", budget: "0" }).eligibleProfiles()[0]?.p : undefined;
    const other = !model && (flagship || !row.flagship) ? rows(target, !flagship)[0] : undefined;
    const difference = other && Math.abs(other.quote.monthlyCNY - row.quote.monthlyCNY);
    const alternative = other && other.m.model !== row.m.model
        ? planTitle(other.p) + " 的 " + displayModelName(other.m.model) + " 也有望够用，" +
            (!fits.length ? "月均 " + fmtCNY(other.quote.monthlyCNY) : !difference ? "月均价相同" :
                (flagship ? "月均可少付约 " : "月均需多付约 ") + fmtCNY(difference)) + "。" : undefined;
    return { monthlyM, count: fits.length, reason, row, tradeoff, free, alternative,
        reserveMet: wantsReserve ? !!reserve.length : undefined,
        reserveExtra: reserve.length && regular[0] ? row.quote.monthlyCNY - regular[0].quote.monthlyCNY : undefined };
}
