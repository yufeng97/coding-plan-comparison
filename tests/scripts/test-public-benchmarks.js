"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { validatePublic, rowId, officialURL, collect, publish, digest, compareScores, compareProtocols, readPublic, diffSummary } = require("../../scripts/benchmarks/public-scores");
const { fetchSource, MAX_BYTES } = require("../../scripts/news/network");
const { realTempRoot } = require("../../scripts/lib/temp-dir");
const now = new Date().toISOString(), url = "https://deepswe.datacurve.ai/";
const board = { id: "test-protocol", family: "test-only", name: "Test fixture", version: "1", category: "coding", metric: "pass@1", unit: "%", description: "Test-only fixture", configuration: "same protocol", scope: "fixture", sourceUrl: url, sourceUpdatedAt: null, checkedAt: now };
const row = { id: "", benchmarkId: board.id, model: "test-only", reasoning: "high", agent: "test-agent", score: 67, costUSD: null, costNote: null, uncertainty: null, tokens: null, steps: null, sourceUrl: url, checkedAt: now };
row.id = rowId(row);
const bytes = Buffer.from("test-only evidence"), artifact = { url, sha256: digest(bytes), checkedAt: now };
const snapshot = () => structuredClone({ schemaVersion: 1, checkedAt: now, benchmarks: [board], scores: [row], artifacts: [artifact] });
let passed = 0;
async function test(label, run) { await run(); passed++; console.log("✓ " + label); }
async function main() {
  await test("Arena 按分类读取原始指数、样本与区间，拒绝串榜、错页或改版", async () => {
    const arena = require("../../scripts/benchmarks/sources/arena");
    const spec = arena.specs.find(s => s.id === "arena-agent-code");
    const entry = { model_name: "Kimi K3.1 Pro (Max)", category: "code", rank: 1, session_count: 1524,
      leaderboard_publish_date: "2026-12-10", index_score: 1202.68, index_score_ci_lower: 1192.61, index_score_ci_upper: 1213.1 };
    const parse = (patch = {}) => arena.parseBoard(spec, { checkedAt: now, rows: [{ ...entry, category: "overall" }, { ...entry, ...patch }] });
    const { board, scores } = parse();
    assert.equal(scores.length, 1);
    assert.equal(scores[0].score, 1202.68);
    assert.equal(scores[0].model, "Kimi K3.1 Pro");
    assert.equal(scores[0].reasoning, "Max");
    assert.equal(scores[0].sampleCount, 1524);
    assert.equal(scores[0].uncertainty, "来源区间 1192.6–1213.1 分");
    const source = arena.pageUrl("agent_capability", 0);
    const data = { schemaVersion: 1, checkedAt: now, benchmarks: [board], scores: scores.map(r => ({ ...r, id: rowId(r) })), artifacts: [{ ...artifact, url: source }] };
    assert.equal(validatePublic(data).benchmarks[0].unit, "分");
    assert.throws(() => validatePublic({ ...data, artifacts: [artifact] }), /下载证据/);
    assert.throws(() => officialURL(source.replace("lmarena-ai", "other")), /未登记/);
    for (const patch of [{ index_score: null }, { rank: 2 }, { session_count: 0 }, { index_score_ci_lower: 1340 }, { category: "chat" }])
      assert.throws(() => parse(patch), /Arena/);
    await assert.rejects(arena.collect(async url => ({ url, checkedAt: now, text: '{"rows":[],"num_rows_total":100}' })), /分页/);
  });
  await test("M4 从厂商配图说明取值，拒绝单位变更和同名项目", () => {
    const { parse } = require("../../scripts/benchmarks/sources/release-model-reports").releases.find(r => r.id === "minimax-m4");
    const text = '<img alt="MiniMax M4 results on six agentic benchmarks. M4 scores 33.0 on FrontierCode-AA 2.0, 1725 on Code Arena (WebDev), 1194 on Agent Arena, 38.2 on Posttrain Bench v1.2, 66.7 on Finance Agent v2.1 and 1440 on Design Arena (HTML). The serving chart reports throughput.">';
    assert.deepEqual(parse({ text, checkedAt: now })[0].metrics.map(m => m.value), [33, 1725, 1194, 38.2, 66.7, 1440]);
    assert.throws(() => parse({ text: text.replace("33.0", "33%") }), /单位/);
    assert.throws(() => parse({ text: text.replace("Agent Arena", "Code Arena (WebDev)") }), /不唯一/);
  });
  await test("模型卡按准确表头取值，跨行配置、未知成绩和单位分别处理", () => {
    const { cardReport } = require("../../scripts/benchmarks/sources/google-model-reports");
    const source = { checkedAt: now, url: "https://deepmind.google/models/model-cards/gemini-4-neon/",
      text: '<span>Published 18 November 2026</span><table><tr><th>Category</th><th>Benchmark</th><th>Notes</th><th>Other</th><th>Gemini 4 Neon</th></tr>' +
        '<tr><td rowspan="2">Coding</td><td rowspan="2">SWE-sweep</td><td>Provider harness</td><td>11%</td><td>39.0%</td></tr>' +
        '<tr><td>Mini-SWE harness</td><td>12%</td><td>12.8%</td></tr>' +
        '<tr><td>Indices</td><td>AA Index v5.0.1</td><td></td><td>19</td><td>61</td></tr>' +
        '<tr><td>Other</td><td>Missing</td><td></td><td>100%</td><td>—</td></tr></table>' };
    const report = cardReport(source, "Neon");
    assert.deepEqual(report.metrics.map(m => [m.name, m.note, m.value, m.unit]), [
      ["SWE-sweep", "Provider harness", 39, "%"], ["SWE-sweep", "Mini-SWE harness", 12.8, "%"], ["AA Index v5.0.1", "", 61, "分"],
    ]);
    assert.throws(() => cardReport({ ...source, text: source.text.replace("39.0%", "39x") }, "Neon"), /单位/);
    assert.throws(() => cardReport(source, "Carbon"), /型号列/);
    const evidence = { url: source.url, checkedAt: now, sha256: digest(bytes) };
    const data = { schemaVersion: 1, checkedAt: now, modelReports: [report], scores: [], benchmarks: [], artifacts: [evidence] };
    validatePublic(data, Date.now(), true);
    assert.throws(() => validatePublic(data), /采集类型/);
    assert.throws(() => validatePublic({ ...data, artifacts: [artifact] }, Date.now(), true), /证据/);
    assert.throws(() => validatePublic({ ...data, modelReports: [report, report] }, Date.now(), true), /重复/);
    assert.throws(() => validatePublic({ ...data, modelReports: [{ ...report, publisher: "OpenAI" }] }, Date.now(), true), /发布厂商/);
  });
  await test("厂商对照表按准确型号取列，拒绝混合配置、空值和重复的成绩行", () => {
    const { tableReport } = require("../../scripts/benchmarks/sources/publisher-model-reports");
    const spec = { model: "Fixture", publisher: "Anthropic", column: "Fixture", url: "https://www.anthropic.com/claude-sonnet-5-5", rows: [["Benchmark", "Benchmark", "编程"]] };
    const row = "<tr><td>Benchmark</td><td>90%</td><td>42% Xhigh effort</td></tr>";
    const html = "<p>September 28, 2026</p><table><tr><th></th><th>Comparator</th><th>Fixture</th></tr><tr><td>Benchmark</td><td></td></tr>" + row + "</table>";
    const parse = text => tableReport({ text, checkedAt: now }, spec);
    assert.deepEqual(parse(html).metrics[0], { name: "Benchmark", category: "编程", value: 42, unit: "%", note: "Xhigh effort" });
    for (const value of ["—", "42% 50%", "42 USD"]) assert.throws(() => parse(html.replace("42% Xhigh effort", value)), /指标条件/);
    assert.throws(() => parse(html.replace(row, row + row)), /不唯一/);
    assert.throws(() => parse(html.replace("<th>Fixture", "<th>Other")), /评测表/);
    const launch = date => '<main><section aria-labelledby="launch-title"><h1 id="launch-title">Fixture</h1>' +
      date + '</section>' + html.slice(html.indexOf("<table")) + '<section><p>February 25, 2026</p></section></main>';
    assert.equal(parse(launch('<p><time dateTime="2026-09-28">September 28, 2026</time></p>')).publishedAt, "2026-09-28");
    assert.equal(parse(launch("<p>September 28, 2026</p>")).publishedAt, "2026-09-28");
    assert.throws(() => parse(launch("")), /发布日期|发布资料日期/);
    assert.throws(() => parse(launch('<p><time dateTime="2026-09-29">September 28, 2026</time></p>')), /发布资料日期/);
    assert.throws(() => parse(launch("<p>September 31, 2026</p>")), /发布资料日期/);
  });
  await test("仅切换 HLE 等价域名不产生变更，真实来源、分数和协议变更仍保留", () => {
    const sample = sourceUrl => ({ scores: [{ ...row, sourceUrl }], benchmarks: [{ ...board, sourceUrl }] });
    const before = sample("https://lastexam.ai/blog/hle-diamond");
    const after = sample("https://www.lastexam.ai/blog/hle-diamond");
    assert.equal(compareScores(before, after).changed.length, 0);
    assert.equal(compareProtocols(before, after).changed.length, 0);
    assert.equal(after.scores[0].sourceUrl, "https://www.lastexam.ai/blog/hle-diamond");
    after.scores[0].score++;
    after.benchmarks[0].version = "2";
    assert.equal(compareScores(before, after).changed.length, 1);
    assert.equal(compareProtocols(before, after).changed.length, 1);
    assert.equal(compareScores(before, sample("https://www.lastexam.ai/")).changed.length, 1);
  });
  await test("Grok 按列名提取成绩，区分脚注推理档位、百分比和千分位分数", () => {
    const { parse } = require("../../scripts/benchmarks/sources/release-model-reports").releases.find(r => r.id === "xai");
    const row = cells => '<div class="grid grid-cols-test">' + cells.map(cell => "<div>" + cell + "</div>").join("") + "</div>";
    const measures = ["Software engineering CursorBench 4.0", "Software engineering DeepSWE v1.1", "Multi-hour terminal work Terminal-Bench 4.0", "Electrical engineering EEBench", "Multi-hour office work AA Briefcase v1.1", "Legal work Harvey Legal Agent Benchmark", "Clinical reasoning HealthBench Professional"];
    const html = '<time datetime="2026-09-21">Sep 21, 2026</time><figure>' + row(["", "Other", "Grok 4.6 High", "Grok 4.7 xHigh"]) +
      measures.map((m, i) => row([m, "-", i === 4 ? "955" : "24%", i === 4 ? "1,103" : i === 1 ? "73%*" : "48%"])).join("") +
      "<p>* high effort</p><figcaption>Token prices and benchmark scores for Grok 4.7, Grok 4.6, and other models.</figcaption></figure>";
    const report = parse({ text: html, checkedAt: now })[0];
    const withLinks = html.replace("<time ", "<header><time ").replace("</time>", "</time><h1>Introducing Grok 4.7</h1></header>") +
      '<section><time dateTime="2026-10-22">Oct 22, 2026</time></section>';
    assert.equal(parse({ text: withLinks, checkedAt: now })[0].publishedAt, "2026-09-21");
    assert.throws(() => parse({ text: withLinks.replace("<header>", '<header><time datetime="2026-10-23"></time>'), checkedAt: now }), /发布日期/);
    assert.throws(() => parse({ text: withLinks.replace(/<time .*?<\/time>/, ""), checkedAt: now }), /发布日期/);
    assert.deepEqual(report.metrics.slice(0, 2).map(m => [m.value, m.note]), [[48, "推理档位 xHigh"], [73, "推理档位 High（原表脚注）"]]);
    assert.equal(report.metrics.find(m => m.unit === "分").value, 1103);
    assert.throws(() => parse({ text: html.replace("73%*", "73"), checkedAt: now }), /单位/);
  });
  await test("MiniMax 只读取具名模型的发布正文，保留原文的分与百分比", () => {
    const { parse } = require("../../scripts/benchmarks/sources/release-model-reports").releases.find(r => r.id === "minimax");
    const html = "<article><h1>MiniMax M3.1 Flash: fixture</h1><time>2026-10-19</time><ul><li>Scoring 77 on BankerToolBench,</li><li>It achieves 71% on DeepSWE v1.1,</li><li>It scores 60 points on OSWorld V2, and 25 points on Agents’ Last Exam (ALE),</li><li>a strong score of 80% on CyberGym,</li></ul></article>";
    assert.deepEqual(parse({ text: html, checkedAt: now })[0].metrics.map(m => m.unit), ["分", "%", "分", "分", "%"]);
    assert.throws(() => parse({ text: html.replace("MiniMax M3.1 Flash:", "MiniMax M3:"), checkedAt: now }), /文章/);
    assert.throws(() => parse({ text: html.replace("71%", "71 points"), checkedAt: now }), /DeepSWE/);
  });
  await test("Qwen 比较段落分别读取两代总分和费用，缺失单位时停止更新", () => {
    const { parse } = require("../../scripts/benchmarks/sources/release-model-reports").releases.find(r => r.id === "qwen");
    const article = content => ({ text: JSON.stringify({ success: true, data: { type: "qwen_ai", path: "qwen4-max", title: "Qwen4-Max: Fixture", language: "en-US", extra: { date: "2026-11-16" }, content } }), checkedAt: now });
    const score = "<p>Work360 benchmark. Qwen4-Max scored 58.25, up from 48 for Qwen3.8-Max, in our evaluation.</p>";
    const cost = "<p>Qwen4-Max outperforms Qwen3.8-Max. In our Work360 evaluation, the average cost per task drops from $4 to $0 — a reduction.</p>";
    assert.deepEqual(parse(article(score + cost)).map(r => r.metrics.map(m => [m.value, m.unit])), [[[58.25, "分"], [0, "USD"]], [[48, "分"], [4, "USD"]]]);
    assert.throws(() => parse(article(score + cost.replace("$4", "¥4"))), /成本/);
    assert.throws(() => parse(article(score + score + cost)), /不唯一/);
  });
  await test("Qwen 编程图表核对正文引用与每份原始文件，换图或改字节须重新复核", async () => {
    const { evidence, collectChartEvidence } = require("../../scripts/benchmarks/sources/qwen-coding-charts");
    const images = evidence.filter(e => e.alt).map(e => '<img alt="' + e.alt + '" src=' + e.url + '>');
    const html = images.join("");
    const get = async url => ({ url, hash: evidence.find(e => e.url === url).sha256 });
    const refs = await collectChartEvidence(html, get);
    assert.deepEqual(refs.map(r => r.url), evidence.map(e => e.url));
    for (const source of [images[0], html + images[0], html.replace(evidence[0].url, "https://example.org/new.png")])
      await assert.rejects(collectChartEvidence(source, get), /引用变化/);
    for (const changed of evidence)
      await assert.rejects(collectChartEvidence(html, async url => url === changed.url ? { url, hash: digest("changed") } : get(url)), /已更新/);
    const qwen = require("../../scripts/benchmarks/sources/release-model-reports").releases.find(r => r.id === "qwen");
    const metrics = [{ category: "编程", name: "Terminal-Bench 4.0", value: 32, unit: "分", reasoning: "High", approximate: true, note: "估读" }];
    const report = { model: "Qwen4-Max", publisher: qwen.publisher, sourceUrl: qwen.url, checkedAt: now, publishedAt: null, references: refs, metrics };
    const data = { schemaVersion: 1, checkedAt: now, scores: [], benchmarks: [], modelReports: [report],
      artifacts: [{ url: qwen.url, checkedAt: now, sha256: digest("article") }, ...refs.map(r => ({ url: r.url, sha256: r.sha256, checkedAt: now }))] };
    validatePublic(data, Date.now(), true);
    assert.throws(() => validatePublic({ ...data, artifacts: data.artifacts.slice(0, -1) }, Date.now(), true), /图表来源/);
  });
  await test("OpenAI 内嵌图表保留模型与推理档位，仅在纵轴明确为百分比时换算", () => {
    const { openaiReports } = require("../../scripts/benchmarks/sources/publisher-model-reports");
    function article(format) {
      const values = [{ model: "GPT-6.2 Astra", effortLabel: "High", score: 0 }, { model: "GPT-6.2 Sol", effortLabel: "Low", score: 0.438 }, { model: "Other", effortLabel: "Max", score: 0.99 }];
      const charts = [["frontiercode-2", "FrontierCode 2.0"], ["agents-last-exam", "Agents' Last Exam v1.1"], ["multistep-professional-tasks", "GDPval v2 (Internal)"], ["automationbench", "AutomationBench 1.0.6"]]
        .map(([anchorId, name]) => ({ anchorId, data: { vegaLiteSpec: { title: { text: name }, data: { values }, encoding: { y: { field: "score", axis: { format } } } } } }));
      return { checkedAt: now, text: "self.__next_f.push([1," + JSON.stringify(JSON.stringify(charts)) + "])" };
    }
    const reports = openaiReports(article(".1~%"));
    assert.deepEqual(reports.map(r => [r.model, r.metrics.length, r.metrics[0].value, r.metrics[0].note]), [
      ["GPT-6.2 Astra", 4, 0, "推理档位 High"], ["GPT-6.2 Sol", 4, 43.8, "推理档位 Low"],
    ]);
    assert.throws(() => openaiReports(article(".1f")), /口径/);
  });
  await test("合法零分保留；未知费用与配置保留 null", () => {
    const data = snapshot(); data.scores[0].score = 0;
    assert.equal(validatePublic(data).scores[0].costUSD, null);
    assert.notEqual(rowId(row), rowId({ ...row, reasoning: "max" }));
    assert.equal(rowId(row), rowId({ ...row, score: 80, checkedAt: "changed" }));
  });
  await test("拒绝未知协议、身份重复、跨配置覆盖和假分数", () => {
    for (const score of [null, undefined, NaN, Infinity, -1, 100.1, "50"]) { const data = /** @type {any} */ (snapshot()); data.scores[0].score = score; assert.throws(() => validatePublic(data), /成绩/); }
    for (const patch of [{ benchmarkId: "unknown" }, { model: "" }, { reasoning: "max" }, { costUSD: 1 }, { tokens: -1 }]) { const data = snapshot(); Object.assign(data.scores[0], patch); assert.throws(() => validatePublic(data)); }
    const duplicate = snapshot(); duplicate.scores.push(duplicate.scores[0]); assert.throws(() => validatePublic(duplicate), /重复/);
    const orphan = snapshot(); orphan.benchmarks.push({ ...board, id: "empty" }); assert.throws(() => validatePublic(orphan), /空榜单/);
  });
  await test("拒绝伪核查日期、未来时间、错误日期与非百分比新口径", () => {
    for (const checkedAt of ["2026-02-30T00:00:00.000Z", "2099-01-01T00:00:00.000Z", "2026-10-08"]) { const data = snapshot(); data.checkedAt = checkedAt; assert.throws(() => validatePublic(data), /UTC/); }
    const future = snapshot(); future.benchmarks[0].sourceUpdatedAt = "2099-01-01"; assert.throws(() => validatePublic(future));
    const invalid = snapshot(); invalid.benchmarks[0].sourceUpdatedAt = "2026-02-30"; assert.throws(() => validatePublic(invalid));
    const unit = snapshot(); unit.benchmarks[0].unit = "points"; assert.throws(() => validatePublic(unit), /口径/);
  });
  await test("只读登记的官方 HTTPS 来源与固定官方仓库文档", () => {
    for (const value of ["http://cursor.com/evals", "https://localhost/x", "https://cursor.com.evil.example/x", "https://github.com/attacker/data", "https://u:p@cursor.com/evals"]) assert.throws(() => officialURL(value));
    assert.equal(officialURL("https://github.com/centerforaisafety/hle/blob/main/docs/evaluation-with-tools.md"), "https://github.com/centerforaisafety/hle/blob/main/docs/evaluation-with-tools.md");
    const raw = "https://raw.githubusercontent.com/centerforaisafety/hle/main/docs/evaluation-with-tools.md";
    assert.equal(officialURL(raw), raw);
    for (const other of [raw + "?ref=main", raw.replace("/main/", "/dev/"), raw.replace("/hle/", "/other/"), raw.replace("/docs/", "/tmp/")]) {
      assert.throws(() => officialURL(other));
    }
  });
  await test("日期变化不冒充成绩变化，分数/费用/新增/撤回分开报告", () => {
    const previous = snapshot(), next = snapshot(); next.scores[0].checkedAt = "later";
    assert.deepEqual(compareScores(previous, next), { added: [], changed: [], removed: [] });
    next.scores[0] = /** @type {typeof row} */ (Object.fromEntries(Object.entries(next.scores[0]).reverse()));
    assert.equal(compareScores(previous, next).changed.length, 0, "键顺序不代表成绩改变");
    next.scores[0].costUSD = 1; assert.equal(compareScores(previous, next).changed.length, 1);
    next.scores = []; assert.deepEqual(compareScores(previous, next).removed, [row.id]);
  });
  await test("共享下载保留二进制，默认上限不变，显式提高上限仍受限", async () => {
    const resolver = async () => [{ address: "93.184.216.34" }];
    const binary = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0xff, 0, 0x80]);
    const result = await fetchSource(url, { resolver, fetcher: async () => new Response(binary) });
    assert.deepEqual(result.bytes, binary);
    await assert.rejects(fetchSource(url, { resolver, fetcher: async () => new Response("x".repeat(MAX_BYTES + 1)) }), /2 MiB/);
    assert.equal((await fetchSource(url, { resolver, maxBytes: MAX_BYTES + 1, fetcher: async () => new Response("x".repeat(MAX_BYTES + 1)) })).bytes.length, MAX_BYTES + 1);
    await assert.rejects(fetchSource(url, { maxBytes: 17 * 1024 * 1024 }), /限额/);
  });
  const temporaryRoot = realTempRoot();
  const dir = fs.mkdtempSync(path.join(temporaryRoot, "public-benchmark-test-"));
  const latest = path.join(dir, "data/audit/benchmark-sources/latest.json"), formal = path.join(dir, "data/benchmarks/public-results.json");
  const getter = async raw => ({ text: bytes.toString(), bytes, finalURL: raw });
  const good = { id: "test", collect: async get => { const source = await get(url); return { benchmarks: [{ ...board, checkedAt: source.checkedAt }], scores: [{ ...row, checkedAt: source.checkedAt }] }; } };
  try {
    await test("采集只生成候选与证据；人工登记理由后才发布", async () => {
      const data = await collect(dir, { fetchSource: getter, adapters: [good] });
      assert.equal(fs.existsSync(formal), false); assert.equal(data.scores.length, 1);
      assert.throws(() => publish(latest, "reviewer", "", dir), /理由/);
      publish(latest, "test reviewer", "test-only official evidence fixture", dir);
      assert.equal(readPublic(dir).review.by, "test reviewer");
    });
    const beforeLatest = fs.readFileSync(latest), beforeFormal = fs.readFileSync(formal);
    await test("来源失败、格式变化及非法分数不覆盖候选或正式数据，连续失败持久记录", async () => {
      const bad = { id: "test", collect: async () => { throw new Error("HTTP 503"); } };
      await assert.rejects(collect(dir, { fetchSource: getter, adapters: [bad] }), /保留/);
      assert.equal(fs.existsSync(path.join(dir, "data/audit/benchmark-sources/.benchmark.lock")), false);
      await assert.rejects(collect(dir, { fetchSource: getter, adapters: [{ id: "test", collect: async get => { const value = await good.collect(get); value.scores[0].score = 101; return value; } }] }), /保留/);
      const health = JSON.parse(fs.readFileSync(path.join(dir, "data/audit/benchmark-sources/health.json"), "utf8"));
      assert.equal(health.sources[0].consecutiveFailures, 2); assert.equal(health.sources[0].ok, false);
      assert.deepEqual(fs.readFileSync(latest), beforeLatest); assert.deepEqual(fs.readFileSync(formal), beforeFormal);
      await collect(dir, { fetchSource: getter, adapters: [good] });
      assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "data/audit/benchmark-sources/health.json"), "utf8")).sources[0].consecutiveFailures, 0);
    });
    await test("缺失或被改动的原始证据不得发布", () => {
      const data = JSON.parse(fs.readFileSync(latest, "utf8"));
      const raw = path.join(dir, "data/audit/benchmark-sources/raw", data.artifacts[0].sha256 + ".bin");
      fs.writeFileSync(raw, "tampered"); assert.throws(() => publish(latest, "reviewer", "reason", dir), /证据/);
      assert.deepEqual(fs.readFileSync(formal), beforeFormal); fs.writeFileSync(raw, bytes);
    });
    await test("正式快照必须有覆盖全部数据的审核哈希，防止审核后改数或删审核", () => {
      const original = fs.readFileSync(formal), data = JSON.parse(original.toString());
      delete data.review; fs.writeFileSync(formal, JSON.stringify(data)); assert.throws(() => readPublic(dir), /审核/);
      fs.writeFileSync(formal, original);
      const changed = JSON.parse(original.toString()); changed.scores[0].score = 0;
      fs.writeFileSync(formal, JSON.stringify(changed)); assert.throws(() => readPublic(dir), /哈希/);
      fs.writeFileSync(formal, original);
    });
    await test("人工误改候选不能通过原始文件哈希假冒已采集成绩", () => {
      const original = fs.readFileSync(latest), data = JSON.parse(original.toString()); data.scores[0].score = 0;
      fs.writeFileSync(latest, JSON.stringify(data)); assert.throws(() => publish(latest, "reviewer", "reason", dir), /采集归档/);
      fs.writeFileSync(latest, original); assert.deepEqual(fs.readFileSync(formal), beforeFormal);
    });
    await test("历史完整候选不能覆盖更新的正式核查时间", () => {
      const original = fs.readFileSync(latest);
      publish(latest, "reviewer", "reason", dir);
      const current = JSON.parse(fs.readFileSync(formal, "utf8")), old = JSON.parse(beforeLatest.toString());
      assert.ok(Date.parse(current.checkedAt) > Date.parse(old.checkedAt));
      fs.writeFileSync(latest, beforeLatest); assert.throws(() => publish(latest, "reviewer", "reason", dir), /历史候选/);
      fs.writeFileSync(latest, original);
    });
    await test("采集与人工发布不能并发，避免覆盖当前审核输入", async () => {
      let signal = () => {}, release = () => {};
      const started = new Promise(resolve => { signal = () => resolve(undefined); });
      const gate = new Promise(resolve => { release = () => resolve(undefined); });
      const running = collect(dir, { fetchSource: getter, adapters: [{ id: "test", collect: async get => { signal(); await gate; return good.collect(get); } }] });
      await started;
      assert.throws(() => publish(latest, "reviewer", "reason", dir), /正在采集/);
      release(); await running;
      assert.equal(fs.existsSync(path.join(dir, "data/audit/benchmark-sources/.benchmark.lock")), false);
    });
    await test("公开评测的遗留锁拒绝同时采集与发布，不修改锁、候选或审核数据", async () => {
      const lock = path.join(dir, "data/audit/benchmark-sources/.benchmark.lock");
      const exited = require("node:child_process").spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" });
      assert.equal(exited.status, 0);
      const stale = JSON.stringify({ pid: Number(exited.stdout) }), latestBefore = fs.readFileSync(latest), formalBefore = fs.readFileSync(formal);
      fs.writeFileSync(lock, stale);
      let collected = false;
      try {
        const outcomes = await Promise.allSettled([1, 2].map(() => collect(dir, { adapters: [{ id: "test", collect: async () => { collected = true; throw new Error("should not enter"); } }] })));
        for (const outcome of outcomes) { assert.equal(outcome.status, "rejected"); if (outcome.status === "rejected") assert.match(outcome.reason.message, /人工检查/); }
        assert.throws(() => publish(latest, "reviewer", "reason", dir), /人工检查/);
        assert.equal(collected, false); assert.equal(fs.readFileSync(lock, "utf8"), stale);
        assert.deepEqual(fs.readFileSync(latest), latestBefore); assert.deepEqual(fs.readFileSync(formal), formalBefore);
      } finally { fs.unlinkSync(lock); }
    });
    await test("公开评测执行中锁被替换时报告并保留另一所有者的锁", async () => {
      const lock = path.join(dir, "data/audit/benchmark-sources/.benchmark.lock"), replacement = JSON.stringify({ ownerId: "another-owner", pid: process.pid });
      try {
        await assert.rejects(collect(dir, { fetchSource: getter, adapters: [{ id: "test", collect: async get => { fs.writeFileSync(lock, replacement); return good.collect(get); } }] }), /所有权已变化/);
        assert.equal(fs.readFileSync(lock, "utf8"), replacement);
      } finally { fs.unlinkSync(lock); }
    });
    await test("差异摘要只数成绩与协议的实际增删改，表格转义并标出变化字段", async () => {
      await collect(dir, { fetchSource: getter, adapters: [good] });
      publish(latest, "reviewer", "reason", dir);
      await collect(dir, { fetchSource: getter, adapters: [good] });
      assert.equal(diffSummary(dir).changes, 0, "只刷新核查时间不算变化");
      const other = { ...row, model: "pipe|model", reasoning: null };
      const changed = { id: "test", collect: async get => {
        const value = await good.collect(get);
        value.scores[0].score = 70;
        value.scores.push({ ...other, checkedAt: value.scores[0].checkedAt });
        return value;
      } };
      await collect(dir, { fetchSource: getter, adapters: [changed] });
      const summary = diffSummary(dir);
      assert.equal(summary.changes, 2);
      assert.match(summary.markdown, /成绩新增 1、变化 1、撤回 0；协议新增 0、变化 0、撤回 0/);
      assert.ok(summary.markdown.includes("| 新增 | Test fixture | pipe\\|model | test-agent | — | 67 | — |"), summary.markdown);
      assert.ok(summary.markdown.includes("| 变化 | Test fixture | test-only | high / test-agent | 67 | 70 | score |"), summary.markdown);
      assert.match(diffSummary(dir, 1).markdown, /另有 1 条成绩变化未列出/);
    });
  } finally {
    if (path.dirname(dir) !== temporaryRoot || !path.basename(dir).startsWith("public-benchmark-test-")) throw new Error("未知测试目录");
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log("公开评测离线回归通过：" + passed + " 项");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
