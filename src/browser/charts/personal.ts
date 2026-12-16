import { serviceRisk, resolvedField, isRelay, META, PLANS, isPriceConfirmed, isPersonalMonthly, isRetiredPlan, isOnSalePlan, isDuplicateListing, isFreeCodingEntry } from '../../generated/catalog';
import { personalState, pickerState } from '../../state/app';
import { pickerMonthlyCNY, pickerPaymentQuote, priceLine, pickerFirstPaymentText, matchesPickerPurchase } from '../../state/picker';
import { matchingServiceRisks, cnyOf, priceText, priceOf, currencySymbol, fmtCNY, safeHref, esc, trunc, searchMatcher, planSearchBlob, shortVendor, REGION_LABEL } from '../../domain/core';
import { PAL, RELAY_COLOR, chartHooks, deferChartRender, chartRowHeight, makeChart, CAT_COLOR, tipStyle, axisStyle, chartAxisLabel } from './host';
import { byId, describeChart } from '../dom';
import { chartHeight } from './common';
import { PICKER_BILLING_LABELS } from '../../domain/picker/payment';

/* ---------- 个人订阅价格全景 ---------- */

/** 价格图的人民币月价（已应用选购条件时按所选付款方式）；没有价格时按 0 排在最前。 */
export function personalChartPrice(p: Plan) { return (personalState.fromPicker ? pickerMonthlyCNY(p) : cnyOf(p, personalState.billing)) ?? 0; }

/** 价格图与文字说明共用一次搜索，按各目录实际收录的条件说明其余档位的去向。 */
export function personalView(search: string = personalState.q) {
    const state = personalState;
    const matches = searchMatcher(search);
    const annual = !state.fromPicker && state.billing === "Y";
    const rows: Plan[] = [];
    const inTable: Plan[] = [];
    const free: Plan[] = [];
    const otherFree: Plan[] = [];
    const quote: Plan[] = [];
    for (const plan of PLANS) {
        if (isRetiredPlan(plan) || isDuplicateListing(plan) || serviceRisk(plan)
            || (state.cat !== "all" && plan.cat !== state.cat)
            || (state.region !== "all" && plan.region !== state.region)
            || (matches && !matches(planSearchBlob(plan))))
            continue;
        if (isPersonalMonthly(plan) && isPriceConfirmed(plan) && (!annual || (plan.priceY ?? 0) > 0)) {
            if (!state.fromPicker || matchesPickerPurchase(plan))
                rows.push(plan);
        }
        else if (matches) {
            if (isOnSalePlan(plan)) inTable.push(plan);
            else if (isFreeCodingEntry(plan)) free.push(plan);
            else if (plan.priceM === 0) otherFree.push(plan);
            else quote.push(plan);
        }
    }
    rows.sort((a, b) => personalChartPrice(a) - personalChartPrice(b));
    /* 无筛选时默认只展示最便宜的前 N 档，避免图表过长；可点「显示全部」展开 */
    const noFilter = !state.fromPicker && state.cat === "all" && state.region === "all" && !matches;
    const shown = noFilter && state.limit ? rows.slice(0, state.limit) : rows;
    const excludedCount = inTable.length + free.length + otherFree.length + quote.length;
    return { rows, shown, annual, noFilter, risks: matchingServiceRisks(search), excludedCount, inTable, free, otherFree, quote };
}

/* 个人价格图的搜索防抖由组件登记：历史恢复时取消待执行的搜索并判断是否仍有未生效的输入。 */
export const personalViewHooks: { cancelSearch?: () => void; hasPendingSearch?: () => boolean } = {};

export function cancelPersonalSearch() { personalViewHooks.cancelSearch?.(); }

function personalChartLabels(plans: Plan[]) {
    const regions = new Map<string, Plan["region"] | "both">();
    const labels = plans.map(plan => {
        const label = (isRelay(plan) ? "中转 · " : "") + shortVendor(plan.vendor) + " · " + plan.plan;
        const previous = regions.get(label);
        regions.set(label, previous && previous !== plan.region ? "both" : plan.region);
        return label;
    });
    return labels.map((label, i) => regions.get(label) === "both" ? label + "（" + REGION_LABEL[plans[i]!.region] + "）" : label);
}

export function personalTooltip(p: Plan) {
    const quote = personalState.fromPicker ? pickerPaymentQuote(p) : null;
    const billing = quote ? quote.mode : personalState.billing;
    const y = p.priceY != null ? `年付：${priceText(p, "priceY")}/月（年付折算）` : "年付：未列公开价";
    const unified = quote ? quote.monthlyNative : priceOf(p, billing);
    const unifiedCNY = quote ? quote.monthlyCNY : cnyOf(p, billing);
    const uni = unified != null ? `${currencySymbol(p.cur) + Number(unified.toFixed(2))} ≈ ${fmtCNY(unifiedCNY ?? 0)}` : "—";
    const href = safeHref(p.url);
    return `<b style="font-size:13.5px">${esc(p.vendor)} · ${esc(p.plan)}</b><br/>
    地区：${REGION_LABEL[p.region]}<br/>
    ${quote ? `选购口径：${esc(priceLine(p))}<br/>首次付款：${esc(pickerFirstPaymentText(p))}<br/>` : ""}
    ${billing === "Y" ? `折算价：${esc(uni)}<br/>` : ""}
    月付：${p.priceM != null ? esc(priceText(p, "priceM")) : "—"} ｜ ${esc(y)}<br/>
    <span style="color:${PAL.gold}">额度：</span>${esc(trunc(resolvedField(p, "quota"), 120))}<br/>
    <span style="color:${PAL.info}">模型：</span>${esc(trunc(resolvedField(p, "models"), 120))}<br/>
    ${isRelay(p) ? `<span style="color:${RELAY_COLOR}">中转站，不和官方订阅比单价</span><br/>` : ""}
    ${p.note ? `<span style="color:${PAL.dim}">备注：${esc(trunc(p.note, 60))}</span><br/>` : ""}
    ${href ? `<span style="color:${PAL.dim};font-size:11.5px">来源：${href} · 数据截至 ${esc(META.updated)}</span><br/>` : ""}<span style="color:${PAL.dim};font-size:11px">点击柱条查看完整权益与历史变更</span>`;
}

/** 价格柱：图表数据项保留套餐对象，提示框与测试据此读取。 */
export type PlanBar = { value: number; itemStyle: Record<string, unknown>; _p: Plan };

export function renderPersonalChart(displayedPlans?: Plan[]) {
    if (deferChartRender("chartPersonal", renderPersonalChart))
        return;
    /* 图中的档位都有所选口径的价格；缺价时按 0 处理，与原先的数值运算一致。 */
    const price = personalChartPrice;
    const shown = displayedPlans ?? personalView().shown;
    const el = byId("chartPersonal")!;
    /* 初始化/缩放时需要真实容器宽度，空态在完成配置后再隐藏 canvas。 */
    el.hidden = false;
    el.style.height = chartHeight(shown.length, chartRowHeight(el, 30), 130, 420) + "px";
    const chart = makeChart("chartPersonal");
    const labels = personalChartLabels(shown);
    const data: PlanBar[] = shown.map((p) => ({
        value: Math.round(price(p) * 10) / 10,
        itemStyle: { color: isRelay(p) ? RELAY_COLOR : CAT_COLOR[p.cat], borderRadius: [0, 4, 4, 0] },
        _p: p,
    }));
    chart.setOption({
        backgroundColor: "transparent",
        textStyle: { fontFamily: PAL.sans },
        tooltip: { trigger: "item", ...tipStyle(el), formatter: (d: { data: PlanBar }) => personalTooltip(d.data._p) },
        grid: { left: 12, right: 64, top: 24, bottom: 44, containLabel: true },
        xAxis: { type: "value", name: "人民币（元/月）", nameLocation: "middle", nameGap: 30, nameTextStyle: { color: PAL.dim, fontSize: 11, fontFamily: PAL.sans }, ...axisStyle() },
        yAxis: {
            type: "category", data: labels, inverse: true, ...axisStyle(),
            axisLabel: chartAxisLabel(el),
            axisLine: { lineStyle: { color: PAL.axisLine } },
        },
        series: [
            {
                type: "bar", data, barWidth: 16, cursor: "pointer",
                label: { show: true, position: "right", color: PAL.text, fontSize: 12, formatter: (d: { value: number }) => "¥" + d.value.toLocaleString("zh-CN") },
            },
        ],
    }, true);
    if (typeof chart.off === "function" && typeof chart.on === "function") {
        chart.off("click");
        chart.on("click", (params) => {
            const item: unknown = params && typeof params === "object" && "data" in params ? params.data : null;
            const plan = item && typeof item === "object" && "_p" in item ? (item as { _p?: Plan })._p : null;
            if (plan?.id)
                chartHooks.onPlanClick?.(plan.id);
        });
    }
    chart.resize();
    el.hidden = shown.length === 0;
    const billingLabel = personalState.fromPicker ? PICKER_BILLING_LABELS[pickerState.billing] + "月均" : personalState.billing === "Y" ? "年付折月" : "月付";
    /* 应用选购条件时金额来自帮我选的付款口径，说明也按同一口径写。 */
    const priceBasis = (p: Plan) => personalState.fromPicker
        ? (pickerPaymentQuote(p).inferred ? "（未单列自动续费价，按标价）" : "")
        : "";
    describeChart("chartPersonal", "个人订阅价格全景（" + billingLabel + "，人民币/月）" + shown.length + " 档，最低三档：" + shown.slice(0, 3).map((p, i) => labels[i] + " " + fmtCNY(price(p)) + priceBasis(p)).join("、"));
}
