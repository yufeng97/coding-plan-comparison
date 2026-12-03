<script setup lang="ts">
import { setPicker } from "@app/picker";
import { ROUTE_PROTOCOLS } from "@domain/benchmark-protocols";
import { pickerState } from "@state/app";
import PickerSelect from "./PickerSelect.vue";
</script>

<template>
  <PickerSelect id="pickerProtocol" class="picker-protocol" label="评测依据" :options="ROUTE_PROTOCOLS" :value="pickerState.protocol" @select="setPicker('protocol', $event)" />
</template>
