import { planProtocolScore } from '../benchmarks';
import { DEFAULT_PROTOCOL_ID, type RouteProtocolId } from '../benchmark-protocols';

/* 「模型能力优先」读首屏评测摘要中的单一协议成绩；按套餐与用途缓存。 */

/* 推荐偏好只改变同一候选池里的先后，不改变预算、地区、工具和任务等资格条件。
   额度优先是默认；模型能力只按所选协议的已公布成绩比较，未上榜的排在后面，不跨评测合成分数；
   价格优先先比所选付款方式的月均价。 */
export const PICKER_PRIORITY_LABELS: Record<string, string> = { fit: "按用量选", quota: "额度优先", ability: "模型能力优先", price: "价格优先" };

/* 同一档位在不同协议和用途下可以命中不同成绩。 */
export const pickerAbilityCache = new Map<string, ReturnType<typeof planProtocolScore>>();

export function abilityHit(p: Plan | null | undefined, role: ModelRole | null | undefined, protocol: RouteProtocolId = DEFAULT_PROTOCOL_ID) {
    if (!p || !role)
        return null;
    const key = p.id + "|" + role.id + "|" + protocol;
    if (!pickerAbilityCache.has(key))
        pickerAbilityCache.set(key, planProtocolScore(p, role, protocol));
    return pickerAbilityCache.get(key) ?? null;
}

export function abilityValue(p: Plan, role: ModelRole | null | undefined, protocol: RouteProtocolId = DEFAULT_PROTOCOL_ID) {
    const hit = abilityHit(p, role, protocol);
    return hit ? hit.row.score : -1;
}
