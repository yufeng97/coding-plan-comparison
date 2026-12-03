<script setup lang="ts">
defineProps<{ text: string }>();
</script>

<template>
  <template v-for="(part, i) in text.split(/([$¥₹]\d+(?:,\d{3})*(?:\.\d+)?)/)" :key="i">
    <span v-if="i % 2" class="money-value">{{ part }}</span><template v-else>{{ part }}</template>
  </template>
</template>
