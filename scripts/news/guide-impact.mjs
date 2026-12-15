/* 候选只用于定位待复核的入口。没有主题命中的新厂商和新模型也留在原队列。 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { guideTopics } from "../build/guides.mjs";

const script = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(script), "../..");

export function guideImpact(feed, topics) {
  if (feed.schemaVersion !== 1 || !["ok","partial"].includes(feed.reportStatus) || !Array.isArray(feed.pending) ||
      !Array.isArray(feed.deferred) || !Number.isFinite(Date.parse(feed.reportCheckedAt))) throw Error("缺少可用的新闻采集报告");
  if (feed.stats?.truncatedPending || feed.stats?.truncatedDeferred ||
      feed.stats?.pendingCount !== feed.pending.length || feed.stats?.deferredCount !== feed.deferred.length) throw Error("候选队列不完整，请用 news:feed -- --all 导出");
  const rows = [];
  for (const queue of ["pending","deferred"]) {
    for (const item of feed[queue]) {
      const text = [item.title,item.summary].join(" ").normalize("NFKC");
      const vendors = new Set((item.vendorMatches || []).map(match => match.vendor));
      const pages = topics.filter(topic => (topic.vendor && vendors.has(topic.vendor)) || topic.model?.test(text) ||
        topic.tool?.test(text)).map(topic => topic.path);
      const review = [];
      if (/额度|限制|调价|优惠|续费|订阅|收费|限流|降价|计费|定价|下线|退役|pricing|price|subscription|quota|rate limit|retir|deprecat|billing/i.test(text)) review.push("价格与权益");
      if (/发布|模型|上线|预览|公测|上架|开放|model|preview|introducing|launch|release/i.test(text)) review.push("版本与入口");
      if (item.authority !== "official" || item.needsVendorReview) review.push("官方身份");
      if (item.dateStatus !== "known" || !Number.isFinite(Date.parse(item.publishedAt)) || Date.parse(item.publishedAt) > Date.parse(feed.reportCheckedAt)) review.push("发布日期");
      rows.push({id:item.id, contentHash:item.contentHash, queue, publishedAt:item.publishedAt, url:item.url, pages, review});
    }
  }
  return {reportCheckedAt:feed.reportCheckedAt, reportStatus:feed.reportStatus, stats:feed.stats, failedSources:feed.failedSources,
    matched:rows.filter(row=>row.pages.length).length, rows};
}

async function main() {
  const input = process.argv[2] || "data/audit/news/pending-candidates.json";
  const output = process.argv[3] || "data/audit/news/guide-impact.json";
  if (path.resolve(input) === path.resolve(output)) throw Error("不可覆盖原队列");
  const feed = JSON.parse(fs.readFileSync(input, "utf8"));
  const report = guideImpact(feed, await guideTopics(root));
  fs.writeFileSync(output,JSON.stringify(report,null,2)+"\n");
  // 不把标题、来源返回的错误或其他候选文本插入工作流命令及 Markdown。
  const summary = `共 ${report.rows.length} 条候选，其中 ${report.matched} 条可定位专题，${report.rows.filter(r=>r.review.includes("价格与权益")).length} 条需核对计费或权益。匹配只作线索。`;
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary+"\n");
}
if (path.resolve(process.argv[1]) === script) await main();
