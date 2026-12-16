import { useMount } from "../../test/setup";
import { beforeEach, expect, test, vi } from "vitest";
import { nextTick } from "vue";
import { findPlanReference, serviceRisk, isDuplicateListing, isRetiredPlan, PLANS } from "@generated/catalog";
import { guideSection, groupsForVendor, vendorGroups } from "@domain/picker/vendor-guide";
import { pickerDefault } from "@state/picker";
import { tierAdviceReasons } from "@domain/picker/tier-advice";
import { guideAdviceReasons } from "@domain/picker/guide-only-tier-advice";
import { APP_DEFAULTS, pickerState } from "@state/app";
import PickerTierGuide from "./PickerTierGuide.vue";

const guide = useMount(PickerTierGuide);
beforeEach(() => { Object.assign(pickerState, APP_DEFAULTS.picker); });

async function openGuide(initialVendor = "OpenAI") {
  const wrapper = await guide.render();
  const details = wrapper.get<HTMLDetailsElement>("details");
  expect(details.element.open).toBe(false);
  expect(wrapper.find("select").exists()).toBe(false);
  expect(wrapper.get("summary").text()).toBe("按厂商查看选档建议");
  details.element.open = true;
  await details.trigger("toggle");
  await vi.dynamicImportSettled();
  if (initialVendor) await wrapper.get("#tierGuideVendor").setValue(initialVendor);
  return wrapper;
}

test("厂商选项与目录一一对应，缺少手写文案也有三项说明", () => {
  const actual = vendorGroups.flatMap(group => group.names.flatMap(vendor =>
    groupsForVendor(vendor).flatMap(section => section.plans)));
  const expected = PLANS.filter(p => !isRetiredPlan(p) && !isDuplicateListing(p) && !serviceRisk(p));
  expect(actual.map(p => p.id).sort()).toEqual(expected.map(p => p.id).sort());
  for (const p of actual) {
    const reasons = guideAdviceReasons(p);
    expect(reasons, p.id).toHaveLength(3);
    expect(reasons.every(reason => !!reason.trim()), p.id).toBe(true);
  }
  const added = { ...findPlanReference("plan-0250")!, id: "plan-9999", vendor: "新服务商", quota: "每周 50 次" };
  expect(guideAdviceReasons(added)).toEqual([expect.stringContaining("新服务商"), "每周 50 次", expect.any(String)]);
  for (const [id, label] of [["0087", "存量套餐"], ["0062", "价格待核实"], ["0051", "按量与预付"], ["0283", "组织席位"], ["0039", "按量与预付"], ["0208", "组织席位"]]) {
    expect(guideSection(findPlanReference("plan-" + id)!)).toBe(label);
  }
});

test("首选随工具更新，手动查档不改条件，支持回到首选", async () => {
  const wrapper = await openGuide("");
  const vendor = wrapper.get("#tierGuideVendor");
  const select = wrapper.get<HTMLSelectElement>("#tierGuidePlan");
  expect(select.element.value).toBe(pickerDefault.value!.plan.id);
  Object.assign(pickerState, { tool: "kimi", region: "cn", budget: "200" });
  await nextTick();
  expect(select.element.value).toBe(pickerDefault.value!.plan.id);
  expect(select.element.value).toMatch(/plan-016[12]/);
  await vendor.setValue("MiniMax");
  await select.setValue("plan-0253");
  expect(wrapper.text()).toContain("周额度");
  expect(wrapper.text()).toContain("未确认支持当前所选工具");
  expect(wrapper.text()).toContain("高于当前月预算");
  expect(pickerState.tool).toBe("kimi");
  pickerState.billing = "Y";
  await nextTick();
  expect(select.element.value).toBe("plan-0253");
  expect(wrapper.text()).toContain("按年支付");
  await wrapper.get(".tier-guide-intro button").trigger("click");
  expect(select.element.value).toBe(pickerDefault.value!.plan.id);
});

test("查档保留续费、推理另计与超额账单提示", async () => {
  pickerState.billing = "A";
  const wrapper = await openGuide("智谱 BigModel");
  expect(wrapper.get("output").text()).toBe("¥94.4/月");
  await wrapper.get("#tierGuideVendor").setValue("Zed");
  expect(wrapper.text()).toContain("模型推理另计");
  await wrapper.get("#tierGuideVendor").setValue("火山引擎方舟（字节）");
  await wrapper.get("#tierGuidePlan").setValue("plan-0212");
  expect(wrapper.get(".tier-guide-notes").text()).toContain("超额后付费");
});

test("shows the $500 and $200 Codex decisions even outside the active region and budget", async () => {
  Object.assign(pickerState, { region: "cn", budget: "200", billing: "M" });
  const wrapper = await openGuide();
  expect(wrapper.get('label[for="tierGuideVendor"]').text()).toBe("厂商");
  expect(wrapper.get('label[for="tierGuidePlan"]').text()).toBe("套餐");
  const select = wrapper.get("select#tierGuidePlan");
  await select.setValue("plan-0013");
  const decision = wrapper.get('.tier-guide-panel');
  const plan = findPlanReference("plan-0013")!;
  expect(decision.findAll("dd").map(item => item.text())).toEqual(tierAdviceReasons(plan));
  expect(decision.findAll("dt").map(item => item.text())).toEqual(["适合谁", "额度与限制", "何时换档"]);
  expect(decision.text()).toMatch(/Ultrafast/i);
  expect(decision.text()).toContain("$300");
  expect(decision.text()).toContain("$500/月");
  expect(decision.text()).toContain("超出当前地区筛选");
  expect(decision.text()).toContain("高于当前月预算");
  expect(decision.get("a").attributes("href")).toBe(plan.url);
  expect(decision.get('a[href="https://learn.chatgpt.com/docs/agent-configuration/speed"]').text()).toContain("Ultrafast");

  Object.assign(pickerState, { region: "intl", budget: "any", billing: "Y" });
  await nextTick();
  expect(decision.text()).not.toMatch(/超出当前地区筛选|高于当前月预算/);
  expect(decision.text()).toContain("年付价须向官网确认");
  await select.setValue("plan-0012");
  expect(decision.findAll("dd").map(item => item.text())).toEqual(tierAdviceReasons(findPlanReference("plan-0012")!));
  expect(decision.text()).toContain("$200/月");
  expect(decision.findAll("a")).toHaveLength(1);
});

test.each([
  {
    vendor: "Anthropic",
    personal: ["plan-0001", "plan-0002", "plan-0003", "plan-0004"],
    seats: ["plan-0005", "plan-0006", "plan-0007"],
    legacy: [],
    excluded: [],
  },
  {
    vendor: "Google",
    personal: ["plan-0243", "plan-0016", "plan-0246", "plan-0017", "plan-0018", "plan-0019"],
    seats: ["plan-0244", "plan-0245"],
    legacy: ["plan-0021", "plan-0022"],
    excluded: ["plan-0020"],
  },
  {
    vendor: "xAI",
    personal: ["plan-0213", "plan-0214", "plan-0215", "plan-0216", "plan-0217"],
    seats: ["plan-0218", "plan-0219", "plan-0220", "plan-0103"],
    legacy: ["plan-0024", "plan-0025", "plan-0026", "plan-0027", "plan-0097", "plan-0098", "plan-0099", "plan-0100", "plan-0101", "plan-0102"],
    excluded: ["plan-0023", "plan-0096"],
  },
])("makes each verified $vendor tier selectable with its own reasons and source", async ({ vendor, personal, seats, legacy, excluded }) => {
  const wrapper = await openGuide();
  const vendorSelect = wrapper.get("#tierGuideVendor");
  const planSelect = wrapper.get<HTMLSelectElement>("#tierGuidePlan");
  await planSelect.setValue("plan-0013");
  await vendorSelect.setValue(vendor);
  expect(personal).toContain(planSelect.element.value);
  const decision = wrapper.get('.tier-guide-panel');
  for (const [label, ids] of [["个人套餐", personal], ["组织席位", seats], ["存量套餐", legacy]] as const) {
    if (!ids.length) {
      expect(planSelect.find('optgroup[label="' + label + '"]').exists()).toBe(false);
      continue;
    }
    const options = planSelect.get('optgroup[label="' + label + '"]').findAll("option").map(o => o.attributes("value"));
    expect(options).toEqual(expect.arrayContaining(ids));
    for (const id of ids) {
      const plan = findPlanReference(id)!;
      await planSelect.setValue(id);
      expect(decision.findAll("dd")).toHaveLength(3);
      expect(decision.findAll("dd").map(item => item.text())).toEqual(guideAdviceReasons(plan));
      expect(decision.get("a").attributes("href")).toBe(plan.url);
      if (id === "plan-0024" || id === "plan-0027") {
        expect(decision.text()).toContain("历史价");
        expect(decision.get('a[href="https://docs.x.ai/grok-bot/faq"]').text()).toContain("旧套餐");
      }
    }
  }
  for (const id of excluded) expect(planSelect.find('option[value="' + id + '"]').exists()).toBe(false);
  await vendorSelect.setValue("OpenAI");
  expect(planSelect.element.value).toBe("plan-0008");
  expect(decision.text()).toContain("Codex");
});
