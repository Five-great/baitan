/**
 * 站点域名的统一出口
 * --------------------------------------------------------------------------
 * 生产环境同时跑两个域名：
 *   · 83.fivecc.cn     —— 对外分享统一用它
 *   · 8-3.de5.net      —— 老域名，主域 de5.net 被微信风控，微信里只作备用
 *
 * 规则（启动顺序很重要）：
 * 1. 分享链接（代理/共享店主）统一生成 83.fivecc.cn 的链接，不管当前从哪个域名进来；
 * 2. 在非微信浏览器打开 83.fivecc.cn：先判断环境，立刻跳转到同路径的 8-3.de5.net，
 *    这一步发生在 app.mount 之前，后续业务初始化一律在 8-3 域名下进行；
 * 3. 在微信内打开 83.fivecc.cn：先停住，展示引导页；用户点「仍在微信里打开」后才挂载应用；
 * 4. 用户坚持在微信内继续，页面里的品牌域名和 IP 物料统一显示 83.fivecc.cn；
 * 5. 在外部浏览器打开 8-3.de5.net 时，页面品牌域名仍显示 8-3.de5.net。
 */

export const SHARE_DOMAIN = '83.fivecc.cn'
export const CLEAN_DOMAIN = '8-3.de5.net'

/** 当前是否在微信内置浏览器（含企业微信） */
export function isWechatBrowser () {
  try {
    return /MicroMessenger|wxwork/i.test(navigator.userAgent || '')
  } catch (e) { return false }
}

function knownHost (host) {
  return host === SHARE_DOMAIN || host === CLEAN_DOMAIN
}

/** 当前站点目录（带尾斜杠），兼容部署在子目录 */
function pathBase () {
  let p = location.pathname || '/'
  if (/\.html?$/i.test(p)) p = p.replace(/[^/]*$/, '')
  if (!p.endsWith('/')) p += '/'
  return p
}

/** 分享用基址：生产固定 83.fivecc.cn（哪怕当前在 8-3 里复制，也发 83 的链接）；
 *  本地开发保留 localhost，方便测试。83 链接在非微信浏览器打开后会自动跳 8-3。 */
export function shareSiteBase () {
  if (knownHost(location.hostname)) return 'https://' + SHARE_DOMAIN + pathBase()
  return location.origin + pathBase()
}

/** 外部浏览器用基址：生产固定 8-3.de5.net；本地开发保留 localhost */
export function cleanSiteBase () {
  if (knownHost(location.hostname)) return 'https://' + CLEAN_DOMAIN + pathBase()
  return location.origin + pathBase()
}

/** 页面里展示的品牌域名：微信内统一显示 83.fivecc.cn */
export function currentBrandDomain () {
  if (isWechatBrowser()) return SHARE_DOMAIN
  return location.hostname === CLEAN_DOMAIN ? CLEAN_DOMAIN : SHARE_DOMAIN
}

/** 给外部浏览器打开的净化链接：把当前地址换成 8-3.de5.net，去掉测试参数 */
export function cleanBrowserUrl (rawUrl) {
  let u
  try { u = new URL(rawUrl || location.href) } catch (e) { return '' }
  if (knownHost(u.hostname)) {
    u.protocol = 'https:'
    u.host = CLEAN_DOMAIN
  }
  u.searchParams.delete('wechat_guide')
  return u.href
}

/** 是否需要在启动前把 83 换成 8-3：只在生产域名、非微信浏览器里做。
 *  ?wechat_guide=1 是本地/桌面验收引导页的测试开关，不能被自动跳转吃掉。 */
export function shouldRedirectToCleanDomain () {
  try {
    if (isWechatBrowser()) return false
    if (location.hostname !== SHARE_DOMAIN) return false
    const force = new URLSearchParams(location.search).get('wechat_guide')
    if (force === '1') return false
    return true
  } catch (e) { return false }
}

/** 在 app.mount 之前执行：非微信打开 83 → 同路径 8-3。
 *  返回 true 表示已经发出跳转，调用方应立刻停止本次启动。 */
export function redirectToCleanDomain () {
  if (!shouldRedirectToCleanDomain()) return false
  const target = cleanBrowserUrl(location.href)
  if (!target) return false
  try {
    if (target === location.href) return false
    location.replace(target)
    return true
  } catch (e) { return false }
}

/** 是否需要在启动前拦截并展示微信引导页 */
export function shouldShowWechatGuide () {
  try {
    const force = new URLSearchParams(location.search).get('wechat_guide')
    if (force === '0') return false
    if (force === '1') return true
  } catch (e) {}
  return isWechatBrowser() && location.hostname === SHARE_DOMAIN
}
