<script setup lang="ts">
import { computed, ref } from "vue";
import { displayModelName, planTitle } from "@domain/core";
import { fmtTok } from "@domain/metrics";
import { fmtCalcCNY } from "@domain/workload";
import { calcState } from "@state/app";
import { priceLine } from "@state/picker";
import { usageCoverageRows } from "@app/calculator";
import { showPlanDetails } from "@app/plan-details";
import CompareButton from "../../components/CompareButton.vue";
const props = defineProps<{ monthlyM: number }>();
const expanded = ref(false);
const rows = computed(() => usageCoverageRows(props.monthlyM));
const visibleRows = computed(() => expanded.value ? rows.value : rows.value.slice(0, 5));
const basis = computed(() => `Credits 月池按当前输入 ${calcState.input}%、缓存 ${calcState.cache}% 和该模型的官方单价折算；其他额度标为页面基准参考，仍按 80% 输入、95% 缓存，只作量级对照。`);
function saving(api: number | null, quote: number) {
  return api == null ? "—" : api > quote
    ? `约 ${fmtCalcCNY(api)}，订阅每月省约 ${fmtCalcCNY(api - quote)}`
    : `约 ${fmtCalcCNY(api)}，按量更省`;
}
function showDetails(id: string, event: MouseEvent) {
  showPlanDetails(id, event.currentTarget as HTMLElement);
}
</script>
<template>
  <div class="usage-coverage">
    <h3>套餐额度对照<template v-if="rows.length">（{{ rows.length }} 档<template v-if="rows.length > 5 && !expanded">，列前 5</template>）</template></h3>
    <p v-if="!rows.length">按当前地区与工具，没有套餐的月额度折算或基准参考下限不低于约 {{ fmtTok(monthlyM) }} tokens/月。可以减少用量假设，或按上方 API 按量费用估算。{{ basis }}</p>
    <template v-else>
      <div class="table-wrap" tabindex="0" role="region" aria-label="套餐额度对照，可横向滚动"><table class="mini-table usage-coverage-table">
        <caption class="sr-only">月额度折算或基准参考下限不低于约 {{ fmtTok(monthlyM) }} tokens/月的套餐</caption>
        <thead><tr><th scope="col">套餐</th><th scope="col">模型</th><th scope="col">所选付款月均</th><th scope="col">月额度折算 / 基准参考</th><th scope="col">同模型按量</th><th scope="col">订阅回本点</th></tr></thead>
        <tbody><tr v-for="row in visibleRows" :key="row.p.id">
          <th scope="row" data-label="套餐">{{ planTitle(row.p) }}<div class="usage-coverage-actions"><button type="button" class="linkish" :data-view-plan="row.p.id" :aria-label="`查看 ${planTitle(row.p)} 完整权益`" @click.stop="showDetails(row.p.id, $event)">完整权益</button><CompareButton :plan="row.p" scope="usageCoverage" /></div></th><td data-label="模型">{{ displayModelName(row.m.model) }}</td><td data-label="所选付款月均">{{ priceLine(row.p) }}</td><td data-label="月额度折算 / 基准参考">{{ fmtTok(row.c.moLow) }}（置信{{ row.conf }}）<br>{{ row.quotaBasis === "workload" ? "按当前比例折算" : "页面基准参考下限" }}</td><td data-label="同模型按量">{{ saving(row.apiMonthlyCNY, row.quote.monthlyCNY) }}</td><td data-label="订阅回本点">{{ row.breakEvenM == null ? "—" : `超过约 ${fmtTok(row.breakEvenM)} tokens/月` }}</td>
        </tr></tbody>
      </table></div>
      <button v-if="rows.length > 5" id="usageCoverageToggle" type="button" class="chip usage-coverage-toggle" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? "收起至前 5 档" : `展开全部 ${rows.length} 档` }}</button>
      <p class="maintenance-meta">沿用帮我选的地区、工具和付款方式；只统计套餐明确包含模型的官方或中置信折算额度，第三方、请求次数估算和模拟对照不列入。不同模型的 token 不等价，参考额度不保证可用量。「订阅回本点」指同模型按量费用追平月费所需的用量。{{ basis }}</p>
    </template>
  </div>
</template>
