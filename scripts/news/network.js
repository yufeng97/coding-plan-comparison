"use strict";
const dns = require("node:dns/promises");
const https = require("node:https");
const net = require("node:net");
const zlib = require("node:zlib");
const { setTimeout: sleep } = require("node:timers/promises");
const MAX_BYTES = 2 * 1024 * 1024;

function publicIPv4(address) {
  const [a, b, c] = address.split(".").map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) || (a === 100 && b >= 64 && b <= 127) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113));
}
function publicAddress(address) {
  const family = net.isIP(address);
  if (family === 4) return publicIPv4(address);
  if (family !== 6) return false;
  let normalized = address.toLowerCase();
  if (normalized.includes(".")) {
    const dotted = normalized.slice(normalized.lastIndexOf(":") + 1);
    const octets = dotted.split(".").map(Number);
    normalized = normalized.slice(0, normalized.lastIndexOf(":") + 1) + ((octets[0] << 8) | octets[1]).toString(16) + ":" + ((octets[2] << 8) | octets[3]).toString(16);
  }
  const halves = normalized.split("::");
  const left = halves[0] ? halves[0].split(":") : [], right = halves[1] ? halves[1].split(":") : [];
  const words = halves.length === 2 ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right].map((word) => parseInt(word, 16)) : left.map((word) => parseInt(word, 16));
  if (words.slice(0, 5).every((word) => word === 0) && words[5] === 0xffff) {
    return publicIPv4([words[6] >> 8, words[6] & 255, words[7] >> 8, words[7] & 255].join("."));
  }
  return words[0] >= 0x2000 && words[0] < 0x4000 && words[0] !== 0x2002 && !(words[0] === 0x2001 && (words[1] === 0 || words[1] === 0xdb8));
}

function publicURL(raw, httpsOnly = false) {
  const url = new URL(raw);
  if (!(httpsOnly ? url.protocol === "https:" : ["https:", "http:"].includes(url.protocol)) || url.username || url.password || (url.port && url.port !== "443" && url.port !== "80")) throw new Error("拒绝不安全的来源 URL");
  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!hostname || hostname === "localhost" || /(?:^|\.)(localhost|local|internal|lan|home|test|invalid|onion)$/.test(hostname) || (!net.isIP(hostname) && !hostname.includes(".")) || (net.isIP(hostname) && !publicAddress(hostname))) throw new Error("拒绝私有或本地来源地址");
  return url;
}
function proxyAddress(address) { return net.isIP(address) === 4 && /^198\.(?:18|19)\./.test(address); }

/** @typedef {{lookup?:(hostname:string,options:{all:true,verbatim:true})=>Promise<Array<{address:string}>>,fetcher?:typeof fetch}} DNSOptions */
/** System proxies can return synthetic 198.18/15 addresses. A synthetic route can only be
 * used for the original registered host after both public DNS lookups have succeeded.
 * @param {string} hostname
 * @param {DNSOptions & {signal?:AbortSignal,onVerifiedProxy?:(entries:Array<{address:string}>)=>void}} options
 * @returns {Promise<Array<{address:string}>>} */
async function resolveHost(hostname, options = {}) {
  const entries = options.lookup
    ? await options.lookup(hostname, { all: true, verbatim: true })
    : await dns.lookup(hostname, { all: true, verbatim: true });
  if (!entries.length || !entries.every((entry) => proxyAddress(entry.address))) return entries;
  const signal = options.signal || AbortSignal.timeout(10000);
  const answers = await Promise.all(["A", "AAAA"].map(async (type) => {
    const endpoint = new URL("https://cloudflare-dns.com/dns-query");
    endpoint.searchParams.set("name", hostname);
    endpoint.searchParams.set("type", type);
    const response = await (options.fetcher || fetch)(endpoint.href, {
      headers: { accept: "application/dns-json" }, redirect: "error", signal,
    });
    if (!response.ok) { await response.body?.cancel(); throw new Error("代理 DNS 复核 HTTP " + response.status); }
    const reader = response.body?.getReader(), chunks = [];
    let size = 0;
    if (reader) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 65536) throw new Error("代理 DNS 复核响应过大");
          chunks.push(Buffer.from(value));
        }
      } catch (error) { reader.cancel().catch(() => {}); throw error; }
      finally { reader.releaseLock(); }
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (data.Status !== 0 || data.TC || (data.Answer !== undefined && !Array.isArray(data.Answer))) throw new Error("代理 DNS 复核未成功");
    return (data.Answer || []).filter((answer) => answer.type === 1 || answer.type === 28).map((answer) => {
      if (typeof answer.data !== "string" || !net.isIP(answer.data)) throw new Error("代理 DNS 复核地址无效");
      return { address: answer.data };
    });
  }));
  const addresses = answers.flat();
  if (!addresses.length) throw new Error("代理 DNS 复核未返回 A 或 AAAA 地址");
  if (addresses.some((entry) => !publicAddress(entry.address))) throw new Error("代理 DNS 复核指向私有或非公开地址");
  options.onVerifiedProxy?.(entries);
  return addresses;
}

/** Resolve and reject private answers. Returns the URL plus the addresses the connection may use.
 * @param {string} raw
 * @param {(hostname:string)=>Promise<Array<{address:string}>>} resolver */
async function inspectSourceURL(raw, resolver = resolveHost) {
  const url = publicURL(raw, true), hostname = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(hostname) ? [{ address: hostname }] : await resolver(hostname);
  if (!addresses.length || addresses.some((entry) => !entry || !publicAddress(entry.address))) {
    throw Object.assign(new Error("来源 DNS 预检指向私有或非公开地址"), { code: "ERR_SOURCE_NON_PUBLIC_DNS" });
  }
  return { url, addresses };
}

/** @param {string} raw
 * @param {(hostname:string)=>Promise<Array<{address:string}>>} resolver */
async function validateSourceURL(raw, resolver = resolveHost) {
  return (await inspectSourceURL(raw, resolver)).url;
}

/** Lookup that can only return addresses already accepted for this hostname.
 * @param {string} hostname
 * @param {Array<{address:string}>} addresses */
function pinnedLookup(hostname, addresses) {
  const expected = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const records = addresses.map((entry) => {
    const family = net.isIP(entry.address);
    if (family !== 4 && family !== 6) throw new Error("已校验地址无效");
    return { address: entry.address, family };
  });
  return (host, options, callback) => {
    const asked = String(host || "").replace(/^\[|\]$/g, "").toLowerCase();
    const family = typeof options === "number" ? options : options?.family || 0;
    const all = typeof options === "object" && !!options?.all;
    if (asked !== expected) {
      callback(Object.assign(new Error("拒绝连接未校验的主机"), { code: "ENOTFOUND" }));
      return;
    }
    const matched = records.filter((record) => !family || record.family === family);
    if (!matched.length) {
      callback(Object.assign(new Error("已校验地址与请求的地址族不一致"), { code: "ENOTFOUND" }));
      return;
    }
    if (all) callback(null, matched.map((record) => ({ address: record.address, family: record.family })));
    else callback(null, matched[0].address, matched[0].family);
  };
}

/** @param {Buffer} buffer @param {string | undefined} encoding @param {number} maxBytes @param {string} sizeLabel @returns {Promise<Buffer>} */
function decompressBody(buffer, encoding, maxBytes, sizeLabel) {
  const kind = String(encoding || "").toLowerCase().split(",")[0].trim();
  if (!kind || kind === "identity") {
    if (buffer.length > maxBytes) return Promise.reject(new Error("来源响应超过 " + sizeLabel));
    return Promise.resolve(buffer);
  }
  const stream = kind === "gzip" || kind === "x-gzip" ? zlib.createGunzip()
    : kind === "deflate" ? zlib.createInflate()
    : kind === "br" ? zlib.createBrotliDecompress()
    : null;
  if (!stream) return Promise.reject(new Error("不支持的来源压缩：" + kind));
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0, failed = false;
    const rejectOnce = (error) => { if (failed) return; failed = true; stream.destroy(); reject(error); };
    stream.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) { rejectOnce(new Error("来源响应超过 " + sizeLabel)); return; }
      chunks.push(chunk);
    });
    stream.on("error", rejectOnce);
    stream.on("end", () => { if (!failed) resolve(Buffer.concat(chunks)); });
    stream.end(buffer);
  });
}

/** Fetch forbids a body for these statuses; passing one to the Response constructor throws a TypeError. */
const NULL_BODY_STATUSES = new Set([204, 205, 304]);

/** Connect only to the addresses just validated. A caller-supplied fetcher does not use this path.
 * @param {URL} url
 * @param {Array<{address:string}>} addresses
 * @param {{headers?:Record<string,string>,signal?:AbortSignal,maxBytes:number,sizeLabel:string,transport?:any}} options */
function pinnedRequest(url, addresses, options) {
  const transport = options.transport || https.request;
  const signal = options.signal;
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    let settled = false;
    const fail = (error) => { if (settled) return; settled = true; reject(signal?.aborted ? signal.reason : error); };
    const succeed = (value) => { if (settled) return; settled = true; resolve(value); };
    const request = transport({
      hostname: url.hostname, port: url.port || 443, path: url.pathname + url.search, method: "GET",
      // A pooled socket could predate this lookup or belong to a different route.
      headers: options.headers || {}, servername: url.hostname, signal, agent: false,
      lookup: pinnedLookup(url.hostname, addresses),
    }, (response) => {
      const declared = Number(response.headers["content-length"]);
      if (Number.isFinite(declared) && declared > options.maxBytes) {
        response.destroy();
        fail(new Error("来源响应超过 " + options.sizeLabel));
        return;
      }
      const chunks = [];
      let size = 0;
      response.on("data", (chunk) => {
        size += chunk.length;
        if (size > options.maxBytes) { response.destroy(); fail(new Error("来源响应超过 " + options.sizeLabel)); return; }
        chunks.push(chunk);
      });
      response.on("error", fail);
      response.on("end", () => {
        const status = response.statusCode || 0;
        /* Conditional requests for cached sources get 304. Null-body statuses carry no body and skip decompression:
           an empty body with a Content-Encoding header would otherwise read as a truncated stream. */
        const empty = NULL_BODY_STATUSES.has(status);
        const body = empty ? Promise.resolve(Buffer.alloc(0)) : decompressBody(Buffer.concat(chunks), response.headers["content-encoding"], options.maxBytes, options.sizeLabel);
        body.then((decoded) => {
          /* Route every error to fail(): one thrown here would be an unhandled rejection and end the collector process. */
          try {
            if (status < 200 || status > 599) throw new Error("来源返回无效的 HTTP 状态：" + status);
            if (decoded.length > options.maxBytes) throw new Error("来源响应超过 " + options.sizeLabel);
            const headers = new Headers();
            for (const [key, value] of Object.entries(response.headers)) {
              if (value == null || key === "content-encoding" || key === "content-length") continue;
              const items = Array.isArray(value) ? value : [value];
              for (const item of items) headers.append(key, item);
            }
            if (!empty) headers.set("content-length", String(decoded.length));
            // Node accepts Buffer as a fetch body; the DOM BodyInit type does not list Buffer.
            succeed(new Response(empty ? null : /** @type {any} */ (decoded), { status, headers }));
          } catch (error) { fail(error); }
        }, fail);
      });
    });
    request.on("error", fail);
    request.end();
  });
}

/** @param {string} raw
 * @param {{fetcher?:typeof fetch,resolver?:(hostname:string)=>Promise<Array<{address:string}>>,headers?:Record<string,string>,timeoutMs?:number,maxBytes?:number,transport?:any,dns?:DNSOptions,officialProxy?:boolean,triedAddresses?:Set<string>}} options */
async function fetchSource(raw, options = {}) {
  const maxBytes = options.maxBytes ?? MAX_BYTES;
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 16 * 1024 * 1024) throw new Error("来源响应限额无效");
  const sizeLabel = maxBytes === MAX_BYTES ? "2 MiB" : maxBytes + " bytes";
  const controller = new AbortController(), signal = controller.signal;
  const timer = setTimeout(() => controller.abort(Object.assign(new Error("来源请求超时"), { code: "ETIMEDOUT" })), options.timeoutMs || 15000);
  /** Include DNS and streaming bodies in the same deadline, including injected fetch implementations. */
  function bounded(promise) {
    if (signal.aborted) return Promise.reject(signal.reason);
    return new Promise((resolve, reject) => {
      const abort = () => reject(signal.reason);
      signal.addEventListener("abort", abort, { once: true });
      Promise.resolve(promise).then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
    });
  }
  let current = raw;
  try { for (let redirects = 0; redirects <= 5; redirects++) {
    let route;
    const resolver = options.resolver || ((hostname) => resolveHost(hostname, {
      ...options.dns, signal,
      onVerifiedProxy: options.officialProxy && redirects === 0 ? entries => { route = entries; } : undefined,
    }));
    const checked = await bounded(inspectSourceURL(current, resolver));
    const url = checked.url;
    let addresses = route || checked.addresses;
    if (options.triedAddresses && redirects === 0) {
      // Retry a different DNS answer if a CDN edge reset TLS after TCP connected.
      // Previous attempts only influence order; never reuse an address absent from the new lookup.
      const tried = options.triedAddresses;
      addresses = [...addresses].sort((a, b) => Number(tried.has(a.address)) - Number(tried.has(b.address)));
      tried.add(addresses[0].address);
    }
    const response = await bounded(options.fetcher
      ? options.fetcher(url.href, { redirect: "manual", headers: options.headers || {}, signal })
      : pinnedRequest(url, addresses, { headers: options.headers || {}, signal, maxBytes, sizeLabel, transport: options.transport }));
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (response.body) await bounded(response.body.cancel());
      if (!location || redirects === 5) throw new Error("来源重定向无效或次数超限");
      current = new URL(location, url).href;
      continue;
    }
    if (response.status === 304) return { response, text: "", finalURL: url.href };
    if (!response.ok) { if (response.body) await bounded(response.body.cancel()); throw Object.assign(new Error("来源 HTTP " + response.status), { status: response.status }); }
    if (Number(response.headers.get("content-length")) > maxBytes) { if (response.body) await bounded(response.body.cancel()); throw new Error("来源响应超过 " + sizeLabel); }
    const chunks = [], reader = response.body?.getReader();
    let size = 0;
    if (reader) {
      try {
        while (true) {
          const { done, value } = await bounded(reader.read());
          if (done) break;
          size += value.byteLength;
          if (size > maxBytes) { await bounded(reader.cancel()); throw new Error("来源响应超过 " + sizeLabel); }
          chunks.push(Buffer.from(value));
        }
      } catch (error) { reader.cancel().catch(() => {}); throw error; }
      finally { reader.releaseLock(); }
    }
    const bytes = Buffer.concat(chunks);
    const charset = /charset\s*=\s*["']?([^;"'\s]+)/i.exec(response.headers.get("content-type") || "")?.[1] || "utf-8";
    /* 来源偶尔声明 TextDecoder 不认识的编码名（如 utf8mb4）；按 UTF-8 解码，不让整个来源失败。 */
    let decoder;
    try { decoder = new TextDecoder(charset); } catch { decoder = new TextDecoder("utf-8"); }
    return { response, text: decoder.decode(bytes), bytes, finalURL: url.href };
  }
  throw new Error("来源重定向次数超限");
  } finally { clearTimeout(timer); }
}

function transientSourceError(error) {
  return ["ETIMEDOUT", "ECONNRESET", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET"].includes(error.cause?.code || error.code)
    || [502, 503, 504].includes(error.status);
}

/** Only for fixed publisher URLs registered by the pricing and benchmark adapters.
 * Retry transport failures with fresh DNS, never a refusal, certificate error or parse error.
 * @param {string} url @param {Parameters<typeof fetchSource>[1]} options */
async function fetchOfficialSource(url, options = {}) {
  const failures = [];
  const triedAddresses = new Set();
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetchSource(url, { ...options, triedAddresses, officialProxy: attempt < 2 });
    } catch (error) {
      failures.push(error.message);
      const code = error.cause?.code || error.code;
      if (attempt >= (code === "ECONNRESET" ? 3 : 2) || !transientSourceError(error)) {
        throw Object.assign(new Error(failures.join(" → "), { cause: error }), {
          code, status: error.status, sourceURL: url,
        });
      }
      await sleep(250 * (attempt + 1));
    }
  }
}

/** Retry a transient GET failure once. Each attempt repeats the destination checks with a fresh deadline.
 * @param {string} url @param {Parameters<typeof fetchSource>[1]} options */
async function fetchNewsSource(url, options) {
  const triedAddresses = new Set();
  const request = (officialProxy) => fetchSource(url, { ...options, triedAddresses, officialProxy });
  try {
    return await request(options?.officialProxy === true);
  } catch (error) {
    // Node 多地址连接失败可能只返回没有 message 的 AggregateError。
    // 仅所有子错误均可重试时重试，不重试证书、访问拒绝或地址校验失败。
    const cause = error?.cause ?? error;
    const failures = cause instanceof AggregateError ? cause.errors : [error];
    if (!failures.length || !failures.every(item => item && transientSourceError(item))) throw error;
    return request(false);
  }
}
module.exports = { publicURL, publicAddress, validateSourceURL, fetchSource, fetchOfficialSource, transientSourceError, fetchNewsSource, resolveHost, pinnedLookup, MAX_BYTES };
