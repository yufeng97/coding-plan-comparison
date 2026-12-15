import { test, expect } from "vitest";
import { PLANS } from "../generated/catalog";
import { historySummary, changeNotices } from "./plan-history";
import { nextRenewal, scheduledRenewals, renewalCalendar } from "./renewals";
import type { Subscription } from "./subscriptions";

const plan = {...PLANS.find(p => p.id === "plan-0207")!,priceM:100};
const change: MaintenanceChange = { changeId:"sample", kind:"plan", id:plan.id, name:plan.plan, vendor:plan.vendor,
  checkedAt:"2026-12-01", fields:["priceM"],before:{priceM:70},after:{priceM:100},sourceUrls:[] };
const quota = {...change, checkedAt:"2026-12-02",fields:["windowPeriod","modelExcludes"],before:{windowPeriod:"5h"},after:{windowPeriod:"week"}};
const start = {...change,checkedAt:"2026-09-04",fields:["plan","priceM"],before:{},after:{plan:"首次收录",priceM:70}};
test("变价区间只保留同口径记录，不把首次收录和改权益当作调价",()=>{
  const through="2026-12-02";
  const results=historySummary(plan,[start,quota,change],through);
  expect(results.prices).toEqual([{date:"2026-12-01", before:70,after:100}]);
  expect(results).toMatchObject({floor:70,difference:30,gap:false});
  expect(historySummary(plan,[quota,start],through).floor).toBeNull();
  for (const other of [{...change,fields:["cur","priceM"]},{...change,after:{priceM:99}}]) {
    expect(historySummary(plan,[other],through)).toMatchObject({gap:true,floor:null});
  }
  expect(changeNotices([start,quota,change,{...quota,checkedAt:"2026-09-03"},{...quota,checkedAt:"2026-12-03"}],through)[plan.id])
    .toEqual([{date:through,labels:["额度","模型"]},{date:change.checkedAt,labels:["价格"]}]);
});
const sub: Subscription = { id:"t1",planId:"",name:"测试",period:"month",amount:4231,currency:"CNY",purpose:"其他",frequency:"经常",due:"2028-01-31" };
test("闰年、月底、四周和跨年按日历计算，逾期项目不会无声跳到下期",()=>{
  expect(nextRenewal(sub)).toBe("2028-02-29");
  expect(nextRenewal({...sub,period:"year",due:"2028-02-29"})).toBe("2029-02-28");
  expect(nextRenewal({...sub,period:"weeks",due:"2026-12-15"})).toBe("2027-01-12");
  expect(scheduledRenewals([sub,{...sub,due:"2027-12-31"},{...sub,period:"api"},{...sub,due:""}],"2028-01-01").map(row=>row.days)).toEqual([-1,30]);
});
test("日历使用全天日期，限制提前量，转义内容并按字节折行",()=>{
  const cal = renewalCalendar([{...sub,name:"名字,;\\\nEND:VEVENT"+"订阅🧾".repeat(35)}, {...sub,id:"old",due:"2027-12-01"}],"2028-01-29",7,new Date("2028-01-29T01:00:00Z"));
  expect(cal.split("\r\n").every(line => new TextEncoder().encode(line).length <= 75)).toBe(true);
  expect(cal).toContain("DTSTART;VALUE=DATE:20280131");
  expect(cal).toContain("TRIGGER:-P2D");
  expect(cal.replaceAll("\r\n ","")).toContain("名字\\,\\;\\\\\\nEND:VEVENT");
  expect(cal).not.toMatch(/4231|old/);
  expect(cal.match(/\r\nEND:VEVENT/g)).toHaveLength(1);
  expect(()=>renewalCalendar([sub],"2028-02-01",1)).toThrow();
});
