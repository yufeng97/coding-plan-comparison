/* 从刚构建的 main 读取预期值，真实点击两个生产入口，避免只比对动态总数。 */
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { chromium } from 'playwright';

const html = fs.readFileSync(new URL('../../.site-build/index.html', import.meta.url), 'utf8');
const sites = ['https://coding-plan-comparison-tau.vercel.app/', 'https://yufeng97.github.io/coding-plan-comparison/'];
const browser = await chromium.launch();
try {
    const preview = await browser.newPage({ javaScriptEnabled: false });
    const headline = page => page.locator('.hero-news-pill').evaluate(link => ({
        date: link.querySelector('time').dateTime,
        title: link.querySelector('.hero-news-text').textContent.trim(),
    }));
    await preview.setContent(html, { waitUntil: 'domcontentloaded' });
    const expected = await headline(preview);
    assert.ok(expected.date && expected.title, '本地构建缺少最新动态');
    const results = await Promise.allSettled(sites.map(async url => {
        const page = await browser.newPage();
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window["codingPlanReady"] === true);
        const actual = await headline(page);
        assert.deepEqual(actual, expected, url + ' 首页与本次 main 构建不符 ' + JSON.stringify({ actual, expected }));
        await page.locator('.hero-news-pill').click();
        await page.waitForURL('**/#dynamics');
        const first = page.locator('#dynamicsList > li').first();
        // 跨日访问时，点击后动态区域先显示构建日的预渲染内容，水合后才按当天排序。
        await expect(first.locator('time'), url + ' 首条日期不符')
            .toHaveAttribute('datetime', actual.date, { timeout: 15000 });
        await expect(first, url + ' 首条不可见').toBeVisible();
        await expect(first, url + ' 首条正文与标题不符')
            .toContainText(actual.title.replace(/…$/, ''), { timeout: 15000 });
        await page.getByRole('link', {name:'全站搜索与选购专题'}).first().click();
        await page.waitForURL(url+'discover/');
        await page.getByRole('searchbox').fill('plan-0168');
        await page.locator('[data-guide-group="套餐"] a:visible').click();
        await page.waitForURL(url+'history/plan-0168/');
        await page.getByRole('heading',{name:'价格与权益历史'}).waitFor();
        await page.getByRole('link', {name:'记入账单'}).click();
        await page.waitForURL(url+'subscriptions/#add=plan-0168');
        assert.equal(await page.getByLabel('关联套餐').inputValue(),'plan-0168',url+' 账单未带入套餐');
        console.log(url, actual.date, actual.title, '搜索、历史、订阅入口均已验证');
    }));
    for (const result of results) {
        if (result.status === 'rejected') {
            console.error(result.reason);
            process.exitCode = 1;
        }
    }
} finally {
    await browser.close();
}
