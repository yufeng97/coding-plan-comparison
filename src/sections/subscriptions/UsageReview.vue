<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { parseUsageInBackground } from "@browser/usage-parser";
import { USAGE_IMPORT_MAX, USAGE_IMPORT_TOO_LARGE } from "@domain/usage-limits";
import { type UsageSummary } from "@domain/usage-import";
import { checkUsage, money, type Subscription } from "@domain/subscriptions";
import { planTitle, safeLink } from "@domain/core";
import { PRICE_CHECKS, MIMO_TOKEN_RATES } from "@generated/catalog";
import { pickerMoney } from "@domain/picker/payment";

const props = defineProps<{items: Subscription[]}>();
const usage = shallowRef<UsageSummary>();
const selected = ref("");
const complete = ref(false);
const loading = ref(false);
const warning = ref("");
const item = computed(() => props.items.find(x => x.id === selected.value));
watch(item, () => { complete.value = false; });
const audit = computed(() => usage.value && checkUsage(usage.value, item.value));
const source = PRICE_CHECKS.sources[MIMO_TOKEN_RATES.sourceId];
async function load(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  input.value = "";
  if (!files.length) return;
  usage.value = undefined;
  complete.value = false;
  warning.value = "";
  loading.value = true;
  try {
    if (files.reduce((sum, file) => sum + file.size, 0) > USAGE_IMPORT_MAX) throw Error(USAGE_IMPORT_TOO_LARGE);
    const texts = await Promise.all(files.map(f => f.text()));
    usage.value = await parseUsageInBackground(texts);
  } catch (err) { warning.value = err instanceof Error ? err.message : "无法识别用量，请核对格式。"; }
  finally { loading.value = false; }
}
</script>
<template>
  <section class="guide-card">
    <h2>用真实账单核对用量</h2>
    <p class="guide-note">支持 ccusage JSON 和 Claude Code、Codex 的 JSONL 会话日志，合计最多 30 MB。仅在此页内存中解析，不写入本机账单、备份、分享图或网址。</p>
    <div class="sub-form">
      <label class="wide">要核对的订阅<select v-model="selected">
        <option value="">仅检查 API 成本</option>
        <option v-for="row in items" :key="row.id" :value="row.id">{{ row.name }} · {{ row.amount }} {{ row.currency }}</option>
      </select></label>
      <label class="wide">导入用量文件<input type="file" accept=".json,.jsonl" multiple :disabled="loading" @change="load"></label>
    </div>
    <p v-if="loading" role="status">正在本机解析…</p><p v-if="warning" class="guide-risk" role="alert">{{ warning }}</p>
    <div v-if="audit && usage" class="usage-results">
      <h3>按型号核对 · {{ usage.total.toLocaleString("zh-CN") }} tokens</h3>
      <p v-for="row in audit.bill.rows" :key="row.part.model" class="guide-split">
        <span>{{ row.part.model || "未知型号" }} · {{ row.part.total.toLocaleString("zh-CN") }}</span>
        <b>{{ row.amount ? money(row.amount.costCNY) : "单价未核实" }}</b>
      </p>
      <p>本批按量参考小计 {{ money(audit.bill.subtotal) }}，不计入已付支出。未计工具费、税费、夜间优惠与缓存写入差价。</p>
      <p v-if="audit.bill.unknown" class="guide-risk">另有 {{ audit.bill.unknown }} tokens 缺少报价，不能据此计算整体差额。</p>
      <template v-if="item">
        <p v-if="!audit.anchor || !audit.review" class="guide-risk">未核实整批型号能共用该档额度，无法判断是否可以降档。请按型号单独核对。</p>
        <template v-else>
          <p v-if="audit.review.reliablePeriod">高峰月参考 {{ (audit.review.peak / 1e8).toFixed(2) }} 亿 Credits，当前档每月 {{ (audit.anchor.capacity / 1e8).toFixed(2) }} 亿。
            <a v-if="source" :href="safeLink(source.url)" target="_blank" rel="noopener">扣减依据 ↗</a></p>
          <p v-if="!audit.review.reliablePeriod">缺少完整月度分组，不能据此决定升降档。可导入 ccusage monthly --json 导出的月报。</p>
          <label v-else class="check-row"><input v-model="complete" type="checkbox">我已确认记录覆盖完整账期，且所有用量来自这一档</label>
          <div v-if="complete && audit.review.reliablePeriod && !audit.bill.unknown">
            <p v-if="!audit.best">高峰用量超过已核实档位的月池，需另行核对额外用量和费用。</p>
            <p v-else>可覆盖高峰月的最低标价档
              <a :href="'../history/' + audit.best.plan.id + '/'">{{ planTitle(audit.best.plan) }}</a>，
              {{ audit.best.quote.annualApprox ? '约' : '' }}首笔 {{ pickerMoney(audit.best.quote.firstNative, audit.best.quote.cur) }}。
              <template v-if="audit.delta != null && audit.delta > 0.005 && audit.best.plan.id !== item.planId">相对本机实付每月少约 {{ money(audit.delta) }}，可核对降档。</template>
              <template v-else-if="!audit.anchor.fits">现有月池可能不足，需核对升档成本。</template>
              <template v-else>暂未找到可确认的降档差额。</template>
              仍需确认工具、短时限制和其他权益，差额不自动计入报告。</p>
          </div>
        </template>
      </template>
      <div class="guide-actions"><button class="chip" type="button" @click="usage = undefined; complete = false">清除用量</button><a href="../#calculator">打开单型号试算</a></div>
    </div>
  </section>
</template>
