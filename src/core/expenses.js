/**
 * 经营杂费（摊位费 / 运费 / 水电燃料 / 平台推广 / 宣传物料 / 人工 …）
 * --------------------------------------------------------------------------
 * 【口径】一笔钱有且只有三种算法，存成 mode：
 *   · spread：总额平摊到 from..to 的每一天  → 每天 = 金额 ÷ 天数
 *        eg: 摊位费 900 元租 30 天 → 每天 30 元
 *   · daily：每天固定金额，在 from..to 期间生效 → 每天 = 金额
 *        eg: 摊位费 30 元/天，租 30 天 → 这段共 900 元
 *   · once：一次性，只落在 at 那一天（比如一次性买了 200 元宣传物料）
 *        eg: 8 月 3 日买物料 200 元 → 只算 8 月 3 日
 * 统计某个时间段时，取「这笔费用与该时间段的交集天数」× 每天金额，
 * 这样按月/按周看，摊费会按天被摊开，不会出现「某天利润突然负一大截」。
 */
import { r2 } from './units'

export const EXPENSE_KINDS = [
  { key: 'stall', name: '摊位费', hint: '场地租金、管理费、进场费' },
  { key: 'freight', name: '运费', hint: '进货运费、快递、搬运' },
  { key: 'utility', name: '水电燃料', hint: '电瓶、燃气、照明、取暖' },
  { key: 'promo', name: '平台推广', hint: '外卖/团购抽成、广告、投流' },
  { key: 'material', name: '宣传物料', hint: '海报、包装、灯箱、价签' },
  { key: 'labor', name: '人工', hint: '帮工、兼职、自己算的工钱' },
  { key: 'other', name: '其他', hint: '办证、卫生、杂项' }
]

export const EXPENSE_MODES = [
  { key: 'spread', name: '平摊到这段时间', hint: '一笔总额，按天数摊到每一天' },
  { key: 'daily', name: '每天固定', hint: '像日租摊位费，按天记' },
  { key: 'once', name: '一次性', hint: '只算发生的那一天' }
]

export function kindName (key) {
  const k = EXPENSE_KINDS.find(x => x.key === key)
  return k ? k.name : '其他'
}
export function modeName (key) {
  const m = EXPENSE_MODES.find(x => x.key === key)
  return m ? m.name : '一次性'
}

const DAY = 24 * 60 * 60 * 1000
function dayStart (t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
/** 两端都含的天数：8/1 00:00 到 8/3 00:00 是 3 天（1、2、3 号都在内） */
export function daysInclusive (from, to) {
  const a = dayStart(from)
  const b = dayStart(to)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 1
  return Math.round((b - a) / DAY) + 1
}

/** 一条费用在 [start,end] 里应摊多少（end 含当天） */
export function expenseInRange (e, start, end) {
  const from = e.from || e.at || 0
  const to = e.to || from
  if (e.mode === 'once' || !e.from) {
    const at = dayStart(e.at || from)
    return at >= dayStart(start) && at <= dayStart(end) ? r2(e.amount) : 0
  }
  const totalDays = daysInclusive(from, to)
  const s = Math.max(dayStart(start), dayStart(from))
  const t = Math.min(dayStart(end), dayStart(to))
  if (t < s) return 0
  const hitDays = daysInclusive(s, t)
  if (e.mode === 'daily') return r2(e.amount * hitDays)
  return r2(e.amount * hitDays / totalDays)
}

/** 一段时间的杂费合计（ends 含当天） */
export function expensesInRange (list, start, end) {
  const total = (list || []).reduce((s, e) => s + expenseInRange(e, start, end), 0)
  return r2(total)
}

/** 按天铺开：{ 'YYYY-MM-DD': 金额 }，给日历和「每天净利」用 */
export function expenseByDay (list, start, end) {
  const out = {}
  const s = dayStart(start)
  const t = dayStart(end)
  for (let d = s; d <= t; d += DAY) {
    const amt = (list || []).reduce((sum, e) => sum + expenseInRange(e, d, d), 0)
    const key = new Date(d).toISOString().slice(0, 10)
    out[key] = r2(amt)
  }
  return out
}

/** 明细：这段时间里每一笔摊到多少，界面展开用 */
export function expenseDetailInRange (list, start, end) {
  return (list || [])
    .map(e => ({ ...e, allocated: expenseInRange(e, start, end) }))
    .filter(e => e.allocated > 0)
    .sort((a, b) => b.allocated - a.allocated)
}

/** 一条费用的「每天 / 合计」预览，表单里实时提示 */
export function expensePreview (e) {
  const from = e.from || e.at
  const to = e.to || e.from || e.at
  const totalDays = e.from ? daysInclusive(from, to) : 1
  if (e.mode === 'daily') return { days: totalDays, perDay: r2(e.amount), total: r2(e.amount * totalDays) }
  if (e.mode === 'spread') return { days: totalDays, perDay: r2(e.amount / totalDays), total: r2(e.amount) }
  return { days: 1, perDay: r2(e.amount), total: r2(e.amount) }
}
