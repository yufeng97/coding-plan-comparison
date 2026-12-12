"use strict";
const { test, expect } = require("@playwright/test");
const { waitForApp } = require("./helpers");

test("双模型示例支持切换在用档、按型号试算，手机无需横向滚动", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/#calculator");
  await waitForApp(page);
  const demo = page.getByRole("button", { name: /双模型账单/ });
  await demo.click();
  const bill = page.getByRole("region", { name: /示例账单/ });
  await expect(bill).toContainText("¥22.5");
  await expect(bill).toContainText("月均少付 ¥60");
  const plan = bill.getByRole("combobox");
  await expect(plan).toHaveValue("plan-0168");
  await plan.selectOption("plan-0167");
  await expect(bill).toContainText("最低价档");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await bill.getByRole("button", { name: "单独试算 mimo-v2.6-flash" }).click();
  await expect(page.locator("#costModel")).toBeFocused();
  await expect(page.locator("#costModel")).toHaveValue("小米 MiMo|mimo-v2.6-flash");
  await expect(page.locator("#costResult")).toContainText("20M");
  await expect(bill).toContainText("30,000,000");
  await bill.getByRole("button", { name: "关闭明细" }).click();
  await expect(demo).toBeFocused();
});

test("按月导入用量按峰值复核共享池，不可计价的行单列且刷新不恢复本地明细", async ({ page }) => {
  await page.goto("/?billing=Y#calculator");
  await waitForApp(page);
  await page.locator("#usageImport > summary").click();
  const monthly = [
    { month: "2026-10", model: "mimo-v2.6-pro", inputTokens: 10000000 },
    { month: "2026-11", model: "mimo-v2.6-flash", inputTokens: 50000000 },
  ];
  const importBill = async () => {
    await page.locator("#usageImportText").fill(JSON.stringify({ monthly }));
    await page.locator("#usageImportBtn").click();
  };
  await importBill();
  const bill = page.getByRole("region", { name: /导入账单/ });
  await expect(bill).toContainText("折月约 ¥40");
  await bill.getByRole("combobox").selectOption("plan-0167");
  await expect(bill).toContainText("月均多付 ¥53");
  await expect(bill).toContainText("¥1,044/年");
  monthly.push({ month: "2026-11", model: "private-unknown-model", inputTokens: 112233 });
  await importBill();
  await expect(bill).toContainText("112,233 tokens 未计价");
  await expect(bill).toContainText("已匹配部分");
  await expect(bill.getByRole("combobox")).toHaveCount(0);
  expect(page.url()).not.toMatch(/private-unknown-model|2026-11|inputTokens/);
  await page.reload();
  await waitForApp(page);
  await expect(bill).toHaveCount(0);
  await expect(page.locator("#usageImportText")).toHaveValue("");
  await expect(page.locator("#usageDecision")).toContainText("无法全部归到一个");
});
