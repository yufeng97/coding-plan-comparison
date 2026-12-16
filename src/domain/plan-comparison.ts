import { serviceRisk, findPlanReference, isOneTimePlan, isPriceConfirmed, resolvedField } from "../generated/catalog";
import { cnyOf, displayModelName, mainlandAccessText, METRICS_ALL, planBadges, planPriceLabel, priceUnit } from "./core";
import { planCodingBenchmarks, publicModelDisplayName, publicScoreText } from "./benchmarks";
import { computeMetrics, fmtTok } from "./metrics";
import { annualPaymentText, paymentComparison, type PaymentQuote } from "./picker/payment";
import { provenance } from "./provenance";
import { fmtCpm } from "./table-format";

const METRICS_BY_PLAN = new Map<string, typeof METRICS_ALL>();
for (const row of METRICS_ALL) {
  const refId = typeof row.ref === "string" ? row.ref : row.ref ? findPlanReference(row.ref)?.id : undefined;
  if (!refId) continue;
  const list = METRICS_BY_PLAN.get(refId) ?? [];
  list.push(row);
  METRICS_BY_PLAN.set(refId, list);
}

export function lowestComparablePrice(plans: Plan[]) {
  if (new Set(plans.map(priceUnit)).size !== 1 || plans.some(isOneTimePlan)) return null;
  const prices = plans.map(plan => cnyOf(plan, "M"));
  if (plans.some(plan => serviceRisk(plan) || !isPriceConfirmed(plan))) return null;
  if (!prices.every((price): price is number => price != null && Number.isFinite(price) && price > 0)) return null;
  return new Set(prices).size > 1 ? Math.min(...prices) : null;
}

const compareRows = [
  { id: "payment", label: "所选付款方式" }, { id: "position", label: "定位" }, { id: "price", label: "目录价格" }, { id: "annualTotal", label: "年付全年金额" },
  { id: "quota", label: "额度（官方口径）" }, { id: "metrics", label: "参考月额度与每 M 成本" },
  { id: "models", label: "模型" }, { id: "benchmarks", label: "公开编程评测" },
  { id: "tools", label: "支持工具" }, { id: "mainland", label: "中国大陆可用性" },
  { id: "note", label: "备注" }, { id: "check", label: "价格核查" },
] as const;
type CompareRowId = (typeof compareRows)[number]["id"];
function planMetricsSummary(plan: Plan) {
  const rows = METRICS_BY_PLAN.get(plan.id);
  if (!rows?.length) return "暂无公开可折算额度";
  const parts = rows.slice(0, 2).map((row) => {
    const calc = computeMetrics(row);
    if (!calc) return "";
    const prov = provenance(row);
    const mo = calc.moLow == null ? "" : `约 ${fmtTok(calc.moLow)}${calc.moHigh != null && calc.moHigh > calc.moLow ? "–" + fmtTok(calc.moHigh) : ""}/月`;
    const cpm = calc.costPerM != null ? `${fmtCpm(calc.costPerM)}/M` : "";
    const detail = [mo, cpm].filter(Boolean).join(" · ");
    return detail ? `${displayModelName(row.model)}：${detail}（置信${prov.conf}）` : "";
  }).filter(Boolean);
  return parts.length ? parts.join("；") : "暂无公开可折算额度";
}
function planBenchmarksSummary(plan: Plan) {
  const hits = planCodingBenchmarks(plan);
  if (!hits.length) return "暂无匹配公开榜单成绩";
  return hits.slice(0, 3).map((hit) => `${hit.protocol.name} #${hit.row.rank}/${hit.protocol.total}（${publicModelDisplayName(hit.row.model)} ${publicScoreText(hit.row.score, hit.protocol.unit)}）`).join("；");
}

/* 文字行只计算一次。定位与目录价格由组件渲染，按相同的字段和购买提示判定差异。 */
function rowValue(id: CompareRowId, plan: Plan, payment: string) {
  switch (id) {
    case "payment": return payment;
    case "position": return JSON.stringify([plan.cat, plan.region, planBadges(plan)]);
    case "price": return JSON.stringify([planPriceLabel(plan), plan.priceY == null ? null : planPriceLabel(plan, "Y")]);
    case "annualTotal": return annualPaymentText(plan);
    case "metrics": return planMetricsSummary(plan);
    case "benchmarks": return planBenchmarksSummary(plan);
    case "mainland": return mainlandAccessText(plan);
    case "check": return ""; // 核查来源单独展示，不因链接不同判定套餐有差异。
    default: return resolvedField(plan, id) || (id === "note" ? "—" : "");
  }
}

export function comparisonRows(plans: Plan[], quoteFor: (plan: Plan) => PaymentQuote) {
  const payments = paymentComparison(plans, quoteFor);
  return compareRows.map(row => {
    const values = plans.map((plan, index) => rowValue(row.id, plan, payments[index]!));
    return { ...row, values, differs: new Set(values).size > 1 };
  });
}
