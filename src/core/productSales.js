/**
 * 商品销售细则导出（纯聚合，不渲染）
 * --------------------------------------------------------------------------
 * 和「商品表」导出的区别：
 *   - 商品表只导出商品档案（名称、售价、成本、分类等），用于备份/换机导入；
 *   - 销售细则把档案参数和经营结果放在同一行，用来算“卖了多少、赚了多少、还剩多少”。
 *
 * 【口径写死在这里，避免页面和导出各算一套】
 * 1）统计范围：当前店铺累计，全部订单（含历史订单）。不按今天/本月切，导出的是一份总账。
 * 2）售卖数量：Σ 订单行 qty。称重商品就是小数，eg: 0.35 kg 记 0.35。
 * 3）销售原价总额：Σ(订单行 price × qty)，这是折扣前的挂牌价，不等于实收。
 * 4）销售实收（分摊）：整单的实收（total，已扣折扣和抹零）按各行的原价占比分摊。
 *    eg: 一单原价 100（A 60、B 40），9 折后实收 90
 *        → A 分摊 54，B 分摊 36；两行相加正好 90，和订单统计对得上。
 *    ⚠ 找零不参与：找零只是把多收的现金退回去，订单实收仍是 total。
 * 5）销售成本：Σ[(订单行成本快照 + 其他成本) × qty]；老订单没有成本快照时，
 *    用商品当前 (cost + other) 兜底，和 src/core/stats.js 的 lineCost 一致。
 * 6）销售毛利 = 销售实收（分摊）− 销售成本；毛利率 = 毛利 ÷ 销售实收。
 *    eg: A 实收 54、成本 30 → 毛利 24、毛利率 44.44%。
 * 7）库存：只算「本店 + 本店已挂载仓库」，和商品库页面口径一致。
 *    库存成本总价值 = (cost + other) × 总库存；库存售价总价值 = price × 总库存。
 * 8）分装父商品的「分装库存 / 分装售卖数量」= 它所有分装子商品的库存合计 / 销量合计。
 *    分装子商品自己这两列留 0，避免父商品和子商品重复计数时看错行。
 */

import { r2 } from './units.js'

function num (v) { return Number(v) || 0 }

/** 订单实收：新单 received 已经是扣找零后的钱；老单没有 cashTendered 时要再扣找零 */
function orderReceived (o) {
  let received = r2(o.received == null ? o.total : o.received)
  if (!o.cashTendered && o.change > 0) received = r2(received - o.change)
  return received
}

/** 分类路径：一级 > 二级 > 三级；找不到分类就返回空 */
function categoryPath (catId, catMap) {
  const names = []
  let cur = catMap.get(catId)
  let guard = 0
  while (cur && guard < 8) {
    names.unshift(cur.name || '')
    cur = catMap.get(cur.parentId)
    guard++
  }
  return names
}

/** 图片只导出 http(s) 链接；本机上传的 base64 不写进 CSV，避免几十 MB 的表格打不开 */
function imageCell (img) {
  const s = String(img || '')
  return /^(https?:)?\/\//i.test(s) || s.startsWith('data:image/svg') ? s : (s ? '本机图片（未导出图片正文）' : '')
}

/**
 * @returns {{rows: Array<Array<any>>, summary: object}}
 */
export function buildProductSalesDetail ({
  products = [],
  orders = [],
  categories = [],
  stocks = [],
  storeId = '',
  warehouseIds = [],
  now = Date.now()
} = {}) {
  const catMap = new Map((categories || []).map(c => [c.id, c]))
  const whSet = new Set(warehouseIds || [])
  const productMap = new Map((products || []).map(p => [p.id, p]))
  const childrenByParent = new Map()
  for (const p of products || []) {
    if (!p.splitFrom) continue
    if (!childrenByParent.has(p.splitFrom)) childrenByParent.set(p.splitFrom, [])
    childrenByParent.get(p.splitFrom).push(p)
  }

  /* ---------- 库存：按商品汇总本店 / 挂载仓库 ---------- */
  const stockIdx = new Map()
  for (const s of stocks || []) {
    const pid = s.productId
    if (!pid) continue
    if (!stockIdx.has(pid)) stockIdx.set(pid, { store: 0, warehouse: 0 })
    const rec = stockIdx.get(pid)
    const qty = num(s.qty)
    if (s.locType === 'store' && s.locId === storeId) rec.store += qty
    else if (s.locType === 'warehouse' && whSet.has(s.locId)) rec.warehouse += qty
  }
  const stockOf = pid => stockIdx.get(pid) || { store: 0, warehouse: 0 }

  /* ---------- 销售：只统计当前店铺的订单，金额按行原价占比分摊整单实收 ---------- */
  const salesIdx = new Map()
  const ensureSales = pid => {
    if (!salesIdx.has(pid)) {
      salesIdx.set(pid, { qty: 0, gross: 0, received: 0, cost: 0, orders: 0, lastAt: 0 })
    }
    return salesIdx.get(pid)
  }

  for (const o of orders || []) {
    if (storeId && o.storeId && o.storeId !== storeId) continue
    if (o.voided || o.refunded === true) continue
    const items = o.items || []
    if (!items.length) continue

    /* 【金额计算】-订单原价合计：Σ(行 price × qty)；老单没有 origTotal 时现算 */
    const orderGross = r2(items.reduce((s, l) => s + num(l.price) * num(l.qty), 0))
    /* 【金额计算】-分摊比例：订单实收 ÷ 订单原价合计
       eg: 原价 100、实收 90 → 0.9；A 行原价 60 → 实收 54 */
    const ratio = orderGross > 0 ? r2(orderReceived(o) / orderGross * 1e6) / 1e6 : 0
    const at = num(o.at)

    for (const l of items) {
      const pid = l.productId
      if (!pid) continue
      const p = productMap.get(pid) || {}
      const qty = num(l.qty)
      const gross = r2(num(l.price) * qty)
      const rec = ensureSales(pid)
      rec.qty = r2(rec.qty + qty)
      rec.gross = r2(rec.gross + gross)
      rec.received = r2(rec.received + gross * ratio)
      /* 【金额计算】-行成本：行成本 = (成本 + 其他成本) × 数量
         eg: (1.2 + 0.3) × 14 = 21 元；老订单缺成本时用商品当前成本兜底 */
      const lineCost = r2(((l.cost == null ? num(p.cost) : num(l.cost)) + (l.other == null ? num(p.other) : num(l.other))) * qty)
      rec.cost = r2(rec.cost + lineCost)
      rec.orders += 1
      if (at > rec.lastAt) rec.lastAt = at
    }
  }

  /* 同一订单里同一商品出现多行时，成交单数按“订单”算，不按行算 */
  const orderSetByProduct = new Map()
  for (const o of orders || []) {
    if (storeId && o.storeId && o.storeId !== storeId) continue
    if (o.voided || o.refunded === true) continue
    for (const l of o.items || []) {
      if (!l.productId) continue
      if (!orderSetByProduct.has(l.productId)) orderSetByProduct.set(l.productId, new Set())
      orderSetByProduct.get(l.productId).add(o.id)
    }
  }
  for (const [pid, set] of orderSetByProduct) {
    const rec = salesIdx.get(pid)
    if (rec) rec.orders = set.size
  }

  let totalStockCost = 0
  let totalStockRetail = 0
  let totalSalesReceived = 0
  let totalSalesCost = 0
  let totalSalesProfit = 0

  const rows = (products || []).map(p => {
    const st = stockOf(p.id)
    const totalStock = r2(st.store + st.warehouse)
    const unitCost = r2(num(p.cost) + num(p.other))
    const unitProfit = r2(num(p.price) - unitCost)
    const sales = salesIdx.get(p.id) || { qty: 0, gross: 0, received: 0, cost: 0, orders: 0, lastAt: 0 }
    const profit = r2(sales.received - sales.cost)
    const rate = sales.received > 0 ? r2(profit / sales.received * 100) : 0
    const avgPrice = sales.qty > 0 ? r2(sales.received / sales.qty) : 0

    const children = childrenByParent.get(p.id) || []
    const splitStock = r2(children.reduce((s, c) => s + stockOf(c.id).store + stockOf(c.id).warehouse, 0))
    const splitQty = r2(children.reduce((s, c) => s + (salesIdx.get(c.id)?.qty || 0), 0))
    const splitPer = children.length ? Math.max(0, num(children[0].splitPer)) : 0

    const stockCostValue = r2(unitCost * totalStock)
    const stockRetailValue = r2(num(p.price) * totalStock)
    totalStockCost = r2(totalStockCost + stockCostValue)
    totalStockRetail = r2(totalStockRetail + stockRetailValue)
    totalSalesReceived = r2(totalSalesReceived + sales.received)
    totalSalesCost = r2(totalSalesCost + sales.cost)
    totalSalesProfit = r2(totalSalesProfit + profit)

    const catNames = categoryPath(p.cat, catMap)
    const parent = p.splitFrom ? productMap.get(p.splitFrom) : null
    const status = totalStock <= 0 ? '无货' : (num(p.lowStock) > 0 && totalStock <= num(p.lowStock) ? '低库存' : '有货')

    return [
      p.name || '',
      catNames[0] || '',
      catNames.slice(1).join(' / ') || '',
      catNames.join(' > ') || '',
      p.splitFrom ? '分装商品' : (children.length ? '整卷（有分装）' : '普通商品'),
      parent ? parent.name : '',
      p.splitFrom ? num(p.splitPer) : splitPer,
      p.barcode || '',
      p.traceCode || '',
      p.unit || '',
      num(p.step),
      r2(num(p.price)),
      r2(num(p.cost)),
      r2(num(p.other)),
      unitCost,
      unitProfit,
      num(p.lowStock),
      r2(st.store),
      r2(st.warehouse),
      totalStock,
      status,
      stockCostValue,
      stockRetailValue,
      sales.qty,
      sales.orders,
      sales.gross,
      sales.received,
      sales.cost,
      profit,
      rate,
      avgPrice,
      splitStock,
      splitQty,
      p.splitFrom ? (splitPer || 0) : (children.length ? r2(totalStock * Math.max(0, splitPer)) : 0),
      sales.lastAt ? new Date(sales.lastAt).toLocaleString('zh-CN', { hour12: false }) : '',
      new Date(num(p.createdAt) || now).toLocaleString('zh-CN', { hour12: false }),
      new Date(num(p.updatedAt) || num(p.createdAt) || now).toLocaleString('zh-CN', { hour12: false }),
      imageCell(p.img),
      String(p.desc || ''),
      p.motif || ''
    ]
  })

  return {
    rows,
    summary: {
      productCount: rows.length,
      stockCostValue: totalStockCost,
      stockRetailValue: totalStockRetail,
      salesReceived: totalSalesReceived,
      salesCost: totalSalesCost,
      salesProfit: totalSalesProfit,
      grossRate: totalSalesReceived > 0 ? r2(totalSalesProfit / totalSalesReceived * 100) : 0
    }
  }
}

/** 导出表头：顺序必须和 buildProductSalesDetail 的 rows 一一对应。
 *  【不含内部编号】商品 id / 店铺 id 只在本机内部用，摊主看表看不懂，导出时不出现在表里。 */
export const PRODUCT_SALES_HEADERS = [
  '商品名称', '一级分类', '子分类', '分类路径',
  '商品类型', '分装来源商品', '每份拆分份数', '条形码', '追溯码', '单位', '收银步长',
  '售价', '成本', '其他成本', '单位总成本', '单位毛利', '低库存阈值',
  '店内库存', '仓库库存', '总库存', '库存状态',
  '库存成本总价值', '库存售价总价值',
  '售卖数量', '成交单数', '销售原价总额', '销售实收（分摊）', '销售成本', '销售毛利', '毛利率%', '平均实收单价',
  '分装库存', '分装售卖数量', '整卷可拆总份数',
  '最近成交时间', '创建时间', '更新时间', '图片', '描述', '图案标识'
]
