"use strict";

const { test, expect } = require("@playwright/test");
const { waitForApp } = require("./helpers");

test.use({ viewport: { width: 375, height: 812 } });

test("自填预算只在确认时更新，分享、预设、默认试算和手改金额各自保留", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      writeText: async text => { document.documentElement.dataset.copied = text; },
    } });
  });
  await page.goto("/#quick");
  await waitForApp(page);
  const start = page.getByRole("button", { name: "自填预算" });
  await start.click();
  const input = page.getByRole("textbox", { name: "每月预算" });
  await expect(input).toBeFocused();
  await input.fill("-1");
  await input.press("Enter");
  expect(await input.evaluate(el => el instanceof HTMLInputElement && el.validationMessage)).toContain("整数");
  await expect(page).not.toHaveURL(/budget=/);
  await input.press("Escape");
  await expect(start).toBeFocused();
  await start.click();
  await input.fill("0150");
  await input.press("Enter");
  await expect(page).toHaveURL(/budget=150/);
  await page.reload();
  await waitForApp(page);
  const select = page.getByRole("combobox", { name: "每月预算" });
  await expect(select).toHaveValue("150");
  const name = await page.locator(".quick-card.is-primary .qc-plan").innerText();
  await page.getByRole("button", { name: "保存常用条件" }).click();
  await select.selectOption("500");
  await page.getByRole("button", { name: "恢复常用条件" }).click();
  await expect(select).toHaveValue("150");
  await page.locator("#copySummaryBtn").click();
  await expect(page.locator("html")).toHaveAttribute("data-copied", /月均预算 ≤¥150/);
  expect(await page.locator("html").getAttribute("data-copied")).toContain("主计划：" + name);
  await page.locator("#checkWorkloadBtn").click();
  await expect(page.locator("#costDefaultPlan")).toContainText(name);
  await expect(page.locator("#costBudget")).toHaveValue("150");
  await page.locator("#costBudget").fill("85");
  await page.getByRole("link", {name: "怎么选"}).click();
  await select.selectOption("100");
  await page.locator("#checkWorkloadBtn").click();
  await expect(page.locator("#costBudget")).toHaveValue("85");
});

test("对比推荐保留手选档和焦点，列满后不覆盖", async ({ page }) => {
  await page.goto("/?cmp=plan-0002");
  await waitForApp(page);
  const active = await page.locator("#quickGrid .cmp-add").evaluateAll(items => items.map(el => el.dataset.planId));
  const trigger = page.getByRole("button", { name: /连同已选对比/ });
  await trigger.click();
  const dialog = page.getByRole("dialog", {name: /并排对比/});
  await expect(dialog).toBeVisible();
  const selected = ["plan-0002", ...active];
  expect(await dialog.locator(".cmp-remove").evaluateAll(items => items.map(el => el.dataset.planId))).toEqual(selected);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.locator("#pickerBudget").selectOption("100");
  await expect(trigger).toBeHidden();
  expect(new URL(page.url()).searchParams.get("cmp")).toBe(selected.join(";"));
  await page.reload();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".cmp-remove")).toHaveCount(selected.length);
});

test("按厂商与工具筛选时不会自动加入仅供参考的原生订阅", async ({ page }) => {
  await page.goto("/?tool=claude&region=cn&proto=deepswe-v1-1&budget=any");
  await waitForApp(page);
  const reference = page.locator("#quickGrid .quick-card").filter({has:page.locator(".qc-title-label strong", {hasText:"仅供参考"})}).locator(".cmp-add");
  await expect(reference.first()).toBeVisible();
  const excluded = await reference.evaluateAll(items => items.map(el => el.dataset.planId));
  await page.getByRole("button", { name:/对比推荐/ }).click();
  await expect(page.locator("#cmpModal")).toBeVisible();
  for (const id of excluded) expect(new URL(page.url()).searchParams.get("cmp").split(";")).not.toContain(id);
});

test("搜索入口直达型号，目录可以按类别展开，返回后保留关键词", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await waitForApp(page);
  const search = page.getByRole("searchbox", {name:"搜索套餐、工具或模型"});
  await search.fill("GLM 5.3");
  await search.press("Enter");
  await expect(page.locator("#guideQuery")).toHaveValue("GLM 5.3");
  await page.getByRole("link", { name:"GLM-5.3 在哪里能用？" }).click();
  const guide = page.url();
  await page.goBack();
  await expect(page.locator("#guideQuery")).toHaveValue("GLM 5.3");
  await page.goForward();
  await expect(page).toHaveURL(guide);
  await page.goBack();
  await expect(page.locator("#guideQuery")).toHaveValue("GLM 5.3");
  await page.getByRole("button", { name:"清除搜索" }).click();
  await expect(page.locator("[data-guide-group]:visible")).toHaveCount(0);
  await page.getByRole("button", { name:/^厂商 / }).click();
  await expect(page.getByLabel("搜索类别")).toHaveValue("厂商");
  await expect(page.locator('[data-guide-group="厂商"]')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("搜索类别")).toHaveValue("厂商");
});

test("首屏最低价与评测结果可直达明细，搜索不会把原名次重排为第一", async ({ page }) => {
  await page.goto("/#s1");
  await waitForApp(page);
  const lowest = page.locator(".price-preview button");
  await expect(lowest).toBeInViewport();
  await page.locator("#chartSearch").fill("OpenAI Plus");
  await expect(lowest).toContainText("OpenAI");
  const plan = (await lowest.innerText()).replace(" →","");
  await lowest.click();
  await expect(page.locator("#planDetailsTitle")).toHaveText(plan);
  await page.keyboard.press("Escape");
  await page.getByRole("link", {name:"模型评测"}).click();
  const preview = page.locator(".benchmark-preview");
  await expect(preview).toBeInViewport();
  await page.locator("#publicBenchmarkFamily").selectOption("cursorbench");
  await page.locator("#publicBenchmarkSelect").selectOption("cursorbench-4-1");
  const row = page.locator("#publicBenchmarkBody tr").nth(2);
  const model = await row.locator("th strong").innerText();
  const rank = await row.locator("td").first().innerText();
  await page.locator("#publicModelSearch").fill(model);
  await expect(preview).toContainText("匹配结果中最高分");
  await expect(preview).toContainText(model);
  await expect(preview).toContainText("第 " + rank.trim() + " 名");
  await preview.getByRole("button").click();
  await expect(page.locator("#publicBenchmarkWrap")).toBeFocused();
  await expect(page.locator("#publicBenchmarkBody tr").first()).toBeInViewport();
});

test("动态搜索支持大小写、空格和无结果清除，回首页后最新预览仍有效", async ({ page }) => {
  await page.goto("/#dynamics");
  await waitForApp(page);
  const search = page.getByRole("searchbox", {name:"搜索已发布动态"});
  await search.fill("MEta contriButor");
  await expect(page.locator("#matchedNews")).toContainText("Contributor");
  await search.fill("no-such-announcement-999");
  await expect(page.getByText(/试试厂商名/)).toBeVisible();
  await page.getByRole("button",{name:"清除搜索"}).click();
  await expect(search).toBeFocused();
  await search.fill("zzz");
  await page.getByRole("link",{name:"怎么选"}).click();
  await page.getByRole("link",{name:/最新动态/}).click();
  await expect(search).toHaveValue("");
  await expect(page.locator("#dynamicsList li").first()).toBeVisible();
});
