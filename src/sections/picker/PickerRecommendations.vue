<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { dataRevision } from "@state/maintenance";
import { APP_DEFAULTS, calcState, CMP_MAX, cmpState, pickerState, siteViewState, tableState } from "@state/app";
import { pickerScopeText, setPicker } from "@app/picker";
import { focusTableControl } from "@browser/interaction";
import { openWorkloadCalculator, currentWorkloadPreset, setWorkloadPreset, resumeWorkloadCalculator } from "@app/calculator";
import { navigateToSection } from "@app/navigation";
import { copyPickerSummary } from "@app/service-actions";
import { updateAppState } from "@browser/url-state";
import { openCmpModal, renderTable } from "@app/tables";
import { planTitle } from "@domain/core";
import { priceLine } from "@state/picker";
import PickerResultActions from "./PickerResultActions.vue";
import PickerCard from "./PickerCard.vue";
import WorkloadChoice from "./WorkloadChoice.vue";
import { asyncPanel } from "../../components/async-panel";
import PickerApiRouteCard from "./PickerApiRouteCard.vue";
import PickerTierGuide from "./PickerTierGuide.vue";
import ServiceActions from "./ServiceActions.vue";
import { pickerRouteView } from "./picker-view";

/* 选购条件在 pickerRouteView 内读取、自动收集依赖；评测摘要随 dataRevision.benchmark 更新。 */
const FitAdvice = asyncPanel("用量分析", () => import("./FitAdvice.vue"));
const view = computed(() => {
  void dataRevision.benchmark;
  return pickerRouteView();
});

// 一次只合并完整的推荐组。手选项保留在前，超预算或地区外的参考档不自动加入。
const recommendations = computed(() => view.value.cards.filter(card => !card.reference).map(card => card.plan));
const combined = computed(() => [...cmpState.items, ...recommendations.value.filter(plan =>
  !cmpState.items.some(item => item.id === plan.id))]);
const canCompare = computed(() => recommendations.value.length >= 2 && combined.value.length <= CMP_MAX);
const actions = computed(() => ({
  total: view.value.poolCount,
  compareCount: canCompare.value ? combined.value.length : 0,
  includesSelection: combined.value.length !== recommendations.value.length,
}));
function compareRecommendations(event: MouseEvent) {
  if (!canCompare.value) return;
  updateAppState(() => { cmpState.items = combined.value; });
  (event.currentTarget as HTMLButtonElement).focus({ preventScroll: true });
  openCmpModal();
}
const guided = computed(() => siteViewState.selection === "match");
const grid = ref<HTMLElement | null>(null);
let focusedPlan = "";
function rememberFocus(event: FocusEvent) {
  const target = event.target as HTMLElement | null;
  focusedPlan = target?.dataset.planId || target?.dataset.viewPlan || "";
}
function switchProtocol(id: string) {
  setPicker("protocol", id);
  document.getElementById("pickerProtocol")?.focus();
}
function openAllMatchingPlans() {
  if (pickerState.budget === "0") {
    navigateToSection("#free");
    return;
  }
  updateAppState(() => {
    Object.assign(tableState, APP_DEFAULTS.table, { fromPicker: true, sortKey: "selectedMonthly" });
  }, renderTable);
  navigateToSection("#table");
}
watch(view, async () => {
  const active = document.activeElement;
  await nextTick();
  if (!focusedPlan || active?.isConnected) return;
  const replacement = Array.from(grid.value?.querySelectorAll<HTMLElement>("[data-plan-id], [data-view-plan]") ?? []).find((el) => el.dataset.planId === focusedPlan || el.dataset.viewPlan === focusedPlan);
  replacement?.closest(".qc-details")?.setAttribute("open", "");
  focusTableControl(replacement || document.getElementById("picker"));
});
</script>

<template>
  <div v-if="guided" class="match-summary">
    <span>{{ pickerScopeText() }}</span>
    <a href="#quick">更多筛选</a>
  </div>
  <div v-else class="picker-results">
    <p id="pickerNote" class="chart-note" role="status" aria-live="polite" aria-atomic="true">{{ view.note }}<span v-if="view.coverage" class="picker-coverage">{{ view.coverage }}</span>
      <button v-if="view.alternativeProtocol" type="button" class="linkish" @click="switchProtocol(view.alternativeProtocol[0])">改用 {{ view.alternativeProtocol[1] }}</button>
    </p>
    <PickerResultActions v-bind="actions" @compare="compareRecommendations" @browse="openAllMatchingPlans" />
    <PickerTierGuide />
  </div>

  <div v-if="guided && pickerState.priority === 'fit' && pickerState.budget !== '0'" class="fit-settings">
    <WorkloadChoice id="matchUsage" :value="currentWorkloadPreset()" @choose="setWorkloadPreset" />
    <label><input type="checkbox" :checked="pickerState.task === 'hard'" @change="setPicker('task', pickerState.task === 'hard' ? 'both' : 'hard')"> 首选只考虑旗舰型号</label>
  </div>
  <p v-else-if="pickerState.priority === 'fit' && pickerState.budget === '0'" class="chart-note">免费档只核对工具和免费推理权益，实际用量上限需另查。</p>
  <p v-if="view.fit && calcState.model" class="chart-note">沿用已选报价 {{ calcState.model.replace("|"," · ") }}，只按这个型号核对首选。<a href="#calculator">更换型号</a></p>
  <FitAdvice v-if="guided && view.fit?.row" :fit="view.fit" headline />
  <div id="quickGrid" ref="grid" class="quick-grid" :data-card-count="view.cards.length + 1" @focusin="rememberFocus">
    <div v-if="view.empty" class="picker-empty">{{ view.empty }}
      <p v-if="view.fit"><button type="button" class="linkish" @click="setPicker('priority','price')">只按价格看可选套餐</button></p>
      <p><a href="#free" @click.prevent="navigateToSection('#free')">浏览免费入口</a> · <a href="#table" @click.prevent="navigateToSection('#table')">查看完整价格表</a></p>
    </div>
    <template v-if="guided">
      <PickerCard v-if="view.cards[0]" :model="view.cards[0]" compact :class="{ 'with-fit': view.fit?.row }">
        <FitAdvice v-if="view.fit?.row" :fit="view.fit" />
      </PickerCard>
      <div v-if="view.poolCount" class="next-plans">
        <h2>{{ view.fit ? "按其他标准对比" : view.cards.length > 1 ? "其他选择" : "继续了解" }}</h2>
        <PickerResultActions v-bind="actions" @compare="compareRecommendations" @browse="openAllMatchingPlans" />
      </div>
      <details v-for="card in view.cards.slice(1)" :key="card.plan.id" class="match-option">
        <summary><span>{{ card.reference ? "仅供参考" : card.title }}</span> {{ planTitle(card.plan) }} <b>{{ priceLine(card.plan) }}</b></summary>
        <PickerCard :model="card" compact />
      </details>
    </template>
    <template v-for="(card, index) in guided ? [] : view.cards" :key="card.reference ? `reference:${card.plan.id}` : card.plan.id">
      <h2 v-if="index === 1" class="other-plans">其他选择</h2>
      <PickerCard :model="card" />
      <PickerApiRouteCard v-if="index === 0" :api-ref="view.apiRef" :protocol-name="view.protocolName" />
    </template>
    <PickerApiRouteCard v-if="!guided && !view.cards.length" :api-ref="view.apiRef" :protocol-name="view.protocolName" />
  </div>

  <div v-if="!guided && pickerState.priority === 'fit' && pickerState.budget !== '0'" class="fit-settings">
    <a href="#match">调整使用习惯与型号偏好 →</a>
    <span v-if="pickerState.task === 'hard'">首选只考虑旗舰型号</span>
  </div>
  <div class="picker-after">
    <button v-if="pickerState.priority === 'fit'" id="checkWorkloadBtn" type="button" class="chip workload-check" @click.stop="resumeWorkloadCalculator">调整用量或导入账单 →</button>
    <button v-else id="checkWorkloadBtn" type="button" class="chip workload-check" @click.stop="openWorkloadCalculator()">{{ calcState.model ? '带入首选型号重新试算' : '按我的真实用量算账' }} →</button>
    <details v-if="guided"><summary>分享或保存方案</summary><ServiceActions @copy-summary="copyPickerSummary()" /></details>
    <ServiceActions v-else @copy-summary="copyPickerSummary()" />
  </div>

  <div class="picker-secondary-panels">
    <details id="pickerRules" class="method-box">
      <summary>推荐依据与口径说明</summary>
      <div class="picker-disclosure-body">
        <dl class="picker-rule-list">
          <dt>按用量选</dt><dd>先按工具、地区和预算筛选，只比较有中高置信额度依据的单一型号。按月总量估算，选参考下限达到用量且月均价最低的一档。同价时优先旗舰型号。未达到时只展示参考，不保证高峰时可用。</dd>
          <dt>公开评测领先</dt><dd>比较所选评测协议已公布的成绩。</dd>
          <dt>公开额度最大</dt><dd>每档优先取有高或中置信证据的旗舰型号，再比较参考下限。不同型号的 token 数不代表相同的工作量。</dd>
          <dt>低价优先</dt><dd>比较所选付款方式的月均标价。试用、首购优惠和另计费用不抵扣月费。零预算请选择「免费」。</dd>
          <dt>多模型一站式</dt><dd>套餐明确包含至少三个模型家族。</dd>
          <dt>API 按量对照</dt><dd>用计算器中的输入、输出和缓存比例计算同型号的按量费用。示例可改，订阅额度不能抵扣 API 账单。</dd>
        </dl>
        <p id="pickerRulesNote">成绩或额度缺失时，卡片会注明。中转站与国家限定套餐不参与通用推荐。</p>
      </div>
    </details>
  </div>
</template>
