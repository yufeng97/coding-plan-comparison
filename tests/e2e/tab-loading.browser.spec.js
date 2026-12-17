"use strict";
const { test, expect } = require("@playwright/test");
const { goToSection, waitForApp, waitForData } = require("./helpers");

const unavailable = route => route.fulfill({ status: 503, body: "Unavailable" });
const asset = name => `**/js/${name}-*.js`;

test("首页不请求进阶面板，首次切入才生成明细，前进后退保留筛选和展开状态", async ({ page }) => {
  const scripts = [];
  page.on("request", request => {
    const name = /\/js\/(MetricsTable|MetricsMethodology)-[\w-]+\.js$/.exec(request.url())?.[1];
    if (name) scripts.push(name);
  });
  await page.goto("/");
  await waitForApp(page);
  const rows = page.locator("#metricsBody tr, #rankDetailBody tr, #apiDetailBody tr, #tokenInsight tr");
  await expect(rows).toHaveCount(0);
  expect(scripts).toEqual([]);
  await goToSection(page, "#rank");
  const details = page.getByRole("button", { name: "展开 5 小时 / 每周明细" });
  await details.click();
  await page.getByLabel("额度表模型档").selectOption("all");
  await expect(page.locator("#metricsBody tr").first()).toBeVisible();
  await expect(page.locator("#apiDetailBody tr")).toHaveCount(0);
  await page.getByRole("button", { name: "API 单价", exact: true }).click();
  await expect(page.locator("#apiDetailBody tr").first()).toBeAttached();
  await page.goBack();
  await expect(page.getByLabel("额度表模型档")).toHaveValue("all");
  await expect(page.getByRole("button", { name: "收起明细", exact: true })).toHaveAttribute("aria-expanded", "true");
  await page.goForward();
  await expect(page.locator("#s4")).toBeVisible();
  expect(scripts.sort()).toEqual(["MetricsMethodology", "MetricsTable"]);
});

test("旧链接可直接定位尚未挂载的额度模型筛选框，固定顶栏不遮挡", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/#metricsModel");
  await waitForApp(page);
  const model = page.getByRole("combobox", { name: "按模型筛选额度表" });
  await expect(model).toBeInViewport({ ratio: 1 });
  await expect.poll(() => model.evaluate(el => {
    const box = el.getBoundingClientRect();
    return document.elementFromPoint(box.left + box.width / 2, box.top + 2) === el;
  })).toBe(true);
  await expect(page).toHaveURL(/#metricsModel$/);
});

test("每周额度直达等上方明细就绪再定位，离开后不抢回焦点", async ({ page }) => {
  for (const leave of [false, true]) {
    let release = () => {};
    const gate = new Promise(resolve => { release = () => resolve(undefined); });
    await page.route(asset("MetricsTable"), async route => { await gate; await route.continue(); });
    try {
      await page.goto("/#s3", { waitUntil: "domcontentloaded" });
      await waitForApp(page);
      await expect(page.locator("#s3b").getByText("正在加载额度对比表…")).toBeVisible();
      await expect(page.locator("#chartTokens canvas")).toBeAttached();
      if (leave) {
        await page.getByRole("button", { name: "完整标价表" }).click();
        await page.getByRole("searchbox", { name: "搜索数据表" }).focus();
      }
    } finally { release(); }
    await expect(page.locator("#metricsBody tr").first()).toBeAttached();
    if (leave) {
      await expect(page.locator("#searchInput")).toBeFocused();
      await expect(page).toHaveURL(/#table$/);
    } else {
      await expect(page.locator("#s3 h2")).toBeInViewport();
    }
    await page.unroute(asset("MetricsTable"));
    await page.goto("about:blank");
  }
});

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
  ["MetricsTable", "#s3b", "额度对比表", "#metricsBody tr"],
  ["MetricsMethodology", "#s3b", "额度推算说明", "#s3b .method-box"],
  ["ContributorBenchmarks", "#benchmarks", "贡献者工具", "#benchmarkTask"],
  ["panel-shared", "#benchmarks", "评测榜单", "#publicBenchmarkBody tr"],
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
  await page.goto("/#quick");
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
