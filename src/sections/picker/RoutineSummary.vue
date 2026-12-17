<script setup lang="ts">
import { computed } from "vue";
import { calcState, calcUiState, pickerState } from "@state/app";
import { setPicker } from "@app/picker";
import { routinePolicy } from "@domain/picker/routine";
import { fmtTok } from "@domain/metrics";
import { workloadVolume } from "@domain/workload";
import type { FitDecision } from "@domain/picker/fit";
import { routineNotes } from "@domain/picker/routine-questions";
import { currentWorkloadPreset, setWorkloadPreset } from "@app/calculator";
import WorkloadChoice from "./WorkloadChoice.vue";

const props = defineProps<{ fit?: FitDecision }>();
const notes = computed(() => routineNotes(pickerState.routine, calcUiState.usage !== "example", props.fit));
</script>
<template>
  <div v-if="pickerState.routine" class="routine-summary">
    {{ notes.profile }} <a href="#top">修改回答</a>
    <p v-if="notes.tip">{{ notes.tip }}
      <button v-if="fit?.count && routinePolicy(pickerState.routine).monthly && fit.reserveMet !== false"
        type="button" class="linkish" @click="setPicker('reserve', fit.reserveMet ? 'off' : 'auto')">
        {{ fit.reserveMet ? '按原用量选' : '优先留出 25% 余量' }}
      </button>
    </p>
    <details>
      <summary>{{ calcUiState.usage === 'example' ? '问答粗估' : '沿用算账页' }} · 每月 {{ fmtTok(workloadVolume(calcState)) }} tokens</summary>
      {{ notes.basis }} <a href="#calculator">调整用量</a>
    </details>
  </div>
  <details v-else-if="currentWorkloadPreset()" class="routine-summary">
    <summary>按每月 {{ fmtTok(workloadVolume(calcState)) }} tokens 的示例试算 · 切换示例</summary>
    <WorkloadChoice id="matchUsage" :value="currentWorkloadPreset()" @choose="setWorkloadPreset" />
  </details>
  <p v-else class="routine-summary">沿用算账页的用量 · {{ fmtTok(workloadVolume(calcState)) }} tokens/月 <a href="#calculator">调整</a></p>
</template>
<style>
.routine-summary { flex: 1 1 470px; font-size: 14px; color: var(--muted); line-height: 1.75; }
.routine-summary summary { cursor: pointer; color: var(--accent); }
.routine-summary p { margin: 3px 0; font-weight: 600; color: var(--text); }
.routine-summary a { white-space: nowrap; margin-left: 6px; }
</style>
