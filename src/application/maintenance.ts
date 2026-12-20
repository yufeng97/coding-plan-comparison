import { META, PLANS, API_PRICES, PAYG_REFERENCES, PRICE_CHECKS, PUBLIC_PROJECT, findPlanReference } from '../generated/catalog';
import { publicBenchmarkData, maintenanceData, benchmarkData, buildFollowSyncUrl } from '../browser/maintenance-data';
import { publicBenchmarkState, publicBenchmarkChartState, followState, followView, maintenanceView, benchmarkFilter } from '../state/maintenance';
import { publicBenchmarkDate, publicModelDisplayName, PUBLIC_CHART_FAMILIES } from '../domain/benchmarks';
import { queryHit, foldSearch, shortVendor } from '../domain/core';
import { PAL } from '../browser/charts/host';
import { csvCell } from '../domain/table-format';
import { optionalDataLoaded, ensureOptionalData } from '../browser/optional-data';
import { copyTextToClipboard, downloadTextFile } from '../browser/interaction';
import {
    publicBenchmarkHooks, renderPublicBenchmarkChart, cleanFollowState, isPlanFollowed,
    followedChanges, unreadFollowedChanges, followUnreadCount, followFeedback, toggleFollowPlan,
    loadFollowState, persistFollowState, maintenanceSourceUrls, changeKindLabel, planChanges,
    PLAN_HISTORY_EMPTY, planHistorySummary, benchmarkFilterOptions, normalizeBenchmarkFilter,
    refreshOptionalViews, loadViewData,
} from './optional-views';

export {
    publicBenchmarkHooks, renderPublicBenchmarkChart, cleanFollowState, isPlanFollowed,
    followedChanges, unreadFollowedChanges, followUnreadCount, followFeedback, toggleFollowPlan,
    loadFollowState, persistFollowState, maintenanceSourceUrls, changeKindLabel, planChanges,
    PLAN_HISTORY_EMPTY, planHistorySummary, benchmarkFilterOptions, normalizeBenchmarkFilter,
    refreshOptionalViews, loadViewData,
};

/* 按需数据未就绪（加载中或下载失败）时只说明待加载，不显示「没有记录」一类结论；进度与重试见标签顶部状态行。 */
export function optionalPendingText(what: string) { return `${what}将在数据加载后显示。`; }

export function selectedPublicBenchmark() {
    const all = publicBenchmarkData().benchmarks;
    const rows = publicBenchmarkState.family ? all.filter((b) => b.family === publicBenchmarkState.family) : all;
    return rows.find((b) => b.id === publicBenchmarkState.id) || defaultPublicBenchmarkForFamily(publicBenchmarkState.family, rows);
}

const PREFERRED_PUBLIC_BENCHMARKS: Record<string, string> = { osworld: "osworld-2-25443e96866dc9ce", hle: "hle-diamond-2026-high-closed-book-multimodal", deepswe: "deepswe-v1-1" };

export function defaultPublicBenchmarkForFamily(family: string, rows: PublicBenchmarkProtocol[]) {
    if (!family || family.toLowerCase() === "cursorbench") {
        const cursor = rows.filter((b) => b.family.toLowerCase() === "cursorbench")
            .sort((a, b) => b.version.localeCompare(a.version, "en", { numeric: true }));
        if (cursor.length) return cursor[0];
    }
    const preferred = PREFERRED_PUBLIC_BENCHMARKS[family.toLowerCase()];
    return rows.find((b) => b.id === preferred) || rows[0] || null;
}

const PUBLIC_BENCHMARK_FAMILY_LABELS: Record<string, string> = { deepswe: "DeepSWE · 编程", cursorbench: "CursorBench · 编程", "swe-bench": "SWE-bench · 编程", arena: "Arena · 网页与智能体", osworld: "OSWorld · GUI 操作", hle: "HLE · 综合学术" };

export function publicBenchmarkFamilyLabel(family: string) {
    return PUBLIC_BENCHMARK_FAMILY_LABELS[family.toLowerCase()] || family;
}

export const PUBLIC_BENCHMARK_FAMILY_ORDER = ["cursorbench", "deepswe", "swe-bench", "arena", "osworld", "hle"];

export function publicBenchmarkFamilies() {
    const orderOf = (family: string) => {
        const index = PUBLIC_BENCHMARK_FAMILY_ORDER.indexOf(family.toLowerCase());
        return index < 0 ? 99 : index;
    };
    return [...new Set(publicBenchmarkData().benchmarks.map((b) => b.family))]
        .sort((a, b) => orderOf(a) - orderOf(b) || a.localeCompare(b));
}

/* 名称与版本相同的协议补上各自不同的配置项（如 a11y、coding action），仍相同时加官方更新日期或序号。 */
export function publicBenchmarkLabels(list: PublicBenchmarkProtocol[]): [PublicBenchmarkProtocol, string][] {
    const base = (b: PublicBenchmarkProtocol) => b.name.toLowerCase().includes(b.version.toLowerCase()) ? b.name : `${b.name} · ${b.version}`;
    const groups = new Map<string, PublicBenchmarkProtocol[]>();
    list.forEach((b) => groups.set(base(b), [...(groups.get(base(b)) || []), b]));
    const labels = new Map<PublicBenchmarkProtocol, string>();
    groups.forEach((group, key) => {
        if (group.length === 1) {
            labels.set(group[0], key);
            return;
        }
        const tokens = group.map((b) => String(b.configuration || "").split(/[；;]/).map((t) => t.trim()).filter(Boolean));
        const common = tokens[0].filter((t) => tokens.every((list) => list.includes(t)));
        const named = group.map((b, i) => {
            const diff = tokens[i].filter((t) => !common.includes(t));
            return diff.length ? `${key} · ${diff.join(" · ")}` : key;
        });
        group.forEach((b, i) => labels.set(b, named.filter((label) => label === named[i]).length > 1
            ? `${named[i]} · 官方更新 ${publicBenchmarkDate(b.sourceUpdatedAt)} · #${i + 1}` : named[i]));
    });
    return list.map((b) => [b, labels.get(b) ?? base(b)]);
}

/** 公开评测成绩加上本协议内的名次（同分同名次）。 */
export type RankedPublicScore = PublicBenchmarkScore & { rank: number };

function publicScoreMatches(row: PublicBenchmarkScore, q: string) {
    return queryHit(foldSearch([row.model, publicModelDisplayName(row.model), row.reasoning, row.agent].filter(Boolean).join(" ")), q);
}

export function matchingPublicProtocols(query: string) {
    if (!query.trim()) return [];
    const data = publicBenchmarkData();
    const ids = new Set<string>();
    const byProtocol = new Map<string, PublicBenchmarkScore[]>();
    for (const row of data.scores) {
        const group = byProtocol.get(row.benchmarkId);
        if (group) group.push(row);
        else byProtocol.set(row.benchmarkId, [row]);
    }
    for (const [id, group] of byProtocol) {
        if (visiblePublicScores(group).some(row => publicScoreMatches(row, query))) ids.add(id);
    }
    return data.benchmarks.filter(board => ids.has(board.id));
}

function visiblePublicScores(group: PublicBenchmarkScore[]) {
    let sorted = group.filter(r => Number.isFinite(r.score)).sort((a, b) => b.score - a.score || a.model.localeCompare(b.model));
    if (publicBenchmarkState.mode !== "all") {
        const seen = new Set<string>();
        sorted = sorted.filter((r) => {
            if (seen.has(r.model))
                return false;
            seen.add(r.model);
            return true;
        });
    }
    return sorted;
}

export function publicBenchmarkRows(): RankedPublicScore[] {
    const benchmark = selectedPublicBenchmark();
    if (!benchmark) return [];
    const sorted = visiblePublicScores(publicBenchmarkData().scores.filter(r => r.benchmarkId === benchmark.id));
    /* 搜索保留协议内名次。 */
    let rank = 0, previousScore: number | null = null;
    const ranked = sorted.map((r, i) => {
        if (previousScore !== r.score)
            rank = i + 1;
        previousScore = r.score;
        return { ...r, rank };
    });
    const q = publicBenchmarkState.search.trim();
    return q ? ranked.filter((r) => publicScoreMatches(r, q)) : ranked;
}

export function publicBenchmarkChartRows() {
    const rows = publicBenchmarkRows();
    const ranked = publicBenchmarkChartState.metric === "cost" ? rows.filter((r) => r.costUSD != null) : rows;
    return publicBenchmarkChartState.limit === "all" ? ranked : ranked.slice(0, Number(publicBenchmarkChartState.limit));
}

export function publicChartColors(): Record<string, string> {
    const style = getComputedStyle(document.documentElement);
    return Object.fromEntries(PUBLIC_CHART_FAMILIES.map((family) => [family.id, style.getPropertyValue("--bench-" + family.id).trim() || PAL.info]));
}

export function publicBenchmarkCsv() {
    const benchmark = selectedPublicBenchmark();
    if (!benchmark)
        return "";
    const columns = ["协议 ID", "评测", "版本", "范围", "协议配置", "展示模式", "名次", "模型", "推理配置", "Agent", "分数", "单位", "官方评测每任务成本 USD", "成本说明", "不确定性", "Tokens", "Steps", "成绩来源", "核查日期", "协议来源", "官方标注日期", "样本量", "样本单位"];
    return [columns.map(csvCell).join(","), ...publicBenchmarkRows().map((r) => [benchmark.id, benchmark.name, benchmark.version, benchmark.scope, benchmark.configuration, publicBenchmarkState.mode === "all" ? "全部已公布配置" : "每模型最佳已公布配置", r.rank, r.model, r.reasoning, r.agent, r.score, benchmark.unit, r.costUSD, r.costNote, r.uncertainty, r.tokens, r.steps, r.sourceUrl, r.checkedAt, benchmark.sourceUrl, benchmark.sourceUpdatedAt, r.sampleCount, r.sampleUnit].map(csvCell).join(","))].join("\r\n");
}

function plansByIds(ids: string[]) {
    return ids.map((id) => findPlanReference(id)).filter((p): p is Plan => p !== null);
}

export function followedPlans() {
    return plansByIds(followState.planIds);
}

export function markFollowedChangesRead() {
    followState.readChangeIds = [...new Set([...followState.readChangeIds, ...followedChanges().map((c) => c.changeId)])];
    persistFollowState();
    followFeedback("已将当前关注套餐的已确认变更标为已读；之后新收录的变更仍会提示。");
}

export async function copyFollowLink() {
    if (!followState.planIds.length)
        return;
    const ok = await copyTextToClipboard(followSyncUrl());
    followFeedback(ok ? "已复制关注同步链接。在另一台设备或浏览器打开后，选择「合并到本机关注」即可；链接只含套餐 ID，不含已读记录。"
        : "复制失败，请改用该设备手动关注。");
}

/** 链接带来的、尚未在本机关注的套餐。 */
export function followImportPlans(): { plans: Plan[]; fresh: Plan[] } {
    const plans = plansByIds(followView.importIds);
    return { plans, fresh: plans.filter((p) => !isPlanFollowed(p.id)) };
}

export function applyFollowImport(merge: boolean) {
    const valid = followView.importIds.filter((id) => PLANS.some((p) => p.id === id));
    if (merge) {
        followState.planIds = [...new Set([...followState.planIds, ...valid])].slice(0, 500);
        persistFollowState();
    }
    followView.importIds = [];
    followFeedback(merge ? `已合并链接里的 ${valid.length} 档关注，本机现关注 ${followState.planIds.length} 档。` : "已忽略链接里的关注套餐。");
}

type MaintenanceFeed = NonNullable<MaintenanceSnapshot["feeds"]>[number];

/* 只为关注的厂商列出订阅地址；路径来自维护摘要，格式固定为 feeds/<slug>.xml。 */
export function followFeeds(plans: Plan[]) {
    if (!optionalDataLoaded("maintenance"))
        return [];
    const feeds = maintenanceData().feeds || [];
    return [...new Set(plans.map((p) => p.vendor))]
        .map((vendor) => feeds.find((feed) => feed.vendor === vendor))
        .filter((feed): feed is MaintenanceFeed => !!feed && /^feeds\/[a-z0-9-]+\.xml$/.test(feed.path))
        .map((feed) => ({ path: feed.path, label: shortVendor(feed.vendor) }));
}

const MAINTENANCE_STATUS_LABELS: Record<string, string> = { verified: "已核实", changed: "核价信息已校正", unverified: "待核实", custom: "定制询价", retired: "已停售" };

export function maintenanceStatusLabel(status: string) {
    return MAINTENANCE_STATUS_LABELS[status] || status || "待核实";
}

export function maintenancePlanStatus(p: Plan) {
    const record = maintenanceData().records.find((r) => r.id === p.id);
    return record ? `核查 ${record.checkedAt || "日期未记录"} · ${maintenanceStatusLabel(record.status)}${record.stale ? " · 已超过复查间隔" : ""}。日期为本站核查日。`
        : optionalDataLoaded("maintenance") ? "暂无逐条维护记录。" : optionalPendingText("核查日期与状态");
}

export function maintenanceRecords(filter: string = maintenanceView.recordFilter) {
    return maintenanceData().records.filter((r) => filter === "all" || (filter === "stale" ? r.stale : r.status === "unverified"));
}

export function todayLocalIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* 复查提示按本机日期计算，不代表已重新核验。 */
export function dueReviews() {
    const today = todayLocalIso();
    return maintenanceData().reviews.filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.reviewOn) && r.reviewOn <= today)
        .map((r) => ({ ...r, overdue: r.reviewOn < today }));
}

export function benchmarkText(value: string | string[] | null | undefined) { return Array.isArray(value) ? value.join("；") : String(value || ""); }

/** 贡献者实测记录的展示值：真实账单、生成时间与验收运行时间分开，未知不补零。 */
export function benchmarkRunView(run: BenchmarkRun) {
    const task = benchmarkData().tasks.find((t) => t.id === run.taskId);
    const seconds = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? `${value} 秒` : "未记录";
    return {
        title: `${task ? task.title : run.taskId} · ${run.model}`,
        meta: `${run.tool} · ${run.measuredAt} · ${run.passed === true ? "全部验收通过" : run.passed === false ? "验收未全部通过" : "验收状态未记录"}`,
        cost: run.costBasis === "api-receipt" && typeof run.cost === "number" && Number.isFinite(run.cost) && run.cost >= 0 ? `${run.currency} ${run.cost}`
            : run.costBasis === "included-subscription" ? "订阅内使用，未分摊单次费用" : "费用未记录",
        generation: seconds(run.generationSeconds),
        duration: seconds(run.durationSeconds),
        repeats: String(run.repeats),
        environment: run.environment || "未记录",
        evidenceUrl: maintenanceSourceUrls([run.evidence])[0] || "",
    };
}

export function benchmarkRuns() {
    return benchmarkData().runs.filter((r) => (benchmarkFilter.task === "all" || r.taskId === benchmarkFilter.task)
        && (benchmarkFilter.tool === "all" || r.tool === benchmarkFilter.tool) && (benchmarkFilter.model === "all" || r.model === benchmarkFilter.model));
}

export const CONTRIBUTION_TITLES = { correction: "套餐纠错与更新", vendor: "收录新厂商 / 套餐", benchmark: "真实任务测评" };

export type ContributionType = keyof typeof CONTRIBUTION_TITLES;

export function contributionTemplate(type: ContributionType) {
    const p = PLANS.find((plan) => plan.id === maintenanceView.planId);
    const common = `\n\n## 官方证据\n- HTTPS 来源链接：\n- 核对日期（YYYY-MM-DD）：\n- 官方原文/截图链接：\n- 适用国家、账号资格与活动限制：\n\n## 变更内容\n- 当前页面显示：\n- 应修正/补充为：\n- 价格币种、计费周期与全年总额：\n- 模型、工具、共享额度与重置窗口：\n\n不要填写账号、API Key、付款隐私或未获许可的内容。\n`;
    if (type === "benchmark") {
        const taskId = benchmarkFilter.task === "all" ? benchmarkData().tasks[0]?.id || "" : benchmarkFilter.task;
        return `# 提交可复现真实任务测评\n\n任务：${taskId}\n模型及精确版本：\n工具及版本：\n生成日期（YYYY-MM-DD）：\n实际生成时间 generationSeconds（秒，未记录填 null）：\n实际 API 账单 cost / currency：\n费用依据 costBasis（api-receipt / included-subscription / unknown）：\n同一解答重复验收次数 repeats：\n平均验收运行时间 durationSeconds（秒）：\n该解答是否全部验收通过 passed：\n操作系统、运行时与环境 environment：\nHTTPS 可公开证据 evidence：\n\n请附原始提示、模型原始解答、验收输出与费用凭证。订阅内使用或费用未知时 cost=null；repeats 是同一解答验收次数，不是模型独立尝试次数。durationSeconds 不能作为模型生成时间。不要上传 API Key 或付费账号信息。\n`;
    }
    return `# ${type === "vendor" ? "申请收录新厂商 / 套餐" : "套餐纠错 / 更新证据"}\n\n厂商：${p ? p.vendor : ""}\n套餐：${p ? p.plan : ""}\n永久套餐 ID：${p ? p.id : ""}${common}`;
}

/** 预填标题与证据模板的 Issues 地址；未配置公开仓库时为空。 */
export function contributionIssueUrl(type: ContributionType, body: string) {
    const base: unknown = PUBLIC_PROJECT.githubIssuesBase;
    return typeof base === "string" && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/?$/.test(base)
        ? base.replace(/\/$/, "") + "/new?title=" + encodeURIComponent(CONTRIBUTION_TITLES[type] || "套餐反馈") + "&body=" + encodeURIComponent(body) : "";
}

let publicDataPending = false;
export function downloadPublicData() {
    if (!optionalDataLoaded("maintenance") || !optionalDataLoaded("benchmark")) {
        maintenanceView.publicDataFeedback = "正在加载完整公开数据…";
        if (publicDataPending)
            return;
        publicDataPending = true;
        Promise.all([ensureOptionalData("maintenance"), ensureOptionalData("benchmark")]).then(() => {
            publicDataPending = false;
            refreshOptionalViews("maintenance");
            refreshOptionalViews("benchmark");
            downloadPublicData();
        }, () => {
            publicDataPending = false;
            maintenanceView.publicDataFeedback = "公开数据加载失败，请重试下载。";
        });
        return;
    }
    const data = { schemaVersion: 1, meta: META, plans: PLANS, apiPrices: API_PRICES, paygReferences: PAYG_REFERENCES, priceChecks: PRICE_CHECKS, maintenance: maintenanceData(), benchmarks: benchmarkData() };
    downloadTextFile(JSON.stringify(data, null, 2) + "\n", `coding-plan-public-data-${META.updated}.json`, "application/json;charset=utf-8");
    maintenanceView.publicDataFeedback = "已生成公开数据 JSON；不含本机关注、已读记录或待审队列。";
}

export function followSyncUrl() { return buildFollowSyncUrl(followState.planIds); }

