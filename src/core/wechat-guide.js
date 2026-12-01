/**
 * 微信内打开分享链接的引导页
 * --------------------------------------------------------------------------
 * 分享链接统一用 83.fivecc.cn 生成；在微信里打开时先停一下：
 *   · 主按钮：复制 8-3.de5.net 的同路径链接，用户粘到外部浏览器打开；
 *   · 次按钮：坚持在微信里继续，后续页面一直用 83.fivecc.cn。
 *
 * 这个文件不依赖 Vue，在 app.mount 之前执行，所以引导页出现时主应用还没启动。
 */

import brandMarkRaw from '../assets/brand-mark.svg?raw'
import { cleanBrowserUrl, shouldShowWechatGuide, SHARE_DOMAIN } from './domain'

/* 引导页顶部用真正的品牌图形标（83 字形 + 推车双轮 + 盈余折线），
   不再用「绿色方块里写 83」的占位图。去掉 SVG 的固定宽高，交给 CSS 控制。 */
const brandMarkSvg = brandMarkRaw
  .replace(/^\s*<\?xml[\s\S]*?\?>/, '')
  .replace(/\swidth="512"\s+height="512"/, '')

const CONTINUE_KEY = 'stall3:wx-guide-continue'

function copyText (text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(() => true, () => false)
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    ta.style.top = '0'
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return Promise.resolve(ok)
  } catch (e) { return Promise.resolve(false) }
}

/**
 * 需要时展示引导页
 * @returns {Promise<boolean>} true=可以继续挂载应用；false=用户只复制未继续
 */
export function maybeShowWechatGuide () {
  if (!shouldShowWechatGuide()) return Promise.resolve(true)
  let need = false
  try { need = !sessionStorage.getItem(CONTINUE_KEY) } catch (e) { need = true }
  if (!need) return Promise.resolve(true)

  return new Promise(resolve => {
    const cleanUrl = cleanBrowserUrl()
    const root = document.createElement('div')
    root.id = 'wx-guide'
    root.innerHTML = `
      <style>
        #wx-guide { position: fixed; inset: 0; z-index: 99999; display: flex; align-items: center; justify-content: center; padding: max(18px, env(safe-area-inset-top)) 16px max(18px, env(safe-area-inset-bottom)); background: radial-gradient(120% 90% at 88% 0%, #EAF6F0 0%, #F7FAF8 52%, #F2EFE7 100%); font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; overflow: auto; }
        #wx-guide * { box-sizing: border-box; }
        .wxg-card { width: min(420px, 100%); background: rgba(255,255,255,.86); border: 1px solid rgba(16,73,62,.12); border-radius: 22px; box-shadow: 0 18px 60px rgba(16,73,62,.14); overflow: hidden; }
        .wxg-top { display: flex; align-items: center; gap: 10px; padding: 18px 20px 14px; border-bottom: 1px solid rgba(16,73,62,.08); }
        .wxg-logo { width: 42px; height: 42px; flex: none; display: grid; place-items: center; border-radius: 12px; background: #fff; box-shadow: 0 5px 16px rgba(22,122,103,.16), 0 0 0 1px rgba(22,122,103,.08); overflow: hidden; }
        .wxg-logo svg { width: 100%; height: 100%; display: block; }
        .wxg-brand { display: flex; flex-direction: column; gap: 2px; }
        .wxg-brand b { font-size: 15px; color: #17352F; letter-spacing: .02em; }
        .wxg-brand em { font-style: normal; font-size: 10.5px; color: #7A8C86; }
        .wxg-main { padding: 24px 20px 20px; }
        .wxg-kicker { display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 999px; background: #E8F4EF; color: #167A67; font-size: 10.5px; font-weight: 700; letter-spacing: .02em; }
        .wxg-main h1 { margin: 12px 0 8px; font-size: 24px; line-height: 1.25; color: #122B26; letter-spacing: -.4px; }
        .wxg-desc { margin: 0; font-size: 13px; line-height: 1.7; color: #50635D; }
        .wxg-url { margin: 14px 0 12px; padding: 11px 12px; border-radius: 12px; background: #F4F8F6; border: 1px dashed rgba(22,122,103,.28); color: #31564d; font: 11.5px/1.55 ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; max-height: 76px; overflow: auto; }
        .wxg-url.ok { background: #EAF7F1; border-color: #9DD7C5; color: #167A67; }
        .wxg-url.err { background: #FFF3EC; border-color: #F0B79F; color: #A64B2A; }
        .wxg-primary { width: 100%; min-height: 48px; border: 0; border-radius: 13px; background: #167A67; color: #fff; font-weight: 700; font-size: 15px; line-height: 1.2; font-family: inherit; display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; box-shadow: 0 8px 20px rgba(22,122,103,.22); }
        .wxg-primary:active { transform: scale(.985); }
        .wxg-primary.done { background: #0E5E50; }
        .wxg-primary svg { width: 19px; height: 19px; }
        .wxg-secondary { margin: 8px auto 0; padding: 9px 12px; border: 0; background: transparent; color: #7B8D87; font-weight: 600; font-size: 12.5px; line-height: 1.3; font-family: inherit; display: flex; align-items: center; justify-content: center; gap: 4px; cursor: pointer; }
        .wxg-secondary span { color: #167A67; font-size: 16px; line-height: 1; }
        .wxg-note { margin: 8px 0 0; font-size: 10.5px; line-height: 1.6; color: #8A9A94; text-align: center; }
        .wxg-foot { padding: 10px 20px 14px; border-top: 1px solid rgba(16,73,62,.07); font-size: 10px; color: #9AA8A3; text-align: center; letter-spacing: .02em; }
        @media (max-width: 380px) { .wxg-main h1 { font-size: 21px; } .wxg-main { padding: 19px 16px 16px; } .wxg-top { padding: 15px 16px 12px; } }
      </style>
      <div class="wxg-card">
        <div class="wxg-top">
          <div class="wxg-logo" aria-hidden="true">${brandMarkSvg}</div>
          <div class="wxg-brand"><b>83摊盈助手</b><em>摊主的随身收银台</em></div>
        </div>
        <div class="wxg-main">
          <div class="wxg-kicker">微信内打开 · 建议换浏览器</div>
          <h1>复制链接，去浏览器打开</h1>
          <p class="wxg-desc">微信里可能拦截链接或限制功能。复制下面的地址，粘到手机浏览器打开，账本和收银会更稳。</p>
          <div class="wxg-url" data-url></div>
          <button class="wxg-primary" data-copy>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2"/></svg>
            <span data-copy-label>复制链接</span>
          </button>
          <button class="wxg-secondary" data-continue>仍在微信里打开 <span>›</span></button>
          <p class="wxg-note">复制后打开浏览器，把地址粘到地址栏即可。外部浏览器会用 8-3.de5.net 打开同一页。</p>
        </div>
        <div class="wxg-foot">当前分享域名 · ${SHARE_DOMAIN}</div>
      </div>`
    ;(document.body || document.documentElement).appendChild(root)
    root.querySelector('[data-url]').textContent = cleanUrl
    document.body.style.overflow = 'hidden'

    const done = () => {
      root.remove()
      document.body.style.overflow = ''
      resolve(true)
    }
    root.querySelector('[data-continue]').onclick = () => {
      try { sessionStorage.setItem(CONTINUE_KEY, '1') } catch (e) {}
      done()
    }
    const copyBtn = root.querySelector('[data-copy]')
    const label = root.querySelector('[data-copy-label]')
    copyBtn.onclick = async () => {
      const ok = await copyText(cleanUrl)
      if (ok) {
        root.querySelector('.wxg-url').classList.add('ok')
        label.textContent = '已复制，去浏览器粘贴'
        copyBtn.classList.add('done')
      } else {
        label.textContent = '复制失败，请长按上方网址'
        root.querySelector('.wxg-url').classList.add('err')
      }
    }
  })
}
