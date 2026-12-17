<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { META, RATE_INR_CNY } from "@generated/catalog";
import { fmtCNY, planTitle, RATE, safeLink } from "@domain/core";
import { APP_DEFAULTS, boundedSearch, PERSONAL_DEFAULT_LIMIT, personalState, pickerState, tableState } from "@state/app";
import { chartCache, queuedChartRenders } from "@browser/charts/host";
import { showPlanDetails } from "@app/plan-details";
import { personalChartPrice, personalView, personalViewHooks, renderPersonalChart } from "@browser/charts/personal";
import { updateAppState } from "@browser/url-state";
import { navigateToSection } from "@app/navigation";
import { applyPickerScope } from "@app/picker";
import { renderTable } from "@app/tables";
import { targetValue } from "@browser/dom";
import { excludedList } from "./chart-models";
import ChipRadioGroup from "../../components/ChipRadioGroup.vue";
import PickerScope from "../../components/PickerScope.vue";
import { useChartLifecycle } from "../../composables/chart-lifecycle";
useChartLifecycle("chartPersonal");
const state = personalState;
const categories = [["all", "全部类别"], ["official", "模型官方订阅"], ["tool", "第三方工具订阅"], ["cloud", "云厂商/API 套餐"]] as const;
const regions = [["all", "全部地区"], ["cn", "国内"], ["intl", "国际"]] as const;
const billings = [["M", "月付"], ["Y", "年付（折月）"]] as const;
const searchText = ref(state.q), searchInput = ref<HTMLInputElement | null>(null);
const displayedSearch = ref(state.q);
const model = computed(() => personalView(displayedSearch.value));
const filtering = ref(false);
const lowest = computed(() => model.value.rows[0]);
let timer: ReturnType<typeof setTimeout> | undefined;
function cancelSearch() { clearTimeout(timer); timer = undefined; searchText.value = state.q; displayedSearch.value = state.q; }
watch(() => state.q, (value) => { searchText.value = value; if (timer === undefined) displayedSearch.value = value; });
watch([() => state.cat, () => state.region, () => state.billing, () => state.fromPicker], cancelSearch);
function search(value: string) {
  searchText.value = boundedSearch(value);
  clearTimeout(timer);
  timer = setTimeout(() => { timer = undefined; displayedSearch.value = state.q; }, 150);
  updateAppState(() => { state.q = searchText.value; });
}
function reset() {
  cancelSearch();
  updateAppState(() => { Object.assign(state, APP_DEFAULTS.personal); });
  searchInput.value?.focus();
}
async function draw() {
  if (!chartCache.chartPersonal && !queuedChartRenders.has("chartPersonal")) return;
  await nextTick();
  renderPersonalChart(model.value.shown);
}
watch([model, () => pickerState.billing], draw);
onMounted(() => { personalViewHooks.cancelSearch = cancelSearch; personalViewHooks.hasPendingSearch = () => timer !== undefined; });
onBeforeUnmount(() => { clearTimeout(timer); personalViewHooks.cancelSearch = undefined; personalViewHooks.hasPendingSearch = undefined; });
function change(key: "cat" | "region" | "billing", value: string) { updateAppState(() => { state[key] = value; }); }
function toggleAll() { updateAppState(() => { state.limit = state.limit == null ? PERSONAL_DEFAULT_LIMIT : null; }); }
function showExcluded() {
  updateAppState(() => {
    Object.assign(tableState, { search: displayedSearch.value, cat: state.cat, region: state.region, vendor: "all", fromPicker: false, extra: true });
    if (tableState.sortKey === "selectedMonthly") {
      tableState.sortKey = APP_DEFAULTS.table.sortKey;
      tableState.sortDir = APP_DEFAULTS.table.sortDir;
    }
  }, renderTable);
  navigateToSection("#table");
}
</script>
<template>
  <div class="section-head">
    <h1>个人订阅价格全景</h1>
    <p>按月均价从低到高排列，点价格柱看额度。预付、每 4 周计费和仅续费档见<a href="#table">完整标价表</a>。</p>
  </div>
  <div class="price-browser">
    <div class="controls filter-toolbar">
      <input type="search" id="chartSearch" ref="searchInput" class="search-input" maxlength="200" placeholder="搜索厂商 / 计划 / 模型…" aria-label="搜索个人订阅图表" :value="searchText" @input="search(targetValue($event))">
      <button type="button" class="chip" id="personalResetBtn" @click.stop="reset">清除筛选</button>
      <button type="button" class="chip show-price-filters" aria-controls="priceFilters" :aria-expanded="filtering" @click="filtering = !filtering">
        {{ filtering ? '收起' : '筛选' }}{{ state.cat !== 'all' || state.region !== 'all' || state.billing !== 'M' || state.fromPicker ? ' •' : '' }}
      </button>
      <div id="priceFilters" :class="{ expanded: filtering }">
        <PickerScope name="personal" />
        <div class="filter-dimensions">
          <ChipRadioGroup id="chipCat" show-label label="类别" data-key="cat" :options="categories" :model-value="state.cat" @select="change('cat', $event)" />
          <ChipRadioGroup id="chipRegion" show-label label="地区" data-key="region" :options="regions" :model-value="state.region" @select="change('region', $event)" />
          <ChipRadioGroup id="chipBilling" show-label label="计费周期" data-key="billing" :options="billings" :model-value="state.billing" :disabled="state.fromPicker" :describedby="state.fromPicker ? 'personalScope' : undefined" @select="change('billing', $event)" />
        </div>
      </div>
      <PickerScope name="personal" paragraph v-show="state.fromPicker" />
    </div>
    <div class="chart-card">
      <div v-if="lowest" class="price-preview">
        <span>{{ model.rows.length }} 档 · 月均低至 <strong>{{ fmtCNY(personalChartPrice(lowest)) }}</strong></span>
        <button type="button" class="linkish" @click="showPlanDetails(lowest.id, $event.currentTarget as HTMLElement)">{{ planTitle(lowest) }} →</button>
      </div>
      <div class="legend-inline" id="chartLegend"><span v-for="[id, label] in categories.slice(1)" :key="id"><i :style="{ background: `var(--cat-${id})` }"></i>{{ label }}</span><span><i style="background: var(--cat-relay)"></i>中转站</span></div>
      <div id="chartPersonalEmpty" class="chart-empty" :hidden="model.shown.length > 0" role="status">
        <template v-if="model.risks.length">
          <strong>高风险 · 已移出在售清单</strong> 建议暂停充值和续费。
          <a v-for="risk in model.risks" :key="risk.vendor" :href="'./' + risk.path">{{ risk.vendor }} 风险档案与历史价格 →</a>
        </template>
        <template v-else-if="state.fromPicker && pickerState.budget === '0'">选购预算为「免费」，这张图只画付费月付档。免费档见<a href="#free">免费 Coding 入口</a>。<button type="button" class="linkish" data-apply-picker="personal" @click.stop="applyPickerScope('personal')">取消选购条件</button></template>
        <template v-else>{{ model.annual ? "没有匹配的公开年付套餐；未列年付价的档位已排除。请更换关键词或清除筛选。" : "没有匹配的个人月付套餐。请更换关键词或清除筛选。" }}</template>
      </div>
      <div id="chartPersonal" class="chart" :hidden="!model.shown.length"></div>
    </div>
  </div>
  <p class="chart-note" id="notePersonal">当前筛选：{{ model.rows.length }} 个档位（显示 {{ model.shown.length }}） ｜ 汇率 1 USD ≈ {{ RATE }} CNY，1 INR ≈ {{ Number(RATE_INR_CNY.toFixed(6)) }} CNY（{{ META.rateAsOf }}<template v-if="safeLink(META.rateSource)">，<a :href="safeLink(META.rateSource)" target="_blank" rel="noopener">汇率来源</a></template>） ｜ 红色是中转站，不和官方订阅、工具订阅放在同一类颜色里 ｜ 搜索按空格分词，各词均须匹配；词内忽略大小写与连字符，支持产品别名并展开「同某档」
    <template v-if="model.noFilter && model.rows.length > PERSONAL_DEFAULT_LIMIT"> ｜ <button type="button" id="showAllPersonal" class="linkish" @click.stop="toggleAll">{{ model.shown.length < model.rows.length ? `显示全部 ${model.rows.length} 档` : `收起为 ${PERSONAL_DEFAULT_LIMIT} 档` }}</button></template>
    <template v-if="model.annual"> ｜ 未列公开年付价的档位已排除</template>
    <template v-if="model.shown.length && model.risks.length"><br>
      <a v-for="risk in model.risks" :key="risk.vendor" :href="'./' + risk.path">{{ risk.vendor }} · 高风险，仅查历史 →</a>
    </template>
    <template v-if="model.excludedCount"><br>另有 {{ model.excludedCount }} 档匹配记录：
      <template v-if="model.inTable.length">价格表收录 {{ model.inTable.length }} 档，包括{{ excludedList(model.inTable, model.annual) }}。<button type="button" id="showExcludedInTable" class="linkish" @click.stop="showExcluded">在完整表里看</button>。</template>
      <template v-if="model.free.length"><a href="#free">免费 Coding 入口</a>收录了{{ excludedList(model.free, model.annual) }}。</template>
      <template v-if="model.otherFree.length">免费 Coding 入口未收录{{ excludedList(model.otherFree, model.annual) }}。</template>
      <template v-if="model.quote.length">按量或询价档包括{{ excludedList(model.quote, model.annual) }}。</template>
    </template>
  </p>
  <p class="chart-note">手机上套餐名显示在价格柱上方；点按价格柱查看完整套餐信息，或到<a href="#table">数据表</a>搜索并勾选对比。</p>
</template>
