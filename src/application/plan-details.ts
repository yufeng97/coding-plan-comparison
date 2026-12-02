/* 完整权益窗口由 PlanDetails.vue 实现；挂载时登记打开与关闭入口，供推荐卡、数据表、关注列表与评测套餐链接调用。 */
export const planDetailsView: {
    show?: (id: string, trigger?: HTMLElement | null) => void;
    close?: () => void;
    isOpen?: () => boolean;
} = {};

export function showPlanDetails(id: string, trigger: HTMLElement | null = null) {
    planDetailsView.show?.(String(id), trigger);
}

export function closePlanDetails() {
    planDetailsView.close?.();
}

export function isPlanDetailsOpen() {
    return !!planDetailsView.isOpen?.();
}
