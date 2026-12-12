<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { findPlanReference, isOneTimePlan, isPriceConfirmed, resolvedField } from "@generated/catalog";
import { CAT_LABEL, cnyOf, displayModelName, mainlandAccessText, METRICS_ALL, planBadges, planPriceLabel, planTitle, priceUnit, REGION_LABEL, safeLink } from "@domain/core";
import { planCodingBenchmarks, publicModelDisplayName, publicScoreText } from "@domain/benchmarks";
import { computeMetrics, fmtTok } from "@domain/metrics";
import { annualPaymentText, paymentComparison } from "@domain/picker/payment";
import { pickerPaymentQuote } from "@state/picker";
import MoneyText from "../../components/MoneyText.vue";
import { provenance } from "@domain/provenance";
import { fmtCpm } from "@domain/table-format";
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
const METRICS_BY_PLAN = new Map<string, typeof METRICS_ALL>();
for (const row of METRICS_ALL) {
  const refId = typeof row.ref === "string" ? row.ref : row.ref ? findPlanReference(row.ref)?.id : undefined;
  if (!refId) continue;
  const list = METRICS_BY_PLAN.get(refId) ?? [];
  list.push(row);
  METRICS_BY_PLAN.set(refId, list);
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
const items = computed(() => cmpState.items as Plan[]);
const payments = computed(() => paymentComparison(items.value, pickerPaymentQuote));
const count = computed(() => items.value.length);
const names = computed(() => items.value.map(planTitle).join("、"));
const barText = computed(() => `已选 ${count.value}/${CMP_MAX} 档${count.value === 1 ? '，再选 1 档可对比' : count.value >= CMP_MAX ? '，已满' : ''}${count.value ? '：' + names.value : ''}`);
const lowestPrice = computed(() => {
  const prices = items.value.map((plan) => cnyOf(plan, "M"));
  const sameUnit = new Set(items.value.map(priceUnit)).size === 1 && !items.value.some(isOneTimePlan);
  return sameUnit && items.value.every((plan) => isPriceConfirmed(plan)) && prices.every((price: number | null) => price != null && Number.isFinite(price) && price > 0) && new Set(prices).size > 1 ? Math.min(...prices as number[]) : null;
});
const compareRows = [
  { id: "payment", label: "所选付款方式" }, { id: "position", label: "定位" }, { id: "price", label: "目录价格" }, { id: "annualTotal", label: "年付全年金额" },
  { id: "quota", label: "额度（官方口径）" }, { id: "metrics", label: "参考月额度与每 M 成本" },
  { id: "models", label: "模型" }, { id: "benchmarks", label: "公开编程评测" },
  { id: "tools", label: "支持工具" }, { id: "mainland", label: "中国大陆可用性" },
  { id: "note", label: "备注" }, { id: "check", label: "价格核查" },
] as const;
type CompareRowId = (typeof compareRows)[number]["id"];
function planMetricsSummary(plan: Plan) {
  const rows = METRICS_BY_PLAN.get(plan.id);
  if (!rows?.length) return "暂无公开可折算额度";
  const parts = rows.slice(0, 2).map((row) => {
    const calc = computeMetrics(row);
    if (!calc) return "";
    const prov = provenance(row);
    const mo = calc.moLow == null ? "" : `约 ${fmtTok(calc.moLow)}${calc.moHigh != null && calc.moHigh > calc.moLow ? "–" + fmtTok(calc.moHigh) : ""}/月`;
    const cpm = calc.costPerM != null ? `${fmtCpm(calc.costPerM)}/M` : "";
    const detail = [mo, cpm].filter(Boolean).join(" · ");
    return detail ? `${displayModelName(row.model)}：${detail}（置信${prov.conf}）` : "";
  }).filter(Boolean);
  return parts.length ? parts.join("；") : "暂无公开可折算额度";
}
function planBenchmarksSummary(plan: Plan) {
  void dataRevision.benchmark;
  const hits = planCodingBenchmarks(plan);
  if (!hits.length) return "暂无匹配公开榜单成绩";
  return hits.slice(0, 3).map((hit) => `${hit.protocol.name} #${hit.row.rank}/${hit.protocol.total}（${publicModelDisplayName(hit.row.model)} ${publicScoreText(hit.row.score, hit.protocol.unit)}）`).join("；");
}
/* 定位与价格核查行由模板渲染组件，不参与文字比较。 */
function rowValue(id: CompareRowId, plan: Plan) {
  if (id === "payment") return payments.value[items.value.indexOf(plan)]!;
  if (id === "price") return planPriceLabel(plan) + "|" + (plan.priceY == null ? "" : planPriceLabel(plan, "Y"));
  if (id === "annualTotal") return annualPaymentText(plan);
  if (id === "metrics") return planMetricsSummary(plan);
  if (id === "benchmarks") return planBenchmarksSummary(plan);
  if (id === "mainland") return mainlandAccessText(plan);
  if (id === "position" || id === "check") return "";
  return resolvedField(plan, id) || (id === "note" ? "—" : "");
}
const DIFF_ROW_IDS = new Set<CompareRowId>(["payment", "price", "annualTotal", "quota", "metrics", "models", "benchmarks", "tools", "mainland"]);
function differs(id: CompareRowId) { return DIFF_ROW_IDS.has(id) && count.value > 1 && new Set(items.value.map((plan) => rowValue(id, plan))).size > 1; }
const visibleRows = computed(() => onlyDiff.value ? compareRows.filter((row) => differs(row.id)) : compareRows);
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
  if (focusInBar) focusTableControl(document.getElementById("searchInput"));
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
function open() { if (count.value >= 2) modal.open(); }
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
      <div class="cmp-head"><h3 id="cmpModalTitle">并排对比</h3><div class="cmp-head-actions">
        <button id="copyCmpMdBtn" type="button" class="chip" :disabled="count < 2" :title="count < 2 ? '至少选择 2 档后导出对比' : '复制已选方案的完整对比与核价元数据'" @click.stop="copyCmpMarkdown">{{ labels.copyCmpMdBtn || "复制对比 Markdown" }}</button>
        <button id="exportCmpCsvBtn" type="button" class="chip" :disabled="count < 2" :title="count < 2 ? '至少选择 2 档后导出对比' : '下载已选方案的完整对比与核价元数据'" @click.stop="exportCmpCsv">{{ labels.exportCmpCsvBtn || "导出对比 CSV" }}</button>
        <button id="cmpDiffOnlyBtn" type="button" class="chip" :class="{ active: onlyDiff }" :aria-pressed="onlyDiff" :disabled="count < 2" @click.stop="onlyDiff = !onlyDiff">仅看差异行</button>
        <button id="cmpClearInModal" type="button" class="chip" @click.stop="updateAppState(clear)">清空对比</button>
        <button id="cmpCloseBtn" ref="closeButton" type="button" class="chip" @click.stop="closeModal">关闭 <span aria-hidden="true">✕</span></button>
      </div></div>
      <p class="cmp-tip">首行按「怎么选」的付款方式比较月均标价，不含手续费、税费与另计用量。不同模型、窗口和积分规则下的额度不能直接互比。</p>
      <p id="cmpFeedback" class="table-feedback" role="status" aria-live="polite">{{ feedback }}</p>
      <div class="table-wrap cmp-wrap" tabindex="0" role="region" aria-label="套餐并排对比，可横向滚动"><table id="cmpTable">
        <thead><tr><th scope="col">厂商 · 计划</th><th v-for="plan in items" :key="plan.id" scope="col"><b>{{ plan.vendor }}</b><br>{{ plan.plan }}<div class="cmp-col-actions"><button type="button" class="chip cmp-remove" :data-plan-id="plan.id" :data-vendor="plan.vendor" :data-plan="plan.plan" data-cmp-scope="cmpTable" :aria-label="`移出 ${planTitle(plan)}`" @click.stop="updateAppState(() => { void remove(plan.id); })">移出对比</button><a v-if="safeLink(plan.url)" class="chip cmp-col-link" :href="safeLink(plan.url)" target="_blank" rel="noopener" :aria-label="`打开 ${planTitle(plan)} 官网`">去官网 ↗</a></div></th></tr></thead>
        <tbody>
          <tr v-if="!visibleRows.length"><td :colspan="items.length + 1" class="cmp-no-diff">已选方案在可比较字段上没有差异，可关闭「仅看差异行」查看全部明细。</td></tr>
          <tr v-for="row in visibleRows" :key="row.id" :data-cmp-row="row.id" :class="{ 'cmp-diff-row': differs(row.id) }"><th scope="row">{{ row.label }}<span v-if="differs(row.id)" class="cmp-diff-label">有差异</span></th><td v-for="plan in items" :key="plan.id" :class="{ 'cmp-best-price': row.id === 'price' && lowestPrice != null && cnyOf(plan, 'M') === lowestPrice }">
          <template v-if="row.id === 'position'"><span class="tag" :class="`tag-${plan.cat}`">{{ CAT_LABEL[plan.cat] || plan.cat }}</span> {{ REGION_LABEL[plan.region] || "" }}<div v-if="planBadges(plan).length" class="badge-row"><PlanBadges :plan="plan" /></div></template>
          <template v-else-if="row.id === 'price'"><PlanPrice :plan="plan" compare /><span v-if="lowestPrice != null && cnyOf(plan, 'M') === lowestPrice" class="cmp-price-label">同周期目录最低价</span></template>
          <PriceCheck v-else-if="row.id === 'check'" :plan="plan" />
          <MoneyText v-else :text="rowValue(row.id, plan)" />
        </td></tr></tbody>
      </table></div>
    </dialog>
  </Teleport>
</template>
