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
    await expect(page.getByRole("heading", { name: "平时怎么用 AI 写代码？" })).toBeVisible();
    await page.getByRole("button", { name: "直接选预算和工具" }).click();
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
  await page.getByRole("button", { name: "直接选预算和工具" }).click();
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

test("等于默认预算的旧链接刷新后仍在高级选购，已存条件能从首页找回", async ({ page }) => {
  await page.goto("/?budget=200");
  await waitForApp(page);
  await page.reload();
  await expect(page.locator("#pickerBudget")).toBeVisible();
  await page.locator("#pickerBudget").selectOption("100");
  await page.getByRole("button", { name: "保存常用条件" }).click();
  await page.goto("/");
  await page.getByRole("button", { name: /上次保存的条件/ }).click();
  await expect(page.locator("#pickerBudget")).toHaveValue("100");
  await expect(page.locator("#quick")).toBeFocused();
  await page.goBack();
  await expect(page.locator("#routineTitle")).toBeVisible();
  await page.goForward();
  await expect(page.locator("#pickerBudget")).toHaveValue("100");
});

test("从首选到记账沿用永久 ID，填写之前不会保存支出", async ({ page }) => {
  await page.goto("/#match");
  await waitForApp(page);
  const card = page.locator("#quickGrid > .quick-card");
  const id = await card.locator("[data-view-plan]").getAttribute("data-view-plan");
  await card.getByRole("link", { name: "记入我的订阅" }).click();
  await expect(page.getByLabel("关联套餐")).toHaveValue(id);
  await expect(page.locator(".bill-item")).toHaveCount(0);
});

test("动态可以只看涉及费用的消息，清除后回到最近公告", async ({ page }) => {
  await page.goto("/#dynamics");
  const filter = page.getByRole("button", { name: "价格与额度相关" });
  await filter.click();
  await expect(filter).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#matchedNews li").first()).toBeVisible();
  await page.getByRole("button", { name: "清除搜索" }).click();
  await expect(filter).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#dynamicsList")).toBeVisible();
});

test("计算器延迟挂载后仍能直达日志输入框", async ({ page }) => {
  await page.goto("/#usageImportText");
  await expect(page.locator("#usageImport")).toHaveAttribute("open", "");
  await expect(page.locator("#usageImportText")).toBeInViewport();
});
