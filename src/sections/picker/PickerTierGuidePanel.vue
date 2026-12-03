<script setup lang="ts">
import { computed, ref } from "vue";
import { isDuplicateListing, isRenewalOnly, isRetiredPlan, PLANS, priceCheckOf } from "@generated/catalog";
import { cnyOf, planPriceLabel, priceText, priceUnit, REGION_LABEL } from "@domain/core";
import { BUDGET_EPS } from "@domain/picker/payment";
import { guideAdviceReasons } from "@domain/picker/guide-only-tier-advice";
import { pickerState } from "@state/app";
import { pickerPaymentQuote } from "@state/picker";
import SourceLink from "../../components/SourceLink.vue";

const vendorOf = (plan: Plan) => plan.vendor === "Cursor" ? "xAI" : plan.vendor;
const entries = PLANS.filter(plan => !isRetiredPlan(plan) && !isDuplicateListing(plan) && guideAdviceReasons(plan));
const vendors = [...new Set(entries.map(vendorOf))];
const groupNames = ["个人套餐", "组织席位", "存量套餐"] as const;
const reasonLabels = ["适合谁", "额度与限制", "何时换档"];
const vendor = ref("OpenAI");
const selectedId = ref("");

function groupName(plan: Plan) {
  // 两个旧 SuperGrok 档只有待核历史价，目录没有可用于新购的报价。
  if (isRenewalOnly(plan) || plan.id === "plan-0024" || plan.id === "plan-0027") return "存量套餐";
  return plan.seat || plan.cat === "team" ? "组织席位" : "个人套餐";
}

const groups = computed(() => {
  const vendorPlans = entries.filter(plan => vendorOf(plan) === vendor.value);
  return groupNames.map(name => {
    const plans = vendorPlans.filter(plan => groupName(plan) === name);
    if (name === "个人套餐") plans.sort((a, b) => (cnyOf(a, "M") ?? Infinity) - (cnyOf(b, "M") ?? Infinity));
    return { name, plans };
  }).filter(group => group.plans.length);
});
const plans = computed(() => groups.value.flatMap(group => group.plans));
const selected = computed(() => plans.value.find(plan => plan.id === selectedId.value) ?? plans.value[0]);
const reasons = computed(() => selected.value && guideAdviceReasons(selected.value));
const historicalPrice = computed(() => !!selected.value && priceCheckOf(selected.value)?.status === "unverified");
const price = computed(() => {
  const plan = selected.value;
  if (!plan) return "";
  if (plan.priceM != null) return planPriceLabel(plan);
  if (plan.priceY != null) return priceText(plan, "priceY") + "/" + priceUnit(plan);
  return plan.seat ? "席位价须询价" : planPriceLabel(plan);
});
const boundaries = computed(() => {
  const plan = selected.value;
  if (!plan) return [];
  const notes: string[] = [];
  if (historicalPrice.value) notes.push("历史价，须核对原账单");
  if (plan.priceM == null && plan.priceY != null) notes.push("年付折月，按年付款");
  if (pickerState.billing === "Y" && plan.priceM != null && plan.priceY != null && plan.priceY > 0) {
    notes.push(planPriceLabel(plan, "Y"));
  }
  if (pickerState.region !== "all" && plan.region !== pickerState.region) {
    notes.push(REGION_LABEL[plan.region] + "套餐，超出当前地区筛选");
  }
  const quote = pickerPaymentQuote(plan);
  if (!historicalPrice.value && quote.available && pickerState.budget !== "any" && quote.monthlyCNY > Number(pickerState.budget) + BUDGET_EPS) {
    notes.push("高于当前月预算");
  } else if (!quote.available && plan.priceM != null) {
    notes.push(quote.label + "价须向官网确认");
  }
  return notes;
});

function selectPlan(event: Event) {
  selectedId.value = (event.target as HTMLSelectElement).value;
}
</script>

<template>
  <div class="tier-guide-panel">
    <div class="tier-guide-controls">
      <label for="tierGuideVendor">厂商</label>
      <select id="tierGuideVendor" v-model="vendor" class="select" @change="selectedId = ''">
        <option v-for="name in vendors" :key="name" :value="name">{{ name === 'Anthropic' ? 'Claude（Anthropic）' : name }}</option>
      </select>
      <label for="tierGuidePlan">套餐</label>
      <select id="tierGuidePlan" class="select" :value="selected?.id" @change="selectPlan">
        <optgroup v-for="group in groups" :key="group.name" :label="group.name">
          <option v-for="plan in group.plans" :key="plan.id" :value="plan.id">{{ plan.vendor === 'Cursor' ? 'Cursor ' : '' }}{{ plan.plan }}</option>
        </optgroup>
      </select>
      <output class="tier-guide-price" for="tierGuideVendor tierGuidePlan" aria-label="套餐价格">{{ price }}</output>
    </div>
    <div v-if="selected">
      <p v-if="boundaries.length" class="tier-guide-notes">{{ boundaries.join(' · ') }}</p>
      <dl class="picker-rule-list tier-guide-reasons">
        <template v-for="(reason, index) in reasons" :key="index">
          <dt>{{ reasonLabels[index] }}</dt><dd>{{ reason }}</dd>
        </template>
      </dl>
      <div class="tier-guide-source">
        <SourceLink :url="selected.url" label="查看官方说明" />
        <template v-if="selected.id === 'plan-0013'"> · <SourceLink url="https://learn.chatgpt.com/docs/agent-configuration/speed" label="Ultrafast 速度与计费" /></template>
        <template v-if="selected.id === 'plan-0024' || selected.id === 'plan-0027'"> · <SourceLink url="https://docs.x.ai/grok-bot/faq" label="旧套餐的 Grok Bot 权益" /></template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tier-guide-controls { display: grid; grid-template-columns: max-content minmax(8rem, 10rem) max-content minmax(0, 21rem) max-content; align-items: center; gap: 8px 10px; }
.tier-guide-controls .select { min-width: 0; width: 100%; text-overflow: ellipsis; }
.tier-guide-price { border-inline-start: 1px solid var(--line); padding-inline-start: 12px; white-space: nowrap; font-family: var(--mono); font-weight: 600; font-variant-numeric: tabular-nums; font-synthesis-weight: none; color: var(--price-ink); }
.tier-guide-panel .tier-guide-notes { margin: 8px 0 0; color: var(--muted); font-size: 13px; }
.tier-guide-controls label, .tier-guide-source { font-size: 13px; }
.tier-guide-reasons { max-width: 72ch; margin: 12px 0; }
@media (max-width: 640px) {
  .tier-guide-controls { grid-template-columns: max-content minmax(0, 1fr) max-content; }
  #tierGuideVendor { grid-column: 2 / -1; }
  .tier-guide-price { padding-inline-start: 8px; }
}
</style>
