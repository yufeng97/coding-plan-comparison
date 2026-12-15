#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { stageSite } = require("./stage-site");
const { prerenderIndex } = require("./prerender");

const repositoryRoot = path.resolve(__dirname, "..", "..");
/* 预渲染在页面虚拟 DOM 中运行本仓库的页面脚本，只适用于发布本仓库；其他工作区（如测试夹具）不预渲染。
   build 默认是 Vite 构建，测试可传入替身。 */
/** @param {string} workspace @param {{ build?: (outDir: string, root: string) => Promise<void> }} [options] */
function stageOptions(workspace, options = {}) {
  return { build: options.build, prerender: path.resolve(workspace) === repositoryRoot ? prerenderIndex : undefined };
}

/** 本机读取 `npx vercel link` 写入的 .vercel/project.json；没有该文件时（如 GitHub Actions）使用
 * Vercel CLI 同名环境变量 VERCEL_ORG_ID / VERCEL_PROJECT_ID（可选 VERCEL_PROJECT_NAME）。
 * @param {string} root @param {NodeJS.ProcessEnv} environment */
function projectLink(root, environment) {
  const projectFile = path.join(root, ".vercel", "project.json");
  try { return JSON.parse(fs.readFileSync(projectFile, "utf8")); }
  catch (error) {
    if (!error || error.code !== "ENOENT") throw error;
    if (environment.VERCEL_ORG_ID && environment.VERCEL_PROJECT_ID) {
      return { orgId: environment.VERCEL_ORG_ID, projectId: environment.VERCEL_PROJECT_ID, projectName: environment.VERCEL_PROJECT_NAME };
    }
    throw new Error("未找到 .vercel/project.json 项目关联：请先在项目根目录运行 `npx vercel link`，或在 CI 中提供 VERCEL_ORG_ID 与 VERCEL_PROJECT_ID；认证 token 不能代替 projectId/orgId");
  }
}

/** Fresh public assets only; never reads or deploys .vercel/output.
 * Vercel API reference: https://vercel.com/docs/rest-api/deployments/create-a-new-deployment */
/** @param {{ build?: (outDir: string, root: string) => Promise<void>, environment?: NodeJS.ProcessEnv }} [options] */
async function deployment(workspace, args = [], options = {}) {
  if (args.some((arg) => !["--prod", "--dry-run"].includes(arg))) throw new Error("用法：npm run deploy -- [--prod] [--dry-run]");
  const root = path.resolve(workspace);
  const environment = options.environment || process.env;
  const project = projectLink(root, environment);
  const sha = environment.DEPLOY_SHA;
  if (sha && !/^[0-9a-f]{40}$/.test(sha)) throw new Error("DEPLOY_SHA 需要完整的 Git 提交 SHA");
  if (!project.projectId || !project.orgId) throw new Error("根目录 .vercel/project.json 缺少项目关联");
  const site = await stageSite(root, stageOptions(root, options));
  const team = project.orgId.startsWith("team_") ? "?teamId=" + encodeURIComponent(project.orgId) : "";
  // 创建部署只提交清单。文件内容取自这次构建的同一份快照，不能按远端返回的路径读盘。
  const contents = new Map();
  const files = site.files.map(file => {
    const bytes = fs.readFileSync(path.join(site.directory, file));
    const digest = createHash("sha1").update(bytes).digest("hex");
    contents.set(digest, bytes);
    return { file: file.split(path.sep).join("/"), sha: digest, size: bytes.byteLength };
  });
  const body = { name: project.projectName || "coding-plan-comparison", project: project.projectId, files,
    ...(sha ? { meta: { sourceCommit: sha } } : {}),
    projectSettings: { framework: null, buildCommand: null, installCommand: null, outputDirectory: "." },
    ...(args.includes("--prod") ? { target: "production" } : {}) };
  return { url: "https://api.vercel.com/v13/deployments" + team, team, body, contents, files: site.files };
}

/** Read only the known Windows CLI auth location; tokens never enter messages or artifacts.
 * @param {{token?:string}} options
 * @param {NodeJS.ProcessEnv} environment */
function resolveDeploymentToken(options = {}, environment = process.env) {
  if (environment.VERCEL_TOKEN) return environment.VERCEL_TOKEN;
  if (options.token) return options.token;
  if (!environment.APPDATA) return undefined;
  const file = path.join(environment.APPDATA, "com.vercel.cli", "Data", "auth.json");
  try {
    const auth = JSON.parse(fs.readFileSync(file, "utf8"));
    return typeof auth.token === "string" && auth.token.trim() ? auth.token : undefined;
  } catch { return undefined; }
}

/** @param {{token?:string,fetcher?:typeof fetch,wait?:typeof delay,build?:(outDir: string, root: string) => Promise<void>,environment?:NodeJS.ProcessEnv}} options */
async function deploySite(workspace, args = [], options = {}) {
  if (args.some((arg) => !["--prod", "--dry-run"].includes(arg))) throw new Error("用法：npm run deploy -- [--prod] [--dry-run]");
  if (args.includes("--dry-run")) return { dryRun: true, files: (await stageSite(path.resolve(workspace), stageOptions(workspace, options))).files };
  const token = resolveDeploymentToken(options, options.environment);
  if (!token) throw new Error("部署需要 VERCEL_TOKEN、调用者 token 或已登录的 Windows Vercel CLI；--dry-run 只验证公共文件清单");
  const job = await deployment(workspace, args, options);
  const fetcher = options.fetcher || fetch;
  const wait = options.wait || delay;
  const redact = (value) => String(value).split(token).join("[redacted]");
  try {
    // https://vercel.com/docs/rest-api/deployments/upload-deployment-files
    // 上传按摘要幂等。只重试限流和临时服务错误，不盲目重试创建生产部署。
    const upload = async digest => {
      for (let attempt = 0; ; attempt++) {
        const response = await fetcher("https://api.vercel.com/v2/files" + job.team, {
          method: "POST", body: job.contents.get(digest), signal: AbortSignal.timeout(30000),
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/octet-stream", "x-vercel-digest": digest },
        });
        const text = await response.text();
        if (response.ok) return;
        if (attempt >= 2 || (response.status !== 429 && response.status < 500))
          throw new Error("Vercel 上传 " + response.status + "：" + redact(text).slice(0, 240));
        const seconds = Number(response.headers.get("retry-after"));
        await wait(seconds > 0 ? Math.min(seconds, 60) * 1000 : 1000 * 2 ** attempt);
      }
    };
    const request = async (url, init = {}, allowMissing = false) => {
      const response = await fetcher(url, { ...init, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, signal: AbortSignal.timeout(30000) });
      /* 网关错误可能返回 HTML；先读文本再解析，错误信息保留 HTTP 状态码。 */
      const text = await response.text();
      let parsed;
      try { parsed = JSON.parse(text); }
      catch { throw new Error("Vercel " + response.status + "：响应不是 JSON（" + redact(text.replace(/\s+/g, " ").trim().slice(0, 120)) + "）"); }
      const result = /** @type {{id?:string,readyState?:string,url?:string,errorMessage?:string,error?:{code?:string,message?:string,missing?:string[]},dryRun?:boolean,files?:string[]}} */ (JSON.parse(redact(JSON.stringify(parsed))));
      if (allowMissing && response.status === 400 && result.error?.code === "missing_files") return result;
      if (!response.ok) throw new Error("Vercel " + response.status + "：" + (result.error?.message || "请求失败"));
      return result;
    };
    const create = { method: "POST", body: JSON.stringify(job.body) };
    let result = await request(job.url, create, true);
    if (result.error?.code === "missing_files") {
      const missing = result.error.missing;
      if (!Array.isArray(missing) || !missing.length || missing.some(sha => !job.contents.has(sha)))
        throw new Error("Vercel 返回的缺失文件与本次部署清单不符");
      const digests = [...new Set(missing)];
      const concurrency = 6;
      for (let i = 0; i < digests.length; i += concurrency) {
        await Promise.all(digests.slice(i, i + concurrency).map(upload));
      }
      result = await request(job.url, create);
    }
    if (!result.id) throw new Error("Vercel 未返回部署 ID");
    for (let attempt = 0; attempt <= 120; attempt++) {
      if (result.readyState === "READY") return result;
      if (["ERROR", "CANCELED"].includes(result.readyState)) throw new Error("Vercel 部署未成功：" + (result.errorMessage || result.readyState));
      if (attempt === 120) break;
      await wait(2000);
      result = await request("https://api.vercel.com/v13/deployments/" + encodeURIComponent(result.id) + job.team);
    }
    throw new Error("部署尚未 READY，请到 Vercel 项目检查状态：" + result.id);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes(token)) throw error;
    /* 重建错误对象脱敏消息，但保留原始堆栈的调用链部分（首行含消息，去掉后重接） */
    const safeError = new Error(redact(message));
    if (error instanceof Error) {
      safeError.name = error.name;
      const stackLines = (error.stack || "").split("\n");
      safeError.stack = stackLines[0].includes(token)
        ? [safeError.toString(), ...stackLines.slice(1)].join("\n")
        : error.stack;
    }
    throw safeError;
  }
}
if (require.main === module) deploySite(path.resolve(__dirname, "..", ".."), process.argv.slice(2))
  .then((result) => console.log(result.dryRun ? "✅ 已验证 " + result.files.length + " 个公共文件；未发起部署" : "✅ READY：https://" + result.url))
  .catch((error) => { console.error(error.message); process.exitCode = 1; });
module.exports = { deployment, deploySite, resolveDeploymentToken };
