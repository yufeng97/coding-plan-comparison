/* 2026-12 代码审查修复与用户体验升级回归测试。 */
import assert from "node:assert/strict";
import { test } from "vitest";
import { openPage } from "../test/page";
import { parseUsageExport } from "../domain/usage-import";
import { fmtVal } from "../domain/table-format";
import { MODEL_ROLES_ASOF } from "../domain/core";
import { MODEL_ROLES } from "../generated/catalog";

const plan = (page: Awaited<ReturnType<typeof openPage>>, id: string) => {
  const found = page.runtime.findPlanReference(id);
  assert.ok(found, id);
  return found;
};

test("工具和新型号只匹配有对应权限的套餐", async () => {
  const page = await openPage(), app = page.runtime;
  const has = (id: string, model: string) => app.publicModelIncluded(plan(page, id), model);
  for (const id of ["plan-0017", "plan-0018", "plan-0019", "plan-0243"])
    assert.ok(app.matchesTool(plan(page, id), "antigravity"));
  assert.equal(app.matchesTool(plan(page, "plan-0020"), "antigravity"), false);
  for (const id of ["plan-0204", "plan-0207", "plan-0211", "plan-0257"])
    assert.ok(app.matchesTool(plan(page, id), "dsh"));
  assert.equal(app.matchesTool(plan(page, "plan-0161"), "dsh"), false);
  assert.ok(has("plan-0212", "MiniMax-M4"));
  assert.ok(has("plan-0212", "Kimi K3.1 Pro"));
  assert.equal(has("plan-0212", "Kimi K3"), false);
  assert.equal(has("plan-0204", "Kimi K3.1 Pro"), false);
  assert.ok(has("plan-0208", "Kimi K3.1 Pro"));
  assert.equal(has("plan-0161", "Kimi K3.1 Pro Highspeed"), false);
  assert.ok(has("plan-0162", "Kimi K3.1 Pro Highspeed"));
  assert.ok(has("plan-0250", "MiniMax M4"));
  assert.equal(app.recommendablePlan(plan(page, "plan-0087")), false);
  assert.equal(app.recommendablePlan(plan(page, "plan-0258")), true);
});

test("审查 P0/P1 修复：Antigravity 排除停服模型、Google 20x 仅限 Gemini、Freebuff Flash 不误判旗舰、斜杠与非 OpenAI 模型名匹配", async () => {
  const page = await openPage(), app = page.runtime;
  const antigravityFree = plan(page, "plan-0243");
  assert.equal(app.planProfile(antigravityFree).included.some((r) => r.id === "claude-opus"), false, "Antigravity Free 停服 Claude 不应匹配 claude-opus");
  assert.equal(app.planProfile(antigravityFree).headline, null);

  const googleUltra = plan(page, "plan-0019");
  const claudeOpusRole = MODEL_ROLES.find((r) => r.id === "claude-opus")!;
  const geminiRole = MODEL_ROLES.find((r) => r.id === "gemini")!;
  assert.equal(app.multiplier(googleUltra, claudeOpusRole), 0, "Google Ultra 的 20x 仅限 Gemini，不应加权到 Claude Opus");
  assert.equal(app.multiplier(googleUltra, geminiRole), 20);
  Object.assign(app.pickerState, { budget: "any", region: "intl", tool: "claude", task: "hard", billing: "M", priority: "quota" });
  const pool = app.eligibleProfiles();
  const main = app.chooseMain(pool);
  assert.ok(main);
  assert.notEqual(main.p.id, "plan-0019", "Claude Code 复杂任务不应被 Google AI Ultra 20x 压过 Anthropic");

  const freebuff = plan(page, "plan-0225");
  assert.equal(app.matchModelRoles(app.resolvedField(freebuff, "models")).some((r) => r.id === "glm-5"), false, "GLM 5.3 Flash 不应误匹配 glm-5 旗舰");

  const glmPlan = plan(page, "plan-0040");
  assert.equal(app.publicModelIncluded(glmPlan, "glm-5.3"), true, "斜杠写法 GLM-5.3/Flash 应匹配 GLM-5.3");
  const dsPlan = plan(page, "plan-0082");
  assert.equal(app.publicModelIncluded(dsPlan, "deepseek-v4-pro"), true, "斜杠写法 DeepSeek-V4-Pro/V4-Flash 应匹配 DeepSeek-V4-Pro");
  const qwenPlan = { ...plan(page, "plan-0204"), models: "qwen3.8-max/flash" };
  assert.equal(app.publicModelIncluded(qwenPlan, "qwen3.8-max"), true, "斜杠写法 qwen3.8-max/flash 应匹配 qwen3.8-max");
  assert.equal(app.publicModelIncluded(qwenPlan, "qwen3.8-flash"), true, "斜杠写法 qwen3.8-max/flash 应匹配 qwen3.8-flash");
  assert.equal(app.publicModelIncluded(glmPlan, "glm-5.3-flash"), true, "斜杠写法 GLM-5.3/Flash 应匹配 glm-5.3-flash");
  const copilotPlan = plan(page, "plan-0092");
  assert.equal(app.publicModelIncluded(copilotPlan, "GPT-6 Sol"), true, "非 OpenAI 厂商的 GPT-6 Astra/Sol 简写也应匹配");
  assert.equal(app.publicModelIncluded(copilotPlan, "gpt-6-sol"), true);
  const copilotMax = plan(page, "plan-0093");
  assert.equal(app.planProfile(copilotMax).headline?.id, "claude-opus", "fast 模式单独下线不应误伤 Copilot Max 的 Claude Opus 角色");
  assert.equal(app.publicModelIncluded(copilotMax, "Claude Opus 4.8"), false, "Copilot Max 的当前模型表已排除基础 Opus 4.8");
  assert.equal(app.publicModelIncluded(copilotMax, "Claude Opus 5.5"), true, "仍可匹配 Max 支持的 Opus 5.5");

  assert.equal(fmtVal(649, "INR"), "₹649.0");
  assert.equal(MODEL_ROLES_ASOF, MODEL_ROLES.reduce((latest, r) => (r.asOf > latest ? r.asOf : latest), ""));
  const badDateUsage = parseUsageExport(JSON.stringify({ daily: [
    { date: "2026-02-31", inputTokens: 1000, outputTokens: 200 },
    { date: "2026-03-01", inputTokens: 1000, outputTokens: 200 },
  ] }));
  assert.equal(badDateUsage.activeDays, 1, "非法日期 2026-02-31 不应计入活跃天数");
  assert.equal(badDateUsage.spanDays, 1, "非法日期不应跨月回滚产生负 spanDays");
  page.healthy();
});

test("排除不支持中国大陆筛选、快捷场景预设、≤ ¥1000 预算与 URL 往返", async () => {
  const page = await openPage({ url: "/?budget=1000&region=intl&mainland=usable&tool=claude" }), app = page.runtime;
  assert.equal(app.pickerState.budget, "1000");
  assert.equal(app.pickerState.mainland, "usable");
  const region = page.byId<HTMLSelectElement>("pickerRegion");
  const preset = page.byId<HTMLSelectElement>("pickerPreset");
  assert.equal(region.value, "intl-usable");
  assert.match(app.pickerScopeText(), /排除不支持中国大陆/);
  assert.equal(app.withinBudget(plan(page, "plan-0002")), false, "Claude Pro 不支持中国大陆，应被排除");
  assert.equal(app.eligibleProfiles().some((x) => x.p.id === "plan-0002"), false);
  const own = app.ownVendorPlan("Anthropic");
  assert.ok(own && own.regionMiss, "自家订阅应作为限区参考返回");
  assert.match(page.byId("quickGrid").textContent!, /工具原生官方|不在当前地区筛选内/);

  preset.value = "cn-100";
  page.fire(preset, "change");
  await page.settle();
  assert.equal(app.pickerState.budget, "100");
  assert.equal(app.pickerState.region, "cn");
  assert.equal(app.pickerState.mainland, "all");
  assert.equal(region.value, "cn");
  assert.doesNotMatch(app.pickerScopeText(), /排除不支持中国大陆/);

  preset.value = "intl-usable";
  page.fire(preset, "change");
  await page.settle();
  assert.equal(app.pickerState.region, "intl");
  assert.equal(app.pickerState.mainland, "usable");
  assert.match(location.search, /mainland=usable/);
  page.healthy();
});

test("并排对比新增参考额度/评测/大陆可用性行、官网直达与仅看差异行；完整权益闭环与一键纠错", async () => {
  const page = await openPage(), app = page.runtime;
  app.cmpAdd("plan-0002");
  app.cmpAdd("plan-0158");
  app.openCmpModal();
  await page.settle();

  const modalText = page.byId("cmpTable").textContent!;
  assert.match(modalText, /参考月额度与每 M 成本/);
  assert.match(modalText, /公开编程评测/);
  assert.match(modalText, /中国大陆可用性/);
  assert.equal(page.byId("cmpTable").querySelectorAll("thead .cmp-col-link").length, 2);

  const allRowCount = page.byId("cmpTable").querySelectorAll("tbody tr").length;
  page.byId("cmpDiffOnlyBtn").click();
  await page.settle();
  assert.equal(page.byId("cmpDiffOnlyBtn").getAttribute("aria-pressed"), "true");
  const diffRowCount = page.byId("cmpTable").querySelectorAll("tbody tr").length;
  assert.ok(diffRowCount > 0 && diffRowCount < allRowCount, "仅看差异行应隐藏非差异行");

  app.closeCmpModal();
  await page.settle();
  assert.equal(page.byId("cmpDiffOnlyBtn").getAttribute("aria-pressed"), "false");

  app.showPlanDetails("plan-0158");
  await page.settle();
  assert.equal(app.isPlanDetailsOpen(), true);
  page.byId("planDetailsBody").querySelector<HTMLButtonElement>(".cmp-add")!.click();
  await page.settle();
  assert.match(page.byId("planFollowFeedback").textContent!, /已移出|已加入/, "完整权益弹窗内的对比操作应在弹窗内给出反馈");

  page.byId("planDetailsReportBtn").click();
  await page.settle();
  assert.equal(app.isPlanDetailsOpen(), false);
  assert.equal(app.maintenanceView.planId, "plan-0158");
  assert.match(page.byId<HTMLTextAreaElement>("contributionTemplate").value, /永久套餐 ID：plan-0158/);
  page.healthy();
});

test("免费入口支持搜索与操作闭环；费用计算器额度对照支持展开全部与快捷操作；图表柱条点击打开完整权益", async () => {
  const page = await openPage(), app = page.runtime;
  const search = page.byId<HTMLInputElement>("freeSearch");
  const initialCount = page.byId("freeGrid").querySelectorAll(".free-card").length;
  assert.ok(initialCount > 0);
  const firstCard = page.byId("freeGrid").querySelector(".free-card")!;
  assert.ok(firstCard.querySelector("[data-view-plan]"), "免费卡片应有完整权益按钮");
  assert.ok(firstCard.querySelector(".cmp-add"), "免费卡片应有加入对比按钮");
  assert.ok(firstCard.querySelector(".watch-plan"), "免费卡片应有关注重塑按钮");

  search.value = "Gemini";
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await page.settle();
  const filteredCount = page.byId("freeGrid").querySelectorAll(".free-card").length;
  assert.ok(filteredCount > 0 && filteredCount < initialCount);
  search.value = "";
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await page.settle();

  Object.assign(app.pickerState, { region: "all", tool: "any" });
  app.navigateToSection("#calculator");
  Object.assign(app.calcState, { requests: "5", tokens: "5000", days: "10" });
  await page.settle();
  const toggle = document.getElementById("usageCoverageToggle");
  assert.ok(toggle, "超过 5 档覆盖套餐时应出现展开按钮");
  assert.equal(document.querySelectorAll(".usage-coverage > .table-wrap tbody tr").length, 5);
  toggle!.click();
  await page.settle();
  assert.ok(document.querySelectorAll(".usage-coverage > .table-wrap tbody tr").length > 5);
  assert.ok(document.querySelector(".usage-coverage-table [data-view-plan]"), "额度对照行应有完整权益入口");

  app.chartHooks.onPlanClick?.("plan-0002");
  await page.settle();
  assert.equal(app.isPlanDetailsOpen(), true);
  assert.match(page.byId("planDetailsTitle").textContent!, /Claude Pro/);
  page.healthy();
});
