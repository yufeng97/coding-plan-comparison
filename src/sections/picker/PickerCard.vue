<script setup lang="ts">
import { computed } from "vue";
import { displayPriceReason, PRICE_CHECKS, priceCheckOf } from "@generated/catalog";
import { planCodingBenchmarks, publicModelDisplayName, publicScoreText } from "@domain/benchmarks";
import { fmtCNY, planTitle, priceCheckLabel, priceText, safeLink, shortVendor } from "@domain/core";
import { annualPaymentText, pickerMoney } from "@domain/picker/payment";
import { roleDisplayName } from "@domain/picker/text";
import { checkAgeText, checkIsStale } from "@domain/table-format";
import { dataRevision } from "@state/maintenance";
import { pickerState } from "@state/app";
import { currentPickerRoutes, pickerDefault, pickerPaymentQuote, priceLine } from "@state/picker";
import MoneyText from "../../components/MoneyText.vue";
import { fitVerdict } from "@app/calculator";
import { setPicker } from "@app/picker";
import { showPlanDetails } from "@app/plan-details";
import WatchButton from "../../components/WatchButton.vue";
import CompareButton from "../../components/CompareButton.vue";
import PlanBadges from "../../components/PlanBadges.vue";
import { internationalNotice, paymentSummary, tierRole as cardTierRole, tierRows, usageLines, type PickerCardModel } from "./picker-view";

const props = defineProps<{ model: PickerCardModel; compact?: boolean }>();
const plan = computed(() => props.model.plan);
const primary = computed(() => pickerDefault.value?.plan.id === plan.value.id);
const verdict = computed(() => primary.value ? fitVerdict() : "");
const primaryLabel = computed(() => {
  const fit = currentPickerRoutes().fit;
  return !fit ? "首选" : fit.count ? "订阅候选" : "仅供参考";
});
const quote = computed(() => pickerPaymentQuote(plan.value));
const check = computed(() => priceCheckOf(plan.value));
const sources = computed(() => check.value?.sourceIds.map((id) => PRICE_CHECKS.sources[id as keyof typeof PRICE_CHECKS.sources]).filter(Boolean) ?? []);
const verified = computed(() => check.value ? `${check.value.checkedAt}${checkAgeText(check.value.checkedAt)} · ${priceCheckLabel(plan.value)}${check.value.reason ? "。" + displayPriceReason(check.value.reason) : ""}` : "暂无逐条核查记录，请在官网核对价格与权益。");
const role = computed(() => props.model.role);
const hits = computed(() => {
  void dataRevision.benchmark;
  return planCodingBenchmarks(plan.value, null, pickerState.protocol);
});
const tiers = computed(() => tierRows(props.model));
const tierRole = computed(() => cardTierRole(props.model));
const hasExtra = computed(() => hits.value.length > 0 || tiers.value.length > 0);
const compactPayment = computed(() => paymentSummary(plan.value, true));
const fullPayment = computed(() => paymentSummary(plan.value));
const usage = computed(() => usageLines(plan.value));
const notices = computed(() => {
  const items = props.model.notices;
  return plan.value.region === "intl" && !items.some(item => item.kind === "avoid")
    ? [...items, internationalNotice(plan.value)] : items;
});
const showNote = computed(() => /首购|新购|活动|优惠|续费|连续包|试用|折|限时|原价/.test(plan.value.note || ""));
function showDetails(event: MouseEvent) {
  showPlanDetails(plan.value.id, event.currentTarget as HTMLElement);
}
</script>

<template>
  <div class="quick-card" :class="{ 'is-primary': primary }" :style="{ '--qc-accent': model.accent }">
    <div class="qc-title">
      <span class="qc-title-label">
        <strong v-if="primary">
          <svg aria-hidden="true" width="13" height="13" viewBox="0 0 20 20" fill="currentColor">
            <path d="m10 1 2.8 5.7 6.3.9-4.6 4.5 1.1 6.2-5.6-3-5.6 3 1.1-6.2L.9 7.6l6.3-.9Z" />
          </svg>{{ primaryLabel }}
        </strong>
        <strong v-else-if="model.reference">仅供参考</strong>{{ verdict || model.title }}
        <span v-for="extra in model.extraBadges" :key="extra" class="qc-extra-badge">{{ extra }}</span>
      </span>
      <WatchButton :plan="plan" class="qc-watch" />
    </div>
    <h2 class="qc-plan">{{ planTitle(plan) }}</h2>
    <div class="qc-body">
      <template v-if="quote.available && quote.periodMonths === 12 && plan.priceM !== 0">
        <div class="qc-value qc-annual">
          <strong>首年一次付清</strong>
          <span class="nowrap">{{ quote.annualApprox ? '约 ' : '' }}<em>{{ pickerMoney(quote.firstNative, quote.cur) }}</em></span>
        </div>
        <p class="qc-payment-summary qc-renewal">
          <span>折合 <b>{{ pickerMoney(quote.monthlyNative, quote.cur) }}</b>/月</span>
          <span v-if="quote.cur !== 'CNY'">约 {{ fmtCNY(quote.monthlyCNY) }}/月</span>
          <span>按现价续费 {{ quote.annualApprox ? '约 ' : '' }}<span class="money-value">{{ pickerMoney(quote.renewalNative, quote.cur) }}</span>/年</span>
          <span v-if="quote.annualApprox">全年金额按折月价×12估算</span>
        </p>
      </template>
      <template v-else>
        <div class="qc-value">
          <em v-if="plan.priceM === 0">免费</em>
          <em v-else-if="!quote.available">未列公开{{ quote.label }}价</em>
          <template v-else>
            <span class="nowrap"><em>{{ pickerMoney(quote.monthlyNative, plan.cur) }}</em>/月<template v-if="quote.mode === 'Y'">（年约月付）</template></span>
            <small v-if="plan.cur !== 'CNY'" class="qc-converted">约 {{ fmtCNY(quote.monthlyCNY) }}/月</small>
          </template>
        </div>
        <p v-if="compactPayment.length" class="qc-payment-summary">{{ compactPayment[0] }}</p>
      </template>

      <ul v-if="model.reasons.length" class="qc-reasons"><li>{{ model.reasons[0] }}</li></ul>

      <component :is="compact ? 'details' : 'div'" v-if="model.kpis" class="qc-specs">
        <summary v-if="compact">查看额度与支持的工具</summary>
        <dl class="qc-kpis">
          <div v-if="primary && pickerDefault" class="qc-kpi" data-picker-default>
            <dt class="qc-kpi-label">算账型号</dt><dd class="qc-kpi-val">{{ pickerDefault.modelLabel }} · {{ plan.priceM === 0 ? "免费" : quote.label }}</dd>
          </div>
          <div class="qc-kpi">
            <dt class="qc-kpi-label">原始额度</dt><dd class="qc-kpi-val">{{ model.kpis.quota }}</dd>
          </div>
          <div class="qc-kpi">
            <dt class="qc-kpi-label">工具接入</dt><dd class="qc-kpi-val">{{ model.kpis.tools }}</dd>
          </div>
          <div v-if="model.kpis.estimate" class="qc-kpi">
            <dt class="qc-kpi-label">参考下限</dt><dd class="qc-kpi-val">{{ model.kpis.estimate }}</dd>
          </div>
          <div v-if="model.kpis.bench" class="qc-kpi">
            <dt class="qc-kpi-label">公开评测</dt><dd class="qc-kpi-val">{{ model.kpis.bench }}</dd>
          </div>
        </dl>
      </component>

      <ul v-if="model.reasons.length > 1" class="qc-more-reasons"><li v-for="reason in model.reasons.slice(1)" :key="reason">{{ reason }}</li></ul>
      <div v-if="notices.length" class="qc-conditions">
        <p v-for="notice in notices" :key="notice.text" :class="`qc-${notice.kind}`">{{ notice.text }} <button v-if="notice.action" type="button" class="linkish" :data-set-picker="`${notice.action.key}=${notice.action.value}`" @click.stop="setPicker(notice.action.key, notice.action.value)">{{ notice.action.text }}</button></p>
      </div>
    </div>
    <slot />
    <div class="qc-actions">
      <CompareButton :plan="plan" scope="quickGrid" class="qc-action qc-primary" />
      <button type="button" class="qc-action" :data-view-plan="plan.id" :aria-label="`查看 ${planTitle(plan)} 完整权益`" @click.stop="showDetails">完整权益</button>
    </div>
    <div class="qc-foot">
      <div class="qc-source">
        <span v-if="check" :class="{ 'is-stale': checkIsStale(check.checkedAt) }">{{ check.checkedAt }} 核价{{ checkIsStale(check.checkedAt) ? ' · 待复查' : '' }}</span>
        <a v-if="compact && primary && !model.reference" :href="'./subscriptions/#add=' + plan.id">记入我的订阅</a>
        <a v-if="safeLink(plan.url)" class="qc-ext-link" :href="safeLink(plan.url)" target="_blank" rel="noopener">去官网查看详情 <span class="qc-action-icon" aria-hidden="true">↗</span></a>
      </div>
      <details class="qc-details">
        <summary>价格、额度{{ hasExtra ? '、评测' : '' }}与核查详情</summary>
        <div class="qc-sub">
          <div v-for="(item, index) in model.lines" :key="index" class="qc-line"><span class="k">{{ item.label }}</span>{{ item.text }}</div>
          <div class="qc-line"><span class="k">本档核查</span>{{ verified }}</div>
          <details v-if="sources.length" class="qc-verification"><summary>查看核查依据（{{ sources.length }} 项）</summary><ul><li v-for="(source, index) in sources" :key="index">{{ displayPriceReason(source!.evidence) || '来源页面记录' }} <a v-if="safeLink(source!.url)" :href="safeLink(source!.url)" target="_blank" rel="noopener">核查来源 ↗</a></li></ul></details>
          <details class="qc-usage-guide"><summary>模型、工具与额度用完后的做法</summary><div v-for="item in usage" :key="item.label" class="qc-line"><span class="k">{{ item.label }}</span>{{ item.text }}</div></details>
          <div v-if="hits.length" class="qc-bench">
            <p class="qc-bench-title">公开编程评测<span>本档明确包含的已测型号在各协议中的最佳名次（不跨榜合成总分）</span></p>
            <ul><li v-for="hit in hits" :key="hit.protocol.id"><b>{{ hit.protocol.name }}</b> 第 {{ hit.row.rank }}/{{ hit.protocol.total }} 名 · {{ publicModelDisplayName(hit.row.model) }} {{ publicScoreText(hit.row.score, hit.protocol.unit) }}</li></ul>
            <p class="qc-bench-note">只对应成绩行标明的具体型号、推理与 Agent 配置，套餐内未必能用同样配置。<a href="#benchmarks">查看完整评测</a></p>
          </div>
          <table v-if="tiers.length" class="qc-tiers">
            <caption>{{ shortVendor(plan.vendor) }} 各档{{ role && tierRole ? `（${roleDisplayName(plan, tierRole)} 所在系列）` : '' }}</caption>
            <thead><tr><th scope="col">档位</th><th scope="col">月费</th><th scope="col">额度依据</th><th scope="col">条件</th></tr></thead>
            <tbody><tr v-for="tier in tiers" :key="tier.plan.id" :class="{ 'is-current': tier.current }"><th scope="row">{{ tier.plan.plan }}</th><td class="qc-tier-price" :data-cny="tier.price.toFixed(2)"><MoneyText :text="priceLine(tier.plan)" /></td><td>{{ tier.quota }}</td><td>{{ tier.status }}</td></tr></tbody>
          </table>
          <p v-if="fullPayment.length" class="qc-payment-summary"><template v-for="(part, index) in fullPayment" :key="index"><br v-if="index">{{ part }}</template></p>
          <div class="badge-row"><PlanBadges :plan="plan" /></div>
          <template v-if="plan.priceM != null && plan.priceM > 0">
            <div class="qc-line"><span class="k">月付原价</span>{{ priceText(plan, 'priceM') }}/月{{ plan.seat ? '，每席位' : '' }}；按原币支付。</div>
            <div v-if="plan.priceY && plan.priceY > 0" class="qc-line"><span class="k">年付全年</span>{{ annualPaymentText(plan) }}</div>
            <details v-if="showNote" class="qc-payment-note"><summary>优惠与续费原文</summary><p>{{ plan.note }}</p></details>
          </template>
        </div>
      </details>
    </div>
  </div>
</template>
