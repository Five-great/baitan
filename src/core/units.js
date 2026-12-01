/**
 * 数字与单位：所有涉及金额、重量、数量的格式化都集中在这里
 * --------------------------------------------------------------------------
 * 为什么要单独一层：
 * 摆摊的货不只有「件」——胶带按米、散装按 kg、贴纸按张。
 * 一旦允许小数，四舍五入的位置就必须统一（件数、金额、库存各一次），
 * 否则「卖 0.35kg × 120 元」会出现 42.00000000001 这种账。
 */

/** 统一保留两位（金额与数量都用它） */
export function r2 (n) {
  const v = Number(n)
  if (!isFinite(v)) return 0
  return Math.round((v + Number.EPSILON) * 100) / 100
}

/** ¥1,234.50 */
export function money (n) {
  return '¥' + money2(n)
}

/** 1,234.50（不带符号，给大字号金额用） */
export function money2 (n) {
  return r2(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/**
 * 【界面】-金额的紧凑写法：万以上换成「万 / 亿」，手机上三格并排才放得下。
 * 完整金额仍然出现在大数字和详情里，这里只用于并排的小格子。
 * eg: 14,159,760.31 → 1415.98万；  8,533,201 → 853.32万； 368 → 368.00
 */
export function moneyFit (n) {
  const v = r2(n)
  const abs = Math.abs(v)
  if (abs >= 1e8) return (v / 1e8).toFixed(2) + '亿'
  if (abs >= 1e4) return (v / 1e4).toFixed(2) + '万'
  return money2(v)
}

/** 最小步长：kg / 米 这类可以切小数，件类默认 1 */
export function stepOf (unit) {
  if (unit === 'kg' || unit === 'ml') return 0.01
  if (unit === '米') return 0.1
  return 1
}

/** 按步长取整，避免 0.30000000000000004 */
export function roundQty (qty, step = 1) {
  const s = step || 1
  return r2(Math.round(Number(qty || 0) / s) * s)
}

/**
 * 数量展示：整数不带小数，小数按需留 1~2 位，后面跟单位
 * 例：3 件 / 0.35 kg / 1.2 米
 */
export function fmtQty (qty, unit = '件') {
  const v = r2(qty)
  const abs = Math.abs(v)
  let text
  if (Number.isInteger(v)) text = String(v)
  else if (abs >= 1) text = v.toFixed(2).replace(/0$/, '')
  else text = v.toFixed(2)
  return text + ' ' + (unit || '件')
}

/** 只要数字部分 */
export function qtyText (qty) {
  const v = r2(qty)
  if (Number.isInteger(v)) return String(v)
  return v.toFixed(2)
}

/** 把 "¥1,280.00" / "1.2kg" 这类输入洗成数字 */
export function parseNum (v) {
  if (v == null) return NaN
  const s = String(v).replace(/[¥￥$,\s]/g, '').replace(/(kg|g|ml|米|件|个|份|卷|包|盒|套)$/i, '')
  if (s === '') return NaN
  const n = parseFloat(s)
  return isFinite(n) ? n : NaN
}

/** 时间：11月05 14:32 */
export function fmtTime (ts) {
  const d = new Date(ts)
  const p = n => String(n).padStart(2, '0')
  return (d.getMonth() + 1) + '月' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
}

/** 日期分组 key：2026-11-05 */
export function dayKey (ts) {
  const d = new Date(ts)
  const p = n => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}

export function startOfDay (ts = Date.now()) {
  const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime()
}
export function startOfMonth (ts = Date.now()) {
  const d = new Date(ts); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime()
}
export function startOfYear (ts = Date.now()) {
  const d = new Date(ts); d.setMonth(0, 1); d.setHours(0, 0, 0, 0); return d.getTime()
}
