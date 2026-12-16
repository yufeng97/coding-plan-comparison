import { PLANS } from '../generated/catalog';
import { pickerState } from '../state/app';
import { planProfile } from '../domain/picker/profile';
import { cheaperTiers } from '../state/picker';

export function auditProfiles() {
    /* 断言隐含「国内 + 不限预算 + 不限工具」的筛选前提（如智谱省钱档），先锁定状态，
       结束后还原，避免 ?debug=1 时污染页面正在展示的推荐。 */
    const saved = { ...pickerState };
    Object.assign(pickerState, { budget: "any", region: "cn", tool: "any", task: "both", billing: "M", priority: "quota" });
    try {
        /* 按永久 ID 查找：档位改名（如加注「老用户续费」）不影响断言。 */
        const by = (id: string) => PLANS.find((p) => p.id === id);
        const idOf = (p: Plan | undefined) => { const h = p ? planProfile(p).headline : null; return h ? h.id : ""; };
        const expect = (planId: string, id: string) => {
            const plan = by(planId);
            const got = idOf(plan);
            if (got !== id)
                console.error("[picker]", plan ? plan.vendor + " " + plan.plan : planId, "headline", got || "(none)", "expected", id || "(none)");
        };
        expect("plan-0002", "claude-opus"); // Claude Pro
        expect("plan-0001", ""); // Claude Free
        expect("plan-0003", "claude-opus"); // Claude Max 5x
        expect("plan-0098", ""); // Cursor Pro（老用户续费）
        expect("plan-0215", ""); // X Subscription Premium：附赠 Grok / Composer，第三方旗舰按量
        expect("plan-0010", "gpt-sol"); // ChatGPT Plus
        expect("plan-0157", "glm-5"); // GLM Coding V3 Lite
        expect("plan-0158", "glm-5"); // GLM Coding V3 Pro
        expect("plan-0159", "glm-5"); // GLM Coding V3 Max
        /* 不限预算时主计划会跳过中档，「省钱档」行必须能把 GLM V3 Pro 补回来 */
        const max = by("plan-0159");
        if (!max || !cheaperTiers(planProfile(max)).some((x) => x.p.id === "plan-0158")) {
            console.error("[picker] GLM V3 Max 的省钱档应列出 GLM Coding V3 Pro");
        }
        const cursorPlan = by("plan-0098");
        const cursor = cursorPlan ? planProfile(cursorPlan) : null;
        if (!cursor || !cursor.internalDaily.some((r) => r.id === "grok"))
            console.error("[picker] Cursor Pro 应把 Grok 当成分开的日常额度");
        if (!cursor || cursor.metered.every((r) => r.id !== "claude-opus"))
            console.error("[picker] Cursor Pro 的 Opus 应在按量池");
        const xPremium = by("plan-0215");
        if (!xPremium || planProfile(xPremium).metered.every((r) => r.id !== "claude-opus"))
            console.error("[picker] X Subscription Premium 的 Claude Opus 应在按量部分");
    }
    finally {
        Object.assign(pickerState, saved);
    }
}
