<script setup lang="ts">
import { computed } from "vue";
import { PICKER_BILLING_LABELS } from "@domain/picker/payment";
import { pickerState, type PickerState } from "@state/app";
import { applyPickerPreset, setPicker } from "@app/picker";
import ChipRadioGroup from "../../components/ChipRadioGroup.vue";

type PickerKey = keyof typeof pickerState;
type Row = { key: PickerKey; label: string; aria?: string; options: readonly (readonly [string, string])[] };
type PickerPreset = { id: string; label: string; values: PickerState };
const presets: PickerPreset[] = [
  { id: "free", label: "零预算免费", values: { budget: "0", region: "all", mainland: "all", tool: "any", task: "both", billing: "M", priority: "quota" } },
  { id: "cn-100", label: "国内 ¥100 内", values: { budget: "100", region: "cn", mainland: "all", tool: "any", task: "both", billing: "M", priority: "quota" } },
  { id: "claude-hard", label: "Claude Code 主力", values: { budget: "200", region: "all", mainland: "all", tool: "claude", task: "hard", billing: "M", priority: "quota" } },
  { id: "intl-usable", label: "国际可用·排除限区", values: { budget: "200", region: "intl", mainland: "usable", tool: "any", task: "both", billing: "M", priority: "quota" } },
];
const basic: Row[] = [
  { key: "budget", label: "预算", options: [["0", "免费"], ["100", "≤ ¥100"], ["200", "≤ ¥200"], ["500", "≤ ¥500"], ["1000", "≤ ¥1000"], ["any", "不限"]] },
  { key: "region", label: "地区", options: [["cn", "国内"], ["intl", "国际"], ["all", "不限"]] },
];
const advanced: Row[] = [
  { key: "tool", label: "工具", options: [["any", "不限"], ["claude", "Claude Code"], ["codex", "Codex"], ["cursor", "Cursor"], ["own", "自家工具"]] },
  { key: "task", label: "任务", options: [["hard", "复杂为主"], ["both", "复杂和日常"], ["daily", "日常为主"]] },
  { key: "priority", label: "优先", aria: "推荐优先", options: [["quota", "额度"], ["ability", "模型能力"], ["price", "价格"]] },
];
const billing = [["M", "月付标价"], ["A", "自动续费"], ["Y", "年付"]] as const;
const state = pickerState;
const paymentInitiallyOpen = state.billing !== "M";
const mainlandActive = computed(() => state.mainland === "usable" && state.region !== "cn");
const paymentLabel = computed(() => "付款：" + PICKER_BILLING_LABELS[state.billing as keyof typeof PICKER_BILLING_LABELS] + (state.billing === "Y" ? "（按折月预算）" : ""));
const billingNote = computed(() => state.billing === "Y" ? "预算按年付月均比较；首次一次支付全年，金额见卡片。" : state.billing === "A" ? "有单列连续包月价时按该价比较；未单列的普通月订阅按标价计作为上限。购买资格与续费规则见卡片。" : "按公开月价比较；部分月价附有连续包月或优惠条件，购买前请核对。");
function presetActive(preset: PickerPreset) {
  return (Object.keys(preset.values) as PickerKey[]).every((key) => state[key] === preset.values[key]);
}
function toggleMainland() {
  if (state.region === "cn") return;
  setPicker("mainland", state.mainland === "usable" ? "all" : "usable");
}
</script>

<template>
  <div id="picker" class="picker">
    <div id="pickerPresets" class="picker-presets" role="group" aria-label="快捷场景预设">
      <span class="picker-presets-label">快捷场景</span>
      <div class="picker-presets-list">
        <button v-for="preset in presets" :key="preset.id" type="button" class="chip picker-preset-chip" :class="{ active: presetActive(preset) }" :data-picker-preset="preset.id" :aria-pressed="presetActive(preset)" @click="applyPickerPreset(preset.values)">{{ preset.label }}</button>
      </div>
    </div>
    <div v-for="row in basic" :key="row.key" class="picker-row" :data-pick="row.key">
      <span :id="`pickerLabel-${row.key}`" class="picker-label">{{ row.label }}</span>
      <div v-if="row.key === 'region'" class="picker-region-field">
        <ChipRadioGroup class="picker-options" :labelledby="`pickerLabel-${row.key}`" :options="row.options" :model-value="state[row.key]" @select="setPicker(row.key, $event)" />
        <button id="pickerMainlandToggle" type="button" class="chip picker-mainland-toggle" :class="{ active: mainlandActive }" :aria-pressed="mainlandActive" :disabled="state.region === 'cn'" :title="state.region === 'cn' ? '已筛选国内套餐，无需再排除限区' : '隐藏官方支持地区不含中国大陆的国际套餐'" @click="toggleMainland">排除不支持中国大陆</button>
      </div>
      <ChipRadioGroup v-else class="picker-options" :labelledby="`pickerLabel-${row.key}`" :options="row.options" :model-value="state[row.key]" @select="setPicker(row.key, $event)" />
    </div>
    <div class="picker-task-controls picker-advanced-grid">
      <div v-for="row in advanced" :key="row.key" class="picker-row" :data-pick="row.key">
        <span :id="`pickerLabel-${row.key}`" class="picker-label" :aria-hidden="row.aria ? 'true' : undefined">{{ row.label }}</span>
        <ChipRadioGroup class="picker-options" :label="row.aria" :labelledby="row.aria ? undefined : `pickerLabel-${row.key}`" :options="row.options" :model-value="state[row.key]" @select="setPicker(row.key, $event)" />
      </div>
      <p class="picker-hint">Claude Code / Codex 包含第三方兼容接入。「模型能力」按 DeepSWE v1.1 已公布成绩排序。</p>
    </div>
    <details id="pickerPayment" class="picker-payment" :open="paymentInitiallyOpen">
      <summary id="pickerPaymentSummary">{{ paymentLabel }}</summary>
      <div class="picker-row" data-pick="billing">
        <span id="pickerLabel-billing" class="picker-label">支付方式</span>
        <ChipRadioGroup class="picker-options" labelledby="pickerLabel-billing" :options="billing" :model-value="state.billing" @select="setPicker('billing', $event)" />
      </div>
      <p id="pickerBillingNote" class="maintenance-meta">{{ billingNote }}</p>
    </details>
  </div>
</template>
