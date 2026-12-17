<script setup lang="ts">
import { pickerState } from "@state/app";
defineProps<{ total: number; compareCount: number; includesSelection: boolean }>();
defineEmits<{ compare: [event: MouseEvent]; browse: [] }>();
</script>

<template>
  <button v-if="compareCount" type="button" class="chip compare-recommended" @click="$emit('compare', $event)">
    {{ includesSelection ? '连同已选对比' : '对比推荐' }} {{ compareCount }} 档
  </button>
  <button v-if="total" type="button" class="linkish picker-all-link" @click="$emit('browse')">
    {{ pickerState.budget === "0" ? "浏览免费入口" : `查看全部 ${total} 档` }} →
  </button>
</template>
