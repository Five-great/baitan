/**
 * 存储入口：第一次打开探测一次，之后沿用上次选定的方案
 * --------------------------------------------------------------------------
 * 1) 第一次启动按能力探测：IndexedDB → localStorage → 内存；
 * 2) 选定后把 kind 写进 localStorage 的一个小键（stall3:driver），下次直接用，
 *    不再每次启动都试一遍 IndexedDB（隐私模式下探测失败会报一堆错，体验很差）；
 * 3) 若上次选的那种这次打不开（比如换了隐私窗口），自动清掉偏好重新探测。
 *
 * 上层只看到 storage.read / write 这组方法，完全不知道底层是谁。
 * 想换成「后端接口」只需要把 createRemoteAdapter() 塞进 candidates 第一位。
 */
import { createIndexedDBAdapter } from './indexeddb'
import { createLocalStorageAdapter } from './localstorage'
import { createMemoryAdapter } from './memory'

let current = null
export const storageErrors = []

/* 记住「这台浏览器用哪种存储」的钥匙。只放一个短字符串，几字节。 */
const DRIVER_KEY = 'stall3:driver'

/* ---------- 配置档（Profile）：一个设备上可以有多个用户/店铺，各自独立的 IndexedDB ----------
   - profiles 列表存在 localStorage（跨配置档共享）
   - 当前配置档 id 也存在 localStorage
   - 每个配置档对应一个独立的 IndexedDB 数据库名：stall3_profile_<id>
   - 切换配置档 = 换 dbName = 整个数据上下文换掉
   */
const PROFILES_KEY = 'stall3:profiles'
const CURRENT_PROFILE_KEY = 'stall3:currentProfile'

function readProfiles () {
  try {
    const raw = window.localStorage.getItem(PROFILES_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr : []
  } catch (e) { return [] }
}
function saveProfiles (list) {
  try { window.localStorage.setItem(PROFILES_KEY, JSON.stringify(list)) } catch (e) {}
}
function readCurrentProfileId () {
  try { return window.localStorage.getItem(CURRENT_PROFILE_KEY) || '' } catch (e) { return '' }
}
function saveCurrentProfileId (id) {
  try { if (id) window.localStorage.setItem(CURRENT_PROFILE_KEY, id) } catch (e) {}
}
/** 获取当前配置档；没有就建一个默认的 */
export function getOrCreateProfile () {
  let list = readProfiles()
  let curId = readCurrentProfileId()
  if (!curId || !list.find(p => p.id === curId)) {
    // 没有当前配置档：用第一个，或者新建默认的
    if (!list.length) {
      const id = 'p-' + Date.now().toString(36)
      list = [{ id, name: '我的小店', createdAt: Date.now() }]
      saveProfiles(list)
    }
    curId = list[0].id
    saveCurrentProfileId(curId)
  }
  return list.find(p => p.id === curId) || list[0]
}
export function listProfiles () { return readProfiles() }
/** 按代理/共享编号找已存在的配置档：同一个链接重复打开时不再新建一个库 */
export function findProfileByAgentCode (code, name = '') {
  const c = String(code || '').trim().toUpperCase()
  if (!c) return ''
  const list = readProfiles()
  const exact = list.find(p => String(p.agentCode || '').toUpperCase() === c)
  if (exact) return exact.id
  /* 兼容旧配置档：老版本没写 agentCode，只能按精确名字兜底一次 */
  if (name) {
    const legacy = list.find(p => !p.agentCode && String(p.name || '') === String(name))
    if (legacy) return legacy.id
  }
  return ''
}
export function addProfile (name, extra = {}) {
  const code = String(extra.agentCode || '').trim().toUpperCase()
  const list = readProfiles()
  if (code) {
    const exact = list.find(p => String(p.agentCode || '').toUpperCase() === code)
    if (exact) return exact.id
    /* 旧版没有 agentCode 的代理配置档：名字相同就复用，避免升级后第一次又建一个库 */
    const legacy = list.find(p => !p.agentCode && String(p.name || '') === String(name || ''))
    if (legacy) {
      legacy.agentCode = code
      saveProfiles(list)
      return legacy.id
    }
  }
  const id = 'p-' + Date.now().toString(36)
  list.push({ id, name: name || '新配置档', createdAt: Date.now(), ...(code ? { agentCode: code } : {}) })
  saveProfiles(list)
  return id
}
export function switchProfile (id) { saveCurrentProfileId(id) }
export function renameProfile (id, name) {
  const list = readProfiles()
  const p = list.find(x => x.id === id)
  if (p) { p.name = name; saveProfiles(list) }
}
export function removeProfile (id) {
  let list = readProfiles()
  list = list.filter(x => x.id !== id)
  saveProfiles(list)
  if (readCurrentProfileId() === id) {
    saveCurrentProfileId(list.length ? list[0].id : '')
  }
}
/** 当前配置档对应的 IndexedDB 数据库名 */
/**
 * 【体积】-当前库名：默认按配置档命名，但允许"换库"
 * 压缩/重建时先把数据写进 stall3_<pid>__c2，写全校验过再把指针切过去，
 * 中途断电/崩溃旧库还在，不会出现"删了还没写回来"的半成品。
 */
const DB_OVERRIDE_KEY = 'stall3:dbOverride'
function readOverride () {
  try { return JSON.parse(window.localStorage.getItem(DB_OVERRIDE_KEY) || '{}') } catch (e) { return {} }
}
export function dbNameForProfile (profileId) {
  const base = 'stall3_' + profileId
  const map = readOverride()
  return map[profileId] || base
}
export function currentDbName () {
  return dbNameForProfile(getOrCreateProfile().id)
}
/** 把某个配置档切到新库（写全并校验之后才调用） */
export function setDbOverride (profileId, dbName) {
  const map = readOverride()
  if (dbName) map[profileId] = dbName
  else delete map[profileId]
  try { window.localStorage.setItem(DB_OVERRIDE_KEY, JSON.stringify(map)) } catch (e) {}
}
/** 该配置档的"原始库名"（默认档名，切换后 old 就是它） */
export function baseDbName (profileId) { return 'stall3_' + profileId }

/** 只在浏览器里判断某个库是否真的存在，避免为了探测把空库建出来 */
async function dbExists (name) {
  try {
    if (typeof indexedDB === 'undefined' || !indexedDB.databases) return true
    const dbs = await indexedDB.databases()
    return dbs.some(d => d.name === name)
  } catch (e) { return true }
}

/**
 * 找出「这家店 + 这个代理身份」已经落在哪个配置档里。
 * 代理链接重复打开时先查这里：本机已经有真实店铺和代理记录，就直接切过去打开，
 * 不再把同一份数据往当前配置档里再导一遍，也不新建一个空档。
 * 只读 agents/stores 两个小集合，不碰商品订单。
 */
export async function findProfileWithAgentStore ({ code = '', parentStoreId = '' } = {}) {
  const c = String(code || '').trim().toUpperCase()
  if (!c || typeof indexedDB === 'undefined') return null
  const list = readProfiles()
  if (!list.length) return null
  const curId = readCurrentProfileId()
  /* 当前配置档优先：同机店主自己的账本里已经有这个代理时，应该留在原档打开 */
  const ordered = list.slice().sort((a, b) => (a.id === curId ? -1 : b.id === curId ? 1 : 0))
  for (const p of ordered) {
    const dbName = dbNameForProfile(p.id)
    if (!(await dbExists(dbName))) continue
    const adapter = createIndexedDBAdapter(dbName)
    try {
      await adapter.init()
      const agents = await adapter.read('agents')
      const stores = await adapter.read('stores')
      const agent = (Array.isArray(agents) ? agents : [])
        .find(a => String(a.code || '').toUpperCase() === c)
      if (!agent) continue
      /* sid 可能来自旧链接的占位店；真实上级店以代理记录为准，两者都认 */
      const ids = [String(parentStoreId || ''), String(agent.parentStoreId || '')].filter(Boolean)
      const store = (Array.isArray(stores) ? stores : [])
        .find(s => !s.placeholder && ids.includes(String(s.id)))
      if (store) return { profileId: p.id, dbName, storeId: store.id, agentId: agent.id }
    } catch (e) {
      /* 某个旧库打不开不影响继续找下一个 */
    } finally {
      try { await adapter.close() } catch (e) {}
    }
  }
  return null
}

function readDriverPref () {
  try { return window.localStorage.getItem(DRIVER_KEY) || '' } catch (e) { return '' }
}
function saveDriverPref (kind) {
  try { if (kind) window.localStorage.setItem(DRIVER_KEY, kind) } catch (e) { /* 隐私模式写不了就算了 */ }
}
function clearDriverPref () {
  try { window.localStorage.removeItem(DRIVER_KEY) } catch (e) {}
}

/** kind → 适配器工厂（新增存储类型时在这里补一行） */
function factoryOf (kind, dbName) {
  const k = String(kind || '').toLowerCase()
  if (k === 'indexeddb') return () => createIndexedDBAdapter(dbName)
  if (k === 'localstorage') return () => createLocalStorageAdapter(dbName)
  if (k === 'memory') return () => createMemoryAdapter()
  return null
}

/**
 * @param {{dbName?:string, adapter?:object}} opts
 *   opts.adapter 传了就优先用（比如 remote / 测试替身）
 */
export async function initStorage (opts = {}) {
  const dbName = opts.dbName || currentDbName()

  /* 显式传了适配器（remote / 测试）就不走偏好，尊重调用方 */
  if (opts.adapter) {
    await opts.adapter.init()
    current = opts.adapter
    return opts.adapter
  }

  const pref = readDriverPref()
  const prefFactory = pref ? factoryOf(pref, dbName) : null
  const defaults = [
    () => createIndexedDBAdapter(dbName),
    () => createLocalStorageAdapter(dbName),
    () => createMemoryAdapter()
  ]
  /* 上次选过的排最前；没有偏好就按探测顺序 */
  const candidates = prefFactory ? [prefFactory, ...defaults] : defaults

  for (const make of candidates) {
    const adapter = make()
    try {
      await adapter.init()
      current = adapter
      saveDriverPref(adapter.kind)
      return adapter
    } catch (e) {
      storageErrors.push((adapter.kind || '?') + ': ' + (e && e.message ? e.message : e))
    }
  }
  clearDriverPref()
  throw new Error('没有可用的存储：' + storageErrors.join(' / '))
}

/**
 * 存储用量：给「我的」页面显示
 * - IndexedDB 这类走 navigator.storage.estimate()（浏览器给的是整个 origin 的用量与配额）
 * - localStorage 自己把 key+value 的长度加起来（UTF-16，按 2 字节/字符粗算）
 * 两者都不保证精确到字节，用作「大概占多少」足够。
 */
export async function storageUsage () {
  let estimate = null
  try { estimate = await navigator.storage.estimate() } catch (e) { /* 老浏览器没有 */ }
  let localBytes = 0
  let localKeys = 0
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i) || ''
      const v = window.localStorage.getItem(k) || ''
      localBytes += (k.length + v.length) * 2
      localKeys++
    }
  } catch (e) { /* 隐私模式读不了 */ }
  return {
    kind: current ? current.kind : '',
    label: current ? current.label : '未初始化',
    driver: readDriverPref(),
    estimate,
    localBytes,
    localKeys
  }
}

export function storageInfo () {
  return current ? { kind: current.kind, label: current.label } : { kind: '', label: '未初始化' }
}

/**
 * 【体积】-存储体检：把 IndexedDB 里每个库、每个集合各占多少字节数出来
 * 背景：手机上 IndexedDB 可能到 2MB+，而导出的同步包只有几百 KB ——
 *      差额通常来自「历史配置档留下的旧库」（每个 profile 一个 stall3_xxx 库）
 *      和「图片/流水/日志」这类容易膨胀的集合。光看总用量说不清，得拆开看。
 * eg: stall3_p-abc 900KB（products 780KB 里全是商品图）+ stall3_old 600KB 的旧库
 */
export async function dbBreakdown (currentName) {
  const out = { dbs: [], current: currentName || '', total: 0 }
  let names = []
  /* 不只数 stall3_*：同一个站点下别的库也吃配额，得一起列出来才知道 2.6MB 花在哪 */
  try { names = (await indexedDB.databases()).map(d => d.name).filter(Boolean) } catch (e) { names = currentName ? [currentName] : [] }
  for (const name of names) {
    const keys = []
    let size = 0
    await new Promise(resolve => {
      let db = null
      try {
        const req = indexedDB.open(name)
        req.onsuccess = () => {
          db = req.result
          try {
            const store = db.transaction('docs', 'readonly').objectStore('docs')
            const g = store.getAllKeys()
            g.onsuccess = () => {
              const ks = g.result || []
              if (!ks.length) { db.close(); resolve(); return }
              let i = 0
              ks.forEach(k => {
                const v = store.get(k)
                v.onsuccess = () => {
                  const bytes = JSON.stringify(v.result == null ? null : v.result).length
                  size += bytes
                  keys.push([k, bytes])
                  if (++i === ks.length) { db.close(); resolve() }
                }
                v.onerror = () => { if (++i === ks.length) { db.close(); resolve() } }
              })
            }
            g.onerror = () => { db.close(); resolve() }
          } catch (e) { db.close(); resolve() }
        }
        req.onerror = () => resolve()
      } catch (e) { resolve() }
    })
    out.dbs.push({ name, size, keys: keys.sort((a, b) => b[1] - a[1]) })
    out.total += size
  }
  out.dbs.sort((a, b) => b.size - a.size)
  return out
}

/** 删掉非当前配置档的旧库（清空/换配置档后残留的那种），当前库永远保留 */
/** 【分片】-当前主库名下面的 `__s_*` 是当前店铺的分片，也属于“当前库”，不能误删 */
export async function dropOtherDbs (keepName) {
  let names = []
  try { names = (await indexedDB.databases()).map(d => d.name).filter(Boolean) } catch (e) { return { dropped: 0 } }
  let dropped = 0
  const keepShardPrefix = keepName ? keepName + '__s_' : ''
  for (const name of names) {
    if (!/^stall3/.test(name) || name === keepName) continue
    if (keepShardPrefix && name.startsWith(keepShardPrefix)) continue
    await new Promise(resolve => {
      const req = indexedDB.deleteDatabase(name)
      req.onsuccess = () => { dropped++; resolve() }
      req.onerror = () => resolve()
      req.onblocked = () => resolve()
    })
  }
  return { dropped }
}

/** 便捷方法：让 store 少写点 try/catch */
export const storage = {
  async read (key) { return current.read(key) },
  async write (key, value) { return current.write(key, value) },
  /* 多个 key 合并成一次事务写（IndexedDB 才有意义，其它适配器退化成循环） */
  async writeMany (pairs) {
    if (!pairs || !pairs.length) return true
    if (current && typeof current.writeMany === 'function') return current.writeMany(pairs)
    for (const [key, value] of pairs) await current.write(key, value)
    return true
  },
  /* 【启动速度】-一次取某个前缀下的所有行（IndexedDB 走 getAll，一个事务搞定）。
     老适配器没实现就返回 null，上层退回 listKeys + 逐行 read */
  async readPrefix (prefix) {
    if (current && typeof current.readPrefix === 'function') return current.readPrefix(prefix)
    return null
  },
  /* 按行存要用到的三个能力；适配器没实现就退化（上层自己判断） */
  async listKeys (prefix) {
    if (current && typeof current.listKeys === 'function') return current.listKeys(prefix)
    return []
  },
  async deleteMany (keys) {
    if (!keys || !keys.length) return true
    if (current && typeof current.deleteMany === 'function') return current.deleteMany(keys)
    for (const k of keys) await current.remove(k)
    return true
  },
  async remove (key) { return current.remove(key) },
  async clear () { return current.clear() },
  /* 关掉当前连接：删库之前必须先松手，否则 deleteDatabase 会一直 blocked */
  async close () { if (current && current.close) return current.close() }
}
