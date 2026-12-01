/**
 * tempfile.org 云群组交换（纯前端）
 * --------------------------------------------------------------------------
 * 只做三件事：建云群组、往云群组里传文件、列云群组里的文件并给出下载地址。
 * 不做自动合并：tempfile 的 /download 没有 CORS 头，浏览器 fetch 读不到正文，
 * 所以「拉取」只能先尝试 fetch，失败就退化成「打开下载 + 手动导入」。
 *
 * 云群组凭证按店铺存在本机 localStorage，切店不会串：
 *   stall3:tempfile:<storeId> = { folderId, manageToken, title, expiresAt, url }
 *
 * 安全提醒：manageToken 等于这个云群组的读写钥匙，只存在本机，不要放进导出包/公开链接。
 */
import { getTempConfig } from './temp-config'

export const API_BASE = 'https://tempfile.org/api'
export const ORIGIN = 'https://tempfile.org'
const LS_PREFIX = 'stall3:tempfile:'
const TIMEOUT_MS = 20000
const REQ_LOG_KEY = 'stall3:tempfile:reqlog'
const QUOTA_KEY = 'stall3:tempfile:quota'
const REQ_WINDOW_MS = 60 * 60 * 1000
/* Cloudflare Worker 反向代理：只代理 tempfile 域名；默认留空走直连。
   Worker 不可达/跨域失败时自动回退直连，不能因为配了代理反而打不开。 */
function tempProxyBase () {
  try {
    const p = String(getTempConfig().proxyBase || '').trim().replace(/\/+$/, '')
    return /^https?:\/\//i.test(p) ? p : ''
  } catch (e) { return '' }
}
function proxiedUrl (url) {
  const base = tempProxyBase()
  if (!base || !/^https?:\/\//i.test(url) || !url.startsWith(ORIGIN) || url.startsWith(base)) return url
  return base + '/?url=' + encodeURIComponent(url)
}

/* 同一轮自动同步会多次 list/read 同一批文件；20s 列表缓存 + 90s 文件正文缓存，
   既减少 tempfile 请求，也能在控制台明确看到 HIT/MISS。 */
const LIST_CACHE_TTL_MS = 20 * 1000
const FILE_CACHE_TTL_MS = 5 * 60 * 1000
const FILE_CACHE_MAX = 80
const listCache = new Map()
const listInflight = new Map()
const fileCache = new Map()
const fileInflight = new Map()

const REASON_TEXT = {
  'list-files': '列目录',
  'list-files-fallback': '列目录兜底',
  'read-main': '读主文件',
  'read-main-legacy': '读旧主文件',
  'pull-member-pack': '下拉成员包',
  'pull-legacy-pack': '下拉旧包',
  'upload-main': '上传主文件',
  'upload-standalone': '上传独立包',
  'delete-file': '删除文件',
  'get-folder': '读云群组信息',
  'get-folder-with-token': '带 token 读云群组信息',
  'check-redirect-and-expiry': '检查续期与到期',
  'ensure-folder-before-main': '写主文件前确认云群组',
  'refresh-folder-info': '刷新云群组信息'
}
function translateReason (r) { return REASON_TEXT[String(r || '')] || r }
function cacheLog (event, detail) {
  try {
    const d = detail && typeof detail === 'object' && detail.reason
      ? { ...detail, reason: translateReason(detail.reason) }
      : detail
    console.info('[临时数据] ' + event, d || '')
  } catch (e) {}
}
function listKeyOf (cfg) {
  return String(cfg.folderId) + '|' + String(cfg.manageToken || '').slice(-8)
}
function listCacheKeyOf (cfg) { return listKeyOf(cfg) }
/** 上传/删除后让列表缓存失效；正文缓存按文件 URL，不受列表变化影响。 */
export function invalidateTempListCache (cfg) {
  if (!cfg || !cfg.folderId) return
  listCache.delete(listCacheKeyOf(cfg))
}
/* tempfile 的 expiryHours 小于 1 会被服务端按 1 小时处理（实测 0.1/0.3333 都返回 1h）。
   生产：店铺包 1 小时，代理/共享店初始包 6 小时；不要在页面上写不到 1 小时的时长。 */
export const MIN_EXPIRY_HOURS = 1
export const TEST_FOLDER_EXPIRY_HOURS = 1
export const TEST_PACK_EXPIRY_HOURS = 1
export const TEST_INITIAL_PACK_EXPIRY_HOURS = 1
export const PROD_FOLDER_EXPIRY_HOURS = 48
export const PROD_INITIAL_PACK_EXPIRY_HOURS = 6

/* 删除旧主文件/旧包只是清理，不是业务必须。已经过期、或只剩不到 3 分钟的文件
   不再主动打 DELETE：服务端可能已经回收，删除会返回 403，白白占一次请求名额。 */
export const TEMP_DELETE_SKIP_MS = 3 * 60 * 1000
export function nearTempExpiry (file, marginMs = TEMP_DELETE_SKIP_MS, fallbackExpiresAt = 0) {
  /* 文件夹列表接口只给 position，不逐文件给 expiryTime；云群组里的文件跟组一起到期，
     所以列表没带 expiresAt 时用组的 expiresAt 兜底，不能因为读不到就继续删。 */
  const exp = Number(file && file.expiresAt) || Number(fallbackExpiresAt) || 0
  return !!exp && exp <= Date.now() + Math.max(0, Number(marginMs) || 0)
}

/** 上传响应会带 X-RateLimit-*：这是同 IP 的真实额度，比本机计数更准 */
function recordQuota (res) {
  try {
    const limit = res.headers.get('X-RateLimit-Limit')
    const remaining = res.headers.get('X-RateLimit-Remaining')
    const reset = res.headers.get('X-RateLimit-Reset')
    if (remaining == null) return
    localStorage.setItem(QUOTA_KEY, JSON.stringify({
      limit: Number(limit) || 200,
      remaining: Number(remaining),
      resetAt: Number(reset) ? Number(reset) * 1000 : 0,
      at: Date.now()
    }))
  } catch (e) {}
}

/** 记录本机发出的 tempfile 请求；同一 IP 的多台设备会叠加，本机数字只作预警 */
function recordRequest () {
  try {
    let log = JSON.parse(localStorage.getItem(REQ_LOG_KEY) || '[]')
    if (!Array.isArray(log)) log = []
    const now = Date.now()
    log = log.filter(t => Number(t) > now - REQ_WINDOW_MS)
    log.push(now)
    if (log.length > 500) log = log.slice(-500)
    localStorage.setItem(REQ_LOG_KEY, JSON.stringify(log))
  } catch (e) {}
}

/** 本机近 1 小时 tempfile 请求数（近似同 IP；浏览器直接点下载不计入） */
export function tempRequestStats () {
  try {
    let log = JSON.parse(localStorage.getItem(REQ_LOG_KEY) || '[]')
    if (!Array.isArray(log)) log = []
    const now = Date.now()
    log = log.filter(t => Number(t) > now - REQ_WINDOW_MS)
    const oldest = log.length ? Math.min(...log.map(Number)) : now
    let quota = null
    try { quota = JSON.parse(localStorage.getItem(QUOTA_KEY) || 'null') } catch (e) {}
    return {
      count: log.length,
      limit: (quota && quota.limit) || 200,
      serverRemaining: quota && Number.isFinite(quota.remaining) ? quota.remaining : null,
      serverResetAt: (quota && quota.resetAt) || 0,
      resetAt: (quota && quota.resetAt) || (oldest + REQ_WINDOW_MS),
      resetInMs: Math.max(0, ((quota && quota.resetAt) || (oldest + REQ_WINDOW_MS)) - now)
    }
  } catch (e) {
    return { count: 0, limit: 200, serverRemaining: null, serverResetAt: 0, resetAt: Date.now(), resetInMs: 0 }
  }
}

export function resetTempRequestStats () {
  try { localStorage.removeItem(REQ_LOG_KEY) } catch (e) {}
}

/** 带超时的 fetch：tempfile 连不上时不要一直转圈 */
async function tfFetch (url, opts = {}) {
  recordRequest()
  const { timeoutMs = TIMEOUT_MS, logReason = '', ...fetchOpts } = opts
  /* 微信/QQ 内置浏览器会把同一个 URL 的 404 缓存一段时间；GET 默认绕过 HTTP 缓存，
     避免“云群组明明还在，却被上次的 404 一直卡住”。POST 不受影响。 */
  if (!fetchOpts.method || String(fetchOpts.method).toUpperCase() === 'GET') {
    if (!fetchOpts.cache) fetchOpts.cache = 'no-store'
  }
  const started = Date.now()
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : 0
  const requestUrl = proxiedUrl(url)
  try {
    let res
    try {
      res = await fetch(requestUrl, ctl ? { ...fetchOpts, signal: ctl.signal } : fetchOpts)
    } catch (e) {
      /* 配置了 Worker 但 Worker 不可达：同一请求立刻回退直连，不让用户被代理拖死。 */
      if (requestUrl !== url && !(ctl && ctl.signal && ctl.signal.aborted)) {
        cacheLog('Worker 代理失败，回退直连', { reason: logReason, url, error: e && e.message })
        res = await fetch(url, ctl ? { ...fetchOpts, signal: ctl.signal } : fetchOpts)
      } else {
        throw e
      }
    }
    recordQuota(res)
    cacheLog('请求 ' + (fetchOpts.method || 'GET') + ' ' + res.status, { reason: logReason, ms: Date.now() - started, url, proxy: requestUrl !== url })
    return res
  } catch (e) {
    cacheLog('请求失败', { reason: logReason, ms: Date.now() - started, url, error: e && e.message })
    if (e && e.name === 'AbortError') throw new Error('云端文件服务响应超时：检查网络后再试，本机数据没动')
    throw new Error('连不上云端文件服务：检查网络后再试，本机数据没动')
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function keyOf (storeId) {
  return LS_PREFIX + String(storeId || 'default')
}

/** 读本机保存的云群组凭证；没有/坏了返回 null */
export function loadFolder (storeId) {
  try {
    const raw = localStorage.getItem(keyOf(storeId))
    if (!raw) return null
    const cfg = JSON.parse(raw)
    if (!cfg || !cfg.folderId || !cfg.manageToken) return null
    return cfg
  } catch (e) { return null }
}

export function saveFolder (storeId, cfg) {
  try {
    localStorage.setItem(keyOf(storeId), JSON.stringify(cfg))
    return true
  } catch (e) { return false }
}

export function clearFolder (storeId) {
  try { localStorage.removeItem(keyOf(storeId)) } catch (e) {}
}

/** 删除 tempfile 上的整个云群组（含里面的文件）；解绑清理续期云群组时用。
 *  404 视为已删除，保证重复点击/已被服务端回收也能继续。 */
export async function deleteFolder (cfg) {
  if (!cfg || !cfg.folderId || !cfg.manageToken) return false
  const res = await tfFetch(API_BASE + '/folder/' + encodeURIComponent(cfg.folderId), {
    method: 'DELETE',
    headers: { 'X-Folder-Token': cfg.manageToken }
  })
  if (res.status === 404) return true
  if (!res.ok) {
    let json = null
    try { json = await res.json() } catch (e) {}
    throw apiError(json, res)
  }
  return true
}

/** 时间字段兼容 ISO / 秒 / 毫秒 */
function toTime (v) {
  if (!v) return 0
  if (typeof v === 'number') return v < 1e12 ? v * 1000 : v
  const n = Number(v)
  if (Number.isFinite(n) && n > 0) return n < 1e12 ? n * 1000 : n
  const t = Date.parse(v)
  return Number.isFinite(t) ? t : 0
}

function normalizeFolder (f) {
  if (!f) throw new Error('服务端没有返回云群组信息')
  const folderId = String(f.id || f.folderId || '')
  const manageToken = String(f.manageToken || f.token || '')
  if (!folderId || !manageToken) throw new Error('服务端返回的云群组缺少 id/token')
  return {
    folderId,
    manageToken,
    title: String(f.title || ''),
    url: String(f.url || (ORIGIN + '/folder/' + folderId)),
    expiresAt: toTime(f.expiryTime || f.expiresAt),
    createdAt: toTime(f.createdAt) || Date.now()
  }
}

const ERR_TEXT = {
  FOLDER_NOT_FOUND: '云端群组不存在或已过期',
  FOLDER_EXPIRED: '云端群组已过期',
  INVALID_TOKEN: '云群组密钥不对',
  UNAUTHORIZED: '云群组密钥不对',
  FOLDER_FORBIDDEN: '云群组密钥不对，或没有这个文件',
  FOLDER_FULL: '云端群组文件已满（最多 50 个）',
  FILE_TOO_LARGE: '单个文件超过 100MB',
  HTTP_429: '云端文件服务免费额度已用完，约 1 小时后恢复；本机数据没动',
  HTTP_403: '云端拒绝访问：云群组密钥可能已失效，或文件已不在这个组',
  'Invalid folder identifier': 'FolderId 格式不对'
}

function folderGoneError () {
  const e = new Error('云群组不存在或已过期')
  e.code = 'FOLDER_NOT_FOUND'
  e.status = 404
  return e
}

function apiError (json, res) {
  const code = String((json && (json.code || json.error)) || 'HTTP_' + res.status)
  const raw = String((json && (json.message || json.error)) || ('HTTP ' + res.status))
  const e = new Error(ERR_TEXT[code] || raw)
  e.code = code
  e.status = res.status
  return e
}

async function readJson (res) {
  const text = await res.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch (e) {}
  if (!res.ok || (json && json.success === false)) throw apiError(json, res)
  if (!json) throw new Error('云端文件服务返回异常，稍后重试；本机数据没动')
  return json
}

/** 新建云群组。测试阶段默认 1 小时；需要时可显式传 expiryHours */
export const DEFAULT_EXPIRY_HOURS = 1
export async function createFolder ({ title = '', expiryHours = DEFAULT_EXPIRY_HOURS } = {}) {
  const res = await tfFetch(API_BASE + '/folder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiryHours, title })
  })
  const json = await readJson(res)
  return normalizeFolder(json.folder || json.data || json)
}

function normalizeFile (f) {
  if (!f) return null
  const name = String(f.name || f.filename || '')
  if (!name) return null
  /* 上传/列表接口给的 url 是「文件页面」（HTML），真正 JSON 正文在 url + 'download'。
     旧代码直接把页面地址当下载地址，fetch 回来是 HTML，自动拉取看起来永远失败。 */
  let pageUrl = String(f.url || '')
  let downloadUrl = String(f.downloadUrl || '')
  if (pageUrl && !/^https?:\/\//i.test(pageUrl)) {
    try { pageUrl = new URL(pageUrl, ORIGIN).toString() } catch (e) {}
  }
  if (!downloadUrl && pageUrl) {
    /* 上传接口返回的页面地址可能已经带结尾斜杠：直接拼会得到 //download，
       服务端对双斜杠是 404，自动同步就会把 404 的 HTML 当文件正文解析。先去掉结尾斜杠。 */
    downloadUrl = pageUrl.replace(/\/+$/, '') + '/download'
  } else if (downloadUrl && !/^https?:\/\//i.test(downloadUrl)) {
    try { downloadUrl = new URL(downloadUrl, ORIGIN).toString() } catch (e) {}
  }
  /* 兼容有些节点直接给 .../download 或 .../download/ */
  downloadUrl = downloadUrl.replace(/\/{2,}download\/?$/, '/download').replace(/\/download\/$/, '/download')
  let createdAt = toTime(f.createdAt || f.created_at || f.uploadTime)
  /* 文件夹列表接口只给 position，不给上传时间；文件名里的 20261121-0925 是兜底时间 */
  if (!createdAt) {
    const m = name.match(/(\d{8})-(\d{4})/)
    if (m) {
      const y = m[1].slice(0, 4), mo = m[1].slice(4, 6), d = m[1].slice(6, 8)
      const hh = m[2].slice(0, 2), mm = m[2].slice(2, 4)
      const t = Date.parse(y + '-' + mo + '-' + d + 'T' + hh + ':' + mm + ':00')
      if (Number.isFinite(t)) createdAt = t
    }
  }
  return {
    id: String(f.id || ''),
    name,
    size: Number(f.size) || 0,
    url: pageUrl,
    downloadUrl,
    expiresAt: toTime(f.expiryTime || f.expiresAt),
    createdAt,
    position: Number(f.position) || 0
  }
}

/** 列出云群组里的文件 */
export async function listFiles (cfg, opts = {}) {
  if (!cfg || !cfg.folderId || !cfg.manageToken) throw new Error('还没有云群组凭证')
  const key = listCacheKeyOf(cfg)
  const ttl = Number(opts.ttlMs) > 0 ? Number(opts.ttlMs) : LIST_CACHE_TTL_MS
  const hit = listCache.get(key)
  if (!opts.force && hit && Date.now() - hit.at < ttl) {
    cacheLog('目录缓存命中', { reason: opts.reason || 'list-files', folderId: cfg.folderId, count: hit.list.length, ageMs: Date.now() - hit.at })
    return hit.list.map(f => ({ ...f }))
  }
  if (fileInflight.has('list:' + key)) return await fileInflight.get('list:' + key)
  const promise = (async () => {
    const started = Date.now()
    /* 末尾斜杠不是随手加的：tempfile 的 CDN 会把「无斜杠 /files」的 404 按路径缓存，
       之后即使云群组已经有文件，微信里仍然一直回 404；实测 /files/ 会绕过这个缓存，
       直接返回 count/files。先走带斜杠的地址，失败再退普通地址和云群组详情。 */
    const filesUrl = API_BASE + '/folder/' + encodeURIComponent(cfg.folderId) + '/files/'
    const filesPlainUrl = API_BASE + '/folder/' + encodeURIComponent(cfg.folderId) + '/files'
    const folderUrl = API_BASE + '/folder/' + encodeURIComponent(cfg.folderId) + '/'
    let res = await tfFetch(filesUrl, {
      logReason: opts.reason || 'list-files'
    })
    let json = null
    if (res.ok) {
      json = await readJson(res)
    } else if (res.status === 404) {
      cacheLog('目录路径 404，改用无斜杠/云群组详情兜底', { folderId: cfg.folderId, reason: opts.reason || 'list-files' })
      res = await tfFetch(filesPlainUrl, {
        logReason: 'list-files-fallback'
      })
      if (res.ok) {
        json = await readJson(res)
      } else if (res.status === 404) {
        res = await tfFetch(folderUrl, {
          logReason: 'list-files-fallback'
        })
        if (res.ok) json = await readJson(res)
      }
    }
    if (!res.ok) throw apiError(json, res)
    const folderJson = json && (json.folder || json.data || {})
    const list = json.files || (json.data && json.data.files) || (folderJson && folderJson.files) || (Array.isArray(json) ? json : [])
    const normalized = list.map(normalizeFile).filter(Boolean).filter(f => !/^__83-init/i.test(f.name))
    listCache.set(key, { at: Date.now(), list: normalized })
    cacheLog('目录请求完成', { reason: opts.reason || 'list-files', folderId: cfg.folderId, count: normalized.length, ms: Date.now() - started })
    return normalized.map(f => ({ ...f }))
  })()
  fileInflight.set('list:' + key, promise)
  try { return await promise } finally { fileInflight.delete('list:' + key) }
}

/** 读云群组信息（标题里存同步账本，所有拿到 token 的设备都能读） */
export async function getFolder (cfg, opts = {}) {
  if (!cfg || !cfg.folderId || !cfg.manageToken) throw new Error('还没有云群组凭证')
  /* 官方文档的 GET /api/folder/{id} 不要求 token；先不带 token 读标题，
     并用末尾斜杠绕过 CDN 对旧 404 的路径缓存。 */
  let res = await tfFetch(API_BASE + '/folder/' + encodeURIComponent(cfg.folderId) + '/', {
    logReason: opts.reason || 'get-folder'
  })
  if (!res.ok && res.status === 404) {
    /* 本机已知已过期就不要再带 token 补一次 404：过期组已经回收，补请求只会多一条 404。 */
    if (cfg.expiresAt && Number(cfg.expiresAt) + 60 * 1000 < Date.now()) throw folderGoneError()
    /* 再带 token 试一次：部分节点/旧版本可能要求 token；仍 404 才按空云群组处理 */
    res = await tfFetch(API_BASE + '/folder/' + encodeURIComponent(cfg.folderId), {
      headers: { 'X-Folder-Token': cfg.manageToken },
      logReason: opts.reason || 'get-folder-with-token'
    })
  }
  if (!res.ok && res.status === 404) {
    /* 云群组刚建、还没文件时可能返回 404。只要本机记录的到期时间还没到，
       就返回一个“空云群组”占位，让主文件/数据包先传上去，避免刷新直接被判过期。 */
    if (!cfg.expiresAt || Number(cfg.expiresAt) > Date.now()) {
      return {
        folderId: cfg.folderId,
        manageToken: cfg.manageToken,
        title: String(cfg.title || ''),
        url: String(cfg.url || (ORIGIN + '/folder/' + cfg.folderId)),
        expiresAt: Number(cfg.expiresAt) || 0,
        createdAt: Number(cfg.createdAt) || Date.now(),
        empty: true
      }
    }
    throw folderGoneError()
  }
  const json = await readJson(res)
  /* GET 云群组信息不返回 manageToken，用本机保存的补上 */
  return normalizeFolder({ ...(json.folder || json.data || json), manageToken: cfg.manageToken })
}

/** 改云群组标题（只用来写同步账本，不改本机显示的友好标题） */
export async function renameFolder (cfg, title) {
  if (!cfg || !cfg.folderId || !cfg.manageToken) throw new Error('还没有云群组凭证')
  const text = String(title || '').slice(0, 80)
  const res = await tfFetch(API_BASE + '/folder/' + encodeURIComponent(cfg.folderId), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'X-Folder-Token': cfg.manageToken
    },
    body: JSON.stringify({ title: text })
  })
  return await readJson(res)
}

/** 上传一个 File/Blob 到云群组 */
function normalizeUploadResult (json, fallbackName) {
  const raw = (json && json.files && json.files[0]) || (json && json.data && json.data.files && json.data.files[0]) || null
  if (!raw) throw new Error('上传接口没有返回文件信息')
  return normalizeFile({ ...raw, name: raw.name || fallbackName })
}

/** 上传一个 File/Blob 到云群组（只给主文件用；这里只负责传，主文件登记在 store/app.js）。 */
export async function uploadFile (cfg, file) {
  if (!cfg || !cfg.folderId || !cfg.manageToken) throw new Error('还没有云群组凭证')
  if (!file) throw new Error('没有要上传的文件')
  function makeBody () {
    const fd = new FormData()
    fd.append('files', file, file.name || ('83-sync-' + Date.now() + '.json'))
    /* 云群组凭证放进 multipart 表单，代替 X-Folder-Id / X-Folder-Token 请求头。
       微信内置浏览器里，自定义头会触发 CORS 预检，预检失败就表现为 POST
       Failed to fetch；独立包上传没带头，所以一直是成功的。 */
    fd.append('folderId', cfg.folderId)
    fd.append('folderToken', cfg.manageToken)
    return fd
  }
  async function doUpload () {
    const res = await tfFetch(API_BASE + '/upload/local', {
      method: 'POST',
      body: makeBody(),
      timeoutMs: 45000,
      logReason: 'upload-main'
    })
    const json = await readJson(res)
    return normalizeUploadResult(json, file.name)
  }
  let info
  try {
    info = await doUpload()
  } catch (e) {
    /* 只对网络层失败重试一次；HTTP 4xx/5xx 已经拿到响应，不重复上传。
       第一次用表单字段是主路径，失败后仍用表单字段（不带任何自定义头）再试，
       避免微信把预检失败缓存下来。 */
    if (e && e.name === 'AbortError') throw e
    if (e && e.status) throw e
    await new Promise(r => setTimeout(r, 450))
    info = await doUpload()
  }
  invalidateTempListCache(cfg)
  cacheLog('主文件上传完成', { fileId: info.id, name: info.name })
  return info
}

/**
 * 独立单文件上传：不带 X-Folder-Id / X-Folder-Token，文件不属于任何云群组。
 * 返回 { id, name, size, url, downloadUrl, expiresAt }；链接和到期时间写进主文件。
 * 云群组不参与，所以不会占云群组 50 个文件名额，也不会因为云群组过期被一起回收。
 */
export async function uploadStandaloneFile (file, { expiryHours = TEST_PACK_EXPIRY_HOURS, timeoutMs = 45000 } = {}) {
  if (!file) throw new Error('没有要上传的文件')
  const fd = new FormData()
  const name = file.name || ('83-pack-' + Date.now() + '.json')
  fd.append('files', file, name)
  /* 服务端最小 1 小时；小于 1 的值不传，避免显示时长和实际不符。 */
  const hours = Math.max(MIN_EXPIRY_HOURS, Number(expiryHours) || MIN_EXPIRY_HOURS)
  fd.append('expiryHours', String(hours))
  const res = await tfFetch(API_BASE + '/upload/local', {
    method: 'POST',
    body: fd,
    timeoutMs,
    logReason: 'upload-standalone'
  })
  const json = await readJson(res)
  const info = normalizeUploadResult(json, name)
  cacheLog('数据包已上传', { fileId: info.id, name: info.name, expiryHours: hours })
  return info
}

/** 删除云群组里的一个文件（刷新主文件时先删旧版，避免同名文件越堆越多） */
export async function deleteFile (cfg, fileId) {
  if (!cfg || !cfg.folderId || !cfg.manageToken) throw new Error('还没有云群组凭证')
  if (!fileId) throw new Error('缺少文件 id')
  const res = await tfFetch(API_BASE + '/file/' + encodeURIComponent(fileId), {
    method: 'DELETE',
    headers: {
      'X-Folder-Id': cfg.folderId,
      'X-Folder-Token': cfg.manageToken
    },
    logReason: 'delete-file'
  })
  if (res.status === 404) {
    invalidateTempListCache(cfg)
    cacheLog('文件已不存在，跳过删除', { fileId, reason: '已被别人/服务端删除' })
    return { ok: true, missing: true }
  }
  const json = await readJson(res)
  invalidateTempListCache(cfg)
  cacheLog('文件已删除', { fileId })
  return json
}

/** 把用户输入的「同步码」还原成独立文件信息。
 *  支持只填文件 id（如 abc123），也支持整条 https://tempfile.org/abc123/download。
 *  独立包不属于任何云群组，拿 id 就能拼出下载地址。 */
export function standaloneFileFromCode (raw) {
  let text = String(raw || '').trim()
  if (!text) throw new Error('先填同步码')
  /* 粘贴整段分享文字时，优先抓「同步码：xxxx」后面的值 */
  const labeled = text.match(/(?:同步码|同步码文件|code)\s*[:：=]\s*([A-Za-z0-9_-]{5,})/i)
  if (labeled) text = labeled[1]
  let id = text
  if (/^https?:\/\//i.test(text)) {
    try {
      const u = new URL(text)
      const parts = u.pathname.split('/').filter(Boolean).filter(x => x !== 'download')
      id = parts[parts.length - 1] || ''
    } catch (e) { id = '' }
  } else {
    const token = text.match(/([A-Za-z0-9_-]{5,})/)
    id = token ? token[1] : ''
  }
  if (!/^[A-Za-z0-9_-]{5,}$/.test(id)) throw new Error('同步码格式不对：应该是一串字母数字')
  return {
    id,
    name: id + '.json',
    url: ORIGIN + '/' + id,
    downloadUrl: ORIGIN + '/' + id + '/download',
    reason: 'read-sync-code'
  }
}

/**
 * 尝试读文件正文。
 * tempfile 的下载接口没有 CORS：这里可能抛 TypeError: Failed to fetch。
 * 调用方必须准备「打开下载 + 手动导入」的退路。
 */
export async function fetchFileText (file, opts = {}) {
  if (!file || !file.downloadUrl) throw new Error('这个文件没有下载地址')
  const url = String(file.downloadUrl)
  const key = url
  const ttl = Number(opts.ttlMs) > 0 ? Number(opts.ttlMs) : FILE_CACHE_TTL_MS
  const hit = fileCache.get(key)
  if (!opts.force && hit && Date.now() - hit.at < ttl) {
    cacheLog('文件缓存命中', { reason: file.reason || opts.reason || 'read-file', name: file.name || '', url, ageMs: Date.now() - hit.at })
    return hit.text
  }
  if (fileInflight.has('file:' + key)) {
    cacheLog('等待同一文件请求', { reason: file.reason || opts.reason || 'read-file', url })
    return await fileInflight.get('file:' + key)
  }
  const promise = (async () => {
    const started = Date.now()
    /* 下载地址也加末尾斜杠，绕开微信对旧 URL 的 404 缓存；
       正文缓存的 key 仍用原地址，命中缓存不受影响。 */
    const requestUrl = /\/download(\?.*)?$/.test(url) ? url.replace(/\/download(\?.*)?$/, '/download/$1') : url
    const res = await tfFetch(requestUrl, { mode: 'cors', logReason: file.reason || opts.reason || 'read-file' })
    if (!res.ok) throw new Error('云端文件下载失败（HTTP ' + res.status + '），稍后重试')
    const text = await res.text()
    if (text) {
      fileCache.set(key, { at: Date.now(), text })
      if (fileCache.size > FILE_CACHE_MAX) {
        const oldest = [...fileCache.entries()].sort((a, b) => a[1].at - b[1].at)[0]
        if (oldest) fileCache.delete(oldest[0])
      }
    }
    cacheLog('文件下载完成', { reason: file.reason || opts.reason || 'read-file', name: file.name || '', url, bytes: text.length, ms: Date.now() - started })
    return text
  })()
  fileInflight.set('file:' + key, promise)
  try { return await promise } finally { fileInflight.delete('file:' + key) }
}

function pickShareValue (text, labels) {
  const re = new RegExp('(?:' + labels + ')\\s*[:：=]\\s*([^\\s,，;；]+)', 'i')
  const m = String(text || '').match(re)
  return m ? String(m[1] || '').replace(/[。，,;；]+$/, '') : ''
}

/** 识别复制来的云群组信息：支持带标签的文本、JSON、tempfile 链接，以及只有两行的简写。
    返回 { folderId, manageToken }，识别不到就留空，由页面提示。 */
export function parseFolderShareText (raw) {
  const text = String(raw || '').trim()
  if (!text) return { folderId: '', manageToken: '' }
  try {
    const j = JSON.parse(text)
    if (j && (j.folderId || j.id) && (j.manageToken || j.token)) {
      return { folderId: String(j.folderId || j.id), manageToken: String(j.manageToken || j.token) }
    }
  } catch (e) {}
  let folderId = pickShareValue(text, 'folder\\s*id|folderId|云群组\\s*id|云群组ID|folder')
  let manageToken = pickShareValue(text, 'manage\\s*token|manageToken|token|令牌')
  if (!folderId) {
    const u = text.match(/tempfile\.org\/([A-Za-z0-9_-]{6,})/i)
    if (u) folderId = u[1]
  }
  if (!folderId) {
    /* 兼容只复制了两行的纯文本：第一行 id，第二行 token */
    const lines = text.split(/\r?\n/).map(x => x.trim()).filter(Boolean)
    const plain = lines.filter(x => !/[:：=]/.test(x) && !/^https?:/i.test(x))
    if (plain.length >= 2) {
      folderId = plain[0]
      manageToken = plain[1]
    }
  }
  return { folderId, manageToken }
}

/** 分享信息：只给同一家店的人，别发群/公开链接 */
export function folderShareText (cfg) {
  if (!cfg) return ''
  return [
    '83摊盈助手 · 云群组信息',
    'FolderId: ' + cfg.folderId,
    'ManageToken: ' + cfg.manageToken,
    '到期: ' + (cfg.expiresAt ? new Date(cfg.expiresAt).toLocaleString() : DEFAULT_EXPIRY_HOURS + ' 小时内'),
    '提示：这串 token 等于云群组钥匙，只发给本店的人。'
  ].join('\n')
}
