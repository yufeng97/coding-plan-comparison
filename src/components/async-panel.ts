import { defineAsyncComponent, h, type AsyncComponentLoader, type Component } from "vue";
import type { OptionalDataKind } from "@domain/core";
import { optionalViewState } from "@state/maintenance";

/** 面板脚本和数据独立下载。数据状态行有提示时不重复播报，数据先到时继续提示面板进度。 */
export function asyncPanel<T extends Component>(name: string, loader: AsyncComponentLoader<T>,
  options: { data?: OptionalDataKind; refreshHint?: string } = {}) {
  return defineAsyncComponent<T>({
    loader,
    delay: 0,
    timeout: 15000,
    loadingComponent: () => options.data && optionalViewState[options.data].message ? null
      : h("p", { role: "status", "data-panel-loading": "" }, `正在加载${name}…`),
    errorComponent: () => h("p", { role: "alert" }, [
      `${name}加载失败或超时。${options.refreshHint ?? ""}`,
      h("button", { type: "button", class: "chip", onClick: () => window.location.reload() }, "刷新页面重试"),
    ]),
  });
}
