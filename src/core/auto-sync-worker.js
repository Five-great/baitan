/**
 * 自动同步 Worker 的门面（主线程这一侧）
 * --------------------------------------------------------------------------
 * 统一封装：起线程、握手、超时、失败退回主线程。
 * 返回 null 表示「线程不可用」，调用方走原来的主线程逻辑，功能不受影响。
 */
const HANDSHAKE_MS = 4000
const JOB_MS = 90000
let worker = null
let readyPromise = null
let broken = false
let seq = 0
let lastError = ''
const pending = new Map()

function drop (reason) {
  lastError = String(reason || '')
  try { console.warn('[同步Worker] ' + lastError + '，本次退回主线程') } catch (e) {}
  for (const [, p] of pending) p.reject(new Error(lastError || '同步 Worker 不可用'))
  pending.clear()
  try { if (worker) worker.terminate() } catch (e) {}
  worker = null
  readyPromise = null
  broken = true
}

function boot () {
  if (worker && readyPromise) return readyPromise
  if (broken) return Promise.resolve(null)
  if (typeof Worker === 'undefined') { broken = true; return Promise.resolve(null) }
  let w
  try {
    w = new Worker(new URL('../workers/auto-sync.worker.js', import.meta.url), { type: 'module' })
  } catch (e) {
    drop('创建失败：' + ((e && e.message) || e))
    return Promise.resolve(null)
  }
  worker = w
  readyPromise = new Promise(resolve => {
    let settled = false
    const done = ok => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (!ok) { drop('握手超时'); resolve(null); return }
      resolve(w)
    }
    const onMsg = e => {
      const m = e.data || {}
      if (m && m.pong) done(true)
    }
    const timer = setTimeout(() => done(false), HANDSHAKE_MS)
    w.onerror = e => { if (!settled) done(false); else drop((e && e.message) || '运行报错') }
    w.onmessageerror = () => drop('消息解析失败')
    w.onmessage = e => {
      const m = e.data || {}
      const p = pending.get(m.id)
      if (!p) return
      pending.delete(m.id)
      clearTimeout(p.timer)
      if (m.error) p.reject(new Error(m.error))
      else p.resolve(m.result)
    }
    try { w.addEventListener('message', onMsg) } catch (e) {}
    try { w.postMessage({ id: -1, op: 'ping' }) } catch (e) { done(false) }
  })
  return readyPromise
}

function call (op, payload) {
  return boot().then(w => {
    if (!w) return null
    const id = ++seq
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id)
        drop('任务超时（' + op + '）')
        reject(new Error('同步 Worker 超时'))
      }, JOB_MS)
      pending.set(id, { resolve, reject, timer })
      try { w.postMessage({ id, op, payload }) } catch (e) {
        clearTimeout(timer)
        pending.delete(id)
        reject(e)
      }
    })
  }).catch(() => null)
}

export function autoWorkerMode () {
  if (worker) return 'worker'
  if (broken) return 'main'
  return 'idle'
}
export function autoWorkerLastError () { return lastError }

export async function autoExtractAndUpload (payload) { return await call('extractAndUpload', payload) }
export async function autoFetchPack (payload) { return await call('fetchPack', payload) }
export async function autoMergePlan (payload) { return await call('mergePlan', payload) }
export async function autoUploadText (payload) { return await call('uploadText', payload) }
