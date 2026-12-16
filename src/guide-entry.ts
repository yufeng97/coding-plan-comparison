import "./styles/guides.css";
import { watchSiteVersion } from "@browser/site-update";
import { nextTheme, readThemeMode, setPageTheme, themeLabel } from "./browser/theme-preference";

// 预渲染的专题只激活主题控件，不加载主应用或图表。
const button = document.querySelector<HTMLButtonElement>("#themeBtn");
if (button) {
  let mode = readThemeMode();
  const refresh = (persist = false) => {
    const { effective } = setPageTheme(mode, persist);
    button.title = themeLabel(mode, effective);
    button.setAttribute("aria-label", button.title);
  };
  const restore = () => { mode = readThemeMode(); refresh(); };
  refresh();
  button.hidden = false;
  button.addEventListener("click", () => { mode = nextTheme(mode); refresh(true); });
  window.addEventListener("pageshow", restore);
  window.addEventListener("storage", event => {
    if (event.key === "cp-theme" || event.key === null) restore();
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => refresh());
}

watchSiteVersion();
document.documentElement.classList.remove("js-pending", "has-query");
const search = document.querySelector<HTMLInputElement>("#guideQuery");
if (search) {
  const group = document.querySelector<HTMLSelectElement>("#guideGroup")!;
  const categories = document.getElementById("guideCategories")!;
  const count = document.querySelector<HTMLElement>("#guideCount")!;
  const normalize = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[\s._-]/g, "");
  const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-guide-group]"), section => ({
    section,
    rows: Array.from(section.querySelectorAll("li"), li => ({li, key: normalize(li.textContent + " " + li.dataset.keywords)})),
  }));
  function apply(query: HTMLInputElement, update: boolean) {
    const words = query.value.trim().split(/\s+/).map(normalize).filter(Boolean);
    const filtering = !!group.value || !!words.length;
    categories.hidden = filtering;
    document.getElementById("featuredGuides")!.hidden = filtering;
    let total = 0;
    for (const {section, rows} of sections) {
      const include = !group.value || group.value === section.dataset.guideGroup;
      const before = total;
      for (const {li, key} of rows) {
        li.hidden = !include || !words.every(word => key.includes(word));
        if (!li.hidden) total++;
      }
      // 首次浏览按类别进入。HTML 默认包含全部链接，脚本不可用时仍能逐项查阅。
      section.hidden = !filtering || before === total;
    }
    count.textContent = !filtering ? "按类别浏览 " + total + " 个条目" : total ? "找到 " + total + " 个条目" : "没有匹配结果。请尝试型号、厂商或工具的简称，或清除类别限制。";
    if (update) {
      const params = new URLSearchParams();
      if (query.value.trim()) params.set("find", query.value.trim());
      if (group.value) params.set("group", group.value);
      try { history.replaceState(null, "", location.pathname + (params.size ? "#" + params : "")); } catch { /* 仍可搜索 */ }
    }
  }
  const restore = () => {
    const params = new URLSearchParams(location.hash.slice(1));
    search.value = (params.get("find") || "").slice(0, 100);
    group.value = params.get("group") || "";
    apply(search, false);
  };
  window.addEventListener("hashchange", restore);
  window.addEventListener("pageshow", restore);
  search.addEventListener("input", () => apply(search, true));
  group.addEventListener("change", () => apply(search, true));
  for (const button of categories.querySelectorAll<HTMLButtonElement>("button[data-category]")) {
    button.addEventListener("click", () => {
      group.value = button.dataset.category!;
      apply(search, true);
      group.focus();
    });
  }
  document.getElementById("resetGuide")!.addEventListener("click", () => {
    group.value = search.value = "";
    apply(search, true);
    search.focus();
  });
  if (!search.value && !group.value) restore();
  else apply(search, true);
}

const desk = document.getElementById("subscriptionsApp");
if (desk) {
  Promise.all([import("vue"), import("./sections/subscriptions/SubscriptionDesk.vue")])
    .then(([{ createApp }, { default: Desk }]) => createApp(Desk, { notices: JSON.parse(desk.dataset.notices || "{}"), through: desk.dataset.through }).mount(desk))
    .catch(() => { desk.textContent = "账单组件加载失败，请刷新重试。本机数据未删除。"; });
}

const historyWindow = document.getElementById("historyWindow");
if (historyWindow) {
  const status = document.getElementById("historyStatus")!;
  const buttons = Array.from(historyWindow.querySelectorAll("button"));
  const events = Array.from(document.querySelectorAll<HTMLElement>("[data-age]"));
  for (const button of buttons) button.addEventListener("click", () => {
    for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
    const days = Number(button.dataset.window);
    let visible = 0;
    for (const event of events) {
      event.hidden = !!days && Number(event.dataset.age) >= days;
      if (!event.hidden) visible++;
    }
    status.textContent = visible ? "共 " + visible + " 条记录" : "这段时间没有已确认的记录。";
  });
  historyWindow.hidden = false;
}
