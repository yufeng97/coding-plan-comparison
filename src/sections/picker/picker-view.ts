import { matchModelRoles, isPersonalMonthly, isFreeCodingEntry, resolvedField, PLANS, mainlandAccessOf } from '@generated/catalog';
import { displayModelName, fmtCNY, mainlandAccessText, shortVendor, trunc } from "@domain/core";
import { protocolDisplayName } from "@domain/benchmark-protocols";
import { publicModelDisplayName, publicScoreText } from "@domain/benchmarks";
import { fmtTok } from "@domain/metrics";
import { PICKER_PRIORITY_LABELS } from "@domain/picker/ability";
import { BUDGET_EPS, pickerMoney } from "@domain/picker/payment";
import { matchesTool, planProfile, recommendablePlan, tokenEvidence, TOOL_NAMES, TOOL_OWN_VENDOR } from "@domain/picker/profile";
import type { RouteCardData } from "@domain/picker/routes";
import { tierAdviceReasons } from "@domain/picker/tier-advice";
import { meteredText, quotaLabel, roleDisplayName, roleUseText, sameWindowText, windowNoteShort, windowSentence } from "@domain/picker/text";
import { pickerState } from "@state/app";
import { pickerGuidance, cheaperTiers, currentPickerRoutes, currentPickerSelection, matchesPickerRegion, ownVendorPlan, pickerEmptyReason, pickerMonthlyCNY, pickerPaymentQuote, pickerPriority, pickerToolRelationship, priceDecidedMain, priceLine, upgradeBudgetCeiling } from "@state/picker";

/* 推荐卡片的视图模型只含文字与数据，卡片 DOM 由 Vue 组件渲染。 */

export type PickerRole = ReturnType<typeof matchModelRoles>[number];
export type PickerProfile = {
  p: Plan; included: PickerRole[]; metered: PickerRole[]; headline: PickerRole | null;
  ceilings: PickerRole[]; loose: PickerRole[]; shared: boolean; windowPeriod: string;
  sharing: string; internalDaily: PickerRole[];
};
export type PickerLine = { label: string; text: string };
export type PickerNotice = { kind: "miss" | "avoid"; text: string; action?: { key: keyof typeof pickerState; value: string; text: string } };
export type PickerCardKpis = { bench: string; quota: string; tools: string; estimate: string };
export type PickerCardModel = {
  accent: string; title: string; extraBadges?: string[]; plan: Plan; reasons: string[]; lines: PickerLine[];
  kpis?: PickerCardKpis; role?: PickerRole; tiers?: PickerProfile; reference?: boolean; ignoreRegion?: boolean; notices: PickerNotice[];
};
const state = pickerState;
const accent = ["var(--card-main)", "var(--card-daily)", "var(--card-upgrade)", "var(--card-reference)"];
/* 工具与自家厂商的对应只在 domain/picker/profile 维护一处；说明按工具区分。 */
const ownNotes: Record<string, string> = {
  cursor: "Cursor 的新订阅由 X Subscription 承载：Grok 与 Cursor 共用每周额度，第三方模型从 Premium 起按 API 牌价另付；请对照具体档位的总费用、支持工具和额度规则。",
  claude: "Claude 官方订阅用的是 Claude Code 本身，模型和额度都是第一方；是否最优看第一张卡的对比。",
  codex: "ChatGPT 官方订阅用 Codex 本身，模型和额度都是第一方；是否最优看第一张卡的对比。",
};
const line = (label: string, text: string): PickerLine => ({ label, text });
const names = (p: Plan, roles: PickerRole[]) => roles.map((role) => roleDisplayName(p, role)).join("、");
function card(index: number, title: string, plan: Plan, reasons: string[], lines: PickerLine[], tierContext?: string): PickerCardModel {
  return { accent: accent[index]!, title, plan, reasons: tierAdviceReasons(plan, tierContext) ?? reasons, lines, notices: [] };
}
export function internationalNotice(p: Plan): PickerNotice {
  const access = mainlandAccessOf(p);
  const text = access?.status === "unsupported" ? "官方支持地区不含中国大陆"
    : access ? "在中国大陆部分模型不可用" : "中国大陆可用性待核实";
  return { kind: "avoid", text: access ? `${text}（${access.checkedAt} 核查）。` : text + "，请在官网确认账号资格。" };
}
export function mainCard(main: PickerProfile, pool: PickerProfile[]) {
  const p = main.p;
  const daily = state.task === "daily" && main.loose.length > 0;
  const role = daily || !main.headline ? main.loose[0] : main.headline;
  const compatible = TOOL_OWN_VENDOR[state.tool] && p.vendor !== TOOL_OWN_VENDOR[state.tool];
  const modelLabel = role ? `${compatible ? `${TOOL_NAMES[state.tool]} 兼容接入 · ` : ""}${roleDisplayName(p, role)}` : "";
  const reasons = [modelLabel ? `${modelLabel} 适合${daily || !main.headline ? "日常编码" : "复杂编码任务"}` : "附赠编程推理额度"];
  const evidence = tokenEvidence(p, role);
  reasons.push(evidence ? `按官方额度规则折算，保守参考下限约 ${fmtTok(evidence.tokens)} tokens/月（统一假设，置信${evidence.conf}）`
    : priceDecidedMain(main, pool) ? "同档候选的额度都无法折算，按月费较低选出；可展开其他候选对照模型与评测" : "可用 token 总量未公开，购买前核对额度规则");
  if (daily && main.headline) reasons.push(`同档已包含 ${roleDisplayName(p, main.headline)}，可用于复杂任务`);
  else if (!daily && main.headline && main.loose.length) reasons.push(`日常已包含 ${names(p, main.loose)}；${main.shared || main.sharing === "shared" ? "共用额度池" : main.sharing === "separate" ? "模型额度分池" : "共享关系未公开"}`);
  else if (state.task === "both" && !main.headline) reasons.push("当前条件仅匹配日常模型，复杂任务需另找方案");
  else if (state.task === "both" && !main.loose.length) reasons.push("本档未匹配日常模型，日常入口需单独确认");
  else reasons.push("满足当前预算、地区与工具条件");
  const lines = [line("选取理由", pickerGuidance.pickerChoiceReason(main))];
  const relationship = pickerToolRelationship(p);
  if (relationship) lines.push(line("工具与模型", relationship));
  if (daily) {
    lines.push(line("日常", `${names(p, main.loose)}。${roleUseText(main.loose[0])}。`), line(quotaLabel(p), windowSentence(p, main.loose[0])));
    if (main.headline) lines.push(line("同档还有", `${roleDisplayName(p, main.headline)}。${windowNoteShort(main)}`));
  } else if (main.headline) {
    const ceiling = main.ceilings.find((r) => r.id !== main.headline!.id);
    let hard = `${roleDisplayName(p, main.headline)}。${roleUseText(main.headline)}。`;
    if (ceiling) hard += `${roleDisplayName(p, ceiling)} 也能开，${roleUseText(ceiling)}。`;
    lines.push(line("复杂任务", hard), line(quotaLabel(p), windowSentence(p, main.headline)));
    if (state.task === "both" && main.loose.length) lines.push(line("日常已包含", names(p, main.loose)));
  } else lines.push(line("日常", `${names(p, main.loose)}。${roleUseText(main.loose[0])}。`), line(quotaLabel(p), windowSentence(p, main.loose[0])));
  const meter = meteredText(main);
  if (meter) lines.push(line("另一池", meter));
  else if (!daily && !main.headline) lines.push(line("复杂任务", "这组条件里没有能单独拿来做复杂任务的模型，这档先覆盖日常。"));
  const peer = !daily && main.headline ? pickerGuidance.peerNote(main, pool) : "";
  if (peer) lines.push(line("同预算", peer));
  const cheaper = cheaperTiers(main);
  if (cheaper.length) lines.push(line("省钱档", `同一模型系列还有更便宜的 ${cheaper.slice(0, 2).map((x) => `${x.p.plan}（${priceLine(x.p)}）`).join("、")}，具体版本与额度差请核对官网。`));
  const result = card(0, daily || !main.headline ? "主计划 · 日常" : "主计划 · 复杂任务", p, reasons, lines, modelLabel);
  result.role = role;
  result.tiers = main;
  return result;
}
export function dailyCard(main: PickerProfile, pool: PickerProfile[]) {
  if (state.task !== "both" || main.internalDaily.length || (main.loose.length && !main.shared)) return null;
  const supplement = pickerGuidance.pickSupplement(main, pool);
  if (!supplement.chosen) return null;
  const p = supplement.chosen.p;
  const roles = supplement.chosen.internalDaily.length ? supplement.chosen.internalDaily : supplement.chosen.loose;
  const total = pickerMonthlyCNY(main.p) + pickerMonthlyCNY(p);
  const lines: PickerLine[] = [];
  if (main.headline) lines.push(line("主计划额度", sameWindowText(main)));
  if (main.loose.length) lines.push(line("不用另买", "主计划已包含日常模型；仅在需要另一份额度时考虑这个可选入口。"));
  lines.push(line("两档合计月费", `约 ${fmtCNY(total)}（按页面汇率折算）`));
  const combinedPrice = `两档合计约 ${fmtCNY(total)}/月，在当前预算内`;
  return card(1, "可选日常补充", p, [`日常可用 ${names(p, roles)}`, isFreeCodingEntry(p) ? "独立免费入口，无需额外月费" : "可选的另一份订阅，用量不占主计划额度", combinedPrice], lines, combinedPrice);
}
export function upgradeCard(main: PickerProfile) {
  const next = pickerGuidance.nextTier(main) as PickerProfile | null;
  if (!next) return null;
  const cap = upgradeBudgetCeiling();
  const over = state.budget !== "any" && pickerMonthlyCNY(next.p) > Number(state.budget) + BUDGET_EPS;
  const role = state.task === "daily" || !main.headline ? next.loose[0] : next.headline;
  const budgetNote = over ? `高于当前预算${Number.isFinite(cap) ? `，在下一档 ≤${fmtCNY(cap)} 内` : ""}` : "月费仍在当前预算内";
  return card(2, "同厂商升级参考", next.p, [budgetNote, role ? `可使用 ${roleDisplayName(next.p, role)}，主要比较额度差异` : "同厂商更高档位，可对照额度规则", "这是升级替代方案，无需与主计划同时购买"], [line("多出来的是", pickerGuidance.unlockText(main, next))], budgetNote);
}
export function ownCard(main: PickerProfile | null) {
  const vendor = TOOL_OWN_VENDOR[state.tool];
  if (!vendor || main?.p.vendor === vendor) return null;
  const picked = ownVendorPlan(vendor);
  if (!picked) return null;
  const { plan: p, regionMiss } = picked;
  const prof = planProfile(p) as PickerProfile;
  const quote = pickerPaymentQuote(p);
  const role = state.task === "daily" ? prof.loose[0] || prof.headline : prof.headline || prof.loose[0];
  const taskMiss = state.task === "daily" ? !prof.loose.length : !prof.headline;
  const metered = state.task !== "daily" && !prof.headline && prof.metered.some((r) => r.task === "hard");
  const lines = [line("工具与模型", pickerToolRelationship(p))];
  if (metered) lines.push(line("复杂任务", "复杂任务模型在按量池，按模型牌价扣用量；请核对本档附赠额度、超额费用与任务总成本。"));
  if (role) lines.push(line(role.task === "hard" ? "复杂任务" : "日常", `${roleDisplayName(p, role)}。${roleUseText(role)}。`));
  else lines.push(line("额度", trunc(resolvedField(p, "quota"), 80)));
  if (prof.loose.length && prof.headline) lines.push(line("日常", `${names(p, prof.loose)}。${windowNoteShort(prof)}`));
  const over = quote.available && state.budget !== "any" && quote.monthlyCNY! > (state.budget === "0" ? 0 : Number(state.budget) + BUDGET_EPS);
  const selection = metered ? "复杂任务模型使用按量池，额度和费用不能与独立主力模型额度直接比较；此卡按公开月费展示参考。" : taskMiss ? "该厂商个人档未明确列出匹配所选任务的模型，仅按公开月费展示参考，任务能力需另行核对。" : picked.withinBudget ? state.budget === "any" ? "预算不限，与主计划采用相同规则，按所选任务和公开额度优先选档；额度打平时选月费较低的档位。" : "与主计划采用相同规则，先满足当前预算，再按所选任务和公开额度选档。" : quote.available ? "当前预算放不下任务适配档，展示月费最低的一档作参考。" : "任务适配档未列所选付款方式价格，仅展示套餐权益作参考。";
  lines.push(line("选档依据", selection));
  if (main && !regionMiss && quote.available && !over) lines.push(line("和主计划", `它没有赢下这组条件的主计划（见第一张卡）。${ownNotes[state.tool] || ""}`));
  const mainlandMiss = regionMiss && state.mainland === "usable" && (state.region === "all" || p.region === state.region);
  const reasons = [metered ? "复杂任务模型在按量池，需核对额度与费用" : taskMiss ? `${shortVendor(vendor)} 个人档都没有匹配所选任务的模型，仅供对照` : `所选工具的原生订阅${role ? ` · ${roleDisplayName(p, role)}` : ""}`, metered ? "套餐月费不等于所有复杂任务的总费用" : taskMiss ? "任务能力需另行核对；此卡仅供参考" : picked.withinBudget ? state.budget === "any" ? "预算不限，按任务与公开额度优先选档" : "预算内按任务与公开额度优先选档" : quote.available ? "预算内没有任务适配档，展示最低月费参考" : "所选付款方式未列公开价，无法按预算选档", mainlandMiss ? "官方支持地区不含中国大陆；此卡仅供参考" : regionMiss ? "当前地区不符合；此卡仅供参考" : !quote.available ? "所选付款方式未列价格；此卡仅供参考" : over ? "高于当前预算；此卡仅供参考" : "价格符合预算，比较模型与额度后再选"];
  const result = card(3, `${shortVendor(vendor)} ${mainlandMiss ? "限区参考" : regionMiss ? "国际参考" : "自家订阅"}`, p, reasons, lines, picked.referenceContext);
  if (!metered && !taskMiss) result.role = role ?? undefined;
  result.tiers = prof;
  result.reference = true;
  result.ignoreRegion = regionMiss;
  if (!quote.available) result.notices.push({ kind: "miss", text: `所选付款方式（${quote.label}）未列公开价格，无法按预算比较。`, action: { key: "billing", value: "M", text: "改看月付标价" } });
  else if (over) result.notices.push({ kind: "miss", text: `高于当前预算${state.budget === "0" ? "（筛选为免费）" : " " + fmtCNY(Number(state.budget))}。`, action: { key: "budget", value: "any", text: "把预算放开" } });
  if (mainlandMiss) result.notices.push({ kind: "avoid", text: `${vendor} 官方支持地区不含中国大陆，当前「排除不支持中国大陆」筛选把它排除了。`, action: { key: "mainland", value: "all", text: "取消排除限区再看" } });
  else if (regionMiss) result.notices.push({ kind: "avoid", text: `${vendor} 只有国际档，当前地区筛选把它排除了。`, action: { key: "region", value: "all", text: "把地区改成「不限」再看" } });
  return result;
}
export function pickerView() {
  const selection = currentPickerSelection();
  const pool = selection.pool as PickerProfile[];
  const main = selection.main as PickerProfile | null;
  const own = ownCard(main);
  const cards = main ? [mainCard(main, pool), dailyCard(main, pool), upgradeCard(main), own].filter((value): value is PickerCardModel => value !== null) : own ? [own] : [];
  const shown = new Set(cards.map((x) => x.plan.id));
  const alternatives = main ? (pickerGuidance.alternativeProfiles(pool, main, shown) as PickerProfile[]).map((x) => {
    const difference = pickerMonthlyCNY(main.p) - pickerMonthlyCNY(x.p);
    const saving = difference > BUDGET_EPS ? `每月比主计划少 ${fmtCNY(difference)}` : "";
    const tradeoff = saving ? `${saving}；请同时比较模型与额度。` : x.p.vendor !== main.p.vendor ? "来自另一厂商，可以比较模型、服务权益与额度规则。" : "同厂商另一档位，可比较月费和额度规则。";
    const role = state.task === "daily" ? x.loose[0] : x.headline || x.loose[0];
    const result = card(3, "预算内候选", x.p, [tradeoff, `${roleDisplayName(x.p, role)} 适合当前任务`, "满足当前预算、地区与工具条件"], [line("模型与额度", `${roleDisplayName(x.p, role)}。${windowSentence(x.p, role)}`)], saving);
    result.role = role;
    return result;
  }) : [];
  return { pool, main, cards, alternatives, ranked: main ? pickerGuidance.rankedCandidates(pool, main) as PickerProfile[] : [], empty: main ? "" : pickerEmptyReason(pool), note: main ? `符合条件 ${pool.length} 档 · ${priorityLabel()}。规则与口径见下方「推荐规则与口径」。` : own ? "上面是所选工具的自家订阅，供参考；请结合预算、地区和所选任务查看，参考卡不等于当前条件下的推荐。中转站不参与。" : "平台免费但推理另付费的工具不作为免费模型套餐推荐；国家限定套餐保留在完整数据表，不参与通用推荐。中转站不参与。" };
}
export function priorityLabel() { return PICKER_PRIORITY_LABELS[pickerPriority() as keyof typeof PICKER_PRIORITY_LABELS]; }
export function pickerPolicy() {
  const basis = state.task === "daily" ? "在当前条件内，日常优先独立额度池，再比较可折算额度和月费。" : "在当前条件内，复杂任务按模型用途分组，再比较可折算额度、倍率与套餐类别。";
  const priority = pickerPriority() === "ability" ? `当前按主力模型在 ${protocolDisplayName(state.protocol)} 的已公布成绩优先排序，未上榜的排在后面，再按上述规则比较。` : pickerPriority() === "price" ? "当前为「价格优先」：在满足任务与条件的档位中先选所选付款方式月均价最低的，再按上述规则比较。" : "";
  return basis + (state.budget === "any" ? "预算不限会优先较大额度档；省钱档与公开评测见详情。" : "公开评测仅供能力参考；额度未知时结合套餐类别与月费选择。") + priority;
}
export function paymentSummary(p: Plan, compact = false) {
  if (p.priceM === 0) return [];
  const q = pickerPaymentQuote(p);
  if (!q.available) return [`未列公开${q.label}价格；此卡仅供对照。`];
  if (q.monthlyNative === 0) return [];
  const period = q.periodMonths === 12 ? "年" : "月";
  const approx = q.annualApprox ? "约 " : "";
  const charges = `首次 ${approx}${pickerMoney(q.firstNative, q.cur)}；按当前价续期 ${approx}${pickerMoney(q.renewalNative, q.cur)}/${period}`;
  if (compact) return [charges + (q.inferred ? "（按标价估算）。" : "。")];
  const basis = q.periodMonths === 12 ? "，一次支付全年" + (q.annualApprox ? "（折月价×12估算）" : "") : "（费用情景）";
  return [`${q.label} · ${q.inferred ? "未单列连续包月价，按月付标价计（已核价的连续包月价都不高于标价）；" : ""}${charges}。`, `按当前价连续使用 12 个月 ${approx}${pickerMoney(q.annualNative, q.cur)}${basis}；续费与优惠资格以结算页为准。`];
}
export function usageLines(p: Plan): PickerLine[] {
  const qualification = p.purchaseCountries?.length ? `仅限 ${p.purchaseCountries.join("、")}，购买前核对账号与支付资格。` : p.region === "intl" ? `国际档需自行核对所在地、账号和支付资格；地区筛选不保证每个国家可购买。中国大陆：${mainlandAccessText(p)}` : "国内档仍需核对购买账号、活动资格与续费条件。";
  const window = p.windowPeriod === "unknown" || !p.windowPeriod ? "重置窗口尚未确认，不能按固定时间估计恢复。" : `公开窗口：${resolvedField(p, "quota")}；实际恢复以账户页面和官方规则为准。`;
  return [line("支持模型", resolvedField(p, "models")), line("支持工具", resolvedField(p, "tools")), line("购买资格", qualification), line("打满后", `${window} 先暂停可延后任务并查看剩余额度；使用其他已确认套餐时先核对共享池与费用。自备 Key、工具订阅或按量加购可能另收费，未知推理费用不计作免费。`)];
}
/** 档位表按哪个模型系列列出同厂商各档：卡片已定的角色优先，否则按所选任务取日常或复杂任务主力模型。 */
export function tierRole(model: PickerCardModel) {
  const main = model.tiers;
  return model.role || (main ? state.task === "daily" ? main.loose[0] || main.headline : main.headline || main.loose[0] : null) || null;
}
export function tierRows(model: PickerCardModel) {
  if (!model.tiers) return [];
  const main = model.tiers;
  const role = tierRole(model);
  if (!role) return [];
  const cap = state.budget === "any" ? Infinity : Number(state.budget);
  const profiles = PLANS.filter((p) => p.vendor === main.p.vendor && isPersonalMonthly(p) && recommendablePlan(p) && (model.ignoreRegion || matchesPickerRegion(p)) && matchesTool(p, state.tool) && pickerPaymentQuote(p).available).map((p) => planProfile(p) as PickerProfile);
  const tiers = profiles.filter((x) => (x.headline && x.headline.id === role.id) || x.loose.some((r) => r.id === role.id)).filter((x) => x.p === main.p || pickerMonthlyCNY(x.p) <= upgradeBudgetCeiling() + BUDGET_EPS).sort((a, b) => pickerMonthlyCNY(a.p) - pickerMonthlyCNY(b.p));
  return tiers.length < 2 ? [] : tiers.map((x) => {
    const evidence = tokenEvidence(x.p, role);
    const price = pickerMonthlyCNY(x.p);
    return { plan: x.p, current: x.p === main.p, price, quota: evidence ? "下限约 " + fmtTok(evidence.tokens) + "/月" : trunc(resolvedField(x.p, "quota"), 80) || "未公开", status: x.p === main.p ? model.reference ? "当前参考" : "当前推荐" : price > cap + BUDGET_EPS ? "超出预算" : state.region !== "all" && x.p.region !== state.region ? "地区外参考" : "预算内" };
  });
}

function routeToCard(route: RouteCardData, protocolName: string): PickerCardModel {
  const p = route.plan;
  const prof = route.profile as PickerProfile;
  const role = prof.headline || prof.loose[0] || undefined;
  const bench = route.benchmarkHit
    ? `${publicModelDisplayName(route.benchmarkHit.row.model)} · #${route.benchmarkHit.row.rank}/${route.benchmarkHit.protocol.total} (${publicScoreText(route.benchmarkHit.row.score, route.benchmarkHit.protocol.unit)})`
    : "";
  const estimate = route.quotaEvidence && route.kind !== "quota" && route.kind !== "fit"
    ? `${displayModelName(route.quotaEvidence.model)} · 约 ${fmtTok(route.quotaEvidence.tokens)} tokens/月（置信${route.quotaEvidence.conf}）`
    : "";

  const lines: PickerLine[] = [];
  const relationship = pickerToolRelationship(p);
  if (relationship) lines.push(line("工具与模型", relationship));
  lines.push(line(quotaLabel(p), windowSentence(p, role)));
  const meter = meteredText(prof);
  if (meter) lines.push(line("按量池", meter));

  const notices: PickerNotice[] = [];
  const q = pickerPaymentQuote(p);
  if (route.reference) {
    if (!q.available) {
      notices.push({ kind: "miss", text: `所选付款方式（${q.label}）未列公开价格，仅供对照。`, action: { key: "billing", value: "M", text: "改看月付" } });
    } else if (state.budget !== "any" && (q.monthlyCNY ?? 0) > (state.budget === "0" ? 0 : Number(state.budget) + BUDGET_EPS)) {
      notices.push({ kind: "miss", text: `高于当前预算 ${state.budget === "0" ? "（免费）" : fmtCNY(Number(state.budget))}。`, action: { key: "budget", value: "any", text: "放开预算" } });
    }
    if (route.ignoreRegion) {
      notices.push({ kind: "avoid", text: "该原生订阅不在当前地区筛选内，仅供对照。", action: { key: "region", value: "all", text: "查看全球" } });
    }
  }

  return {
    accent: route.accent,
    title: route.badge,
    extraBadges: route.extraBadges,
    plan: p,
    reasons: route.points,
    lines,
    kpis: {
      quota: trunc(resolvedField(p, "quota"), 86) || "未公布",
      tools: relationship || trunc(resolvedField(p, "tools"), 72) || "未核实",
      bench: route.kind !== "benchmark" && bench ? `${protocolName} · ${bench}` : "",
      estimate,
    },
    role,
    tiers: prof,
    reference: route.reference,
    ignoreRegion: route.ignoreRegion,
    notices,
  };
}

/** 方案 B 多路线推荐视图模型：公开评测领先 / 公开额度最大 / 多模型或原生官方 / 低门槛 + 按量 API 对照。 */
export function pickerRouteView() {
  const result = currentPickerRoutes();
  const cards = result.routes.map((route) => routeToCard(route, result.protocolName));
  const empty = result.poolCount === 0 ? pickerEmptyReason([]) : result.fit && !result.fit.row ? result.fit.reason : "";
  const score = state.priority === "ability" && !result.scoreCount
    ? `${result.protocolName} 暂无匹配成绩`
    : `${result.protocolName} 成绩覆盖 ${result.scoreCount} 档`;
  const fallback = (state.priority === "ability" && !result.scoreCount) || (state.priority === "quota" && !result.quotaCount);
  const note = result.poolCount > 0
    ? `符合条件共 ${result.poolCount} 档，${result.quotaCount} 档可折算额度。`
    : "当前条件下没有匹配的套餐。";
  const coverage = result.poolCount > 0 ? score + (fallback ? `。改看「${cards[0]?.title}」。` : "") : "";
  return {
    cards,
    fit: result.fit,
    apiRef: result.apiRef,
    protocolId: result.protocolId,
    protocolName: result.protocolName,
    poolCount: result.poolCount,
    alternativeProtocol: result.alternativeProtocol,
    empty,
    note,
    coverage,
  };
}
