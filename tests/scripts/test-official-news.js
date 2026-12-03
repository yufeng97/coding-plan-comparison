"use strict";
const assert = require("node:assert/strict");
const { updateIndex } = require("../../scripts/news/official-index");

const started = "2026-11-30T00:15:00Z";
const publishedAt = "2026-11-29T12:00:00.000Z";
const source = { id: "official", name: "Official", kind: "rss", url: "https://example.org/feed", authority: "official" };
const result = { ...source, status: "not-modified" };
const copy = { sourceId: source.id, title: "Copilot code review", publishedAt, authority: "official", dateStatus: "known", dateMeaning: "feed-publication" };
const url = "https://example.org/announcement";
const candidate = { url, title: "Untrusted merged title", variants: [copy] };
const report = { schemaVersion: 1, status: "partial", checkedAt: "2026-11-30T00:17:00Z", sources: [result], candidates: [candidate] };
const empty = { schemaVersion: 1, items: [] };
const apply = (input, previous = empty) => updateIndex(previous, input, started, [source]);
const first = apply(report);
assert.deepEqual(first.items, [{ title: copy.title, url, publishedAt, source: source.name }]);
assert.deepEqual(apply(report, first), first);
assert.deepEqual(apply({ ...report, candidates: [] }, first), first);
assert.deepEqual(apply({ ...report, sources: [{ ...result, status: "error", cacheStale: true }] }), empty);
const blog = { ...source, kind: "blog" };
const partialBlog = { ...report, sources: [{ ...blog, status: "partial" }], candidates: [
  { ...candidate, variants: [{ ...copy, dateMeaning: "article-published" }] },
] };
assert.deepEqual(updateIndex(empty, partialBlog, started, [blog]), first);
for (const patch of [{ dateMeaning: "feed-update" }, { dateStatus: "missing" }, { authority: "discovery" },
  { sourceId: "unknown" }, { publishedAt: "2027-01-01" }, { title: "A new office" }]) {
  assert.deepEqual(apply({ ...report, candidates: [{ ...candidate, variants: [{ ...copy, ...patch }] }] }), empty);
}
assert.equal(apply({ ...report, candidates: [{ ...candidate, variants: [{ ...copy, title: "Introducing GPT-6.2 Astra and Sol" }] }] }).items.length, 1);
assert.deepEqual(apply({ ...report, candidates: [{ ...candidate, variants: [{ ...copy, title: "Other research with GPT-6" }] }] }), empty);
for (const bad of ["https://example.org.invalid/one", "http://example.org/a", "https://user@example.org/a"]) {
  assert.deepEqual(apply({ ...report, candidates: [{ ...candidate, url: bad }] }), empty);
}
assert.throws(() => apply({ ...report, checkedAt: "2026-11-28T00:17:00Z" }), /新报告/);
assert.throws(() => apply({ ...report, status: "failed" }), /新报告/);
console.log("官方新闻索引来源、日期、失败保留及重复运行检查通过");
