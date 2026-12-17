const { test, expect } = require("@playwright/test");
const { waitForApp } = require("./helpers");

function action(page, name) { return page.getByRole("button", { name }); }
async function answer(page, ...choices) {
  const title = page.locator("#routineTitle");
  for (const name of choices) {
    const before = await title.innerText();
    await action(page, name).click();
    await expect(title).not.toHaveText(before);
    await expect(title).toBeFocused();
  }
}

test("手机逐题键盘操作、后退前进、恢复草稿，修改回答只补问适用的问题", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await waitForApp(page);
  const first = action(page, /还没用过/);
  await expect(first).toBeInViewport({ ratio: 1 });
  await first.press("Enter");
  const title = page.locator("#routineTitle");
  await expect(title).toHaveText("最想让 AI 帮你做什么？");
  await expect(title).toBeFocused();
  await answer(page, /解答小问题/, /1–2 天/);
  await page.goBack();
  await expect(action(page, /1–2 天/)).toHaveAttribute("aria-pressed", "true");
  await page.goForward();
  await expect(title).toContainText("预计会用多久");
  await page.reload();
  await waitForApp(page);
  await answer(page, /半小时以内/);
  await expect(action(page, /修改限额/)).toHaveCount(0);
  await expect(page.getByRole("form", { name: "快速选套餐" })).toBeInViewport({ratio:1});
  await action(page, "查看推荐").click();
  await expect(page.locator(".fit-lead")).toContainText("先试免费档");
  await page.goBack();
  await expect(action(page, /修改用法/)).toBeVisible();
  await action(page, /修改用法/).click();
  await answer(page, /对话提问/);
  await expect(title).toContainText("使用限额");
  await answer(page, /经常遇到/, /几小时后/);
  await expect(action(page, /修改恢复/)).toBeVisible();
  await action(page, /修改限额/).click();
  await answer(page, /没遇到过/);
  await expect(action(page, /修改恢复/)).toHaveCount(0);
  await expect(action(page, /修改任务，解答小问题/)).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  await action(page, "查看推荐").click();
  await expect(page).toHaveURL(/routine=v1111110/);
  await expect(page.locator(".routine-summary")).not.toContainText("短时限流");
});

test("同一份用量按恢复周期解释差异，切换余量、分享、算账保持一致", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: async text => { document.documentElement.dataset.copied = text; } } }));
  await page.goto("/");
  await waitForApp(page);
  await answer(page, /边写边补全/, /跨文件改项目/, /5 天/, /1–3 小时/, /经常遇到/, /下个计费月/);
  const detail = page.locator(".usage-preview");
  await detail.locator("summary").click();
  await expect(detail).toContainText("每天 100 次");
  await action(page, "查看推荐").click();
  const profile = page.locator(".routine-summary");
  const card = page.locator("#quickGrid > .quick-card.is-primary");
  const meter = page.locator(".fit-meter");
  await expect(profile).toContainText("25%");
  await expect(meter).toContainText("预计 88M");
  const title = await card.locator(".qc-plan").innerText();
  await page.locator(".picker-after summary").click();
  await action(page, "复制推荐摘要").click();
  await expect(page.locator("html")).toHaveAttribute("data-copied", /routine=v1233333/);
  const summary = await page.locator("html").getAttribute("data-copied");
  for (const text of [title, "边写边补全", "25%", "88M", "每天 100 次"]) expect(summary).toContain(text);
  await page.locator("#checkWorkloadBtn").click();
  await expect(page.locator("#costDefaultPlan")).toContainText(title);
  for (const [id, value] of [["Requests","100"],["Tokens","40000"],["Days","22"]])
    await expect(page.locator("#cost" + id)).toHaveValue(value);
  await page.goBack();
  await action(page, "按原用量选").click();
  await expect(page).toHaveURL(/reserve=off/);
  await page.reload();
  await expect(profile).toContainText("按原用量筛选");
  const basic = await card.locator(".qc-plan").innerText();
  await action(page, /优先留出/).click();
  await expect(card.locator(".qc-plan")).toHaveText(title);
  await page.getByRole("link", { name: "修改回答" }).click();
  await action(page, /修改恢复/).click();
  await answer(page, /几小时后/);
  await action(page, "查看推荐").click();
  await expect(profile).toContainText("短时限流");
  await expect(meter).toContainText("预计 88M");
  await expect(card.locator(".qc-plan")).toHaveText(basic);
});

test("不确定的题可跳过，问答保留手填数据，只有明确改用估算才替换", async ({ page }) => {
  await page.goto("/?crequests=33&ctokens=10000&cdays=10&cusage=input&cmodel=auto#top");
  await waitForApp(page);
  const skip = /不确定，跳过/;
  await answer(page, skip, /复杂推理/, skip, skip, skip);
  await expect(page.locator(".usage-preview")).toContainText("沿用算账页");
  await action(page, "查看推荐").click();
  await expect(page.getByRole("checkbox", {name:/旗舰型号/})).toBeChecked();
  await expect(page.locator(".fit-meter")).toContainText("预计 3.3M");
  await page.getByRole("link", { name: "修改回答" }).click();
  await action(page, "改用问答估算").click();
  await page.locator(".usage-preview summary").click();
  await expect(page.locator(".usage-preview")).toContainText("示例补齐");
  await action(page, "查看推荐").click();
  await expect(page).toHaveURL(/cusage=example/);
  await expect(page.locator(".fit-meter")).toContainText("预计 13M");
  const query = new URL(page.url()).searchParams;
  expect([query.get("crequests"), query.get("ctokens"), query.get("cdays")]).toEqual(["24", "40000", "14"]);
});
