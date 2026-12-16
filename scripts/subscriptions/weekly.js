"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { loadRepoData } = require("../lib/load-data");
const { audit } = require("./audit");

const directory = "data/audit/subscription-weekly";
const dimensions = { price:"价格", quota:"额度", availability:"上下架" };
const states = { matched:"已比对", different:"有差异", pending:"待核" };
const labels = { listed:"公开列出", soldOut:"已售罄", renewal:"仅续订", retired:"已下架", limited:"限量",
  risk:"风险档案", unverified:"待核", priceM:"月价或周期标价", priceY:"年付折月", annualTotal:"全年实付",
  singleMonthPrice:"单月单买", autoRenewMonthly:"自动续费", limits:"5 小时、周、月额度", credits:"积分", quota:"额度", cardFee:"银行卡手续费", exchange:"每元兑换的美元额度", rates:"默认分组倍率", availability:"上下架" };

function cell(value) {
  const text = String(value ?? "").replace(/[\u0000-\u001f]/g," ").trim();
  return '"' + (/^[=+@-]/.test(text) ? "'" : "") + text.replaceAll('"','""') + '"';
}
function csv(rows) {
  const columns = ["永久ID","厂商","套餐","复核优先项","台账状态","台账核价日","币种","按席","目录月价或周期标价","目录年付折月","目录额度","目录可用性",
    ...Object.values(dimensions).flatMap(name => [name+"结论",name+"本次比对字段与证据"]),"页面变化线索","来源问题","本轮来源"];
  const lines = rows.map(r => [
    r.id,r.vendor,r.plan,r.priority,r.status,r.checkedAt,r.currency,r.seat?"是":"否",r.expected.priceM,r.expected.priceY,
    r.expected.quota,labels[r.expected.availability],
    ...Object.keys(dimensions).flatMap(key => {
      const finding = r[key];
      return [states[finding.state], finding.values.map(v =>
        (v.field === "priceY" && v.view === "Monthly" ? "12 个月承诺月费" : labels[v.field])+" ["+(labels[v.expected]||v.expected||String(v.expected??"未公布"))+" → "+
        (labels[v.actual]||v.actual)+"] "+v.url+(v.view ? " #"+v.view : "")).join(" | ")];
    }),
    r.alerts.map(k => dimensions[k]).join("、"),r.errors.join(" | "),r.links.join(" | ")
  ]);
  return "\uFEFF"+[columns,...lines].map(line=>line.map(cell).join(",")).join("\r\n")+"\r\n";
}

function markdown(report) {
  const rows = report.rows;
  const failed = report.sources.filter(p => p.error).length;
  const changes = report.sources.filter(p => p.changes.length).length;
  const first = !report.sources.some(p => p.lastSuccess);
  const lines = ["# 订阅套餐周检","",report.at+" · "+rows.length+" 档 · "+new Set(rows.map(r=>r.vendor)).size+" 个厂商名称。",
    "","| 字段 | 已比对且一致 | 差异 | 待核 |","|---|---:|---:|---:|"];
  for (const [field,name] of Object.entries(dimensions)) {
    const counts = Object.keys(states).map(state => rows.filter(r=>r[field].state === state).length);
    lines.push("| "+[name,...counts].join(" | ")+" |");
  }
  lines.push("", "共访问 "+report.sources.length+" 个来源或计费视图，"+failed+" 个未取得可用正文，"+
    Object.keys(report.parseErrors).length+" 个解析异常，主核价来源失败 "+report.primaryFailures.length+" 个。",
    first ? "首次成功抓取的页面从本轮建立基线。": "与最近成功的页面对照，"+changes+" 个来源的价格、用量或售卖相关文字发生变化。",
    "", "每个字段独立统计。只核到月价也计入价格比对，具体周期见 CSV。未出现购买入口或访问失败均不能证明停售。页面变化只提供复核线索，可能涉及同页其他档位。", "");
  const differences = rows.filter(r => r.priority === "字段差异");
  const affected = [...differences,...rows.filter(r => r.priority === "页面变化")];
  lines.push("字段差异 "+differences.length+" 档，另有 "+(affected.length-differences.length)+" 档关联页面出现变化。"+
    "有来源异常的套餐共 "+rows.filter(r=>r.errors.length).length+" 档，详见 CSV 的来源问题列。","");
  if (affected.length) {
    lines.push("## 优先复核","");
    for (const r of affected.slice(0,30)) {
      const fields = Object.keys(dimensions).filter(k => r[k].state === "different");
      const label = (r.vendor+" "+r.plan).replace(/[<>\r\n|]/g," ");
      lines.push("- "+r.id+" "+label+" · "+r.priority+" · "+(fields.length ? fields : r.alerts).map(k=>dimensions[k]).join("、"));
    }
  }
  lines.push("","下载本次运行的 subscription-weekly 产物。review.csv 可筛选套餐，report.json 列出来源、抓取异常和逐字段证据。周检只读，未改动正式报价或推荐。","");
  return lines.join("\n");
}

function readBaseline(file) {
  if (!fs.existsSync(file)) return {};
  const old = JSON.parse(fs.readFileSync(file,"utf8"));
  if (old.version !== 1 || !old.baseline || Array.isArray(old.baseline) || typeof old.baseline !== "object" ||
    !Object.values(old.baseline).every((row) => row?.date && row.signals && ["price","quota","availability"].every(k => /^[a-f0-9]{64}$/.test(row.signals[k]))))
    throw Error("周检基线格式不符，拒绝将无效的历史记录当作本次证据");
  return old.baseline;
}

async function main() {
  const root = path.resolve(__dirname,"../..");
  const dir = path.join(root,directory);
  const baselineFile = path.join(dir,"baseline.json");
  const previous = readBaseline(baselineFile);
  fs.mkdirSync(dir,{recursive:true});
  for (const name of ["report.json","review.csv","summary.md"]) fs.rmSync(path.join(dir,name),{force:true});
  const data = loadRepoData(root,["PLANS","PRICE_CHECKS","API_PRICES","serviceRisk","isRetiredPlan"]);
  const { baseline,...report } = await audit(data,new Date(),previous);
  const summary = markdown(report);
  fs.writeFileSync(path.join(dir,"report.json"),JSON.stringify(report,null,2)+"\n");
  fs.writeFileSync(path.join(dir,"review.csv"),csv(report.rows));
  fs.writeFileSync(path.join(dir,"summary.md"),summary);
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary);
  if (!report.sources.some(s=>!s.error) || !report.rows.some(r=>r.price.values.length))
    throw Error("未取得有效的价格证据，保留上次基线");
  fs.writeFileSync(baselineFile+".tmp",JSON.stringify({version:1,baseline},null,2)+"\n");
  fs.renameSync(baselineFile+".tmp",baselineFile);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode=1; });
module.exports = { csv, markdown, readBaseline };
