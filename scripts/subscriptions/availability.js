"use strict";
const { rule, listed, monthly, quota, restriction } = require("./details");

// 仅适用于下面审核过的现行订购说明和价目表。主解析器必须同时从同页识别出本档，
// 还要找到对应方案的订购依据。不能因历史文档含价格或页面能打开就判定在售。
function current(page, ids, patterns) {
  return rule(page, ids, ({find,i,prior}) => {
    if (!prior.some(o => o.fields.priceM != null || o.fields.priceY != null || o.fields.quota))
      throw Error("缺少同页同档的独立字段证据");
    const pattern = Array.isArray(patterns) ? patterns[i] : patterns;
    find(pattern);
    return listed;
  });
}

module.exports = [
  // 这四个许可档位的美元标价有明确的客户类别，但“每 30 天”修饰的是额度。
  // 报告可供核对的金额和用量，不将许可费自动算作月费，也不推断能否新购。
  rule("https://www.jetbrains.com/help/ai-assistant/licensing-and-subscriptions.html", [128,129,130,131], ({find,i,plan}) => {
    const tab = i<2 ? "Individual use" : "Organizations \\(per-user model\\)";
    const m = find(new RegExp(tab+" License tier Price AI credits .{1,177}AI Pro \\$([\\d.]+) USD ([\\d,]+) AI credits per 30-days AI Ultimate \\$([\\d.]+) USD ([\\d,]+) AI credits per 30-days"));
    const j = i%2===0 ? 1 : 3;
    if (i<2) {
      // 个人额度已核实后比较同一 30 天窗口；未知的旧目录继续列为新证据。
      const label = "每 30 天 AI credits";
      const perThirtyDays = /每\s*30\s*天\s*([\d,]+)\s*AI credits/i;
      if (perThirtyDays.test(plan.quota))
        return { quota: quota(label, perThirtyDays, m[j+1]) };
      return { published: {label, unknown:/未公布固定额度|具体额度未公布/, value:m[j+1]} };
    }
    find(/Organizations are being migrated to JetBrains Central gradually/);
    return {lead:"组织旧按人许可标价 $"+m[j]+"，每 30 天 "+m[j+1]+" AI credits。向共享池迁移中，购买资格和付款周期待核。"};
  }),
  rule("https://www.jetbrains.com/store/ai/?billing=monthly&section=personal #JetBrains Personal", [128,129], ({find,i})=>{
    find(/AI Plans & Pricing .{1,145}For Individual Use For Organizations .{1,74}Monthly billing AI Free/);
    const m = find(new RegExp("AI "+["Pro","Ultimate"][i]+" [^$]{1,265}?\\d+ monthly AI credits (?:\\$([\\d.]+)|[\\d.]+ CNY) /per user, per month Buy"));
    // 若页面展示当地人民币价，不做汇率换算。
    return m[1] ? {...listed,...monthly(m[1])} : listed;
  }),
  rule("https://docs.z.ai/devpack/transition.md", [34,35], ({find})=>{
    find(/Legacy plans \(without weekly usage limits\) will be phased out/);
    return {quota:restriction("旧版不设周上限",/无每周上限/)};
  }),
  current("https://aws.amazon.com/q/developer/pricing/", [144,145], /available to Amazon Q Developer Free Tier and Amazon Q Developer Pro Tier users/),
  current("https://canopywave.com/codingplan", [88], /billed monthly Subscribe Supported models/),
  current("https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6", [178,179,272,180,181], /Token Plan 个人版套餐一经购买开通，不支持退费或降配/),
  current("https://cloud.tencent.com/document/product/1823/130060", [174,175,176,177], /提供 Lite、Standard、Pro、Max 四档套餐.{1,130}访问 通用 Token Plan 购买页/),
  current("https://cloud.tencent.com/document/product/1823/130092", [202,203], /访问 Coding Plan 购买页 .{1,52}套餐内容 Lite 套餐 Pro 套餐 原价/),
  current("https://dev.meta.ai/docs/muse-code/subscriptions", [221,222,223,224], /There are 4 subscription plans available for Muse Code:/),
  current("https://docs.cline.bot/getting-started/clinepass.md", [118], /\[Subscribe to ClinePass\]\(https:\/\/app\.cline\.bot\/dashboard\/subscription/),
  current("https://docs.github.com/api/article/body?pathname=/en/copilot/get-started/plans", [91,92,93,94,95,233,234], [
    /\*\*GitHub Copilot Pro\*\*: \[Subscribe to Copilot Pro\]/,
    /\*\*GitHub Copilot Pro\+\*\*: \[Subscribe to Copilot Pro\+\]/,
    /\*\*GitHub Copilot Max\*\*: \[Upgrade to Copilot Max\]/,
    /\*\*GitHub Copilot Business\*\*: \[Subscribe to Copilot Business\]/,
    /\*\*GitHub Copilot Enterprise\*\*: \[Subscribe to Copilot Enterprise\]/,
    /Copilot access\*\*: Available to eligible enterprises\..{1,197}with a GitHub Enterprise Cloud license/,
    /Copilot access\*\*: Available to eligible enterprises\..{1,300}per month for Copilot Standalone/,
  ]),
  current("https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh", [212,255,256,257], /灵活提供 Small、Medium、Large、Max 四档套餐/),
  current("https://docs.volcengine.com/docs/ark/coding-plan-personal-plan-overview?lang=zh", [210,211], /提供 Lite 与 Pro 套餐，适应普通与高强度编程场景/),
  current("https://factory.com/pricing", [79,80,81], [/Get Pro Arrow Right Icon/,/Get Plus Arrow Right Icon/,/Get Max Arrow Right Icon/]),
  current("https://help.aliyun.com/zh/lingma/billing-description", [146,147,148], [
    /团队版（Teams） 包年包月（预付费） 席位 × 月/,
    /企业标准版（Enterprise） 包年包月（预付费） 席位 × 月/,
    /企业专属版（Enterprise VPC） 包年包月（预付费） 席位 × 月/,
  ]),
  current("https://help.aliyun.com/zh/lingma/billing-description", [185,186,187], /个人版 订阅版本类型 个人体验版 个人专业版（Pro） 个人高级版（Pro\+） 个人旗舰版（Ultra） 单价 免费/),
  current("https://kimchi.dev/pricing", [227,228,242], [
    /Coder For individual developers.{1,90}Get Started Everything in Open source/,
    /Teams For teams collaborating .{1,90}Book a call Everything in Coder/,
    /Code Review AI-powered pull-request review, available as an add-on\..{1,490}Request Access Unlimited Repos/,
  ]),
  current("https://kiro.dev/pricing/", [74,75,76,77,78,241], [
    /KIRO FREE \$0 per month .{1,124}Download now/,
    ...["PRO","PRO\\+","PRO MAX","POWER"].map(name => new RegExp("KIRO "+name+" \\$[\\d.]+ per user / month [\\d,]+ credits Premium models Add-on credits .{1,30}Sign up / upgrade")),
    /Credit pooling for teams .{1,170}Set up your team/,
  ]),
  current("https://mimo.mi.com/docs/zh-CN/price/token-plan", [167,168,169,170], /个人版定价与额度 月度套餐 Lite Standard Pro Max 定价/),
  current("https://mimo.mi.com/docs/zh-CN/price/token-plan", [171,172,173], /团队版定价与额度 月度套餐 Standard Pro Max 定价/),
  current("https://opencode.ai/docs/console/go/", [40,89,240], /subscribe to Go, Go Plus, or Go Teams/),
  current("https://platform.qianwenai.com/docs/token-plan/personal/token-plan-personal-overview", [204,205,206,207], /个人版的套餐权益、账号权限、升级续费.{1,89}套餐档位与定价 Lite 套餐 Essential 套餐 Standard 套餐 Pro 套餐/),
  current("https://www.xfyun.cn/doc/spark/CodingPlan.html", [82,83], [
    /高效版 ¥[\d,]+ \/ 月 讯飞星辰 MaaS 平台套餐订阅页面/,
    /速通版 ¥[\d,]+ \/ 月，限时首月优惠：¥[\d,]+ \/ 月 讯飞星辰 MaaS 平台套餐订阅页面/,
  ]),
  current("https://zenmux.ai/docs/guide/subscription.html", [46,47,48,49], [
    /Free — Try it out For users getting to know ZenMux/,
    /Starter — The everyday choice/, /Max — High-intensity development/, /Ultra — Professional-grade flagship/,
  ]),

  rule("https://docs.z.ai/devpack/notice/usage-revision.md", [34,35], ({find}) => {
    find(/If you have a legacy plan V1 .{1,165}until the end of the current billing cycle\..{1,135}After it expires, you can subscribe to a currently available plan/);
    return {availability:"retired"};
  }),
  rule("https://docs.bigmodel.cn/cn/coding-plan/notice/usage-revision", [151,152,153], ({find}) => {
    find(/如果您正在使用 V1 版个人套餐 当前已生效套餐.{1,51}至当前套餐周期结束。.{1,50}订阅（含续订、升级）V2 套餐/);
    return {availability:"retired"};
  }),
  rule("https://github.com/features/copilot/plans", [90], ({find}) => {
    const m=find(/Free For getting started with GitHub Copilot\. \$ 0 USD Get started .{1,48}What's included: ([\d,]+) completions per month/);
    return {...listed,...monthly("0"),quota:quota("每月补全次数",/([\d,]+) 次补全/,m[1])};
  }),
  rule("https://github.com/RooCodeInc/Roo-Code", [119], ({find}) => {
    find(/This repository was archived by the owner on May 15, 2026\. It is now read-only/);
    find(/Roo Code Extension was shut down on May 15th/);
    return {availability:"retired"};
  }),
  rule("https://roomote.dev/", [120], ({find}) => {
    find(/Get started Deployment options Star on GitHub/);
    find(/Roomote is free to self-host/);
    return listed;
  }),
  rule("https://github.com/RooCodeInc/Roomote/releases/tag/v1.22.0", [120], ({find}) => {
    find(/Self-hosted deployments no longer have a 10-user limit or need a license key\. Minor changes/);
    return {quota:restriction("自托管已取消人数上限",/取消 10 人上限/)};
  }),
  rule("https://cline.bot/pricing", [117], ({find}) => {
    find(/bring your own API keys from providers like OpenAI/);
    find(/You only pay for AI inference on a usage basis/);
    return {quota:restriction("模型推理按用量另计",/按 token 充值/)};
  }),
  rule("https://docs.devin.ai/admin/billing/enterprise.md", [111], ({find}) => {
    find(/Devin Enterprise customers are billed in \*\*Agent Compute Units \(ACUs\)\*\* at the rate set in their order form\. \[Contact sales\]/);
    return {...listed,quota:restriction("按合同 ACU 计费",/ACU（Agent Compute Unit）合同制/)};
  }),
  rule("https://kilo.ai/pricing", [124,125], ({find,i}) => {
    if (i) {
      find(/Teams Everything in Free, plus team management .{1,136}Centralized billing Shared BYOK Team management/);
      return listed;
    }
    find(/Free & Open Source For every developer .{1,60}Free Usage is billed separately/);
    find(/Pay exact provider rates with no markup Top up credits/);
    return {...listed,quota:restriction("推理按原价计费",/按 token 原价（零加价）/)};
  }),
  rule("https://kimchi.dev/pricing", [226,229], ({find,i}) => {
    if (i) {
      find(/Enterprise For orgs optimizing .{1,60}Custom Book a call Custom, per-use and per-seat pricing .{1,76}Unlimited teams/);
      return {...listed,quota:restriction("团队数量不限",/不限席位和队/)};
    }
    find(/How does the Open Source plan work\?.{1,320}No hosted inference/);
    return {quota:restriction("不含托管推理",/不包含托管推理/)};
  }),
  rule("https://www.augmentcode.com/pricing", [115,116], ({find,i}) => {
    if (i) {
      find(/ENTERPRISE Custom For enterprise teams .{1,75}Contact sales .{1,70}Bespoke usage limits/);
      return {...listed,quota:restriction("定制用量限制",/定制/)};
    }
    find(/BUSINESS \$[\d.]+ \/month flat, no per-seat charge One flat price for your whole team.{1,120}Try Cosmos/i);
    return listed;
  }),
  rule("https://www.dumate.cn/", [198], ({find}) => {
    const m=find(/个人体验版 ¥ 0 \/月 每个人都可以免费体验 免费体验 限时每日登录赠送 ([\d,]+) 积分/);
    return {...listed,...monthly("0","CNY"),quota:quota("每日登录积分（官网限时）",/每日(?:签到|登录赠(?:送)?)\s*([\d,]+) 积分/,m[1])};
  }),
  rule("https://zenmux.ai/docs/guide/pay-as-you-go.html", [50], ({find}) => {
    find(/Pay As You Go is a usage-based billing plan built specifically for production\. It offers no rate limits , no concurrency limits/);
    return {...listed,quota:restriction("不限速率和并发",/无速率限制、无并发上限/)};
  }),
];
