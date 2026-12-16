"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { audit } = require("../../scripts/subscriptions/audit");
const { probes } = require("../../scripts/subscriptions/probes");
const { stockFacts, comparePages, pageSnapshot } = require("../../scripts/subscriptions/signals");
const { csv, markdown } = require("../../scripts/subscriptions/weekly");
const { loadRepoData } = require("../../scripts/lib/load-data");
const root = path.resolve(__dirname,"../..");
const data = loadRepoData(root,["PLANS","PRICE_CHECKS","API_PRICES","isRetiredPlan","serviceRisk"]);
const now = new Date("2026-12-16T02:03:04Z");
const plan = id => data.PLANS.find(p=>p.id===id);
const getProbe = n => probes.find(s=>s.ids.includes(n));

function offer(name,brand,availability) {
  return {"@context":"https://schema.org","@type":"Product",name,brand,
    offers:{"@type":"Offer",availability:"https://schema.org/"+availability}};
}
const product = {id:"plan-0001",vendor:"Demo",plan:"Basic"};
const gone=offer(product.plan,product.vendor,"Discontinued");
assert.equal(stockFacts(JSON.stringify(gone),[product])[0].availability,"retired");
assert.equal(stockFacts(JSON.stringify(offer("Basic","Demo","OutOfStock")),[product])[0].availability,"soldOut");
assert.deepEqual(stockFacts(JSON.stringify(offer("Other","Demo","InStock")),[product]),[]);
assert.deepEqual(stockFacts(JSON.stringify([gone,gone]),[product]),[]);
assert.throws(()=>pageSnapshot("Service unavailable and other error messages"));
const snap = (text,plans=[])=>new Map([["source",{url:"source",plans,...pageSnapshot(text)}]]);
const first = comparePages(snap("Example official pricing Basic $20 per month 200 credits Subscribe"),{},now.toISOString());
assert.deepEqual(first.sources[0].changes,[]);
const failed = comparePages(new Map([["source",{url:"source",error:"HTTP 403"}]]),first.baseline,"2026-12-23");
assert.deepEqual(failed.baseline,first.baseline);
assert.deepEqual(failed.sources[0].changes,[]);
const resumed = comparePages(snap("Example official pricing Basic $20 per month 300 credits Discontinued"),failed.baseline,"2026-12-30");
assert.deepEqual(resumed.sources[0].changes,["quota","availability"]);
const price = comparePages(snap("Example official pricing Basic $21 per month 200 credits Subscribe"),first.baseline,"2026-12-23");
assert.deepEqual(price.sources[0].changes,["price"]);
const before = snap("Example official pricing Basic $20 per month 200 credits Subscribe",[product]);
const after = snap("Example official pricing Plus $20 per month 200 credits Subscribe",[product]);
assert.deepEqual(comparePages(after,comparePages(before,{},"day1").baseline,"day2").sources[0].changes,["availability"]);
const promo="Lite 已停止新购。Pro 高级套餐 支持的模型 价格 ¥ 200 /月 用量限制 每 5 小时 6,000 次请求 每周 45,000 次请求 每月 90,000 次请求 新客首月特惠： 首次订阅 Pro 套餐可享首月 ¥39.90（官网目录价 ¥200/月），后续按 ¥200/月 续费，具体以下单页为准。 限量抢购";
const aliyun=getProbe(209);
assert.equal(aliyun.parse(promo)[0].fields.priceM,200);
assert.throws(()=>aliyun.parse(promo.replace("价 ¥200","价 ¥80")));
assert.throws(()=>aliyun.parse(promo+promo));
const legacy=getProbe(87).parse("调整前已订阅 Mini 或 Max（40,000M / ¥699）的用户可继续使用。自动续费 按原套餐原价格扣款。新 Max ¥399");
assert.equal(legacy[0].fields.priceM,undefined);
assert.equal(legacy[1].fields.priceM,699);
assert.equal(legacy[1].availability,"renewal");

async function fixture() {
  const catalog = JSON.stringify(data.PLANS);
  const calls = new Map();
  const read = async url => {
    calls.set(url,(calls.get(url)||0)+1);
    if (url===aliyun.url) return promo;
    if (url===plan("plan-0141").url) return JSON.stringify(offer("Core","Replit","Discontinued"));
    throw Error("HTTP 403");
  };
  const renderer = { render:async()=>{throw Error("页面受限");}, close:async()=>{} };
  const report = await audit(data,now,{}, {read,createRenderer:async()=>renderer});
  const row = id=>report.rows.find(r=>r.id===id);
  assert.equal(report.rows.length,data.PLANS.length);
  assert.equal(new Set(report.rows.map(r=>r.id)).size,data.PLANS.length);
  assert.ok(report.rows.every(r=>r.links.length && r.price && r.quota && r.availability));
  assert.ok([...calls.values()].every(n=>n===1));
  assert.equal(row("plan-0209").price.state,"matched");
  assert.equal(row("plan-0209").quota.state,"matched");
  assert.equal(row("plan-0209").availability.state,"matched");
  assert.equal(row("plan-0141").availability.state,"different");
  assert.equal(row("plan-0142").availability.state,"pending");
  assert.equal(row("plan-0057").expected.availability,"risk");
  assert.equal(row("plan-0057").availability.state,"pending");
  assert.equal(row("plan-0057").price.state,"pending");
  assert.equal(row("plan-0052").expected.availability,"retired");
  assert.equal(JSON.stringify(data.PLANS),catalog);
  const changed=await audit(data,now,{},{
    read:async url=>url===aliyun.url ? promo.replaceAll("200","220").replace("6,000","8,000") : read(url),
    createRenderer:async()=>renderer
  });
  const pro=changed.rows.find(r=>r.id==="plan-0209");
  assert.equal(pro.price.state,"different");
  assert.equal(pro.quota.state,"different");
  assert.equal(pro.availability.state,"matched");
  assert.equal(pro.priority,"字段差异");
  assert.equal(pro.price.values[0].actual,220);
  assert.equal(JSON.stringify(data.PLANS),catalog);
  const exported=csv(report.rows);
  assert.equal(exported.trim().split("\r\n").length,1+data.PLANS.length);
  assert.ok(markdown(report).includes("plan-0141"));
  assert.match(csv([{...row("plan-0141"),plan:"=NOT_A_FORMULA"}]),/"'=NOT_A_FORMULA"/);
  const workflow=fs.readFileSync(path.join(root,".github/workflows/weekly-subscriptions.yml"),"utf8");
  assert.match(workflow,/cron: "37 1 \* \* 1"/);
  assert.match(workflow,/npm run pricing:weekly/);
  assert.doesNotMatch(workflow,/contents: write|git push|pricing:sync|pricing:official/);
  assert.match(workflow,/actions\/upload-artifact@/);
  console.log("订阅周检通过，覆盖全目录、来源失败、重复商品、原价与促销、上下架、跨周恢复和只读输出");
}
fixture().catch(error=>{console.error(error);process.exitCode=1;});
