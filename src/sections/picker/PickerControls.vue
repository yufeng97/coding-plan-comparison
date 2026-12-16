<script setup lang="ts">
import { computed } from "vue";
import { pickerState, type PickerState } from "@state/app";
import { applyPickerPreset, setPicker, setPickerAccess } from "@app/picker";
import PickerBudget from "./PickerBudget.vue";
import PickerSelect from "./PickerSelect.vue";
import { toolGroups, toolOptions as tools } from "@domain/picker/tools";
import ChipRadioGroup from "../../components/ChipRadioGroup.vue";
import PickerProtocolSelect from "./PickerProtocolSelect.vue";

const priorities = [["quota", "额度优先"], ["price", "低价优先"], ["ability", "评测优先"]] as const;
type PickerPreset = { id: string; label: string; values: Partial<PickerState> };

const presets: PickerPreset[] = [
  { id: "free", label: "零预算免费（国内）", values: { budget: "0", region: "cn", mainland: "all", tool: "any", billing: "M" } },
  { id: "cn-100", label: "国内 ¥100 内", values: { budget: "100", region: "cn", mainland: "all", tool: "any", billing: "M" } },
  { id: "claude-hard", label: "Claude Code 主力", values: { budget: "200", region: "all", mainland: "all", tool: "claude", billing: "M" } },
  { id: "intl-usable", label: "仅国际 · 排除限大陆", values: { budget: "200", region: "intl", mainland: "usable", tool: "any", billing: "M" } },
];

const accesses = [["cn", "国内服务"], ["intl-usable", "国际 · 排除明确限大陆"], ["usable", "全球 · 排除明确限大陆"], ["intl", "全部国际"], ["all", "全球不限"]] as const;
const billings = [["M", "月付"], ["A", "连续包月"], ["Y", "年付折月"]] as const;
const presetOptions = presets.map(preset => [preset.id, preset.label] as const);

const state = pickerState;

const currentAccess = computed<"cn" | "intl-usable" | "usable" | "intl" | "all">(() => {
  if (state.region === "cn") return "cn";
  if (state.region === "intl" && state.mainland === "usable") return "intl-usable";
  if (state.mainland === "usable") return "usable";
  if (state.region === "intl") return "intl";
  return "all";
});

const currentPreset = computed(() => presets.find(preset =>
  (Object.keys(preset.values) as (keyof PickerState)[]).every(key => state[key] === preset.values[key])
)?.id ?? "");
const summary = computed(() => [
  tools.find(([key]) => key === state.tool)?.[1],
  billings.find(([key]) => key === state.billing)?.[1],
].join(" · "));

function selectPreset(id: string) {
  const preset = presets.find(item => item.id === id);
  if (preset) applyPickerPreset(preset.values);
}
</script>

<template>
  <div class="picker-panel">
    <div id="picker" class="picker">
      <div class="picker-fields">
        <PickerBudget />
        <PickerSelect id="pickerRegion" label="套餐范围" :options="accesses" :value="currentAccess" @select="setPickerAccess($event as typeof currentAccess)" />
      </div>
      <details id="pickerMore">
        <summary id="pickerMoreSummary">工具与付款<span class="picker-summary">{{ summary }}</span></summary>
        <div class="picker-fields">
          <div class="picker-field">
            <label for="pickerTool">常用工具</label>
            <select id="pickerTool" class="select" aria-describedby="pickerToolHint" :value="state.tool" @change="setPicker('tool', ($event.target as HTMLSelectElement).value)">
              <option value="any" :selected="state.tool === 'any'">不限工具</option>
              <optgroup v-for="group in toolGroups" :key="group.label" :label="group.label">
                <option v-for="tool in group.tools" :key="tool.id" :value="tool.id" :selected="tool.id === state.tool">{{ tool.label ?? tool.name }}</option>
              </optgroup>
              <option value="own" :selected="state.tool === 'own'">自家工具</option>
            </select>
          </div>
          <PickerSelect id="pickerBilling" label="付款方式" :options="billings" :value="state.billing" @select="setPicker('billing', $event)" />
          <PickerSelect id="pickerPreset" label="套用常用场景" placeholder="选择场景…" :options="presetOptions" :value="currentPreset" @select="selectPreset" />
        </div>
        <p id="pickerToolHint" class="chart-note">在 Orca、T3 Code 或 Zed 中使用外部 Agent 时，请选实际登录的工具，如 Claude Code 或 Codex。选择 Zed 可查看其自有套餐。</p>
      </details>
    </div>
    <div class="picker-status-bar" :class="{ 'uses-score': state.priority === 'ability' }">
      <ChipRadioGroup class="picker-priority" label="选购偏好" show-label :options="priorities" :model-value="pickerState.priority" @select="setPicker('priority', $event)" />
      <PickerProtocolSelect />
    </div>
  </div>
</template>
