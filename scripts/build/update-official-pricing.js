"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { fetchOfficialSource } = require("../news/network");
const { loadRepoData } = require("../lib/load-data");
const { syncPricingAudit } = require("./sync-pricing-audit");
const { buildAudit: openCode } = require("./update-official-go");
const s = require("./official-pricing/subscriptions");
const m = require("./official-pricing/model-prices");

const c = require("./official-pricing/catalog-plans");

const extra = require("./official-pricing/more-subscriptions");
const feeds = [
  {
    vendor: "腾讯云 TokenHub",
    url: "https://cloud.tencent.com/document/product/1823/130060",
    cur: "CNY",
    parse: extra.tencent,
  },
  {
    vendor: "腾讯云（LKEAP 知识引擎）",
    url: "https://cloud.tencent.com/document/product/1823/130092",
    cur: "CNY",
    parse: extra.lkeap,
  },
  {
    vendor: "讯飞星辰 MaaS",
    url: "https://www.xfyun.cn/doc/spark/CodingPlan.html",
    cur: "CNY",
    parse: extra.xfyun,
  },
  {
    vendor: "Lovable",
    url: "https://docs.lovable.dev/introduction/subscription-plans.md",
    parse: extra.lovable,
  },
  {
    vendor: "AWS",
    url: "https://aws.amazon.com/q/developer/pricing/",
    parse: extra.aws,
  },
  {
    vendor: "Factory (Droid)",
    url: "https://factory.com/pricing",
    parse: extra.factory,
  },
  {
    vendor: "Canopy Wave",
    url: "https://canopywave.com/codingplan",
    parse: extra.canopy,
  },
  {
    vendor: "Mistral",
    url: "https://mistral.ai/pricing/",
    parse: extra.mistral,
  },
  {
    vendor: "火山引擎方舟（字节）",
    url: "https://docs.volcengine.com/docs/ark/coding-plan-personal-plan-overview?lang=zh",
    cur: "CNY",
    parse: s.ark,
  },
  {
    vendor: "MiniMax",
    url: "https://platform.minimax.cn/docs/m-plan/token-plan-notice.md",
    cur: "CNY",
    renewalOnly: true,
    parse: s.minimax,
  },
  {
    vendor: "小米 MiMo",
    url: "https://mimo.mi.com/docs/zh-CN/price/token-plan",
    cur: "CNY",
    parse: c.mimo,
  },
  {
    vendor: "阿里云 Qoder CN（原通义灵码）",
    url: "https://help.aliyun.com/zh/lingma/billing-description",
    cur: "CNY",
    parse: c.qoder,
  },
  {
    vendor: "ZenMux",
    url: "https://zenmux.ai/docs/guide/subscription.html",
    parse: c.zenmux,
  },
  {
    vendor: "xAI",
    url: "https://docs.grok.com/x-subscription/pricing",
    parse: c.xai,
  },
  { vendor: "Zed", url: "https://zed.dev/pricing", parse: c.zed },
  {
    vendor: "Cline",
    url: "https://docs.cline.bot/getting-started/clinepass.md",
    parse: c.cline,
    retiredPlanId: "plan-0118",
  },
  {
    vendor: "Augment Code",
    url: "https://docs.augmentcode.com/models/token-based-pricing.md",
    parse: c.augment,
  },
  { vendor: "AWS Kiro", url: "https://kiro.dev/pricing/", parse: s.kiro },
  { vendor: "Kimchi", url: "https://kimchi.dev/pricing", parse: s.kimchi },
  {
    vendor: "GitHub Copilot",
    url: "https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans",
    parse: s.copilot,
  },
  {
    vendor: "Z.ai",
    url: "https://docs.z.ai/devpack/overview.md",
    parse: (raw) => s.glm(raw, false),
  },
  {
    vendor: "智谱 BigModel",
    url: "https://docs.bigmodel.cn/cn/coding-plan/overview.md",
    cur: "CNY",
    parse: (raw) => s.glm(raw, true),
  },
  {
    vendor: "智谱 BigModel",
    url: "https://docs.bigmodel.cn/cn/coding-plan/team.md",
    cur: "CNY",
    parse: m.teamGlm,
  },
  {
    vendor: "OpenAI",
    url: "https://learn.chatgpt.com/docs/pricing.md",
    parse: s.openai,
  },
  {
    vendor: "Meta",
    url: "https://dev.meta.ai/docs/muse-code/subscriptions",
    parse: s.meta,
  },
  {
    vendor: "Freebuff",
    url: "https://freebuff.com/plans",
    parse: s.freebuff,
  },
  {
    vendor: "Sourcegraph Amp",
    url: "https://ampcode.com/pricing",
    parse: s.amp,
  },
  {
    vendor: "Anthropic",
    url: "https://claude.com/pricing",
    parse: m.anthropicPlans,
  },
  {
    vendor: "Anthropic",
    url: "https://platform.claude.com/docs/en/about-claude/pricing.md",
    parse: m.anthropicApi,
  },
  {
    vendor: "OpenAI",
    url: "https://developers.openai.com/api/docs/pricing.md",
    parse: m.openaiApi,
  },
  {
    vendor: "Google",
    url: "https://aistudio.google.com/docs/pricing.md",
    parse: m.googleApi,
  },
];
async function download(url) {
  const r = await fetchOfficialSource(url, {
    timeoutMs: 25000,
    maxBytes: 8 * 1024 * 1024,
    headers: {
      "User-Agent":
        "CodingPlanComparison/1.0 (+https://github.com/yufeng97/coding-plan-comparison)",
    },
  });
  if (r.response.status !== 200)
    throw new Error(`官方响应状态异常（HTTP ${r.response.status}）`);
  if (r.finalURL !== url)
    throw new Error(`官方地址已跳转至 ${r.finalURL}`);
  if (!r.text.trim())
    throw new Error("官方响应正文为空");
  return r.text;
}
async function downloadCatalog(url) {
  const result = await fetchOfficialSource(url, {
    timeoutMs: 15000,
    maxBytes: 4 * 1024 * 1024,
    headers: {
      Accept: "text/html, application/ld+json;q=0.9",
      "User-Agent":
        "CodingPlanComparison/1.0 (+https://github.com/yufeng97/coding-plan-comparison)",
    },
  });
  if (result.response.status !== 200) throw Error(`官方响应状态异常（HTTP ${result.response.status}）`);
  if (result.finalURL !== url) throw Error("官方页面重定向：" + result.finalURL);
  if (!result.text.trim()) throw Error("官方响应正文为空");
  return result.text;
}
function auditFeed(feed, raw, data, now) {
  const checkedAt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const records = [],
    sources = [];
  const seen = new Set();
  const observations = [];
  for (const fact of feed.parse(raw, now)) {
    const isPlan = fact.kind === "plan",
      key = isPlan ? fact.id : feed.vendor + "|" + fact.name;
    if (seen.has(key)) throw new Error("重复身份 " + key);
    seen.add(key);
    const matches = (isPlan ? data.PLANS : data.API_PRICES).filter(
      (p) =>
        p.vendor === feed.vendor &&
        (isPlan ? p.id === fact.id : p.model === fact.name),
    );
    const item = matches[0];
    if (
      matches.length !== 1 ||
      item.cur !== (feed.cur || "USD") ||
      (isPlan &&
        (item.plan !== fact.name ||
          item.seat !== fact.seat ||
          item.availability ||
          data.isRetiredPlan?.(item) ||
          !!item.renewalOnly !== !!feed.renewalOnly ||
          item.billingUnit))
    )
      throw new Error("正式套餐身份、计费单位或可售状态有变：" + key);
    const allowed = isPlan
      ? [
          "priceM",
          "priceY",
          "annualTotal",
          "quota",
          ...(feed.renewalOnly ? ["note"] : []),
        ]
      : ["inUSD", "outUSD", "apiCache"];
    for (const [field, value] of Object.entries(fact.patch)) {
      if (
        !allowed.includes(field) ||
        (["quota", "note"].includes(field)
          ? typeof value !== "string" || !value.trim()
          : typeof value !== "number" || !Number.isFinite(value) || value < 0)
      )
        throw new Error("字段或计费数值非法：" + key + "/" + field);
    }
    if (
      isPlan &&
      (item.sameAs ||
        item.autoRenewMonthly != null ||
        item.singleMonthPrice != null) &&
      "priceM" in fact.patch &&
      item.priceM !== fact.patch.priceM
    )
      throw new Error("关联价格或特殊续费需要另行核对：" + key);
    for (const field of ["quota", "note"]) {
      const pattern = fact[field + "Prefix"];
      if (!pattern) continue;
      const prefix = pattern.exec(item[field] || "");
      if (!prefix || prefix.index !== 0)
        throw Error("现有字段不能独立替换，须复核：" + key + "/" + field);
      fact.patch[field] += item[field].slice(prefix[0].length);
    }
    // 周报需要保留未发生变化的核对字段，不能用增量写入数代替核查范围。
    if (isPlan) observations.push({ id: item.id, url: feed.url, fields: fact.patch,
      ...(feed.renewalOnly ? { availability: "renewal" } : {}) });
    const changes = Object.entries(fact.patch).filter(
      ([k, v]) => item[k] !== v,
    );
    if (!changes.length) continue;
    const hash = crypto
      .createHash("sha256")
      .update(JSON.stringify([feed.url, key, fact.evidence]))
      .digest("hex")
      .slice(0, 20);
    const source = {
      id: "official-" + hash,
      url: feed.url,
      evidence: fact.evidence,
      checkedAt,
      retrievedAt: now.toISOString(),
    };
    sources.push(source);
    records.push({
      kind: fact.kind,
      id: key,
      vendor: feed.vendor,
      name: fact.name,
      status: "changed",
      ...(isPlan && !("priceM" in fact.patch) && !("priceY" in fact.patch) && !("annualTotal" in fact.patch) ? { entitlementsOnly: true } : {}),
      checkedAt,
      sourceIds: [source.id],
      reason: "官方定价或用量表，与现有套餐、周期、币种及字段逐项核对。",
      old: Object.fromEntries(changes.map(([k]) => [k, item[k] ?? null])),
      patch: Object.fromEntries(changes),
    });
  }
  if (!seen.size) {
    // An explicit withdrawal notice may yield no purchasable offer. Only accept
    // that outcome when this source's sole plan has already been archived.
    const retired = feed.retiredPlanId && data.PLANS.find(p =>
      p.vendor === feed.vendor && p.id === feed.retiredPlanId &&
      (p.availability === "retired" || data.isRetiredPlan?.(p)));
    if (!retired) throw new Error("未读取到已登记的套餐或模型");
  }
  return { records, sources, observations, count: seen.size };
}
async function collect(
  data,
  now,
  read = download,
  readCatalog = read === download ? downloadCatalog : read,
) {
  const jobs = feeds.map((feed) => ({
    name: feed.vendor + " " + feed.url,
    optional: false,
    planCount: 0,
    run: async () => auditFeed(feed, await read(feed.url), data, now),
  }));
  jobs.push({
    name: "OpenCode Go",
    optional: false,
    planCount: 0,
    run: async () => {
      const [html, models] = await Promise.all(
        [
          "https://opencode.ai/docs/console/go/",
          "https://opencode.ai/inference/go/v1/models",
        ].map(read),
      );
      return {
        ...openCode(
          data.PLANS.filter((p) => !data.isRetiredPlan?.(p)),
          html,
          JSON.parse(models),
          now,
          true,
        ),
        count: 3,
      };
    },
  });
  jobs.push(
    ...require("./official-pricing/structured-offers").catalogJobs(
      data,
      now,
      readCatalog,
      auditFeed,
    ),
  );
  const results = new Array(jobs.length);
  let index = 0;
  async function worker() {
    while (index < jobs.length) {
      const i = index++,
        job = jobs[i];
      try {
        results[i] = await job.run();
      } catch (error) {
        results[i] = { error: job.name + " — " + error.message, pending: job.planCount || 0 };
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  const successful = results.filter((r) => !r.error);
  return {
    observations: successful.flatMap(r => r.observations || []),
    coverage: jobs.map((job, i) => ({
      name: job.name,
      count: results[i].count || 0,
      changed: results[i].records?.length || 0,
      ok: !results[i].error,
      optional: !!job.optional,
      pending: results[i].pending || 0,
      error: results[i].error,
    })),
    failures: results
      .filter((r, i) => r.error && !jobs[i].optional)
      .map((r) => r.error),
    count: successful.reduce((a, v) => a + v.count, 0),
    sources: successful
      .filter((r) => r.records.length)
      .flatMap((r) => r.sources),
    records: successful.flatMap((r) => r.records),
  };
}
async function main() {
  const root = path.resolve(__dirname, "../.."),
    now = new Date();
  const result = await collect(
    loadRepoData(root, ["PLANS", "API_PRICES", "isRetiredPlan"]),
    now,
  );
  if (result.records.length) {
    const dir = fs.mkdtempSync(
      path.join(root, "data/audit/.official-pricing-"),
    );
    try {
      const input = path.join(dir, "input.json");
      fs.writeFileSync(
        input,
        JSON.stringify({ sources: result.sources, records: result.records }),
      );
      syncPricingAudit(root, { incremental: true, input, now });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  console.log(
    "官方核价完成，核实 " +
      result.count +
      " 项，变更 " +
      result.records.length +
      " 项，主来源失败 " +
      result.failures.length +
      " 个，可选目录访问或解析失败 " +
      result.coverage.filter(s => s.optional && !s.ok).length +
      " 个。",
  );
  for (const source of result.coverage)
    console.log(
      (!source.ok ? "待重试 " : source.count ? "已核实 " : "无可核实报价 ") +
        source.name +
        "，核实 " +
        source.count +
        " 项，变更 " +
        source.changed +
        " 项" + (source.pending ? "，待复核 " + source.pending + " 项" : ""),
    );
  for (const error of result.failures) console.error(error);
  for (const entry of result.coverage.filter((s) => s.optional && !s.ok))
    console.warn(entry.error);
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      result.coverage
        .map(
          (s) =>
            "- " +
            s.name +
            " · " +
            (s.ok
              ? "核实 " +
                s.count +
                " 项，变更 " +
                s.changed +
                " 项" +
                (s.pending
                  ? "；缺少可唯一核实的结构化字段 " + s.pending + " 项"
                  : "")
              : "未核实，保留原值" + (s.optional ? "（官网目录巡检，待复核 " + s.pending + " 项）" : "")),
        )
        .join("\n") + "\n",
    );
  if (process.env.GITHUB_OUTPUT)
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      "failed_sources=" + result.failures.length + "\n",
    );
  // CI stages successful sources and reports unavailable sources in the separate health job.
  if (result.failures.length && !process.env.GITHUB_OUTPUT)
    process.exitCode = 1;
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { feeds, auditFeed, collect, download, downloadCatalog };
