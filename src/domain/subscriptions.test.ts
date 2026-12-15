import { expect, test } from "vitest";
import { annualCost, emptyLedger, parseLedger, reviewSubscription, suggestedPayment, spendingReport, type Subscription } from "./subscriptions";
import { PLANS, RATE_USD_CNY } from "../generated/catalog";
const base: Subscription = { id:"1", planId:"", name:"自定义", amount:100, currency:"CNY", period:"month", purpose:"日常编程", frequency:"未使用",due:"2028-02-29" };
test("年付总额、四周费用、API 和一次性实付分开，重复用途不自动省钱",()=>{
  const items: Subscription[] = [base,{...base,id:"2",period:"year",amount:600},{...base,id:"3",period:"once",due:""},{...base,id:"4",period:"api",due:""}];
  expect(spendingReport(items,[],"2026-12-15")).toMatchObject({annual:3000,saving:0,once:100});
  expect(spendingReport(items,["2","2","3"],"2026-12-15").saving).toEqual(600);
  expect(annualCost({...base,period:"weeks",currency:"USD"})).toBeCloseTo(1300*RATE_USD_CNY);
  expect(reviewSubscription(base,items).notes.join("")).toContain("重合");
});
test("备份往返且拒绝无效日期、重复 ID、负数、额外字段与非账单数据",()=>{
  const ok={...emptyLedger(),items:[base]};
  expect(parseLedger(JSON.stringify(ok))).toEqual(ok);
  for (const items of [[base,base],[{...base,due:"2026-02-29"}],[{...base,amount:-1}],[{...base,yearly:true}],[{...base,period:"constructor"}]]){
    expect(()=>parseLedger(JSON.stringify({...ok,items}))).toThrow(/已保留/);
  }
});

test("全年总额与折月估算分开，缺少核价或周期不符时不猜金额", () => {
  const plan = { ...PLANS.find(p => p.id === "plan-0002")!, priceY: 16.67, annualTotal: 200 };
  expect(suggestedPayment(plan, "year")).toEqual({ amount: 200, estimated: false });
  const estimate = suggestedPayment({ ...plan, annualTotal: undefined }, "year");
  expect(estimate?.estimated).toBe(true);
  expect(estimate?.amount).toBeCloseTo(200.04);
  expect(suggestedPayment({ ...plan, id: "plan-999999" }, "year")).toBeNull();
  expect(suggestedPayment(plan, "weeks")).toBeNull();
  expect(suggestedPayment(plan, "api")).toBeNull();
});
