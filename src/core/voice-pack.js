/**
 * 拼接语音包：清单 / 按需下载 / 缓存 / 队列播放
 * --------------------------------------------------------------------------
 * 与「系统语音（speechSynthesis）」并存，二选一。这套的价值是方言和固定音色：
 * 音频按词切成 mp3，金额拆成词条后依次播放，中间靠音频自带的 pause_short 断开。
 *
 * 三条设计原则：
 *   1) 只下用户选中的那一套（一种方言 + 一个音色 ≈ 250KB），不预取别的语言；
 *   2) 下载过的永久缓存在 IndexedDB，下次启动几十毫秒就绪；版本号 v 变了自动重下；
 *   3) 任何一步失败都只是「这一句改由系统语音读」，不阻断收款。
 *
 * 目录与索引见线上 manifest（https://assets.fivecc.cn/83/audio/manifest.json），
 * 音频不再跟着站点发；站点里的 public/audio/manifest.json 只是同内容的兜底镜像。
 */

/* ---------------- 基础 ---------------- */

/**
 * 【线上语音包】-音频统一放 CDN，App 只认地址，不打包 mp3：
 *   清单：REMOTE_MANIFEST
 *   音频：清单里的 baseUrl（形如 assets.fivecc.cn/83/audio/），这里只补协议
 * 想临时改用站点自带音频，把 REMOTE_MANIFEST 置空即可，会自动退回 ./audio/。
 */
const REMOTE_MANIFEST = 'https://assets.fivecc.cn/83/audio/manifest.json'
const REMOTE_AUDIO_BASE = 'https://assets.fivecc.cn/83/audio/'

const DB_NAME = 'stall3-voice'
const DB_STORE = 'packs'
const DEFAULT_GAP_MS = 45
/* 停顿：不走音频，直接延时。默认 380ms —— 比句子中间的词间隙（45ms）明显，
   又不会让「应收…／收到…／找零…」三段听起来像三单 */
const DEFAULT_PAUSE_MS = 380
const FETCH_CONCURRENCY = 4

let manifestCache = null
let manifestPromise = null
/* 清单从哪儿读到的（线上 / 站点本地），调试面板会显示 */
let manifestSource = ''

/** 站点自带 audio/ 目录的地址：根页是 ./audio/，home/ 子页是 ../audio/ */
export function localAudioBase () {
  try {
    const p = location.pathname.replace(/[^/]*$/, '')   /* 当前目录 */
    const depth = p.split('/').filter(Boolean).length
    return '../'.repeat(depth) + 'audio/'
  } catch (e) { return 'audio/' }
}

/**
 * 把清单里的 baseUrl 规范化成可直接拼文件名的绝对地址。三种写法都认：
 *   https://cdn.example.com/x/      → 原样（补斜杠）
 *   assets.fivecc.cn/83/audio/      → 补 https://（线上清单就是这么写的）
 *   ./audio/ 或 audio/              → 相对当前页面解析（站点自带音频时用）
 */
export function normalizeBaseUrl (raw, fallback) {
  const s = String(raw == null ? '' : raw).trim()
  if (!s) return fallback
  if (/^https?:\/\//i.test(s)) return s.replace(/\/+$/, '') + '/'
  if (/^\/\//.test(s)) return ('https:' + s).replace(/\/+$/, '') + '/'
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(s)) return ('https://' + s).replace(/\/+$/, '') + '/'
  try { return new URL(s, location.href).href.replace(/\/+$/, '') + '/' } catch (e) { return fallback }
}

/** 真正用来拼 mp3 地址的 base：清单里写了就以清单为准 */
export function audioBase (manifest) {
  const m = manifest || manifestCache
  if (m && m.baseUrl) return normalizeBaseUrl(m.baseUrl, REMOTE_AUDIO_BASE || localAudioBase())
  return REMOTE_AUDIO_BASE || localAudioBase()
}

/** 音频文件地址：base + 语言/音色 目录 + 词条.mp3 */
export function clipUrl (manifest, dir, key) {
  return audioBase(manifest) + String(dir || '').replace(/^\/+/, '') + '/' + key + '.mp3'
}

export async function loadManifest (force = false) {
  if (manifestCache && !force) return manifestCache
  if (manifestPromise && !force) return manifestPromise
  manifestPromise = (async () => {
    /* 先线上，线上不通再读站点自带的镜像清单：任一可用就不会整块播报哑掉 */
    const candidates = []
    if (REMOTE_MANIFEST) candidates.push({ url: REMOTE_MANIFEST, from: 'remote' })
    candidates.push({ url: localAudioBase() + 'manifest.json', from: 'local' })
    let lastErr = null
    for (const c of candidates) {
      try {
        const res = await fetch(c.url, { cache: 'no-cache', mode: 'cors' })
        if (!res.ok) throw new Error('语音包清单读取失败 ' + res.status)
        const json = await res.json()
        manifestCache = json
        manifestSource = c.from
        return json
      } catch (e) { lastErr = e }
    }
    throw lastErr || new Error('语音包清单读取失败')
  })()
  try {
    return await manifestPromise
  } finally {
    manifestPromise = null
  }
}

export function cachedManifest () { return manifestCache }
export function cachedManifestSource () { return manifestSource }

/** 按 id 找语言 / 音色 */
export function findLang (manifest, langId) {
  return (manifest && manifest.languages || []).find(l => l.id === langId) || null
}
export function findVoice (manifest, langId, voiceId) {
  const l = findLang(manifest, langId)
  return l ? (l.voices || []).find(v => v.id === voiceId) || null : null
}

/**
 * 把「用户设置里存的 id」解析成真实要用的那套：
 * 没设置、或者设置的那套被删了，就退回清单里的第一套（默认语言 → 第一个音色）。
 */
export function resolveTarget (manifest, langId, voiceId) {
  const langs = (manifest && manifest.languages) || []
  if (!langs.length) return null
  const l = (langId && findLang(manifest, langId)) || langs[0]
  const vs = l.voices || []
  if (!vs.length) return null
  const v = (voiceId && vs.find(x => x.id === voiceId)) || vs[0]
  return { lang: l, voice: v }
}

/* ---------------- IndexedDB ---------------- */

let dbPromise = null
function openDB () {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('这台设备不支持本地缓存'))
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error || new Error('缓存打不开'))
  })
  return dbPromise
}

async function idbGet (key) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readonly')
    const r = tx.objectStore(DB_STORE).get(key)
    r.onsuccess = () => resolve(r.result || null)
    r.onerror = () => reject(r.error)
  })
}
async function idbPut (key, val) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite')
    tx.objectStore(DB_STORE).put(val, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}
async function idbDel (key) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite')
    tx.objectStore(DB_STORE).delete(key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}
async function idbAllKeys () {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readonly')
    const r = tx.objectStore(DB_STORE).getAllKeys()
    r.onsuccess = () => resolve(r.result || [])
    r.onerror = () => reject(r.error)
  })
}

const packKey = (lang, voice, v) => `${lang}/${voice}/${v}`

/* ---------------- AudioContext ---------------- */

let ctx = null
/** 浏览器要求用户先有交互才能出声；结账按钮本身就是交互，这里只负责复用 */
function ensureCtx () {
  if (ctx) return ctx
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) throw new Error('这台设备不支持网页音频')
  ctx = new AC()
  return ctx
}

/* 已解码的音频：key lang/voice/v → Map<词条, AudioBuffer> */
const decoded = new Map()

/**
 * 准备一套语音包：命中缓存直接解码，没有就下载。
 * @param {(p:{done:number,total:number,phase:string})=>void} onProgress
 * @returns {Promise<{ok:boolean, missing:string[], bytes:number, fromCache:boolean, reason?:string}>}
 */
export async function preparePack (langId, voiceId, onProgress) {
  const report = (done, total, phase) => { try { onProgress && onProgress({ done, total, phase }) } catch (e) {} }
  let manifest
  try {
    manifest = await loadManifest()
  } catch (e) {
    return { ok: false, missing: [], bytes: 0, fromCache: false, reason: '清单读取失败' }
  }
  const target = resolveTarget(manifest, langId, voiceId)
  if (!target) return { ok: false, missing: [], bytes: 0, fromCache: false, reason: '清单里还没有语音包' }
  const meta = target.voice
  langId = target.lang.id
  voiceId = meta.id

  /* pause_short 走延时、不下载音频；清单里就算带了也跳过 */
  const keys = (manifest.keys || []).filter(k => k !== 'pause_short' && !(meta.missing || []).includes(k))
  const key = packKey(langId, voiceId, meta.v)
  const memKey = key

  if (decoded.has(memKey)) {
    report(keys.length, keys.length, 'ready')
    return { ok: true, missing: meta.missing || [], bytes: meta.bytes || 0, fromCache: true }
  }

  /* ① 先看本地缓存 */
  let bufs = null
  let fromCache = false
  try {
    const hit = await idbGet(key)
    if (hit && hit.bufs) { bufs = hit.bufs; fromCache = true }
  } catch (e) { /* 缓存不可用时静默走下载 */ }

  /* ② 没缓存就下载（并发 4） */
  if (!bufs) {
    bufs = {}
    let done = 0
    const queue = keys.slice()
    let failed = 0
    report(0, keys.length, 'download')
    async function worker () {
      while (queue.length) {
        const k = queue.shift()
        /* 先按清单的 base（线上 CDN）取，取不到再试站点自带的同名文件：
           换过一次音频源、或者某个词在 CDN 上漏了，也不会整句播报断掉 */
        const localUrl = localAudioBase() + meta.dir + '/' + k + '.mp3'
        const urls = [clipUrl(manifest, meta.dir, k)]
        if (localUrl !== urls[0]) urls.push(localUrl)
        let got = false
        for (const url of urls) {
          if (got) break
          try {
            const res = await fetch(url, { cache: 'force-cache', mode: 'cors' })
            if (!res.ok) throw new Error(String(res.status))
            bufs[k] = await res.arrayBuffer()
            got = true
          } catch (e) { /* 换下一个地址 */ }
        }
        if (!got) failed++
        done++
        report(done, keys.length, 'download')
      }
    }
    await Promise.all(Array.from({ length: Math.min(FETCH_CONCURRENCY, keys.length) }, worker))
    if (!Object.keys(bufs).length) {
      return { ok: false, missing: meta.missing || [], bytes: 0, fromCache: false, reason: '音频下载失败' }
    }
    if (failed) {
      /* 缺几个也能用：只记下来，播放时跳过 */
      console.warn(`[voice] ${langId}/${voiceId} 有 ${failed} 个音频下载失败`)
    }
    try { await idbPut(key, { bufs, savedAt: Date.now(), v: meta.v, dir: meta.dir, base: audioBase(manifest) }) } catch (e) {}
  }

  /* ③ 解码（一次会话只做一次） */
  report(0, keys.length, 'decode')
  const c = ensureCtx()
  const map = new Map()
  let i = 0
  for (const [k, arr] of Object.entries(bufs)) {
    try {
      /* decodeAudioData 会转移 ArrayBuffer，传副本以免缓存里的数据被吃掉 */
      const copy = arr.slice(0)
      const audioBuf = await new Promise((resolve, reject) => {
        const p = c.decodeAudioData(copy, resolve, reject)
        if (p && p.then) p.then(resolve, reject)
      })
      map.set(k, audioBuf)
    } catch (e) {
      /* 单个坏文件不影响其他词 */
    }
    i++
    report(i, Object.keys(bufs).length, 'decode')
  }
  decoded.set(memKey, map)
  const missing = keys.filter(k => !map.has(k))
  report(keys.length, keys.length, 'ready')
  return { ok: map.size > 0, missing, bytes: meta.bytes || 0, fromCache }
}

/* 同一套包只准备一次：连续两单同时触发时，第二单等第一单的结果 */
const inflight = new Map()

/**
 * 只有「本地已经下载过」才准备，不联网下载。
 * 用途：刷新页面后内存是空的，收银台第一次播报前靠这个把缓存里的包解码回来，
 * 不用让用户为了出声再进设置页点一次「载入」。
 */
export async function prepareFromCache (langId, voiceId) {
  let manifest
  try { manifest = await loadManifest() } catch (e) { return false }
  const target = resolveTarget(manifest, langId, voiceId)
  if (!target) return false
  const lid = target.lang.id
  const vid = target.voice.id
  const key = packKey(lid, vid, target.voice.v)
  if (decoded.has(key)) return true
  try {
    const hit = await idbGet(key)
    if (!hit) return false
  } catch (e) { return false }
  const tag = lid + '/' + vid
  if (!inflight.has(tag)) {
    inflight.set(tag, preparePack(lid, vid).finally(() => inflight.delete(tag)))
  }
  const r = await inflight.get(tag)
  return !!(r && r.ok)
}

/** 这套是不是已经在内存里就绪 */
export function isReady (langId, voiceId) {
  const m = manifestCache
  const meta = m ? findVoice(m, langId, voiceId) : null
  if (!meta) return false
  return decoded.has(packKey(langId, voiceId, meta.v))
}

/** 已经落盘的包（刷新页面后内存是空的，靠这个显示「已缓存」，点一下就秒开） */
export async function cachedKeySet () {
  try {
    const keys = await idbAllKeys()
    return new Set(keys)
  } catch (e) { return new Set() }
}

/** 已下载的包占用多少（设置页显示用） */
export async function cachedSummary () {
  try {
    const keys = await idbAllKeys()
    let bytes = 0
    for (const k of keys) {
      const rec = await idbGet(k)
      if (rec && rec.bufs) {
        for (const arr of Object.values(rec.bufs)) bytes += (arr.byteLength || 0)
      }
    }
    return { packs: keys.length, bytes }
  } catch (e) { return { packs: 0, bytes: 0 } }
}

/** 清掉所有已下载的语音包（保留设置） */
export async function clearCache () {
  try {
    const keys = await idbAllKeys()
    for (const k of keys) await idbDel(k)
    decoded.clear()
    return true
  } catch (e) { return false }
}

/* ---------------- 播放 ---------------- */

let playing = null      /* { src, cancel } */
let lastPlayAt = 0
let lastSig = ''

/** 立刻停掉正在播的（新单来了就打断旧单，避免两单叠着念） */
export function stopPlay () {
  if (playing && playing.cancel) playing.cancel()
  playing = null
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

/** 峰值归一化：不同词条响度不一致时，拼起来才不会忽大忽小 */
function peakGain (buf) {
  try {
    const ch = buf.getChannelData(0)
    let peak = 0
    /* 抽样即可，31 个片段不必逐个全扫 */
    for (let i = 0; i < ch.length; i += 8) {
      const v = Math.abs(ch[i])
      if (v > peak) peak = v
    }
    if (peak < 0.02) return 1
    return Math.min(3, 0.85 / peak)
  } catch (e) { return 1 }
}

function playBuffer (buf, gainVal) {
  return new Promise((resolve, reject) => {
    const c = ensureCtx()
    const src = c.createBufferSource()
    src.buffer = buf
    const g = c.createGain()
    g.gain.value = gainVal
    src.connect(g)
    g.connect(c.destination)
    let settled = false
    let timer = null
    const finish = (ok) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      try { src.disconnect(); g.disconnect() } catch (e) {}
      ok ? resolve() : reject(new Error('cancelled'))
    }
    const cancel = () => { try { src.stop() } catch (e) {} finish(false) }
    src.onended = () => finish(true)
    /* 【兜底】音频上下文被挂起、或某些机型 onended 不回调时，按片段时长+0.9s 强行放行，
       否则整条播报队列会卡在第一个词上，后面的话就永远不念了 */
    const guardMs = Math.max(400, (buf.duration || 0) * 1000 + 900)
    timer = setTimeout(() => finish(true), guardMs)
    playing = { src, cancel }
    try { src.start(0) } catch (e) { cancel() }
  })
}

/**
 * 播放一串词条
 * @param {string[]} tokens 词条 key 序列（见 money-speech.js）
 * @param {{lang?:string, voice?:string, gapMs?:number}} opts
 * @returns {Promise<boolean>} true=播完，false=没播成（调用方去降级系统语音）
 */
export async function playTokens (tokens, opts = {}) {
  if (!Array.isArray(tokens) || !tokens.length) return false
  const manifest = manifestCache || await loadManifest().catch(() => null)
  if (!manifest) return false
  const target = resolveTarget(manifest, opts.lang, opts.voice)
  if (!target) return false
  const langId = target.lang.id
  const voiceId = target.voice.id
  const meta = target.voice

  const memKey = packKey(langId, voiceId, meta.v)
  let map = decoded.get(memKey)
  if (!map) {
    const r = await preparePack(langId, voiceId)
    if (!r.ok) return false
    map = decoded.get(memKey)
    if (!map) return false
  }

  /* 同一句话 1.2 秒内重复点不重复播（手指连点/结算页抖动） */
  const sig = tokens.join('|')
  const now = Date.now()
  if (sig === lastSig && now - lastPlayAt < 1200) return true
  lastSig = sig
  lastPlayAt = now

  try {
    const c = ensureCtx()
    /* 不 await：某些机型 resume() 会在策略不允许时一直挂着，await 会把整句播报卡死。
       音量通道本身会在手势后自动恢复，这里只是尽力推一把。 */
    if (c.state === 'suspended') { const p = c.resume(); if (p && p.catch) p.catch(() => {}) }
  } catch (e) { /* 忽略，继续尝试播放 */ }

  stopPlay()
  const gap = Number.isFinite(opts.gapMs) ? Math.max(0, Math.min(300, opts.gapMs)) : DEFAULT_GAP_MS
  const pauseMs = Number.isFinite(opts.pauseMs) ? Math.max(60, Math.min(2000, opts.pauseMs)) : DEFAULT_PAUSE_MS
  let playedAny = false
  let cancelled = false
  for (const t of tokens) {
    /* 停顿标记：不查音频，直接等。这样音频包里不用带 pause_short.mp3，
       不同音色之间节奏也统一，随时能在设置里调 */
    if (t === 'pause_short') {
      await sleep(pauseMs)
      continue
    }
    const buf = map.get(t)
    if (!buf) continue          /* 缺词直接跳过，不整句哑掉 */
    try {
      await playBuffer(buf, peakGain(buf))
      playedAny = true
    } catch (e) {
      if (String(e && e.message) === 'cancelled') { cancelled = true; break }
    }
    if (gap) await sleep(gap)
  }
  playing = null
  if (cancelled) return false
  return playedAny
}

/** 试听：直接用词条拼一句 */
export async function tryListen (langId, voiceId, tokens, gapMs) {
  return playTokens(tokens, { lang: langId, voice: voiceId, gapMs })
}

/* 调试入口（和 scanner 的 window.stallScan 一个路子）：
   控制台可看上下文状态 / 已解码的包 / 缓存占用，方便现场排查「为什么不出声」 */
if (typeof window !== 'undefined') {
  window.voicePack = {
    manifest: () => manifestCache,
    load: (force) => loadManifest(!!force),
    source: () => manifestSource,
    state: () => ({
      ctx: ctx ? ctx.state : 'none',
      decoded: [...decoded.keys()],
      playing: !!playing,
      base: audioBase(),
      manifestFrom: manifestSource || '(未加载)',
      remote: REMOTE_MANIFEST || '(未配置，走站点 audio/)'
    }),
    /* 贴一条地址出来，现场核对 CDN 通不通 */
    clip: (dir, key) => clipUrl(manifestCache, dir, key),
    play: (tokens, opts) => playTokens(tokens, opts || {}),
    resume: () => { try { return ctx ? ctx.resume() : 'no ctx' } catch (e) { return String(e) } },
    prepare: preparePack,
    prepareCached: prepareFromCache,
    play: playTokens,
    /* 只看这句会怎么播（哪些是音频、哪些是延时多长），不真出声 */
    plan: (tokens, opts = {}) => (tokens || []).map(t => t === 'pause_short'
      ? { type: 'pause', ms: Number.isFinite(opts.pauseMs) ? opts.pauseMs : DEFAULT_PAUSE_MS }
      : { type: 'clip', key: t }),
    stop: stopPlay,
    cache: cachedSummary,
    clear: clearCache
  }
}

export default {
  audioBase, localAudioBase, normalizeBaseUrl, clipUrl, loadManifest, cachedManifest, cachedManifestSource,
  findLang, findVoice,
  preparePack, prepareFromCache, isReady, cachedKeySet, cachedSummary, clearCache,
  playTokens, tryListen, stopPlay
}
