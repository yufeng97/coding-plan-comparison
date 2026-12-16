"use strict";
const { chromium } = require("playwright");

// 只打开代码中登记的公开购买页。各次访问隔离存储，不接收下载、不登录、不进入结账。
async function createRenderer() {
  const browser = await chromium.launch();
  async function render({ url, view }) {
    const page = await browser.newPage({ serviceWorkers: "block", acceptDownloads: false,
      locale: /bigmodel\.cn|volcengine\.com|aicodemirror\.net/.test(url) ? "zh-CN" : "en-US" });
    const origin = new URL(url).origin;
    page.setDefaultTimeout(12000);
    try {
      await page.route("**/*", route => {
        const request = route.request();
        if (["font", "image", "media"].includes(request.resourceType())) return route.abort();
        if (request.isNavigationRequest() && new URL(request.url()).origin !== origin) return route.abort();
        return route.continue();
      });
      const response = await page.goto(url, { waitUntil:"domcontentloaded", timeout:30000 });
      if (response?.status() !== 200) throw Error("定价页 HTTP " + response?.status());
      if (!["正文","企业 Token","企业","团队套餐","Monthly TRAE","Google AI USD","AICodeMirror CNY","JetBrains Personal"].includes(view)) {
        const label = page.getByText(view, {exact:true}).first();
        await label.waitFor();
        await label.click();
        if (view === "连续包年") await page.locator(".switch-tab-item.active").filter({hasText:view}).waitFor();
      }
      const match = {
        "JetBrains Personal": /AI Ultimate .{1,290}monthly AI credits .{1,48}per user, per month Buy/,
        "Google AI USD": /Google AI Ultra 20x \$[\d.]+\/mo/,
        "AICodeMirror CNY": /ULTRA ¥[\d,]+ .{1,130}选择 ULTRA/,
        "Megawatt 50": /Get Megawatt 50/,
        "Megawatt 100": /Get Megawatt 100/,
        "Gigawatt": /Get Gigawatt/,
        "Yearly": /\$[\d.]+\/month\s+\$[\d.]+\/month/,
        "Team": /Premium Seat\s+Power use/,
        "连续包年": /Lite\s+日常使用/,
        "团队套餐": /高级席位\s+深度使用/,
        "Monthly": /Gemini Code Assist Enterprise\s+\$[\d.]+\s*\/ 1 month/,
        "正文": /Lite 套餐/,
        "企业 Token": /Enterprise B/,
        "Monthly TRAE": /per month, auto-renews/,
        "连续包月": /Scale 无限可能/,
        "月付": /标准版 [^￥]{1,55} ￥ \d+ \/月 立即购买/,
        "企业": /旗舰版 权益更新/,
      }[view];
      const ready = source => new RegExp(source).test((document.body?.innerText || "").replace(/\s+/g," "));
      // 部分地区即使指定中文也默认展示英文。先等完整卡片，再用语言菜单确认中文包月口径。
      if (view === "AICodeMirror CNY") {
        const loaded = /ULTRA ¥[\d,]+ .{1,160}(?:Choose|选择) ULTRA/;
        await page.waitForFunction(ready,loaded.source,{timeout:20000});
        const chinese = page.getByText("中文",{exact:true}).first();
        if (await chinese.isVisible() && await page.getByText("Choose ULTRA",{exact:true}).first().isVisible())
          await chinese.click();
      }
      // Amp 的档位有时先于事件绑定显示。只有当前选中档位的 CTA 也更新后才读取金额。
      if (url === "https://ampcode.com/pricing") {
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            await page.waitForFunction(ready, match.source, {timeout:3000});
            break;
          } catch (error) {
            if (attempt === 3 || error.name !== "TimeoutError") throw error;
            await page.getByText(view, {exact:true}).first().click();
          }
        }
      } else await page.waitForFunction(ready, match.source);
      if (new URL(page.url()).origin !== origin) throw Error("购买页跳转到其他站点");
      return await page.evaluate(() => document.body.innerText);
    } finally {
      await page.close();
    }
  }
  return { render, close: () => browser.close() };
}
module.exports = { createRenderer };
