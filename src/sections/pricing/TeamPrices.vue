<script setup lang="ts">
import { useChartLifecycle } from "../../composables/chart-lifecycle";
useChartLifecycle("chartTeam");
</script>
<template>
  <div class="chart-card">
    <div class="legend-inline" role="group" aria-label="团队价格计价单位">
      <strong>计价单位</strong>
      <span><i style="background: var(--cat-team)"></i>每席位 / 月</span>
      <span><i style="background: var(--info)"></i>整包 / 月</span>
    </div>
    <div id="chartTeam" class="chart"></div>
  </div>
</template>
