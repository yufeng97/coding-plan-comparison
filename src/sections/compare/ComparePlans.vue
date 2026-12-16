<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { findPlanReference, serviceRisk } from "@generated/catalog";
import { CAT_LABEL, cnyOf, planBadges, planTitle, REGION_LABEL, safeLink } from "@domain/core";
import { comparisonRows, lowestComparablePrice } from "@domain/plan-comparison";
import { pickerPaymentQuote } from "@state/picker";
import MoneyText from "../../components/MoneyText.vue";
import { CMP_MAX, cmpState, cmpUiState } from "@state/app";
import { dataRevision } from "@state/maintenance";
import { focusTableControl, isCmpModalOpen } from "@browser/interaction";
import { useModalDialog } from "../../composables/useModalDialog";
import { syncUrl, updateAppState } from "@browser/url-state";
import { isPlanDetailsOpen } from "@app/plan-details";
import { copyCmpMarkdown, exportCmpCsv, registerTableView } from "@app/tables";
import PlanBadges from "../../components/PlanBadges.vue";
import PlanPrice from "../../components/PlanPrice.vue";
import PriceCheck from "../../components/PriceCheck.vue";

const items = computed(() => cmpState.items as Plan[]);
const count = computed(() => items.value.length);
const viewport = ref<HTMLElement | null>(null);
const firstColumn = ref(0);
const lastStart = computed(() => Math.max(0, count.value - 2));

/* 窄屏一次显示两档，滑动、键盘横滚与翻列按钮共用同一滚动位置。 */
function syncColumns() {
  const el = viewport.value;
  const distance = el ? el.scrollWidth - el.clientWidth : 0;
  firstColumn.value = el && distance > 0 ? Math.round(Math.max(0, Math.min(1, el.scrollLeft / distance)) * lastStart.value) : 0;
}
function moveColumn(direction: number) {
  const el = viewport.value;
  if (!el || !lastStart.value) return;
  const index = Math.min(lastStart.value, Math.max(0, firstColumn.value + direction));
  el.scrollLeft = (el.scrollWidth - el.clientWidth) * index / lastStart.value;
  syncColumns();
}

const dialog = ref<HTMLDialogElement | null>(null);
const backdrop = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
const feedback = ref("");
const onlyDiff = ref(false);
/* 加入、移出与清空的结果显示在对比条上方：操作可能来自推荐卡、数据表或对比条，提示不能落在别的章节里。 */
const toast = ref("");
let toastTimer: ReturnType<typeof setTimeout> | undefined;
function notify(message: string) {
  /* 对比窗口或完整权益弹窗打开时，浮动提示在遮罩下方看不见，改写进对应弹窗内的提示行。 */
  if (isCmpModalOpen()) { feedback.value = message; return; }
  if (isPlanDetailsOpen()) { cmpUiState.feedback = message; cmpUiState.seq++; return; }
  toast.value = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = ""; toastTimer = undefined; }, 4000);
}
const labels = ref<Record<string, string>>({});
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const names = computed(() => items.value.map(planTitle).join("、"));
const barText = computed(() => `已选 ${count.value}/${CMP_MAX} 档${count.value === 1 ? '，再选 1 档可对比' : count.value >= CMP_MAX ? '，已满' : ''}${count.value ? '：' + names.value : ''}`);
const lowestPrice = computed(() => lowestComparablePrice(items.value));
const rows = computed(() => {
  void dataRevision.benchmark;
  return comparisonRows(items.value, pickerPaymentQuote);
});
const visibleRows = computed(() => onlyDiff.value ? rows.value.filter(row => row.differs) : rows.value);
watch(count, syncColumns, { flush: "post" });
function flash(id: string, text: string) {
  labels.value[id] = text;
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(() => { delete labels.value[id]; timers.delete(id); }, 1800));
}
function add(reference: string, plan?: string) {
  const selected = findPlanReference(plan == null ? reference : [reference, plan]);
  if (!selected || items.value.some((item) => item.id === selected.id)) return;
  if (count.value >= CMP_MAX) {
    flash("cmpOpenBtn", `最多对比 ${CMP_MAX} 档`);
    notify(`最多对比 ${CMP_MAX} 档，请先移出一档再添加。`); return;
  }
  cmpState.items = [...items.value, selected];
  syncUrl(); feedback.value = "";
  notify(`已加入 ${planTitle(selected)}。当前选择 ${count.value}/${CMP_MAX} 档${count.value === 1 ? '，再选一档即可比较' : ''}。`);
}
async function remove(reference: string, plan?: string) {
  const index = items.value.findIndex((item) => plan == null ? item.id === reference : item.vendor === reference && item.plan === plan);
  if (index < 0) return;
  const removed = items.value[index]!;
  const modalOpen = isCmpModalOpen();
  cmpState.items = items.value.filter((item) => item.id !== removed.id);
  syncUrl(); feedback.value = "";
  notify(`已移出 ${planTitle(removed)}。当前选择 ${count.value}/${CMP_MAX} 档。`);
  if (!modalOpen) return;
  if (count.value < 2) { onlyDiff.value = false; modal.close(); }
  else {
    await nextTick();
    const remaining = dialog.value?.querySelectorAll<HTMLButtonElement>(".cmp-remove");
    if (!focusTableControl(remaining?.[Math.min(index, (remaining?.length || 1) - 1)])) focusTableControl(closeButton.value);
  }
}
function clear() {
  if (!count.value) return;
  const focusInBar = document.activeElement?.closest("#cmpBar");
  cmpState.items = [];
  onlyDiff.value = false;
  syncUrl(); feedback.value = "";
  modal.close();
  if (focusInBar && !focusTableControl(document.getElementById("searchInput")))
    focusTableControl(document.querySelector(".compare-recommended") ?? document.getElementById("pickerBudget"));
  notify("已清空对比选择。");
}
/* 「清空」同步清空选择后再关窗口：打开按钮将随之停用，而 Vue 的 DOM 更新在同步关闭之后；
 * 焦点是否可回到触发控件按新选择数判断，不能落在即将停用的按钮上。 */
const modal = useModalDialog({
  dialog, backdrop, bodyClass: "has-cmp-modal",
  initialFocus: () => closeButton.value,
  fallbackFocus: () => {
    if (count.value >= 2) return document.getElementById("cmpOpenBtn");
    const search = document.getElementById("searchInput");
    if (search && !search.closest("[hidden]")) return search;
    return (count.value > 0 ? document.getElementById("cmpClearBtn") : null) ?? search;
  },
  canReturnFocus: (previous) => previous?.id !== "cmpOpenBtn" || count.value >= 2,
});
function closeModal() { onlyDiff.value = false; modal.close(); }
function finishCloseModal() { onlyDiff.value = false; modal.finishClose(); }
function open() {
  if (count.value < 2) return;
  feedback.value = "";
  modal.open();
  syncColumns();
}
watch(count, (value) => { document.body.classList.toggle("has-compare", value > 0); }, { immediate: true });
const release = registerTableView("compare", { render: () => { feedback.value = ""; }, add, remove, clear, open, close: closeModal, finishClose: finishCloseModal, feedback: (message: string) => { feedback.value = message; }, flash, buttons: ["cmpOpenBtn", "copyCmpMdBtn", "exportCmpCsvBtn"] });
onBeforeUnmount(() => { release(); timers.forEach(clearTimeout); clearTimeout(toastTimer); document.body.classList.remove("has-compare"); });
</script>

<template>
  <Teleport to="body">
    <div id="cmpBar" class="cmp-bar" :class="{ 'is-on': count > 0 }" :hidden="!count">
      <span id="cmpBarText" role="status" aria-live="polite" aria-atomic="true" :title="names">{{ barText }}</span>
      <button id="cmpOpenBtn" type="button" class="chip" :disabled="count < 2" :title="count < 2 ? '至少选择 2 档' : '并排查看已选档'" @click.stop="open">{{ labels.cmpOpenBtn || "对比" }}</button>
      <button id="cmpClearBtn" type="button" class="chip" @click.stop="updateAppState(clear)">清空</button>
    </div>
    <p id="cmpToast" class="toast" role="status" aria-live="polite" aria-atomic="true">{{ toast }}</p>
    <div id="cmpBackdrop" ref="backdrop" class="cmp-fallback-backdrop" hidden aria-hidden="true" @click.stop="closeModal"></div>
    <dialog id="cmpModal" ref="dialog" class="cmp-modal" tabindex="-1" aria-labelledby="cmpModalTitle" @close="finishCloseModal" @cancel.prevent="closeModal" @keydown.stop="modal.keydown" @click.stop="modal.outsideClick">
      <div class="cmp-head"><h3 id="cmpModalTitle">并排对比 <span>{{ count }} 档</span></h3><div class="cmp-head-actions">
        <button id="copyCmpMdBtn" type="button" class="chip" :disabled="count < 2" :title="count < 2 ? '至少选择 2 档后导出对比' : '复制已选方案的完整对比与核价元数据'" @click.stop="copyCmpMarkdown">{{ labels.copyCmpMdBtn || "复制对比 Markdown" }}</button>
        <button id="exportCmpCsvBtn" type="button" class="chip" :disabled="count < 2" :title="count < 2 ? '至少选择 2 档后导出对比' : '下载已选方案的完整对比与核价元数据'" @click.stop="exportCmpCsv">{{ labels.exportCmpCsvBtn || "导出对比 CSV" }}</button>
        <button id="cmpDiffOnlyBtn" type="button" class="chip" :class="{ active: onlyDiff }" :aria-pressed="onlyDiff" :disabled="count < 2" @click.stop="onlyDiff = !onlyDiff">仅看差异行</button>
        <button id="cmpClearInModal" type="button" class="chip" @click.stop="updateAppState(clear)">清空对比</button>
        <button id="cmpCloseBtn" ref="closeButton" type="button" class="chip" @click.stop="closeModal">关闭 <span aria-hidden="true">✕</span></button>
      </div></div>
      <p class="cmp-tip">首行按「怎么选」的付款方式比较月均标价，不含手续费、税费与另计用量。不同模型、窗口和积分规则下的额度不能直接互比。</p>
      <p id="cmpFeedback" class="table-feedback" role="status" aria-live="polite">{{ feedback }}</p>
      <div v-if="count > 2" class="cmp-paging" role="group" aria-label="切换对比列">
        <button class="chip" type="button" aria-controls="cmpTable" :aria-disabled="firstColumn === 0" @click="moveColumn(-1)">← 上一档</button>
        <span role="status">第 {{ firstColumn + 1 }}–{{ firstColumn + 2 }} 档 / 共 {{ count }} 档</span>
        <button class="chip" type="button" aria-controls="cmpTable" :aria-disabled="firstColumn === lastStart" @click="moveColumn(1)">下一档 →</button>
      </div>
      <div ref="viewport" class="table-wrap cmp-wrap" @scroll.passive="syncColumns" tabindex="0" role="region" aria-label="套餐并排对比，可横向滚动"><table id="cmpTable">
        <thead><tr><th scope="col">厂商 · 计划</th><th v-for="plan in items" :key="plan.id" scope="col"><b>{{ plan.vendor }}</b><br>{{ plan.plan }}<div class="cmp-col-actions"><button type="button" class="chip cmp-remove" :data-plan-id="plan.id" :data-vendor="plan.vendor" :data-plan="plan.plan" data-cmp-scope="cmpTable" :aria-label="`移出 ${planTitle(plan)}`" @click.stop="updateAppState(() => { void remove(plan.id); })">移出<span class="cmp-detail-label">对比</span></button>
          <a v-if="serviceRisk(plan)" class="chip cmp-col-link" :href="'./' + serviceRisk(plan)?.path" :aria-label="`查看 ${planTitle(plan)} 风险档案`">风险档案 →</a>
          <a v-else-if="safeLink(plan.url)" class="chip cmp-col-link" :href="safeLink(plan.url)" target="_blank" rel="noopener" :aria-label="`打开 ${planTitle(plan)} 官网`">官网 ↗</a></div></th></tr></thead>
        <tbody>
          <tr v-if="!visibleRows.length"><td :colspan="items.length + 1" class="cmp-no-diff">已选方案在可比较字段上没有差异，可关闭「仅看差异行」查看全部明细。</td></tr>
          <tr v-for="row in visibleRows" :key="row.id" :data-cmp-row="row.id" :class="{ 'cmp-diff-row': row.differs }"><th scope="row">{{ row.label }}<span v-if="row.differs" class="cmp-diff-label">有差异</span></th><td v-for="(plan, index) in items" :key="plan.id" :class="{ 'cmp-best-price': row.id === 'price' && lowestPrice != null && cnyOf(plan, 'M') === lowestPrice }">
          <template v-if="row.id === 'position'"><span class="tag" :class="`tag-${plan.cat}`">{{ CAT_LABEL[plan.cat] || plan.cat }}</span> {{ REGION_LABEL[plan.region] || "" }}<div v-if="planBadges(plan).length" class="badge-row"><PlanBadges :plan="plan" /></div></template>
          <template v-else-if="row.id === 'price'"><PlanPrice :plan="plan" compare /><span v-if="lowestPrice != null && cnyOf(plan, 'M') === lowestPrice" class="cmp-price-label">同周期目录最低价</span></template>
          <PriceCheck v-else-if="row.id === 'check'" :plan="plan" />
          <template v-else-if="row.id === 'payment'">
            <div v-for="(line, i) in row.values[index]!.split(' · ')" :key="i"><MoneyText :text="line" /></div>
          </template>
          <MoneyText v-else :text="row.values[index]!" />
        </td></tr></tbody>
      </table></div>
    </dialog>
  </Teleport>
</template>
