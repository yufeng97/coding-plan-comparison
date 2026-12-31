"use strict";

/** 只补充首页模板的年月。已有明确日期时保留原文，让校验器报告不一致。 */
function renderHomeTitle(html, updated) {
  const date = /^(\d{4})-(\d{2})-\d{2}$/.exec(updated);
  if (!date) return html;
  const month = date[1] + "年" + Number(date[2]) + "月";
  return html.replace("<title>Coding Plan 全球比价中心</title>", "<title>Coding Plan 全球比价中心 · " + month + "</title>");
}

module.exports = { renderHomeTitle };
