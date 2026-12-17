import { API_PRICES, BENCHMARK_SUMMARY, isFreeCodingEntry, isPriceConfirmed, isPurchaseCountryAllowed, isRelay, offerable, PLANS, mainlandAccessOf } from '../../generated/catalog';
import { planProtocolScore, publicModelDisplayName, publicModelIncluded, publicScoreText, type PlanBenchmarkHit } from '../benchmarks';
import { validRouteProtocol, protocolDisplayName, ROUTE_PROTOCOLS, type RouteProtocolId } from '../benchmark-protocols';
import { activeIncludedModelText, displayModelName, fmtCNY, METRICS_ALL, metricOfferOk } from '../core';
import { computeMetrics, fmtTok, isFlagshipModelName } from '../metrics';
import { provenance } from '../provenance';
import { calculateWorkload, COST_PRESETS, COST_SCENARIOS } from '../workload';
import { additionalFeeNotes, BUDGET_EPS, type PaymentQuote } from './payment';
import { hasCodingSurface, matchesTool, metricMatchesPlan, planProfile, TOOL_NAMES, TOOL_OWN_VENDOR, type PlanProfile } from './profile';
import type { PickerCriteria } from './rules';
import { decideFit, type FitDecision, type UsageInput } from "./fit";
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

export type RouteKind = "fit" | "benchmark" | "quota" | "multi" | "native" | "value";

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
    workload?: UsageInput;
    monthlyCNY: (p: Plan) => number;
    quote: (p: Plan) => PaymentQuote;
    priceLine: (p: Plan) => string;
    ownVendorPlan: (vendor: string) => { plan: Plan; regionMiss: boolean; withinBudget: boolean; referenceContext: string } | null;
}

export interface PickerRoutesResult {
    fit?: FitDecision;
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
    fit: "var(--card-daily)",
    quota: "var(--card-daily)",
    multi: "var(--card-upgrade)",
    native: "var(--card-reference)",
    value: "var(--card-reference)",
};

const ROUTE_LABELS: Record<RouteKind, string> = {
    benchmark: "公开评测领先",
    fit: "按用量选",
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

function routeCandidate(profile: PlanProfile, protocolId: RouteProtocolId, helpers: PickerRouteHelpers) {
    const plan = profile.p;
    return {
        profile, plan,
        hit: bestScoreForPlan(plan, protocolId),
        quota: bestPlanTokenEvidence(plan),
        families: includedModelFamilies(plan),
        price: helpers.monthlyCNY(plan),
    };
}

type RouteCandidate = ReturnType<typeof routeCandidate>;

function byScore(a: RouteCandidate, b: RouteCandidate) {
    return (b.hit?.row.score ?? -1) - (a.hit?.row.score ?? -1);
}

function byQuota(a: RouteCandidate, b: RouteCandidate) {
    return (b.quota?.tokens ?? 0) - (a.quota?.tokens ?? 0);
}

function byPriceThenId(a: RouteCandidate, b: RouteCandidate) {
    return a.price - b.price || a.plan.id.localeCompare(b.plan.id);
}

/* 评测和额度路线都要有对应证据。低价路线在整个可购买池中选，不要求上榜。 */
function rankRoutes(candidates: RouteCandidate[]) {
    const scored = candidates.filter(entry => entry.hit !== null)
        .sort((a, b) => byScore(a, b) || byQuota(a, b) || byPriceThenId(a, b));
    const quantified = candidates.filter(entry => entry.quota !== null)
        .sort((a, b) => byQuota(a, b) || byScore(a, b) || byPriceThenId(a, b));
    const cheapest = [...candidates].sort((a, b) =>
        a.price - b.price || byScore(a, b) || byQuota(a, b) || a.plan.id.localeCompare(b.plan.id))[0];
    return { scored, quantified, cheapest };
}

function makeRoutePoints(
    kind: RouteKind,
    entry: RouteCandidate,
    protocolName: string,
    criteria: PickerCriteria,
    referenceContext?: string,
): string[] {
    const { plan: p, hit, quota, families } = entry;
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

    points.push(...additionalFeeNotes(p));
    const extra = meteredText(planProfile(p));
    if (extra) points.push(extra);
    if (p.quotaSharing === "shared" && points.length < 3) points.push("多个模型共用额度，不能叠加计算。");
    return points;
}

function addBudgetNote(card: RouteCardData, price: number, budget: string) {
    if (!card.reference || budget === "any" || budget === "0" || !card.plan.priceM) return;
    const limit = Number(budget);
    if (price > limit + BUDGET_EPS && !card.points.some(point => point.includes("高于")))
        card.points.push(`超出当前月预算约 ${fmtCNY(price - limit)}，供原生体验对照`);
}

/* 同一套餐只生成一张卡。首次入选的依据决定计算器型号，后续命中只补徽标。 */
function createRouteCards(criteria: PickerCriteria, protocolName: string, fit?: FitDecision) {
    const cards = new Map<string, RouteCardData>();

    function add(kind: RouteKind, entry: RouteCandidate | undefined, native?: ReturnType<PickerRouteHelpers["ownVendorPlan"]>) {
        if (!entry) return;
        const { plan, profile, hit, quota, families, price } = entry;
        const badge = kind === "fit" && !fit?.count ? "用量可能超出" : ROUTE_LABELS[kind];
        const existing = cards.get(plan.id);
        if (existing) {
            if (existing.kind !== "fit" && existing.badge !== badge && !existing.extraBadges.includes(badge))
                existing.extraBadges.push(badge);
            return;
        }
        const card: RouteCardData = {
            kind, badge, extraBadges: [], accent: ROUTE_ACCENTS[kind],
            plan, profile, benchmarkHit: hit, quotaEvidence: quota, families,
            points: makeRoutePoints(kind, entry, protocolName, criteria, native?.referenceContext),
            reference: native ? true : undefined,
            ignoreRegion: native?.regionMiss,
            referenceContext: native?.referenceContext,
        };
        if (kind === "fit" && fit?.row) {
            const { m, c, conf } = fit.row;
            card.quotaEvidence = { model: m.model, tokens: c.moLow, conf, method: m.method || "" };
            card.points.unshift(fit.reason);
        }
        addBudgetNote(card, price, criteria.budget);
        cards.set(plan.id, card);
    }

    return { cards, add };
}

function selectRoutes(
    candidates: RouteCandidate[],
    criteria: PickerCriteria,
    protocolId: RouteProtocolId,
    helpers: PickerRouteHelpers,
) {
    const protocolName = protocolDisplayName(protocolId);
    const { scored, quantified, cheapest } = rankRoutes(candidates);
    const fit = criteria.priority === "fit" && criteria.budget !== "0" && candidates.length && helpers.workload
        ? decideFit(criteria, helpers.workload, new Map(candidates.map(({ plan }) => [plan, helpers.quote(plan)]))) : undefined;
    const { cards, add } = createRouteCards(criteria, protocolName, fit);
    const stats = { fit, protocolName, scoreCount: scored.length, quotaCount: quantified.length };
    if (fit && !fit.row) return { routes: [], ...stats };
    if (fit) add("fit", candidates.find(entry => entry.plan === fit.row?.p));
    if (criteria.priority === "price") add("value", cheapest);
    if (criteria.priority === "quota") add("quota", quantified[0]);
    add("benchmark", scored[0]);
    if (criteria.priority !== "quota") add("quota", quantified[0]);

    const ownVendor = TOOL_OWN_VENDOR[criteria.tool];
    const unseen = (entry: RouteCandidate) => !cards.has(entry.plan.id);
    if (ownVendor) {
        // 唯一合格项也可能恰好是原生档，先保留其可购买资格。
        if (!cards.size) add("value", cheapest);
        const native = helpers.ownVendorPlan(ownVendor);
        if (native && !cards.has(native.plan.id))
            add("native", routeCandidate(planProfile(native.plan), protocolId, helpers), native);
    } else {
        const multi = candidates.filter(entry => entry.families.length >= 3 && unseen(entry))
            .sort((a, b) => byScore(a, b) || b.families.length - a.families.length || byQuota(a, b) || a.price - b.price);
        add("multi", multi[0]);
    }

    if (cards.size < 3)
        add("value", criteria.budget === "0" ? candidates.find(unseen) : cheapest);
    // 原生工具仅作对照，不能排在可购买项之前。
    const routes = [...cards.values()].sort((a, b) => Number(!!a.reference) - Number(!!b.reference));
    return { routes, ...stats };
}

/** 根据当前条件与合格候选池，生成纯证据驱动的多路线推荐卡（自动去重并合并多冠徽标）。 */
export function buildPickerRoutes(
    pool: PlanProfile[],
    criteria: PickerCriteria,
    helpers: PickerRouteHelpers,
): PickerRoutesResult {
    const protocolId = validRouteProtocol(criteria.protocol);
    const apiRef = buildApiReference(criteria, protocolId);
    const candidates = pool.map(profile => routeCandidate(profile, protocolId, helpers));
    const { routes, fit, protocolName, scoreCount, quotaCount } = selectRoutes(candidates, criteria, protocolId, helpers);
    const alternativeProtocol = criteria.priority === "ability" && !scoreCount
        ? ROUTE_PROTOCOLS.find(([id]) => id !== protocolId && pool.some(({ p }) => bestScoreForPlan(p, id))) : undefined;
    return { routes, fit, apiRef, protocolId, protocolName, poolCount: pool.length, alternativeProtocol, scoreCount, quotaCount };
}
