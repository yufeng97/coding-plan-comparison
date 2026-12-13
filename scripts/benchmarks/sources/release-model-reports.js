"use strict";
const { elements } = require("../../news/html-scan");
const { plainText } = require("../../news/feed");
const qwenCharts = require("./qwen-coding-charts");

const grokUrl = "https://spacexsi.com/news/grok-4-7";
const qwenUrl = "https://qwen.ai/api/v2/article/?language=en-US&path=qwen4-max&type=qwen_ai";
const miniUrl = "https://www.minimax.io/blog/minimax-m31f";
const m4Url = "https://code.minimax.io/tools/minimax-m4";

function only(items, label) {
  if (items.length !== 1) throw new Error(label + " 缺失或不唯一");
  return items[0];
}
const texts = (html, tag) => [...elements(html, [tag])].map(el => plainText(el.inner));

function grokReports(source) {
  const figure = only([...elements(source.text, ["figure"])].filter(f =>
    texts(f.inner, "figcaption").some(c => c.startsWith("Token prices and benchmark scores for Grok 4.7, Grok 4.6,"))), "Grok 评测图表");
  const [header, ...rows] = figure.inner.split(/<div\b[^>]*class="grid grid-cols-[^"]*"[^>]*>/g).slice(1).map(row => texts(row, "div"));
  if (!header || !texts(figure.inner, "p").includes("* high effort")) throw new Error("Grok 评测表头或档位脚注改变");
  // Related stories have independent dates. Never substitute one for a missing article date.
  const headers = [...elements(source.text, ["header"])];
  const byline = headers.length
    ? only(headers.filter(h => texts(h.inner, "h1").includes("Introducing Grok 4.7")), "Grok 发布日期所在标题").inner
    : source.text;
  const day = only([...elements(byline, ["time"])], "Grok 发布日期").attrs.match(/\bdatetime="(\d{4}-\d{2}-\d{2})"/i)?.[1];
  if (!day) throw new Error("Grok 发布日期格式改变");
  return [["Grok 4.7", "xHigh"], ["Grok 4.6", "High"]].map(([model, effort]) => {
    const column = model + " " + effort;
    const index = header.indexOf(column);
    if (index < 1 || index !== header.lastIndexOf(column)) throw new Error(column + " 型号列缺失或不唯一");
    const metrics = [
      ["Software engineering", "CursorBench 4.0", "编程"], ["Software engineering", "DeepSWE v1.1", "编程"],
      ["Multi-hour terminal work", "Terminal-Bench 4.0", "编程"], ["Electrical engineering", "EEBench", "工程"],
      ["Multi-hour office work", "AA Briefcase v1.1", "工作流程"], ["Legal work", "Harvey Legal Agent Benchmark", "法律"],
      ["Clinical reasoning", "HealthBench Professional", "推理"],
    ].map(([label, name, category]) => {
      const row = only(rows.filter(r => r[0] === label + " " + name && r.length === header.length), name);
      const points = name === "AA Briefcase v1.1";
      const raw = row[index];
      const number = points ? /^(\d{1,3}(?:,\d{3})+|\d+)$/.exec(raw) : /^(\d+(?:\.\d+)?)%(\*)?$/.exec(raw);
      if (!number) throw new Error(model + " 成绩或单位改变：" + name);
      return { category, name, value: Number(number[1].replace(/,/g, "")), unit: points ? "分" : "%", note: "推理档位 " + (number[2] ? "High（原表脚注）" : effort) };
    });
    return { publisher: "xAI", model, publishedAt: day, checkedAt: source.checkedAt, sourceUrl: grokUrl, metrics };
  });
}

function qwenReports(source) {
  const { success, data } = JSON.parse(source.text);
  if (!success || data?.type !== "qwen_ai" || data.path !== "qwen4-max" || data.language !== "en-US" || !data.title.startsWith("Qwen4-Max:"))
    throw new Error("Qwen4-Max 官方文章不匹配");
  const paragraphs = texts(data.content, "p");
  const scores = only(paragraphs.filter(p => p.includes("Work360 benchmark")).flatMap(p =>
    [...p.matchAll(/Qwen4-Max scored (\d+(?:\.\d+)?), up from (\d+(?:\.\d+)?) for Qwen3\.8-Max,/g)]), "Work360 型号与总分");
  const costs = only(paragraphs.filter(p => p.includes("Qwen4-Max outperforms Qwen3.8-Max")).flatMap(p =>
    [...p.matchAll(/In our Work360 evaluation, the average cost per task drops from \$(\d+(?:\.\d+)?) to \$(\d+(?:\.\d+)?)\s*—/g)]), "Work360 每任务成本");
  return ["Qwen4-Max", "Qwen3.8-Max"].map((model, i) => ({
    publisher: "阿里 Qwen", model, sourceUrl: qwenUrl, announcementUrl: "https://qwen.ai/blog?id=qwen4-max",
    checkedAt: source.checkedAt, publishedAt: data.extra.date.slice(0, 10),
    metrics: [
      { category: "工作流程", name: "Work360", unit: "分", value: Number(scores[i + 1]), note: "阿里自建行业任务评测，综合得分" },
      { category: "成本", name: "Work360 每任务成本", unit: "USD", value: Number(costs[2 - i]), note: "Work360 评测任务的平均费用" },
    ],
  }));
}

function miniMaxReports(source) {
  const article = only([...elements(source.text, ["article"])].filter(a =>
    texts(a.inner, "h1").some(t => t.startsWith("MiniMax M3.1 Flash:"))), "MiniMax M3.1 Flash 官方文章");
  const items = texts(article.inner, "li");
  /** @type {Array<[string, string, string, RegExp]>} */
  const patterns = [
    ["BankerToolBench", "工作流程", "分", /Scoring (\d+(?:\.\d+)?) on BankerToolBench,/g],
    ["DeepSWE v1.1", "编程", "%", /It achieves (\d+(?:\.\d+)?)% on DeepSWE v1\.1,/g],
    ["OSWorld V2", "电脑操作", "分", /It scores (\d+(?:\.\d+)?) points on OSWorld V2,/g],
    ["Agents’ Last Exam", "工作流程", "分", /and (\d+(?:\.\d+)?) points on Agents’ Last Exam \(ALE\),/g],
    ["CyberGym", "网络安全", "%", /a strong score of (\d+(?:\.\d+)?)% on CyberGym,/g],
  ];
  const metrics = patterns.map(([name, category, unit, pattern]) => {
    const result = only(items.flatMap(item => [...item.matchAll(pattern)]), name);
    return { name, category, unit, value: Number(result[1]), note: "" };
  });
  return [{ publisher: "MiniMax", model: "MiniMax M3.1 Flash", sourceUrl: miniUrl, publishedAt: only(texts(article.inner, "time"), "MiniMax 发布日期"), checkedAt: source.checkedAt, metrics }];
}

function m4Reports(source) {
  const alt = only([...source.text.matchAll(/<img\b[^>]*\balt="MiniMax M4 results on six agentic benchmarks[^"]*?\. M4 scores ([^"]+?)\. The serving chart /g)], "MiniMax M4 评测图说明")[1];
  const entries = alt.split(/, | and /);
  const labels = [
    ["FrontierCode-AA 2.0", "编程"], ["Code Arena (WebDev)", "编程"], ["Agent Arena", "工作流程"],
    ["Posttrain Bench v1.2", "训练"], ["Finance Agent v2.1", "金融"], ["Design Arena (HTML)", "设计"],
  ];
  if (entries.length !== labels.length) throw Error("MiniMax M4 评测项目变化");
  const metrics = labels.map(([name, category]) => {
    const entry = only(entries.filter(s => s.endsWith(" on " + name)), name);
    const value = entry.slice(0, -(" on " + name).length);
    if (!/^\d+(\.\d+)?$/.test(value)) throw Error("MiniMax M4 分数或单位变化：" + name);
    return { name, category, value: Number(value), unit: "分", note: name.includes("Arena") ? "厂商图表引用值，实时榜单会变化" : "厂商图表原分" };
  });
  return [{ publisher: "MiniMax", model: "MiniMax M4", sourceUrl: m4Url, announcementUrl: "https://www.minimax.io/blog/m4",
    publishedAt: null, checkedAt: source.checkedAt, metrics }];
}

const releases = [
  { id: "xai", publisher: "xAI", url: grokUrl, parse: grokReports },
  { id: "qwen", publisher: "阿里 Qwen", url: qwenUrl, parse: qwenReports, evidence: qwenCharts.editions,
    async collect(source, get) {
      const reports = qwenReports(source);
      const references = await qwenCharts.collectChartEvidence(JSON.parse(source.text).data.content, get);
      return reports.map(report => report.model === "Qwen4-Max" ? {
        ...report, references, metrics: [...report.metrics, ...qwenCharts.metrics.map(m => ({ ...m, category: "编程" }))],
      } : report);
    } },
  { id: "minimax", publisher: "MiniMax", url: miniUrl, parse: miniMaxReports },
  { id: "minimax-m4", publisher: "MiniMax", url: m4Url, parse: m4Reports },
];
module.exports = { releases };
