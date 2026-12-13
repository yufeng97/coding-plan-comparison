import { expect, test } from "vitest";
import { findPlanReference } from "../../generated/catalog";
import { createPickerRules } from "./rules";
import { matchesTool, toolGroups, toolOptions } from "./tools";

const plan = (id: string) => findPlanReference("plan-" + id)!;
const eligible = (tool: string, budget = "any") => createPickerRules({
  region: "all", budget, tool, task: "both", billing: "M", priority: "quota",
}).eligibleProfiles().map(row => row.p);

test("工具选项唯一，每种工具至少有一档可选，且推荐只含明确接入的工具", () => {
  expect(new Set(toolOptions.map(([id]) => id)).size).toBe(toolOptions.length);
  for (const { id } of toolGroups.flatMap(group => group.tools)) {
    const plans = eligible(id);
    expect(plans.length, id).toBeGreaterThan(0);
    expect(plans.every(p => matchesTool(p, id)), id).toBe(true);
  }
});

test.each([
  ["zcode", ["0157", "0159", "0212"]],
  ["kimi", ["0161", "0163", "0254"]],
  ["minimax", ["0250", "0253"]],
  ["opencode", ["0040", "0089", "0250", "0161"]],
  ["pi", ["0010", "0040", "0158", "0162", "0169", "0205", "0211", "0257"]],
  ["qwen", ["0204", "0207"]],
  ["zed", ["0113"]],
] as const)("%s 识别第一方和有接入证据的第三方订阅，含继承档", (tool, ids) => {
  const plans = eligible(tool).map(p => p.id);
  expect(plans).toEqual(expect.arrayContaining(ids.map(id => "plan-" + id)));
});

test("模型名、接口协议、禁用条款和外部 Agent 不能替代接入证据", () => {
  for (const id of ["kimi", "minimax", "zed", "orca", "t3"]) expect(matchesTool(plan("0212"), id)).toBe(false);
  expect(matchesTool(plan("0051"), "opencode")).toBe(false);
  expect(matchesTool({ ...plan("0250"), tools: "OpenAI 兼容 API、API Key" }, "pi")).toBe(false);
  expect(eligible("zed", "0")).toHaveLength(0);
});
