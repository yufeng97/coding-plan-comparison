"use strict";
const { rule, monthly, listed, quota } = require("./details");

module.exports = [
  rule("https://r4.codes/", [44,45,43,264,265], ({i,find}) => {
    const name = ["Lite","Pro","Max","Ultra","Titan"][i];
    const m = find(new RegExp("Code "+name+" (.{1,65}?) Monthly Quarterly \\$ ([\\d.]+) one-time \\$([\\d.]+) in USD credit Credit valid for (\\d+)d Up to (\\d+) concurrent requests Spendable on any model in the catalog (Get started|Join the waitlist)"));
    const soldOut = m[1].includes("Sold out");
    if (soldOut !== (m[6]==="Join the waitlist")) throw Error("售罄和购买按钮冲突");
    return {...monthly(m[2],"USD",false,"one-time"),availability:soldOut?"soldOut":"listed",
      quota:quota("预付美元额度、天数、并发",/预付含 \$([\d.]+) 额度，(\d+) 天有效，最高 (\d+) 并发/,m[3],m[4],m[5])};
  }),
  rule("https://www.aigocode.net/", [63,64,65], ({i,find}) => {
    const name = ["Pro","Max","Ultra"][i];
    const m = find(new RegExp(name+" [^¥]{1,32}¥([\\d,]+) / 4周 含 \\$([\\d,]+) 额度 · 每 7 天发放 \\$([\\d,]+).{1,190}选择"+name));
    return {...listed,...monthly(m[1],"CNY",false,"four-weeks"),quota:quota("四周总额度、每周发放",/总额度 (\d+)，每 7 天发放 (\d+)/,m[2],m[3])};
  }),
  rule("https://devpass.llmgateway.io/", [66], ({find}) => {
    const rows = ["Lite","Pro","Max"].map(name=>find(new RegExp(name+" [^$]{1,66}\\$ ([\\d.]+) /mo .{1,72}switch or cancel anytime (\\d+)× usage Worth (\\d+)× what you pay")));
    if (rows.some(m=>m[2]!==rows[0][2] || m[2]!==m[3])) throw Error("三档 DevPass 倍率不统一");
    return {...listed,...monthly(rows[0][1]),quota:quota("三档用量相对面值倍数",/(?:三档均约 |[（(])(\d+)×(?: 面值|[）)])/,rows[0][2])};
  }),
  rule("https://commandcode.ai/pricing", [68,69,70,71,72], ({find,i}) => {
    const m = find(/Features Go \$([\d.]+) \/mo Get Go GOAT \$([\d.]+) \/mo Get GOAT Pro \$([\d.]+) \/mo Get Pro Max 10× \$([\d.]+) \/mo Get Max 10× Max 20× \$([\d.]+) \/mo Get Max 20× Usage Monthly credits \$([\d.]+) (?:Up to )?\$([\d.]+) (?:Up to )?\$([\d.]+) \$([\d.]+) \$([\d.]+)/);
    return {...listed,...monthly(m[i+1]),quota:quota("月度 credits 上限（美元）",/(?:含 |^|按型号最高 )\$([\d.]+)(?: credits\/月|\/月)/,m[i+6])};
  }),
  rule("https://commandcode.ai/zh/provider", [73], ({find}) => {
    find(/Provider \$[\d.]+ \/月 \+ \$[\d.]+ 银行卡处理费/);
    const m = find(/含[^。]{0,8}\$([\d.]+) [的用]/);
    return {...listed,quota:quota("FAQ 所述含用量（美元）",/FAQ 称含 \$([\d.]+) 用量/,m[1])};
  }),

];
