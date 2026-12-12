"use strict";
const assert = require("node:assert/strict");
const { buildAudit } = require("../../scripts/build/update-official-go");

const docs = '<table><tr><th>Plan</th><th>Price</th><th>Included usage</th></tr>' +
  '<tr><td><strong>Go</strong></td><td>$12.50/month</td><td>Lower-cost access to the models below</td></tr>' +
  '<tr><td>Go Plus</td><td>$42/month</td><td>Higher usage limits across the models below</td></tr></table>' +
  '<h2 id="usage-limits">Usage limits</h2><p>The paid models you use on Go share one allowance. ' +
  'The 5-hour limit is 25% of your monthly allowance. The weekly limit is 55% of your monthly allowance. ' +
  'Your monthly allowance resets when a new paid period starts. Each limit applies if you use only that model over the month.</p><h2>Next</h2>';
const catalog = { object: "list", data: ["kimi-k3", "glm-5.3-flash", "glm-5.3", "deepseek-v4.1-flash"].map((id, i) => ({
  id, object: "model", owned_by: "opencode", cost: { input: 0.01 }, go: { monthly_usage: { go: 10 + i, "go-plus": 30 + i, "go-teams": 100 } },
})) };
const plans = ["OpenCode Go", "OpenCode Go Plus"].map((plan, i) => ({
  plan, vendor: "OpenCode (Anomaly/SST)", id: i ? "plan-0089" : "plan-0040", cat: "tool", region: "intl", url: "https://opencode.ai/docs/console/go/", cur: "USD", seat: false,
  priceM: i ? 42 : 10, windowPeriod: "5h", quota: "旧额度", note: "人工维护的备注",
}));
const now = new Date("2026-11-29T18:00:00Z");
const result = buildAudit(plans, docs, catalog, now);
assert.deepEqual(result.records.map((r) => Object.keys(r.patch)), [["priceM", "quota"], ["quota"]]);
assert.equal(result.records[0].patch.priceM, 12.5);
assert.match(String(result.records[0].patch.quota), /25%.*55%.*GLM-5\.3 \$12、/);
assert.match(String(result.records[1].patch.quota), /GLM-5\.3 \$32、/);
assert.equal(result.records[0].checkedAt, "2026-11-30");
assert.equal(result.sources[1].retrievedAt, now.toISOString());
assert.deepEqual(result.records[0].old, { priceM: 10, quota: "旧额度" });
const updated = plans.map((p, i) => ({ ...p, ...result.records[i].patch }));
assert.deepEqual(buildAudit(updated, docs, catalog, new Date("2026-12-01T00:00:00Z")).records, []);
for (const html of [docs.replace("$12.50/month", "$9 first month"), docs.replace("/month", "/year"), docs.replace("$12.50", "CA$12.50"),
  docs.replace("Lower-cost access", "Trial access"), docs + docs, docs.replace("share one allowance", "have separate allowances"),
  docs.replace("25%", "125%"), docs.replace("55%", "5%")]) assert.throws(() => buildAudit(plans, html, catalog, now));
for (const data of [catalog.data.slice(1), [...catalog.data, catalog.data[0]],
  catalog.data.map((m) => ({ ...m, go: { monthly_usage: { go: 12 } } })),
  catalog.data.map((m) => ({ ...m, go: { monthly_usage: null } }))]) assert.throws(() => buildAudit(plans, docs, { ...catalog, data }, now));
assert.throws(() => buildAudit(plans.map((p) => ({ ...p, seat: true })), docs, catalog, now));
assert.throws(() => buildAudit(plans.map((p) => ({ ...p, billingUnit: "four-weeks" })), docs, catalog, now));
const withTeam = [...plans, {...plans[0], id:"plan-0240", plan:"OpenCode Go Teams", seat:true, cat:"team"}];
const teamPage = docs.replace("</table>", '<tr><td>Go Teams</td><td>$20/member/month</td><td>Every member gets their own limits, $5/month higher than Go on every model</td></tr></table>' +
  "Go Teams covers every member of the workspace at $20 per member per month, starting from one member.")
  .replace("when a new paid period starts", "every month of your billing cycle");
const team = buildAudit(withTeam, teamPage, catalog, now, true);
assert.equal(team.records[2].patch.priceM, 20);
assert.match(team.records[2].patch.quota, /^从 1 名成员起售/);
assert.match(team.sources[0].evidence, /starting from one member/);
for (const modified of [teamPage.replace("one member", "two members"), teamPage.replace("$20 per", "$30 per"),
  teamPage.replace("every month", "at the end"), teamPage.replace("/member/month", "/member/month, 2-member minimum")])
  assert.throws(() => buildAudit(withTeam, modified, catalog, now, true));
console.log("OpenCode 官方核价：字段范围、窗口、失败保护与跨日幂等通过");
