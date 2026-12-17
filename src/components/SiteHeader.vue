<script setup lang="ts">
import ThemeButton from "./ThemeButton.vue";
import type { ThemeMode } from "../state/app";

const tasks = [
  { view: "compare", href: "#quick", label: "怎么选" },
  { view: "explore", href: "#s1", label: "价格与额度" },
  { view: "calculator", href: "#calculator", label: "用量算账" },
  { view: "benchmarks", href: "#benchmarks", label: "模型评测" },
  { view: "updates", href: "#dynamics", label: "动态与关注" },
] as const;

withDefaults(defineProps<{
  root?: string;
  pickerHref?: string;
  current?: (typeof tasks)[number]["view"] | "search" | "subscriptions";
  unread?: number;
  mode?: ThemeMode;
  effective?: "dark" | "light";
}>(), { root: "", unread: 0, mode: "system", effective: "light" });
defineEmits<{ cycle: [] }>();
</script>

<template>
<header class="topbar">
  <div class="topbar-inner">
    <a class="brand" :href="root || '#top'"><span class="brand-mark" aria-hidden="true">&lt;/&gt;</span> Coding Plan <span class="sr-only">比价中心</span></a>
    <nav class="primary-nav" aria-label="主要内容">
      <a v-for="task in tasks" :key="task.view" :href="root + (task.view === 'compare' && pickerHref || task.href)" :data-site-view="task.view"
        :aria-current="current === task.view ? (root ? 'location' : 'page') : undefined">{{ task.label }}<span
          v-if="task.view === 'updates'" id="followNavBadge" class="nav-badge" :hidden="!unread"><template v-if="unread">
            <span aria-hidden="true">{{ unread > 99 ? "99+" : unread }}</span><span class="sr-only">，{{ unread }} 条未读变更</span>
          </template></span></a>
    </nav>
    <div class="header-actions">
      <a class="header-task" :href="(root || './') + 'discover/'" :aria-current="current === 'search' ? 'page' : undefined" aria-label="全站搜索与选购专题"><svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M12 12l6 6"/></svg><span>搜索</span></a>
      <a class="header-task" :href="(root || './') + 'subscriptions/'" :aria-current="current === 'subscriptions' ? 'page' : undefined" aria-label="我的订阅与消费体检"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="M3 2h14v16l-3-2-4 2-4-2-3 2zM6 7h8M6 11h5"/></svg><span>订阅</span></a>
      <ThemeButton :mode="mode" :effective="effective" :hidden="!!root" @click="$emit('cycle')" />
      <a class="github-link" href="https://github.com/yufeng97/coding-plan-comparison" target="_blank" rel="noopener" aria-label="查看 GitHub 项目仓库（新标签页）" title="GitHub · yufeng97/coding-plan-comparison">
        <span class="github-mark" aria-hidden="true"></span>
      </a>
    </div>
  </div>
</header>
</template>
