<script setup lang="ts">
import { DYNAMICS } from '@generated/dynamics';
import { computed, onMounted, ref, watch } from 'vue';
import curatedIndex from '../../../data/news/curated.json';
import { siteViewState } from '@state/app';
import { foldSearch, safeLink, searchMatcher } from '@domain/core';
import { timeline } from '@domain/news.mjs';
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
  fullText?: string;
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

const announcements = timeline(DYNAMICS, curatedNews, __OFFICIAL_NEWS__);
type Event = typeof announcements[number];

function display(entry: Event): TimelineRow {
  if (entry.kind === 'manual') {
    const row = view(entry.row);
    if (entry.row.title) row.title = entry.title;
    if (entry.row.summary) {
      row.fullText = row.text;
      row.text = entry.row.summary;
    }
    return row;
  }
  const { item } = entry;
  const base = { key: entry.kind + ':' + item.url, date: entry.date, title: entry.title, source: item.source, href: safeLink(item.url) };
  if (entry.kind === 'official') return { ...base, text: '', status: { key: 'official', label: '官方原题' } };
  const selected = entry.item;
  const main = entry.row ? view(entry.row) : {
    ...base, status: { key: 'curated', label: CATEGORY_LABELS[selected.category] || '精选动态' },
    text: selected.summary,
  };
  return {
    ...main, title: selected.title,
    note: main.text !== selected.summary ? selected.summary : undefined,
    needsPricingFollowUp: selected.needsPricingFollowUp,
    evidenceUrls: selected.evidenceUrls,
  };
}

const past = computed(() => announcements.filter(row => row.date <= props.day));
const query = ref('');
const searchBox = ref<HTMLInputElement>();
const pricingOnly = ref(false);
const matches = computed(() => !!query.value.trim() || pricingOnly.value);
const found = computed(() => {
  if (!matches.value) return [];
  const match = searchMatcher(query.value);
  return past.value.map(display).filter(row => {
    const content = [row.title, row.text, row.fullText, row.note, row.status.label].join(' ');
    if (pricingOnly.value && !row.needsPricingFollowUp && !/价格|调价|降价|涨价|额度|定价|计费|月费|套餐|免费|用量上限|pricing|quota|rate limits?/i.test(content)) return false;
    return !match || match(foldSearch(content + ' ' + row.source + ' ' + row.date));
  });
});
// 从首页的最新动态再次进入时，首条应与预览一致。
watch(() => [siteViewState.current, siteViewState.newsTab], () => { query.value = ''; pricingOnly.value = false; });
const groups = computed(() => matches.value ? [
  { id: 'matchedNews', title: '匹配已发布动态 · ' + found.value.length + ' 条', rows: found.value, expanded: true },
] : [
  { id: 'dynamicsList', title: '最近公告', rows: past.value.slice(0, 8).map(display), expanded: true },
  { id: 'upcomingList', title: '即将生效', rows: announcements.filter(row => row.kind !== 'official' && row.date > props.day)
    .sort((a, b) => a.date.localeCompare(b.date)).map(display) },
  { id: 'earlierList', title: '更早公告', rows: past.value.slice(8).filter(row => row.kind !== 'official').map(display) },
  { id: 'checkList', title: '本站核对记录（按核对日）', rows: sorted.filter(row => row.checked).map(view) },
].filter(group => group.rows.length));

const news = computed(() => past.value.slice(8).flatMap(row => row.kind === 'official' ? [row.item] : []));
</script>
<template>
  <div class="news-search" role="search">
    <input type="search" class="search-input" ref="searchBox" v-model="query" :disabled="!mounted" maxlength="100"
      aria-label="搜索已发布动态" placeholder="搜索全部已发布动态，如 Copilot、涨价" />
    <button type="button" class="chip" :disabled="!mounted" :aria-pressed="pricingOnly" :class="{ active: pricingOnly }" @click="pricingOnly = !pricingOnly">价格与额度相关</button>
    <button v-if="matches" type="button" class="linkish" @click="query = ''; pricingOnly = false; searchBox?.focus()">清除搜索</button>
  </div>
  <p v-if="matches && !found.length" class="maintenance-meta" role="status">试试厂商名、工具名或更短的关键词。</p>
  <component v-for="group in groups" :key="group.id" :is="group.expanded ? 'div' : 'details'" :class="{ 'method-box': !group.expanded }">
    <h3 v-if="group.expanded" class="dyn-heading" aria-live="polite">{{ group.title }}</h3>
    <summary v-else>{{ group.title }} · {{ group.rows.length }} 条</summary>
    <ul class="dynamics-list" :id="group.id">
      <li v-for="row in mounted || group.expanded ? group.rows : group.rows.slice(0, 1)" :key="row.key" :class="row.status.key ? `dyn-${row.status.key}` : undefined">
        <time class="dyn-date" :datetime="row.date" :class="{ 'is-checked': group.id === 'checkList' }">{{ group.id === 'checkList' ? '核实 ' : '' }}{{ row.date }}</time>
        <div class="dyn-body">
          <span v-if="row.status.label" class="dyn-status" :class="`dyn-${row.status.key}`">{{ row.status.label }}</span>
          <strong v-if="row.title" class="dyn-title">{{ row.title }}</strong>
          <template v-if="row.fullText">
            <p>{{ row.text }}</p>
            <details><summary>查看完整公告</summary><p>{{ row.fullText }}</p></details>
          </template>
          <template v-else>{{ row.text }}</template>
          <span v-if="row.needsPricingFollowUp" class="dyn-price-note">套餐价格与额度待复核</span>
          <a v-if="row.href" class="dyn-src" :href="row.href" target="_blank" rel="noopener" :title="`打开来源：${row.href}`">{{ row.source }} ↗</a>
          <template v-for="(url, index) in row.evidenceUrls" :key="url"><a v-if="safeLink(url)" class="dyn-src" :href="safeLink(url)" target="_blank" rel="noopener">补充来源 {{ index + 1 }} ↗</a></template>
          <details v-if="row.note"><summary>选购影响</summary><p>{{ row.note }}</p></details>
        </div>
      </li>
    </ul>
  </component>
  <details v-if="!matches && news.length" class="method-box" id="officialNews">
    <summary>更多官方编程新闻 · {{ news.length }} 条</summary>
    <p class="maintenance-meta">以下为官方公告索引，保留原文标题、发布日期与发布来源。最近公告已展示的条目不再重复。</p>
    <ul>
      <li v-for="item in mounted ? news : news.slice(0, 1)" :key="item.url">
        <time :datetime="item.publishedAt">{{ item.publishedAt.slice(0, 10) }}</time> ·
        <a v-if="safeLink(item.url)" :href="safeLink(item.url)" target="_blank" rel="noopener">{{ item.title }}</a><span v-else>{{ item.title }}</span> · {{ item.source }}
      </li>
    </ul>
  </details>
</template>
