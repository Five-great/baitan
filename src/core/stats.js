/**
 * 统计：只做聚合，不渲染
 * --------------------------------------------------------------------------
 * 【口径总说明】所有金额口径写死在这里，避免每个页面各自算一套：
 *
 * 【金额计算】-销售额：销售额 = 订单应收 total（= 原价扣除折扣、抹零之后的钱）
 *   eg: 原价 40 元，打 9 折 → 36 元，再抹零到 36 元 → 销售额 = 36 元
 *   eg: 原价 37.8 元，不打折，抹零到 37 元 → 销售额 = 37 元
 *   ⚠ 找零不算降价：收 500 找 122，销售额还是 378 元（找零只是把钱退回去）
 *
 * 【金额计算】-实收：实收 = 实际留下的钱 = 销售额（找零已扣掉）
 *   eg: 应收 378 元，顾客给 500 元，找零 122 元 → 实收 = 378 元（不是 500，也不是 -122）
 *
 * 【金额计算】-成本：成本 = Σ[(商品成本 + 商品其他成本) × 数量]
 *   eg: 柠檬茶 成本 3 元 + 其他成本 0.5 元（杯子/吸管），卖 2 杯 → (3+0.5) × 2 = 7 元
 *
 * 【金额计算】-毛利：毛利 = 实收 − 成本
 *   eg: 柠檬茶卖 2 杯，实收 24 元，成本 7 元 → 毛利 = 24 − 7 = 17 元
 *
 * 【金额计算】-大单：单行数量 ≥ 20 件，或整单金额 ≥ 800 元
 *   eg: 一次买 20 根烤肠（数量 20）算大单；一次买 8 根共 900 元也算大单
 */
import { r2, startOfDay, startOfMonth, startOfYear, dayKey } from './units'

/**
 * 【金额计算】-单行成本：单行成本 = (商品成本 + 商品其他成本) × 数量
 * eg: 烤肠 成本 1.2 元 + 其他 0.3 元（竹签），买 14 根 → (1.2 + 0.3) × 14 = 21 元
 * eg: 称重商品 成本 2 元/kg，买 0.35 kg → (2 + 0) × 0.35 = 0.7 元
 */
export function lineCost (line, resolveProduct) {
  /* 【金额计算】-单行成本：单行成本 = (cost + other) × qty  eg: (1.2+0.3)×14=21 */
  let cost = line.cost
  let other = line.other
  /* 成本缺失兜底：老订单 / 别人设备导进来的订单可能没有成本快照，
     这时用商品当前的(成本+其他成本)补算 —— 否则毛利会被算成"实收全额"，甚至出现负数。
     eg: 订单行没有 cost 字段 → 取商品成本 3 + 0.5 → 3.5 × 2 = 7 元 */
  if ((cost === undefined || cost === null) && typeof resolveProduct === 'function') {
    const p = resolveProduct(line.productId) || {}
    cost = p.cost
    other = p.other
  }
  return r2(((Number(cost) || 0) + (Number(other) || 0)) * (Number(line.qty) || 0))
}

/* 【性能】-单笔统计缓存：统计页要拿同一个订单跑 4 遍（汇总/排行/代理/支付方式），
   3 万单 × 4 = 12 万次重复计算，手机上就是 1–2 秒。
   用订单对象做键缓存结果，订单被改过（updatedAt 变了）就重新算。 */
const statCache = new WeakMap()

export function orderStats (o, resolveProduct) {
  const cached = statCache.get(o)
  if (cached && cached.at === o.updatedAt && cached.fn === resolveProduct) return cached.val
  const val = computeOrderStats(o, resolveProduct)
  statCache.set(o, { at: o.updatedAt, fn: resolveProduct, val })
  return val
}

function computeOrderStats (o, resolveProduct) {
  const items = o.items || []
  /* 【金额计算】-销售额：销售额 = 订单 total（原价 → 折扣 → 抹零 之后的应收）
     eg: 原价 100、9 折 → 90、抹零到 90 → sales = 90 */
  const sales = r2(o.total)

  /* 【金额计算】-实收：实收 = 实际留下的钱
     新订单：received 存的已经是「扣掉找零后的实际收入」，直接用
     旧订单：没有 cashTendered 字段时，received 是「顾客给的钱」，要减掉找零
     eg: 应收 378、顾客给 500、找零 122 → 实收 = 378（新单） / 500 − 122 = 378（旧单） */
  let received = r2(o.received == null ? o.total : o.received)
  if (!o.cashTendered && o.change > 0) {
    received = r2(received - o.change)
  }

  /* 【金额计算】-成本：成本 = Σ(单行成本)，单行成本见 lineCost
     eg: 两行商品成本 7 元 + 21 元 → cost = 28 元 */
  const cost = r2(items.reduce((s, l) => s + lineCost(l, resolveProduct), 0))

  return {
    sales,
    received,
    cost,
    /* 【金额计算】-毛利：毛利 = 实收 − 成本（不是销售额 − 成本）
       eg: 实收 380、成本 200 → 毛利 = 180 元
       eg: 打过折的单：实收 90、成本 95 → 毛利 = -5 元（亏本卖，界面标红） */
    profit: r2(received - cost),
    /* 【金额计算】-件数：件数 = Σ各行数量（不是金额，称重商品是小数）
       eg: 烤肠 14 根 + 贴纸包 14 份 → qty = 28 */
    qty: r2(items.reduce((s, l) => s + (Number(l.qty) || 0), 0)),
    lines: items.length
  }
}

export function isBigOrder (o) {
  /* 【金额计算】-大单判定：单行数量 ≥ 20，或整单金额 ≥ 800 元
     eg: 一次买 20 根烤肠 → 数量 20 ≥ 20 → 大单
     eg: 一次买 8 根共 900 元 → 900 ≥ 800 → 大单 */
  return (o.items || []).some(l => (Number(l.qty) || 0) >= 20) || r2(o.total) >= 800
}

/** 时间范围：tabs 用 */
export function rangePresets (now = Date.now()) {
  return [
    { key: 'today', label: '今天', from: startOfDay(now), to: now + 1 },
    { key: 'yesterday', label: '昨天', from: startOfDay(now) - 86400e3, to: startOfDay(now) },
    { key: 'week', label: '近 7 天', from: startOfDay(now) - 6 * 86400e3, to: now + 1 },
    { key: 'month', label: '本月', from: startOfMonth(now), to: now + 1 },
    { key: 'year', label: '今年', from: startOfYear(now), to: now + 1 },
    { key: 'all', label: '累计', from: 0, to: now + 1 }
  ]
}

export function filterOrders (orders, opt = {}) {
  const from = opt.from == null ? 0 : opt.from
  const to = opt.to == null ? Date.now() + 1 : opt.to
  return orders.filter(o => {
    if (o.at < from || o.at >= to) return false
    if (opt.storeId && o.storeId !== opt.storeId) return false
    if (opt.agentId && o.agentId !== opt.agentId) return false
    if (opt.onlyAgent && !o.agentId) return false
    if (opt.excludeBig && isBigOrder(o)) return false
    return true
  })
}

export function summarize (list, resolveProduct) {
  /* 【金额计算】-汇总：把所有订单的销售额/实收/成本/毛利分别累加
     eg: 3 单分别 sales 36 / 27 / 90 → 合计销售额 153 元
     注意：合计毛利 = Σ每单毛利，和「合计实收 − 合计成本」结果一致 */
  return list.reduce((acc, o) => {
    const s = orderStats(o, resolveProduct)
    acc.sales = r2(acc.sales + s.sales)
    acc.received = r2(acc.received + s.received)
    acc.cost = r2(acc.cost + s.cost)
    acc.profit = r2(acc.profit + s.profit)
    acc.count++
    return acc
  }, { sales: 0, received: 0, cost: 0, profit: 0, count: 0 })
}

/** 商品排行：按销售额或毛利排序 */
export function topProducts (list, limit = 10) {
  const map = new Map()
  list.forEach(o => {
    (o.items || []).forEach(l => {
      const key = l.productId || l.name
      const cur = map.get(key) || { productId: l.productId, name: l.name, unit: l.unit, qty: 0, sales: 0, profit: 0 }
      /* 【金额计算】-商品件数：累加该商品在各单里的数量
         eg: 柠檬茶今天卖了 3 杯 + 5 杯 → qty = 8 */
      cur.qty = r2(cur.qty + (Number(l.qty) || 0))
      /* 【金额计算】-商品销售额：商品销售额 = Σ(单价 × 数量)，按原单价算（不含整单折扣分摊）
         eg: 柠檬茶 12 元 × 8 杯 = 96 元 */
      cur.sales = r2(cur.sales + (Number(l.price) || 0) * (Number(l.qty) || 0))
      /* 【金额计算】-商品毛利：商品毛利 = Σ[(单价 − 商品成本 − 商品其他成本) × 数量]
         eg: 柠檬茶 (12 − 3 − 0.5) × 8 = 68 元
         ⚠ 这里是按原价算的毛利，整单折扣/抹零没有分摊到单品上，所以单品毛利合计会略高于整单毛利 */
      cur.profit = r2(cur.profit + ((Number(l.price) || 0) - (Number(l.cost) || 0) - (Number(l.other) || 0)) * (Number(l.qty) || 0))
      map.set(key, cur)
    })
  })
  const rows = Array.from(map.values())
  const bySales = rows.slice().sort((a, b) => b.sales - a.sales)
  return { bySales: bySales.slice(0, limit), rows }
}

/** 近 N 天序列（含今天），用于柱状图 */
export function dailySeries (orders, days = 7, now = Date.now()) {
  const start = startOfDay(now) - (days - 1) * 86400e3
  const buckets = []
  for (let i = 0; i < days; i++) {
    const day = start + i * 86400e3
    buckets.push({ key: dayKey(day), label: ['日', '一', '二', '三', '四', '五', '六'][new Date(day).getDay()], at: day, value: 0 })
  }
  orders.forEach(o => {
    if (o.at < start) return
    const k = dayKey(o.at)
    const b = buckets.find(x => x.key === k)
    /* 【金额计算】-日销售额：每天销售额 = 当天所有订单 total 之和
       eg: 今天 3 单 total 36 / 27 / 90 → 今天这根柱子 = 153 元 */
    if (b) b.value = r2(b.value + r2(o.total))
  })
  return buckets
}

/** 日期分组（订单页） */
export function groupByDay (orders) {
  const groups = []
  const map = new Map()
  orders.forEach(o => {
    const k = dayKey(o.at)
    if (!map.has(k)) { map.set(k, { key: k, at: startOfDay(o.at), orders: [] }); groups.push(map.get(k)) }
    map.get(k).orders.push(o)
  })
  groups.sort((a, b) => b.at - a.at)
  groups.forEach(g => g.orders.sort((a, b) => b.at - a.at))
  return groups
}
