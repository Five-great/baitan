/**
 * 手机端开发模式
 * ------------------------------------------------------------------
 * 触发：在「我的」页面连续点 6 次品牌页脚的 Logo（6 次点击间隔都不超过 2.5 秒）。
 * 开启后：
 *   - 收银台右下角多一个绿色 DEV 浮动按钮；
 *   - 点开是手机控制台：console.log/warn/error、未捕获异常、Promise 报错都按时间倒序列出来；
 *   - 可以按级别筛、复制全部、清空。
 * 为什么这么做：现场是手机、没有电脑接调试器，出了问题只能靠"能看见报错"这一点信息。
 * 开关存在本机 localStorage，关掉页面还在，方便复现问题后回去翻。
 */
import { ref } from 'vue'

const KEY = 'stall3:dev:on'

function readFlag () {
  try { return localStorage.getItem(KEY) === '1' } catch (e) { return false }
}

export const devMode = ref(readFlag())

export function setDevMode (on) {
  devMode.value = !!on
  try { on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY) } catch (e) {}
  return devMode.value
}

/* ---------- 控制台记录 ---------- */
export const consoleRows = ref([])      // [{ id, at, level, text }] level: log|warn|error|net
const MAX_ROWS = 400
let seq = 0

function safeText (args) {
  try {
    return args.map(a => {
      if (typeof a === 'string') return a
      if (a instanceof Error) return (a.stack || (a.name + ': ' + a.message))
      if (typeof a === 'object') {
        try { return JSON.stringify(a) } catch (e) { return String(a) }
      }
      return String(a)
    }).join(' ')
  } catch (e) { return '(无法显示的内容)' }
}

function push (level, text) {
  const t = String(text || '')
  const cut = t.length > 800 ? t.slice(0, 800) + '…' : t
  consoleRows.value.push({ id: ++seq, at: Date.now(), level, text: cut })
  if (consoleRows.value.length > MAX_ROWS) consoleRows.value.splice(0, consoleRows.value.length - MAX_ROWS)
}

export function clearConsoleRows () { consoleRows.value = [] }

/* ---------- 网络请求记录 ----------
   手机现场看不到 DevTools，这里把 fetch / XHR 的「方法、地址、状态、耗时」记进同一个面板。
   只记地址和结果，不记录请求头/正文（里面有 token、登录信息，不该落到屏幕和复制文本里）。 */
const netSeen = { fetch: false, xhr: false }
function shortUrl (url) {
  const u = String(url || '')
  /* 地址太长时只留域名 + 路径前 80 字，面板不至于被一行 URL 撑爆 */
  return u.length > 140 ? u.slice(0, 90) + '…' + u.slice(-40) : u
}
function msText (ms) { return ms < 1000 ? Math.round(ms) + 'ms' : (ms / 1000).toFixed(1) + 's' }
function pushNet (method, url, status, ms, ok = true) {
  push('net', method + ' ' + shortUrl(url) + ' → ' + (status || '无响应') + ' · ' + msText(ms))
  if (!ok) push('warn', '请求失败：' + method + ' ' + shortUrl(url))
}
function installNetworkCapture () {
  if (netSeen.fetch || typeof window === 'undefined') return
  netSeen.fetch = true
  const rawFetch = window.fetch
  if (typeof rawFetch === 'function') {
    window.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || String(input)
      const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase()
      const t0 = performance.now()
      let p
      try { p = rawFetch.apply(this, arguments) } catch (e) {
        pushNet(method, url, '抛错', performance.now() - t0, false)
        throw e
      }
      return p.then(res => {
        pushNet(method, url, res.status, performance.now() - t0, res.ok)
        return res
      }, err => {
        pushNet(method, url, '失败', performance.now() - t0, false)
        throw err
      })
    }
  }
  const XO = window.XMLHttpRequest && window.XMLHttpRequest.prototype
  if (!XO || netSeen.xhr) return
  netSeen.xhr = true
  const rawOpen = XO.open
  const rawSend = XO.send
  XO.open = function (method, url) {
    this.__devNet = { method: String(method || 'GET').toUpperCase(), url, t0: performance.now() }
    return rawOpen.apply(this, arguments)
  }
  XO.send = function () {
    const info = this.__devNet
    if (info) {
      this.addEventListener('loadend', () => {
        pushNet(info.method, info.url, this.status, performance.now() - info.t0, this.status >= 200 && this.status < 400)
      }, { once: true })
    }
    return rawSend.apply(this, arguments)
  }
}

let installed = false
/** 装上捕获钩子：只装一次，反复调用无副作用 */
export function installConsoleCapture () {
  if (installed || typeof window === 'undefined') return
  installed = true
  const raw = { log: console.log, warn: console.warn, error: console.error, info: console.info }
  ;['log', 'info', 'warn', 'error'].forEach(level => {
    console[level] = function (...args) {
      /* 先照常打到真控制台，手机上接调试器时不受影响 */
      try { raw[level].apply(console, args) } catch (e) {}
      push(level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'log', safeText(args))
    }
  })
  window.addEventListener('error', e => {
    if (e && e.message) push('error', e.message + (e.filename ? '\n' + e.filename + ':' + e.lineno : ''))
  })
  window.addEventListener('unhandledrejection', e => {
    const r = e && e.reason
    push('error', '未处理的 Promise 报错：' + (r && r.stack ? r.stack : safeText([r])))
  })
}

/** 开发者模式的总开关：console + 网络一起装，App.vue 在打开开关时才调用 */
export function installDevTools () {
  installConsoleCapture()
  installNetworkCapture()
}
