<script setup lang="ts">
import { computed, ref } from "vue";
import { foldSearch, queryHit } from "@domain/core";
import { publicBenchmarkDate } from "@domain/benchmarks";
import SourceLink from "../../components/SourceLink.vue";

const props = defineProps<{ reports: PublishedModelReport[]; search: string }>();
const chosen = ref("");
const matches = computed(() => props.reports.filter(r => queryHit(foldSearch(r.publisher + " " + r.model), props.search)));
const publishers = computed(() => [...new Set(matches.value.map(r => r.publisher))]);
const report = computed(() => matches.value.find(r => r.model === chosen.value) ??
  (props.search.trim() && matches.value.length === 1 ? matches.value[0] : undefined));
</script>

<template>
  <section v-if="matches.length" aria-label="厂商公布的模型指标" class="model-report">
    <label class="maintenance-select">厂商公布的模型指标
      <select :value="report?.model || ''" @change="chosen = ($event.target as HTMLSelectElement).value">
        <option value="" :disabled="!!search.trim() && matches.length === 1">选择模型（{{ matches.length }} 款）</option>
        <optgroup v-for="publisher in publishers" :key="publisher" :label="publisher">
          <option v-for="item in matches.filter(r => r.publisher === publisher)" :key="item.model" :value="item.model">{{ item.model }}</option>
        </optgroup>
      </select>
    </label>
    <template v-if="report">
      <p class="maintenance-meta">{{ report.publisher }}<template v-if="report.publishedAt"> · 资料发布于 {{ report.publishedAt }}</template> · 本站核查 {{ publicBenchmarkDate(report.checkedAt) }}
        <template v-if="report.announcementUrl && report.announcementUrl !== report.sourceUrl">
          · <SourceLink :url="report.announcementUrl" label="发布博客" />
          · <SourceLink :url="report.sourceUrl" :label="report.sourceUrl.includes('/api/') ? '博客原始数据' : '模型卡'" />
        </template>
        <template v-else> · <SourceLink :url="report.sourceUrl" label="官方原文" /></template>
        <template v-if="report.methodologyUrl"> · <SourceLink :url="report.methodologyUrl" label="评测方法" /></template>
        <template v-for="ref in report.references" :key="ref.url"> · <SourceLink :url="ref.url" :label="ref.label" /></template>
      </p>
      <div class="table-wrap" tabindex="0" :aria-label="report.model + ' 厂商公布指标'" role="region">
        <table>
          <caption>{{ report.model }} · {{ report.publisher }} 公布的评测结果</caption>
          <thead><tr><th scope="col">指标</th><th scope="col">结果</th><th scope="col">类别</th><th scope="col">评测条件</th></tr></thead>
          <tbody><tr v-for="metric in report.metrics" :key="JSON.stringify([metric.category, metric.name, metric.reasoning, metric.note])">
            <th scope="row">{{ metric.name }}</th>
            <td><span :class="{ 'money-value': metric.unit === 'USD' }">{{ metric.approximate ? '≈' : metric.bound }}{{ metric.value.toLocaleString('zh-CN', { maximumFractionDigits: 10 }) }}{{ metric.unit === '%' ? '%' : ' ' + metric.unit }}</span></td>
            <td>{{ metric.category }}</td><td><template v-if="metric.reasoning !== undefined">推理档位{{ metric.reasoning ? ' ' + metric.reasoning : '未披露' }} · </template>{{ metric.note || '见官方原文' }}</td>
          </tr></tbody>
        </table>
      </div>
    </template>
  </section>
</template>

<style scoped>
.model-report { margin: 16px 0; }
.model-report label { max-width: 25rem; }
.model-report caption { padding: 10px 12px; text-align: left; color: var(--muted); font-size: 12px; }
.model-report th, .model-report td { text-align: left; }
.model-report td:nth-child(2) { white-space: nowrap; font-family: var(--mono); font-variant-numeric: tabular-nums; font-synthesis-weight: none; }
</style>
