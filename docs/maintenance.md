# 数据维护手册

核价、资讯巡检、新厂商收录、模型评测与贡献者验收的操作流程。站点使用说明见 [README](../README.md)，代码结构与发布见 [架构与发布](architecture.md)，提交格式见 [贡献指南](../CONTRIBUTING.md)。

## 每日自动更新

本机 Codex 的“Coding Plan 每日资讯与数据巡检”负责[审查、修复和跟踪发布](../.github/automation/codex-news-review.md)。只有两份新闻 JSON 的 PR 可走精选自动发布。每次推送或 main 变化都要核对新差异并重新登记审核。没有审核记录时，自动合并作业会明确报错，补审后重跑。正式改价和评测仍单独复核。浏览器验收执行 `npm run build:site` 后运行 `node scripts/news/verify-live.mjs`，对照两个站点的首页日期、标题和点击后的第一条公告。

GitHub Actions 按北京时间定时运行下面的工作流，也都可以在 Actions 页手动运行。定时任务在高峰期可能延迟几分钟到一小时。

| 时间 | 工作流 | 内容 | 上线方式 |
|---|---|---|---|
| 08:17 | [每日资讯采集](../.github/workflows/news-collect.yml) | 无需 Claude 凭据，采集最近 14 天的资讯并保存待审队列、页面基线与报告 | 完整报告供复核，采集结束后触发每日数据更新 |
| 资讯采集完成后 | [每日数据更新](../.github/workflows/daily-data.yml) | 官方编程新闻、OpenCode 核价、欧洲央行参考汇率、公开评测采集 | 新闻、已适配的核价与汇率：完整 CI 通过后自动快进 `main` 并发布。评测：有变化时开 PR，维护者复核后合并 |
| 09:00 | [每日价格与资讯巡检](../.github/workflows/daily-inspection.yml)（可选） | 资讯采集；Claude Code 逐条核实官网并修改正式数据 | 开 PR，维护者复核后合并 |
| `main` 的 CI 每次通过后 | [部署 GitHub Pages 与 Vercel](../.github/workflows/pages.yml) | 调用 [发布网站](../.github/workflows/deploy.yml)，检查、构建并发布同一提交 | 发布 GitHub Pages；配置 Vercel 凭据后同时发布主站 |

工作流用 `GITHUB_TOKEN` 推送的提交，不会再触发 push 事件的 CI 与发布。所以每日工作流先推候选分支（`automation/*`），自己调用同一份 [CI](../.github/workflows/ci.yml) 检查这个提交，需要时再自己调用发布。

官方新闻索引保留最近 100 条，只记录官方 RSS 或博客明确发布的编程标题、同源链接、来源及时间。数据更新读取触发它的 main 采集报告；手动运行使用最近 48 小时内的报告。单个来源失败时保留已有记录，第三方线索、页面变化和未接入自动核价的套餐权益进入人工复核队列。可在网站“重要动态”查看最近 8 条。重跑相同报告不会创建重复提交。

## 新闻候选采集

[手工公告](../data/sources/data.js)的 `DYNAMICS` 可写 `title` 和 `summary`。标题用一句短话点明变化，首页与动态列表共用。摘要交代生效时间、影响对象和例外，`text` 保留完整条款，读者可展开查阅。未写摘要时正文直接展示。同日同源已有精选时沿用精选标题与原有合并规则。`checked` 核对记录不加标题或摘要。编辑后运行 `npm run catalog:build` 和 `npm run validate`。

[每日资讯采集](../.github/workflows/news-collect.yml) 的 cron 为 `17 0 * * *`（UTC），即北京时间每天 08:17。将配置合入默认分支并启用 Actions 后即可定时运行，不依赖本机或 Claude/API 密钥。保留 `workflow_dispatch` 手动入口，`days` 可设为 1–365；定时触发使用 14 天滚动窗口，已有队列按 URL 去重，降低短暂延迟或失败造成漏采的风险。

在 Actions 页选择「每日与手动采集 Coding Plan 资讯」并点 **Run workflow** 试运行。完成后从运行详情的 **Artifacts** 下载 `coding-plan-news-<run_id>-<run_attempt>`，里面包含 `latest.json`、`inbox.json`、`state.json`、`health.json`；如果隔离过损坏队列，还会保留 `news-corrupt/` 的原始文件。来源部分失败仍保留成功候选和报告，并把运行标为失败。

官网编程新闻与模型发布的标题和链接由每日数据更新同步。OpenCode 的自动核价范围见下节。其余价格、额度和套餐可用性由维护者按下文规则核实。需要自动核实并起草 PR 时，再按下面的可选 Claude 巡检配置凭据。

候选导出后自动生成 `guide-impact.json`，只随本次采集报告归档。专用分支仍只推送候选和来源健康。匹配报告沿用专题的工具与完整版本规则，关联候选 ID、内容哈希、状态、发布日期和受影响路径。价格及权益提示、日期缺口和命中专题仅用于人工复核排序。保留未命中条目、暂缓记录和失败来源。上一次的匹配结果不能补作当天的证据。

本机复查同一轮的完整队列，先确认采集报告可用。以下命令的第一步失败时不要读取旧导出。

```sh
npm run news:feed -- --require-today --all --inbox data/audit/news/inbox.json --output data/audit/news/pending-candidates.json
npm run news:impact
```

自定义回放用 `npm run news:impact -- 输入.json 输出.json`。核对报告时间、来源错误和未发表原文。拒绝截断、失败或数量不符的队列。报告与本机用户数据都不随站发布。

### 每周订阅套餐全量核查

[周检工作流](../.github/workflows/weekly-subscriptions.yml)计划于北京时间每周一 09:37 在 main 上运行，支持在 [GitHub Actions](https://github.com/yufeng97/coding-plan-comparison/actions/workflows/weekly-subscriptions.yml) 手动执行。修改该工作流或 `scripts/subscriptions/` 下的周检脚本并推送到 main 时额外运行一次。仅授予仓库与 Actions 读取权限。周检独立于原有的每日核价，不改目录、推荐和成功核价日期。

本地在已按 lockfile 安装依赖的工作区运行以下命令。浏览器只打开登记的公开页，切换指定付款周期或团队版，不登录、不下单。

```sh
npx playwright install chromium
npm run pricing:weekly
```

每次按当前 `PLANS` 的永久 ID 建清单，含停售、仅续费和风险档案。读取登记的官网、核价证据和补充来源，同一静态地址只发起一组请求。复用每日核价解析器，并通过[补充规则](../scripts/subscriptions/probes.js)核对动态档位、计费周期、各时间窗口额度、上架、限量、售罄和存量资格。核到部分字段只说明这些字段已比对。页面没有列出套餐、地区受限、证书错误或无法访问均不能直接推断停售。

在运行摘要查看计数和优先事项。下载 `subscription-weekly-运行编号-尝试次数` 产物，保留 60 天。本地输出位于 `data/audit/subscription-weekly/`，不随网站发布。

1. 先在 `review.csv` 看字段差异和新证据，再看失去覆盖、页面变化、来源异常和证据不足。分别查看价格、额度、上下架的已比对字段与原文链接。共用一页的多个档位可能收到相同提醒。
2. 用 `report.json` 查每一项的目录值、读取值、计费视图及来源错误。按原币、席位、地区、购买资格和周期复核原文，确认后按增量核价规则提交。仅核实权益时标记 `entitlementsOnly`。参考[本次 69 档补核记录](subscription-followup-2026-12-16.md)。
3. `summary.md` 汇总结果。`baseline.json` 保存可读页面的指纹。下次取主线最近成功运行的基线，对照金额、额度、售卖用语及档名变化。新来源或报告过期时建立新基线，依然对照目录。访问失败时保留上次成功的页面指纹，不沿用上次的字段结论。整轮取不到任何有效价格证据时作业失败，仍上传诊断信息。

[覆盖统计](../scripts/subscriptions/coverage.js)按价格、额度和上下架三个字段分别计算。每档每个字段最多计一次。取得证据包括一致、有差异、目录尚缺可比值的新证据。新证据不表示发生变更。额度分为含数值和仅限额规则，重置时间不算用量数字。核到的数值可能是积分、次数、倍率、席位或并发等部分指标。公开列出只表明有现行订购说明或对应购买入口，具体库存、资格和地区仍以下单时为准。其他待核线索不计入覆盖。

在 `review.csv` 按「较上期失去覆盖」筛选，可定位页面改版或来源中断。只比较本次和上次报告共有的永久 ID。GitHub 从最近成功产物读取上次的 `report.json`，本地默认读取上次输出，可用 `SUBSCRIPTION_PRIOR_REPORT` 指向另一份报告。没有可用基线时跳过跨期比较。

增补只读字段时在[周检规则](../scripts/subscriptions/audit.js)引用的厂商模块登记网址、永久 ID 和原文匹配条件。动态页面的计费视图由[浏览器](../scripts/subscriptions/render.js)等待选中后读取。[逐档比对](../scripts/subscriptions/details.js)按目录原币、席位和周期检查，补充规则缺失或命中不唯一时在 `report.json` 的 `gaps` 中记录。执行 `node tests/scripts/test-subscription-weekly.js` 检查异常输入，再用 `npm run pricing:weekly` 验证真实来源。

### 厂商官网自动核价

每日新闻采集结束后，GitHub Actions 运行 `npm run pricing:official`。目录内 61 个厂商或地区产品均有官网核查入口。专用解析器覆盖 92 档套餐，另有 188 档登记在[结构化报价清单](../scripts/build/official-pricing/structured-sources.json)。清单中的 `url` 必须与永久 ID 在套餐目录中的地址一致，官网迁移后通过 `canonical` 指定已核实的最终下载地址。按席位、限地区、仅老用户和其他特殊条件仍需人工核对。运行摘要列出已核实和仍需复审的数量。

核价日志分开列出主来源和可选目录的失败数。可选页面返回 200 但缺少能唯一匹配的常规月费时，相关套餐仍待复核。页面只有导航数据时也适用这一规则。页面无法下载或商品数据损坏时，保留失败原因、待复核数量以及原有价格证据。

OpenCode Go、Go Plus、Go Teams 同时核对订阅表和模型额度接口，Teams 还需正文明确最低席位及相同的席位单价。Freebuff 付费档以月付卡片与常见问题相互核对，年付总额来自明确的全年报价。其他来源按各自的官方口径读取积分、窗口、API 标准价或续费资格。只确认权益的记录使用 `entitlementsOnly` 写入增量台账和变更历史，保留原核价日期与来源。详见[核价解析器](../scripts/build/update-official-pricing.js)和[增量核价规则](../CONTRIBUTING.md#增量核价)。

只有固定官方来源能唯一匹配套餐、币种、计费单位及字段时才更新。原币、席位、订阅存量用户、分地区权益和促销生效日分别核对。某个来源访问失败或表格含义发生变化，工作流在来源健康作业列出原因，其他已核实的数据仍可进入候选。没有差异时保留原提交。新套餐、定制报价或需要登录后才可见的金额可通过 PR 补充官方证据。

候选提交通过 Linux、Windows 和三种浏览器的完整 CI 后，工作流快进合入 main 并发布。Cursor 可提供线索，自动核价和合并直接在 GitHub Actions 完成。事后可打开当次运行的来源摘要、[增量核价台账](../data/audit/)和[变更历史](../data/audit/change-history.json)，按永久 ID 查看字段前后值、来源和核查日期。11 月 17 日至 29 日的历史提案见 [13 个 PR 的逐条核对记录](../data/audit/pr-review-2026-11-30.json)。

小米 MiMo 的[套餐表](https://mimo.mi.com/docs/zh-CN/price/token-plan)分个人和团队。解析器按表头和额度周期识别，核对个人四档年额度是否等于月额度的 12 倍。个人年费读取人民币全年总额，折月价用总额除以 12，折扣文案不参与推算。缺表、重复或额度不符时需人工复核。变更扣减系数时同步维护 `MIMO_TOKEN_RATES` 和来源证据，它们参与维护摘要校验。普通 [API 牌价](https://mimo.mi.com/docs/zh-CN/price/pay-as-you-go)单独核对，区分实时、批量、缓存和极速版。[增量输入示例](../data/audit/input-mimo-2026-12-12.json)

### 汇率

`npm run rates:update -- --stale-days 7` 只在下面两种情况写入，避免每天只改日期的提交：

- 页面显示的 USD/CNY（两位小数）变了；
- 现有汇率已满 7 天。

写入后依次生成维护摘要、类型化目录和 README 统计，候选提交推到 `automation/rates`。完整 CI（Linux／Windows、三种浏览器）通过后，工作流：

1. 在该提交上写 `daily-data/full-ci` 成功状态，手动发布 Pages 时据此认可这次 CI；
2. 用 Git 引用接口把 `main` 快进到该提交。如果 `main` 在运行期间已前进，不强推，第二天基于新的 `main` 重做；
3. 调用发布工作流，发布到 GitHub Pages 与 Vercel。

### 公开评测

`npm run benchmark:collect` 采集固定的官方榜单。`node scripts/benchmarks/public-scores.js summary` 统计采集结果与正式数据相比的新增、变化和撤回；只刷新核查时间不算变化。

HLE 主站连接中断、超时或网关暂时不可用时，从[官方 www 站点](https://www.lastexam.ai/)重新读取原始量化表、Diamond 页面和对应脚本。候选记录实际下载地址与哈希。相同页面只切换这两个官方域名时不计为成绩或协议变化。证书、访问授权、表格内容或工具文档校验失败时仍停止刷新。

有变化时：

1. 以审核者「GitHub Actions 每日采集（待维护者复核）」生成候选，推到 `automation/benchmarks`；
2. 跑完整 CI；
3. 开 PR，正文列出变化表与 CI 结果。

按[模型公开评测如何更新](#模型公开评测如何更新)的要求逐榜核对官方页面后再合并。数字有误时不要合并，先修正 adapter，再等下一次采集。PR 没合并期间，之后每天的运行会更新同一个 PR。

失败通知的规则如下，连续失败次数保存在 Actions 缓存中：

- 评测来源单次失败只记警告；
- 同一来源连续失败 2 次以上，本次运行标为失败，GitHub 会发通知；
- 汇率接口重试后仍失败，本次运行也标为失败。

### 价格与资讯（Claude，可选）

价格、套餐与资讯要打开官网核对原文，脚本无法可靠判断，所以交给 Claude Code，再由维护者在 PR 里复核。流程如下：

1. 恢复资讯队列缓存（与[每日资讯采集工作流](../.github/workflows/news-collect.yml)共用，同时只运行一个），采集资讯候选并导出 triage。
2. Claude Code 按[巡检说明](../.github/automation/daily-inspection.md)逐条核实：写增量核价输入、运行核价同步、更新动态与变更日志，再跑校验和测试。限制：
   - 它运行在没有推送凭据的检出里；
   - 子进程环境里的凭据会被去掉（`CLAUDE_CODE_SUBPROCESS_ENV_SCRUB`）；
   - 只能运行列出的 npm 脚本和只读命令。
3. 所有改动都必须在数据路径白名单（`DATA_PATHS`）内，否则不生成 PR；白名单由 `tests/scripts/test-workflows.js` 守住。补丁由单独作业提交到 `automation/inspection`，跑完整 CI 后开 PR，正文是 Claude 按 PR 模板写的证据清单。
4. 资讯队列的审核决定随缓存保存。下载运行的 artifact，可以看到 Claude 的巡检说明、补丁、采集报告、完整队列与状态，以及隔离后的损坏队列原件。采集失败由独立健康作业标记失败；仍可用的候选继续核实并生成待人工审核的 PR。

网页内容可能含提示注入。合并前：

- 逐条打开 PR 里的官方链接核对；
- 确认改动只在数据文件里；
- `data.js` 是会被执行的脚本，出现函数或逻辑改动时不要合并。

启用后可以关掉 Codex 里的本机巡检，避免两边重复整理同一批候选；两边的资讯队列互不同步。

### 启用步骤

1. **评测 PR 权限**。默认可保留仓库现有权限。Actions 推送候选并运行完整 CI，维护者从运行摘要的链接创建 PR；已有评测 PR 会随候选分支更新。若需自动新建 PR，可在 Settings → Actions → General → Workflow permissions 勾选「Allow GitHub Actions to create and approve pull requests」。巡检工作流自动新建 PR 也需要此设置。
2. **Pages 来源**：Settings → Pages 的 Source 保持 **GitHub Actions**。
3. **自动发布 Vercel 主站**：在 Settings → Secrets and variables → Actions 添加：
   - Secret `VERCEL_TOKEN`，在 Vercel 账户设置中创建部署专用令牌，范围限定到该项目或所属团队；
   - `VERCEL_ORG_ID` 与 `VERCEL_PROJECT_ID`，取本机 `.vercel/project.json` 的 `orgId`、`projectId`，放在 Secrets 或 Variables 均可。

   三项均未设置时只发布 GitHub Pages。设置了其中一部分时，Vercel 作业会报错并列出缺项。自动发布成功后，可用 Vercel 部署元数据中的 `sourceCommit` 核对通过 CI 的提交。手动发布可用 `npm run deploy -- --prod`。
4. **Claude 巡检**：二选一添加 Secret。未配置时巡检工作流直接跳过。
   - `CLAUDE_CODE_OAUTH_TOKEN`：本机运行 `claude setup-token` 生成，用 Claude 订阅额度；
   - `ANTHROPIC_API_KEY`：按 API 用量计费。

   可选变量 `CLAUDE_INSPECTION_MODEL` 指定模型。工作流里固定的 Claude Code 版本（`CLAUDE_CODE_VERSION`）需要手动升级。
5. **试运行**：在 Actions 页手动运行「每日与手动采集 Coding Plan 资讯」，确认 artifact 和来源健康；再按已启用的功能运行「每日数据更新」和「每日价格与资讯巡检」，确认候选、CI、PR 与发布都正常。未配置 Claude 凭据时，08:17 的新闻采集仍照常运行。

公开仓库 60 天没有活动时，GitHub 会自动停用定时工作流，需要到 Actions 页重新启用。

### 用 Cursor 云电脑巡检与审 PR

GitHub Actions 负责确定性采集（每天 08:17 采集并把增量候选 JSON 推到专用分支 `automation/news-feed`）。Cursor 云电脑在此之后按**双轨制**分工执行：

- **轨道 A（纯新闻自动筛选并自动上线）**：读取 `automation/news-feed` 分支与受版本控制的 `data/news/decisions.json` 审核账本，只筛选增量候选，将核实后的精选中文动态写入 `data/news/curated.json` 并更新 `decisions.json`。因不触碰可执行文件 `data/sources/data.js` 或套餐价格，PR 经 [auto-merge-news.yml](../.github/workflows/auto-merge-news.yml) 核验路径白名单、Schema、URL 可达性与完整 CI 后自动合并到 `main` 并部署。
- **轨道 B（价格、额度与新套餐巡检 · 人工复核合并）**：聚焦 `curated.json` 中标有 `needsPricingFollowUp: true` 或官网页面变化的价格与新厂商，仍走增量核价台账与人工复核合并。

Cursor 云电脑按次启动，跑完即销毁，虚拟机里的 cron 不会留到下一次；审核记忆由 Git 中的 `data/news/decisions.json` 持久化，避免跨日重复审稿。

候选分支保留本轮报告，以及近 14 天内新发现或有修订的持久队列条目。编辑端读取当天报告，按当前 `main` 的审核账本再次去重后，默认每批导出 120 条待审、40 条暂缓。自动巡检使用 `--all` 取消批次截断，内容有变化的暂缓项优先。报告里的 `reportCheckedAt` 是实际采集时间，`generatedAt` 是导出时间。来源部分失败可以继续审核已有材料，整轮失败会保留上一份候选分支。

精选新闻 PR 的完整 CI 在预合并版本上运行。若最终合并内容与测试版本不同，工作流会对最终提交补跑 CI，再把该提交交给发布流程。仅在两个 JSON 达到各自容量时，自动更新才允许移除最旧记录。

在 [Cursor Automations](https://cursor.com/automations) 单独管理触发器和权限。2026-12-15 核对三个现有任务均为启用状态。任务引用可信主线的规则文件，仓库修改合入后才会被后续任务读取。云端设置和具体任务运行成功需分别确认。

| 自动化 | 触发 | 提示文件 | 允许的结果 |
|---|---|---|---|
| 每日新闻筛选（轨道 A） | 北京时间每天 08:45（排在 08:17 采集之后，先核对当天时间戳） | [.github/automation/cursor-news-curate.md](../.github/automation/cursor-news-curate.md) | 仅改 `data/news/curated.json` 与 `decisions.json`；经门禁与 CI 后自动合并上线 |
| 每日价格巡检（轨道 B） | 定时，America/Los_Angeles 每天 18:00 | [.github/automation/cursor-daily.md](../.github/automation/cursor-daily.md) | 仅开待复核 PR，不合并、不改价格逻辑 |
| PR 审查 | Pull request opened 与 pushed | [.github/automation/cursor-pr-review.md](../.github/automation/cursor-pr-review.md) | 按最新 base 和 head 复审。仅评论，不批准或合并 |

仓库需已在 Cursor 的 GitHub 集成里授权。审查评论以 `cursor` 身份出现。另可在 Automations 里为同一仓库打开 Bugbot，它按 diff 留言且不合并；个人账号只审查自己作为作者的 PR。两者都不要设成价格变更的自动合并条件。

## 逐条价格核查

2026-12-16 的[订阅复核报告](review-2026-12-16.md)与[逐档差异清单](../data/audit/subscription-review-2026-12-16.csv)覆盖原 260 档及新增 17 档。按永久 ID 比对本轮与上轮的月价、年付折月价和全年实付。复核日、核价日期和确认范围分别记录，查到权益的日期不能当作核价日期。

2026-12-13 的[逐档复核清单](../data/audit/subscription-review-2026-12-13.csv)单列本轮核对范围、目录金额、台账核价日期和官方链接。[当次记录](review-2026-12-13.md)说明未确认价格的处理方式。浏览器生成目录只包含当前价格或用量规则仍引用的来源，完整历史证据保存在审计输入和变更记录里。

2026-10-04 对全部 **258 条**价格记录逐条核查，共记录 **105 个官方来源**。结果为：179 条价格一致、40 条记录校正（价格、币种、周期或计费说明）、8 条需询价、7 条确认停售、24 条仍待核实。官网未公开金额、访问失败、现行与历史套餐无法对应或官网口径冲突时，保留历史值与具体原因；不以搜索摘要或第三方榜单填补现行官网报价。

已校正 Cursor 印度档 ₹649 原币、Google AI Plus 美国价格、Z.ai V3 月价及年付、Cursor Teams/Lovable/Bolt/智谱/TRAE 年付、CodeBuddy 企业公开席位价和 SiliconFlow 模型牌价。首购促销、连续包月、年付折月、税费及处理费分开注明。Kiro 个人每用户订阅保留个人资格；不会因写有「per user」而归作团队档。

- `data/sources/data.js` 的 `PRICE_CHECKS` 使用永久计划 ID、API/PAYG 的厂商及模型标识，记录状态、日期、来源和说明。页面来源列与页脚、比较及 CSV/Markdown 导出显示这些信息。
- 增量复核发现原报价无法对应当前方案时，可用 `unverified` 标为待核，`patch` 留空。原金额、上次成功核价的日期与来源不变，本轮尝试时间和材料保存在增量台账。权益变化需另用有依据的输入单独记录。
- 待核实历史价退出推荐、免费入口和价格/性价比图；公开标价表默认收起待核价格与中转站，打开「含中转站与待核价格」后仍可查看和导出。未列年付价的套餐不进入年付价格图。
- 完整旧值、新值、官网观察、修正与原因见 [JSON 台账](../data/audit/pricing-verification-2026-10-04.json) 和 [CSV 台账](../data/audit/pricing-verification-2026-10-04.csv)。`pricing-inventory.json` 保留本轮核查前库存；四份厂商分组 JSON 是同步输入。
- 完成整批价格复核并修改核查输入后，运行 `node scripts/build/sync-pricing-audit.js`、`npm run catalog:build`，再运行 `npm run validate` 和 `npm test`；日常增量维护见下文。同步器不联网；候选源码在内存中通过完整数据校验后，才暂存并提交 `data.js` 与 JSON/CSV 台账。任一文件写入或替换失败会回滚整组输出，回滚受限时保留原文件备份并报告路径。核查日期只推进整份数据的版本日期，不会覆盖较新的巡检版本；重复同步没有变化时不写入。校验器拒绝遗漏、重复、无来源、无效日期、非法价格和模型继承环。
- 参考汇率用 `npm run rates:update`（可加 `--date YYYY-MM-DD`、`--dry-run`、`--stale-days N`）从 Frankfurter 取欧洲央行参考汇率，只改 `data/sources/data.js` 的汇率常量、`META.rateAsOf`/`rateSource` 与来源目录的「汇率参考」分组（页面上的汇率由这些常量渲染；额度行的外币牌价用 `apiCur` 记原币，不预先折成人民币）；候选数据先通过校验再原子写入，与核价同步共用 `data/audit/.pricing.lock`，拒绝早于当前日期的汇率和明显异常的值。`--stale-days N` 在页面显示的 USD/CNY 不变、且现有汇率不满 N 天时不写入。更新后依次运行 `npm run maintenance:build`、`npm run catalog:build`、`npm run readme:build`、`npm run validate` 与 `npm test`；每日数据更新工作流会自动完成这些步骤，见[每日自动更新](#每日自动更新)。

## 最新资讯如何更新

页面是静态站点：浏览器展示 `data/sources/data.js` 中的 `DYNAMICS`，不会替访客实时抓取互联网。此前的巡检流程是维护者或执行巡检的代理查找新闻、访问官网定价/额度/更新日志、判断是否影响购买，再修改数据和 `CHANGES.md`。动态中的 `checked: true` 表示本站核对记录，`date` 是核对日；普通事件的 `date` 应是已确认的事件日期。`SOURCES` 是阅读与核查来源，`PRICE_CHECKS` 是逐条价格核查台账，包含已核实、待核实、停售及询价状态；它们本身都不是爬虫。`sync-pricing-audit.js` 只把准备好的审计输入同步入库。

现已增加 [资讯采集脚本](../scripts/news/collect-news.js)，把发现线索这一步脚本化。它使用 Node.js 22+ 原生 `fetch`，无需新增依赖或搜索 API 密钥。流程如下：

1. **已知产品监测**：读取官方 RSS/Atom；对没有订阅源的官网产品、定价或更新日志页面，比较去除 script/style 等内容后的文本哈希。第一次访问建立基线，以后的文本变化生成待核查线索。
2. **开放发现**：按 Coding Plan、Coding Agent、Code Assistant 等产品关键词查询 Hacker News，搜索范围不限制为当前厂商。也可以导入中文搜索结果、社区反馈或人工发现的链接。
3. **归一化与筛选**：按时间窗口和关键词保留候选，规范网址、去除常见跟踪参数后去重，记录来源、日期及可能关联的已有厂商。未匹配已有厂商的候选保留并标记 `needsVendorReview`。
4. **人工核实与发布**：检查候选的官网、计价单位、编程入口、资格和额度，确定变更后更新数据，执行校验与测试，再提交、部署。采集器输出的是待审材料，不会直接改价格、推荐或线上内容。

### 运行脚本

```bash
# 首次安装开发依赖
npm ci

# 默认抓取最近 14 天；页面监测第一次建立基线
npm run news:collect

# 调整时间窗口或使用自己的来源配置
npm run news:collect -- --days 30 --config data/config/news-sources.json

# 合并人工发现/外部搜索的候选链接
npm run news:collect -- --import data/audit/news/manual.json

# 只运行采集器的离线回归测试
npm run test:news
```

默认来源配置在 [data/config/news-sources.json](../data/config/news-sources.json)。模型发布入口包括 OpenAI、Mistral、Google（含 Gemini 模型专栏）官方 RSS，以及 Anthropic、Cognition、MiniMax、Kimi、DeepSeek、Z.ai 官方博客；保留产品页面（含 Meta Muse Code 订阅页与 Model API 定价页）、GitHub 更新日志、三个 Hacker News 搜索和中文发现源。`authority: "official"` 表示来源渠道是官网，仍需核对具体事实；`"discovery"` 表示发现线索，不能替代官网报价。支持 `rss`、`atom`、`blog`、`page`、`hn-search`，使用 `keywords` 扩展关键词；默认识别常见模型系列与版本，无需新闻包含套餐或价格字样。

`blog` 从目录逐篇读取同源文章，不再仅记录整页哈希变化。`articlePaths` 是首尾锚定的 URL 路径正则数组，默认最多 20 篇（可设 `maxArticles`，上限 40）；首次采集也读取已有文章，再按真实发布日期筛选窗口。文章使用 JSON-LD 的 `datePublished`、发布元数据或正文 `time`；没有发布日期的候选保留 `dateStatus: "missing"`，来源报告单列 `missingPublicationDates`，不能用采集日或修改日补齐。未来时间单列 `futurePublicationDates`，不当作已发生事件；文章发表日也不自动等于模型首次发布日。目录或文章解析失败显式记录，部分文章失败仍保存成功候选，截断标记说明覆盖上限。xAI 直接抓取当前返回 403，Qwen 新博客尚无已验证的稳定入口，仍需周期性官方搜索补充。

默认报告为 `data/audit/news/latest.json`，同目录的 `state.json` 保留页面基线、已解析条目和条件请求缓存；`--output` 只允许写入项目 `data/audit/news/` 内的 JSON 报告，例如 `--output data/audit/news/2026-10-07.json` 保存当次报告，不能覆盖代码、配置或导入文件。`latest.json` 为滚动报告，`inbox.json` 为持久待审队列：pending / accepted / rejected / deferred，保留审核理由、官方证据、关联计划与历史决策。候选超出窗口或来源失败不会删除；内容变化会标记 needsReReview，不重复推送完全相同的内容。`health.json` 记录逐源最后成功、连续失败与缓存状态。此目录已忽略，不进入 Git 或公开部署产物。请保存状态文件：删除后页面监测会重新建立基线；CI 的临时工作目录也需要单独恢复状态。RSS/Atom 和搜索结果有窗口与条数限制，报告中需查看来源的错误和截断标记；一次执行不能当作全网检索。候选统计中的厂商待识别数量是条目数，不是确认新增的厂商数。

导入文件是 JSON 数组，字段为 `title`、`url`，可选 `publishedAt`、`summary`。例如下面是格式示例，不代表已核实产品：

```json
[
  {
    "title": "示例厂商推出 Coding Plan",
    "url": "https://example.com/coding-plan",
    "summary": "待访问官网核对的编程订阅线索"
  }
]
```

采集时间、来源提供的文章/帖子时间和官网核查时间各有含义：没有发布日期的条目会保留并标注，不用采集时间冒充发布日期；Hacker News 的时间是帖子发布时刻，可能晚于原文。网页变化只说明发现差异，不代表新增套餐或调价，动态渲染/登录后才能看到的价格仍要用真实浏览器核对。官方公告中的未来生效事件在人工核实时另外登记，当前时间窗口不会把未来条目当作已发生新闻。

单个来源超时、访问失败或解析失败不会影响其他来源，旧缓存会保留，报告记录错误且命令返回非零退出码。条件请求命中 304 时会复用条目再按当前窗口筛选。抓取采用限并发、超时和响应大小限制；遇到访问限制应登记失败、使用可访问的官方渠道或人工核对。

来源和重定向目标须为公开 HTTPS 地址。系统 DNS 若只返回 `198.18.0.0/15` 的 Fake-IP，采集器通过固定的 [Cloudflare DNS over HTTPS 接口](https://developers.cloudflare.com/1.1.1.1/encryption/dns-over-https/make-api-requests/dns-json/)复核域名的 A 和 AAAA 记录，只发送待抓取域名。无公网记录、出现私网地址或复核失败均停止请求。新闻客户端和所有重定向逐跳校验并固定公网地址。自行传入的 `fetcher` 须负责固定连接地址。

对已登记的核价和评测网址，公网复核通过后，首跳可以使用系统返回的代理映射，固定目标并按原域名验证 TLS 证书。每次请求独立建连。超时、临时 DNS 错误或 HTTP 502/503/504 最多重试两次。若连接仍被重置，可再尝试一次。第 3 次起使用重新核实的公网地址，优先尝试之前未用过的地址。证书异常、HTTP 403 和解析失败均不触发换路重试。不得把受限页、缓存或未经核实的镜像作为新证据。

GitHub 上的[每日资讯采集](#新闻候选采集)在北京时间每天 08:17 自动获取候选，不依赖本机或 Claude 凭据；可选的[每日价格与资讯巡检](#价格与资讯claude可选)在配置 Claude 凭据后核实并开 PR，仍由维护者审核后合并发布。代码仓库为 [yufeng97/coding-plan-comparison](https://github.com/yufeng97/coding-plan-comparison)，网站纠错模板连接该仓库的 Issues。若同时保留本机巡检，其队列与 Actions 缓存是各自工作副本，不自动双向同步；选定一个审核主副本，下载 artifact 后在该副本审核并保持后续采集使用同一队列。缓存可能被平台清除，重要待审决策须自行备份。

## 高风险服务与历史档案

当持续的服务异常有独立社区证据支持时，维护者可以在 [目录源](../data/sources/data.js) 的 `SERVICE_RISKS` 登记厂商、原专题路径、风险复核日期、实测范围和可复核的证据链接。厂商名用于关联全部档位，沿用原厂商专题的永久地址。风险复核日期按北京时间记录，独立于价格、额度和正式停售证据。访问限制、文档证书异常和用户举报均不能单独证明已停运。

登记后运行 `npm run catalog:build`。校验器会检查归档路径、证据和在售状态。浏览器用例 `service-risk.browser.spec.js` 覆盖原厂商链接、搜索、历史价格、手工账单和关注入口。恢复前复核服务可用性和售后情况，重新核价仍按审计流程办理。仅有首页恢复、搜索快照或单次价格抓取成功时保留风险提示。

## 如何让新厂商进来

### 厂商选档与工具筛选

[选档建议](../src/domain/picker/vendor-guide.ts)直接读取套餐目录，排除停售、已登记高风险的厂商和重复行。新增套餐无需另加厂商名单。先核对个人、席位、按量、续费、限购和待核价状态，再检查「适合谁、额度与限制、何时换档」。通用建议只在相同厂商、地区、币种、类别、报价页及工具范围内对照相邻月标价。跨产品线或有特殊升级权益时，在 `choices` 按永久 ID 补充具体场景，额度继续读取 `resolvedField`。手写建议只影响文案，不控制是否展示。

维护接入关系时，先核实工具的账号登录或订阅 Key 是否支持目标产品。只改工具用 `entitlementsOnly` 记录来源，保留原核价日。已有 `fieldRefs.tools` 的档位需检查继承范围。新增工具统一在[工具列表](../src/domain/picker/tools.ts)维护 ID、显示名、匹配条件与可核实的原生订阅厂商。选项、分享链接和推荐读取同一份列表。不要据模型名称、泛用 API 或外部 Agent 推断权益。限时试用保留起止日期和适用条件，避免计入长期订阅权益。

### 发现与收录

资讯 Actions 缓存按完整分支引用的 SHA-256 命名，恢复时只匹配这个哈希前缀，避免 `main` 命中 `main-foo`。采集事务成功且状态结构有效后才保存新缓存，来源部分失败仍可保存已验证的候选。本机遇到损坏的 inbox 会直接失败并保留原文件。Actions 会把损坏队列移出缓存目录、删除该分支前缀下的旧缓存，并把原字节放进 artifact；不要以清空队列代替恢复审核历史。损坏 state 保留原字节且不保存新缓存。

没有有限来源和关键词规则能保证全网零遗漏。应把“监测已收录厂商”和“发现新厂商”作为两条持续维护的入口。当前脚本不会以厂商列表过滤候选；`needsVendorReview` 只是关联提示，域名或名称匹配也可能把一个新产品关联到旧厂商，所有候选仍要检查产品身份。Hacker News 偏英文技术社区，中文新品覆盖有限；建议每周用「编程套餐 / 编程订阅 / Coding Plan / Token Plan / AI 编程助手 / coding agent」做一轮不限厂商的中文和英文搜索，并将结果导入脚本。已加入中文发现订阅源和网站的“新增厂商 / 纠错 / 提交测评”模板入口，可复制或下载，也可使用预填模板的 GitHub Issues 链接提交。来源清单可继续扩展，但不能承诺全网零遗漏。

新产品收录按以下流程执行：

1. 确认官方域名、产品是否提供编程工具入口或可接入编程 Agent 的模型调用；区分订阅、API 按量、纯工具 BYOK、免费模型和企业询价。社区提及仅作发现证据。
2. 为每个订阅档位分配未使用过的永久 `plan-*` ID，写入 `PLANS`；补全 `vendor/plan/cat/region/cur/priceM/quota/url` 等必需字段。`priceY` 是**年付折月价格**，不是年付总额；明确全年金额使用 `annualTotal`，校验要求折月误差不超过 0.02 原币。未知价格用 `null`，免费用 `0`，首购促销不能代替长期续费价。
3. 按证据填写编程入口、是否包含模型费用、BYOK/按量、自家客户端、支持模型与工具、重置周期、额度共享和购买国家。新模型未知时先保留未知，需要参与任务推荐时再补有依据的 `MODEL_ROLES`；不要因为厂商有名就推断所有产品权益相同。
4. 添加官网证据和对应 `PRICE_CHECKS.rows["plan:" + id]`；API 与按量记录按 `vendor|model` 身份同步维护。加入 `SOURCES`，有值得告知用户的事件时更新 `DYNAMICS`，随后把官方监测网址加入采集配置。只有额度依据足够时才补 `METRICS_RAW`/`ESTIMATES`，标清官方值、折算或估算。
5. 更新版本日期与 `CHANGES.md`，先执行 `npm run catalog:build` 同步浏览器类型化目录、`npm run readme:build` 同步中英文 README 的统计，再执行 `npm run check`、`npm run typecheck`、`npm run validate`、`npm test`。修改页面交互或推荐逻辑时再执行相关浏览器回归；检查构建产物后发布。新增数据字段先在 `types/catalog.d.ts` 的对应接口里声明；在数据文件里新增顶层常量或函数时用 JSDoc 写明类型（`catalog:build` 只按 JSDoc 生成 TypeScript 注解，函数参数缺少注解时生成失败）。

**全量与增量分开运行**：默认同步仍要求四份全量审计输入日期一致、覆盖全部记录。日常使用增量模式，只更新此次有新证据的行，保留其他行的核查日期；拒绝日期倒退、旧 patch 覆盖新值及无证据修改。两种模式都必须在本次输入提供引用的来源，保留既有来源及其身份；同 ID 不得改写 URL 或证据，新的依据须使用新来源 ID。新增套餐通过 record.new 提交完整 Plan，并分配从未使用过的永久 ID，同步按文件现有格式写在该厂商最后一档之后（新厂商追加到末尾）；校验同时检查当前目录、变更历史和正式核价台账，已移除套餐的 ID 也不能复用。同步会原子更新数据、审计台账与变更历史，失败整组回滚；不会更新动态、来源目录或额度指标。输入字段及完整步骤见 [贡献指南](../CONTRIBUTING.md)。

核价同步与维护摘要构建共用 `data/audit/.pricing.lock`，互斥覆盖读取、校验、历史合并到提交全过程，维护一致性检查也参与这把锁。释放时核对唯一所有者；运行期间不得人工删除或替换锁文件。异常退出后先检查其中的主机、PID 与时间，确认没有核价或维护进程后再人工清理；脚本不会按死 PID 自动删锁。

资讯采集／复核和评测采集／发布／贡献者导入／公共构建也使用互斥锁。异常退出留下 `data/audit/news/.news.lock` 或 `data/audit/benchmark-sources/.benchmark.lock` 时，先确认没有对应操作进程后再人工清理。释放时先把锁改到私有名字，核对仍是原所有者后再删除；若路径已被换成新锁，会把新锁放回原路径。文件锁协调合作进程，不能抵抗运行期间外部删除或替换锁路径。

```bash
# 列出持久待审队列；accepted 只表示值得继续核实，并非自动收录
npm run news:review -- list --status pending
npm run news:review -- triage --output data/audit/news/triage.json

# 候选需理由；接受还需官方证据，新厂商需人工声明官网域名
npm run news:review -- review --id 候选SHA256 --status accepted --reason "官网有编程订阅，进入核价" --evidence https://厂商官网/pricing --official-domain 厂商官网

# 访问官网并准备逐条证据后，执行增量同步
npm run pricing:sync -- --incremental --input data/audit/incremental.json
npm run maintenance:build -- --as-of 2026-10-08
npm run benchmark:build
npm run catalog:build
npm run readme:build
npm run validate
npm test
```

`list` / `triage` 独立列出 `awaitingPublication`（已接受、无需再次复核、尚未收录正式动态）和 `needsReReview`，默认 pending 筛选不会隐藏这些积压。`publication` 仅按候选 URL 与非 `checked` 的 `DYNAMICS` 来源 URL 归一后精确匹配，表示正式数据已收录；仍需验证并部署后才算线上更新。`evidencePublicationMatches` 仅供人工核对，不会因为共用定价页而误判同一事件已发布。厂商发布新的编程模型本身可以成为重要动态，无需等待套餐调价；发布消息不自动证明每个订阅档的可用模型或权益。每天巡检都须处理待收录项目，不因已接受或已通知而视为完成。

维护摘要在 data/generated/maintenance.json，变更历史在 data/audit/change-history.json（只保留最近一年，完整证据在逐日 pricing 台账）；通过按需加载的经典脚本同步到页面。页面显示核查时效、待核条目、复核日历和已确认变化，可下载 schemaVersion 1 的公开套餐/API/核价/历史/测评 JSON（不含本机关注和待审材料）；过期提醒不会自行改价。[changes.xml](https://coding-plan-comparison-tau.vercel.app/changes.xml) 是可订阅的已确认变更 RSS，重复构建不会产生新事件。套餐关注和已读状态保存在当前浏览器，不跨设备；RSS 阅读器可独立订阅。

## 持续维护的方向

本轮将维护方向落实为五项服务：

| 方向 | 已实现 | 持续维护重点 |
|---|---|---|
| 数据可信 | 增量核价、真实差异历史、复核日历、来源健康与持久审核队列 | 核心套餐核查时效、连续失败、待审积压和纠错时长 |
| 选购决策 | 推荐理由、工具与资格说明、预算耗尽建议及工作量费用计算 | 用用户的真实工作量检查解释是否有用，未知权益继续标未知 |
| 新品协作 | 中英文开放发现、未知厂商保留、贡献与纠错模板 | 每周做一次不限厂商的搜索，及时核实新产品身份和官方价格 |
| 模型评测 | 官方公开榜单抓取、协议分表、准确模型与推理配置、来源日期、CSV/JSON 导出；保留贡献者任务验收 | 每周检查公开榜单更新与来源故障；有真实生成证据后补本机任务记录 |
| 回访服务 | 本机关注套餐、未读变更摘要、已读操作、变更 RSS | 只提供有意义的变更，避免重复“无变化”通知 |

保持静态前端与现有校验器，把采集状态、待审材料和正式数据分别保存；多人协作和历史查询确有需求后再考虑数据库。推荐规则与估算口径公开，推广或赞助应披露，不能暗改排序。

## 模型公开评测如何更新

[Arena 数据集](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset)随公开榜单一起采集。WebDev 取 webdev 的 overall 前 100 个配置。Agent Arena 取 agent_capability 的 code 和 overall 两组完整指数。三榜都按原始分数排序，展示时保留一位小数、来源区间和票数或会话数。不能把 agent 旧分区的拟合参数当作指数，也不能将这些分数与通过率混算。复核时检查每页行号、总行数、榜单日期、样本和区间。来源变更时先保留旧快照。授权为 CC BY 4.0，页面保留原榜与数据集链接。

[模型公开评测](https://coding-plan-comparison-tau.vercel.app/#benchmarks) 展示评测发布方的实际公开成绩。默认展示 CursorBench 的最新收录版本，在当前协议内可选每个准确模型已公布的最佳配置或全部配置，再搜索模型/推理档位/Agent。最佳配置只指该榜已测配置中的最高分，不保证适合所有任务；不把不同评测平均成综合排名，也不据此保证某个 Coding Plan 包含该版本模型。

DeepSWE v1.1 / v1 可独立切换；分数柱状图与表格共用当前协议、配置模式和搜索结果，保留协议内原名次。分数图和成本图共用模型厂商配色，图例仅列出当前绘制的系列，明暗主题分别适配；前 10、前 20 或全部匹配只影响图表，导出仍保留全部筛选记录。每任务成本视图按分数名次排列，跳过未公布费用。推荐卡每类编程评测只展示最新有匹配主力任务模型成绩的协议，不借用其他日常模型的分数；标明实际版本，仍不参与推荐排序。

| 指标 | 第一方入口 | 本站保留的口径 |
|---|---|---|
| DeepSWE v1.1 / v1 | [Datacurve](https://deepswe.datacurve.ai/) | 113 个长程编程任务、pass@1、mini-swe-agent、各推理档位与置信区间；v1.1 调整隔离验收与报告，各版本独立排名；这里是评测名，不是同名开源模型 |
| CursorBench 4.1 / 3.0 发布节选 | [Cursor 官方评测](https://cursor.com/evals)、[Composer 2 发布表](https://cursor.com/blog/composer-2) | 4.1 为默认；3.0 仅含 Composer 2 / 1.5 / 1 的发布成绩，费用等未知保留 null。3.1 / 3.2 / 4.0 旧榜已被替换，未找到可完整核验的数据；不能补成完整历史榜或声称可复现内部评测 |
| OSWorld | [Verified](https://osworld-v1.xlang.ai/)、[2.0](https://osworld-v2.xlang.ai/) | 桌面操作任务；版本、实际样本数、步数、工具、单次/多次尝试分表，2.0 完整完成与部分得分分别展示 |
| Humanity's Last Exam | [CAIS](https://lastexam.ai/)、[Diamond](https://lastexam.ai/blog/hle-diamond) | 专家知识与推理；原版/Diamond、纯文本/多模态、high/max、无工具/web+code 分表 |
| SWE-bench Verified | [官方 Bash Only 榜](https://www.swebench.com/) | 500 个 issue 修复任务；仅 mini-SWE-agent、单次尝试及官方团队运行/核验行，小版本逐行标注 |

HLE 原版目前采用 CAIS 官网页面上的历史量化表，试题更新日为 2025-04-03；这不是最新全模型 HLE 榜。Diamond 是另一套题，不能用它的分数替代原版。Scale 的 HLE 页面对脚本返回访问限制时，不用缓存搜索摘要冒充最新成绩。OSWorld 衡量电脑操作，HLE 衡量综合知识/推理；选编程模型时优先查看 DeepSWE、CursorBench 与 SWE-bench，并结合模型在套餐中的可用资格。

采集脚本见 [scripts/benchmarks/public-scores.js](../scripts/benchmarks/public-scores.js)。它从固定的第一方页面发现同源 JSON/JS 数据块，DeepSWE 用公开 JSON 与官方价格修正表，CursorBench 安全读取 TypeScript AST 中的数据字面量，OSWorld Verified 在内存中读取受限 XLSX，其他榜单读取官方 JSON/SSR 数据。不会执行远程脚本，也不调用收费模型 API。新模型只要出现在这些官方榜单中，就会被抓取，不受订阅厂商列表限制；新增评测来源或未知协议需要扩展 adapter、官方域名登记和回归测试。

```bash
npm run benchmark:collect
# 查看 latest.json 的成绩、diff.json 的新增/变化/撤回和 health.json 的失败
# 访问原始官方榜单核对版本、配置、费用口径与真实数字，再登记审核
npm run benchmark:publish -- --input data/audit/benchmark-sources/latest.json --reviewer 维护者 --reason "已逐榜核对官方成绩、配置及来源日期"
npm run benchmark:validate
npm run benchmark:build
npm run catalog:build
npm run readme:build
npm test
```

`collect` 只写忽略目录 `data/audit/benchmark-sources/`，保留原始下载 SHA-256、完整历史候选和来源连续失败；变化比较按协议/精确模型/推理/Agent 的稳定 ID，日期刷新不会冒充成绩变化。任何必需来源失败或格式改变均返回非零码，保留正式数据与上一份完整候选。`publish` 要求审核者、理由及哈希匹配的原始证据，然后原子替换 `data/benchmarks/public-results.json`；`benchmark:build` 生成浏览器可离线读取的 `BENCHMARKS.public`（按需加载），并从中派生首屏加载的 `data/generated/benchmark-summary.js`：仅编程协议的每模型最佳配置与本协议名次，供「帮我选」卡片显示本档明确包含的模型成绩。「模型能力优先」按所选评测的已公布成绩参与推荐排序，默认采用 CursorBench 4.1，额度与价格优先时仅作参考；`benchmark:check` 在 CI 只读核对两份产物。采集本身不提交或部署：[每日数据更新](#公开评测)在有变化时生成候选并开 PR 等待复核，也可从 [手动采集工作流](../.github/workflows/benchmark-collect.yml) 下载待审材料。

核查日期是本站本次下载/核对时间，官方更新日另记；未公布的运行日、工具、费用或样本数保留未知。费用列属于评测任务或 rollout 的官方成本，DeepSWE 的部分模型按官网当前价格修正表折算，CursorBench 4.1 按公布的 token 价格计算，3.0 历史发布节选的费用未公布；不把原始费用、折算费用或未知费用混为真实账单，不等同订阅月费。不跨模型/协议推断未公布的成绩，也不把空值补成零。

厂商指标覆盖 Google、OpenAI、Anthropic、DeepSeek、智谱、月之暗面、xAI、阿里 Qwen 和 MiniMax。每日任务复查已登记的模型卡、发布文章、博客正文接口和内嵌图表，按型号保留原文链接、单位及评测条件。模型卡未列发布日期时只显示核查时间。新增型号或来源版式变化时需核对适配器，重新采集并审核候选快照。

资讯任务另行扫描 xAI 的新闻目录、Qwen 官网文章列表和 MiniMax 研究博客。新发布先进入资讯候选；登记了型号、评测口径和数据来源后，每日指标任务才会跟踪相应成绩。

Qwen4-Max 的编程成绩来自博客的综合表现图和推理效率图，CodeArena 档位还可对照阿里发布稿第 2 页。采集时逐一核对博客中的图片引用，并下载两张 PNG 和发布稿，比对文件的 SHA-256。图片被替换、缺失或内容变化时，采集会在来源健康记录中注明原因，并保留上次核对的结果。复核时按图例找到 Qwen4-Max，区分柱顶标值与曲线估读值，再更新 `scripts/benchmarks/sources/qwen-coding-charts.js` 中的记录并重新采集。

使用 `npm run benchmark:collect -- --model-reports` 单独刷新候选，核对 `data/audit/benchmark-sources/model-reports/` 下的差异和原文后，用 `npm run benchmark:publish -- --model-reports --input data/audit/benchmark-sources/model-reports/latest.json --reviewer 审核者 --reason 核查理由` 更新 `data/benchmarks/model-reports.json`。运行 `npm run benchmark:build` 后可在「模型评测 → 厂商公布的模型指标」查看。每日工作流分别检查榜单和厂商指标的实际变更。

## 贡献者如何跑本机任务验收

可信 checker 在解答进程之外执行断言；解答 worker 只接收函数调用参数，完成口令由 checker 在全部断言完成后输出。导入要求实际 `--solution`，重新核对哈希并验收，不能仅凭贡献者提交的 JSON 宣称通过。独立进程隔离用于保障检查流程，仍只运行维护者主动选择的可信解答，不是恶意代码安全沙箱。

固定任务在 data/benchmarks/tasks.json，起始代码与验收在 data/benchmarks/fixtures/。先把某项任务的 solution.cjs 复制到单独目录，记录相同提示词、模型/工具版本和实际生成过程，由选定模型修复，再执行：

```bash
npm run benchmark:run -- --task cached-cost --solution /你的/解答目录 --model 实际模型 --tool 实际工具 --generation-seconds 42 --cost-basis api-receipt --cost 0.12 --currency CNY --evidence https://公开的复现记录
# 人工检查解答、费用和证据后，导入脚本输出的记录
npm run benchmark:import -- --input data/audit/benchmarks/run-实际ID.json --solution /你的/解答目录 --reviewer 维护者
npm run benchmark:validate
npm run benchmark:build
npm run catalog:build
```

示例费用仅演示参数，不能当作测评结果。命令只验收本机可信解答，不联网调用模型；导入至少需要 3 次验收、任务/解答哈希、环境、公开 HTTPS 证据和维护者审核。生成耗时由贡献者记录；同一解答重复验收的平均运行时间单独显示，不能算独立模型尝试或模型成功率。API 使用生成该解答的真实账单；订阅内/未知费用用 costBasis=included-subscription/unknown，cost 为 null，不当作免费。当前本机贡献者记录仍为空，入口折叠在公开评测下方；公开榜单中的成绩来自评测发布方，不是本站运行。验收执行解答代码，仅使用主动选择的可信本机目录。

## 中国大陆可用性登记

`data/sources/data.js` 的 `MAINLAND_ACCESS` 只登记查到官方支持地区说明的厂商或档位：`unsupported` 表示官方支持地区不含中国大陆，`restricted` 表示服务可用但部分模型受模型供应商的地区限制。每条需要 HTTPS 官方来源、核查日期和一句官方说明摘要；`planIds` 省略时适用该厂商全部档位。未登记的国际档在页面与导出中显示「未核实官方支持地区」，不按厂商名推测，也不写绕过限制的方法。国内档（region 为 cn）显示为国内服务。校验器检查字段、日期、来源、档位归属和重复覆盖。

## 变更订阅与关注同步

`npm run maintenance:build` 除 `data/generated/changes.xml` 外，还为每个在库厂商生成 `data/generated/feeds/<slug>.xml`（发布链接仍为 `feeds/<slug>.xml`）：slug 由厂商名的 ASCII 片段加 SHA-256 前 8 位组成，映射写入维护摘要的 `feeds` 字段，页面「我的关注」只为已关注套餐的厂商列出订阅链接。条目描述使用中文字段名，链接打开数据表并搜索该档（含中转站与待核价格）。厂商改名或移除后，检查模式报告多余文件，生成模式在写入成功后清理。

同一命令还生成首屏摘要 `data/generated/maintenance-summary.js`（复查间隔与套餐变更 ID，约 1.5 KB），编入类型化目录：导航「我的关注」据此显示已关注套餐的未读变更数，价格表与推荐卡的核查日期据此标出距今天数和超过复查间隔的记录，都不必下载完整维护数据。摘要变化后需再运行 `npm run catalog:build`。

关注与已读记录仍只存在浏览器本机。「复制关注同步链接」生成 `?follow=plan-…#updates`，只包含永久套餐 ID；在另一台设备打开后由用户确认合并，启动时地址栏会去掉该参数。
