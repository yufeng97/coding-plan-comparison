/* Restore shared state before mounting the Vue application, then start navigation and lazy loading. */
import { createApp, nextTick } from 'vue';
import App from './App.vue';
import { initialSections } from './sections/deferred-sections';
import { refreshPalette } from '@browser/charts/host';
import { capturePrerenderState, restorePrerenderInputs, restorePrerenderState } from '@browser/prerender-handoff';
import { applyUrlState } from '@browser/url-state';
import { watchSiteVersion } from '@browser/site-update';
import { loadFollowState } from '@app/optional-views';
import { startApplication } from '@app/startup';

async function start() {
    applyUrlState();
    await loadFollowState();
    refreshPalette();
    const root = document.getElementById('app');
    const sections = await initialSections(root);
    const handoff = capturePrerenderState(root);
    createApp(App, { initialSections: sections }).mount('#app');
    await nextTick();
    restorePrerenderState(handoff);
    startApplication();
    restorePrerenderInputs(handoff);
    watchSiteVersion();
}

window.codingPlanStarting = true;
void start().catch(error => {
    console.error(error);
    window.reportLoadFailure?.('页面初始化未完成。请重新加载；如果问题持续，可以稍后重试。');
}).finally(() => { window.codingPlanStarting = false; });
