<script setup lang="ts">
import { DYNAMICS } from '@generated/dynamics';
import { computed } from 'vue';
import officialIndex from '../../../data/news/official.json';
import curatedIndex from '../../../data/news/curated.json';
import { safeLink } from '@domain/core';
import { dynamicStatus, dynamicText } from '@domain/table-format';

interface CuratedNewsItem {
  id: string;
  date: string;
  title: string;
  summary: string;
  category: string;
  vendor: string;
  source: string;
  url: string;
  evidenceUrls?: string[];
  checkedAt: string;
  needsPricingFollowUp?: boolean;
}

interface TimelineRow {
  key: string;
  date: string;
  status: { key: string; label: string };
  title: string;
  text: string;
  source: string;
  href: string;
  curated: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  'model-release': '模型发布',
  'pricing-change': '套餐变动',
  'tool-update': '工具更新',
  deprecation: '退役预警',
  industry: '行业动态',
};

const officialNews: { title: string; url: string; publishedAt: string; source: string }[] = officialIndex.items;
const curatedNews: CuratedNewsItem[] = curatedIndex.items;

const props = defineProps<{ day: string }>();
const sorted = DYNAMICS.slice().sort((a, b) => b.date.localeCompare(a.date));

function canonicalUrl(raw: string | undefined): string {
  return raw ? raw.trim().replace(/\/+$/, '').toLowerCase() : '';
}

function view(row: typeof DYNAMICS[number]): TimelineRow {
  return {
    key: row.date + row.text,
    date: row.date,
    status: dynamicStatus(row, props.day),
    title: '',
    text: dynamicText(row, props.day),
    source: row.source || '来源',
    href: safeLink(row.url),
    curated: false,
  };
}

const manualAnnouncementUrls = new Set(
  sorted.filter(row => !row.checked && row.url).map(row => canonicalUrl(row.url)),
);

const announcements = computed<TimelineRow[]>(() => {
  const manual = sorted.filter(row => !row.checked).map(view);
  const curated: TimelineRow[] = curatedNews
    .filter(item => !manualAnnouncementUrls.has(canonicalUrl(item.url)))
    .map(item => ({
      key: 'curated:' + item.id,
      date: item.date,
      status: { key: 'curated', label: CATEGORY_LABELS[item.category] || '精选动态' },
      title: item.title,
      text: item.summary,
      source: item.source || item.vendor || '来源',
      href: safeLink(item.url),
      curated: true,
    }));
  return [...curated, ...manual].sort((a, b) => b.date.localeCompare(a.date));
});

const checks = computed(() => sorted.filter(row => row.checked).map(view));

const displayedUrls = computed(() => {
  const urls = new Set<string>(manualAnnouncementUrls);
  for (const item of curatedNews) urls.add(canonicalUrl(item.url));
  return urls;
});

const news = computed(() => officialNews.filter(item => !displayedUrls.value.has(canonicalUrl(item.url))));
</script>
<template>
  <ul class="dynamics-list" id="dynamicsList">
    <li v-for="row in announcements" :key="row.key" :class="row.status.key ? `dyn-${row.status.key}` : undefined">
      <span class="dyn-date" :title="row.curated ? '自动筛选并核对官方来源的发布日期' : '来源写明的发生日期'">{{ row.date }}</span>
      <div class="dyn-body">
        <span v-if="row.status.label" class="dyn-status" :class="`dyn-${row.status.key}`">{{ row.status.label }}</span>
        <strong v-if="row.title"> {{ row.title }}：</strong>{{ row.text }}
        <a v-if="row.href" class="dyn-src" :href="row.href" target="_blank" rel="noopener" :title="`打开来源：${row.href}`">{{ row.source }} ↗</a>
      </div>
    </li>
  </ul>
  <details class="method-box">
    <summary>本站核对记录（日期是核对日，不是厂商公告日）</summary>
    <ul class="dynamics-list" id="checkList">
      <li v-for="row in checks" :key="row.key" :class="row.status.key ? `dyn-${row.status.key}` : undefined">
        <span class="dyn-date is-checked" title="本站这一天核对到该状态，不是厂商公告日">核实 {{ row.date }}</span>
        <div class="dyn-body"><span v-if="row.status.label" class="dyn-status" :class="`dyn-${row.status.key}`">{{ row.status.label }}</span> {{ row.text }} <a v-if="row.href" class="dyn-src" :href="row.href" target="_blank" rel="noopener">{{ row.source }} ↗</a></div>
      </li>
    </ul>
  </details>
  <details v-if="news.length" class="method-box" id="officialNews">
    <summary>官方编程新闻（最近 {{ Math.min(news.length, 8) }} 条）</summary>
    <ul>
      <li v-for="item in news.slice(0, 8)" :key="item.url">
        <time :datetime="item.publishedAt">{{ item.publishedAt.slice(0, 10) }}</time> ·
        <a v-if="safeLink(item.url)" :href="safeLink(item.url)" target="_blank" rel="noopener">{{ item.title }}</a><span v-else>{{ item.title }}</span> · {{ item.source }}
      </li>
    </ul>
  </details>
</template>
