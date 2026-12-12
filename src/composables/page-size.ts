/* 长表每批显示的条数：桌面 20、窄屏 5，随窗口宽度变化。数据表与额度表共用。
 * 预渲染时输出 10 条预览，留出动态增长空间。构建环境也有模拟的 window。 */
import { inject, onBeforeUnmount, onMounted, ref } from "vue";
import { responsivePageSize } from "@browser/interaction";

export function useResponsivePageSize() {
  const pageSize = ref(inject("prerender", false) || typeof window === "undefined" ? 10 : responsivePageSize());
  const resize = () => { pageSize.value = responsivePageSize(); };
  onMounted(() => window.addEventListener("resize", resize, { passive: true }));
  onBeforeUnmount(() => window.removeEventListener("resize", resize));
  return pageSize;
}
