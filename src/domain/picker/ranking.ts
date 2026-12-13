import { validRouteProtocol } from '../benchmark-protocols';
import { PICKER_PRIORITY_LABELS, abilityValue } from './ability';
import { BUDGET_EPS } from './payment';
import { bandRank, catRank, hasSeparateDaily, knownTokens, multiplier, type PlanProfile } from './profile';
import type { PickerCriteria } from './rules';

type MonthlyPrice = (plan: Plan) => number;
type BetterTier = (candidate: PlanProfile, current: PlanProfile) => boolean;

function separateDailyFirst(a: PlanProfile, b: PlanProfile) {
    return Number(hasSeparateDaily(b)) - Number(hasSeparateDaily(a));
}

/* 同厂商同角色选代表档。价格优先时先比较月费，差额在容差内仍按额度选。 */
function createTierSelection(monthlyPrice: MonthlyPrice) {
    function statsForRole(profile: PlanProfile, role: ModelRole | undefined) {
        const plan = profile.p;
        return { tokens: knownTokens(plan, role), mult: multiplier(plan, role), price: monthlyPrice(plan) };
    }

    function windowStats(profile: PlanProfile) {
        return statsForRole(profile, profile.headline || profile.loose[0]);
    }

    function betterStats(candidate: ReturnType<typeof windowStats>, current: ReturnType<typeof windowStats>) {
        if (candidate.tokens !== current.tokens) return candidate.tokens > current.tokens;
        if (candidate.mult !== current.mult) return candidate.mult > current.mult;
        return candidate.price < current.price;
    }

    function betterWindow(a: PlanProfile, b: PlanProfile) {
        return betterStats(windowStats(a), windowStats(b));
    }

    function betterDailyTier(a: PlanProfile, b: PlanProfile) {
        const separate = separateDailyFirst(a, b);
        if (separate) return separate < 0;
        return betterStats(statsForRole(a, a.loose[0]), statsForRole(b, b.loose[0]));
    }

    function cheaperThen(better: BetterTier) {
        return (a: PlanProfile, b: PlanProfile) => {
            const diff = monthlyPrice(a.p) - monthlyPrice(b.p);
            return Math.abs(diff) > BUDGET_EPS ? diff < 0 : better(a, b);
        };
    }

    function representatives(list: PlanProfile[], keyOf: (profile: PlanProfile) => string, better: BetterTier = betterWindow) {
        const best = new Map<string, PlanProfile>();
        for (const profile of list) {
            const key = keyOf(profile);
            const current = best.get(key);
            if (!current || better(profile, current)) best.set(key, profile);
        }
        return [...best.values()];
    }

    return { windowStats, betterWindow, betterDailyTier, cheaperThen, representatives };
}

export function createPickerRanking(criteria: PickerCriteria, monthlyPrice: MonthlyPrice) {
    const { windowStats, betterWindow, betterDailyTier, cheaperThen, representatives } = createTierSelection(monthlyPrice);

    function pickerPriority() {
        return Object.hasOwn(PICKER_PRIORITY_LABELS, criteria.priority) ? criteria.priority : "quota";
    }

    function priorityOrder(a: PlanProfile, b: PlanProfile, roleA: ModelRole, roleB: ModelRole, withPrice: boolean) {
        const priority = pickerPriority();
        if (priority === "price" && withPrice) {
            const diff = monthlyPrice(a.p) - monthlyPrice(b.p);
            return Math.abs(diff) > BUDGET_EPS ? diff : 0;
        }
        if (priority === "ability") {
            const protocol = validRouteProtocol(criteria.protocol);
            return abilityValue(b.p, roleB, protocol) - abilityValue(a.p, roleA, protocol);
        }
        return 0;
    }

    /* 复杂任务和日常任务各自保留原来的次级排序，不能把日常分池当作复杂任务额度。 */
    function hardMainOrder(a: PlanProfile, b: PlanProfile, withPrice = true) {
        if (!a.headline || !b.headline) return 0;
        return priorityOrder(a, b, a.headline, b.headline, withPrice)
            || bandRank(b.headline.band) - bandRank(a.headline.band)
            || knownTokens(b.p, b.headline) - knownTokens(a.p, a.headline)
            || multiplier(b.p, b.headline) - multiplier(a.p, a.headline)
            || catRank(b.p) - catRank(a.p)
            || (withPrice ? monthlyPrice(a.p) - monthlyPrice(b.p) : 0);
    }

    function dailyOrder(a: PlanProfile, b: PlanProfile) {
        return priorityOrder(a, b, a.loose[0], b.loose[0], true);
    }

    function dailyMainOrder(a: PlanProfile, b: PlanProfile) {
        return dailyOrder(a, b)
            || separateDailyFirst(a, b)
            || Number(!!a.headline) - Number(!!b.headline)
            || knownTokens(b.p, b.loose[0]) - knownTokens(a.p, a.loose[0])
            || monthlyPrice(a.p) - monthlyPrice(b.p);
    }

    function preferredTier(better: BetterTier) {
        return pickerPriority() === "price" ? cheaperThen(better) : better;
    }

    function hardRepresentatives(pool: PlanProfile[]) {
        return representatives(pool.filter(x => x.headline),
            x => x.p.vendor + "|" + x.headline!.id, preferredTier(betterWindow));
    }

    function dailyRepresentatives(pool: PlanProfile[]) {
        return representatives(pool.filter(x => x.loose.length),
            x => x.p.vendor + "|" + x.loose[0]!.id, preferredTier(betterDailyTier));
    }

    function chooseHardMain(pool: PlanProfile[]) {
        return hardRepresentatives(pool).sort(hardMainOrder)[0] || null;
    }

    function chooseDailyMain(pool: PlanProfile[]) {
        return dailyRepresentatives(pool).sort(dailyMainOrder)[0] || null;
    }

    function chooseMain(pool: PlanProfile[]) {
        if (criteria.task === "daily") return chooseDailyMain(pool);
        return chooseHardMain(pool) || (criteria.task === "both" ? chooseDailyMain(pool) : null);
    }

    /* 额度无法折算且其余条件打平时，在主卡说明实际由月费决定。 */
    function priceDecidedMain(main: PlanProfile, pool: PlanProfile[]) {
        if (criteria.task === "daily" || !main.headline || knownTokens(main.p, main.headline) > 0)
            return false;
        return hardRepresentatives(pool).some(other => other.p !== main.p && hardMainOrder(main, other, false) === 0
            && monthlyPrice(other.p) > monthlyPrice(main.p) + BUDGET_EPS);
    }

    return {
        windowStats, betterWindow, representatives, betterDailyTier, pickerPriority, cheaperThen,
        hardMainOrder, hardRepresentatives, chooseHardMain, priceDecidedMain,
        dailyRepresentatives, dailyOrder, dailyMainOrder, chooseDailyMain, chooseMain,
    };
}
