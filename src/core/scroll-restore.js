/**
 * 【弹窗滚动保护】-所有 Varlet Popup / Dialog 打开时都会给 body 加 .var--lock（overflow:hidden），
 * 在部分浏览器（尤其 iOS Safari / 微信 WebView）加锁的瞬间会把 window.scrollY 清零，
 * 用户看到的后果就是“弹窗关掉后页面直接回到顶部”。
 *
 * 这里不做逐组件改造，只监听 body 的 lock class：
 *   1) 每次页面滚动/按下时记住最新位置；
 *   2) 加锁时冻结这份位置（加锁后的 0 不覆盖它）；
 *   3) 解锁后按同一路径恢复 2 帧 + 120ms，嵌套弹层只在最后一层关闭时恢复一次。
 */
let installed = false

function currentPath () {
  return location.pathname + location.search + location.hash
}

export function installScrollRestore () {
  if (installed || typeof window === 'undefined' || !document.body) return
  installed = true
  const body = document.body
  let lastY = window.scrollY || 0
  let lockedY = null
  let lockedPath = ''
  let token = 0
  let wasLocked = body.classList.contains('var--lock')

  const remember = () => {
    if (body.classList.contains('var--lock')) return
    lastY = window.scrollY || 0
  }

  window.addEventListener('scroll', remember, { passive: true })
  window.addEventListener('touchstart', remember, { passive: true, capture: true })
  window.addEventListener('pointerdown', remember, { passive: true, capture: true })
  window.addEventListener('click', remember, { passive: true, capture: true })

  const restore = (y, path, myToken) => {
    if (myToken !== token || currentPath() !== path) return
    window.scrollTo(0, y)
  }

  const observer = new MutationObserver(() => {
    const locked = body.classList.contains('var--lock')
    if (locked && !wasLocked) {
      /* 加锁这一刻 scrollY 可能已经被浏览器清零，所以用加锁前记住的 lastY */
      lockedY = lastY
      lockedPath = currentPath()
      token += 1
    } else if (!locked && wasLocked && lockedY != null) {
      const y = lockedY
      const path = lockedPath
      const myToken = ++token
      lockedY = null
      /* 两帧保证弹层 DOM 已收起、body 已恢复可滚；再补一次 120ms 兜住 iOS 的延迟回弹 */
      requestAnimationFrame(() => {
        requestAnimationFrame(() => restore(y, path, myToken))
      })
      setTimeout(() => restore(y, path, myToken), 120)
    }
    wasLocked = locked
  })
  observer.observe(body, { attributes: true, attributeFilter: ['class'] })
}

if (document.body) installScrollRestore()
else window.addEventListener('DOMContentLoaded', installScrollRestore, { once: true })
