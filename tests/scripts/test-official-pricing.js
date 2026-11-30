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
  zenmux,
} = require("../../scripts/build/official-pricing/catalog-plans");
const {
  freebuff,
} = require("../../scripts/build/official-pricing/subscriptions");

const now = new Date("2026-11-30T23:00:00Z");
const feed = {
  vendor: "Freebuff",
  url: "https://raw.githubusercontent.com/CodebuffAI/freebuff/main/README.md",
  parse: freebuff,
};
const source =
  "The free limited-access allowance is 5 hours a day, or 4 on a VPN or proxy. 1 hour = 5 Freebucks; free experimental models use none.";
const item = {
  id: "plan-0225",
  vendor: feed.vendor,
  plan: "Free（广告支持）",
  cur: "USD",
  seat: false,
  quota: "旧值",
};
const data = { PLANS: [item], API_PRICES: [] };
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
assert.deepEqual(audited.records[0].old, { quota: "旧值" });
assert.match(audited.records[0].patch.quota, /每日 5 小时.*每日 4 小时/);
assert.equal(audited.sources[0].url, feed.url);
const current = { ...item, ...audited.records[0].patch };
assert.deepEqual(
  auditFeed(feed, source, { PLANS: [current] }, now).records,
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
    auditFeed(feed, source, { PLANS: [{ ...item, ...changed }] }, now),
  );
for (const ambiguous of [
  source + source,
  source.replace("on a VPN", "outside a VPN"),
  "",
])
  assert.throws(() => auditFeed(feed, ambiguous, data, now));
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
collect(data, now, async (url) => {
  if (url === feed.url) return source;
  throw Error("fixture source unavailable");
})
  .then((result) => {
    assert.equal(result.count, 1);
    assert.equal(result.records.length, 1);
    assert.equal(result.coverage.filter((s) => s.ok).length, 1);
    assert.equal(result.failures.length, result.coverage.length - 1);
    console.log(
      "多厂商核价：身份、币种、窗口、日期边界、重复运行及单来源失败隔离通过",
    );
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
