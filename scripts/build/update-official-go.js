"use strict";
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { loadRepoData } = require("../lib/load-data");
const { syncPricingAudit } = require("./sync-pricing-audit");
const { fetchOfficialSource } = require("../news/network");
const { elements, replaceDelimited, stripElements } = require("../news/html-scan");
const { plainText } = require("../news/feed");

const DOCS = "https://opencode.ai/docs/console/go/";
const MODELS = "https://opencode.ai/inference/go/v1/models";
const VENDOR = "OpenCode (Anomaly/SST)";
const tiers = [
  { id: "plan-0040", name: "Go", key: "go", usage: "Lower-cost access to the models below" },
  { id: "plan-0089", name: "Go Plus", key: "go-plus", usage: "Higher usage limits across the models below" },
];
const examples = [
  ["glm-5.3", "GLM-5.3"],
  ["glm-5.3-flash", "GLM-5.3 Flash"],
  ["deepseek-v4.1-flash", "DeepSeek V4.1 Flash"],
  ["kimi-k3", "Kimi K3"],
];

function readTerms(html, activeTiers) {
  const markup = stripElements(replaceDelimited(html, "<!--", "-->", () => " "), ["script", "style", "template"]);
  const tables = [...elements(markup, ["table"])].map(({ inner }) =>
    [...elements(inner, ["tr"])].map((row) => [...elements(row.inner, ["th", "td"])].map((cell) => plainText(cell.inner))));
  const pricing = tables.filter(([header]) => header?.join("|") === "Plan|Price|Included usage");
  if (pricing.length !== 1) throw new Error("无法唯一识别官方套餐价格表");
  const prices = activeTiers.map(({ name, usage }) => {
    const rows = pricing[0].filter(([label]) => label === name);
    if (rows.length !== 1 || rows[0].length !== 3 || (name === "Go Teams" ? !/^Every member gets their own limits, \$[\d.]+\/month higher than Go on every model$/.test(rows[0][2]) : rows[0][2] !== usage)) throw new Error("套餐行或适用范围发生变化：" + name);
    const pattern = name === "Go Teams" ? /^\$(0|[1-9]\d*)(?:\.(\d{1,2}))?\/member\/month$/ : /^\$(0|[1-9]\d*)(?:\.(\d{1,2}))?\/month$/;
    const match = pattern.exec(rows[0][1]);
    const value = match && Number(match[1] + "." + (match[2] || "0"));
    if (!value || !Number.isFinite(value) || value > Number.MAX_SAFE_INTEGER / 100) throw new Error("无法核实常规美元月费：" + name);
    if (name === "Go Teams") {
      const seats = [...plainText(markup).matchAll(/Go Teams covers every member of the workspace at \$([\d.]+) per member per month, starting from one member\./g)];
      if (seats.length !== 1 || Number(seats[0][1]) !== value) throw new Error("无法核实 Go Teams 最低席位或席位单价");
    }
    return value;
  });
  const headings = [...elements(markup, ["h2"])];
  const sections = headings.filter((h) => /\bid="usage-limits"/.test(h.attrs));
  if (sections.length !== 1) throw new Error("无法唯一识别官方额度说明");
  const section = sections[0];
  const next = headings.find((h) => h.index > section.index);
  const terms = plainText(markup.slice(section.end, next?.index));
  if (!terms.includes("The paid models you use on Go share one allowance.") ||
      !terms.includes("if you use only that model over the month.") ||
      !/monthly allowance resets (?:every month of your billing cycle|when a new paid period starts)\./.test(terms)) throw new Error("官方共享额度或月度周期规则发生变化");
  function percent(window) {
    const values = [...terms.matchAll(new RegExp("The " + window + " limit is (\\d{1,3})% of your monthly allowance\\.", "g"))];
    const value = values.length === 1 ? Number(values[0][1]) : 0;
    if (value < 1 || value > 100) throw new Error("无法核实额度窗口：" + window);
    return value;
  }
  const rolling = percent("5-hour"), weekly = percent("weekly");
  if (rolling > weekly) throw new Error("额度窗口比例矛盾");
  return { prices, rolling, weekly };
}

function buildAudit(plans, html, catalog, now, includeTeam = false) {
  const activeTiers = includeTeam ? [...tiers, {id:"plan-0240",name:"Go Teams",key:"go-teams",usage:""}] : tiers;
  const { prices, rolling, weekly } = readTerms(html, activeTiers);
  if (catalog?.object !== "list" || !Array.isArray(catalog.data) || catalog.has_more === true || catalog.next) throw new Error("官方模型清单不完整");
  const models = examples.map(([id]) => {
    const matches = catalog.data.filter((model) => model?.id === id);
    if (matches.length !== 1 || matches[0].object !== "model" || matches[0].owned_by !== "opencode") throw new Error("无法核实模型身份：" + id);
    return matches[0].go?.monthly_usage;
  });
  const checkedAt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  function source(url, evidence) {
    const hash = crypto.createHash("sha256").update(evidence).digest("hex").slice(0, 16);
    return { id: "opencode-official-" + hash, url, evidence, checkedAt, retrievedAt: now.toISOString() };
  }
  const terms = source(DOCS, activeTiers.map((t, i) => t.name + " $" + prices[i] + (t.key === "go-teams" ? "/member/month, starting from one member" : "/month")).join("；") +
    "。付费模型共享每个付费周期的额度，5 小时 " + rolling + "%，每周 " + weekly + "%。");
  const amounts = activeTiers.map((tier) => examples.map(([id, label], i) => {
    const value = models[i]?.[tier.key];
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > Number.MAX_SAFE_INTEGER / 100) throw new Error("无有效月度美元上限：" + id + "/" + tier.key);
    return label + " $" + value;
  }).join("、"));
  const limits = source(MODELS, activeTiers.map((t, i) => t.key + " monthly_usage：" + amounts[i]).join("；"));
  const observations = [];
  const records = activeTiers.flatMap((tier, i) => {
    const matches = plans.filter((p) => p.id === tier.id);
    const p = matches[0];
    if (matches.length !== 1 || p.vendor !== VENDOR || p.plan !== "OpenCode " + tier.name ||
        p.cat !== (tier.key === "go-teams" ? "team" : "tool") || p.region !== "intl" || p.url !== DOCS || p.cur !== "USD" || p.seat !== (tier.key === "go-teams") ||
        p.windowPeriod !== "5h" || p.billingUnit || p.renewalOnly || p.availability || p.sameAs ||
        p.autoRenewMonthly != null || p.singleMonthPrice != null) throw new Error("正式套餐的身份、单位或窗口发生变化：" + tier.id);
    const candidate = { priceM: prices[i], quota: (tier.key === "go-teams" ? "从 1 名成员起售，每名成员的付费模型共享该成员的月度额度。" : "付费模型共享月度额度。") + "5 小时为月额度的 " + rolling + "%，每周为 " + weekly +
      "%。整月只用一种模型时的美元上限示例：" + amounts[i] + "。各模型不可相加。" };
    observations.push({ id: p.id, url: DOCS, fields: candidate, supportingUrl: MODELS });
    const changes = Object.entries(candidate).filter(([field, value]) => p[field] !== value);
    if (!changes.length) return [];
    return [{ kind: "plan", id: p.id, vendor: VENDOR, name: p.plan, status: "changed", checkedAt,
      sourceIds: [terms.id, limits.id], reason: "自动核对官方套餐表、共享额度窗口和指定模型的 monthly_usage；只复核月费及额度示例。",
      old: Object.fromEntries(changes.map(([field]) => [field, p[field]])), patch: Object.fromEntries(changes) }];
  });
  return { sources: [terms, limits], records, observations };
}

async function readOfficial(url, mime) {
  const { response, text, finalURL } = await fetchOfficialSource(url, { headers: { Accept: mime }, timeoutMs: 30000 });
  if (finalURL !== url || response.status !== 200 || response.headers.get("content-type")?.split(";")[0].trim() !== mime) throw new Error("官方来源的地址、状态或内容类型发生变化：" + url);
  return text;
}

async function main() {
  const root = path.resolve(__dirname, "../..");
  const [html, json] = await Promise.all([readOfficial(DOCS, "text/html"), readOfficial(MODELS, "application/json")]);
  const { PLANS } = loadRepoData(root, ["PLANS"]);
  const now = new Date();
  const audit = buildAudit(PLANS, html, JSON.parse(json), now);
  if (!audit.records.length) { console.log("OpenCode Go、Go Plus 月费与额度示例均无变化"); return; }
  const dir = fs.mkdtempSync(path.join(root, "data/audit/.official-go-"));
  try {
    const input = path.join(dir, "audit.json");
    fs.writeFileSync(input, JSON.stringify({ records: audit.records, sources: audit.sources }));
    syncPricingAudit(root, { incremental: true, input, now });
    for (const row of audit.records) console.log(row.id, row.name, JSON.stringify(row.old), "→", JSON.stringify(row.patch));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
if (require.main === module) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
module.exports = { buildAudit };
