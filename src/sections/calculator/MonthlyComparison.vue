<script setup lang="ts">
import { computed } from "vue";
import { priceCheckOf } from "@generated/catalog";
import { safeLink } from "@domain/core";
import { fmtTok } from "@domain/metrics";
import { checkIsStale } from "@domain/table-format";
import { fmtCalcCNY, matchesWorkloadPreset, WORKLOAD_OPTIONS, type WorkloadState } from "@domain/workload";
import { calcUiState } from "@state/app";
import { renderCostCalculator, setWorkloadPreset, workloadComparison } from "@app/calculator";
import MoneyText from "../../components/MoneyText.vue";

const props = defineProps<{ state: WorkloadState; interactive?: boolean }>();
const comparison = computed(() => workloadComparison(props.state));
const bill = computed(() => comparison.value && "api" in comparison.value ? comparison.value : null);
const checked = computed(() => bill.value && priceCheckOf(bill.value.source, "api")?.checkedAt);
const rows = computed(() => {
  if (!bill.value) return [];
  const { api, subscription } = bill.value;
  const max = Math.max(api, subscription);
  return [
    { label: "按量 API", price: api, width: api / max * 100 },
    { label: "首选月均", price: subscription, width: subscription / max * 100 },
  ];
});
</script>

<template>
  <div v-if="bill" class="monthly-comparison">
    <h3 class="bill-title" role="status"><MoneyText :text="bill.title" /></h3>
    <div class="bill-context">{{ bill.model }} · {{ bill.usage }} {{ fmtTok(bill.monthlyM) }} tokens/月</div>
    <div v-if="interactive && (!calcUiState.usage || calcUiState.usage === 'example')" class="bill-presets" role="group" aria-label="试算每月用量">
      <button v-for="[id, label] in WORKLOAD_OPTIONS" :key="id" class="chip" type="button"
        :aria-pressed="matchesWorkloadPreset(state, id)" @click="setWorkloadPreset(id); renderCostCalculator()">{{ label }}</button>
    </div>
    <div class="bill-chart">
      <div v-for="row in rows" :key="row.label" class="bill-row">
        {{ row.label }}
        <span class="bill-track" aria-hidden="true"><span :style="{ width: row.width + '%' }"></span></span>
        <strong>{{ fmtCalcCNY(row.price) }}</strong>
      </div>
    </div>
    <div class="bill-basis">{{ state.requests }} 次/天 × {{ Number(state.tokens).toLocaleString('zh-CN') }} tokens × {{ state.days }} 天 · {{ bill.basis }}</div>
    <div class="bill-limit">
      <strong v-if="bill.crossover">{{ bill.crossover }}</strong>
      {{ bill.noCache }}{{ bill.limit }}
    </div>
    <div class="bill-basis bill-source">仅比标价，不含工具与附加费 ·
      <a v-if="safeLink(bill.source.url)" :href="safeLink(bill.source.url)" target="_blank" rel="noopener">{{ bill.source.vendor }} API 核价 {{ checked || '未核实' }} ↗</a>
      <span v-else>{{ bill.source.vendor }} API 核价 {{ checked || '未核实' }}</span>
      <span v-if="checkIsStale(checked)" class="is-stale"> · 待复查</span>
    </div>
  </div>
  <p v-else-if="comparison?.unavailable" class="bill-limit" role="status">{{ comparison.unavailable }}</p>
</template>
