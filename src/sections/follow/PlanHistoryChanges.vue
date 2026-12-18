<script setup lang="ts">
import ChangeCard from "./ChangeCard.vue";

defineProps<{ changes: readonly MaintenanceChange[] }>();
</script>

<template>
  <ul class="change-list">
    <ChangeCard v-for="change in changes" :key="change.changeId" :change="change" />
  </ul>
</template>
