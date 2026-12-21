"use strict";
const { rule, monthly, listed, quota, restriction } = require("./details");
const { amount } = require("../build/official-pricing/parse");

module.exports = [
  // 个人、团队席位与企业合同共用定价页，逐卡读取。
  rule("https://claude.com/pricing", [1], ({find}) => {
    const m = find(/Free Try Claude \$0 Free for everyone Try Claude Limited usage every (\d+) hours and every week/);
    return {...listed,...monthly("0"),quota:quota("重置窗口（小时）",/滚动 (\d+) 小时/,m[1])};
  }),
  rule("https://claude.com/pricing", [2], ({find}) => {
    const m = find(/\$[\d.]+ if billed monthly\. Try Claude Everything in Free, plus: More usage than Free , every (\d+) hours and every week/);
    return {...listed,quota:quota("小时窗口，另有周额度",/共享 (\d+) 小时和每周/,m[1])};
  }),
  rule("https://claude.com/pricing", [3,4], ({i,find}) => {
    const m = find(i === 0
      ? /Max For all-day work \$([\d.]+) Per month Try Claude Everything in Pro, plus: (\d+)x Pro usage every 5 hours and every week/
      : /Ultra For your longest tasks \$([\d.]+) Per month Try Claude Everything in Max, plus: No 5-hour limit .{0,6}?(\d+)x Pro usage every week/);
    return {...listed,...monthly(m[1]),quota:quota("周额度相对 Pro 的倍数",/(\d+)× Pro/,m[2])};
  }),
  rule("https://claude.com/pricing", [5,6], ({i,find}) => {
    const m = find(/Team For teams of (\d+) to (\d+) Get Team plan Standard seat .{1,150}?Premium seat (\d+)x more usage than standard seats/);
    return {...listed,quota:i ? quota("标准席位用量倍数",/(\d+)× 标准席位/,m[3]) : quota("最少、最多席位",/(\d+)–(\d+) 席/,m[1],m[2])};
  }),
  rule("https://claude.com/pricing", [7], ({find}) => {
    const m = find(/Enterprise For large businesses .{0,50}Get Enterprise plan .{0,50}Seat price \+ usage at API rates US\$([\d.]+)\/seat\/month \+ tax, billed annually/);
    return {...listed,cur:"USD",seat:true,priceY:amount(m[1]),quota:restriction("席位费另加 API 用量",/席位费.*API 费率计量/)};
  }),
  rule("https://learn.chatgpt.com/docs/pricing", [8,9], ({i,find}) => {
    const m = find(i ? /Go Use Codex for lightweight coding tasks\. \$([\d.]+) \/month Get Go/ :
      /Free Explore Codex capabilities on quick coding tasks\. \$(0) \/month Get Free .{1,60}desktop app, subject to rollout/);
    return {...listed,...monthly(m[1]),...(!i && {quota:restriction("桌面版有限访问",/桌面版有限访问/)})};
  }),
  rule("https://learn.chatgpt.com/docs/pricing", [10,11,12,13,14,15], ({i,find}) => {
    find(i===0 ? /Plus Power .{1,60}\$[\d.]+ \/month Get Plus/ :
      i<4 ? /Get Pro Everything in Plus and: Plans at \$[\d.]+, \$[\d.]+, or \$[\d.]+ USD per month/ :
      i===4 ? /Business Bring Codex .{1,80}\$[\d.]+ \/ user \/ month\* Get Business/ :
      /Enterprise & Edu Unlock Codex .{1,120}Contact sales Everything in Business/);
    return listed;
  }),
  rule("https://one.google.com/about/plans?gl=US&hl=en", [246,17], ({i,find}) => {
    const m = find(i===0 ? /Google AI Plus \(2 TB\) \$([\d.]+)\/mo Get started .{1,190}Gemini app access with double the usage limits/ :
      /Google AI Pro \(5 TB\) \$([\d.]+)\/mo Get started .{1,220}access that's four times higher/);
    return {...listed,...monthly(m[1]),quota:quota("Gemini 相对免费额度倍数",i ? /(\d+)× Gemini/ : /免费版的 (\d+) 倍/,i ? 4 : 2)};
  }),
  rule("https://one.google.com/about/google-ai-plans/", [16,18], ({i,find}) => {
    if (!i) {
      find(/Google AI Plus (?:\$[\d.]+)?\/mo 400 GB storage .{1,120}Get Plus Terms apply/);
      return listed;
    }
    const m = find(/Google AI Ultra From .{0,155}Get Ultra Terms apply .{1,50}(\d+)x higher usage limits in Gemini than Pro plan/);
    return {...listed, quota:quota("相对 Pro 的倍数",/Pro 的 (\d+) 倍/,m[1])};
  }),
  rule("https://antigravity.google/pricing/", [243], ({find}) => {
    find(/For individuals \$0\/month Experience Antigravity without a subscription plan Get started (?:(?!For builders|Google AI Pro|Google AI Ultra|Models included:).){1,360}Baseline agent quota refreshed weekly/);
    return {...listed,...monthly("0"),quota:restriction("基础额度每周刷新",/基础额度按周刷新/)};
  }),
  rule("https://antigravity.google/pricing/", [277], ({find}) => {
    const m = find(/Get (\d+)x more usage with Team Premium starting at/);
    return { quota:quota("相对 Standard 的倍数",/Standard 的 (\d+) 倍/,m[1]) };
  }),
  rule("https://docs.grok.com/x-subscription/pricing", [213,214,215,216,217,218,219,220], ({i,find}) => {
    const m = find(/Plan Monthly Annual Included usage Free \$0 \$0 Limited Plus \$[\d.]+\/mo .{1,30} Base Premium \$[\d.]+\/mo .{1,30} (\d+)x Super \$[\d.]+\/mo .{1,30} (\d+)x Ultra \$[\d.]+\/mo .{1,30} (\d+)x For current prices/);
    if (i>=5) find(/Team plans are available on Premium .{1,110}Each seat includes the same usage as the matching individual tier/);
    const detail = i===0 ? restriction("用量有限",/有限额度/) : i===1 ? restriction("基准额度",/基准额度/) :
      quota("相对 Plus 的倍数",/(\d+)× Plus/,m[i>=5?i-4:i-1]);
    return {...listed, quota:detail};
  }),
  rule("https://mistral.ai/pricing/", [28,29,30], ({i,find}) => {
    if (!i) {
      find(/Free Your personal AI agent .{1,480}Start Free Popular Pro/);
      find(/Free plan provides limited access to Vibe/);
      return {...listed,...monthly("0"),quota:restriction("Vibe 有限访问",/有限的 Vibe/)};
    }
    if (i===1) {
      find(/Pro Full access to Vibe for all-day coding .{1,390}All-day coding in the CLI, IDE, or on web\..{1,160}Get Pro Team/);
      return listed;
    }
    const m = find(/Team Secure, collaborative workspace .{1,260}Up to (\d+)GB of storage \/user\..{1,105}Get Team/);
    return {...listed,quota:quota("每人存储上限 GB",/(\d+)GB 存储\/用户/,m[1])};
  }),
  rule("https://one.google.com/about/google-ai-plans/", [16,17,18,19], ({find,i}) => {
    const m = find(/Google AI Plus .{0,28}Google AI Pro .{0,28}Google AI Ultra 5x .{0,28}Google AI Ultra 20x .{0,60}Gemini Higher Usage Limits Two times \(non-AI plans\) Four times \(non-AI plans\) (\d+)x \(Pro plan\) (\d+)x \(Pro plan\)/);
    return {quota:i<2 ? quota("相对非 AI 套餐倍数",/(\d+)× Gemini/,i===0?2:4)
      : quota("相对 Pro 的倍数",/Pro 的 (\d+) 倍/,m[i-1])};
  }),
  ...require("./tools"),
  ...require("./channels"),
];
