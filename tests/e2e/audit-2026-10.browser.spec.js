// @ts-check
/* 2026-10 全面审查修复：手机表单字号、推荐对比表、窄屏图表标签、预渲染发布页与分享卡片。 */
const { test, expect } = require("@playwright/test");
const { chartOf, goToSection } = require("./helpers");

test("手机上输入框与下拉字号不小于 16px，避免 iOS 聚焦时放大页面", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#calculator");
  await page.locator("#usageImport > summary").click();
  await goToSection(page, "#s3b");
  await expect(page.locator("#metricsModel")).toBeVisible();
  const sizes = await page.evaluate(() => ["#searchInput", "#chartSearch", "#selectCat", "#metricsModel", "#costRequests", "#costModel", "#usageImportText"]
    .map((selector) => [selector, parseFloat(getComputedStyle(/** @type {Element} */ (document.querySelector(selector))).fontSize)]));
  for (const [selector, size] of sizes) expect(size, String(selector)).toBeGreaterThanOrEqual(16);
});

test("推荐区多路线卡在手机上单列不产生横向滚动，桌面并排展示", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?budget=200&region=cn");
  const cards = page.locator("#quickGrid .quick-card");
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThanOrEqual(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const box = await cards.first().boundingBox();
  expect(box && box.x + box.width).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 900 });
  const firstBox = await cards.nth(0).boundingBox();
  const secondBox = await cards.nth(1).boundingBox();
  expect(firstBox && secondBox && secondBox.x > firstBox.x).toBe(true);
});

test("窄屏图表把套餐名放在柱子上方，宽屏恢复左侧标签，缩放后整图重绘", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#rank");
  await page.waitForFunction(() => !!window["echarts"]?.getInstanceByDom(document.getElementById("chartRank"))?.getOption());
  expect(await page.evaluate(`${chartOf("chartRank")}.getOption().yAxis[0].axisLabel.inside`)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => window.scrollBy(0, 1));
  await expect.poll(() => page.evaluate(`${chartOf("chartRank")}.getOption().yAxis[0].axisLabel.inside`)).toBe(false);
});

/* 被测的 .site-build/ 由 build:site 生成，已含预渲染内容。 */
test("预渲染发布页在脚本执行前即可阅读，启动后按链接条件重绘并移除标记", async ({ browser }) => {
  for (const javaScriptEnabled of [false, true]) {
    const context = await browser.newContext({ javaScriptEnabled });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    if (!javaScriptEnabled) {
      await page.goto("/");
      await expect(page.locator("#quickGrid .quick-card").first()).toBeVisible();
      expect(await page.locator("#tableBody tr").count()).toBeGreaterThan(5);
      await expect(page.locator("#freeGrid .free-card").first()).toBeAttached();
    } else {
      await page.goto("/?budget=500");
      await page.waitForFunction(() => window["codingPlanReady"] === true);
      expect(await page.locator("[data-prerendered]").count()).toBe(0);
      expect(await page.evaluate(() => document.documentElement.classList.contains("has-query"))).toBe(false);
      await expect(page.locator("#pickerBudget")).toHaveValue("500");
      expect(errors).toEqual([]);
    }
    await context.close();
  }
});

test("分享卡片图与 canonical 指向主站，图片文件随站发布", async ({ page, request }) => {
  await page.goto("/");
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(image).toMatch(/^https:\/\/[^/]+\/img\/og-card\.png$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/[^/]+\/$/);
  const response = await request.get("/img/og-card.png");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
});
