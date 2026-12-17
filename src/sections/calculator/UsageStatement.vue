<script setup lang="ts">
import "../../styles/features/statement.css";
import { computed, onMounted, ref, watch } from "vue";
import { MIMO_TOKEN_RATES, PLANS, PRICE_CHECKS, priceCheckOf, isPersonalMonthly } from "@generated/catalog";
import { parseUsageExport, type UsageSummary } from "@domain/usage-import";
import { isolateUsage, renewalDecision, sharedPoolReview, usageStatement } from "@domain/usage-statement";
import { matchesTool, recommendablePlan } from "@domain/picker/profile";
import { pickerMoney } from "@domain/picker/payment";
import { safeLink } from "@domain/core";
import { fmtCalcCNY } from "@domain/workload";
import { checkIsStale } from "@domain/table-format";
import { pickerState } from "@state/app";
import { matchesPickerRegion, pickerDefault, pickerPaymentQuote } from "@state/picker";

const props = defineProps<{ source: { usage: UsageSummary; days: number; model: string } | "sample" }>();
defineEmits<{ close: []; choose: [usage: UsageSummary] }>();
const sample = computed(() => parseUsageExport(JSON.stringify({ monthly: [
  { month: "2026-11", model: "mimo-v2.6-pro", inputTokens: 400000, cacheReadTokens: 7600000, outputTokens: 2000000 },
  { month: "2026-11", model: "mimo-v2.6-flash", inputTokens: 800000, cacheReadTokens: 15200000, outputTokens: 4000000 },
] })));
const snapshot = computed(() => props.source === "sample" ? { usage: sample.value, days: 22, model: "" } : props.source);
const usage = computed(() => snapshot.value.usage);
const bill = computed(() => usageStatement(usage.value, snapshot.value.days, snapshot.value.model, pickerState.region));
const review = computed(() => sharedPoolReview(usage.value, bill.value.factor,
  PLANS.filter(p => p.vendor === "小米 MiMo" && isPersonalMonthly(p) && recommendablePlan(p)
    && matchesPickerRegion(p) && matchesTool(p, pickerState.tool)), pickerPaymentQuote));
const evidence = PRICE_CHECKS.sources[MIMO_TOKEN_RATES.sourceId];
const selected = ref("");
const expanded = ref(false);
const heading = ref<HTMLElement>();
onMounted(() => {
  if (props.source === "sample") heading.value?.focus();
});
watch(() => props.source, () => { selected.value = ""; expanded.value = false; });
const anchor = computed(() => {
  const tiers = review.value?.tiers;
  const id = selected.value || (props.source === "sample" ? "plan-0168" : pickerDefault.value?.plan.id);
  return tiers?.find(t => t.plan.id === id)?.plan.id ?? tiers?.[0]?.plan.id ?? "";
});
const decision = computed(() => review.value && renewalDecision(review.value, anchor.value));
const visible = computed(() => expanded.value ? bill.value.rows : bill.value.rows.slice(0, 5));
const tokens = (n: number) => n.toLocaleString("zh-CN");
const credits = (n: number) => (n / 1e8).toLocaleString("zh-CN", { maximumSignificantDigits: 4 }) + " 亿";
const amount = (n: number) => fmtCalcCNY(n);
</script>

<template>
  <section class="usage-statement" aria-labelledby="statement-title">
    <div class="statement-header">
      <h3 id="statement-title" ref="heading" tabindex="-1">{{ source === "sample" ? "示例账单" : "导入账单" }} · 按型号计费</h3>
      <button type="button" class="linkish" @click="$emit('close')">关闭明细</button>
    </div>
    <div class="statement-grid">
      <div>
        <p class="statement-total" role="status">
          <template v-if="bill.priced">{{ bill.unknown ? '已匹配部分' : '按量参考' }} <strong>{{ amount(bill.subtotal) }}</strong>
            <span v-if="bill.factor !== 1"> · 折月约 {{ amount(bill.monthly) }}</span>
          </template>
          <template v-else>暂无可计价型号</template>
        </p>
        <p class="statement-meta">{{ tokens(usage.total) }} tokens · {{ bill.priced }}/{{ bill.rows.length }} 项有报价 ·
          {{ usage.months ? '按有记录的 ' + usage.months + ' 个月取平均' : usage.activeDays ? usage.activeDays + ' 个活跃日折算至每月 ' + snapshot.days + ' 天' : '无日期，仅按本批合计' }}
        </p>
        <p v-if="bill.unknown" class="statement-warning">{{ tokens(bill.unknown) }} tokens 未计价，未计入合计。请核对模型版本或提供分型号明细。</p>
        <ul class="statement-lines">
          <li v-for="row in visible" :key="row.part.model">
            <div class="statement-header">
              <b>{{ row.part.model || '未归属型号' }}</b>
              <strong>{{ row.amount ? amount(row.amount.costCNY) : "未计价" }}</strong>
            </div>
            <div class="statement-track" aria-hidden="true" v-if="row.amount && bill.subtotal">
              <span :style="{width: row.amount.costCNY / bill.subtotal * 100 + '%'}"></span>
            </div>
            <div class="statement-meta">输入 {{ tokens(row.part.input) }}（含缓存命中 {{ tokens(row.part.cacheRead) }}） · 输出 {{ tokens(row.part.output) }}</div>
            <div class="statement-header" v-if="row.api && row.amount">
              <span class="statement-meta"><a :href="safeLink(row.api.url)" target="_blank" rel="noopener">{{ row.api.vendor }} · {{ priceCheckOf(row.api,'api')?.checkedAt || '日期未核实' }} ↗</a>
                <span v-if="checkIsStale(priceCheckOf(row.api,'api')?.checkedAt)" class="statement-warning"> · 待复查</span>
                <span v-if="row.amount.cacheBasis === 'none' && row.part.cacheRead"> · 缺缓存价，按普通输入计</span>
              </span>
              <button type="button" class="linkish" :aria-label="'单独试算 ' + row.part.model" @click="$emit('choose', isolateUsage(usage, row.part))">单独试算 →</button>
            </div>
          </li>
        </ul>
        <button v-if="bill.rows.length > 5" type="button" class="linkish" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? "收起" : "展开全部 " + bill.rows.length + " 项" }}</button>
      </div>
      <div v-if="review && decision" class="statement-review">
        <label>对照正在用的 MiMo 套餐
          <select class="select" :value="anchor" @change="selected = ($event.target as HTMLSelectElement).value">
            <option v-for="tier in review.tiers" :key="tier.plan.id" :value="tier.plan.id">{{ tier.plan.plan }} · {{ amount(tier.quote.monthlyCNY) }}/月</option>
          </select>
        </label>
        <p class="statement-meta">{{ review.reliablePeriod ? "记录中最高单月" : "按样本试算" }}消耗 {{ credits(review.peak) }} / {{ credits(decision.anchor.capacity) }} Credits</p>
        <div class="statement-track" aria-hidden="true"><span :style="{ width: Math.min(decision.utilization,100) + '%' }"></span></div>
        <p v-if="!review.reliablePeriod" class="statement-warning">缺完整月度记录，仅估算占用。导入按月汇总后再判断是否降档。</p>
        <div v-else role="status">
          <p v-if="!decision.best" class="statement-warning">超过可选档的公开额度，需核对额外用量如何计费。</p>
          <template v-else>
            <p class="statement-verdict" v-if="decision.action === 'downgrade'">可考虑降至 {{ decision.best.plan.plan }}，月均少付 {{ amount(decision.difference!) }}</p>
            <p class="statement-verdict" v-else-if="decision.action === 'upgrade'">当前额度不足，可对照 {{ decision.best.plan.plan }}，月均多付 {{ amount(-decision.difference!) }}</p>
            <p class="statement-verdict" v-else>当前档已是覆盖记录用量的最低价档</p>
            <p>{{ decision.best.quote.label }} · 续期{{ decision.best.quote.annualApprox || decision.best.quote.inferred ? "约" : "" }} {{ pickerMoney(decision.best.quote.renewalNative, decision.best.quote.cur) }}/{{ decision.best.quote.periodMonths === 12 ? "年" : "月" }} · 剩余约 {{ credits(decision.best.capacity - review.peak) }} Credits</p>
            <p v-if="!bill.unknown && bill.monthly < decision.best.quote.monthlyCNY">若工具可用普通 API，按量月均比 {{ decision.best.plan.plan }} 少约 {{ amount(decision.best.quote.monthlyCNY - bill.monthly) }}。</p>
          </template>
        </div>
        <p class="statement-meta">按所选付款周期比较同厂商档位，不限预算。只计导入的用量，续费前请确认覆盖完整账期。多型号共享额度，未计夜间优惠。额度用尽后暂停，普通 API 另收费。<a v-if="evidence" :href="safeLink(evidence.url)" target="_blank" rel="noopener">官方规则 {{ evidence.checkedAt }} ↗</a></p>
      </div>
      <div v-else class="statement-review">
        <h4>能否降档？</h4>
        <p>{{ review ? "当前地区或工具下未找到覆盖这些型号的 MiMo 档位。" : "缺少整份账单共用同一套餐额度的依据。可按型号单独试算，核对可用订阅。" }}</p>
      </div>
    </div>
    <p class="statement-meta">明细按导入时匹配的 API 公开单价估算，缓存写入计普通输入，不含额外费用与折扣。下方单型号试算独立调整。明细仅留在本页，不随链接分享。</p>
  </section>
</template>
