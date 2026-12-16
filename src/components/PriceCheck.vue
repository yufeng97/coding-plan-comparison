<script setup lang="ts">
import { computed } from "vue";
import { serviceRisk, API_PRICES, displayPriceReason, PAYG_REFERENCES, priceCheckOf } from "@generated/catalog";
import { type PriceCheckKind, priceCheckLabel, priceCheckSources, safeLink } from "@domain/core";
import { checkAgeText, checkIsStale } from "@domain/table-format";
type PriceItem = Plan | (typeof API_PRICES)[number] | (typeof PAYG_REFERENCES)[number];
const props = withDefaults(defineProps<{ plan: PriceItem; kind?: PriceCheckKind; today?: string; reasonShown?: boolean }>(), { kind: "plan" });
// 状态、日期与天数各自不断行。说明留在脚本，避免来源页跨日接管时模板注释与预渲染节点不符。
const risk = computed(() => props.kind === "plan" && serviceRisk(props.plan));
const check = computed(() => priceCheckOf(props.plan, props.kind));
const urls = computed(() => priceCheckSources(props.plan, props.kind).map(safeLink).filter(Boolean));
</script>

<template>
  <a v-if="risk" :href="'./' + risk.path">高风险 · 查看档案</a>
  <template v-else-if="urls.length">
    <template v-for="(url, index) in urls" :key="url">
      <template v-if="index"> · </template>
      <a :href="safeLink(url)" target="_blank" rel="noopener">核价来源{{ urls.length > 1 ? index + 1 : "" }}</a>
    </template>
  </template>
  <template v-else>—</template>
  <span class="sub price-check-status" :class="{ 'check-stale': check && checkIsStale(check.checkedAt, today) }"><span class="nowrap">{{ priceCheckLabel(plan, kind) }}</span><template v-if="check"> · <span class="nowrap">{{ check.checkedAt }}</span><span class="nowrap">{{ checkAgeText(check.checkedAt, today) }}</span></template></span>
  <details v-if="check?.status === 'unverified' && !reasonShown" class="price-check-details">
    <summary>核查说明</summary><p>{{ displayPriceReason(check.reason) }}</p>
  </details>
</template>
