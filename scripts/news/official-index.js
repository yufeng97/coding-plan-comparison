"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { mentionsVersionedModel } = require("./collect-news");
const config = require("../../data/config/news-sources.json");

const topics = /\b(?:cod(?:e|ing|ex)|copilot|claude code|cursor|kiro|opencode|devstral|swe|agentic development)\b|编程|代码助手|编码智能体/i;
const release = /\b(?:introducing|launch(?:es|ed)?|releas(?:es|ed)|now available|announc(?:ing|es))\b|发布|上线/i;
const publication = { rss: "feed-publication", atom: "feed-publication", blog: "article-published", "qwen-blog": "article-published" };

/** Keep only metadata explicitly published by a configured official source.
 * Never inherit a title or date from another variant of the same URL. */
function updateIndex(previous, report, startedAt, sources = config.sources) {
  if (previous.schemaVersion !== 1 || !Array.isArray(previous.items)) throw Error("新闻索引格式无效");
  const checked = Date.parse(report.checkedAt), started = Date.parse(startedAt);
  if (report.schemaVersion !== 1 || !["ok", "partial"].includes(report.status) ||
      !Number.isFinite(checked) || !Number.isFinite(started) || checked < started ||
      !Array.isArray(report.sources) || !Array.isArray(report.candidates)) throw Error("本次采集没有可用的新报告");
  const byUrl = new Map(previous.items.map(item => [item.url, item]));
  const allowed = new Map();
  for (const source of sources) {
    if (source.authority !== "official" || !publication[source.kind]) continue;
    const result = report.sources.find(row => row.id === source.id && row.url === source.url &&
      row.kind === source.kind && !row.cacheStale && (["ok", "not-modified"].includes(row.status) ||
        (source.kind === "blog" && row.status === "partial")));
    if (result) allowed.set(source.id, source);
  }
  for (const entry of report.candidates) {
    const url = new URL(entry.url);
    if (url.protocol !== "https:" || url.username || url.password) continue;
    for (const copy of entry.variants) {
      const source = allowed.get(copy.sourceId);
      if (!source || url.origin !== new URL(source.url).origin || copy.authority !== "official" ||
          copy.dateMeaning !== publication[source.kind] || copy.dateStatus !== "known" ||
          typeof copy.title !== "string") continue;
      const releaseText = source.kind === "qwen-blog" ? copy.title + " " + (copy.summary || "") : copy.title;
      if (!topics.test(copy.title) && !(release.test(releaseText) && mentionsVersionedModel(copy.title))) continue;
      const time = Date.parse(copy.publishedAt);
      if (!Number.isFinite(time) || time > checked) continue;
      byUrl.set(url.href, { title: copy.title, url: url.href, publishedAt: new Date(time).toISOString(), source: source.name });
      break;
    }
  }
  const items = [...byUrl.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.url.localeCompare(b.url)).slice(0, 100);
  return { schemaVersion: 1, items };
}

if (require.main === module) {
  const file = path.join(__dirname, "../../data/news/official.json");
  const read = name => JSON.parse(fs.readFileSync(name, "utf8"));
  const index = updateIndex(read(file), read(process.argv[2]), process.argv[3]);
  fs.writeFileSync(file, JSON.stringify(index, null, 2) + "\n");
  console.log("官方编程新闻索引共 " + index.items.length + " 条");
}
module.exports = { updateIndex };
