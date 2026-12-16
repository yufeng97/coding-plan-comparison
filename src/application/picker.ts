import { personalState, tableState, metricsState, rankState, pickerState } from '../state/app';
import { chartCache, queuedChartRenders } from '../browser/charts/host';
import { renderPersonalChart } from '../browser/charts/personal';
import { renderRankChart } from '../browser/charts/rank';
import { renderTable, renderMetricsTable } from './tables';
import type { PickerState } from '../state/app';
import { updateAppState } from '../browser/url-state';

import { TOOL_NAMES } from '../domain/picker/profile';
import { renderCostCalculator } from './calculator';
import { fmtCNY, REGION_LABEL } from '../domain/core';

/* 选购条件的文字说明：价格图、额度表、数据表与排行应用条件时显示，费用计算器也沿用工具标签。 */
export const PICKER_TOOL_LABELS: Record<string, string> = { any: "不限工具", ...TOOL_NAMES, own: "自家客户端" };

const SCOPE_BILLING_LABELS: Record<string, string> = { M: "月付标价", A: "自动续费", Y: "年付折月" };

export function pickerScopeText() {
    const budget = pickerState.budget === "any" ? "不限预算" : pickerState.budget === "0" ? "免费" : "月均预算 ≤" + fmtCNY(Number(pickerState.budget));
    const billing = SCOPE_BILLING_LABELS[pickerState.billing] || "月付标价";
    const mainland = pickerState.mainland === "usable" && pickerState.region !== "cn" ? " · 排除不支持中国大陆" : "";
    return `${budget} · ${REGION_LABEL[pickerState.region as keyof typeof REGION_LABEL] || "不限地区"}${mainland} · ${PICKER_TOOL_LABELS[pickerState.tool] || "不限工具"} · ${billing}`;
}

/** 在价格图、额度表、数据表与排行上应用或取消「帮我选」的付款与预算条件。 */
export function applyPickerScope(name: string) {
    const scopes: Record<string, { state: { fromPicker: boolean }; render: () => void }> = {
        personal: { state: personalState, render: renderPersonalChart },
        metrics: { state: metricsState, render: renderMetricsTable },
        table: { state: tableState, render: renderTable },
        rank: { state: rankState, render: renderRankChart },
    };
    const scope = scopes[name];
    if (!scope)
        return;
    updateAppState(() => {
        scope.state.fromPicker = !scope.state.fromPicker;
        if (name === "table") {
            tableState.sortKey = tableState.fromPicker ? "selectedMonthly" : "priceM";
            tableState.sortDir = 1;
        }
    }, scope.render);
}

export function refreshPickerScopes() {
    if (personalState.fromPicker && (chartCache.chartPersonal || queuedChartRenders.has("chartPersonal")))
        renderPersonalChart();
    if (tableState.fromPicker)
        renderTable();
    if (metricsState.fromPicker)
        renderMetricsTable();
    if (rankState.fromPicker && (chartCache.chartRank || queuedChartRenders.has("chartRank")))
        renderRankChart();
}

/* 供卡片里的按钮一键放宽筛选（data-set-picker="region=all"） */
export function setPicker(rowKey: keyof PickerState, value: string) {
    updateAppState(() => {
        pickerState[rowKey] = value;
        if (rowKey === "region" && value === "cn")
            pickerState.mainland = "all";
    }, refreshPickerScopes);
}

/** 合并地区与大陆可用性切换，完整保留 region × mainland 五种语义（含旧预设 intl + usable）。 */
export function setPickerAccess(mode: "cn" | "intl-usable" | "usable" | "intl" | "all") {
    updateAppState(() => {
        if (mode === "cn") {
            pickerState.region = "cn";
            pickerState.mainland = "all";
        } else if (mode === "intl-usable") {
            pickerState.region = "intl";
            pickerState.mainland = "usable";
        } else if (mode === "usable") {
            pickerState.region = "all";
            pickerState.mainland = "usable";
        } else if (mode === "intl") {
            pickerState.region = "intl";
            pickerState.mainland = "all";
        } else {
            pickerState.region = "all";
            pickerState.mainland = "all";
        }
    }, refreshPickerScopes);
}

/** 一键应用常见选购场景组合。 */
export function applyPickerPreset(values: Partial<PickerState>) {
    updateAppState(() => { Object.assign(pickerState, values); }, refreshPickerScopes);
}

export function renderPicker() {
    /* Vue derives recommendation cards from shared reactive state. Only notify applied scopes. */
    renderCostCalculator();
    refreshPickerScopes();
}
