const { test, expect } = require("@playwright/test");
const { waitForApp } = require("./helpers");

test("第一方与开源工具可直达和分享，跨章节回退后保留所选工具", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/?tool=kimi&budget=200#quick");
  await waitForApp(page);
  const tool = page.locator("#pickerTool");
  const main = page.locator("#quickGrid .quick-card.is-primary .qc-plan").first();
  await expect(main).toContainText("Kimi Code Plan");
  await page.locator("#pickerMoreSummary").click();
  await expect(tool).toHaveValue("kimi");
  await expect(page.locator("#pickerToolHint")).toContainText("T3 Code");
  await tool.selectOption("minimax");
  await expect(main).toContainText("M Plan");
  await page.locator("#tierGuideSummary").click();
  await expect(page.locator("#tierGuideVendor")).toHaveValue("MiniMax");
  await page.selectOption("#tierGuideVendor", "月之暗面 Kimi");
  await page.selectOption("#tierGuidePlan", "plan-0162");
  await expect(page.locator(".tier-guide-reasons")).toContainText("K3.1 Pro");
  await expect(main).toContainText("M Plan");
  await page.getByRole("button", { name: "回到当前首选" }).click();
  await expect(page.locator("#tierGuideVendor")).toHaveValue("MiniMax");
  await tool.selectOption("pi");
  await expect(page).toHaveURL(/tool=pi\b/);
  await page.reload();
  await waitForApp(page);
  await expect(page.locator("#pickerMoreSummary")).toContainText("Pi · 月付");
  await page.getByRole("link", { name: "价格与额度", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("个人订阅价格全景");
  await page.goBack();
  await expect(tool).toHaveValue("pi");
  await page.goForward();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("个人订阅价格全景");
  await page.goBack();
  await expect(page.locator("#pickerMoreSummary")).toContainText("Pi · 月付");
});

test("mobile picker can look up Anthropic, Ultrafast, Google and xAI without changing the active filters", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/?budget=200&region=cn&tool=codex&task=hard#quick");
  const original = page.url();
  const guide = page.locator("#quick details").filter({ has: page.getByText("按厂商查看选档建议", { exact: true }) });
  await guide.locator("summary").focus();
  await page.keyboard.press("Enter");
  const vendor = guide.getByLabel("厂商", { exact: true });
  const plan = guide.getByLabel("套餐", { exact: true });
  await vendor.selectOption("OpenAI");
  await plan.selectOption("plan-0013");
  const decision = guide.locator('.tier-guide-panel');
  await expect(decision).toContainText("$300");
  await expect(decision).toContainText("订阅额度按标准模式的 8 倍消耗");
  await expect(decision).toContainText("高于当前月预算");
  await vendor.selectOption({ label: "Anthropic" });
  await plan.selectOption("plan-0007");
  await expect(decision).toContainText("年付折月");
  await expect(decision).toContainText("审计日志");
  await vendor.selectOption("Google");
  await plan.selectOption("plan-0246");
  await expect(decision).toContainText("2 TB");
  await vendor.selectOption("xAI");
  await plan.selectOption("plan-0215");
  await expect(decision).toContainText("第三方模型");
  await expect(decision.locator("dd")).toHaveCount(3);
  expect(page.url()).toBe(original);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const width of [375, 1280]) {
  test(`${width}px 厂商建议的价格紧邻套餐，金额与单位不拆行`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/?region=all#quick");
    const entry = page.locator("#tierGuideSummary");
    await expect(entry).toBeInViewport();
    await page.evaluate(() => document.fonts.ready);
    const before = await entry.boundingBox();
    expect(before.y).toBeLessThan((await page.locator("#quickGrid").boundingBox()).y);
    await entry.click();
    await page.selectOption("#tierGuideVendor", "OpenAI");
    // 展开后原点击位置仍在同一个摘要上，可再次点击收起。
    expect(await entry.evaluate((el, box) => el.contains(document.elementFromPoint(
      box.x + box.width / 2, box.y + box.height / 2,
    )), before)).toBe(true);
    const plan = page.locator("#tierGuidePlan");
    const price = page.locator(".tier-guide-price");
    await plan.selectOption("plan-0013");
    await expect(price).toHaveText("$500/月");
    if (width === 375) {
      await page.setViewportSize({ width: 320, height: 900 });
      await page.selectOption("#tierGuideVendor", "Anthropic");
      await plan.selectOption("plan-0007");
      await expect(price).toHaveText("$20/席位/月");
      await expect(page.locator(".tier-guide-notes")).toContainText("年付折月");
      expect((await plan.boundingBox()).width).toBeGreaterThan(100);
    }
    const [selectBox, priceBox] = await Promise.all([plan.boundingBox(), price.boundingBox()]);
    expect(priceBox.x - selectBox.x - selectBox.width).toBeGreaterThanOrEqual(0);
    expect(priceBox.x - selectBox.x - selectBox.width).toBeLessThanOrEqual(12);
    expect(Math.abs(selectBox.y + selectBox.height / 2 - priceBox.y - priceBox.height / 2)).toBeLessThan(2);
    expect(priceBox.x + priceBox.width).toBeLessThanOrEqual(page.viewportSize().width);
  });

  test(`${width}px Claude Code native reference follows budget while compatible main stays domestic`, async ({ page }) => {
    await page.setViewportSize({ width, height:900 });
    await page.goto("/?budget=any&region=cn&tool=claude&task=hard&proto=deepswe-v1-1");
    const main = page.locator("#quickGrid > .quick-card").first();
    await expect(page.locator("#pickerBudget")).toBeVisible();
    await expect(main.locator(".qc-plan")).toContainText("GLM Coding V3 Max");
    const own = page.locator('#quickGrid > .quick-card:has([data-plan-id="plan-0004"])');
    await expect(own.locator(".qc-title-label")).toContainText("工具原生官方");
    await expect(own.locator(".qc-value")).toContainText("$200");
    await expect(own.locator(".qc-plan")).toContainText(/Ultra.*Max 20x/i);
    await expect(own.locator(".qc-conditions")).toContainText(/不在当前地区筛选内/);
    await expect(own.locator(".qc-tiers")).toBeHidden();
    await own.locator(".qc-details > summary").click();
    await expect(own.locator(".qc-tiers")).toBeVisible();
    await expect(own.locator(".qc-tiers tbody tr")).toHaveCount(3);
    await expect(own.locator(".qc-tiers tr.is-current")).toContainText(/10\s*[×x倍]/i);
    await expect(own.locator(".qc-tiers tr.is-current")).toContainText("周");
    await expect(own.locator(".qc-tiers tr.is-current")).toContainText("当前参考");
    for (const element of [main.locator(".qc-reasons"), own.locator(".qc-reasons"), own.locator(".qc-tiers")]) {
      const bounds = await element.boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      expect(await element.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const budget = page.locator("#pickerBudget");
    await budget.selectOption("500");
    const affordable = page.locator('#quickGrid > .quick-card:has([data-plan-id="plan-0002"])');
    await expect(affordable.locator(".qc-value")).toContainText("$20");
    await expect(affordable.locator(".qc-conditions")).toContainText(/不在当前地区筛选内/);
    await expect(affordable.locator(".qc-title-label")).toContainText("工具原生官方");
    await expect(page.locator('#quickGrid > .quick-card:has([data-plan-id="plan-0004"])')).toHaveCount(0);
    await expect(page).toHaveURL((url) => url.searchParams.get("budget") === "500"
      && url.searchParams.get("tool") === "claude" && (url.searchParams.get("region") || "cn") === "cn");
    await expect(page.locator("#pickerRegion")).toHaveValue("cn");
    await page.reload();
    await expect(page.locator('#quickGrid > .quick-card:has([data-plan-id="plan-0002"]) .qc-value')).toContainText("$20");
  });

  test(`${width}px picker decisions precede optional evidence and Cursor explains metered complex tasks`, async ({ page }) => {
    await page.setViewportSize({ width, height:900 });
    await page.goto("/?budget=200&region=cn&tool=cursor&task=hard");
    /* Cursor 的自家订阅现为 X Subscription；复杂任务参考选能按量用第三方旗舰的 Premium。 */
    const own = page.locator('#quickGrid > .quick-card:has([data-plan-id="plan-0215"])');
    const reasons = own.locator(".qc-reasons li, .qc-more-reasons li");
    await expect(reasons.filter({ hasText: "复杂任务模型在按量池" })).toBeVisible();
    await expect(reasons.filter({ hasText: "没有匹配" })).toHaveCount(0);
    await expect(own.locator(".qc-actions")).toBeVisible();
    await expect(own.locator(".qc-primary")).toBeVisible();
    const payment = own.locator(".qc-payment-summary:not(details *)");
    await expect(payment).toBeVisible();
    await expect(payment).toContainText("首次 $30");
    await expect(payment).not.toContainText("12 个月");
    await expect(own.locator(".qc-details .qc-payment-summary")).toBeHidden();
    await own.locator(".qc-details > summary").click();
    await expect(own.locator(".qc-details .qc-payment-summary")).toBeVisible();
    await expect(own.locator(".qc-details .qc-payment-summary")).toContainText("12 个月");
    const bounds = await payment.boundingBox();
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

for (const width of [375, 720]) {
  test(`${width}px table comparison and watch actions have consistent touch targets`, async ({ page }) => {
    await page.setViewportSize({ width, height:900 });
    await page.goto("/#table");
    const row = page.locator("#tableBody tr").first();
    await row.scrollIntoViewIfNeeded();
    for (const button of [row.locator(".cmp-add"), row.locator(".watch-plan")]) {
      expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(40);
    }
  });
}
