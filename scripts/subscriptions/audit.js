"use strict";
const { collect, download, downloadCatalog } = require("../build/update-official-pricing");
const { registry } = require("../build/official-pricing/structured-offers");
const { pageSnapshot, comparePages, stockFacts, summarize } = require("./signals");
const { probes } = require("./probes");
const { supplement } = require("./details");
const { additional } = require("./additional");
const rules = [
  ...additional,
  ...require("./international"),
  ...require("./domestic"),
  ...require("./availability"),
];

const planId = n => "plan-" + String(n).padStart(4, "0");

async function pool(list, count, fn) {
  let next = 0;
  async function worker() {
    while (next < list.length) await fn(list[next++]);
  }
  await Promise.all(Array.from({length:count},worker));
}

function issue(error) {
  return String(error.message || error).replace(/[\r\n\t].*/s, "").slice(0,230);
}

// 每轮从 PLANS 重建清单。即使丢失专用解析器、核价已有问题或已经停售，也必须在报告中占一行。
async function audit(data, now, previous = {}, options = {}) {
  const pages = new Map(), requests = new Map(), failures = new Map();
  const byId = new Map(data.PLANS.map(p => [p.id, new Set()]));
  const add = (id, key) => byId.get(id).add(key);
  const fail = (key, reason) => failures.set(key, [...(failures.get(key) || []), reason]);
  const catalog = registry.flatMap(v => v.sources.map(s => ({ ...s, vendor:v.vendor })));
  for (const p of data.PLANS) {
    const entry = catalog.find(s => s.vendor === p.vendor && s.url === p.url && s.ids.includes(p.id));
    add(p.id,entry?.canonical || p.url);
    const check = data.PRICE_CHECKS.rows["plan:"+p.id];
    for (const id of check.sourceIds) {
      const source = data.PRICE_CHECKS.sources[id];
      if (source?.url && source.url !== p.url) add(p.id,source.url);
    }
  }
  // 复用严格下载器和每日解析规则，周报不调用写入台账的入口。
  function once(url, read) {
    if (!requests.has(url)) requests.set(url, Promise.resolve().then(() => read(url)));
    return requests.get(url);
  }
  const read = url => once(url,options.read || download);
  const report = await collect(data,now,read,url => once(url,options.read || downloadCatalog));
  const observations = report.observations;
  for (const obs of observations) {
    add(obs.id,obs.url);
    if (obs.supportingUrl) add(obs.id,obs.supportingUrl);
  }
  for (const job of report.coverage) {
    if (job.error && job.name.includes("https://")) fail(job.name.slice(job.name.indexOf("https://")),job.error.slice(0,250));
  }

  const active = (options.probes || probes).filter(p => p.ids.every(n => byId.has(planId(n))));
  const keyOf = spec => spec.view ? spec.url+" #"+spec.view : spec.url;
  for (const spec of active) for (const n of spec.ids) add(planId(n),keyOf(spec));
  // 补充规则自带官方地址，主解析器失败时仍可独立取证。
  for (const spec of rules) for (const n of spec.ids) {
    if (byId.has(planId(n))) add(planId(n),spec.page);
  }
  const keys = [...new Set([...byId.values()].flatMap(set => [...set]))];
  const urls = keys.filter(k => !k.includes(" #"));
  const stock = new Map();
  await pool(urls,6,async url => {
    try {
      const raw = await read(url);
      const plans = data.PLANS.filter(p => byId.get(p.id).has(url));
      try { stock.set(url, stockFacts(raw,plans)); }
      catch (error) { fail(url,issue(error)); }
      // JetBrains 的两个定价表只有页签属性声明用户类型，正文提取前保留其标题。
      const body = url === "https://www.jetbrains.com/help/ai-assistant/licensing-and-subscriptions.html"
        ? raw.replace(/<div [^>]*data-gtm="tab"[^>]*data-title="(Individual use|Organizations \(per-user model\))"[^>]*>/g,"$& $1 ")
        : raw;
      pages.set(url,{url,plans,...pageSnapshot(body)});
    } catch (error) { pages.set(url,{url,error:issue(error)}); }
  });
  for (const url of urls) for (const fact of stock.get(url) || []) observations.push({...fact,url});

  const dynamic = keys.filter(k=>k.includes(" #")).map(key=>{
    const [url,view] = key.split(" #");
    return {url,view};
  });
  if (dynamic.length) {
    const browser = await (options.createRenderer || require("./render").createRenderer)();
    try {
      await pool(dynamic,2,async spec => {
        const {url,view} = spec;
        try {
          const plans = data.PLANS.filter(p => byId.get(p.id).has(keyOf(spec)));
          pages.set(keyOf(spec),{url,view,plans,...pageSnapshot(await browser.render(spec),true)});
        }
        catch (error) { pages.set(keyOf(spec),{url,view,error:issue(error)}); }
      });
    } finally { await browser.close(); }
  }
  for (const spec of active) {
    const key = keyOf(spec), page = pages.get(key);
    if (page.error) continue;
    try {
      const found = spec.parse(page.text);
      const expected = spec.ids.map(planId);
      if (found.length !== expected.length || !found.every((f,i) => f.id === expected[i]))
        throw Error("档位数量或顺序不符");
      for (const f of found) {
        const plan = data.PLANS.find(p => p.id === f.id);
        const check = data.PRICE_CHECKS.rows["plan:"+plan.id];
        const known = spec.vendors?.includes(plan.vendor) || plan.url === spec.url || check.sourceIds.some(k => data.PRICE_CHECKS.sources[k]?.url === spec.url);
        if (!known || plan.cur !== f.cur || plan.seat !== f.seat || plan.billingUnit)
          throw Error("目录来源、币种或计费单位不匹配 " + f.id);
      }
      for (const f of found) observations.push({...f,url:spec.url,view:spec.view});
    } catch (error) { fail(key,issue(error)); }
  }

  const gaps = supplement(rules,pages,byId,data.PLANS,observations);
  const { sources, baseline } = comparePages(pages,previous,now.toISOString());
  const rows = summarize(data,observations,byId,sources,failures);
  return { version:1, at:now.toISOString(), rows, sources, baseline,
    gaps, primaryFailures:report.failures, parseErrors:Object.fromEntries(failures) };
}
module.exports = { audit, rules };
