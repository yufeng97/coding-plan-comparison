"use strict";
const {test, expect} = require("@playwright/test");
const {catalog, waitForApp} = require("./helpers");

test("从首页搜索版本，返回仍保留查询，可按工具和厂商反查套餐", async ({page}) => {
  await page.goto("/");
  await waitForApp(page);
  const [year, month] = catalog.META.updated.split("-");
  await expect(page).toHaveTitle("Coding Plan 全球比价中心 · " + year + "年" + Number(month) + "月");
  await page.getByRole("link", {name:"全站搜索与选购专题"}).click();
  const search = page.getByRole("searchbox");
  await search.fill("GLM 5.3");
  await page.getByLabel("搜索类别").selectOption("模型");
  await page.getByRole("link", {name:"GLM-5.3 在哪里能用？", exact:true}).click();
  await expect(page).toHaveURL(/\/models\/glm-5-3\/$/);
  await expect(page.getByText("API 计价",{exact:true})).toBeVisible();
  await expect(page.locator("[data-plan]").first()).toBeVisible();
  await expect(page.locator('article[data-plan="plan-0168"]')).toHaveCount(0);
  await page.goBack();
  await expect(search).toHaveValue("GLM 5.3");
  await expect(page.getByLabel("搜索类别")).toHaveValue("模型");
  await page.reload();
  await expect(search).toHaveValue("GLM 5.3");
  await page.getByRole("button",{name:"清除搜索"}).click();
  await expect(search).toBeFocused();
  await search.fill("claude code");
  await page.getByRole("link", {name:/Claude Code 可以接入/}).click();
  await expect(page.getByText(/支持 Claude Code 不代表附赠/).first()).toBeVisible();
  await page.getByRole("link",{name:/带入选购条件/}).click();
  await waitForApp(page);
  await expect(page.locator("#pickerTool")).toHaveValue("claude");
  await page.goBack();
  await expect(page).toHaveURL(/\/tools\/claude-code\/$/);
  // 从浏览器前进后退缓存恢复时，页面可能不会再次触发 load。
  await page.goForward({waitUntil:"commit"});
  await expect(page).toHaveURL(/tool=claude.*#quick$/);
  await waitForApp(page);
  await expect(page.locator("#pickerTool")).toHaveValue("claude");
  await page.goto("/discover/");
  await search.fill("kimi");
  await expect(page.getByRole("link",{name:/Kimi 怎么选档/})).toBeVisible();
  await search.fill("plan-0168");
  await page.locator('[data-guide-group="套餐"] a:visible').click();
  await expect(page).toHaveURL(/\/history\/plan-0168\/$/);
  await expect(page.locator("h1")).toContainText(catalog.PLANS.find(p=>p.id==="plan-0168").plan);
});

test("专题无需脚本即可阅读，站点地图和独立分享信息可用", async ({page,request}) => {
  const sitemap = await request.get("/sitemap.xml");
  const text = await sitemap.text();
  expect(text).toContain("/budget/100/</loc>");
  expect(text).toContain("/models/glm-5-3/</loc>");
  const response = await request.get("/tools/private/other.html");
  expect(response.status()).toBe(403);
  await page.context().route("**/*.js", route => route.abort());
  for (const path of ["budget/100/", "plans/kimi/", "compare/kimi-vs-glm/", "free/", "guides/claude-code/"]) {
    await page.goto("/" + path);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator("article[data-plan]").first()).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href",new RegExp(path+"$"));
    const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').innerText());
    expect(schema.mainEntity.itemListElement.length).toBeGreaterThan(0);
    const image = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect((await request.get(new URL(image).pathname)).ok()).toBeTruthy();
  }
});

test("375px 专题页没有页面级横向滚动，可打开对比和指定 API", async ({page}) => {
  await page.setViewportSize({width:375,height:812});
  for(const path of ["discover/", "guides/codex/", "models/glm-5-3/", "compare/mimo-lite-vs-standard/"]){
    await page.goto("/"+path);
    await page.evaluate(()=>document.fonts.ready);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  }
  await page.getByRole("link",{name:/并排比较两档/}).click();
  await expect(page.locator("#cmpModal")).toBeVisible();
  await page.goto("/models/glm-5-3/");
  await page.getByRole("link",{name:/用此型号试算/}).click();
  await waitForApp(page);
  await expect(page.locator("#calculator")).toBeVisible();
  await expect(page).toHaveURL(/cmodel=.*GLM-5.3/i);
});

test("320px 顶栏的搜索和订阅与品牌同排，任务导航独占第二排", async ({page})=>{
  await page.setViewportSize({width:320,height:720});
  await page.goto("/");
  await waitForApp(page);
  await page.evaluate(()=>document.fonts.ready);
  const top=page.getByRole("banner");
  const brand=await top.getByRole("link",{name:/Coding Plan/}).boundingBox();
  for (const name of ["全站搜索与选购专题","我的订阅与消费体检"]) {
    const box=await top.getByRole("link",{name}).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(brand.x+brand.width);
    expect(box.x+box.width).toBeLessThanOrEqual(320);
    expect(Math.abs(box.y+box.height/2-brand.y-brand.height/2)).toBeLessThan(3);
  }
  const nav=await top.getByRole("navigation",{name:"主要内容"}).boundingBox();
  expect(nav.y).toBeGreaterThanOrEqual(brand.y+brand.height);
  expect(nav.y+nav.height).toBeLessThanOrEqual(96);
});

test("模型专题保留年付和客户端资格，并标出证据冲突的档位", async ({ page }) => {
  await page.goto("/discover/");
  await page.getByRole("searchbox").fill("GPT-5.4 nano");
  await page.getByLabel("搜索类别").selectOption("模型");
  await page.locator('a[href="../models/gpt-5-4-nano/"]').click();

  const nano = page.getByRole("region", { name: "订阅与客户端条件" });
  const plus = nano.getByRole("listitem").filter({ has: page.getByRole("link", { name: "GitHub Copilot Pro+", exact: true }) });
  await expect(plus).toContainText("Codex 的 Visual Studio Code 扩展");
  const max = nano.getByRole("listitem").filter({ has: page.getByRole("link", { name: "GitHub Copilot Max", exact: true }) });
  await expect(max).toContainText("Max 的实际入口待核");
  await expect(max.getByRole("link", { name: /GitHub 套餐模型表/ })).toHaveAttribute("href", "https://docs.github.com/en/copilot/get-started/plans");
  await expect(page.locator('article[data-plan="plan-0092"], article[data-plan="plan-0093"]')).toHaveCount(0);

  for (const [slug, names] of [
    ["claude-opus-4-8", ["GitHub Copilot Pro+"]],
    ["claude-sonnet-4-6", ["GitHub Copilot Pro", "GitHub Copilot Pro+"]],
  ]) {
    await page.goto("/models/" + slug + "/");
    const annual = page.getByRole("region", { name: "订阅与客户端条件" });
    await expect(annual).toContainText("个人年付");
    for (const name of names) await expect(annual.getByRole("link", { name, exact: true })).toBeVisible();
    await expect(page.locator('article[data-plan="plan-0091"], article[data-plan="plan-0092"]')).toHaveCount(0);
  }
});

test("Savant 1.4 更名后保留已分享的地址，搜索与 1.5 分开", async ({ page }) => {
  const path = "/models/subq-savant-1-4-free/";
  const title = "SubQ Savant 1.4 在哪里能用？";
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  await expect(page.locator('article[data-plan="plan-0040"]')).toBeVisible();

  await page.goto("/discover/");
  const search = page.getByRole("searchbox");
  await search.fill("SubQ Savant");
  await page.getByLabel("搜索类别").selectOption("模型");
  await expect(page.getByRole("link", { name: /SubQ Savant 1\.5 在哪里能用/ })).toHaveAttribute("href", /\/models\/subq-savant-1-5\/$/);
  await page.getByRole("link", { name: title, exact: true }).click();
  await expect(page).toHaveURL(url => url.pathname === path);
  await page.goBack();
  await expect(search).toHaveValue("SubQ Savant");
  await page.goForward();
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
});
