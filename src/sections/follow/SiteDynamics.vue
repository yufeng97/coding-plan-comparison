<script setup lang="ts">
import { DYNAMICS } from '@generated/dynamics';
import { computed, onMounted, ref } from 'vue';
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
  note?: string;
  source: string;
  href: string;
  needsPricingFollowUp?: boolean;
  evidenceUrls?: string[];
}

const CATEGORY_LABELS: Record<string, string> = {
  'model-release': '模型发布',
  'pricing-change': '套餐变动',
  'tool-update': '工具更新',
  deprecation: '退役预警',
  industry: '行业动态',
};

const curatedNews: CuratedNewsItem[] = curatedIndex.items;

const props = defineProps<{ day: string }>();
// 构建和接管时保留相同的原生折叠与首条预览，挂载后再补齐历史正文。
const mounted = ref(false);
onMounted(() => { mounted.value = true; });
const sorted = DYNAMICS.slice().sort((a, b) => b.date.localeCompare(a.date));

function canonicalUrl(raw: string | undefined): string {
  if (!raw || !URL.canParse(raw)) return raw || '';
  const url = new URL(raw);
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/^utm_|^(gclid|dclid|fbclid|msclkid|mc_cid|mc_eid|igshid)$/i.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url.origin + url.pathname.replace(/\/+$/, '') + url.search;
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
  };
}

const announcements = computed<TimelineRow[]>(() => {
  const manual = sorted.filter(row => !row.checked).map(view);
  const manualByEvent = new Map(manual.map(row => [row.date + ' ' + canonicalUrl(row.href), row]));
  const curated: TimelineRow[] = [];
  for (const item of curatedNews) {
    const existing = manualByEvent.get(item.date + ' ' + canonicalUrl(item.url));
    if (existing) {
      existing.title = item.title;
      existing.note = existing.text !== item.summary ? item.summary : undefined;
      existing.needsPricingFollowUp = item.needsPricingFollowUp;
      existing.evidenceUrls = item.evidenceUrls;
      continue;
    }
    curated.push({
      key: 'curated:' + item.id,
      date: item.date,
      status: { key: 'curated', label: CATEGORY_LABELS[item.category] || '精选动态' },
      title: item.title,
      text: item.summary,
      source: item.source || item.vendor || '来源',
      href: safeLink(item.url),
      needsPricingFollowUp: item.needsPricingFollowUp,
      evidenceUrls: item.evidenceUrls,
    });
  }
  return [...curated, ...manual].sort((a, b) => b.date.localeCompare(a.date));
});

const groups = computed(() => {
  const past = announcements.value.filter(row => row.date <= props.day);
  const upcoming = announcements.value.filter(row => row.date > props.day).sort((a, b) => a.date.localeCompare(b.date));
  return [
    { id: 'dynamicsList', title: '最近公告', rows: past.slice(0, 8), expanded: true },
    { id: 'upcomingList', title: '即将生效', rows: upcoming },
    { id: 'earlierList', title: '更早公告', rows: past.slice(8) },
    { id: 'checkList', title: '本站核对记录（按核对日）', rows: sorted.filter(row => row.checked).map(view) },
  ].filter(group => group.rows.length);
});

const displayedUrls = computed(() => new Set(announcements.value.map(item => canonicalUrl(item.href))));

const news = computed(() => __OFFICIAL_NEWS__.filter(item => !displayedUrls.value.has(canonicalUrl(item.url))));
</script>
<template>
  <component v-for="group in groups" :key="group.id" :is="group.expanded ? 'div' : 'details'" :class="{ 'method-box': !group.expanded }">
    <h3 v-if="group.expanded" class="dyn-heading">{{ group.title }}</h3>
    <summary v-else>{{ group.title }} · {{ group.rows.length }} 条</summary>
    <ul class="dynamics-list" :id="group.id">
        <li v-for="row in mounted || group.expanded ? group.rows : group.rows.slice(0, 1)" :key="row.key" :class="row.status.key ? `dyn-${row.status.key}` : undefined">
        <time class="dyn-date" :datetime="row.date" :class="{ 'is-checked': group.id === 'checkList' }">{{ group.id === 'checkList' ? '核实 ' : '' }}{{ row.date }}</time>
        <div class="dyn-body">
          <span v-if="row.status.label" class="dyn-status" :class="`dyn-${row.status.key}`">{{ row.status.label }}</span>
          <strong v-if="row.title" class="dyn-title">{{ row.title }}</strong>{{ row.text }}
          <span v-if="row.needsPricingFollowUp" class="dyn-price-note">套餐价格与额度待复核</span>
          <a v-if="row.href" class="dyn-src" :href="row.href" target="_blank" rel="noopener" :title="`打开来源：${row.href}`">{{ row.source }} ↗</a>
          <template v-for="(url, index) in row.evidenceUrls" :key="url"><a v-if="safeLink(url)" class="dyn-src" :href="safeLink(url)" target="_blank" rel="noopener">补充来源 {{ index + 1 }} ↗</a></template>
          <details v-if="row.note"><summary>选购影响</summary><p>{{ row.note }}</p></details>
        </div>
      </li>
    </ul>
  </component>
  <details v-if="news.length" class="method-box" id="officialNews">
    <summary>更多官方编程新闻 · {{ news.length }} 条</summary>
    <p class="maintenance-meta">以下为官方公告索引（仅保留原文标题、发布日期与发布来源，不做主观分类猜测；所有未进入上方精选的官方公告均完整保留）。</p>
    <ul>
      <li v-for="item in mounted ? news : news.slice(0, 1)" :key="item.url">
        <time :datetime="item.publishedAt">{{ item.publishedAt.slice(0, 10) }}</time> ·
        <a v-if="safeLink(item.url)" :href="safeLink(item.url)" target="_blank" rel="noopener">{{ item.title }}</a><span v-else>{{ item.title }}</span> · {{ item.source }}
      </li>
    </ul>
  </details>
</template>
