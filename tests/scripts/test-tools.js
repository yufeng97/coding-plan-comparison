#!/usr/bin/env node
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { updateFonts, get: fontGet } = require("../../scripts/build/vendor-fonts");
const { stageSite } = require("../../scripts/build/stage-site");
const { deployment, deploySite, resolveDeploymentToken } = require("../../scripts/build/deploy-site");
const { fetchRates, applyRates, updateRates, parseArgs: parseRateArgs } = require("../../scripts/build/update-rates");
const { realTempRoot } = require("../../scripts/lib/temp-dir");

async function fixture(fn) {
  const temporaryRoot = realTempRoot();
  const root = fs.mkdtempSync(path.join(temporaryRoot, "coding-plan-tools-test-"));
  const write = (rel, content) => { const file = path.join(root, rel); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content); };
  write("index.html", '<head><link rel="stylesheet" href="src/assets/fonts/fonts.css"><script src="js/extra.js"></script></head>');
  write("src/assets/fonts/fonts.css", '@font-face {src:url("gf-0.woff2")}');
  write("src/assets/fonts/gf-0.woff2", "wOF2old0");
  write("js/extra.js", '"use strict";');
  write("src/browser/extra.js", '"use strict";');
  fs.mkdirSync(path.join(root, "data/sources"), { recursive: true });
  write("vercel.json", '{"framework":null,"outputDirectory":"."}');
  write(".vercel/project.json", '{"projectId":"prj_fixture","orgId":"team_fixture","projectName":"fixture"}');
  try { await fn(root, write); }
  finally {
    if (path.dirname(root) !== temporaryRoot || !path.basename(root).startsWith("coding-plan-tools-test-")) throw new Error("拒绝清理未知测试目录");
    fs.rmSync(root, { recursive: true, force: true });
  }
}
/* 构建替身：把工作区的入口与 js/css/libs 原样放进产物目录，代替 Vite（真实构建由浏览器测试覆盖）。 */
async function fakeBuild(outDir, root) {
  const copy = (rel) => {
    const from = path.join(root, rel);
    if (!fs.existsSync(from)) return;
    if (fs.statSync(from).isDirectory()) { for (const name of fs.readdirSync(from)) copy(path.join(rel, name)); return; }
    fs.mkdirSync(path.dirname(path.join(outDir, rel)), { recursive: true });
    fs.copyFileSync(from, path.join(outDir, rel));
  };
  for (const rel of ["index.html", "js", "css", "libs"]) copy(rel);
}
const stage = (root) => stageSite(root, { build: fakeBuild });
/* 递归快照：发布产物含子目录 */
const tree = (dir, base = dir) => Object.fromEntries(fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? Object.entries(tree(full, base)) : [[path.relative(base, full).split(path.sep).join("/"), fs.readFileSync(full).toString("base64")]];
}));
const snapshot = (dir) => Object.fromEntries(fs.readdirSync(dir).sort().map((file) => [file, fs.readFileSync(path.join(dir, file)).toString("base64")]));
const fontCss = Buffer.from('a{src:url(https://fonts.gstatic.com/s/a)}b{src:url(https://fonts.gstatic.com/s/b)}');
const fetchFonts = async (url) => url.includes("googleapis") ? fontCss : Buffer.from("wOF2" + url);
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("  ✓ " + name); }

async function main() {
  await test("首屏预算累计静态依赖与预加载，去重并排除动态导入", () => fixture(async (root, write) => {
    const { checkBundleSize } = require("../../scripts/build/check-bundle-size");
    const { brotliCompressSync } = require("node:zlib");
    const scripts = {
      "index-fixture.js": 'import "./one.js"; import("./lazy.js");',
      "one.js": 'export { two } from "./two.js";',
      "two.js": 'export const two = 2;',
      "preload.js": 'import "./two.js";',
    };
    for (const [file, code] of Object.entries(scripts)) write("js/" + file, code);
    write("js/lazy.js", "export const lazy = 1;");
    write("index.html", '<link rel="modulepreload" href="./js/one.js"><link rel="modulepreload" href="./js/preload.js">');
    write("css/index-fixture.css", "body{}");
    write("libs/echarts-fixture.js", "");
    const budget = checkBundleSize(root).find(row => row.file.split(" + ").includes("js/index-fixture.js"));
    assert.ok(budget);
    const bytes = Object.values(scripts).reduce((sum, code) => sum + brotliCompressSync(code).length, 0);
    assert.equal(budget.kib, bytes / 1024);
  }));
  await test("主站与专题共用发布版本，重复构建保持版本，页面或脚本变化时更新", () => fixture(async (root, write) => {
    async function buildVersion(title) {
      const site = await stageSite(root, { build: async (out, from) => {
        await fakeBuild(out, from);
        const dir = path.join(out, "budget/100");
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "index.html"), "<head><title>" + title + "</title></head>");
      } });
      const read = file => fs.readFileSync(path.join(site.directory, file), "utf8");
      assert.ok(site.files.includes("version.json"));
      const { version } = JSON.parse(read("version.json"));
      assert.match(version, /^[a-f0-9]{64}$/);
      for (const file of ["index.html", "budget/100/index.html"]) {
        const meta = read(file).match(/<meta name="site-version" content="([^"]+)" data-url="([^"]+)">/);
        assert.equal(meta?.[1], version);
        assert.equal(new URL(meta[2], "https://example.org/repo/" + file).pathname, "/repo/version.json");
      }
      return version;
    }
    const before = await buildVersion("原专题");
    write("scripts/private.js", "修改未发布文件");
    assert.equal(await buildVersion("原专题"), before);
    const edited = await buildVersion("新专题");
    assert.notEqual(edited, before);
    write("js/extra.js", "/* changed */");
    assert.notEqual(await buildVersion("新专题"), edited);
  }));
  await test("RSS、分享图与分厂商订阅随站发布，隐藏文件与白名单外的构建产物被拒绝", () => fixture(async (root, write) => {
    write("data/generated/changes.xml", '<rss version="2.0"><channel><title>Changes</title></channel></rss>');
    write("public/img/og-card.png", "png"); write("public/img/.DS_Store", "x"); write("data/generated/feeds/vendor.xml", "<rss/>");
    /* data/generated/ 里只有 RSS 随站发布；维护快照与数据脚本经各自的构建步骤进入产物。 */
    write("data/generated/maintenance.json", "{}"); write("data/generated/feeds/.draft.xml", "x");
    const site = await stage(root);
    for (const rel of ["changes.xml", "img/og-card.png", "feeds/vendor.xml", "vercel.json", "index.html", "js/extra.js"]) assert.ok(site.files.includes(rel), rel);
    for (const rel of ["img/.DS_Store", "feeds/.draft.xml", "maintenance.json"]) assert.equal(site.files.includes(rel), false, rel);
    const before = tree(path.join(root, ".site-build"));
    const leaky = async (outDir, from) => { await fakeBuild(outDir, from); fs.writeFileSync(path.join(outDir, "private.xml"), "PRIVATE"); };
    await assert.rejects(stageSite(root, { build: leaky }), /白名单：private\.xml/);
    assert.deepEqual(tree(path.join(root, ".site-build")), before);
    assert.equal(fs.readdirSync(root).some((name) => /^\.site-(stage|backup)-/.test(name)), false);
  }));
  await test("附带目录里经链接指向私有或隐藏位置的内容不得发布", () => fixture(async (root, write) => {
    for (const [dir, rel] of ["public/img", "data/generated/feeds"].flatMap((dir) => [".private", "scripts", "public/img/.hidden"].map((rel) => [dir, rel]))) {
      write(rel + "/secret.txt", "PRIVATE_SECRET_MARKER");
      /* 目录 junction（Windows 无需特权）：附带目录只发布直属文件，链接目录整体跳过 */
      const junction = path.join(root, dir, "alias");
      fs.mkdirSync(path.dirname(junction), { recursive: true });
      fs.symlinkSync(path.join(root, rel), junction, process.platform === "win32" ? "junction" : "dir");
      try {
        const site = await stage(root);
        assert.equal(site.files.some((file) => file.includes("alias") || file.includes("secret")), false);
      } finally { fs.unlinkSync(junction); }
      /* 文件符号链接：真实路径越出来源目录、不在白名单或含隐藏目录时拒绝。Windows 未开启开发者模式时不能创建，跳过这一半 */
      const link = path.join(root, dir, "secret.txt");
      try { fs.symlinkSync(path.join(root, rel, "secret.txt"), link, "file"); }
      catch (error) { if (error && error.code === "EPERM") continue; throw error; }
      try { await assert.rejects(stage(root), /越出来源目录|白名单|隐藏目录/); }
      finally { fs.rmSync(link, { force: true }); }
    }
  }));
  await test("构建失败时保留完整旧产物并清理暂存目录", () => fixture(async (root) => {
    const previous = await stage(root);
    const before = tree(previous.directory);
    await assert.rejects(stageSite(root, { build: async () => { throw new Error("vite fixture failed"); } }), /vite fixture failed/);
    assert.deepEqual(tree(previous.directory), before);
    assert.equal(fs.readdirSync(root).some((name) => /^\.site-(stage|backup)-/.test(name)), false);
  }));
  await test("生产入口直接加载 Vue 与 TypeScript ES 模块，构建不再使用经典脚本合并插件", async () => {
    const root = path.resolve(__dirname, "..", "..");
    const main = fs.readFileSync(path.join(root, "src/main.ts"), "utf8");
    const config = fs.readFileSync(path.join(root, "vite.config.mjs"), "utf8");
    assert.match(main, /create(?:SSR)?App/);
    assert.match(main, /App\.vue/);
    assert.doesNotMatch(main + config, /virtual:legacy|legacyApp/);
    const { build } = await import("esbuild");
    const result = await build({ entryPoints: [path.join(root, "src/test/runtime.ts")], bundle: true, platform: "node", format: "cjs", external: ["vue"], write: false, logLevel: "silent" });
    const code = result.outputFiles[0].text;
    assert.doesNotMatch(code, /virtual:legacy/);
    const module = { exports: {} };
    require("node:vm").runInNewContext(code, { require, module, exports: module.exports, console, window: { innerWidth: 1280 }, location: new URL("https://example.com/"), URLSearchParams, setTimeout, clearTimeout });
    const runtime = module.exports;
    assert.equal(typeof runtime.chooseMain, "function");
    assert.equal(typeof runtime.calculateWorkload, "function");
    assert.ok(runtime.PLANS.length > 200);
    assert.ok(runtime.PLANS.every(plan => typeof plan.id === "string"));
    assert.equal(runtime.pickerState.billing, "M");
    for (const name of ["badgeHtml", "priceCheckHtml", "watchButtonHtml", "maintenanceSources", "changeCardHtml", "planHistoryParts", "planHistoryHtml", "fillPlanHistory", "usageCoverageHtml", "mainCard"]) {
      assert.equal(name in runtime, false, name + " 只属于测试渲染边界");
    }
    assert.doesNotMatch(code, /(?:scripts[\\/]tests|tests[\\/]scripts)[\\/]fixtures|Test-only classic HTML rendering boundary/);
  });
  await test("构建只读入公共源目录，经 junction 指向私有目录的模块和资源被拒绝", () => fixture(async (root, write) => {
    const { assertPublicSource, publicSourcesOnly } = await import("../../scripts/build/vite-assets.mjs");
    write("data/audit/secret.js", "PRIVATE_SECRET_MARKER");
    assert.doesNotThrow(() => assertPublicSource(root, path.join(root, "src/browser/extra.js")));
    assert.throws(() => assertPublicSource(root, path.join(root, "data/audit/secret.js")), /公共目录以外/);
    const link = path.join(root, "src/assets", "alias");
    fs.symlinkSync(path.join(root, "data/audit"), link, process.platform === "win32" ? "junction" : "dir");
    try {
      const guard = publicSourcesOnly({ root });
      assert.throws(() => guard.load(path.join(link, "secret.js") + "?import"), /公共目录以外.*audit/);
      assert.equal(guard.load("\0vite-generated-module"), null);
      const bundle = { font: { type: "asset", originalFileNames: ["src/assets/alias/secret.js"] }, ok: { type: "asset", originalFileNames: ["src/assets/fonts/gf-0.woff2"] } };
      assert.throws(() => guard.generateBundle({}, bundle), /公共目录以外/);
      delete bundle.font;
      assert.doesNotThrow(() => guard.generateBundle({}, bundle));
    } finally { fs.unlinkSync(link); }
  }));
  await test("ECharts 精简包由 npm 包构建：经典脚本执行后登记全局 echarts，版本与依赖一致", async () => {
    const { bundleEcharts } = await import("../../scripts/build/vite-assets.mjs");
    const root = path.resolve(__dirname, "..", "..");
    const code = (await bundleEcharts(root, "src/entries/echarts.ts")).toString("utf8");
    assert.doesNotMatch(code, /^\s*(?:import|export)\s/m, "必须是经典脚本，页面按 <script> 插入");
    const sandbox = { console, setTimeout, clearTimeout, navigator: { userAgent: "node" } };
    sandbox.globalThis = sandbox; sandbox.window = sandbox; sandbox.self = sandbox;
    require("node:vm").runInNewContext(code, sandbox);
    assert.equal(sandbox.echarts.version, require("echarts/package.json").version);
    assert.equal(typeof sandbox.echarts.init, "function");
  });
  await test("开发经典脚本缓存跟随入口及间接依赖内容更新，失败生成可在修复后重试", () => fixture(async (root, write) => {
    const { createServer } = await import("vite");
    const { classicScripts } = await import("../../scripts/build/vite-assets.mjs");
    write("src/domain/message.ts", 'export const message = "one";');
    write("src/browser/entry.ts", 'import { message } from "../domain/message"; globalThis.fixtureMessage = message;');
    const plugin = classicScripts({ root, generated: { "js/theme-init.js": "src/browser/entry.ts" } });
    const server = await createServer({ root, configFile: false, plugins: [plugin], server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
    try {
      await server.listen();
      const address = server.httpServer.address();
      assert.ok(address && typeof address !== "string");
      const url = `http://127.0.0.1:${address.port}/js/theme-init.js`;
      const load = async () => {
        const response = await fetch(url);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("cache-control"), "no-store");
        const sandbox = {};
        require("node:vm").runInNewContext(await response.text(), sandbox);
        return sandbox;
      };
      assert.equal((await load()).fixtureMessage, "one");
      /* 保留相同长度与 mtime，仍须依据依赖内容而不是时间戳失效。 */
      const dependency = path.join(root, "src/domain/message.ts"), stamp = fs.statSync(dependency);
      write("src/domain/message.ts", 'export const message = "two";');
      fs.utimesSync(dependency, stamp.atime, stamp.mtime);
      assert.equal((await load()).fixtureMessage, "two");
      write("src/browser/entry.ts", 'import { message } from "../domain/message"; globalThis.fixtureMessage = message + "!";');
      assert.equal((await load()).fixtureMessage, "two!");
      write("src/domain/message.ts", "export const message = ;");
      assert.equal((await fetch(url)).status, 500);
      write("src/domain/message.ts", 'export const message = "fixed";');
      assert.equal((await load()).fixtureMessage, "fixed!");
    } finally { await server.close(); }
  }));
  await test("开发 URL 保持分享图及 RSS 地址，阻止私有链接与源码目录 URL", () => fixture(async (root, write) => {
    const { createServer } = await import("vite");
    const { publicAssets } = await import("../../scripts/build/vite-assets.mjs");
    write("public/img/og-card.png", "public image");
    write("data/generated/changes.xml", "<rss/>");
    write("data/generated/feeds/vendor.xml", "<rss>vendor</rss>");
    write("data/audit/secret.txt", "PRIVATE_SECRET_MARKER");
    write(".vercel/review-secret.json", "PRIVATE_SECRET_MARKER");
    write("src/browser/public.txt", "PUBLIC_MODULE_MARKER");
    const server = await createServer({ root, configFile: false, publicDir: false,
      resolve: { alias: { "private-fixture": path.join(root, "data/audit/secret.txt") } },
      plugins: [publicAssets({ root }), {
        name: "review-virtual-module",
        resolveId(id) { if (id === "\0review:virtual") return id; },
        load(id) { if (id === "\0review:virtual") return 'export default "PUBLIC_VIRTUAL_MARKER";'; },
      }], server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
    try {
      await server.listen();
      const address = server.httpServer.address();
      assert.ok(address && typeof address !== "string");
      const base = `http://127.0.0.1:${address.port}`;
      assert.equal(await (await fetch(base + "/img/og-card.png")).text(), "public image");
      assert.equal(await (await fetch(base + "/changes.xml")).text(), "<rss/>");
      assert.equal(await (await fetch(base + "/feeds/vendor.xml")).text(), "<rss>vendor</rss>");
      for (const rel of ["/public/img/og-card.png", "/data/generated/changes.xml", "/data/generated/maintenance-data.js"]) assert.equal((await fetch(base + rel)).status, 403, rel);
      assert.equal((await fetch(base + "/data/audit/secret.txt")).status, 403);
      assert.equal((await fetch(base + "/@fs/" + path.join(root, "data/audit/secret.txt").split(path.sep).join("/"))).status, 403);
      for (const id of ["/data/audit/secret.txt", "/.vercel/review-secret.json", "%2Fdata%2Faudit%2Fsecret.txt",
        path.join(root, "data/audit/secret.txt").split(path.sep).join("/"), "private-fixture"]) {
        const response = await fetch(base + "/@id/" + id + "?import&raw");
        assert.equal(response.status, 403, id);
        assert.ok(!(await response.text()).includes("PRIVATE_SECRET_MARKER"), id);
      }
      assert.match(await (await fetch(base + "/@id//src/browser/public.txt?import&raw")).text(), /PUBLIC_MODULE_MARKER/);
      assert.match(await (await fetch(base + "/@id/__x00__review:virtual?import")).text(), /PUBLIC_VIRTUAL_MARKER/);
      /* 绕过 HTTP 中间件直接请求模块，也必须在 Vite 读取 ?raw 文件之前被边界拦截。 */
      await assert.rejects(server.environments.client.pluginContainer.load(path.join(root, "data/audit/secret.txt") + "?raw"), /公共目录以外|私有依赖路径/);
      for (const [dir, url] of [["public/img", "/img"], ["data/generated/feeds", "/feeds"]]) {
        const alias = path.join(root, dir, "alias");
        fs.symlinkSync(path.join(root, "data/audit"), alias, process.platform === "win32" ? "junction" : "dir");
        try { assert.equal((await fetch(base + url + "/alias/secret.txt")).status, 403, dir); }
        finally { fs.unlinkSync(alias); }
      }
    } finally { await server.close(); }
  }));
  await test("生成中的依赖变化不会把旧字节登记为新缓存，watcher 延迟时也重新生成", async () => {
    const { classicScripts } = await import("../../scripts/build/vite-assets.mjs");
    const { EventEmitter } = require("node:events");
    const crypto = require("node:crypto");
    for (const emitChange of [true, false]) await fixture(async (root, write) => {
      write("src/browser/pending.ts", "before");
      const dependency = path.join(root, "src/browser/pending.ts");
      let startedResolve = () => {}, resumeResolve = () => {}, builds = 0, middleware;
      const started = new Promise((resolve) => { startedResolve = () => resolve(undefined); });
      const resume = new Promise((resolve) => { resumeResolve = () => resolve(undefined); });
      /* 可控构建屏障：先捕获实际输入，再由测试保存新内容，不依赖计时或文件监听到达顺序。 */
      const bundle = async () => {
        const bytes = fs.readFileSync(dependency);
        const digest = crypto.createHash("sha256").update(dependency).update(bytes).digest("hex");
        if (++builds === 1) { startedResolve(); await resume; }
        return { bytes, dependencies: [dependency], digest };
      };
      const watcher = Object.assign(new EventEmitter(), { add() {} });
      const plugin = classicScripts({ root, generated: { "js/pending.js": "src/browser/pending.ts" }, bundle });
      plugin.configureServer({ watcher, ws: { send() {} }, middlewares: { use(handler) { middleware = handler; } } });
      const request = () => new Promise((resolve, reject) => middleware({ url: "/js/pending.js" }, { setHeader() {}, end(bytes) { resolve(bytes.toString()); } }, reject));
      const result = request();
      await started;
      write("src/browser/pending.ts", "after");
      if (emitChange) watcher.emit("change", dependency);
      resumeResolve();
      assert.equal(await result, "after");
      assert.equal(await request(), "after");
      assert.equal(builds, 2, "必须丢弃生成期间过期的结果，稳定后复用缓存");
    });
  });
  await test("首屏保留套餐和用量规则引用的核价来源，历史来源只保留在审计输入", () => fixture(async (root, write) => {
    const { catalogSource, CATALOG_INPUTS } = await import("../../scripts/build/catalog-types.mjs");
    for (const file of CATALOG_INPUTS) write(file, "");
    const input = 'const rules = {sourceId:"usage"};\n' +
      '/** @type {PriceChecks} */\nconst PRICE_CHECKS = {sources:{used:{},usage:{},archived:{}},rows:{id:{"sourceIds":["used"]}}};';
    write("data/sources/data.js", input);
    const source = catalogSource(root);
    assert.match(source, /used: \{\}/);
    assert.match(source, /usage: \{\}/);
    assert.doesNotMatch(source, /archived/);
    assert.equal(fs.readFileSync(path.join(root, "data/sources/data.js"), "utf8"), input);
  }));
  await test("审计输入确定性生成类型化目录，保留永久 ID、正则、共享字段与评测摘要，顶层函数参数须写明类型", () => fixture(async (root, write) => {
    const { catalogSource, writeCatalog, CATALOG_FILE } = await import("../../scripts/build/catalog-types.mjs");
    write("data/sources/data.js", 'const RATE_USD_CNY = 6.71;\n/** @type {Plan[]} */\nconst PLANS = [{id:"stable-id",plan:"fixture",quota:"shared"}];\n/** @type {ModelRole[]} */\nconst MODEL_ROLES = [{re:/glm-5/i}];\n/** @type {PriceChecks} */\nconst PRICE_CHECKS = {checkedAt:"2026-10-10",sources:{},rows:{}};\n/** @param {Plan} p @param {PlanTextField} key @param {Set<Plan>} [seen] @returns {string} */\nfunction resolvedField(p,key,seen) { return p[key]; }');
    write("data/generated/benchmark-summary.js", '/** @type {BenchmarkSummary} */\nconst BENCHMARK_SUMMARY = {schemaVersion:1,checkedAt:"2026-10-10",protocols:[]};');
    write("data/generated/maintenance-summary.js", '/** @type {number} */\nconst MAINTENANCE_STALE_AFTER_DAYS = 14;\n/** @type {MaintenanceSummary} */\nconst MAINTENANCE_SUMMARY = {schemaVersion:1,staleAfterDays:14,changes:[]};');
    write("data/sources/project-data.js", 'const PUBLIC_PROJECT = Object.freeze({siteUrl:"https://example.com/"});');
    const source = catalogSource(root);
    assert.equal(source, catalogSource(root));
    assert.match(source, /PLANS: Plan\[\]/);
    assert.match(source, /BENCHMARK_SUMMARY: BenchmarkSummary/);
    assert.match(source, /MAINTENANCE_STALE_AFTER_DAYS: number = 14/);
    assert.doesNotMatch(source, /MAINTENANCE_SUMMARY|follow-summary/);
    assert.match(source, /MODEL_ROLES: ModelRole\[\]/);
    assert.match(source, /PRICE_CHECKS: PriceChecks/);
    assert.match(source, /function resolvedField\(p: Plan, key: PlanTextField, seen\?: Set<Plan>\): string/);
    assert.match(source, /export \{ RATE_USD_CNY, PLANS, MODEL_ROLES, PRICE_CHECKS, resolvedField, BENCHMARK_SUMMARY, MAINTENANCE_STALE_AFTER_DAYS, PUBLIC_PROJECT \};/);
    const ts = require("typescript");
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const module = { exports: {} };
    require("node:vm").runInNewContext(code, { module, exports: module.exports });
    assert.equal(module.exports.PLANS[0].id, "stable-id");
    assert.ok(module.exports.MODEL_ROLES[0].re.test("GLM-5"));
    assert.equal(module.exports.resolvedField(module.exports.PLANS[0], "quota"), "shared");
    assert.equal(writeCatalog(root).changed, true);
    const followSummary = fs.readFileSync(path.join(root, "src/generated/follow-summary.ts"), "utf8");
    assert.match(followSummary, /MAINTENANCE_SUMMARY: MaintenanceSummary/);
    assert.match(followSummary, /export \{ MAINTENANCE_SUMMARY \};/);
    assert.equal(writeCatalog(root).changed, false);
    assert.equal(writeCatalog(root, { check: true }).changed, false);
    const file = path.join(root, CATALOG_FILE), before = fs.readFileSync(file, "utf8");
    write("data/sources/project-data.js", 'const PUBLIC_PROJECT = Object.freeze({siteUrl:"https://changed.example.com/"});');
    assert.throws(() => writeCatalog(root, { check: true }), /已过期/);
    assert.equal(fs.readFileSync(file, "utf8"), before, "检查模式不改仓库");
    write("data/sources/project-data.js", "const PLANS = [];");
    assert.throws(() => catalogSource(root), /PLANS.*重复声明/);
    write("data/sources/project-data.js", 'const PUBLIC_PROJECT = Object.freeze({siteUrl:"https://example.com/"});');
    write("data/sources/data.js", "const PLANS = []; function untyped(p) { return p; }");
    assert.throws(() => catalogSource(root), /data\/sources\/data\.js:1 函数 untyped 的参数 p 缺少 JSDoc 类型/);
    const real = path.resolve(__dirname, "..", "..");
    assert.equal(fs.readFileSync(path.join(real, CATALOG_FILE), "utf8"), catalogSource(real));
  }));
  await test("更新动态只改变对应生成模块，移除数据后旧内容也被清除", () => fixture(async (root, write) => {
    const { writeCatalog } = await import("../../scripts/build/catalog-types.mjs");
    const read = name => fs.readFileSync(path.join(root, "src/generated", name + ".ts"), "utf8");
    for (const input of ["data/generated/benchmark-summary.js", "data/generated/maintenance-summary.js", "data/sources/project-data.js"]) write(input, "");
    const source = 'const SOURCES = ["source"]; const UNCERTAIN = [];';
    write("data/sources/data.js", source + 'const DYNAMICS = ["old"];');
    writeCatalog(root);
    const core = read("catalog"), sources = read("sources");
    assert.doesNotMatch(core, /"old"|"source"/);
    write("data/sources/data.js", source + 'const DYNAMICS = ["new"];');
    assert.throws(() => writeCatalog(root, { check: true }), /dynamics\.ts 已过期/);
    writeCatalog(root);
    assert.match(read("dynamics"), /"new"/);
    assert.equal(read("catalog"), core);
    assert.equal(read("sources"), sources);
    write("data/sources/data.js", source);
    writeCatalog(root);
    assert.doesNotMatch(read("dynamics"), /DYNAMICS|"new"/);
    assert.doesNotMatch(read("catalog"), /from "\.\/dynamics"/);
  }));
  await test("历史展示函数保持独立生成模块和单向目录依赖", () => fixture(async (root, write) => {
    const { writeCatalog } = await import("../../scripts/build/catalog-types.mjs");
    for (const input of ["data/generated/benchmark-summary.js", "data/generated/maintenance-summary.js", "data/sources/project-data.js"]) write(input, "");
    write("data/sources/data.js", 'const PLANS = [];\n/** @param {string} id */\nfunction findPlanReference(id) { return null; }\n' +
      'const CHANGE_FIELD_LABELS = {note:"备注"};\n/** @param {string} value */\nfunction changeValueText(value) { return findPlanReference(value); }\n' +
      '/** @param {string} value */\nfunction changeDisplay(value) { return changeValueText(value); }');
    writeCatalog(root);
    const core = fs.readFileSync(path.join(root, "src/generated/catalog.ts"), "utf8");
    const history = fs.readFileSync(path.join(root, "src/generated/history.ts"), "utf8");
    assert.doesNotMatch(core, /CHANGE_FIELD_LABELS|changeValueText|changeDisplay|from "\.\/history"/);
    assert.match(history, /import \{ findPlanReference \} from "\.\/catalog"/);
    assert.match(history, /function changeValueText\(value: string\)/);
    assert.match(history, /function changeDisplay\(value: string\)/);
    assert.equal(writeCatalog(root, { check: true }).changed, false);
  }));
  await test("Vue SSR 首屏包含可读推荐、价格表与免费入口，并保留模块入口供浏览器接管", async () => {
    const root = path.resolve(__dirname, "..", "..");
    const { prerenderIndex } = require("../../scripts/build/prerender");
    const html = await prerenderIndex(fs.readFileSync(path.join(root, "index.html"), "utf8"));
    assert.match(html, /class="quick-card"/);
    assert.match(html, /class="qc-plan"/);
    assert.match(html, /id="tableBody"[^>]*>[\s\S]*?<tr/);
    assert.match(html, /id="freeGrid"[^>]*>[\s\S]*?free-card/);
    assert.match(html, /type="module"[^>]*src="(?:\.?\/)?src\/main\.ts"/);
    assert.doesNotMatch(html, /virtual:legacy|src="js\/app-(?:core|picker|tables|init)\.js"/);
  });
  await test("目录生成不经公共路径链接读入私有审计内容", () => fixture(async (root, write) => {
    const { catalogSource } = await import("../../scripts/build/catalog-types.mjs");
    write("data/audit/private/data.js", "const PRIVATE_SECRET_MARKER = 'must-not-publish';");
    const input = path.join(root, "data/sources"), backup = path.join(root, "data/sources-original");
    fs.renameSync(input, backup);
    fs.symlinkSync(path.join(root, "data/audit/private"), input, process.platform === "win32" ? "junction" : "dir");
    try { assert.throws(() => catalogSource(root), /公共目录以外.*audit/); }
    finally { fs.unlinkSync(input); fs.renameSync(backup, input); }
  }));
  await test("开发目录插件加载时不写源码，已登记输入热更新后重建类型目录", () => fixture(async (root, write) => {
    const { watchCatalog, writeCatalog, CATALOG_FILE } = await import("../../scripts/build/catalog-types.mjs");
    write("data/sources/data.js", "const PLANS = [];");
    write("data/generated/benchmark-summary.js", "const BENCHMARK_SUMMARY = {};");
    write("data/generated/maintenance-summary.js", "const MAINTENANCE_SUMMARY = {};");
    write("data/sources/project-data.js", 'const PUBLIC_PROJECT = {siteUrl:"https://before.example.com/"};');
    const plugin = watchCatalog({ root });
    const generated = path.join(root, CATALOG_FILE);
    assert.equal(fs.existsSync(generated), false, "创建开发配置不应生成或改写已提交文件");
    writeCatalog(root);
    const before = fs.readFileSync(generated, "utf8");
    write("data/sources/project-data.js", 'const PUBLIC_PROJECT = {siteUrl:"https://after.example.com/"};');
    plugin.hotUpdate({ file: path.join(root, "src/App.vue") });
    assert.equal(fs.readFileSync(generated, "utf8"), before, "其他源文件不能触发目录重建");
    plugin.hotUpdate({ file: path.join(root, "data/sources/project-data.js") });
    assert.match(fs.readFileSync(generated, "utf8"), /https:\/\/after\.example\.com\//);
    assert.equal(writeCatalog(root, { check: true }).changed, false);
  }));
  await test("字体第二个下载失败保留整组旧字体与 CSS", () => fixture(async (root) => {
    const dir = path.join(root, "src/assets/fonts"), before = snapshot(dir);
    await assert.rejects(updateFonts({ dir, fetcher: async (url) => { if (url.endsWith("/b")) throw new Error("503 fixture"); return fetchFonts(url); } }), /503/);
    assert.deepEqual(snapshot(dir), before);
    assert.deepEqual(fs.readdirSync(path.dirname(dir)), ["fonts"]);
  }));
  await test("字体成功整组替换、清理旧子集，并使用内容哈希名称", () => fixture(async (root) => {
    const dir = path.join(root, "src/assets/fonts");
    const result = await updateFonts({ dir, fetcher: fetchFonts });
    assert.equal(result.count, 2);
    const files = fs.readdirSync(dir);
    assert.equal(files.includes("gf-0.woff2"), false);
    assert.equal(files.filter((file) => /^gf-[a-f0-9]{64}\.woff2$/.test(file)).length, 2);
    assert.doesNotMatch(fs.readFileSync(path.join(dir, "fonts.css"), "utf8"), /https:/);
  }));
  await test("不同字体URL返回同一字节时只保存一份内容哈希资产", () => fixture(async (root) => {
    const dir = path.join(root, "src/assets/fonts");
    const result = await updateFonts({ dir, fetcher: async (url) => url.includes("googleapis") ? fontCss : Buffer.from("wOF2same-font") });
    assert.equal(result.count, 1);
    assert.equal(result.sources, 2);
    const files = fs.readdirSync(dir).filter((file) => file.endsWith(".woff2"));
    assert.equal(files.length, 1);
    const refs = [...fs.readFileSync(path.join(dir, "fonts.css"), "utf8").matchAll(/url\(([^)]+)\)/g)].map((match) => match[1]);
    assert.deepEqual(refs, [files[0], files[0]]);
  }));
  await test("字体 CSS 只接受 fonts.gstatic.com 的 HTTPS 字体，外部主机/HTTP/@import 在下载前拒绝", () => fixture(async (root) => {
    const dir = path.join(root, "src/assets/fonts"), before = snapshot(dir);
    for (const css of ["a{src:url(https://evil.example/a.woff2)}", 'a{src:url("http://fonts.gstatic.com/s/a")}', "a{src:url('https://fonts.gstatic.com.evil.example/a')}",
      "a{src:url(https://user@fonts.gstatic.com/s/a)}", "a{src:url(https://fonts.gstatic.com:8443/s/a)}", "a{src:url(/local/a.woff2)}",
      "@import url(https://fonts.gstatic.com/s/x.css);a{src:url(https://fonts.gstatic.com/s/a)}", "a{src:url(https://fonts.gstatic.com/s/a)}b{src:url(https://fonts.googleapis.com/s/b)}"]) {
      const requested = [];
      await assert.rejects(updateFonts({ dir, fetcher: async (url) => { requested.push(url); return url.includes("googleapis.com/css2") ? Buffer.from(css) : Buffer.from("wOF2font"); } }), /fonts\.gstatic\.com|@import/, css);
      assert.deepEqual(requested.filter((url) => !url.includes("googleapis.com/css2")), [], "拒绝前不得下载任何字体：" + css);
    }
    assert.deepEqual(snapshot(dir), before);
    assert.deepEqual(fs.readdirSync(path.dirname(dir)), ["fonts"]);
    const quoted = await updateFonts({ dir, fetcher: async (url) => url.includes("googleapis.com/css2") ? Buffer.from('a{src:url("https://fonts.gstatic.com/s/a")}') : Buffer.from("wOF2quoted") });
    assert.equal(quoted.count, 1);
    assert.match(fs.readFileSync(path.join(dir, "fonts.css"), "utf8"), /url\("gf-[a-f0-9]{64}\.woff2"\)/);
    for (const url of ["https://evil.example/font.woff2", "http://fonts.gstatic.com/s/a", "https://fonts.gstatic.com.evil.example/s/a"]) await assert.rejects(fontGet(url), /Google Fonts/, url);
  }));
  await test("字体 CSS 为空或响应非 WOFF2 拒绝替换旧目录", () => fixture(async (root) => {
    const dir = path.join(root, "src/assets/fonts"), before = snapshot(dir);
    await assert.rejects(updateFonts({ dir, fetcher: async () => Buffer.from("no fonts") }), /不含字体/);
    await assert.rejects(updateFonts({ dir, fetcher: async (url) => url.includes("googleapis") ? fontCss : Buffer.from("not a font") }), /不是 WOFF2/);
    assert.deepEqual(snapshot(dir), before);
  }));
  await test("字体目录切换失败回滚，不留半组新文件", () => fixture(async (root) => {
    const dir = path.join(root, "src/assets/fonts"), before = snapshot(dir);
    let calls = 0;
    await assert.rejects(updateFonts({ dir, fetcher: fetchFonts, rename: (from, to) => { if (++calls === 2) throw new Error("swap fixture"); fs.renameSync(from, to); } }), /swap/);
    assert.deepEqual(snapshot(dir), before);
    assert.deepEqual(fs.readdirSync(path.dirname(dir)), ["fonts"]);
  }));
  await test("字体切换和回滚均失败时保留完整旧备份并报告可恢复路径", () => fixture(async (root) => {
    const dir = path.join(root, "src/assets/fonts"), parent = path.dirname(dir), before = snapshot(dir);
    const swapError = new Error("font swap fixture"), restoreError = new Error("font restore fixture");
    let calls = 0;
    await assert.rejects(updateFonts({ dir, fetcher: fetchFonts, rename: (from, to) => {
      calls++;
      if (calls === 2) throw swapError;
      if (calls === 3) throw restoreError;
      fs.renameSync(from, to);
    } }), (error) => {
      assert.ok(error instanceof AggregateError);
      assert.deepEqual(error.errors, [swapError, restoreError]);
      const backups = fs.readdirSync(parent).filter((name) => name.startsWith(".fonts-backup-"));
      assert.equal(backups.length, 1);
      assert.ok(error.message.includes(path.join(parent, backups[0])));
      return true;
    });
    assert.equal(calls, 3);
    assert.equal(fs.existsSync(dir), false);
    const entries = fs.readdirSync(parent);
    assert.equal(entries.length, 1);
    const backup = path.join(parent, entries[0]);
    assert.deepEqual(snapshot(backup), before);
    fs.renameSync(backup, dir);
    assert.deepEqual(snapshot(dir), before);
  }));
  await test("staging复制失败或目录切换失败保留完整旧产物，清理暂存后可重试", async () => {
    for (const failure of ["copy", "swap"]) await fixture(async (root, write) => {
      const previous = await stage(root);
      const before = new Map(previous.files.map((file) => [file, fs.readFileSync(path.join(previous.directory, file))]));
      write("js/new.js", "new fixture asset");
      write("index.html", fs.readFileSync(path.join(root, "index.html"), "utf8") + '<script src="js/new.js"></script>');
      const originalCopy = fs.copyFileSync, originalRename = fs.renameSync;
      let calls = 0;
      try {
        if (failure === "copy") fs.copyFileSync = () => { calls++; throw new Error("copy fixture"); };
        else fs.renameSync = (from, to) => { if (++calls === 2) throw new Error("swap fixture"); originalRename(from, to); };
        await assert.rejects(stage(root), failure === "copy" ? /copy fixture/ : /swap fixture/);
      } finally { fs.copyFileSync = originalCopy; fs.renameSync = originalRename; }
      assert.equal(calls, failure === "copy" ? 1 : 3);
      for (const [file, bytes] of before) assert.deepEqual(fs.readFileSync(path.join(previous.directory, file)), bytes);
      assert.equal(fs.existsSync(path.join(previous.directory, "js/new.js")), false);
      assert.equal(fs.readdirSync(root).some((name) => /^\.site-(stage|backup)-/.test(name)), false);
      const retry = await stage(root);
      assert.equal(fs.readFileSync(path.join(retry.directory, "js/new.js"), "utf8"), "new fixture asset");
      assert.equal(fs.readdirSync(root).some((name) => /^\.site-(stage|backup)-/.test(name)), false);
    });
  });
  await test("网站切换和回滚均失败时保留完整旧产物备份且可手动恢复", () => fixture(async (root) => {
    const previous = await stage(root);
    const before = new Map(previous.files.map((file) => [file, fs.readFileSync(path.join(previous.directory, file))]));
    const originalRename = fs.renameSync;
    const swapError = new Error("site swap fixture"), restoreError = new Error("site restore fixture");
    let calls = 0;
    try {
      fs.renameSync = (from, to) => {
        calls++;
        if (calls === 2) throw swapError;
        if (calls === 3) throw restoreError;
        originalRename(from, to);
      };
      await assert.rejects(stage(root), (error) => {
        assert.ok(error instanceof AggregateError);
        assert.deepEqual(error.errors, [swapError, restoreError]);
        const backups = fs.readdirSync(root).filter((name) => name.startsWith(".site-backup-"));
        assert.equal(backups.length, 1);
        /* 发布脚本按真实路径工作；CI 的临时目录可能是 8.3 短名（RUNNER~1），报告的是展开后的路径。 */
        assert.ok(error.message.includes(path.join(fs.realpathSync.native(root), backups[0])));
        return true;
      });
    } finally { fs.renameSync = originalRename; }
    assert.equal(calls, 3);
    assert.equal(fs.existsSync(previous.directory), false);
    const leftovers = fs.readdirSync(root).filter((name) => /^\.site-(stage|backup)-/.test(name));
    assert.equal(leftovers.length, 1);
    const backup = path.join(root, leftovers[0]);
    for (const [file, bytes] of before) assert.deepEqual(fs.readFileSync(path.join(backup, file)), bytes);
    fs.renameSync(backup, previous.directory);
    for (const [file, bytes] of before) assert.deepEqual(fs.readFileSync(path.join(previous.directory, file)), bytes);
  }));
  await test("网站目录短暂 EPERM/EBUSY/EACCES 占用均在第五次改名成功，完整提交并清理备份", async () => {
    for (const code of ["EPERM", "EBUSY", "EACCES"]) await fixture(async (root, write) => {
      const previous = await stage(root);
      write("js/extra.js", '"use strict"; /* retry success */');
      const originalRename = fs.renameSync;
      const busy = Object.assign(new Error("temporary rename fixture"), { code });
      let attempts = 0, backupMoves = 0, restores = 0;
      try {
        fs.renameSync = (from, to) => {
          const name = path.basename(String(from));
          if (name.startsWith(".site-stage-") && ++attempts < 5) throw busy;
          if (name === ".site-build") backupMoves++;
          if (name.startsWith(".site-backup-")) restores++;
          originalRename(from, to);
        };
        const result = await stage(root);
        assert.equal(result.directory, previous.directory);
      } finally { fs.renameSync = originalRename; }
      assert.equal(attempts, 5, code + " 应在有界重试的最后一次成功");
      assert.equal(backupMoves, 1);
      assert.equal(restores, 0, "提交成功不应执行回滚");
      assert.match(fs.readFileSync(path.join(previous.directory, "js/extra.js"), "utf8"), /retry success/);
      assert.equal(fs.readdirSync(root).some(name => /^\.site-(stage|backup)-/.test(name)), false);
    });
  });
  await test("目录切换与回滚临时错误均耗尽五次重试后保留唯一完整旧备份", () => fixture(async (root) => {
    const previous = await stage(root);
    const before = new Map(previous.files.map(file => [file, fs.readFileSync(path.join(previous.directory, file))]));
    const originalRename = fs.renameSync;
    const swapError = Object.assign(new Error("swap retries exhausted"), { code: "EACCES" });
    const restoreError = Object.assign(new Error("restore retries exhausted"), { code: "EBUSY" });
    let swapAttempts = 0, restoreAttempts = 0;
    try {
      fs.renameSync = (from, to) => {
        if (path.basename(String(from)).startsWith(".site-stage-")) { swapAttempts++; throw swapError; }
        if (path.basename(String(from)).startsWith(".site-backup-")) { restoreAttempts++; throw restoreError; }
        originalRename(from, to);
      };
      await assert.rejects(stage(root), error => {
        assert.ok(error instanceof AggregateError);
        assert.deepEqual(error.errors, [swapError, restoreError]);
        const backup = fs.readdirSync(root).find(name => name.startsWith(".site-backup-"));
        assert.ok(backup && error.message.includes(path.join(fs.realpathSync.native(root), backup)));
        return true;
      });
    } finally { fs.renameSync = originalRename; }
    assert.equal(swapAttempts, 5);
    assert.equal(restoreAttempts, 5);
    assert.equal(fs.existsSync(previous.directory), false);
    const leftovers = fs.readdirSync(root).filter(name => /^\.site-(stage|backup)-/.test(name));
    assert.equal(leftovers.length, 1);
    const backup = path.join(root, leftovers[0]);
    for (const [file, bytes] of before) assert.deepEqual(fs.readFileSync(path.join(backup, file)), bytes);
    fs.renameSync(backup, previous.directory);
    for (const [file, bytes] of before) assert.deepEqual(fs.readFileSync(path.join(previous.directory, file)), bytes);
  }));
  await test("非临时 ENOENT 原错误不重试，回滚短暂占用恢复后完整保留旧产物", () => fixture(async (root) => {
    const previous = await stage(root);
    const before = new Map(previous.files.map(file => [file, fs.readFileSync(path.join(previous.directory, file))]));
    const originalRename = fs.renameSync;
    const missing = Object.assign(new Error("non-retryable fixture"), { code: "ENOENT" });
    const busy = Object.assign(new Error("rollback temporary fixture"), { code: "EPERM" });
    let swapAttempts = 0, restoreAttempts = 0;
    try {
      fs.renameSync = (from, to) => {
        if (path.basename(String(from)).startsWith(".site-stage-")) { swapAttempts++; throw missing; }
        if (path.basename(String(from)).startsWith(".site-backup-") && ++restoreAttempts < 3) throw busy;
        originalRename(from, to);
      };
      await assert.rejects(stage(root), error => error === missing);
    } finally { fs.renameSync = originalRename; }
    assert.equal(swapAttempts, 1, "ENOENT 不能被当作暂时占用重试");
    assert.equal(restoreAttempts, 3);
    for (const [file, bytes] of before) assert.deepEqual(fs.readFileSync(path.join(previous.directory, file)), bytes);
    assert.equal(fs.readdirSync(root).some(name => /^\.site-(stage|backup)-/.test(name)), false);
  }));
  await test("部署轮询收到ERROR或CANCELED立即失败，不继续等待", () => fixture(async (root) => {
    for (const state of ["ERROR", "CANCELED"]) {
      const urls = [], waits = [];
      await assert.rejects(deploySite(root, [], { build: fakeBuild, token: "mock-token", wait: async (ms, value) => { waits.push(ms); return value; },
        fetcher: async (url, init) => {
          urls.push([String(url), init?.method || "GET"]);
          return new Response(JSON.stringify({ id: "dpl_terminal", readyState: urls.length === 1 ? "BUILDING" : state,
            ...(state === "ERROR" ? { errorMessage: "build fixture failed" } : {}) }));
        } }), state === "ERROR" ? /部署未成功：build fixture failed/ : /部署未成功：CANCELED/);
      assert.deepEqual(urls, [["https://api.vercel.com/v13/deployments?teamId=team_fixture", "POST"],
        ["https://api.vercel.com/v13/deployments/dpl_terminal?teamId=team_fixture", "GET"]]);
      assert.deepEqual(waits, [2000]);
    }
  }));
  await test("部署创建与状态查询的HTTP失败传播服务端错误，不报告READY", () => fixture(async (root) => {
    for (const failedRequest of [1, 2]) {
      let requests = 0, waits = 0;
      await assert.rejects(deploySite(root, [], { build: fakeBuild, token: "mock-token", wait: async (_ms, value) => { waits++; return value; },
        fetcher: async () => {
          requests++;
          return requests === failedRequest ? new Response(JSON.stringify({ error: { message: "permission fixture denied" } }), { status: 403 }) :
            new Response(JSON.stringify({ id: "dpl_http", readyState: "BUILDING" }));
        } }), /Vercel 403：permission fixture denied/);
      assert.equal(requests, failedRequest);
      assert.equal(waits, failedRequest - 1);
    }
  }));
  await test("部署收到非JSON网关页时报告HTTP状态，且回显的token已脱敏", () => fixture(async (root) => {
    let waits = 0;
    await assert.rejects(deploySite(root, [], { build: fakeBuild, token: "mock-token", wait: async (_ms, value) => { waits++; return value; },
      fetcher: async () => new Response("<html><body>502 Bad Gateway mock-token</body></html>", { status: 502, headers: { "Content-Type": "text/html" } }) }),
    (/** @type {Error} */ error) => /Vercel 502：响应不是 JSON/.test(error.message) && error.message.includes("502 Bad Gateway") && !error.message.includes("mock-token"));
    assert.equal(waits, 0);
  }));
  await test("汇率更新只改汇率字段，校验后原子写入，同值不写、旧日期与异常值拒绝", async () => {
    const repo = path.resolve(__dirname, "../..");
    const source = fs.readFileSync(path.join(repo, "data/sources/data.js"), "utf8");
    /* 夹具汇率日期取仓库当前汇率日期的次日：数据日常更新汇率后，测试仍走「较新日期写入」而不是回退拒绝。 */
    const currentAsOf = /rateAsOf: "(\d{4}-\d{2}-\d{2})"/.exec(source)[1];
    const date = new Date(Date.parse(currentAsOf + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
    const rates = { date, cny: 7.0312, inr: 88.41, source: `https://api.frankfurter.dev/v1/${date}?base=USD&symbols=CNY,INR` };
    const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const next = applyRates(source, rates);
    assert.match(next.source, /const RATE_USD_CNY = 7\.03;/);
    assert.match(next.source, /const RATE_INR_CNY = 7\.0312 \/ 88\.41;/);
    assert.match(next.source, new RegExp(`rateAsOf: "${date}",`));
    assert.match(next.source, new RegExp(`rateSource: "${literal(rates.source)}",`));
    assert.match(next.source, new RegExp(`\\{ group: "汇率参考（${date}）", urls: \\[\\n\\s*"${literal(rates.source)}",`));
    const diffLines = (a, b) => a.split("\n").filter((line, i) => line !== b.split("\n")[i]).length;
    assert.equal(diffLines(source, next.source), 8, "只改 8 行汇率相关内容（含两处注释与来源目录的汇率分组）");
    assert.throws(() => applyRates(source.replace("const RATE_USD_CNY", "const RATE_USD"), rates), /RATE_USD_CNY/);
    const response = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });
    const ok = { amount: 1, base: "USD", date, rates: { CNY: 7.0312, INR: 88.41 } };
    assert.deepEqual(await fetchRates({ fetcher: response(ok) }), rates);
    await assert.rejects(fetchRates({ fetcher: response({ ...ok, rates: { CNY: 70, INR: 88 } }) }), /超出合理范围/);
    await assert.rejects(fetchRates({ fetcher: response(ok, 503) }), /HTTP 503/);
    await assert.rejects(fetchRates({ fetcher: response({ ...ok, base: "EUR" }) }), /格式不符/);
    await assert.rejects(fetchRates({ date: "2026/10/09", fetcher: response(ok) }), /YYYY-MM-DD/);
    assert.deepEqual(parseRateArgs(["--date", "2026-10-09", "--dry-run"]), { dryRun: true, date: "2026-10-09" });
    assert.throws(() => parseRateArgs(["--bogus"]), /用法/);
    const temporaryRoot = realTempRoot();
    const root = fs.mkdtempSync(path.join(temporaryRoot, "coding-plan-tools-test-"));
    try {
      /* 校验器除数据外还检查页面入口与样式、字体等应用文件是否存在。 */
      for (const name of ["index.html", "src", "data/sources", "public"]) fs.cpSync(path.join(repo, name), path.join(root, name), { recursive: true });
      const dataFile = path.join(root, "data/sources/data.js");
      const preview = await updateRates(root, { fetcher: response(ok), dryRun: true });
      assert.equal(preview.changed, true); assert.equal(preview.written, 0);
      assert.equal(fs.readFileSync(dataFile, "utf8"), source, "预览不写文件");
      const written = await updateRates(root, { fetcher: response(ok) });
      assert.equal(written.written, 1);
      assert.equal(fs.readFileSync(dataFile, "utf8"), next.source);
      assert.equal((await updateRates(root, { fetcher: response(ok) })).written, 0, "同值不重复写入");
      await assert.rejects(updateRates(root, { fetcher: response({ ...ok, date: "2026-09-01" }) }), /拒绝回退/);
      assert.equal(fs.existsSync(path.join(root, "data/audit/.pricing.lock")), false, "完成后释放锁");
    } finally {
      if (path.dirname(root) !== temporaryRoot) throw new Error("拒绝清理未知测试目录");
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
  await test("--stale-days：页面汇率不变且未满天数时不写入，满天数或页面汇率变化时照常更新", async () => {
    const repo = path.resolve(__dirname, "../..");
    const source = fs.readFileSync(path.join(repo, "data/sources/data.js"), "utf8");
    const currentAsOf = /rateAsOf: "(\d{4}-\d{2}-\d{2})"/.exec(source)[1];
    const shown = Number(/const RATE_USD_CNY = ([\d.]+);/.exec(source)[1]);
    const day = (offset) => new Date(Date.parse(currentAsOf + "T00:00:00Z") + offset * 86400000).toISOString().slice(0, 10);
    const response = (date, cny) => async () => new Response(JSON.stringify({ amount: 1, base: "USD", date, rates: { CNY: cny, INR: 88.41 } }));
    assert.deepEqual(parseRateArgs(["--stale-days", "7"]), { dryRun: false, date: "", staleDays: 7 });
    for (const bad of [["--stale-days"], ["--stale-days", "0"], ["--stale-days", "366"], ["--stale-days", "x"]]) assert.throws(() => parseRateArgs(bad), /用法/);
    const temporaryRoot = realTempRoot();
    const root = fs.mkdtempSync(path.join(temporaryRoot, "coding-plan-tools-test-"));
    try {
      for (const name of ["index.html", "src", "data/sources", "public"]) fs.cpSync(path.join(repo, name), path.join(root, name), { recursive: true });
      const dataFile = path.join(root, "data/sources/data.js");
      /* 两位小数后与页面现值相同：只有日期和印度卢比变化。 */
      const sameShown = shown + 0.001;
      const skipped = await updateRates(root, { fetcher: response(day(6), sameShown), staleDays: 7 });
      assert.equal(skipped.skipped, true); assert.equal(skipped.written, 0); assert.equal(skipped.ageDays, 6);
      assert.equal(fs.readFileSync(dataFile, "utf8"), source, "未满天数的同值汇率不写入");
      const aged = await updateRates(root, { fetcher: response(day(7), sameShown), staleDays: 7 });
      assert.equal(aged.skipped, undefined); assert.equal(aged.written, 1);
      assert.match(fs.readFileSync(dataFile, "utf8"), new RegExp(`rateAsOf: "${day(7)}"`));
      const moved = await updateRates(root, { fetcher: response(day(8), shown + 0.05), staleDays: 7 });
      assert.equal(moved.written, 1, "页面汇率变化时不论天数都更新");
    } finally {
      if (path.dirname(root) !== temporaryRoot) throw new Error("拒绝清理未知测试目录");
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
  await test("CI 没有项目关联文件时读 VERCEL_ORG_ID / VERCEL_PROJECT_ID，本机关联文件优先", () => fixture(async (root) => {
    const environment = { VERCEL_ORG_ID: "team_env", VERCEL_PROJECT_ID: "prj_env", DEPLOY_SHA: "a".repeat(40) };
    assert.equal((await deployment(root, ["--prod"], { build: fakeBuild, environment })).body.project, "prj_fixture", "已有 .vercel/project.json 时不被环境变量覆盖");
    fs.unlinkSync(path.join(root, ".vercel/project.json"));
    const job = await deployment(root, ["--prod"], { build: fakeBuild, environment });
    assert.equal(job.body.project, "prj_env"); assert.equal(job.team, "?teamId=team_env");
    assert.equal(job.body.name, "coding-plan-comparison"); assert.equal(job.body.target, "production");
    assert.equal(job.body.meta?.sourceCommit, environment.DEPLOY_SHA);
    await assert.rejects(deployment(root, ["--prod"], { build: fakeBuild, environment: { ...environment, DEPLOY_SHA: "main" } }), /DEPLOY_SHA/);
    await assert.rejects(deployment(root, ["--prod"], { build: fakeBuild, environment: { VERCEL_PROJECT_ID: "prj_env" } }), /VERCEL_ORG_ID/);
  }));
  await test("超出 10 MB 的站点按文件摘要创建部署，只补传缺少的公开内容一次", () => fixture(async (root, write) => {
    const bytes = Buffer.alloc(4 * 1024 * 1024, 0xab);
    const digest = require("node:crypto").createHash("sha1").update(bytes).digest("hex");
    write("js/large-a.js", bytes);
    write("js/large-b.js", bytes);
    const calls = [];
    const result = await deploySite(root, ["--prod"], { build: fakeBuild, token: "mock-token", environment: { DEPLOY_SHA:"a".repeat(40) },
      fetcher: async (url, init) => {
        const route = new URL(String(url));
        calls.push(route.pathname);
        assert.equal(route.search, "?teamId=team_fixture");
        assert.equal(init.method, "POST");
        assert.equal(new Headers(init.headers).get("authorization"), "Bearer mock-token");
        if (route.pathname === "/v2/files") {
          assert.equal(new Headers(init.headers).get("x-vercel-digest"), digest);
          assert.equal(new Headers(init.headers).get("content-type"), "application/octet-stream");
          assert.deepEqual(init.body, bytes);
          return new Response(null, {status: 200});
        }
        const json = String(init.body);
        assert.ok(Buffer.byteLength(json) < 10000, "创建请求只应包含清单，不能把站点编码进 JSON");
        const manifest = JSON.parse(json);
        assert.equal(manifest.target, "production");
        assert.equal(manifest.meta.sourceCommit, "a".repeat(40));
        assert.equal(manifest.files.filter(f => f.sha === digest && f.size === bytes.length).length, 2);
        if (calls.length === 1) return Response.json({ error: {code:"missing_files", missing:[digest, digest]} }, {status:400});
        return Response.json({ id:"dpl_uploaded", readyState:"READY" });
      } });
    assert.equal(result.readyState, "READY");
    assert.deepEqual(calls, ["/v13/deployments", "/v2/files", "/v13/deployments"]);
  }));
  await test("只为文件上传重试限流和临时错误，重试耗尽不再创建部署", () => fixture(async root => {
    let creates = 0, uploads = 0;
    const waits = [];
    await assert.rejects(deploySite(root, [], { build: fakeBuild, token:"mock-token",
      wait:async (ms, value) => { waits.push(ms); return value; },
      fetcher:async (url, init) => {
        if (String(url).includes("/v2/files")) {
          uploads++;
          return uploads === 1 ? new Response("", {status:429,headers:{"Retry-After":"4"}}) : new Response("超时", {status:503});
        }
        creates++;
        const sha = JSON.parse(String(init.body)).files[0].sha;
        return Response.json({error:{code:"missing_files", missing:[sha]}}, {status:400});
      },
    }), /503.*超时/);
    assert.equal(creates, 1);
    assert.equal(uploads, 3);
    assert.deepEqual(waits, [4000,2000]);
  }));
  await test("不上传清单外的文件，拒绝上传失败或补传后仍缺文件的部署", () => fixture(async root => {
    for (const cause of ["unexpected", "failed", "again"]) {
      let creates = 0, uploads = 0;
      const deploy = deploySite(root, [], { build: fakeBuild, token: "mock-token", fetcher: async (url, init) => {
        if (String(url).includes("/v2/files")) {
          uploads++;
          if (cause === "failed") return Response.json({ error:{message:"拒绝 mock-token"} }, {status:403});
          return new Response("{}");
        }
        creates++;
        const sha = JSON.parse(String(init.body)).files[0].sha;
        return Response.json({ error:{code:"missing_files", message:"仍缺少内容", missing:[cause === "unexpected" ? "../outside" : sha]} }, {status:400});
      } });
      await assert.rejects(deploy, cause === "unexpected" ? /清单/ : cause === "failed" ? /403.*拒绝 \[redacted\]/ : /400.*仍缺少内容/);
      assert.equal(creates, cause === "again" ? 2 : 1);
      assert.equal(uploads, cause === "unexpected" ? 0 : 1);
    }
  }));
  await test("部署网络超时拒绝会向调用方失败，且不会启动轮询", () => fixture(async (root) => {
    let requests = 0, waits = 0;
    const timeout = new Error("timeout fixture"); timeout.name = "TimeoutError";
    await assert.rejects(deploySite(root, [], { build: fakeBuild, token: "mock-token", wait: async (_ms, value) => { waits++; return value; }, fetcher: async (_url, init) => {
      requests++;
      assert.ok(init.signal instanceof AbortSignal);
      throw timeout;
    } }), (error) => error === timeout);
    assert.equal(requests, 1); assert.equal(waits, 0);
  }));
  await test("部署到最后一次轮询仍BUILDING才超时，并保留部署ID供后续检查", () => fixture(async (root) => {
    let requests = 0, waits = 0;
    await assert.rejects(deploySite(root, [], { build: fakeBuild, token: "mock-token", wait: async (ms, value) => { assert.equal(ms, 2000); waits++; return value; },
      fetcher: async () => { requests++; return new Response(JSON.stringify({ id: "dpl_pending", readyState: "BUILDING" })); }
    }), /部署尚未 READY.*dpl_pending/);
    assert.equal(requests, 121); assert.equal(waits, 120);
  }));
  await test("最后一次状态查询的READY、ERROR、CANCELED仍须处理，不误报轮询超时", () => fixture(async (root) => {
    for (const state of ["READY", "ERROR", "CANCELED"]) {
      let requests = 0, waits = 0;
      const result = deploySite(root, [], { build: fakeBuild, token: "mock-token", wait: async (_ms, value) => { waits++; return value; }, fetcher: async () => {
        requests++;
        return new Response(JSON.stringify({ id: "dpl_last", readyState: requests === 121 ? state : "BUILDING", url: "last.vercel.app",
          ...(state === "ERROR" ? { errorMessage: "final build fixture failed" } : {}) }));
      } });
      if (state === "READY") {
        const ready = await result;
        assert.equal(ready.readyState, "READY"); assert.equal(ready.url, "last.vercel.app");
      } else await assert.rejects(result, state === "ERROR" ? /部署未成功：final build fixture failed/ : /部署未成功：CANCELED/);
      assert.equal(requests, 121); assert.equal(waits, 120);
    }
  }));
  await test("staging与部署清单只包含公共资产，不复用旧output或工具源码", () => fixture(async (root, write) => {
    write(".vercel/output/static/old-secret.js", "old"); write("scripts/private.js", "private");
    const site = await stage(root);
    assert.ok(site.files.includes("index.html") && site.files.includes("vercel.json"));
    assert.ok(site.files.every((file) => !file.startsWith("scripts") && !file.startsWith(".vercel")));
    const job = await deployment(root, ["--prod"], { build: fakeBuild });
    assert.equal(job.body.project, "prj_fixture");
    assert.equal(job.body.target, "production");
    assert.equal(job.body.files.some((file) => file.file.includes("old-secret")), false);
    let requests = 0;
    const dry = await deploySite(root, ["--dry-run"], { build: fakeBuild, fetcher: async () => { requests++; throw new Error("不得请求网络"); } });
    assert.equal(dry.dryRun, true); assert.equal(requests, 0);
    const urls = [];
    const ready = await deploySite(root, [], { build: fakeBuild, token: "mock-token", wait: async () => undefined,
      fetcher: async (url) => { urls.push(String(url)); return new Response(JSON.stringify(urls.length === 1 ? { id: "dpl_mock", readyState: "BUILDING" } : { id: "dpl_mock", readyState: "READY", url: "mock.vercel.app" })); } });
    assert.equal(ready.readyState, "READY"); assert.equal(urls.length, 2);
  }));
  await test("新克隆无项目关联也能dry-run，token不能代替项目ID", () => fixture(async (root) => {
    fs.unlinkSync(path.join(root, ".vercel/project.json"));
    const dry = await deploySite(root, ["--dry-run"], { build: fakeBuild, fetcher: async () => { throw new Error("不得联网"); } });
    assert.equal(dry.dryRun, true);
    assert.ok(dry.files.includes("index.html"));
    await assert.rejects(deploySite(root, ["--prod"], { build: fakeBuild, token:"fixture-token", environment: {} }), /projectId\/orgId/);
    await assert.rejects(deploySite(root, ["--dry-run", "--bad"]), /用法/);
  }));
  await test("认证优先级 env/options/已知CLI auth，缺失或非法文件不扫描其他凭据", () => fixture(async (root, write) => {
    const appData = path.join(root, "roaming");
    const auth = "roaming/com.vercel.cli/Data/auth.json";
    write(auth, '{"token":"cli-fixture"}');
    assert.equal(resolveDeploymentToken({ token: "option-fixture" }, { APPDATA: appData, VERCEL_TOKEN: "env-fixture" }), "env-fixture");
    assert.equal(resolveDeploymentToken({ token: "option-fixture" }, { APPDATA: appData }), "option-fixture");
    assert.equal(resolveDeploymentToken({}, { APPDATA: appData }), "cli-fixture");
    write(auth, "malformed auth json");
    assert.equal(resolveDeploymentToken({}, { APPDATA: appData }), undefined);
    fs.unlinkSync(path.join(root, auth));
    write("roaming/com.vercel.cli/auth.json", '{"token":"must-not-read"}');
    assert.equal(resolveDeploymentToken({}, { APPDATA: appData }), undefined);
    assert.equal(resolveDeploymentToken({}, {}), undefined);
  }));
  await test("dry-run不读取认证，CLI回退仅用于授权头且响应/错误不会泄漏token", () => fixture(async (root, write) => {
    const token = "private-mock-credential";
    const auth = path.join(root, "roaming/com.vercel.cli/Data/auth.json");
    write("roaming/com.vercel.cli/Data/auth.json", JSON.stringify({ token }));
    const previousAppData = process.env.APPDATA, previousToken = process.env.VERCEL_TOKEN;
    const originalRead = fs.readFileSync;
    let authReads = 0;
    try {
      process.env.APPDATA = path.join(root, "roaming");
      delete process.env.VERCEL_TOKEN;
      fs.readFileSync = /** @type {typeof fs.readFileSync} */ ((file, options) => {
        if (String(file) === auth) authReads++;
        return originalRead(file, options);
      });
      await deploySite(root, ["--dry-run"], { build: fakeBuild, fetcher: async () => { throw new Error("不得请求网络"); } });
      assert.equal(authReads, 0);
      for (const failure of ["http", "terminal", "transport"]) {
        await assert.rejects(deploySite(root, [], { build: fakeBuild, fetcher: async (_url, init) => {
          assert.equal(new Headers(init.headers).get("Authorization"), "Bearer " + token);
          assert.equal(String(init.body || "").includes(token), false);
          if (failure === "transport") throw new Error("network fixture " + token);
          return new Response(JSON.stringify(failure === "http" ? { error: { message: "denied " + token } } :
            { id: "dpl_secret", readyState: "ERROR", errorMessage: "failed " + token }), { status: failure === "http" ? 403 : 200 });
        } }), (error) => error instanceof Error && error.message.includes("[redacted]") && !String(error.stack).includes(token));
      }
      const ready = await deploySite(root, [], { build: fakeBuild, fetcher: async () => new Response(JSON.stringify({ id: "dpl_safe", readyState: "READY",
        url: "mock.vercel.app", errorMessage: token })) });
      assert.equal(JSON.stringify(ready).includes(token), false);
      assert.equal(authReads, 4);
    } finally {
      fs.readFileSync = originalRead;
      if (previousAppData === undefined) delete process.env.APPDATA; else process.env.APPDATA = previousAppData;
      if (previousToken === undefined) delete process.env.VERCEL_TOKEN; else process.env.VERCEL_TOKEN = previousToken;
    }
  }));
  await test("deploySite 传递自定义 environment，/@fs/ 路径规范化同时阻断 POSIX 与 Windows 私有越权", () => fixture(async (root, write) => {
    const previousToken = process.env.VERCEL_TOKEN;
    try {
      process.env.VERCEL_TOKEN = "host-token-should-not-leak";
      await assert.rejects(
        deploySite(root, [], { build: fakeBuild, environment: {}, fetcher: async () => { throw new Error("不得使用宿主 token"); } }),
        /部署需要 VERCEL_TOKEN/
      );
    } finally {
      if (previousToken === undefined) delete process.env.VERCEL_TOKEN; else process.env.VERCEL_TOKEN = previousToken;
    }
    const { publicAssets } = await import("../../scripts/build/vite-assets.mjs");
    write("data/audit/secret.js", "export const secret = 1;");
    const handlers = [];
    publicAssets({ root }).configureServer({ middlewares: { use(fn) { handlers.push(fn); } } });
    const auditAbs = path.join(root, "data/audit/secret.js").replace(/\\/g, "/");
    for (const url of [`/@fs/${auditAbs}`, "/@fs/etc/passwd", "/@fs/nonexistent/private.js"]) {
      let status = 0, passedThrough = false;
      await handlers[0]({ url }, { set statusCode(code) { status = code; }, end() {} }, () => { passedThrough = true; });
      assert.equal(status, 403, url + " 应返回 403");
      assert.equal(passedThrough, false, url + " 不得放行到 Vite");
    }
  }));
  console.log("工具回归：" + passed + " 通过");
}
if (require.main === module) main().catch((error) => { console.error(error); process.exitCode = 1; });
module.exports = { main };
