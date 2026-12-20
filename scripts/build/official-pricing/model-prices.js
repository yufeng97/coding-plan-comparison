"use strict";
const { one, amount, table, row, plan, visible } = require("./parse");
function teamGlm(md) {
  const r = row(
    table(md, ["套餐类型", "5 小时积分", "每周积分"]),
    "团队标准版",
  );
  const estimates = table(md, [
    "缓存命中率",
    "模型",
    "团队标准版（亿 Tokens/周）",
    "团队高级版（亿 Tokens/周）",
  ]).filter((r) => r[0] === "95%" && r[1] === "GLM-5.4");
  if (estimates.length !== 1 || !/^[\d.]+～[\d.]+$/.test(estimates[0][2]))
    throw new Error("团队估算列无法核实");
  amount(r[1]);
  amount(r[2]);
  return [
    plan(
      "plan-0160",
      "GLM Coding Plan 团队标准版",
      {
        quota:
          "每席 " +
          r[1] +
          " credits/5 小时、" +
          r[2] +
          " credits/周。95% 缓存命中时，GLM-5.4 每周约 " +
          estimates[0][2] +
          " 亿 tokens。",
      },
      r.join(" | ") + "; " + estimates[0].join(" | "),
      true,
    ),
  ];
}
function anthropicPlans(raw) {
  const text = visible(raw);
  const pro = one(
    text,
    /Pro For everyday work \$[\d.]+ Per month with annual subscription discount \( \$(\d+) billed up front\)\. \$(\d+) if billed monthly\./,
  );
  const rows = [
    plan(
      "plan-0002",
      "Claude Pro",
      {
        priceM: amount(pro[2]),
        annualTotal: amount(pro[1]),
        priceY: Math.round((amount(pro[1]) / 12) * 100) / 100,
      },
      pro[0],
    ),
  ];
  for (const [i, name] of ["Standard", "Premium"].entries()) {
    const m = one(
      text,
      new RegExp(
        name +
          " seat .{0,120}?Per seat / month if billed annually\\. \\$([\\d.]+) if billed monthly\\.",
      ),
    );
    rows.push(
      plan(
        "plan-000" + (5 + i),
        i ? "Claude Team（Premium 席位）" : "Claude Team（标准席位）",
        { priceM: amount(m[1]) },
        m[0],
        true,
      ),
    );
  }
  return rows;
}
function api(model, patch, evidence) {
  return { kind: "api", id: model, name: model, patch, evidence };
}
function openaiApi(md) {
  const section = one(
    md,
    /### Standard pricing data\s+([\s\S]+?)(?:\n\s*\n(?=\S)|$)/,
  )[1];
  const rows = table(section, [
    "Model",
    "Short context input",
    "Short context output",
    "Short context cached input",
    "Short context 30m write",
    "Short context 12h write",
    "Long context input",
    "Long context output",
    "Long context cached input",
    "Long context 30m write",
    "Long context 12h write",
  ]);
  return ["gpt-6.2-astra", "gpt-6.2-sol", "gpt-6.1-terra"].map((name) => {
    const r = row(rows, name);
    const values = r.slice(1, 4).map((c) => amount(one(c, /^\$([\d.]+)$/)[1]));
    return api(
      name,
      { inUSD: values[0], outUSD: values[1], apiCache: values[2] },
      "Standard, short context, USD/1M tokens: " + r.slice(0, 4).join(" | "),
    );
  });
}
function anthropicApi(md) {
  const rows = table(md, [
    "Model",
    "Base input tokens",
    "5m cache writes",
    "1h cache writes",
    "Cache hits and refreshes",
    "Output tokens",
  ]);
  return ["Claude Fable 5.2", "Claude Mythos 5.2"].map((name) => {
    const price = (cell) =>
      amount(one(cell, /^\$([\d.]+) \/ MTok(?:<sup>\d+<\/sup>)?$/)[1]);
    const r = row(
      rows.map((r) => [
        r[0].replace(
          / \(\[limited availability\]\(https:\/\/support\.claude\.com\/[^)]+\)\)$/,
          "",
        ),
        ...r.slice(1),
      ]),
      name,
    );
    return api(
      name,
      { inUSD: price(r[1]), outUSD: price(r[5]), apiCache: price(r[4]) },
      r.join(" | "),
    );
  });
}
// AI Studio 同时存在旧版文档标签和新版 Markdown 内嵌表格。只读当前型号的标准费率。
function googleStandardRows(section) {
  if (section.includes("<table>")) {
    const html = one(section, /^Standard\s*<table>([\s\S]*?)<\/table>/m)[1];
    return [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) =>
      [...row.matchAll(/<(th|td)>([\s\S]*?)<\/\1>/g)].map(([, , cell]) => cell.trim()),
    );
  }
  const tab = one(section, /\{% tab title="Standard" %\}([\s\S]*?)\{% \/tab %\}/)[1];
  return one(tab, /\{% table %\}([\s\S]*?)\{% \/table %\}/)[1]
    .trim().split(/\n\s*---\s*\n/)
    .map(block => block.trim().split(/^\s*\* /m).slice(1).map(s => s.trim()));
}

function googleApi(md, now) {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const price = (cell) => {
    const m =
      /^\$([\d.]+)(?: through ([A-Za-z]+ \d{1,2}, \d{4})\.\s+\$([\d.]+) starting ([A-Za-z]+ \d{1,2}, \d{4})\.)?$/.exec(
        cell.trim(),
      );
    if (!m) throw new Error("Google 价格单位或生效日期有变");
    if (!m[2]) return amount(m[1]);
    const end = Date.parse(m[2] + " 00:00:00 GMT"),
      start = Date.parse(m[4] + " 00:00:00 GMT");
    if (start - end !== 86400000) throw new Error("Google 价格区间不连续");
    return amount(
      date < new Date(start).toISOString().slice(0, 10) ? m[1] : m[3],
    );
  };
  // Google retired Argon on 2026-12-15. Existing projects route to Carbon;
  // retain the historical Argon quote instead of refreshing it from another model.
  const tiers = ["Carbon", "Hydrogen", "Neon"];
  if (date < "2026-12-15") tiers.push("Argon");
  return tiers.map((tier) => {
    const name = "Gemini 4 " + tier;
    const slug = "gemini-4-" + tier.toLowerCase();
    const match = one(md, new RegExp(
      "^## Gemini (?:4 )?" + tier + ' +(?:\\{% id="' + slug + '" %\\}|\\{#' + slug + '\\})([\\s\\S]*?)(?=^## |(?![\\s\\S]))', "m",
    ));
    const parts = googleStandardRows(match[1]);
    if (
      parts[0]?.join("|") !== "Feature|Free Tier|Paid Tier, per 1M tokens in USD"
    )
      throw new Error("Google 价格表头有变");
    const cells = [
      "Input price",
      "Output price (including thinking tokens)",
      "Context caching price",
    ].map((n) => {
      const r = row(parts, n);
      if (r.length !== 3) throw new Error("Google 列数有变");
      return r[2]
        .replace(
          /\s*Implicit caching only \(explicit caching is not supported\)\.\s*$/,
          "",
        )
        .trim();
    });
    return api(
      name,
      {
        inUSD: price(cells[0]),
        outUSD: price(cells[1]),
        apiCache: price(cells[2]),
      },
      name + " Standard, paid USD/1M: " + cells.join(" | "),
    );
  });
}
module.exports = {
  teamGlm,
  anthropicPlans,
  openaiApi,
  anthropicApi,
  googleApi,
};
