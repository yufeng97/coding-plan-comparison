import { resolvedField } from '../../generated/catalog';
import { publicModelIncluded } from '../benchmarks';
import { splitModelAccess, trunc, escRe } from '../core';
import { fmtTok, type MetricsResult } from '../metrics';
import { provenance } from '../provenance';
import { fmtCpm } from '../table-format';
import { quotaWindowPeriod, tokenEvidence, metricForRole, dailyRoleBit, type PlanProfile } from './profile';
import { googleTierAdvice } from './google-tier-advice';
import { xaiTierAdvice } from './xai-tier-advice';

/* 套餐画像的文字说明：模型用途、额度窗口、token 区间与满额使用成本。 */

export type TokenRangeKey = "fLow" | "fHigh" | "wkLowM" | "wkHighM" | "moLow" | "moHigh";

export const codexUltrafastLimits = "个人订阅只有这档能为 GPT-6 Astra 和 GPT-6.1 Sol 开启 Ultrafast。Astra 生成文本最高可达标准速度的 8 倍。开启后，订阅额度按标准模式的 8 倍消耗，加购 credits 按 6 倍计费。";

/* 同一组建议同时用于推荐卡、厂商查档与复制摘要。 */
export interface TierAdvice { fit: string; limits?: string; switchTier: string; }
const tierAdvice: Partial<Record<string, TierAdvice>> = {
    ...googleTierAdvice,
    ...xaiTierAdvice,
    "plan-0002": {
        fit: "平时用 Claude Code 修 bug、补测试，通常能在限额前收尾，Pro 就够用。",
        switchTier: "偶尔遇到一次限额，可以留在 Pro。若调试反复被 5 小时限额打断，或经常提前用完一周额度，再考虑按月付的 Max（原 Max 5x）。",
    },
    "plan-0003": {
        fit: "如果在 Pro 上经常改到一半就要停下来等额度恢复，Max 适合继续做这类长任务。",
        switchTier: "Pro 能撑过平常的工作周，就留在 Pro。用 Max 仍经常在连续开发时触顶，或提前耗尽周额度，再考虑 Ultra（原 Max 20x）。",
    },
    "plan-0004": {
        fit: "用 Max 做长时间重构时，周额度还有剩余却反复撞上 5 小时限额，或最忙的几周总是提早用完额度，值得考虑 Ultra。",
        switchTier: "遇到中断时可在「设置 → 用量」查看触及哪项限额。如果 Max 足以撑过最忙的一周，连续工作也很少被打断，选 Max 更省。",
    },
    "plan-0010": {
        fit: "每周用 Codex 修几个 bug、补一组测试，通常能做完再收工，Plus 就够用。",
        switchTier: "偶尔遇到大任务，可以等额度恢复或按需加购。若平常连续调试也经常被 5 小时限额打断，先考虑 $100 Pro。",
    },
    "plan-0011": {
        fit: "每天连续用 Codex 改代码、跑测试，Plus 经常在收尾前用完 5 小时额度，$100 Pro 适合这种用法。",
        switchTier: "Plus 偶尔不够用，可以把每月加购费和 $80 升档差价比一比。若在 $100 Pro 上也反复耗尽周额度，再看 $200 Pro。",
    },
    "plan-0012": {
        fit: "用 Codex 做重构或批量审查时，标准或 Fast 模式能跟上节奏，耗时主要在编译、跑测试，或任务可以放到后台，$200 Pro 就够用。",
        switchTier: "若 $100 Pro 的月加购费通常低于 $100 差价，可以留在低档。若每天都得等 Astra 或 Sol 写完才能继续，再比较 $500 Pro 的 Ultrafast。在 $200 档加购 credits 只能补用量。",
    },
    "plan-0013": {
        fit: "如果你每天多轮和 Codex 结对写代码，每次都得等它写完补丁才能审阅、决定下一步，可以考虑 $500 Pro 的 Ultrafast。",
        limits: codexUltrafastLimits,
        switchTier: "与 $200 Pro 每月相差 $300。按一小时工作时间值 $60 算，每月至少省下 5 小时才抵得上差价，加购另算。若主要在等测试或任务能在后台跑，选 $200 即可。",
    },
    "plan-0157": {
        fit: "平时零散改代码、补测试，想先用较低月费试用 GLM，可以从 Lite 开始。",
        switchTier: "如果经常在一次开发中用完 5 小时积分，或一周没结束就用完周积分，再考虑 Pro。",
    },
    "plan-0158": {
        fit: "每天用 GLM 开发，已经多次因为 Lite 额度用完而中断调试，适合选 Pro。",
        switchTier: "两项用量都在 Lite 上限内，选 Lite 更省。如果 Pro 的任一上限也经常用满，再考虑 Max。",
    },
    "plan-0159": {
        fit: "经常连续重构或多轮调试，用 Pro 仍反复要停下来等额度恢复，适合选 Max。",
        switchTier: "看最近的用量记录。如果最忙的 5 小时和最忙的一周都在 Pro 上限内，选 Pro 就能用同样的模型。",
    },
};

/** 推荐首层只展示订阅内用量，另赠的平台 API 额度保留在权益原文中。 */
export function claudeUsageLimits(plan: Plan) {
    return resolvedField(plan, "quota").split("；另含")[0]!;
}

/** Codex 额度上限说明：保留完整额度口径，统一「5 小时」写法，并在备注注明用量共享时附带该句。 */
export function codexUsageLimits(plan: Plan) {
    const quota = resolvedField(plan, "quota").replace(/五小时/g, "5 小时").replace(/。+$/, "");
    const shared = /共享/.test(plan.note) && !/共享|共用/.test(quota)
        ? plan.note.split("；").find((part) => /共享/.test(part))
        : "";
    return shared ? `${quota}；${shared}` : quota;
}

export function tierAdviceReasons(plan: Plan, context?: string, advice = tierAdvice[plan.id]) {
    if (!advice) return;
    const rawLimit = advice.limits ?? (plan.vendor === "Anthropic" ? claudeUsageLimits(plan)
        : plan.vendor === "OpenAI" ? codexUsageLimits(plan)
        : "额度上限为 " + resolvedField(plan, "quota").replace(/（积分=[^）]*）/, "").replace(" + ", "，"));
    const limits = rawLimit.replace(/。+$/, "") + "。";
    return [context ? `${context}。${advice.fit}` : advice.fit, limits, advice.switchTier];
}

export function roleUseText(role: ModelRole | null | undefined) {
    if (!role)
        return "";
    if (role.ceiling)
        return "复杂任务的高强度选项，实际消耗以套餐说明为准";
    return role.task === "hard" ? "适合复杂编码和重构任务" : "适合日常编码和轻量任务";
}

const GPT_VARIANTS: Record<string, string> = { "gpt-sol": "Sol", "luna": "Luna", "gpt-astra": "Astra" };

/* 用途角色按系列匹配；显示版本仍须来自本档权益，不能用角色名称替换旧版模型。 */
export function roleDisplayName(p: Plan, role: ModelRole | null | undefined) {
    if (!role)
        return "";
    const text = splitModelAccess(resolvedField(p, "models")).included;
    if (role.id === "glm-5") {
        const candidates: string[] = [];
        for (const m of text.matchAll(/\bGLM[\s-]*(5(?:\.\d+)?(?:\s*\/\s*5(?:\.\d+)?)*)(?![\d.]|[\w.\s-]*flash)/gi)) {
            for (const ver of m[1]!.split("/")) candidates.push(`GLM-${ver.trim()}`);
        }
        const listed = candidates.filter((name) => publicModelIncluded(p, name));
        return listed.length ? listed.sort((a, b) => Number(b.slice(4)) - Number(a.slice(4)))[0]! : "GLM-5 系列";
    }
    const gptVariant = GPT_VARIANTS[role.id];
    if (gptVariant) {
        const explicit = new RegExp("\\bGPT[\\s-]*(\\d+(?:\\.\\d+)?)[\\s-]+" + gptVariant + "\\b", "gi");
        const versions = [...text.matchAll(explicit)].map((m) => m[1]!);
        /* 现有权益匹配器核对 GPT-6 Sol / Luna / Astra 的共享版本简称（不限厂商）。 */
        versions.push(...[...text.matchAll(/\bGPT[\s-]*(\d+(?:\.\d+)?)[\s-]+(?:Sol|Luna|Astra)\b/gi)].map((m) => m[1]!));
        const groups = [...text.matchAll(/\bGPT[\s-]*(\d+(?:\.\d+)?)\s*全系[（(]([^）)]+)[）)]/gi)];
        for (const group of groups) {
            for (const member of group[2]!.split("/")) {
                const variant = member.trim().match(new RegExp("^(?:(\\d+(?:\\.\\d+)?)\\s+)?" + gptVariant + "$", "i"));
                if (variant)
                    versions.push(variant[1] || group[1]!);
            }
        }
        const included = versions.filter((version) => publicModelIncluded(p, `GPT-${version} ${gptVariant}`));
        if (included.length)
            return `GPT-${included.sort((a, b) => Number(b) - Number(a))[0]} ${gptVariant}`;
        return `GPT ${gptVariant} 系列`;
    }
    return role.name;
}

export function quotaLabel(p: Plan) {
    const period = quotaWindowPeriod(p);
    return period === "5h" ? "5 小时窗口" : period === "week" ? "每周额度" : period === "month" ? "月度额度" : "额度规则";
}

export function tokenEvidenceText(p: Plan, role: ModelRole | null | undefined) {
    const evidence = tokenEvidence(p, role);
    return evidence ? `按${evidence.method}，保守参考下限约 ${fmtTok(evidence.tokens)} tokens/月（统一假设，置信${evidence.conf}）` : "";
}

export function tokSpan(c: MetricsResult, keyLow: TokenRangeKey, keyHigh: TokenRangeKey) {
    const lo = c[keyLow];
    const hi = c[keyHigh];
    const lowText = fmtTok(lo);
    if (lo != null && hi != null && hi > lo * 1.05) {
        const highText = fmtTok(hi);
        if (highText !== lowText)
            return lowText + "–" + highText;
    }
    return lowText;
}

/* 满额成本区间与额度上下界反向对应；固定额度不制造额外不确定性。 */
export function fullUseCostRange(c: Pick<MetricsResult, "priceCNY" | "moLow" | "moHigh">): [number, number] | null {
    const { priceCNY, moLow, moHigh } = c;
    if (!(priceCNY > 0 && moLow != null && moLow > 0 && moHigh != null && moHigh > moLow))
        return null;
    return [priceCNY / moHigh, priceCNY / moLow];
}

export function fullUseCostRangeText(c: Pick<MetricsResult, "priceCNY" | "moLow" | "moHigh">) {
    const range = fullUseCostRange(c);
    /* 与额度表、排行明细同一套小数位（fmtCpm）。 */
    return range ? `参考区间 ${fmtCpm(range[0])}–${fmtCpm(range[1])}/M` : "";
}

export function windowSentence(p: Plan, role: ModelRole | null | undefined) {
    const period = quotaWindowPeriod(p);
    const q = String(resolvedField(p, "quota")).replace(/\s+/g, " ");
    if (p.id === "plan-0004")
        return claudeUsageLimits(p) + "。";
    if (period === "none")
        return `目前没有 5 小时上限；总体用量仍以官方仪表盘为准。原文：${trunc(q, 96)}`;
    if (period === "week")
        return `额度按每周额度池计量，没有 5 小时窗口；具体刷新时间和超额规则请核对官网。原文：${trunc(q, 96)}`;
    if (period === "month")
        return `额度按月计量；具体重置和超额规则请核对官网。原文：${trunc(q, 96)}`;
    if (period === "unknown")
        return `额度重置周期或窗口上限未公开。原文：${trunc(q, 96)}`;
    const met = metricForRole(p, role);
    if (met && met.conf === "高" && met.c.fLow != null) {
        return `5 小时窗口按官方每周额度折算大约 ${tokSpan(met.c, "fLow", "fHigh")} tokens。`;
    }
    if (met && met.conf === "中" && met.c.fLow != null && met.m.wkLowM != null && /系数折算/.test(met.m.note || "")) {
        return `5 小时窗口按官方每周积分与抵扣系数、统一假设折算大约 ${tokSpan(met.c, "fLow", "fHigh")} tokens，置信度中。`;
    }
    const bit = role ? dailyRoleBit(role) : "";
    if (bit && new RegExp(escRe(bit), "i").test(q) && /5\s*小时|\/5h/i.test(q)) {
        return `5 小时窗口按官方原文：${trunc(q, 96)}`;
    }
    if (met && met.conf === "中" && met.c.fLow != null) {
        return `5 小时窗口按${met.m.method || provenance(met.m).text}大约 ${tokSpan(met.c, "fLow", "fHigh")} tokens，置信度中。`;
    }
    if (/5\s*小时|\/5h/i.test(q))
        return `官方没有公布这个模型的 5 小时 token 数。原文：${trunc(q, 80)}`;
    return `官方没有公布 5 小时窗口。额度原文：${trunc(q, 72)}`;
}

export function sameWindowText(profile: PlanProfile) {
    const names = profile.included.filter((r) => r.task === "daily").map((r) => roleDisplayName(profile.p, r));
    if (!profile.headline)
        return "";
    if (!names.length)
        return `${roleDisplayName(profile.p, profile.headline)} 这档没有另外的慢烧模型。`;
    if (profile.shared)
        return `${names.join("、")} 和 ${roleDisplayName(profile.p, profile.headline)} 共用同一个 5 小时窗口。日常使用会消耗这一窗口的额度。`;
    return windowNoteShort(profile);
}

export function meteredText(profile: PlanProfile) {
    if (!profile.metered.some((r) => r.id === "claude-opus"))
        return "";
    return "Claude Opus 在另一池，按百万 tokens 计价，不在这档送的慢烧额度里。";
}

export function windowNoteShort(prof: Pick<PlanProfile, "p" | "windowPeriod" | "sharing" | "shared">) {
    if (prof.p.id === "plan-0004")
        return "日常模型与复杂任务模型共用每周总额度。";
    if (prof.windowPeriod === "none")
        return "目前没有 5 小时上限；总体用量仍需查看官方仪表盘。";
    if (prof.sharing === "separate")
        return "官方说明日常模型与复杂任务模型分池计算额度。";
    if (prof.shared)
        return "日常模型和复杂任务模型共用同一个 5 小时窗口，日常使用会消耗这份额度。";
    if (prof.windowPeriod === "week" && prof.sharing === "shared")
        return "日常模型和复杂任务模型共用每周额度池，没有 5 小时窗口。";
    if (prof.windowPeriod === "month" && prof.sharing === "shared")
        return "日常模型和复杂任务模型共用月度额度池。";
    if (prof.sharing === "shared")
        return "日常模型和复杂任务模型共用同一额度池；重置周期或窗口上限未公开。";
    return "模型之间的额度共享情况未公开，无法确认日常使用是否会挤占复杂任务额度。";
}
