/**
 * 分片加载失败的兜底
 * --------------------------------------------------------------------------
 * 场景：站点更新后，文件名带 hash 的分片（xxx-<hash>.js）全换了新名字，
 * 但用户手机上还开着/缓存着更新前的 index.html 或旧的主 JS，
 * 于是动态 import 旧 hash 直接 404：
 *   Failed to fetch dynamically imported module: https://…/assets/lz-string-Xd39dujj.js
 * 表现是「同步/扫码这些功能点了没反应」，用户完全不知道为什么。
 *
 * 处理：
 *   1) 认得出这类报错（Chrome / Safari / 微信内核的几种文案）；
 *   2) 自动整页刷新一次，把 HTML 和分片重新对齐到同一版本；
 *   3) 用 sessionStorage 记账，30 秒内只刷一次，避免「刷新也失败」时进死循环；
 *   4) 第二次还失败就弹一句人话提示，让用户手动刷新或检查网络。
 *
 * 只在应用入口装一次，不做任何数据操作，纯恢复体验。
 */
const KEY = 'stall3:chunk-reload-at'
const COOLDOWN = 30 * 1000

function isChunkError (msg) {
  const t = String(msg || '')
  if (!t) return false
  return (
    t.indexOf('dynamically imported module') >= 0 ||
    t.indexOf('Importing a module script failed') >= 0 ||
    t.indexOf('Failed to load module script') >= 0 ||
    t.indexOf('error loading dynamically imported module') >= 0 ||
    /Loading (CSS )?chunk .* failed/i.test(t) ||
    /Unable to preload CSS/i.test(t)
  )
}

function lastReloadAt () {
  try { return Number(sessionStorage.getItem(KEY) || 0) || 0 } catch (e) { return 0 }
}

function recover () {
  const now = Date.now()
  if (now - lastReloadAt() < COOLDOWN) {
    /* 刚刷过还是失败：别再刷，直接告诉用户怎么办 */
    try {
      const box = document.createElement('div')
      box.setAttribute('role', 'alert')
      box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(18px + env(safe-area-inset-bottom));z-index:99999;'
        + 'padding:12px 14px;border-radius:12px;background:rgba(20,32,27,.94);color:#fff;font-size:13px;line-height:1.6;'
        + 'box-shadow:0 10px 28px rgba(0,0,0,.28)'
      box.textContent = '这个版本的文件没加载全（网络断过或站点刚更新）。请下拉刷新页面；还不行就清一下缓存再打开。'
      document.body.appendChild(box)
      setTimeout(() => { try { box.remove() } catch (e) {} }, 8000)
    } catch (e) {}
    return
  }
  try { sessionStorage.setItem(KEY, String(now)) } catch (e) {}
  try { window.location.reload() } catch (e) {}
}

export function installChunkRecovery () {
  if (typeof window === 'undefined') return

  window.addEventListener('unhandledrejection', (e) => {
    const msg = e && e.reason && (e.reason.message || e.reason)
    if (isChunkError(msg)) {
      try { e.preventDefault() } catch (err) {}
      recover()
    }
  })

  window.addEventListener('error', (e) => {
    /* 脚本/分片加载失败走这里，target 是 script 标签，message 可能为空 */
    const msg = (e && (e.message || (e.target && e.target.src))) || ''
    if (isChunkError(msg)) recover()
  }, true)
}

export default installChunkRecovery
