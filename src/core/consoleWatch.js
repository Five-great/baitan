/**
 * 控制台错误收集：把「浏览器控制台里的报错」搬一份到页面里
 * --------------------------------------------------------------------------
 * 为什么要有：手机上根本打不开控制台，出了问题只能看到「一直转圈」。
 * 这里挂三个口子 —— window.onerror、unhandledrejection、console.error ——
 * 收到的每条都留在内存里，页面右下角出现一个小红点，点开就是可复制的错误清单。
 * 只留最近 30 条，避免自己变成一个内存泄漏源。
 */
import { reactive } from 'vue'

export const errBox = reactive({ list: [], count: 0, seen: 0 })

let installed = false
const MAX = 30

function fmtArg (a) {
  if (a == null) return String(a)
  if (typeof a === 'string') return a
  if (a instanceof Error) return a.stack || (a.name + ': ' + a.message)
  if (typeof a === 'object') {
    try { return JSON.stringify(a).slice(0, 400) } catch (e) { return Object.prototype.toString.call(a) }
  }
  return String(a)
}

export function pushError (kind, text, extra) {
  const t = String(text || '').slice(0, 900)
  if (!t) return
  /* 同一条错误连续冒出来（比如渲染循环里）只留一条，避免刷屏 */
  if (errBox.list.length && errBox.list[0].text === t) return
  errBox.list.unshift({ kind, text: t, at: Date.now(), extra: extra || '' })
  if (errBox.list.length > MAX) errBox.list.length = MAX
  errBox.count++
}

export function clearErrors () { errBox.list = []; errBox.count = 0 }

export function installConsoleWatch () {
  if (installed || typeof window === 'undefined') return
  installed = true

  window.addEventListener('error', e => {
    /* 图片加载失败也走这里（target 是 img），这类不值当打扰用户，只记资源类 */
    const target = e.target
    if (target && target !== window && (target.tagName === 'IMG' || target.tagName === 'SCRIPT' || target.tagName === 'LINK')) {
      pushError('resource', (target.tagName || '') + ' 加载失败：' + (target.src || target.href || ''))
      return
    }
    pushError('error', (e.message || '未知错误') + (e.filename ? ' @ ' + String(e.filename).split('/').pop() + ':' + e.lineno : ''))
  }, true)

  window.addEventListener('unhandledrejection', e => {
    const r = e.reason
    pushError('promise', fmtArg(r))
  })

  const rawError = console.error.bind(console)
  console.error = (...args) => {
    try { pushError('console', args.map(fmtArg).join(' ')) } catch (e) {}
    rawError(...args)
  }
}

/** 复制用：整段文本，带时间 */
export function errorsAsText () {
  return errBox.list.map(x => {
    const d = new Date(x.at)
    const pad = n => String(n).padStart(2, '0')
    return '[' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + '] ' + x.kind + ' · ' + x.text
  }).join('\n')
}
