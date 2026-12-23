"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { audit, rules } = require("../../scripts/subscriptions/audit");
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

const { supplement } = require("../../scripts/subscriptions/details");
const { coverageOf, quotaKind } = require("../../scripts/subscriptions/coverage");
const key = n => "plan-"+String(n).padStart(4,"0");

function inspectRule(n,text,source="",patch={}) {
  const id = key(n);
  const spec = rules.find(s=>s.ids.includes(n) && s.page.includes(source));
  const pages = new Map([[spec.page,{url:spec.page.split(" #")[0],text}]]);
  const byId = new Map([[id,new Set([spec.page])]]);
  const facts = [];
  const gaps = supplement([spec],pages,byId,[{...plan(id),...patch}],facts);
  return { gaps, fact:facts[0] };
}

const ampHobby = "Hobby Free The full Amp experience: Use Amp credits Unlimited self-hosted orbs & runners, free Orbs and more Sign Up";
assert.equal(inspectRule(126,ampHobby).fact.availability,"listed");
assert.equal(inspectRule(126,ampHobby.replace("runners, free","runners, paid")).fact,undefined);
const ampBase = "Individual $20 ∕ mo. USD Megawatt 20 Gigawatt Everything in Hobby, plus: Get Megawatt Teams";
assert.equal(inspectRule(127,ampBase).fact.availability,"listed");
assert.equal(inspectRule(127,ampBase.replace("USD","CAD")).fact,undefined);
const amp50 = "Individual $50∕mo. USD Megawatt 20 Megawatt 50 50 Megawatt 100 100 Gigawatt Use Amp credits $50 of Amp credits each month 112,500 orb minutes each month Unlimited repositories Get Megawatt 50 Teams";
assert.deepEqual(inspectRule(269,amp50).fact.detail.actual,[50,112500]);
assert.equal(inspectRule(269,amp50.replace("USD","CAD")).fact,undefined);
assert.equal(inspectRule(269,amp50.replace("each month","each year")).fact,undefined);
assert.equal(inspectRule(270,amp50).fact,undefined);
assert.equal(inspectRule(269,amp50+" "+amp50).fact,undefined);

// 不把售罄判成永久停售。不唯一、售罄与按钮冲突、没有同档价格等情形都留空。
const lite="Code Lite Sold out Monthly Quarterly $ 10 one-time $10 in USD credit Credit valid for 30d Up to 6 concurrent requests Spendable on any model in the catalog Join the waitlist";
assert.equal(inspectRule(44,lite).fact.availability,"soldOut");
assert.deepEqual(inspectRule(44,lite).fact.detail.actual,[10,30,6]);
const available=lite.replace("Join the waitlist","Get started");
assert.equal(inspectRule(44,available).fact,undefined);
assert.equal(inspectRule(44,available.replace("Sold out","Basic")).fact.availability,"listed");
assert.equal(inspectRule(44,available.replace("Sold out","No longer available")).fact,undefined);
assert.equal(inspectRule(44,lite+" "+lite).fact,undefined);
assert.equal(inspectRule(44,lite,"",{billingUnit:undefined}).fact,undefined);
assert.equal(inspectRule(80,"Get Plus Arrow Right Icon").fact,undefined);
const ultra="Ultra For your longest tasks $200 Per month Try Claude Everything in Max, plus: No 5-hour limit ‡ 10x Pro usage every week";
assert.deepEqual(inspectRule(4,ultra).fact.detail.actual,[10]);
assert.equal(inspectRule(4,ultra).fact.fields.priceM,200);
assert.equal(inspectRule(4,ultra,"",{seat:true}).fact,undefined);
assert.equal(inspectRule(4,ultra,"",{cur:"CNY"}).fact,undefined);
for (const sample of [
  "Free $0 /month Free forever with limits Start free Up to 300K tokens daily limit 1M tokens per month",
  "Free $0 / month Build for free with usage and hosting limits. Start free 1M tokens/month 300K daily token limit"
]) assert.deepEqual(inspectRule(137,sample).fact.detail.actual,[300,1]);

const table="前往 TRAE CN 官网的定价页面 进行订阅。 会员 Lite 会员 Pro 会员 Pro+ 会员 Ultra 单月价格 ¥49 ¥99 ¥239 ¥699 连续包月价格 ¥42 ¥88 ¥199 ¥599 积分/月 2,500 积分 4000 积分 12000 积分 40000 积分 云端任务并行数量上限 3 个 10 个 10 个 20 个";
const cn = inspectRule(193,table,"docs.trae.cn").fact;
assert.equal(cn.fields.priceM,49);
assert.deepEqual(cn.detail.expected,[2000,2]);
assert.deepEqual(cn.detail.actual,[2500,3]);
assert.equal(inspectRule(193,table.replace("会员 Pro+","会员 Plus"),"docs.trae.cn").fact,undefined);
const noUnit = inspectRule(193,table,"docs.trae.cn",{quota:"待核"});
assert.equal(noUnit.fact.detail,undefined);
assert.equal(noUnit.fact.fields.priceM,49);
assert.equal(noUnit.gaps.length,1);
const monthlyTable="## 套餐档位 | 档位 | 月度 Credit | 月付 | 季付 | 年付 | | - | - | - | - | - | | Plus | 1,700M | ¥101 | ¥269 | ¥936 | | Pro | 8,000M | ¥199 | ¥539 | ¥1,860 | | Max | 20,000M | ¥399 | ¥1,129 | ¥4,266 | 表中 M 表示百万 Credit。季付和年付按所选周期一次性支付，Credit 仍按月发放";
const plus=inspectRule(85,monthlyTable,"pricing.md").fact;
assert.deepEqual(plus.fields,{priceM:101,annualTotal:936});
assert.deepEqual(plus.detail.actual,[1700]);
assert.equal(inspectRule(258,monthlyTable,"pricing.md").fact.fields.annualTotal,4266);
assert.equal(inspectRule(85,monthlyTable.replace("月付 | 季付","季付 | 月付"),"pricing.md").fact,undefined);
assert.equal(inspectRule(85,monthlyTable.replace("¥101","$101"),"pricing.md").fact,undefined);
const api=inspectRule(53,'{"plan":"PRO","pricing":{"price":259,"availablePeriods":["monthly"],"credits":{"creditLimit":"305000"}}}',"api/pricing").fact;
assert.deepEqual(api.detail.actual,[305000]);
assert.deepEqual(api.fields,{});
assert.equal(api.availability,undefined);
const personal="AI Plans & Pricing Access AI agents. For Individual Use For Organizations Yearly billing Monthly billing AI Free AI Pro Regular workflows 10 monthly AI credits $10.00 /per user, per month Buy";
assert.equal(inspectRule(128,personal,"JetBrains Personal").fact.fields.priceM,10);
const localPrice=inspectRule(128,personal.replace("$10.00","82.00 CNY"),"JetBrains Personal").fact;
assert.equal(localPrice.fields.priceM,undefined);
assert.equal(localPrice.availability,"listed");
assert.equal(inspectRule(128,personal.replace("per month","per year"),"JetBrains Personal").fact,undefined);
const jetbrains=rules.find(s=>s.page.includes("/help/ai-assistant/"));
const tableHtml='<div data-gtm="tab" data-title="Individual use">License tier Price AI credits AI Free Free AI Pro $10 USD 10 AI credits per 30-days AI Ultimate $30 USD 35 AI credits per 30-days</div>';
const enterprisePage="Replit Enterprise adds SSO/SCIM, governance, dedicated support, and unlimited seats. Upgrade from any plan";
const enterprise=inspectRule(143,enterprisePage,"",{quota:"定制席位上限"}).fact;
assert.equal(enterprise.detail.expected,"定制席位上限");
assert.equal(enterprise.detail.actual,"不限席位");
assert.equal(inspectRule(143,enterprisePage,"",{quota:"官方企业文档列不限席位；实际合同用量与席位计费待确认。"}).fact.detail.expected,"不限席位");
assert.equal(inspectRule(143,enterprisePage,"",{quota:"定制席位上限、不限席位"}).fact.detail,undefined);

const licenseText="Individual use License tier Price AI credits AI Free Free AI Pro $10 USD 10 AI credits per 30-days AI Ultimate $30 USD 35 AI credits per 30-days";
assert.deepEqual(inspectRule(128,licenseText,"/help/ai-assistant/",{quota:"云端用量（未公布固定额度）"}).fact.detail,
  {label:"每 30 天 AI credits",expected:null,actual:[10]});
assert.deepEqual(inspectRule(128,licenseText,"/help/ai-assistant/",{quota:"个人每30天 10 AI credits（首次使用后滚动重置）"}).fact.detail,
  {label:"每 30 天 AI credits",expected:[10],actual:[10]});
assert.deepEqual(inspectRule(129,licenseText,"/help/ai-assistant/",{quota:"个人每30天 30 AI credits"}).fact.detail,
  {label:"每 30 天 AI credits",expected:[30],actual:[35]});

const devpass=["Lite","Pro","Max"].map((name,i)=>name+" Current $ "+[29,79,179][i]+" /mo ≈ $1/day · switch or cancel anytime 2× usage Worth 2× what you pay").join(" ");
assert.deepEqual(inspectRule(66,devpass,"devpass",{quota:"三档均约 3× 面值：旧用量"}).fact.detail.expected,[3]);
assert.deepEqual(inspectRule(66,devpass,"devpass",{quota:"Lite/Pro/Max 月用量 $58/$158/$358（2×）；滚动24小时 8%/9%/10%"}).fact.detail.expected,[2]);
const commandProbe = getProbe(68);
for(const wording of ["in credits included", "credits Best value"]) {
  const page = " Go $ 1 /month + processing fee Up to $10 "+wording+" Subscribe What's included GOAT $ 10 /month + processing fee Up to $100 "+wording+" Subscribe What's included";
  const fields=commandProbe.parse(page).map(x=>x.fields.priceM);
  assert.deepEqual(fields,[1,10]);
}
const command="Features Go $1 /mo Get Go GOAT $10 /mo Get GOAT Pro $20 /mo Get Pro Max 10× $100 /mo Get Max 10× Max 20× $200 /mo Get Max 20× Usage Monthly credits $10 Up to $100 Up to $110 $150 $300";
for(const [n,oldQuota,newQuota,actual] of [
  [68,"含 $10 credits/月","按型号最高 $10/月",10],
  [69,"含 $70 credits/月","按型号最高 $100/月（DeepSeek V4.1 Flash 1214/latest）",100],
  [70,"含 $80 credits/月","按型号最高 $110/月（DeepSeek V4.1 Flash 1214/latest）",110],
  [71,"含 $150 credits/月","$150 credits/月，滚动5小时",150],
  [72,"含 $300 credits/月","$300 credits/月，滚动5小时",300]
]){
  assert.deepEqual(inspectRule(n,command,"commandcode.ai/pricing",{quota:oldQuota}).fact.detail.actual,[actual]);
  assert.deepEqual(inspectRule(n,command,"commandcode.ai/pricing",{quota:newQuota}).fact.detail.expected,[actual]);
}
const dumate="个人体验版 ¥ 0 /月 每个人都可以免费体验 免费体验 限时每日登录赠送 1,000 积分";
assert.deepEqual(inspectRule(198,dumate,"dumate",{quota:"每日签到 500 积分"}).fact.detail.expected,[500]);
assert.deepEqual(inspectRule(198,dumate,"dumate",{quota:"限时每日登录赠 1,000 积分（活动截止未公布）"}).fact.detail.expected,[1000]);
const shutdown="As part of the acquisition by Factory , hosted HumanLayer has shut down. The web app, the API, and desktop sync are off, and we'll delete all customer data and backups by the end of the year.";
for(const n of [230,231,232]){
  const f=inspectRule(n,shutdown,"humanlayer.dev").fact;
  assert.equal(f.availability,"retired");
  assert.deepEqual(f.fields,{});
}
assert.equal(inspectRule(231,"HumanLayer joined Factory, self-host remains available","humanlayer.dev").fact,undefined);

const freeAntigravity="For individuals $0/month Experience Antigravity without a subscription plan Get started Plan includes: ";
for(const features of [
  "Access across the app, CLI, IDE extensions and Python SDK ",
  "Access across the Antigravity app, the Antigravity Mobile app, CLI, IDE extensions and Python SDK. Parallel background agents, local and remote sessions, subagents, browser use and scheduled tasks across supported clients and workspaces. "
]){
  const f=inspectRule(243,freeAntigravity+features+"Baseline agent quota refreshed weekly","antigravity.google/pricing").fact;
  assert.equal(f.fields.priceM,0);
  assert.equal(f.detail.actual,"基础额度每周刷新");
  assert.equal(f.availability,"listed");
}
assert.equal(inspectRule(243,freeAntigravity+"Features only For builders Google AI Pro Baseline agent quota refreshed weekly","antigravity.google/pricing").fact,undefined);

const codeBuddyCards=[
  "体验版 500 积分，免费尝鲜 限时免费 00/月 免费试用 每月 500 积分",
  "标准版 4,000 积分，覆盖日常所需 ￥ 99 /月 立即购买 每月基础2,000积分 每月赠送2,000积分",
  "高级版 9,000 积分，支持高频使用 ￥ 199 /月 立即购买 每月基础4,000积分 每月赠送5,000积分",
  "旗舰版 50,000 积分 ￥ 999 /月 立即购买 每月基础20,000积分 每月赠送30,000积分"
].join(" ");
const codeBuddyTable="套餐对比 原价 体验版 限时免费 标准版 ￥99/月 高级版 ￥199/月 旗舰版 ￥999/月 Buddy One VIP ￥999/月1399/月 WorkBuddy Code 会员 套餐基础积分 500 2000 4000 20000 21000 多应用共享 套餐赠送积分 - 2000 5000 30000 32000 多应用共享";
const giftCards="新年限时双重礼 首月加送 100 积分 盲盒抽奖 X 1，100% 中奖 "+codeBuddyTable;
for(const [i,credits] of [500,4000,9000,50000].entries()){
  for(const sample of [codeBuddyCards,giftCards]){
    const result=inspectRule(188+i,sample,"codebuddy.cn/pricing");
    assert.equal(result.gaps.length,0);
    assert.deepEqual(result.fact.detail.actual,[credits]);
    assert.deepEqual(result.fact.fields,{});
  }
}
assert.equal(inspectRule(191,"切换旗舰版 Buddy One VIP 53,000 积分 ￥ 999/月 立即购买 WorkBuddy 旗舰版 每月基础21,000积分 每月赠送32,000积分","codebuddy.cn/pricing").fact,undefined);

assert.equal(quotaKind({values:[{field:"quota",actual:"每周重置，5 小时窗口"}]}),"仅限额规则");
assert.equal(quotaKind({values:[{field:"detail",...cn.detail}]}),"含数值");
assert.equal(quotaKind({values:[{field:"detail",...enterprise.detail}]}),"仅限额规则");

async function fixture() {
  const catalog = JSON.stringify(data.PLANS);
  const calls = new Map();
  const read = async url => {
    calls.set(url,(calls.get(url)||0)+1);
    if (url===aliyun.url) return promo;
    if (url===jetbrains.page) return tableHtml;
    if (url==="https://platform.stepfun.com/docs/zh/step-plan/pricing.md") return monthlyTable;
    if (url===plan("plan-0141").url) return JSON.stringify(offer("Core","Replit","Discontinued"));
    throw Error("HTTP 403");
  };
  const renderer = { render:async()=>{throw Error("页面受限");}, close:async()=>{} };
  const fixtureData = {...data,PLANS:data.PLANS.map(p=>p.id==="plan-0128"
    ? {...p,quota:"个人每30天 10 AI credits（首次使用后滚动重置）"}
    : p.id==="plan-0129" ? {...p,quota:"个人每30天 35 AI credits（首次使用后滚动重置）"} : p)};
  const report = await audit(fixtureData,now,{}, {read,createRenderer:async()=>renderer});
  const row = id=>report.rows.find(r=>r.id===id);
  assert.equal(report.rows.length,data.PLANS.length);
  assert.equal(new Set(report.rows.map(r=>r.id)).size,data.PLANS.length);
  assert.ok(report.rows.every(r=>r.links.length && r.price && r.quota && r.availability));
  assert.ok([...calls.values()].every(n=>n===1));
  assert.equal(row("plan-0209").price.state,"matched");
  assert.equal(row("plan-0209").quota.state,"matched");
  assert.equal(row("plan-0209").availability.state,"matched");
  assert.equal(row("plan-0085").price.state,"different");
  assert.equal(row("plan-0085").quota.state,"different");
  assert.equal(row("plan-0086").price.state,"matched");
  assert.equal(row("plan-0258").availability.state,"matched");
  assert.equal(row("plan-0128").quota.state,"matched");
  assert.deepEqual(row("plan-0128").quota.values[0].actual,[10]);
  assert.equal(row("plan-0128").price.state,"pending");
  assert.deepEqual(row("plan-0129").quota.values[0].actual,[35]);
  assert.equal(row("plan-0130").quota.state,"pending");
  assert.equal(row("plan-0141").availability.state,"different");
  assert.equal(row("plan-0142").availability.state,"pending");
  assert.equal(row("plan-0057").expected.availability,"risk");
  assert.equal(row("plan-0057").availability.state,"pending");
  assert.equal(row("plan-0057").price.state,"pending");
  assert.equal(row("plan-0052").expected.availability,"retired");
  assert.equal(JSON.stringify(data.PLANS),catalog);
  const changed=await audit(fixtureData,now,{},{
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
  for (const spec of rules) for (const n of spec.ids) {
    assert.ok(row(key(n)).links.includes(spec.page),key(n)+" 指定来源未接入 "+spec.page);
  }
  const previous = {version:1,rows:[row("plan-0141"),row("plan-0142")]};
  const swapped = [row("plan-0209"),{...row("plan-0141"),id:"plan-0142"},{...row("plan-0142"),id:"plan-0141"}];
  const comparison = coverageOf(swapped,previous);
  assert.equal(comparison.comparable,2);
  assert.equal(comparison.fields.availability.covered,2);
  assert.deepEqual(comparison.fields.availability.gained,["plan-0142"]);
  assert.deepEqual(comparison.fields.availability.lost,["plan-0141"]);
  assert.throws(()=>coverageOf(swapped,{version:1,rows:previous.rows.concat(previous.rows)}));
  assert.equal(coverageOf(swapped,null).comparable,0);
  assert.match(markdown({...report,rows:swapped,coverage:comparison}),/上下架 \+1 \/ −1/);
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
