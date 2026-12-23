"use strict";
const { rule, monthly, listed, quota, restriction } = require("./details");

module.exports = [
  rule("https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans", [96], ({find}) => {
    find(/Hobby is the free legacy plan\. It includes Agent, Chat, and Tab with limited usage/);
    return {...monthly("0"),quota:restriction("Agent 使用受限",/有限 Agent 请求/)};
  }),
  rule("https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans", [97,98,99,100,101,102], ({find,i}) => {
    if (i===5) {
      const m=find(/Premium \(\$[\d.]+\/user\/mo\) includes (\d+)x the Standard allowance/);
      return {quota:quota("标准席位倍数",/(\d+)× Standard/,m[1])};
    }
    find(/Legacy plans split included usage into two pools\. Both reset with your monthly billing cycle/);
    find(/Pro, Pro\+, Ultra, and Teams include this pool\. Start and Hobby don't/);
    return {quota:i===0 ? restriction("单池按月重置",/月度重置.*无 Other Models 池/) : restriction("双池计量",/双池/)};
  }),
  rule("https://devin.ai/pricing", [104], ({find}) => {
    find(/Free \$0 Light quota .{1,100}Unlimited inline edits Unlimited Tab completions/);
    return {quota:restriction("编辑与补全不限",/inline edits 与 Tab 补全不限/)};
  }),
  rule("https://docs.devin.ai/admin/billing/self-serve.md", [105,106,108,109,110,273], ({find,i}) => {
    if (i===2) {
      find(/The Free plan lets you try Devin with limited usage/);
      return {quota:restriction("免费用量有限",/有限 Devin 用量/)};
    }
    if (i===5) {
      const m=find(/every Teams subscription is a flat \\\$([\d.]+)\/month, charged as prepaid/);
      return {quota:quota("整队每月预付美元额度",/每月预付 \$([\d.]+)/,m[1])};
    }
    if (i===0 || i===3) {
      find(/\*\*Pro\*\* has a \*\*daily and weekly\*\* allowance/);
      return {quota:restriction("每日和每周窗口",/每日 \+ 每周配额/)};
    }
    find(/\*\*Max\*\* has a \*\*weekly\*\* allowance only, with no daily cap/);
    return {quota:restriction("仅周上限",/每周配额（无每日上限）/)};
  }),
  rule("https://zed.dev/pricing", [112,113,114], ({find,i}) => {
    if (i===0) {
      find(/Personal \$0 forever .{1,110}Unlimited use with your API keys or external agents .{1,60}Download Now/);
      return {...listed,...monthly("0")};
    }
    if (i===1) {
      find(/Pro Free Trial \$[\d.]+ per month .{1,160}Get Started/);
      return listed;
    }
    find(/Business \$[\d.]+ per seat, per month .{1,171}Unlimited edit predictions .{1,96}Get started/);
    return {...listed,quota:restriction("编辑预测不限",/edit predictions 无限/)};
  }),
  rule("https://ampcode.com/pricing", [126,127], ({find,i}) => {
    if (i) {
      find(/Individual \$[\d.]+ ∕ mo\.(?: USD)? Megawatt 20 .{1,390}Get Megawatt Teams/);
      return listed;
    }
    find(/Hobby Free The full Amp experience:.{1,145}Unlimited self-hosted [Oo]rbs & runners, free .{1,134}Sign Up/);
    return {...listed,...monthly("0"),quota:restriction("自托管 runner 免费",/自建 runner 免费/)};
  }),
  rule("https://openrouter.ai/pricing", [132], ({find}) => {
    const m=find(/Feature Free Platform fees N\/A .{1,920}Rate limits ([\d,]+) requests\/day Support Community support Get started for free/);
    return {...listed,...monthly("0"),quota:quota("每日请求数",/(\d+) 请求\/日/,m[1])};
  }),
  rule("https://docs.lovable.dev/introduction/subscription-plans.md", [133,134,135,136], ({find,i}) => {
    find(/Lovable has a Free plan and three paid plans: Pro, Business, and Enterprise/);
    if (!i) {
      const m=find(/Feature \| Free \| Pro \| Business \| Enterprise .{1,215}Daily build credits\\\* \| (\d+)\/day, (\d+)\/month/);
      return {...listed,...monthly("0"),quota:quota("每日、每月 build credits",/(\d+) 个每日 build credits（月上限 (\d+)/,m[1],m[2])};
    }
    if (i===3) {
      find(/For Enterprise pricing and contracts, \[contact sales\]/);
      return listed;
    }
    const m=find(new RegExp("\\[accordion\\] "+(i===1?"Pro":"Business")+" tiers .{1,161}Monthly credits \\| Monthly billing \\| Annual billing .{1,36} \\| ([\\d,]+) \\|"));
    return {...listed,quota:quota("起步月度 credits",/(\d+) credits\/月起/,m[1])};
  }),
  rule("https://bolt.new/pricing", [137,138,139,140], ({find,i,text}) => {
    // 官网同时投放两种版式，第二种先列月量后列日量。
    if (text.includes("Build for free with usage and hosting limits.")) {
      if (i===0) {
        const m=find(/Free \$0 \/ month Build for free with usage and hosting limits\. Start free (\d+)M tokens\/month (\d+)K daily token limit/);
        return {...listed,...monthly("0"),quota:quota("日 K、月 M tokens",/(\d+)K tokens\/日上限、(\d+)M tokens\/月/,m[2],m[1])};
      }
      if (i===1) {
        const m=find(/Pro \$([\d.]+) \/ month Get more building .{1,90}Get Pro (\d+)M tokens\/month with rollover/);
        return {...listed,...monthly(m[1]),quota:quota("起步月度百万 tokens",/(\d+)M tokens\/月起/,m[2])};
      }
      if (i===2) {
        const m=find(/Teams \$([\d.]+) \/ month \/ paid seat .{1,112}Get Teams \d+M tokens\/month with rollover/);
        return {...listed,...monthly(m[1],"USD",true),quota:restriction("按付费席位分配月用量",/每名付费成员获月度 token 额度/)};
      }
      find(/Enterprise Custom pricing .{1,112}Book a demo/);
      return listed;
    }
    if (!i) {
      const m=find(/Free \$(0) \/month Free forever.{1,90}Start free .{1,95}?(\d+)K tokens daily limit (\d+)M tokens per month/);
      return {...listed,...monthly(m[1]),quota:quota("日 K、月 M tokens",/(\d+)K tokens\/日上限、(\d+)M tokens\/月/,m[2],m[3])};
    }
    if (i===1) {
      const m=find(/Pro \$([\d.]+) \/month Billed monthly .{1,91}Get Pro .{1,119}Start at (\d+)M tokens per month/);
      return {...listed,...monthly(m[1]),quota:quota("起步月度百万 tokens",/(\d+)M tokens\/月起/,m[2])};
    }
    if (i===2) {
      const m=find(/Teams (?:Popular|POPULAR) \$([\d.]+) \/month Per paid seat, billed monthly .{1,100}Start a team/);
      if (!text.includes("paid seat gets a monthly token allowance")) return {...listed,...monthly(m[1],"USD",true)};
      find(/paid seat gets a monthly token allowance .{1,49}Tokens aren.t shared between/);
      return {...listed,...monthly(m[1],"USD",true),quota:restriction("每人月额度不共享",/每名付费成员获月度 token 额度（额度不共享/)};
    }
    find(/Enterprise Custom Everything in Teams.{1,179}Book a Demo/);
    return listed;
  }),
  rule("https://freebuff.com/plans", [225,247,248,249], ({find,i}) => {
    if (!i) {
      find(/Free \$0 \/ month No card required .{1,340}Start for free Starter/);
      return listed;
    }
    const name = ["","Starter","Plus","Pro"][i];
    const m=find(new RegExp(name+" \\$ [\\d.]+ / month (\\d+) hours refilled daily (\\d+) hours monthly bonus .{1,269}Get "+name));
    return {...listed,quota:quota("每日补充、月赠小时",/每日补充 (\d+) 小时，另有 (\d+) 小时月度赠送/,m[1],m[2])};
  }),
  rule("https://www.humanlayer.dev/", [230,231,232], ({find,i,text}) => {
    if (/hosted HumanLayer has shut down/.test(text)) {
      find(/hosted HumanLayer has shut down\. The web app, the API, and desktop sync are off/);
      return { availability: "retired" };
    }
    if (!i) {
      const m=find(/Starter Free for small teams .{1,80}Up to (\d+) team members .{1,8}Up to (\d+) sessions \/ month Get Started/);
      return {...listed,...monthly("0"),quota:quota("成员、每月 sessions 上限",/≤(\d+) 名成员、每月≤(\d+) 个软件 sessions/,m[1],m[2])};
    }
    if (i===1) {
      const m=find(/Pro \$([\d.]+) \/user\/mo Includes: .{1,80}Unlimited tasks and sessions .{1,364}Get Started Enterprise/);
      return {...listed,...monthly(m[1],"USD",true),quota:restriction("任务和会话不限",/tasks\/sessions 无限/)};
    }
    find(/Enterprise Custom Everything in Pro.{1,278}Volume Pricing .{1,70}Contact Us/);
    return listed;
  }),
];
