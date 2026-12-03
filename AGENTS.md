# Coding Plan 比价中心开发规则

适用于本仓库。改界面先读 [DESIGN.md](DESIGN.md)，改套餐、评测或采集逻辑先查[数据维护手册](docs/maintenance.md)。当前进度、验证数字和未完成事项记在[实施计划](docs/refactor-plan.md)，功能范围以[产品需求](docs/product-requirements.md)为准。

## 代码和数据各改一处

- 金额、额度、资格与排序规则放在 `src/domain/`，Vue 组件负责呈现。推荐卡、复制摘要和计算器的初始套餐共用 `pickerDefault` 和选购报价。变更推荐逻辑时，用相同输入核对三个入口，再检查用户手动选择或导入用量后的结果。[选购状态](src/state/picker.ts)
- 首次实付、续费、年付总额、折月价和按量参考都有独立含义。缺少额度、地区资格、型号或成绩的证据时，保留“未核实”或“未公布”。选购限制与附加费用须随推荐结论呈现。[付款规则](src/domain/picker/payment.ts)
- 核价先改审计输入，再用对应生成器更新派生文件。维护摘要的事实哈希应覆盖会改变核价结果的结构化字段。用一对用例验证“改注释保持哈希、改事实触发过期”。[维护摘要生成器](scripts/maintenance/build-maintenance.js)
- 旧分享链接、套餐永久 ID、本机关注与预设属于已有用户数据。修改路由或状态时，同时验证冷启动直达、站内点击、后退和前进，以及预渲染页面交给 Vue 时的输入与焦点。[启动](src/application/startup.ts) · [章节导航](src/application/section-navigation.ts)

## 让回归能指出真实问题

- 单元测试验证规则与计算，组件测试验证同一输入在各入口的输出。布局、图表、遮挡与焦点交给真实浏览器。先用出错路径复现，再用原入口验证修复。
- 通过控件角色、名称、状态、永久 ID 或夹具入口定位断言。体积测试按入口找到静态依赖组，分别覆盖预加载、去重和动态导入排除。预算数值由[预算脚本](scripts/build/check-bundle-size.js)维护。
- 评测用例先选择具有所需证据的协议或固定夹具，再验证分值、精度和区间。另测未公布区间的呈现。默认协议、动态榜首与新闻条数可能随数据更新。[评测浏览器用例](tests/e2e/ux.browser.spec.js)
- 验证采集时分别记录官方原文能否获取、仓库解析器能否核对真实字段，以及采集作业能否端到端完成。保留失败环节与错误信息，只有成功核价的来源才能刷新其核查证据。

## 本地和远程验证

使用 lockfile 安装依赖，Node 版本见 [package.json](package.json)。开发时运行 `npm run dev`，复现发布页用 `npm run serve`。整站重构按下列顺序验收。

```sh
npm run check
npm run typecheck
npm test
npm run build:site
npm run size:check
npm run test:browser
```

`npm test` 包含生成目录、数据、精选、维护摘要、评测、README 校验以及 Node 和 Vitest 套件。首次运行浏览器回归时安装 Playwright 所需的 Chromium、Firefox 和 WebKit。预算检查针对刚生成的站点，浏览器套件测试实际发布产物。[测试命令](package.json) · [浏览器配置](playwright.config.js)

交付记录列出本地平台、失败或跳过项和构建体积。远程结果关联本次提交 SHA，分别查看 Linux 和 Windows 作业。采集、部署的状态以各自作业为准。[CI 工作流](.github/workflows/ci.yml) · [架构与发布](docs/architecture.md)
