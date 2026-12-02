<script setup lang="ts">
import { computed } from "vue";
import { isPriceConfirmed } from "@generated/catalog";
import { displayModelName, fmtCNY } from "@domain/core";
import { fullUseCostRangeText } from "@domain/picker/text";
import { provenance } from "@domain/provenance";
import { cpmColor, fmtCpm, fmtRate, fmtVal, listPriceParts } from "@domain/table-format";
import type { MetricsTableRow } from "@app/tables";
import TokenRange from "./TokenRange.vue";
/* 套餐额度行与官方按量参照行共用一套列；模板按 row.payg 区分两种口径。 */
const props = defineProps<{ column: string; row: MetricsTableRow }>();
const rowProvenance = computed(() => props.row.payg ? isPriceConfirmed(props.row.m, "payg") ? { text: "官方按量", conf: "高" } : { text: "历史牌价 · 待核实", conf: "低" } : provenance(props.row.m));
const priceParts = computed(() => listPriceParts(props.row.m));
const costTitle = computed(() => props.row.payg ? "官方牌价按 80% 输入 / 20% 输出、95% 缓存命中折成每百万人民币。有峰谷的取低峰。不是套餐月费除以额度。" : "用尽参考月额度时的每百万 tokens 折算成本；主值按额度区间中点排序（统一折算人民币）");
const costRange = computed(() => props.row.payg ? "" : fullUseCostRangeText(props.row.c));
const fiveHourEmptyLabel = computed(() => {
  const row = props.row;
  if (row.payg) return "—";
  if (row.m.ref === "plan-0004") return "已验证账户无 5 小时上限，待验证账户仍有临时限额";
  switch (row.m.windowPeriod) {
    case "none": return "无5h上限";
    case "week": return "周度池；无5h额度";
    case "month": return "月度池；无5h额度";
    default: return "未公布";
  }
});
</script>

<template>
  <template v-if="column === 'plan'"><span v-if="row.m.isEst" class="est-badge" title="社区/推算估算值，非官方数字">≈估</span> <span class="metrics-vendor">{{ row.m.vendor }}</span><span class="metrics-plan">{{ row.m.plan }}</span></template>
  <span v-else-if="column === 'ver'" class="ver-tag" :class="row.m.ver === 'V3' ? 'ver-v3' : row.m.ver === 'V2' ? 'ver-v2' : 'ver-na'">{{ row.m.ver }}</span>
  <template v-else-if="column === 'model'">
    {{ displayModelName(row.m.model) }}<template v-if="row.m.note?.startsWith('对照')"><br><span class="model-reference-note">套餐列表未列 · 牌价对照</span></template>
    <span v-if="priceParts.length" class="model-price" title="模型牌价，每百万 tokens"><template v-for="(part, index) in priceParts" :key="part"><template v-if="index"> / </template><span>{{ part }}</span></template></span>
  </template>
  <template v-else-if="column === 'price'">{{ row.payg ? "按量" : fmtCNY(row.c.priceCNY) }}</template>
  <template v-else-if="column === 'tps'">{{ row.m.tps || "—" }}</template>
  <template v-else-if="column === 'cpm'"><span class="cost-value" :style="{ color: cpmColor(row.c.costPerM) }" :title="costTitle">{{ fmtCpm(row.c.costPerM) }}</span><template v-if="costRange"><br><span class="sub">{{ costRange }}</span></template></template>
  <template v-else-if="column === 't5h'"><template v-if="row.payg">—</template><TokenRange v-else :low="row.c.fLow" :high="row.c.fHigh" :empty-label="fiveHourEmptyLabel" /></template>
  <template v-else-if="column === 'twk'"><template v-if="row.payg">—</template><TokenRange v-else :low="row.c.wkLowM" :high="row.c.wkHighM" /></template>
  <template v-else-if="column === 'tmo'"><span v-if="row.payg" class="token-empty">无套餐额度</span><TokenRange v-else :low="row.c.moLow" :high="row.c.moHigh" /></template>
  <template v-else-if="column === 'val5h'">{{ row.payg ? "—" : fmtVal(row.c.val5h, row.m.cur) }}</template>
  <template v-else-if="column === 'valWk'">{{ row.payg ? "—" : fmtVal(row.c.valWk, row.m.cur) }}</template>
  <template v-else-if="column === 'valMo'">{{ row.payg ? "—" : fmtVal(row.c.valMo, row.m.cur) }}</template>
  <template v-else-if="column === 'r5h'">{{ fmtRate(row.payg ? null : row.c.r5h) }}</template>
  <template v-else-if="column === 'rwk'">{{ fmtRate(row.payg ? null : row.c.rwk) }}</template>
  <template v-else-if="column === 'rmo'">{{ fmtRate(row.payg ? null : row.c.rmo) }}</template>
  <template v-else-if="column === 'prov'"><span class="conf" :class="rowProvenance.conf === '高' ? 'conf-hi' : rowProvenance.conf === '中' ? 'conf-mid' : 'conf-lo'">{{ rowProvenance.conf }}</span>{{ rowProvenance.text }}</template>
</template>
