"use strict";
const { plainText } = require("../../news/feed");
const {
  elements,
  replaceDelimited,
  stripElements,
} = require("../../news/html-scan");

// These parsers consume source text as data. Never evaluate embedded scripts or MDX.
function visible(html) {
  return plainText(
    stripElements(
      replaceDelimited(html, "<!--", "-->", () => " "),
      ["script", "style", "template", "noscript"],
    ),
  );
}
function one(text, pattern) {
  const matches = [
    ...text.matchAll(
      new RegExp(pattern.source, pattern.flags.replace(/g/g, "") + "g"),
    ),
  ];
  if (matches.length !== 1)
    throw new Error("官方条款缺失或不唯一：" + pattern.source.slice(0, 85));
  return matches[0];
}
function amount(s) {
  if (!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d+)?$/.test(s))
    throw new Error("金额或额度格式有变：" + s);
  const n = Number(s.replace(/,/g, ""));
  if (!Number.isFinite(n) || n > Number.MAX_SAFE_INTEGER / 100)
    throw new Error("金额或额度超出范围");
  return n;
}
function table(md, headers) {
  const lines = md.replace(/\r/g, "").split("\n");
  const cells = (line) =>
    line
      .trim()
      .slice(1, -1)
      .split("|")
      .map((s) => s.trim());
  const starts = lines.flatMap((l, i) =>
    l.trim().startsWith("|") && cells(l).join("|") === headers.join("|")
      ? [i]
      : [],
  );
  if (starts.length !== 1 || !lines[starts[0] + 1]?.trim().startsWith("|"))
    throw new Error("无法唯一定位表头：" + headers.join("/"));
  const rows = [];
  for (
    let i = starts[0] + 2;
    i < lines.length && lines[i].trim().startsWith("|");
    i++
  ) {
    const row = cells(lines[i]);
    if (row.length !== headers.length) throw new Error("官方表格列数有变");
    rows.push(row);
  }
  return rows;
}
function row(rows, name) {
  const selected = rows.filter((r) => r[0] === name);
  if (selected.length !== 1) throw new Error("套餐或模型行缺失或重复：" + name);
  return selected[0];
}
function htmlTables(text, tags = ["table"]) {
  return [...elements(text, tags)].map((t) =>
    [...elements(t.inner, ["tr"])].map((r) =>
      [...elements(r.inner, ["td", "th"])].map((c) => plainText(c.inner)),
    ),
  );
}
function usd(s) {
  return amount(one(s, /^\$([\d,.]+) USD$/)[1]);
}
function plan(id, name, patch, evidence, seat = false) {
  return { id, name, kind: "plan", patch, evidence, seat };
}
module.exports = { visible, one, amount, table, row, htmlTables, usd, plan };
