"use strict";
const { quotedTags, stripElements } = require("../../news/html-scan");
const { attributes } = require("../../news/blog");

// Transcribed from the Qwen4-Max series of these exact editions. Re-read the
// figures and their legend before accepting a different URL or byte digest.
// Append replacements under the same id so previous published snapshots can still be validated.
const editions = [
  {
    id: "performance", label: "编程评测总览图", alt: "Comprehensive Performance Comparison Across Coding, Work, and Long-Horizon Tasks.",
    url: "https://img.alicdn.com/imgextra/i3/O1CN01d8WOyjWDWEKAxlwO_!!6000000007934-2-tps-5400-3600.png",
    sha256: "ac61cab69323d7fb16fd68639b5bde8aaaf55b6b247f33da1123c14809746a89",
  },
  {
    id: "effort", label: "推理档位对照图", alt: "Token efficiency on Work360 and Terminal-Bench 4.0.",
    url: "https://img.alicdn.com/imgextra/i1/O1CN010VgwbmS9yHH6DCXk_!!6000000004985-2-tps-3060-1440.png",
    sha256: "ce8865dd472075d10526da9fc3937711bad44375c69db32ccbc917ab9200d5b6",
  },
  {
    id: "press-release", label: "阿里发布稿（第 2 页）",
    url: "https://data.alibabagroup.com/ecms-files/1532295521/cecc5998-4c9c-4267-9e18-dafbfe2aa10f/%5BPress%20Release%5D%20Alibaba%20Unveils%20Qwen4-Max.pdf",
    sha256: "f7ee1ca2869459a35ba1223a08b50533d9de40fe34e50c964391cdb0cb7b695c",
  },
];
const evidence = [...new Map(editions.map(item => [item.id, item])).values()];
const metrics = [
  { name: "DeepSWE v1.1", value: 75.7, unit: "分", reasoning: null, note: "智能体编程，柱图标值" },
  { name: "CodeArena", value: 1750, unit: "Elo", reasoning: "xHigh", note: "WebDev，博客引用 Arena；发布稿第 2 页列出相同分数与档位" },
  { name: "Terminal-Bench 4.0", value: 48.5, unit: "分", reasoning: "Xhigh", note: "柱图标值，对应效率图中的最高档" },
  // The efficiency plot labels the effort but does not print scores on the points.
  // Linear y-axis: 30 at y≈790, 40 at y≈640; High at y≈766, Low at y≈797.
  { name: "Terminal-Bench 4.0", value: 32, unit: "分", reasoning: "High", approximate: true, note: "按效率图纵轴估读，取整" },
  { name: "Terminal-Bench 4.0", value: 30, unit: "分", reasoning: "Low", approximate: true, note: "按效率图纵轴估读，取整" },
  { name: "ProgramBench", value: 31.5, unit: "分", reasoning: null, note: "黑盒软件复现，柱图标值" },
];

async function collectChartEvidence(html, get) {
  const tags = quotedTags(stripElements(html, ["script", "style"]));
  const images = [];
  for (const tag of tags) {
    if (/^<img\b/i.test(tag.text)) images.push(attributes(tag.text));
  }
  for (const item of evidence.filter(item => item.alt)) {
    const found = images.filter(img => img.alt === item.alt);
    if (found.length !== 1 || found[0].src !== item.url || found[0].srcset)
      throw new Error("Qwen4-Max " + item.label + "引用变化，需复核；当前匹配：" + (found.map(img => img.src).join(", ") || "无"));
  }
  return Promise.all(evidence.map(async ({ label, url, sha256 }) => {
    const downloaded = await get(url);
    if (downloaded.url !== url || downloaded.hash !== sha256)
      throw new Error("Qwen4-Max " + label + "已更新，需重新核对分数与推理档位：" + downloaded.url + " SHA-256 " + downloaded.hash);
    return { label, url, sha256 };
  }));
}

module.exports = { editions, evidence, metrics, collectChartEvidence };
