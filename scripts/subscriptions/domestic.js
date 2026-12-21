"use strict";
const { rule, monthly, listed, quota, restriction } = require("./details");
const { amount } = require("../build/official-pricing/parse");

module.exports = [
  rule("https://cloud.baidu.com/doc/COMATE/s/rlnvnio4a", [201,259,260], ({i,find}) => {
    const m=find(/类型 个人标准版 个人专业版 个人旗舰版 单价 免费 .{1,122}模型额度 赠7天有效期(\d+)积分（首次） 含(\d+)积分\/月 含(\d+)积分\/月/);
    return {...listed,quota:quota(i===0?"首次赠送积分":"每月积分",i===0 ? /首次赠 ([\d,]+) 积分/ : /每月 ([\d,]+) 积分/,m[i+1])};
  }),
  rule("https://cloud.baidu.com/doc/COMATE/s/rlnvnio4a", [261,262,263], ({i,find}) => {
    const m=find(/企业专业版 企业旗舰版 企业专属版 单价 .{1,160}模型额度 含智能体请求券¥(\d+)\/人\/月 含智能体请求券¥(\d+)\/人\/月 含智能体请求券¥(\d+)\/人\/月/);
    return {...listed,quota:quota("每人每月请求券（元）",/每人每月 ¥(\d+) 智能体请求券/,m[i+1])};
  }),
  // 同一份官方文档的 Markdown 表可独立获取，避免网页请求超时整组失去覆盖。
  rule("https://platform.stepfun.com/docs/zh/step-plan/pricing.md", [85,86,258], ({i,find}) => {
    find(/## 套餐档位 \| 档位 \| 月度 Credit \| 月付 \| 季付 \| 年付 \| \| - \| - \| - \| - \| - \|/);
    find(/表中 M 表示百万 Credit。季付和年付按所选周期一次性支付，Credit 仍按月发放/);
    const name = ["Plus","Pro","Max"][i];
    const m=find(new RegExp("\\| "+name+" \\| ([\\d,]+)M \\| ¥([\\d,]+) \\| ¥[\\d,]+ \\| ¥([\\d,]+) \\|"));
    return {...listed,...monthly(m[2],"CNY"),annualTotal:amount(m[3]),
      quota:quota("每月百万 Credit",/^(?:月池|每月) ([\d,]+)M Credit/,m[1])};
  }),
  rule("https://platform.stepfun.com/docs/zh/step-plan/pricing", [85,86,258], ({i,find}) => {
    const m=find(/档位 月度 Credit 月付 季付 年付 Plus ([\d,]+)M (?:¥[\d,]+ ){3}Pro ([\d,]+)M (?:¥[\d,]+ ){3}Max ([\d,]+)M ¥[\d,]+ ¥[\d,]+ ¥[\d,]+ 表中 M 表示百万 Credit/);
    return {...listed,quota:quota("每月百万 Credit",/^(?:月池|每月) ([\d,]+)M Credit/,m[i+1])};
  }),
  rule("https://platform.stepfun.com/docs/zh/announcements/step-plan-tier-adjustment", [87], ({find}) => {
    const m=find(/调整前已订阅 Mini 或 Max（([\d,]+)M \/ ¥[\d,]+）的用户，订阅期内的月度 Credit/);
    return {quota:quota("存量 Max 月池（百万 Credit）",/月池 ([\d,]+)M Credit/,m[1])};
  }),
  rule("https://docs.bigmodel.cn/cn/coding-plan/notice/usage-revision", [154,155,156], ({find,i}) => {
    const m=find(new RegExp(["Lite","Pro","Max"][i]+" 套餐 最多约 ([\\d,]+) 次 prompts 最多约 ([\\d,]+) 次 prompts"));
    find(/套餐类型 每 5 小时限额 （.{1,34}） 每周限额 （.{1,40}） Lite 套餐/);
    return {quota:quota("五小时、每周预估 prompts",/每 5 小时约 ([\d,]+) 次 prompt \+ 每周约 ([\d,]+) 次/,m[1],m[2])};
  }),
  rule("https://docs.z.ai/devpack/notice/usage-revision.md", [36,37,38], ({find,i}) => {
    find(/quota resets 5 hours after consumption\) \| Weekly Limit .{1,129}Lite Plan/);
    const m=find(new RegExp(["Lite","Pro","Max"][i]+" Plan \\| Up to approx\\. ([\\d,]+) prompts \\| Up to approx\\. ([\\d,]+) prompts"));
    return {quota:quota("五小时、每周预估 prompts",/约 ([\d,]+) prompts\/5h \+ 约 ([\d,]+) prompts\/周/,m[1],m[2])};
  }),
  rule("https://www.kimi.com/help/membership/membership-pricing", [161,162,163,254], ({find,i}) => {
    find(new RegExp(" "+["Plus","Pro","Max","Ultra"][i]+" ¥[\\d,]+/月 ¥[\\d,]+/年 ¥[\\d,]+/月"));
    const m=find(/新会员套餐（Plus 及以上）的 Kimi Code 有滚动 (\d+) 小时用量限额，无周限额/);
    return {...listed,quota:quota("滚动窗口（小时），无周限额",/^(\d+) 小时滚动窗口和月总额度，无周限额/,m[1])};
  }),
  rule("https://www.minimax.cn/m-plan #连续包月", [250,251,252,253], ({i,find}) => {
    if (i===0) {
      find(/Go 轻松上手 ￥ [\d,]+ \/月 立即订阅 更多用量 部分模型无 5 小时限额（M4、.{0,41}DeepSeek V4\.1 Flash）/);
      return {quota:restriction("M4 与 DeepSeek V4.1 Flash 仅消耗周额度",/M4、DeepSeek V4\.1 Flash 和图像只消耗周额度/)};
    }
    const m=find(new RegExp(["","Explore 日常使用","Build 全力创造","Scale 无限可能"][i]+" ￥ [\\d,]+ /月 立即订阅 Go 的 (\\d+) 倍用量"));
    return {quota:quota("相对 Go 的用量倍数",/Go 的 (\d+) 倍/,m[1])};
  }),
  rule("https://www.codebuddy.cn/pricing/ #月付", [188,189,190,191], ({i,find,text}) => {
    // 比较表分列旗舰版和 Buddy One VIP，且基础与月度赠送积分不受首月活动文案影响。
    const comparison = /套餐对比 原价 体验版 限时免费 标准版 ￥[\d,]+\/月 高级版 ￥[\d,]+\/月 旗舰版 ￥[\d,]+\/月 Buddy One VIP ￥[\d,]+\/月(?:\s*[\d,]+\/月)? (?:WorkBuddy Code|CodeBuddy) 会员 套餐基础积分 ([\d,]+) ([\d,]+) ([\d,]+) ([\d,]+) [\d,]+\s*多应用共享 套餐赠送积分 - ([\d,]+) ([\d,]+) ([\d,]+) [\d,]+\s*多应用共享/;
    if (comparison.test(text)) {
      const m=find(comparison);
      const base=amount(m[i+1]);
      const gift=i ? amount(m[i+4]) : 0;
      return {quota:quota(i ? "每月基础加赠送积分" : "每月积分",/^([\d,]+) 积分\/月/,base+gift)};
    }
    if (!i) {
      const m=find(/体验版 .{1,64}免费试用 每月 ([\d,]+) 积分/);
      return {quota:quota("每月积分",/^([\d,]+) 积分\/月/,m[1])};
    }
    const m=find(new RegExp(["","标准版","高级版","旗舰版(?! Buddy One VIP)"][i]+" [^￥]{0,55}￥ [\\d,]+\\s*/月 (?:1399/月 )?立即购买 (?:WorkBuddy 旗舰版 )?每月基础\\s*([\\d,]+)\\s*积分 每月赠送\\s*([\\d,]+)\\s*积分"));
    return {quota:quota("每月基础加赠送积分",/^([\d,]+) 积分\/月/,amount(m[1])+amount(m[2]))};
  }),
  rule("https://www.qiniu.com/ai/plan #企业 Token", [182,183,184], ({i,find}) => {
    const m=find(new RegExp("Enterprise "+["S","M","B"][i]+" [^约]{1,126}约 ([\\d.]+) 亿积分 / 月，([\\d,]+) 万积分 / 周"));
    return {...listed,quota:quota("月、周积分（亿，按目录精度）",/约 ([\d.]+) 亿积分\/月，约 ([\d.]+) 亿积分\/周/,m[1],Number((amount(m[2])/10000).toFixed(2)))};
  }),
  rule("https://www.trae.cn/pricing", [192,193,194,195,196], ({i,find}) => {
    if (i===0) {
      const m=find(/免费 Free ¥ 0 每月 ([\d,]+) 积分 所有功能均可免费使用 支持 (\d+) 个云端任务同时执行 免费使用/);
      return {...listed,...monthly("0","CNY"),quota:quota("月积分、并发",/([\d,]+) 积分\/月；云端任务并发 (\d+) 个/,m[1],m[2])};
    }
    const m=find(new RegExp("会员 "+["","Lite","Pro","Pro\\+","Ultra"][i]+" (?:首月优惠 )?低至 ¥ [\\d.]+ /月 ¥([\\d.]+) 包含免费版功能与积分，以及 ([\\d,]+) 积分/月 .{1,167}? (\\d+)个云端任务同时执行 立即升级"));
    return {...listed,...monthly(m[1],"CNY"),quota:quota("月积分、并发",/([\d,]+) 积分\/月；云端任务并发 (\d+) 个/,m[2],m[3])};
  }),
  rule("https://www.trae.ai/pricing #Monthly TRAE", [266,197,267,268], ({i,find}) => {
    const m=find(/Compare Plans Free Get started Pro Upgrade plan Pro\+ Upgrade plan Ultra Upgrade plan Monthly Basic Usage Limited usage \$([\d.]+) Basic usage \$([\d.]+) Basic usage \$([\d.]+) Basic usage .{1,122}Autocompletion ([\d,]+) \/ month Unlimited Unlimited Unlimited Concurrent Cloud Tasks (\d+) (\d+) (\d+) (\d+)/);
    return {quota:i===0 ? quota("月补全、并发",/每月 ([\d,]+) 次自动补全，最多并发 (\d+) 个/,m[4],m[5]) :
      quota("月基础美元用量、并发",/每月含 \$([\d.]+) 基础用量，自动补全不限次，最多并发 (\d+) 个/,m[i],m[5+i])};
  }),
];
