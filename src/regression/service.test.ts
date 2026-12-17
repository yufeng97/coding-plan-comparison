
/* 原 test-app-service.js 的整页交互；纯费用公式与非法数值矩阵见 workload.test.ts。 */
import assert from "node:assert/strict";
import { test } from "vitest";
import { openPage, type Page } from "../test/page";

const input = async (page: Page, id: string, value: string) => {
  const field = page.byId<HTMLInputElement>(id);
  field.value = value;
  page.fire(field, "input");
  await page.settle();
  return field;
};
const button = (selector: string) => {
  const element = document.querySelector<HTMLButtonElement>(selector);
  assert.ok(element, selector);
  return element;
};

test("官方缓存价与未录入缓存价在费用结果、单位和占位提示中一致", async () => {
  const page = await openPage({ url: "/#calculator" });
  const app = page.runtime;
  Object.assign(app.calcState, { model: "Anthropic|Claude Sonnet 5.5", cache: "100", cachePrice: "" });
  await page.settle();
  const official = app.API_PRICES.find((a) => a.vendor === "Anthropic" && a.model === "Claude Sonnet 5.5")!.apiCache!;
  assert.ok(official > 0);
  assert.ok(page.byId("costResult").textContent!.includes(`缓存命中按官方单价 $${official}/1M 计费`));
  assert.equal(page.byId("costCacheUnit").textContent, "美元");
  assert.match(page.byId("costCalculator").textContent!, /超出套餐地区范围/);
  assert.equal(document.querySelector(".usage-coverage"), null);
  assert.equal(document.querySelector(".quick-card-api .bill-title"), null);
  assert.ok(page.byId<HTMLInputElement>("costCachePrice").placeholder.includes(`留空采用官方 $${official}`));
  Object.assign(app.calcState, { model: "阿里云百炼|qwen3-coder-next", cache: "100", cachePrice: "" });
  await page.settle();
  assert.match(page.byId("costResult").textContent!, /未录入官方缓存单价，缓存命中率暂不生效/);
  assert.equal(page.byId("costCacheUnit").textContent, "人民币");
  page.healthy();
});

test("旧协议链接保留评测优先，显式切换优先级后，卡片、复制、计算器与重载一致", async () => {
  const page = await openPage({ url: "/?proto=deepswe-v1-1#calculator" });
  const app = page.runtime;
  assert.equal(app.pickerState.priority, "ability");
  for (const priority of ["price", "quota", "ability"]) {
    app.setPicker("priority", priority);
    await page.settle();
    const primary = app.pickerDefault.value!;
    const card = document.querySelector(".quick-card.is-primary")!;
    assert.equal(card.querySelector<HTMLElement>("[data-plan-id]")!.dataset.planId, primary.plan.id);
    assert.equal(page.byId<HTMLSelectElement>("costModel").value, primary.apiKey);
    await app.copyPickerSummary();
    assert.ok(page.copied!.includes("主计划：" + app.planTitle(primary.plan)));
    assert.ok(page.copied!.includes("工具接入：" + (app.resolvedField(primary.plan, "tools") || "未核实")));
    const bill = card.nextElementSibling!.querySelector(".bill-title")?.textContent;
    if (bill) {
      assert.ok(page.copied!.includes(bill));
      assert.match(page.copied!, /套餐核价 \d{4}-\d{2}-\d{2}/);
      assert.match(page.copied!, /API 核价 \d{4}-\d{2}-\d{2}/);
      assert.equal(page.byId("costCalculator").querySelector(".bill-title")?.textContent, bill);
    }
    const query = app.appQueryString();
    app.applyUrlState("?" + query);
    assert.equal(app.pickerState.priority, priority);
    assert.equal(app.pickerDefault.value?.plan.id, primary.plan.id);
  }
  page.healthy();
});

test("推荐、摘要与计算器共用年付方案，实际月量可导致降档、保留或证据不足", async () => {
  const page = await openPage({ url: "/?budget=500&region=cn&billing=Y&tool=cursor#calculator" });
  const app = page.runtime, primary = app.pickerDefault.value!;
  assert.equal(primary.plan.id, "plan-0158");
  assert.equal(primary.model, "GLM-5.3");
  const card = document.querySelector("[data-picker-default]")!;
  assert.equal(card.closest(".quick-card")?.querySelector<HTMLElement>("[data-plan-id]")?.dataset.planId, primary.plan.id);
  const fields = primary.modelLabel + " · " + primary.terms;
  assert.ok(card.textContent!.includes(primary.modelLabel + " · 年付"));
  assert.match(card.closest(".quick-card")!.querySelector(".qc-value")!.textContent!, /首年一次付清\s*约 ¥4,519\.2/);
  assert.match(card.closest(".quick-card")!.querySelector(".qc-payment-summary")!.textContent!, /折合 ¥376\.6\/月.*按现价续费 约 ¥4,519\.2\/年.*折月价×12估算/);
  assert.match(primary.terms, /年付.*376.6.*首付.*4,519.2/);
  page.fire(page.byId("copySummaryBtn"), "click");
  await page.settle();
  assert.ok(page.copied!.includes(app.planTitle(primary.plan) + " · " + fields));
  assert.ok(page.byId("costDefaultPlan").textContent!.includes(app.planTitle(primary.plan) + " · " + fields));
  assert.equal(page.byId<HTMLSelectElement>("costModel").value, primary.apiKey);
  assert.equal(document.getElementById("usageDecision"), null);
  await input(page, "costRequests", "5");
  assert.match(page.byId("usageDecision").textContent!, /2.2M.*Pro.*每月可省约 ¥294.*建议 .*Lite.*68M.*年付.*首付/);
  page.fire(page.byId("copySummaryBtn"), "click");
  await page.settle();
  assert.ok(page.copied!.includes("用量核对：" + page.byId("usageDecision").textContent));
  await input(page, "costRequests", "250");
  assert.match(page.byId("usageDecision").textContent!, /110M.*可保留 .*Pro.*408M/);
  await input(page, "costCache", "0");
  assert.match(page.byId("usageDecision").textContent!, /缺少.*缓存命中 0%.*暂无可确认/);
  await input(page, "costRequests", "0");
  assert.match(page.byId("usageDecision").textContent!, /月用量为 0/);
  page.healthy();
});

test("用量建议按实际选择的精确模型核对，不借用另一模型的额度", async () => {
  const page = await openPage({ url: "/?budget=100&region=cn&task=daily#calculator" });
  const app = page.runtime;
  Object.assign(app.calcState, { model: "小米 MiMo|mimo-v2.6-flash", requests: "75", tokens: "10000", days: "30", input: "80", cache: "95" });
  await page.settle();
  const advice = page.byId("usageDecision").textContent!;
  assert.match(advice, /本次改按 mimo-v2.6-flash.*22.5M/);
  assert.match(advice, /按用量建议 .*MiMo/);
  assert.match(advice, /同模型参考月额度下限 90M tokens/);
  Object.assign(app.calcState, { model: app.CALC_DEFAULT_MODEL });
  await page.settle();
  assert.match(page.byId("usageDecision").textContent!, /Claude Sonnet 5.5.*缺少.*同模型额度依据.*暂无可确认/);
  page.healthy();
});

test("零预算且没有匹配套餐时，摘要和计算器都保留空结果", async () => {
  const page = await openPage({ url: "/?budget=0&region=cn&tool=cursor" });
  assert.equal(document.querySelector("[data-picker-default]"), null);
  page.fire(page.byId("copySummaryBtn"), "click");
  await page.settle();
  assert.match(page.copied!, /没有匹配的套餐/);
  assert.doesNotMatch(page.copied!, /主计划：/);
  page.fire(page.byId("checkWorkloadBtn"), "click");
  await page.settle();
  assert.equal(page.byId<HTMLSelectElement>("costModel").value, "");
  assert.match(page.byId("costFeedback").textContent!, /没有匹配套餐/);
  page.healthy();
});

test("计算 URL 所有字段往返，非法值恢复默认并从分享链接清理", async () => {
  let page = await openPage({ url: "/#calculator" });
  const expected = { model: "智谱 BigModel|GLM-5.3", requests: "73", tokens: "1024", days: "7", input: "27.5", cache: "61.5", cachePrice: "0.01", budget: "88.5", scenario: "conservative" };
  Object.assign(page.runtime.calcState, expected);
  const query = page.runtime.appQueryString();
  page.runtime.applyUrlState("?" + query);
  page.runtime.syncUrl();
  await page.settle();
  assert.deepEqual({ ...page.runtime.calcState }, expected);
  assert.equal(page.byId<HTMLInputElement>("costCachePrice").value, "0.01");
  assert.equal(page.byId<HTMLInputElement>("costBudget").value, "88.5");
  assert.equal(page.runtime.appQueryString(), query);
  page.healthy();
  page = await openPage({ url: "/index.html?" + query });
  assert.deepEqual({ ...page.runtime.calcState }, expected);
  page.runtime.applyUrlState("?cmodel=missing&crequests=-1&ctokens=0&cdays=32&cinput=101&ccache=NaN&ccacheprice=Infinity&cbudget=1e3");
  page.runtime.syncUrl();
  assert.deepEqual({ ...page.runtime.calcState }, { ...page.runtime.APP_DEFAULTS.calc });
  assert.equal(page.runtime.appQueryString(), "");
  page.healthy();
});

test("预设恢复计算、筛选和对比，过长新条件保留已存预设", async () => {
  const page = await openPage({ url: "/#calculator" });
  const app = page.runtime;
  Object.assign(app.pickerState, { budget: "100", region: "intl", tool: "own", task: "daily" });
  Object.assign(app.calcState, { model: "智谱 BigModel|GLM-5.3", input: "27", cache: "61", cachePrice: "0.01", budget: "88" });
  app.cmpState.items = [app.PLANS[0]!, app.PLANS[1]!];
  app.savePreset();
  const saved = localStorage.getItem(app.PRESET_KEY), query = app.appQueryString();
  app.tableState.search = "a".repeat(17000);
  app.savePreset();
  await page.settle();
  assert.equal(localStorage.getItem(app.PRESET_KEY), saved);
  assert.match(page.byId("serviceFeedback").textContent!, /条件过长/);
  assert.equal(page.byId<HTMLButtonElement>("loadPresetBtn").disabled, false);
  Object.assign(app.pickerState, app.APP_DEFAULTS.picker);
  Object.assign(app.calcState, app.APP_DEFAULTS.calc);
  app.cmpState.items = [];
  app.restorePreset();
  await page.settle();
  assert.equal(app.appQueryString(), query);
  assert.equal(page.byId<HTMLInputElement>("costCache").value, "61");
  assert.equal(page.byId<HTMLInputElement>("costBudget").value, "88");
  assert.equal(app.cmpState.items.length, 2);
  app.clearPreset();
  await page.settle();
  assert.equal(app.readPreset(), null);
  assert.equal(page.byId<HTMLButtonElement>("loadPresetBtn").disabled, true);
  page.healthy();
});

test("修改其他数字不会掩盖尚未修正的非法输入", async () => {
  const page = await openPage({ url: "/#calculator" });
  const tokens = await input(page, "costTokens", "0");
  assert.equal(button("[data-cost-preset=daily]").getAttribute("aria-pressed"), "false");
  await input(page, "costDays", "20");
  assert.match(page.byId("costResult").textContent!, /有效数字/);
  assert.equal(tokens.value, "0", "刷新情景按钮不能偷偷纠正其他非法输入");
  assert.equal(page.runtime.calcState.tokens, "20000");
  await input(page, "costTokens", "1000");
  assert.match(page.byId("costResult").textContent!, /预计月费/);
  assert.equal(page.runtime.calcState.tokens, "1000");
  page.healthy();
});

test("三种费用情景展示工作量范围与示例口径，预设和手工编辑在分享刷新后保留", async () => {
  let page = await openPage({ url: "/#calculator" });
  assert.equal(page.byId("costResult").querySelectorAll("[data-cost-scenario-result]").length, 3);
  assert.match(page.byId("costResult").textContent!, /不代表真实用户用量/);
  assert.match(page.byId("costResult").textContent!, /范围只模拟总工作量 ±20%/);
  const light = button("[data-cost-preset=light]");
  page.fire(light, "click");
  await page.settle();
  assert.equal(page.byId<HTMLInputElement>("costRequests").value, "20");
  assert.equal(page.byId<HTMLInputElement>("costTokens").value, "5000");
  assert.equal(light.getAttribute("aria-pressed"), "true");
  page.fire(button("[data-cost-preset=heavy]"), "click");
  await page.settle();
  assert.equal(page.byId<HTMLInputElement>("costRequests").value, "300");
  assert.equal(page.byId<HTMLInputElement>("costTokens").value, "40000");
  assert.equal(page.byId<HTMLInputElement>("costDays").value, "26");
  assert.equal(light.getAttribute("aria-pressed"), "false");
  page.fire(button("[data-cost-scenario=conservative]"), "click");
  await page.settle();
  assert.equal(page.byId<HTMLInputElement>("costInput").value, "60");
  assert.equal(page.byId<HTMLInputElement>("costCache").value, "50");
  assert.equal(new URLSearchParams(location.search).get("cscenario"), "conservative");
  const url = location.href;
  page.healthy();
  page = await openPage({ url });
  assert.equal(page.byId<HTMLInputElement>("costRequests").value, "300");
  assert.equal(page.byId<HTMLInputElement>("costInput").value, "60");
  assert.equal(button("[data-cost-scenario=conservative]").getAttribute("aria-pressed"), "true");
  await input(page, "costInput", "75");
  assert.equal(button("[data-cost-scenario=conservative]").getAttribute("aria-pressed"), "false");
  page.healthy();
});

test("选购用量 CTA 带入预算与精确模型，模型改变清除缓存价，无匹配时明确保留", async () => {
  const page = await openPage({ url: "/?budget=200&region=cn&task=hard&proto=deepswe-v1-1" });
  const app = page.runtime;
  Object.assign(app.calcState, { model: app.CALC_DEFAULT_MODEL, cachePrice: "0.2" });
  page.fire(page.byId("checkWorkloadBtn"), "click");
  await page.settle();
  assert.equal(page.byId<HTMLDetailsElement>("costCalculator").open, true);
  assert.equal(page.byId<HTMLInputElement>("costBudget").value, "200");
  assert.equal(page.byId<HTMLSelectElement>("costModel").value, "智谱 BigModel|GLM-5.3");
  assert.equal(page.byId<HTMLInputElement>("costCachePrice").value, "");
  assert.equal(location.hash, "#calculator");
  /* 页面跳到独立计算器视角，带入说明显示在计算器顶部，不留在推荐区。 */
  assert.match(page.byId("costFeedback").textContent!, /同名的 API 模型/);
  assert.equal(page.byId("serviceFeedback").textContent, "");
  Object.assign(app.pickerState, { budget: "any", region: "intl", tool: "cursor", task: "hard" });
  await input(page, "costBudget", "123.4");
  page.fire(page.byId("checkWorkloadBtn"), "click");
  await page.settle();
  assert.equal(page.byId<HTMLInputElement>("costBudget").value, "123.4");
  assert.match(page.byId("costFeedback").textContent!, /没有可精确匹配的 API 报价/);
  assert.equal(page.byId<HTMLSelectElement>("costModel").value, "");
  page.healthy();
});

test("选购条件只切换本区范围，叠加原筛选并在 URL 与刷新后保留", async () => {
  let page = await openPage({ url: "/#s3b" });
  const app = page.runtime;
  Object.assign(app.pickerState, { budget: "100", region: "cn", tool: "claude", billing: "A" });
  app.tableState.search = "GLM";
  app.metricsState.model = "GLM-5.3";
  app.personalState.q = "GLM";
  for (const [name, param] of [["personal", "papply"], ["metrics", "mapply"], ["table", "tapply"]] as const) {
    const control = button(`[data-apply-picker=${name}]`);
    page.fire(control, "click");
    await page.settle();
    assert.equal(app[`${name}State`].fromPicker, true);
    assert.equal(new URLSearchParams(location.search).get(param), "1");
    assert.equal(control.getAttribute("aria-pressed"), "true");
    assert.match(page.byId(name + "Scope").textContent!, /月均预算 ≤¥100.*国内.*Claude Code.*自动续费/);
    assert.match(page.byId(name + "Scope").textContent!, /叠加/);
  }
  assert.equal(app.tableState.search, "GLM");
  assert.equal(app.metricsState.model, "GLM-5.3");
  assert.equal(app.personalState.q, "GLM");
  assert.match(page.byId("personalScope").textContent!, /图中金额为所选支付方式的月均价/);
  assert.match(page.byId("metricsScope").textContent!, /套餐按所选支付方式重算.*取消选购条件可查看 API 参照/);
  assert.match(page.byId("tableScope").textContent!, /保留目录月付\/年付价，并另标选购口径/);
  app.pickerState.billing = "M";
  assert.equal(app.pickerScopeText().endsWith("月付标价"), true);
  app.syncUrl();
  const url = location.href;
  page.fire(button("[data-apply-picker=table]"), "click");
  await page.settle();
  assert.equal(app.tableState.fromPicker, false);
  assert.equal(app.tableState.search, "GLM");
  assert.match(page.byId("tableScope").textContent!, /尚未应用选购条件/);
  page.healthy();
  page = await openPage({ url });
  assert.ok(page.runtime.tableState.fromPicker && page.runtime.personalState.fromPicker && page.runtime.metricsState.fromPicker);
  page.healthy();
});

test("应用个人图条件停用支付切换，取消、重置与历史恢复后同步", async () => {
  const page = await openPage({ url: "/?region=intl&billing=M&pbilling=Y#s1" });
  const app = page.runtime;
  const chips = Array.from(document.querySelectorAll<HTMLButtonElement>("#chipBilling .chip"));
  assert.ok(chips.length > 0 && chips.every((chip) => !chip.disabled));
  page.fire(button("[data-apply-picker=personal]"), "click");
  await page.settle();
  assert.ok(chips.every((chip) => chip.disabled && chip.getAttribute("aria-describedby") === "personalScope"));
  assert.equal(app.personalState.billing, "Y");
  const tooltip = app.personalTooltip(app.findPlanReference("plan-0002")!);
  assert.match(tooltip, /选购口径：\$20\/月/);
  assert.doesNotMatch(tooltip, /折算价：/);
  assert.match(page.byId("personalScope").textContent!, /暂不可切换/);
  const appliedUrl = location.search;
  page.fire(button("[data-apply-picker=personal]"), "click");
  await page.settle();
  assert.ok(chips.every((chip) => !chip.disabled && chip.getAttribute("aria-describedby") == null));
  assert.equal(app.personalState.billing, "Y");
  assert.match(app.personalTooltip(app.findPlanReference("plan-0002")!), /折算价：\$16.67/);
  app.restoreHistoryState(appliedUrl, false);
  await page.settle();
  assert.ok(chips.every((chip) => chip.disabled));
  page.fire(page.byId("personalResetBtn"), "click");
  await page.settle();
  assert.ok(chips.every((chip) => !chip.disabled));
  assert.equal(app.personalState.billing, "M");
  page.healthy();
});

test("输入占比带小数时输出占比不出现浮点误差", async () => {
  const page = await openPage({ url: "/#calculator" });
  page.runtime.calcState.input = "97.9";
  await page.settle();
  const text = page.byId("costResult").textContent!;
  assert.match(text, /当前输入 97\.9% \/ 输出 2\.1%/);
  assert.doesNotMatch(text, /2\.09999/);
  assert.equal(page.runtime.outputSharePct("80"), "20");
  page.healthy();
});

test("触屏设备用系统分享面板发送方案链接，取消不复制，失败时退回复制", async () => {
  let page = await openPage({ url: "/index.html?budget=500&region=intl" });
  const share = async () => { page.fire(page.byId("shareResultsBtn"), "click"); await page.settle(); };
  assert.equal(page.byId("shareResultsBtn").textContent, "复制当前方案链接", "桌面保持复制");
  await share();
  assert.match(page.copied ?? "", /budget=500&region=intl/);
  const shared: ShareData[] = [];
  let shareImpl = async (data: ShareData) => { shared.push(data); };
  const coarse = (media: string) => ({ matches: media === "(pointer: coarse)", media }) as MediaQueryList;
  Object.defineProperty(navigator, "share", { configurable: true, value: (data: ShareData) => shareImpl(data) });
  try {
    window.matchMedia = coarse;
    Object.assign(page.runtime.pickerState, { tool: "codex" });
    await page.settle();
    await share();
    assert.equal(shared.length, 1);
    assert.match(shared[0]!.url!, /budget=500&region=intl&tool=codex/);
    assert.match(shared[0]!.text!, /^Coding Plan 选购条件：月均预算 ≤¥500 · 国际 · Codex/);
    assert.doesNotMatch(page.copied ?? "", /tool=codex/, "系统分享成功时不再复制");
    assert.match(page.byId("serviceFeedback").textContent!, /已打开系统分享/);
    shareImpl = async () => { const error = new Error("cancel"); error.name = "AbortError"; throw error; };
    await share();
    assert.equal(page.byId("serviceFeedback").textContent, "已取消分享。");
    assert.doesNotMatch(page.copied ?? "", /tool=codex/);
    shareImpl = async () => { throw new Error("denied"); };
    await share();
    assert.match(page.copied ?? "", /tool=codex/, "其他失败退回复制链接");
    page.healthy();
    /* 挂载时就支持系统分享的触屏设备，按钮直接写「分享当前方案」。 */
    page = await openPage({ prepare() { window.matchMedia = coarse; } });
    assert.equal(page.byId("shareResultsBtn").textContent, "分享当前方案");
    page.healthy();
  } finally {
    delete (navigator as { share?: unknown }).share;
  }
});
