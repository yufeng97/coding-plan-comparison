<script setup lang="ts">
import "../../styles/features/coverage.css";
import { computed, ref, watch } from "vue";
import { displayModelName, planTitle } from "@domain/core";
import { fmtTok } from "@domain/metrics";
import { breakEvenTokens, fmtCalcCNY, type WorkloadResult, type WorkloadState } from "@domain/workload";
import { priceLine } from "@state/picker";
import MoneyText from "../../components/MoneyText.vue";
import { coverageForQuote, usageReferenceRows } from "@app/calculator";
import { showPlanDetails } from "@app/plan-details";
import CompareButton from "../../components/CompareButton.vue";
const props = defineProps<{ result: WorkloadResult; state: WorkloadState; model: string }>();
const expanded = ref(false);
const onlySame = ref(false);
const monthlyM = computed(() => props.result.monthlyM);
const split = computed(() => coverageForQuote(props.model, props.result, props.state));
const rows = computed(() => onlySame.value ? split.value.same : [...split.value.same, ...split.value.others]);
const refRows = computed(() => usageReferenceRows(monthlyM.value, props.state));
watch([onlySame, () => props.model], () => { expanded.value = false; });
const visibleRows = computed(() => expanded.value ? rows.value : rows.value.slice(0, 5));
const basis = computed(() => `Credits 月池按当前输入 ${props.state.input}%、缓存 ${props.state.cache}% 和官方扣减系数或积分面值与单价重算。仅核对月总量，仍可能触发 5 小时或每周限流。`);
function saving(api: number | null, quote: number) {
  if (api == null) return "—";
  const difference = api - quote;
  const comparison = Math.abs(difference) < 0.005 ? "两者月费相当"
    : `${difference > 0 ? "订阅" : "按量"}每月省约 ${fmtCalcCNY(Math.abs(difference))}`;
  return `约 ${fmtCalcCNY(api)}，${comparison}`;
}
function showDetails(id: string, event: MouseEvent) {
  showPlanDetails(id, event.currentTarget as HTMLElement);
}
</script>
<template>
  <div class="usage-coverage">
    <h3>套餐额度对照 · 同型号 {{ split.same.length }} 档 · 其他型号 {{ split.others.length }} 档</h3>
    <button class="chip" type="button" :aria-pressed="onlySame" :class="{ active: onlySame }" @click="onlySame = !onlySame">只看 {{ displayModelName(model) }}</button>
    <p v-if="!rows.length">按当前地区、工具与付款方式，没有找到{{ onlySame ? displayModelName(model) + " 的" : "" }}参考月额度能覆盖 {{ fmtTok(monthlyM) }} tokens 的套餐。可查看上方 API 月费，或<a href="#quick">调整选购条件</a>。{{ basis }}</p>
    <template v-else>
      <div class="table-wrap" tabindex="0" role="region" aria-label="套餐额度对照，可横向滚动"><table class="mini-table usage-coverage-table">
        <caption class="sr-only">月额度折算或基准参考下限不低于约 {{ fmtTok(monthlyM) }} tokens/月的套餐</caption>
        <thead><tr><th scope="col">套餐</th><th scope="col">模型</th><th scope="col">所选付款月均</th><th scope="col">月额度折算 / 基准参考</th><th scope="col">同模型按量</th><th scope="col">订阅回本点</th></tr></thead>
        <tbody><tr v-for="(row, index) in visibleRows" :key="row.p.id">
          <th scope="row" data-label="套餐">{{ planTitle(row.p) }}<div class="usage-coverage-actions"><button type="button" class="linkish" :data-view-plan="row.p.id" :aria-label="`查看 ${planTitle(row.p)} 完整权益`" @click.stop="showDetails(row.p.id, $event)">完整权益</button><CompareButton :plan="row.p" scope="usageCoverage" /></div></th><td data-label="模型">{{ displayModelName(row.m.model) }}<br><strong v-if="index < split.same.length" class="text-green">当前型号</strong><span v-else>其他型号</span></td><td data-label="所选付款月均"><MoneyText :text="priceLine(row.p)" /></td><td data-label="月额度折算 / 基准参考">{{ fmtTok(row.c.moLow) }}（置信{{ row.conf }}）<br>{{ row.quotaBasis === "workload" ? "按当前比例折算" : "页面基准参考下限" }}</td><td data-label="同模型按量"><MoneyText :text="saving(row.apiMonthlyCNY, row.quote.monthlyCNY)" /></td><td data-label="订阅回本点">{{ row.breakEvenM == null ? "—" : `超过约 ${breakEvenTokens(row.breakEvenM)} tokens/月` }}</td>
        </tr></tbody>
      </table></div>
      <button v-if="rows.length > 5" id="usageCoverageToggle" type="button" class="chip usage-coverage-toggle" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? "收起至前 5 档" : `展开全部 ${rows.length} 档` }}</button>
      <p class="maintenance-meta">沿用「怎么选」的地区、工具和付款方式，不限预算。当前型号用上方 API 牌价，其他型号采用各自的参考牌价。不同模型的 token 不等价，参考额度不保证可用量。「订阅回本点」指同模型按量费用追平月费所需的用量。{{ basis }}</p>
    </template>
    <details v-if="!onlySame && refRows.length" class="method-box usage-reference-box">
      <summary>页面固定基准参考（{{ refRows.length }} 档 · 与当前用量结构不同）</summary>
      <p class="maintenance-meta">页面基准为 80% 输入、95% 缓存；按请求数折算的档位还假设每次 20K tokens。你当前为 {{ state.input }}% 输入、{{ state.cache }}% 缓存，每次 {{ state.tokens }} tokens。下列档位缺少按当前条件重算的依据。</p>
      <div class="table-wrap" tabindex="0" role="region" aria-label="页面基准参考套餐，可横向滚动"><table class="mini-table usage-coverage-table">
        <thead><tr><th scope="col">套餐</th><th scope="col">模型</th><th scope="col">所选付款月均</th><th scope="col">80%/95% 基准参考</th></tr></thead>
        <tbody><tr v-for="row in refRows" :key="row.p.id">
          <th scope="row" data-label="套餐">{{ planTitle(row.p) }}</th><td data-label="模型">{{ displayModelName(row.m.model) }}</td><td data-label="所选付款月均"><MoneyText :text="priceLine(row.p)" /></td><td data-label="80%/95% 基准参考">{{ fmtTok(row.c.moLow) }}（置信{{ row.conf }}）</td>
        </tr></tbody>
      </table></div>
    </details>
  </div>
</template>
