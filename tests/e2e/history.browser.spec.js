"use strict";
const {test,expect} = require("@playwright/test");
const fs = require("node:fs");
const { MAINTENANCE, catalog } = require("./helpers");

const events = id => MAINTENANCE.changes.filter(c => c.kind==="plan" && c.id===id);

test("价格与权益保留核查依据，时间筛选、同价变更和空历史均可读", async ({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.emulateMedia({colorScheme:"dark"});
  const record = MAINTENANCE.changes.find(c => c.id==="plan-0207" && c.checkedAt==="2026-12-13" && c.fields.includes("priceM"));
  await page.goto("/history/"+record.id+"/#timeline");
  const timeline = page.getByRole("region",{name:"价格与权益历史"});
  await expect(timeline.getByRole("article").filter({hasText:record.checkedAt}).first()).toContainText("原为 "+record.before.priceM);
  await expect(timeline.getByRole("link",{name:/核查来源/}).first()).toHaveAttribute("href",/^https?:/);
  const ratio = await timeline.locator(".spend-summary strong").last().evaluate(el=>{
    const luminance = color => color.match(/\d+/g).slice(0,3).reduce((sum,n,i)=>{
      const value=Number(n)/255;
      return sum+[0.2126,0.7152,0.0722][i]*(value<=0.04045?value/12.92:((value+0.055)/1.055)**2.4);
    },0);
    const x=luminance(getComputedStyle(el).color),y=luminance(getComputedStyle(el.parentElement).backgroundColor);
    return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);
  });
  expect(ratio).toBeGreaterThan(4.5);
  const sample = catalog.PLANS.find(p=>events(p.id).some(c=>Date.parse(MAINTENANCE.generatedAt)-Date.parse(c.checkedAt)>=30*86400000));
  await page.goto("/history/"+sample.id+"/#timeline");
  for(const days of [30,90,0]){
    const button = timeline.getByRole("button",{name:days?"近 "+days+" 天":"全部记录"});
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed","true");
    const count=events(sample.id).filter(c=>!days || Date.parse(MAINTENANCE.generatedAt)-Date.parse(c.checkedAt)<days*86400000).length;
    await expect(timeline.getByRole("article")).toHaveCount(count);
  }
  await page.goto("/history/plan-0256/#timeline");
  await expect(timeline.getByRole("article").filter({hasText:"2026-12-14"}).first()).toContainText("额度");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  const blank=catalog.PLANS.find(p=>!events(p.id).length);
  await page.goto("/history/"+blank.id+"/");
  await expect(timeline).toContainText("尚无已确认变更");
  await expect(timeline).toContainText("记录不足");
});

test("续费清单展示已确认变更，导出下一期日历，确认后才更新本机日期",async ({page})=>{
  await page.clock.setFixedTime(new Date(2028,0,25,12));
  await page.setViewportSize({width:375,height:812});
  const latest = MAINTENANCE.changes.find(c=>c.kind==="plan" && !catalog.changeDisplay(c).addition && catalog.PLANS.some(p=>p.id===c.id));
  await page.goto("/subscriptions/#add="+latest.id);
  await page.getByLabel("付款周期").selectOption("month");
  await page.getByLabel(/实际付款/).fill("425.09");
  await page.getByLabel(/下次续费日/).fill("2028-01-31");
  await page.getByRole("button",{name:"添加到账单"}).click();
  const panel=page.getByRole("region",{name:"续费清单"});
  await expect(panel).toContainText("7 天内 1 项");
  await expect(panel.getByRole("link",{name:/条变更/})).toHaveAttribute("href","../history/"+latest.id+"/#timeline");
  await page.getByLabel("日历提醒").selectOption("3");
  const [file]=await Promise.all([page.waitForEvent("download"),panel.getByRole("button",{name:"导出续费日历"}).click()]);
  const contents=fs.readFileSync(await file.path(),"utf8");
  expect(contents).toContain("DTSTART;VALUE=DATE:20280131");
  expect(contents).toContain("TRIGGER:-P3D");
  expect(contents).not.toContain("425.09");
  expect(contents).not.toContain("RRULE");
  await panel.getByRole("button",{name:/确认已付，顺延至 2028-02-29/}).click();
  await page.reload();
  await expect(panel).toContainText("2028-02-29");
  await expect(panel).toContainText("7 天内 0 项");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
