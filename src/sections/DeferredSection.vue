<script setup lang="ts">
import { createSSRApp, h, onBeforeUnmount, onMounted, onServerPrefetch, ref, shallowRef, type App, type Component, type ShallowRef } from "vue";
import { chinaCalendarDay } from "@domain/table-format";
import { sectionLoaders, type DeferredSectionName, type InitialSection } from "./deferred-sections";

const props = defineProps<{ name: DeferredSectionName; initial?: InitialSection }>();
const markup = props.initial && "markup" in props.initial ? props.initial.markup : undefined;
const day = ref(markup?.dataset.sectionDay || chinaCalendarDay());
const component: ShallowRef<Component | undefined> = shallowRef(props.initial && "component" in props.initial ? props.initial.component : undefined);
const host = ref<HTMLElement | null>(null);
const failed = ref(false);
let observer: IntersectionObserver | undefined;
let island: App | undefined;
let stopped = false;
let loading = false;
const reload = () => window.location.reload();

onServerPrefetch(async () => { component.value = (await sectionLoaders[props.name]()).default; });

async function load() {
  if (loading || island || component.value || stopped) return;
  loading = true;
  failed.value = false;
  observer?.disconnect();
  try {
    const view = (await sectionLoaders[props.name]()).default;
    if (!host.value || stopped) return;
    if (markup && host.value.hasChildNodes()) {
      /* 水合原节点，保留下载期间用户已经展开的 details 与当前焦点。 */
      island = createSSRApp({ render: () => h(view, { day: day.value }) });
      island.mount(host.value);
      day.value = chinaCalendarDay();
    } else {
      component.value = view;
    }
  } catch {
    if (!stopped) failed.value = true;
  } finally {
    loading = false;
  }
}

onMounted(() => {
  if (component.value || !host.value) return;
  if (markup) {
    host.value.replaceChildren(...markup.childNodes);
    /* 动态页进入视口后补齐折叠的历史正文。来源页仅跨日才需要刷新时效标签。 */
    const refreshSection = () => { if (props.name === "dynamics" || markup.dataset.sectionDay !== chinaCalendarDay()) void load(); };
    if (typeof IntersectionObserver === "function") {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) refreshSection();
      }, { rootMargin: "200px" });
      observer.observe(host.value);
    } else refreshSection();
    return;
  }
  void load();
});
onBeforeUnmount(() => { stopped = true; observer?.disconnect(); island?.unmount(); });
</script>
<template>
  <div ref="host" :data-deferred-section="name" :data-section-day="day"><component :is="component" v-if="component" :day="day" /></div>
  <p v-if="failed" role="status">{{ markup ? '完整资料加载失败，当前显示生成页面时的预览。' : '资料加载失败。' }}<button type="button" class="chip" @click="reload">刷新页面</button></p>
</template>
