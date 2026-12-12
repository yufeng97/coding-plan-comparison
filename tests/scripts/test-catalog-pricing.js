"use strict";
const assert = require("node:assert/strict");
const {
  structuredFacts,
  registry,
} = require("../../scripts/build/official-pricing/structured-offers");
const {
  tencent,
  xfyun,
} = require("../../scripts/build/official-pricing/more-subscriptions");
const { auditFeed } = require("../../scripts/build/update-official-pricing");
const { mimo } = require("../../scripts/build/official-pricing/catalog-plans");

// 包年按年度表取实付。相同名称的团队档只有席位单价，不能借用个人年价。
{
  const table = (names, period, prices, credits) =>
    "<table>" + [["", ...names], ["定价", ...prices], ["每" + period + "额度", ...credits.map(n => n + " 亿 Credits")]]
      .map(values => "<tr>" + values.map(v => "<td>" + v + "</td>").join("") + "</tr>").join("") + "</table>";
  const names = ["Lite", "Standard", "Pro", "Max"];
  const month = table(names, "月", names.map(() => "$6/月，¥39/月"), [1, 2, 3, 4]);
  const year = table(names, "年", names.map(() => "$63.36/年，¥408/年"), [12, 24, 36, 48]);
  const team = table(names.slice(1), "月", names.slice(1).map(() => "$16/席/月，¥99/席/月"), [2, 3, 4]);
  const facts = mimo(month + year + team);
  assert.equal(facts[0].patch.annualTotal, 408);
  assert.equal(facts[0].patch.priceY, 34);
  assert.equal(facts[4].patch.annualTotal, undefined);
  assert.throws(() => mimo(month + team), /无法唯一/);
  assert.throws(() => mimo(month + year.replace("12 亿", "15 亿") + team), /额度口径/);
  assert.throws(() => mimo(month + year + year.replace("408", "388") + team), /无法唯一/);
}
const item = {
  vendor: "Fixture",
  id: "plan-1000",
  plan: "Solo",
  priceM: 12,
  seat: false,
  cur: "USD",
  quota: "100 credits/月",
};
const base = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: "Solo",
  brand: { name: "Fixture" },
  additionalProperty: {
    "@type": "PropertyValue",
    name: "Included monthly credits",
    value: 800,
    unitText: "credits/month",
  },
  offers: {
    "@type": "Offer",
    availability: "https://schema.org/InStock",
    price: 14,
    priceCurrency: "USD",
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      price: 14,
      priceCurrency: "USD",
      priceType: "https://schema.org/RegularPrice",
      billingIncrement: 1,
      unitCode: "MON",
    },
  },
};
const wrap = (v) =>
  '<script type="application/ld+json">' + JSON.stringify(v) + "</script>";
const facts = (raw, plan = item) =>
  structuredFacts(raw, [plan], "Fixture", "https://example.org/pricing");
assert.deepEqual(facts(wrap(base))[0].patch, {
  priceM: 14,
  quota: "800 credits/月",
});
assert.equal(facts(JSON.stringify(base))[0].patch.priceM, 14);
assert.equal(
  facts(wrap(base), { ...item, quota: "100 credits/月，五小时单独限制" })[0]
    .patch.quota,
  undefined,
);
for (const patch of [
  { renewalOnly: true },
  { cur: "EUR" },
  { seat: true },
  { priceM: null },
  { sameAs: "plan-1002" },
])
  assert.equal(facts(wrap(base), { ...item, ...patch }).length, 0);
for (const change of [
  (x) => (x.brand.name = "Other"),
  (x) => (x.name = "Solo Annual"),
  (x) => (x.offers.priceSpecification.unitCode = "ANN"),
  (x) => (x.offers.priceSpecification.billingIncrement = 12),
  (x) =>
    (x.offers.priceSpecification.priceType = "https://schema.org/SalePrice"),
  (x) => (x.offers.priceValidUntil = "2026-12-31"),
  (x) => (x.offers.seller = { name: "Marketplace" }),
  (x) => (x.offers.price = 100),
  (x) => (x.offers.priceSpecification.validForMemberTier = "legacy"),
  (x) => (x.offers.priceSpecification.priceCurrency = "CAD"),
]) {
  const v = structuredClone(base);
  change(v);
  assert.equal(facts(wrap(v)).length, 0);
}
assert.equal(facts("<!--" + wrap(base) + "-->").length, 0);
assert.equal(facts("<template>" + wrap(base) + "</template>").length, 0);
assert.equal(facts(wrap(base) + wrap(base)).length, 0);
const brokenNav = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem" "position":1,"name":"Home","item":"https://example.org/"}]}</script>';
assert.deepEqual(facts(brokenNav), []);
assert.equal(facts(brokenNav + wrap(base))[0].patch.priceM, 14);
assert.throws(() => facts(brokenNav.replace("BreadcrumbList", "Product") + wrap(base)), /JSON/);
assert.throws(() => facts(brokenNav.replace('"position":1', '"position":1,"offers":{}') + wrap(base)), /JSON/);
assert.throws(() => facts(wrap(base) + '<script type="application/ld+json">{"@type":"Product"</script>'), /JSON/);
const ids = registry.flatMap((v) => v.sources.flatMap((s) => s.ids));
assert.equal(ids.length, new Set(ids).size);
const { PLANS } = require("../../scripts/lib/load-data").loadRepoData(require("node:path").resolve(__dirname, "../.."), ["PLANS"]);
for (const {vendor, sources} of registry) {
  for (const {url, ids} of sources) {
    for (const id of ids) {
      const p = PLANS.find(plan => plan.id === id);
      assert.equal(p?.vendor, vendor, id);
      assert.equal(p?.url, url, id + " 必须匹配目录 URL，跳转后的官网另记 canonical");
    }
  }
}
function grid(rows) {
  return (
    "<table>" +
    rows
      .map(
        (r) => "<tr>" + r.map((c) => "<td>" + c + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</table>"
  );
}
const prices = (n) =>
  grid([
    ["套餐", "用量限制", "价格", "适用场景"],
    ...["Lite", "Standard", "Pro", "Max"].map((key, i) => [
      ["体验套餐", "基础套餐", "进阶套餐", "专业套餐"][i] + " （" + key + "）",
      "每订阅月 800 积分",
      n + "元/月",
      "个人",
    ]),
  ]);
const common = "<h2>通用 Token Plan 套餐</h2>",
  hy = "<h2>Hy Token Plan 套餐</h2>";
const body = common + prices(40) + hy + prices(25);
assert.equal(tencent(body)[0].patch.priceM, 40);
assert.throws(() => tencent(hy + prices(25) + common + prices(40)));
assert.throws(() => tencent(common + prices(40) + prices(25) + hy));
const fact = tencent(body)[0],
  pp = {
    ...item,
    vendor: "腾讯云 TokenHub",
    cur: "CNY",
    id: fact.id,
    plan: fact.name,
    quota: "每订阅月 780 积分。另有单独核查的计量公式",
  };
const r = auditFeed(
  {
    vendor: pp.vendor,
    url: "https://example.org/plans",
    cur: "CNY",
    parse: tencent,
  },
  body,
  {
    PLANS: [
      pp,
      ...tencent(body)
        .slice(1)
        .map((f) => ({ ...pp, id: f.id, plan: f.name })),
    ],
  },
  new Date(),
);
assert.equal(
  r.records[0].patch.quota,
  "每订阅月 800 积分。另有单独核查的计量公式",
);
console.log("目录核价：常规月计价、未知/促销、套餐分组与附加条件保留通过");
