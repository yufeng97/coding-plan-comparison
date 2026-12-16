# 订阅价格补核 · 2026-12-16（北京时间）

[逐档结果与来源](../data/audit/subscription-followup-2026-12-16.csv)按永久 ID 对应[前一轮的 277 档](review-2026-12-16.md)。本次只重查其中 69 档未取得价格证据的记录，另核实并新增 3 档团队席位，现有 280 档。上次报告保留原样。

| 证据范围 | 原仅核权益或状态 | 原待复核 | 合计 |
|---|---:|---:|---:|
| 至少一个月费或起价 | 20 | 0 | 20 |
| 开源软件免费，推理另计 | 2 | 0 | 2 |
| 站内充值换算 | 0 | 1 | 1 |
| 需询价或未单列本档价格 | 12 | 0 | 12 |
| 按模型用量扣费 | 2 | 0 | 2 |
| 历史档案，保留原状态 | 8 | 1 | 9 |
| 仍缺本档可比现价 | 9 | 14 | 23 |
| **合计** | **53** | **16** | **69** |

核实的 20 档月价或起价与目录金额一致。前 3 行共 23 档更新相应核价证据，其余 46 档保留上次核价日期。表末的 23 档为本次补查中仍缺同口径现价的记录，与全站核价台账的待核状态统计范围不同。只查公开资料，未登录老用户账户、实际支付或测试续费。

## 取得了哪些定价依据

金额为原币。席位、区域、合同承诺和促销会影响实付。只核到月价的档位不据此推算已核实的年费。

| 官方依据 | 逐档结论 |
|---|---|
| [Google Cloud 许可费率](https://cloud.google.com/products/gemini/pricing?hl=en)与[停售说明](https://docs.cloud.google.com/gemini/docs/codeassist/sunset) | Code Assist Standard 和 Enterprise 老合同每席月承诺分别为 $22.80、$54，承诺 12 个月分别为 $19、$45，均按月出账。 |
| [Z.ai 个人版](https://z.ai/subscribe) | V3 Lite、Pro、Max 月费分别为 $18、$80、$168，年付折月为 $12.60、$56、$117.60。 |
| [智谱个人版](https://bigmodel.cn/glm-coding)与[团队版](https://bigmodel.cn/glm-coding?plantype=team) | V3 月标价依次为 ¥118、¥538、¥1,078，连续包月为 ¥94.4、¥430.4、¥862.4。团队标准版每席每月 ¥598。 |
| [Command Code Provider](https://commandcode.ai/zh/provider) | 月费 $15，银行卡另收 $1.01。FAQ 提到的用量抵扣按账单确认，避免重复计算。 |
| [StepFun 调档说明](https://platform.stepfun.com/docs/zh/announcements/step-plan-tier-adjustment) | ¥699 对应旧 Max 40,000M，限定存量续订，不代表新 Max 或旧 Mini。 |
| [Replit 发布公告](https://replit.com/blog/pro-plan) | Core 每月 $20，Pro 每月 $100 起。定价页直接访问返回 403，未重核年费。 |
| [百炼](https://help.aliyun.com/zh/model-studio/coding-plan)和[火山方舟](https://docs.volcengine.com/docs/ark/model-pricing?lang=zh) | 百炼 Pro 每月 ¥200，限量供应。方舟个人 Coding Plan Lite、Pro 每月 ¥40、¥200，每季 ¥120、¥600。首购优惠单列。 |
| [Meta Muse Code 帮助](https://dev.meta.ai/help/subscriptions/what-is-a-muse-code-subscription) | Everyday、High、Power、Maximum 四档美国月标价依次为 $5、$15、$50、$200。 |
| [Cline](https://cline.bot/pricing)与[Kimchi](https://kimchi.dev/pricing) | 个人开源工具免费。托管推理或自备模型有独立成本。 |
| [PackyAPI 钱包](https://docs.packyapi.ai/docs/register/3-quota.html) | ¥1 兑换 1 美元站内额度。没有固定包月费，未确认最低充值金额、分组折扣或退款条件。 |

新增的 [智谱团队高级版](https://docs.bigmodel.cn/cn/coding-plan/team.md)每席每月 ¥1,198，[Z.ai 团队标准与高级席位](https://docs.z.ai/devpack/teamplan.md)分别为 $88、$188。两家均至少购买 2 席，不可混购。标准席位每 5 小时 15,000 积分、每周 66,000 积分，高级席位每 5 小时 35,000 积分、每周 155,000 积分。

## 哪些仍缺现价

- **88code 6 档**。定价文档证书域名不匹配，访问首页受阻。搜索索引保留的旧价格不足以证明可交易，风险档案和推荐隔离继续保留。PackyCode 的 Codex 站单独计入历史档案，HTTP 502 未改变原有记录。
- **SuperGrok 4 档**。[美区应用商店](https://apps.apple.com/us/app/grok/id6670324846)内购金额缺少唯一周期映射。[原账户存续规则](https://docs.grok.com/x-subscription/pricing)不能证明网页端续费金额。
- **Z.ai V2、MiniMax Token Plan 各 3 档**。[Z.ai](https://docs.z.ai/devpack/notice/usage-revision.md)的历史示例和 [MiniMax](https://platform.minimax.cn/docs/m-plan/token-plan-notice.md)沿用原价的规则均不能确认每位老用户当前应付的金额。
- **Roomote Cloud 3 档**。搜索索引仍有 $49 起的旧说明。[当前主分支 README](https://github.com/RooCodeInc/Roomote/blob/develop/README.md)、[官网](https://roomote.dev/)和[发行记录](https://github.com/RooCodeInc/Roomote/releases/tag/v1.22.0)能确认免费自托管，未列旧云服务人数档的续费价格。
- **其余 4 档**。[DuckCoding 指南](https://docs.duckcoding.ai/)的索引能说明分组和累计充值阶梯，地区限制下无法确认当前倍率。[Chutes 公告](https://chutes.ai/news/community-announcement-february/)列出历史案例。[Devin](https://docs.devin.ai/admin/billing/self-serve.md)现行共享团队费无法换算原 full seat 的单席价格。StepFun 旧 Mini 缺少对应续费标价。

## 核价和定期复核

[订阅增量输入](../data/audit/input-subscription-followup-2026-12-16.json)和[渠道与存量规则输入](../data/audit/input-channel-review-2026-12-16.json)分别生成 [25 条](../data/audit/pricing-incremental-2026-12-16-2d9a7cac389a.json)和 [7 条](../data/audit/pricing-incremental-2026-12-16-9040ef9dc630.json)增量记录。后者含 6 条仅更新权益说明的记录。补核清单独立于[每周全量报告](maintenance.md#每周订阅套餐全量核查)，人工查到的公告或账户说明不一定能由脚本每周自动重现。
