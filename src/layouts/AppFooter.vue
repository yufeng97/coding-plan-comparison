<script setup lang="ts">
/* 页脚：辅助资料入口（来源说明 / 提交纠错）、数据日期与备用访问地址。 */
import { META } from '@generated/catalog';
</script>
<template>
<footer class="footer">
  <nav class="view-tabs" aria-label="资料与反馈">
    <a class="view-tab" href="#quick">高级选购</a>
    <a class="view-tab" href="./subscriptions/">我的订阅</a>
    <a class="view-tab" href="./discover/">选购专题</a>
    <a class="view-tab" href="#sources" data-site-view="sources">来源说明</a>
    <a class="view-tab" href="#contribute" data-site-view="contribute">提交纠错</a>
  </nav>
  <p>数据更新于 <span id="footDate">{{ META.updated }}</span> · 价格以官网为准 · 主题、常用条件、账单与关注只保存在本机</p>
  <p class="footer-mirror"><a href="https://coding-plan-comparison-tau.vercel.app/" rel="noopener">主站（Vercel）</a> · <a href="https://yufeng97.github.io/coding-plan-comparison/" rel="noopener">备用（GitHub Pages）</a></p>
</footer>
</template>
