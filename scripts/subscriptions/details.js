"use strict";

const { one, amount } = require("../build/official-pricing/parse");

// 每条规则显式指定官方页面、档位顺序和适用字段。共用页面仍按单档失败隔离。
const rule = (page, ids, inspect) => ({ page, ids, inspect });
const listed = { availability: "listed" };
const monthly = (priceM, cur = "USD", seat = false, unit = undefined) =>
  ({ priceM: amount(priceM), cur, seat, unit });

// 额度可能是金额、次数、倍率、并发或窗口。只比较原文和目录都有的子项，不沿用目录的其余文字。
function quota(label, pattern, ...values) {
  return { label, pattern, values: values.map(v => amount(String(v))) };
}
function restriction(label, pattern) {
  return { label, pattern, values: [] };
}

function inspectPage(spec, plan, i, page, prior) {
  const excerpts = [];
  function find(pattern) {
    const match = one(page.text, pattern);
    excerpts.push(match[0]);
    return match;
  }
  const result = spec.inspect({ find, i, plan, prior, text:page.text });
  if (result.availability === "listed" && excerpts.some(s=>/售罄|已下架|暂停新购|停止新购|sold out|no longer available|join (?:the )?waitlist/i.test(s)))
    throw Error("在售依据含有冲突的供货信息");
  const fields = {};
  const prices = ["priceM","priceY","annualTotal"];
  if (prices.some(key => result[key] !== undefined)) {
    if (result.cur !== plan.cur || result.seat !== plan.seat || result.unit !== plan.billingUnit)
      throw Error("币种、席位或计费周期变化");
    for (const key of prices) if (result[key] !== undefined) fields[key] = result[key];
  }
  const observation = { id: plan.id, url: page.url, view: page.view, fields,
    lead: result.lead, availability: result.availability, evidence: excerpts.join(" … ") };
  if (!excerpts.length) throw Error("缺少本次来源证据");
  if (result.published) {
    const { label, unknown, value } = result.published;
    one(plan.quota,unknown);
    observation["detail"] = { label, expected:null, actual:[amount(value)] };
  }
  if (result.quota) {
    const { label, pattern, values, actualText } = result.quota;
    try {
      const match = one(plan.quota, pattern);
      const expected = match.slice(1).map(amount);
      if (expected.length !== values.length) throw Error("额度单位或窗口数量不符");
      observation["detail"] = { label, expected: expected.length ? expected : actualText ? match[0] : label,
        actual: values.length ? values : actualText ?? label };
    } catch {
      // 目录文字或单位改版时，独立核实的价格与售卖状态依然有效。
      observation["gap"] = "目录额度无法按同一单位比对：" + label;
    }
  }
  return observation;
}

function supplement(specs, pages, byId, plans, observations) {
  const gaps = [];
  const catalog = new Map(plans.map(p => [p.id,p]));
  for (const spec of specs) {
    for (const [i,n] of spec.ids.entries()) {
      const id = "plan-" + String(n).padStart(4,"0");
      const plan = catalog.get(id);
      const page = pages.get(spec.page);
      if (!plan || !page || page.error || !byId.get(id).has(spec.page)) continue;
      try {
        const prior = observations.filter(o => o.id === id && o.url === page.url);
        const observation = inspectPage(spec,plan,i,page,prior);
        if (observation.gap) gaps.push({id,source:spec.page,error:observation.gap});
        observations.push(observation);
      } catch (error) {
        gaps.push({ id, source: spec.page, error: error.message.slice(0,150) });
      }
    }
  }
  return gaps;
}

module.exports = { rule, listed, monthly, quota, restriction, supplement };
