"use strict";
const {test,expect} = require("@playwright/test");
const fs = require("node:fs");
const { catalog, waitForApp } = require("./helpers");

async function fileFrom(page, name) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button",{name,exact:true}).click()]);
  return fs.readFileSync(await dl.path());
}
async function add(page,name,period,value) {
  await page.getByRole("button",{name:/＋ 添加支出/}).click();
  await page.getByLabel("支出名称").fill(name);
  await page.getByLabel("付款周期").selectOption(period);
  await page.getByLabel(/实际付款/).fill(String(value));
  await page.getByLabel("使用频率").selectOption("偶尔");
  await page.getByRole("button",{name:"添加到账单"}).click();
}

test("空账单优先记账，零元记录仍汇总，移除最后一笔后保留报告和恢复入口", async ({page}) => {
  await page.setViewportSize({width:375,height:812});
  await page.goto("/subscriptions/");
  const summary = page.locator(".desk .spend-summary");
  const start = page.getByRole("heading", {name:"先记一笔实际支出"});
  const button = page.getByRole("button", {name:/＋ 添加支出/});
  await expect(summary).toHaveCount(0);
  await expect(start).toBeVisible();
  await expect(button).toBeInViewport({ratio:1});
  await expect(page.getByRole("link", {name:"去搜索套餐"})).toHaveAttribute("href","../discover/");
  await page.getByText("如何折算月均和全年支出").click();
  await expect(page.getByText(/按实际付款年化/)).toBeVisible();
  await button.click();
  await expect(page.getByLabel("关联套餐")).toBeFocused();
  await page.getByRole("button", {name:"取消",exact:true}).click();
  await expect(button).toBeFocused();
  await add(page,"试用期","month",0);
  await expect(start).toHaveCount(0);
  await expect(summary).toContainText("共 1 项记录");
  await expect(summary.locator("strong").first()).toHaveText("¥0");
  await page.getByRole("button",{name:"保存本次报告"}).click();
  await page.getByRole("button",{name:"移除",exact:true}).click();
  await page.getByRole("button",{name:"确认移除"}).click();
  await expect(button).toBeFocused();
  await expect(start).toBeVisible();
  await expect(summary).toHaveCount(0);
  await expect(page.getByText("已保存的报告（1）")).toBeVisible();
  await page.getByRole("link",{name:"从备份恢复"}).click();
  await expect(page.getByRole("region",{name:"本机备份与恢复"})).toBeFocused();
  await expect(page.getByLabel("读取备份")).toBeInViewport();
});

test("本机记录多种周期，用户勾选后才计入差额，可恢复备份和下载脱敏图片",async ({page})=>{
  const sent = [];
  page.on("request", r => sent.push(r.method() + r.url() + (r.postData() || "")));
  await page.setViewportSize({width:375,height:812});
  await page.goto("/");
  await waitForApp(page);
  await page.getByRole("link",{name:"我的订阅与消费体检"}).click();
  await add(page,"MyPrivateName","year",1200);
  await add(page,"备用账号","month",40);
  await add(page,"API","api",20);
  await add(page,"一次充值","once",300);
  const summary = page.locator(".spend-summary");
  await expect(summary).toContainText("¥160");
  await expect(summary).toContainText("¥1,920");
  await expect(summary).toContainText("¥300");
  await expect(summary.locator("strong").last()).toHaveText("¥0");
  const spare = page.getByRole("article").filter({has:page.getByRole("heading",{name:"备用账号"})});
  await expect(spare).toContainText("用途或档位");
  await spare.getByRole("checkbox").check();
  await expect(summary.locator("strong").last()).toHaveText("¥40");
  await page.getByRole("button",{name:"保存本次报告"}).click();
  const picture = await fileFrom(page,"下载脱敏图片");
  expect(picture.subarray(1,4).toString()).toBe("PNG");
  expect(picture.readUInt32BE(16)).toBe(1080);
  expect(picture.includes(Buffer.from("MyPrivateName"))).toBe(false);
  const backup = await fileFrom(page,"导出 JSON 备份");
  expect(JSON.parse(backup.toString()).items).toHaveLength(4);
  await page.reload();
  await expect(summary).toContainText("¥160");
  await page.locator("summary").filter({hasText:"已保存的报告"}).click();
  await expect(page.getByText(/月均 ¥160 · 每月可减少 ¥40/)).toBeVisible();
  await spare.getByRole("button",{name:"编辑"}).click();
  await page.getByLabel(/实际付款/).fill("30");
  await page.getByRole("button",{name:"保存修改"}).click();
  await expect(summary).toContainText("¥150");
  await spare.getByRole("button",{name:"移除"}).click();
  await spare.getByRole("button",{name:"确认移除"}).click();
  await expect(summary).toContainText("¥120");
  const restore = page.getByLabel("读取备份");
  await restore.setInputFiles({name:"broken.json", mimeType:"application/json",buffer:Buffer.from('{"items":[]}')});
  await expect(page.getByText(/备份格式或金额/)).toBeVisible();
  await expect(summary).toContainText("¥120");
  await restore.setInputFiles({name:"b.json",mimeType:"application/json",buffer:backup});
  await expect(summary).toContainText("¥120");
  await page.getByRole("button",{name:"确认替换"}).click();
  await expect(summary).toContainText("¥160");
  expect(sent.join("|")).not.toContain("MyPrivateName");
  expect(sent.every(req=>req.startsWith("GET"))).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("从套餐记账，整月同池日志可核对降档，未知型号或异池不承诺节省",async ({page})=>{
  await page.goto("/history/plan-0168/");
  await page.getByRole("link",{name:"记入账单"}).click();
  await expect(page.getByLabel("关联套餐")).toHaveValue("plan-0168");
  await page.getByRole("button",{name:/使用目录参考/}).click();
  await page.getByRole("button",{name:"添加到账单"}).click();
  await expect(page).toHaveURL(/\/subscriptions\/$/);
  await page.getByLabel("要核对的订阅").selectOption({index:1});
  const upload = async model => page.getByLabel("导入用量文件").setInputFiles({name:"usage.json",mimeType:"application/json",
    buffer:Buffer.from(JSON.stringify({monthly:[{month:"2026-11", model, inputTokens:400000, cacheReadTokens:7600000, outputTokens:2000000, text:"sensitive-test-122"}]}))});
  await upload("mimo-v2.6-pro");
  const results = page.locator(".usage-results");
  await expect(results).not.toContainText("可核对降档");
  await page.getByLabel(/确认记录覆盖完整账期/).check();
  await expect(results).toContainText("Lite");
  await expect(results).toContainText("可核对降档");
  await page.getByLabel("要核对的订阅").selectOption("");
  await page.getByLabel("要核对的订阅").selectOption({index:1});
  await expect(page.getByLabel(/确认记录覆盖完整账期/)).not.toBeChecked();
  await upload("unpriced-unknown-122");
  await expect(results).toContainText("缺少报价");
  await expect(results).not.toContainText("可核对降档");
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toMatch(/sensitive-test-122|unpriced-unknown-122/);
  await page.getByRole("button",{name:"清除用量"}).click();
  await expect(results).toHaveCount(0);
});

test("存储拒绝时仍可试算，报告不误报已持久化",async ({page})=>{
  await page.addInitScript(()=>Object.defineProperty(window,"localStorage",{get(){throw new Error("denied");}}));
  await page.goto("/subscriptions/");
  await add(page,"试用","weeks",12);
  await expect(page.getByRole("alert")).toContainText("暂停写入");
  await expect(page.locator(".spend-summary")).toContainText("¥156");
  await page.reload();
  await expect(page.locator(".bill-item")).toHaveCount(0);
});

test("年付估算须手填实付，已公布全年总额才可带入账单", async ({page}) => {
  const plans = catalog.PLANS.filter(p => p.priceY > 0 && catalog.isOnSalePlan(p) &&
    ["verified", "changed"].includes(catalog.PRICE_CHECKS.rows["plan:" + p.id]?.status));
  const estimated = plans.find(p => !p.annualTotal);
  const exact = plans.find(p => p.annualTotal > 0 && p.annualTotal !== p.priceY * 12);
  expect(estimated).toBeDefined();
  expect(exact).toBeDefined();
  await page.goto("/subscriptions/#add=" + estimated.id);
  await page.getByLabel("付款周期").selectOption("year");
  const reference = page.getByRole("button", {name:/使用目录参考/});
  const amount = page.getByLabel("实际付款（全年总额）");
  await expect(reference).toHaveCount(0);
  await expect(page.getByText(/按折月价估算全年约/)).toBeVisible();
  await expect(amount).toHaveValue("");
  await amount.fill("99");
  await page.getByLabel("关联套餐").selectOption(exact.id);
  await page.getByLabel("付款周期").selectOption("year");
  await expect(amount).toHaveValue("");
  await reference.click();
  await expect(amount).toHaveValue(String(exact.annualTotal));
});
