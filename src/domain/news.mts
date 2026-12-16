/** 公告按来源日期展示。核查记录只进核查组，官方索引保留原文标题。 */
type Announcement = { date: string; title?: string; text: string; url: string; checked?: boolean };
type Selection = { date: string; title: string; url: string };
type Official = { publishedAt: string; title: string; url: string };

/** 索引用 UTC 记录原始发布日期。进入站点前按完整时间戳排除尚未发布的原文。 */
export function publishedOfficial<T extends Official>(items: readonly T[], now: number) {
    return items.filter(item => Date.parse(item.publishedAt) <= now);
}

function canonicalUrl(raw: string) {
    if (!URL.canParse(raw)) return raw;
    const url = new URL(raw);
    for (const key of [...url.searchParams.keys()]) {
        if (/^utm_|^(gclid|dclid|fbclid|msclkid|mc_cid|mc_eid|igshid)$/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    return url.origin + url.pathname.replace(/\/+$/, '') + url.search;
}

/** 首页与动态页共用排序。同日精选优先，同日同源的精选与正式公告保留双方内容。 */
export function timeline<D extends Announcement, C extends Selection, O extends Official>(
    dynamics: readonly D[], curated: readonly C[], official: readonly O[],
) {
    const manual = dynamics.filter(row => !row.checked);
    const eventKey = (item: Selection | Announcement) => item.date + ' ' + canonicalUrl(item.url);
    const byEvent = new Map(manual.map(row => [eventKey(row), row]));
    const attached = new Set<D>();
    const seen = new Set([...manual, ...curated].map(item => canonicalUrl(item.url)));
    const selected = curated.map(item => {
        const row = byEvent.get(eventKey(item));
        if (row) attached.add(row);
        return { kind: 'curated' as const, date: item.date, title: item.title, item, row };
    });
    const announced = manual.filter(row => !attached.has(row)).map(row => ({
        kind: 'manual' as const, date: row.date, title: row.title?.trim() || row.text.split('。', 1)[0] || row.text, row,
    }));
    const headlines = official.filter(item => !seen.has(canonicalUrl(item.url))).map(item => ({
        kind: 'official' as const, date: item.publishedAt.slice(0, 10), title: item.title, item,
    }));
    return [...selected, ...announced, ...headlines].sort((a, b) => b.date.localeCompare(a.date));
}

/** 只内联当前首条和之后各日可能接替它的首条，跨天访问旧部署也不会提前展示未来事件。 */
export function newsPreviews(rows: readonly { date: string; title: string }[], day: string) {
    const result: { date: string; title: string }[] = [];
    for (const { date, title } of rows) {
        if (date === result.at(-1)?.date) continue;
        result.push({ date, title: title.length > 80 ? title.slice(0, 79) + '…' : title });
        if (date <= day) break;
    }
    return result;
}
