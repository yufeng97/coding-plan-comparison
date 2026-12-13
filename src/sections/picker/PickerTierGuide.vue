<script setup lang="ts">
import { ref, shallowRef, type Component } from "vue";

const panel = shallowRef<Component>();
const loading = ref(false);
const failed = ref(false);

async function loadPanel() {
  if (panel.value || loading.value) return;
  loading.value = true;
  failed.value = false;
  try {
    panel.value = (await import("./PickerTierGuidePanel.vue")).default;
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
function onToggle(event: Event) {
  if ((event.currentTarget as HTMLDetailsElement).open) void loadPanel();
}
function reloadPage() {
  window.location.reload();
}
</script>

<template>
  <details id="picker-tier-guide" class="method-box" @toggle="onToggle">
    <summary id="tierGuideSummary">按厂商查看选档建议</summary>
    <div class="picker-disclosure-body">
      <component :is="panel" v-if="panel" />
      <p v-else-if="loading" role="status">正在加载选档建议…</p>
      <p v-else-if="failed" role="status">选档建议加载失败。<button type="button" class="chip" @click="reloadPage">刷新重试</button></p>
    </div>
  </details>
</template>
