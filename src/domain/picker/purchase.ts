import { isFreeCodingEntry, isPersonalMonthly, isOneTimePlan, isFourWeekPlan, mainlandAccessOf, PLANS } from '../../generated/catalog';
import { billedMonthlyOnAnnualTerm, shortVendor, fmtCNY, type MetricRow } from '../core';
import { toCNY } from '../metrics';
import {
    BUDGET_EPS, PICKER_BILLING_LABELS, PICKER_UNKNOWN_PRICE, pickerAnnualExact, pickerAnnualNative,
    pickerMoney, renewsAtListPrice, type PaymentQuote,
} from './payment';
import { pickerPlanForMetric, TOOL_OWN_VENDOR, TOOL_NAMES, recommendablePlan, matchesTool, planProfile, type PlanProfile } from './profile';
import type { PickerCriteria } from './rules';

/** 以整元保存，0 仅表示免费入口。表单与旧链接共用同一校验。 */
export function validBudget(value: string) {
    return value === "any" || /^(0|[1-9]\d{0,5})$/.test(value);
}

export function budgetLimit(budget: string) {
    return budget === "any" ? Infinity : Number(budget);
}

/* 月付按单月可购价比较。只有普通月订阅缺少续费价时，才允许按标价估算。 */
function monthlyOffer(plan: Plan, mode: string) {
    const nonMonthly = isOneTimePlan(plan) || isFourWeekPlan(plan);
    const listed = (plan.priceM ?? 0) > 0;
    if (mode === "A" && listed) {
        if (plan.autoRenewMonthly != null)
            return { monthly: plan.autoRenewMonthly, inferred: false };
        const inferred = renewsAtListPrice(plan);
        return { monthly: inferred ? plan.priceM : null, inferred };
    }
    if (nonMonthly) return { monthly: null, inferred: false };
    if (mode === "Y" && (listed || (plan.priceY ?? 0) > 0))
        return { monthly: plan.priceY, inferred: false };
    if (mode === "M" && listed && plan.singleMonthPrice != null && plan.singleMonthPrice > 0)
        return { monthly: plan.singleMonthPrice, inferred: false };
    return { monthly: plan.priceM, inferred: false };
}

export function paymentQuote(plan: Plan, billing: string): PaymentQuote {
    const mode = Object.hasOwn(PICKER_BILLING_LABELS, billing) ? billing : "M";
    const annual = mode === "Y";
    const monthlyContract = annual && billedMonthlyOnAnnualTerm(plan);
    const label = monthlyContract ? "年约月付" : PICKER_BILLING_LABELS[mode]!;
    const annualApprox = annual && !monthlyContract && ((plan.priceM ?? 0) > 0 || (plan.priceY ?? 0) > 0) && pickerAnnualExact(plan) == null;
    const periodMonths = annual && !monthlyContract ? 12 : 1;
    const unavailable = (): PaymentQuote => ({
        mode, label, cur: plan.cur, available: false, inferred: false, monthlyNative: null, monthlyCNY: null,
        firstNative: null, renewalNative: null, annualNative: null, annualApprox, periodMonths,
    });

    const { monthly, inferred } = monthlyOffer(plan, mode);
    const free = plan.priceM === 0 && !annual;
    if (monthly == null || !Number.isFinite(monthly) || (free ? monthly !== 0 : monthly <= 0))
        return unavailable();

    // 年付优先取全年实付再折月，避免标价四舍五入影响预算比较。
    const annualNative = annual ? pickerAnnualNative(plan) : monthly * 12;
    const monthlyNative = annual ? (annualNative ?? 0) / 12 : monthly;
    const firstNative = periodMonths === 12 ? annualNative : monthlyNative;
    const monthlyCNY = toCNY(monthlyNative, plan.cur);
    if (!Number.isFinite(monthlyCNY)) return unavailable();
    return { mode, label, cur: plan.cur, available: true, inferred, monthlyNative, monthlyCNY,
        firstNative, renewalNative: firstNative, annualNative, annualApprox, periodMonths };
}

export function createPurchaseRules(pickerState: PickerCriteria) {
    function matchesPickerRegion(p: Plan) {
        return (pickerState.region === "all" || p.region === pickerState.region)
            && (pickerState.mainland !== "usable" || mainlandAccessOf(p)?.status !== "unsupported");
    }

    function pickerPaymentQuote(p: Plan, billing: string = pickerState.billing) {
        return paymentQuote(p, billing);
    }

    function pickerMonthlyCNY(p: Plan) { return pickerPaymentQuote(p).monthlyCNY ?? PICKER_UNKNOWN_PRICE; }

    function pickerFirstPaymentText(p: Plan) {
        const quote = pickerPaymentQuote(p);
        return (quote.annualApprox && quote.available ? "约 " : "") + pickerMoney(quote.firstNative, quote.cur);
    }

    function matchesPickerPurchase(p: Plan) { return withinBudget(p); }

    /** 按所选付款方式改写额度行的月费；套餐不符合当前选购条件时返回 null。 */
    function pickerMetricInput(m: MetricRow): MetricRow | null {
        const p = pickerPlanForMetric(m);
        if (!p || !matchesPickerPurchase(p))
            return null;
        return { ...m, priceM: pickerPaymentQuote(p).monthlyNative, cur: p.cur };
    }

    function pickerToolRelationship(p: Plan) {
        if (pickerState.tool === "pi")
            return "Pi 通过账号或订阅 Key 接入，模型与额度按" + shortVendor(p.vendor) + "的套餐计算。";
        if (pickerState.tool === "dsh")
            return "DeepSeek Harness 通过套餐 Key 接入，按" + shortVendor(p.vendor) + "的模型与额度规则扣费。";
        const vendor = TOOL_OWN_VENDOR[pickerState.tool];
        if (!vendor)
            return "";
        const tool = TOOL_NAMES[pickerState.tool];
        if (p.vendor === vendor)
            return `${tool} 自家订阅，模型与额度由 ${vendor} 提供。`;
        const modelNote = pickerState.tool === "claude" ? "；支持 Claude Code 不代表附赠 Claude 模型"
            : pickerState.tool === "codex" ? "；支持 Codex 不代表附赠 OpenAI 模型" : "";
        return `${tool} 兼容接入，模型与额度由 ${shortVendor(p.vendor)} 提供${modelNote}。`;
    }

    function priceLine(p: Plan) {
        if (p.priceM === 0)
            return "免费";
        const quote = pickerPaymentQuote(p);
        if (!quote.available)
            return "未列公开" + quote.label + "价格";
        return pickerMoney(quote.monthlyNative, p.cur) + "/月" + (quote.mode === "Y" ? (quote.periodMonths === 1 ? "（年约月付）" : "（年付折月）") : "") +
            (p.cur === "CNY" ? "" : "，约 " + fmtCNY(quote.monthlyCNY ?? 0));
    }

    function withinBudget(p: Plan) {
        if (!matchesPickerRegion(p))
            return false;
        if (pickerState.budget === "0") {
            if (!isFreeCodingEntry(p) || p.seat || p.cat === "team") return false;
        } else {
            if (!isPersonalMonthly(p)) return false;
            const quote = pickerPaymentQuote(p);
            const affordable = quote.available && quote.monthlyCNY <= budgetLimit(pickerState.budget) + BUDGET_EPS;
            if (!affordable) return false;
        }
        return matchesTool(p, pickerState.tool) && recommendablePlan(p);
    }

    function eligibleProfiles() {
        return PLANS.filter(withinBudget).map(planProfile);
    }

    function pickerEmptyReason(pool: PlanProfile[]) {
        if (pool.length) {
            const task = pickerState.task === "daily" ? "日常" : "复杂任务";
            return `有 ${pool.length} 档符合购买条件，但没有匹配到附赠的${task}模型。可以调整任务选择，或在数据表核对完整模型列表。`;
        }
        const base = PLANS.filter((p) => recommendablePlan(p) &&
            (pickerState.budget === "0" ? isFreeCodingEntry(p) : isPersonalMonthly(p)));
        const region = base.filter(matchesPickerRegion);
        if (!region.length)
            return pickerState.mainland === "usable"
                ? "当前地区与「排除不支持中国大陆」条件下没有包含编程推理额度的通用个人档。可以取消该筛选或调整地区。"
                : "所选地区没有包含编程推理额度的通用个人档。可以调整地区；国家限定套餐可在完整数据表查看。";
        const tool = region.filter((p) => matchesTool(p, pickerState.tool));
        if (!tool.length)
            return "所选地区没有匹配这个工具的通用个人档。可以改选工具或地区；自备 Key 的免费平台不等于免费推理。";
        if (!tool.some((p) => pickerPaymentQuote(p).available))
            return "符合地区与工具的套餐未列所选支付方式的明确价格。可以切换月付标价；未公开的年付价不会用于预算推荐。";
        return "当前预算没有匹配的通用套餐。可以提高预算或查看免费入口；国家限定套餐可在完整数据表查看。";
    }

    return {
        matchesPickerRegion, pickerPaymentQuote, pickerMonthlyCNY, pickerFirstPaymentText,
        matchesPickerPurchase, pickerMetricInput, pickerToolRelationship, priceLine,
        withinBudget, eligibleProfiles, pickerEmptyReason,
    };
}
