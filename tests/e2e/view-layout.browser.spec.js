"use strict";
const { test, expect } = require("@playwright/test");
const { waitForApp, waitForData } = require("./helpers");

const sharedQuery = "?budget=any&tool=claude&task=hard&rscope=credits&cmp=plan-0159%3Bplan-0002&cmodel=%E6%99%BA%E8%B0%B1+BigModel%7CGLM-5.3";

for (const width of [375, 1280]) {
  for (const [chart, section] of [["chartRank", "rank"], ["chartApi", "s4"]]) {
    test(`${width}px ${chart} 悬浮后切换模型评测和关注，页脚后不残留滚动空白`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/" + sharedQuery + "#" + section);
      await waitForApp(page);
      await page.locator("#cmpCloseBtn").click();
      await page.waitForFunction(id => !!window["echarts"]?.getInstanceByDom(document.getElementById(id)), chart);
      await page.evaluate(id => window["echarts"].getInstanceByDom(document.getElementById(id)).dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex: 0 }), chart);
      await expect.poll(() => page.locator('div[style*="z-index: 2000"]').count()).toBeGreaterThan(0);

      for (const [view, data] of [["benchmarks", "benchmark"], ["updates", "maintenance"]]) {
        await page.locator(`[data-site-view="${view}"]`).click();
        if (view === "updates") await page.locator('[data-news-tab="updates"]').click();
        await waitForData(page, /** @type {"benchmark" | "maintenance"} */ (data));
        await expect(page.locator(`#${view}`)).toBeVisible();
        await expect.poll(() => page.evaluate(() => {
          const footerBottom = document.querySelector("footer").getBoundingClientRect().bottom + window.scrollY;
          return document.documentElement.scrollHeight - Math.max(window.innerHeight, footerBottom);
        })).toBeLessThanOrEqual(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
      }
    });
  }
}

for (const width of [375, 1280]) {
  test(`${width}px 我的关注先展示关注内容，核查统计按需展开`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/#updates");
    await waitForApp(page);
    await waitForData(page, "maintenance");

    await expect(page.locator("#followedPlans")).toBeVisible();
    await expect(page.locator("#maintenanceSummary")).toBeHidden();
    await expect(page.locator("#downloadPublicDataBtn")).toBeHidden();
    expect(await page.locator("#updates").evaluate((section) => {
      const followed = section.querySelector("#followedPlans");
      const snapshot = section.querySelector("#maintenanceSnapshot");
      return Boolean(followed.compareDocumentPosition(snapshot) & Node.DOCUMENT_POSITION_FOLLOWING);
    })).toBe(true);
    expect(await page.locator("#followedPlans").evaluate((el) => el.getBoundingClientRect().top)).toBeLessThan(650);

    await page.locator("#maintenanceSnapshot > summary").click();
    await expect(page.locator("#maintenanceSummary")).toBeVisible();
    await expect(page.locator("#downloadPublicDataBtn")).toBeVisible();

    const choose = page.locator('#followedPlans a[href="#quick"]');
    await expect(choose).toBeVisible();
    await choose.click();
    await expect(page.locator("#quick")).toBeVisible();
    await expect(page.locator('[data-site-view="compare"]')).toHaveAttribute("aria-current", "page");
  });
}

for (const width of [375, 1440]) {
  for (const [hash, nav] of [["table", "#exploreTabs"], ["dynamics", "#newsTabs"]]) {
    test(`${width}px 冷启动 #${hash} 的子导航可直接点击`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await page.goto("/#" + hash);
      await waitForApp(page);
      await page.evaluate(() => document.fonts.ready);
      const tabs = page.locator(nav + " button");
      // DOM 可见或 Playwright 自动滚动成功，都不能证明初始位置没有被顶栏挡住。
      const hit = await tabs.evaluateAll(items => items.every(item => {
        const rect = item.getBoundingClientRect();
        return item.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
      }));
      expect(hit).toBe(true);
    });
  }
}

for (const width of [768, 1440]) {
  test(`${width}px 首选与按量卡的报价、操作对齐，展开核查不推走另一侧操作`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/#quick");
    await waitForApp(page);
    await page.evaluate(() => document.fonts.ready);
    const pair = page.locator(".quick-card.is-primary, .quick-card-api");
    await expect(pair).toHaveCount(2);
    const positions = () => pair.evaluateAll(cards => cards.map(card =>
      [".qc-plan", ".qc-body", ".qc-actions", ".qc-source"].map(selector =>
        card.querySelector(selector).getBoundingClientRect().top + window.scrollY)));
    const [plan, api] = await positions();
    for (let i = 0; i < plan.length; i++) expect(Math.abs(plan[i] - api[i])).toBeLessThanOrEqual(1);
    await page.locator(".quick-card.is-primary .qc-details > summary").click();
    await expect(page.locator(".quick-card.is-primary .qc-sub")).toBeVisible();
    const [, expanded] = await positions();
    expect(Math.abs(expanded[2] - api[2])).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("375px 首页提交后无需滚动即可读到推荐档位、实付与选择理由", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await waitForApp(page);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("#quick")).toBeHidden();
  await page.getByRole("button", { name: "直接选预算和工具" }).click();
  const submit = page.getByRole("button", { name: "查看推荐" });
  await expect(submit).toBeInViewport({ ratio: 1 });
  await submit.click();
  await expect(page).toHaveURL(/#match$/);
  const first = page.locator("#quickGrid > .quick-card").first();
  for (const selector of [".qc-plan", ".qc-value", ".qc-payment-summary", ".qc-reasons li"]) {
    const item = first.locator(selector).first();
    await expect(item).toBeVisible();
    expect(await item.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return scrollY === 0 && rect.top >= 0 && rect.bottom <= innerHeight;
    })).toBe(true);
  }
  await first.locator(".qc-specs summary").click();
  await expect(first.locator(".qc-kpi-label").first()).toBeVisible();
  expect(await first.locator(".qc-kpi-label").first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
  await page.getByRole("link", { name: "更多筛选" }).click();
  const conditions = page.locator("#pickerMoreSummary");
  await conditions.click();
  await page.getByLabel("付款方式", {exact:true}).selectOption("Y");
  await conditions.click();
  const annual = page.locator(".quick-card.is-primary");
  await expect(annual.locator(".qc-value")).toContainText("首年一次付清");
  const payment = annual.locator(".qc-body > .qc-payment-summary");
  await expect(payment).toContainText(/折合.*\/月.*续费.*\/年/);
  await expect(payment).toBeInViewport({ratio:1});
  await expect(annual.locator(".qc-reasons li")).toBeInViewport({ratio:1});
});
