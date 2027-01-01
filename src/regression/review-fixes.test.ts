
/* 2026-10 审查回归：真实 Vue 整页、生产构建与数据校验接口，原 test-review-fixes.js。 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
import { test } from "vitest";
import { openPage, type Page } from "../test/page";

const root = path.resolve(".");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const dataSource = fs.readFileSync(path.join(root, "data/sources/data.js"), "utf8");
const requireTool = createRequire(import.meta.url);
const { validateData } = requireTool("../../scripts/build/validate-data.js") as { validateData(options: { workspace: string; source: string; indexHtml?: string }): { errors: string[]; warns: string[] } };
const validate = (source: string) => validateData({ workspace: root, source });
const badges = (page: Page, id: string) => page.runtime.planBadges(page.runtime.findPlanReference(id)!).map((b: { t: string }) => b.t);
const query = <T extends HTMLElement = HTMLElement>(selector: string) => {
  const element = document.querySelector<T>(selector);
  assert.ok(element, selector);
  return element;
};

test("风险标签只读结构字段，备注里的金额与支持 BYOK 不被误判", async () => {
  const page = await openPage();
  assert.equal(badges(page, "plan-0033").includes("访问不稳"), false);
  assert.ok(badges(page, "plan-0058").includes("访问不稳"));
  for (const id of ["plan-0101", "plan-0128"]) {
    assert.equal(badges(page, id).includes("要自备 Key"), false);
    assert.equal(badges(page, id).includes("推理另计"), false);
  }
  assert.ok(badges(page, "plan-0117").includes("要自备 Key"));
  assert.ok(badges(page, "plan-0114").includes("推理另计"));
  page.healthy();
});

test("中转站按名单判定，未登记转售被校验拒绝，否定说法不误报", () => {
  assert.deepEqual(validate(dataSource).errors, []);
  const withNote = (note: string) => dataSource +
    '\nPLANS.find(p => p.id === "plan-0003").note = ' + JSON.stringify(note) + ';';
  const marked = validate(withNote("本站经中转站转售；高峰期优先访问"));
  assert.ok(marked.errors.some((e) => /未登记到 RELAY_VENDORS.*plan-0003/.test(e)));
  assert.deepEqual(validate(withNote("官方直售，不是中转站；高峰期优先访问")).errors, []);
});

test("单模块入口加载，主题同步先于样式，加载提示先于入口", () => {
  const tags = [...html.matchAll(/<script\b([^>]*)\bsrc="([^"?]+)[^"]*"([^>]*)><\/script>/g)]
    .map((m) => ({ file: m[2]!, attrs: m[1]! + m[3]!, at: m.index }));
  assert.deepEqual(tags.filter((t) => t.file.startsWith("js/") && !/type="application\/json"/.test(t.attrs)).map((t) => t.file), ["js/theme-init.js", "js/app-loader.js"]);
  const theme = tags.find((t) => t.file === "js/theme-init.js")!, loader = tags.find((t) => t.file === "js/app-loader.js")!;
  const entries = tags.filter((t) => /\btype="module"/.test(t.attrs));
  assert.equal(entries.length, 1);
  assert.equal(entries[0]!.file, "src/main.ts");
  assert.doesNotMatch(entries[0]!.attrs, /\basync\b/);
  assert.doesNotMatch(theme.attrs, /\b(?:defer|async)\b/);
  assert.ok(theme.at < html.indexOf('rel="stylesheet"'));
  assert.match(loader.attrs, /\bdefer\b/);
  assert.ok(loader.at < html.indexOf("</head>"));
  assert.ok(fs.existsSync(path.join(root, "src/App.vue")));
  assert.ok(fs.existsSync(path.join(root, "src/application/startup.ts")));
});

test("API 明细单一渲染来源，图表加载前后名称一致", async () => {
  const page = await openPage();
  assert.equal(document.getElementById("apiDetailBody"), null);
  page.runtime.activatePageForTarget(page.byId("s4"));
  await page.settle();
  assert.equal(page.charts.has("chartApi"), false);
  const before = page.byId("apiDetailBody").innerHTML;
  assert.match(page.byId("apiDetailBody").textContent!, /DeepSeek · V4-Pro/);
  assert.doesNotMatch(before, /DeepSeek · DeepSeek|\(Z\.ai\)|\[硅基\]/);
  page.fire(page.anchor("#s4"), "click");
  await page.settle();
  assert.ok(page.charts.has("chartApi"));
  assert.equal(page.byId("apiDetailBody").innerHTML, before);
  page.healthy();
});

test("来源列表只展示当前记录引用的核价来源，历史证据保留在台账", async () => {
  const page = await openPage(), app = page.runtime;
  const referenced = new Set(Object.values(app.PRICE_CHECKS.rows).flatMap((row) => row.sourceIds.map(id => app.PRICE_CHECKS.sources[id]!.url))).size;
  const list = page.byId("sourceList").textContent!;
  assert.match(list, new RegExp("本次逐条核价来源（" + referenced + " 页）"));
  assert.equal(page.byId("sourceList").querySelectorAll(".audit-sources > ul > li > a").length, referenced);
  assert.doesNotMatch(page.byId("sourceList").innerHTML, /google-ai-plus-availability/);
  assert.equal("google-plus-us" in app.PRICE_CHECKS.sources, false);
  assert.match(dataSource, /"google-plus-us":\s*\{/);
  page.healthy();
});

test("旧计算链接的费用模型按固定身份解析，校验器拒绝失效型号，标题年月错位给出警告", async () => {
  const page = await openPage({ url: "/#calculator" }), app = page.runtime;
  assert.equal(page.byId<HTMLSelectElement>("costModel").value, app.pickerDefault.value?.apiKey);
  assert.equal(app.CALC_DEFAULT_MODEL, app.CALC_DEFAULT_API.vendor + "|" + app.CALC_DEFAULT_API.model);
  const broken = dataSource.replace('const CALC_DEFAULT_API = { vendor: "Anthropic", model: "Claude Sonnet 5.5" };', 'const CALC_DEFAULT_API = { vendor: "Anthropic", model: "Claude Sonnet 4" };');
  assert.notEqual(broken, dataSource);
  assert.ok(validate(broken).errors.some((e) => /CALC_DEFAULT_API/.test(e)));
  const { renderHomeTitle } = requireTool("../../scripts/build/home-title.js");
  const december = renderHomeTitle(html, "2026-12-31");
  assert.match(december, /<title>Coding Plan 全球比价中心 · 2026年12月<\/title>/);
  assert.match(renderHomeTitle(html, "2027-01-01"), /<title>Coding Plan 全球比价中心 · 2027年1月<\/title>/);
  const shifted = dataSource.replace(/updated: "\d{4}-\d{2}-\d{2}"/, 'updated: "2027-01-01"');
  const stale = validateData({ workspace: root, source: shifted, indexHtml: december });
  assert.ok(stale.warns.some((w) => /<title> 的年月/.test(w)));
  assert.equal(validate(dataSource).warns.some((w) => /<title> 的年月/.test(w)), false);
  page.healthy();
});

test("推荐偏好与公开评测协议筛选可分享，非法参数回退默认", async () => {
  let page = await openPage({ url: "/?budget=200&region=cn&task=hard" });
  const app = page.runtime;
  assert.equal(app.chooseMain(app.eligibleProfiles())!.p.id, "plan-0086");
  app.pickerState.priority = "price";
  const pool = app.eligibleProfiles();
  const main = app.chooseMain(pool)!;
  assert.ok(Math.abs(app.pickerMonthlyCNY(main.p) - Math.min(...pool.filter((x: { headline: unknown }) => x.headline).map((x: { p: Plan }) => app.pickerMonthlyCNY(x.p)))) < 0.06);
  app.pickerState.priority = "ability";
  await page.settle();
  const abilityPool = app.eligibleProfiles(), abilityMain = app.chooseMain(abilityPool)!;
  assert.equal(app.abilityValue(abilityMain.p, abilityMain.headline), -1);
  const protocol = page.byId<HTMLSelectElement>("pickerProtocol");
  protocol.value = "deepswe-v1-1";
  page.fire(protocol, "change");
  await page.settle();
  assert.equal(new URLSearchParams(location.search).get("proto"), "deepswe-v1-1");
  assert.equal(page.byId<HTMLSelectElement>("pickerProtocol").value, "deepswe-v1-1");
  const deepMain = app.chooseMain(abilityPool)!;
  const score = app.abilityValue(deepMain.p, deepMain.headline, "deepswe-v1-1");
  assert.ok(score > 0 && app.hardRepresentatives(abilityPool).every((x) => app.abilityValue(x.p, x.headline, "deepswe-v1-1") <= score));
  const url = location.href;
  page.healthy();
  page = await openPage({ url });
  assert.equal(page.runtime.pickerState.protocol, "deepswe-v1-1");
  page.healthy();
  page = await openPage({ url: "/?priority=hack&proto=hack" });
  assert.equal(page.runtime.pickerState.priority, "quota");
  assert.equal(page.runtime.pickerState.protocol, "cursorbench-4-1");
  page.healthy();
});

test("多路线推荐卡、KPI 条与卡片对比按钮同步", async () => {
  const page = await openPage({ url: "/?budget=200&region=cn" });
  const cards = Array.from(document.querySelectorAll("#quickGrid .quick-card:not(.quick-card-api)"));
  assert.ok(cards.length >= 2);
  for (const card of cards) assert.ok(card.querySelector(".qc-kpis"));
  const control = cards[0]!.querySelector<HTMLButtonElement>(".cmp-add")!, id = control.dataset.planId!;
  page.fire(control, "click");
  await page.settle();
  assert.deepEqual(page.runtime.cmpState.items.map((p: Plan) => p.id), [id]);
  for (const btn of page.byId("quickGrid").querySelectorAll(`.cmp-add[data-plan-id="${id}"]`)) assert.equal(btn.getAttribute("aria-pressed"), "true");
  assert.match(page.byId("pickerNote").textContent!, /^符合条件共 \d+ 档/);
  assert.match(page.byId("pickerRulesNote").textContent!, /中转站与国家限定套餐不参与通用推荐/);
  page.healthy();
});

test("复制推荐摘要为纯文本，含条件、主计划、候选与当前链接", async () => {
  const page = await openPage({ url: "/?budget=200&region=cn&task=hard&priority=ability" });
  page.fire(page.byId("copySummaryBtn"), "click");
  await page.settle();
  const text = page.copied!;
  assert.match(text, /推荐摘要（数据版本 \d{4}-\d{2}-\d{2}）/);
  const primary = page.runtime.pickerDefault.value!;
  assert.ok(text.includes("条件：" + page.runtime.pickerScopeText() + " · CursorBench 4.1"));
  assert.ok(text.includes(`主计划：${page.runtime.planTitle(primary.plan)} · ${primary.modelLabel} · ${primary.terms}`));
  assert.match(text, /\n候选：/);
  assert.match(text, /\?task=hard&priority=ability#quick$/);
  assert.doesNotMatch(text, /<|&lt;|undefined|NaN/);
  assert.match(page.byId("serviceFeedback").textContent!, /已复制推荐摘要/);
  page.healthy();
});

test("风险档案可查原价，不进选购、扩展表或标价导出，旧对比保留警示", async () => {
  const page = await openPage();
  const app = page.runtime;
  const archived = app.PLANS.filter(p => p.vendor === "88code");
  assert.deepEqual(archived.map(p => p.id).sort(), ["plan-0056", "plan-0057", "plan-0058", "plan-0059", "plan-0060", "plan-0061"]);
  for (const plan of archived) {
    assert.equal(app.isOnSalePlan(plan) || app.offerable(plan) || app.isFreeCodingEntry(plan) || app.isPersonalMonthly(plan), false);
    assert.ok(badges(page, plan.id).some(label => label.includes("高风险")));
  }
  Object.assign(app.tableState, { search: "", extra: true });
  const rows = app.computeTableRows();
  assert.ok(rows.some(p => p.vendor === "AICodeMirror"));
  assert.doesNotMatch(app.tableRowsCsv(rows), /88code/i);
  assert.doesNotMatch(app.tableRowsMarkdown(rows), /88code/i);
  const old = app.findPlanReference("plan-0058")!;
  assert.equal(app.isRetiredPlan(old), false, "服务风险不能当作正式停售");
  assert.match(app.tableRowsMarkdown([old], true), /历史价 ¥198\/月/);
  assert.match(app.tableRowsCsv([old], true), /高风险/);
  page.healthy();
});

test("风险复核必须保留有效的证据地址和日期", () => {
  const changed = dataSource.replace("https://rate.linux.do/merchant/5", "javascript:void(0)");
  assert.ok(validate(changed).errors.some(message => message.includes("风险档案缺少有效证据")));
  const invalid = dataSource.replace(/reviewedAt: "\d{4}-\d{2}-\d{2}"/, 'reviewedAt: "2026-02-30"');
  assert.ok(validate(invalid).errors.some(message => message.includes("风险档案日期")));
});

test("表默认收起中转站与待核价格，开关可分享、重置与空态显示入口有效", async () => {
  let page = await openPage();
  const app = page.runtime, hidden = app.PLANS.filter(app.isOnSalePlan).filter(app.tableExtraHidden).length;
  assert.ok(hidden > 0);
  assert.equal(app.computeTableRows().some((p: Plan) => app.isRelay(p) || !app.isPriceConfirmed(p)), false);
  assert.match(page.byId("tableCount").textContent!, new RegExp(`另有 ${hidden} 档中转站或待核价格未显示`));
  const toggle = page.byId("tableExtraToggle");
  assert.equal(toggle.getAttribute("aria-pressed"), "false");
  page.fire(toggle, "click");
  await page.settle();
  assert.equal(app.computeTableRows().length, app.PLANS.filter(app.isOnSalePlan).length);
  assert.equal(toggle.getAttribute("aria-pressed"), "true");
  assert.equal(new URLSearchParams(location.search).get("tall"), "1");
  assert.doesNotMatch(page.byId("tableCount").textContent!, /未显示/);
  const url = location.href;
  page.fire(page.byId("tableResetBtn"), "click");
  await page.settle();
  assert.equal(app.tableState.extra, false);
  app.tableState.search = "AICodeMirror";
  await page.settle();
  assert.equal(app.computeTableRows().length, 0);
  page.fire(query("#tableBody [data-table-extra]"), "click");
  await page.settle();
  assert.ok(app.computeTableRows().length > 0);
  page.healthy();
  page = await openPage({ url });
  assert.equal(page.runtime.tableState.extra, true);
  page.healthy();
});

test("构建期 Vue 预渲染生成真实卡片与价格表，只有根容器标记且无重复 ID", async () => {
  const { prerenderIndex, injectContainer } = requireTool("../../scripts/build/prerender.js") as { prerenderIndex(html: string): Promise<string>; injectContainer(html: string, id: string, content: string): string };
  const { Window } = await import("happy-dom");
  const out = await prerenderIndex(html);
  const window = new Window({ settings: { disableJavaScriptEvaluation: true, disableJavaScriptFileLoading: true, disableCSSFileLoading: true } });
  try {
    window.document.write(out);
    const document = window.document;
    assert.deepEqual(Array.from(document.querySelectorAll("[data-prerendered]")).map((node) => node.id), ["app"]);
    assert.ok(document.querySelectorAll("#tableBody tr").length > 0);
    assert.ok(document.querySelectorAll("#quickGrid > .quick-card .qc-plan").length > 0);
    assert.ok(document.querySelectorAll("#freeGrid .free-card").length > 0);
    const ids = Array.from(document.querySelectorAll("[id]")).map((node) => node.id);
    assert.equal(new Set(ids).size, ids.length);
  } finally { await window.happyDOM.close(); }
  assert.doesNotMatch(out, /<script\b(?![^>]*\bsrc=)[^>]*>[^<]+<\/script>/);
  assert.throws(() => injectContainer('<div id="x"><p>old</p></div>', "x", "new"), /应为空/);
  assert.throws(() => injectContainer("<div></div>", "x", "new"), /缺失或重复/);
});

test.each(["/index.html", "/index.html?budget=500&tall=1#table"])("真实 Vue 启动按链接 %s 重绘并清理首屏标记", async (url) => {
  const page = await openPage({ url, prepare() {
    document.documentElement.classList.add("has-query");
    document.getElementById("app")!.setAttribute("data-prerendered", "");
  } });
  assert.equal(document.querySelectorAll("[data-prerendered]").length, 0);
  assert.equal(document.documentElement.classList.contains("has-query"), false);
  assert.equal(page.runtime.pickerState.budget, new URL(url, "http://localhost").searchParams.get("budget") || "200");
  page.healthy();
});

test("发布静态文件白名单含分享图与订阅，跳过隐藏文件", () => {
  const { publicExtras } = requireTool("../../scripts/build/stage-site.js") as { publicExtras(root: string): { file: string; rel: string }[] };
  const temporaryRoot = fs.realpathSync(os.tmpdir());
  const directory = fs.realpathSync(fs.mkdtempSync(path.join(temporaryRoot, "cp-extras-")));
  assert.equal(path.dirname(directory), temporaryRoot);
  assert.ok(path.basename(directory).startsWith("cp-extras-"));
  try {
    fs.writeFileSync(path.join(directory, "index.html"), "<!doctype html>");
    fs.mkdirSync(path.join(directory, "public", "img"), { recursive: true });
    fs.mkdirSync(path.join(directory, "data", "generated", "feeds"), { recursive: true });
    fs.writeFileSync(path.join(directory, "public", "img", "og-card.png"), "png");
    fs.writeFileSync(path.join(directory, "public", "img", ".DS_Store"), "x");
    fs.writeFileSync(path.join(directory, "data", "generated", "feeds", "vendor-test.xml"), "<rss/>");
    fs.writeFileSync(path.join(directory, "data", "generated", "maintenance.json"), "{}");
    /* 分享图来自手写静态资源 public/，订阅来自生成目录；发布路径不含来源目录。 */
    assert.deepEqual(publicExtras(directory).map((extra) => [path.relative(directory, extra.file).split(path.sep).join("/"), extra.rel]), [
      ["public/img/og-card.png", "img/og-card.png"],
      ["data/generated/feeds/vendor-test.xml", "feeds/vendor-test.xml"],
    ]);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
  assert.match(html, /<meta property="og:image" content="https:\/\/[^"]+\/img\/og-card\.png">/);
  assert.ok(fs.existsSync(path.join(root, "public", "img", "og-card.png")));
  assert.match(html, /<link rel="canonical" href="https:\/\/[^"]+\/">/);
});

test("关注同步链接只带套餐 ID，打开后确认合并且地址立即清理参数", async () => {
  let page = await openPage({ storage: { "cp-followed-plans-v1": JSON.stringify({ version: 1, planIds: ["plan-0002"], readChangeIds: [] }) } });
  await page.runtime.copyFollowLink();
  assert.match(page.copied!, /\?follow=plan-0002#updates$/);
  assert.match(JSON.stringify(page.runtime.followFeeds(page.runtime.followedPlans())), /"feeds\/anthropic-[0-9a-f]{8}\.xml"/);
  page.healthy();
  page = await openPage({ url: "/?follow=plan-0003,plan-9999,../x,plan-0003#updates" });
  assert.deepEqual(page.runtime.followImportPlans().plans.map((p: Plan) => p.id), ["plan-0003"]);
  assert.deepEqual(page.runtime.followImportPlans().fresh.map((p: Plan) => p.id), ["plan-0003"]);
  assert.equal(new URLSearchParams(location.search).has("follow"), false);
  page.fire(query('[data-follow-import="merge"]'), "click");
  await page.settle();
  assert.deepEqual(JSON.parse(localStorage.getItem("cp-followed-plans-v1")!).planIds, ["plan-0003"]);
  assert.equal(page.runtime.followView.importIds.length, 0);
  page.healthy();
  page = await openPage({ url: "/?follow=plan-0004#updates" });
  page.fire(query('[data-follow-import="dismiss"]'), "click");
  await page.settle();
  assert.equal(page.runtime.followState.planIds.length, 0);
  page.healthy();
});

test("每个在库厂商有确定变更订阅，条目链接对应档位并用中文字段名", async () => {
  const maintenance = JSON.parse(fs.readFileSync(path.join(root, "data/generated/maintenance.json"), "utf8")) as MaintenanceSnapshot;
  const { vendorFeedSlug } = requireTool("../../scripts/maintenance/build-maintenance.js") as { vendorFeedSlug(vendor: string): string };
  const page = await openPage(), app = page.runtime;
  const vendors = [...new Set([...app.PLANS, ...app.API_PRICES, ...app.PAYG_REFERENCES].map((r) => r.vendor))].sort();
  assert.deepEqual(maintenance.feeds!.map((feed) => feed.vendor), vendors);
  for (const feed of maintenance.feeds!) {
    assert.equal(feed.path, "feeds/" + vendorFeedSlug(feed.vendor) + ".xml");
    const xml = fs.readFileSync(path.join(root, "data/generated", feed.path), "utf8");
    assert.equal((xml.match(/<item>/g) || []).length, feed.changes, feed.vendor);
  }
  const busy = maintenance.feeds!.find((feed) => feed.changes > 0)!;
  assert.match(fs.readFileSync(path.join(root, "data/generated", busy.path), "utf8"), /\?q=[^<]+&amp;tall=1#table/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, "data/generated/changes.xml"), "utf8"), /<description>[^<]*\bprice[MY]：/);
  page.healthy();
});

test("ccusage 多种 JSON 本地解析，Claude 缓存分列与 Codex 缓存子集分别处理", async () => {
  const page = await openPage(), app = page.runtime;
  const parse = (value: unknown) => app.parseUsageExport(JSON.stringify(value));
  const day = (date: string) => ({ date, inputTokens: 1000, outputTokens: 2000, cacheCreationTokens: 1000, cacheReadTokens: 8000, totalTokens: 12000 });
  const claude = parse({ daily: [day("2026-10-01"), day("2026-10-02")], totals: {} });
  assert.equal(claude.total, 24000);
  assert.equal(claude.activeDays, 2);
  assert.ok(Math.abs(claude.inputShare - 20000 / 24000 * 100) < 1e-9);
  assert.ok(Math.abs(claude.cacheRate - 80) < 1e-9);
  const codex = parse({ daily: [{ date: "2026-10-01", inputTokens: 10000, cachedInputTokens: 9000, outputTokens: 1000 }] });
  assert.equal(codex.total, 11000);
  assert.ok(Math.abs(codex.cacheRate - 90) < 1e-9);
  assert.equal(parse([{ month: "2026-09", inputTokens: 5, outputTokens: 5 }]).months, 1);
  assert.equal(parse({ type: "monthly", data: [{ month: "2026-08", inputTokens: 1, outputTokens: 1 }] }).total, 2);
  assert.equal(parse({ projects: { a: [day("2026-10-03")], b: [day("2026-10-03")] } }).activeDays, 1);
  for (const bad of ["not json", "{}", '{"daily":[{"date":"2026-10-01"}]}']) assert.throws(() => app.parseUsageExport(bad), /JSON|token/);
  page.healthy();
});

test("导入用量换算计算器并写入链接，失败不改已有条件", async () => {
  const page = await openPage({ url: "/#calculator" });
  const daily = Array.from({ length: 14 }, (_, i) => ({ date: `2026-09-${String(i + 1).padStart(2, "0")}`, inputTokens: 200000, outputTokens: 100000, cacheReadTokens: 1600000, cacheCreationTokens: 200000 })).filter((_, i) => i % 7 < 5);
  const text = page.byId<HTMLTextAreaElement>("usageImportText");
  text.value = JSON.stringify({ daily });
  page.fire(text, "input");
  page.fire(page.byId("usageImportBtn"), "click");
  await page.settle();
  const state = page.runtime.calcState;
  assert.equal(state.days, "25");
  assert.equal(state.input, "95.2");
  assert.equal(state.cache, "80");
  assert.equal(Number(state.requests) * Number(state.tokens), 2100000);
  assert.match(page.byId("usageImportFeedback").textContent!, /已导入 10 个有用量的日子/);
  assert.equal(new URLSearchParams(location.search).get("cdays"), "25");
  text.value = "[]";
  page.fire(text, "input");
  page.fire(page.byId("usageImportBtn"), "click");
  await page.settle();
  assert.match(page.byId("usageImportFeedback").textContent!, /没有读到 token 用量/);
  assert.equal(state.days, "25");
  page.healthy();
});

const claudeLogLine = (id: number, day: number, model = "claude-opus-5-5-20260901") => JSON.stringify({ type: "assistant", timestamp: `2026-10-0${day}T10:00:00.000Z`, requestId: "req_" + id,
  message: { id: "msg_" + id, model, usage: { input_tokens: 10, output_tokens: 500, cache_creation_input_tokens: 1000, cache_read_input_tokens: 20000 } } });
const codexLog = () => {
  const usage = (input: number, cached: number, output: number) => ({ input_tokens: input, cached_input_tokens: cached, output_tokens: output, reasoning_output_tokens: 100, total_tokens: input + output });
  const event = (time: string, total: object, last: object) => JSON.stringify({ timestamp: time, type: "event_msg", payload: { type: "token_count", info: { total_token_usage: total, last_token_usage: last } } });
  return [
    JSON.stringify({ timestamp: "2026-10-01T10:00:00Z", type: "session_meta", payload: { id: "s1" } }),
    JSON.stringify({ timestamp: "2026-10-01T10:00:01Z", type: "turn_context", payload: { model: "gpt-codex-test" } }),
    JSON.stringify({ timestamp: "2026-10-01T10:01:00Z", type: "event_msg", payload: { type: "token_count", info: null } }),
    event("2026-10-01T10:02:00Z", usage(5000, 4000, 300), usage(5000, 4000, 300)),
    event("2026-10-01T10:02:01Z", usage(5000, 4000, 300), usage(5000, 4000, 300)),
    event("2026-10-01T10:05:00Z", usage(12000, 10000, 700), usage(7000, 6000, 400)),
  ].join("\n");
};

test("Claude Code / Codex 会话日志按消息去重解析，多份文件合并统计并识别主要模型", async () => {
  const page = await openPage(), app = page.runtime;
  const claudeText = [claudeLogLine(1, 1), claudeLogLine(1, 1), claudeLogLine(2, 2),
    JSON.stringify({ type: "user", timestamp: "2026-10-02T09:00:00Z", message: { role: "user", content: "hi" } }), "not json", ""].join("\n");
  const claude = app.parseUsageExport(claudeText);
  assert.equal(claude.total, 2 * 21510, "流式重复写入的同一回复只计一次；缓存读写计入输入");
  assert.equal(claude.activeDays, 2);
  assert.equal(claude.cacheWrite, 2000);
  assert.ok(Math.abs(claude.cacheRate - 40000 / 42020 * 100) < 1e-9);
  assert.equal(claude.model, "claude-opus-5-5-20260901");
  assert.equal(claude.modelShare, 1);
  assert.equal(app.parseUsageExport(claudeLogLine(3, 3)).total, 21510, "只有一行的日志也按会话日志解析");

  const codex = app.parseUsageExport(codexLog());
  assert.equal(codex.total, 12700, "Codex 的缓存输入已含在输入里，累计未变的 token_count 不重复计入");
  assert.ok(Math.abs(codex.cacheRate - 10000 / 12000 * 100) < 1e-9);
  assert.equal(codex.model, "gpt-codex-test");

  const both = app.parseUsageExport([claudeText, codexLog()]);
  assert.equal(both.total, 2 * 21510 + 12700);
  assert.equal(both.activeDays, 2, "不同文件的同一天只算一次");
  assert.equal(both.model, "claude-opus-5-5-20260901");
  assert.equal(app.parseUsageExport([claudeText, claudeText]).total, 2 * 21510, "重复选择同一份日志不重复计入");
  assert.throws(() => app.parseUsageExport(JSON.stringify({ type: "user", message: { role: "user" } })), /没有读到 token 用量/);
  assert.throws(() => app.parseUsageExport("hello world"), /不是有效的 JSON 或 JSONL/);
  page.healthy();
});

test("日志模型只匹配完全一致或带日期后缀的牌价，主要模型占七成以上才换计算器模型", async () => {
  const page = await openPage({ url: "/#calculator" }), app = page.runtime;
  assert.equal(app.apiForUsageModel("claude-opus-5-5")?.model, "Claude Opus 5.5");
  assert.equal(app.apiForUsageModel("claude-opus-5-5-latest")?.model, "Claude Opus 5.5");
  assert.equal(app.apiForUsageModel("claude-opus-5-5-20260901")?.model, "Claude Opus 5.5");
  assert.equal(app.apiForUsageModel("claude-opus-5-7"), null, "不把新版本对到旧版本");
  assert.equal(app.apiForUsageModel("Gemini 3.1 Pro"), null, "正式版不能套用 Preview 单价");
  assert.equal(app.apiForUsageModel("Gemini 3.1 Pro Preview")?.model, "Gemini 3.1 Pro Preview");
  assert.equal(app.apiForUsageModel(""), null);

  const text = page.byId<HTMLTextAreaElement>("usageImportText"), feedback = page.byId("usageImportFeedback");
  const importText = async (value: string) => {
    text.value = value;
    page.fire(text, "input");
    page.fire(page.byId("usageImportBtn"), "click");
    await page.settle();
  };
  await importText([claudeLogLine(1, 1), claudeLogLine(2, 2)].join("\n"));
  assert.equal(app.calcState.model, "Anthropic|Claude Opus 5.5");
  assert.match(feedback.textContent!, /主要模型 claude-opus-5-5-20260901 已对应 Anthropic · Claude Opus 5\.5 的 API 牌价/);
  assert.doesNotMatch(location.href, /msg_|req_|20260901/, "链接只保存折算后的计算条件");

  const before = app.calcState.model;
  await importText([claudeLogLine(1, 1), claudeLogLine(2, 2, "claude-unknown-9")].join("\n"));
  assert.equal(app.calcState.model, before);
  assert.match(feedback.textContent!, /混用了多个模型，保留计算器当前模型/);

  /* 选择多份文件：合并导入，超出文本框回显上限时清空文本框，避免再次点击导入截断内容。 */
  const file = page.byId<HTMLInputElement>("usageImportFile");
  const choose = async (files: { size: number; text: () => Promise<string> }[]) => {
    Object.defineProperty(file, "files", { configurable: true, value: files });
    page.fire(file, "change");
    await page.settle();
  };
  const big = [claudeLogLine(5, 5), "x".repeat(25000)].join("\n");
  text.value = "旧内容";
  page.fire(text, "input");
  await choose([{ size: big.length, text: async () => big }, { size: 10, text: async () => codexLog() }]);
  assert.equal(text.value, "");
  assert.match(feedback.textContent!, /已导入 2 个有用量的日子：共 0\.03M tokens/);
  await choose([{ size: 31 * 1024 * 1024, text: async () => "" }]);
  assert.match(feedback.textContent!, /内容超过 30MB/);
  page.healthy();
});

test("按用量反查可覆盖套餐，提供同模型按量费用与订阅回本点", async () => {
  const page = await openPage({ url: "/?region=all&budget=any#calculator" }), app = page.runtime;
  const rows = app.usageCoverageRows(30);
  assert.ok(rows.length >= 3);
  for (const row of rows) {
    assert.ok(row.c.moLow >= 30 && ["高", "中"].includes(row.conf));
    if (row.apiMonthlyCNY != null) assert.ok(Math.abs(row.breakEvenM! * row.apiMonthlyCNY / 30 - row.quote.monthlyCNY) < 1e-6);
  }
  const prices = rows.map((r) => r.quote.monthlyCNY);
  assert.deepEqual(prices, prices.slice().sort((a, b) => a - b));
  assert.equal(new Set(rows.map((r) => r.p.id)).size, rows.length);
  assert.match(page.byId("costResult").textContent!, /套餐额度对照/);
  assert.equal(app.usageCoverageRows(1e9).length, 0);
  Object.assign(app.calcState, { requests: "100000", tokens: "10000000", days: "31" });
  await page.settle();
  assert.match(page.byId("costResult").textContent!, /没有找到参考月额度能覆盖/);
  page.healthy();
});

test("大陆可用性只按官方登记展示，不从厂商名推测，校验拒绝无效字段", async () => {
  const page = await openPage({ url: "/?region=intl&budget=any&task=hard" }), app = page.runtime;
  assert.ok(badges(page, "plan-0002").includes("不服务中国大陆"));
  assert.ok(badges(page, "plan-0017").includes("不服务中国大陆"));
  assert.equal(badges(page, "plan-0021").includes("不服务中国大陆"), false);
  assert.ok(badges(page, "plan-0098").includes("部分模型限地区"));
  assert.match(app.mainlandAccessText(app.findPlanReference("plan-0010")), /官方支持地区不含中国大陆（\d{4}-\d{2}-\d{2} 核查）/);
  assert.equal(app.mainlandAccessText(app.findPlanReference("plan-0157")), "国内服务");
  assert.equal(app.mainlandAccessText(app.findPlanReference("plan-0021")), "未核实官方支持地区");
  for (const id of ["plan-0243", "plan-0246"]) {
    assert.match(app.mainlandAccessText(app.findPlanReference(id)), /官方支持地区不含中国大陆/);
  }
  const csv = app.tableRowsCsv([app.findPlanReference("plan-0002")!]);
  assert.match(csv, /"中国大陆可用性"/);
  assert.match(csv, /官方支持地区不含中国大陆/);
  assert.match(page.byId("quickGrid").textContent!, /官方支持地区不含中国大陆（\d{4}-\d{2}-\d{2} 核查）/);
  const invalidEntries: [string, string, RegExp][] = [
    ['status: "restricted", checkedAt: "2026-10-10", url: "https://cursor.com/docs/account/regions"', 'status: "blocked", checkedAt: "2026-10-10", url: "https://cursor.com/docs/account/regions"', /status 只能是/],
    ['planIds: ["plan-0016", "plan-0246"]', 'planIds: ["plan-0016", "plan-0098"]', /planIds 须为该厂商/],
    ['url: "https://www.anthropic.com/supported-countries"', 'url: "http://www.anthropic.com/supported-countries"', /HTTPS/],
  ];
  for (const [from, to, pattern] of invalidEntries) {
    const mutated = dataSource.replace(from, to);
    assert.notEqual(mutated, dataSource, from);
    assert.ok(validate(mutated).errors.some((e) => pattern.test(e)), String(pattern));
  }
  page.healthy();
});

test("排行图宽转窄整图重绘，标签移到柱上方且每行增高", async () => {
  const page = await openPage({ url: "/#rank" });
  const element = page.byId("chartRank"), chart = page.charts.get("chartRank")!;
  assert.equal(chart.option.yAxis.axisLabel.inside, undefined);
  const wideHeight = parseFloat(element.style.height);
  element.getBoundingClientRect = () => ({ top: 10, bottom: 600, left: 0, right: 330, width: 330, height: 590, x: 0, y: 10, toJSON() { return {}; } });
  chart.getWidth = () => 1200;
  chart.getHeight = () => 590;
  page.runtime.markChartsForResize(["chartRank"]);
  page.runtime.resizeVisibleCharts();
  assert.equal(chart.option.yAxis.axisLabel.inside, true);
  assert.ok(parseFloat(element.style.height) > wideHeight);
  page.healthy();
});
