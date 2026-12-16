<script setup lang="ts">
import { computed } from 'vue';
import type { ThemeMode } from '../state/app';
import { themeLabel } from '../browser/theme-preference';
const props = defineProps<{ mode: ThemeMode; effective: "dark" | "light" }>();
const label = computed(() => themeLabel(props.mode, props.effective));
</script>
<template>
  <button id="themeBtn" type="button" class="theme-btn" :title="label" :aria-label="label">
    <i class="ric" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path class="icon-dark" d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />
      <g class="icon-light"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></g>
      <g class="icon-system"><rect x="3" y="3" width="18" height="13" rx="2" /><path d="M8 21h8m-4-5v5" /></g>
    </svg></i>
  </button>
</template>
