#!/usr/bin/env node
"use strict";
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { publicURL, fetchNewsSource } = require("./network");
const { normalizeURL } = require("./urls");
const { stableId } = require("./inbox");

const CATEGORIES = ["model-release", "pricing-change", "tool-update", "deprecation", "industry"];
const DECISION_STATUSES = ["published", "rejected", "deferred"];
const MAX_CURATED_ITEMS = 100;
const MAX_DECISION_ITEMS = 2000;
const CURATED_KEYS = new Set(["id", "date", "title", "summary", "category", "vendor", "source", "url", "evidenceUrls", "checkedAt", "needsPricingFollowUp"]);
const DECISION_KEYS = new Set(["id", "url", "status", "reviewedAt", "reason", "contentHash", "curatedId", "needsPricingFollowUp"]);
const HTML_OR_CONTROL = /[<>]|[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;

/** @typedef {{id:string,date:string,title:string,summary:string,category:string,vendor:string,source:string,url:string,evidenceUrls?:string[],checkedAt:string,needsPricingFollowUp?:boolean}} CuratedItem */
/** @typedef {{schemaVersion:number,items:CuratedItem[]}} CuratedIndex */
/** @typedef {{id:string,url:string,status:string,reviewedAt:string,reason:string,contentHash?:string,curatedId?:string,needsPricingFollowUp?:boolean}} DecisionItem */
/** @typedef {{schemaVersion:number,items:DecisionItem[]}} DecisionLedger */

/** @param {string} raw @returns {boolean} */
function validIsoDate(raw) {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [year, month, day] = raw.split("-").map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const maxDay = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return month >= 1 && month <= 12 && day >= 1 && day <= maxDay;
}

/** @param {Date} now @returns {string} */
function maxAllowedDate(now) {
  // 审核账本按北京时间记日，与编辑任务和采集窗口一致。
  return new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
}

/** @param {unknown} value @param {number} min @param {number} max @param {string} label @param {string[]} errors */
function checkPlainText(value, min, max, label, errors) {
  if (typeof value !== "string") {
    errors.push(`${label} 必须是字符串`);
    return;
  }
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    errors.push(`${label} 长度须在 ${min}–${max} 字符之间（当前 ${trimmed.length}）`);
  }
  if (HTML_OR_CONTROL.test(value)) {
    errors.push(`${label} 不允许包含 HTML 尖括号或控制字符`);
  }
}

/** 精选和证据必须是 HTTPS。审核账本保留采集时的原始协议，才能稳定匹配候选 ID。 */
function checkPublicUrl(value, label, errors, httpsOnly = true) {
  if (typeof value !== "string" || !value.trim()) {
    errors.push(`${label} 必须是非空公网 URL`);
    return null;
  }
  try {
    publicURL(value, httpsOnly);
    const normalized = normalizeURL(value);
    if (value !== normalized) {
      errors.push(`${label} 须使用规范化 URL（应为 ${normalized}）`);
    }
    return normalized;
  } catch (error) {
    errors.push(`${label} 无效：${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/** @param {any} curated @param {any} decisions @param {{now?:Date}} [options] @returns {{errors:string[],curatedCount:number,decisionCount:number}} */
function validateCuratedData(curated, decisions, options = {}) {
  /** @type {string[]} */
  const errors = [];
  const limitDate = maxAllowedDate(options.now || new Date());

  if (!curated || typeof curated !== "object" || Array.isArray(curated)) {
    errors.push("curated.json 顶层必须是对象");
  } else {
    const keys = Object.keys(curated);
    for (const key of keys) if (!["schemaVersion", "items"].includes(key)) errors.push(`curated.json 存在未知顶层字段：${key}`);
    if (curated.schemaVersion !== 1) errors.push("curated.json 的 schemaVersion 必须为 1");
    if (!Array.isArray(curated.items)) errors.push("curated.json 的 items 必须是数组");
  }

  if (!decisions || typeof decisions !== "object" || Array.isArray(decisions)) {
    errors.push("decisions.json 顶层必须是对象");
  } else {
    const keys = Object.keys(decisions);
    for (const key of keys) if (!["schemaVersion", "items"].includes(key)) errors.push(`decisions.json 存在未知顶层字段：${key}`);
    if (decisions.schemaVersion !== 1) errors.push("decisions.json 的 schemaVersion 必须为 1");
    if (!Array.isArray(decisions.items)) errors.push("decisions.json 的 items 必须是数组");
  }

  if (errors.length) return { errors, curatedCount: 0, decisionCount: 0 };

  if (curated.items.length > MAX_CURATED_ITEMS) {
    errors.push(`curated.json 条目数超过上限 ${MAX_CURATED_ITEMS}（当前 ${curated.items.length}）`);
  }
  if (decisions.items.length > MAX_DECISION_ITEMS) {
    errors.push(`decisions.json 条目数超过上限 ${MAX_DECISION_ITEMS}（当前 ${decisions.items.length}）`);
  }

  const curatedIds = new Set();
  const curatedUrls = new Set();
  let previousDate = "";

  for (let i = 0; i < curated.items.length; i++) {
    const item = curated.items[i];
    const tag = `curated.items[${i}]`;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      errors.push(`${tag} 必须是对象`);
      continue;
    }
    for (const key of Object.keys(item)) {
      if (!CURATED_KEYS.has(key)) errors.push(`${tag} 包含未允许字段：${key}`);
    }
    if (typeof item.id !== "string" || !/^[a-z0-9][a-z0-9._-]{2,79}$/.test(item.id)) {
      errors.push(`${tag}.id 格式无效（须为 3–80 位小写字母/数字/._-）`);
    } else if (curatedIds.has(item.id)) {
      errors.push(`${tag}.id 重复：${item.id}`);
    } else {
      curatedIds.add(item.id);
    }

    if (!validIsoDate(item.date)) {
      errors.push(`${tag}.date 须为有效 YYYY-MM-DD`);
    } else {
      if (item.date > limitDate) errors.push(`${tag}.date 不得晚于当前日期（${item.date}）`);
      if (previousDate && item.date > previousDate) errors.push(`${tag}.date 未按日期倒序排列（${item.date} 排在 ${previousDate} 之后）`);
      previousDate = item.date;
    }

    if (!validIsoDate(item.checkedAt)) {
      errors.push(`${tag}.checkedAt 须为有效 YYYY-MM-DD`);
    } else if (item.checkedAt > limitDate) {
      errors.push(`${tag}.checkedAt 不得晚于当前日期（${item.checkedAt}）`);
    } else if (item.checkedAt < item.date) {
      errors.push(`${tag}.checkedAt 早于发布日期`);
    }

    checkPlainText(item.title, 4, 120, `${tag}.title`, errors);
    checkPlainText(item.summary, 10, 360, `${tag}.summary`, errors);
    checkPlainText(item.vendor, 1, 60, `${tag}.vendor`, errors);
    checkPlainText(item.source, 1, 80, `${tag}.source`, errors);

    if (!CATEGORIES.includes(item.category)) {
      errors.push(`${tag}.category 无效（允许：${CATEGORIES.join(", ")}）`);
    }

    const normalized = checkPublicUrl(item.url, `${tag}.url`, errors);
    if (normalized) {
      if (curatedUrls.has(normalized)) errors.push(`${tag}.url 重复：${normalized}`);
      else curatedUrls.add(normalized);
    }

    if (item.evidenceUrls !== undefined) {
      if (!Array.isArray(item.evidenceUrls) || item.evidenceUrls.length > 5) {
        errors.push(`${tag}.evidenceUrls 必须是最多 5 项的数组`);
      } else {
        for (let j = 0; j < item.evidenceUrls.length; j++) {
          checkPublicUrl(item.evidenceUrls[j], `${tag}.evidenceUrls[${j}]`, errors);
        }
      }
    }

    if (item.needsPricingFollowUp !== undefined && typeof item.needsPricingFollowUp !== "boolean") {
      errors.push(`${tag}.needsPricingFollowUp 必须是布尔值`);
    }
  }

  const decisionIds = new Set();
  for (let i = 0; i < decisions.items.length; i++) {
    const item = decisions.items[i];
    const tag = `decisions.items[${i}]`;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      errors.push(`${tag} 必须是对象`);
      continue;
    }
    for (const key of Object.keys(item)) {
      if (!DECISION_KEYS.has(key)) errors.push(`${tag} 包含未允许字段：${key}`);
    }
    const normalized = checkPublicUrl(item.url, `${tag}.url`, errors, false);
    if (typeof item.id !== "string" || !/^[a-f0-9]{64}$/.test(item.id)) {
      errors.push(`${tag}.id 必须是 64 位小写 SHA-256 哈希`);
    } else if (normalized && item.id !== stableId(normalized)) {
      errors.push(`${tag}.id 与规范化 URL 哈希不一致（应为 ${stableId(normalized)}）`);
    } else if (decisionIds.has(item.id)) {
      errors.push(`${tag}.id 重复：${item.id}`);
    } else {
      decisionIds.add(item.id);
    }

    if (!DECISION_STATUSES.includes(item.status)) {
      errors.push(`${tag}.status 无效（允许：${DECISION_STATUSES.join(", ")}）`);
    }
    if (!validIsoDate(item.reviewedAt)) {
      errors.push(`${tag}.reviewedAt 须为有效 YYYY-MM-DD`);
    } else if (item.reviewedAt > limitDate) {
      errors.push(`${tag}.reviewedAt 不得晚于当前日期（${item.reviewedAt}）`);
    }
    checkPlainText(item.reason, 2, 300, `${tag}.reason`, errors);

    if (item.contentHash !== undefined && (typeof item.contentHash !== "string" || !/^[a-f0-9]{64}$/.test(item.contentHash))) {
      errors.push(`${tag}.contentHash 必须是 64 位小写 SHA-256 哈希`);
    }
    if (item.curatedId !== undefined) {
      if (typeof item.curatedId !== "string" || !curatedIds.has(item.curatedId)) {
        errors.push(`${tag}.curatedId 未指向 curated.json 中存在的条目：${String(item.curatedId)}`);
      }
    }
    if (item.needsPricingFollowUp !== undefined && typeof item.needsPricingFollowUp !== "boolean") {
      errors.push(`${tag}.needsPricingFollowUp 必须是布尔值`);
    }
  }

  return { errors, curatedCount: curated.items.length, decisionCount: decisions.items.length };
}

/** @param {string[]} urls @param {{fetcher?:typeof fetch,resolver?:(hostname:string)=>Promise<Array<{address:string}>>,timeoutMs?:number}} [options] */
async function checkUrlsReachable(urls, options = {}) {
  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const warnings = [];
  const unique = [...new Set(urls)];
  for (const url of unique) {
    try {
      await fetchNewsSource(url, {
        fetcher: options.fetcher,
        resolver: options.resolver,
        timeoutMs: options.timeoutMs || 15000,
        headers: { "user-agent": "coding-plan-comparison-curated-check/1.0" },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // 403 / 429 常见于官网反爬盾（主机真实存在而非 404 编造链接），记告警不阻断；
      // 404 / 410 / DNS / TLS / 重定向错误直接拒绝，防止模型幻觉 URL 入库。
      if (/来源 HTTP (?:403|429)\b/.test(message)) {
        warnings.push(`反爬限制（非 404），记告警放行：${url}（${message}）`);
      } else {
        errors.push(`URL 不可达：${url}（${message}）`);
      }
    }
  }
  return { errors, warnings, checked: unique.length };
}

function readBaseItems(root, baseRef, file) {
  const raw = execFileSync("git", ["show", `${baseRef}:data/news/${file}.json`], { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed?.items)) throw new Error(`无法读取基线 ${file}.json`);
  return parsed.items;
}

/** 自动更新只允许在达到容量时淘汰最旧记录，人工纠错仍可走常规审核。 */
function checkRetention(previous, next, limit, dateKey, file) {
  const ids = new Set(next.map(item => item.id));
  const earliest = next.reduce((min, item) => item[dateKey] < min ? item[dateKey] : min, "9999-12-31");
  for (const item of previous) {
    if (!ids.has(item.id) && (next.length < limit || item[dateKey] > earliest)) {
      throw new Error(`${file}.json 意外移除了记录 ${item.id}，仅允许满额后淘汰最旧记录`);
    }
  }
}

/** @param {string[]} argv */
function parseArgs(argv) {
  let curatedPath = "data/news/curated.json";
  let decisionsPath = "data/news/decisions.json";
  let checkUrls = false;
  let baseRef = "";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--curated" && argv[i + 1]) curatedPath = argv[++i];
    else if (arg === "--decisions" && argv[i + 1]) decisionsPath = argv[++i];
    else if (arg === "--check-urls") checkUrls = true;
    else if (arg === "--base-ref" && argv[i + 1]) baseRef = argv[++i];
    else throw new Error("未知参数：" + arg);
  }
  return { curatedPath, decisionsPath, checkUrls, baseRef };
}

async function main() {
  const root = path.resolve(__dirname, "../..");
  const args = parseArgs(process.argv.slice(2));
  const curated = JSON.parse(fs.readFileSync(path.resolve(root, args.curatedPath), "utf8"));
  const decisions = JSON.parse(fs.readFileSync(path.resolve(root, args.decisionsPath), "utf8"));
  const result = validateCuratedData(curated, decisions);
  if (result.errors.length) {
    for (const err of result.errors) console.error("✗ " + err);
    process.exitCode = 1;
    return;
  }
  const previous = args.baseRef ? readBaseItems(root, args.baseRef, "curated") : [];
  if (args.baseRef) {
    checkRetention(previous, curated.items, MAX_CURATED_ITEMS, "date", "curated");
    checkRetention(readBaseItems(root, args.baseRef, "decisions"), decisions.items, MAX_DECISION_ITEMS, "reviewedAt", "decisions");
  }
  if (args.checkUrls) {
    const existing = new Map(previous.map(item => [item.id, JSON.stringify(item)]));
    /** @type {string[]} */
    const targetUrls = [];
    for (const item of curated.items) {
      if (existing.get(item.id) === JSON.stringify(item)) continue;
      targetUrls.push(item.url, ...(item.evidenceUrls || []));
    }
    const urlResult = await checkUrlsReachable(targetUrls);
    for (const warn of urlResult.warnings) console.warn("⚠ " + warn);
    if (urlResult.errors.length) {
      for (const err of urlResult.errors) console.error("✗ " + err);
      process.exitCode = 1;
      return;
    }
    console.log(`✅ 精选新闻与决策校验通过（精选 ${result.curatedCount} 条、决策 ${result.decisionCount} 条、核验新增 URL ${urlResult.checked} 个）`);
    return;
  }
  console.log(`✅ 精选新闻与决策校验通过（精选 ${result.curatedCount} 条、决策 ${result.decisionCount} 条）`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error("精选新闻校验失败：" + (error instanceof Error ? error.message : String(error)));
    process.exitCode = 1;
  });
}

module.exports = { CATEGORIES, DECISION_STATUSES, validateCuratedData, checkRetention, checkUrlsReachable, parseArgs };
