import { tierAdviceReasons, type TierAdvice } from "./tier-advice";
import { catalogGuideReasons } from "./vendor-guide";

/* 手动查档才会用到的非编程升级、组织席位和存量套餐。 */
const guideOnlyAdvice: Partial<Record<string, TierAdvice>> = {
  "plan-0001": {
    fit: "偶尔在网页版贴一段代码，请 Claude 解释或帮忙排错，可以从 Free 开始。",
    switchTier: "需要在终端或 IDE 里用 Claude Code 修改项目时，从 Pro 开始比较。",
  },
  "plan-0005": {
    fit: "团队希望统一管理成员和账单，并让开发者使用 Claude Code，可以先配标准席位。",
    switchTier: "经常用尽额度的成员可单独升级 Premium，两种席位可以混搭。",
  },
  "plan-0006": {
    fit: "标准席位的额度经常打断连续开发，可以给这些成员配 Premium。",
    switchTier: "其他成员可继续使用标准席位。需要自动同步成员或审计日志时，再比较 Enterprise。",
  },
  "plan-0007": {
    fit: "组织需要通过 SCIM 同步成员、按角色控制权限或保留审计日志时，适合评估 Enterprise。",
    switchTier: "预算要同时计入年约席位费和 API 用量。只需要统一账单和成员管理时，可先比较 Team。",
  },
  "plan-0016": {
    fit: "常把代码片段贴进 Gemini 网页问思路，又用得上 400 GB 云存储，适合这档 Plus。",
    limits: "Plus 增加的是 Gemini 应用用量。用 Antigravity 改项目，仍是免费版的基础周额度和模型。",
    switchTier: "只用 Antigravity 就选免费版。只缺存储可升到 2 TB Plus。需要更高编程额度或 Gemini 4 Neon 则选 Pro。",
  },
  "plan-0246": {
    fit: "已经用满或快用满 400 GB，照片、邮箱和项目文件需要 2 TB 空间，又想保留 Plus 的 Gemini 网页权益，选这一档。",
    limits: "比 400 GB Plus 每月多付 5 美元，两档的 Antigravity 模型和基础周额度相同。",
    switchTier: "400 GB 够用就留在便宜的 Plus。经常因编程额度停工，选 Pro 才会提高 Antigravity 限额。",
  },
  "plan-0244": {
    fit: "团队需要给开发者分配受管理的 Antigravity 或 Android Studio 席位，可以从 Gemini Enterprise Standard 开始。",
    limits: "每席每月贡献 10 美元的 Gemini 开发工具额度，按周在团队共享。需要开通 Cloud Billing 并分配权限，Claude 等合作方模型另计费。",
    switchTier: "偶有高峰可按需开启超额付费并设预算。团队长期用尽共享额度，再把 Plus 报价与当前超额账单比较。",
  },
  "plan-0245": {
    fit: "团队已有 Standard，开发者常用尽共享的 Gemini 额度，也需要更大的企业数据索引空间，适合比较 Plus 的席位报价。",
    limits: "每席每月贡献 15 美元的 Gemini 开发工具额度，按周共享。与 Standard 一样，调用合作方模型要额外付费。",
    switchTier: "Standard 的共享额度已足够，或支出主要来自 Claude，就保留 Standard。若项目用量零散，可比较纯按量方案。",
  },
  "plan-0021": {
    fit: "已有 Code Assist Standard 合同，团队仍靠原 IDE 插件或 Gemini CLI 维护项目，可在迁移期间按原合同续用。",
    limits: "已停止新售。老客年约可续至 2027 年 1 月 31 日，月约可续至 2027 年 12 月 31 日。",
    switchTier: "新购团队、或准备迁移到 Antigravity 的老客，先看 Gemini Enterprise Standard。",
  },
  "plan-0022": {
    fit: "已有 Code Assist Enterprise 合同，开发者仍依赖私有代码库定制补全，可把续约作为迁移过渡。",
    limits: "已停止新售。老客年约可续至 2027 年 1 月 31 日，月约可续至 2027 年 12 月 31 日。",
    switchTier: "新购团队从 Gemini Enterprise Standard 核对所需功能和开发额度，共享额度长期不足再比较 Plus。",
  },
  "plan-0218": {
    fit: "团队想集中付费、管理成员，并给日常写代码和审查 PR 的同事开席位，可从 Teams Premium 起步。",
    limits: "每席有独立的 4 倍 Plus 第一方周额度。第三方模型从首次调用起扣团队充值余额，未获豁免的模型另加每百万 token 0.25 美元。",
    switchTier: "可混搭席位，只给连续几周耗尽第一方额度的成员升 Super。个人使用同样的编码功能可选个人 Premium。",
  },
  "plan-0219": {
    fit: "同一团队里，负责跨仓库改动或长时间运行 Agent 的成员经常用完 Premium，可单独给这些人配 Super。",
    limits: "每席有独立的 15 倍 Plus 第一方周额度。第三方模型从首次调用起另扣团队充值余额，部分模型还收 Cursor 附加费。",
    switchTier: "能在 Premium 周额度内收工的成员保留 Premium。只有 Super 也反复用尽、需要频繁充值的成员才值得升 Ultra。",
  },
  "plan-0220": {
    fit: "少数成员持续用第一方模型跑并行任务，Super 席位多周用尽，每人每月额外用量常超过 100 美元，可给这些成员配 Ultra。",
    limits: "每席有独立的 50 倍 Plus 第一方周额度，多余用量无法分给同事。第三方模型从首次调用起另付，部分模型还收 Cursor 附加费。",
    switchTier: "成员各自够用时可混搭 Premium 和 Super。如果采购要求多个成员共用订阅额度或签定制合同，联系 Enterprise。",
  },
  "plan-0103": {
    fit: "组织希望开发者共用用量池，或采购需要发票结算和定制条款，可以联系 Cursor Enterprise。",
    limits: "Enterprise 按合同报价，预算要结合席位数、包含的用量及第三方模型费用与销售确认。",
    switchTier: "只要集中付费、单点登录和用量统计，Teams 就能满足。可按每个人的实际用量混搭 Premium、Super 和 Ultra 席位。",
  },
  "plan-0024": {
    fit: "已有 SuperGrok Lite，偶尔想在网页或手机上用 Grok Build 做个小应用，可以先沿用旧账户。",
    limits: "Lite 无法关联 Grok Bot，实际续费价请看原账户账单。新用户从 X Subscription 开始。",
    switchTier: "偶尔做原型先试 Free。想在 Cursor 本地持续改代码看 Plus，需要 Grok Bot 或云端 Agent 再看 Premium。",
  },
  "plan-0025": {
    fit: "已有 SuperGrok，习惯在终端用 Grok Build 改代码，原有用量够用就可以续用。",
    limits: "原订阅者仍可用 Grok Bot，旧 X Premium+ 用户也可关联账户。多个旧订阅的 Bot 额度取较高一份。",
    switchTier: "还需要 Cursor 云端 Agent 和 Bugbot，可比较同为每月 30 美元的 X Subscription Premium。切换后无法恢复旧档。",
  },
  "plan-0026": {
    fit: "已有 SuperGrok Plus，经常在 Grok Build 与 Grok Bot 间切换，原有用量能覆盖日常开发，可以保留。",
    limits: "这是旧订阅。Grok Bot 可关联现有订阅，与旧 Cursor 套餐同时关联时取较高额度。",
    switchTier: "想让 Grok 与 Cursor 共用每周第一方额度，可比较 X Subscription Super。若用量很轻、主要需要云端 Agent，先比较 Premium。",
  },
  "plan-0027": {
    fit: "已有 SuperGrok Heavy、经常用 Grok Build 或旧 Grok Bot 跑任务，可以先看原账户的实际续费额和最近用量。",
    limits: "旧 Heavy 可关联 Grok Bot，历史网页价格仍待核，续费金额以原账单为准。新用户从 X Subscription 开始。",
    switchTier: "想同时用 Cursor 并改为按周共享额度，可对比 Super 和 Ultra，按第一方实际用量选择。切换后无法回到原订阅。",
  },
  "plan-0097": {
    fit: "已在印度订阅 Cursor Start，习惯用 Grok 或 Composer 写代码、偶尔启动云端 Agent，每月 649 卢比含税的原档可续用。",
    limits: "仅旧印度账户，模型限标准速度。月额度用尽须等刷新，无法加购用量，也不能用第三方模型。",
    switchTier: "要继续用云端 Agent，或想在 Cursor 里调用 Claude、GPT，转统一订阅时比较 Premium。新用户只在本地用 Grok 可看 Plus。",
  },
  "plan-0098": {
    fit: "已有旧 Cursor Pro，每月轮流用 Grok、Composer 与 Claude 或 GPT 改代码，两份月额度都够用时适合保留。",
    limits: "Cursor 模型和第三方模型分别计入各自的月额度。个人用户主动开启按量付费后，才会在额度之外产生使用费。",
    switchTier: "两份额度经常用尽，可在旧档中比较 Pro+。若主要用第一方模型且想同时用 Grok，可比较新 Premium，第三方模型将从首次调用起另付。",
  },
  "plan-0099": {
    fit: "已有旧 Cursor Pro+，常用第三方模型审查实现，也常用第一方模型写代码，两份月额度都用得上，可以保留。",
    limits: "两份额度各自按月刷新，使用高价第三方模型会更快耗尽相应额度。转入新 X Subscription 后无法回到旧档。",
    switchTier: "两份额度都很少用完可降旧 Pro，经常两边用尽可比较旧 Ultra。如果主要消耗第一方模型，可比较新 Super 的每周额度。",
  },
  "plan-0100": {
    fit: "已有旧 Cursor Ultra，日常要在 Cursor 长时间调用 Claude、GPT 等模型，且每月能用上所含第三方额度，适合续用。",
    limits: "第一方和第三方模型各有月额度。一旦迁入同价的新 Ultra，第一方改为与 Grok 共用周额度，第三方模型从首次调用起另付。",
    switchTier: "第三方模型用得少但经常需要更多第一方用量，可比较新 Ultra。两份月额度都用不完，可先降到旧 Pro+。",
  },
  "plan-0101": {
    fit: "已有旧 Cursor Teams，成员平常用第一方模型改代码，也想保留每席自带的第三方模型月额度，可继续配 Standard。",
    limits: "两份月额度按席分配。团队默认开启超额按量付费，管理员可设上限。已有 Grok Business 席位的成员也可用原 Grok 账户登录 Grok Bot。",
    switchTier: "少数成员经常用尽，可只给他们配旧 Premium 席位。团队主要用第一方模型时，可比较新 Teams Premium，第三方从首次调用起另付。",
  },
  "plan-0102": {
    fit: "已有旧 Cursor Teams，个别成员的 Standard 席位常提前见底，Premium 为同一人提供 5 倍 Standard 月额度。",
    limits: "第一方和第三方各有独立月额度，按席分配。超出额度后会按团队的用量付费设置计费。",
    switchTier: "重度成员减少，可将相应席位降回旧 Standard。要把 Grok 和 Cursor 的第一方额度合并，可比较新 Teams Super，并单算第三方费用。",
  },
};

export function guideAdviceReasons(plan: Plan) {
  return tierAdviceReasons(plan, undefined, guideOnlyAdvice[plan.id]) ?? catalogGuideReasons(plan);
}
