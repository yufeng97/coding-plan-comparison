<script setup lang="ts">
import { fmtTok } from "@domain/metrics";
import { COST_PRESETS, workloadVolume } from "@domain/workload";

defineProps<{ id: string; value: string }>();
defineEmits<{ choose: [value: string] }>();
const options = Object.entries(COST_PRESETS);
</script>

<template>
  <div class="usage-choice" role="radiogroup" aria-label="按示例用量试算">
    <label v-for="[key, preset] in options" :key="key">
      <input :id="id + key" type="radio" :name="id" :value="key" :checked="value === key" @change="$emit('choose', key)">
      <b>{{ fmtTok(workloadVolume(preset)) }} / 月</b><small>每天 {{ preset.requests }} 次</small>
    </label>
  </div>
</template>

<style>
.usage-choice {
  grid-column: 1 / -1; display: flex; justify-content: center; align-items: center; text-align: center;
  border-radius: 14px; background: var(--panel-2); padding: 4px; gap: 4px; flex-wrap: wrap;
}
.usage-choice label { position: relative; flex: 1; padding: 9px 0; border-radius: 11px; cursor: pointer; }
.usage-choice input { position: absolute; opacity: 0; inset: 0; width: 100%; height: 100%; cursor: pointer; }
.usage-choice b, .usage-choice small { display: block; color: var(--ink); }
.usage-choice small { color: var(--muted); font-size: 13px; }
.usage-choice label:has(:checked) { background: var(--panel); box-shadow: inset 0 0 0 2px var(--accent); }
.usage-choice label:has(:checked) b, .usage-choice label:hover b { color: var(--accent); }
.usage-choice label:has(:focus-visible) { outline: 3px solid var(--accent); outline-offset: 2px; }
@media (max-width: 860px) {
  .usage-choice b { font-size: 14px; }
  .usage-choice small { font-size: 12px; }
}
@media (max-width: 365px) {
  .usage-choice small { display: none; }
}
</style>
