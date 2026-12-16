/* 专题只预渲染公开目录。开发预览按 URL 生成，发布构建枚举全部有效路径。 */
import fs from "node:fs";
import path from "node:path";
import { createSSRApp } from "vue";
import { renderToString } from "@vue/server-renderer";
import vue from "@vitejs/plugin-vue";
import { assertPublicSource, publicSourcesOnly } from "./vite-assets.mjs";
import paths from "../lib/paths.js";
import data from "../lib/load-data.js";

function snapshot(root, name, key) {
  const file = path.join(root, "data/generated", name + "-data.js");
  assertPublicSource(root, file);
  return data.loadData(fs.readFileSync(file, "utf8"), [key])[key];
}

const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
async function directory(server) {
  const root = server.config.root;
  // 直达专题时与首页共用首帧浏览器配色和图标。
  const themeTags = fs.readFileSync(path.join(root, "index.html"), "utf8").match(/<meta name="theme-color" [^>]+>/g);
  if (themeTags?.length !== 2) throw Error("首页缺少亮暗主题色");
  const themeHead = themeTags.join("\n");
  const { makeDirectory } = await server.ssrLoadModule("/src/domain/guides.ts");
  const { default: GuidePage } = await server.ssrLoadModule("/src/sections/guides/GuidePage.vue");
  const { PUBLIC_PROJECT } = await server.ssrLoadModule("/src/generated/catalog.ts");
  const site = PUBLIC_PROJECT.siteUrl;
  const { changeNotices } = await server.ssrLoadModule("/src/domain/plan-history.ts");
  const { changes, generatedAt: through } = snapshot(root, "maintenance", "MAINTENANCE");
  const curatedFile = path.join(root, "data/news/curated.json");
  assertPublicSource(root, curatedFile);
  const curated = JSON.parse(fs.readFileSync(curatedFile, "utf8")).items;
  const official = JSON.parse(server.config.define.__OFFICIAL_NEWS__);
  const pages = makeDirectory(snapshot(root, "benchmark", "BENCHMARKS"), changes, curated, official);
  const notices = changeNotices(changes, through);
  const directory = { path: "discover/", title: "搜索套餐与选购专题", group: "专题", plans: [], action: "",
    description: "按工具找兼容套餐，按模型查可用版本，或从每月预算开始。所有价格均可回到原始来源核对。", featured: true };
  const account = { path: "subscriptions/", title: "我的 AI 订阅", group: "消费体检", plans: [], action: "",
    description: "管理实际支出，检查低频和重复订阅，模拟调整后的月费。无需登录，个人账单只留在本机。" };
  const all = [directory, account, ...pages];
  const byPath = new Map();
  for (const item of all) {
    if (!paths.guideFile(item.path + "index.html") || byPath.has(item.path)) throw Error("专题路径无效或重复 " + item.path);
    byPath.set(item.path, item);
  }
  const urls = [site, ...all.filter(p => p.featured).map(p => site + p.path)];
  const sitemap = `<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => "<url><loc>" + escape(url) + "</loc></url>").join("\n")}
</urlset>`;
  const robots = `User-agent: *\nAllow: /\nSitemap: ${site}sitemap.xml\n`;

  async function html(page, assets) {
    const root = "../".repeat(page.path.split("/").length - 1);
    const body = await renderToString(createSSRApp(GuidePage, { page, pages, root, through, notices: page === account ? notices : undefined }));
    const url = site + page.path;
    const title = page.title + " · Coding Plan 比价中心";
    const card = "img/guide-" + page.path.split("/").filter(Boolean).join("-") + ".png";
    const image = site + (page.featured && fs.existsSync(path.join(server.config.root, "public", card)) ? card : "img/og-card.png");
    const schema = { "@context": "https://schema.org", "@type": "CollectionPage", url, name: title, description: page.description, inLanguage: "zh-CN", image,
      mainEntity: { "@type": "ItemList", itemListElement: (page === directory ? pages.filter(p => p.featured) : page.plans).map((entry, i) =>
        ({ "@type": "ListItem", position: i + 1, name: entry.title || entry.vendor + " " + entry.plan, url: site + (entry.path || "history/" + entry.id + "/") })) } };
    return `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${themeHead}
<link rel="icon" type="image/svg+xml" href="${root}img/favicon.svg">
<title>${escape(title)}</title>
<meta name="description" content="${escape(page.description)}">
<link rel="canonical" href="${escape(url)}">
${page.featured ? "" : '<meta name="robots" content="noindex,follow">'}
<meta property="og:title" content="${escape(title)}"><meta property="og:type" content="website">
<meta property="og:url" content="${escape(url)}"><meta property="og:image" content="${escape(image)}">
<meta property="og:description" content="${escape(page.description)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="referrer" content="strict-origin-when-cross-origin">
<script type="application/ld+json">${JSON.stringify(schema).replaceAll("<","\\u003c")}</script>
<script src="${root + assets.theme}"></script>
${assets.styles.map(style => `<link rel="stylesheet" href="${root + style}">`).join("\n")}
<script type="module" src="${root + assets.script}"></script></head>
<body>${body}</body></html>`;
  }
  return { byPath, html, sitemap, robots };
}

/** 分享图与新闻巡检读取同一批目录条目，不依赖上次站点或另存一份厂商名单。 */
export async function guideTopics(root) {
  const { createServer } = await import("vite");
  const server = await createServer({root, server:{middlewareMode:true,hmr:false,watch:null}, appType:"custom", logLevel:"error"});
  try {
    const { byPath } = await directory(server);
    const { publicModelExactPattern } = await server.ssrLoadModule("/src/domain/benchmarks.ts");
    const { toolGroups } = await server.ssrLoadModule("/src/domain/picker/tools.ts");
    const patterns = new Map(toolGroups.flatMap(group => group.tools).map(tool => [tool.id,tool.pattern]));
    return Array.from(byPath.values(), p => ({
      path:p.path, title:p.title, group:p.group === "专题" ? "选购指南" : p.group, featured:p.featured,
      vendor:p.group === "厂商" ? p.plans[0]?.vendor : p.risk && !p.changes ? p.risk.vendor : undefined,
      model:p.model && publicModelExactPattern(p.model.name), tool:patterns.get(p.tool),
    }));
  } finally { await server.close(); }
}

export function guideDevServer() {
  return {
    name: "coding-plan:guide-preview", apply: /** @type {const} */ ("serve"), enforce: /** @type {const} */ ("pre"),
    configureServer(server) {
      server.middlewares.use(async (req,res,next) => {
        const rel = String(req.url || "").split("?")[0].replace(/^\//, "").replace(/index\.html$/, "");
        if (!paths.guideFile(rel + "index.html")) return next();
        try {
          const { byPath, html } = await directory(server);
          if (!byPath.has(rel)) { res.statusCode = 404; res.end(); return; }
          res.setHeader("Content-Type","text/html; charset=utf-8");
          res.end(await html(byPath.get(rel), { styles: ["src/styles/index.css"], script: "src/guide-entry.ts", theme: "js/theme-init.js" }));
        } catch (error) { next(error); }
      });
    }
  };
}

/* 隔离专题脚本和样式，不让第二个入口改变主站静态依赖分组。 */
export async function buildGuides(root, outDir) {
  const { build, createServer } = await import("vite");
  const server = await createServer({ root, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error" });
  try {
    const { byPath, html, sitemap, robots } = await directory(server);
    await build({
      root, base: "./", configFile: false, publicDir: false, logLevel: "warn",
      resolve: { alias: server.config.resolve.alias },
      plugins: [publicSourcesOnly({root}), vue({features: { optionsAPI: false }})],
      worker: { format: "es", plugins: () => [publicSourcesOnly({root})], rolldownOptions: {output: {entryFileNames: "js/desk-[name]-[hash].js"}} },
      build: { outDir, emptyOutDir: false, assetsInlineLimit: 0, chunkSizeWarningLimit: 800, rolldownOptions: {
        input: { guides: path.join(root, "src/guide-entry.ts") },
        output: { entryFileNames: "js/[name]-[hash].js", chunkFileNames: "js/desk-[name]-[hash].js", assetFileNames: "css/[name]-[hash][extname]" }
      } },
    });
    const asset = (dir, pattern) => {
      const names = fs.readdirSync(path.join(outDir,dir)).filter(file => pattern.test(file));
      if (names.length !== 1) throw Error("专题资源缺失或重复 " + pattern);
      return dir + "/" + names[0];
    };
    const assets = { theme: asset("js", /^theme-init-[\w-]+\.js$/), script: asset("js", /^guides-[\w-]+\.js$/),
      styles: [asset("css", /^index-[\w-]+\.css$/), asset("css", /^guides-[\w-]+\.css$/)] };
    for (const page of byPath.values()) {
      const dir = path.join(outDir, page.path);
      fs.mkdirSync(dir, {recursive: true});
      fs.writeFileSync(path.join(dir, "index.html"), await html(page, assets));
    }
    fs.writeFileSync(path.join(outDir, "sitemap.xml"), sitemap);
    fs.writeFileSync(path.join(outDir, "robots.txt"), robots);
  } finally { await server.close(); }
}
