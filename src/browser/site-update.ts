const CHECK_INTERVAL = 5 * 60_000;

/** 主站与静态专题共用，开发预览没有发布版本。只在用户确认后刷新当前地址。 */
export function watchSiteVersion() {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="site-version"]');
    const url = meta?.dataset.url;
    const current = meta?.content;
    if (!current || !url) return;

    const notice = document.createElement('div');
    notice.setAttribute('role', 'status');
    document.body.append(notice);
    let checking = false;
    let latest = '';
    let dismissed = '';

    function clearNotice() {
        notice.className = '';
        notice.replaceChildren();
    }

    function updateNotice(version: string) {
        latest = version;
        if (version === current || version === dismissed) return clearNotice();
        if (notice.firstChild) return;
        notice.className = 'site-update';
        notice.innerHTML = `<strong>网站有新版本</strong>
            <button type="button" class="chip refresh-site">立即刷新</button>
            <button type="button" class="chip">稍后</button>`;
        const [refresh, later] = notice.querySelectorAll('button');
        refresh.addEventListener('click', () => location.reload());
        later.addEventListener('click', () => {
            dismissed = latest;
            clearNotice();
        });
    }

    async function check() {
        if (checking || document.hidden || !navigator.onLine) return;
        checking = true;
        try {
            // Pages 无法设置响应缓存策略，查询参数也要绕开中间缓存。
            const response = await fetch(url + '?t=' + Date.now(), {
                cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10_000),
            });
            if (!response.ok) return;
            const version: unknown = (await response.json())?.version;
            if (typeof version === 'string' && /^[a-f0-9]{64}$/.test(version)) updateNotice(version);
        } catch {
            // 断网、超时或发布切换中的无效响应留待下次检查。
        } finally {
            checking = false;
        }
    }

    void check();
    window.setInterval(check, CHECK_INTERVAL);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    window.addEventListener('pageshow', event => { if (event.persisted) void check(); });
    window.addEventListener('vite:preloadError', check);
}
