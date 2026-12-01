export const xaiTierAdvice = {
  "plan-0213": {
    fit: "想先试试 Cursor 能否读懂自己的项目，偶尔让 Agent 改个函数、补个测试，可以从 Free 开始。",
    limits: "免费 Agent 用量有限，无法在云端后台跑任务。",
    switchTier: "开始每周用 Cursor 写代码、免费额度常在中途用完，选 Plus。需要云端任务或自动审查 PR，直接看 Premium。",
  },
  "plan-0214": {
    fit: "每周用 Cursor 写几次代码，主要在本机用 Grok 改实现、补测试，Plus 就够用。",
    limits: "Grok 和 Cursor 共用一份每周额度。Plus 限第一方模型，也不含云端 Agent 或 Bugbot 代码审查。",
    switchTier: "偶尔用尽可等额度刷新或临时充值。经常每周用尽，或需要在 Cursor 用第三方模型、让 Agent 在云端工作，选 Premium。",
  },
  "plan-0215": {
    fit: "常用 Cursor 开发，想把任务交给云端 Agent，或让 Bugbot 自动审查 PR，Premium 是包含这些功能的入门档。",
    limits: "Grok 和 Cursor 共用相当于 Plus 4 倍的第一方周额度。在 Cursor 调用 Claude、GPT 等第三方模型，从第一次起就按 API 牌价另扣充值余额。",
    switchTier: "只在本机用 Grok 且用量轻，Plus 更省。连续几周都在工作结束前耗尽第一方额度，再考虑 Super。",
  },
  "plan-0216": {
    fit: "每天用 Grok 和 Cursor 跨文件改代码、跑多轮测试，Premium 的第一方额度经常撑不到下次刷新，适合 Super。",
    limits: "第一方周额度为 Plus 的 15 倍，高峰期可优先访问模型。Cursor 的第三方模型仍从首次调用起另计费。",
    switchTier: "只有发版周用量高，可留在 Premium 临时充值。Super 也常在一周中途用完，再比较升 Ultra 和补充第一方额度的花费。",
  },
  "plan-0217": {
    fit: "用第一方模型持续运行多个 Cursor 任务，Super 已连续几周见底，且每月为这些任务补充的用量常超过 100 美元，值得考虑 Ultra。",
    limits: "Grok 和 Cursor 共用相当于 Plus 50 倍的第一方周额度。第三方模型从首次调用起另付，升级也要继续付这笔费用。",
    switchTier: "Super 通常够一周，或账单主要花在 Claude、GPT 等第三方模型上，保留 Super 更划算。",
  },
};
