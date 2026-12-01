/**
 * 示例数据：第一次打开（或点「恢复示例」）时写进 IndexedDB
 * --------------------------------------------------------------------------
 * 原则：示例不是「结构占位」，而是一段**能对得上账的真实三天**。
 *  - 库存不是随手填的数字：每条库存都由「入库 / 调拨 / 拆卷 / 盘点 / 卖货」的流水累加得到，
 *    所以商品页的库存、订单里的销量、仓库货值、统计里的营收毛利互相能对上。
 *  - 每条操作日志都挂 storeId + warehouseId + 操作人（店主 / 代理）+ 设备，
 *    合并别人数据之后还能看清"这单是谁在哪个店、哪个仓做的"。
 *  - 覆盖：两家店、两个仓、一个代理、称重商品、整卷↔分装、抹零单、批发单、挂单、盘点。
 */
import { r2 } from './units'
import { newStoreId } from './schema'

const now = Date.now()
const hour = 3600e3
const day = 24 * hour

/* 时间助手：多少小时之前 */
const ago = h => now - h * hour

const OP_OWNER = { operatorId: '', operatorName: '我（店主）', operatorRole: 'owner' }
const OP_AGENT = { operatorId: 'a1', operatorName: '小刘代卖点', operatorRole: 'agent' }

export function seedData (userId = '') {
  const categories = [
    { id: 'c1', name: '胶带', sort: 1 },
    { id: 'c2', name: '贴纸', sort: 2 },
    { id: 'c3', name: '内页', sort: 3 },
    { id: 'c4', name: '便签', sort: 4 },
    { id: 'c5', name: '日付', sort: 5 },
    { id: 'c6', name: '明信片', sort: 6 },
    { id: 'c7', name: '散装/称重', sort: 7 }
  ].map(c => ({ ...c, storeIds: ['s1', 's2'], updatedAt: ago(30 * 24) }))

  const P = (id, name, price, cost, other, unit, step, cat, motif, extra = {}) => ({
    id, name, price, cost, other, unit, step, cat, motif,
    storeId: 's1',
    barcode: '', traceCode: '', img: '', splitFrom: '', splitPer: 0,
    lowStock: 0,
    createdAt: ago(20 * 24), updatedAt: ago(20 * 24), ...extra
  })

  const products = [
    P('p1', '大日付下半年分装', 15.8, 9.2, 0.3, '份', 1, 'c5', 'dayf', { lowStock: 5 }),
    P('p2', '街景胶带整卷', 16.8, 8.0, 0.4, '卷', 1, 'c1', 'tape', { lowStock: 3 }),
    P('p3', '街景胶带分装2循', 3.5, 1.6, 0.1, '份', 1, 'c1', 'tape', { splitFrom: 'p2', splitPer: 5, lowStock: 8 }),
    P('p5', 'Bird系列和纸贴纸整版', 12.8, 6.6, 0.2, '份', 1, 'c2', 'sticker', { lowStock: 5 }),
    P('p6', '小日付上半年分装', 8.8, 4.6, 0.2, '份', 1, 'c5', 'dayf', { lowStock: 6 }),
    P('p7', '明信片 · 老城街角', 8.0, 3.6, 0.2, '个', 1, 'c6', 'card', { barcode: '690000000007', lowStock: 10 }),
    P('p8', '散装和纸胶带（称重）', 120.0, 58.0, 0, 'kg', 0.01, 'c7', 'tape'),
    P('p9', '手帐冰箱贴', 9.9, 4.2, 0.2, '个', 1, 'c6', 'magnet', { lowStock: 4 }),
    P('p10', '周计划内页 A5', 9.9, 3.8, 0.2, '份', 1, 'c3', 'page'),
    P('p11', '方形便签本', 5.9, 2.4, 0.1, '份', 1, 'c4', 'note'),
    /* 城西夜市摊自己的货：和「我的小摊」完全独立的商品库 */
    P('p4', '棉纸异形贺卡', 6.6, 3.3, 0.2, '个', 1, 'c6', 'shaped', { storeId: 's2', lowStock: 10 }),
    P('p12', '夜市荧光手环', 5.0, 1.8, 0.1, '个', 1, 'c7', 'sticker', { storeId: 's2', lowStock: 10 }),
    P('p13', '冷萃冰粉杯', 12.0, 6.5, 0.4, '份', 1, 'c7', 'page', { storeId: 's2', lowStock: 5 })
  ]

  /* 示例店 id 也按「用户身份 + 时间 + 随机」生成：不同账号的示例账本不会重号 */
  const seedStoreId1 = newStoreId(userId)
  const seedStoreId2 = newStoreId(userId)
  const seedIdMap = { s1: seedStoreId1, s2: seedStoreId2 }
  const stores = [
    { id: seedStoreId1, name: '示例 · 我的小摊', role: 'owner', mine: true, sample: true, warehouseIds: ['w1', 'w2'], createdAt: ago(40 * 24), updatedAt: ago(2) },
    { id: seedStoreId2, name: '示例 · 城西夜市摊', role: 'owner', mine: true, sample: true, warehouseIds: ['w2'], createdAt: ago(10 * 24), updatedAt: ago(2) }
  ]

  const warehouses = [
    { id: 'w1', name: '主仓 · 家里', note: '常备货，每周补一次', createdAt: ago(35 * 24), updatedAt: ago(2) },
    { id: 'w2', name: '备用仓 · 车库', note: '大件和囤货', createdAt: ago(33 * 24), updatedAt: ago(2) }
  ]

  const agents = [
    { id: 'a1', name: '小刘代卖点', ownerName: '小刘', parentStoreId: 's1', code: 'AG-8F2C', createdAt: ago(5 * 24), updatedAt: ago(2) }
  ]

  /* ---------------- 库存：流水推着走，不手填 ----------------
   * 每一笔都是真实动作：入库(inbound) / 调拨(transfer) / 拆卷(split) / 盘点(count) / 卖货(sell)。
   * 库存行 = 这些流水累加的结果，所以「商品总数 / 仓库货值 / 统计销量」天然对得上。 */
  const ops = []
  const stockMap = new Map()   // key = productId|locType|locId -> qty
  const keyOf = (pid, type, id) => pid + '|' + type + '|' + id

  function pushOp (at, pid, locType, locId, delta, reason, refId) {
    const d = r2(delta)
    if (!d) return
    const k = keyOf(pid, locType, locId)
    const next = r2((stockMap.get(k) || 0) + d)
    if (next < 0) throw new Error('示例数据库存被扣成负数：' + k + ' @ ' + reason)
    stockMap.set(k, next)
    ops.push({
      id: 'so-' + (ops.length + 1),
      productId: pid, locType, locId, delta: d,
      reason, refId: refId || '', at, updatedAt: at
    })
  }

  /* 15 天前：主仓进货（七款） */
  ;[['p1', 60], ['p2', 20], ['p5', 40], ['p8', 20], ['p6', 30], ['p9', 10], ['p11', 12]]
    .forEach(([pid, q]) => pushOp(ago(15 * 24), pid, 'warehouse', 'w1', q, 'inbound'))
  /* 同一天：备用仓也进了三款 */
  ;[['p2', 8], ['p6', 30], ['p10', 12]]
    .forEach(([pid, q]) => pushOp(ago(15 * 24), pid, 'warehouse', 'w2', q, 'inbound'))

  /* 9 天前：城西摊的货进了店（不进仓） */
  ;[['p4', 24], ['p12', 30], ['p13', 12]]
    .forEach(([pid, q]) => pushOp(ago(9 * 24), pid, 'store', 's2', q, 'inbound'))

  /* 6 天前：往摊上补货（明信片 / 便签 / 内页） */
  ;[['p7', 30], ['p11', 10], ['p10', 6], ['p2', 4]]
    .forEach(([pid, q]) => pushOp(ago(6 * 24), pid, 'store', 's1', q, 'inbound'))

  /* 5 天前：拆卷 —— 整卷 p2 拆 2 卷，出 10 份分装 p3（每卷出 5 份） */
  pushOp(ago(5 * 24), 'p2', 'store', 's1', -2, 'split-out', 'p3')
  pushOp(ago(5 * 24), 'p3', 'store', 's1', 10, 'split-in', 'p2')

  /* 4 天前：从主仓往摊上调货 */
  ;[['p1', 20], ['p2', 6], ['p5', 10], ['p8', 4], ['p9', 6], ['p6', 25]].forEach(([pid, q]) => {
    pushOp(ago(4 * 24), pid, 'warehouse', 'w1', -q, 'transfer-out')
    pushOp(ago(4 * 24), pid, 'store', 's1', q, 'transfer-in')
  })

  /* 60 小时前：城西盘库，冰粉杯账面 12、实盘 9（三杯摔了） */
  pushOp(ago(60), 'p13', 'store', 's2', -3, 'count')

  /* ---------------- 订单 ---------------------------- */
  function order (id, at, items, opt = {}) {
    const lines = items.map(it => ({
      productId: it.p, name: it.n, price: it.price, qty: it.qty,
      unit: it.unit, cost: it.cost || 0, other: it.other || 0
    }))
    const origTotal = r2(lines.reduce((s, it) => s + it.price * it.qty, 0))
    const received = opt.received == null ? origTotal : opt.received
    /* 卖出同时扣库存 + 记流水：库存和订单永远互相解释得通 */
    lines.forEach(l => pushOp(at, l.productId, 'store', opt.storeId || 's1', -l.qty, 'sell', id))
    return {
      id,
      storeId: opt.storeId || 's1',
      agentId: opt.agentId || '',
      at,
      items: lines,
      origTotal,
      total: received,
      received,
      discount: opt.discount || 0,
      roundOff: opt.roundOff || 0,
      paymentMethod: opt.paymentMethod || 'wechat',
      cashTendered: opt.paymentMethod === 'cash' ? received : 0,
      change: 0,
      note: opt.note || '',
      updatedAt: at
    }
  }

  const orders = [
    /* 3 天前：批发给小店，20 份小日付 */
    order('o5', ago(72), [
      { p: 'p6', n: '小日付上半年分装', price: 8.8, qty: 20, unit: '份', cost: 4.6, other: 0.2 }
    ], { paymentMethod: 'cash', note: '批发给隔壁文具店' }),
    /* 66 小时前：城西摊开张第一单 */
    order('o6', ago(66), [
      { p: 'p4', n: '棉纸异形贺卡', price: 6.6, qty: 2, unit: '个', cost: 3.3, other: 0.2 }
    ], { storeId: 's2', paymentMethod: 'alipay', note: '城西摊' }),
    /* 50 小时前：城西摊卖了手环 + 冰粉 */
    order('o7', ago(50), [
      { p: 'p12', n: '夜市荧光手环', price: 5.0, qty: 3, unit: '个', cost: 1.8, other: 0.1 },
      { p: 'p13', n: '冷萃冰粉杯', price: 12.0, qty: 2, unit: '份', cost: 6.5, other: 0.4 }
    ], { storeId: 's2', paymentMethod: 'wechat' }),
    /* 30 小时前：抹零单 36.6 → 收 36 */
    order('o4', ago(30), [
      { p: 'p2', n: '街景胶带整卷', price: 16.8, qty: 1, unit: '卷', cost: 8.0, other: 0.4 },
      { p: 'p9', n: '手帐冰箱贴', price: 9.9, qty: 1, unit: '个', cost: 4.2, other: 0.2 },
      { p: 'p10', n: '周计划内页 A5', price: 9.9, qty: 1, unit: '份', cost: 3.8, other: 0.2 }
    ], { received: 36, roundOff: 0.6, paymentMethod: 'cash', note: '抹零' }),
    /* 20 小时前：附近老师一次拿走 4 本内页（卖到只剩 1 本，用来验证「补货提示」） */
    order('o8', ago(20), [
      { p: 'p10', n: '周计划内页 A5', price: 9.9, qty: 4, unit: '份', cost: 3.8, other: 0.2 }
    ], { paymentMethod: 'cash', note: '附近老师采购' }),
    /* 7 小时前：老客两件 */
    order('o1', ago(7), [
      { p: 'p1', n: '大日付下半年分装', price: 15.8, qty: 2, unit: '份', cost: 9.2, other: 0.3 },
      { p: 'p5', n: 'Bird系列和纸贴纸整版', price: 12.8, qty: 1, unit: '份', cost: 6.6, other: 0.2 }
    ], { paymentMethod: 'wechat' }),
    /* 4 小时前：代理小刘卖的（订单挂在 s1，agentId 有值） */
    order('o2', ago(4), [
      { p: 'p3', n: '街景胶带分装2循', price: 3.5, qty: 4, unit: '份', cost: 1.6, other: 0.1 },
      { p: 'p7', n: '明信片 · 老城街角', price: 8.0, qty: 2, unit: '个', cost: 3.6, other: 0.2 }
    ], { agentId: 'a1', paymentMethod: 'cash' }),
    /* 2 小时前：称重单 0.35kg × 120 = 42 */
    order('o3', ago(2), [
      { p: 'p8', n: '散装和纸胶带（称重）', price: 120, qty: 0.35, unit: 'kg', cost: 58, other: 0 }
    ], { paymentMethod: 'wechat' })
  ]

  /* 挂单：还没结算，所以库存不扣（货还在摊上） */
  const holds = [{
    id: 'h1',
    storeId: 's1',
    agentId: '',
    at: ago(0.67),
    items: [
      { productId: 'p7', name: '明信片 · 老城街角', price: 8.0, qty: 2, unit: '个', cost: 3.6, other: 0.2 },
      { productId: 'p11', name: '方形便签本', price: 5.9, qty: 1, unit: '份', cost: 2.4, other: 0.1 }
    ],
    note: '客人去取车，回头来付',
    updatedAt: ago(0.67)
  }]

  /* ---------------- 日志：每条都能在库存 / 订单里找到对应 ---------------------------- */
  const L = (id, at, type, text, extra = {}) => ({
    id, at, type, text,
    storeId: extra.storeId !== undefined ? extra.storeId : 's1',
    warehouseId: extra.warehouseId || '',
    refId: extra.refId || '',
    deviceId: '',
    operatorId: extra.operatorId !== undefined ? extra.operatorId : '',
    operatorName: extra.operatorName || OP_OWNER.operatorName,
    operatorRole: extra.operatorRole || 'owner',
    updatedAt: at
  })

  const logs = [
    L('l1', ago(40 * 24), 'store', '新建店铺「我的小摊」'),
    L('l2', ago(35 * 24), 'warehouse', '新建仓库「主仓 · 家里」', { warehouseId: 'w1' }),
    L('l3', ago(33 * 24), 'warehouse', '新建仓库「备用仓 · 车库」', { warehouseId: 'w2' }),
    L('l4', ago(20 * 24), 'product', '上架 10 款商品（胶带 / 贴纸 / 明信片 / 称重胶带等）'),
    L('l5', ago(15 * 24), 'stock', '入库「主仓 · 家里」：大日付 +60、街景整卷 +20、Bird 贴纸 +40、称重胶带 +20kg、小日付 +30、冰箱贴 +10、便签 +12',
      { warehouseId: 'w1' }),
    L('l6', ago(15 * 24), 'stock', '入库「备用仓 · 车库」：街景整卷 +8、小日付 +30、周计划内页 +12',
      { warehouseId: 'w2' }),
    L('l7', ago(10 * 24), 'store', '新建店铺「城西夜市摊」，挂上「备用仓 · 车库」', { storeId: 's2' }),
    L('l8', ago(9 * 24), 'stock', '入库「城西夜市摊」：贺卡 +24、荧光手环 +30、冰粉杯 +12', { storeId: 's2' }),
    L('l9', ago(6 * 24), 'stock', '入库到店：明信片 +30、方形便签 +10、周计划内页 +6、街景整卷 +4'),
    L('l10', ago(5 * 24), 'split', '拆卷：街景胶带整卷 −2 → 分装 2 循 +10（每卷 5 份）'),
    L('l11', ago(4 * 24), 'stock', '调拨「主仓 · 家里」→「我的小摊」：大日付 +20、街景整卷 +6、Bird 贴纸 +10、称重胶带 +4kg、小日付 +25、冰箱贴 +6',
      { warehouseId: 'w1' }),
    L('l12', ago(60), 'stock', '盘点「城西夜市摊」：冷萃冰粉杯 12 → 9（摔坏 3 杯）', { storeId: 's2' }),
    L('l13', ago(0.67), 'hold', '挂单：明信片 2 个 + 方形便签 1 份（客人去取车）'),
    L('l21', ago(20), 'settle', '结算[现金] ¥39.60：周计划内页 4 份（老师采购）', { refId: 'o8' }),
    L('l14', ago(2), 'settle', '结算[微信] ¥42.00：散装和纸胶带 0.35 kg', { refId: 'o3' }),
    L('l15', ago(4), 'settle', '结算[现金] ¥30.00：街景胶带分装 4 份、明信片 2 个',
      { refId: 'o2', operatorId: 'a1', operatorName: '小刘代卖点', operatorRole: 'agent' }),
    L('l16', ago(7), 'settle', '结算[微信] ¥44.40：大日付 2 份、Bird 贴纸 1 份', { refId: 'o1' }),
    L('l17', ago(30), 'settle', '结算[现金] ¥36.00（抹零 0.60）：街景整卷 1 卷、冰箱贴 1 个、内页 1 份', { refId: 'o4' }),
    L('l18', ago(50), 'settle', '结算[微信] ¥39.00：荧光手环 3 个、冰粉杯 2 份', { refId: 'o7', storeId: 's2' }),
    L('l19', ago(66), 'settle', '结算[支付宝] ¥13.20：贺卡 2 个', { refId: 'o6', storeId: 's2' }),
    L('l20', ago(72), 'settle', '结算[现金] ¥176.00：小日付 20 份（批发给隔壁文具店）', { refId: 'o5' })
  ].sort((a, b) => b.at - a.at)

  /* 由流水累出库存行（只写不为 0 的） */
  const stocks = []
  stockMap.forEach((qty, k) => {
    const [productId, locType, locId] = k.split('|')
    stocks.push({
      id: 'st-' + productId + '-' + locType + '-' + locId,
      productId, locType, locId, qty,
      updatedAt: Math.max(...ops.filter(o => o.productId === productId && o.locType === locType && o.locId === locId).map(o => o.at))
    })
  })
  stocks.sort((a, b) => (a.productId < b.productId ? -1 : 1))

  /* 把手写数据里所有 's1'/'s2' 引用统一换成新店 id（商品/库存/订单/挂单/日志/代理/分类/流水/当前店） */
  const remapSeed = (res) => {
    const mapId = id => seedIdMap[id] || id
    res.collections.stores.forEach(st => { st.id = mapId(st.id) })
    res.collections.categories.forEach(c => { if (c.storeIds) c.storeIds = c.storeIds.map(mapId) })
    res.collections.products.forEach(p => { if (p.storeId) p.storeId = mapId(p.storeId) })
    res.collections.stocks.forEach(x => { if (x.locType === 'store') x.locId = mapId(x.locId) })
    ;['orders', 'holds', 'logs'].forEach(n => res.collections[n].forEach(x => { if (x.storeId) x.storeId = mapId(x.storeId) }))
    res.collections.agents.forEach(a => { if (a.parentStoreId) a.parentStoreId = mapId(a.parentStoreId) })
    res.collections.stockOps.forEach(x => { if (x.locType === 'store') x.locId = mapId(x.locId) })
    if (res.meta && res.meta.activeStoreId) res.meta.activeStoreId = mapId(res.meta.activeStoreId)
    return res
  }
  const out = {
    collections: {
      categories, products, stocks, orders, holds, stores, warehouses, agents, logs, stockOps: ops
    },
    settings: {
      themeColor: 'jade', dark: false, fontScale: 1, shopName: '我的小摊', updatedAt: ago(2),
      /* 示例店自带官方收款码：收银台点「二维码」就能演示扫码收款，换成自己的码在「我的 → 收款二维码」 */
      showQR: true,
      wechatQR: 'https://assets.fivecc.cn/wexincode.png',
      alipayQR: 'https://assets.fivecc.cn/zfbcode.png'
    },
    meta: {
      deviceId: 'dev-seed01',
      activeStoreId: 's1',
      role: 'owner',
      agentId: '',
      schemaVersion: 1,
      updatedAt: now
    }
  }
  return remapSeed(out)
}

/**
 * 新装用户的空账本：一家自己的空店 + 一个主仓，不塞任何示例商品/订单。
 * --------------------------------------------------------------------------
 * 上生产后默认不再种示例数据（示例只是演示，容易被当成自己的旧账）；
 * 需要演示时在「我的 → 清空/恢复示例数据」里手动恢复。
 */
export function blankData (userId = '') {
  const now = Date.now()
  const sid = newStoreId(userId)
  return {
    collections: {
      categories: [], products: [], stocks: [], orders: [], holds: [],
      stores: [{
        id: sid, name: '我的小摊', role: 'owner', mine: true, coManaged: false, sharedFrom: '',
        sample: false, warehouseIds: ['w1'], createdAt: now, updatedAt: now
      }],
      warehouses: [{ id: 'w1', name: '主仓 · 家里', note: '进货先放这，再按天发放到店', ownerId: '', createdAt: now, updatedAt: now }],
      agents: [], logs: [], stockOps: [], expenses: []
    },
    settings: { shopName: '我的小摊', updatedAt: now },
    meta: { activeStoreId: sid, role: 'owner', agentId: '', schemaVersion: 1, updatedAt: now }
  }
}
