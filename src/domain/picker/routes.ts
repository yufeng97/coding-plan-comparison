import { API_PRICES, BENCHMARK_SUMMARY, isFreeCodingEntry, isPriceConfirmed, isPurchaseCountryAllowed, isRelay, offerable, PLANS, mainlandAccessOf, priceCheckOf } from '../../generated/catalog';
import { planProtocolScore, publicModelDisplayName, publicModelIncluded, publicScoreText, type PlanBenchmarkHit } from '../benchmarks';
import { validRouteProtocol, protocolDisplayName, ROUTE_PROTOCOLS, type RouteProtocolId } from '../benchmark-protocols';
import { activeIncludedModelText, displayModelName, fmtCNY, METRICS_ALL, metricOfferOk } from '../core';
import { computeMetrics, fmtTok, isFlagshipModelName } from '../metrics';
import { provenance } from '../provenance';
import { calculateWorkload, COST_PRESETS, COST_SCENARIOS } from '../workload';
import { BUDGET_EPS, type PaymentQuote } from './payment';
import { hasCodingSurface, matchesTool, metricMatchesPlan, planProfile, TOOL_NAMES, TOOL_OWN_VENDOR, type PlanProfile } from './profile';
import type { PickerCriteria } from './rules';
import { meteredText } from './text';

/* ============ 证据驱动的多路线推荐器 ============ */
/* 所有路线结论均来自可核查字段（公开评测协议成绩、高/中置信月额度下限、明确列出的模型家族数、已核价月费与 API 单价），
   不依赖人工主观降级或跨榜合成分数。 */

export interface PlanQuotaEvidence {
    model: string;
    tokens: number;
    conf: string;
    method: string;
}

const CONFIDENCE_RANK: Record<string, number> = { "高": 3, "中": 2, "低": 1 };
const BEST_QUOTA_CACHE = new WeakMap<Plan, PlanQuotaEvidence | null>();

/** 套餐内置信度最高、优先旗舰模型的可折算月额度参考下限（仅采纳高/中置信度，排除 referenceOnly）。 */
export function bestPlanTokenEvidence(p: Plan): PlanQuotaEvidence | null {
    if (BEST_QUOTA_CACHE.has(p))
        return BEST_QUOTA_CACHE.get(p) ?? null;
    const rows = METRICS_ALL
        .filter((m) => !m.referenceOnly && metricOfferOk(m) && metricMatchesPlan(m, p) && publicModelIncluded(p, m.model))
        .map((m) => {
            const c = computeMetrics(m);
            const prov = provenance(m);
            return c && c.moLow != null && (prov.conf === "高" || prov.conf === "中")
                ? { m, tokens: c.moLow, conf: prov.conf, method: m.method || prov.text, flagship: isFlagshipModelName(m.model) ? 1 : 0 }
                : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
    rows.sort((a, b) =>
        b.flagship - a.flagship
        || (CONFIDENCE_RANK[b.conf] || 0) - (CONFIDENCE_RANK[a.conf] || 0)
        || b.tokens - a.tokens
    );
    const best = rows[0] ? { model: rows[0].m.model, tokens: rows[0].tokens, conf: rows[0].conf, method: rows[0].method } : null;
    BEST_QUOTA_CACHE.set(p, best);
    return best;
}

const MODEL_FAMILY_PATTERNS: readonly [string, RegExp][] = [
    ["Claude", /\bclaude\b|opus|sonnet|haiku|fable/i],
    ["GPT", /\bgpt[-\s]?\d|gpt-oss|\b(?:sol|luna|astra)\b/i],
    ["Gemini", /\bgemini\b|argon|neon|carbon|hydrogen/i],
    ["GLM", /\bglm[-\s]?\d/i],
    ["Kimi", /\bkimi\b|\bk[23](?:\.\d)?(?:\s*pro|\s*code)?\b/i],
    ["DeepSeek", /\bdeepseek\b/i],
    ["Qwen", /\bqwen\b/i],
    ["MiniMax", /\bminimax\b/i],
    ["Grok", /\bgrok\b|composer/i],
    ["MiMo", /\bmimo\b/i],
    ["Doubao", /\bdoubao\b|\bseed[-\s]?(?:\d|code)/i],
    ["Step", /\bstep[-\s]?[345]\b/i],
    ["混元", /混元|\bhy[234]\b/i],
    ["Muse", /\bmuse[-\s]?(?:spark|wonder|ember)/i],
    ["ERNIE", /\bernie\b|文心/i],
    ["Mistral", /\bmistral\b|\bdevstral\b/i],
];

const FAMILIES_CACHE = new WeakMap<Plan, string[]>();

/** 套餐附赠额度内明确包含的不同模型家族列表（使用统一有效模型权益，排除已移除/仅付费档/按量模型）。 */
export function includedModelFamilies(p: Plan): string[] {
    const cached = FAMILIES_CACHE.get(p);
    if (cached)
        return cached;
    const active = activeIncludedModelText(p);
    const result = MODEL_FAMILY_PATTERNS.filter(([, re]) => re.test(active)).map(([name]) => name);
    FAMILIES_CACHE.set(p, result);
    return result;
}

export type RouteKind = "benchmark" | "quota" | "multi" | "native" | "value";

export interface RouteCardData {
    kind: RouteKind;
    badge: string;
    extraBadges: string[];
    accent: string;
    plan: Plan;
    profile: PlanProfile;
    benchmarkHit: PlanBenchmarkHit | null;
    quotaEvidence: PlanQuotaEvidence | null;
    families: string[];
    points: string[];
    reference?: boolean;
    ignoreRegion?: boolean;
    referenceContext?: string;
}

export interface ApiRefItem {
    api: ApiPrice;
    monthlyCNY: number;
    scoreText: string | null;
}

export interface ApiRouteReference {
    sampleMonthlyM: number;
    items: ApiRefItem[];
    freeByokTools: Plan[];
    freeByokIntlFallback: boolean;
    isFreeBudget: boolean;
}

export interface PickerRouteHelpers {
    monthlyCNY: (p: Plan) => number;
    quote: (p: Plan) => PaymentQuote;
    priceLine: (p: Plan) => string;
    ownVendorPlan: (vendor: string) => { plan: Plan; regionMiss: boolean; withinBudget: boolean; referenceContext: string } | null;
}

export interface PickerRoutesResult {
    routes: RouteCardData[];
    apiRef: ApiRouteReference;
    protocolId: RouteProtocolId;
    protocolName: string;
    poolCount: number;
    scoreCount: number;
    quotaCount: number;
    alternativeProtocol?: (typeof ROUTE_PROTOCOLS)[number];
}

const ROUTE_ACCENTS: Record<RouteKind, string> = {
    benchmark: "var(--card-main)",
    quota: "var(--card-daily)",
    multi: "var(--card-upgrade)",
    native: "var(--card-reference)",
    value: "var(--card-reference)",
};

const ROUTE_LABELS: Record<RouteKind, string> = {
    benchmark: "公开评测领先",
    quota: "公开额度最大",
    multi: "多模型一站式",
    native: "工具原生官方",
    value: "低门槛入门",
};

function bestScoreForPlan(p: Plan, protocolId: RouteProtocolId) {
    return planProtocolScore(p, null, protocolId);
}

function apiScoreText(api: ApiPrice, protocolId: RouteProtocolId): string | null {
    const protocol = BENCHMARK_SUMMARY.protocols.find((x) => x.id === protocolId);
    if (!protocol)
        return null;
    const fakePlan = { models: api.model + " " + api.label, modelExcludes: [] } as unknown as Plan;
    const hit = protocol.rows.find((row) => publicModelIncluded(fakePlan, publicModelDisplayName(row.model)));
    return hit ? `#${hit.rank} (${publicScoreText(hit.score, protocol.unit)})` : null;
}

export function matchesApiRegion(api: ApiPrice, criteria: PickerCriteria) {
    return criteria.region === "all" || api.region === criteria.region;
}

function buildApiReference(criteria: PickerCriteria, protocolId: RouteProtocolId): ApiRouteReference {
    const isFreeBudget = criteria.budget === "0";
    const sampleState = { ...COST_PRESETS.daily!, ...COST_SCENARIOS.typical!, model: "", cachePrice: "", budget: criteria.budget === "any" ? "200" : criteria.budget };
    const sampleMonthlyM = Number(sampleState.requests) * Number(sampleState.tokens) * Number(sampleState.days) / 1e6;
    const confirmed = API_PRICES.filter((api) => isPriceConfirmed(api, "api") && matchesApiRegion(api, criteria));
    const candidates = confirmed
        .map((api) => {
            const calc = calculateWorkload({ ...sampleState, model: api.vendor + "|" + api.model }, api);
            return calc ? { api, monthlyCNY: calc.costCNY, scoreText: apiScoreText(api, protocolId) } : null;
        })
        .filter((x): x is ApiRefItem => x !== null);
    /* 选出不同厂商的 3 个代表：优先有公开评测且单价低的主流模型。 */
    candidates.sort((a, b) => Number(!!b.scoreText) - Number(!!a.scoreText) || a.monthlyCNY - b.monthlyCNY);
    const picked: ApiRefItem[] = [];
    const seenVendors = new Set<string>();
    for (const item of candidates) {
        if (picked.length >= 3) break;
        if (seenVendors.has(item.api.vendor)) continue;
        seenVendors.add(item.api.vendor);
        picked.push(item);
    }
    const matchesMainland = (p: Plan) => criteria.mainland !== "usable" || mainlandAccessOf(p)?.status !== "unsupported";
    const eligibleByok = isFreeBudget
        ? PLANS.filter((p) =>
            isFreeCodingEntry(p) && !p.seat && p.cat !== "team"
            && isPriceConfirmed(p) && !isRelay(p) && offerable(p)
            && isPurchaseCountryAllowed(p, "") && hasCodingSurface(p)
            && (p.modelAccess === "byok" || p.includedModelQuota === false)
            && matchesTool(p, criteria.tool) && matchesMainland(p))
        : [];
    const regionMatchedByok = eligibleByok.filter((p) => criteria.region === "all" || p.region === criteria.region);
    const freeByokIntlFallback = isFreeBudget && criteria.region === "cn" && regionMatchedByok.length === 0 && eligibleByok.length > 0;
    const freeByokTools = (regionMatchedByok.length ? regionMatchedByok : eligibleByok).slice(0, 4);
    return { sampleMonthlyM, items: picked, freeByokTools, freeByokIntlFallback, isFreeBudget };
}

function makeRoutePoints(
    kind: RouteKind,
    p: Plan,
    hit: PlanBenchmarkHit | null,
    quota: PlanQuotaEvidence | null,
    families: string[],
    protocolName: string,
    criteria: PickerCriteria,
    referenceContext?: string,
): string[] {
    const points: string[] = [];
    if (kind === "benchmark" && hit) {
        points.push(`${publicModelDisplayName(hit.row.model)} 在 ${protocolName} 排第 ${hit.row.rank}/${hit.protocol.total} 名（${publicScoreText(hit.row.score, hit.protocol.unit)}）`);
    } else if (kind === "quota" && quota) {
        points.push(`${displayModelName(quota.model)} 按官方规则折算月额度参考下限约 ${fmtTok(quota.tokens)} tokens（置信${quota.conf}）`);
    } else if (kind === "multi") {
        points.push(`单一订阅覆盖 ${families.slice(0, 5).join(" / ")}${families.length > 5 ? ` 等 ${families.length} 家` : " "}模型家族，按需切换`);
    } else if (kind === "native") {
        const toolName = TOOL_NAMES[criteria.tool] || "所选工具";
        points.push(`${toolName} 第一方官方订阅，模型与额度由原厂直接提供`);
        if (referenceContext)
            points.push(referenceContext);
    } else if (kind === "value") {
        points.push(p.priceM === 0 ? "含免费推理额度，可先试用" : "符合当前条件的付费档中，所选付款方式的折月价最低");
    }

    if (/processing fee/i.test([priceCheckOf(p)?.reason, p.note].join(" ")))
        points.push("另收支付手续费，未计入标价。");
    const extra = meteredText(planProfile(p));
    if (extra) points.push(extra);
    if (p.quotaSharing === "shared" && points.length < 3) points.push("多个模型共用额度，不能叠加计算。");
    return points;
}

/** 根据当前条件与合格候选池，生成纯证据驱动的多路线推荐卡（自动去重并合并多冠徽标）。 */
export function buildPickerRoutes(
    pool: PlanProfile[],
    criteria: PickerCriteria,
    helpers: PickerRouteHelpers,
): PickerRoutesResult {
    const protocolId = validRouteProtocol(criteria.protocol);
    const protocolName = protocolDisplayName(protocolId);
    const apiRef = buildApiReference(criteria, protocolId);

    const enriched = pool.map((profile) => ({
        profile,
        plan: profile.p,
        hit: bestScoreForPlan(profile.p, protocolId),
        quota: bestPlanTokenEvidence(profile.p),
        families: includedModelFamilies(profile.p),
        price: helpers.monthlyCNY(profile.p),
    }));

    const routes: RouteCardData[] = [];
    const byPlanId = new Map<string, RouteCardData>();

    const addOrMerge = (
        kind: RouteKind,
        entry: (typeof enriched)[number],
        extra?: { reference?: boolean; ignoreRegion?: boolean; referenceContext?: string },
    ) => {
        const existing = byPlanId.get(entry.plan.id);
        if (existing) {
            const label = ROUTE_LABELS[kind];
            if (existing.badge !== label && !existing.extraBadges.includes(label))
                existing.extraBadges.push(label);
            return false;
        }
        const card: RouteCardData = {
            kind,
            badge: ROUTE_LABELS[kind],
            extraBadges: [],
            accent: ROUTE_ACCENTS[kind],
            plan: entry.plan,
            profile: entry.profile,
            benchmarkHit: entry.hit,
            quotaEvidence: entry.quota,
            families: entry.families,
            points: makeRoutePoints(kind, entry.plan, entry.hit, entry.quota, entry.families, protocolName, criteria, extra?.referenceContext),
            reference: extra?.reference,
            ignoreRegion: extra?.ignoreRegion,
            referenceContext: extra?.referenceContext,
        };
        routes.push(card);
        byPlanId.set(entry.plan.id, card);
        return true;
    };

    /* 路线 1：公开评测领先（严格要求当前协议有成绩，不主观补位） */
    const benchmarkRanked = enriched
        .filter((x) => x.hit !== null)
        .sort((a, b) =>
            (b.hit!.row.score - a.hit!.row.score)
            || ((b.quota?.tokens ?? 0) - (a.quota?.tokens ?? 0))
            || (a.price - b.price)
            || a.plan.id.localeCompare(b.plan.id)
        );
    /* 路线 2：公开额度最大（严格要求有高/中置信度可折算月额度） */
    const quotaRanked = enriched
        .filter((x) => x.quota !== null)
        .sort((a, b) =>
            (b.quota!.tokens - a.quota!.tokens)
            || ((b.hit?.row.score ?? -1) - (a.hit?.row.score ?? -1))
            || (a.price - b.price)
            || a.plan.id.localeCompare(b.plan.id)
        );
    // 每种偏好只取一名胜者。相同套餐合并依据，第一条依据决定计算器使用的型号。
    const cheapest = [...enriched].sort((a, b) =>
        a.price - b.price || (b.hit?.row.score ?? -1) - (a.hit?.row.score ?? -1)
        || (b.quota?.tokens ?? 0) - (a.quota?.tokens ?? 0) || a.plan.id.localeCompare(b.plan.id))[0];
    if (criteria.priority === "price" && cheapest) addOrMerge("value", cheapest);
    if (criteria.priority === "quota" && quotaRanked[0]) addOrMerge("quota", quotaRanked[0]);
    if (benchmarkRanked[0]) addOrMerge("benchmark", benchmarkRanked[0]);
    if (quotaRanked[0]) addOrMerge("quota", quotaRanked[0]);

    /* 路线 3：指定工具时优先给原生官方对照；否则给多模型一站式（≥3 个模型家族） */
    const ownVendor = TOOL_OWN_VENDOR[criteria.tool];
    if (ownVendor) {
        // 唯一合格项也可能恰好就是原生档。先保留可选资格，不能因去重只剩参考卡。
        if (!routes.length && cheapest) addOrMerge("value", cheapest);
        const native = helpers.ownVendorPlan(ownVendor);
        if (native && !byPlanId.has(native.plan.id)) {
            const prof = planProfile(native.plan);
            addOrMerge("native", {
                profile: prof,
                plan: native.plan,
                hit: bestScoreForPlan(native.plan, protocolId),
                quota: bestPlanTokenEvidence(native.plan),
                families: includedModelFamilies(native.plan),
                price: helpers.monthlyCNY(native.plan),
            }, { reference: true, ignoreRegion: native.regionMiss, referenceContext: native.referenceContext });
        }
    } else {
        const multiRanked = enriched
            .filter((x) => x.families.length >= 3 && !byPlanId.has(x.plan.id))
            .sort((a, b) =>
                ((b.hit?.row.score ?? -1) - (a.hit?.row.score ?? -1))
                || (b.families.length - a.families.length)
                || ((b.quota?.tokens ?? 0) - (a.quota?.tokens ?? 0))
                || (a.price - b.price)
            );
        if (multiRanked[0])
            addOrMerge("multi", multiRanked[0]);
    }

    if (cheapest && routes.length < 3) {
        const lowCost = criteria.budget === "0" ? enriched.find(entry => !byPlanId.has(entry.plan.id)) : cheapest;
        if (lowCost) addOrMerge("value", lowCost);
    }
    // 原生工具仅作对照，即使没有额度和成绩，也不能排在可购买项之前。
    routes.sort((a, b) => Number(!!a.reference) - Number(!!b.reference));

    /* 确保若某套餐预算略超参考（仅 native 参考卡）给出清晰差价文案 */
    for (const r of routes) {
        if (r.reference && criteria.budget !== "any" && criteria.budget !== "0" && r.plan.priceM && helpers.monthlyCNY(r.plan) > Number(criteria.budget) + BUDGET_EPS) {
            const diff = helpers.monthlyCNY(r.plan) - Number(criteria.budget);
            if (!r.points.some((pt) => pt.includes("高于")))
                r.points.push(`超出当前月预算约 ${fmtCNY(diff)}，供原生体验对照`);
        }
    }

    const alternativeProtocol = criteria.priority === "ability" && !benchmarkRanked.length
        ? ROUTE_PROTOCOLS.find(([id]) => id !== protocolId && pool.some(({ p }) => bestScoreForPlan(p, id))) : undefined;
    return { routes, apiRef, protocolId, protocolName, poolCount: pool.length, alternativeProtocol,
        scoreCount: benchmarkRanked.length, quotaCount: quotaRanked.length };
}
