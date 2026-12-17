import { calcUiState, pickerState, serviceUiState } from '../state/app';
import { readPreset, writePreset, clearStoredPreset } from '../browser/presets';
import { appQueryString, syncUrl, currentResultsUrl, pushQueryHistory } from '../browser/url-state';
import { currentPickerRoutes, pickerDefault, pickerPaymentTerms, pickerToolRelationship } from '../state/picker';
import { META, priceCheckOf, resolvedField } from '../generated/catalog';
import { checkIsStale } from '../domain/table-format';
import { mainlandAccessText, planTitle } from '../domain/core';
import { fmtCalcCNY } from '../domain/workload';
import { fmtTok } from '../domain/metrics';
import { PICKER_PRIORITY_LABELS } from '../domain/picker/ability';
import { pickerScopeText } from './picker';
import { calculatorView, workloadComparison } from './calculator';
import { navigateToSection, restoreHistoryState } from './navigation';
import { canNativeShare, copyTextToClipboard } from '../browser/interaction';

/* 「帮我选」下方的操作栏（ServiceActions.vue）：复制方案链接与推荐摘要、在本机保存或恢复常用条件，提示写在 #serviceFeedback。 */

export function serviceFeedback(message: string) {
    serviceUiState.feedback = String(message);
}

export function syncPresetButtons() {
    serviceUiState.presetSaved = !!readPreset();
}

function checked(date?: string | null) {
    return date ? date + (checkIsStale(date) ? "（待复查）" : "") : "未核实";
}

/* 推荐摘要是纯文本，方便贴到聊天或文档；链接带上当前条件并回到「帮我选」。 */
export async function copyPickerSummary() {
    const query = appQueryString();
    const url = currentResultsUrl(query, location.hash === "#match" ? "#match" : "#quick");
    const result = currentPickerRoutes(), primary = pickerDefault.value;
    const lines = [`Coding Plan 比价中心 · 推荐摘要（数据版本 ${META.updated}）`, `条件：${pickerScopeText()} · ${result.protocolName} · ${PICKER_PRIORITY_LABELS[pickerState.priority]}`];
    if (result.fit && pickerState.routine) {
        const { routineNotes } = await import("../domain/picker/routine-questions");
        const notes = routineNotes(pickerState.routine, calcUiState.usage !== "example", result.fit);
        lines.push(notes.profile, notes.basis);
        if (notes.tip) lines.push(notes.tip);
    }
    if (result.fit) {
        if (pickerState.task === "hard") lines.push("只看旗舰型号");
        if (result.fit.alternative) lines.push(result.fit.alternative);
        if (result.fit.tradeoff) lines.push(result.fit.tradeoff);
        if (result.fit.free) lines.push("可以先试免费档：" + planTitle(result.fit.free) + " · " + (resolvedField(result.fit.free, "quota") || "额度未公布"));
        if (!primary) lines.push(result.fit.reason);
    } else if (!primary) lines.push("当前条件没有匹配的套餐。");
    for (const route of result.routes) {
        const p = route.plan;
        if (p.id === primary?.plan.id)
            lines.push(`${result.fit?.count === 0 ? "用量待确认" : "主计划"}：${planTitle(p)} · ${primary.modelLabel} · ${primary.terms}`);
        else
            lines.push(`${route.reference ? "仅供参考" : "候选"}：${planTitle(p)} · ${pickerPaymentTerms(p)}`);
        lines.push(route.badge + " · 套餐核价 " + checked(priceCheckOf(p)?.checkedAt), ...route.points, resolvedField(p, "quota") || "额度未公布");
        const tool = pickerToolRelationship(p);
        if (tool) lines.push(tool);
        if (p.region === "intl") lines.push(mainlandAccessText(p));
        if (p.id === primary?.plan.id) {
            lines.push("工具接入：" + (resolvedField(p, "tools") || "未核实"));
            const bill = workloadComparison();
            if (bill && "api" in bill) lines.push(
                `${bill.usage} ${fmtTok(bill.monthlyM)} tokens/月 · ${bill.basis} · API 约 ${fmtCalcCNY(bill.api)}/月，${bill.title}。`,
                `${bill.noCache}${bill.crossover}${bill.limit}未计工具和附加费。`,
                `${bill.source.vendor} API 核价 ${checked(priceCheckOf(bill.source, "api")?.checkedAt)}`,
            );
            else if (bill) lines.push(bill.unavailable);
        }
    }
    const advice = calculatorView.advice?.();
    if (advice) lines.push(`${calcUiState.usage === "example" ? "示例用量" : "用量核对"}：${advice}`);
    lines.push("价格、额度与购买资格以官网为准。", url);
    const ok = await copyTextToClipboard(lines.join("\n"));
    serviceFeedback(ok ? "已复制推荐摘要，可直接粘贴到聊天或文档；价格以官网为准。" : "复制失败，请改用「复制当前方案链接」。");
}

/* 分享当前方案：触屏设备调起系统分享面板（text 为选购条件说明），取消时不再复制，其他失败退回复制链接；桌面直接复制。 */
export async function shareCurrentResults(text = "") {
    const query = appQueryString();
    const url = currentResultsUrl(query);
    if (canNativeShare()) {
        try {
            await navigator.share({ title: document.title, text, url });
            serviceFeedback("已打开系统分享；链接包含筛选、对比与费用计算条件。");
            return;
        }
        catch (err) {
            if ((err as { name?: unknown } | null)?.name === "AbortError") {
                serviceFeedback("已取消分享。");
                return;
            }
            /* 其他失败（如权限受限）退回复制链接。 */
        }
    }
    const ok = await copyTextToClipboard(url);
    serviceFeedback(ok ? "已复制当前方案链接，包含筛选、对比与费用计算条件。" : "复制失败，请从地址栏复制当前链接。");
}

export function savePreset() {
    const query = appQueryString();
    if (query.length > 16000) {
        serviceFeedback("筛选条件过长，请缩短搜索词后再保存。");
        return;
    }
    try {
        writePreset(query);
        syncPresetButtons();
        serviceFeedback("已在本机保存当前筛选、对比和计算条件。");
    }
    catch (err) {
        serviceFeedback("浏览器无法保存本地条件，仍可复制方案链接。");
    }
}

export function restorePreset(fromHome = false) {
    const preset = readPreset();
    if (!preset) {
        syncPresetButtons();
        serviceFeedback("没有可恢复的条件，请先保存。");
        return;
    }
    const query = preset.query ? "?" + preset.query : "";
    // 从首页恢复时，由进入结果页的导航写入唯一一条历史记录。
    if (!fromHome) {
        try {
            pushQueryHistory(query);
        }
        catch (err) { /* 地址栏不可写时仍在本页恢复条件。 */ }
    }
    restoreHistoryState(query, false);
    if (fromHome) navigateToSection("#quick");
    syncUrl();
    serviceFeedback("已恢复常用条件。");
}

export function clearPreset() {
    try {
        /* 空值与删除等效，兼容受限存储和页面测试替身。 */
        clearStoredPreset();
        syncPresetButtons();
        serviceFeedback("已删除本机保存的条件。");
    }
    catch (err) {
        serviceFeedback("浏览器不允许修改本地保存的条件。");
    }
}
