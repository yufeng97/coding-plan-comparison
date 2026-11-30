"use strict";
const { elements } = require("../../news/html-scan");
const {
  visible,
  one,
  amount,
  table,
  row,
  htmlTables,
  plan,
} = require("./parse");
// Replace only the allowance at the beginning of an existing quota. Extra clauses
// (e.g. pooling, tariffs or bundled products) are independently maintained.
function prefix(entry, pattern) {
  return { ...entry, quotaPrefix: pattern };
}
function tencent(raw) {
  const headings = [...elements(raw, ["h2", "h3", "h4"])];
  const section = (name) => headings.filter((h) => visible(h.inner) === name);
  const common = section("通用 Token Plan 套餐"),
    hy = section("Hy Token Plan 套餐");
  if (common.length !== 1 || hy.length !== 1 || common[0].end >= hy[0].index)
    throw Error("无法区分通用与 Hy Token Plan");
  const t = htmlTables(raw.slice(common[0].end, hy[0].index)).filter(
    (t) => t[0].join("|") === "套餐|用量限制|价格|适用场景",
  );
  if (t.length !== 1) throw Error("缺少通用套餐表");
  return ["Lite", "Standard", "Pro", "Max"].map((name, i) => {
    const r = row(
      t[0],
      ["体验套餐", "基础套餐", "进阶套餐", "专业套餐"][i] + " （" + name + "）",
    );
    one(r[1], /^每订阅月 [\d,]+ 积分$/);
    return prefix(
      plan(
        "plan-017" + (4 + i),
        "通用 Token Plan " + name,
        { priceM: amount(one(r[2], /^([\d.]+)元\/月$/)[1]), quota: r[1] },
        r.slice(0, 3).join(" | "),
      ),
      /^每订阅月 [\d,]+ 积分(?=。|$)/,
    );
  });
}
function lkeap(raw) {
  const t = htmlTables(raw).filter(
    (t) => t[0].join("|") === "套餐内容|Lite 套餐|Pro 套餐",
  );
  if (t.length !== 1) throw Error("无法匹配腾讯云 Coding Plan 套餐表");
  return ["Lite", "Pro"].map((name, i) => {
    const q = row(t[0], "用量限制")[i + 1],
      p = row(t[0], "原价")[i + 1];
    one(
      q,
      /^每 5 小时：最多约 [\d,]+ 次请求 每周：最多约 [\d,]+ 次请求 每订阅月：最多约 [\d,]+ 次请求$/,
    );
    return plan(
      "plan-020" + (2 + i),
      "腾讯云 Coding Plan " + name,
      {
        priceM: amount(one(p, /^([\d.]+)元\/月$/)[1]),
        quota: q.replace(/ 次请求 /g, " 次请求；"),
      },
      [name, p, q].join(" | "),
    );
  });
}
function xfyun(raw) {
  const t = htmlTables(raw).filter(
    (t) =>
      t[0].join("|") === "套餐类型|价格|支持模型|用量限制" &&
      t.some((r) => r[0] === "高效版" && /^¥[\d.]+ \/ 月$/.test(r[1])),
  );
  if (t.length !== 1) throw Error("无法唯一区分讯飞月付与季付表");
  return ["高效版", "速通版"].map((name, i) => {
    const r = row(t[0], name);
    const price = one(
      r[1],
      /^¥([\d.]+) \/ 月(?:，限时首月优惠：¥[\d.]+ \/ 月)?$/,
    );
    one(
      r[3],
      /^(?:每 5 小时：最多约 [\d,]+ 次请求；每周：最多约 [\d,]+ 次请求；)?每订阅月：最多约 [\d,]+ 次请求$/,
    );
    return prefix(
      plan(
        "plan-008" + (2 + i),
        "Astron Coding Plan " + name,
        {
          priceM: amount(price[1]),
          quota: i
            ? "月请求额度上限 " + one(r[3], /约 ([\d,]+) 次请求$/)[1]
            : "请求额度上限：" +
              r[3]
                .match(/[\d,]+(?= 次请求)/g)
                .map((n, j) => n + ["/5h", "/周", "/月"][j])
                .join("、"),
        },
        r[0] + " | " + r[1] + " | " + r[3],
      ),
      i
        ? /^月请求额度上限 [\d,]+(?=；|$)/
        : /^请求额度上限：[\d,]+\/5h、[\d,]+\/周、[\d,]+\/月(?=；|$)/,
    );
  });
}
function lovable(md) {
  const expanded = md.replace(/^> ?/gm, "");
  return ["Pro", "Business"].map((name, i) => {
    const group = one(
      expanded,
      new RegExp(
        "\\[accordion\\] " +
          name +
          " tiers([\\s\\S]+?)(?=\\[/accordion\\]|\\[accordion\\]|$)",
      ),
    );
    const r = row(
      table(group[1], ["Monthly credits", "Monthly billing", "Annual billing"]),
      "100",
    );
    const monthly = amount(one(r[1], /^\\?\$([\d,.]+)$/)[1]);
    const annual = amount(
      one(r[2], /^\\?\$([\d,.]+) \(\\?\$[\d,.]+\/month\)$/)[1],
    );
    return plan(
      "plan-013" + (4 + i),
      name + "（100 credits）",
      {
        priceM: monthly,
        annualTotal: annual,
        priceY: Math.round((annual / 12) * 100) / 100,
      },
      name + " | " + r.join(" | "),
    );
  });
}
function aws(raw) {
  const t = visible(raw);
  const price = one(
    t,
    /Amazon Q Developer offers two pricing tiers\. Free Tier: Advanced capabilities at zero cost Pro Tier: Expanded limits \$([\d.]+)\/mo\. per user/,
  );
  const caps = one(
    t,
    /Included agentic requests \(Q&A chat, agentic coding\) ([\d,]+) agentic requests per month Included \(with limits\) Amazon Q Developer transformation capability for Java upgrades \* ([\d,]+) lines of code per month ([\d,]+) lines of code per month per user pooled at account level/,
  );
  return [
    plan(
      "plan-0144",
      "Amazon Q Developer Free",
      {
        priceM: 0,
        quota:
          caps[1] +
          " 次 agentic 请求/月；Java 代码转换 " +
          caps[2] +
          " 行/月。",
      },
      price[0] + "; " + caps[0],
    ),
    prefix(
      plan(
        "plan-0145",
        "Amazon Q Developer Pro",
        {
          priceM: amount(price[1]),
          quota:
            "更高 agentic 请求额度；Java 转换 " +
            caps[3] +
            " 行/月（账户级池化）",
        },
        price[0] + "; " + caps[0],
        true,
      ),
      /^更高 agentic 请求额度；Java 转换 [\d,]+ 行\/月（账户级池化）(?=；|$)/,
    ),
  ];
}
function factory(raw) {
  const t = visible(raw);
  const m = one(
    t,
    /Pro Pro Plus Max \$([\d.]+) \/ mo per individual .{1,160}?Get Pro Arrow Right Icon \$([\d.]+)\/mo per individual Everything in Pro, and: • ~([\d.]+)x the usage of Pro Get Plus Arrow Right Icon \$([\d.]+)\/mo per individual Everything in Pro, and: • ~([\d.]+)x the usage of Pro Get Max/,
  );
  return ["Pro", "Plus", "Max"].map((name, i) =>
    prefix(
      plan(
        ["plan-0079", "plan-0080", "plan-0081"][i],
        "Droid " + name,
        {
          priceM: amount(m[[1, 2, 4][i]]),
          ...(i
            ? { quota: "约 " + m[i === 1 ? 3 : 5] + "× Pro 滚动限额" }
            : {}),
        },
        m[0],
      ),
      i ? /^约 [\d.]+× Pro 滚动限额(?=；|$)/ : null,
    ),
  );
}
function canopy(raw) {
  const m = one(
    visible(raw),
    /Coding Plan Pro Bundle \$ ([\d.]+) Per month, billed monthly Subscribe Supported models:/,
  );
  return [
    plan("plan-0088", "Coding Plan Pro Bundle", { priceM: amount(m[1]) }, m[0]),
  ];
}
function mistral(raw) {
  const t = visible(raw);
  const pro = one(
    t,
    /Verified students can get Mistral Pro for \$[\d.]+ \/ month \(normally \$([\d.]+)\)/,
  );
  const monthly = one(
    t,
    /Full access to Vibe for all-day coding and long-running tasks\. \$([\d.]+) \/mo Excluding taxes/,
  );
  if (monthly[1] !== pro[1]) throw Error("教育价与常规定价口径发生变化");
  const team = one(
    t,
    /Team Secure, collaborative workspace for teams building with AI\. \$([\d.]+) \/user\/mo Excluding taxes/,
  );
  return [
    plan(
      "plan-0029",
      "Mistral Vibe Pro",
      { priceM: amount(monthly[1]) },
      monthly[0] + "; " + pro[0],
    ),
    plan(
      "plan-0030",
      "Mistral Vibe Team",
      { priceM: amount(team[1]) },
      team[0],
      true,
    ),
  ];
}
module.exports = {
  tencent,
  lkeap,
  xfyun,
  lovable,
  aws,
  factory,
  canopy,
  mistral,
};
