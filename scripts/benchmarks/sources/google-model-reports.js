"use strict";
const { elements } = require("../../news/html-scan");
const { plainText } = require("../../news/feed");

const cardBase = "https://deepmind.google/models/model-cards/gemini-4-";
const blogBase = "https://blog.google/innovation-and-ai/models-and-research/gemini-models/";
const audioPost = blogBase + "gemini-4-live-gemini-4-live-translate/";
const launches = {
  Neon: "introducing-gemini-4-neon/",
  Hydrogen: "introducing-gemini-4-hydrogen/",
  Carbon: "gemini-4-carbon-now-available/",
  Argon: "introducing-gemini-4-argon/",
};

// Expand rowspans before selecting a model column. The Carbon card highlights two models.
function tableRows(html) {
  const pending = new Map();
  const rows = [];
  for (const row of elements(html, ["tr"])) {
    const values = [];
    let col = 0;
    function carry() {
      while (pending.has(col)) {
        const span = pending.get(col);
        values.push(span.value);
        if (--span.left === 0) pending.delete(col);
        col++;
      }
    }
    for (const cell of elements(row.inner, ["th", "td"])) {
      carry();
      if (/\bcolspan\s*=/i.test(cell.attrs)) throw new Error("Google 评测表出现新的跨列结构");
      const value = plainText(cell.inner);
      const count = cell.attrs.match(/\browspan\s*=\s*["']?(\d+)/i);
      if (count && Number(count[1]) > 1) pending.set(col, { value, left: Number(count[1]) - 1 });
      values.push(value);
      col++;
    }
    carry();
    rows.push(values);
  }
  if (pending.size) throw new Error("Google 评测表跨行不完整");
  return rows;
}

function metricValue(raw, name, note) {
  if (/^\d+(?:\.\d+)?%$/.test(raw)) return { value: Number(raw.slice(0, -1)), unit: "%" };
  if (/^AA Index\b/.test(name) && /^\d+(?:\.\d+)?$/.test(raw)) return { value: Number(raw), unit: "分" };
  if (note === "Bank balance ($)" && /^\$\d{1,3}(?:,\d{3})*$/.test(raw)) return { value: Number(raw.slice(1).replace(/,/g, "")), unit: "USD" };
  throw new Error("Google 评测出现未知数值或单位：" + raw);
}

function cardReport(source, variant) {
  const model = "Gemini 4 " + variant;
  const slug = variant.toLowerCase();
  const performance = [...elements(source.text, ["table"])].filter(t => {
    const [first] = elements(t.inner, ["tr"]);
    return first && [...elements(first.inner, ["th", "td"])].map(c => plainText(c.inner)).slice(0, 3).join("|") === "Category|Benchmark|Notes";
  });
  if (performance.length !== 1) throw new Error(model + " 模型卡缺少唯一的性能表");
  const [header, ...rows] = tableRows(performance[0].inner);
  const col = header.indexOf(model);
  if (col < 3 || col !== header.lastIndexOf(model)) throw new Error("Google 性能表缺少唯一的型号列：" + model);
  const metrics = [];
  for (const row of rows) {
    if (row.length !== header.length || !row[0] || !row[1]) throw new Error(model + " 性能表字段错位");
    if (row[col] === "—") continue;
    const [category, name, note] = row;
    metrics.push({ category, name, note, ...metricValue(row[col], name, note) });
  }
  const date = source.text.match(/>Published (\d{1,2} [A-Z][a-z]+ \d{4})<\/span>/);
  if (!date) throw new Error(model + " 模型卡缺少发布日期");
  return {
    publisher: "Google", model, publishedAt: new Date(date[1] + " 00:00:00 GMT").toISOString().slice(0, 10), checkedAt: source.checkedAt,
    sourceUrl: source.url, announcementUrl: blogBase + launches[variant],
    methodologyUrl: "https://deepmind.google/models/evals-methodology/gemini-4-" + slug + "/", metrics,
  };
}

function audioReports(source) {
  const paragraphs = [...elements(source.text, ["p"])].map(p => plainText(p.inner));
  const latency = paragraphs.find(p => p.includes("Gemini 4 Live bridges this gap"))?.match(/cutting initial latency down to (\d+(?:\.\d+)?) seconds/);
  const tau = paragraphs.find(p => p.includes("At high thinking, Gemini 4 Live"))?.match(/At high thinking, Gemini 4 Live[^.]*\. It reaches a (\d+(?:\.\d+)?)% Tau Voice v2 score/);
  const translate = paragraphs.find(p => p.includes("Gemini 4 Live Translate cuts initial translation latency"));
  const date = source.text.match(/"datePublished"\s*:\s*"(\d{4}-\d{2}-\d{2})T/);
  if (!latency || !tau || !date || !translate?.includes("from over three seconds to under two seconds")) throw new Error("Google Live 发布正文的评测或延迟口径已变动");
  const base = { publisher: "Google", publishedAt: date[1], checkedAt: source.checkedAt, sourceUrl: source.url, announcementUrl: audioPost };
  const method = "https://deepmind.google/models/evals-methodology/gemini-4-live";
  return [
    { ...base, model: "Gemini 4 Live", methodologyUrl: method + "/", metrics: [
      { category: "实时语音", name: "Tau Voice v2", note: "high thinking", value: Number(tau[1]), unit: "%" },
      { category: "实时语音", name: "首段音频延迟", note: "首段音频开始输出的等待时间", value: Number(latency[1]), unit: "秒" },
    ] },
    { ...base, model: "Gemini 4 Live Translate", methodologyUrl: method + "-translate/", metrics: [
      { category: "语音翻译", name: "首次翻译延迟", note: "Google 正文给出的上限，上一代超过 3 秒", bound: "<", value: 2, unit: "秒" },
    ] },
  ];
}

async function collect(get) {
  const [cards, audio] = await Promise.all([
    Promise.all(Object.keys(launches).map(async variant => cardReport(await get(cardBase + variant.toLowerCase() + "/"), variant))),
    get(audioPost).then(audioReports),
  ]);
  return { modelReports: [...cards, ...audio] };
}

const sources = new Set([audioPost, ...Object.keys(launches).map(variant => cardBase + variant.toLowerCase() + "/")]);
module.exports = { collect, cardReport, audioReports, audioPost, sources };
