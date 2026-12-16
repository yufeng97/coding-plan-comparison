<script setup lang="ts">
import { computed, ref } from "vue";
import { PLANS, serviceRisk } from "@generated/catalog";
import { scheduledRenewals, nextRenewal, renewalCalendar } from "@domain/renewals";
import type { Subscription } from "@domain/subscriptions";
import type { ChangeNotice } from "@domain/plan-history";
import { downloadFile } from "@browser/subscription-files";

const props = defineProps<{ items: Subscription[]; today: string; busy: boolean; notices: Record<string,ChangeNotice[]>; through: string }>();
const emit = defineEmits<{ advance: [item:Subscription] }>();
const lead = ref(3);
const riskByPlan = new Map(PLANS.map(plan => [plan.id, serviceRisk(plan)]));
const entries = computed(() => scheduledRenewals(props.items,props.today));
const upcoming = computed(() => entries.value.filter(r => r.days >= 0));
const pending = computed(() => entries.value.filter(r => r.days < 0));
const soon = computed(() => upcoming.value.filter(r => r.days <= 7));
function calendar() {
  const content = renewalCalendar(props.items, props.today, lead.value);
  downloadFile(new Blob([content], {type:"text/calendar;charset=utf-8"}), "coding-plan-renewals.ics");
}
</script>

<template>
  <section class="guide-card" v-if="entries.length" aria-labelledby="renewalTitle">
    <div class="guide-split">
      <h2 id="renewalTitle">续费清单</h2>
      <b>7 天内 {{ soon.length }} 项 · 已过期待核对 {{ pending.length }} 项</b>
    </div>
    <p class="guide-note">按本机日期 {{ today }} 计算。确认已付后只更新本机日期，月末与闰日需按账单复核。目录变更统计截至 {{ through }} 的近 90 天。</p>
    <div v-for="{ item, days } in entries" :key="item.id" class="guide-detail">
      <div class="guide-split">
        <div>
          <strong>{{ item.name }}</strong>
          <p :class="days <= 7 && 'guide-risk'">{{ item.due }} · {{ days < 0 ? '已过 ' + -days + ' 天' : days ? days + ' 天后' : '今天续费' }} · 上期 {{ item.amount }} {{ item.currency }}</p>
        </div>
        <button v-if="nextRenewal(item)" class="chip" type="button" :disabled="busy" @click="emit('advance',item)">确认已付，顺延至 {{ nextRenewal(item) }}</button>
      </div>
      <p v-if="riskByPlan.get(item.planId)" class="guide-risk">
        高风险 · 先核对扣款，建议暂停续费。<a :href="'../' + riskByPlan.get(item.planId)?.path">风险档案</a>
      </p>
      <a v-if="notices[item.planId]?.length" :href="'../history/' + item.planId + '/#timeline'">
        {{ notices[item.planId].length }} 条变更 · 最近 {{ notices[item.planId][0].date }} 调整{{ notices[item.planId][0].labels.join('、') }} →
      </a>
    </div>
    <template v-if="upcoming.length">
      <div class="guide-actions">
        <label>日历提醒 <select v-model="lead"><option v-for="n in [0,1,3,7]" :key="n" :value="n">{{ n ? '提前 ' + n + ' 天' : '续费当天' }}</option></select></label>
        <button class="chip" type="button" @click="calendar">导出续费日历</button>
      </div>
      <p class="guide-note">将 .ics 导入日历后由日历应用提醒。仅导出今天起的下一期，含名称和日期，不含金额。提前天数最多算到今天。更新后请核对旧提醒，避免重复。</p>
    </template>
  </section>
</template>
