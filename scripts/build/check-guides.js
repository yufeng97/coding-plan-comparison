"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { guideFile } = require("../lib/paths");
const { loadRepoData, loadData } = require("../lib/load-data");

// 用非根路径解析所有相对地址，防止本地可用、Pages 上跳回域名根目录。
const prefix = "https://preview.invalid/repo/";
function target(link, file) {
  const resolved = new URL(link.replaceAll("&amp;", "&"), prefix + file);
  if (resolved.origin !== new URL(prefix).origin) {
    if (["https:", "http:"].includes(resolved.protocol)) return null;
    throw Error("无效链接 " + link);
  }
  if (!resolved.href.startsWith(prefix)) throw Error(file + " 越出部署子路径 " + link);
  const rel = resolved.pathname.slice("/repo/".length);
  return rel.endsWith("/") || !rel ? rel + "index.html" : rel;
}

function checkGuides(dir) {
  const files = new Set(fs.readdirSync(dir, {recursive:true, encoding:"utf8"}).map(f=>f.replaceAll("\\","/")));
  const read = file => fs.readFileSync(path.join(dir,file),"utf8");
  const root = path.resolve(__dirname, "../..");
  const { PLANS } = loadRepoData(root, ["PLANS"]);
  const { PUBLIC_PROJECT } = loadData(fs.readFileSync(path.join(root, "data/sources/project-data.js"),"utf8"), ["PUBLIC_PROJECT"]);
  const site = PUBLIC_PROJECT.siteUrl;
  const urls = Array.from(read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);
  const index = new Set(urls);
  if (!index.delete(site) || urls.length !== index.size + 1 || !read("robots.txt").includes("Sitemap: " + site + "sitemap.xml")) throw Error("站点地图重复或缺少正式入口");
  for (const route of ["discover/", "subscriptions/", ...PLANS.map(p => "history/" + p.id + "/")]) {
    if (!files.has(route + "index.html")) throw Error("缺少页面 " + route);
  }
  let pages=0, links=0;
  const titles = new Set(), descriptions = new Set(), cards = new Set(), listed = new Set();
  for (const file of files) {
    if (!guideFile(file)) continue;
    pages++;
    const html = read(file);
    const route = file.replace(/index\.html$/, "");
    const url = site + route;
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)?.[1] || "null");
    if (!schema?.name || !schema.description || schema.url !== url || !html.includes('<link rel="canonical" href="' + url + '">')
      || !html.includes('<meta property="og:url" content="' + url + '">') || !html.includes('<meta property="og:image" content="' + schema.image + '">')
      || !schema.image.startsWith(site) || !files.has(schema.image.slice(site.length))) throw Error(file + " 分享信息或结构化数据不完整");
    const featured = !html.includes('name="robots" content="noindex,follow"');
    if (featured !== index.has(url)) throw Error("站点地图与索引不一致 " + route);
    if (featured) {
      if (titles.has(schema.name) || descriptions.has(schema.description) || cards.has(schema.image) || !schema.image.startsWith(site+"img/guide-"))
        throw Error(file + " 重点页面缺少独立标题、摘要或分享图，请检查专题并运行 npm run guides:cards");
      titles.add(schema.name);
      descriptions.add(schema.description);
      cards.add(schema.image);
      index.delete(url);
    }
    for (const match of html.matchAll(/<(?:a|link|script|img)\b[^>]*?\s(?:href|src)="([^"]+)"/g)) {
      const rel = target(match[1], file);
      if (rel == null) continue;
      if (!files.has(rel)) throw Error(file + " 链接缺失 " + rel);
      if (route === "discover/") listed.add(rel);
      links++;
    }
  }
  if (index.size || !titles.size) throw Error("站点地图存在无效地址 " + [...index].join(", "));
  for (const file of files) if (guideFile(file) && !listed.has(file)) throw Error("搜索目录未覆盖 " + file);
  return {pages, links, featured:titles.size};
}

if (require.main === module) console.log(checkGuides(path.resolve(__dirname,"../../.site-build")));
module.exports = { checkGuides, target };
