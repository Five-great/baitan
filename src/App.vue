<script setup>
/**
 * 外壳：手机底部 5 格导航 / 平板电脑左侧竖栏，同一套 view 组件复用。
 * 主题（颜色 / 夜间 / 字号）在这里统一灌进 document，
 * 所以切换主题是全局生效，不需要每个组件各写一遍。
 */
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from './components/AppIcon.vue'
import BrandMark from './components/BrandMark.vue'
import bootPosterRaw from './assets/boot-poster.svg?raw'
import BrandLoading from './components/BrandLoading.vue'
import ToastHost from './components/ToastHost.vue'
import NumberSheet from './components/NumberSheet.vue'
import CloudExportSheet from './components/CloudExportSheet.vue'
/* 开发工具按需加载：没开开发者模式时，控制台面板和网络抓包都不进首屏包 */
const DevConsole = defineAsyncComponent(() => import('./components/DevConsole.vue'))
import { devMode } from './core/devmode'
import HomeView from './views/HomeView.vue'
import ProductsView from './views/ProductsView.vue'
import WarehousesView from './views/WarehousesView.vue'
import OrdersView from './views/OrdersView.vue'
import StatsView from './views/StatsView.vue'
import MeView from './views/MeView.vue'
import { state, initApp, activeStore, isAgent, importBundle, importStorePack, setAuthIdentity, tip, clearStoreData, ensureAgentLinkStore, ensurePersonalOwnerStore } from './store/app'
import { restoreAuth, authUser } from './core/auth'
import { saveFolder, fetchFileText as fetchTempFileText, DEFAULT_EXPIRY_HOURS } from './core/tempfile'
import { currentDbName } from './api'
import { errBox, errorsAsText, clearErrors } from './core/consoleWatch'
import { nav, go } from './store/nav'
import { startTempAutoSync, stopTempAutoSync } from './store/temp-auto'
import { currentBrandDomain } from './core/domain'

/* 只有真的打开开发者模式，才装 console / 网络抓包钩子；关着时不产生任何额外开销 */
watch(devMode, on => {
  if (on) import('./core/devmode').then(m => m.installDevTools()).catch(() => {})
}, { immediate: true })

const TABS = [
  { key: 'home', label: '收银', icon: 'cart', comp: HomeView },
  { key: 'products', label: '商品', icon: 'box', comp: ProductsView },
  { key: 'orders', label: '订单', icon: 'list', comp: OrdersView },
  { key: 'stats', label: '统计', icon: 'chart', comp: StatsView },
  { key: 'me', label: '我的', icon: 'user', comp: MeView },
  { key: 'warehouses', label: '仓库', icon: 'layers', comp: WarehousesView }
]

/** 代理端是同一套界面，只少了「仓库」这一格（代理没有仓库权限，也不该看到货值） */
const tabs = computed(() => (isAgent.value ? TABS.filter(t => t.key !== 'warehouses') : TABS))
const mobileTabs = computed(() => tabs.value.filter(t => t.key !== 'warehouses'))
const current = computed(() => tabs.value.find(t => t.key === nav.view) || tabs.value[0] || TABS[0])

/* 【性能】-数据多时切页会有 1–2 秒的白屏（统计要遍历几万单、商品要排 500 行）。
   数据量大就先把「正在整理数据」亮出来，再让页面去渲染，别让用户以为点没反应。 */
const viewBusy = ref(false)
const busyText = ref('')
/** 代理链接里 p=<fileId>：店主复制链接时已经上传好的代理包 */
const agentPack = ref(null)

/* ---------- 启动看门狗 ----------
   【界面】-「正在打开本地仓库」不能无限转：每 0.5 秒走一个计时，
   超过 15 秒就主动给用户一条出路（重试 / 清空本机缓存），而不是干等。 */
const brandDomain = currentBrandDomain()
/* 【多端比例】- 不再用 slice 硬裁：短屏手机会把顶部 Logo 切掉。
   改为 meet 完整显示，四周由 .boot-art 的渐变 + 点阵背景续上；
   平板/横屏/桌面用两栏固定 390:844，本来就不会有留白。 */
const bootPosterSvg = bootPosterRaw
  .replace(/preserveAspectRatio="xMidYMid slice"/, 'preserveAspectRatio="xMidYMid meet"')
  .replace(/8-3\.de5\.net/g, brandDomain)
  .replace(/#03C7B7/gi, 'var(--jade)')
  .replace(/#F6EF03/gi, 'var(--brand-yellow)')
  /* 浅底色也跟着主题走：靛蓝/陶土/莓紫下不会还是一张青绿海报 */
  .replace(/#F7FCFB/gi, 'color-mix(in srgb, var(--jade) 3%, #fff)')
  .replace(/#EDF9F7/gi, 'color-mix(in srgb, var(--jade) 8%, #fff)')
  .replace(/#DEF3EF/gi, 'color-mix(in srgb, var(--jade) 14%, #fff)')
/* 打开代理/共享链接时的接入遮罩：先给反馈再干活，别让新用户对着白屏等 */
const joinMask = ref({ show: false, text: '', sub: '' })
const bootElapsed = ref(0)
const rescueOpen = ref(false)
const wipeConfirm = ref(false)
const wiping = ref(false)
let bootTimer = null
function startBootTimer () {
  stopBootTimer()
  bootElapsed.value = 0
  bootTimer = setInterval(() => {
    bootElapsed.value = Math.round((bootElapsed.value + 0.5) * 10) / 10
  }, 500)
}
function stopBootTimer () { if (bootTimer) { clearInterval(bootTimer); bootTimer = null } }
watch(() => state.ready, r => { if (r) { stopBootTimer(); rescueOpen.value = false } })

/** 清空这台设备的账本并重开（开机卡住时的最后手段，会二次确认） */
async function wipeAndReload () {
  if (!wipeConfirm.value) { wipeConfirm.value = true; return }
  wiping.value = true
  try {
    await clearStoreData('all')
  } catch (e) {
    tip('清空失败：' + (e && e.message ? e.message : e), 'error')
    wiping.value = false
    return
  }
  location.reload()
}

/* ---------- 控制台错误面板 ----------
   手机上没有控制台，报错会被吞掉。这里收 window.onerror / 未处理 Promise / console.error，
   右下角出现一个小红点，点开能看到全部，可一键复制发给别人排查。 */
const dbName = computed(() => { try { return currentDbName() } catch (e) { return '—' } })
const errOpen = ref(false)
const errCopyTip = ref('')
function reloadPage () { location.reload() }
function openErrors () { errOpen.value = true; errBox.seen = errBox.count }
function copyErrors () {
  const text = errorsAsText()
  const done = () => { errCopyTip.value = '已复制'; setTimeout(() => { errCopyTip.value = '' }, 1600) }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done)
  else done()
}
function isHeavyData () {
  const c = state.collections
  return (c.products || []).length > 200 || (c.orders || []).length > 2000
}
function jump (key) {
  if (nav.view === key) return
  /* 收银/我的两页本身很轻，不挡 */
  if (!isHeavyData() || key === 'home' || key === 'me') { go(key); return }
  busyText.value = key === 'warehouses' ? '正在打开仓库…' : '正在整理数据…'
  viewBusy.value = true
  /* 先画两帧遮罩，再让页面去同步渲染（渲染本身会卡住主线程，但用户看到的是遮罩而不是白屏） */
  requestAnimationFrame(() => requestAnimationFrame(() => {
    go(key)
    requestAnimationFrame(() => requestAnimationFrame(() => { viewBusy.value = false }))
  }))
}

/** 代理链接里的编号（agent.html?code=AG-8F2C） */
function agentCodeFromUrl () {
  const p = new URLSearchParams(location.search)
  return p.get('code') || p.get('agent') || ''
}

/** 代理链接里附带的 tempfile 云群组（f/t，兼容 folder/token） */
function folderFromUrl () {
  const p = new URLSearchParams(location.search)
  return {
    folderId: p.get('f') || p.get('folder') || '',
    manageToken: p.get('t') || p.get('token') || ''
  }
}

/** 代理链接里的代理包文件 id（p） */
function agentPackFromUrl () {
  const p = new URLSearchParams(location.search)
  const raw = p.get('p') || p.get('pack') || ''
  if (!raw) return null
  const isUrl = /^https?:/i.test(raw)
  const url = isUrl ? raw : ('https://tempfile.org/' + encodeURIComponent(raw) + '/download')
  let id = raw
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean)
    id = parts[parts.length - 2] || parts[parts.length - 1] || raw
  } catch (e) {}
  return {
    id,
    name: '代理数据包-' + id + '.json',
    downloadUrl: url
  }
}

/** 手动下载代理包（跨域下载不能用 fetch 读正文，但浏览器能正常下载） */
function downloadAgentPack () {
  if (!agentPack.value) return
  try {
    const a = document.createElement('a')
    a.href = agentPack.value.downloadUrl
    a.target = '_blank'
    a.rel = 'noopener'
    a.download = agentPack.value.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    tip('正在下载代理数据包，下载后选「选择店主给的数据文件」导入')
  } catch (e) {
    tip('下载被浏览器拦住，请点页面上的下载按钮')
  }
}

/** 首次打开「还没有店铺数据」的代理链接：尝试自动下载一次，失败可手动点按钮 */
function maybeAutoDownloadAgentPack () {
  if (!agentPack.value || !state.agentNoData) return
  const key = 'stall3:agentpack-downloaded:' + agentPack.value.id
  try {
    if (sessionStorage.getItem(key)) return
    sessionStorage.setItem(key, '1')
  } catch (e) {}
  /* 先试直接读正文（tempfile 有时允许）；读不到再走浏览器下载，下载后用户选文件导入 */
  setTimeout(async () => {
    try {
      joinMask.value = { show: true, text: '正在导入店主的数据包…', sub: '第一次打开需要下载并写入本机，请稍等' }
      const text = await fetchTempFileText(agentPack.value)
      const pack = JSON.parse(String(text || '').replace(/^\uFEFF/, '').trim())
      await importStorePack(pack)
      joinMask.value = { show: false, text: '', sub: '' }
      state.agentNoData = false
      tip('代理数据包已自动导入')
    } catch (e) {
      joinMask.value = { show: false, text: '', sub: '' }
      downloadAgentPack()
    }
  }, 800)
}

/** 代理打开带云群组的链接：把凭证落到当前店铺，之后「我的 → 云群组同步」直接可用 */
async function bindFolderFromUrl () {
  const tf = folderFromUrl()
  const sidParam = new URLSearchParams(location.search).get('sid') || ''
  let sid = state.meta.activeStoreId
  if (agentCodeFromUrl()) {
    /* 打开代理链接就建/复用代理店：不能复用用户自己的店，否则云群组凭证和实际代理店 id 对不上 */
    sid = await ensureAgentLinkStore({ code: agentCodeFromUrl(), storeId: sidParam })
    /* 新用户本机没有任何自己的店：这里补一家「我的小店」，
       否则当前店被切成对方的代理店后，再也切不回店主身份、也没地方建自己的货。 */
    const own = ensurePersonalOwnerStore()
    if (own.created) {
      joinMask.value = { show: true, text: '已为你建好「我的小店」', sub: '现在先看店主的店；想自己开单，可在「我的 → 店铺与身份」切回自己的店' }
      setTimeout(() => { joinMask.value = { show: false, text: '', sub: '' } }, 2200)
    }
  }
  if (!tf.folderId || !tf.manageToken || !sid) return
  saveFolder(sid, {
    folderId: tf.folderId,
    manageToken: tf.manageToken,
    title: '代理云群组',
    url: 'https://tempfile.org/' + tf.folderId + '/',
    expiresAt: Date.now() + DEFAULT_EXPIRY_HOURS * 3600 * 1000
  })
  /* 清掉地址栏里的 token，避免截图/历史记录把钥匙带出去 */
  try {
    const u = new URL(location.href)
    ;['f', 't', 'folder', 'token'].forEach(k => u.searchParams.delete(k))
    history.replaceState(null, '', u.toString())
  } catch (e) {}
  tip('已接入店主给的云群组')
}

/** 代理新设备：没有店铺数据时，用一个文件把店主的账本搬过来 */
function pickDataFile () {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'application/json,.json'
  input.onchange = async () => {
    const f = input.files && input.files[0]
    if (!f) return
    try {
      const obj = JSON.parse(await f.text())
      const report = await importBundle(obj)
      state.agentNoData = false
      /* 链接里如果带了云群组，导入数据后再落到这家店上 */
      bindFolderFromUrl()
      tip('已导入店铺数据：' + report)
    } catch (e) {
      tip('导入失败：' + (e && e.message ? e.message : e))
    }
  }
  input.click()
}

/* ---------- 长按看全文 ----------
   页面里很多名字/字段是单行省略的（长店名、长商品名、长备注），省略后看不到全文。
   做法：对这些会省略的元素长按 0.4 秒，弹一个气泡显示完整文字；
   短按的原有单击（进详情、切换展开）完全不受影响，长按触发后还会把这一次点击吃掉。 */
const PEEK_SELECTOR = [
  '.txt b', '.title', '.sub', '.hero-store', '.id-meta b', '.order-name', '.order-remark',
  '.prod-name', '.wh-name', '.cat-name', '.uncat-name', '.hint-clamp', '.peekable',
  '.meta b', '.lx', '.bh-slogan', '.exp-main b', '.fh-r span', '.rank-row b'
].join(',')
const peek = ref({ show: false, text: '', x: 0, y: 0 })
let peekTimer = null
let peekStart = null
let peekFired = false
function clearPeekTimer () { if (peekTimer) { clearTimeout(peekTimer); peekTimer = null } }
/* 兜底：不在上面名单里的文字（分类管理说明、导入包说明、我的页各种副标题……）
   只要它是"真的被裁掉了"，也照样长按能看全 —— 判断方式是看元素自己有没有溢出。 */
function isClipped (el) {
  if (!el || el.nodeType !== 1) return false
  const cs = getComputedStyle(el)
  if (cs.display === 'none' || cs.visibility === 'hidden') return false
  const ov = cs.overflow + ' ' + cs.overflowX + ' ' + cs.overflowY
  if (!/hidden|clip/.test(ov)) return false
  if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) return true
  /* 【坑】-webkit-line-clamp 的多行省略不会让 scrollHeight 变大（内容被裁在盒子里），
     所以临时把 clamp 摘掉量一次真实高度，量完立刻还原 —— 只在长按时做，不会引起平时重排 */
  const lc = parseInt(cs.webkitLineClamp || '0', 10)
  if (!lc) return false
  const bak = { display: el.style.display, clamp: el.style.webkitLineClamp, ov: el.style.overflow }
  try {
    el.style.display = 'block'
    el.style.webkitLineClamp = 'unset'
    el.style.overflow = 'visible'
    return el.scrollHeight > el.clientHeight + 1
  } finally {
    el.style.display = bak.display
    el.style.webkitLineClamp = bak.clamp
    el.style.overflow = bak.ov
  }
}
function nearestClipped (node) {
  let el = node && node.nodeType === 1 ? node : (node ? node.parentElement : null)
  for (let i = 0; el && el !== document.body && i < 5; i++, el = el.parentElement) {
    const txt = (el.innerText || '').trim()
    /* 只认"一小段被裁掉的文字"：整页容器/整张卡片也会溢出，不能拿来当全文对象 */
    if (txt && txt.length <= 300 && el.clientHeight <= 200 && isClipped(el)) return el
  }
  /* 再兜一层：手指落在整行/整张卡片上（没正好压在文字上）时，
     就找这张卡里那段被裁掉的文字 —— 卡片本身很矮，不会误抓到整页 */
  let box = node && node.nodeType === 1 ? node : (node ? node.parentElement : null)
  for (let i = 0; box && box !== document.body && i < 4; i++, box = box.parentElement) {
    if (box.clientHeight > 220 || !box.querySelectorAll) continue
    const leaf = [...box.querySelectorAll('b, span, em')].find(x => !x.children.length && isClipped(x))
    if (leaf) return leaf
  }
  return null
}
function onPeekDown (e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  let el = e.target && e.target.closest ? e.target.closest(PEEK_SELECTOR) : null
  if (!el) el = nearestClipped(e.target)
  if (!el) return
  /* 命中名单里的容器本身没溢出、但它的内层 <b>/<span> 被裁掉了（分类名、店铺名都是这种），
     就把全文对象换成真正被裁的那一层 */
  if (!isClipped(el) && el.querySelectorAll) {
    const inner = [...el.querySelectorAll('b, span, em')]
      .find(x => !x.children.length && isClipped(x))
    if (inner) el = inner
  }
  const full = (el.innerText || el.textContent || '').trim()
  if (!full) return
  /* 没被截断就不用弹（省得每次点都冒泡） */
  const clipped = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
  if (!clipped) return
  peekStart = { x: e.clientX, y: e.clientY }
  peekFired = false
  clearPeekTimer()
  peekTimer = setTimeout(() => {
    peekFired = true
    peek.value = { show: true, text: full, x: e.clientX, y: e.clientY }
    setTimeout(() => { peek.value = { ...peek.value, show: false } }, 2600)
  }, 420)
}
function onPeekMove (e) {
  if (!peekStart) return
  if (Math.abs(e.clientX - peekStart.x) > 12 || Math.abs(e.clientY - peekStart.y) > 12) clearPeekTimer()
}
function onPeekUp () { clearPeekTimer(); peekStart = null }
function onPeekClick (e) {
  if (!peekFired) return
  /* 长按已经展示过全文，这次"抬手"产生的 click 不该再进详情 */
  peekFired = false
  e.stopPropagation()
  e.preventDefault()
}

/** 主题落地：属性 + 缩放因子 */
const THEME_CACHE = 'stall3:themeCache'
function applyCachedTheme () {
  try {
    const c = JSON.parse(localStorage.getItem(THEME_CACHE) || '{}')
    if (!c) return
    if (c.dark !== undefined) document.documentElement.dataset.theme = c.dark ? 'dark' : 'light'
    if (c.themeColor) document.documentElement.dataset.color = c.themeColor
    if (c.fontScale) {
      document.body.style.setProperty('--app-zoom', String(c.fontScale))
      document.body.style.setProperty('--app-zoom-inv', String(1 / c.fontScale))
    }
  } catch (e) {}
}
applyCachedTheme()
function applyTheme () {
  const s = state.settings
  document.documentElement.dataset.theme = s.dark ? 'dark' : 'light'
  document.documentElement.dataset.color = s.themeColor || 'jade'
  const zoom = s.fontScale || 1
  document.body.style.setProperty('--app-zoom', String(zoom))
  /* 【字号】-body 的 zoom 会把 dvh 一起放大：特大字号下 90dvh 变成 108dvh，
     面板顶部（标题、关闭键）被顶出屏幕。给一个倒数，面板高度按它折回来 */
  document.body.style.setProperty('--app-zoom-inv', String(1 / zoom))
  /* 【主题】-Varlet 组件（去结算、新建店铺、确认弹窗）用的是它自己的 --color-primary，
     只改我们的 --jade 它们不会变色，这里把两套颜色接上，按钮才跟主题走 */
  const cs = getComputedStyle(document.documentElement)
  const jade = cs.getPropertyValue('--jade').trim() || '#0B6B62'
  const jadeSoft = cs.getPropertyValue('--jade-soft').trim() || '#DEF5F1'
  const root = document.documentElement
  root.style.setProperty('--color-primary', jade)
  root.style.setProperty('--color-primary-container', jadeSoft)
  root.style.setProperty('--color-on-primary', '#fff')
  root.style.setProperty('--color-on-primary-container', jade)
  try {
    localStorage.setItem(THEME_CACHE, JSON.stringify({ dark: !!s.dark, themeColor: s.themeColor || 'jade', fontScale: zoom }))
  } catch (e) {}
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    const css = getComputedStyle(document.documentElement).getPropertyValue('--jade').trim()
    if (css) meta.setAttribute('content', css)
  }
}

watch(
  () => [state.settings.dark, state.settings.themeColor, state.settings.fontScale, state.ready],
  applyTheme,
  { deep: true }
)

/* 【键盘】同步 visualViewport 高度到 CSS 变量：键盘弹出/收起、地址栏伸缩时，
   遮罩和仓库作业面板都能立刻跟着回位，避免半屏留白 */
function syncViewportHeight () {
  const vv = window.visualViewport
  const h = vv && vv.height ? vv.height : window.innerHeight
  document.documentElement.style.setProperty('--app-vh', Math.round(h) + 'px')
}
function onViewportResize () { syncViewportHeight() }
function onViewportFocusOut () { setTimeout(syncViewportHeight, 260) }

/* 【按钮防抖】全局只拦“同一个按钮 450ms 内第二次点击”，不拦数量加减/分类 tab：
   这些是连续操作，需要连点。异步保存/提交/刷新第二次被拦时给一下按压反馈。 */
const tapAt = new WeakMap()
const RAPID_SELECTOR = '.round, .tabs button, .pay-methods button, [data-rapid]'
/* 图片加载失败不要留破图/白框：直接隐藏，父容器已有底色或占位图案 */
function onGlobalImgError (e) {
  const img = e && e.target
  if (!img || img.tagName !== 'IMG') return
  img.classList.add('img-broken')
}

function onGlobalTapGuard (e) {
  const btn = e.target && e.target.closest ? e.target.closest('button') : null
  if (!btn || btn.disabled) return
  if (btn.matches(RAPID_SELECTOR)) return
  const now = Date.now()
  const last = tapAt.get(btn) || 0
  if (now - last < 450) {
    e.preventDefault()
    e.stopImmediatePropagation()
    btn.classList.add('tap-blocked')
    setTimeout(() => btn.classList.remove('tap-blocked'), 260)
    return
  }
  tapAt.set(btn, now)
  btn.classList.add('tap-pressed')
  setTimeout(() => btn.classList.remove('tap-pressed'), 180)
}

onMounted(async () => {
  /* 长按看全文：挂在 document 上，所有页面的省略文字都吃这一套，不用每处再包组件 */
  document.addEventListener('pointerdown', onPeekDown, true)
  document.addEventListener('pointermove', onPeekMove, true)
  document.addEventListener('error', onGlobalImgError, true)
  document.addEventListener('click', onGlobalTapGuard, true)
  document.addEventListener('pointerup', onPeekUp, true)
  document.addEventListener('pointercancel', onPeekUp, true)
  document.addEventListener('click', onPeekClick, true)
  syncViewportHeight()
  window.addEventListener('resize', onViewportResize)
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', onViewportResize)
    window.visualViewport.addEventListener('scroll', onViewportResize)
  }
  document.addEventListener('focusout', onViewportFocusOut, true)
  startBootTimer()
  const joining = !!(agentCodeFromUrl() || folderFromUrl().folderId)
  if (joining) joinMask.value = { show: true, text: '正在接入店主分享的店铺…', sub: '正在准备本机身份和数据，数据大时需要几秒' }
  try {
    await initApp({ agentCode: agentCodeFromUrl() })
    await bindFolderFromUrl()
    if (joinMask.value.show && joinMask.value.text === '正在接入店主分享的店铺…') {
      joinMask.value = { show: false, text: '', sub: '' }
    }
    agentPack.value = agentPackFromUrl()
    maybeAutoDownloadAgentPack()
    /* 【批量录入】-工具页用 ?open=import 跳回来时，先把页面切到商品库；
       商品页挂载后消费 pendingImport，自动打开导入弹层。 */
    const bootQuery = new URLSearchParams(location.search)
    if (bootQuery.get('open') === 'import') {
      history.replaceState(null, '', location.pathname + location.hash)
      if (!isAgent.value) {
        nav.pendingImport = true
        go('products')
      }
    }
  } catch (e) {
    joinMask.value = { show: false, text: '', sub: '' }
    state.storageErrors = [...state.storageErrors, String(e && e.message ? e.message : e)]
  }
  applyTheme()
  /* 缓存里的账号立刻写进 meta（不依赖 Authing 网络校验，导出包马上就能带 userId） */
  if (authUser.id || authUser.email) setAuthIdentity(authUser, { silent: true })
  /* 【用户层】-启动先用本地缓存把"登录的邮箱"显示出来，再后台向 Authing 校验；
     断网/校验失败都不影响开单，账本永远在本机 */
  restoreAuth().then(u => { if (u) setAuthIdentity(u, { silent: true }) }).catch(() => {})
  startTempAutoSync()
})

onBeforeUnmount(() => {
  stopTempAutoSync()
  window.removeEventListener('resize', onViewportResize)
  if (window.visualViewport) {
    window.visualViewport.removeEventListener('resize', onViewportResize)
    window.visualViewport.removeEventListener('scroll', onViewportResize)
  }
  document.removeEventListener('focusout', onViewportFocusOut, true)
  document.removeEventListener('pointerdown', onPeekDown, true)
  document.removeEventListener('pointermove', onPeekMove, true)
  document.removeEventListener('error', onGlobalImgError, true)
  document.removeEventListener('click', onGlobalTapGuard, true)
  document.removeEventListener('pointerup', onPeekUp, true)
  document.removeEventListener('pointercancel', onPeekUp, true)
  document.removeEventListener('click', onPeekClick, true)
  clearPeekTimer()
})
</script>

<template>
  <div class="shell">
    <!-- 平板 / 电脑：左侧常驻导航 -->
    <aside class="rail">
      <div class="rail-brand">
        <BrandMark :size="26" />
        <div>
          <b>{{ state.settings.shopName || '83摊盈助手' }}</b>
          <span>{{ isAgent ? '代理代卖点' : (activeStore ? activeStore.name : '未选店铺') }}</span>
        </div>
      </div>
      <button
        v-for="t in tabs"
        :key="t.key"
        :data-on="nav.view === t.key"
        @click="jump(t.key)"
      >
        <AppIcon :name="t.icon" :size="18" />
        {{ t.label }}
      </button>
      <div style="flex:1" />
      <div class="hint" style="padding:0 10px">
        数据存在本机<br>{{ state.storageKind || '' }}
      </div>
    </aside>

    <main class="main">
      <!-- 打开代理/共享链接：先遮罩 + 说明在干什么，接入完再放人进页面 -->
      <div v-if="joinMask.show" class="join-mask">
        <div class="join-box">
          <span class="join-spin" />
          <b>{{ joinMask.text }}</b>
          <p class="hint">{{ joinMask.sub }}</p>
        </div>
      </div>

      <div v-if="!state.ready" class="boot-screen">
        <div class="boot-art" aria-hidden="true" v-html="bootPosterSvg" />
        <div class="boot-card">
          <div class="boot-load-row">
            <BrandLoading :size="48" />
            <div>
              <b class="boot-status">正在打开本地仓库…</b>
              <div class="hint">{{ state.bootStep || state.storageKind || '探测存储中' }} · 已等 {{ bootElapsed }} 秒</div>
            </div>
          </div>
          <div class="boot-chips">
            <span>扫码开单</span><span>多店管货</span><span>离线可用</span>
          </div>
          <div v-if="bootElapsed >= 6" class="hint" style="margin-top:12px;line-height:1.8;max-width:310px;margin-left:auto;margin-right:auto">
            数据多时首次打开会久一点（几万条订单大约十几秒）。<br>
            如果等了很久，多半是另一个标签页还占着这个库，或者库正在被修复。
          </div>
          <button class="chip" style="margin-top:14px" @click="rescueOpen = true">打不开？点这里处理</button>
        </div>
      </div>

      <!-- 代理在新设备上打开短链接：这台上还没有店铺数据，给出三条明确的出路 -->
      <div v-else-if="state.agentNoData" class="page" style="padding-top:12vh">
        <div v-if="agentPack" class="card" style="margin-bottom:12px">
          <b style="font-size:16px">店主还上传了代理数据包</b>
          <p class="hint" style="margin-top:6px;line-height:1.8">
            下载后点下面的「选择店主给的数据文件」导入；导入时会把云群组凭证一起接上，之后可在「我的 → 数据同步与备份」里刷新。
          </p>
          <button class="q-btn jade" style="width:100%;margin-top:10px" @click="downloadAgentPack">下载代理数据包</button>
        </div>
        <div class="card">
          <b style="font-size:17px">{{ state.agentCodeError || '这台设备上还没有店铺数据' }}</b>
          <p class="hint" style="margin-top:8px;line-height:1.9">
            代理链接只带代理编号（和店主给的云群组凭证），账本数据要在这台设备上有一份才行：<br>
            · 最好让店主发你那个「代理入口 HTML」，用浏览器打开，数据会自动写进这台设备，然后直接进代理页；<br>
            · 也可以把店主导出的 .json 数据包选进来，一次就能用。
          </p>
          <button class="q-btn jade" style="width:100%;margin-top:12px" @click="pickDataFile">
            <span>选择店主给的数据文件</span>
          </button>
        </div>
      </div>
      <component :is="current.comp" v-else />

      <!-- 手机：底部导航 -->
      <!-- 切页时的轻遮罩：数据量大时才出现，不拦截操作太久 -->
      <!-- 打不开本地库时的抢救面板：说明原因 + 两条出路 -->
      <div v-if="rescueOpen && !state.ready" class="peek-mask" style="align-items:center;padding:0 16px">
        <div class="rescue-card">
          <b>本地库打不开（已等 {{ bootElapsed }} 秒）</b>
          <div class="hint" style="margin-top:8px;line-height:1.9">
            当前库：<span class="mono">{{ dbName }}</span><br>
            常见原因：① 另一个标签页 / 浏览器窗口还开着这个应用，占着库；② 数据很大，正在被浏览器整理；③ 浏览器存储被系统回收了一半。
          </div>
          <div v-if="errBox.list.length" class="hint" style="margin-top:8px;color:var(--clay);line-height:1.8">
            最近的报错：{{ errBox.list[0].text }}
          </div>
          <div class="rescue-acts">
            <button class="q-btn" @click="reloadPage">再试一次</button>
            <button class="q-btn danger" :disabled="wiping" @click="wipeAndReload">
              {{ wiping ? '正在清空…' : (wipeConfirm ? '确定清空并重开？' : '清空本机缓存') }}
            </button>
          </div>
          <div class="hint" style="margin-top:10px;line-height:1.8">
            清空只影响这台设备：会删掉这里的账本与本地键（其他设备和已导出的 .json 不受影响）。
            <template v-if="wipeConfirm">再点一次「确定清空并重开」才会真正执行。</template>
          </div>
          <div class="rescue-acts" style="margin-top:10px">
            <button class="chip" @click="rescueOpen = false">先不管，继续等</button>
            <button v-if="errBox.list.length" class="chip" @click="openErrors">看报错详情</button>
          </div>
        </div>
      </div>

      <!-- 错误面板：手机上唯一能看到控制台报错的地方 -->
      <div v-if="errOpen" class="peek-mask" style="padding:0 0 0;align-items:stretch" @click.self="errOpen = false">
        <div class="err-sheet">
          <header>
            <b>运行报错 · {{ errBox.list.length }} 条</b>
            <button class="icon-btn" aria-label="关闭" @click="errOpen = false"><AppIcon name="close" :size="18" /></button>
          </header>
          <div class="err-list">
            <div v-for="(e, i) in errBox.list" :key="i" class="err-row">
              <span class="err-kind">{{ e.kind }}</span>
              <span class="err-text">{{ e.text }}</span>
            </div>
            <div v-if="!errBox.list.length" class="hint" style="padding:14px">还没有报错。</div>
          </div>
          <div class="err-acts">
            <button class="chip" @click="copyErrors">{{ errCopyTip || '复制全部' }}</button>
            <button class="chip" @click="clearErrors()">清空</button>
          </div>
        </div>
      </div>

      <!-- 数字看全：点统计/仓库那些被压成「万」的金额，就在这里看完整数值 -->
      <NumberSheet />

      <!-- 云导出：上传反馈 + 1 小时下载链接；微信下载被拦时可复制去外部浏览器 -->
      <CloudExportSheet />

      <div v-if="viewBusy || nav.busy" class="view-busy" role="status" aria-live="polite">
        <div class="vb-card">
          <BrandLoading :size="62" />
          <b>{{ nav.busy || busyText }}</b>
          <span class="vb-hint">数据较多，正在处理，请稍候…</span>
        </div>
      </div>

      <!-- 控制台报错：只有真的出错才出现，避免平时挡视线 -->
      <button v-if="errBox.count && !errOpen" class="err-dot" aria-label="查看报错" @click="openErrors">
        <AppIcon name="alert" :size="16" /><span>{{ errBox.count }}</span>
      </button>

      <!-- 全局提示气泡：跟随主题、按类型区分颜色 -->
      <ToastHost />

      <!-- 开发模式：右下角 DEV 浮动按钮 + 手机控制台（默认不出现） -->
      <DevConsole v-if="devMode" />

      <!-- 长按省略文字后的全文气泡：点一下任意处就关 -->
      <div v-if="peek.show" class="peek-mask" @click="peek.show = false">
        <div class="peek-card" @click.stop="peek.show = false">
          {{ peek.text }}
          <span class="peek-tip">点任意处关闭</span>
        </div>
      </div>

      <nav v-if="state.ready" class="tabbar">
        <button
          v-for="t in mobileTabs"
          :key="t.key"
          :data-on="nav.view === t.key"
          @click="jump(t.key)"
        >
          <!-- 收银这一格用品牌图标（购物车图标和首页/收银台统一换成 logo） -->
          <BrandMark v-if="t.key === 'home'" :size="21" />
          <AppIcon v-else :name="t.icon" :size="21" />
          {{ t.label }}
        </button>
      </nav>
    </main>
  </div>
</template>
