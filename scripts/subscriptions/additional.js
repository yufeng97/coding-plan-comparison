"use strict";
const { rule, monthly, listed, quota, restriction } = require("./details");

const trae = "https://docs.trae.cn/ide_plans-and-billing";
const assist = "https://docs.cloud.google.com/gemini/docs/quotas";
const teams = "https://docs.grok.com/build/agents-window/enterprise/teams-vs-enterprise";
const replit = "https://docs.replit.com/billing/plans/";
const google = "https://one.google.com/about/google-ai-plans/";
const mirror = "https://www.aicodemirror.net/pricing";
const amp = "https://ampcode.com/pricing";
const sizes = ["Megawatt 50","Megawatt 100","Gigawatt"];
const licenses = "https://docs.cloud.google.com/gemini/enterprise/docs/licenses";
const factory = "https://docs.factory.com/pricing/individuals.md";
const enterprise = "https://opencode.ai/console/enterprise";

const additional = [
  rule(licenses,[244,245],({find})=>{
    find(/For the Gemini Enterprise Standard or Gemini Enterprise Plus edition, click Subscribe/);
    return listed;
  }),
  rule(enterprise,[41],({find})=>{
    find(/Sales inquiry .{1,460}Discuss existing gateways, private networks, and the deployment options/);
    return listed;
  }),
  rule("https://opencode.ai/docs/console/models/",[39],({find})=>{
    find(/Console models OpenCode Console provides a list of models .{1,80}Sign in and add credits/);
    find(/Console uses pay-as-you-go pricing\. Below are the prices per 1M tokens/);
    return {...listed,quota:restriction("按 token 扣费",/按 token 计费/)};
  }),
  rule(factory,[79],({find})=>{
    find(/Pro, Plus, and Max:\*\* Factory Managed Inference, with usage governed by rolling Rate Limits/);
    const m=find(/three rolling windows, (\d+)-hour, (\d+)-day, and (\d+)-day/);
    return {quota:quota("滚动窗口（时、日、日）",/(\d+)h\/(\d+)天\/(\d+)天/,m[1],m[2],m[3])};
  }),
  rule(replit+"replit-enterprise.md",[143],({find})=>{
    find(/Replit Enterprise adds .{1,63}unlimited seats\. Upgrade from any plan/);
    return {...listed,quota: {label:"企业席位限制",pattern:/定制席位上限|不限席位/,values:[],actualText:"不限席位"}};
  }),
  rule("https://www.codebuddy.cn/pricing/?tab=enterprise #企业",[149],({find})=>{
    find(/旗舰版 权益更新 ¥[\d.]+\/人\/月 .{1,220}每月每坐席赠送 [\d,]+ Credits/);
    return {quota:restriction("按席位分配月度 Credits",/按席位 \+ Credits 订阅/)};
  }),
  rule("https://antigravity.google/pricing/",[276],({find})=>{
    find(/Start Team Standard trial Buy Team Premium Rolling out Includes: Per-user usage limits/);
    return {quota:restriction("按人分配用量",/按人分配用量/)};
  }),
  rule(trae, [192], ({find}) => {
    const m=find(/免费用户可以通过以下途径获得积分。.{1,38}每月登录赠送 ([\d,]+) 积分。 当前自然月/);
    return {...listed,...monthly("0","CNY"),quota:quota("每月登录赠送积分",/^([\d,]+) 积分\/月/,m[1])};
  }),
  rule(trae, [193,194,195,196], ({find,i}) => {
    const prices=find(/前往 TRAE CN 官网的定价页面 进行订阅。 会员 Lite 会员 Pro 会员 Pro\+ 会员 Ultra 单月价格 ¥(\d+) ¥(\d+) ¥(\d+) ¥(\d+) 连续包月价格/);
    const quotas=find(/积分\/月 ([\d,]+) 积分 ([\d,]+) 积分 ([\d,]+) 积分 ([\d,]+) 积分 云端任务并行数量上限 (\d+) 个 (\d+) 个 (\d+) 个 (\d+) 个/);
    return {...listed,...monthly(prices[1+i],"CNY"),quota:quota("月积分、并发",/([\d,]+) 积分\/月；云端任务并发 (\d+) 个/,quotas[1+i],quotas[5+i])};
  }),
  rule(assist,[21,22],({i,find})=>{
    const m=find(/Gemini Code Assist edition Value Maximum requests per user per day Standard ([\d,]+) Enterprise ([\d,]+)/);
    return {quota:quota("每人每日模型请求数",/([\d,]+) 次模型请求\/日/,m[1+i])};
  }),
  rule("https://learn.chatgpt.com/docs/pricing.md",[15],({find})=>{
    find(/Enterprise\/Edu users with flexible pricing have no fixed rate limits\. Usage scales with \[credits\]/);
    return {quota:restriction("弹性合同按量无固定限额",/flexible pricing.*无固定限额/)};
  }),
  rule("https://docs.cloud.google.com/gemini/enterprise/docs/quotas-and-pay-as-you-go-usage",[244,245],({find,i})=>{
    find(/quotas for Standard and Plus editions Note:/i);
    const m=find(/Antigravity for IDEs, and Android Studio credits \$([\d.]+) credit per user per month 3 \$([\d.]+) credit per user per month 3/);
    return {quota:quota("每席月度开发工具额度（美元）",/每席每月计入 \$([\d.]+)/,m[i+1])};
  }),
  rule(teams,[103],({find})=>{
    find(/Enterprise adds pooled usage, invoicing, priority support/);
    find(/Enterprise, contact sales/);
    return {...listed,quota:restriction("企业共享用量",/pooled usage/)};
  }),
  rule(replit+"replit-core.md",[141],({find})=>{
    find(/Getting started Upgrade to Replit Core in just a few steps/);
    return listed;
  }),
  rule(replit+"replit-pro.md",[142],({find})=>{
    find(/See the \[pricing page\]\(https:\/\/replit\.com\/pricing\) for current Pro pricing/);
    const m=find(/Parallel task execution\*\*: Run up to (\d+) tasks simultaneously/);
    return {...listed,quota:quota("并行任务数",/(\d+) 个并行 agent/,m[1])};
  }),
  rule(google+" #Google AI USD",[16,17,18,19],({find,i})=>{
    const m=find(/Google AI Plus \$([\d.]+)\/mo Google AI Pro \$([\d.]+)\/mo Google AI Ultra 5x \$([\d.]+)\/mo Google AI Ultra 20x \$([\d.]+)\/mo Productivity/);
    find(/Google AI Plus \$[\d.]+\/mo 400 GB storage/);
    return {...listed,...monthly(m[i+1])};
  }),
  ...sizes.map((view,i)=>rule(amp+" #"+view,[269+i],({find})=>{
    const m=find(new RegExp("Individual \\$([\\d.]+)\\s*∕\\s*mo\\.(?: USD)? Megawatt 20 .{1,245}?\\$([\\d,.]+) of Amp credits each month ([\\d,]+) [Oo]rb minutes each month .{1,120}Get "+view+" Teams"));
    return {...listed,...monthly(m[1]),quota:quota("月度美元额度、托管 Orb 分钟",/每月含 \$([\d.]+) Amp credits 和 ([\d,]+) 分钟托管 Orb/,m[2],m[3])};
  })),
  // API 本身无币种，单独核对额度。月费只取明确标示人民币及包月的购买卡片。
  rule("https://www.aicodemirror.net/api/pricing",[53,54,55],({find,plan})=>{
    const name = String(plan.plan);
    if (!["PRO","MAX","ULTRA"].includes(name)) throw Error("套餐名称已变");
    const m=find(new RegExp('"plan":"'+name+'","pricing":\\{[^\\]]{1,440}"availablePeriods":\\[[^\\]]{0,87}"monthly"[^\\]]{0,61}\\],"credits":\\{"creditLimit":"(\\d+)"'));
    return {quota:quota("API creditLimit（原始单位）",/^([\d,]+) credits\/月/,m[1])};
  }),
  rule(mirror+" #AICodeMirror CNY",[53,54,55],({find,i})=>{
    find(/简单透明的定价 包月订阅或按量付费/);
    const name=["PRO","MAX","ULTRA"][i];
    const m=find(new RegExp(name+" ¥([\\d,]+) 立即获得￥[\\d,.]+额度 .{1,80}额度有效期30天 .{1,28}选择 "+name));
    return {...listed,...monthly(m[1],"CNY")};
  }),
];
module.exports = { additional };
