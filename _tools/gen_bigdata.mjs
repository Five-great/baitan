/**
 * 大数据测试店铺生成器（给真实体感用的压力数据，不是结构示例）
 * --------------------------------------------------------------------------
 * 规模（按当前「按店铺分片」架构组织）：
 *   · 主测试店 s-big：20 个一级分类 / 60 个二级分类 / 500 个商品 / 每商品 500–2000 件库存
 *   · 另带 2 家小店铺：用来验证「大店不拖慢小店」——各自有独立商品、订单、日志、流水
 *   · 合计 30000+ 笔订单 / 5 万+ 条日志 / 与订单逐条对应的库存流水
 *
 * 分片规则（和 src/api/shard.js 保持一致）：
 *   SHARD_COLLECTIONS = orders / logs / stockOps / holds / expenses
 *   这些集合的每一行都必须带 storeId；导入后由运行时按 storeId 落到
 *   stall3_<配置档>__s_<storeId>，不会全堆在主库。
 *
 * 一致性规则（很重要，不然导入后统计会算错）：
 *   · 库存行 = 初始入库 + 所有流水 delta 之和
 *   · 每一笔卖出都同时写一条 sell 流水，refId 指向订单
 *   · 日志里的订单号、商品名、操作人都来自同一批真实记录
 *
 * 用法：node _tools/gen_bigdata.mjs   → 输出 ../摆摊助手-大数据测试店铺.json
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(__dirname, '..', '..', '摆摊助手-大数据测试店铺.json')

/* 可复现的伪随机：同一个种子每次生成同一份数据，方便对比、复测 */
let seed = 20261113
/* 32 位线性同余（用 Math.imul 防溢出）：之前 seed*1103515245 超过 2^53，
   精度丢失后随机数周期变短，会生成大量一模一样的时间/商品/文案。 */
function rnd () {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const pick = arr => arr[Math.floor(rnd() * arr.length)]
const between = (a, b) => a + rnd() * (b - a)
const int = (a, b) => Math.floor(between(a, b + 1))
const money = v => Math.round(v * 100) / 100

const STORE = 's-big'
const DEVICE = 'dev-bigtest'
/* 两家小店铺：数据量很小，用来验证切店/启动时不会被 s-big 的 16 万行拖住 */
const SMALL_STORES = [
  { id: 's-small-1', name: '大学城文具小摊', top: '校园文具', subs: ['考试季', '日常记录'] },
  { id: 's-small-2', name: '社区夜市小摊', top: '社区夜市', subs: ['现制饮品', '随手零食'] }
]
const WH1 = 'w-big-1'
const WH2 = 'w-big-2'

const now = Date.now()
const DAY = 24 * 3600 * 1000
const START = now - 350 * DAY          // 接近一年的经营跨度
const ago = days => now - days * DAY

/* ---------------- 分类：20 个一级 + 60 个二级 ---------------- */
const TOP_NAMES = [
  '和纸胶带', '贴纸', '手帐内页', '便签', '日付', '明信片', '冰箱贴', '印章',
  '笔类', '墨水', '本册', '收纳袋', '礼品包装', '手工材料', '布艺', '陶艺小物',
  '香氛', '饮品', '零食', '夜市小玩意'
]
const SUB_NAMES = [
  '整卷', '分装', '限定款', '复古', '植物', '动物', '节日', '城市', '旅行',
  '极简', '手绘', '烫金', '雾面', '透明', '大尺寸', '小尺寸', '套装', '单张',
  'A5', 'A6', '周计划', '月计划', '横线', '方格', '空白', '点阵', '彩色',
  '黑金', '银色', '木质', '亚克力', '陶瓷', '玻璃', '棉麻', '帆布', '皮质',
  '金属', '树脂', '香薰', '蜡烛', '冷萃', '气泡', '果茶', '饼干', '糖果',
  '怀旧玩具', '钥匙扣', '手机链', '徽章', '明信片套装', '礼盒', '手账套装',
  '胶带套装', '贴纸包', '便签套装', '笔袋', '礼袋', '包装纸', '丝带', '吊牌'
]

const categories = []
TOP_NAMES.forEach((name, i) => {
  categories.push({
    id: 'c-b' + (i + 1),
    name,
    sort: i + 1,
    parentId: '',
    storeIds: [STORE],
    createdAt: ago(300),
    updatedAt: ago(int(1, 60))
  })
})
const subs = []
for (let i = 0; i < 60; i++) {
  const topIdx = i % 20
  const id = 'c-b' + (20 + i + 1)
  subs.push({
    id,
    name: SUB_NAMES[i],
    sort: 100 + i,
    parentId: 'c-b' + (topIdx + 1),
    storeIds: [STORE],
    createdAt: ago(int(60, 280)),
    updatedAt: ago(int(1, 50))
  })
}
categories.push(...subs)

/* ---------------- 商品：500 个，分到 60 个二级分类 ---------------- */
const UNITS = ['件', '份', '卷', '包', '盒', '套', '个', '张', '袋', '瓶']
const MOTIFS = ['tape', 'sticker', 'page', 'note', 'dayf', 'card', 'magnet', 'shaped']
const NAME_A = ['春日', '夏日', '秋日', '冬日', '老城', '海边', '山野', '夜市', '雨巷', '晴空',
  '月光', '晨雾', '小满', '白露', '立冬', '手作', '限定', '复古', '奶油', '琥珀']
const NAME_B = ['胶带', '贴纸', '内页', '便签', '明信片', '冰箱贴', '印章', '笔袋', '礼盒', '香片',
  '钥匙扣', '手帐本', '果茶', '饼干', '徽章', '丝带', '包装纸', '吊牌', '收纳袋', '小夜灯']

const products = []
const stocks = []
const stockOps = []
let opSeq = 0
const productById = new Map()

/* 操作人池：流水与日志都要能回答「谁在哪动了什么」，合并后才追得回人 */
const OPERATORS = [
  { id: '', name: '我', role: 'owner' },
  { id: 'a-b1', name: '小赵', role: 'agent' },
  { id: 'a-b2', name: '阿珍', role: 'agent' },
  { id: 'a-b3', name: '夜班小哥', role: 'agent' }
]
let actor = OPERATORS[0]
function pickActor () {
  /* 大部分是本机店主操作，代理占三成 */
  actor = rnd() > 0.7 ? pick(OPERATORS.slice(1)) : OPERATORS[0]
  return actor
}
function pushOp (at, pid, locType, locId, delta, reason, refId, who) {
  const a = who || actor || OPERATORS[0]
  const rec = {
    id: 'so-b' + String(++opSeq).padStart(6, '0'),
    productId: pid,
    locType,
    locId,
    delta: money(delta),
    reason,
    refId: refId || '',
    at,
    updatedAt: at,
    /* 分片键：店内流水归 locId 那家店；仓库流水暂挂到主测试店，运行时也会按挂载仓校正 */
    storeId: locType === 'store' ? locId : STORE,
    operatorId: a.id,
    operatorName: a.name,
    operatorRole: a.role
  }
  stockOps.push(rec)
  return rec.id
}

const qtyState = new Map()   // pid|locType|locId -> qty
const keyOf = (pid, t, id) => pid + '|' + t + '|' + id
function addQty (pid, t, id, delta, at, reason, refId, who) {
  const k = keyOf(pid, t, id)
  qtyState.set(k, money((qtyState.get(k) || 0) + delta))
  return pushOp(at, pid, t, id, delta, reason, refId, who)
}

for (let i = 1; i <= 500; i++) {
  const pid = 'p-b' + String(i).padStart(3, '0')
  const sub = subs[i % 60]
  const price = money(between(3.9, 198))
  const cost = money(price * between(0.42, 0.7))
  const other = money(between(0, 0.6))
  const unit = pick(UNITS)
  const p = {
    id: pid,
    name: pick(NAME_A) + pick(NAME_B) + (rnd() > 0.6 ? ' · ' + SUB_NAMES[i % 60] : ''),
    price,
    cost,
    other,
    unit,
    step: unit === 'kg' ? 0.01 : 1,
    cat: sub.id,
    motif: pick(MOTIFS),
    storeId: STORE,
    barcode: rnd() > 0.5 ? '69' + String(1000000000 + i) : '',
    /* 追溯码：摊主用来在别的平台追溯货源 */
    traceCode: 'TC-' + String(i).padStart(4, '0') + '-' + (rnd() > 0.5 ? 'A' : 'B'),
    img: '',
    splitFrom: '',
    splitPer: 0,
    lowStock: int(3, 15),
    createdAt: ago(int(30, 300)),
    updatedAt: ago(int(1, 40))
  }
  products.push(p)
  productById.set(pid, p)

  /* 每款总库存 500–2000：约 65% 放店里，35% 放仓库（两款仓随机分） */
  const total = int(500, 2000)
  const storeQty = Math.round(total * between(0.55, 0.72))
  const whQty = total - storeQty
  const whSplit = rnd() > 0.5 ? [WH1, WH2] : [WH1]
  const t0 = START + int(0, 20) * DAY
  addQty(pid, 'store', STORE, storeQty, t0, 'inbound', '')
  if (whSplit.length === 1) {
    addQty(pid, 'warehouse', whSplit[0], whQty, t0, 'inbound', '')
  } else {
    const a = Math.round(whQty * between(0.4, 0.6))
    addQty(pid, 'warehouse', WH1, a, t0, 'inbound', '')
    addQty(pid, 'warehouse', WH2, whQty - a, t0, 'inbound', '')
  }
}

/* ---------------- 店铺 / 仓库 / 代理 ---------------- */
const stores = [{
  id: STORE,
  name: '城南文创夜市 · 大数据测试店',
  role: 'owner',
  mine: true,
  coManaged: false,
  sharedFrom: '',
  warehouseIds: [WH1, WH2],
  wechatQR: '',
  alipayQR: '',
  createdAt: ago(350),
  updatedAt: ago(1)
}]
/* 两家小店铺先挂到店铺列表里；商品/订单/日志在下面单独生成。 */
SMALL_STORES.forEach((st, i) => {
  stores.push({
    id: st.id,
    name: st.name,
    role: 'owner',
    mine: true,
    coManaged: false,
    sharedFrom: '',
    warehouseIds: [],
    wechatQR: '',
    alipayQR: '',
    createdAt: ago(90 - i * 20),
    updatedAt: ago(2 + i)
  })
})
const warehouses = [
  { id: WH1, name: '文创仓 · 一号', note: '主仓，白天进货', ownerId: DEVICE, createdAt: ago(340), updatedAt: ago(2) },
  { id: WH2, name: '夜市周转仓', note: '夜市边上，临时囤货', ownerId: DEVICE, createdAt: ago(300), updatedAt: ago(3) }
]
const agents = [
  { id: 'a-b1', name: '小赵代卖点', ownerName: '小赵', parentStoreId: STORE, code: 'AG-BIG1', createdAt: ago(200), updatedAt: ago(2) },
  { id: 'a-b2', name: '阿珍夜市摊', ownerName: '阿珍', parentStoreId: STORE, code: 'AG-BIG2', createdAt: ago(150), updatedAt: ago(2) },
  { id: 'a-b3', name: '夜班代卖', ownerName: '夜班小哥', parentStoreId: STORE, code: 'AG-BIG3', createdAt: ago(90), updatedAt: ago(1) }
]
const agentNames = agents.map(a => a.name)
const operatorNames = ['我', '小赵', '阿珍', '夜班小哥']

/* ---------------- 订单 + 库存流水 + 日志 ---------------- */
const PAYS = ['wechat', 'alipay', 'cash', 'other']
const DISCOUNTS = [0, 0, 0, 0, 8, 8.5, 9, 9.5]
const orders = []
const logs = []
let logSeq = 0
const salesOps = []      // 先攒着卖货流水，最后按时间排序写入

function pushLog (at, type, text, extra = {}) {
  logs.push({
    id: 'l-b' + String(++logSeq).padStart(6, '0'),
    at,
    type,
    text,
    /* 分片键：日志必须知道属于哪家店，否则导入后只能留在主库 */
    storeId: extra.storeId || STORE,
    warehouseId: extra.warehouseId || '',
    refId: extra.refId || '',
    /* 库存类日志指回产生它的流水：点日志能直接看到那条增减的详情 */
    opIds: Array.isArray(extra.opIds) ? extra.opIds.filter(Boolean) : [],
    deviceId: DEVICE,
    operatorId: extra.operatorId || '',
    operatorName: extra.operatorName || '我',
    operatorRole: extra.operatorRole || 'owner',
    updatedAt: at
  })
}

/* 30000 单分布在 350 天里：周末与夜市时段更密 */
const daySlots = []
for (let d = 0; d < 350; d++) {
  const date = START + d * DAY
  const weekday = new Date(date).getDay()
  const weight = weekday === 6 || weekday === 0 ? 1.6 : 1
  daySlots.push({ date, weight })
}
const totalWeight = daySlots.reduce((s, x) => s + x.weight, 0)

const orderCount = 30000
/* 按天权重分配每天的单量，再把四舍五入的余数补到某一天，保证总数正好是 30000 */
const perDay = daySlots.map(sl => Math.max(1, Math.round(orderCount * sl.weight / totalWeight)))
let sum = perDay.reduce((a, b) => a + b, 0)
while (sum !== orderCount) {
  const i = Math.floor(rnd() * perDay.length)
  if (sum > orderCount && perDay[i] > 1) { perDay[i]--; sum-- }
  else if (sum < orderCount) { perDay[i]++; sum++ }
}
let made = 0
const soldQty = new Map()   // pid -> 累计卖出

for (let si = 0; si < daySlots.length; si++) {
  const slot = daySlots[si]
  const n = perDay[si]
  for (let k = 0; k < n && made < orderCount; k++) {
    made++
    /* 夜市时段：18:00–23:30 */
    const at = Math.round(slot.date + (18 + rnd() * 5.5) * 3600 * 1000 + int(0, 59) * 60 * 1000)
    const isVoid = rnd() < 0.004
    const lines = []
    const lineCount = int(1, 4)
    for (let li = 0; li < lineCount; li++) {
      const p = products[int(0, products.length - 1)]
      if (lines.some(l => l.productId === p.id)) continue
      const qty = p.unit === 'kg' ? money(between(0.1, 2)) : int(1, 3)
      lines.push({
        productId: p.id,
        name: p.name,
        price: p.price,
        qty,
        unit: p.unit,
        cost: p.cost,
        other: p.other
      })
    }
    if (!lines.length) continue

    const origTotal = money(lines.reduce((s, l) => s + l.price * l.qty, 0))
    const discount = pick(DISCOUNTS)
    const afterDisc = discount ? money(origTotal * discount / 10) : origTotal
    const roundOff = rnd() > 0.75 && afterDisc % 1 !== 0 ? money(afterDisc - Math.floor(afterDisc)) : 0
    const total = money(afterDisc - roundOff)
    const paymentMethod = pick(PAYS)
    const cashTendered = paymentMethod === 'cash' ? Math.ceil(total / 5) * 5 : 0
    const change = paymentMethod === 'cash' ? money(cashTendered - total) : 0
    const agentId = rnd() > 0.78 ? pick(agents).id : ''
    const remark = rnd() > 0.92 ? pick(['给老客留的', '周三来取', '帮同事带的', '已付款未取', '团购单']) : ''

    const order = {
      /* 和运行时一致：设备号前 4 位 + 时间 36 进制 + 随机尾巴，避免不同设备撞号 */
      id: 'o-big-' + at.toString(36) + '-' + String(made).padStart(5, '0') + '-' + Math.floor(rnd() * 1e6).toString(36),
      at,
      storeId: STORE,
      agentId,
      items: lines,
      origTotal,
      discount,
      roundOff,
      total,
      received: total,
      cashTendered,
      change,
      paymentMethod,
      note: roundOff ? '抹零' : '',
      remark,
      settled: true,
      /* 少量作废单：用来验证「作废留痕、库存还货、统计剔除」 */
      voided: isVoid,
      voidedAt: isVoid ? at + 3600 * 1000 : 0,
      voidReason: isVoid ? '顾客不要了' : '',
      updatedAt: at
    }
    orders.push(order)

    /* 卖货流水：每行一条，refId 指订单。
       店内不够卖就先补货（从仓库调，仓库也不够就进货），保证库存不会被扣成负数。 */
    lines.forEach(l => {
      const storeKey = keyOf(l.productId, 'store', STORE)
      let have = qtyState.get(storeKey) || 0
      if (have < l.qty) {
        const need = Math.ceil(l.qty - have) + int(50, 200)
        const whKey = keyOf(l.productId, 'warehouse', WH1)
        const whHave = qtyState.get(whKey) || 0
        const fromWh = Math.min(need, Math.max(0, whHave - 5))
        if (fromWh > 0) {
          addQty(l.productId, 'warehouse', WH1, -fromWh, at, 'transfer-out', '')
          addQty(l.productId, 'store', STORE, fromWh, at, 'transfer-in', '')
        }
        if (need - fromWh > 0) {
          addQty(l.productId, 'store', STORE, need - fromWh, at, 'inbound', '')
        }
      }
      soldQty.set(l.productId, money((soldQty.get(l.productId) || 0) + l.qty))
      salesOps.push({
        id: '', productId: l.productId, locType: 'store', locId: STORE,
        delta: -l.qty, reason: 'sell', refId: order.id, at, updatedAt: at,
        storeId: STORE
      })
      qtyState.set(storeKey, money((qtyState.get(storeKey) || 0) - l.qty))
    })

    /* 作废单要把货还回店里（和运行时 voidOrder 的口径一致） */
    if (order.voided) {
      lines.forEach(l => {
        addQty(l.productId, 'store', STORE, l.qty, order.voidedAt, 'order-void', order.id)
      })
    }

    /* 每单一条结算日志 */
    const agentName = agentId ? (agents.find(a => a.id === agentId) || {}).name : ''
    const methodText = { wechat: '微信', alipay: '支付宝', cash: '现金', other: '其他' }[paymentMethod] || '其他'
    pushLog(Math.round(at), 'settle', '结算[' + methodText + '] ' + money(total) + ' · ' + lines.length + ' 行'
      + (discount ? ' · ' + discount + '折' : '')
      + (roundOff ? ' · 抹零 ' + money(roundOff) : '')
      + (change > 0 ? ' · 找零 ' + money(change) : ''), {
      refId: order.id,
      operatorId: agentId,
      operatorName: agentName || '我',
      operatorRole: agentId ? 'agent' : 'owner'
    })
  }
  if (made >= orderCount) break
}

/* 卖货流水排序后编号，保证 id 与时间单调一致 */
salesOps.sort((a, b) => a.at - b.at)
salesOps.forEach((o, i) => {
  o.id = 'so-b' + String(900000 + i).padStart(6, '0')
  stockOps.push(o)
})


/* ---------------- 补足日志到 5 万条：调货 / 盘点 / 补货 / 店铺与代理动作 ---------------- */
const LOG_TARGET = 50000
let restockLogs = 200      // 入库次数上限：每商品 500–2000 件，别被日志补足阶段灌爆
let transferLogs = 1200
const actTypes = [
  () => {
    const p = products[int(0, products.length - 1)]
    const at = START + int(0, 340) * DAY + int(9, 17) * 3600 * 1000
    const wh = pick([WH1, WH2])
    const qty = int(10, 120)
    const who = pickActor()
    if (restockLogs <= 0) return null   // 没有真实入库就不编日志，保证每条库存日志都有流水可点
    restockLogs--
    const op = addQty(p.id, 'warehouse', wh, qty, at, 'inbound', '', who)
    return { at, type: 'stock', text: '入库「' + (wh === WH1 ? '文创仓 · 一号' : '夜市周转仓') + '」：' + p.name + ' +' + qty + p.unit, warehouseId: wh, opIds: [op], operatorName: who.name, operatorId: who.id, operatorRole: who.role }
  },
  () => {
    const p = products[int(0, products.length - 1)]
    const at = START + int(0, 340) * DAY + int(9, 17) * 3600 * 1000
    const qty = int(5, 60)
    const wh = pick([WH1, WH2])
    const who = pickActor()
    const ops = []
    if (transferLogs > 0 && (qtyState.get(keyOf(p.id, 'warehouse', wh)) || 0) > qty + 5) {
      transferLogs--
      ops.push(addQty(p.id, 'warehouse', wh, -qty, at, 'transfer-out', '', who))
      ops.push(addQty(p.id, 'store', STORE, qty, at, 'transfer-in', '', who))
    }
    if (!ops.length) return null
    return { at, type: 'stock', text: '调货：' + p.name + ' 从仓库发到本店 ' + qty + p.unit, warehouseId: wh, opIds: ops, operatorName: who.name, operatorId: who.id, operatorRole: who.role }
  },
  () => {
    /* 盘点：直接把仓库数量改成数出来的数 */
    const p = products[int(0, products.length - 1)]
    const at = START + int(0, 340) * DAY + int(9, 17) * 3600 * 1000
    const wh = pick([WH1, WH2])
    const who = pickActor()
    const have = qtyState.get(keyOf(p.id, 'warehouse', wh)) || 0
    const counted = Math.max(0, have + int(-20, 20))
    const op = addQty(p.id, 'warehouse', wh, counted - have, at, 'count', '', who)
    if (!op) return null
    return { at, type: 'stock', text: '盘点「' + (wh === WH1 ? '文创仓 · 一号' : '夜市周转仓') + '」：' + p.name + ' → ' + counted + p.unit, warehouseId: wh, opIds: [op], operatorName: who.name, operatorId: who.id, operatorRole: who.role }
  },
  () => {
    const p = products[int(0, products.length - 1)]
    const at = START + int(0, 340) * DAY + int(9, 17) * 3600 * 1000
    return { at, type: 'product', text: '改价：' + p.name + ' → ' + money(between(4, 180)) + ' 元' }
  },
  () => {
    const at = START + int(0, 340) * DAY + int(9, 17) * 3600 * 1000
    const opName = pick(operatorNames)
    return { at, type: 'edit', text: pick(['改备注：给老客留的', '改实收：抹掉零头', '改单：加 1 件']), operatorName: opName, operatorRole: opName === '我' ? 'owner' : 'agent' }
  },
  () => {
    const at = START + int(0, 340) * DAY + int(9, 17) * 3600 * 1000
    return { at, type: 'store', text: pick(['切换店铺：城南文创夜市', '改店名：城南文创夜市 · 大数据测试店', '开店：夜市专场开张']) }
  },
  () => {
    const at = START + int(0, 340) * DAY + int(9, 17) * 3600 * 1000
    return { at, type: 'agent', text: pick(['代理登录：小赵代卖点', '代理交班：阿珍夜市摊', '代理补货：夜班代卖']) , operatorName: pick(['小赵', '阿珍', '夜班小哥']), operatorRole: 'agent' }
  },
  () => {
    const at = START + int(0, 340) * DAY + int(9, 17) * 3600 * 1000
    return { at, type: 'system', text: pick(['导出同步包', '导入并合并', '重建数据库', '导出店铺数据包']) }
  }
]

let guard = 0
while (logs.length < LOG_TARGET && guard < 200000) {
  guard++
  const gen = pick(actTypes)()
  if (!gen) continue
  pushLog(gen.at, gen.type, gen.text, {
    warehouseId: gen.warehouseId || '',
    opIds: gen.opIds || [],
    operatorId: gen.operatorId,
    operatorName: gen.operatorName,
    operatorRole: gen.operatorRole
  })
}

/* 收尾补货：卖得凶的那几款，到最后一两个月库存会被卖掉不少。
   补一批货进仓，让每款最终库存落在 500–2000 之间（这是测试数据想要的体量）。 */
const totalNow = pid => {
  let sum = 0
  for (const [k, q] of qtyState) if (k.startsWith(pid + '|')) sum += q
  return sum
}
for (const p of products) {
  const tot = totalNow(p.id)
  if (tot >= 500) continue
  const add = int(500, 1500) - Math.floor(tot)
  if (add <= 0) continue
  const at = now - int(1, 20) * DAY + int(9, 18) * 3600 * 1000
  addQty(p.id, 'warehouse', rnd() > 0.5 ? WH1 : WH2, add, at, 'inbound', '')
}


/* 流水按时间升序：合并/展示都按时间线走，id 只保证唯一 */
stockOps.sort((a, b) => a.at - b.at)

/* 空闲订单/挂单：给"挂单"页一点真实数据 */
const holds = [1, 2, 3].map(i => ({
  id: 'h-b' + i,
  storeId: STORE,
  agentId: i === 3 ? 'a-b2' : '',
  at: now - i * 3600 * 1000,
  items: [{
    productId: products[i].id, name: products[i].name, price: products[i].price,
    qty: 2, unit: products[i].unit, cost: products[i].cost, other: products[i].other
  }],
  note: '客人去取钱了',
  updatedAt: now - i * 3600 * 1000
}))

/* ---------------- 杂费：摊位费按月摊 + 运费/水电/推广/物料/人工 ---------------- */
const expenses = []
let exSeq = 0
function pushExpense (row) {
  expenses.push({
    id: 'ex-b' + String(++exSeq).padStart(4, '0'),
    /* 杂费同样按店铺分片；小店铺也要有摊位费/运费，切店统计才完整 */
    storeId: row.storeId || STORE,
    note: '',
    updatedAt: row.to || row.at,
    ...row
  })
}
/* 摊位费：按月一笔总额平摊到当月（spread），统计时按天摊开 */
{
  const d0 = new Date(START); d0.setHours(0, 0, 0, 0)
  for (let m = 0; m < 12; m++) {
    const from = new Date(d0.getFullYear(), d0.getMonth() + m, 1).getTime()
    const to = new Date(d0.getFullYear(), d0.getMonth() + m + 1, 0).getTime()
    pushExpense({ kind: 'stall', name: '夜市摊位管理费', amount: money(between(800, 1400)), mode: 'spread', from, to, at: from, note: '按月交，平摊到每天' })
  }
}
/* 一次性杂费：每月 2–4 笔，全年几十笔，够统计页看「钱去哪了」 */
for (let m = 0; m < 12; m++) {
  for (let k = 0; k < int(2, 4); k++) {
    const at = START + m * 30 * DAY + int(1, 28) * DAY + int(9, 20) * 3600 * 1000
    const kind = pick(['freight', 'utility', 'promo', 'material', 'labor', 'other'])
    const name = { freight: '进货运费', utility: '电瓶充电 + 照明', promo: '团购平台抽成', material: '价签 / 包装袋', labor: '周末帮工', other: '市场卫生费' }[kind]
    pushExpense({ kind, name, amount: money(between(20, 600)), mode: 'once', from: at, to: at, at, note: '' })
  }
}

/* ---------------- 小店隔离数据：大盘之外再放两家微型店铺 ----------------
   目的不是做统计，而是让用户切到小店铺时能立刻感受到：
   大店铺的 3 万订单 / 8 万流水不会跟着加载，小店开机和切店都不被拖慢。
   这些行的 storeId 都会写到对应的小店，导入后自然进入各自分片。 */
SMALL_STORES.forEach((st, si) => {
  const topId = 'c-sm' + (si + 1) + '-top'
  const subIds = st.subs.map((_, k) => 'c-sm' + (si + 1) + '-sub' + (k + 1))
  categories.push({
    id: topId,
    name: st.top,
    sort: 200 + si,
    parentId: '',
    storeIds: [st.id],
    createdAt: now - 80 * DAY,
    updatedAt: now - 2 * DAY
  })
  st.subs.forEach((name, k) => {
    categories.push({
      id: subIds[k],
      name,
      sort: 210 + si * 10 + k,
      parentId: topId,
      storeIds: [st.id],
      createdAt: now - 80 * DAY,
      updatedAt: now - 2 * DAY
    })
  })

  const localProducts = []
  for (let i = 0; i < 12; i++) {
    const pid = 'p-sm' + (si + 1) + '-' + String(i + 1).padStart(2, '0')
    const price = money(between(3.9, 39.9))
    const cost = money(price * between(0.35, 0.62))
    const unit = pick(['件', '份', '杯', '包', '盒'])
    const p = {
      id: pid,
      name: st.top + pick(['小份', '随手款', '日常款', '限定款']) + ' ' + (i + 1) + ' 号',
      price,
      cost,
      other: money(between(0, 0.3)),
      unit,
      step: 1,
      cat: subIds[i % subIds.length],
      motif: pick(MOTIFS),
      storeId: st.id,
      barcode: '69' + String(2000000000 + si * 100 + i),
      traceCode: 'TC-SM' + (si + 1) + '-' + String(i + 1).padStart(2, '0'),
      img: '',
      splitFrom: '',
      splitPer: 0,
      lowStock: int(2, 8),
      createdAt: ago(80 - i),
      updatedAt: ago(1 + i % 5)
    }
    products.push(p)
    productById.set(pid, p)
    localProducts.push(p)
    /* 小店每款 20–80 件，卖得完也不会被收尾补货逻辑抬到 500 件 */
    addQty(pid, 'store', st.id, int(20, 80), now - int(30, 80) * DAY, 'inbound', '', OPERATORS[0])
  }

  /* 每家小店 30 笔订单，时间落在最近 90 天；订单行都来自本店商品 */
  for (let i = 0; i < 30; i++) {
    const at = now - int(1, 90) * DAY + int(18, 23) * 3600 * 1000 + int(0, 59) * 60 * 1000
    const lines = []
    const n = int(1, 2)
    for (let k = 0; k < n; k++) {
      const p = pick(localProducts)
      if (lines.some(l => l.productId === p.id)) continue
      lines.push({ productId: p.id, name: p.name, price: p.price, qty: int(1, 3), unit: p.unit, cost: p.cost, other: p.other })
    }
    if (!lines.length) continue
    const origTotal = money(lines.reduce((s, l) => s + l.price * l.qty, 0))
    const discount = pick([0, 0, 0, 8.8, 9, 9.5])
    const afterDisc = discount ? money(origTotal * discount / 10) : origTotal
    const roundOff = rnd() > 0.8 && afterDisc % 1 !== 0 ? money(afterDisc - Math.floor(afterDisc)) : 0
    const total = money(afterDisc - roundOff)
    const paymentMethod = pick(PAYS)
    const cashTendered = paymentMethod === 'cash' ? Math.ceil(total / 5) * 5 : total
    const change = paymentMethod === 'cash' ? money(cashTendered - total) : 0
    const order = {
      id: 'o-sm' + (si + 1) + '-' + at.toString(36) + '-' + String(i + 1).padStart(3, '0'),
      at,
      storeId: st.id,
      agentId: '',
      items: lines,
      origTotal,
      discount,
      roundOff,
      total,
      received: total,
      cashTendered,
      change,
      paymentMethod,
      note: roundOff ? '抹零' : '',
      remark: rnd() > 0.85 ? '邻居寄存' : '',
      settled: true,
      voided: false,
      voidedAt: 0,
      voidReason: '',
      updatedAt: at
    }
    orders.push(order)
    lines.forEach(l => {
      addQty(l.productId, 'store', st.id, -l.qty, at, 'sell', order.id, OPERATORS[0])
    })
    pushLog(at, 'settle', '结算[' + ({ wechat: '微信', alipay: '支付宝', cash: '现金', other: '其他' }[paymentMethod] || '其他') + '] ' + money(total), {
      storeId: st.id,
      refId: order.id,
      operatorId: '',
      operatorName: '我',
      operatorRole: 'owner'
    })
  }

  /* 小店流水/杂费/日志各补一点，切店后统计和日志页不是空的 */
  for (let i = 0; i < 60; i++) {
    const at = now - int(1, 90) * DAY + int(10, 20) * 3600 * 1000
    pushLog(at, pick(['store', 'product', 'system']), pick(['开店：' + st.name, '改价：' + pick(localProducts).name, '导出店铺数据包']), {
      storeId: st.id,
      operatorId: '',
      operatorName: '我',
      operatorRole: 'owner'
    })
  }
  pushExpense({ storeId: st.id, kind: 'stall', name: st.name + '摊位费', amount: money(between(200, 500)), mode: 'spread', from: now - 60 * DAY, to: now, at: now - 60 * DAY, note: '小店按月摊' })
  pushExpense({ storeId: st.id, kind: 'freight', name: '进货运费', amount: money(between(20, 80)), mode: 'once', from: now - 20 * DAY, to: now - 20 * DAY, at: now - 20 * DAY, note: '' })
  holds.push({
    id: 'h-sm' + (si + 1),
    storeId: st.id,
    agentId: '',
    at: now - (si + 2) * 3600 * 1000,
    items: [{
      productId: localProducts[0].id,
      name: localProducts[0].name,
      price: localProducts[0].price,
      qty: 2,
      unit: localProducts[0].unit,
      cost: localProducts[0].cost,
      other: localProducts[0].other
    }],
    note: '邻居去拿袋子了',
    updatedAt: now - (si + 2) * 3600 * 1000
  })
})

/* 订单/日志按时间倒序：小店补完后统一排，保证打开列表第一屏是最新记录 */
orders.sort((a, b) => b.at - a.at)
logs.sort((a, b) => b.at - a.at)
logs.forEach((l, i) => { l.id = 'l-b' + String(i + 1).padStart(6, '0') })

/* 流水按时间升序：小店数据补完后再统一排一次 */
stockOps.sort((a, b) => a.at - b.at)

/* 库存行：所有流水生成完之后再落，保证「库存 = 流水累加」 */
for (const [k, qty] of qtyState) {
  const [pid, locType, locId] = k.split('|')
  stocks.push({ productId: pid, locType, locId, qty: money(qty), updatedAt: now - int(0, 3) * DAY })
}


/* ---------------- 设置与元信息 ---------------- */
const settings = {
  shopName: '城南文创夜市 · 大数据测试店',
  theme: 'light',
  color: 'jade',
  fontScale: 1,
  showCost: true,
  minDiscount: 7,
  autoPrint: false,
  voice: true,
  avatar: '',
  wechatQR: '',
  alipayQR: '',
  /* 图床默认关：测试包不应该把图片往外传 */
  imageHost: false,
  updatedAt: now
}

const meta = {
  deviceId: DEVICE,
  activeStoreId: STORE,
  role: 'owner',
  agentId: '',
  /* 新架构标记：导入后运行时仍会自己判断分片是否迁移过；这里只做说明 */
  schemaVersion: 1,
  shardMode: 'per-store',
  shardCollections: ['orders', 'logs', 'stockOps', 'holds', 'expenses'],
  createdAt: START,
  updatedAt: now,
  lastRebuildAt: 0
}

const shardStats = [STORE, ...SMALL_STORES.map(x => x.id)].map(id => ({
  storeId: id,
  orders: orders.filter(o => o.storeId === id).length,
  logs: logs.filter(l => l.storeId === id).length,
  stockOps: stockOps.filter(o => o.storeId === id || (!o.storeId && o.locType === 'store' && o.locId === id)).length,
  holds: holds.filter(h => h.storeId === id).length,
  expenses: expenses.filter(e => e.storeId === id).length
}))

const pack = {
  app: 'stall-assistant',
  version: 3,
  schemaVersion: 1,
  kind: 'full',
  exportedAt: now,
  /* 给测试/排查看的摘要；运行时导入不依赖这个字段 */
  sharding: {
    mode: 'per-store',
    collections: ['orders', 'logs', 'stockOps', 'holds', 'expenses'],
    stores: shardStats
  },
  role: 'owner',
  deviceId: DEVICE,
  collections: {
    categories, products, stocks, orders, holds, stores, warehouses, agents, logs, stockOps, expenses
  },
  settings,
  meta
}

fs.writeFileSync(OUT, JSON.stringify(pack))
const sizeMb = fs.statSync(OUT).size / 1024 / 1024
console.log('已生成:', OUT)
console.log('分类', categories.length, '｜商品', products.length, '｜库存行', stocks.length, '｜杂费', expenses.length,
  '｜订单', orders.length, '｜订单行', orders.reduce((s, o) => s + o.items.length, 0),
  '｜日志', logs.length, '｜流水', stockOps.length, '｜体积', sizeMb.toFixed(1) + 'MB')
console.log('分片摘要', shardStats.map(s => s.storeId + '：' + s.orders + ' 单 / ' + s.logs + ' 日志 / ' + s.stockOps + ' 流水').join(' ｜ '))
