"use strict";
const { test, expect } = require("@playwright/test");
const { waitForApp, catalog } = require("./helpers");

const archive = "/plans/plan-0057/";
const ids = ["plan-0056", "plan-0057", "plan-0058", "plan-0059", "plan-0060", "plan-0061"];

test("风险厂商旧筛选和关键词不显示在售价，返回与前进仍可查看证据", async ({page}) => {
  await page.setViewportSize({width:375, height:812});
  await page.goto("/?tvendor=88code&tall=1#table");
  await waitForApp(page);
  const table = page.locator("#planTable");
  const link = table.getByRole("link", {name:/88code 风险档案/});
  await expect(page.locator("#selectVendor")).toHaveValue("88code");
  await expect(table.locator("tbody tr[data-plan-id]")).toHaveCount(0);
  await expect(page.locator("#exportCsvBtn")).toBeDisabled();
  await expect(link).toBeVisible();
  const fill = await table.locator(".table-empty").evaluate(el=>el.clientWidth / el.parentElement.clientWidth);
  expect(fill).toBeGreaterThan(0.85);
  await link.click();
  await expect(page).toHaveURL(/\/plans\/plan-0057\/$/);
  await expect(page.getByRole("heading", {name:"高风险 · 停运未证实"})).toBeVisible();
  await page.goBack();
  await expect(link).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", {name:"88code 风险档案"})).toBeVisible();
  await page.goto("/?q=88code#table");
  await waitForApp(page);
  await expect(link).toBeVisible();
  await page.getByRole("button",{name:/^筛选/}).first().click();
  await page.getByRole("button",{name:"含中转与待核价"}).click();
  await expect(link).toBeVisible();
  await expect(table.locator("tbody tr[data-plan-id]")).toHaveCount(0);
  await table.getByRole("button", {name:"清除筛选"}).click();
  await expect(table.locator("tbody tr[data-plan-id]").first()).toBeVisible();
});

test("个人月付图不把风险厂商列为按量或询价档", async ({page}) => {
  await page.goto("/?pq=88code#s1");
  await waitForApp(page);
  await expect(page.locator("#chartPersonalEmpty").getByRole("link", {name:/88code 风险档案/})).toHaveAttribute("href", "." + archive);
  await expect(page.locator("#notePersonal")).not.toContainText("按量或询价档包括");
  await page.locator("#personalResetBtn").click();
  await expect(page.locator("#chartPersonalEmpty")).toBeHidden();
});

test("旧对比链接保留风险档案入口，其他厂商仍能查看官网", async ({page}) => {
  await page.goto("/?cmp=plan-0058;plan-0002#table");
  await waitForApp(page);
  const table = page.locator("#cmpTable");
  await expect(table.getByRole("link", {name:/查看 88code .*风险档案/})).toHaveAttribute("href", "." + archive);
  await expect(table.locator("a[href*='88code.']")).toHaveCount(0);
  await expect(table.getByRole("link", {name:/打开 .* 官网/})).toHaveCount(1);
  await expect(table.locator('[data-cmp-row="price"]')).toContainText("历史价");
  await expect(table.locator(".cmp-best-price")).toHaveCount(0);
});

test("搜索将六档放入风险专区，旧价不作现价，账单和续费保留用户实付", async ({page}) => {
  await page.setViewportSize({width:375,height:812});
  await page.emulateMedia({colorScheme:"dark"});
  await page.goto("/discover/");
  await page.getByRole("searchbox").fill("88 code");
  const group = page.locator('[data-guide-group="高风险／疑似停运"]');
  await expect(group.getByRole("link")).toHaveCount(ids.length+1);
  await expect(page.locator('[data-guide-group="厂商"] a:visible')).toHaveCount(0);
  await group.getByRole("link", {name:"88code 风险档案"}).click();
  await expect(page.locator("article[data-plan]")).toHaveCount(ids.length);
  for (const id of ids) await expect(page.locator('article[data-plan="'+id+'"]')).toBeVisible();
  await page.locator('article[data-plan="plan-0058"]').getByRole("link",{name:"详情与变更记录"}).click();
  await expect(page.getByRole("heading",{name:/PLUS 包月 · 历史记录/})).toBeVisible();
  await expect(page.getByText("历史价 ¥198/月", {exact:true})).toBeVisible();
  await expect(page.locator(".spend-summary")).toContainText("暂无报价");
  await expect(page.locator(".spend-summary")).not.toContainText("198");
  await expect(page.getByRole("link",{name:/查看官网|打开标价表/})).toHaveCount(0);
  await page.getByRole("link",{name:"补记历史支出"}).click();
  await expect(page.getByLabel("关联套餐")).toHaveValue("plan-0058");
  await expect(page.getByText(/高风险 · 仅补记实际支出/)).toBeVisible();
  await expect(page.getByRole("button",{name:/使用目录参考/})).toHaveCount(0);
  await page.getByLabel("实际付款（当期）").fill("77");
  await page.getByLabel(/下次续费日/).fill("2029-12-01");
  await page.getByRole("button",{name:"添加到账单"}).click();
  await page.reload();
  await expect(page.locator(".spend-summary")).toContainText("¥77");
  await expect(page.locator(".bill-item")).toContainText("高风险");
  const renewals = page.getByRole("region",{name:"续费清单"});
  await expect(renewals).toContainText("建议暂停续费");
  await renewals.getByRole("link",{name:"风险档案"}).click();
  expect(new URL(page.url()).pathname).toBe(archive);
});

test("关闭脚本仍能读风险证据和原始核价日期，关注详情没有购买按钮", async ({browser,page}) => {
  const plain = await browser.newPage({javaScriptEnabled:false});
  try {
    await plain.goto(archive);
    const evidence = plain.getByRole("region",{name:"高风险 · 停运未证实"});
    await expect(evidence).toContainText("403");
    await expect(evidence.getByRole("link",{name:/Linux.do/})).toHaveAttribute("href","https://rate.linux.do/merchant/5");
    await expect(evidence.getByRole("link",{name:/V2EX/})).toHaveAttribute("href","https://s.v2ex.com/t/1190496");
    await expect(plain.locator('[data-plan="plan-0058"]')).toContainText(catalog.PRICE_CHECKS.rows["plan:plan-0058"].checkedAt);
    await expect(plain.locator("main a[href*='88code.']")).toHaveCount(0);
  } finally { await plain.close(); }
  await page.goto("/#updates");
  await waitForApp(page);
  await page.locator("#maintenancePlan").selectOption("plan-0058");
  await page.locator("#maintenanceHistory").getByRole("button",{name:"完整权益"}).click();
  const modal = page.locator("#planDetailsModal");
  await expect(modal).toContainText("高风险");
  await expect(modal.getByRole("link",{name:/官网购买|核价来源/})).toHaveCount(0);
  await expect(modal.getByRole("link",{name:/查看风险依据/})).toHaveAttribute("href","."+archive);
});

test("风险档案、历史、搜索、账单共用主站入口，主题和页面位置可恢复", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/?q=88code#table");
  await waitForApp(page);
  const nav = page.getByRole("navigation", { name: "主要内容" });
  const before = await nav.getByRole("link").allTextContents();
  const height = (await page.locator("header.topbar").boundingBox()).height;
  await page.locator("#planTable").getByRole("link", { name: /88code 风险档案/ }).click();
  await expect(nav.getByRole("link")).toHaveText(before);
  await expect(nav.getByRole("link", { name: "价格与额度" })).toHaveAttribute("aria-current", "location");
  expect((await page.locator("header.topbar").boundingBox()).height).toBeCloseTo(height, 0);
  await page.locator("#themeBtn").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("link", { name: /查看 6 档历史记录/ }).click();
  await expect(page).toHaveURL(/#offers$/);
  await expect.poll(async () => (await page.locator("#offers").boundingBox()).y).toBeGreaterThanOrEqual(height - 1);
  await page.locator('[data-plan="plan-0058"]').getByRole("link", { name: "详情与变更记录" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("navigation", { name: "当前位置" }).getByRole("link", { name: "88code 风险档案" }).click();
  await page.getByRole("link", { name: "完整标价表", exact: true }).click();
  await waitForApp(page);
  await expect(page).toHaveURL(/\/#table$/);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goBack();
  await expect(nav.getByRole("link")).toHaveText(before);
  await page.getByRole("link", { name: "全站搜索与选购专题" }).click();
  await expect(page.getByRole("searchbox")).toBeVisible();
  await expect(nav.getByRole("link")).toHaveText(before);
  await page.getByRole("link", { name: "我的订阅与消费体检" }).click();
  await expect(page.getByRole("heading", { name: "我的 AI 订阅" })).toBeVisible();
  await expect(nav.getByRole("link")).toHaveText(before);
  await nav.getByRole("link", { name: "用量算账" }).click();
  await waitForApp(page);
  await expect(page.locator("#calculator")).toBeVisible();
});

test("无脚本直达风险档案仍可使用五个主导航入口", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    await page.goto(archive);
    const nav = page.getByRole("navigation", { name: "主要内容" });
    await expect(nav.getByRole("link")).toHaveCount(5);
    expect(await nav.locator("a").evaluateAll(links => links.map(a => new URL(a.getAttribute("href") || "", document.baseURI).hash)))
      .toEqual(["#top", "#s1", "#calculator", "#benchmarks", "#dynamics"]);
    await expect(page.locator("#themeBtn")).toBeHidden();
    await nav.getByRole("link", { name: "怎么选" }).click();
    await expect(page).toHaveURL(/\/#top$/);
    await expect(page.locator("#quickGrid > .quick-card").first()).toBeVisible();
    await page.goto(archive);
    await nav.getByRole("link", { name: "模型评测" }).click();
    await expect(page).toHaveURL(/\/#benchmarks$/);
  } finally {
    await page.close();
  }
});
