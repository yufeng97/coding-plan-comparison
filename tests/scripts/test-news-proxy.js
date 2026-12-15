"use strict";
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { resolveHost, validateSourceURL, fetchOfficialSource } = require("../../scripts/news/network");

async function testProxyDNS() {
  const fakeLookup = async () => [{ address: "198.18.0.5", family: 4 }];
  const calls = [];
  const publicFetcher = /** @type {typeof fetch} */ (async (raw, init) => {
    const endpoint = new URL(String(raw));
    assert.equal(endpoint.origin + endpoint.pathname, "https://cloudflare-dns.com/dns-query");
    assert.equal(endpoint.searchParams.get("name"), "example.com");
    assert.equal(init.redirect, "error");
    calls.push(endpoint.searchParams.get("type"));
    return Response.json({ Status: 0, Answer: endpoint.searchParams.get("type") === "A" ? [{ type: 1, data: "93.184.216.34" }] : [] });
  });
  assert.deepEqual(await resolveHost("example.com", { lookup: fakeLookup, fetcher: publicFetcher }), [{ address: "93.184.216.34" }]);
  assert.deepEqual(calls.sort(), ["A", "AAAA"]);

  const neverFetch = /** @type {typeof fetch} */ (async () => { throw new Error("DoH must not run"); });
  const localLookup = async () => [{ address: "127.0.0.1", family: 4 }];
  await assert.rejects(validateSourceURL("https://example.com/", (name) => resolveHost(name, { lookup: localLookup, fetcher: neverFetch })), /非公开/);
  await assert.rejects(validateSourceURL("https://example.com/", async () => [{ address: "198.18.0.5" }]), /非公开/);

  const privateFetcher = /** @type {typeof fetch} */ (async () => Response.json({ Status: 0, Answer: [{ type: 1, data: "192.168.0.1" }] }));
  await assert.rejects(resolveHost("example.com", { lookup: fakeLookup, fetcher: privateFetcher }), /非公开/);
  const failedFetcher = /** @type {typeof fetch} */ (async () => Response.json({ Status: 2 }));
  await assert.rejects(resolveHost("example.com", { lookup: fakeLookup, fetcher: failedFetcher }), /未成功/);
  const oversizedFetcher = /** @type {typeof fetch} */ (async () => new Response("x".repeat(65537)));
  await assert.rejects(resolveHost("example.com", { lookup: fakeLookup, fetcher: oversizedFetcher }), /响应过大/);
  await testOfficialRoute(fakeLookup);
  console.log("代理 DNS 回归：Fake-IP 复核、公网结果、私有地址、失败与响应上限通过");
}

async function testOfficialRoute(lookup) {
  const seen = [];
  const url = "https://example.com/pricing";
  const dns = { lookup, fetcher: async () => Response.json({ Status: 0, Answer: [{ type: 1, data: "1.1.1.1" }] }) };
  let replies = [302, 200];
  const transport = (options, callback) => {
    assert.equal(options.agent, false);
    assert.equal(options.servername, options.hostname);
    assert.notEqual(options.rejectUnauthorized, false);
    const request = new EventEmitter();
    return Object.assign(request, { end() {
      options.lookup(options.hostname, {}, (err, ip) => {
        assert.ifError(err);
        seen.push([options.hostname, ip]);
        const status = replies.shift();
        if (!status) return request.emit("error", Object.assign(Error("TLS reset"), { code: "ECONNRESET" }));
        const res = Object.assign(new EventEmitter(), { statusCode: status, headers: { location: "https://cdn.example.com/file" } });
        callback(res);
        res.emit("data", Buffer.from("ok"));
        res.emit("end");
      });
    } });
  };
  assert.equal((await fetchOfficialSource(url, { dns, transport })).text, "ok");
  assert.deepEqual(seen.splice(0), [["example.com", "198.18.0.5"], ["cdn.example.com", "1.1.1.1"]]);
  const { collectNews } = require("../../scripts/news/collect-news");
  const registered = require("../../data/config/news-sources.json").sources.find(s => s.id === "mistral-news");
  const inspect = async source => {
    const options = { config: { schemaVersion: 1, sources: [source] }, dns, transport };
    await collectNews(options);
    return seen.splice(0).map(call => call[1]);
  };
  replies = [0, 200];
  assert.deepEqual(await inspect(registered), ["198.18.0.5", "1.1.1.1"], "官方源首跳可走已复核的代理，重试时走公网");
  replies = [200, 200];
  assert.deepEqual(await inspect({ ...registered, url: registered.url + "?other" }), ["1.1.1.1"]);
  assert.deepEqual(await inspect({ ...registered, authority: "discovery" }), ["1.1.1.1"]);
  replies = [0, 0, 0, 200];
  const cdn = { lookup, fetcher: async () => Response.json({ Status: 0, Answer: [{ type: 1, data: "1.1.1.1" }, { type: 1, data: "8.8.8.8" }] }) };
  assert.equal((await fetchOfficialSource(url, { dns: cdn, transport })).text, "ok");
  assert.deepEqual(seen.splice(0).map(call => call[1]), ["198.18.0.5", "198.18.0.5", "1.1.1.1", "8.8.8.8"]);
  replies = [403, 200];
  await assert.rejects(fetchOfficialSource(url, { dns, transport }), /HTTP 403/);
  assert.equal(seen.splice(0).length, 1);
  const unsafe = { lookup, fetcher: async () => Response.json({ Status: 0, Answer: [{ type: 1, data: "10.0.0.1" }] }) };
  await assert.rejects(fetchOfficialSource(url, { dns: unsafe, transport }), /非公开/);
  await assert.rejects(fetchOfficialSource(url, { dns: { lookup: async () => [{ address: "198.18.0.4" }, { address: "10.0.0.1" }] }, transport }), /非公开/);
  await assert.rejects(fetchOfficialSource("https://198.18.0.1/", { dns, transport }), /私有/);
  assert.equal(seen.length, 0);
}

if (require.main === module) testProxyDNS().catch((error) => { console.error(error); process.exitCode = 1; });
module.exports = { testProxyDNS };
