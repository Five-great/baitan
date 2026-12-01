const KEYS = [
  "amount_due",
  "actual_received",
  "received",
  "payment",
  "change",
  "wechat",
  "alipay",
  "cash",
  "other",
  "yuan",
  "point",
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "hundred",
  "thousand",
  "ten_thousand",
  "hundred_million",
  "total_count",
  "category",
  "piece",
  "product",
  "pause_short"
];
const REQUIRED_KEYS = KEYS.filter((k) => k !== "pause_short");
const OPTIONAL_KEYS = ["total_count", "category", "piece", "product"];
REQUIRED_KEYS.filter((k) => !OPTIONAL_KEYS.includes(k));
const PHRASE_MAP = {
  应收: "amount_due",
  实收: "actual_received",
  收到: "received",
  收款: "payment",
  找零: "change",
  微信: "wechat",
  支付宝: "alipay",
  现金: "cash",
  其他: "other"
};
const DIGIT = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const UNIT_IN_GROUP = ["thousand", "hundred", "ten", ""];
const GROUP_UNIT = ["", "ten_thousand", "hundred_million"];
function readGroup(s, leadingZero) {
  const out = [];
  const digits = s.split("").map(Number);
  const len = digits.length;
  let pendingZero = false;
  for (let i = 0; i < len; i++) {
    const d = digits[i];
    if (d === 0) {
      if (out.length) pendingZero = true;
      continue;
    }
    if (pendingZero) {
      out.push("zero");
      pendingZero = false;
    }
    out.push(DIGIT[d]);
    if (UNIT_IN_GROUP[i]) out.push(UNIT_IN_GROUP[i]);
  }
  if (!out.length) return out;
  if (leadingZero && digits[0] === 0) out.unshift("zero");
  return out;
}
function readInteger(n) {
  if (n === 0) return ["zero"];
  const groups = [];
  let rest = n;
  while (rest > 0) {
    groups.unshift(rest % 1e4);
    rest = Math.floor(rest / 1e4);
  }
  if (groups.length > 3) return ["zero"];
  const out = [];
  groups.forEach((g, idx) => {
    const power = groups.length - 1 - idx;
    if (g === 0) return;
    const s = String(g).padStart(4, "0");
    const isTop = !out.length;
    const chunk = readGroup(s, !isTop && g < 1e3);
    out.push(...chunk);
    if (GROUP_UNIT[power]) out.push(GROUP_UNIT[power]);
  });
  if (n >= 10 && n <= 19) out.shift();
  return out;
}
function moneyToTokens(amount) {
  const num = Number(amount);
  if (!isFinite(num) || num < 0) return null;
  if (num >= 1e12) return null;
  const fixed = num.toFixed(2);
  const [intStr, decStr] = fixed.split(".");
  const intNum = Number(intStr);
  const tokens = intNum === 0 ? ["zero"] : readInteger(intNum);
  if (decStr !== "00") {
    tokens.push("point");
    const dec = decStr.replace(/0+$/, "");
    for (const ch of dec) tokens.push(DIGIT[Number(ch)]);
  }
  tokens.push("yuan");
  return tokens;
}
function numberToTokens(num) {
  const t = moneyToTokens(num);
  if (!t || !t.length) return null;
  return t[t.length - 1] === "yuan" ? t.slice(0, -1) : t;
}
function textToTokens(text) {
  const raw = String(text == null ? "" : text).replace(/[¥￥]/g, "").replace(/(\d),(?=\d{3}(?!\d))/g, "$1").trim();
  if (!raw) return null;
  const segs = raw.split(/[，,。；;]/).map((s) => s.trim()).filter(Boolean);
  if (!segs.length) return null;
  const out = [];
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const tokens = segmentToTokens(seg);
    if (!tokens) return null;
    if (tokens.length) {
      if (out.length) out.push("pause_short");
      out.push(...tokens);
    }
  }
  return out.length ? out : null;
}
function segmentToTokens(seg) {
  let rest = seg;
  const hits = [];
  for (const zh of Object.keys(PHRASE_MAP)) {
    const idx = rest.indexOf(zh);
    if (idx > -1) hits.push({ zh, idx });
  }
  hits.sort((a, b) => a.idx - b.idx);
  const out = [];
  let cursor = -1;
  for (const h of hits) {
    if (out.length >= 2) break;
    if (h.idx <= cursor) continue;
    out.push(PHRASE_MAP[h.zh]);
    cursor = h.idx + h.zh.length - 1;
  }
  for (const k of out) {
    const zh = Object.keys(PHRASE_MAP).find((z) => PHRASE_MAP[z] === k);
    if (zh) rest = rest.replace(zh, "");
  }
  const m = rest.match(/(\d+(?:\.\d{1,2})?)/);
  if (m) {
    const money = moneyToTokens(m[1]);
    if (!money) return null;
    out.push(...money);
  }
  return out.length ? out : null;
}
function cashSentence(total, received, change) {
  const a = moneyToTokens(total);
  const b = moneyToTokens(received);
  const c = moneyToTokens(change);
  if (!a || !b || !c) return null;
  return ["amount_due", ...a, "pause_short", "received", ...b, "pause_short", "change", ...c];
}
function paidSentence(amount, methodKey, withMethod = true) {
  const a = moneyToTokens(amount);
  if (!a) return null;
  const METHODS = ["wechat", "alipay", "cash", "other"];
  const head = withMethod && METHODS.includes(methodKey) ? [methodKey] : [];
  return [...head, "payment", ...a];
}
const REMOTE_MANIFEST = "https://assets.fivecc.cn/83/audio/manifest.json";
const REMOTE_AUDIO_BASE = "https://assets.fivecc.cn/83/audio/";
const DB_NAME = "stall3-voice";
const DB_STORE = "packs";
const DEFAULT_GAP_MS = 45;
const DEFAULT_PAUSE_MS = 380;
const FETCH_CONCURRENCY = 4;
let manifestCache = null;
let manifestPromise = null;
let manifestSource = "";
function localAudioBase() {
  try {
    const p = location.pathname.replace(/[^/]*$/, "");
    const depth = p.split("/").filter(Boolean).length;
    return "../".repeat(depth) + "audio/";
  } catch (e) {
    return "audio/";
  }
}
function normalizeBaseUrl(raw, fallback) {
  const s = String(raw == null ? "" : raw).trim();
  if (!s) return fallback;
  if (/^https?:\/\//i.test(s)) return s.replace(/\/+$/, "") + "/";
  if (/^\/\//.test(s)) return ("https:" + s).replace(/\/+$/, "") + "/";
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(s)) return ("https://" + s).replace(/\/+$/, "") + "/";
  try {
    return new URL(s, location.href).href.replace(/\/+$/, "") + "/";
  } catch (e) {
    return fallback;
  }
}
function audioBase(manifest) {
  const m = manifest || manifestCache;
  if (m && m.baseUrl) return normalizeBaseUrl(m.baseUrl, REMOTE_AUDIO_BASE);
  return REMOTE_AUDIO_BASE;
}
function clipUrl(manifest, dir, key) {
  return audioBase(manifest) + String(dir || "").replace(/^\/+/, "") + "/" + key + ".mp3";
}
async function loadManifest(force = false) {
  if (manifestCache && !force) return manifestCache;
  if (manifestPromise && !force) return manifestPromise;
  manifestPromise = (async () => {
    const candidates = [];
    candidates.push({ url: REMOTE_MANIFEST, from: "remote" });
    candidates.push({ url: localAudioBase() + "manifest.json", from: "local" });
    let lastErr = null;
    for (const c of candidates) {
      try {
        const res = await fetch(c.url, { cache: "no-cache", mode: "cors" });
        if (!res.ok) throw new Error("语音包清单读取失败 " + res.status);
        const json = await res.json();
        manifestCache = json;
        manifestSource = c.from;
        return json;
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error("语音包清单读取失败");
  })();
  try {
    return await manifestPromise;
  } finally {
    manifestPromise = null;
  }
}
function cachedManifestSource() {
  return manifestSource;
}
function findLang(manifest, langId) {
  return (manifest && manifest.languages || []).find((l) => l.id === langId) || null;
}
function findVoice(manifest, langId, voiceId) {
  const l = findLang(manifest, langId);
  return l ? (l.voices || []).find((v) => v.id === voiceId) || null : null;
}
function resolveTarget(manifest, langId, voiceId) {
  const langs = manifest && manifest.languages || [];
  if (!langs.length) return null;
  const l = langId && findLang(manifest, langId) || langs[0];
  const vs = l.voices || [];
  if (!vs.length) return null;
  const v = voiceId && vs.find((x) => x.id === voiceId) || vs[0];
  return { lang: l, voice: v };
}
let dbPromise = null;
function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("这台设备不支持本地缓存"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("缓存打不开"));
  });
  return dbPromise;
}
async function idbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readonly");
    const r = tx.objectStore(DB_STORE).get(key);
    r.onsuccess = () => resolve(r.result || null);
    r.onerror = () => reject(r.error);
  });
}
async function idbPut(key, val) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).put(val, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function idbDel(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function idbAllKeys() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readonly");
    const r = tx.objectStore(DB_STORE).getAllKeys();
    r.onsuccess = () => resolve(r.result || []);
    r.onerror = () => reject(r.error);
  });
}
const packKey = (lang, voice, v) => `${lang}/${voice}/${v}`;
let ctx = null;
function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) throw new Error("这台设备不支持网页音频");
  ctx = new AC();
  return ctx;
}
const decoded = /* @__PURE__ */ new Map();
async function preparePack(langId, voiceId, onProgress) {
  const report = (done, total, phase) => {
    try {
      onProgress && onProgress({ done, total, phase });
    } catch (e) {
    }
  };
  let manifest;
  try {
    manifest = await loadManifest();
  } catch (e) {
    return { ok: false, missing: [], bytes: 0, fromCache: false, reason: "清单读取失败" };
  }
  const target = resolveTarget(manifest, langId, voiceId);
  if (!target) return { ok: false, missing: [], bytes: 0, fromCache: false, reason: "清单里还没有语音包" };
  const meta = target.voice;
  langId = target.lang.id;
  voiceId = meta.id;
  const keys = (manifest.keys || []).filter((k) => k !== "pause_short" && !(meta.missing || []).includes(k));
  const key = packKey(langId, voiceId, meta.v);
  const memKey = key;
  if (decoded.has(memKey)) {
    report(keys.length, keys.length, "ready");
    return { ok: true, missing: meta.missing || [], bytes: meta.bytes || 0, fromCache: true };
  }
  let bufs = null;
  let fromCache = false;
  try {
    const hit = await idbGet(key);
    if (hit && hit.bufs) {
      bufs = hit.bufs;
      fromCache = true;
    }
  } catch (e) {
  }
  if (!bufs) {
    bufs = {};
    let done = 0;
    const queue = keys.slice();
    let failed = 0;
    report(0, keys.length, "download");
    async function worker() {
      while (queue.length) {
        const k = queue.shift();
        const localUrl = localAudioBase() + meta.dir + "/" + k + ".mp3";
        const urls = [clipUrl(manifest, meta.dir, k)];
        if (localUrl !== urls[0]) urls.push(localUrl);
        let got = false;
        for (const url of urls) {
          if (got) break;
          try {
            const res = await fetch(url, { cache: "force-cache", mode: "cors" });
            if (!res.ok) throw new Error(String(res.status));
            bufs[k] = await res.arrayBuffer();
            got = true;
          } catch (e) {
          }
        }
        if (!got) failed++;
        done++;
        report(done, keys.length, "download");
      }
    }
    await Promise.all(Array.from({ length: Math.min(FETCH_CONCURRENCY, keys.length) }, worker));
    if (!Object.keys(bufs).length) {
      return { ok: false, missing: meta.missing || [], bytes: 0, fromCache: false, reason: "音频下载失败" };
    }
    if (failed) {
      console.warn(`[voice] ${langId}/${voiceId} 有 ${failed} 个音频下载失败`);
    }
    try {
      await idbPut(key, { bufs, savedAt: Date.now(), v: meta.v, dir: meta.dir, base: audioBase(manifest) });
    } catch (e) {
    }
  }
  report(0, keys.length, "decode");
  const c = ensureCtx();
  const map = /* @__PURE__ */ new Map();
  let i = 0;
  for (const [k, arr] of Object.entries(bufs)) {
    try {
      const copy = arr.slice(0);
      const audioBuf = await new Promise((resolve, reject) => {
        const p = c.decodeAudioData(copy, resolve, reject);
        if (p && p.then) p.then(resolve, reject);
      });
      map.set(k, audioBuf);
    } catch (e) {
    }
    i++;
    report(i, Object.keys(bufs).length, "decode");
  }
  decoded.set(memKey, map);
  const missing = keys.filter((k) => !map.has(k));
  report(keys.length, keys.length, "ready");
  return { ok: map.size > 0, missing, bytes: meta.bytes || 0, fromCache };
}
const inflight = /* @__PURE__ */ new Map();
async function prepareFromCache(langId, voiceId) {
  let manifest;
  try {
    manifest = await loadManifest();
  } catch (e) {
    return false;
  }
  const target = resolveTarget(manifest, langId, voiceId);
  if (!target) return false;
  const lid = target.lang.id;
  const vid = target.voice.id;
  const key = packKey(lid, vid, target.voice.v);
  if (decoded.has(key)) return true;
  try {
    const hit = await idbGet(key);
    if (!hit) return false;
  } catch (e) {
    return false;
  }
  const tag = lid + "/" + vid;
  if (!inflight.has(tag)) {
    inflight.set(tag, preparePack(lid, vid).finally(() => inflight.delete(tag)));
  }
  const r = await inflight.get(tag);
  return !!(r && r.ok);
}
function isReady(langId, voiceId) {
  const m = manifestCache;
  const meta = m ? findVoice(m, langId, voiceId) : null;
  if (!meta) return false;
  return decoded.has(packKey(langId, voiceId, meta.v));
}
async function cachedKeySet() {
  try {
    const keys = await idbAllKeys();
    return new Set(keys);
  } catch (e) {
    return /* @__PURE__ */ new Set();
  }
}
async function cachedSummary() {
  try {
    const keys = await idbAllKeys();
    let bytes = 0;
    for (const k of keys) {
      const rec = await idbGet(k);
      if (rec && rec.bufs) {
        for (const arr of Object.values(rec.bufs)) bytes += arr.byteLength || 0;
      }
    }
    return { packs: keys.length, bytes };
  } catch (e) {
    return { packs: 0, bytes: 0 };
  }
}
async function clearCache() {
  try {
    const keys = await idbAllKeys();
    for (const k of keys) await idbDel(k);
    decoded.clear();
    return true;
  } catch (e) {
    return false;
  }
}
let playing = null;
let lastPlayAt = 0;
let lastSig = "";
function stopPlay() {
  if (playing && playing.cancel) playing.cancel();
  playing = null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function peakGain(buf) {
  try {
    const ch = buf.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < ch.length; i += 8) {
      const v = Math.abs(ch[i]);
      if (v > peak) peak = v;
    }
    if (peak < 0.02) return 1;
    return Math.min(3, 0.85 / peak);
  } catch (e) {
    return 1;
  }
}
function playBuffer(buf, gainVal) {
  return new Promise((resolve, reject) => {
    const c = ensureCtx();
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.value = gainVal;
    src.connect(g);
    g.connect(c.destination);
    let settled = false;
    let timer = null;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try {
        src.disconnect();
        g.disconnect();
      } catch (e) {
      }
      ok ? resolve() : reject(new Error("cancelled"));
    };
    const cancel = () => {
      try {
        src.stop();
      } catch (e) {
      }
      finish(false);
    };
    src.onended = () => finish(true);
    const guardMs = Math.max(400, (buf.duration || 0) * 1e3 + 900);
    timer = setTimeout(() => finish(true), guardMs);
    playing = { src, cancel };
    try {
      src.start(0);
    } catch (e) {
      cancel();
    }
  });
}
async function playTokens(tokens, opts = {}) {
  if (!Array.isArray(tokens) || !tokens.length) return false;
  const manifest = manifestCache || await loadManifest().catch(() => null);
  if (!manifest) return false;
  const target = resolveTarget(manifest, opts.lang, opts.voice);
  if (!target) return false;
  const langId = target.lang.id;
  const voiceId = target.voice.id;
  const meta = target.voice;
  const memKey = packKey(langId, voiceId, meta.v);
  let map = decoded.get(memKey);
  if (!map) {
    const r = await preparePack(langId, voiceId);
    if (!r.ok) return false;
    map = decoded.get(memKey);
    if (!map) return false;
  }
  const sig = tokens.join("|");
  const now = Date.now();
  if (sig === lastSig && now - lastPlayAt < 1200) return true;
  lastSig = sig;
  lastPlayAt = now;
  try {
    const c = ensureCtx();
    if (c.state === "suspended") {
      const p = c.resume();
      if (p && p.catch) p.catch(() => {
      });
    }
  } catch (e) {
  }
  stopPlay();
  const gap = Number.isFinite(opts.gapMs) ? Math.max(0, Math.min(300, opts.gapMs)) : DEFAULT_GAP_MS;
  const pauseMs = Number.isFinite(opts.pauseMs) ? Math.max(60, Math.min(2e3, opts.pauseMs)) : DEFAULT_PAUSE_MS;
  let playedAny = false;
  let cancelled = false;
  for (const t of tokens) {
    if (t === "pause_short") {
      await sleep(pauseMs);
      continue;
    }
    const buf = map.get(t);
    if (!buf) continue;
    try {
      await playBuffer(buf, peakGain(buf));
      playedAny = true;
    } catch (e) {
      if (String(e && e.message) === "cancelled") {
        cancelled = true;
        break;
      }
    }
    if (gap) await sleep(gap);
  }
  playing = null;
  if (cancelled) return false;
  return playedAny;
}
if (typeof window !== "undefined") {
  window.voicePack = {
    manifest: () => manifestCache,
    load: (force) => loadManifest(!!force),
    source: () => manifestSource,
    state: () => ({
      ctx: ctx ? ctx.state : "none",
      decoded: [...decoded.keys()],
      playing: !!playing,
      base: audioBase(),
      manifestFrom: manifestSource || "(未加载)",
      remote: REMOTE_MANIFEST
    }),
    /* 贴一条地址出来，现场核对 CDN 通不通 */
    clip: (dir, key) => clipUrl(manifestCache, dir, key),
    play: (tokens, opts) => playTokens(tokens, opts || {}),
    resume: () => {
      try {
        return ctx ? ctx.resume() : "no ctx";
      } catch (e) {
        return String(e);
      }
    },
    prepare: preparePack,
    prepareCached: prepareFromCache,
    play: playTokens,
    /* 只看这句会怎么播（哪些是音频、哪些是延时多长），不真出声 */
    plan: (tokens, opts = {}) => (tokens || []).map((t) => t === "pause_short" ? { type: "pause", ms: Number.isFinite(opts.pauseMs) ? opts.pauseMs : DEFAULT_PAUSE_MS } : { type: "clip", key: t }),
    stop: stopPlay,
    cache: cachedSummary,
    clear: clearCache
  };
}
export {
  KEYS as K,
  playTokens as a,
  paidSentence as b,
  clearCache as c,
  cachedSummary as d,
  cachedManifestSource as e,
  audioBase as f,
  findVoice as g,
  cashSentence as h,
  isReady as i,
  prepareFromCache as j,
  cachedKeySet as k,
  loadManifest as l,
  moneyToTokens as m,
  numberToTokens as n,
  preparePack as p,
  stopPlay as s,
  textToTokens as t
};
