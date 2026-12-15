"use strict";

const { test, expect } = require("@playwright/test");
const { catalog, waitForApp } = require("./helpers");

test("手机标价表首屏可读，折叠筛选后显示所选条件，清除后能继续搜索", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/#table");
  await waitForApp(page);
  await page.evaluate(() => document.fonts.ready);
  const first = page.locator("#tableBody tr[data-plan-id]").first();
  for (const item of [
    first.locator(".plan-name"),
    first.locator('[data-column="priceM"] .money-value').first(),
    first.locator(".cmp-add"),
  ]) {
    await expect(item).toBeInViewport({ ratio: 1 });
  }
  const toggle = page.getByRole("button", { name: "筛选", exact: true });
  const vendor = page.getByRole("combobox", { name: "按厂商筛选数据表" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.press("Enter");
  await vendor.selectOption("Cursor");
  await page.getByRole("button", { name: /^收起筛选/ }).click();
  await expect(vendor).toBeHidden();
  await expect(page.locator(".table-filter-summary")).toContainText("Cursor");
  await page.reload();
  await waitForApp(page);
  await expect(page.locator(".table-filter-summary")).toContainText("Cursor");
  await expect(first.locator(".td-vendor")).toHaveText("Cursor");
  await page.getByRole("button", { name: "清除筛选", exact: true }).click();
  await expect(page.locator("#searchInput")).toBeFocused();
  await expect(page).not.toHaveURL(/tvendor=/);
  await expect(toggle).toBeVisible();
});

test("手机长表切入对应子标签后可阅读价格并排序", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  for (const [hash, id, column] of [["#table", "#planTable", "priceM"], ["#s3b", "#metricsTable", "cpm"]]) {
    await page.goto("/" + hash);
    await waitForApp(page);
    const value = page.locator(`${id} tbody tr:first-child td[data-column="${column}"]`);
    const header = page.locator(`${id} th[data-sort="${column}"]`);
    await value.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(value).toBeInViewport();
    await expect(value).toBeVisible();
    await expect(value).toContainText(/\d/);
    await expect(header).toHaveAttribute("aria-sort", "ascending");
    await header.getByRole("button").click();
    await expect(header).toHaveAttribute("aria-sort", "descending");
  }
});

for (const width of [375, 1280]) {
  test(`${width}px 从价格图带着地区与类别进入完整表，键盘查看套餐后返回原行`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/?pq=Cursor&pcat=tool&pregion=intl#s1");
    await waitForApp(page);
    await page.locator("#showExcludedInTable").click();
    await expect(page.locator("#searchInput")).toHaveValue("Cursor");
    await expect(page.locator("#selectCat")).toHaveValue("tool");
    await expect(page.locator("#selectRegion")).toHaveValue("intl");
    const planName = page.locator("#tableBody .plan-name").first();
    const name = await planName.innerText();
    await planName.focus();
    await planName.press("Enter");
    await expect(page.locator("#planDetailsTitle")).toContainText(name);
    await expect(page.locator("#planDetailsCloseBtn")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(planName).toBeFocused();
    await expect(page).toHaveURL(/#table$/);
  });

  test(`${width}px 核价来源可键盘展开且长网址不撑宽页面`, async ({ page }) => {
    /** @type {string[]} */
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/#sources");
    const updated = catalog.META.updated;
    await expect(page.locator("#heroDate")).toHaveText(updated);
    await expect(page.locator("#footDate")).toHaveText(updated);

    const details = page.locator("#sourceList > details.audit-sources");
    const summary = details.locator("summary");
    /* 只展示仍被当前记录引用的来源，同页多条证据合并计数；被替换的旧证据留在台账。 */
    const count = new Set(Object.values(catalog.PRICE_CHECKS.rows).flatMap((row) => row.sourceIds.map((id) => catalog.PRICE_CHECKS.sources[id].url))).size;
    await expect(summary).toContainText(count + " 页");
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(details).toHaveAttribute("open", "");
    await expect(details.locator("a")).toHaveCount(count);
    await page.keyboard.press("Tab");
    await expect(details.locator("a").first()).toBeFocused();

    const pending = page.locator("#uncertainWrap");
    const pendingCount = Object.values(catalog.PRICE_CHECKS.rows).filter((row) => row.status === "unverified").length;
    await expect(pending.locator("> summary")).toContainText(pendingCount + " 条价格待核实");
    await pending.locator("> summary").focus();
    await page.keyboard.press("Enter");
    await expect(pending).toHaveAttribute("open", "");
    await expect(page.locator("#uncertainList > li > b")).toHaveCount(pendingCount);
    const size = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, body: document.body.scrollWidth, viewport: window.innerWidth }));
    expect(size.document).toBeLessThanOrEqual(size.viewport + 1);
    expect(size.body).toBeLessThanOrEqual(size.viewport + 1);
    expect(errors).toEqual([]);
  });
}
