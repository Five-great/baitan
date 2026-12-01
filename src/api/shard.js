/**
 * 【按店铺分片存储】-每个店铺一份独立 IndexedDB
 * --------------------------------------------------------------------------
 * 背景：一个店铺 3 万订单 / 5 万日志 / 8 万库存流水时，所有数据都在主库里，
 *      小店铺收一单也要跟着大库一起扫描、一起追加日志，越用越卡。
 * 做法：
 *   - 主库（stall3_<配置档>）只放跨店共用的数据：商品、库存行、分类、仓库、代理、设置；
 *   - 每店铺一个分片库（stall3_<配置档>__s_<店铺ID>），只放订单、日志、库存流水、挂单、杂费；
 *   - 写数据时按 row.storeId 落到对应分片，小店铺永远只碰自己那几行；
 *   - 启动时仍然把各分片读进内存（导出/合并是老结构，不能只说一半），
 *     但落盘/差异比较可以只扫当前店铺，避免小店铺被大店铺拖住。
 *
 * 为什么要单独一个文件：
 *   1) 大店铺的 .log 文件只会在它自己的分片里增长，不会把小店铺的库一起撑大；
 *   2) 以后要做懒加载时，只需换 readShard 的调用时机，不用再改表结构；
 *   3) 删店/退出代理直接删整个分片库，IndexedDB 的墓碑空间不会留在主库。
 *
 * 注意：分片只用于 IndexedDB。localStorage / 内存存储没有多库概念，
 *      调用方会退回主库整组写（见 store/app.js 的 shardedStorageAvailable）。
 */
import { createIndexedDBAdapter } from './indexeddb'

/** 按店铺分家的集合：这些集合的每一行都必须有 storeId（日志/杂费允许空，空行留主库） */
export const SHARD_COLLECTIONS = ['orders', 'logs', 'stockOps', 'holds', 'expenses']
const STORE = 'docs'

let baseName = ''
const adapters = new Map()

/** 当前主库名变化时同步（配置档切换 / 重建新库都要调） */
export function setShardBase (name) { baseName = String(name || '') }

export function currentShardBase () { return baseName }

/** IndexedDB 的库名不能太长，也不能带路径分隔符；店铺 id 本身就是 s-xxx 这种短串 */
function shardNameOf (storeId, base = baseName) {
  const safe = String(storeId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80)
  return (base || 'stall3') + '__s_' + (safe || 'global')
}

/** 这个店铺是否已经有独立分片库（没有时第一次写入会自动建） */
export async function shardExists (storeId, base = baseName) {
  if (!storeId || typeof indexedDB === 'undefined' || !indexedDB.databases) return false
  try {
    const names = (await indexedDB.databases()).map(d => d.name)
    return names.includes(shardNameOf(storeId, base))
  } catch (e) { return false }
}

async function adapterOf (storeId) {
  const key = shardNameOf(storeId)
  let item = adapters.get(key)
  if (item) return item
  const adapter = createIndexedDBAdapter(key)
  await adapter.init()
  item = { adapter, name: key }
  adapters.set(key, item)
  return item
}

/** 读一个分片里的某几个集合，返回 { orders: [...], logs: [...] } */
export async function readShard (storeId, names = SHARD_COLLECTIONS) {
  if (!storeId || typeof indexedDB === 'undefined') return {}
  let item
  try { item = await adapterOf(storeId) } catch (e) {
    console.warn('[shard] 打开分片失败', storeId, e)
    return {}
  }
  const out = {}
  for (const name of names) {
    try {
      const rows = await item.adapter.readPrefix(name + ':')
      out[name] = (rows || []).filter(v => v && typeof v === 'object')
    } catch (e) {
      console.warn('[shard] 读分片失败', storeId, name, e)
      out[name] = []
    }
  }
  return out
}

export async function shardWriteMany (storeId, pairs) {
  if (!storeId || !pairs || !pairs.length) return true
  const item = await adapterOf(storeId)
  return item.adapter.writeMany(pairs)
}

export async function shardDeleteMany (storeId, keys) {
  if (!storeId || !keys || !keys.length) return true
  const item = await adapterOf(storeId)
  return item.adapter.deleteMany(keys)
}

/** 分片实际行数：迁移校验用，不对就不删旧数据 */
export async function shardCount (storeId, name) {
  if (!storeId || typeof indexedDB === 'undefined') return 0
  try {
    const item = await adapterOf(storeId)
    const keys = await item.adapter.listKeys(name + ':')
    return (keys || []).length
  } catch (e) { return 0 }
}

/** 列出某个店铺分片里某集合的所有行键（迁移时用来精确删主库旧行） */
export async function shardListKeys (storeId, name) {
  if (!storeId || typeof indexedDB === 'undefined') return []
  try {
    const item = await adapterOf(storeId)
    return (await item.adapter.listKeys(name + ':')) || []
  } catch (e) { return [] }
}

export async function closeShard (storeId) {
  const key = shardNameOf(storeId)
  const item = adapters.get(key)
  if (!item) return
  try { await item.adapter.close() } catch (e) {}
  adapters.delete(key)
}

export async function closeAllShards () {
  for (const [key, item] of adapters.entries()) {
    try { await item.adapter.close() } catch (e) {}
    adapters.delete(key)
  }
}

/** 删除一个店铺分片（删店 / 退出共管 / 退出代理时调用；调用前先 closeShard） */
export async function deleteShard (storeId, base = baseName) {
  const name = shardNameOf(storeId, base)
  await closeShard(storeId)
  if (typeof indexedDB === 'undefined') return true
  return new Promise(resolve => {
    try {
      const req = indexedDB.deleteDatabase(name)
      req.onsuccess = () => resolve(true)
      req.onerror = req.onblocked = () => resolve(false)
    } catch (e) { resolve(false) }
  })
}

/** 带某个主库前缀的全部分片名（重建/清理旧库时用） */
export async function listShardDbNames (base = baseName) {
  if (typeof indexedDB === 'undefined' || !indexedDB.databases) return []
  try {
    const prefix = (base || 'stall3') + '__s_'
    return (await indexedDB.databases()).map(d => d.name).filter(n => n && n.startsWith(prefix))
  } catch (e) { return [] }
}

export { STORE as SHARD_DOC_STORE, shardNameOf }
