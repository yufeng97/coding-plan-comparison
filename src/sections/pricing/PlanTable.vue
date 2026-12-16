<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, toRefs, watch } from "vue";
import { SERVICE_RISKS } from "@generated/catalog";
import { RISK_GROUP, CAT_LABEL, REGION_LABEL, planTitle, tableVendors } from "@domain/core";
import { APP_DEFAULTS, boundedSearch, cmpState, pickerState, tableState } from "@state/app";
import { focusTableControl, revealAndFocusTableControl } from "@browser/interaction";
import { updateAppState, URL_VALID } from "@browser/url-state";
import { applyPickerScope, pickerScopeText } from "@app/picker";
import { showPlanDetails } from "@app/plan-details";
import { copyTableMarkdown, exportTableCsv, PLAN_TABLE_COLUMNS, registerTableView, tableResults } from "@app/tables";
import { targetValue } from "@browser/dom";
import CompareButton from "../../components/CompareButton.vue";
import PlanBadges from "../../components/PlanBadges.vue";
import PlanPrice from "../../components/PlanPrice.vue";
import PriceCheck from "../../components/PriceCheck.vue";
import SortHeader from "../../components/SortHeader.vue";
import WatchButton from "../../components/WatchButton.vue";
import { useResponsivePageSize } from "../../composables/page-size";

const state = tableState;
const searchInput = ref<HTMLInputElement | null>(null);
const displayedSearch = ref(state.search);
const pageSize = useResponsivePageSize();
const visibleLimit = ref(pageSize.value);
const showColumns = ref(false);
const filtersOpen = ref(false);
const feedback = ref("");
const revision = ref(0);
const labels = ref<Record<string, string>>({});
const flashTimers = new Map<string, ReturnType<typeof setTimeout>>();
let searchTimer: ReturnType<typeof setTimeout> | undefined;
const columns = PLAN_TABLE_COLUMNS;
const categoryLabels: Record<string, string> = CAT_LABEL;
const regionLabels: Record<string, string> = REGION_LABEL;
/* 控件和网址立即采用新关键词，表格只订阅已生效的关键词。其他筛选仍与共享状态同步。 */
const displayState = reactive({ ...toRefs(state), search: displayedSearch });
const result = computed(() => { revision.value; return tableResults(displayState); });
const rows = computed(() => result.value.rows);
const visibleRows = computed(() => rows.value.slice(0, visibleLimit.value));
const hiddenExtra = computed(() => result.value.hiddenExtra);
const searchPending = computed(() => displayedSearch.value !== state.search);
const countText = computed(() => searchPending.value ? "正在筛选…" : `已显示 ${visibleRows.value.length} / ${rows.value.length} 条匹配记录 · 共 ${result.value.total} 档${hiddenExtra.value ? ` · 另有 ${hiddenExtra.value} 档中转站或待核价格未显示` : ""}`);
const isDefault = computed(() => !state.fromPicker && !state.extra && !state.search && state.cat === "all" && state.region === "all" && state.vendor === "all" && state.sortKey === "priceM" && state.sortDir === 1);
const freePickerBudget = computed(() => pickerState.budget === "0");
const selectedFilters = computed(() => [
  state.cat !== "all" && categoryLabels[state.cat],
  state.region !== "all" && regionLabels[state.region],
  state.vendor !== "all" && state.vendor,
  state.extra && "含中转与待核价",
  state.fromPicker && "已应用选购条件",
].filter(Boolean));
const filterText = computed(() => [displayedSearch.value.trim() && `关键词「${displayedSearch.value.trim()}」`, ...selectedFilters.value].filter(Boolean).join(" · ") || "当前筛选");
const vendors = tableVendors();
const scopeText = computed(() => state.fromPicker
  ? `已应用选购条件：${pickerScopeText()}。保留目录月付/年付价，并另标选购口径；可按所选支付月均排序。继续叠加本区筛选。`
  : "尚未应用选购条件（预算、地区、工具和付款方式）。");
const priceSort = computed(() => `${state.sortKey}:${state.sortDir}`);
const ROW_CONTROLS = "a[href], button, input, select, textarea, summary, [tabindex]";

/* 在组件更新前捕获焦点；此时更新任务已入队，nextTick 才能等到行节点真正更新。 */
watch(() => JSON.stringify([displayState, pageSize.value, state.fromPicker ? pickerState : null]), () => {
  const active = document.activeElement as HTMLElement | null;
  const focusedRow = active?.closest<HTMLTableRowElement>("#tableBody tr[data-plan-id]");
  const focusedId = focusedRow?.dataset.planId;
  const focusedCell = active?.closest<HTMLTableCellElement>("td[data-column]");
  const column = focusedCell?.dataset.column;
  const controlIndex = active && focusedCell ? Array.from(focusedCell.querySelectorAll<HTMLElement>(ROW_CONTROLS)).indexOf(active) : -1;
  visibleLimit.value = pageSize.value;
  if (focusedId) {
    const index = rows.value.findIndex((plan) => plan.id === focusedId);
    if (index >= visibleLimit.value) visibleLimit.value = Math.ceil((index + 1) / pageSize.value) * pageSize.value;
    void nextTick(() => {
      const current = document.activeElement;
      if (current === active || current && current !== document.body && current.isConnected !== false) return;
      const row = Array.from(document.querySelectorAll<HTMLTableRowElement>("#tableBody tr[data-plan-id]")).find((item) => item.dataset.planId === focusedId);
      const cell = row && Array.from(row.querySelectorAll<HTMLTableCellElement>("td[data-column]")).find((item) => item.dataset.column === column);
      const replacement = active?.isConnected ? active : active === focusedRow ? row : cell?.querySelectorAll<HTMLElement>(ROW_CONTROLS)[controlIndex];
      if (replacement === row && row) row.tabIndex = -1;
      if (!focusTableControl(replacement)) focusTableControl(searchInput.value);
    });
  }
  feedback.value = "";
}, { flush: "pre" });
watch(() => state.search, (value) => { if (searchTimer === undefined) displayedSearch.value = value; });
watch(() => state.fromPicker, (applied) => {
  if (!applied && state.sortKey === "selectedMonthly") { state.sortKey = "priceM"; state.sortDir = 1; }
}, { immediate: true });

function change(action: () => void) { updateAppState(action); }
function onSearch(value: string) {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { searchTimer = undefined; displayedSearch.value = state.search; }, 150);
  change(() => { state.search = boundedSearch(value); });
}
function cancelSearch() {
  clearTimeout(searchTimer); searchTimer = undefined;
  displayedSearch.value = state.search;
}
function reset() {
  Object.assign(state, APP_DEFAULTS.table);
  cancelSearch();
  focusTableControl(searchInput.value);
}
function sort(key: string, firstDirection = 1) {
  change(() => { state.sortDir = state.sortKey === key ? -state.sortDir : firstDirection; state.sortKey = key; });
}
function choosePriceSort(value: string) {
  const [key, direction] = value.split(":");
  if (!key || !URL_VALID.tsortKeys.has(key) || key === "selectedMonthly" && !state.fromPicker) return;
  change(() => { state.sortKey = key; state.sortDir = direction === "-1" ? -1 : 1; });
}
/* 显示下一批；all 为真时一次展开剩余全部（手机每批 5 条也不必反复点按）。焦点落在新显示的第一条。 */
async function more(all = false) {
  const previous = visibleRows.value.length;
  visibleLimit.value = all ? Math.max(rows.value.length, visibleLimit.value) : visibleLimit.value + pageSize.value;
  await nextTick();
  const first = document.querySelectorAll<HTMLButtonElement>("#tableBody .cmp-add")[previous];
  if (revealAndFocusTableControl(first)) return;
  const row = document.querySelectorAll<HTMLElement>("#tableBody tr")[previous];
  if (row) { row.tabIndex = -1; if (revealAndFocusTableControl(row)) return; }
  if (!focusTableControl(document.getElementById("tableMoreBtn"))) focusTableControl(searchInput.value);
}
function reveal(planId: string) {
  const index = rows.value.findIndex((plan) => plan.id === planId);
  if (index < 0) return false;
  if (index >= visibleLimit.value) visibleLimit.value = Math.ceil((index + 1) / pageSize.value) * pageSize.value;
  return true;
}
function flash(id: string, label: string) {
  labels.value[id] = label;
  clearTimeout(flashTimers.get(id));
  flashTimers.set(id, setTimeout(() => { delete labels.value[id]; flashTimers.delete(id); }, 1800));
}
const release = registerTableView("plan", { render: () => { cancelSearch(); revision.value++; }, cancelSearch, hasPendingSearch: () => searchTimer !== undefined, reveal, feedback: (message: string) => { feedback.value = message; }, flash, buttons: ["exportCsvBtn", "copyMdBtn"] });
onBeforeUnmount(() => { release(); clearTimeout(searchTimer); flashTimers.forEach(clearTimeout); });
</script>

<template>
  <!-- 工具栏按「筛选 / 排序与显示 / 导出」成组换行；记录数单独一行。 -->
  <div class="controls controls-table" :class="{ 'filters-open': filtersOpen }">
    <div class="control-group control-filters" role="group" aria-label="筛选数据表">
      <div class="table-filter-fields">
        <label for="searchInput"><span class="filter-caption">关键词</span>
          <input id="searchInput" ref="searchInput" type="search" class="search-input" maxlength="200" placeholder="搜索厂商 / 计划 / 模型…" aria-label="搜索数据表" :value="state.search" @input.stop="onSearch(targetValue($event))">
        </label>
        <button type="button" class="chip table-filter-toggle" :class="{ active: filtersOpen || selectedFilters.length > 0 }"
          :aria-expanded="filtersOpen" aria-controls="selectCat selectRegion selectVendor tableExtraToggle tableApplyPicker tableResetBtn"
          @click="filtersOpen = !filtersOpen">{{ filtersOpen ? "收起筛选" : "筛选" }}<span v-if="selectedFilters.length"> ({{ selectedFilters.length }})</span></button>
        <label for="selectCat"><span class="filter-caption">类别</span>
          <select id="selectCat" class="select" aria-label="按类别筛选数据表" :value="state.cat" @change.stop="change(() => { state.cat = targetValue($event); })">
            <option value="all">全部类别</option><option v-for="(label, category) in CAT_LABEL" :key="category" :value="category">{{ label }}</option>
          </select>
        </label>
        <label for="selectRegion"><span class="filter-caption">地区</span>
          <select id="selectRegion" class="select" aria-label="按地区筛选数据表" :value="state.region" @change.stop="change(() => { state.region = targetValue($event); })"><option value="all">全部地区</option><option value="cn">国内</option><option value="intl">国际</option></select>
        </label>
        <label for="selectVendor"><span class="filter-caption">厂商</span>
          <select id="selectVendor" class="select" aria-label="按厂商筛选数据表" :value="state.vendor" @change.stop="change(() => { state.vendor = targetValue($event); })"><option value="all">全部厂商</option><option v-for="vendor in vendors" :key="vendor" :value="vendor">{{ vendor }}</option>
            <optgroup v-if="SERVICE_RISKS.length" :label="RISK_GROUP">
              <option v-for="risk in SERVICE_RISKS" :key="risk.vendor" :value="risk.vendor">{{ risk.vendor }} · 仅查历史</option>
            </optgroup>
          </select>
        </label>
      </div>
      <button id="tableExtraToggle" type="button" class="chip" :class="{ active: state.extra }" :aria-pressed="state.extra" :title="state.extra ? '隐藏中转站和价格待核实的历史记录' : `显示中转站和价格待核实的历史记录${hiddenExtra ? `（当前筛选下 ${hiddenExtra} 档）` : ''}`" @click.stop="change(() => { state.extra = !state.extra; })">含中转与待核价</button>
      <button id="tableApplyPicker" type="button" class="chip" data-apply-picker="table" :class="{ active: state.fromPicker }" :aria-pressed="state.fromPicker" :disabled="freePickerBudget && !state.fromPicker" :title="freePickerBudget && !state.fromPicker ? '选购预算为「免费」：这里只列付费档，免费档见「免费 Coding 入口」' : ''" @click.stop="applyPickerScope('table')">{{ state.fromPicker ? "取消选购条件" : "应用当前选购条件" }}</button>
      <button id="tableResetBtn" type="button" class="chip" :disabled="isDefault" @click.stop="change(reset)">清除筛选</button>
    </div>
    <div v-if="selectedFilters.length" class="table-filter-summary">
      <span>{{ selectedFilters.join(" · ") }}</span>
      <button type="button" class="linkish" @click.stop="change(reset)">清除筛选</button>
    </div>
    <div class="control-group" role="group" aria-label="排序与显示">
      <select id="tablePriceSort" class="select" aria-label="价格表排序口径与方向" :value="priceSort" @change.stop="choosePriceSort(targetValue($event))">
      <option value="priceM:1">周期标价从低到高</option><option value="priceM:-1">周期标价从高到低</option><option value="priceY:1">年付折月从低到高</option><option value="priceY:-1">年付折月从高到低</option><option value="selectedMonthly:1" :disabled="!state.fromPicker">所选月均价从低到高</option><option value="selectedMonthly:-1" :disabled="!state.fromPicker">所选月均价从高到低</option>
      </select>
      <button id="tableColsToggle" type="button" class="chip" :class="{ active: showColumns }" :aria-expanded="showColumns" aria-controls="planTable" :title="showColumns ? '隐藏模型、支持工具和备注列' : '显示模型、支持工具和备注列'" @click.stop="showColumns = !showColumns">{{ showColumns ? "收起详细列" : "展开详细列" }}</button>
    </div>
    <div class="control-group" role="group" aria-label="导出当前结果">
      <button id="copyMdBtn" type="button" class="chip" :disabled="searchPending || !rows.length" :title="rows.length ? '复制当前筛选结果为 Markdown 表格' : '没有可导出的结果，请先调整筛选'" @click.stop="copyTableMarkdown(rows)">{{ labels.copyMdBtn || "复制 Markdown" }}</button>
      <button id="exportCsvBtn" type="button" class="chip" :disabled="searchPending || !rows.length" :title="rows.length ? '下载当前筛选结果为 CSV（UTF-8）' : '没有可导出的结果，请先调整筛选'" @click.stop="exportTableCsv(rows)">{{ labels.exportCsvBtn || "导出 CSV" }}</button>
    </div>
    <span id="tableCount" class="table-count" role="status" aria-live="polite" aria-atomic="true">{{ countText }}</span>
  </div>
  <p id="tableScope" class="maintenance-meta" :class="{ 'scope-inactive': !state.fromPicker && !filtersOpen }">{{ scopeText }}</p>
  <p id="tableFeedback" class="table-feedback" role="status" aria-live="polite">{{ feedback }}</p>
  <div class="table-wrap" tabindex="0" role="region" aria-label="计划数据表，可横向滚动">
    <table id="planTable" role="table" :class="{ 'is-empty': !rows.length, 'show-all-cols': showColumns }">
      <caption class="sr-only">公开标价记录、额度、模型与核价来源</caption>
      <thead><tr>
        <template v-for="column in columns" :key="column.id">
          <SortHeader v-if="column.id === 'priceM' || column.id === 'priceY'" :label="column.label" :sort-key="column.id" :current-key="state.sortKey" :direction="state.sortDir" @sort="sort" />
          <th v-else scope="col" :class="column.cls?.includes('col-opt') ? 'col-opt' : undefined">{{ column.label }}</th>
        </template>
      </tr></thead>
      <tbody id="tableBody">
        <tr v-for="plan in visibleRows" :key="plan.id" :data-plan-id="plan.id">
          <td v-for="column in columns" :key="column.id" :data-column="column.id" :data-label="column.label" :class="column.tdClass ? column.tdClass(plan) : column.cls">
            <template v-if="column.id === 'plan'">
              <button type="button" class="plan-name linkish" aria-haspopup="dialog" :aria-label="`查看 ${planTitle(plan)} 完整权益`" @click.stop="showPlanDetails(plan.id, $event.currentTarget as HTMLElement)">{{ plan.plan }}</button>
              <div class="badge-row"><PlanBadges :plan="plan" /></div>
              <CompareButton :plan="plan" /><WatchButton :plan="plan" />
            </template>
            <span v-else-if="column.id === 'cat'" class="tag" :class="`tag-${plan.cat}`">{{ CAT_LABEL[plan.cat] || plan.cat }}</span>
            <PlanPrice v-else-if="column.id === 'priceM'" :plan="plan" :selected="state.fromPicker" />
            <PlanPrice v-else-if="column.id === 'priceY'" :plan="plan" annual />
            <PriceCheck v-else-if="column.id === 'url'" :plan="plan" />
            <template v-else>{{ column.value(plan) || (column.id === "note" ? "—" : "") }}</template>
          </td>
        </tr>
        <tr v-if="!rows.length"><td :colspan="columns.length" class="table-empty">
          <template v-if="result.risks.length">
            <b>{{ RISK_GROUP }}</b>
            <p>已移出在售清单，建议暂停充值和续费。停运情况尚未证实。</p>
            <p v-for="risk in result.risks" :key="risk.vendor"><a :href="'./' + risk.path">{{ risk.vendor }} 风险档案与历史价格 →</a></p>
            <button type="button" class="chip" data-reset-table @click.stop="change(reset)">清除筛选</button>
          </template>
          <template v-else-if="state.fromPicker && freePickerBudget"><b>选购预算为「免费」，公开标价表不含免费档</b><p>免费档在<a href="#free">免费 Coding 入口</a>；取消选购条件可查看全部标价记录。</p><button type="button" class="chip" data-apply-picker="table" @click.stop="applyPickerScope('table')">取消选购条件</button></template>
          <template v-else><b>没有匹配的公开标价记录</b><p>{{ filterText }}没有结果{{ hiddenExtra ? `，另有 ${hiddenExtra} 档中转站或待核价格未显示` : "" }}。可以{{ state.fromPicker ? "调整「帮我选」条件、" : "" }}调整关键词或清除筛选。{{ cmpState.items.length ? "已选的对比方案仍保留。" : "" }}</p><button v-if="hiddenExtra" type="button" class="chip" data-table-extra @click.stop="change(() => { state.extra = true; })">显示中转站与待核价格</button> <button id="tableEmptyResetBtn" type="button" class="chip" data-reset-table @click.stop="change(reset)">清除筛选</button></template>
        </td></tr>
      </tbody>
    </table>
  </div>
  <div class="table-more-actions">
    <button id="tableMoreBtn" type="button" class="chip" :hidden="visibleRows.length >= rows.length" aria-controls="tableBody" @click.stop="more()">显示更多记录（还有 {{ rows.length - visibleRows.length }} 条）</button>
    <button id="tableAllBtn" type="button" class="chip" :hidden="rows.length - visibleRows.length <= pageSize" aria-controls="tableBody" @click.stop="more(true)">显示全部 {{ rows.length }} 条</button>
  </div>
  <aside v-if="SERVICE_RISKS.length && (rows.length || !result.risks.length)" class="maintenance-plan-actions" :aria-label="RISK_GROUP">
    <strong>{{ RISK_GROUP }}</strong>
    <a v-for="risk in SERVICE_RISKS" :key="risk.vendor" :href="'./' + risk.path">{{ risk.vendor }} 风险档案与历史价格 →</a>
  </aside>
</template>
