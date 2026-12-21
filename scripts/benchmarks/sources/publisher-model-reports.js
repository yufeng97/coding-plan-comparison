"use strict";
const { elements, firstElement, stripElements } = require("../../news/html-scan");
const { attributes } = require("../../news/blog");
const { plainText } = require("../../news/feed");
const { releases } = require("./release-model-reports");

const openaiUrl = "https://openai.com/index/introducing-gpt-6-2-astra-sol/";
// Row keys and headers are the publisher's own wording. Select only the named model's column.
const claudeSonnet = "https://www.anthropic.com/claude-sonnet-5-5";
const claudeFable = "https://www.anthropic.com/claude-fable-and-mythos-5-2";
const claudeHaiku = "https://www.anthropic.com/claude-haiku-5-5";
const claudeCoding = [
  ["Agentic coding Terminal-Bench 4.0", "Terminal-Bench 4.0", "编程"],
  ["Agentic coding CursorBench 4.0", "CursorBench 4.0", "编程"],
  ["Computer use OSWorld 2.1", "OSWorld 2.1", "电脑操作"],
];
const fableRows = [
  ["Agentic coding FrontierCode 2.0", "FrontierCode 2.0", "编程"],
  ["Agentic coding FrontierSWE v2", "FrontierSWE v2", "编程"],
  ["Business workflows AutomationBench", "AutomationBench", "工作流程"],
  ["Computer use OSWorld 2.1 (offline set, partial)", "OSWorld 2.1", "电脑操作", "离线子集，部分得分"],
];
const tables = [
  { publisher: "阿里 Qwen", model: "Qwen3.8-Flash-Next", column: "Qwen3.8-Flash-Next", url: "https://huggingface.co/Qwen/Qwen3.8-Flash-Next", tableKey: "Agentic coding DeepSWE 1.1", rows: [
    ["Agentic coding DeepSWE 1.1", "DeepSWE v1.1", "编程", "两种 harness 取高分，本模型为 mini-SWE-agent，256K，temperature 1，top_p 0.95", "分"],
    ["Agentic coding SWE-bench Pro", "SWE-bench Pro", "编程", "厂商修订题集，Claude Code，256K，temperature 1，top_p 0.95", "分"],
    ["Multilingual software engineering SWE-bench Multilingual", "SWE-bench Multilingual", "编程", "mini-SWE-agent，256K，temperature 1，top_p 0.95", "分"],
    ["Scientific reasoning GPQA Diamond", "GPQA Diamond", "推理", "", "分"],
    ["Competitive coding LiveCodeBench v6", "LiveCodeBench v6", "编程", "", "分"],
  ] },
  { publisher: "Anthropic", model: "Claude Fable 5.2", column: "Fable 5.2", url: claudeFable, rows: fableRows },
  { publisher: "Anthropic", model: "Claude Opus 5.5", column: "Opus 5.5", url: claudeFable, rows: fableRows },
  { publisher: "Anthropic", model: "Claude Sonnet 5.5", column: "Sonnet 5.5", url: claudeSonnet, rows: claudeCoding },
  { publisher: "Anthropic", model: "Claude Haiku 5.5", column: "Haiku 5.5", url: claudeHaiku, rows: [
    claudeCoding[0], claudeCoding[2], ["Agentic coding FrontierCode 1.1 (Main)", "FrontierCode 1.1 (Main)", "编程"],
    ["Visual reasoning Chartography", "Chartography", "视觉推理"],
  ] },
  { publisher: "DeepSeek", model: "DeepSeek-V4.1-Flash-1017", column: "DS-V4.1-Flash-1017", url: "https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1017", rows: [
    ["Terminal-Bench 4.0", "Terminal-Bench 4.0", "编程", "Claude Code harness"],
    ["DeepSWE v1.1", "DeepSWE v1.1", "编程", "Mini-SWE-V2 harness"],
    ["Automation-Bench v1.0.6", "Automation-Bench v1.0.6", "工作流程"],
  ] },
  { publisher: "智谱 Z.ai", model: "GLM-5.3", column: "GLM-5.3", url: "https://huggingface.co/zai-org/GLM-5.3", rows: [
    ["Terminal Bench 2.1", "Terminal-Bench 2.1", "编程", "Claude Code 2.1.207，限时 6 小时"],
    ["Terminal Bench 3.0", "Terminal-Bench 3.0", "编程", "Claude Code 2.1.207，max，400K 上下文，avg@3"],
    ["DeepSWE (v1.1)", "DeepSWE v1.1", "编程", "mini-swe-agent，400K 上下文，限时 6 小时"],
  ] },
  { publisher: "月之暗面 Moonshot AI", model: "Kimi K3.1 Pro", column: "Kimi K3.1 Pro (max)", url: "https://huggingface.co/moonshotai/Kimi-K3.1-Pro", rows: [
    ["Terminal-Bench 4.0", "Terminal-Bench 4.0", "编程", "max，Claude Code harness"],
    ["SWE Marathon v1.1", "SWE Marathon v1.1", "编程", "max，Claude Code harness"],
    ["DeepSWE v1.1", "DeepSWE v1.1", "编程", "max，Claude Code harness，与公开榜的 mini-swe-agent 配置不同"],
    ["Kimi Code Bench 3.0 Long-horizon (Internal)", "Kimi Code Bench 3.0", "编程", "max，厂商自建长程任务"],
    ["HLE-Full w/ tools", "HLE-Full", "推理", "max，启用工具"],
    ["GDPval-AA v2.1 (Elo-score)", "GDPval-AA v2.1", "工作流程", "max，模型卡引用 Artificial Analysis", "Elo"],
  ] },
  { publisher: "月之暗面 Moonshot AI", model: "Kimi K3", column: "Kimi K3 (max)", url: "https://huggingface.co/moonshotai/Kimi-K3", rows: [
    ["Terminal-Bench 2.1", "Terminal-Bench 2.1", "编程", "max，Kimi Code harness"],
    ["Kimi Code Bench 2.0", "Kimi Code Bench 2.0", "编程", "厂商自建评测，max，Kimi Code harness"],
    ["GPQA Diamond", "GPQA Diamond", "推理", "max"],
    ["GDPval-AA v2 (Elo)", "GDPval-AA v2", "工作流程", "Elo，模型卡引用 Artificial Analysis", "分"],
  ] },
];

function anthropicPublicationDate(html, model) {
  const visible = stripElements(html, ["script", "style", "template", "nav", "footer", "aside"]);
  const main = firstElement(visible, ["main"])?.inner || visible;
  const heroes = [...elements(main, ["section"])].filter(section => {
    const label = attributes(section.attrs)["aria-labelledby"];
    return label && [...elements(section.inner, ["h1"])].some(heading => attributes(heading.attrs).id === label);
  });
  // The dated launch hero is the article itself; related article cards may have their own dates.
  const scope = heroes[0]?.inner || main;
  const dates = [...elements(scope, ["p"])]
    .map(paragraph => ({ paragraph, match: /^([A-Z][a-z]+) (\d{1,2}), (20\d\d)$/.exec(plainText(paragraph.inner)) }))
    .filter(item => item.match);
  const fail = () => new Error(model + " 发布资料日期不明确");
  if (heroes.length > 1 || dates.length !== 1) throw fail();
  const { paragraph, match } = dates[0];
  const date = new Date(match[0] + " 00:00:00 GMT");
  if (!Number.isFinite(date.getTime()) || date.getUTCDate() !== Number(match[2])) throw fail();
  const publishedAt = date.toISOString().slice(0, 10);
  const times = [...elements(paragraph.inner, ["time"])];
  if (times.some(time => attributes(time.attrs).datetime && attributes(time.attrs).datetime !== publishedAt)) throw fail();
  return publishedAt;
}

function tableReport(source, spec) {
  const candidates = [...elements(source.text, ["table"])].map(table =>
    [...elements(table.inner, ["tr"])].map(row => [...elements(row.inner, ["th", "td"])].map(c => plainText(c.inner)))
  ).filter(([header, ...rows]) => header?.includes(spec.column) && (!spec.tableKey || rows.some(row => row[0] === spec.tableKey)));
  if (candidates.length !== 1) throw new Error(spec.model + " 缺少唯一的评测表");
  const [header, ...rows] = candidates[0];
  const col = header.indexOf(spec.column);
  if (col < 1 || col !== header.lastIndexOf(spec.column)) throw new Error(spec.model + " 型号列不明确");
  const anthropic = spec.publisher === "Anthropic";
  const metrics = spec.rows.map(([key, name, category, note, unit = "%"]) => {
    // Anthropic repeats titles in narrow-screen header rows, which have fewer cells.
    const hits = rows.filter(row => row.length === header.length && row[0] === key);
    if (hits.length !== 1) throw new Error(spec.model + " 指标行缺失或不唯一：" + key);
    const raw = hits[0][col];
    const match = anthropic ? /^(\d+(?:\.\d+)?)%(?: (Xhigh effort|partial|Offline subset|no tools))?$/i.exec(raw) : /^(\d+(?:\.\d+)?)$/.exec(raw);
    if (!match) throw new Error(spec.model + " 数值、单位或指标条件发生变化：" + key + " " + raw);
    const conditions = [note, match[2]];
    if (spec.url === claudeFable && !match[2]) conditions.push("最高可用推理档位");
    return { name, category, note: conditions.filter(Boolean).join(" · "), value: Number(match[1]), unit };
  });
  const publishedAt = anthropic ? anthropicPublicationDate(source.text, spec.model) : null;
  return { publisher: spec.publisher, model: spec.model, sourceUrl: spec.url, publishedAt, checkedAt: source.checkedAt, metrics };
}

// Decode only the chart JSON embedded in the article. Never execute downloaded JS.
function chartSpec(payload, anchor) {
  const marker = '"anchorId":' + JSON.stringify(anchor) + ',"data":';
  const start = payload.indexOf(marker);
  if (start < 0 || start !== payload.lastIndexOf(marker)) throw new Error("OpenAI 图表标识缺失或重复：" + anchor);
  const begin = start + marker.length;
  if (payload[begin] !== "{") throw new Error("OpenAI 图表数据格式改变：" + anchor);
  let depth = 0, quoted = false;
  for (let i = begin; i < payload.length; i++) {
    const c = payload[i];
    if (quoted && c === "\\") { i++; continue; }
    if (c === '"') quoted = !quoted;
    if (quoted) continue;
    if (c === "{") depth++;
    if (c === "}" && --depth === 0) return JSON.parse(payload.slice(begin, i + 1)).vegaLiteSpec;
  }
  throw new Error("OpenAI 图表数据不完整：" + anchor);
}

function openaiReports(source) {
  const payload = [...source.text.matchAll(/self\.__next_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)/g)].map(m => JSON.parse(m[1])).join("");
  const articles = ["GPT-6.2 Astra", "GPT-6.2 Sol"].map(model => ({
    publisher: "OpenAI", model, sourceUrl: openaiUrl, publishedAt: "2026-11-17", checkedAt: source.checkedAt, metrics: [],
  }));
  for (const [anchor, name, category] of [
    ["frontiercode-2", "FrontierCode 2.0", "编程"],
    ["agents-last-exam", "Agents' Last Exam v1.1", "工作流程"],
    ["multistep-professional-tasks", "GDPval v2 (Internal)", "工作流程"],
    ["automationbench", "AutomationBench 1.0.6", "工作流程"],
  ]) {
    const chart = chartSpec(payload, anchor);
    if (chart?.title?.text !== name || chart.encoding?.y?.field !== "score" || !chart.encoding.y.axis?.format?.endsWith("%") || !Array.isArray(chart.data?.values)) throw new Error("OpenAI 指标口径发生变化：" + anchor);
    for (const report of articles) {
      const rows = chart.data.values.filter(row => row.model === report.model);
      if (!rows.length) throw new Error(report.model + " 缺少指标：" + name);
      for (const row of rows) {
        if (!Number.isFinite(row.score) || row.score < 0 || row.score > 1 || !row.effortLabel) throw new Error("OpenAI 分数或推理档位无效：" + name);
        report.metrics.push({ category, name, note: "推理档位 " + row.effortLabel, unit: "%", value: Number((100 * row.score).toFixed(1)) });
      }
    }
  }
  return articles;
}

const adapters = [{ id: "openai-model-reports", collect: async get => ({ modelReports: openaiReports(await get(openaiUrl)) }) }];
for (const [id, publisher] of [["anthropic", "Anthropic"], ["deepseek", "DeepSeek"], ["zai", "智谱 Z.ai"], ["moonshot", "月之暗面 Moonshot AI"]]) {
  const specs = tables.filter(spec => spec.publisher === publisher);
  adapters.push({ id: id + "-model-reports",
    collect: async get => ({ modelReports: await Promise.all(specs.map(async spec => tableReport(await get(spec.url), spec))) }) });
}
const sources = new Map([[openaiUrl, "OpenAI"]]);
const evidenceSources = new Map();
for (const spec of tables) sources.set(spec.url, spec.publisher);
for (const release of releases) {
  sources.set(release.url, release.publisher);
  for (const ref of release.evidence || []) evidenceSources.set(ref.url, release.publisher);
  const specs = tables.filter(spec => spec.publisher === release.publisher);
  adapters.push({ id: release.id + "-model-reports", collect: async get => {
    const source = await get(release.url);
    const reports = release.collect ? await release.collect(source, get) : release.parse(source);
    return { modelReports: [...reports, ...await Promise.all(specs.map(async spec => tableReport(await get(spec.url), spec)))] };
  } });
}
module.exports = { adapters, sources, evidenceSources, tableReport, openaiReports };
