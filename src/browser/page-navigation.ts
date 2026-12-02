import { qs, qsa, byId } from './dom';

/* 测量固定页头，供锚点间距和当前章节判断共用；不读取或渲染图表内容。 */
let headerHeight = 0;

let navigationInitialized = false;
let readingPosition: ReadingPosition | null = null;

/** 回到顶部等主动跳出当前章节的操作清除旧的阅读锚点，避免晚到的字体或顶栏重排把视口拉回原章节。 */
export function clearReadingPosition() {
    readingPosition = null;
}

export function syncHeaderHeight() {
    const header = qs(".topbar");
    if (!header || typeof header.getBoundingClientRect !== "function")
        return;
    const height = Math.ceil(header.getBoundingClientRect().height);
    if (!Number.isFinite(height) || height <= 0)
        return;
    headerHeight = height;
    const style = document.documentElement.style;
    if (style && typeof style.setProperty === "function")
        style.setProperty("--header-height", height + "px");
}

/* 章节链接有两处：帮我选下方的「更多比较」菜单（.topnav）与页头的「章节」下拉（.section-jump-list），当前章节同时标出。 */
const SECTION_LINK_SELECTOR = '.topnav a[href^="#"], .section-jump-list a[href^="#"]';

type ReadingPosition = { target: HTMLElement; offset: number };

function updateActiveNavInternal(): ReadingPosition | null {
    const links = Array.from(qsa<HTMLAnchorElement>(SECTION_LINK_SELECTOR));
    const scrollPadding = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("scroll-padding-top"));
    const readingTop = Number.isFinite(scrollPadding) ? scrollPadding : headerHeight;
    /* 每个章节只量一次，先读几何信息再批量写属性，避免滚动帧内强制同步重排。 */
    let activeHash = "", closestTop = -Infinity;
    let activeTarget: HTMLElement | null = null;
    const measured = new Set<string>();
    links.forEach((link) => {
        const hash = link.getAttribute("href") || "";
        if (measured.has(hash))
            return;
        measured.add(hash);
        const target = byId(hash.slice(1));
        if (!target || target.hidden || typeof target.getBoundingClientRect !== "function")
            return;
        const top = target.getBoundingClientRect().top;
        /* 章节顶部的实际留白进入阅读区即属于本节，容纳字体加载后的轻微布局变化。 */
        const paddingTop = parseFloat(getComputedStyle(target).getPropertyValue("padding-top")) || 0;
        if (Number.isFinite(top) && top <= readingTop + paddingTop && top >= closestTop) {
            closestTop = top;
            activeHash = hash;
            activeTarget = target;
        }
    });
    let activeLabel = "";
    links.forEach((link) => {
        const on = !!activeHash && link.getAttribute("href") === activeHash;
        link.classList.toggle("active", on);
        if (on) {
            link.setAttribute("aria-current", "location");
            if (!activeLabel && link.closest(".section-jump-list"))
                activeLabel = (link.textContent || "").trim();
        }
        else
            link.removeAttribute("aria-current");
    });
    const currentLabel = byId("sectionJumpCurrent");
    if (currentLabel)
        currentLabel.textContent = activeLabel ? " · " + activeLabel : "";
    return activeTarget ? { target: activeTarget, offset: closestTop - readingTop } : null;
}

export function updateActiveNav() {
    updateActiveNavInternal();
}

export function initPageNavigation() {
    if (navigationInitialized)
        return;
    navigationInitialized = true;
    readingPosition = null;
    const refreshHeader = () => { syncHeaderHeight(); readingPosition = updateActiveNavInternal(); };
    const refreshLayout = () => {
        const previous = readingPosition;
        syncHeaderHeight();
        if (previous && previous.target.isConnected !== false && !previous.target.hidden && window.scrollY > 0) {
            const padding = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("scroll-padding-top")) || headerHeight;
            const delta = previous.target.getBoundingClientRect().top - padding - previous.offset;
            if (Math.abs(delta) > 1)
                window.scrollTo({ top: window.scrollY + delta, behavior: "instant" });
        }
        readingPosition = updateActiveNavInternal();
    };
    refreshHeader();
    const header = qs(".topbar");
    if (header && typeof ResizeObserver === "function")
        new ResizeObserver(refreshLayout).observe(header);
    window.addEventListener("resize", refreshLayout, { passive: true });
    let pending = false;
    window.addEventListener("scroll", () => {
        if (pending)
            return;
        pending = true;
        const update = () => { pending = false; readingPosition = updateActiveNavInternal(); };
        if (typeof window.requestAnimationFrame === "function")
            window.requestAnimationFrame(update);
        else
            update();
    }, { passive: true });
    window.addEventListener("hashchange", () => { readingPosition = updateActiveNavInternal(); });
    /* 加载完成后只更新当前位置；用户已滚动时不重新跳到原分享锚点。 */
    window.addEventListener("load", refreshHeader, { once: true });
    if (document.fonts && document.fonts.ready)
        document.fonts.ready.then(refreshLayout, refreshHeader);
}
