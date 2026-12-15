"use strict";
const { test, expect } = require("@playwright/test");
const { goToSection, waitForApp, waitForData } = require("./helpers");

const unavailable = route => route.fulfill({ status: 503, body: "Unavailable" });
const asset = name => `**/js/${name}-*.js`;

test("关注数据先到时切换子标签仍显示组件进度，组件到达后显示关注列表", async ({ page }) => {
  let resume = () => {};
  const hold = new Promise(resolve => { resume = () => resolve(undefined); });
  await page.route(asset("FollowUpdates"), async route => { await hold; await route.continue(); });
  await page.goto("/");
  await waitForApp(page);
  const loading = page.locator("#updatesApp").getByRole("status").filter({ hasText: "正在加载关注看板" });
  try {
    const data = page.waitForResponse(/\/maintenance-data-[\w-]+\.js$/);
    await goToSection(page, "#updates");
    expect((await data).ok()).toBe(true);
    await expect(page.locator("#maintenanceDataStatus")).toBeEmpty();
    await expect(loading).toBeVisible();
    await page.locator('[data-news-tab="dynamics"]').click();
    await expect(page.locator("#dynamicsList li").first()).toBeVisible();
    await page.locator('[data-news-tab="updates"]').click();
    await expect(loading).toBeVisible();
  } finally {
    resume();
  }
  await waitForData(page, "maintenance");
  await expect(page.locator("#followedPlans")).toBeVisible();
  await expect(loading).toHaveCount(0);
});

for (const [moduleName, hash, label, content] of [
  ["FollowUpdates", "#updates", "关注看板", "#followedPlans"],
  ["UsageCoverage", "#calculator", "套餐额度对照", ".usage-coverage"],
  ["Contribution", "#contribute", "纠错表单", "#contributionType"],
  ["MetricsMethodology", "#s3b", "额度推算说明", "#s3b .method-box"],
  ["ContributorBenchmarks", "#benchmarks", "贡献者工具", "#benchmarkTask"],
  ["SourceLink", "#benchmarks", "评测榜单", "#publicBenchmarkBody tr"],
  ["maintenance", "#contribute", "纠错表单", "#contributionType"],
]) {
  test(`${label}的 ${moduleName} 下载失败有提示，刷新后恢复原入口`, async ({ page }) => {
    await page.route(asset(moduleName), unavailable);
    await page.goto("/");
    await waitForApp(page);
    if (hash === "#contribute") await page.getByRole("link", { name: "提交纠错" }).click();
    else await goToSection(page, hash);
    const tools = page.locator("#contributorBenchmarkTools > summary");
    // 公开榜单异步插入时会把下方的折叠标题推离当前点击位置。
    const openTools = async () => {
      await expect(page.locator("#publicBenchmarkBody tr").first()).toBeVisible();
      if (await page.locator("#contributorBenchmarkTools").getAttribute("open") === null) await tools.click();
      await expect(page.locator("#contributorBenchmarkTools")).toHaveAttribute("open", "");
    };
    if (moduleName === "ContributorBenchmarks") await openTools();
    const alert = page.locator(hash).getByRole("alert").filter({ hasText: label + "加载失败" });
    await expect(alert).toBeVisible();
    if (hash === "#calculator") await expect(page.locator("#costCalculator .bill-title")).toBeVisible();
    if (hash === "#updates") await expect(page.locator("#maintenanceDataStatus")).toBeEmpty();
    await page.unroute(asset(moduleName));
    await Promise.all([page.waitForEvent("domcontentloaded"), alert.getByRole("button", { name: "刷新页面重试" }).click()]);
    await waitForApp(page);
    if (moduleName === "ContributorBenchmarks") await openTools();
    await expect(page.locator(content).first()).toBeVisible();
    await expect(alert).toHaveCount(0);
  });
}

test("厂商选档建议脚本失败后刷新重试可以重新打开厂商选择", async ({ page }) => {
  const path = asset("PickerTierGuidePanel");
  await page.route(path, unavailable);
  await page.goto("/");
  await waitForApp(page);
  const guide = page.locator("#picker-tier-guide");
  await guide.locator("summary").click();
  const retry = guide.getByRole("button", { name: "刷新重试" });
  await expect(retry).toBeVisible();
  await page.unroute(path);
  await Promise.all([page.waitForEvent("domcontentloaded"), retry.click()]);
  await waitForApp(page);
  if (await guide.getAttribute("open") === null) await guide.locator("summary").click();
  await expect(guide.getByLabel("厂商", { exact: true })).toBeVisible();
});

const monthly = JSON.stringify({ monthly: [{ month: "2026-11", model: "mimo-v2.6-pro", inputTokens: 1000000 }] });
async function importUsage(page) {
  await page.locator("#usageImport > summary").click();
  await page.locator("#usageImportText").fill(monthly);
  await page.getByRole("button", { name: "导入并计算" }).click();
}

test("导入成功但账单组件失败时说明重新导入，保留本页试算和输入", async ({ page }) => {
  await page.route(asset("UsageStatement"), unavailable);
  await page.goto("/#calculator");
  await waitForApp(page);
  await importUsage(page);
  await expect(page.locator("#usageImportFeedback")).toContainText("已导入");
  const alert = page.locator("#costCalculator").getByRole("alert");
  await expect(alert).toContainText("账单明细加载失败");
  await expect(alert).toContainText("重新导入");
  await expect(page.locator("#usageImportText")).toHaveValue(monthly);
  await expect(page.locator("#costResult")).toContainText("1M");
  await page.unroute(asset("UsageStatement"));
  await Promise.all([page.waitForEvent("domcontentloaded"), alert.getByRole("button").click()]);
  await waitForApp(page);
  await expect(page.locator("#usageImportText")).toHaveValue("");
  await page.getByRole("button", { name: /双模型账单/ }).click();
  await expect(page.getByRole("region", { name: /示例账单/ })).toBeVisible();
});

for (const moduleName of ["usage-parser", "usage-import"]) {
  test(`${moduleName} 下载失败说明恢复方法，刷新后能重新导入`, async ({ page }) => {
    await page.route(asset(moduleName), unavailable);
    await page.goto("/#calculator");
    await waitForApp(page);
    await importUsage(page);
    await expect(page.locator("#usageImportFeedback")).toContainText("刷新页面后重新导入");
    await expect(page.locator("#usageImportText")).toHaveValue(monthly);
    await page.unroute(asset(moduleName));
    await page.reload();
    await waitForApp(page);
    await importUsage(page);
    await expect(page.getByRole("region", { name: /导入账单/ })).toContainText("1,000,000");
  });
}
