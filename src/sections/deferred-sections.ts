import type { Component } from "vue";

/* 这两节只有原生链接和折叠。发布页先沿用完整的预渲染节点，进入阅读区后才接管。 */
export const sectionLoaders = {
    dynamics: () => import("./follow/SiteDynamics.vue"),
    sources: () => import("./site/SiteSources.vue"),
};
export type DeferredSectionName = keyof typeof sectionLoaders;
export type InitialSection = { markup: HTMLElement } | { component: Component };

export async function initialSections(root: HTMLElement | null) {
    async function read(name: DeferredSectionName): Promise<InitialSection | undefined> {
        const markup = root?.querySelector<HTMLElement>(`[data-deferred-section="${name}"]`);
        if (markup?.hasChildNodes()) return { markup };
        /* 开发页没有预渲染。挂载前准备内容，使深层分享锚点在导航初始化时也能找到。 */
        try { return { component: (await sectionLoaders[name]()).default }; }
        catch { return undefined; } // 区块自行显示加载状态，其他功能仍可启动。
    }
    const [dynamics, sources] = await Promise.all([read("dynamics"), read("sources")]);
    return { dynamics, sources };
}
