export const googleTierAdvice = {
  "plan-0243": {
    fit: "偶尔用 Antigravity 在项目里改个函数、补几条测试，基础周额度能撑到下次刷新，就用免费版。",
    limits: "免费版可用 Gemini 4 Hydrogen，额度按周刷新。一次跨文件重构可能比几次小修改消耗更多额度。",
    switchTier: "每周多次因为额度停工，或需要用 Gemini 4 Neon 排查复杂问题，选付费 Pro。两档 Plus 在 Antigravity 里都和免费版同档。",
  },
  "plan-0017": {
    fit: "日常在 Antigravity 里写功能、改多份文件和跑测试，免费周额度常在工作日用完，适合 Pro。付费 Pro 可用 Gemini 4 Neon 和 Carbon。",
    limits: "额度每 5 小时刷新，另有周上限。Pro 有 5 TB 和 10 TB 两种容量，10 TB 的实际价格看结账页，两种容量适用同一档编程限额。",
    switchTier: "只在发版周偶尔超额，可以先按需补点数。若平常也常因 Gemini 额度中断调试，再升 Ultra 5x。",
  },
  "plan-0018": {
    fit: "平常就靠 Antigravity 跨模块改代码、反复跑测试，Pro 常在任务结束前用完，适合先选 Ultra 5x。",
    limits: "Antigravity 中 Gemini 模型共享的额度为 Pro 的 5 倍。每个任务的消耗不同，Claude 等第三方模型另有上限。",
    switchTier: "Pro 通常够用、只在发版前超额，可留在 Pro 临时补点数。若 5x 也连续几周用尽，再比较升 20x 与补点数的花费。",
  },
  "plan-0019": {
    fit: "持续用 Gemini 同时跑迁移、重构和测试等长任务，5x 已连续几周提前用尽，且每月补点数常超过两档的 100 美元差价，适合 20x。",
    limits: "Gemini 编程额度为 Pro 的 20 倍，相当于 Ultra 5x 的 4 倍。第三方模型单独限流。",
    switchTier: "5x 通常能撑到刷新，或主要卡在第三方模型上，就留在 5x。只有个别冲刺周超额，可单独买点数。",
  },
};
