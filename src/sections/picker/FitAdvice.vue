<script setup lang="ts">
import { computed } from "vue";
import { resolvedField } from "@generated/catalog";
import { setPicker } from "@app/picker";
import { calcState, pickerState } from "@state/app";
import { planTitle } from "@domain/core";
import { fmtTok } from "@domain/metrics";
import { fmtCalcCNY } from "@domain/workload";
import type { FitDecision } from "@domain/picker/fit";
import { workloadComparison } from "@app/calculator";
import { showPlanDetails } from "@app/plan-details";

const props = defineProps<{ fit: FitDecision; headline?: boolean }>();
const row = computed(() => props.fit.row);
const comparison = computed(() => workloadComparison());
const bill = computed(() => comparison.value && "api" in comparison.value ? comparison.value : null);
</script>

<template>
  <div v-if="headline" class="fit-lead" role="status">
    <template v-if="fit.free">
      <strong>先试免费档，再决定是否订阅</strong>
      <button type="button" class="linkish" @click="showPlanDetails(fit.free.id, $event.currentTarget as HTMLElement)">{{ planTitle(fit.free) }} ↗</button>
      <p>{{ resolvedField(fit.free, "quota") || "免费额度未公布" }}</p>
    </template>
    <template v-else-if="!fit.count">
      <strong>先别急着订阅</strong>
      <p>没有找到能确认够用的套餐。下面这档的参考额度最高，也可能需要加购。</p>
    </template>
    <template v-else-if="bill">
      <strong>{{ bill.title }}</strong>
      <p>同型号按量约 {{ fmtCalcCNY(bill.api) }}/月，订阅月均约 {{ fmtCalcCNY(bill.subscription) }}。需支持自备 API 密钥，工具费另计。</p>
    </template>
    <template v-else>
      <strong>有 {{ fit.count }} 档预计够用</strong>
      <p>无法比较同型号按量费用，先看这些套餐中月均价最低的一档。</p>
    </template>
  </div>
  <aside v-else-if="row" class="fit-advice" aria-label="用量分析">
    <h3>{{ fit.count ? "这档够用吗？" : "先别急着订阅" }}</h3>
    <div class="fit-meter">
      <span>预计 {{ fmtTok(fit.monthlyM) }}</span><span>参考下限 {{ fmtTok(row.c.moLow) }}</span>
    </div>
    <progress :max="row.c.moLow" :value="fit.monthlyM" aria-label="预计用量占月额度参考下限的比例" />
    <p>1M 为一百万 tokens，额度置信度{{ row.conf }}。集中使用仍可能触发限流。</p>
    <h3>什么时候值得订阅？</h3>
    <template v-if="bill">
      <b v-if="fit.free || !fit.count">{{ bill.title }}</b>
      <p v-if="fit.free || !fit.count">同型号 API 约 {{ fmtCalcCNY(bill.api) }}/月，未计工具和附加费。</p>
      <p>{{ bill.crossover }}{{ bill.noCache }}</p>
    </template>
    <p v-else-if="comparison && 'unavailable' in comparison">{{ comparison.unavailable }}</p>
    <details>
      <summary>为什么没选更便宜的？</summary>
      <p>{{ fit.tradeoff }}</p>
    </details>
    <details v-if="fit.alternative">
      <summary>{{ pickerState.task === 'hard' ? "放宽型号能省多少钱？" : "换旗舰型号要多花多少？" }}</summary>
      <p>{{ fit.alternative }}</p>
      <button type="button" class="linkish" @click="setPicker('task', pickerState.task === 'hard' ? 'both' : 'hard')">按这个偏好重选</button>
    </details>
    <details>
      <summary>用量怎么算的？</summary>
      <p>每月 {{ calcState.days }} 天 × 每天 {{ calcState.requests }} 次请求 × 每次 {{ Number(calcState.tokens).toLocaleString("zh-CN") }} tokens。一次对话可能触发多次请求。</p>
      <p>{{ bill?.basis ?? ("输入占 " + calcState.input + "% · 缓存命中 " + calcState.cache + "%") }}。不同模型处理同一任务消耗可能不同。</p>
    </details>
    <a href="#calculator">修改估算条件 →</a>
  </aside>
</template>

<style>
.fit-lead {
  margin: 0 0 16px; padding: 16px 22px; border-radius: var(--radius-l);
  background: var(--brand-soft); color: var(--text); font-size: 14px; overflow-wrap: anywhere;
}
.fit-lead strong { font-size: clamp(18px, 1.7vw, 23px); color: var(--accent); margin-right: 14px; }
.fit-lead p { margin: 4px 0 0; }
.fit-lead button { text-align: left; }
@media (max-width: 600px) {
  .fit-lead { font-size: 13px; padding: 12px 16px; margin-bottom: 12px; }
  .fit-lead strong { display: block; margin: 0 0 3px; }
}
.fit-advice {
  background: var(--panel-2); color: var(--muted); padding: 18px 20px;
  border-radius: var(--radius); font-size: 14px; line-height: 1.65;
}
.fit-advice h3 { margin: 18px 0 6px; font-size: 17px; }
.fit-advice h3:first-child { margin-top: 0; }
.fit-advice b, .fit-meter { color: var(--accent); font-weight: 700; }
.fit-meter { display: flex; justify-content: space-between; gap: 12px; }
.fit-advice progress { width: 100%; accent-color: var(--brand-button); }
.fit-advice summary, .fit-advice > a { display: block; padding-top: 12px; color: var(--accent); cursor: pointer; }
.fit-advice summary { display: list-item; }
.fit-advice p { margin: 6px 0; }
@media (min-width: 800px) {
  .guided .quick-card.with-fit { display: grid; grid-template-columns: 1.15fr 1fr; grid-template-rows: auto auto 1fr auto auto; column-gap: 32px; }
  .with-fit .fit-advice { grid-column: 2; grid-row: 1 / 6; align-self: start; }
  .with-fit .qc-actions { align-self: end; }
}
</style>
