"use strict";
const { test, expect } = require("@playwright/test");
const { waitForApp, waitForData } = require("./helpers");

/** Contrast against the rendered ancestor backgrounds, including transparent row highlights.
 * @param {import("@playwright/test").Locator} locator */
async function textContrast(locator) {
  return locator.evaluateAll(elements => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is required to resolve CSS colors");
    const rgba = color => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const data = context.getImageData(0, 0, 1, 1).data;
      return [data[0], data[1], data[2], data[3] / 255];
    };
    const blend = (foreground, background) => foreground.slice(0, 3).map((value, index) => value * foreground[3] + background[index] * (1 - foreground[3]));
    const luminance = color => color.map(value => {
      const channel = value / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    return elements.map(element => {
      const ancestors = [];
      for (let current = element; current; current = current.parentElement) ancestors.push(current);
      let background = [255, 255, 255];
      for (const ancestor of ancestors.reverse()) background = blend(rgba(getComputedStyle(ancestor).backgroundColor), background);
      const foreground = blend(rgba(getComputedStyle(element).color), background);
      const front = luminance(foreground), back = luminance(background);
      return { text: element.textContent.trim().slice(0, 60), ratio: (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05) };
    });
  });
}

test("首页和专题共用靛蓝图标，浏览器顶栏随手动主题跨页切换", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  const checkTheme = async (theme, paper) => {
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const metas = page.locator('meta[name="theme-color"]');
    await expect.poll(() => metas.evaluateAll(nodes => nodes.map(node => node.getAttribute("content")?.toLowerCase()))).toEqual([paper, paper]);
    // 跨页时内联脚本先恢复主题，外链样式表可能还没加载完。
    await expect.poll(() => page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--paper").trim().toLowerCase()
    )).toBe(paper);
    await expect(page.locator('link[rel="icon"]')).toHaveJSProperty("href", new URL("/img/favicon.svg", page.url()).href);
  };
  await page.goto("/");
  await waitForApp(page);
  await checkTheme("light", "#f2f5fc");
  const icon = await page.request.get("/img/favicon.svg");
  expect(icon.ok()).toBe(true);
  expect(await icon.text()).toMatch(/#3454bc[\s\S]*#a7beff/i);
  await page.locator("#themeBtn").click();
  await checkTheme("dark", "#121828");
  await page.getByRole("link", { name: "我的订阅与消费体检" }).click();
  await expect(page).toHaveURL(/\/subscriptions\/$/);
  await checkTheme("dark", "#121828");
  await page.locator("#themeBtn").click();
  await checkTheme("light", "#f2f5fc");
});

for (const colorScheme of /** @type {("light"|"dark")[]} */ (["light", "dark"])) {
  test(`${colorScheme} 首选和按量卡使用同一主题，报价与月费图的订阅颜色一致`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/#quick");
    await waitForApp(page);
    const primary = page.locator("#quickGrid .quick-card").filter({ has: page.locator("[data-picker-default]") });
    const api = page.locator(".quick-card-api");
    await expect(primary).toHaveCSS("color-scheme", colorScheme);
    await expect(primary).toHaveCSS("background-color", await api.evaluate(el => getComputedStyle(el).backgroundColor));
    const price = await primary.locator(".qc-value em").evaluate(el => getComputedStyle(el).color);
    const light = colorScheme === "light";
    expect(price).toBe(light ? "rgb(52, 84, 188)" : "rgb(167, 190, 255)");
    const bar = label => api.locator(".bill-row").filter({ hasText: label }).locator(".bill-track span");
    await expect(bar("首选月均")).toHaveCSS("background-color", price);
    await expect(bar("按量 API")).toHaveCSS("background-color", light ? "rgb(8, 119, 114)" : "rgb(96, 211, 195)");
    const content = primary.locator(".qc-title-label strong, .qc-plan, .qc-value em, .qc-body > .qc-payment-summary, .qc-reasons, .qc-kpi-label, .qc-source span");
    expect((await textContrast(content)).filter(result => result.ratio < 4.5)).toEqual([]);
  });

  test(`${colorScheme} 推荐主动作在普通和悬停状态保持实心、高对比，与次要动作区分`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/#quick");
    await waitForApp(page);
    const primary = page.locator("#quickGrid > .quick-card .qc-primary").first();
    const secondary = page.locator("#quickGrid > .quick-card [data-view-plan]").first();
    for (const hover of [false, true]) {
      if (hover) await primary.hover();
      expect(await primary.evaluate(element => getComputedStyle(element).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
      expect((await textContrast(primary))[0].ratio).toBeGreaterThanOrEqual(4.5);
      await expect(primary).toHaveCSS("text-decoration-line", "none");
    }
    expect(await secondary.evaluate(element => getComputedStyle(element).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
    await primary.click();
    await page.mouse.move(0, 0);
    await expect(primary).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => (await textContrast(primary))[0].ratio).toBeGreaterThanOrEqual(4.5);
    await secondary.focus();
    await page.keyboard.press("Shift+Tab");
    await expect(primary).toBeFocused();
    expect((await textContrast(primary))[0].ratio).toBeGreaterThanOrEqual(4.5);
    await page.keyboard.press("Space");
    await expect(primary).toHaveAttribute("aria-pressed", "false");
    await expect.poll(async () => (await textContrast(primary))[0].ratio).toBeGreaterThanOrEqual(4.5);
  });

  test(`${colorScheme} 筛选按钮、表头与工具标签文字达到普通文本对比度`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/#quick");
    await waitForApp(page);
    await page.locator("#pickerMoreSummary").click();
    const controls = page.locator(".picker select, .picker-field label, .picker-summary");
    expect(await controls.count()).toBeGreaterThanOrEqual(11);
    const failed = (await textContrast(controls)).filter(result => result.ratio < 4.5);
    expect(failed).toEqual([]);
    await page.locator('.primary-nav [data-site-view="calculator"]').click();
    await page.getByRole("button", { name: "日常开发", exact: true }).click();
    await page.getByRole("button", { name: "典型情景", exact: true }).click();
    const choices = page.locator(".cost-choices [aria-pressed=true]");
    await expect(choices).toHaveCount(2);
    expect((await textContrast(choices)).filter(result => result.ratio < 4.5)).toEqual([]);
    await page.locator('.primary-nav [data-site-view="benchmarks"]').click();
    await waitForData(page, "benchmark");
    const headings = page.locator("#publicBenchmarkTable thead th");
    expect(await headings.count()).toBeGreaterThan(0);
    expect((await textContrast(headings)).filter(result => result.ratio < 4.5)).toEqual([]);
  });

  test(`${colorScheme} 正文来源链接持续带下划线，导航按钮保留控件外观`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await waitForApp(page);
    const links = page.locator(".footer-mirror a");
    expect(await links.count()).toBeGreaterThanOrEqual(2);
    for (const link of await links.all()) await expect(link).toHaveCSS("text-decoration-line", /underline/);
    await expect(page.locator(".primary-nav a").first()).toHaveCSS("text-decoration-line", "none");
    await expect(page.locator(".brand")).toHaveCSS("text-decoration-line", "none");
  });
}

for (const width of [375, 1280]) {
  test(`${width}px 推荐、用量与分享的键盘顺序和屏幕阅读顺序一致`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/#quick");
    await waitForApp(page);
    const order = await page.evaluate(() => {
      const ids = ["picker", "quickGrid", "checkWorkloadBtn", "shareResultsBtn", "pickerRules"];
      return ids.map(id => document.getElementById(id).getBoundingClientRect().top + scrollY);
    });
    expect(order).toEqual([...order].sort((a, b) => a - b));
    await page.locator("#checkWorkloadBtn").focus();
    await page.keyboard.press("Tab");
    await expect(page.locator("#shareResultsBtn")).toBeFocused();
  });

  test(`${width}px 每个主视图拥有唯一可见一级标题，辅助标题样式与章节一致`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await waitForApp(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("选个适合你的 AI 编程套餐");
    await page.getByRole("link", { name: "价格与额度", exact: true }).click();
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("个人订阅价格全景");
    const size = await heading.evaluate(element => getComputedStyle(element).fontSize);
    for (const id of ["free", "table", "metrics", "s2", "s4"]) {
      await page.locator(`[data-explore-tab="${id}"]`).click();
      await expect(heading).toHaveCount(1);
      await expect(page.locator(`#${id === "metrics" ? "rank" : id}`).getByRole("heading", { level: 1 })).toBeVisible();
    }
    for (const [id, targetId, title] of [["calculator", "calculator", "用量算账"], ["benchmarks", "benchmarks", "模型公开评测"], ["updates", "dynamics", "每日精选与官方动态"], ["sources", "sources", "数据来源与说明"], ["contribute", "contribute", "帮助补全与纠错"]]) {
      await page.locator(`[data-site-view="${id}"]`).click();
      if (id === "benchmarks") await waitForData(page, "benchmark");
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
      await expect(page.locator(`#${targetId} .section-head h1`)).toHaveCSS("font-size", size);
    }
  });
}

test("辅助视图回到顶部后聚焦一级标题，计算器的额度标题不跳级", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 600 });
  await page.goto("/");
  await waitForApp(page);
  for (const [view, targetId] of [["benchmarks", "benchmarks"], ["updates", "dynamics"], ["sources", "sources"], ["contribute", "contribute"]]) {
    await page.locator(`[data-site-view="${view}"]`).click();
    await page.locator(`#${targetId}`).evaluate(section => { /** @type {HTMLElement} */ (section).style.minHeight = "1800px"; });
    await page.evaluate(() => window.scrollTo({ top: 800, behavior: "instant" }));
    await expect(page.locator("#toTop")).toBeVisible();
    await page.locator("#toTop").click();
    await expect(page.locator(`#${targetId} .section-head h1`)).toBeFocused();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  }
  await page.locator('.primary-nav [data-site-view="calculator"]').click();
  await expect(page.locator(".usage-coverage h3")).toBeVisible();
  await expect(page.locator(".usage-coverage h3")).toHaveCSS("font-size", "14px");
});
