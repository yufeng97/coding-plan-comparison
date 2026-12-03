<script setup lang="ts">
import { fmtCNY, planTitle, safeLink } from "@domain/core";
import type { ApiRouteReference } from "@domain/picker/routes";
import { openWorkloadCalculator } from "@app/calculator";
import { navigateToSection } from "@app/navigation";

defineProps<{ apiRef: ApiRouteReference; protocolName: string }>();
</script>

<template>
  <div class="quick-card quick-card-api" style="--qc-accent: var(--gold)">
    <div class="qc-title">
      <span class="qc-title-label">{{ apiRef.isFreeBudget ? '免费工具（BYOK）+ 按量 API' : '轻量 / 按量 API 对照' }}</span>
    </div>
    <h3 class="qc-plan">{{ apiRef.isFreeBudget ? '开源免费工具 + 自备 API Key' : '不买订阅 · 按实际用量付费' }}</h3>
    <div class="qc-value">
      <em>按量计费</em>
      <small class="qc-converted">以轻度 {{ apiRef.lightMonthlyM }}M tokens/月估算</small>
    </div>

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

    <ul class="qc-api-list">
      <li v-for="item in apiRef.items" :key="item.api.vendor + item.api.model">
        <span class="qc-api-name">
          <strong>{{ item.api.label }}</strong>
          <small v-if="item.scoreText">{{ protocolName }} {{ item.scoreText }}</small>
        </span>
        <span class="qc-api-cost">约 {{ fmtCNY(item.monthlyCNY) }}/月</span>
      </li>
    </ul>

    <p class="qc-api-note">按 80% 输入、95% 缓存命中估算。用量偏轻时，直接按量付常比固定月费更省，且不受 5 小时窗口限制。</p>

    <div class="qc-actions qc-actions-single">
      <button type="button" class="qc-action qc-primary" @click="openWorkloadCalculator()">按我的用量算账 →</button>
    </div>
    <a class="qc-ext-link" href="#s4" @click.prevent="navigateToSection('#s4')">查看完整 API 单价对比 →</a>
  </div>
</template>
