<script setup lang="ts">
import { API_PRICES, isFreeCodingEntry, isOnSalePlan, isPersonalMonthly, isPriceConfirmed, PLANS } from '@generated/catalog';
import { cnyOf, fmtCNY, planLabel } from '@domain/core';
interface Stat { num: string | number; lbl: string; sub: string }
const paid = PLANS.filter(plan => isPriceConfirmed(plan) && isPersonalMonthly(plan));
const prices = paid.map(plan => cnyOf(plan, 'M') as number);
const minimum = prices.length ? Math.min(...prices) : null;
const maximum = prices.length ? Math.max(...prices) : null;
const minimumPlan = minimum == null ? null : paid.find(plan => cnyOf(plan, 'M') === minimum);
const maximumPlan = maximum == null ? null : paid.find(plan => cnyOf(plan, 'M') === maximum);
const stats: Stat[] = [
  { num: new Set(PLANS.map(plan => plan.vendor)).size, lbl: '覆盖厂商', sub: '官方 / 云厂商 / 第三方' },
  { num: PLANS.filter(isOnSalePlan).length, lbl: '公开标价记录', sub: '含待核实历史价，见来源栏' },
  { num: PLANS.filter(isFreeCodingEntry).length, lbl: '免费可用入口', sub: '见「免费 Coding 入口」' },
  { num: API_PRICES.length, lbl: 'API 模型单价', sub: '输入 / 输出对比' },
];
if (minimumPlan && minimum != null) stats.push({ num: fmtCNY(minimum), lbl: '最低月费', sub: '/月 · ' + planLabel(minimumPlan) });
if (maximumPlan && maximum != null) stats.push({ num: fmtCNY(maximum), lbl: '最高月费', sub: '/月 · ' + planLabel(maximumPlan) });
</script>

<template>
  <dl id="statsRow" class="stats-row">
    <div v-for="stat in stats" :key="stat.lbl">
      <dt>{{ stat.lbl }}</dt>
      <dd>{{ stat.num }}<small :title="stat.sub">{{ stat.sub }}</small></dd>
    </div>
  </dl>
</template>
