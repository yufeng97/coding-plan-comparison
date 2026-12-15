<script setup lang="ts">
import { computed } from "vue";
import { fmtCNY } from "@domain/core";
import { TOKEN_LEGEND } from "@browser/charts/tokens";
import { weeklyRows } from "./chart-models";
import ChartLegend from "../../components/ChartLegend.vue";
import { useChartLifecycle } from "../../composables/chart-lifecycle";
useChartLifecycle("chartTokens");
withDefaults(defineProps<{ showDetails?: boolean }>(), { showDetails: true });
const rows = computed(weeklyRows);
function per100(midM: number, priceCNY: number) { return priceCNY > 0 ? (midM / priceCNY * 100).toFixed(1) + "M" : "—"; }
</script>
<template>
  <div class="grid-2">
    <div class="chart-card">
      <ChartLegend id="tokensLegend" chart="chartTokens" label="每周 tokens 图例" :items="TOKEN_LEGEND" />
      <div class="legend-inline" role="group" aria-label="每周额度区间">
        <strong>每周额度</strong>
        <span><i class="key-solid"></i>实色至下限</span>
        <span><i class="key-upper"></i>淡色至上限</span>
      </div>
      <div id="chartTokens" class="chart chart-fixed"></div>
    </div>
    <div class="chart-card card-text" id="tokenInsight">
      <div v-if="showDetails" class="token-insight-list" tabindex="0" role="region" aria-label="全部厂商的每周 tokens 性价比明细">
        <h3>性价比：每 ¥100/月 能买到多少每周 tokens（全部厂商）</h3>
        <p class="token-insight-count">共 {{ rows.length }} 档，按性价比排序；列表可在框内滚动查看。</p>
        <table class="mini-table">
          <caption class="sr-only">每 ¥100/月 可得的每周 tokens，按性价比从高到低</caption>
          <tbody>
            <tr v-for="row in rows" :key="row.label + row.model">
              <td>{{ row.label }}<span class="token-insight-meta"><span class="money-value">{{ fmtCNY(row.priceCNY) }}</span>/月 · <span v-if="row.isOfficial" class="conf conf-hi">官方额度折算</span><span v-else class="conf" :class="row.conf === '低' ? 'conf-lo' : 'conf-mid'">估算·{{ row.conf || "低" }}</span></span></td>
              <td><b>{{ per100(row.midM, row.priceCNY) }}</b> tokens/周</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="token-insight-note">公平比较提示：不同模型的 token 数不能代表产出质量。<span class="text-green">绿色柱</span>为官方每周额度按官方积分系数折算（80/20、95% 缓存；上限含非高峰 5 折），<span class="text-gold">黄色柱</span>为其他折算或社区推算，淡色描边段表示区间上限。厂商自己的估算另见提示。横轴为对数刻度，相邻主刻度为十倍。估算受单次用量、缓存率和动态限流影响，仅供量级参考；完整方法与置信度见「额度深度对比」。</p>
    </div>
  </div>
</template>
