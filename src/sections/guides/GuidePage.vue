<script setup lang="ts">
import { META, priceCheckOf, isRetiredPlan } from "@generated/catalog";
import { safeLink } from "@domain/core";
import { historyPath, planSummary, type Guide } from "@domain/guides";
import PriceHistory from "./PriceHistory.vue";
import type { ChangeNotice } from "@domain/plan-history";
import ModelEvidence from "./ModelEvidence.vue";

const { page, pages, root } = defineProps<{ page: Guide; pages: Guide[]; root: string; through: string; notices?: Record<string, ChangeNotice[]> }>();
const discovery = page.path === "discover/";
const rows = page.plans.map(p => planSummary(p, page.tool));
const groups = [...new Set(pages.map(g => g.group))];
const related = pages.filter(g => g !== page && g.group !== "套餐" && g.plans.some(p => page.plans.includes(p)))
  .sort((a,b) => Number(b.tool === page.tool && !!page.tool) - Number(a.tool === page.tool && !!page.tool)
    || Number(b.featured || false) - Number(a.featured || false));
const more = [...new Set([...related.filter(g => g.group === "模型").slice(0, 3), ...related, ...pages.filter(p => p.featured && p !== page)])].slice(0, 6);
const label = page.group === "模型" ? (page.action.endsWith("#calculator") ? "用此型号试算" : "查看评测协议")
  : page.group === "对比" ? "并排比较两档" : page.group === "免费" ? "筛选免费入口"
  : ["厂商", "套餐"].includes(page.group) ? "打开标价表" : "带入选购条件";
</script>

<template>
  <header class="guide-bar">
    <a :href="root" class="brand"><span class="brand-mark" aria-hidden="true">&lt;/&gt;</span>Coding Plan</a>
    <a :href="root + 'discover/'" :aria-current="discovery ? 'page' : undefined">搜索与专题</a>
    <a :href="root + 'subscriptions/'">我的订阅</a>
  </header>
  <main class="guide">
    <div class="guide-intro">
      <div>
        <p class="eyebrow">{{ discovery ? '选购指南' : page.group }} · 目录 {{ META.updated }}</p>
        <h1>{{ page.title }}</h1>
        <p>{{ page.description }}</p>
        <a v-if="page.changes" class="guide-jump" href="#timeline">价格与权益历史 ↓</a>
        <a v-if="page.model && rows.length" class="guide-jump" href="#offers">直接看 {{ rows.length }} 档套餐 ↓</a>
      </div>
      <a v-if="!discovery && page.path !== 'subscriptions/'" class="guide-action" :href="root + page.action">{{ label }} →</a>
    </div>
    <div v-if="page.path === 'subscriptions/'" id="subscriptionsApp" :data-notices="JSON.stringify(notices)" :data-through="through"><p role="status">正在加载本机账单…</p><noscript>请启用 JavaScript 读取本机账单。</noscript></div>
    <template v-else-if="discovery">
      <div class="guide-find" role="search">
        <input id="guideQuery" type="search" aria-label="搜索工具、模型、厂商或套餐" placeholder="试试 Claude Code、GLM-5.3 或 Kimi…" maxlength="100">
        <select id="guideGroup" aria-label="搜索类别"><option value="">全部类别</option><option v-for="g in groups" :key="g">{{ g }}</option></select>
        <button id="resetGuide" type="button" class="chip">清除搜索</button>
      </div>
      <p id="guideCount" role="status" class="guide-note">可按类别浏览全部 {{ pages.length }} 个条目</p>
      <section id="featuredGuides">
        <h2>从常见问题开始</h2>
        <div class="guide-grid">
          <a class="topic" v-for="g in pages.filter(p => p.featured)" :key="g.path" :href="root + g.path">
            <span>{{ g.group }} · {{ g.plans.length }} 档</span><strong>{{ g.title }}</strong>
          </a>
        </div>
      </section>
      <section v-for="group in groups" :key="group" :data-guide-group="group">
        <h2>{{ group }}</h2>
        <ul class="guide-links">
          <li v-for="g in pages.filter(p => p.group === group)" :key="g.path" :data-keywords="g.keywords || ''">
            <a :href="root + g.path">{{ g.title }}</a>
          </li>
        </ul>
      </section>
    </template>
    <template v-else>
      <ol v-if="page.steps" class="guide-steps"><li v-for="step in page.steps" :key="step">{{ step }}</li></ol>
      <ModelEvidence v-if="page.model" :model="page.model" :root="root" />
      <section>
        <h2 id="offers">{{ page.group === "套餐" ? "报价与权益" : "可查套餐 · " + rows.length + " 档" }}</h2>
        <p v-if="!rows.length" class="guide-note">尚无符合条件的套餐记录。可到<a :href="root + 'discover/'">搜索页</a>查询其他版本或工具。</p>
        <p v-else class="guide-note">价格按原币列出。额度单位、重置窗口和共享范围可能不同，核对账号资格后再购买。</p>
        <div class="guide-grid plans" :class="{ 'one-plan': rows.length === 1 }">
          <article v-for="r in rows" :key="r.p.id" :data-plan="r.p.id">
            <div class="guide-split"><small>{{ r.section }} · {{ r.p.region === 'cn' ? '国内' : '国际' }}</small><small>核查 {{ r.checked }}</small></div>
            <h3>{{ r.name }}</h3>
            <strong class="guide-price">{{ r.price }}</strong>
            <p v-if="r.renewal || r.annual">{{ [r.renewal,r.annual].filter(Boolean).join(" · ") }}</p>
            <p v-if="r.fit && ['对比', '套餐', '厂商'].includes(page.group)">{{ r.fit }}</p>
            <p class="guide-risk">{{ r.conditions.join(" · ") }}</p>
            <dl><dt>额度</dt><dd>{{ r.quota || '未公布' }}</dd>
              <dt>模型</dt><dd>{{ r.models || '未核实' }}</dd>
              <dt>工具</dt><dd>{{ r.tools || '未核实' }}</dd></dl>
            <p class="guide-note" v-if="r.check && ['对比', '套餐', '厂商'].includes(page.group)">{{ r.check }}</p>
            <details v-if="r.note" :open="page.group === '套餐'"><summary>购买与使用说明</summary><p>{{ r.note }}</p></details>
            <div class="guide-actions">
              <a v-if="page.group !== '套餐'" :href="root + historyPath(r.p.id)">详情与变更记录</a>
              <a v-if="safeLink(r.p.url)" :href="safeLink(r.p.url)" target="_blank" rel="noopener">{{ isRetiredPlan(r.p) ? "原始来源" : "查看官网" }} ↗</a>
              <a :href="root + 'subscriptions/#add=' + r.p.id">记入账单</a>
              <small v-if="!priceCheckOf(r.p)">价格未核实</small>
            </div>
          </article>
        </div>
      </section>
      <PriceHistory v-if="page.changes" :plan="page.plans[0]" :changes="page.changes" :through="through" />
      <section><h2>相关专题</h2><div class="guide-grid"><a v-for="g in more" :key="g.path" class="topic" :href="root + g.path"><span>{{ g.group }}</span><strong>{{ g.title }}</strong></a></div></section>
    </template>
  </main>
  <footer class="guide-footer"><a :href="root + '#quick'">按预算选购</a><a :href="root + '#calculator'">用量算账</a><a :href="root + '#sources'">来源说明</a><a :href="root + '#contribute'">提交纠错</a></footer>
</template>
