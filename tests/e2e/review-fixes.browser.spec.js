"use strict";
const { test, expect } = require("@playwright/test");
const { catalog, chartOf, goToSection } = require("./helpers");

for (const width of [701, 750, 767, 768, 1280]) {
  test(`${width}px 数据表详细字段始终有可见入口`, async ({ page }) => {
    await page.setViewportSize({ width, height:900 });
    await page.goto("/?q=OpenAI%20Plus#table");
    const fields = page.locator("#tableBody tr").first().locator("td.col-opt");
    await expect(fields).toHaveCount(3);
    const toggle = page.locator("#tableColsToggle");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    for (const field of await fields.all()) await expect(field).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    for (const field of await fields.all()) await expect(field).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    for (const field of await fields.all()) await expect(field).toBeHidden();
  });
}

test("价格表与价格图都支持多词和产品别名，并保留分享搜索词", async ({ page }) => {
  await page.goto("/#table");
  await page.locator("#searchInput").fill("Plus OpenAI");
  await expect(page.locator('#tableBody .cmp-add[data-plan-id="plan-0010"]')).toBeVisible();
  await page.locator("#searchInput").fill("克劳德 Pro");
  await expect(page.locator('#tableBody .cmp-add[data-plan-id="plan-0002"]')).toBeVisible();
  await page.locator('[data-explore-tab="s1"]').click();
  await expect(page.locator("#chartPersonal canvas")).toHaveCount(1);
  await page.locator("#chartSearch").fill("OpenAI Plus");
  await expect(page.locator("#chartPersonalEmpty")).toBeHidden();
  await expect.poll(() => page.evaluate(`${chartOf("chartPersonal")}.getOption().series[0].data.some(row => row._p.id === 'plan-0010')`)).toBe(true);
  await expect(page).toHaveURL(/pq=OpenAI\+Plus/);
  await page.reload();
  await expect(page.locator("#chartSearch")).toHaveValue("OpenAI Plus");
  await page.locator("#chartSearch").fill(" _-./· ");
  await expect(page.locator("#chartPersonalEmpty")).toBeHidden();
});

test("降级对比窗口允许逐条键盘核对来源，收起详情不占焦点顺序", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLDialogElement.prototype,"showModal",{value:undefined,configurable:true});
    Object.defineProperty(HTMLDialogElement.prototype,"close",{value:undefined,configurable:true});
  });
  await page.goto("/?cmp=plan-0024;plan-0027#table");
  const summaries = page.locator("#cmpTable details.price-check-details summary");
  await expect(summaries).toHaveCount(2);
  await summaries.first().focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("#copyCmpMdBtn")).not.toBeFocused();
  /* 下一档可能有多个核价来源（「核价来源1」「核价来源2」）。 */
  const nextSources = summaries.last().locator("..").locator("..").getByRole("link",{ name:/^核价来源\d*/ });
  const sourceCount = await nextSources.count();
  expect(sourceCount).toBeGreaterThan(0);
  /* 原生 Tab 是否包含链接取决于平台策略；只接受按顺序经过下一档的来源，或直接到下一条核查 summary。 */
  for (let i = 0; i < sourceCount && !await summaries.last().evaluate((summary) => summary === document.activeElement); i++) {
    await expect(nextSources.nth(i)).toBeFocused();
    await page.keyboard.press("Tab");
  }
  await expect(summaries.last()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("#copyCmpMdBtn")).toBeFocused();
  await page.evaluate(() => {
    document.getElementById("cmpFeedback").innerHTML = '<details><summary>额外核查</summary><a id="closedSourceLink" href="https://example.com">证据</a></details>';
  });
  /* 收起详情里的链接不进入焦点循环：Tab 一整圈回到复制按钮，焦点始终留在窗口内 */
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => ({ id: document.activeElement?.id || "", inside: !!document.activeElement?.closest("#cmpModal") }));
    expect(focus.inside).toBe(true);
    expect(focus.id).not.toBe("closedSourceLink");
    if (focus.id === "copyCmpMdBtn") break;
  }
  await expect(page.locator("#copyCmpMdBtn")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#cmpModal")).toBeHidden();
});

test("主要导航保留五大任务入口，子标签与旧分享锚点均可达", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("navigation",{name:"主要内容"});
  await expect(main.getByRole("link")).toHaveText(["怎么选","价格与额度","用量算账","模型评测","动态与关注"]);
  await main.getByRole("link",{name:"模型评测"}).click();
  await expect(page.locator("#quick")).toBeHidden();
  await main.getByRole("link",{name:"动态与关注"}).click();
  await expect(page.locator("#dynamics")).toBeVisible();
  await page.locator('[data-news-tab="updates"]').click();
  await expect(page.locator("#updates")).toBeVisible();
  await main.getByRole("link",{name:"价格与额度"}).click();
  await page.locator('[data-explore-tab="table"]').click();
  await expect(page).toHaveURL(/#table$/);
  await expect(page.locator("#table")).toBeFocused();
  await page.goto("/#s3b");
  await expect(page.locator("#s3b")).toBeVisible();
  await expect(main.getByRole("link",{name:"价格与额度"})).toHaveAttribute("aria-current","page");
});

for (const width of [1024, 1280]) {
  test(`${width}px 默认价格表可同时看到额度和来源，展开详细字段后可以横向滚动`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/#table");
    const wrap = page.locator("#table .table-wrap");
    // content-visibility:auto 会跳过视口外表格的布局，测量前先进入真实阅读区。
    await wrap.scrollIntoViewIfNeeded();
    const measure = () => wrap.evaluate((el) => ({ client: el.clientWidth, scroll: el.scrollWidth }));
    await expect.poll(async () => { const size = await measure(); return size.client > 0 && size.scroll <= size.client + 1; }).toBe(true);
    await expect(page.locator("#planTable thead th").last()).toBeVisible();
    await page.locator("#tableColsToggle").click();
    await expect(page.locator("#planTable")).toHaveClass(/show-all-cols/);
    await wrap.scrollIntoViewIfNeeded();
    await expect.poll(async () => { const size = await measure(); return size.scroll > size.client; }).toBe(true);
  });
}

for (const width of [375, 1280]) {
  test(`${width}px 免费入口按地区与推理费用组合筛选，数量和按钮状态同步`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/#free");
    const cards = page.locator("#freeGrid .free-card");
    const total = catalog.PLANS.filter((p) => catalog.isFreeCodingEntry(p)).length;
    await expect(cards).toHaveCount(total);
    await page.locator('[data-free-region="cn"]').click();
    await page.locator('[data-free-kind="included"]').click();
    await expect(page.locator('[data-free-region="cn"]')).toHaveAttribute("aria-checked", "true");
    await expect(page.locator('[data-free-kind="included"]')).toHaveAttribute("aria-checked", "true");
    const expected = catalog.PLANS.filter((p) => catalog.isFreeCodingEntry(p) && p.region === "cn" && catalog.hasIncludedModelQuota(p)).length;
    await expect(cards).toHaveCount(expected);
    await expect(page.locator("#freeCount")).toHaveText(`显示 ${expected} / ${total} 个免费入口`);
    if (expected) await expect(cards.locator(".fc-region")).toHaveText(Array(expected).fill("国内"));
    await page.locator('[data-free-region="all"]').click();
    await page.locator('[data-free-kind="byok"]').click();
    for (const cost of await cards.locator(".fc-cost").all()) await expect(cost).toHaveText("平台免费；推理另计");
    await page.locator('[data-free-kind="all"]').click();
    await expect(cards).toHaveCount(total);
    await expect(page.locator("#freeGrid")).not.toContainText("Gemini CLI / Code Assist 个人免费版");
  });
}

for (const width of [375, 1280]) {
  test(`${width}px 推荐卡的公开编程评测留在卡内，链接进入评测标签`, async ({ page }) => {
    await page.setViewportSize({ width, height:900 });
    await page.goto("/?budget=200&region=intl&task=hard#quick");
    const card = page.locator("#quickGrid .quick-card").first();
    const bench = card.locator(".qc-bench");
    await expect(bench).toBeHidden();
    await card.locator(".qc-details > summary").click();
    await expect(bench).toBeVisible();
    await expect(bench.locator("li").first()).toContainText(/第 \d+\/\d+ 名/);
    await expect(bench).toContainText("不跨榜合成总分");
    const fits = await card.evaluate((el) => {
      const box = el.getBoundingClientRect(), inner = /** @type {HTMLElement} */ (el.querySelector(".qc-bench")).getBoundingClientRect();
      return inner.left >= box.left - 1 && inner.right <= box.right + 1 && el.scrollWidth <= el.clientWidth + 1;
    });
    expect(fits).toBe(true);
    const widths = await page.evaluate(() => ({ doc:document.documentElement.scrollWidth, viewport:window.innerWidth }));
    expect(widths.doc).toBeLessThanOrEqual(widths.viewport + 1);
    await bench.getByRole("link", { name:/查看.*评测/ }).click();
    await expect(page).toHaveURL(/#benchmarks$/);
    await expect(page.locator("#publicBenchmarkBody tr").first()).toBeVisible();
  });
}
