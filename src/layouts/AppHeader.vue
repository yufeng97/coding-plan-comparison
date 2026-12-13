<script setup lang="ts">
/* 页头：滚动进度条、品牌、五大任务导航（怎么选 / 价格与额度 / 用量算账 / 模型评测 / 动态与关注）与主题切换。 */
import { followUnreadCount } from '@app/optional-views';
import { fromData } from '../composables/optional-data';
import ThemeButton from '../components/ThemeButton.vue';

const unread = fromData("maintenance", followUnreadCount);
</script>
<template>
<div class="scroll-progress" aria-hidden="true"><span id="scrollBar"></span></div>

<header class="topbar">
  <div class="topbar-inner">
    <a class="brand" href="#top"><span class="brand-mark" aria-hidden="true">&lt;/&gt;</span> Coding Plan <span class="sr-only">比价中心</span></a>
    <nav class="primary-nav" aria-label="主要内容">
      <a href="#quick" data-site-view="compare" aria-current="page">怎么选</a>
      <a href="#s1" data-site-view="explore">价格与额度</a>
      <a href="#calculator" data-site-view="calculator">用量算账</a>
      <a href="#benchmarks" data-site-view="benchmarks">模型评测</a>
      <a href="#dynamics" data-site-view="updates">动态与关注<span id="followNavBadge" class="nav-badge" :hidden="!unread"><template v-if="unread"><span aria-hidden="true">{{ unread > 99 ? "99+" : unread }}</span><span class="sr-only">，{{ unread }} 条未读变更</span></template></span></a>
    </nav>
    <div class="header-actions">
      <ThemeButton />
      <a class="github-link" href="https://github.com/yufeng97/coding-plan-comparison" target="_blank" rel="noopener" aria-label="查看 GitHub 项目仓库（新标签页）" title="GitHub · yufeng97/coding-plan-comparison">
        <span class="github-mark" aria-hidden="true"></span>
      </a>
    </div>
  </div>
</header>
</template>
