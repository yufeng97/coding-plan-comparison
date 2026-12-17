<script setup lang="ts">
import { computed, ref, nextTick, watch, onMounted, onBeforeUnmount } from "vue";
import { pickerState, siteViewState, calcState, calcUiState } from "@state/app";
import { updateAppState } from "@browser/url-state";
import { answerLabel, questionAt, topics, routineNotes } from "@domain/picker/routine-questions";
import { estimateRoutine, validRoutine, routinePreferences } from "@domain/picker/routine";
import { fmtTok } from "@domain/metrics";
import { workloadVolume } from "@domain/workload";
import { currentWorkloadPreset } from "@app/calculator";
import RoutineQuestion from "./RoutineQuestion.vue";
import { accessValues, applyPickerPreset, pickerAccess } from "@app/picker";
import { navigateToSection } from "@app/navigation";
import { toolGroups } from "@domain/picker/tools";
import { validBudget } from "@domain/picker/purchase";
import { budgets, accesses } from "../picker/choices";

const props = defineProps<{ start: number }>();
const REVIEW = 6;
const step = ref(props.start < 0 ? REVIEW : 1);
const editing = ref(false);
const shortcut = ref(props.start < 0 && !pickerState.routine);
const answers = ref([Math.max(0, props.start), 0, 0, 0, 0, 0]);
function setAnswers(value: string) {
  answers.value = value.slice(2).split("").map(Number);
  shortcut.value = false;
}
if (props.start < 0 && pickerState.routine) setAnswers(pickerState.routine);
const beginner = computed(() => answers.value[0] === 4);
const total = computed(() => beginner.value ? 4 : (answers.value[4] ?? 0) > 1 ? 6 : 5);
const code = computed(() => "v1" + answers.value.join(""));
const manual = computed(() => (!!calcUiState.usage && calcUiState.usage !== "example")
  || (!calcUiState.usage && !currentWorkloadPreset()));
const useEstimate = ref(false);
watch(() => calcUiState.usage, () => { useEstimate.value = false; });
const estimate = computed(() => estimateRoutine(code.value));
function choose(value: number) {
  if (value < 0) {
    shortcut.value = true;
    step.value = REVIEW;
    return;
  }
  shortcut.value = false;
  const previousTotal = total.value;
  answers.value[step.value] = value;
  if (beginner.value) answers.value[4] = 0;
  if (total.value < 6) answers.value[5] = 0;
  const next = step.value + 1;
  // 修改答案时，只补答新出现的问题。
  step.value = editing.value ? (total.value > previousTotal ? previousTotal : REVIEW)
    : next < total.value ? next : REVIEW;
  editing.value = false;
}
function focusQuestion() {
  if (siteViewState.selection !== "top") return;
  const title = document.getElementById("routineTitle");
  title?.focus({ preventScroll: true });
  if (title && title.getBoundingClientRect().top < 95)
    title.scrollIntoView({ block: "center" });
}
watch(step, focusQuestion, { flush: "post" });

const budget = ref("");
const amount = ref("");
const entry = ref<HTMLInputElement>();
const tool = ref(pickerState.tool);
const scope = ref(pickerAccess());
function readConditions() {
  const value = pickerState.budget;
  budget.value = budgets.some(([id]) => id === value) ? value : "custom";
  amount.value = budget.value === "custom" ? value : "";
  tool.value = pickerState.tool;
  scope.value = pickerAccess();
}
readConditions();
watch([() => pickerState.budget, () => pickerState.tool, pickerAccess, () => pickerState.routine], () => {
  // 后退时地址可能没有条件，保留刚刚提交的草稿。
  if (siteViewState.selection !== "top") {
    readConditions();
    if (pickerState.routine) setAnswers(pickerState.routine);
  }
});
// 同一地址内逐步记录草稿。只有提交后才会将条件放入分享链接。
function remember(push = false, at = step.value) {
  const interview = { at, editing: editing.value, code: code.value, shortcut: shortcut.value,
    budget: budget.value, amount: amount.value, tool: tool.value, scope: scope.value };
  try {
    if (push) history.pushState({ interview }, "");
    else history.replaceState({ ...history.state, interview }, "");
  } catch { /* file:// 或不支持历史写入时仍可在页内来回修改。 */ }
}
function restoreDraft() {
  const draft = history.state?.interview;
  if (!draft || !validRoutine(draft.code) || !Number.isInteger(draft.at) || draft.at < 0 || draft.at > REVIEW) return false;
  setAnswers(draft.code);
  step.value = draft.at;
  editing.value = draft.editing;
  shortcut.value = draft.shortcut;
  budget.value = draft.budget;
  amount.value = draft.amount;
  tool.value = draft.tool;
  scope.value = draft.scope;
  return true;
}
onMounted(() => {
  if (!restoreDraft() && siteViewState.selection === "top") {
    if (props.start >= 0 || (!pickerState.routine && pickerState.priority !== "fit")) {
      remember(false, 0);
      remember(true);
    } else remember();
  }
  window.addEventListener("popstate", restoreDraft);
  focusQuestion();
});
onBeforeUnmount(() => window.removeEventListener("popstate", restoreDraft));
function nextQuestion(value: number) {
  const at = step.value, wasEditing = editing.value;
  choose(value);
  if (!wasEditing && step.value > at) {
    remember(false, at);
    remember(true);
  } else remember();
}
function editAnswer(index: number) {
  remember();
  editing.value = true;
  step.value = index;
  remember(true);
}
function previous() {
  if (step.value === REVIEW) step.value = shortcut.value ? 0 : total.value - 1;
  else step.value = editing.value ? REVIEW : step.value - 1;
  editing.value = false;
  remember();
}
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
  const routine = shortcut.value ? "" : code.value;
  if (budget.value === "custom") amount.value = value;
  remember();
  navigateToSection("#match");
  updateAppState(() => {
    if (routine && (!manual.value || useEstimate.value)) {
      Object.assign(calcState, estimateRoutine(routine).values);
      calcUiState.usage = "example";
      calcUiState.feedback = "";
    }
    applyPickerPreset({ ...routinePreferences(routine, pickerState), budget: value, ...accessValues(scope.value),
      tool: tool.value, billing: "M", priority: "fit" });
  });
}
</script>
<template>
  <RoutineQuestion v-if="step < REVIEW" :key="step" :step="step" :total="total"
    :selected="answers[step]" :editing="editing" :question="questionAt(step, beginner)" @choose="nextQuestion" @back="previous" />
  <section v-else class="interview review-answers" aria-labelledby="routineTitle">
    <h2 id="routineTitle" tabindex="-1">最后，确认预算和工具</h2>
    <div v-if="!shortcut" class="answer-list">
      <button v-for="(label, i) in topics.slice(0, total)" :key="label" type="button"
        :aria-label="'修改' + label + '，' + answerLabel(i, answers[i]!)" @click="editAnswer(i)">
        {{ label }} <b>{{ answerLabel(i, answers[i]!) }}</b>
      </button>
    </div>
    <div v-if="manual && (!useEstimate || shortcut)" class="usage-preview">
      沿用算账页的用量，保留已选型号。
      <button v-if="!shortcut" type="button" class="linkish" @click="useEstimate = true">改用问答估算</button>
    </div>
    <details v-else-if="!shortcut" class="usage-preview">
      <summary>粗估每月 {{ fmtTok(estimate.monthlyM) }} tokens · 怎么算的？</summary>
      {{ routineNotes(code, false).basis }}
      <button v-if="manual" type="button" class="linkish" @click="useEstimate = false">恢复算账页的用量</button>
    </details>
    <p v-else class="usage-preview">先用每月 {{ fmtTok(workloadVolume(calcState)) }} tokens 的示例试算，可在算账页调整。</p>
      <form class="finder" aria-label="快速选套餐" @submit.prevent="recommend">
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
    <div class="question-actions">
      <button type="button" @click="previous">← {{ shortcut ? '从第一题开始' : '上一步' }}</button>
      <a href="#usageImportText">用真实账单估算 →</a>
    </div>
  </section>
</template>

<style>
.review-answers { max-width: 850px; }
.review-answers h2 { margin-top: 0; }
.answer-list { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
.answer-list button {
  color: var(--muted); border: 1px solid var(--line); border-radius: 10px; padding: 9px 12px;
  font: 14px var(--sans); cursor: pointer; background: var(--panel);
}
.answer-list b { color: var(--ink); }
.answer-list button:hover, .answer-list button:hover b { color: var(--accent); border-color: currentColor; }
.usage-preview { font-size: 14px; margin: 14px auto; color: var(--muted); max-width: 580px; }
.usage-preview summary { cursor: pointer; color: var(--accent); }
.finder {
  display: grid; grid-template-columns: .94fr 1fr 1.18fr auto; align-items: center; text-align: left;
  background: var(--panel-2); padding: 12px; border-radius: 16px;
}
.start-field { min-width: 0; padding: 0 22px; }
.start-field + .start-field { border-left: 1px solid var(--line); }
.start-field label { display: block; color: var(--muted); font-size: 14px; }
.start-field select, .start-field input {
  width: 100%; background: transparent; border: none; border-radius: 5px;
  font: 700 17px/1.4 var(--sans); color: var(--ink); min-height: 34px;
}
.start-field select { cursor: pointer; margin-left: -4px; }
.start-field:hover select { color: var(--accent); }
.start-field option, .start-field optgroup { background: var(--panel); color: var(--ink); font-size: 15px; }
.start-amount { display: flex; align-items: center; gap: 12px; }
.start-amount input { min-width: 0; }
.start-amount button { flex-shrink: 0; }
.find-plans {
  background: var(--brand-button); color: var(--on-brand-button); border: none; border-radius: 15px;
  padding: 0 30px; height: 64px; font: 700 18px var(--sans); cursor: pointer;
}
.find-plans span { margin-left: 8px; }
.find-plans:hover { background: var(--brand-button-hover); }
@media (max-width: 940px) {
  .start-field { padding: 0 12px; }
  .start-field select { font-size: 16px; }
  .find-plans { padding: 0 18px; }
}
@media (max-width: 860px) {
  .review-answers { max-width: 510px; }
  .answer-list button { font-size: 13px; padding: 9px; }
  .finder { display: flex; flex-direction: column; align-items: stretch; border-radius: 20px; padding: 6px 16px 16px; max-width: 440px; }
  .start-field { display: flex; align-items: center; justify-content: space-between; padding: 5px 0; gap: 10px; }
  .start-field + .start-field { border: 0; border-top: 1px solid var(--line); }
  .start-field label { flex-shrink: 0; }
  .start-field select, .start-field input { min-width: 0; min-height: 44px; text-align: right; text-align-last: right; font-size: 16px; }
  .find-plans { margin-top: 9px; height: 50px; font-size: 17px; border-radius: 12px; }
}
</style>
