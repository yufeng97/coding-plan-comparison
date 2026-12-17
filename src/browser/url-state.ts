import { validRoutine } from "../domain/picker/routine";
import { validBudget } from "../domain/picker/purchase";
import { SERVICE_RISKS, findPlanReference } from '../generated/catalog';
import { toolOptions } from '../domain/picker/tools';
import { rankVendorValues } from '../domain/rank';
import { DEFAULT_PROTOCOL_ID, ROUTE_PROTOCOLS } from '../domain/benchmark-protocols';
import { tableVendors } from '../domain/core';
import { siteViewState, pickerState, personalState, tableState, metricsState, rankState, cmpState, calcState, calcUiState, PERSONAL_DEFAULT_LIMIT, APP_DEFAULTS, boundedSearch, MODEL_FILTER_VALUES, CMP_MAX } from '../state/app';
import { CALC_DEFAULT_MODEL, validCalcValue, type CalcState } from '../domain/workload';

/** 对象中取值为字符串的字段名。 */
type StringField<T> = { [K in keyof T]: T[K] extends string ? K : never }[keyof T];


/* ============ Coding Plan 比价中心 — 状态与 URL ============ */

export let DEBUG_MODE = false;
let debugModeInitialized = false;

export let URL_RESTORING = false;
let urlRestoringDepth = 0;

/* Pause URL writes while the startup module restores shared history state (ref-counted for concurrent popstate). */
export function setUrlRestoring(on: boolean) {
    urlRestoringDepth = on ? urlRestoringDepth + 1 : Math.max(0, urlRestoringDepth - 1);
    URL_RESTORING = urlRestoringDepth > 0;
}

export let stateUpdateDepth = 0;

/* 用户操作提交状态并持久化；渲染、主题和窗口缩放不写历史条目。 */
export function updateAppState(change: () => void, render?: () => void) {
    stateUpdateDepth++;
    try {
        change();
        if (render)
            render();
    }
    finally {
        stateUpdateDepth--;
        if (stateUpdateDepth === 0)
            syncUrl();
    }
}

/* ---------- URL 状态化：筛选/排序可分享、刷新可恢复 ----------
 * 用户操作通过 updateAppState 写入 URL，渲染函数保持无历史副作用。
 * 每次解析先恢复默认值，再应用带白名单校验的参数。
 * file:// 直开时 history 不可写，降级为仅当前页生效。 */
export const URL_KEYS: Record<string, () => string> = {
    /* 「帮我选」（最常被分享的一组） */
    budget: () => pickerState.budget,
    region: () => pickerState.region,
    tool: () => pickerState.tool,
    task: () => pickerState.task,
    routine: () => pickerState.routine,
    reserve: () => pickerState.reserve,
    billing: () => pickerState.billing,
    priority: () => pickerState.priority,
    mainland: () => pickerState.mainland || "all",
    proto: () => pickerState.protocol || DEFAULT_PROTOCOL_ID,
    papply: () => personalState.fromPicker ? "1" : "0",
    tapply: () => tableState.fromPicker ? "1" : "0",
    mapply: () => metricsState.fromPicker ? "1" : "0",
    rapply: () => rankState.fromPicker ? "1" : "0",
    /* 个人订阅价格全景 */
    pcat: () => personalState.cat,
    pregion: () => personalState.region,
    pbilling: () => personalState.billing,
    pq: () => personalState.q,
    plimit: () => personalState.limit == null ? "all" : String(personalState.limit),
    /* 性价比排行 */
    rank: () => rankState.tier,
    rscope: () => rankState.scope,
    rvendor: () => rankState.vendor,
    /* 数据表 */
    q: () => tableState.search,
    tcat: () => tableState.cat,
    tregion: () => tableState.region,
    tvendor: () => tableState.vendor,
    tsort: () => tableState.sortKey + ":" + tableState.sortDir,
    tall: () => tableState.extra ? "1" : "0",
    /* 额度深度对比表 */
    mmodel: () => metricsState.model,
    mver: () => metricsState.ver,
    mtier: () => metricsState.tier,
    moffer: () => metricsState.offer,
    msort: () => metricsState.sortKey + ":" + metricsState.sortDir,
    /* 并排对比（数据表勾选；空集不写入） */
    cmp: () => cmpState.items.map((p) => p.id).join(";"),
    cmodel: () => calcState.model,
    crequests: () => calcState.requests,
    ctokens: () => calcState.tokens,
    cdays: () => calcState.days,
    cinput: () => calcState.input,
    ccache: () => calcState.cache,
    ccacheprice: () => calcState.cachePrice,
    cbudget: () => calcState.budget,
    cscenario: () => calcState.scenario,
    cusage: () => calcUiState.usage,
};

/** 保留带筛选条件的旧入口，渠道参数仍进入选购首页。 */
export function startSection(): "quick" | "top" {
    const params = new URLSearchParams(location.search);
    return Object.keys(URL_KEYS).some(key => params.has(key)) || params.has("follow") ? "quick" : "top";
}

export const URL_DEFAULTS: Record<string, string> = Object.fromEntries(Object.entries(URL_KEYS).map(([k, get]) => [k, get()]));

export const URL_VALID = {
    region: new Set(["all", "cn", "intl"]),
    tool: new Set<string>(toolOptions.map(([id]) => id)),
    task: new Set(["hard", "both", "daily"]),
    billing: new Set(["M", "A", "Y"]),
    priority: new Set(["quota", "ability", "price", "fit"]),
    mainland: new Set(["all", "usable"]),
    proto: new Set<string>(ROUTE_PROTOCOLS.map(([id]) => id)),
    pcat: new Set(["all", "official", "tool", "cloud"]),
    pregion: new Set(["all", "cn", "intl"]),
    pbilling: new Set(["M", "Y"]),
    plimit: new Set([String(PERSONAL_DEFAULT_LIMIT), "all"]),
    rank: new Set(["flagship", "all"]),
    rscope: new Set(["credits", "all"]),
    tcat: new Set(["all", "official", "tool", "cloud", "team"]),
    tregion: new Set(["all", "cn", "intl"]),
    tsortKeys: new Set(["priceM", "priceY", "selectedMonthly"]),
    mver: new Set(["all", "V3", "V2"]),
    mtier: new Set(["flagship", "all"]),
    moffer: new Set(["current", "all"]),
    msortKeys: new Set(["price", "cpm", "t5h", "r5h", "twk", "rwk", "tmo", "rmo"]),
};

export function applyUrlState(search: string = location.search) {
    if (!debugModeInitialized) {
        DEBUG_MODE = new URLSearchParams(search).has("debug");
        debugModeInitialized = true;
    }
    Object.assign(personalState, APP_DEFAULTS.personal);
    Object.assign(rankState, APP_DEFAULTS.rank);
    Object.assign(pickerState, APP_DEFAULTS.picker);
    Object.assign(tableState, APP_DEFAULTS.table);
    Object.assign(metricsState, APP_DEFAULTS.metrics);
    Object.assign(calcState, APP_DEFAULTS.calc);
    cmpState.items = [];
    const p = new URLSearchParams(search);
    const usage = p.get("cusage");
    calcUiState.usage = usage === "input" || usage === "example" || usage === "mixed" || usage === "unknown" ? usage : "";
    calcUiState.feedback = "";
    for (const key of Object.keys(calcState) as (keyof CalcState)[]) {
        const v = p.get("c" + key.toLowerCase());
        if (v != null && validCalcValue(key, v))
            calcState[key] = v;
    }
    // 旧计算链接省略的模型是固定牌价。新链接用 auto 区分跟随推荐的工作量。
    if (!p.has("cmodel") && (Object.keys(calcState) as (keyof CalcState)[]).some(key =>
        p.has("c" + key.toLowerCase()) && validCalcValue(key, p.get("c" + key.toLowerCase())!))) {
        calcState.model = CALC_DEFAULT_MODEL;
    }
    if (calcState.model && !p.has("cbudget")) calcState.budget = "200";
    if (!calcState.model) calcState.cachePrice = "";
    const pick = <T extends object>(param: string, valid: Set<string>, target: T, key: StringField<T>) => {
        const v = p.get(param);
        if (v != null && valid.has(v))
            (target as Record<StringField<T>, string>)[key] = v;
    };
    const budget = p.get("budget");
    if (budget && validBudget(budget)) pickerState.budget = budget;
    const routine = p.get("routine");
    if (routine && validRoutine(routine)) {
        pickerState.routine = routine;
        if (p.get("reserve") === "off") pickerState.reserve = "off";
    }
    pick("region", URL_VALID.region, pickerState, "region");
    pick("tool", URL_VALID.tool, pickerState, "tool");
    pick("task", URL_VALID.task, pickerState, "task");
    pick("billing", URL_VALID.billing, pickerState, "billing");
    pick("priority", URL_VALID.priority, pickerState, "priority");
    const mainland = p.get("mainland");
    if (mainland != null && URL_VALID.mainland.has(mainland))
        pickerState.mainland = mainland;
    pick("proto", URL_VALID.proto, pickerState, "protocol");
    // 旧分享链接单独指定了榜单，原先总是先展示该榜单领先档。
    if (!p.has("priority") && URL_VALID.proto.has(p.get("proto") || "")) pickerState.priority = "ability";
    personalState.fromPicker = p.get("papply") === "1";
    tableState.fromPicker = p.get("tapply") === "1";
    metricsState.fromPicker = p.get("mapply") === "1";
    rankState.fromPicker = p.get("rapply") === "1";
    pick("pcat", URL_VALID.pcat, personalState, "cat");
    pick("pregion", URL_VALID.pregion, personalState, "region");
    pick("pbilling", URL_VALID.pbilling, personalState, "billing");
    const personalQuery = p.get("pq");
    if (personalQuery != null)
        personalState.q = boundedSearch(personalQuery);
    const plimit = p.get("plimit");
    if (plimit != null && URL_VALID.plimit.has(plimit))
        personalState.limit = plimit === "all" ? null : PERSONAL_DEFAULT_LIMIT;
    pick("rank", URL_VALID.rank, rankState, "tier");
    /* 旧链接的 official 口径已并入官方口径折算。 */
    if (p.get("rscope") === "official")
        rankState.scope = "credits";
    pick("rscope", URL_VALID.rscope, rankState, "scope");
    /* 只接受当前确有可排行档位的厂商（中转站、仅历史档厂商不进下拉）。 */
    const rankVendors = rankVendorValues();
    pick("rvendor", rankVendors, rankState, "vendor");
    const query = p.get("q");
    if (query != null)
        tableState.search = boundedSearch(query);
    pick("tcat", URL_VALID.tcat, tableState, "cat");
    pick("tregion", URL_VALID.tregion, tableState, "region");
    tableState.extra = p.get("tall") === "1";
    /* 只接受价格表里确有记录的厂商。 */
    pick("tvendor", new Set(["all", ...tableVendors(), ...SERVICE_RISKS.map(r => r.vendor)]), tableState, "vendor");
    const ts = p.get("tsort");
    if (ts) {
        const [key = "", dir] = ts.split(":");
        if (URL_VALID.tsortKeys.has(key)) {
            tableState.sortKey = key;
            tableState.sortDir = dir === "-1" ? -1 : 1;
        }
    }
    if (!tableState.fromPicker && tableState.sortKey === "selectedMonthly") {
        tableState.sortKey = "priceM";
        tableState.sortDir = 1;
    }
    /* 与其他参数一样过白名单：URL 里的垃圾模型值不入库，也就不会经 syncUrl 写回地址栏 */
    const model = p.get("mmodel");
    if (model != null && MODEL_FILTER_VALUES.has(model))
        metricsState.model = model;
    pick("mver", URL_VALID.mver, metricsState, "ver");
    pick("mtier", URL_VALID.mtier, metricsState, "tier");
    pick("moffer", URL_VALID.moffer, metricsState, "offer");
    const ms = p.get("msort");
    if (ms) {
        const [key = "", dir] = ms.split(":");
        if (URL_VALID.msortKeys.has(key)) {
            metricsState.sortKey = key;
            metricsState.sortDir = dir === "-1" ? -1 : 1;
        }
    }
    const cmp = p.get("cmp");
    if (cmp != null) {
        /* 仅保留可解析的档位，去重后按上限截断；支持旧的厂商|计划链接。 */
        cmpState.items = cmp.split(";").map((s) => {
            const [vendor = "", plan] = s.split("|");
            return findPlanReference(plan == null ? s : [vendor, plan]);
        }).filter((x, i, all): x is Plan => !!x && all.indexOf(x) === i).slice(0, CMP_MAX);
    }
}

export function appQueryString() {
    /* 仅写入仍受支持的状态，旧链接中的 country 等退役参数会在首次渲染时清除。 */
    const p = new URLSearchParams();
    if (DEBUG_MODE)
        p.set("debug", "1");
    for (const [k, get] of Object.entries(URL_KEYS)) {
        const v = String(get());
        if (v !== String(URL_DEFAULTS[k]) && v !== "")
            p.set(k, v);
    }
    if (p.has("proto")) p.set("priority", pickerState.priority);
    if (!calcState.model && (calcUiState.usage || (Object.keys(calcState) as (keyof CalcState)[]).some(key => p.has("c" + key.toLowerCase()))))
        p.set("cmodel", "auto");
    if (calcState.model && !calcState.budget) p.set("cbudget", "auto");
    return p.toString();
}

/* 写入失败后的补写：浏览器限制短时间内的 replaceState 次数（如 WebKit 超出后抛 SecurityError），
   快速输入或按住数字框方向键时可能被拒，地址栏会停在旧条件。失败后按最新状态退避重试，最多 5 次；
   每次成功写入或新的写入都会重置。地址栏始终不可写的环境（file:// 直开）重试用完即停。 */
const URL_RETRY_LIMIT = 5;
let urlRetryTimer: ReturnType<typeof setTimeout> | undefined;
let urlRetryAttempts = 0;

export function syncUrl() {
    if (URL_RESTORING)
        return;
    clearTimeout(urlRetryTimer);
    urlRetryTimer = undefined;
    const qs = appQueryString();
    // 旧分享链接有时只带等于默认值的条件。去掉参数后仍须能刷新回同一张结果页。
    const fallback = !qs && siteViewState.selection === "quick" ? "#quick" : "";
    const next = location.pathname + (qs ? "?" + qs : "") + (location.hash || fallback);
    if (next === location.pathname + location.search + location.hash) {
        urlRetryAttempts = 0;
        return;
    }
    try {
        history.replaceState(null, "", next);
        urlRetryAttempts = 0;
    }
    catch (e) {
        /* file:// 直开时地址栏不可写，状态仅在当前页生效；被限流时稍后补写最新状态。 */
        if (urlRetryAttempts < URL_RETRY_LIMIT) {
            urlRetryAttempts++;
            urlRetryTimer = setTimeout(syncUrl, 1000 * urlRetryAttempts);
        }
    }
}

export function debugModeEnabled() { return DEBUG_MODE; }
export function currentResultsUrl(query: string, hash: string = location.hash || '') {
    return location.href.split(/[?#]/)[0] + (query ? '?' + query : '') + hash;
}
export function pushQueryHistory(query: string) {
    history.pushState(null, '', location.pathname + query + (location.hash || ''));
}
