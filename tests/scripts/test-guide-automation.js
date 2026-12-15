"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const { target } = require("../../scripts/build/check-guides");

async function run() {
  const { guideImpact } = await import("../../scripts/news/guide-impact.mjs");
  const { guideTopics } = await import("../../scripts/build/guides.mjs");
  const topics = await guideTopics(path.resolve(__dirname,"../.."));
  const file = "tools/claude-code/index.html";
  assert.equal(target("../../history/plan-0168/#timeline",file),"history/plan-0168/index.html");
  assert.equal(target("../../?tool=claude#quick",file),"index.html");
  assert.throws(() => target("/plans/glm/",file),/越出/);
  assert.throws(() => target("javascript:void(0)",file),/无效链接/);

  const entry = { id:"sample", contentHash:"example", title:"Copilot API pricing for GLM-5.3 Flash", vendorMatches:[{vendor:"OpenAI"}],
    authority:"official", dateStatus:"known", publishedAt:"2026-12-16" };
  const feed = {schemaVersion:1, reportStatus:"partial", reportCheckedAt:"2026-12-15T07:12:34Z", stats:{pendingCount:1,deferredCount:1},
    failedSources:[{id:"missing",error:"timeout"}], pending:[entry], deferred:[{...entry,id:"next",title:"Pi with GLM-5.3 发布"}]};
  const report=guideImpact(feed,topics);
  assert.equal(report.rows.length,2);
  assert.equal(report.failedSources[0].error,"timeout");
  const [first,second]=report.rows;
  assert.ok(!first.pages.includes("tools/pi/"));
  assert.ok(!first.pages.includes("models/glm-5-3/"));
  assert.ok(first.pages.includes("plans/openai/"));
  assert.ok(first.review.includes("发布日期") && first.review.includes("价格与权益"));
  assert.ok(second.pages.includes("tools/pi/") && second.pages.includes("models/glm-5-3/"));
  assert.equal(second.queue,"deferred");
  assert.throws(()=>guideImpact({...feed,reportStatus:"error"},topics),/缺少/);
  assert.throws(()=>guideImpact({...feed,stats:{...feed.stats,truncatedPending:1}},topics),/不完整/);
  console.log("✅ 专题路径、候选影响与部分失败回归通过");
}
run().catch(error=>{console.error(error);process.exitCode=1;});
