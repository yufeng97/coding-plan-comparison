<script setup lang="ts">
import { calcState } from "@state/app";
import { fmtTok } from "@domain/metrics";
import { workloadVolume } from "@domain/workload";

defineProps<{ id: string; value: string }>();
defineEmits<{ choose: [value: string] }>();
const options = [
  ["light", "偶尔用", "问答、补几行"],
  ["daily", "日常开发", "写功能、修 Bug"],
  ["heavy", "密集开发", "连续跑 Agent"],
] as const;
</script>

<template>
  <div v-if="value" class="usage-choice" role="radiogroup" aria-label="平时怎么用 AI 编程">
    <label v-for="[key, title, hint] in options" :key="key">
      <input :id="id + key" type="radio" :name="id" :value="key" :checked="value === key" @change="$emit('choose', key)">
      <b>{{ title }}</b><small>{{ hint }}</small>
    </label>
  </div>
  <p v-else class="usage-choice">沿用算账页的用量 · {{ fmtTok(workloadVolume(calcState)) }} tokens/月 <a href="#calculator">调整</a></p>
</template>
