import { PLANS, serviceRisk, priceCheckOf, isOneTimePlan, isFourWeekPlan, isPriceConfirmed, isPersonalMonthly } from "../generated/catalog";
import { planTitle } from "./core";
import { toCNY } from "./metrics";
import { paymentQuote } from "./picker/purchase";
import { additionalFeeNotes } from "./picker/payment";
import { recommendablePlan } from "./picker/profile";
import { usageStatement, sharedPoolReview } from "./usage-statement";
import type { UsageSummary } from "./usage-import";

export const periods = { month: "每月", year: "每年", weeks: "每 4 周", api: "API 月支出", once: "一次性" };
export const currencies = ["CNY", "USD", "INR"] as const;
export const frequency = ["高频", "经常", "偶尔", "未使用", "未记录"] as const;
export const purposes = ["日常编程", "复杂任务", "代码补全", "API 调用", "团队协作", "其他"] as const;
export interface Subscription {
  id: string;
  planId: string;
  name: string;
  period: keyof typeof periods;
  currency: Plan["cur"];
  amount: number;
  purpose: typeof purposes[number];
  frequency: typeof frequency[number];
  due: string;
}
export interface SavedReview {
  date: string; count: number; annual: number; saving: number; once: number;
}
export interface Ledger { version: 1; items: Subscription[]; reports: SavedReview[] }
export const emptyLedger = (): Ledger => ({version: 1, items: [], reports: []});
export const money = (value: number) => "¥" + value.toLocaleString("zh-CN", {maximumFractionDigits: 2});
export const recurring = (period: Subscription["period"]) => period !== "api" && period !== "once";
export const validDay = (day: string) => /^(?:19|20|21)\d\d-\d\d-\d\d$/.test(day) &&
  Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
export function localDay(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}
export function suggestedPeriod(p: Plan): Subscription["period"] {
  if (isOneTimePlan(p)) return "once";
  if (isFourWeekPlan(p)) return "weeks";
  return p.priceM == null && p.priceY != null ? "year" : "month";
}
export function suggestedPayment(p: Plan, period: Subscription["period"]) {
  if (serviceRisk(p) || !priceCheckOf(p) || !isPriceConfirmed(p) || period === "api") return null;
  if (period === "month" || period === "year") {
    const quote = paymentQuote(p, period === "year" ? "Y" : "M");
    if (quote.firstNative == null || (period === "year" && quote.periodMonths !== 12)) return null;
    return { amount: quote.firstNative, estimated: quote.annualApprox };
  }
  if (period !== suggestedPeriod(p) || p.priceM == null) return null;
  return { amount: p.priceM, estimated: false };
}

function object(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}
function validAmount(value: unknown, max = 1e8): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max;
}
export function validItem(x: unknown): x is Subscription {
  if (!object(x) || Object.keys(x).length !== 9) return false;
  return typeof x.id === "string" && /^[a-zA-Z0-9-]{1,64}$/.test(x.id)
    && typeof x.name === "string" && !!x.name.trim() && x.name.length <= 96 && !/[\x00-\x1f]/.test(x.name)
    && typeof x.planId === "string" && (!x.planId || /^plan-\d{4,}$/.test(x.planId))
    && typeof x.period === "string" && Object.hasOwn(periods, x.period)
    && currencies.some(c => c === x.currency) && validAmount(x.amount)
    && purposes.some(p => p === x.purpose) && frequency.some(f => f === x.frequency)
    && typeof x.due === "string" && (!x.due || (x.period !== "api" && x.period !== "once" && validDay(x.due)));
}
function validReport(x: unknown): x is SavedReview {
  return object(x) && Object.keys(x).length === 5 && typeof x.date === "string" && validDay(x.date)
    && validAmount(x.count, 200) && Number.isInteger(x.count) && validAmount(x.annual, 1e14)
    && validAmount(x.saving, x.annual) && validAmount(x.once, 1e14);
}
export function parseLedger(text: string): Ledger {
  const bad = new Error("备份格式或金额、日期无效，原账单已保留。请使用本页导出的 JSON 文件。");
  if (text.length > 1_000_000) throw bad;
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw bad; }
  if (!object(data) || data.version !== 1 || Object.keys(data).length !== 3
    || !Array.isArray(data.items) || data.items.length > 200 || !data.items.every(validItem)
    || new Set(data.items.map(x => x.id)).size !== data.items.length
    || !Array.isArray(data.reports) || data.reports.length > 60 || !data.reports.every(validReport)) throw bad;
  return { version: 1, items: data.items, reports: data.reports };
}

export function annualCost(item: Subscription) {
  const times = {month: 12, year: 1, weeks: 13, api: 12, once: 0};
  return toCNY(item.amount, item.currency) * times[item.period];
}

export function spendingReport(items: Subscription[], excluded: string[], date: string): SavedReview {
  const annual = items.reduce((total, i) => total + annualCost(i), 0);
  const saving = items.filter(i => excluded.includes(i.id)).reduce((total, i) => total + annualCost(i), 0);
  const once = items.filter(i => i.period === "once").reduce((total, i) => total + toCNY(i.amount, i.currency), 0);
  return { date, annual, count: items.length, saving, once };
}

export function reviewSubscription(item: Subscription, items: Subscription[]) {
  const plan = PLANS.find(p => p.id === item.planId);
  const notes = plan ? additionalFeeNotes(plan) : [];
  if (serviceRisk(plan)) notes.push("高风险 · 建议暂停充值和续费。此处只按账单实付统计。");
  if (item.planId && !plan) notes.push("原档位已不在当前目录，按记录的实付金额核算。");
  if (item.frequency === "未使用" || item.frequency === "偶尔") notes.push("低频使用，先核对是否依赖独有功能。");
  const overlap = items.filter(other => other !== item && other.id !== item.id && recurring(item.period) && recurring(other.period) &&
    (item.planId && item.planId === other.planId || item.purpose !== "其他" && other.purpose === item.purpose));
  if (overlap.length) notes.push("用途或档位与" + overlap.slice(0,3).map(o => "「" + o.name + "」").join("、") + (overlap.length > 3 ? "等 " + overlap.length + " 项" : "") + "重合，需核对账号、席位和额度能否替代。");
  if (item.period === "api") notes.push("按最近一个月开销年化，实际费用取决于后续用量。");
  const alternatives = plan && isPersonalMonthly(plan) && (item.period === "month" || item.period === "year")
    ? PLANS.filter(p => p.id !== plan.id && p.vendor === plan.vendor && p.region === plan.region && isPersonalMonthly(p) && recommendablePlan(p))
      .flatMap(p => {
        const quote = paymentQuote(p, item.period === "year" ? "Y" : "M");
        if (!quote.available || quote.monthlyCNY >= annualCost(item) / 12) return [];
        return [{plan: p, name: planTitle(p), fees: additionalFeeNotes(p), quote, difference: annualCost(item) / 12 - quote.monthlyCNY}];
      }).sort((a,b) => a.quote.monthlyCNY - b.quote.monthlyCNY) : [];
  return { notes, plan, alternatives };
}

/* 仅将整月、同池、可比周期和型号均有证据的用量用于档位核对。 */
export function checkUsage(usage: UsageSummary, item: Subscription | undefined) {
  const bill = usageStatement(usage, usage.activeDays || 1, "");
  const plan = PLANS.find(p => p.id === item?.planId);
  const review = plan && item && (item.period === "month" || item.period === "year")
    ? sharedPoolReview(usage, bill.factor, PLANS.filter(p => p.vendor === plan.vendor && p.region === plan.region &&
      isPersonalMonthly(p) && recommendablePlan(p)), p => paymentQuote(p, item.period === "year" ? "Y" : "M")) : null;
  const anchor = review?.tiers.find(t => t.plan.id === item?.planId);
  const best = anchor && review?.reliablePeriod && !bill.unknown ? review.best : null;
  const delta = best && item ? annualCost(item) / 12 - best.quote.monthlyCNY : null;
  return { bill, review, anchor, best, delta };
}
