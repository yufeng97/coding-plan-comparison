import {
  PLANS, serviceRisk, isDuplicateListing, isRetiredPlan, isRenewalOnly, isFourWeekPlan, isOneTimePlan,
  isRelay, isPriceConfirmed, hasIncludedModelQuota, offerable, priceCheckOf, resolvedField, mainlandAccessOf,
} from "../../generated/catalog";
import { cnyOf, planPriceLabel, priceText, priceUnit, REGION_LABEL } from "../core";
import { additionalFeeNotes, annualPaymentText, BUDGET_EPS, pickerMoney, type PaymentQuote } from "./payment";
import { matchesTool } from "./tools";
import type { PickerCriteria } from "./rules";

// Cursor 的个人订阅已并入 xAI，保留原套餐 ID。更新目录时不需要再登记一份厂商名单。
export const guideVendor = (plan: Plan) => plan.vendor === "Cursor" ? "xAI" : plan.vendor;
export const guideEntries = PLANS.filter(p => !isRetiredPlan(p) && !isDuplicateListing(p) && !serviceRisk(p));
export const guideVendors = [...new Set(guideEntries.map(guideVendor))].sort((a, b) => a.localeCompare(b, "zh-CN"));
export const vendorGroups = (["cn", "intl"] as const).map(region => ({
  label: REGION_LABEL[region] + "服务",
  names: guideVendors.filter(name => guideEntries.find(p => guideVendor(p) === name)?.region === region),
}));
export const guideSections = ["个人套餐", "组织席位", "按量与预付", "存量套餐", "暂不可购", "价格待核实"] as const;
export function guideSection(p: Plan): typeof guideSections[number] {
  if (isRenewalOnly(p) || p.id === "plan-0024" || p.id === "plan-0027") return "存量套餐";
  if (priceCheckOf(p)?.status === "unverified") return "价格待核实";
  if (!offerable(p)) return "暂不可购";
  if (p.seat || p.cat === "team") return "组织席位";
  if (isOneTimePlan(p) || (p.priceM == null && p.priceY == null && priceCheckOf(p)?.status !== "custom")) return "按量与预付";
  return "个人套餐";
}

export function groupsForVendor(vendor: string) {
  const entries = guideEntries.filter(plan => guideVendor(plan) === vendor);
  return guideSections.map(name => {
    const plans = entries.filter(plan => guideSection(plan) === name);
    if (name === "个人套餐") plans.sort((a, b) => (cnyOf(a, "M") ?? Infinity) - (cnyOf(b, "M") ?? Infinity));
    return { name, plans };
  }).filter(group => group.plans.length);
}

export function guideOffer(p: Plan, criteria: PickerCriteria, quote: PaymentQuote) {
  const notes: string[] = [];
  const annual = (p.priceY ?? 0) > 0 && (p.priceM == null || quote.mode === "Y");
  const historical = priceCheckOf(p)?.status === "unverified";
  let price = planPriceLabel(p);
  if (historical) notes.push("历史价，须核对原账单");
  if (isRenewalOnly(p)) notes.push("仅限原订阅者续用");
  if (!offerable(p)) notes.push(p.availability === "limited" ? "限量供应" : "暂不可购");
  if (isRelay(p)) notes.push("第三方转售，不参与推荐");
  if (!hasIncludedModelQuota(p)) {
    if (p.priceM === 0) price = "工具免费";
    notes.push("模型推理另计");
  }
  if (p.purchaseCountries?.length) notes.push("限购地区 " + p.purchaseCountries.join("、"));
  if (criteria.region !== "all" && p.region !== criteria.region) notes.push(REGION_LABEL[p.region] + "套餐，超出当前地区筛选");
  if (mainlandAccessOf(p)?.status === "unsupported") notes.push("不支持中国大陆");
  if (!matchesTool(p, criteria.tool)) notes.push("未确认支持当前所选工具");
  if (annual) {
    price = priceText(p, "priceY") + "/" + priceUnit(p);
    notes.push((quote.periodMonths === 1 && quote.mode === "Y" ? "" : "年付折月，") + annualPaymentText(p));
  } else if (quote.available && quote.monthlyNative > 0 && quote.mode !== "Y") {
    price = pickerMoney(quote.monthlyNative, p.cur) + "/" + priceUnit(p);
    if (quote.mode === "A") notes.push(quote.inferred ? "续费按标价估算" : "连续包月价");
  } else if (!quote.available && (p.priceM ?? 0) > 0 && !isFourWeekPlan(p) && !isOneTimePlan(p)) {
    notes.push(quote.label + "价须向官网确认");
  }
  if (p.priceM == null && p.priceY == null && (p.seat || priceCheckOf(p)?.status === "custom")) price = p.seat ? "席位价须询价" : "须询价";
  notes.push(...additionalFeeNotes(p));
  if (!historical && quote.available && criteria.budget !== "any" && quote.monthlyCNY > Number(criteria.budget) + BUDGET_EPS) notes.push("高于当前月预算");
  return { price, notes };
}

// 只写影响选择的差异。价格、周期和额度仍由对应的目录行提供。
const choices: Partial<Record<string, [string, string]>> = {
  "plan-0073": ["需要在其他客户端使用兼容 API，愿意单独支付用量费。", "先核实账单能抵扣多少用量，再加上手续费和超出部分。不要把已抵扣的用量算两次。"],
  "plan-0210": ["主要使用方舟 Coding Plan 支持的文本模型，先试用较低月费的 Lite。", "去开通管理页核对短时、周和月上限。需要 M4 时，另看 Agent Plan。"],
  "plan-0211": ["已在使用 Coding Plan，Lite 的用量窗口经常不够。", "先对比管理页的实际限额。Agent Plan 使用另一套模型清单和额度单位，不能按月费等额换算。"],
  "plan-0259": ["用 Comate 做日常补全，积分耗尽后能接受切换到 Auto-Free。", "先看免费模式每小时的用量是否够用，再比较增量包和旗舰版。"],
  "plan-0260": ["专业版频繁用尽积分，切到 Auto-Free 影响持续开发。", "如果用量只在项目交付前集中，先算专业版加增量包的总价。"],
  "plan-0008": ["偶尔在桌面端让 Codex 处理小改动，先试用免费额度。", "需要在终端或 IDE 里持续开发时，先确认目标入口和模型，再比较 Plus。"],
  "plan-0009": ["只做零散的轻量编码任务，可以先体验 Luna。", "若需要更强的推理模型或更广的开发入口，先比较 Plus 的模型清单。"],
  "plan-0040": ["想用 OpenCode 在多款模型间切换，先从 Go 观察用量。", "经常在 5 小时或一周内用尽额度时，对照 Go Plus 中常用模型的上限。"],
  "plan-0089": ["长时间用 OpenCode 编程，Go 的短窗口经常打断任务。", "按常用模型复查最忙一周。Go 能覆盖就降档，需要多人管理再看 Teams。"],
  "plan-0112": ["已有模型 Key 或已订阅其他 Agent，主要用 Zed 写代码。", "若需要 Zed 托管的模型或更频繁的编辑预测，再看 Pro。外部 Agent 的账单单独计算。"],
  "plan-0113": ["日常在 Zed 内使用托管模型，还需要不限次数的编辑预测。", "主要调用外部 Agent 时先比较免费版。托管模型超额费用另算。"],
  "plan-0161": ["用 Kimi Code 改代码、跑测试，标准速度的 K3.1 Pro 已够用。", "需要 1M 上下文或高速版再选 Pro。普通任务先看滚动窗口和整月用量。"],
  "plan-0162": ["经常读大仓库或需要 K3.1 Pro 高速版，希望减少等待。", "只用标准版可比较 Plus。连续多周在 Pro 也触顶，再核对 Max 的实际可用额度。"],
  "plan-0163": ["在 Pro 上高频开发，已经多次被滚动窗口或月总量打断。", "先区分高速模式消耗和任务量增长。只有经常碰到 Max 上限才值得比较 Ultra。"],
  "plan-0254": ["需要密集使用 Kimi Code，且 Max 仍反复中断工作。", "先按月验证能否减少等待。若主要为了高速版或长上下文，Pro 已支持这两项。"],
  "plan-0250": ["主要用 MiniMax Code 或第三方工具调用 M4，先试 Go 的周额度。", "只用 M4 时先看一周消耗。需要视频生成或多次提前耗尽周额度，再比较 Explore。"],
  "plan-0251": ["需要视频生成，或 Go 的周额度经常撑不到重置。", "连续几周核对 M4 用量，再决定是否升到 Build。很少触顶且不用视频可选 Go。"],
  "plan-0252": ["多轮开发或批量生成时，Explore 的额度经常不够。", "先看耗尽的是周额度还是其他模型的短窗口。M4 在所有档位都只受周额度限制。"],
  "plan-0253": ["除 M4 外还重度使用其他模型，短窗口经常打断连续任务。", "主要用 M4 时对照 Build 的周额度，低一档能覆盖就无需为其他模型的窗口付费。"],
  "plan-0085": ["偶尔用 Step 编程，愿意把批量任务安排在低谷时段。", "先比较高峰和低谷的实际扣减，按月仍不够再看 Pro。"],
  "plan-0086": ["持续用 Step 做开发，Plus 月池经常提前耗尽。", "Step 5 和 Preview 高峰消耗翻倍。能错峰先错峰，仍然不够再看新 Max。"],
  "plan-0258": ["密集调试或并行开发，Pro 月池仍无法覆盖一个月。", "对照 Pro 复查高峰用量和月末结余。旧版 Flash Max 仅供原订阅者续用。"],
  "plan-0204": ["用 Qwen Code 做日常小改动，先观察单个项目的积分消耗。", "多任务同时运行经常排队时，先对照 Essential 的并发上限。"],
  "plan-0205": ["在几个项目间切换，Lite 的并发或积分已成限制。", "分别记录同时运行的 Agent 数和月积分。只有持续超出才比较 Standard。"],
  "plan-0206": ["日常并行开发，Essential 的月积分经常提前用完。", "偶尔用量上升先比较加油包，持续高并发再看 Pro。"],
  "plan-0207": ["经常让多个 Agent 同时工作，Standard 限制了并发。", "需要团队模型或分席管理时查看团队版。个人版加档不能解锁团队独有的模型。"],
  "plan-0208": ["团队希望按成员分配席位，或需要团队版提供的 Kimi K3.1 Pro。", "按每个成员的实际消耗分配席位，先给持续超额的成员换档。"],
  "plan-0212": ["需要在方舟切换 M4 与 Kimi K3.1 Pro，暂时不用视频生成。", "Small 不含 Kimi K3。需要该版本或更高的短时上限，先核对 Medium。"],
  "plan-0255": ["需要比 Small 更多的 AFP，或需要使用 Kimi K3。", "分别比较 5 小时、周和月用量。短时峰值也经常超限，再看 Large。"],
  "plan-0256": ["在多个工具里并行开发，Medium 的可用 AFP 经常提前耗尽。", "先排查单模型或工具的日限额，再决定是否升到 Max。"],
  "plan-0150": ["先试华为云码道的编辑与云端任务。", "每月基础积分为零。若不想依赖限时签到，轻享版提供固定积分。"],
  "plan-0179": ["每月 11,500 积分足够，平时只在一个项目上写代码。", "跟踪一整个计费月。频繁补充积分时再对照 Standard，首购折扣不计入长期预算。"],
  "plan-0197": ["需要手动选模型，或免费档的一次性用量已用完。", "月用量经常超过 20 美元再比较 Pro+。年付前核对结账总额。"],
  "plan-0267": ["Pro 经常提前耗尽，或需要同时跑 11 到 15 个云端任务。", "每月实际用量低于 20 美元时先看 Pro。Ultra 的并发上限是 20 个。"],
  "plan-0268": ["需要抢先试用新模型，或要同时跑 16 到 20 个任务。", "主要用量在每月 60 美元内且并发不超过 15 个时，先看 Pro+。"],
  "plan-0272": ["Lite 的积分不够，希望把月预算控制在 100 元。", "该档只支持积分制。先核对常用模型的消耗倍率，再按整月需求比较 Pro。"],
  "plan-0273": ["多人共用一个按量余额，需要管理员限制个人支出。", "每月 80 美元按团队预付，另算追加额度。不要再乘成员人数。"],
  "plan-0276": ["最多 200 人，需要在 Antigravity 集中管理个人限额。", "先核对实际开放情况和每人额度。合作模型需另付费，试用期不能用。"],
  "plan-0277": ["Standard 的个人用量已成为瓶颈，需要更高上限。", "若瓶颈是第三方模型费用，先核对额外预付预算。"],
  "plan-0278": ["轻量编码，每月不超过 800 积分，最多两个云端任务并行。", "经常需要第 3 个并发任务时再看畅享版。"],
  "plan-0279": ["有多个并行任务，或每月需要 800 到 2,000 积分。", "超过 5 个云端并发任务再看优享版。"],
  "plan-0280": ["需要 6 到 25 个并发任务，4,000 积分可覆盖日常工作。", "尊享版增加月积分，并发上限仍是 25 个。"],
  "plan-0281": ["每月经常超过 4,000 积分，需要大额固定用量。", "先比较优享版加积分包的总价，再决定是否升级。"],
  "plan-0282": ["按组织给成员分配企业席位，需要共享知识空间。", "按 1 至 1,000 个席位计算，积分和并发限制按席位核对。"],
  "plan-0257": ["长时间并发执行任务，需要方舟个人版更高的共享额度。", "比较 Large 加实际超额账单与本档费用。未计划承担额外账单时关闭超额后付费。"],
};

function choice(p: Plan): [string, string] {
  if (!isPriceConfirmed(p)) return ["只适合核对历史记录，当前报价尚未核实。", "确认当前官网能购买、原币金额和续费条件后，再与在售档比较。"];
  if (isRenewalOnly(p)) return ["适合已有这档订阅、仍保留续费资格的用户。", "换档前先确认原权益能否恢复，再比较新套餐的模型和额度。"];
  if (!offerable(p)) return ["仅供了解历史或限量供应条件。", "先确认是否开放购买，再核对当期价格和权益。"];
  const specific = choices[p.id];
  if (specific) return specific;
  if (isOneTimePlan(p)) return ["只需短期使用，希望按次购买预付额度。", "先估算有效期内能消耗的额度，余量无法用完时优先选更小的包。"];
  if (isFourWeekPlan(p)) return ["能按四周周期管理预算，且已核对服务接入方式。", "按 52 周计算一年需付 13 期。先比较全年支出和用量，再决定是否续订。"];
  if (p.priceM == null && p.priceY == null) {
    if (priceCheckOf(p)?.status === "custom" || p.seat) return ["需要单独协商合同、权限或团队规模的组织。", "先索取包含最低席位、服务期限和超额费的报价，再比较每席实际成本。"];
    return ["调用量不稳定，想按实际用量控制支出。", "先用同一模型的账单估算月开支，再与固定月费和可用额度比较。"];
  }
  if (p.modelAccess === "metered") return ["需要客户端或席位权限，愿意按实际调用量单独付费。", "按团队人数汇总席位费和推理费，再与含模型额度的方案比较。"];
  if (p.seat || p.cat === "team") return ["需要统一管理成员权限和账单的团队。", "按活跃成员和最低购买席位估算总价。高用量集中在少数人时，先核对能否混用不同席位。"];
  if (p.modelAccess === "byok" || !hasIncludedModelQuota(p)) return ["已有自己的模型服务，主要需要客户端或开发环境。", "先把模型服务账单加到工具费用里，再比较带推理额度的套餐。"];
  if (isRelay(p)) return ["已确认第三方转售条款、接入方式和数据处理要求的用户。", "先核对可用模型、倍率和退款条件，再决定是否续订。"];
  if (p.priceM === 0) return ["希望先验证工作流和模型效果，日常只做少量任务。", "试完一次完整任务后，按最先碰到的模型或用量限制筛选付费档。"];

  // 同厂商不同产品线不能相互承诺可升级，只给出可核对的成本与额度差异。
  const peers = guideEntries.filter(q => q.vendor === p.vendor && q.region === p.region && q.cur === p.cur &&
    q.cat === p.cat && q.url === p.url && resolvedField(q, "tools") === resolvedField(p, "tools") &&
    guideSection(q) === "个人套餐" && !isFourWeekPlan(q) && isPriceConfirmed(q) &&
    hasIncludedModelQuota(q) && !q.purchaseCountries?.length && (q.priceM ?? 0) > 0);
  const below = peers.filter(q => q.priceM! < p.priceM!).sort((a, b) => b.priceM! - a.priceM!)[0];
  const above = peers.filter(q => q.priceM! > p.priceM!).sort((a, b) => a.priceM! - b.priceM!)[0];
  const reason = p.vendor === "小米 MiMo" ? "按常用模型的积分消耗和缓存命中率估算整月需求。"
    : p.vendor === "腾讯云 CodeBuddy" ? "合并查看 IDE、CLI 和 WorkBuddy 的积分消耗，单独核对加赠期限。"
    : p.vendor === "百度千帆" ? "单独核对限时优惠与有效期，按常规积分估算续订需求。"
    : p.vendor === "GitHub Copilot" ? "区分基础和弹性积分，先按常用模型核算实际扣减。"
    : p.vendor === "腾讯云 TokenHub" ? "按常用模型把输入、缓存和输出分别换算成积分。"
    : p.vendor === "Meta" ? "先核对是否接受数据贡献设置，再比较可用额度。"
    : "先确认常用模型和工具在目标档仍可用。";
  const fit = below ? "常用任务已超出「" + below.plan + "」的可用范围，需要比较更多权益。" :
    above ? "准备开始用 " + p.vendor + " 的付费服务，先用这一档观察一个账期。" : "需要在 " + p.vendor + " 持续处理开发任务，希望按月控制支出。";
  const next = above ? "经常触顶时对照「" + above.plan + "」（标价 " + planPriceLabel(above) + "）的额度和限制。"
    : below ? "若「" + below.plan + "」（标价 " + planPriceLabel(below) + "）能覆盖高峰用量，可考虑降低月费。"
    : "根据一个账期的实际用量和额外费用，再决定是否长期订阅。";
  return [fit, reason + next];
}

export function catalogGuideReasons(plan: Plan) {
  const [fit, change] = choice(plan);
  const quota = resolvedField(plan, "quota").trim() || "当前额度未公布";
  return [fit, quota, change];
}
