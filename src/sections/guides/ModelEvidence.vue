<script setup lang="ts">
import { priceCheckOf } from "@generated/catalog";
import { safeLink } from "@domain/core";
import { publicBenchmarkConfiguration, publicScoreText, publicUncertaintyLabel } from "@domain/benchmarks";
import { apiRates, apiLimits, historyPath, type Guide } from "@domain/guides";
defineProps<{model: NonNullable<Guide["model"]>; root: string}>();
</script>
<template>
  <section v-if="model.restrictions.length" aria-labelledby="model-access-conditions">
    <h2 id="model-access-conditions">订阅与客户端条件</h2>
    <ul>
      <li v-for="offer in model.restrictions" :key="offer.condition" class="guide-note">
        <div class="guide-actions">
          <a v-for="plan in offer.plans" :key="plan.id" :href="root + historyPath(plan.id)">{{ plan.name }}</a>
        </div>
        <p>{{ offer.condition }}</p>
        <div class="guide-actions">
          <a v-for="source in offer.sources" :key="source.url" :href="safeLink(source.url)" target="_blank" rel="noopener">{{ source.label }} ↗</a>
        </div>
      </li>
    </ul>
  </section>
  <section>
    <h2>API 计价</h2>
    <p v-if="!model.apis.length">此型号尚无明确的 API 报价。</p>
    <div class="guide-grid plans">
      <article v-for="api in model.apis" :key="api.vendor + api.model">
        <h3>{{ api.vendor }} · {{ api.model }}</h3>
        <p class="guide-price">{{ apiRates(api) }}</p>
        <p>{{ apiLimits(api) }}</p>
        <p>{{ api.note }}</p>
        <a :href="safeLink(api.url)" target="_blank" rel="noopener">定价依据 ↗</a> · 核查 {{ priceCheckOf(api, "api")?.checkedAt || "未核实" }}
      </article>
    </div>
  </section>
  <section>
    <h2>模型能力与评测</h2>
    <p class="guide-note">上下文、输出上限与工具权限以对应端点和套餐说明为准。缺少明确版本依据时未核实。不同协议和配置的分数不可直接比较。</p>
    <details v-for="report in model.reports" :key="report.sourceUrl" class="guide-detail">
      <summary>{{ report.publisher }} 自报指标 · {{ report.metrics.length }} 项</summary>
      <p v-for="m in report.metrics" :key="m.name + m.note">{{ m.category }} · {{ m.name }} {{ m.approximate ? '约' : '' }}{{ m.bound }}{{ m.value }}{{ m.unit }} {{ m.reasoning }} {{ m.note }}</p>
      <a :href="safeLink(report.sourceUrl)" target="_blank" rel="noopener">发布方来源 ↗</a> · {{ report.checkedAt }}
    </details>
    <p v-if="!model.scores.length">未查到对应版本的公开评测成绩。</p>
    <details v-for="{protocol, row} in model.scores" :key="row.id" class="guide-detail">
      <summary>{{ protocol.name }} · {{ row.model }} · {{ publicScoreText(row.score, protocol.unit) }}</summary>
      <p>{{ protocol.metric }} · {{ publicUncertaintyLabel(row) }}</p>
      <p>{{ publicBenchmarkConfiguration(row) }}</p>
      <a :href="safeLink(row.sourceUrl)" target="_blank" rel="noopener">核对原榜 ↗</a> · {{ row.checkedAt }}
    </details>
    <h2>相关动态</h2>
    <p v-if="!model.news.length">暂未收录该版本动态。<a :href="root + '#dynamics'">查看最新公告</a></p>
    <p v-for="news in model.news" :key="news.date + news.url" class="guide-detail"><a :href="safeLink(news.url)" target="_blank" rel="noopener">发布 {{ news.date }} ↗</a> {{ news.text }}</p>
  </section>
</template>
