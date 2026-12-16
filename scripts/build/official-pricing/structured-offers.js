"use strict";
const {
  elements,
  replaceDelimited,
  stripElements,
} = require("../../news/html-scan");
const { amount } = require("./parse");
const registry = require("./structured-sources.json");

// Only explicit recurring list prices from the publisher may change a directory entry.
const schema = /^https?:\/\/schema\.org\/?$/;
// CodeArts omits a comma in a breadcrumb. Recognize only a flat navigation list
// so that malformed, ambiguous or nested offers still stop the whole price check.
function navigationOnly(raw) {
  const fixed = raw.replace(/("@type"\s*:\s*"ListItem")\s+(?="position"\s*:)/g, "$1,");
  if (fixed === raw) return false;
  try {
    const nav = JSON.parse(fixed);
    return nav?.["@type"] === "BreadcrumbList" && schema.test(nav["@context"]) &&
      Object.keys(nav).length === 3 && Array.isArray(nav.itemListElement) &&
      nav.itemListElement.every(item =>
        item?.["@type"] === "ListItem" && Object.keys(item).length === 4 &&
        Number.isInteger(item.position) && typeof item.name === "string" && typeof item.item === "string");
  } catch { return false; }
}

function products(html) {
  const result = [];
  const page = stripElements(
    replaceDelimited(html, "<!--", "-->", () => ""),
    ["template", "noscript"],
  );
  const blocks = /^\s*[\[{]/.test(html)
    ? [{ attrs: 'type="application/ld+json"', inner: html }]
    : elements(page, ["script"]);
  for (const tag of blocks) {
    if (!/(?:^|\s)type\s*=\s*["']application\/ld\+json["']/i.test(tag.attrs))
      continue;
    let parsed;
    try {
      parsed = JSON.parse(tag.inner);
    } catch {
      if (navigationOnly(tag.inner)) continue;
      throw Error("官网商品结构化数据不是有效 JSON");
    }
    for (const root of [].concat(parsed)) {
      if (!root || !schema.test(String(root["@context"]))) continue;
      const graph = Array.isArray(root["@graph"]) ? root["@graph"] : [];
      for (const item of [root, ...graph]) {
        if (
          item?.["@type"] === "Product" &&
          (item === root || !Object.hasOwn(item, "@context"))
        )
          result.push(item);
      }
    }
  }
  return result;
}

function monthPrice(product, item, source) {
  const offer = product.offers;
  if (
    !offer ||
    offer["@context"] ||
    Array.isArray(offer) ||
    offer["@type"] !== "Offer" ||
    offer.availability !== "https://schema.org/InStock"
  )
    return null;
  const price = offer.priceSpecification;
  if (
    !price ||
    price["@context"] ||
    Array.isArray(price) ||
    price["@type"] !== "UnitPriceSpecification" ||
    price.priceCurrency !== item.cur ||
    price.unitCode !== "MON" ||
    Number(price.billingIncrement) !== 1 ||
    (price.billingDuration && price.billingDuration !== "P1M")
  )
    return null;
  // An explicit regular rate distinguishes the default subscription from trials and introductory prices.
  if (price.priceType !== "https://schema.org/RegularPrice") return null;
  if (
    [offer, price].some((v) =>
      [
        "availabilityStarts",
        "availabilityEnds",
        "leaseLength",
        "advanceBookingRequirement",
        "eligibleDuration",
        "validFrom",
        "validThrough",
        "priceValidUntil",
        "eligibleCustomerType",
        "eligibleTransactionVolume",
        "eligibleQuantity",
        "eligibleRegion",
        "ineligibleRegion",
        "membershipPointsEarned",
        "validForMemberTier",
        "valueAddedTaxIncluded",
        "referenceQuantity",
        "billingStart",
      ].some((k) => k in v),
    )
  )
    return null;
  if (
    product.isVariantOf ||
    product.hasVariant ||
    product.audience ||
    offer.seller ||
    offer.offeredBy ||
    (offer.priceCurrency && offer.priceCurrency !== item.cur)
  )
    return null;
  for (const url of [product.url, offer.url].filter(Boolean))
    if (new URL(url, source).origin !== new URL(source).origin) return null;
  const value = amount(String(price.price));
  if (offer.price != null && amount(String(offer.price)) !== value) return null;
  return value;
}

function structuredFacts(html, plans, vendor, source) {
  const catalog = products(html);
  const facts = [];
  for (const item of plans) {
    if (
      item.vendor !== vendor ||
      item.seat ||
      item.availability ||
      item.renewalOnly ||
      item.billingUnit ||
      item.sameAs ||
      item.autoRenewMonthly != null ||
      item.singleMonthPrice != null ||
      item.priceM == null ||
      ["team", "api"].includes(item.cat) ||
      item.purchaseCountries?.length
    )
      continue;
    const named = catalog.filter(
      (p) =>
        p.name === item.plan &&
        (p.brand?.name === vendor || p.brand === vendor),
    );
    if (named.length !== 1) continue;
    const priceM = monthPrice(named[0], item, source);
    if (priceM === null) continue;
    const patch = { priceM };
    // A positive number of credits is only comparable to an existing single monthly credit allowance.
    const credits = []
      .concat(named[0].additionalProperty || [])
      .filter(
        (v) =>
          v &&
          v["@type"] === "PropertyValue" &&
          v.name === "Included monthly credits" &&
          v.unitText === "credits/month",
      );
    if (
      credits.length === 1 &&
      /^[\d,]+ credits\/月$/.test(item.quota || "") &&
      /^\d+$/.test(String(credits[0].value))
    ) {
      const value = amount(String(credits[0].value));
      patch.quota = value + " credits/月";
    }
    const evidence =
      vendor +
      " | " +
      item.plan +
      " | InStock, RegularPrice, " +
      priceM +
      " " +
      item.cur +
      "/month" +
      (patch.quota ? " | " + patch.quota : "");
    facts.push({
      id: item.id,
      kind: "plan",
      name: item.plan,
      seat: false,
      patch,
      evidence,
    });
  }
  return facts;
}

function catalogJobs(data, now, read, audit) {
  // Several related products share the same source. Download it once per run.
  const requests = new Map();
  function readOnce(url) {
    if (!requests.has(url))
      requests.set(
        url,
        Promise.resolve().then(() => read(url)),
      );
    return requests.get(url);
  }
  return registry.flatMap(({ vendor, sources }) =>
    sources
      .map(({ url, canonical, ids }) => {
        const target = canonical || url;
        const items = data.PLANS.filter(
          (p) => p.vendor === vendor && p.url === url && ids.includes(p.id),
        );
        return {
          name: vendor + " " + target,
          optional: true,
          planCount: items.length,
          run: async () => {
            const facts = structuredFacts(
              await readOnce(target),
              items.filter((p) => !data.isRetiredPlan?.(p)),
              vendor,
              target,
            );
            const verified = { records: [], sources: [], observations: [], count: 0 };
            for (const item of facts) {
              const selected = items.find((p) => p.id === item.id);
              const report = audit(
                { vendor, url: target, cur: selected.cur, parse: () => [item] },
                "",
                data,
                now,
              );
              verified.records.push(...report.records);
              verified.sources.push(...report.sources);
              verified.observations.push({ id: item.id, url: target, fields: item.patch, availability: "listed" });
              verified.count++;
            }
            return { ...verified, pending: items.length - verified.count };
          },
        };
      })
      .filter((job) => data.PLANS.some((p) => p.vendor === vendor)),
  );
}

module.exports = { products, structuredFacts, catalogJobs, registry };
