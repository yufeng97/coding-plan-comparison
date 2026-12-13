"use strict";

// Arena's CC BY 4.0 dataset. The legacy "agent" subset contains signed raw
// effects, not the scores displayed on the current Agent Arena Index.
const dataset = "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset";
const specs = [
  { id: "arena-webdev", config: "webdev", category: "overall", name: "WebDev Arena", version: "Overall", url: "https://arena.ai/leaderboard/code/webdev" },
  { id: "arena-agent-code", config: "agent_capability", category: "code", name: "Agent Arena · Coding Index", version: "Coding Index", url: "https://arena.ai/leaderboard/agent/code" },
  { id: "arena-agent", config: "agent_capability", category: "overall", name: "Agent Arena · Overall", version: "Overall", url: "https://arena.ai/leaderboard/agent" },
];
const pageSize = 100;
function pageUrl(config, offset) {
  return "https://datasets-server.huggingface.co/rows?dataset=lmarena-ai%2Fleaderboard-dataset&config=" +
    config + "&split=latest&offset=" + offset + "&length=" + pageSize;
}
const pages = new Set([pageUrl("webdev", 0), ...Array.from({ length: 10 }, (_, i) => pageUrl("agent_capability", i * pageSize))]);
function registered(url) {
  return pages.has(url) || specs.some(spec => spec.url === url);
}

async function readPages(get, config) {
  const rows = [];
  let total, checkedAt;
  do {
    const url = pageUrl(config, rows.length);
    if (!pages.has(url)) throw Error("Arena 数据规模已变，请复核分页");
    const source = await get(url);
    const page = JSON.parse(source.text);
    total ??= page.num_rows_total;
    if (source.url !== url || !Number.isSafeInteger(total) || total <= 0 || total !== page.num_rows_total ||
        !Array.isArray(page.rows) || page.rows.length !== Math.min(pageSize, total - rows.length))
      throw Error("Arena 分页不完整或地址改变");
    for (const entry of page.rows) {
      if (entry.row_idx !== rows.length || entry.truncated_cells?.length !== 0 || !entry.row)
        throw Error("Arena 行缺失或截断");
      rows.push(entry.row);
    }
    checkedAt = source.checkedAt;
    // The public WebDev export has ambiguous duplicate identities below #100.
    if (config === "webdev") break;
  } while (rows.length < total);
  return { rows, checkedAt };
}

function parseBoard(spec, { rows, checkedAt }) {
  const web = spec.config === "webdev";
  const group = rows.filter(r => r.category === spec.category);
  const date = group[0]?.leaderboard_publish_date;
  if (!date || (web && group.length !== pageSize)) throw Error("Arena 分类或覆盖范围变化：" + spec.id);
  const board = {
    id: spec.id, family: "arena", name: spec.name, version: spec.version, category: "preference",
    metric: web ? "偏好评分" : "Agent 指数", unit: "分",
    description: web ? "用户盲选两份网页作品，按成对偏好估计相对评分。适合比较前端生成效果。"
      : "Arena 在真实智能体会话中汇总任务完成、用户引导和工具使用等信号。分数越高，综合表现越好。",
    configuration: (web ? "WebDev overall，Bradley-Terry 评分" : "Agent Arena Index，" + (spec.category === "code" ? "编程任务" : "全部任务")) +
      "。按原始分数排名，区间与样本量来自 Arena 官方数据集（CC BY 4.0），显示值已四舍五入。",
    scope: (web ? "网页开发前 100 名节选" : (spec.category === "code" ? "编程" : "综合") + " · " + group.length + " 个配置") +
      "。仅限本榜比较，分数不表示通过率。",
    sourceUrl: spec.url, sourceUpdatedAt: date, checkedAt,
  };
  let previous = Infinity;
  const scores = group.map((r, i) => {
    const score = web ? r.rating : r.index_score;
    const lo = web ? r.rating_lower : r.index_score_ci_lower;
    const hi = web ? r.rating_upper : r.index_score_ci_upper;
    const n = web ? r.vote_count : r.session_count;
    if (r.rank !== i + 1 || r.leaderboard_publish_date !== date || typeof r.model_name !== "string" ||
        ![score, lo, hi].every(Number.isFinite) || lo > score || hi < score || score >= previous ||
        !Number.isSafeInteger(n) || n < 1) throw Error("Arena 日期、名次、样本或分数异常：" + spec.id + " #" + (i + 1));
    previous = score;
    // Keep version, date and quantization qualifiers in the exact model name.
    const config = / \((Max|xHigh|High|Medium|Low|Minimal|Thinking|Non-Thinking|Reasoning|Instant)(, Codex Harness)?\)$/.exec(r.model_name);
    return {
      benchmarkId: spec.id, model: config ? r.model_name.slice(0, config.index) : r.model_name,
      reasoning: config?.[1] || null, agent: config?.[2] ? "Codex Harness" : null,
      score, uncertainty: "来源区间 " + lo.toFixed(1) + "–" + hi.toFixed(1) + " 分",
      sampleCount: n, sampleUnit: web ? "票" : "次会话",
      costUSD: null, costNote: null, steps: null, tokens: null, sourceUrl: spec.url, checkedAt,
    };
  });
  return { board, scores };
}

async function collect(get) {
  const [webdev, agent] = await Promise.all(["webdev", "agent_capability"].map(config => readPages(get, config)));
  const results = specs.map(spec => parseBoard(spec, spec.config === "webdev" ? webdev : agent));
  return { benchmarks: results.map(r => r.board), scores: results.flatMap(r => r.scores) };
}
module.exports = { collect, registered, specs, pageUrl, parseBoard, dataset };
