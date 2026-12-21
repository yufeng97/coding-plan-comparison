"use strict";
// 只读补充来源。匹配的是标价、计费周期与档位的组合，绝不提交到每日自动调价。
const { one, amount } = require("../build/official-pricing/parse");
const id = n => "plan-" + String(n).padStart(4, "0");
const usd = "USD", cny = "CNY";
function observe(n, cur, fields, availability = "", seat = false) {
  return { id: id(n), cur, seat, fields, availability };
}

function personal(text, cn) {
  one(text, cn ? /GLM Coding Plan 你的全能搭档/ : /GLM Coding Plan Your AI partner/);
  const rows = cn ? [
    /Lite 日常使用 ¥ ([\d.]+) \/月 ¥ ([\d.]+) \/月 立即订阅/,
    /Pro 最受欢迎 高频使用 ¥ ([\d.]+) \/月 ¥ ([\d.]+) \/月 立即订阅/,
    /Max 深度使用 ¥ ([\d.]+) \/月 ¥ ([\d.]+) \/月 立即订阅/,
  ] : [
    /Lite Daily use \$([\d.]+)\/month \$([\d.]+)\/month Subscribe/,
    /Pro Popular Frequent use \$([\d.]+)\/month \$([\d.]+)\/month Subscribe/,
    /Max Max Usage Power use \$([\d.]+)\/month \$([\d.]+)\/month Subscribe/,
  ];
  one(text, cn ? /连续包年 7折 Lite/ : /Yearly · 30% off Lite/);
  return rows.map((pattern, i) => {
    const [, annual, list] = one(text, pattern);
    return observe((cn ? 157 : 31) + i, cn ? cny : usd, { priceM: amount(list), priceY: amount(annual) }, "listed");
  });
}

function team(text, cn) {
  one(text, cn ? /GLM Coding Plan 你的全能搭档/ : /GLM Coding Plan Your AI partner/);
  const rows = cn ? [
    /标准席位 高频使用 ¥ ([\d.]+) \/月 年付9折 折后价低至 ¥([\d.]+)\/月 立即订阅/,
    /高级席位 深度使用 ¥ ([\d.]+) \/月 年付9折 折后价低至 ¥([\d.]+)\/月 立即订阅/,
  ] : [
    /Standard Seat Frequent use \$([\d.]+)\s*per seat\/month Save 10% annually · From \$([\d.]+)\/month Subscribe/,
    /Premium Seat Power use \$([\d.]+)\s*per seat\/month Save 10% annually · From \$([\d.]+)\/month Subscribe/,
  ];
  return rows.map((pattern, i) => {
    const [, monthly, annual] = one(text, pattern);
    return observe((cn ? [160, 283] : [284, 285])[i], cn ? cny : usd,
      { priceM: amount(monthly), priceY: amount(annual) }, "listed", true);
  });
}

const probes = [
  { url: "https://z.ai/subscribe", view: "Yearly", ids: [31,32,33], parse: text => personal(text, false) },
  { url: "https://z.ai/subscribe", view: "Team", ids: [284,285], parse: text => team(text, false) },
  { url: "https://bigmodel.cn/glm-coding", view: "连续包年", ids: [157,158,159], parse: text => personal(text, true) },
  { url: "https://bigmodel.cn/glm-coding?plantype=team", view: "团队套餐", ids: [160,283], parse: text => team(text, true) },
  {
    url: "https://cloud.google.com/products/gemini/pricing?hl=en", view: "Monthly", ids: [21,22],
    parse: text => ["Standard", "Enterprise"].map((name, i) => {
      const row = one(text, new RegExp("License fees \\(monthly commitment\\) License fees \\(12-month commitment\\) Gemini Code Assist " + name + " \\$([\\d.]+) / 1 month \\$([\\d.]+) / 1 month"));
      return observe(21+i, usd, { priceM: amount(row[1]), priceY: amount(row[2]) }, "", true);
    }),
  },
  {
    url: "https://docs.cloud.google.com/gemini/docs/codeassist/sunset", ids: [21,22],
    parse(text) {
      one(text, /no longer purchase new Gemini Code Assist Standard or Enterprise subscriptions/);
      return [21,22].map(n => observe(n, usd, {}, "renewal", true));
    },
  },
  {
    url: "https://docs.volcengine.com/docs/ark/model-pricing?lang=zh", view: "正文", ids: [210,211],
    parse(text) {
      const m = one(text, /Coding Plan 个人版 计费单价 套餐类型 订阅时长 价格 Lite 套餐 1 个月 ([\d.]+) 元\/月 3 个月 [\d.]+ 元\/季 Pro 套餐 1 个月 ([\d.]+) 元\/月 3 个月 [\d.]+ 元\/季/);
      return [210,211].map((n,i) => observe(n, cny, { priceM: amount(m[i+1]) }));
    },
  },
  {
    url: "https://help.aliyun.com/zh/model-studio/coding-plan", ids: [209],
    parse(text) {
      const m = one(text, /Pro 高级套餐 [^¥]{1,600}价格 ¥ ([\d.]+) \/月 用量限制 每 5 小时 ([\d,]+) 次请求 每周 ([\d,]+) 次请求 每月 ([\d,]+) 次请求/);
      const priceM = amount(m[1]);
      const related = one(text, /首次订阅 Pro 套餐.{1,90}官网目录价 ¥([\d.]+)\/月.{1,55}限量抢购/);
      if (priceM !== amount(related[1])) throw Error("Pro 价格表与续费说明冲突");
      return [observe(209,cny,{ priceM, limits: [m[2],m[3],m[4]].map(amount) }, "limited")];
    },
  },
  {
    url: "https://platform.stepfun.com/docs/zh/announcements/step-plan-tier-adjustment", ids: [84,87],
    parse(text) {
      const m = one(text, /调整前已订阅 Mini 或 Max（40,000M \/ ¥([\d.]+)）.{1,110}自动续费 按原套餐原价格扣款/);
      return [observe(84,cny,{},"renewal"), observe(87,cny,{priceM:amount(m[1])},"renewal")];
    },
  },
  {
    url: "https://commandcode.ai/zh/provider", ids: [73],
    parse(text) {
      const m = one(text, /Provider \$([\d.]+) \/月 \+ \$([\d.]+) 银行卡处理费/);
      return [observe(73,usd,{ priceM: amount(m[1]), cardFee: amount(m[2]) })];
    },
  },
  {
    url: "https://dev.meta.ai/help/subscriptions/what-is-a-muse-code-subscription", ids: [221,222,223,224],
    parse: text => ["Everyday","High","Power","Maximum"].map((tier,i) => {
      const m = one(text, new RegExp(tier + " Usage \\(\\$([\\d.]+)/month\\)"));
      return observe(221+i,usd,{ priceM: amount(m[1]) });
    }),
  },
  {
    url: "https://cline.bot/pricing", ids: [117],
    parse(text) {
      one(text, /Open Source Free For individual developers Install Cline/);
      return [observe(117,usd,{priceM:0},"listed")];
    },
  },
  {
    url: "https://kimchi.dev/pricing", ids: [226],
    parse(text) {
      one(text, /Open source .{1,160}Download Kimchi/);
      one(text, /from the free agent to enterprise deployment/);
      one(text, /How does the Open Source plan work\?.{1,320}No hosted inference/);
      return [observe(226,usd,{priceM:0},"listed")];
    },
  },
  {
    url: "https://roomote.dev/", ids: [120],
    parse(text) {
      one(text, /Roomote is free to self-host\./);
      return [observe(120,usd,{priceM:0})];
    },
  },
  {
    url:"https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans", vendors:["Cursor"],
    ids:[97,98,99,100,101,102],
    parse(text) {
      one(text,/New customers start on The X Subscription/);
      const section = one(text,/Legacy plan Price Comparable plan on The X Subscription Hobby Free Free (.{1,570}?) Comparable means/)[1];
      const patterns = [/Start \(India only\) ₹([\d,]+)\/mo, tax inclusive/,/Pro \$([\d.]+)\/mo /,
        /Pro\+ \$([\d.]+)\/mo /,/Ultra \$([\d.]+)\/mo Ultra /,/Teams Standard \$([\d.]+)\/user\/mo /,/Teams Premium \$([\d.]+)\/user\/mo /];
      return patterns.map((pattern,i)=>observe(97+i,i ? usd : "INR",{priceM:amount(one(section,pattern)[1])},"renewal",i>=4));
    },
  },
  {
    url:"https://docs.grok.com/x-subscription/pricing", vendors:["xAI"], ids:[218,219,220],
    parse(text) {
      const m = one(text,/Team plans are available on Premium at \$([\d.]+) per seat ?, Super at \$([\d.]+) per seat ?, and Ultra at \$([\d.]+) per seat/);
      one(text,/Plan Monthly Annual Included usage/);
      return [218,219,220].map((n,i)=>observe(n,usd,{priceM:amount(m[i+1])},"listed",true));
    },
  },
  {
    url:"https://docs.devin.ai/admin/billing/self-serve.md", vendors:["Cognition Devin Desktop（原 Windsurf）","Cognition Devin（云 agent）"],
    ids:[104,105,106,108,109,110,273],
    parse(text) {
      one(text,/four self-serve plans you can sign up for directly/);
      if (!text.includes("Devin Desktop")) throw Error("Desktop 资格不明确");
      const section = one(text,/Plan overview \| Plan \| For \| Price \| Members (.{1,500}?) Devin Pro, Max, and Teams are billed monthly only/)[1].replaceAll("\\$","$");
      one(section,/\*\*Free\*\* \| [^|]+ \| Free \| 1 \|/);
      const prices = [0,...["Pro","Max","Teams"].map(name=>amount(one(section,new RegExp("\\*\\*"+name+"\\*\\* \\| [^|]+ \\| \\$([\\d.]+)/month \\| "+(name==="Teams"?"Multiple":"1")+" \\|"))[1]))];
      return [104,105,106,108,109,110,273].map((n,i)=>observe(n,usd,{priceM:prices[i===6?3:i%3]},"listed"));
    },
  },
  {
    url:"https://support.huaweicloud.com/price-codeartsagent/codeartsagent_billing_0029.html", ids:[150,278,279,280,281],
    parse(text) {
      const m = one(text,/规格说明 体验版 轻享版 畅享版 优享版 尊享版 单月价格（元） ((?:[\d.]+ ){5})高峰期优先级 .{1,90}?套餐积分额度（积分） ((?:[\d,]+ ){5})主流模型/);
      const prices = m[1].trim().split(" "), credits=m[2].trim().split(" ");
      const listed = text.includes("官网 订阅，详细价格") ? "listed" : "";
      return [150,278,279,280,281].map((n,i)=>observe(n,cny,{priceM:amount(prices[i]),credits:amount(credits[i])},listed));
    },
  },
  {
    url:"https://support.huaweicloud.com/price-codeartsagent/codeartsagent_billing_0030.html", ids:[282],
    parse(text) {
      const m = one(text,/规格说明 专业版 席位数（个） 1个起购，可购买1~1000个席位 单月价格（元） ([\d.]+) 高峰期优先级 优先响应 套餐积分额度（积分） ([\d,]+)积分\/席位/);
      return [observe(282,cny,{priceM:amount(m[1]),credits:amount(m[2])},"listed",true)];
    },
  },
  {
    url:"https://cloud.baidu.com/doc/qianfan/s/Dmrabu8b6", vendors:["百度千帆"], ids:[178,179,272,180,181],
    parse(text) {
      const m=one(text,/月度积分额度（单位：个） 价格（元\/月） Mini \S+ ([\d,]+) ([\d.]+) Lite \S+ ([\d,]+) ([\d.]+) Standard \S+ ([\d,]+) ([\d.]+) Pro \S+ ([\d,]+) ([\d.]+) Max \S+ ([\d,]+) ([\d.]+) 套餐使用说明/);
      return [178,179,272,180,181].map((n,i)=>observe(n,cny,{credits:amount(m[i*2+1]),priceM:amount(m[i*2+2])}));
    },
  },
  {
    url:"https://platform.qianwenai.com/docs/token-plan/team/token-plan-team-overview.md",ids:[208,274,275],
    parse(text) {
      return ["标准","高级","尊享"].map((tier,i)=>{
        const m=one(text,new RegExp("\\| "+tier+"席位 \\| \\*\\*¥([\\d,]+)/席位/月\\*\\* \\| ([\\d,]+) Credits/席位/月 \\|"));
        return observe([208,274,275][i],cny,{priceM:amount(m[1]),credits:amount(m[2])},text.includes("支持按月订阅")?"listed":"",true);
      });
    },
  },
  {
    url:"https://platform.qianwenai.com/docs/token-plan/personal/token-plan-personal-overview",ids:[204,205,206,207],
    parse(text) {
      const m=one(text,/套餐档位与定价 Lite 套餐 Essential 套餐 Standard 套餐 Pro 套餐 定价 (.{1,270}?) 每月限额 ((?:[\d,]+ Credits ){4})并发 Agent/);
      const prices=m[1].replace(/ 新用户限时价 [\d.]+ 元\/月/g,"");
      const row=one(prices,/^([\d.]+) 元\/月 ([\d.]+) 元\/月 ([\d.]+) 元\/月 ([\d.]+) 元\/月$/);
      const credits=m[2].trim().split(" Credits");
      return [204,205,206,207].map((n,i)=>observe(n,cny,{priceM:amount(row[i+1]),credits:amount(credits[i].trim())}));
    },
  },
  {
    url:"https://www.dumate.cn/",ids:[199,200],
    parse:text=>["Pro","Max"].map((tier,i)=>{
      const m=one(text,new RegExp("个人 "+tier+" 版 ¥ [\\d.]+ /首月 次月起 ([\\d.]+) 元/月，可随时取消 立即购买 ([\\d,]+) 积分/月"));
      return observe(199+i,cny,{priceM:amount(m[1]),credits:amount(m[2])},"listed");
    }),
  },
  {
    url:"https://cloud.baidu.com/doc/COMATE/s/rlnvnio4a",ids:[201,259,260,261,262,263],
    parse(text) {
      const m=one(text,/类型 个人标准版 个人专业版 个人旗舰版 单价 免费 ￥(\d+)\/月 ￥\d+\/季 ￥(\d+)\/年 ￥(\d+)\/月 ￥\d+\/季 ￥(\d+)\/年/);
      const t=one(text,/类型 企业专业版 企业旗舰版 企业专属版 单价 ￥(\d+)\/人\/月 ￥\d+\/人\/季 ￥(\d+)\/人\/年 ￥(\d+)\/人\/月 ￥\d+\/人\/季 ￥(\d+)\/人\/年 ￥(\d+)\/人\/年/);
      const tiers = (row,seat,start) => [0,1].map(i=>observe(start+i,cny,{priceM:amount(row[1+i*2]),annualTotal:amount(row[2+i*2])},"",seat));
      return [observe(201,cny,{priceM:0}),...tiers(m,false,259),...tiers(t,true,261),observe(263,cny,{annualTotal:amount(t[5])},"",true)];
    },
  },
  {
    url:"https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh",ids:[212,255,256,257],
    parse(text) {
      const m=one(text,/套餐 Small Medium Large Max 价格 ((?:[\d.]+ 元\/月 ){4})月额度（AFP） ((?:[\d,]+ ){4})周额度（AFP） ((?:[\d,]+ ){4})5小时额度（AFP） ((?:[\d,]+ ){4})日额度/);
      const rows=m.slice(1).map(row=>row.replaceAll(" 元/月","").trim().split(" ").map(amount));
      return [212,255,256,257].map((n,i)=>observe(n,cny,{priceM:rows[0][i],limits:[rows[3][i],rows[2][i],rows[1][i]]}));
    },
  },
  {
    url:"https://antigravity.google/pricing/",ids:[276,277],
    parse(text) {
      const m=one(text,/Gemini Team plans .{1,90}? Starting at \$([\d.]+) USD Per seat per month billed annually\. .{1,60}?Team Premium starting at \$([\d.]+)\. .{0,10}Start Team Standard trial Buy Team Premium/);
      return [276,277].map((n,i)=>observe(n,usd,{priceY:amount(m[i+1])},"listed",true));
    },
  },
  {
    url:"https://kilo.ai/pricing",ids:[124,125],
    parse(text) {
      one(text,/Free & Open Source .{1,70} Free Usage is billed separately/);
      const m=one(text,/Teams Everything in Free, plus team management \$([\d.]+) \/user\/month/);
      return [observe(124,usd,{priceM:0}),observe(125,usd,{priceM:amount(m[1])},"",true)];
    },
  },
  {
    url:"https://docs.grok.com/x-subscription/pricing",vendors:["xAI"],ids:[25,26],
    parse(text) {
      one(text,/Existing Grok Build, SuperGrok, and X Premium plans continue unless you change or cancel them/);
      return [25,26].map(n=>observe(n,usd,{},"renewal"));
    },
  },
  {
    url:"https://docs.bigmodel.cn/cn/coding-plan/notice/usage-revision",ids:[154,155,156],
    parse(text) {
      one(text,/如果您正在使用 V2 版个人套餐 当前套餐的价格、权益、额度及计算方式均不受影响，可按照原套餐继续使用、续订和升档/);
      const row=one(text,/个人套餐 包月 包季 9 折 包年 8 折 Lite ([\d.]+) [\d.]+ ([\d.]+) Pro ([\d.]+) [\d.]+ ([\d.]+) Max ([\d.]+) [\d.]+ ([\d.]+) 若您符合/);
      return [154,155,156].map((n,i)=>observe(n,cny,{priceM:amount(row[1+i*2]),priceY:amount(row[2+i*2])},"renewal"));
    },
  },
  {
    url:"https://docs.z.ai/devpack/notice/usage-revision.md",ids:[36,37,38],
    parse(text) {
      one(text,/Previous plans are no longer sold to new users.{1,210}Users on plans discontinued on July 30 can still renew or upgrade them/);
      return [36,37,38].map(n=>observe(n,usd,{},"renewal"));
    },
  },
  {
    url:"https://developers.google.com/gemini-code-assist/docs/deprecations/code-assist-individuals",ids:[20],
    parse(text) {
      one(text,/stopped serving requests for the Gemini Code Assist for individuals.{1,180}applies to usage of Gemini CLI/);
      return [observe(20,usd,{},"retired")];
    },
  },
  {
    url:"https://platform.stepfun.com/docs/zh/step-plan/pricing",vendors:["阶跃星辰 StepFun"],ids:[85,86,258],
    parse(text) {
      const row=one(text,/档位 月度 Credit 月付 季付 年付 Plus 1,600M ¥([\d,]+) ¥[\d,]+ ¥([\d,]+) Pro 8,000M ¥([\d,]+) ¥[\d,]+ ¥([\d,]+) Max 20,000M ¥([\d,]+) ¥[\d,]+ ¥([\d,]+) 表中/);
      return [85,86,258].map((n,i)=>observe(n,cny,{priceM:amount(row[i*2+1]),annualTotal:amount(row[i*2+2])}));
    },
  },
  {
    url:"https://www.kimi.com/help/membership/membership-pricing",vendors:["月之暗面 Kimi"],ids:[161,162,163,254],
    parse(text) {
      const section=one(text,/套餐 连续包月 连续包年总价 年付折合每月 (.{1,480}?) 年付价格为一次支付/)[1];
      return ["Plus","Pro","Max","Ultra"].map((name,i)=>{
        const m=one(section,new RegExp(name+" ¥([\\d,]+)/月 ¥([\\d,]+)/年 ¥([\\d,]+)/月"));
        return observe([161,162,163,254][i],cny,{priceM:amount(m[1]),annualTotal:amount(m[2]),priceY:amount(m[3])});
      });
    },
  },
  {
    url:"https://commandcode.ai/pricing",ids:[68,69],
    parse:text=>["Go","GOAT"].map((tier,i)=>observe(68+i,usd,{priceM:amount(one(text,
      new RegExp(" "+tier+" \\$ ([\\d.]+) /month \\+ processing fee Up to \\$[\\d.]+(?: in credits included| credits).{0,139}?Subscribe What"))[1])},"listed")),
  },
  {
    url:"https://www.trae.ai/pricing",view:"Monthly TRAE",ids:[266,197,267,268],
    parse(text) {
      one(text,/Free \$0 [^$]{1,170}Get started Pro Recommended/);
      return [observe(266,usd,{priceM:0},"listed"), ...["Pro Recommended","Pro\\+","Ultra"].map((tier,i)=>{
        const m=one(text,new RegExp(tier+" \\$([\\d.]+) per month, auto-renews"));
        return observe([197,267,268][i],usd,{priceM:amount(m[1])},"listed");
      })];
    },
  },
  {
    url:"https://www.minimax.cn/m-plan",view:"连续包月",ids:[250,251,252,253],
    parse:text=>["Go 轻松上手","Explore 日常使用","Build 全力创造","Scale 无限可能"].map((tier,i)=>{
      const m=one(text,new RegExp(tier+" ￥ ([\\d,]+) /月 立即订阅"));
      return observe(250+i,cny,{priceM:amount(m[1])},"listed");
    }),
  },
  {
    url:"https://www.codebuddy.cn/pricing/",view:"月付",ids:[188,189,190,191],
    parse(text) {
      one(text,/体验版 .{1,35} 限时免费 .{1,16} 免费试用/);
      return [observe(188,cny,{priceM:0},"listed"), ...["标准版","高级版","旗舰版"].map((tier,i)=>{
        const row=one(text,new RegExp(tier+" [^￥]{1,55} ￥ (\\d+)\\s*/月 (?:1399/月 )?立即购买"));
        return observe(189+i,cny,{priceM:amount(row[1])},"listed");
      })];
    },
  },
  {
    url:"https://www.codebuddy.cn/pricing/?tab=enterprise",view:"企业",ids:[149],
    parse(text) {
      const row=one(text,/旗舰版 权益更新 ¥([\d.]+)\/人\/月 1人坐席起购 .{1,50}立即购买/);
      return [observe(149,cny,{priceM:amount(row[1])},"listed",true)];
    },
  },
  {
    url:"https://www.qiniu.com/ai/plan",view:"企业 Token",ids:[182,183,184],
    parse(text) {
      const s=one(text,/ S ¥ [\d,]+ \/ 月 企业认证优惠价 原价 ¥([\d,]+) \/ 月/);
      const m=one(text,/ Enterprise M .{1,50} M ¥ ([\d,]+) \/ 月/);
      const b=one(text,/ Enterprise B .{1,50} B ¥ ([\d,]+) \/ 月/);
      return [s,m,b].map((row,i)=>observe(182+i,cny,{priceM:amount(row[1])}));
    },
  },
  {
    url:"https://docs.z.ai/devpack/teamplan.md",ids:[284,285],
    parse(text) {
      const m=one(text,/5-Hour Credits \| Weekly Credits \|.{0,40}\| Standard Seat \| ([\d,]+) \| ([\d,]+) \| \| Premium Seat \| ([\d,]+) \| ([\d,]+) \|/);
      one(text,/minimum of 2 seats is required/);
      return [284,285].map((n,i)=>observe(n,usd,{quota:"每席 "+m[i*2+1]+" credits/5 小时、"+m[i*2+2]+" credits/周。"},"",true));
    },
  },
  {
    url:"https://docs.bigmodel.cn/cn/coding-plan/team.md",ids:[283],
    parse(text) {
      const m=one(text,/5 小时积分 \| 每周积分 \|.{0,90}\| 团队高级版 \| ([\d,]+) \| ([\d,]+) \|/);
      one(text,/2 个席位起购/);
      return [observe(283,cny,{quota:"每席 "+m[1]+" credits/5 小时、"+m[2]+" credits/周。"},"",true)];
    },
  },
  {
    url:"https://docs.packyapi.ai/docs/register/3-quota.html",ids:[51],
    parse(text) {
      const m=one(text,/1 元人民币等同于 ([\d.]+) 美元额度/);
      return [observe(51,cny,{exchange:amount(m[1])})];
    },
  },
  {
    url:"https://docs.duckcoding.ai/",vendors:["DuckCoding"],ids:[62],
    parse(text) {
      const m=one(text,/Default ¥ 0 [–-] 500 ([\d.]+)×\s*Claude Code ([\d.]+)×\s*CodeX/);
      return [observe(62,cny,{rates:[amount(m[1]),amount(m[2])]})];
    },
  },
];
module.exports = { probes };
