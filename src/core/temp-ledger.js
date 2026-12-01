/**
 * tempfile 分组「谁已经同步过」的紧凑账本
 * --------------------------------------------------------------------------
 * 分组标题最多 80 字符，正文下载又没有 CORS，读不到主文件里的 JSON。
 * 所以把成员的最新同步时间压进标题：
 *
 *   83L|<base36 分钟>|<成员码>:<距 base 的分钟+1>|...
 *   （0 专门表示「还没同步过」，否则 base 本身会被误读成已同步）
 *
 * - 成员码：新方案 3 位（o01/a01/s01，由店主分配）；旧 2 位 base36 继续兼容
 * - 标题最多 80 字符，3 位码 + 3 位偏移刚好放得下 10 人
 * - 时间：3 位 base36，最大 46655 分钟，覆盖 48 小时足够
 * - 最多 10 个成员；超过后标题以 83L! 开头，只展示、不自动删文件
 *
 * 这里只做编码/解码，不碰网络。
 */
const PREFIX = '83L|'
const OVERFLOW_PREFIX = '83L!'
const MAX_MEMBERS = 10
const MIN_MS = 60 * 1000

function hashCode (text) {
  let h = 2166136261
  const s = String(text || '')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(36).slice(-2).padStart(2, '0')
}

/** 没有店主分配成员码时的兜底：m + 2 位哈希。真正的 o01/a01/s01 来自分配。 */
export function memberCode (key) {
  return 'm' + hashCode(key)
}

function base36 (n, width = 0) {
  const s = Math.max(0, Math.floor(Number(n) || 0)).toString(36)
  return width ? s.padStart(width, '0') : s
}

function parseBase (s) {
  const n = parseInt(s, 36)
  return Number.isFinite(n) ? n * MIN_MS : 0
}

/** 解析标题里的账本；不是本程序的账本返回 null */
export function parseLedger (title) {
  const text = String(title || '')
  if (!text.startsWith(PREFIX) && !text.startsWith(OVERFLOW_PREFIX)) return null
  const overflow = text.startsWith(OVERFLOW_PREFIX)
  const parts = text.slice(4).split('|')
  const base = parseBase(parts[0] || '')
  const entries = []
  for (const part of parts.slice(1)) {
    const [code, off] = part.split(':')
    if (!/^[0-9a-z]{2,3}$/.test(code || '')) continue
    const offset = parseInt(off || '', 36)
    if (!Number.isFinite(offset)) continue
    entries.push({ code, time: (base && offset) ? base + (offset - 1) * MIN_MS : 0 })
  }
  return { overflow, base, entries }
}

function formatLedger (entries, base) {
  const unique = new Map()
  for (const e of entries) {
    if (!e || !e.code) continue
    const old = unique.get(e.code)
    if (!old || (Number(e.time) || 0) > (Number(old.time) || 0)) unique.set(e.code, e)
  }
  const list = [...unique.values()].slice(0, MAX_MEMBERS)
  const b = Math.floor((Number(base) || Date.now()) / MIN_MS)
  const overflow = unique.size > MAX_MEMBERS
  const parts = [base36(b, 5)]
  for (const e of list) {
    const t = Number(e.time) || 0
    const offset = t ? Math.max(1, Math.min(46655, 1 + Math.floor((t - b * MIN_MS) / MIN_MS))) : 0
    parts.push(e.code + ':' + base36(offset, 3))
  }
  return (overflow ? OVERFLOW_PREFIX : PREFIX) + parts.join('|')
}

/** 新增成员（时间默认 0，表示还没同步过） */
export function ensureMembers (title, members) {
  const ledger = parseLedger(title)
  const base = ledger ? ledger.base : Date.now()
  const entries = ledger ? ledger.entries.slice() : []
  for (const m of members || []) {
    const code = (m && m.code && /^[0-9a-z]{2,3}$/.test(String(m.code).toLowerCase()))
      ? String(m.code).toLowerCase()
      : memberCode(m && (m.key || m.code) ? (m.key || m.code) : m)
    if (!code) continue
    if (!entries.some(e => e.code === code)) entries.push({ code, time: Number(m && m.time) || 0 })
  }
  const next = formatLedger(entries, base || Date.now())
  return next === title ? title : next
}

/** 把某个成员的最新同步时间写进标题 */
export function markMember (title, key, time) {
  const ledger = parseLedger(title)
  const entries = ledger ? ledger.entries.slice() : []
  const code = /^[0-9a-z]{2,3}$/.test(String(key || '').toLowerCase()) ? String(key).toLowerCase() : memberCode(key)
  const at = Number(time) || Date.now()
  const old = entries.find(e => e.code === code)
  if (old) old.time = Math.max(Number(old.time) || 0, at)
  else entries.push({ code, time: at })
  return formatLedger(entries, ledger ? ledger.base : Date.now())
}

/** 所有成员都同步到的时间；有人没同步过就是 0，不能删文件 */
export function ledgerAckTime (title) {
  const ledger = parseLedger(title)
  if (!ledger || ledger.overflow || !ledger.entries.length) return 0
  let min = Infinity
  for (const e of ledger.entries) min = Math.min(min, Number(e.time) || 0)
  return Number.isFinite(min) ? min : 0
}

/** 给主文件用：把标题账本展开成可读成员列表 */
export function ledgerMembers (title) {
  const ledger = parseLedger(title)
  if (!ledger) return []
  return ledger.entries.map(e => ({ code: e.code, lastSyncAt: Number(e.time) || 0 }))
}

/** 当前这台设备/这个身份的稳定 key：代理用代理 id，普通用户用账号或设备 */
export function currentMemberKey ({ agentId, userId, email, deviceId } = {}) {
  if (agentId) return 'agent:' + agentId
  if (userId) return 'user:' + userId
  if (email) return 'user:' + email
  return 'device:' + (deviceId || 'local')
}
