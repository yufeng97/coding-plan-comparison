import { serviceRisk, isPriceConfirmed, isRetiredPlan } from "../generated/catalog";
import { changeDisplay, isAdditionChange } from "../generated/history";

const types = [
  ["价格", ["priceM","priceY","annualTotal","autoRenewMonthly","singleMonthPrice","cur","billingUnit","seat"]],
  ["额度", ["quota","windowPeriod","quotaSharing","includedModelQuota"]],
  ["模型", ["models","modelBaseRef","modelIncludes","modelExcludes","modelAccess"]],
  ["工具", ["tools","codingSurface","ownClient"]],
  ["资格", ["availability","renewalOnly","purchaseCountries","region","accessUnstable"]],
  ["条款", ["note"]],
] as const;
export function changeTags(c: MaintenanceChange) {
  if (isAdditionChange(c)) return ["首次收录"];
  const tags = types.filter(([,keys]) => keys.some(k => c.fields.includes(k))).map(([label]) => label);
  return tags.length ? tags : ["资料"];
}
export function calendarGap(from: string, to: string) {
  return (Date.parse(to) - Date.parse(from)) / 86400000;
}

export interface ChangeNotice { date: string; labels: string[]; }
export function changeNotices(changes: MaintenanceChange[], through: string) {
  const notices: Record<string, ChangeNotice[]> = {};
  for (const c of changes) {
    const days = calendarGap(c.checkedAt, through);
    if (c.kind !== "plan" || !(days >= 0 && days < 90) || !/^plan-\d+$/.test(c.id) || isAdditionChange(c)) continue;
    (notices[c.id] ??= []).push({date:c.checkedAt,labels:changeTags(c)});
  }
  for (const entries of Object.values(notices)) entries.sort((a,b) => b.date.localeCompare(a.date));
  return notices;
}

/** 只回溯和本档连续的同币种、同周期、同席位目录价。缺失的日期和非价格变更不生成价格点。 */
export function historySummary(plan: Plan, changes: MaintenanceChange[], through: string) {
  const events = changes.filter(c => c.kind === "plan" && c.id === plan.id && c.checkedAt <= through)
    .sort((a,b) => b.checkedAt.localeCompare(a.checkedAt))
    .map(c => ({...c, display: changeDisplay(c), tags: changeTags(c), age:calendarGap(c.checkedAt,through)}));
  const current = !serviceRisk(plan) && isPriceConfirmed(plan) && !isRetiredPlan(plan) ? plan.priceM ?? null : null;
  const prices: {date:string; before:number; after:number}[] = [];
  let expected = current;
  let gap = false;
  for (const event of events) {
    if (event.display.addition) break;
    if (event.fields.some(f => ["cur","seat","billingUnit"].includes(f))) {gap=true; break;}
    if (!event.fields.includes("priceM")) continue;
    const {before, after} = event;
    if (typeof before.priceM !== "number" || before.priceM < 0 || after.priceM !== expected || expected == null) {gap=true; break;}
    prices.push({date:event.checkedAt,before:before.priceM,after:expected});
    expected=before.priceM;
  }
  const floor = prices.length && current != null ? Math.min(current, ...prices.map(p => p.before)) : null;
  return {events, prices, current, gap, floor, difference: floor != null && current != null ? current - floor : null};
}
