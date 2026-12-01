/**
 * 同步编解码的门面（主线程这一侧）
 * --------------------------------------------------------------------------
 * 真实干活的是 ../workers/sync-codec.worker.js（另一条线程）。
 * 这里只做三件事：
 *   1) 懒加载 Worker —— 不用同步功能的人不占这条线程
 *   2) Promise 化：encodePack / decodePack / stringifyAsync / parseAsync
 *   3) 兜底：Worker 被浏览器禁用、脚本加载失败、或跑超时，自动退回主线程同步实现
 *      （宁可卡一下也不能让同步直接坏掉）
 *
 * 调用方拿到的是 Promise，所以要把 await 加上；这一点在 temp-auto / MeView 已经一并改了。
 */

/* 单次任务上限：大包（几十万行）压缩本来就要几秒，8 秒会误杀；真的卡死靠主线程兜底 */
const TIMEOUT_MS = 20000
/* 线程启动握手：模块 Worker 要先下载脚本再拉起，1.5 秒在慢机/弱网下必然误判，改 4 秒 */
const HANDSHAKE_MS = 4000
/* 同一次会话里允许拉起失败几次；超过就判定这台浏览器不支持 Worker，后面全走主线程 */
const MAX_BOOT_FAILS = 2

let worker = null
let workerBroken = false
let readyPromise = null
let bootFails = 0
let seq = 0
let lastError = ''
const pending = new Map()

/* 【静态导入】-原来这里是 await import('lz-string')，构建后会切出一个独立分片
   lz-string-<hash>.js。站点一更新，旧页面/旧缓存的 JS 还指着上一个 hash，
   就报 "Failed to fetch dynamically imported module"——包刚好是压缩过的就整包解不开。
   lz-string 压缩后只有十几 KB，直接进主包最稳，也少一次网络往返。 */
import LZString from 'lz-string'

/** 兜底用的同步实现（与 Worker 里完全一致的规则） */
let syncLib = LZString
async function syncLibs () {
  return syncLib
}

function decodeTextSync (LZString, raw) {
  let t = String(raw || '').replace(/^\uFEFF/, '').trim()
  if (!t) throw new Error('内容是空的')
  if (/^PACK1:/i.test(t)) {
    const plain = LZString.decompressFromBase64(t.slice(6).replace(/\s+/g, ''))
    if (!plain) throw new Error('压缩包不完整（可能被截断了）')
    return JSON.parse(plain)
  }
  try { return JSON.parse(t) } catch (e) {}
  const a = t.indexOf('{')
  const b = t.lastIndexOf('}')
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1))
  throw new Error('数据包格式不对')
}

/** 只在第一次失败时打一条日志：现场排查"线程到底有没有起来"，看控制台这一句就够了 */
let warned = false
function warnOnce (reason) {
  if (warned) return
  warned = true
  try { console.warn('[同步线程] ' + reason + '，本次改用主线程（功能不受影响，下次会再试）') } catch (e) {}
}

/** 停掉当前线程；默认算一次启动失败，下一次调用会重新拉起（最多 2 次后才永久退回主线程） */
function dropWorker (reason, { countFail = true } = {}) {
  lastError = String(reason || '')
  warnOnce(lastError)
  if (countFail) bootFails += 1
  if (bootFails >= MAX_BOOT_FAILS) workerBroken = true
  for (const [, p] of pending) p.reject(new Error(lastError || '同步线程不可用'))
  pending.clear()
  try { if (worker) worker.terminate() } catch (e) {}
  worker = null
  readyPromise = null
}

/** 拉起线程并等握手；失败自动重来一次，仍失败才标记不可用 */
function bootWorker () {
  if (worker && readyPromise) return readyPromise
  if (workerBroken) return Promise.resolve(null)
  if (typeof Worker === 'undefined') { workerBroken = true; return Promise.resolve(null) }

  let w = null
  try {
    w = new Worker(new URL('../workers/sync-codec.worker.js', import.meta.url), { type: 'module' })
  } catch (e) {
    dropWorker('同步线程创建失败：' + (e && e.message ? e.message : e))
    return workerBroken ? Promise.resolve(null) : bootWorker()
  }
  worker = w

  readyPromise = new Promise((resolve) => {
    let settled = false
    const finish = (ok, why) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { w.removeEventListener('message', onMsg) } catch (e) {}
      if (ok) {
        bootFails = 0
        resolve(w)
      } else {
        /* 这次失败不算永久：下一次调用会重新 new 一个 Worker 再试 */
        try { w.terminate() } catch (e) {}
        if (worker === w) { worker = null; readyPromise = null }
        dropWorker(why || '握手失败')
        resolve(null)
      }
    }
    const onMsg = (e) => {
      const msg = e.data || {}
      if (msg && msg.pong) finish(true)
    }
    const timer = setTimeout(() => finish(false, '握手超时（脚本没跑起来或被拦截）'), HANDSHAKE_MS)
    /* 运行期报错也走这里：pending 全部拒绝，调用方各自退回主线程 */
    w.onerror = (e) => {
      const why = (e && e.message) ? e.message : '同步线程运行报错'
      /* 已经握手成功后再崩：这里要拒掉所有在途任务，调用方才能各自退回主线程 */
      if (settled) { try { w.terminate() } catch (err) {} ; dropWorker(why) }
      else finish(false, why)
    }
    w.onmessageerror = () => {
      if (settled) { try { w.terminate() } catch (err) {} ; dropWorker('同步线程消息解析失败') }
      else finish(false, '同步线程消息解析失败')
    }
    w.onmessage = (e) => {
      const msg = e.data || {}
      const p = pending.get(msg.id)
      if (!p) return
      pending.delete(msg.id)
      clearTimeout(p.timer)
      if (msg.error) p.reject(new Error(msg.error))
      else p.resolve(msg.result)
    }
    /* 先挂监听再发 ping：慢机上有时候 pong 回得比 addEventListener 还快，先发会白等 4 秒 */
    try { w.addEventListener('message', onMsg) } catch (e) {}
    try { w.postMessage({ id: -1, op: 'ping' }) } catch (e) { finish(false, '同步线程发送失败') }
  })
  return readyPromise
}

function isCloneError (e) {
  return !!(e && (e.name === 'DataCloneError' || String(e.message || '').indexOf('could not be cloned') >= 0 || String(e.message || '').indexOf('clone') >= 0 && e.name === 'DOMException'))
}

/** 只发一个「已经序列化好的文本」给线程压缩；用于对象里带 Vue 响应式代理、不能直接 structured clone 的情况 */
function encodeTextInWorker (json) {
  return bootWorker().then((w) => {
    if (!w) return null
    const id = ++seq
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); dropWorker('同步线程超时（encodeText）'); reject(new Error('同步线程超时')) }, TIMEOUT_MS)
      pending.set(id, { resolve, reject, timer })
      try { w.postMessage({ id, op: 'encodeText', payload: json }) } catch (e) {
        clearTimeout(timer); pending.delete(id)
        if (!isCloneError(e)) dropWorker('同步线程发送失败：' + (e && e.message ? e.message : e))
        reject(e)
      }
    })
  })
}

/** 发一个任务；线程起不来时返回 null，调用方自己退回同步实现 */
function callWorker (op, payload) {
  return bootWorker().then((w) => {
    if (!w) return null
    const id = ++seq
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id)
        dropWorker('同步线程超时（' + op + '）')
        reject(new Error('同步线程超时'))
      }, TIMEOUT_MS)
      pending.set(id, { resolve, reject, timer })
      try { w.postMessage({ id, op, payload }) } catch (e) {
        clearTimeout(timer)
        pending.delete(id)
        /* 【关键】对象里有 Vue 响应式代理 / 函数时 structured clone 会抛 DataCloneError：
           这不是线程坏了，杀掉它会让"偶尔成功一次、之后全走主线程"。只拒绝本次，线程保留。 */
        if (!isCloneError(e)) dropWorker('同步线程发送失败：' + (e && e.message ? e.message : e))
        reject(e)
      }
    })
  })
}

export function codecMode () {
  if (worker) return 'worker'
  if (workerBroken) return 'main'
  return bootFails ? 'worker-retry' : 'worker-idle'
}

/** 最近一次线程失败原因（自检面板/控制台用，能看到到底是握手超时还是发送失败） */
export function codecLastError () { return lastError }

/** 手动重试线程：把"永久退回主线程"的判定清掉，下次调用重新拉起 */
export function codecRetryWorker () {
  workerBroken = false
  bootFails = 0
  warned = false
  lastError = ''
  return true
}

/** 打包：对象 → 'PACK1:...' 文本
 *  【必须】先在主线程 JSON.stringify，再只把「文本」丢给 Worker 压缩。
 *  不能把包对象直接 postMessage 给 Worker：包里是 Vue 的响应式代理，
 *  有的手机 WebView 不抛 DataCloneError，而是把代理元素悄悄克隆成 null，
 *  结果整包只剩条目数、没有数据体（店主收到就会「导入成功 0 条」）。
 *  文本已经是纯字符串，任何浏览器克隆都不会变。 */
export async function encodePack (pack) {
  const json = JSON.stringify(pack)
  let packed = ''
  try {
    packed = await encodeTextInWorker(json)
  } catch (e) { /* 线程不可用：主线程压缩 */ }
  if (!packed) {
    const LZ = await syncLibs()
    packed = 'PACK1:' + LZ.compressToBase64(json)
  }
  /* 【体积】压缩不一定更小：小包 / 已经压得很紧的文本，LZ + Base64 反而会变大（Base64 本身 +33%）。
     只有压缩结果确实更短才用 PACK1；否则直接传原始 JSON（decodePack 本来就支持纯 JSON）。
     注意比的是 UTF-8 字节，不是字符串 length：
     中文 1 个字符在 JSON 里占 3 字节，在 Base64 里 1 个字符只占 1 字节；
     用 length 比会把「中文 JSON」算小，明明压缩后上传更小却误选原包。
     这样既保留大包的压缩收益，又不会为了「压缩」把几 KB 的小包撑大。 */
  const bytes = text => {
    try { return new TextEncoder().encode(text).length } catch (e) { return text.length }
  }
  return bytes(packed) < bytes(json) ? packed : json
}

/** 解包：文本 → 对象（解压 + JSON.parse，都在 Worker 里做） */
export async function decodePack (text) {
  const job = callWorker('decode', text)
  if (job) {
    try {
      const out = await job
      if (out !== null && out !== undefined) return out
    } catch (e) { /* 落到下面同步兜底 */ }
  }
  const LZ = await syncLibs()
  return decodeTextSync(LZ, text)
}

/** 纯 JSON 序列化（导出 .json 文件用）
 *  和 encodePack 同理：不能在主线程把响应式对象交给 Worker 克隆，
 *  否则部分手机 WebView 会把数组元素变成 null。直接在主线程 stringify。 */
export async function stringifyAsync (obj) {
  return JSON.stringify(obj)
}

/** 自检：跑一遍打包 + 解包，直接给结果（不用自己写 await / 看 pending 的 Promise）
 *  用法：await $codec.test()  →  { mode:'worker', ok:true, encodeMs, decodeMs, bytes } */
export async function codecSelfTest () {
  const sample = {
    kind: 'store',
    pad: Array.from({ length: 300 }, (_, i) => ({
      id: 'o' + i,
      qty: (i % 5) + 1,
      items: Array.from({ length: 6 }, (_, j) => ({ p: 'p' + j, name: '商品' + j }))
    }))
  }
  const t0 = performance.now()
  const text = await encodePack(sample)
  const encodeMs = Math.round(performance.now() - t0)
  const t1 = performance.now()
  const back = await decodePack(text)
  const decodeMs = Math.round(performance.now() - t1)
  return {
    mode: codecMode(),
    ok: !!(back && back.pad && back.pad.length === 300),
    encodeMs,
    decodeMs,
    bytes: text.length
  }
}
