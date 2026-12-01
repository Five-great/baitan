/**
 * 库存逻辑：货在哪、谁扣、怎么调拨
 * --------------------------------------------------------------------------
 * 库存是「行」不是「字段」：
 *   一行 = 一个商品 在某一个位置（store / warehouse）里的数量
 * 所以：
 *   - 店铺缺货 → 从任意一个有货的仓库调拨（不是凭空加数）
 *   - 代理卖货 → 直接扣「店铺」那一行（代理没有自己的库存）
 *   - 一个商品可以在多个仓库、多个店铺同时有货，互不影响
 * 这些函数全部只操作传入的数组，不碰数据库；由 store 负责落盘。
 */
import { r2, roundQty, stepOf } from './units'

/** 库存行的确定性 id：同一位置同一商品永远只有一行，合并时不会重复 */
export function stockId (productId, locType, locId) {
  return 'st-' + productId + '-' + locType + '-' + locId
}

/** 某位置某商品的数量 */
export function qtyAt (stocks, productId, locType, locId) {
  const row = stocks.find(s => s.productId === productId && s.locType === locType && s.locId === locId)
  return row ? r2(row.qty) : 0
}

/** 店铺自有库存（收银时扣的就是它） */
export function storeQty (stocks, productId, storeId) {
  return qtyAt(stocks, productId, 'store', storeId)
}

/** 某个仓库里这个商品有多少 */
export function whQty (stocks, productId, whId) {
  return qtyAt(stocks, productId, 'warehouse', whId)
}

/** 商品在所有位置的总量 */
export function totalQty (stocks, productId) {
  return r2(stocks.filter(s => s.productId === productId).reduce((sum, s) => sum + r2(s.qty), 0))
}

/** 直接 Set 某位置的数量（不存在就建行）。负数是合法的：代表欠货 */
export function setQty (stocks, productId, locType, locId, qty) {
  const id = stockId(productId, locType, locId)
  /* 【库存】-老包/外部导入的库存行可能没有 id（或者 id 不是确定性 id）。
     只按 id 找会新建第二行，同一个"商品+位置"就出现两行库存（10 和 11 各一行）。
     这里先按 id 找，再按业务键兜底，找到后顺手把 id 补成确定性 id。 */
  let row = stocks.find(s => s.id === id) ||
    stocks.find(s => s.productId === productId && s.locType === locType && s.locId === locId)
  if (!row) {
    row = { id, productId, locType, locId, qty: 0, updatedAt: 0 }
    stocks.push(row)
  }
  /* 换一个新对象而不是就地改：store 的落盘优化靠对象引用判断哪一行变了，
     就地改会被当成"没动过"而漏写。数组里换掉这一行，调用方拿到的仍是正确数据。 */
  const next = { ...row, id, qty: r2(qty), updatedAt: Date.now() }
  stocks[stocks.indexOf(row)] = next
  return next
}

/** 增减某位置的数量，返回新值 */
export function addQty (stocks, productId, locType, locId, delta) {
  const cur = qtyAt(stocks, productId, locType, locId)
  return setQty(stocks, productId, locType, locId, cur + r2(delta)).qty
}

/**
 * 调拨：仓库 → 店铺（也可以店铺 → 仓库退货）
 * 两个位置都会写，所以总量守恒；源不够就整笔拒绝，不做「部分成功」。
 */
export function transfer (stocks, productId, from, to, qty) {
  const amount = r2(qty)
  if (!(amount > 0)) return { ok: false, msg: '调拨数量要大于 0' }
  const have = qtyAt(stocks, productId, from.type, from.id)
  if (have < amount) return { ok: false, msg: '来源只剩 ' + have + '，不够调 ' + amount }
  addQty(stocks, productId, from.type, from.id, -amount)
  addQty(stocks, productId, to.type, to.id, amount)
  return { ok: true }
}

/**
 * 结算扣库存（按店铺那一行扣）
 * 允许卖超：qty 变成负数，同时把欠货量返回给调用方提示「含欠货」。
 * 这对摆摊很实用：先收钱、回头补货，比拦住不让卖更符合现场。
 */
export function deductForOrder (stocks, items, storeId) {
  const shortages = []
  items.forEach(it => {
    const cur = qtyAt(stocks, it.productId, 'store', storeId)
    const next = r2(cur - r2(it.qty))
    setQty(stocks, it.productId, 'store', storeId, next)
    if (next < 0) shortages.push({ name: it.name, need: r2(it.qty), have: cur })
  })
  return shortages
}

/** 某个位置（店铺 or 仓库）的库存概览：行数 + 成本价值（货值） */
export function stockOverview (stocks, products, locType, locId) {
  /* 只统计「传进来的商品集合」里的行：仓库可能存着别的店铺的商品，
     那些行在这里找不到商品对象，必须跳过，否则模板里 line.product.id 会报
     TypeError: Cannot read properties of undefined (reading 'id') */
  /* 【性能】-先把 id → 商品 建成 Map：仓库/店铺里 1000+ 库存行 × 500 商品，
     每行都 some+find 一次会扫几十万次，仓库页要卡一秒多。 */
  const byId = new Map()
  for (const p of products) byId.set(p.id, p)
  const rows = stocks.filter(s => {
    if (s.locType !== locType || s.locId !== locId) return false
    if (r2(s.qty) === 0) return false
    return byId.has(s.productId)
  })
  const lines = rows.map(s => {
    const p = byId.get(s.productId)
    return {
      product: p,
      qty: r2(s.qty),
      /* 【金额计算】-单行货值：单行货值 = 数量 × (商品成本 + 商品其他成本)
         eg: 柠檬茶库存 14 杯，成本 3 元 + 其他 0.5 元 → 14 × 3.5 = 49 元
         eg: 整卷 3 卷，成本 12 元 + 其他 3 元 → 3 × 15 = 45 元
         ⚠ 按成本算，不是按售价：货值回答的是「压了多少钱」，不是「能卖多少钱」 */
      value: p ? r2(s.qty * ((p.cost || 0) + (p.other || 0))) : 0
    }
  })
  return {
    lines,
    count: lines.length,
    /* 【金额计算】-总货值：总货值 = Σ单行货值
       eg: 柠檬茶 49 元 + 贴纸包 25 元 → 合计 74 元 */
    value: r2(lines.reduce((sum, l) => sum + l.value, 0))
  }
}

/** 补货建议：店铺见底但仓库有货的行 */
export function refillSuggestions (stocks, products, storeId, whIds) {
  const out = []
  /* 【性能】-先按「商品 + 位置」建一次索引，别在 500 个商品 × 上千行库存里反复 find。
     以前每个商品对每个仓都扫一遍 stocks，大店要 1.5M 次比较，仓库页会多 150ms。 */
  const qtyIndex = new Map()
  for (const s of stocks) qtyIndex.set(s.productId + '|' + s.locType + '|' + s.locId, r2(s.qty))
  const qtyAt = (pid, type, id) => qtyIndex.get(pid + '|' + type + '|' + id) || 0
  products.forEach(p => {
    const store = qtyAt(p.id, 'store', storeId)
    const threshold = p.step && p.step < 1 ? 0.2 : 1
    if (store > threshold) return
    const whTotal = whIds.reduce((sum, wid) => sum + qtyAt(p.id, 'warehouse', wid), 0)
    if (whTotal > 0) {
      /* 【范围】-补货去向：把每个挂载仓的现有数量一起带出来，
         界面点「从仓库拿」时要跳去"有这个商品"的那个仓，而不是永远默认第一个 */
      const whs = whIds
        .map(id => ({ id, qty: qtyAt(p.id, 'warehouse', id) }))
        .filter(w => w.qty > 0)
        .sort((a, b) => b.qty - a.qty)
      out.push({ product: p, store, whTotal, whIds, whs, bestWh: whs.length ? whs[0].id : whIds[0] })
    }
  })
  return out
}

/** 一行库存的最小步长（称重商品补货时用得上） */
export function stepFor (product) {
  return stepOf(product && product.unit)
}

/** 数量规整：把调拨/盘点输入对齐到最小步长 */
export function normalizeQty (product, qty) {
  return roundQty(qty, stepFor(product))
}
