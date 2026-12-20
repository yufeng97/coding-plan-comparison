"use strict";
const {
  one,
  amount,
  table,
  row,
  visible,
  htmlTables,
  plan,
} = require("./parse");
function unique(tables, headers, filter = (_t) => true) {
  const candidates = tables.filter(
    (t) => t[0]?.join("|") === headers.join("|") && filter(t),
  );
  // Some billing pages render identical desktop and mobile tables.
  const matches = [
    ...new Map(candidates.map((t) => [JSON.stringify(t), t])).values(),
  ];
  if (matches.length !== 1)
    throw new Error("无法唯一匹配套餐表：" + headers.join("/"));
  return matches[0];
}
function id(n) {
  return "plan-" + String(n).padStart(4, "0");
}
function mimo(raw) {
  const tables = htmlTables(raw);
  const groups = [
    ["Lite", "Standard", "Pro", "Max"],
    ["Standard", "Pro", "Max"],
  ];
  const annual = unique(tables, ["", ...groups[0]], (t) =>
    t.some((r) => r[0] === "每年额度"),
  );
  const yearlyPrices = row(annual, "定价");
  const yearlyCredits = row(annual, "每年额度");
  return groups.flatMap((names, g) => {
    const t = unique(tables, ["", ...names], (t) =>
        t.some((r) => r[0] === "每月额度"),
      ),
      rates = row(t, "定价"),
      quotas = row(t, "每月额度");
    if ([rates, quotas, ...(!g ? [yearlyPrices, yearlyCredits] : [])].some(r => r.length !== names.length + 1))
      throw Error("MiMo 价格或额度列数与档位不符");
    return names.map((n, i) => {
      const cell = rates[i + 1],
        quota = quotas[i + 1];
      const price = one(
        cell,
        g
          ? /^\$[\d.]+\/席\/月，¥([\d,.]+)\/席\/月$/
          : /^\$[\d.]+\/月，¥([\d,.]+)\/月$/,
      );
      const credits = (value) => amount(one(value, /^([\d,.]+) 亿 Credits$/)[1]);
      const monthly = credits(quota);
      let yearly = {};
      if (!g) {
        const annualTotal = amount(one(yearlyPrices[i + 1], /^\$[\d.]+\/年，¥([\d,.]+)\/年$/)[1]);
        if (!monthly || credits(yearlyCredits[i + 1]) !== monthly * 12 || !annualTotal)
          throw Error("MiMo 年度价格或额度口径需要复核");
        yearly = { annualTotal, priceY: Math.round(annualTotal / 12 * 100) / 100 };
      }
      return plan(
        id((g ? 171 : 167) + i),
        g ? "Token Plan 团队 " + n : "Token Plan " + n,
        {
          priceM: amount(price[1]),
          ...yearly,
          quota: (g ? "每席每月 " : "每月 ") + quota + "。",
        },
        n + " | " + cell + " | 每月额度 " + quota + (g ? "" : " | " + yearlyPrices[i + 1] + " | 每年额度 " + yearlyCredits[i + 1]),
        !!g,
      );
    });
  });
}
function qoder(raw) {
  const tables = htmlTables(raw);
  return [
    [
      "个人体验版",
      "个人专业版（Pro）",
      "个人高级版（Pro+）",
      "个人旗舰版（Ultra）",
    ],
    [
      "团队版（Teams）",
      "企业标准版（Enterprise）",
      "企业专属版（Enterprise VPC）",
    ],
  ].flatMap((heads, g) => {
    const t = unique(tables, ["订阅版本类型", ...heads]);
    const price = row(t, "单价"),
      credits = row(t, "Credits 额度");
    const names = g
      ? ["团队版", "企业标准版", "企业专属版"]
      : ["个人体验版（Free）", "个人专业版（Pro）", "个人高级版（Pro+）"];
    return names.map((n, i) => {
      const entry = price[i + 1],
        q = credits[i + 1];
      const v = g
        ? amount(one(entry, /^([\d.]+) 元 \/ 席位·月$/)[1])
        : i
          ? amount(one(entry, /^([\d.]+) 元\/月；[\d,.]+ 元\/年/)[1])
          : entry === "免费"
            ? 0
            : NaN;
      if (!Number.isFinite(v) || !q.includes("Credits"))
        throw new Error("Qoder 计费口径有变");
      return plan(
        id((g ? 146 : 185) + i),
        n,
        { priceM: v, quota: q },
        heads[i] + " | " + entry + " | " + q,
        !!g,
      );
    });
  });
}
function zenmux(raw) {
  const tables = htmlTables(raw).filter(
    (t) =>
      t[0]?.slice(0, 5).join("|") ===
      "Plan|Monthly fee|5-hour quota|Model coverage|Bonus window resets",
  );
  if (tables.length !== 1) throw new Error("缺少 5 小时 Flows 套餐表");
  return ["Free", "Starter", "Max", "Ultra"].map((n, i) => {
    const r = row(tables[0], n);
    one(r[2], /^[\d,]+ Flows$/);
    const price = i
      ? amount(one(r[1], /^\$([\d.]+)\/mo$/)[1])
      : amount(one(r[1], /^\$(0)$/)[1]);
    return plan(
      id(46 + i),
      n,
      {
        priceM: price,
        quota:
          "每 5 小时 " +
          r[2] +
          (i
            ? "；每月另有 " + one(r[4], /^(\d+) \/ month$/)[1] + " 次窗口重置。"
            : "。"),
      },
      r.join(" | "),
    );
  });
}
function xai(raw) {
  const t = unique(htmlTables(raw), [
    "Plan",
    "Monthly",
    "Annual",
    "Included usage",
  ]);
  return ["Free", "Plus", "Premium", "Super", "Ultra"].map((n, i) => {
    const r = row(t, n);
    const priceM = amount(one(r[1], i ? /^\$([\d.]+)\/mo$/ : /^\$(0)$/)[1]);
    const patch = { priceM };
    if (i) {
      const annualTotal = amount(
        one(r[2], /^\$([\d,.]+)\/yr \(\$[\d.]+\/mo\)$/)[1],
      );
      Object.assign(patch, {
        annualTotal,
        priceY: Math.round((annualTotal / 12) * 100) / 100,
      });
    }
    return plan(id(213 + i), "X Subscription " + n, patch, r.join(" | "));
  });
}
function zed(raw) {
  const t = visible(raw),
    pro = one(
      t,
      /Pro Free Trial \$([\d.]+) per month [^.]*\. Supercharge your development\. Unlimited edit predictions \$([\d.]+) of tokens included Usage-based billing beyond \$([\d.]+)/,
    ),
    biz = one(
      t,
      /Business \$([\d.]+) per seat, per month The editor your team loves/,
    );
  if (pro[2] !== pro[3]) throw new Error("Zed 用量与超额阈值不一致");
  return [
    plan(
      "plan-0113",
      "Pro",
      {
        priceM: amount(pro[1]),
        quota:
          "每月含 $" +
          pro[2] +
          " 托管模型用量；超出按量计费，编辑预测不限次数。",
      },
      pro[0],
    ),
    plan("plan-0114", "Business", { priceM: amount(biz[1]) }, biz[0], true),
  ];
}
function cline(md) {
  // The old quote remains on the help page during the ClinePass exit period.
  // A closed subscription has no current purchase quote to record.
  if (/^> Cline is joining Replit\. New Cline account sign-ups are closed, and Cline credits and ClinePass work until January 15, 2027\./m.test(md))
    return [];
  const m = one(
    md,
    /ClinePass is a — \*\*\\?\$([\d.]+)\/month\*\* — monthly subscription [^\n]*?\*\*([\d-]+)x the API rate limits\*\* of standard access/,
  );
  return [
    plan(
      "plan-0118",
      "ClinePass",
      {
        priceM: amount(m[1]),
        quota: "开放编程模型的 API 速率上限约为标准访问的 " + m[2] + " 倍。",
      },
      m[0],
    ),
  ];
}
function augment(md) {
  const rows = table(md, ["Item", "Included"]),
    price = row(rows, "**Monthly price**")[1],
    usage = row(rows, "**Included usage**")[1],
    seats = row(rows, "**Seats**")[1];
  const pm = one(price, /^\\?\$([\d.]+) \/ month$/),
    q = one(
      usage,
      /^\\?\$([\d.]+) across LLM tokens, compute, and service fees$/,
    ),
    limit = one(seats, /^Up to (\d+) — no per-seat charge$/);
  return [
    plan(
      "plan-0115",
      "Business",
      {
        priceM: amount(pm[1]),
        quota:
          "每月含 $" +
          q[1] +
          " 用量，覆盖模型、计算与服务费。最多 " +
          limit[1] +
          " 席，无逐席费用。",
      },
      [price, usage, seats].join(" | "),
    ),
  ];
}
module.exports = { mimo, qoder, zenmux, xai, zed, cline, augment };
