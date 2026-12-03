#!/usr/bin/env node
"use strict";
const assert = require("node:assert/strict");
const { stableId, contentHash } = require("../../scripts/news/inbox");
const { normalizeURL } = require("../../scripts/news/urls");
const { validateCuratedData, checkRetention, checkUrlsReachable } = require("../../scripts/news/validate-curated");
const { buildPendingFeed, requireToday, withInboxCandidates } = require("../../scripts/news/export-feed");

async function main() {
  const now = new Date("2026-12-02T12:00:00Z");
  const urlA = normalizeURL("https://openai.com/index/gpt-test-launch");
  const urlB = normalizeURL("https://github.blog/changelog/2026-12-01-copilot-update");
  const urlC = normalizeURL("https://news.ycombinator.com/item?id=123456");

  const validCurated = {
    schemaVersion: 1,
    items: [
      {
        id: "2026-12-02-openai-gpt-test",
        date: "2026-12-02",
        title: "OpenAI 发布新一代编程模型",
        summary: "官方宣布新模型已在 Codex 与 Plus/Pro 套餐上线，提升长上下文编码能力。",
        category: "model-release",
        vendor: "OpenAI",
        source: "OpenAI 官方博客",
        url: urlA,
        evidenceUrls: [urlB],
        checkedAt: "2026-12-02",
        needsPricingFollowUp: false,
      },
      {
        id: "2026-12-01-copilot-update",
        date: "2026-12-01",
        title: "GitHub Copilot 更新 IDE 最低版本要求",
        summary: "JetBrains 插件自 12 月起要求 IDE 2025.3 或以上，不影响现有各档月费。",
        category: "tool-update",
        vendor: "GitHub Copilot",
        source: "GitHub 官方更新日志",
        url: urlB,
        checkedAt: "2026-12-02",
      },
    ],
  };

  const validDecisions = {
    schemaVersion: 1,
    items: [
      {
        id: stableId(urlA),
        url: urlA,
        contentHash: "a".repeat(64),
        status: "published",
        reviewedAt: "2026-12-02",
        reason: "官方模型发布，已核实官网原文并入精选。",
        curatedId: "2026-12-02-openai-gpt-test",
      },
      {
        id: stableId(urlC),
        url: urlC,
        contentHash: "b".repeat(64),
        status: "rejected",
        reviewedAt: "2026-12-02",
        reason: "社区讨论帖，无官方套餐或模型发布证据。",
      },
    ],
  };

  // 1. 合法数据通过
  const ok = validateCuratedData(validCurated, validDecisions, { now });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.curatedCount, 2);
  assert.equal(ok.decisionCount, 2);
  const discoveryUrl = "http://example.org/legacy-release";
  const decision = { ...validDecisions.items[1], url: discoveryUrl, id: stableId(discoveryUrl) };
  assert.deepEqual(validateCuratedData(validCurated, { schemaVersion: 1, items: [decision] }, { now }).errors, []);
  assert.ok(validateCuratedData({ schemaVersion: 1, items: [{ ...validCurated.items[0], url: discoveryUrl }] }, { schemaVersion: 1, items: [] }, { now }).errors.length);

  // 2. 拒绝 HTML 尖括号、未来日期、未倒序、非 HTTPS / 私有地址、未知字段
  const badHtml = structuredClone(validCurated);
  badHtml.items[0].summary = "包含 <script>alert(1)</script> 注入内容";
  assert.ok(validateCuratedData(badHtml, validDecisions, { now }).errors.some((e) => e.includes("尖括号")));

  const badFuture = structuredClone(validCurated);
  badFuture.items[0].date = "2026-12-20";
  assert.ok(validateCuratedData(badFuture, validDecisions, { now }).errors.some((e) => e.includes("不得晚于")));

  const badOrder = structuredClone(validCurated);
  badOrder.items.reverse();
  assert.ok(validateCuratedData(badOrder, validDecisions, { now }).errors.some((e) => e.includes("倒序")));

  const badUrl = structuredClone(validCurated);
  badUrl.items[0].url = "http://127.0.0.1/internal";
  assert.ok(validateCuratedData(badUrl, validDecisions, { now }).errors.length > 0);

  const badExtraKey = structuredClone(validCurated);
  /** @type {any} */ (badExtraKey.items[0]).injected = "x";
  assert.ok(validateCuratedData(badExtraKey, validDecisions, { now }).errors.some((e) => e.includes("未允许字段")));

  // 3. 拒绝 decisions 中的哈希错配与悬空 curatedId
  const badDecision = structuredClone(validDecisions);
  badDecision.items[0].id = "0".repeat(64);
  badDecision.items[0].curatedId = "non-existent-id";
  const badDecisionErrors = validateCuratedData(validCurated, badDecision, { now }).errors;
  assert.ok(badDecisionErrors.some((e) => e.includes("哈希不一致")));
  assert.ok(badDecisionErrors.some((e) => e.includes("curatedId")));

  // 4. URL 可达性检查：200 通过，403/429 告警放行，404 拒绝
  const fakeFetcher = /** @type {typeof fetch} */ (async (input) => {
    const href = String(input);
    if (href.includes("ok")) return new Response("ok", { status: 200 });
    if (href.includes("shield")) return new Response("blocked", { status: 403 });
    return new Response("not found", { status: 404 });
  });
  const fakeResolver = async () => [{ address: "93.184.216.34" }];
  const reachOk = await checkUrlsReachable(["https://example.org/ok", "https://example.org/shield"], { fetcher: fakeFetcher, resolver: fakeResolver });
  assert.deepEqual(reachOk.errors, []);
  assert.equal(reachOk.warnings.length, 1);

  const reachBad = await checkUrlsReachable(["https://example.org/missing"], { fetcher: fakeFetcher, resolver: fakeResolver });
  assert.equal(reachBad.errors.length, 1);
  assert.match(reachBad.errors[0], /404/);
  let attempts = 0;
  const recovered = await checkUrlsReachable(["https://example.org/interrupted"], {
    resolver: fakeResolver, fetcher: async () => {
      if (++attempts === 1) throw Object.assign(new Error("reset"), { code: "ECONNRESET" });
      return new Response("ok");
    },
  });
  assert.deepEqual(recovered.errors, []);
  assert.equal(attempts, 2);

  // 5. 增量候选导出：跳过已决未变项和已发布项，重新浮出内容变化项，分离 deferred，official 排在 discovery 前
  const c1 = { url: urlA, title: "Published in curated", summary: "already published", kind: "rss", dateStatus: "known", publishedAt: "2026-12-02T01:00:00.000Z", sources: [{ id: "openai-news", name: "OpenAI", authority: "official" }], vendorMatches: [] };
  const c2 = { url: urlC, title: "Rejected HN", summary: "old summary", kind: "hn-search", dateStatus: "known", publishedAt: "2026-12-01T01:00:00.000Z", sources: [{ id: "hn", name: "HN", authority: "discovery" }], vendorMatches: [] };
  const c3Url = normalizeURL("https://docs.example.org/new-release");
  const c3 = { url: c3Url, title: "New Official Release", summary: "brand new", kind: "blog", dateStatus: "known", publishedAt: "2026-12-02T03:00:00.000Z", sources: [{ id: "official-blog", name: "Official", authority: "official" }], vendorMatches: [] };
  const c4Url = normalizeURL("https://sspai.com/post/99999");
  const c4 = { url: c4Url, title: "Discovery Post", summary: "chinese discovery", kind: "rss", dateStatus: "known", publishedAt: "2026-12-02T05:00:00.000Z", sources: [{ id: "sspai", name: "少数派", authority: "discovery" }], vendorMatches: [] };
  const c5Url = normalizeURL("https://blog.example.org/already-in-dynamics");
  const c5 = { url: c5Url, title: "Already In Dynamics", summary: "dup", kind: "rss", dateStatus: "known", publishedAt: "2026-12-02T04:00:00.000Z", sources: [{ id: "official-blog", name: "Official", authority: "official" }], vendorMatches: [] };
  const c6Url = normalizeURL("https://blog.example.org/deferred-item");
  const c6 = { url: c6Url, title: "Deferred Announcement", summary: "wait for official page", kind: "rss", dateStatus: "known", publishedAt: "2026-12-01T08:00:00.000Z", sources: [{ id: "official-blog", name: "Official", authority: "official" }], vendorMatches: [] };

  const c2Hash = contentHash(c2);
  const decisionsForFeed = {
    schemaVersion: 1,
    items: [
      { id: stableId(urlC), url: urlC, contentHash: c2Hash, status: "rejected", reviewedAt: "2026-12-02", reason: "已拒绝" },
      { id: stableId(c6Url), url: c6Url, contentHash: contentHash(c6), status: "deferred", reviewedAt: "2026-12-01", reason: "官网暂不可达" },
    ],
  };
  const report = {
    schemaVersion: 1,
    checkedAt: "2026-12-02T00:17:00.000Z",
    status: "partial",
    window: { days: 14 },
    stats: { sourcesSucceeded: 29, sourcesFailed: 1 },
    sources: [{ id: "broken-source", name: "Broken", url: "https://broken.example.org", status: "error", error: "timeout", consecutiveFailures: 3 }],
    candidates: [c1, c2, c3, c4, c5, c6],
  };
  const feed = buildPendingFeed(report, decisionsForFeed, validCurated, [c5Url], { now });
  assert.equal(feed.stats.alreadyPublished, 2, "c1 在 curated，c5 在 DYNAMICS，均跳过");
  assert.equal(feed.stats.alreadyDecided, 1, "c2 已拒绝且内容未变，跳过");
  assert.equal(feed.stats.pendingCount, 2, "仅 c3、c4 待审");
  assert.equal(feed.stats.deferredCount, 1, "c6 归入 deferred");
  assert.equal(feed.pending[0].url, c3Url, "official 优先排在 discovery 前面");
  assert.equal(feed.pending[1].url, c4Url);
  assert.equal(feed.failedSources.length, 1);

  // c2 内容变化后应重新浮出待审并标记 content-changed
  const changedReport = { ...report, candidates: [{ ...c2, summary: "updated summary with official pricing" }] };
  const changedFeed = buildPendingFeed(changedReport, decisionsForFeed, validCurated, [], { now });
  assert.equal(changedFeed.pending.length, 1);
  assert.equal(changedFeed.pending[0].reviewHint, "content-changed");

  const revised = buildPendingFeed({ ...report, candidates: [c1] }, validDecisions, validCurated, [], { now });
  assert.equal(revised.pending[0].previousDecision.curatedId, validCurated.items[0].id);
  assert.equal(buildPendingFeed(revised, validDecisions, validCurated, [], { now }).pending[0].reviewHint, "content-changed");
  assert.equal(buildPendingFeed({ ...report, candidates: [{ ...c1, kind: "page-change" }] }, {}, validCurated, [], { now }).pending.length, 1);
  const manualRevision = buildPendingFeed({ ...report, candidates: [{ ...c1, revisions: [{}] }] }, {}, {}, [urlA], { now });
  assert.equal(buildPendingFeed(manualRevision, {}, {}, [urlA], { now }).pending[0].reviewHint, "source-revised");
  const later = { ...c6, url: c3Url, publishedAt: "2026-12-02T07:00:00Z" };
  const moreDecisions = { items: [...decisionsForFeed.items, { id: stableId(c3Url), contentHash: contentHash(later), status: "deferred" }] };
  const partial = { ...report, candidates: [later, { ...c6, summary: "官方补充了资格说明" }], sources: [{ ...report.sources[0], status: "partial" }] };
  const limited = buildPendingFeed(partial, moreDecisions, {}, [], { now, maxDeferred: 1 });
  assert.equal(limited.deferred[0].reviewHint, "deferred-content-changed");
  assert.equal(limited.stats.truncatedDeferred, 1);
  assert.equal(limited.failedSources.length, 1);
  requireToday(report, now);
  requireToday(revised, now);
  const recentTime = "2026-12-01T00:00:00.000Z", oldTime = "2026-08-01T00:00:00.000Z";
  const fromInbox = withInboxCandidates({ ...report, window: { start: recentTime }, candidates: [c1] }, { items: [
    { ...c1, title: "稳定来源标题", firstSeen: oldTime, revisions: [] },
    { ...c2, firstSeen: oldTime, revisions: [{ changedAt: recentTime }] },
    { ...c3, firstSeen: recentTime, revisions: [] },
    { ...c4, firstSeen: oldTime, revisions: [] },
  ] });
  assert.deepEqual(fromInbox.candidates.map(item => item.url), [c1.url, c2.url, c3.url]);
  assert.equal(fromInbox.candidates[0].title, "稳定来源标题");
  assert.throws(() => requireToday(report, new Date("2026-12-02T16:00:00Z")));
  assert.throws(() => requireToday({ ...report, status: "failed" }, now));
  assert.throws(() => requireToday({ ...revised, reportCheckedAt: null }, now));
  const older = { id: "old", date: "2026-11-01" }, recent = { id: "recent", date: "2026-12-01" };
  assert.throws(() => checkRetention([older, recent], [], 2, "date", "curated"), /意外移除/);
  assert.throws(() => checkRetention([recent], [older, { ...older, id: "other" }], 2, "date", "curated"), /意外移除/);
  checkRetention([older, recent], [recent, { id: "new", date: "2026-12-02" }], 2, "date", "curated");
  const midnight = structuredClone(validCurated);
  midnight.items[0].date = midnight.items[0].checkedAt = "2026-12-03";
  assert.ok(validateCuratedData(midnight, validDecisions, { now }).errors.length);
  assert.deepEqual(validateCuratedData(midnight, validDecisions, { now: new Date("2026-12-02T16:00:00Z") }).errors, []);

  console.log("✅ 精选新闻校验、URL 核验与增量候选导出回归通过");
}

if (require.main === module) main().catch((error) => { console.error(error); process.exitCode = 1; });
module.exports = { main };
