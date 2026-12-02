<script setup lang="ts">
import { DYNAMICS } from '@generated/dynamics';
import { computed } from 'vue';
import officialIndex from '../../../data/news/official.json';
const news: { title: string; url: string; publishedAt: string; source: string }[] = officialIndex.items;
import { safeLink } from '@domain/core';
import { dynamicStatus, dynamicText } from '@domain/table-format';
const props = defineProps<{ day: string }>();
const sorted = DYNAMICS.slice().sort((a, b) => b.date.localeCompare(a.date));
function view(row: typeof DYNAMICS[number]) {
  return { ...row, key: row.date + row.text, status: dynamicStatus(row, props.day), text: dynamicText(row, props.day), href: safeLink(row.url) };
}
const announcements = computed(() => sorted.filter(row => !row.checked).map(view));
const checks = computed(() => sorted.filter(row => row.checked).map(view));
</script>
<template>
  <ul class="dynamics-list" id="dynamicsList">
    <li v-for="row in announcements" :key="row.key" :class="row.status.key ? `dyn-${row.status.key}` : undefined">
      <span class="dyn-date" title="来源写明的发生日期">{{ row.date }}</span>
      <div class="dyn-body"><span v-if="row.status.label" class="dyn-status" :class="`dyn-${row.status.key}`">{{ row.status.label }}</span> {{ row.text }} <a v-if="row.href" class="dyn-src" :href="row.href" target="_blank" rel="noopener" :title="`打开来源：${row.href}`">{{ row.source || '来源' }} ↗</a></div>
    </li>
  </ul>
  <details class="method-box">
    <summary>本站核对记录（日期是核对日，不是厂商公告日）</summary>
    <ul class="dynamics-list" id="checkList">
      <li v-for="row in checks" :key="row.key" :class="row.status.key ? `dyn-${row.status.key}` : undefined">
        <span class="dyn-date is-checked" title="本站这一天核对到该状态，不是厂商公告日">核实 {{ row.date }}</span>
        <div class="dyn-body"><span v-if="row.status.label" class="dyn-status" :class="`dyn-${row.status.key}`">{{ row.status.label }}</span> {{ row.text }} <a v-if="row.href" class="dyn-src" :href="row.href" target="_blank" rel="noopener">{{ row.source || '来源' }} ↗</a></div>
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
