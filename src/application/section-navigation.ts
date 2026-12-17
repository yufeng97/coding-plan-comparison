import { nextTick } from 'vue';
import { siteViewState, type AuxiliaryViewName, type ExploreTabId, type NewsTabId } from '../state/app';
import { byId, evtTarget, qs, qsa } from '../browser/dom';
import { chartLibraryReady, ensureChartLibrary, markChartsForResize } from '../browser/charts/host';
import { focusTableControl } from '../browser/interaction';
import { optionalDataLoaded } from '../browser/optional-data';
import { updateActiveNav } from '../browser/page-navigation';
import { boot } from './boot';
import { resizeVisibleCharts } from './chart-lifecycle';
import { LAZY_CHARTS, bootLazy, chartPrecedes, retryLazyChart } from './lazy-charts';
import { loadViewData, renderPublicBenchmarkChart } from './optional-views';

/* 五大顶层视图：怎么选(compare) / 价格与额度(explore) / 用量算账(calculator) / 模型评测(benchmarks) / 动态与关注(updates)，
   外加页脚资料视图 contribute / sources。所有旧锚点（#s1、#free、#table 等）自动映射到对应视图与子标签。 */
type SiteViewName = "compare" | AuxiliaryViewName;

const EXPLORE_SECTION_TO_TAB: Record<string, ExploreTabId> = {
    s1: "s1",
    free: "free",
    table: "table",
    rank: "metrics",
    s3b: "metrics",
    s3: "metrics",
    s2: "s2",
    s4: "s4",
};

const EXPLORE_TAB_SECTIONS: Record<ExploreTabId, readonly string[]> = {
    s1: ["s1"],
    free: ["free"],
    table: ["table"],
    metrics: ["rank", "s3b", "s3"],
    s2: ["s2"],
    s4: ["s4"],
};

const NEWS_SECTION_TO_TAB: Record<string, NewsTabId> = {
    dynamics: "dynamics",
    updates: "updates",
};

let currentSiteView: SiteViewName = "compare";

/** 当前显示的视图。 */
export function siteView() { return currentSiteView; }

function resolveViewAndTab(sectionId: string): { view: SiteViewName; exploreTab?: ExploreTabId; newsTab?: NewsTabId } {
    if (sectionId === "explore") return { view: "explore", exploreTab: siteViewState.exploreTab };
    if (sectionId in EXPLORE_SECTION_TO_TAB) return { view: "explore", exploreTab: EXPLORE_SECTION_TO_TAB[sectionId] };
    if (sectionId === "calculator" || sectionId === "costCalculator") return { view: "calculator" };
    if (sectionId === "benchmarks") return { view: "benchmarks" };
    if (sectionId === "news") return { view: "updates", newsTab: siteViewState.newsTab };
    if (sectionId in NEWS_SECTION_TO_TAB) return { view: "updates", newsTab: NEWS_SECTION_TO_TAB[sectionId] };
    if (sectionId === "contribute") return { view: "contribute" };
    if (sectionId === "sources") return { view: "sources" };
    return { view: "compare" };
}

function visibleSectionIds(view: SiteViewName): Set<string> {
    if (view === "compare") return new Set(["quick"]);
    if (view === "explore") return new Set(EXPLORE_TAB_SECTIONS[siteViewState.exploreTab]);
    if (view === "calculator") return new Set(["calculator"]);
    if (view === "benchmarks") return new Set(["benchmarks"]);
    if (view === "updates") return new Set([siteViewState.newsTab]);
    return new Set([view]);
}

function bootVisibleCharts(visible: Set<string>) {
    LAZY_CHARTS.forEach((item) => {
        const el = byId(item.el);
        const sec = el?.closest(".section");
        if (sec && visible.has(sec.id))
            bootLazy(item);
    });
}

export function activatePageForTarget(target: Element | null) {
    const section = target && (target.classList.contains("section") ? target : target.closest(".section"));
    const targetId = section?.id || target?.id || "quick";
    const resolved = resolveViewAndTab(targetId);
    const view = resolved.view;
    currentSiteView = view;
    siteViewState.current = view;
    if (resolved.exploreTab) {
        siteViewState.exploreTab = resolved.exploreTab;
        if (resolved.exploreTab === "metrics" || resolved.exploreTab === "s4")
            siteViewState.visited[resolved.exploreTab] = true;
    }
    if (resolved.newsTab)
        siteViewState.newsTab = resolved.newsTab;
    if (view === "benchmarks" || view === "updates" || view === "contribute" || view === "calculator")
        siteViewState.visited[view] = true;

    const visible = visibleSectionIds(view);
    // 首次打开和品牌链接显示选购起点，#quick 继续定位到完整推荐。
    const welcome = targetId === "top" || !!target?.closest(".hero");
    if (view === "compare")
        siteViewState.selection = welcome ? "top" : target?.id === "match" ? "match" : "quick";
    if (welcome) visible.delete("quick");
    qsa("main .section").forEach((item) => { item.hidden = !visible.has(item.id); });
    const hero = qs(".hero");
    if (hero)
        hero.hidden = !welcome;
    qsa("[data-site-view]").forEach((link) => {
        const selected = link.dataset.siteView === view;
        link.classList.toggle("active", selected);
        if (selected)
            link.setAttribute("aria-current", "page");
        else
            link.removeAttribute("aria-current");
    });
    if (view === "updates" && siteViewState.newsTab === "updates")
        loadViewData("maintenance");
    if (view === "benchmarks")
        loadViewData("benchmark");
    markChartsForResize();
    if (view === "benchmarks" && optionalDataLoaded("benchmark"))
        boot("publicBenchmarkChart", renderPublicBenchmarkChart);
    if (typeof requestAnimationFrame === "function")
        requestAnimationFrame(() => { resizeVisibleCharts(); updateActiveNav(); });
}

export function selectExploreTab(tab: ExploreTabId) {
    const firstSection = EXPLORE_TAB_SECTIONS[tab][0];
    navigateToSection("#" + firstSection);
}

export function selectNewsTab(tab: NewsTabId) {
    navigateToSection("#" + tab);
}

/* 锚点跳转前完成目标前方图表的布局；滚动期间不再被懒加载增高顶偏。 */
function prepareSection(hash: string) {
    let id;
    try {
        id = decodeURIComponent(String(hash || "").replace(/^#/, ""));
    }
    catch (e) {
        return null;
    }
    const target = sectionTarget(id);
    if (!target)
        return null;
    if (id === "top")
        return target;
    const visible = visibleSectionIds(currentSiteView);
    bootVisibleCharts(visible);
    LAZY_CHARTS.forEach((item) => {
        if (chartPrecedes(item, target))
            bootLazy(item);
    });
    return target;
}

let sectionNavigationVersion = 0;
let stopActiveNavigationTracking: (() => void) | null = null;
/* 新的导航、历史恢复或回到顶部让尚在等待图表的旧导航失效并立即清理监听。 */
export function cancelPendingSectionNavigation() {
    ++sectionNavigationVersion;
    stopActiveNavigationTracking?.();
    stopActiveNavigationTracking = null;
}

/** 当前章节导航版本号：供回到顶部保护判断之后是否又发起了新的章节导航。 */
export function sectionNavigationToken() {
    return sectionNavigationVersion;
}

/* 旧链接也可能指向按需挂载的表格内部。先显示所属章节，待真实控件出现后再定位。 */
function sectionTarget(id: string) {
    const target = byId(id);
    if (target) return target;
    if (/^(cost[A-Z]|usageImport)/.test(id)) return byId("calculator");
    if (/^metrics[A-Z]/.test(id)) return byId("s3b");
    if (id === "rankDetailBody") return byId("rank");
    if (id === "apiDetailBody") return byId("s4");
    return null;
}

/* 对齐延迟挂载的控件时等待所属面板，出现加载失败提示也算完成。 */
async function waitForPanelLayout(id: string) {
    await nextTick();
    const section = byId(id);
    if (!section?.querySelector("[data-panel-loading]")) return;
    await new Promise<void>((resolve) => {
        const observer = new MutationObserver(() => {
            if (section.querySelector("[data-panel-loading]")) return;
            observer.disconnect();
            resolve();
        });
        observer.observe(section, { childList: true, subtree: true });
    });
}

export function navigateToSection(hash: string, updateHistory: boolean = true, moveFocus: boolean = true, allowInitialLayout: boolean = false) {
    stopActiveNavigationTracking?.();
    stopActiveNavigationTracking = null;
    const version = ++sectionNavigationVersion;
    let id = String(hash || "").slice(1) || "top";
    try {
        id = decodeURIComponent(id);
    }
    catch (err) {
        return;
    }
    /* 先按 hash 解析并激活目标视图与子标签，再查 DOM 定位，避免懒挂载或未激活子视图导致冷启动深链丢失。 */
    const target = sectionTarget(id);
    if (!target) return;
    activatePageForTarget(target);
    /* 先提交有效的导航意图，后续输入不会把尚在下载图表的历史入口覆盖掉。 */
    if (updateHistory && location.hash !== hash) {
        try {
            history.pushState(null, "", location.pathname + location.search + hash);
        }
        catch (e) {
            location.hash = hash;
        }
    }
    const needsCharts = id !== "top" && LAZY_CHARTS.some((item) => chartPrecedes(item, target));
    const waitForTable = (target.closest(".section")?.id === "s3" || target.id !== id && target.id === "s3b")
        && (!byId("metricsTable") || byId("s3b")?.querySelector("[data-panel-loading]"));
    const waitForCost = target.id === "calculator" && id !== target.id;
    if ((!chartLibraryReady() && needsCharts) || waitForTable || waitForCost) {
        /* 用户点击的锚点先到位再等图表：慢网下点击立即生效，不再空等最长 15 秒；
         * 上方懒加载区块高度已预留，图表就绪后只需再对齐一次。
         * 历史/初始导航保持「就绪后一次到位」：原生 fragment 滚动与 SSR 布局仍在收敛，
         * 立即滚动会与浏览器自身的锚点滚动竞争。 */
        const immediate = updateHistory && !allowInitialLayout;
        if (immediate)
            navigateToSectionReady(hash, moveFocus);
        const initialScroll = window.scrollY;
        const initialFocus = document.activeElement;
        let abandoned = false;
        const focusChanged = () => document.activeElement !== initialFocus && document.activeElement !== document.body
            && !(immediate && moveFocus && document.activeElement === target);
        const abandonOnInput = () => { abandoned = true; };
        const scrollKeys = new Set(["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End", " "]);
        const abandonOnKey = (event: KeyboardEvent) => {
            if (scrollKeys.has(event.key))
                abandoned = true;
        };
        const inputEvents = ["wheel", "touchmove", "pointerdown"];
        const trackReading = () => {
            updateActiveNav();
            if (immediate)
                return;
            const active = qs('.topnav a[aria-current="location"]');
            if (!allowInitialLayout && !moveFocus && Math.abs(window.scrollY - initialScroll) > 2 && active && active.getAttribute("href") !== hash)
                abandoned = true;
        };
        window.addEventListener("scroll", trackReading, { passive: true });
        inputEvents.forEach((type) => window.addEventListener(type, abandonOnInput, { passive: true }));
        window.addEventListener("keydown", abandonOnKey);
        const stopTracking = () => {
            window.removeEventListener("scroll", trackReading);
            inputEvents.forEach((type) => window.removeEventListener(type, abandonOnInput));
            window.removeEventListener("keydown", abandonOnKey);
            if (stopActiveNavigationTracking === stopTracking)
                stopActiveNavigationTracking = null;
        };
        stopActiveNavigationTracking = stopTracking;
        /* 先排空已排队的图表渲染，再测量锚点；否则上方图表增高会顶偏目标。 */
        // 表格未到时也启动当前页图表，避免屏外画布一直等到最终定位才开始绘制。
        if (waitForTable && needsCharts) bootVisibleCharts(visibleSectionIds(currentSiteView));
        const charts = needsCharts ? ensureChartLibrary() : Promise.resolve();
        const ready = waitForTable || waitForCost
            ? Promise.allSettled([charts, waitForPanelLayout(waitForCost ? "calculator" : "s3b")]) : charts;
        ready.then(() => {
            trackReading();
            const active = qs('.topnav a[aria-current="location"]');
            /* 显式键盘导航的来源链接可能在下一帧才滚入视口；不能把这个滚动当作放弃导航。 */
            /* 初次分享链接的 SSR/客户端行数和字体布局会触发原生 fragment 滚动；只有用户输入才取消这次对齐。 */
            const movedAway = !immediate && !allowInitialLayout && !moveFocus && Math.abs(window.scrollY - initialScroll) > 2 && !!active && active.getAttribute("href") !== hash;
            return Promise.resolve(abandoned || movedAway || focusChanged());
        }).then((movedAway) => {
            stopTracking();
            /* 历史入口已在上方提交，图表就绪后的重入不再写历史。 */
            if (!movedAway && version === sectionNavigationVersion)
                navigateToSectionReady(hash, moveFocus);
        }, () => {
            stopTracking();
            /* 图表不可用时仍让用户进入文字明细；本地错误卡可独立重试。 */
            if (!immediate && !abandoned && !focusChanged() && version === sectionNavigationVersion)
                navigateToSectionReady(hash, moveFocus);
        });
        return;
    }
    navigateToSectionReady(hash, moveFocus);
}

function navigateToSectionReady(hash: string, moveFocus: boolean) {
    // 跨视图时子导航在下一次 Vue 更新才出现，过早滚动会让首行按钮落在固定顶栏下。
    const version = sectionNavigationVersion;
    if (hash === "#match" || hash === "#quick" || (currentSiteView === "explore" && !byId("exploreTabs")) || (currentSiteView === "updates" && !byId("newsTabs"))) {
        void nextTick(() => {
            if (version === sectionNavigationVersion) alignSection(hash, moveFocus);
        });
        return;
    }
    alignSection(hash, moveFocus);
}

function alignSection(hash: string, moveFocus: boolean) {
    const previousFocus = document.activeElement as HTMLElement | null;
    const target = prepareSection(hash);
    if (!target)
        return;
    if (target.closest("#costCalculator")) {
        byId("costCalculator")?.setAttribute("open", "");
        target.closest("#usageImport")?.setAttribute("open", "");
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tabAnchor = target.id === EXPLORE_TAB_SECTIONS[siteViewState.exploreTab][0]
        ? byId("exploreTabs")
        : target.id === "dynamics" || target.id === "updates"
            ? byId("newsTabs")
            : null;
    // 浏览器在 load 时还可能执行原生 fragment 滚动，让该定位也为整行子导航留位。
    if (tabAnchor) target.style.scrollMarginTop = tabAnchor.offsetHeight + "px";
    (tabAnchor || target).scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    if (moveFocus) {
        if (target.getAttribute("tabindex") == null)
            target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
    }
    else if (previousFocus && previousFocus !== document.body && previousFocus.isConnected !== false) {
        /* Firefox 的 fragment 滚动可能清空按钮焦点；历史恢复保留刚找回的控件。 */
        focusTableControl(previousFocus);
    }
}

/* 站内锚点走章节导航（懒加载预热与焦点管理）；图表错误卡的重试按钮重画对应图表。 */
export function onDocumentClick(e: MouseEvent) {
    const target = evtTarget(e);
    const link = target ? target.closest('a[href^="#"]') : null;
    if (link && !e.defaultPrevented && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
        const hash = link.getAttribute("href") || "";
        /* 判定与导航都用解码后的锚点，非 ASCII 章节名才能命中懒加载预热与焦点管理 */
        let anchorId = hash.slice(1);
        try {
            anchorId = decodeURIComponent(anchorId);
        }
        catch (err) { /* 保留原值 */ }
        if (!sectionTarget(anchorId))
            return;
        e.preventDefault();
        navigateToSection(hash);
    }
    const retry = target ? target.closest<HTMLElement>("[data-retry-chart]") : null;
    if (retry) {
        const id = retry.dataset.retryChart;
        if (id === "chartPublicBenchmark") {
            boot("publicBenchmarkChart", renderPublicBenchmarkChart);
            return;
        }
        retryLazyChart(id);
    }
}
