<script setup lang="ts">
/* 整页骨架：五大核心视角（怎么选 / 价格与额度 / 用量算账 / 模型评测 / 动态与关注）+ 页脚资料视图（贡献 / 来源）。
 * 保留原有全部章节 ID 与 ARIA，历史分享链接与旧锚点均可自动定位到对应视图与子标签。 */
import { defineAsyncComponent, provide } from 'vue';
import { siteViewState, type ExploreTabId, type NewsTabId } from './state/app';
import { dataRevision } from './state/maintenance';
import { rankPaymentLabel } from './state/rank';
import { selectExploreTab, selectNewsTab } from './application/section-navigation';
import AppHeader from './layouts/AppHeader.vue';
import AppFooter from './layouts/AppFooter.vue';
import SiteHero from './sections/site/SiteHero.vue';
import PickerControls from './sections/picker/PickerControls.vue';
import PickerRecommendations from './sections/picker/PickerRecommendations.vue';
import PersonalPrices from './sections/pricing/PersonalPrices.vue';
import FreePlans from './sections/pricing/FreePlans.vue';
import RankChart from './sections/pricing/RankChart.vue';
import WeeklyTokens from './sections/pricing/WeeklyTokens.vue';
import TeamPrices from './sections/pricing/TeamPrices.vue';
import ApiPrices from './sections/pricing/ApiPrices.vue';
import PlanTable from './sections/pricing/PlanTable.vue';
import MetricsTable from './sections/pricing/MetricsTable.vue';
import CostCalculator from './sections/calculator/CostCalculator.vue';
import PlanDetails from './sections/pricing/PlanDetails.vue';
import ComparePlans from './sections/compare/ComparePlans.vue';
import DeferredSection from './sections/DeferredSection.vue';
import type { DeferredSectionName, InitialSection } from './sections/deferred-sections';
import OptionalDataStatus from './components/OptionalDataStatus.vue';

const MetricsMethodology = defineAsyncComponent(() => import('./sections/pricing/MetricsMethodology.vue'));
const PublicBenchmarks = defineAsyncComponent(() => import('./sections/benchmarks/PublicBenchmarks.vue'));
const ContributorBenchmarks = defineAsyncComponent(() => import('./sections/benchmarks/ContributorBenchmarks.vue'));
const FollowUpdates = defineAsyncComponent(() => import('./sections/follow/FollowUpdates.vue'));
const Contribution = defineAsyncComponent(() => import('./sections/contribution/Contribution.vue'));

const props = defineProps<{ prerender?: boolean; initialSections?: Partial<Record<DeferredSectionName, InitialSection | undefined>> }>();
provide('prerender', !!props.prerender);

const exploreTabs: readonly [ExploreTabId, string][] = [
  ['s1', '个人月付全景'],
  ['free', '免费入口'],
  ['table', '完整标价表'],
  ['metrics', '额度与每M成本（进阶）'],
  ['s2', '团队与企业'],
  ['s4', 'API 单价'],
];

const newsTabs: readonly [NewsTabId, string][] = [
  ['dynamics', '每日精选与官方动态'],
  ['updates', '我的关注与核查看板'],
];
</script>
<template>
<app-header></app-header>

<main id="top">

  <!-- ======== Hero（仅在「怎么选」主视角展示） ======== -->
  <site-hero></site-hero>

  <!-- ======== 视图 1：怎么选 ======== -->
  <section class="section" id="quick">
    <div class="section-head">
      <h2><span class="sec-no">01</span>怎么选</h2>
      <p>按预算、地区与工具，基于公开评测、可折算额度与 API 单价并排给出多路线对照。</p>
    </div>
    <picker-controls></picker-controls>
    <picker-recommendations></picker-recommendations>
  </section>

  <!-- ======== 视图 2：价格与额度（子标签切换） ======== -->
  <div v-if="siteViewState.current === 'explore'" id="exploreTabs" class="subview-tabs-wrap">
    <nav class="subview-tabs" aria-label="价格与额度子视图">
      <button
        v-for="[id, label] in exploreTabs"
        :key="id"
        type="button"
        class="chip subview-tab"
        :class="{ active: siteViewState.exploreTab === id }"
        :aria-pressed="siteViewState.exploreTab === id"
        :data-explore-tab="id"
        @click="selectExploreTab(id)"
      >{{ label }}</button>
    </nav>
  </div>

  <section class="section" id="s1" hidden>
    <div class="section-head">
      <h2><span class="sec-no">02</span>个人订阅价格全景</h2>
      <p>已核实价格的个人月付档，按统一折算人民币从低到高排列；免费档见「免费入口」，一次性预付、每 4 周收费和仅老用户续费在「完整标价表」。悬停查看原币价格、额度口径与模型。</p>
    </div><personal-prices></personal-prices></section>

  <section class="section" id="free" hidden>
    <div class="section-head">
      <h2><span class="sec-no">03</span>免费 Coding 入口</h2>
      <p>官方免费模型额度与编程工具免费档。卡片会区分免费推理和平台免费；需要自备 API Key（BYOK）或按量付费的工具，使用模型仍会产生费用。</p>
    </div><free-plans></free-plans></section>

  <section class="section" id="table" hidden>
    <div class="section-head">
      <h2><span class="sec-no">04</span>公开标价记录</h2>
      <p>有公开标价的记录（含一次性预付、仅老用户续费及待核实历史价），来源栏逐条标注核查状态与依据；免费档在「免费入口」。计划名下点「＋对比」可并排比较 2–4 档。</p>
    </div><plan-table></plan-table></section>

  <section class="section" id="rank" hidden>
    <div class="section-head">
      <h2 id="rankTitle"><span class="sec-no">05</span>每百万 tokens 满额使用折算成本（<span id="rankTitleBasis">{{ rankPaymentLabel() }}</span>）<span class="sec-tag">进阶</span></h2>
      <p>按参考额度全部用满折算每百万 tokens 成本；用量较少时实际成本更高。实心柱依据官方额度规则，斜纹柱为第三方、请求次数估算或模拟对照，不代表模型质量或保证可用额度。</p>
    </div><rank-chart></rank-chart></section>

  <section class="section" id="s3b" hidden>
    <div class="section-head">
      <h2><span class="sec-no">06</span>额度深度对比<span class="sec-tag">进阶</span></h2>
      <p>默认只看月费、主要模型、每月大约能用多少、每百万 tokens 成本和置信度。5 小时窗口、每周明细和推算方法可以展开。DeepSeek、GLM、Kimi、MiniMax、Qwen 的官方 API 按量价也在表里，按同一套假设折成每百万成本。</p>
    </div><metrics-table></metrics-table><metrics-methodology></metrics-methodology></section>

  <section class="section" id="s3" hidden>
    <div class="section-head">
      <h2><span class="sec-no">07</span>每周可用 tokens 对比（官方额度折算 + 社区推算）<span class="sec-tag">进阶</span></h2>
      <p>跨厂商比较「一周能用多少 token」：<strong class="text-green">绿色柱</strong>为官方每周额度折算，<strong class="text-gold">黄色柱</strong>为其他折算或社区推算，折算假设见图旁说明。不同模型的 token 数不能代表产出质量，点按柱形查看月费与依据。</p>
    </div><weekly-tokens></weekly-tokens></section>

  <section class="section" id="s2" hidden>
    <div class="section-head">
      <h2><span class="sec-no">08</span>团队 / 企业档（席位 / 整包价格）</h2>
      <p>按席位计费的团队与企业档（Claude Team、Copilot Business、Cursor Teams 等）和云厂商企业级服务；标「整包」的按团队或账户整体计费，悬停可查看各自计价口径。</p>
    </div><team-prices></team-prices></section>

  <section class="section" id="s4" hidden>
    <div class="section-head">
      <h2><span class="sec-no">09</span>API 按量计费：token 的单价</h2>
      <p>订阅之外另一条路线：直接按 token 付费。左图为各厂商主流编程模型每百万 tokens 的输入/输出单价（统一折算美元，悬停可看原币）；右图为同等 $10 预算按<strong>输出价</strong>能买到的 token 量。</p>
    </div><api-prices></api-prices></section>

  <!-- ======== 视图 3：用量算账（独立高频工具） ======== -->
  <section class="section" id="calculator" hidden>
    <div class="section-head">
      <h1><span class="sec-no">03</span>用量算账：买订阅还是按量用 API？</h1>
      <p>支持导入 <code>ccusage</code> 或 Claude Code / Codex 会话日志（纯本地浏览器解析，不上传），对比同模型按量月费、能覆盖你用量的在售订阅以及回本点。</p>
    </div>
    <cost-calculator :show-coverage="siteViewState.current === 'calculator'"></cost-calculator>
  </section>

  <!-- ======== 视图 4：模型评测 ======== -->
  <section class="section" id="benchmarks" hidden>
    <div class="section-head"><h1><span class="sec-no">11</span>模型公开评测</h1><p>查看公开来源的模型分数、评测配置与范围。每个版本和协议独立展示，不合成跨榜总分。</p></div>
    <OptionalDataStatus id="benchmarkDataStatus" kind="benchmark" />
    <div class="maintenance-panel public-benchmark-panel">
      <div id="publicBenchmarkApp"><public-benchmarks v-if="!prerender && siteViewState.visited.benchmarks"></public-benchmarks></div>
      <p class="maintenance-meta">分数显示到 1 位小数，成本显示到 2 位；导出保留原始精度。区间沿用来源，接近的分数不代表可靠领先；未公布的区间不补算。套餐链接只匹配模型列表明确列出该版本的在售档位，不保证订阅能使用评测的推理与 Agent 配置。原始模型 ID 与完整区间在「配置与评测说明」中。</p>
    </div>
    <details class="method-box public-benchmark-guide"><summary>这些榜单适合回答什么问题？</summary><p>DeepSWE 与 CursorBench 聚焦代码任务，但各自的任务集、Agent、评分与版本不同，应在同一协议内比较。OSWorld 是图形界面操作任务，关注桌面与应用交互；HLE 是综合学术题目，关注知识与推理。GUI 或学术分数不能直接当成编程任务表现。</p><p>请同时查看版本、样本范围、是否使用工具及推理配置。分数说明来源中的评测条件，不保证你的具体任务、工具或套餐能获得同样结果。</p></details>
    <details class="method-box" id="contributorBenchmarkTools"><summary>贡献者工具：任务验收与记录提交（可选）</summary>
    <p class="maintenance-meta">下面的本地任务框架用于检查提交解答；公开模型榜单来自上方所列来源，二者分别记录。</p>
    <div id="contributorBenchmarksApp"><contributor-benchmarks v-if="!prerender && siteViewState.visited.benchmarks"></contributor-benchmarks></div>
    </details>
  </section>

  <!-- ======== 视图 5：动态与关注（子标签切换） ======== -->
  <div v-if="siteViewState.current === 'updates'" id="newsTabs" class="subview-tabs-wrap">
    <nav class="subview-tabs" aria-label="动态与关注子视图">
      <button
        v-for="[id, label] in newsTabs"
        :key="id"
        type="button"
        class="chip subview-tab"
        :class="{ active: siteViewState.newsTab === id }"
        :aria-pressed="siteViewState.newsTab === id"
        :data-news-tab="id"
        @click="selectNewsTab(id)"
      >{{ label }}</button>
    </nav>
  </div>

  <section class="section" id="dynamics" hidden>
    <div class="section-head">
      <h1><span class="sec-no">10</span>每日精选与官方动态</h1>
      <p>查看影响订阅价格、额度和工具使用的每日最新变化。公告按来源日期排列，只有核对日期的资料收在「本站核对记录」。</p>
    </div>
    <DeferredSection name="dynamics" :initial="initialSections?.dynamics" />
  </section>

  <section class="section" id="updates" hidden>
    <div class="section-head"><h1><span class="sec-no">12</span>我的关注与核查看板</h1><p>查看关注套餐的已确认变更，核对价格来源与复查安排。<a href="changes.xml">订阅全部变更 RSS ↗</a>；关注套餐后可单独订阅对应厂商。</p></div>
    <OptionalDataStatus id="maintenanceDataStatus" kind="maintenance" />
    <div id="updatesApp"><follow-updates v-if="!prerender && (siteViewState.visited.updates || dataRevision.maintenance > 0)"></follow-updates></div>
    <p class="maintenance-meta">核查快照与已确认变更由维护脚本整理。变价候选、资讯与到期提示需复核；没有证据时不自动更新官方价格。</p>
  </section>

  <!-- ======== 页脚辅助视图：贡献与来源 ======== -->
  <section class="section" id="contribute" hidden>
    <div class="section-head"><h1><span class="sec-no">13</span>帮助补全与纠错</h1><p>提交新厂商、官方变更证据或可复现测评，帮助其他人做选择。</p></div>
    <div class="maintenance-panel" id="contributionApp"><contribution v-if="!prerender && siteViewState.visited.contribute"></contribution></div>
  </section>

  <section class="section" id="sources" hidden>
    <div class="section-head"><h1><span class="sec-no">14</span>数据来源与说明</h1></div><DeferredSection name="sources" :initial="initialSections?.sources" /></section>

</main>

<button type="button" id="toTop" class="to-top" aria-label="回到顶部"><i class="ric" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5m0 0-6 6m6-6 6 6"></path></svg></i></button>

<compare-plans></compare-plans>

<plan-details></plan-details>

<app-footer></app-footer>

</template>
