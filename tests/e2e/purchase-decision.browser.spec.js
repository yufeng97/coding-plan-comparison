"use strict";

const { test, expect } = require("@playwright/test");
const { waitForApp, goToSection } = require("./helpers");

test("偏好支持键盘切换，缺少评测时能改用有成绩的协议并还原选择", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await waitForApp(page);
  const option = name => page.getByRole("radio", { name, exact: true });
  await option("额度优先").press("ArrowRight");
  await expect(option("低价优先")).toBeFocused();
  await expect(page.locator(".quick-card.is-primary .qc-title-label")).toContainText("低门槛");
  await expect(page).toHaveURL(/priority=price/);
  await option("评测优先").click();
  await page.getByRole("button", { name: "改用 DeepSWE v1.1" }).click();
  await expect(page.locator("#pickerProtocol")).toBeFocused();
  await expect(page.locator(".quick-card.is-primary .qc-reasons")).toContainText("DeepSWE v1.1");
  await option("额度优先").click();
  await page.reload();
  await waitForApp(page);
  await expect(option("额度优先")).toBeChecked();
  await expect(page.locator("#pickerProtocol")).toHaveValue("deepswe-v1-1");
  await expect(page.locator(".quick-card.is-primary .qc-title-label")).toContainText("公开额度最大");
});

test("首页调整示例用量后，计算器、同型号明细和前进后退显示相同输入", async ({ page }) => {
  await page.goto("/");
  await waitForApp(page);
  const api = page.locator(".quick-card-api");
  await api.getByRole("button", { name: "高强度使用" }).click();
  await expect(api.locator(".bill-context")).toContainText("312M");
  await expect(api.locator(".bill-title")).toContainText("按月总量估算，订阅每月少付");
  await api.getByRole("button", { name: "轻度使用" }).click();
  const title = await api.locator(".bill-title").innerText();
  await api.getByRole("button", { name: "调整用量或导入日志" }).click();
  await expect(page.locator("#costCalculator .bill-title")).toHaveText(title);
  await expect(page.locator("#costRequests")).toHaveValue("20");
  await page.goBack();
  await expect(api.locator(".bill-title")).toHaveText(title);
  await page.goForward();
  await expect(page.locator("#costRequests")).toHaveValue("20");
  await page.getByRole("button", { name: "日常开发", exact: true }).click();
  await page.locator("#costCachePrice").fill("0.5");
  const selected = page.locator(".usage-coverage");
  await selected.getByRole("button", { name: /^只看 / }).click();
  const rows = selected.locator("tbody tr");
  await expect(rows.first()).toContainText("当前型号");
  await expect(rows.filter({ hasText: "其他型号" })).toHaveCount(0);
  const cost = await page.locator("#costCalculator .bill-row strong").first().innerText();
  await expect(rows.first().getByRole("cell").filter({ hasText: /每月省/ })).toContainText(cost);
  await page.locator("#costCalculator > summary").click();
  await goToSection(page, "#quick");
  await expect(api.locator(".bill-row strong").first()).toHaveText(cost);
  await api.getByRole("button", { name: "调整用量或导入日志" }).click();
  await expect(page.locator("#costCachePrice")).toBeVisible();
  await expect(page.locator("#costCachePrice")).toHaveValue("0.5");
});

test("从首页查看全部匹配档位不残留价格表的旧搜索", async ({ page }) => {
  await page.goto("/?q=missing-previous-search#table");
  await waitForApp(page);
  await expect(page.locator("#searchInput")).toHaveValue("missing-previous-search");
  await goToSection(page, "#quick");
  const all = page.getByRole("button", { name: /查看全部 \d+ 档/ });
  const count = (await all.innerText()).match(/\d+/)[0];
  await all.click();
  await expect(page.locator("#searchInput")).toHaveValue("");
  await expect(page.locator("#tableCount")).toContainText(`/ ${count} 条匹配记录`);
});

test("375px 对比两档无需横向滚动即可读完两笔首付，四档仍能滑到末列", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const ids of [["plan-0168", "plan-0212"], ["plan-0168", "plan-0212", "plan-0167", "plan-0157"]]) {
    await page.goto("/?cmp=" + ids.join(";") + "#quick");
    await waitForApp(page);
    const wrap = page.locator("#cmpModal .cmp-wrap");
    const fees = wrap.locator('[data-cmp-row="payment"] td');
    await expect(fees).toHaveCount(ids.length);
    await expect(fees.last()).toContainText("首次");
    const fits = await wrap.evaluate(el => el.scrollWidth <= el.clientWidth + 1);
    expect(fits).toBe(ids.length === 2);
    await wrap.evaluate(el => { el.scrollLeft = el.scrollWidth; });
    await expect(fees.last()).toBeInViewport({ ratio: 0.95 });
  }
});
