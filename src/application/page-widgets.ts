import { byId, qs } from '../browser/dom';
import { clearReadingPosition } from '../browser/page-navigation';
import { cancelPendingSectionNavigation, sectionNavigationToken, siteView } from './section-navigation';

/* 三个滚动回调共用一帧调度：scroll 高频触发时每个回调每帧至多执行一次 */
export function onScrollFrame(fn: () => void) {
    let queued = false;
    return () => {
        if (queued)
            return;
        queued = true;
        const run = () => { queued = false; fn(); };
        if (typeof window.requestAnimationFrame === "function")
            window.requestAnimationFrame(run);
        else
            run();
    };
}

/* ---------- 滚动进度条 ---------- */
export function bindScrollProgress() {
    const bar = byId("scrollBar");
    if (!bar)
        return;
    const update = () => {
        const h = document.documentElement;
        const max = h.scrollHeight - h.clientHeight;
        /* transform 只触发合成；宽度保持 100%，按比例缩放。 */
        bar.style.transform = "scaleX(" + (max > 0 ? Math.min(1, h.scrollTop / max) : 0) + ")";
    };
    window.addEventListener("scroll", onScrollFrame(update), { passive: true });
    update();
}

/* ---------- 回到顶部（贴在右侧滚动条旁） ---------- */
const BACK_TO_TOP_CANCEL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Tab", "Enter"]);
const BACK_TO_TOP_INPUT_EVENTS = ["wheel", "touchmove", "pointerdown"] as const;

export function bindBackToTop() {
    const btn = byId("toTop");
    if (!btn)
        return;
    const toggle = () => btn.classList.toggle("is-on", window.scrollY > 480);
    let stopGuard: (() => void) | null = null;
    btn.addEventListener("click", () => {
        stopGuard?.();
        stopGuard = null;
        cancelPendingSectionNavigation();
        clearReadingPosition();
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
        const view = siteView();
        const title = view === "compare"
            ? qs(".hero h1")
            : qs<HTMLElement>("main .section:not([hidden]) .section-head :is(h1, h2)");
        if (title) {
            title.setAttribute("tabindex", "-1");
            title.focus({ preventScroll: true });
        }
        /* 带 URL 锚点首次载入期间，WebKit 在程序化 scrollTo(0) 后的下一帧或 load 时仍可能把视口拉回原锚点；
           在用户未再次手动滚动或发起新导航前补回页首，加载稳定后立即撤掉监听。 */
        if (!location.hash)
            return;
        const navToken = sectionNavigationToken();
        const startY = window.scrollY;
        let lowestY = reduce ? 0 : startY;
        let corrections = 0;
        let stopped = false;
        const cleanup = () => {
            if (stopped)
                return;
            stopped = true;
            BACK_TO_TOP_INPUT_EVENTS.forEach((type) => window.removeEventListener(type, cleanup));
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("scroll", enforceTop);
            window.removeEventListener("hashchange", cleanup);
            window.removeEventListener("popstate", cleanup);
            window.removeEventListener("load", onLoad);
            if (stopGuard === cleanup)
                stopGuard = null;
        };
        const onKey = (event: KeyboardEvent) => {
            if (BACK_TO_TOP_CANCEL_KEYS.has(event.key))
                cleanup();
        };
        const resyncTop = () => {
            if (++corrections > 6) {
                cleanup();
                return;
            }
            window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
            if (!reduce)
                lowestY = Math.min(lowestY, window.scrollY);
        };
        const enforceTop = () => {
            if (stopped)
                return;
            if (sectionNavigationToken() !== navToken) {
                cleanup();
                return;
            }
            const y = window.scrollY;
            if (y <= lowestY) {
                lowestY = y;
                return;
            }
            resyncTop();
        };
        const onLoad = () => {
            if (typeof window.requestAnimationFrame === "function")
                window.requestAnimationFrame(() => { enforceTop(); cleanup(); });
            else {
                enforceTop();
                cleanup();
            }
        };
        BACK_TO_TOP_INPUT_EVENTS.forEach((type) => window.addEventListener(type, cleanup, { passive: true }));
        window.addEventListener("keydown", onKey);
        window.addEventListener("scroll", enforceTop, { passive: true });
        window.addEventListener("hashchange", cleanup);
        window.addEventListener("popstate", cleanup);
        stopGuard = cleanup;
        if (document.readyState !== "complete")
            window.addEventListener("load", onLoad, { once: true });
        if (typeof window.requestAnimationFrame === "function") {
            window.requestAnimationFrame(() => {
                enforceTop();
                if (stopped)
                    return;
                window.requestAnimationFrame(() => {
                    if (stopped)
                        return;
                    if (!reduce && window.scrollY >= startY && startY > 0 && sectionNavigationToken() === navToken)
                        resyncTop();
                    else
                        enforceTop();
                    if (document.readyState === "complete")
                        cleanup();
                });
            });
        }
        else if (document.readyState === "complete") {
            cleanup();
        }
    });
    window.addEventListener("scroll", onScrollFrame(toggle), { passive: true });
    toggle();
}
