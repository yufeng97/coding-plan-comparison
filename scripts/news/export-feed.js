#!/usr/bin/env node
"use strict";
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { normalizeURL } = require("./urls");
const { stableId, contentHash, validateInbox } = require("./inbox");
const { loadRepoData } = require("../lib/load-data");

const MAX_PENDING = 120;
const MAX_DEFERRED = 40;

/** 自动编辑只消费北京时间当天完成的可用报告，保留手动导出历史材料的能力。 */
function requireToday(report, now = new Date()) {
  const checked = Date.parse(report.checkedAt || report.reportCheckedAt);
  const day = time => new Date(time + 8 * 3600000).toISOString().slice(0, 10);
  if (!["ok", "partial"].includes(report.status || report.reportStatus) ||
      !Number.isFinite(checked) || checked > now.getTime() || day(checked) !== day(now.getTime())) {
    throw new Error("尚无北京时间今天的可用采集报告");
  }
}

/** 报告只含本轮可见条目。保留窗口内新发现和新修订的旧文，以持久队列的稳定来源快照计算复审。 */
function withInboxCandidates(report, inbox) {
  const rows = new Map(report.candidates.map(item => [item.url, item]));
  const start = report.window.start, end = report.checkedAt;
  const inWindow = date => date >= start && date <= end;
  for (const item of inbox.items) {
    if (rows.has(item.url) || inWindow(item.firstSeen) || item.revisions.some(revision => inWindow(revision.changedAt))) {
      rows.set(item.url, item);
    }
  }
  return { ...report, candidates: [...rows.values()] };
}

/** @param {string} raw @returns {string} */
function safeNormalize(raw) {
  try { return normalizeURL(raw); } catch { return String(raw || ""); }
}

/** @param {string} workspace @returns {Set<string>} */
function readPublishedDynamicsUrls(workspace) {
  const loaded = loadRepoData(workspace, ["DYNAMICS"], { optional: ["DYNAMICS"] });
  const dynamics = /** @type {Array<{url?:string,checked?:boolean}>} */ (loaded.DYNAMICS || []);
  const urls = new Set();
  for (const row of dynamics) {
    if (row && row.checked !== true && typeof row.url === "string" && row.url.trim()) {
      urls.add(safeNormalize(row.url));
    }
  }
  return urls;
}

/** @param {any} candidate */
function compactCandidate(candidate, reviewHint = "new") {
  const url = safeNormalize(candidate.url);
  const id = candidate.id || stableId(url);
  const hash = candidate.contentHash || contentHash(candidate);
  const sources = Array.isArray(candidate.sources)
    ? candidate.sources.map((s) => ({ id: s.id, name: s.name, authority: s.authority }))
    : [];
  const authority = sources.some((s) => s.authority === "official") ? "official" : "discovery";
  return {
    id,
    url,
    title: String(candidate.title || "").slice(0, 500),
    summary: String(candidate.summary || "").slice(0, 360),
    kind: String(candidate.kind || ""),
    authority,
    publishedAt: candidate.publishedAt || null,
    ...(candidate.observedAt ? { observedAt: candidate.observedAt } : {}),
    dateStatus: String(candidate.dateStatus || "missing"),
    dateMeaning: candidate.dateMeaning || null,
    contentHash: hash,
    sources,
    vendorMatches: Array.isArray(candidate.vendorMatches) ? candidate.vendorMatches : [],
    needsVendorReview: Boolean(candidate.needsVendorReview),
    reviewHint,
  };
}

/** @param {any} a @param {any} b */
function sortCandidates(a, b) {
  const authDiff = Number(a.authority !== "official") - Number(b.authority !== "official");
  if (authDiff) return authDiff;
  const dateA = a.publishedAt || "";
  const dateB = b.publishedAt || "";
  if (dateA !== dateB) return dateB.localeCompare(dateA);
  return a.url.localeCompare(b.url);
}

/**
 * 构建供 Cursor Automation 消费的轻量增量候选集。
 * 过滤掉 decisions.json 中已决且内容未变的条目，以及 curated.json / DYNAMICS 已发布的 URL。
 * @param {any} report latest.json 内容或已导出的 pending-candidates.json
 * @param {any} decisions data/news/decisions.json
 * @param {any} curated data/news/curated.json
 * @param {Iterable<string>} dynamicsUrls 正式 DYNAMICS 中已发布 URL
 * @param {{now?:Date,maxPending?:number,maxDeferred?:number}} [options]
 */
function buildPendingFeed(report, decisions, curated, dynamicsUrls, options = {}) {
  const now = options.now || new Date();
  const maxPending = options.maxPending ?? MAX_PENDING;
  const maxDeferred = options.maxDeferred ?? MAX_DEFERRED;

  const decisionById = new Map();
  for (const row of Array.isArray(decisions?.items) ? decisions.items : []) {
    if (row && typeof row.id === "string") decisionById.set(row.id, row);
  }

  const publishedUrls = new Set();
  for (const url of dynamicsUrls || []) publishedUrls.add(safeNormalize(url));
  for (const row of Array.isArray(curated?.items) ? curated.items : []) {
    if (row && typeof row.url === "string") publishedUrls.add(safeNormalize(row.url));
  }

  const rawList = Array.isArray(report?.candidates)
    ? report.candidates
    : [...(Array.isArray(report?.pending) ? report.pending : []), ...(Array.isArray(report?.deferred) ? report.deferred : [])];

  /** @type {any[]} */
  const pending = [];
  /** @type {any[]} */
  const deferred = [];
  let alreadyDecided = 0;
  let alreadyPublished = 0;
  const seen = new Set();

  for (const entry of rawList) {
    if (!entry || typeof entry.url !== "string") continue;
    const url = safeNormalize(entry.url);
    const id = entry.id || stableId(url);
    if (seen.has(id)) continue;
    seen.add(id);

    const hash = entry.contentHash || contentHash(entry);
    const decision = decisionById.get(id);
    const contentChanged = Boolean(decision && decision.contentHash !== hash);
    const sourceRevised = entry.kind === "page-change" || entry.revisions?.length > 0 || entry.reviewHint === "source-revised";
    // 同一份公告可以修订，长期维护的定价页也会多次产生变化。
    if (publishedUrls.has(url) && !contentChanged && !(sourceRevised && !decision)) {
      alreadyPublished++;
      continue;
    }

    if (decision) {
      if (decision.status === "deferred") {
        deferred.push({
          ...compactCandidate(entry, contentChanged ? "deferred-content-changed" : "deferred"),
          previousDecision: { status: decision.status, reviewedAt: decision.reviewedAt, reason: decision.reason },
        });
        continue;
      }
      if (!contentChanged) {
        alreadyDecided++;
        continue;
      }
      pending.push({
        ...compactCandidate(entry, "content-changed"),
        previousDecision: { status: decision.status, reviewedAt: decision.reviewedAt, reason: decision.reason, curatedId: decision.curatedId },
      });
      continue;
    }

    pending.push(compactCandidate(entry, sourceRevised ? "source-revised" : "new"));
  }

  pending.sort(sortCandidates);
  deferred.sort((a, b) => Number(b.reviewHint === "deferred-content-changed") - Number(a.reviewHint === "deferred-content-changed") || sortCandidates(a, b));

  const failedSources = Array.isArray(report?.sources)
    ? report.sources
      .filter((s) => s && ["error", "partial"].includes(s.status))
      .map((s) => ({ id: s.id, name: s.name, url: s.url, error: s.error || "unknown", consecutiveFailures: s.consecutiveFailures || 1 }))
    : (Array.isArray(report?.failedSources) ? report.failedSources : []);

  return {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    reportCheckedAt: report?.checkedAt || report?.reportCheckedAt || null,
    reportStatus: report?.status || report?.reportStatus || "unknown",
    window: report?.window || null,
    stats: {
      totalCandidates: rawList.length,
      alreadyDecided,
      alreadyPublished,
      pendingCount: pending.length,
      deferredCount: deferred.length,
      truncatedPending: Math.max(0, pending.length - maxPending),
      truncatedDeferred: Math.max(0, deferred.length - maxDeferred),
      sourcesSucceeded: report?.stats?.sourcesSucceeded ?? null,
      sourcesFailed: report?.stats?.sourcesFailed ?? failedSources.length,
    },
    failedSources,
    pending: pending.slice(0, maxPending),
    deferred: deferred.slice(0, maxDeferred),
  };
}

/** @param {string[]} argv */
function parseArgs(argv) {
  let input = "data/audit/news/latest.json";
  let output = "";
  let inbox = "";
  let fromGit = false;
  let all = false;
  let today = false;
  let gitRef = "origin/automation/news-feed";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--input" && argv[i + 1]) input = argv[++i];
    else if (arg === "--inbox" && argv[i + 1]) inbox = argv[++i];
    else if (arg === "--output" && argv[i + 1]) output = argv[++i];
    else if (arg === "--from-git") fromGit = true;
    else if (arg === "--all") all = true;
    else if (arg === "--require-today") today = true;
    else if (arg === "--git-ref" && argv[i + 1]) gitRef = argv[++i];
    else throw new Error("未知参数：" + arg);
  }
  if (fromGit && inbox) throw new Error("--inbox 仅用于本地采集报告");
  return { input, output, inbox, fromGit, gitRef, all, today };
}

function main() {
  const root = path.resolve(__dirname, "../..");
  const args = parseArgs(process.argv.slice(2));
  let report;
  if (args.fromGit) {
    const raw = execFileSync("git", ["show", `${args.gitRef}:pending-candidates.json`], { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
    report = JSON.parse(raw);
  } else {
    report = JSON.parse(fs.readFileSync(path.resolve(root, args.input), "utf8"));
    if (args.inbox) {
      const inbox = validateInbox(JSON.parse(fs.readFileSync(path.resolve(root, args.inbox), "utf8")));
      if (inbox.updatedAt !== (report.lastReviewAt || report.checkedAt) || (inbox.reportFile && inbox.reportFile !== path.basename(args.input))) {
        throw new Error("持久队列与报告不属于同一次采集");
      }
      report = withInboxCandidates(report, inbox);
    }
  }
  if (args.today) requireToday(report);
  const decisions = JSON.parse(fs.readFileSync(path.join(root, "data/news/decisions.json"), "utf8"));
  const curated = JSON.parse(fs.readFileSync(path.join(root, "data/news/curated.json"), "utf8"));
  const dynamicsUrls = readPublishedDynamicsUrls(root);
  const feed = buildPendingFeed(report, decisions, curated, dynamicsUrls, args.all ? { maxPending: Infinity, maxDeferred: Infinity } : {});
  const serialized = JSON.stringify(feed, null, 2) + "\n";

  if (args.output) {
    const target = path.resolve(root, args.output);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, serialized);
    console.log(`导出增量候选队列：待审 ${feed.stats.pendingCount} 条、暂缓 ${feed.stats.deferredCount} 条（已跳过已决 ${feed.stats.alreadyDecided}、已发布 ${feed.stats.alreadyPublished}） -> ${args.output}`);
  } else {
    process.stdout.write(serialized);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error("导出增量候选队列失败：" + (error instanceof Error ? error.message : String(error)));
    process.exitCode = 1;
  }
}

module.exports = { buildPendingFeed, parseArgs, requireToday, withInboxCandidates };
