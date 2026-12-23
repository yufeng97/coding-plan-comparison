"use strict";
const assert = require("node:assert/strict");
const {
  auditFeed,
  collect,
} = require("../../scripts/build/update-official-pricing");
const {
  googleApi,
} = require("../../scripts/build/official-pricing/model-prices");
const {
  zenmux, cline,
} = require("../../scripts/build/official-pricing/catalog-plans");
const {
  freebuff, amp, minimax,
} = require("../../scripts/build/official-pricing/subscriptions");
const { mistral } = require("../../scripts/build/official-pricing/more-subscriptions");

const now = new Date("2026-11-30T23:00:00Z");
const feed = {
  vendor: "Freebuff",
  url: "https://freebuff.com/plans",
  parse: freebuff,
};
const source =
  "Free $0 / month No card required 30 hours refilled daily Unlimited messages per session Per day DeepSeek V4.1 Flash 15 hrs or DeepSeek V4.1 Flash Fast 10 hrs Start for free " +
  "Starter $ 8 / month 50 hours refilled daily 30 hours monthly bonus Plus $ 25 / month 80 hours refilled daily 50 hours monthly bonus Pro $ 60 / month 130 hours refilled daily 100 hours monthly bonus " +
  "Starter ($8 a month or $75 a year), Plus ($25 a month or $235 a year) and Pro ($60 a month or $560 a year). Your daily hours reset at midnight in your local timezone.";
const item = {
  id: "plan-0225",
  vendor: feed.vendor,
  plan: "Free（广告支持）",
  cur: "USD",
  seat: false,
  priceM: 0,
  quota: "定价页免费档写每日补充 10 小时，本地时区午夜重置。只用一种模型时，卡片列出 DeepSeek V4.1 Flash 5 小时或 Flash Fast 3 小时。保留地区说明。",
};
const paid = ["Starter", "Plus", "Pro"].map((plan,i) => ({
  ...item, id:"plan-024" + (7+i), plan, priceM:[8,25,60][i], priceY:[6.25,19.58,46.67][i], annualTotal:[75,235,560][i],
}));
const data = { PLANS: [item, ...paid], API_PRICES: [] };
// Older catalog rows may be retired only by their audit status.
assert.throws(() =>
  auditFeed(
    feed,
    source,
    { ...data, isRetiredPlan: (p) => p.id === item.id },
    now,
  ),
);
const audited = auditFeed(feed, source, data, now);
assert.equal(audited.records.length, 1);
assert.deepEqual(audited.records[0].old, { quota: item.quota });
assert.match(audited.records[0].patch.quota, /每日补充 30 小时.*Flash 15 小时.*Fast 10 小时。保留地区说明。/);
assert.equal(audited.count, 4);
assert.deepEqual(auditFeed(feed, source.replace("$235", "$230"), data, now).records[1].patch, {annualTotal:230,priceY:19.17});
assert.equal(audited.sources[0].url, feed.url);
const current = { ...item, ...audited.records[0].patch };
assert.deepEqual(
  auditFeed(feed, source, { PLANS: [current, ...paid] }, now).records,
  [],
);
for (const changed of [
  { cur: "CNY" },
  { seat: true },
  { renewalOnly: true },
  { plan: "Pro" },
  { id: "plan-0230" },
])
  assert.throws(() =>
    auditFeed(feed, source, { PLANS: [{ ...item, ...changed }, ...paid] }, now),
  );
for (const ambiguous of [
  source + source,
  source.replace("$8 a month", "$6 a month"),
  source.replace("midnight", "noon"),
  "",
])
  assert.throws(() => auditFeed(feed, ambiguous, data, now));
const ampCard = "Unlimited self-hosted Orbs & runners, free Individual $21 ∕ mo. Megawatt Gigawatt Everything in Hobby, plus: Use tokens from anywhere Use your ChatGPT, Claude & other subs Bring your own keys (BYOK) $18 of Amp credits each month 45,000 Orb minutes each month Get Megawatt";
const ampTiers = ampCard.replace("Megawatt Gigawatt", "Megawatt 20 Megawatt 50 50 Megawatt 100 100 Gigawatt")
  .replace("$21", "$20").replace("$18", "$20");
assert.equal(amp(ampTiers)[0].patch.priceM, 20);
assert.equal(amp(ampTiers.replace("mo. Megawatt", "mo. USD Megawatt"))[0].patch.priceM, 20);
assert.throws(() => amp(ampTiers.replace("mo. Megawatt", "mo. CAD Megawatt")));
assert.throws(() => amp(ampTiers.replace("$20", "$50")), /选中档/);
const ampProviders = ampTiers.replace("mo. Megawatt", "mo. USD Megawatt")
  .replace("Bring your own keys (BYOK)", "Use your own providers (BYOK) Use Amp credits")
  .replace("Orbs & runners", "orbs & runners").replace("Orb minutes", "orb minutes");
assert.deepEqual(amp(ampProviders)[0].patch, amp(ampTiers)[0].patch);
for (const [from, to] of [
  ["USD", "CAD"], ["$20 ∕", "$50 ∕"], ["$20 of", "$50 of"],
  ["each month", "each year"], ["orb minutes each month", "orb minutes each year"],
  ["runners, free", "runners, paid"], ["Use Amp credits", "Buy extra credits"],
]) assert.throws(() => amp(ampProviders.replace(from, to)));
assert.throws(() => amp(ampProviders + " " + ampProviders));
assert.equal(amp(ampCard)[0].patch.priceM, 21);
assert.match(amp(ampCard)[0].patch.quota, /\$18 Amp credits.*45,000 分钟/);
assert.throws(() => amp(ampCard.replace("each month", "each year")));
const vibe = "USD ($) Pro Full access to Vibe for all-day coding and long-running tasks. $14.99 /mo Excluding taxes Team Secure, collaborative workspace for teams building with AI. $24.99 /user/mo Excluding taxes";
assert.deepEqual(mistral(vibe).map(f => f.patch.priceM), [14.99,24.99]);
assert.throws(() => mistral(vibe.replace("USD", "CAD")));
assert.throws(() => mistral(vibe + vibe));
const oldPlan = "Token Plan 停止售卖。按原价格和原有权益持续续费。iOS 端购买的订阅，受 App Store 订阅规则限制，当前周期结束后将无法续费。已关闭的自动续费无法重新开启。无法切回 Token Plan。\n" +
  "| 当前 Token Plan 档位 | 可升级的 M Plan 档位 |\n| - | - |\n| Plus | Go、Explore、Build、Scale |\n| Max | Explore、Build、Scale |\n| Ultra | Build、Scale |";
const legacy = minimax(oldPlan);
assert.throws(() => minimax(oldPlan.replace("Scale", "Unknown")));
const renewals = legacy.map(f => ({ ...item, vendor:"MiniMax", id:f.id, plan:f.name, cur:"CNY", renewalOnly:true, note:f.patch.note.replace(" 或 Scale", "") + "其他说明。" }));
const notices = auditFeed({vendor:"MiniMax",cur:"CNY",url:"https://platform.minimax.cn/docs/m-plan/token-plan-notice.md",parse:minimax,renewalOnly:true}, oldPlan, {PLANS:renewals}, now);
assert.equal(notices.records.length, 3);
assert.ok(notices.records.every(r => r.entitlementsOnly && r.patch.note.endsWith("或 Scale，升级后不能切回。其他说明。")));
const columns = ["Feature", "Free Tier", "Paid Tier, per 1M tokens in USD"];
function priceDoc(rate) {
  const rows = [
    columns,
    ["Input price", "Free", rate],
    ["Output price (including thinking tokens)", "Free", "$5"],
    ["Context caching price", "Free", "$0.1"],
  ];
  const table = rows
    .map((r) => r.map((c) => "* " + c).join("\n"))
    .join("\n---\n");
  return ["Carbon", "Hydrogen", "Neon", "Argon"]
    .map(
      (n) =>
        "## Gemini 4 " +
        n +
        ' {% id="gemini-4-' +
        n.toLowerCase() +
        '" %}\n{% tab title="Standard" %}\n{% table %}\n' +
        table +
        "\n{% /table %}\n{% /tab %}",
    )
    .join("\n");
}
const markup = ["Carbon", "Hydrogen", "Neon", "Argon"].map(name =>
  '## Gemini 4 ' + name + ' {#gemini-4-' + name.toLowerCase() + '}\nStandard\n\n<table>\n' +
  [["Feature","Free Tier","Paid Tier, per 1M tokens in USD"], ["Input price","Free","$4.00"],
    ["Output price (including thinking tokens)","Free","$20.00"], ["Context caching price","Free","$0.20"]]
    .map(row => "<tr>" + row.map(value => "<td>" + value + "</td>").join("") + "</tr>").join("\n") + "</table>"
).join("\n");
assert.deepEqual(googleApi(markup, now)[0].patch, { inUSD: 4, outUSD: 20, apiCache: 0.2 });
assert.throws(() => googleApi(markup.replace("Standard", "Batch"), now));
assert.throws(() => googleApi(markup.replace("in USD", "in CAD"), now));
assert.throws(() => googleApi(markup + "\n" + markup, now));
const currentGoogle = markup
  .replace(/^## Gemini 4 Argon[\s\S]*$/m, "")
  .replace(/^## Gemini 4 (Carbon|Hydrogen|Neon)/gm, "## Gemini $1");
const afterArgonRetirement = new Date("2026-12-20T16:00:00Z");
assert.deepEqual(
  googleApi(currentGoogle, afterArgonRetirement).map(fact => fact.name),
  ["Gemini 4 Carbon", "Gemini 4 Hydrogen", "Gemini 4 Neon"],
);
assert.throws(() => googleApi(currentGoogle, now));
assert.throws(() => googleApi(currentGoogle.replace("gemini-4-carbon", "gemini-4-neon"), afterArgonRetirement));
const legacyClineQuote = "ClinePass is a — **$9.99/month** — monthly subscription with **2-5x the API rate limits** of standard access";
assert.equal(cline(legacyClineQuote)[0].patch.priceM, 9.99);
const closedCline = "> Cline is joining Replit. New Cline account sign-ups are closed, and Cline credits and ClinePass work until January 15, 2027. See [what's changing](https://docs.cline.bot/joining-replit.md).\n" + legacyClineQuote;
const clineFeed = { vendor: "Cline", url: "https://docs.cline.bot/getting-started/clinepass.md", parse: cline, retiredPlanId: "plan-0118" };
const retiredCline = { id: "plan-0118", vendor: "Cline", plan: "ClinePass（已停售）", cur: "USD", seat: false, availability: "retired" };
const closedAudit = auditFeed(clineFeed, closedCline, {PLANS:[retiredCline], API_PRICES:[]}, afterArgonRetirement);
assert.equal(closedAudit.count, 0);
assert.deepEqual(closedAudit.records, []);
assert.throws(() => auditFeed(clineFeed, closedCline, {PLANS:[{...retiredCline, availability: undefined}], API_PRICES:[]}, afterArgonRetirement));
assert.throws(() => auditFeed(clineFeed, "", {PLANS:[retiredCline], API_PRICES:[]}, afterArgonRetirement));
assert.throws(() => auditFeed(clineFeed, legacyClineQuote, {PLANS:[retiredCline], API_PRICES:[]}, afterArgonRetirement));
const dated = priceDoc(
  "$1 through November 30, 2026. $2 starting December 1, 2026.",
);
assert.equal(
  googleApi(dated, new Date("2026-12-01T07:59:59Z"))[0].patch.inUSD,
  1,
);
assert.equal(
  googleApi(dated, new Date("2026-12-01T08:00:00Z"))[0].patch.inUSD,
  2,
);
assert.throws(() => googleApi(dated.replace("December 1", "December 2"), now));
assert.throws(() => googleApi(dated.replace("in USD", "in CAD"), now));
assert.throws(() =>
  googleApi(dated.replace('title="Standard"', 'title="Batch"'), now),
);
assert.throws(() => zenmux("<html><h1>Temporarily unavailable</h1></html>"));
const withCatalog = {
  ...data,
  PLANS: [...data.PLANS, { ...item, vendor: "Replit", id: "plan-0141", plan: "Core", url: "https://replit.com/pricing" }],
};
collect(withCatalog, now, async (url) => {
  if (url === feed.url) return source;
  throw Error("fixture source unavailable");
})
  .then((result) => {
    assert.equal(result.count, 4);
    assert.equal(result.records.length, 1);
    assert.equal(result.coverage.filter((s) => s.ok).length, 1);
    assert.equal(result.failures.length, result.coverage.length - 2);
    const missing = result.coverage.find(s => s.optional);
    assert.equal(missing.ok, false);
    assert.equal(missing.count, 0);
    assert.equal(missing.pending, 1);
    assert.match(missing.error, /fixture source unavailable/);
    console.log(
      "多厂商核价：身份、币种、窗口、日期边界、重复运行及单来源失败隔离通过",
    );
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
