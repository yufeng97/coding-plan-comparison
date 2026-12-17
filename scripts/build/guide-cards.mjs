/* 首页与重点专题分享卡共用站点主题。标题或主题修改后执行 npm run guides:cards。 */
import path from "node:path";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { guideTopics } from "./guides.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const topics = await guideTopics(root);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport: {width:1200, height:630}});
  const theme = path.join(root, "src/styles/theme.css");
  const view = await readFile(path.join(root, "src/assets/horizon.svg"), "base64");
  await page.setContent(`<!doctype html><html lang="zh-CN" data-theme="dark"><meta charset="utf-8"><style>
    body{isolation:isolate;box-sizing:border-box;min-height:100vh;margin:0;padding:60px 76px;background:linear-gradient(#101c37,#263968 40%,#784967);color:var(--ink);font:28px Arial,"Microsoft YaHei","Noto Sans CJK SC",sans-serif}
    body::before{content:"";position:absolute;inset:0;z-index:-1;background:url(data:image/svg+xml;base64,${view}) center bottom/100% 80% no-repeat;mask-image:linear-gradient(110deg,transparent 24%,#000 75%),linear-gradient(transparent 45%,#000 62%);filter:brightness(.65) saturate(1.4)}
    header{display:flex;align-items:center;gap:16px;font-size:32px;font-weight:700}
    b{display:grid;place-items:center;width:62px;height:62px;border-radius:18px;background:var(--brand-button);color:var(--on-brand-button);font:bold 28px Consolas,monospace}
    span{color:var(--brand-button)}
    h1{margin:50px 0 18px;font-size:66px;letter-spacing:-2px}
  </style><header><b>&lt;/&gt;</b>Coding Plan 比价中心</header>
  <h1>选个适合你的 <span>AI 编程套餐</span></h1>按预算和工具找套餐，比较实付、续费与可用额度</html>`);
  await page.addStyleTag({path:theme});
  await page.screenshot({path:path.join(root, "public/img/og-card.png")});

  await page.setContent(`<html lang="zh-CN"><style>
    body{margin:0;background:var(--paper);color:var(--ink);font:600 34px "Microsoft YaHei","Noto Sans CJK SC",sans-serif}
    header{display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid var(--line);padding:48px 0 36px;margin:0 70px}
    b{font:700 38px Arial} b span{background:var(--brand-button);padding:10px 14px;border-radius:14px;color:var(--on-brand-button);font:bold 30px Consolas,monospace}
    main{height:310px;display:flex;align-items:center;justify-content:space-between;padding:0 70px}
    h1{font-size:70px;line-height:1.4;max-width:800px;white-space:pre-line;letter-spacing:-2px}
    aside{display:flex;align-items:end;gap:12px}
    i{display:block;width:50px;border-radius:9px;background:var(--brand);height:80px}
    i+i{height:156px;background:var(--brand-button)} i+i+i{height:118px;background:var(--bill-api)}
    footer{background:var(--brand-button);color:var(--on-brand-button);padding:46px 70px;letter-spacing:2px;height:130px}
  </style><header><b><span>&lt;/&gt;</span> Coding Plan</b><div></div></header><main><h1></h1><aside><i></i><i></i><i></i></aside></main>
  <footer>核对价格  ·  比较额度  ·  查找可用模型</footer></html>`);
  await page.addStyleTag({path:theme});
  for (const {path:rel, title, group, featured} of topics) {
    if (!featured) continue;
    const slug = rel.split("/").filter(Boolean).join("-");
    if (!/^[a-z0-9-]+$/.test(slug)) throw Error("无效的专题路径");
    await page.evaluate(({title, group}) => {
      const headline = document.querySelector("h1");
      headline.textContent = title;
      const lineHeight = Math.ceil(parseFloat(getComputedStyle(headline).lineHeight));
      // 长标题在问题或比较对象前分行，保留完整工具名和型号。
      if (headline.offsetHeight > lineHeight) {
        headline.textContent = title.replace(/ *(?=可以|接入前|在哪里|怎么|国内|和 )/, "\n");
      }
      document.querySelector("header div").textContent = group;
      if (headline.offsetHeight > 2 * lineHeight || headline.scrollWidth > headline.clientWidth) throw Error("标题过长 " + title);
    }, {title, group});
    await page.screenshot({path: path.join(root, "public/img/guide-" + slug + ".png")});
  }
} finally { await browser.close(); }
