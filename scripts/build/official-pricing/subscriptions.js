"use strict";
const {
  visible,
  one,
  amount,
  table,
  row,
  htmlTables,
  usd,
  plan,
} = require("./parse");

function kiro(raw) {
  const doc = visible(raw);
  const labels = ["FREE", "PRO", "PRO\\+", "PRO MAX", "POWER"];
  const rows = ["Free", "Pro", "Pro+", "Pro Max", "Power"].map((name, i) => {
    const match = one(
      doc,
      new RegExp(
        "KIRO " +
          labels[i] +
          " \\$([\\d,.]+) per " +
          (i ? "user / month" : "month") +
          " ([\\d,]+) credits\\b",
      ),
    );
    return plan(
      "plan-00" + (74 + i),
      name,
      { priceM: amount(match[1]), quota: match[2] + " credits/月" },
      match[0],
    );
  });
  const team = one(
    doc,
    /Credit pooling for teams of (\d+) or more \$([\d,.]+) per seat \/ month ([\d,]+) included credits \/ seat \/ month \$([\d.]+) per additional credit/,
  );
  rows.push(
    plan(
      "plan-0241",
      "Teams（Credit pooling）",
      {
        priceM: amount(team[2]),
        quota:
          "至少 " +
          team[1] +
          " 席；每席每月 " +
          team[3] +
          " credits 汇入团队共享池，加购 $" +
          team[4] +
          "/credit。",
      },
      team[0],
      true,
    ),
  );
  return rows;
}
function kimchi(raw) {
  const text = visible(raw);
  const coder = one(
    text,
    /Coder For individual developers who want full access\. \$([\d.]+) \/mo Get Started Everything in Open source , plus: Includes \$([\d.]+) monthly credits .{1,120}?Max (\d+) seats Max (\d+) team\b/,
  );
  const teams = one(
    text,
    /Teams For teams collaborating and shipping together\. \$([\d.]+) \/seat \/mo Book a call Everything in Coder , plus: (.{1,200}?)Max (\d+) seats Unlimited teams/,
  );
  if (
    /credit/i.test(teams[2]) ||
    /credit/i.test(
      text.slice(
        teams.index + teams[0].length,
        text.indexOf("More details Enterprise", teams.index),
      ),
    )
  )
    throw new Error("Teams 出现独立 credits 条款，须核对归属");
  const addon = one(
    text,
    /Code Review AI-powered pull-request review, available as an add-on\.(.{1,650}?)\$([\d.]+) \/user \/mo Request Access Unlimited Repos/,
  );
  if (!addon[1].includes("Findings count against your budget caps"))
    throw new Error("Code Review 预算口径变更");
  return [
    plan(
      "plan-0227",
      "Coder",
      {
        priceM: amount(coder[1]),
        quota:
          "每月含 $" +
          coder[2] +
          " 模型 credits；最多 " +
          coder[3] +
          " 席位、" +
          coder[4] +
          " 个团队。",
      },
      coder[0],
    ),
    plan(
      "plan-0228",
      "Teams",
      {
        priceM: amount(teams[1]),
        quota:
          "包含 Coder 权益；官网未单列 Teams 的月度 credits 或逐席发放规则。最多 " +
          teams[3] +
          " 席位，团队数不限。",
      },
      teams[0],
      true,
    ),
    plan(
      "plan-0242",
      "Code Review（附加项）",
      {
        priceM: amount(addon[2]),
        quota: "仓库数不限；审查发现计入现有预算上限，独立推理额度未列明。",
      },
      addon[0],
      true,
    ),
  ];
}
function copilot(raw) {
  const md = raw.startsWith("{") ? JSON.parse(raw).body : raw;
  const individual = table(md, [
    "Plan",
    "Price per month",
    "Base credits",
    "Flex allotment",
    "Total monthly AI credits",
  ]);
  const org = table(md, [
    "Plan",
    "Price per granted seat per month",
    "GitHub AI Credits per user per month",
  ]);
  const records = ["Pro", "Pro+", "Max"].map((n, i) => {
    const r = row(individual, "Copilot " + n);
    if (amount(r[2]) + amount(r[3]) !== amount(r[4]))
      throw new Error("基础与弹性 credits 不等于合计");
    return plan(
      "plan-009" + (i + 1),
      n,
      {
        priceM: usd(r[1]),
        quota:
          r[4] + " AI credits/月（基础 " + r[2] + " + 弹性 " + r[3] + "）。",
      },
      r.join(" | "),
    );
  });
  const shared = one(md, /These licenses contribute credits to a shared pool/);
  for (const [i, n] of ["Business", "Enterprise"].entries()) {
    const r = row(org, "Copilot " + n);
    amount(r[2]);
    records.push(
      plan(
        "plan-009" + (i + 4),
        n,
        {
          priceM: usd(r[1]),
          quota: r[2] + " AI credits/席/月，汇入共享额度池。",
        },
        r.join(" | ") + "; " + shared[0],
        true,
      ),
    );
  }
  const access = one(
    md,
    /Provides the same feature and model eligibility as Copilot Enterprise, with a \$([\d.]+) seat charge for users with a GitHub Enterprise Cloud license or \$([\d.]+) USD per user per month for Copilot Standalone\. Metered usage is billed separately, with no included allowance\./,
  );
  for (const [i, n] of [
    "Copilot access（Cloud 许可席位）",
    "Copilot access Standalone",
  ].entries()) {
    records.push(
      plan(
        "plan-023" + (3 + i),
        n,
        {
          priceM: amount(access[i + 1]),
          quota: "不含 AI credits，使用量单独计费。",
        },
        access[0],
        true,
      ),
    );
  }
  return records;
}
function glm(md, cn) {
  const caps = table(
    md,
    cn
      ? ["套餐类型", "5 小时积分", "每周积分"]
      : ["Plan Type", "5-Hour Credits", "Weekly Credits"],
  );
  const names = ["Lite", "Pro", "Max"];
  const estimates = cn
    ? table(md, [
        "缓存命中率",
        "模型",
        "Lite（亿 Tokens/周）",
        "Pro（亿 Tokens/周）",
        "Max（亿 Tokens/周）",
      ]).filter((r) => r[0] === "95%" && r[1] === "GLM-5.4")
    : htmlTables(md)
        .filter(
          (t) =>
            t[0]?.[0] === "Cache Hit Rate" &&
            t[0]
              .slice(2)
              .map((h) => h.replace(/\s|\\/g, ""))
              .join("|") ===
              "Lite(MTokens/week)|Pro(MTokens/week)|Max(MTokens/week)",
        )
        .flatMap((t) =>
          t.filter(
            (r) => r[0] === "95%" && r[1].replace(/‑/g, "-") === "GLM-5.4",
          ),
        );
  if (estimates.length !== 1)
    throw new Error("无法唯一匹配 GLM-5.4 每周估算与单位");
  return names.map((n, i) => {
    const r = row(caps, n + (cn ? " 套餐" : ""));
    amount(r[1]);
    amount(r[2]);
    const range = estimates[0][i + 2];
    if (!/^[\d.,]+[–～-][\d.,]+$/.test(range))
      throw new Error("预计用量区间无法核实");
    return plan(
      "plan-" + String((cn ? 157 : 31) + i).padStart(4, "0"),
      "GLM Coding V3 " + n,
      {
        quota:
          r[1] +
          " credits/5 小时，" +
          r[2] +
          " credits/周。95% 缓存命中时，GLM-5.4 官方估算每周 " +
          range +
          (cn ? " 亿" : " 百万") +
          " tokens。",
      },
      r.join(" | ") +
        "; 95%, GLM-5.4, " +
        range +
        (cn ? " 亿" : " M") +
        " tokens/week",
    );
  });
}
function openai(md) {
  const t = htmlTables(md, ["TableWrapper"]).filter(
    (t) => t[0]?.join("|") === "Model|Plus|Standard Business",
  );
  if (
    t.length !== 1 ||
    !md.includes("local messages per five-hour period") ||
    !md.includes("Pro plans currently have no five-hour limit.")
  )
    throw new Error("Codex 消息或适用范围有变");
  const rows = t[0].slice(1).filter((r) => r.length !== 1);
  if (
    !rows.length ||
    new Set(rows.map((r) => r[0])).size !== rows.length ||
    rows.some(
      (r) =>
        r.length !== 3 ||
        !/^GPT-[\w. -]+$/.test(r[0]) ||
        r.slice(1).some((s) => !/^[\d,]+-[\d,]+$/.test(s)),
    )
  )
    throw new Error("Codex 估算表结构有变");
  const plus = one(
    md,
    /name="Plus"\s+subtitle="[^"]+"\s+price="\$([\d.]+)"\s+interval="\/month"/,
  );
  const business = one(
    md,
    /name="Business"(?:(?!name=")[\s\S]){1,1200}?\$(\d+(?:\.\d+)?) per user per month when billed monthly/,
  );
  const makeQuota = (i) =>
    "本地消息/5 小时（官方估算）：" +
    rows.map((r) => r[0] + " " + r[i]).join("、") +
    " 条。另有每周上限，云任务消耗可能更高。";
  const records = [
    plan(
      "plan-0010",
      "ChatGPT Plus",
      { priceM: amount(plus[1]), quota: makeQuota(1) },
      plus[0] + "; " + rows.map((r) => r[0] + " " + r[1]).join(", "),
    ),
    plan(
      "plan-0014",
      "ChatGPT Business",
      { priceM: amount(business[1]), quota: "标准席位：" + makeQuota(2) },
      "USD " +
        business[1] +
        "/user/month billed monthly; " +
        rows.map((r) => r[0] + " " + r[2]).join(", "),
      true,
    ),
  ];
  const pro = one(md, /Plans at \$(\d+), \$(\d+), or \$(\d+) USD per month/);
  for (const [i, n] of ["100", "200", "500"].entries()) {
    if (n !== pro[i + 1]) throw new Error("Pro 价格档身份发生变化");
    records.push(
      plan(
        "plan-001" + (1 + i),
        "ChatGPT Pro（$" + n + "）",
        {
          priceM: amount(n),
          quota: "目前没有五小时上限；具体用量与重置时间见账户用量页。",
        },
        pro[0] + "; Pro plans currently have no five-hour limit.",
      ),
    );
  }
  return records;
}
function meta(raw) {
  const text = visible(raw);
  const shared = one(
    text,
    /Your plan has a five-hour allowance and a weekly allowance\. Both limits apply, separately from your monthly billing cycle\./,
  );
  const ordinary = one(
    text,
    /Everyday Usage Access to Muse Ember, Muse Spark, Muse Wonder and Muse Image Send (\d+)-(\d+) prompts every 5 hours/,
  );
  return ["Everyday", "High", "Power", "Maximum"].map((name, i) => {
    const m = i
      ? one(
          text,
          new RegExp(
            name +
              " Usage Everything from the (?:Everyday|High|Power) Usage plan .{0,150}?(\\d+)x more usage than the Everyday Usage plan",
          ),
        )
      : ordinary;
    return plan(
      "plan-022" + (1 + i),
      "Muse Code " + name + " Usage",
      {
        quota:
          (i
            ? "Everyday 的 " + m[1] + " 倍用量"
            : "每 5 小时 " + m[1] + "–" + m[2] + " 条提示") +
          "；另有每周上限，官网未公布固定周条数。",
      },
      m[0] + "; " + shared[0],
    );
  });
}
function freebuff(raw) {
  const text = visible(raw);
  const free = one(text, /\bFree \$0 \/ month No card required (\d+) hours refilled daily Unlimited messages per session Per day DeepSeek V4\.1 Flash (\d+) hrs or DeepSeek V4\.1 Flash Fast (\d+) hrs Start for free/);
  one(text, /Your daily hours reset at midnight in your local timezone\./);
  const entry = plan("plan-0225", "Free（广告支持）", {
    priceM: 0,
    quota: "定价页免费档写每日补充 " + free[1] + " 小时，本地时区午夜重置。只用一种模型时，卡片列出 DeepSeek V4.1 Flash " + free[2] + " 小时或 Flash Fast " + free[3] + " 小时。",
  }, free[0]);
  const quotaPrefix = /^定价页免费档写每日补充 \d+ 小时，本地时区午夜重置。只用一种模型时，卡片列出 DeepSeek V4\.1 Flash \d+ 小时或 Flash Fast \d+ 小时。/;
  // 付费卡片与 FAQ 的月费须一致。年费只取明确的年度总额，分模型小时表不跨档套用。
  const paid = ["Starter", "Plus", "Pro"].map((name, index) => {
    const card = one(text, new RegExp("\\b" + name + " \\$\\s*([\\d.]+) / month \\d+ hours refilled daily \\d+ hours monthly bonus"));
    const faq = one(text, new RegExp("\\b" + name + " \\(\\$([\\d.]+) a month or \\$([\\d.]+) a year\\)"));
    const priceM = amount(card[1]), annualTotal = amount(faq[2]);
    if (!priceM || !annualTotal || priceM !== amount(faq[1])) throw Error("Freebuff 月付与年付报价不一致：" + name);
    return plan("plan-024" + (7 + index), name, { priceM, annualTotal, priceY: Number((annualTotal / 12).toFixed(2)) }, card[0] + " / " + faq[0]);
  });
  return [{ ...entry, quotaPrefix }, ...paid];
}
function amp(raw) {
  const text = visible(raw);
  const m = one(
    text,
    /Individual \$([\d.]+) ∕ mo\.(?: USD)? Megawatt(?: 20 Megawatt 50 50 Megawatt 100 100)? Gigawatt Everything in Hobby, plus: Use tokens from anywhere Use your ChatGPT, Claude & other subs (?:Bring your own keys \(BYOK\)|Use your own providers \(BYOK\) Use Amp credits) \$([\d.]+) of Amp credits each month ([\d,]+) [Oo]rb minutes each month\b/,
  );
  if (text.includes("Megawatt 20") && (amount(m[1]) !== 20 || amount(m[2]) !== 20)) throw Error("Amp 当前选中档与 Megawatt 20 不符");
  amount(m[3]);
  one(text, /Unlimited self-hosted [Oo]rbs & runners, free/);
  one(text, /Get Megawatt/);
  return [
    plan(
      "plan-0127",
      "Individual（Megawatt）",
      {
        priceM: amount(m[1]),
        quota:
          "每月含 $" + amount(m[2]) + " Amp credits，以及 " + m[3] +
          " 分钟托管 orb。自建 orb 和 runner 免费。自带 API key 或外部订阅时，推理用量按对应账户计。",
      },
      m[0],
    ),
  ];
}
function ark(raw) {
  const text = visible(raw).replace(/[\u200b\s]+/g, " ");
  const hours = one(
    text,
    /每(\d+)小时限额：根据首次请求发生时间，以 (\d+) 小时为周期定时刷新限额/,
  );
  if (hours[1] !== hours[2]) throw new Error("方舟请求窗口不一致");
  const week = one(
    text,
    /周限额：每周([一二三四五六日]) (\d\d:\d\d:\d\d) 重置周限额/,
  );
  const month = one(
    text,
    /月限额：每订阅月第 (\d+) 日 (\d\d:\d\d:\d\d) 重置月限额/,
  );
  one(text, /Lite 套餐 .{1,80}Pro 套餐/);
  one(text, /套餐用量信息可在 开通管理页面 查看/);
  return ["Lite", "Pro"].map((name, i) =>
    plan(
      "plan-021" + i,
      "方舟 Coding Plan " + name,
      {
        quota:
          hours[1] +
          " 小时窗口从首次请求起算；每周" +
          week[1] +
          " " +
          week[2] +
          " 重置周限额；每订阅月第 " +
          month[1] +
          " 日 " +
          month[2] +
          " 重置月限额。具体额度见开通管理页。",
      },
      [hours[0], week[0], month[0]].join("；"),
    ),
  );
}
function minimax(md) {
  one(md, /Token Plan 停止售卖/);
  one(md, /按原价格和原有权益持续续费/);
  one(
    md,
    /iOS 端购买的订阅，受 App Store 订阅规则限制，当前周期结束后将无法续费/,
  );
  const migration = table(md, ["当前 Token Plan 档位", "可升级的 M Plan 档位"]);
  return ["Plus", "Max", "Ultra"].map((name, i) => {
    const target = row(migration, name)[1];
    if (!/^(?:Go、)?(?:Explore、)?Build(?:、Scale)?$/.test(target))
      throw new Error("MiniMax 升级目标不明确");
    const note =
      "停止新售。已开启自动续费的订阅保留原价与权益，关闭后不能重启；MiniMax Code iOS 购买的订阅到期不能续费。可升级到 " +
      target.replace(/、([^、]+)$/, " 或 $1") +
      "，升级后不能切回。";
    one(md, /已关闭的自动续费无法重新开启/);
    one(md, /无法切回 Token Plan/);
    const fact = plan(
      "plan-016" + (4 + i),
      "Token Plan " + name + "（老用户续费）",
      { note },
      name + " → " + target + "；原价续订及 iOS 例外",
    );
    return { ...fact, notePrefix: /^停止新售。已开启自动续费的订阅保留原价与权益，关闭后不能重启；MiniMax Code iOS 购买的订阅到期不能续费。可升级到 [^。]+，升级后不能切回。/ };
  });
}
module.exports = {
  kiro,
  kimchi,
  copilot,
  glm,
  openai,
  meta,
  freebuff,
  amp,
  ark,
  minimax,
};
