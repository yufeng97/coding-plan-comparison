"use strict";
/* 2026-10-12 全面审查修复：浮动控件互不遮挡、视口变窄后图表不撑宽页面、页头章节下拉、单选芯片组、
 * 手机评测卡片，以及脚本接管前后的首屏交接。逻辑层回归见 src/regression/review-2026-10-12.test.ts。 */
const { test, expect } = require("@playwright/test");
const { chartOf, waitForApp, waitForData } = require("./helpers");

/** 两个元素的可见矩形是否相交。 @param {import("@playwright/test").Locator} a @param {import("@playwright/test").Locator} b */
async function overlaps(a, b) {
  const [boxA, boxB] = [await a.boundingBox(), await b.boundingBox()];
  if (!boxA || !boxB) return false;
  return boxA.x < boxB.x + boxB.width && boxB.x < boxA.x + boxA.width && boxA.y < boxB.y + boxB.height && boxB.y < boxA.y + boxA.height;
}

/** 页面没有横向滚动。 @param {import("@playwright/test").Page} page */
const pageOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** 挡住主入口脚本，模拟脚本到达前的预渲染首屏；返回放行函数。 @param {import("@playwright/test").Page} page */
async function holdEntryScript(page) {
  /** @type {() => void} */
  let release = () => {};
  const gate = new Promise((resolve) => { release = () => resolve(undefined); });
  await page.route(/\/js\/index-[\w-]+\.js$/, async (route) => { await gate; await route.continue(); });
  return release;
}

for (const width of [375, 820, 1280]) {
  test(`${width}px 对比条、回到顶部与操作提示互不遮挡`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    /* 分享的对比链接会直接打开对比窗口；这里从数据表逐档加入，留在页面上。 */
    await page.goto("/#table");
    await waitForApp(page);
    const adds = page.locator("#tableBody .cmp-add");
    await adds.nth(0).click();
    await adds.nth(1).click();
    await page.evaluate(() => window.scrollTo(0, 600));
    const bar = page.locator("#cmpBar");
    const toTop = page.locator("#toTop");
    const toast = page.locator("#cmpToast");
    await expect(bar).toBeVisible();
    await expect(toast).toContainText("当前选择 2/4 档");
    await expect(toTop).toHaveClass(/is-on/);
    await expect.poll(() => overlaps(bar, toTop)).toBe(false);
    await expect.poll(() => overlaps(toast, bar)).toBe(false);
    await expect.poll(() => overlaps(toast, toTop)).toBe(false);
    await expect(page.locator("#tableFeedback")).not.toContainText("已加入");
  });
}

test("视口变窄后屏幕外的图表按新宽度缩放，页面不出现横向滚动", async ({ page }) => {
  await page.goto("/#s2");
  await waitForApp(page);
  await page.waitForFunction(() => !!window["echarts"]?.getInstanceByDom(document.getElementById("chartTeam")));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.setViewportSize({ width: 375, height: 800 });
  await expect.poll(() => pageOverflow(page)).toBeLessThanOrEqual(0);
  await expect.poll(() => page.evaluate(() => window["echarts"].getInstanceByDom(document.getElementById("chartTeam")).getWidth() <= document.getElementById("chartTeam").clientWidth + 1)).toBe(true);
  await page.locator("#chartTeam").scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => window["echarts"].getInstanceByDom(document.getElementById("chartTeam")).getWidth() <= document.getElementById("chartTeam").clientWidth + 1)).toBe(true);
  expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
});

test("五大顶层导航与子标签切换：子标签只在对应视图显示", async ({ page }) => {
  await page.goto("/");
  await waitForApp(page);
  await expect(page.locator("#exploreTabs")).toHaveCount(0);
  await page.locator('.primary-nav [data-site-view="explore"]').click();
  await expect(page.locator("#exploreTabs")).toBeVisible();
  await page.locator('[data-explore-tab="table"]').click();
  await expect(page).toHaveURL(/#table$/);
  await expect(page.locator("#table")).toBeVisible();
  await page.locator('.primary-nav [data-site-view="benchmarks"]').click();
  await expect(page.locator("#exploreTabs")).toHaveCount(0);
});

test("375px 顶栏导航与子标签栏不超出视口", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/#table");
  await waitForApp(page);
  const tabs = page.locator("#exploreTabs");
  await expect(tabs).toBeVisible();
  const box = await tabs.boundingBox();
  expect(box).not.toBeNull();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
});

test("首屏预算和套餐范围支持键盘选择，更多条件支持键盘展开", async ({ page }) => {
  await page.goto("/#quick");
  await waitForApp(page);
  const budget = page.getByRole("combobox", { name: "每月预算" });
  await expect(budget.locator("option")).toHaveCount(6);
  await budget.focus();
  await budget.press("End");
  await expect(budget).toHaveValue("any");
  await expect(page).toHaveURL(/budget=any/);
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("套餐范围")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("#pickerMoreSummary")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("常用工具", { exact: true })).toBeVisible();
});

test("375px 筛选首层仅显示两项，展开与收起后均可识别当前条件", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/#quick");
  await waitForApp(page);
  const fields = page.locator("#picker select:visible");
  await expect(fields).toHaveCount(2);
  const budget = await page.locator("#pickerBudget").boundingBox();
  const region = await page.locator("#pickerRegion").boundingBox();
  expect(region.y).toBeGreaterThanOrEqual(budget.y + budget.height);
  await page.locator("#pickerMoreSummary").click();
  await expect(fields).toHaveCount(5);
  for (const field of await fields.all()) {
    const box = await field.boundingBox();
    expect(box).not.toBeNull();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
  }
  await page.locator("#pickerTool").selectOption("codex");
  await page.locator("#pickerBilling").selectOption("Y");
  await page.locator("#pickerMoreSummary").click();
  await expect(fields).toHaveCount(2);
  await expect(page.locator("#pickerMoreSummary")).toContainText("Codex · 年付折月");
  await page.reload();
  await expect(page.locator("#pickerMoreSummary")).toContainText("Codex · 年付折月");
  expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
});

test("桌面两项筛选并排，切到无成绩协议后仍可在原焦点切回", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/?budget=0&region=cn#quick");
  await waitForApp(page);
  const budget = await page.getByLabel("每月预算").boundingBox();
  const region = await page.getByLabel("套餐范围").boundingBox();
  expect(budget.y).toBe(region.y);
  expect(region.x).toBeGreaterThan(budget.x);
  const protocol = page.getByRole("combobox", { name: "评测依据" });
  await expect(page.locator(".picker-status-bar #pickerProtocol")).toBeVisible();
  const original = await protocol.elementHandle();
  await protocol.focus();
  await expect(protocol).toHaveValue("cursorbench-4-1");
  await protocol.selectOption("deepswe-v1-1");
  await expect(page.locator(".picker-status-bar #pickerProtocol")).toBeVisible();
  await expect(protocol).toBeFocused();
  await expect(page).toHaveURL(/proto=deepswe-v1-1/);
  await protocol.selectOption("cursorbench-4-1");
  await expect(page).not.toHaveURL(/proto=/);
  expect(await protocol.evaluate((el, initial) => el === initial, original)).toBe(true);
  await expect(page.locator(".picker-status-bar #pickerProtocol")).toBeVisible();
  await expect(protocol).toBeFocused();
});

test("375px 公开评测成绩表显示为卡片，字段带列名且不撑宽页面", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/#benchmarks");
  await waitForApp(page);
  await waitForData(page, "benchmark");
  const row = page.locator("#publicBenchmarkBody tr").first();
  await expect(row).toBeVisible();
  expect(await row.evaluate((element) => getComputedStyle(element).display)).toBe("grid");
  expect(await row.locator("td").first().evaluate((cell) => getComputedStyle(cell, "::before").content)).not.toBe("none");
  const rowBox = await row.boundingBox();
  for (const cell of await row.locator("th, td").all()) {
    const box = await cell.boundingBox();
    if (!box) continue;
    expect(box.x + box.width).toBeLessThanOrEqual(rowBox.x + rowBox.width + 1);
  }
  expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
});

test("预渲染接管后保留分组工具、厂商选档展开状态和焦点", async ({ page }) => {
  const release = await holdEntryScript(page);
  await page.goto("/#quick", { waitUntil: "commit" });
  await expect(page.locator("#app[data-prerendered]")).toBeAttached();
  await page.locator("#pickerMoreSummary").click();
  const tool = page.locator("#pickerTool");
  await tool.selectOption("zcode", { force: true });
  await page.locator("#tierGuideSummary").click();
  await tool.focus();
  await expect(tool).toBeFocused();
  release();
  await waitForApp(page);
  await expect(tool).toBeFocused();
  await expect(tool).toHaveValue("zcode");
  await expect(page).toHaveURL(/tool=zcode\b/);
  await expect(page.locator("#tierGuidePlan")).toBeVisible();
});

test("脚本接管前：预渲染控件暂不响应点按，渠道参数不隐藏正文，已展开的折叠、焦点与输入在接管后保留", async ({ page }) => {
  const release = await holdEntryScript(page);
  await page.goto("/?from=timeline", { waitUntil: "commit" });
  const html = page.locator("html");
  await expect(page.locator("#app[data-prerendered]")).toBeAttached();
  await expect(html).toHaveClass(/js-pending/);
  await expect(html).not.toHaveClass(/has-query/);
  await expect(page.locator("#startTool")).toBeVisible();
  expect(await page.locator(".find-plans").evaluate((button) => getComputedStyle(button).pointerEvents)).toBe("none");
  await page.locator("#heroDetails > summary").click();
  await expect(page.locator("#heroDetails")).toHaveAttribute("open", "");
  const lookup = page.getByRole("searchbox", { name: "搜索套餐、工具或模型" });
  await lookup.focus();
  await page.keyboard.type("GLM 5.3");
  release();
  await waitForApp(page);
  await expect(page.locator("#app")).not.toHaveAttribute("data-prerendered", "");
  await expect(html).not.toHaveClass(/js-pending/);
  await expect(page.locator("#heroDetails")).toHaveAttribute("open", "");
  await expect(lookup).toHaveValue("GLM 5.3");
  await expect(lookup).toBeFocused();
  expect(await page.locator(".find-plans").evaluate((button) => getComputedStyle(button).pointerEvents)).not.toBe("none");
});

test("带页面状态参数的链接在接管前隐藏默认正文，接管后按链接条件显示", async ({ page }) => {
  const release = await holdEntryScript(page);
  await page.goto("/?tcat=cloud#table", { waitUntil: "commit" });
  const html = page.locator("html");
  await expect(page.locator("#app[data-prerendered]")).toBeAttached();
  await expect(html).toHaveClass(/has-query/);
  await expect(page.locator("#app main")).toBeHidden();
  release();
  await waitForApp(page);
  await expect(html).not.toHaveClass(/has-query/);
  await expect(page.locator("#app main")).toBeVisible();
  await expect(page.locator("#tableBody tr").first()).toBeVisible();
});
