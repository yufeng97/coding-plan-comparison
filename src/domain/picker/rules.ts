import { isFreeCodingEntry, isPersonalMonthly, PLANS } from '../../generated/catalog';
import { publicScoreText, planCodingBenchmarks } from '../benchmarks';
import { protocolDisplayName, validRouteProtocol } from '../benchmark-protocols';
import { planTitle } from '../core';
import { fmtTok } from '../metrics';
import { abilityHit } from './ability';
import { BUDGET_EPS } from './payment';
import {
    knownTokens, multiplier, recommendablePlan, matchesTool, planProfile, hasSeparateDaily,
    catRank, tokenEvidence, dailyQuotaSignal, type PlanProfile,
} from './profile';
import { budgetLimit, createPurchaseRules } from './purchase';
import { createPickerRanking } from './ranking';
import { roleDisplayName, tokenEvidenceText } from './text';
import { cheaperTiersFor, nextTierFor, taskRole, upgradeText } from './tiers';

/** 「帮我选」的选购条件：预算、地区、工具、任务、付款方式、排序偏好与公开评测协议（取值经 URL 白名单校验）。 */
export interface PickerCriteria { routine?: string; reserve?: string; budget: string; region: string; tool: string; task: string; billing: string; priority: string; mainland?: string; protocol?: string; }

const UPGRADE_CEILINGS: Record<string, number> = { "0": 100, "100": 200, "200": 500, "500": 1000 };

function suitsTask(profile: PlanProfile, task: string) {
    if (task === "daily") return profile.loose.length > 0;
    if (task === "hard") return !!profile.headline;
    return !!profile.headline || profile.loose.length > 0;
}

/* 原生订阅若没有附赠的复杂任务模型，优先参考可按量使用的档位。 */
function vendorTaskPool(profiles: PlanProfile[], task: string) {
    const included = profiles.filter(profile => suitsTask(profile, task));
    if (included.length) return { candidates: included, taskNote: "" };
    if (task !== "daily") {
        const metered = profiles.filter(profile => !profile.headline && profile.metered.some(role => role.task === "hard"));
        if (metered.length)
            return { candidates: metered, taskNote: "复杂任务模型在按量池，需核对额度与费用" };
    }
    return { candidates: profiles, taskNote: "所选任务的模型支持需另行核对" };
}

function vendorRegionNote(plans: Plan[], criteria: PickerCriteria) {
    if (criteria.mainland === "usable" && plans.some(p => criteria.region === "all" || p.region === criteria.region))
        return "官方支持地区不含中国大陆，仅供参考";
    return "当前地区不符合，仅供参考";
}

/** 推荐规则只依赖调用方传入的选购条件与审计目录；state/picker.ts 把它绑定到共享条件。 */
export function createPickerRules(pickerState: PickerCriteria) {
    const purchase = createPurchaseRules(pickerState);
    const { pickerPaymentQuote, pickerMonthlyCNY, matchesPickerRegion } = purchase;
    const { windowStats, betterWindow, ...ranking } = createPickerRanking(pickerState, pickerMonthlyCNY);

    function cheaperTiers(main: PlanProfile) {
        return cheaperTiersFor(main, pickerState, purchase);
    }

    /* 升级只跨到紧邻的预算档，1000 元及不限预算时才允许查看所有价格。 */
    function upgradeBudgetCeiling() {
        return UPGRADE_CEILINGS[pickerState.budget] || Infinity;
    }

    /* 原生订阅先看地区内的任务适配档，超预算时只展示最便宜的一档。 */
    function ownVendorPlan(vendor: string) {
        const plans = PLANS.filter(plan => plan.vendor === vendor
            && (isPersonalMonthly(plan) || (pickerState.budget === "0" && isFreeCodingEntry(plan)))
            && recommendablePlan(plan) && matchesTool(plan, pickerState.tool));
        if (!plans.length) return null;

        const inRegion = plans.filter(matchesPickerRegion);
        const regionMiss = !inRegion.length;
        const profiles = (regionMiss ? plans : inRegion).map(planProfile);
        const { candidates, taskNote } = vendorTaskPool(profiles, pickerState.task);
        const priced = candidates.filter(profile => pickerPaymentQuote(profile.p).available);
        const limit = budgetLimit(pickerState.budget) + BUDGET_EPS;
        const affordable = priced.filter(profile => pickerMonthlyCNY(profile.p) <= limit);
        const withinBudget = affordable.length > 0;
        const picked = withinBudget
            ? ranking.chooseMain(affordable) || affordable[0]!
            : priced.sort((a, b) => pickerMonthlyCNY(a.p) - pickerMonthlyCNY(b.p))[0] || candidates[0]!;

        const budgetNote = !priced.length ? "所选付款方式未列价格" : !withinBudget ? "高于当前预算"
            : pickerState.budget !== "any" ? "预算内按任务与公开额度选档" : "";
        const regionNote = regionMiss ? vendorRegionNote(plans, pickerState) : "";
        const referenceContext = [budgetNote, regionNote, taskNote].filter(Boolean).join("。");
        return { plan: picked.p, regionMiss, withinBudget, referenceContext };
    }

    const { withinBudget, eligibleProfiles, pickerEmptyReason, ...pricing } = purchase;
    return {
        ...pricing, windowStats, betterWindow, withinBudget, eligibleProfiles, ...ranking,
        cheaperTiers, upgradeBudgetCeiling, ownVendorPlan, pickerEmptyReason,
    };
}

type PickerRules = ReturnType<typeof createPickerRules>;

/* 补充档依次比较免费资格、独立日常池、额度证据、纯日常档、额度、倍率和月费。 */
function supplementOrder(a: PlanProfile, b: PlanProfile, monthlyPrice: PickerRules["pickerMonthlyCNY"]) {
    return Number(isFreeCodingEntry(b.p)) - Number(isFreeCodingEntry(a.p))
        || Number(hasSeparateDaily(b)) - Number(hasSeparateDaily(a))
        || dailyQuotaSignal(b.p, b.loose[0]) - dailyQuotaSignal(a.p, a.loose[0])
        || Number(!!a.headline) - Number(!!b.headline)
        || knownTokens(b.p, b.loose[0]) - knownTokens(a.p, a.loose[0])
        || multiplier(b.p, b.loose[0]) - multiplier(a.p, a.loose[0])
        || monthlyPrice(a.p) - monthlyPrice(b.p);
}

function createChoiceExplanations(pickerState: PickerCriteria, rules: PickerRules) {
    const { pickerMonthlyCNY, priceLine, representatives, pickerPriority } = rules;

    function candidateRole(profile: PlanProfile) {
        return taskRole(profile, pickerState.task).role;
    }

    function abilityText(profile: PlanProfile) {
        const hit = abilityHit(profile.p, candidateRole(profile), validRouteProtocol(pickerState.protocol));
        return hit ? `第 ${hit.row.rank}/${hit.protocol.total} 名 · ${publicScoreText(hit.row.score, hit.protocol.unit)}` : "未上榜";
    }

    function quotaEvidenceText(profile: PlanProfile) {
        const evidence = tokenEvidence(profile.p, candidateRole(profile));
        return evidence ? `约 ${fmtTok(evidence.tokens)}/月 · 置信${evidence.conf}` : "未公开";
    }

    function peerNote(main: PlanProfile, pool: PlanProfile[]) {
        const headline = main.headline;
        if (!headline || knownTokens(main.p, headline) <= 0)
            return "";
        const sameBand = pool.filter(profile => profile.headline && profile.p.vendor !== main.p.vendor
            && profile.headline.band === headline.band);
        const peers = representatives(sameBand, profile => profile.p.vendor);
        const top = peers.filter(peer => knownTokens(peer.p, peer.headline) <= 0)
            .sort((a, b) => Number(/code/i.test(b.p.plan)) - Number(/code/i.test(a.p.plan))
                || catRank(b.p) - catRank(a.p)
                || pickerMonthlyCNY(b.p) - pickerMonthlyCNY(a.p)
                || a.p.vendor.localeCompare(b.p.vendor, "zh"))[0];
        if (!top)
            return "";
        return `同预算还能买 ${planTitle(top.p)}（${roleDisplayName(top.p, top.headline)}）。它的额度没有可按官方规则折算的依据，所以主计划用了能估出额度的这一档。`;
    }

    /* 公开编程评测默认只作模型能力参考；选「模型能力优先」时按所选协议参与排序。 */
    function benchmarkRankingNote() {
        return pickerPriority() === "ability" ? `本次按 ${protocolDisplayName(pickerState.protocol)} 参与排序` : "不参与推荐排序";
    }

    function pickerChoiceReason(profile: PlanProfile) {
        const { role, daily } = taskRole(profile, pickerState.task);
        const parts = [`${role ? roleDisplayName(profile.p, role) : "附赠模型"} 符合所选任务，月费 ${priceLine(profile.p)}，满足当前预算、地区与工具条件`];
        if (daily && hasSeparateDaily(profile))
            parts.push("日常模型与复杂任务模型明确分池，日常选择优先考虑这类额度");
        const evidence = tokenEvidenceText(profile.p, role);
        if (evidence)
            parts.push(`额度可按官方规则折算：${evidence}，可核对用量`);
        else
            parts.push("可用 token 总量没有可按官方规则折算的依据，主要按模型用途、公开额度规则和月费比较");
        if (pickerPriority() === "ability") {
            const protocol = validRouteProtocol(pickerState.protocol), name = protocolDisplayName(protocol);
            parts.push(abilityHit(profile.p, role, protocol) ? `已按 ${name} 已公布成绩优先排序` : `主力模型未进入 ${name}，按额度与月费比较`);
        }
        else if (planCodingBenchmarks(profile.p, role).length)
            parts.push("卡片上的公开编程评测只作模型能力参考，不参与排序");
        if (pickerPriority() === "price")
            parts.push("已按所选付款方式的月均价优先选档");
        return parts.join("；") + "。";
    }

    return { candidateRole, abilityText, quotaEvidenceText, peerNote, benchmarkRankingNote, pickerChoiceReason };
}

/* 升降档与组合方案的推算由需要这些明细的视图单独绑定。 */
export function createPickerGuidance(pickerState: PickerCriteria, rules: ReturnType<typeof createPickerRules>) {
    const { matchesPickerRegion, pickerMonthlyCNY, hardMainOrder, hardRepresentatives, dailyRepresentatives, dailyMainOrder, chooseMain } = rules;
    const { candidateRole, abilityText, quotaEvidenceText, peerNote, benchmarkRankingNote, pickerChoiceReason } = createChoiceExplanations(pickerState, rules);

    /* 对比表与推荐摘要共用主计划优先的顺序。 */
    function rankedCandidates(pool: PlanProfile[], main: PlanProfile | null, limit = 3) {
        if (!main) return [];
        const task = pickerState.task;
        const hard = task === "daily" ? [] : hardRepresentatives(pool).sort(hardMainOrder);
        const daily = task === "hard" ? [] : dailyRepresentatives(pool)
            .filter(profile => task === "daily" || !profile.headline)
            .sort(dailyMainOrder);
        const list = [main];
        for (const profile of hard.concat(daily)) {
            if (list.length >= limit) break;
            if (!list.some(item => item.p === profile.p)) list.push(profile);
        }
        return list;
    }

    function nextTier(current: PlanProfile) {
        return nextTierFor(current, pickerState, rules);
    }

    function unlockText(current: PlanProfile, next: PlanProfile) {
        return upgradeText(current, next, pickerState.task);
    }

    function dailyEntries(pool: PlanProfile[], main: PlanProfile) {
        /* 主计划候选可以只看月付档，补充池还须包含真正免费且附赠推理的入口。
           免费工具/BYOK、团队与国家限定档仍按同一资格规则排除。 */
        const seen = new Set(pool.map((x) => x.p));
        const free = PLANS.filter((p) => !seen.has(p) && !p.seat && p.cat !== "team" &&
            isFreeCodingEntry(p) && recommendablePlan(p) &&
            matchesPickerRegion(p) && matchesTool(p, pickerState.tool)).map(planProfile);
        return pool.concat(free).filter((x) => x.p !== main.p && x.p.vendor !== main.p.vendor && (x.internalDaily.length || (!x.headline && x.loose.length)));
    }

    function pickSupplement(main: PlanProfile, pool: PlanProfile[]) {
        const candidates = dailyEntries(pool, main).sort((a, b) => supplementOrder(a, b, pickerMonthlyCNY));
        const remain = budgetLimit(pickerState.budget) - pickerMonthlyCNY(main.p);
        const fit = candidates.filter(profile => pickerMonthlyCNY(profile.p) <= remain + BUDGET_EPS);
        const dreamed = candidates.find(profile => hasSeparateDaily(profile) && pickerMonthlyCNY(profile.p) > remain + BUDGET_EPS);
        return { chosen: fit[0] || null, dreamed: dreamed || null, remain };
    }

    /* 第一档优先找其他厂商的低价档，第二档按当前偏好选，尽量来自不同厂商。 */
    function alternativeProfiles(pool: PlanProfile[], main: PlanProfile | null, shownIds: Set<string> = new Set()) {
        if (!main) return [];
        const suitable = pool.filter(profile => profile.p !== main.p && !shownIds.has(profile.p.id) && suitsTask(profile, pickerState.task));
        const byPrice = suitable.slice().sort((a, b) => pickerMonthlyCNY(a.p) - pickerMonthlyCNY(b.p));
        const first = byPrice.find(profile => profile.p.vendor !== main.p.vendor) || byPrice[0];
        if (!first) return [];
        const remaining = suitable.filter(profile => profile !== first);
        const different = remaining.filter(({ p }) => p.vendor !== main.p.vendor && p.vendor !== first.p.vendor);
        const second = chooseMain(different.length ? different : remaining);
        return second ? [first, second] : [first];
    }

    return {
        rankedCandidates, candidateRole, abilityText, quotaEvidenceText, peerNote, nextTier, unlockText,
        dailyEntries, pickSupplement, benchmarkRankingNote, pickerChoiceReason, alternativeProfiles,
    };
}
