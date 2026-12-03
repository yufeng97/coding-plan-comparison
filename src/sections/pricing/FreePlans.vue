<script setup lang="ts">
import { computed, ref } from "vue";
import { isFreeCodingEntry, META, PLANS, priceCheckOf, resolvedField } from "@generated/catalog";
import { freeKind, planBadges, planPriceLabel, planSearchBlob, planTitle, REGION_LABEL, safeLink, searchMatcher, trunc } from "@domain/core";
import { boundedSearch } from "@state/app";
import { freeState } from "@state/charts";
import { targetValue } from "@browser/dom";
import { showPlanDetails } from "@app/plan-details";
import ChipRadioGroup from "../../components/ChipRadioGroup.vue";
import CompareButton from "../../components/CompareButton.vue";
import PlanBadges from "../../components/PlanBadges.vue";
import WatchButton from "../../components/WatchButton.vue";
const state = freeState;
const search = ref<HTMLInputElement | null>(null);
function resetFilters() {
  Object.assign(state, { region: "all", kind: "all", q: "" });
  search.value?.focus();
}
const regions = [["all", "全部地区"], ["cn", "国内"], ["intl", "国际"]] as const;
const kinds = [["all", "全部类型"], ["included", "含免费推理"], ["byok", "平台免费，推理另计"]] as const;
const all = computed(() => PLANS.filter(isFreeCodingEntry));
const rows = computed(() => {
  const matches = searchMatcher(state.q);
  return all.value.filter((p) => (state.region === "all" || p.region === state.region)
    && (state.kind === "all" || freeKind(p) === state.kind)
    && (!matches || matches(planSearchBlob(p))));
});
function showDetails(id: string, event: MouseEvent) {
  showPlanDetails(id, event.currentTarget as HTMLElement);
}
</script>
<template>
  <div class="controls filter-toolbar">
    <input ref="search" type="search" class="search-input free-search" id="freeSearch" aria-label="搜索免费入口" placeholder="搜索厂商 / 模型 / 工具…" :value="state.q" @input="state.q = boundedSearch(targetValue($event))">
    <span class="table-count" id="freeCount" role="status" aria-live="polite">显示 {{ rows.length }} / {{ all.length }} 个免费入口</span>
    <div class="filter-dimensions">
      <ChipRadioGroup id="chipFreeRegion" show-label label="免费入口地区" data-key="free-region" :options="regions" :model-value="state.region" @select="state.region = $event" />
      <ChipRadioGroup id="chipFreeKind" show-label label="免费类型" data-key="free-kind" :options="kinds" :model-value="state.kind" @select="state.kind = $event" />
    </div>
  </div>
  <div class="free-grid" id="freeGrid">
    <p v-if="!rows.length" class="chart-empty">没有符合条件的免费入口。<button type="button" class="chip" @click="resetFilters">清除筛选，查看全部</button></p>
    <div v-for="plan in rows" :key="plan.id" class="free-card">
      <div class="fc-head"><span class="fc-vendor">{{ plan.vendor }}</span><span class="fc-region">{{ REGION_LABEL[plan.region] || "" }}</span></div>
      <div class="fc-plan">{{ plan.plan }}</div><div class="fc-cost">{{ planPriceLabel(plan) }}</div>
      <div v-if="planBadges(plan).length" class="badge-row fc-badges"><PlanBadges :plan="plan" /></div>
      <div class="fc-quota"><b>✓</b> {{ resolvedField(plan, "quota") }}</div>
      <div class="fc-tools">支持：{{ trunc(resolvedField(plan, "tools"), 100) }}</div>
      <div class="fc-actions">
        <button type="button" class="chip" :data-view-plan="plan.id" :aria-label="`查看 ${planTitle(plan)} 完整权益`" @click.stop="showDetails(plan.id, $event)">完整权益</button>
        <CompareButton :plan="plan" scope="freeGrid" />
        <WatchButton :plan="plan" />
      </div>
      <div class="fc-footer"><a v-if="safeLink(plan.url)" class="fc-link" :href="safeLink(plan.url)" target="_blank" rel="noopener">官网来源 ↗</a><small class="checked-date">{{ priceCheckOf(plan)?.checkedAt ? `核查 ${priceCheckOf(plan)!.checkedAt}` : `数据截至 ${META.updated}` }}</small></div>
    </div>
  </div>
</template>
