/**
 * 单标签守卫（手机端优先）
 * --------------------------------------------------------------------------
 * 目标：同一台设备只跑一个「摆摊助手」，避免两套 store 同时写同一份 IndexedDB。
 *
 * 为什么不用「发现已打开就弹一张死卡片」：
 *   手机浏览器里没有标签栏，用户被挡住之后很难回到旧页面，体验很糟。
 *   所以这里换成「后者接管」：新打开的页面主动把旧页面请下场，自己成为唯一的那个。
 *
 * 实现：
 *  1) navigator.locks（Web Locks）：全浏览器唯一的排他锁。页面活着锁就在，
 *     页面关掉 / 崩溃 / 刷新，锁自动释放 —— 不需要心跳，也不会有残留标记。
 *  2) 拿不到锁 → 新页面广播 { type:'takeover' }，旧页面收到就释放锁并切成「已停用」覆盖层；
 *     新页面最多等 1.2 秒重新抢锁，抢到就正常挂载 app。
 *  3) 都抢不到（极老浏览器没有 Web Locks）→ 退回 BroadcastChannel 探测 + 提示卡。
 *
 * 附带：agent.html 是代理视角的独立入口，不参与守卫（见 main.js）。
 */

const LOCK = 'stall3:main-v3'
const CH = 'stall3:main-msg-v3'
const selfId = Math.random().toString(36).slice(2, 10)

const sleep = ms => new Promise(r => setTimeout(r, ms))

/** 页面里那块覆盖层：standby = 已被别的页面接管；blocked = 抢不到锁的兜底 */
function overlay (kind, onReactivate) {
  const old = document.getElementById('single-tab-hold')
  if (old) old.remove()
  const box = document.createElement('div')
  box.id = 'single-tab-hold'
  const standby = kind === 'standby'
  box.innerHTML = `
    <div style="position:fixed;inset:0;z-index:99999;display:grid;place-items:center;padding:28px;
                background:#F1F3EE;color:#121A17;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',system-ui,sans-serif">
      <div style="max-width:340px;width:100%;text-align:center">
        <div style="width:54px;height:54px;margin:0 auto 16px;border-radius:15px;background:${standby ? '#E6EAE3' : '#DCE8E2'};color:#1D6A58;
                    display:grid;place-items:center;font-size:24px;font-weight:700">摆</div>
        <b style="display:block;font-size:17px">${standby ? '这个页面已停用' : '另一边已经开着'}</b>
        <p style="margin:8px 0 0;font-size:13px;line-height:1.8;color:#7C8A83">
          ${standby
            ? '83摊盈助手已经在另一个页面里打开了，这边不再写入数据，<b>可以关掉这个页面</b>。<br>想换回这个页面，点下面的按钮把它接管回来（会自动刷新）。'
            : '同一台设备只留一个页面，避免两边同时改库存把数据弄乱。<br>请切回已经打开的那个标签。'}
        </p>
        <button id="single-tab-go" style="margin-top:18px;width:100%;height:44px;border:0;border-radius:12px;
                background:#1D6A58;color:#fff;font-size:15px;font-weight:600">${standby ? '重新用这个页面' : '切到已打开的页面'}</button>
        ${standby ? '' : '<button id="single-tab-close" style="margin-top:10px;width:100%;height:38px;border:1px solid #CFD6CD;border-radius:12px;background:transparent;color:#3A4741;font-size:13px">关掉这个多余页面</button>'}
      </div>
    </div>`
  document.body.appendChild(box)

  const go = document.getElementById('single-tab-go')
  go.addEventListener('click', async () => {
    if (standby && onReactivate) { onReactivate(); return }
    /* blocked 兜底：通知一下旧页面，然后尝试关掉自己 */
    try {
      const ch = new BroadcastChannel(CH)
      ch.postMessage({ type: 'focus-request', from: selfId })
    } catch (e) { }
    if (window.opener) { setTimeout(() => { try { window.close() } catch (e) { } }, 30) }
    else { go.textContent = '已经通知那个页面，请手动切回那个标签' }
  })
  const closeBtn = document.getElementById('single-tab-close')
  if (closeBtn) closeBtn.addEventListener('click', () => { try { window.close() } catch (e) { } box.remove() })
}

/** 抢锁：拿到返回 release()，被别人占着返回 null，浏览器不支持返回 'unsupported' */
function tryLock () {
  if (!navigator.locks || !navigator.locks.request) return Promise.resolve('unsupported')
  return new Promise(resolve => {
    let settled = false
    let drop = null                       // 调用它 = 放锁（让请求的 promise 完成）
    navigator.locks.request(LOCK, { ifAvailable: true }, lock => {
      if (!lock) { settled = true; resolve(null); return undefined }
      settled = true
      resolve({ release: () => { if (drop) drop() } })
      /* 锁一直握到 drop() 被调用；页面关掉/刷新时浏览器也会自动释放 */
      return new Promise(r => { drop = r })
    }).catch(() => { if (!settled) resolve(null) })
  })
}

/** 极老浏览器兜底：问一句「有没有别的页面」，有就出提示卡 */
async function fallbackBlocking (mount) {
  let ch
  try { ch = new BroadcastChannel(CH) } catch (e) { mount(); return }
  const hasOther = await new Promise(resolve => {
    let done = false
    const timer = setTimeout(() => { if (!done) { done = true; resolve(false) } }, 220)
    ch.onmessage = e => {
      const d = e.data || {}
      if (d.from === selfId) return
      if (d.type === 'who') ch.postMessage({ type: 'here', from: selfId })
      if (d.type === 'here' && !done) { done = true; clearTimeout(timer); resolve(true) }
    }
    ch.postMessage({ type: 'who', from: selfId })
  })
  if (hasOther) { overlay('blocked'); return }
  ch.onmessage = e => {
    const d = e.data || {}
    if (d.from !== selfId && d.type === 'who') ch.postMessage({ type: 'here', from: selfId })
    if (d.from !== selfId && d.type === 'focus-request') { try { window.focus() } catch (err) { } }
  }
  mount()
}

/**
 * 安装守卫：抢到锁（或接管成功）→ 调 mount 启动应用；否则出覆盖层，不启动。
 * @param {Function} mount 应用挂载回调
 */
export function installSingleTab (mount) {
  if (typeof window === 'undefined') return
  let ch = null
  try { ch = new BroadcastChannel(CH) } catch (e) { ch = null }

  /**
   * 「重新用这个页面」真正去抢锁。
   * 之前的版本只 tryLock 一次：锁还在新页面手上 → 返回 null → 什么都不发生，
   * 用户看到的就是「点了没反应」。现在先请对方让位，再轮询抢锁，抢到才 reload。
   */
  async function reactivate () {
    const go = document.getElementById('single-tab-go')
    if (go) { go.textContent = '正在接管…'; go.disabled = true }
    if (ch) ch.postMessage({ type: 'takeover', from: selfId })
    for (let i = 0; i < 15; i++) {
      await sleep(120)
      const r = await tryLock()
      if (r && r !== 'unsupported') { location.reload(); return }
    }
    if (go) { go.textContent = '另一个页面还没让开，点我再试'; go.disabled = false }
  }

  /** 接管成功后给新页面一条引导：把旧页面关掉，别两个都留着 */
  function takeoverHint () {
    if (document.getElementById('single-tab-hint')) return
    const bar = document.createElement('div')
    bar.id = 'single-tab-hint'
    bar.innerHTML = `
      <div style="position:fixed;left:12px;right:12px;top:calc(env(safe-area-inset-top,0px) + 10px);z-index:9998;
                  display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;
                  background:#1D6A58;color:#fff;font-size:12.5px;line-height:1.6;
                  box-shadow:0 6px 20px rgba(18,26,23,.22);font-family:-apple-system,'PingFang SC',system-ui,sans-serif">
        <span style="flex:1">已在当前页面接管。之前打开的那个页面已经停用，<b>可以关掉了</b>。</span>
        <button id="single-tab-hint-close" aria-label="关闭提示"
          style="flex:0 0 auto;width:26px;height:26px;border:0;border-radius:8px;background:rgba(255,255,255,.16);color:#fff;font-size:15px">×</button>
      </div>`
    document.body.appendChild(bar)
    const close = document.getElementById('single-tab-hint-close')
    close.addEventListener('click', () => bar.remove())
    setTimeout(() => { if (bar.parentNode) bar.remove() }, 6000)
  }

  /* 当前页面手里的锁。让位后置空 —— 否则再来一次 takeover 会重复 release/重复出覆盖层 */
  let activeHandle = null

  const startApp = (handle) => {
    activeHandle = handle
    if (ch) {
      ch.onmessage = e => {
        const d = e.data || {}
        if (d.from && d.from === selfId) return
        if (d.type === 'who') ch.postMessage({ type: 'here', from: selfId })
        if (d.type === 'focus-request') { try { window.focus() } catch (err) { } }
        /* 有新页面要接管：把锁交出去，自己切成停用状态，避免两边同时写库 */
        if (d.type === 'takeover' && activeHandle) {
          const h = activeHandle
          activeHandle = null
          try { h.release() } catch (err) { }
          if (ch) ch.postMessage({ type: 'released', from: selfId })
          overlay('standby', () => reactivate())
        }
      }
    }
    mount()
  }

  /* 从 bfcache 回来（点浏览器返回 / 切回旧标签）：锁可能已经没了，
     如果这时自己正停在「已停用」覆盖层上，就重新走一次接管；否则不动，避免自己跟自己抢锁 */
  window.addEventListener('pageshow', e => {
    if (!e.persisted) return
    if (document.getElementById('single-tab-hold')) reactivate()
  })

  ;(async () => {
    const first = await tryLock()
    if (first === 'unsupported') { await fallbackBlocking(mount); return }
    if (first) { startApp(first); return }

    /* 锁在别人手上：请求接管，然后反复尝试抢锁（旧页面收到会立刻放锁） */
    if (ch) ch.postMessage({ type: 'takeover', from: selfId })
    for (let i = 0; i < 10; i++) {
      await sleep(120)
      const r = await tryLock()
      if (r && r !== 'unsupported') { startApp(r); takeoverHint(); return }
    }
    overlay('blocked')
  })()
}
