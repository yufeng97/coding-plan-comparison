"use strict";
const { test, expect } = require("@playwright/test");
const { BENCHMARKS, MAINTENANCE, STORAGE_KEYS, catalog, waitForData } = require("./helpers");

const followed = MAINTENANCE.changes.find((change) => change.kind === "plan");
const readIds = MAINTENANCE.changes.filter((change) => change.id === followed.id).map((change) => change.changeId);
/** @param {import("@playwright/test").Page} page */
const storedFollow = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "null"), STORAGE_KEYS.follow);
const tab = (page, name) => page.getByRole("link", { name, exact:true });

test("Antigravity 和 DSH 可从分享链接直达，常用工具切换后保留有效套餐", async ({ page }) => {
  await page.goto("/?tool=antigravity&region=all&budget=200");
  await page.locator("#pickerMoreSummary").click();
  const tools = page.getByRole("combobox", { name: "常用工具" });
  await expect(tools).toHaveValue("antigravity");
  await expect(page.locator(".quick-card.is-primary .qc-plan")).toContainText("Google AI Pro");
  await tools.selectOption("dsh");
  await expect(page.locator(".quick-card.is-primary .qc-plan")).toContainText(/Token Plan|方舟/);
  await expect(page).toHaveURL(/tool=dsh/);
  await page.reload();
  await page.locator("#pickerMoreSummary").click();
  await expect(tools).toHaveValue("dsh");
});

test("Arena 切换独立协议，按来源精度显示分数、区间和样本量", async ({ page }) => {
  await page.goto("/#benchmarks");
  await page.locator("#publicBenchmarkFamily").selectOption("arena");
  for (const id of ["arena-webdev", "arena-agent-code", "arena-agent"]) {
    const item = BENCHMARKS.public.scores.find(r => r.benchmarkId === id && r.sampleCount && r.uncertainty);
    expect(item).toBeTruthy();
    await page.locator("#publicBenchmarkSelect").selectOption(id);
    await page.locator("#publicBenchmarkMode").selectOption("all");
    const first = page.locator("tr:has(.public-score-value)").first();
    await expect(first.locator(".public-score-value")).toContainText(Number(item.score.toFixed(1)) + "分");
    await expect(first).toContainText(item.uncertainty);
    await expect(first).toContainText(item.sampleCount.toLocaleString("zh-CN") + " " + item.sampleUnit);
    await expect(first.locator(".public-score-value")).not.toContainText("%");
  }
});

test("手机首屏直达近期变化，历史公告可用键盘展开，已拒绝线索不出现在官方索引", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const headline = page.getByRole("link", { name: /最新动态/ });
  const date = await headline.locator("time").getAttribute("datetime");
  const title = await headline.locator(".hero-news-text").innerText();
  await headline.click();
  await expect(page).toHaveURL(/#dynamics$/);
  const recent = page.locator("#dynamicsList > li");
  expect(await recent.count()).toBeLessThanOrEqual(8);
  await expect(recent.first()).toBeVisible();
  await expect(recent.first().locator("time")).toHaveAttribute("datetime", date);
  await expect(recent.first()).toContainText(title.replace(/…$/, ""));
  const earlier = page.locator("details").filter({ has: page.locator("#earlierList") });
  if (await earlier.count()) {
    await expect(earlier.locator("li").first()).toBeHidden();
    await earlier.locator(":scope > summary").focus();
    await page.keyboard.press("Enter");
    await expect(earlier.locator("li").first()).toBeVisible();
  }
  const rejected = new Set(require("../../data/news/decisions.json").items.filter(item => item.status === "rejected").map(item => item.url));
  const links = await page.locator("#officialNews a").evaluateAll(elements => elements.map(a => a.getAttribute("href")));
  expect(links.filter(url => rejected.has(url))).toEqual([]);
  expect(await page.locator("#dynamics").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("手工公告先给出影响与来源，键盘展开后可读完整型号和单价", async ({ page }) => {
  await page.setViewportSize({width:320,height:812});
  await page.goto("/#dynamics");
  const title = "Meta 停用两个模型 ID";
  const earlier = page.locator("details").filter({has:page.locator("#earlierList")});
  if (await earlier.count()) await earlier.locator(":scope > summary").click();
  const item = page.locator("#dynamicsList > li, #earlierList > li").filter({has:page.getByText(title,{exact:true})});
  await expect(item.getByText(/订阅的 Contributor 模式不受影响/).first()).toBeVisible();
  await expect(item.getByRole("link",{name:/Meta Model API 定价文档/})).toHaveAttribute("href","https://dev.meta.ai/docs/pricing-rate-limits");
  const details = item.locator("details p");
  await expect(details).toBeHidden();
  const toggle = item.getByText("查看完整公告");
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(details).toBeVisible();
  await expect(details).toContainText("muse-spark-1.3-contributor");
  await expect(details).toContainText("输出 $4.25");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.keyboard.press("Space");
  await expect(details).toBeHidden();
  await expect(toggle).toBeFocused();
});

test("首屏保留预渲染资料，来源、动态与用量解析只在对应操作后下载", async ({ page }) => {
  /** @type {string[]} */
  const requests = [];
  page.on("request", request => {
    const match = new URL(request.url()).pathname.match(/\/(SiteSources|SiteDynamics|usage-import)-[\w-]+\.js$/);
    if (match) requests.push(match[1]);
  });
  /** @type {string[]} */
  const hydrationErrors = [];
  page.on("console", entry => {
    if (entry.type() === "error" && /hydration/i.test(entry.text())) hydrationErrors.push(entry.text());
  });
  await page.clock.setFixedTime(new Date("2099-01-01T04:00:00Z"));
  await page.goto("/", { waitUntil: "networkidle" });
  expect(await page.locator("#sourceList .source-group").count()).toBeGreaterThan(0);
  expect(await page.locator("#dynamicsList li").count()).toBeGreaterThan(0);
  expect(requests).toEqual([]);
  await tab(page, "动态与关注").click();
  await expect.poll(() => [...requests]).toEqual(["SiteDynamics"]);

  /* 下载期间原生折叠已经可用，接管后保留打开状态与焦点。 */
  let resume = () => {};
  const hold = new Promise(resolve => { resume = () => resolve(undefined); });
  await page.route("**/SiteSources-*.js", async route => { await hold; await route.continue(); });
  await tab(page, "来源说明").click();
  await expect.poll(() => [...requests]).toEqual(["SiteDynamics", "SiteSources"]);
  const group = page.locator("#sourceList .source-group").first();
  const summary = group.locator("summary");
  await summary.focus();
  await summary.press("Enter");
  const statuses = await page.locator("#uncertainList .price-check-status").elementHandles();
  resume();
  await expect(page.locator('[data-deferred-section="sources"]')).toHaveAttribute("data-section-day", "2099-01-01");
  await expect(group).toHaveAttribute("open", "");
  await expect(summary).toBeFocused();
  expect(hydrationErrors).toEqual([]);
  expect(await page.evaluate(nodes => nodes.every(node => node.isConnected), statuses)).toBe(true);

  await tab(page, "用量算账").click();
  await page.locator("#usageImport > summary").click();
  await page.locator("#usageImportText").fill('{"daily":[{"date":"2026-10-01","inputTokens":1000}]}');
  await page.locator("#usageImportBtn").click();
  await expect(page.locator("#usageImportFeedback")).toContainText("已导入");
  await page.locator("#usageImportBtn").click();
  expect(requests).toEqual(["SiteDynamics", "SiteSources", "usage-import"]);
});

test("生成当天打开动态后补齐历史，下载期间展开的折叠和焦点仍在", async ({ page, request }) => {
  const html = await (await request.get("/")).text();
  const day = /data-section-day="([\d-]+)"/.exec(html)?.[1];
  await page.clock.setFixedTime(new Date(day + "T04:00:00Z"));
  let resume = () => {};
  const hold = new Promise(resolve => { resume = () => resolve(undefined); });
  await page.route("**/SiteDynamics-*.js", async route => { await hold; await route.continue(); });
  await page.goto("/");
  const earlier = page.locator("details").filter({ has: page.locator("#earlierList") });
  const summary = earlier.locator(":scope > summary");
  await expect(earlier.locator("li")).toHaveCount(1);
  await tab(page, "动态与关注").click();
  await summary.focus();
  await summary.press("Enter");
  const count = Number((await summary.innerText()).match(/(\d+) 条/)[1]);
  resume();
  await expect(earlier.locator("li")).toHaveCount(count);
  await expect(earlier.locator("li").last()).toBeVisible();
  await expect(summary).toBeFocused();
});

test("生成当天直达来源说明可展开正文，全程复用预渲染内容", async ({ page, request }) => {
  const html = await (await request.get("/")).text();
  const day = /data-section-day="([\d-]+)"/.exec(html)?.[1];
  expect(day).toBeTruthy();
  await page.clock.setFixedTime(new Date(day + "T04:00:00Z"));
  const requests = [];
  page.on("request", req => { if (/\/Site(?:Sources|Dynamics)-/.test(req.url())) requests.push(req.url()); });
  await page.goto("/#uncertainWrap", { waitUntil: "networkidle" });
  await expect(page.locator("#sources")).toBeVisible();
  const details = page.locator("#uncertainWrap");
  if (await details.getAttribute("open") === null) await details.locator(":scope > summary").click();
  await expect(details.locator("li").first()).toBeVisible();
  expect(requests).toEqual([]);
});

test("首页按标签延迟加载资料，历史返回和回首页保留视图且不重复下载", async ({ page }) => {
  const requests = [];
  page.on("request", (request) => {
    const match = new URL(request.url()).pathname.match(/\/(benchmark|maintenance)-data(?:-\w+)?\.js$/);
    if (match) requests.push(match[1]);
  });
  await page.goto("/", { waitUntil:"networkidle" });
  await expect(page.locator("#routineTitle")).toBeVisible();
  await expect(tab(page, "怎么选")).toHaveAttribute("aria-current", "page");
  expect(requests).toEqual([]);
  await expect(page.locator("#benchmarks")).toBeHidden();
  await expect(page.locator("#updates")).toBeHidden();

  await tab(page, "模型评测").click();
  await expect(page.locator("#publicBenchmarkBody tr").first()).toBeVisible();
  await expect(page.locator("#quick")).toBeHidden();
  await expect(tab(page, "模型评测")).toHaveAttribute("aria-current", "page");
  expect(requests).toEqual(["benchmark"]);

  await tab(page, "动态与关注").click();
  await page.locator('[data-news-tab="updates"]').click();
  await waitForData(page, "maintenance");
  await expect(page.locator("#benchmarks")).toBeHidden();
  expect(requests).toEqual(["benchmark", "maintenance"]);

  await page.goBack();
  await page.goBack();
  await expect(tab(page, "模型评测")).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#publicBenchmarkBody tr").first()).toBeVisible();
  await expect(page.locator("#updates")).toBeHidden();
  await tab(page, "怎么选").click();
  await expect(page.locator("#routineTitle")).toBeVisible();
  await expect(page.locator(".hero")).toBeVisible();
  await expect(page.locator("#benchmarks")).toBeHidden();
  expect(requests).toEqual(["benchmark", "maintenance"]);
});

for (const [kind, label] of [["benchmark", "模型评测"], ["maintenance", "动态与关注"]]) {
  test(`${label}下载失败显示局部重试，恢复数据后首页仍可使用`, async ({ page }) => {
    let fail = true;
    let attempts = 0;
    await page.route(`**/js/${kind}-data*.js`, async (route) => {
      attempts++;
      if (fail) await route.abort(); else await route.continue();
    });
    await page.goto("/", { waitUntil:"networkidle" });
    expect(attempts).toBe(0);
    await tab(page, label).click();
    if (kind === "maintenance") await page.locator('[data-news-tab="updates"]').click();
    const status = page.locator(`#${kind}DataStatus`);
    const retry = status.locator(`[data-retry-data="${kind}"]`);
    await expect(retry).toBeVisible();
    await expect(status).toContainText("数据文件下载失败");
    expect(attempts).toBe(1);
    fail = false;
    await retry.click();
    await waitForData(page, /** @type {"benchmark" | "maintenance"} */ (kind));
    await expect(status).toBeEmpty();
    expect(attempts).toBe(2);
    if (kind === "benchmark") await expect(page.locator("#publicBenchmarkBody tr").first()).toBeVisible();
    else await expect(page.locator("#maintenanceSummary")).not.toBeEmpty();
    await tab(page, "怎么选").click();
    await expect(page.locator("#routineTitle")).toBeVisible();
    await expect(page.locator("#loadFailure")).toBeHidden();
  });
}

test("历史数据尚未下载时关注操作保留已读ID，打开维护页后不会重新报未读", async ({ page }) => {
  let requested = false;
  await page.route("**/js/maintenance-data*.js", async (route) => { requested = true; await route.continue(); });
  await page.addInitScript(({ planId, readChangeIds }) => {
    localStorage.setItem("cp-followed-plans-v1", JSON.stringify({ version:1, planIds:[planId], readChangeIds }));
  }, { planId:followed.id, readChangeIds:readIds });
  await page.goto("/#quick", { waitUntil:"networkidle" });
  expect(requested).toBe(false);
  const watch = page.locator("#quickGrid > .quick-card").first().locator("[data-watch-plan]");
  const planId = await watch.getAttribute("data-watch-plan");
  const previous = await watch.getAttribute("aria-pressed");
  await watch.click();
  await expect(watch).toHaveAttribute("aria-pressed", previous === "true" ? "false" : "true");
  expect((await storedFollow(page)).readChangeIds).toEqual(readIds);
  // 还原当前主卡的关注状态，让维护页只检验预置套餐的已读历史。
  await watch.click();
  expect(requested).toBe(false);
  await tab(page, "动态与关注").click();
  await page.locator('[data-news-tab="updates"]').click();
  await waitForData(page, "maintenance");
  await expect(page.locator("#followedChanges")).toContainText("没有未读");
  await expect(page.locator("#markFollowReadBtn")).toBeDisabled();
  expect((await storedFollow(page)).readChangeIds).toEqual(readIds);
  expect(planId).toMatch(/^plan-/);
});

test("测评贡献下载失败可在当前标签重试，任务筛选返回后仍与结果一致", async ({ page }) => {
  let fail = true;
  await page.route("**/js/benchmark-data*.js", async (route) => {
    if (fail) await route.abort(); else await route.continue();
  });
  await page.goto("/#contribute", { waitUntil:"networkidle" });
  await page.locator("#contributionType").selectOption("benchmark");
  const status = page.locator("#contributionDataStatus");
  await expect(status).toContainText("数据文件下载失败");
  const retry = status.locator("[data-retry-data='benchmark']");
  await expect(retry).toBeVisible();
  fail = false;
  await retry.click();
  await expect(status).toBeEmpty();
  await expect(page.locator("#contributionTemplate")).toHaveValue(/任务：[^\n]+/);
  await tab(page, "模型评测").click();
  // 数据在纠错页已重试成功，公开榜组件仍需加载。等榜单落位再点击它下方的折叠标题。
  await waitForData(page, "benchmark");
  const tools = page.locator("#contributorBenchmarkTools");
  await tools.locator(":scope > summary").click();
  await expect(tools).toHaveAttribute("open", "");
  await page.locator("#benchmarkTask").selectOption("csv-export");
  await expect(page.locator("#benchmarkTasks details")).toHaveCount(1);
  await tab(page, "怎么选").click();
  await tab(page, "模型评测").click();
  await expect(page.locator("#benchmarkTask")).toHaveValue("csv-export");
  await expect(page.locator("#benchmarkTasks details")).toHaveCount(1);
});

test("纠错链接预填真实项目与所选证据模板，来源组默认折叠", async ({ page }) => {
  const requests = [];
  page.on("request", (request) => { if (/(benchmark|maintenance)-data[-\w]*\.js/.test(request.url())) requests.push(request.url()); });
  await page.goto("/#contribute", { waitUntil:"networkidle" });
  const link = page.locator("#contributionIssueLink");
  await expect(link).toBeVisible();
  const correction = new URL(await link.getAttribute("href"));
  expect(correction.origin + correction.pathname).toBe("https://github.com/yufeng97/coding-plan-comparison/issues/new");
  expect(correction.searchParams.get("title")).toBe("套餐纠错与更新");
  expect(correction.searchParams.get("body")).toBe(await page.locator("#contributionTemplate").inputValue());
  await page.locator("#contributionType").selectOption("vendor");
  const vendor = new URL(await link.getAttribute("href"));
  expect(vendor.searchParams.get("title")).toBe("收录新厂商 / 套餐");
  expect(vendor.searchParams.get("body")).toBe(await page.locator("#contributionTemplate").inputValue());
  expect(vendor.searchParams.get("body")).toContain("申请收录新厂商");
  expect(requests).toEqual([]);

  await tab(page, "来源说明").click();
  const groups = page.locator("#sourceList .source-group");
  expect(await groups.count()).toBeGreaterThan(5);
  expect(await groups.evaluateAll((elements) => elements.every((element) => !element.hasAttribute("open")))).toBe(true);
  await expect(groups.first().locator("a").first()).toBeHidden();
  await groups.first().locator("summary").click();
  await expect(groups.first().locator("a").first()).toBeVisible();
  expect(requests).toEqual([]);
});

/** 当前协议的成绩里分数最高的配置（「每模型最佳配置」的首行）。 @param {string} protocolId */
function topScore(protocolId) {
  return BENCHMARKS.public.scores.filter((score) => score.benchmarkId === protocolId)
    .sort((a, b) => b.score - a.score || a.model.localeCompare(b.model))[0];
}

test("评测显示合理精度和来源区间，未公布区间单独说明", async ({ page }) => {
  await page.goto("/#benchmarks");
  await expect(page.locator("#publicBenchmarkBody tr").first()).toBeVisible();
  const protocolId = await page.locator("#publicBenchmarkSelect").inputValue();
  const protocol = BENCHMARKS.public.benchmarks.find((benchmark) => benchmark.id === protocolId);
  const top = topScore(protocolId);
  const first = page.locator("#publicBenchmarkBody tr").first();
  expect(await first.locator(".public-score-value").evaluate((cell) => cell.childNodes[0].textContent)).toBe(Number(top.score.toFixed(1)) + protocol.unit);
  await expect(first.locator("td").nth(2)).toHaveText(top.costUSD == null ? "未公布" : "$" + Number(top.costUSD.toFixed(2)));
  const uncertainty = first.locator(".public-score-uncertainty");
  await expect(uncertainty).toBeVisible();
  if (top.uncertainty) await expect(uncertainty).toHaveAttribute("title", top.uncertainty);
  expect(await page.locator("#publicBenchmarkBody").innerText()).not.toMatch(/74\.115|4\.4291/);
  /* 带数值区间的协议：切换后验证「来源区间」显示、合理精度截断与完整区间提示 */
  const rangeRe = /([\d.]+)%?\s*[–—-]\s*([\d.]+)%/;
  const rangedProtocol = BENCHMARKS.public.benchmarks.find((benchmark) => rangeRe.test(topScore(benchmark.id)?.uncertainty || ""));
  if (!rangedProtocol) throw new Error("缺少含数值区间的评测协议");
  await page.locator("#publicBenchmarkFamily").selectOption(rangedProtocol.family);
  await page.locator("#publicBenchmarkSelect").selectOption(rangedProtocol.id);
  const rangedTop = topScore(rangedProtocol.id);
  const rangedFirst = page.locator("#publicBenchmarkBody tr").first();
  const rangedUncertainty = rangedFirst.locator(".public-score-uncertainty");
  await expect(rangedUncertainty).toContainText("来源区间");
  await expect(rangedUncertainty).toHaveAttribute("title", rangedTop.uncertainty);
  expect(await page.locator("#publicBenchmarkBody").innerText()).not.toMatch(/74\.115|4\.4291/);
  /* 来源没有公布区间的成绩：经页面筛选到该行 */
  const plain = BENCHMARKS.public.scores.find((score) => !score.uncertainty);
  const plainProtocol = BENCHMARKS.public.benchmarks.find((benchmark) => benchmark.id === plain.benchmarkId);
  await page.locator("#publicBenchmarkFamily").selectOption(plainProtocol.family);
  await page.locator("#publicBenchmarkSelect").selectOption(plainProtocol.id);
  await page.locator("#publicBenchmarkMode").selectOption("all");
  await page.locator("#publicModelSearch").fill(plain.model);
  await expect(page.locator(".public-score-uncertainty").filter({ hasText:"置信区间未公布" }).first()).toBeVisible();
});

/** 在各评测协议的完整榜单中找到指向某档套餐的链接（逐个切换评测用途与协议）。
 * @param {import("@playwright/test").Page} page @param {string} planId */
async function benchmarkPlanLink(page, planId) {
  const family = page.locator("#publicBenchmarkFamily"), protocol = page.locator("#publicBenchmarkSelect");
  const link = page.locator(`#publicBenchmarkBody [data-benchmark-plan="${planId}"]`).first();
  const values = (select) => select.locator("option").evaluateAll((options) => options.map((option) => option.getAttribute("value")));
  for (const familyValue of await values(family)) {
    await family.selectOption(familyValue);
    for (const protocolValue of await values(protocol)) {
      await protocol.selectOption(protocolValue);
      if (await link.count()) return link;
    }
  }
  throw new Error("没有评测成绩链接到 " + planId);
}

test("评测套餐链接按永久ID打开付费与免费权益，关闭后返回原链接", async ({ page }) => {
  await page.setViewportSize({ width:375, height:812 });
  await page.goto("/#benchmarks");
  await expect(page.locator("#publicBenchmarkBody tr").first()).toBeVisible();
  await page.locator("#publicBenchmarkMode").selectOption("all");
  // Freebuff 公布可访问的精确型号，Copilot Free 只公开自动选择资格。
  const freeId = "plan-0225";
  expect(catalog.isFreeCodingEntry(catalog.findPlanReference(freeId))).toBe(true);
  for (const id of ["plan-0075", freeId]) {
    const plan = catalog.findPlanReference(id);
    const link = await benchmarkPlanLink(page, id);
    if (!await link.isVisible()) await link.locator("xpath=ancestor::details[1]").locator("summary").click();
    const fallback = new URL(await link.getAttribute("href"), page.url());
    expect(fallback.searchParams.get("q")).toBe(plan.vendor + " " + plan.plan);
    expect(fallback.hash).toBe(catalog.isFreeCodingEntry(plan) ? "#free" : "#table");
    const title = (await link.textContent()).trim();
    await link.click();
    await expect(page.locator("#planDetailsModal")).toBeVisible();
    await expect(page.locator("#planDetailsTitle")).toHaveText(title);
    await expect(page).toHaveURL(/#benchmarks$/);
    await expect(page.locator("#planDetailsBody a[href^='https://']").first()).toBeVisible();
    await page.locator("#planDetailsCloseBtn").click();
    await expect(page.locator("#planDetailsModal")).toBeHidden();
    await expect(link).toBeFocused();
  }
});
