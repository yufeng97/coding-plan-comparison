const { test, expect } = require("@playwright/test");

test("mobile picker can look up Ultrafast, Google and xAI without changing the active filters", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/?budget=200&region=cn&tool=codex&task=hard#quick");
  const original = page.url();
  const guide = page.locator("#quick details").filter({ has: page.getByText("按厂商查看选档建议", { exact: true }) });
  await guide.locator("summary").focus();
  await page.keyboard.press("Enter");
  const vendor = guide.getByLabel("厂商", { exact: true });
  const plan = guide.getByLabel("套餐", { exact: true });
  await plan.selectOption("plan-0013");
  const decision = guide.locator('[aria-live="polite"]');
  await expect(decision).toContainText("$300");
  await expect(decision).toContainText("订阅额度按标准模式的 8 倍消耗");
  await expect(decision).toContainText("高于当前月预算");
  await vendor.selectOption("Google");
  await plan.selectOption("plan-0246");
  await expect(decision).toContainText("2 TB");
  await vendor.selectOption("xAI");
  await plan.selectOption("plan-0215");
  await expect(decision).toContainText("第三方模型");
  await expect(decision.locator("li")).toHaveCount(3);
  expect(page.url()).toBe(original);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const width of [375, 1280]) {
  test(`${width}px Claude Code native reference follows budget while compatible main stays domestic`, async ({ page }) => {
    await page.setViewportSize({ width, height:900 });
    await page.goto("/?budget=any&region=cn&tool=claude&task=hard");
    const main = page.locator("#quickGrid > .quick-card").first();
    await expect(main.locator(".qc-plan")).toContainText("GLM Coding V3 Max");
    await expect(main.locator(".qc-reasons")).toContainText("Claude Code 兼容接入");
    const own = page.locator('#quickGrid > .quick-card:has([data-plan-id="plan-0004"])');
    await expect(own.locator(".qc-title-label")).toHaveText("Anthropic 国际参考");
    await expect(own.locator(".qc-value")).toContainText("$200");
    await expect(own.locator(".qc-plan")).toContainText(/Ultra.*Max 20x/i);
    await expect(own.locator(".qc-reasons")).toContainText(/地区.*(?:不符|仅供参考)|地区外/);
    await expect(own.locator(".qc-reasons")).toContainText(/验证/);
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
    const budget = page.locator('#picker [data-pick="budget"]');
    await budget.getByRole("radio", { name:"≤ ¥500", exact:true }).click();
    const affordable = page.locator('#quickGrid > .quick-card:has([data-plan-id="plan-0002"])');
    await expect(affordable.locator(".qc-value")).toContainText("$20");
    await expect(affordable.locator(".qc-reasons")).toContainText(/预算内|符合预算/);
    await expect(affordable.locator(".qc-reasons")).toContainText(/地区.*(?:不符|仅供参考)|地区外/);
    await expect(affordable.locator(".qc-title-label")).toHaveText("Anthropic 国际参考");
    await expect(page.locator('#quickGrid > .quick-card:has([data-plan-id="plan-0004"])')).toHaveCount(0);
    await expect(page).toHaveURL((url) => url.searchParams.get("budget") === "500"
      && url.searchParams.get("tool") === "claude" && (url.searchParams.get("region") || "cn") === "cn");
    await expect(page.locator('#picker [data-pick="region"] [data-value="cn"]')).toHaveAttribute("aria-checked", "true");
    await page.reload();
    await expect(page.locator('#quickGrid > .quick-card:has([data-plan-id="plan-0002"]) .qc-value')).toContainText("$20");
  });

  test(`${width}px picker decisions precede optional evidence and Cursor explains metered complex tasks`, async ({ page }) => {
    await page.setViewportSize({ width, height:900 });
    await page.goto("/?budget=200&region=cn&tool=cursor&task=hard");
    /* Cursor 的自家订阅现为 X Subscription；复杂任务参考选能按量用第三方旗舰的 Premium。 */
    const own = page.locator('#quickGrid > .quick-card:has([data-plan-id="plan-0215"])');
    await expect(own.locator(".qc-reasons")).toContainText("复杂任务模型在按量池");
    await expect(own.locator(".qc-reasons")).not.toContainText("没有匹配");
    await expect(own.locator(".qc-bench")).toHaveCount(0);
    await expect(own.locator(".qc-actions")).toBeVisible();
    await expect(own.locator(".qc-primary")).toBeVisible();
    const payment = own.locator(":scope > .qc-payment-summary");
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
