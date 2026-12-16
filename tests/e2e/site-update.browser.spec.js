"use strict";
const { test, expect } = require("@playwright/test");
const { waitForApp } = require("./helpers");

test("旧页面提示刷新，手机上避开对比条，刷新后保留地址和选择", async ({ page, request }) => {
  const { version } = await (await request.get("/version.json")).json();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: "dark" });
  // 仅首次导航模拟缓存的旧 HTML，版本检查与刷新均使用真实发布产物。
  await page.route(/\/index\.html\?budget=/, async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(version, "0".repeat(64));
    await route.fulfill({ response, body });
  }, { times: 1 });
  await page.goto("/index.html?budget=100&cmp=plan-0002#quick");
  await waitForApp(page);
  const url = page.url();
  const notice = page.getByRole("status").filter({ hasText: "网站有新版本" });
  await expect(notice).toBeVisible();
  const refresh = notice.getByRole("button", { name: "立即刷新" });
  const box = await notice.boundingBox();
  expect(box.y + box.height).toBeLessThan((await page.locator("#cmpBar").boundingBox()).y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await refresh.click();
  await expect(page.locator('meta[name="site-version"]')).toHaveAttribute("content", version);
  await waitForApp(page);
  await expect(page).toHaveURL(url);
  await expect(page.locator("#pickerBudget")).toHaveValue("100");
  await expect(page.locator("#cmpBar")).toBeVisible();
  await expect(notice).toHaveCount(0);
});

test("嵌套专题定时检测更新，稍后只忽略本次版本，回到前台能看到下一版", async ({ page }) => {
  await page.clock.install();
  await page.goto("/budget/100/", { waitUntil: "networkidle" });
  const later = page.getByRole("button", { name: "稍后", exact: true });
  await expect(later).toHaveCount(0);
  let version = "a".repeat(64);
  await page.route(/\/version\.json\?/, route => route.fulfill({ json: { version } }));
  const check = page.waitForRequest(req => new URL(req.url()).pathname === "/version.json");
  await page.clock.fastForward(5 * 60_000);
  expect((await check).headers().referer).toBeUndefined();
  await later.click();
  const repeated = page.waitForResponse(res => new URL(res.url()).pathname === "/version.json");
  await page.clock.fastForward(5 * 60_000);
  await (await repeated).finished();
  await page.waitForLoadState("networkidle");
  await expect(later).toHaveCount(0);
  version = "b".repeat(64);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(later).toBeVisible();
  await expect(page).toHaveURL(/\/budget\/100\/$/);
});
