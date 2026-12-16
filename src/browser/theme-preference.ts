import type { ThemeMode } from "../state/app";

const THEME_KEY = "cp-theme";

const isThemeMode = (value: unknown): value is ThemeMode => value === "dark" || value === "light" || value === "system";

export function readThemeMode(): ThemeMode {
    try {
        const saved = localStorage.getItem(THEME_KEY);
        return isThemeMode(saved) ? saved : "system";
    }
    catch (e) {
        return "system";
    }
}

export function setPageTheme(requested: string, persist = true) {
    const mode = isThemeMode(requested) ? requested : "system";
    const sysDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const eff: 'dark' | 'light' = mode === "system" ? (sysDark ? "dark" : "light") : mode;
    document.documentElement.dataset.theme = eff;
    document.documentElement.dataset.themeMode = mode;
    try {
        if (persist) localStorage.setItem(THEME_KEY, mode);
    }
    catch (e) { /* 存储受限只影响回访记忆。 */ }
    const browserColor = (getComputedStyle(document.documentElement).getPropertyValue("--paper") || "").trim()
        || (eff === "dark" ? "#121828" : "#f2f5fc");
    /* 两个带系统 media 的标签都写实际主题色，手动选择主题也能更新浏览器外观。 */
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute("content", browserColor));
    return { mode, effective: eff } as const;
}

export function nextTheme(mode: ThemeMode): ThemeMode {
    return mode === "dark" ? "light" : mode === "light" ? "system" : "dark";
}

export function themeLabel(mode: ThemeMode, effective: string) {
  const name = mode === 'dark' ? '暗色' : mode === 'light' ? '亮色' : '跟随系统';
  const next = { dark: "暗色", light: "亮色", system: "跟随系统" }[nextTheme(mode)];
  const current = mode === 'system' ? `${name}（当前${effective === 'dark' ? '暗色' : '亮色'}）` : name;
  return `当前主题：${current}；点击切换为${next}`;
}
