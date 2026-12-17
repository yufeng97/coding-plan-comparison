"use strict";
const { test, expect } = require("@playwright/test");
const { waitForApp } = require("./helpers");

for (const width of [375, 1440]) {
  test(`${width}px 首页先收集需求，返回保留草稿，分享和算账沿用首选`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    const chunks = [];
    page.on("request", r => { if (/CostCalculator-.*\.js/.test(r.url())) chunks.push(r.url()); });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
        writeText: async value => { document.documentElement.dataset.copied = value; },
      } });
    });
    await page.goto("/");
    await waitForApp(page);
    const chooser = page.getByRole("form", { name: "快速选套餐" });
    await expect(chooser).toBeInViewport({ ratio: 1 });
    await expect(chooser.getByRole("combobox")).toHaveCount(3);
    await expect(page.locator("#quick")).toBeHidden();
    await chooser.getByLabel("编程工具").selectOption("cursor");
    await chooser.getByLabel("月预算").selectOption("custom");
    const amount = chooser.getByLabel("月预算");
    await expect(amount).toBeFocused();
    await amount.fill("-5");
    await amount.press("Enter");
    await expect(amount).toHaveJSProperty("validationMessage", "请输入 0 至 999999 的整数，填 0 查看免费套餐");
    await amount.fill("0150");
    expect(new URL(page.url()).search).toBe("");
    await amount.press("Enter");
    await expect(page).toHaveURL(/#match$/);
    await expect(page.locator("#match")).toBeFocused();
    const scope = page.locator(".match-summary");
    await expect(scope).toContainText("150");
    await expect(scope).toContainText(/Cursor/i);
    const first = page.locator("#quickGrid > .quick-card");
    await expect(first).toHaveCount(1);
    const title = await first.locator(".qc-plan").innerText();
    await expect(first.locator(".qc-body > .qc-payment-summary")).toBeVisible();
    await page.goBack();
    await expect(amount).toHaveValue("150");
    await expect(chooser.getByLabel("编程工具")).toHaveValue("cursor");
    await page.goForward();
    await expect(first.locator(".qc-plan")).toHaveText(title);
    await page.locator(".picker-after summary").click();
    await page.getByRole("button", { name: "复制推荐摘要" }).click();
    const copied = page.locator("html");
    await expect(copied).toHaveAttribute("data-copied", /#match/);
    expect(await copied.getAttribute("data-copied")).toContain(title);
    await page.reload();
    await expect(first.locator(".qc-plan")).toHaveText(title);
    expect(chunks).toEqual([]);
    await page.locator("#checkWorkloadBtn").click();
    await expect(page.locator("#costDefaultPlan")).toContainText(title);
    await expect(page.locator("#costBudget")).toHaveValue("150");
    await page.goBack();
    await page.getByRole("link", { name: "更多筛选" }).click();
    await expect(page).toHaveURL(/#quick$/);
    await expect(page.locator("#pickerTool")).toHaveValue("cursor");
    await expect(page.locator(".quick-card.is-primary .qc-plan")).toHaveText(title);
    await page.getByRole("link", { name: "重新选择" }).click();
    await expect(amount).toHaveValue("150");
  });
}

test("首页可直达免费入口，指定工具无匹配时可以重新选择", async ({ page }) => {
  await page.goto("/");
  await waitForApp(page);
  await page.getByRole("link", { name: /先试免费/ }).click();
  await expect(page.locator("#free")).toBeVisible();
  await page.goBack();
  await page.locator("#startBudget").selectOption("0");
  await page.locator("#startTool").selectOption("cursor");
  await page.getByRole("button", { name: "查看推荐" }).click();
  await expect(page.locator(".picker-empty")).toBeVisible();
  await expect(page.locator("[data-picker-default]")).toHaveCount(0);
  await page.getByRole("link", { name: "重新选择" }).click();
  await expect(page.locator("#startBudget")).toHaveValue("0");
  await page.locator("#startTool").selectOption("any");
  await page.getByRole("button", { name: "查看推荐" }).click();
  await expect(page.locator("#quickGrid > .quick-card .qc-value")).toContainText("免费");
});
