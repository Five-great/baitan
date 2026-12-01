<script setup>
/**
 * 统计：销售额 / 实收 / 成本 / 毛利 + 近 7 天 + 卖得最好的货 + 代理贡献
 * --------------------------------------------------------------------------
 * 口径统一在 core/stats.js：毛利 = 实收 −（商品成本 + 其他成本）× 数量。
 * 抹零会体现在毛利里 —— 这就是真实的钱，不另外美化。
 * 柱状图用平方根缩放，否则一单批发能把其他几天压成一条线。
 */
import { computed, ref, watch } from 'vue'
import { Switch } from '@varlet/ui'
import AppIcon from '../components/AppIcon.vue'
import PayIcon from '../components/PayIcon.vue'
import MoneyText from '../components/MoneyText.vue'
import { state, activeStore, orders, tip, showCost, productById, expenses } from '../store/app'
import { money, money2, moneyFit, fmtQty } from '../core/units'
import { showNumbers } from '../core/numberSheet'
import { rangePresets, filterOrders, summarize, topProducts, dailySeries, orderStats } from '../core/stats'
import { expensesInRange, expenseDetailInRange, expenseByDay, kindName } from '../core/expenses'
import { toCSV } from '../core/csv'
import { buildAnalysisReportHtml } from '../core/report-html'
import { canUse, needLevelName, currentLevel } from '../core/auth'
import { buildAnalysisReportXlsx } from '../core/report-xlsx'
import { APP_BUILD } from '../store/temp-auto'
import { saveExportFile, saveExportBytes } from '../store/app'
import { nav, withBusy } from '../store/nav'
import { startOfDay, money2 as m2 } from '../core/units'

const rangeKey = ref('week')
/* 分类排行默认只露前 5 类，点「展开全部」看完整列表（销量分散时前 5 只占一小半） */
const catAll = ref(false)
watch(rangeKey, () => { catAll.value = false })
function setRange (key) {
  if (rangeKey.value === key) return
  return withBusy('正在统计这段时间…', async () => { rangeKey.value = key })
}
const excludeBig = ref(false)
const ranges = rangePresets()
const current = computed(() => ranges.find(r => r.key === rangeKey.value) || ranges[1])
/** 点统计卡：格子里的「万 / 亿」还原成完整金额，顺便把毛利率/客单价也算好 */
function showFullNumbers () {
  const rows = [
    { label: '销售额', value: money2(sum.value.sales) },
    { label: '实收', value: money2(sum.value.received) },
    { label: '笔数', value: String(sum.value.count) + ' 笔' }
  ]
  if (showCost.value) {
    rows.push({ label: '成本', value: money2(sum.value.cost) })
    rows.push({ label: '毛利', value: money2(sum.value.profit), hint: '毛利率 ' + (sum.value.received ? (sum.value.profit / sum.value.received * 100).toFixed(1) : '0.0') + '%' })
  }
  if (showCost.value) {
    rows.push({ label: '分摊杂费', value: money2(expenseTotal.value), hint: '摊位费/运费等按天摊到这段时间' })
    rows.push({ label: '净利', value: money2(netProfit.value), hint: '净利 = 毛利 − 分摊杂费' })
  }
  rows.push({ label: '客单价', value: money2(sum.value.count ? sum.value.sales / sum.value.count : 0) })
  showNumbers('统计·' + (ranges.find(r => r.key === rangeKey.value) || {}).label, rows)
}

const store = computed(() => activeStore.value)

const scoped = computed(() => filterOrders(orders.value, {
  from: current.value.from,
  to: current.value.to,
  storeId: store.value ? store.value.id : '',
  excludeBig: excludeBig.value
}))
/* 汇总时把商品带进去：老订单/别人导进来的订单缺成本快照时，用商品当前成本补算 */
const sum = computed(() => summarize(scoped.value, productById))
const series = computed(() => dailySeries(scoped.value, 7))
const maxBar = computed(() => Math.sqrt(Math.max(1, ...series.value.map(b => b.value))))
const top = computed(() => topProducts(scoped.value, 6))

/* 【范围】-代理业绩只统计"这家店的代理"：
   代理是按店铺分家的，别家店的代理出现在本店统计里没有意义（点进去也看不到他的单）。
   eg: 我的小摊 → 只看小刘代卖点；城西夜市摊的其他代理不在这里露头 */
const agentRows = computed(() => {
  const sid = store.value ? store.value.id : ''
  const mineAgents = state.collections.agents.filter(a => !sid || a.parentStoreId === sid)
  const map = new Map()
  scoped.value.forEach(o => {
    const key = o.agentId || '__self'
    if (o.agentId && !mineAgents.some(a => a.id === o.agentId)) return   // 外店代理，忽略
    const ag = o.agentId ? (mineAgents.find(a => a.id === o.agentId) || {}) : null
    const cur = map.get(key) || {
      id: key,
      name: ag ? (ag.name || ag.code || '代理') : '店主自卖',
      code: ag ? (ag.code || '') : '',
      role: ag ? (ag.permission === 'shared' ? '共享店主' : '代理') : '店主',
      count: 0, sales: 0, received: 0
    }
    cur.count++
    cur.sales += orderStats(o, productById).received
    cur.received += orderStats(o, productById).received
    map.set(key, cur)
  })
  return Array.from(map.values()).sort((a, b) => b.sales - a.sales)
})

/* 本店代理个数：用来区分"没有代理"和"代理这段时间没开单"，别再显示成同一句话 */
const myAgentCount = computed(() => {
  const sid = store.value ? store.value.id : ''
  return state.collections.agents.filter(a => !sid || a.parentStoreId === sid).length
})

const METHOD_TEXT = { wechat: '微信', alipay: '支付宝', cash: '现金', other: '其他' }
/* 收款方式图标统一由 PayIcon 负责：微信/支付宝用品牌标记，现金用纸币 */
function payIcon (id) { return ['wechat', 'alipay', 'cash'].includes(id) ? id : 'other' }
const methodRows = computed(() => {
  const map = new Map()
  scoped.value.forEach(o => {
    const m = o.paymentMethod || 'other'
    const cur = map.get(m) || { id: m, name: METHOD_TEXT[m] || '其他', count: 0, sales: 0 }
    cur.count++
    cur.sales += orderStats(o, productById).received
    map.set(m, cur)
  })
  return Array.from(map.values()).sort((a, b) => b.sales - a.sales)
})

/* ---------- 经营杂费：按这段日子摊多少，统计才是"净赚" ---------- */
const expenseTotal = computed(() => {
  if (!showCost.value) return 0
  return expensesInRange(expenses.value, current.value.from, current.value.to)
})
/* 【金额计算】-净利：净利 = 毛利 − 这段时间分摊的杂费
   eg: 毛利 5,626 元、摊位费按天摊到本月 600 元、运费 120 元 → 净利 4,906 元 */
const netProfit = computed(() => sum.value.profit - expenseTotal.value)
const expenseRows = computed(() => expenseDetailInRange(expenses.value, current.value.from, current.value.to).slice(0, 8))

/* ---------- 经营分析：比上一期 / 钱去哪了 / 时段 / 分类 ---------- */
const catNameOf = id => {
  const c = (state.collections.categories || []).find(x => x.id === id)
  return c ? c.name : '未分类'
}
const ana = computed(() => {
  const list = scoped.value
  let goods = 0, other = 0, qty = 0, lossCount = 0, noCost = 0
  const hours = Array.from({ length: 6 }, (_, i) => ({ label: (i * 4) + '-' + (i * 4 + 4) + '点', sales: 0, count: 0 }))
  const cats = new Map()
  const days = new Set()
  list.forEach(o => {
    const st = orderStats(o, productById)
    qty += st.qty
    if (st.profit < 0) lossCount++
    days.add(new Date(o.at).toDateString())
    hours[Math.min(5, Math.floor(new Date(o.at).getHours() / 4))].sales += st.received
    hours[Math.min(5, Math.floor(new Date(o.at).getHours() / 4))].count++
    const salesTotal = (o.items || []).reduce((n, l) => n + (Number(l.price) || 0) * (Number(l.qty) || 0), 0) || 1
    ;(o.items || []).forEach(l => {
      const p = productById(l.productId) || {}
      const c = l.cost != null ? l.cost : p.cost
      const ot = l.other != null ? l.other : p.other
      if ((c == null || c === '') && (ot == null || ot === '')) noCost++
      goods += (Number(c) || 0) * (Number(l.qty) || 0)
      other += (Number(ot) || 0) * (Number(l.qty) || 0)
      const key = p.cat || ''
      const lineShare = ((Number(l.price) || 0) * (Number(l.qty) || 0)) / salesTotal
      const cur = cats.get(key) || { name: catNameOf(key), sales: 0 }
      cur.sales += st.received * lineShare
      cats.set(key, cur)
    })
  })
  const dayCount = Math.max(1, days.size)
  const maxHour = Math.max(1, ...hours.map(h => h.sales))
  const catRows = Array.from(cats.values()).sort((a, b) => b.sales - a.sales)
  const maxCat = Math.max(1, ...catRows.map(c => c.sales))
  const exp = expenseTotal.value
  const received = sum.value.received || 1
  return {
    goods: Math.round(goods * 100) / 100,
    other: Math.round(other * 100) / 100,
    qty: Math.round(qty * 100) / 100,
    avgPerDay: Math.round(sum.value.sales / dayCount * 100) / 100,
    qtyPerOrder: list.length ? Math.round(qty / list.length * 100) / 100 : 0,
    days: dayCount,
    lossCount,
    noCost,
    hours,
    maxHour,
    catRows,
    maxCat,
    netRate: Math.round(netProfit.value / received * 1000) / 10,
    grossRate: Math.round(sum.value.profit / received * 1000) / 10,
    /* 成本结构：实收 = 商品成本 + 其他成本 + 杂费 + 净利（四块占比） */
    mix: [
      { key: 'goods', name: '商品成本', value: Math.max(0, Math.round(goods * 100) / 100) },
      { key: 'other', name: '其他成本', value: Math.max(0, Math.round(other * 100) / 100) },
      { key: 'exp', name: '杂费', value: Math.max(0, exp) },
      { key: 'net', name: '净利', value: Math.max(0, netProfit.value) }
    ],
    mixTotal: Math.max(1, goods + other + Math.max(0, exp) + Math.max(0, netProfit.value))
  }
})
const voidCount = computed(() => {
  const sid = store.value ? store.value.id : ''
  const r = current.value
  return (state.collections.orders || []).filter(o => o.voided && o.at >= r.from && o.at < r.to && (!sid || o.storeId === sid)).length
})
/* 和上一段等长的时间比：看出是在涨还是在掉 */
const prev = computed(() => {
  const r = current.value
  if (!r.from) return null
  const len = Math.max(1, r.to - r.from)
  const list = filterOrders(orders.value, {
    from: r.from - len, to: r.from,
    storeId: store.value ? store.value.id : '',
    excludeBig: excludeBig.value
  })
  if (!list.length) return null
  return summarize(list, productById)
})
function delta (now, before) {
  if (!before) return null
  const d = (now - before) / Math.abs(before) * 100
  return { up: d >= 0, text: (d >= 0 ? '↑ ' : '↓ ') + Math.abs(d).toFixed(1) + '%' }
}
function mixPct (v) { return Math.max(1.5, Math.abs(v) / ana.value.mixTotal * 100) + '%' }

/* ---------- 收入日历：按月铺，每天一个格子 ---------- */
const calMonth = ref((() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime() })())
const calTitle = computed(() => {
  const d = new Date(calMonth.value)
  return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月'
})
function shiftMonth (n) {
  const d = new Date(calMonth.value)
  d.setMonth(d.getMonth() + n)
  d.setDate(1); d.setHours(0, 0, 0, 0)
  calMonth.value = d.getTime()
}
/** 这个月每天的收入：按订单 at 归日（只算本店、已排除大单口径一致） */
const calDays = computed(() => {
  const base = new Date(calMonth.value)
  const y = base.getFullYear()
  const mth = base.getMonth()
  const days = new Date(y, mth + 1, 0).getDate()
  const first = new Date(y, mth, 1).getTime()
  const last = new Date(y, mth, days, 23, 59, 59, 999).getTime()
  const byDay = {}
  /* 和上面的统计用同一套筛选（本店 + 排除大单），日历和卡片才对得上 */
  const monthOrders = filterOrders(orders.value, {
    from: first, to: last,
    storeId: store.value ? store.value.id : '',
    excludeBig: excludeBig.value
  })
  monthOrders.forEach(o => {
    const key = new Date(o.at).getDate()
    const cur = byDay[key] || { sales: 0, profit: 0, count: 0 }
    const st = orderStats(o, productById)
    cur.sales += st.received
    cur.profit += st.profit
    cur.count++
    byDay[key] = cur
  })
  const exp = expenseByDay(expenses.value, first, last)
  const cells = []
  const pad = new Date(y, mth, 1).getDay()   /* 0=周日 */
  for (let i = 0; i < pad; i++) cells.push({ key: 'pad' + i, empty: true })
  for (let d = 1; d <= days; d++) {
    const r = byDay[d] || { sales: 0, profit: 0, count: 0 }
    const key = y + '-' + String(mth + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0')
    cells.push({ key, day: d, sales: Math.round(r.sales * 100) / 100, profit: Math.round(r.profit * 100) / 100,
      count: r.count, expense: exp[key] || 0, net: Math.round((r.profit - (exp[key] || 0)) * 100) / 100 })
  }
  return cells
})
const calMax = computed(() => Math.max(1, ...calDays.value.filter(c => !c.empty).map(c => c.sales)))
function calLevel (c) {
  if (!c.sales) return 0
  const r = c.sales / calMax.value
  return r > 0.75 ? 3 : r > 0.4 ? 2 : 1
}
/** 日历格太小，金额压成 1.2k / 1.2万，完整数字点开看 */
function dayMoney (v) {
  if (!v) return ''
  if (v >= 1e4) return (v / 1e4).toFixed(1) + '万'
  if (v >= 1000) return (v / 1000).toFixed(1) + 'k'
  return String(Math.round(v))
}
function openDay (c) {
  if (c.empty) return
  const rows = [
    { label: '销售额', value: '¥' + m2(c.sales) },
    { label: '单数', value: String(c.count) + ' 笔' },
    { label: '客单价', value: '¥' + m2(c.count ? c.sales / c.count : 0) }
  ]
  if (showCost.value) {
    rows.push({ label: '毛利', value: '¥' + m2(c.profit) })
    rows.push({ label: '当天摊到的杂费', value: '¥' + m2(c.expense) })
    rows.push({ label: '净利', value: '¥' + m2(c.net) })
  }
  showNumbers(c.key + ' 这一天', rows)
}

/* ---------- 导出经营分析（表格） ---------- */
function exportAnalysis () {
  return withBusy('正在导出经营分析…', async () => { await exportAnalysisNow() })
}
/* ---------- 多维度报表（会员功能）----------
   和 CSV 用同一套口径，数据只算一遍（buildReportData），三个出口共用：
   · Excel：xlsx 10 张表，看板 + 明细，图表在 Excel/WPS 里框一下就能插（最后一张写了步骤）
   · PDF  ：Canvas 画版式直接写成 .pdf 文件（report-pdf.js），点一下就下载，不用再走打印
   不再导出 HTML 文件。 */
function buildReportData () {
  const r = current.value
  const daily = new Map()
  scoped.value.forEach(o => {
    const day = new Date(o.at).toISOString().slice(0, 10)
    const cur = daily.get(day) || { sales: 0, received: 0, cost: 0, profit: 0, count: 0 }
    const st = orderStats(o, productById)
    cur.sales += st.sales
    cur.received += st.received
    cur.cost += st.cost
    cur.profit += st.profit
    cur.count++
    daily.set(day, cur)
  })
  const exp = expenseByDay(expenses.value, r.from, r.to)
  const dailyRows = Array.from(daily.keys()).sort().map(day => {
    const d = daily.get(day)
    const e = Number(exp[day]) || 0
    return {
      day,
      count: d.count,
      sales: d.sales,
      received: d.received,
      cost: d.cost,
      profit: d.profit,
      expense: e,
      net: d.profit - e
    }
  })
  const fmtDate = t => new Date(t).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
  const d = {
    shopName: store.value ? store.value.name : '我的小摊',
    rangeLabel: r.label,
    from: fmtDate(r.from),
    to: fmtDate(r.to),
    kpis: [
      { label: '销售额', value: '¥' + m2(sum.value.sales), raw: sum.value.sales, hint: '折后应收合计' },
      { label: '实收', value: '¥' + m2(sum.value.received), raw: sum.value.received, hint: '真正留下的钱' },
      { label: '成本', value: '¥' + m2(sum.value.cost), raw: sum.value.cost, hint: '商品成本 + 其他成本' },
      { label: '毛利', value: '¥' + m2(sum.value.profit), raw: sum.value.profit, hint: '毛利率 ' + ana.value.grossRate + '%' },
      { label: '分摊杂费', value: '¥' + m2(expenseTotal.value), raw: expenseTotal.value, hint: '摊位费 / 运费按天摊' },
      { label: '净利', value: '¥' + m2(netProfit.value), raw: netProfit.value, hint: '净利率 ' + ana.value.netRate + '%', tone: netProfit.value < 0 ? 'warn' : 'hi' },
      { label: '单数', value: String(sum.value.count), raw: sum.value.count, kind: 'int', hint: '客单价 ¥' + m2(sum.value.count ? sum.value.sales / sum.value.count : 0) },
      { label: '销售件数', value: String(ana.value.qty), raw: ana.value.qty, kind: 'int', hint: ana.value.days + ' 天有单 · 日均 ¥' + m2(ana.value.avgPerDay) },
      { label: '亏本单', value: String(ana.value.lossCount) + ' 笔', raw: ana.value.lossCount, kind: 'int', hint: ana.value.lossCount ? '毛利 < 0，建议回看当时折扣' : '这段时间没有亏本单', tone: ana.value.lossCount ? 'warn' : '' }
    ],
    daily: dailyRows,
    cats: ana.value.catRows.map(c => ({ name: c.name, value: c.sales })),
    hours: ana.value.hours.map(h => ({ label: h.label, value: h.sales, count: h.count })),
    products: topProducts(scoped.value, 9999).bySales.map(p => ({
      name: p.name || '未命名商品',
      sub: p.qty ? String(p.qty) + (p.unit || '') : '',
      value: p.sales,
      qty: p.qty,
      profit: p.profit
    })),
    methods: methodRows.value.map(m => ({ name: m.name, value: m.sales, count: m.count })),
    agents: agentRows.value.map(a => ({ name: a.name, role: (a.role && !String(a.name || '').includes(a.role)) ? a.role : '', value: a.received, count: a.count })),
    expenses: expenseRows.value.map(e => ({
      kind: kindName(e.kind),
      name: e.name || '',
      amount: e.amount,
      mode: e.mode === 'spread' ? '总额平摊' : e.mode === 'daily' ? '每天固定' : '一次性',
      period: e.mode === 'once'
        ? new Date(e.at || e.from).toLocaleDateString('zh-CN')
        : new Date(e.from).toLocaleDateString('zh-CN') + ' - ' + new Date(e.to).toLocaleDateString('zh-CN'),
      allocated: e.allocated
    })),
    build: APP_BUILD
  }
  return d
}

function reportFileName (ext) {
  const shop = (store.value ? store.value.name : 'shop').replace(/[\\/:*?"<>|]/g, '')
  return '83摊盈助手-经营分析-' + shop + '-' + new Date().toISOString().slice(0, 10) + '.' + ext
}

/* 【Excel】一张工作簿 9 个表：汇总、每日明细、商品、分类、时段、收款方式、杂费、代理、怎么插图表 */
async function exportReportXlsx () {
  /* 会员权限：Excel 是普通会员起，PDF 是高级会员起；普通用户仍可用 CSV */
  if (!canUse('reportXlsx')) {
    tip('多维度报表 Excel 是「' + needLevelName('reportXlsx') + '」权益，当前账号是「' + currentLevel().name + '」', 'error')
    return
  }
  let bytes
  try {
    bytes = buildAnalysisReportXlsx(buildReportData())
  } catch (e) {
    tip('生成 Excel 失败：' + (e && e.message ? e.message : e), 'error')
    return
  }
  const out = await saveExportBytes({
    name: reportFileName('xlsx'),
    bytes,
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  })
  if (!out.cloud && out.ok) tip('Excel 已导出：10 张表（看板 + 明细），图表在 Excel/WPS 里框数据插入（最后一张表写了步骤）')
  else if (!out.cloud && !out.ok) tip('这个浏览器不让下载，请在浏览器里打开本页', 'error')
  else if (out.cloud && out.ok) tip('Excel 已上传，点结果里的链接下载')
}

/* 【PDF】直接生成一个 .pdf 文件下载到本地。
   版式用 Canvas 画（report-pdf.js），中文交给系统字体渲染，不嵌字体、不引第三方库；
   每页整页 JPEG 写进 PDF。画布不可用时（极老的浏览器）才退回打印视图。 */
async function exportReportPdf () {
  if (!canUse('reportPdf')) {
    tip('多维度报表 PDF 是「' + needLevelName('reportPdf') + '」权益，当前账号是「' + currentLevel().name + '」', 'error')
    return
  }
  const data = buildReportData()
  let bytes = null
  try {
    const mod = await import('../core/report-pdf')
    bytes = await mod.buildReportPdfBytes(data)
  } catch (e) {
    console.warn('[report] PDF 生成失败，改走打印视图', e)
    return exportReportPdfByPrint(data)
  }
  const out = await saveExportBytes({
    name: reportFileName('pdf'),
    bytes,
    mime: 'application/pdf'
  })
  if (out.cloud && out.ok) tip('PDF 已上传，点结果里的链接下载')
  else if (!out.cloud && out.ok) tip('PDF 已保存到本地：' + reportFileName('pdf'))
  else tip('这个浏览器不让下载，请在浏览器里打开本页再导出', 'error')
}

/* 兜底：浏览器连 canvas 都用不了时，才回到打印视图 */
function exportReportPdfByPrint (data) {
  let html
  try {
    html = buildAnalysisReportHtml(data)
  } catch (e) {
    tip('生成打印视图失败：' + (e && e.message ? e.message : e), 'error')
    return
  }
  const w = window.open('', '_blank')
  if (!w) { tip('浏览器拦了新窗口，允许弹窗后再点一次', 'error'); return }
  try {
    w.document.open()
    w.document.write(html)
    w.document.close()
  } catch (e) {
    tip('打印视图打开失败：' + (e && e.message ? e.message : e), 'error')
    return
  }
  const fire = () => { try { w.focus(); w.print() } catch (e) {} }
  setTimeout(fire, 700)
  tip('已打开打印视图：打印目标选「存储为 PDF / 另存为 PDF」就是 PDF 文件', 'info')
}

/* 兼容旧调用：高级报表入口现在出 Excel */
async function exportPrettyReport () {
  return exportReportXlsx()
}

function exportPdf () {
  return withBusy('正在生成 PDF…', async () => { await exportReportPdf() })
}

async function exportAnalysisNow () {
  /* 【会员】开了「多维度报表」就出 Excel / PDF，否则还是原来的 CSV 八段 */
  if (state.settings.reportPro) return exportPrettyReport()
  const r = current.value
  const daily = new Map()
  scoped.value.forEach(o => {
    const day = new Date(o.at).toISOString().slice(0, 10)
    const cur = daily.get(day) || { sales: 0, received: 0, cost: 0, profit: 0, count: 0 }
    const st = orderStats(o, productById)
    cur.sales += st.sales
    cur.received += st.received
    cur.cost += st.cost
    cur.profit += st.profit
    cur.count++
    daily.set(day, cur)
  })
  const exp = expenseByDay(expenses.value, r.from, r.to)
  const rows = []
  /* 一、汇总：一张表一眼看完 */
  rows.push(['# 83摊盈助手 · 经营分析'])
  rows.push(['# 店铺', store.value ? store.value.name : ''])
  rows.push(['# 范围', r.label + '（' + new Date(r.from).toLocaleDateString() + ' - ' + new Date(r.to).toLocaleDateString() + '）'])
  rows.push(['# 口径', '净利 = 毛利 - 分摊杂费；杂费按天摊开（平摊/每天/一次性）'])
  rows.push([])
  rows.push(['一、汇总'])
  rows.push(['指标', '数值', '说明'])
  const dailyRows = Array.from(daily.keys()).sort().map(day => [day, daily.get(day)])
  rows.push(['销售额', m2(sum.value.sales), '折后应收合计'])
  rows.push(['实收', m2(sum.value.received), '真正留下的钱'])
  rows.push(['成本', m2(sum.value.cost), '商品成本 + 其他成本'])
  rows.push(['毛利', m2(sum.value.profit), '实收 - 成本'])
  rows.push(['分摊杂费', m2(expenseTotal.value), '摊位费/运费等按天摊到本段'])
  rows.push(['净利', m2(netProfit.value), '毛利 - 分摊杂费'])
  rows.push(['毛利率', (ana.value.grossRate) + '%', '毛利 / 实收'])
  rows.push(['净利率', (ana.value.netRate) + '%', '净利 / 实收'])
  rows.push(['单数', sum.value.count, ''])
  rows.push(['销售件数', ana.value.qty, '按商品明细数量累加'])
  rows.push(['成交商品款数', topProducts(scoped.value, 9999).bySales.length, '本段卖过的商品款数'])
  rows.push(['日均销售', m2(ana.value.avgPerDay), ana.value.days + ' 天有单'])
  rows.push(['客单价', m2(sum.value.count ? sum.value.sales / sum.value.count : 0), '销售额 / 单数'])
  rows.push(['单均件数', ana.value.qtyPerOrder, '件 / 单'])
  rows.push(['亏本单', ana.value.lossCount + ' 笔', '毛利 < 0'])
  rows.push([])

  /* 二、每日明细：对账用 */
  rows.push(['二、每日明细'])
  rows.push(['日期', '单数', '销售额', '实收', '成本', '毛利', '分摊杂费', '净利', '客单价'])
  dailyRows.forEach(([day, d]) => {
    const e = exp[day] || 0
    rows.push([day, d.count, m2(d.sales), m2(d.received), m2(d.cost), m2(d.profit), m2(e), m2(d.profit - e), m2(d.count ? d.sales / d.count : 0)])
  })
  rows.push(['合计', sum.value.count, m2(sum.value.sales), m2(sum.value.received), m2(sum.value.cost),
    m2(sum.value.profit), m2(expenseTotal.value), m2(netProfit.value),
    m2(sum.value.count ? sum.value.sales / sum.value.count : 0)])
  rows.push([])

  /* 三、分类构成：卖的是什么 */
  rows.push(['三、分类构成（按销售额）'])
  rows.push(['分类', '销售额', '占比'])
  ana.value.catRows.forEach(c => {
    rows.push([c.name, m2(c.sales), (sum.value.received ? (c.sales / sum.value.received * 100).toFixed(1) : '0.0') + '%'])
  })
  if (!ana.value.catRows.length) rows.push(['（这段时间没有分类数据）'])
  rows.push([])

  /* 四、时段：什么时候卖得动 */
  rows.push(['四、时段分布'])
  rows.push(['时段', '实收', '单数'])
  ana.value.hours.forEach(h => rows.push([h.label, m2(h.sales), h.count]))
  rows.push([])

  /* 五、商品排行：卖得最好的是哪些 */
  rows.push(['五、商品排行（按销售额，含原价口径）'])
  rows.push(['名次', '商品', '销量', '单位', '销售额', '单品毛利', '备注'])
  const rankRows = topProducts(scoped.value, 9999).bySales
  rankRows.forEach((p, i) => {
    rows.push([i + 1, p.name || '未命名商品', p.qty, p.unit || '', m2(p.sales), m2(p.profit),
      '单品毛利按原价算，未分摊整单折扣/抹零'])
  })
  if (!rankRows.length) rows.push(['（这段时间没有商品销售）'])
  rows.push([])

  /* 六、谁在卖：店主自卖与每个代理/共享店主的贡献 */
  rows.push(['六、销售贡献（谁在卖）'])
  rows.push(['身份', '角色', '成员码', '订单数', '实收', '占实收', '客单价'])
  const totalReceived = sum.value.received || 1
  agentRows.value.forEach(a => {
    rows.push([a.name, a.role, a.code || '', a.count, m2(a.received),
      (a.received / totalReceived * 100).toFixed(1) + '%',
      m2(a.count ? a.received / a.count : 0)])
  })
  if (!agentRows.value.length) rows.push(['（这段时间没有成交）'])
  rows.push([])

  /* 七、收款方式：钱是从哪个渠道进来的 */
  rows.push(['七、收款方式'])
  rows.push(['收款方式', '订单数', '实收', '占实收', '客单价'])
  methodRows.value.forEach(m => {
    rows.push([m.name, m.count, m2(m.sales),
      (m.sales / totalReceived * 100).toFixed(1) + '%',
      m2(m.count ? m.sales / m.count : 0)])
  })
  if (!methodRows.value.length) rows.push(['（这段时间没有收款记录）'])
  rows.push([])

  /* 八、杂费明细：这笔钱摊了多少 */
  rows.push(['八、杂费明细（本段分摊）'])
  rows.push(['类型', '名称', '原始金额', '计法', '起止', '本期分摊'])
  expenseRows.value.forEach(e => {
    rows.push([kindName(e.kind), e.name || '', m2(e.amount),
      e.mode === 'spread' ? '总额平摊' : e.mode === 'daily' ? '每天固定' : '一次性',
      e.mode === 'once' ? new Date(e.at || e.from).toLocaleDateString() : new Date(e.from).toLocaleDateString() + ' - ' + new Date(e.to).toLocaleDateString(),
      m2(e.allocated)])
  })
  if (!expenseRows.value.length) rows.push(['（本段没有摊到杂费）'])

  const csv = toCSV(rows)
  const name = '83摊盈助手-经营分析-' + (store.value ? store.value.name : 'shop') + '-' + new Date().toISOString().slice(0, 10) + '.csv'
  const out = await saveExportFile({ name, text: csv, mime: 'text/csv;charset=utf-8' })
  if (!out.cloud && out.ok) tip('经营分析已导出：汇总 / 每日 / 分类 / 时段 / 商品排行 / 谁在卖 / 收款方式 / 杂费')
  else if (!out.cloud && !out.ok) tip('这个浏览器不让下载，请在浏览器里打开本页', 'error')
  else if (out.cloud && out.ok) tip('经营分析已上传，点结果里的链接复制到浏览器下载')
}

function pct (v, max) {
  return Math.max(4, Math.round(Math.sqrt(Math.max(0, v)) / Math.sqrt(Math.max(1, max)) * 100)) + '%'
}
</script>

<template>
  <div class="page">
    <div class="topbar">
      <div>
        <div class="title">统计</div>
        <div class="sub">{{ current.label }} · {{ sum.count }} 笔</div>
      </div>
      <div class="spacer" />
      <span class="hint">排除大单</span>
      <var-switch v-model="excludeBig" :size="19" style="margin-left:6px" />
    </div>

    <div class="chips">
      <button v-for="r in ranges" :key="r.key" class="chip" :data-on="rangeKey === r.key" @click="setRange(r.key)">
        {{ r.label }}
      </button>
    </div>

    <div class="metrics-card tappable" style="margin-top:12px" @click="showFullNumbers">
      <div class="big">
        <span>销售额</span>
        <b class="tnum"><MoneyText :value="sum.sales" label="销售额" /></b>
      </div>
      <div class="fit-hint">点一下看完整数字</div>
      <div class="mini-row">
        <div><span>实收</span><b :title="money2(sum.received)">{{ moneyFit(sum.received) }}</b></div>
        <template v-if="showCost">
          <div><span>成本</span><b :title="money2(sum.cost)">{{ moneyFit(sum.cost) }}</b></div>
          <div><span>毛利</span><b :title="money2(sum.profit)" :style="{color: sum.profit < 0 ? 'var(--clay)' : 'var(--jade)'}">{{ moneyFit(sum.profit) }}</b></div>
        </template>
        <template v-else>
          <div><span>笔数</span><b>{{ sum.count }}</b></div>
          <div><span>客单价</span><b>{{ money2(sum.count ? sum.sales / sum.count : 0) }}</b></div>
        </template>
      </div>
      <div class="hint" style="margin-top:8px">
        <!-- 【金额计算】-毛利率：毛利率 = 毛利 ÷ 实收 × 100%（按实收算，不按销售额）
             eg: 毛利 17 元 ÷ 实收 24 元 × 100% = 70.8% -->
        <template v-if="showCost">毛利率 {{ sum.received ? (sum.profit / sum.received * 100).toFixed(1) : '0.0' }}% · </template>
        客单价 {{ money2(sum.count ? sum.sales / sum.count : 0) }}
        <template v-if="excludeBig"> · 已排除 {{ '大单' }}</template>
      </div>
    </div>

    <!-- 经营分析：不只看总额，还看涨跌、钱花在哪、什么时候卖得动、卖的是什么 -->
    <div class="sec-head">
      <h2>经营分析</h2><div class="line" />
      <template v-if="showCost">
        <button v-if="!state.settings.reportPro" class="chip" :disabled="!!nav.busy" @click="exportAnalysis">{{ nav.busy ? '处理中…' : '导出表格' }}</button>
        <template v-else>
          <button class="chip" :disabled="!!nav.busy" @click="exportAnalysis">{{ nav.busy ? '导出中…' : '导出 Excel' }}</button>
          <button class="chip" :disabled="!!nav.busy" @click="exportPdf">导出 PDF</button>
        </template>
      </template>
      <span v-else class="hint">代理视角只看销售额</span>
    </div>
    <div class="card ana-card">
      <div class="ana-cmp">
        <div>
          <span>销售额</span>
          <b class="tnum">{{ moneyFit(sum.sales) }}</b>
          <em v-if="prev && showCost" :class="{ down: !delta(sum.sales, prev.sales).up }">{{ delta(sum.sales, prev.sales).text }}</em>
          <em v-else class="flat">{{ prev ? '—' : '无上期' }}</em>
        </div>
        <div v-if="showCost">
          <span>毛利</span>
          <b class="tnum">{{ moneyFit(sum.profit) }}</b>
          <em v-if="prev" :class="{ down: !delta(sum.profit, prev.profit).up }">{{ delta(sum.profit, prev.profit).text }}</em>
          <em v-else class="flat">无上期</em>
        </div>
        <div>
          <span>单数</span>
          <b class="tnum">{{ sum.count }}</b>
          <em v-if="prev" :class="{ down: !delta(sum.count, prev.count).up }">{{ delta(sum.count, prev.count).text }}</em>
          <em v-else class="flat">无上期</em>
        </div>
      </div>

      <div class="ana-kpis">
        <div><span>日均销售</span><b class="tnum">{{ moneyFit(ana.avgPerDay) }}</b><small>{{ ana.days }} 天</small></div>
        <div><span>单均件数</span><b class="tnum">{{ ana.qtyPerOrder }}</b><small>件 / 单</small></div>
        <div v-if="showCost"><span>毛利率</span><b class="tnum">{{ ana.grossRate }}%</b><small>毛利 / 实收</small></div>
        <div v-if="showCost"><span>净利率</span><b class="tnum" :class="{ 'neg': ana.netRate < 0 }">{{ ana.netRate }}%</b><small>净利 / 实收</small></div>
        <div v-if="!showCost"><span>客单价</span><b class="tnum">{{ moneyFit(sum.count ? sum.sales / sum.count : 0) }}</b><small>销售额 / 单</small></div>
      </div>

      <!-- 钱去哪了：实收拆成 商品成本 / 其他成本 / 杂费 / 净利（代理端整块不出现） -->
      <div v-if="showCost" class="ana-block">
        <div class="ana-t"><b>钱去哪了</b><span>按实收拆分</span></div>
        <div class="mix-bar">
          <i v-for="m in ana.mix" :key="m.key" :class="m.key" :style="{ width: mixPct(m.value) }" />
        </div>
        <div class="mix-legend">
          <span v-for="m in ana.mix" :key="m.key"><i :class="m.key" />{{ m.name }} · {{ moneyFit(m.value) }}</span>
        </div>
      </div>

      <!-- 什么时候卖得动：4 小时一格 -->
      <div class="ana-block">
        <div class="ana-t"><b>什么时候卖得动</b><span>按进账时段</span></div>
        <div class="hourbars">
          <div v-for="h in ana.hours" :key="h.label" class="hb">
            <span class="hb-v">{{ h.sales ? moneyFit(h.sales) : '' }}</span>
            <div class="hb-bar" :style="{ height: Math.max(3, Math.round(Math.sqrt(h.sales) / Math.sqrt(ana.maxHour) * 100)) + '%' }" />
            <span class="hb-l">{{ h.label }}</span>
          </div>
        </div>
      </div>

      <!-- 卖的是什么：分类构成 -->
      <div class="ana-block">
        <div class="ana-t"><b>卖的是什么</b><span>按分类销售额 · 共 {{ ana.catRows.length }} 类</span></div>
        <div v-for="c in (catAll ? ana.catRows : ana.catRows.slice(0, 5))" :key="c.name" class="cat-row">
          <div class="cat-line"><b>{{ c.name }}</b><span class="tnum">{{ moneyFit(c.sales) }}</span></div>
          <div class="cat-track"><div class="cat-fill" :style="{ width: Math.max(4, Math.round(c.sales / ana.maxCat * 100)) + '%' }" /></div>
        </div>
        <div v-if="!ana.catRows.length" class="hint">这段时间还没有商品分类数据</div>
        <button v-if="ana.catRows.length > 5" class="more-row" @click="catAll = !catAll">
          {{ catAll ? '收起，只看前 5 类' : '展开全部 ' + ana.catRows.length + ' 个分类' }}
        </button>
      </div>

      <div class="ana-alert" v-if="showCost">
        <span v-if="ana.lossCount" class="bad">亏本单 {{ ana.lossCount }} 笔</span>
        <span v-if="voidCount" class="warn">已作废 {{ voidCount }} 笔</span>
        <span v-if="ana.noCost" class="warn">{{ ana.noCost }} 行没填成本，毛利偏高</span>
        <span v-if="!ana.lossCount && !voidCount && !ana.noCost" class="ok">这批单没有亏本、作废，成本也齐</span>
      </div>
    </div>

    <!-- 经营净利：毛利扣掉这段时间摊到的杂费，才是真赚多少 -->
    <div v-if="showCost" class="card net-card">
      <div class="net-top">
        <span>经营净利 · {{ current.label }}</span>
        <span v-if="showCost" class="hint">{{ state.settings.reportPro ? 'Excel 10 张表 / PDF 文件 →' : '经营分析可整表导出 →' }}</span>
      </div>
      <b class="net-big tnum" :style="{ color: netProfit < 0 ? 'var(--clay)' : 'var(--jade)' }">¥{{ money2(netProfit) }}</b>
      <div class="net-eq">
        毛利 <b>{{ money2(sum.profit) }}</b>
        <span class="op">−</span>
        分摊杂费 <b>{{ money2(expenseTotal) }}</b>
      </div>
      <div v-if="expenseRows.length" class="exp-list">
        <div v-for="e in expenseRows" :key="e.id" class="exp-item">
          <span>{{ e.name || kindName(e.kind) }}</span>
          <b class="tnum">¥{{ money2(e.allocated) }}</b>
        </div>
      </div>
      <div v-else class="hint" style="margin-top:6px">还没有杂费记录。去「我的 → 杂费与摊位费」记一笔，净利才是真数。</div>
    </div>

    <!-- 收入日历：按月看每天的进账，点开某天看当天账 -->
    <div class="sec-head"><h2>收入日历</h2><div class="line" /><span class="hint">点某天看当天账</span></div>
    <div class="card cal-card">
      <div class="cal-head">
        <button class="icon-btn" aria-label="上个月" @click="shiftMonth(-1)"><AppIcon name="chev" :size="16" style="transform:rotate(-90deg)" /></button>
        <b>{{ calTitle }}</b>
        <button class="icon-btn" aria-label="下个月" @click="shiftMonth(1)"><AppIcon name="chev" :size="16" style="transform:rotate(90deg)" /></button>
      </div>
      <div class="cal-week">
        <span v-for="w in ['日','一','二','三','四','五','六']" :key="w">{{ w }}</span>
      </div>
      <div class="cal-grid">
        <button
          v-for="c in calDays"
          :key="c.key"
          :class="['cal-cell', 'lv-' + calLevel(c)]"
          :disabled="c.empty"
          @click="openDay(c)"
        >
          <span class="cal-d">{{ c.day }}</span>
          <span v-if="!c.empty && c.sales" class="cal-v">{{ dayMoney(c.sales) }}</span>
        </button>
      </div>
      <div class="cal-legend">
        <span>颜色越深卖得越多</span>
        <i class="lv-1" /><i class="lv-2" /><i class="lv-3" />
      </div>
    </div>

    <div class="sec-head"><h2>近 7 天</h2><div class="line" /><span class="hint">按日销售额</span></div>
    <div class="card" style="padding:14px 12px">
      <div class="bars">
        <div v-for="b in series" :key="b.key" class="bar-col">
          <span class="bar-val">{{ b.value ? Math.round(b.value) : '' }}</span>
          <div class="bar" :style="{ height: pct(b.value, maxBar) }" />
          <span class="bar-label">{{ b.label }}</span>
        </div>
      </div>
    </div>

    <div class="sec-head"><h2>卖得最好</h2><div class="line" /><span class="hint">按销售额</span></div>
    <div class="card" style="padding:14px 12px">
      <div v-for="(p, i) in top.bySales" :key="p.productId + p.name" class="rank-row" :data-top="i < 3">
        <div class="rank-line">
          <span class="rank-no">{{ i + 1 }}</span>
          <b>{{ p.name }}</b>
          <MoneyText class="tnum" :value="p.sales" :label="p.name + '·销售额'" hint="毛利率按实收算" />
        </div>
        <div class="rank-track"><div class="rank-fill" :style="{ width: pct(p.sales, top.bySales[0].sales) }" /></div>
        <div class="hint">卖了 {{ fmtQty(p.qty, p.unit || '') }}<template v-if="showCost"> · 毛利 {{ money2(p.profit) }}</template></div>
      </div>
      <div v-if="!top.bySales.length" class="empty"><b>这段时间没卖出东西</b>换个范围，或者去开一单</div>
    </div>

    <div class="sec-head"><h2>谁在卖</h2><div class="line" /><span class="hint">{{ store ? store.name : '' }} · 本店代理 {{ myAgentCount }} 个</span></div>
    <div class="card">
      <div v-for="a in agentRows" :key="a.id" class="row">
        <span class="ico"><AppIcon name="user" :size="18" /></span>
        <span class="txt"><b>{{ a.name }}</b><span>{{ a.count }} 笔</span></span>
        <span class="right"><b><MoneyText :value="a.sales" :label="a.name + '·销售额'" /></b><span>{{ sum.received ? Math.round(a.sales / sum.received * 100) : 0 }}%</span></span>
      </div>
      <div v-if="!agentRows.length" class="empty">
        <b>{{ myAgentCount ? '这段时间没有代理的单' : '这家店还没有代理' }}</b>
        别家店的代理不会出现在这里
      </div>
      <div class="hint" style="padding:10px 0 4px;line-height:1.8">
        只统计本店自己的代理：{{ store ? store.name : '' }}。代理是按店铺分家的，别家店的代理混进来对不上账。
      </div>
    </div>

    <div class="sec-head"><h2>收款方式</h2><div class="line" /><span class="hint">按实收统计</span></div>
    <div class="card">
      <div v-for="m in methodRows" :key="m.id" class="row">
        <PayIcon class="pay-row-ico" :name="payIcon(m.id)" :size="30" />
        <span class="txt"><b>{{ m.name }}</b><span>{{ m.count }} 笔</span></span>
        <span class="right"><b>{{ money2(m.sales) }}</b><span>{{ sum.received ? Math.round(m.sales / sum.received * 100) : 0 }}%</span></span>
      </div>
      <div v-if="!methodRows.length" class="empty"><b>还没有收款记录</b></div>
    </div>

    <p v-if="showCost" class="hint" style="margin-top:18px;text-align:center;line-height:1.9">
      成本包含商品成本与其他成本；成本没填的商品会让毛利偏高，<br>回商品页补一下更准。
    </p>
  </div>
</template>

<style scoped>
.metrics-card { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 18px 16px 16px; }
.pay-row-ico { flex: 0 0 auto; }
.metrics-card .big > span { font-size: 11.5px; color: var(--mute); }
/* MoneyText 也是 <span>，不能被上面那条「小标签」样式降成 11.5px */
.metrics-card .big .money-text { font-size: inherit; line-height: 1.15; }
.metrics-card .big b {
  display: block; letter-spacing: -.5px;
  /* 【界面】-大金额自适应：7 位数以上自动缩字号，避免把右边的字数挤出去 */
  /* 销售额是这页的主角：手机上直接给到 40px，周围留白也跟着收一点 */
  font-size: clamp(24px, 9.6vw, 40px);
  overflow-wrap: anywhere; line-height: 1.12;
}
.mini-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 12px; }
.mini-row div { background: var(--paper); border-radius: 11px; padding: 9px 10px; min-width: 0; }
.mini-row span { display: block; font-size: 11px; color: var(--mute); }
/* 三块钱数很长时先缩字号，仍放不下再省略，绝不挤掉旁边的「毛利 / 客单价」 */
.mini-row b {
  display: block; font-family: var(--mono); margin-top: 2px;
  font-size: clamp(10px, 3.4vw, 14.5px);
  overflow-wrap: anywhere; line-height: 1.2;
}
.bars { display: flex; align-items: flex-end; gap: 8px; height: 150px; }
.bar-col { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; }
.bar { width: 100%; background: var(--jade); border-radius: 5px 5px 0 0; min-height: 3px; transition: height .3s; }
.bar-val { font-size: 10px; color: var(--mute); font-family: var(--mono); margin-bottom: 3px; }
.bar-label { font-size: 11px; color: var(--mute); margin-top: 5px; }
.rank-row { padding: 10px 0 9px; border-bottom: 1px solid var(--line); }
.rank-row:first-child { padding-top: 2px; }
.rank-row:last-child { border-bottom: 0; padding-bottom: 2px; }
.rank-line { display: flex; align-items: baseline; gap: 8px; }
.rank-no {
  flex: 0 0 18px; height: 18px; border-radius: 6px; background: var(--paper-2, #E6EAE3);
  color: var(--mute); font-size: 10px; font-weight: 700; font-family: var(--mono);
  display: inline-flex; align-items: center; justify-content: center; align-self: center;
}
.rank-row[data-top='true'] .rank-no { background: var(--jade-soft); color: var(--jade); }
.rank-line b { flex: 1; min-width: 0; font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rank-line .tnum { font-family: var(--mono); font-size: 13px; flex: 0 0 auto; }
.rank-track { height: 5px; background: var(--paper-2, #E6EAE3); border-radius: 3px; margin: 6px 0 4px; overflow: hidden; }
.rank-fill { height: 100%; background: var(--jade); border-radius: 3px; }
</style>
