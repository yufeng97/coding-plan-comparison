"use strict";
const { test, expect } = require("@playwright/test");
const { catalog, goToSection, waitForApp } = require("./helpers");
/** ECharts 精简包已加载（库脚本定义的全局）。 */
const chartLibraryLoaded = () => typeof window["echarts"]?.init === "function";

test("计算器按导入月总量换算，小额记录不放大，超限保留上一次输入", async ({ page }) => {
  await page.goto("/#calculator");
  await page.waitForFunction(() => window["codingPlanReady"] === true);
  await page.locator("#costRequests").fill("100000");
  await page.locator("#usageImport > summary").click();
  const importMonthly = async inputTokens => {
    await page.locator("#usageImportText").fill(JSON.stringify({monthly:[{month:"2026-10",inputTokens}]}));
    await page.getByRole("button", {name:"导入并计算"}).click();
  };
  await importMonthly(105);
  await expect(page.locator("#usageImportFeedback")).toContainText("每天 1 次 × 105 tokens × 1 天");
  await importMonthly(1e14);
  await expect(page.locator("#usageImportFeedback")).toContainText("超过计算器范围");
  await expect(page.locator("#costRequests")).toHaveValue("1");
});

test("手机端年付摘要与默认卡一致，导入用量后显示换档依据，刷新保留结果", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      writeText: async text => { document.documentElement.dataset.copied = text; },
    } });
  });
  await page.goto("/?budget=500&billing=Y&tool=cursor&proto=deepswe-v1-1#quick");
  const card = page.locator(".quick-card").filter({ has: page.locator("[data-picker-default]") });
  const title = await card.locator(".qc-plan").innerText();
  await expect(card.locator("[data-picker-default]")).toContainText("GLM-5.3 · 年付");
  await expect(card.locator(".qc-value")).toContainText(/首年一次付清\s*约 ¥4,519\.2/);
  await expect(card.locator(".qc-value em")).toHaveText("¥4,519.2");
  const payment = card.locator(".qc-body > .qc-payment-summary");
  await expect(payment).toContainText("折合 ¥376.6/月");
  await expect(payment).toContainText("按现价续费 约 ¥4,519.2/年");
  await expect(payment).toContainText("折月价×12估算");
  expect(await card.locator(".qc-value em").evaluate(el=>parseFloat(getComputedStyle(el).fontSize)))
    .toBeGreaterThan(await payment.locator("b").evaluate(el=>parseFloat(getComputedStyle(el).fontSize)));
  await page.locator("#copySummaryBtn").click();
  await expect(page.locator("html")).toHaveAttribute("data-copied", /主计划：/);
  const summary = (await page.locator("html").getAttribute("data-copied")).split("\n").find(line => line.startsWith("主计划：")).slice("主计划：".length);
  expect(summary).toContain(title + " · GLM-5.3 · 年付");
  await page.locator("#checkWorkloadBtn").click();
  await expect(page.locator("#costDefaultPlan")).toContainText(summary);
  await expect(page.locator("#costModel")).toHaveValue("智谱 BigModel|GLM-5.3");
  await expect(page.locator("#usageDecision")).toHaveCount(0);
  await page.locator("#usageImport > summary").click();
  await page.locator("#usageImportText").fill(JSON.stringify({ daily: [
    { date: "2026-11-15", model: "GLM-5.3", inputTokens: 4000, cacheReadTokens: 76000, outputTokens: 20000 },
  ] }));
  await page.locator("#usageImportBtn").click();
  await expect(page.locator("#usageDecision")).toHaveText(/2\.2M.*Pro.*每月可省约 ¥294.*Lite.*年付.*首付/);
  await page.reload();
  await expect(page.locator("#usageDecision")).toHaveText(/2\.2M.*Lite/);
  const advice = await page.locator("#usageDecision").innerText();
  await goToSection(page, "#quick");
  await page.locator("#copySummaryBtn").click();
  await expect(page.locator("html")).toHaveAttribute("data-copied", /用量核对：/);
  expect(await page.locator("html").getAttribute("data-copied")).toContain(advice);
  await goToSection(page, "#calculator");
  await page.locator("#costRequests").fill("5000");
  await expect(page.locator("#usageDecision")).toHaveText(/110M.*保留.*Pro/);
});

test("手机首屏从需求进入主推荐和高级筛选，无需下载图表库", async ({ page }) => {
  await page.setViewportSize({ width:375, height:812 });
  const charts = [];
  page.on("request", (request) => { if (/\/libs\/echarts[-\w]*\.js/.test(request.url())) charts.push(request.url()); });
  await page.goto("/", { waitUntil:"networkidle" });
  await page.getByRole("button", { name: "直接选预算和工具" }).click();
  await page.getByRole("button", { name: "查看推荐" }).click();
  await expect(page.locator("#quickGrid > .quick-card").first()).toBeVisible();
  await page.getByRole("link", { name: "更多筛选" }).click();
  await expect(page.locator("#pickerBudget")).toBeVisible();
  await expect(page.locator("#pickerRegion")).toBeVisible();
  await expect(page.locator("#pickerTool")).toBeHidden();
  expect(charts).toEqual([]);
  await page.locator('.primary-nav [data-site-view="compare"]').click();
  expect(charts).toEqual([]);
  await goToSection(page, "#rank");
  await expect(page.locator("#chartRank canvas")).toHaveCount(1);
  expect(charts).toHaveLength(1);
});

/* 主数据与页面脚本合并在入口模块里（js/index-<hash>.js）；入口下载失败时由先执行的加载提示脚本报告。 */
test("页面脚本（含主数据）加载失败可见提示，重试可恢复推荐", async ({ page }) => {
  let fail = true;
  await page.route("**/js/index-*.js", async (route) => { if (fail) await route.abort(); else await route.continue(); });
  await page.goto("/", { waitUntil:"domcontentloaded" });
  await expect(page.locator("#loadFailure")).toBeVisible();
  await expect(page.locator("#loadFailureText")).not.toBeEmpty();
  const entry = await page.locator('script[type="module"][src]').first().getAttribute("src");
  const preloads = await page.locator('link[rel="modulepreload"]').evaluateAll(links => links.map(link => link.getAttribute("href")));
  expect(preloads).not.toContain(entry);
  fail = false;
  await page.locator("#reloadPageBtn").click();
  // 预渲染本身就有推荐卡，必须确认重试后应用已启动。
  await page.waitForFunction(() => window["codingPlanReady"] === true);
  await page.getByRole("button", { name: "直接选预算和工具" }).click();
  await page.getByRole("button", { name: "查看推荐" }).click();
  await expect(page.locator("#quickGrid > .quick-card").first()).toBeVisible();
  await expect(page.locator("#loadFailure")).not.toBeVisible();
});

test("图表加载失败保留文字数据，重试只重新加载图表", async ({ page }) => {
  let fail = true;
  await page.route("**/libs/echarts*.js", async (route) => { if (fail) await route.abort(); else await route.continue(); });
  await page.goto("/#s4");
  await expect(page.locator("#chartApi [data-retry-chart]")).toBeVisible();
  await expect(page.locator("#apiDetailBody tr")).toHaveCount(catalog.API_PRICES.length);
  await page.locator('[data-explore-tab="metrics"]').click();
  await expect(page.locator("#rankDetailBody tr")).not.toHaveCount(0);
  await page.locator('[data-explore-tab="s4"]').click();
  fail = false;
  await page.locator("#chartApi [data-retry-chart]").click();
  await expect(page.locator("#chartApi canvas")).toHaveCount(1);
  await expect(page.locator("#chartPower canvas")).toHaveCount(1);
  await expect(page.locator("#chartApi .render-error, #chartPower .render-error")).toHaveCount(0);
  await page.locator('.primary-nav [data-site-view="compare"]').click();
  await page.getByRole("button", { name: "直接选预算和工具" }).click();
  await page.getByRole("button", { name: "查看推荐" }).click();
  await expect(page.locator("#quickGrid > .quick-card").first()).toBeVisible();
});

test("费用公式、预算临界点和分享URL刷新一致", async ({ page }) => {
  await page.goto("/?crequests=100&ctokens=20000&cdays=22&cinput=80&ccache=50&ccacheprice=0.2&cbudget=100#calculator");
  await expect(page.locator("#costCalculator")).toHaveAttribute("open", "");
  /* 默认模型Sonnet 5.5：44M总量，80%输入；半数缓存0.2，其余输入2、输出10。 */
  await expect(page.locator("#costResult")).toContainText("$126.72");
  await expect(page.locator("#costResult")).toContainText("超出月预算");
  await page.locator("#costInput").fill("0");
  await expect(page.locator("#costResult")).toContainText("$440");
  await expect(page).toHaveURL(/cinput=0/);
  await page.reload();
  await expect(page.locator("#costCalculator")).toHaveAttribute("open", "");
  await expect(page.locator("#costInput")).toHaveValue("0");
  await expect(page.locator("#costResult")).toContainText("$440");
  await page.locator("#costTokens").fill("0");
  await expect(page.locator("#costResult")).toContainText("有效数字");
  await page.locator("#costDays").fill("20");
  await expect(page.locator("#costResult")).toContainText("有效数字");
  await expect(page.locator("#costResult")).not.toContainText("预计月费");
  await page.locator("#costResetBtn").click();
  await expect(page.locator("#costTokens")).toHaveValue("20000");
  await expect(page).not.toHaveURL(/ccacheprice=/);
});

test("恢复常用条件留在当前操作区，不跳回旧的地址锚点", async ({ page }) => {
  await page.goto("/?budget=100");
  await page.locator("#savePresetBtn").click();
  await page.locator("#pickerBudget").selectOption("500");
  await page.locator("#loadPresetBtn").click();
  await expect(page.locator("#pickerBudget")).toHaveValue("100");
  expect(await page.locator("#loadPresetBtn").evaluate((e) => e.getBoundingClientRect().top)).toBeLessThan(900);
});

test("图表仍在下载时回到顶部，加载完成不重新跳回分享章节", async ({ page }) => {
  let release = () => {};
  const gate = new Promise((resolve) => { release = () => resolve(null); });
  let requested = false;
  await page.route("**/libs/echarts*.js", async (route) => { requested = true; await gate; await route.continue(); });
  try {
    await page.goto("/#s4", { waitUntil:"domcontentloaded" });
    await expect.poll(() => requested).toBe(true);
    await page.locator("#toTop").evaluate((el) => /** @type {HTMLElement} */ (el).click());
    await expect(page.getByRole("heading", { level: 1, name: /API 按量计费/ })).toBeFocused();
    release();
    await expect.poll(() => page.evaluate(chartLibraryLoaded)).toBe(true);
    await expect.poll(() => page.evaluate("scrollY")).toBeLessThan(10);
  } finally { release(); }
});

for (const failed of [false,true]) test(`显式导航下载期间主动转到其它控件，${failed ? "失败" : "完成"}后保留用户焦点`, async ({ page }) => {
  let release = () => {};
  const gate = new Promise((resolve) => { release = () => resolve(null); });
  let requested = false;
  await page.route("**/libs/echarts*.js", async (route) => { requested = true; await gate; if (failed) await route.abort(); else await route.continue(); });
  try {
    await page.goto("/", { waitUntil:"domcontentloaded" });
    const link = page.locator('.primary-nav [data-site-view="explore"]');
    await link.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => requested).toBe(true);
    const tabBtn = page.locator('[data-explore-tab="table"]');
    await tabBtn.focus();
    release();
    if (failed) await expect(page.locator("[data-retry-chart]").first()).toBeAttached();
    else await expect.poll(() => page.evaluate(chartLibraryLoaded)).toBe(true);
    await expect(tabBtn).toBeFocused();
  } finally { release(); }
});

for (const action of ["滚轮","PageUp"]) test(`显式导航下载期间通过${action}继续阅读，完成后不抢回目标章节`, async ({ page }) => {
  let release = () => {};
  const gate = new Promise((resolve) => { release = () => resolve(null); });
  let requested = false;
  await page.route("**/libs/echarts*.js", async (route) => { requested = true; await gate; await route.continue(); });
  await page.addInitScript(() => {
    window["programmaticScrolls"] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (...args) {
      window["programmaticScrolls"].push(this.id);
      return original.apply(this, args);
    };
  });
  try {
    await page.goto("/", { waitUntil:"domcontentloaded" });
    const link = page.locator('.primary-nav [data-site-view="explore"]');
    await link.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => requested).toBe(true);
    if (action === "滚轮") await page.mouse.wheel(0,-2000);
    else await page.keyboard.press("PageUp");
    const scrollsBeforeReady = await page.evaluate(() => window["programmaticScrolls"].length);
    release();
    await expect.poll(() => page.evaluate(chartLibraryLoaded)).toBe(true);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window["programmaticScrolls"].length)).toBe(scrollsBeforeReady);
  } finally { release(); }
});

test("保存与恢复常用条件、复制当前状态和删除预设", async ({ page }) => {
  await page.addInitScript(() => { window["clipboardTexts"] = []; Object.defineProperty(navigator,"clipboard",{ value:{ writeText: async (text) => { window["clipboardTexts"].push(text); } },configurable:true }); });
  await page.goto("/?budget=100&ccache=50&cbudget=88");
  await page.locator("#savePresetBtn").click();
  await expect(page.locator("#loadPresetBtn")).toBeEnabled();
  await page.locator("#pickerBudget").selectOption("500");
  await page.locator("#loadPresetBtn").click();
  await expect(page.locator("#pickerBudget")).toHaveValue("100");
  await goToSection(page, "#calculator");
  await expect(page.locator("#costCache")).toHaveValue("50");
  await expect(page.locator("#costBudget")).toHaveValue("88");
  await goToSection(page, "#quick");
  await page.locator("#shareResultsBtn").click();
  await expect(page.locator("#serviceFeedback")).toContainText("已复制");
  const url = await page.evaluate(() => window["clipboardTexts"].at(-1));
  expect(url).toContain("budget=100"); expect(url).toContain("ccache=50"); expect(url).toContain("cbudget=88");
  await page.reload();
  await expect(page.locator("#loadPresetBtn")).toBeEnabled();
  await page.locator("#clearPresetBtn").click();
  await expect(page.locator("#loadPresetBtn")).toBeDisabled();
});

test("完整权益保留年付实际金额，关闭后恢复入口焦点", async ({ page }) => {
  await page.goto("/?budget=200&region=intl&tool=claude");
  const card = page.locator("#quickGrid .quick-card").filter({ has:page.locator('[data-view-plan="plan-0002"]') }).first();
  await card.locator(".qc-details > summary").click();
  const button = card.locator("[data-view-plan]");
  await button.focus(); await page.keyboard.press("Enter");
  await expect(page.locator("#planDetailsModal")).toBeVisible();
  await expect(page.locator("#planDetailsBody")).toContainText("$200/年");
  await page.keyboard.press("Escape");
  await expect(page.locator("#planDetailsModal")).not.toBeVisible();
  await expect(button).toBeFocused();
});

test("无原生dialog时完整权益可循环焦点并还原背景", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLDialogElement.prototype,"showModal",{ value:undefined,configurable:true });
    Object.defineProperty(HTMLDialogElement.prototype,"close",{ value:undefined,configurable:true });
  });
  await page.goto("/#quick");
  await waitForApp(page);
  // 入口和首尾控件必须随弹窗一起出现，即使后续脚本无法下载。
  await page.route("**/js/*.js", route => route.abort());
  await page.locator("#quickGrid > .quick-card").first().locator(".qc-details > summary").click();
  const button = page.locator("#quickGrid [data-view-plan]").first();
  await button.click();
  const dialog = page.locator("#planDetailsModal");
  await expect(dialog).toBeVisible();
  await expect(page.locator("#planDetailsCloseBtn")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.locator(".plan-history > summary")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("#planDetailsCloseBtn")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(button).toBeFocused();
  expect(await page.locator("main").getAttribute("inert")).toBeNull();
});

test("排行明细包含当前口径全部行，并同步口径切换", async ({ page }) => {
  await page.goto("/?rscope=credits#rank");
  const dataRows = page.locator("#rankDetailBody tr:not(.rank-divider)");
  const noted = async () => Number((await page.locator("#rankNote").textContent() || "").match(/共 (\d+) 档/)?.[1]);
  await expect(page.locator('#chipRScope [data-rscope="credits"]')).toHaveAttribute("aria-checked","true");
  await expect(dataRows).toHaveCount(await noted());
  await expect(page.locator("#rankDetailBody .conf-lo")).toHaveCount(0);
  await expect(page.locator("#rankDetailBody .rank-divider")).toHaveCount(0);
  const officialCount = await dataRows.count();
  await page.locator('#chipRScope [data-rscope="all"]').click();
  await expect(page.locator('#chipRScope [data-rscope="all"]')).toHaveAttribute("aria-checked","true");
  await expect(dataRows).toHaveCount(await noted());
  expect(await dataRows.count()).toBeGreaterThan(officialCount);
  expect(await dataRows.count()).toBeGreaterThan(20);
  expect(await page.locator("#rankDetailBody .conf-lo").count()).toBeGreaterThan(0);
  await expect(page.locator("#rankDetailBody .rank-divider")).toHaveCount(1);
  await expect(page.locator("#rankDetailBody .rank-divider")).toContainText("以下为第三方、请求次数估算或模拟对照");
});

test("选购用量入口打开计算器并带入精确模型，示例预设和三情景可编辑且可分享", async ({ page }) => {
  await page.goto("/?budget=200&region=cn&task=hard");
  await page.locator("#checkWorkloadBtn").click();
  await expect(page).toHaveURL(/#calculator$/);
  await expect(page.locator("#costCalculator")).toHaveAttribute("open","");
  await expect(page.locator("#costBudget")).toHaveValue("200");
  await expect(page.locator("#costFeedback")).toContainText("同名的 API 模型");
  expect(await page.locator("#costModel").inputValue()).not.toBe("");
  await expect(page.locator("[data-cost-scenario-result]")).toHaveCount(3);
  const presets = page.getByRole("group", { name: "工作量预设", exact: true });
  const scenarios = page.getByRole("group", { name: "费用情景", exact: true });
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const edges = await page.locator(".cost-scenario-results tr").evaluateAll(rows => rows.map(row => Array.from(row.children, cell => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      return range.getClientRects()[0].left;
    })));
    for (const row of edges.slice(1)) row.forEach((x, i) => expect(Math.abs(x - edges[0][i])).toBeLessThan(2));
    const first = await presets.boundingBox();
    const second = await scenarios.boundingBox();
    expect(Math.max(second.x - first.x - first.width, second.y - first.y - first.height)).toBeGreaterThanOrEqual(12);
  }
  await expect(page.locator("#costResult")).toContainText("不代表真实用户用量");
  await page.locator('[data-cost-preset="light"]').click();
  await expect(page.locator("#costRequests")).toHaveValue("20");
  await expect(page.locator("#costTokens")).toHaveValue("5000");
  await page.locator('[data-cost-scenario="conservative"]').click();
  await expect(page.locator("#costInput")).toHaveValue("60");
  await expect(page.locator("#costCache")).toHaveValue("50");
  await expect(page.locator('[data-cost-scenario="conservative"]')).toHaveAttribute("aria-pressed","true");
  await expect(page).toHaveURL(/cscenario=conservative/);
  await page.reload();
  await expect(page.locator("#costInput")).toHaveValue("60");
  await expect(page.locator("#costRequests")).toHaveValue("20");
  await page.locator("#costInput").fill("75");
  await expect(page.locator('[data-cost-scenario="conservative"]')).toHaveAttribute("aria-pressed","false");
  await expect(page).not.toHaveURL(/cscenario=conservative/);
  await page.locator("#costTokens").fill("0");
  await page.locator("#costDays").fill("21");
  await expect(page.locator("#costTokens")).toHaveValue("0");
  await expect(page.locator("#costResult")).toContainText("有效数字");
  await expect(page.locator("[data-cost-scenario-result]")).toHaveCount(0);
});

test("表格应用选购条件叠加搜索，自动续费预算可包含优惠档并在刷新后还原", async ({ page }) => {
  await page.goto("/?budget=100&region=cn&tool=claude&billing=A&q=GLM#table");
  const apply = page.locator('[data-apply-picker="table"]');
  await apply.click();
  await expect(apply).toHaveAttribute("aria-pressed","true");
  await expect(page.locator("#tableScope")).toContainText("自动续费");
  await expect(page.locator("#tableScope")).toContainText("叠加");
  await expect(page.locator("#tableBody")).toContainText("GLM Coding V3 Lite");
  await expect(page).toHaveURL(/tapply=1/);
  await page.reload();
  await expect(apply).toHaveAttribute("aria-pressed","true");
  await expect(page.locator("#searchInput")).toHaveValue("GLM");
  await apply.click();
  await expect(page.locator("#tableScope")).toContainText("尚未应用选购条件");
  await expect(page.locator("#searchInput")).toHaveValue("GLM");
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe("GLM");
});

test("个人图应用选购支付方式时停用本区切换，取消、清除与后退恢复一致", async ({ page }) => {
  await page.goto("/?region=intl&billing=M&pbilling=Y#s1");
  const monthly = page.locator('#chipBilling [data-billing="M"]');
  const annual = page.locator('#chipBilling [data-billing="Y"]');
  const apply = page.locator('[data-apply-picker="personal"]');
  await expect(annual).toBeEnabled();
  await expect(annual).toHaveAttribute("aria-checked","true");
  await apply.click();
  await expect(monthly).toBeDisabled();
  await expect(annual).toBeDisabled();
  await expect(annual).toHaveAttribute("aria-describedby","personalScope");
  await expect(page.locator("#personalScope")).toContainText("暂不可切换");
  await page.reload();
  await expect(annual).toBeDisabled();
  await apply.click();
  await expect(annual).toBeEnabled();
  await expect(annual).toHaveAttribute("aria-checked","true");
  await apply.click();
  await goToSection(page, "#rank");
  await goToSection(page, "#s1");
  await apply.click();
  await expect(annual).toBeEnabled();
  await page.goBack();
  await page.goBack();
  await expect(annual).toBeDisabled();
  await page.locator("#personalResetBtn").click();
  await expect(annual).toBeEnabled();
  await expect(monthly).toHaveAttribute("aria-checked","true");
});
