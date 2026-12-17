<script setup lang="ts">
import { ref, nextTick, watch } from "vue";
import WorkloadChoice from "../picker/WorkloadChoice.vue";
import { currentWorkloadPreset, setWorkloadPreset } from "@app/calculator";
import { pickerState, serviceUiState, siteViewState } from "@state/app";
import { restorePreset } from "@app/service-actions";
import { accessValues, applyPickerPreset, pickerAccess } from "@app/picker";
import { navigateToSection } from "@app/navigation";
import { toolGroups } from "@domain/picker/tools";
import { validBudget } from "@domain/picker/purchase";
import { budgets, accesses } from "../picker/choices";
import { META, RATE_USD_CNY, PRICE_CHECKS } from '@generated/catalog';
import SiteStats from './SiteStats.vue';
import { chinaCalendarDay } from '@domain/table-format';

const entries = Object.values(PRICE_CHECKS.rows);
const pending = entries.filter((row) => row.status === 'unverified').length;
const retired = entries.filter((row) => row.status === 'retired').length;
const auditSummary = `价格逐条核查：${PRICE_CHECKS.checkedAt} · ${entries.length} 条记录，${entries.length - pending - retired} 条已确认（含询价），${pending} 条待核实，${retired} 条停售。待核实历史价仅保留作参考，不参与推荐与排行。`;
function search(event: Event) {
  const query = (event.currentTarget as HTMLFormElement).querySelector('input')!.value.trim();
  window.location.assign('./discover/' + (query ? '#find=' + encodeURIComponent(query) : ''));
}
const today = chinaCalendarDay();
const latestNews = __NEWS_PREVIEWS__.find(item => item.date <= today);

// 草稿留在首页，返回修改时仍能看见上一次提交的需求。
const activity = ref(currentWorkloadPreset());
const budget = ref("");
const amount = ref("");
const entry = ref<HTMLInputElement>();
const tool = ref(pickerState.tool);
const scope = ref(pickerAccess());
function readConditions() {
  activity.value = currentWorkloadPreset();
  const value = pickerState.budget;
  budget.value = budgets.some(([id]) => id === value) ? value : "custom";
  amount.value = budget.value === "custom" ? value : "";
  tool.value = pickerState.tool;
  scope.value = pickerAccess();
}
readConditions();
watch([() => pickerState.budget, () => pickerState.tool, pickerAccess, currentWorkloadPreset], () => {
  // 后退时地址可能没有条件，保留刚刚提交的草稿。
  if (siteViewState.selection !== "top") readConditions();
});
async function editBudget() {
  if (budget.value === "custom") {
    await nextTick();
    entry.value?.focus();
  }
}
async function resetBudget() {
  budget.value = "200";
  await nextTick();
  document.getElementById("startBudget")?.focus();
}
function recommend() {
  const value = budget.value === "custom" ? amount.value.trim().replace(/^0+(?=\d)/, "") : budget.value;
  if (!validBudget(value) || (budget.value === "custom" && value === "any")) {
    entry.value?.setCustomValidity("请输入 0 至 999999 的整数，填 0 查看免费套餐");
    entry.value?.reportValidity();
    return;
  }
  navigateToSection("#match");
  if (activity.value) setWorkloadPreset(activity.value);
  applyPickerPreset({ budget: value, ...accessValues(scope.value),
    tool: tool.value, billing: "M", priority: "fit" });
}
const shortcuts = [
  ["#free","先试免费","看看哪些能免费用","M12 8C3 -2 1 8 7 8h10c6 0 4-10-5 0ZM3 8h18v5H3zM5 13v8h14v-8m-7-5v13"],
  ["#table","对比价格","并排看各档实付","M4 20V9h6v11H4Zm10 0V4h6v16h-6Z"],
  ["#calculator","算算月费","订阅和 API 哪个省","M6 3h12q2 0 2 2v14q0 2-2 2H6q-2 0-2-2V5q0-2 2-2ZM8 7h8M8 12h.1m4 0h.1m4 0h.1M8 16h.1m4 0h.1m4 0h.1"],
] as const;
</script>
<template>
<section class="hero">
  <div class="landscape">
    <div class="hero-inner">
      <h1>选个适合你的 <span>AI 编程套餐</span></h1>
      <p class="hero-intro">选个接近你的用法，看看值不值得包月。</p>
      <form class="finder" aria-label="快速选套餐" @submit.prevent="recommend">
        <WorkloadChoice id="startUsage" :value="activity" @choose="activity = $event" />
        <div class="start-field">
          <label :for="budget === 'custom' ? 'startAmount' : 'startBudget'">月预算</label>
          <div v-if="budget === 'custom'" class="start-amount">
            <input id="startAmount" v-model="amount" ref="entry" autocomplete="off" placeholder="元 / 月" inputmode="numeric" @input="entry?.setCustomValidity('')" />
            <button type="button" class="linkish" @click="resetBudget">重选</button>
          </div>
          <select v-else id="startBudget" v-model="budget" @change="editBudget">
            <option v-for="[id, label] in budgets" :key="id" :value="id" :selected="id === budget">{{ label }}</option>
            <option value="custom">自填金额…</option>
          </select>
        </div>
        <div class="start-field">
          <label for="startTool">编程工具</label>
          <select id="startTool" v-model="tool">
            <option value="any">不限工具</option>
            <optgroup v-for="group in toolGroups" :key="group.label" :label="group.label">
              <option v-for="item in group.tools" :key="item.id" :value="item.id">{{ item.name }}</option>
            </optgroup>
            <option value="own">自家工具</option>
          </select>
        </div>
        <div class="start-field">
          <label for="startRegion">服务范围</label>
          <select id="startRegion" v-model="scope"><option v-for="[id, label] in accesses" :key="id" :value="id">{{ label }}</option></select>
        </div>
        <button type="submit" class="find-plans">查看推荐 <span aria-hidden="true">→</span></button>
      </form>
    </div>
  </div>
  <div class="home-paths">
    <button v-if="serviceUiState.presetSaved" type="button" class="chip" @click="restorePreset(true)">用上次保存的条件选套餐 →</button>
    <nav aria-label="常用任务">
      <a v-for="[href,title,description,icon] in shortcuts" :key="href" :href="href">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="icon" /></svg>
        <span><strong>{{ title }}</strong>{{ description }}</span>
      </a>
    </nav>
    <form role="search" action="./discover/" @submit.prevent="search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
      <input type="search" id="planLookup" aria-label="搜索套餐、工具或模型" maxlength="100" placeholder="搜索工具、型号或套餐" />
      <button type="submit">搜索</button>
    </form>
    <a v-if="latestNews" class="hero-news-pill" href="#dynamics">
      <span class="hero-news-tag">最新动态</span>
      <time :datetime="latestNews.date">{{ latestNews.date }}</time>
      <span class="hero-news-text" :title="latestNews.title">{{ latestNews.title }}</span>
      <span class="hero-news-more" aria-hidden="true">→</span>
    </a>
      <details class="hero-details" id="heroDetails">
        <summary id="heroDetailsSummary">数据覆盖与核价信息</summary>
        <p class="hero-meta">数据版本 <strong id="heroDate">{{ META.updated }}</strong> · 参考汇率 USD/CNY <span id="rateText">{{ RATE_USD_CNY }}</span></p>
        <p class="hero-meta" id="priceAuditSummary">{{ auditSummary }}</p>
        <site-stats></site-stats>
      </details>
  </div>
</section>
</template>
