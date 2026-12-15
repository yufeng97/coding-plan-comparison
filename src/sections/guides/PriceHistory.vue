<script setup lang="ts">
import { historySummary } from "@domain/plan-history";
import { pickerMoney } from "@domain/picker/payment";
import { safeLink } from "@domain/core";
import { isOneTimePlan, isFourWeekPlan } from "@generated/catalog";

const { plan, changes, through } = defineProps<{plan: Plan; changes: MaintenanceChange[]; through: string}>();
const { events, prices, current, floor, difference, gap } = historySummary(plan,changes,through);
const price = (n: number) => pickerMoney(n, plan.cur);
const unit = (isOneTimePlan(plan) ? "一次性" : isFourWeekPlan(plan) ? "每 4 周" : "月付") + (plan.seat ? "每席" : "");
const latest = prices[0];
</script>

<template>
  <section aria-labelledby="timeline">
    <h2 id="timeline">价格与权益历史</h2>
    <div class="spend-summary">
      <div><span>当前{{ unit }}目录价</span><strong>{{ current == null ? "暂无报价" : price(current) }}</strong></div>
      <div><span>可比记录最低价</span><strong>{{ floor == null ? "记录不足" : price(floor) }}</strong></div>
      <div><span>当前高于记录最低价</span><strong>{{ difference == null ? "无法比较" : price(difference) }}</strong></div>
    </div>
    <p class="guide-note" v-if="latest">最近同口径调价 · {{ latest.date }} · {{ price(latest.before) }} → {{ price(latest.after) }}</p>
    <p class="guide-note">截至 {{ through }}。只比较与当前报价衔接的同币种、同周期、同席位记录，年付折扣和续费条款单列。没有记录的日期无法判断价格和权益。</p>
    <p v-if="gap" class="guide-risk">更早记录的计价口径变化或报价不连续，已停止回溯。</p>
    <p v-if="!events.length">尚无已确认变更，续费前请核对官网。</p>
    <template v-else>
      <div id="historyWindow" hidden class="guide-actions" role="group" aria-label="显示历史范围">
        <button v-for="days in [0,30,90]" :key="days" type="button" class="chip" :aria-pressed="!days" :data-window="days">{{ days ? '近 ' + days + ' 天' : '全部记录' }}</button>
      </div>
      <p id="historyStatus" class="guide-note" role="status">共 {{ events.length }} 条记录</p>
      <article v-for="event in events" :key="event.changeId" class="guide-card history-event" :data-age="event.age">
        <div class="guide-split">
          <h3><time>{{ event.checkedAt }}</time> · {{ event.tags.join("、") }}</h3>
          <a v-for="(url, i) in event.sourceUrls.filter(u=>safeLink(u))" :key="url" :href="safeLink(url)" target="_blank" rel="noopener">核查来源 {{ i+1 }} ↗</a>
        </div>
        <div class="field-diff" v-for="f in event.display.fields" :key="f.label">
          <b>{{ f.label === '月付价' ? '当期目录价' : f.label }}</b>
          <span v-if="!event.display.addition">原为 {{ f.before }}</span>
          <span>{{ event.display.addition ? '收录时' : '调整为' }} {{ f.after }}</span>
        </div>
        <p v-if="!event.display.fields.length" class="guide-note">该记录仅涉及目录关联信息。</p>
      </article>
    </template>
  </section>
</template>
