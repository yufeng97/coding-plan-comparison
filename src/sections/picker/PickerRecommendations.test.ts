import { describe, expect, test } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import PickerControls from "./PickerControls.vue";
import PickerRecommendations from "./PickerRecommendations.vue";
import { APP_DEFAULTS, cmpState, pickerState } from "@state/app";

function resetPicker() {
  Object.assign(pickerState, APP_DEFAULTS.picker);
  cmpState.items = [];
  window.history.replaceState(null, "", "/");
}

describe("PickerControls & PickerRecommendations (multi-route Plan B)", () => {
  test("renders multi-route evidence cards and API comparison card for default cn / ≤¥200", async () => {
    resetPicker();
    const wrapper = mount({
      components: { PickerControls, PickerRecommendations },
      template: "<div><PickerControls /><PickerRecommendations /></div>",
    });
    await flushPromises();

    await wrapper.get("#pickerProtocol").setValue("cursorbench-4-1");
    const cards = wrapper.findAll("#quickGrid .quick-card");
    expect(cards.length).toBeGreaterThanOrEqual(3);
    expect(wrapper.find(".quick-card-api").exists()).toBe(true);
    const text = wrapper.get("#quickGrid").text();
    expect(text).not.toContain("公开评测领先");
    expect(text).toContain("公开额度最大");
    expect(text).toContain("按量计费");
    expect(wrapper.get("#pickerNote").text()).toContain("CursorBench 4.1 成绩覆盖 0 档");
    await wrapper.findAll('.picker-priority [role="radio"]').find(button => button.text() === "评测优先")!.trigger("click");
    expect(wrapper.get("#pickerNote").text()).toContain("CursorBench 4.1 暂无匹配成绩");
    expect(wrapper.findAll(".qc-kpis").length).toBeGreaterThanOrEqual(2);
    wrapper.unmount();
  });

  test("switching controls updates pickerState, URL, and rendered route cards", async () => {
    resetPicker();
    const wrapper = mount({
      components: { PickerControls, PickerRecommendations },
      template: "<div><PickerControls /><PickerRecommendations /></div>",
    });
    await flushPromises();

    /* 切换评测依据为 DeepSWE v1.1 */
    await wrapper.get("#pickerProtocol").setValue("deepswe-v1-1");
    await flushPromises();
    expect(pickerState.protocol).toBe("deepswe-v1-1");
    expect(location.search).toContain("proto=deepswe-v1-1");
    expect(wrapper.get("#pickerNote").text()).toContain("DeepSWE v1.1");
    expect(wrapper.get("#quickGrid").text()).toContain("公开评测领先");

    /* 切换地区为「全球 · 排除限大陆」 */
    await wrapper.get("#pickerRegion").setValue("usable");
    await flushPromises();
    expect(pickerState.region).toBe("all");
    expect(pickerState.mainland).toBe("usable");
    expect(location.search).toContain("mainland=usable");

    /* 切换工具为 Claude Code 应出现原生官方对照 */
    await wrapper.get("#pickerTool").setValue("claude");
    await flushPromises();
    expect(pickerState.tool).toBe("claude");
    expect(wrapper.get("#quickGrid").text()).toContain("Anthropic");

    /* 切换付款口径为年付 */
    await wrapper.get("#pickerBilling").setValue("Y");
    await flushPromises();
    expect(pickerState.billing).toBe("Y");
    expect(location.search).toContain("billing=Y");

    wrapper.unmount();
  });

  test("free preset filters domestic free plans and shows BYOK tools in API card", async () => {
    resetPicker();
    const wrapper = mount({
      components: { PickerControls, PickerRecommendations },
      template: "<div><PickerControls /><PickerRecommendations /></div>",
    });
    await flushPromises();

    await wrapper.get("#pickerPreset").setValue("free");
    await flushPromises();
    expect(pickerState.budget).toBe("0");
    expect(pickerState.region).toBe("cn");
    expect(wrapper.get(".quick-card-api").text()).toContain("BYOK");
    wrapper.unmount();
  });

  test("preserves card DOM identity when compare state changes", async () => {
    resetPicker();
    const wrapper = mount({
      components: { PickerControls, PickerRecommendations },
      template: "<div><PickerControls /><PickerRecommendations /></div>",
    });
    await flushPromises();

    const firstCardEl = wrapper.get("#quickGrid .quick-card").element;
    const compareBtn = wrapper.get("#quickGrid .cmp-add");
    await compareBtn.trigger("click");
    await flushPromises();
    expect(wrapper.get("#quickGrid .quick-card").element).toBe(firstCardEl);
    wrapper.unmount();
  });
});
