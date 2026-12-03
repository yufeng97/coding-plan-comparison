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

const rules = "每张路线卡只依据可核查的公开字段选出：公开评测领先按所选协议已公布成绩；公开额度最大按高/中置信度官方规则折算月下限；多模型一站式要求明确包含 ≥3 个模型家族；API 对照按已核价单价与统一轻度编码假设估算。未上榜或未公开额度均如实标出，不做主观加减分。中转站与国家限定套餐不参与通用推荐。";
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
  if (active?.id === "pickerProtocol" && !active.isConnected) {
    document.getElementById("pickerProtocol")?.focus({ preventScroll: true });
    return;
  }
  if (!focusedPlan || active?.isConnected) return;
  const replacement = Array.from(grid.value?.querySelectorAll<HTMLElement>("[data-plan-id], [data-view-plan]") ?? []).find((el) => el.dataset.planId === focusedPlan || el.dataset.viewPlan === focusedPlan);
  replacement?.closest(".qc-details")?.setAttribute("open", "");
  focusTableControl(replacement || document.getElementById("picker"));
});
</script>

<template>
  <div class="picker-status-bar">
    <p id="pickerNote" class="chart-note" role="status" aria-live="polite" aria-atomic="true">{{ view.note }}</p>
    <PickerProtocolSelect v-if="!view.benchmarkPlanId" />
    <button v-if="view.poolCount > 0" type="button" class="linkish picker-all-link" @click="openAllMatchingPlans">查看全部 {{ view.poolCount }} 档 →</button>
  </div>

  <div id="quickGrid" ref="grid" class="quick-grid" :data-card-count="view.cards.length + 1" @focusin="rememberFocus">
    <div v-if="view.empty" class="picker-empty">{{ view.empty }}
      <p><a href="#free" @click.prevent="navigateToSection('#free')">浏览免费入口</a> · <a href="#table" @click.prevent="navigateToSection('#table')">查看完整价格表</a></p>
    </div>
    <PickerCard v-for="card in view.cards" :key="card.reference ? `reference:${card.plan.id}` : card.plan.id" :model="card">
      <PickerProtocolSelect v-if="card.plan.id === view.benchmarkPlanId" />
    </PickerCard>
    <PickerApiRouteCard :api-ref="view.apiRef" :protocol-name="view.protocolName" />
  </div>

  <div class="picker-after">
    <button id="checkWorkloadBtn" type="button" class="chip workload-check" @click.stop="openWorkloadCalculator()">按我的真实用量算账 →</button>
    <ServiceActions @copy-summary="copyPickerSummary()" />
  </div>

  <div class="picker-secondary-panels">
    <PickerTierGuide />
    <details id="pickerRules" class="method-box picker-rules"><summary>推荐依据与口径说明</summary><p id="pickerRulesNote" class="maintenance-meta">{{ rules }}</p></details>
  </div>
</template>
