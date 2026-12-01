/**
 * 临时分组主文件 v3（纯函数，不碰网络）
 * --------------------------------------------------------------------------
 * 关键约束：
 * - 分组文件夹里只放主文件；店铺包/初始包都走独立单文件上传，链接写进主文件。
 * - 多个成员会同时写主文件，所以分组里出现多份主文件是正常的；读取时按
 *   `members[memberCode]` 合并，同一个人只覆盖自己的 `pack`，不能覆盖别人。
 * - 主文件体积要小，但字段要够用：profile / initialPack / pack 三个子对象分开。
 * - memberCode 由店主分配：o01（店主）/ a01（代理）/ s01（共管），3 位；
 *   旧数据里的 2 位码继续兼容读取。
 */

export const MAIN_KIND = 'tempfile-main'
export const MAIN_VERSION = 3
export const OWNER_CODE = 'o01'
export const MAIN_FILE_PREFIX = '83-main-'

const ROLE_PREFIX = { owner: 'o', agent: 'a', shared: 's' }
/* 新码固定 3 位（前缀+2位）；旧 2 位码只认纯数字，避免把旧文件名里的 storeId 片段当成成员码 */
const CODE_RE = /^(?:[oasm][0-9a-z]{2}|[0-9]{2})$/i

function pad2 (n) {
  return String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, '0')
}

/** 分配一个 3 位成员码：同前缀里找第一个没用过的号；99 个以后才复用。 */
export function nextMemberCode (role, used) {
  const prefix = ROLE_PREFIX[role] || 'm'
  const set = new Set((used || []).map(x => String(x || '').toLowerCase()).filter(Boolean))
  for (let i = 1; i <= 99; i++) {
    const code = prefix + pad2(i)
    if (!set.has(code)) return code
  }
  return prefix + '99'
}

/** 是否合法的 2/3 位成员码；旧 2 位码保持兼容。 */
export function isMemberCode (code) {
  return CODE_RE.test(String(code || ''))
}

export function roleOfCode (code) {
  const c = String(code || '').toLowerCase()
  if (!CODE_RE.test(c)) return 'member'
  return c[0] === 'o' ? 'owner' : (c[0] === 'a' ? 'agent' : (c[0] === 's' ? 'shared' : 'member'))
}

function timeOf (...vals) {
  for (const v of vals) {
    const n = Number(v) || 0
    if (n) return n
  }
  return 0
}

function newer (a, b, fields) {
  if (!a) return b || null
  if (!b) return a
  const at = timeOf(...fields.map(k => a[k]))
  const bt = timeOf(...fields.map(k => b[k]))
  return bt > at ? b : a
}

/** 规范化一个 member。旧结构是数组项，新结构是对象；字段兼容。 */
export function normalizeMember (raw, code) {
  if (!raw) return null
  const c = String(raw.code || code || '')
  if (!isMemberCode(c)) return null
  const profile = {
    storeId: String(raw.storeId || (raw.profile && raw.profile.storeId) || ''),
    name: String(raw.name || (raw.profile && raw.profile.name) || ''),
    role: raw.role || (raw.profile && raw.profile.role) || roleOfCode(c),
    agentId: String(raw.agentId || (raw.profile && raw.profile.agentId) || ''),
    parentStoreId: String(raw.parentStoreId || (raw.profile && raw.profile.parentStoreId) || ''),
    userId: String(raw.userId || (raw.profile && raw.profile.userId) || ''),
    email: String(raw.email || (raw.profile && raw.profile.email) || ''),
    identityHash: String(raw.identityHash || (raw.profile && raw.profile.identityHash) || ''),
    updatedAt: timeOf(raw.profile && raw.profile.updatedAt, raw.updatedAt)
  }
  const initialPack = raw.initialPack
    ? {
        packId: String(raw.initialPack.packId || ''),
        downloadUrl: String(raw.initialPack.downloadUrl || raw.initialPack.url || ''),
        expiresAt: timeOf(raw.initialPack.expiresAt, raw.initialPack.expiryTime),
        validUntil: timeOf(raw.initialPack.validUntil),
        uploadedAt: timeOf(raw.initialPack.uploadedAt),
        issuedFor: raw.initialPack.issuedFor || null,
        claimedByHash: String(raw.initialPack.claimedByHash || '')
      }
    : null
  const pack = raw.pack
    ? {
        packId: String(raw.pack.packId || ''),
        downloadUrl: String(raw.pack.downloadUrl || raw.pack.url || ''),
        expiresAt: timeOf(raw.pack.expiresAt, raw.pack.expiryTime),
        uploadedAt: timeOf(raw.pack.uploadedAt),
        exportedAt: timeOf(raw.pack.exportedAt),
        dataRev: raw.pack.dataRev == null ? '' : String(raw.pack.dataRev),
        targetStoreId: String(raw.pack.targetStoreId || ''),
        storeRole: raw.pack.storeRole || '',
        parentStoreId: String(raw.pack.parentStoreId || ''),
        audience: raw.pack.audience === 'owner' ? 'owner' : 'all',
        fileId: String(raw.pack.fileId || '')
      }
    : null
  return {
    code: c,
    profile,
    initialPack,
    pack,
    lastSyncAt: timeOf(raw.lastSyncAt, raw.lastSync),
    updatedAt: timeOf(raw.updatedAt, profile.updatedAt)
  }
}

/** 合并同一个成员的两份记录：profile 取新，包按 uploadedAt/packId 取新。 */
export function mergeMember (a, b) {
  if (!a) return b || null
  if (!b) return a
  const profile = newer(a.profile, b.profile, ['updatedAt']) || a.profile
  const initialPack = newer(a.initialPack, b.initialPack, ['uploadedAt', 'expiresAt'])
  const pack = newer(a.pack, b.pack, ['uploadedAt', 'exportedAt'])
  return {
    code: a.code || b.code,
    profile,
    initialPack,
    pack,
    lastSyncAt: Math.max(timeOf(a.lastSyncAt), timeOf(b.lastSyncAt)),
    updatedAt: Math.max(timeOf(a.updatedAt), timeOf(b.updatedAt))
  }
}

function memberMapOf (raw) {
  const map = new Map()
  const add = (m, key) => {
    const nm = normalizeMember(m, key)
    if (!nm) return
    map.set(nm.code, mergeMember(map.get(nm.code), nm))
  }
  if (Array.isArray(raw)) raw.forEach(m => add(m, m && m.code))
  else if (raw && typeof raw === 'object') Object.keys(raw).forEach(k => add(raw[k], k))
  return map
}

/** 兼容旧版主文件（agents 数组 / members 数组 / version 1/2），统一成 v3。 */
export function normalizeMain (raw) {
  if (!raw || typeof raw !== 'object') return null
  if (raw.kind !== MAIN_KIND && !raw.members && !raw.agents) return null
  const members = memberMapOf(raw.members)
  /* 旧版 agents 里有代理，但没有 memberCode；这里不分配新码，
     由 store/app.js 在真正构建主文件时给旧代理补码。 */
  for (const a of raw.agents || []) {
    const code = a.memberCode || a.code
    if (!isMemberCode(code)) continue
    const m = normalizeMember({
      code,
      role: a.permission === 'shared' ? 'shared' : 'agent',
      name: a.name,
      agentId: a.id,
      parentStoreId: raw.store && raw.store.id,
      profile: { updatedAt: a.updatedAt || a.createdAt }
    })
    if (m) members.set(m.code, mergeMember(members.get(m.code), m))
  }
  const store = raw.store || {}
  const folder = raw.folder || {}
  /* 云群组创建者（主文件合并者）：新字段 groupOwner；老文件没有就回退 o01 店主。 */
  const go = raw.groupOwner || (raw.policy && raw.policy.groupOwner) || {}
  const groupOwnerCode = isMemberCode(go.code) ? String(go.code) : OWNER_CODE
  return {
    app: raw.app || 'stall-assistant',
    kind: MAIN_KIND,
    version: MAIN_VERSION,
    generatedAt: timeOf(raw.generatedAt),
    folder: {
      id: String(folder.id || folder.folderId || ''),
      title: String(folder.title || ''),
      url: String(folder.url || ''),
      expiresAt: timeOf(folder.expiresAt, folder.expiryTime),
      next: folder.next || null
    },
    store: {
      id: String(store.id || ''),
      name: String(store.name || ''),
      role: store.role === 'agent' ? 'agent' : (store.role === 'shared' ? 'shared' : 'owner'),
      ownerAuthUserId: String(store.ownerAuthUserId || ''),
      parentStoreId: String(store.parentStoreId || ''),
      createdAt: timeOf(store.createdAt)
    },
    owner: raw.owner || {},
    writer: raw.writer || {},
    groupOwner: {
      code: groupOwnerCode,
      role: go.role || roleOfCode(groupOwnerCode),
      since: timeOf(go.since)
    },
    policy: raw.policy || {},
    members: Object.fromEntries(members),
    counts: raw.counts || {},
    mainUpdatedAt: timeOf(raw.mainUpdatedAt, raw.generatedAt)
  }
}

/** 合并分组里的多份主文件；同 code 的成员合并，不同 code 保留。 */
export function mergeMainCopies (copies) {
  const list = (copies || []).map(normalizeMain).filter(Boolean)
  if (!list.length) return null
  let base = list[0]
  /* 选 store/folder 信息最全的一份做底；owner 信息优先取店主那份 */
  for (const m of list) {
    if ((m.store && m.store.id) && (!base.store || !base.store.id)) base = m
    if (m.store && m.store.role === 'owner' && (!base.store || base.store.role !== 'owner')) base = m
  }
  const members = new Map()
  /* 多份主文件里可能有不同创建者记录（续组/迁移时）：按 since 取最早创建的那份；
     since 缺失时优先非 o01（说明是共管/共享店主建的组），否则才用店主兜底。 */
  let groupOwner = null
  for (const m of list) {
    const g = m.groupOwner
    if (!g || !g.code) continue
    if (!groupOwner) { groupOwner = g; continue }
    if (g.since && (!groupOwner.since || g.since < groupOwner.since)) groupOwner = g
    else if (!g.since && groupOwner.code === OWNER_CODE && g.code !== OWNER_CODE) groupOwner = g
  }
  let mainUpdatedAt = 0
  let folderExpiresAt = timeOf(base.folder && base.folder.expiresAt)
  let folderNext = base.folder && base.folder.next && base.folder.next.folderId ? base.folder.next : null
  /* 【经营规则随店铺】折扣、收款码、对账方式归这家店的店主，共享店铺者也能改：
     不再只认云群组创建者那一份，谁更新得晚谁生效（按 policy.business.updatedAt）。 */
  let business = null
  for (const m of list) {
    const b = m.policy && m.policy.business
    if (!b) continue
    if (!business || Number(b.updatedAt) > Number(business.updatedAt)) business = { ...b }
  }
  for (const m of list) {
    for (const [code, mem] of Object.entries(m.members || {})) {
      members.set(code, mergeMember(members.get(code), mem))
    }
    mainUpdatedAt = Math.max(mainUpdatedAt, timeOf(m.mainUpdatedAt, m.generatedAt))
    /* 续组信息可能只写在店主那份主文件里：不能因为 base 选了别人就丢掉 next。 */
    const exp = timeOf(m.folder && m.folder.expiresAt)
    if (exp) folderExpiresAt = Math.max(folderExpiresAt, exp)
    const nx = m.folder && m.folder.next && m.folder.next.folderId ? m.folder.next : null
    if (nx) {
      const nxExp = timeOf(nx.expiresAt, nx.createdAt)
      const curExp = folderNext ? timeOf(folderNext.expiresAt, folderNext.createdAt) : 0
      if (!folderNext || nxExp > curExp) folderNext = nx
    }
  }
  return {
    ...base,
    folder: {
      ...(base.folder || {}),
      expiresAt: folderExpiresAt || (base.folder && base.folder.expiresAt) || 0,
      next: folderNext
    },
    kind: MAIN_KIND,
    version: MAIN_VERSION,
    generatedAt: Date.now(),
    groupOwner: groupOwner || { code: OWNER_CODE, role: 'owner', since: 0 },
    policy: {
      ...(base.policy || {}),
      business: business ? { ...business } : null
    },
    members: Object.fromEntries(members),
    mainUpdatedAt
  }
}

/** 取某成员最新的包/初始包；调用方用它做下载和去重。 */
export function memberPack (main, code, kind = 'pack') {
  const m = main && main.members && main.members[code]
  if (!m) return null
  return kind === 'initialPack' ? m.initialPack : m.pack
}

/** 主文件文件名：带成员码，保证同一分组里多个人同时写不会互相覆盖。
 *  旧文件 `83-main-<storeId>.json` 仍能被 isTempMainFile 识别。 */
export function mainFileName ({ storeId, code, deviceId, at = Date.now() }) {
  const d = new Date(at)
  const p = n => String(n).padStart(2, '0')
  const stamp = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes())
  /* storeId 本身可能带 -（如 s-small-1），直接拼会把 parse 拆错；写入时换成 _，读取再还原。 */
  const storePart = String(storeId || 'store').replace(/-/g, '_').replace(/[^a-zA-Z0-9_]/g, '')
  return MAIN_FILE_PREFIX + storePart + '-' + String(code || 'm00') + '-' + String(deviceId || 'dev').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) + '-' + stamp + '.json'
}

/** 从文件名解析 writer code / storeId / deviceId，用于只删自己旧主文件，
 *  以及「同一成员同一设备只读最新一份、失败才回退历史副本」。 */
export function parseMainFileName (name) {
  const n = String(name || '').replace(/\.json$/i, '')
  if (!n.startsWith(MAIN_FILE_PREFIX)) return null
  /* 文件名结尾固定是 -YYYYMMDD-HHMM；先把时间尾巴摘掉，deviceId 里带 - 也能完整还原。 */
  const stamp = n.match(/-(\d{8}-\d{4})$/)
  const beforeStamp = stamp ? n.slice(0, stamp.index) : n
  const p = beforeStamp.slice(MAIN_FILE_PREFIX.length).split('-')
  /* 从左边找第一个合法成员码：storeId 里可能有 -，不能再假设 p[0] 一定是完整店号。
     新文件名把 storeId 的 - 写成 _，这里还原成 -。 */
  const codeIdxs = []
  for (let i = 0; i < p.length; i++) {
    if (isMemberCode(p[i])) codeIdxs.push(i)
  }
  if (!codeIdxs.length) return { storeId: p.join('-').replace(/_/g, '-'), code: '', deviceId: '', legacy: true }
  /* 店号本身也可能长成成员码（例如店号 a04）。文件名是 store-code-device，
     前两个 token 都合法时，第一个是店号、第二个才是成员码，不能把店号吞掉。 */
  const codeIdx = (codeIdxs[0] === 0 && codeIdxs.length > 1 && codeIdxs[1] === 1) ? 1 : codeIdxs[0]
  const storeId = p.slice(0, codeIdx).join('-').replace(/_/g, '-')
  const deviceId = p.slice(codeIdx + 1).join('-')
  return { storeId, code: p[codeIdx], deviceId, legacy: false }
}

/** 云群组「别人有没有新东西」的指纹：只看除自己以外成员的包 id + 上传时间。
 *  自己的包每轮都会换时间，不能算进来，否则永远判定有更新。
 *  返回 { sig, packCount, allMerged }：sig 相同且 allMerged 就可以直接停，
 *  不用再下载正文。 */
export function mainPullState (main, selfCode, mergedPackIds) {
  const self = String(selfCode || '')
  const merged = new Set(mergedPackIds || [])
  const items = []
  let packCount = 0
  let allMerged = true
  for (const [code, mem] of Object.entries((main && main.members) || {})) {
    if (!mem || !mem.pack || code === self) continue
    const p = mem.pack
    packCount++
    items.push(code + ':' + (p.packId || '') + ':' + (Number(p.uploadedAt) || 0))
    if (!p.packId || !merged.has(p.packId)) allMerged = false
  }
  items.sort()
  return {
    sig: packCount ? items.join('|') : '',
    packCount,
    allMerged
  }
}
