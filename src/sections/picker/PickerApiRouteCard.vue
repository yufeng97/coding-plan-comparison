<script setup lang="ts">
import { computed } from "vue";
import { planTitle, safeLink } from "@domain/core";
import { fmtCalcCNY } from "@domain/workload";
import type { ApiRouteReference } from "@domain/picker/routes";
import { effectiveWorkload, resumeWorkloadCalculator } from "@app/calculator";
import { navigateToSection } from "@app/navigation";
import { pickerDefault } from "@state/picker";
import { calcState, calcUiState } from "@state/app";
import MonthlyComparison from "../calculator/MonthlyComparison.vue";

defineProps<{ apiRef: ApiRouteReference; protocolName: string }>();
const state = computed(effectiveWorkload);
const showExamples = computed(() => !pickerDefault.value?.apiKey && !calcState.model && !calcUiState.usage);
</script>

<template>
  <div class="quick-card quick-card-api" style="--qc-accent: var(--bill-api)">
    <div class="qc-title">
      <span class="qc-title-label">{{ apiRef.isFreeBudget ? '自备 Key（BYOK）' : '按量计费' }}</span>
    </div>
    <h2 class="qc-plan">{{ apiRef.isFreeBudget ? '工具可以免费，模型调用要另算' : pickerDefault ? '换成 API，每月差多少？' : '单独估算 API 费用' }}</h2>
    <div class="qc-body">
      <MonthlyComparison v-if="!apiRef.isFreeBudget" :state="state" interactive />

      <div v-if="apiRef.isFreeBudget && apiRef.freeByokTools.length" class="qc-api-tools">
        <span class="qc-kpi-label">{{ apiRef.freeByokIntlFallback ? '常见免费 BYOK 工具（国内暂无，以下为国际开源参考）' : '常见免费 BYOK 工具' }}</span>
        <p class="qc-api-tools-list">
          <template v-for="(tool, idx) in apiRef.freeByokTools" :key="tool.id">
            <template v-if="idx"> · </template>
            <a v-if="safeLink(tool.url)" :href="safeLink(tool.url)" target="_blank" rel="noopener">{{ planTitle(tool) }}</a>
            <span v-else>{{ planTitle(tool) }}</span>
          </template>
        </p>
      </div>

      <template v-if="showExamples && apiRef.items.length && !apiRef.isFreeBudget">
        <p class="qc-api-note">其他型号示例 · {{ apiRef.sampleMonthlyM }}M tokens/月，输入 80%、缓存命中 95%，缺缓存价按普通输入计。</p>
        <ul class="qc-api-list">
          <li v-for="item in apiRef.items" :key="item.api.vendor + item.api.model">
            <span class="qc-api-name">
              <strong>{{ item.api.label }}</strong>
              <small v-if="item.scoreText">{{ protocolName }} {{ item.scoreText }}</small>
            </span>
            <span class="qc-api-cost">约 {{ fmtCalcCNY(item.monthlyCNY) }}/月</span>
          </li>
        </ul>
      </template>
      <p v-if="apiRef.isFreeBudget" class="qc-api-note">零预算先试含推理额度的免费档。自备 Key 时由模型供应商计费，免费工具不抵扣 API 账单。</p>
    </div>
    <div class="qc-actions qc-actions-single">
      <button type="button" class="qc-action qc-primary" @click="resumeWorkloadCalculator">调整用量或导入日志 →</button>
    </div>
    <div class="qc-source">
      <a class="qc-ext-link" href="#s4" @click.prevent="navigateToSection('#s4')">查看完整 API 单价对比 →</a>
    </div>
  </div>
</template>
