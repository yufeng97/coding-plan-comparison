import { resolvedField } from '../../generated/catalog';
import { claudeUsageLimits, codexUsageLimits, codexUltrafastLimits } from './text';
import { googleTierAdvice } from './google-tier-advice';
import { xaiTierAdvice } from './xai-tier-advice';

/* 按需加载的厂商选档建议。 */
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

export function tierAdviceReasons(plan: Plan, context?: string, advice = tierAdvice[plan.id]) {
    if (!advice) return;
    const rawLimit = advice.limits ?? (plan.vendor === "Anthropic" ? claudeUsageLimits(plan)
        : plan.vendor === "OpenAI" ? codexUsageLimits(plan)
        : "额度上限为 " + resolvedField(plan, "quota").replace(/（积分=[^）]*）/, "").replace(" + ", "，"));
    const limits = rawLimit.replace(/。+$/, "") + "。";
    return [context ? `${context}。${advice.fit}` : advice.fit, limits, advice.switchTier];
}
