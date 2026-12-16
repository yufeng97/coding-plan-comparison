"use strict";
const { createHash } = require("node:crypto");
const { products } = require("../build/official-pricing/structured-offers");
const { visible } = require("../build/official-pricing/parse");

const signature = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const patterns = {
  price: /(?:[$¥￥₹€]\s*\d[\d,.]*|\d[\d,.]*\s*(?:元|USD|CNY)|contact sales|询价|免费|free\b)/gi,
  quota: /\d[\d,.]*\s*(?:万|亿|[kmb])?\s*(?:tokens?|credits?|requests?|hours?|prompts?|积分|小时|次|并发|席位)|unlimited|不限量/gi,
  availability: /停止(?:新购|新售|售卖|续费|销售)|售[罄完]|停售|下架|仅限老用户|续订|立即订阅|立即购买|限量抢购|已归档|sold out|discontinued|no longer (?:available|accepting|purchase)|existing (?:subscribers|users)|subscribe|contact sales|out of stock/gi,
};

function pageSnapshot(raw, rendered = false) {
  const text = (rendered ? raw : visible(raw)).replace(/[\s\u200b]+/g, " ").trim();
  if (text.length < 30 || /^(?:access denied|just a moment|too many requests|service unavailable)/i.test(text) ||
      /doesn.t work properly without JavaScript|not available in your region|only available in certain regions/i.test(text.slice(0,450)))
    throw Error("页面受限或没有可读正文");
  return { text, hash: signature(text) };
}

// 多档共用一页时，数字和上下架词只做变化线索，不能推断是哪一档发生了调整。
function tokens(text, plans) {
  // 同价换档时金额和购买按钮可能完全不变，单独跟踪正文里出现过的套餐名称。
  const names = plans.map(p => p.plan.replace(/（[^）]+）$/, "").trim().toLowerCase())
    .filter(name => name.length > 1);
  const lower = text.toLowerCase();
  return Object.fromEntries(Object.entries(patterns).map(([field,pattern]) => {
    const hits = text.match(pattern) || [];
    const values = hits.map(hit => hit.toLowerCase());
    if (field === "availability") values.push(...names.filter(name => lower.includes(name)).sort());
    return [field, signature(values)];
  }));
}

// 中断时沿用最后一次成功比较的基线，不能拿它当作本次官方证据。
function comparePages(pages, previous, now) {
  const baseline = {}, sources = [];
  for (const [key, page] of [...pages].sort(([a],[b]) => a.localeCompare(b))) {
    const before = Object.hasOwn(previous, key) ? previous[key] : null;
    const { url, view, error } = page;
    if (error) {
      if (before) baseline[key] = before;
      sources.push({ key, url, view, error, lastSuccess: before?.date, changes: [] });
      continue;
    }
    const signals = tokens(page.text, page.plans || []);
    const changes = before ? Object.keys(signals).filter(f => signals[f] !== before.signals[f]) : [];
    baseline[key] = { date: now, hash: page.hash, signals };
    sources.push({ key, url, view, hash: page.hash, lastSuccess: before?.date, changes });
  }
  return { sources, baseline };
}

function stockFacts(raw, plans) {
  if (!/schema\.org\/(?:InStock|OutOfStock|SoldOut|Discontinued)/.test(raw)) return [];
  const catalog = products(raw);
  return plans.flatMap(p => {
    const matches = catalog.filter(product => product.name === p.plan &&
      (product.brand?.name || product.brand) === p.vendor);
    if (matches.length !== 1 || Array.isArray(matches[0].offers)) return [];
    const offer = matches[0].offers;
    if (offer?.["@type"] !== "Offer" || offer["@context"]) return [];
    const availability = new Map([
      ["https://schema.org/InStock","listed"], ["https://schema.org/OutOfStock","soldOut"],
      ["https://schema.org/SoldOut","soldOut"], ["https://schema.org/Discontinued","retired"]
    ]).get(offer.availability);
    return availability ? [{id:p.id, fields:{}, availability}] : [];
  });
}

const fields = { price: ["priceM","priceY","annualTotal","singleMonthPrice","autoRenewMonthly","cardFee","exchange","rates"],
  quota: ["quota", "limits", "credits"], availability: ["availability"] };

function directoryState(plan, data) {
  if (data.serviceRisk(plan)) return "risk";
  if (data.isRetiredPlan(plan)) return "retired";
  if (plan.renewalOnly) return "renewal";
  if (plan.availability === "limited") return "limited";
  if (data.PRICE_CHECKS.rows["plan:"+plan.id].status === "unverified") return "unverified";
  return "listed";
}

function compareField(field, expected, observations) {
  const values = fields[field].flatMap(key => {
    const seen = observations.filter(f => key === "availability" ? f.availability : Object.hasOwn(f.fields, key));
    return seen.map(f => ({ field:key, url:f.url, view:f.view, evidence:f.evidence, actual:key === "availability" ? f.availability : f.fields[key], expected:expected[key] }));
  });
  if (field === "quota") for (const f of observations.filter(o => o.detail)) {
    values.push({ field: "detail", label: f.detail.label, url: f.url, view: f.view, evidence: f.evidence,
      actual: f.detail.actual, expected: f.detail.expected });
  }
  if (!values.length) return { state: "pending", values };
  if (field === "quota" && values.every(v=>v.field==="detail" && v.expected===null) &&
      new Set(values.map(v=>JSON.stringify([v.label,v.actual]))).size===1) return { state:"observed", values };
  if (field === "availability" && expected.availability === "unverified" &&
      new Set(values.map(v=>v.actual)).size === 1) return { state:"observed", values };
  const changed = values.some(v => JSON.stringify(v.actual) !== JSON.stringify(v.expected));
  return { state: changed ? "different" : "matched", values };
}

function summarize(data, observations, byId, sources, failures) {
  const lookup = new Map(sources.map(row => [row.key, row]));
  const ids = new Set();
  const rows = data.PLANS.map(plan => {
    if (!plan.id || ids.has(plan.id)) throw Error("缺失或重复的永久 ID " + plan.id);
    ids.add(plan.id);
    const checks = data.PRICE_CHECKS.rows["plan:"+plan.id];
    const current = observations.filter(item => item.id === plan.id);
    const links = [...byId.get(plan.id)];
    const visits = links.map(key => lookup.get(key));
    if (!visits.length || visits.some(v => !v)) throw Error("核查来源缺失 " + plan.id);
    const expected = { priceM:plan.priceM, priceY:plan.priceY, annualTotal:plan.annualTotal, quota:plan.quota,
      singleMonthPrice:plan.singleMonthPrice, autoRenewMonthly:plan.autoRenewMonthly,
      availability:directoryState(plan,data) };
    if (current.some(item => item.fields.limits)) {
      const m = plan.quota.match(/每 5 小时 ([\d,]+)(?: 次(?:请求)?)?(?: \+ |、)每周 ([\d,]+)(?: 次(?:请求)?)?(?: \+ |、)每月 ([\d,]+)/);
      expected["limits"] = m ? m.slice(1).map(s=>Number(s.replaceAll(",",""))) : null;
    }
    if (current.some(item => item.fields.credits != null)) {
      const m = plan.quota.match(/([\d,]+) (?:基础)?(?:积分|Credits)|基础积分为 (\d+)/);
      expected["credits"] = m ? Number((m[1]||m[2]).replaceAll(",","")) : null;
    }
    if (current.some(item => item.fields.cardFee != null)) expected["cardFee"] = Number(plan.note?.match(/银行卡另收 \$([\d.]+)/)?.[1]) || null;
    if (current.some(f=>f.fields.exchange!=null))
      expected["exchange"] = Number(plan.quota.match(/1 元人民币兑换 ([\d.]+) 美元站内额度/)?.[1]) || null;
    if (current.some(f=>f.fields.rates)) {
      const m = plan.quota.match(/Claude Code ([\d.]+)×、Codex ([\d.]+)×/);
      expected["rates"] = m?.slice(1).map(Number) || null;
    }
    const price = compareField("price",expected,current);
    const quota = compareField("quota",expected,current);
    const availability = compareField("availability",expected,current);
    const leads = current.filter(o=>o.lead).map(o=>o.lead+" "+o.url);
    const alerts = [...new Set(visits.flatMap(v => v.changes))];
    const errors = [...new Set([...visits.map(v => v.error).filter(Boolean), ...links.flatMap(k => failures.get(k)||[])])];
    const different = [price,quota,availability].some(r => r.state === "different");
    const priority = different ? "字段差异" : [quota,availability].some(r=>r.state==="observed") ? "新证据" : alerts.length ? "页面变化" : errors.length ? "来源异常" :
      [price,quota,availability].some(r => r.state === "pending") ? "证据不足" : "已比对";
    return {id:plan.id, vendor:plan.vendor, plan:plan.plan, currency:plan.cur, seat:plan.seat, priority,
      status:checks.status, checkedAt:checks.checkedAt, expected, price, quota, availability, links, errors, alerts, leads};
  });
  if (!rows.length) throw Error("订阅目录为空");
  return rows;
}
module.exports = { pageSnapshot, comparePages, stockFacts, summarize };
