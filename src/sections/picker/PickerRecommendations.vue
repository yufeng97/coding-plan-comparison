<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { dataRevision } from "@state/maintenance";
import { pickerState, tableState } from "@state/app";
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
let focusedPlan = "";
function rememberFocus(event: FocusEvent) {
  const target = event.target as HTMLElement | null;
  focusedPlan = target?.dataset.planId || target?.dataset.viewPlan || "";
}
function openAllMatchingPlans() {
  if (pickerState.budget === "0") {
    navigateToSection("#free");
    return;
  }
  updateAppState(() => {
    tableState.fromPicker = true;
    tableState.sortKey = "selectedMonthly";
    tableState.sortDir = 1;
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
    <PickerProtocolSelect />
    <p id="pickerNote" class="chart-note" role="status" aria-live="polite" aria-atomic="true">{{ view.note }}</p>
    <button v-if="view.poolCount > 0" type="button" class="linkish picker-all-link" @click="openAllMatchingPlans">查看全部 {{ view.poolCount }} 档 →</button>
  </div>

  <div id="quickGrid" ref="grid" class="quick-grid" :data-card-count="view.cards.length + 1" @focusin="rememberFocus">
    <div v-if="view.empty" class="picker-empty">{{ view.empty }}
      <p><a href="#free" @click.prevent="navigateToSection('#free')">浏览免费入口</a> · <a href="#table" @click.prevent="navigateToSection('#table')">查看完整价格表</a></p>
    </div>
    <PickerCard v-for="card in view.cards" :key="card.reference ? `reference:${card.plan.id}` : card.plan.id" :model="card" />
    <PickerApiRouteCard :api-ref="view.apiRef" :protocol-name="view.protocolName" />
  </div>

  <div class="picker-after">
    <button id="checkWorkloadBtn" type="button" class="chip workload-check" @click.stop="openWorkloadCalculator()">按我的真实用量算账 →</button>
    <ServiceActions @copy-summary="copyPickerSummary()" />
  </div>

  <div class="picker-secondary-panels">
    <PickerTierGuide />
    <details id="pickerRules" class="method-box">
      <summary>推荐依据与口径说明</summary>
      <div class="picker-disclosure-body">
        <dl class="picker-rule-list">
          <dt>公开评测领先</dt><dd>比较所选评测协议已公布的成绩。</dd>
          <dt>公开额度最大</dt><dd>按高、中置信度的官方规则折算每月可用额度下限。</dd>
          <dt>多模型一站式</dt><dd>套餐明确包含至少三个模型家族。</dd>
          <dt>API 按量对照</dt><dd>以相同的轻度编码用量和已核实的 API 单价估算费用。</dd>
        </dl>
        <p id="pickerRulesNote">成绩或额度缺失时，卡片会注明。中转站与国家限定套餐不参与通用推荐。</p>
      </div>
    </details>
  </div>
</template>
