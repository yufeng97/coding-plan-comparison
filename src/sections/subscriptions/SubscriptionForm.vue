<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { PLANS, priceCheckOf, serviceRisk } from "@generated/catalog";
import { planTitle, planBadges } from "@domain/core";
import { pickerMoney } from "@domain/picker/payment";
import { currencies, frequency, periods, purposes, recurring, suggestedPayment, suggestedPeriod, validItem, type Subscription } from "@domain/subscriptions";

const props = defineProps<{ edit?: Subscription; initialPlan: string }>();
const emit = defineEmits<{save:[item:Subscription]; cancel:[]}>();
const plans = [...PLANS].sort((a,b) => planTitle(a).localeCompare(planTitle(b), "zh-CN"));
const planId = ref(props.edit?.planId || props.initialPlan);
const plan = computed(() => plans.find(p => p.id === planId.value));
const risk = computed(() => serviceRisk(plan.value));
const period = ref<Subscription["period"]>(props.edit?.period || (plan.value ? suggestedPeriod(plan.value) : "month"));
const currency = ref<Plan["cur"]>(props.edit?.currency || plan.value?.cur || "CNY");
const name = ref(props.edit?.name || "");
const purpose = ref<Subscription["purpose"]>(props.edit?.purpose || "日常编程");
const usage = ref<Subscription["frequency"]>(props.edit?.frequency || "未记录");
const due = ref(props.edit?.due || "");
const amount = ref<number | "">(props.edit?.amount ?? "");
const suggested = computed(() => plan.value ? suggestedPayment(plan.value, period.value) : null);
const error = ref("");
watch(planId, () => {
  if (plan.value) { period.value = suggestedPeriod(plan.value); currency.value = plan.value.cur; }
  amount.value = "";
});
watch(period, value => {
  if (!recurring(value)) due.value = "";
  if (value === "api") purpose.value = "API 调用";
  amount.value = "";
});
function submit() {
  const item = {
    id: props.edit?.id || crypto.randomUUID(), planId: planId.value,
    name: plan.value ? planTitle(plan.value) : name.value.trim(), purpose: purpose.value,
    currency: currency.value, period: period.value, amount: amount.value, frequency: usage.value, due: due.value,
  };
  if (validItem(item)) emit("save",item);
  else error.value = "请核对名称、金额与续费日，实际付款可填 0。";
}
</script>
<template>
  <form class="guide-card sub-form" @submit.prevent="submit">
    <h2>{{ edit ? "编辑支出" : "添加支出" }}</h2>
    <label class="wide">关联套餐
      <select v-model="planId">
        <option value="">自定义订阅或 API</option>
        <option v-if="planId && !plan" :value="planId">原套餐已移出目录</option>
        <option v-for="p in plans" :key="p.id" :value="p.id">{{ planTitle(p) }} · {{ p.region === "cn" ? "国内" : "国际" }}{{ serviceRisk(p) ? " · 高风险，仅查账" : "" }}</option>
      </select>
    </label>
    <p v-if="risk" class="wide guide-risk">高风险 · 仅补记实际支出。建议暂停充值和续费。<a :href="'../' + risk.path">查看风险档案</a></p>
    <label v-if="!plan" class="wide">支出名称<input v-model="name" maxlength="96" required placeholder="例如 编辑器会员"></label>
    <label>付款周期<select v-model="period"><option v-for="(text,key) in periods" :key="key" :value="key">{{ text }}</option></select></label>
    <label>付款币种<select v-model="currency"><option v-for="c in currencies" :key="c">{{ c }}</option></select></label>
    <label class="wide">{{ period === "year" ? "实际付款（全年总额）" : "实际付款（当期）" }}
      <input v-model.number="amount" type="number" required min="0" max="100000000" step="any" inputmode="decimal" placeholder="按账单填写">
    </label>
    <div v-if="plan && !risk" class="wide guide-note">
      <span v-if="suggested?.estimated">按折月价估算全年约 {{ pickerMoney(suggested.amount, plan.cur) }}，请按账单填写全年实付。</span>
      <button v-else-if="suggested" class="chip" type="button" @click="currency = plan.cur; amount = suggested.amount">使用目录参考 {{ suggested.amount }} {{ plan.cur }}</button>
      <span v-else>该周期没有已核实的目录参考价。</span>
      <p>核查 {{ priceCheckOf(plan)?.checkedAt || '未核实' }} · {{ planBadges(plan).map(b=>b.t).join(" · ") }} 请按账单确认优惠、附加费和实际支付周期。</p>
    </div>
    <label>主要用途<select v-model="purpose"><option v-for="p in purposes" :key="p">{{ p }}</option></select></label>
    <label>使用频率<select v-model="usage"><option v-for="f in frequency" :key="f">{{ f }}</option></select></label>
    <label v-if="recurring(period)" class="wide">下次续费日（可选）<input v-model="due" type="date" min="1900-01-01" max="2199-12-31"></label>
    <p class="wide guide-risk" role="alert" v-if="error">{{ error }}</p>
    <div class="wide guide-actions"><button class="guide-action" type="submit">{{ edit ? '保存修改' : '添加到账单' }}</button>
      <button class="chip" type="button" @click="emit('cancel')">取消</button></div>
  </form>
</template>
