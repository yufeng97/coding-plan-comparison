import { expect, test } from "vitest";
import { newsPreviews, timeline, publishedOfficial } from "./news.mjs";

const earlier = { date: "2026-12-01", title: "旧精选", url: "https://example.org/old" };
const manual = { date: "2026-12-11", text: "正式发布。使用须知。", url: "https://example.org/new" };
const official = { publishedAt: "2026-12-12T10:00:00Z", title: "官方原题", url: "https://example.org/report" };

test("手工公告的短标题用于首页和时间线，保留全文，同日同源精选仍优先", () => {
    const row = { ...manual, title: "停用两个旧 ID", summary: "仅影响按量用户。" };
    const events = timeline([row], [], []);
    expect(newsPreviews(events, manual.date)).toEqual([{ date: manual.date, title: row.title }]);
    expect(events[0]).toMatchObject({ kind: "manual", title: row.title, row });
    expect(timeline([{ ...row, title: " " }], [], [])[0]?.title).toBe("正式发布");
    const selected = { ...manual, title: "精选标题" };
    expect(timeline([row], [selected], [])).toMatchObject([{ kind: "curated", title: selected.title, row }]);
});

test("北京时间跨日也要等到原文发布时刻，保留索引的 UTC 发布日期", () => {
    const row = { ...official, publishedAt: "2026-12-11T19:00:00.000Z" };
    const time = Date.parse("2026-12-12T03:00:00+08:00");
    expect(publishedOfficial([row], time - 1)).toEqual([]);
    const events = timeline([], [], publishedOfficial([row], time));
    expect(events[0]?.date).toBe("2026-12-11");
});

test("已发布公告替代旧精选，核查记录与未来生效项不能抢占首页", () => {
    const events = timeline([
        { ...manual, date: "2026-12-16", text: "后天生效" },
        { ...manual, date: "2026-12-14", checked: true },
        manual,
    ], [earlier], []);
    const previews = newsPreviews(events, "2026-12-14");
    expect(previews).toEqual([{ date: "2026-12-16", title: "后天生效" }, { date: manual.date, title: "正式发布" }]);
    for (const day of ["2026-12-14", "2026-12-16"]) {
        expect(previews.find(item => item.date <= day)?.title).toBe(events.find(row => row.date <= day)?.title);
    }
});

test("同源同日合并并使用精选标题，官方索引去重，兼容只有官方原题或无消息", () => {
    const selected = { ...manual, url: manual.url + "/?utm_source=feed#here", title: "编辑标题" };
    const events = timeline([manual], [earlier, selected], [official, { ...official, url: manual.url }]);
    expect(events.map(row => row.title)).toEqual([official.title, selected.title, earlier.title]);
    expect(events[1]).toMatchObject({ kind: "curated", row: manual });
    expect(newsPreviews(timeline([], [], [official]), "2026-12-14")).toEqual([{ date: "2026-12-12", title: official.title }]);
    expect(newsPreviews([], "2026-12-14")).toEqual([]);
});
