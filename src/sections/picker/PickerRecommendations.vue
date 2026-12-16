<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { dataRevision } from "@state/maintenance";
import { APP_DEFAULTS, pickerState, tableState } from "@state/app";
import { setPicker } from "@app/picker";
import ChipRadioGroup from "../../components/ChipRadioGroup.vue";
import { focusTableControl } from "@browser/interaction";
import { openWorkloadCalculator } from "@app/calculator";
import { navigateToSection } from "@app/navigation";
import { copyPickerSummary } from "@app/service-actions";
import { updateAppState } from "@browser/url-state";
import { renderTable } from "@app/tables";
import PickerCard from "./PickerCard.vue";
import PickerProtocolSelect from "./PickerProtocolSelect.vue";
import PickerApiRouteCard from "./PickerApiRouteCard.vue";
import PickerTierGuide from "./PickerTierGuide.vue";
import ServiceActions from "./ServiceActions.vue";
import { pickerRouteView } from "./picker-view";

/* 选购条件在 pickerRouteView 内读取、自动收集依赖；评测摘要随 dataRevision.benchmark 更新。 */
const view = computed(() => {
  void dataRevision.benchmark;
  return pickerRouteView();
});

const grid = ref<HTMLElement | null>(null);
const priorities = [["quota", "额度优先"], ["price", "低价优先"], ["ability", "评测优先"]] as const;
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
  <div class="picker-status-bar">
    <ChipRadioGroup class="picker-priority" label="选购偏好" show-label :options="priorities" :model-value="pickerState.priority" @select="setPicker('priority', $event)" />
    <PickerProtocolSelect />
  </div>

  <div class="picker-results">
    <p id="pickerNote" class="chart-note" role="status" aria-live="polite" aria-atomic="true">{{ view.note }}
      <button v-if="view.alternativeProtocol" type="button" class="linkish" @click="switchProtocol(view.alternativeProtocol[0])">改用 {{ view.alternativeProtocol[1] }}</button>
    </p>
    <button v-if="view.poolCount > 0" type="button" class="linkish picker-all-link" @click="openAllMatchingPlans">{{ pickerState.budget === "0" ? "浏览免费入口" : `查看全部 ${view.poolCount} 档` }} →</button>
    <PickerTierGuide />
  </div>

  <div id="quickGrid" ref="grid" class="quick-grid" :data-card-count="view.cards.length + 1" @focusin="rememberFocus">
    <div v-if="view.empty" class="picker-empty">{{ view.empty }}
      <p><a href="#free" @click.prevent="navigateToSection('#free')">浏览免费入口</a> · <a href="#table" @click.prevent="navigateToSection('#table')">查看完整价格表</a></p>
    </div>
    <template v-for="(card, index) in view.cards" :key="card.reference ? `reference:${card.plan.id}` : card.plan.id">
      <PickerCard :model="card" />
      <PickerApiRouteCard v-if="index === 0" :api-ref="view.apiRef" :protocol-name="view.protocolName" />
    </template>
    <PickerApiRouteCard v-if="!view.cards.length" :api-ref="view.apiRef" :protocol-name="view.protocolName" />
  </div>

  <div class="picker-after">
    <button id="checkWorkloadBtn" type="button" class="chip workload-check" @click.stop="openWorkloadCalculator()">按我的真实用量算账 →</button>
    <ServiceActions @copy-summary="copyPickerSummary()" />
  </div>

  <div class="picker-secondary-panels">
    <details id="pickerRules" class="method-box">
      <summary>推荐依据与口径说明</summary>
      <div class="picker-disclosure-body">
        <dl class="picker-rule-list">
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
