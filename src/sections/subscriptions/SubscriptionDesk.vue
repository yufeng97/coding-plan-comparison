<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { PLANS, RATE_INR_CNY, RATE_USD_CNY } from "@generated/catalog";
import { annualCost, localDay, money, parseLedger, periods, reviewSubscription, spendingReport, type Subscription, type Ledger, type SavedReview } from "@domain/subscriptions";
import { LEDGER_KEY, loadLedger, saveLedger, downloadFile, reportImage } from "@browser/subscription-files";
import SubscriptionForm from "./SubscriptionForm.vue";
import RenewalList from "./RenewalList.vue";
import type { ChangeNotice } from "@domain/plan-history";
import { nextRenewal } from "@domain/renewals";
import UsageReview from "./UsageReview.vue";

defineProps<{ notices: Record<string, ChangeNotice[]>; through: string }>();
const restoreVersion = ref(0);
const start = loadLedger();
const saved = ref(start.ledger);
const warning = ref(start.warning);
const feedback = ref("");
const selected = ref<string[]>([]);
const initial = new URLSearchParams(location.hash.slice(1)).get("add");
const initialPlan = ref(PLANS.find(p => p.id === initial)?.id || "");
const showForm = ref(!!initialPlan.value);
const editing = ref<Subscription>();
const removing = ref("");
const pending = ref<Ledger>();
const container = ref<HTMLElement>();
const addButton = ref<HTMLButtonElement>();
const today = ref(localDay());
const report = computed(() => spendingReport(saved.value.items, selected.value, today.value));
const rows = computed(() => saved.value.items.map(item => ({item, ...reviewSubscription(item, saved.value.items)})));
const previous = computed(() => saved.value.reports[0]);
const conversionNote = `按实际付款年化。每 4 周按 13 期，API 按月估算，一次性支出单列。美元与卢比按 1 USD ≈ ¥${RATE_USD_CNY}、1 INR ≈ ¥${RATE_INR_CNY.toFixed(4)} 折算。`;

window.addEventListener("storage", e => {
  if (e.key !== null && e.key !== LEDGER_KEY) return;
  warning.value = "另一个页面更新了账单。请刷新后再修改，当前页面暂停写入。";
});
window.addEventListener("pageshow", () => {
  today.value = localDay();
});
document.addEventListener("visibilitychange", () => { if (!document.hidden) today.value = localDay(); });

function commit(next: Ledger, message: string) {
  saved.value = next;
  if (!warning.value && !saveLedger(next)) warning.value = "本机存储不可用，当前更改仅本页可见，请及时导出备份。";
  feedback.value = warning.value ? "当前更改仅本页可见，请及时备份。" : message;
  pending.value = undefined;
  removing.value = "";
}
function clearPrefill() {
  if (!initialPlan.value) return;
  initialPlan.value = "";
  history.replaceState(null, "", location.pathname + location.search);
}
async function openForm(item?: Subscription) {
  feedback.value = "";
  editing.value = item;
  clearPrefill();
  showForm.value = true;
  await nextTick();
  container.value?.querySelector("select")?.focus();
}
function closeForm() {
  showForm.value = false;
  editing.value = undefined;
  clearPrefill();
  void nextTick(() => addButton.value?.focus());
}
function saveItem(item: Subscription) {
  const items = saved.value.items;
  if (!editing.value && items.length >= 200) { feedback.value = "最多保存 200 项支出。"; return; }
  const next = editing.value ? items.map(i => i.id === item.id ? item : i) : [item, ...items];
  selected.value = selected.value.filter(id => id !== item.id);
  commit({...saved.value, items:next}, editing.value ? "已更新支出" : "已添加支出");
  closeForm();
}
function remove(id:string) {
  commit({...saved.value, items:saved.value.items.filter(i=>i.id!==id)}, "已移除支出");
  selected.value = selected.value.filter(x=>x!==id);
  closeForm();
}
function advance(item: Subscription) {
  const due = nextRenewal(item);
  if (!due || showForm.value) return;
  const items = saved.value.items.map(i => i.id === item.id ? {...i,due} : i);
  commit({...saved.value, items}, "已更新下次续费日，金额可在编辑中修改。");
}
function saveReport() {
  commit({...saved.value, reports: [report.value, ...saved.value.reports].slice(0,60)}, "已保存报告汇总，不含用量日志。");
}
async function image(r: SavedReview) {
  try {
    downloadFile(await reportImage(r), "coding-plan-" + r.date + ".png");
    feedback.value = "已生成脱敏图片，分享前请核对总金额。";
  } catch { feedback.value = "当前浏览器无法生成图片。"; }
}
function backup() {
  downloadFile(new Blob([JSON.stringify(saved.value,null,2)], {type:"application/json"}), "coding-plan-private-" + today.value + ".json");
}
async function restore(event: Event) {
  pending.value = undefined;
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    if (file.size > 1000000) throw Error("备份超过 1 MB。");
    pending.value = parseLedger(await file.text());
    feedback.value = "已读取备份，确认后才会替换当前账单。";
  } catch (err) { feedback.value = err instanceof Error ? err.message : "备份读取失败。"; }
}
function confirmRestore() {
  if (!pending.value) return;
  selected.value = [];
  restoreVersion.value++;
  commit(pending.value,"已恢复备份。");
  closeForm();
}
</script>
<template>
  <div class="desk">
    <div v-if="rows.length" class="spend-summary">
      <div><span>月均支出</span><strong>{{ money(report.annual / 12) }}</strong><small>共 {{ report.count }} 项记录</small></div>
      <div><span>预计全年</span><strong>{{ money(report.annual) }}</strong><small>另有一次性支出 {{ money(report.once) }}</small></div>
      <div><span>调整后每月可减少</span><strong>{{ money(report.saving / 12) }}</strong><small>按自选项目年化 {{ money(report.saving) }}</small></div>
    </div>
    <p v-if="rows.length" class="guide-note">{{ conversionNote }}</p>
    <RenewalList :items="saved.items" :today="today" :busy="showForm" :notices="notices" :through="through" @advance="advance" />
    <p v-if="warning" class="guide-risk" role="alert">{{ warning }}</p>
    <p role="status" class="desk-feedback">{{ feedback }}</p>
    <div v-if="rows.length || !showForm" :class="rows.length ? 'guide-split' : 'guide-card welcome'">
      <h2>{{ rows.length ? '我的支出' : '先记一笔实际支出' }}</h2>
      <p v-if="!rows.length">选择套餐或自定义项目，填入实付金额和付款周期，就能查看月均和全年支出。</p>
      <div class="guide-actions">
        <button class="guide-action" ref="addButton" type="button" @click="openForm()">＋ 添加支出</button>
        <template v-if="!rows.length">
          <a href="../discover/">去搜索套餐</a>
          <a href="#restore">从备份恢复</a>
        </template>
      </div>
      <details v-if="!rows.length">
        <summary>如何折算月均和全年支出</summary>
        <p class="guide-note">{{ conversionNote }}</p>
      </details>
    </div>
    <div v-if="showForm" ref="container"><SubscriptionForm :key="editing?.id || initialPlan" :edit="editing" :initial-plan="initialPlan" @save="saveItem" @cancel="closeForm" /></div>
    <article v-for="{ item, notes, plan, alternatives } in rows" :key="item.id" class="guide-card bill-item">
      <div class="guide-split"><h3>{{ item.name }}</h3><strong class="guide-price">{{ item.amount }} {{ item.currency }} · {{ periods[item.period] }}</strong></div>
      <p>{{ item.purpose }} · {{ item.frequency }} <template v-if="item.due"> · 续费 {{ item.due }}</template></p>
      <p v-for="note in notes" :key="note" class="guide-risk">{{ note }}</p>
      <details v-if="alternatives.length">
        <summary>核对同厂商低价档 · {{ alternatives.length }} 档</summary>
        <p>仅比较同周期目录价，仍需核对地区、模型、额度和附加费。未确认可替代时不计入节省额。</p>
        <p v-for="a in alternatives" :key="a.plan.id"><a :href="'../history/' + a.plan.id + '/'">{{ a.name }}</a>
          · {{ a.quote.annualApprox ? '约' : '' }}首笔 {{ a.quote.firstNative }} {{ a.quote.cur }} · 每月价差约 {{ money(a.difference) }} {{ a.fees.join(" ") }}</p>
      </details>
      <div class="guide-split">
        <label v-if="annualCost(item) > 0" class="check-row"><input type="checkbox" v-model="selected" :value="item.id">模拟停用 · 每月少 {{ money(annualCost(item)/12) }}</label>
        <div class="guide-actions">
          <a v-if="plan" :href="'../history/' + plan.id + '/'">核对价格与权益</a>
          <button type="button" class="linkish" @click="openForm(item)">编辑</button>
          <button type="button" class="linkish" @click="removing = item.id">移除</button>
        </div>
      </div>
      <div v-if="removing === item.id" class="guide-actions">
        <span>只移除本机记录，仍需自行管理厂商扣费。</span>
        <button class="chip" type="button" @click="remove(item.id)">确认移除</button>
        <button class="chip" type="button" @click="removing = ''">保留</button>
      </div>
    </article>
    <section class="guide-card" v-if="rows.length || saved.reports.length">
      <h2>消费体检报告</h2>
      <template v-if="rows.length">
        <p>已选 {{ selected.length }} 项调整。调整后月均预计为 <b>{{ money((report.annual-report.saving)/12) }}</b>，全年可减少约 {{ money(report.saving) }}。</p>
        <p class="guide-note">仅模拟下一完整周期停用的差额，不含替代成本或已预付费用退款，不会操作厂商账号。保存与图片仅含汇总日期、金额和项数。</p>
        <p v-if="previous">与上次保存的月均相比 {{ report.annual >= previous.annual ? "增加" : "减少" }} {{ money(Math.abs(report.annual - previous.annual)/12) }}</p>
        <div class="guide-actions"><button class="guide-action" type="button" @click="saveReport">保存本次报告</button><button type="button" class="chip" @click="image(report)">下载脱敏图片</button></div>
      </template>
      <details v-if="saved.reports.length"><summary>已保存的报告（{{ saved.reports.length }}）</summary>
        <p v-for="(r,index) in saved.reports" :key="index">{{ r.date }} · {{ r.count }} 项 · 月均 {{ money(r.annual/12) }} · 每月可减少 {{ money(r.saving/12) }}
          <button class="linkish" type="button" @click="image(r)">下载图片</button>
          <button class="linkish" type="button" @click="commit({...saved, reports:saved.reports.filter((_,i)=>index!==i)}, '已删除报告')">删除</button></p>
      </details>
    </section>
    <UsageReview :key="restoreVersion" :items="saved.items" />
    <section id="restore" class="guide-card" tabindex="-1" aria-labelledby="backupTitle">
      <h2 id="backupTitle">本机备份与恢复</h2>
      <p class="guide-note">仅此浏览器和站点可读。清除浏览器数据或更换域名后需要手动恢复。备份含完整金额、名称和日期，请勿公开分享。</p>
      <div class="guide-actions">
        <button type="button" class="chip" @click="backup">导出 JSON 备份</button>
        <label>读取备份 <input type="file" accept=".json" @change="restore"></label>
      </div>
      <div v-if="pending" class="guide-actions">
        <p>将以 {{ pending.items.length }} 项支出和 {{ pending.reports.length }} 份报告替换当前账单。</p>
        <button type="button" class="chip" @click="confirmRestore">确认替换</button>
        <button type="button" class="chip" @click="pending = undefined; feedback = '已取消恢复'">取消恢复</button>
      </div>
    </section>
  </div>
</template>
