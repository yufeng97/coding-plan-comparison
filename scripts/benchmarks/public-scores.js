#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { fetchOfficialSource, publicURL } = require("../news/network");
const { withFileLock, withFileLockSync } = require("../lib/file-lock");
const googleReports = require("./sources/google-model-reports");
const publisherReports = require("./sources/publisher-model-reports");
const arena = require("./sources/arena");
const osworldHle = require("./sources/osworld-hle");
const root = path.resolve(__dirname, "../..");
const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + canonical(value[key])).join(",") + "}";
  return JSON.stringify(value);
}
const hosts = new Set(["deepswe.datacurve.ai", "cursor.com", "www.cursor.com", "osworld-v1.xlang.ai", "osworld-v2.xlang.ai", "lastexam.ai", "www.lastexam.ai", "labs.scale.com", "www.swebench.com", "swebench.com", "github.com", "api.github.com"]);
function officialURL(value) {
  const url = publicURL(value, true);
  if (url.href === osworldHle.GUIDE_RAW) return url.href;
  if (arena.registered(url.href)) return url.href;
  if (googleReports.sources.has(url.href) || publisherReports.sources.has(url.href) || publisherReports.evidenceSources.has(url.href)) return url.href;
  if (!hosts.has(url.hostname) || url.port) throw new Error("未登记的评测官方来源：" + url.hostname);
  if (url.hostname === "github.com" && url.pathname !== "/centerforaisafety/hle/blob/main/docs/evaluation-with-tools.md") throw new Error("未登记的评测官方仓库路径");
  if (url.hostname === "api.github.com" && url.pathname !== "/repos/centerforaisafety/hle/contents/docs/evaluation-with-tools.md") throw new Error("未登记的评测官方仓库 API 路径");
  return url.href;
}
function text(value, label, max = 3000) {
  if (typeof value !== "string" || !value.trim() || value.length > max || /[\u0000-\u0008]/.test(value)) throw new Error(label + " 无效");
}
function iso(value, label, now = Date.now()) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value || Date.parse(value) > now + 60000) throw new Error(label + " 必须是实际 UTC ISO 核查时间");
}
function date(value, label, now = Date.now()) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value || Date.parse(value) > now + 86400000) throw new Error(label + " 日期无效");
}
function rowId(row) { return "score-" + digest(JSON.stringify([row.benchmarkId, row.model, row.reasoning, row.agent])).slice(0, 24); }
function validateModelReports(reports, artifacts, checkedAt, now) {
  if (!Array.isArray(reports)) throw new Error("模型发布指标格式无效");
  const models = new Set();
  for (const report of reports) {
    text(report.model, "模型名称", 200);
    if (models.has(report.model) || !Array.isArray(report.metrics) || !report.metrics.length) throw new Error("重复型号或缺少模型指标");
    models.add(report.model);
    const source = officialURL(report.sourceUrl);
    const google = googleReports.sources.has(source);
    // Google-only snapshots published before the publisher field remain readable for diff and audit.
    if (!(google && report.publisher === undefined) && (google ? "Google" : publisherReports.sources.get(source)) !== report.publisher)
      throw new Error("模型资料与发布厂商不符");
    if (!google && !publisherReports.sources.has(source)) throw new Error("未登记的厂商模型资料");
    for (const link of [report.announcementUrl, report.methodologyUrl]) if (link !== undefined) publicURL(link, true);
    if (report.publishedAt !== null) date(report.publishedAt, "模型资料发布日期", now);
    iso(report.checkedAt, "模型资料核查时间", now);
    if (report.checkedAt > checkedAt || !artifacts.some(a => a.url === report.sourceUrl && a.checkedAt === report.checkedAt)) throw new Error("模型资料缺少对应原文的核查证据");
    if (report.references !== undefined) {
      if (!Array.isArray(report.references) || !report.references.length) throw new Error("模型图表来源列表无效");
      const urls = new Set();
      for (const ref of report.references) {
        text(ref.label, "图表来源名称", 100);
        if (urls.has(ref.url) || publisherReports.evidenceSources.get(ref.url) !== report.publisher ||
            !artifacts.some(a => a.url === ref.url && a.sha256 === ref.sha256 && a.checkedAt <= checkedAt))
          throw new Error("模型图表来源与采集证据不符：" + ref.url);
        urls.add(ref.url);
      }
    }
    const keys = new Set();
    for (const metric of report.metrics) {
      text(metric.name, "指标"); text(metric.category, "指标类别");
      const key = JSON.stringify([metric.category, metric.name, metric.reasoning ?? null, metric.note]);
      if (keys.has(key) || typeof metric.note !== "string") throw new Error("重复指标或配置说明无效");
      keys.add(key);
      if (metric.reasoning != null) text(metric.reasoning, "推理档位", 100);
      if (metric.approximate !== undefined && metric.approximate !== true) throw new Error("模型指标估读标记无效");
      if (!["%", "分", "Elo", "秒", "USD"].includes(metric.unit) || !Number.isFinite(metric.value) || metric.value < 0 ||
          (metric.unit === "%" && metric.value > 100) || (metric.bound !== undefined && metric.bound !== "<")) throw new Error("模型指标数值、单位或界限无效");
    }
  }
}
/** Public rows have one grain: protocol + exact model + reasoning + agent. */
function validatePublic(data, now = Date.now(), reportsOnly = false) {
  if (!data || data.schemaVersion !== 1 || !Array.isArray(data.benchmarks) || !Array.isArray(data.scores) || !Array.isArray(data.artifacts) || !data.artifacts.length) throw new Error("公开评测快照缺少榜单、成绩或原始来源");
  if (reportsOnly) {
    if (!data.modelReports?.length || data.scores.length || data.benchmarks.length) throw new Error("模型指标快照缺少报告或混入榜单");
  } else if (!data.benchmarks.length || !data.scores.length || data.modelReports !== undefined) {
    throw new Error("评测快照内容与采集类型不一致");
  }
  iso(data.checkedAt, "快照核查时间", now);
  const boards = new Map(), ids = new Set();
  for (const board of data.benchmarks) {
    if (!/^[a-z0-9-]+$/.test(board.id) || boards.has(board.id)) throw new Error("重复或无效的评测协议 ID");
    for (const key of ["family", "name", "version", "category", "metric", "description", "configuration", "scope"]) text(board[key], key);
    const spec = arena.specs.find(s => s.id === board.id);
    if (spec ? board.unit !== "分" || board.family !== "arena" || board.sourceUrl !== spec.url
      : board.unit !== "%" || board.family === "arena") throw new Error("评测协议与分数单位口径不匹配");
    if (spec && !data.artifacts.some(a => a.url === arena.pageUrl(spec.config, 0)))
      throw new Error("Arena 缺少对应数据集下载证据");
    officialURL(board.sourceUrl); iso(board.checkedAt, "榜单核查时间", now);
    if (Date.parse(board.checkedAt) > Date.parse(data.checkedAt)) throw new Error("榜单核查时间晚于快照");
    if (board.sourceUpdatedAt !== null) date(board.sourceUpdatedAt, "官方更新", now);
    boards.set(board.id, board);
  }
  for (const row of data.scores) {
    const board = boards.get(row.benchmarkId);
    if (!board) throw new Error("成绩引用了未知评测协议");
    text(row.model, "精确模型名", 500);
    for (const key of ["reasoning", "agent", "costNote", "uncertainty"]) if (row[key] !== null) text(row[key], key, 2000);
    if (row.id !== rowId(row) || ids.has(row.id)) throw new Error("成绩身份重复或不稳定");
    ids.add(row.id);
    if (!Number.isFinite(row.score) || row.score < 0 || (board.unit === "%" && row.score > 100)) throw new Error("成绩必须为非负有限数，百分比限 0–100，缺失不能补零");
    if (board.family === "arena" && (row.sourceUrl !== board.sourceUrl || !Number.isSafeInteger(row.sampleCount) || row.sampleCount < 1 ||
        row.sampleUnit !== (board.id === "arena-webdev" ? "票" : "次会话"))) throw new Error("Arena 样本或来源无效");
    for (const key of ["costUSD", "tokens", "steps"]) if (row[key] !== null && (!Number.isFinite(row[key]) || row[key] < 0)) throw new Error(key + " 必须是非负实数或 null");
    if (row.costUSD !== null && row.costNote === null) throw new Error("公开费用必须说明口径");
    officialURL(row.sourceUrl); iso(row.checkedAt, "成绩核查时间", now);
    if (row.checkedAt !== board.checkedAt) throw new Error("成绩与协议核查时间不一致");
  }
  for (const board of data.benchmarks) if (!data.scores.some(row => row.benchmarkId === board.id)) throw new Error("不得发布空榜单：" + board.id);
  const artifacts = new Set();
  for (const item of data.artifacts) {
    officialURL(item.url); iso(item.checkedAt, "来源核查时间", now);
    if (!/^[a-f0-9]{64}$/.test(item.sha256) || artifacts.has(item.url)) throw new Error("原始来源哈希缺失或重复");
    if (Date.parse(item.checkedAt) > Date.parse(data.checkedAt)) throw new Error("原始来源核查时间晚于快照");
    artifacts.add(item.url);
  }
  for (const board of data.benchmarks) if (board.family !== "arena" && !data.artifacts.some(item => new URL(item.url).hostname === new URL(board.sourceUrl).hostname)) throw new Error("评测协议缺少对应发布方的下载证据");
  if (data.modelReports !== undefined) validateModelReports(data.modelReports, data.artifacts, data.checkedAt, now);
  return data;
}
function atomicWrite(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${crypto.randomBytes(6).toString("hex")}`;
  try { fs.writeFileSync(tmp, content); fs.renameSync(tmp, file); }
  finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
}
const lockFile = workspace => path.join(workspace, "data/audit/benchmark-sources/.benchmark.lock");
const lockOptions = { busyMessage: "公开评测正在采集或审核，或存在遗留锁" };
// The HLE mirrors publish the same tables. Ignore only the host alias when
// comparing facts; the evidence and published links keep their actual URL.
function comparisonURL(url) {
  return url === "https://www.lastexam.ai/" || url === "https://www.lastexam.ai/blog/hle-diamond"
    ? url.replace("https://www.", "https://") : url;
}
function compareScores(previous, next) {
  const old = new Map(previous.scores.map(row => [row.id, row]));
  const current = new Map(next.scores.map(row => [row.id, row]));
  const facts = ({ checkedAt, ...row }) => canonical({ ...row, sourceUrl: comparisonURL(row.sourceUrl) });
  return {
    added: next.scores.filter(row => !old.has(row.id)).map(row => row.id),
    changed: next.scores.filter(row => old.has(row.id) && facts(old.get(row.id)) !== facts(row)).map(row => ({ id: row.id, before: old.get(row.id), after: row })),
    removed: previous.scores.filter(row => !current.has(row.id)).map(row => row.id),
  };
}
function compareProtocols(previous, next) {
  const old = new Map(previous.benchmarks.map(board => [board.id, board]));
  const current = new Map(next.benchmarks.map(board => [board.id, board]));
  const facts = ({ checkedAt, sourceUpdatedAt, ...board }) => canonical({ ...board, sourceUrl: comparisonURL(board.sourceUrl) });
  return {
    added: next.benchmarks.filter(board => !old.has(board.id)).map(board => board.id),
    changed: next.benchmarks.filter(board => old.has(board.id) && facts(old.get(board.id)) !== facts(board)).map(board => ({ id: board.id, before: old.get(board.id), after: board })),
    removed: previous.benchmarks.filter(board => !current.has(board.id)).map(board => board.id),
  };
}
const snapshotFile = (workspace, reportsOnly) => path.join(workspace, "data/benchmarks", reportsOnly ? "model-reports.json" : "public-results.json");
const auditDir = (workspace, reportsOnly) => path.join(workspace, "data/audit/benchmark-sources", reportsOnly ? "model-reports" : "");
function changedModelReports(previous = [], next = []) {
  const facts = items => new Map(items.map(({ checkedAt, ...report }) => [report.model, canonical(report)]));
  const before = facts(previous), after = facts(next);
  return [...new Set([...before.keys(), ...after.keys()])].filter(model => before.get(model) !== after.get(model));
}
function readPublic(workspace = root, reportsOnly = false) {
  const data = validatePublic(JSON.parse(fs.readFileSync(snapshotFile(workspace, reportsOnly), "utf8")), Date.now(), reportsOnly);
  const { review, ...candidate } = data;
  if (!review) throw new Error("正式公开评测缺少审核记录");
  text(review.by, "审核者", 200); text(review.reason, "审核理由", 2000); iso(review.reviewedAt, "审核时间");
  if (Date.parse(review.reviewedAt) < Date.parse(data.checkedAt) || review.candidateHash !== digest(canonical(candidate))) throw new Error("正式公开评测与审核哈希不匹配，须重新核对与 publish");
  return data;
}
/** Downloads only fixed official sources. No model calls, remote JS execution or deployment. */
/** @param {string} workspace
 * @param {{fetchSource?:Function,adapters?:Array<{id:string,collect:Function}>,reportsOnly?:boolean}} options */
async function collect(workspace = root, options = {}) {
  return withFileLock(lockFile(workspace), async () => {
  const reportsOnly = options.reportsOnly ?? false;
  const audit = auditDir(workspace, reportsOnly);
  const artifacts = new Map(), cache = new Map();
  const getter = options.fetchSource || fetchOfficialSource;
  const get = raw => {
    const url = officialURL(raw);
    if (!cache.has(url)) cache.set(url, (async () => {
      const response = await getter(url, { maxBytes: 8 * 1024 * 1024, timeoutMs: 25000, headers: { "user-agent": "coding-plan-comparison/public-benchmarks", accept: "*/*" } });
      const finalURL = officialURL(response.finalURL || url);
      const bytes = response.bytes || Buffer.from(response.text);
      const hash = digest(bytes), checkedAt = new Date().toISOString();
      atomicWrite(path.join(audit, "raw", hash + ".bin"), bytes);
      artifacts.set(finalURL, { url: finalURL, sha256: hash, checkedAt });
      return { text: response.text, bytes, url: finalURL, hash, checkedAt };
    })());
    return cache.get(url);
  };
  const adapters = options.adapters || (reportsOnly ? [{ id: "google-model-reports", collect: googleReports.collect }, ...publisherReports.adapters] : [
    { id: "deepswe-cursor", collect: require("./sources/deepswe-cursor").collect },
    { id: "osworld-hle", collect: osworldHle.collect },
    { id: "swebench", collect: require("./sources/swebench").collect },
    { id: "arena", collect: arena.collect },
  ]);
  const outcomes = await Promise.allSettled(adapters.map(async adapter => {
    const piece = await adapter.collect(get);
    if (reportsOnly) {
      validateModelReports(piece.modelReports, [...artifacts.values()], new Date().toISOString(), Date.now());
      return { benchmarks: [], scores: [], modelReports: piece.modelReports };
    }
    const candidate = { ...piece, schemaVersion: 1, checkedAt: new Date().toISOString(), scores: piece.scores.map(row => ({ ...row, id: rowId(row) })), artifacts: [...artifacts.values()] };
    validatePublic(candidate);
    return candidate;
  }));
  const healthFile = path.join(audit, "health.json");
  const previous = fs.existsSync(healthFile) ? JSON.parse(fs.readFileSync(healthFile, "utf8")) : { sources: [] };
  const checkedAt = new Date().toISOString();
  const sources = adapters.map((adapter, i) => {
    const result = outcomes[i], last = previous.sources.find(source => source.id === adapter.id);
    const reason = result.status === "rejected" ? result.reason : null;
    const prefix = reason?.sourceURL ? reason.sourceURL + " — " : "";
    return { id: adapter.id, ok: result.status === "fulfilled", checkedAt, consecutiveFailures: result.status === "fulfilled" ? 0 : (last?.consecutiveFailures || 0) + 1, error: result.status === "rejected" ? (prefix + String(reason?.message || reason)).slice(0, 1000) : null };
  });
  atomicWrite(healthFile, JSON.stringify({ schemaVersion: 1, checkedAt, sources }, null, 2) + "\n");
  const failures = sources.filter(source => !source.ok);
  if (failures.length) throw new Error("公开评测采集部分失败；保留已发布数据和上一份完整候选。\n" + failures.map(source => `${source.id}: ${source.error}`).join("\n"));
  const values = outcomes.map(result => result.status === "fulfilled" ? result.value : null);
  const modelReports = values.flatMap(value => value.modelReports || []);
  const data = { schemaVersion: 1, checkedAt, benchmarks: values.flatMap(value => value.benchmarks), scores: values.flatMap(value => value.scores).map(row => ({ ...row, id: rowId(row) })), artifacts: [...artifacts.values()], ...(reportsOnly ? { modelReports } : {}) };
  validatePublic(data, Date.now(), reportsOnly);
  const formal = snapshotFile(workspace, reportsOnly);
  const previousData = fs.existsSync(formal) ? readPublic(workspace, reportsOnly) : { scores: [], benchmarks: [] };
  const changes = reportsOnly ? { changedReports: changedModelReports(previousData.modelReports, modelReports) }
    : { ...compareScores(previousData, data), protocols: compareProtocols(previousData, data) };
  atomicWrite(path.join(audit, "diff.json"), JSON.stringify({ checkedAt, ...changes }, null, 2) + "\n");
  atomicWrite(path.join(audit, "snapshots", digest(canonical(data)) + ".json"), JSON.stringify(data, null, 2) + "\n");
  atomicWrite(path.join(audit, "latest.json"), JSON.stringify(data, null, 2) + "\n");
  return data;
  }, lockOptions);
}
function publish(input, reviewer, reason, workspace = root, reportsOnly = false) {
  return withFileLockSync(lockFile(workspace), () => {
  text(reviewer, "审核者", 200); text(reason, "审核理由", 2000);
  const { review: priorReview, ...inputData } = JSON.parse(fs.readFileSync(path.resolve(input), "utf8"));
  const data = validatePublic(inputData, Date.now(), reportsOnly);
  const candidateHash = digest(canonical(data));
  const audit = auditDir(workspace, reportsOnly);
  const archived = path.join(audit, "snapshots", candidateHash + ".json");
  if (!fs.existsSync(archived) || digest(canonical(JSON.parse(fs.readFileSync(archived, "utf8")))) !== candidateHash) throw new Error("候选与采集归档不匹配，请重新 collect；人工修订需先修正 adapter");
  const file = snapshotFile(workspace, reportsOnly);
  if (fs.existsSync(file)) {
    const previous = validatePublic(JSON.parse(fs.readFileSync(file, "utf8")), Date.now(), reportsOnly);
    if (Date.parse(data.checkedAt) < Date.parse(previous.checkedAt)) throw new Error("历史候选不得覆盖更新的正式核查日期，请重新 collect");
    for (const board of data.benchmarks) {
      const old = previous.benchmarks.find(value => value.id === board.id);
      if (old && Date.parse(board.checkedAt) < Date.parse(old.checkedAt)) throw new Error("评测协议核查日期不得倒退");
    }
  }
  // Publishing requires the actual downloaded evidence, never just a pasted leaderboard URL.
  for (const item of data.artifacts) {
    const file = path.join(audit, "raw", item.sha256 + ".bin");
    if (!fs.existsSync(file) || digest(fs.readFileSync(file)) !== item.sha256) throw new Error("缺少匹配的官方原始证据，请先 collect");
  }
  const output = { ...data, review: { by: reviewer, reason, reviewedAt: new Date().toISOString(), candidateHash } };
  atomicWrite(file, JSON.stringify(output, null, 2) + "\n");
  return output;
  }, lockOptions);
}
/** 把 collect 写出的 diff.json 整理成复核用的 Markdown：每日数据更新工作流写进候选提交说明与 PR。
 * changes 只数成绩与协议的实际增删改；仅核查时间刷新为 0。
 * @param {string} [workspace] @param {number} [limit] 表格最多列出的成绩行 */
function diffSummary(workspace = root, limit = 40, reportsOnly = false) {
  const audit = auditDir(workspace, reportsOnly);
  const diff = JSON.parse(fs.readFileSync(path.join(audit, "diff.json"), "utf8"));
  const latest = JSON.parse(fs.readFileSync(path.join(audit, "latest.json"), "utf8"));
  if (reportsOnly) {
    const changed = diff.changedReports;
    const lines = [`厂商模型指标核查 ${diff.checkedAt}，${changed.length} 款模型有变化。`];
    for (const model of changed) {
      const report = latest.modelReports.find(item => item.model === model);
      lines.push(report ? `- ${model} · ${report.metrics.length} 项指标 · [原文](${report.sourceUrl})` : `- ${model} · 已撤回`);
    }
    return { changes: changed.length, markdown: lines.join("\n") };
  }
  const formalFile = snapshotFile(workspace, reportsOnly);
  const formal = fs.existsSync(formalFile) ? JSON.parse(fs.readFileSync(formalFile, "utf8")) : { benchmarks: [], scores: [] };
  const boards = new Map([...formal.benchmarks, ...latest.benchmarks].map(board => [board.id, board]));
  const latestRows = new Map(latest.scores.map(row => [row.id, row])), formalRows = new Map(formal.scores.map(row => [row.id, row]));
  const protocols = diff.protocols || { added: [], changed: [], removed: [] };
  const changes = diff.added.length + diff.changed.length + diff.removed.length + protocols.added.length + protocols.changed.length + protocols.removed.length;
  const cell = value => value === null || value === undefined || value === "" ? "—" : String(value).replace(/\|/g, "\\|").replace(/\s+/g, " ");
  const fields = (before, after) => Object.keys(after).filter(key => !["id", "checkedAt"].includes(key) && canonical(before[key]) !== canonical(after[key])).join("、");
  const rows = [
    ...diff.added.map(id => ({ kind: "新增", before: null, after: latestRows.get(id), changed: "" })),
    ...diff.changed.map(change => ({ kind: "变化", before: change.before, after: change.after, changed: fields(change.before, change.after) })),
    ...diff.removed.map(id => ({ kind: "撤回", before: formalRows.get(id), after: null, changed: "" })),
  ].filter(entry => entry.before || entry.after);
  const lines = [`采集时间 ${diff.checkedAt}：成绩新增 ${diff.added.length}、变化 ${diff.changed.length}、撤回 ${diff.removed.length}；协议新增 ${protocols.added.length}、变化 ${protocols.changed.length}、撤回 ${protocols.removed.length}。`];
  if (rows.length) {
    lines.push("", "| 变化 | 协议 | 模型 | 推理 / Agent | 之前 | 之后 | 变化字段 |", "|---|---|---|---|---|---|---|");
    for (const { kind, before, after, changed } of rows.slice(0, limit)) {
      const row = after || before;
      lines.push(`| ${kind} | ${cell(boards.get(row.benchmarkId)?.name || row.benchmarkId)} | ${cell(row.model)} | ${cell([row.reasoning, row.agent].filter(Boolean).join(" / "))} | ${cell(before?.score)} | ${cell(after?.score)} | ${cell(changed)} |`);
    }
    if (rows.length > limit) lines.push("", `另有 ${rows.length - limit} 条成绩变化未列出，见采集产物 diff.json。`);
  }
  for (const [label, ids] of [["新增协议", protocols.added], ["变化协议", protocols.changed.map(change => change.id)], ["撤回协议", protocols.removed]]) {
    if (ids.length) lines.push("", label + "：" + ids.map(id => boards.get(id)?.name || id).join("、"));
  }
  return { changes, markdown: lines.join("\n") };
}
async function main(argv) {
  const command = argv.shift();
  const reportsOnly = argv[0] === "--model-reports";
  if (reportsOnly) argv.shift();
  if (command === "collect" && !argv.length) return collect(root, { reportsOnly });
  if (command === "validate" && !argv.length) return readPublic(root, reportsOnly);
  if (command === "summary") {
    if (argv.length && (argv.length !== 2 || argv[0] !== "--output")) throw new Error("summary 参数为 [--output 文件]");
    const summary = diffSummary(root, 40, reportsOnly);
    if (argv[1]) atomicWrite(path.resolve(argv[1]), summary.markdown + "\n");
    else console.log(summary.markdown);
    console.log("changes=" + summary.changes);
    return null;
  }
  if (command === "publish") {
    const options = {};
    for (let i = 0; i < argv.length; i += 2) {
      if (!["--input", "--reviewer", "--reason"].includes(argv[i]) || !argv[i + 1]) throw new Error("publish 参数需要 --input 文件 --reviewer 审核者 --reason 核查理由");
      options[argv[i].slice(2)] = argv[i + 1];
    }
    if (!options.input) throw new Error("需要 --input 官方采集候选");
    return publish(options.input, options.reviewer, options.reason, root, reportsOnly);
  }
  throw new Error("使用 public-scores.js <collect|validate|summary|publish> [--model-reports]；summary 可加 --output 文件，publish 需要 --input 文件 --reviewer 审核者 --reason 理由");
}
if (require.main === module) main(process.argv.slice(2)).then(data => { if (data) console.log(data.modelReports ? "厂商指标：" + data.modelReports.length + " 款模型，" + data.checkedAt : "公开评测：" + data.benchmarks.length + " 个独立榜单，" + data.scores.length + " 条成绩；" + data.checkedAt); }).catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { officialURL, rowId, validatePublic, readPublic, collect, publish, main, digest, compareScores, compareProtocols, diffSummary };
