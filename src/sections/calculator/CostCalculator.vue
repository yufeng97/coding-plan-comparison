<script setup lang="ts">
import "../../styles/features/estimate.css";
import { computed, inject, nextTick, onMounted, onBeforeUnmount, reactive, ref, shallowRef, watch } from "vue";
import { asyncPanel } from "../../components/async-panel";
import { USAGE_PARSER_UNAVAILABLE } from "@domain/usage-limits";
import { API_PRICES, isPriceConfirmed, priceCheckOf } from "@generated/catalog";
import { currencySymbol, displayModelName, planTitle, REGION_LABEL, safeLink } from "@domain/core";
import { fmtTok } from "@domain/metrics";
import { workloadVolume, apiForUsageModel, apiModelId, CALC_LIMITS, calculateCostScenarios, calculateWorkload, COST_PRESETS, COST_SCENARIOS, fmtCalcCNY, fmtCalcNative, matchesWorkloadPreset, officialCachePrice, outputSharePct, USAGE_IMPORT_MAX, USAGE_IMPORT_TOO_LARGE, validCalcValue, WORKLOAD_OPTIONS } from "@domain/workload";
import type { UsageSummary } from "@domain/usage-import";
import { APP_DEFAULTS, calcState, calcUiState, pickerState } from "@state/app";
import { pickerDefault } from "@state/picker";
import { validBudget } from "@domain/picker/purchase";
import { matchesApiRegion } from "@domain/picker/routes";
import { updateAppState } from "@browser/url-state";
import { calculatorView, effectiveWorkload, setWorkloadPreset, usageToCalculator } from "@app/calculator";
import MonthlyComparison from "./MonthlyComparison.vue";
import { navigateToSection } from "@app/navigation";
import { PICKER_TOOL_LABELS, applyPickerPreset } from "@app/picker";
import { targetValue } from "@browser/dom";
import { COST_CONTROLS, workloadAdvice } from "./cost-models";
withDefaults(defineProps<{ showCoverage?: boolean }>(), { showCoverage: true });
const UsageCoverage = asyncPanel("套餐额度对照", () => import("./UsageCoverage.vue"));
const UsageStatement = asyncPanel("账单明细", () => import("./UsageStatement.vue"), {
  refreshHint: "刷新后请重新打开示例或重新导入用量。",
});
const statement = shallowRef<{ usage: UsageSummary; days: number; model: string } | "sample" | null>(null);
type CostKey = keyof typeof COST_CONTROLS;
type NumberKey = Exclude<CostKey, "model">;
const prerender = inject("prerender", false);
const state = calcState;
const effective = computed(effectiveWorkload);
const draft = reactive({ ...effective.value });
const usageText = ref(""), usageFeedback = ref("");
let importRun = 0;
/* 文件读取和后台解析共用同一序号；更新条件、重置或卸载后，旧导入不能再覆盖当前输入。 */
function cancelUsageImport() { importRun++; usageFeedback.value = ""; }
function closeStatement() {
  statement.value = null;
  void nextTick(() => document.querySelector<HTMLButtonElement>(".statement-example")?.focus());
}
const regionLabel = computed(() => REGION_LABEL[pickerState.region as keyof typeof REGION_LABEL] || "不限地区");
/* 字段范围只来自 CALC_LIMITS（URL 校验同一份）；整数字段步长为 1。缓存单价单独渲染，因为标签与占位要写明币种。 */
const field = (key: NumberKey, label: string) => {
  const [min, max, integer] = CALC_LIMITS[key];
  return { key, label, min, max, integer, step: integer ? "1" : "any" };
};
const workloadFields = [field("requests", "每天请求数"), field("tokens", "每次总 tokens"), field("days", "每月使用天数"), field("input", "输入占比（%）"), field("cache", "输入缓存命中率（%）")];
const cacheField = field("cachePrice", "缓存命中单价");
const budgetField = field("budget", "月预算（人民币）");
const numberFields = [...workloadFields, cacheField, budgetField];
const models = computed(() => API_PRICES.filter((api) => isPriceConfirmed(api, "api")));
const selected = computed(() => models.value.find((api) => api.vendor + "|" + api.model === draft.model));
const officialCache = computed(() => officialCachePrice(selected.value));
const invalidKeys = computed(() => new Set(numberFields.filter((item) => !validCalcValue(item.key, draft[item.key])).map((item) => item.key)));
const valid = computed(() => invalidKeys.value.size === 0 && validCalcValue("model", draft.model));
const result = computed(() => valid.value ? calculateWorkload(draft, selected.value) : null);
/* 数字都合法但算不出结果，只剩一种情况：所填缓存单价高于普通输入单价。 */
const inputPrice = computed(() => selected.value ? (selected.value.cur === "CNY" ? selected.value.inCNY : selected.value.inUSD) : null);
const cacheTooHigh = computed(() => valid.value && !result.value && draft.cachePrice !== "" && inputPrice.value != null && Number(draft.cachePrice) > inputPrice.value);
const invalid = (key: NumberKey) => invalidKeys.value.has(key) || (key === "cachePrice" && cacheTooHigh.value);
const rangeText = (item: (typeof numberFields)[number]) => `${item.label}（${item.min}–${item.max}${item.integer ? " 的整数" : ""}）`;
const errorText = computed(() => {
  if (cacheTooHigh.value && selected.value) return `缓存命中单价不能高于普通输入单价 ${currencySymbol(selected.value.cur)}${inputPrice.value}/1M，请改小或留空。`;
  const wrong = numberFields.filter((item) => invalidKeys.value.has(item.key));
  return wrong.length ? `请输入有效数字：${wrong.map(rangeText).join("、")}。` : "请选择 API 模型并输入有效的工作量和预算。";
});
const advice = computed(() => {
  if (invalidKeys.value.size || cacheTooHigh.value) return "";
  if (calcUiState.usage === "mixed") return "导入总量无法全部归到一个已核价模型。请按模型分别核对，费用仅供单模型试算。";
  if (calcUiState.usage === "unknown") return "尚未确认这些用量属于当前模型。可选择实际模型，或确认用当前模型试算。";
  if (!calcUiState.usage && !workloadFields.some(({ key }) => state[key] !== APP_DEFAULTS.calc[key])) return "";
  const model = selected.value ? apiModelId(selected.value) : pickerDefault.value?.model || "";
  const monthlyM = workloadVolume(draft);
  return workloadAdvice(model, monthlyM, draft);
});
const scenarios = computed(() => selected.value && result.value ? calculateCostScenarios(draft, selected.value) : []);
const cacheText = computed(() => {
  if (!result.value || !selected.value) return "";
  const r = result.value, noCache = "无缓存时约 " + fmtCalcCNY(r.noCacheCNY) + "/月。";
  return r.cacheBasis === "official" ? `缓存命中按官方单价 ${currencySymbol(selected.value.cur)}${r.cachePrice}/1M 计费（不含缓存写入或存储费），${noCache}可在输入框改填。`
    : r.cacheBasis === "custom" ? "缓存命中按所填单价计费，" + noCache
    : "该模型未录入官方缓存单价，缓存命中率暂不生效，按普通输入价估算；填写官网缓存价后可计算节省。";
});
/* 读屏只播报一句结论；完整明细在下方，不随每次按键整段朗读。 */
const liveSummary = computed(() => result.value && selected.value
  ? `预计月费约 ${fmtCalcCNY(result.value.costCNY)}，${result.value.costCNY > Number(draft.budget) ? "超出月预算" : "在月预算内"}。`
  : errorText.value);
watch(effective, (current, previous) => {
  for (const key of Object.keys(current) as (keyof typeof state)[]) {
    if (current[key] !== previous[key]) draft[key] = current[key];
  }
});
function syncDraft() { cancelUsageImport(); statement.value = null; Object.assign(draft, effective.value); }
onMounted(() => {
  calculatorView.render = syncDraft;
  calculatorView.advice = () => advice.value;
});
onBeforeUnmount(() => { cancelUsageImport(); calculatorView.render = undefined; calculatorView.advice = undefined; });
function syncScenario() {
  const match = Object.entries(COST_SCENARIOS).find(([, scenario]) => scenario.input === state.input && scenario.cache === state.cache);
  state.scenario = match ? match[0] : APP_DEFAULTS.calc.scenario;
}
function input(key: CostKey, value: string) {
  cancelUsageImport();
  const changedModel = key === "model" && value !== draft.model;
  draft[key] = value;
  /* 用户开始改数后，「按我的用量核对」带入时的说明不再适用。 */
  calcUiState.feedback = "";
  if (!validCalcValue(key, value)) return;
  updateAppState(() => {
    if (workloadFields.some(field => field.key === key)) {
      if (calcUiState.usage !== "mixed" && calcUiState.usage !== "unknown") calcUiState.usage = "input";
    } else if (!calcUiState.usage || (key === "model" && ["mixed", "unknown"].includes(calcUiState.usage))) {
      calcUiState.usage = "example";
    }
    state[key] = value;
    if (changedModel) state.cachePrice = draft.cachePrice = "";
    if (key === "cachePrice" && value !== "" && !state.model) state.model = draft.model;
    if (key === "input" || key === "cache") syncScenario();
  });
}
function choosePreset(id: string) { cancelUsageImport(); setWorkloadPreset(id); Object.assign(draft, COST_PRESETS[id]); }
function findPlan() {
  navigateToSection("#match");
  applyPickerPreset({ priority: "fit", budget: draft.budget, task: state.model ? "both" : pickerState.task });
}
function chooseScenario(id: string) {
  cancelUsageImport();
  const scenario = COST_SCENARIOS[id];
  const values = { input: scenario.input, cache: scenario.cache, scenario: id };
  updateAppState(() => { if (!calcUiState.usage) calcUiState.usage = "example"; Object.assign(state, values); Object.assign(draft, values); });
}
function scenarioActive(id: string) { const scenario = COST_SCENARIOS[id]; return state.scenario === id && draft.input === scenario.input && draft.cache === scenario.cache; }
function reset() { calcUiState.feedback = ""; usageText.value = ""; updateAppState(() => { calcUiState.usage = ""; pickerState.routine = ""; pickerState.reserve = "auto"; Object.assign(state, APP_DEFAULTS.calc); syncDraft(); }); }
function applyUsage(usage: UsageSummary, single = false) {
  const snapshot = single && statement.value !== "sample" ? statement.value : null;
  const days = snapshot ? String(snapshot.days) : state.days;
  const values = usageToCalculator(usage, { ...state, days });
  /* 主要模型占七成以上才换成对应的 API 牌价；混用多个模型时保留计算器当前模型。 */
  const api = usage.modelShare >= 0.7 ? apiForUsageModel(usage.model, snapshot?.model ?? draft.model, pickerState.region) : null;
  const model = api ? api.vendor + "|" + api.model : "";
  updateAppState(() => {
    calcUiState.usage = single && statement.value === "sample" ? "example" : !usage.model ? "unknown" : usage.modelShare < 1 ? "mixed" : !api ? "unknown" : "input";
    Object.assign(state, values); Object.assign(draft, values);
    if (model) {
      if (single || draft.model !== model) state.cachePrice = draft.cachePrice = "";
      state.model = draft.model = model;
    }
    syncScenario();
  });
  if (single) {
    calcUiState.feedback = `已单独带入 ${usage.model}，其余型号不计入本次试算。`;
    void nextTick(() => document.getElementById("costModel")?.focus());
    return;
  }
  calcUiState.feedback = "";
  statement.value = { usage, days: Number(values.days), model: draft.model };
  const period = usage.activeDays ? `${usage.activeDays} 个有用量的日子` : usage.months ? `${usage.months} 个月` : "导入的记录";
  const modelNote = !usage.model ? ""
    : api ? `主要模型 ${usage.model} 已对应 ${api.vendor} · ${displayModelName(apiModelId(api))} 的 API 牌价。`
    : usage.modelShare >= 0.7 ? `主要模型 ${usage.model} 没有精确匹配的 API 牌价，保留计算器当前模型。`
    : "记录里混用了多个模型，保留计算器当前模型。";
  usageFeedback.value = `已导入 ${period}：共 ${fmtTok(usage.total / 1e6)} tokens，输入占比 ${values.input}%，缓存命中 ${values.cache}%`
    + (usage.cacheWrite ? `（另有缓存写入 ${fmtTok(usage.cacheWrite / 1e6)}，计入输入、未单独计价）` : "")
    + `。已换算为每天 ${values.requests} 次 × ${values.tokens} tokens × ${values.days} 天。` + modelNote;
}
/* 大文件在 Worker 里解析，期间显示进度；较早的导入结果在新导入开始后丢弃。 */
async function importUsage(texts: string | string[], run = ++importRun) {
  if (run !== importRun) return;
  const list = typeof texts === "string" ? [texts] : texts;
  usageFeedback.value = `正在解析 ${list.length} 份记录…`;
  try {
    const { parseUsageInBackground } = await import("@browser/usage-parser").catch(() => {
      throw new Error(USAGE_PARSER_UNAVAILABLE);
    });
    if (run !== importRun) return;
    const usage = await parseUsageInBackground(list);
    if (run === importRun) applyUsage(usage);
  }
  catch (error) {
    if (run === importRun) usageFeedback.value = error instanceof Error ? error.message : String(error);
    return;
  }
}
/* 文件与文件夹两种入口共用：文件夹里只读 .json / .jsonl（Claude Code 按项目、Codex 按日期分子目录保存日志）。 */
async function importFile(event: Event) {
  const run = ++importRun;
  const picker = event.target as HTMLInputElement;
  /* 文件选择框已按 accept 过滤；选整个文件夹时会带上其他文件，只保留 JSON / JSONL。 */
  const fromFolder = picker.hasAttribute("webkitdirectory");
  const chosen = Array.from(picker.files ?? []).filter((file) => !fromFolder || /\.jsonl?$/i.test(file.name || ""));
  /* 清空选择，同一个文件修改后再次选择也能触发导入。 */
  picker.value = "";
  if (!chosen.length) { usageFeedback.value = "所选位置没有 .json 或 .jsonl 文件。"; return; }
  if (chosen.reduce((n, file) => n + file.size, 0) > USAGE_IMPORT_MAX) { usageFeedback.value = USAGE_IMPORT_TOO_LARGE; return; }
  usageFeedback.value = `正在读取 ${chosen.length} 份记录…`;
  /* 多份日志合并统计；文本框只回显能完整放下的内容，避免再次点击时导入截断的数据。 */
  let contents: string[];
  try { contents = await Promise.all(chosen.map((file) => file.text())); }
  catch { if (run === importRun) usageFeedback.value = "无法读取这个文件，请改为粘贴内容。"; return; }
  if (run !== importRun) return;
  usageText.value = contents.length === 1 && contents[0]!.length <= 20000 ? contents[0]! : "";
  await importUsage(contents, run);
}
</script>
<template>
  <details class="method-box cost-calculator" id="costCalculator" open>
    <summary>按用量估算月费</summary>
    <p id="costFeedback" class="table-feedback" role="status" aria-live="polite">{{ calcUiState.feedback }}</p>
    <p id="costDefaultPlan" v-if="pickerDefault">选购默认方案 · {{ planTitle(pickerDefault.plan) }} · {{ pickerDefault.modelLabel }} · {{ pickerDefault.terms }}</p>
    <p v-else id="costDefaultPlan">当前选购条件没有默认套餐，可选择 API 模型单独算账。</p>
    <div class="trial">
      <div class="cost-choices">
        <fieldset id="costPresets">
          <legend>工作量预设</legend>
          <div class="service-actions">
            <button v-for="[id, label] in WORKLOAD_OPTIONS" :key="id" type="button" class="chip" :class="{ active: matchesWorkloadPreset(draft, id) }" :data-cost-preset="id" :aria-pressed="matchesWorkloadPreset(draft, id)" @click.stop="choosePreset(id)">{{ label }}</button>
          </div>
        </fieldset>
        <fieldset id="costScenarios">
          <legend>费用情景</legend>
          <div class="service-actions">
            <button v-for="(scenario, id) in COST_SCENARIOS" :key="id" type="button" class="chip" :class="{ active: scenarioActive(id) }" :data-cost-scenario="id" :aria-pressed="scenarioActive(id)" @click.stop="chooseScenario(id)">{{ scenario.label }}情景</button>
          </div>
        </fieldset>
        <p class="trial-hint">先选最接近的用量，再切换费用情景看差价。下方可以改成自己的数据。</p>
      </div>
      <MonthlyComparison v-if="!prerender && !invalidKeys.size && !cacheTooHigh" :state="draft" />
    </div>
    <div class="trial-data">
      <h3>换成我的用量</h3>
      <details class="usage-import" id="usageImport">
        <summary>导入 ccusage 或会话日志（可选）</summary>
        <p class="maintenance-meta">核对整月用量请运行 <code>npx ccusage@latest monthly --json</code>（Codex 用 <code>npx @ccusage/codex@latest monthly --json</code>），粘贴结果或选择 JSON 文件。按日估算可将 <code>monthly</code> 改为 <code>daily</code>，也可以直接选择 Claude Code（<code>~/.claude/projects</code>）或 Codex（<code>~/.codex/sessions</code>）的 <code>.jsonl</code> 会话日志，可多选，或整个选择日志文件夹。只读取 token 计数、日期和模型名，数据在本页解析，不会上传。</p>
        <label class="usage-import-field">ccusage JSON 或会话日志<textarea id="usageImportText" rows="5" spellcheck="false" placeholder='{"daily":[{"date":"2026-10-01","inputTokens":…}]}' v-model="usageText" @input="cancelUsageImport"></textarea></label>
        <div class="service-actions">
          <label class="chip usage-import-file">选择文件（可多选）<input type="file" id="usageImportFile" accept=".json,.jsonl,application/json" multiple @change="importFile"></label>
          <label class="chip usage-import-file">选择日志文件夹<input type="file" id="usageImportFolder" webkitdirectory multiple @change="importFile"></label>
          <button type="button" class="chip" id="usageImportBtn" @click="importUsage(usageText)">导入并计算</button>
        </div>
        <p id="usageImportFeedback" class="table-feedback" role="status" aria-live="polite">{{ usageFeedback }}</p>
      </details>
      <button v-if="!statement" type="button" class="linkish statement-example" @click="statement = 'sample'">试看一份双模型账单与降档建议 →</button>
      <UsageStatement v-else :source="statement" @close="closeStatement" @choose="applyUsage($event, true)" />
    </div>
    <h3 class="single-trial" v-if="statement">单型号试算 · {{ draft.model.split('|').at(-1) || "请选择型号" }}</h3>
    <form id="costForm" class="cost-form" @submit.prevent>
      <label class="cost-model">API 模型<select id="costModel" class="select" :value="draft.model" @change="input('model', targetValue($event))"><option v-if="!draft.model" value="" disabled selected>暂无匹配报价，可选择对照模型</option><option v-for="api in models" :key="api.vendor + api.model" :selected="draft.model === api.vendor + '|' + api.model" :value="api.vendor + '|' + api.model">{{ api.vendor }} · {{ displayModelName(apiModelId(api)) }}</option></select></label>
      <label v-for="item in workloadFields" :key="item.key">{{ item.label }}<input :id="COST_CONTROLS[item.key]" type="number" :min="item.min" :max="item.max" :step="item.step" :value="draft[item.key]" :aria-invalid="invalid(item.key) ? 'true' : undefined" @input="input(item.key, targetValue($event))"></label>
      <label>
        <span>{{ cacheField.label }}（<span id="costCacheUnit">{{ selected?.cur === 'CNY' ? "人民币" : selected?.cur === 'USD' ? "美元" : selected?.cur || "原币" }}</span> / 1M，选填）</span>
        <input :id="COST_CONTROLS.cachePrice" :disabled="!selected" type="number" :min="cacheField.min" :max="cacheField.max" :step="cacheField.step" :value="draft.cachePrice" :aria-invalid="invalid('cachePrice') ? 'true' : undefined" :placeholder="officialCache != null && selected ? `留空采用官方 ${currencySymbol(selected.cur)}${officialCache}` : '未录入官方价，留空按普通输入价'" @input="input('cachePrice', targetValue($event))">
      </label>
      <label>{{ budgetField.label }}<input :id="COST_CONTROLS.budget" type="number" :min="budgetField.min" :max="budgetField.max" :step="budgetField.step" :value="draft.budget" :aria-invalid="invalid('budget') ? 'true' : undefined" @input="input('budget', targetValue($event))"><small v-if="pickerState.budget === 'any' && !state.budget">¥200 仅供 API 试算；套餐预算不限。</small></label>
      <button type="button" class="chip" id="costResetBtn" @click="reset">恢复计算默认值</button>
    </form>
    <p id="costSummaryLive" class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ liveSummary }}</p>
    <div id="costResult" class="cost-result">
      <section v-if="!prerender && advice" class="usage-decision" aria-labelledby="usageDecisionTitle">
        <h3 id="usageDecisionTitle">{{ calcUiState.usage === "example" ? (pickerState.routine ? "按问答估算选套餐" : "按示例用量选套餐") : "按当前用量选套餐" }}</h3>
        <p id="usageDecision" role="status">{{ advice }}</p>
          <button v-if="validBudget(draft.budget) && !['mixed', 'unknown'].includes(calcUiState.usage)" class="chip" type="button" @click="findPlan">用这份用量选套餐 →</button>
        <button v-if="selected && (calcUiState.usage === 'unknown' || calcUiState.usage === 'mixed')" type="button" class="chip" @click="input('model', draft.model)">按当前模型试算全部用量</button>
        <p v-if="calcUiState.usage === 'mixed' || calcUiState.usage === 'unknown'" class="maintenance-meta">单型号套餐额度对照已暂停。下方金额仅模拟全部用量由当前型号承担，不代表分项账单。</p>
        <p v-else class="maintenance-meta">是否更省还要对照 API 账单，滚动窗口和共享额度需单独确认。</p>
      </section>
      <template v-if="!prerender && result && selected">
        <div class="cost-kpis">
          <div class="cost-kpi">
            <span class="cost-kpi-label">预计月费</span>
            <strong class="cost-kpi-val">{{ currencySymbol(selected.cur) + fmtCalcNative(result.costNative) }}</strong>
            <span class="cost-kpi-sub">≈ {{ fmtCalcCNY(result.costCNY) }}</span>
          </div>
          <div class="cost-kpi">
            <span class="cost-kpi-label">月总用量与均摊</span>
            <strong class="cost-kpi-val">{{ fmtTok(result.monthlyM) }} <small>总 tokens/月</small></strong>
            <span class="cost-kpi-sub">按每月 {{ draft.days }} 个使用日、每天 {{ draft.requests }} 次请求，每个使用日约 {{ fmtCalcCNY(result.costCNY / Number(draft.days)) }}<template v-if="Number(draft.requests) > 0">，每次约 {{ fmtCalcCNY(result.costCNY / Number(draft.days) / Number(draft.requests)) }}</template>。</span>
          </div>
          <div class="cost-kpi" :class="result.costCNY > Number(draft.budget) ? 'is-over' : 'is-ok'">
            <span class="cost-kpi-label">月预算核对</span>
            <strong class="cost-kpi-val">{{ result.costCNY > Number(draft.budget) ? "当前工作量超出月预算。" : "当前工作量在月预算内。" }}</strong>
            <span class="cost-kpi-sub">{{ result.monthlyBudgetM == null ? "当前单价为零，预算不构成token上限" : `预算可覆盖约 ${fmtTok(result.monthlyBudgetM)} 总 tokens/月` }}。{{ result.costCNY <= Number(draft.budget) ? `月预算剩余约 ${fmtCalcCNY(Number(draft.budget) - result.costCNY)}` : `月预算需补约 ${fmtCalcCNY(result.costCNY - Number(draft.budget))}` }}。</span>
          </div>
          <div class="cost-kpi">
            <span class="cost-kpi-label">工作量上下浮动 20% 时约</span>
            <strong class="cost-kpi-val">{{ fmtCalcCNY(result.costCNY * 0.8) }}–{{ fmtCalcCNY(result.costCNY * 1.2) }}/月</strong>
            <span class="cost-kpi-sub">上方费用按当前输入 {{ draft.input }}% / 输出 {{ outputSharePct(draft.input) }}%、输入缓存命中 {{ draft.cache }}% 计算。</span>
          </div>
        </div>
        <p class="cost-note-line">{{ cacheText }}</p>
        <p class="cost-note-line">工具与地区沿用「帮我选」：{{ PICKER_TOOL_LABELS[pickerState.tool] || "不限工具" }} · {{ regionLabel }}。这里估算所选模型的 API 推理账单，工具订阅、税费和支付手续费需另行核对；套餐内额度不能直接抵扣 API 账单。</p>
        <div class="cost-scenario-results">
          <table class="mini-table">
            <caption>三种示例计费情景（总工作量上下浮动 20%）</caption>
            <thead><tr><th scope="col">情景与假设</th><th scope="col">基准月费</th><th scope="col">月费范围</th></tr></thead>
            <tbody>
              <tr v-for="scenario in scenarios" :key="scenario.id" :data-cost-scenario-result="scenario.id">
                <th scope="row">{{ scenario.label }}：输入 {{ scenario.input }}% / 输出 {{ outputSharePct(scenario.input) }}%，输入缓存 {{ scenario.cache }}%</th>
                <td>{{ fmtCalcCNY(scenario.costCNY) }}</td>
                <td>{{ fmtCalcCNY(scenario.lowCNY) }}–{{ fmtCalcCNY(scenario.highCNY) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>轻度、日常、重度及三种情景都是可编辑的示例假设，不代表真实用户用量，也不是费用预测或套餐额度承诺。典型沿用页面的 80% 输入 / 95% 缓存基准；三个情景使用同一缓存单价，未填写且未录入官方缓存价时按普通输入价计费。范围只模拟总工作量 ±20%，不包含价格变动、动态限流、工具费和税费。牌价核查 {{ priceCheckOf(selected, 'api')?.checkedAt || "未核实" }}<template v-if="safeLink(selected.url)"> · <a :href="safeLink(selected.url)" target="_blank" rel="noopener">官网计费规则</a></template></p>
        <UsageCoverage v-if="showCoverage && matchesApiRegion(selected, pickerState) && calcUiState.usage !== 'mixed' && calcUiState.usage !== 'unknown'" :result="result" :state="draft" :model="apiModelId(selected)" />
      </template>
      <p v-else-if="!prerender" class="cost-error">{{ errorText }}</p>
    </div>
  </details>
  <p class="maintenance-meta"><a href="./subscriptions/">管理多笔订阅与 API 支出，生成消费体检报告 →</a></p>
</template>
