<script setup lang="ts">
/* 一档套餐的已确认历史。展开时才下载维护数据；数据到达后原地更新，不重建 details，展开状态与 summary 焦点保留。 */
import { computed, ref } from "vue";
import { dataRevision } from "@state/maintenance";
import { ensureOptionalData, optionalDataLoaded } from "@browser/optional-data";
import { PLAN_HISTORY_EMPTY, planChanges, planHistorySummary, refreshOptionalViews } from "@app/optional-views";
import { asyncPanel } from "../../components/async-panel";

const HistoryChanges = asyncPanel("已确认变更", () => import("./PlanHistoryChanges.vue"));

const props = defineProps<{ planId: string }>();
const loadState = ref<"idle" | "loading" | "failed">("idle");
const hasOpened = ref(false);
const loaded = computed(() => {
  void dataRevision.maintenance;
  return optionalDataLoaded("maintenance");
});
const changes = computed(() => loaded.value ? planChanges(props.planId) : []);
const summary = computed(() => {
  void dataRevision.maintenance;
  return planHistorySummary(props.planId);
});

function onToggle(event: Event) {
  if (!(event.target as HTMLDetailsElement).open) return;
  hasOpened.value = true;
  if (loaded.value) return;
  loadState.value = "loading";
  ensureOptionalData("maintenance").then(() => {
    loadState.value = "idle";
    refreshOptionalViews("maintenance");
  }, () => { loadState.value = "failed"; });
}
</script>

<template>
  <details class="method-box plan-history" @toggle="onToggle">
    <summary>{{ summary }}</summary>
    <div class="plan-history-body">
      <template v-if="loaded">
        <HistoryChanges v-if="hasOpened && changes.length" :changes="changes" />
        <p v-else-if="!changes.length">{{ PLAN_HISTORY_EMPTY }}</p>
      </template>
      <p v-else-if="loadState === 'loading'">正在加载历史数据…</p>
      <p v-else-if="loadState === 'failed'">历史数据加载失败，请关闭后重新展开。</p>
      <p v-else>展开后加载本档的已确认变更。</p>
    </div>
  </details>
</template>
