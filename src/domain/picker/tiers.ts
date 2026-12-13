import { isPersonalMonthly, PLANS, resolvedField } from '../../generated/catalog';
import { trunc } from '../core';
import { BUDGET_EPS } from './payment';
import { bandRank, matchesTool, metricForRole, planProfile, recommendablePlan, type PlanProfile, type RoleMetric } from './profile';
import type { PickerCriteria, createPickerRules } from './rules';
import { claudeUsageLimits, codexUltrafastLimits, codexUsageLimits, roleDisplayName, tokSpan, roleUseText } from './text';

type TierPrices = Pick<ReturnType<typeof createPickerRules>, "matchesPickerRegion" | "pickerMonthlyCNY">;
type UpgradeRules = TierPrices & Pick<ReturnType<typeof createPickerRules>, "pickerPaymentQuote" | "upgradeBudgetCeiling">;

export function taskRole(profile: PlanProfile, task: string) {
    if (task === "daily" || !profile.headline)
        return { daily: true, role: profile.loose[0] };
    return { daily: false, role: profile.headline };
}

/* 日常档可以在多个日常模型中匹配，复杂任务只看主力模型。 */
function matchingRole(profile: PlanProfile, role: ModelRole | undefined, daily: boolean) {
    if (!role) return null;
    if (daily) return profile.loose.find(candidate => candidate.id === role.id);
    return profile.headline?.id === role.id ? profile.headline : null;
}

function vendorTiers(current: PlanProfile, criteria: PickerCriteria, rules: TierPrices) {
    return PLANS.filter(plan => plan.vendor === current.p.vendor && isPersonalMonthly(plan)
        && recommendablePlan(plan) && rules.matchesPickerRegion(plan) && matchesTool(plan, criteria.tool));
}

/* 按最近的低价档优先，补回主计划按最大额度选档时跳过的中间档。 */
export function cheaperTiersFor(main: PlanProfile, criteria: PickerCriteria, rules: TierPrices) {
    const { role, daily } = taskRole(main, criteria.task);
    if (!role) return [];
    const priceLimit = rules.pickerMonthlyCNY(main.p) - BUDGET_EPS;
    return vendorTiers(main, criteria, rules)
        .filter(plan => rules.pickerMonthlyCNY(plan) < priceLimit)
        .map(planProfile)
        .filter(profile => matchingRole(profile, role, daily))
        .sort((a, b) => rules.pickerMonthlyCNY(b.p) - rules.pickerMonthlyCNY(a.p));
}

/* 升级先找同一模型的最低价档，找不到才考虑解锁更强的复杂任务模型。 */
export function nextTierFor(current: PlanProfile, criteria: PickerCriteria, rules: UpgradeRules): PlanProfile | null {
    const { role, daily } = taskRole(current, criteria.task);
    const minPrice = rules.pickerMonthlyCNY(current.p) + BUDGET_EPS;
    const ceiling = rules.upgradeBudgetCeiling() + BUDGET_EPS;
    let sameRole: PlanProfile | null = null;
    let stronger: PlanProfile | null = null;
    for (const plan of vendorTiers(current, criteria, rules)) {
        if (!rules.pickerPaymentQuote(plan).available) continue;
        const price = rules.pickerMonthlyCNY(plan);
        if (price <= minPrice || price > ceiling) continue;
        const profile = planProfile(plan);
        if (matchingRole(profile, role, daily)) {
            if (!sameRole || price < rules.pickerMonthlyCNY(sameRole.p)) sameRole = profile;
        } else if (criteria.task !== "daily" && hasStrongerModel(current, profile)) {
            if (!stronger || price < rules.pickerMonthlyCNY(stronger.p)) stronger = profile;
        }
    }
    return sameRole ?? stronger;
}

function hasStrongerModel(current: PlanProfile, next: PlanProfile) {
    return !!next.headline && (!current.headline || bandRank(next.headline.band) > bandRank(current.headline.band));
}

function reliable(metric: RoleMetric | null): metric is RoleMetric {
    return !!metric && (metric.conf === "高" || metric.conf === "中");
}

function quotaChange(current: PlanProfile, next: PlanProfile, role: ModelRole, nextRole: ModelRole) {
    if (next.p.id === "plan-0003" || next.p.id === "plan-0004")
        return claudeUsageLimits(next.p) + "。";
    if (next.p.id === "plan-0011" || next.p.id === "plan-0012")
        return codexUsageLimits(next.p) + "。";
    const before = metricForRole(current.p, role);
    const after = metricForRole(next.p, nextRole);
    if (reliable(before) && reliable(after)) {
        if (current.windowPeriod === "5h" && next.windowPeriod === "5h" && before.c.fLow != null && after.c.fLow != null) {
            const conf = before.conf === "高" && after.conf === "高" ? "" : "（按官方额度规则统一折算，置信中）";
            return `5 小时窗口从大约 ${tokSpan(before.c, "fLow", "fHigh")} tokens 提到 ${tokSpan(after.c, "fLow", "fHigh")} tokens${conf}，加的钱换来更大的窗口。`;
        }
        if (before.c.moLow != null && before.c.moLow > 0 && after.c.moLow != null) {
            const ratio = (after.c.moLow / before.c.moLow).toFixed(1);
            return `每月可用额度约从 ${tokSpan(before.c, "moLow", "moHigh")} 提到 ${tokSpan(after.c, "moLow", "moHigh")} tokens（统一假设折算），约 ${ratio} 倍。`;
        }
    }
    const quota = resolvedField(next.p, "quota");
    const multiple = quota.match(/(\d+(?:\.\d+)?)\s*×\s*(Pro|Plus|Lite|Standard)/i);
    if (multiple)
        return `官方额度是 ${multiple[1]}× ${multiple[2]}，具体重置周期以官方说明为准。`;
    return `未公开的额度差不能按价格推算；请核对官网。额度原文：${trunc(quota, 72)}`;
}

export function upgradeText(current: PlanProfile, next: PlanProfile, task: string) {
    if (next.p.id === "plan-0013") return codexUltrafastLimits;
    const { role, daily } = taskRole(current, task);
    const nextRole = matchingRole(next, role, daily);
    if (role && nextRole) {
        const currentModel = roleDisplayName(current.p, role);
        const nextModel = roleDisplayName(next.p, nextRole);
        const models = currentModel === nextModel ? `模型仍是 ${nextModel}。` : `当前 ${currentModel}；升级档列出 ${nextModel}。`;
        return models + quotaChange(current, next, role, nextRole);
    }
    const dailyModels = () => next.loose.map(r => roleDisplayName(next.p, r)).join("、");
    const quotaText = () => `额度原文：${trunc(resolvedField(next.p, "quota"), 80)}`;
    if (daily && next.loose.length)
        return `这档带日常模型 ${dailyModels()}。${quotaText()}`;
    if (hasStrongerModel(current, next))
        return `这档才能把复杂任务模型换成 ${roleDisplayName(next.p, next.headline)}。${roleUseText(next.headline)}。`;
    if (next.loose.length)
        return `这档带日常模型 ${dailyModels()}。${roleUseText(next.loose[0])}。`;
    return quotaText();
}
