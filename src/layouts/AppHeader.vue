<script setup lang="ts">
/* 页头：滚动进度条、品牌、五大任务导航（怎么选 / 价格与额度 / 用量算账 / 模型评测 / 动态与关注）与主题切换。 */
import { followUnreadCount } from '@app/optional-views';
import { fromData } from '../composables/optional-data';
import SiteHeader from '../components/SiteHeader.vue';
import { siteViewState, themeView } from '@state/app';
import { applyTheme } from '@browser/theme-control';
import { nextTheme } from '@browser/theme-preference';
import { rerenderCharts } from '@app/chart-lifecycle';

const unread = fromData("maintenance", followUnreadCount);
function cycle() {
  applyTheme(nextTheme(themeView.mode));
  rerenderCharts();
}
</script>
<template>
<div class="scroll-progress" aria-hidden="true"><span id="scrollBar"></span></div>

<SiteHeader current="compare" :picker-href="'#' + siteViewState.selection" :unread="unread" :mode="themeView.mode" :effective="themeView.effective" @cycle="cycle" />
</template>
