<script setup lang="ts">
/* 整页骨架：五大核心视角（怎么选 / 价格与额度 / 用量算账 / 模型评测 / 动态与关注）+ 页脚资料视图（贡献 / 来源）。
 * 保留原有全部章节 ID 与 ARIA，历史分享链接与旧锚点均可自动定位到对应视图与子标签。 */
import { onBeforeMount, provide } from 'vue';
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
import PlanDetails from './sections/pricing/PlanDetails.vue';
import ComparePlans from './sections/compare/ComparePlans.vue';
import DeferredSection from './sections/DeferredSection.vue';
import type { DeferredSectionName, InitialSection } from './sections/deferred-sections';
import OptionalDataStatus from './components/OptionalDataStatus.vue';
import { asyncPanel } from './components/async-panel';

const CostCalculator = asyncPanel('用量计算器', () => import('./sections/calculator/CostCalculator.vue'));
const MetricsTable = asyncPanel('额度对比表', () => import('./sections/pricing/MetricsTable.vue'));
const MetricsMethodology = asyncPanel('额度推算说明', () => import('./sections/pricing/MetricsMethodology.vue'));
const PublicBenchmarks = asyncPanel('评测榜单', () => import('./sections/benchmarks/PublicBenchmarks.vue'), { data: 'benchmark' });
const ContributorBenchmarks = asyncPanel('贡献者工具', () => import('./sections/benchmarks/ContributorBenchmarks.vue'));
const FollowUpdates = asyncPanel('关注看板', () => import('./sections/follow/FollowUpdates.vue'), { data: 'maintenance' });
const Contribution = asyncPanel('纠错表单', () => import('./sections/contribution/Contribution.vue'));

const props = defineProps<{ prerender?: boolean; initialSections?: Partial<Record<DeferredSectionName, InitialSection | undefined>> }>();
provide('prerender', !!props.prerender);

// 快照输入已在 main.ts 捕获。替换 DOM 前解除快照的隐藏规则，避免 WebKit 将
// 预渲染页面的 visibility:hidden 继承到新挂载的选购控件。
onBeforeMount(() => document.getElementById("app")?.removeAttribute("data-prerendered"));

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
  <section class="section" id="quick" aria-label="怎么选" :class="{ guided: siteViewState.selection === 'match' }">
    <div class="results-heading" id="match">
      <h1>{{ siteViewState.selection === 'match' ? '你的套餐推荐' : '按条件选套餐' }}</h1>
      <a href="#top">重新选择</a>
    </div>
    <picker-controls v-show="siteViewState.selection !== 'match'"></picker-controls>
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
    <personal-prices></personal-prices>
  </section>

  <section class="section" id="free" hidden>
    <div class="section-head">
      <h1>免费 Coding 入口</h1>
      <p>区分含免费推理的套餐与仅工具免费的方案。自备 API Key 或按量调用模型可能另行收费。</p>
    </div><free-plans></free-plans></section>

  <section class="section" id="table" hidden>
    <div class="section-head">
      <h1>公开标价记录</h1>
      <p>选 2–4 档并排比较价格与额度。含预付、仅续费和待核实历史价，核查依据见来源栏。</p>
    </div><plan-table></plan-table></section>

  <section class="section" id="rank" hidden>
    <div class="section-head">
      <h1 id="rankTitle">每百万 tokens 满额使用折算成本（<span id="rankTitleBasis">{{ rankPaymentLabel() }}</span>）<span class="sec-tag">进阶</span></h1>
      <p>按参考额度全部用满折算每百万 tokens 成本；用量较少时实际成本更高。实心柱依据官方额度规则，斜纹柱为第三方、请求次数估算或模拟对照，不代表模型质量或保证可用额度。</p>
    </div><rank-chart :show-details="siteViewState.visited.metrics" /></section>

  <section class="section" id="s3b" hidden>
    <div class="section-head">
      <h2>额度深度对比<span class="sec-tag">进阶</span></h2>
      <p>默认只看月费、主要模型、每月大约能用多少、每百万 tokens 成本和置信度。5 小时窗口、每周明细和推算方法可以展开。DeepSeek、GLM、Kimi、MiniMax、Qwen 的官方 API 按量价也在表里，按同一套假设折成每百万成本。</p>
    </div>
    <template v-if="siteViewState.visited.metrics">
      <metrics-table />
      <metrics-methodology />
    </template>
  </section>

  <section class="section" id="s3" hidden>
    <div class="section-head">
      <h2>每周可用 tokens 对比（官方额度折算 + 社区推算）<span class="sec-tag">进阶</span></h2>
      <p>跨厂商比较「一周能用多少 token」：<strong class="text-green">绿色柱</strong>为官方每周额度折算，<strong class="text-gold">黄色柱</strong>为其他折算或社区推算，折算假设见图旁说明。不同模型的 token 数不能代表产出质量，点按柱形查看月费与依据。</p>
    </div><weekly-tokens :show-details="siteViewState.visited.metrics" /></section>

  <section class="section" id="s2" hidden>
    <div class="section-head">
      <h1>团队 / 企业档（席位 / 整包价格）</h1>
      <p>整包价按团队或账户计费。悬停可查看原币报价与额度。</p>
    </div><team-prices></team-prices></section>

  <section class="section" id="s4" hidden>
    <div class="section-head">
      <h1>API 按量计费</h1>
      <p>比较每百万 tokens 的输入与输出单价（美元），以及 $10 按<strong>输出价</strong>能买到的 token 量。</p>
    </div><api-prices :show-details="siteViewState.visited.s4" /></section>

  <!-- ======== 视图 3：用量算账（独立高频工具） ======== -->
  <section class="section" id="calculator" hidden>
    <div class="section-head">
      <h1>用量算账</h1>
      <p>同一个模型，买套餐和按量付费哪个更省？可用示例试算，导入的账单只在本机解析。</p>
    </div>
    <cost-calculator v-if="siteViewState.visited.calculator" :show-coverage="siteViewState.current === 'calculator'"></cost-calculator>
  </section>

  <!-- ======== 视图 4：模型评测 ======== -->
  <section class="section" id="benchmarks" hidden>
    <div class="section-head"><h1>模型公开评测</h1><p>先选要做的任务，再看同一榜单下的成绩、成本和可用套餐。不同榜单独立排名。</p></div>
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
      <h1>每日精选与官方动态</h1>
      <p>按发布日期查模型、价格和额度变化。核价记录单列在页末。</p>
    </div>
    <DeferredSection name="dynamics" :initial="initialSections?.dynamics" />
  </section>

  <section class="section" id="updates" hidden>
    <div class="section-head"><h1>我的关注与核查看板</h1><p>查看关注套餐的已确认变更，核对价格来源与复查安排。<a href="changes.xml">订阅全部变更 RSS ↗</a>；关注套餐后可单独订阅对应厂商。</p></div>
    <OptionalDataStatus id="maintenanceDataStatus" kind="maintenance" />
    <div id="updatesApp"><follow-updates v-if="!prerender && (siteViewState.visited.updates || dataRevision.maintenance > 0)"></follow-updates></div>
    <p class="maintenance-meta">核查快照与已确认变更由维护脚本整理。变价候选、资讯与到期提示需复核；没有证据时不自动更新官方价格。</p>
  </section>

  <!-- ======== 页脚辅助视图：贡献与来源 ======== -->
  <section class="section" id="contribute" hidden>
    <div class="section-head"><h1>帮助补全与纠错</h1><p>提交新厂商、官方变更证据或可复现测评，帮助其他人做选择。</p></div>
    <div class="maintenance-panel" id="contributionApp"><contribution v-if="!prerender && siteViewState.visited.contribute"></contribution></div>
  </section>

  <section class="section" id="sources" hidden>
    <div class="section-head"><h1>数据来源与说明</h1></div><DeferredSection name="sources" :initial="initialSections?.sources" /></section>

</main>

<button type="button" id="toTop" class="to-top" aria-label="回到顶部"><i class="ric" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5m0 0-6 6m6-6 6 6"></path></svg></i></button>

<compare-plans></compare-plans>

<plan-details></plan-details>

<app-footer></app-footer>

</template>
