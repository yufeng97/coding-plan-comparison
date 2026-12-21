import { shallowRef } from 'vue';
import { PLANS, findPlanReference } from '../generated/catalog';
import { maintenanceData, benchmarkData, readFollowImport, readStoredFollowState, writeStoredFollowState } from '../browser/maintenance-data';
import { followState, followView, benchmarkFilter, dataRevision, optionalViewState, type FollowState } from '../state/maintenance';
import { planTitle, type OptionalDataKind } from '../domain/core';
import { optionalDataLoaded, ensureOptionalData } from '../browser/optional-data';

/* 首屏与轻交互共用的按需视图/关注核心：避免主入口静态拉入完整维护、评测与投稿模块。 */

/** 公开评测组件挂载后登记图表重绘，供懒加载、主题与尺寸变化时调用。 */
export const publicBenchmarkHooks: { renderChart: (() => void) | null } = { renderChart: null };

export function renderPublicBenchmarkChart() {
    if (publicBenchmarkHooks.renderChart)
        publicBenchmarkHooks.renderChart();
}

/** 本机存储里读到的关注记录可能来自旧版本或被改坏：只保留已知套餐与变更 ID。 */
export function cleanFollowState(value: unknown): FollowState {
    const planIds = new Set(PLANS.map((p) => p.id));
    /* 未下载历史时保留已读ID，避免首屏把上次访问的标记清空。 */
    const changeIds = optionalDataLoaded("maintenance") ? new Set(maintenanceData().changes.map((c) => c.changeId)) : null;
    const clean = (values: unknown, allowed: Set<string> | null, max: number) => Array.isArray(values)
        ? [...new Set(values.filter((v): v is string => typeof v === "string" && (allowed ? allowed.has(v) : /^change-[\w-]{1,100}$/.test(v))))].slice(0, max) : [];
    const stored = value && typeof value === "object" ? value as { planIds?: unknown; readChangeIds?: unknown } : null;
    return { version: 1, planIds: clean(stored && stored.planIds, planIds, 500), readChangeIds: clean(stored && stored.readChangeIds, changeIds, 10000) };
}

export function isPlanFollowed(id: string) { return followState.planIds.includes(id); }

export function followedChanges() {
    const followed = new Set(followState.planIds);
    return maintenanceData().changes.filter((c) => followed.has(c.id));
}

export function unreadFollowedChanges() {
    const read = new Set(followState.readChangeIds);
    return followedChanges().filter((c) => !read.has(c.changeId));
}

/* 关注摘要无需完整历史。启动时仅有关注记录的设备下载，首次关注时也补载。 */
const followSummary = shallowRef<MaintenanceSummary>();
let followSummaryLoad: Promise<void> | undefined;

function loadFollowSummary(): Promise<void> {
    if (!followState.planIds.length || optionalDataLoaded("maintenance") || followSummary.value)
        return Promise.resolve();
    if (followSummaryLoad)
        return followSummaryLoad;
    followSummaryLoad = import("../generated/follow-summary").then(({ MAINTENANCE_SUMMARY }) => {
        followSummary.value = MAINTENANCE_SUMMARY;
    }, () => {
        // 摘要下载失败时沿用完整维护数据加载器与重试状态，避免阻断站点启动。
        void loadViewData("maintenance");
    }).finally(() => { followSummaryLoad = undefined; });
    return followSummaryLoad;
}

/* 已有关注的摘要与完整关注页使用同一批永久变更 ID。 */
export function followUnreadCount() {
    if (optionalDataLoaded("maintenance"))
        return unreadFollowedChanges().length;
    const followed = new Set(followState.planIds);
    if (!followed.size)
        return 0;
    const read = new Set(followState.readChangeIds);
    const summary = followSummary.value;
    const changes = summary?.schemaVersion === 1 ? summary.changes : [];
    return changes.filter((c) => followed.has(c.id) && !read.has(c.changeId)).length;
}

export function followFeedback(text: string) {
    followView.feedback = text + (followView.storageMessage ? " " + followView.storageMessage : "");
}

export function loadFollowState() {
    followView.importIds = readFollowImport();
    try { Object.assign(followState, cleanFollowState(readStoredFollowState())); }
    catch (error) { followView.storageMessage = error instanceof Error ? error.message : String(error); }
    return loadFollowSummary();
}

export function persistFollowState() {
    try { writeStoredFollowState(followState); followView.storageMessage = ''; }
    catch (error) { followView.storageMessage = error instanceof Error ? error.message : String(error); }
    void loadFollowSummary();
}

export function toggleFollowPlan(id: string) {
    const p = findPlanReference(id);
    if (!p)
        return false;
    const on = isPlanFollowed(id);
    followState.planIds = on ? followState.planIds.filter((v) => v !== id) : [...followState.planIds, id];
    persistFollowState();
    followFeedback(`${on ? "已取消关注" : "已关注"} ${planTitle(p)}。关注与已读记录仅保存在本机，不上传，也不包含在分享链接中。`);
    return true;
}

/** 只保留 https 证据链接。 */
export function maintenanceSourceUrls(urls: readonly unknown[] | null | undefined): string[] {
    return (urls || []).flatMap((url) => typeof url === "string" && /^https:\/\//i.test(url.trim()) ? [url.trim()] : []);
}

export function changeKindLabel(kind: string) { return kind === "plan" ? "套餐" : kind === "api" ? "API" : "按量参考"; }

export function planChanges(id: string) { return maintenanceData().changes.filter((c) => c.id === id); }

export const PLAN_HISTORY_EMPTY = "尚未收录本档的已确认变更；当前值与核查日期见完整权益。首次收录是基线，不代表曾经涨价或降价。";

export function planHistorySummary(id: string) {
    return optionalDataLoaded("maintenance") ? `已确认价格与权益历史（${planChanges(id).length} 条）` : "已确认价格与权益历史";
}

export function benchmarkFilterOptions(key: "taskId" | "tool" | "model") {
    return [...new Set(benchmarkData().runs.map((r) => r[key]).filter((v) => typeof v === "string" && v))].sort();
}

/* 数据更新后，筛选值不在新数据里时回到「全部」。 */
export function normalizeBenchmarkFilter() {
    if (!benchmarkData().tasks.some((t) => t.id === benchmarkFilter.task))
        benchmarkFilter.task = "all";
    for (const key of ["tool", "model"] as const)
        if (!benchmarkFilterOptions(key).includes(benchmarkFilter[key]))
            benchmarkFilter[key] = "all";
}

/* 按需数据到达后清理关注状态、规范筛选，并通知 Vue 组件重新读取。 */
export function refreshOptionalViews(kind: OptionalDataKind) {
    if (kind === "maintenance") {
        Object.assign(followState, cleanFollowState(followState));
        dataRevision.maintenance++;
    }
    else {
        normalizeBenchmarkFilter();
        dataRevision.benchmark++;
    }
}

export function loadViewData(kind: OptionalDataKind) {
    const status = optionalViewState[kind];
    Object.assign(status, { message: optionalDataLoaded(kind) ? "" : "正在加载本标签的数据…", failed: false, loading: !optionalDataLoaded(kind) });
    return ensureOptionalData(kind).then(() => {
        Object.assign(status, { message: "", failed: false, loading: false });
        refreshOptionalViews(kind);
    }, (err: unknown) => {
        Object.assign(status, { message: `${err instanceof Error ? err.message : String(err)}。`, failed: true, loading: false });
    });
}
