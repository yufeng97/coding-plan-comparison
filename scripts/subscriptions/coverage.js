"use strict";
const dimensions = { price:"价格", quota:"额度", availability:"上下架" };
const states = { matched:"已比对", different:"有差异", observed:"新证据", pending:"待核" };

function quotaKind(finding) {
  if (!finding.values.length) return "待核";
  // 旧解析器返回完整中文额度说明。只有识别到数量和单位才归入数值类。
  // 仅有数字（如模型版本、5 小时或周一 00:00）不能证明核到了用量上限。
  const measured = finding.values.some(v => {
    if (v.field === "detail") return Array.isArray(v.actual) && !v.label.includes("窗口");
    if (v.field !== "quota") return Array.isArray(v.actual) || typeof v.actual === "number";
    return /(?:\$[\d,.]+|[\d,.]+\s*(?:亿\s*)?(?:AI )?(?:credits?|flows?|tokens?|条|次|积分|倍|×|%|行|席位)|(?:每日补充|最多)\s*[\d,]+ 小时|[\d,]+\/5h)/i.test(v.actual);
  });
  return measured ? "含数值" : "仅限额规则";
}

// 仅比较同一永久 ID 的取证情况。新收录、移除或访问失败都不能充当跨周涨跌。
function coverageOf(rows, previous) {
  const prior = new Map();
  if (previous?.version === 1 && Array.isArray(previous.rows)) {
    for (const row of previous.rows) {
      if (!row || typeof row.id !== "string" || prior.has(row.id) ||
        !Object.keys(dimensions).every(k=>Object.hasOwn(states,row[k]?.state))) {
        throw Error("上期周报缺少可比字段或存在重复永久 ID");
      }
      prior.set(row.id,row);
    }
  }
  const same = rows.filter(r=>prior.has(r.id));
  const fields = {};
  for (const key of Object.keys(dimensions)) {
    const counts = Object.fromEntries(Object.keys(states).map(state => [state,rows.filter(r=>r[key].state===state).length]));
    const has = row => row[key].state !== "pending";
    fields[key] = {
      counts, covered:rows.length-counts.pending,
      gained:same.filter(r=>has(r) && !has(prior.get(r.id))).map(r=>r.id),
      lost:same.filter(r=>!has(r) && has(prior.get(r.id))).map(r=>r.id),
    };
  }
  return { comparable:same.length, fields,
    measured:rows.filter(r=>quotaKind(r.quota)==="含数值").length,
    rulesOnly:rows.filter(r=>quotaKind(r.quota)==="仅限额规则").length };
}
module.exports = { dimensions, states, coverageOf, quotaKind };
