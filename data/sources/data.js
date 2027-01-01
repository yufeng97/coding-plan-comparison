/* ============================================================
 * Coding Plan 全球比价中心 - 数据文件
 * 调研日期: 2026-09-23（2026-09-29 增补 Kiro / Droid / 讯飞 Astron / 阶跃 Step Plan / Canopy Wave 等），
 * 价格逐条核查状态见 PRICE_CHECKS；待核实历史价仅作参考
 * 汇率: 1 USD ≈ 6.67 CNY（2026-12-31 frankfurter 实测 6.6665，
 *       仅用于图表统一折算展示，实付以官方计价货币为准）
 * ============================================================ */

const RATE_USD_CNY = 6.67;
/* 同一汇率日期：Frankfurter USD/INR=93.53、USD/CNY=6.6665；保留印度原价。 */
const RATE_INR_CNY = 6.6665 / 93.53;

const META = {
  updated: "2027-01-02",
  rate: RATE_USD_CNY,
  rateAsOf: "2026-12-31",
  rateSource: "https://api.frankfurter.dev/v1/2026-12-31?base=USD&symbols=CNY,INR",
};

/* 模型在「帮我选」里的用法，不是跑分。
   task: hard=复杂任务  daily=日常
   burn: fast=窗口打得快  slow=慢烧  same=比旗舰耐用，但通常仍是同一个窗口
   band: 只用来在预算内选主计划（A 高于 B），页面不展示字母或分数
   ceiling: 同套餐里更吃额度的上限模型，不拿来当默认复杂任务模型
   re 同时供 metrics.js 的 isFlagshipModelName（排行「旗舰」筛选）复用，须兼容连字符与空格写法。 */
/** @type {ModelRole[]} */
const MODEL_ROLES = [
  { id: "claude-fable", name: "Claude Fable", re: /fable/i, task: "hard", burn: "fast", band: "A", ceiling: true,
    reason: "能做更难的任务，但会占掉每周限额的一大块", asOf: "2026-09-30" },
  { id: "claude-opus", name: "Claude Opus", re: /opus/i, task: "hard", burn: "fast", band: "A",
    reason: "复杂任务首选，按 5 小时窗口计，连续跑很容易打满", asOf: "2026-09-30" },
  { id: "gpt-astra", name: "GPT-6 Astra", re: /astra/i, task: "hard", burn: "fast", band: "B", ceiling: true,
    reason: "能做复杂任务，官方 5 小时条数比 Sol 和 Luna 少很多", asOf: "2026-09-30" },
  { id: "gpt-sol", name: "GPT-6 Sol", re: /gpt-(?:6|5\.6)\s*sol|(?:^|[^a-z])sol(?:[^a-z]|$)/i, task: "hard", burn: "fast", band: "B",
    reason: "复杂编码可用，5 小时条数明显紧于 Luna", asOf: "2026-09-30" },
  { id: "gemini-argon", name: "Gemini 4 Argon", re: /argon/i, task: "hard", burn: "fast", band: "B",
    reason: "Google 新旗舰，复杂任务可用，官方没有单列可折算的 5 小时 tokens", asOf: "2026-10-14" },
  { id: "gemini-pro", name: "Gemini Pro", re: /gemini[\s-]*\d+(?:\.\d+)?[\s-]*pro|deep\s*think/i, task: "hard", burn: "fast", band: "B",
    reason: "复杂任务可用，官方没有单列可折算的 5 小时 tokens", asOf: "2026-09-30" },
  { id: "kimi-k31-pro", name: "Kimi K3.1 Pro", re: /\bk3\.1[\s-]*pro\b/i, task: "hard", burn: "fast", band: "B",
    reason: "支持长程编程，最高上下文和高速版资格按套餐区分", asOf: "2026-12-13" },
  { id: "kimi-k3", name: "Kimi K3", re: /\bk3\b(?!\.\d)/i, task: "hard", burn: "fast", band: "B",
    reason: "国内复杂任务的主力之一，和同套餐里的小模型共用窗口", asOf: "2026-09-30" },
  { id: "glm-5", name: "GLM-5.3", re: /glm-?\s*5(?:\.\d+)?(?![\w.\s-]*flash)/i, task: "hard", burn: "fast", band: "B",
    reason: "复杂任务用这一档，Flash 只是同一窗口里更省额度", asOf: "2026-09-30" },
  { id: "deepseek-pro", name: "DeepSeek Pro", re: /deepseek[\w.\s/-]*pro/i, task: "hard", burn: "fast", band: "B",
    reason: "复杂任务可用，Flash 是同套餐里的慢烧档", asOf: "2026-09-30" },
  { id: "qwen-max", name: "Qwen Max", re: /qwen[\w.\s-]*max|qwen3(?:\.\d+)?-coder-(?:plus|next)/i, task: "hard", burn: "fast", band: "B",
    reason: "复杂任务可用的国产旗舰", asOf: "2026-09-30" },
  { id: "minimax-m4", name: "MiniMax M4", re: /minimax[\s-]*m4\b(?!\.\d)/i, task: "hard", burn: "fast", band: "B",
    reason: "支持长程编程和多模态输入，具体限额取决于接入套餐", asOf: "2026-12-13" },
  { id: "minimax-m3", name: "MiniMax M3", re: /minimax[\s-]*m3\b(?!\.\d)/i, task: "hard", burn: "fast", band: "B",
    reason: "复杂任务能用，官方按 5 小时窗口计，没有公布 token 总量", asOf: "2026-09-30" },
  { id: "mimo-pro", name: "MiMo Pro", re: /mimo[\w.-]*(?:\s+v?[\d.]+)?[\s-]*pro/i, task: "hard", burn: "fast", band: "B",
    reason: "复杂任务用 Pro，Flash 是同一额度里更省的档", asOf: "2026-09-30" },
  { id: "doubao-pro", name: "Doubao Seed", re: /(?:doubao[\s-]*)?seed[\s-]*[\d.]+[\s-]*(?:pro|code)|doubao[\s-]*seed[\s-]*code/i, task: "hard", burn: "fast", band: "B",
    reason: "复杂任务可用的豆包编程模型", asOf: "2026-09-30" },
  { id: "step-5", name: "Step 5", re: /step[\s-]?5(?!\d)/i, task: "hard", burn: "fast", band: "B",
    reason: "复杂任务用 Step 5，Flash 是同一月池里的慢烧档", asOf: "2026-09-30" },
  { id: "hy", name: "混元 Hy3/Hy4", re: /hy[34](?:\b|[.-])/i, task: "hard", burn: "fast", band: "B",
    reason: "腾讯云里可以拿来做复杂任务的混元档", asOf: "2026-09-30" },
  { id: "grok", name: "Grok 4", re: /grok\s*4(?:\.\d+)?/i, task: "daily", burn: "slow", band: "C",
    reason: "日常任务够用，放在大额池里适合当补充", asOf: "2026-09-30" },
  { id: "composer", name: "Composer", re: /composer/i, task: "daily", burn: "slow", band: "C",
    reason: "轻量补全和日常 Agent", asOf: "2026-09-30" },
  { id: "luna", name: "GPT-6 Luna", re: /luna/i, task: "daily", burn: "slow", band: "C",
    reason: "日常编码的慢烧档，官方 5 小时条数比 Sol、Astra 宽", asOf: "2026-09-30" },
  { id: "haiku", name: "Claude Haiku", re: /haiku/i, task: "daily", burn: "slow", band: "C",
    reason: "轻量档；和 Opus 写在同一套餐里时，窗口还是那一个", asOf: "2026-09-30" },
  { id: "sonnet", name: "Claude Sonnet", re: /sonnet/i, task: "daily", burn: "same", band: "C",
    reason: "比 Opus 耐用一些，通常仍共用同一个 5 小时窗口", asOf: "2026-09-30" },
  { id: "flash", name: "Flash", re: /flash/i, task: "daily", burn: "slow", band: "C",
    reason: "同一套餐里的慢烧档，复杂重构不要靠它", asOf: "2026-09-30" },
  { id: "muse-wonder-full", name: "Muse Wonder Full", re: /muse[\s-]*wonder[\s-]*full/i, task: "hard", burn: "fast", band: "B", ceiling: true,
    reason: "Muse Code Power 及以上才有的高能力版本，官方没有单列它的用量消耗", asOf: "2026-10-14" },
  { id: "muse-wonder", name: "Muse Wonder", re: /muse[\s-]*wonder(?![\s-]*full)/i, task: "hard", burn: "fast", band: "B",
    reason: "Meta 旗舰，复杂任务可用；官方没有可折算的 5 小时 tokens", asOf: "2026-10-14" },
  { id: "muse-spark", name: "Muse Spark", re: /muse[\s-]*spark/i, task: "daily", burn: "slow", band: "C",
    reason: "Muse Code 的默认模型，日常编码够用", asOf: "2026-10-14" },
];

/** @param {string | null | undefined} text @returns {ModelRole[]} */
function matchModelRoles(text) {
  const raw = String(text || "");
  /* 仅某速度/预览模式（如 fast）下线的括号说明，不否定基础模型本身；先剥离已过期下线条款再匹配角色，避免旧版下线误伤同系列新版模型。 */
  const noModeNotes = raw.replace(/[（(]\s*(?:fast|standard|ultrafast|turbo|preview)\b[^）)]*[）)]/gi, "");
  const withoutItemSunsets = noModeNotes.replace(
    /[^。；;、，,]+?[（(][^）)]*(?:已)?于\s*(\d{4}-\d{2}-\d{2})\s*(?:结束|停止|下线|终止|到期)[^）)]*[）)]/g,
    (m, date) => (date < META.updated ? "" : m)
  );
  const active = withoutItemSunsets
    .split(/(?<=[。；;])/)
    .filter((clause) => {
      if (/已(?:从目录)?移除/.test(clause)) return false;
      const m = clause.match(/(?:的免费访问计划|访问计划|免费访问|免费额度|支持)?(?:已)?于\s*(\d{4}-\d{2}-\d{2})\s*(?:结束|停止|下线|终止|到期)/);
      return !(m && m[1] < META.updated);
    })
    .join("");
  const blockedA = /不含旗舰/.test(active);
  const denied = [...active.matchAll(/不(?:含|支持|包含|提供)\s*([^。；;，,（）]+)/g)].map((m) => m[1]);
  return MODEL_ROLES.filter((role) => {
    if (!role.re.test(active)) return false;
    if (blockedA && role.band === "A") return false;
    if (denied.some((part) => role.re.test(part))) return false;
    if (role.id === "claude-opus" && /不含[^。；;]{0,16}opus/i.test(active)) return false;
    if (role.id === "claude-fable" && /fable[^。；;]{0,48}需\s*usage\s*credits/i.test(active)) return false;
    return true;
  });
}

/* ============================================================
 * 计划分类判定函数（供 js/app-*.js 渲染与 scripts/build/validate-data.js 校验共用）。
 * 有意用全局函数而非模块：浏览器端 data.js 先于 app.js 加载，零构建直接引用；
 * 校验器在 VM 沙箱中运行同一份 data.js，天然复用，避免两边逻辑漂移。
 * ============================================================ */
/* 分类只读结构化字段；计划名里的「已下架」「一次性」等标记由校验器核对与字段一致，不参与页面判断。 */
/** @param {Plan | null | undefined} p */
function isRetiredPlan(p) { return !!p && (p.availability === "retired" || (priceCheckOf(p) || {}).status === "retired"); }
/** @param {Plan | null | undefined} p */
function isOneTimePlan(p) { return !!p && p.billingUnit === "one-time"; }
/** @param {Plan | null | undefined} p */
function isRenewalOnly(p) { return !!p && p.renewalOnly === true; }
/** @param {Plan | null | undefined} p */
function isFourWeekPlan(p) { return !!p && p.billingUnit === "four-weeks"; }
/* 同一订阅按不同入口记了两条时（如 Devin Desktop 与云 agent），重复条目用 sameAs 指向主条目：
   保留核价记录与历史，不再单独计入免费入口、价格图、价格表和推荐。 */
/** @param {Plan | null | undefined} p */
function isDuplicateListing(p) { return !!(p && p.sameAs); }
/* 官网标明售罄、仅候补的档位：价格仍属公开标价，但当前无法下单。 */
/** @param {Plan | null | undefined} p */
function isSoldOut(p) { return !!(p && p.availability === "sold-out"); }
/* 服务风险独立于核价与正式停售。沿用原厂商专题的永久路径，便于老用户从旧链接核对账单。 */
const SERVICE_RISKS = [
  {
    vendor: "88code",
    path: "plans/plan-0057/",
    reviewedAt: "2026-12-16",
    observation: "本次访问 www.88code.ai 返回 403，提示当前地区不可用。旧域名仍会跳转，定价文档的 HTTPS 证书与域名不匹配。",
    evidence: [
      { label: "Linux.do 商家档案 · 已归档，标注拖延退款", url: "https://rate.linux.do/merchant/5" },
      { label: "V2EX 用户反馈 · 2026 年 2 月退款争议", url: "https://s.v2ex.com/t/1190496" },
    ],
  },
];
/** @param {{vendor?:string} | null | undefined} p */
function serviceRisk(p) { return SERVICE_RISKS.find(r => r.vendor === p?.vendor); }

/* 在售个人月付：不含团队整包、已停售/已下架、一次性预付、仅老用户可续、4周计费档和重复条目 */
/** @param {Plan | null | undefined} p */
function isPersonalMonthly(p) {
  return !!(p && (p.priceM ?? 0) > 0 && !p.seat && p.cat !== "team" && !isRetiredPlan(p) && !isOneTimePlan(p) && !isRenewalOnly(p) && !isFourWeekPlan(p) && !isDuplicateListing(p) && !serviceRisk(p));
}
/* 免费 Coding 入口：在售，且能当编程 Agent 或编程工具用。
   已下架不算。聊天免费档、无 API 的网页档、自家应用构建器不算。 */
/** @param {Plan | null | undefined} p */
function isFreeCodingEntry(p) {
  if (!p || p.priceM !== 0 || isRetiredPlan(p) || !isPriceConfirmed(p) || isDuplicateListing(p) || serviceRisk(p)) return false;
  /* freeCodingEntry:false 显式排除聊天免费档、应用构建器等不能当编程工具的免费档。 */
  return p.freeCodingEntry !== false;
}
/* 在售且明码标价（用于完整数据表与「在售订阅计划」统计卡；免费档、按量/定制、已停售不计） */
/** @param {Plan | null | undefined} p */
function isOnSalePlan(p) {
  return !!(p && (p.priceM ?? 0) > 0 && !isRetiredPlan(p) && !isDuplicateListing(p) && !serviceRisk(p));
}
/* 能否直接下单。售罄与限量抢购用 availability 标注：备注里的补货限制或「限量模型」不把整档移出推荐。 */
/** @param {Plan | null | undefined} p */
function offerable(p) {
  if (isSoldOut(p) || isDuplicateListing(p) || serviceRisk(p)) return false;
  return !(p && p.availability === "limited");
}
/* 编程工具本身免费不等于推理免费；国别专属档须明确满足购买资格。 */
/** @param {Plan | null | undefined} p */
function hasIncludedModelQuota(p) {
  return !!p && p.includedModelQuota !== false && p.modelAccess !== "byok";
}
/** @param {Plan | null | undefined} p @param {string | null} [country] */
function isPurchaseCountryAllowed(p, country) {
  if (!p || !Array.isArray(p.purchaseCountries) || !p.purchaseCountries.length) return !!p;
  const code = String(country || "").toUpperCase();
  return !!code && p.purchaseCountries.some((c) => String(c).toUpperCase() === code);
}
/* 号池 / API 转售：单独上色，不进「帮我选」。名单是唯一依据，不从备注文字推断；
   新增中转站须登记在这里，校验器会对备注写明「中转站 / 号池」却未登记的厂商报错。 */
const RELAY_VENDORS = new Set([
  "R4 Coder（r4.codes）",
  "PackyCode/PackyAPI",
  "PackyCode (Codex 站)",
  "AICodeMirror",
  "88code",
  "DuckCoding",
  "AIGoCode",
  "DevPass",
  "Chutes (chutes.ai)",
]);
/** @param {Plan | null | undefined} p */
function isRelay(p) { return !!p && RELAY_VENDORS.has(p.vendor); }
/* 自带编程入口。英文 Desktop / CLI 与「桌面 / 客户端」同样算；兼容端点、协议、框架不算。 */
const OWN_CLIENT_RE = /IDE|客户端|桌面|\bDesktop\b|网页|VS Code|插件|编辑器|\bCLI\b|终端/i;
const OWN_CLIENT_EXCLUDE_RE = /协议|框架|端点|兼容/;
/* 旧分享链接按「厂商|当时的档名」定位。改名后仍指向同一订阅。 */
/** @type {Map<string, string>} */
const LEGACY_PLAN_IDS = new Map([
  ["Anthropic|Claude Max 5x", "plan-0003"],
  ["Anthropic|Claude Max 20x", "plan-0004"],
]);
/** @type {Map<string, Plan>} */
const PLAN_ID_INDEX = new Map();
/* 只有「同上」按位置继承；点名的档位先按名称/fieldRefs 找，追加权益原样保留。
   循环引用返回空串，让校验器报错，而非把未解析的「同」文案当成可用字段。 */
/** @param {PlanRef | null | undefined} ref @returns {Plan | null} */
function findPlanReference(ref) {
  if (PLAN_ID_INDEX.size !== PLANS.length) {
    PLAN_ID_INDEX.clear();
    for (const p of PLANS) PLAN_ID_INDEX.set(p.id, p);
  }
  if (typeof ref === "string") {
    const hit = PLAN_ID_INDEX.get(ref);
    if (hit && hit.id === ref) return hit;
    return PLANS.find((p) => p.id === ref) || null;
  }
  if (Array.isArray(ref) && ref.length === 2) {
    const legacyId = LEGACY_PLAN_IDS.get(ref.join("|"));
    if (legacyId) {
      const hit = PLAN_ID_INDEX.get(legacyId);
      if (hit && hit.id === legacyId) return hit;
    }
    return PLANS.find((p) => p.id === legacyId || (p.vendor === ref[0] && p.plan === ref[1])) || null;
  }
  return null;
}
/** @param {Plan | null | undefined} p @param {PlanTextField} key @param {Set<Plan>} [seen] @returns {string} */
function resolvedField(p, key, seen) {
  const raw = String((p && p[key]) || "");
  if (p && key === "models" && (p.modelBaseRef != null || p.modelIncludes || p.modelExcludes)) {
    if (seen && seen.has(p)) return "";
    const stack = new Set(seen || []);
    stack.add(p);
    const base = p.modelBaseRef != null ? findPlanReference(p.modelBaseRef) : null;
    const inherited = base && resolvedField(base, key, stack);
    if (p.modelBaseRef != null && !inherited) return "";
    const parts = [raw];
    if (inherited) parts.push("继承模型：" + inherited);
    if (p.modelIncludes && p.modelIncludes.length) parts.push("本档模型：" + p.modelIncludes.join("、"));
    if (p.modelExcludes && p.modelExcludes.length) parts.push("本档不支持：" + p.modelExcludes.join("、"));
    return parts.filter(Boolean).join("；");
  }
  if (!p || !/^同/.test(raw)) return raw;
  if (seen && seen.has(p)) return "";
  const stack = new Set(seen || []);
  stack.add(p);
  const idx = PLANS.indexOf(p);
  const rest = raw.replace(/^同\s*/, "");
  const cut = rest.search(/[（(+＋:：，,；;]|[档版](?=且|全模型)/);
  const head = (cut < 0 ? rest : rest.slice(0, cut)).trim();
  const tail = cut < 0 ? "" : rest.slice(cut).replace(/^[档版](?=且|全模型)/, "");
  const hint = head.replace(/(?:档|版)$/, "").trim();
  /** @type {Plan | null} */
  let best = null;
  let bestScore = -1;
  const explicit = p.fieldRefs && p.fieldRefs[key];
  if (explicit != null) {
    best = findPlanReference(explicit);
  } else if (hint === "上") {
    for (let i = idx - 1; i >= 0; i--) {
      if (PLANS[i].vendor !== p.vendor) break;
      if (PLANS[i][key]) { best = PLANS[i]; break; }
    }
  } else {
    /** @param {string} s */
    const fold = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]+/g, "");
    const h = fold(hint);
    const words = hint.match(/[a-z][a-z0-9.-]*|\d+(?:\.\d+)?|[\u3400-\u9fff]+/gi) || [];
    for (const other of PLANS) {
      if (other === p || other.vendor !== p.vendor || !other[key]) continue;
      const name = fold(other.plan);
      const genericPersonal = hint === "个人" && !other.seat && other.cat !== "team";
      const named = !!h && (name.includes(h) || words.every((w) => name.includes(fold(w))));
      if (!genericPersonal && !named) continue;
      const score = (name === h ? 100 : name.endsWith(h) ? 90 : name.includes(h) ? 80 : genericPersonal ? 40 : 60) - name.length / 100;
      if (score > bestScore) { bestScore = score; best = other; }
    }
  }
  if (!best) return "";
  const base = resolvedField(best, key, stack);
  return base ? base + (tail ? " " + tail : "") : "";
}
/** @param {Plan | null | undefined} p */
function hasOwnClient(p) {
  if (p && typeof p.ownClient === "boolean") return p.ownClient;
  const tools = resolvedField(p, "tools");
  return OWN_CLIENT_RE.test(tools) && !OWN_CLIENT_EXCLUDE_RE.test(tools);
}

/* 类别: official=模型官方订阅  tool=第三方工具订阅  team=团队/企业/云厂商 */
/* region: intl=国际  cn=国内 */
/* priceM=月付价格(月)  priceY=年付折算每月  seat=true 表示每席位/每用户价 */
/* windowPeriod/quotaSharing 仅填有依据的周期与共享关系，缺省表示未知；windowPeriod 取最短的公开重置周期（5h / week / month，none 为官方明确无 5 小时上限）。
   includedModelQuota=false 或 modelAccess=byok 表示工具费不含推理额度；
   codingSurface=false 排除无编程入口的档，purchaseCountries 使用 ISO 国别码。
   id 是永久标识，新增档位使用未占用的 ID，不随名称或数组顺序变化。
   fieldRefs 为有歧义的「同」字段提供计划 ID；旧 [vendor, plan] 引用仍兼容。 */

/** @type {Plan[]} */
const PLANS = [
  /* ---------- 模型官方订阅 · 国际 ---------- */
  { id: "plan-0001", vendor: "Anthropic", plan: "Claude Free", cat: "official", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false, freeCodingEntry: false,
    windowPeriod: "5h",
    quota: "用量按滚动 5 小时窗口重置；官方明确不含 Claude Code",
    models: "Claude Sonnet 5.6（默认） / Haiku 4.5（不含 Opus）",
    tools: "Claude 网页/桌面/移动端",
    note: "免费档不可用 Claude Code，不列入免费 Coding 入口",
    url: "https://claude.com/pricing" },
  { id: "plan-0002", vendor: "Anthropic", plan: "Claude Pro", cat: "official", region: "intl", priceM: 20, priceY: 16.67, annualTotal: 200, cur: "USD", seat: false,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "Claude Code 与聊天共享 5 小时和每周额度，实际用量随所用模型、对话长度和文件大小变化",
    models: "Claude Opus 5.6 / Claude Sonnet 5.6 / Opus 5.5 / Sonnet 5.5 / Haiku 4.5（Fable 5.1 需 usage credits）",
    tools: "Claude Code（CLI/IDE）、Claude 全平台应用",
    note: "年付 $200/年（官方标 $17/月）。用完订阅额度后可等待恢复，也可启用 usage credits 按实际用量另付。Claude Code v2.1.354 起可选 Opus 5.6 和 Sonnet 5.6。节日活动按北京时间计算。个人账号须在 2026-12-22 02:00 前创建。12-22 03:00 至 2027-01-04 08:00，适用的五小时及每周用量减半计入。节日手动重置已于北京时间 2026-12-25 15:59 截止。Fable 使用额外积分，不参加。API、额外积分及第三方云入口除外。",
    url: "https://claude.com/pricing" },
  { id: "plan-0003", vendor: "Anthropic", plan: "Claude Max（原 Max 5x）", cat: "official", region: "intl", priceM: 100, priceY: null, cur: "USD", seat: false,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "5 小时和每周额度均为 5× Pro，Claude Code 与聊天共享额度；另含每月 $100 Claude Platform API 赠额，仅用于平台 API，当月有效",
    models: "Claude Opus 5.6 / Claude Sonnet 5.6 / Opus 5.5 / Sonnet 5.5 / Haiku 4.5（Fable 5.1 最多可用每周额度的 50%）",
    tools: "Claude Code、Claude 全平台应用",
    note: "仅月付；高峰期优先访问。Claude Code v2.1.354 起可选 Opus 5.6 和 Sonnet 5.6。节日活动按北京时间计算。个人账号须在 2026-12-22 02:00 前创建。12-22 03:00 至 2027-01-04 08:00，适用的五小时及每周用量减半计入。节日手动重置已于北京时间 2026-12-25 15:59 截止。API、额外积分及第三方云入口除外。",
    url: "https://claude.com/pricing" },
  { id: "plan-0004", fieldRefs: {"models":"plan-0003"}, vendor: "Anthropic", plan: "Claude Ultra（原 Max 20x）", cat: "official", region: "intl", priceM: 200, priceY: null, cur: "USD", seat: false,
    windowPeriod: "week", quotaSharing: "shared",
    quota: "每周额度为 10× Pro，Claude Code 与聊天共享额度。已验证账户免 5 小时上限，待验证账户仍有临时限额；另含每月 $200 Claude Platform API 赠额，仅用于平台 API，当月有效",
    models: "同 Max 档",
    tools: "Claude Code、Claude 全平台应用",
    note: "官方帮助文档确认 $200/月（网页订阅），仅月付；移动端及税费可能不同。Claude Code v2.1.354 起可选 Opus 5.6 和 Sonnet 5.6。节日活动按北京时间计算。个人账号须在 2026-12-22 02:00 前创建。12-22 03:00 至 2027-01-04 08:00，已验证账户仅周用量减半计入。节日手动重置已于北京时间 2026-12-25 15:59 截止。API、额外积分及第三方云入口除外。",
    url: "https://claude.com/pricing" },
  { id: "plan-0005", vendor: "Anthropic", plan: "Claude Team（标准席位）", cat: "team", region: "intl", priceM: 25, priceY: 20, cur: "USD", seat: true,
    quota: "2–150 席；含 Claude Code；标准席位用量；每席另含 $20/月 Claude Platform API 赠额，全团队合并封顶 $500/月",
    models: "Claude Opus 5.6 / Claude Sonnet 5.6 / Opus 5.5 / Sonnet 5.5 / Haiku 4.5",
    tools: "Claude Code、Claude 应用、Projects、管理后台",
    note: "年付 $20/席/月；标准+Premium 席位可混搭。Claude Code v2.1.354 起可选 Opus 5.6 和 Sonnet 5.6。节日活动按北京时间计算。组织须在 2026-12-22 02:00 前创建。12-22 03:00 至 2027-01-04 08:00，适用的五小时及每周用量减半计入。节日手动重置已于北京时间 2026-12-25 15:59 截止。Fable 使用额外积分，不参加。API、额外积分及第三方云入口除外。",
    url: "https://claude.com/pricing" },
  { id: "plan-0006", fieldRefs: {"tools":"plan-0005"}, vendor: "Anthropic", plan: "Claude Team（Premium 席位）", cat: "team", region: "intl", priceM: 125, priceY: 100, cur: "USD", seat: true,
    quota: "5× 标准席位用量；每席另含 $100/月 Claude Platform API 赠额（与标准席位合并计入团队池，封顶 $500/月）",
    models: "含 Fable 5.1（仅 Premium 席位）+ Claude Opus 5.6 / Claude Sonnet 5.6 / Opus 5.5 / Sonnet 5.5 / Haiku 4.5",
    tools: "同 Team",
    note: "可与标准席位混搭。Claude Code v2.1.354 起可选 Opus 5.6 和 Sonnet 5.6。节日活动按北京时间计算。组织须在 2026-12-22 02:00 前创建。12-22 03:00 至 2027-01-04 08:00，适用的五小时及每周用量减半计入。节日手动重置已于北京时间 2026-12-25 15:59 截止。API、额外积分及第三方云入口除外。",
    url: "https://claude.com/pricing" },
  { id: "plan-0007", vendor: "Anthropic", plan: "Claude Enterprise", cat: "team", region: "intl", priceM: null, priceY: 20, cur: "USD", seat: true,
    quota: "席位费（年付 $20/席/月）+ 超出部分按 API 费率计量",
    models: "含 Claude Opus 5.6、Claude Sonnet 5.6，实际可用模型由组织策略决定",
    tools: "Claude Code、SCIM、审计日志、RBAC",
    note: "官方年付席位费 $20/席/月，API 用量另计；合同及组织需求联系销售。Claude Code v2.1.354 起支持两款 5.6，企业默认关闭，需管理员启用。节日活动按北京时间计算。限按席位计费的企业，按用量计费、启用 HIPAA、政府机构和公立学校及大学不参加。组织须在 2026-12-22 02:00 前创建。12-22 03:00 至 2027-01-04 08:00，适用的五小时及每周用量减半计入。节日手动重置已于北京时间 2026-12-25 15:59 截止。Fable 仅 Premium 席位参加。API、额外积分及第三方云入口除外。",
    url: "https://claude.com/pricing" },

  { id: "plan-0008", vendor: "OpenAI", plan: "ChatGPT Free", cat: "official", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    quota: "Codex 桌面版有限访问（GPT-6 Luna，Standard 速度）",
    models: "GPT-6 Luna",
    tools: "Codex（桌面 app）",
    note: "",
    url: "https://learn.chatgpt.com/docs/pricing" },
  { id: "plan-0009", vendor: "OpenAI", plan: "ChatGPT Go", cat: "official", region: "intl", priceM: 8, priceY: null, cur: "USD", seat: false,
    quota: "轻量编码任务（GPT-6 Luna，Standard 速度）",
    models: "GPT-6 Luna",
    tools: "Codex",
    note: "该档可能含广告",
    url: "https://learn.chatgpt.com/docs/pricing" },
  { id: "plan-0010", vendor: "OpenAI", plan: "ChatGPT Plus", cat: "official", region: "intl", priceM: 20, priceY: null, cur: "USD", seat: false,
    windowPeriod: "5h",
    quota: "本地消息/5 小时（官方估算）：GPT-6.3 Astra 18-150、GPT-6.2 Astra 6-50、GPT-6.2 Sol 17-180、GPT-6 Astra 5-45、GPT-6.1 Sol 15-160、GPT-6.1 Terra 35-285、GPT-6 Sol 15-150、GPT-6 Luna 350-3,000 条。另有每周上限，云任务消耗可能更高。",
    models: "GPT-6.3 Astra、GPT-6.2 Astra、GPT-6.2 Sol、GPT-6.1 Sol、GPT-6.1 Terra、GPT-6 Astra、GPT-6 Sol、GPT-6 Luna。速度档资格随套餐变化。",
    tools: "Codex（Web/CLI/IDE/iOS）、云任务；Pi（账号登录，权限以提供方为准）",
    note: "超额可购 credits top-up 或转 API 按量；无年付；ChatGPT Work 与 Codex 用量共享。2026-12-11 起提供 GPT-6.3 Astra。公告称 Plus、Pro 与 Business 上，该模型用量为 GPT-6.2 Astra 的 3 倍。本档本地消息估算见额度栏，实际消耗随任务变化。API 标识 gpt-6.3-astra，每百万 tokens 输入 $8、缓存输入 $0.40、输出 $40，与 GPT-6.2 Astra 相同。月费未改。",
    url: "https://learn.chatgpt.com/docs/pricing" },
  { id: "plan-0011", vendor: "OpenAI", plan: "ChatGPT Pro（$100）", cat: "official", region: "intl", priceM: 100, priceY: null, cur: "USD", seat: false,
    windowPeriod: "none",
    quota: "目前没有五小时上限；具体用量与重置时间见账户用量页。",
    models: "GPT-6.3 Astra、GPT-6.2 Astra、GPT-6.2 Sol、GPT-6.1 Sol、GPT-6.1 Terra、GPT-6 Astra、GPT-6 Sol、GPT-6 Luna。速度档资格随套餐变化。",
    tools: "Codex 全端 + 云 VM 任务；Pi（账号登录，权限以提供方为准）",
    note: "Codex 定价页未列 $100 与 $200 两档的固定用量倍率。偶尔用尽订阅额度时可加购 ChatGPT credits。2026-12-11 起提供 GPT-6.3 Astra。公告称 Plus、Pro 与 Business 上，该模型用量为 GPT-6.2 Astra 的 3 倍，但没有公布新的消息条数，原估算保留。API 标识 gpt-6.3-astra，每百万 tokens 输入 $8、缓存输入 $0.40、输出 $40，与 GPT-6.2 Astra 相同。月费未改。2026-12-14 起，ChatGPT macOS 桌面应用向欧洲经济区、英国和瑞士以外的全部 Pro 用户开放 Skydive。公告没有新月费，也没有把 Plus 列入。Windows 以及上述地区的 Pro 仍未开放。Skydive 操作或聆听时共用 ChatGPT 与 Codex 额度。若全部用于 Skydive，默认速度每周 5 小时。",
    url: "https://learn.chatgpt.com/docs/pricing" },
  { id: "plan-0012", fieldRefs: {"models":"plan-0011","quota":"plan-0011"}, vendor: "OpenAI", plan: "ChatGPT Pro（$200）", cat: "official", region: "intl", priceM: 200, priceY: null, cur: "USD", seat: false,
    windowPeriod: "none",
    quota: "目前没有五小时上限；具体用量与重置时间见账户用量页。",
    models: "同 Pro $100；Ultrafast（GPT-6.2 Sol）。",
    tools: "Codex 全端 + 云 VM 任务；Pi（账号登录，权限以提供方为准）",
    note: "Codex 定价页未列本档相对 $100 档的固定用量倍率。可结合账户列出的权益与实际加购费用判断是否升级。2026-12-11 起提供 GPT-6.3 Astra。公告称 Plus、Pro 与 Business 上，该模型用量为 GPT-6.2 Astra 的 3 倍，但没有公布新的消息条数，原估算保留。API 标识 gpt-6.3-astra，每百万 tokens 输入 $8、缓存输入 $0.40、输出 $40，与 GPT-6.2 Astra 相同。月费未改。2026-12-14 起，ChatGPT macOS 桌面应用向欧洲经济区、英国和瑞士以外的全部 Pro 用户开放 Skydive。公告没有新月费，也没有把 Plus 列入。Windows 以及上述地区的 Pro 仍未开放。Skydive 操作或聆听时共用 ChatGPT 与 Codex 额度。若全部用于 Skydive，默认速度每周 10 小时。",
    url: "https://learn.chatgpt.com/docs/pricing" },
  { id: "plan-0013", fieldRefs: {"models":"plan-0011","quota":"plan-0012"}, vendor: "OpenAI", plan: "ChatGPT Pro（$500）", cat: "official", region: "intl", priceM: 500, priceY: null, cur: "USD", seat: false,
    windowPeriod: "none",
    quota: "目前没有五小时上限；具体用量与重置时间见账户用量页。",
    models: "同 Pro $100；Ultrafast（GPT-6.2 Astra / GPT-6.2 Sol）。",
    tools: "Codex 全端 + 云 VM 任务；Pi（账号登录，权限以提供方为准）",
    note: "GPT-6.2 Astra 与 Sol 均支持 Ultrafast。优先消耗套餐额度，之后消耗可用 credits。2026-12-11 起提供 GPT-6.3 Astra。公告称 Plus、Pro 与 Business 上，该模型用量为 GPT-6.2 Astra 的 3 倍，但没有公布新的消息条数，原估算保留。API 标识 gpt-6.3-astra，每百万 tokens 输入 $8、缓存输入 $0.40、输出 $40，与 GPT-6.2 Astra 相同。月费未改。2026-12-14 起，ChatGPT macOS 桌面应用向欧洲经济区、英国和瑞士以外的全部 Pro 用户开放 Skydive。公告没有新月费，也没有把 Plus 列入。Windows 以及上述地区的 Pro 仍未开放。Skydive 操作或聆听时共用 ChatGPT 与 Codex 额度。若全部用于 Skydive，默认速度每周 25 小时，或本档独有的 Fastest 每周 2.7 小时。",
    url: "https://learn.chatgpt.com/docs/pricing" },
  { id: "plan-0014", vendor: "OpenAI", plan: "ChatGPT Business", cat: "team", region: "intl", priceM: 25, priceY: 20, cur: "USD", seat: true,
    quota: "标准席位：本地消息/5 小时（官方估算）：GPT-6.3 Astra 18-150、GPT-6.2 Astra 6-50、GPT-6.2 Sol 17-180、GPT-6 Astra 5-45、GPT-6.1 Sol 15-160、GPT-6.1 Terra 35-285、GPT-6 Sol 15-150、GPT-6 Luna 350-3,000 条。另有每周上限，云任务消耗可能更高。",
    models: "GPT-6.3 Astra、GPT-6.2 Astra、GPT-6.2 Sol、GPT-6.1 Sol、GPT-6.1 Terra、GPT-6 Astra、GPT-6 Sol、GPT-6 Luna。速度档资格随套餐变化。",
    tools: "Codex（含 CLI/IDE）、SAML SSO、MFA",
    note: "原 ChatGPT Team 计划已并入 Business；2+ 用户。2026-12-11 起提供 GPT-6.3 Astra。公告称 Plus、Pro 与 Business 上，该模型用量为 GPT-6.2 Astra 的 3 倍。本档本地消息估算见额度栏，实际消耗随任务变化。API 标识 gpt-6.3-astra，每百万 tokens 输入 $8、缓存输入 $0.40、输出 $40，与 GPT-6.2 Astra 相同。月费未改。",
    url: "https://learn.chatgpt.com/docs/pricing" },
  { id: "plan-0015", vendor: "OpenAI", plan: "ChatGPT Enterprise", cat: "team", region: "intl", priceM: null, priceY: null, cur: "USD", seat: true,
    quota: "flexible pricing：credits 按量，无固定限额",
    models: "GPT-6.3 Astra、全模型",
    tools: "Codex 全端、SCIM、EKM、审计 API",
    note: "符合条件的 Enterprise 工作区可用 Astra 和 Sol Ultrafast；管理员须启用相应模型和速度权限。2026-12-11 起含 GPT-6.3 Astra。公告没有给出 Enterprise 相对 GPT-6.2 Astra 的用量倍数。",
    url: "https://learn.chatgpt.com/docs/pricing" },

  { id: "plan-0016", vendor: "Google", plan: "Google AI Plus", cat: "official", region: "intl", priceM: 4.99, priceY: null, cur: "USD", seat: false,
    windowPeriod: "week", codingSurface: false,
    quota: "Gemini 应用 2× 访问；Antigravity 基础额度每周刷新。",
    models: "Gemini 应用可用 Gemini Helium、Gemini 4 Hydrogen 和 Deep Research。Antigravity 默认 Gemini Helium，也可用 Gemini 4 Hydrogen。",
    tools: "Gemini 应用、Search AI 功能。Antigravity 仅沿用免费档基础周额度。Antigravity Mobile（Android 与 iOS）",
    note: "当前美国官网 $4.99/月；400GB 存储；地区实付以结账页为准。2026-12-09 至 2027-01-09 的第三方编程代理试点不含本档，只面向个人 Google AI Ultra。",
    url: "https://one.google.com/about/google-ai-plans/" },
  { id: "plan-0017", vendor: "Google", plan: "Google AI Pro", cat: "official", region: "intl", priceM: 19.99, priceY: 16.67, annualTotal: 199.99, cur: "USD", seat: false,
    quota: "4× Gemini 访问；AI Studio / Antigravity / Jules 扩展限额；超额可购 credits",
    models: "Gemini 应用和 AI Studio 可用 Gemini 4 Neon。付费 Pro 在 Antigravity 可用 Gemini 4 Neon、Gemini 4 Carbon、Gemini Helium、Gemini 4 Hydrogen、Claude Sonnet 5.5（Thinking）、Claude Opus 5.5（Thinking）。",
    tools: "Gemini 应用、AI Studio、Antigravity（agentic IDE）、Jules。Antigravity Mobile（Android 与 iOS）",
    note: "美国月付 $19.99、年付 $199.99（折月约 $16.67）；含 $10/月 GCP credits。2026-12-15 Antigravity 文档：付费 Pro，以及与符合条件的高端设备捆绑的试用，额度每 5 小时刷新直到周上限，可在共享 Gemini 额度内使用 Gemini 4 Neon、Carbon、Hydrogen。Pro 的 Claude Sonnet 5.5 和 Opus 5.5 仅限非试用订阅，设备捆绑试用也不包含。普通免费试用和促销试用的额度更低、模型更少，其中包含 Gemini 4 Hydrogen，并受可用容量限制。用尽某模型基础额度后，可按 Gemini Enterprise 标准消耗价使用已购买的 AI credits，由设置开关控制，且先消耗套餐额度。2026-12-09 至 2027-01-09 的第三方编程代理试点不含本档，只面向个人 Google AI Ultra。个人账号在桌面版 v2.38.0+ 启用自备 Gemini API 密钥后，本地对话仅可用 Gemini，和提交说明生成均优先按 Gemini Developer API 计费，失败不自动回退。云端对话、语音和听写仍用套餐。 2026-12-18 Helium 进入所有 Antigravity 档位，普通 Pro 试用默认 Helium，仍可用 Hydrogen；Helium 未单列套餐限额。 Antigravity Mobile 与同一账号的其他 Antigravity 入口共享额度。",
    url: "https://one.google.com/about/google-ai-plans/", windowPeriod: "5h", codingSurface: true, ownClient: true },
  { id: "plan-0018", fieldRefs: {"tools":"plan-0017"}, vendor: "Google", plan: "Google AI Ultra（5x）", cat: "official", region: "intl", priceM: 99.99, priceY: null, cur: "USD", seat: false,
    quota: "Gemini 使用上限为 Pro 的 5 倍。Antigravity 每 5 小时刷新并设周上限，非 Gemini 模型单独限流。",
    models: "Gemini 4 Carbon（Gemini 应用与 Search AI Mode），Google AI Studio 可用 Gemini 4 Neon。Antigravity 可用 Gemini 4 Neon、Gemini 4 Carbon、Gemini Helium、Gemini 4 Hydrogen、Claude Sonnet 5.5（Thinking）、Claude Opus 5.5（Thinking）。",
    tools: "同 Pro 档且限额更高",
    note: "美国 $99.99/月，20 TB 存储及 $40/月 GCP credits。2026-12-15 Antigravity：基础额度用尽后，设置开关控制按 Gemini Enterprise 标准价消耗已购 AI credits。2026-12-09 至 2027-01-09 试点（个人 Ultra 付费本人/家庭管理者），可用 Gemini 4 Neon、Carbon、Hydrogen、Gemini Helium 和 Gemini 3.5 Flash-Lite。7 个合格应用和模型共享额外月池（额度未公布），独立于 Gemini 应用、AI Studio、Antigravity 限额。合格入口：Amp、Vercel fx、Hermes Agent、omp、OpenClaw、OpenCode、Pi。Google 不另收费，应用托管等另计。共享家庭成员、Workspace、Education、Ultra for Business 不适用。Amp 已确认 Helium，其他客户端以版本选择器为准。桌面 v2.38.0+ 个人账户自备 Gemini API Key 后，本地对话仅 Gemini；对话和提交说明优先按 Gemini Developer API 计费，失败不回退；云端对话、语音、听写走套餐。2026-12-18 Helium 进入 Antigravity 和 Search AI Mode。",
    url: "https://one.google.com/about/google-ai-plans/", windowPeriod: "5h", codingSurface: true, ownClient: true },
  { id: "plan-0019", fieldRefs: {"models":"plan-0018","tools":"plan-0018"}, vendor: "Google", plan: "Google AI Ultra（20x）", cat: "official", region: "intl", priceM: 199.99, priceY: null, cur: "USD", seat: false,
    quota: "Gemini 使用上限为 Pro 的 20 倍。Antigravity 每 5 小时刷新并设周上限，非 Gemini 模型单独限流。",
    models: "同 Google AI Ultra（5x）；Project Genie（受支持地区与账户条件限制）。",
    tools: "同 Ultra 5x",
    note: "30 TB 存储及 $100/月 GCP credits。2026-12-15 Antigravity：基础额度用尽后，设置开关控制按 Gemini Enterprise 标准价消耗已购 AI credits。2026-12-09 至 2027-01-09 试点（个人 Ultra 付费本人/家庭管理者），可用 Gemini 4 Neon、Carbon、Hydrogen、Gemini Helium 和 Gemini 3.5 Flash-Lite。7 个合格应用和模型共享额外月池（额度未公布），独立于 Gemini 应用、AI Studio、Antigravity 限额。合格入口：Amp、Vercel fx、Hermes Agent、omp、OpenClaw、OpenCode、Pi。Google 不另收费，应用托管等另计。共享家庭成员、Workspace、Education、Ultra for Business 不适用。Amp 已确认 Helium，其他客户端以版本选择器为准。桌面 v2.38.0+ 个人账户自备 Gemini API Key 后，本地对话仅 Gemini；对话和提交说明优先按 Gemini Developer API 计费，失败不回退；云端对话、语音、听写走套餐。2026-12-18 Helium 进入 Antigravity 和 Search AI Mode。",
    url: "https://one.google.com/about/google-ai-plans/", windowPeriod: "5h", codingSurface: true, ownClient: true },
  { id: "plan-0020", vendor: "Google", plan: "Gemini CLI / Code Assist 个人免费版（已下架）", cat: "official", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    quota: "历史个人免费额度已停止用于 Code Assist IDE 扩展和 Gemini CLI 的个人订阅登录。",
    models: "Gemini 3 系列（1M token 上下文）",
    tools: "Gemini CLI、VS Code 等 IDE 插件、Agent Mode",
    note: "该个人订阅入口已于 2026-06-18 停止服务。Google 提供 Antigravity 迁移文档。",
    url: "https://developers.google.com/gemini-code-assist/docs/deprecations/code-assist-individuals", availability: "retired" },
  { id: "plan-0021", vendor: "Google", plan: "Gemini Code Assist Standard（老用户续费）", cat: "cloud", region: "intl", priceM: 22.8, priceY: 19, cur: "USD", seat: true,
    quota: "Gemini CLI / Agent Mode：1,500 次模型请求/日",
    models: "支持限于 Gemini 3.x 系列。",
    tools: "IDE 插件、Gemini CLI、Agent Mode",
    note: "2026-10-09 起停止新购。12 个月承诺与月承诺均按月出账。年期合约最迟可自动续订至 2027-01-31，月期至 2027-12-31，实付以合同为准。",
    url: "https://docs.cloud.google.com/gemini/docs/codeassist/sunset", renewalOnly: true },
  { id: "plan-0022", vendor: "Google", plan: "Gemini Code Assist Enterprise（老用户续费）", cat: "cloud", region: "intl", priceM: 54, priceY: 45, cur: "USD", seat: true,
    quota: "Gemini CLI / Agent Mode：2,000 次模型请求/日",
    models: "支持限于 Gemini 3.x 系列。",
    tools: "IDE 插件、Gemini CLI、Agent Mode、企业管理",
    note: "2026-10-09 起停止新购。12 个月承诺与月承诺均按月出账。年期合约最迟可自动续订至 2027-01-31，月期至 2027-12-31，实付以合同为准。",
    url: "https://docs.cloud.google.com/gemini/docs/codeassist/sunset", renewalOnly: true },
  { id: "plan-0243", vendor: "Google", plan: "Antigravity Free", cat: "official", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    windowPeriod: "week", codingSurface: true, ownClient: true,
    modelExcludes: ["Claude Sonnet 4.6", "Claude Opus 4.6", "GPT-OSS-120b"],
    quota: "基础额度按周刷新，消耗量随任务复杂度而变",
    models: "Gemini Helium（默认）、Gemini 4 Hydrogen。Claude Sonnet 4.6、Claude Opus 4.6 与 GPT-OSS-120b 的免费访问计划于 2026-11-18 结束",
    tools: "Antigravity 桌面应用、CLI、IDE 扩展和编辑器补全。Antigravity Mobile（Android 与 iOS）",
    note: "面向支持地区的个人 Google 账户，$0/月。付费 Pro 可提高编程额度。2026-12-18 Helium 在 Antigravity 最高支持 512K 上下文，仍按基础周额度。",
    url: "https://antigravity.google/pricing", modelIncludes: ["Gemini Helium","Gemini 4 Hydrogen"] },
  { id: "plan-0244", vendor: "Google", plan: "Gemini Enterprise Standard", cat: "cloud", region: "intl", priceM: null, priceY: null, cur: "USD", seat: true,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "每席每月计入 $10 的第一方 Gemini 开发工具额度，按滚动七天在团队共享。允许超额时按量付费，合作方模型需另付",
    models: "Antigravity 可用 Gemini Helium、Gemini 4 Neon、Gemini 4 Carbon、Gemini 4 Hydrogen。Gemini 4 Argon、Gemini 3.8 Flash 等另见 Google Cloud 控制台与 Gemini Platform API 支持入口。",
    tools: "Antigravity 桌面应用、CLI、IDE 扩展和 Android Studio，管理员可配置开发工具权限",
    note: "美国官网公布 Standard/Plus 系列从 $30/席/月起，具体报价联系销售。须启用 Cloud Billing 并分配许可，普通免费试用不含开发工具，关联发票结算账单账号的试用可有有限额度。特定市场还有 Standard Emerging Market，需向 Google 确认资格，其开发工具按量计费，无附赠额度",
    url: "https://docs.cloud.google.com/gemini/enterprise/docs/ai-developer-tools-overview" },
  { id: "plan-0245", vendor: "Google", plan: "Gemini Enterprise Plus", cat: "cloud", region: "intl", priceM: null, priceY: null, cur: "USD", seat: true,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "每席每月计入 $15 的第一方 Gemini 开发工具额度，按滚动七天在团队共享。允许超额时按量付费，合作方模型需另付",
    models: "Antigravity 可用 Gemini Helium、Gemini 4 Neon、Gemini 4 Carbon、Gemini 4 Hydrogen。Gemini 4 Argon、Gemini 3.8 Flash 等另见 Google Cloud 控制台与 Gemini Platform API 支持入口。",
    tools: "Antigravity 桌面应用、CLI、IDE 扩展和 Android Studio，管理员可配置开发工具权限",
    note: "美国官网公布 Standard/Plus 系列从 $30/席/月起，具体报价联系销售。须启用 Cloud Billing 并分配许可，普通免费试用不含开发工具，关联发票结算账单账号的试用可有有限额度。每席含 75 GiB 数据索引空间，Standard 为 30 GiB",
    url: "https://docs.cloud.google.com/gemini/enterprise/docs/ai-developer-tools-overview" },
  { id: "plan-0246", vendor: "Google", plan: "Google AI Plus（2 TB）", cat: "official", region: "intl", priceM: 9.99, priceY: null, cur: "USD", seat: false,
    windowPeriod: "week", codingSurface: false,
    quota: "Gemini 应用用量是免费版的 2 倍。Antigravity 沿用个人免费版的基础周额度",
    models: "Gemini 应用可用 Gemini Helium 与 Deep Research。Antigravity 默认 Gemini Helium，也可用 Gemini 4 Hydrogen，与个人免费版相同。",
    tools: "Gemini 应用、Search AI 功能。Antigravity 可使用免费档的编程入口。Antigravity Mobile（Android 与 iOS）",
    note: "美国 $9.99/月，含 2 TB 云存储。额外空间和其他 Google 服务福利适合需要扩容的用户，提高 Antigravity 限额需选 Pro 或 Ultra。2026-12-09 至 2027-01-09 的第三方编程代理试点不含本档，只面向个人 Google AI Ultra。",
    url: "https://one.google.com/about/plans?gl=US&hl=en" },
  { id: "plan-0276", vendor: "Google", plan: "Gemini Team Standard", cat: "team", region: "intl", priceM: 25, priceY: 20, cur: "USD", seat: true,
    ownClient: true,
    quota: "按人分配用量，未公布固定请求数。",
    models: "Gemini 4 Neon、Gemini 4 Carbon、Gemini Helium、Gemini 4 Hydrogen、Orchestrator。合作模型按量另付。",
    tools: "Google Antigravity",
    note: "最多 200 席，分批开放。年付折月为起价。合作模型默认关闭，须管理员开启并预付费，试用期不可用。",
    url: "https://antigravity.google/pricing/" },
  { id: "plan-0277", vendor: "Google", plan: "Gemini Team Premium", cat: "team", region: "intl", priceM: 125, priceY: 100, cur: "USD", seat: true,
    ownClient: true,
    quota: "按人限额，官方标为 Standard 的 5 倍。未公布固定请求数。",
    models: "Gemini 4 Neon、Gemini 4 Carbon、Gemini Helium、Gemini 4 Hydrogen、Orchestrator。合作模型按量另付。",
    tools: "Google Antigravity",
    note: "最多 200 席，分批开放。年付折月为起价。合作模型默认关闭，须管理员开启并预付费，试用期不可用。",
    url: "https://antigravity.google/pricing/" },

  { id: "plan-0023", vendor: "xAI", plan: "Grok Free", cat: "official", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false, freeCodingEntry: false,
    quota: "约 10 prompts / 2 小时（第三方观察口径）",
    models: "Grok 4.3（受限）",
    tools: "grok.com、X app",
    note: "已并入 X Subscription Free（见该条），本条不列入免费 Coding 入口",
    url: "https://x.ai/pricing", sameAs: "plan-0213" },
  { id: "plan-0024", vendor: "xAI", plan: "SuperGrok Lite", cat: "official", region: "intl", priceM: 10, priceY: null, cur: "USD", seat: false,
    quota: "2× Free 对话时长；15 视频/日",
    models: "Grok 4.3（分阶段）",
    tools: "grok.com、X app",
    note: "原 SuperGrok 账户可保留订阅，网页续费金额待核。新用户查看 X Subscription。美区 App Store 列出的内购项目未逐项标明周期，请在原渠道确认下次扣款。",
    url: "https://x.ai/pricing" },
  { id: "plan-0025", vendor: "xAI", plan: "SuperGrok（老用户续费）", cat: "official", region: "intl", priceM: 30, priceY: null, cur: "USD", seat: false,
    codingSurface: true,
    ownClient: true,
    quota: "5× Free 对话时长；含 Grok Build 编码工具",
    models: "Grok 4.3、grok-build-0.1（256K 上下文）",
    tools: "Grok Build、grok.com、X app",
    note: "2026-10-12 起不再接受新注册，现有用户可保留原价与权益或切换；新用户改购 X Subscription（Premium $30 含原 SuperGrok 权益）。美区 App Store 列出的内购项目未逐项标明周期，请在原渠道确认下次扣款。",
    url: "https://x.ai/pricing", renewalOnly: true },
  { id: "plan-0026", vendor: "xAI", plan: "SuperGrok Plus（老用户续费）", cat: "official", region: "intl", priceM: 100, priceY: null, cur: "USD", seat: false,
    codingSurface: true,
    ownClient: true,
    quota: "Chat/Imagine/Voice/Build 全线更高用量；高峰优先",
    models: "Grok 4.3",
    tools: "Grok Build、grok.com、X app",
    note: "2026-10-12 起不再接受新注册，现有用户可保留原价与权益或切换；新用户改购 X Subscription。美区 App Store 列出的内购项目未逐项标明周期，请在原渠道确认下次扣款。",
    url: "https://x.ai/pricing", renewalOnly: true },
  { id: "plan-0027", vendor: "xAI", plan: "SuperGrok Heavy", cat: "official", region: "intl", priceM: 300, priceY: null, cur: "USD", seat: false,
    codingSurface: true,
    ownClient: true,
    quota: "最大限额；多 agent 模式最高 16 个并行；最新旗舰确认全量访问",
    models: "Grok 4.3",
    tools: "Grok Build、多 agent Heavy 模式",
    note: "原 SuperGrok 账户可保留订阅，网页续费金额待核。新用户查看 X Subscription。美区 App Store 列出的内购项目未逐项标明周期，请在原渠道确认下次扣款。",
    url: "https://x.ai/pricing" },
  { id: "plan-0213", vendor: "xAI", plan: "X Subscription Free", cat: "official", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    codingSurface: true, ownClient: true,
    quota: "有限额度：Grok 每日访问（Chat/Imagine/Voice/Build 受限）与 Cursor 编程 Agent 入门额度；无 Grok Bot 与云端 Agent",
    models: "Grok 4.5–4.7 等第一方模型（受限）",
    tools: "Grok Build 桌面应用（原 Cursor，Agent 受限）、Grok Build 终端（受限）、grok.com、X app",
    note: "2026-10-12 起取代 Grok Free 与 Cursor Hobby，作为新用户的免费档；含标准 X 账户功能 2026-11-30 官方公告把 Cursor 桌面应用并入 Grok Build 品牌，并写明核心 IDE、会话与第三方模型体验不变；本次未改月费。订阅文档最后更新仍为 2026-10-11，正文仍使用 Cursor。2026-12-07 起，Slack、GitHub、Linear、Jira 等处的 @Cursor 改为 @Build。",
    url: "https://docs.x.ai/x-subscription/pricing" },
  { id: "plan-0214", vendor: "xAI", plan: "X Subscription Plus", cat: "official", region: "intl", priceM: 8, priceY: 6.67, annualTotal: 80, cur: "USD", seat: false,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "基准额度（Base）：Grok 与 Cursor 共享每周第一方用量池；用尽后可预充值续用或等每周刷新",
    models: "仅 Grok 模型（Grok 4.5–4.7）；不提供第三方模型",
    tools: "Grok Build 桌面应用（原 Cursor IDE）与终端、Grok Chat/Voice/Imagine、Grok API（按模型费率另计，独立于订阅周额度）、grok.com、X app",
    note: "2026-10-12 推出；年付 $80（官方标 $7/月）；不含 Grok Bot、云端 Agent 与 Bugbot；X 认证标记等权益需关联个人 X 账户；标价不含税 2026-11-30 官方公告把 Cursor 桌面应用并入 Grok Build 品牌，并写明核心 IDE、会话与第三方模型体验不变；本次未改月费。订阅文档最后更新仍为 2026-10-11，正文仍使用 Cursor。2026-12-07 起，Slack、GitHub、Linear、Jira 等处的 @Cursor 改为 @Build。",
    url: "https://docs.x.ai/x-subscription/pricing" },
  { id: "plan-0215", vendor: "xAI", plan: "X Subscription Premium", cat: "official", region: "intl", priceM: 30, priceY: 25, annualTotal: 300, cur: "USD", seat: false,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "4× Plus：Grok 与 Cursor 共享每周第一方用量池（含 Grok Bot）；用尽后可预充值续用或等每周刷新",
    models: "Grok 4.5–4.7、Composer 2.5（每周共享池）；Claude Opus 5.5 / Sonnet 5.5、GPT-6、Gemini 3.8 Flash 等第三方模型在 Cursor 中按量另付（API 牌价，预充值，首次调用起计费）",
    tools: "Cursor IDE / CLI / 云端 Agent 与自动化、Bugbot 代码审查、Grok Build、Grok Bot、grok.com、X app",
    note: "2026-10-12 推出，官方称含原 SuperGrok、Cursor Pro 与 X Premium+ 权益（原合计 $90/月）；年付 $300（官方标 $25/月）；第三方模型没有赠额；标价不含税",
    url: "https://docs.x.ai/x-subscription/pricing" },
  { id: "plan-0216", fieldRefs: {"models":"plan-0215","tools":"plan-0215"}, vendor: "xAI", plan: "X Subscription Super", cat: "official", region: "intl", priceM: 100, priceY: 83.33, annualTotal: 1000, cur: "USD", seat: false,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "15× Plus：Grok 与 Cursor 共享每周第一方用量池（含 Grok Bot）；高峰时段优先访问模型；用尽后可预充值续用",
    models: "同 Premium",
    tools: "同 Premium",
    note: "2026-10-12 推出；年付 $1000（官方标 $84/月）；第三方模型按量另付；标价不含税",
    url: "https://docs.x.ai/x-subscription/pricing" },
  { id: "plan-0217", fieldRefs: {"models":"plan-0215","tools":"plan-0215"}, vendor: "xAI", plan: "X Subscription Ultra", cat: "official", region: "intl", priceM: 200, priceY: 166.67, annualTotal: 2000, cur: "USD", seat: false,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "50× Plus：Grok 与 Cursor 共享每周第一方用量池（含 Grok Bot）；高峰优先，最早体验新产品与模型；用尽后可预充值续用",
    models: "同 Premium",
    tools: "同 Premium",
    note: "2026-10-12 推出；年付 $2000（官方标 $167/月）；第三方模型按量另付；标价不含税",
    url: "https://docs.x.ai/x-subscription/pricing" },
  { id: "plan-0218", fieldRefs: {"models":"plan-0215","tools":"plan-0215"}, vendor: "xAI", plan: "X Subscription Teams（Premium 席位）", cat: "team", region: "intl", priceM: 30, priceY: null, cur: "USD", seat: true,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "每席额度同个人 Premium（4× Plus），每席独立周池、席间不共享；团队共享预充值余额",
    models: "同个人 Premium",
    tools: "同个人 Premium，另含 SAML/OIDC SSO、集中计费与用量分析、团队隐私设置",
    note: "2026-10-12 推出；按席月付，团队年付价未公开；第三方模型从首次调用起按 API 牌价另付。符合条件的第三方请求再加 $0.25/百万 tokens。所有价格层缓存读取价均低于 $0.10/百万 tokens 的第三方模型，以及 Grok、Composer 等第一方模型，免收这笔附加费；席位档可混搭；标价不含税",
    url: "https://docs.x.ai/x-subscription/pricing" },
  { id: "plan-0219", fieldRefs: {"models":"plan-0215","tools":"plan-0215"}, vendor: "xAI", plan: "X Subscription Teams（Super 席位）", cat: "team", region: "intl", priceM: 100, priceY: null, cur: "USD", seat: true,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "每席额度同个人 Super（15× Plus），每席独立周池、席间不共享；高峰优先；团队共享预充值余额",
    models: "同个人 Premium",
    tools: "同个人 Premium，另含 SAML/OIDC SSO、集中计费与用量分析、团队隐私设置",
    note: "2026-10-12 推出；按席月付，团队年付价未公开；第三方模型从首次调用起按 API 牌价另付。符合条件的第三方请求再加 $0.25/百万 tokens。所有价格层缓存读取价均低于 $0.10/百万 tokens 的第三方模型，以及 Grok、Composer 等第一方模型，免收这笔附加费；席位档可混搭；标价不含税",
    url: "https://docs.x.ai/x-subscription/pricing" },
  { id: "plan-0220", fieldRefs: {"models":"plan-0215","tools":"plan-0215"}, vendor: "xAI", plan: "X Subscription Teams（Ultra 席位）", cat: "team", region: "intl", priceM: 200, priceY: null, cur: "USD", seat: true,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "每席额度同个人 Ultra（50× Plus），每席独立周池、席间不共享；团队共享预充值余额",
    models: "同个人 Premium",
    tools: "同个人 Premium，另含 SAML/OIDC SSO、集中计费与用量分析、团队隐私设置",
    note: "2026-10-12 推出；按席月付，团队年付价未公开；第三方模型从首次调用起按 API 牌价另付。符合条件的第三方请求再加 $0.25/百万 tokens。所有价格层缓存读取价均低于 $0.10/百万 tokens 的第三方模型，以及 Grok、Composer 等第一方模型，免收这笔附加费；席位档可混搭；标价不含税",
    url: "https://docs.x.ai/x-subscription/pricing" },

  { id: "plan-0028", vendor: "Mistral", plan: "Mistral Vibe Free", cat: "official", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    quota: "免费使用有限的 Vibe 编码会话，具体次数未公布。",
    models: "Mistral Medium 3.5 等",
    tools: "Vibe CLI/IDE/Web（受限）",
    note: "Mistral 5 Nano 与 Flash 公开预览版明确对 Vibe 付费用户开放，Free 资格待核。",
    url: "https://mistral.ai/pricing" },
  { id: "plan-0029", vendor: "Mistral", plan: "Mistral Vibe Pro", cat: "official", region: "intl", priceM: 14.99, priceY: null, cur: "USD", seat: false,
    quota: "Vibe 全天编码（CLI/IDE/Web）；含 $30/月 API credits",
    models: "Mistral Medium 3.5、Devstral",
    tools: "Vibe CLI、Vibe for IDE（VS Code/JetBrains）、Vibe on web、远程编码 agent",
    note: "2026-12-11 定价页可见价仍为 $14.99/月，不含税，价格组件没有折扣。结构化报价另列 Vibe Education：已验证学生 $0，最长 12 个月。页面不再出现学生价 $5.99/月。 2026-12-17 两款 Mistral 5 进入 Vibe 付费档公开预览，额度未单列。",
    url: "https://mistral.ai/pricing", modelIncludes: ["Mistral Medium 3.5","Devstral","Mistral 5 Nano Preview","Mistral 5 Flash Preview"] },
  { id: "plan-0030", fieldRefs: {"models":"plan-0029","tools":"plan-0029"}, vendor: "Mistral", plan: "Mistral Vibe Team", cat: "team", region: "intl", priceM: 24.99, priceY: null, cur: "USD", seat: true,
    quota: "每用户 $50/月 credits；30GB 存储/用户",
    models: "同 Pro",
    tools: "同 Pro + 协作、域名验证",
    note: "2026-12-17 两款 Mistral 5 进入 Vibe 付费档公开预览，额度未单列。",
    url: "https://mistral.ai/pricing" },

  { id: "plan-0031", vendor: "Z.ai", plan: "GLM Coding V3 Lite", cat: "official", region: "intl", priceM: 18, priceY: 12.6, annualTotal: 151.2, cur: "USD", seat: false,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "2,000 credits/5 小时，10,000 credits/周。95% 缓存命中时，GLM-5.4 官方估算每周 72–146 百万 tokens。",
    models: "GLM-5.4、GLM-5.3、GLM-5.3-Flash。",
    tools: "Claude Code、Cline、OpenCode、Goose（Anthropic 兼容端点）；Pi（使用订阅 Key）",
    note: "当前月付 $18，季付 $43.2，年付 $151.2；旧公告金额已过时。非高峰减半及限时活动按官方使用文档执行。2026-11-24 至 2027-01-31，GLM-5.3-Flash 按原积分消耗的 50% 计。使用 AutoClaw 时，有周额度的套餐可用 GLM-5.4 额度为 GLM-5.3 的 1.5 倍。",
    url: "https://z.ai/subscribe" },
  { id: "plan-0032", vendor: "Z.ai", plan: "GLM Coding V3 Pro", cat: "official", region: "intl", priceM: 80, priceY: 56, annualTotal: 672, cur: "USD", seat: false,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "12,000 credits/5 小时，60,000 credits/周。95% 缓存命中时，GLM-5.4 官方估算每周 440–870 百万 tokens。",
    models: "GLM-5.4、GLM-5.3、GLM-5.3-Flash。",
    tools: "Claude Code、Cline、OpenCode、Goose；Pi（使用订阅 Key）",
    note: "当前月付 $80，季付 $192，年付 $672；旧公告金额已过时。非高峰减半及限时活动按官方使用文档执行。2026-11-24 至 2027-01-31，GLM-5.3-Flash 按原积分消耗的 50% 计。使用 AutoClaw 时，有周额度的套餐可用 GLM-5.4 额度为 GLM-5.3 的 1.5 倍。",
    url: "https://z.ai/subscribe" },
  { id: "plan-0033", vendor: "Z.ai", plan: "GLM Coding V3 Max", cat: "official", region: "intl", priceM: 168, priceY: 117.6, annualTotal: 1411.2, cur: "USD", seat: false,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "28,000 credits/5 小时，140,000 credits/周。95% 缓存命中时，GLM-5.4 官方估算每周 1,014–2,028 百万 tokens。",
    models: "GLM-5.4、GLM-5.3、GLM-5.3-Flash。",
    tools: "Claude Code、Cline、OpenCode、Goose；Pi（使用订阅 Key）",
    note: "当前月付 $168，季付 $403.2，年付 $1411.2；旧公告金额已过时。非高峰减半及限时活动按官方使用文档执行。2026-11-24 至 2027-01-31，GLM-5.3-Flash 按原积分消耗的 50% 计。使用 AutoClaw 时，有周额度的套餐可用 GLM-5.4 额度为 GLM-5.3 的 1.5 倍。",
    url: "https://z.ai/subscribe" },

  /* ---- Z.ai V1/V2（历史版本） ---- */
  { id: "plan-0034", vendor: "Z.ai", plan: "GLM Coding V1 Lite（已停售）", cat: "official", region: "intl", priceM: 3, priceY: null, cur: "USD", seat: false, availability: "retired",
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "约 120 prompts/5h（10 并发）；无每周上限",
    models: "GLM-4.5 时代",
    tools: "Claude Code",
    note: "2025-09 上线（$3/$15，Exclusive to Claude Code）；2026-02-12 停售；存量 2026-04-30 关自动续订",
    url: "https://docs.z.ai/devpack/transition.md" },
  { id: "plan-0035", vendor: "Z.ai", plan: "GLM Coding V1 Pro（已停售）", cat: "official", region: "intl", priceM: 15, priceY: null, cur: "USD", seat: false, availability: "retired",
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "约 600 prompts/5h（30 并发）；无每周上限",
    models: "GLM-4.5 时代",
    tools: "Claude Code",
    note: "同上",
    url: "https://docs.z.ai/devpack/transition.md" },
  { id: "plan-0036", vendor: "Z.ai", plan: "GLM Coding V2 Lite（老用户续费）", cat: "official", region: "intl", priceM: 18, priceY: null, cur: "USD", seat: false, renewalOnly: true,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "约 80 prompts/5h + 约 400 prompts/周；高峰 3x/非高峰 2x 抵扣",
    models: "GLM-5 系列",
    tools: "Claude Code",
    note: "2026-02-12 上线（2-4 月间从 $3→$10→$18 多次调价）；V2 老用户可续订/升档。使用 AutoClaw 时，有周额度的套餐可用 GLM-5.4 额度为 GLM-5.3 的 1.5 倍。",
    url: "https://docs.z.ai/devpack/notice/usage-revision.md" },
  { id: "plan-0037", vendor: "Z.ai", plan: "GLM Coding V2 Pro（老用户续费）", cat: "official", region: "intl", priceM: 72, priceY: null, cur: "USD", seat: false, renewalOnly: true,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "约 400 prompts/5h + 约 2,000 prompts/周",
    models: "GLM-5 系列",
    tools: "Claude Code",
    note: "同上。使用 AutoClaw 时，有周额度的套餐可用 GLM-5.4 额度为 GLM-5.3 的 1.5 倍。",
    url: "https://docs.z.ai/devpack/notice/usage-revision.md" },
  { id: "plan-0038", vendor: "Z.ai", plan: "GLM Coding V2 Max（老用户续费）", cat: "official", region: "intl", priceM: 160, priceY: null, cur: "USD", seat: false, renewalOnly: true,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "约 1,600 prompts/5h + 约 8,000 prompts/周",
    models: "GLM-5 系列",
    tools: "Claude Code",
    note: "同上。使用 AutoClaw 时，有周额度的套餐可用 GLM-5.4 额度为 GLM-5.3 的 1.5 倍。",
    url: "https://docs.z.ai/devpack/notice/usage-revision.md" },
  { id: "plan-0284", vendor: "Z.ai", plan: "GLM Coding Team Standard Seat", cat: "team", region: "intl", priceM: 88, priceY: 79.2, cur: "USD", seat: true,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "每席 15,000 credits/5 小时、66,000 credits/周。",
    models: "GLM 系列，具体模型与积分消耗见团队版说明。",
    tools: "GLM Coding Plan 团队 Key 支持的编程工具",
    note: "2 席起购，标准与高级席位不能混购。可开启超额按量付费，年付展示折月起价。价格未含适用税费。",
    url: "https://z.ai/subscribe" },
  { id: "plan-0285", vendor: "Z.ai", plan: "GLM Coding Team Premium Seat", cat: "team", region: "intl", priceM: 188, priceY: 169.2, cur: "USD", seat: true,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "每席 35,000 credits/5 小时、155,000 credits/周。",
    models: "GLM 系列，具体模型与积分消耗见团队版说明。",
    tools: "GLM Coding Plan 团队 Key 支持的编程工具",
    note: "2 席起购，标准与高级席位不能混购。可开启超额按量付费，年付展示折月起价。价格未含适用税费。",
    url: "https://z.ai/subscribe" },

  /* ---- OpenCode（开源终端 AI 编程 agent） ---- */
  { id: "plan-0039", vendor: "OpenCode (Anomaly/SST)", plan: "OpenCode Zen（按量付费）", cat: "tool", region: "intl", priceM: null, priceY: null, cur: "USD", seat: false,
    quota: "按 token 计费（零加价）；余额<$5 自动续充 $20（可关闭）；充值手续费 4.4%+$0.30/笔；可设工作区/成员级月度用量上限",
    models: "按量模型目录含 OpenAI、Anthropic、Google、Grok、Qwen、DeepSeek、GLM、Kimi、MiniMax 等；Step 5 Preview Free 等另有临时免费档，名单会变化",
    tools: "OpenCode 或其他编程 agent；V2 Console 提供 opencode.ai/inference/v1 下的 Anthropic/OpenAI/Google 等兼容端点",
    note: "原 Zen 文档已重定向到 V2 Console 模型目录；无固定订阅档位；免费模型有独立条件，不表示全部模型免费",
    url: "https://opencode.ai/v2/docs/console/models/" },
  { id: "plan-0040", vendor: "OpenCode (Anomaly/SST)", plan: "OpenCode Go", cat: "tool", region: "intl", priceM: 10, priceY: 9, cur: "USD", seat: false,
    windowPeriod: "5h",
    quota: "付费模型共享月度额度。5 小时为月额度的 20%，每周为 50%。整月只用一种模型时的美元上限示例：GLM-5.3 $200、GLM-5.3 Flash $60、DeepSeek V4.1 Flash $100、Kimi K3 $15。各模型不可相加。",
    models: "Muse Ember 1.1（Meta 地区限制，保留数据 30 天，不用于训练）；Beam Contributor 免费（需允许训练，中国大陆、港澳等地区不可用）；Iceman Contributor Free 限时免费（需允许训练）；SubQ Savant 1.4（地区限制，不用于训练，数据保留 30 天）。模型受工作区隐私与地区设置限制。",
    tools: "OpenCode 及经验证兼容客户端（Claude Code、Codex、Pi、jcode、OpenClaw、Kilo Code CLI、Hermes、MiMo Code 等，须保留稳定会话标识，部分客户端需更新）；端点 opencode.ai/inference/go/v1",
    note: "购买者或管理员可从工作区余额支付订阅或续费。续费余额不足时，周期结束后第 1、3、7 天重试，补足后也会重试。额外用量另计。2026-12-10 文档另列 3 个月 28.50 美元（折合每月 9.50 美元）、6 个月 55.50 美元（折合每月 9.25 美元）、12 个月 108 美元（折合每月 9 美元）。额度仍按月重置，较长周期不增加额度。2026-12-04 模型接口：本档 Gemini 4 Argon、GLM-5.4 与 MiniMax M4 的月度美元上限均为 15。Argon 标价仍为每百万 tokens 输入 $4、输出 $20、缓存 $0.20；GLM-5.4 为输入 $1.40、缓存 $0.26、输出 $4.40；MiniMax M4 为输入 $0.80、缓存 $0.05、输出 $3.10。GLM-5.3、GLM-5.3 Flash、DeepSeek V4.1 Flash、Kimi K3 的示例上限未改。逐型号数据保留与隐私规则见官方表。 2026-12-12 文档新增 Gift Go：可一次性赠送 1、3、6 或 12 个月 Go，价格与同长度周期相同，为 $10 / $28.50 / $55.50 / $108，另计税，赠送方不自动续费。正在小范围开放，可选时长视账户与付款记录而定。领取方不能处于 Go Plus、Go Teams 或发票账单。月费未改。 2026-12-20 目录另列 Gemini Decision 1 / 2、GPT-6 Luna Decision、Jev 1.14 / 1.16 决策接口和 embedding 模型。订阅目录列有 Kimi K3.2 Flash、Kimi K3.1 Pro Fast 和 GLM-5.3 Fast，具体消耗随模型而异。 SubQ Savant 1.4 与 1.5 均有地区限制，不用于训练，数据保留 30 天。2026-12-29 模型接口：两款在本档每月用量上限均为 $60。接口显示名已是 SubQ Savant 1.4，标价每百万 tokens 输入 $0.10、缓存读取 $0.01、输出 $0.50。Jev 1.16 本档每月用量上限仍为 $10。Jev 1.16 五折活动已结束。TypeSafe 自 2027-01-01 00:00 UTC 起恢复标准费率。Go 文档列 Jev 1.16 和 1.14 每百万输入 $0.042，输出免费。1.16 接口仍列 $0.021 底价及 1 月 1 日起的两倍系数，未标时区。两款决策模型都有地区限制，单独使用任一款时本档月上限为 $10，共用套餐额度。DeepSeek V4.1 Flash 1214 和 V4 Pro 的零保留协议按月续签，本期至 2027-01-31。",
    url: "https://opencode.ai/docs/console/go/", quotaSharing: "shared", annualTotal: 108, modelIncludes: ["GPT-6 Luna","GPT-5.6 Luna","Claude Haiku 5.5","GLM-5.4","GLM-5.3","GLM-5.3 Flash","Kimi K3","Kimi K3.1 Pro","DeepSeek V4.1 Flash 1214","DeepSeek V4.1 Flash 1214 Fast","DeepSeek V4 Pro","Grok 4.7","Gemini 4 Argon","Qwen3.8 Max","Qwen3.8 Flash","Qwen3.7 Plus","Qwen4 Max","MiniMax M4","MiniMax M3","MiniMax M3.1 Flash","Hy4","MiMo V2.6 Flash","MiMo V2.6 Pro","Step 5","LongCat 2.5","Muse Ember 1.1","Beam Contributor","Iceman Contributor Free","SubQ Savant 1.4","GLM-5.3 Fast","Kimi K3.1 Pro Fast","Kimi K3.2 Flash","SubQ Savant 1.5","Hy4.1 flash"] },
  { id: "plan-0041", vendor: "OpenCode (Anomaly/SST)", plan: "OpenCode Enterprise", cat: "team", region: "intl", priceM: null, priceY: null, cur: "USD", seat: true,
    quota: "私有化/自有 LLM 网关场景不按 token 收费",
    models: "任意（可强制仅用内部 AI 网关）",
    tools: "Central Config、SSO、禁用外部 provider、私有 npm 仓库",
    note: "联系销售（按席位定价）",
    url: "https://opencode.ai/docs/enterprise" },

  /* ---- R4 Coder（第三方国产模型 API 中转，2026-09-29 官网直抓更新） ---- */
  { id: "plan-0042", vendor: "R4 Coder（r4.codes）", plan: "Starter 预付包（已下架）", cat: "tool", region: "cn", priceM: 5, priceY: null, cur: "USD", seat: false, availability: "retired", billingUnit: "one-time",
    quota: "（已下架）原：一次性 $5 预付含 $30 可用额度（6 倍面值），30 天有效；最高 6 并发；模型折扣：Kimi K3 0.28 折、GLM 5.2 0.42 折、DeepSeek V4 Flash 0.83 折",
    models: "Kimi K3、GLM 5.3/5.3-Flash、DeepSeek V4.1 Flash/V4 Pro 等纯开源模型（无 Claude/GPT）",
    tools: "单一端点 api.r4.codes/v1 同时支持 OpenAI/Anthropic 协议；可接 Claude Code、Codex 等",
    note: "⚠️ 2026-09-30 确认下架（用户报告 + 官方现行首页已无该档，当日缓存旧页仍显示）；同时官网新增 $50 Code Max 档",
    url: "https://r4.codes/" },
  { id: "plan-0043", fieldRefs: {"tools":"plan-0042"}, vendor: "R4 Coder（r4.codes）", plan: "Code Max 预付包", cat: "tool", region: "cn", priceM: 50, priceY: null, cur: "USD", seat: false, availability: null, billingUnit: "one-time",
    quota: "一次性 $50 预付含 $50 额度，30 天有效，最高 8 并发。",
    models: "可用于当期目录中的任一模型，具体型号随目录调整。",
    tools: "同 Starter",
    note: "官网展示开通入口。按一次性预付包计，未验证登录后的库存。",
    url: "https://r4.codes/" },
  { id: "plan-0044", fieldRefs: {"models":"plan-0042","tools":"plan-0042"}, vendor: "R4 Coder（r4.codes）", plan: "Code Lite 预付包", cat: "tool", region: "cn", priceM: 10, priceY: null, cur: "USD", seat: false, availability: null, billingUnit: "one-time",
    quota: "一次性 $10 预付含 $10 额度，30 天有效，最高 6 并发。",
    models: "可用于当期目录中的任一模型，具体型号随目录调整。",
    tools: "同 Starter",
    note: "官网展示开通入口。按一次性预付包计，未验证登录后的库存。",
    url: "https://r4.codes/" },
  { id: "plan-0045", fieldRefs: {"models":"plan-0042","tools":"plan-0042"}, vendor: "R4 Coder（r4.codes）", plan: "Code Pro 预付包", cat: "tool", region: "cn", priceM: 20, priceY: null, cur: "USD", seat: false, availability: null, billingUnit: "one-time",
    quota: "一次性 $20 预付含 $20 额度，30 天有效，最高 6 并发。",
    models: "可用于当期目录中的任一模型，具体型号随目录调整。",
    tools: "同 Starter",
    note: "官网展示开通入口。按一次性预付包计，未验证登录后的库存。",
    url: "https://r4.codes/" },
  { id: "plan-0264", vendor: "R4 Coder（r4.codes）", plan: "Code Ultra 预付包", cat: "tool", region: "cn", priceM: 100, priceY: null, cur: "USD", seat: false, billingUnit: "one-time",
    quota: "一次性 $100 预付含 $100 额度，30 天有效，最高 12 并发。",
    models: "可用于当期目录中的任一模型，具体型号随目录调整。",
    tools: "单一端点 api.r4.codes/v1 同时支持 OpenAI/Anthropic 协议；可接 Claude Code、Codex 等",
    note: "官网展示开通入口。按一次性预付包计，未验证登录后的库存。",
    url: "https://r4.codes/" },
  { id: "plan-0265", vendor: "R4 Coder（r4.codes）", plan: "Code Titan 预付包", cat: "tool", region: "cn", priceM: 200, priceY: null, cur: "USD", seat: false, billingUnit: "one-time",
    quota: "一次性 $200 预付含 $200 额度，30 天有效，最高 16 并发。",
    models: "可用于当期目录中的任一模型，具体型号随目录调整。",
    tools: "单一端点 api.r4.codes/v1 同时支持 OpenAI/Anthropic 协议；可接 Claude Code、Codex 等",
    note: "官网展示开通入口。按一次性预付包计，未验证登录后的库存。",
    url: "https://r4.codes/" },

  /* ---- ZenMux（企业级 LLM API 聚合平台，保险赔付机制，Flows 订阅制 + 按量） ---- */
  { id: "plan-0046", vendor: "ZenMux", plan: "Free", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false, freeCodingEntry: false,
    windowPeriod: "5h",
    quota: "每 5 小时 5 Flows。",
    models: "Claude、GPT、Gemini、GLM、Kimi、MiniMax 等（100+ 模型目录）",
    tools: "网页 Studio（Free 档无 API）",
    note: "运营主体 NexaMind Singapore。Free 档无 API，不能接到 Claude Code / Codex，不列入免费 Coding 入口。付费档才有 API",
    url: "https://zenmux.ai/docs/guide/subscription.html" },
  { id: "plan-0047", vendor: "ZenMux", plan: "Starter", cat: "tool", region: "intl", priceM: 20, priceY: null, cur: "USD", seat: false,
    windowPeriod: "5h",
    quota: "每 5 小时 50 Flows；每月另有 4 次窗口重置。",
    models: "基础模型 + 部分限时旗舰",
    tools: "Claude Code、Codex、Cline、Cursor、OpenCode、Gemini CLI、GitHub Copilot 等（OpenAI /v1 + Anthropic /api/anthropic 双协议）",
    note: "月度重置 4 次",
    url: "https://zenmux.ai/docs/guide/subscription.html" },
  { id: "plan-0048", fieldRefs: {"tools":"plan-0047"}, vendor: "ZenMux", plan: "Max", cat: "tool", region: "intl", priceM: 100, priceY: null, cur: "USD", seat: false,
    windowPeriod: "5h",
    quota: "每 5 小时 300 Flows；每月另有 3 次窗口重置。",
    models: "基础 + 旗舰全模型",
    tools: "同 Starter",
    note: "月度重置 3 次；官方 Claude Code 接入文档齐全",
    url: "https://zenmux.ai/docs/guide/subscription.html" },
  { id: "plan-0049", fieldRefs: {"tools":"plan-0047"}, vendor: "ZenMux", plan: "Ultra", cat: "tool", region: "intl", priceM: 200, priceY: null, cur: "USD", seat: false,
    windowPeriod: "5h",
    quota: "每 5 小时 800 Flows；每月另有 2 次窗口重置。",
    models: "全部模型",
    tools: "同 Starter",
    note: "月度重置 2 次；订阅 24h 内未超面值可退（收 5%）",
    url: "https://zenmux.ai/docs/guide/subscription.html" },
  { id: "plan-0050", fieldRefs: {"models":"plan-0049","tools":"plan-0049"}, vendor: "ZenMux", plan: "按量充值（PAYG）", cat: "tool", region: "intl", priceM: null, priceY: null, cur: "USD", seat: false,
    quota: "1 Credit = $1，充值 $5–25,000 可自定义；+10% 充值赠送；无速率限制、无并发上限（生产定位）",
    models: "同上（100+ 模型）",
    tools: "同上",
    note: "Stripe / 支付宝（Antom）；退款 24h 内未使用 Credit 可退（收 5% 平台费）",
    url: "https://zenmux.ai/docs/guide/pay-as-you-go.html" },

  /* ---- 2026-09 增补：第三方中转站（Claude Code / Codex API 中转，多为充值制/号池制） ---- */
  { id: "plan-0051", vendor: "PackyCode/PackyAPI", plan: "主站按量充值（1元=1刀）", cat: "tool", region: "cn", priceM: null, priceY: null, cur: "CNY", seat: false,
    quota: "按量充值，1 元人民币兑换 1 美元站内额度。按模型单价和账户可用分组倍率扣减。",
    models: "Claude 全系、GPT/Codex、Gemini、GLM、Kimi、Qwen、DeepSeek、Grok 等",
    tools: "Claude Code、Codex（CC 分组禁止接 Cline/OpenCode 等第三方工具，违者封号）",
    note: "旧站无法访问。最低充值额、赠金、分组折扣与退款条件未核实，请在付款前查看订单。",
    url: "https://www.packyapi.ai/pricing" },
  { id: "plan-0052", vendor: "PackyCode (Codex 站)", plan: "Codex 包月（已停售）", cat: "tool", region: "cn", priceM: 60, priceY: null, cur: "CNY", seat: false, availability: "retired",
    quota: "约 ¥60/枚（限购 1 枚/月，超出 ¥80/枚）；宣传 $60 额度可跑 Codex 约 1,500–2,500 次任务",
    models: "GPT/Codex 系列",
    tools: "Codex CLI（独立端点 codex-api.packycode.com/v1）",
    note: "2026-10-04 官网明确已停止销售，购买按钮禁用，建议转至 PackyAPI 按量使用。本站原记录 ¥60 为历史社区券价，现行可购买价格无法确认。",
    url: "https://codex.packycode.com/pricing" },
  { id: "plan-0053", vendor: "AICodeMirror", plan: "PRO", cat: "tool", region: "cn", priceM: 259, priceY: 220.1, annualTotal: 2641, cur: "CNY", seat: false,
    quota: "305,000 credits/月（credit 单位口径官方未公布）；周付 ¥89、季付 ¥699",
    models: "Claude Opus 4 / Sonnet 4（定位 Claude Code 官方共享号池）",
    tools: "Claude Code（宣传另支持 Codex、Gemini CLI）",
    note: "年付 ¥2,641（原价 15% off，折合 ¥220/月）；注册送免费额度",
    url: "https://www.aicodemirror.com/api/pricing" },
  { id: "plan-0054", fieldRefs: {"models":"plan-0053","tools":"plan-0053"}, vendor: "AICodeMirror", plan: "MAX", cat: "tool", region: "cn", priceM: 559, priceY: 475, annualTotal: 5700, cur: "CNY", seat: false,
    quota: "699,000 credits/月",
    models: "同 PRO 档",
    tools: "同 PRO 档",
    note: "年付 ¥5,700（折合 ¥475/月）；季付 ¥1,509",
    url: "https://www.aicodemirror.com/api/pricing" },
  { id: "plan-0055", fieldRefs: {"models":"plan-0053","tools":"plan-0053"}, vendor: "AICodeMirror", plan: "ULTRA", cat: "tool", region: "cn", priceM: 1259, priceY: 1079.5, annualTotal: 12954, cur: "CNY", seat: false,
    quota: "1,678,000 credits/月",
    models: "同 PRO 档",
    tools: "同 PRO 档",
    note: "年付 ¥12,954（折合 ¥1,079/月）；季付 ¥3,399；社区有'粉转黑、频繁调规则'评价",
    url: "https://www.aicodemirror.com/api/pricing" },
  { id: "plan-0056", vendor: "88code", plan: "FREE（已下架）", cat: "tool", region: "cn", priceM: 0, priceY: 0, cur: "CNY", seat: false, accessUnstable: true, availability: "retired",
    quota: "已停发。文档写明 FREE 不再向公众发放，仅包月用户可生成",
    models: "Claude、Codex",
    tools: "Claude Code、Codex",
    note: "2026-09-30：www.88code.ai 返回 403，docs.88code.org 连接失败；可达快照写明 FREE 已不发放。不列入免费 Coding 入口",
    url: "https://docs.88code.org/88code/pricing.html" },
  { id: "plan-0057", vendor: "88code", plan: "PayGo（¥66 一次性 200 刀）", cat: "tool", region: "cn", priceM: 66, priceY: null, cur: "CNY", seat: false, accessUnstable: true, billingUnit: "one-time",
    quota: "一次性 200 刀额度（非月付）；Claude/Codex 均支持，Codex 0.5 倍消耗",
    models: "Claude、Codex",
    tools: "Claude Code、Codex",
    note: "文档价 ¥66。另有 ¥666 一次性 1988 刀档。站点 2026-09-30 访问为 403，是否仍可下单未证实",
    url: "https://docs.88code.org/88code/pricing.html" },
  { id: "plan-0058", vendor: "88code", plan: "PLUS 包月", cat: "tool", region: "cn", priceM: 198, priceY: null, cur: "CNY", seat: false, accessUnstable: true,
    quota: "每天 40 刀，额度上限 20 美元，每天两次恢复至上限；最大 4 客户端并发",
    models: "Claude Max20 号池、Codex TEAM 号池",
    tools: "Claude Code、Codex",
    note: "仅提供中转，最终服务方为 Anthropic/OpenAI；按日退款。站点访问不稳定（403）",
    url: "https://docs.88code.org/88code/pricing.html" },
  { id: "plan-0059", fieldRefs: {"models":"plan-0058"}, vendor: "88code", plan: "PRO 包月", cat: "tool", region: "cn", priceM: 398, priceY: null, cur: "CNY", seat: false, accessUnstable: true,
    quota: "每天 120 刀，额度上限 60 美元，每天两次恢复至上限",
    models: "同 PLUS 档",
    tools: "Claude Code、Codex",
    note: "文档由 ¥298 调整为 ¥398。站点访问不稳定（403）",
    url: "https://docs.88code.org/88code/pricing.html" },
  { id: "plan-0060", fieldRefs: {"models":"plan-0058"}, vendor: "88code", plan: "MAX 包月", cat: "tool", region: "cn", priceM: 698, priceY: null, cur: "CNY", seat: false, accessUnstable: true,
    quota: "每天 200 刀，额度上限 100 美元，每天两次恢复至上限",
    models: "同 PLUS 档",
    tools: "Claude Code、Codex",
    note: "文档由 ¥598 调整为 ¥698。站点访问不稳定（403）",
    url: "https://docs.88code.org/88code/pricing.html" },
  { id: "plan-0061", vendor: "88code", plan: "PayGo（¥666 一次性 1988 刀）", cat: "tool", region: "cn", priceM: 666, priceY: null, cur: "CNY", seat: false, accessUnstable: true, billingUnit: "one-time",
    quota: "一次性 1988 刀额度（非月付）；一对一支持",
    models: "Claude、Codex",
    tools: "Claude Code、Codex",
    note: "文档新增档。站点 2026-09-30 访问为 403，是否仍可下单未证实",
    url: "https://docs.88code.org/88code/pricing.html" },
  { id: "plan-0062", vendor: "DuckCoding", plan: "按量（分组倍率制）", cat: "tool", region: "cn", priceM: null, priceY: null, cur: "CNY", seat: false,
    quota: "按模型单价与分组倍率结算。指南所列默认档为 Claude Code 1.5×、Codex 0.8×，累计充值档和当前分组可能不同。",
    models: "Claude、GPT",
    tools: "Claude Code、Codex",
    note: "价格页提示当前地区不可用。倍率、注册资格、退款和开票条件请以可用地区的账户页面为准。",
    url: "https://www.duckcoding.ai/pricing" },
  { id: "plan-0063", vendor: "AIGoCode", plan: "Pro（4 周订阅）", cat: "tool", region: "cn", priceM: 399, priceY: null, cur: "CNY", seat: false, billingUnit: "four-weeks",
    quota: "4 周总额度 440，每 7 天发放 110；额度以官网 credits 口径计。",
    models: "Claude 系列",
    tools: "Claude Code",
    note: "2026-10-04 直接核对官网：Pro 正常价与本站原记录相同，4 周订阅，不按自然月计算；官网称额度每 7 天发放，未列年付价。",
    url: "https://www.aigocode.net/" },
  { id: "plan-0064", vendor: "AIGoCode", plan: "Max（4 周订阅）", cat: "tool", region: "cn", priceM: 899, priceY: null, cur: "CNY", seat: false, billingUnit: "four-weeks",
    quota: "4 周总额度 1040，每 7 天发放 260；额度以官网 credits 口径计。",
    models: "Claude 系列",
    tools: "Claude Code",
    note: "2026-10-04 直接核对官网：Max 正常价与本站原记录相同，4 周订阅，不按自然月计算；官网称额度每 7 天发放，未列年付价。",
    url: "https://www.aigocode.net/" },
  { id: "plan-0065", vendor: "AIGoCode", plan: "Ultra（4 周订阅）", cat: "tool", region: "cn", priceM: 1799, priceY: null, cur: "CNY", seat: false, billingUnit: "four-weeks",
    quota: "4 周总额度 2120，每 7 天发放 530；额度以官网 credits 口径计。",
    models: "Claude 系列",
    tools: "Claude Code",
    note: "2026-10-04 直接核对官网：Ultra 正常价与本站原记录相同，4 周订阅，不按自然月计算；官网称额度每 7 天发放，未列年付价。",
    url: "https://www.aigocode.net/" },
  { id: "plan-0066", vendor: "DevPass", plan: "三档月订阅（$29/$79/$179）", cat: "tool", region: "intl", priceM: 29, priceY: null, cur: "USD", seat: false,
    autoRenewMonthly: 29,
    windowPeriod: "month",
    quota: "Lite/Pro/Max 月用量 $58/$158/$358（2×）；滚动24小时 8%/9%/10%，premium 周 10%/12%/15%；续期结转上限 $29/$79/$179。",
    models: "140+ 编程模型（如 Gemini Helium、MiniMax M4、DeepSeek V4.1 Flash 1214，随目录及路由调整）",
    tools: "OpenAI + Anthropic 双协议（Claude Code / Codex 可用）",
    note: "个人 Lite $29、Pro $79、Max $179，自动续费；2026-10-15 起额度减为2倍，官网现已确认。仅限获准编码客户端，个人使用；首档预算按 $29。",
    url: "https://devpass.llmgateway.io/" },
  { id: "plan-0067", vendor: "Chutes (chutes.ai)", plan: "Base / Plus / Pro（$3/$10/$20）", cat: "tool", region: "intl", priceM: 3, priceY: null, cur: "USD", seat: false,
    quota: "旧订阅公告改用等值按量额度上限，可能另设短时用量限制。当前公开页面按模型消耗扣减预付余额。",
    models: "GLM-5、Kimi、DeepSeek、MiniMax、Qwen（开源模型为主，OpenAI 兼容）",
    tools: "OpenAI 兼容端点",
    note: "套餐名中三个金额为历史月价，未确认目前仍可新购或按原价续费。",
    url: "https://chutes.ai/pricing" },

  /* ---- Command Code（终端编程 agent） ---- */
  { id: "plan-0068", vendor: "Command Code", plan: "Go", cat: "tool", region: "intl", priceM: 1, priceY: null, cur: "USD", seat: false,
    windowPeriod: "month",
    quota: "按型号最高 $10/月，滚动5小时3、7天6 credit units，同池消耗；额外按量 credits 独立。",
    models: "taste-1、DeepSeek V4.1 Flash 1214、GLM-5.3/Flash、部分 Qwen/Kimi/MiniMax 与限时免费模型",
    tools: "CLI（npm i -g command-code）+ 桌面应用；MCP、/skills、/commands、插件",
    note: "$1/月另收 processing fee；Go 的 API 入口仅配合 Moat，普通加量另计；官方未列年付价。",
    url: "https://commandcode.ai/pricing" },
  { id: "plan-0069", fieldRefs: {"tools":"plan-0068"}, vendor: "Command Code", plan: "GOAT", cat: "tool", region: "intl", priceM: 10, priceY: null, cur: "USD", seat: false,
    windowPeriod: "month",
    quota: "按型号最高 $100/月（DeepSeek V4.1 Flash 1214/latest）；Tencent Hy3 $70、Qwen 3.8 Flash $20、Gemini Helium $15；共享份额，滚动5小时14/7天35 credit units。",
    models: "DeepSeek V4.1 Flash 1214/latest、GLM-5.3 Flash、Ling 3.1 Flash 1019、Tencent Hy3、Qwen 3.8 Flash、GPT-5.6 Sol/Luna、Gemini Helium、Kimi K3.1 Pro、MiniMax M4 等，逐型号表。",
    tools: "同上",
    note: "月付另有 processing fee；单模型用量上限不可叠加，超额按量独立。",
    url: "https://commandcode.ai/pricing" },
  { id: "plan-0070", fieldRefs: {"tools":"plan-0069"}, vendor: "Command Code", plan: "Pro", cat: "tool", region: "intl", priceM: 20, priceY: null, cur: "USD", seat: false,
    windowPeriod: "month",
    quota: "按型号最高 $110/月（DeepSeek V4.1 Flash 1214/latest）；Tencent Hy3 $80、Qwen 3.8 Flash $30、Gemini Helium $25；共享份额，滚动5小时16/7天40 credit units。",
    models: "DeepSeek V4.1 Flash 1214/latest、GLM-5.3 Flash、Ling 3.1 Flash 1019、Tencent Hy3、Qwen 3.8 Flash、GPT-5.6 Sol/Luna、Gemini Helium、Kimi K3.1 Pro、MiniMax M4、Claude Sonnet 5.5、Claude Haiku 5.5 等，逐型号表。",
    tools: "同上",
    note: "月付另有 processing fee。Premium 多数型号月使用价值 $20，Claude Haiku 5.5 $30；Claude Opus、Claude Fable、Fugu Ultra 需 Max 或 Provider API 按量。额外按量 credits 独立。",
    url: "https://commandcode.ai/pricing" },
  { id: "plan-0071", fieldRefs: {"tools":"plan-0070"}, vendor: "Command Code", plan: "Max 10×", cat: "tool", region: "intl", priceM: 100, priceY: null, cur: "USD", seat: false,
    windowPeriod: "month",
    quota: "$150 credits/月，滚动5小时 $45、7天 $90；MiniMax M3 等优惠使用价值另计，高速率限制。",
    models: "开源 + premium 模型，具体型号及限额见官方表；MiniMax M3 可享2倍 usage 优惠。",
    tools: "同上",
    note: "$100/month + processing fee；额外按量 credits 独立。",
    url: "https://commandcode.ai/pricing" },
  { id: "plan-0072", fieldRefs: {"models":"plan-0071","tools":"plan-0071"}, vendor: "Command Code", plan: "Max 20×", cat: "tool", region: "intl", priceM: 200, priceY: null, cur: "USD", seat: false,
    windowPeriod: "month",
    quota: "$300 credits/月，滚动5小时 $90、7天 $180；最高速率限制，额外按量 credits 独立。",
    models: "同 Max 10×，额度翻倍",
    tools: "同上",
    note: "月付另有 processing fee；具体型号及优惠使用量见官方表。",
    url: "https://commandcode.ai/pricing" },
  { id: "plan-0073", vendor: "Command Code", plan: "Provider (API)", cat: "tool", region: "intl", priceM: 15, priceY: null, cur: "USD", seat: false,
    windowPeriod: "month",
    quota: "调用按 API 单价结算，充值余额可结转。FAQ 称含 $15 用量，抵扣条件以账单为准。",
    models: "50+ 模型",
    tools: "OpenAI/Anthropic 兼容端点",
    note: "每月 $15，银行卡另收 $1.01 处理费。未将可能抵扣的用量从首笔费用扣除。",
    url: "https://commandcode.ai/zh/provider" },

  /* ---- 2026-09 增补：AWS Kiro / Factory Droid / 讯飞 Astron / 阶跃 Step Plan / Canopy Wave / OpenCode Go Plus ---- */
  { id: "plan-0074", vendor: "AWS Kiro", plan: "Free", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    quota: "50 credits/月",
    models: "开放权重模型、Claude Sonnet 4.5、Claude Haiku 4.5（Free 档受限）。",
    tools: "Kiro IDE / CLI / Agent",
    note: "每月 1 日扣费；首次升级付费档送 $20 抵扣",
    url: "https://kiro.dev/pricing" },
  { id: "plan-0075", vendor: "AWS Kiro", plan: "Pro", cat: "tool", region: "intl", priceM: 20, priceY: null, cur: "USD", seat: false,
    quota: "1,000 credits/月",
    models: "Auto、GPT-5.6 Sol/Terra/Luna、Claude Opus 5.5、Claude Opus 5、Claude Sonnet 5.6（实验性，仅美国区）、Claude Sonnet 5.5、Claude Haiku 5.5、Grok 4.7、Kimi K3、DeepSeek 3.2、MiniMax M2.5、GLM-5、Qwen3 Coder Next。",
    tools: "Kiro IDE、CLI、Web、iOS 与 Android、Crew，以及 ACP IDE 和软件开发自动化。经 OpenClaw 等第三方 harness 把请求转到 Kiro 原生界面之外不被允许。Kiro Web 使用同一套 credits，不另收费。",
    note: "首次从 Free 升级到 Pro 时，当月剩余时间免费，并赠送 500 个有效期 12 个月的试用 credits。 2026-12-02 定价页：AWS GovCloud（US）价格约比商业区高 20%，且没有免费档。社交登录或 AWS Builder ID 的可购买账单地址包含 China；模型是否可用仍取决于各模型供应商的地区政策。加购包为 $5（125 credits）至 $100，未用完的加购 credits 自购买日起 12 个月有效。 Kiro 从 2026-12-24 起在美国区实验性开放 Claude Sonnet 5.6，可在 IDE、CLI、Crew 和 Web 中使用。",
    url: "https://kiro.dev/pricing" },
  { id: "plan-0076", fieldRefs: {"models":"plan-0075","tools":"plan-0075"}, vendor: "AWS Kiro", plan: "Pro+", cat: "tool", region: "intl", priceM: 40, priceY: null, cur: "USD", seat: false,
    quota: "2,000 credits/月",
    models: "Auto、GPT-5.6 Sol/Terra/Luna、Claude Opus 5.5、Claude Opus 5、Claude Sonnet 5.6（实验性，仅美国区）、Claude Sonnet 5.5、Claude Haiku 5.5、Grok 4.7、Kimi K3、DeepSeek 3.2、MiniMax M2.5、GLM-5、Qwen3 Coder Next。",
    tools: "同 Pro 档",
    note: "个人用户可通过 social login / AWS Builder ID 自行购买；官方计价原文为每用户每月，税另计，团队使用每位开发者须独立订阅。加购 $0.04/credit。首次升级 $20 账单抵扣属于一次性优惠，不能抵减正常续费价；官网现行页未列年付价。 2026-12-02 定价页：AWS GovCloud（US）价格约比商业区高 20%，且没有免费档。社交登录或 AWS Builder ID 的可购买账单地址包含 China；模型是否可用仍取决于各模型供应商的地区政策。加购包为 $5（125 credits）至 $100，未用完的加购 credits 自购买日起 12 个月有效。 Kiro 从 2026-12-24 起在美国区实验性开放 Claude Sonnet 5.6，可在 IDE、CLI、Crew 和 Web 中使用。",
    url: "https://kiro.dev/pricing" },
  { id: "plan-0077", fieldRefs: {"models":"plan-0075","tools":"plan-0075"}, vendor: "AWS Kiro", plan: "Pro Max", cat: "tool", region: "intl", priceM: 100, priceY: null, cur: "USD", seat: false,
    quota: "5,000 credits/月",
    models: "Auto、GPT-5.6 Sol/Terra/Luna、Claude Opus 5.5、Claude Opus 5、Claude Sonnet 5.6（实验性，仅美国区）、Claude Sonnet 5.5、Claude Haiku 5.5、Grok 4.7、Kimi K3、DeepSeek 3.2、MiniMax M2.5、GLM-5、Qwen3 Coder Next。",
    tools: "同 Pro 档",
    note: "个人用户可通过 social login / AWS Builder ID 自行购买；官方计价原文为每用户每月，税另计，团队使用每位开发者须独立订阅。加购 $0.04/credit。首次升级 $20 账单抵扣属于一次性优惠，不能抵减正常续费价；官网现行页未列年付价。 2026-12-02 定价页：AWS GovCloud（US）价格约比商业区高 20%，且没有免费档。社交登录或 AWS Builder ID 的可购买账单地址包含 China；模型是否可用仍取决于各模型供应商的地区政策。加购包为 $5（125 credits）至 $100，未用完的加购 credits 自购买日起 12 个月有效。 Kiro 从 2026-12-24 起在美国区实验性开放 Claude Sonnet 5.6，可在 IDE、CLI、Crew 和 Web 中使用。",
    url: "https://kiro.dev/pricing" },
  { id: "plan-0078", fieldRefs: {"models":"plan-0075","tools":"plan-0075"}, vendor: "AWS Kiro", plan: "Power", cat: "tool", region: "intl", priceM: 200, priceY: null, cur: "USD", seat: false,
    quota: "10,000 credits/月",
    models: "Auto、GPT-5.6 Sol/Terra/Luna、Claude Opus 5.5、Claude Opus 5、Claude Sonnet 5.6（实验性，仅美国区）、Claude Sonnet 5.5、Claude Haiku 5.5、Grok 4.7、Kimi K3、DeepSeek 3.2、MiniMax M2.5、GLM-5、Qwen3 Coder Next。",
    tools: "同 Pro 档",
    note: "个人用户可通过 social login / AWS Builder ID 自行购买；官方计价原文为每用户每月，税另计，团队使用每位开发者须独立订阅。加购 $0.04/credit。首次升级 $20 账单抵扣属于一次性优惠，不能抵减正常续费价；官网现行页未列年付价。 2026-12-02 定价页：AWS GovCloud（US）价格约比商业区高 20%，且没有免费档。社交登录或 AWS Builder ID 的可购买账单地址包含 China；模型是否可用仍取决于各模型供应商的地区政策。加购包为 $5（125 credits）至 $100，未用完的加购 credits 自购买日起 12 个月有效。 Kiro 从 2026-12-24 起在美国区实验性开放 Claude Sonnet 5.6，可在 IDE、CLI、Crew 和 Web 中使用。",
    url: "https://kiro.dev/pricing" },
  { id: "plan-0241", vendor: "AWS Kiro", plan: "Teams（Credit pooling）", cat: "team", region: "intl", priceM: 20, priceY: null, cur: "USD", seat: true,
    codingSurface: true, ownClient: true, includedModelQuota: true, modelAccess: "included", windowPeriod: "month", quotaSharing: "shared",
    quota: "至少 2 席；每席每月 500 credits 汇入团队共享池，加购 $0.04/credit。",
    models: "Auto、GPT-5.6 Sol/Terra/Luna、Claude Opus 5.5、Claude Opus 5、Claude Sonnet 5.6（实验性，仅美国区企业配置）、Claude Sonnet 5.5、Claude Haiku 5.5、Grok 4.7、Kimi K3、DeepSeek 3.2、MiniMax M2.5、GLM-5、Qwen3 Coder Next。",
    tools: "Kiro IDE、CLI、Web、移动应用与 Crew；管理员分配共享池席位。经 OpenClaw 等第三方 harness 把请求转到 Kiro 原生界面之外不被允许。",
    note: "每个共享池至少有两个席位。 2026-12-02 定价页：AWS GovCloud（US）价格约比商业区高 20%，且没有免费档。社交登录或 AWS Builder ID 的可购买账单地址包含 China；模型是否可用仍取决于各模型供应商的地区政策。加购包为 $5（125 credits）至 $100，未用完的加购 credits 自购买日起 12 个月有效。 AWS GovCloud（US）不支持共享池。Kiro Enterprise 使用美国东部（弗吉尼亚北部）配置时，可在 IDE、CLI、Crew 和 Web 中试用 Claude Sonnet 5.6。欧盟区配置不可用，推理仅在美国区进行。已启用模型访问管理的组织需由管理员将其加入允许列表。",
    url: "https://kiro.dev/pricing/" },
  { id: "plan-0079", vendor: "Factory (Droid)", plan: "Droid Pro", cat: "tool", region: "intl", priceM: 20, priceY: null, cur: "USD", seat: false,
    windowPeriod: "5h",
    quota: "滚动限额（5h/7天/30天 三窗口）；官方不给绝对 token 数，第三方口径约 10M tokens/月（另有 bonus）",
    models: "GPT-5、Claude Opus/Sonnet、Gemini 等全主流前沿与开源模型",
    tools: "Droid CLI/Desktop/SDK、云端+本地后台 agent",
    note: "2026-09 以 $5B 估值融资 $2 亿；域名 factory.ai 已 307 至 factory.com",
    url: "https://factory.com/pricing" },
  { id: "plan-0080", fieldRefs: {"models":"plan-0079","tools":"plan-0079"}, vendor: "Factory (Droid)", plan: "Droid Plus", cat: "tool", region: "intl", priceM: 100, priceY: null, cur: "USD", seat: false,
    quota: "约 5× Pro 滚动限额；含 Droid Computers（云端托管电脑）",
    models: "同 Pro 档",
    tools: "同 Pro + Droid Computers",
    note: "",
    url: "https://factory.com/pricing" },
  { id: "plan-0081", fieldRefs: {"models":"plan-0079","tools":"plan-0080"}, vendor: "Factory (Droid)", plan: "Droid Max", cat: "tool", region: "intl", priceM: 200, priceY: null, cur: "USD", seat: false,
    quota: "约 10× Pro 滚动限额；新功能抢先",
    models: "同 Pro 档",
    tools: "同 Plus 档",
    note: "",
    url: "https://factory.com/pricing" },
  { id: "plan-0082", vendor: "讯飞星辰 MaaS", plan: "Astron Coding Plan 高效版", cat: "cloud", region: "cn", priceM: 199, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "5h",
    quota: "请求额度上限：6,000/5h、45,000/周、90,000/月；实际请求按模型抵扣系数扣除（DeepSeek-V4-Flash 2×、V4-Pro 5×），夜间/周末/节假日再乘 0.8；同档叠加每份独立 Key",
    models: "Spark X2/X2-Agent/X2-Flash、Auto、GLM-5/5.1/5.2、DeepSeek-V4-Pro/V4-Flash/V3.2、Kimi-K2.5/K2.6/K2.7-Code、MiniMax-M2.5、Qwen3.5/3.6、Qwen3-Coder-Next-FP8、GLM-4.7-Flash（具体上架以控制台为准）",
    tools: "Anthropic 协议优先（Claude Code、Qwen Code 等），兼容 OpenAI 协议",
    note: "原无忧版/专业版已下线；只可升级不可降级、不退款；曾曝过载退款争议；季付 ¥538",
    url: "https://www.xfyun.cn/doc/spark/CodingPlan.html" },
  { id: "plan-0083", fieldRefs: {"models":"plan-0082","tools":"plan-0082"}, vendor: "讯飞星辰 MaaS", plan: "Astron Coding Plan 速通版", cat: "cloud", region: "cn", priceM: 999, priceY: null, cur: "CNY", seat: false,
    quota: "月请求额度上限 30,000；实际请求按模型系数扣除（DeepSeek-V4-Flash 2×、V4-Pro 5×），夜间/周末/节假日再乘 0.8；同档叠加每份独立 Key",
    models: "同高效版",
    tools: "同高效版",
    note: "限时首月 ¥699；季付 ¥2,997（首季 ¥2,697）",
    url: "https://www.xfyun.cn/doc/spark/CodingPlan.html" },
  { id: "plan-0084", vendor: "阶跃星辰 StepFun", plan: "Step Plan Flash Mini（老用户续费）", cat: "official", region: "cn", priceM: 49, priceY: 38, annualTotal: 456, cur: "CNY", seat: false,
    windowPeriod: "month", quotaSharing: "shared",
    quota: "月池 400M Credit（1M Credit = ¥1 官方锚点，月末清零）；加油包 ¥49=400M（30 天有效，仅订阅用户）",
    models: "Step 5 Preview、Step Router 等",
    tools: "Claude Code、OpenClaw 等",
    note: "停止新购。原订阅按原价自动续费。到期后 15 天内可重新购买原档，赠送、活动、兑换码及退款结束的订阅除外。 DeepSeek V4.1 Flash 与 Step 系列共用余额，每月最多用套餐月度 Credit 的 10%。所有 Credit 档调用该模型时，北京时间周一至周五 09:00–12:00、14:00–18:00 按 2 倍扣减，中国法定节假日和其余时段按 1 倍。",
    url: "https://platform.stepfun.com/docs/zh/step-plan/overview", renewalOnly: true, modelIncludes: ["Step 5","Step 3.7 Flash","Step 3.5 Flash","Step 3.5 Flash 2603","DeepSeek V4.1 Flash"] },
  { id: "plan-0085", fieldRefs: {"models":"plan-0084","tools":"plan-0084"}, vendor: "阶跃星辰 StepFun", plan: "Step Plan Flash Plus", cat: "official", region: "cn", priceM: 99, priceY: 78, annualTotal: 936, cur: "CNY", seat: false,
    windowPeriod: "month", quotaSharing: "shared",
    quota: "月池 1,600M Credit（1M Credit = ¥1，月末清零）",
    models: "同 Mini 档",
    tools: "同 Mini 档",
    note: "季付 ¥269、年付 ¥936。Step 5 与 Step 5 Preview 在北京时间周一至周五 09:00–12:00、14:00–18:00 按低谷的两倍扣减，部分历史订阅例外。 DeepSeek V4.1 Flash 与 Step 系列共用余额，每月最多用套餐月度 Credit 的 10%。所有 Credit 档调用该模型时，北京时间周一至周五 09:00–12:00、14:00–18:00 按 2 倍扣减，中国法定节假日和其余时段按 1 倍。",
    url: "https://platform.stepfun.com/docs/zh/step-plan/overview" },
  { id: "plan-0086", fieldRefs: {"models":"plan-0084","tools":"plan-0084"}, vendor: "阶跃星辰 StepFun", plan: "Step Plan Flash Pro", cat: "official", region: "cn", priceM: 199, priceY: 155, annualTotal: 1860, cur: "CNY", seat: false,
    windowPeriod: "month", quotaSharing: "shared",
    quota: "月池 8,000M Credit（1M Credit = ¥1，月末清零）",
    models: "同 Mini 档",
    tools: "同 Mini 档；Studio 额外送套餐 40% 创作额度",
    note: "季付 ¥539、年付 ¥1,860。Step 5 与 Step 5 Preview 在北京时间周一至周五 09:00–12:00、14:00–18:00 按低谷的两倍扣减，部分历史订阅例外。 DeepSeek V4.1 Flash 与 Step 系列共用余额，每月最多用套餐月度 Credit 的 10%。所有 Credit 档调用该模型时，北京时间周一至周五 09:00–12:00、14:00–18:00 按 2 倍扣减，中国法定节假日和其余时段按 1 倍。",
    url: "https://platform.stepfun.com/docs/zh/step-plan/overview" },
  { id: "plan-0087", fieldRefs: {"models":"plan-0084","tools":"plan-0086"}, vendor: "阶跃星辰 StepFun", plan: "Step Plan Flash Max（老用户续费）", cat: "official", region: "cn", priceM: 699, priceY: 555.5, annualTotal: 6666, cur: "CNY", seat: false,
    windowPeriod: "month", quotaSharing: "shared",
    quota: "月池 40,000M Credit（1M Credit = ¥1，月末清零）",
    models: "同 Mini 档",
    tools: "同 Pro 档；Plus 及以上优先速率与技术支持",
    note: "停止新购。原订阅按原价自动续费。到期后 15 天内可重新购买原档，赠送、活动、兑换码及退款结束的订阅除外。 DeepSeek V4.1 Flash 与 Step 系列共用余额，每月最多用套餐月度 Credit 的 10%。所有 Credit 档调用该模型时，北京时间周一至周五 09:00–12:00、14:00–18:00 按 2 倍扣减，中国法定节假日和其余时段按 1 倍。",
    url: "https://platform.stepfun.com/docs/zh/step-plan/overview", renewalOnly: true },
  { id: "plan-0258", vendor: "阶跃星辰 StepFun", plan: "Step Plan Max", cat: "official", region: "cn", priceM: 399, priceY: 355.5, annualTotal: 4266, cur: "CNY", seat: false,
    windowPeriod: "month", quotaSharing: "shared",
    quota: "每月 20,000M Credit，月末清零。",
    models: "Step 5 Preview、Step Router 等",
    tools: "Claude Code、OpenClaw 等",
    note: "季付 ¥1,129，年付 ¥4,266。Step 5 与 Step 5 Preview 在北京时间周一至周五 09:00–12:00、14:00–18:00 按低谷的两倍扣减，部分历史订阅例外。 DeepSeek V4.1 Flash 与 Step 系列共用余额，每月最多用套餐月度 Credit 的 10%。所有 Credit 档调用该模型时，北京时间周一至周五 09:00–12:00、14:00–18:00 按 2 倍扣减，中国法定节假日和其余时段按 1 倍。",
    url: "https://platform.stepfun.com/docs/zh/step-plan/pricing", modelIncludes: ["Step 5","Step 3.7 Flash","Step 3.5 Flash","Step 3.5 Flash 2603","DeepSeek V4.1 Flash"] },
  { id: "plan-0088", vendor: "Canopy Wave", plan: "Coding Plan Pro Bundle", cat: "tool", region: "intl", priceM: 30, priceY: null, cur: "USD", seat: false,
    windowPeriod: "month",
    codingSurface: true,
    quota: "500 请求/天、10,000 请求/月（历史口径；2026-10-04 官网改为按模型展示相对用量，未再列固定次数）",
    models: "Kimi-K2.6、MiMo-V2.5、GLM-5.2、MiniMax M3",
    tools: "OpenAI 兼容端点；适配 Kilo Code、OpenCode、Cline、Roo Code、Dify、Cherry Studio",
    note: "第三方聚合商，营销称较 Claude 按量省 91%；用户反馈稀少，谨慎选择",
    url: "https://canopywave.com/codingplan" },
  { id: "plan-0089", fieldRefs: {"models":"plan-0040","tools":"plan-0040"}, vendor: "OpenCode (Anomaly/SST)", plan: "OpenCode Go Plus", cat: "tool", region: "intl", priceM: 40, priceY: 36, cur: "USD", seat: false,
    windowPeriod: "5h",
    quota: "付费模型共享月度额度。5 小时为月额度的 20%，每周为 50%。整月只用一种模型时的美元上限示例：GLM-5.3 $400、GLM-5.3 Flash $180、DeepSeek V4.1 Flash $200、Kimi K3 $60。各模型不可相加。",
    models: "同 Go",
    tools: "同 Go",
    note: "购买者或管理员可从工作区余额支付订阅或续费。续费余额不足时，周期结束后第 1、3、7 天重试，补足后也会重试。额外用量另计。2026-12-10 文档另列 3 个月 114 美元（折合每月 38 美元）、6 个月 222 美元（折合每月 37 美元）、12 个月 432 美元（折合每月 36 美元）。额度仍按月重置。在印度，6 个月或 12 个月的 Go Plus 含税超过 UPI AutoPay 15000 印度卢比上限时，需一次付清且不会自动续费。在巴西，Pix 按所选周期续费。2026-12-04 模型接口：本档 Gemini 4 Argon、GLM-5.4 与 MiniMax M4 的月度美元上限均为 60。Argon 标价仍为每百万 tokens 输入 $4、输出 $20、缓存 $0.20；GLM-5.4 为输入 $1.40、缓存 $0.26、输出 $4.40；MiniMax M4 为输入 $0.80、缓存 $0.05、输出 $3.10。GLM-5.3、GLM-5.3 Flash、DeepSeek V4.1 Flash、Kimi K3 的示例上限未改。逐型号数据保留与隐私规则见官方表。 2026-12-20 目录另列 Gemini Decision 1 / 2、GPT-6 Luna Decision、Jev 1.14 / 1.16 决策接口和 embedding 模型。订阅目录列有 Kimi K3.2 Flash、Kimi K3.1 Pro Fast 和 GLM-5.3 Fast，具体消耗随模型而异。 SubQ Savant 1.4 与 1.5 均有地区限制，不用于训练，数据保留 30 天。2026-12-29 模型接口：两款在本档每月用量上限均为 $240。接口显示名已是 SubQ Savant 1.4，标价每百万 tokens 输入 $0.10、缓存读取 $0.01、输出 $0.50。Jev 1.16 本档每月用量上限仍为 $40。Jev 1.16 五折活动已结束。TypeSafe 自 2027-01-01 00:00 UTC 起恢复标准费率。Go 文档列 Jev 1.16 和 1.14 每百万输入 $0.042，输出免费。1.16 接口仍列 $0.021 底价及 1 月 1 日起的两倍系数，未标时区。两款决策模型都有地区限制，单独使用任一款时本档月上限为 $40，共用套餐额度。DeepSeek V4.1 Flash 1214 和 V4 Pro 的零保留协议按月续签，本期至 2027-01-31。",
    url: "https://opencode.ai/docs/console/go/", quotaSharing: "shared", annualTotal: 432 },
  { id: "plan-0240", fieldRefs: {"models":"plan-0040","tools":"plan-0040"}, vendor: "OpenCode (Anomaly/SST)", plan: "OpenCode Go Teams", cat: "team", region: "intl", priceM: 20, priceY: null, cur: "USD", seat: true,
    windowPeriod: "5h", quotaSharing: "separate", codingSurface: true, ownClient: true, includedModelQuota: true, modelAccess: "included",
    quota: "从 1 名成员起售，每名成员的付费模型共享该成员的月度额度。5 小时为月额度的 20%，每周为 50%。整月只用一种模型时的美元上限示例：GLM-5.3 $205、GLM-5.3 Flash $65、DeepSeek V4.1 Flash $105、Kimi K3 $20。各模型不可相加。",
    models: "同 Go",
    tools: "同 Go",
    note: "Go Teams 仅按月计费，从 1 名成员起，每人每月 $20。中途加入按剩余周期天数折算 $20（最低 $1），并获得对应比例的月度额度，其后按 $20 续费并获得完整月度额度；不含服务账号。购买者可在工作区管理额外用量。2026-12-04 模型接口：本档 Gemini 4 Argon、GLM-5.4 与 MiniMax M4 的月度美元上限均为 20。Argon 标价仍为每百万 tokens 输入 $4、输出 $20、缓存 $0.20；GLM-5.4 为输入 $1.40、缓存 $0.26、输出 $4.40；MiniMax M4 为输入 $0.80、缓存 $0.05、输出 $3.10。 2026-12-20 目录另列 Gemini Decision 1 / 2、GPT-6 Luna Decision、Jev 1.14 / 1.16 决策接口和 embedding 模型。订阅目录列有 Kimi K3.2 Flash、Kimi K3.1 Pro Fast 和 GLM-5.3 Fast，具体消耗随模型而异。 SubQ Savant 1.4 与 1.5 均有地区限制，不用于训练，数据保留 30 天。2026-12-29 模型接口：两款在本档每月用量上限均为 $65。接口显示名已是 SubQ Savant 1.4，标价每百万 tokens 输入 $0.10、缓存读取 $0.01、输出 $0.50。Jev 1.16 本档每月用量上限仍为 $15。Jev 1.16 五折活动已结束。TypeSafe 自 2027-01-01 00:00 UTC 起恢复标准费率。Go 文档列 Jev 1.16 和 1.14 每百万输入 $0.042，输出免费。1.16 接口仍列 $0.021 底价及 1 月 1 日起的两倍系数，未标时区。两款决策模型都有地区限制，单独使用任一款时本档月上限为 $15，共用套餐额度。DeepSeek V4.1 Flash 1214 和 V4 Pro 的零保留协议按月续签，本期至 2027-01-31。",
    url: "https://opencode.ai/docs/console/go/" },

  /* ---------- 第三方工具订阅 · 国际 ---------- */
  { id: "plan-0090", vendor: "GitHub Copilot", plan: "Free", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    windowPeriod: "month",
    quota: "2,000 次补全 + 50 次 chat（含 Edits）/月 + 少量 AI credits",
    models: "仅通过自动模型选择访问，具体模型以 Copilot 入口为准。",
    tools: "IDE 插件、Copilot CLI/App（受限）",
    note: "2026 年起 GitHub 以 AI Credits（1 credit=$0.01）取代 premium requests",
    url: "https://github.com/features/copilot/plans" },
  { id: "plan-0091", vendor: "GitHub Copilot", plan: "Pro", cat: "tool", region: "intl", priceM: 10, priceY: null, cur: "USD", seat: false,
    windowPeriod: "month",
    quota: "1,500 AI credits/月（基础 1,000 + 弹性 500）。",
    models: "Claude Haiku 5.5、Claude Sonnet 5、Claude Sonnet 5.5、Claude Sonnet 5.6、Gemini 4 Hydrogen、Gemini Helium（用量计费）、GPT-5.3-Codex、GPT-5.6 Luna、GPT-6 Luna、GPT-6.1 Terra、Grok 4.5、Grok 4.7、Kimi K3.1 Pro、MAI Code 2、MAI Code 2 Flash。",
    tools: "IDE 插件、Copilot CLI、Copilot App；HydraFusion / Max（VS Code、CLI、App 预览）",
    note: "月付 $10 基础 + $5 弹性 credits。HydraFusion / Max 为研究预览，须启用预览和组织模型策略。限本档模型，按模型扣 credits，无编排费。2026-12-15 至 12-31 23:59（太平洋时间），仅 Adaptive 自动审查享 AI credits 七折。公告未列档位。未设置时，2027-01-14 起审查默认由 Balanced 改为 Adaptive。Kimi K3.1 Pro 自 2026-12-15、Gemini Helium（GA）自 12-18 向用量计费订阅分批开放；仍用高级请求的年付均无资格。Kimi K3、MAI-Code-1.1-Flash 于 2026-12-18 全入口退役，分别替代为 Kimi K3.1 Pro、MAI Code 2 Flash。个人年付保留 Claude Haiku 4.5 和 Claude Sonnet 4.6。Sonnet 5.6 分批开放，本档不含 Opus 5.6。",
    url: "https://docs.github.com/en/copilot/get-started/plans" },
  { id: "plan-0092", fieldRefs: {"tools":"plan-0091"}, vendor: "GitHub Copilot", plan: "Pro+", cat: "tool", region: "intl", priceM: 39, priceY: null, cur: "USD", seat: false,
    modelBaseRef: null,
    modelIncludes: ["Claude Haiku 5.5","Claude Opus 5.5","Claude Opus 5.6","Claude Fable 5.1","Claude Fable 5.2","Claude Sonnet 5","Claude Sonnet 5.5","Claude Sonnet 5.6","Gemini 4 Carbon","Gemini 4 Hydrogen","Gemini Helium","Gemini 4 Neon","GPT-5.3-Codex","GPT-5.6 Luna","GPT-5.6 Sol","GPT-6 Astra","GPT-6 Luna","GPT-6 Sol","GPT-6.1 Sol","GPT-6.1 Terra","GPT-6.2 Astra","GPT-6.2 Sol","GPT-6.3 Astra","Grok 4.5","Grok 4.7","Kimi K3.1 Pro","MAI Code 2","MAI Code 2 Flash"],
    windowPeriod: "month",
    quota: "7,000 AI credits/月（基础 3,900 + 弹性 3,100）。",
    models: "Gemini Helium 限用量计费订阅。",
    tools: "同 Pro",
    note: "用量为 Pro 的 4 倍以上，含审计日志。HydraFusion / Max 为研究预览，须启用预览和组织模型策略。限本档模型，按模型扣 credits，无编排费。Claude Opus 4.8 (fast) 于 2026-11-30 退役。GPT-6.3 Astra 自 2026-12-11 分批开放，按提供方刊例计费。Free、Pro 无资格。2026-12-15 至 12-31 23:59（太平洋时间），仅 Adaptive 自动审查享 AI credits 七折。公告未列档位。未设置时，2027-01-14 起审查默认由 Balanced 改为 Adaptive。Kimi K3.1 Pro 自 2026-12-15、Gemini Helium（GA）自 12-18 向用量计费订阅分批开放；仍用高级请求的年付均无资格。Kimi K3、MAI-Code-1.1-Flash 于 2026-12-18 全入口退役，分别替代为 Kimi K3.1 Pro、MAI Code 2 Flash。个人年付保留 Claude Haiku 4.5 和 Claude Sonnet 4.6。已有个人年付资格可继续使用 Claude Opus 4.8。GPT-5.4 nano 仅限 Pro+ 的 Codex VS Code 扩展，Copilot Chat 无资格。Opus 5.6 与 Sonnet 5.6 分批开放。使用 Opus 5.6 时，Anthropic 默认保留提示和输出用于安全分类。",
    url: "https://docs.github.com/en/copilot/get-started/plans" },
  { id: "plan-0093", fieldRefs: {"tools":"plan-0091"}, vendor: "GitHub Copilot", plan: "Max", cat: "tool", region: "intl", priceM: 100, priceY: null, cur: "USD", seat: false,
    modelBaseRef: null, modelIncludes: ["Claude Haiku 5.5","Claude Opus 5.5","Claude Opus 5.6","Claude Fable 5.1","Claude Fable 5.2","Claude Sonnet 5","Claude Sonnet 5.5","Claude Sonnet 5.6","Gemini 4 Carbon","Gemini 4 Hydrogen","Gemini Helium","Gemini 4 Neon","GPT-5.3-Codex","GPT-5.6 Luna","GPT-5.6 Sol","GPT-6 Astra","GPT-6 Luna","GPT-6 Sol","GPT-6.1 Sol","GPT-6.1 Terra","GPT-6.2 Astra","GPT-6.2 Sol","GPT-6.3 Astra","Grok 4.5","Grok 4.7","Kimi K3.1 Pro","MAI Code 2","MAI Code 2 Flash"],
    windowPeriod: "month",
    quota: "20,000 AI credits/月（基础 10,000 + 弹性 10,000）。",
    models: "Gemini Helium 限用量计费订阅。",
    tools: "同 Pro",
    note: "2026 新增个人最高档；HydraFusion / Max 为研究预览，须启用预览和组织模型策略。限本档模型，按模型扣 credits，无编排费。Claude Opus 4.8 (fast) 于 2026-11-30 退役。GPT-6.3 Astra 自 2026-12-11 分批开放，按提供方刊例计费。Free、Pro 无资格。2026-12-15 至 12-31 23:59（太平洋时间），仅 Adaptive 自动审查享 AI credits 七折。公告未列档位。未设置时，2027-01-14 起审查默认由 Balanced 改为 Adaptive。Kimi K3.1 Pro 自 2026-12-15、Gemini Helium（GA）自 12-18 向用量计费订阅分批开放；仍用高级请求的年付均无资格。Kimi K3、MAI-Code-1.1-Flash 于 2026-12-18 全入口退役，分别替代为 Kimi K3.1 Pro、MAI Code 2 Flash。Claude Opus 4.8 基础版于 2026-11-16 退役。GPT-5.4 nano 在 Max 的勾选与脚注冲突，入口待核。Opus 5.6 与 Sonnet 5.6 分批开放。使用 Opus 5.6 时，Anthropic 默认保留提示和输出用于安全分类。",
    url: "https://github.com/features/copilot/plans" },
  { id: "plan-0094", vendor: "GitHub Copilot", plan: "Business", cat: "team", region: "intl", priceM: 19, priceY: null, cur: "USD", seat: true,
    windowPeriod: "month",
    quota: "1,900 AI credits/席/月，汇入共享额度池。",
    models: "Claude Haiku 5.5、Claude Opus 5.5、Claude Opus 5.6、Claude Fable 5.1、Claude Fable 5.2、Claude Sonnet 5、Claude Sonnet 5.5、Claude Sonnet 5.6、Gemini 4 Carbon、Gemini 4 Hydrogen、Gemini Helium、Gemini 4 Neon、GPT-5.3-Codex、GPT-5.6 Luna、GPT-5.6 Sol、GPT-6 Astra、GPT-6 Luna、GPT-6 Sol、GPT-6.1 Sol、GPT-6.1 Terra、GPT-6.2 Astra、GPT-6.2 Sol、GPT-6.3 Astra、Grok 4.5、Grok 4.7、Kimi K3.1 Pro、MAI Code 2、MAI Code 2 Flash。",
    tools: "IDE 插件、组织管理；HydraFusion / Max（VS Code、CLI、App 预览）",
    note: "2026-12-30 起，未设置的组织或企业默认把付费成员的审查计入仓库所属组织。预选 Member 可按成员计费。Claude Opus 4.8 (fast) 于 2026-11-30 退役。GPT-6.3 Astra 自 2026-12-11 分批开放，按提供方刊例计费。Free、Pro 无资格。2026-12-15 至 12-31 23:59（太平洋时间），仅 Adaptive 自动审查享 AI credits 七折。公告未列档位。未设置时，2027-01-14 起审查默认由 Balanced 改为 Adaptive。Kimi K3.1 Pro 自 2026-12-15、Gemini Helium（GA）自 12-18 向用量计费席位分批开放，遵循组织管理员的模型策略；仍用高级请求的年付无资格。Kimi K3、MAI-Code-1.1-Flash 于 2026-12-18 全入口退役，分别替代为 Kimi K3.1 Pro、MAI Code 2 Flash。Claude Opus 4.8 基础版于 2026-11-16 退役。 2026-12-21 GPT-Ada 仅少量受邀组织私测，管理员模型策略控制；常规订阅与计费待遇待核。两款 5.6 分批开放。获批零数据保留的企业按组织策略启用 Opus 5.6，其他组织默认关闭，启用前请核对提示和输出的保留条款。",
    url: "https://docs.github.com/en/copilot/get-started/plans" },
  { id: "plan-0095", vendor: "GitHub Copilot", plan: "Enterprise", cat: "team", region: "intl", priceM: 39, priceY: null, cur: "USD", seat: true,
    windowPeriod: "month",
    quota: "3,900 AI credits/席/月，汇入共享额度池。",
    models: "Claude Haiku 5.5、Claude Opus 5.5、Claude Opus 5.6、Claude Fable 5.1、Claude Fable 5.2、Claude Sonnet 5、Claude Sonnet 5.5、Claude Sonnet 5.6、Gemini 4 Carbon、Gemini 4 Hydrogen、Gemini Helium、Gemini 4 Neon、GPT-5.3-Codex、GPT-5.6 Luna、GPT-5.6 Sol、GPT-6 Astra、GPT-6 Luna、GPT-6 Sol、GPT-6.1 Sol、GPT-6.1 Terra、GPT-6.2 Astra、GPT-6.2 Sol、GPT-6.3 Astra、Grok 4.5、Grok 4.7、Kimi K3.1 Pro、MAI Code 2、MAI Code 2 Flash。",
    tools: "codebase 索引、GitHub.com 集成、IP 赔偿、SSO；HydraFusion / Max（VS Code、CLI、App 预览）",
    note: "2026-12-30 起，未设置的组织或企业默认把付费成员的审查计入仓库所属组织。预选 Member 可按成员计费。Claude Opus 4.8 (fast) 于 2026-11-30 退役。GPT-6.3 Astra 自 2026-12-11 分批开放，按提供方刊例计费。Free、Pro 无资格。2026-12-15 至 12-31 23:59（太平洋时间），仅 Adaptive 自动审查享 AI credits 七折。公告未列档位。未设置时，2027-01-14 起审查默认由 Balanced 改为 Adaptive。Kimi K3.1 Pro 自 2026-12-15、Gemini Helium（GA）自 12-18 向用量计费席位分批开放，遵循组织管理员的模型策略；仍用高级请求的年付无资格。Kimi K3、MAI-Code-1.1-Flash 于 2026-12-18 全入口退役，分别替代为 Kimi K3.1 Pro、MAI Code 2 Flash。Claude Opus 4.8 基础版于 2026-11-16 退役。 2026-12-21 GPT-Ada 仅少量受邀组织私测，管理员模型策略控制；常规订阅与计费待遇待核。两款 5.6 分批开放。获批零数据保留的企业按组织策略启用 Opus 5.6，其他组织默认关闭，启用前请核对提示和输出的保留条款。",
    url: "https://docs.github.com/en/copilot/get-started/plans" },
  { id: "plan-0233", fieldRefs: {"models":"plan-0095","tools":"plan-0095"}, vendor: "GitHub Copilot", plan: "Copilot access（Cloud 许可席位）", cat: "team", region: "intl", priceM: 0, priceY: null, cur: "USD", seat: true,
    codingSurface: true, includedModelQuota: false, modelAccess: "metered",
    quota: "不含 AI credits，使用量单独计费。",
    models: "同 Enterprise 档",
    tools: "同 Enterprise 档",
    note: "继承 Enterprise 功能和模型资格。席位费和用量分别计费。Kimi K3.1 Pro、Gemini Helium 继承 Enterprise 模型资格及管理员策略，按用量计费。Kimi K3、MAI-Code-1.1-Flash 于 2026-12-18 全入口退役，分别替代为 Kimi K3.1 Pro、MAI Code 2 Flash。Claude Opus 4.8 基础版于 2026-11-16 退役。",
    url: "https://docs.github.com/en/copilot/get-started/plans" },
  { id: "plan-0234", fieldRefs: {"models":"plan-0095","tools":"plan-0095"}, vendor: "GitHub Copilot", plan: "Copilot access Standalone", cat: "team", region: "intl", priceM: 10, priceY: null, cur: "USD", seat: true,
    codingSurface: true, includedModelQuota: false, modelAccess: "metered",
    quota: "不含 AI credits，使用量单独计费。",
    models: "同 Enterprise 档",
    tools: "同 Enterprise 档",
    note: "继承 Enterprise 功能和模型资格。席位费和用量分别计费。Kimi K3.1 Pro、Gemini Helium 继承 Enterprise 模型资格及管理员策略，按用量计费。Kimi K3、MAI-Code-1.1-Flash 于 2026-12-18 全入口退役，分别替代为 Kimi K3.1 Pro、MAI Code 2 Flash。Claude Opus 4.8 基础版于 2026-11-16 退役。",
    url: "https://docs.github.com/en/copilot/get-started/plans" },

  { id: "plan-0096", vendor: "Cursor", plan: "Hobby", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    quota: "有限 Agent 请求；可用 Composer",
    models: "Composer 2.5",
    tools: "Cursor IDE",
    note: "已并入 X Subscription Free（Cursor 编程 Agent 入门额度），见该条",
    url: "https://cursor.com/pricing", sameAs: "plan-0213" },
  { id: "plan-0097", vendor: "Cursor", plan: "Start（印度专属，老用户续费）", cat: "tool", region: "intl", priceM: 649, priceY: null, cur: "INR", seat: false,
    windowPeriod: "month", purchaseCountries: ["IN"],
    quota: "仅 Cursor Models 池（月度重置）；无 Other Models 池、Bugbot、Auto 与按需加购",
    models: "Grok 4.5–4.7（固定中等推理、标准速度）、Composer 2.5（标准速度）",
    tools: "Cursor IDE、Cloud Agents、Cursor for iOS",
    note: "仅印度原订阅者可续用，₹649/月含税，以 INR 结算。新用户从 X Subscription 选择。",
    url: "https://cursor.com/docs/account/pricing/legacy-cursor-plans", renewalOnly: true },
  { id: "plan-0098", vendor: "Cursor", plan: "Pro（老用户续费）", cat: "tool", region: "intl", priceM: 20, priceY: 16, cur: "USD", seat: false,
    quotaSharing: "separate",
    quota: "双池：Cursor Models 池（Grok 4.5–4.7、Composer 2.5 大额）+ Other Models 池（第三方按牌价折算）；Tab 无限；超额按 API 牌价按需付费",
    models: "Grok 4.5–4.7、Composer 2.5；Claude Sonnet 5.5 / Opus 5.5 / Fable 5.1、GPT-5.6 / GPT-6、Gemini 3.8 Flash、GLM 5.2、Kimi K3 等按 M token 计价",
    tools: "Cursor IDE、Bugbot、Cloud Agents",
    note: "2026-10-12 起不再接受新注册；现有用户可保留双池额度与原价，并可在旧档之间升降级。新用户改购 X Subscription（第三方模型改为按量另付）",
    url: "https://cursor.com/docs/models-and-pricing", renewalOnly: true },
  { id: "plan-0099", fieldRefs: {"models":"plan-0098","tools":"plan-0098"}, vendor: "Cursor", plan: "Pro Plus（老用户续费）", cat: "tool", region: "intl", priceM: 60, priceY: 48, cur: "USD", seat: false,
    quotaSharing: "separate",
    quota: "3× Pro 的 Agent 限额；双池同 Pro",
    models: "同 Pro（含旗舰）",
    tools: "同 Pro",
    note: "2026-10-12 起不再接受新注册；现有用户可保留双池额度与原价，并可在旧档之间升降级。新用户改购 X Subscription（第三方模型改为按量另付）",
    url: "https://cursor.com/pricing", renewalOnly: true },
  { id: "plan-0100", fieldRefs: {"models":"plan-0098","tools":"plan-0098"}, vendor: "Cursor", plan: "Ultra（老用户续费）", cat: "tool", region: "intl", priceM: 200, priceY: 160, cur: "USD", seat: false,
    quotaSharing: "separate",
    quota: "双池：20× Pro 的 Agent 限额；最高 Grok Bot 用量",
    models: "同 Pro（含旗舰）",
    tools: "同 Pro",
    note: "2026-10-12 起不再接受新注册；现有用户可保留双池额度与原价，并可在旧档之间升降级。新用户改购 X Subscription（第三方模型改为按量另付）",
    url: "https://cursor.com/pricing", renewalOnly: true },
  { id: "plan-0101", fieldRefs: {"models":"plan-0098"}, vendor: "Cursor", plan: "Teams（Standard 席位，老用户续费）", cat: "team", region: "intl", priceM: 40, priceY: 32, cur: "USD", seat: true,
    quotaSharing: "separate", quota: "席位内标准用量（双池）；超额按需计费",
    models: "同个人档全模型 + Cursor Router 自动路由",
    tools: "SAML/OIDC SSO、团队管理",
    note: "2026-10-12 起不再接受新团队注册；现有团队仍可加席或调整席位档。第三方模型加收 $0.25/M token（含 BYOK）。新团队改用 X Subscription 团队档",
    url: "https://cursor.com/docs/account/teams/pricing.md", renewalOnly: true },
  { id: "plan-0102", fieldRefs: {"models":"plan-0101","tools":"plan-0101"}, vendor: "Cursor", plan: "Teams（Premium 席位，老用户续费）", cat: "team", region: "intl", priceM: 120, priceY: 96, cur: "USD", seat: true,
    quota: "5× Standard 席位用量",
    models: "同 Standard",
    tools: "同 Standard",
    note: "2026-10-12 起不再接受新团队注册；现有团队仍可加席或调整席位档。第三方模型加收 $0.25/M token（含 BYOK）。新团队改用 X Subscription 团队档",
    url: "https://cursor.com/docs/models-and-pricing.md", renewalOnly: true },
  { id: "plan-0103", fieldRefs: {"tools":"plan-0102"}, vendor: "Cursor", plan: "Enterprise", cat: "team", region: "intl", priceM: null, priceY: null, cur: "USD", seat: true,
    quota: "pooled usage 定制",
    models: "全模型",
    tools: "同 Teams",
    note: "联系销售；2026-10-12 起 Enterprise 可在一处管理 Grok 与 Cursor 并共用用量池，无 Grok 账户的现有客户可经客户团队切换",
    url: "https://cursor.com/pricing" },

  { id: "plan-0104", vendor: "Cognition Devin Desktop（原 Windsurf）", plan: "Free", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    quota: "每日/每周 token 配额（未公布数值）；inline edits 与 Tab 补全不限",
    models: "受限模型集（含 SWE-1.6/1.7 低成本系列）",
    tools: "Devin Desktop IDE（原 Windsurf）；同一订阅含 Devin 云 agent",
    note: "Windsurf 已更名 Devin Desktop；2026-03 起配额制取代 credits",
    url: "https://devin.ai/pricing" },
  { id: "plan-0105", vendor: "Cognition Devin Desktop（原 Windsurf）", plan: "Pro", cat: "tool", region: "intl", priceM: 20, priceY: null, cur: "USD", seat: false,
    quota: "每日 + 每周配额；超额可购 extra usage（按 API 牌价）",
    models: "全模型（含 Claude Opus 等）",
    tools: "Devin Desktop、Devin 云 agent / CLI（同一订阅）",
    note: "旧 Windsurf Pro $15/月用户永久保价；Desktop 与云 agent 共用这一订阅。美国 App Store 列出 Pro 内购 $25.99，未注明周期。iPhone 与 iPad 应用的套餐资格和官网订阅能否互通待核实。",
    url: "https://docs.devin.ai/desktop/accounts/quota.md" },
  { id: "plan-0106", vendor: "Cognition Devin Desktop（原 Windsurf）", plan: "Max", cat: "tool", region: "intl", priceM: 200, priceY: null, cur: "USD", seat: false,
    quota: "显著更高的每周配额（无每日上限）",
    models: "全模型",
    tools: "Devin Desktop、Devin 云 agent / CLI（同一订阅）",
    note: "个人档；Desktop 与云 agent 共用这一订阅。美国 App Store 列出 Max 内购 $259.99，未注明周期。iPhone 与 iPad 应用的套餐资格和官网订阅能否互通待核实。",
    url: "https://docs.devin.ai/admin/billing/self-serve.md" },
  { id: "plan-0107", vendor: "Cognition Devin Desktop（原 Windsurf）", plan: "Teams（full seat）", cat: "team", region: "intl", priceM: 40, priceY: null, cur: "USD", seat: true,
    quota: "full seat：Pro 等值配额 + Desktop 访问",
    models: "全模型",
    tools: "Devin Desktop 团队版",
    note: "旧版单席价格待核实。当前自助 Teams 每个团队每月 $80 共享预付额度，不等于每席 $40。",
    url: "https://docs.devin.ai/admin/billing/self-serve.md" },
  { id: "plan-0108", sameAs: "plan-0104", vendor: "Cognition Devin（云 agent）", plan: "Free", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    quota: "有限 Devin 用量（每日/每周配额）；含 Devin Review 与 DeepWiki；公共 PR 审查免费",
    models: "受限模型集",
    tools: "Devin 云 agent 平台",
    note: "旧 Core 档用户已迁至 Free",
    url: "https://devin.ai/pricing" },
  { id: "plan-0109", sameAs: "plan-0105", vendor: "Cognition Devin（云 agent）", plan: "Pro", cat: "tool", region: "intl", priceM: 20, priceY: null, cur: "USD", seat: false,
    quota: "每日 + 每周配额，覆盖 Devin 会话 / CLI / Desktop；超额按需 credits（API 牌价）",
    models: "全模型",
    tools: "Devin、Slack/Linear/MCP 集成",
    note: "单用户。美国 App Store 列出 Pro 内购 $25.99，未注明周期。iPhone 与 iPad 应用的套餐资格和官网订阅能否互通待核实。",
    url: "https://docs.devin.ai/admin/billing/self-serve.md" },
  { id: "plan-0110", sameAs: "plan-0106", vendor: "Cognition Devin（云 agent）", plan: "Max", cat: "tool", region: "intl", priceM: 200, priceY: null, cur: "USD", seat: false,
    quota: "更大每周配额（无每日上限）",
    models: "全模型",
    tools: "Devin",
    note: "面向持续超 Pro 配额用户。美国 App Store 列出 Max 内购 $259.99，未注明周期。iPhone 与 iPad 应用的套餐资格和官网订阅能否互通待核实。",
    url: "https://docs.devin.ai/admin/billing/self-serve.md" },
  { id: "plan-0111", vendor: "Cognition Devin（云 agent）", plan: "Enterprise", cat: "team", region: "intl", priceM: null, priceY: null, cur: "USD", seat: true,
    quota: "ACU（Agent Compute Unit）合同制：本地 agent 按 token 折算，云端 agent 混合计",
    models: "全模型 + 自定义",
    tools: "Devin 企业版",
    note: "定制报价；ACU 单价未公开",
    url: "https://docs.devin.ai/admin/billing/enterprise.md" },
  { id: "plan-0273", vendor: "Cognition Devin（云 agent）", plan: "Teams（团队共享）", cat: "team", region: "intl", priceM: 80, priceY: null, cur: "USD", seat: false,
    quotaSharing: "shared",
    quota: "每个团队每月预付 $80，计入全队共享的按量额度。管理员可追加购买。",
    models: "按 Devin 可用模型计费，未承诺固定版本。",
    tools: "Devin 云端、Devin CLI、Devin Desktop",
    note: "按团队整体收费，仅提供月付。管理员可以设置成员用量上限。",
    url: "https://docs.devin.ai/admin/billing/self-serve.md" },

  { id: "plan-0112", vendor: "Zed", plan: "Free", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    modelAccess: "byok", includedModelQuota: false,
    quota: "2,000 次 edit predictions/月；无托管 AI 额度（BYOK/外部 agent）",
    models: "BYOK：Anthropic/OpenAI/Google 等；或接 Claude Agent/Codex CLI",
    tools: "Zed 编辑器",
    note: "免费个人档",
    url: "https://zed.dev/pricing" },
  { id: "plan-0113", vendor: "Zed", plan: "Pro", cat: "tool", region: "intl", priceM: 10, priceY: null, cur: "USD", seat: false,
    quota: "每月含 $5 托管模型用量；超出按量计费，编辑预测不限次数。",
    models: "Zed 托管模型",
    tools: "Zed 编辑器",
    note: "仅月付",
    url: "https://zed.dev/pricing" },
  { id: "plan-0114", vendor: "Zed", plan: "Business", cat: "team", region: "intl", priceM: 30, priceY: null, cur: "USD", seat: true,
    modelAccess: "metered", includedModelQuota: false,
    quota: "edit predictions 无限；不捆绑固定 LLM 额度（托管 AI 按标准价或 BYOK）",
    models: "BYOK 或 Zed 托管模型",
    tools: "组织级模型策略、RBAC",
    note: "25+ 席位可签合同",
    url: "https://zed.dev/pricing" },

  { id: "plan-0115", vendor: "Augment Code", plan: "Business", cat: "team", region: "intl", priceM: 100, priceY: null, cur: "USD", seat: false,
    quota: "每月含 $100 用量，覆盖模型、计算与服务费。最多 50 席，无逐席费用。",
    models: "Claude Fable 5.1 / Opus 5 / Sonnet 5、GPT-6 Astra、GPT-5.6、Gemini 3.1 Pro、GLM 5.2/5.3、Grok 4.5/4.6、Kimi K3 等",
    tools: "Augment 扩展/Agent、Code Review",
    note: "≤50 席位不另收席位费；典型拆分：$70 token + $28 服务费 + $2 计算",
    url: "https://docs.augmentcode.com/models/token-based-pricing.md" },
  { id: "plan-0116", fieldRefs: {"models":"plan-0115","tools":"plan-0115"}, vendor: "Augment Code", plan: "Enterprise", cat: "team", region: "intl", priceM: null, priceY: null, cur: "USD", seat: true,
    quota: "定制；组织/用户级月度预算、预算强制执行",
    models: "同上 + 模型/供应商限制",
    tools: "同上 + 企业管控",
    note: "联系销售",
    url: "https://docs.augmentcode.com/models/token-based-pricing.md" },

  { id: "plan-0117", vendor: "Cline", plan: "开源版（自备模型）", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    modelAccess: "byok", includedModelQuota: false,
    quota: "客户端开源免费。用自备 API 密钥或本地模型；外部 API 的额度和费用由提供商决定。",
    models: "取决于自备模型供应商或本地模型配置。",
    tools: "VS Code 扩展、JetBrains 插件、CLI、桌面应用",
    note: "Cline Credits 已停止新购和自动充值，已有余额可用至 2027-01-15。开源客户端继续提供自备 API 密钥与本地模型入口。",
    url: "https://docs.cline.bot/getting-started/cline-provider.md" },
  { id: "plan-0118", vendor: "Cline", plan: "ClinePass（已停售）", cat: "tool", region: "intl", priceM: 9.99, priceY: null, cur: "USD", seat: false,
    windowPeriod: "5h",
    quota: "开放编程模型的 API 速率上限约为标准访问的 2-5 倍。",
    models: "GLM-5.3、Kimi K3、DeepSeek V4 Pro/Flash、MiniMax M3、Qwen3.8 Max 等",
    tools: "Cline 扩展/CLI/API",
    note: "2026-12-16 停止新购和自动续费。既有 ClinePass 可用至 2027-01-15，届时将从客户端提供商列表移除。退款入口见官方迁移说明。",
    url: "https://docs.cline.bot/getting-started/clinepass.md", availability: "retired" },

  { id: "plan-0119", vendor: "Roo Code", plan: "开源版（已下架）", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false, availability: "retired",
    modelAccess: "byok", includedModelQuota: false,
    quota: "VS Code 扩展已于 2026-05-15 停更，不再发版",
    models: "BYOK 任意",
    tools: "VS Code 扩展（已停更）",
    note: "官方扩展于 2026-05-15 关闭、仓库归档；README 推荐 ZooCode 或 Cline。历史版本可能仍可运行，但没有官方后续修复，不列入免费 Coding 入口",
    url: "https://github.com/RooCodeInc/Roo-Code" },
  { id: "plan-0120", vendor: "Roo Code（Roomote）", plan: "自托管（开源版）", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    modelAccess: "byok", includedModelQuota: false,
    quota: "自托管软件免费。1.22.0 起取消 10 人上限，无需许可证密钥。",
    models: "模型无关（BYOK）",
    tools: "Roomote 自托管云 agent",
    note: "Apache 2.0。自行承担托管、沙箱和模型推理费用，也可使用受支持的已有模型订阅。",
    url: "https://roomote.dev/" },
  { id: "plan-0121", vendor: "Roo Code（Roomote）", plan: "Roomote ≤10 users", cat: "team", region: "intl", priceM: 49, priceY: null, cur: "USD", seat: false,
    quota: "云 coding agent 全部功能；按团队用户数分档",
    models: "模型无关",
    tools: "Roomote 云 agent",
    note: "原 Cloud 团队档，当前价格和试用条件待核。1.22.0 起自托管版已取消 10 人上限，托管与推理另计。",
    url: "https://roomote.dev/" },
  { id: "plan-0122", vendor: "Roo Code（Roomote）", plan: "Roomote 11–50 users", cat: "team", region: "intl", priceM: 249, priceY: null, cur: "USD", seat: false,
    quota: "全部功能（同 ≤10 users 档）；集中计费、项目级用量分析、角色权限",
    models: "模型无关",
    tools: "Roomote 云 agent",
    note: "原 Cloud 团队档，当前价格和试用条件待核。1.22.0 起自托管版已取消 10 人上限，托管与推理另计。",
    url: "https://roomote.dev/" },
  { id: "plan-0123", vendor: "Roo Code（Roomote）", plan: "Roomote 51–100 users", cat: "team", region: "intl", priceM: 499, priceY: null, cur: "USD", seat: false,
    quota: "全部功能（同 ≤10 users 档）；更大团队集中管控",
    models: "模型无关",
    tools: "Roomote 云 agent",
    note: "原 Cloud 团队档，当前价格和试用条件待核。1.22.0 起自托管版已取消 10 人上限，托管与推理另计。",
    url: "https://roomote.dev/" },

  { id: "plan-0124", vendor: "Kilo Code", plan: "Free（BYOK/零加价）", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    modelAccess: "byok", includedModelQuota: false,
    quota: "VS Code/JetBrains/CLI 全功能；Kilo Gateway 500+ 模型按 token 原价（零加价）；含 BYOK/本地模型；Auto Free (kilo-auto/free) 动态选择免费模型，匿名每 IP 每小时 100 次请求。",
    models: "GPT-6 Astra、Claude Fable 5.1、Gemini 3.8 Flash、Grok 4.6、DeepSeek V4.1 Flash 等 500+",
    tools: "VS Code/JetBrains/CLI 扩展",
    note: "个人平台免费；推理使用免费模型、BYOK 或 Kilo Gateway 供应商牌价；购买 credits 另收 5% 处理费，云计算另计。12-14 至 12-21，指定 upstage/solar-mini-4-5 免费版可用，截止时区未公布。",
    url: "https://kilo.ai/pricing" },
  { id: "plan-0125", fieldRefs: {"models":"plan-0124","tools":"plan-0124"}, vendor: "Kilo Code", plan: "Teams", cat: "team", region: "intl", priceM: 15, priceY: null, cur: "USD", seat: true,
    modelAccess: "byok", includedModelQuota: false,
    quota: "集中计费、团队管理面板、项目级用量分析、角色权限",
    models: "同 Free + 管控",
    tools: "同 Free",
    note: "平台费 $15/人/月；推理按供应商牌价或 BYOK；购买 credits 另收 5% 处理费，云计算另计",
    url: "https://kilo.ai/pricing" },

  { id: "plan-0126", vendor: "Sourcegraph Amp", plan: "Hobby", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    quota: "免费工具；自建 runner 免费，orbs 按量；推理使用自有 Key 或外部订阅额度，不新增模型用量",
    models: "可通过模型选择器选择可用模型和推理强度。Staff Pick 当前为 Claude Opus 5.5。",
    tools: "Amp Web/macOS/iOS/CLI、orbs/自建 runner；Claude Code 模式（Claude Agent SDK）",
    note: "ChatGPT 用量与 Codex/Work 共享；仅连接不改路由，可用 ChatGPT Only 预设。orbs、图像/网页/搜索/语音等另计，模型使用依原订阅权益。2026-12-09 至 2027-01-09 试点（个人 Ultra 付费本人/家庭管理者），可用 Gemini 4 Neon、Carbon、Hydrogen、Gemini Helium 和 Gemini 3.5 Flash-Lite。7 个合格应用和模型共享额外月池（额度未公布），独立于 Gemini 应用、AI Studio、Antigravity 限额。Amp 已列五种模型，替代 Amp credits；月池滚动刷新；适用 Gemini API 未付费服务条款，图像等工具另计。",
    url: "https://ampcode.com/pricing", modelAccess: "byok", includedModelQuota: false },
  { id: "plan-0127", vendor: "Sourcegraph Amp", plan: "Individual（Megawatt）", cat: "tool", region: "intl", priceM: 20, priceY: null, cur: "USD", seat: false,
    quota: "每月含 $20 Amp credits，以及 45,000 分钟托管 orb。自建 orb 和 runner 免费。自带 API key 或外部订阅时，推理用量按对应账户计。",
    models: "可通过模型选择器选择可用模型和推理强度。Staff Pick 当前为 Claude Opus 5.5。",
    tools: "Amp Web/macOS/iOS/CLI、orbs/自建 runner；Claude Code 模式（Claude Agent SDK）",
    note: "符合条件师生 $10/月，教育优惠单列。2026-12-09 至 2027-01-09 试点（个人 Ultra 付费本人/家庭管理者），可用 Gemini 4 Neon、Carbon、Hydrogen、Gemini Helium 和 Gemini 3.5 Flash-Lite。7 个合格应用和模型共享额外月池（额度未公布），独立于 Gemini 应用、AI Studio、Antigravity 限额。Amp 已列五种模型，替代 Amp credits；月池滚动刷新；适用 Gemini API 未付费服务条款，图像等工具另计。",
    url: "https://ampcode.com/pricing" },
  { id: "plan-0269", vendor: "Sourcegraph Amp", plan: "Individual（Megawatt 50）", cat: "tool", region: "intl", priceM: 50, priceY: null, cur: "USD", seat: false,
    quota: "每月含 $50 Amp credits 和 112,500 分钟托管 Orb。自托管 Orb 与 runner 免费。",
    models: "Amp 可用模型，具体版本随模型选择器调整。",
    tools: "Amp Web/macOS/iOS/CLI、orbs/自建 runner；Claude Code 模式（Claude Agent SDK）",
    note: "API Key 或外部订阅，按对应账户用量及费用。2026-12-09 至 2027-01-09 试点（个人 Ultra 付费本人/家庭管理者），可用 Gemini 4 Neon、Carbon、Hydrogen、Gemini Helium 和 Gemini 3.5 Flash-Lite。7 个合格应用和模型共享额外月池（额度未公布），独立于 Gemini 应用、AI Studio、Antigravity 限额。Amp 已列五种模型，替代 Amp credits；月池滚动刷新；适用 Gemini API 未付费服务条款，图像等工具另计。",
    url: "https://ampcode.com/pricing" },
  { id: "plan-0270", vendor: "Sourcegraph Amp", plan: "Individual（Megawatt 100）", cat: "tool", region: "intl", priceM: 100, priceY: null, cur: "USD", seat: false,
    quota: "每月含 $100 Amp credits 和 225,000 分钟托管 Orb。自托管 Orb 与 runner 免费。",
    models: "Amp 可用模型，具体版本随模型选择器调整。",
    tools: "Amp Web/macOS/iOS/CLI、orbs/自建 runner；Claude Code 模式（Claude Agent SDK）",
    note: "API Key 或外部订阅，按对应账户用量及费用。2026-12-09 至 2027-01-09 试点（个人 Ultra 付费本人/家庭管理者），可用 Gemini 4 Neon、Carbon、Hydrogen、Gemini Helium 和 Gemini 3.5 Flash-Lite。7 个合格应用和模型共享额外月池（额度未公布），独立于 Gemini 应用、AI Studio、Antigravity 限额。Amp 已列五种模型，替代 Amp credits；月池滚动刷新；适用 Gemini API 未付费服务条款，图像等工具另计。",
    url: "https://ampcode.com/pricing" },
  { id: "plan-0271", vendor: "Sourcegraph Amp", plan: "Individual（Gigawatt）", cat: "tool", region: "intl", priceM: 200, priceY: null, cur: "USD", seat: false,
    quota: "每月含 $200 Amp credits 和 480,000 分钟托管 Orb。自托管 Orb 与 runner 免费。",
    models: "Amp 可用模型，具体版本随模型选择器调整。",
    tools: "Amp Web/macOS/iOS/CLI、orbs/自建 runner；Claude Code 模式（Claude Agent SDK）",
    note: "API Key 或外部订阅，按对应账户用量及费用。2026-12-09 至 2027-01-09 试点（个人 Ultra 付费本人/家庭管理者），可用 Gemini 4 Neon、Carbon、Hydrogen、Gemini Helium 和 Gemini 3.5 Flash-Lite。7 个合格应用和模型共享额外月池（额度未公布），独立于 Gemini 应用、AI Studio、Antigravity 限额。Amp 已列五种模型，替代 Amp credits；月池滚动刷新；适用 Gemini API 未付费服务条款，图像等工具另计。",
    url: "https://ampcode.com/pricing" },

  { id: "plan-0128", vendor: "JetBrains AI", plan: "AI Pro（个人）", cat: "tool", region: "intl", priceM: 10, priceY: 8.33, annualTotal: 100, cur: "USD", seat: false,
    quota: "个人每30天 10 AI credits（首次使用后滚动重置）；BYOK/本地模型/ACP 可另接。",
    models: "OpenAI/Google/Anthropic/xAI 云模型 + Mellum 补全",
    tools: "JetBrains IDE、Junie；可接 Codex/Claude Agent/Gemini CLI",
    note: "年付 $100/年；额外购入 AI credits 有效期 12 个月。",
    url: "https://www.jetbrains.com/ai-ides/buy/" },
  { id: "plan-0129", fieldRefs: {"models":"plan-0128","tools":"plan-0128"}, vendor: "JetBrains AI", plan: "AI Ultimate（个人）", cat: "tool", region: "intl", priceM: 30, priceY: 25, annualTotal: 300, cur: "USD", seat: false,
    quota: "个人每30天 35 AI credits（首次使用后滚动重置）；可额外购入积分。",
    models: "同上",
    tools: "同上",
    note: "年付 $300/年；额外购入 AI credits 有效期 12 个月。",
    url: "https://www.jetbrains.com/ai-ides/buy/" },
  { id: "plan-0130", fieldRefs: {"models":"plan-0129","tools":"plan-0129"}, vendor: "JetBrains AI", plan: "AI Pro（商业）", cat: "team", region: "intl", priceM: 20, priceY: 16.67, annualTotal: 200, cur: "USD", seat: true,
    quota: "原组织 AI Pro 每30天 20 credits；迁移 Central 后合资格授权每月贡献20入组织共享池，管理员分配限额。",
    models: "同上",
    tools: "同上",
    note: "年付 $200/年；迁移后的组织共享额度按管理员权限，额外购入积分有效期12个月。",
    url: "https://www.jetbrains.com/ai-ides/buy/" },
  { id: "plan-0131", fieldRefs: {"models":"plan-0130","tools":"plan-0130"}, vendor: "JetBrains AI", plan: "AI Ultimate（商业）", cat: "team", region: "intl", priceM: 60, priceY: 50, annualTotal: 600, cur: "USD", seat: true,
    quota: "原组织 AI Ultimate 每30天 70 credits；迁移 Central 后合资格授权每月贡献70入组织共享池，管理员分配限额。",
    models: "同上",
    tools: "同上",
    note: "年付 $600/年；迁移后的组织共享额度按管理员权限，额外购入积分有效期12个月。",
    url: "https://www.jetbrains.com/ai-ides/buy/" },

  { id: "plan-0132", vendor: "OpenRouter", plan: "Free", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    quota: "50 请求/日；25+ 免费模型；4 个免费供应商",
    models: "25+ 免费模型",
    tools: "API 聚合器（可接任意 CLI）",
    note: "无订阅制；按量付费 + 5.5% 平台费（Business 8%）",
    url: "https://openrouter.ai/pricing" },

  { id: "plan-0133", vendor: "Lovable", plan: "Free", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false, freeCodingEntry: false,
    quota: "5 个每日 build credits（月上限 30）+ 每日 chat + 每月 20 Cloud credits + 4 AI credits",
    models: "Lovable 内置模型集",
    tools: "仅 Lovable 自家应用构建，不是 Coding Agent 模型额度",
    note: "不能把额度接到 Claude Code / Codex 上当模型用。官方 MCP 可让 Claude Code、Cursor 驱动 Lovable 项目，调用仍消耗 Lovable build credits。不列入免费 Coding 入口",
    url: "https://docs.lovable.dev/introduction/subscription-plans.md" },
  { id: "plan-0134", vendor: "Lovable", plan: "Pro（100 credits）", cat: "tool", region: "intl", priceM: 25, priceY: 20.83, annualTotal: 250, cur: "USD", seat: false,
    quota: "100 credits/月起，可滚动结转；可加购（至 10,000 credits=$2,250/月）",
    models: "Lovable 内置模型集",
    tools: "Lovable 网页应用构建",
    note: "年付 $250/年（100 credits 档，折月 $20.83；官网整数显示 $21/月）；含 5 每日 build credits 无月上限",
    url: "https://docs.lovable.dev/introduction/subscription-plans.md" },
  { id: "plan-0135", fieldRefs: {"models":"plan-0134","tools":"plan-0134"}, vendor: "Lovable", plan: "Business（100 credits）", cat: "team", region: "intl", priceM: 50, priceY: 41.67, annualTotal: 500, cur: "USD", seat: false,
    quota: "100 credits/月起（价格为 Pro 同档 2 倍）；SSO、安全中心、角色访问",
    models: "同上",
    tools: "同上",
    note: "年付 $500/年（100 credits 档，折月 $41.67；官网整数显示 $42/月）",
    url: "https://docs.lovable.dev/introduction/subscription-plans.md" },
  { id: "plan-0136", fieldRefs: {"models":"plan-0135"}, vendor: "Lovable", plan: "Enterprise", cat: "team", region: "intl", priceM: null, priceY: null, cur: "USD", seat: false,
    quota: "按量定制；SCIM、审计日志、发布/共享管控、专属支持",
    models: "同上",
    tools: "SCIM、审计日志、发布/共享管控",
    note: "联系销售",
    url: "https://docs.lovable.dev/introduction/subscription-plans.md" },

  { id: "plan-0137", vendor: "Bolt.new", plan: "Free", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false, freeCodingEntry: false,
    quota: "300K tokens/日上限、1M tokens/月；带水印",
    models: "Bolt 内置模型集",
    tools: "仅 Bolt.new 自家网页应用构建，不是 Coding Agent 模型额度",
    note: "和 Lovable 一样，额度不能接到 Claude Code / Codex。不列入免费 Coding 入口",
    url: "https://bolt.new/pricing" },
  { id: "plan-0138", fieldRefs: {"models":"plan-0137"}, vendor: "Bolt.new", plan: "Pro", cat: "tool", region: "intl", priceM: 25, priceY: 18, cur: "USD", seat: false,
    quota: "10M tokens/月起（起点）、无每日上限；未用 tokens 可结转一个月",
    models: "同上",
    tools: "Bolt.new",
    note: "年付最高省 28%",
    url: "https://bolt.new/pricing", annualTotal: 216 },
  { id: "plan-0139", fieldRefs: {"models":"plan-0138"}, vendor: "Bolt.new", plan: "Teams", cat: "team", region: "intl", priceM: 30, priceY: 27, cur: "USD", seat: true,
    quota: "每名付费成员获月度 token 额度（额度不共享）",
    models: "同上",
    tools: "集中计费、访问管理",
    note: "含 Pro 全部功能",
    url: "https://bolt.new/pricing", annualTotal: 324 },
  { id: "plan-0140", fieldRefs: {"models":"plan-0139"}, vendor: "Bolt.new", plan: "Enterprise", cat: "team", region: "intl", priceM: null, priceY: null, cur: "USD", seat: true,
    quota: "定制；SSO、审计日志、合规、专属客户经理",
    models: "同上",
    tools: "SSO、审计日志、合规",
    note: "联系销售",
    url: "https://bolt.new/pricing" },

  { id: "plan-0141", vendor: "Replit", plan: "Core", cat: "tool", region: "intl", priceM: 20, priceY: 18, cur: "USD", seat: false,
    quota: "$20/月模型使用金（用于最强模型）；Free Mode 聊天最多 30 小时/月；最多 60 个 Free Mode 项目",
    models: "Replit Agent（多模型）",
    tools: "Replit Agent 云 IDE",
    note: "年付 $18/月",
    url: "https://replit.com/pricing" },
  { id: "plan-0142", vendor: "Replit", plan: "Pro", cat: "tool", region: "intl", priceM: 100, priceY: 90, cur: "USD", seat: false,
    quota: "$100/月模型使用金；10 个并行 agent；15 协作者 + 50 查看者",
    models: "Replit Agent（多模型）",
    tools: "Replit Agent 云 IDE",
    note: "年付 $90/月",
    url: "https://replit.com/pricing" },
  { id: "plan-0143", fieldRefs: {"models":"plan-0142"}, vendor: "Replit", plan: "Enterprise", cat: "team", region: "intl", priceM: null, priceY: null, cur: "USD", seat: true,
    quota: "官方企业文档列不限席位；实际合同用量与席位计费待确认。",
    models: "同上",
    tools: "SSO/SAML、高级隐私、单租户",
    note: "支持从现有账户站内升级，亦可联系销售获取定制合同。",
    url: "https://replit.com/pricing" },

  /* ---------- 云厂商企业级服务（国际） ---------- */
  { id: "plan-0144", vendor: "AWS", plan: "Amazon Q Developer Free", cat: "cloud", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    quota: "50 次 agentic 请求/月；Java 代码转换 1,000 行/月。",
    models: "Amazon Q（AWS 自研）",
    tools: "IDE 插件、CLI、控制台",
    note: "永久免费层；无管理面板与 IP 赔偿",
    url: "https://aws.amazon.com/q/developer/pricing/" },
  { id: "plan-0145", vendor: "AWS", plan: "Amazon Q Developer Pro", cat: "cloud", region: "intl", priceM: 19, priceY: null, cur: "USD", seat: true,
    quota: "更高 agentic 请求额度；Java 转换 4,000 行/月（账户级池化）；IP 赔偿；管理面板",
    models: "Amazon Q（AWS 自研）",
    tools: "IDE 插件、CLI",
    note: "超出池化额度 $0.003/行；首月按比例计费；无单独 Enterprise 层",
    url: "https://aws.amazon.com/q/developer/pricing/" },

  /* ---------- 云厂商企业级服务（国内） ---------- */
  { id: "plan-0146", vendor: "阿里云 Qoder CN（原通义灵码）", plan: "团队版", cat: "cloud", region: "cn", priceM: 99, priceY: null, cur: "CNY", seat: true,
    quota: "3,000 Credits / 席位·月",
    models: "Qwen、GLM、Kimi 等国产模型（Qoder CN 全系列）",
    tools: "Qoder CN 插件/CLI、个人云端知识库",
    note: "2026 年 9 月的首月买一送一活动已结束；以下单页实际优惠为准",
    url: "https://www.aliyun.com/product/lingma" },
  { id: "plan-0147", fieldRefs: {"models":"plan-0146"}, vendor: "阿里云 Qoder CN（原通义灵码）", plan: "企业标准版", cat: "cloud", region: "cn", priceM: 149, priceY: null, cur: "CNY", seat: true,
    quota: "3,000 Credits / 席位·月，可团队共享",
    models: "同团队版",
    tools: "集中计费管理、团队共享知识库、度量分析、安全合规",
    note: "",
    url: "https://www.aliyun.com/product/lingma" },
  { id: "plan-0148", fieldRefs: {"models":"plan-0146"}, vendor: "阿里云 Qoder CN（原通义灵码）", plan: "企业专属版", cat: "cloud", region: "cn", priceM: 199, priceY: null, cur: "CNY", seat: true,
    quota: "3,000 Credits / 席位·月，可团队共享",
    models: "同团队版",
    tools: "Qoder CN Desktop / JetBrains 插件 / CLI；VPC 部署、企业共享知识库与知识管控",
    note: "",
    url: "https://www.aliyun.com/product/lingma" },
  { id: "plan-0149", vendor: "腾讯云 CodeBuddy", plan: "企业旗舰版", cat: "cloud", region: "cn", priceM: 198, priceY: null, cur: "CNY", seat: true,
    quota: "按席位 + Credits 订阅",
    models: "混元系列",
    tools: "CodeBuddy IDE / 插件",
    note: "官网公开价 ¥198/人/月，1 席起购；旗舰套餐，私有化方案仍需另询价。",
    url: "https://www.codebuddy.cn/pricing/?tab=enterprise" },
  { id: "plan-0150", vendor: "华为云", plan: "CodeArts 个人体验版", cat: "cloud", region: "cn", priceM: 0, priceY: null, cur: "CNY", seat: false,
    quota: "每月基础积分为 0。云端 Agent 并发 1 个，会话并发 3 个。部分定时和扩展功能可试用 14 天。",
    models: "支持主流模型，计费表未逐个列明模型版本。",
    tools: "华为云码道 CodeArts 代码智能体、云端 Agent",
    note: "体验版不能购买个人积分包，未承诺每月免费模型用量。北京时间 2027-02-28 23:59:59 前，积分制个人用户每天签到可领 50 积分，当日有效。同一截止时间前，新用户注册可领 300 积分，发放后 30 天内有效。两项赠分均不计入每月基础额度。",
    url: "https://support.huaweicloud.com/price-codeartsagent/codeartsagent_billing_0029.html", freeCodingEntry: false, includedModelQuota: false },
  { id: "plan-0278", vendor: "华为云", plan: "CodeArts 个人轻享版", cat: "cloud", region: "cn", priceM: 39, priceY: null, cur: "CNY", seat: false,
    quota: "每月 800 基础积分，云端 Agent 并发 2 个，会话并发 5 个。",
    models: "支持主流模型，计费表未逐个列明模型版本。",
    tools: "华为云码道 CodeArts 代码智能体、云端 Agent",
    note: "个人积分包另购。北京时间 2027-02-28 23:59:59 前，积分制个人用户每天签到可领 50 积分，当日有效。同一截止时间前，新用户注册可领 300 积分，发放后 30 天内有效。两项赠分均不计入每月基础额度。",
    url: "https://support.huaweicloud.com/price-codeartsagent/codeartsagent_billing_0029.html" },
  { id: "plan-0279", vendor: "华为云", plan: "CodeArts 个人畅享版", cat: "cloud", region: "cn", priceM: 98, priceY: null, cur: "CNY", seat: false,
    quota: "每月 2,000 基础积分，云端 Agent 并发 5 个，会话并发 5 个。",
    models: "支持主流模型，计费表未逐个列明模型版本。",
    tools: "华为云码道 CodeArts 代码智能体、云端 Agent",
    note: "个人积分包另购。原个人标准版到期续费后按新版权益执行。北京时间 2027-02-28 23:59:59 前，积分制个人用户每天签到可领 100 积分，当日有效。同一截止时间前，新用户注册可领 300 积分，发放后 30 天内有效。两项赠分均不计入每月基础额度。",
    url: "https://support.huaweicloud.com/price-codeartsagent/codeartsagent_billing_0029.html" },
  { id: "plan-0280", vendor: "华为云", plan: "CodeArts 个人优享版", cat: "cloud", region: "cn", priceM: 198, priceY: null, cur: "CNY", seat: false,
    quota: "每月 4,000 基础积分，云端 Agent 并发 25 个，会话并发 25 个。",
    models: "支持主流模型，计费表未逐个列明模型版本。",
    tools: "华为云码道 CodeArts 代码智能体、云端 Agent",
    note: "个人积分包另购。原个人高级版到期续费后按新版权益执行。北京时间 2027-02-28 23:59:59 前，积分制个人用户每天签到可领 100 积分，当日有效。同一截止时间前，新用户注册可领 300 积分，发放后 30 天内有效。两项赠分均不计入每月基础额度。",
    url: "https://support.huaweicloud.com/price-codeartsagent/codeartsagent_billing_0029.html" },
  { id: "plan-0281", vendor: "华为云", plan: "CodeArts 个人尊享版", cat: "cloud", region: "cn", priceM: 898, priceY: null, cur: "CNY", seat: false,
    quota: "每月 18,000 基础积分，云端 Agent 并发 25 个，会话并发 25 个。",
    models: "支持主流模型，计费表未逐个列明模型版本。",
    tools: "华为云码道 CodeArts 代码智能体、云端 Agent",
    note: "个人积分包另购。北京时间 2027-02-28 23:59:59 前，积分制个人用户每天签到可领 150 积分，当日有效。同一截止时间前，新用户注册可领 300 积分，发放后 30 天内有效。两项赠分均不计入每月基础额度。",
    url: "https://support.huaweicloud.com/price-codeartsagent/codeartsagent_billing_0029.html" },
  { id: "plan-0282", vendor: "华为云", plan: "CodeArts 企业专业版", cat: "team", region: "cn", priceM: 198, priceY: null, cur: "CNY", seat: true,
    quota: "每席 2,000 积分，云端 Agent 并发 10 个。知识空间每席 2 GB，按组织共享。",
    models: "支持主流模型，计费表未逐个列明模型版本。",
    tools: "华为云码道 CodeArts 代码智能体、云端 Agent",
    note: "1 至 1,000 席，企业积分包另购。个人活动赠额不计入基础权益。",
    url: "https://support.huaweicloud.com/price-codeartsagent/codeartsagent_billing_0030.html" },

  /* ============================================================
   * 国内 Coding Plan 订阅
   * ============================================================ */
  /* ---- 智谱 BigModel V1/V2 历史版本 ---- */
  { id: "plan-0151", vendor: "智谱 BigModel", plan: "GLM Coding V1 Lite（已停售）", cat: "official", region: "cn", priceM: 20, priceY: null, cur: "CNY", seat: false, availability: "retired",
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "每 5 小时约 120 次 prompt（10 并发）；无每周上限",
    models: "GLM-4.5 时代",
    tools: "Claude Code",
    note: "2025-09 上线（'20 元用到大饱'）；2026-02-12 起新用户只能买 V2；存量 2026-04-30 关自动续订",
    url: "https://docs.bigmodel.cn/cn/coding-plan/overview" },
  { id: "plan-0152", vendor: "智谱 BigModel", plan: "GLM Coding V1 Pro（已停售）", cat: "official", region: "cn", priceM: 100, priceY: null, cur: "CNY", seat: false, availability: "retired",
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "每 5 小时约 600 次 prompt（30 并发）；无每周上限",
    models: "GLM-4.5 时代",
    tools: "Claude Code",
    note: "同上",
    url: "https://docs.bigmodel.cn/cn/coding-plan/overview" },
  { id: "plan-0153", vendor: "智谱 BigModel", plan: "GLM Coding V1 Max（已停售）", cat: "official", region: "cn", priceM: 200, priceY: null, cur: "CNY", seat: false, availability: "retired",
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "每 5 小时约 2,400 次 prompt（50 并发）；无每周上限",
    models: "GLM-4.5 时代",
    tools: "Claude Code",
    note: "¥200/月是历史记录，来源为第三方 GitHub 聚合仓库，官方未再公开该停售档价格",
    url: "https://docs.bigmodel.cn/cn/coding-plan/notice/usage-revision" },
  { id: "plan-0154", vendor: "智谱 BigModel", plan: "GLM Coding V2 Lite（老用户续费）", cat: "official", region: "cn", priceM: 49, priceY: 39.2, cur: "CNY", seat: false, renewalOnly: true,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "每 5 小时约 80 次 prompt + 每周约 400 次；高峰 3x/非高峰 2x 抵扣",
    models: "GLM-5 系列",
    tools: "Claude Code、Codex、ZCode 等",
    note: "2026-02-12 上线；老用户可按 ¥49 续费；新用户不可购",
    url: "https://docs.bigmodel.cn/cn/coding-plan/notice/usage-revision" },
  { id: "plan-0155", fieldRefs: {"tools":"plan-0154"}, vendor: "智谱 BigModel", plan: "GLM Coding V2 Pro（老用户续费）", cat: "official", region: "cn", priceM: 149, priceY: 119.2, cur: "CNY", seat: false, renewalOnly: true,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "每 5 小时约 400 次 prompt + 每周约 2,000 次",
    models: "GLM-5 系列",
    tools: "同上",
    note: "包季 9 折 ¥134.1/月；包年 8 折 ¥119.2/月",
    url: "https://docs.bigmodel.cn/cn/coding-plan/notice/usage-revision" },
  { id: "plan-0156", fieldRefs: {"tools":"plan-0155"}, vendor: "智谱 BigModel", plan: "GLM Coding V2 Max（老用户续费）", cat: "official", region: "cn", priceM: 469, priceY: 375.2, cur: "CNY", seat: false, renewalOnly: true,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "每 5 小时约 1,600 次 prompt + 每周约 8,000 次",
    models: "GLM-5 系列",
    tools: "同上",
    note: "包季 9 折 ¥422.1/月；包年 8 折 ¥375.2/月",
    url: "https://docs.bigmodel.cn/cn/coding-plan/notice/usage-revision" },

  /* ---- 智谱 BigModel（新版积分制，2026-07-30 起新用户适用） ---- */
  { id: "plan-0157", vendor: "智谱 BigModel", plan: "GLM Coding V3 Lite", cat: "official", region: "cn", priceM: 118, priceY: 82.6, cur: "CNY", seat: false,
    autoRenewMonthly: 94.4,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "2,000 credits/5 小时，10,000 credits/周。95% 缓存命中时，GLM-5.4 官方估算每周 0.72～1.46 亿 tokens。",
    models: "GLM-5.4、GLM-5.3、GLM-5.3-Flash。",
    tools: "Claude Code、Codex、ZCode、Kilo Code、OpenCode、Roo Code、Cline、TRAE、Cursor 等 20+ 工具；Pi（使用订阅 Key）",
    note: "连续包月/包季 8 折约 ¥94.4/月；连续包年 7 折 ¥82.6/月（2026-10-01 购买页在售）；工作日 14:00–18:00 高峰，非高峰积分 5 折；双节活动与夜间畅用已于 10-07 结束；老用户可按旧价 ¥49/月续费。2026-11-24 至 2027-01-31，GLM-5.3-Flash 按原积分消耗的 50% 计。",
    url: "https://docs.bigmodel.cn/cn/coding-plan/overview.md" },
  { id: "plan-0158", fieldRefs: {"tools":"plan-0157"}, vendor: "智谱 BigModel", plan: "GLM Coding V3 Pro", cat: "official", region: "cn", priceM: 538, priceY: 376.6, cur: "CNY", seat: false,
    autoRenewMonthly: 430.4,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "12,000 credits/5 小时，60,000 credits/周。95% 缓存命中时，GLM-5.4 官方估算每周 4.4～8.70 亿 tokens。",
    models: "GLM-5.4、GLM-5.3、GLM-5.3-Flash。",
    tools: "同 Lite 档",
    note: "连续包月/包季 8 折约 ¥430.4/月；连续包年 7 折 ¥376.6/月（2026-10-01 购买页在售）；双节活动与夜间畅用已于 10-07 结束；老用户可按 V2 价 ¥149/月续费。2026-11-24 至 2027-01-31，GLM-5.3-Flash 按原积分消耗的 50% 计。",
    url: "https://docs.bigmodel.cn/cn/coding-plan/overview.md" },
  { id: "plan-0159", fieldRefs: {"tools":"plan-0157"}, vendor: "智谱 BigModel", plan: "GLM Coding V3 Max", cat: "official", region: "cn", priceM: 1078, priceY: 754.6, cur: "CNY", seat: false,
    autoRenewMonthly: 862.4,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "28,000 credits/5 小时，140,000 credits/周。95% 缓存命中时，GLM-5.4 官方估算每周 10.14～20.28 亿 tokens。",
    models: "GLM-5.4、GLM-5.3、GLM-5.3-Flash。",
    tools: "同 Lite 档",
    note: "连续包月/包季 8 折约 ¥862.4/月；连续包年 7 折 ¥754.6/月（2026-10-01 购买页在售）；双节活动与夜间畅用已于 10-07 结束；老用户可按 ¥469/月续费；官方称较按量 API 最高省 92%。2026-11-24 至 2027-01-31，GLM-5.3-Flash 按原积分消耗的 50% 计。",
    url: "https://docs.bigmodel.cn/cn/coding-plan/overview.md" },
  { id: "plan-0160", vendor: "智谱 BigModel", plan: "GLM Coding Plan 团队标准版", cat: "team", region: "cn", priceM: 598, priceY: 538.2, cur: "CNY", seat: true,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "每席 15,000 credits/5 小时、66,000 credits/周。95% 缓存命中时，GLM-5.4 每周约 4.79～9.57 亿 tokens。",
    models: "GLM-5.4、GLM-5.3、GLM-5.3-Flash。",
    tools: "Claude Code、ZCode、OpenClaw 等套餐支持的工具",
    note: "2 席起购。标准与高级席位不能混购，暂不支持直接升级。可开启超额按量付费，按成员设预算。",
    url: "https://bigmodel.cn/glm-coding?plantype=team" },
  { id: "plan-0283", vendor: "智谱 BigModel", plan: "GLM Coding Plan 团队高级版", cat: "team", region: "cn", priceM: 1198, priceY: 1078.2, cur: "CNY", seat: true,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "每席 35,000 credits/5 小时、155,000 credits/周。",
    models: "GLM 系列，具体模型与积分消耗见团队版说明。",
    tools: "GLM Coding Plan 团队 Key 支持的编程工具",
    note: "2 席起购，标准与高级席位不能混购。可开启超额按量付费，年付展示折月起价。暂不支持从标准版直接升级。",
    url: "https://bigmodel.cn/glm-coding?plantype=team" },

  /* ---- 月之暗面 Kimi Code Plan ---- */
  { id: "plan-0161", vendor: "月之暗面 Kimi", plan: "Kimi Code Plan Plus", cat: "official", region: "cn", priceM: 99, priceY: 79, annualTotal: 948, cur: "CNY", seat: false,
    autoRenewMonthly: 99,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "5 小时滚动窗口和月总额度，无周限额。Kimi Code 与会员共享额度，具体请求数未公布。",
    models: "Kimi K3.2 Flash（最高 1M 上下文）、Kimi K3.1 Pro、Kimi K3、K2.8 Preview",
    tools: "Kimi Desktop、Kimi CLI、Kimi Code for VS Code、Claude Code、OpenCode、Codex、Hermes Agent；Pi（使用订阅 Key）",
    note: "连续包月或连续包年。K3.2 Flash 在 Plus 即支持 1M 上下文。K3.1 Pro 和 K3 的 1M 上下文以及高速版从 Pro 档开放。",
    url: "https://www.kimi.com/code" },
  { id: "plan-0162", fieldRefs: {"tools":"plan-0161"}, vendor: "月之暗面 Kimi", plan: "Kimi Code Plan Pro", cat: "official", region: "cn", priceM: 199, priceY: 159, annualTotal: 1908, cur: "CNY", seat: false,
    autoRenewMonthly: 199,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "5 小时滚动窗口和月总额度，无周限额。Kimi Code 与会员共享额度，具体请求数未公布。",
    models: "Kimi K3.2 Flash（最高 1M 上下文）、Kimi K3.1 Pro、Kimi K3（两款最高 1M 上下文）、Kimi K3.1 Pro Highspeed、K2.7 Code HighSpeed、K2.8 Preview",
    tools: "同 Plus 档",
    note: "连续包月或连续包年。可使用 K3.1 Pro 高速版，消耗与标准版不同。",
    url: "https://www.kimi.com/code" },
  { id: "plan-0163", fieldRefs: {"tools":"plan-0161"}, vendor: "月之暗面 Kimi", plan: "Kimi Code Plan Max", cat: "official", region: "cn", priceM: 699, priceY: 559, annualTotal: 6708, cur: "CNY", seat: false,
    autoRenewMonthly: 699,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "5 小时滚动窗口和月总额度，无周限额。Kimi Code 与会员共享额度，具体请求数未公布。",
    models: "Kimi K3.2 Flash（最高 1M 上下文）、Kimi K3.1 Pro、Kimi K3（两款最高 1M 上下文）、Kimi K3.1 Pro Highspeed、K2.7 Code HighSpeed、K2.8 Preview",
    tools: "同 Plus 档",
    note: "连续包月或连续包年。可使用 K3.1 Pro 高速版，消耗与标准版不同。",
    url: "https://www.kimi.com/code" },
  { id: "plan-0254", vendor: "月之暗面 Kimi", plan: "Kimi Code Plan Ultra", cat: "official", region: "cn", priceM: 1399, priceY: 1119, annualTotal: 13428, autoRenewMonthly: 1399, cur: "CNY", seat: false,
    codingSurface: true, ownClient: true, windowPeriod: "5h", quotaSharing: "shared",
    quota: "5 小时滚动窗口和月总额度，无周限额。Kimi Code 与会员共享额度，具体请求数未公布。",
    models: "Kimi K3.2 Flash（最高 1M 上下文）、Kimi K3.1 Pro、Kimi K3（两款最高 1M 上下文）、Kimi K3.1 Pro Highspeed、K2.7 Code HighSpeed、K2.8 Preview",
    tools: "Kimi Desktop、Kimi CLI、Kimi Code for VS Code、Claude Code、OpenCode、Codex、Hermes Agent；Pi（使用订阅 Key）",
    note: "连续包月或连续包年。可使用 K3.1 Pro 高速版，消耗与标准版不同。",
    url: "https://www.kimi.com/code" },

  /* ---- MiniMax Token Plan ---- */
  { id: "plan-0164", vendor: "MiniMax", plan: "Token Plan Plus（老用户续费）", cat: "official", region: "cn", priceM: 49, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "5 小时固定窗口 + 周窗口（Token 计量，具体数值以控制台为准；第三方估算约 6 亿+ tokens/月，按 MiniMax-M3 计）",
    models: "文本 MiniMax M4、MiniMax M3.1 Flash，图片 H3 Image；不含 H3 视频生成。",
    tools: "OpenClaw、Claude Code、Cursor、TRAE、Roo Code、Kilo Code、Cline、Codex CLI、OpenCode 等",
    note: "停止新售。已开启自动续费的订阅保留原价与权益，关闭后不能重启；MiniMax Code iOS 购买的订阅到期不能续费。可升级到 Go、Explore、Build 或 Scale，升级后不能切回。",
    url: "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md", renewalOnly: true },
  { id: "plan-0165", fieldRefs: {"tools":"plan-0164"}, vendor: "MiniMax", plan: "Token Plan Max（老用户续费）", cat: "official", region: "cn", priceM: 119, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "5 小时固定窗口 + 周窗口（约 4–5 个并发 Agent；第三方估算约 18 亿+ tokens/月，按 MiniMax-M3 计）",
    models: "文本 MiniMax M4、MiniMax M3.1 Flash，图片 H3 Image；不含 H3 视频生成。",
    tools: "同 Plus 档",
    note: "停止新售。已开启自动续费的订阅保留原价与权益，关闭后不能重启；MiniMax Code iOS 购买的订阅到期不能续费。可升级到 Explore、Build 或 Scale，升级后不能切回。",
    url: "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md", renewalOnly: true },
  { id: "plan-0166", fieldRefs: {"tools":"plan-0164"}, vendor: "MiniMax", plan: "Token Plan Ultra（老用户续费）", cat: "official", region: "cn", priceM: 469, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "5 小时固定窗口 + 周窗口（约 6–7 个并发 Agent；第三方估算约 71 亿+ tokens/月，按 MiniMax-M3 计）",
    models: "文本 MiniMax M4、MiniMax M3.1 Flash，图片 H3 Image；不含 H3 视频生成。",
    tools: "同 Plus 档",
    note: "停止新售。已开启自动续费的订阅保留原价与权益，关闭后不能重启；MiniMax Code iOS 购买的订阅到期不能续费。可升级到 Build 或 Scale，升级后不能切回。",
    url: "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md", renewalOnly: true },
  { id: "plan-0250", vendor: "MiniMax", plan: "M Plan Go", cat: "official", region: "cn", priceM: 49, priceY: 40.83, annualTotal: 490, autoRenewMonthly: 49, cur: "CNY", seat: false,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "MiniMax M4、DeepSeek V4.1 Flash 和图像只消耗周额度。其他模型同时受 5 小时和周额度限制。",
    models: "MiniMax M4、MiniMax M3.1 Flash、DeepSeek V4.1 Flash、H3 Image及声音模型",
    tools: "MiniMax Code（网页、桌面、移动、TUI）、Claude Code、Codex CLI、Cursor、OpenCode、Grok CLI、Kilo Code、Droid、TRAE",
    note: "个人连续包月或连续包年。使用订阅 Key 接入第三方工具。实际扣量取决于模型、上下文和任务复杂度。不含视频生成。2026-12-16 国际模型目录写 MiniMax-M4-Highspeed 仅按量付费，输出约快 2 至 3 倍。四档语言模型名单未列该型号。国际 API 每百万 tokens 输入 $1.60、缓存读取 $0.10、输出 $6.20。月费未改。中国站单价未在本次打开的国际价目页核对。",
    url: "https://www.minimax.cn/m-plan" },
  { id: "plan-0251", vendor: "MiniMax", plan: "M Plan Explore", cat: "official", region: "cn", priceM: 119, priceY: 99.17, annualTotal: 1190, autoRenewMonthly: 119, cur: "CNY", seat: false,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "用量约为 Go 的 3 倍。MiniMax M4、DeepSeek V4.1 Flash 和图像、视频只消耗周额度。其他模型同时受 5 小时和周额度限制。",
    models: "MiniMax M4、MiniMax M3.1 Flash、DeepSeek V4.1 Flash、H3 Image、H3 Image Highspeed、H3 视频及声音模型",
    tools: "MiniMax Code（网页、桌面、移动、TUI）、Claude Code、Codex CLI、Cursor、OpenCode、Grok CLI、Kilo Code、Droid、TRAE",
    note: "个人连续包月或连续包年。使用订阅 Key 接入第三方工具。实际扣量取决于模型、上下文和任务复杂度。2026-12-16 国际模型目录写 MiniMax-M4-Highspeed 仅按量付费，输出约快 2 至 3 倍。四档语言模型名单未列该型号。国际 API 每百万 tokens 输入 $1.60、缓存读取 $0.10、输出 $6.20。月费未改。中国站单价未在本次打开的国际价目页核对。",
    url: "https://www.minimax.cn/m-plan" },
  { id: "plan-0252", vendor: "MiniMax", plan: "M Plan Build", cat: "official", region: "cn", priceM: 469, priceY: 390.83, annualTotal: 4690, autoRenewMonthly: 469, cur: "CNY", seat: false,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "用量约为 Go 的 12 倍。MiniMax M4、DeepSeek V4.1 Flash 和图像、视频只消耗周额度。其他模型同时受 5 小时和周额度限制。",
    models: "MiniMax M4、MiniMax M3.1 Flash、DeepSeek V4.1 Flash、H3 Image、H3 Image Highspeed、H3 视频及声音模型",
    tools: "MiniMax Code（网页、桌面、移动、TUI）、Claude Code、Codex CLI、Cursor、OpenCode、Grok CLI、Kilo Code、Droid、TRAE",
    note: "个人连续包月或连续包年。使用订阅 Key 接入第三方工具。实际扣量取决于模型、上下文和任务复杂度。2026-12-16 国际模型目录写 MiniMax-M4-Highspeed 仅按量付费，输出约快 2 至 3 倍。四档语言模型名单未列该型号。国际 API 每百万 tokens 输入 $1.60、缓存读取 $0.10、输出 $6.20。月费未改。中国站单价未在本次打开的国际价目页核对。",
    url: "https://www.minimax.cn/m-plan" },
  { id: "plan-0253", vendor: "MiniMax", plan: "M Plan Scale", cat: "official", region: "cn", priceM: 1299, priceY: 1082.5, annualTotal: 12990, autoRenewMonthly: 1299, cur: "CNY", seat: false,
    windowPeriod: "week", quotaSharing: "shared", codingSurface: true, ownClient: true,
    quota: "用量约为 Go 的 33 倍。所有模型仅受周额度限制。",
    models: "MiniMax M4、MiniMax M3.1 Flash、DeepSeek V4.1 Flash、H3 Image、H3 Image Highspeed、H3 视频及声音模型",
    tools: "MiniMax Code（网页、桌面、移动、TUI）、Claude Code、Codex CLI、Cursor、OpenCode、Grok CLI、Kilo Code、Droid、TRAE",
    note: "个人连续包月或连续包年。使用订阅 Key 接入第三方工具。实际扣量取决于模型、上下文和任务复杂度。2026-12-16 国际模型目录写 MiniMax-M4-Highspeed 仅按量付费，输出约快 2 至 3 倍。四档语言模型名单未列该型号。国际 API 每百万 tokens 输入 $1.60、缓存读取 $0.10、输出 $6.20。月费未改。中国站单价未在本次打开的国际价目页核对。",
    url: "https://www.minimax.cn/m-plan" },

  /* ---- 小米 MiMo Token Plan（官方产品名是 Token Plan，不是 Coding Plan） ---- */
  { id: "plan-0167", vendor: "小米 MiMo", plan: "Token Plan Lite", cat: "official", region: "cn", priceM: 39, priceY: 34, annualTotal: 408, cur: "CNY", seat: false,
    windowPeriod: "month", quotaSharing: "shared",
    quota: "每月 41 亿 Credits。",
    models: "mimo-v2.6-pro、mimo-v2.6-flash、ASR、TTS",
    tools: "OpenCode、OpenClaw、Claude Code 等；订阅 Key 与按量 Key 不互通；Pi（使用订阅 Key）",
    note: "个人版首购 88 折，每账号一次，不与年付叠加。北京时间 0–8 时按 0.8 倍扣减。共享额度用尽后暂停服务，切换普通 API 另付费。",
    url: "https://mimo.mi.com/docs/zh-CN/price/token-plan" },
  { id: "plan-0168", fieldRefs: {"models":"plan-0167","tools":"plan-0167"}, vendor: "小米 MiMo", plan: "Token Plan Standard", cat: "official", region: "cn", priceM: 99, priceY: 87, annualTotal: 1044, cur: "CNY", seat: false,
    windowPeriod: "month", quotaSharing: "shared",
    quota: "每月 110 亿 Credits。",
    models: "同 Lite 档",
    tools: "同 Lite 档",
    note: "个人版首购 88 折，每账号一次，不与年付叠加。北京时间 0–8 时按 0.8 倍扣减。共享额度用尽后暂停服务，切换普通 API 另付费。",
    url: "https://mimo.mi.com/docs/zh-CN/price/token-plan" },
  { id: "plan-0169", fieldRefs: {"models":"plan-0167","tools":"plan-0167"}, vendor: "小米 MiMo", plan: "Token Plan Pro", cat: "official", region: "cn", priceM: 329, priceY: 289, annualTotal: 3468, cur: "CNY", seat: false,
    windowPeriod: "month", quotaSharing: "shared",
    quota: "每月 380 亿 Credits。",
    models: "mimo-v2.6-pro、mimo-v2.6-flash、ASR、TTS、mimo-v2.6-pro-ultraspeed",
    tools: "同 Lite 档",
    note: "个人版首购 88 折，每账号一次，不与年付叠加。北京时间 0–8 时按 0.8 倍扣减。共享额度用尽后暂停服务，切换普通 API 另付费。",
    url: "https://mimo.mi.com/docs/zh-CN/price/token-plan" },
  { id: "plan-0170", fieldRefs: {"models":"plan-0167","tools":"plan-0167"}, vendor: "小米 MiMo", plan: "Token Plan Max", cat: "official", region: "cn", priceM: 659, priceY: 579, annualTotal: 6948, cur: "CNY", seat: false,
    windowPeriod: "month", quotaSharing: "shared",
    quota: "每月 820 亿 Credits。",
    models: "mimo-v2.6-pro、mimo-v2.6-flash、ASR、TTS、mimo-v2.6-pro-ultraspeed",
    tools: "同 Lite 档",
    note: "个人版首购 88 折，每账号一次，不与年付叠加。北京时间 0–8 时按 0.8 倍扣减。共享额度用尽后暂停服务，切换普通 API 另付费。",
    url: "https://mimo.mi.com/docs/zh-CN/price/token-plan" },
  { id: "plan-0171", fieldRefs: {"tools":"plan-0169"}, vendor: "小米 MiMo", plan: "Token Plan 团队 Standard", cat: "team", region: "cn", priceM: 99, priceY: 87, cur: "CNY", seat: true,
    windowPeriod: "month", quotaSharing: "shared",
    quota: "每席每月 110 亿 Credits。",
    models: "mimo-v2.6-pro、mimo-v2.6-flash、ASR；不含即将下线的 v2.5",
    tools: "同个人版，另有席位管理与集中账单",
    note: "年付 ¥1,044/席（文档取整，折合 ¥87/月）",
    url: "https://mimo.mi.com/docs/zh-CN/price/token-plan" },
  { id: "plan-0172", fieldRefs: {"models":"plan-0171","tools":"plan-0171"}, vendor: "小米 MiMo", plan: "Token Plan 团队 Pro", cat: "team", region: "cn", priceM: 329, priceY: 289, cur: "CNY", seat: true,
    windowPeriod: "month", quotaSharing: "shared",
    quota: "每席每月 380 亿 Credits。",
    models: "同团队 Standard",
    tools: "同团队 Standard",
    note: "年付 ¥3,468/席（折合 ¥289/月）",
    url: "https://mimo.mi.com/docs/zh-CN/price/token-plan" },
  { id: "plan-0173", fieldRefs: {"models":"plan-0171","tools":"plan-0171"}, vendor: "小米 MiMo", plan: "Token Plan 团队 Max", cat: "team", region: "cn", priceM: 659, priceY: 579, cur: "CNY", seat: true,
    windowPeriod: "month", quotaSharing: "shared",
    quota: "每席每月 820 亿 Credits。",
    models: "同团队 Standard",
    tools: "同团队 Standard",
    note: "年付 ¥6,948/席（折合 ¥579/月）",
    url: "https://mimo.mi.com/docs/zh-CN/price/token-plan" },

  /* ---- 腾讯云 TokenHub 通用 Token Plan（个人版；Hy Token Plan 另计，见不确定项） ---- */
  { id: "plan-0174", vendor: "腾讯云 TokenHub", plan: "通用 Token Plan Lite", cat: "cloud", region: "cn", priceM: 39, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "month",
    quota: "每订阅月 780 积分。积分 =（缓存 token×缓存系数 + 未命中 token×未命中系数 + 输出 token×输出系数）/ 1,000,000",
    models: "Auto、DeepSeek-V4.1-Flash-1214、DeepSeek-V4.1-Flash-1017、DeepSeek-V4.1-Flash-1017 原厂直供、Hy4、MiniMax-M4-Highspeed、MiniMax-M4、MiniMax-M3.1-Flash、MiniMax-M3、GLM-5.4、GLM-5.3、GLM-5.3-Flash、GLM-5.2、Kimi K3.1 Pro、Kimi K2.7 Code、Kimi K3、MiMo-V2.6-Flash、Step 5、DeepSeek-V4-Pro 正式版 原厂直供",
    tools: "TokenHub API；与 Hy Token Plan 可各持 1 份，共用 API Key，按 Model ID 扣对应套餐",
    note: "2026-08-31 起由 token 额度改为积分。DeepSeek 原厂直供有峰谷：高峰为北京时间 9:00–12:00 与 14:00–18:00，空闲为高峰的一半。只支持升级。Hy4.1 flash 的调用 ID 为 hy4-flash。Kimi K2.7 Code 将于 2027-01-07 下线。DeepSeek 原厂直供服务不享受 TokenHub 的 SLA 保障。",
    url: "https://cloud.tencent.com/document/product/1823/130060", modelIncludes: ["Hy4.1 flash","DeepSeek-V4-Pro 0813","Kimi K2.8 Preview"] },
  { id: "plan-0175", fieldRefs: {"models":"plan-0174","tools":"plan-0174"}, vendor: "腾讯云 TokenHub", plan: "通用 Token Plan Standard", cat: "cloud", region: "cn", priceM: 99, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "month",
    quota: "每订阅月 1980 积分",
    models: "同 Lite 档",
    tools: "同 Lite 档",
    note: "额度用尽不扣其他资源包或余额，等下个订阅月恢复。Hy4.1 flash 的调用 ID 为 hy4-flash。Kimi K2.7 Code 将于 2027-01-07 下线。DeepSeek 原厂直供服务不享受 TokenHub 的 SLA 保障。",
    url: "https://cloud.tencent.com/document/product/1823/130060" },
  { id: "plan-0176", fieldRefs: {"models":"plan-0174","tools":"plan-0174"}, vendor: "腾讯云 TokenHub", plan: "通用 Token Plan Pro", cat: "cloud", region: "cn", priceM: 299, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "month",
    quota: "每订阅月 5980 积分",
    models: "同 Lite 档",
    tools: "同 Lite 档",
    note: "适用 Lite 档的使用规则。Hy4.1 flash 的调用 ID 为 hy4-flash。Kimi K2.7 Code 将于 2027-01-07 下线。DeepSeek 原厂直供服务不享受 TokenHub 的 SLA 保障。",
    url: "https://cloud.tencent.com/document/product/1823/130060" },
  { id: "plan-0177", fieldRefs: {"models":"plan-0174","tools":"plan-0174"}, vendor: "腾讯云 TokenHub", plan: "通用 Token Plan Max", cat: "cloud", region: "cn", priceM: 599, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "month",
    quota: "每订阅月 11980 积分",
    models: "同 Lite 档",
    tools: "同 Lite 档",
    note: "适用 Lite 档的使用规则。Hy4.1 flash 的调用 ID 为 hy4-flash。Kimi K2.7 Code 将于 2027-01-07 下线。DeepSeek 原厂直供服务不享受 TokenHub 的 SLA 保障。",
    url: "https://cloud.tencent.com/document/product/1823/130060" },

  /* ---- 百度千帆 Token Plan 个人版（积分系数未公布，不进额度深度表） ---- */
  { id: "plan-0178", vendor: "百度千帆", plan: "Token Plan Mini", cat: "cloud", region: "cn", priceM: 9.9, priceY: null, cur: "CNY", seat: false,
    quota: "1,400 积分/月",
    models: "GLM、DeepSeek、Kimi 等主流国产模型（页面未列完整模型 ID）",
    tools: "Cursor、Windsurf、Cline 等；兼容 OpenAI 与 Anthropic 协议",
    note: "目录月价仍为 ¥9.9。活动二的积分制新客首购五折至 2027-01-14 23:59，Mini 首购价 ¥4.9。活动三的 ¥4.9 尝鲜及额外 1,000 次百度 AI 搜索限 2026-12-31 23:59 前下单，套餐须在 2027-01-31 前失效。产品页仍展示尝鲜优惠，未确认赠送搜索延期。",
    url: "https://cloud.baidu.com/product/qianfan_home/token_plan_personal.html" },
  { id: "plan-0179", fieldRefs: {"models":"plan-0178","tools":"plan-0178"}, vendor: "百度千帆", plan: "Token Plan Lite", cat: "cloud", region: "cn", priceM: 39, priceY: null, cur: "CNY", seat: false,
    quota: "11,500 积分/月，或 Token 制每月 4,200 万 Tokens。",
    models: "同 Mini 档",
    tools: "同 Mini 档",
    note: "目录月价仍为 ¥39。2026-12-29 产品页仍展示首月 ¥19.9。官方文档活动二写积分制新客首购五折至 2027-01-14 23:59，Lite 首购 ¥19.9。符合条件的老客首次续费 ¥39，可续费套餐失效日期在 2028-12-31 23:59 之前。",
    url: "https://cloud.baidu.com/product/qianfan_home/token_plan_personal.html" },
  { id: "plan-0180", fieldRefs: {"models":"plan-0178","tools":"plan-0178"}, vendor: "百度千帆", plan: "Token Plan Pro", cat: "cloud", region: "cn", priceM: 200, priceY: null, cur: "CNY", seat: false,
    quota: "45,000 积分/月",
    models: "同 Mini 档",
    tools: "同 Mini 档",
    note: "目录月价仍为 ¥200。2026-12-29 产品页仍展示首月 ¥99.9。官方文档活动二写积分制新客首购五折至 2027-01-14 23:59，Pro 首购 ¥99.9，首月加赠 4,500 积分。符合条件的老客首次续费 ¥139.9，可续费套餐失效日期在 2028-12-31 23:59 之前。",
    url: "https://cloud.baidu.com/product/qianfan_home/token_plan_personal.html" },
  { id: "plan-0181", fieldRefs: {"models":"plan-0178","tools":"plan-0178"}, vendor: "百度千帆", plan: "Token Plan Max", cat: "cloud", region: "cn", priceM: 600, priceY: null, cur: "CNY", seat: false,
    quota: "165,000 积分/月",
    models: "同 Mini 档",
    tools: "同 Mini 档",
    note: "目录月价仍为 ¥600。2026-12-29 产品页仍展示首月 ¥299.9。官方文档活动二写积分制新客首购五折至 2027-01-14 23:59，Max 首购 ¥299.9，首月加赠 19,800 积分。符合条件的老客首次续费 ¥459.9，可续费套餐失效日期在 2028-12-31 23:59 之前。",
    url: "https://cloud.baidu.com/product/qianfan_home/token_plan_personal.html" },
  { id: "plan-0272", vendor: "百度千帆", plan: "Token Plan Standard", cat: "cloud", region: "cn", priceM: 100, priceY: null, cur: "CNY", seat: false,
    quota: "每月 22,000 积分，仅提供积分制。",
    models: "GLM、DeepSeek、Kimi 等主流国产模型（页面未列完整模型 ID）",
    tools: "Cursor、Windsurf、Cline 等；兼容 OpenAI 与 Anthropic 协议",
    note: "目录月价仍为 ¥100。2026-12-29 产品页仍展示首月 ¥49.9，并显示 23,760 积分。官方文档活动二写积分制新客首购五折至 2027-01-14 23:59，Standard 首购 ¥49.9，首月加赠 1,760 积分。符合条件的老客首次续费 ¥69.9，可续费套餐失效日期在 2028-12-31 23:59 之前。仅限交互式编程和智能体工具。",
    url: "https://cloud.baidu.com/product/qianfan_home/token_plan_personal.html" },

  /* ---- 七牛云企业 Token Plan（基准公式已公布，逐模型额外倍率在订阅页，不进额度深度表） ---- */
  { id: "plan-0182", vendor: "七牛云", plan: "企业 Token Plan S", cat: "team", region: "cn", priceM: 2999, priceY: null, cur: "CNY", seat: false,
    quota: "约 10.7 亿积分/月，约 2.47 亿积分/周。基准：0.004 元/K tokens 对应 1 倍积分；系数 = 模型刊例价 ÷ 0.004",
    models: "DeepSeek-V4.1-Flash、DeepSeek-V4-Pro、Kimi-K3、Kimi-K2.7-Code、GLM-5.3、GLM-5.3-Flash、MiniMax-M3、MiniMax-M2.7 等 17 个",
    tools: "一个订阅 API Key；Completions、Responses、Messages",
    note: "原价 ¥2,999/月，企业认证优惠价 ¥1,999/月。未用完不结转。闲时 18:00–次日 08:00 对 DeepSeek-V4 系列与 GLM-5.3 按 ×0.3。部分模型另有额外倍率，只在订阅页标注",
    url: "https://www.qiniu.com/ai/plan" },
  { id: "plan-0183", fieldRefs: {"models":"plan-0182","tools":"plan-0182"}, vendor: "七牛云", plan: "企业 Token Plan M", cat: "team", region: "cn", priceM: 4999, priceY: null, cur: "CNY", seat: false,
    quota: "约 20.8 亿积分/月，约 4.81 亿积分/周",
    models: "同 S 档",
    tools: "同 S 档",
    note: "成交价 ¥4,999（划线原价 ¥8,332，6 折）",
    url: "https://www.qiniu.com/ai/plan" },
  { id: "plan-0184", fieldRefs: {"models":"plan-0182","tools":"plan-0182"}, vendor: "七牛云", plan: "企业 Token Plan B", cat: "team", region: "cn", priceM: 9999, priceY: null, cur: "CNY", seat: false,
    quota: "约 50.0 亿积分/月，约 11.54 亿积分/周",
    models: "同 S 档",
    tools: "同 S 档",
    note: "成交价 ¥9,999（划线原价 ¥19,998，5 折）。包年最低约 4 折，年付金额以购买页为准",
    url: "https://www.qiniu.com/ai/plan" },

  /* ---- 阿里云 Qoder CN（原通义灵码，2026-05-20 更名） ---- */
  { id: "plan-0185", vendor: "阿里云 Qoder CN（原通义灵码）", plan: "个人体验版（Free）", cat: "tool", region: "cn", priceM: 0, priceY: 0, cur: "CNY", seat: false,
    quota: "有限的体验额度，含为期 2 周的试用及 300 Credits",
    models: "GLM、DeepSeek、Kimi、MiniMax 等国内主流模型（模型选择器切换）",
    tools: "Qoder CN IDE、JetBrains/VS Code 插件、Qoder CN CLI、Repowiki、Quest、Subagent",
    note: "2026-05-20 起引入 Credits 机制；退款仅限订阅 24 小时内且未使用 Credits",
    url: "https://help.aliyun.com/zh/lingma/product-overview/billing-description" },
  { id: "plan-0186", vendor: "阿里云 Qoder CN（原通义灵码）", plan: "个人专业版（Pro）", cat: "tool", region: "cn", priceM: 59, priceY: 53.1, cur: "CNY", seat: false,
    quota: "2,000 Credits / 月",
    models: "GLM-5.3/5.3-Flash、DeepSeek-V4-Pro/Flash、Kimi-K3、K2.7-Code、MiniMax-M3、Qwen3.8-Max 等（Auto 档夜间峰谷折扣）",
    tools: "Qoder CN IDE/插件/CLI、QoderWork CN、Cloud Agents CN（全家桶共享 Credits）",
    note: "年付 ¥637.2，约 ¥53.1/月（官网价格页）；加量包 ¥0.04/Credit",
    url: "https://help.aliyun.com/zh/lingma/product-overview/billing-description" },
  { id: "plan-0187", fieldRefs: {"models":"plan-0186"}, vendor: "阿里云 Qoder CN（原通义灵码）", plan: "个人高级版（Pro+）", cat: "tool", region: "cn", priceM: 169, priceY: 152.1, cur: "CNY", seat: false,
    quota: "6,000 Credits / 月",
    models: "同 Pro 档",
    tools: "Qoder CN 全家桶（IDE/CLI/Work/Wake/Mobile 共享 Credits）",
    note: "年付 ¥1,825.2，约 ¥152.1/月（官网价格页）；含 QoderWork CN、写作/幻灯片/设计工作台",
    url: "https://help.aliyun.com/zh/lingma/product-overview/billing-description" },

  /* ---- 腾讯云 CodeBuddy / WorkBuddy ---- */
  { id: "plan-0188", vendor: "腾讯云 CodeBuddy", plan: "体验版（个人免费）", cat: "tool", region: "cn", priceM: 0, priceY: 0, cur: "CNY", seat: false,
    quota: "500 积分/月；代码补全 5,000 次/月（限时无限次）",
    models: "Hy4 preview、Hy3、GLM-5.3、Kimi-K3、MiniMax-M3、DeepSeek-V4 系列、Auto（快速/均衡/极致）",
    tools: "CodeBuddy IDE、CodeBuddy Code CLI、WorkBuddy（两客户端共享积分池）",
    note: "2026-09-30 按 codebuddy.cn 定价页核对：体验版是持续免费档，不是一次性新人赠送。产品站仍是 copilot.tencent.com",
    url: "https://www.codebuddy.cn/pricing/" },
  { id: "plan-0189", fieldRefs: {"models":"plan-0188","tools":"plan-0188"}, vendor: "腾讯云 CodeBuddy", plan: "标准版（个人）", cat: "tool", region: "cn", priceM: 99, priceY: 56, annualTotal: 672, cur: "CNY", seat: false,
    autoRenewMonthly: 70,
    quota: "4,000 积分/月（基础 2,000+加赠 2,000）；每月签到另送约 3,000 积分",
    models: "同体验档",
    tools: "同体验档",
    note: "连续包月 7 折 ¥70；连续包年 ¥672/年（约 ¥56/月）",
    url: "https://copilot.tencent.com" },
  { id: "plan-0190", fieldRefs: {"models":"plan-0188","tools":"plan-0188"}, vendor: "腾讯云 CodeBuddy", plan: "高级版（个人）", cat: "tool", region: "cn", priceM: 199, priceY: 112, annualTotal: 1344, cur: "CNY", seat: false,
    autoRenewMonthly: 140,
    quota: "9,000 积分/月（基础 4,000+加赠 5,000）；每月签到另送约 3,000 积分",
    models: "同体验档",
    tools: "同体验档",
    note: "连续包月 7 折 ¥140；连续包年 ¥1,344/年（约 ¥112/月）",
    url: "https://copilot.tencent.com" },
  { id: "plan-0191", fieldRefs: {"models":"plan-0188","tools":"plan-0188"}, vendor: "腾讯云 CodeBuddy", plan: "旗舰版（个人）", cat: "tool", region: "cn", priceM: 999, priceY: 560, annualTotal: 6720, cur: "CNY", seat: false,
    autoRenewMonthly: 700,
    quota: "50,000 积分/月（基础 20,000+加赠 30,000）；每月签到另送约 3,000 积分",
    models: "同体验档",
    tools: "同体验档",
    note: "连续包月 7 折 ¥700；连续包年 ¥6,720/年（约 ¥560/月）",
    url: "https://copilot.tencent.com" },

  /* ---- 字节跳动 Trae ---- */
  { id: "plan-0192", vendor: "字节跳动 Trae（国内版）", plan: "Trae Free", cat: "tool", region: "cn", priceM: 0, priceY: 0, cur: "CNY", seat: false,
    quota: "500 积分/月；云端任务并发 2 个",
    models: "GLM、Seed-2.1-Turbo/Seed-Code（Free 5 折）、DeepSeek-Flash/Pro（闲时 5 折）等",
    tools: "Trae CN IDE、TraeWork（原 SOLO 模式）",
    note: "会员签到多得 1,550 积分",
    url: "https://www.trae.cn/pricing" },
  { id: "plan-0193", vendor: "字节跳动 Trae（国内版）", plan: "会员 Lite", cat: "tool", region: "cn", priceM: 49, priceY: null, cur: "CNY", seat: false,
    quota: "2,000 积分/月；云端任务并发 2 个",
    models: "GLM-5.3（会员 5 折）、DeepSeek-V4-Flash、Kimi-K3、MiniMax-M3、Qwen3.8-Max 等（模型积分倍率 0.03x–1.83x）",
    tools: "Trae CN IDE、TraeWork",
    note: "首月低至 ¥39；积分月结清零；加量包 ¥0.05/积分",
    url: "https://www.trae.cn/pricing" },
  { id: "plan-0194", fieldRefs: {"models":"plan-0193","tools":"plan-0193"}, vendor: "字节跳动 Trae（国内版）", plan: "会员 Pro", cat: "tool", region: "cn", priceM: 99, priceY: null, cur: "CNY", seat: false,
    quota: "4,000 积分/月；云端任务并发 10 个",
    models: "同 Lite 档",
    tools: "同 Lite 档",
    note: "首月低至 ¥69；高峰期优先响应",
    url: "https://www.trae.cn/pricing" },
  { id: "plan-0195", fieldRefs: {"models":"plan-0193","tools":"plan-0193"}, vendor: "字节跳动 Trae（国内版）", plan: "会员 Pro+", cat: "tool", region: "cn", priceM: 239, priceY: null, cur: "CNY", seat: false,
    autoRenewMonthly: 219,
    quota: "12,000 积分/月；云端任务并发 10 个",
    models: "同 Lite 档",
    tools: "同 Lite 档",
    note: "连续包月 ¥219/月；单月购买 ¥239，到期不续订。",
    url: "https://www.trae.cn/pricing" },
  { id: "plan-0196", fieldRefs: {"models":"plan-0193","tools":"plan-0193"}, vendor: "字节跳动 Trae（国内版）", plan: "会员 Ultra", cat: "tool", region: "cn", priceM: 699, priceY: null, cur: "CNY", seat: false,
    autoRenewMonthly: 629,
    quota: "40,000 积分/月；云端任务并发 20 个",
    models: "同 Lite 档；新模型优先使用",
    tools: "同 Lite 档",
    note: "连续包月 ¥629/月；单月购买 ¥699，到期不续订。",
    url: "https://www.trae.cn/pricing" },
  { id: "plan-0197", vendor: "字节跳动 Trae（国际版）", plan: "Trae Pro", cat: "tool", region: "intl", priceM: 20, priceY: 16.67, cur: "USD", seat: false, singleMonthPrice: null,
    autoRenewMonthly: 20,
    quota: "每月含 $20 基础用量，自动补全不限次，最多并发 10 个云端任务。",
    models: "Auto 及当前套餐可用模型，官网未逐一列明版本。",
    tools: "Trae IDE（TraeCode）、TraeWork",
    note: "连续包月自动续费。年付按官网折月价展示，全年实付未单列。",
    url: "https://www.trae.ai/pricing" },
  { id: "plan-0266", vendor: "字节跳动 Trae（国际版）", plan: "Trae Free", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    quota: "一次性试用额度，不按月重置。每月 5,000 次自动补全，最多并发 2 个云端任务。",
    models: "仅 Auto 模式",
    tools: "Trae IDE（TraeCode）、TraeWork",
    note: "限标准队列，不能指定付费档模型。",
    url: "https://www.trae.ai/pricing" },
  { id: "plan-0267", vendor: "字节跳动 Trae（国际版）", plan: "Trae Pro+", cat: "tool", region: "intl", priceM: 60, priceY: 50, autoRenewMonthly: 60, cur: "USD", seat: false,
    quota: "每月含 $60 基础用量，自动补全不限次，最多并发 15 个云端任务。",
    models: "Auto 及当前套餐可用模型，官网未逐一列明版本。",
    tools: "Trae IDE（TraeCode）、TraeWork",
    note: "连续包月自动续费。年付按官网折月价展示，全年实付未单列。",
    url: "https://www.trae.ai/pricing" },
  { id: "plan-0268", vendor: "字节跳动 Trae（国际版）", plan: "Trae Ultra", cat: "tool", region: "intl", priceM: 200, priceY: 166.67, autoRenewMonthly: 200, cur: "USD", seat: false,
    quota: "每月含 $200 基础用量，自动补全不限次，最多并发 20 个云端任务。",
    models: "Auto 及当前套餐可用模型，官网未逐一列明版本。",
    tools: "Trae IDE（TraeCode）、TraeWork",
    note: "连续包月自动续费。年付按官网折月价展示，全年实付未单列。含新模型抢先体验。",
    url: "https://www.trae.ai/pricing" },

  /* ---- 百度 ---- */
  { id: "plan-0198", vendor: "百度 DuMate", plan: "免费版", cat: "tool", region: "cn", priceM: 0, priceY: 0, cur: "CNY", seat: false,
    quota: "限时每日登录赠 1,000 积分（活动截止未公布）；免费高峰可能受限。",
    models: "ERNIE 5.1、ERNIE 4.5 Turbo、X1 系列、DeepSeek-V4-Pro、GLM-5.3、Kimi-K2.6",
    tools: "DuMate PC 客户端（v1.0.49+）、本地 Agent",
    note: "任务级积分锚点：简单对话 5–20、读 PDF 约 80、PPT 大纲约 120；每百万 tokens 约 500–2,000 积分",
    url: "https://www.dumate.cn/" },
  { id: "plan-0199", fieldRefs: {"models":"plan-0198","tools":"plan-0198"}, vendor: "百度 DuMate", plan: "Pro", cat: "tool", region: "cn", priceM: 59, priceY: null, cur: "CNY", seat: false,
    quota: "25,000 积分/月；另有限时每日登录赠 1,000 积分（截止未公布）。",
    models: "同免费版",
    tools: "同免费版",
    note: "首月 ¥9.9；加量包 ¥10 / 5,000 积分",
    url: "https://www.dumate.cn/" },
  { id: "plan-0200", fieldRefs: {"models":"plan-0198","tools":"plan-0198"}, vendor: "百度 DuMate", plan: "Max", cat: "tool", region: "cn", priceM: 129, priceY: null, cur: "CNY", seat: false,
    quota: "100,000 积分/月；另有限时每日登录赠 1,000 积分（截止未公布）。",
    models: "同免费版",
    tools: "同免费版",
    note: "首月 ¥69；加量包 ¥10 / 5,000 积分。计费细则见 cloud.baidu.com/doc/Dumate",
    url: "https://www.dumate.cn/" },
  { id: "plan-0201", vendor: "百度文心快码 Comate", plan: "个人标准版", cat: "tool", region: "cn", priceM: 0, priceY: 0, cur: "CNY", seat: false,
    quota: "智能补全免费，首次赠 5,000 积分，7 天有效。",
    models: "文心大模型系列",
    tools: "VS Code/JetBrains 插件、Comate Zulu、Comate AI IDE",
    note: "付费会员另有积分月池，个人积分增量包单独购买。",
    url: "https://cloud.baidu.com/doc/COMATE/s/rlnvnio4a" },
  { id: "plan-0259", vendor: "百度文心快码 Comate", plan: "个人专业版", cat: "tool", region: "cn", priceM: 70, priceY: 70, annualTotal: 840, cur: "CNY", seat: false,
    quota: "每月 25,000 积分，用尽后自动切换 Auto-Free，每小时 150k tokens。",
    models: "具体模型清单未核实",
    tools: "VS Code/JetBrains 插件、Comate Zulu、Comate AI IDE",
    note: "季付 ¥210。增量包另计。",
    url: "https://cloud.baidu.com/doc/COMATE/s/rlnvnio4a" },
  { id: "plan-0260", vendor: "百度文心快码 Comate", plan: "个人旗舰版", cat: "tool", region: "cn", priceM: 280, priceY: 280, annualTotal: 3360, cur: "CNY", seat: false,
    quota: "每月 100,000 积分，用尽后自动切换 Auto-Free，每小时 500k tokens。",
    models: "具体模型清单未核实",
    tools: "VS Code/JetBrains 插件、Comate Zulu、Comate AI IDE",
    note: "季付 ¥840。增量包另计。",
    url: "https://cloud.baidu.com/doc/COMATE/s/rlnvnio4a" },
  { id: "plan-0261", vendor: "百度文心快码 Comate", plan: "企业专业版", cat: "team", region: "cn", priceM: 150, priceY: 125, annualTotal: 1500, cur: "CNY", seat: true,
    quota: "每人每月 ¥72 智能体请求券，用尽后切换 Auto-Free。",
    models: "具体模型清单未核实",
    tools: "VS Code/JetBrains 插件、Comate Zulu、Comate AI IDE",
    note: "1 人起购，每人季付 ¥450。增量包另计。",
    url: "https://cloud.baidu.com/doc/COMATE/s/rlnvnio4a" },
  { id: "plan-0262", vendor: "百度文心快码 Comate", plan: "企业旗舰版", cat: "team", region: "cn", priceM: 358, priceY: 333.17, annualTotal: 3998, cur: "CNY", seat: true,
    quota: "每人每月 ¥283 智能体请求券，用尽后切换 Auto-Free。",
    models: "具体模型清单未核实",
    tools: "VS Code/JetBrains 插件、Comate Zulu、Comate AI IDE",
    note: "1 人起购，每人季付 ¥1,074。增量包另计。",
    url: "https://cloud.baidu.com/doc/COMATE/s/rlnvnio4a" },
  { id: "plan-0263", vendor: "百度文心快码 Comate", plan: "企业专属版", cat: "team", region: "cn", priceM: null, priceY: 208.33, annualTotal: 2500, cur: "CNY", seat: true,
    quota: "每人每月 ¥72 智能体请求券，支持模型私有化部署。",
    models: "具体模型清单未核实",
    tools: "VS Code/JetBrains 插件、Comate Zulu、Comate AI IDE",
    note: "仅列年付，100 人起购。增量包另计。",
    url: "https://cloud.baidu.com/doc/COMATE/s/rlnvnio4a" },

  /* ---- 腾讯云 LKEAP Coding Plan（API 套餐） ---- */
  { id: "plan-0202", vendor: "腾讯云（LKEAP 知识引擎）", plan: "腾讯云 Coding Plan Lite", cat: "cloud", region: "cn", priceM: 40, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "5h",
    quota: "每 5 小时：最多约 1,200 次请求；每周：最多约 9,000 次请求；每订阅月：最多约 18,000 次请求",
    models: "官方文档仍列 HY 2.0 Instruct、tc-code-latest（Auto）、GLM-5、kimi-k2.5、MiniMax-M2.5；额度对照已改用 Hy3 / Hy4-preview（HY2 不再作为对照模型）",
    tools: "CodeBuddy Code、OpenClaw、Claude Code、Cursor（api.lkeap.cloud.tencent.com/coding 接入）",
    note: "腾讯官方 Coding Plan 文档公开目录价；仅供个人在支持编程工具中使用，严禁非交互式自建 API 调用；实际库存及活动以下单页为准。",
    url: "https://cloud.tencent.com/document/product/1823/130092" },
  { id: "plan-0203", fieldRefs: {"models":"plan-0202","tools":"plan-0202"}, vendor: "腾讯云（LKEAP 知识引擎）", plan: "腾讯云 Coding Plan Pro", cat: "cloud", region: "cn", priceM: 200, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "5h",
    quota: "每 5 小时：最多约 6,000 次请求；每周：最多约 45,000 次请求；每订阅月：最多约 90,000 次请求",
    models: "同 Lite 档",
    tools: "同 Lite 档",
    note: "腾讯官方 Coding Plan 文档公开目录价；仅供个人在支持编程工具中使用，严禁非交互式自建 API 调用；实际库存及活动以下单页为准。",
    url: "https://cloud.tencent.com/document/product/1823/130092" },

  /* ---- 阿里云百炼套餐 ---- */
  { id: "plan-0204", vendor: "阿里云百炼", plan: "Token Plan 个人版 Lite", cat: "cloud", region: "cn", priceM: 39, priceY: null, cur: "CNY", seat: false,
    quota: "20,000 Credits/订阅月，1–2 个并发 Agent。",
    models: "Auto、Qwen4-Max、Qwen4-35B-A3B、DeepSeek-V4-Pro-0813、DeepSeek-V4-Flash-0731、Qwen3.8-Max、Qwen3.8-Flash、DeepSeek-V4.1-Flash、DeepSeek-V4.1-Flash-1017、DeepSeek-V4.1-Flash-1214、DeepSeek-V4-Pro、GLM-5.4、GLM-5.3、Qwen-Image-3.5 等，另含图像、语音和视频模型。",
    tools: "Claude Code、Cursor、Qwen Code、Codex、Qoder、Qoder CN、OpenClaw、OpenCode、DeepSeek Harness（DSH）、WorkBuddy；Pi（使用订阅 Key）",
    note: "原 19.5 元新客价仅限同一用户全部账号均未购买过个人版。官方列明的有效期截至北京时间 2027-01-01 零点，未确认续期。个人版加油包每个 100 元含 20,000 Credits，有效期一个月，最多同时持有 5 个。2026-12-15 起可使用 deepseek-v4.1-flash-1214。限时用量优惠按 Credits 抵扣。周一至周五 9:00–12:00、14:00–18:00（UTC+8）为高峰，其余时间为空闲时段。周末（含调休补班）和中国法定节假日全天空闲。空闲时段调用 deepseek-v4-pro-0813、deepseek-v4-flash-0731、deepseek-v4.1-flash-1214、deepseek-v4.1-flash-1017、deepseek-v4.1-flash 享五折。每晚 22:00 至次日 08:00 调用 qwen3.8-max、qwen3.8-flash 另享限时四折，原文未单列夜间时区。2026-12-17 起可选 Qwen4-35B-A3B，支持推理、视觉理解和文本生成。每个账号可用 1 个主 API Key 和最多 4 个副 API Key，共用订阅 Credits。仅副密钥可删除。 12 月 30 日起，可用套餐专属 API Key 调用 qwen-image-3.5 文生图或图生图。按实际输出图片数量计量，用量以控制台为准。",
    url: "https://help.aliyun.com/zh/model-studio/token-plan-overview", modelIncludes: ["Qwen4-Max","Qwen4-35B-A3B","DeepSeek-V4-Pro-0813","DeepSeek-V4-Flash-0731","Qwen3.8-Max","Qwen3.8-Flash","DeepSeek-V4.1-Flash","DeepSeek-V4.1-Flash-1017","DeepSeek-V4.1-Flash-1214","DeepSeek-V4-Pro","GLM-5.4","GLM-5.3","Qwen-Image-3.5"] },
  { id: "plan-0205", fieldRefs: {"models":"plan-0204","tools":"plan-0204"}, vendor: "阿里云百炼", plan: "Token Plan 个人版 Essential", cat: "cloud", region: "cn", priceM: 79, priceY: null, cur: "CNY", seat: false,
    quota: "45,000 Credits/订阅月，2–3 个并发 Agent。",
    models: "同 Lite 档",
    tools: "同 Lite 档",
    note: "原 39.5 元新客价仅限同一用户全部账号均未购买过个人版。官方列明的有效期截至北京时间 2027-01-01 零点，未确认续期。个人版加油包每个 100 元含 20,000 Credits，有效期一个月，最多同时持有 5 个。2026-12-15 起可使用 deepseek-v4.1-flash-1214。限时用量优惠按 Credits 抵扣。周一至周五 9:00–12:00、14:00–18:00（UTC+8）为高峰，其余时间为空闲时段。周末（含调休补班）和中国法定节假日全天空闲。空闲时段调用 deepseek-v4-pro-0813、deepseek-v4-flash-0731、deepseek-v4.1-flash-1214、deepseek-v4.1-flash-1017、deepseek-v4.1-flash 享五折。每晚 22:00 至次日 08:00 调用 qwen3.8-max、qwen3.8-flash 另享限时四折，原文未单列夜间时区。2026-12-17 起可选 Qwen4-35B-A3B，支持推理、视觉理解和文本生成。每个账号可用 1 个主 API Key 和最多 4 个副 API Key，共用订阅 Credits。仅副密钥可删除。 12 月 30 日起，可用套餐专属 API Key 调用 qwen-image-3.5 文生图或图生图。按实际输出图片数量计量，用量以控制台为准。",
    url: "https://help.aliyun.com/zh/model-studio/token-plan-overview" },
  { id: "plan-0206", fieldRefs: {"models":"plan-0204","tools":"plan-0204"}, vendor: "阿里云百炼", plan: "Token Plan 个人版 Standard", cat: "cloud", region: "cn", priceM: 139, priceY: null, cur: "CNY", seat: false,
    quota: "80,000 Credits/订阅月，3–4 个并发 Agent。",
    models: "同 Lite 档",
    tools: "同 Lite 档",
    note: "附赠 Harness 权益。个人版加油包每个 100 元含 20,000 Credits，有效期一个月，最多同时持有 5 个。2026-12-15 起可使用 deepseek-v4.1-flash-1214。限时用量优惠按 Credits 抵扣。周一至周五 9:00–12:00、14:00–18:00（UTC+8）为高峰，其余时间为空闲时段。周末（含调休补班）和中国法定节假日全天空闲。空闲时段调用 deepseek-v4-pro-0813、deepseek-v4-flash-0731、deepseek-v4.1-flash-1214、deepseek-v4.1-flash-1017、deepseek-v4.1-flash 享五折。每晚 22:00 至次日 08:00 调用 qwen3.8-max、qwen3.8-flash 另享限时四折，原文未单列夜间时区。2026-12-17 起可选 Qwen4-35B-A3B，支持推理、视觉理解和文本生成。每个账号可用 1 个主 API Key 和最多 4 个副 API Key，共用订阅 Credits。仅副密钥可删除。 12 月 30 日起，可用套餐专属 API Key 调用 qwen-image-3.5 文生图或图生图。按实际输出图片数量计量，用量以控制台为准。",
    url: "https://help.aliyun.com/zh/model-studio/token-plan-overview" },
  { id: "plan-0207", fieldRefs: {"models":"plan-0204","tools":"plan-0204"}, vendor: "阿里云百炼", plan: "Token Plan 个人版 Pro", cat: "cloud", region: "cn", priceM: 312, priceY: null, cur: "CNY", seat: false,
    quota: "200,000 Credits/订阅月，6–8 个并发 Agent。",
    models: "同 Lite 档",
    tools: "同 Lite 档",
    note: "附赠 Harness 权益。个人版加油包每个 100 元含 20,000 Credits，有效期一个月，最多同时持有 5 个。2026-12-15 起可使用 deepseek-v4.1-flash-1214。限时用量优惠按 Credits 抵扣。周一至周五 9:00–12:00、14:00–18:00（UTC+8）为高峰，其余时间为空闲时段。周末（含调休补班）和中国法定节假日全天空闲。空闲时段调用 deepseek-v4-pro-0813、deepseek-v4-flash-0731、deepseek-v4.1-flash-1214、deepseek-v4.1-flash-1017、deepseek-v4.1-flash 享五折。每晚 22:00 至次日 08:00 调用 qwen3.8-max、qwen3.8-flash 另享限时四折，原文未单列夜间时区。2026-12-17 起可选 Qwen4-35B-A3B，支持推理、视觉理解和文本生成。每个账号可用 1 个主 API Key 和最多 4 个副 API Key，共用订阅 Credits。仅副密钥可删除。 12 月 30 日起，可用套餐专属 API Key 调用 qwen-image-3.5 文生图或图生图。按实际输出图片数量计量，用量以控制台为准。",
    url: "https://help.aliyun.com/zh/model-studio/token-plan-overview" },
  { id: "plan-0208", fieldRefs: {"models":"plan-0207","tools":"plan-0207"}, vendor: "阿里云百炼", plan: "Token Plan 团队版（标准座席）", cat: "cloud", region: "cn", priceM: 150, priceY: null, cur: "CNY", seat: true,
    quota: "标准座席 ¥150/月含 25,000 Credits，高级 ¥550 含 100,000，尊享 ¥1,298 含 250,000。",
    models: "Auto、Qwen4-Max、Qwen4-35B-A3B、Qwen3.8-Max、Qwen3.8-Flash、DeepSeek-V4-Pro-0813、DeepSeek-V4-Flash-0731、DeepSeek-V4.1-Flash、DeepSeek-V4.1-Flash-1017、DeepSeek-V4.1-Flash-1214、GLM-5.4、Kimi K3.1 Pro、Qwen-Image-3.5 等，文本、图像、视频、语音统一抵扣 Credits。",
    tools: "同个人版",
    note: "按席位按月计费，支持团队分配与回收席位。个人版和团队版的可选模型不同。2026-12-15 起团队版也可使用 deepseek-v4.1-flash-1214。限时用量优惠按 Credits 抵扣。周一至周五 9:00–12:00、14:00–18:00（UTC+8）为高峰，其余时间为空闲时段。周末（含调休补班）和中国法定节假日全天空闲。空闲时段调用 deepseek-v4-pro-0813、deepseek-v4-flash-0731、deepseek-v4.1-flash-1214、deepseek-v4.1-flash-1017、deepseek-v4.1-flash 享五折。2026-12-17 起可选 Qwen4-35B-A3B，支持推理、视觉理解和文本生成。每个席位可用 1 个主 API Key 和最多 4 个副 API Key，仅供该成员本人使用，共用席位 Credits。仅副密钥可删除。 12 月 30 日起，可用套餐专属 API Key 调用 qwen-image-3.5 文生图或图生图。按实际输出图片数量计量，用量以控制台为准。",
    url: "https://help.aliyun.com/zh/model-studio/token-plan-overview", modelIncludes: ["Qwen4-Max","Qwen4-35B-A3B","Qwen3.8-Max","Qwen3.8-Flash","DeepSeek-V4-Pro-0813","DeepSeek-V4-Flash-0731","DeepSeek-V4.1-Flash","DeepSeek-V4.1-Flash-1017","DeepSeek-V4.1-Flash-1214","GLM-5.4","Kimi K3.1 Pro","Qwen-Image-3.5"] },
  { id: "plan-0209", vendor: "阿里云百炼", plan: "Coding Plan Pro（限量抢购）", cat: "cloud", region: "cn", priceM: 200, priceY: null, cur: "CNY", seat: false, availability: "limited",
    windowPeriod: "5h",
    quota: "每 5 小时 6,000 次请求 + 每周 45,000 次 + 每月 90,000 次（按调用次数计，与 token 消耗无关）",
    models: "qwen3.7-plus、qwen3.6-plus、kimi-k2.5、glm-5、MiniMax-M2.5 等",
    tools: "Claude Code、Cursor、Codex、Qwen Code、Cline、OpenCode、Cherry Studio 等（coding.dashscope.aliyuncs.com，OpenAI/Anthropic 兼容）",
    note: "新客首月 ¥39.9，随后 ¥200/月；Lite 已停售；Pro 限量抢购。官方 Token Plan 概述称库存售罄后不再补充，与旧 Coding Plan 页每日 09:30 补货说明冲突，库存及购买资格以控制台为准；两产品独立。",
    url: "https://help.aliyun.com/zh/model-studio/coding-plan" },
  { id: "plan-0274", vendor: "阿里云百炼", plan: "Token Plan 团队版（高级座席）", cat: "cloud", region: "cn", priceM: 550, priceY: null, cur: "CNY", seat: true,
    quota: "每席每月 100,000 Credits。",
    models: "Auto、Qwen4-Max、Qwen4-35B-A3B、Qwen3.8-Max、Qwen3.8-Flash、DeepSeek-V4-Pro-0813、DeepSeek-V4-Flash-0731、DeepSeek-V4.1-Flash、DeepSeek-V4.1-Flash-1017、DeepSeek-V4.1-Flash-1214、GLM-5.4、Kimi K3.1 Pro、Qwen-Image-3.5 等，文本、图像、视频、语音统一抵扣 Credits。",
    tools: "Qwen Code、Claude Code、Qoder、OpenClaw 等。",
    note: "按成员分配和回收席位，个人版与团队版支持的模型不同。加油包另购，跨席位共享，有效期 1 个月。2026-12-17 起可选 Qwen4-35B-A3B，支持推理、视觉理解和文本生成。每个席位可用 1 个主 API Key 和最多 4 个副 API Key，仅供该成员本人使用，共用席位 Credits。仅副密钥可删除。 限时用量优惠按 Credits 抵扣。周一至周五 9:00–12:00、14:00–18:00（UTC+8）为高峰，其余时间为空闲时段。周末（含调休补班）和中国法定节假日全天空闲。空闲时段调用 deepseek-v4-pro-0813、deepseek-v4-flash-0731、deepseek-v4.1-flash-1214、deepseek-v4.1-flash-1017、deepseek-v4.1-flash 享五折。 12 月 30 日起，可用套餐专属 API Key 调用 qwen-image-3.5 文生图或图生图。按实际输出图片数量计量，用量以控制台为准。",
    url: "https://help.aliyun.com/zh/model-studio/token-plan-overview", modelIncludes: ["Qwen4-Max","Qwen4-35B-A3B","Qwen3.8-Max","Qwen3.8-Flash","DeepSeek-V4-Pro-0813","DeepSeek-V4-Flash-0731","DeepSeek-V4.1-Flash","DeepSeek-V4.1-Flash-1017","DeepSeek-V4.1-Flash-1214","GLM-5.4","Kimi K3.1 Pro","Qwen-Image-3.5"] },
  { id: "plan-0275", vendor: "阿里云百炼", plan: "Token Plan 团队版（尊享座席）", cat: "cloud", region: "cn", priceM: 1298, priceY: null, cur: "CNY", seat: true,
    quota: "每席每月 250,000 Credits。",
    models: "Auto、Qwen4-Max、Qwen4-35B-A3B、Qwen3.8-Max、Qwen3.8-Flash、DeepSeek-V4-Pro-0813、DeepSeek-V4-Flash-0731、DeepSeek-V4.1-Flash、DeepSeek-V4.1-Flash-1017、DeepSeek-V4.1-Flash-1214、GLM-5.4、Kimi K3.1 Pro、Qwen-Image-3.5 等，文本、图像、视频、语音统一抵扣 Credits。",
    tools: "Qwen Code、Claude Code、Qoder、OpenClaw 等。",
    note: "按成员分配和回收席位，个人版与团队版支持的模型不同。加油包另购，跨席位共享，有效期 1 个月。2026-12-17 起可选 Qwen4-35B-A3B，支持推理、视觉理解和文本生成。每个席位可用 1 个主 API Key 和最多 4 个副 API Key，仅供该成员本人使用，共用席位 Credits。仅副密钥可删除。 限时用量优惠按 Credits 抵扣。周一至周五 9:00–12:00、14:00–18:00（UTC+8）为高峰，其余时间为空闲时段。周末（含调休补班）和中国法定节假日全天空闲。空闲时段调用 deepseek-v4-pro-0813、deepseek-v4-flash-0731、deepseek-v4.1-flash-1214、deepseek-v4.1-flash-1017、deepseek-v4.1-flash 享五折。 12 月 30 日起，可用套餐专属 API Key 调用 qwen-image-3.5 文生图或图生图。按实际输出图片数量计量，用量以控制台为准。",
    url: "https://help.aliyun.com/zh/model-studio/token-plan-overview", modelIncludes: ["Qwen4-Max","Qwen4-35B-A3B","Qwen3.8-Max","Qwen3.8-Flash","DeepSeek-V4-Pro-0813","DeepSeek-V4-Flash-0731","DeepSeek-V4.1-Flash","DeepSeek-V4.1-Flash-1017","DeepSeek-V4.1-Flash-1214","GLM-5.4","Kimi K3.1 Pro","Qwen-Image-3.5"] },

  /* ---- 火山引擎方舟（字节） ---- */
  { id: "plan-0210", vendor: "火山引擎方舟（字节）", plan: "方舟 Coding Plan Lite", cat: "cloud", region: "cn", priceM: 40, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "5h",
    quota: "5 小时窗口从首次请求起算；每周一 00:00:00 重置周限额；每订阅月第 1 日 00:00:00 重置月限额。具体额度见开通管理页。",
    models: "ark-code-latest（Auto）、Doubao-Seed-Evolving、Doubao-Seed-2.1 Pro、Doubao-Seed-2.1 Lite、Doubao-Seed-2.0 Mini、GLM-5.4、GLM-5.3-Flash、DeepSeek-V4.1 Flash 1214（概览写 deepseek-v4.1-flash 已更新至此版本）、DeepSeek-V4.1 Flash Economy、DeepSeek-V4 Pro、Kimi-K3.1-Pro、Doubao-Embedding-Vision、Kimi K3.2 Flash、Doubao Seed 2.2 Turbo、Coze 2.2 Turbo。不同区域以控制台为准。",
    tools: "Claude Code、OpenCode、OpenClaw、TraeCode、Cline、Cursor、Roo Code、Kilo Code、Codex CLI、Pi、WorkBuddy、ZCode、Hermes Agent、DeepSeek Harness（DSH）",
    note: "2026 年 6 月 8 日至 11 月 8 日活动的前两个月优惠为 ¥9.9，公告列明第三个月起恢复原价。 2026-12-16 概览列出 deepseek-v4.1-flash-1214，并写 deepseek-v4.1-flash 已更新至该版本；仍不列出 Doubao-Seed-Code 与 MiniMax。额度窗口仍是每 5 小时、每周一 00:00:00、每订阅月第 1 日 00:00:00。指定模型活动只改抵扣、不改刷新规则。活动表：glm-5.4 自 2026-11-23 00:00:00 至 2027-01-31 23:59:59，抵扣系数 3.6（8 折）；deepseek-v4.1-flash 自 2026-11-07 至 2027-01-31，11 月 25 日起系数 0.75（在 5 折基础上再 6 折），此前系数 0.875（在 5 折基础上再 7 折），另有长期行系数 1.25（5 折）；deepseek-v4.1-flash-1214 自 2026-12-15 00:00:00 至 2027-01-31 23:59:59 系数 0.75（原系数 2.5 的 3 折），长期行系数 1.25（5 折）；deepseek-v4.1-flash-economy 长期可用量与 Agent Plan 3 折抵扣活动期间相当；kimi-k2.8-preview 长期系数 4.8（6 折）；kimi-k3.1-pro 自 2026-10-24 至 2027-01-31 为 5 折，可用量为原用量的 200%。概览的进行中活动未列 minimax-m4。月价未改。 Kimi K3 旧版于北京时间 2026-11-25 14:00 下线，现行概览已移除，K3.1 Pro 仍在列。北京时间 2026-12-22 10:00 起，即使已购买，未用过 GLM-5.3 也无法开用。原使用者请在 2027-01-05 14:00 下线前测试并迁移至 GLM-5.4。此次下线不涉及 GLM-5.3-Flash。北京时间 2026-12-23 10:00 起，未用过 Kimi K2.8 Preview 或 DeepSeek V4 Flash 的用户不能再开用相应模型。两款模型将于 2027-01-06 14:00 停服，原用户请分别迁至 Kimi K3.1 Pro 和 DeepSeek V4.1 Flash。 2026-12-23 起可配置 kimi-k3.2-flash、doubao-seed-2.2-turbo 和 coze-2.2-turbo。 DeepSeek V4.1 Flash Economy 保留独立调用 ID，概览注明已更新至 1214 版本。 2026-12-28 活动表：kimi-k3.2-flash 自 2026-12-23 00:00:00 至 2027-01-05 23:59:59，Coding Plan 可用量与 Agent Plan 75 折活动期间相当。",
    url: "https://docs.volcengine.com/docs/ark/coding-plan-personal-universal-promotion?lang=zh" },
  { id: "plan-0211", fieldRefs: {"models":"plan-0210","tools":"plan-0210"}, vendor: "火山引擎方舟（字节）", plan: "方舟 Coding Plan Pro", cat: "cloud", region: "cn", priceM: 200, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "5h",
    quota: "5 小时窗口从首次请求起算；每周一 00:00:00 重置周限额；每订阅月第 1 日 00:00:00 重置月限额。具体额度见开通管理页。",
    models: "同 Lite 档",
    tools: "同 Lite 档",
    note: "2026 年 6 月 8 日至 11 月 8 日活动的前两个月优惠为 ¥49.9，公告列明第三个月起恢复原价。 模型与工具同 Lite。2026-12-16 的模型表、新增工具和指定模型抵扣系数见 Lite 备注。月价未改。 Kimi K3 旧版于北京时间 2026-11-25 14:00 下线，现行概览已移除，K3.1 Pro 仍在列。北京时间 2026-12-22 10:00 起，即使已购买，未用过 GLM-5.3 也无法开用。原使用者请在 2027-01-05 14:00 下线前测试并迁移至 GLM-5.4。此次下线不涉及 GLM-5.3-Flash。北京时间 2026-12-23 10:00 起，未用过 Kimi K2.8 Preview 或 DeepSeek V4 Flash 的用户不能再开用相应模型。两款模型将于 2027-01-06 14:00 停服，原用户请分别迁至 Kimi K3.1 Pro 和 DeepSeek V4.1 Flash。 2026-12-23 起可配置 kimi-k3.2-flash、doubao-seed-2.2-turbo 和 coze-2.2-turbo。 DeepSeek V4.1 Flash Economy 保留独立调用 ID，概览注明已更新至 1214 版本。 2026-12-28 活动表：deepseek-v4.1-flash-economy 长期可用量与 Agent Plan 3 折活动期间相当；kimi-k3.2-flash 可用量与 Agent Plan 75 折活动期间相当，至 2027-01-05 23:59:59。详见 Lite 备注。",
    url: "https://docs.volcengine.com/docs/ark/coding-plan-personal-universal-promotion?lang=zh" },
  { id: "plan-0212", vendor: "火山引擎方舟（字节）", plan: "方舟 Agent Plan（Small）", cat: "cloud", region: "cn", priceM: 40, priceY: null, cur: "CNY", seat: false,
    modelIncludes: ["Doubao-Seed-2.1 Pro","Doubao-Seed-Evolving","MiniMax M4","Kimi K3.1 Pro","GLM-5.4","GLM-5.3-Flash","DeepSeek-V4.1-Flash-1214","DeepSeek-V4-Pro","Doubao-Seed-2.0-Mini","Doubao-Seed-2.1-Lite","DeepSeek-V4.1-Flash-Economy","Doubao-Seedream-5-0-Pro","Doubao-Seedream-5.0-Flash","Doubao-Seedream-5.5","Doubao-Embedding-Vision","Doubao-Seed-TTS-2.0","Doubao-Seed-ASR-2.0","Kimi K3.2 Flash","Doubao Seed 2.2 Turbo","Coze 2.2 Turbo"],
    modelExcludes: ["Kimi-K3"],
    quota: "文本与向量模型共享 AFP 限额，每 5 小时 2,000、每周 7,000、每月 20,000。图片、语音模型和 Harness 没有 5 小时与周限额，日限额为月限额的一半（本档 10,000 AFP）。日限额每日 00:00:00 重置。",
    models: "Auto、Doubao-Seed-2.1 Pro、Doubao-Seed-Evolving、MiniMax M4、Kimi K3.1 Pro、GLM-5.4、GLM-5.3-Flash、DeepSeek-V4.1-Flash-1214、DeepSeek-V4-Pro、Doubao-Seed-2.0-Mini、Doubao-Seed-2.1-Lite、DeepSeek-V4.1-Flash-Economy、Doubao-Seedream-5-0-Pro、Doubao-Seedream-5.0-Flash、Doubao-Seedream-5.5、Doubao-Embedding-Vision、Doubao-Seed-TTS-2.0、Doubao-Seed-ASR-2.0、Kimi K3.2 Flash、Doubao Seed 2.2 Turbo、Coze 2.2 Turbo",
    tools: "Claude Code、OpenCode、Codex CLI、OpenClaw、TRAE、DeepSeek Harness（DSH）、ZCode、Pi、Hermes Agent、WorkBuddy、Cline、Cursor、Roo Code、Kilo Code、OpenAI4S 等",
    note: "不含视频生成。文本与向量模型限在支持的 AI 工具内使用。开启超额后付费后，触达上限会自动产生额外账单。2026-06-08 至 2027-03-31，目录月价仍为 ¥40；每个账号最多两个月可享 2.5 折，折扣价 ¥9.9，第三个月起恢复原价。名额有限，新购、续费与升配共享这一资格，用过后不因换档重新获得。邀请活动条款写至 2026-12-31，产品页仍展示邀请入口，未确认延期。原活动仅限从未购买过 Small 或 Medium、未创建邀请码的受邀用户，首单应付金额可再享一次 9.5 折。2026-12-16 概览表将 deepseek-v4.1-flash-1214 标为本档可用，并写 deepseek-v4.1-flash 已更新至该版本。2026-12-16 活动表：deepseek-v4.1-flash-1214 自 2026-12-15 00:00:00 至 2027-01-31 23:59:59 抵扣系数 0.75（原系数 2.5 的 3 折），长期行系数 1.25（5 折）。minimax-m4 的 1.6 抵扣优惠官方截止为 2026-12-21 23:59:59，活动说明写到期恢复原系数 2。2026-12-28 活动表仍把该型号列在进行中，截止日未改；Agent Plan 概览同日进行中名单也列出 minimax-m4。两处口径冲突，实际账户抵扣待核。勾选自动续费后每次默认续 1 个月。目录月价未改。北京时间 2026-12-22 10:00 起，即使已购买，未用过 GLM-5.3 也无法开用。原使用者请在 2027-01-05 14:00 下线前测试并迁移至 GLM-5.4。此次下线不涉及 GLM-5.3-Flash。北京时间 2026-12-23 10:00 起，未用过 Kimi K2.8 Preview 或 DeepSeek V4 Flash 的用户不能再开用相应模型。两款模型将于 2027-01-06 14:00 停服，原用户请分别迁至 Kimi K3.1 Pro 和 DeepSeek V4.1 Flash。 2026-12-23 起可配置 kimi-k3.2-flash、doubao-seed-2.2-turbo 和 coze-2.2-turbo。 DeepSeek V4.1 Flash Economy 保留独立调用 ID，概览注明已更新至 1214 版本。 2026-12-28 活动表：deepseek-v4.1-flash-economy 长期抵扣系数降至 0.6（3 折）。kimi-k3.2-flash 自 2026-12-23 00:00:00 至 2027-01-05 23:59:59 抵扣系数 0.75（原系数 1 的 75 折）。",
    url: "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh", windowPeriod: "5h", quotaSharing: "shared" },
  { id: "plan-0255", vendor: "火山引擎方舟（字节）", plan: "方舟 Agent Plan（Medium）", cat: "cloud", region: "cn", priceM: 200, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "文本与向量模型共享 AFP 限额，每 5 小时 10,000、每周 35,000、每月 100,000。图片、语音模型和 Harness 没有 5 小时与周限额，日限额为月限额的一半（本档 50,000 AFP）。日限额每日 00:00:00 重置。",
    models: "Auto、Doubao-Seed-2.1 Pro、Doubao-Seed-Evolving、MiniMax M4、Kimi K3.1 Pro、GLM-5.4、GLM-5.3-Flash、DeepSeek-V4.1-Flash-1214、DeepSeek-V4-Pro、Doubao-Seed-2.0-Mini、Doubao-Seed-2.1-Lite、DeepSeek-V4.1-Flash-Economy、Doubao-Seedream-5-0-Pro、Doubao-Seedream-5.0-Flash、Doubao-Seedream-5.5、Doubao-Embedding-Vision、Doubao-Seed-TTS-2.0、Doubao-Seed-ASR-2.0、Kimi K3.2 Flash、Doubao Seed 2.2 Turbo、Coze 2.2 Turbo",
    tools: "Claude Code、OpenCode、Codex CLI、OpenClaw、TRAE、DeepSeek Harness（DSH）、ZCode、Pi、Hermes Agent、WorkBuddy、Cline、Cursor、Roo Code、Kilo Code、OpenAI4S 等",
    note: "不含视频生成。文本与向量模型限在支持的 AI 工具内使用。开启超额后付费后，触达上限会自动产生额外账单。2026-06-08 至 2027-03-31，目录月价仍为 ¥200；每个账号最多两个月可享 2.5 折，折扣价 ¥49.9，第三个月起恢复原价。名额有限，新购、续费与升配共享这一资格，用过后不因换档重新获得。邀请活动条款写至 2026-12-31，产品页仍展示邀请入口，未确认延期。原活动仅限从未购买过 Small 或 Medium、未创建邀请码的受邀用户，首单应付金额可再享一次 9.5 折。2026-12-16 活动表：deepseek-v4.1-flash-1214 自 2026-12-15 00:00:00 至 2027-01-31 23:59:59 抵扣系数 0.75（原系数 2.5 的 3 折），长期行系数 1.25（5 折）。minimax-m4 的 1.6 抵扣优惠官方截止为 2026-12-21 23:59:59，活动说明写到期恢复原系数 2。2026-12-28 活动表仍把该型号列在进行中，截止日未改；Agent Plan 概览同日进行中名单也列出 minimax-m4。两处口径冲突，实际账户抵扣待核。勾选自动续费后每次默认续 1 个月。目录月价未改。 Kimi K3 旧版于北京时间 2026-11-25 14:00 下线，现行概览已移除，K3.1 Pro 仍在列。北京时间 2026-12-22 10:00 起，即使已购买，未用过 GLM-5.3 也无法开用。原使用者请在 2027-01-05 14:00 下线前测试并迁移至 GLM-5.4。此次下线不涉及 GLM-5.3-Flash。北京时间 2026-12-23 10:00 起，未用过 Kimi K2.8 Preview 或 DeepSeek V4 Flash 的用户不能再开用相应模型。两款模型将于 2027-01-06 14:00 停服，原用户请分别迁至 Kimi K3.1 Pro 和 DeepSeek V4.1 Flash。 2026-12-23 起可配置 kimi-k3.2-flash、doubao-seed-2.2-turbo 和 coze-2.2-turbo。 DeepSeek V4.1 Flash Economy 保留独立调用 ID，概览注明已更新至 1214 版本。 2026-12-28 活动表：deepseek-v4.1-flash-economy 长期抵扣系数降至 0.6（3 折）。kimi-k3.2-flash 自 2026-12-23 00:00:00 至 2027-01-05 23:59:59 抵扣系数 0.75（原系数 1 的 75 折）。",
    url: "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh" },
  { id: "plan-0256", vendor: "火山引擎方舟（字节）", plan: "方舟 Agent Plan（Large）", cat: "cloud", region: "cn", priceM: 500, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "文本与向量模型共享 AFP 限额，每 5 小时 25,000、每周 87,500、每月 250,000。图片、视频、语音模型和 Harness 没有 5 小时与周限额，日限额为月限额的一半（本档 125,000 AFP）。日限额每日 00:00:00 重置。",
    models: "Auto、Doubao-Seed-2.1 Pro、Doubao-Seed-Evolving、MiniMax M4、Kimi K3.1 Pro、GLM-5.4、GLM-5.3-Flash、DeepSeek-V4.1-Flash-1214、DeepSeek-V4-Pro、Doubao-Seed-2.0-Mini、Doubao-Seed-2.1-Lite、DeepSeek-V4.1-Flash-Economy、Doubao-Seedream-5-0-Pro、Doubao-Seedream-5.0-Flash、Doubao-Seedream-5.5、Doubao-Seedance-2.0、Doubao-Seedance-2.0-Fast、Doubao-Seedance-2.0-Mini、Doubao-Seedance-2.5、Doubao-Seedance-2.5-Flash、Doubao-Embedding-Vision、Doubao-Seed-TTS-2.0、Doubao-Seed-ASR-2.0、Kimi K3.2 Flash、Doubao Seed 2.2 Turbo、Coze 2.2 Turbo、Doubao-Seed-Audio-1.5",
    tools: "Claude Code、OpenCode、Codex CLI、OpenClaw、TRAE、DeepSeek Harness（DSH）、ZCode、Pi、Hermes Agent、WorkBuddy、Cline、Cursor、Roo Code、Kilo Code、OpenAI4S 等",
    note: "支持视频生成。文本与向量模型限在支持的 AI 工具内使用。开启超额后付费后，触达上限会自动产生额外账单。2026-12-16 活动表：deepseek-v4.1-flash-1214 自 2026-12-15 00:00:00 至 2027-01-31 23:59:59 抵扣系数 0.75（原系数 2.5 的 3 折），长期行系数 1.25（5 折）。minimax-m4 的 1.6 抵扣优惠官方截止为 2026-12-21 23:59:59，活动说明写到期恢复原系数 2。2026-12-28 活动表仍把该型号列在进行中，截止日未改；Agent Plan 概览同日进行中名单也列出 minimax-m4。两处口径冲突，实际账户抵扣待核。勾选自动续费后每次默认续 1 个月。目录月价未改。 Kimi K3 旧版于北京时间 2026-11-25 14:00 下线，现行概览已移除，K3.1 Pro 仍在列。北京时间 2026-12-22 10:00 起，即使已购买，未用过 GLM-5.3 也无法开用。原使用者请在 2027-01-05 14:00 下线前测试并迁移至 GLM-5.4。此次下线不涉及 GLM-5.3-Flash。北京时间 2026-12-23 10:00 起，未用过 Kimi K2.8 Preview 或 DeepSeek V4 Flash 的用户不能再开用相应模型。两款模型将于 2027-01-06 14:00 停服，原用户请分别迁至 Kimi K3.1 Pro 和 DeepSeek V4.1 Flash。 2026-12-23 起可配置 kimi-k3.2-flash、doubao-seed-2.2-turbo 和 coze-2.2-turbo。 DeepSeek V4.1 Flash Economy 保留独立调用 ID，概览注明已更新至 1214 版本。 2026-12-28 活动表：deepseek-v4.1-flash-economy 长期抵扣系数降至 0.6（3 折）。kimi-k3.2-flash 自 2026-12-23 00:00:00 至 2027-01-05 23:59:59 抵扣系数 0.75（原系数 1 的 75 折）。 12 月 29 日起，Large 和 Max 可用 doubao-seed-audio-1.5 生成音频。须使用 Agent Plan 专属 API Key 和接口地址，否则可能调用失败或产生额外费用。",
    url: "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh", modelIncludes: ["Doubao-Seed-2.1 Pro","Doubao-Seed-Evolving","MiniMax M4","Kimi K3.1 Pro","GLM-5.4","GLM-5.3-Flash","DeepSeek-V4.1-Flash-1214","DeepSeek-V4-Pro","Doubao-Seed-2.0-Mini","Doubao-Seed-2.1-Lite","DeepSeek-V4.1-Flash-Economy","Doubao-Seedream-5-0-Pro","Doubao-Seedream-5.0-Flash","Doubao-Seedream-5.5","Doubao-Seedance-2.0","Doubao-Seedance-2.0-Fast","Doubao-Seedance-2.0-Mini","Doubao-Seedance-2.5","Doubao-Seedance-2.5-Flash","Doubao-Embedding-Vision","Doubao-Seed-TTS-2.0","Doubao-Seed-ASR-2.0","Kimi K3.2 Flash","Doubao Seed 2.2 Turbo","Coze 2.2 Turbo","Doubao-Seed-Audio-1.5"] },
  { id: "plan-0257", vendor: "火山引擎方舟（字节）", plan: "方舟 Agent Plan（Max）", cat: "cloud", region: "cn", priceM: 1000, priceY: null, cur: "CNY", seat: false,
    windowPeriod: "5h", quotaSharing: "shared",
    quota: "文本与向量模型共享 AFP 限额，每 5 小时 50,000、每周 175,000、每月 500,000。图片、视频、语音模型和 Harness 没有 5 小时与周限额，日限额为月限额的一半（本档 250,000 AFP）。日限额每日 00:00:00 重置。",
    models: "Auto、Doubao-Seed-2.1 Pro、Doubao-Seed-Evolving、MiniMax M4、Kimi K3.1 Pro、GLM-5.4、GLM-5.3-Flash、DeepSeek-V4.1-Flash-1214、DeepSeek-V4-Pro、Doubao-Seed-2.0-Mini、Doubao-Seed-2.1-Lite、DeepSeek-V4.1-Flash-Economy、Doubao-Seedream-5-0-Pro、Doubao-Seedream-5.0-Flash、Doubao-Seedream-5.5、Doubao-Seedance-2.0、Doubao-Seedance-2.0-Fast、Doubao-Seedance-2.0-Mini、Doubao-Seedance-2.5、Doubao-Seedance-2.5-Flash、Doubao-Embedding-Vision、Doubao-Seed-TTS-2.0、Doubao-Seed-ASR-2.0、Kimi K3.2 Flash、Doubao Seed 2.2 Turbo、Coze 2.2 Turbo、Doubao-Seed-Audio-1.5",
    tools: "Claude Code、OpenCode、Codex CLI、OpenClaw、TRAE、DeepSeek Harness（DSH）、ZCode、Pi、Hermes Agent、WorkBuddy、Cline、Cursor、Roo Code、Kilo Code、OpenAI4S 等",
    note: "支持视频生成。文本与向量模型限在支持的 AI 工具内使用。开启超额后付费后，触达上限会自动产生额外账单。2026-12-16 活动表：deepseek-v4.1-flash-1214 自 2026-12-15 00:00:00 至 2027-01-31 23:59:59 抵扣系数 0.75（原系数 2.5 的 3 折），长期行系数 1.25（5 折）。minimax-m4 的 1.6 抵扣优惠官方截止为 2026-12-21 23:59:59，活动说明写到期恢复原系数 2。2026-12-28 活动表仍把该型号列在进行中，截止日未改；Agent Plan 概览同日进行中名单也列出 minimax-m4。两处口径冲突，实际账户抵扣待核。勾选自动续费后每次默认续 1 个月。目录月价未改。 Kimi K3 旧版于北京时间 2026-11-25 14:00 下线，现行概览已移除，K3.1 Pro 仍在列。北京时间 2026-12-22 10:00 起，即使已购买，未用过 GLM-5.3 也无法开用。原使用者请在 2027-01-05 14:00 下线前测试并迁移至 GLM-5.4。此次下线不涉及 GLM-5.3-Flash。北京时间 2026-12-23 10:00 起，未用过 Kimi K2.8 Preview 或 DeepSeek V4 Flash 的用户不能再开用相应模型。两款模型将于 2027-01-06 14:00 停服，原用户请分别迁至 Kimi K3.1 Pro 和 DeepSeek V4.1 Flash。 2026-12-23 起可配置 kimi-k3.2-flash、doubao-seed-2.2-turbo 和 coze-2.2-turbo。 DeepSeek V4.1 Flash Economy 保留独立调用 ID，概览注明已更新至 1214 版本。 2026-12-28 活动表：deepseek-v4.1-flash-economy 长期抵扣系数降至 0.6（3 折）。kimi-k3.2-flash 自 2026-12-23 00:00:00 至 2027-01-05 23:59:59 抵扣系数 0.75（原系数 1 的 75 折）。 12 月 29 日起，Large 和 Max 可用 doubao-seed-audio-1.5 生成音频。须使用 Agent Plan 专属 API Key 和接口地址，否则可能调用失败或产生额外费用。",
    url: "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh", modelIncludes: ["Doubao-Seed-2.1 Pro","Doubao-Seed-Evolving","MiniMax M4","Kimi K3.1 Pro","GLM-5.4","GLM-5.3-Flash","DeepSeek-V4.1-Flash-1214","DeepSeek-V4-Pro","Doubao-Seed-2.0-Mini","Doubao-Seed-2.1-Lite","DeepSeek-V4.1-Flash-Economy","Doubao-Seedream-5-0-Pro","Doubao-Seedream-5.0-Flash","Doubao-Seedream-5.5","Doubao-Seedance-2.0","Doubao-Seedance-2.0-Fast","Doubao-Seedance-2.0-Mini","Doubao-Seedance-2.5","Doubao-Seedance-2.5-Flash","Doubao-Embedding-Vision","Doubao-Seed-TTS-2.0","Doubao-Seed-ASR-2.0","Kimi K3.2 Flash","Doubao Seed 2.2 Turbo","Coze 2.2 Turbo","Doubao-Seed-Audio-1.5"] },

  { id: "plan-0225", vendor: "Freebuff", plan: "Free（广告支持）", cat: "tool", region: "intl", priceM: 0, priceY: null, cur: "USD", seat: false,
    codingSurface: true, ownClient: true, includedModelQuota: true, modelAccess: "included", windowPeriod: "unknown", quotaSharing: "unknown",
    quota: "定价页免费档写每日补充 30 小时，本地时区午夜重置。只用一种模型时，卡片列出 DeepSeek V4.1 Flash 15 小时或 Flash Fast 10 小时。首页仍写 Unlimited usage，README 写没有月度上限。有限访问或 VPN 的每日小时数未在静态页面公布。",
    models: "完整访问与有限访问的主目录含 DeepSeek V4.1 Flash、Flash Fast、Flash Efficient，Solar Pro 4、Solar Mini 4.5，以及 Beam 1.0、Glyph Cluster、Nemotron 3.5 Lightning。付费档另含 GPT-6 Luna、Muse Spark 1.3、Muse Ember、Claude Haiku 5.5（100K 上下文）和 GPT-6.1 Terra。",
    tools: "Freebuff CLI、桌面（macOS/Windows/Linux）、Cloud GitHub 仓库编程",
    note: "含模型费用，无需 API key。2026-12-05 定价页公开可选付费档，免费档仍为 $0。页面写促销价是临时的，价格和额度可能变化，并有公平使用限制。展示小时数针对完整访问，登录后以账户为准。首页和 README 仍写无限使用、没有月度上限，与定价页的每日小时数并存。连接外部 Claude Code、Codex 或自备 Key 的模型另由原账户承担。2026-11-03 前创建的账户在所列模型下线前保留其他模型。消息、轨迹与文件可能用于广告个性化，使用前请核对隐私条款。2026-12-26 生效的隐私政策说明，部分模型会收集提示、项目数据和智能体轨迹用于训练，相关数据可能向第三方分享、许可或出售。部分地区和使用 VPN 或代理时仅可用这类模型。",
    url: "https://freebuff.com/plans" },
  { id: "plan-0247", vendor: "Freebuff", plan: "Starter", cat: "tool", region: "intl", priceM: 8, priceY: 6.25, annualTotal: 75, cur: "USD", seat: false,
    windowPeriod: "unknown", quotaSharing: "unknown", codingSurface: true, ownClient: true, includedModelQuota: true, modelAccess: "included",
    quota: "每日补充 50 小时，另有 30 小时月度赠送。未用完的每日小时不结转，未用完的月度赠送会在下次赠送时被替换。本地时区午夜重置。卡片在只用一种模型时写 DeepSeek V4.1 Flash 25 小时或 Flash Fast 16 小时。静态页默认展开的小时表写 Flash Fast 17 小时、Flash 25 小时、GPT-6 Luna 12 小时、Muse Spark 1.3 17 小时、Claude Haiku 5.5 8 小时、Muse Ember 8 小时；Promotional 分组为 GPT-6.1 Terra 1 小时、Flash Efficient 51 小时，Solar Pro 4、Solar Mini 4.5、Beam 1.0、Nemotron 3.5 Lightning、Glyph Cluster 为 Unlimited。Fast 的 16 小时与 17 小时是同一页两处原文。",
    models: "解锁 GPT-6 Luna、Muse Ember、Claude Haiku 5.5（100K 上下文）、以及免费目录中的 DeepSeek V4.1 Flash、Flash Fast、Flash Efficient、Solar Pro 4、Solar Mini 4.5、Beam 1.0、Glyph Cluster、Nemotron 3.5 Lightning。",
    tools: "Freebuff CLI、桌面（macOS/Windows/Linux）、Cloud GitHub 仓库编程",
    note: "完整访问时还可使用 Muse Spark 1.3 与 GPT-6.1 Terra。页面写促销价是临时的，价格可能变化。有限访问下 Muse Spark 1.3 与 GPT-6.1 Terra 需要 Pro。2026-11-08 23:59（太平洋时间）前购买并持续订阅的账户保留当时的每日小时和月度赠送。月付取消立即结束且不按比例退款；年付取消后可用到已付年度结束。",
    url: "https://freebuff.com/plans" },
  { id: "plan-0248", vendor: "Freebuff", plan: "Plus", cat: "tool", region: "intl", priceM: 25, priceY: 19.58, annualTotal: 235, cur: "USD", seat: false,
    windowPeriod: "unknown", quotaSharing: "unknown", codingSurface: true, ownClient: true, includedModelQuota: true, modelAccess: "included",
    quota: "每日补充 80 小时，另有 50 小时月度赠送。未用完的每日小时不结转，未用完的月度赠送会在下次赠送时被替换。本地时区午夜重置。卡片在只用一种模型时写 DeepSeek V4.1 Flash 40 小时或 Flash Fast 26 小时。Plus 的逐模型小时表要切换按钮后才出现，静态页未展开。",
    models: "解锁 GPT-6 Luna、Muse Ember、Claude Haiku 5.5（100K 上下文）、以及免费目录中的 DeepSeek V4.1 Flash、Flash Fast、Flash Efficient、Solar Pro 4、Solar Mini 4.5、Beam 1.0、Glyph Cluster、Nemotron 3.5 Lightning。",
    tools: "Freebuff CLI、桌面（macOS/Windows/Linux）、Cloud GitHub 仓库编程",
    note: "完整访问时还可使用 Muse Spark 1.3 与 GPT-6.1 Terra。页面写促销价是临时的，价格可能变化。有限访问下 Muse Spark 1.3 与 GPT-6.1 Terra 需要 Pro。2026-11-08 23:59（太平洋时间）前购买并持续订阅的账户保留当时的每日小时和月度赠送。月付取消立即结束且不按比例退款；年付取消后可用到已付年度结束。",
    url: "https://freebuff.com/plans" },
  { id: "plan-0249", vendor: "Freebuff", plan: "Pro", cat: "tool", region: "intl", priceM: 60, priceY: 46.67, annualTotal: 560, cur: "USD", seat: false,
    windowPeriod: "unknown", quotaSharing: "unknown", codingSurface: true, ownClient: true, includedModelQuota: true, modelAccess: "included",
    quota: "每日补充 130 小时，另有 100 小时月度赠送。未用完的每日小时不结转，未用完的月度赠送会在下次赠送时被替换。本地时区午夜重置。卡片在只用一种模型时写 DeepSeek V4.1 Flash 65 小时或 Flash Fast 43 小时。Pro 的逐模型小时表要切换按钮后才出现，静态页未展开。",
    models: "解锁 GPT-6 Luna、Muse Spark 1.3、Muse Ember、Claude Haiku 5.5（100K 上下文）、GPT-6.1 Terra，以及免费目录中的 DeepSeek V4.1 Flash、Flash Fast、Flash Efficient、Solar Pro 4、Solar Mini 4.5、Beam 1.0、Glyph Cluster、Nemotron 3.5 Lightning。",
    tools: "Freebuff CLI、桌面（macOS/Windows/Linux）、Cloud GitHub 仓库编程",
    note: "页面写促销价是临时的，价格可能变化。常见问题写有限访问下 Muse Spark 1.3 与 GPT-6.1 Terra 需要本档。2026-11-08 23:59（太平洋时间）前购买并持续订阅的账户保留当时的每日小时和月度赠送。月付取消立即结束且不按比例退款；年付取消后可用到已付年度结束。",
    url: "https://freebuff.com/plans" },
  { id: "plan-0226", vendor: "Kimchi", plan: "Open source（BYOK）", cat: "tool", region: "intl", priceM: 0, priceY: null, cur: "USD", seat: false,
    codingSurface: true, ownClient: true, includedModelQuota: false, modelAccess: "byok", windowPeriod: "unknown", quotaSharing: "unknown",
    quota: "开源 CLI 软件免费；不包含托管推理，模型/API 与运行环境费用另计",
    models: "自备 Kimchi API、OpenAI-compatible endpoint 或其他 LLM provider",
    tools: "Kimchi CLI coding agent、多模型路由、Ferment",
    note: "自托管/本机运行。官网明确 Open source 不附托管推理；不能将软件免费理解为模型免费。",
    url: "https://kimchi.dev/pricing" },
  { id: "plan-0227", vendor: "Kimchi", plan: "Coder", cat: "tool", region: "intl", priceM: 20, priceY: null, cur: "USD", seat: false,
    codingSurface: true, ownClient: true, includedModelQuota: true, modelAccess: "included", windowPeriod: "month", quotaSharing: "unknown",
    quota: "每月含 $25 模型 credits；最多 3 席位、1 个团队。",
    models: "托管目录现列 GLM-5.3、GLM-5.3-Flash、DeepSeek V4 Flash 0731（已标记弃用）、DeepSeek V4.1 Flash 1017（已标记弃用）、DeepSeek V4.1 Flash 1214、Kimi K3.1 Pro、MiniMax M3.1 Flash、Muse Spark Open FP4、Gemma 4 31B 与 Ergo 1.0。外部提供商的模型按其牌价另加转发费。",
    tools: "Kimchi CLI coding agent、Inference API",
    note: "kimi-k3、minimax-m3 于 2026-12-17 到期后从公开目录及价目表移除，Kimi K3.1 Pro、MiniMax M3.1 Flash 仍在列。Kimchi 托管 DeepSeek V4 Flash 0731 预告 2027-01-11 11:00 UTC 退役；V4.1 Flash 1017 已弃用，预告 2027-01-18 10:00 UTC 退役，替代 1214。",
    url: "https://kimchi.dev/pricing" },
  { id: "plan-0228", vendor: "Kimchi", plan: "Teams", cat: "team", region: "intl", priceM: 35, priceY: null, cur: "USD", seat: true,
    codingSurface: true, ownClient: true, includedModelQuota: true, modelAccess: "included", windowPeriod: "month", quotaSharing: "unknown",
    quota: "包含 Coder 权益；官网未单列 Teams 的月度 credits 或逐席发放规则。最多 25 席位，团队数不限。",
    models: "托管目录现列 GLM-5.3、GLM-5.3-Flash、DeepSeek V4 Flash 0731（已标记弃用）、DeepSeek V4.1 Flash 1017（已标记弃用）、DeepSeek V4.1 Flash 1214、Kimi K3.1 Pro、MiniMax M3.1 Flash、Muse Spark Open FP4、Gemma 4 31B 与 Ergo 1.0。外部提供商的模型按其牌价另加转发费。",
    tools: "Kimchi CLI、Studio、Inference API、团队预算与 RBAC",
    note: "kimi-k3、minimax-m3 于 2026-12-17 到期后从公开目录及价目表移除，Kimi K3.1 Pro、MiniMax M3.1 Flash 仍在列。Kimchi 托管 DeepSeek V4 Flash 0731 预告 2027-01-11 11:00 UTC 退役；V4.1 Flash 1017 已弃用，预告 2027-01-18 10:00 UTC 退役，替代 1214。",
    url: "https://kimchi.dev/pricing" },
  { id: "plan-0229", vendor: "Kimchi", plan: "Enterprise", cat: "team", region: "intl", priceM: null, priceY: null, cur: "USD", seat: false,
    codingSurface: true, ownClient: true, windowPeriod: "unknown", quotaSharing: "unknown",
    quota: "定制用量价格与批量折扣；不限席位和队；实际模型额度按合同",
    models: "Kimchi 托管或企业自托管模型，实际型号和额度按合同",
    tools: "Kimchi 企业编码平台、VPC 自托管选项、专属支持",
    note: "kimi-k3、minimax-m3 于 2026-12-17 到期后从公开目录及价目表移除，Kimi K3.1 Pro、MiniMax M3.1 Flash 仍在列。Kimchi 托管 DeepSeek V4 Flash 0731 预告 2027-01-11 11:00 UTC 退役；V4.1 Flash 1017 已弃用，预告 2027-01-18 10:00 UTC 退役，替代 1214。 合同模型及自托管配置需确认。",
    url: "https://kimchi.dev/pricing" },
  { id: "plan-0242", vendor: "Kimchi", plan: "Code Review（附加项）", cat: "tool", region: "intl", priceM: 25, priceY: null, cur: "USD", seat: true,
    codingSurface: true, ownClient: false, includedModelQuota: false, windowPeriod: "month",
    quota: "仓库数不限；审查发现计入现有预算上限，独立推理额度未列明。",
    models: "按仓库选择审查模型。",
    tools: "GitHub 和 GitLab 代码审查。",
    note: "官网入口为 Request Access，按用户按月计费。",
    url: "https://kimchi.dev/pricing" },
  { id: "plan-0230", vendor: "HumanLayer", plan: "Starter（BYOK，已下架）", cat: "tool", region: "intl", priceM: 0, priceY: null, cur: "USD", seat: false,
    codingSurface: true, ownClient: true, includedModelQuota: false, modelAccess: "byok", windowPeriod: "month", quotaSharing: "unknown",
    quota: "原托管 Starter 已关闭；开源自托管仍需自行部署和模型账户。",
    models: "自有 Claude Code、Codex、Copilot、Fireworks 等账户/供应商；具体模型版本未固定公布",
    tools: "HumanLayer 开源自托管（原托管 Web/API/桌面同步已停止）",
    note: "托管服务于 2026-12-04 关闭，新注册关闭，客户数据及备份计划年底删除。",
    url: "https://www.humanlayer.dev/", availability: "retired" },
  { id: "plan-0231", vendor: "HumanLayer", plan: "Pro（BYOK，已下架）", cat: "team", region: "intl", priceM: 100, priceY: null, cur: "USD", seat: true,
    codingSurface: true, ownClient: true, includedModelQuota: false, modelAccess: "byok", windowPeriod: "unknown", quotaSharing: "unknown",
    quota: "原托管 Pro 已关闭；自托管仍需自备模型账户和算力。",
    models: "自有 Claude Code、Codex、Copilot、Fireworks 等账户/供应商；具体模型版本未固定公布",
    tools: "HumanLayer 开源自托管（原托管 Web/API/桌面同步已停止）",
    note: "2026-12-04 托管关闭，付费订阅全部取消。官方通知付费用户处理3个月以上退款，年底删除客户数据和备份。",
    url: "https://www.humanlayer.dev/", availability: "retired" },
  { id: "plan-0232", vendor: "HumanLayer", plan: "Enterprise（BYOK，已下架）", cat: "team", region: "intl", priceM: null, priceY: null, cur: "USD", seat: false,
    codingSurface: true, ownClient: true, includedModelQuota: false, modelAccess: "byok", windowPeriod: "unknown", quotaSharing: "unknown",
    quota: "原托管企业档已关闭；Apache 2.0 自托管仍可用，企业合同及算力另核。",
    models: "自有 Claude Code、Codex 等账户/API；具体型号依供应商和合同",
    tools: "HumanLayer 开源自托管（原托管 Web/API/桌面同步已停止）",
    note: "2026-12-04 托管关闭、新注册与付费订阅均停止；年底删除客户数据及备份。",
    url: "https://www.humanlayer.dev/", availability: "retired" },
  { id: "plan-0221", vendor: "Meta", plan: "Muse Code Everyday Usage", cat: "official", region: "intl", priceM: 5, priceY: null, cur: "USD", seat: false,
    windowPeriod: "5h", codingSurface: true, ownClient: true,
    quota: "每 5 小时 10–50 条提示；另有每周上限，官网未公布固定周条数。",
    models: "Muse Ember 1.1、Muse Ember 1.0、Muse Spark、Muse Wonder、Muse Image。",
    tools: "Muse Code（终端与 CI 编程 Agent，macOS / Linux / Windows）；网页搜索、语音输入（Windows 不支持）；Pi（账号登录，权限以提供方为准）",
    note: "官方 $5/月，按首次订阅日自动续费，未列年付；升级立即生效并按剩余周期折算，降级下个周期生效，取消不退款。订阅外的 API 密钥用量按量计费；权益与可用性因地区而异；订阅默认 Contributor，内容可用于训练；可关闭，但额度较少、差额未公布。Muse Wonder 系列在韩国不可用",
    url: "https://dev.meta.ai/products/muse-code" },
  { id: "plan-0222", vendor: "Meta", plan: "Muse Code High Usage", cat: "official", region: "intl", priceM: 15, priceY: null, cur: "USD", seat: false,
    windowPeriod: "5h", codingSurface: true, ownClient: true,
    quota: "Everyday 的 5 倍用量；另有每周上限，官网未公布固定周条数。",
    models: "Muse Ember 1.1、Muse Ember 1.0、Muse Spark、Muse Wonder、Muse Image。",
    tools: "Muse Code（终端与 CI 编程 Agent，macOS / Linux / Windows）；网页搜索、语音输入（Windows 不支持）；Pi（账号登录，权限以提供方为准）",
    note: "官方 $15/月，按首次订阅日自动续费，未列年付；订阅默认 Contributor，内容可用于训练；可关闭，但额度较少、差额未公布。Muse Wonder 系列在韩国不可用",
    url: "https://dev.meta.ai/products/muse-code" },
  { id: "plan-0223", vendor: "Meta", plan: "Muse Code Power Usage", cat: "official", region: "intl", priceM: 50, priceY: null, cur: "USD", seat: false,
    windowPeriod: "5h", codingSurface: true, ownClient: true,
    quota: "Everyday 的 20 倍用量；另有每周上限，官网未公布固定周条数。",
    models: "Muse Ember 1.1、Muse Ember 1.0、Muse Spark、Muse Wonder、Muse Image，另含 Muse Wonder Full。",
    tools: "Muse Code（终端与 CI 编程 Agent，macOS / Linux / Windows）；网页搜索、语音输入（Windows 不支持）；Pi（账号登录，权限以提供方为准）",
    note: "官方 $50/月，按首次订阅日自动续费，未列年付；Muse Wonder Full 只在 Power 及以上订阅提供，不开放 API；含新功能抢先体验；订阅默认 Contributor，内容可用于训练；可关闭，但额度较少、差额未公布。Muse Wonder 系列在韩国不可用",
    url: "https://dev.meta.ai/products/muse-code" },
  { id: "plan-0224", vendor: "Meta", plan: "Muse Code Maximum Usage", cat: "official", region: "intl", priceM: 200, priceY: null, cur: "USD", seat: false,
    windowPeriod: "5h", codingSurface: true, ownClient: true,
    quota: "Everyday 的 80 倍用量；另有每周上限，官网未公布固定周条数。",
    models: "Muse Ember 1.1、Muse Ember 1.0、Muse Spark、Muse Wonder、Muse Image，另含 Muse Wonder Full。",
    tools: "Muse Code（终端与 CI 编程 Agent，macOS / Linux / Windows）；网页搜索、语音输入（Windows 不支持）；Pi（账号登录，权限以提供方为准）",
    note: "官方 $200/月，按首次订阅日自动续费，未列年付；最高档，用尽后只能等待刷新；订阅默认 Contributor，内容可用于训练；可关闭，但额度较少、差额未公布。Muse Wonder 系列在韩国不可用",
    url: "https://dev.meta.ai/products/muse-code" },
  { id: "plan-0286", vendor: "Proton", plan: "Lumo Free", cat: "tool", region: "intl", priceM: 0, priceY: 0, cur: "USD", seat: false,
    codingSurface: true, ownClient: true, includedModelQuota: false, modelAccess: "byok", windowPeriod: "unknown",
    quota: "对话额度为 Limited，上下文 128K。条数未公布。",
    models: "Lumo Lite、Lumo Max。用量均为 Limited。",
    tools: "Lumo Code（macOS、Windows、Linux 终端）、支持 Agent Client Protocol 的编辑器",
    note: "免费，无需信用卡。Lumo Code 需自备第三方模型的 API 密钥，推理费用由提供商另计。本档不含 Lumo API，对话额度不能用于 Lumo Code。",
    url: "https://proton.me/lumo/pricing" },
  { id: "plan-0287", vendor: "Proton", plan: "Lumo Basic", cat: "tool", region: "intl", priceM: 12.99, priceY: 9.99, annualTotal: 119.88, cur: "USD", seat: false,
    codingSurface: true, ownClient: true, includedModelQuota: false, modelAccess: "byok", windowPeriod: "unknown",
    quota: "对话额度高于 Free，条数未公布。上下文 256K。",
    models: "Lumo Lite、Lumo Max。用量均写 More usage，没有条数。",
    tools: "Lumo Code（macOS、Windows、Linux 终端）、支持 Agent Client Protocol 的编辑器",
    note: "月付 $12.99，年付折月 $9.99，按年实付 $119.88，标 23% off。30 天退款保证。Lumo Code 需自备第三方模型的 API 密钥，推理费用由提供商另计。本档不含 Lumo API，对话额度不能用于 Lumo Code。",
    url: "https://proton.me/lumo/pricing" },
  { id: "plan-0288", vendor: "Proton", plan: "Lumo Plus", cat: "tool", region: "intl", priceM: 24.99, priceY: 19.99, annualTotal: 239.88, cur: "USD", seat: false,
    codingSurface: true, ownClient: true, includedModelQuota: false, modelAccess: "byok", windowPeriod: "unknown",
    quota: "Lumo Lite 与 Lumo Max 用量均为 Basic 的 2 倍，条数未公布。上下文 256K。",
    models: "Lumo Lite、Lumo Max。",
    tools: "Lumo Code（macOS、Windows、Linux 终端）、支持 Agent Client Protocol 的编辑器",
    note: "月付 $24.99，年付折月 $19.99，按年实付 $239.88，标 20% off。30 天退款保证。博文写既有 Lumo Plus 用户维持原价，页面未写出该原价。Lumo Code 需自备第三方模型的 API 密钥，推理费用由提供商另计。本档不含 Lumo API，对话额度不能用于 Lumo Code。",
    url: "https://proton.me/lumo/pricing" },
  { id: "plan-0289", vendor: "Proton", plan: "Lumo Ultra", cat: "tool", region: "intl", priceM: 49.99, priceY: 39.99, annualTotal: 479.88, cur: "USD", seat: false,
    codingSurface: true, ownClient: true, includedModelQuota: true, modelAccess: "included", windowPeriod: "unknown",
    quota: "Lumo Lite 与 Lumo Max 用量均为 Plus 的 5 倍，条数未公布。上下文 256K。含每月 $50 API credits，周期结束失效。",
    models: "Lumo Lite、Lumo Max。API 每百万 tokens：Lite 输入 $0.25、缓存 $0.03、输出 $1；Max 输入 $1.50、缓存 $0.30、输出 $5。",
    tools: "Lumo Code（macOS、Windows、Linux 终端）、支持 Agent Client Protocol 的编辑器",
    note: "月付 $49.99，年付折月 $39.99，按年实付 $479.88，标 20% off。30 天退款保证。Lumo API 与 Lumo Code 共用这 $50 credits。另购 credits 起价 $20，有效期 12 个月。博文写 Proton Visionary 含 Ultra 功能但每月只有 $5 API credits，未单列 Visionary 月费。Lumo Code 在全部档位可用，但需要 API key。对话用量条数未公布。取消后保留到当前计费周期结束。",
    url: "https://proton.me/lumo/pricing" },
  { id: "plan-0290", vendor: "Proton", plan: "Lumo Professional", cat: "team", region: "intl", priceM: 14.99, priceY: 11.99, annualTotal: 143.88, cur: "USD", seat: true,
    codingSurface: true, ownClient: true, includedModelQuota: true, modelAccess: "included", windowPeriod: "unknown",
    quota: "用量条数未公布。博文写每用户每月 $5 API credits。可试用 14 天。",
    models: "Lumo Lite、Lumo Max。API 价与个人 Ultra 相同。",
    tools: "Lumo Code、Lumo API、管理工具与 SSO",
    note: "加到任意 Proton Business 方案。每用户月付 $14.99，年付折月 $11.99，按年实付每用户 $143.88，可能另计税。Workspace Premium 划线每用户每月 $24.99、年付折月 $19.99、全年 $239.88，包含 Lumo Professional 以及其他 Proton 商务应用，本次不单列套餐。",
    url: "https://proton.me/lumo/pricing" }
];

/* ============================================================
 * 中国大陆可用性：只登记查到官方支持地区说明的厂商或档位，其余显示「未核实」，不按厂商名推测。
 * status: unsupported = 官方支持地区不含中国大陆；restricted = 服务可用，但部分模型受模型供应商的地区限制。
 * planIds 省略时适用该厂商全部档位。这里记录官方资格说明，不提供绕过地区限制的方法。
 * ============================================================ */
/** @type {MainlandAccess[]} */
const MAINLAND_ACCESS = [
  { vendor: "Anthropic", status: "unsupported", checkedAt: "2026-10-10", url: "https://www.anthropic.com/supported-countries",
    evidence: "官方支持国家与地区列表不含中国大陆、香港和澳门；Claude 应用与 API 只在列出的地区提供，未列出即不支持。" },
  { vendor: "OpenAI", status: "unsupported", checkedAt: "2026-10-10", url: "https://developers.openai.com/api/docs/supported-countries",
    evidence: "官方支持国家与地区列表不含中国大陆、香港和澳门；页面写明在列表以外访问或提供访问其服务，账号可能被封禁或暂停。" },
  { vendor: "Google", planIds: ["plan-0016", "plan-0246"], status: "unsupported", checkedAt: "2026-11-06", url: "https://support.google.com/googleone/answer/16548195?hl=en",
    evidence: "Google One 要求 400 GB 和 2 TB 的 AI Plus 订阅者居住在支持地区，中国大陆未列入清单。" },
  { vendor: "Google", planIds: ["plan-0017"], status: "unsupported", checkedAt: "2026-11-06", url: "https://support.google.com/googleone/answer/16476811?hl=en",
    evidence: "Google One 列出的 AI Pro 订阅地区未含中国大陆。帮助页列有 5 TB 与 10 TB 两种存储容量。" },
  { vendor: "Google", planIds: ["plan-0018", "plan-0019"], status: "unsupported", checkedAt: "2026-11-06", url: "https://support.google.com/googleone/answer/16476748?hl=en",
    evidence: "Google One 列出的 AI Ultra 订阅地区未含中国大陆。" },
  { vendor: "Google", planIds: ["plan-0243"], status: "unsupported", checkedAt: "2026-11-06", url: "https://antigravity.google/docs/faq/",
    evidence: "个人账户须年满 18 岁并关联 Antigravity 支持的国家或地区。中国大陆未列入支持地区。" },
  { vendor: "Cursor", status: "restricted", checkedAt: "2026-10-10", url: "https://cursor.com/docs/account/regions",
    evidence: "官方说明部分模型供应商有地区限制，受限地区不能使用其模型，自备 API Key 也可能失败；Anthropic、OpenAI、Google 的支持地区都不含中国大陆。" },
  {"vendor":"Meta","status":"unsupported","checkedAt":"2026-10-26","url":"https://dev.meta.ai/legal/geographic-use-policy","evidence":"10-26 重读官方地理政策（页面仍为10-12版），中国含香港、澳门仍列受限地区；Muse Code订阅文档直接说明服务受同一Model API条款约束。"},
];
/** @param {Plan | null | undefined} p */
function mainlandAccessOf(p) {
  if (!p) return null;
  return MAINLAND_ACCESS.find((entry) => entry.vendor === p.vendor && (!entry.planIds || entry.planIds.includes(p.id))) || null;
}

/* API 按量计费（每百万 tokens）
 * USD 条目用 inUSD/outUSD；CNY 条目用 inCNY/outCNY（图表按汇率折算美元对比）
 * apiCache 为同币种的缓存命中（读取）单价：只在官方写明本档价格时填写；范围价、未公布或不支持缓存的留空，
 * 费用计算器据此计价，不从备注文字猜测。结构化已有备注里的价格不推进核查日期。
 * label 为图表短名；带 [硅基] 后缀为硅基流动聚合平台价格 */
/** @type {ApiPrice[]} */
const API_PRICES = [
  /* ---- 国际（USD per 1M tokens） ---- */
  { vendor: "Anthropic", model: "Claude Sonnet 5.5", label: "Claude Sonnet 5.5", region: "intl", cur: "USD", inUSD: 2, outUSD: 10, apiCache: 0.1,
    note: "2026-09-28 上线，输入输出与 Sonnet 5 持平；2026-10-07 起缓存读 $0.10（原 $0.20）；缓存写 5min $2.50 / 1h $4；Batch $1/$5；订阅页模型列表仍统称 Sonnet",
    url: "https://platform.claude.com/docs/en/about-claude/pricing" },
  { vendor: "Anthropic", model: "Claude Sonnet 5", label: "Claude Sonnet 5", region: "intl", cur: "USD", inUSD: 2, outUSD: 10, apiCache: 0.2,
    note: "$2/$10 原为至 2026-08-31 介绍价，现已转为标准价（原定 9 月调至 $3/$15 的计划已取消）；缓存读 $0.20；限量 Fable/Mythos 5.1 $10/$50",
    url: "https://platform.claude.com/docs/en/about-claude/pricing" },
  { vendor: "Anthropic", model: "Claude Opus 5.5", label: "Claude Opus 5.5", region: "intl", cur: "USD", inUSD: 4, outUSD: 20, apiCache: 0.2,
    note: "缓存写入 5min $5 / 1h $8；缓存读 $0.20",
    url: "https://platform.claude.com/docs/en/about-claude/pricing" },
  { vendor: "Anthropic", model: "Claude Haiku 5.5", label: "Claude Haiku 5.5", region: "intl", cur: "USD", inUSD: 0.1, outUSD: 0.5, apiCache: 0.01,
    note: "2026-10-07 上线；表中为提示 ≤100K tokens 的单价。提示超过 100K 的请求整次按输入 $0.50 / 缓存读 $0.05 / 输出 $2.50 计；缓存写 5min $0.125；Batch $0.05/$0.25",
    url: "https://platform.claude.com/docs/en/about-claude/pricing" },
  { vendor: "OpenAI", model: "gpt-6-astra", label: "GPT-6 Astra", region: "intl", cur: "USD", inUSD: 10, outUSD: 50, apiCache: 1,
    note: "缓存输入 $1；长上下文档 $20/$75；Fast 模式 $20/$100；Ultrafast $60/$300、缓存 $6；Batch/Flex 5 折",
    url: "https://developers.openai.com/api/docs/pricing" },
  { vendor: "OpenAI", model: "gpt-6.1-sol", label: "GPT-6.1 Sol", region: "intl", cur: "USD", inUSD: 2, outUSD: 10, apiCache: 0.1,
    note: "2026-09-29 DevDay 发布；缓存输入 $0.10（GPT-6 Sol 的一半）；长上下文(>272K) $4/$15、缓存 $0.20；Fast $4/$20；Ultrafast（2026-10-08 起）$12/$60、缓存 $0.60；Batch/Flex 5 折；官方称编码对齐 Astra、约其 1/5 价",
    url: "https://developers.openai.com/api/docs/pricing" },
  { vendor: "OpenAI", model: "gpt-6-sol", label: "GPT-6 Sol", region: "intl", cur: "USD", inUSD: 2, outUSD: 10, apiCache: 0.2,
    note: "缓存输入 $0.20；长上下文 $4/$15；Fast $4/$20",
    url: "https://developers.openai.com/api/docs/pricing" },
  { vendor: "OpenAI", model: "gpt-6-luna", label: "GPT-6 Luna", region: "intl", cur: "USD", inUSD: 0.1, outUSD: 0.5, apiCache: 0.01,
    note: "缓存输入 $0.01；长上下文 $0.20/$0.75；Batch $0.05/$0.25",
    url: "https://developers.openai.com/api/docs/pricing" },
  { vendor: "OpenAI", model: "gpt-5.6-sol", label: "GPT-5.6 Sol", region: "intl", cur: "USD", inUSD: 4, outUSD: 20, apiCache: 0.4,
    note: "缓存输入 $0.40；长上下文 $8/$30；促销价至少延续至 2026-11-21",
    url: "https://developers.openai.com/api/docs/pricing" },
  { vendor: "OpenAI", model: "gpt-5.6-terra", label: "GPT-5.6 Terra", region: "intl", cur: "USD", inUSD: 2, outUSD: 12, apiCache: 0.2,
    note: "缓存输入 $0.20；长上下文 $4/$18",
    url: "https://developers.openai.com/api/docs/pricing" },
  { vendor: "OpenAI", model: "gpt-5.6-luna", label: "GPT-5.6 Luna", region: "intl", cur: "USD", inUSD: 0.2, outUSD: 1.2, apiCache: 0.02,
    note: "缓存输入 $0.02；长上下文 $0.40/$1.80",
    url: "https://developers.openai.com/api/docs/pricing" },
  { vendor: "OpenAI", model: "gpt-5.3-codex（编程向）", label: "GPT-5.3-Codex", region: "intl", cur: "USD", inUSD: 1.75, outUSD: 14, apiCache: 0.175,
    note: "缓存输入 $0.175；Fast 模式 $3.50/$28；官方于 2026-10-01 标记弃用，计划 2027-04-01 从 API 移除，建议迁移 gpt-6-sol；当前 API 价格不变。",
    url: "https://developers.openai.com/api/docs/pricing" },
  { vendor: "Google", model: "Gemini 3.1 Pro Preview", label: "Gemini 3.1 Pro", region: "intl", cur: "USD", inUSD: 2, outUSD: 12, apiCache: 0.2,
    note: "prompt ≤200K 档；缓存 $0.20 + 存储 $4.50/1M/小时；Batch/Flex $1/$6；参考 Gemini 3.8 Flash $0.75/$3.75 介绍价至 2026-12-31，2027-01-01 起 $1.50/$7.50",
    url: "https://ai.google.dev/gemini-api/docs/pricing" },
  { vendor: "Google", model: "Gemini 4 Argon", label: "Gemini 4 Argon", region: "intl", cur: "USD", inUSD: 4, outUSD: 20, apiCache: 0.2,
    note: "Standard 每百万 tokens：输入 $4、输出（含 thinking）$20、缓存 $0.20（2026-11-30 及以前介绍价 $2 / $10 / $0.10）。Batch 与 Flex $2 / $10 / $0.10，Priority $7.20 / $36 / $0.36。只支持隐式缓存；1M 统一输入输出上下文；免费层不可用。",
    url: "https://ai.google.dev/gemini-api/docs/pricing" },
  { vendor: "Z.ai", model: "GLM-5.3", label: "GLM-5.3 (Z.ai)", region: "intl", cur: "USD", inUSD: 1.4, outUSD: 4.4, apiCache: 0.26,
    note: "缓存输入 $0.26；GLM-5.3-Flash $0.15/$0.50、缓存 $0.03；FlashX $0.37/$1.25",
    url: "https://docs.z.ai/guides/overview/pricing.md" },
  { vendor: "DeepSeek", model: "deepseek-flash (V4.1-Flash)", label: "DeepSeek Flash", region: "intl", cur: "USD", inUSD: 0.15, outUSD: 0.6, apiCache: 0.003,
    note: "分时计价，表中取低峰价；高峰（UTC 周一至五 01:00–04:00、06:00–10:00）输入 $0.30 / 输出 $1.20；缓存命中输入 $0.003–0.006",
    url: "https://api-docs.deepseek.com/quick_start/pricing" },
  { vendor: "DeepSeek", model: "deepseek-v4-pro (V4-Pro-0813)", label: "DeepSeek V4-Pro", region: "intl", cur: "USD", inUSD: 0.66, outUSD: 1.98, apiCache: 0.022,
    note: "分时计价，表中取低峰价；高峰输入 $1.32 / 输出 $3.96；缓存命中低峰 $0.022 / 高峰 $0.044",
    url: "https://api-docs.deepseek.com/quick_start/pricing" },

  /* ---- 国内（CNY per 1M tokens） ---- */
  { vendor: "智谱 BigModel", model: "GLM-5.3", label: "GLM-5.3 (BigModel)", region: "cn", cur: "CNY", inCNY: 8, outCNY: 28, apiCache: 2,
    note: "缓存命中 ¥2；上下文 1M；Batch 5 折；GLM-5.3-Flash ¥0.8/¥2.8、FlashX ¥2/¥7、GLM-5.2 同价 ¥8/¥28；无独立 Coding 变体（编程能力经 GLM Coding Plan 提供）",
    url: "https://docs.bigmodel.cn/cn/guide/start/pricing.md" },
  { vendor: "月之暗面 Kimi", model: "Kimi K3（kimi-k3）", label: "Kimi K3", region: "cn", cur: "CNY", inCNY: 20, outCNY: 100, apiCache: 2,
    note: "输入为缓存未命中价，命中 ¥2；缓存写入 ¥20（5min TTL）；上下文 1,048,576；K3 定位'长程编程与端到端知识工作'旗舰；无订阅制",
    url: "https://platform.kimi.com/docs/pricing/chat.md" },
  { vendor: "月之暗面 Kimi", model: "Kimi K2.7-Code", label: "Kimi K2.7-Code", region: "cn", cur: "CNY", inCNY: 6.5, outCNY: 27, apiCache: 1.3,
    note: "缓存命中 ¥1.30；上下文 262,144；highspeed 版 ¥2.6/¥13 入、¥54 出；当前在售编程专用模型",
    url: "https://platform.kimi.com/docs/pricing/chat.md" },
  { vendor: "MiniMax", model: "MiniMax-M3", label: "MiniMax M3", region: "cn", cur: "CNY", inCNY: 2.1, outCNY: 8.4, apiCache: 0.42,
    note: "≤512K 输入档、'永久五折'标价（划线原价 ¥4.20/¥16.80）；>512K 档 ¥4.20/¥16.80；优先档 1.5 倍",
    url: "https://platform.minimax.cn/docs/guides/pricing-paygo.md" },
  { vendor: "MiniMax", model: "MiniMax-M2.7", label: "MiniMax M2.7", region: "cn", cur: "CNY", inCNY: 2.1, outCNY: 8.4, apiCache: 0.42,
    note: "缓存读 ¥0.42、写 ¥2.625；highspeed ¥4.2/¥16.8",
    url: "https://platform.minimax.cn/docs/guides/pricing-paygo.md" },
  { vendor: "阿里云百炼", model: "qwen3-coder-next", label: "Qwen3-Coder-Next", region: "cn", cur: "CNY", inCNY: 1, outCNY: 4,
    note: "≤32K 档；32K-128K ¥1.5/¥6；128K-256K ¥2.5/¥10；上下文 262,144；不支持缓存",
    url: "https://docs.bailian.console.aliyun.com/zh/model-studio/qwen3-coder-next.md" },
  { vendor: "阿里云百炼", model: "qwen3-coder-plus", label: "Qwen3-Coder-Plus", region: "cn", cur: "CNY", inCNY: 4, outCNY: 16, apiCache: 0.8,
    note: "≤32K 档；32K-128K ¥6/¥24；256K-1M ¥20/¥200；上下文 1M；缓存命中 ¥0.8",
    url: "https://docs.bailian.console.aliyun.com/zh/model-studio/qwen3-coder-plus.md" },
  { vendor: "阿里云百炼", model: "qwen3-coder-flash", label: "Qwen3-Coder-Flash", region: "cn", cur: "CNY", inCNY: 1, outCNY: 4,
    note: "≤32K 档；256K-1M ¥5/¥25；上下文 1M；缓存命中 ¥0.2–¥1；参考旗舰 qwen3.8-max ¥12/¥36",
    url: "https://docs.bailian.console.aliyun.com/zh/model-studio/qwen3-coder-flash.md" },
  { vendor: "火山引擎（豆包/方舟）", model: "doubao-seed-2.0-code", label: "doubao-2.0-code", region: "cn", cur: "CNY", inCNY: 3.2, outCNY: 16, apiCache: 0.64,
    note: "[0,32]千 token 档；32K-128K ¥4.8/¥24；128K-256K ¥9.6/¥48；缓存命中 ¥0.64；批量约 5 折",
    url: "https://docs.volcengine.com/docs/ark/model-pricing?lang=zh" },
  { vendor: "火山引擎（豆包/方舟）", model: "doubao-seed-2.1-pro", label: "doubao-2.1-pro", region: "cn", cur: "CNY", inCNY: 6, outCNY: 30,
    note: "单档价；2.1-lite ¥0.8/¥2.7、2.1-turbo ¥3/¥15",
    url: "https://docs.volcengine.com/docs/ark/model-pricing?lang=zh" },
  { vendor: "阶跃星辰 StepFun", model: "step-5-preview", label: "step-5-preview", region: "cn", cur: "CNY", inCNY: 7, outCNY: 20, apiCache: 0.35,
    note: "缓存命中 ¥0.35；2026 年 9 月新发布旗舰预览（600B MoE、1M 上下文）",
    url: "https://platform.stepfun.com/docs/zh/guides/pricing/details.md" },
  { vendor: "阶跃星辰 StepFun", model: "step-3.7-flash", label: "step-3.7-flash", region: "cn", cur: "CNY", inCNY: 1.35, outCNY: 8.1, apiCache: 0.27,
    note: "缓存命中 ¥0.27；多模态推理（256K）；step-3.5-flash ¥0.7/¥2.1",
    url: "https://platform.stepfun.com/docs/zh/guides/pricing/details.md" },
  { vendor: "硅基流动 SiliconFlow", model: "zai-org/GLM-5.3", label: "GLM-5.3 [硅基]", region: "cn", cur: "CNY", inCNY: 8, outCNY: 28,
    note: "硅基流动官方实时价：输入 ¥8 / 输出 ¥28 / 缓存命中 ¥2，每百万 tokens；与 BigModel 标准直连价同档。",
    url: "https://cloud-rd.siliconflow.cn/pricing", apiCache: 2 },
  { vendor: "硅基流动 SiliconFlow", model: "moonshotai/Kimi-K2.7-Code", label: "Kimi K2.7-Code [硅基]", region: "cn", cur: "CNY", inCNY: 6.5, outCNY: 27,
    note: "与 Moonshot 直连未命中价一致；Kimi-K2.6 同价",
    url: "https://siliconflow.cn/models" },
  { vendor: "硅基流动 SiliconFlow", model: "deepseek-ai/DeepSeek-V4-Pro", label: "DeepSeek V4-Pro [硅基]", region: "cn", cur: "CNY", inCNY: 12, outCNY: 24,
    note: "DeepSeek-V4-Flash ¥1/¥2、DeepSeek-V3.2 ¥2/¥3",
    url: "https://siliconflow.cn/models" },
  { vendor: "硅基流动 SiliconFlow", model: "Qwen/Qwen3.8-27B", label: "Qwen3.8-27B [硅基]", region: "cn", cur: "CNY", inCNY: 3, outCNY: 12,
    note: "硅基流动官方实时价 ¥3 输入 / ¥12 输出，每百万 tokens；Qwen/Qwen3.8-27B，未公布缓存价。",
    url: "https://cloud-rd.siliconflow.cn/pricing" },
  { vendor: "阿里云百炼", model: "qwen3.8-flash", label: "qwen3.8-flash-next", region: "cn", cur: "CNY", inCNY: 0.8, outCNY: 2.7, apiCache: 0.1,
    note: "开放权重名 Qwen3.8-Flash-Next，线上计费 ID 为 qwen3.8-flash；华北2 原价，缓存命中 ¥0.1，显式缓存创建 ¥1.25；2026-08-27 自 ¥1/¥3 下调。QwenCloud/OpenRouter 国际挂牌 $0.15/$0.47，缓存读 $0.016、写 $0.20",
    url: "https://help.aliyun.com/zh/model-studio/qwen3-8-flash" },
  { vendor: "腾讯云 TokenHub", model: "hy3", label: "Hy3", region: "cn", cur: "CNY", inCNY: 1, outCNY: 4, apiCache: 0.25,
    note: "缓存命中 ¥0.25。OpenRouter tencent/hy3 挂牌 $0.132/$0.528，缓存 $0.033（与刊例按汇率大致同档）",
    url: "https://cloud.tencent.com/document/product/1823/130055" },
  { vendor: "腾讯云 TokenHub", model: "hy4-preview", label: "Hy4-preview", region: "cn", cur: "CNY", inCNY: 6, outCNY: 18, apiCache: 0.3,
    note: "缓存命中 ¥0.3。OpenRouter tencent/hy4-preview 挂牌 $0.834/$2.501，缓存 $0.042",
    url: "https://cloud.tencent.com/document/product/1823/130055" },
  { vendor: "小米 MiMo", model: "mimo-v2.6-flash", label: "mimo-v2.6-flash", region: "cn", cur: "CNY", inCNY: 1, outCNY: 2, apiCache: 0.02,
    note: "缓存命中 ¥0.02，缓存写入限时免费，联网搜索按调用另收费。美元挂牌 $0.14/$0.28，缓存 $0.0028。",
    url: "https://mimo.mi.com/docs/zh-CN/price/pay-as-you-go" },
  { vendor: "小米 MiMo", model: "mimo-v2.6-pro", label: "mimo-v2.6-pro", region: "cn", cur: "CNY", inCNY: 3, outCNY: 6, apiCache: 0.025,
    note: "缓存命中 ¥0.025，缓存写入限时免费，联网搜索按调用另收费。美元挂牌 $0.435/$0.87，缓存 $0.0036。",
    url: "https://mimo.mi.com/docs/zh-CN/price/pay-as-you-go" },
  { vendor: "Meta", model: "Muse Wonder", label: "Muse Wonder", region: "intl", cur: "USD", inUSD: 4, outUSD: 20, apiCache: 0.2,
    note: "1M 上下文，无长上下文加价；API 仅 Standard，无 Contributor 折扣；网页搜索 $2.50/千次另计；韩国目前不可用",
    url: "https://dev.meta.ai/docs/pricing-rate-limits" },
  { vendor: "Meta", model: "Muse Spark 1.3", label: "Muse Spark", region: "intl", cur: "USD", inUSD: 1.25, outUSD: 4.25, apiCache: 0.15,
    note: "Standard 1.3 / 1.2 / 1.1 同价；1M 上下文，无长上下文加价；Contributor 仅 1.3 / 1.2：输入 $0.10、输出 $0.20、缓存 $0.002，内容可用于训练。2026-12-16 太平洋时间 08:00 起，muse-spark-1.3-contributor 与 muse-spark-1.2-contributor 从 Model API 和 Muse Code 按量计费中移除，其后请求会失败，应改用 Standard 标识并按 Standard 价计费。Muse Code 订阅中的 Contributor 模式不受这次下线影响。网页搜索 $2.50/千次另计",
    url: "https://dev.meta.ai/docs/pricing-rate-limits" },
  {"vendor":"Anthropic","model":"Claude Fable 5.2","label":"Claude Fable 5.2","region":"intl","cur":"USD","inUSD":8,"outUSD":40,"apiCache":0.2,"note":"标准 API 价，缓存列为命中读取。","url":"https://platform.claude.com/docs/en/about-claude/pricing.md"},
  {"vendor":"Anthropic","model":"Claude Mythos 5.2","label":"Claude Mythos 5.2","region":"intl","cur":"USD","inUSD":8,"outUSD":40,"apiCache":0.2,"note":"官网标注 limited availability。标准 API 价，缓存列为命中读取。","url":"https://platform.claude.com/docs/en/about-claude/pricing.md"},
  {"vendor":"Google","model":"Gemini 4 Carbon","label":"Gemini 4 Carbon","region":"intl","cur":"USD","inUSD":4,"outUSD":20,"apiCache":0.2,"note":"Standard 每百万 tokens：输入 $4、输出（含 thinking）$20、缓存 $0.20（2026-11-30 及以前介绍价 $2 / $10 / $0.10）。Batch 与 Flex $2 / $10 / $0.10，Priority $7.20 / $36 / $0.36。只支持隐式缓存；免费层不可用。","url":"https://aistudio.google.com/docs/pricing.md"},
  {"vendor":"Google","model":"Gemini 4 Hydrogen","label":"Gemini 4 Hydrogen","region":"intl","cur":"USD","inUSD":1.5,"outUSD":7.5,"apiCache":0.075,"note":"Standard 付费档，每百万 tokens；缓存价格为输入缓存命中。","url":"https://aistudio.google.com/docs/pricing.md"},
  {"vendor":"OpenAI","model":"gpt-6.2-astra","label":"gpt-6.2-astra","region":"intl","cur":"USD","inUSD":8,"outUSD":40,"apiCache":0.4,"note":"标准档短上下文，长上下文和其他服务档另计。","url":"https://developers.openai.com/api/docs/pricing.md"},
  {"vendor":"OpenAI","model":"gpt-6.2-sol","label":"gpt-6.2-sol","region":"intl","cur":"USD","inUSD":2,"outUSD":10,"apiCache":0.1,"note":"标准档短上下文，长上下文和其他服务档另计。","url":"https://developers.openai.com/api/docs/pricing.md"},
  {"vendor":"OpenAI","model":"gpt-6.1-terra","label":"gpt-6.1-terra","region":"intl","cur":"USD","inUSD":1,"outUSD":5,"apiCache":0.05,"note":"标准档短上下文，长上下文和其他服务档另计。","url":"https://developers.openai.com/api/docs/pricing.md"},
  {"vendor":"Google","model":"Gemini 4 Neon","label":"Gemini 4 Neon","region":"intl","cur":"USD","inUSD":3,"outUSD":15,"apiCache":0.15,"note":"Standard 付费档，每百万 tokens；缓存价格为输入缓存命中。","url":"https://aistudio.google.com/docs/pricing.md"},
  { vendor: "MiniMax", model: "MiniMax-M4", label: "MiniMax M4", region: "cn", cur: "CNY", inCNY: 5, outCNY: 20, apiCache: 0.3, note: "中国站实时 API，缓存单价指缓存读取。M Plan 订阅另计。", url: "https://platform.minimax.cn/docs/pricing/overview.md" },
  { vendor: "MiniMax", model: "MiniMax-M3.1-Flash", label: "MiniMax M3.1 Flash", region: "cn", cur: "CNY", inCNY: 1, outCNY: 4, apiCache: 0.1, note: "中国站实时 API，缓存单价指缓存读取。", url: "https://platform.minimax.cn/docs/pricing/overview.md" },
  { vendor: "月之暗面 Kimi", model: "kimi-k3.1-pro", label: "Kimi K3.1 Pro", region: "cn", cur: "CNY", inCNY: 13, outCNY: 68, apiCache: 1.3, note: "缓存写入另计，5 分钟 ¥13、1 小时 ¥26。与 Kimi Code 会员分开。", url: "https://www.kimi.com/resources/kimi-k3-1-pro-pricing" },
  { vendor: "月之暗面 Kimi", model: "kimi-k3.1-pro-highspeed", label: "Kimi K3.1 Pro Highspeed", region: "cn", cur: "CNY", inCNY: 26, outCNY: 136, apiCache: 1.3, note: "缓存写入另计，5 分钟 ¥26、1 小时 ¥52。高速版命中价与标准版相同。", url: "https://www.kimi.com/resources/kimi-k3-1-pro-pricing" },
  { vendor: "MiniMax", model: "MiniMax-M4-Highspeed", label: "MiniMax M4 Highspeed", region: "intl", cur: "USD", inUSD: 1.6, outUSD: 6.2, apiCache: 0.1, note: "国际站按量价。模型目录写仅按量付费。中国站单价本次未打开。", url: "https://platform.minimax.io/docs/pricing/overview" },
  { vendor: "Proton", model: "Lumo Lite", label: "Lumo Lite", region: "intl", cur: "USD", inUSD: 0.25, outUSD: 1, apiCache: 0.03, note: "含在 Ultra 的每月 $50 credits 与商业方案的每用户 $5 credits 中，用尽后按此价从余额扣除。", url: "https://proton.me/blog/lumo-code-api" },
  { vendor: "Proton", model: "Lumo Max", label: "Lumo Max", region: "intl", cur: "USD", inUSD: 1.5, outUSD: 5, apiCache: 0.3, note: "含在 Ultra 的每月 $50 credits 与商业方案的每用户 $5 credits 中，用尽后按此价从余额扣除。", url: "https://proton.me/blog/lumo-code-api" }
];

/* 费用计算器的默认模型：按身份固定，不随 API_PRICES 顺序变化。
   分享链接省略默认值，调整数组顺序不能让旧链接悄悄换成别的模型；校验器要求它是已确认价格的条目。 */
const CALC_DEFAULT_API = { vendor: "Anthropic", model: "Claude Sonnet 5.5" };

/* 额度表里的官方 API 按量对照。apiIn/apiOut/apiCache 为每百万 tokens 的低峰牌价（无峰谷则用刊例价）。
 * 与 API_PRICES 是同一批官方价：改价时两处一起改。Flash 等未单列进行情图的型号只写在这里。 */
/** @type {PaygReference[]} */
const PAYG_REFERENCES = [
  { vendor: "DeepSeek", model: "deepseek-flash", cur: "USD", apiIn: 0.15, apiOut: 0.6, apiCache: 0.003,
    note: "官方低峰价，模型请求名 deepseek-flash；工作日高峰输入 $0.30 / 输出 $1.20 / 缓存 $0.006；中国法定节假日全天低峰。",
    source: "api-docs.deepseek.com", url: "https://api-docs.deepseek.com/quick_start/pricing" },
  { vendor: "DeepSeek", model: "deepseek-v4-pro", cur: "USD", apiIn: 0.66, apiOut: 1.98, apiCache: 0.022,
    note: "官方低峰价。高峰输入 $1.32 / 输出 $3.96 / 缓存 $0.044。无订阅计划。",
    source: "api-docs.deepseek.com", url: "https://api-docs.deepseek.com/quick_start/pricing" },
  { vendor: "Z.ai", model: "GLM-5.3", cur: "USD", apiIn: 1.4, apiOut: 4.4, apiCache: 0.26,
    note: "Z.ai 国际站 API 刊例。同一模型另有 GLM Coding Plan 订阅。",
    source: "docs.z.ai", url: "https://docs.z.ai/guides/overview/pricing.md" },
  { vendor: "Z.ai", model: "GLM-5.3-Flash", cur: "USD", apiIn: 0.15, apiOut: 0.5, apiCache: 0.03,
    note: "Z.ai 国际站 API 刊例。缓存输入 $0.03。",
    source: "docs.z.ai", url: "https://docs.z.ai/guides/overview/pricing.md" },
  { vendor: "智谱 BigModel", model: "GLM-5.3", cur: "CNY", apiIn: 8, apiOut: 28, apiCache: 2,
    note: "智谱开放平台 API 刊例。同一模型另有 GLM Coding Plan。",
    source: "docs.bigmodel.cn", url: "https://docs.bigmodel.cn/cn/guide/start/pricing.md" },
  { vendor: "智谱 BigModel", model: "GLM-5.3-Flash", cur: "CNY", apiIn: 0.8, apiOut: 2.8, apiCache: 0.23,
    note: "智谱开放平台 API 刊例。缓存命中 ¥0.23。",
    source: "docs.bigmodel.cn", url: "https://docs.bigmodel.cn/cn/guide/start/pricing.md" },
  { vendor: "月之暗面 Kimi", model: "Kimi K3", cur: "CNY", apiIn: 20, apiOut: 100, apiCache: 2,
    note: "开放平台按量。缓存写入另计 ¥20（5 分钟）。另有 Kimi Code Plan，额度未公布。",
    source: "platform.kimi.com", url: "https://platform.kimi.com/docs/pricing/chat.md" },
  { vendor: "月之暗面 Kimi", model: "Kimi K2.7-Code", cur: "CNY", apiIn: 6.5, apiOut: 27, apiCache: 1.3,
    note: "开放平台编程模型按量。高速版约为两倍：输入 ¥13 / 输出 ¥54 / 缓存 ¥2.6。",
    source: "platform.kimi.com", url: "https://platform.kimi.com/" },
  { vendor: "MiniMax", model: "MiniMax-M3", cur: "CNY", apiIn: 2.1, apiOut: 8.4, apiCache: 0.42,
    note: "≤512K 输入档、永久五折后的价（划线 ¥4.20 / ¥16.80 / 缓存 ¥0.84）。超过 512K 为 ¥4.20 / ¥16.80。另有 Token Plan。",
    source: "platform.minimax.cn", url: "https://platform.minimax.cn/docs/guides/pricing-paygo.md" },
  { vendor: "阿里云百炼", model: "qwen3-coder-plus", cur: "CNY", apiIn: 4, apiOut: 16, apiCache: 0.8,
    note: "≤32K 档、隐式缓存。32K–128K 为 ¥6 / ¥24 / 缓存 ¥1.2；256K–1M 输出 ¥200。另有百炼 Coding Plan。",
    source: "help.aliyun.com", url: "https://help.aliyun.com/zh/model-studio/qwen3-coder-plus" },
];

/* ============================================================
 * 额度深度对比原始数据（METRICS_RAW）
 * 用于计算 TPS / 5h·周·月 的 tokens、额度价值、额度倍率
 *
 * 计算方法（app.js 中实现）：
 *   有效输入价 = 0.95 × cacheHit + 0.05 × apiIn   （95% 缓存命中）
 *   均价/M    = 0.8 × 有效输入价 + 0.2 × apiOut    （80%输入/20%输出）
 *   5h tokens / 周 tokens / 月 tokens：
 *     官方周 tokens：5h = 周 / 5，月 = 周 × 4.33
 *     请求数制：分别采用 reqPer5h、reqPerWk、reqPerMo；有月上限时不再用周 × 4.33
 *   额度价值  = tokens(M) × 均价
 *   额度倍率  = 该时段额度价值 / (月费 × 该时段占月比例)
 *   credits 且写了 apiIn/apiOut/apiCache：月 tokens = 额度面值 ÷ 均价，再均摊到周
 *     （面值仍按官方 credits；tokens 是牌价折算，不是官方配额；月池不能推出5h上限）
 *     5h 占比 = 1 / (4.33 × 5)，周占比 = 1 / 4.33，月占比 = 1
 *
 * 价格与币种（priceM/cur）经 ref 字段引用 PLANS 中对应计划（单一数据源）：
 * 改价只改 PLANS；ref 无法解析时页面告警并跳过该行，不中断其余区块。
 * ============================================================ */
/* 个人订阅白天每 token 消耗的 Credits。独立于普通 API 的人民币单价，按官网系数复算共享池。 */
const MIMO_TOKEN_RATES = {
  sourceId: "official-mimo-credits-20261212",
  rates: [
    { model: "mimo-v2.6-pro", cached: 2.5, input: 300, output: 600 },
    { model: "mimo-v2.6-flash", cached: 2, input: 100, output: 200 },
    { model: "mimo-v2.6-pro-ultraspeed", cached: 25, input: 3000, output: 6000 },
  ],
};
/** @type {QuotaRow[]} */
const METRICS_RAW = [
  /* ---- 智谱 BigModel V3（2026-07-30 新版积分制） ----
     weeklyChart: false —— 国内 BigModel 与 Z.ai 同代 GLM 套餐公布的是同一组每周 tokens，
     每周 tokens 图只画 Z.ai 一遍；额度深度对比表不受此标记影响。 */
  { vendor: "智谱 BigModel", plan: "GLM Coding V3 Lite", ver: "V3", model: "GLM-5.3",
    region: "cn",
    ref: "plan-0157",
    weeklyChart: false,
    wkLowM: 15.7035, wkHighM: 31.407, vendorWkLowM: 48, vendorWkHighM: 104,
    apiIn: 8, apiOut: 28, apiCache: 2,
    tps: "~150(估)", source: "docs.bigmodel.cn",
    note: "系数折算：每周 10,000 积分 ÷ 每百万 tokens 636.8 积分（GLM-5.3 抵扣系数 输入/缓存/输出 6.9 / 1.7 / 24，按 95% 缓存、80/20）；上限按非高峰积分 5 折。官方另给出按其自身用量假设的 48–104M/周 估算，只在每周 tokens 图展示，不用于排行和推荐" },
  { vendor: "智谱 BigModel", plan: "GLM Coding V3 Pro", ver: "V3", model: "GLM-5.3",
    region: "cn",
    ref: "plan-0158",
    weeklyChart: false,
    wkLowM: 94.2211, wkHighM: 188.4422, vendorWkLowM: 290, vendorWkHighM: 627,
    apiIn: 8, apiOut: 28, apiCache: 2,
    tps: "~150(估)", source: "docs.bigmodel.cn",
    note: "系数折算：每周 60,000 积分 ÷ 每百万 tokens 636.8 积分（GLM-5.3 抵扣系数 输入/缓存/输出 6.9 / 1.7 / 24，按 95% 缓存、80/20）；上限按非高峰积分 5 折。官方另给出按其自身用量假设的 290–627M/周 估算，只在每周 tokens 图展示，不用于排行和推荐" },
  { vendor: "智谱 BigModel", plan: "GLM Coding V3 Pro", ver: "V3", model: "GLM-5.3-Flash",
    region: "cn",
    ref: "plan-0158",
    weeklyChart: false,
    wkLowM: 283.3396, wkHighM: 566.6793, vendorWkLowM: 877, vendorWkHighM: 1901,
    apiIn: 0.8, apiOut: 2.8, apiCache: 0.23,
    tps: "~300(估)", source: "docs.bigmodel.cn",
    note: "系数折算：每周 60,000 积分 ÷ 每百万 tokens 211.76 积分（GLM-5.3-Flash 抵扣系数 输入/缓存/输出 2.3 / 0.56 / 8，按 95% 缓存、80/20）；上限按非高峰积分 5 折。官方另给出按其自身用量假设的 877–1,901M/周 估算，只在每周 tokens 图展示，不用于排行和推荐" },
  { vendor: "智谱 BigModel", plan: "GLM Coding V3 Max", ver: "V3", model: "GLM-5.3",
    region: "cn",
    ref: "plan-0159",
    weeklyChart: false,
    wkLowM: 219.8492, wkHighM: 439.6985, vendorWkLowM: 676, vendorWkHighM: 1463,
    apiIn: 8, apiOut: 28, apiCache: 2,
    tps: "~150(估)", source: "docs.bigmodel.cn",
    note: "系数折算：每周 140,000 积分 ÷ 每百万 tokens 636.8 积分（GLM-5.3 抵扣系数 输入/缓存/输出 6.9 / 1.7 / 24，按 95% 缓存、80/20）；上限按非高峰积分 5 折。官方另给出按其自身用量假设的 676–1,463M/周 估算，只在每周 tokens 图展示，不用于排行和推荐" },
  { vendor: "智谱 BigModel", plan: "GLM Coding V3 Max", ver: "V3", model: "GLM-5.3-Flash",
    region: "cn",
    ref: "plan-0159",
    weeklyChart: false,
    wkLowM: 661.1258, wkHighM: 1322.2516, vendorWkLowM: 2047, vendorWkHighM: 4433,
    apiIn: 0.8, apiOut: 2.8, apiCache: 0.23,
    tps: "~300(估)", source: "docs.bigmodel.cn",
    note: "系数折算：每周 140,000 积分 ÷ 每百万 tokens 211.76 积分（GLM-5.3-Flash 抵扣系数 输入/缓存/输出 2.3 / 0.56 / 8，按 95% 缓存、80/20）；上限按非高峰积分 5 折。官方另给出按其自身用量假设的 2,047–4,433M/周 估算，只在每周 tokens 图展示，不用于排行和推荐" },

  /* ---- 智谱 BigModel V2（老用户续费价；额度按 prompt 次数，不同于 V3 积分） ---- */
  { vendor: "智谱 BigModel", plan: "GLM Coding V2 Lite(老用户)", ver: "V2", model: "GLM-5.3",
    region: "cn",
    ref: "plan-0154",
    weeklyChart: false,
    reqPer5h: 80, reqPerWk: 400,
    apiIn: 8, apiOut: 28, apiCache: 2,
    tps: "~150(估)", source: "docs.bigmodel.cn",
    note: "V2 老用户档按官方 prompt 次数计（每 5 小时约 80 次、每周约 400 次），按页面统一的每次请求 tokens 折算，与 V3 积分额度不同" },
  { vendor: "智谱 BigModel", plan: "GLM Coding V2 Pro(老用户)", ver: "V2", model: "GLM-5.3",
    region: "cn",
    ref: "plan-0155",
    weeklyChart: false,
    reqPer5h: 400, reqPerWk: 2000,
    apiIn: 8, apiOut: 28, apiCache: 2,
    tps: "~150(估)", source: "docs.bigmodel.cn",
    note: "V2 老用户档按官方 prompt 次数计（每 5 小时约 400 次、每周约 2,000 次），按页面统一的每次请求 tokens 折算，与 V3 积分额度不同" },
  { vendor: "智谱 BigModel", plan: "GLM Coding V2 Max(老用户)", ver: "V2", model: "GLM-5.3",
    region: "cn",
    ref: "plan-0156",
    weeklyChart: false,
    reqPer5h: 1600, reqPerWk: 8000,
    apiIn: 8, apiOut: 28, apiCache: 2,
    tps: "~150(估)", source: "docs.bigmodel.cn",
    note: "V2 老用户档按官方 prompt 次数计（每 5 小时约 1,600 次、每周约 8,000 次），按页面统一的每次请求 tokens 折算，与 V3 积分额度不同" },

  /* ---- Z.ai V3（积分制，USD） ---- */
  { vendor: "Z.ai", plan: "GLM Coding V3 Lite", ver: "V3", model: "GLM-5.3",
    region: "intl",
    ref: "plan-0031",
    wkLowM: 15.7035, wkHighM: 31.407, vendorWkLowM: 48, vendorWkHighM: 104,
    apiIn: 1.4, apiOut: 4.4, apiCache: 0.26,
    tps: "~150(估)", source: "docs.z.ai",
    note: "系数折算：每周 10,000 积分 ÷ 每百万 tokens 636.8 积分（GLM-5.3 抵扣系数 输入/缓存/输出 6.9 / 1.7 / 24，按 95% 缓存、80/20）；上限按非高峰积分 5 折。官方另给出按其自身用量假设的 48–104M/周 估算，只在每周 tokens 图展示，不用于排行和推荐" },
  { vendor: "Z.ai", plan: "GLM Coding V3 Pro", ver: "V3", model: "GLM-5.3",
    region: "intl",
    ref: "plan-0032",
    wkLowM: 94.2211, wkHighM: 188.4422, vendorWkLowM: 290, vendorWkHighM: 627,
    apiIn: 1.4, apiOut: 4.4, apiCache: 0.26,
    tps: "~150(估)", source: "docs.z.ai",
    note: "系数折算：每周 60,000 积分 ÷ 每百万 tokens 636.8 积分（GLM-5.3 抵扣系数 输入/缓存/输出 6.9 / 1.7 / 24，按 95% 缓存、80/20）；上限按非高峰积分 5 折。官方另给出按其自身用量假设的 290–627M/周 估算，只在每周 tokens 图展示，不用于排行和推荐" },
  { vendor: "Z.ai", plan: "GLM Coding V3 Pro", ver: "V3", model: "GLM-5.3-Flash",
    region: "intl",
    ref: "plan-0032",
    wkLowM: 283.3396, wkHighM: 566.6793, vendorWkLowM: 877, vendorWkHighM: 1901,
    apiIn: 0.15, apiOut: 0.50, apiCache: 0.03,
    tps: "~300(估)", source: "docs.z.ai",
    note: "系数折算：每周 60,000 积分 ÷ 每百万 tokens 211.76 积分（GLM-5.3-Flash 抵扣系数 输入/缓存/输出 2.3 / 0.56 / 8，按 95% 缓存、80/20）；上限按非高峰积分 5 折。官方另给出按其自身用量假设的 877–1,901M/周 估算，只在每周 tokens 图展示，不用于排行和推荐" },
  { vendor: "Z.ai", plan: "GLM Coding V3 Max", ver: "V3", model: "GLM-5.3",
    region: "intl",
    ref: "plan-0033",
    wkLowM: 219.8492, wkHighM: 439.6985, vendorWkLowM: 676, vendorWkHighM: 1463,
    apiIn: 1.4, apiOut: 4.4, apiCache: 0.26,
    tps: "~150(估)", source: "docs.z.ai",
    note: "系数折算：每周 140,000 积分 ÷ 每百万 tokens 636.8 积分（GLM-5.3 抵扣系数 输入/缓存/输出 6.9 / 1.7 / 24，按 95% 缓存、80/20）；上限按非高峰积分 5 折。官方另给出按其自身用量假设的 676–1,463M/周 估算，只在每周 tokens 图展示，不用于排行和推荐" },
  { vendor: "Z.ai", plan: "GLM Coding V3 Max", ver: "V3", model: "GLM-5.3-Flash",
    region: "intl",
    ref: "plan-0033",
    wkLowM: 661.1258, wkHighM: 1322.2516, vendorWkLowM: 2047, vendorWkHighM: 4433,
    apiIn: 0.15, apiOut: 0.50, apiCache: 0.03,
    tps: "~300(估)", source: "docs.z.ai",
    note: "系数折算：每周 140,000 积分 ÷ 每百万 tokens 211.76 积分（GLM-5.3-Flash 抵扣系数 输入/缓存/输出 2.3 / 0.56 / 8，按 95% 缓存、80/20）；上限按非高峰积分 5 折。官方另给出按其自身用量假设的 2,047–4,433M/周 估算，只在每周 tokens 图展示，不用于排行和推荐" },

  /* ---- MiniMax Token Plan（第三方估算 tokens，按 M3 计） ---- */
  { vendor: "MiniMax", plan: "Token Plan Plus", ver: "—", model: "MiniMax-M3",
    region: "cn",
    ref: "plan-0164",
    wkLowM: 138, wkHighM: 138,
    apiIn: 2.1, apiOut: 8.4, apiCache: 0.42,
    tps: "~200(估)", source: "platform.minimax.cn(第三方估算)",
    note: "tokens 为第三方估算(约6亿/月÷4.33)" },
  { vendor: "MiniMax", plan: "Token Plan Max", ver: "—", model: "MiniMax-M3",
    region: "cn",
    ref: "plan-0165",
    wkLowM: 416, wkHighM: 416,
    apiIn: 2.1, apiOut: 8.4, apiCache: 0.42,
    tps: "~200(估)", source: "platform.minimax.cn(第三方估算)",
    note: "tokens 为第三方估算(约18亿/月÷4.33)" },
  { vendor: "MiniMax", plan: "Token Plan Ultra", ver: "—", model: "MiniMax-M3",
    region: "cn",
    ref: "plan-0166",
    wkLowM: 1640, wkHighM: 1640,
    apiIn: 2.1, apiOut: 8.4, apiCache: 0.42,
    tps: "~200(估)", source: "platform.minimax.cn(第三方估算)",
    note: "tokens 为第三方估算(约71亿/月÷4.33)" },

  /* ---- 小米 Token Plan：官方每 token Credits 系数 × 按量刊例。夜间 0.8 倍未计入 ---- */
  { vendor: "小米 MiMo", plan: "Token Plan Lite", ver: "—", model: "mimo-v2.6-flash",
    region: "cn", ref: "plan-0167",
    wkLowM: 20.8015, wkHighM: 20.8015,
    apiIn: 1, apiOut: 2, apiCache: 0.02,
    tps: "未公布", source: "mimo.mi.com Token Plan / 按量",
    note: "系数折算：41 亿 Credits ÷（缓存 2 / 未命中 100 / 输出 200 Credits 每 token），按 95% 缓存、80/20 摊到周。未计夜间 0.8 倍。v2.5 系数相同、2026-10-21 下线，不单列" },
  { vendor: "小米 MiMo", plan: "Token Plan Lite", ver: "—", model: "mimo-v2.6-pro",
    region: "cn", ref: "plan-0167",
    wkLowM: 7.0716, wkHighM: 7.0716,
    apiIn: 3, apiOut: 6, apiCache: 0.025,
    tps: "未公布", source: "mimo.mi.com Token Plan / 按量",
    note: "系数折算：同一 41 亿 Credits 池，pro 系数为缓存 2.5 / 未命中 300 / 输出 600。与 flash 行额度价值相同、tokens 更少" },
  { vendor: "小米 MiMo", plan: "Token Plan Standard", ver: "—", model: "mimo-v2.6-flash",
    region: "cn", ref: "plan-0168",
    wkLowM: 55.8088, wkHighM: 55.8088,
    apiIn: 1, apiOut: 2, apiCache: 0.02,
    tps: "未公布", source: "mimo.mi.com Token Plan / 按量",
    note: "系数折算：110 亿 Credits，flash 系数同 Lite" },
  { vendor: "小米 MiMo", plan: "Token Plan Standard", ver: "—", model: "mimo-v2.6-pro",
    region: "cn", ref: "plan-0168",
    wkLowM: 18.9725, wkHighM: 18.9725,
    apiIn: 3, apiOut: 6, apiCache: 0.025,
    tps: "未公布", source: "mimo.mi.com Token Plan / 按量",
    note: "系数折算：110 亿 Credits，pro 系数同 Lite" },
  { vendor: "小米 MiMo", plan: "Token Plan Pro", ver: "—", model: "mimo-v2.6-flash",
    region: "cn", ref: "plan-0169",
    wkLowM: 192.7940, wkHighM: 192.7940,
    apiIn: 1, apiOut: 2, apiCache: 0.02,
    tps: "未公布", source: "mimo.mi.com Token Plan / 按量",
    note: "系数折算：380 亿 Credits，flash 系数同 Lite" },
  { vendor: "小米 MiMo", plan: "Token Plan Pro", ver: "—", model: "mimo-v2.6-pro",
    region: "cn", ref: "plan-0169",
    wkLowM: 65.5413, wkHighM: 65.5413,
    apiIn: 3, apiOut: 6, apiCache: 0.025,
    tps: "未公布", source: "mimo.mi.com Token Plan / 按量",
    note: "系数折算：380 亿 Credits，pro 系数同 Lite" },
  { vendor: "小米 MiMo", plan: "Token Plan Max", ver: "—", model: "mimo-v2.6-flash",
    region: "cn", ref: "plan-0170",
    wkLowM: 416.0291, wkHighM: 416.0291,
    apiIn: 1, apiOut: 2, apiCache: 0.02,
    tps: "未公布", source: "mimo.mi.com Token Plan / 按量",
    note: "系数折算：820 亿 Credits，flash 系数同 Lite" },
  { vendor: "小米 MiMo", plan: "Token Plan Max", ver: "—", model: "mimo-v2.6-pro",
    region: "cn", ref: "plan-0170",
    wkLowM: 141.4312, wkHighM: 141.4312,
    apiIn: 3, apiOut: 6, apiCache: 0.025,
    tps: "未公布", source: "mimo.mi.com Token Plan / 按量",
    note: "系数折算：820 亿 Credits，pro 系数同 Lite" },

  /* ---- 腾讯云通用 Token Plan：2026-09-30 积分系数。只列 mimo-v2.6-flash 与 hy4-preview ---- */
  { vendor: "腾讯云 TokenHub", plan: "通用 Token Plan Lite", ver: "—", model: "mimo-v2.6-flash",
    region: "cn", ref: "plan-0174",
    wkLowM: 18.0901, wkHighM: 18.0901,
    apiIn: 1, apiOut: 2, apiCache: 0.02,
    tps: "未公布", source: "TokenHub 积分抵扣规则 2026-09-30",
    note: "系数折算：780 积分 ÷（未命中 21.875 / 输出 43.75 / 缓存 0.438，按每百万 tokens），95% 缓存、80/20。牌价用小米按量刊例" },
  { vendor: "腾讯云 TokenHub", plan: "通用 Token Plan Lite", ver: "—", model: "hy4-preview",
    region: "cn", ref: "plan-0174",
    wkLowM: 2.0388, wkHighM: 2.0388,
    apiIn: 6, apiOut: 18, apiCache: 0.3,
    tps: "未公布", source: "TokenHub 积分抵扣规则 2026-09-30",
    note: "系数折算：780 积分 ÷（未命中 130.313 / 输出 390.781 / 缓存 6.563）。牌价为 TokenHub 刊例" },
  { vendor: "腾讯云 TokenHub", plan: "通用 Token Plan Standard", ver: "—", model: "mimo-v2.6-flash",
    region: "cn", ref: "plan-0175",
    wkLowM: 45.9209, wkHighM: 45.9209,
    apiIn: 1, apiOut: 2, apiCache: 0.02,
    tps: "未公布", source: "TokenHub 积分抵扣规则 2026-09-30",
    note: "系数折算：1980 积分，mimo-v2.6-flash 系数同 Lite" },
  { vendor: "腾讯云 TokenHub", plan: "通用 Token Plan Standard", ver: "—", model: "hy4-preview",
    region: "cn", ref: "plan-0175",
    wkLowM: 5.1753, wkHighM: 5.1753,
    apiIn: 6, apiOut: 18, apiCache: 0.3,
    tps: "未公布", source: "TokenHub 积分抵扣规则 2026-09-30",
    note: "系数折算：1980 积分，hy4-preview 系数同 Lite" },
  { vendor: "腾讯云 TokenHub", plan: "通用 Token Plan Pro", ver: "—", model: "mimo-v2.6-flash",
    region: "cn", ref: "plan-0176",
    wkLowM: 138.6904, wkHighM: 138.6904,
    apiIn: 1, apiOut: 2, apiCache: 0.02,
    tps: "未公布", source: "TokenHub 积分抵扣规则 2026-09-30",
    note: "系数折算：5980 积分，mimo-v2.6-flash 系数同 Lite" },
  { vendor: "腾讯云 TokenHub", plan: "通用 Token Plan Pro", ver: "—", model: "hy4-preview",
    region: "cn", ref: "plan-0176",
    wkLowM: 15.6306, wkHighM: 15.6306,
    apiIn: 6, apiOut: 18, apiCache: 0.3,
    tps: "未公布", source: "TokenHub 积分抵扣规则 2026-09-30",
    note: "系数折算：5980 积分，hy4-preview 系数同 Lite" },
  { vendor: "腾讯云 TokenHub", plan: "通用 Token Plan Max", ver: "—", model: "mimo-v2.6-flash",
    region: "cn", ref: "plan-0177",
    wkLowM: 277.8446, wkHighM: 277.8446,
    apiIn: 1, apiOut: 2, apiCache: 0.02,
    tps: "未公布", source: "TokenHub 积分抵扣规则 2026-09-30",
    note: "系数折算：11980 积分，mimo-v2.6-flash 系数同 Lite" },
  { vendor: "腾讯云 TokenHub", plan: "通用 Token Plan Max", ver: "—", model: "hy4-preview",
    region: "cn", ref: "plan-0177",
    wkLowM: 31.3134, wkHighM: 31.3134,
    apiIn: 6, apiOut: 18, apiCache: 0.3,
    tps: "未公布", source: "TokenHub 积分抵扣规则 2026-09-30",
    note: "系数折算：11980 积分，hy4-preview 系数同 Lite" },

  /* ---- 请求数制计划（估算 tokens：按~20K tokens/请求；牌价按模型拆开） ----
   * 腾讯云 Coding Plan 旧文档仍列 HY 2.0。额度表改用 TokenHub 现售 Hy3 / Hy4-preview。
   * DeepSeek、qwen3.8-flash-next 若套餐模型列表未列，note 以「对照：」开头，只做同一额度的牌价对照。 */
  { vendor: "腾讯云（LKEAP 知识引擎）", plan: "腾讯云 Coding Plan Pro", ver: "—", model: "hy3",
    region: "cn",
    ref: "plan-0203",
    reqPer5h: 6000, reqPerWk: 45000, reqPerMo: 90000,
    apiIn: 1, apiOut: 4, apiCache: 0.25,
    tps: "未公布", source: "cloud.tencent.com TokenHub 模型价格",
    note: "HY2 已退出对照。牌价为 TokenHub Hy3 刊例 ¥1/¥4、缓存 ¥0.25；Coding Plan 旧文档仍写 HY 2.0 Instruct。按~20K tokens/请求估算" },
  { vendor: "腾讯云（LKEAP 知识引擎）", plan: "腾讯云 Coding Plan Pro", ver: "—", model: "hy4-preview",
    region: "cn",
    ref: "plan-0203",
    reqPer5h: 6000, reqPerWk: 45000, reqPerMo: 90000,
    apiIn: 6, apiOut: 18, apiCache: 0.3,
    tps: "未公布", source: "cloud.tencent.com TokenHub 模型价格",
    note: "同一请求额度按 Hy4-preview 刊例 ¥6/¥18、缓存 ¥0.3 估价。CodeBuddy 已上 Hy4 preview；旧 Coding Plan 文档未列此 ID" },
  { vendor: "腾讯云（LKEAP 知识引擎）", plan: "腾讯云 Coding Plan Pro", ver: "—", model: "deepseek-v4.1-flash",
    region: "cn",
    ref: "plan-0203",
    reqPer5h: 6000, reqPerWk: 45000, reqPerMo: 90000,
    apiIn: 1, apiOut: 4, apiCache: 0.02,
    tps: "未公布", source: "api-docs.deepseek.com",
    note: "对照：Coding Plan 文档模型列表无 DeepSeek。闲时官价缓存 ¥0.02 / 未命中 ¥1 / 输出 ¥4（高峰翻倍，约等于 $0.003/$0.15/$0.60）。TokenHub 原厂直供闲时为 ¥0.05/¥1.5/¥4.5，高于官价" },
  { vendor: "阿里云百炼", plan: "Coding Plan Pro（限量抢购）", ver: "—", model: "qwen3.7-plus",
    region: "cn",
    ref: "plan-0209",
    reqPer5h: 6000, reqPerWk: 45000, reqPerMo: 90000,
    apiCur: "USD", apiIn: 0.32, apiOut: 1.28, apiCache: 0.064,
    tps: "未公布", source: "openrouter.ai/qwen/qwen3.7-plus",
    note: "套餐推荐模型。OpenRouter 挂牌 $0.32/$1.28、缓存 $0.064，按页面参考汇率折人民币；百炼国内刊例未写入本行。按~20K tokens/请求估算" },
  { vendor: "阿里云百炼", plan: "Coding Plan Pro（限量抢购）", ver: "—", model: "qwen3.8-flash-next",
    region: "cn",
    ref: "plan-0209",
    reqPer5h: 6000, reqPerWk: 45000, reqPerMo: 90000,
    apiIn: 0.8, apiOut: 2.7, apiCache: 0.1,
    tps: "未公布", source: "help.aliyun.com qwen3.8-flash",
    note: "对照：Coding Plan 列表无此模型。线上计费 ID 为 qwen3.8-flash（开放权重名 Flash-Next），华北2 刊例 ¥0.8/¥2.7、缓存 ¥0.1。同一请求额度的牌价对照" },

  /* ---- Command Code：官网按模型给 credits 上限，牌价取官方或 OpenRouter 挂牌（输入/输出/缓存）。
     未公布逐模型上限或使用其他模型牌价的整池模拟标为 referenceOnly，仅保留明细参考。 ---- */
  { vendor: "Command Code", plan: "Go", ver: "—", model: "deepseek-v4.1-flash",
    region: "intl", ref: "plan-0068", creditUSD: 10, referenceOnly: true,
    apiIn: 0.15, apiOut: 0.6, apiCache: 0.003,
    tps: "未公布", source: "commandcode.ai/pricing + DeepSeek 官价",
    note: "月池 $10 credits，按 DeepSeek 闲时官价折 tokens（高峰翻倍）。官网未单列 Go 档的逐模型上限" },
  { vendor: "Command Code", plan: "Go", ver: "—", model: "qwen3.8-flash-next",
    region: "intl", ref: "plan-0068", creditUSD: 10, referenceOnly: true,
    apiIn: 0.15, apiOut: 0.47, apiCache: 0.016,
    tps: "未公布", source: "commandcode.ai/pricing + OpenRouter qwen/qwen3.8-flash",
    note: "月池 $10。托管 ID qwen3.8-flash；OpenRouter/QwenCloud $0.15/$0.47，缓存读 $0.016、写 $0.20" },
  { vendor: "Command Code", plan: "Go", ver: "—", model: "hy3",
    region: "intl", ref: "plan-0068", creditUSD: 10, referenceOnly: true,
    apiIn: 0.132, apiOut: 0.528, apiCache: 0.033,
    tps: "未公布", source: "commandcode.ai/pricing + OpenRouter tencent/hy3",
    note: "月池 $10。OpenRouter Hy3 挂牌；腾讯云刊例为 ¥1/¥4、缓存 ¥0.25" },
  { vendor: "Command Code", plan: "GOAT", ver: "—", model: "deepseek-v4.1-flash-1214",
    region: "intl", ref: "plan-0069", creditUSD: 100, referenceOnly: true,
    apiIn: 0.15, apiOut: 0.6, apiCache: 0.003,
    tps: "未公布", source: "commandcode.ai/docs/plans/goat",
    note: "官方 DeepSeek V4.1 Flash 1214及 latest 单型号最高 $100/月，共享份额，5小时/7天限额同时适用。旧 DeepSeek 闲时价仅作参考，Command Code 实际按量价待核。" },
  { vendor: "Command Code", plan: "GOAT", ver: "—", model: "qwen3.8-flash",
    region: "intl", ref: "plan-0069", creditUSD: 20, referenceOnly: true,
    apiIn: 0.15, apiOut: 0.47, apiCache: 0.016,
    tps: "未公布", source: "Command Code GOAT 官方额度 + OpenRouter 参考价",
    note: "官方 Qwen 3.8 Flash 单型号月上限 $20；按外部挂牌参考价折算，当前 Command Code 按量价单独待核。" },
  { vendor: "Command Code", plan: "GOAT", ver: "—", model: "hy3",
    region: "intl", ref: "plan-0069", creditUSD: 70, referenceOnly: true,
    apiIn: 0.132, apiOut: 0.528, apiCache: 0.033,
    tps: "未公布", source: "Command Code GOAT 官方额度 + OpenRouter Hy3",
    note: "官方 Hy3 单型号月上限 $70；共享份额，5小时与7天限制。按旧 OpenRouter 参考价折算。" },
  { vendor: "Command Code", plan: "Pro", ver: "—", model: "deepseek-v4.1-flash-1214",
    region: "intl", ref: "plan-0070", creditUSD: 110, referenceOnly: true,
    apiIn: 0.15, apiOut: 0.6, apiCache: 0.003,
    tps: "未公布", source: "commandcode.ai/docs/plans/pro",
    note: "官方 DeepSeek V4.1 Flash 1214及 latest 单型号月上限 $110，共享份额，5小时/7天同时受限。旧 DeepSeek 闲时价仅作参考，Command Code 实际按量价待核。" },
  { vendor: "Command Code", plan: "Pro", ver: "—", model: "qwen3.8-flash",
    region: "intl", ref: "plan-0070", creditUSD: 30, referenceOnly: true,
    apiIn: 0.15, apiOut: 0.47, apiCache: 0.016,
    tps: "未公布", source: "Command Code Pro 官方额度 + OpenRouter 参考价",
    note: "官方 Qwen 3.8 Flash 单型号月上限 $30；按旧外部挂牌参考价折算，Command Code 按量价待核。" },
  { vendor: "Command Code", plan: "Pro", ver: "—", model: "hy3",
    region: "intl", ref: "plan-0070", creditUSD: 80, referenceOnly: true,
    apiIn: 0.132, apiOut: 0.528, apiCache: 0.033,
    tps: "未公布", source: "Command Code Pro 官方额度 + OpenRouter Hy3",
    note: "官方 Hy3 单型号月上限 $80；共享份额，按旧 OpenRouter 参考价折算。" },
  { vendor: "Command Code", plan: "Max 10×", ver: "—", model: "deepseek-v4.1-flash",
    region: "intl", ref: "plan-0071", creditUSD: 150, referenceOnly: true,
    apiIn: 0.15, apiOut: 0.6, apiCache: 0.003,
    tps: "未公布", source: "commandcode.ai/pricing + DeepSeek 官价",
    note: "月池 $150。官网此档点名的是 Qwen 3.7 Max / MiniMax M3 各 $300 deals，DeepSeek 按整池闲时官价折算" },
  { vendor: "Command Code", plan: "Max 10×", ver: "—", model: "qwen3.8-flash-next",
    region: "intl", ref: "plan-0071", creditUSD: 150, referenceOnly: true,
    apiIn: 0.15, apiOut: 0.47, apiCache: 0.016,
    tps: "未公布", source: "commandcode.ai/pricing + OpenRouter",
    note: "月池 $150。Flash-Next 线上价；不是官网写的 Qwen 3.7 Max deals" },
  { vendor: "Command Code", plan: "Max 10×", ver: "—", model: "hy3",
    region: "intl", ref: "plan-0071", creditUSD: 150, referenceOnly: true,
    apiIn: 0.132, apiOut: 0.528, apiCache: 0.033,
    tps: "未公布", source: "commandcode.ai/pricing + OpenRouter tencent/hy3",
    note: "月池 $150。OpenRouter Hy3 挂牌" },
  { vendor: "Command Code", plan: "Max 20×", ver: "—", model: "deepseek-v4.1-flash",
    region: "intl", ref: "plan-0072", creditUSD: 300, referenceOnly: true,
    apiIn: 0.15, apiOut: 0.6, apiCache: 0.003,
    tps: "未公布", source: "commandcode.ai/pricing + DeepSeek 官价",
    note: "月池 $300。按 DeepSeek 闲时官价折 tokens" },
  { vendor: "Command Code", plan: "Max 20×", ver: "—", model: "qwen3.8-flash-next",
    region: "intl", ref: "plan-0072", creditUSD: 300, referenceOnly: true,
    apiIn: 0.15, apiOut: 0.47, apiCache: 0.016,
    tps: "未公布", source: "commandcode.ai/pricing + OpenRouter",
    note: "月池 $300。qwen3.8-flash 挂牌" },
  { vendor: "Command Code", plan: "Max 20×", ver: "—", model: "hy3",
    region: "intl", ref: "plan-0072", creditUSD: 300, referenceOnly: true,
    apiIn: 0.132, apiOut: 0.528, apiCache: 0.033,
    tps: "未公布", source: "commandcode.ai/pricing + OpenRouter tencent/hy3",
    note: "月池 $300。OpenRouter Hy3 挂牌" },

  /* ---- 2026-09 增补：模糊「混合」改为有挂牌的具体模型 ---- */
  { vendor: "Canopy Wave", plan: "Coding Plan Pro Bundle", ver: "—", model: "Kimi-K2.6",
    region: "intl",
    ref: "plan-0088",
    reqPerWk: 2310, reqPerMo: 10000,
    apiIn: 0.65, apiOut: 3.41, apiCache: 0.15,
    tps: "未公布", source: "openrouter.ai/moonshotai/kimi-k2.6",
    note: "500 请求/天、10,000/月。OpenRouter 挂牌 $0.65/$3.41、缓存 $0.15；Canopy 自身未公开逐模型价" },
  { vendor: "Canopy Wave", plan: "Coding Plan Pro Bundle", ver: "—", model: "GLM-5.2",
    region: "intl",
    ref: "plan-0088",
    reqPerWk: 2310, reqPerMo: 10000,
    apiIn: 0.3, apiOut: 3.99, apiCache: 0.24,
    tps: "未公布", source: "openrouter.ai/z-ai/glm-5.2",
    note: "OpenRouter GLM-5.2 挂牌 $0.30/$3.99、缓存 $0.24，低于 Z.ai 刊例，按中转挂牌计" },
  { vendor: "Canopy Wave", plan: "Coding Plan Pro Bundle", ver: "—", model: "MiMo-V2.5",
    region: "intl",
    ref: "plan-0088",
    reqPerWk: 2310, reqPerMo: 10000,
    apiIn: 0.14, apiOut: 0.28, apiCache: 0.0028,
    tps: "未公布", source: "openrouter.ai/xiaomi/mimo-v2.5",
    note: "OpenRouter xiaomi/mimo-v2.5 挂牌 $0.14/$0.28、缓存 $0.0028" },
  { vendor: "阶跃星辰 StepFun", plan: "Step Plan Flash Mini", ver: "—", model: "step-3.7-flash",
    region: "cn",
    ref: "plan-0084",
    creditCNY: 400, apiIn: 1.35, apiOut: 8.1, apiCache: 0.27,
    tps: "未公布", source: "platform.stepfun.com",
    note: "月池 400M Credit（1M Credit=¥1）。tokens 按 step-3.7-flash 刊例折算，不是未公布的套餐系数" },
  { vendor: "阶跃星辰 StepFun", plan: "Step Plan Flash Mini", ver: "—", model: "step-5-preview",
    region: "cn",
    ref: "plan-0084",
    creditCNY: 400, apiIn: 7, apiOut: 20, apiCache: 0.35,
    tps: "未公布", source: "platform.stepfun.com",
    note: "同一 400M Credit，按 step-5-preview 刊例 ¥7/¥20、缓存 ¥0.35 折 tokens" },
  { vendor: "阶跃星辰 StepFun", plan: "Step Plan Flash Plus", ver: "—", model: "step-3.7-flash",
    region: "cn",
    ref: "plan-0085",
    creditCNY: 1600, apiIn: 1.35, apiOut: 8.1, apiCache: 0.27,
    tps: "未公布", source: "platform.stepfun.com",
    note: "月池 1,600M Credit，按 step-3.7-flash 刊例折 tokens" },
  { vendor: "阶跃星辰 StepFun", plan: "Step Plan Flash Plus", ver: "—", model: "step-5-preview",
    region: "cn",
    ref: "plan-0085",
    creditCNY: 1600, apiIn: 7, apiOut: 20, apiCache: 0.35,
    tps: "未公布", source: "platform.stepfun.com",
    peakCreditMultiplier: 2, method: "Step 5 Preview 高峰双倍扣减",
    note: "同一 1,600M Credit，按高峰双倍扣减保守折算。仅在低谷调用时用量可翻倍。" },
  { vendor: "阶跃星辰 StepFun", plan: "Step Plan Flash Pro", ver: "—", model: "step-3.7-flash",
    region: "cn",
    ref: "plan-0086",
    creditCNY: 8000, apiIn: 1.35, apiOut: 8.1, apiCache: 0.27,
    tps: "未公布", source: "platform.stepfun.com",
    note: "月池 8,000M Credit，按 step-3.7-flash 刊例折 tokens" },
  { vendor: "阶跃星辰 StepFun", plan: "Step Plan Flash Pro", ver: "—", model: "step-5-preview",
    region: "cn",
    ref: "plan-0086",
    creditCNY: 8000, apiIn: 7, apiOut: 20, apiCache: 0.35,
    tps: "未公布", source: "platform.stepfun.com",
    peakCreditMultiplier: 2, method: "Step 5 Preview 高峰双倍扣减",
    note: "同一 8,000M Credit，按高峰双倍扣减保守折算。仅在低谷调用时用量可翻倍。" },
  { vendor: "阶跃星辰 StepFun", plan: "Step Plan Flash Max", ver: "—", model: "step-3.7-flash",
    region: "cn",
    ref: "plan-0087",
    creditCNY: 40000, apiIn: 1.35, apiOut: 8.1, apiCache: 0.27,
    tps: "未公布", source: "platform.stepfun.com",
    note: "月池 40,000M Credit，按 step-3.7-flash 刊例折 tokens" },
  { vendor: "阶跃星辰 StepFun", plan: "Step Plan Flash Max", ver: "—", model: "step-5-preview",
    region: "cn",
    ref: "plan-0087",
    creditCNY: 40000, apiIn: 7, apiOut: 20, apiCache: 0.35,
    tps: "未公布", source: "platform.stepfun.com",
    note: "同一 40,000M Credit，按 step-5-preview 刊例折 tokens" },
  { vendor: "阶跃星辰 StepFun", plan: "Step Plan Max", ver: "—", model: "step-3.7-flash",
    region: "cn", ref: "plan-0258", creditCNY: 20000, apiIn: 1.35, apiOut: 8.1, apiCache: 0.27,
    tps: "未公布", source: "platform.stepfun.com",
    note: "月池 20,000M Credit，按 step-3.7-flash 刊例折 tokens" },
  { vendor: "阶跃星辰 StepFun", plan: "Step Plan Max", ver: "—", model: "step-5-preview",
    region: "cn", ref: "plan-0258", creditCNY: 20000, apiIn: 7, apiOut: 20, apiCache: 0.35,
    tps: "未公布", source: "platform.stepfun.com",
    peakCreditMultiplier: 2, method: "Step 5 Preview 高峰双倍扣减",
    note: "同一 20,000M Credit，按高峰双倍扣减保守折算。仅在低谷调用时用量可翻倍。" },
  { vendor: "DevPass", plan: "三档月订阅", ver: "—", model: "deepseek-v4.1-flash",
    region: "intl",
    ref: "plan-0066",
    creditUSD: 58, referenceOnly: true, apiIn: 0.15, apiOut: 0.6, apiCache: 0.003,
    tps: "未公布", source: "DevPass 官方额度 + DeepSeek 官价",
    note: "Lite 现行 $58/月 usage，按原 DeepSeek 闲时参考价折算；具体提供商与版本依目录，滚动24小时8%。" },
  { vendor: "DevPass", plan: "三档月订阅", ver: "—", model: "qwen3.8-flash-next",
    region: "intl",
    ref: "plan-0066",
    creditUSD: 58, referenceOnly: true, apiIn: 0.15, apiOut: 0.47, apiCache: 0.016,
    tps: "未公布", source: "DevPass 官方额度 + OpenRouter 参考价",
    note: "同一 $58 usage，按外部挂牌参考折算；DevPass 当前提供商及对应型号价格须另查。" },
  { vendor: "DevPass", plan: "三档月订阅", ver: "—", model: "Claude Sonnet 5",
    region: "intl",
    ref: "plan-0066",
    creditUSD: 58, referenceOnly: true, apiIn: 2, apiOut: 10, apiCache: 0.2,
    tps: "未公布", source: "DevPass 官方额度 + Anthropic 官价",
    note: "同一 $58 usage，按历史 Anthropic 参考价折算；Lite premium 周上限为月额10%，另有滚动24小时8%上限。" },

  /* ---- GitHub Copilot Pro：1,500 credits = $15，按 Copilot 官方逐模型牌价折算 ---- */
  { vendor: "GitHub Copilot", plan: "Pro", ver: "—", model: "Claude Sonnet 5",
    region: "intl",
    ref: "plan-0091",
    creditUSD: 15, apiIn: 2, apiOut: 10, apiCache: 0.2,
    tps: "未公布", source: "docs.github.com/copilot models-and-pricing",
    note: "同一 1,500 credits（$15）。Copilot 上 Claude Sonnet 5 为 $2/$10、缓存 $0.20。Pro 不含 Opus、Fable、GPT-6 旗舰" },
];

/* 官方公布「每周可用 tokens 估算」的档位清单（GLM 系列，按使用的模型拆分以便公平对比）
 * model: 估算所用模型（Flash 为轻量高速模型，同积分下 token 更多但产出质量不同）
 * ref:   价格来源 = PLANS 中对应计划（单一数据源；改价只改 PLANS，勿在此重复维护 priceUSD）
 * 本表在 METRICS_RAW 之后定义：lowM/highM 取自同 ref+model 指标行按统一假设折算的 wkLowM/wkHighM，
 * 与排行、额度表和推荐同一口径；vendorLowM/vendorHighM 是厂商按自身用量假设的估算，仅在提示中对照。
 * plan 为图上显示名，url 为官方来源；找不到对应指标行时启动即报错，避免静默缺柱。 */
/** @type {PlanTokens[]} */
const PLAN_TOKENS = [
  { plan: "Z.ai Lite", model: "GLM-5.3", ref: "plan-0031", url: "https://docs.z.ai/devpack/overview.md" },
  { plan: "Z.ai Pro", model: "GLM-5.3", ref: "plan-0032", url: "https://docs.z.ai/devpack/overview.md" },
  { plan: "Z.ai Pro", model: "GLM-5.3-Flash", ref: "plan-0032", url: "https://docs.z.ai/devpack/overview.md" },
  { plan: "Z.ai Max", model: "GLM-5.3", ref: "plan-0033", url: "https://docs.z.ai/devpack/transition.md" },
  { plan: "Z.ai Max", model: "GLM-5.3-Flash", ref: "plan-0033", url: "https://docs.z.ai/devpack/transition.md" },
].map((t) => {
  const m = METRICS_RAW.find((x) => x.ref === t.ref && x.model === t.model && x.vendorWkLowM != null);
  if (!m || m.wkLowM == null || m.wkHighM == null || m.vendorWkLowM == null || m.vendorWkHighM == null) throw new Error("PLAN_TOKENS 在 METRICS_RAW 中找不到同 ref+model、带官方与厂商每周 tokens 的估算行: " + t.ref + " · " + t.model);
  return { ...t, lowM: m.wkLowM, highM: m.wkHighM, vendorLowM: m.vendorWkLowM, vendorHighM: m.vendorWkHighM, note: m.note };
});

/* ============================================================
 * 社区/推算额度（ESTIMATES）—— 官方未公布具体用量的计划
 * 全部标注 method（估算方法）与 confidence（置信度：高/中/低）
 * wkLowM/wkHighM = 每周可用 tokens 估算区间（百万）；页面中以「≈估」标记
 * priceM/cur 经 ref 字段引用 PLANS 中对应计划（单一数据源）
 * ============================================================ */
/** @type {QuotaRow[]} */
const ESTIMATES = [
  { vendor: "讯飞星辰 MaaS", plan: "Astron Coding Plan 高效版", ver: "—", model: "deepseek-v4-flash",
    region: "cn", ref: "plan-0082", isEst: true,
    reqPer5h: 3000, reqPerWk: 22500, reqPerMo: 45000,
    apiIn: 0.15 * RATE_USD_CNY, apiOut: 0.60 * RATE_USD_CNY, apiCache: 0.003 * RATE_USD_CNY,
    tps: "未公布", method: "官方请求上限×模型抵扣＋异版本牌价代理", confidence: "低",
    confidenceReason: "请求上限按讯飞官方模型系数2折算；V4-Flash旧版当前独立牌价未核实，用现售V4.1-Flash牌价仅作价值代理估算。",
    source: "xfyun.cn/doc/spark/CodingPlan.html + api-docs.deepseek.com/quick_start/pricing",
    note: "讯飞官网支持 DeepSeek-V4-Flash，新购模型抵扣系数 2：原额度 6,000/45,000/90,000 分别除以 2，得实际请求 3,000/5h、22,500/周、45,000/月；夜间/周末/节假日再乘 0.8 为额外优惠，未折入本行。约20K tokens/请求仍为通用假设。V4-Flash旧版当前独立牌价未核实，价值以不同版本的现售 DeepSeek Flash（V4.1）低峰 $0.15/$0.60/缓存 $0.003×同日汇率作低置信代理，不能理解为讯飞提供V4.1或旧版准确官价。" },
  { vendor: "Anthropic", plan: "Claude Pro", ver: "—", model: "Claude Sonnet 5",
    region: "intl",
    ref: "plan-0002",
    wkLowM: 5, wkHighM: 20,
    apiIn: 2, apiOut: 10, apiCache: 0.2,
    tps: "~100(估)", method: "实测+反推", confidence: "低",
    note: "社区实测 10–45 prompts/5h（约 30–60K tokens/prompt）；毛利反推 $20×3–10x÷$2.23/M ≈ 27–90M/月，取交集",
    source: "portkey.ai / morphllm.com" },
  { vendor: "Anthropic", plan: "Claude Max（原 Max 5x）", ver: "—", model: "Claude Sonnet 5",
    region: "intl",
    ref: "plan-0003",
    wkLowM: 25, wkHighM: 100,
    apiIn: 2, apiOut: 10, apiCache: 0.2,
    tps: "~100(估)", method: "倍率推算", confidence: "低",
    note: "按 Pro 的社区周用量估计乘以官方周额度倍率 5 推算，实际可用 tokens 随模型和任务变化",
    source: "claude.com/pricing" },
  { vendor: "Anthropic", plan: "Claude Ultra（原 Max 20x）", ver: "—", model: "Claude Sonnet 5",
    region: "intl",
    ref: "plan-0004",
    wkLowM: 50, wkHighM: 200,
    apiIn: 2, apiOut: 10, apiCache: 0.2,
    tps: "~100(估)", method: "倍率推算", confidence: "低",
    note: "按 Pro 的社区周用量估计乘以官方周额度倍率 10 推算。已验证账户免 5 小时上限，待验证账户仍有临时限额",
    source: "claude.com/pricing" },
  { vendor: "OpenAI", plan: "ChatGPT Plus", ver: "—", model: "GPT-6 Sol",
    region: "intl",
    ref: "plan-0010",
    reqLowPer5h: 15, reqHighPer5h: 150, tokensLowPerReq: 20000, tokensHighPerReq: 40000,
    apiIn: 2, apiOut: 10, apiCache: 0.2,
    tps: "~200(估)", method: "官方区间折算", confidence: "中",
    note: "官方公布 GPT-6 Sol 15–150 条/5h，按每条 20–40K tokens 折算",
    source: "learn.chatgpt.com/docs/pricing" },
  { vendor: "OpenAI", plan: "ChatGPT Plus", ver: "—", model: "GPT-6.1 Sol",
    region: "intl",
    ref: "plan-0010",
    reqLowPer5h: 15, reqHighPer5h: 160, tokensLowPerReq: 20000, tokensHighPerReq: 40000,
    apiIn: 2, apiOut: 10, apiCache: 0.1,
    tps: "~200(估)", method: "官方区间折算", confidence: "中",
    note: "官方公布 GPT-6.1 Sol 15–160 条/5h（2026-09-29 起），按每条 20–40K tokens 折算",
    source: "learn.chatgpt.com/docs/pricing" },
  { vendor: "OpenAI", plan: "ChatGPT Pro（$100）", ver: "—", model: "GPT-6 Sol",
    region: "intl",
    ref: "plan-0011",
    wkLowM: 15, wkHighM: 125,
    apiIn: 2, apiOut: 10, apiCache: 0.2,
    tps: "~200(估)", method: "历史倍率推算", confidence: "低",
    note: "官方页已不再标注 5x 倍率，且 2026-10-01 起注明 Pro 目前无 5 小时上限；本行按此前 5× Plus 口径推算，仅供量级参考",
    source: "learn.chatgpt.com/docs/pricing" },
  { vendor: "OpenAI", plan: "ChatGPT Pro（$200）", ver: "—", model: "GPT-6 Sol",
    region: "intl",
    ref: "plan-0012",
    wkLowM: 60, wkHighM: 500,
    apiIn: 2, apiOut: 10, apiCache: 0.2,
    tps: "~200(估)", method: "历史倍率推算", confidence: "低",
    note: "同上，按此前 20× Plus 口径推算；官方未公布 $100/$200/$500 间的具体倍率",
    source: "learn.chatgpt.com/docs/pricing" },
  { vendor: "月之暗面 Kimi", plan: "Kimi Code Plan Plus", ver: "—", model: "Kimi K3",
    region: "cn",
    ref: "plan-0161",
    wkLowM: 3, wkHighM: 10,
    apiIn: 20, apiOut: 100, apiCache: 2,
    tps: "~100(估)", method: "毛利反推", confidence: "低",
    note: "官方未公布数值；按 K3 混合价 ¥22.3/M、行业毛利 3–10x 估算",
    source: "kimi.com/code" },
  { vendor: "月之暗面 Kimi", plan: "Kimi Code Plan Pro", ver: "—", model: "Kimi K3",
    region: "cn",
    ref: "plan-0162",
    wkLowM: 6, wkHighM: 20,
    apiIn: 20, apiOut: 100, apiCache: 2,
    tps: "~100(估)", method: "毛利反推", confidence: "低",
    note: "同上",
    source: "kimi.com/code" },
  { vendor: "月之暗面 Kimi", plan: "Kimi Code Plan Max", ver: "—", model: "Kimi K3",
    region: "cn",
    ref: "plan-0163",
    wkLowM: 21, wkHighM: 72,
    apiIn: 20, apiOut: 100, apiCache: 2,
    tps: "~100(估)", method: "毛利反推", confidence: "低",
    note: "同上",
    source: "kimi.com/code" },
  { vendor: "Cognition Devin Desktop", plan: "Pro", ver: "—", model: "Claude Sonnet 5",
    region: "intl",
    ref: "plan-0105",
    wkLowM: 5, wkHighM: 20,
    apiIn: 2, apiOut: 10, apiCache: 0.2,
    tps: "未公布", method: "毛利反推", confidence: "低",
    note: "每日/每周配额制但官方未公布具体数值",
    source: "devin.ai/pricing" },
  { vendor: "Google", plan: "Google AI Pro", ver: "—", model: "Gemini 3.1 Pro",
    region: "intl",
    ref: "plan-0017", windowPeriod: "unknown",
    wkLowM: 5, wkHighM: 18,
    apiIn: 2, apiOut: 12, apiCache: 0.2,
    tps: "~150(估)", method: "毛利反推", confidence: "低",
    note: "历史估算按 Gemini 应用用量和 Gemini 3.1 Pro 混合价 $2.63/M 反推周用量。Antigravity 另有 5 小时窗口，此估算无法推导该窗口的 token 数",
    source: "one.google.com" },
  { vendor: "Factory (Droid)", plan: "Droid Pro", ver: "—", model: "Claude Sonnet 5",
    region: "intl",
    ref: "plan-0079",
    wkLowM: 2.3, wkHighM: 2.3,
    apiIn: 2, apiOut: 10, apiCache: 0.2,
    tps: "未公布", method: "第三方评测折算", confidence: "低",
    note: "官方仅给相对倍数；第三方评测口径 Pro ≈ 10M tokens/月（另有 bonus）",
    source: "factory.com/pricing" },
  { vendor: "Factory (Droid)", plan: "Droid Plus", ver: "—", model: "Claude Sonnet 5",
    region: "intl",
    ref: "plan-0080",
    wkLowM: 11.5, wkHighM: 11.5,
    apiIn: 2, apiOut: 10, apiCache: 0.2,
    tps: "未公布", method: "倍率推算", confidence: "低",
    note: "官方口径 ≈ 5× Pro",
    source: "factory.com/pricing" },
  { vendor: "Factory (Droid)", plan: "Droid Max", ver: "—", model: "Claude Sonnet 5",
    region: "intl",
    ref: "plan-0081",
    wkLowM: 23, wkHighM: 23,
    apiIn: 2, apiOut: 10, apiCache: 0.2,
    tps: "未公布", method: "倍率推算", confidence: "低",
    note: "官方口径 ≈ 10× Pro",
    source: "factory.com/pricing" },
];


/* date 是来源写明的发生日。checked 表示这只是本站核对到该状态的日子，不是公告日。 */
/** @type {DynamicItem[]} */
const DYNAMICS = [
  {"date":"2026-12-29","checked":true,"text":"复核 OpenCode Go 的 Savant 1.4 和 1.5。OpenCode Go 文档隐私表列出 SubQ Savant 1.4 与 1.5，均不用于训练、数据保留 30 天，不再把 1.4 写成 Free。模型接口显示名分别为 SubQ Savant 1.4 与 SubQ Savant 1.5，标价均为每百万 tokens 输入 $0.10、缓存读取 $0.01、输出 $0.50。两款每月用量上限均为 Go $60、Go Plus $240、Go Teams $65。此前目录记录的 Savant 1.5 上限为 $30、$120、$35。Jev 1.16 上限仍为 $10、$40、$15，五折至 2026-12-31。Go、Go Plus、Go Teams 月费仍为 $10、$40、每成员 $20。","source":"OpenCode Go 文档与模型接口","url":"https://opencode.ai/inference/go/v1/models"},
  {"date":"2026-12-28","checked":true,"text":"方舟 Agent Plan 个人版的 deepseek-v4.1-flash-economy 长期抵扣系数为 0.6（3 折）。kimi-k3.2-flash 自 2026-12-23 00:00:00 至 2027-01-05 23:59:59 的抵扣系数为 0.75。Coding Plan 个人版只说明两款模型的可用量分别与 Agent Plan 3 折、75 折活动期间相当。两类套餐目录月价未改。","source":"火山方舟指定模型抵扣活动","url":"https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-model-discount.md"},
  {"date":"2026-12-28","checked":true,"text":"核对 OpenCode Go 文档：Go、Go Plus、Go Teams 月费仍为 $10、$40、每成员 $20。Go Teams 中途加入按本周期剩余天数折算 $20，最低 $1，并获得对应比例的月度额度，其后按 $20 续费并获得完整额度。服务账号不在覆盖范围。","source":"OpenCode Go 文档","url":"https://opencode.ai/docs/console/go/"},
  {"date":"2026-12-29","checked":true,"text":"复核千帆 Token Plan 个人版的活动期限。百度千帆 Token Plan 个人版常规定价仍为 Mini ¥9.9、Lite ¥39、Standard ¥100、Pro ¥200、Max ¥600。产品页积分制卡片仍展示 Mini ¥4.9、Lite ¥19.9、Standard ¥49.9、Pro ¥99.9、Max ¥299.9。文档活动二写积分制新客首购五折、老客首次续费六折，有效期至 2027-01-14 23:59；老客续费 Lite ¥39、Standard ¥69.9、Pro ¥139.9、Max ¥459.9，可续费套餐失效日期在 2028-12-31 23:59 之前。活动三 Mini 特惠至 2026-12-31 23:59，另赠 1,000 次搜索。","source":"百度千帆 Token Plan 个人版产品页与文档","url":"https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6"},
  {"date":"2026-12-16","title":"Meta 停用两个模型 ID","summary":"12 月 16 日 08:00（太平洋时间）起，Model API 和 Muse Code 按量调用两个旧版 Contributor ID 将失败。Muse Code 订阅的 Contributor 模式不受影响。","text":"Meta 定价文档写明，太平洋时间 2026-12-16 08:00 起，muse-spark-1.3-contributor 与 muse-spark-1.2-contributor 从 Model API 和 Muse Code 按量计费中移除，其后请求会失败。应改用 muse-spark-1.3 或 muse-spark-1.2，按 Standard 价计费：每百万 tokens 输入 $1.25、缓存 $0.15、输出 $4.25。Contributor 单价在下线前仍为输入 $0.10、缓存 $0.002、输出 $0.20。Muse Code 订阅中的 Contributor 模式不受这次下线影响。","source":"Meta Model API 定价文档","url":"https://dev.meta.ai/docs/pricing-rate-limits"},
  {"date":"2026-12-16","text":"核对 MiniMax 国际价目，MiniMax-M4-Highspeed 仅按量付费，每百万 token 输入 $1.60、缓存读取 $0.10、输出 $6.20。M Plan 四档均未列入该型号。","source":"MiniMax 国际模型目录与价目","url":"https://platform.minimax.io/docs/pricing/overview","checked":true},
  {"date":"2026-12-15","checked":true,"text":"核对 Antigravity 套餐说明：付费 Google AI Pro，以及与符合条件的高端设备捆绑的试用，额度每 5 小时刷新直到周上限，可使用 Gemini 4 Neon、Carbon、Hydrogen。Pro 的 Claude Sonnet 5.5 和 Opus 5.5 仅限非试用订阅，设备捆绑试用也不包含。普通免费试用和促销试用的额度更低、模型更少，其中包含 Gemini 4 Hydrogen，并受可用容量限制。Pro 与 Ultra 用尽某模型基础额度后，可按 Gemini Enterprise 标准消耗价使用已购买的 AI credits，由设置开关控制，且先消耗套餐额度。个人账号在桌面版 v2.38.0+ 启用自备 Gemini API 密钥后，本地对话仅可用 Gemini，和提交说明生成均优先按 Gemini Developer API 计费，失败不自动回退。云端对话、语音和听写仍用套餐。","source":"Google Antigravity 套餐文档","url":"https://antigravity.google/docs/plans/"},
  {"date":"2026-12-15","text":"GitHub Copilot 的 Max、Adaptive 审查力度与安全扫描正式可用。太平洋时间 12 月 15 日至 31 日 23:59 期间发起的 Adaptive 自动代码审查享七折，手动审查和其他力度不参与。2027 年 1 月 14 日起，未指定力度时默认使用 Adaptive。","source":"GitHub 官方更新日志","url":"https://blog.github.com/changelog/2026-12-15-copilot-code-review-max-adaptive-security-scans-and-holiday-discount/"},
  {"date":"2026-12-15","text":"方舟 Agent Plan 四档均支持 deepseek-v4.1-flash-1214。2026-12-15 至 2027-01-31 按系数 0.75 抵扣，活动表另列长期系数 1.25。月价不变。","source":"火山方舟套餐概览与抵扣活动","url":"https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-model-discount.md"},
  {"date":"2026-12-15","text":"千问 Token Plan 个人版和团队版上线 deepseek-v4.1-flash-1214，现行更新日志列出限时空闲时段五折。高峰为周一至周五 9:00–12:00、14:00–18:00（UTC+8），周末和中国法定节假日全天空闲。具体型号与窗口见各版权益页。","source":"千问 Token Plan 更新日志","url":"https://platform.qianwenai.com/docs/token-plan/token-plan-product-updates"},
  {"date":"2026-12-14","title":"ChatGPT 在 Mac 开放 Skydive","summary":"部分地区的 Pro 和全球 Business Premium 用户可在 Mac 上操作本机应用，额度与 ChatGPT、Codex 共用。Windows 暂未开放。","text":"OpenAI 在 ChatGPT macOS 桌面应用开放 Skydive，可用语音或文字操作本机应用。当天向欧洲经济区、英国和瑞士以外的全部 Pro 用户，以及全球 Business Premium 用户开放。Windows 以及上述地区的 Pro 仍未开放。博文没有写出新的月费，也没有把 Plus 列入。Skydive 操作或聆听时共用 ChatGPT 与 Codex 额度。若全额用于 Skydive，Pro 100、200、500 默认速度每周分别为 5、10、25 小时，Pro 500 的 Fastest 约为 2.7 小时。Business Premium 为每周 5 小时。","source":"OpenAI 官方博客","url":"https://openai.com/index/meet-skydive/"},
  {"date":"2026-12-14","checked":true,"text":"核对方舟 Agent Plan：Small、Medium、Large、Max 目录月价仍为 ¥40、¥200、¥500、¥1,000。2026-06-08 至 2027-03-31，Small 与 Medium 每个账号最多两个月可享 2.5 折，折扣价 ¥9.9 与 ¥49.9，第三个月起恢复原价，名额有限。各档支持的图片、视频、语音模型和 Harness（Small 和 Medium 不含视频生成） 没有 5 小时与周限额，日限额为月限额的一半。邀请活动至 2026-12-31，符合条件的首单应付金额再享 9.5 折，不是目录月价。","source":"火山方舟 Agent Plan 概览与普惠活动","url":"https://docs.volcengine.com/docs/ark/agent-plan-personal-universal-promotion?lang=zh"},
  {"date":"2026-12-13","checked":true,"text":"方舟 Agent Plan 个人四档均列 MiniMax M4 和 Kimi K3.1 Pro。Small 不含旧版 Kimi K3。使用 DeepSeek Harness 时应选对应套餐入口，开启超额后付费会产生额外账单。","source":"火山方舟 Agent Plan","url":"https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh"},
  {"date":"2026-12-13","checked":true,"text":"MiniMax M Plan 国内连续包月 Go、Explore、Build、Scale 分别为 ¥49、¥119、¥469、¥1,299。四档使用 M4 都只扣周额度。旧 Token Plan 升级后不能切回。","source":"MiniMax M Plan 订阅页","url":"https://www.minimax.cn/m-plan"},
  {"date":"2026-12-12","checked":true,"text":"核对火山引擎方舟 Coding Plan 概览：本次仅核对模型与额度规则。模型表现为 ark-code-latest（Auto）、Doubao-Seed-Evolving、Doubao-Seed-2.1 Pro/Lite、Doubao-Seed-2.0 Mini、GLM-5.4、GLM-5.3、GLM-5.3-Flash、DeepSeek-V4.1 Flash 与 Economy、DeepSeek-V4 Flash/Pro、Kimi-K3.1-Pro、标注即将下线但未写日期的 Kimi-K3、Kimi-K2.8-Preview、Doubao-Embedding-Vision。概览不再列出 Doubao-Seed-Code 与 MiniMax。工具为 Claude Code、OpenCode、OpenClaw、TraeCode、Cline、Cursor、Roo Code、Kilo Code、Codex CLI、Pi。额度按 5 小时、周一零点和订阅月首日零点刷新。指定模型活动只影响用量抵扣。","source":"火山引擎方舟 Coding Plan 概览与抵扣活动","url":"https://docs.volcengine.com/docs/ark/coding-plan-personal-plan-overview?lang=zh"},
  {"date":"2026-12-12","checked":true,"text":"核对 OpenCode Go 文档：月费仍为 Go $10、Go Plus $40、Go Teams 每成员 $20。新增 Gift Go，可一次性赠送 1、3、6 或 12 个月 Go，价格为 $10 / $28.50 / $55.50 / $108，另计税，赠送方不自动续费。正在小范围开放。领取方不能处于 Go Plus、Go Teams 或发票账单。","source":"OpenCode Go 文档","url":"https://opencode.ai/v2/docs/console/go/"},
  {"date":"2026-12-11","title":"OpenAI 发布 GPT-6.3 Astra","summary":"Plus、Pro 和 Business 使用新模型时，额度消耗为 GPT-6.2 Astra 的 3 倍。API 单价不变，公告未列出 Free 和 Go。","text":"OpenAI 发布 GPT-6.3 Astra，向 ChatGPT 与 Codex 的 Plus、Pro、Business、Edu 和 Enterprise 开放。Plus、Pro 与 Business 的用量为 GPT-6.2 Astra 的 3 倍，公告没有公布新的消息条数。API 模型 gpt-6.3-astra 每百万 tokens 为输入 $8、缓存输入 $0.40、输出 $40，与 GPT-6.2 Astra 相同。Free 与 Go 未列入。","source":"OpenAI 官方发布","url":"https://openai.com/index/introducing-gpt-6-3-astra"},
  {"date":"2026-12-11","title":"Copilot 逐步开放 GPT-6.3 Astra","summary":"Pro+、Max、Business 和 Enterprise 按提供方刊例价计费，各档月费不变。公告未列出 Free 和 Pro。","text":"GitHub Copilot 一般可用 GPT-6.3 Astra，面向 Pro+、Max、Business 和 Enterprise，按提供方刊例价做按量计费，并逐步开放。更新日志没有把 Free 与 Pro 列入。各档月费未改。","source":"GitHub 官方更新日志","url":"https://blog.github.com/changelog/2026-12-11-gpt-6-3-astra-in-github-copilot/"},
  {"date":"2026-12-10","title":"Copilot 开放图像生成","summary":"Pro、Pro+、Business 和 Enterprise 的图像费用与对话模型分开计算，计入 AI credits。公告未给出每张图片消耗的额度。","text":"GitHub Copilot 图像生成一般可用。Copilot Pro、Pro+、Business 与 Enterprise 可在 Visual Studio Code、Copilot app、CLI 和 github.com 的云端会话里描述并保存图片，模型为 GPT Image 2.5 Flare。费用与当次会话的对话模型分开计算，并计入 AI credits。更新日志没有写出单张图片消耗的 credits，也没有把 Free 或 Max 写入这句适用范围。各档月费未改。","source":"GitHub 官方更新日志","url":"https://blog.github.com/changelog/2026-12-10-image-generation-in-copilot-ga/"},
  {"date":"2026-12-11","checked":true,"text":"核对 Mistral 定价页：Vibe Pro 仍为 $14.99/月，Team 仍为 $24.99/用户/月，均不含税。结构化报价中的 Vibe Education 为已验证学生 $0，最长 12 个月。页面不再列出学生价 $5.99/月。","source":"Mistral 官方定价页","url":"https://mistral.ai/pricing/"},
  {"date":"2026-12-11","checked":true,"text":"核对 MiniMax M Plan 概览：页面没有逐档人民币月费。Scale 的全部模型只受周额度限制，不受 5 小时额度限制。Go、Explore 与 Build 上，M4、图片和视频只消耗周额度，其他模型同时消耗 5 小时额度与周额度。","source":"MiniMax 官方 M Plan 概览","url":"https://platform.minimax.cn/docs/guides/pricing-token-plan.md"},
  {"date":"2026-12-10","checked":true,"text":"核对 OpenCode Go 文档：月费仍为 Go 每月 10 美元、Go Plus 每月 40 美元、Go Teams 每名成员每月 20 美元。Go 与 Go Plus 新增 3、6、12 个月预付，Go 为 28.50、55.50、108 美元，Go Plus 为 114、222、432 美元；12 个月分别折合每月 9 美元和 36 美元。额度仍按月重置。Go Teams 只按月计费，现从 1 名成员起售，中途加入的成员收取 20 美元并获得完整月度额度。文档已不再写至少 2 人，也不再写 2 席最低 40 美元已含下一位。四个示例模型的月度美元上限未变。文档已不再出现 Gemini 4 Argon 五折在 2026 年 11 月 30 日之前的句子，没有据此改上限。","source":"OpenCode Go 官方文档","url":"https://opencode.ai/docs/console/go/"},
  {"date":"2026-12-10","text":"Proton 发布 Lumo Code 与 Lumo API。Free、Basic 和 Plus 使用 Lumo Code 需自备第三方 API 密钥。Ultra 每月含 $50 API 额度，Professional 每用户每月含 $5。使用 Lumo API 密钥时，编程和 API 共用这笔额度。","source":"Proton 定价页与官方博客","url":"https://proton.me/blog/lumo-code-api"},
  {"date":"2026-12-09","text":"Google 宣布个人 Google AI Ultra 可在 Amp、Vercel 的 fx、Hermes Agent、omp、OpenClaw、OpenCode 和 Pi 中使用 Gemini 4 Neon、Carbon、Hydrogen 与 Gemini 3.5 Flash-Lite，试点到 2027-01-09。另有独立月度额度，数字未公布，且不减少 Antigravity、Gemini 应用和 AI Studio 的原有限额。个人订阅者与家庭方案管理者可用；家庭组其他成员、Pro、Plus、Workspace、Education 和 Ultra for Business 不在范围内。Google 不另收费，应用自己的托管功能可能另计。Amp 文档确认可在模型路由中连接该套餐，这些请求适用 Gemini API 未付费服务条款。","source":"Google 官方博客 / Amp 模型选择器文档","url":"https://blog.google/innovation-and-ai/technology/developers-tools/google-ai-ultra-eligible-coding-agents/"},
  {"date":"2026-12-08","text":"千问 Token Plan 团队版接入 Kimi K3.1 Pro。个人版模型表未列该型号。","source":"千问官方更新日志","url":"https://platform.qianwenai.com/docs/token-plan/token-plan-product-updates"},
  {"date":"2026-12-08","text":"Meta Model API 的 Muse Ember 1.1（muse-ember-1.1）自该日起至太平洋时间 2026-12-15 23:59 免费，期间限额 150 RPM、3,000,000 TPM。免费结束后 Standard 价为每百万 tokens 输入 $0.07、缓存 $0.002、输出 $0.35，任意上下文同价。Muse Ember 1.0 在不超过 200K 输入时为输入 $0.10、缓存 $0.004、输出 $0.50；超过则整段按输入 $0.30、缓存 $0.012、输出 $1.50。Muse Code 四档月费仍为 Everyday $5、High $15、Power $50、Maximum $200。","source":"Meta Model API 定价文档","url":"https://dev.meta.ai/docs/pricing-rate-limits"},
  {"date":"2026-12-06","checked":true,"text":"核对 Amp 定价页：Individual（Megawatt）仍为每月 20 美元，卡片写明每月含 20 美元 Amp credits 和 45,000 分钟托管 orb。学生与教师仍可按每月 10 美元订阅 Megawatt。Gigawatt 要切换标签才出现，静态正文只在问答里写它每月含 200 美元 credits，没有写出月费和 orb 分钟，因此不新增该档。","source":"Amp 官方定价页","url":"https://ampcode.com/pricing"},
  {"date":"2026-12-06","checked":true,"text":"核对 Kimchi 托管价目：新增 kimi-k3.1-pro 每百万 tokens 输入 2.00 美元、缓存 0.20 美元、输出 10.00 美元，minimax-m3.1-flash 为 0.15 / 0.015 / 0.60 美元，muse-spark-open-fp4 为 1.25 / 0.15 / 4.25 美元。kimi-k3 与 minimax-m3 仍写 2026-12-17 停服。Coder 仍为每月 20 美元含 25 美元 credits，Teams 仍为每席 35 美元。","source":"Kimchi 官方模型计费文档","url":"https://docs.kimchi.dev/docs/model-apis-pricing"},
  {"date":"2026-12-05","checked":true,"text":"核对 Freebuff 定价页：免费档仍为 $0，页面写每日补充 30 小时。新列出 Starter 每月 $8 或每年 $75、Plus 每月 $25 或每年 $235、Pro 每月 $60 或每年 $560。首页和 README 仍写无限使用、没有月度上限。有限访问的每日小时数未在静态页公布。页面写促销价是临时的，价格可能变化。","source":"Freebuff 定价页 / README / 首页","url":"https://freebuff.com/plans"},
  {"date":"2026-12-05","checked":true,"text":"核对 MiniMax Token Plan 停售说明：旧档支持 M4 与 M3.1 Flash，不含 H3 视频。Plus 可升级到 Go、Explore、Build 或 Scale，Max 可升级到 Explore、Build 或 Scale，Ultra 可升级到 Build 或 Scale。月费仍为 ¥49 / ¥119 / ¥469。M Plan 各档人民币月费仍未逐档标出，未新增套餐。","source":"MiniMax Token Plan 停售说明","url":"https://platform.minimax.cn/docs/m-plan/token-plan-notice.md"},
  {"date":"2026-12-04","text":"MiniMax 发布 M4，支持文本和图像输入，提供 1M 上下文。通过 MiniMax Code 或开放平台 API 使用，套餐可用范围按各家清单核实。","source":"MiniMax 研究博客","url":"https://www.minimax.io/blog/m4"},
  {"date":"2026-12-04","checked":true,"text":"核对 OpenCode Go 模型接口：新增 GLM-5.4 与 MiniMax M4（接口发布日 2026-12-03）。二者与 Gemini 4 Argon 的月度美元上限均为 Go 15、Go Plus 60、Go Teams 20。Argon 标价仍为每百万 tokens 输入 $4、输出 $20、缓存 $0.20；GLM-5.4 为输入 $1.40、缓存 $0.26、输出 $4.40；MiniMax M4 为输入 $0.80、缓存 $0.05、输出 $3.10。文档仍写 Argon 五折适用于 2026-11-30 之前，没有单列其后上限，因此不按五折推算。GLM-5.3、GLM-5.3 Flash、DeepSeek V4.1 Flash、Kimi K3 的示例上限未改。月费仍为 $10 / $40 / 每成员 $20。已验证客户端新增 MiMo Code。","source":"OpenCode Go 文档与模型接口","url":"https://opencode.ai/inference/go/v1/models"},
  {"date":"2026-12-04","checked":true,"text":"核对 Kimchi 价目表：deepseek-v4.1-flash 已不在列表。deepseek-v4.1-flash-1017 仍为每百万 tokens 输入 $0.30、缓存 $0.006、输出 $1.20。kimi-k3 与 minimax-m3 仍写 2026-12-17 停服。Coder 仍为 $20/月含 $25 credits，Teams 仍为 $35/席/月。外部转发费仍为 $0.20 / $0.02 / $0.30。Workspaces 没有公开金额。","source":"Kimchi 模型价目与定价页","url":"https://docs.kimchi.dev/docs/model-apis-pricing"},
  {"date":"2026-12-04","checked":true,"text":"核对 MiniMax：停售通知的对照表写明 Token Plan 支持语言模型 M4，已购套餐可继续使用最新模型。M Plan 概览列出 Go、Explore、Build、Scale，语言模型为 M4 与 M3.1 Flash，相对用量约为 Go 的 3 倍、12 倍、33 倍。通知写订阅价格与语言模型额度保持不变，但没有逐档人民币月费，因此不新增套餐，Token Plan 月费仍为 ¥49 / ¥119 / ¥469。","source":"MiniMax Token Plan 停售通知 / M Plan 概览","url":"https://platform.minimax.cn/docs/m-plan/token-plan-notice.md"},
  {"date":"2026-12-03","text":"AutoClaw 更新 GLM-5.4 说明：有每周额度的套餐使用 GLM-5.4 时，额度为 GLM-5.3 的 1.5 倍。概览积分系数仍为 GLM-5.4 输入 4.6、缓存 1.1、输出 16，GLM-5.3 为 6.9 / 1.7 / 24。月费未改。","source":"AutoClaw 官方模型博客","url":"https://autoclaw.z.ai/en/blog/model/GLM-5.4/"},
  {"date":"2026-12-03","text":"GitHub Copilot 代码审查新增依赖漏洞与许可证合规扫描，处于公开预览。Pro、Pro+、Max、Business 与 Enterprise 可用，默认关闭，并会计入该次审查消耗的 AI credits。页面没有写出增加的数量。各档月费未改。","source":"GitHub 官方更新日志","url":"https://blog.github.com/changelog/2026-12-03-copilot-code-review-dependency-scans/"},
  {"date":"2026-12-03","checked":true,"text":"核对 OpenCode Go 模型接口：Gemini 4 Argon 标价仍为每百万 tokens 输入 $4、输出 $20、缓存 $0.20。月度美元上限现为 15、60 与 20 美元，依次对应三档（12 月 2 日接口仍为 30、120 与 35 美元）。文档仍写五折适用于 2026-11-30 之前，没有写出其后的上限，因此按接口原文记录，不另行推算。三档月费仍为 $10、$40 与每成员 $20。GLM-5.3、GLM-5.3 Flash、DeepSeek V4.1 Flash、Kimi K3 的月度上限未改。","source":"OpenCode Go 文档与模型接口","url":"https://opencode.ai/inference/go/v1/models"},
  {"date":"2026-12-03","checked":true,"text":"核对 Kimchi 模型价目：deepseek-v4.1-flash 已不在表中，页面也不再写它的停服提示；deepseek-v4.1-flash-1017 仍为每百万 tokens 输入 $0.30、缓存 $0.006、输出 $1.20。kimi-k3 与 minimax-m3 仍写 2026-12-17 停服。新增 deepseek-v4-flash-0731（$0.14 / $0.07 / $0.28）、glm-5.3-flash（$0.15 / $0.03 / $0.50）、gemma-4-31b（$0.09 / $0.05 / $0.34）和 ergo-1.0（$1.00 / $0.03 / $3.00）。外部转发费仍为 $0.20 / $0.02 / $0.30。Coder 仍为 $20/月含 $25 credits，席位档仍为 $35/席/月，Code Review 仍为 $25/用户/月。Workspaces 没有公开金额。","source":"Kimchi 官方定价与模型价目","url":"https://docs.kimchi.dev/docs/model-apis-pricing"},
  {"date":"2026-12-02","text":"Google 发布 Gemini 4 Live 与 Gemini 4 Live Translate，面向实时语音和同声翻译。Gemini 4 Live 已进入 Antigravity 的语音模式，并在 Gemini Live API 与 AI Studio 提供。公告没有新的编程订阅月费。","source":"Google 官方博客","url":"https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-live-gemini-4-live-translate/"},
  {"date":"2026-12-02","text":"Mistral Cloud 上线 GLM-5.4，模型 ID 为 zai-glm-5-4，区域为欧盟端点。按量价与 GLM-5.3 相同：每百万 tokens 输入 $1.4、缓存输入 $0.14、输出 $4.4。公告没有改 Mistral Vibe 的订阅月费。","source":"Mistral 官方发布博客","url":"https://mistral.ai/news/glm-5-4/"},
  {"date":"2026-11-30","text":"官方公告 Cursor 桌面应用改称 Grok Build，原 Grok Build 终端成为配套 TUI，并换上 Cursor 的 agent harness 与第三方模型。公告写核心 IDE、会话和第三方模型体验不变，没有宣布订阅调价。cursor.com/pricing 现跳转到 grok.com/pricing，个人档仍为每月 $0 / $8 / $30 / $100 / $200。订阅文档最后更新仍是 2026-10-11，正文仍写 Cursor。2026-12-07 起，Slack、GitHub、Linear、Jira 等处的 @Cursor 改为 @Build；调用 agent 的命令行和 API 自动化继续有效。","source":"Grok 官方公告 / 定价页 / 订阅文档","url":"https://grok.com/news/cursor-is-now-grok-build"},
  {"date":"2026-11-30","text":"GitHub Copilot 的 JetBrains 插件不再支持 IDE 2025.2，需 2025.3 或以上才能继续收到更新。同一次更新加入可定时运行的自动化任务预览，并可以在 Copilot agent 中配置 Microsoft Foundry 与 Azure OpenAI 模型。各档月费未改。","source":"GitHub 官方更新日志","url":"https://github.blog/changelog/2026-11-30-automation-and-more-in-github-copilot-for-jetbrains"},
  {"date":"2026-12-02","checked":true,"text":"核对 OpenCode Go：月费仍为 Go $10、Go Plus $40、Go Teams $20/成员（至少 2 人，最低 $40/月已含第二位成员）。Gemini 4 Argon 的模型接口标价现为每百万 tokens 输入 $4、输出 $20、缓存 $0.20，月度上限仍是 $30 / $120 / $35。文档仍写五折适用于 2026-11-30 之前，没有写出其后的新上限，因此没有把上限翻倍。新增 Beam Contributor（免费，需允许训练，中国大陆及港澳等多个地区不可用）和 Iceman Contributor Free（限时免费，需允许用于改进模型）。","source":"OpenCode Go 文档与模型接口","url":"https://opencode.ai/docs/console/go/"},
  {"date":"2026-12-01","checked":true,"text":"核对 Gemini API 定价：Gemini 4 Argon 与 Gemini 4 Carbon 的 Standard 付费档自该日起为每百万 tokens 输入 $4、输出 $20、缓存 $0.20（此前介绍价 $2 / $10 / $0.10）。Batch 与 Flex 为 $2 / $10 / $0.10，Priority 为 $7.20 / $36 / $0.36。免费层仍不可用。页面仍并列写出 11 月 30 日前的介绍价。","source":"Gemini API 定价","url":"https://aistudio.google.com/docs/pricing.md"},
  {"date":"2026-11-30","text":"GitHub Copilot 下线 Claude Opus 4.8 (fast)。全部 Copilot 体验的模型选择器不再提供该模型，建议改用最新 Claude Opus。各档月费未改。","source":"GitHub 官方更新日志","url":"https://github.blog/changelog/2026-11-30-claude-opus-4-8-fast-deprecated-on-november-30-2026"},
  {"date":"2026-11-25","text":"GitHub 预告 12 月 30 日起调整部分组织的 Copilot 代码审查默认计费对象。","source":"GitHub 官方更新日志","url":"https://github.blog/changelog/2026-11-25-copilot-code-review-billing-will-default-to-the-organization"},
  {"date":"2026-11-24","text":"Cognition 发布 SWE-2.1。","source":"Cognition 发布公告","url":"https://cognition.com/blog/swe-2-1"},
  {"date":"2026-11-23","text":"Z.ai 公布 GLM-5.4 接入 AutoClaw。","source":"AutoClaw 官方模型博客","url":"https://autoclaw.z.ai/blog/model/GLM-5.4/"},
  {"date":"2026-11-20","text":"阶跃 Step Plan 调整在售档，Max 每月 ¥399 含 20,000M Credit。Mini 和原 ¥699 Max 停止新购，符合条件的原订阅到期后 15 天内仍可重购。","source":"阶跃星辰官方公告","url":"https://platform.stepfun.com/docs/zh/announcements/step-plan-tier-adjustment"},
  {"date":"2026-11-18","text":"Google 发布 Gemini 4 Neon。","source":"Google 官方博客 / Gemini API 定价 / GitHub 更新日志","url":"https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/"},
  {"date":"2026-11-18","text":"GitHub 公布 Gemini 4 Neon 接入 Copilot 的适用范围。","source":"GitHub 官方更新日志","url":"https://github.blog/changelog/2026-11-18-gemini-4-neon-in-github-copilot"},
  {"date":"2026-11-17","text":"OpenAI 发布 GPT-6.2 Astra 和 GPT-6.2 Sol。","source":"OpenAI 官方发布","url":"https://openai.com/index/introducing-gpt-6-2-astra-sol"},
  {"date":"2026-11-17","text":"GitHub 公布 GPT-6.2 Astra 和 GPT-6.2 Sol 接入 Copilot。","source":"GitHub 官方更新日志","url":"https://github.blog/changelog/2026-11-17-openais-gpt-6-2-astra-and-gpt-6-2-sol-now-available"},
  {"date":"2026-11-17","text":"GitHub 公布 MAI Code 2 与 MAI Code 2 Flash 的 Copilot 使用资格。","source":"GitHub 官方更新日志","url":"https://github.blog/changelog/2026-11-17-mai-code-2-and-mai-code-2-flash-in-github-copilot"},
  {"date":"2026-11-17","text":"GitHub 更新 Copilot Fusion 的可用范围和模型信息。","source":"GitHub 官方更新日志","url":"https://github.blog/changelog/2026-11-17-github-copilot-fusion-updates-more-availability-benchmarks-and-models"},
  {"date":"2026-11-16","text":"GitHub Copilot 公布 11 月 16 日模型下线名单；部分个人年付订阅保留 Claude Opus 4.8。","source":"GitHub 官方更新日志","url":"https://github.blog/changelog/2026-11-16-github-copilot-models-deprecated-on-november-16-2026"},
  {"date":"2026-11-13","text":"GitHub 公布 Copilot 部分模型的 12 月退役安排。","source":"GitHub 官方更新日志","url":"https://github.blog/changelog/2026-11-13-upcoming-deprecation-of-selected-github-copilot-models-in-december"},
  {"date":"2026-11-13","text":"GitHub 公布 Gemini 4 Hydrogen 接入 Copilot 的适用范围。","source":"GitHub 官方更新日志","url":"https://github.blog/changelog/2026-11-13-gemini-4-hydrogen-in-github-copilot"},
  {"date":"2026-11-12","text":"Google 发布 Gemini 4 Hydrogen。","source":"Google 官方博客 / Gemini API 定价","url":"https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-hydrogen/"},
  {"date":"2026-11-10","text":"Google 发布 Gemini 4 Carbon。","source":"Google 官方博客 / Gemini API 定价","url":"https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-carbon-now-available/"},
  {"date":"2026-11-10","text":"GitHub 公布 Gemini 4 Carbon 接入 Copilot 的适用范围。","source":"GitHub 官方更新日志","url":"https://github.blog/changelog/2026-11-10-gemini-4-carbon-in-github-copilot"},
  {"date":"2026-11-09","text":"千问 Token Plan 个人版四档月额度上调，Pro 月价降至 ¥312，存量订阅在下一周期按新价续费。","source":"千问个人版权益","url":"https://platform.qianwenai.com/docs/token-plan/personal/token-plan-personal-overview"},
  {"date":"2026-11-09","text":"Anthropic 发布 Claude Fable 5.2 和 Mythos 5.2。","source":"Anthropic 官方发布公告 / API 定价","url":"https://www.anthropic.com/claude-fable-and-mythos-5-2"},
  {"date":"2026-11-09","text":"GitHub 公布 Claude Fable 5.2 接入 Copilot。","source":"GitHub 官方更新日志","url":"https://github.blog/changelog/2026-11-09-claude-fable-5-2-in-github-copilot"},
  { date: "2026-11-05", text: "OpenAI 发布 GPT-6 Cyber，用于在研究者指定的范围内查找和验证软件漏洞。首批获批的 Daybreak Red 客户可通过 API 和 Codex 使用。", source: "OpenAI 发布公告", url: "https://openai.com/index/introducing-gpt-6-cyber" },
  { date: "2026-11-05", text: "Google 发布 Gemini Omni 1.2 Flash，支持生成最长 15 秒的视频，并可用后续指令逐轮编辑。Gemini API、Google Vids 和 Gemini 企业产品开始提供该模型。", source: "Google 开发者公告", url: "https://blog.google/innovation-and-ai/technology/developers-tools/introducing-gemini-omni-1-2-flash/" },
  { date: "2026-11-05", checked: true, text: "核对 Kimi K3.1 Pro 权重：Moonshot AI 已在官方模型仓库提供下载、自部署说明和专用许可。托管 API 的模型标识为 kimi-k3.1-pro。", source: "Moonshot AI 官方模型卡", url: "https://huggingface.co/moonshotai/Kimi-K3.1-Pro" },
  { date: "2026-11-04", text: "Cognition 发布编程模型 SWE-2 Flash，已接入 Devin Desktop 和 CLI，可用于代码审查、功能开发和文档更新。官方称其定价为 SWE-2 的五分之一。", source: "Cognition 发布公告", url: "https://cognition.com/blog/swe-2-flash" },
  { date: "2026-11-04", text: "腾讯发布混元 Hy4，新增视觉理解与电脑操作能力，可结合命令行和图形界面完成任务。腾讯云 TokenHub、WorkBuddy 和 CodeBuddy 已接入；公告将权重开放列为后续计划。", source: "腾讯混元发布公告", url: "https://www.tencent.com/zh-cn/tencent-launches-hy4-joining-the-ranks-of-the-worlds-leading-open-source-ai-models/" },
  { date: "2026-11-04", text: "Ricursive 发布面向编程智能体的 Ripple-65B Preview。开发者可从 Hugging Face 下载模型权重，也可通过 OpenRouter 等托管服务调用。", source: "Ricursive 发布公告", url: "https://www.ricursive.com/ripple" },
  { date: "2026-11-04", text: "OpenAI 发布 Images 2.6，在 ChatGPT、Codex 和 API 提供图像生成与多轮编辑。API 提供 Flare 和 Sunburst 两款模型，分别面向快速出图和更精细的编辑。", source: "OpenAI 发布公告", url: "https://openai.com/index/introducing-images-2-6" },
  { date: "2026-10-29", text: "Mistral 开放改进版 Mistral Large 4（Le Chonk）权重，开发者可自行部署用于编程和防御性安全任务。该系列此前已开启公开预览。", source: "Mistral 权重发布公告", url: "https://mistral.ai/news/mistral-large-4-oss/" },
  { date: "2026-10-28", text: "Google 公布 Gemini 4 Carbon，面向长程软件工程与网络安全任务。公告发布时模型仍在进行安全测试，Google 尚在准备面向开发者的产品入口。", source: "Google DeepMind 公告", url: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-carbon/" },
  { date: "2026-10-26", text: "OpenAI 推出 GPT-6.1 Terra，开始向 ChatGPT Work、Codex 和 API 用户提供。开发者可用 gpt-6.1-terra 调用，适用于软件工程、视觉推理和电脑操作任务。", source: "OpenAI 发布公告", url: "https://openai.com/index/introducing-gpt-6-1-terra" },
  { date: "2026-10-26", checked: true, text: "核对 Meta Muse Code 与 API：四档月费 $5 / $15 / $50 / $200 和 Wonder / Spark 输入、缓存、输出单价均与10-14记录一致。订阅默认 Contributor，内容可用于训练；可关闭但用量较少、差额未公开。Wonder Full 仍仅 Power / Maximum 订阅，无 API；Wonder 系列在韩国不可用，Windows 不支持语音。当前模型页未再标 preview，本次不推断 GA 日期。", source: "Meta 官方订阅 / 模型 / 定价文档", url: "https://dev.meta.ai/docs/muse-code/subscriptions" },
  {"date":"2026-10-23","text":"Kimi Code 全量上线 Kimi K3.1 Pro。新版 Plus 起可用，最高 1M 上下文与 Highspeed 需 Pro 或以上。旧版分别从 Moderato、Allegretto 起开放。","source":"Kimi Code 更新日志","url":"https://www.kimi.com/code/docs/kimi-code/whats-new.html"},
  { date: "2026-10-15", checked: true, text: "核对并新增 Freebuff、Kimchi、HumanLayer 共 8 档：Freebuff 广告支持且含模型，地区和客户端决定额度；Kimchi Coder $20/月含 $25 credits，Teams $35/席/月列 $45 credits（是否逐席累计未知），开源 CLI 自备推理；HumanLayer Starter 免费、Pro $100/人/月，均自备模型账户/API。收录日不是产品首发日。", source: "三家官方定价与文档", url: "https://kimchi.dev/pricing" },
  { date: "2026-10-15", checked: true, text: "核对 OpenCode Go / Go Plus：月费仍为 $10 / $40，模型池现含 Claude Haiku 5.5、Gemini 4 Argon Contributor，另有 Step 5 Preview Free 等限时免费模型。Contributor 月度上限限时 2× 为 $60 / $240，提示和补全可能用于训练，非 ZDR；促销结束日未知。用量受 5h/周/月窗口约束，不能将各模型适用上限相加。", source: "OpenCode 官方 Go 文档", url: "https://opencode.ai/v2/docs/console/go/" },
  { date: "2026-10-15", checked: true, text: "核对 Step 5 Preview：StepFun 官网已写明模型权重现已开放，并链接官方 FP8 / BF16 仓库与推理代码。现有托管 API 和 Step Plan 已在库，本次只补开放权重状态，不改付费价格；首次公开权重的准确时间未核定。", source: "StepFun 官网与官方模型仓库", url: "https://www.stepfun.com/" },
  { date: "2026-10-14", text: "GitHub 更新 HydraFusion 并增加 Max 编排选项（研究预览）：付费个人与组织档启用预览后可用，组织还受模型策略约束。它只编排用户本档获准的模型，按实际模型标准 AI credits 计费，无额外编排费，不适用 Auto 折扣；不能据内部模型示例扩张 Pro 的旗舰资格。", source: "GitHub 官方更新日志与 HydraFusion 文档", url: "https://github.blog/changelog/2026-10-14-hydrafusion-updates-and-new-max-option" },
  { date: "2026-10-14", checked: true, text: "核对 Gemini 4 Argon 的订阅与 API 入口并写入数据：Google AI Ultra（5x / 20x）模型加入 Argon（Antigravity 可用）；Pro 备注写明 Argon 只在 Gemini 应用与搜索 AI 模式中提供；Plus 官网卡片现列 Gemini 3.6 Flash，模型改为 Gemini 3.6 Flash 与 Deep Research；新增 Gemini 4 Argon API 行；Copilot Pro+ / Max / Business / Enterprise 模型清单加入 Argon。各档月价不变。", source: "Google AI 计划 / Antigravity 模型表 / GitHub Copilot 计划页", url: "https://one.google.com/about/google-ai-plans/" },
  { date: "2026-10-14", text: "GPT-5.5 在 ChatGPT、ChatGPT Work 与 Codex 的全部方案中于 2026-10-14 退役；OpenAI API 不受影响，经 API 提供模型的平台仍可继续列出 GPT-5.5。", source: "OpenAI Codex 定价文档", url: "https://learn.chatgpt.com/docs/pricing" },
  { date: "2026-10-14", checked: true, text: "核查 BigModel 国内 GLM Coding Plan：概览页写明已订阅用户升级套餐后，积分额度按新档位立即刷新；续费不重置积分额度，原刷新周期不变。页面未写规则起始日期，本条按实际核查日记录，不推断 Z.ai 同样适用。", source: "BigModel 官方文档", url: "https://docs.bigmodel.cn/cn/coding-plan/overview.md" },
  { date: "2026-10-14", checked: true, text: "收录 Meta Muse Code（终端与 CI 编程 Agent，macOS / Linux / Windows）四档订阅：Everyday $5、High $15、Power $50、Maximum $200（每月，按首次订阅日自动续费，未列年付）。Everyday 每 5 小时 10–50 条提示，其余为其 5 / 20 / 80 倍；Power 起含 Muse Wonder Full。另收录 Muse Wonder 与 Muse Spark 的 API 价格。Meta 政策写明经 Coding Harness Subscription 访问默认按 Contributor 服务处理（内容可用于训练），需在账户设置改为 Standard；中国大陆与港澳在受限地区之列。", source: "Meta Muse Code 订阅页 / 开发者文档", url: "https://dev.meta.ai/products/muse-code" },
  { date: "2026-10-13", text: "GitHub Copilot 企业托管设置新增启动时强制刷新策略（forceRemoteSettingsRefresh）：开启后 Copilot CLI、VS Code 与 GitHub Copilot app 启动时必须取得最新的服务端策略，无法确认时拒绝运行；托管设置的 sandbox 键开始强制最低客户端版本，固定旧版本的用户须升级。属企业管理控制，不涉及价格与额度。", source: "GitHub 官方更新日志", url: "https://github.blog/changelog/2026-10-13-enterprise-managed-settings-enforcement-updates" },
  { date: "2026-10-13", text: "Cursor Origin 新增 20 多个部署、CI、代码审查、安全、监控和项目管理集成，App Marketplace 开放公开提交，审核通过后上架。公告未列订阅资格或收费，不涉及价格、模型与额度。", source: "Cursor 更新日志", url: "https://cursor.com/changelog/origin-app-marketplace" },
  { date: "2026-10-13", text: "智谱介绍法律专用模型 GLM-Legal（基于 GLM-5.3-Flash），面向合同、证据与合规工作流，开放 beta 申请；AutoClaw 集成仍预告即将提供。未公布 API 单价或 GLM Coding Plan 权益，不据底座模型推定编程套餐资格。", source: "AutoClaw 官方模型博客", url: "https://autoclaw.z.ai/blog/model/GLM-Legal/" },
  { date: "2026-10-13", text: "Google 全球开放 Gemini 4 Argon（gemini-4-argon，稳定版），此前（9-30）只向 Fairwind 计划的受信网络防御者开放。付费 API 经 AI Studio 与 Gemini 平台提供，介绍价输入 $2 / 输出 $10（缓存 $0.10）至 11 月 30 日，12 月 1 日起 $4 / $20；免费层不可用，1M 统一输入输出上下文。Google AI Pro 与 Ultra 可在 Gemini 应用和搜索 AI 模式使用（部分国家）；Antigravity 只对 Ultra 与企业版开放（app、CLI 与 IDE 扩展，独立 Antigravity IDE 不支持）。", source: "Google 官方博客 / Gemini API 定价", url: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-argon/" },
  { date: "2026-10-13", text: "Gemini 4 Argon 在 GitHub Copilot 正式可用：Pro+、Max、Business 与 Enterprise 可在 VS Code、Visual Studio、JetBrains、Xcode、Eclipse、Copilot CLI、coding agent 与 Copilot App 中选用，按供应商牌价从 AI credits 扣费；Business / Enterprise 管理员可在模型策略中关闭。计划页标明 Pro 不含。", source: "GitHub 官方更新日志", url: "https://github.blog/changelog/2026-10-13-gemini-4-argon-in-github-copilot" },
  { date: "2026-10-13", checked: true, text: "核对 Anthropic 与 GitHub Copilot 并写入套餐数据：Claude Max 5x / 20x 每月另含 $100 / $200 Claude Platform API 赠额，Team 每个标准 / Premium 席位 $20 / $100（全团队封顶 $500），赠额不用于交互式 Claude Code；Sonnet 5.5 缓存读按 $0.10 计价，新增 Haiku 5.5 API 行（≤100K 提示 $0.10 / $0.50）。Copilot Pro / Pro+ 的模型列表移除 10-02 弃用的版本、补列 Haiku 5.5；Pro 的额度折算改用 Gemini 3.8 Flash 的 Copilot 促销价（至 2026-12-31）。", source: "Anthropic 帮助中心 / GitHub Docs", url: "https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-and-team-plans" },
  { date: "2026-10-12", text: "GitHub Copilot 企业遥测新增身份归属：管理员可把 Copilot 活动归到具体用户，而不采集提示词、响应或工具内容。身份与另外五类内容的采集各有开关，默认全部关闭；支持 Copilot CLI、GitHub Copilot app 与使用 Agent Host 的 VS Code。显式托管值优先于本机设置、SDK 配置与环境变量；旧的 captureContent 只覆盖五类内容，不开启身份采集。不涉及价格与额度。", source: "GitHub 官方更新日志", url: "https://github.blog/changelog/2026-10-12-client-telemetry-user-attribution-and-configurable-capture" },
  { date: "2026-10-12", text: "xAI 推出 The X Subscription，把 Grok、Grok Bot、Cursor 与 X Premium 合成一个订阅：个人档 Free $0 / Plus $8 / Premium $30 / Super $100 / Ultra $200（每月，年付 $80 / $300 / $1000 / $2000），团队档 Premium / Super / Ultra 每席 $30 / $100 / $200。Grok 与 Cursor 共用每周第一方用量池（Plus 为基准，Premium 4×、Super 15×、Ultra 50×），Plus 仅 Grok 模型、不含 Grok Bot；Premium 起可在 Cursor 用 Claude、GPT 等第三方模型，但从首次调用起按 API 牌价预充值另付，团队档再加 $0.25/百万 tokens。原 SuperGrok、Cursor 与 X Premium 套餐停止新注册，现有用户可保留或自愿切换（切换不可撤销）。", source: "xAI 官方公告与订阅文档", url: "https://x.ai/news/x-subscription" },
  { date: "2026-10-12", text: "Meta 发布 Muse Wonder（muse-wonder-1.0）与高能力版 Muse Wonder Full，均为 1M 上下文。Muse Wonder 可通过 Meta Model API（输入 $4 / 输出 $20、缓存 $0.20，文档标为预览）与 Muse Code 使用；Wonder Full 不开放 API，只在 Muse Code Power Usage（$50/月）与 Maximum Usage（$200/月）订阅中提供。消费端 Muse 的接入随后推出。", source: "Meta 官方新闻 / Meta 开发者文档", url: "https://about.fb.com/news/2026/10/introducing-muse-wonder-models/" },
  { date: "2026-10-10", text: "Amp 新增 Claude Code 模式，基于 Claude Agent SDK，可连接已有 Claude Pro/Max 订阅；模式本身不额外收费，自建 runner 免费，云端 orbs 仍单独计费。原订阅不覆盖 Amp 自有 Dial 模式或 raw model；模型资格与用量仍受原订阅限制。", source: "Amp 官方公告与 Dial 文档", url: "https://ampcode.com/news/use-your-claude-plan" },
  { date: "2026-10-10", text: "GitHub Copilot 的 JetBrains 插件结束对 IDE 2025.1 的支持，需 2025.2 或以上；新增企业管理员托管的默认模型与 MCP 服务器自动启动开关。属编程入口兼容性变化，不涉及价格与额度。", source: "GitHub 官方更新日志", url: "https://github.blog/changelog/2026-10-10-new-controls-and-chat-improvements-in-copilot-for-jetbrains" },
  { date: "2026-10-10", checked: true, text: "核查 BigModel / Z.ai GLM Coding Plan：概览页已撤下双节与夜间活动宣传，夜间活动详情仍写明 9 月 3 日至 10 月 7 日；常规非高峰 5 折规则仍在，未见延期公告。", source: "BigModel / Z.ai 官方文档", url: "https://docs.bigmodel.cn/cn/coding-plan/overview.md" },
  { date: "2026-10-09", text: "Claude Managed Agents 新增动态多 Agent 工作流测试版：Agent 可编写分阶段运行多个 Agent 并汇总结果的工作流程序，由服务器在后台执行（需 managed-agents-2026-04-01 测试头）。属 API 功能更新，不代表 Claude Code 各订阅档新增免费调用或额度。", source: "Claude Platform 官方发行说明", url: "https://platform.claude.com/docs/en/release-notes/overview" },
  { date: "2026-10-08", text: "OpenCode v2.0.26 将 Step 5 Preview Free 加入限时免费模型并移除 Fledge Alpha Free；这是 OpenCode 托管入口的临时权益，不代表 StepFun API 或 Step Plan 永久免费。", source: "OpenCode 官方更新日志", url: "https://opencode.ai/changelog" },
  { date: "2026-10-08", text: "OpenAI 在 Responses API 为 GPT-6.1 Sol 开放 Ultrafast 模式（gpt-6.1-sol 配 service_tier=ultrafast），全部 API 用户可用、独立限流，单价为标准档 6 倍（≤272K 输入时 $12 / 缓存 $0.60 / 输出 $60 每百万 tokens）。Codex 与 ChatGPT Work 中仅 Pro $500 及符合条件的 Enterprise / Edu 可用：订阅内额度按 8 倍计量，购买的 credits 与企业按量按 6 倍计费。标准价格不变。", source: "OpenAI API 发行说明与 Codex 速度文档", url: "https://developers.openai.com/api/docs/changelog" },
  { date: "2026-10-08", text: "GitHub Copilot 代码审查新增组织计费与权限控制：默认仍扣发起成员自身额度（用尽则审查失败）；组织所有者可改为计入仓库所属组织（须启用 AI Credits 付费用量，可设预算），也可只允许组织或企业发放的许可证发起审查。", source: "GitHub 官方更新日志", url: "https://github.blog/changelog/2026-10-08-copilot-code-review-new-organization-billing-options-and-controls" },
  { date: "2026-10-08", text: "JetBrains 发布开源模型 Mellum2.1：12B MoE（2.5B 激活参数），面向编程 Agent 与子 Agent，Apache 2.0 权重已上 Hugging Face；GGUF 构建与 MTP 推测解码头仍标「即将提供」。自托管需自备算力，JetBrains 订阅档是否提供托管调用未见说明。", source: "JetBrains 官方博客", url: "https://blog.jetbrains.com/ai/2026/10/mellum2-1-gets-to-work-a-fast-open-model-for-coding-agents/" },
  { date: "2026-10-07", text: "Claude Haiku 5.5 在 GitHub Copilot 正式可用，向 Pro、Pro+、Max、Business 与 Enterprise 逐步开放，可在 VS Code、Copilot CLI、云 Agent、Copilot App、JetBrains 等入口选用，按供应商牌价计入 AI Credits（≤100K 提示 $0.10 / $0.50）；组织管理员可用模型策略控制。", source: "GitHub 官方更新日志", url: "https://github.blog/changelog/2026-10-07-claude-haiku-5-5-in-github-copilot" },
  { date: "2026-10-07", text: "Anthropic 发布 Claude Haiku 5.5，面向高频、低成本任务，也可作为编程子 Agent；同日宣布 Sonnet 5.5 缓存读取价格减半，以及 Max / Team 订阅按月 API 赠额（逐步开放）。具体计费门槛与赠额资格以官方文档为准。", source: "Anthropic 官方发布博客", url: "https://www.anthropic.com/claude-haiku-5-5" },
  { date: "2026-10-06", text: "Mistral 发布 Large 4 公开预览，可通过 Mistral Studio 的预览 API 使用，支持编程、Agent 与多模态任务。官方计划于 10 月底发布权重；当前仍为预览阶段。", source: "Mistral 官方发布博客", url: "https://mistral.ai/news/mistral-large-4/" },
  { date: "2026-10-06", checked: true, text: "OpenAI Codex 定价页核对：与 10-05 一致——Free/Go $8/Plus $20/Pro $100–500/Business $20–25、Plus 各模型 5 小时条数、GPT-5.5 确认 10-14 退役、GPT-5.6 Sol 促销 credits 价（至少至 11-21）与 Speed 两口径倍率（订阅内 2.5×/8×，credits/企业 2×/6×）均无变化；Codex Security 仍仅限 Business/Enterprise、无公开定价。官方周报（9-28~10-02）无新价格条目，Ultrafast 仅 Pro $500 与库一致；第三方「Pro 200 于 9-29 重新开放」与官方页三档 Pro 均在售一致，无需改库。", source: "OpenAI Codex 定价文档", url: "https://learn.chatgpt.com/docs/pricing" },
  { date: "2026-10-06", checked: true, text: "Anthropic 核对：API 定价页与库内一致，无 10 月调价——Opus 5.5 $4/$20（Fast $8/$40、缓存读 $0.20）、Sonnet 5.5 与 5 $2/$10、Haiku 4.5 $1/$5。新增观察：Claude Managed Agents 在按 token 计费之外新增会话运行时费 $0.08/会话小时；属代理运行时的独立计量单位，不折入每百万 tokens 牌价表，暂不单列 API 行。", source: "Anthropic 定价文档", url: "https://platform.claude.com/docs/en/about-claude/pricing" },
  { date: "2026-10-06", checked: true, text: "国内与工具核对：智谱 / Z.ai 无新调价，双节非高峰 5 折与夜间畅用进行至 10-07（最后一天），V3 三档 5h 积分 2,000/12,000/28,000、周上限 10,000/60,000/140,000 与库一致；BigModel API 牌价 GLM-5.3 ¥8/¥28、GLM-5.3-Flash ¥0.8/¥2.8、FlashX ¥2/¥7（缓存存储限时免费）与库一致。Kimi API K3 ¥20/¥100（缓存命中 ¥2）、K2.7-Code ¥6.5/¥27（缓存 ¥1.30）与库一致；Cursor Hobby 免费 / Individual $20 / Teams $40（子档 Ultra $200、Teams Premium $120 已在库）无变化。", source: "Z.ai / BigModel / Kimi / Cursor 官方定价页", url: "https://docs.bigmodel.cn/cn/guide/start/pricing.md" },
  { date: "2026-10-06", checked: true, text: "Google 核对：Gemini API 定价页（10-01 更新）与库一致——Gemini 3.8 Flash 介绍价 $0.75/$3.75 至 2026-12-31、2027-01-01 起 $1.50/$7.50，3.1 Pro Preview $2/$12；官方 API 定价页仍无 Gemini 4 系列，「Gemini 4 Argon 介绍价 $2/$10」传闻（社交平台二次传播）继续无官方佐证，未入库。新增弃用公告：Gemini 2.5 Flash Image（Nano Banana）已于 10-02 停用，属图像模型，不影响编程额度。订阅档位消费页价格为 JS 动态渲染，本日未复核（10-05 真实浏览器核对仍有效）。", source: "Gemini API 定价", url: "https://ai.google.dev/gemini-api/docs/pricing" },
  { date: "2026-10-05", checked: true, text: "OpenAI Codex 定价页核对：订阅档位、Plus 额度表、Pro $100/$200/$500（目前无 5 小时上限）、GPT-5.5 确认 10-14 退役与 GPT-5.6 Sol 促销 credits 价（至少至 2026-11-21）均与库内一致。新增观察：定价页导航出现 Codex Security（IDE 插件 / CLI / Codex Security Cloud，Cloud 为 research preview 扫描 GitHub 仓库），官方页无公开定价——第三方「Code Security $30/活跃提交者/月」无官方对应条目，未入库；Speed 倍率官方区分两口径：订阅内额度 Fast 2.5× / Astra Ultrafast 8×，购买 credits 与企业按量 Fast 2× / Ultrafast 6×。", source: "OpenAI Codex 定价文档", url: "https://learn.chatgpt.com/docs/pricing" },
  { date: "2026-10-05", checked: true, text: "Anthropic 核对：API 与订阅页均与库内一致，无 10 月调价——Opus 5.5 $4/$20（Fast $8/$40、缓存读 $0.20）、Sonnet 5.5 与 5 $2/$10、Haiku 4.5 $1/$5；订阅 Pro $17（年付）/$20（月付）、Max $100 起 5x/20x、Team 标准 $20–25 / Premium $100–125 每席。官方横幅公告「Claude Cowork is now just Claude」正向 Pro/Max 滚动，不涉及价格。", source: "Anthropic 定价文档", url: "https://platform.claude.com/docs/en/about-claude/pricing" },
  { date: "2026-10-05", checked: true, text: "国内与工具核对：智谱 / Z.ai 无新调价，双节非高峰 5 折与夜间畅用（均至 10-07）进行中，V3 三档 5h 积分 2,000/12,000/28,000、周上限 10,000/60,000/140,000 与库内一致；Kimi API K3 ¥20/¥100、K2.7-Code ¥6.5/¥27（缓存命中 ¥1.30）与库内一致；Cursor Hobby 免费 / Individual $20 / Teams $40 每席无变化。", source: "Z.ai / BigModel / Kimi / Cursor 官方定价页", url: "https://docs.z.ai/devpack/overview.md" },
  { date: "2026-10-05", checked: true, text: "Google 核对：AI Plus $4.99 / AI Pro $19.99 / AI Ultra $99.99（5x 与 20x 分层）与 10-04 校正值一致；Gemini API 定价页（10-01 更新）确认 Gemini 3.8 Flash 介绍价 $0.75/$3.75 只到 2026-12-31、2027-01-01 起涨至 $1.50/$7.50，已补进 API 表备注。第三方「Gemini 4 Argon 9-30 发布、介绍价 $2/$10」在官方 API 定价页无 Gemini 4 系列对应，未入库。", source: "Google AI Plans / Gemini API 定价", url: "https://ai.google.dev/gemini-api/docs/pricing" },
  { date: "2026-10-03", checked: true, text: "OpenAI Codex 定价页核对：与 10-01 口径一致（Plus 各模型 5 小时条数、Pro $100/$200/$500 目前无 5 小时上限、GPT-5.5 确认 10-14 全线退役）。新增确认：GPT-5.6 Sol 促销 credits 价（输入 100 / 缓存 10 / 输出 500 每百万 tokens）官方写明至少延续至 2026-11-21；Speed 档倍率 Fast 2.5×、Astra Ultrafast 订阅内 8×。第三方「Plus 用量 10-30 起 20×降为 10×」传闻在官方页无对应倍率标注，未入库。", source: "OpenAI Codex 定价文档", url: "https://learn.chatgpt.com/docs/pricing" },
  { date: "2026-10-03", checked: true, text: "Anthropic API 定价页核对：与库内一致，无 10 月调价——Opus 5.5 $4/$20（缓存读 $0.20 = 输入价 0.05×，5m 写 $5 / 1h 写 $8）、Sonnet 5.5 与 Sonnet 5 $2/$10 标准价、Haiku 4.5 $1/$5；Opus 5.5 Fast 模式 $8/$40，inference_geo us 区 1.1×。第三方「API 10-01 调价」说法与官方页不符（所列数字即现行价）。", source: "Anthropic 定价文档", url: "https://platform.claude.com/docs/en/about-claude/pricing" },
  { date: "2026-10-03", checked: true, text: "智谱 / Z.ai 核对：官方渠道无新调价公告，双节非高峰 5 折（09-25~10-07）与夜间畅用仍在进行；第三方报道确认 2 月结构性调价（涨幅 30% 起）与 9 月天猫 ¥118/538/1078 三档均已在库。", source: "Z.ai / BigModel 官方文档", url: "https://docs.z.ai/devpack/overview.md" },
  { date: "2026-10-02", text: "GitHub Copilot 自 10 月 2 日起在全部入口弃用 Gemini 3.5 Flash、Gemini 3.6 Flash、Kimi K2.7 Code 与 Claude Opus 4.7，官方建议改用 Gemini 3.8 Flash、Kimi K3 与 Claude Opus 5.5。仅指 Copilot 内可选的模型，不是模型原厂 API 退役。", source: "GitHub 官方更新日志", url: "https://github.blog/changelog/2026-10-02-selected-models-in-github-copilot-deprecated" },
  { date: "2026-10-01", text: "OpenAI 将 GPT-5.3-Codex API 标记为弃用，计划 2027-04-01 移除，建议迁移 gpt-6-sol；目前仍可调用，输入 $1.75、缓存 $0.175、输出 $14/百万 tokens 的标准价格不变。", source: "OpenAI API 弃用公告与模型文档", url: "https://developers.openai.com/api/docs/deprecations" },
  { date: "2026-10-01", checked: true, text: "智谱官网购买页在售连续包季 8 折、连续包年 7 折：Lite ¥82.6、Pro ¥376.6、Max ¥754.6/月（年付折算，划线价 ¥118/538/1078）。此前记录的「年付 7 折活动 08-15 截止」已不成立。", source: "bigmodel.cn/glm-coding（官网直抓）", url: "https://bigmodel.cn/glm-coding" },
  { date: "2026-09-30", text: "Google 宣布 Gemini 4 Argon：目前只通过 Fairwind 计划向受信网络防御者分阶段开放并用于 Google 内部，面向开发者、企业与消费者（先付费 API 客户与 Google AI Ultra 订阅者）的开放尚无日期。官方给出的输入 $2 / 输出 $10 是未来的介绍价，现在不能据此认为公开 API 或 Google 订阅已包含该模型。", source: "Google 官方博客", url: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-argon/" },
  { date: "2026-09-30", checked: true, text: "小米 MiMo 官网产品名是 Token Plan（Lite/Standard/Pro/Max ¥39/99/329/659，41/110/380/820 亿 Credits），并公布每 token 的 Credits 系数。上线日未见公告。", source: "mimo.mi.com", url: "https://mimo.mi.com/docs/zh-CN/price/token-plan" },
  { date: "2026-09-30", checked: true, text: "Z.ai 订阅产品名是 GLM Coding Plan（Lite / Pro / Max），不是 Z.ai Coding。额度表加入官方 API 按量对照：DeepSeek、Z.ai 与智谱 GLM-5.3 / Flash、Kimi K3 与 K2.7-Code、MiniMax-M3、百炼 qwen3-coder-plus。按量行按低峰牌价折成每百万成本后参与排序。", source: "Z.ai / BigModel / Kimi / DeepSeek / MiniMax / 阿里云", url: "https://docs.z.ai/devpack/overview.md" },
  { date: "2026-09-30", checked: true, text: "ZenMux（NexaMind Singapore，自称全球首个带保险赔付机制的 LLM 聚合平台）入场：Flows 订阅制 $20/$100/$200 三档（25 Flows=$1，杠杆 1.5–2.4x）+ 按量 1 Credit=$1（+10% 赠送），官方 Claude Code 接入文档齐全。", source: "zenmux.ai", url: "https://zenmux.ai/pricing" },
  { date: "2026-09-30", checked: true, text: "R4 Coder 官网当时可见档位：$5 Starter 已不在，有 $50 Code Max（含 $300 额度、8 并发），$10/$20 档仍在（6 倍面值）；模型池有 Step 5 Preview 与 U2 Flash（-90% 促销）。调整日未见公告。", source: "r4.codes（官网直抓）", url: "https://r4.codes/" },
  { date: "2026-09-30", checked: true, text: "腾讯云 TokenHub 通用 Token Plan 个人版在售：¥39/99/299/599 对应 780/1980/5980/11980 积分/月。百度千帆个人 Token Plan 与七牛云企业 Token Plan 也在售。上线日未见公告。", source: "腾讯云 / 百度智能云 / 七牛云", url: "https://cloud.tencent.com/document/product/1823/130060" },
  { date: "2026-09-29", text: "OpenAI 发布 GPT-6.1 Sol：标准 API 输入 $2 / 输出 $10、缓存输入 $0.10（每百万 tokens）；官方称复杂编码表现接近 Astra，标准输入输出价格约为其 1/5。已向 ChatGPT Work 与 Codex 的 Plus / Pro / Business / Enterprise / Edu 用户开放，并提供 API 模型 gpt-6.1-sol。", source: "OpenAI 官方发布博客", url: "https://openai.com/index/introducing-gpt-6-1-sol" },
  { date: "2026-09-29", text: "OpenAI 额度文档新增 GPT-6.1 Sol 的 Plus 15–160 条/5h；Pro 重构为 $100/$200/$500 三档，官方注明目前无 5 小时上限，Astra Ultrafast（8x 计量）仅 $500 档。", source: "OpenAI 定价文档", url: "https://learn.chatgpt.com/docs/pricing" },
  { date: "2026-09-28", checked: true, text: "第三方中转站行业转向：从订阅套餐转为「按量充值 + 分组倍率」（PackyCode 1元=1刀、DuckCoding Claude 1.5×）；社区评测称逆向渠道存活率低（约 60% 三个月内停运），普遍建议小额充值勿囤余额。", source: "HelpAIO 评测", url: "https://www.helpaio.com/transit" },
  { date: "2026-09-28", checked: true, text: "第三方评测站反馈 88code 长期访问异常，停运及余额迁移情况未获官方确认。R4 Coder 改版为 $5/$10/$20 三档预付包（6 倍面值），弃用 Code Mini/Lite/Pro 命名。", source: "Help AIO / r4.codes", url: "https://www.helpaio.com/transit/info/88code" },
  { date: "2026-09-28", text: "Anthropic 发布 Claude Sonnet 5.5：API 价格与 Sonnet 5 相同（输入 $2 / 输出 $10，发布时缓存读 $0.20），官方称同类工作成本最多低 30%、输出快 30% 以上；可通过 Claude Platform API（claude-sonnet-5-5）、Amazon Web Services、Google Cloud 与 Microsoft Azure 使用。", source: "Anthropic 官方发布公告", url: "https://www.anthropic.com/claude-sonnet-5-5" },
  { date: "2026-09-25", text: "智谱/Z.ai GLM Coding Plan 双节活动（09-25~10-07）全天按非高峰 5 折消耗积分；叠加夜间畅用（09-03~10-07 每日 23:00–09:00）：ZCode/AutoClaw 端调 GLM-5.3-Flash 不限量，其他 Agent 额度翻倍。", source: "BigModel / Z.ai 官方文档", url: "https://docs.bigmodel.cn/cn/coding-plan/overview.md" },
  { date: "2026-09-24", checked: true, text: "OpenCode（开源终端 agent）推出 Go 订阅（$10/月，逐模型月度美元上限）与 Zen 按量网关（零加价 per-token）；Zen 余额低于 $5 自动续充 $20。", source: "OpenCode 官方文档", url: "https://opencode.ai/docs/go/" },
  { date: "2026-09-24", checked: true, text: "Command Code（旧金山，$5M 种子轮）推出终端编程 agent：$1 Go 档（含 $10 credits）到 $200 Max 20×（含 $300 credits）六档，另按 OpenAI/Anthropic 兼容 API 提供 Provider（$15/月）。", source: "commandcode.ai", url: "https://commandcode.ai/pricing" },
  { date: "2026-09-24", checked: true, text: "新玩家 9 月集中入场：AWS Kiro（$0–200 五档 credits 制）、Factory Droid（$20–200 滚动限额，9 月以 $5B 估值融资 $2 亿）、讯飞 Astron Coding Plan（¥199/999 请求制）、阶跃 Step Plan（¥49–699 月池 Credit 制）、Canopy Wave（$30 请求制聚合）；七牛云 Coding Plan 停售转向 Token Plan 按量。", source: "各官方定价页", url: "https://kiro.dev/pricing" },
  { date: "2026-09-23", checked: true, text: "OpenAI ChatGPT Pro 拆分为 $100（5x）/ $200（20x）双档；Codex 官方公布每 5 小时本地消息估算区间（Plus 用 GPT-6 Sol 约 15–150 条/5h）。", source: "OpenAI Codex 定价文档", url: "https://learn.chatgpt.com/docs/pricing" },
  { date: "2026-09-23", checked: true, text: "Anthropic 官方仍不公布 Claude Code 每 5 小时固定 prompt 数（按 token 计量 + 每周双窗口）；Claude Team 新增 $125/席的 Premium 席位；Claude Sonnet 5 API 介绍价 $2/$10 已转为标准价（原定 9 月涨价取消）。", source: "Anthropic 定价文档", url: "https://platform.claude.com/docs/en/about-claude/pricing" },
  { date: "2026-09-23", checked: true, text: "月之暗面开放平台 platform.moonshot.cn 已 301 迁移至 platform.kimi.com；旗舰 K3 定位「长程编程」，按量计费无订阅制，Kimi K2.7-Code 为当前编程专用模型。", source: "Kimi 开放平台", url: "https://platform.kimi.com/docs/pricing/chat.md" },
  { date: "2026-09-23", checked: true, text: "DeepSeek API 现售模型为 deepseek-flash（V4.1-Flash）与 deepseek-v4-pro（V4-Pro-0813），并改为峰谷分时计价；无订阅计划。", source: "DeepSeek API 文档", url: "https://api-docs.deepseek.com/quick_start/pricing" },
  { date: "2026-09-23", checked: true, text: "火山引擎推出 doubao-seed-2.0-code 编程模型（¥3.2/¥16），与 doubao-seed-2.0-pro 同价。", source: "火山引擎文档", url: "https://docs.volcengine.com/docs/ark/model-pricing?lang=zh" },
  { date: "2026-09-23", checked: true, text: "AWS Q Developer 保持 Free（50 次 agentic 请求/月）与 Pro $19/用户/月两层，无单独 Enterprise 层。", source: "AWS 官方定价页", url: "https://aws.amazon.com/q/developer/pricing/" },
  { date: "2026-09-23", checked: true, text: "华为云 CodeArts Snap 独立定价页已下线（404），转为限时免费体验；CodeArts 套餐（¥60/200/600/人/月）为 DevOps 全套服务价。", source: "华为云产品页", url: "https://www.huaweicloud.com/product/codearts.html" },
  { date: "2026-09-23", checked: true, text: "Tabnine 独立订阅疑似停售：tabnine.com 整域 301 重定向至母公司 Tricentis 页面。", source: "tabnine.com（301 重定向）", url: "https://www.tabnine.com/pricing" },
  { date: "2026-09-23", checked: true, text: "「积分制」成为国内主流计量方式：通义灵码升级为 Qoder CN（Pro ¥59 起）、阿里百炼推出 Token Plan（¥39 起）与限量 Coding Plan（¥200）、腾讯 CodeBuddy（¥99 起）与腾讯云 LKEAP Coding Plan（¥40 起）、火山方舟 Coding Plan（¥40 起）、字节 Trae 会员（¥49 起）均为积分/次数计量。", source: "coding-plan.org", url: "https://coding-plan.org" },
  { date: "2026-09-23", checked: true, text: "月之暗面推出 Kimi Code Plan：¥99 / ¥199 / ¥699 三档（连续包月价，年付约 ¥79/159/559 折月），三档均可用旗舰 K3（最高 1M 上下文）。", source: "kimi.com/code", url: "https://www.kimi.com/code" },
  { date: "2026-09-22", text: "Anthropic 发布 Claude Opus 5.5：输入 $4 / 输出 $20、缓存读 $0.20（每百万 tokens），官方称典型负载比 Opus 5 便宜约 40%、输出快 30% 以上，并提高 Pro、Max、Team 与按席 Enterprise 的 5 小时用量上限；可通过 Claude Platform API（claude-opus-5-5）、Amazon Web Services、Google Cloud 与 Microsoft Azure 使用。", source: "Anthropic 官方发布公告", url: "https://www.anthropic.com/claude-opus-5-5" },
  { date: "2026-09-14", text: "GitHub Copilot 6/1 起全面转为用量计费，9/14 宣布 Auto 模型选择分三档（Efficiency/Balance/Power），部分模型降至约 $0.20/百万 tokens。", source: "github.blog", url: "https://github.blog" },
  { date: "2026-09-11", text: "月之暗面 9/11 发布 Kimi K2.8 Preview 并全量上线 Kimi Code/Work，原 kimi-for-coding 模型无感升级（百万上下文）；K3 API 8 月提价超 3.5 倍；7/19 曾因算力紧张暂停 C 端新订阅。", source: "月之暗面官方", url: "https://platform.kimi.com/docs/pricing/chat.md" },
  { date: "2026-09-02", text: "智谱 9/2 入驻天猫开官方旗舰店售 GLM Coding Plan（价格与官网一致）；同期 GLM-5.3-Flash 开源；其 API 牌价以 10-06 官网核对的输入 ¥0.8 / 输出 ¥2.8 每百万 tokens 为准。", source: "新浪财经 / 智谱公告", url: "https://docs.bigmodel.cn/cn/coding-plan/notice/usage-revision" },
  { date: "2026-07-30", text: "智谱 BigModel 的 GLM Coding Plan 于 2026-07-30 起新用户启用新版积分制：Lite ¥118 / Pro ¥538 / Max ¥1078（连续包月 8 折），每 5 小时 2,000–28,000 积分 + 每周上限；老用户可按 V1/V2 旧价（¥49/149/469）续费。", source: "BigModel 文档", url: "https://docs.bigmodel.cn/cn/coding-plan/notice/usage-revision" },
  { date: "2026-07-30", text: "GLM Coding Plan 经历 V1→V2→V3 三代：BigModel 侧 V1（2025-09，¥20 起，无周限，已停售）→ V2（2026-02-12，¥49 起，加周限，老用户可续）→ V3（2026-07-30，¥118 起，积分制）。Z.ai 同步：V1 $3/$15 → V3 $18/$72/$160。", source: "BigModel / Z.ai 官方文档", url: "https://docs.bigmodel.cn/cn/coding-plan/overview" },
  { date: "2026-06-18", text: "Google 6/18 起 Antigravity CLI 取代个人版 Gemini CLI；AI Ultra 确认为 $99.99（5x）/$199.99（20x）双档；Sourcegraph Cody 个人版已于 2025-07 停售，仅随企业平台销售。", source: "Google AI Plans", url: "https://one.google.com/intl/en_us/about/google-ai-plans" },
  { date: "2026-06-01", text: "GitHub Copilot 以「AI Credits」（1 credit = $0.01）全面取代 premium requests，并新增 $100/月的个人 Max 档。", source: "GitHub Docs", url: "https://docs.github.com/en/copilot/get-started/plans" },
  { date: "2026-06", text: "Cursor 改为双池用量体系（Cursor Models 池 + Other Models 池），不再公布固定 credits 数；Teams 新增 $120 Premium 席位。", source: "Cursor Docs", url: "https://cursor.com/docs/models-and-pricing.md" },
  { date: "2026-05-20", text: "阿里云通义灵码体系升级为 Qoder CN：团队版 ¥99、企业标准版 ¥149、企业专属版 ¥199/人/月（均含 3,000 Credits/人/月），9 月首月买一送一。", source: "阿里云帮助文档", url: "https://help.aliyun.com/zh/lingma/billing-description" },
  { date: "2026-05-19", text: "Google 于 I/O 2026（5 月 19 日）重构订阅档位：AI Plus $7.99 / AI Pro $19.99 / AI Ultra 从 $249.99 降至 $99.99 起，且改为按计算量计费。", source: "The Verge", url: "https://www.theverge.com/tech/933233/google-ai-ultra-plan-price-change" },
  { date: "2026-05-15", text: "Roo Code 的 VS Code 扩展于 2026-05-15 停更，团队转向自托管云 agent Roomote。自托管 10 个用户以内免费，Cloud 从 $49/月起。", source: "Roo Code / Roomote", url: "https://github.com/RooCodeInc/Roo-Code" },
  { date: "2026-04-30", text: "Z.ai 旧版 Coding Plan（无每周限额）于 2026-04-30 取消自动续订，新版加入每周 credits 上限；GLM-5.3 API 牌价 BigModel ¥8/¥28、Z.ai $1.4/$4.4。", source: "Z.ai Docs", url: "https://docs.z.ai/devpack/transition.md" },
  { date: "2026-04-17", text: "Qwen Code CLI 免费层（Qwen OAuth，原每日免费请求）已于 2026-04-15 停止（官方文档确认）；iFlow CLI 已于 2026-04-17 停止服务，官方建议迁移至阿里 Qoder。", source: "Qwen Code 文档 / iFlow 公告", url: "https://qwenlm.github.io/qwen-code-docs/en/users/configuration/auth/" },
  { date: "2026-03", text: "Windsurf 被 Cognition 收购并更名为 Devin Desktop，2026 年 3 月起从 prompt credits 改为每日/每周配额制，与 Devin 共用 Free / Pro $20 / Max $200 档位体系。", source: "Devin Docs", url: "https://docs.devin.ai/desktop/accounts/quota.md" },
];

/* 数据来源（按厂商分组） */
/** @type {SourceGroup[]} */
const SOURCES = [
  { group: "编程订阅与模型价格（2026-12-13 复核）", urls: [
    "https://www.kimi.com/code/docs/kimi-code/membership.html",
    "https://www.kimi.com/help/membership/membership-pricing",
    "https://www.kimi.com/resources/kimi-k3-1-pro-pricing",
    "https://www.minimax.cn/m-plan",
    "https://platform.minimax.cn/docs/m-plan/intro.md",
    "https://ark.volcengine.com/region:cn-beijing/docs/coding-plan-personal-plan-overview.md",
    "https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-plan-overview.md",
    "https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-model-discount.md",
    "https://platform.qianwenai.com/docs/token-plan/token-plan-product-updates",
    "https://blog.github.com/changelog/2026-12-15-copilot-code-review-max-adaptive-security-scans-and-holiday-discount/",
    "https://platform.minimax.io/docs/guides/models-intro",
    "https://platform.minimax.io/docs/pricing/overview",
    "https://proton.me/lumo/pricing",
    "https://proton.me/blog/lumo-code-api",
    "https://platform.minimax.cn/docs/pricing/overview.md",
    "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md",
    "https://platform.qianwenai.com/docs/token-plan/personal/token-plan-personal-overview",
    "https://platform.qianwenai.com/docs/token-plan/team/token-plan-team-overview.md",
    "https://platform.qianwenai.com/docs/developer-guides/clients-and-developer-tools/deepseek-harness",
    "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh",
    "https://docs.volcengine.com/docs/ark/agent-plan-personal-deepseek-harness?lang=zh",
    "https://docs.volcengine.com/docs/ark/coding-plan-personal-ai-deepseek-harness?lang=zh",
    "https://platform.stepfun.com/docs/zh/announcements/step-plan-tier-adjustment",
    "https://platform.stepfun.com/docs/zh/step-plan/pricing",
    "https://antigravity.google/pricing/",
    "https://antigravity.google/docs/plans/",
    "https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6",
  ]},
  { group: "Freebuff", urls: [
    "https://freebuff.com/",
    "https://freebuff.com/plans",
    "https://github.com/CodebuffAI/freebuff",
    "https://freebuff.com/privacy-policy",
  ]},
  { group: "Kimchi", urls: [
    "https://kimchi.dev/pricing",
    "https://kimchi.dev/terms-of-service",
    "https://docs.kimchi.dev/docs/model-apis-pricing",
    "https://api.cast.ai/ai-optimizer/v1beta/model-prices",
  ]},
  { group: "HumanLayer", urls: [
    "https://www.humanlayer.dev/",
    "https://docs.humanlayer.com/",
  ]},
  { group: "Step 5 Preview 开放权重", urls: [
    "https://www.stepfun.com/",
    "https://huggingface.co/stepfun-ai/Step-5-Preview",
  ]},
  { group: "Anthropic（Claude）", urls: [
    "https://claude.com/pricing",
    "https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-and-team-plans",
    "https://www.anthropic.com/claude-haiku-5-5",
    "https://www.anthropic.com/claude-sonnet-5-5",
    "https://www.anthropic.com/claude-opus-5-5",
    "https://platform.claude.com/docs/en/release-notes/overview",
    "https://support.claude.com/en/articles/9797557-usage-limit-best-practices",
  ]},
  { group: "OpenAI（Codex）", urls: [
    "https://developers.openai.com/api/docs/deprecations",
    "https://developers.openai.com/api/docs/models/gpt-5.3-codex",
    "https://learn.chatgpt.com/docs/pricing",
    "https://learn.chatgpt.com/docs/agent-configuration/speed",
    "https://openai.com/index/introducing-gpt-6-1-sol",
    "https://developers.openai.com/api/docs/changelog",
  ]},
  { group: "Google（Gemini）", urls: [
    "https://one.google.com/about/ai-premium",
    "https://codeassist.google/",
    "https://github.com/google-gemini/gemini-cli",
    "https://the-decoder.com/google-overhauls-its-ai-subscriptions-at-i-o-2026-with-three-tiers-starting-at-10-a-month/",
    "https://www.theverge.com/tech/933233/google-ai-ultra-plan-price-change",
    "https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-argon/",
    "https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-argon/",
    "https://one.google.com/about/google-ai-plans/",
    "https://aistudio.google.com/docs/google-ai-plan-in-other-apps",
    "https://blog.google/innovation-and-ai/technology/developers-tools/google-ai-ultra-eligible-coding-agents/",
    "https://ai.google.dev/gemini-api/docs/pricing",
    "https://ai.google.dev/gemini-api/docs/models/gemini-4-argon",
    "https://antigravity.google/docs/models",
  ]},
  { group: "xAI（Grok / The X Subscription）", urls: [
    "https://grok.com/news/cursor-is-now-grok-build",
    "https://grok.com/pricing",
    "https://x.ai/news/x-subscription",
    "https://docs.x.ai/x-subscription/pricing",
    "https://docs.x.ai/x-subscription/usage-limits",
    "https://docs.x.ai/x-subscription/overview",
    "https://docs.x.ai/x-subscription/cursor-token-rate",
    "https://x.ai/pricing",
  ]},
  { group: "Mistral", urls: [ "https://mistral.ai/pricing", "https://mistral.ai/news/mistral-large-4/" ]},
  { group: "Z.ai", urls: [
    "https://autoclaw.z.ai/blog/model/GLM-Legal/",
    "https://docs.z.ai/devpack/overview.md",
    "https://docs.z.ai/devpack/transition.md",
  ]},
  { group: "DeepSeek", urls: [ "https://api-docs.deepseek.com/quick_start/pricing" ]},
  { group: "GitHub Copilot", urls: [
    "https://github.blog/changelog/2026-11-30-automation-and-more-in-github-copilot-for-jetbrains",
    "https://github.blog/changelog/2026-10-14-hydrafusion-updates-and-new-max-option",
    "https://docs.github.com/en/early-access/copilot/hydrafusion",
    "https://github.com/features/copilot/plans",
    "https://docs.github.com/en/copilot/get-started/plans",
    "https://docs.github.com/en/copilot/reference/copilot-billing/models-and-pricing",
    "https://github.blog/changelog/2026-10-02-selected-models-in-github-copilot-deprecated",
    "https://github.blog/changelog/2026-10-07-claude-haiku-5-5-in-github-copilot",
    "https://github.blog/changelog/2026-10-08-copilot-code-review-new-organization-billing-options-and-controls",
    "https://github.blog/changelog/2026-10-10-new-controls-and-chat-improvements-in-copilot-for-jetbrains",
    "https://github.blog/changelog/2026-10-13-gemini-4-argon-in-github-copilot",
    "https://github.blog/changelog/2026-10-13-enterprise-managed-settings-enforcement-updates",
    "https://github.blog/changelog/2026-10-12-client-telemetry-user-attribution-and-configurable-capture",
  ]},
  { group: "Cursor", urls: [
    "https://grok.com/news/cursor-is-now-grok-build",
    "https://cursor.com/pricing",
    "https://cursor.com/docs/models-and-pricing.md",
    "https://cursor.com/docs/account/teams/pricing.md",
    "https://cursor.com/changelog/origin-app-marketplace",
  ]},
  { group: "Windsurf / Devin（Cognition）", urls: [
    "https://devin.ai/pricing",
    "https://docs.devin.ai/admin/billing/self-serve.md",
    "https://docs.devin.ai/desktop/accounts/quota.md",
    "https://docs.devin.ai/admin/billing/enterprise.md",
  ]},
  { group: "Zed / Augment / Cline", urls: [
    "https://zed.dev/pricing",
    "https://docs.augmentcode.com/models/token-based-pricing.md",
    "https://docs.cline.bot/getting-started/cline-provider.md",
    "https://docs.cline.bot/getting-started/clinepass.md",
  ]},
  { group: "Roo Code / Kilo Code / Amp", urls: [
    "https://ampcode.com/news/use-your-claude-plan",
    "https://ampcode.com/docs/the-dial",
    "https://ampcode.com/docs/model-selector",
    "https://roomote.dev/",
    "https://github.com/RooCodeInc/Roo-Code",
    "https://kilo.ai/pricing",
    "https://ampcode.com/pricing",
  ]},
  { group: "JetBrains AI", urls: [
    "https://www.jetbrains.com/ai-ides/buy/",
    "https://blog.jetbrains.com/ai/2026/10/mellum2-1-gets-to-work-a-fast-open-model-for-coding-agents/",
  ]},
  { group: "OpenRouter / Lovable / Bolt / Replit", urls: [
    "https://openrouter.ai/pricing",
    "https://docs.lovable.dev/introduction/subscription-plans.md",
    "https://bolt.new/pricing",
    "https://replit.com/pricing",
  ]},
  { group: "AWS Q Developer", urls: [ "https://aws.amazon.com/q/developer/pricing/" ]},
  { group: "国际厂商 API 定价（Claude / OpenAI / Gemini）", urls: [
    "https://platform.claude.com/docs/en/about-claude/pricing",
    "https://developers.openai.com/api/docs/pricing",
    "https://ai.google.dev/gemini-api/docs/pricing",
  ]},
  { group: "国内厂商 API 定价（智谱 BigModel / Kimi / MiniMax / Qwen / 豆包 / 阶跃 / 硅基流动）", urls: [
    "https://docs.bigmodel.cn/cn/guide/start/pricing.md",
    "https://docs.z.ai/guides/overview/pricing.md",
    "https://platform.kimi.com/docs/pricing/chat.md",
    "https://platform.minimax.cn/docs/guides/pricing-paygo.md",
    "https://docs.bailian.console.aliyun.com/zh/model-studio/qwen3-coder-next.md",
    "https://help.aliyun.com/zh/model-studio/qwen3-8-flash",
    "https://cloud.tencent.com/document/product/1823/130055",
    "https://openrouter.ai/api/v1/models",
    "https://docs.volcengine.com/docs/ark/model-pricing?lang=zh",
    "https://platform.stepfun.com/docs/zh/guides/pricing/details.md",
    "https://siliconflow.cn/models",
  ]},
  { group: "国内云厂商（阿里云灵码 / 腾讯云 CodeBuddy / 华为云 CodeArts）", urls: [
    "https://www.aliyun.com/product/lingma",
    "https://www.tencentcloud.com/products/acc",
    "https://www.huaweicloud.com/product/codearts.html",
  ]},
  { group: "汇率参考（2026-12-31）", urls: [
    "https://api.frankfurter.dev/v1/2026-12-31?base=USD&symbols=CNY,INR",
  ]},
  { group: "智谱 BigModel GLM Coding Plan", urls: [
    "https://docs.bigmodel.cn/cn/coding-plan/overview.md",
    "https://docs.bigmodel.cn/cn/coding-plan/team.md",
    "https://docs.bigmodel.cn/cn/coding-plan/notice/usage-revision.md",
  ]},
  { group: "Kimi Code Plan / MiniMax M Plan 与 Token Plan / 小米 MiMo Token Plan", urls: [
    "https://www.kimi.com/code",
    "https://platform.minimax.cn/docs/guides/pricing-token-plan.md",
    "https://mimo.mi.com/docs/zh-CN/price/token-plan",
    "https://mimo.mi.com/docs/zh-CN/price/pay-as-you-go",
  ]},
  { group: "腾讯云 TokenHub / 百度千帆 / 七牛云 Token Plan", urls: [
    "https://cloud.tencent.com/document/product/1823/130060",
    "https://intl.cloud.tencent.com/zh/document/product/1300/81316",
    "https://cloud.baidu.com/product/qianfan_home/token_plan_personal.html",
    "https://www.qiniu.com/ai/plan",
  ]},
  { group: "阿里云 Qoder CN（原通义灵码）与百炼套餐", urls: [
    "https://help.aliyun.com/zh/lingma/product-overview/billing-description",
    "https://help.aliyun.com/zh/model-studio/token-plan-overview",
    "https://help.aliyun.com/zh/model-studio/coding-plan",
  ]},
  { group: "腾讯 CodeBuddy / 字节 Trae / 百度 Comate / DuMate / 心流", urls: [
    "https://copilot.tencent.com",
    "https://www.codebuddy.cn/pricing/",
    "https://www.trae.cn/pricing",
    "https://www.trae.ai/pricing",
    "https://comate.baidu.com",
    "https://cloud.baidu.com/doc/COMATE/s/rlnvnio4a",
    "https://www.dumate.cn/",
    "https://cloud.baidu.com/doc/Dumate/s/nmnevrk0l",
    "https://cli.iflow.cn",
  ]},
  { group: "Qwen Code 官方文档（免费层停止公告）", urls: [
    "https://qwenlm.github.io/qwen-code-docs/en/users/configuration/auth/",
  ]},
  { group: "第三方价格对比与实测报道（coding-plan.org / IT之家 / CSDN）", urls: [
    "https://coding-plan.org",
    "https://blog.csdn.net/han1202012/article/details/165749499",
    "https://blog.csdn.net/jarvisuni/article/details/158928785",
  ]},
  { group: "OpenCode / R4 Coder / Command Code", urls: [
    "https://opencode.ai/v2/docs/console/go/",
    "https://opencode.ai/v2/docs/console/models/",
    "https://opencode.ai/changelog",
    "https://opencode.ai/docs/zen",
    "https://opencode.ai/docs/go/",
    "https://opencode.ai/docs/enterprise",
    "https://github.com/ZoRDoK/pi-r4-coder",
    "https://commandcode.ai/pricing",
  ]},
  { group: "GLM Coding Plan 版本史（BigModel / Z.ai）", urls: [
    "https://docs.bigmodel.cn/cn/coding-plan/overview",
    "https://docs.bigmodel.cn/cn/coding-plan/notice/usage-revision",
    "https://docs.bigmodel.cn/cn/coding-plan/transition",
    "https://docs.z.ai/devpack/overview",
    "https://docs.z.ai/devpack/notice/usage-revision",
    "https://docs.z.ai/devpack/transition",
  ]},
  { group: "AWS Kiro / Factory Droid / 讯飞 Astron / 阶跃 Step Plan / Canopy Wave", urls: [
    "https://kiro.dev/pricing",
    "https://factory.com/pricing",
    "https://www.xfyun.cn/doc/spark/CodingPlan.html",
    "https://platform.stepfun.com/docs/zh/step-plan/overview",
    "https://canopywave.com/codingplan",
  ]},
  { group: "第三方中转站（R4 / PackyCode / AICodeMirror / 88code / AIGoCode / DevPass / Chutes 及行业评测）", urls: [
    "https://r4.codes/",
    "https://www.aicodemirror.com/api/pricing",
    "https://docs.88code.org/88code/pricing.html",
    "https://www.helpaio.com/transit",
    "https://gist.github.com/jhw26717/55af3992134055cedcbb3049b22d3d0a",
    "https://github.com/xujfcn/awesome-claude-api-cn",
    "https://github.com/lildebil0/awesome-ai-coding-subscriptions",
  ]},
  { group: "ZenMux（聚合平台）", urls: [
    "https://zenmux.ai/pricing",
    "https://zenmux.ai/docs/guide/subscription.html",
    "https://zenmux.ai/docs/guide/pay-as-you-go.html",
    "https://zenmux.ai/docs/best-practices/claude-code.html",
  ]},
  { group: "Meta（Muse Code）", urls: [
    "https://dev.meta.ai/products/muse-code",
    "https://dev.meta.ai/docs/muse-code/subscriptions",
    "https://dev.meta.ai/docs/pricing-rate-limits",
    "https://dev.meta.ai/docs/models",
    "https://dev.meta.ai/legal/geographic-use-policy",
    "https://about.fb.com/news/2026/10/introducing-muse-wonder-models/",
  ]},
];

/* 未能完全核实 / 存在不确定性的项（页脚展示） */
/** @type {string[]} */
const UNCERTAIN = [
  "Freebuff 定价页列出免费档每日 30 小时和三档付费月费，首页与 README 仍写无限使用、没有月度上限。有限访问或 VPN 的每日小时数要登录后确认。页面写价格可能变化，促销价是临时的。未确认中国大陆属于完整访问。",
  "Kimchi Teams 的 $45 月 credits 是否按席位累计未说明，不能乘席位折算；企业档模型费按合同。HumanLayer 软件 sessions 不等于模型推理额度，三档均需自备账户/API。新收录三家的年付价及中国大陆购买资格未核实。",
  "Amp Megawatt 正文的 agent 用量与定价卡片的自备模型文案存在差异，未推算固定 tokens；连接外部 ChatGPT/Claude 不会新增原订阅额度，Claude 仅覆盖 Claude Code 模式。OpenCode 的可用模型取决于工作区地区与隐私设置，具体训练及保留条款见各模型的官方说明。",
  "价格逐条核查状态、核查日期与官网链接见来源栏；待核实历史价不参与推荐和排行，未列年付价不等于厂商不存在年付方案。",
  "图中黄色估算柱与额度表的≈估行采用已说明的假设，不能作为厂商承诺的 token 数；官方周 tokens 与请求数、积分和月池分开标注。",
  "汇率日期与官网原价核查日期分别记录；USD 按页面标注的参考汇率折算，INR 按同日 USD/CNY 与 USD/INR 交叉汇率换算，仅作人民币对比。",
  "讯飞套餐列的是DeepSeek-V4-Flash，现售DeepSeek Flash API为不同版本；额度表用当前Flash牌价做代理估算并标低置信，真实请求上限按抵扣系数2修正，夜间0.8另标。",
  "腾讯云Coding Plan的模型清单与Token Plan独立牌价不可混为同一额度承诺；供应库存的官方页面口径有冲突，不保证每日补货。",
  "Claude Code 的用量取决于模型、对话长度及文件大小。Pro 每 5 小时约 10–45 条属于社区估算；以账户用量面板显示的剩余额度为准。",
  "旧 Cursor 各档（2026-10-12 起仅老用户续费）「包含用量」官方不再公布具体 credits/token 数值；日常 Agent 用户月耗 $60–100 是消费情景，不是 $20 Pro 订阅包含额度，因此不折成套餐 tokens 或参与成本排行。Windsurf/Devin 新配额制的具体 token 预算官方未公布。",
  "The X Subscription 只公布相对额度（Plus 为基准，Premium 4×、Super 15×、Ultra 50×），没有公布每周 tokens 或 credits 数值，因此不折成套餐 tokens、不参与成本排行；团队年付价、各国结账币种与税费、中国大陆可购买资格尚未核实。Cursor 印度专属 Start（₹649）是否仍向新用户开放，在印度以外无法核实，暂按原记录保留。",
  "JetBrains AI Pro/Ultimate 的具体用量额度为 JS 渲染未能核实。Kilo 个人平台免费，推理按供应商原价或 BYOK，见 kilo.ai/pricing。",
  "Tabnine 独立订阅疑似停售（官网 301 重定向至 Tricentis），无 2026-09 在售价格。",
  "Gemini 3 Pro 文本版未在 API 价格页单列（当前最新为 Gemini 3.1 Pro Preview $2/$12；页面仅单列 3 Pro Image 图像模型 $120/1M）。",
  "Gemini 4 Argon 在 Gemini 应用与搜索中按「部分国家」逐步开放；订阅内用量只写「Expanded / Higher」，没有可折算的 tokens 或请求数，额度表不做折算。2026-12-01 起 Argon 与 Carbon 的 Standard API 为输入 $4 / 输出 $20 / 缓存 $0.20；定价页仍并列写出 11 月 30 日前介绍价。",
  "华为云 CodeArts 套餐价（基础 ¥60 / 专业 ¥200 / 企业 ¥600/人/月）为 DevOps 全套研发平台价，非编程助手单独售价。",
  "Kimi Code Plan 各档（¥99/199/699）为连续包月价，单月原价是否更高未确认；各档具体编程积分数值未公开（官方仅说明'5 小时滚动窗口 + 月总额度'机制）。",
  "MiniMax Token Plan 各档每月 token 总量（约 6 亿/18 亿/71 亿）为第三方估算；年付价未经官方确认。",
  "qwen3.8-flash-next 没有单独的托管计费 ID，线上服务是 qwen3.8-flash（华北2 ¥0.8/¥2.7，缓存 ¥0.1）。百炼 Coding Plan 官方列表仍不含该模型，表中该行是同一请求额度的牌价对照。",
  "Command Code、Canopy Wave、DevPass、百炼 qwen3.7-plus 的分项牌价来自 OpenRouter 模型列表（输入/输出/缓存），不是这些套餐自己的价目；套餐若有折扣或模型系数，实际 tokens 会偏离。Spark X2 在 OpenRouter 与硅基流动都没有逐 token 价，额度表未单列。",
  "小米 Token Plan 的每周 tokens 由官方每 token Credits 系数按 95% 缓存、80/20 折算，不是官方公布的周配额；夜间 0.8 倍未计入。团队版与个人版每席额度相同，额度表只列个人四档。",
  "腾讯云通用 Token Plan 的 tokens 由 2026-09-30 积分抵扣系数按同一假设折算，额度表只列 mimo-v2.6-flash 与 hy4-preview。Hy Token Plan 活动页可见 Pro ¥238、Max ¥468，Lite/Standard 未稳定抓全，未入库。",
  "百度千帆 Token Plan 标价取续费价 ¥9.9/40/200/600（首购 ¥4.9/19.9/99.9/299.9）。百度、七牛云企业 Token Plan、阿里云百炼 Token Plan 的积分到 token 没有逐模型公开系数（七牛给出 0.004 元/K 的基准，额外倍率在订阅页），只进套餐表。",
  "DeepSeek、Kimi 开放平台、MiniMax 开放平台官方确认按量计费、无 API 订阅制；讯飞 iFlyCode 等其余国内编程工具未在本页核实范围内。",
  "Factory Droid Pro 的 token 配额（~10M/月）来自第三方评测，官方只给相对倍数（Plus ≈5×、Max ≈10× Pro）。",
  "阶跃 Step Plan 的 Credit→tokens 换算依赖模型系数（官方未公布统一公式），表中额度价值按 1M Credit=¥1 官方锚点计，实际可用 tokens 因模型而异。",
  "讯飞 iFlyCode 插件定价（第三方标 ¥69/129/月）来源老旧且官网不可达；现行编程订阅由讯飞星辰 Astron Coding Plan 承载。",
  "Canopy Wave 为第三方聚合商，用户反馈稀少；其 $15.99『无限 token』档仅见用户评价，官方定价页未列。",
  "GitHub Copilot Max 档 FAQ 中 credits 表述与表格不一致处，以 docs 页 20,000 credits 为准；Copilot 自 6/1 起全面转为用量计费。",
  "AICodeMirror 的 creditLimit 单位口径（305K/699K/1.678M credits）官方未公布，无法换算美元面值或 token 数。",
  "88code：2026-09-30 本机访问 www.88code.ai 返回 403，docs.88code.org 连接失败。可达文档快照写明 FREE 已停发；包月为 PLUS ¥198 / PRO ¥398 / MAX ¥698，另有一次性 PayGo ¥66（200 刀）与 ¥666（1988 刀）。现网是否仍可下单未证实。",
  "ZenMux 订阅的滚动 7 天周上限具体 Flows 数值、新用户注册赠金、充值服务费率均未在页面公布（JS 渲染未抓全）；Flows 汇率随时间浮动（25 Flows=$1 为 2026-09-19 快照）。",
  "Codex 定价页未列 $100 与 $200 Pro 的固定用量倍率。Pro 当前无 5 小时上限，仍可能有每周限额。额度表里的旧倍率仅用于低置信度的历史估算。GPT-6.1 Sol 的 1.1M 上下文来自第三方规格页，官方文档仅给长上下文档价（>272K 输入档）。",
  "Claude 订阅页模型列表只写「Sonnet」「Haiku」不分版本；Sonnet 5.5（2026-09-28 上线）按 API 定价页与 Cursor/Copilot 模型列表推定为当前订阅档所含版本。Haiku 5.5（2026-10-07 上线）是否已替换订阅内的 Haiku 4.5 未见官方说明，套餐表仍写 Haiku 4.5。",
  "Meta Muse Code 订阅文档已直接确认默认 Contributor，关闭后未来内容不用于训练、但用量较少，差额未公开。Wonder 系列在韩国不可用；Windows 不支持语音输入。订阅外 API Key 仍按量计费，不能把关闭订阅训练模式等同于全部 API 调用免费。"
];

/* 逐条官方核价记录；由 audit/pricing-verification-2026-10-04.json 维护。 */
/** @type {PriceChecks} */
const PRICE_CHECKS = {
  "checkedAt": "2026-12-28",
  "sources": {
    "claude-plans": {
      "url": "https://claude.com/pricing",
      "evidence": "免费0；Pro月20、年200；Team标准25/20及Premium125/100（美元，每席位月付/年均）；Enterprise年付20/席/月加API用量。"
    },
    "claude-max": {
      "url": "https://support.claude.com/en/articles/11049741-what-is-the-max-plan",
      "evidence": "网页Max 5x每月100美元、20x每月200美元，只有月付。"
    },
    "openai-plans": {
      "url": "https://learn.chatgpt.com/docs/pricing",
      "evidence": "Free0、Go8、Plus20；Pro100/200/500美元月付；Business月25/年均20每用户；Enterprise询价。"
    },
    "google-plans": {
      "url": "https://one.google.com/about/google-ai-plans/",
      "evidence": "真实浏览器切到United States：Plus月4.99美元；Pro月19.99/年199.99；Ultra5x月99.99、20x月199.99且仅月付。"
    },
    "google-plus-us": {
      "url": "https://blog.google/products-and-platforms/products/google-one/google-ai-plus-availability/",
      "evidence": "2026-01-27官方美国发布价7.99美元/月；不能用非美国页面默认4.99美元替换美国价。"
    },
    "google-codeassist": {
      "url": "https://codeassist.google/",
      "evidence": "个人免费；Standard月22.80/年均19美元每用户，Enterprise月54/年均45美元每用户。"
    },
    "xai-plans": {
      "url": "https://x.ai/pricing",
      "evidence": "免费0、SuperGrok30、Plus100美元每月；Lite/Heavy在对照表出现但未给金额，grok.com结账页抓取失败。年费未公开。"
    },
    "mistral-plans": {
      "url": "https://mistral.ai/pricing/",
      "evidence": "Vibe Free免费；Pro14.99美元/月；Team24.99美元/用户/月；学生5.99。未见年费。"
    },
    "zai-checkout": {
      "url": "https://z.ai/subscribe",
      "evidence": "直接操作当前公开结账页：月付Lite18/Pro80/Max168；季度折月14.4/64/134.4；年折月12.6/56/117.6美元。"
    },
    "zai-transition": {
      "url": "https://docs.z.ai/devpack/transition",
      "evidence": "V1无周限额的历史档2026-04-30取消自动续订；旧公告的现价与当前结账页不一致，不能作当前价。"
    },
    "zai-legacy": {
      "url": "https://docs.z.ai/devpack/notice/usage-revision",
      "evidence": "2026-07-30起旧版不对新用户销售，V2存量用户可续订/升级，官方未公开本次核查所需的存量续费价。"
    },
    "claude-api": {
      "url": "https://platform.claude.com/docs/en/about-claude/pricing",
      "evidence": "百万tokens美元：Sonnet5.5及5输入2输出10；Opus5.5输入4输出20。缓存读分别0.20。"
    },
    "openai-api": {
      "url": "https://developers.openai.com/api/docs/pricing",
      "evidence": "Standard短上下文每百万tokens：6Astra10/50，6.1Sol2/10，6Luna0.1/0.5，5.6Sol4/20，5.3Codex1.75/14。"
    },
    "openai-sol": {
      "url": "https://developers.openai.com/api/docs/models/gpt-6-sol",
      "evidence": "每百万tokens美元输入2、缓存0.20、输出10。"
    },
    "openai-terra": {
      "url": "https://developers.openai.com/api/docs/models/gpt-5.6-terra",
      "evidence": "每百万tokens美元输入2、缓存0.20、输出12。"
    },
    "openai-luna": {
      "url": "https://developers.openai.com/api/docs/models/gpt-5.6-luna",
      "evidence": "每百万tokens美元输入0.20、缓存0.02、输出1.20。"
    },
    "google-api": {
      "url": "https://ai.google.dev/gemini-api/docs/pricing",
      "evidence": "3.1Pro Preview标准≤200K每百万tokens输入2/输出12美元；缓存0.20加存储4.50/百万/小时。"
    },
    "zai-api": {
      "url": "https://docs.z.ai/guides/overview/pricing",
      "evidence": "每百万tokens美元GLM5.3输入1.4/缓存0.26/输出4.4；Flash0.15/0.03/0.50。"
    },
    "deepseek-api": {
      "url": "https://api-docs.deepseek.com/quick_start/pricing/?helper=penn&method=individual",
      "evidence": "最新英文价表低峰Flash输入0.15/缓存0.003/输出0.6，V4Pro0.66/0.022/1.98美元；高峰2倍且中国法定节假日均低峰。请求名deepseek-flash。"
    },
    "relays-opencode-zen": {
      "url": "https://opencode.ai/docs/zen",
      "evidence": "官方文档为美元按 token 付费，无固定月订阅；充值手续费 4.4% 加每笔 $0.30，模型价无额外加价。"
    },
    "relays-opencode-go": {
      "url": "https://opencode.ai/docs/go/",
      "evidence": "官方月订阅表列 Go $10、Go Plus $40；每工作区仅一位成员可以订阅；未列年付价。"
    },
    "relays-opencode-go-catalog": {
      "url": "https://opencode.ai/go",
      "evidence": "官网再次列 Go $10/月、Go Plus $40/月；用量为各模型的估计 5 小时限额，Plus 与 Go 的倍率按模型不同。"
    },
    "relays-opencode-enterprise": {
      "url": "https://opencode.ai/docs/enterprise",
      "evidence": "企业版按席位联系销售定制报价；连接自有 LLM 网关的使用不另外按 token 计费。"
    },
    "relays-r4": {
      "url": "https://r4.codes/",
      "evidence": "直接打开现行官网：Code Lite 一次性 $10/$60 额度、Code Pro $20/$120、Code Max $50/$300，30 天有效；三档均显示 Sold out 和候补名单。官网未列旧 $5 Starter。"
    },
    "relays-zenmux-subscription": {
      "url": "https://zenmux.ai/docs/guide/subscription.html",
      "evidence": "官方 Individual Builder Plan 表：Free $0、Starter $20/月、Max $100/月、Ultra $200/月；Free 仅 Studio 聊天，无 API；未列年付价。"
    },
    "relays-zenmux-payg": {
      "url": "https://zenmux.ai/docs/guide/pay-as-you-go.html",
      "evidence": "官方 PAYG 文档：全部 Credit 以美元计，1 Credit 对应 $1 API 用量，充值 $5 至 $25,000；与订阅分开。"
    },
    "relays-packy-codex": {
      "url": "https://codex.packycode.com/pricing",
      "evidence": "Chrome 实际渲染官网定价页明确说明已停止销售，引导至 PackyAPI 按量使用；旧美元月档仍展示且购买按钮禁用。原 ¥60 社区券价无法对应现行官方档位。"
    },
    "relays-packy-api-unreachable": {
      "url": "https://packyapi.com/",
      "evidence": "该官网来自 Packy Codex 的官方跳转链接。本次浏览器实际访问返回 ERR_CONNECTION_CLOSED，未获取现行充值价格。"
    },
    "relays-aicodemirror-unreachable": {
      "url": "https://www.aicodemirror.com/api/pricing",
      "evidence": "官网定价端点和主站本次均无法获取；Chrome 实际访问定价端点返回 ERR_CONNECTION_CLOSED，无法确认月费或年费。"
    },
    "relays-88code-unreachable": {
      "url": "https://www.88code.ai/",
      "evidence": "官网本次请求 HTTP 403，未能打开下单或定价页。"
    },
    "relays-88code-docs-unreachable": {
      "url": "https://docs.88code.org/88code/pricing.html",
      "evidence": "官方定价文档本次直接访问连接失败或超时；搜索索引虽有旧价格内容，本次不将摘要作为确认依据。"
    },
    "relays-duck-unavailable": {
      "url": "https://www.duckcoding.ai/pricing",
      "evidence": "Chrome 实际打开官网显示 Service unavailable，并说明只在特定地区提供服务；本环境无法取得定价。"
    },
    "relays-aigocode-en": {
      "url": "https://www.aigocode.com/en",
      "evidence": "官网现行定价：Pro ¥399、Max ¥899、Ultra ¥1799，全部为 4 周订阅；额度每 7 天发放 110/260/530，总计 440/1040/2120。"
    },
    "relays-aigocode-cn": {
      "url": "https://www.aigocode.net/",
      "evidence": "直接打开中文官网，同样列 Pro/Max/Ultra 三个 4 周档，正常价格 ¥399/¥899/¥1799；没有年付定价。"
    },
    "relays-devpass": {
      "url": "https://devpass.llmgateway.io/",
      "evidence": "官方月订阅为 Lite $29、Pro $79、Max $179，目前分别 $87/$237/$537 用量；公告 2026-10-15 起新订阅及之后首次续费从 3 倍改为 2 倍，费用不变。"
    },
    "relays-devpass-terms": {
      "url": "https://devpass.llmgateway.io/legal/terms",
      "evidence": "官方条款为个人交互式 Coding 的自动月续订。2026-10-15 生效的新额度为 $58/$158/$358，并调整滚动日限制和 premium 周限制；尚未生效。"
    },
    "relays-chutes-pricing": {
      "url": "https://chutes.ai/pricing",
      "evidence": "现行官方 Optional monthly plans 只列 Plus $10/月、Pro $20/月；含每日额度，额度外 PAYG 分别优惠 6%/10%；未列 $3 Base 或年付价。"
    },
    "relays-chutes-starter": {
      "url": "https://chutes.ai/docs/guides/starter-guide",
      "evidence": "官方入门文档明确只有两种可选月订阅 Plus $10 和 Pro $20；也可以无订阅直接按 token 充值消费。"
    },
    "relays-chutes-policy": {
      "url": "https://chutes.ai/news/community-announcement-february",
      "evidence": "2026-02-27 官方公告将所有订阅月度价值上限改为相当于订阅价 5 倍的 PAYG 用量，并可设置更短滚动窗口。被明确退役的是免费 Early Access，不能据此断言 Base 永久退役。"
    },
    "relays-command": {
      "url": "https://commandcode.ai/pricing",
      "evidence": "现行官网月费 Go/GOAT/Pro/Max10x/Max20x/Provider 为 $1/$10/$20/$100/$200/$15，均另收 processing fee。Go 当前含 $10 credits、约 9K 请求、优惠后最高约 $15 用量；未列年付价。"
    },
    "relays-kiro": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "官方 Free $0/月；Pro $20、Pro+ $40、Pro Max $100、Power $200 均按每用户每月计价，social login / AWS Builder ID 用户可自行购买；团队开发者须分别订阅。税另计，首次升级 $20 账单抵扣为一次性优惠，不抵减正常续费价。"
    },
    "relays-factory": {
      "url": "https://factory.com/pricing",
      "evidence": "官方个人订阅 Pro $20/月、Plus $100/月、Max $200/月；Plus/Max 约为 Pro 的 5 倍/10 倍用量，未列个人年付价。另有 Teams $60/月基础费加 $40/席位及企业定制，库存没有这些记录。"
    },
    "relays-canopy": {
      "url": "https://canopywave.com/codingplan",
      "evidence": "官网 Coding Plan Pro Bundle 为 $30，按月收费。当前页按模型给出相对用量和不同 token 消耗的估计，没有找到原 500 次/天、10000 次/月的固定限额。"
    },
    "relays-kiro-subscription": {
      "url": "https://kiro.dev/docs/billing/subscription-portal/",
      "evidence": "官方文档描述用户在 Account & Billing 自行管理和升降级订阅；团队成员管理功能明确注明仅适用于 team plans。定价页另明确 social login 或 AWS Builder ID 用户可以自行购买四个付费档。"
    },
    "tools-github-plans": {
      "url": "https://docs.github.com/en/copilot/get-started/plans",
      "evidence": "官网计划表列 Free、Pro $10、Pro+ $39、Max $100；Business $19、Enterprise $39 每授予席位/月。"
    },
    "tools-github-licenses": {
      "url": "https://docs.github.com/en/billing/concepts/product-billing/github-copilot-licenses",
      "evidence": "个人现售付费档按自然月计费；组织按已授予席位计费。"
    },
    "tools-github-annual-legacy": {
      "url": "https://docs.github.com/en/copilot/reference/copilot-billing/request-based-billing-legacy/what-changed-with-billing",
      "evidence": "已有 Pro/Pro+ 年付仅继续至原期限结束；期满转 Free，可另订月付。"
    },
    "tools-cursor-docs": {
      "url": "https://cursor.com/docs/models-and-pricing",
      "evidence": "Start 仅印度 ₹649/月含税；个人 $20/$60/$200；Teams Standard $40、Premium $120 每用户/月。"
    },
    "tools-cursor-pricing": {
      "url": "https://cursor.com/pricing",
      "evidence": "真实 Chrome 切按年和各档：Pro $16、Pro+ $48、Ultra $160；Teams Standard $32、Premium $96 每用户/月。Hobby 免费、Enterprise 定制。"
    },
    "tools-devin-pricing": {
      "url": "https://devin.ai/pricing",
      "evidence": "现售个人 Free $0、Pro $20/月、Max $200/月，含 Desktop 和 Cloud；Enterprise 联系销售。Teams 页面文字为团队 $80/月加 full seat $40/月。"
    },
    "tools-devin-billing": {
      "url": "https://docs.devin.ai/admin/billing/self-serve",
      "evidence": "full seat $40/月；flex 无固定费且无 Desktop 权限。文档称 Teams 最低总额 $80，详细表为 0/1/2 个 full seat 均总额 $80，3 个为 $120；与主页相加措辞冲突。"
    },
    "tools-devin-grandfather": {
      "url": "https://docs.devin.ai/desktop/accounts/quota",
      "evidence": "旧 Pro $15/月与旧 Teams $30/席位/月永久保价；这是旧用户条件，不能替代现售标价。"
    },
    "tools-devin-enterprise": {
      "url": "https://docs.devin.ai/admin/billing/enterprise",
      "evidence": "Enterprise 的 ACU 按订单合同中的费率计费，具体价格联系销售。"
    },
    "tools-zed-pricing": {
      "url": "https://zed.dev/pricing",
      "evidence": "Personal 永久 $0；Pro $10/月含 $5 token，托管超额为 API 牌价加 10%；Business $30/席位/月，无最低席位，25+ 可签合同。未公布年付价。"
    },
    "tools-augment-pricing": {
      "url": "https://www.augmentcode.com/pricing",
      "evidence": "Business $100/月，最多 50 席位不额外按席位收费，含 $100 用量；Enterprise 定制、可协商年度量折扣。"
    },
    "tools-augment-token-billing": {
      "url": "https://docs.augmentcode.com/models/token-based-pricing",
      "evidence": "Business 费用池覆盖推理、40% LLM 服务费及计算；≤50 席位无另加席位费，超额充值按量。"
    },
    "tools-cline-provider": {
      "url": "https://docs.cline.bot/getting-started/cline-provider",
      "evidence": "Cline provider 为充值后按使用量扣费，与 ClinePass 分开；存在免费模型选项。"
    },
    "tools-cline-source": {
      "url": "https://github.com/cline/cline",
      "evidence": "官方仓库本体采用 Apache 2.0 许可并公开源码，模型供应商费用另计。"
    },
    "tools-clinepass": {
      "url": "https://docs.cline.bot/getting-started/clinepass",
      "evidence": "可选 ClinePass 为 $9.99/月的独立供应商订阅，可与其他供应商及按量模式并用；未公布年付价。"
    },
    "tools-roo-archive": {
      "url": "https://github.com/RooCodeInc/Roo-Code",
      "evidence": "官方仓库于 2026-05-15 归档，README 明确扩展已关闭，建议 ZooCode 或 Cline；没有给出转向 Roomote 的声明。"
    },
    "tools-roomote-pricing": {
      "url": "https://roomote.dev/",
      "evidence": "Cloud ≤10 用户 $49/月、11–50 为 $249/月、51–100 为 $499/月，7 天免费试用；自托管 ≤10 免费无许可证，推理 key 自备。"
    },
    "tools-kilo-pricing": {
      "url": "https://kilo.ai/pricing",
      "evidence": "个人平台 $0、Teams $15/用户/月，推理采用供应商牌价；credits 购买另收 5% 处理费，云计算另计。"
    },
    "tools-amp-pricing": {
      "url": "https://ampcode.com/pricing",
      "evidence": "Hobby 免费，orb 按量或自建 runner，支持自有 key/订阅且 Amp 无 token 费。Megawatt $20/月含 45,000 orb 分钟；真实 Chrome 切 Gigawatt 为 $200/月、480,000 分钟。"
    },
    "tools-jetbrains-plans": {
      "url": "https://www.jetbrains.com/help/ai-assistant/licensing-and-subscriptions.html",
      "evidence": "官方当前文档确认个人 AI Pro $10、Ultimate $30，组织 $20/$60；未在此页给年付总价。组织正逐步迁移共享 AI credits 池。"
    },
    "tools-jetbrains-buy-blocked": {
      "url": "https://www.jetbrains.com/ai-ides/buy/",
      "evidence": "web 工具打开只返回空壳；本地真实 Chrome 自动跳中国 AI 工具介绍/询价表单。无法直接读取当前国际年付价，未采用搜索摘要作为确认。"
    },
    "tools-openrouter-pricing": {
      "url": "https://openrouter.ai/pricing",
      "evidence": "Free 平台无收费，有免费模型；Standard 为 PAYG 5.5% 平台费，Business 8%，不存在此行所对应的固定月订阅费。"
    },
    "tools-lovable-plans": {
      "url": "https://docs.lovable.dev/introduction/subscription-plans",
      "evidence": "100 credits Pro $25/月或 $250/年（显示 $21/月），Business $50/月或 $500/年（显示 $42/月）；Free 无固定费，Enterprise 合同报价。"
    },
    "tools-bolt-pricing": {
      "url": "https://bolt.new/pricing",
      "evidence": "真实 Chrome 月/年切换：Free $0；Pro $25 月付、年付折月 $18；Teams $30 月付、年付 $27 每成员/月；Enterprise 定制。Forge 截至 10-14 赠送不改变订阅报价。"
    },
    "tools-replit-pricing": {
      "url": "https://replit.com/pricing",
      "evidence": "真实 Chrome 切月/年：Core $20/$18，Pro 起档 $100/$90，年付为每月折算，Enterprise 定制。"
    },
    "tools-replit-renewal": {
      "url": "https://replit.com/blog/pro-plan",
      "evidence": "2026-02-24 公告、09-30 更新确认 Core 降至 $20/月、Pro $100/月，旧 Core 下次续费适用新价；Pro ≤15 builders 无按人加价。"
    },
    "tools-aws-q-pricing": {
      "url": "https://aws.amazon.com/q/developer/pricing/",
      "evidence": "Q Developer 永久免费层；Pro $19/用户月。Java 转换每人每月 4,000 LOC 在 payer 账户池化，超额 $0.003/LOC；订阅首月按比例，中途退订仍收整月。"
    },
    "cn-xfyun": {
      "url": "https://www.xfyun.cn/doc/spark/CodingPlan.html",
      "evidence": "高效档199元/月、极速档999元/月；极速首月699元。文档另列包季，不把首月优惠作续费月价。"
    },
    "cn-step-plan": {
      "url": "https://platform.stepfun.com/docs/zh/step-plan/overview",
      "evidence": "官网HTML套餐表：Flash Mini/Plus/Pro/Max月费49/99/199/699元；年总价456/936/1860/6666元，月均38/78/155/555.5。"
    },
    "cn-qoder-pricing": {
      "url": "https://qoder.com.cn/pricing",
      "evidence": "Chrome现行价格页：个人Free/Pro/Pro+为0/59/169元；年付637.2/1825.2元。企业99/149/199元每席位每月，起购1/10/50席。"
    },
    "cn-codebuddy-pricing": {
      "url": "https://www.codebuddy.cn/pricing/",
      "evidence": "Chrome月付目录价99/199/999元，连续包月70/140/700元；连续包年672/1344/6720元。体验版免费。企业旗舰198元/人/月，1席起。"
    },
    "cn-huawei": {
      "url": "https://www.huaweicloud.com/product/codearts.html",
      "evidence": "官网展示码道代码智能体免费体验，未展示独立正式订阅固定月费；CodeArts整套DevOps的60/200/600元不能代作码道价格。"
    },
    "cn-glm-legacy": {
      "url": "https://docs.bigmodel.cn/cn/coding-plan/notice/usage-revision",
      "evidence": "官方老用户权益：V1停售/自动续费停止；V2仅老用户续费，月49/149/469元，年均39.2/119.2/375.2元。"
    },
    "cn-glm-buy": {
      "url": "https://bigmodel.cn/glm-coding",
      "evidence": "Chrome官网个人目录118/538/1078元，连续包月94.4/430.4/862.4元，年均82.6/376.6/754.6元。团队标准598元/席/月、年均538.2元。"
    },
    "cn-kimi-member": {
      "url": "https://www.kimi.com/membership/pricing",
      "evidence": "Chrome官方会员表：Plus/Pro/Max连续包月99/199/699元，年付948/1908/6708元；三档均含Kimi Code调用权益。"
    },
    "cn-minimax-plan": {
      "url": "https://platform.minimax.cn/docs/guides/pricing-token-plan",
      "evidence": "官方Token Plan个人Plus/Max/Ultra月费49/119/469元人民币，无公开年付价。"
    },
    "cn-mimo-plan": {
      "url": "https://mimo.mi.com/docs/zh-CN/price/token-plan",
      "evidence": "个人月39/99/329/659元；年总411.84/1045.44/3474.24/6959.04元。团队月99/329/659元每席，年1044/3468/6948元每席。"
    },
    "cn-tokenhub-plan": {
      "url": "https://cloud.tencent.com/document/product/1823/130060",
      "evidence": "官方Token Plan四档Lite/Standard/Pro/Max月价39/99/299/599元；Hy Token Plan另售，不能混用价格。"
    },
    "cn-baidu-plan": {
      "url": "https://cloud.baidu.com/product/qianfan_home/token_plan_personal.html",
      "evidence": "官方Mini/Lite/Pro/Max目录月9.9/40/200/600元；首购4.9/19.9/99.9/299.9元，首次续费6折活动与长期月价区分。"
    },
    "cn-qiniu": {
      "url": "https://www.qiniu.com/ai/plan",
      "evidence": "官方Enterprise S/M/B月价2999/4999/9999元，按企业套餐而非每人席位；年付仅宣称最低4折，未公开逐档年付总额。"
    },
    "cn-trae-cn": {
      "url": "https://www.trae.cn/pricing",
      "evidence": "Chrome国内Free免费；Lite/Pro/Pro+/Ultra目录49/99/239/699元。首月Lite39、Pro69；连续包月Pro+219、Ultra629元，单月到期不续订。"
    },
    "cn-trae-global": {
      "url": "https://www.trae.ai/pricing",
      "evidence": "Chrome动态价格页Pro自动续费10美元/月，单月一次购买15美元，年付7.5美元/月；静态HTML仍显示过时20美元，采用实际渲染表。"
    },
    "cn-dumate": {
      "url": "https://www.dumate.cn/",
      "evidence": "官方免费体验0元/月，Pro首月9.9随后59元/月，Max首月69随后129元/月。"
    },
    "cn-lkeap-plan": {
      "url": "https://cloud.tencent.com/document/product/1823/130092",
      "evidence": "腾讯最新Coding Plan官方迁移文档公开Lite40元/月、Pro200元/月和5小时/周/月请求额度；仅编程工具交互式使用。"
    },
    "cn-ali-token": {
      "url": "https://help.aliyun.com/zh/model-studio/token-plan-overview",
      "evidence": "官方个人Lite/Essential/Standard/Pro限时39/79/139/499元/月，原价60/120/180/600；团队标准150元/席/月原198。限华北2北京。"
    },
    "cn-ali-coding": {
      "url": "https://help.aliyun.com/zh/model-studio/coding-plan",
      "evidence": "官方Pro200元/月，首次39.9后续200元；首次续费5折活动2026-04-01结束；Lite停售。Token Plan概述与库存补充说明存在冲突。"
    },
    "cn-glm-api": {
      "url": "https://docs.bigmodel.cn/cn/guide/start/pricing",
      "evidence": "直接读取官网HTML旗舰表：GLM-5.3输入8/输出28/缓存2元；Flash为0.8/2.8/0.23元，缓存存储限时免费。"
    },
    "cn-kimi-api": {
      "url": "https://platform.kimi.com/docs/pricing/chat",
      "evidence": "官网HTML DocTable配置：kimi-k3未命中20/输出100/命中2元，缓存写入5min20、1h40元；K2.7-Code为6.5/27/1.3元。"
    },
    "cn-minimax-api": {
      "url": "https://platform.minimax.cn/docs/guides/pricing-paygo",
      "evidence": "官方标准MiniMax-M3≤512K永久五折2.1/8.4/缓存0.42元；>512K双倍，优先1.5倍。M2.7标准2.1/8.4/0.42元。"
    },
    "cn-ali-next": {
      "url": "https://help.aliyun.com/zh/model-studio/qwen3-coder-next",
      "evidence": "官网华北2≤32K输入1/输出4元，32K-128K为1.5/6，128K-256K为2.5/10；不支持上下文缓存。"
    },
    "cn-ali-plus": {
      "url": "https://help.aliyun.com/zh/model-studio/qwen3-coder-plus",
      "evidence": "官网华北2≤32K输入4/输出16/隐式命中0.8元；显式创建5元、显式命中0.4元；跨地域及更长上下文另有分档价。"
    },
    "cn-ali-flash": {
      "url": "https://help.aliyun.com/zh/model-studio/qwen3-coder-flash",
      "evidence": "官网华北2≤32K输入1/输出4/隐式缓存0.2元；显式命中0.1元；256K-1M档输入5/输出25元。"
    },
    "cn-ali-38flash": {
      "url": "https://help.aliyun.com/zh/model-studio/qwen3-8-flash",
      "evidence": "官网华北2输入0.8/输出2.7/命中0.1元；显式创建1.25元、显式命中0.1元。"
    },
    "cn-step-api": {
      "url": "https://platform.stepfun.com/docs/zh/guides/pricing/details",
      "evidence": "直接读取官网HTML多模态推理表：step-5-preview未命中7/命中0.35/输出20元；step-3.7-flash未命中1.35/命中0.27/输出8.1元。"
    },
    "cn-siliconflow": {
      "url": "https://cloud-rd.siliconflow.cn/pricing",
      "evidence": "官方实时价格中心GLM-5.3为8/28/缓存2元，K2.7-Code为6.5/27/1.3元，DeepSeekV4Pro12/24/1元，Qwen3.8-27B为3/12元。"
    },
    "cn-tokenhub-api": {
      "url": "https://cloud.tencent.com/document/product/1823/130055",
      "evidence": "官方广州按量模型表Hy3输入1/输出4/缓存0.25元；Hy4 preview6/18/0.3元每百万tokens。"
    },
    "cn-mimo-api": {
      "url": "https://mimo.mi.com/docs/zh-CN/price/pay-as-you-go",
      "evidence": "官方国内实时mimo-v2.6-flash输入1/输出2/命中0.02元；v2.6-pro3/6/0.025元。批量半价、ultraspeed十倍，不混入标准价。"
    },
    "cn-comate": {
      "url": "https://comate.baidu.com/zh/pricing",
      "evidence": "Chrome官方个人标准版Free免费，首次注册送5000积分；会员权益与DuMate互通，Pro/Max为另售付费档。"
    },
    "cn-volc-price": {
      "url": "https://docs.volcengine.com/docs/ark/model-pricing?lang=zh",
      "evidence": "Chrome官方常规价：doubao-seed-2.0-code≤32K为3.2/16/缓存0.64元，2.1-pro≤1M为6/30/缓存1.2元；CodingLite40/Pro200元，AgentSmall40元/月。"
    },
    "cn-volc-promo": {
      "url": "https://docs.volcengine.com/docs/ark/coding-plan-personal-universal-promotion?lang=zh",
      "evidence": "6月8日至11月8日，新老用户共享最多两个月优惠资格：Lite 9.9元、Pro 49.9元，随后40/200元；名额有限。"
    },
    "cn-volc-agent": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh",
      "evidence": "Agent Small/Medium/Large/Max 每月40/200/500/1000元；Small不支持Kimi-K3或视频生成。"
    },
    "google-cli-transition-20261009": {
      "url": "https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/",
      "evidence": "Google 开发者博客 2026-05-19：2026-06-18 起 Gemini CLI 与 Gemini Code Assist IDE 扩展停止为 Google AI Pro/Ultra 及 Code Assist 个人免费用户提供服务；Code Assist Standard/Enterprise 组织与付费 Gemini API Key 仍可使用；Antigravity CLI 向所有人开放，文中未列免费额度。",
      "checkedAt": "2026-10-09"
    },
    "cn-step-plan-credits-20261009": {
      "url": "https://platform.stepfun.com/docs/zh/step-plan/overview",
      "evidence": "官网套餐表：Flash Mini/Plus/Pro/Max 月费49/99/199/699元、季付129/269/539/1889元、年付456/936/1860/6666元；月池 400M/1600M/8000M/40000M Credit，1M Credit = ¥1；季付与年付一次付清但 Credits 按月发放、月末清零；加油包 ¥49=400M、¥99=1600M（30 天有效）。",
      "checkedAt": "2026-10-09"
    },
    "xai-x-subscription-launch-20261013": {
      "url": "https://x.ai/news/x-subscription",
      "evidence": "xAI 官方公告（2026-10-12）：推出 The X Subscription，整合 Grok、Grok Bot、Cursor 与 X Premium，即日起面向新客户；原 SuperGrok、Cursor、X Premium 套餐不再接受新注册，现有用户可保留原套餐、价格与权益，或切换并获按比例退款，暂无强制迁移时间表。Free 含 Grok 每日访问与 Cursor 编程 Agent 入门额度；Premium 及以上仍可在 Cursor 用第三方模型，按 API 牌价经预充值另付。",
      "checkedAt": "2026-10-13"
    },
    "xai-x-subscription-pricing-20261013": {
      "url": "https://docs.x.ai/x-subscription/pricing",
      "evidence": "官方定价文档（2026-10-11 更新）：个人档 Free $0、Plus $8/月或 $80/年（官方标 $7/月）、Premium $30/月或 $300/年（$25/月）、Super $100/月或 $1000/年（$84/月）、Ultra $200/月或 $2000/年（$167/月）；额度以 Plus 为基准，Premium 4x、Super 15x、Ultra 50x。Premium 及以上含 Grok Bot，Plus 不含。共享用量池覆盖 Grok Bot 与 Grok、Cursor 中的 Grok 模型；Cursor 第三方模型不在池内，从首次调用起用预充值额度计费。团队档 Premium/Super/Ultra 每席 $30/$100/$200，每席额度与个人同档相同，可混搭席位档，Plus 不提供团队档。标价不含销售税。",
      "checkedAt": "2026-10-13"
    },
    "xai-x-subscription-usage-20261013": {
      "url": "https://docs.x.ai/x-subscription/usage-limits",
      "evidence": "官方用量说明（2026-10-11 更新）：每个付费席位每周获得第一方用量池，Grok 与 Cursor 共用、不拆分产品配额；团队自助档每席独立周池、席间不共享，团队共享预充值余额；Enterprise 按合同。第三方模型不在周池内，作为额外用量付费。",
      "checkedAt": "2026-10-13"
    },
    "xai-x-subscription-overview-20261013": {
      "url": "https://docs.x.ai/x-subscription/overview",
      "evidence": "官方说明（2026-10-12 更新）：新客户（含仅有免费 X 账户者）从 The X Subscription 开始；现有 Cursor 客户仍可在当前 Cursor 套餐之间升降级而不切换（App Store 计费除外），现有团队仍可加席或调整席位档。无 Grok 账户的 Cursor Enterprise 客户可经客户团队切换，其余 Enterprise 暂不能切换。切换不可撤销。",
      "checkedAt": "2026-10-13"
    },
    "xai-cursor-token-rate-20261013": {
      "url": "https://docs.x.ai/x-subscription/cursor-token-rate",
      "evidence": "官方说明：团队档对第三方模型请求另收 Cursor Token Rate $0.25/百万 tokens（叠加模型 API 价），Grok 与 Composer 等第一方模型免收，个人档不收。",
      "checkedAt": "2026-10-13"
    },
    "tools-cursor-pricing-20261013": {
      "url": "https://cursor.com/pricing",
      "evidence": "2026-10-13 读取 Cursor 定价页：个人档改为 Free $0、Plus $8、Premium $30、Super $100、Ultra $200（每月），Plus 仅可用 Grok 模型，Premium 起含云端 Agent、Bugbot 代码审查与按 API 牌价付费的第三方模型；Teams $30 起每用户每月，Enterprise 定制。原 Pro $20、Pro Plus $60、Ultra $200 与 Teams $40/$120 已不在定价页展示。",
      "checkedAt": "2026-10-13"
    },
    "tools-github-models-20261013": {
      "url": "https://docs.github.com/en/copilot/get-started/plans",
      "evidence": "计划页（2026-10-13）：Pro $10（1,500 credits）、Pro+ $39（7,000）、Max $100（20,000），Business $19、Enterprise $39 每授予席位。Pro 可用 Claude Haiku 4.5/5.5、Sonnet 4.6/5/5.5，Gemini 3.7–3.8 Flash，GPT-5 mini、GPT-5.3-Codex、GPT-5.4/5.4 mini、GPT-5.6 Luna/Terra、GPT-6 Luna，Grok 4.5–4.7，Kimi K3，MAI-Code-1.1-Flash；Pro+ 与 Max 另含 Claude Opus 4.8/5/5.5、Fable 5/5.1、GPT-5.5、GPT-5.6 Sol、GPT-6 Astra/Sol、GPT-6.1 Sol（Max 表中不含 Sonnet 4.6）。模型表已无 Gemini 3.5/3.6 Flash、Kimi K2.7 Code 与 Claude Opus 4.7。",
      "checkedAt": "2026-10-13"
    },
    "tools-github-retirements-20261013": {
      "url": "https://github.blog/changelog/2026-10-02-selected-models-in-github-copilot-deprecated",
      "evidence": "官方更新日志：2026-10-02 起在全部 Copilot 体验中弃用 Gemini 3.5 Flash、Gemini 3.6 Flash、Kimi K2.7 Code 与 Claude Opus 4.7，建议改用 Gemini 3.8 Flash、Kimi K3 与 Claude Opus 5.5。",
      "checkedAt": "2026-10-13"
    },
    "tools-github-code-review-billing-20261013": {
      "url": "https://github.blog/changelog/2026-10-08-copilot-code-review-new-organization-billing-options-and-controls",
      "evidence": "官方更新日志（2026-10-08）：Copilot 代码审查默认计入发起成员自身额度，额度耗尽则审查失败；组织所有者可改为计入仓库所属组织，须为组织启用 AI Credits 付费用量并可设预算；也可只允许组织或企业发放的许可证发起审查。",
      "checkedAt": "2026-10-13"
    },
    "claude-plans-20261013": {
      "url": "https://claude.com/pricing",
      "evidence": "定价页（2026-10-13）：Pro 年付 $17/月（$200 预付）、月付 $20；Max 从 $100/月起，含 $100–$200/月 API 赠额；Team 标准席 $20（年付）/$25（月付）、Premium 席 $100/$125，含最高 $500/月共享 API 赠额；Enterprise 年付 $20/席/月。",
      "checkedAt": "2026-10-13"
    },
    "claude-api-credits-20261013": {
      "url": "https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-and-team-plans",
      "evidence": "帮助中心：Max 5x 每月 $100、Max 20x 每月 $200 Claude Platform API 赠额；Team 标准席位每席 $20、Premium 席位每席 $100，全团队合并封顶 $500/月；Free、Pro、Enterprise 不适用。赠额用于 Claude API、Batches、Managed Agents 与 Agent SDK，不用于交互式 Claude Code 或超额用量，月底不结转，新订阅满 7 天后可领取。",
      "checkedAt": "2026-10-13"
    },
    "claude-api-20261013": {
      "url": "https://platform.claude.com/docs/en/about-claude/pricing",
      "evidence": "定价页（2026-10-13）：Sonnet 5.5 输入 $2、输出 $10、缓存命中 $0.10（2026-10-07 起为输入价 0.05 倍，原 $0.20）；Haiku 5.5 提示不超过 100K tokens 时输入 $0.10、缓存命中 $0.01、输出 $0.50，超过 100K 的请求整次按 $0.50 / $0.05 / $2.50 计；Opus 5.5 $4/$20、缓存命中 $0.20 不变。",
      "checkedAt": "2026-10-13"
    },
    "openai-ultrafast-api-20261013": {
      "url": "https://developers.openai.com/api/docs/pricing",
      "evidence": "API 定价页 Ultrafast 表（≤272K 输入）：gpt-6.1-sol 输入 $12、缓存输入 $0.60、缓存写 $15、输出 $60；gpt-6-astra 输入 $60、缓存输入 $6、输出 $300（>272K 另有长上下文价）。发行说明：2026-10-08 起 GPT-6.1 Sol 可在 Responses API 使用 service_tier=ultrafast，面向全部 API 用户，独立限流。",
      "checkedAt": "2026-10-13"
    },
    "openai-codex-speed-20261013": {
      "url": "https://learn.chatgpt.com/docs/agent-configuration/speed",
      "evidence": "Codex 速度文档：Ultrafast 支持 GPT-6 Astra 与 GPT-6.1 Sol，仅 Pro $500 及符合条件的 Enterprise、Edu 可用；订阅内额度按标准 8 倍计量，购买的 credits 与企业按量按 6 倍计费；其他自助档即使购买 credits 也不能使用。",
      "checkedAt": "2026-10-13"
    },
    "google-plans-20261014": {
      "url": "https://one.google.com/about/google-ai-plans/",
      "evidence": "2026-10-14 真实浏览器渲染（美国，USD）：Google AI Plus $4.99/mo，卡片写「Access to Gemini 3.6 Flash and Deep Research in Gemini」；Google AI Pro $19.99/mo，「Access to Gemini 4 Argon for frontier performance in complex workflows」「Expanded access to Gemini 4 Argon in the Gemini app and AI Mode in Search」；Google AI Ultra From $99.99/mo，比较表 Ultra 5x $99.99、Ultra 20x $199.99，「Higher access to Gemini 4 Argon in Google Antigravity」；「Available to Google AI Pro and Ultra subscribers in select countries.」年付价本页未显示。",
      "checkedAt": "2026-10-14"
    },
    "google-antigravity-models-20261014": {
      "url": "https://antigravity.google/docs/models",
      "evidence": "Antigravity 模型表：Gemini 4 Argon 在 Free & Google AI Plus ❌、Google AI Pro ❌、Google AI Ultra ✅、Enterprise ✅；脚注「Not available in Antigravity IDE. Available in the Antigravity app, Antigravity CLI, and IDE extensions.」",
      "checkedAt": "2026-10-14"
    },
    "google-api-pricing-20261014": {
      "url": "https://ai.google.dev/gemini-api/docs/pricing",
      "evidence": "Gemini API 定价页（Last updated 2026-10-13 UTC）：Gemini 4 Argon（gemini-4-argon）付费层每 1M tokens，Standard 输入 $2.00、输出（含 thinking）$10.00、缓存 $0.10，均为 through November 30, 2026；December 1, 2026 起 $4.00 / $20.00 / $0.20。Batch 与 Flex $1.00 / $5.00 / $0.05（之后 $2 / $10 / $0.10），Priority $3.60 / $18.00 / $0.18（之后 $7.20 / $36 / $0.36）。只支持隐式缓存；免费层不可用，Google AI Pro 方案不含。",
      "checkedAt": "2026-10-14"
    },
    "google-argon-model-20261014": {
      "url": "https://ai.google.dev/gemini-api/docs/models/gemini-4-argon",
      "evidence": "模型页：Stable gemini-4-argon；统一输入输出上下文 1,048,576 tokens；输出默认 65,536、长解码最多 1,048,576；thinking low / medium / high；只支持隐式缓存。",
      "checkedAt": "2026-10-14"
    },
    "google-argon-blog-20261014": {
      "url": "https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-argon/",
      "evidence": "Google 官方博客 2026-10-13：「Gemini 4 Argon is now globally available today for developers and enterprises via the API in AI Studio and Gemini platform」，Google AI Ultra 与 Pro 订阅可在 Gemini 应用和搜索 AI 模式使用，Ultra 可在 Google Antigravity 使用；介绍价 $2 / $10 每百万 tokens（缓存 95% off），2026-11-30 后 $4 / $20。"
    },
    "github-copilot-plans-20261014": {
      "url": "https://docs.github.com/en/copilot/get-started/plans",
      "evidence": "Copilot 计划页：Pro $10/月、1,500 AI credits（基础 1,000 + 弹性 500）；Pro+ $39、7,000；Max $100、20,000；Business $19/席、1,900/席；Enterprise $39/席、3,900/席。模型表 Gemini 4 Argon：Pro「Not included」，Pro+、Max、Business、Enterprise「Included」。",
      "checkedAt": "2026-10-14"
    },
    "github-copilot-argon-20261014": {
      "url": "https://github.blog/changelog/2026-10-13-gemini-4-argon-in-github-copilot",
      "evidence": "GitHub 更新日志 2026-10-13：Gemini 4 Argon「now generally available in GitHub Copilot」，「available to Copilot Pro+, Max, Business, and Enterprise users」；「billed at provider list pricing under usage-based billing」；Business / Enterprise 管理员可通过模型策略管理。",
      "checkedAt": "2026-10-14"
    },
    "opencode-go-news-20261015": {
      "url": "https://opencode.ai/v2/docs/console/go/",
      "evidence": "Go/Go Plus 仍为 $10/$40。模型表含 Claude Haiku 5.5、Gemini 4 Argon Contributor 和限时 Step 5 Preview Free；Argon Contributor 月上限 $60/$240（限时2×，结束日未知），可能用于训练；DeepSeek V4.1 Flash 月限额 $80/$160。5h/周/月为20%/50%/100%。",
      "checkedAt": "2026-10-15"
    },
    "opencode-console-models-20261015": {
      "url": "https://opencode.ai/v2/docs/console/models/",
      "evidence": "旧 Zen 文档重定向 V2 Console，按量模型目录含 Step 5 Preview Free 等临时免费档；直接模型入口为 opencode.ai/inference/v1。",
      "checkedAt": "2026-10-15"
    },
    "freebuff-home-20261015": {
      "url": "https://freebuff.com/",
      "evidence": "官网地区化显示零价、广告支持，提供桌面与CLI/Cloud编程入口；零价无需按页面显示币种换算。",
      "checkedAt": "2026-10-15"
    },
    "freebuff-readme-20261015": {
      "url": "https://github.com/CodebuffAI/freebuff",
      "evidence": "官网互链仓库列出包含模型、平台和地区层级；limited池为MiMo2.6 Flash、GLM5.3 Flash、DeepSeekV4.1 Flash、Solar Mini4/Pro4，每日25 Freebucks（VPN20）；部分full层模型unmetered。旧launch和AI生成FAQ有不同额度，正式文案按实际客户端与地区。",
      "checkedAt": "2026-10-15"
    },
    "freebuff-privacy-20261015": {
      "url": "https://freebuff.com/privacy-policy",
      "evidence": "隐私页 2026-10-13 更新版本注明 2026-11-12 生效，仅作未来政策预告，不能视为 10-15 的现行政策；当前广告/训练条件另据官方 README。",
      "checkedAt": "2026-10-15"
    },
    "kimchi-pricing-20261015": {
      "url": "https://kimchi.dev/pricing",
      "evidence": "Coder $20/月含$25 credit；Teams $35/席位/月含$45 credit（未明确credit逐席位累计）；Enterprise定制。Open source为自备推理CLI，Code Review $15/人/月为申请型附加项。",
      "checkedAt": "2026-10-15"
    },
    "kimchi-inference-20261015": {
      "url": "https://docs.kimchi.dev/docs/model-apis-pricing",
      "evidence": "公开托管模型token价表说明credit消费口径；外部provider surcharge另加input $0.20/output $0.30每百万token，缓存input免费；Kimi K2.7于10月19日退役。",
      "checkedAt": "2026-10-15"
    },
    "kimchi-terms-20261015": {
      "url": "https://kimchi.dev/terms-of-service",
      "evidence": "2026-09-07生效，确认Kimchi为CAST AI产品；5.1费用U.S. dollars且税另计，5.3超credit按公开用量价；没有明确国家支持表。",
      "checkedAt": "2026-10-15"
    },
    "humanlayer-pricing-20261015": {
      "url": "https://www.humanlayer.dev/",
      "evidence": "Starter免费≤3人/200sessions每月，Pro $100/user/mo，无限工作区tasks/sessions，Enterprise询价；均BYOK现有Claude/Codex等账户/API，不含模型推理费用。",
      "checkedAt": "2026-10-15"
    },
    "humanlayer-docs-20261015": {
      "url": "https://docs.humanlayer.com/",
      "evidence": "实际编程工作区、桌面/remote daemon、Claude/Codex工作流文档；模型具体版本随接入供应商，不能推断固定版本。",
      "checkedAt": "2026-10-15"
    },
    "copilot-hydrafusion-20261015": {
      "url": "https://github.blog/changelog/2026-10-14-hydrafusion-updates-and-new-max-option",
      "evidence": "10-14 公告 HydraFusion / Max 研究预览，适用付费个人及组织档；预览和组织策略需启用。",
      "checkedAt": "2026-10-15"
    },
    "copilot-hydrafusion-docs-20261015": {
      "url": "https://docs.github.com/en/early-access/copilot/hydrafusion",
      "evidence": "编排系统只使用套餐和组织许可的模型；按实际模型标准 AI credits 计费，无额外编排费，不适用 Auto 折扣。",
      "checkedAt": "2026-10-15"
    },
    "amp-claude-mode-20261015": {
      "url": "https://ampcode.com/news/use-your-claude-plan",
      "evidence": "10-10 新增 Claude Code 模式，使用 Claude Agent SDK，可连接已有 Claude Pro/Max；模式本身不额外收费，云端 orbs 仍单独计费。",
      "checkedAt": "2026-10-15"
    },
    "amp-dial-pricing-20261015": {
      "url": "https://ampcode.com/docs/the-dial",
      "evidence": "Claude 订阅只覆盖 Claude Code 模式；ChatGPT 连接须合资格订阅，共享原用量，不自动改变路由。Amp 自有模式及云端运行费用不由外部订阅一概支付。",
      "checkedAt": "2026-10-15"
    },
    "amp-plan-pricing-20261015": {
      "url": "https://ampcode.com/pricing",
      "evidence": "Hobby $0、Megawatt $20/月含 45,000 orb 分钟；正文称包含 agent 用量但未量化，与模型自备的卡片文案有差异，未据此推断固定 token 配额。",
      "checkedAt": "2026-10-15"
    },
    "openai-codex53-deprecation-20261015": {
      "url": "https://developers.openai.com/api/docs/deprecations",
      "evidence": "10-01 弃用 gpt-5.3-codex，2027-04-01 下线，替代为 gpt-6-sol；当前未到下线日。",
      "checkedAt": "2026-10-15"
    },
    "openai-codex53-model-20261015": {
      "url": "https://developers.openai.com/api/docs/models/gpt-5.3-codex",
      "evidence": "模型标为 Deprecated；每百万 tokens 标准输入 $1.75、缓存 $0.175、输出 $14，当前价格不变。",
      "checkedAt": "2026-10-15"
    },
    "meta-muse-code-plans-20261014": {
      "url": "https://dev.meta.ai/products/muse-code",
      "evidence": "Muse Code 产品页「Muse Code subscription」：Everyday Usage $5.00/month，「Access to Muse Spark, Muse Wonder and Muse Image」「Send 10-50 prompts every 5 hours, including image and video uploads」，含语音模式与网页搜索；High Usage $15.00/month，「5x more usage than the Everyday Usage plan」；Power Usage $50.00/month，「Access to the most powerful Muse models, including Muse Wonder Full」「20x more usage than the Everyday Usage plan」，含新功能抢先体验与更大文件上传；Maximum Usage $200.00/month，「80x more usage than the Everyday Usage plan」。页面未列免费档、年付或团队档；安装命令 curl -fsSL https://dev.meta.ai/install.sh | bash。",
      "checkedAt": "2026-10-14"
    },
    "meta-muse-code-subscriptions-20261014": {
      "url": "https://dev.meta.ai/docs/muse-code/subscriptions",
      "evidence": "订阅文档：用量到限可升级或等待刷新，Maximum Usage 只能等待刷新；额外 API 密钥用量按量计费。升级立即生效并按剩余周期折算，降级下个计费周期生效。订阅按首次订阅日每月自动续费，取消不退款（法律要求除外）。「Subscription benefits and availability may vary by region.」须年满 18 岁或所在国成年年龄。",
      "checkedAt": "2026-10-14"
    },
    "meta-muse-code-docs-20261014": {
      "url": "https://dev.meta.ai/docs/muse-code/",
      "evidence": "「Muse Code is Meta's coding agent for the terminal and CI, built for Muse Spark.」默认模型 muse-spark-1.2；「Muse Code runs on macOS, Linux, and Windows from one codebase.」可用浏览器登录或 API 密钥认证，META_API_KEY 优先于浏览器会话。",
      "checkedAt": "2026-10-14"
    },
    "meta-models-20261014": {
      "url": "https://dev.meta.ai/docs/models",
      "evidence": "模型文档：「Muse Wonder is in preview.」Muse Wonder 在 Model API 只提供 Standard 模式，在 Muse Code 按量与全部订阅档可用；Muse Wonder Full 不开放 Model API，「available only in Muse Code with a subscription」，限 Power Usage 与 Maximum Usage；muse-wonder-1.0 与 muse-spark-1.3 均为 1,048,576 tokens 上下文。「Model availability can vary by country.」",
      "checkedAt": "2026-10-14"
    },
    "meta-api-pricing-20261014": {
      "url": "https://dev.meta.ai/docs/pricing-rate-limits",
      "evidence": "每 1M tokens：Muse Wonder（muse-wonder-1.0）输入 $4.00、缓存输入 $0.20、输出 $20.00，Contributor 模式不可用；Muse Spark（1.3 / 1.2 / 1.1）输入 $1.25、缓存 $0.15、输出 $4.25；Muse Spark Contributor（1.3 / 1.2）输入 $0.10、缓存 $0.002、输出 $0.20，条件是允许 Meta 用你的内容训练模型。「No long-context premium」；网页搜索 $2.50/千次另计。",
      "checkedAt": "2026-10-14"
    },
    "meta-geo-policy-20261014": {
      "url": "https://dev.meta.ai/legal/geographic-use-policy",
      "evidence": "Geographic Use Policy（Last updated: October 12, 2026）：受限地区含「People's Republic of China (including Hong Kong SAR and Macau SAR)」；「If you access the Services through a Coding Harness Subscription, you are considered to be using the Contributor Services by default regardless of which Meta Model you select」，要用 Standard 须在账户中更改设置。政策未定义 Coding Harness Subscription。"
    },
    "meta-newsroom-20261014": {
      "url": "https://about.fb.com/news/2026/10/introducing-muse-wonder-models/",
      "evidence": "Meta 新闻稿（2026-10-12）：「Muse Wonder is available today for developers and builders through the Meta Model API and Muse Code」；「Muse Wonder Full is available today for Muse Code subscribers.」Muse Wonder 之后接入消费端 Muse，先面向订阅用户。"
    },
    "meta-product-current-20261026": {
      "url": "https://dev.meta.ai/products/muse-code",
      "evidence": "Muse Code月价$5/$15/$50/$200；Everyday 10–50提示/5h，其余5/20/80倍；Full限Power起。",
      "checkedAt": "2026-10-26"
    },
    "meta-subscriptions-current-20261026": {
      "url": "https://dev.meta.ai/docs/muse-code/subscriptions",
      "evidence": "月度自动续费；订阅默认Contributor，可关闭但用量减少、差额未知；额外API Key按量。",
      "checkedAt": "2026-10-26"
    },
    "meta-code-current-20261026": {
      "url": "https://dev.meta.ai/docs/muse-code/",
      "evidence": "终端/CI支持macOS/Linux/Windows，默认Spark1.2；Windows无语音输入。",
      "checkedAt": "2026-10-26"
    },
    "meta-models-current-20261026": {
      "url": "https://dev.meta.ai/docs/models",
      "evidence": "Wonder全订阅档可用；Full仅Power/Maximum且无API；均1M，韩国不可用；当前页无preview，不推断GA日。",
      "checkedAt": "2026-10-26"
    },
    "meta-pricing-current-20261026": {
      "url": "https://dev.meta.ai/docs/pricing-rate-limits",
      "evidence": "每1M tokens美元输入/缓存/输出：Wonder 4/0.20/20；Spark 1.25/0.15/4.25；1.2/1.3 Contributor 0.10/0.002/0.20。",
      "checkedAt": "2026-10-26"
    },
    "meta-geo-current-20261026": {
      "url": "https://dev.meta.ai/legal/geographic-use-policy",
      "evidence": "重读10-12版政策：中国含港澳仍受限；Muse Code模式另由当前订阅文档直接确认。",
      "checkedAt": "2026-10-26"
    },
    "meta-newsroom-current-20261026": {
      "url": "https://about.fb.com/news/2026/10/introducing-muse-wonder-models/",
      "evidence": "10-12历史公告确认Wonder API/Muse Code与Full订阅入口；核查日不作新品或GA发布日期。",
      "checkedAt": "2026-10-26"
    },
    "claude-personal-pricing-20261106": {
      "url": "https://claude.com/pricing",
      "evidence": "美国网页个人档 Pro 月付 $20 或年付 $200，Max 月付 $100，Ultra 月付 $200。Max 每 5 小时和每周均为 Pro 的 5 倍，Ultra 每周为 Pro 的 10 倍。Max、Ultra 每月另有 $100、$200 平台 API 赠额。",
      "checkedAt": "2026-11-06"
    },
    "claude-code-limits-20261106": {
      "url": "https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan",
      "evidence": "Claude 对话与 Claude Code 的活动计入同一订阅用量。Pro、Max 有 5 小时与每周上限，Ultra 未验证账户仍有临时限制。用量达到上限后可等待恢复，或启用另外计费的 usage credits。",
      "checkedAt": "2026-11-06"
    },
    "claude-max-plan-20261106": {
      "url": "https://support.claude.com/en/articles/11049741-what-is-the-max-plan",
      "evidence": "Max（原 Max 5x）每月 $100，5 小时及每周用量均为 Pro 的 5 倍，还有单独的 Fable 周上限。",
      "checkedAt": "2026-11-06"
    },
    "claude-ultra-plan-20261106": {
      "url": "https://support.claude.com/en/articles/17728952-what-is-the-ultra-plan",
      "evidence": "Max 20x 自动迁移至 Ultra，仍为每月 $200。Ultra 每周用量为 Pro 的 10 倍，已验证账户免 5 小时上限，待验证账户仍有临时限额，可在 Settings > Usage 查看状态。",
      "checkedAt": "2026-11-06"
    },
    "openai-codex-pricing-20261106": {
      "url": "https://learn.chatgpt.com/docs/pricing",
      "evidence": "个人订阅月费为 Plus $20、Pro $100/$200/$500。Plus 的 GPT-6.1 Sol 每 5 小时约 15–160 条本地消息是估算，本地与云任务共用额度，且可能受每周限额影响。Pro 当前无 5 小时上限，本页未列 $100 与 $200 的固定 Codex 用量倍率。Plus、Pro 达到限额后均可加购 ChatGPT credits；剩余额度和重置时间可查看用量仪表盘或 Codex CLI 的 /status。",
      "checkedAt": "2026-11-06"
    },
    "openai-codex-speed-20261106": {
      "url": "https://learn.chatgpt.com/docs/agent-configuration/speed",
      "evidence": "以 ChatGPT 个人订阅登录 Codex 时，GPT-6 Astra 和 GPT-6.1 Sol 的 Ultrafast 资格仅随 Pro $500 提供。其他自助订阅加购 credits 也不会开通此速度模式。",
      "checkedAt": "2026-11-06"
    },
    "openai-codex-pro-prices-20261106": {
      "url": "https://learn.chatgpt.com/docs/pricing",
      "evidence": "Codex 个人订阅列出 ChatGPT Plus $20/月，以及 $100、$200 和 $500 三个 Pro 月付价格。",
      "checkedAt": "2026-11-06"
    },
    "openai-codex-ultrafast-20261106": {
      "url": "https://learn.chatgpt.com/docs/agent-configuration/speed",
      "evidence": "个人订阅中，Pro $500 可在 Codex 为 GPT-6 Astra 与 GPT-6.1 Sol 开启 Ultrafast。仅 Astra 公布 token 生成最高为 Standard 的 8 倍。先扣订阅用量，按标准速率的 8 倍计量，再使用已购 credits，按 6 倍计费。其他自助档即使加购 credits 也不会获得此模式。",
      "checkedAt": "2026-11-06"
    },
    "xai-legacy-build-web-20261106": {
      "url": "https://x.ai/news/grok-build-for-everyone",
      "evidence": "xAI 宣布 Grok Build 的网页和移动版已从 SuperGrok Heavy 的早期测试扩至全部套餐，可制作、运行和分享应用。",
      "checkedAt": "2026-11-06"
    },
    "xai-grok-bot-legacy-20261106": {
      "url": "https://docs.x.ai/grok-bot/faq",
      "evidence": "旧 Grok Bot 可关联个人 SuperGrok、SuperGrok Plus、SuperGrok Heavy 和 X Premium+，不能关联 Lite。旧自助 Grok Business 成员可用持有席位的 Grok 账户登录。关联多个符合条件的订阅时，取现有较高的 Bot 周额度。",
      "checkedAt": "2026-11-06"
    },
    "cursor-legacy-plans-20261106": {
      "url": "https://cursor.com/docs/account/pricing/legacy-cursor-plans",
      "evidence": "Cursor 列出印度限定 Start 为仍可续用的历史档，每月 649 卢比含税，附带 Cloud Agents 和每月重置的 Cursor Models 额度。Grok 固定中等推理与标准速度，Composer 使用标准速度。该档无法开启 Fast、调用第三方模型或在额度用尽后加购用量。新客户使用 X Subscription。",
      "checkedAt": "2026-11-06"
    },
    "xai-plan-api-pricing-20261106": {
      "url": "https://x.ai/pricing",
      "evidence": "xAI 将个人 Plus 标为每月 8 美元。付费订阅具备 Grok API 访问资格，API 调用按模型标准费率另计，不能使用 Grok 和 Cursor 共用的每周订阅额度。",
      "checkedAt": "2026-11-06"
    },
    "cursor-team-model-fee-20261106": {
      "url": "https://cursor.com/docs/account/teams/pricing",
      "evidence": "团队在 Cursor 使用第三方模型时，从首次调用起按 API 牌价扣共享充值余额。符合计费条件的第三方请求另有每百万 token 0.25 美元的 Cursor 附加费；若某第三方模型在所有定价层的缓存读取价都严格低于每百万 token 0.10 美元，该模型免付 Cursor 附加费。第一方模型亦免附加费。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-us-20261106": {
      "url": "https://gemini.google/us/subscriptions/?hl=en",
      "evidence": "美国官网列个人免费版、400 GB AI Plus $4.99/月、Pro $19.99/月、Ultra 5x $99.99/月和 Ultra 20x $199.99/月。这里列的是常规月价，地区、学生试用等优惠另计。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-storage-20261106": {
      "url": "https://one.google.com/about/plans?gl=US&hl=en",
      "evidence": "美国 Google One 的可购套餐还列有 Google AI Plus（2 TB），$9.99/月，含 2 TB Gmail、Drive 和 Photos 存储。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-plus-20261106": {
      "url": "https://support.google.com/googleone/answer/16882689?hl=en",
      "evidence": "Plus 有 400 GB 与 2 TB 两种容量。2 TB 含 400 GB 的全部权益，另有储存和部分 Google 服务福利。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-one-20261106": {
      "url": "https://one.google.com/about/google-ai-plans/?gl=US&hl=en",
      "evidence": "对照表列出 Plus 两种容量、Pro 5 TB、Ultra 5x 20 TB、Ultra 20x 30 TB，以及相应开发工具访问级别。Pro 年价 $199.99。Pro 及两档 Ultra 每月的 Google Cloud credits 分别为 $10、$40、$100。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-antiprice-20261106": {
      "url": "https://antigravity.google/pricing",
      "evidence": "Individuals 工作入口 $0/月，提供编辑器补全和基础周限额。Google Cloud 组织可在 Gemini Enterprise Standard/Plus 用 Antigravity；该页只列两个版本整体从 $30/席/月起，未逐版列出单价。另有零固定席位费、用量另计的 PAYG。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-antiplans-20261106": {
      "url": "https://antigravity.google/docs/plans/",
      "evidence": "Pro 和 Ultra 有 5 小时与每周限制。其他账户按周重置基础额度。复杂任务消耗较多；Pro/Ultra 超额可另购 AI 点数。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-models-20261106": {
      "url": "https://antigravity.google/docs/models/",
      "evidence": "Antigravity 按 Free & AI Plus、Pro、Ultra 和 Enterprise 区分模型。各档可用 Gemini 3.8 Flash。付费 Pro、Ultra 与 Enterprise 支持 Gemini 4 Argon，普通 Pro 试用受限。Claude 的范围依套餐及试用资格而异。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-multiplier-20261106": {
      "url": "https://antigravity.google/blog/changes-to-antigravity-plans/",
      "evidence": "两档 Ultra 的 Antigravity Gemini 模型共享可用量分别为 Pro 的 5 倍和 20 倍，实际消耗依模型及 token 类型计；非 Gemini 模型仍有独立限额。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-jules-20261106": {
      "url": "https://jules.google/docs/changelog",
      "evidence": "2026-10-29 公告：Jules 可处理已有会话至 11 月 11 日，此后转只读，12 月 31 日关闭。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-cli-20261106": {
      "url": "https://developers.google.com/gemini-code-assist/docs/deprecations/code-assist-individuals",
      "evidence": "从 2026-06-18 起，个人免费、Google AI Pro/Ultra 旧 Gemini CLI 和 Code Assist IDE 插件停止接受使用个人订阅登录的请求。官方指向 Antigravity 产品。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-business-20261106": {
      "url": "https://docs.cloud.google.com/gemini/enterprise/docs/ai-developer-tools-overview",
      "evidence": "有效非试用的 Gemini Enterprise Standard、Plus，以及指定客户的 Standard Emerging Market 与 Pay-as-you-go 支持 Antigravity app、CLI、IDE 扩展和 Android Studio。须启用 Cloud Billing，并向开发者授予用户角色。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-credits-20261106": {
      "url": "https://docs.cloud.google.com/gemini/enterprise/docs/quotas-and-pay-as-you-go-usage",
      "evidence": "Standard/Plus 的开发工具额度分别按每席每月 $10/$15 计入滚动七天的项目共享池。Standard Emerging Market 的开发工具无随席额度。组织可开启按量超额并设置项目预算。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-editions-20261106": {
      "url": "https://docs.cloud.google.com/gemini/enterprise/docs/editions",
      "evidence": "企业开发工具在 Standard、Plus 和按量版中提供；Business 和 Frontline 无该功能。合作方 Claude 模型由管理员启用后额外按量计费，包含额度仅适用于第一方 Gemini。Standard/Plus 每席数据索引分别为 30/75 GiB。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-sunset-20261106": {
      "url": "https://docs.cloud.google.com/gemini/docs/codeassist/sunset",
      "evidence": "Code Assist Standard/Enterprise 自 2026-10-09 停止接受新订阅。老客年约可续至 2027-01-31，月约可续至 2027-12-31。现有组织可在 2027-01-31 前添加席位。新购 Gemini Enterprise Standard/Plus 的开发工具改为 Antigravity。旧 Code Assist 只支持 Gemini 3.x 系列。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-oldprice-20261106": {
      "url": "https://cloud.google.com/products/gemini/pricing",
      "evidence": "单独的 Code Assist 旧定价按席计算。Standard 月付 $22.80、年约折合 $19/月，Enterprise 月付 $54、年约折合 $45/月。Enterprise 支持私有代码库定制。",
      "checkedAt": "2026-11-06"
    },
    "google-picker-program-20261106": {
      "url": "https://developers.google.com/profile/help/faq",
      "evidence": "独立 Google Developer Program Premium 已停止新订及续订。原月约至 2026-10-18，年约最多至 2027-09-18。官方对新用户指向个人 Google AI Pro/Ultra 或面向组织的 Gemini Enterprise Standard/Plus。",
      "checkedAt": "2026-11-06"
    },
    "opencode-go-membership-20261130": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "Go 和 Go Plus 覆盖订阅者与工作区 API keys，其他成员使用免费模型或工作区余额。付费模型共享一个额度。官网列出区域和隐私设置条件，当前模型可从公开 models 接口查看。",
      "checkedAt": "2026-11-30"
    },
    "opencode-go-model-list-20261130": {
      "url": "https://opencode.ai/inference/go/v1/models",
      "evidence": "官方 Go 模型清单列有 gpt-6-luna、gpt-5.6-luna、claude-haiku-5-5、glm-5.3、glm-5.3-flash、kimi-k3、kimi-k3.1-pro、deepseek-v4.1-flash、gemini-4-argon 等。",
      "checkedAt": "2026-11-30"
    },
    "opencode-official-0c74f7ba5f452f6b": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "Go $10/month；Go Plus $40/month。付费模型共享每个付费周期的额度，5 小时 20%，每周 50%。",
      "checkedAt": "2026-11-30"
    },
    "opencode-official-c3f82fe05c1ace93": {
      "url": "https://opencode.ai/inference/go/v1/models",
      "evidence": "go monthly_usage：GLM-5.3 $200、GLM-5.3 Flash $60、DeepSeek V4.1 Flash $100、Kimi K3 $15；go-plus monthly_usage：GLM-5.3 $400、GLM-5.3 Flash $180、DeepSeek V4.1 Flash $200、Kimi K3 $60",
      "checkedAt": "2026-11-30"
    },
    "official-3267ed5516b1450cfc44": {
      "url": "https://docs.volcengine.com/docs/ark/coding-plan-personal-plan-overview?lang=zh",
      "evidence": "每5小时限额：根据首次请求发生时间，以 5 小时为周期定时刷新限额；周限额：每周一 00:00:00 重置周限额；月限额：每订阅月第 1 日 00:00:00 重置月限额",
      "checkedAt": "2026-11-30"
    },
    "official-d8279fda4ba0a7c88fb2": {
      "url": "https://docs.volcengine.com/docs/ark/coding-plan-personal-plan-overview?lang=zh",
      "evidence": "每5小时限额：根据首次请求发生时间，以 5 小时为周期定时刷新限额；周限额：每周一 00:00:00 重置周限额；月限额：每订阅月第 1 日 00:00:00 重置月限额",
      "checkedAt": "2026-11-30"
    },
    "official-d397bfb8201bc71b8d80": {
      "url": "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md",
      "evidence": "Plus → Go、Explore、Build；原价续订及 iOS 例外",
      "checkedAt": "2026-11-30"
    },
    "official-5371f81149a04dc3bd64": {
      "url": "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md",
      "evidence": "Max → Explore、Build；原价续订及 iOS 例外",
      "checkedAt": "2026-11-30"
    },
    "official-cfa21661fa4f27ff17e6": {
      "url": "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md",
      "evidence": "Ultra → Build；原价续订及 iOS 例外",
      "checkedAt": "2026-11-30"
    },
    "official-1db050cb5fecc52ca3f8": {
      "url": "https://mimo.mi.com/docs/zh-CN/price/token-plan",
      "evidence": "Lite | $6/月，¥39/月 | 每月额度 41 亿 Credits",
      "checkedAt": "2026-11-30"
    },
    "official-5afd56bb8e04f212dc4d": {
      "url": "https://mimo.mi.com/docs/zh-CN/price/token-plan",
      "evidence": "Standard | $16/月，¥99/月 | 每月额度 110 亿 Credits",
      "checkedAt": "2026-11-30"
    },
    "official-92e70fd16dff2970fa40": {
      "url": "https://mimo.mi.com/docs/zh-CN/price/token-plan",
      "evidence": "Pro | $50/月，¥329/月 | 每月额度 380 亿 Credits",
      "checkedAt": "2026-11-30"
    },
    "official-11651c73589ac06d3652": {
      "url": "https://mimo.mi.com/docs/zh-CN/price/token-plan",
      "evidence": "Max | $100/月，¥659/月 | 每月额度 820 亿 Credits",
      "checkedAt": "2026-11-30"
    },
    "official-2cdf29092e262399f7c9": {
      "url": "https://mimo.mi.com/docs/zh-CN/price/token-plan",
      "evidence": "Standard | $16/席/月，¥99/席/月 | 每月额度 110 亿 Credits",
      "checkedAt": "2026-11-30"
    },
    "official-d5265ac87e11f58011d6": {
      "url": "https://mimo.mi.com/docs/zh-CN/price/token-plan",
      "evidence": "Pro | $50/席/月，¥329/席/月 | 每月额度 380 亿 Credits",
      "checkedAt": "2026-11-30"
    },
    "official-5095c892704e52f50552": {
      "url": "https://mimo.mi.com/docs/zh-CN/price/token-plan",
      "evidence": "Max | $100/席/月，¥659/席/月 | 每月额度 820 亿 Credits",
      "checkedAt": "2026-11-30"
    },
    "official-cfe1d2623566a101e9d5": {
      "url": "https://help.aliyun.com/zh/lingma/billing-description",
      "evidence": "个人体验版 | 免费 | 有限的体验额度，含为期 2 周的试用及 300 Credits",
      "checkedAt": "2026-11-30"
    },
    "official-2054bdf49d7415f3d231": {
      "url": "https://help.aliyun.com/zh/lingma/billing-description",
      "evidence": "个人专业版（Pro） | 59 元/月；637.20 元/年（原价 708 元，优惠 10%） | 2,000 Credits / 月",
      "checkedAt": "2026-11-30"
    },
    "official-ace070a0b3f24ffc44b4": {
      "url": "https://help.aliyun.com/zh/lingma/billing-description",
      "evidence": "个人高级版（Pro+） | 169 元/月；1,825.20 元/年（原价 2,028 元，优惠 10%） | 6,000 Credits / 月",
      "checkedAt": "2026-11-30"
    },
    "official-b7b95bdab0251e5de7f0": {
      "url": "https://help.aliyun.com/zh/lingma/billing-description",
      "evidence": "团队版（Teams） | 99 元 / 席位·月 | 3,000 Credits / 席位·月",
      "checkedAt": "2026-11-30"
    },
    "official-fd6cc178b6aeb8a1e682": {
      "url": "https://help.aliyun.com/zh/lingma/billing-description",
      "evidence": "企业标准版（Enterprise） | 149 元 / 席位·月 | 3,000 Credits / 席位·月，可团队共享",
      "checkedAt": "2026-11-30"
    },
    "official-ac3a7a4d730c5363722d": {
      "url": "https://help.aliyun.com/zh/lingma/billing-description",
      "evidence": "企业专属版（Enterprise VPC） | 199 元 / 席位·月 | 3,000 Credits / 席位·月，可团队共享",
      "checkedAt": "2026-11-30"
    },
    "official-e3ff2f874c9d1886b3f8": {
      "url": "https://zenmux.ai/docs/guide/subscription.html",
      "evidence": "Free | $0 | 5 Flows | Basic models | — | ❌ Studio Chat only",
      "checkedAt": "2026-11-30"
    },
    "official-34a4f33af6edeefd52e4": {
      "url": "https://zenmux.ai/docs/guide/subscription.html",
      "evidence": "Starter | $20/mo | 50 Flows | Basic models + limited-time premium models | 4 / month | ✅",
      "checkedAt": "2026-11-30"
    },
    "official-7b3bceca98aba19fd9ce": {
      "url": "https://zenmux.ai/docs/guide/subscription.html",
      "evidence": "Max | $100/mo | 300 Flows | Basic + premium models | 3 / month | ✅",
      "checkedAt": "2026-11-30"
    },
    "official-64528ccd7bacfe401e8b": {
      "url": "https://zenmux.ai/docs/guide/subscription.html",
      "evidence": "Ultra | $200/mo | 800 Flows | All models | 2 / month | ✅",
      "checkedAt": "2026-11-30"
    },
    "official-453348b1cc4d3070fbec": {
      "url": "https://zed.dev/pricing",
      "evidence": "Pro Free Trial $10 per month The next-generation code editor + AI. Supercharge your development. Unlimited edit predictions $5 of tokens included Usage-based billing beyond $5",
      "checkedAt": "2026-11-30"
    },
    "official-6c33ec6bd4afbbb4f0fb": {
      "url": "https://docs.cline.bot/getting-started/clinepass.md",
      "evidence": "ClinePass is a — **\\$9.99/month** — monthly subscription that gives you reliable access to popular open coding models with **2-5x the API rate limits** of standard access",
      "checkedAt": "2026-11-30"
    },
    "official-292666d2bc725e3183d2": {
      "url": "https://docs.augmentcode.com/models/token-based-pricing.md",
      "evidence": "\\$100 / month | \\$100 across LLM tokens, compute, and service fees | Up to 50 — no per-seat charge",
      "checkedAt": "2026-11-30"
    },
    "official-897e7e3e4541d4e4f520": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "KIRO FREE $0 per month 50 credits",
      "checkedAt": "2026-11-30"
    },
    "official-06c454c94c23be0b6c5f": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "KIRO PRO $20 per user / month 1,000 credits",
      "checkedAt": "2026-11-30"
    },
    "official-eccf3de9b81229cf9d30": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "KIRO PRO+ $40 per user / month 2,000 credits",
      "checkedAt": "2026-11-30"
    },
    "official-1f683f8499d54bd541a1": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "KIRO PRO MAX $100 per user / month 5,000 credits",
      "checkedAt": "2026-11-30"
    },
    "official-5d03c8d0985bb17fdce0": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "KIRO POWER $200 per user / month 10,000 credits",
      "checkedAt": "2026-11-30"
    },
    "official-70931ebcdfcc711d954f": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "Credit pooling for teams of 2 or more $20 per seat / month 500 included credits / seat / month $0.04 per additional credit",
      "checkedAt": "2026-11-30"
    },
    "official-c68eeeceb01006635b56": {
      "url": "https://kimchi.dev/pricing",
      "evidence": "Coder For individual developers who want full access. $20 /mo Get Started Everything in Open source , plus: Includes $25 monthly credits Priority request speed 1M context window Max 3 seats Max 1 team",
      "checkedAt": "2026-11-30"
    },
    "official-ea17694d78a2ba65824b": {
      "url": "https://kimchi.dev/pricing",
      "evidence": "Teams For teams collaborating and shipping together. $35 /seat /mo Book a call Everything in Coder , plus: Priority request speed 1M context window Max 25 seats Unlimited teams",
      "checkedAt": "2026-11-30"
    },
    "official-46e9f9e2ee8828809296": {
      "url": "https://kimchi.dev/pricing",
      "evidence": "Code Review AI-powered pull-request review, available as an add-on. Inline findings with severity, a summary and score on every PR - your rules, your model, your budget. GitHub and GitLab: 1-click install Re-reviews on every push Model choice per repo Per-repo instructions and excluded paths Findings count against your budget caps Every event stored for audit $25 /user /mo Request Access Unlimited Repos",
      "checkedAt": "2026-11-30"
    },
    "official-37622cfd273534d33e25": {
      "url": "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
      "evidence": "Copilot Pro | $10 USD | 1,000 | 500 | 1,500",
      "checkedAt": "2026-11-30"
    },
    "official-db317a85d257368b1b5a": {
      "url": "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
      "evidence": "Copilot Pro+ | $39 USD | 3,900 | 3,100 | 7,000",
      "checkedAt": "2026-11-30"
    },
    "official-3c2fb903240cd6bcafe4": {
      "url": "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
      "evidence": "Copilot Max | $100 USD | 10,000 | 10,000 | 20,000",
      "checkedAt": "2026-11-30"
    },
    "official-3f30104186f9e2089b9e": {
      "url": "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
      "evidence": "Copilot Business | $19 USD | 1,900; These licenses contribute credits to a shared pool",
      "checkedAt": "2026-11-30"
    },
    "official-e3442354b10493d8f63f": {
      "url": "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
      "evidence": "Copilot Enterprise | $39 USD | 3,900; These licenses contribute credits to a shared pool",
      "checkedAt": "2026-11-30"
    },
    "official-da2f978979e386fc7c16": {
      "url": "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
      "evidence": "Provides the same feature and model eligibility as Copilot Enterprise, with a $0 seat charge for users with a GitHub Enterprise Cloud license or $10 USD per user per month for Copilot Standalone. Metered usage is billed separately, with no included allowance.",
      "checkedAt": "2026-11-30"
    },
    "official-96d3c42c2e93b3b6dd5d": {
      "url": "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
      "evidence": "Provides the same feature and model eligibility as Copilot Enterprise, with a $0 seat charge for users with a GitHub Enterprise Cloud license or $10 USD per user per month for Copilot Standalone. Metered usage is billed separately, with no included allowance.",
      "checkedAt": "2026-11-30"
    },
    "official-8c1f0684b2ed29b2d584": {
      "url": "https://docs.z.ai/devpack/overview.md",
      "evidence": "Lite | 2,000 | 10,000; 95%, GLM-5.4, 72–146 M tokens/week",
      "checkedAt": "2026-11-30"
    },
    "official-29c455fc6474f0655bc1": {
      "url": "https://docs.z.ai/devpack/overview.md",
      "evidence": "Pro | 12,000 | 60,000; 95%, GLM-5.4, 440–870 M tokens/week",
      "checkedAt": "2026-11-30"
    },
    "official-ebf99e219f1350ca2e08": {
      "url": "https://docs.z.ai/devpack/overview.md",
      "evidence": "Max | 28,000 | 140,000; 95%, GLM-5.4, 1,014–2,028 M tokens/week",
      "checkedAt": "2026-11-30"
    },
    "official-babfb6abb9f9508f643a": {
      "url": "https://docs.bigmodel.cn/cn/coding-plan/overview.md",
      "evidence": "Lite 套餐 | 2,000 | 10,000; 95%, GLM-5.4, 0.72～1.46 亿 tokens/week",
      "checkedAt": "2026-11-30"
    },
    "official-e7c1a0447ca0c850238b": {
      "url": "https://docs.bigmodel.cn/cn/coding-plan/overview.md",
      "evidence": "Pro 套餐 | 12,000 | 60,000; 95%, GLM-5.4, 4.4～8.70 亿 tokens/week",
      "checkedAt": "2026-11-30"
    },
    "official-2884ac1881dfcf4ced25": {
      "url": "https://docs.bigmodel.cn/cn/coding-plan/overview.md",
      "evidence": "Max 套餐 | 28,000 | 140,000; 95%, GLM-5.4, 10.14～20.28 亿 tokens/week",
      "checkedAt": "2026-11-30"
    },
    "official-8eb5aa055006cea8c649": {
      "url": "https://docs.bigmodel.cn/cn/coding-plan/team.md",
      "evidence": "团队标准版 | 15,000 | 66,000; 95% | GLM-5.4 | 4.79～9.57 | 11.24～22.46",
      "checkedAt": "2026-11-30"
    },
    "official-5eea70979042a26f71af": {
      "url": "https://learn.chatgpt.com/docs/pricing.md",
      "evidence": "name=\"Plus\"\n        subtitle=\"Power a few focused coding sessions each week.\"\n        price=\"$20\"\n        interval=\"/month\"; GPT-6.2 Astra 6-50, GPT-6.2 Sol 17-180, GPT-6 Astra 5-45, GPT-6.1 Sol 15-160, GPT-6.1 Terra 35-285, GPT-6 Sol 15-150, GPT-6 Luna 350-3,000",
      "checkedAt": "2026-11-30"
    },
    "official-7ad2bf86f5b40a384db3": {
      "url": "https://learn.chatgpt.com/docs/pricing.md",
      "evidence": "USD 25/user/month billed monthly; GPT-6.2 Astra 6-50, GPT-6.2 Sol 17-180, GPT-6 Astra 5-45, GPT-6.1 Sol 15-160, GPT-6.1 Terra 35-285, GPT-6 Sol 15-150, GPT-6 Luna 350-3,000",
      "checkedAt": "2026-11-30"
    },
    "official-aca443ad290c7503c99a": {
      "url": "https://learn.chatgpt.com/docs/pricing.md",
      "evidence": "Plans at $100, $200, or $500 USD per month; Pro plans currently have no five-hour limit.",
      "checkedAt": "2026-11-30"
    },
    "official-12ed40273cfa7bc7144c": {
      "url": "https://learn.chatgpt.com/docs/pricing.md",
      "evidence": "Plans at $100, $200, or $500 USD per month; Pro plans currently have no five-hour limit.",
      "checkedAt": "2026-11-30"
    },
    "official-579980245348ebf82530": {
      "url": "https://learn.chatgpt.com/docs/pricing.md",
      "evidence": "Plans at $100, $200, or $500 USD per month; Pro plans currently have no five-hour limit.",
      "checkedAt": "2026-11-30"
    },
    "official-e728a262a5797d6dec1a": {
      "url": "https://dev.meta.ai/docs/muse-code/subscriptions",
      "evidence": "Everyday Usage Access to Muse Ember, Muse Spark, Muse Wonder and Muse Image Send 10-50 prompts every 5 hours; Your plan has a five-hour allowance and a weekly allowance. Both limits apply, separately from your monthly billing cycle.",
      "checkedAt": "2026-11-30"
    },
    "official-3a25a6caece211bd2fd6": {
      "url": "https://dev.meta.ai/docs/muse-code/subscriptions",
      "evidence": "High Usage Everything from the Everyday Usage plan 5x more usage than the Everyday Usage plan; Your plan has a five-hour allowance and a weekly allowance. Both limits apply, separately from your monthly billing cycle.",
      "checkedAt": "2026-11-30"
    },
    "official-fbb26552d5b8632330c9": {
      "url": "https://dev.meta.ai/docs/muse-code/subscriptions",
      "evidence": "Power Usage Everything from the High Usage plan Access to Muse Wonder Full, the higher-capability variant of Muse Wonder 20x more usage than the Everyday Usage plan; Your plan has a five-hour allowance and a weekly allowance. Both limits apply, separately from your monthly billing cycle.",
      "checkedAt": "2026-11-30"
    },
    "official-4bf7f2c05fefb61cac1c": {
      "url": "https://dev.meta.ai/docs/muse-code/subscriptions",
      "evidence": "Maximum Usage Everything from the Power Usage plan 80x more usage than the Everyday Usage plan; Your plan has a five-hour allowance and a weekly allowance. Both limits apply, separately from your monthly billing cycle.",
      "checkedAt": "2026-11-30"
    },
    "official-ac45c7dc75535125307a": {
      "url": "https://raw.githubusercontent.com/CodebuffAI/freebuff/main/README.md",
      "evidence": "The free limited-access allowance is 5 hours a day, or 4 on a VPN or proxy; 1 hour = 5 Freebucks",
      "checkedAt": "2026-11-30"
    },
    "official-35668c37399c2b082f94": {
      "url": "https://ampcode.com/pricing",
      "evidence": "Individual $20 ∕ mo. Megawatt Gigawatt All product features, and: 45,000 minutes of Amp-hosted orbs",
      "checkedAt": "2026-11-30"
    },
    "opencode-official-dddf75dd37e367b5": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "Go $10/month；Go Plus $40/month；Go Teams $20/member/month, 2-member minimum。付费模型共享每个付费周期的额度，5 小时 20%，每周 50%。",
      "checkedAt": "2026-11-30"
    },
    "opencode-official-e91bff38d374c47d": {
      "url": "https://opencode.ai/inference/go/v1/models",
      "evidence": "go monthly_usage：GLM-5.3 $200、GLM-5.3 Flash $60、DeepSeek V4.1 Flash $100、Kimi K3 $15；go-plus monthly_usage：GLM-5.3 $400、GLM-5.3 Flash $180、DeepSeek V4.1 Flash $200、Kimi K3 $60；go-teams monthly_usage：GLM-5.3 $205、GLM-5.3 Flash $65、DeepSeek V4.1 Flash $105、Kimi K3 $20",
      "checkedAt": "2026-11-30"
    },
    "review-11412b17c6ea20c1c7": {
      "url": "https://platform.claude.com/docs/en/about-claude/pricing.md",
      "evidence": "Claude Fable 5.2 | $8 / MTok | $10 / MTok | $16 / MTok | $0.20 / MTok<sup>1</sup> | $40 / MTok",
      "checkedAt": "2026-11-30"
    },
    "review-53f9ce89112afd814a": {
      "url": "https://platform.claude.com/docs/en/about-claude/pricing.md",
      "evidence": "Claude Mythos 5.2 | $8 / MTok | $10 / MTok | $16 / MTok | $0.20 / MTok<sup>1</sup> | $40 / MTok",
      "checkedAt": "2026-11-30"
    },
    "review-81f4fb04c3f8b90596": {
      "url": "https://developers.openai.com/api/docs/pricing.md",
      "evidence": "Standard, short context, USD/1M tokens: gpt-6.2-astra | $8.00 | $40.00 | $0.40",
      "checkedAt": "2026-11-30"
    },
    "review-54425edc107e6b6a23": {
      "url": "https://developers.openai.com/api/docs/pricing.md",
      "evidence": "Standard, short context, USD/1M tokens: gpt-6.2-sol | $2.00 | $10.00 | $0.10",
      "checkedAt": "2026-11-30"
    },
    "review-ffccbac4d80dfb286c": {
      "url": "https://developers.openai.com/api/docs/pricing.md",
      "evidence": "Standard, short context, USD/1M tokens: gpt-6.1-terra | $1.00 | $5.00 | $0.05",
      "checkedAt": "2026-11-30"
    },
    "review-b02b4c0320e552a8dd": {
      "url": "https://aistudio.google.com/docs/pricing.md",
      "evidence": "Gemini 4 Carbon Standard, paid USD/1M: $2.00 through November 30, 2026.   \n  $4.00 starting December 1, 2026. | $10.00 through November 30, 2026.   \n  $20.00 starting December 1, 2026. | $0.10 through November 30, 2026.   \n  $0.20 starting December 1, 2026.",
      "checkedAt": "2026-11-30"
    },
    "review-ab8678bcdb846df209": {
      "url": "https://aistudio.google.com/docs/pricing.md",
      "evidence": "Gemini 4 Hydrogen Standard, paid USD/1M: $1.50 | $7.50 | $0.075",
      "checkedAt": "2026-11-30"
    },
    "review-51fce98b871891c8fd": {
      "url": "https://aistudio.google.com/docs/pricing.md",
      "evidence": "Gemini 4 Neon Standard, paid USD/1M: $3.00 | $15.00 | $0.15",
      "checkedAt": "2026-11-30"
    },
    "review-4e2769ce582a7e788b": {
      "url": "https://aistudio.google.com/docs/pricing.md",
      "evidence": "Gemini 4 Argon Standard, paid USD/1M: $2.00 through November 30, 2026.   \n  $4.00 starting December 1, 2026. | $10.00 through November 30, 2026.   \n  $20.00 starting December 1, 2026. | $0.10 through November 30, 2026.   \n  $0.20 starting December 1, 2026.",
      "checkedAt": "2026-11-30"
    },
    "review-5609a891ebe5b411ff": {
      "url": "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md",
      "evidence": "官方停售通知、在订用户续费及 iOS 例外；旧 Token Plan → M Plan 升级矩阵、文本与图像支持表。",
      "checkedAt": "2026-11-30"
    },
    "review-f5f6d0b4f21f5cbdb6": {
      "url": "https://docs.volcengine.com/docs/ark/coding-plan-personal-universal-promotion?lang=zh",
      "evidence": "个人套餐活动的 Lite/Pro 原价分别为 40/200 元，首两月折扣价 9.9/49.9 元，活动期 2026-06-08 至 11-08。",
      "checkedAt": "2026-11-30"
    },
    "review-f07933c981059ed568": {
      "url": "https://docs.z.ai/devpack/overview.md",
      "evidence": "Z.ai 套餐概览 Supported Models 列出 GLM-5.4、GLM-5.3 和 GLM-5.3-Flash。",
      "checkedAt": "2026-11-30"
    },
    "review-f9de5f56896e422cac": {
      "url": "https://docs.bigmodel.cn/cn/coding-plan/overview.md",
      "evidence": "国内官网套餐的可用模型及积分表包含 GLM-5.4、GLM-5.3、GLM-5.3-Flash。",
      "checkedAt": "2026-11-30"
    },
    "review-18d8795ec254ec675c": {
      "url": "https://docs.bigmodel.cn/cn/coding-plan/team.md",
      "evidence": "国内官网套餐的可用模型及积分表包含 GLM-5.4、GLM-5.3、GLM-5.3-Flash。",
      "checkedAt": "2026-11-30"
    },
    "review-ff45955c560d0d3547": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "KIRO FREE 的模型范围是开放权重模型和 Claude Sonnet 4.5。",
      "checkedAt": "2026-11-30"
    },
    "review-e85bd0db503583f651": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "付费模型选择器列出 GPT-5.6 三个变体、Claude、Grok 和开放权重模型。",
      "checkedAt": "2026-11-30"
    },
    "review-df105ef21018f0bad6": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "首次从 Free 升级到 Pro 当月剩余时间免费，500 个试用积分有效期 12 个月。",
      "checkedAt": "2026-11-30"
    },
    "review-9921658afc9e5a51c1": {
      "url": "https://docs.kimchi.dev/docs/model-apis-pricing",
      "evidence": "托管模型列表给出三个模型的退役日期及替代模型。",
      "checkedAt": "2026-11-30"
    },
    "review-7619accd15b8a597fd": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "Go 的订阅余额、Extra Usage 和模型隐私表分别给出支付范围、Gemini 保留期及 Muse Spark Contributor 资格。",
      "checkedAt": "2026-11-30"
    },
    "review-414915203d09ce41a9": {
      "url": "https://dev.meta.ai/docs/muse-code/subscriptions",
      "evidence": "Everyday 模型清单和按档继承关系；Power 与 Maximum 可用 Muse Wonder Full。",
      "checkedAt": "2026-11-30"
    },
    "review-60299d2c99f646a865": {
      "url": "https://raw.githubusercontent.com/CodebuffAI/freebuff/main/README.md",
      "evidence": "官方模型表分别列出实验模型、Flash Fast、GPT-6 Luna 和 Muse Spark 1.3 的访问资格。",
      "checkedAt": "2026-11-30"
    },
    "review-0829a8934d969179ba": {
      "url": "https://ampcode.com/docs/model-selector",
      "evidence": "Amp 的模型选择器说明及当前 Staff Pick。",
      "checkedAt": "2026-11-30"
    },
    "review-073e64b16f601bbe99": {
      "url": "https://one.google.com/about/google-ai-plans/?hl=en_US",
      "evidence": "美国 Google One，AI Plus 卡片的 Gemini 应用内权益。",
      "checkedAt": "2026-11-30"
    },
    "review-260383d8e14894c312": {
      "url": "https://one.google.com/about/google-ai-plans/?hl=en_US",
      "evidence": "美国 Google One，AI Pro 卡片的 Gemini app 和 AI Mode in Search 权益。",
      "checkedAt": "2026-11-30"
    },
    "review-4fa62952336e3829b1": {
      "url": "https://one.google.com/about/google-ai-plans/?hl=en_US",
      "evidence": "美国 Google One，AI Ultra 的 Carbon 访问范围。未拆分推断不同 Ultra 档的 Colab 额度。",
      "checkedAt": "2026-11-30"
    },
    "review-05acf220c53fc58a99": {
      "url": "https://learn.chatgpt.com/docs/pricing.md",
      "evidence": "Codex 定价页的按模型用量表与付费档说明。",
      "checkedAt": "2026-11-30"
    },
    "review-70c20e7fe066e0602f": {
      "url": "https://learn.chatgpt.com/docs/agent-configuration/speed.md",
      "evidence": "Pro $500 两个模型均可用 Ultrafast，先扣套餐额度。",
      "checkedAt": "2026-11-30"
    },
    "review-b18899b8337e31d67f": {
      "url": "https://learn.chatgpt.com/docs/agent-configuration/speed.md",
      "evidence": "Enterprise 和 Edu 的 Ultrafast 资格由工作区权限控制。",
      "checkedAt": "2026-11-30"
    },
    "review-9f2f38f427203e023c": {
      "url": "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
      "evidence": "Copilot Pro 的当前可用模型表，按 Included 列读取。",
      "checkedAt": "2026-11-30"
    },
    "review-c5de7025d486fd4f70": {
      "url": "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
      "evidence": "Copilot Pro+ 的当前可用模型表，按 Included 列读取。",
      "checkedAt": "2026-11-30"
    },
    "review-dc327c175009c5192e": {
      "url": "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
      "evidence": "Copilot Max 的当前可用模型表，按 Included 列读取。",
      "checkedAt": "2026-11-30"
    },
    "review-0b4bde3921c54d4b1e": {
      "url": "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
      "evidence": "Copilot Business 的当前可用模型表，按 Included 列读取。",
      "checkedAt": "2026-11-30"
    },
    "review-4167b63349f5ed78ce": {
      "url": "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
      "evidence": "Copilot Enterprise and Copilot access 的当前可用模型表，按 Included 列读取。",
      "checkedAt": "2026-11-30"
    },
    "review-c53c0e8d0f5a013643": {
      "url": "https://learn.chatgpt.com/docs/whats-new/gpt-62-astra-sol",
      "evidence": "GPT-6.2 发布说明，Pro $200 仅 Sol 可用 Ultrafast，Pro $500 可用两个模型。",
      "checkedAt": "2026-11-30"
    },
    "review-233601abf142b200f1": {
      "url": "https://one.google.com/about/google-ai-plans/?hl=en_US",
      "evidence": "Ultra 的应用/搜索 Carbon、AI Studio/Antigravity Neon。Project Genie 见官网 Ultra 权益，5x 和 20x 的细分未据此推断。",
      "checkedAt": "2026-11-30"
    },
    "review-aa12eeb2bbc0b9d30c": {
      "url": "https://one.google.com/about/google-ai-plans/?hl=en_US",
      "evidence": "Ultra 权益中列有 Project Genie，沿用既有 20x 记录。",
      "checkedAt": "2026-11-30"
    },
    "review-d99aae8cf67403a81d": {
      "url": "https://one.google.com/about/google-ai-plans/?hl=en_US",
      "evidence": "AI Pro 官网权益明确列出 Neon 在 Gemini、Antigravity 和 AI Studio 中的访问资格。",
      "checkedAt": "2026-11-30"
    },
    "review-9108d4f997fec33ff4": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "Validated clients 表及会话标识和版本要求。",
      "checkedAt": "2026-11-30"
    },
    "review-5b7b4e8a60ae04de62": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "订阅余额重试、截至 11 月 30 日的 Argon 优惠与模型隐私表。",
      "checkedAt": "2026-11-30"
    },
    "review-8b79518575f5e12de8": {
      "url": "https://github.blog/changelog/2026-11-25-copilot-code-review-billing-will-default-to-the-organization/",
      "evidence": "GitHub 变更公告指明 Business 和 Enterprise、未保存选择的付费席位及生效日期。",
      "checkedAt": "2026-11-30"
    },
    "review-e4dca4e101c8257dc3": {
      "url": "https://ampcode.com/pricing",
      "evidence": "Amp Education Discount FAQ 列出学生和教师的 Megawatt 价格。",
      "checkedAt": "2026-11-30"
    },
    "review-0ed8eda9204fd4e165": {
      "url": "https://docs.kimchi.dev/docs/model-apis-pricing",
      "evidence": "Kimchi 模型目录区分托管模型与外部提供商；外部每百万输入、缓存输入、输出分别加收 $0.20、$0.02、$0.30。",
      "checkedAt": "2026-11-30"
    },
    "review-1ab1269053d500c7eb": {
      "url": "https://docs.z.ai/devpack/overview.md",
      "evidence": "各自地区的套餐概览中列明 Flash 限时抵扣的起止日和减半规则。",
      "checkedAt": "2026-11-30"
    },
    "review-3e64a9d6581a2ea033": {
      "url": "https://docs.bigmodel.cn/cn/coding-plan/overview.md",
      "evidence": "各自地区的套餐概览中列明 Flash 限时抵扣的起止日和减半规则。",
      "checkedAt": "2026-11-30"
    },
    "official-a7ee867e07e3995c53e6": {
      "url": "https://cloud.tencent.com/document/product/1823/130092",
      "evidence": "Lite | 40元/月 | 每 5 小时：最多约 1,200 次请求 每周：最多约 9,000 次请求 每订阅月：最多约 18,000 次请求",
      "checkedAt": "2026-11-30"
    },
    "official-c274e2bcc1b8855bdaea": {
      "url": "https://cloud.tencent.com/document/product/1823/130092",
      "evidence": "Pro | 200元/月 | 每 5 小时：最多约 6,000 次请求 每周：最多约 45,000 次请求 每订阅月：最多约 90,000 次请求",
      "checkedAt": "2026-11-30"
    },
    "official-5f5406a4369bb1e94571": {
      "url": "https://aws.amazon.com/q/developer/pricing/",
      "evidence": "Amazon Q Developer offers two pricing tiers. Free Tier: Advanced capabilities at zero cost Pro Tier: Expanded limits $19/mo. per user; Included agentic requests (Q&A chat, agentic coding) 50 agentic requests per month Included (with limits) Amazon Q Developer transformation capability for Java upgrades * 1,000 lines of code per month 4,000 lines of code per month per user pooled at account level",
      "checkedAt": "2026-11-30"
    },
    "google-consumer-code-assist-retirement-20261130": {
      "url": "https://developers.google.com/gemini-code-assist/docs/deprecations/code-assist-individuals",
      "evidence": "2026-06-18 起，个人免费档与 Google AI Pro/Ultra 的订阅登录不再为 Code Assist IDE 和 Gemini CLI 提供额度。官方迁移入口为 Antigravity。",
      "checkedAt": "2026-11-30"
    },
    "google-code-assist-subscription-sunset-20261130": {
      "url": "https://docs.cloud.google.com/gemini/docs/codeassist/sunset",
      "evidence": "Standard/Enterprise 自 2026-10-09 停售。既有合同可继续使用，年付及月付自动续订截止日分别为 2027-01-31、2027-12-31。现有支持限 Gemini 3.x。",
      "checkedAt": "2026-11-30"
    },
    "gemini-api-pricing-20261201": {
      "url": "https://aistudio.google.com/docs/pricing.md",
      "evidence": "2026-12-01 读取官方定价 Markdown。Gemini 4 Argon 与 Gemini 4 Carbon 的 Standard 付费档均为：输入 $2.00 through November 30, 2026 / $4.00 starting December 1, 2026；输出 $10.00 through November 30, 2026 / $20.00 starting December 1, 2026；缓存 $0.10 through November 30, 2026 / $0.20 starting December 1, 2026。Batch 与 Flex 自 12 月 1 日起 $2 / $10 / $0.10，Priority 为 $7.20 / $36 / $0.36。免费层 Not available。页面仍并列写出两段日期，未改写成单一现价。",
      "checkedAt": "2026-12-01"
    },
    "github-copilot-opus48-fast-20261130": {
      "url": "https://github.blog/changelog/2026-11-30-claude-opus-4-8-fast-deprecated-on-november-30-2026",
      "evidence": "GitHub 更新日志 2026-11-30：As of today, November 30, 2026, we have deprecated Claude Opus 4.8 (fast) across all GitHub Copilot experiences。Claude Opus 4.8 (fast) is no longer available in the Copilot model picker。建议替代为 Latest Claude Opus model。未写月费变化。",
      "checkedAt": "2026-12-01"
    },
    "opencode-go-argon-20261201": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "2026-12-01 读取官方 Go 文档：Gemini 4 Argon: The 50% discount applies through November 30, 2026。模型接口 https://opencode.ai/inference/go/v1/models 的 gemini-4-argon monthly_usage 仍为 go 30、go-plus 120、go-teams 35。月费仍为 Go 10、Go Plus 40、Go Teams 20 美元。未公布折扣结束后的单独上限。",
      "checkedAt": "2026-12-01"
    },
    "opencode-go-models-20261201": {
      "url": "https://opencode.ai/inference/go/v1/models",
      "evidence": "gemini-4-argon monthly_usage：go 30、go-plus 120、go-teams 35。glm-5.3 为 200/400/205，glm-5.3-flash 为 60/180/65，deepseek-v4.1-flash 为 100/200/105，kimi-k3 为 15/60/20。",
      "checkedAt": "2026-12-01"
    },
    "official-opencode-go-20261202": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "2026-12-02 打开 Go 文档：Go $10/月、Go Plus $40/月、Go Teams $20/成员/月且至少 2 人。2 席最低 $40/月已包含下一位加入的成员，该席不另收费；其后中途加入收 $20 并获得完整月度额度。Gemini 4 Argon 仍写五折适用于 2026-11-30 之前。Beam Contributor 免费且需允许训练，中国大陆及港澳等地区不可用。Iceman Contributor Free 为限时免费，需允许把提示和补全用于改进模型。",
      "checkedAt": "2026-12-02"
    },
    "official-opencode-models-20261202": {
      "url": "https://opencode.ai/inference/go/v1/models",
      "evidence": "2026-12-02 模型接口：gemini-4-argon 的 cost 为输入 $4、缓存读取 $0.20、输出 $20；go.monthly_usage 仍为 go 30、go-plus 120、go-teams 35。GLM-5.3 为 200/400/205，DeepSeek V4.1 Flash 为 100/200/105，Kimi K3 为 15/60/20。",
      "checkedAt": "2026-12-02"
    },
    "official-grok-build-20261130": {
      "url": "https://grok.com/news/cursor-is-now-grok-build",
      "evidence": "公告日期 2026-11-30：Cursor 桌面应用改称 Grok Build，原 Grok Build 终端成为配套 TUI。核心 IDE、会话和第三方模型体验不变。2026-12-07 起外部应用的 @Cursor 改为 @Build，调用 agent 的命令行和 API 自动化继续有效。公告未给出新的订阅价格。",
      "checkedAt": "2026-12-02"
    },
    "official-grok-pricing-20261202": {
      "url": "https://grok.com/pricing",
      "evidence": "2026-12-02 cursor.com/pricing 跳转到 grok.com/pricing。个人档仍为 Free $0、Plus $8、Premium $30、Super $100、Ultra $200，均为每月。页面写第三方模型在 Grok Build 中另计，未列出新的月费。",
      "checkedAt": "2026-12-02"
    },
    "official-x-subscription-docs-20261202": {
      "url": "https://docs.grok.com/x-subscription/pricing",
      "evidence": "2026-12-02 docs.x.ai/x-subscription/pricing 跳转到该页。标价仍为 Free $0、Plus $8/月或 $80/年、Premium $30/月或 $300/年、Super $100/月或 $1000/年、Ultra $200/月或 $2000/年。团队席位仍为 $30/$100/$200。页面最后更新仍为 October 11, 2026，正文仍写 Cursor。",
      "checkedAt": "2026-12-02"
    },
    "official-kiro-pricing-20261202": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "2026-12-02 定价页：Free $0/50 credits，Pro $20/1000，Pro+ $40/2000，Pro Max $100/5000，Power $200/10000，均为每用户每月。团队汇池 $20/席、每席 500 credits，至少 2 席，加购 $0.04/credit。GovCloud（US）约高 20% 且无免费档。可购买账单地址包含 China。Kiro Web 对 Pro 及以上使用同一套 credits。OpenClaw 等把请求转到原生界面之外的第三方 harness 不被允许。加购包 $5（125 credits）至 $100，12 个月有效。",
      "checkedAt": "2026-12-02"
    },
    "official-freebuff-readme-20261202": {
      "url": "https://raw.githubusercontent.com/CodebuffAI/freebuff/main/README.md",
      "evidence": "2026-12-02 README：有限访问每日 5 小时，VPN 或代理 4 小时，1 小时 = 5 Freebucks。实验模型 Beam 1.0、Glyph Cluster、Nemotron 3.5 Lightning 不扣小时。付费档另列 GPT-6 Luna、Muse Spark 1.3、Muse Ember、Claude Haiku 5.5 与 GPT-6.1 Terra，但未公布金额。已移除 GLM 5.3 Flash、MiMo 2.6 Pro、GPT-6.1 Sol、Gemini 4 Argon、Gemini 3.8 Flash 与 MiMo v2.6 Flash Fast。",
      "checkedAt": "2026-12-02"
    },
    "official-freebuff-home-20261202": {
      "url": "https://freebuff.com/",
      "evidence": "2026-12-02 首页仍写 100% free coding agent 与 Unlimited usage, funded by ads，没有列出付费档价格。",
      "checkedAt": "2026-12-02"
    },
    "official-copilot-jetbrains-20261130": {
      "url": "https://github.blog/changelog/2026-11-30-automation-and-more-in-github-copilot-for-jetbrains",
      "evidence": "2026-11-30 更新日志：JetBrains 插件不再支持 IDE 2025.2，需 2025.3 或以上才能继续收到 Copilot 更新。同页还有自动化任务预览，以及可在 Copilot agent 中配置 Microsoft Foundry 和 Azure OpenAI 模型。未写月费或额度变化。"
    },
    "official-kiro-clients-20261202": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "2026-12-02 定价页写明订阅可用于 Kiro IDE、CLI、Web、iOS 与 Android、Crew、ACP IDE，以及软件开发自动化。把请求转到 Kiro 原生界面之外的第三方 harness（例如 OpenClaw）不被允许。Kiro Web 对 Pro 及以上使用同一套 credits，不另收费。",
      "checkedAt": "2026-12-02"
    },
    "official-opencode-models-20261203": {
      "url": "https://opencode.ai/inference/go/v1/models",
      "evidence": "2026-12-03 模型接口：gemini-4-argon 的 cost 仍为输入 $4、缓存读取 $0.20、输出 $20；go.monthly_usage 为 go 15、go-plus 60、go-teams 20。glm-5.3 仍为 200/400/205，glm-5.3-flash 仍为 60/180/65，deepseek-v4.1-flash 仍为 100/200/105，kimi-k3 仍为 15/60/20。",
      "checkedAt": "2026-12-03"
    },
    "official-opencode-go-20261203": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "2026-12-03 Go 文档价格表仍为 Go $10/月、Go Plus $40/月、Go Teams $20/成员/月且至少 2 人。Gemini 4 Argon 仍写五折适用于 2026-11-30 之前，没有写出其后的月度上限。",
      "checkedAt": "2026-12-03"
    },
    "official-kimchi-models-20261203": {
      "url": "https://docs.kimchi.dev/docs/model-apis-pricing",
      "evidence": "2026-12-03 价目表不再列出 deepseek-v4.1-flash，也没有它的停服提示。deepseek-v4.1-flash-1017 为输入 $0.30、缓存 $0.006、输出 $1.20。kimi-k3 与 minimax-m3 仍写 2026-12-17 停服。新增 deepseek-v4-flash-0731 $0.14/$0.07/$0.28、glm-5.3-flash $0.15/$0.03/$0.50、gemma-4-31b $0.09/$0.05/$0.34、ergo-1.0 $1.00/$0.03/$3.00。外部转发费仍为 $0.20/$0.02/$0.30。",
      "checkedAt": "2026-12-03"
    },
    "official-kimchi-pricing-20261203": {
      "url": "https://kimchi.dev/pricing",
      "evidence": "2026-12-03 定价页：Coder $20/月含 $25 credits，Teams $35/席/月，Code Review $25/用户/月。Workspaces 附加项没有公开金额。",
      "checkedAt": "2026-12-03"
    },
    "official-opencode-go-20261204": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "2026-12-04 打开 Go 文档：Go $10/月、Go Plus $40/月、Go Teams $20/成员/月且至少 2 人。2 席最低 $40/月已包含下一位成员。Gemini 4 Argon 仍写五折适用于 2026-11-30 之前，没有写出其后上限。文档举例提到 $15 与 $60 的月度上限，但没有点名型号。已验证客户端新增 MiMo Code（v0.1.16 起发送会话标识）。",
      "checkedAt": "2026-12-04"
    },
    "official-opencode-models-20261204": {
      "url": "https://opencode.ai/inference/go/v1/models",
      "evidence": "2026-12-04 模型接口：gemini-4-argon 的 cost 仍为输入 $4、缓存读取 $0.20、输出 $20，monthly_usage 为 go 15、go-plus 60、go-teams 20。同日新增 glm-5.4（发布日 2026-12-03，输入 $1.40、缓存 $0.26、输出 $4.40，月度上限 15/60/20）与 minimax-m4（发布日 2026-12-03，输入 $0.80、缓存 $0.05、输出 $3.10，月度上限 15/60/20）。GLM-5.3 仍为 200/400/205，GLM-5.3 Flash 仍为 60/180/65，DeepSeek V4.1 Flash 仍为 100/200/105，Kimi K3 仍为 15/60/20。",
      "checkedAt": "2026-12-04"
    },
    "official-kimchi-models-20261204": {
      "url": "https://docs.kimchi.dev/docs/model-apis-pricing",
      "evidence": "2026-12-04 价目表不再列出 deepseek-v4.1-flash。deepseek-v4.1-flash-1017 为输入 $0.30、缓存 $0.006、输出 $1.20。kimi-k3 与 minimax-m3 仍写 2026-12-17 停服，替代为 kimi-k3.1-pro 与 minimax-m3.1-flash。价目另有 deepseek-v4-flash-0731（$0.14 / $0.07 / $0.28）、glm-5.3（$1.40 / $0.14 / $4.40）、glm-5.3-flash（$0.15 / $0.03 / $0.50）、gemma-4-31b（$0.09 / $0.05 / $0.34）、ergo-1.0（$1.00 / $0.03 / $3.00）。外部转发费仍为输入 $0.20、缓存 $0.02、输出 $0.30。",
      "checkedAt": "2026-12-04"
    },
    "official-kimchi-pricing-20261204": {
      "url": "https://kimchi.dev/pricing",
      "evidence": "2026-12-04 定价页：Coder $20/月且含 $25 monthly credits，Teams $35/席/月、最多 25 席。Enterprise 为 Custom。",
      "checkedAt": "2026-12-04"
    },
    "official-minimax-notice-20261204": {
      "url": "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md",
      "evidence": "2026-12-04 停售通知：M Plan 的订阅价格与语言模型使用额度保持不变，但没有逐档写出人民币月费。对照表写 Token Plan 支持语言模型 M4 与 M3.1 Flash、图片 H3 Image，不含 H3 视频。M Plan 栏写 M4 在所有档位可用且不消耗 5 小时额度。已购 Token Plan 可继续使用最新模型。Plus 可升级到 Go、Explore、Build、Scale，页面没有把某一档写成与 ¥49、¥119 或 ¥469 一一对应。",
      "checkedAt": "2026-12-04"
    },
    "official-minimax-mplan-20261204": {
      "url": "https://platform.minimax.cn/docs/m-plan/intro.md",
      "evidence": "2026-12-04 M Plan 概览：Go、Explore、Build、Scale 的语言模型均为 M4 与 M3.1 Flash。相对用量约为 Go 的 3 倍、12 倍、33 倍。Scale 只受周额度限制。Go、Explore、Build 中 M4、图片和视频只消耗周额度。页面没有人民币或美元月费。",
      "checkedAt": "2026-12-04"
    },
    "official-autoclaw-weekly-20261204": {
      "url": "https://autoclaw.z.ai/en/blog/model/GLM-5.4/",
      "evidence": "12 月 3 日更新的博文限定在 AutoClaw 中使用有每周额度的 GLM Coding Plan，GLM-5.4 额度为 GLM-5.3 的 1.5 倍。未公布新月费。",
      "checkedAt": "2026-12-04"
    },
    "official-freebuff-plans-20261205": {
      "url": "https://freebuff.com/plans",
      "evidence": "2026-12-05 静态定价页：Free $0，每日补充 30 小时，卡片写只用 DeepSeek V4.1 Flash 为 15 小时或 Flash Fast 为 10 小时。Starter 每月 $8 或每年 $75，每日 50 小时加 30 小时月度赠送；卡片写 Flash 25 小时或 Fast 16 小时，默认展开的模型表写 Fast 17 小时。Plus 每月 $25 或每年 $235，每日 80 小时加 50 小时月度赠送，卡片写 Flash 40 小时或 Fast 26 小时。Pro 每月 $60 或每年 $560，每日 130 小时加 100 小时月度赠送，卡片写 Flash 65 小时或 Fast 43 小时。页内写促销价是临时的、价格可能变化，展示额度针对完整访问。有限访问下 Muse Spark 1.3 与 GPT-6.1 Terra 需要 Pro。Plus 与 Pro 的逐模型小时表要切换按钮，静态页未展开。",
      "checkedAt": "2026-12-05"
    },
    "official-freebuff-readme-20261205": {
      "url": "https://raw.githubusercontent.com/CodebuffAI/freebuff/main/README.md",
      "evidence": "2026-12-05 README 不再写每日 5 小时、VPN 4 小时或 1 小时 = 5 Freebucks。主目录为 DeepSeek V4.1 Flash、Flash Fast、Flash Efficient，Solar Pro 4、Solar Mini 4.5，以及 Beam 1.0、Glyph Cluster、Nemotron 3.5 Lightning。GPT-6 Luna、Muse Spark 1.3、Muse Ember、Claude Haiku 5.5 与 GPT-6.1 Terra 写成可选付费档。正文写完全免费、没有月度上限，其他地区或 VPN 为有限模式，但没有写出有限模式的小时数。",
      "checkedAt": "2026-12-05"
    },
    "official-freebuff-home-20261205": {
      "url": "https://freebuff.com/",
      "evidence": "2026-12-05 首页仍写 Unlimited usage, funded by ads，没有列出付费档金额。",
      "checkedAt": "2026-12-05"
    },
    "official-minimax-token-notice-20261205": {
      "url": "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md",
      "evidence": "2026-12-05 停售说明：Token Plan 支持语言模型 M4 与 M3.1 Flash、图片 H3 Image，不含 H3 视频。升级目标为 Plus → Go、Explore、Build、Scale；Max → Explore、Build、Scale；Ultra → Build、Scale。月费未在该页改写。M Plan 各档人民币月费仍未逐档标出。",
      "checkedAt": "2026-12-05"
    },
    "official-amp-pricing-20261206": {
      "url": "https://ampcode.com/pricing",
      "evidence": "2026-12-06 静态定价页：Individual 为 $20/月，默认展开的 Megawatt 卡片写 $20 of Amp credits each month 与 45,000 Orb minutes each month。学生与教师仍为 Megawatt $10/月。问答写 Megawatt includes $20 of credits each month and Gigawatt includes $200；Gigawatt 标签未展开，静态正文没有月费和 orb 分钟。",
      "checkedAt": "2026-12-06"
    },
    "official-kimchi-models-20261206": {
      "url": "https://docs.kimchi.dev/docs/model-apis-pricing",
      "evidence": "2026-12-06 价目表新增 kimi-k3.1-pro 输入 $2.00、缓存 $0.20、输出 $10.00；minimax-m3.1-flash 输入 $0.15、缓存 $0.015、输出 $0.60；muse-spark-open-fp4 输入 $1.25、缓存 $0.15、输出 $4.25（每百万 tokens）。kimi-k3 与 minimax-m3 仍写 2026-12-17 停服。deepseek-v4.1-flash 不在表内。此前已列型号与外部转发费 $0.20 / $0.02 / $0.30 未改。",
      "checkedAt": "2026-12-06"
    },
    "official-opencode-go-20261210": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "2026-12-10 读取官方 Go 文档。月费表仍为 Go $10/month、Go Plus $40/month、Go Teams $20/member/month，价格格不再附带 2-member minimum。正文写 Go Teams covers every member at $20 per member per month, starting from one member；中途加入收取 $20 并获得完整月度额度；服务账号不包含。Go Teams is monthly only。Go 与 Go Plus 另有 3、6、12 个月：Go 为 $28.50（$9.50/mo）、$55.50（$9.25/mo）、$108（$9/mo）；Go Plus 为 $114（$38/mo）、$222（$37/mo）、$432（$36/mo）。额度仍每月重置。印度 6 或 12 个月 Go Plus 含税超过 UPI AutoPay ₹15,000 时一次付清且不自动续费；巴西 Pix 按周期续费。5 小时仍为月额度的 20%，每周仍为 50%。页面已不再出现 November 30 或 Argon 五折句子。",
      "checkedAt": "2026-12-10"
    },
    "official-google-ultra-agents-20261210": {
      "url": "https://blog.google/innovation-and-ai/technology/developers-tools/google-ai-ultra-eligible-coding-agents/",
      "evidence": "2026-12-09 官方博客：自当日起至 2027-01-09，Google AI Ultra 个人订阅者可在 Amp、fx from Vercel、Hermes Agent、omp、OpenClaw、OpenCode 和 Pi 中使用 Gemini 4 Neon、Carbon、Hydrogen 与 Gemini 3.5 Flash-Lite。另有独立月度额度，数字未公布，不影响 Antigravity、Gemini 应用和 AI Studio 的原有限额。个人订阅者与家庭方案管理者可用；家庭组其他成员、Pro、Plus、Workspace、Education 与 Google AI Ultra for Business 不可用。Google 不另收费，应用自身托管功能可能另计。",
      "checkedAt": "2026-12-10"
    },
    "official-amp-model-selector-20261210": {
      "url": "https://ampcode.com/docs/model-selector",
      "evidence": "2026-12-10 读取 Amp 模型选择器文档。Staff Pick 仍是 Claude Opus 5.5。新增 Use Your Google AI Ultra plan：可在 Amp 中使用 Gemini 4 Neon、Carbon、Hydrogen 与 Gemini 3.5 Flash-Lite，替代 Amp credits。文档称 Google 提供约 30 天试点并希望延长。月度额度数字未公布，缓存前缀按较低比例计入，且不减少 Gemini 应用、AI Studio 或 Antigravity 的限额。请求适用 Gemini API Unpaid Services Terms。页面没有新的 Amp 月费。",
      "checkedAt": "2026-12-10"
    },
    "official-mistral-pricing-20261211": {
      "url": "https://mistral.ai/pricing/",
      "evidence": "2026-12-11 定价页可见卡片：Free $0；Pro $14.99/月，不含税，价格组件折扣列表为空；Team $24.99/用户/月，不含税。页面结构化报价另列 Vibe Education，价格为 $0，说明为已验证学生、最长 12 个月。全文不再出现学生价 $5.99，也不再出现「normally」折扣句。未见年付总额。",
      "checkedAt": "2026-12-11"
    },
    "official-openai-20261212": {
      "url": "https://openai.com/index/introducing-gpt-6-3-astra",
      "evidence": "2026-12-11 公告：GPT-6.3 Astra 向 ChatGPT 与 Codex 的 Plus、Pro、Business、Edu、Enterprise 开放。Plus、Pro、Business 的用量为 GPT-6.2 Astra 的 3 倍。API 模型 gpt-6.3-astra 每百万 tokens 输入 $8、缓存输入 $0.40、输出 $40，与 GPT-6.2 Astra 相同。公告没有公布新的消息条数，也没有把 Free 或 Go 列入。",
      "checkedAt": "2026-12-12"
    },
    "official-copilot-20261212": {
      "url": "https://blog.github.com/changelog/2026-12-11-gpt-6-3-astra-in-github-copilot/",
      "evidence": "2026-12-11 更新日志：GPT-6.3 Astra 在 Copilot 一般可用，面向 Pro+、Max、Business、Enterprise，按提供方刊例价做按量计费，逐步开放。名单没有 Free 与 Pro。",
      "checkedAt": "2026-12-12"
    },
    "official-opencode-20261212": {
      "url": "https://opencode.ai/v2/docs/console/go/",
      "evidence": "2026-12-12 文档 Gift Go：一次性赠送 1、3、6 或 12 个月 Go，价格为 $10 / $28.50 / $55.50 / $108，另计税，赠送方不自动续费。小范围开放。领取方不能是 Go Plus、Go Teams 或发票账单。Go / Go Plus / Go Teams 月费仍为 $10 / $40 / $20。",
      "checkedAt": "2026-12-12"
    },
    "official-ark-20261212": {
      "url": "https://docs.volcengine.com/docs/ark/coding-plan-personal-plan-overview?lang=zh",
      "evidence": "2026-12-12 概览模型表列出 ark-code-latest、Doubao-Seed-Evolving、Doubao-Seed-2.1 Pro/Lite、Doubao-Seed-2.0 Mini、GLM-5.4、GLM-5.3、GLM-5.3-Flash、DeepSeek-V4.1 Flash 与 Economy、DeepSeek-V4 Flash/Pro、Kimi-K3.1-Pro、标注即将下线的 Kimi-K3、Kimi-K2.8-Preview、Doubao-Embedding-Vision。不再出现 Doubao-Seed-Code 与 MiniMax。工具句列出 Claude Code、OpenCode、OpenClaw、TraeCode、Cline、Cursor、Roo Code、Kilo Code，工具卡片另有 Codex CLI 与 Pi。每 5 小时、每周一 00:00:00、每订阅月第 1 日 00:00:00 的句子各出现两次。页面没有月费。",
      "checkedAt": "2026-12-12"
    },
    "official-ark-discount-20261212": {
      "url": "https://docs.volcengine.com/docs/ark/coding-plan-personal-model-discount?lang=zh",
      "evidence": "活动只调整指定模型抵扣，不改变其他模型、Harness、额度刷新与使用限制。进行中：Auto 至 2027-03-31；glm-5.4 2026-11-25 至 2027-01-31，可用量与 Agent Plan 8 折活动期间相当；deepseek-v4.1-flash 2026-11-07 至 2027-01-31，11 月 25 日起与 3 折活动期间相当、此前与 3.5 折相当；deepseek-v4.1-flash-economy 长期与 5 折活动期间相当；kimi-k2.8-preview 长期与 6 折活动期间相当；kimi-k3.1-pro 2026-10-24 至 2027-01-31 与 5 折活动期间相当。另有一行长期、与 5 折活动期间相当，静态正文没有模型名。页面最近更新 2026.12.10 09:10:01。",
      "checkedAt": "2026-12-12"
    },
    "official-freebuff-plans-20261212": {
      "url": "https://freebuff.com/plans",
      "evidence": "定价页月付卡片与 FAQ 对应 Starter $8/月或 $75/年、Plus $25/月或 $235/年、Pro $60/月或 $560/年，有限访问时 Muse Spark 1.3 与 GPT-6.1 Terra 需要 Pro。",
      "checkedAt": "2026-12-12"
    },
    "official-9282ec36a080b5645cbc": {
      "url": "https://learn.chatgpt.com/docs/pricing.md",
      "evidence": "name=\"Plus\"\n        subtitle=\"Power a few focused coding sessions each week.\"\n        price=\"$20\"\n        interval=\"/month\"; GPT-6.3 Astra 18-150, GPT-6.2 Astra 6-50, GPT-6.2 Sol 17-180, GPT-6 Astra 5-45, GPT-6.1 Sol 15-160, GPT-6.1 Terra 35-285, GPT-6 Sol 15-150, GPT-6 Luna 350-3,000",
      "checkedAt": "2026-12-12"
    },
    "official-869d06a964d9d79dd35f": {
      "url": "https://learn.chatgpt.com/docs/pricing.md",
      "evidence": "USD 25/user/month billed monthly; GPT-6.3 Astra 18-150, GPT-6.2 Astra 6-50, GPT-6.2 Sol 17-180, GPT-6 Astra 5-45, GPT-6.1 Sol 15-160, GPT-6.1 Terra 35-285, GPT-6 Sol 15-150, GPT-6 Luna 350-3,000",
      "checkedAt": "2026-12-12"
    },
    "official-mimo-credits-20261212": {
      "url": "https://mimo.mi.com/docs/zh-CN/price/token-plan",
      "evidence": "个人四档按 Lite、Standard、Pro、Max 对应月费 39/99/329/659 元，年费 408/1044/3468/6948 元，月池 41/110/380/820 亿 Credits，年额度为月池的 12 倍。普通时段每 token 按缓存命中、未命中、输出分别计，2.6 Pro 为 2.5/300/600、Flash 为 2/100/200、极速版为 25/3000/6000。夜间另有优惠。",
      "checkedAt": "2026-12-12"
    },
    "official-mimo-api-20261212": {
      "url": "https://mimo.mi.com/docs/zh-CN/price/pay-as-you-go",
      "evidence": "国内实时推理每百万 tokens，Pro 缓存命中 0.025 元、普通输入 3 元、输出 6 元。Flash 分别 0.02、1、2 元。缓存写入限时免费，联网搜索另计。排除批量和极速价。",
      "checkedAt": "2026-12-12"
    },
    "kimi-code-members-20261213": {
      "url": "https://www.kimi.com/code/docs/kimi-code/membership.html",
      "evidence": "新版 Go 无编程额度，Plus 起可用 K3.1 Pro 和 K3。Pro 起可用 1M 上下文和高速版。每 5 小时滚动及月总额度，无周限额。",
      "checkedAt": "2026-12-13"
    },
    "kimi-membership-20261213": {
      "url": "https://www.kimi.com/help/membership/membership-pricing",
      "evidence": "国内 Plus、Pro、Max、Ultra 连续包月分别为 99、199、699、1399 元，连续包年分别为 948、1908、6708、13428 元。",
      "checkedAt": "2026-12-13"
    },
    "kimi-k31-price-20261213": {
      "url": "https://www.kimi.com/resources/kimi-k3-1-pro-pricing",
      "evidence": "每百万 tokens 人民币输入、输出、缓存命中、5 分钟及 1 小时写入，K3.1 Pro 为 13/68/1.3/13/26，Highspeed 为 26/136/1.3/26/52。",
      "checkedAt": "2026-12-13"
    },
    "minimax-mplan-20261213": {
      "url": "https://www.minimax.cn/m-plan",
      "evidence": "中国站登录前在连续包月、连续包年按钮间切换。Go、Explore、Build、Scale 依次为每月 49/119/469/1299 元，全年实付 490/1190/4690/12990 元。",
      "checkedAt": "2026-12-13"
    },
    "minimax-usage-20261213": {
      "url": "https://platform.minimax.cn/docs/m-plan/intro.md",
      "evidence": "四档含 M4、M3.1 Flash、DeepSeek V4.1 Flash，M4 只消耗周额度。用量约为 Go 的 1/3/12/33 倍。Go 无视频。支持 MiniMax Code 和第三方工具 Key。",
      "checkedAt": "2026-12-13"
    },
    "minimax-m4-api-20261213": {
      "url": "https://platform.minimax.cn/docs/pricing/overview.md",
      "evidence": "国内语言模型每百万 tokens 的输入、输出与缓存读取单价，M4 为 5、20、0.30 元，M3.1 Flash 为 1、4、0.10 元。",
      "checkedAt": "2026-12-13"
    },
    "minimax-legacy-0-20261213": {
      "url": "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md",
      "evidence": "老档停止新售，已开启自动续费的订阅按原价续费，升级至 M Plan 后不可切回。",
      "checkedAt": "2026-12-13"
    },
    "minimax-legacy-1-20261213": {
      "url": "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md",
      "evidence": "老档停止新售，已开启自动续费的订阅按原价续费，升级至 M Plan 后不可切回。",
      "checkedAt": "2026-12-13"
    },
    "minimax-legacy-2-20261213": {
      "url": "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md",
      "evidence": "老档停止新售，已开启自动续费的订阅按原价续费，升级至 M Plan 后不可切回。",
      "checkedAt": "2026-12-13"
    },
    "qianwen-personal-20261213": {
      "url": "https://platform.qianwenai.com/docs/token-plan/personal/token-plan-personal-overview",
      "evidence": "个人 Lite、Essential、Standard、Pro 月价 39/79/139/312 元，分别含 20,000/45,000/80,000/200,000 Credits。轻量两档符合条件的新用户截至 2027-01-01 零点享半价。",
      "checkedAt": "2026-12-13"
    },
    "qianwen-team-20261213": {
      "url": "https://platform.qianwenai.com/docs/token-plan/team/token-plan-team-overview.md",
      "evidence": "团队版三种席位每月 150/550/1298 元，月度 Credits 为 25000/100000/250000。模型表单列 kimi-k3.1-pro。",
      "checkedAt": "2026-12-13"
    },
    "qianwen-dsh-20261213": {
      "url": "https://platform.qianwenai.com/docs/developer-guides/clients-and-developer-tools/deepseek-harness",
      "evidence": "DeepSeek Harness 支持使用 Token Plan 专用地址与 API Key，按个人或团队模型表选型。",
      "checkedAt": "2026-12-13"
    },
    "ark-agent-20261213": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh",
      "evidence": "方舟 Agent Plan 个人版四档均列 MiniMax M4 和 Kimi K3.1 Pro。Small 不含 K3。月价 40/200/500/1000 元，月额 2/10/25/50 万 AFP，另有周与 5 小时上限。",
      "checkedAt": "2026-12-13"
    },
    "ark-agent-dsh-20261213": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-deepseek-harness?lang=zh",
      "evidence": "官方插件支持在 DeepSeek Harness 选择 Agent Plan，使用套餐密钥。",
      "checkedAt": "2026-12-13"
    },
    "ark-coding-dsh-20261213": {
      "url": "https://docs.volcengine.com/docs/ark/coding-plan-personal-ai-deepseek-harness?lang=zh",
      "evidence": "官方插件支持 DeepSeek Harness 选择 Coding Plan，使用套餐密钥。",
      "checkedAt": "2026-12-13"
    },
    "step-tier-change-20261213": {
      "url": "https://platform.stepfun.com/docs/zh/announcements/step-plan-tier-adjustment",
      "evidence": "11 月 20 日 Mini 与 40,000M 的旧 Max 停止新购。自动续费原价原档。到期 15×24 小时内符合条件的订阅可重新购买。",
      "checkedAt": "2026-12-13"
    },
    "step-plans-20261213": {
      "url": "https://platform.stepfun.com/docs/zh/step-plan/pricing",
      "evidence": "Plus/Pro/Max 月费 99/199/399 元，季付 269/539/1129 元，年付 936/1860/4266 元。每月 1600M/8000M/20000M Credit。Step 5 与 Preview 分时扣费。",
      "checkedAt": "2026-12-13"
    },
    "step-models-20261213": {
      "url": "https://platform.stepfun.com/docs/zh/step-plan/overview",
      "evidence": "当前列出 Step 5、Step 5 Preview、Step 3.7 Flash、Step 3.5 Flash、Step Router 等。支持 Claude Code 与 OpenClaw。",
      "checkedAt": "2026-12-13"
    },
    "antigravity-pricing-20261213": {
      "url": "https://antigravity.google/pricing/",
      "evidence": "个人免费档 $0，含 Gemini 4 Hydrogen。付费 Pro 和 Ultra 含 Neon、Carbon、Hydrogen、Orchestrator 和两款 Claude 5.5 Thinking。试用权限受容量限制。",
      "checkedAt": "2026-12-13"
    },
    "antigravity-personal-20261213": {
      "url": "https://antigravity.google/docs/plans/",
      "evidence": "免费及 Plus 使用基础周额度。付费 Pro、Ultra 每五小时刷新并设周上限。普通 Pro 试用权限不同，非 Workspace 自带权益。",
      "checkedAt": "2026-12-13"
    },
    "google-ai-us-20261213": {
      "url": "https://one.google.com/about/google-ai-plans/",
      "evidence": "美国个人 Plus 400 GB 每月 4.99 美元，Pro 5 TB 每月 19.99 美元。Ultra 起价 99.99 美元，未以起价推断 20x 档。",
      "checkedAt": "2026-12-13"
    },
    "qianfan-promo-20261213": {
      "url": "https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6",
      "evidence": "积分制双十二活动到 12 月 21 日。Lite、Standard、Pro、Max 活动续费 39、69.9、139.9、459.9 元，非长期价。首月加赠不进入长期月额度。Mini 活动至 12 月 31 日。",
      "checkedAt": "2026-12-13"
    },
    "qiniu-s-20261213": {
      "url": "https://www.qiniu.com/ai/plan",
      "evidence": "S 档原价 2,999 元/月，企业认证用户 1,999 元/月。M、B 档 4,999 和 9,999 元/月。",
      "checkedAt": "2026-12-13"
    },
    "google-one-us-comparison-20261213": {
      "url": "https://one.google.com/about/google-ai-plans/",
      "evidence": "美国个人方案对比表列出 Pro 每月 19.99 美元，年付 199.99 美元。Ultra 5x 和 20x 分别为每月 99.99、199.99 美元，倍率对应 Gemini 使用上限。",
      "checkedAt": "2026-12-13"
    },
    "antigravity-limits-20261213": {
      "url": "https://antigravity.google/blog/changes-to-antigravity-plans/",
      "evidence": "Antigravity 的非 Gemini 模型使用独立的固定速率限制。",
      "checkedAt": "2026-12-13"
    },
    "comate-saas-20261213": {
      "url": "https://cloud.baidu.com/doc/COMATE/s/rlnvnio4a",
      "evidence": "个人标准版免费，首次 5000 积分限 7 天。专业版与旗舰版月付 70、280 元，年付 840、3360 元。企业专业、旗舰分别月付 150、358 元，年付 1500、3998 元。专属版年付 2500 元，100 人起。企业价按人计算。",
      "checkedAt": "2026-12-13"
    },
    "r4-packages-20261213": {
      "url": "https://r4.codes/",
      "evidence": "Credit packages 显示 Get started。Lite、Pro、Max、Ultra、Titan 30 天预付金额与可用美元额度分别为 10、20、50、100、200。并发上限为 6、6、8、12、16。",
      "checkedAt": "2026-12-13"
    },
    "google-plus-2tb-us-20261213": {
      "url": "https://one.google.com/about/plans?gl=US&hl=en",
      "evidence": "美国 Google One 对比表的 Google AI Plus 2 TB 版为每月 9.99 美元。",
      "checkedAt": "2026-12-13"
    },
    "vibe-free-20261213": {
      "url": "https://mistral.ai/pricing/",
      "evidence": "Free 免费，含有限编码会话。未在该卡片确认每月固定赠送 API 金额。",
      "checkedAt": "2026-12-13"
    },
    "pi-supported-plans-20261213": {
      "url": "https://docs.pi.dev/latest/subscriptions",
      "evidence": "Pi 官方列明 Kimi Code 可用账号或计划 Key，Z.AI GLM Coding Plan、千问 Token Plan、小米 MiMo Token Plan 和 OpenCode Go 可用各自订阅 Key。ChatGPT 和 Muse 使用账号登录。具体权限与额度以提供方为准。",
      "checkedAt": "2026-12-13"
    },
    "ark-agent-other-tools-20261213": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-other-tools?lang=zh",
      "evidence": "方舟 Agent Plan 个人版工具接入表列明 ZCode、Pi、Hermes Agent、WorkBuddy、Cline、Cursor、Roo Code、Kilo Code 等，须使用套餐专用地址与 Key。",
      "checkedAt": "2026-12-13"
    },
    "official-ark-agent-overview-20261214": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh",
      "evidence": "2026-12-14 概览仍列 Small / Medium / Large / Max 目录月价 40 / 200 / 500 / 1000 元。文本与向量模型的 5 小时、周、月 AFP 限额未改。页面写明各档可用的图片、视频、语音模型和 Harness（Small 和 Medium 不含视频生成） 没有 5 小时与周限额，只受日限额和月限额，日限额统一为月限额的一半：10,000 / 50,000 / 125,000 / 250,000 AFP。",
      "checkedAt": "2026-12-14"
    },
    "official-ark-agent-promo-20261214": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-universal-promotion?lang=zh",
      "evidence": "2026-06-08 至 2027-03-31，购买 Agent Plan Small、Medium 的账号最多两个月可享 2.5 折：Small 目录价 40 元、折扣价 9.9 元，Medium 目录价 200 元、折扣价 49.9 元，第三个月起恢复原价。名额有限，新购、续费与升配共享资格，用过后不因换档重新获得。",
      "checkedAt": "2026-12-14"
    },
    "official-ark-agent-invite-20261214": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-small-medium-invitation?lang=zh",
      "evidence": "2026-07-24 至 2026-12-31 的邀请活动：从未购买过 Small 或 Medium 的受邀用户，首单应付金额再享 9.5 折，每个用户仅一次。创建邀请码后不能再作为受邀用户。这不是目录月价。",
      "checkedAt": "2026-12-14"
    },
    "official-meta-pricing-20261215": {
      "url": "https://dev.meta.ai/docs/pricing-rate-limits",
      "evidence": "2026-12-15 读取官方定价 Markdown。Contributor mode on Model API ends December 16, 2026。On December 16, 2026, at 8am PT，muse-spark-1.3-contributor 与 muse-spark-1.2-contributor 从 Model API 和 Muse Code pay-as-you-go 移除，请求会失败。应改用 muse-spark-1.3 或 muse-spark-1.2，按 Standard 价计费。Contributor mode on a Muse Code subscription isn't affected。Standard 仍为每百万 tokens 输入 $1.25、缓存 $0.15、输出 $4.25；Contributor 仍为输入 $0.10、缓存 $0.002、输出 $0.20。Muse Ember 1.1 免费窗口仍到太平洋时间 2026-12-15 23:59。",
      "checkedAt": "2026-12-15"
    },
    "official-antigravity-plans-20261215": {
      "url": "https://antigravity.google/docs/plans/",
      "evidence": "2026-12-15 读取 Antigravity Plans。付费 Google AI Pro，以及与符合条件的高端设备捆绑的试用，额度每 5 小时刷新直到周上限，可使用 Gemini 4 Neon、Carbon、Hydrogen。普通免费试用和促销试用的额度更低、模型更少，其中包含 Gemini 4 Hydrogen，并受可用容量限制。Pro 与 Ultra 用尽某模型基础额度后，可按 Gemini Enterprise 标准消耗价使用已购买的 AI credits，由设置开关控制，且先消耗套餐额度。个人 Google 账户可在桌面版 v2.38.0 及以上用自己的 Gemini API key，本地对话按 Gemini Developer API 计价。页面没有新的订阅月费。",
      "checkedAt": "2026-12-15"
    },
    "official-openai-skydive-20261215": {
      "url": "https://openai.com/index/meet-skydive/",
      "evidence": "2026-12-14 官方博文：Skydive 于当天在 ChatGPT macOS 桌面应用开放。全部 Pro 用户可用，但不包括欧洲经济区、英国和瑞士；Business Premium 全球可用。Windows 以及上述地区的 Pro 仍未开放。博文没有写出新的月费，也没有把 Plus 列入。 Skydive 操作或聆听时共用 ChatGPT 与 Codex 额度。若全额用于 Skydive，Pro 100、200、500 在默认速度下每周分别可用 5、10、25 小时。只有 Pro 500 可用 Fastest，全额约 2.7 小时/周。Business Premium 每周 5 小时。",
      "checkedAt": "2026-12-15"
    },
    "official-meta-models-20261215": {
      "url": "https://dev.meta.ai/docs/models",
      "evidence": "Muse Spark 1.3、1.2 和 1.1 的上下文窗口均为 1,048,576 tokens。",
      "checkedAt": "2026-12-15"
    },
    "official-antigravity-models-20261215": {
      "url": "https://antigravity.google/docs/models/",
      "evidence": "符合条件的设备捆绑试用含 Gemini 4 Neon、Carbon、Hydrogen。Pro 的 Claude Sonnet 5.5 和 Opus 5.5 仅限非试用订阅，设备捆绑试用也不包含。个人账号在桌面版 v2.38.0+ 启用自备 Gemini API 密钥后，本地对话仅可用 Gemini，和提交说明生成均优先按 Gemini Developer API 计费，失败不自动回退。云端对话、语音和听写仍用套餐。",
      "checkedAt": "2026-12-15"
    },
    "ark-agent-models-20261215": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh",
      "evidence": "四档均有 Doubao Seed 2.0 Mini、2.1 Lite、DeepSeek V4 Flash、V4.1 Flash Economy、Seedream 5.0 Pro、5.0 Flash、5.5。V4.1 Flash 1214 和 Kimi K3 仅 Medium 及以上，Seedance 仅 Large、Max。 四档也均支持 doubao-embedding-vision、doubao-seed-tts-2.0 和 doubao-seed-asr-2.0。",
      "checkedAt": "2026-12-15"
    },
    "openai-skydive-exact-20261215": {
      "url": "https://openai.com/index/meet-skydive/",
      "evidence": "全部额度用于 Skydive 时，Pro 500 的 Default 每周 25 小时，Fastest 每周 2.7 小时，使用现有 ChatGPT 和 Codex 额度。",
      "checkedAt": "2026-12-15"
    },
    "trae-intl-20261216": {
      "url": "https://www.trae.ai/pricing",
      "evidence": "官网未登录访问，切换 Monthly 与 Yearly 后对照同页 sellable_product_list 的 7 个商品。Free 为 0 美元。Pro、Pro+、Ultra 连续包月依次为 20、60、200 美元，年付折月为 16.67、50、166.67 美元。未公开精确年付合计或单月单次购买价。月用量分别为 20、60、200 美元，云端并发上限分别为 10、15、20。",
      "checkedAt": "2026-12-16"
    },
    "amp-tiers-20261216": {
      "url": "https://ampcode.com/pricing",
      "evidence": "依次选择 Megawatt 20、50、100 和 Gigawatt，月价和所含 Amp credits 均为 20、50、100、200 美元。每月托管 Orb 分钟数分别为 45,000、112,500、225,000、480,000，自托管免费。",
      "checkedAt": "2026-12-16"
    },
    "qianfan-prices-20261216": {
      "url": "https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6",
      "evidence": "套餐定价表按月列明 Mini 9.9、Lite 39、Standard 100、Pro 200、Max 600 元。积分制每月分别为 1,400、11,500、22,000、45,000、165,000 积分。双十二首购、续费和赠额另列，不能覆盖常规月费。",
      "checkedAt": "2026-12-16"
    },
    "bolt-year-20261216": {
      "url": "https://bolt.new/pricing",
      "evidence": "按月和按年切换后核对起步档。Pro 月付 25 美元，年付 216 美元。Teams 每个付费席位月付 30 美元，年付 324 美元。",
      "checkedAt": "2026-12-16"
    },
    "devin-team-20261216": {
      "url": "https://docs.devin.ai/admin/billing/self-serve.md",
      "evidence": "自助版 Teams 为每个团队每月 80 美元预付共享额度，覆盖云端、CLI 与 Desktop，允许管理员追加购买。不按成员数乘算月费，未找到旧版 full seat 的单人续费依据。",
      "checkedAt": "2026-12-16"
    },
    "aliyun-team-20261216": {
      "url": "https://platform.qianwenai.com/docs/token-plan/team/token-plan-team-overview.md",
      "evidence": "团队版按席位每月计费。标准、高级、尊享分别为 150、550、1,298 元，分别含 25,000、100,000、250,000 Credits。加油包另购，按团队跨席位共享。",
      "checkedAt": "2026-12-16"
    },
    "gemini-team-20261216": {
      "url": "https://antigravity.google/pricing/",
      "evidence": "Gemini Team Standard 与 Premium 月付为每席 25 和 125 美元，年付折月起价分别为 20 和 100 美元。最多 200 席，按人分配用量。合作模型需管理员启用并预付按量使用，试用期不可用。",
      "checkedAt": "2026-12-16"
    },
    "codearts-personal-20261216": {
      "url": "https://support.huaweicloud.com/price-codeartsagent/codeartsagent_billing_0029.html",
      "evidence": "个人体验、轻享、畅享、优享、尊享五档的月价依次为 0、39、98、198、898 元，基础积分分别为 0、800、2000、4000、18000，云端 Agent 并发上限为 1、2、5、25、25。签到赠送积分当日有效。",
      "checkedAt": "2026-12-16"
    },
    "codearts-enterprise-20261216": {
      "url": "https://support.huaweicloud.com/price-codeartsagent/codeartsagent_billing_0030.html",
      "evidence": "企业专业版每席月付 198 元，1 至 1,000 席。每席含 2,000 积分、10 个并发任务及 2 GB 组织共享空间。",
      "checkedAt": "2026-12-16"
    },
    "codearts-announcement-20261216": {
      "url": "https://www.huaweicloud.com/notice/20261120184415441.html",
      "evidence": "华为云明确原个人标准版、个人高级版到期续费按新版享受权益，原旗舰版已不提供新购，退订后不能重新购买。",
      "checkedAt": "2026-12-16"
    },
    "roomote-self-20261216": {
      "url": "https://roomote.dev/",
      "evidence": "官网 FAQ 确认自托管软件免费，托管、沙箱和推理需自付或使用已有受支持订阅。当前未列出原 Cloud 三档团队费用或试用条件。",
      "checkedAt": "2026-12-16"
    },
    "roomote-122": {
      "url": "https://github.com/RooCodeInc/Roomote/releases/tag/v1.22.0",
      "evidence": "2026-11-17 发布的 1.22.0 起改用 Apache 2.0，取消自托管的 10 人上限和许可证密钥要求。",
      "checkedAt": "2026-12-16"
    },
    "codeassist-review-20261216": {
      "url": "https://cloud.google.com/products/gemini/pricing?hl=en",
      "evidence": "将两个许可表切到 Monthly。每席月承诺为 Standard 22.80、Enterprise 54 美元，12 个月承诺分别为每月 19、45 美元，均逐月出账。",
      "checkedAt": "2026-12-16"
    },
    "casunset-review-20261216": {
      "url": "https://docs.cloud.google.com/gemini/docs/codeassist/sunset",
      "evidence": "2026-10-09 起停止新购。原合同仍可使用，自动续订受截止日期限制。",
      "checkedAt": "2026-12-16"
    },
    "zai-review-20261216": {
      "url": "https://z.ai/subscribe",
      "evidence": "官网个人页切换 Monthly / Yearly。Lite、Pro、Max 月价分别为 18、80、168 美元，年付每月 12.6、56、117.6 美元。Team 页标准、高级每席月价 88、188，年付折月起价 79.2、169.2 美元，未含税。",
      "checkedAt": "2026-12-16"
    },
    "zaiteam-review-20261216": {
      "url": "https://docs.z.ai/devpack/teamplan.md",
      "evidence": "标准和高级席位每 5 小时分别 15,000 和 35,000 积分，每周 66,000 和 155,000 积分。至少 2 席，不能混购，超额可另行按量计费。",
      "checkedAt": "2026-12-16"
    },
    "bigperson-review-20261216": {
      "url": "https://bigmodel.cn/glm-coding",
      "evidence": "个人套餐 Lite、Pro、Max 标价分别为 118、538、1078 元。连续包月 94.4、430.4、862.4 元，连续包年折月 82.6、376.6、754.6 元。",
      "checkedAt": "2026-12-16"
    },
    "bigteam-review-20261216": {
      "url": "https://bigmodel.cn/glm-coding?plantype=team",
      "evidence": "团队标准席位 598 元/月，高级席位 1,198 元/月。按年付费九折，折月低至 538.2、1,078.2 元。每周对应 66,000 和 155,000 积分。",
      "checkedAt": "2026-12-16"
    },
    "bigterms-review-20261216": {
      "url": "https://docs.bigmodel.cn/cn/coding-plan/team.md",
      "evidence": "标准和高级每席分别为每 5 小时 15,000 和 35,000 积分，每周 66,000 和 155,000 积分。两席起购，不能混购，暂不支持标准版升级到高级版。",
      "checkedAt": "2026-12-16"
    },
    "provider-review-20261216": {
      "url": "https://commandcode.ai/zh/provider",
      "evidence": "Provider API 月费 15 美元，银行卡处理费 1.01 美元，调用按底层 API 费率结算。FAQ 称含 15 美元用量，但套餐摘要未明确抵扣规则，充值余额可结转。",
      "checkedAt": "2026-12-16"
    },
    "stepmax-review-20261216": {
      "url": "https://platform.stepfun.com/docs/zh/announcements/step-plan-tier-adjustment",
      "evidence": "2026 年 11 月 20 日前订阅的旧 Max 40,000M 档月价 699 元，自动续费沿用原价。未列年价，不适用于新购。",
      "checkedAt": "2026-12-16"
    },
    "aliyunpro-review-20261216": {
      "url": "https://help.aliyun.com/zh/model-studio/coding-plan",
      "evidence": "Pro 高级套餐标价 200 元/月，首购 39.9 元，额度按 5 小时 6,000、每周 45,000、每月 90,000 次列出。Lite 的停售不适用于 Pro，库存仍以控制台为准。",
      "checkedAt": "2026-12-16"
    },
    "volcfees-review-20261216": {
      "url": "https://docs.volcengine.com/docs/ark/model-pricing?lang=zh",
      "evidence": "Coding Plan 个人版计费单价表。Lite 40 元/月、120 元/季，Pro 200 元/月、600 元/季。与 Agent Plan 区分。",
      "checkedAt": "2026-12-16"
    },
    "musehelp-review-20261216": {
      "url": "https://dev.meta.ai/help/subscriptions/what-is-a-muse-code-subscription",
      "evidence": "官方帮助按月列出 Everyday、High、Power、Maximum Usage，依次为 5、15、50、200 美元。权益依地区和订阅流程而定。",
      "checkedAt": "2026-12-16"
    },
    "replitblog-review-20261216": {
      "url": "https://replit.com/blog/pro-plan",
      "evidence": "Replit 正式发布 Pro 并调整 Core，明确每月 20 美元和 100 美元起，Core 旧价 25 美元不再适用。本次核对月价，未从月费推定全年金额。",
      "checkedAt": "2026-12-16"
    },
    "clinefree-review-20261216": {
      "url": "https://cline.bot/pricing",
      "evidence": "Open Source 个人软件免费，模型推理按成本计费或自带密钥。",
      "checkedAt": "2026-12-16"
    },
    "kimfree-review-20261216": {
      "url": "https://kimchi.dev/pricing",
      "evidence": "官网比较表和开源方案常见问题说明软件可免费本地运行，不含托管推理。",
      "checkedAt": "2026-12-16"
    },
    "packy-quota-20261216": {
      "url": "https://docs.packyapi.ai/docs/register/3-quota.html",
      "evidence": "新版官方文档钱包充值规则为 1 元人民币兑换 1 美元站内额度。未见可通用于所有账户的最低充值和折扣说明。",
      "checkedAt": "2026-12-16"
    },
    "packy-market-20261216": {
      "url": "https://www.packyapi.ai/pricing",
      "evidence": "模型广场按原厂单价与分组倍率计费，能使用哪些分组由账户决定。",
      "checkedAt": "2026-12-16"
    },
    "duck-guide-20261216": {
      "url": "https://docs.duckcoding.ai/",
      "evidence": "官方指南的索引版本列出 Claude Code、Codex 默认分组倍率和累计充值阶梯。直接访问价格页有地区限制，未复现可成交分组和当前倍率。",
      "checkedAt": "2026-12-16"
    },
    "chutes-cap-20261216": {
      "url": "https://chutes.ai/news/community-announcement-february/",
      "evidence": "2026-02-27 公告将旧订阅改为最高 5 倍等值按量用量，并可能限制短时窗口。文中的三种月费为当时的示例。",
      "checkedAt": "2026-12-16"
    },
    "chutes-usage-20261216": {
      "url": "https://chutes.ai/pricing/",
      "evidence": "公开价目表目前展示预付余额、按模型消耗计费，未核实旧包月档仍可新购。",
      "checkedAt": "2026-12-16"
    },
    "x-inapp-20261216": {
      "url": "https://apps.apple.com/us/app/grok/id6670324846",
      "evidence": "美区应用内购买清单中 Lite、SuperGrok、Plus、Heavy 均有记录。未逐项列明周期，SuperGrok 有多个金额，不能确认网页续费价。",
      "checkedAt": "2026-12-16"
    },
    "x-legacy-20261216": {
      "url": "https://docs.grok.com/x-subscription/pricing",
      "evidence": "原 SuperGrok 账户可继续使用至切换或取消。新自助用户选择 X Subscription。",
      "checkedAt": "2026-12-16"
    },
    "ark-coding-overview-20261216": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/coding-plan-personal-plan-overview.md",
      "evidence": "模型表列出 deepseek-v4.1-flash-1214，并写 deepseek-v4.1-flash 已更新至 1214。进行中活动含该型号，不含 minimax-m4。工具卡片新增 WorkBuddy、ZCode、Hermes Agent。窗口仍是每 5 小时、每周一 00:00:00、每订阅月第 1 日 00:00:00。页面没有月费。",
      "checkedAt": "2026-12-16"
    },
    "ark-agent-overview-20261216": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-plan-overview.md",
      "evidence": "四档目录月价仍为 40、200、500、1000 元。deepseek-v4.1-flash-1214 在 Small、Medium、Large、Max 均为可用。日限额为月限额一半，每日 00:00:00 重置，只约束视觉、语音和 Harness。勾选自动续费后每次续 1 个月。接入工具含 OpenAI4S。Kimi K3 仍只从 Medium 起可用。",
      "checkedAt": "2026-12-16"
    },
    "ark-discount-20261216": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-model-discount.md",
      "evidence": "活动只改抵扣系数。glm-5.4 自 2026-11-23 至 2027-01-31 系数为 3.6。flash-1214 自 2026-12-15 至 2027-01-31 系数为 0.75，长期行 1.25。minimax-m4 自 2026-12-08 至 2026-12-21 系数为 1.6。deepseek-v4.1-flash 在 11 月 25 日后系数为 0.75，此前 0.875，长期行 1.25。",
      "checkedAt": "2026-12-16"
    },
    "qianwen-updates-20261216": {
      "url": "https://platform.qianwenai.com/docs/token-plan/token-plan-product-updates",
      "evidence": "2026-12-15 条目写 deepseek-v4.1-flash-1214 上线个人版和团队版，限时夜间五折，没有写出时段。",
      "checkedAt": "2026-12-16"
    },
    "copilot-review-20261216": {
      "url": "https://blog.github.com/changelog/2026-12-15-copilot-code-review-max-adaptive-security-scans-and-holiday-discount/",
      "evidence": "2026-12-15 至太平洋时间 12 月 31 日 23:59，Adaptive 自动审查七折。手动审查和 Lite、Balanced、Max 自动审查不含。2027-01-14 起无其他设置时默认力度从 Balanced 改为 Adaptive。月费未改。",
      "checkedAt": "2026-12-16"
    },
    "minimax-models-20261216": {
      "url": "https://platform.minimax.io/docs/guides/models-intro",
      "evidence": "MiniMax-M4-Highspeed 与 M4 性能相同，输出约快 2 至 3 倍，并写 Pay-as-you-go only。",
      "checkedAt": "2026-12-16"
    },
    "minimax-pricing-20261216": {
      "url": "https://platform.minimax.io/docs/pricing/overview",
      "evidence": "国际 LLM 表：MiniMax-M4-Highspeed 每百万 tokens 输入 $1.60、输出 $6.20、缓存读取 $0.10。",
      "checkedAt": "2026-12-16"
    },
    "proton-pricing-20261216": {
      "url": "https://proton.me/lumo/pricing",
      "evidence": "官网分别列出 1 个月和 12 个月的实付金额。Free $0。Basic 月付 $12.99、年付折月 $9.99、全年 $119.88。Plus 月付 $24.99、折月 $19.99、全年 $239.88。Ultra 月付 $49.99、折月 $39.99、全年 $479.88，含每月 $50 API credits。Professional 月付每用户 $14.99、折月 $11.99、全年 $143.88。用量条数未公布。Lumo Code 全档可用但需要 API key。",
      "checkedAt": "2026-12-16"
    },
    "proton-blog-20261216": {
      "url": "https://proton.me/blog/lumo-code-api",
      "evidence": "2026-12-10 博文：Lumo Lite 每百万 tokens 输入 $0.25、缓存 $0.03、输出 $1；Lumo Max 为 $1.50、$0.30、$5。Ultra 每月 $50 credits，Professional 与 Workspace Premium 每用户每月 $5。既有 Plus 用户维持原价，未写金额。Lumo Code 支持 Agent Client Protocol。Free、Basic、Plus 须自备提供商的 API 密钥，Ultra 可用 Lumo API 密钥，编程和 API 共用余额。",
      "checkedAt": "2026-12-16"
    },
    "copilot-retirements-20261217": {
      "url": "https://blog.github.com/changelog/2026-12-15-github-copilot-models-deprecated-on-december-14-2026/",
      "evidence": "确认 Claude Fable 5、Claude Haiku 4.5、Gemini 3.8 Flash、Gemini 4 Argon 和 Grok 4.6 于 12 月 14 日从多数 Copilot 体验退役。Kimi K3 的退役改至 12 月 18 日。",
      "checkedAt": "2026-12-17"
    },
    "copilot-plan-models-20261217": {
      "url": "https://docs.github.com/en/copilot/get-started/plans",
      "evidence": "个人计划表列 Kimi K3.1 Pro，Free 仅通过自动模型选择。脚注明确 Claude Haiku 4.5 只保留在个人年付 Pro、Pro+，排除月付。组织计划表列 Kimi K3.1 Pro，Copilot access 与 Copilot Enterprise 具有相同模型资格，企业管理员策略适用。",
      "checkedAt": "2026-12-17"
    },
    "copilot-kimi-eligibility-20261217": {
      "url": "https://blog.github.com/changelog/2026-12-15-kimi-k3-1-pro-is-now-available-in-github-copilot/",
      "evidence": "Kimi K3.1 Pro 向采用用量计费的 Pro、Pro+、Max、Business 和 Enterprise 分批开放。仍使用高级请求的年付订阅不含。Business、Enterprise 默认关闭，须先在模型策略中开启。",
      "checkedAt": "2026-12-17"
    },
    "muse-ember-entitlements-20261217": {
      "url": "https://dev.meta.ai/docs/muse-ember",
      "evidence": "Muse Ember 1.1 和 1.0 均可在 Muse Code 按量及所有订阅中使用。Model API 为 Standard；1.1 没有长上下文加价。本文未核订阅金额。",
      "checkedAt": "2026-12-17"
    },
    "copilot-supported-model-footnotes-20261217": {
      "url": "https://docs.github.com/en/copilot/reference/ai-models/supported-models",
      "evidence": "脚注 1 限 nano 于 Pro+ 的 Codex VS Code 扩展。脚注 5、6 标明 Opus 4.8 及 Sonnet 4.6 的个人年付例外。",
      "checkedAt": "2026-12-17"
    },
    "copilot-plan-model-table-20261217": {
      "url": "https://docs.github.com/en/copilot/get-started/plans",
      "evidence": "Max 的 GPT-5.4 nano 在套餐表勾选，脚注 4 限 Pro+。Max 实际入口待核。Access 继承 Enterprise。",
      "checkedAt": "2026-12-17"
    },
    "copilot-kimi-k31-usage-access-20261217": {
      "url": "https://blog.github.com/changelog/2026-12-15-kimi-k3-1-pro-is-now-available-in-github-copilot/",
      "evidence": "Kimi K3.1 Pro 向用量计费订阅分批开放。沿用高级请求的年付订阅无资格，Business 与 Enterprise 须启用。",
      "checkedAt": "2026-12-17"
    },
    "cline-transition-20261218": {
      "url": "https://docs.cline.bot/joining-replit",
      "evidence": "12 月 16 日停止注册、新购、自动续费、自动充值和新建 Cloud 任务。既有 Credits、ClinePass 和 Teams 可用至 2027-01-15。VS Code、JetBrains、CLI 与桌面客户端继续可自备 API 密钥或接入本地模型。",
      "checkedAt": "2026-12-18"
    },
    "kimchi-retirement-20261218": {
      "url": "https://docs.kimchi.dev/docs/model-apis-pricing",
      "evidence": "官方文档将 kimi-k3 与 minimax-m3 的退役日列为 2026-12-17，分别推荐 kimi-k3.1-pro 与 minimax-m3.1-flash。文档的旧价目行仍可见。",
      "checkedAt": "2026-12-18"
    },
    "kimchi-catalog-20261218": {
      "url": "https://api.cast.ai/ai-optimizer/v1beta/model-prices",
      "evidence": "退役前的官方公开目录（2026-12-16T16:31:26Z）给两款旧模型的 sunsetTime 均为 2026-12-17T14:00:00Z。到期后的目录（2026-12-17T16:31:32Z）不再列这两个 ID，两款替代模型均为 ACTIVE。DeepSeek V4 Flash 0731 仍列为 DEPRECATED，停服日期与文档有差异。",
      "checkedAt": "2026-12-18"
    },
    "kimchi-plan-scope-20261218": {
      "url": "https://kimchi.dev/pricing",
      "evidence": "Coder 含 Kimchi Inference API，Teams 继承 Coder。Enterprise 的托管与自托管服务按合同。",
      "checkedAt": "2026-12-18"
    },
    "mistral-5-vibe-release-20261219": {
      "url": "https://mistral.ai/news/mistral-5/",
      "evidence": "12 月 17 日首发公告称 Mistral 5 Nano 和 Flash 预览版面向所有 Vibe 付费用户开放，并提供开放权重与 API。Free 与 Education 未被该句单独列出。",
      "checkedAt": "2026-12-19"
    },
    "mistral-5-api-versions-20261219": {
      "url": "https://docs.mistral.ai/fr/resources/release-notes/2026-12-17-mistral-5-nano-and-flash-public-preview",
      "evidence": "发行说明标为 Public Preview，Mistral 5 Nano 的 API 标识为 mistral-5-nano / mistral-5-0-nano，Mistral 5 Flash 为 mistral-5-flash / mistral-5-0-flash。API 单价单列。",
      "checkedAt": "2026-12-19"
    },
    "mistral-vibe-plan-scope-20261219": {
      "url": "https://mistral.ai/pricing/",
      "evidence": "Vibe 免费、Pro、Team 三档可区分；Pro 提供全天 CLI/IDE/Web 编码访问，Team 提供协作工作区与更高限制。模型公告针对付费用户。",
      "checkedAt": "2026-12-19"
    },
    "kilo-anonymous-docs-20261219": {
      "url": "https://kilo.ai/docs/gateway/models-and-providers",
      "evidence": "免费模型可供登录用户与匿名用户访问，匿名按每 IP 每小时 100 次请求限流。Auto Free 模型选择随可用模型变化。",
      "checkedAt": "2026-12-19"
    },
    "kilo-solar-promo-20261219": {
      "url": "https://blog.kilo.ai/p/solar-mini-45-is-free-in-kilo-for",
      "evidence": "12 月 14 日公告，Kilo Desktop、VS Code、JetBrains、CLI 的 Kilo Gateway 提供 Solar Mini 4.5 免费版本至 12 月 21 日。需选择所注明免费版本，未写截止时区。",
      "checkedAt": "2026-12-19"
    },
    "kilo-anonymous-auth-20261219": {
      "url": "https://kilo.ai/docs/gateway/authentication",
      "evidence": "当前 Gateway 鉴权页确认登录与匿名免费入口，匿名每个 IP 每小时 100 次请求。",
      "checkedAt": "2026-12-19"
    },
    "kilo-anonymous-rate-20261219": {
      "url": "https://kilo.ai/docs/getting-started/rate-limits-and-costs",
      "evidence": "当前限流与成本文档明确匿名免费模型每 IP 每小时 100 次请求。",
      "checkedAt": "2026-12-19"
    },
    "kimchi-catalog-docs-20261219": {
      "url": "https://docs.kimchi.dev/docs/model-apis-pricing",
      "evidence": "当前价格与模型文档已移除 kimi-k3 和 minimax-m3 旧行，并写明 deepseek-v4-flash-0731 于 2027-01-11 退役。",
      "checkedAt": "2026-12-19"
    },
    "kimchi-catalog-machine-20261219": {
      "url": "https://api.cast.ai/ai-optimizer/v1beta/model-prices",
      "evidence": "公开目录 generateTime 2026-12-18T16:33:00Z，旧两型号已移除，替代型号 ACTIVE；deepseek-v4-flash-0731 状态 DEPRECATED、sunsetTime 2027-01-11T11:00:00Z。",
      "checkedAt": "2026-12-19"
    },
    "ark-coding-plan-kimi-k3-retirement-20261219": {
      "url": "https://docs.volcengine.com/docs/ark/coding-plan-personal-model-deprecation?lang=zh",
      "evidence": "个人 Coding Plan 下线公告明确 kimi-k3 于北京时间 2026-11-25 14:00 下线，推荐 kimi-k3.1-pro。",
      "checkedAt": "2026-12-19"
    },
    "ark-coding-plan-model-directory-20261219": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/coding-plan-personal-plan-overview.md",
      "evidence": "当前个人 Coding Plan 中文概览仍列 kimi-k3.1-pro，已不列 kimi-k3。",
      "checkedAt": "2026-12-19"
    },
    "ark-agent-plan-kimi-k3-retirement-20261219": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-model-deprecation-announcement?lang=zh",
      "evidence": "个人 Agent Plan 下线公告明确 kimi-k3 于北京时间 2026-11-25 14:00 下线，推荐 kimi-k3.1-pro。",
      "checkedAt": "2026-12-19"
    },
    "ark-agent-plan-model-directory-20261219": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-plan-overview.md",
      "evidence": "当前个人 Agent Plan 中文概览仍列 kimi-k3.1-pro，已不列 kimi-k3。",
      "checkedAt": "2026-12-19"
    },
    "qwen-token-plan-discount-update-20261219": {
      "url": "https://platform.qianwenai.com/docs/token-plan/token-plan-product-updates",
      "evidence": "更新日志已将 1214 模型活动用语修订为限时空闲时段五折。",
      "checkedAt": "2026-12-19"
    },
    "qwen-personal-idle-period-20261219": {
      "url": "https://platform.qianwenai.com/docs/token-plan/personal/token-plan-personal-overview",
      "evidence": "个人版官网权益页明示北京时间峰谷时段及周末、节假日规则。",
      "checkedAt": "2026-12-19"
    },
    "qwen-team-idle-period-20261219": {
      "url": "https://platform.qianwenai.com/docs/token-plan/team/token-plan-team-overview",
      "evidence": "团队版官网权益页明示北京时间峰谷时段及周末、节假日规则。",
      "checkedAt": "2026-12-19"
    },
    "google-helium-release-20261219": {
      "url": "https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-helium/",
      "evidence": "12 月 18 日发布 Gemini Helium，开放 Gemini API/AI Studio、Antigravity、企业及 Gemini 应用；Pro 与 Ultra 的 Search AI Mode 可用。",
      "checkedAt": "2026-12-19"
    },
    "google-helium-api-ga-20261219": {
      "url": "https://aistudio.google.com/docs/changelog",
      "evidence": "12 月 18 日 API 正式发布 gemini-helium，免费及付费入口均可用；统一 1M context，五档 thinking。",
      "checkedAt": "2026-12-19"
    },
    "google-helium-antigravity-models-20261219": {
      "url": "https://antigravity.google/docs/models/",
      "evidence": "Gemini Helium 各档可用，Free、Google AI Plus、普通 Pro 试用默认，Hydrogen 继续提供。CLI gemini-helium-xhigh；Antigravity 上下文上限 512K。",
      "checkedAt": "2026-12-19"
    },
    "google-helium-antigravity-plans-20261219": {
      "url": "https://antigravity.google/docs/plans/",
      "evidence": "Free/Plus 基础额度每周刷新，普通 Pro 试用限额较低；付费 Pro 和符合条件设备试用使用共享 Gemini 额度，每 5 小时至周上限；Ultra 原有额度。均包含 Helium。",
      "checkedAt": "2026-12-19"
    },
    "google-helium-google-one-20261219": {
      "url": "https://one.google.com/about/google-ai-plans/",
      "evidence": "Google One 美国官网当前明确 Google AI Plus 可用 Gemini Helium，并列 AI Pro/Ultra 权益；Antigravity 各档模型与限额以其独立文档为准。",
      "checkedAt": "2026-12-19"
    },
    "google-helium-business-models-20261219": {
      "url": "https://antigravity.google/docs/business/models/",
      "evidence": "明确 Gemini Team、Workspace 按量与 Gemini Enterprise 默认启用第一方 Gemini Helium，API/CLI ID 为 gemini-helium；合作模型独立按量，企业 Orchestrator 仍为 Carbon+Hydrogen。",
      "checkedAt": "2026-12-19"
    },
    "google-helium-enterprise-editions-20261219": {
      "url": "https://docs.cloud.google.com/gemini/enterprise/docs/ai-developer-tools-overview",
      "evidence": "Standard 与 Plus 等有效非试用订阅含开发工具，关联发票结算账单账号的试用例外可使用有限额度；许可证、地区、账单账号和管理设置仍适用。",
      "checkedAt": "2026-12-19"
    },
    "copilot-helium-ga-20261220": {
      "url": "https://blog.github.com/changelog/2026-12-18-gemini-helium-in-github-copilot/",
      "evidence": "2026-12-18 公告明确 Gemini Helium GA、用量计费的 Pro、Pro+、Max、Business 与 Enterprise 分批开放。仍使用 premium requests 的年付无资格；组织管理员通过模型策略管理访问。",
      "checkedAt": "2026-12-20"
    },
    "copilot-retired-dec18-20261220": {
      "url": "https://blog.github.com/changelog/2026-12-18-github-copilot-models-deprecated-on-december-18-2026/",
      "evidence": "2026-12-18 官方确认在全部 Copilot 体验退役 Kimi K3 及 MAI-Code-1.1-Flash，推荐替代 Kimi K3.1 Pro 及 MAI Code 2 Flash。",
      "checkedAt": "2026-12-20"
    },
    "copilot-model-matrix-20261220": {
      "url": "https://docs.github.com/en/copilot/reference/ai-models/supported-models",
      "evidence": "现行可用模型表含 Gemini Helium GA、Kimi K3.1 Pro 与 MAI Code 2 Flash，已无两款退役型号。退役表均写 2026-12-18；支持档位勾选五个用量计费档。GPT-5.4 nano 在 Pro+ 及 Max 勾选，但是脚注仅确认 Pro+ Codex VS Code 扩展，Max 保持待核。",
      "checkedAt": "2026-12-20"
    },
    "copilot-plan-matrix-20261220": {
      "url": "https://docs.github.com/en/copilot/get-started/plans",
      "evidence": "现售个人模型矩阵 Pro/Pro+/Max 以及 Business/Enterprise 均勾选 Gemini Helium；Copilot access 与 Enterprise 具有相同模型资格，但不含 AI Credits、用量单独计费。旧 Kimi K3、MAI-Code-1.1-Flash 不再列在现售矩阵。",
      "checkedAt": "2026-12-20"
    },
    "opencode-go-public-models-20261220": {
      "url": "https://opencode.ai/inference/go/v1/models",
      "evidence": "2026-12-20 公开 JSON 模型目录逐项核对，Go/Go Plus/Go Teams 现列 DeepSeek V4.1 Flash 1214（ID deepseek-v4.1-flash）、1214 Fast、Muse Ember 1.1、Step 5（step-5）、Hy4 flash、SubQ Savant 1.4 Free 等。未列旧 Hy3、Step 5 Preview 或 Muse Spark Contributor。Jev 1.16 等 decision 模型及 embedding 类型另列；各付费模型分别有三档月度用量字段。",
      "checkedAt": "2026-12-20"
    },
    "opencode-go-public-docs-20261220": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "当前文档确认 Go 各档共享相应模型用量，决策/embedding 单独列出。Muse Ember 1.1 受 Meta 地域政策限制，保留数据 30 天、不用于训练。Beam Contributor、Iceman Contributor Free 需允许训练；SubQ Savant 1.4 Free 不用于训练但会保留请求用于滥用核查。OpenCode 工作区隐私/区域设置仍适用。",
      "checkedAt": "2026-12-20"
    },
    "kiro-free-models-20261220": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "官网 Free 档明确列出 Claude Sonnet 4.5、Claude Haiku 4.5 与开放权重模型，受 Free 限制；当前页面仍列 50 credits，未刷新原核价证据。",
      "checkedAt": "2026-12-20"
    },
    "kiro-current-models-20261220": {
      "url": "https://kiro.dev/docs/models/",
      "evidence": "现行模型文档将 Claude Sonnet 4.5 与 Claude Haiku 4.5 都标为 Active；Free 与个人订阅采用 US profile 列，企业地域规则独立。",
      "checkedAt": "2026-12-20"
    },
    "amp-ultra-helium-20261221": {
      "url": "https://ampcode.com/docs/model-selector",
      "evidence": "Amp 模型选择器列 Gemini 4 Neon、Carbon、Gemini Helium、Hydrogen 和 Gemini 3.5 Flash-Lite。个人 Ultra 额外月池替代 Amp credits，支持客户端登录，共用额度滚动月刷新，不减少 Google 自有应用限额；这些请求适用 Gemini API 未付费服务条款。",
      "checkedAt": "2026-12-21"
    },
    "amp-tier-routing-20261221": {
      "url": "https://ampcode.com/pricing",
      "evidence": "Hobby 与 Individual 可用外部订阅和自备 Key；Individual 含 Megawatt 20/50/100、Gigawatt。Amp 不针对这些档收取外部推理附加费，但提供方限制及另计工具仍适用。企业档不支持个人订阅。",
      "checkedAt": "2026-12-21"
    },
    "google-ultra-pilot-20261221": {
      "url": "https://blog.google/innovation-and-ai/technology/developers-tools/google-ai-ultra-eligible-coding-agents/",
      "evidence": "12 月 9 日公告试点到 2027-01-09，原始公告列 7 个客户端和 Neon、Carbon、Hydrogen、Flash-Lite；独立月度额度不减 Google 应用限额。",
      "checkedAt": "2026-12-21"
    },
    "google-ultra-guide-20261221": {
      "url": "https://aistudio.google.com/docs/google-ai-plan-in-other-apps",
      "evidence": "当前官方用户指南列 Gemini Helium (gemini-helium) 与 Gemini 4 Neon/Carbon/Hydrogen、Gemini 3.5 Flash-Lite；所有合格模型及七个应用共享额外月池。个人付费 Ultra（含家庭付费管理者）资格与试点时限不变；每个应用的选择器可因版本而异，单独应用工具或托管可能另计。",
      "checkedAt": "2026-12-21"
    },
    "kimchi-model-lifecycle-20261221": {
      "url": "https://api.cast.ai/ai-optimizer/v1beta/model-prices",
      "evidence": "公开目录实际返回 10 个模型。deepseek-v4.1-flash-1017 status MODEL_STATUS_DEPRECATED，deprecatedTime 2026-12-18T10:00:00Z，sunsetTime 2027-01-18T10:00:00Z，replacementModel deepseek-v4.1-flash-1214（ACTIVE）。0731 仍预告 2027-01-11T11:00:00Z；kimi-k2.7、deepseek-v4.1-flash、kimi-k3 与 minimax-m3 均无独立旧托管行。",
      "checkedAt": "2026-12-21"
    },
    "kimchi-official-models-20261221": {
      "url": "https://docs.kimchi.dev/docs/model-apis-pricing",
      "evidence": "官方人读模型价格表列 0731、1017、1214 等 10 项，0731 退役日明确为 2027-01-11；1017 退役细节由官方公开接口提供。核对模型选择和生命周期，未重新核价。",
      "checkedAt": "2026-12-21"
    },
    "kimchi-plan-scope-20261221": {
      "url": "https://kimchi.dev/pricing",
      "evidence": "Coder 公开列模型 credits，Teams 继承 Coder 权益，企业实际可用模型按部署及合同。当前 1017/1214 生命周期仅限 Kimchi 托管目录；不推断企业自托管或其他渠道的模型下线。",
      "checkedAt": "2026-12-21"
    },
    "humanlayer-shutdown-20261222": {
      "url": "https://www.humanlayer.com/shutdown",
      "evidence": "官方停运通知写明 2026-12-04 关闭托管 Web/API/桌面同步，停止新注册及所有付费订阅，付费用户3个月以上退款将由厂商联系，年底删除客户数据与备份；Apache 2.0 自托管仍可使用。",
      "checkedAt": "2026-12-22"
    },
    "humanlayer-home-20261222": {
      "url": "https://www.humanlayer.dev/",
      "evidence": "December 2026 官网当前正文明确托管已经关闭，Web、API 与桌面同步已停止，年底删除数据及备份，自托管项目保留。",
      "checkedAt": "2026-12-22"
    },
    "devpass-quota-20261222": {
      "url": "https://devpass.llmgateway.io/",
      "evidence": "当前 Lite/Pro/Max 为 2× 面值，月度 usage $58/$158/$358；滚动24小时分别 8%/9%/10%，premium 周预算分别10%/12%/15%，续期可结转上限 $29/$79/$179。",
      "checkedAt": "2026-12-22"
    },
    "devpass-terms-20261222": {
      "url": "https://devpass.llmgateway.io/legal/terms",
      "evidence": "补充协议列个人开发者、获准编码客户端、日/周限额与续期结转，10-15起账期非编程和自动化使用不含。",
      "checkedAt": "2026-12-22"
    },
    "devpass-models-20261222": {
      "url": "https://devpass.llmgateway.io/models",
      "evidence": "官方首页称 140+ 编程模型，现行模型目录有 Gemini Helium、MiniMax M4、DeepSeek V4.1 Flash 1214 的提供商行；不同提供商报价与可用性应另行核对。",
      "checkedAt": "2026-12-22"
    },
    "command-pricing-20261222": {
      "url": "https://commandcode.ai/pricing",
      "evidence": "现行个人五档月度用途上限 Go $10，GOAT 最高$100，Pro最高$110，Max 10× $150、20× $300；另有处理费，额度因模型不同，价格按原台账保留。",
      "checkedAt": "2026-12-22"
    },
    "command-limits-20261222": {
      "url": "https://commandcode.ai/docs/resources/usage-limits",
      "evidence": "每5小时与每周滚动窗：Go 3/6、GOAT 14/35、Pro 16/40 credit units（对最高额度模型分别价值$20/$50、$22/$55）；Max 10× $45/$90，20× $90/$180；不同模型共享使用份额，额外按量 credits 不受这些窗限制。",
      "checkedAt": "2026-12-22"
    },
    "command-goat-20261222": {
      "url": "https://commandcode.ai/docs/plans/goat",
      "evidence": "GOAT 逐型号表 DeepSeek V4.1 Flash 1214及 latest $100，GLM-5.3 Flash / Ling 3.1 Flash $100，Hy3 $70，Qwen 3.8 Flash $20；各为同池的单型号使用价值上限。 同一表 Gemini Helium 月使用价值$15；逐型号当前表含精确1214/latest、Tencent Hy3，模型数量随表变化。",
      "checkedAt": "2026-12-22"
    },
    "command-pro-20261222": {
      "url": "https://commandcode.ai/docs/plans/pro",
      "evidence": "Pro 逐型号表 DeepSeek V4.1 Flash 1214及 latest $110，GLM-5.3 Flash / Ling 3.1 Flash $110，Hy3 $80，Qwen 3.8 Flash $30；各为同池单型号使用价值上限。 Gemini Helium $25；多数 premium 单型号$20，Haiku 5.5 $30，Opus/Fable/Fugu Ultra 要求 Max 或 Provider API 按量。GOAT/Pro 当前 Hy3、Qwen 3.8 Flash 公示用量单价与旧外部参考不同，正式价另审。",
      "checkedAt": "2026-12-22"
    },
    "jetbrains-ai-credits-20261222": {
      "url": "https://www.jetbrains.com/help/ai-assistant/licensing-and-subscriptions.html",
      "evidence": "个人 AI Pro 10、Ultimate 35 AI credits 每30天自首次使用重置；旧组织独立授权 Pro 20、Ultimate 70。组织迁移至 JetBrains Central 后分别由合资格授权每月贡献20/70进组织共享池并由管理员配置用户上限；加购积分12个月有效。",
      "checkedAt": "2026-12-22"
    },
    "dumate-login-20261222": {
      "url": "https://www.dumate.cn/",
      "evidence": "个人免费/Pro/Max 三档均明确限时每日登录赠1,000积分，未写结束日；Pro/Max 基础月度 25,000/100,000 积分；免费高峰可能受限。",
      "checkedAt": "2026-12-22"
    },
    "replit-enterprise-20261222": {
      "url": "https://docs.replit.com/billing/plans/replit-enterprise.md",
      "evidence": "官方现行 Enterprise 文档明确 unlimited seats，可从现有账户站内升级，亦可销售咨询定制更大合同；价格或席位计价方式未单独核价。",
      "checkedAt": "2026-12-22"
    },
    "copilot-ada-20261222": {
      "url": "https://blog.github.com/changelog/2026-12-21-gpt-ada-is-now-in-private-preview-for-github-copilot/",
      "evidence": "2026-12-21 GitHub 官方公告 GPT-Ada 仅面向被选中的 Copilot Business/Enterprise 客户私测，管理员通过模型策略分配，感兴趣组织联系客户团队；公告未公布一般订阅的模型权益或价格。",
      "checkedAt": "2026-12-22"
    },
    "qianfan-promo-expired-20261222": {
      "url": "https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6",
      "evidence": "官方积分制双十二活动列截止2026-12-21 23:59，新客首购及老客续购限制仍以历史活动表显示；常规月价表 Lite39/Standard100/Pro200/Max600，实际账户下单未测试。另 Mini 独立活动截至12-31。",
      "checkedAt": "2026-12-22"
    },
    "ark-m4-discount-expired-20261222": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-model-discount.md",
      "evidence": "官方活动表 minimax-m4 的1.6系数优惠起于2026-12-08、止于2026-12-21 23:59:59，原系数2。特别说明写明活动结束恢复原规则；当前实际账户扣减未通过付费调用验证。",
      "checkedAt": "2026-12-22"
    },
    "anthropic-claude-56-20261223": {
      "url": "https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6",
      "evidence": "12 月 21 日发布 Claude Opus 5.6 与 Sonnet 5.6。Claude 付费计划可用两款模型，Free 默认 Sonnet 5.6。",
      "checkedAt": "2026-12-23"
    },
    "anthropic-code-21354-20261223": {
      "url": "https://github.com/anthropics/claude-code/releases/tag/v2.1.354",
      "evidence": "Claude Code v2.1.354 增加两款 5.6。多数环境的别名指向新版，设置中固定的模型 ID 保留。Enterprise 初始关闭，管理员可启用。",
      "checkedAt": "2026-12-23"
    },
    "anthropic-model-config-20261223": {
      "url": "https://code.claude.com/docs/en/model-config",
      "evidence": "官方模型配置说明区分模型别名、固定 ID 和组织允许的模型。Enterprise 默认仍为 Opus 5.5，须获准才可选 Opus 5.6。",
      "checkedAt": "2026-12-23"
    },
    "anthropic-holiday-usage-20261223": {
      "url": "https://support.claude.com/en/articles/19096155-holiday-2026-usage-promotion",
      "evidence": "太平洋时间 12 月 21 日 11 时至 2027 年 1 月 3 日 16 时，合资格的个人与组织订阅用量减半计入。个人账号或组织须于 12 月 21 日 10 时前建立。单次手动重置另看订阅开始或加席时间，降档后不可用。不适用于 API、额外积分或第三方云入口。",
      "checkedAt": "2026-12-23"
    },
    "copilot-claude-56-20261223": {
      "url": "https://blog.github.com/changelog/2026-12-21-claude-opus-5-6-and-claude-sonnet-5-6-in-github-copilot/",
      "evidence": "GitHub 公告列明 Pro 仅新增 Sonnet 5.6，Pro+、Max、Business、Enterprise 同时新增 Opus 5.6，正式版分批开放。企业零数据保留须单独获批，其他组织默认关闭 Opus 5.6。",
      "checkedAt": "2026-12-23"
    },
    "copilot-model-access-20261223": {
      "url": "https://docs.github.com/en/copilot/reference/ai-models/supported-models",
      "evidence": "Copilot 官方模型表按订阅和客户端列出支持情况。组织的模型策略与客户端版本仍会限制选择。",
      "checkedAt": "2026-12-23"
    },
    "kimi-code-flash-launch-20261223": {
      "url": "https://www.kimi.com/code/docs/kimi-code/whats-new.html",
      "evidence": "Kimi Code 12 月 21 日更新记录列出 k3.2-flash，支持 100 万上下文以及图片、视频输入。",
      "checkedAt": "2026-12-23"
    },
    "kimi-code-flash-membership-20261223": {
      "url": "https://www.kimi.com/code/docs/kimi-code/membership.html",
      "evidence": "K3.2 Flash 新套餐自 Plus、老套餐自 Andante 开放。新套餐 K3.1 Pro 和 K3 的 1M 上下文及高速版从 Pro 开放。Go 无编程额度。",
      "checkedAt": "2026-12-23"
    },
    "kimi-code-flash-plans-20261223": {
      "url": "https://www.kimi.com/resources/kimi-k3-2-flash-pricing",
      "evidence": "Kimi 会员权益表列明 Plus、Pro、Max、Ultra 可在 Kimi Code 用 /model 切换 K3.2 Flash。",
      "checkedAt": "2026-12-23"
    },
    "qwen-token-35b-update-20261223": {
      "url": "https://platform.qianwenai.com/docs/token-plan/token-plan-product-updates",
      "evidence": "12 月 17 日的产品更新明确个人版和团队版新增 qwen4-35b-a3b。这是套餐接入时间。",
      "checkedAt": "2026-12-23"
    },
    "qwen-token-35b-personal-20261223": {
      "url": "https://platform.qianwenai.com/docs/token-plan/personal/token-plan-personal-overview",
      "evidence": "Token Plan 个人版模型列表包含 qwen4-35b-a3b，支持推理、视觉理解和文本生成。",
      "checkedAt": "2026-12-23"
    },
    "qwen-token-35b-team-20261223": {
      "url": "https://platform.qianwenai.com/docs/token-plan/team/token-plan-team-overview",
      "evidence": "Token Plan 团队版独立模型表列出 qwen4-35b-a3b。各席位按团队版范围判断。",
      "checkedAt": "2026-12-23"
    },
    "opencode-go-flash-fast-20261223": {
      "url": "https://opencode.ai/zen/go/v1/models",
      "evidence": "公开目录中 kimi-k3.2-flash、kimi-k3.1-pro-fast 和 glm-5.3-fast 均有 go、go-plus、go-teams 的用量字段。目录只能证明当前入口，不能证明首发日。",
      "checkedAt": "2026-12-23"
    },
    "opencode-go-usage-scope-20261223": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "官方 Go 文档说明 Go、Go Plus、Go Teams 的订阅入口、共用工作区与额外用量边界。机器可读目录用于逐档核对具体型号。",
      "checkedAt": "2026-12-23"
    },
    "ark-agent-plan-glm53-retirement-20261223": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-model-deprecation-announcement.md",
      "evidence": "Agent Plan 个人版在北京时间 2026-12-22 10:00 停止向未用过 glm-5.3 的用户开放，2027-01-05 14:00 下线。推荐迁移到 glm-5.4。",
      "checkedAt": "2026-12-23"
    },
    "ark-agent-plan-model-list-20261223": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-plan-overview.md",
      "evidence": "Agent Plan 个人版概览分别列出 glm-5.3、glm-5.3-flash 和 glm-5.4。下线公告仅涉及第一款。",
      "checkedAt": "2026-12-23"
    },
    "ark-coding-plan-glm53-retirement-20261223": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/coding-plan-personal-model-deprecation.md",
      "evidence": "Coding Plan 个人版于北京时间 2026-12-22 10:00 限制从未使用过 glm-5.3 的已购用户，2027-01-05 14:00 起下线。",
      "checkedAt": "2026-12-23"
    },
    "ark-coding-plan-model-list-20261223": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/coding-plan-personal-plan-overview.md",
      "evidence": "Coding Plan 个人版支持的模型区分 glm-5.3 与 glm-5.3-flash。迁移前应测试 glm-5.4。",
      "checkedAt": "2026-12-23"
    },
    "official-tc-entitlements-20261225": {
      "url": "https://cloud.tencent.com/document/product/1823/130060",
      "evidence": "腾讯云通用 Token Plan 个人版可用模型表明确 Lite、Standard、Pro、Max 共用模型列表。Hy4.1 flash 的调用 ID 是 hy4-flash，另列 Hy4。Kimi K2.7 Code 计划 2027 年 1 月 7 日下线。DeepSeek 原厂直供服务不享受 TokenHub 的 SLA 保障。",
      "checkedAt": "2026-12-25"
    },
    "official-arkcp-entitlements-20261225": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/coding-plan-personal-model-deprecation",
      "evidence": "Coding Plan 个人版 2026 年 12 月 23 日公告的下线计划跨两行适用。北京时间当天 10 时起，未用过相应模型的购买者停止开用 Kimi K2.8 Preview、DeepSeek V4 Flash，原用户须在 2027 年 1 月 6 日 14 时前迁移。",
      "checkedAt": "2026-12-25"
    },
    "official-arkap-entitlements-20261225": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-model-deprecation-announcement",
      "evidence": "Agent Plan 个人版 2026 年 12 月 23 日公告确认 Kimi K2.8 Preview、DeepSeek V4 Flash 适用同一下线计划。北京时间当天 10 时起未使用过相应模型者不能开用，原用户须在 2027 年 1 月 6 日 14 时前迁移。",
      "checkedAt": "2026-12-25"
    },
    "official-qwl-entitlements-20261225": {
      "url": "https://platform.qianwenai.com/docs/token-plan/token-plan-product-updates",
      "evidence": "2026 年 12 月 23 日功能公告适用于个人版和团队版。支持多密钥，主密钥不可删除，副密钥可以删除。",
      "checkedAt": "2026-12-25"
    },
    "official-qwp-entitlements-20261225": {
      "url": "https://platform.qianwenai.com/docs/token-plan/personal/token-plan-personal-overview",
      "evidence": "个人版四档的 API Key 管理说明确认每个账号 1 主、最多 4 副，合计共用当前订阅 Credits。",
      "checkedAt": "2026-12-25"
    },
    "official-qwt-entitlements-20261225": {
      "url": "https://platform.qianwenai.com/docs/token-plan/team/team-management",
      "evidence": "团队管理页说明每席位最多 5 个 API Key，同一席位共用 Credits，限该成员本人使用。",
      "checkedAt": "2026-12-25"
    },
    "official-qws-entitlements-20261225": {
      "url": "https://platform.qianwenai.com/docs/token-plan/team/token-plan-team-overview",
      "evidence": "团队版订阅与权益表列出标准席位、高级席位与尊享席位，密钥规则按席位适用。",
      "checkedAt": "2026-12-25"
    },
    "kiro-model-access-20261226": {
      "url": "https://kiro.dev/docs/models/",
      "evidence": "模型对照表的 Claude Sonnet 5.6 行在 Pro、Pro+、Pro Max 和 Power 四列打勾，Free 留空。区域为 US，状态为 Experimental，EU 未开放。",
      "checkedAt": "2026-12-26"
    },
    "kiro-sonnet-56-20261224": {
      "url": "https://kiro.dev/changelog/models/sonnet-5-6/",
      "evidence": "Kiro 12 月 24 日在 IDE、CLI、Crew、Web 提供 Claude Sonnet 5.6 实验性支持。个人档列出 Pro、Pro+、Pro Max、Power。Enterprise 另有区域限制。",
      "checkedAt": "2026-12-26"
    },
    "kiro-enterprise-model-profiles-20261226": {
      "url": "https://kiro.dev/docs/models/available-models/",
      "evidence": "Claude Sonnet 5.6 在 Kiro Enterprise 的美国区配置中处于实验阶段。欧盟区配置不可用，推理仅在美国境内进行。启用模型访问管理时须由管理员将其加入允许列表。",
      "checkedAt": "2026-12-26"
    },
    "kiro-enterprise-pool-20261226": {
      "url": "https://kiro.dev/pricing/",
      "evidence": "Kiro 定价说明将团队和企业共享点数的方案列为 Credit pooling，明确新企业客户只提供此方案。",
      "checkedAt": "2026-12-26"
    },
    "glm-v3-cn-end-20261226": {
      "url": "https://docs.bigmodel.cn/cn/coding-plan/overview.md",
      "evidence": "智谱个人版套餐概览中的 Lite、Pro、Max 用量说明列明，GLM-5.3-Flash 限时优惠持续至 2027 年 1 月 31 日。",
      "checkedAt": "2026-12-26"
    },
    "glm-v3-global-end-20261226": {
      "url": "https://docs.z.ai/devpack/overview.md",
      "evidence": "Z.ai 个人版套餐概览中的 Lite、Pro、Max 用量说明列明，GLM-5.3-Flash 限时优惠持续至 2027 年 1 月 31 日。",
      "checkedAt": "2026-12-26"
    },
    "kiro-pool-restriction-20261226": {
      "url": "https://kiro.dev/docs/enterprise/credit-pooling/",
      "evidence": "共享池由组织成员共用，管理员可设置限额。AWS GovCloud（US）的 Kiro 配置不支持共享池。",
      "checkedAt": "2026-12-26"
    },
    "claude-holiday-reset-expired-20261227": {
      "url": "https://support.claude.com/en/articles/19096155-holiday-2026-usage-promotion",
      "evidence": "官方帮助页写明手动重置须在太平洋时间 12 月 24 日 11:59pm 前使用，对应北京时间 2026-12-25 15:59。用量减半计入仍持续到太平洋时间 2027 年 1 月 3 日 16:00。",
      "checkedAt": "2026-12-27"
    },
    "ark-coding-overview-20261227": {
      "url": "https://docs.volcengine.com/docs/ark/coding-plan-personal-plan-overview?lang=zh",
      "evidence": "Coding Plan 个人版概览最近更新 2026.12.24 15:19:30。模型表列出 kimi-k3.2-flash、doubao-seed-2.2-turbo、coze-2.2-turbo。页面没有月费。 deepseek-v4.1-flash-economy 单独列出，注明已更新至 1214 版本。",
      "checkedAt": "2026-12-27"
    },
    "ark-agent-overview-20261227": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh",
      "evidence": "Agent Plan 个人版概览最近更新 2026.12.24 23:07:27。Small、Medium、Large、Max 均列出 kimi-k3.2-flash、doubao-seed-2.2-turbo、coze-2.2-turbo。目录月价仍为 40/200/500/1000 元。 deepseek-v4.1-flash-economy 单独列出，注明已更新至 1214 版本。",
      "checkedAt": "2026-12-27"
    },
    "devin-appstore-iap-20261227": {
      "url": "https://apps.apple.com/us/app/devin/id6803634474",
      "evidence": "美国 App Store 列出内购 Pro $25.99、Max $259.99，应用本身免费。页面未标明内购周期。官网定价页仍列 Pro 每月 20 美元、Max 每月 200 美元。",
      "checkedAt": "2026-12-27"
    },
    "devin-pricing-20261227": {
      "url": "https://devin.ai/pricing",
      "evidence": "官网定价页仍列 Free $0、Pro $20 per month、Max $200 per month、Teams $80 per month。",
      "checkedAt": "2026-12-27"
    },
    "devin-mobile-20261227": {
      "url": "https://devin.ai/mobile",
      "evidence": "官方移动页介绍 iPhone 与 iPad 上的 Devin 会话、通知、审查合并和语音，没有写出月费。",
      "checkedAt": "2026-12-27"
    },
    "opencode-go-docs-20261227": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "Go 文档仍列 Go $10/month、Go Plus $40/month、Go Teams $20/member/month。Jev 1.16 五折至 2026-12-31。隐私表列出 SubQ Savant 1.5 与 Hy4.1 flash。 隐私表列出 SubQ Savant 1.5 数据保留 30 天，Hy4.1 flash 为 0 天。",
      "checkedAt": "2026-12-27"
    },
    "opencode-go-models-20261227": {
      "url": "https://opencode.ai/inference/go/v1/models",
      "evidence": "模型 ID hy4-flash 显示为 Hy4.1 flash。subq-savant-1.5 在 Go、Go Plus、Go Teams 的月度美元上限分别为 30、120、35，jev-1.16 分别为 10、40、15。两者的 limited_regions 均为 true。",
      "checkedAt": "2026-12-27"
    },
    "step-plan-pricing-20261227": {
      "url": "https://platform.stepfun.com/docs/zh/step-plan/pricing",
      "evidence": "DeepSeek V4.1 Flash 与 Step 系列共用余额，每月上限为套餐月度 Credit 的 10%。所有 Credit 套餐调用该模型均高峰 2 倍、低谷 1 倍。高峰为北京时间周一至周五 09:00–12:00、14:00–18:00，中国法定节假日除外。Mini 和原 40,000M Max 仅保留老用户适用条件。",
      "checkedAt": "2026-12-27"
    },
    "antigravity-plans-20261227": {
      "url": "https://antigravity.google/docs/plans/",
      "evidence": "所有个人档包含 Antigravity Mobile 的 Android 与 iOS 应用，按同一账号额度池扣减。Free 与 Google AI Plus 为周额度。付费 Pro 与 Ultra 每五小时刷新，受周上限约束，试用资格另计。",
      "checkedAt": "2026-12-27"
    },
    "ark-coding-model-release-20261227": {
      "url": "https://docs.volcengine.com/docs/ark/coding-plan-personal-model-release?lang=zh",
      "evidence": "Coding Plan 个人版模型上线公告的 202612 表在 12.23 列出 kimi-k3.2-flash、doubao-seed-2.2-turbo 和 coze-2.2-turbo。仅确认套餐接入日。",
      "checkedAt": "2026-12-27"
    },
    "ark-agent-model-release-20261227": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-model-release?lang=zh",
      "evidence": "Agent Plan 个人版 202612 上线表的 12.23 行列出相同的三款模型。概览的更新时间与模型接入日分开。",
      "checkedAt": "2026-12-27"
    },
    "step-plan-overview-20261227": {
      "url": "https://platform.stepfun.com/docs/zh/step-plan/overview",
      "evidence": "Step Plan 概述明确列出 Step 5、Step 3.7 Flash、Step 3.5 Flash、Step 3.5 Flash 2603 和 DeepSeek V4.1 Flash。历史按请求计量的 Coding Plan 单列。",
      "checkedAt": "2026-12-27"
    },
    "step-model-deepseek-v41-20261227": {
      "url": "https://platform.stepfun.com/docs/zh/guides/models/deepseek-v4-1-flash",
      "evidence": "模型 ID 为 deepseek-v4.1-flash，未标 1214。Step Plan 套餐月度使用上限为月度总 Credit 的 10%。",
      "checkedAt": "2026-12-27"
    },
    "step-renewal-20261227": {
      "url": "https://platform.stepfun.com/docs/zh/step-plan/auto-renewal",
      "evidence": "自动续费按开通时弹窗价格执行，通常在到期前约 24 小时扣款。",
      "checkedAt": "2026-12-27"
    },
    "freebuff-privacy-effective-20261227": {
      "url": "https://freebuff.com/privacy-policy",
      "evidence": "2026-11-25 更新的隐私政策于 2026-12-26 生效。部分模型会为训练收集提示、项目数据和智能体轨迹，可向第三方分享、许可或出售这些数据。部分地区及使用 VPN 或代理时仅可用这类模型。广告个性化另列。",
      "checkedAt": "2026-12-27"
    },
    "model-cc-20261227": {
      "url": "https://commandcode.ai/pricing",
      "evidence": "Go 档的模型列表明确写 DeepSeek V4.1 Flash 1214 (latest)，该型号上限为 $10。页面写有额外手续费和仅经 Moat 接入 API 的限制。未将 Max 的信息套用到其他档。",
      "checkedAt": "2026-12-27"
    },
    "model-alipersonal-20261227": {
      "url": "https://help.aliyun.com/zh/model-studio/token-plan-personal-overview",
      "evidence": "个人版的支持模型表在 DeepSeek 标签下分别列出 deepseek-v4.1-flash、deepseek-v4.1-flash-1017 与 deepseek-v4.1-flash-1214。",
      "checkedAt": "2026-12-27"
    },
    "model-aliteam-20261227": {
      "url": "https://help.aliyun.com/zh/model-studio/token-plan-team-overview",
      "evidence": "团队版三个席位档共用的支持模型表，在 DeepSeek 标签下分列 deepseek-v4.1-flash、deepseek-v4.1-flash-1017 和 deepseek-v4.1-flash-1214。",
      "checkedAt": "2026-12-27"
    },
    "model-aliupdates-20261227": {
      "url": "https://help.aliyun.com/zh/model-studio/token-plan-product-updates",
      "evidence": "功能更新页 2026-10-19 记录 1017 加入个人版。1214 的公告明确个人版和团队版。具体入口以当前两张权益表为准。",
      "checkedAt": "2026-12-27"
    },
    "qwen-personal-hours-20261228": {
      "url": "https://platform.qianwenai.com/docs/token-plan/personal/token-plan-personal-overview",
      "evidence": "个人版四档月费分别为 39、79、139、312 元。Lite 和 Essential 限首次购买的新客价至 2027 年 1 月 1 日零点（UTC+8）。个人版模型表列出 deepseek-v4-pro-0813、deepseek-v4-flash-0731 等五款可享限时空闲五折的型号。高峰为 UTC+8 工作日周一至周五 9:00–12:00、14:00–18:00，周末含调休补班及中国法定节假日全天空闲。qwen3.8-max 和 qwen3.8-flash 在 22:00 至次日 08:00 另享限时四折，该行没有单列时区。",
      "checkedAt": "2026-12-28"
    },
    "aliyun-personal-hours-20261228": {
      "url": "https://help.aliyun.com/zh/model-studio/token-plan-personal-overview",
      "evidence": "百炼个人版列出相同的五款 DeepSeek 型号和空闲时段规则，另列两款 Qwen3.8 的夜间折扣。加油包 100 元含 20,000 Credits，有效期一个月。",
      "checkedAt": "2026-12-28"
    },
    "qwen-team-hours-20261228": {
      "url": "https://platform.qianwenai.com/docs/token-plan/team/token-plan-team-overview",
      "evidence": "团队版三档席位月费分别为 150、550、1298 元，月额度分别为 25,000、100,000、250,000 Credits。模型表列出 qwen3.8-max、qwen3.8-flash、deepseek-v4-pro-0813、deepseek-v4-flash-0731。五款指定 DeepSeek 型号限时空闲五折，时段与个人版一致。未见团队版夜间四折说明。",
      "checkedAt": "2026-12-28"
    },
    "aliyun-team-hours-20261228": {
      "url": "https://help.aliyun.com/zh/model-studio/token-plan-team-overview",
      "evidence": "百炼团队版列出相同的席位价格和空闲时段五折规则。共享用量包 5000 元含 625,000 Credits。",
      "checkedAt": "2026-12-28"
    },
    "qwen-updates-wording-20261228": {
      "url": "https://platform.qianwenai.com/docs/token-plan/token-plan-product-updates",
      "evidence": "12 月 15 日的公告说明 deepseek-v4.1-flash-1214 接入个人版和团队版，现行原文写限时空闲时段五折，具体时间以两版权益页为准。12 月 23 日增加副密钥，额度仍按个人账号或团队席位共享。",
      "checkedAt": "2026-12-28"
    },
    "ark-agent-small-models-20261228": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh",
      "evidence": "Agent Plan 个人版模型表在 Small、Medium、Large、Max 四列均标明支持 kimi-k3.2-flash、doubao-seed-2.2-turbo、coze-2.2-turbo。四档月费分别为 40、200、500、1000 元。",
      "checkedAt": "2026-12-28"
    },
    "ark-agent-availability-20261228": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-model-release?lang=zh",
      "evidence": "方舟 Agent Plan 个人版 12 月 23 日的上线表列出三款型号，按套餐接入日期记录。",
      "checkedAt": "2026-12-28"
    },
    "qianfan-token-plan-page-20261229": {
      "url": "https://cloud.baidu.com/product/qianfan_home/token_plan_personal.html",
      "evidence": "产品页积分制卡片仍展示 Mini ¥4.9、Lite ¥19.9、Standard ¥49.9、Pro ¥99.9、Max ¥299.9。Lite、Pro、Max 卡片仍写双12·首月5折。Mini 写限时5折特惠。Standard 卡片显示 23,760 积分/月。",
      "checkedAt": "2026-12-29"
    },
    "qianfan-token-plan-docs-20261229": {
      "url": "https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6",
      "evidence": "文档更新时间 2026-12-22。常规定价表仍为 Mini 9.9、Lite 39、Standard 100、Pro 200、Max 600。活动二写积分制新客首购五折、老客首次续费六折，有效期 2026-11-23 23:59 至 2027-01-14 23:59；首购价 Mini 4.9、Lite 19.9、Standard 49.9、Pro 99.9、Max 299.9。老客续费 Lite 39、Standard 69.9、Pro 139.9、Max 459.9，可续费套餐失效日期在 2028-12-31 23:59 之前。活动三 Mini 特惠至 2026-12-31 23:59，另赠 1,000 次搜索，套餐失效须在 2027-01-31 之前。",
      "checkedAt": "2026-12-29"
    },
    "ark-agent-discount-economy-20261228": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-model-discount.md",
      "evidence": "Agent Plan 个人版活动表将 deepseek-v4.1-flash-economy 列为长期活动，写明抵扣系数降至 0.6，即在现有抵扣系数基础上享 3 折优惠。kimi-k3.2-flash 自 2026-12-23 00:00:00 至 2027-01-05 23:59:59 系数为 0.75。minimax-m4 仍列在进行中，截止 2026-12-21 23:59:59，系数为 1.6。",
      "checkedAt": "2026-12-28"
    },
    "ark-coding-discount-economy-20261228": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/coding-plan-personal-model-discount.md",
      "evidence": "Coding Plan 个人版活动表写明 deepseek-v4.1-flash-economy 长期可用量与 Agent Plan 3 折抵扣活动期间相当。kimi-k3.2-flash 自 2026-12-23 00:00:00 至 2027-01-05 23:59:59，可用量与 Agent Plan 75 折活动期间相当。Coding Plan 活动表未列 minimax-m4。",
      "checkedAt": "2026-12-28"
    },
    "ark-agent-overview-m4-list-20261228": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh",
      "evidence": "Agent Plan 个人版概览最近更新 2026.12.27 19:54:18。目录月价仍为 40、200、500、1000 元。进行中活动名单列出 Auto、minimax-m4、glm-5.4、deepseek-v4.1-flash、deepseek-v4.1-flash-1214、deepseek-v4.1-flash-economy、kimi-k2.8-preview、kimi-k3.1-pro，并写具体规则以抵扣活动页为准。勾选自动续费后每次默认续 1 个月。",
      "checkedAt": "2026-12-28"
    },
    "ark-coding-overview-promo-20261228": {
      "url": "https://docs.volcengine.com/docs/ark/coding-plan-personal-plan-overview?lang=zh",
      "evidence": "Coding Plan 个人版概览最近更新仍为 2026.12.24 15:19:30。进行中活动覆盖 Auto、glm-5.4、deepseek-v4.1-flash、1214、economy、kimi-k2.8-preview、kimi-k3.1-pro，未列 minimax-m4。页面没有月费。",
      "checkedAt": "2026-12-28"
    },
    "opencode-go-teams-prorate-20261228": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "Go Teams 仍为每名成员每月 20 美元，从 1 名成员起，仅按月计费。中途加入的成员按本周期剩余天数折算 20 美元，最低 1 美元，并获得对应比例的月度额度，其后按 20 美元续费并获得完整额度。服务账号不在覆盖范围。Go 与 Go Plus 月费仍为 10 美元和 40 美元。",
      "checkedAt": "2026-12-28"
    },
    "opencode-go-docs-20261229": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "Go 文档仍列 Go $10/month、Go Plus $40/month、Go Teams $20/member/month。5 小时仍为月额度 20%，每周仍为 50%。Jev 1.16 五折至 2026-12-31。隐私表列出 SubQ Savant 1.5 与 SubQ Savant 1.4，均不用于训练、数据保留 30 天。文档不再把 Savant 1.4 写成 Free。Iceman Contributor Free 与 Beam Contributor 仍标免费。",
      "checkedAt": "2026-12-29"
    },
    "opencode-go-models-20261229": {
      "url": "https://opencode.ai/inference/go/v1/models",
      "evidence": "subq-savant-1.4 显示名 SubQ Savant 1.4，标价每百万 tokens 输入 $0.10、缓存读取 $0.01、输出 $0.50，monthly_usage 为 go 60、go-plus 240、go-teams 65，limited_regions true。subq-savant-1.5 同样为 60/240/65，标价相同。jev-1.16 仍为 10/40/15。iceman-contributor-free 与 beam-contributor 的 monthly_usage 仍为 null，标价为 0。",
      "checkedAt": "2026-12-29"
    },
    "qwen-image-plan-20261231": {
      "url": "https://platform.qianwenai.com/docs/token-plan/token-plan-product-updates",
      "evidence": "2026 年 12 月 30 日的产品动态明确个人版与团队版均已支持 qwen-image-3.5，可文生图和图生图。",
      "checkedAt": "2026-12-31"
    },
    "qwen-image-personal-20261231": {
      "url": "https://platform.qianwenai.com/docs/token-plan/personal/token-plan-personal-overview",
      "evidence": "个人版概览列出 Lite、Essential、Standard、Pro 四档，共用的模型清单列出 qwen-image-3.5 用于图片生成。",
      "checkedAt": "2026-12-31"
    },
    "qwen-image-team-20261231": {
      "url": "https://platform.qianwenai.com/docs/token-plan/team/token-plan-team-overview",
      "evidence": "团队版概览列出标准、高级、尊享席位，支持的模型表明确列出 qwen-image-3.5 用于图片生成。",
      "checkedAt": "2026-12-31"
    },
    "qwen-image-entry-20261231": {
      "url": "https://platform.qianwenai.com/docs/token-plan/best-practices/image-generation",
      "evidence": "接入图像生成模型须使用订阅对应的 API Key。qwen-image-3.5 支持文生图和图生图，按实际输出图片数量计量，具体用量以控制台为准。",
      "checkedAt": "2026-12-31"
    },
    "ark-seedaudio-release-20261231": {
      "url": "https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-model-release.md",
      "evidence": "个人版上线公告将 doubao-seed-audio-1.5 列在 12 月 29 日的语音模型更新。",
      "checkedAt": "2026-12-31"
    },
    "ark-seedaudio-tier-20261231": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh",
      "evidence": "个人版概览的 doubao-seed-audio-1.5 行在 Small、Medium 两列为空心圆，Large 和 Max 两列标注支持。逐一比对两档已有型号并补充结构化清单，排除自动路由和标记即将下线的旧型号。",
      "checkedAt": "2026-12-31"
    },
    "ark-seedaudio-entry-20261231": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-voice-model?lang=zh",
      "evidence": "音频生成模型参数使用 doubao-seed-audio-1.5，调用要同时使用 Agent Plan 专属 API Key 和接口地址，误用可能失败或产生额外费用。",
      "checkedAt": "2026-12-31"
    },
    "codearts-personal-benefits-20270101": {
      "url": "https://support.huaweicloud.com/price-codeartsagent/codeartsagent_billing_0029.html",
      "evidence": "个人订阅页列明各档基础积分。每日签到和新用户注册活动均至北京时间 2027 年 2 月 28 日 23:59:59。新用户注册赠送 300 积分，发放后有效期 30 天。体验版不能购买个人积分包。",
      "checkedAt": "2027-01-01"
    },
    "codearts-daily-checkin-20270101": {
      "url": "https://support.huaweicloud.com/offers-codeartsagent/codeartsagent_offers_0004.html",
      "evidence": "已升级到积分计费模式的个人版用户可每日签到。体验、轻享各 50 积分，畅享、优享各 100 积分，尊享 150 积分。签到积分当日有效，活动至北京时间 2027 年 2 月 28 日 23:59:59。",
      "checkedAt": "2027-01-01"
    },
    "qianwen-token-personal-new-user-20270101": {
      "url": "https://platform.qianwenai.com/docs/token-plan/personal/token-plan-personal-overview",
      "evidence": "个人版 Lite 和 Essential 的新客限时价写至 2027 年 1 月 1 日 00:00:00（UTC+8），未见延期说明。",
      "checkedAt": "2027-01-01"
    },
    "qianfan-mini-campaign-20270101": {
      "url": "https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6",
      "evidence": "活动三的 Mini 尝鲜和额外 1,000 次百度 AI 搜索截至 2026 年 12 月 31 日 23:59 下单。活动二积分制新客首购另列至 2027 年 1 月 14 日 23:59。",
      "checkedAt": "2027-01-01"
    },
    "ark-small-medium-invitation-20270101": {
      "url": "https://docs.volcengine.com/docs/ark/agent-plan-personal-small-medium-invitation?lang=zh",
      "evidence": "Small 和 Medium 邀请活动为 2026 年 7 月 24 日至 12 月 31 日，只适用于符合条件的首次订阅订单应付金额，最多一次。",
      "checkedAt": "2027-01-01"
    },
    "qianfan-mini-public-page-20270101": {
      "url": "https://cloud.baidu.com/product/qianfan_home/token_plan_personal.html",
      "evidence": "产品页仍展示 Mini 尝鲜，未单列赠送搜索的续期说明。活动截止按个人版文档区分。",
      "checkedAt": "2027-01-01"
    },
    "ark-small-medium-public-page-20270101": {
      "url": "https://www.volcengine.com/activity/agentplan",
      "evidence": "产品页仍展示邀请入口和好友首次订阅额外 9.5 折，未核实过期后订单能否叠加。",
      "checkedAt": "2027-01-01"
    },
    "typesafe-jev-help-20270102": {
      "url": "https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost",
      "evidence": "帮助中心写 Jev 标准价为每百万输入 tokens $0.042，输出免费。Jev 1.16（jev-1.16.0）五折至 2026-12-31（UTC），介绍价 $0.021。标准价自 2027-01-01 00:00 UTC 起自动适用。",
      "checkedAt": "2027-01-02"
    },
    "typesafe-jev-models-20270102": {
      "url": "https://docs.typesafe.ai/models",
      "evidence": "模型文档写 Jev 1.16 五折至 2026-12-31（UTC），介绍价每百万输入 tokens $0.021。标准价 $0.042 自 2027-01-01 00:00 UTC 起自动适用。输出仍免费。",
      "checkedAt": "2027-01-02"
    },
    "typesafe-jev-pricing-20270102": {
      "url": "https://typesafe.ai/pricing",
      "evidence": "定价页现列每百万输入 tokens $0.042，输出免费。页面仍写 Jev 1.16 Launch Celebration：仅 jev-1.16.0，五折至 2026-12-31（UTC）。",
      "checkedAt": "2027-01-02"
    },
    "opencode-go-jev-docs-20270102": {
      "url": "https://opencode.ai/docs/console/go/",
      "evidence": "OpenCode Go 的 Jev 1.16 与 1.14 均属决策模型。每百万输入标价 $0.042，输出免费。两款各按所在档位共用额度。隐私表中 DeepSeek V4.1 Flash 1214 和 V4 Pro 的零保留协议按月续签，本期写至 2027 年 1 月 31 日。",
      "checkedAt": "2027-01-02"
    },
    "opencode-go-jev-models-20270102": {
      "url": "https://opencode.ai/inference/go/v1/models",
      "evidence": "模型接口 jev-1.16 输入底价仍为 $0.021，输出 0，并带 date gte 2027-01-01 的 2 倍乘数，乘数日期未标时区。jev-1.14 输入为 $0.042。两型号月上限均为 Go 10、Go Plus 40、Go Teams 15。 两款均标有限制地区。",
      "checkedAt": "2027-01-02"
    }
  },
  "rows": {
    "plan:plan-0001": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "claude-plans"
      ],
      "reason": "与官方原币种标价核对；税费及地区实付以结账页为准。"
    },
    "plan:plan-0002": {
      "status": "changed",
      "checkedAt": "2026-11-06",
      "sourceIds": [
        "claude-personal-pricing-20261106",
        "claude-code-limits-20261106"
      ],
      "reason": "官网列出月付 $20 或年付 $200；核实聊天与 Claude Code 共用 5 小时和周额度，补充超额付费选项。"
    },
    "plan:plan-0003": {
      "status": "changed",
      "checkedAt": "2026-11-06",
      "sourceIds": [
        "claude-personal-pricing-20261106",
        "claude-code-limits-20261106",
        "claude-max-plan-20261106"
      ],
      "reason": "官方现名 Max，每月 $100。5 小时与每周额度均为 Pro 的 5 倍。"
    },
    "plan:plan-0004": {
      "status": "changed",
      "checkedAt": "2026-11-06",
      "sourceIds": [
        "claude-personal-pricing-20261106",
        "claude-code-limits-20261106",
        "claude-ultra-plan-20261106"
      ],
      "reason": "原 Max 20x 自动迁移到 Ultra，网页月价 $200。每周为 Pro 的 10 倍，已验证账户免 5 小时限制。"
    },
    "plan:plan-0005": {
      "status": "changed",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "claude-plans-20261013",
        "claude-api-credits-20261013"
      ],
      "reason": "标准席 $25（年付 $20）不变；补充每席 $20/月 API 赠额，全团队合并封顶 $500/月。"
    },
    "plan:plan-0006": {
      "status": "changed",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "claude-plans-20261013",
        "claude-api-credits-20261013"
      ],
      "reason": "Premium 席 $125（年付 $100）不变；补充每席 $100/月 API 赠额（与标准席位合并计入团队池）。"
    },
    "plan:plan-0007": {
      "status": "verified",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "claude-plans-20261013"
      ],
      "reason": "年付 $20/席/月不变；Enterprise 不适用 Max/Team 的月度 API 赠额。"
    },
    "plan:plan-0008": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "openai-plans"
      ],
      "reason": "与官方原币种标价核对；税费及地区实付以结账页为准。"
    },
    "plan:plan-0009": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "openai-plans"
      ],
      "reason": "与官方原币种标价核对；税费及地区实付以结账页为准。"
    },
    "plan:plan-0010": {
      "status": "changed",
      "checkedAt": "2026-12-12",
      "sourceIds": [
        "official-9282ec36a080b5645cbc"
      ],
      "reason": "定价页同时列明月付金额和 GPT-6.3 Astra 的本地消息估算，补充每 5 小时 18–150 条的范围。仅适用于 Plus 与 Business 标准席位。"
    },
    "plan:plan-0011": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-aca443ad290c7503c99a",
        "review-05acf220c53fc58a99"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0012": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-12ed40273cfa7bc7144c",
        "review-05acf220c53fc58a99",
        "review-c53c0e8d0f5a013643"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0013": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-579980245348ebf82530",
        "review-05acf220c53fc58a99",
        "review-70c20e7fe066e0602f",
        "review-c53c0e8d0f5a013643"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0014": {
      "status": "changed",
      "checkedAt": "2026-12-12",
      "sourceIds": [
        "official-869d06a964d9d79dd35f"
      ],
      "reason": "定价页同时列明月付金额和 GPT-6.3 Astra 的本地消息估算，补充每 5 小时 18–150 条的范围。仅适用于 Plus 与 Business 标准席位。"
    },
    "plan:plan-0015": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "review-b18899b8337e31d67f"
      ],
      "reason": "官网逐项核对。"
    },
    "plan:plan-0016": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "google-ai-us-20261213",
        "antigravity-personal-20261213"
      ],
      "reason": "核对 Plus 400 GB 月价及 Antigravity 基础额度。"
    },
    "plan:plan-0017": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "google-one-us-comparison-20261213",
        "antigravity-limits-20261213",
        "antigravity-pricing-20261213",
        "antigravity-personal-20261213"
      ],
      "reason": "核对 Google One 美国个人方案对比表和 Antigravity 独立限流规则。"
    },
    "plan:plan-0018": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "google-one-us-comparison-20261213",
        "antigravity-limits-20261213",
        "antigravity-pricing-20261213",
        "antigravity-personal-20261213"
      ],
      "reason": "核对 Google One 美国个人方案对比表和 Antigravity 独立限流规则。"
    },
    "plan:plan-0019": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "google-one-us-comparison-20261213",
        "antigravity-limits-20261213",
        "antigravity-pricing-20261213",
        "antigravity-personal-20261213"
      ],
      "reason": "核对 Google One 美国个人方案对比表和 Antigravity 独立限流规则。"
    },
    "plan:plan-0020": {
      "status": "retired",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "google-consumer-code-assist-retirement-20261130"
      ],
      "reason": "根据 Google 官方终止服务时间表复核订阅资格、工具和适用范围。"
    },
    "plan:plan-0021": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "codeassist-review-20261216",
        "casunset-review-20261216"
      ],
      "reason": "已核对公开的月承诺与 12 个月承诺单席费率，仅供存量合同核对。"
    },
    "plan:plan-0022": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "codeassist-review-20261216",
        "casunset-review-20261216"
      ],
      "reason": "已核对公开的月承诺与 12 个月承诺单席费率，仅供存量合同核对。"
    },
    "plan:plan-0023": {
      "status": "changed",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-overview-20261013",
        "xai-x-subscription-pricing-20261013"
      ],
      "reason": "官方公告：新用户的免费档改为 X Subscription Free（含 Cursor 编程 Agent 入门额度），本条作为同一免费档的旧入口指向新条目，不再单独展示。"
    },
    "plan:plan-0024": {
      "status": "unverified",
      "checkedAt": "2026-11-06",
      "sourceIds": [
        "xai-plan-api-pricing-20261106",
        "xai-legacy-build-web-20261106",
        "xai-grok-bot-legacy-20261106"
      ],
      "reason": "现行新购入口为 X Subscription。原 Lite 账户可用面向全档的网页 Build，无法关联 Grok Bot。本次没有可确认其网页续费金额的官方价目，历史价保留待核。"
    },
    "plan:plan-0025": {
      "status": "changed",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-overview-20261013"
      ],
      "reason": "官方 10-12 公告：原 SuperGrok 套餐不再接受新注册，现有用户可保留原价与权益；新用户改购 X Subscription。月价 $30 为原有核实值。"
    },
    "plan:plan-0026": {
      "status": "changed",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-overview-20261013"
      ],
      "reason": "官方 10-12 公告：原 SuperGrok 套餐不再接受新注册，现有用户可保留原价与权益；新用户改购 X Subscription。月价 $100 为原有核实值。"
    },
    "plan:plan-0027": {
      "status": "unverified",
      "checkedAt": "2026-11-06",
      "sourceIds": [
        "xai-plan-api-pricing-20261106",
        "xai-legacy-build-web-20261106",
        "xai-grok-bot-legacy-20261106"
      ],
      "reason": "原 Heavy 账户可保留 Grok Build，仍可关联 Grok Bot。新用户使用统一订阅，本次没有可确认 Heavy 网页续费金额的官方价目，历史价保留待核。"
    },
    "plan:plan-0028": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "vibe-free-20261213"
      ],
      "reason": "核对 Vibe 免费档，移除未确认的固定 API 赠额。"
    },
    "plan:plan-0029": {
      "status": "changed",
      "checkedAt": "2026-12-11",
      "sourceIds": [
        "official-mistral-pricing-20261211"
      ],
      "reason": "Pro 月费仍为 $14.99。学生价不再是 $5.99/月；官网结构化报价改为 Vibe Education $0，仅限已验证学生，最长 12 个月。"
    },
    "plan:plan-0030": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "mistral-plans"
      ],
      "reason": "与官方原币种标价核对；税费及地区实付以结账页为准。"
    },
    "plan:plan-0031": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "zai-review-20261216"
      ],
      "reason": "按个人档核实月费与年付折月，未复核季度及全年结账金额。"
    },
    "plan:plan-0032": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "zai-review-20261216"
      ],
      "reason": "按个人档核实月费与年付折月，未复核季度及全年结账金额。"
    },
    "plan:plan-0033": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "zai-review-20261216"
      ],
      "reason": "按个人档核实月费与年付折月，未复核季度及全年结账金额。"
    },
    "plan:plan-0034": {
      "status": "retired",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "zai-transition"
      ],
      "reason": "官方确认V1结束自动续订；历史数字仅供追溯，当前不能购买。"
    },
    "plan:plan-0035": {
      "status": "retired",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "zai-transition"
      ],
      "reason": "官方确认V1结束自动续订；历史数字仅供追溯，当前不能购买。"
    },
    "plan:plan-0036": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "zai-legacy"
      ],
      "reason": "官方确认仅存量续费，但未公开存量价格，不能套用V3当前价。"
    },
    "plan:plan-0037": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "zai-legacy"
      ],
      "reason": "官方确认仅存量续费，但未公开存量价格，不能套用V3当前价。"
    },
    "plan:plan-0038": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "zai-legacy"
      ],
      "reason": "官方确认仅存量续费，但未公开存量价格，不能套用V3当前价。"
    },
    "api:Anthropic|Claude Sonnet 5.5": {
      "status": "changed",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "claude-api-20261013"
      ],
      "reason": "输入 $2、输出 $10 不变；缓存命中自 2026-10-07 起由 $0.20 降至 $0.10。"
    },
    "api:Anthropic|Claude Sonnet 5": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "claude-api"
      ],
      "reason": "核对标准短上下文/低峰原币种单价；单位每百万tokens。"
    },
    "api:Anthropic|Claude Opus 5.5": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "claude-api"
      ],
      "reason": "核对标准短上下文/低峰原币种单价；单位每百万tokens。"
    },
    "api:OpenAI|gpt-6-astra": {
      "status": "verified",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "openai-ultrafast-api-20261013"
      ],
      "reason": "标准价 $10/$50、缓存 $1 不变；补充 Ultrafast 服务档价格。"
    },
    "api:OpenAI|gpt-6.1-sol": {
      "status": "verified",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "openai-ultrafast-api-20261013"
      ],
      "reason": "标准价 $2/$10、缓存 $0.10 不变；补充 10-08 起的 Ultrafast 服务档价格（标准价 6 倍），不改标准价。"
    },
    "api:OpenAI|gpt-6-sol": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "openai-sol"
      ],
      "reason": "核对标准短上下文/低峰原币种单价；单位每百万tokens。"
    },
    "api:OpenAI|gpt-6-luna": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "openai-api"
      ],
      "reason": "核对标准短上下文/低峰原币种单价；单位每百万tokens。"
    },
    "api:OpenAI|gpt-5.6-sol": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "openai-api"
      ],
      "reason": "核对标准短上下文/低峰原币种单价；单位每百万tokens。"
    },
    "api:OpenAI|gpt-5.6-terra": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "openai-terra"
      ],
      "reason": "核对标准短上下文/低峰原币种单价；单位每百万tokens。"
    },
    "api:OpenAI|gpt-5.6-luna": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "openai-luna"
      ],
      "reason": "核对标准短上下文/低峰原币种单价；单位每百万tokens。"
    },
    "api:OpenAI|gpt-5.3-codex（编程向）": {
      "status": "changed",
      "checkedAt": "2026-10-15",
      "sourceIds": [
        "openai-codex53-deprecation-20261015",
        "openai-codex53-model-20261015"
      ],
      "reason": "补充已弃用和未来 API 下线日期；当前仍可调用且价格不变。"
    },
    "api:Google|Gemini 3.1 Pro Preview": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "google-api"
      ],
      "reason": "核对标准短上下文/低峰原币种单价；单位每百万tokens。"
    },
    "api:Z.ai|GLM-5.3": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "zai-api"
      ],
      "reason": "核对标准短上下文/低峰原币种单价；单位每百万tokens。"
    },
    "api:DeepSeek|deepseek-flash (V4.1-Flash)": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "deepseek-api"
      ],
      "reason": "核对标准短上下文/低峰原币种单价；单位每百万tokens。"
    },
    "api:DeepSeek|deepseek-v4-pro (V4-Pro-0813)": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "deepseek-api"
      ],
      "reason": "核对标准短上下文/低峰原币种单价；单位每百万tokens。"
    },
    "payg:DeepSeek|deepseek-flash": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "deepseek-api"
      ],
      "reason": "核对输入、输出和缓存命中原币种刊例。"
    },
    "payg:DeepSeek|deepseek-v4-pro": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "deepseek-api"
      ],
      "reason": "核对输入、输出和缓存命中原币种刊例。"
    },
    "payg:Z.ai|GLM-5.3": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "zai-api"
      ],
      "reason": "核对输入、输出和缓存命中原币种刊例。"
    },
    "payg:Z.ai|GLM-5.3-Flash": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "zai-api"
      ],
      "reason": "核对输入、输出和缓存命中原币种刊例。"
    },
    "plan:plan-0039": {
      "status": "changed",
      "checkedAt": "2026-10-15",
      "sourceIds": [
        "opencode-console-models-20261015"
      ],
      "reason": "同步官方 V2 Console 文档入口与模型目录；无月费，不将PAYG的null写成免费。"
    },
    "plan:plan-0040": {
      "status": "changed",
      "checkedAt": "2026-12-10",
      "sourceIds": [
        "official-opencode-go-20261210",
        "official-opencode-models-20261204"
      ],
      "reason": "官网写出 12 个月预付 108 美元，折合每月 9 美元；3 个月与 6 个月金额写入备注。月费仍为 10 美元。"
    },
    "plan:plan-0041": {
      "status": "custom",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-opencode-enterprise"
      ],
      "reason": "官网仅提供按席位定制报价，没有可公开确认的月费或年费，保持两者 null。"
    },
    "plan:plan-0042": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-r4"
      ],
      "reason": "现行官网没有 $5 Starter，既有已下架说明保留；官网未给出旧档 $5 价格或明确永久退役公告，无法独立重新确认旧价与退役状态。"
    },
    "plan:plan-0043": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "r4-packages-20261213"
      ],
      "reason": "核对 30 天预付包的面值、并发与公开购买入口。"
    },
    "plan:plan-0044": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "r4-packages-20261213"
      ],
      "reason": "核对 30 天预付包的面值、并发与公开购买入口。"
    },
    "plan:plan-0045": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "r4-packages-20261213"
      ],
      "reason": "核对 30 天预付包的面值、并发与公开购买入口。"
    },
    "plan:plan-0046": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-e3ff2f874c9d1886b3f8"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0047": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-34a4f33af6edeefd52e4"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0048": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-7b3bceca98aba19fd9ce"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0049": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-64528ccd7bacfe401e8b"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0050": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-zenmux-payg"
      ],
      "reason": "确认美元充值制：1 Credit=$1 API 用量，起充 $5，最高 $25,000；没有固定月订阅或年付月均价。此项仅确认计费与价格口径，未重新确认库存中的赠送比例。"
    },
    "plan:plan-0051": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "packy-quota-20261216",
        "packy-market-20261216"
      ],
      "reason": "核实按量充值换算规则。未实际充值，最低金额及各账户可用倍率待核。"
    },
    "plan:plan-0052": {
      "status": "retired",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-packy-codex"
      ],
      "reason": "官网实际渲染明确已停售并引导 PackyAPI 按量使用。现存 ¥60 来自历史社区限购券，无法与页面残留的美元档对应，不换算或改写历史数字，也不作为当前可购买价格。"
    },
    "plan:plan-0053": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-aicodemirror-unreachable"
      ],
      "reason": "官方定价端点及主站本次均无法连接，浏览器显示 ERR_CONNECTION_CLOSED。月费、年付总额和年付月均价均无法确认；保留历史值，无价格 patch。"
    },
    "plan:plan-0054": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-aicodemirror-unreachable"
      ],
      "reason": "官方定价端点及主站本次均无法连接，浏览器显示 ERR_CONNECTION_CLOSED。月费、年付总额和年付月均价均无法确认；保留历史值，无价格 patch。"
    },
    "plan:plan-0055": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-aicodemirror-unreachable"
      ],
      "reason": "官方定价端点及主站本次均无法连接，浏览器显示 ERR_CONNECTION_CLOSED。月费、年付总额和年付月均价均无法确认；保留历史值，无价格 patch。"
    },
    "plan:plan-0056": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-88code-unreachable",
        "relays-88code-docs-unreachable"
      ],
      "reason": "官网 403、官方文档无法连接。本次无法确认 FREE 当前发放或退役状态；历史已下架标记和零价格保留，不将搜索缓存当现行官方证据。"
    },
    "plan:plan-0057": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-88code-unreachable",
        "relays-88code-docs-unreachable"
      ],
      "reason": "官网 403、官方定价文档无法连接；当前价格、付款周期、年付及是否仍可下单都未得到直接官方确认，保留历史值。搜索索引中的旧价不作为本次已确认价格。"
    },
    "plan:plan-0058": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-88code-unreachable",
        "relays-88code-docs-unreachable"
      ],
      "reason": "官网 403、官方定价文档无法连接；当前价格、付款周期、年付及是否仍可下单都未得到直接官方确认，保留历史值。搜索索引中的旧价不作为本次已确认价格。"
    },
    "plan:plan-0059": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-88code-unreachable",
        "relays-88code-docs-unreachable"
      ],
      "reason": "官网 403、官方定价文档无法连接；当前价格、付款周期、年付及是否仍可下单都未得到直接官方确认，保留历史值。搜索索引中的旧价不作为本次已确认价格。"
    },
    "plan:plan-0060": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-88code-unreachable",
        "relays-88code-docs-unreachable"
      ],
      "reason": "官网 403、官方定价文档无法连接；当前价格、付款周期、年付及是否仍可下单都未得到直接官方确认，保留历史值。搜索索引中的旧价不作为本次已确认价格。"
    },
    "plan:plan-0061": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-88code-unreachable",
        "relays-88code-docs-unreachable"
      ],
      "reason": "官网 403、官方定价文档无法连接；当前价格、付款周期、年付及是否仍可下单都未得到直接官方确认，保留历史值。搜索索引中的旧价不作为本次已确认价格。"
    },
    "plan:plan-0062": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-duck-unavailable"
      ],
      "reason": "官网定价页在本环境显示地区限制 Service unavailable；无法确认兑换比例、分组倍率、充值方式或现行注册状态，保留历史信息，不用搜索摘要替代官网确认。"
    },
    "plan:plan-0063": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-aigocode-en",
        "relays-aigocode-cn"
      ],
      "reason": "确认人民币正常包价与库存相同，但官方套餐名已变为 Pro；周期是 4 周而非自然月，官网未列年付价。"
    },
    "plan:plan-0064": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-aigocode-en",
        "relays-aigocode-cn"
      ],
      "reason": "确认人民币正常包价与库存相同，但官方套餐名已变为 Max；周期是 4 周而非自然月，官网未列年付价。"
    },
    "plan:plan-0065": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-aigocode-en",
        "relays-aigocode-cn"
      ],
      "reason": "确认人民币正常包价与库存相同，但官方套餐名已变为 Ultra；周期是 4 周而非自然月，官网未列年付价。"
    },
    "plan:plan-0066": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-devpass",
        "relays-devpass-terms"
      ],
      "reason": "确认三档正常月费 $29/$79/$179，年付未列。截至核对日仍为 3 倍用量；已公告 2026-10-15 新订阅及此后首次续费降为 2 倍，不能提前把未来规则视为当前额度。"
    },
    "plan:plan-0067": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-chutes-pricing",
        "relays-chutes-starter",
        "relays-chutes-policy"
      ],
      "reason": "库存是 Base / Plus / Pro（$3/$10/$20）合并历史条目，不是单独的 Plus。当前官网仅确认 Plus $10/月、Pro $20/月；旧 $3 Base 在较早官方公告存在，但现行页未列，也没有找到明确迁移为 Plus 或永久停售的公告。因此不能把不同档位 $10 覆盖旧记录最低 $3；保留历史价格与名称，整条组合标为待核。官方 2026-02-27 公告已将订阅价值上限改为 5 倍 PAYG，用量原固定请求数也应等待当前额度页确认。"
    },
    "plan:plan-0068": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-command"
      ],
      "reason": "正常月费仍 $1，另收 processing fee。官网当前含 $10 credits、估计约 9K 请求、优惠后最高约 $15 用量，与库存 15K / $20 不同；此变化是用量估计而非月费。"
    },
    "plan:plan-0069": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-command"
      ],
      "reason": "确认美元正常月费与库存相同，官网额外收取 processing fee；没有将折扣模型用量面值当订阅费用，未列年付价。"
    },
    "plan:plan-0070": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-command"
      ],
      "reason": "确认美元正常月费与库存相同，官网额外收取 processing fee；没有将折扣模型用量面值当订阅费用，未列年付价。"
    },
    "plan:plan-0071": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-command"
      ],
      "reason": "确认美元正常月费与库存相同，官网额外收取 processing fee；没有将折扣模型用量面值当订阅费用，未列年付价。"
    },
    "plan:plan-0072": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-command"
      ],
      "reason": "确认美元正常月费与库存相同，官网额外收取 processing fee；没有将折扣模型用量面值当订阅费用，未列年付价。"
    },
    "plan:plan-0073": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "provider-review-20261216"
      ],
      "reason": "核实基础月价及银行卡处理费，实际抵扣以账单为准。"
    },
    "plan:plan-0074": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-897e7e3e4541d4e4f520",
        "review-ff45955c560d0d3547"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0075": {
      "status": "changed",
      "checkedAt": "2026-12-02",
      "sourceIds": [
        "official-kiro-clients-20261202"
      ],
      "reason": "2026-12-02 定价页确认 Pro 可用 Kiro IDE、CLI、Web、iOS、Android、Crew 与 ACP IDE。把请求转到原生界面之外的第三方 harness 不被允许，Kiro Web 不另收费。"
    },
    "plan:plan-0076": {
      "status": "changed",
      "checkedAt": "2026-12-02",
      "sourceIds": [
        "official-kiro-pricing-20261202"
      ],
      "reason": "2026-12-02 对照官网原文更新权益说明。月费数字没有变化。"
    },
    "plan:plan-0077": {
      "status": "changed",
      "checkedAt": "2026-12-02",
      "sourceIds": [
        "official-kiro-pricing-20261202"
      ],
      "reason": "2026-12-02 对照官网原文更新权益说明。月费数字没有变化。"
    },
    "plan:plan-0078": {
      "status": "changed",
      "checkedAt": "2026-12-02",
      "sourceIds": [
        "official-kiro-pricing-20261202"
      ],
      "reason": "2026-12-02 对照官网原文更新权益说明。月费数字没有变化。"
    },
    "plan:plan-0079": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-factory"
      ],
      "reason": "确认个人正常月付美元价格与库存相同，官网未列个人年付价；没有把独立 Teams 的基础月费和席位费误套到个人档。"
    },
    "plan:plan-0080": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-factory"
      ],
      "reason": "确认个人正常月付美元价格与库存相同，官网未列个人年付价；没有把独立 Teams 的基础月费和席位费误套到个人档。"
    },
    "plan:plan-0081": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-factory"
      ],
      "reason": "确认个人正常月付美元价格与库存相同，官网未列个人年付价；没有把独立 Teams 的基础月费和席位费误套到个人档。"
    },
    "plan:plan-0088": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "relays-canopy"
      ],
      "reason": "确认 Pro Bundle $30，按月收费，未列年付价。此核对仅确认价格：现行页按模型展示相对用量，没有直接证实库存 500 请求/天、10000 请求/月的固定数字，不将这些数字标为此次已确认。"
    },
    "plan:plan-0089": {
      "status": "changed",
      "checkedAt": "2026-12-10",
      "sourceIds": [
        "official-opencode-go-20261210",
        "official-opencode-models-20261204"
      ],
      "reason": "官网写出 12 个月预付 432 美元，折合每月 36 美元；3 个月与 6 个月金额以及印度、巴西的续费差异写入备注。月费仍为 40 美元。"
    },
    "plan:plan-0090": {
      "status": "verified",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "tools-github-models-20261013"
      ],
      "reason": "计划页核对：免费档仅自动模型选择并含少量 AI credits，价格不变。"
    },
    "plan:plan-0091": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-37622cfd273534d33e25",
        "review-9f2f38f427203e023c"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0092": {
      "status": "changed",
      "checkedAt": "2026-12-01",
      "sourceIds": [
        "github-copilot-opus48-fast-20261130"
      ],
      "reason": "GitHub 更新日志写明 2026-11-30 起 Claude Opus 4.8 (fast) 在全部 Copilot 体验下线，模型选择器不再提供。月费未改。"
    },
    "plan:plan-0093": {
      "status": "changed",
      "checkedAt": "2026-12-01",
      "sourceIds": [
        "github-copilot-opus48-fast-20261130"
      ],
      "reason": "GitHub 更新日志写明 2026-11-30 起 Claude Opus 4.8 (fast) 在全部 Copilot 体验下线，模型选择器不再提供。月费未改。"
    },
    "plan:plan-0094": {
      "status": "changed",
      "checkedAt": "2026-12-01",
      "sourceIds": [
        "github-copilot-opus48-fast-20261130"
      ],
      "reason": "GitHub 更新日志写明 2026-11-30 起 Claude Opus 4.8 (fast) 在全部 Copilot 体验下线，模型选择器不再提供。月费未改。"
    },
    "plan:plan-0095": {
      "status": "changed",
      "checkedAt": "2026-12-01",
      "sourceIds": [
        "github-copilot-opus48-fast-20261130"
      ],
      "reason": "GitHub 更新日志写明 2026-11-30 起 Claude Opus 4.8 (fast) 在全部 Copilot 体验下线，模型选择器不再提供。月费未改。"
    },
    "plan:plan-0096": {
      "status": "changed",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-overview-20261013",
        "tools-cursor-pricing-20261013"
      ],
      "reason": "Cursor 定价页的免费档改为 X Subscription Free；本条作为同一免费档的旧入口指向新条目，不再单独展示。"
    },
    "plan:plan-0097": {
      "status": "changed",
      "checkedAt": "2026-11-06",
      "sourceIds": [
        "cursor-legacy-plans-20261106"
      ],
      "reason": "Cursor 将印度 Start 明列为旧用户保留档，确认续费价、云端 Agent 权益和标准速度限制。新用户只能从统一订阅选择。"
    },
    "plan:plan-0098": {
      "status": "changed",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-overview-20261013",
        "tools-cursor-pricing-20261013"
      ],
      "reason": "定价页已改为 X Subscription；官方说明原 Cursor 套餐不再接受新注册，现有用户可保留并在旧档间升降级。月付 $20、年付折月 $16 为原有核实值。"
    },
    "plan:plan-0099": {
      "status": "changed",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-overview-20261013",
        "tools-cursor-pricing-20261013"
      ],
      "reason": "定价页已改为 X Subscription；原 Cursor 套餐不再接受新注册，现有用户可保留。月付 $60、年付折月 $48 为原有核实值。"
    },
    "plan:plan-0100": {
      "status": "changed",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-overview-20261013",
        "tools-cursor-pricing-20261013"
      ],
      "reason": "定价页已改为 X Subscription；原 Cursor 套餐不再接受新注册，现有用户可保留。月付 $200、年付折月 $160 为原有核实值。"
    },
    "plan:plan-0101": {
      "status": "changed",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-overview-20261013",
        "tools-cursor-pricing-20261013"
      ],
      "reason": "定价页团队档已改为 X Subscription（$30 起每席）；官方说明现有团队仍可加席或调整席位档。$40 与年付折月 $32 为原有核实值。"
    },
    "plan:plan-0102": {
      "status": "changed",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-overview-20261013",
        "tools-cursor-pricing-20261013"
      ],
      "reason": "定价页团队档已改为 X Subscription；现有团队仍可加席或调整席位档。$120 与年付折月 $96 为原有核实值。"
    },
    "plan:plan-0103": {
      "status": "custom",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-overview-20261013",
        "tools-cursor-pricing-20261013"
      ],
      "reason": "Enterprise 仍为定制报价；官方说明 Enterprise 可在一处管理 Grok 与 Cursor 并共用用量池，无 Grok 账户的现有 Cursor Enterprise 客户可经客户团队切换。"
    },
    "plan:plan-0104": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-devin-pricing",
        "tools-devin-billing"
      ],
      "reason": "当前新订价格与旧值一致；旧用户保价和限期模型赠送不取代正常新订价格，未公布现售年付价。"
    },
    "plan:plan-0105": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-devin-pricing",
        "tools-devin-billing",
        "tools-devin-grandfather"
      ],
      "reason": "当前新订价格与旧值一致；旧用户保价和限期模型赠送不取代正常新订价格，未公布现售年付价。"
    },
    "plan:plan-0106": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-devin-pricing",
        "tools-devin-billing"
      ],
      "reason": "当前新订价格与旧值一致；旧用户保价和限期模型赠送不取代正常新订价格，未公布现售年付价。"
    },
    "plan:plan-0107": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-devin-pricing",
        "tools-devin-billing"
      ],
      "reason": "两页都确认 full seat $40/月，但主页描述另加 $80 团队费，官方 billing 文档详细表描述 $80 最低总额。总价条件冲突，保留历史数值与底价说明，不猜新公式。"
    },
    "plan:plan-0108": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-devin-pricing",
        "tools-devin-billing"
      ],
      "reason": "当前新订价格与旧值一致；旧用户保价和限期模型赠送不取代正常新订价格，未公布现售年付价。"
    },
    "plan:plan-0109": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-devin-pricing",
        "tools-devin-billing"
      ],
      "reason": "当前新订价格与旧值一致；旧用户保价和限期模型赠送不取代正常新订价格，未公布现售年付价。"
    },
    "plan:plan-0110": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-devin-pricing",
        "tools-devin-billing"
      ],
      "reason": "当前新订价格与旧值一致；旧用户保价和限期模型赠送不取代正常新订价格，未公布现售年付价。"
    },
    "plan:plan-0111": {
      "status": "custom",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-devin-enterprise",
        "tools-devin-pricing"
      ],
      "reason": "ACU 合同费率由订单约定、联系销售，旧空价正确。"
    },
    "plan:plan-0112": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-zed-pricing"
      ],
      "reason": "永久免费 Personal 对应旧 Free 行，固定平台费一致。"
    },
    "plan:plan-0113": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-453348b1cc4d3070fbec"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0114": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-zed-pricing"
      ],
      "reason": "$30/席位/月，无最低席位；25+ 可以合同采购，未公布标准年付价。"
    },
    "plan:plan-0115": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-292666d2bc725e3183d2"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0116": {
      "status": "custom",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-augment-pricing"
      ],
      "reason": "Enterprise 按合同定制用户与用量价格，年折扣需销售报价。"
    },
    "plan:plan-0117": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "clinefree-review-20261216"
      ],
      "reason": "免费仅指开源软件，不含推理费用。"
    },
    "plan:plan-0118": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-6c33ec6bd4afbbb4f0fb"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0119": {
      "status": "retired",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-roo-archive"
      ],
      "reason": "官方明确扩展关闭且仓库归档；保留历史开源 0 价，不能标成现售免费入口，也没有官方转向 Roomote 的证据。"
    },
    "plan:plan-0120": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "roomote-self-20261216",
        "roomote-122"
      ],
      "reason": "官网确认自托管免费，版本公告明确移除用户数限制，未附赠模型用量。"
    },
    "plan:plan-0121": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-roomote-pricing"
      ],
      "reason": "官网现列自托管方案，未能复现原 Cloud 团队分档报价。保留上次核实的历史价，暂不推荐新购。"
    },
    "plan:plan-0122": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-roomote-pricing"
      ],
      "reason": "官网现列自托管方案，未能复现原 Cloud 团队分档报价。保留上次核实的历史价，暂不推荐新购。"
    },
    "plan:plan-0123": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-roomote-pricing"
      ],
      "reason": "官网现列自托管方案，未能复现原 Cloud 团队分档报价。保留上次核实的历史价，暂不推荐新购。"
    },
    "plan:plan-0124": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-kilo-pricing"
      ],
      "reason": "平台免费与推理无加价仍成立，但购买 credits 的 5% 处理费不可遗漏。"
    },
    "plan:plan-0125": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-kilo-pricing"
      ],
      "reason": "$15/人/月平台费一致；充值和计算是额外成本。"
    },
    "plan:plan-0126": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "review-0829a8934d969179ba"
      ],
      "reason": "官网逐项核对。"
    },
    "plan:plan-0127": {
      "status": "changed",
      "checkedAt": "2026-12-06",
      "sourceIds": [
        "official-amp-pricing-20261206"
      ],
      "reason": "月费仍为 20 美元。定价卡片现同时写明每月 20 美元 Amp credits 与 45,000 分钟托管 orb。"
    },
    "plan:plan-0128": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-jetbrains-plans",
        "tools-jetbrains-buy-blocked"
      ],
      "reason": "官方文档直接确认月价与旧值一致；国际购买页在本环境跳转中国联系销售页，未直接核实现售年费。保留旧年价，不用搜索缓存代替确认。"
    },
    "plan:plan-0129": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-jetbrains-plans",
        "tools-jetbrains-buy-blocked"
      ],
      "reason": "官方文档直接确认月价与旧值一致；国际购买页在本环境跳转中国联系销售页，未直接核实现售年费。保留旧年价，不用搜索缓存代替确认。"
    },
    "plan:plan-0130": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-jetbrains-plans",
        "tools-jetbrains-buy-blocked"
      ],
      "reason": "官方文档直接确认月价与旧值一致；国际购买页在本环境跳转中国联系销售页，未直接核实现售年费。保留旧年价，不用搜索缓存代替确认。"
    },
    "plan:plan-0131": {
      "status": "unverified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-jetbrains-plans",
        "tools-jetbrains-buy-blocked"
      ],
      "reason": "官方文档直接确认月价与旧值一致；国际购买页在本环境跳转中国联系销售页，未直接核实现售年费。保留旧年价，不用搜索缓存代替确认。"
    },
    "plan:plan-0132": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-openrouter-pricing"
      ],
      "reason": "Free 无固定费、付费为 PAYG，旧 5.5%/8% 注记一致。"
    },
    "plan:plan-0133": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-lovable-plans"
      ],
      "reason": "Free 固定订阅费为 0，包含每日免费额度；价格与旧值一致。"
    },
    "plan:plan-0134": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-lovable-plans"
      ],
      "reason": "官网公布年费总额 $250；折月统一按总額÷12 四舍五入到两位，为 $20.83。$21 是官网展示的整数近似。"
    },
    "plan:plan-0135": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-lovable-plans"
      ],
      "reason": "官网年费 $500，真实折月为 $41.67；$42 为整数展示近似。"
    },
    "plan:plan-0136": {
      "status": "custom",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-lovable-plans"
      ],
      "reason": "Enterprise 价格及条款以合同和销售报价为准。"
    },
    "plan:plan-0137": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-bolt-pricing"
      ],
      "reason": "官网 Free $0，不把付费档赠送 Forge 期限当免费订阅价。"
    },
    "plan:plan-0138": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "bolt-year-20261216"
      ],
      "reason": "按年付卡片展示的整年金额替代折月估算。"
    },
    "plan:plan-0139": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "bolt-year-20261216"
      ],
      "reason": "按年付卡片展示的整年金额替代折月估算。"
    },
    "plan:plan-0140": {
      "status": "custom",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-bolt-pricing"
      ],
      "reason": "Enterprise 定制报价，没有统一公开费用。"
    },
    "plan:plan-0141": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "replitblog-review-20261216"
      ],
      "reason": "官方发布说明核实基础月价。官网定价页在本次直接采集时返回 403，未更新年价。"
    },
    "plan:plan-0142": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "replitblog-review-20261216"
      ],
      "reason": "官方发布说明核实基础月价。官网定价页在本次直接采集时返回 403，未更新年价。"
    },
    "plan:plan-0143": {
      "status": "custom",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-replit-pricing"
      ],
      "reason": "Enterprise 展示 Custom，seat 上限由合同约定。"
    },
    "plan:plan-0144": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-5f5406a4369bb1e94571"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0145": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "tools-aws-q-pricing"
      ],
      "reason": "$19/用户月与旧值一致；首月按比例、Java 转换超额另按行计费，未公布标准年付价。"
    },
    "plan:plan-0082": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-xfyun"
      ],
      "reason": "官网现行价格与币种、计费单位一致；未公开年价处继续保持未知。 官网模型资源抵扣系数单独生效，6,000/45,000/90,000为额度上限，不能视为所有模型的等量实际请求。"
    },
    "plan:plan-0083": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-xfyun"
      ],
      "reason": "官网现行价格与币种、计费单位一致；未公开年价处继续保持未知。 与高效版同样按模型系数扣额度，30,000不是所有模型均可调用30,000次。"
    },
    "plan:plan-0084": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "step-tier-change-20261213",
        "step-plans-20261213",
        "step-models-20261213"
      ],
      "reason": "原档仅适用于原订阅者，保留原 ID、月价与历史额度。"
    },
    "plan:plan-0085": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "step-plans-20261213",
        "step-models-20261213"
      ],
      "reason": "核对月、季和年付金额及高峰计费。"
    },
    "plan:plan-0086": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "step-plans-20261213",
        "step-models-20261213"
      ],
      "reason": "核对月、季和年付金额及高峰计费。"
    },
    "plan:plan-0087": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "stepmax-review-20261216"
      ],
      "reason": "仅核实旧 Max 40,000M 的月价，未确认年费或个人续费资格。"
    },
    "plan:plan-0146": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-b7b95bdab0251e5de7f0"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0147": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-fd6cc178b6aeb8a1e682"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0148": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-ac3a7a4d730c5363722d"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0149": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-codebuddy-pricing"
      ],
      "reason": "官网企业页已公开旗舰每人每月198元、1席起；原来的仅定制报价缺少公开套餐。"
    },
    "plan:plan-0150": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "codearts-personal-20261216"
      ],
      "reason": "原个人体验入口现有独立价目表。每月基础积分为零，签到奖励和试用功能不计作固定推理额度。"
    },
    "plan:plan-0151": {
      "status": "retired",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-glm-legacy"
      ],
      "reason": "官网确认V1为历史停售方案；旧金额缺少本次可查的官方原始价证据，保留历史金额，不作为当前可购价格。"
    },
    "plan:plan-0152": {
      "status": "retired",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-glm-legacy"
      ],
      "reason": "官网确认V1为历史停售方案；旧金额缺少本次可查的官方原始价证据，保留历史金额，不作为当前可购价格。"
    },
    "plan:plan-0153": {
      "status": "retired",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-glm-legacy"
      ],
      "reason": "官网确认V1为历史停售方案；旧金额缺少本次可查的官方原始价证据，保留历史金额，不作为当前可购价格。"
    },
    "plan:plan-0154": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-glm-legacy"
      ],
      "reason": "官方老用户续费表公开年付月均，原priceY为空；新用户仍无资格购买。"
    },
    "plan:plan-0155": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-glm-legacy"
      ],
      "reason": "官方老用户续费表公开年付月均，原priceY为空；新用户仍无资格购买。"
    },
    "plan:plan-0156": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-glm-legacy"
      ],
      "reason": "官方老用户续费表公开年付月均，原priceY为空；新用户仍无资格购买。"
    },
    "plan:plan-0157": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "bigperson-review-20261216"
      ],
      "reason": "按个人版逐一核实标价、连续包月以及连续包年折月价。"
    },
    "plan:plan-0158": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "bigperson-review-20261216"
      ],
      "reason": "按个人版逐一核实标价、连续包月以及连续包年折月价。"
    },
    "plan:plan-0159": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "bigperson-review-20261216"
      ],
      "reason": "按个人版逐一核实标价、连续包月以及连续包年折月价。"
    },
    "plan:plan-0160": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "bigteam-review-20261216",
        "bigterms-review-20261216"
      ],
      "reason": "按标准席位核实月价和年付折月价。"
    },
    "plan:plan-0161": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "kimi-code-members-20261213",
        "kimi-membership-20261213"
      ],
      "reason": "核对新版会员的连续包月、年费、K3.1 Pro 使用资格与上下文限制。"
    },
    "plan:plan-0162": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "kimi-code-members-20261213",
        "kimi-membership-20261213"
      ],
      "reason": "核对新版会员的连续包月、年费、K3.1 Pro 使用资格与上下文限制。"
    },
    "plan:plan-0163": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "kimi-code-members-20261213",
        "kimi-membership-20261213"
      ],
      "reason": "核对新版会员的连续包月、年费、K3.1 Pro 使用资格与上下文限制。"
    },
    "plan:plan-0164": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-d397bfb8201bc71b8d80",
        "review-5609a891ebe5b411ff"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0165": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-5371f81149a04dc3bd64",
        "review-5609a891ebe5b411ff"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0166": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-cfa21661fa4f27ff17e6",
        "review-5609a891ebe5b411ff"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0167": {
      "status": "changed",
      "checkedAt": "2026-12-12",
      "sourceIds": [
        "official-mimo-credits-20261212"
      ],
      "reason": "按个人年度定价表核对全年应付和折月价，月费与月额度不变。同步版本范围和共享池限制。"
    },
    "plan:plan-0168": {
      "status": "changed",
      "checkedAt": "2026-12-12",
      "sourceIds": [
        "official-mimo-credits-20261212"
      ],
      "reason": "按个人年度定价表核对全年应付和折月价，月费与月额度不变。同步版本范围和共享池限制。"
    },
    "plan:plan-0169": {
      "status": "changed",
      "checkedAt": "2026-12-12",
      "sourceIds": [
        "official-mimo-credits-20261212"
      ],
      "reason": "按个人年度定价表核对全年应付和折月价，月费与月额度不变。同步版本范围和共享池限制。"
    },
    "plan:plan-0170": {
      "status": "changed",
      "checkedAt": "2026-12-12",
      "sourceIds": [
        "official-mimo-credits-20261212"
      ],
      "reason": "按个人年度定价表核对全年应付和折月价，月费与月额度不变。同步版本范围和共享池限制。"
    },
    "plan:plan-0171": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-2cdf29092e262399f7c9"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0172": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-d5265ac87e11f58011d6"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0173": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-5095c892704e52f50552"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0174": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-tokenhub-plan"
      ],
      "reason": "官网现行价格与币种、计费单位一致；未公开年价处继续保持未知。"
    },
    "plan:plan-0175": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-tokenhub-plan"
      ],
      "reason": "官网现行价格与币种、计费单位一致；未公开年价处继续保持未知。"
    },
    "plan:plan-0176": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-tokenhub-plan"
      ],
      "reason": "官网现行价格与币种、计费单位一致；未公开年价处继续保持未知。"
    },
    "plan:plan-0177": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-tokenhub-plan"
      ],
      "reason": "官网现行价格与币种、计费单位一致；未公开年价处继续保持未知。"
    },
    "plan:plan-0178": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-baidu-plan"
      ],
      "reason": "官方目录月价确认；首购五折及首次续费六折仅活动权益，不覆盖目录月费。"
    },
    "plan:plan-0179": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "qianfan-prices-20261216"
      ],
      "reason": "按常规定价表核对月价与积分，首购和老客活动价单列。"
    },
    "plan:plan-0180": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "qianfan-prices-20261216"
      ],
      "reason": "按常规定价表核对月价与积分，首购和老客活动价单列。"
    },
    "plan:plan-0181": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "qianfan-prices-20261216"
      ],
      "reason": "按常规定价表核对月价与积分，首购和老客活动价单列。"
    },
    "plan:plan-0182": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "qiniu-s-20261213"
      ],
      "reason": "区分企业认证优惠和常规价格。"
    },
    "plan:plan-0183": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "qiniu-s-20261213"
      ],
      "reason": "核对企业 Token Plan 在售月费。"
    },
    "plan:plan-0184": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "qiniu-s-20261213"
      ],
      "reason": "核对企业 Token Plan 在售月费。"
    },
    "plan:plan-0185": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-cfe1d2623566a101e9d5"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0186": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-2054bdf49d7415f3d231"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0187": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-ace070a0b3f24ffc44b4"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0188": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-codebuddy-pricing"
      ],
      "reason": "官网月付目录价与连续包年672/1344/6720元（月均56/112/560）均已逐个切换确认；续费月价折扣单列。"
    },
    "plan:plan-0189": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-codebuddy-pricing"
      ],
      "reason": "官网月付目录价与连续包年672/1344/6720元（月均56/112/560）均已逐个切换确认；续费月价折扣单列。"
    },
    "plan:plan-0190": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-codebuddy-pricing"
      ],
      "reason": "官网月付目录价与连续包年672/1344/6720元（月均56/112/560）均已逐个切换确认；续费月价折扣单列。"
    },
    "plan:plan-0191": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-codebuddy-pricing"
      ],
      "reason": "官网月付目录价与连续包年672/1344/6720元（月均56/112/560）均已逐个切换确认；续费月价折扣单列。"
    },
    "plan:plan-0192": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-trae-cn"
      ],
      "reason": "Chrome现行官方目录月价与原数据一致；首购与连续包月折扣单独记录，未公开年付价。"
    },
    "plan:plan-0193": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-trae-cn"
      ],
      "reason": "Chrome现行官方目录月价与原数据一致；首购与连续包月折扣单独记录，未公开年付价。"
    },
    "plan:plan-0194": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-trae-cn"
      ],
      "reason": "Chrome现行官方目录月价与原数据一致；首购与连续包月折扣单独记录，未公开年付价。"
    },
    "plan:plan-0195": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-trae-cn"
      ],
      "reason": "Chrome现行官方目录月价与原数据一致；首购与连续包月折扣单独记录，未公开年付价。"
    },
    "plan:plan-0196": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-trae-cn"
      ],
      "reason": "Chrome现行官方目录月价与原数据一致；首购与连续包月折扣单独记录，未公开年付价。"
    },
    "plan:plan-0197": {
      "status": "changed",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "trae-intl-20261216"
      ],
      "reason": "新版商品清单确认自动续费月价与年付折月价，撤下无现行证据的 $15 单买价。"
    },
    "plan:plan-0198": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-dumate"
      ],
      "reason": "官方价格页明确次月59/129元，原数据采用续费价正确；不将首月9.9/69元覆盖月费。"
    },
    "plan:plan-0199": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-dumate"
      ],
      "reason": "官方价格页明确次月59/129元，原数据采用续费价正确；不将首月9.9/69元覆盖月费。"
    },
    "plan:plan-0200": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-dumate"
      ],
      "reason": "官方价格页明确次月59/129元，原数据采用续费价正确；不将首月9.9/69元覆盖月费。"
    },
    "plan:plan-0201": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "comate-saas-20261213"
      ],
      "reason": "依据百度智能云个人版计费表核对标准版赠额。"
    },
    "plan:plan-0202": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-a7ee867e07e3995c53e6"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0203": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-c274e2bcc1b8855bdaea"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0204": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "qianwen-personal-20261213",
        "qianwen-dsh-20261213"
      ],
      "reason": "核对个人档月价、月额度、并发与 DSH 接入。首购优惠与普通月费分列。"
    },
    "plan:plan-0205": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "qianwen-personal-20261213",
        "qianwen-dsh-20261213"
      ],
      "reason": "核对个人档月价、月额度、并发与 DSH 接入。首购优惠与普通月费分列。"
    },
    "plan:plan-0206": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "qianwen-personal-20261213",
        "qianwen-dsh-20261213"
      ],
      "reason": "核对个人档月价、月额度、并发与 DSH 接入。首购优惠与普通月费分列。"
    },
    "plan:plan-0207": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "qianwen-personal-20261213",
        "qianwen-dsh-20261213"
      ],
      "reason": "核对个人档月价、月额度、并发与 DSH 接入。首购优惠与普通月费分列。"
    },
    "plan:plan-0208": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "qianwen-team-20261213",
        "qianwen-dsh-20261213"
      ],
      "reason": "核对标准席位月费，更新尊享价及团队版专有模型。"
    },
    "plan:plan-0209": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "aliyunpro-review-20261216"
      ],
      "reason": "对照 Pro 行核实月费及对应额度，未验证实际库存。"
    },
    "plan:plan-0210": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "volcfees-review-20261216"
      ],
      "reason": "核对 Coding Plan 个人版各档常规单月与季度标价，不采用首购优惠。"
    },
    "plan:plan-0211": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "volcfees-review-20261216"
      ],
      "reason": "核对 Coding Plan 个人版各档常规单月与季度标价，不采用首购优惠。"
    },
    "plan:plan-0212": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "ark-agent-20261213",
        "ark-agent-dsh-20261213"
      ],
      "reason": "按方舟个人版逐档权益表列全 Small 的可用模型，排除未包含的 K3。"
    },
    "api:智谱 BigModel|GLM-5.3": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-glm-api"
      ],
      "reason": "官网HTML当前标准按量价确认；包含未命中输入、输出、命中缓存。"
    },
    "api:月之暗面 Kimi|Kimi K3（kimi-k3）": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-kimi-api"
      ],
      "reason": "官网正文表组件暂未渲染，但原始官方HTML明确DocTable列及数据；标准未命中输入，不把缓存写入重计到命中价。"
    },
    "api:月之暗面 Kimi|Kimi K2.7-Code": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-kimi-api"
      ],
      "reason": "官方HTML表组件明确价，标准版非highspeed；缓存未命中输入。"
    },
    "api:MiniMax|MiniMax-M3": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-minimax-api"
      ],
      "reason": "≤512K输入、标准服务层永久五折价；不是优先服务或高上下文档。"
    },
    "api:MiniMax|MiniMax-M2.7": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-minimax-api"
      ],
      "reason": "标准服务层，未命中输入；缓存写2.625元，highspeed另售。"
    },
    "api:阿里云百炼|qwen3-coder-next": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-ali-next"
      ],
      "reason": "华北2北京、≤32K标准目录价，非国际跨地域价；无缓存支持。"
    },
    "api:阿里云百炼|qwen3-coder-plus": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-ali-plus"
      ],
      "reason": "华北2北京、≤32K输入、标准服务；这里缓存为隐式命中0.8，显式命中0.4仅另一计费方式。"
    },
    "api:阿里云百炼|qwen3-coder-flash": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-ali-flash"
      ],
      "reason": "华北2北京、≤32K标准目录价，隐式缓存命中0.2元。"
    },
    "api:火山引擎（豆包/方舟）|doubao-seed-2.0-code": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-volc-price"
      ],
      "reason": "Chrome直接读取官方常规在线推理表；低优、批量推理均不用于本标准价，缓存存储0.017元/百万tokens/小时另计。"
    },
    "api:火山引擎（豆包/方舟）|doubao-seed-2.1-pro": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-volc-price"
      ],
      "reason": "Chrome直接读取官方常规在线推理表；低优、批量推理均不用于本标准价，缓存存储0.017元/百万tokens/小时另计。"
    },
    "api:阶跃星辰 StepFun|step-5-preview": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-step-api"
      ],
      "reason": "官网表明确每百万tokens，未命中输入及标准输出，非套餐Credit折算价。"
    },
    "api:阶跃星辰 StepFun|step-3.7-flash": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-step-api"
      ],
      "reason": "官网表明确每百万tokens；标准按量、缓存命中0.27元。"
    },
    "api:硅基流动 SiliconFlow|zai-org/GLM-5.3": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-siliconflow"
      ],
      "reason": "官网实时可用模型页显示输入8元，原6元已不一致；GLM-5.1短上下文6元不适用于GLM-5.3。"
    },
    "api:硅基流动 SiliconFlow|moonshotai/Kimi-K2.7-Code": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-siliconflow"
      ],
      "reason": "官方聚合平台自身挂牌价，不用原厂价格代作验证。"
    },
    "api:硅基流动 SiliconFlow|deepseek-ai/DeepSeek-V4-Pro": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-siliconflow"
      ],
      "reason": "官方聚合平台自身目录价；其他型号及时段价格并不覆盖此模型。"
    },
    "api:硅基流动 SiliconFlow|Qwen/Qwen3.8-27B": {
      "status": "changed",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-siliconflow"
      ],
      "reason": "官网精确模型ID Qwen/Qwen3.8-27B 当前3/12元，旧1.8/14.4来自不同模型或历史档。"
    },
    "api:阿里云百炼|qwen3.8-flash": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-ali-38flash"
      ],
      "reason": "官网华北2北京标准目录价，精确模型ID已确认。"
    },
    "api:腾讯云 TokenHub|hy3": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-tokenhub-api"
      ],
      "reason": "广州标准后付费，每百万tokens价格。"
    },
    "api:腾讯云 TokenHub|hy4-preview": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-tokenhub-api"
      ],
      "reason": "广州标准后付费，每百万tokens价格。"
    },
    "api:小米 MiMo|mimo-v2.6-flash": {
      "status": "verified",
      "checkedAt": "2026-12-12",
      "sourceIds": [
        "official-mimo-api-20261212"
      ],
      "reason": "核对国内实时推理的缓存命中、普通输入与输出价。补充缓存写入优惠时限和搜索费用说明。"
    },
    "api:小米 MiMo|mimo-v2.6-pro": {
      "status": "verified",
      "checkedAt": "2026-12-12",
      "sourceIds": [
        "official-mimo-api-20261212"
      ],
      "reason": "核对国内实时推理的缓存命中、普通输入与输出价。补充缓存写入优惠时限和搜索费用说明。"
    },
    "payg:智谱 BigModel|GLM-5.3": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-glm-api"
      ],
      "reason": "官网标准API按量与现有一致。"
    },
    "payg:智谱 BigModel|GLM-5.3-Flash": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-glm-api"
      ],
      "reason": "官网标准API按量与现有一致。"
    },
    "payg:月之暗面 Kimi|Kimi K3": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-kimi-api"
      ],
      "reason": "官方HTML表确认缓存写入5min/1h分别20/40元，标准输入/输出/命中一致。"
    },
    "payg:月之暗面 Kimi|Kimi K2.7-Code": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-kimi-api"
      ],
      "reason": "官网标准版确认；highspeed并不适用此行。"
    },
    "payg:MiniMax|MiniMax-M3": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-minimax-api"
      ],
      "reason": "≤512K输入、标准服务层价，与现行刊例一致。"
    },
    "payg:阿里云百炼|qwen3-coder-plus": {
      "status": "verified",
      "checkedAt": "2026-10-04",
      "sourceIds": [
        "cn-ali-plus"
      ],
      "reason": "华北2≤32K标准调用、隐式命中0.8元保持现值，不用显式命中0.4元覆盖。"
    },
    "plan:plan-0213": {
      "status": "changed",
      "checkedAt": "2026-12-02",
      "sourceIds": [
        "official-grok-build-20261130",
        "official-grok-pricing-20261202",
        "official-x-subscription-docs-20261202"
      ],
      "reason": "2026-12-02 对照官网原文更新权益说明。月费数字没有变化。"
    },
    "plan:plan-0214": {
      "status": "changed",
      "checkedAt": "2026-12-02",
      "sourceIds": [
        "official-grok-build-20261130",
        "official-grok-pricing-20261202",
        "official-x-subscription-docs-20261202",
        "xai-plan-api-pricing-20261106"
      ],
      "reason": "2026-12-02 对照官网原文更新权益说明（仍保留 Grok API 按标准模型费率另付说明）。月费数字没有变化。"
    },
    "plan:plan-0215": {
      "status": "verified",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-pricing-20261013",
        "xai-x-subscription-usage-20261013",
        "tools-cursor-pricing-20261013"
      ],
      "reason": "官方定价文档：月付 $30、年付 $300；4× Plus 共享周池，含 Grok Bot；Cursor 第三方模型从首次调用起按 API 牌价另付。"
    },
    "plan:plan-0216": {
      "status": "verified",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-pricing-20261013",
        "xai-x-subscription-usage-20261013",
        "tools-cursor-pricing-20261013"
      ],
      "reason": "官方定价文档：月付 $100、年付 $1000；15× Plus 共享周池，高峰优先。"
    },
    "plan:plan-0217": {
      "status": "verified",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "xai-x-subscription-launch-20261013",
        "xai-x-subscription-pricing-20261013",
        "xai-x-subscription-usage-20261013",
        "tools-cursor-pricing-20261013"
      ],
      "reason": "官方定价文档：月付 $200、年付 $2000；50× Plus 共享周池。"
    },
    "plan:plan-0218": {
      "status": "changed",
      "checkedAt": "2026-11-06",
      "sourceIds": [
        "cursor-team-model-fee-20261106"
      ],
      "reason": "Cursor 团队定价说明区分第三方模型 API 用量费与 Cursor 附加费，符合低缓存价条件的模型只付前一项。"
    },
    "plan:plan-0219": {
      "status": "changed",
      "checkedAt": "2026-11-06",
      "sourceIds": [
        "cursor-team-model-fee-20261106"
      ],
      "reason": "Cursor 团队定价说明区分第三方模型 API 用量费与 Cursor 附加费，符合低缓存价条件的模型只付前一项。"
    },
    "plan:plan-0220": {
      "status": "changed",
      "checkedAt": "2026-11-06",
      "sourceIds": [
        "cursor-team-model-fee-20261106"
      ],
      "reason": "Cursor 团队定价说明区分第三方模型 API 用量费与 Cursor 附加费，符合低缓存价条件的模型只付前一项。"
    },
    "api:Anthropic|Claude Haiku 5.5": {
      "status": "verified",
      "checkedAt": "2026-10-13",
      "sourceIds": [
        "claude-api-20261013"
      ],
      "reason": "新收录：提示不超过 100K tokens 时输入 $0.10、缓存命中 $0.01、输出 $0.50；超过 100K 的请求整次按更高一档计价，写在备注。"
    },
    "api:Google|Gemini 4 Argon": {
      "status": "changed",
      "checkedAt": "2026-12-01",
      "sourceIds": [
        "gemini-api-pricing-20261201"
      ],
      "reason": "Gemini API 定价页 Standard 档写明介绍价至 2026-11-30，2026-12-01 起输入 $4、输出 $20、缓存 $0.20。北京时间与 UTC 均已进入 12 月 1 日，按该日起的 Standard 价更新。"
    },
    "plan:plan-0225": {
      "status": "changed",
      "checkedAt": "2026-12-05",
      "sourceIds": [
        "official-freebuff-plans-20261205",
        "official-freebuff-readme-20261205",
        "official-freebuff-home-20261205"
      ],
      "reason": "定价页写出免费档每日 30 小时，README 不再写 5 小时与 4 小时。月费仍为 $0。首页仍写无限使用。"
    },
    "plan:plan-0226": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "kimfree-review-20261216"
      ],
      "reason": "本地开源工具免费，托管推理另付。"
    },
    "plan:plan-0227": {
      "status": "changed",
      "checkedAt": "2026-12-04",
      "sourceIds": [
        "official-kimchi-models-20261204",
        "official-kimchi-pricing-20261204"
      ],
      "reason": "2026-12-04 价目表已无 deepseek-v4.1-flash。订阅月费仍为 $20，含 $25 credits。"
    },
    "plan:plan-0228": {
      "status": "changed",
      "checkedAt": "2026-12-04",
      "sourceIds": [
        "official-kimchi-models-20261204",
        "official-kimchi-pricing-20261204"
      ],
      "reason": "2026-12-04 价目表已无 deepseek-v4.1-flash。席位月费仍为 $35。"
    },
    "plan:plan-0229": {
      "status": "changed",
      "checkedAt": "2026-12-03",
      "sourceIds": [
        "official-kimchi-models-20261203",
        "official-kimchi-pricing-20261203"
      ],
      "reason": "2026-12-03 价目表已移除 deepseek-v4.1-flash。订阅月费未改。"
    },
    "plan:plan-0230": {
      "status": "verified",
      "checkedAt": "2026-10-15",
      "sourceIds": [
        "humanlayer-pricing-20261015",
        "humanlayer-docs-20261015"
      ],
      "reason": "从官方定价、文档核实并首次收录；收录日不视为产品发布日，未知年价及资格不推算。"
    },
    "plan:plan-0231": {
      "status": "verified",
      "checkedAt": "2026-10-15",
      "sourceIds": [
        "humanlayer-pricing-20261015",
        "humanlayer-docs-20261015"
      ],
      "reason": "从官方定价、文档核实并首次收录；收录日不视为产品发布日，未知年价及资格不推算。"
    },
    "plan:plan-0232": {
      "status": "custom",
      "checkedAt": "2026-10-15",
      "sourceIds": [
        "humanlayer-pricing-20261015",
        "humanlayer-docs-20261015"
      ],
      "reason": "从官方定价、文档核实并首次收录；收录日不视为产品发布日，未知年价及资格不推算。"
    },
    "api:Meta|Muse Wonder": {
      "status": "changed",
      "checkedAt": "2026-10-26",
      "sourceIds": [
        "meta-pricing-current-20261026",
        "meta-models-current-20261026"
      ],
      "reason": "10-26 重读当前模型与价格文档，输入/输出/缓存金额均不变；移除当前未再标注的preview说法并明确模式/地区资格，不推断GA日。"
    },
    "api:Meta|Muse Spark 1.3": {
      "status": "changed",
      "checkedAt": "2026-12-15",
      "sourceIds": [
        "official-meta-pricing-20261215",
        "official-meta-models-20261215"
      ],
      "reason": "Standard 与 Contributor 单价未变。官方写明 2026-12-16 太平洋时间 08:00 起移除两个 Contributor 模型标识，Muse Code 订阅中的 Contributor 模式不受影响。"
    },
    "plan:plan-0221": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "musehelp-review-20261216"
      ],
      "reason": "核对帮助中心美国美元标价，不据此确认其他地区可购或含税价。"
    },
    "plan:plan-0222": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "musehelp-review-20261216"
      ],
      "reason": "核对帮助中心美国美元标价，不据此确认其他地区可购或含税价。"
    },
    "plan:plan-0223": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "musehelp-review-20261216"
      ],
      "reason": "核对帮助中心美国美元标价，不据此确认其他地区可购或含税价。"
    },
    "plan:plan-0224": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "musehelp-review-20261216"
      ],
      "reason": "核对帮助中心美国美元标价，不据此确认其他地区可购或含税价。"
    },
    "plan:plan-0241": {
      "status": "changed",
      "checkedAt": "2026-12-02",
      "sourceIds": [
        "official-kiro-pricing-20261202"
      ],
      "reason": "2026-12-02 对照官网原文更新权益说明。月费数字没有变化。"
    },
    "plan:plan-0242": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-46e9f9e2ee8828809296"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0233": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-da2f978979e386fc7c16"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0234": {
      "status": "changed",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "official-96d3c42c2e93b3b6dd5d"
      ],
      "reason": "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。"
    },
    "plan:plan-0240": {
      "status": "changed",
      "checkedAt": "2026-12-28",
      "sourceIds": [
        "opencode-go-teams-prorate-20261228"
      ],
      "reason": "官网写明中途加入按剩余周期折算席位费和月度额度，最低 1 美元，其后按每席每月 20 美元续费。常规席位月费未改。"
    },
    "plan:plan-0243": {
      "status": "changed",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "antigravity-pricing-20261213",
        "antigravity-personal-20261213"
      ],
      "reason": "核对个人免费入口及周额度。"
    },
    "plan:plan-0244": {
      "status": "custom",
      "checkedAt": "2026-11-06",
      "sourceIds": [
        "google-picker-business-20261106",
        "google-picker-credits-20261106",
        "google-picker-editions-20261106",
        "google-picker-antiprice-20261106"
      ],
      "reason": "新收录当前可采购的企业开发工具订阅。官方只报 Standard/Plus 整体起价，逐版席位价留待询价。"
    },
    "plan:plan-0245": {
      "status": "custom",
      "checkedAt": "2026-11-06",
      "sourceIds": [
        "google-picker-business-20261106",
        "google-picker-credits-20261106",
        "google-picker-editions-20261106",
        "google-picker-antiprice-20261106"
      ],
      "reason": "新收录当前可采购的企业开发工具订阅。官方只报 Standard/Plus 整体起价，逐版席位价留待询价。"
    },
    "plan:plan-0246": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "google-plus-2tb-us-20261213"
      ],
      "reason": "仅核对美国 2 TB 版月费。"
    },
    "api:Anthropic|Claude Fable 5.2": {
      "status": "verified",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "review-11412b17c6ea20c1c7"
      ],
      "reason": "官网逐项核对。"
    },
    "api:Anthropic|Claude Mythos 5.2": {
      "status": "verified",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "review-53f9ce89112afd814a"
      ],
      "reason": "官网逐项核对。"
    },
    "api:OpenAI|gpt-6.2-astra": {
      "status": "verified",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "review-81f4fb04c3f8b90596"
      ],
      "reason": "官网逐项核对。"
    },
    "api:OpenAI|gpt-6.2-sol": {
      "status": "verified",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "review-54425edc107e6b6a23"
      ],
      "reason": "官网逐项核对。"
    },
    "api:OpenAI|gpt-6.1-terra": {
      "status": "verified",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "review-ffccbac4d80dfb286c"
      ],
      "reason": "官网逐项核对。"
    },
    "api:Google|Gemini 4 Carbon": {
      "status": "changed",
      "checkedAt": "2026-12-01",
      "sourceIds": [
        "gemini-api-pricing-20261201"
      ],
      "reason": "同一官方定价页，Gemini 4 Carbon Standard 档同样写明 2026-11-30 前 $2 / $10 / $0.10，2026-12-01 起 $4 / $20 / $0.20。"
    },
    "api:Google|Gemini 4 Hydrogen": {
      "status": "verified",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "review-ab8678bcdb846df209"
      ],
      "reason": "官网逐项核对。"
    },
    "api:Google|Gemini 4 Neon": {
      "status": "verified",
      "checkedAt": "2026-11-30",
      "sourceIds": [
        "review-51fce98b871891c8fd"
      ],
      "reason": "官网逐项核对。"
    },
    "plan:plan-0247": {
      "status": "changed",
      "checkedAt": "2026-12-12",
      "sourceIds": [
        "official-freebuff-plans-20261212"
      ],
      "reason": "复核常规月付卡片与年度总额，移除备注中的重复标价。金额以结构化的月费、年付总额和折月价为准。"
    },
    "plan:plan-0248": {
      "status": "changed",
      "checkedAt": "2026-12-12",
      "sourceIds": [
        "official-freebuff-plans-20261212"
      ],
      "reason": "复核常规月付卡片与年度总额，移除备注中的重复标价。金额以结构化的月费、年付总额和折月价为准。"
    },
    "plan:plan-0249": {
      "status": "changed",
      "checkedAt": "2026-12-12",
      "sourceIds": [
        "official-freebuff-plans-20261212"
      ],
      "reason": "复核常规月付卡片与年度总额，移除备注中的重复标价。金额以结构化的月费、年付总额和折月价为准。"
    },
    "plan:plan-0250": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "minimax-mplan-20261213",
        "minimax-usage-20261213"
      ],
      "reason": "核对 M Plan 新售档的人民币月费、全年实付和各模型额度周期。"
    },
    "plan:plan-0251": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "minimax-mplan-20261213",
        "minimax-usage-20261213"
      ],
      "reason": "核对 M Plan 新售档的人民币月费、全年实付和各模型额度周期。"
    },
    "plan:plan-0252": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "minimax-mplan-20261213",
        "minimax-usage-20261213"
      ],
      "reason": "核对 M Plan 新售档的人民币月费、全年实付和各模型额度周期。"
    },
    "plan:plan-0253": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "minimax-mplan-20261213",
        "minimax-usage-20261213"
      ],
      "reason": "核对 M Plan 新售档的人民币月费、全年实付和各模型额度周期。"
    },
    "plan:plan-0254": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "kimi-code-members-20261213",
        "kimi-membership-20261213"
      ],
      "reason": "补入 Ultra 的编程资格、连续包月与年费。"
    },
    "api:MiniMax|MiniMax-M4": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "minimax-m4-api-20261213"
      ],
      "reason": "核对中国站实时推理的每百万 tokens 人民币报价，缓存写入不并入命中价。"
    },
    "api:MiniMax|MiniMax-M3.1-Flash": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "minimax-m4-api-20261213"
      ],
      "reason": "核对中国站实时推理的每百万 tokens 人民币报价，缓存写入不并入命中价。"
    },
    "api:月之暗面 Kimi|kimi-k3.1-pro": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "kimi-k31-price-20261213"
      ],
      "reason": "核对中国站实时推理的每百万 tokens 人民币报价，缓存写入不并入命中价。"
    },
    "api:月之暗面 Kimi|kimi-k3.1-pro-highspeed": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "kimi-k31-price-20261213"
      ],
      "reason": "核对中国站实时推理的每百万 tokens 人民币报价，缓存写入不并入命中价。"
    },
    "plan:plan-0255": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "ark-agent-20261213",
        "ark-agent-dsh-20261213"
      ],
      "reason": "将此前只在 Small 备注中的其他在售档分别列出，按档核实模型权限与限额。"
    },
    "plan:plan-0256": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "ark-agent-20261213",
        "ark-agent-dsh-20261213"
      ],
      "reason": "将此前只在 Small 备注中的其他在售档分别列出，按档核实模型权限与限额。"
    },
    "plan:plan-0257": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "ark-agent-20261213",
        "ark-agent-dsh-20261213"
      ],
      "reason": "将此前只在 Small 备注中的其他在售档分别列出，按档核实模型权限与限额。"
    },
    "plan:plan-0258": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "step-plans-20261213",
        "step-tier-change-20261213",
        "step-models-20261213"
      ],
      "reason": "新 Max 与原价 699 元的老用户 Max 分开登记。"
    },
    "plan:plan-0259": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "comate-saas-20261213"
      ],
      "reason": "核对百度文心快码公开订阅价和模型额度。"
    },
    "plan:plan-0260": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "comate-saas-20261213"
      ],
      "reason": "核对百度文心快码公开订阅价和模型额度。"
    },
    "plan:plan-0261": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "comate-saas-20261213"
      ],
      "reason": "核对百度文心快码公开订阅价和模型额度。"
    },
    "plan:plan-0262": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "comate-saas-20261213"
      ],
      "reason": "核对百度文心快码公开订阅价和模型额度。"
    },
    "plan:plan-0263": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "comate-saas-20261213"
      ],
      "reason": "核对百度文心快码公开订阅价和模型额度。"
    },
    "plan:plan-0264": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "r4-packages-20261213"
      ],
      "reason": "登记 30 天一次性预付包，排除于月订阅推荐。"
    },
    "plan:plan-0265": {
      "status": "verified",
      "checkedAt": "2026-12-13",
      "sourceIds": [
        "r4-packages-20261213"
      ],
      "reason": "登记 30 天一次性预付包，排除于月订阅推荐。"
    },
    "plan:plan-0266": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "trae-intl-20261216"
      ],
      "reason": "核对免费档补全次数、云端并发和一次性用量。"
    },
    "plan:plan-0267": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "trae-intl-20261216"
      ],
      "reason": "按当前月付及年付商品分别核对额度与价格。"
    },
    "plan:plan-0268": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "trae-intl-20261216"
      ],
      "reason": "按当前月付及年付商品分别核对额度与价格。"
    },
    "plan:plan-0269": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "amp-tiers-20261216"
      ],
      "reason": "切换个人订阅选项后核对月价、托管时长和模型额度。"
    },
    "plan:plan-0270": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "amp-tiers-20261216"
      ],
      "reason": "切换个人订阅选项后核对月价、托管时长和模型额度。"
    },
    "plan:plan-0271": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "amp-tiers-20261216"
      ],
      "reason": "切换个人订阅选项后核对月价、托管时长和模型额度。"
    },
    "plan:plan-0272": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "qianfan-prices-20261216"
      ],
      "reason": "新增的积分制档位有独立定价，保留新老用户活动条件。"
    },
    "plan:plan-0273": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "devin-team-20261216"
      ],
      "reason": "核实整队月费及共享方式，保留旧版单席记录。"
    },
    "plan:plan-0274": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "aliyun-team-20261216"
      ],
      "reason": "核对团队席位月费和每席额度，额外加油包单独计费。"
    },
    "plan:plan-0275": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "aliyun-team-20261216"
      ],
      "reason": "核对团队席位月费和每席额度，额外加油包单独计费。"
    },
    "plan:plan-0276": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "gemini-team-20261216"
      ],
      "reason": "按官网团队方案和月付脚注分别核对，年付只列起价。"
    },
    "plan:plan-0277": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "gemini-team-20261216"
      ],
      "reason": "按官网团队方案和月付脚注分别核对，年付只列起价。"
    },
    "plan:plan-0278": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "codearts-personal-20261216"
      ],
      "reason": "按个人版规格表核对单月标价、套餐积分和云端并发，排除活动福利积分。"
    },
    "plan:plan-0279": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "codearts-personal-20261216",
        "codearts-announcement-20261216"
      ],
      "reason": "按个人版规格表核对单月标价、套餐积分和云端并发，排除活动福利积分。"
    },
    "plan:plan-0280": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "codearts-personal-20261216",
        "codearts-announcement-20261216"
      ],
      "reason": "按个人版规格表核对单月标价、套餐积分和云端并发，排除活动福利积分。"
    },
    "plan:plan-0281": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "codearts-personal-20261216"
      ],
      "reason": "按个人版规格表核对单月标价、套餐积分和云端并发，排除活动福利积分。"
    },
    "plan:plan-0282": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "codearts-enterprise-20261216"
      ],
      "reason": "按企业专业版单席月费、积分及并发计。"
    },
    "plan:plan-0283": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "bigteam-review-20261216",
        "bigterms-review-20261216"
      ],
      "reason": "官网团队购买页和席位权益文档交叉核对。2 席起购，展示单席月价。"
    },
    "plan:plan-0284": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "zai-review-20261216",
        "zaiteam-review-20261216"
      ],
      "reason": "官网团队购买页和席位权益文档交叉核对。2 席起购，展示单席月价。"
    },
    "plan:plan-0285": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "zai-review-20261216",
        "zaiteam-review-20261216"
      ],
      "reason": "官网团队购买页和席位权益文档交叉核对。2 席起购，展示单席月价。"
    },
    "plan:plan-0286": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "proton-pricing-20261216",
        "proton-blog-20261216"
      ],
      "reason": "免费档为 $0，无需信用卡。对话条数未公布，Lumo Code 需自备模型密钥。"
    },
    "plan:plan-0287": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "proton-pricing-20261216",
        "proton-blog-20261216"
      ],
      "reason": "定价页给出月付实价、年付折月和全年实付。用量条数未公布。"
    },
    "plan:plan-0288": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "proton-pricing-20261216",
        "proton-blog-20261216"
      ],
      "reason": "定价页给出月付实价、年付折月和全年实付。用量条数未公布。"
    },
    "plan:plan-0289": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "proton-pricing-20261216",
        "proton-blog-20261216"
      ],
      "reason": "定价页给出月付实价、年付折月和全年实付。用量条数未公布。"
    },
    "plan:plan-0290": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "proton-pricing-20261216",
        "proton-blog-20261216"
      ],
      "reason": "商业附加项按席计费。定价页给出月付实价和年付总额。API 赠送额度来自官方博文。"
    },
    "api:MiniMax|MiniMax-M4-Highspeed": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "minimax-pricing-20261216"
      ],
      "reason": "国际价目按百万 tokens 列出高速版输入、缓存读取和输出单价。"
    },
    "api:Proton|Lumo Lite": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "proton-blog-20261216"
      ],
      "reason": "官方博文列出每百万 tokens 的输入、缓存输入和输出价。"
    },
    "api:Proton|Lumo Max": {
      "status": "verified",
      "checkedAt": "2026-12-16",
      "sourceIds": [
        "proton-blog-20261216"
      ],
      "reason": "官方博文列出每百万 tokens 的输入、缓存输入和输出价。"
    }
  }
};
/** @param {{ id?: string, vendor?: string, model?: string } | null | undefined} p @param {"plan" | "api" | "payg"} [kind] @returns {PriceVerification | null} */
function priceCheckOf(p, kind = "plan") {
  if (!p) return null;
  return PRICE_CHECKS.rows[kind + ":" + (kind === "plan" ? p.id : p.vendor + "|" + p.model)] || null;
}
/** @param {{ id?: string, vendor?: string, model?: string } | null | undefined} p @param {"plan" | "api" | "payg"} [kind] */
function isPriceConfirmed(p, kind = "plan") {
  const check = priceCheckOf(p, kind);
  return !check || (check.status !== "unverified" && check.status !== "retired");
}
/* 核价台账保留维护时的字段名与内部口径；页面、导出和校验器统一经这里改写成读者能懂的说法。
   台账里的「库存」多指本站原记录（与商品库存同字），只改写这种用法，「实际库存」「库存售罄」等保持原意。 */
/** @param {string | null | undefined} reason */
function displayPriceReason(reason) {
  return String(reason || "")
    .replace(/现有priceM为展示目录价/g, "当前展示的是公开目录月费")
    .replace(/在本项目\s*seat\s*会使其退出\s*isPersonalMonthly\s*与\s*eligibleProfiles/g, "标为按席位会让它退出个人月付与推荐范围")
    .replace(/\bseat\s*=\s*true\b/g, "按席位计费")
    .replace(/isPersonalMonthly/g, "个人月付范围").replace(/eligibleProfiles/g, "推荐候选")
    .replace(/priceM/g, "月付价").replace(/priceY/g, "年付折月价")
    .replace(/(月付价|年付折月价)\s*=\s*null/g, "$1为空（官方未列）")
    .replace(/(月付价|年付折月价)\s*=\s*0/g, "$1为 0（免费口径）")
    .replace(/本记录\s*null/g, "本记录价格为空").replace(/保持两者\s*null/g, "两者保持为空").replace(/\bnull\b/g, "空值")
    .replace(/与库存相同/g, "与本站原记录相同").replace(/保留库存历史值/g, "保留本站原历史值")
    .replace(/库存(?=中的|是|没有|个人分类|\s*[¥$\d])/g, "本站原记录");
}
/* 用户可见文字里不应出现的内部字段名与开发用语；校验器对改写后的文字检查。 */
const INTERNAL_TEXT_RE = /\bprice[MY]\b|\bseat\b\s*(?:=|会)|isPersonalMonthly|eligibleProfiles|fieldRefs|modelBaseRef|\bnull\b|\bundefined\b|plan-\d{4}/;

/* ============================================================
 * 已确认变更的读者文字：页面「我的关注」与 RSS（scripts/maintenance/build-maintenance.js）共用同一套字段名与取值说法。
 * 继承引用（fieldRefs、modelBaseRef）只影响字段从哪一档读取，不单列给读者；新收录只列价格、额度与官网链接等要点，
 * 其余结构字段在完整权益里查看。并入主条目显示主条目名称，不露出永久 ID。
 * ============================================================ */
/** @type {Record<string, string>} */
const CHANGE_FIELD_LABELS = {
  plan: "套餐名", model: "模型名", label: "显示名",
  priceM: "月付价", priceY: "年付折月价", annualTotal: "年付全年金额", autoRenewMonthly: "连续包月价", singleMonthPrice: "单月购买价",
  cur: "币种", seat: "按席位计费", quota: "额度", models: "模型", tools: "工具", note: "备注", url: "官网链接",
  status: "核查状态", availability: "销售状态", renewalOnly: "仅老用户续费", billingUnit: "计价单位", freeCodingEntry: "可当免费编程入口",
  accessUnstable: "访问异常", sameAs: "并入主条目", cat: "类别", region: "地区", windowPeriod: "额度周期", quotaSharing: "模型额度共享",
  codingSurface: "编程入口", ownClient: "自家客户端", includedModelQuota: "含模型推理额度", modelAccess: "模型接入方式",
  purchaseCountries: "限购国家", modelIncludes: "本档追加模型", modelExcludes: "本档不支持的模型",
  inUSD: "输入 USD/M", outUSD: "输出 USD/M", inCNY: "输入 CNY/M", outCNY: "输出 CNY/M",
  apiIn: "输入单价", apiOut: "输出单价", apiCache: "缓存命中单价", source: "来源",
};
/** @type {Record<string, Record<string, string>>} */
const CHANGE_VALUE_LABELS = {
  cat: { official: "模型官方订阅", tool: "第三方工具", cloud: "云厂商", team: "团队/企业" },
  region: { cn: "国内", intl: "国际" },
  availability: { "sold-out": "售罄", retired: "已停售", limited: "限量抢购" },
  billingUnit: { "one-time": "一次性预付", "four-weeks": "每 4 周" },
  windowPeriod: { "5h": "5 小时窗口", week: "每周", month: "每月", none: "无 5 小时上限", unknown: "未公开" },
  quotaSharing: { shared: "共用", separate: "分池", unknown: "未公开" },
  modelAccess: { included: "套餐内含", byok: "自备 Key", metered: "按量另计" },
  status: { verified: "已核实", changed: "已校正", unverified: "待核实", retired: "已停售", custom: "需询价" },
};
/* 省略即有确定含义的结构字段：变更前后缺省时写出这层含义，而不是「未记录」。 */
/** @type {Record<string, string>} */
const CHANGE_ABSENT_TEXT = {
  renewalOnly: "否", accessUnstable: "否", freeCodingEntry: "是", sameAs: "无", availability: "在售", billingUnit: "按月",
  modelIncludes: "无", modelExcludes: "无", purchaseCountries: "不限",
};
/* 新收录的档位只列这些要点，避免把全部结构字段当作「从无到有」的变化。 */
const ADDITION_FIELDS = ["priceM", "priceY", "annualTotal", "cur", "seat", "quota", "url"];
/** 一条变更是否为新收录（标识字段及其余字段此前都不存在）。
 * @param {{ kind: string, fields: string[], before: Record<string, unknown> }} change */
function isAdditionChange(change) {
  const key = change.kind === "plan" ? "plan" : "model";
  return change.fields.includes(key) && change.fields.every((field) => change.before[field] == null);
}
/** @param {string} field @param {unknown} value @returns {string} */
function changeValueText(field, value) {
  if (value == null) return Object.prototype.hasOwnProperty.call(CHANGE_ABSENT_TEXT, field) ? CHANGE_ABSENT_TEXT[field] : "未记录";
  if (field === "sameAs" && typeof value === "string") {
    const target = findPlanReference(value);
    return target ? target.vendor + " " + target.plan : "另一条目";
  }
  if (typeof value === "boolean") return value ? "是" : "否";
  const named = Object.prototype.hasOwnProperty.call(CHANGE_VALUE_LABELS, field) ? CHANGE_VALUE_LABELS[field] : null;
  if (named && typeof value === "string" && Object.prototype.hasOwnProperty.call(named, value)) return named[value];
  if (Array.isArray(value)) return value.map(String).join("、");
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}
/** 变更的读者展示：未登记读者名称的字段（继承引用等）不列出。
 * @param {{ kind: string, fields: string[], before: Record<string, unknown>, after: Record<string, unknown> }} change
 * @returns {{ addition: boolean, fields: { label: string, before: string, after: string }[] }} */
function changeDisplay(change) {
  const addition = isAdditionChange(change);
  const order = Object.keys(CHANGE_FIELD_LABELS);
  /* 按读者关心的顺序排列：名称、价格、额度、模型与工具、备注和链接，再到结构字段。 */
  const visible = change.fields.filter((field) => Object.prototype.hasOwnProperty.call(CHANGE_FIELD_LABELS, field) && (!addition || ADDITION_FIELDS.includes(field)))
    .sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return { addition, fields: visible.map((field) => ({ label: CHANGE_FIELD_LABELS[field], before: changeValueText(field, change.before[field]), after: changeValueText(field, change.after[field]) })) };
}
