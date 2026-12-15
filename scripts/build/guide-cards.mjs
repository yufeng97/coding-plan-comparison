/* 重点专题的分享卡只写标题与类别。标题修改后执行 npm run guides:cards，日常价格更新无需浏览器。 */
import path from "node:path";
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { guideTopics } from "./guides.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const topics = await guideTopics(root);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport: {width:1200, height:630}});
  await page.setContent(`<html lang="zh-CN"><style>
    body{margin:0;background:#f3f4ee;color:#20302a;font:600 34px "Microsoft YaHei","Noto Sans CJK SC",sans-serif}
    header{display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #cbd9cf;padding:48px 0 36px;margin:0 70px}
    b{font:700 38px Arial} b span{background:#355f52;padding:10px 14px;border-radius:14px;color:white;font:bold 30px monospace}
    main{height:310px;display:flex;align-items:center;justify-content:space-between;padding:0 70px}
    h1{font-size:70px;line-height:1.4;max-width:800px;white-space:pre-line;letter-spacing:-2px}
    aside{display:flex;align-items:end;gap:12px}
    i{display:block;width:50px;border-radius:9px;background:#b9d3c4;height:80px}
    i+i{height:156px;background:#355f52} i+i+i{height:118px;background:#bd8029}
    footer{background:#355f52;color:#fdfdf9;padding:46px 70px;letter-spacing:2px;height:130px}
  </style><header><b><span>&lt;/&gt;</span> Coding Plan</b><div></div></header><main><h1></h1><aside><i></i><i></i><i></i></aside></main>
  <footer>核对价格  ·  比较额度  ·  查找可用模型</footer></html>`);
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
