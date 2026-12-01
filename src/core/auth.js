/**
 * 用户层：Authing 邮箱账号
 * --------------------------------------------------------------------------
 * 原则：
 *   1. 登录是"可选的用户层"，不挡离线开单；没网也能继续用本机账本。
 *   2. 登录后以 Authing 的 userId（sub）作为跨设备/跨人的唯一标识，
 *      导出包、同步包、店铺包、代理包都会带上这个 id，方便追溯"这包是谁的"。
 *   3. 前端绝不出现 secret；只带 appId / appHost，SDK 走 CDN 按需加载，
 *      不登录就不下载，不拖慢冷启动。
 */
import { reactive } from 'vue'

const APP_ID = '6afb07986daf99713b127fe3'
const APP_HOST = 'https://8-3.authing.cn'
const CDN = 'https://cdn.jsdelivr.net/npm/authing-js-sdk@4.23.55/build/browser/index.min.js'
const CACHE = 'stall3:authUser'
/* Authing 浏览器 SDK 把 accessToken 存在这个固定 key；注销账号的 v3 REST 接口要用它。
   浏览器 SDK 存的是裸 token，但调用 v3 认证接口时必须自己拼 "Bearer " 前缀。 */
const TOKEN_KEY = '_authing_token'

/** 已登录用户（缓存优先，断网时仍能显示"上次登录的邮箱"） */
export const authUser = reactive(readCache() || {})
export const authState = reactive({ ready: false, busy: false, error: '', online: false })

/* ---------------- 会员等级 ----------------
 * Authing 里挂在 user.customData.role 上，前端只读，不写回。
 *   （没这个字段 / 写了别的值）→ 普通用户：全部基础功能，多维度报表可预览不可导出
 *   member → 普通会员：多维度报表 Excel（10 张表）
 *   vip    → 高级会员：再多一份 PDF 经营分析
 *   svip   → 白银会员：全部 + 优先答疑 / 新功能先试
 * rank 用来比较，权限判断只认 rank，不认具体字符串，改名字不影响功能。
 */
/* 会员系统总开关：false = 先不启用。等级定义、Authing role 解析都留着，
   只是不做任何导出拦截、也不在「我的」页露会员卡——等运营方案定了把这里改 true 即可。 */
export const MEMBER_ENABLED = false

export const MEMBER_LEVELS = [
  {
    key: '',
    role: 'free',
    name: '普通用户',
    rank: 0,
    tone: 'free',
    tag: '免费',
    perks: ['收银、商品、库存、统计全都能用', '导出 CSV 八段表', '多维度报表只能预览，导出需会员']
  },
  {
    key: 'member',
    role: 'member',
    name: '普通会员',
    rank: 1,
    tone: 'member',
    tag: 'member',
    perks: ['多维度报表 Excel（10 张表，带看板）', '每日 / 商品 / 分类 / 时段 / 收款全维度', '基础答疑']
  },
  {
    key: 'vip',
    role: 'vip',
    name: '高级会员',
    rank: 2,
    tone: 'vip',
    tag: 'vip',
    perks: ['普通会员全部权益', '多维度报表 PDF（封面 + 图表 + 明细）', '优先答疑']
  },
  {
    key: 'svip',
    role: 'svip',
    name: '白银会员',
    rank: 3,
    tone: 'svip',
    tag: 'svip',
    perks: ['高级会员全部权益', '新功能先试（代理对账 / 多店汇总优先开）', '一对一远程协助']
  }
]

/* Authing 后台可能写成大小写、全角、或者顺手填了别名，这里都收进来 */
const ROLE_ALIAS = {
  member: 'member', basic: 'member', plus: 'member', bronze: 'member', normal: 'member',
  vip: 'vip', pro: 'vip', premium: 'vip', silver: 'vip', advanced: 'vip',
  svip: 'svip', s_vip: 'svip', super: 'svip', supervip: 'svip', gold: 'svip', diamond: 'svip'
}

/** 从 Authing 用户对象里读 customData.role；读不到就返回 ''（普通用户） */
export function roleOf (u) {
  const cd = (u && (u.customData || u.customdata)) || {}
  const raw = cd.role != null ? cd.role : (cd.Role != null ? cd.Role : (u && u.role))
  const k = String(raw == null ? '' : raw).trim().toLowerCase().replace(/[\s　-]/g, '')
  return ROLE_ALIAS[k] || ''
}

/** role → 等级对象，未知一律普通用户 */
export function levelOf (role) {
  const k = String(role || '').trim().toLowerCase()
  return MEMBER_LEVELS.find(l => l.key === k) || MEMBER_LEVELS[0]
}

/** 当前登录账号的等级（没登录也按普通用户） */
export function currentLevel () {
  return levelOf(authUser.role)
}

/* 哪个功能要哪一级：只写需要会员的那几个，其余默认放开 */
const FEATURE_LEVEL = { reportXlsx: 'member', reportPdf: 'vip' }

/** 能不能用某个会员功能 */
export function canUse (feature) {
  if (!MEMBER_ENABLED) return true
  const need = FEATURE_LEVEL[feature]
  if (!need) return true
  return currentLevel().rank >= levelOf(need).rank
}

/** 这个功能需要哪一级（用于提示文案） */
export function needLevelName (feature) {
  const need = FEATURE_LEVEL[feature]
  return need ? levelOf(need).name : ''
}

function readCache () {
  try {
    const raw = localStorage.getItem(CACHE)
    return raw ? JSON.parse(raw) : null
  } catch (e) { return null }
}
function writeCache (u) {
  try {
    if (u) localStorage.setItem(CACHE, JSON.stringify(u))
    else localStorage.removeItem(CACHE)
  } catch (e) { /* 隐私模式写不了就只留内存 */ }
}
function applyUser (u) {
  const next = u ? normalizeUser(u) : null
  Object.keys(authUser).forEach(k => { delete authUser[k] })
  if (next) Object.assign(authUser, next)
  writeCache(next)
  return next
}

/** Authing 不同版本返回字段不完全一样，统一成 id / email / name */
export function normalizeUser (u) {
  if (!u) return null
  const id = u.sub || u.userId || u.id || u._id || ''
  const email = u.email || ''
  const name = u.nickname || u.name || u.username || email || ''
  if (!id && !email) return null
  /* role 一起存进缓存：断网时徽标和导出权限不至于忽然降级 */
  return { id: String(id || email), email, name, role: roleOf(u) }
}

/** 登录态同步进 meta，数据包导出时就能带上 userId */
export function authPack () {
  if (!authUser.id && !authUser.email) return null
  return { id: authUser.id || authUser.email, email: authUser.email || '' }
}

let sdkPromise = null
function loadSdk () {
  if (window.Authing && window.Authing.AuthenticationClient) return Promise.resolve(window.Authing)
  if (sdkPromise) return sdkPromise
  sdkPromise = new Promise((resolve, reject) => {
    const old = document.getElementById('authing-sdk')
    if (old) old.remove()
    const s = document.createElement('script')
    s.id = 'authing-sdk'
    s.src = CDN
    s.async = true
    s.onload = () => resolve(window.Authing)
    s.onerror = () => { sdkPromise = null; reject(new Error('认证服务加载失败，请检查网络后重试')) }
    document.head.appendChild(s)
    setTimeout(() => { if (!window.Authing) { sdkPromise = null; reject(new Error('认证服务加载超时，请检查网络')) } }, 15000)
  })
  return sdkPromise
}
async function client () {
  const Authing = await loadSdk()
  if (!Authing || !Authing.AuthenticationClient) throw new Error('认证组件不可用')
  return new Authing.AuthenticationClient({
    appId: APP_ID,
    appHost: APP_HOST,
    tokenEndPointAuthMethod: 'none'
  })
}

/** 启动恢复：先用缓存显示，再向 Authing 校验一次（失败不清本地账本） */
export async function restoreAuth () {
  const cached = readCache()
  if (cached) applyUser(cached)
  /* 没登录过就不下载 585KB 的 SDK：登录是可选层，不能拖慢冷启动 */
  if (!cached) { authState.ready = true; return null }
  try {
    const c = await client()
    const u = await c.getCurrentUser()
    if (u) applyUser(u)
    authState.online = true
  } catch (e) {
    /* 网络失败/未登录都保持缓存身份，离线照样能开单 */
    authState.online = false
  } finally {
    authState.ready = true
  }
  return authUser.id ? { ...authUser } : null
}

/**
 * 重新拉一次当前用户资料：会员角色改了之后，不用退出重登就能刷出新等级。
 * 失败时保持原缓存（离线不该把人降级）。
 */
export async function refreshAuthProfile () {
  if (!authUser.id && !authUser.email) return currentLevel()
  try {
    const c = await client()
    const u = await c.getCurrentUser()
    if (u) { applyUser(u); authState.online = true }
  } catch (e) { authState.online = false }
  return currentLevel()
}

async function run (fn) {
  authState.busy = true
  authState.error = ''
  try { return await fn() } catch (e) {
    authState.error = friendly(e)
    throw e
  } finally { authState.busy = false }
}

function friendly (e) {
  const code = e && e.code
  const msg = e && e.message ? e.message : '操作失败'
  if (code === 2004) return '这个邮箱还没注册过，先点「注册」'
  if (code === 2026) return '这个邮箱已经注册过了，直接登录即可'
  if (code === 2003) return '邮箱格式不对，检查一下'
  if (code === 1576) return '该账号没有这个应用的登录权限，请在 Authing 控制台把访问授权改成「允许所有用户」'
  if (/password/i.test(msg)) return '邮箱或密码不对，再检查一下'
  return msg
}

/** 邮箱密码登录 */
export async function loginEmail (email, password) {
  return run(async () => {
    const c = await client()
    const res = await c.loginByEmail(String(email || '').trim(), String(password || ''))
    let u = null
    try { u = await c.getCurrentUser() } catch (e) { u = null }
    u = normalizeUser(u || res)
    if (!u) throw new Error('登录成功但没拿到用户信息，请重试')
    applyUser(u)
    return u
  })
}

/** 邮箱注册；注册后尝试直接登录，需要邮箱验证时会提示去验证 */
export async function registerEmail (email, password, profile) {
  return run(async () => {
    const c = await client()
    const prof = profile && Object.keys(profile).length ? profile : undefined
    await c.registerByEmail(String(email || '').trim(), String(password || ''), prof)
    try {
      const res = await c.loginByEmail(String(email || '').trim(), String(password || ''))
      let u = null
      try { u = await c.getCurrentUser() } catch (e) { u = null }
      u = normalizeUser(u || res)
      if (u) { applyUser(u); return { user: u, needVerify: false } }
    } catch (e) { /* 需要邮箱验证时先不让登录，走下面的提示 */ }
    return { user: null, needVerify: true }
  })
}

/** 本地用户名：登录/注册时填的老板昵称，先记在账号缓存上，界面立刻能显示 */
export function setAuthDisplayName (name) {
  const v = String(name || '').trim()
  if (!v) return
  authUser.name = v
  writeCache({ ...authUser })
}

/** 从 Authing 用户信息里取「真正的昵称」：normalizeUser 在没有昵称时会回退成邮箱，这里不能把邮箱当昵称 */
export function authNicknameOf (u) {
  const name = String((u && u.name) || '').trim()
  const email = String((u && u.email) || '').trim()
  if (!name || name === email) return ''
  return name
}

/**
 * 把昵称写回 Authing（终端用户身份，需已登录）。
 * 成功后会同步更新本地账号缓存；失败时抛出原始错误，由调用方决定是否只保留本机昵称。
 */
export async function updateAuthNickname (name) {
  const v = String(name || '').trim()
  if (!v) throw new Error('昵称不能为空')
  const c = await client()
  if (typeof c.updateProfile !== 'function') throw new Error('当前认证组件不支持修改昵称')
  await c.updateProfile({ nickname: v })
  setAuthDisplayName(v)
  return v
}

/** 退出登录：只清账号层，本机账本一条不动 */
export async function logoutAuth () {
  try {
    const c = await client()
    await c.logout()
  } catch (e) { /* 没网也允许本地退出 */ }
  applyUser(null)
  try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem('_authing_user') } catch (e) {}
  authState.error = ''
  return true
}

/* ---------------- 注销 Authing 账号 ----------------
 * Authing 的「注销账号」是两步：先验证密码换 deleteAccountToken（60 秒有效），
 * 再拿 token 真正删除。前端不能放 user pool secret，所以走 v3 认证接口 + 当前用户 accessToken。
 * 接口失败时 Authing 仍返回 HTTP 200，必须看 statusCode，不能只看 fetch 是否 resolve。
 */
async function authPost (path, body, token) {
  let res
  try {
    res = await fetch(APP_HOST + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-authing-app-id': APP_ID,
        authorization: 'Bearer ' + token
      },
      body: JSON.stringify(body)
    })
  } catch (e) {
    throw new Error('连不上 Authing，请检查网络后重试')
  }
  let data = null
  try { data = await res.json() } catch (e) { data = null }
  if (!res.ok || !data || data.statusCode !== 200) {
    const e = new Error((data && (data.message || data.error)) || '注销请求失败')
    e.code = data && data.apiCode
    throw e
  }
  return data
}

/**
 * 永久注销当前 Authing 账号（不可恢复）。
 * @param {string} password 当前账号密码，用于换取 deleteAccountToken；不把密码写进任何本地存储
 * 本机账本不删：账号只是身份层，注销后仍能离线开单；要清本机数据请另外用「清空全部」。
 */
export async function deleteAuthAccount (password) {
  return run(async () => {
    const pwd = String(password || '')
    if (!pwd) throw new Error('请输入当前账号密码')
    const email = authUser.email
    if (!email) throw new Error('当前账号没有邮箱，无法用密码验证注销')
    let token = ''
    try { token = localStorage.getItem(TOKEN_KEY) || '' } catch (e) { token = '' }
    const verifyBody = {
      verifyMethod: 'PASSWORD',
      passwordPayload: { password: pwd, passwordEncryptType: 'none' }
    }
    let verify = null
    try {
      if (!token) throw new Error('no-token')
      verify = await authPost('/api/v3/verify-delete-account-request', verifyBody, token)
    } catch (e) {
      /* 缓存 token 过期 / 没 token：用密码重新登录换新 token 再验证一次。
         密码错误时重新登录也会失败，直接抛登录错误，不会误删。 */
      await loginEmail(email, pwd)
      try { token = localStorage.getItem(TOKEN_KEY) || '' } catch (err) { token = '' }
      if (!token) throw new Error('登录状态已失效，请重新登录后再注销')
      verify = await authPost('/api/v3/verify-delete-account-request', verifyBody, token)
    }
    const deleteToken = verify && verify.data && verify.data.deleteAccountToken
    if (!deleteToken) throw new Error('没拿到注销凭证，请稍后重试')
    await authPost('/api/v3/delete-account', { deleteAccountToken: deleteToken }, token)
    /* 账号已经删除：立刻清掉本地身份与 SDK token，避免界面还显示已登录 */
    applyUser(null)
    try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem('_authing_user') } catch (e) {}
    authState.online = false
    return true
  })
}
