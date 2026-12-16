<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { serviceRisk, findPlanReference } from "@generated/catalog";
import { planTitle, safeLink } from "@domain/core";
import { cmpUiState } from "@state/app";
import { followView, maintenanceView } from "@state/maintenance";
import { focusTableControl, isCmpModalOpen } from "@browser/interaction";
import { useModalDialog } from "../../composables/useModalDialog";
import { planDetailsView } from "@app/plan-details";
import { navigateToSection } from "@app/section-navigation";
import { closeCmpModal, PLAN_COLUMNS } from "@app/tables";
import { asyncPanel } from "../../components/async-panel";
import WatchButton from "../../components/WatchButton.vue";
import CompareButton from "../../components/CompareButton.vue";
// 只有用户查看完整权益时才需要历史面板。历史数据依旧在展开后获取。
const PlanHistory = asyncPanel("价格与权益历史", () => import("../follow/PlanHistory.vue"));
const planId = ref(""), dialog = ref<HTMLDialogElement | null>(null), backdrop = ref<HTMLElement | null>(null);
const followFeedback = ref("");
const modal = useModalDialog({
  dialog, backdrop, bodyClass: "has-plan-details",
  initialFocus: () => document.getElementById("planDetailsCloseBtn"),
  fallbackFocus: () => document.getElementById("shareResultsBtn"),
});
watch(() => followView.feedback, (message) => { if (modal.isOpen()) followFeedback.value = message; });
watch([() => cmpUiState.feedback, () => cmpUiState.seq], ([message]) => { if (modal.isOpen() && message) followFeedback.value = message; });
const plan = computed(() => findPlanReference(planId.value));
const risk = computed(() => serviceRisk(plan.value));
const fields = computed(() => {
  const current = plan.value;
  /* 选购口径行只在应用选购条件后有值，空值不列；网址列显示为链接。 */
  return current ? PLAN_COLUMNS.filter((column) => column.markdown !== false && !(risk.value && column.detailLinks) && !(column.pickerOnly && !column.value(current)))
    .map((column) => ({ label: column.label, value: column.value(current) || "—", links: column.detailLinks?.(current) ?? null })) : [];
});
function reportError() {
  if (!plan.value) return;
  maintenanceView.planId = plan.value.id;
  modal.close();
  navigateToSection("#contribute");
}
async function show(id: string, trigger: HTMLElement | null = null) {
  if (!findPlanReference(id)) return;
  const wasOpen = modal.isOpen();
  if (isCmpModalOpen()) closeCmpModal();
  const active = trigger || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  planId.value = id;
  followFeedback.value = followView.storageMessage;
  await nextTick();
  if (dialog.value) dialog.value.scrollTop = 0;
  if (wasOpen || modal.isOpen()) { focusTableControl(document.getElementById("planDetailsCloseBtn")); return; }
  modal.open(active);
}
onMounted(() => {
  planDetailsView.show = show;
  planDetailsView.close = modal.close;
  planDetailsView.isOpen = modal.isOpen;
});
onBeforeUnmount(() => {
  planDetailsView.show = undefined;
  planDetailsView.close = undefined;
  planDetailsView.isOpen = undefined;
});
</script>
<template>
  <div id="planDetailsBackdrop" ref="backdrop" class="cmp-fallback-backdrop" hidden aria-hidden="true" @click="modal.close"></div>
  <dialog id="planDetailsModal" ref="dialog" class="cmp-modal plan-details-modal" tabindex="-1" aria-labelledby="planDetailsTitle" @close="modal.finishClose" @cancel.prevent="modal.close" @keydown="modal.keydown" @click="modal.outsideClick">
    <div class="cmp-head"><h3 id="planDetailsTitle">{{ plan ? planTitle(plan) : "完整套餐权益" }}</h3><button type="button" class="chip" id="planDetailsCloseBtn" @click="modal.close">关闭 <span aria-hidden="true">✕</span></button></div>
    <div id="planDetailsBody" v-if="plan">
      <p v-if="risk" class="maintenance-plan-actions">
        <strong>高风险 · 仅供查账</strong>建议暂停充值和续费。停运尚未证实。
        <a :href="'./' + risk.path">查看风险依据 →</a>
      </p>
      <div class="maintenance-plan-actions">
        <CompareButton v-if="!risk" :plan="plan" scope="planDetails" />
        <WatchButton :plan="plan" />
        <a :href="'./subscriptions/#add=' + plan.id">{{ risk ? "补记历史支出" : "记入我的订阅" }}</a>
        <a v-if="!risk && safeLink(plan.url)" :href="safeLink(plan.url)" target="_blank" rel="noopener">官网购买与权益规则 ↗</a>
      </div>
      <p id="planFollowFeedback" class="table-feedback" role="status" aria-live="polite">{{ followFeedback }}</p>
      <dl class="plan-detail-fields"><div v-for="field in fields" :key="field.label"><dt>{{ field.label }}</dt><dd v-if="field.links && field.links.length"><template v-for="(link, index) in field.links" :key="link.href + index"><template v-if="index"> · </template><a :href="link.href" target="_blank" rel="noopener">{{ link.text }}</a></template></dd><dd v-else-if="field.links">—</dd><dd v-else>{{ field.value }}</dd></div></dl>
      <div class="maintenance-plan-actions">
        <a :href="'./history/' + plan.id + '/#timeline'">查看价格与权益历史</a>
        <button id="planDetailsReportBtn" type="button" class="chip" @click="reportError">价格有误？去纠错</button>
      </div>
      <PlanHistory :key="plan.id" :plan-id="plan.id" />
    </div>
  </dialog>
</template>
