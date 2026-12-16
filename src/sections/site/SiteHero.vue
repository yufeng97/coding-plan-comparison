<script setup lang="ts">
/* 首屏标题：数据版本、参考汇率、最新动态速览与核价概况。 */
import { META, RATE_USD_CNY, PRICE_CHECKS } from '@generated/catalog';
import SiteStats from './SiteStats.vue';
import { chinaCalendarDay } from '@domain/table-format';

const entries = Object.values(PRICE_CHECKS.rows);
const pending = entries.filter((row) => row.status === 'unverified').length;
const retired = entries.filter((row) => row.status === 'retired').length;
const auditSummary = `价格逐条核查：${PRICE_CHECKS.checkedAt} · ${entries.length} 条记录，${entries.length - pending - retired} 条已确认（含询价），${pending} 条待核实，${retired} 条停售。待核实历史价仅保留作参考，不参与推荐与排行。`;
function search(event: Event) {
  const query = (event.currentTarget as HTMLFormElement).querySelector('input')!.value.trim();
  window.location.assign('./discover/' + (query ? '#find=' + encodeURIComponent(query) : ''));
}
const today = chinaCalendarDay();
const latestNews = __NEWS_PREVIEWS__.find(item => item.date <= today);
</script>
<template>
  <section class="hero">
    <div class="hero-inner">
      <div class="hero-top">
        <div>
          <h1>Coding Plan <span>比价中心</span></h1>
          <p class="hero-intro">按预算选 AI 编程套餐，比较订阅和 API 月费。</p>
        </div>
        <div class="hero-lookup">
          <form role="search" action="./discover/" @submit.prevent="search">
            <input type="search" class="search-input" id="planLookup" aria-label="搜索套餐、工具或模型" maxlength="100" placeholder="搜套餐、工具或模型" />
            <button type="submit" aria-label="全站搜索"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg></button>
          </form>
          <a v-if="latestNews" class="hero-news-pill" href="#dynamics">
            <span class="hero-news-tag">最新动态</span>
            <time :datetime="latestNews.date">{{ latestNews.date }}</time>
            <span class="hero-news-text" :title="latestNews.title">{{ latestNews.title }}</span>
            <span class="hero-news-more" aria-hidden="true">→</span>
          </a>
        </div>
      </div>
      <details class="hero-details" id="heroDetails">
        <summary id="heroDetailsSummary">数据覆盖与核价信息</summary>
        <p class="hero-meta">数据版本 <strong id="heroDate">{{ META.updated }}</strong> · 参考汇率 USD/CNY <span id="rateText">{{ RATE_USD_CNY }}</span></p>
        <p class="hero-meta" id="priceAuditSummary">{{ auditSummary }}</p>
        <site-stats></site-stats>
      </details>
    </div>
  </section>
</template>
