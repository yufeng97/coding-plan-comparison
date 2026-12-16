import { expect, test, vi } from 'vitest';
import { watchSiteVersion } from './site-update';

test('版本检查跳过后台与重叠请求，忽略无效结果，恢复联网后可继续检查', async () => {
    vi.useFakeTimers();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const request = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', request);
    const meta = document.createElement('meta');
    meta.name = 'site-version';
    meta.content = 'a'.repeat(64);
    meta.dataset.url = 'version.json';
    const check = async () => {
        window.dispatchEvent(new Event('online'));
        await vi.advanceTimersByTimeAsync(0);
    };
    try {
        watchSiteVersion();
        expect(request).not.toHaveBeenCalled();
        document.head.append(meta);
        request.mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce(new Response('unavailable', { status: 503 }))
            .mockResolvedValueOnce(new Response('<html>'))
            .mockResolvedValueOnce(Response.json({ version: 'unknown' }))
            .mockResolvedValueOnce(Response.json({ version: 'b'.repeat(64) }))
            .mockResolvedValueOnce(Response.json({ version: meta.content }));
        watchSiteVersion();
        await check();
        expect(request).toHaveBeenCalledTimes(1);
        expect(request).toHaveBeenCalledWith(expect.stringMatching(/^version\.json\?t=/), expect.objectContaining({ cache: 'no-store' }));
        hidden.mockReturnValue(true);
        await vi.advanceTimersByTimeAsync(10 * 60_000);
        expect(request).toHaveBeenCalledTimes(1);
        hidden.mockReturnValue(false);
        for (let i = 0; i < 3; i++) {
            await check();
            expect(document.body.textContent).not.toContain('立即刷新');
        }
        await check();
        expect(document.body.textContent).toContain('立即刷新');
        await check();
        expect(document.body.textContent).not.toContain('立即刷新');
    } finally {
        meta.remove();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        vi.useRealTimers();
    }
});
