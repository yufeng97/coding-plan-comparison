import { PAYG_REFERENCES, isPriceConfirmed } from '../generated/catalog';
import { METRICS_ALL, metricOfferOk, type MetricRow } from '../domain/core';
import { toCNY, blendPrice, isFlagshipModelName, computeMetrics, type MetricsResult } from '../domain/metrics';
import { provenance } from '../domain/provenance';
import { rateClass } from '../domain/table-format';
import { metricsState } from '../state/app';
import { pickerMetricInput } from '../state/picker';

/* ---------- 额度深度对比表 ---------- */
/** 官方 API 按量参照行的口径：没有月费与额度，只有按牌价折算的每百万 tokens 成本。 */
export interface PaygMetricModel {
    vendor: string; plan: string; ver: string; model: string; cur: string;
    apiIn: number; apiOut: number; apiCache: number; tps: string;
    note: string; source: string; isEst: false; payg: true; url: string;
}

export interface PaygMetrics {
    priceCNY: null; costPerM: number;
    fLow: null; moLow: null; r5h: null; rwk: null; rmo: null;
    val5h: null; valWk: null; valMo: null; wkLowM: null;
}

/** 额度表的一行：套餐额度行（可能已按选购付款方式改价）或官方按量参照行。 */
export type MetricsTableRow = { m: MetricRow; c: MetricsResult; payg: false } | { m: PaygMetricModel; c: PaygMetrics; payg: true };

/** 列配置函数收到的单元格上下文。 */
export interface MetricsCellContext { m: MetricsTableRow["m"]; c: MetricsTableRow["c"]; isPayg: boolean; }

export interface MetricsColumn {
    id: string;
    label: string;
    cls?: string;
    sortKey?: string;
    /** 首次点击按升序排列。 */
    asc?: boolean;
    title?: (context: MetricsCellContext) => string;
    tdClass?: (context: MetricsCellContext) => string;
}

/* 表的 16 列在这里集中定义：表头（含排序键与紧凑模式折叠类）、排序取值、单元格渲染同源。
   加列只改这个数组；.col-more 控制该列在紧凑模式下是否隐藏。 */
export const METRICS_COLUMNS: MetricsColumn[] = [
    { id: "plan", label: "厂商·计划", cls: "sticky-col", title: ({ m }) => m.vendor + " · " + m.plan },
    { id: "ver", label: "版本", cls: "col-more" },
    { id: "model", label: "模型", cls: "model-cell" },
    { id: "price", label: "月费", sortKey: "price", asc: true, tdClass: ({ isPayg }) => isPayg ? "" : "td-price" },
    { id: "tps", label: "TPS", cls: "col-more tps-cell" },
    { id: "cpm", label: "每M tokens", sortKey: "cpm", asc: true },
    { id: "t5h", label: "Tokens/5h", sortKey: "t5h", cls: "col-more tok-cell" },
    { id: "val5h", label: "价值/5h", cls: "col-more val-cell" },
    { id: "r5h", label: "倍率/5h", sortKey: "r5h", cls: "col-more rate-cell",
        tdClass: ({ c, isPayg }) => (isPayg ? "" : " " + rateClass(c.r5h)) },
    { id: "twk", label: "Tokens/周", sortKey: "twk", cls: "col-more tok-cell" },
    { id: "valWk", label: "价值/周", cls: "col-more val-cell" },
    { id: "rwk", label: "倍率/周", sortKey: "rwk", cls: "col-more rate-cell",
        tdClass: ({ c, isPayg }) => (isPayg ? "" : " " + rateClass(c.rwk)) },
    { id: "tmo", label: "每月 tokens", sortKey: "tmo", cls: "tok-cell" },
    { id: "valMo", label: "价值/月", cls: "col-more val-cell" },
    { id: "rmo", label: "倍率/月", sortKey: "rmo", cls: "col-more rate-cell",
        tdClass: ({ c, isPayg }) => (isPayg ? "" : " " + rateClass(c.rmo)) },
    { id: "prov", label: "依据", cls: "prov-cell",
        title: ({ m }) => [m.note, m.source].filter(Boolean).join(" · ") }
];

/* 排序键 → 行取值。null/NaN 恒排末尾（按量无月费、credits 制等）。 */
const METRICS_SORT_GET: Record<string, (r: MetricsTableRow) => number | null> = {
    price: (r) => r.c.priceCNY,
    cpm: (r) => r.c.costPerM ?? NaN,
    t5h: (r) => r.c.fLow,
    r5h: (r) => r.c.r5h,
    twk: (r) => r.c.wkLowM,
    rwk: (r) => r.c.rwk,
    tmo: (r) => r.c.moLow,
    rmo: (r) => r.c.rmo,
};

export function paygReferenceRows(): Extract<MetricsTableRow, { payg: true }>[] {
    /* 刊例在 data.js 的 PAYG_REFERENCES。每M = 低峰牌价按 95% 缓存、80/20 折成人民币。不进套餐倍率，也不进排行图。 */
    return PAYG_REFERENCES.map((s) => {
        const m: PaygMetricModel = {
            vendor: s.vendor, plan: "官方 API 按量", ver: "—", model: s.model, cur: s.cur,
            apiIn: s.apiIn, apiOut: s.apiOut, apiCache: s.apiCache, tps: "—",
            note: s.note, source: s.source, isEst: false, payg: true, url: s.url,
        };
        return {
            payg: true, m,
            c: {
                priceCNY: null, costPerM: toCNY(blendPrice(m), s.cur),
                fLow: null, moLow: null, r5h: null, rwk: null, rmo: null,
                val5h: null, valWk: null, valMo: null, wkLowM: null,
            },
        };
    });
}

function metricsTierOk(m: { model: string }) {
    return metricsState.tier === "all" || isFlagshipModelName(m.model);
}

export function metricsTableRows() {
    let rows = METRICS_ALL.map((original) => {
        const m = metricsState.fromPicker ? pickerMetricInput(original) : original;
        return { m: m || original, c: m ? computeMetrics(m) : null, payg: false as const };
    }).filter((r): r is Extract<MetricsTableRow, { payg: false }> => r.c != null);
    rows = rows.filter((r) => metricsTierOk(r.m) && (metricsState.offer === "all" || metricOfferOk(r.m)));
    if (metricsState.model !== "all")
        rows = rows.filter((r) => r.m.model === metricsState.model);
    if (metricsState.ver !== "all")
        rows = rows.filter((r) => r.m.ver === metricsState.ver);
    const payg = metricsState.ver === "all" && !metricsState.fromPicker
        ? paygReferenceRows().filter((r) => metricsTierOk(r.m) && (metricsState.offer === "all" || isPriceConfirmed(r.m, "payg")) && (metricsState.model === "all" || r.m.model === metricsState.model))
        : [];
    const shownRows: MetricsTableRow[] = [...payg, ...rows];
    const sv = METRICS_SORT_GET[metricsState.sortKey];
    const grouped = metricsSortGroupsConfidence();
    shownRows.sort((a, b) => {
        const va = sv ? sv(a) : 0, vb = sv ? sv(b) : 0;
        const aN = va == null || Number.isNaN(va), bN = vb == null || Number.isNaN(vb);
        if (va == null || vb == null || aN || bN) {
            if (aN && bN)
                return 0;
            return aN ? 1 : -1;
        } /* 无对应额度（按量无月费、credits 制等）恒排末尾 */
        const group = grouped ? Number(metricsRowLowConfidence(a)) - Number(metricsRowLowConfidence(b)) : 0;
        return group || (va - vb) * metricsState.sortDir;
    });
    return { rows, payg, shownRows };
}

/* 依赖额度折算的排序（每 M 成本、各时段 tokens 与倍率）与性价比排行同一规则：先排官方与中置信行，再排低置信估算，
   免得第三方毛利反推的估算排到第一位；按月费排序是事实价格，不分组。 */
const CONFIDENCE_GROUPED_SORTS = new Set(["cpm", "t5h", "r5h", "twk", "rwk", "tmo", "rmo"]);

export function metricsSortGroupsConfidence() { return CONFIDENCE_GROUPED_SORTS.has(metricsState.sortKey); }

/** 低置信行：第三方估算、请求次数折算，或价格待核的按量参照。 */
export function metricsRowLowConfidence(row: MetricsTableRow) {
    return row.payg ? !isPriceConfirmed(row.m, "payg") : provenance(row.m).conf === "低";
}
