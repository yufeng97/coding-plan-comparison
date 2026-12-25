#!/usr/bin/env node
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { plainText, parseFeed, parseHN } = require("../../scripts/news/feed");
const { EventEmitter } = require("node:events");
const zlib = require("node:zlib");
const { fetchSource, publicURL, publicAddress, validateSourceURL, pinnedLookup, MAX_BYTES } = require("../../scripts/news/network");
const { collectNews, runCollection, normalizeURL, readKnownVendors, parseArguments, main, withNewsLock, quarantineCorruptInbox } = require("../../scripts/news/collect-news");
const { stableId, validateInbox, contentHash } = require("../../scripts/news/inbox");
const { realTempRoot } = require("../../scripts/lib/temp-dir");
const { applyReview, runReview, triageData, parseArguments: reviewArguments } = require("../../scripts/news/review-news");

const NOW = new Date("2026-10-07T00:00:00Z");
const OCT8 = new Date("2026-10-08T00:00:00Z");
const resolver = async () => [{ address: "8.8.8.8" }];
const source = (id = "one", kind = "rss", authority = "official") => ({ id, name: "Source " + id, kind, authority, url: "https://news.example.com/" + id });
const config = (...sources) => ({ schemaVersion: 1, sources });
const itemXML = (title, url, date = "2026-10-06T00:00:00Z", summary = "") => '<item><title>' + title + '</title><link>' + url.replace(/&/g, "&amp;") + '</link>' + (date ? '<pubDate>' + date + '</pubDate>' : '') + '<description><![CDATA[' + summary + ']]></description></item>';
const rss = (...items) => '<rss version="2.0"><channel>' + items.join("") + '</channel></rss>';
/** @returns {ReturnType<typeof collectNews>} */
const collect = (sources, fetcher, extra = {}) => collectNews({ config: config(...sources), now: NOW, fetcher, resolver, ...extra });
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("  ✓ " + name); }

async function fixture(fn) {
  const temporaryRoot = realTempRoot();
  const root = fs.mkdtempSync(path.join(temporaryRoot, "coding-plan-news-test-"));
  const write = (relative, value) => { const file = path.join(root, relative); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, value); };
  write("data/sources/data.js", 'const PLANS=[{id:"plan-existing",vendor:"Existing",url:"https://existing.example.com/pricing"}]; const API_PRICES=[{vendor:"API Only",source:"https://api-only.example.com/pricing"}]; const PAYG_REFERENCES=[{vendor:"Payg Only",url:"https://payg-only.example.com/pricing"}];');
  write("data/config/news-sources.json", JSON.stringify(config(source())));
  try { await fn(root, write); }
  finally {
    if (path.dirname(root) !== temporaryRoot || !path.basename(root).startsWith("coding-plan-news-test-")) throw new Error("拒绝清理未知资讯测试路径");
    fs.rmSync(root, { recursive: true, force: true });
  }
}

async function tests() {
  await test("RSS 实体/CDATA/namespace 日期与自闭合 atom:link，正文只保留360字摘要", () => {
    const xml = rss('<item><title>New &#x1F680; Coding Plan &amp; credits</title><atom:link href="https://wrong.example.com" rel="self"/><link>/launch?utm_source=x&amp;id=2</link><dc:date>2026-10-06</dc:date><description><![CDATA[<p>New <item> inside a tutorial; <!DOCTYPE html> is sample text.</p>' + "x".repeat(500) + ']]></description><content:encoded><![CDATA[DO NOT COPY THE COMPLETE ARTICLE]]></content:encoded></item>');
    const items = parseFeed(xml, "https://news.example.com/feed", "rss");
    assert.equal(items.length, 1); assert.equal(items[0].title, "New 🚀 Coding Plan & credits");
    assert.equal(items[0].url, "https://news.example.com/launch?utm_source=x&id=2");
    assert.equal(items[0].publishedAt, "2026-10-06"); assert.equal(items[0].summary.length, 360);
    assert.ok(!JSON.stringify(items).includes("DO NOT COPY"));
  });
  await test("Atom 只读entry直接字段，继承xml:base及XHTML摘要，updated语义明确", () => {
    const xml = '<feed xmlns="http://www.w3.org/2005/Atom" xml:base="https://new.example.com/news/"><entry><source><title>Old archive</title><updated>2001-01-01</updated></source><title>New code assistant &amp; editor</title><link href="launch" rel="alternate"/><updated>2026-10-06T09:00:00Z</updated><summary type="xhtml"><div><b>编程助手</b> Launch</div></summary></entry></feed>';
    const [item] = parseFeed(xml, "https://other.example.com/feed.xml", "atom");
    assert.equal(item.title, "New code assistant & editor"); assert.equal(item.url, "https://new.example.com/news/launch");
    assert.equal(item.publishedAt, "2026-10-06T09:00:00Z"); assert.equal(item.dateMeaning, "feed-update"); assert.equal(item.summary, "编程助手 Launch");
  });
  await test("合法空feed成功，损坏XML/未解析条目/真正DTD显式失败", () => {
    assert.deepEqual(parseFeed(rss(), "https://news.example.com", "rss"), []);
    assert.deepEqual(parseFeed('<feed/>', "https://news.example.com", "atom"), []);
    for (const xml of ['<rss><channel></rss>', '<rss><channel><item><title>x</title></channel></rss>', rss('<item><title>x</title></item>'), '<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///private">]>' + rss()]) assert.throws(() => parseFeed(xml, "https://news.example.com", "rss"));
  });
  await test("2 MiB 恶意文本线性解析：成串<、注释/脚本开标签、CDATA内<与超长无属性标签均远低于1秒", async () => {
    const size = 2 * 1024 * 1024, feedURL = "https://news.example.com/feed";
    const timed = async (label, run) => { const started = performance.now(); await run(); const elapsed = performance.now() - started; assert.ok(elapsed < 1000, label + " 耗时 " + elapsed.toFixed(0) + "ms"); };
    await timed("成串<", () => assert.equal(plainText("<".repeat(size)).length, size));
    await timed("成串注释/脚本/样式开标签", () => { for (const unit of ["<!--", "<script>", "<style a", "<![CDATA["]) plainText(unit.repeat(Math.floor(size / unit.length))); });
    await timed("CDATA 内成串<", () => assert.equal(parseFeed(rss("<item><title><![CDATA[" + "<".repeat(size) + "]]></title><link>https://new.example.com/a</link></item>"), feedURL, "rss")[0].title, "<".repeat(500)));
    await timed("兆字节无属性标签", () => assert.throws(() => parseFeed(rss("<item " + "a".repeat(size / 2) + "><title>Coding plan</title><link>https://new.example.com/a</link></item>"), feedURL, "rss"), /8 KiB/));
    await timed("上限内大量无属性长标签", () => assert.deepEqual(parseFeed(rss(("<x " + "a".repeat(8000) + "></x>").repeat(256)), feedURL, "rss"), []));
    await timed("页面成串 head/svg 开标签", async () => { const { report } = await collect([source("page", "page")], async () => new Response("<head><svg>".repeat(180000) + " visible product feature text".repeat(4))); assert.equal(report.sources[0].status, "baseline"); });
  });
  await test("URL归一去fragment和跟踪，保留业务参数且拒绝本地/非HTTP链接", () => {
    assert.equal(normalizeURL("https://NEWS.example.com/a?utm_source=x&id=3&fbclid=y#top"), "https://news.example.com/a?id=3");
    for (const url of ["javascript:alert(1)", "file:///private", "https://127.0.0.1/x", "http://localhost/x", "https://user:pass@news.example.com"]) assert.throws(() => normalizeURL(url));
    assert.doesNotThrow(() => normalizeURL("http://news.example.com/product"));
  });
  await test("已知厂商仅作标注，陌生厂商和共享托管新仓库候选保留", async () => {
    const { report } = await collect([source()], async () => new Response(rss(
      itemXML("Unknown coding plan launch", "https://fresh.example.com/launch"),
      itemXML("Fresh code assistant launch", "https://github.com/stranger/new-agent"),
      itemXML("Pricing updates", "https://existing.example.com/new"),
      itemXML("Existing coding agent release", "https://elsewhere.example.com/story")
    )), { knownVendors: [{ vendor: "Existing", domains: ["existing.example.com"] }, { vendor: "GitHub Copilot", domains: ["github.com", "github.io"] }] });
    assert.equal(report.stats.candidates, 4); assert.equal(report.stats.knownVendor, 2); assert.equal(report.stats.vendorReviewCandidates, 2);
    assert.equal(report.candidates.find((item) => item.url.includes("github.com")).needsVendorReview, true);
    assert.equal(report.candidates.find((item) => item.url.includes("fresh.example.com")).needsVendorReview, true);
  });
  await test("默认新增中英关键词与配置扩展均匹配，跨来源URL去重保留来源和时间语义", async () => {
    const first = source("first"), second = source("second", "atom", "discovery"); first.keywords = ["novel product"];
    const { report } = await collect([first, second], async (url) => new Response(String(url).endsWith("first") ? rss(
      itemXML("Token Plan 发布", "https://new.example.com/token"), itemXML("编程订阅", "https://new.example.com/zh"), itemXML("Novel product", "https://new.example.com/custom"),
      itemXML("Agentic-coding launch", "https://new.example.com/dupe?utm_campaign=x#top", null)
    ) : '<feed><entry><title>Vibe coding editor</title><link href="https://new.example.com/dupe"/><published>2026-10-06T00:00:00Z</published></entry></feed>'));
    assert.equal(report.stats.candidates, 4);
    const merged = report.candidates.find((item) => item.url.endsWith("/dupe")); assert.equal(merged.sources.length, 2); assert.equal(merged.dateStatus, "known");
    assert.equal(merged.publishedAt, "2026-10-06T00:00:00.000Z"); assert.deepEqual(merged.sources.map((item) => item.authority), ["official", "discovery"]);
  });
  await test("滚动窗口包含边界，排除过去/未来；缺失与无效日期不冒充checkedAt", async () => {
    const { report } = await collect([source()], async () => new Response(rss(
      itemXML("Coding plan boundary", "https://new.example.com/boundary", "2026-09-23T00:00:00Z"),
      itemXML("Coding plan old", "https://new.example.com/old", "2026-09-22T23:59:59Z"),
      itemXML("Coding plan future", "https://new.example.com/future", "2026-10-07T00:00:01Z"),
      itemXML("Coding plan missing", "https://new.example.com/missing", null),
      itemXML("Coding plan invalid", "https://new.example.com/invalid", "not-a-date")
    )));
    assert.equal(report.candidates.length, 3); assert.equal(report.window.start, "2026-09-23T00:00:00.000Z");
    const missing = report.candidates.find((item) => item.url.endsWith("missing")), invalid = report.candidates.find((item) => item.url.endsWith("invalid"));
    assert.equal(missing.dateStatus, "missing"); assert.equal(invalid.dateStatus, "invalid");
    assert.ok(!("publishedAt" in missing)); assert.ok(!("publishedAt" in invalid));
  });
  await test("HN帖子日期与原文发布日期区分，截断显式报告且无URL时提供帖子链接", async () => {
    const json = { hits: [{ objectID: "123", title: "New code editor", url: null, created_at: "2026-10-06T00:00:00Z", story_text: "<p>credits &amp; pricing</p>" }], nbPages: 4 };
    assert.equal(parseHN(json).items[0].url, "https://news.ycombinator.com/item?id=123");
    const { report } = await collect([source("hn", "hn-search", "discovery")], async () => Response.json(json));
    assert.equal(report.sources[0].truncated, true); assert.match(report.sources[0].sourceDate, /不是原文/);
    assert.equal(report.candidates[0].dateMeaning, "hn-post-created"); assert.equal(report.candidates[0].sources[0].authority, "discovery");
    assert.equal(report.candidates[0].summary, "credits & pricing");
  });
  await test("不存在的ISO/RFC日期和24点钟不得被Date.parse滚成有效发布日期", async () => {
    const { report } = await collect([source()], async () => new Response(rss(
      itemXML("Coding plan invalid ISO", "https://new.example.com/iso", "2026-02-30"),
      itemXML("Coding plan invalid RFC", "https://new.example.com/rfc", "Mon, 30 Feb 2026 00:00:00 GMT"),
      itemXML("Coding plan invalid clock", "https://new.example.com/clock", "2026-03-01T24:00:00Z"),
      itemXML("Coding plan valid leap", "https://new.example.com/leap", "2024-02-29")
    )), { now: new Date("2026-03-03T00:00:00Z") });
    assert.equal(report.candidates.length, 3); assert.ok(report.candidates.every((item) => item.dateStatus === "invalid" && !("publishedAt" in item)));
  });
  await test("ETag/LastModified条件请求304复用缓存，并随新的窗口剔除过期条目", async () => {
    const first = await collect([source()], async () => new Response(rss(itemXML("Coding plan launch", "https://new.example.com/a")), { headers: { etag: '"v1"', "last-modified": "Tue, 06 Oct 2026 00:00:00 GMT" } }));
    const second = await collect([source()], async (_url, init) => {
      assert.equal(init.headers["if-none-match"], '"v1"'); assert.equal(init.headers["if-modified-since"], "Tue, 06 Oct 2026 00:00:00 GMT"); return new Response(null, { status: 304 });
    }, { state: first.state, now: new Date("2026-11-07T00:00:00Z") });
    assert.equal(second.report.status, "ok"); assert.equal(second.report.sources[0].cacheReused, true); assert.equal(second.report.candidates.length, 0);
    assert.deepEqual(second.state.sources, first.state.sources);
    assert.equal(second.state.health.one.lastSuccess, "2026-11-07T00:00:00.000Z");
    const noCache = await collect([source()], async () => new Response(null, { status: 304 }));
    assert.equal(noCache.report.status, "failed"); assert.match(noCache.report.errors[0].message, /没有可复用/);
  });
  await test("page首轮只建基线，后续变化是观测候选而非发布时间，无关键词也采集", async () => {
    const page = source("page", "page"), text = "This official product lists its features and subscription details. ";
    const baseline = await collect([page], async () => new Response('<html><head><title>Title</title></head><body>' + text.repeat(50) + '<script>hidden code</script></body></html>'));
    assert.equal(baseline.report.sources[0].status, "baseline"); assert.equal(baseline.report.candidates.length, 0); assert.equal(baseline.state.sources.page.items.length, 0);
    const change = await collect([page], async () => new Response(text.repeat(50) + "Changed"), { state: baseline.state });
    const [item] = change.report.candidates; assert.equal(item.kind, "page-change"); assert.equal(item.dateStatus, "not-applicable"); assert.ok(!("publishedAt" in item));
    assert.equal(item.observedAt, NOW.toISOString()); assert.equal(item.previousHash, baseline.state.sources.page.pageHash); assert.equal(item.currentHash, change.state.sources.page.pageHash);
    assert.ok(!JSON.stringify(change.state).includes(text)); assert.ok(item.summary.length <= 360);
  });
  await test("page隐藏脚本变化不造候选；已有变化在304/相同内容时保留原观测时间", async () => {
    const page = source("page", "page"), text = "Public visible product features and documented subscription information.";
    const first = await collect([page], async () => new Response(text + "<script>1</script>"));
    const same = await collect([page], async () => new Response(text + "<script>2</script>"), { state: first.state }); assert.equal(same.report.candidates.length, 0);
    const changed = await collect([page], async () => new Response(text + " New visible feature"), { state: same.state });
    const later = await collect([page], async () => new Response(null, { status: 304 }), { state: changed.state, now: new Date("2026-11-07T00:00:00Z") });
    assert.equal(later.report.candidates.length, 0); assert.equal(later.state.sources.page.items[0].observedAt, NOW.toISOString());
    const shell = await collect([page], async () => new Response('<html><script>big application</script><body>Please enable JavaScript to view the application.</body></html>'));
    assert.equal(shell.report.status, "failed"); assert.ok(!shell.state.sources.page);
  });
  await test("源失败隔离且保留旧缓存，缓存候选标明来源陈旧；所有失败不宣称成功", async () => {
    const baseline = await collect([source()], async () => new Response(rss(itemXML("Coding plan launch", "https://new.example.com/a"))));
    const failed = await collect([source()], async () => new Response("error", { status: 503 }), { state: baseline.state });
    assert.equal(failed.report.status, "failed"); assert.equal(failed.report.sources[0].cacheStale, true); assert.equal(failed.report.candidates.length, 1); assert.deepEqual(failed.state.sources, baseline.state.sources);
    assert.equal(failed.state.health.one.lastSuccess, NOW.toISOString()); assert.equal(failed.state.health.one.consecutiveFailures, 1);
    const mixed = await collect([source("good"), source("bad")], async (url) => String(url).endsWith("good") ? new Response(rss()) : new Response("error", { status: 500 }));
    assert.equal(mixed.report.status, "partial"); assert.equal(mixed.report.stats.sourcesSucceeded, 1); assert.equal(mixed.report.stats.sourcesFailed, 1);
    const empty = await collectNews({ config: config(), now: NOW }); assert.equal(empty.report.status, "failed"); assert.match(empty.report.errors[0].message, /没有配置/);
  });
  await test("响应body与Content-Length均受2MiB限制，HTML错当feed显式报错", async () => {
    const big = async () => new Response("x", { headers: { "content-length": String(MAX_BYTES + 1) } });
    await assert.rejects(fetchSource(source().url, { fetcher: big, resolver }), /超过 2 MiB/);
    await assert.rejects(fetchSource(source().url, { fetcher: async () => new Response("x".repeat(MAX_BYTES + 1)), resolver }), /超过 2 MiB/);
    const broken = await collect([source()], async () => new Response('<html>Not a feed</html>')); assert.equal(broken.report.status, "failed");
  });
  await test("来源声明不认识的字符集时按UTF-8解码，不让整个来源失败", async () => {
    const odd = await fetchSource(source().url, { resolver, fetcher: async () => new Response("<rss>编程套餐</rss>", { headers: { "content-type": "application/rss+xml; charset=utf8mb4" } }) });
    assert.equal(odd.text, "<rss>编程套餐</rss>");
    const latin = await fetchSource(source().url, { resolver, fetcher: async () => new Response(Buffer.from([0x63, 0x61, 0x66, 0xe9]), { headers: { "content-type": "text/plain; charset=iso-8859-1" } }) });
    assert.equal(latin.text, "café", "TextDecoder 认识的编码仍按声明解码");
  });
  await test("HTTPS/DNS/私有IPv4与IPv6 guard，注入resolver不能绕过fake/private IP", async () => {
    for (const url of ["http://news.example.com/rss", "https://localhost/rss", "https://127.1/rss", "https://[::1]/rss", "https://[::ffff:127.0.0.1]/rss", "https://10.0.0.1/rss"]) await assert.rejects(validateSourceURL(url, resolver));
    for (const address of ["192.168.1.1", "198.18.0.1", "100.64.0.1", "169.254.169.254", "2001:db8::1", "fc00::1", "fe80::1"]) { assert.equal(publicAddress(address), false); await assert.rejects(validateSourceURL(source().url, async () => [{ address }])); }
    await assert.rejects(validateSourceURL(source().url, async () => [{ address: "8.8.8.8" }, { address: "10.0.0.1" }]), { code: "ERR_SOURCE_NON_PUBLIC_DNS" });
    assert.equal(publicAddress("2606:4700:4700::1111"), true); assert.equal(publicAddress("::ffff:8.8.8.8"), true); assert.doesNotThrow(() => publicURL(source().url, true));
  });
  await test("默认连接只使用已校验地址，重定向逐跳重钉，压缩正文按明文解码", async () => {
    const calls = [];
    /** @type {any} */
    const transport = (/** @type {any} */ options, /** @type {any} */ callback) => {
      calls.push(options);
      const response = /** @type {any} */ (new EventEmitter());
      const request = /** @type {any} */ (new EventEmitter());
      request.end = () => {
        const hop = calls.length;
        if (hop === 1) {
          response.statusCode = 302;
          response.headers = { location: "https://cdn.example.com/feed" };
          callback(response);
          response.emit("end");
          return;
        }
        response.statusCode = 200;
        response.headers = { "content-type": "text/plain; charset=utf-8", "content-encoding": "gzip" };
        callback(response);
        response.emit("data", zlib.gzipSync(Buffer.from("pinned-ok")));
        response.emit("end");
      };
      return request;
    };
    const addresses = { "news.example.com": "1.1.1.1", "cdn.example.com": "8.8.8.8" };
    const result = await fetchSource("https://news.example.com/rss", {
      resolver: async (hostname) => [{ address: addresses[hostname] }],
      transport,
    });
    assert.equal(result.text, "pinned-ok");
    assert.equal(calls.length, 2);
    for (const [index, host] of [["news.example.com", "1.1.1.1"], ["cdn.example.com", "8.8.8.8"]].entries()) {
      const lookup = calls[index].lookup;
      await new Promise((resolve, reject) => lookup(host[0], { all: true }, (error, records) => error ? reject(error) : resolve(assert.deepEqual(records, [{ address: host[1], family: 4 }]))));
      await new Promise((resolve) => lookup("evil.example", { all: true }, (error) => { assert.ok(error); resolve(); }));
    }
    let connected = 0;
    await assert.rejects(fetchSource("https://news.example.com/rss", {
      resolver: async (hostname) => hostname === "news.example.com" ? [{ address: "1.1.1.1" }] : [{ address: "10.1.0.1" }],
      transport: (/** @type {any} */ _options, /** @type {any} */ callback) => {
        connected++;
        const response = /** @type {any} */ (new EventEmitter()), request = /** @type {any} */ (new EventEmitter());
        request.end = () => {
          response.statusCode = 302;
          response.headers = { location: "https://intranet.example/secret" };
          callback(response);
          response.emit("end");
        };
        return request;
      },
    }), /非公开|私有/);
    assert.equal(connected, 1);
    const lookup = pinnedLookup("news.example.com", [{ address: "1.1.1.1" }]);
    await new Promise((resolve, reject) => lookup("news.example.com", { family: 6, all: true }, (error) => error ? resolve() : reject(new Error("IPv6 不应返回 IPv4"))));
  });
  await test("默认连接收到 304 / 204 时按无正文响应返回，异常立即失败而不等到超时", async () => {
    /** @param {number} status @param {Record<string,string>} headers */
    const reply = (status, headers) => /** @type {any} */ ((/** @type {any} */ _options, /** @type {any} */ callback) => {
      const response = /** @type {any} */ (new EventEmitter()), request = /** @type {any} */ (new EventEmitter());
      request.end = () => {
        response.statusCode = status;
        response.headers = headers;
        callback(response);
        response.emit("end");
      };
      return request;
    });
    const pinned = async () => [{ address: "1.1.1.1" }];
    const started = Date.now();
    /* 条件请求命中缓存：304 带 ETag，部分服务器还会带 Content-Encoding 头而没有正文。 */
    const cached = await fetchSource("https://news.example.com/rss", { resolver: pinned, transport: reply(304, { etag: '"v1"', "content-encoding": "gzip" }), headers: { "if-none-match": '"v1"' }, timeoutMs: 2000 });
    assert.equal(cached.response.status, 304);
    assert.equal(cached.response.headers.get("etag"), '"v1"');
    assert.equal(cached.text, "");
    const empty = await fetchSource("https://news.example.com/rss", { resolver: pinned, transport: reply(204, {}), timeoutMs: 2000 });
    assert.equal(empty.response.status, 204);
    assert.equal(empty.text, "");
    /* 构造响应时出错（这里是非法响应头）直接失败，不变成未处理的 rejection。 */
    await assert.rejects(fetchSource("https://news.example.com/rss", { resolver: pinned, transport: reply(200, { "x-bad": "a\nb" }), timeoutMs: 2000 }), TypeError);
    assert.ok(Date.now() - started < 1500, "三次请求都立即结束，不靠超时");
  });
  await test("损坏 inbox 被隔离且不改有效队列", () => fixture(async (root) => {
    const news = path.join(root, "data/audit/news");
    fs.mkdirSync(news, { recursive: true });
    fs.writeFileSync(path.join(news, "inbox.json"), "{broken");
    fs.writeFileSync(path.join(news, "state.json"), "{\"schemaVersion\":1}\n");
    const quarantined = quarantineCorruptInbox(news);
    assert.ok(quarantined && quarantined.includes("news-corrupt"));
    assert.equal(fs.existsSync(path.join(news, "inbox.json")), false);
    assert.equal(fs.readFileSync(quarantined, "utf8"), "{broken");
    assert.equal(fs.readFileSync(path.join(news, "state.json"), "utf8"), "{\"schemaVersion\":1}\n");
    const valid = { schemaVersion: 1, updatedAt: NOW.toISOString(), windowDays: 14, items: [], stats: { total: 0, pending: 0, accepted: 0, rejected: 0, deferred: 0, needsReReview: 0, awaitingReview: 0, agedBacklog: 0, unknownVendorCandidates: 0 } };
    fs.writeFileSync(path.join(news, "inbox.json"), JSON.stringify(valid));
    assert.equal(quarantineCorruptInbox(news), null);
    assert.equal(fs.existsSync(path.join(news, "inbox.json")), true);
  }));
  await test("资讯缓存恢复键只使用完整 ref 哈希前缀", () => {
    const workflow = fs.readFileSync(path.join(__dirname, "../../.github/workflows/news-collect.yml"), "utf8");
    assert.match(workflow, /news-inbox-v2-/);
    assert.doesNotMatch(workflow, /news-inbox-\$\{\{ github\.ref_name \}\}/);
    assert.match(workflow, /quarantineCorruptInbox/);
    assert.match(workflow, /actions\/caches/);
  });
  await test("重定向逐跳公开DNS校验，拒绝私有目标且不调用fetch，合法相对跳转保留base", async () => {
    let calls = 0;
    await assert.rejects(fetchSource(source().url, { resolver, fetcher: async () => { calls++; return new Response(null, { status: 302, headers: { location: "https://127.0.0.1/secret" } }); } }), /私有|本地/);
    assert.equal(calls, 1);
    const fetched = await fetchSource(source().url, { resolver, fetcher: async (url) => String(url).endsWith("one") ? new Response(null, { status: 301, headers: { location: "/feeds/latest" } }) : new Response(rss()) });
    assert.equal(fetched.finalURL, "https://news.example.com/feeds/latest");
  });
  await test("单次 GET 超时后重新抓取；持续超时只记录一次来源失败", async () => {
    let attempts = 0;
    const never = () => new Promise(() => {});
    const recovered = await collect([source()], () => ++attempts === 1 ? never() : Promise.resolve(new Response(rss())), { timeoutMs: 30 });
    assert.equal(attempts, 2);
    assert.equal(recovered.report.sources[0].status, "ok");
    attempts = 0;
    const failed = await collect([source()], () => { attempts++; return never(); }, { timeoutMs: 30 });
    assert.equal(attempts, 2);
    assert.equal(failed.report.sources[0].consecutiveFailures, 1);
    assert.match(failed.report.sources[0].error, /超时/);
  });
  await test("空消息的多地址错误保留原因，临时失败一次重试，证书错误不重试", async () => {
    const reset = Object.assign(new Error(), { code: "ECONNRESET" });
    const cert = Object.assign(new Error(), { code: "CERT_HAS_EXPIRED" });
    for (const failures of [[reset], [reset, cert]]) {
      let calls = 0;
      const { report, state } = await collect([source()], async () => {
        calls++;
        throw new AggregateError(failures, "");
      });
      assert.equal(calls, failures.includes(cert) ? 1 : 2);
      assert.equal(report.errors[0].message, failures.map(item => item.code).join(", "));
      assert.equal(state.health.one.error, report.errors[0].message);
      assert.equal(state.health.one.lastSuccess, null);
    }
  });
  await test("15s总超时边界覆盖DNS/fetch/body（离线注入短期限）", async () => {
    const never = () => new Promise(() => {});
    await assert.rejects(fetchSource(source().url, { resolver: never, fetcher: async () => new Response("x"), timeoutMs: 10 }), /超时/);
    await assert.rejects(fetchSource(source().url, { resolver, fetcher: never, timeoutMs: 10 }), /超时/);
    await assert.rejects(fetchSource(source().url, { resolver, fetcher: async () => new Response(new ReadableStream({ pull: never })), timeoutMs: 10 }), /超时/);
  });
  await test("多个独立来源抓取并发最多3且报告顺序稳定", async () => {
    let active = 0, maximum = 0;
    const sources = Array.from({ length: 8 }, (_value, index) => source("source" + index));
    const { report } = await collect(sources, async () => { active++; maximum = Math.max(maximum, active); await new Promise((resolve) => setTimeout(resolve, 5)); active--; return new Response(rss()); });
    assert.equal(maximum, 3); assert.equal(report.sources.length, 8); assert.deepEqual(report.sources.map((value) => value.id), sources.map((value) => value.id));
  });
  await test("本地VM发现PLANS/API_PRICES/PAYG_REFERENCES厂商，导入缩短摘要且不修改data.js", () => fixture(async (root, write) => {
    assert.equal(readKnownVendors(root).length, 3);
    const data = fs.readFileSync(path.join(root, "data/sources/data.js"));
    write("import.json", JSON.stringify([{ title: "Fresh code assistant", url: "https://api-only.example.com/news", summary: "x".repeat(800) }, { title: "Unknown coding plan", url: "https://new.example.com/import", publishedAt: "bad-date" }]));
    const report = await runCollection({ workspace: root, now: NOW, resolver, fetcher: async () => new Response(rss()), importPath: "import.json" });
    assert.equal(report.status, "ok"); assert.equal(report.candidates.length, 2); assert.equal(report.stats.knownVendor, 1); assert.equal(report.stats.vendorReviewCandidates, 1);
    assert.equal(report.candidates.find((value) => value.url.includes("api-only")).summary.length, 360);
    assert.deepEqual(fs.readFileSync(path.join(root, "data/sources/data.js")), data);
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, "data/audit/news/latest.json"), "utf8")).checkedAt, NOW.toISOString());
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, "data/audit/news/state.json"), "utf8")).schemaVersion, 1);
  }));
  await test("CLI导入无效记录/源失败非零但写可用报告，导入链接不执行远端内容", () => fixture(async (root, write) => {
    write("import.json", JSON.stringify([{ title: "New coding plan", url: "https://new.example.com/import" }, { title: "Coding plan bad", url: "javascript:alert(1)" }]));
    const code = await main(["--import", "import.json"], { workspace: root, now: NOW, resolver, fetcher: async () => new Response("down", { status: 503 }) });
    assert.equal(code, 1);
    const report = JSON.parse(fs.readFileSync(path.join(root, "data/audit/news/latest.json"), "utf8")); assert.equal(report.status, "failed"); assert.equal(report.candidates.length, 1); assert.equal(report.errors.length, 2);
    const data = fs.readFileSync(path.join(root, "data/sources/data.js")); assert.match(data.toString(), /^const PLANS=/);
  }));
  await test("损坏缓存保留原始文件且报告输入错误，不假装重建缓存成功", () => fixture(async (root, write) => {
    write("data/audit/news/state.json", "broken state");
    const report = await runCollection({ workspace: root, now: NOW, resolver, fetcher: async () => new Response(rss()) });
    assert.equal(report.status, "partial"); assert.ok(report.errors.some((error) => error.sourceId === "state")); assert.equal(fs.readFileSync(path.join(root, "data/audit/news/state.json"), "utf8"), "broken state");
  }));
  await test("第二个输出替换失败回滚报告/缓存原字节，清理暂存文件", () => fixture(async (root, write) => {
    const reportFile = path.join(root, "data/audit/news/latest.json"), stateFile = path.join(root, "data/audit/news/state.json");
    write("data/audit/news/latest.json", '{"old":"report"}'); write("data/audit/news/state.json", JSON.stringify({ schemaVersion: 1, sources: {} }));
    const beforeReport = fs.readFileSync(reportFile), beforeState = fs.readFileSync(stateFile);
    await assert.rejects(runCollection({ workspace: root, now: NOW, resolver, fetcher: async () => new Response(rss()), rename: (from, to) => { if (to === stateFile && path.basename(from) === "next") throw new Error("injected replace failure"); fs.renameSync(from, to); } }), /injected/);
    assert.deepEqual(fs.readFileSync(reportFile), beforeReport); assert.deepEqual(fs.readFileSync(stateFile), beforeState);
    assert.deepEqual(fs.readdirSync(path.dirname(reportFile)).sort(), ["latest.json", "state.json"]);
  }));
  await test("首次创建报告后缓存替换失败删除新报告，危险output不能覆盖数据/配置/导入/链接", () => fixture(async (root, write) => {
    const stateFile = path.join(root, "data/audit/news/state.json"), data = fs.readFileSync(path.join(root, "data/sources/data.js"));
    await assert.rejects(runCollection({ workspace: root, now: NOW, resolver, fetcher: async () => new Response(rss()), rename: (from, to) => { if (to === stateFile) throw new Error("injected new failure"); fs.renameSync(from, to); } }), /injected/);
    assert.deepEqual(fs.readdirSync(path.dirname(stateFile)), []);
    const forbidden = ["data/sources/data.js", "data/config/news-sources.json", "README.md", "data/audit/else.json", "data/audit/news/../../data/sources/data.js", "data/audit/news/state.json"];
    for (const outputPath of forbidden) await assert.rejects(runCollection({ workspace: root, outputPath }), /输出/);
    write("data/audit/news/input.json", "[]"); await assert.rejects(runCollection({ workspace: root, outputPath: "data/audit/news/input.json", importPath: "data/audit/news/input.json" }), /输入/);
    fs.mkdirSync(path.join(root, "elsewhere")); fs.symlinkSync(path.join(root, "elsewhere"), path.join(root, "data/audit/news/linked"), "junction");
    await assert.rejects(runCollection({ workspace: root, outputPath: "data/audit/news/linked/report.json" }), /符号链接/);
    fs.unlinkSync(path.join(root, "data/audit/news/linked"));
    assert.deepEqual(fs.readFileSync(path.join(root, "data/sources/data.js")), data);
  }));
  await test("CLI选项校验和--help保持只读", async () => {
    assert.deepEqual(parseArguments(["--days", "7", "--config", "custom.json", "--output", "data/audit/news/custom.json"]), { days: 7, configPath: "custom.json", outputPath: "data/audit/news/custom.json" });
    for (const args of [["--days", "0"], ["--days", "1.5"], ["--days", "366"], ["--config"], ["--oops"]]) assert.throws(() => parseArguments(args));
    assert.equal(await main(["--help"]), 0);
  });
  await test("HN numericFilters仅查窗口，最多3页合并且准确报告截断", async () => {
    const requests = [];
    const fetcher = async (raw) => {
      const url = new URL(String(raw)), page = Number(url.searchParams.get("page")); requests.push(page);
      assert.match(url.searchParams.get("numericFilters"), /created_at_i>=\d+,created_at_i<=\d+/);
      const [minimum, maximum] = url.searchParams.get("numericFilters").split(",").map((filter) => Number(filter.replace(/.*[>=]/, "")));
      assert.equal(minimum, (OCT8.getTime() - 14 * 86400000) / 1000); assert.equal(maximum, OCT8.getTime() / 1000);
      return Response.json({ nbPages: 5, hits: [{ objectID: String(page), title: "New coding agent page " + page, url: "https://new.example.com/page" + page, created_at: "2026-10-07T00:00:00Z" }] });
    };
    const result = await collect([source("hn", "hn-search", "discovery")], fetcher, { now: OCT8 });
    assert.deepEqual(requests, [0, 1, 2]); assert.equal(result.report.candidates.length, 3); assert.equal(result.report.sources[0].pagesFetched, 3); assert.equal(result.report.sources[0].truncated, true);
    const full = await collect([source("hn", "hn-search")], async () => Response.json({ hits: [], nbPages: 3 })); assert.equal(full.report.sources[0].truncated, false); assert.equal(full.report.sources[0].pagesFetched, 3);
  });
  await test("候选按规范URL永久ID保留首次发现，退出窗口/从feed消失仍积压待审", async () => {
    const first = await collect([source()], async () => new Response(rss(itemXML("New coding plan", "https://new.example.com/launch?utm_source=x#top"))), { now: OCT8 });
    const [item] = first.inbox.items;
    assert.equal(item.id, stableId("https://new.example.com/launch")); assert.equal(item.firstSeen, OCT8.toISOString()); assert.equal(item.lastSeen, OCT8.toISOString());
    const disappeared = await collect([source()], async () => new Response(rss()), { now: new Date("2026-11-08T00:00:00Z"), state: first.state, inbox: first.inbox });
    assert.equal(disappeared.report.candidates.length, 0); assert.equal(disappeared.inbox.items.length, 1); assert.equal(disappeared.inbox.items[0].lastSeen, item.lastSeen);
    assert.equal(disappeared.inbox.stats.agedBacklog, 1); assert.equal(disappeared.inbox.stats.pending, 1); assert.equal(disappeared.inbox.stats.unknownVendorCandidates, 1);
  });
  await test("已决候选重复内容不重新复核，来源合并；内容或日期变化保留已决状态并标needsReReview", async () => {
    const first = await collect([source()], async () => new Response(rss(itemXML("New coding plan", "https://new.example.com/a"))), { now: OCT8 });
    const context = { config: config(source()), knownVendors: [], plans: [], now: OCT8 };
    const input = { id: first.inbox.items[0].id, status: "accepted", reason: "官方说明值得人工入库", evidenceUrls: ["https://news.example.com/product"] };
    const accepted = applyReview(first.inbox, input, context);
    assert.equal(accepted.items[0].status, "accepted"); assert.equal(accepted.items[0].reviewHistory.length, 1);
    const repeat = await collect([source(), source("second")], async () => new Response(rss(itemXML("New coding plan", "https://new.example.com/a"))), { now: OCT8, state: first.state, inbox: accepted });
    assert.equal(repeat.inbox.items[0].sources.length, 2); assert.equal(repeat.inbox.items[0].needsReReview, false); assert.equal(repeat.inbox.items[0].reviewHistory.length, 1);
    const changed = await collect([source()], async () => new Response(rss(itemXML("New coding plan raises pricing", "https://new.example.com/a", "2026-10-07T00:00:00Z"))), { now: OCT8, state: repeat.state, inbox: repeat.inbox });
    const [updated] = changed.inbox.items; assert.equal(updated.status, "accepted"); assert.equal(updated.needsReReview, true); assert.equal(updated.revisions.length, 1);
    assert.equal(updated.reason, input.reason); assert.notEqual(updated.reviewHistory[0].contentHash, updated.contentHash);
    const reviewed = applyReview(changed.inbox, { ...input, reason: "复核修订后的官方日期和价格说明" }, context);
    assert.equal(reviewed.items[0].needsReReview, false); assert.equal(reviewed.items[0].reviewHistory.length, 2);
    assert.deepEqual(applyReview(reviewed, { ...input, reason: "复核修订后的官方日期和价格说明" }, context), reviewed);
    const dated = await collect([source()], async () => new Response(rss(itemXML(updated.title, updated.url, "2026-10-08T00:00:00Z"))), { now: OCT8, state: changed.state, inbox: reviewed });
    assert.equal(dated.inbox.items[0].needsReReview, true);
  });
  await test("已接受候选撤稿移除关键词仍重开复核，新无关键词URL不入队，重复撤稿不反复重开", async () => {
    const feed = source(), url = "https://news.example.com/launch";
    const first = await collect([feed], async () => new Response(rss(itemXML("New coding plan launch", url))), { now: OCT8 });
    const context = { config: config(feed), knownVendors: [], plans: [], now: OCT8 };
    const accepted = applyReview(first.inbox, { id: stableId(url), status: "accepted", reason: "已核对官方发布", evidenceUrls: [url] }, context);
    const withdrawal = () => new Response(rss(
      itemXML("This announcement has been withdrawn", url + "?utm_source=feed#notice", "2026-10-06", "Details of this announcement."),
      itemXML("An unrelated announcement", "https://news.example.com/unrelated", "2026-10-06", "Details of another announcement.")
    ));
    const changed = await collect([feed], withdrawal, { now: new Date("2026-10-09T00:00:00Z"), state: first.state, inbox: accepted });
    const [item] = changed.inbox.items;
    assert.equal(changed.report.candidates.length, 1); assert.equal(changed.report.sources[0].candidatesEligible, 1); assert.equal(changed.inbox.items.length, 1);
    assert.equal(item.title, "This announcement has been withdrawn"); assert.equal(item.status, "accepted"); assert.equal(item.needsReReview, true);
    assert.equal(item.revisions.length, 1); assert.equal(item.revisions[0].title, "New coding plan launch"); assert.equal(item.reviewHistory.length, 1);
    const triage = triageData(changed.inbox, { now: new Date("2026-10-09T00:00:00Z") });
    assert.equal(triage.awaitingPublication.length, 0); assert.deepEqual(triage.needsReReview.map((candidate) => candidate.id), [item.id]);
    const repeated = await collect([feed], withdrawal, { now: new Date("2026-10-10T00:00:00Z"), state: changed.state, inbox: changed.inbox });
    assert.equal(repeated.inbox.items[0].needsReReview, true); assert.equal(repeated.inbox.items[0].revisions.length, 1);
    const reviewed = applyReview(repeated.inbox, { id: item.id, status: "rejected", reason: "已确认撤稿，不再入库" }, { ...context, now: new Date("2026-10-10T00:00:00Z") });
    const checked = await collect([feed], withdrawal, { now: new Date("2026-10-11T00:00:00Z"), state: repeated.state, inbox: reviewed });
    assert.equal(checked.inbox.items[0].status, "rejected"); assert.equal(checked.inbox.items[0].needsReReview, false);
    assert.equal(checked.inbox.items[0].revisions.length, 1); assert.equal(checked.inbox.items[0].reviewHistory.length, 2);
  });
  await test("多来源撤稿无关键词时仍按逐源修订，失败恢复和副本移出窗口不伪造新修订", async () => {
    const official = source("official"), mirror = source("mirror", "rss", "discovery"), sources = [official, mirror], url = "https://news.example.com/launch";
    const original = () => new Response(rss(itemXML("New coding plan launch", url, "2026-10-06")));
    const first = await collect(sources, original, { now: OCT8 });
    const context = { config: config(...sources), knownVendors: [], plans: [], now: OCT8 };
    const accepted = applyReview(first.inbox, { id: stableId(url), status: "accepted", reason: "已核对官方发布", evidenceUrls: [url] }, context);
    const fetcher = (down = false) => async (raw) => String(raw).startsWith(official.url)
      ? down ? new Response("down", { status: 503 }) : new Response(rss(itemXML("This announcement has been withdrawn", url, "2026-10-08")))
      : original();
    const changed = await collect(sources, fetcher(), { now: new Date("2026-10-09T00:00:00Z"), state: first.state, inbox: accepted });
    assert.equal(changed.inbox.items[0].title, "This announcement has been withdrawn"); assert.equal(changed.inbox.items[0].needsReReview, true);
    assert.deepEqual(changed.inbox.items[0].revisions.map((revision) => [revision.sourceId, revision.change]), [["official", "updated"]]);
    const reviewed = applyReview(changed.inbox, { id: stableId(url), status: "rejected", reason: "已复核官方撤稿" }, { ...context, now: new Date("2026-10-09T00:00:00Z") });
    let run = { ...changed, inbox: reviewed };
    for (const down of [true, false]) {
      run = await collect(sources, fetcher(down), { now: new Date("2026-10-10T00:00:00Z"), days: 3, state: run.state, inbox: run.inbox });
      assert.deepEqual(run.report.candidates[0].sources.map((ref) => ref.id), ["official"]);
      assert.equal(run.inbox.items[0].title, "This announcement has been withdrawn"); assert.equal(run.inbox.items[0].needsReReview, false);
      assert.equal(run.inbox.items[0].revisions.length, 1); assert.equal(run.inbox.items[0].variants.length, 2);
      assert.equal(run.report.sources[0].cacheStale || false, down); assert.equal(run.report.sources[1].candidatesEligible, 0);
    }
    const aged = await collect(sources, fetcher(), { now: new Date("2026-10-20T00:00:00Z"), days: 3, state: run.state, inbox: run.inbox });
    assert.equal(aged.report.candidates.length, 0); assert.ok(aged.inbox.items[0].outsideWindow); assert.equal(aged.inbox.items[0].needsReReview, false);
    assert.equal(aged.inbox.items[0].revisions.length, 1); assert.equal(aged.inbox.items[0].lastSeen, run.inbox.items[0].lastSeen);
  });
  await test("已跟踪旧公告超出窗口后的撤回仍更新队列，新旧候选窗口与未来日期限制不变", async () => {
    const feed = source(), url = "https://news.example.com/old-announcement", originalDate = "2026-10-06";
    const first = await collect([feed], async () => new Response(rss(itemXML("New coding plan launch", url, originalDate))), { now: OCT8 });
    const context = { config: config(feed), knownVendors: [], plans: [], now: OCT8 };
    const accepted = applyReview(first.inbox, { id: stableId(url), status: "accepted", reason: "已核对官方发布", evidenceUrls: [url] }, context);
    const now = new Date("2026-10-26T00:00:00Z");
    const withdrawn = () => new Response(rss(
      itemXML("This announcement has been withdrawn", url, originalDate, "The previous offer is no longer available."),
      itemXML("New coding plan but old announcement", "https://news.example.com/untracked-old", originalDate),
      itemXML("New coding plan future announcement", "https://news.example.com/untracked-future", "2026-10-29"),
      itemXML("New coding plan current announcement", "https://news.example.com/current", "2026-10-25")
    ));
    const changed = await collect([feed], withdrawn, { now, state: first.state, inbox: accepted });
    assert.equal(changed.report.sources[0].itemsFetched, 4);
    assert.deepEqual(changed.report.candidates.map((item) => item.url), ["https://news.example.com/current"]);
    assert.equal(changed.report.sources[0].candidatesEligible, 1);
    assert.equal(changed.inbox.items.length, 2);
    const item = changed.inbox.items.find((entry) => entry.id === stableId(url));
    assert.equal(item.title, "This announcement has been withdrawn");
    assert.equal(item.publishedAt, originalDate + "T00:00:00.000Z");
    assert.equal(item.status, "accepted"); assert.equal(item.needsReReview, true); assert.equal(item.outsideWindow, true);
    assert.equal(item.revisions.length, 1); assert.equal(item.reviewHistory.length, 1); assert.equal(item.lastSeen, now.toISOString());
    const reviewed = applyReview(changed.inbox, { id: item.id, status: "rejected", reason: "已确认撤回" }, { ...context, now });
    const repeat = await collect([feed], withdrawn, { now: new Date("2026-10-27T00:00:00Z"), state: changed.state, inbox: reviewed });
    const unchanged = repeat.inbox.items.find((entry) => entry.id === item.id);
    assert.equal(unchanged.needsReReview, false); assert.equal(unchanged.revisions.length, 1); assert.equal(unchanged.lastSeen, item.lastSeen);
    const future = await collect([feed], async () => new Response(rss(itemXML("Another correction to this announcement", url, "2026-10-29"))), {
      now: new Date("2026-10-28T00:00:00Z"), state: repeat.state, inbox: repeat.inbox,
    });
    const stillReviewed = future.inbox.items.find((entry) => entry.id === item.id);
    assert.equal(future.report.candidates.length, 0);
    assert.deepEqual(stillReviewed, unchanged);
  });
  await test("所有人工状态流转留历史，严格官方证据/理由/计划ID，未知新厂商可空planIds", async () => {
    const first = await collect([source("discovery", "rss", "discovery")], async () => new Response(rss(itemXML("Unknown code assistant", "https://fresh.example.com/launch"))), { now: OCT8 });
    const id = first.inbox.items[0].id, context = { config: config(source("discovery", "rss", "discovery")), knownVendors: [{ vendor: "Existing", domains: ["existing.example.com"] }], plans: [{ id: "plan-existing", vendor: "Existing", url: "https://existing.example.com/pricing" }], now: OCT8 };
    const decision = { id, status: "accepted", reason: "已人工确认新厂商官网", evidenceUrls: ["https://fresh.example.com/pricing"] };
    assert.throws(() => applyReview(first.inbox, decision, context), /official-domain/);
    for (const override of [{ reason: " " }, { evidenceUrls: [] }, { evidenceUrls: ["http://fresh.example.com"] }, { evidenceUrls: ["https://127.0.0.1"] }, { planIds: ["missing-plan"] }, { officialDomains: ["github.com"] }, { officialDomains: ["co.uk"] }]) assert.throws(() => applyReview(first.inbox, { ...decision, officialDomains: ["fresh.example.com"], ...override }, context));
    let current = applyReview(first.inbox, { ...decision, officialDomains: ["fresh.example.com"] }, context);
    assert.deepEqual(current.items[0].planIds, []); assert.deepEqual(current.items[0].officialDomains, ["fresh.example.com"]);
    for (const status of ["rejected", "deferred", "pending"]) current = applyReview(current, { id, status, reason: "人工处理为 " + status }, context);
    assert.equal(current.items[0].reviewHistory.length, 4); assert.equal(current.items[0].status, "pending");
    current = applyReview(current, { id, status: "accepted", reason: "现有计划官方依据", planIds: ["plan-existing"], evidenceUrls: ["https://existing.example.com/pricing"] }, context);
    assert.deepEqual(current.items[0].planIds, ["plan-existing"]);
    const triage = triageData(current, { now: OCT8 }); assert.equal(triage.purpose, "manual-review-only"); assert.ok(triage.workflow.some((line) => line.includes("不改价")));
  });
  await test("官方证据按完整主机匹配：企业大域下的社区子域、未声明子域与社区栏目不能冒充官方证据", async () => {
    const first = await collect([source("discovery", "rss", "discovery")], async () => new Response(rss(itemXML("Unknown coding plan update", "https://fresh.example.com/update"))), { now: OCT8 });
    const id = first.inbox.items[0].id;
    const context = { config: config(source("discovery", "rss", "discovery")), now: OCT8,
      knownVendors: [{ vendor: "阿里云", domains: ["aliyun.com", "help.aliyun.com"] }, { vendor: "华为云", domains: ["huaweicloud.com"] }, { vendor: "腾讯云", domains: ["cloud.tencent.com"] }],
      plans: [{ id: "plan-ali", vendor: "阿里云", url: "https://www.aliyun.com/product/lingma" }, { id: "plan-hw", vendor: "华为云", url: "https://www.huaweicloud.com/product/codearts.html" }, { id: "plan-tx", vendor: "腾讯云", url: "https://cloud.tencent.com/product/tokenhub" }] };
    const review = (planId, url, officialDomains = []) => applyReview(first.inbox, { id, status: "accepted", reason: "已核对官方页面", planIds: [planId], evidenceUrls: [url], officialDomains }, context);
    for (const [planId, url] of [["plan-ali", "https://developer.aliyun.com/article/123"], ["plan-hw", "https://bbs.huaweicloud.com/forum/thread-1"], ["plan-tx", "https://cloud.tencent.com/developer/article/123"], ["plan-tx", "https://cloud.tencent.com/Develop%65r/article/1"], ["plan-ali", "https://lingma.aliyun.com/pricing"]]) assert.throws(() => review(planId, url), /官方/, url);
    assert.throws(() => review("plan-ali", "https://developer.aliyun.com/article/123", ["developer.aliyun.com"]), /社区/);
    assert.throws(() => review("plan-hw", "https://docs.support.huaweicloud.com/price", ["support.huaweicloud.com"]), /完整主机/);
    for (const [planId, url] of [["plan-ali", "https://www.aliyun.com/product/lingma"], ["plan-ali", "https://help.aliyun.com/zh/lingma/"], ["plan-hw", "https://huaweicloud.com/pricing"], ["plan-tx", "https://cloud.tencent.com/document/product/1"], ["plan-tx", "https://cloud.tencent.com/developers-guide"]]) assert.doesNotThrow(() => review(planId, url), url);
    assert.equal(review("plan-hw", "https://support.huaweicloud.com/codearts/price.html", ["support.huaweicloud.com"]).items[0].status, "accepted");
  });
  await test("来源失败不更新候选lastSeen，连续失败持久记录，恢复后清零；旧缓存字节内容保留", async () => {
    const first = await collect([source()], async () => new Response(rss(itemXML("Coding plan launch", "https://new.example.com/a"))), { now: OCT8 });
    const fail1 = await collect([source()], async () => new Response("down", { status: 503 }), { state: first.state, inbox: first.inbox, now: new Date("2026-10-09T00:00:00Z") });
    const fail2 = await collect([source()], async () => new Response("down", { status: 503 }), { state: fail1.state, inbox: fail1.inbox, now: new Date("2026-10-10T00:00:00Z") });
    assert.deepEqual(fail2.state.sources, first.state.sources); assert.equal(fail2.inbox.items[0].lastSeen, OCT8.toISOString()); assert.equal(fail2.inbox.items[0].needsReReview, false);
    assert.equal(fail2.health.sources[0].consecutiveFailures, 2); assert.equal(fail2.health.sources[0].lastSuccess, OCT8.toISOString()); assert.equal(fail2.health.sources[0].freshness, "stale");
    const recovered = await collect([source()], async () => new Response(null, { status: 304 }), { state: fail2.state, inbox: fail2.inbox, now: new Date("2026-10-11T00:00:00Z") });
    assert.equal(recovered.health.sources[0].consecutiveFailures, 0); assert.equal(recovered.health.sources[0].lastSuccess, "2026-10-11T00:00:00.000Z");
  });
  await test("日常pending筛选持续列出accepted未发布，正式URL归一匹配且修订仍先待复核", async () => {
    const urls = ["awaiting", "published", "revised", "rejected"].map((name) => "https://news.example.com/" + name);
    const first = await collect([source()], async () => new Response(rss(...urls.map((url) => itemXML("Coding plan launch", url)))), { now: OCT8 });
    const context = { config: config(source()), knownVendors: [], plans: [], now: OCT8 };
    let inbox = first.inbox;
    for (const item of first.inbox.items) inbox = applyReview(inbox, { id: item.id, status: item.url === urls[3] ? "rejected" : "accepted",
      reason: "人工核对候选", evidenceUrls: ["https://news.example.com/pricing"] }, context);
    const revised = await collect([source()], async () => new Response(rss(itemXML("Coding plan revised pricing", urls[2]))), { now: OCT8, state: first.state, inbox });
    const saved = JSON.stringify(revised.inbox);
    const publishedURLs = [urls[1] + "?utm_source=formal#top", urls[2], "https://news.example.com/pricing"];
    const options = { ...reviewArguments(["list"]), now: OCT8, publishedURLs };
    const triage = triageData(revised.inbox, options);
    assert.equal(triage.candidates.length, 0);
    assert.deepEqual(triage.awaitingPublication.map((item) => item.url), [urls[0]]);
    assert.equal(triage.awaitingPublication[0].status, "accepted");
    assert.equal(triage.awaitingPublication[0].publication, "awaiting-publication");
    assert.deepEqual(triage.awaitingPublication[0].evidencePublicationMatches, ["https://news.example.com/pricing"]);
    assert.deepEqual(triage.needsReReview.map((item) => item.url), [urls[2]]);
    assert.equal(triage.needsReReview[0].status, "accepted");
    const all = triageData(revised.inbox, { status: "all", now: OCT8, publishedURLs });
    assert.equal(all.candidates.find((item) => item.url === urls[1]).publication, "published");
    const nextInspection = triageData(revised.inbox, { ...options, now: new Date("2026-11-08T00:00:00Z") });
    assert.deepEqual(nextInspection.awaitingPublication.map((item) => item.id), triage.awaitingPublication.map((item) => item.id));
    const published = triageData(revised.inbox, { ...options, publishedURLs: [...publishedURLs, urls[0]] });
    assert.equal(published.awaitingPublication.length, 0); assert.equal(published.needsReReview.length, 1);
    assert.equal(JSON.stringify(revised.inbox), saved);
  });
  await test("过期page baseline与停用来源不伪称新鲜，304保留原基线日期", async () => {
    const page = source("page", "page"), text = "The official product has long visible feature documentation and subscription information.";
    const first = await collect([page], async () => new Response(text), { now: OCT8 });
    const later = await collect([page], async () => new Response(null, { status: 304 }), { state: first.state, now: new Date("2026-11-08T00:00:00Z") });
    assert.equal(later.report.sources[0].baselineAt, OCT8.toISOString()); assert.equal(later.report.sources[0].baselineExpired, true); assert.equal(later.health.sources[0].freshness, "baseline-aged");
    const disabled = await collect([source("new")], async () => new Response(rss()), { state: later.state, now: new Date("2026-11-09T00:00:00Z") });
    const old = disabled.health.sources.find((health) => health.id === "page"); assert.equal(old.enabled, false); assert.equal(old.checkedAt, "2026-11-08T00:00:00.000Z");
  });
  await test("同URL多源按固定优先级展示，陈旧缓存不掩盖其他来源修订，重复失败不让已复核修订反复重开", async () => {
    const sources = [source("old"), source("fresh")], url = "https://new.example.com/same";
    const knownVendors = [{ vendor: "Existing", domains: ["existing.example.com"] }];
    const first = await collect(sources, async () => new Response(rss(itemXML("Existing coding plan original", url))), { now: OCT8, knownVendors });
    const context = { config: config(...sources), knownVendors: [], plans: [], now: OCT8 }, decision = { id: stableId(url), status: "rejected", reason: "原内容不值得入库" };
    const reviewed = applyReview(first.inbox, decision, context);
    const nextFetcher = async (raw) => String(raw).endsWith("old") ? new Response("down", { status: 503 }) : new Response(rss(itemXML("Coding plan revised pricing", url)));
    const next = await collect(sources, nextFetcher, { now: OCT8, state: first.state, inbox: reviewed, knownVendors });
    const [item] = next.inbox.items;
    // 展示取配置靠前来源的最后已知内容，不因其本次失败改选；另一来源自身的修订照常重开复核并记录来源。
    assert.equal(next.report.candidates[0].title, "Existing coding plan original"); assert.equal(item.title, "Existing coding plan original"); assert.equal(item.needsReReview, true);
    assert.equal(item.variants.find((variant) => variant.sourceId === "fresh").title, "Coding plan revised pricing");
    assert.deepEqual(item.revisions.map((revision) => [revision.sourceId, revision.change, revision.title]), [["fresh", "updated", "Existing coding plan original"]]);
    assert.deepEqual(next.report.candidates[0].vendorMatches, [{ vendor: "Existing", match: "name" }]);
    const revised = applyReview(next.inbox, { ...decision, reason: "已复核新修订仍不入库" }, context);
    const repeat = await collect(sources, nextFetcher, { now: OCT8, state: next.state, inbox: revised, knownVendors });
    assert.equal(repeat.inbox.items[0].needsReReview, false); assert.equal(repeat.inbox.items[0].contentHash, revised.items[0].contentHash); assert.equal(repeat.inbox.items[0].reviewHistory.length, 2);
    const recovered = await collect(sources, async (raw) => new Response(rss(itemXML(String(raw).endsWith("old") ? "Existing coding plan original" : "Coding plan revised pricing", url))), { now: OCT8, state: repeat.state, inbox: repeat.inbox, knownVendors });
    assert.equal(recovered.inbox.items[0].needsReReview, false); assert.equal(recovered.inbox.items[0].revisions.length, 1);
  });
  await test("同URL的RSS与HN副本：来源失败、恢复及副本移出窗口都不重开已驳回候选，展示稳定；来源自身修订或新内容才重开", async () => {
    const url = "https://vendor.example.com/coding-plan", feed = source("feed", "rss", "discovery"), hn = source("hn", "hn-search", "discovery");
    const hnTitle = (title = "Show HN: Vendor coding plan is out") => Response.json({ nbPages: 1, hits: [{ objectID: "1", title, url, created_at: "2026-10-06T09:00:00.000Z" }] });
    const fetcher = (feedDown = false, title = undefined) => async (raw) => !String(raw).startsWith(feed.url) ? hnTitle(title)
      : feedDown ? new Response("down", { status: 503 }) : new Response(rss(itemXML("Vendor launches coding plan", url, "Mon, 05 Oct 2026 08:00:00 GMT", "Official post")));
    let run = await collect([feed, hn], fetcher(), { now: NOW });
    const context = { config: config(feed, hn), knownVendors: [], plans: [], now: NOW }, id = stableId(url);
    let inbox = applyReview(run.inbox, { id, status: "rejected", reason: "不是编程套餐" }, context);
    const shown = { title: inbox.items[0].title, contentHash: inbox.items[0].contentHash };
    assert.equal(shown.title, "Vendor launches coding plan"); assert.deepEqual(inbox.items[0].variants.map((variant) => variant.sourceId), ["feed", "hn"]);
    const steps = [{ label: "feed 暂时失败", down: true, at: "2026-10-08T00:00:00Z", days: 14 }, { label: "feed 恢复且内容未变", down: false, at: "2026-10-08T12:00:00Z", days: 14 }, { label: "feed 副本移出窗口仅剩 HN", down: false, at: "2026-10-09T00:00:00Z", days: 3 }];
    for (const { label, down, at, days } of steps) {
      run = await collect([feed, hn], fetcher(down), { now: new Date(at), days, state: run.state, inbox });
      const [item] = run.inbox.items;
      assert.equal(item.needsReReview, false, label); assert.equal(item.status, "rejected", label); assert.equal(item.revisions.length, 0, label);
      assert.equal(item.title, shown.title, label); assert.equal(item.contentHash, shown.contentHash, label);
      inbox = run.inbox;
    }
    assert.deepEqual(run.report.candidates[0].sources.map((ref) => ref.id), ["hn"]);
    run = await collect([feed, hn], fetcher(false, "Show HN: Vendor coding plan now $10"), { now: new Date("2026-10-09T06:00:00Z"), state: run.state, inbox });
    assert.equal(run.inbox.items[0].needsReReview, true); assert.deepEqual(run.inbox.items[0].revisions.map((revision) => [revision.sourceId, revision.change]), [["hn", "updated"]]);
    assert.equal(run.inbox.items[0].title, shown.title);
    inbox = applyReview(run.inbox, { id, status: "rejected", reason: "调价线索仍不入库" }, { ...context, now: new Date("2026-10-09T06:00:00Z") });
    const mirror = source("mirror", "rss", "discovery"), mirrorFetcher = (summary) => async (raw) => String(raw).startsWith(mirror.url) ? new Response(rss(itemXML("Vendor launches coding plan", url, "Mon, 05 Oct 2026 08:00:00 GMT", summary))) : fetcher(false, "Show HN: Vendor coding plan now $10")(raw);
    run = await collect([feed, hn, mirror], mirrorFetcher("Official post"), { now: new Date("2026-10-09T07:00:00Z"), state: run.state, inbox });
    assert.equal(run.inbox.items[0].needsReReview, false, "新来源内容与已知来源相同不重开"); assert.equal(run.inbox.items[0].variants.length, 3);
    const novel = await collect([feed, hn, source("other", "rss", "discovery")], async (raw) => String(raw).endsWith("other") ? new Response(rss(itemXML("Vendor coding plan adds annual billing", url))) : mirrorFetcher("Official post")(raw), { now: new Date("2026-10-09T08:00:00Z"), state: run.state, inbox: run.inbox });
    assert.equal(novel.inbox.items[0].needsReReview, true); assert.equal(novel.inbox.items[0].revisions.at(-1).change, "added");
    assert.doesNotThrow(() => validateInbox(novel.inbox));
  });
  await test("无时区pubDate统一按UTC解释，UTC与UTC+8机器得到相同发布时间与内容哈希", () => {
    const xml = rss(itemXML("Coding plan zoneless", "https://new.example.com/zoneless", "2026-10-06 10:00:00"), itemXML("Coding plan RFC", "https://new.example.com/rfc", "Mon, 05 Oct 2026 08:00:00"),
      itemXML("Coding plan offset", "https://new.example.com/offset", "Mon, 05 Oct 2026 08:00:00 +0800"), itemXML("Coding plan iso", "https://new.example.com/iso", "2026-10-06T10:00:00"));
    const script = "const { collectNews } = require(" + JSON.stringify(require.resolve("../../scripts/news/collect-news")) + ");" +
      "collectNews({ config: { schemaVersion: 1, sources: [" + JSON.stringify(source()) + "] }, now: new Date(" + JSON.stringify(NOW.toISOString()) + "), resolver: async () => [{ address: '8.8.8.8' }], fetcher: async () => new Response(" + JSON.stringify(xml) + ") })" +
      ".then(({ report, inbox }) => process.stdout.write(JSON.stringify({ offset: new Date(" + JSON.stringify(NOW.toISOString()) + ").getTimezoneOffset(), dates: Object.fromEntries(report.candidates.map((item) => [item.url, item.publishedAt])), hashes: inbox.items.map((item) => item.contentHash) })));";
    const [utc, shanghai] = ["UTC", "Asia/Shanghai"].map((zone) => {
      const child = require("node:child_process").spawnSync(process.execPath, ["-e", script], { env: { ...process.env, TZ: zone }, encoding: "utf8" });
      assert.equal(child.status, 0, child.stderr); return JSON.parse(child.stdout);
    });
    assert.equal(utc.offset, 0); assert.equal(shanghai.offset, -480);
    assert.deepEqual(shanghai.dates, utc.dates); assert.deepEqual(shanghai.hashes, utc.hashes);
    assert.deepEqual(utc.dates, { "https://new.example.com/zoneless": "2026-10-06T10:00:00.000Z", "https://new.example.com/rfc": "2026-10-05T08:00:00.000Z", "https://new.example.com/offset": "2026-10-05T00:00:00.000Z", "https://new.example.com/iso": "2026-10-06T10:00:00.000Z" });
  });
  await test("旧版无逐来源记录的已决条目升级时，内容与任一来源一致不重开，确有变化才重开", async () => {
    const url = "https://vendor.example.com/legacy", feed = source("feed", "rss", "discovery"), hn = source("hn", "hn-search", "discovery");
    const fetcher = async (raw) => String(raw).startsWith(feed.url) ? new Response(rss(itemXML("Vendor launches coding plan", url, "Mon, 05 Oct 2026 08:00:00 GMT", "Official post")))
      : Response.json({ nbPages: 1, hits: [{ objectID: "1", title: "Show HN: Vendor coding plan is out", url, created_at: "2026-10-06T09:00:00.000Z" }] });
    const first = await collect([feed, hn], fetcher, { now: NOW });
    const reviewed = applyReview(first.inbox, { id: stableId(url), status: "rejected", reason: "不是编程套餐" }, { config: config(feed, hn), knownVendors: [], plans: [], now: NOW });
    const legacy = (change) => { const inbox = structuredClone(reviewed), [item] = inbox.items; delete item.variants; change(item); item.contentHash = contentHash(item); return validateInbox(inbox); };
    // 旧合并规则在 feed 失败时取 HN 内容：升级后与 HN 来源内容一致，不重开。
    const hnShown = legacy((item) => { Object.assign(item, { title: "Show HN: Vendor coding plan is out", summary: "", kind: "hn-story", publishedAt: "2026-10-06T09:00:00.000Z", dateMeaning: "hn-post-created" }); });
    const upgraded = await collect([feed, hn], fetcher, { now: OCT8, state: first.state, inbox: hnShown });
    assert.equal(upgraded.inbox.items[0].needsReReview, false); assert.equal(upgraded.inbox.items[0].variants.length, 2); assert.equal(upgraded.inbox.items[0].title, "Vendor launches coding plan");
    const changed = await collect([feed, hn], fetcher, { now: OCT8, state: first.state, inbox: legacy((item) => { item.title = "Vendor coding plan (older wording)"; }) });
    assert.equal(changed.inbox.items[0].needsReReview, true); assert.equal(changed.inbox.items[0].revisions[0].title, "Vendor coding plan (older wording)");
  });
  await test("HN后续分页失败不替换旧缓存或丢候选，显式失败并记健康错误", async () => {
    const hn = source("hn", "hn-search", "discovery");
    const first = await collect([hn], async () => Response.json({ nbPages: 1, hits: [{ objectID: "old", title: "Coding agent old", url: "https://old.example.com/a", created_at: "2026-10-07T00:00:00Z" }] }), { now: OCT8 });
    const failed = await collect([hn], async (raw) => new URL(String(raw)).searchParams.get("page") === "0" ? Response.json({ nbPages: 3, hits: [] }) : new Response("down", { status: 500 }), { now: OCT8, state: first.state, inbox: first.inbox });
    assert.equal(failed.report.status, "failed"); assert.deepEqual(failed.state.sources, first.state.sources); assert.equal(failed.inbox.items.length, 1); assert.equal(failed.health.sources[0].consecutiveFailures, 1);
    const partial = await collect([hn], async raw => new URL(String(raw)).searchParams.get("page") === "0"
      ? Response.json({ nbPages: 2, hits: [{ objectID: "new", title: "Coding agent update", url: "https://new.example.com/b", created_at: "2026-10-07T00:00:00Z" }] })
      : new Response("down", { status: 500 }), { now: OCT8, state: first.state, inbox: first.inbox });
    assert.equal(partial.report.status, "partial");
    assert.equal(partial.report.candidates[0].url, "https://new.example.com/b");
    assert.equal(partial.report.sources[0].truncated, true);
    assert.deepEqual(partial.state.sources, first.state.sources);
    assert.equal(partial.inbox.items.length, 2);
  });
  await test("四输出后段替换失败报告/缓存/队列/健康全部回滚，保留人工决定", () => fixture(async (root) => {
    const options = { workspace: root, now: OCT8, resolver, fetcher: async () => new Response(rss(itemXML("Coding plan launch", "https://new.example.com/a"))) };
    await runCollection(options);
    const dir = path.join(root, "data/audit/news"), names = ["latest.json", "state.json", "inbox.json", "health.json"], before = names.map((name) => fs.readFileSync(path.join(dir, name)));
    await assert.rejects(runCollection({ ...options, now: new Date("2026-10-09T00:00:00Z"), fetcher: async () => new Response(rss(itemXML("Coding plan changes pricing", "https://new.example.com/a"))), rename: (from, to) => { if (to === path.join(dir, "health.json") && path.basename(from) === "next") throw new Error("injected health failure"); fs.renameSync(from, to); } }), /injected/);
    names.forEach((name, index) => assert.deepEqual(fs.readFileSync(path.join(dir, name)), before[index])); assert.deepEqual(fs.readdirSync(dir).sort(), names.sort());
  }));
  await test("人工review更新队列+报告回滚/幂等，不改data；triage只导出JSON候选", () => fixture(async (root) => {
    await runCollection({ workspace: root, now: OCT8, resolver, fetcher: async () => new Response(rss(itemXML("Existing coding plan launch", "https://existing.example.com/a"))) });
    const dir = path.join(root, "data/audit/news"), data = fs.readFileSync(path.join(root, "data/sources/data.js")), inbox = JSON.parse(fs.readFileSync(path.join(dir, "inbox.json"), "utf8"));
    const options = { command: "review", workspace: root, now: OCT8, id: inbox.items[0].id, status: "accepted", reason: "已有计划官方依据已核对", evidenceUrls: ["https://existing.example.com/pricing"], planIds: ["plan-existing"] };
    const original = fs.readFileSync(path.join(dir, "inbox.json")), report = fs.readFileSync(path.join(dir, "latest.json"));
    await assert.rejects(runReview({ ...options, rename: (from, to) => { if (to === path.join(dir, "latest.json") && path.basename(from) === "next") throw new Error("injected review failure"); fs.renameSync(from, to); } }), /injected/);
    assert.deepEqual(fs.readFileSync(path.join(dir, "inbox.json")), original); assert.deepEqual(fs.readFileSync(path.join(dir, "latest.json")), report);
    await runReview(options); const reviewed = fs.readFileSync(path.join(dir, "inbox.json")); await runReview(options); assert.deepEqual(fs.readFileSync(path.join(dir, "inbox.json")), reviewed);
    const exported = await runReview({ command: "triage", workspace: root, status: "accepted", now: OCT8, outputPath: "data/audit/news/triage.json" }); assert.ok("candidates" in exported); assert.equal(exported.candidates.length, 1); assert.equal(exported.candidates[0].status, "accepted");
    assert.deepEqual(fs.readFileSync(path.join(root, "data/sources/data.js")), data); assert.deepEqual(fs.readFileSync(path.join(dir, "inbox.json")), reviewed);
    await assert.rejects(runReview({ command: "triage", workspace: root, outputPath: "data/sources/data.js" }), /输出/);
    assert.equal(reviewArguments(["review", "--id", "abc", "--status", "deferred", "--reason", "later"]).command, "review");
    assert.throws(() => reviewArguments(["review", "--id", "abc"])); assert.throws(() => reviewArguments(["list", "--evidence", "https://new.example.com"]));
  }));
  await test("list/triage读取正式动态，checked核查与通用定价证据不消除待发布候选", () => fixture(async (root, write) => {
    const url = "https://existing.example.com/events/launch";
    await runCollection({ workspace: root, now: OCT8, resolver, fetcher: async () => new Response(rss(itemXML("Existing coding plan launch", url))) });
    const inboxFile = path.join(root, "data/audit/news/inbox.json"), dataFile = path.join(root, "data/sources/data.js");
    const inbox = JSON.parse(fs.readFileSync(inboxFile, "utf8")), base = fs.readFileSync(dataFile, "utf8");
    await runReview({ command: "review", workspace: root, now: OCT8, id: inbox.items[0].id, status: "accepted", reason: "官方事件值得入库",
      evidenceUrls: ["https://existing.example.com/pricing"], planIds: ["plan-existing"] });
    const savedInbox = fs.readFileSync(inboxFile);
    write("data/sources/data.js", base + "\nconst DYNAMICS = " + JSON.stringify([{ url, checked: true }, { url: "https://existing.example.com/pricing" }]) + ";");
    const checkedData = fs.readFileSync(dataFile);
    const pending = await runReview({ command: "list", workspace: root, status: "pending", now: OCT8 });
    assert.ok("candidates" in pending);
    assert.equal(pending.candidates.length, 0); assert.equal(pending.awaitingPublication.length, 1);
    assert.equal(pending.awaitingPublication[0].publication, "awaiting-publication");
    assert.deepEqual(pending.awaitingPublication[0].evidencePublicationMatches, ["https://existing.example.com/pricing"]);
    assert.deepEqual(fs.readFileSync(dataFile), checkedData); assert.deepEqual(fs.readFileSync(inboxFile), savedInbox);
    write("data/sources/data.js", base + "\nconst DYNAMICS = " + JSON.stringify([{ url: url + "?utm_source=official#article" }]) + ";");
    const formalData = fs.readFileSync(dataFile);
    const published = await runReview({ command: "triage", workspace: root, status: "accepted", now: OCT8 });
    assert.ok("candidates" in published);
    assert.equal(published.candidates[0].publication, "published"); assert.equal(published.awaitingPublication.length, 0);
    assert.deepEqual(fs.readFileSync(dataFile), formalData); assert.deepEqual(fs.readFileSync(inboxFile), savedInbox);
  }));
  await test("迁移旧latest保留过期候选；损坏inbox失败时不覆写原历史或缓存", () => fixture(async (root, write) => {
    const first = await collect([source()], async () => new Response(rss(itemXML("Coding plan launch", "https://new.example.com/a"))), { now: OCT8 });
    write("data/audit/news/latest.json", JSON.stringify(first.report));
    const report = await runCollection({ workspace: root, now: new Date("2026-11-08T00:00:00Z"), resolver, fetcher: async () => new Response(rss()) });
    assert.equal(report.queue.total, 1); assert.equal(report.queue.agedBacklog, 1);
    const oldReport = fs.readFileSync(path.join(root, "data/audit/news/latest.json")), oldState = fs.readFileSync(path.join(root, "data/audit/news/state.json"));
    write("data/audit/news/inbox.json", "broken review history");
    await assert.rejects(runCollection({ workspace: root, resolver, fetcher: async () => new Response(rss()) }));
    assert.equal(fs.readFileSync(path.join(root, "data/audit/news/inbox.json"), "utf8"), "broken review history");
    assert.deepEqual(fs.readFileSync(path.join(root, "data/audit/news/latest.json")), oldReport); assert.deepEqual(fs.readFileSync(path.join(root, "data/audit/news/state.json")), oldState);
    assert.throws(() => validateInbox({ schemaVersion: 1, items: [] }));
  }));
  await test("采集进行中拒绝并发人工复核，避免后写覆盖已决状态", () => fixture(async (root) => {
    let begin = () => {}, release = () => {};
    const started = new Promise((resolve) => { begin = () => resolve(undefined); }), gate = new Promise((resolve) => { release = () => resolve(undefined); });
    const running = runCollection({ workspace: root, now: OCT8, resolver, fetcher: async () => { begin(); await gate; return new Response(rss()); } });
    await started;
    await assert.rejects(runReview({ command: "review", workspace: root, id: "missing", status: "rejected", reason: "later" }), /正在采集或复核/);
    release(); await running; assert.equal(fs.existsSync(path.join(root, "data/audit/news/.news.lock")), false);
  }));
  await test("资讯遗留锁阻止同时采集与复核，不删锁或改已有队列", () => fixture(async (root, write) => {
    const exited = require("node:child_process").spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" });
    assert.equal(exited.status, 0);
    const stale = JSON.stringify({ pid: Number(exited.stdout), hostname: os.hostname() });
    write("data/audit/news/.news.lock", stale); write("data/audit/news/inbox.json", "saved review queue");
    let fetched = false;
    const outcomes = await Promise.allSettled([
      runCollection({ workspace: root, resolver, fetcher: async () => { fetched = true; return new Response(rss()); } }),
      runReview({ command: "review", workspace: root, id: "missing", status: "rejected", reason: "later" }),
    ]);
    for (const outcome of outcomes) { assert.equal(outcome.status, "rejected"); if (outcome.status === "rejected") assert.match(outcome.reason.message, /人工检查/); }
    assert.equal(fetched, false);
    assert.equal(fs.readFileSync(path.join(root, "data/audit/news/.news.lock"), "utf8"), stale);
    assert.equal(fs.readFileSync(path.join(root, "data/audit/news/inbox.json"), "utf8"), "saved review queue");
  }));
  await test("资讯操作失去锁所有权后保留替换锁，抛错操作正常释放自己的锁", () => fixture(async root => {
    const dir = path.join(root, "data/audit/news"), lock = path.join(dir, ".news.lock");
    const failure = new Error("news action failed");
    await assert.rejects(withNewsLock(dir, () => { throw failure; }), error => error === failure);
    assert.equal(fs.existsSync(lock), false);
    const replacement = JSON.stringify({ ownerId: "replacement", pid: process.pid });
    await assert.rejects(withNewsLock(dir, () => fs.writeFileSync(lock, replacement)), /所有权已变化/);
    assert.equal(fs.readFileSync(lock, "utf8"), replacement);
  }));
  await test("系统Fake-IP通过固定DoH复核，私有/失败/超限结果仍拒绝", () => require("./test-news-proxy").testProxyDNS());
  await test("缓存资格只在事务成功后发出；保留坏状态/坏队列不能成为新基线", () => fixture(async (root, write) => {
    const readiness = [];
    const options = { workspace:root, now:NOW, resolver, fetcher:async () => new Response("unavailable", {status:503}), onCommitted:ready => readiness.push(ready) };
    await runCollection(options);
    assert.deepEqual(readiness, [true]); // Partial network failure still preserves a valid queue.
    write("data/audit/news/state.json", "broken state");
    await runCollection(options);
    assert.deepEqual(readiness, [true, false]);
    write("data/audit/news/inbox.json", "broken review queue");
    await assert.rejects(runCollection(options));
    assert.deepEqual(readiness, [true, false]);
    assert.equal(fs.readFileSync(path.join(root,"data/audit/news/inbox.json"),"utf8"), "broken review queue");
  }));
  console.log("资讯离线回归通过：" + passed + " 项（无网络请求）");
}
tests().catch((error) => { console.error(error); process.exitCode = 1; });
