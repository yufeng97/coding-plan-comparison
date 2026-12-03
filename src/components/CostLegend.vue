<script setup lang="ts">
import { CPM_LIMITS } from "@domain/core";
const low = CPM_LIMITS.low.toFixed(2);
</script>

<template>
  <div class="legend-inline" role="group" aria-label="每百万 tokens 成本图例">
    <strong>元 / 百万 tokens</strong>
    <span><i style="background: var(--green)"></i>≤ {{ low }}</span>
    <span><i style="background: var(--gold)"></i>{{ low }} &lt; 成本 ≤ {{ CPM_LIMITS.mid }}</span>
    <span><i style="background: var(--red)"></i>&gt; {{ CPM_LIMITS.mid }}</span>
  </div>
</template>
