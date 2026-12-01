/**
 * tempfile 自动同步引擎（App 级，不依赖「我的」页面是否打开）
 * --------------------------------------------------------------------------
 * v3 规则：
 * - 分组文件夹里只有主文件；店铺包/初始包走独立单文件上传，链接写进主文件。
 * - 主文件按成员 code 合并；同一个人只覆盖自己的 pack，不覆盖别人。
 * - 现场默认：云群组/主文件 48 小时，店铺包 1 小时，初始包 6 小时，自动同步 15 分钟一轮；
 *   自动一轮里先上传，等 40 秒再下拉，避免两个请求挤在一起。
 * - 任何前台操作/切店/页面隐藏，都中断当前这一整轮自动同步。
 */
import {
  state, activeStore, isAgent, exportStorePackReady, importStorePack, importStorePackLight,
  syncTempLedger, isTempMainFile, tempUploadTag, tempMemberCode,
  syncTempMainFile, writeTempMainFile, dataRev, readTempMainCopies, retargetAgentPack, flush,
  applyTempGroupPolicy
} from './app'
import {
  loadFolder, saveFolder, listFiles, uploadFile, deleteFile, fetchFileText,
  createFolder, getFolder, renameFolder, uploadStandaloneFile, API_BASE, ORIGIN, nearTempExpiry
} from '../core/tempfile'
import { ledgerAckTime } from '../core/temp-ledger'
import { packageTag, legacyOwnPackage, parseFolderRedirect, folderRedirectTitle, tempFileLabel } from '../core/temp-package'
import { mergeMainCopies, mainPullState, isMemberCode, OWNER_CODE } from '../core/temp-main'
import { getTempConfig, setTempConfig, installTempConfigConsole } from '../core/temp-config'
/* 压缩/解压/JSON 解析都挪到 Worker 里跑：同步这几十毫秒不再卡收银的手感 */
import { encodePack, decodePack } from '../core/sync-codec'
import { autoExtractAndUpload, autoFetchPack } from '../core/auto-sync-worker'
import { currentDbName } from '../api'
import { authPack } from '../core/auth'

/* 当前构建版本：升级后第一次同步强制重传一次。
   否则数据版本没变，旧逻辑会认为「1 小时内传过」直接跳过，
   代理手机升级了却还在用升级前那个空壳包，店主永远合并不到。 */
export const APP_BUILD = '3.13.1'

/* 兼容导出：真实间隔一律读 getTempConfig()，生产默认 15 分钟。 */
export const AUTO_SYNC_MS = 15 * 60 * 1000
export const MAIN_SYNC_MS = 15 * 60 * 1000
export const PACK_TTL_MS = 1 * 60 * 60 * 1000
export const PACK_EXPIRY_HOURS = 1
function packTtlMs () { return getTempConfig().packExpiryHours * 60 * 60 * 1000 }
export const LEDGER_SYNC_MS = 15 * 60 * 1000
export const REDIRECT_CHECK_MS = 10 * 60 * 1000
/* 云群组自动续期提前量：按有效期的 1/4 计算，最短 15 分钟、最长 12 小时。
   48 小时组仍是提前 12 小时；临时开的 1 小时组不会一创建就立刻又续一组。 */
export const RENEW_AHEAD_MS = 12 * 60 * 60 * 1000
export function renewAheadMs (expiryHours) {
  const lifetime = Math.max(1, Number(expiryHours) || getTempConfig().folderExpiryHours || 48) * 60 * 60 * 1000
  return Math.min(RENEW_AHEAD_MS, Math.max(15 * 60 * 1000, Math.round(lifetime / 4)))
}
const AUTO_STATUS_EVENT = 'temp-auto-status'
function logData (event, detail) {
  try { console.info('[自动同步] ' + event, detail || '') } catch (e) {}
}
const HOLD_KEY = 'stall3:tempfile:autoHold'
const BUSY_KEY = 'stall3:tempfile:autoBusy'

/** 这个组「自己」的有效期（小时）：用 expiresAt - createdAt 反推，
    而不是拿当前全局配置去套。全局配置被改过（48→24 或 24→48）时，
    用全局值算窗口就会出现「明明进了续期窗口，代码却认为还早」的错判。 */
function folderLifetimeHours (cfg) {
  const exp = Number(cfg && cfg.expiresAt) || 0
  const born = Number(cfg && cfg.createdAt) || 0
  const fallback = Math.max(1, Number(getTempConfig().folderExpiryHours) || 48)
  if (!exp || !born || exp <= born) return fallback
  const h = (exp - born) / 3600000
  return h > 0 && h < 24 * 30 ? h : fallback
}

/** 按「这个组自己的有效期」算续期提前量（1/4，15 分钟~12 小时） */
export function renewAheadForCfg (cfg) {
  return renewAheadMs(folderLifetimeHours(cfg))
}

/** 本机是不是这个云群组的创建者（负责续期的唯一一台）。
    早期版本建的组可能没记 groupOwnerCode，此时退回「店主就是创建者」的旧口径。 */
function isGroupCreator (cfg, store) {
  if (isAgent.value || !store || store.asAgent) return false
  const selfCode = tempMemberCode(store.id)
  const owner = String((cfg && cfg.groupOwnerCode) || '')
  if (owner) return selfCode === owner
  /* 老组没有创建者记录：如果本机在组里写过主文件，或者本机是店主，都算创建者。
     成员机读到老组时 ownMainFileIds 也可能非空，所以这里只认「店主」这一条最稳，
     共享店主建的老组在界面上还有「立即续期」按钮可以手动补。 */
  return selfCode === OWNER_CODE
}

/** 宽松版「是否还在当前店」：只挡「切店/已取消」，不挡「页面切到后台」。
    续期是几秒钟的轻量动作，手机锁屏、切去微信回来还应该能续上。 */
function assertAlive (signal, storeId) {
  if (signal && signal.aborted) throw abortError()
  const cur = activeStore.value
  if (!cur || cur.id !== storeId) throw abortError('店铺已切换')
}

function folderExpired (cfg, graceMs = 60 * 1000) {
  const t = Number(cfg && cfg.expiresAt) || 0
  return !!t && Date.now() > t + graceMs
}

function abortError (reason) {
  const e = new Error(reason || '已取消')
  e.code = 'TEMP_ABORTED'
  return e
}

/** 可中断的等待：切店/手动操作会立刻 abort，不必干等满 40 秒。 */
function waitGap (ms, signal) {
  if (!ms) return Promise.resolve()
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(abortError())
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort () {
      clearTimeout(timer)
      reject(abortError())
    }
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
  })
}

/** 手动建组/接入/刷新/切店时暂停自动引擎，并中断正在跑的那一轮 */
export function holdTempAuto (seconds = 120, reason = 'manual') {
  try { localStorage.setItem(HOLD_KEY, String(Date.now() + seconds * 1000)) } catch (e) {}
  logData('暂停自动同步', { seconds, reason, activeRun: activeRun ? activeRun.storeId : '' })
  if (activeRun) abortTempAutoForStore(activeRun.storeId, reason)
}
function tempAutoHeld () {
  try { return Number(localStorage.getItem(HOLD_KEY) || 0) > Date.now() } catch (e) { return false }
}
export function releaseTempAuto () {
  try { localStorage.removeItem(HOLD_KEY) } catch (e) {}
}

/** 中断某家店当前这一整轮自动同步；不是只停主文件更新。 */
export function abortTempAutoForStore (storeId, reason = 'manual') {
  if (!activeRun) return false
  if (storeId && activeRun.storeId !== storeId) return false
  activeRun.reason = reason
  logData('中断自动同步', { storeId: activeRun.storeId, reason, runId: activeRun.runId })
  try { activeRun.controller.abort() } catch (e) {}
  emitAutoStatus({ storeId: activeRun.storeId, running: false, status: '已取消当前自动同步（' + reason + '）', at: Date.now() })
  return true
}

/** 手动操作前先让自动引擎这一轮结束：先中断，再短等锁释放；最多等 maxMs。 */
export async function waitTempAutoIdle (maxMs = 18000) {
  const start = Date.now()
  while (Date.now() - start < maxMs) {
    const at = readBusyAt()
    if (!at || Date.now() - at > 45000) return
    await new Promise(r => setTimeout(r, 500))
  }
}

function readBusyAt () {
  try {
    const raw = localStorage.getItem(BUSY_KEY) || ''
    if (!raw) return 0
    if (raw.startsWith('{')) {
      const j = JSON.parse(raw)
      return Number(j && j.at) || 0
    }
    return Number(raw) || 0
  } catch (e) { return 0 }
}

function emitAutoStatus (detail) {
  try { window.dispatchEvent(new CustomEvent(AUTO_STATUS_EVENT, { detail })) } catch (e) {}
}

let timer = 0
let running = false
let activeRun = null

function stamp () {
  const d = new Date()
  const pad = n => String(n).padStart(2, '0')
  return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes())
}

function waitIdle () {
  return new Promise(resolve => {
    if (typeof window !== 'undefined' && window.requestIdleCallback) {
      window.requestIdleCallback(() => resolve(), { timeout: 1800 })
    } else setTimeout(resolve, 30)
  })
}

/** 上传前编码：只有压缩确实更小才用 PACK1，小包直接传纯 JSON（Worker 里做，返回 Promise） */
export function packToText (pack) {
  return encodePack(pack)
}

/** 解包同样是异步：解压 + JSON.parse 都在 Worker 里，主线程只接结果 */
function parsePack (raw) {
  return decodePack(raw)
}

/** 让出一帧：合并完一个包就把主线程交还给界面，收银的点击不会被同步连续占住 */
function uiYield () {
  return new Promise(resolve => setTimeout(resolve, 0))
}

function isOwnFile (cfg, f) {
  if (!cfg || !f) return false
  return !!(f.id && (cfg.ownFileIds || []).includes(f.id))
}

function rememberOwn (cfg, f) {
  if (!cfg || !f) return
  const ids = (cfg.ownFileIds || []).slice(-60)
  if (f.id && !ids.includes(f.id)) ids.push(f.id)
  cfg.ownFileIds = ids
}

function visible (cfg, list) {
  const oldest = Date.now() - packTtlMs()
  const merged = (cfg && cfg.mergedFileIds) || []
  return (list || []).filter(f => {
    if (!f || isTempMainFile(f.name) || /^__83-init/i.test(f.name)) return false
    if (isOwnFile(cfg, f)) return false
    if (f.id && merged.includes(f.id)) return false
    const lab = tempFileLabel(f.name)
    if (lab.kind === 'agentlink' && !isAgent.value) return false
    if (f.createdAt && f.createdAt < oldest) return false
    return true
  })
}

/** 只清理分组里遗留的旧包；主文件永远保留（主文件靠 own mainFileIds 轮换）。 */
export async function tempCleanup (cfg, list) {
  if (!cfg) return list
  const oldest = Date.now() - packTtlMs()
  let changed = false
  for (const f of list || []) {
    if (!f.id || isTempMainFile(f.name)) continue
    /* 已过期/临近过期（≤3 分钟）的文件交给服务端自然回收；再主动 DELETE 多半 403，白占请求。 */
    if (nearTempExpiry(f, undefined, cfg.expiresAt)) continue
    if (!f.createdAt || f.createdAt >= oldest) continue
    try { await deleteFile(cfg, f.id); changed = true } catch (e) {}
  }
  return changed ? await listFiles(cfg) : list
}

export async function tempAckCleanup (cfg, list) {
  const ack = ledgerAckTime(cfg && cfg.ledger ? cfg.ledger : '')
  if (!ack) return list
  let changed = false
  for (const f of list || []) {
    if (!f.id || isTempMainFile(f.name)) continue
    if (nearTempExpiry(f, undefined, cfg.expiresAt)) continue
    if (!f.createdAt || f.createdAt >= ack) continue
    try { await deleteFile(cfg, f.id); changed = true } catch (e) {}
  }
  return changed ? await listFiles(cfg) : list
}

async function syncLedgerIfDue (cfg, storeId, force = false) {
  if (!force && cfg.lastLedgerAt && Date.now() - Number(cfg.lastLedgerAt) < LEDGER_SYNC_MS) return
  try {
    await syncTempLedger(cfg, storeId, { markSelf: true })
    cfg.lastLedgerAt = Date.now()
    saveFolder(storeId, cfg)
  } catch (e) {}
}

function assertActive (signal, storeId) {
  if (signal && signal.aborted) throw abortError()
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') throw abortError('页面已隐藏')
  const cur = activeStore.value
  if (!cur || cur.id !== storeId) throw abortError('店铺已切换')
}

function isOwnerView (store) {
  return !isAgent.value && store && store.mine !== false && !store.asAgent
}

/** 这个包是不是该给当前这家店用：
 *  - 普通：targetStoreId 就是本店
 *  - 代理上传：targetStoreId 是代理自己的店 id，但 parentStoreId 指向本店——店主也要能读到
 *  - 老包没有 targetStoreId：放行，交给 audience/角色过滤 */
export function packTargetsStore (info, storeId) {
  if (!info) return false
  if (!info.targetStoreId) return true
  if (info.targetStoreId === storeId) return true
  if (info.parentStoreId && info.parentStoreId === storeId) return true
  /* 【代理包】代理的 targetStoreId 是它本机的代理店 id（多半和店主店 id 不同），
     parentStoreId 在占位代理店里也可能是空的。
     这个包 audience=owner、storeRole=agent/shared，就是明确交给店主收的；
     拉下来后由 retargetPackForStore 把数据并到本店，不能因为 id 对不上就丢掉。 */
  if ((info.storeRole === 'agent' || info.storeRole === 'shared') && info.audience === 'owner') return true
  return false
}

/** 代理包被店主拉下来时，把「代理本机店 id」改成店主店 id，
 *  否则店主本机会多出一家"别人的代理店"，订单/库存也进不了本店统计。 */
export function retargetPackForStore (pack, storeId) {
  return retargetAgentPack(pack, storeId)
}

/** 上传当前身份的全量店铺包：独立单文件，不传进分组 */
async function uploadCurrent (cfg, store, signal) {
  const rev = dataRev()
  if (cfg.lastAutoRev === rev && cfg.lastAutoVersion === APP_BUILD && cfg.lastAutoUploadAt &&
      Date.now() - Number(cfg.lastAutoUploadAt) < packTtlMs()) {
    logData('上传跳过', { storeId: store.id, reason: '数据版本没变且上次上传还在包有效期内', rev })
    return false
  }
  assertActive(signal, store.id)
  /* Worker 读的是已落盘的库：先把 250ms 防抖里的改动写下去，避免把刚收的一单漏在包外。
     dirty 为空时 flush 只走一个空任务，不会多写一次。 */
  try { await flush() } catch (e) {}
  await waitIdle()
  assertActive(signal, store.id)
  const code = tempMemberCode(store.id)
  const uploadedAt = Date.now()
  const packId = 'pk-' + code + '-' + uploadedAt.toString(36) + '-' + Math.random().toString(36).slice(2, 6)
  const role = store.asAgent ? 'agent' : (store.mine === false ? 'shared' : 'owner')
  /* 云群组创建者才把包公开给所有成员；其他成员（店主/代理/别的共管）的包只交给创建者合并。 */
  const coordinatorCode = cfg.groupOwnerCode || OWNER_CODE
  const isCoordinator = code === coordinatorCode
  const audience = isCoordinator ? 'all' : 'owner'
  const prefix = role === 'owner' ? '83-store-' : '83-store-full-'
  const name = prefix + store.id + '-' + code + '-' + (state.meta.deviceId || 'dev') + '-' + stamp() + '.json'
  const packMeta = {
    packId,
    uploadedAt,
    dataRev: String(rev),
    targetStoreId: store.id,
    storeRole: role,
    parentStoreId: store.parentStoreId || '',
    audience
  }
  let up = null
  let exportedAt = uploadedAt
  let counts = null
  let workerMs = null
  /* 【Worker 优先】-读分片、过滤范围、拼包、压缩、上传整条链路都在线程里；
     主线程只等结果，不再把几万行 JSON stringify / 压缩。
     读的是已落盘的库：自动同步在改动后至少 250ms 才跑，且每轮先 waitIdle，不会拿到半截数据。 */
  try {
    if (state.storageKind !== 'indexedDB' || typeof indexedDB === 'undefined') throw new Error('当前存储不是 IndexedDB')
    const wr = await autoExtractAndUpload({
      dbName: currentDbName(),
      shardBase: currentDbName(),
      storeId: store.id,
      deviceId: state.meta.deviceId || 'dev',
      user: authPack() || null,
      payFallback: {
        wechatQR: state.settings.wechatQR || '',
        alipayQR: state.settings.alipayQR || '',
        minDiscount: Number(state.settings.minDiscount) || 8
      },
      packMeta,
      fileName: name,
      apiBase: API_BASE,
      origin: ORIGIN,
      expiryHours: getTempConfig().packExpiryHours,
      timeoutMs: 60000
    })
    if (wr && wr.up && wr.up.id) {
      up = wr.up
      exportedAt = Number(wr.exportedAt) || uploadedAt
      counts = wr.counts || null
      workerMs = wr.ms
    }
  } catch (e) {
    logData('Worker 打包上传失败，退回主线程', { error: (e && e.message) || String(e) })
  }
  /* 线程不可用（老 WebView / 被策略禁用）时保留原来的主线程路径，功能不受影响 */
  if (!up) {
    const pack = await exportStorePackReady(store.id)
    if (!pack) {
      logData('上传跳过', { storeId: store.id, reason: 'exportStorePack 返回空' })
      return false
    }
    pack.packId = packId
    pack.uploadedAt = uploadedAt
    pack.exportedAt = pack.exportedAt || uploadedAt
    pack.dataRev = String(rev)
    pack.targetStoreId = store.id
    pack.storeRole = role
    pack.parentStoreId = store.parentStoreId || ''
    pack.audience = audience
    const file = new File([await packToText(pack)], name, { type: 'application/json' })
    assertActive(signal, store.id)
    up = await uploadStandaloneFile(file, { expiryHours: getTempConfig().packExpiryHours })
    exportedAt = pack.exportedAt
    counts = pack.counts || null
  }
  assertActive(signal, store.id)
  logData('上传开始', { storeId: store.id, rev, dataRev: rev })
  const info = {
    packId,
    fileId: up.id,
    downloadUrl: up.downloadUrl,
    expiresAt: up.expiresAt || (uploadedAt + getTempConfig().packExpiryHours * 3600 * 1000),
    uploadedAt,
    exportedAt,
    dataRev: String(rev),
    targetStoreId: store.id,
    storeRole: role,
    parentStoreId: store.parentStoreId || '',
    audience,
    counts: counts || null
  }
  cfg.pendingPack = info
  cfg.memberTag = code
  cfg.lastAutoHash = String(rev)
  cfg.lastAutoRev = rev
  cfg.lastAutoVersion = APP_BUILD
  cfg.lastAutoUploadAt = uploadedAt
  cfg.mainDirty = true
  rememberOwn(cfg, { id: up.id, name })
  saveFolder(store.id, cfg)
  logData('上传完成', { storeId: store.id, fileId: up.id, name, packId, audience, workerMs })
  return true
}

/** 从主文件成员里拉取别人的包；也兼容旧分组里遗留的包文件。 */
async function pullOthers (cfg, store, signal) {
  let merged = 0
  let pending = 0
  let skippedTarget = 0
  let mainCopies = 0
  let memberPacks = 0
  let blocked = false
  let importError = false
  const selfCode = tempMemberCode(store.id)
  const ownerView = isOwnerView(store)

  assertActive(signal, store.id)
  let remote = { copies: [], blocked: false }
  try { remote = await readTempMainCopies(cfg, { skipIds: cfg.ownMainFileIds || [], skipCodes: [tempMemberCode(store.id)], reason: '自动合并读取主文件' }) } catch (e) {}
  if (remote.blocked) blocked = true
  mainCopies = (remote.copies || []).length
  /* 先判断主文件里声明的创建者：非创建者只并创建者那一份主文件，不替别人汇总。 */
  const declaredOwner = (cfg.groupOwnerCode && isMemberCode(cfg.groupOwnerCode))
    ? cfg.groupOwnerCode
    : ((remote.copies.find(c => c.groupOwner && c.groupOwner.code && c.groupOwner.code !== OWNER_CODE) || { groupOwner: {} }).groupOwner.code || cfg.groupOwnerCode || OWNER_CODE)
  const copiesForMerge = selfCode === declaredOwner
    ? remote.copies
    : remote.copies.filter(c => {
        const writer = c.writer && c.writer.code
        return !writer || writer === declaredOwner
      })
  const main = mergeMainCopies(copiesForMerge)
  /* 【店铺规则】折扣、收款码、对账方式归这家店的店主，共享店铺者也能改：
     从所有成员副本里取 updatedAt 最新的 policy.business 作为本轮生效的规则。 */
  try {
    const bestBiz = (remote.copies || [])
      .map(c => (c && c.policy && c.policy.business) || null)
      .filter(Boolean)
      .sort((x, y) => (Number(y.updatedAt) || 0) - (Number(x.updatedAt) || 0))[0] || null
    if (main && bestBiz) main.policy = { ...(main.policy || {}), business: { ...bestBiz } }
  } catch (e) {}
  /* 【合并权随创建者】主文件里记录了云群组创建者：创建者合并所有成员，
     其他成员（店主/代理/其他共享店主）只合并创建者那一个人的主文件。
     老组没有创建者字段时回退 o01，保持原来的店主合并。 */
  const mainGroup = main && main.groupOwner
  const mainCode = mainGroup && mainGroup.code
  /* 主文件里的非 o01 创建者优先；老主文件只有默认 o01 时，以本机配置为准，
     避免共享店主建的老组被一份旧主文件“降级”回店主合并。 */
  const coordinatorCode = (mainCode && mainCode !== OWNER_CODE)
    ? mainCode
    : (declaredOwner || mainCode || OWNER_CODE)
  const coordinatorRole = (coordinatorCode === mainCode && mainGroup && mainGroup.role)
    ? mainGroup.role
    : (cfg.groupOwnerRole || (coordinatorCode === OWNER_CODE ? 'owner' : 'shared'))
  const isCoordinator = selfCode === coordinatorCode
  if (coordinatorCode !== cfg.groupOwnerCode) {
    cfg.groupOwnerCode = coordinatorCode
    cfg.groupOwnerRole = coordinatorRole
    cfg.groupOwnerSince = Number(mainGroup && mainGroup.since) || Number(cfg.groupOwnerSince) || 0
  }
  /* 【创建者发布的经营规则】折扣、收款码、对账方式以主文件里创建者那份为准；
     成员端每轮先应用再继续拉包，避免用旧规则继续跑一整轮。 */
  try { applyTempGroupPolicy(main, store.id) } catch (e) {}
  /* 代理端只拉创建者包；自己的包不拉回来，别人的代理包也不拉 */
  const ownerOnly = !isCoordinator && isAgent.value
  /* 本地留一份云群组信息：界面不用每次先请求服务端；同时记录「上次已合并指纹」 */
  cfg.cloudFolder = {
    folderId: cfg.folderId || '',
    title: cfg.title || '',
    url: cfg.url || '',
    expiresAt: Number(cfg.expiresAt) || 0,
    mainUpdatedAt: Number(main && main.mainUpdatedAt) || 0,
    members: Object.keys((main && main.members) || {}).length,
    mainCopies,
    fetchedAt: Date.now()
  }
  const pullState = mainPullState(main, selfCode, cfg.mergedPackIds || [])
  if (pullState.sig && cfg.lastPullSig === pullState.sig && pullState.allMerged) {
    cfg.cloudCheckedAt = Date.now()
    saveFolder(store.id, cfg)
    return { merged: 0, pending, blocked, skippedTarget, mainCopies, memberPacks, unchanged: true }
  }
  if (main && main.members) {
    for (const [code, mem] of Object.entries(main.members)) {
      if (code === selfCode || !mem || !mem.pack) continue
      memberPacks++
      /* 非创建者只认创建者的主文件；创建者收所有人的。 */
      if (!isCoordinator && code !== coordinatorCode) continue
      const p = mem.pack
      if (!p.downloadUrl) continue
      if (!packTargetsStore(p, store.id)) continue
      if (p.expiresAt && p.expiresAt + 60 * 1000 < Date.now()) continue
      if (p.packId && (cfg.mergedPackIds || []).includes(p.packId)) continue
      pending++
      assertActive(signal, store.id)
      let pack
      /* 【Worker 下载】-大包下载 + 解压 + JSON.parse 全在线程里，主线程不碰几十 MB 文本 */
      try {
        const wr = await autoFetchPack({ url: p.downloadUrl, timeoutMs: 45000 })
        if (wr && wr.pack) pack = wr.pack
      } catch (e) {}
      if (!pack) {
        let text
        try {
          text = await fetchFileText({ downloadUrl: p.downloadUrl, name: 'pack:' + code, reason: 'pull-member-pack' })
        } catch (e) { blocked = true; continue }
        try { pack = await parsePack(text) } catch (e) { continue }
      }
      if (!pack || (pack.kind !== 'store' && pack.kind !== 'agent')) continue
      if (!packTargetsStore(pack, store.id)) { skippedTarget = (skippedTarget || 0) + 1; continue }
      pack = retargetPackForStore(pack, store.id)
      try {
        /* 【轻量合并】-同店自动同步走 Worker 增量合并：不读全部分片、不做全店全量落盘 */
        const light = await importStorePackLight(pack)
        if (light) {
          logData('轻量合并成员包', { from: code, storeId: store.id, counts: light.counts, ms: light.ms })
        } else {
          await importStorePack(pack)
        }
        await uiYield()
        logData('导入成员包', { from: code, packId: p.packId, storeId: store.id, audience: p.audience })
        merged++
        cfg.mergedPackIds = (cfg.mergedPackIds || []).slice(-80)
        if (p.packId) cfg.mergedPackIds.push(p.packId)
        cfg.mainMembers = { ...(cfg.mainMembers || {}), [code]: mem }
      } catch (e) {
        skipped++
        importError = true
        /* 现场要能看见「包下到了、为什么没合进来」：空壳包、条目缺失都会在这里写原因 */
        logData('导入成员包失败', { from: code, packId: p.packId, storeId: store.id, error: (e && e.message) || String(e) })
      }
    }
  }

  /* 兼容旧分组：v3 之前分组里还有 83-store/83-agent 包，读到就继续合 */
  assertActive(signal, store.id)
  let list = []
  try { list = await listFiles(cfg) } catch (e) {}
  const legacy = visible(cfg, list)
  pending += legacy.length
  for (const f of legacy) {
    assertActive(signal, store.id)
    /* 共享店主建组后，旧分组包没有成员码，分不清是谁写的；
       为了避免把店主的包又合给其他成员，这类旧包直接跳过。 */
    if (!isCoordinator && coordinatorCode !== OWNER_CODE) continue
    let pack
    try {
      const wr = await autoFetchPack({ url: f.downloadUrl, timeoutMs: 45000 })
      if (wr && wr.pack) pack = wr.pack
    } catch (e) {}
    if (!pack) {
      let text
      try { text = await fetchFileText({ ...f, reason: 'pull-legacy-pack' }) } catch (e) { blocked = true; break }
      try { pack = await parsePack(text) } catch (e) { continue }
    }
    if (!pack || (pack.kind !== 'store' && pack.kind !== 'agent')) continue
    if (ownerOnly && pack.kind !== 'store') continue
    if (!packTargetsStore(pack, store.id)) continue
    pack = retargetPackForStore(pack, store.id)
    /* 非创建者只合并创建者的包；旧包没有成员码，保留原来的 audience 过滤兜底。 */
    if (!isCoordinator && pack.audience === 'owner') continue
    try {
      const light = await importStorePackLight(pack)
      if (!light) await importStorePack(pack)
      await uiYield()
      logData('导入旧包', { file: f.name, fileId: f.id, storeId: store.id })
      merged++
      cfg.mergedFileIds = (cfg.mergedFileIds || []).slice(-60)
      if (f.id) cfg.mergedFileIds.push(f.id)
    } catch (e) {
      skipped++
      importError = true
      logData('导入旧包失败', { file: f.name, fileId: f.id, storeId: store.id, error: (e && e.message) || String(e) })
    }
  }
  if (merged) {
    cfg.lastMergedAt = Date.now()
    await syncLedgerIfDue(cfg, store.id)
  }
  if (!blocked && !importError) {
    cfg.lastPullSig = pullState.sig
    cfg.cloudCheckedAt = Date.now()
  }
  saveFolder(store.id, cfg)
  return { merged, pending, blocked, skippedTarget, mainCopies, memberPacks, unchanged: false }
}

function applyRedirect (cfg, red, storeId) {
  const next = {
    folderId: red.folderId,
    manageToken: red.manageToken,
    title: (cfg.title || '云群组') + ' · 已续期',
    url: 'https://tempfile.org/' + red.folderId + '/',
    expiresAt: red.expiresAt || 0,
    activated: true,
    previousFolderId: cfg.folderId,
    ownFileIds: [],
    mergedFileIds: [],
    mergedPackIds: [],
    lastMergedAt: 0,
    ledger: '',
    mainUpdatedAt: 0,
    mainFileIds: [],
    mainMembers: {},
    /* 续组不改变合并权：创建者身份必须跟着成员一起迁到新组 */
    groupOwnerCode: cfg.groupOwnerCode || '',
    groupOwnerRole: cfg.groupOwnerRole || '',
    groupOwnerSince: Number(cfg.groupOwnerSince) || 0,
    lastRedirectAt: Date.now(),
    memberTag: cfg.memberTag || ''
  }
  saveFolder(storeId, next)
  try { window.dispatchEvent(new CustomEvent('temp-folder-rotated', { detail: { storeId, cfg: next } })) } catch (e) {}
  return next
}

async function followRedirect (cfg, storeId) {
  if (cfg.redirectTo) return applyRedirect(cfg, cfg.redirectTo, storeId)
  /* 主文件里已经有续期分组：next 没过期就立刻切，不再等旧组到期。
     这样旧组标题改不了、或者旧组已经空了，成员只要读到主文件 next 也能跟过去。 */
  if (cfg.next && cfg.next.folderId) {
    const nextExp = Number(cfg.next.expiresAt) || 0
    if (nextExp && nextExp + 60 * 1000 < Date.now()) {
      delete cfg.next
      saveFolder(storeId, cfg)
      return cfg
    }
    return applyRedirect(cfg, cfg.next, storeId)
  }
  /* 没有续期信息时，只在进入续期窗口/已过期才查标题；正常有效期内不额外打 GET /folder。 */
  const expiresAt = Number(cfg.expiresAt) || 0
  const nearExpiry = !!expiresAt && expiresAt - Date.now() < renewAheadMs(getTempConfig().folderExpiryHours)
  if (!expiresAt || !nearExpiry) {
    if (!expiresAt && cfg.lastRedirectAt && Date.now() - Number(cfg.lastRedirectAt) < REDIRECT_CHECK_MS) return cfg
    if (expiresAt) return cfg
  }
  if (cfg.lastRedirectAt && Date.now() - Number(cfg.lastRedirectAt) < REDIRECT_CHECK_MS) return cfg
  let info
  try { info = await getFolder(cfg, { reason: 'check-redirect-and-expiry' }) } catch (e) {
    cfg.lastRedirectAt = Date.now()
    saveFolder(storeId, cfg)
    return cfg
  }
  cfg.lastRedirectAt = Date.now()
  delete cfg.folderMissing
  if (info.expiresAt) cfg.expiresAt = info.expiresAt
  const red = parseFolderRedirect(info.title)
  if (!red) { saveFolder(storeId, cfg); return cfg }
  return applyRedirect(cfg, red, storeId)
}

/** 到期前（有效期 1/4，48 小时组为 12 小时）：云群组创建者自动建新组，把最新全店包和主文件搬过去，旧组标题写新组凭证 */
async function maybeRotate (cfg, store, signal) {
  if (!store) return cfg
  /* 只有云群组创建者负责续组：共享店主建组时，店主不能把创建者身份抢回去。 */
  const selfCode = tempMemberCode(store.id)
  if (!isGroupCreator(cfg, store)) return cfg
  if (!cfg.expiresAt) {
    logData('续期跳过', { storeId: store.id, reason: '这个组没有 expiresAt，无法判断到期时间' })
    return cfg
  }
  /* 【卡死兜底】-rotating 是「正在建新组」的锁。上一次建到一半页面被杀/断网，
     锁会留在本机，之后每次进到这里都直接 return，表现就是「一直不续期」。
     超过 5 分钟一定是残留，清掉重来。 */
  if (cfg.rotating && Date.now() - Number(cfg.rotatingAt || 0) > 5 * 60 * 1000) {
    logData('续期解锁', { storeId: store.id, stuckFor: Date.now() - Number(cfg.rotatingAt || 0) })
    delete cfg.rotating
    delete cfg.rotatingAt
    saveFolder(store.id, cfg)
  }
  if (cfg.rotating) {
    logData('续期跳过', { storeId: store.id, reason: '另一轮正在建新组', rotatingAt: cfg.rotatingAt })
    return cfg
  }
  /* 到期前 1/4 有效期才建新组：给成员留足时间跟随，也避免过早占用新组有效期。
     提前量按「这个组自己的有效期」算，不看当前全局配置。 */
  const ahead = renewAheadForCfg(cfg)
  if (cfg.expiresAt - Date.now() > ahead) {
    logData('续期不到期', { storeId: store.id, leftMs: cfg.expiresAt - Date.now(), aheadMs: ahead, lifetimeHours: folderLifetimeHours(cfg) })
    return cfg
  }
  const oldExpired = folderExpired(cfg) || !!cfg.folderMissing
  cfg.rotating = true
  cfg.rotatingAt = Date.now()
  saveFolder(store.id, cfg)
  logData('开始续期', { storeId: store.id, expired: oldExpired, leftMs: cfg.expiresAt - Date.now(), aheadMs: ahead, selfCode })
  try {
    assertAlive(signal, store.id)
    const fresh = await createFolder({ title: '83-' + (store.name || '店铺') + '-续期', expiryHours: getTempConfig().folderExpiryHours })
    const next = {
      ...fresh,
      groupOwnerCode: selfCode,
      groupOwnerRole: cfg.groupOwnerRole || (store.mine === false ? 'shared' : 'owner'),
      groupOwnerSince: Number(cfg.groupOwnerSince) || Date.now(),
      title: (store.name || '店铺') + ' · 续期云群组',
      activated: true,
      previousFolderId: cfg.folderId,
      ownFileIds: [],
      mergedFileIds: [],
      mergedPackIds: [],
      lastMergedAt: 0,
      ledger: '',
      mainUpdatedAt: 0,
      mainFileIds: [],
      mainMembers: {},
      memberTag: cfg.memberTag || ''
    }
    await writeTempMainFile(next, store.id)
    const savedMain = loadFolder(store.id)
    if (savedMain) {
      next.mainUpdatedAt = savedMain.mainUpdatedAt || Date.now()
      next.ledger = savedMain.ledger || next.ledger || ''
      next.activated = true
    }
    try { await uploadCurrent(next, store, signal) } catch (e) {}
    if (!oldExpired) {
      cfg.next = {
        folderId: next.folderId,
        manageToken: next.manageToken,
        expiresAt: next.expiresAt,
        createdAt: Date.now(),
        url: next.url
      }
      saveFolder(store.id, cfg)
      try { await syncTempMainFile(cfg, store.id) } catch (e) {}
      try { await renameFolder(cfg, folderRedirectTitle(cfg.next)) } catch (e) {}
    }
    delete cfg.rotating
    delete cfg.rotatingAt
    next.previousFolder = cfg.folderId
    saveFolder(store.id, next)
    try { window.dispatchEvent(new CustomEvent('temp-folder-rotated', { detail: { storeId: store.id, cfg: next } })) } catch (e) {}
    return next
  } catch (e) {
    delete cfg.rotating
    delete cfg.rotatingAt
    saveFolder(store.id, cfg)
    logData('续期失败', { storeId: store.id, error: e && e.message })
    return cfg
  }
}

/* 【续期专用通道】-云群组续期以前只在 runTempAutoOnce 里跑，而那一轮有一堆前置门槛：
   没开「自动云对账」、页面切到后台、被手动操作暂停（hold）、上一轮还没跑完、没到 15 分钟间隔……
   任意一条命中就当轮跳过。结果就是创建者明明进了续期窗口，却一直不建新组，组到期后整组失效。
   续期只建一个空组 + 写一份主文件，几十秒、很轻，完全不该受这些门槛影响，
   所以单独抽一条通道：只要有组、本机是创建者、进了窗口，就续。 */
let renewRunning = false
let lastRenewTryAt = 0
const RENEW_RETRY_MS = 60 * 1000

export async function ensureRenewal (opts = {}) {
  const store = opts.store || activeStore.value
  if (isAgent.value || !store || store.asAgent) return { renewed: false, skipped: 'not-owner-device' }
  let cfg = loadFolder(store.id)
  if (!cfg || !cfg.folderId) return { renewed: false, skipped: 'no-folder' }
  if (!isGroupCreator(cfg, store)) return { renewed: false, skipped: 'not-creator' }
  if (cfg.folderMissing) return { renewed: false, skipped: 'folder-missing' }

  /* 老数据可能没记 expiresAt：先问一次服务端，别因为缺字段就永远不续 */
  if (!cfg.expiresAt) {
    try {
      const info = await getFolder(cfg, { reason: 'renewal-need-expiry' })
      if (info && info.expiresAt) { cfg.expiresAt = info.expiresAt; saveFolder(store.id, cfg) }
    } catch (e) { return { renewed: false, skipped: 'expiry-unknown' } }
  }
  const expiresAt = Number(cfg.expiresAt) || 0
  if (!expiresAt) return { renewed: false, skipped: 'expiry-unknown' }
  const ahead = renewAheadForCfg(cfg)
  if (expiresAt - Date.now() > ahead) return { renewed: false, skipped: 'not-due', leftMs: expiresAt - Date.now(), aheadMs: ahead }

  /* 并发/节流：正在续、或整轮对账在跑（它会自己续）、或 60 秒内试过，就不再起新的 */
  if (renewRunning) return { renewed: false, skipped: 'busy' }
  if (activeRun) return { renewed: false, skipped: 'auto-running' }
  if (Date.now() - lastRenewTryAt < RENEW_RETRY_MS) return { renewed: false, skipped: 'just-tried' }

  renewRunning = true
  lastRenewTryAt = Date.now()
  try {
    emitAutoStatus({ storeId: store.id, running: true, status: '云群组快到期了，正在建续期组…', at: Date.now() })
    const next = await maybeRotate(cfg, store, null)
    if (next && next.folderId && next.folderId !== cfg.folderId) {
      emitAutoStatus({ storeId: store.id, running: false, status: '云群组已续期，新组有效期 ' + getTempConfig().folderExpiryHours + ' 小时', at: Date.now() })
      logData('续期完成', { storeId: store.id, from: cfg.folderId, to: next.folderId, expiresAt: next.expiresAt })
      return { renewed: true, cfg: next }
    }
    logData('续期未成功', { storeId: store.id, leftMs: expiresAt - Date.now() })
    return { renewed: false, skipped: 'rotate-failed' }
  } catch (e) {
    logData('续期异常', { storeId: store.id, error: e && e.message })
    return { renewed: false, skipped: 'error', error: e && e.message }
  } finally {
    renewRunning = false
  }
}

/** 立刻跑一轮（App 定时器调用） */
export async function runTempAutoOnce (force = false) {
  if (!force && !getTempConfig().autoSyncEnabled) {
    logData('自动同步暂停', { reason: '现场手动调试，autoSyncEnabled=false；要恢复用 stallTempConfig.set({autoSyncEnabled:true})' })
    return { uploaded: false, merged: 0, skipped: true }
  }
  if (running) { logData('自动同步跳过', { reason: '上一轮还在跑' }); return { uploaded: false, merged: 0, skipped: true } }
  if (tempAutoHeld()) { logData('自动同步跳过', { reason: '被手动操作暂停', holdUntil: localStorage.getItem(HOLD_KEY) }); return { uploaded: false, merged: 0, skipped: true } }
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') { logData('自动同步跳过', { reason: '页面隐藏' }); return { uploaded: false, merged: 0 } }
  const store = activeStore.value
  if (!store) { logData('自动同步跳过', { reason: '没有当前店铺' }); return { uploaded: false, merged: 0 } }
  /* 只有勾了「自动云对账」才后台跑；手动云对账/文件对账都不占后台 */
  const modes = (Array.isArray(store.syncModes) && store.syncModes.length)
    ? store.syncModes
    : (store.syncMode === 'manual' ? ['file'] : ['auto', 'file'])
  if (!modes.includes('auto')) { logData('自动同步跳过', { storeId: store.id, reason: '本店没开自动云对账', modes }); return { uploaded: false, merged: 0, skipped: true } }
  let cfg = loadFolder(store.id)
  if (!cfg || !cfg.folderId) { logData('自动同步跳过', { storeId: store.id, reason: '本店没有绑定云群组' }); return { uploaded: false, merged: 0, skipped: true } }
  const conf = getTempConfig()
  if (!force && cfg.quotaBlockedAt && Date.now() - Number(cfg.quotaBlockedAt) < 20 * 60 * 1000) {
    logData('自动同步跳过', { storeId: store.id, reason: '429 额度冷却中', until: Number(cfg.quotaBlockedAt) + 20 * 60 * 1000 })
    return { uploaded: false, merged: 0, skipped: true }
  }
  /* 上次数据包传上去了但主文件没写成：不等 5 分钟，每分钟补一次，复用已上传的包链接 */
  const mainRetryDue = !!cfg.pendingMainRetry && Date.now() - (Number(cfg.pendingMainRetryAt) || 0) >= 60 * 1000
  const autoMs = conf.autoSyncMinutes * 60 * 1000
  /* 【按开始时间排下一轮】从本轮真正开始算 15 分钟，而不是等整轮跑完再算：
     上传+等待+合并要几十秒，用完成时间排会把节奏越拖越晚，界面上的「下次」也不准。 */
  const scheduleFrom = Math.max(Number(cfg.lastRunStartedAt) || 0, Number(cfg.lastAutoAt) || 0)
  if (!force && !mainRetryDue && scheduleFrom && Date.now() - scheduleFrom < autoMs) {
    logData('自动同步跳过', { storeId: store.id, reason: '未到 ' + conf.autoSyncMinutes + ' 分钟间隔', scheduleFrom, nextAt: scheduleFrom + autoMs })
    return { uploaded: false, merged: 0, skipped: true }
  }
  logData('自动同步开始', { storeId: store.id, force, autoSyncMinutes: conf.autoSyncMinutes, mainUpdateMinutes: conf.mainUpdateMinutes, folder: cfg.folderId })

  const run = {
    runId: String(Date.now()) + '-' + Math.random().toString(36).slice(2, 7),
    storeId: store.id,
    controller: typeof AbortController !== 'undefined' ? new AbortController() : { signal: null, abort () {} },
    reason: ''
  }
  activeRun = run
  running = true
  const signal = run.controller.signal
  try { localStorage.setItem(BUSY_KEY, JSON.stringify({ runId: run.runId, storeId: run.storeId, at: Date.now() })) } catch (e) {}
  cfg.syncStartedAt = Date.now()
  cfg.lastRunStartedAt = cfg.syncStartedAt
  saveFolder(store.id, cfg)
  let uploaded = false
  let merged = 0
  let pending = 0
  let blocked = false
  let finalList = null
  let statusDone = false
  try {
    assertActive(signal, store.id)
    if (!folderExpired(cfg) || (cfg.next && cfg.next.folderId)) cfg = await followRedirect(cfg, store.id)
    assertActive(signal, store.id)
    cfg = await maybeRotate(cfg, store, signal)
    if (!cfg || !cfg.folderId) return { uploaded: false, merged: 0, skipped: true }
    if (folderExpired(cfg)) {
      emitAutoStatus({ storeId: store.id, running: false, status: '云群组已过期，等创建者续期或重新接入', at: Date.now() })
      statusDone = true
      return { uploaded: false, merged: 0, skipped: true }
    }

    /* 主文件补写：数据包还在有效期内就直接复用，不重新打包上传 */
    if (cfg.pendingMainRetry) {
      const packOk = cfg.pendingPack && cfg.pendingPack.downloadUrl &&
        (!cfg.pendingPack.expiresAt || Number(cfg.pendingPack.expiresAt) > Date.now())
      if (packOk) {
        try {
          await syncTempMainFile(cfg, store.id, { mergeRemote: true })
          const fresh = loadFolder(store.id) || cfg
          delete fresh.pendingMainRetry
          delete fresh.pendingMainRetryAt
          saveFolder(store.id, fresh)
          cfg = fresh
          logData('主文件补写成功', { storeId: store.id, packId: cfg.pendingPack && cfg.pendingPack.packId })
          emitAutoStatus({ storeId: store.id, running: true, status: '主文件补写成功，本轮继续对账…', at: Date.now() })
        } catch (e) {
          cfg.pendingMainRetryAt = Date.now()
          saveFolder(store.id, cfg)
          logData('主文件补写失败', { storeId: store.id, error: e && e.message })
        }
      }
    }

    emitAutoStatus({ storeId: store.id, running: true, status: '自动同步中，正在上传并检查新包…', at: Date.now() })
    assertActive(signal, store.id)
    let uploadError = null
    try { uploaded = await uploadCurrent(cfg, store, signal) } catch (e) {
      if (e && e.code === 'TEMP_ABORTED') throw e
      uploadError = e
      if (e && (e.code === 'HTTP_429' || e.status === 429)) {
        cfg.quotaBlockedAt = Date.now()
        saveFolder(store.id, cfg)
      }
    }
    assertActive(signal, store.id)
    /* 主文件到点更新：把本机 pendingPack 发布出去，同时合并别人写的主文件 */
    const mainMs = conf.mainUpdateMinutes * 60 * 1000
    const mainDue = !!cfg.pendingMainRetry || !cfg.mainUpdatedAt || Date.now() - Number(cfg.mainUpdatedAt) >= mainMs || !!cfg.mainDirty
    if (mainDue) {
      logData('主文件同步', { storeId: store.id, reason: cfg.mainDirty ? '主文件有未发布改动' : '距上次主文件更新超过 ' + conf.mainUpdateMinutes + ' 分钟', mainUpdatedAt: cfg.mainUpdatedAt })
      /* 数据包已经上传成功，主文件写失败只重写主文件，绝不重传数据包。
         首次 + 重试 2 次；仍失败就打 pendingMainRetry，等页面手动重试。 */
      let mainError = null
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await syncTempMainFile(cfg, store.id, { mergeRemote: true })
          mainError = null
          const fresh = loadFolder(store.id) || cfg
          delete fresh.pendingMainRetry
          delete fresh.pendingMainRetryAt
          saveFolder(store.id, fresh)
          break
        } catch (e) {
          mainError = e
          if (e && e.code === 'TEMP_ABORTED') throw e
          if (attempt < 2) await new Promise(r => setTimeout(r, 700 * (attempt + 1)))
          assertActive(signal, store.id)
        }
      }
      if (mainError) {
        const fresh = loadFolder(store.id) || cfg
        fresh.pendingMainRetry = true
        fresh.pendingMainRetryAt = Date.now()
        saveFolder(store.id, fresh)
        logData('主文件同步失败', {
          storeId: store.id,
          reason: '重试 2 次仍失败，数据包不重传',
          error: mainError && mainError.message ? mainError.message : String(mainError)
        })
      }
    }
    assertActive(signal, store.id)
    /* 【上传/下拉间隔】-刚传完包先让接口喘口气；40 秒等待可被切店/手动操作中断。 */
    if (uploaded && conf.syncOpGapSeconds > 0) {
      emitAutoStatus({ storeId: store.id, running: true, status: '已上传，等 ' + conf.syncOpGapSeconds + ' 秒后再下拉…', at: Date.now() })
      await waitGap(conf.syncOpGapSeconds * 1000, signal)
      assertActive(signal, store.id)
    }
    try {
      const pulled = await pullOthers(cfg, store, signal)
      merged = pulled.merged
      blocked = !!pulled.blocked
      pending = Number(pulled.pending) || 0
    } catch (e) {
      if (e && e.code === 'TEMP_ABORTED') throw e
    }
    assertActive(signal, store.id)
    try {
      let list = await listFiles(cfg)
      list = await tempCleanup(cfg, list)
      list = await tempAckCleanup(cfg, list)
      finalList = list
    } catch (e) {}

    cfg.lastAutoAt = Date.now()
    delete cfg.syncStartedAt
    saveFolder(store.id, cfg)
    let status
    if (uploadError) status = '自动上传失败：' + (uploadError.message || '网络错误')
    else if (blocked && pending) status = '有 ' + pending + ' 个新包待拉取：浏览器限制直读，请点「立即对账」或下载后导入'
    else if (merged) status = '本轮已自动合并 ' + merged + ' 个包'
    else if (skippedTarget) status = '主文件 ' + mainCopies + ' 份、成员包 ' + memberPacks + ' 个，其中 ' + skippedTarget + ' 个不属于这家店，已跳过'
    else if (blocked) status = '读不到云群组主文件（浏览器限制或临时网络问题），下一轮重试'
    else status = '主文件 ' + mainCopies + ' 份、成员包 ' + memberPacks + ' 个，没有需要合并的新包'
    logData('自动同步完成', { storeId: store.id, uploaded, merged, pending, blocked, status })
    emitAutoStatus({ storeId: store.id, running: false, status, uploaded, merged, pending, blocked, list: finalList, at: Date.now() })
    statusDone = true
    return { uploaded, merged, pending, blocked }
  } catch (e) {
    if (e && e.code === 'TEMP_ABORTED') return { uploaded: false, merged: 0, skipped: true, aborted: true }
    return { uploaded: false, merged: 0, skipped: true }
  } finally {
    running = false
    try {
      const raw = localStorage.getItem(BUSY_KEY) || ''
      if (raw.startsWith('{')) {
        const j = JSON.parse(raw)
        if (j && j.runId === run.runId) localStorage.removeItem(BUSY_KEY)
      } else if (Number(raw) === Number(run.runId)) {
        localStorage.removeItem(BUSY_KEY)
      }
    } catch (e) {}
    /* 旧店被切走/被中断：不写 lastAutoAt，不把旧店状态带给新店 */
    const curStore = activeStore.value
    const sameStore = curStore && curStore.id === run.storeId
    const cur = sameStore ? loadFolder(run.storeId) : null
    if (cur) {
      if (!run.reason) cur.lastAutoAt = Date.now()
      delete cur.syncStartedAt
      saveFolder(run.storeId, cur)
    }
    if (!statusDone && !run.reason) {
      emitAutoStatus({ storeId: run.storeId, running: false, status: '自动同步未完成，下一轮再试', at: Date.now() })
    }
    if (activeRun === run) activeRun = null
  }
}

function autoDue () {
  if (!getTempConfig().autoSyncEnabled) return false
  if (tempAutoHeld()) return false
  const store = activeStore.value
  if (!store) return false
  const cfg = loadFolder(store.id)
  if (!cfg || !cfg.folderId) return false
  if (cfg.pendingMainRetry && Date.now() - (Number(cfg.pendingMainRetryAt) || 0) >= 60 * 1000) return true
  const at = Math.max(Number(cfg.lastRunStartedAt) || 0, Number(cfg.lastAutoAt) || 0, Number(cfg.syncStartedAt) || 0)
  return !at || Date.now() - at >= getTempConfig().autoSyncMinutes * 60 * 1000
}

function autoTick () {
  /* 续期独立发起、不排在整轮对账后面：一轮对账要几十秒（上传 + 等 40 秒 + 下拉），
     排进去会让续期被拖到窗口末尾。ensureRenewal 内部会避让正在跑的对账（activeRun），
     所以两者不会同时写库。 */
  ensureRenewal().catch(() => {})
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  if (!autoDue()) return
  runTempAutoOnce()
}

let visibilityHandler = null
let switchHandler = null
let resumeAt = 0
function resumeTick () {
  const now = Date.now()
  if (now - resumeAt < 1500) return
  resumeAt = now
  autoTick()
}

export function startTempAutoSync () {
  if (timer) return
  installTempConfigConsole()
  /* 之前现场调试把自动同步关掉过；这次恢复成默认开启（15 分钟一轮），
     需要临时关仍可在控制台 stallTempConfig.set({autoSyncEnabled:false}) */
  try {
    if (getTempConfig().autoSyncEnabled !== true) {
      setTempConfig({ autoSyncEnabled: true })
      logData('自动同步已恢复开启')
    }
  } catch (e) {}
  logData('自动同步启动', getTempConfig())
  timer = window.setInterval(autoTick, 30 * 1000)
  visibilityHandler = () => {
    if (document.visibilityState === 'hidden') abortTempAutoForStore('', 'page-hidden')
    else resumeTick()
  }
  switchHandler = e => {
    const d = e && e.detail
    abortTempAutoForStore(d && d.from, 'store-switch')
    try { releaseTempAuto() } catch (err) {}
  }
  document.addEventListener('visibilitychange', visibilityHandler)
  window.addEventListener('pageshow', resumeTick)
  window.addEventListener('focus', resumeTick)
  window.addEventListener('temp-store-switch', switchHandler)
  autoTick()
}

export function stopTempAutoSync () {
  if (timer) { clearInterval(timer); timer = 0 }
  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler)
    visibilityHandler = null
  }
  if (switchHandler) {
    window.removeEventListener('temp-store-switch', switchHandler)
    switchHandler = null
  }
  window.removeEventListener('pageshow', resumeTick)
  window.removeEventListener('focus', resumeTick)
}
