/**
 * 自动云同步专用 Worker（v3.11.83）
 * --------------------------------------------------------------------------
 * 为什么单独一条线程：
 *   自动同步以前在主线程做「读全店 → 拼包 → JSON.stringify → 压缩 → 上传 → 下载 → 解压 → 合并」，
 *   大店几万单时这一串会把收银的点击卡住。这里把真正吃 CPU 的活搬到 Worker：
 *     1) extract  ：直接从 IndexedDB 读本店分片 + 主库跨店数据，拼出店铺包（不经过 Vue 响应式）
 *     2) encode   ：LZ 压缩 / 纯 JSON 二选一，和 sync-codec 的 PACK1 格式完全兼容
 *     3) upload   ：FormData 上传独立临时文件
 *     4) fetch    ：下载 + 解压 + JSON.parse 一次完成
 *     5) mergePlan：读本地库 + 远端包，按 mergeAll 规则算出「只差哪些行」的增量计划
 *  合并只回传差异行，不回传整包：主线程不用再 assign 几万行，也保住了原对象引用，
 *  落盘时只写真正变化的那几行。
 *
 * 注意：Worker 读不到 localStorage，所以库名 / 接口地址 / 店铺快照都由主线程传进来。
 */
import LZString from 'lz-string'
import { mergeAll } from '../core/merge'
import { newId } from '../core/schema'
import { createIndexedDBAdapter } from '../api/indexeddb'
import { readShard, setShardBase } from '../api/shard'

const SHARD_COLLECTIONS = ['orders', 'logs', 'stockOps', 'holds', 'expenses']
const MAIN_COLLECTIONS = ['stores', 'warehouses', 'products', 'stocks', 'categories', 'agents']

const r2 = n => Math.round((Number(n) || 0) * 100) / 100
const textBytes = t => {
  try { return new TextEncoder().encode(t).length } catch (e) { return t.length }
}

function toArray (v) { return Array.isArray(v) ? v.filter(Boolean) : [] }

/** 读一个集合：主库既可能整组存（stores），也可能按行存（products:p1） */
async function readCollection (adapter, name) {
  try {
    const whole = await adapter.read(name)
    if (Array.isArray(whole)) return whole.filter(Boolean)
  } catch (e) {}
  try {
    const rows = await adapter.readPrefix(name + ':')
    return toArray(rows)
  } catch (e) { return [] }
}

async function readLocal (dbName, shardBase, storeId, withShard = true, wantedShard = SHARD_COLLECTIONS) {
  const adapter = createIndexedDBAdapter(dbName)
  await adapter.init()
  const collections = {}
  for (const name of MAIN_COLLECTIONS) collections[name] = await readCollection(adapter, name)
  let settings = {}
  try { settings = (await adapter.read('settings')) || {} } catch (e) {}
  if (withShard) {
    setShardBase(shardBase)
    const shard = await readShard(storeId, wantedShard)
    for (const name of SHARD_COLLECTIONS) collections[name] = toArray(shard && shard[name])
  } else {
    for (const name of SHARD_COLLECTIONS) collections[name] = []
  }
  return { collections, settings }
}

/** 和 store/app.js 的 storeScopeData 同一套范围：只带这家店 + 它挂的仓 + 仓里有货的共享商品 */
function scopeStore (collections, storeId, payFallback) {
  const store = (collections.stores || []).find(s => s.id === storeId)
  if (!store) return null
  const whIds = (store.warehouseIds || []).filter(id => (collections.warehouses || []).some(w => w.id === id))
  const inScope = s => (s.locType === 'store' && s.locId === storeId) ||
    (s.locType === 'warehouse' && whIds.includes(s.locId))
  const stocks = (collections.stocks || []).filter(inScope)
  const scopedIds = new Set(stocks.filter(s => r2(s.qty) !== 0).map(s => s.productId))
  const products = (collections.products || []).filter(p => p.storeId === storeId || scopedIds.has(p.id))
  const productIds = new Set(products.map(p => p.id))
  const catIds = new Set(products.map(p => p.cat).filter(Boolean))
  const pay = {
    ...store,
    wechatQR: store.wechatQR || (store.mine ? (payFallback.wechatQR || '') : ''),
    alipayQR: store.alipayQR || (store.mine ? (payFallback.alipayQR || '') : ''),
    minDiscount: Number(store.minDiscount) || (store.mine ? (Number(payFallback.minDiscount) || 8) : 8)
  }
  return {
    store: { ...pay, warehouseIds: whIds },
    data: {
      stores: [pay],
      warehouses: (collections.warehouses || []).filter(w => whIds.includes(w.id)),
      products,
      stocks: stocks.filter(s => productIds.has(s.productId)),
      categories: (collections.categories || []).filter(cat => catIds.has(cat.id) || (cat.storeIds || []).includes(storeId)),
      orders: (collections.orders || []).filter(o => o.storeId === storeId),
      holds: (collections.holds || []).filter(h => h.storeId === storeId),
      logs: (collections.logs || []).filter(l => l.storeId === storeId),
      agents: (collections.agents || []).filter(a => a.parentStoreId === storeId),
      stockOps: (collections.stockOps || []).filter(o => productIds.has(o.productId) && inScope(o)),
      expenses: (collections.expenses || []).filter(e => !e.storeId || e.storeId === storeId)
    }
  }
}

/** 自检：条目数不能是空壳（有的 WebView 克隆 Proxy 会把数组元素变成 null） */
function verifyPackBodies (pack) {
  const cnt = (pack && pack.counts) || {}
  const c = (pack && pack.collections) || {}
  const bad = []
  for (const k of Object.keys(cnt)) {
    const want = Number(cnt[k]) || 0
    if (!want) continue
    const got = Array.isArray(c[k]) ? c[k].filter(Boolean).length : 0
    if (got < want) bad.push(k + ' 应 ' + want + ' 条、有内容 ' + got + ' 条')
  }
  if (bad.length) throw new Error('导出数据不完整（' + bad.join('；') + '）')
}

function encodeText (pack, preferCompress) {
  const json = JSON.stringify(pack)
  if (!preferCompress) return { text: json, packed: false, bytes: textBytes(json) }
  let packed = ''
  try { packed = 'PACK1:' + LZString.compressToBase64(json) } catch (e) { packed = '' }
  if (!packed) return { text: json, packed: false, bytes: textBytes(json) }
  return textBytes(packed) < textBytes(json)
    ? { text: packed, packed: true, bytes: textBytes(packed) }
    : { text: json, packed: false, bytes: textBytes(json) }
}

function decodeText (raw) {
  let t = String(raw || '').replace(/^\uFEFF/, '').trim()
  if (!t) throw new Error('内容是空的')
  if (/^PACK1:/i.test(t)) {
    const plain = LZString.decompressFromBase64(t.slice(6).replace(/\s+/g, ''))
    if (!plain) throw new Error('压缩包不完整（可能被截断了）')
    return JSON.parse(plain)
  }
  try { return JSON.parse(t) } catch (e) {}
  const a = t.indexOf('{')
  const b = t.lastIndexOf('}')
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1))
  throw new Error('数据包格式不对')
}

async function timedFetch (url, opts = {}, timeoutMs = 45000) {
  const ctl = new AbortController()
  const timer = setTimeout(() => { try { ctl.abort() } catch (e) {} }, timeoutMs)
  try {
    const res = await fetch(url, { ...opts, signal: ctl.signal })
    return res
  } finally { clearTimeout(timer) }
}

function normalizeUpload (json, fallbackName, origin) {
  const raw = (json && json.files && json.files[0]) ||
    (json && json.data && json.data.files && json.data.files[0]) || null
  if (!raw) throw new Error('上传接口没有返回文件信息')
  const name = String(raw.name || raw.filename || fallbackName)
  let pageUrl = String(raw.url || '')
  let downloadUrl = String(raw.downloadUrl || '')
  if (pageUrl && !/^https?:\/\//i.test(pageUrl)) { try { pageUrl = new URL(pageUrl, origin).toString() } catch (e) {} }
  if (!downloadUrl && pageUrl) downloadUrl = pageUrl.replace(/\/+$/, '') + '/download'
  else if (downloadUrl && !/^https?:\/\//i.test(downloadUrl)) { try { downloadUrl = new URL(downloadUrl, origin).toString() } catch (e) {} }
  return {
    id: String(raw.id || ''),
    name,
    size: Number(raw.size) || 0,
    url: pageUrl,
    downloadUrl,
    expiresAt: Number(raw.expiryTime || raw.expiresAt) || 0,
    createdAt: Number(raw.createdAt || 0) || 0
  }
}

/** 上传文本包；和 tempfile 的 upload/local 完全同一接口，只是搬到线程里 */
async function uploadPack ({ apiBase, origin, name, text, expiryHours, timeoutMs }) {
  const fd = new FormData()
  const file = new File([text], name, { type: 'application/json' })
  fd.append('files', file, name)
  fd.append('expiryHours', String(Math.max(1, Number(expiryHours) || 1)))
  const res = await timedFetch(apiBase + '/upload/local', {
    method: 'POST',
    body: fd
  }, timeoutMs || 60000)
  if (!res.ok) throw new Error('上传失败 HTTP ' + res.status)
  const json = await res.json().catch(() => null)
  return normalizeUpload(json, name, origin)
}

/** 提取 + 编码 + 上传，一条链路全在线程里 */
async function extractAndUpload (payload) {
  const t0 = Date.now()
  const local = await readLocal(payload.dbName, payload.shardBase, payload.storeId)
  const tRead = Date.now()
  const scope = scopeStore(local.collections, payload.storeId, payload.payFallback || {})
  if (!scope) throw new Error('找不到当前店铺，无法导出')
  const pack = {
    app: 'stall-assistant',
    version: 3,
    kind: 'store',
    exportedAt: Date.now(),
    from: { deviceId: payload.deviceId, storeName: scope.store.name, userId: (payload.user || {}).id || '' },
    user: payload.user || null,
    store: { ...scope.store, ownerAuthUserId: scope.store.ownerAuthUserId || (payload.user || {}).id || '' },
    targetStoreId: scope.store.id,
    collections: scope.data,
    meta: { activeStoreId: scope.store.id, role: 'owner', schemaVersion: 1 },
    counts: {
      products: scope.data.products.length,
      stocks: scope.data.stocks.length,
      orders: scope.data.orders.length,
      holds: scope.data.holds.length,
      logs: scope.data.logs.length,
      stockOps: scope.data.stockOps.length,
      expenses: scope.data.expenses.length
    }
  }
  Object.assign(pack, payload.packMeta || {})
  verifyPackBodies(pack)
  const tPack = Date.now()
  const encoded = encodeText(pack, true)
  const tEncode = Date.now()
  const up = await uploadPack({
    apiBase: payload.apiBase,
    origin: payload.origin,
    name: payload.fileName,
    text: encoded.text,
    expiryHours: payload.expiryHours,
    timeoutMs: payload.timeoutMs
  })
  const tEnd = Date.now()
  return {
    up,
    exportedAt: pack.exportedAt,
    counts: pack.counts,
    audience: pack.audience,
    bytes: encoded.bytes,
    packed: encoded.packed,
    ms: { read: tRead - t0, pack: tPack - tRead, encode: tEncode - tPack, upload: tEnd - tEncode, total: tEnd - t0 }
  }
}

/** 下载 + 解压 + JSON.parse */
async function fetchPack ({ url, timeoutMs }) {
  const res = await timedFetch(url, { mode: 'cors' }, timeoutMs || 45000)
  if (!res.ok) throw new Error('下载失败 HTTP ' + res.status)
  const text = await res.text()
  const pack = decodeText(text)
  return { pack, bytes: text.length }
}

/** 仓库对齐：和 importStorePack 的 remap 规则保持一致（originId 优先，其次主人 + 名称） */
function remapPack (pack, local, localOwner) {
  const c = { ...(pack.collections || {}) }
  const localWhs = local.warehouses || []
  const packOwner = (pack.from && pack.from.deviceId) || 'pack'
  const originOf = (w, owner) => w.originId || ((w.ownerId || owner || 'local') + ':' + w.id)
  const remap = {}
  const whs = (c.warehouses || []).map(w => ({ ...w }))
  whs.forEach(w => {
    if (!w.ownerId) w.ownerId = packOwner
    if (!w.originId) w.originId = (w.ownerId || packOwner) + ':' + w.id
    const origin = w.originId
    const byOrigin = localWhs.find(x => originOf(x, localOwner) === origin)
    if (byOrigin) {
      remap[w.id] = byOrigin.id
      w.id = byOrigin.id
      w.updatedAt = Math.max(Number(byOrigin.updatedAt) || 0, Number(w.updatedAt) || 0)
      return
    }
    const byName = localWhs.find(x => (x.ownerId || localOwner) === w.ownerId && x.name === w.name)
    if (byName) {
      remap[w.id] = byName.id
      w.id = byName.id
      w.originId = originOf(byName, localOwner)
      w.updatedAt = Math.max(Number(byName.updatedAt) || 0, Number(w.updatedAt) || 0)
      return
    }
    const clash = localWhs.find(x => x.id === w.id && originOf(x, localOwner) !== origin)
    if (clash) {
      const nid = newId('w')
      remap[w.id] = nid
      w.id = nid
    }
  })
  const localOps = local.stockOps || []
  const localOrigin = o => o.originId || ((o.deviceId || localOwner) + ':' + o.id)
  const originIndex = new Map()
  const idIndex = new Map()
  for (const x of localOps) {
    const org = localOrigin(x)
    if (!originIndex.has(org)) originIndex.set(org, x)
    if (x.id && !idIndex.has(x.id)) idIndex.set(x.id, x)
  }
  const opRemap = {}
  const ops = (c.stockOps || []).map(o => {
    if (!o.originId) o.originId = (o.deviceId || packOwner) + ':' + o.id
    const twin = originIndex.get(o.originId)
    if (twin) { opRemap[o.id] = twin.id; return { ...o, id: twin.id } }
    if (idIndex.has(o.id)) {
      const nid = newId('so')
      opRemap[o.id] = nid
      return { ...o, id: nid }
    }
    return o
  })
  c.warehouses = whs
  c.stores = (c.stores || []).map(st => ({ ...st, warehouseIds: (st.warehouseIds || []).map(id => remap[id] || id) }))
  c.stocks = (c.stocks || []).map(st => (st.locType === 'warehouse' && remap[st.locId] ? { ...st, locId: remap[st.locId] } : st))
  c.stockOps = ops.map(o => (o.locType === 'warehouse' && remap[o.locId] ? { ...o, locId: remap[o.locId] } : o))
  c.logs = (c.logs || []).map(l => ({
    ...l,
    warehouseId: l.warehouseId && remap[l.warehouseId] ? remap[l.warehouseId] : l.warehouseId,
    opIds: (l.opIds || []).map(id => opRemap[id] || id)
  }))
  if (pack.store) pack.store = { ...pack.store, warehouseIds: (pack.store.warehouseIds || []).map(id => remap[id] || id) }
  return { c, remap }
}

function rowKey (name, row) {
  if (!row) return ''
  if (name === 'stocks') return row.productId + '|' + row.locType + '|' + row.locId
  return String(row.id || '')
}

function rowJson (row) {
  try { return JSON.stringify(row) } catch (e) { return '' }
}

/** 只回传差异：主线程拿到后按 id 就地更新，不整组替换，保留对象引用 */
function buildPlan (name, localRows, mergedRows) {
  const localMap = new Map()
  for (const r of localRows || []) {
    const k = rowKey(name, r)
    if (k && !localMap.has(k)) localMap.set(k, r)
  }
  const upserts = []
  for (const r of mergedRows || []) {
    const k = rowKey(name, r)
    if (!k) continue
    const old = localMap.get(k)
    if (!old || rowJson(old) !== rowJson(r)) upserts.push(r)
  }
  return upserts
}

/** 合并计划：整段合并在线程里跑，回传的只是差异行 */
async function mergePlan (payload) {
  const t0 = Date.now()
  const pack = payload.pack
  if (!pack || !pack.collections) throw new Error('这不是店铺数据包')
  const cnt = pack.counts
  if (cnt) {
    const c = pack.collections || {}
    const bad = []
    for (const k of Object.keys(cnt)) {
      const want = Number(cnt[k]) || 0
      const got = Array.isArray(c[k]) ? c[k].filter(Boolean).length : 0
      if (got < want) bad.push(k + ' 应 ' + want + ' 条、有内容 ' + got + ' 条')
    }
    if (bad.length) throw new Error('数据包是空壳（' + bad.join('；') + '）')
  }
  const local = await readLocal(payload.dbName, payload.shardBase, payload.storeId, true, SHARD_COLLECTIONS)
  const tRead = Date.now()
  const { c, remap } = remapPack(pack, local.collections, payload.deviceId || 'local')
  const merged = mergeAll(
    { collections: local.collections, settings: local.settings, meta: {} },
    { collections: c },
    { fromRole: 'owner' }
  )
  const upserts = {}
  const names = [...MAIN_COLLECTIONS, ...SHARD_COLLECTIONS]
  for (const name of names) {
    upserts[name] = buildPlan(name, local.collections[name], merged.collections[name])
  }
  const tMerge = Date.now()
  return {
    upserts,
    report: merged.report,
    store: pack.store || null,
    remap,
    ms: { read: tRead - t0, merge: tMerge - tRead, total: Date.now() - t0 },
    counts: Object.fromEntries(names.map(n => [n, upserts[n].length]))
  }
}

self.onmessage = async e => {
  const msg = e.data || {}
  const id = msg.id
  if (msg.op === 'ping') { self.postMessage({ id, pong: true }); return }
  try {
    let result
    if (msg.op === 'extractAndUpload') result = await extractAndUpload(msg.payload || {})
    else if (msg.op === 'fetchPack') result = await fetchPack(msg.payload || {})
    else if (msg.op === 'mergePlan') result = await mergePlan(msg.payload || {})
    else if (msg.op === 'uploadText') {
      const p = msg.payload || {}
      result = await uploadPack({
        apiBase: p.apiBase, origin: p.origin, name: p.name, text: p.text,
        expiryHours: p.expiryHours, timeoutMs: p.timeoutMs
      })
    } else throw new Error('未知任务：' + msg.op)
    self.postMessage({ id, result })
  } catch (err) {
    self.postMessage({ id, error: (err && err.message) ? err.message : String(err) })
  }
}
