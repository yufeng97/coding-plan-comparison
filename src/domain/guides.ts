import { SERVICE_RISKS, serviceRisk, API_PRICES, PLANS, DYNAMICS, isFreeCodingEntry, isPriceConfirmed, isRetiredPlan, hasIncludedModelQuota, priceCheckOf, resolvedField } from "../generated/catalog";
import { timeline } from "./news.mjs";
import { mainlandAccessText, planPriceLabel, planTitle, RISK_GROUP } from "./core";
import { publicModelDisplayName, publicModelExactPattern, publicModelPlans } from "./benchmarks";
import { createPurchaseRules, paymentQuote } from "./picker/purchase";
import { bestPlanTokenEvidence } from "./picker/routes";
import { catalogGuideReasons, guideOffer, guideSection, guideVendors, groupsForVendor } from "./picker/vendor-guide";
import { TOOL_NAMES } from "./picker/tools";
import { apiModelId } from "./workload";
import { annualPaymentText, pickerMoney } from "./picker/payment";

const defaults = { region: "all", budget: "any", tool: "any", task: "both", priority: "price", billing: "M" };

export function planSummary(p: Plan, tool = "any") {
  const criteria = { ...defaults, tool };
  const { price, notes } = guideOffer(p, criteria, paymentQuote(p, "M"));
  const auto = paymentQuote(p, "A");
  const risk = serviceRisk(p);
  const verified = !risk && isPriceConfirmed(p) && !isRetiredPlan(p);
  const renewal = verified && auto.available && auto.monthlyNative > 0
    ? (auto.inferred ? "续费按标价估算 " : "连续包月 ") + pickerMoney(auto.renewalNative, auto.cur)
    : "";
  const [fit, , check] = verified ? catalogGuideReasons(p) : [];
  return {
    fit, check, p, name: planTitle(p), price: isRetiredPlan(p) ? "已停售" : risk ? planPriceLabel(p) : price,
    section: risk ? "历史档案" : guideSection(p),
    checked: priceCheckOf(p)?.checkedAt || "未核实", renewal, annual: verified && p.priceY != null ? annualPaymentText(p) : "",
    tools: resolvedField(p, "tools"), models: resolvedField(p, "models"), quota: resolvedField(p, "quota"), note: resolvedField(p, "note"),
    conditions: risk ? [] : [...notes, mainlandAccessText(p), createPurchaseRules(criteria).pickerToolRelationship(p)].filter(Boolean),
  };
}

export function guideOffers(tool: string, budget: string, region: string) {
  const rules = createPurchaseRules({ ...defaults, tool, budget, region });
  return rules.eligibleProfiles().map(row => row.p)
    .sort((a,b) => rules.pickerMonthlyCNY(a) - rules.pickerMonthlyCNY(b) || a.id.localeCompare(b.id));
}

export const historyPath = (id: string) => "history/" + id + "/";
const toolPath = (id: string) => "tools/" + (id === "claude" ? "claude-code" : id) + "/";
const featuredVendors: Record<string, string> = {
  "小米 MiMo": "mimo", "月之暗面 Kimi": "kimi", "智谱 BigModel": "glm", "MiniMax": "minimax", OpenAI: "openai",
};
const vendorPath = (vendor: string) => "plans/" + (featuredVendors[vendor] || groupsForVendor(vendor)
  .flatMap(group => group.plans.map(plan => plan.id)).sort()[0]) + "/";

const toolHints: Record<string, string> = {
  claude: "先确定你需要 Claude 模型，还是习惯 Claude Code 的终端操作。第三方接入使用对应厂商的模型和额度。",
  codex: "想继续使用 Codex 时，先核对是否需要 OpenAI 原生模型。支持 Codex 的其他厂商可能提供不同的模型和登录方式。",
  cursor: "分别核对编辑器席位与模型调用费用。接入自己的 Key 之前，先确认需要的补全和 Agent 功能是否可用。",
  opencode: "核对订阅 Key 的使用范围和 API 地址。能兼容接口的套餐仍可能限制第三方客户端。",
};

function modelSlug(name: string) {
  return publicModelDisplayName(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
const copilotModelFootnotes = {
  label: "GitHub 模型脚注",
  url: "https://docs.github.com/en/copilot/reference/ai-models/supported-models#footnotes"
};
const copilotPlanTable = {
  label: "GitHub 套餐模型表",
  url: "https://docs.github.com/en/copilot/get-started/plans"
};
const copilotModelRestrictions = [
  { name: "Claude Opus 4.8", offers: [{
    planIds: ["plan-0092"],
    condition: "个人年付保留原有资格。月付无资格。",
    sources: [copilotModelFootnotes],
  }] },
  { name: "Claude Sonnet 4.6", offers: [{
    planIds: ["plan-0091", "plan-0092"],
    condition: "仅个人年付 Pro 与 Pro+ 保留资格。",
    sources: [copilotModelFootnotes],
  }] },
  { name: "GPT-5.4 nano", offers: [
    {
      planIds: ["plan-0092"],
      condition: "仅在 Codex 的 Visual Studio Code 扩展可用。Copilot Chat 不提供此型号。",
      sources: [copilotModelFootnotes],
    },
    {
      planIds: ["plan-0093"],
      condition: "套餐表标为包含，模型脚注仅确认 Pro+。Max 的实际入口待核。",
      sources: [copilotPlanTable, copilotModelFootnotes],
    },
  ] },
];

type GuideItem = {date:string; title:string; url:string; summary?:string};
function announcements(curated: GuideItem[], official: typeof __OFFICIAL_NEWS__) {
  const today = new Date(Date.now() + 8*3600000).toISOString().slice(0,10);
  return timeline(DYNAMICS,curated,official).filter(n => n.date <= today).map(n => ({
    date:n.date, url:n.kind === "manual" ? n.row.url : n.item.url,
    text:n.kind === "manual" ? n.row.text : n.title + (n.kind === "curated" && n.item.summary ? " · " + n.item.summary : ""),
  }));
}
export function modelGuide(name: string, data: BenchmarkSnapshot, updates: ReturnType<typeof announcements>) {
  const match = (label: string) => modelSlug(label) === modelSlug(name);
  const apis = API_PRICES.filter(a => match(apiModelId(a)));
  const scores = (data.public?.benchmarks || []).flatMap(protocol =>
    (data.public?.scores || []).filter(s => s.benchmarkId === protocol.id && match(s.model)).map(row => ({ protocol, row })));
  const reports = data.publishedModels?.modelReports.filter(r => match(r.model)) || [];
  const pattern = publicModelExactPattern(name);
  const news = updates.filter(n => pattern.test(n.text)).slice(0, 4);
  const offers = copilotModelRestrictions.find(item => match(item.name))?.offers || [];
  const restrictions = offers.map(offer => ({
    condition: offer.condition, sources: offer.sources,
    plans: PLANS.filter(plan => offer.planIds.includes(plan.id)).map(plan => ({ id: plan.id, name: planTitle(plan) })),
  }));
  return { name, apis, scores, reports, news, restrictions };
}

// 仅提取单独成句且带明确标签的规格，避免把分档价格的起点当成上下文上限。
export function apiLimits(api: ApiPrice) {
  const fields = api.note.split(/[；。;]/).map(t => t.trim());
  const context = fields.find(t => /^上下文\s*[\d,]+[KM]?$/i.test(t));
  const output = fields.find(t => /^(?:最大输出|输出上限)\s*[\d,]+[KM]?$/i.test(t));
  return [context || "上下文未核实", output || "输出上限未核实"].join(" · ");
}

export function apiRates(api: ApiPrice) {
  if (!isPriceConfirmed(api, "api")) return "价格未核实，不作费用估算";
  const input = api.cur === "CNY" ? api.inCNY : api.inUSD;
  const output = api.cur === "CNY" ? api.outCNY : api.outUSD;
  const amount = (n?: number) => n == null ? "未公布" : (api.cur === "CNY" ? "¥" : "$") + n;
  return "每百万 tokens 输入 " + amount(input) + " · 输出 " + amount(output);
}

type Group = typeof RISK_GROUP | "工具" | "预算" | "厂商" | "模型" | "对比" | "指南" | "免费" | "套餐" | "专题";
export interface Guide {
  path: string; title: string; group: Group; description: string;
  plans: Plan[]; action: string; featured?: boolean; keywords?: string; tool?: string;
  risk?: (typeof SERVICE_RISKS)[number];
  model?: ReturnType<typeof modelGuide>; steps?: string[]; changes?: MaintenanceChange[];
}

const tutorials: Record<string, string[]> = {
  claude: ["先确认是否需要 Claude 原生模型。选择第三方服务时，在该套餐的官方接入页查找 Claude Code 专用配置。", "核对支持的模型 ID、订阅端点与 Key 类型。先保存原配置，不向网站粘贴密钥。", "用小任务测试连接，到厂商用量页检查扣减的是订阅额度还是按量余额。"],
  codex: ["确认官方账号登录还是第三方模型提供商接入。需要账号专属功能时，先看自家订阅。", "核对厂商文档中的 Codex 支持版本、接口类型和模型 ID，避免用普通按量 Key 替代订阅 Key。", "先运行一次小任务，核对账单是否另计推理、工具调用或超额费用。"],
};

export function makeDirectory(benchmarks: BenchmarkSnapshot, changes: MaintenanceChange[] = [], curated: GuideItem[] = [], official: typeof __OFFICIAL_NEWS__ = []) {
  const updates = announcements(curated,official);
  const pages: Guide[] = [];
  for (const [id, name] of Object.entries(TOOL_NAMES)) {
    const plans = guideOffers(id, "any", "all");
    const action = "?tool=" + id + "&region=all&budget=any&priority=price#quick";
    const hint = toolHints[id] || name + " 按个人月付价格列出标明支持该工具的套餐，核对模型提供方、购买地区与各自额度。";
    pages.push({ path: toolPath(id), group: "工具", title: name + " 可以接入哪些套餐？", plans, tool: id, action,
      description: hint, featured: !!toolHints[id], keywords: id });
    if (tutorials[id]) pages.push({ path: "guides/" + (id === "claude" ? "claude-code" : id) + "/", group: "指南",
      title: name + " 接入前的三项检查", description: name + " 从登录方式到首次扣费，按顺序确认客户端、模型与额度。", steps: tutorials[id],
      plans, tool: id, action, featured: true });
  }
  for (const budget of ["100", "200", "500"]) {
    const plans = guideOffers("any", budget, "cn");
    const count = plans.filter(p => bestPlanTokenEvidence(p)).length;
    pages.push({ path: "budget/" + budget + "/", title: "每月 " + budget + " 元以内的国内编程套餐", plans, group: "预算", featured: true,
      description: `按个人月付价筛选，共 ${plans.length} 档。只有 ${count} 档有中高置信度的额度折算依据，其余保留原始单位。`,
      action: "?budget=" + budget + "&region=cn&priority=price#quick" });
  }
  for (const vendor of guideVendors) {
    const plans = groupsForVendor(vendor).flatMap(g => g.plans);
    pages.push({ path: vendorPath(vendor), group: "厂商", title: vendor + " 怎么选档？", plans,
      description: `比较 ${vendor} 的 ${plans.length} 档的周期价、可用模型和购买限制。先找适合自己的个人或团队档，再核对原始额度。`,
      action: "?tvendor=" + encodeURIComponent(vendor) + "#table", featured: !!featuredVendors[vendor] });
  }
  for (const risk of SERVICE_RISKS) {
    const plans = PLANS.filter(p => p.vendor === risk.vendor);
    pages.push({ path: risk.path, title: risk.vendor + " 风险档案", group: RISK_GROUP, plans, risk,
      description: "暂停充值和续费，先核对实际扣款。这里保留 " + plans.length + " 档旧记录，供已有用户查账。",
      action: "" });
  }
  for (const [key, title, left, right, description] of [
    ["kimi-vs-glm", "Kimi Plus 和 GLM V3 Lite", "plan-0161", "plan-0157", "对照两个入门档的短时限制与可用模型，避免把请求次数和模型积分直接相除。"],
    ["mimo-lite-vs-standard", "MiMo Lite 和 Standard", "plan-0167", "plan-0168", "先看两档共用哪些模型，再用高峰月份的消耗量判断能否降档。"],
  ] as const) {
    const plans = [left, right].flatMap(id => PLANS.filter(p => p.id === id));
    if (plans.length === 2) pages.push({ path: "compare/" + key + "/", group: "对比", title, description, plans,
      featured: true, action: "?cmp=" + left + ";" + right + "#quick" });
  }
  const free = PLANS.filter(p => isFreeCodingEntry(p));
  pages.push({ path: "free/", group: "免费", title: "哪些编程工具可以免费使用？", plans: free, featured: true,
    description: `收录 ${free.length} 个入口，其中 ${free.filter(p => hasIncludedModelQuota(p)).length} 个标明包含模型额度。自备 Key 的推理费用单列。`, action: "#free" });

  const names = [...API_PRICES.map(apiModelId), ...(benchmarks.publishedModels?.modelReports || []).map(m => m.model),
    ...PLANS.flatMap(p => p.modelIncludes || []), ...(benchmarks.public?.scores || []).map(s => s.model), ...copilotModelRestrictions.map(item => item.name)];
  const seen = new Set<string>();
  for (const raw of names) {
    const name = publicModelDisplayName(raw), slug = modelSlug(name);
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    const plans = publicModelPlans(name);
    const model = modelGuide(name, benchmarks, updates);
    const hasAccess = plans.length || model.apis.length || model.restrictions.length;
    if (!hasAccess && !model.reports.length && !model.scores.length) continue;
    const api = model.apis.find(a => isPriceConfirmed(a, "api"));
    // OpenCode 改名后保留已分享的地址。路径兼容只影响链接，模型资格仍按原始版本匹配。
    const pageSlug = slug === "subq-savant-1-4" && !names.some(label => modelSlug(label) === "subq-savant-1-4-free")
      ? "subq-savant-1-4-free" : slug;
    pages.push({ path: "models/" + pageSlug + "/", group: "模型", title: name + (hasAccess ? " 在哪里能用？" : " 的评测记录"), model, plans,
      keywords: [raw, ...model.apis.map(a => a.model)].join(" "), featured: ["glm-5-3", "mimo-v2-6-pro", "kimi-k3"].includes(slug),
      description: `${name} 有 ${plans.length} 档可匹配具体版本，${model.apis.length} 条 API 报价。模型的公开能力、套餐实际开放范围和客户端支持分别列出。`,
      action: api ? "?cmodel=" + encodeURIComponent(api.vendor + "|" + api.model) + "#calculator" : "#benchmarks" });
  }
  for (const p of PLANS) {
    const records = changes.filter(c => c.id === p.id);
    const risk = serviceRisk(p);
    if (risk) {
      pages.push({ path: historyPath(p.id), group: RISK_GROUP, title: planTitle(p) + " · 历史记录", plans: [p],
        changes: records, keywords: p.id, risk, action: risk.path,
        description: "服务存在较高风险，尚未证实已停运。旧价格与权益仅供对照历史账单。" });
      continue;
    }
    pages.push({ path: historyPath(p.id), group: "套餐", title: planTitle(p), plans: [p], changes: records, keywords: p.id,
      description: `${p.vendor} · ${p.plan} 的报价与权益历史，核对续费、额度、模型和工具变化。`, action: "?q=" + encodeURIComponent(p.plan) + "&tall=1#table" });
  }
  return pages;
}
