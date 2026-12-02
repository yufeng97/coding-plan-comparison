import { findPlanReference, PLANS } from '@generated/catalog';
import { useMount } from "../../test/setup";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import * as runtime from "../../test/runtime";
import PickerRecommendations from "./PickerRecommendations.vue";
import PickerControls from "./PickerControls.vue";

function host() {
  const el = document.createElement("div");
  el.setAttribute("data-v-app", "");
  document.body.append(el);
  return el;
}
const recommendations = useMount(PickerRecommendations, host);
const controls = useMount(PickerControls, host);

beforeEach(() => {
  Object.assign(runtime.pickerState, runtime.APP_DEFAULTS.picker);
  runtime.cmpState.items = [];
  runtime.followState.planIds = [];
  runtime.personalState.fromPicker = false;
  runtime.tableState.fromPicker = false;
  runtime.metricsState.fromPicker = false;
  runtime.rankState.fromPicker = false;
  runtime.pickerAbilityCache.clear();
});
afterEach(() => { runtime.planDetailsView.show = undefined; });

test.each([
  { budget: "200", region: "cn", tool: "any", task: "both", billing: "M", priority: "quota" },
  { budget: "any", region: "intl", tool: "claude", task: "both", billing: "M", priority: "quota" },
  { budget: "200", region: "intl", tool: "codex", task: "hard", billing: "Y", priority: "price" },
  { budget: "100", region: "cn", tool: "cursor", task: "hard", billing: "Y", priority: "quota" },
  { budget: "0", region: "all", tool: "any", task: "daily", billing: "M", priority: "quota" },
  { budget: "any", region: "all", tool: "any", task: "hard", billing: "M", priority: "ability" },
])("preserves recommendation cards and disclosure text for $region/$tool/$task/$billing/$priority", async (state) => {
  Object.assign(runtime.pickerState, state);
  const pool = runtime.eligibleProfiles();
  const main = runtime.chooseMain(pool);
  const wrapper = await recommendations.render();
  const cards = wrapper.findAll("#quickGrid > .quick-card");
  const ids = cards.map((card) => card.get("[data-view-plan]").attributes("data-view-plan"));
  expect(new Set(ids).size).toBe(ids.length);
  for (const card of cards) {
    const id = card.get("[data-view-plan]").attributes("data-view-plan")!;
    const plan = runtime.findPlanReference(id)!;
    expect(plan).toBeTruthy();
    expect(card.get(".qc-plan").text()).toContain(plan.plan);
    expect(card.get(".qc-primary").attributes("href")).toBe(plan.url);
    expect(card.get(".watch-plan").attributes("data-watch-plan")).toBe(id);
    expect(card.get(".cmp-add").attributes("data-plan-id")).toBe(id);
    expect(card.findAll(".qc-reasons li").length).toBeGreaterThanOrEqual(1);
    expect(card.findAll(".qc-reasons li").length).toBeLessThanOrEqual(3);
    expect(card.get<HTMLDetailsElement>(".qc-details").element.open).toBe(false);
    expect(card.text()).not.toMatch(/priceM|priceY|NaN|undefined/);
    if (plan.priceM! > 0) expect(card.get(".qc-payment-summary").text()).toMatch(/月|年|续费/);
  }
  expect(wrapper.get("#quickGrid").attributes("data-card-count")).toBe(String(cards.length));
  if (main) {
    expect(ids[0]).toBe(main.p.id);
    expect(wrapper.get("#pickerNote").text()).toContain(`符合条件 ${pool.length} 档`);
  }
  else expect(wrapper.get(".picker-empty").text()).toBe(runtime.pickerEmptyReason(pool));
});

test.each([
  { tier: "Lite", budget: "200", billing: "M", priority: "ability", limits: ["2000", "10000"], otherTiers: ["Pro"] },
  { tier: "Pro", budget: "500", billing: "A", priority: "quota", limits: ["12000", "60000"], otherTiers: ["Lite", "Max"] },
  { tier: "Max", budget: "any", billing: "M", priority: "quota", limits: ["28000", "140000"], otherTiers: ["Pro"] },
])("explains BigModel V3 $tier against adjacent tiers in the matching recommendation", async ({ tier, budget, billing, priority, limits, otherTiers }) => {
  Object.assign(runtime.pickerState, { region: "cn", tool: "claude", task: "both", budget, billing, priority });
  const wrapper = await recommendations.render();
  const main = wrapper.get("#quickGrid > .quick-card");
  expect(main.get(".qc-plan").text()).toContain(`GLM Coding V3 ${tier}`);
  const reasons = main.findAll(".qc-reasons li").map((item) => item.text());
  expect(reasons).toHaveLength(3);
  const text = reasons.join("\n").replaceAll(",", "");
  expect(text).toMatch(/Claude Code.*兼容|兼容.*Claude Code/);
  for (const limit of limits) expect(text).toContain(limit);
  for (const alternative of otherTiers) expect(reasons[2]).toContain(alternative);
  const summary = runtime.pickerSummaryText("#quick");
  expect(summary).toContain(reasons[2]);
  if (tier === "Pro") {
    const upgrade = wrapper.findAll("#quickGrid > .quick-card").find((card) => card.get(".qc-title-label").text().includes("升级"));
    expect(upgrade?.get(".qc-plan").text()).toContain("GLM Coding V3 Max");
    expect(upgrade?.get(".qc-reasons").text()).toMatch(/高于.*预算|超.*预算/);
  }
});

test.each([
  { id: "plan-0002", budget: "200", role: "主计划", alternatives: [/Max/] },
  { id: "plan-0003", budget: "500", role: "升级", alternatives: [/Pro/, /Ultra|20x/i] },
  { id: "plan-0004", budget: "any", role: "主计划", alternatives: [/Max|5x/i] },
])("shows usage limits and a switch condition on the Claude $id $role card", async ({ id, budget, role, alternatives }) => {
  Object.assign(runtime.pickerState, { region: "intl", tool: "claude", task: "hard", billing: "M", priority: "quota", budget });
  const wrapper = await recommendations.render();
  const card = wrapper.findAll("#quickGrid > .quick-card").find((entry) => entry.get("[data-view-plan]").attributes("data-view-plan") === id)!;
  expect(card.get(".qc-title-label").text()).toContain(role);
  const reasons = card.findAll(".qc-reasons li").map((item) => item.text());
  expect(reasons).toHaveLength(3);
  const text = reasons.join(" ");
  expect(text).toMatch(/5\s*小时/);
  expect(text).toContain("周");
  for (const alternative of alternatives) expect(reasons[2]).toMatch(alternative);
  const summary = runtime.pickerSummaryText("#quick");
  expect(summary).toContain(reasons[2]);
  if (id === "plan-0002") {
    expect(text).toMatch(/共[享用]|合[并计]/);
  } else if (id === "plan-0003") {
    expect(text).toMatch(/5\s*[×x倍]/i);
    expect(text).toMatch(/(超|高于).*预算/);
    expect(summary).toMatch(/^[^\n]*升级参考[^\n]*Claude Max/m);
    expect(summary).not.toMatch(/^候选\s*\d+[^\n]*Claude Max/m);
  } else {
    expect(card.get(".qc-plan").text()).toMatch(/Ultra.*[（(].*20x.*[）)]/i);
    expect(text).toMatch(/周[^。；]*10\s*[×x倍]|10\s*[×x倍][^。；]*周/i);
    expect(text).toMatch(/验证[^。]*5\s*小时/);
    expect(text).toMatch(/(?:无|取消|免|不受|解除|没有|不再|不设)[^。；]*5\s*小时|5\s*小时[^。；]*(?:取消|解除)/);
  }
});

test.each([
  { id: "plan-0010", budget: "200", role: "主计划", adjacent: ["100"] },
  { id: "plan-0011", budget: "500", role: "升级参考", adjacent: ["Plus", "200"] },
  { id: "plan-0012", budget: "any", role: "预算内候选", adjacent: ["100"] },
])("explains Codex limits and when to switch on the $id $role card", async ({ id, budget, role, adjacent }) => {
  Object.assign(runtime.pickerState, { region: "intl", tool: "codex", task: "hard", billing: "M", priority: "quota", budget });
  const wrapper = await recommendations.render();
  const card = wrapper.findAll("#quickGrid .quick-card").find((entry) => entry.get("[data-view-plan]").attributes("data-view-plan") === id)!;
  expect(card.get(".qc-title-label").text()).toContain(role);
  const reasons = card.findAll(".qc-reasons li").map((item) => item.text());
  expect(reasons).toHaveLength(3);
  const text = reasons.join(" ");
  expect(text).toMatch(/5\s*小时/);
  for (const tier of adjacent) expect(text).toContain(tier);
  const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
  await wrapper.get("#copySummaryBtn").trigger("click");
  await flushPromises();
  expect(writeText).toHaveBeenCalledTimes(1);
  const summary = writeText.mock.calls[0]![0];
  expect(summary).toContain(reasons[2]);
  if (id === "plan-0010") {
    expect(text).toMatch(/共[享用]|合并/);
    expect(text).toMatch(/本地/);
  } else {
    expect(text).toMatch(/(?:没有|无|取消|不限|不设|免)[^。；]{0,12}5\s*小时|5\s*小时[^。；]{0,12}(?:取消|解除)/);
    expect(text).toMatch(/周|账户用量页/);
    expect(text).not.toMatch(/(?:5|20)\s*[×x]\s*Plus/i);
  }
  if (id === "plan-0011") expect(text).toMatch(/高于当前预算|超出.*预算/);
  if (id === "plan-0012") {
    expect(card.element.closest(".picker-alternatives")).toBeTruthy();
    const headings = summary.split("\n").filter((line) => /^(?:主计划|候选|升级参考|原生订阅参考|其他候选).*ChatGPT Pro[（(]\$200[）)]/.test(line));
    expect(headings).toHaveLength(1);
    expect(headings[0]).toContain("其他候选");
  }
});

test("preserves the expanded upgrade card when a higher budget promotes it to main plan", async () => {
  const wrapper = await recommendations.render();
  const upgrade = wrapper.findAll("#quickGrid > .quick-card").find((card) =>
    card.get(".qc-title-label").text().includes("升级"))!;
  const id = upgrade.get("[data-view-plan]").attributes("data-view-plan");
  upgrade.get<HTMLDetailsElement>(".qc-details").element.open = true;

  runtime.pickerState.budget = "500";
  await flushPromises();

  const main = wrapper.get("#quickGrid > .quick-card");
  expect(main.get(".qc-title-label").text()).toContain("主计划");
  expect(main.get("[data-view-plan]").attributes("data-view-plan")).toBe(id);
  expect(main.element).toBe(upgrade.element);
  expect(main.get<HTMLDetailsElement>(".qc-details").element.open).toBe(true);
});

test("reacts to external filter restoration and follow/compare state without replacing the card DOM", async () => {
  const wrapper = await recommendations.render();
  const first = wrapper.get("#quickGrid > .quick-card");
  const id = first.get(".cmp-add").attributes("data-plan-id")!;
  const plan = runtime.PLANS.find((entry) => entry.id === id)!;
  const originalNode = first.element;
  runtime.followState.planIds = [id];
  runtime.cmpState.items = [plan];
  await flushPromises();
  expect(first.get(".watch-plan").attributes("aria-pressed")).toBe("true");
  expect(first.get(".cmp-add").text()).toBe("✓ 对比中");
  expect(wrapper.get("#quickGrid > .quick-card").element).toBe(originalNode);
  Object.assign(runtime.pickerState, { budget: "0", task: "daily" });
  runtime.renderPicker();
  await flushPromises();
  const freePool = runtime.eligibleProfiles();
  expect(wrapper.get("#pickerNote").text()).toContain(`符合条件 ${freePool.length} 档`);
});

test("controls own chip selection, payment disclosure and URL state", async () => {
  await recommendations.render();
  const wrapper = await controls.render();
  await wrapper.get('[data-pick="billing"] [data-value="Y"]').trigger("click");
  expect(runtime.pickerState.billing).toBe("Y");
  expect(wrapper.get('[data-pick="billing"] [data-value="Y"]').attributes("aria-checked")).toBe("true");
  expect(wrapper.get("#pickerPaymentSummary").text()).toBe("付款：年付（按折月预算）");
  expect(wrapper.get("#pickerBillingNote").text()).toContain("首次一次支付全年");
  Object.assign(runtime.pickerState, { tool: "codex", priority: "ability" });
  await flushPromises();
  expect(wrapper.get('[data-pick="tool"] [data-value="codex"]').classes()).toContain("active");
  expect(wrapper.get('[data-pick="priority"] [data-value="ability"]').attributes("aria-checked")).toBe("true");
});

test("shared payment modes open the disclosure initially and preserve a manual collapse", async () => {
  runtime.pickerState.billing = "Y";
  const wrapper = await controls.render();
  const disclosure = wrapper.get<HTMLDetailsElement>("#pickerPayment").element;
  expect(disclosure.open).toBe(true);
  disclosure.open = false;
  runtime.pickerState.billing = "A";
  await flushPromises();
  expect(disclosure.open).toBe(false);
  expect(wrapper.get("#pickerPaymentSummary").text()).toBe("付款：自动续费");
});

test("native card and workload buttons call the shared actions with their current plan", async () => {
  const showDetails = vi.fn();
  runtime.planDetailsView.show = showDetails;
  runtime.pickerState.budget = "100";
  const wrapper = await recommendations.render();
  const button = wrapper.get<HTMLButtonElement>("#quickGrid > .quick-card [data-view-plan]");
  await button.trigger("click");
  expect(showDetails).toHaveBeenCalledExactlyOnceWith(button.attributes("data-view-plan"), button.element);
  await wrapper.get("#checkWorkloadBtn").trigger("click");
  expect(runtime.calcState.budget).toBe("100");
  expect(runtime.calcUiState.feedback).toContain("已带入当前月均预算");
});
