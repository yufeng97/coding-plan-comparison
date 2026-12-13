<script setup lang="ts">
import { computed, ref } from "vue";
import { displayPriceReason, resolvedField } from "@generated/catalog";
import { guideAdviceReasons } from "@domain/picker/guide-only-tier-advice";
import { guideEntries, guideOffer, guideVendor, guideVendors, groupsForVendor, vendorGroups } from "@domain/picker/vendor-guide";
import { pickerState } from "@state/app";
import { currentPickerRoutes, pickerDefault, pickerPaymentQuote } from "@state/picker";
import SourceLink from "../../components/SourceLink.vue";

const reasonLabels = ["适合谁", "额度与限制", "何时换档"];
const manualVendor = ref("");
const selectedId = ref("");
const current = computed(() => pickerDefault.value?.plan);
const initial = computed(() => current.value ?? currentPickerRoutes().routes[0]?.plan);
const vendor = computed(() => manualVendor.value || (initial.value ? guideVendor(initial.value) : guideVendor(guideEntries[0]!)));
const groups = computed(() => groupsForVendor(vendor.value));
const selected = computed(() => {
  const id = manualVendor.value ? selectedId.value : initial.value?.id;
  return groups.value.flatMap(group => group.plans).find(plan => plan.id === id) ?? groups.value[0]?.plans[0];
});
const reasons = computed(() => selected.value && guideAdviceReasons(selected.value));
const offer = computed(() => selected.value && guideOffer(selected.value, pickerState, pickerPaymentQuote(selected.value)));

function selectVendor(name: string) {
  manualVendor.value = name;
  selectedId.value = "";
}
function selectPlan(event: Event) {
  manualVendor.value = vendor.value;
  selectedId.value = (event.target as HTMLSelectElement).value;
}
</script>

<template>
  <div class="tier-guide-panel">
    <div class="tier-guide-intro">
      <span>{{ guideVendors.length }} 个厂商分组 · {{ guideEntries.length }} 档，查档不改变筛选条件</span>
      <button v-if="current && manualVendor" class="linkish" type="button" @click="selectVendor('')">回到当前首选</button>
    </div>
    <div class="tier-guide-controls">
      <label for="tierGuideVendor">厂商</label>
      <select id="tierGuideVendor" :value="vendor" class="select" @change="selectVendor(($event.target as HTMLSelectElement).value)">
        <optgroup v-for="group in vendorGroups" :key="group.label" :label="group.label">
          <option v-for="name in group.names" :key="name" :value="name">{{ name }}</option>
        </optgroup>
      </select>
      <label for="tierGuidePlan">套餐</label>
      <select id="tierGuidePlan" class="select" :value="selected?.id" @change="selectPlan">
        <optgroup v-for="group in groups" :key="group.name" :label="group.name">
          <option v-for="plan in group.plans" :key="plan.id" :value="plan.id">{{ plan.vendor === 'Cursor' ? 'Cursor ' : '' }}{{ plan.plan }}</option>
        </optgroup>
      </select>
      <output class="tier-guide-price" for="tierGuideVendor tierGuidePlan" aria-label="套餐价格">{{ offer?.price }}</output>
    </div>
    <div v-if="selected">
      <p v-if="offer?.notes.length" class="tier-guide-notes">{{ offer.notes.join(' · ') }}</p>
      <dl class="picker-rule-list tier-guide-reasons">
        <template v-for="(reason, index) in reasons" :key="index">
          <dt>{{ reasonLabels[index] }}</dt><dd>{{ reason }}</dd>
        </template>
      </dl>
      <details :key="selected.id" class="tier-guide-terms">
        <summary>购买条件与接入工具</summary>
        <p>{{ resolvedField(selected, "tools") || "工具支持情况未核实" }}</p>
        <p v-if="selected.note">{{ displayPriceReason(selected.note) }}</p>
      </details>
      <div class="tier-guide-source">
        <SourceLink :url="selected.url" label="查看官方说明" />
        <template v-if="selected.id === 'plan-0013'"> · <SourceLink url="https://learn.chatgpt.com/docs/agent-configuration/speed" label="Ultrafast 速度与计费" /></template>
        <template v-if="selected.id === 'plan-0024' || selected.id === 'plan-0027'"> · <SourceLink url="https://docs.x.ai/grok-bot/faq" label="旧套餐的 Grok Bot 权益" /></template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tier-guide-panel { overflow-wrap: anywhere; }
.tier-guide-intro { display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: center; color: var(--muted); font-size: 13px; margin-bottom: 10px; }
.tier-guide-terms { margin-bottom: 10px; }
.tier-guide-terms summary { width: fit-content; font-size: 13px; font-weight: 500; }
.tier-guide-controls { display: grid; grid-template-columns: max-content minmax(8rem, 15rem) max-content minmax(0, 21rem) max-content; align-items: center; gap: 8px 10px; }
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
