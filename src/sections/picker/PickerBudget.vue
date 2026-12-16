<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { setPicker } from "@app/picker";
import { pickerState, siteViewState } from "@state/app";
import { validBudget } from "@domain/picker/purchase";
import { fmtCNY } from "@domain/core";

const budgets = [["0", "免费"], ["100", "¥100 以内"], ["200", "¥200 以内"], ["500", "¥500 以内"], ["1000", "¥1,000 以内"], ["any", "不限预算"]] as const;
const budget = computed(() => pickerState.budget);
const custom = computed(() => !budgets.some(([value]) => value === budget.value));
const editing = ref(false);
const amount = ref<HTMLInputElement>();
const toggle = ref<HTMLButtonElement>();

// 未确认的金额只留在输入框内，换页或恢复预设时丢弃草稿。
watch([budget, () => siteViewState.current], () => { editing.value = false; });
async function edit(active: boolean) {
  editing.value = active;
  await nextTick();
  if (active) {
    amount.value?.focus();
    amount.value?.select();
  } else toggle.value?.focus();
}
function submit() {
  const input = amount.value!;
  const value = input.value.trim().replace(/^0+(?=\d)/, "");
  if (!validBudget(value) || value === "any") {
    input.setCustomValidity("请输入 0 至 999999 的整数，填 0 查看免费套餐");
    input.reportValidity();
    return;
  }
  setPicker("budget", value);
  void edit(false);
}
</script>

<template>
  <div class="picker-field">
    <div class="budget-heading">
      <label :for="editing ? 'budgetAmount' : 'pickerBudget'">每月预算</label>
      <button ref="toggle" type="button" :aria-label="editing ? '取消自填' : '自填预算'" class="linkish" @click="edit(!editing)">{{ editing ? "取消" : "自填" }}</button>
    </div>
    <form v-if="editing" class="budget-editor" @submit.prevent="submit" @keydown.esc.prevent="edit(false)">
      <input id="budgetAmount" ref="amount" class="search-input" inputmode="numeric" placeholder="元 / 月" autocomplete="off"
        :value="budget === 'any' ? '' : budget" @input="amount?.setCustomValidity('')" />
      <button type="submit" class="chip active">确定</button>
    </form>
    <select v-else class="select" id="pickerBudget" :value="budget" @change="setPicker('budget', ($event.target as HTMLSelectElement).value)">
      <option v-if="custom" :value="budget" selected>{{ fmtCNY(Number(budget)) }} 以内</option>
      <option v-for="[value, label] in budgets" :key="value" :value="value" :selected="value === budget">{{ label }}</option>
    </select>
  </div>
</template>
