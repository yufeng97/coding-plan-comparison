<script setup lang="ts">
defineProps<{
  id: string;
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  placeholder?: string;
}>();
defineEmits<{ select: [value: string] }>();
</script>

<template>
  <div class="picker-field">
    <label :for="id">{{ label }}</label>
    <select :id="id" :value="value" class="select" @change="$emit('select', ($event.target as HTMLSelectElement).value)">
      <option v-if="placeholder" value="" disabled :selected="!value">{{ placeholder }}</option>
      <option v-for="[key, text] in options" :key="key" :value="key" :selected="key === value">{{ text }}</option>
    </select>
  </div>
</template>
