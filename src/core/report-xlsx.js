/**
 * 多维度报表 → xlsx
 * --------------------------------------------------------------------------
 * 数据都从 StatsView 那边算好的同一份 d 里拿（和 PDF 报表同源，口径不会打架）。
 * 一版 10 张表，按「先看结论、再看明细」排：
 *   ① 看板：6 个 KPI 大数字 + 钱去哪了 + 亮点 + 提醒（打印/投屏都能直接看）
 *   ② 汇总指标：9 项指标带占比和说明
 *   ③ 每日明细：带星期、客单价，斑马纹，销售额一列带数据条
 *   ④ 商品排行：排名 / 占比 / 累计占比（帕累托）
 *   ⑤ 分类构成  ⑥ 时段分布  ⑦ 收款方式（都带占比条）
 *   ⑧ 分摊杂费  ⑨ 代理贡献
 *   ⑩ 使用说明：怎么在 Excel / WPS 里再插原生图表
 * 样式走 xlsx-lite 的 STYLE，青绿主色 + 米色底，和 App 里一个调子。
 */
import { buildXlsx, STYLE } from './xlsx-lite.js'

const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100
const pctNum = (v, base) => {
  const b = Number(base) || 0
  if (!b) return 0
  return Math.round((Number(v) || 0) / b * 1000) / 1000
}
const pct = (v, base) => {
  const b = Number(base) || 0
  if (!b) return '—'
  return (Math.round((Number(v) || 0) / b * 1000) / 10).toFixed(1) + '%'
}
/** 纯字符条：Excel 里不插图表也能一眼看出占比（WPS / 手机 Excel 都正常显示） */
function bar (v, base, len = 16) {
  const p = pctNum(v, base)
  if (!p) return '·'
  const n = Math.max(1, Math.round(p * len))
  return '█'.repeat(Math.min(len, n))
}
const money = (v) => '¥' + (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const weekday = (day) => {
  const t = new Date(String(day) + 'T00:00:00')
  return Number.isNaN(t.getTime()) ? '' : WEEK[t.getDay()]
}

/** KPI 卡上的 '¥1,234.50' / '12 笔' 转回数字（有 raw 就用 raw） */
function kpiNumber (k) {
  if (typeof k.raw === 'number') return k.raw
  const n = Number(String(k.value == null ? '' : k.value).replace(/[¥￥,\s笔件单]/g, ''))
  return Number.isFinite(n) ? n : 0
}

function headerRow (titles) {
  return titles.map(t => ({ v: t, s: STYLE.head }))
}

/** 明细表通用：隔行浅底，长表看着不串行 */
const barStyle = (i) => (i % 2 === 1 ? STYLE.zebraBar : STYLE.barText)
const zebra = (ri, kind) => {
  const odd = ri % 2 === 1
  if (!odd) return kind === 'money' ? STYLE.money : kind === 'int' ? STYLE.int : kind === 'center' ? STYLE.center : STYLE.text
  return kind === 'money' ? STYLE.zebraMoney : kind === 'int' ? STYLE.zebraInt : kind === 'center' ? STYLE.zebraCenter : STYLE.zebraText
}

export function buildAnalysisReportSheets (d) {
  const sheets = []
  const daily = (d.daily || []).slice().sort((a, b) => String(a.day).localeCompare(String(b.day)))
  const kpis = d.kpis || []
  const kpiOf = (label) => kpiNumber(kpis.find(k => k.label === label) || {})

  const salesTotal = daily.reduce((s, x) => s + (Number(x.sales) || 0), 0) || kpiOf('销售额')
  const received = daily.reduce((s, x) => s + (Number(x.received) || 0), 0) || kpiOf('实收')
  const cost = daily.reduce((s, x) => s + (Number(x.cost) || 0), 0) || kpiOf('成本')
  const profit = daily.reduce((s, x) => s + (Number(x.profit) || 0), 0) || kpiOf('毛利')
  const expense = daily.reduce((s, x) => s + (Number(x.expense) || 0), 0) || kpiOf('分摊杂费')
  const net = daily.reduce((s, x) => s + (Number(x.net) || 0), 0) || kpiOf('净利')
  const count = daily.reduce((s, x) => s + (Number(x.count) || 0), 0) || kpiOf('单数')
  const avgTicket = count ? salesTotal / count : 0
  const days = daily.filter(x => Number(x.count) > 0)
  const bestDay = days.slice().sort((a, b) => (b.sales || 0) - (a.sales || 0))[0]
  const hours = d.hours || []
  const bestHour = hours.slice().sort((a, b) => (b.value || 0) - (a.value || 0))[0]
  const products = d.products || []
  const bestProd = products.slice().sort((a, b) => (b.value || 0) - (a.value || 0))[0]
  const bestProfitProd = products.slice().sort((a, b) => (b.profit || 0) - (a.profit || 0))[0]
  const cats = d.cats || []
  const bestCat = cats.slice().sort((a, b) => (b.value || 0) - (a.value || 0))[0]
  const methods = d.methods || []
  const bestMethod = methods.slice().sort((a, b) => (b.value || 0) - (a.value || 0))[0]
  const lossCount = kpiOf('亏本单')
  const now = new Date()
  const stamp = now.toLocaleDateString('zh-CN') + ' ' + now.toTimeString().slice(0, 5)

  /* ① 看板 ------------------------------------------------------------- */
  const kpiCells = (item, style) => ({ v: item == null ? '' : item, s: style })

  const dash = []
  const dashH = {}
  const addDash = (cells, h) => { dash.push(cells); if (h) dashH[dash.length] = h }

  addDash([{ v: (d.shopName || '我的小摊') + ' · 多维度报表', s: STYLE.title, merge: 6 }], 36)
  addDash([{
    v: (d.rangeLabel || '') + '（' + (d.from || '') + ' 至 ' + (d.to || '') + '）· ' + days.length + ' 天有单 · 导出 ' + stamp,
    s: STYLE.note, merge: 6
  }], 24)
  addDash([])
  addDash([
    kpiCells('销售额', STYLE.kpiLabel), kpiCells('实收', STYLE.kpiLabel), kpiCells('毛利', STYLE.kpiLabel),
    kpiCells('净利', STYLE.kpiLabel), kpiCells('单数', STYLE.kpiLabel), kpiCells('客单价', STYLE.kpiLabel)
  ], 20)
  addDash([
    kpiCells(r2(salesTotal), STYLE.kpiMoney), kpiCells(r2(received), STYLE.kpiMoney), kpiCells(r2(profit), STYLE.kpiMoney),
    kpiCells(r2(net), STYLE.kpiMoney), kpiCells(count, STYLE.kpiInt), kpiCells(r2(avgTicket), STYLE.kpiMoney)
  ], 36)
  addDash([
    kpiCells('折后应收', STYLE.kpiLabel), kpiCells('真正到账', STYLE.kpiLabel), kpiCells('毛利率 ' + (salesTotal ? Math.round(profit / salesTotal * 1000) / 10 : 0) + '%', STYLE.kpiLabel),
    kpiCells(net < 0 ? '这段时间是亏的' : '净利率 ' + (salesTotal ? Math.round(net / salesTotal * 1000) / 10 : 0) + '%', STYLE.kpiLabel),
    kpiCells('日均 ' + (days.length ? Math.round(count / days.length * 10) / 10 : 0) + ' 单', STYLE.kpiLabel),
    kpiCells('每单平均', STYLE.kpiLabel)
  ], 18)
  addDash([])

  /* 一句话结论：先给忙的时候只扫一眼的人一句话，再往下才是拆解 */
  const sumLine = count
    ? '一句话：' + days.length + ' 天有单，共 ' + count + ' 单、卖出 ' + money(salesTotal) + '，净利 ' + money(net) + '（净利率 ' + pct(net, salesTotal) + '）' +
      (bestProd ? '；最走量的是「' + String(bestProd.name || '').slice(0, 12) + '」' : '') +
      (bestDay ? '，最好的一天 ' + String(bestDay.day).slice(5) + ' 卖了 ' + money(bestDay.sales) + '。' : '。')
    : '一句话：这段时间还没有订单，先确认统计范围和身份筛选（店主 / 代理看的口径不一样）。'
  addDash([{ v: sumLine, s: STYLE.noteWrap, merge: 6 }], 46)
  addDash([])

  addDash([{ v: '① 钱去哪了（以销售额为 100%）', s: STYLE.section, merge: 6 }], 24)
  addDash([{ v: '项目', s: STYLE.head }, { v: '金额', s: STYLE.head }, { v: '占销售额', s: STYLE.head }, { v: '条形（按销售额占比）', s: STYLE.head, merge: 3 }], 22)
  ;[
    ['销售额（折后应收）', salesTotal, 1],
    ['  其中 商品成本', cost, pctNum(cost, salesTotal)],
    ['  其中 分摊杂费', expense, pctNum(expense, salesTotal)],
    ['净利（真正赚到的）', net, pctNum(net, salesTotal)]
  ].forEach(([label, v, p], i) => {
    addDash([
      { v: label, s: i === 3 ? STYLE.sumText : STYLE.text },
      { v: r2(v), s: i === 3 ? STYLE.sumMoney : STYLE.money },
      { v: Math.round(p * 1000) / 10 + '%', s: STYLE.center },
      { v: bar(v, salesTotal, 46), s: STYLE.barText, merge: 3 },
      null, null
    ], 22)
  })

  addDash([])
  addDash([{ v: '② 这段时间的亮点', s: STYLE.section, merge: 6 }], 24)
  const hi = (label, val, hint) => ([
    { v: label, s: STYLE.kpiLabel }, { v: val, s: STYLE.kpiBold, merge: 2 }, null,
    { v: hint, s: STYLE.note, merge: 3 }
  ])
  addDash(hi('最好的一天', bestDay ? String(bestDay.day).slice(5) + ' · ' + money(bestDay.sales) : '—', bestDay ? weekday(bestDay.day) + ' 卖了 ' + (bestDay.count || 0) + ' 单' : '这段时间还没单'), 22)
  addDash(hi('最忙的时段', bestHour && bestHour.value ? bestHour.label + ' · ' + money(bestHour.value) : '—', bestHour && bestHour.value ? (bestHour.count || 0) + ' 单挤在这个点' : '还没形成高峰'), 22)
  addDash(hi('最走量的商品', bestProd ? String(bestProd.name || '').slice(0, 18) : '—', bestProd ? money(bestProd.value) + ' · ' + (bestProd.qty || 0) + ' 件' : '还没有商品数据'), 22)
  addDash(hi('最赚钱的商品', bestProfitProd ? String(bestProfitProd.name || '').slice(0, 18) : '—', bestProfitProd ? '毛利 ' + money(bestProfitProd.profit) : '还没有商品数据'), 22)
  addDash(hi('主力分类', bestCat ? String(bestCat.name || '').slice(0, 18) : '—', bestCat ? '占销售额 ' + pct(bestCat.value, salesTotal) : '还没有分类数据'), 22)
  addDash(hi('主力收款方式', bestMethod ? String(bestMethod.name || '').slice(0, 18) : '—', bestMethod ? pct(bestMethod.value, salesTotal) + ' 的流水走这里' : '还没有收款数据'), 22)

  /* 经营质量：六个小格，回答“摊子健不健康”，只摆比率和日均，不重复上面的金额 */
  addDash([])
  addDash([{ v: '③ 经营质量（不看金额，看效率）', s: STYLE.section, merge: 6 }], 24)
  const q = (label, val) => ([{ v: label, s: STYLE.kpiLabel }, { v: val, s: STYLE.kpiBold, merge: 1 }])
  addDash([
    ...q('日均销售', days.length ? money(salesTotal / days.length) : '—'),
    ...q('日均单数', days.length ? (Math.round(count / days.length * 10) / 10) + ' 单' : '—'),
    ...q('客单价', count ? money(avgTicket) : '—')
  ], 24)
  addDash([
    ...q('毛利率', salesTotal ? (Math.round(profit / salesTotal * 1000) / 10) + '%' : '—'),
    ...q('净利率', salesTotal ? (Math.round(net / salesTotal * 1000) / 10) + '%' : '—'),
    ...q('亏本单', lossCount ? lossCount + ' 笔' : '0 笔')
  ], 24)

  addDash([])
  addDash([{ v: '④ 要留意的地方', s: STYLE.section, merge: 6 }], 24)
  const warns = []
  if (!count) warns.push('这段时间没有订单，先确认统计范围和身份筛选（店主 / 代理看的口径不一样）。')
  if (net < 0) warns.push('净利是负数：毛利 ' + money(profit) + ' 顶不住分摊杂费 ' + money(expense) + '，摊费按天摊进每一天了。')
  if (lossCount > 0) warns.push('有 ' + lossCount + ' 笔亏本单（毛利 < 0），回看当时是不是折扣压太狠。')
  if (salesTotal > 0 && pctNum(expense, salesTotal) > 0.25) warns.push('杂费吃掉销售额的 ' + pct(expense, salesTotal) + '，超过四分之一，值得单独算一笔账。')
  if (bestMethod && pctNum(bestMethod.value, salesTotal) > 0.8) warns.push('八成以上流水只走「' + bestMethod.name + '」，可以备一个备用收款方式。')
  if (!warns.length) warns.push('整体挺稳：没有亏本单，杂费占比 ' + pct(expense, salesTotal) + '，继续保持。')
  warns.forEach(w => addDash([{ v: '· ' + w, s: STYLE.noteWarm, merge: 6 }], 22))

  addDash([])
  addDash([{ v: '口径说明：净利 = 毛利 - 分摊杂费；杂费按天摊开（总额平摊 / 每天固定 / 一次性）。金额单位：元；比率按销售额算。', s: STYLE.noteWrap, merge: 6 }], 26)
  addDash([{ v: '往下看：汇总指标 → 每日明细（可筛选、首行重复打印）→ 商品排行 → 分类 / 时段 / 收款 → 杂费 / 代理；最后一张写了怎么插原生图表。', s: STYLE.noteWrap, merge: 6 }], 26)
  addDash([{ v: '83摊盈助手 · 多维度报表 · 数据来自本机账本 · ' + stamp + ' · 不联网也能导出', s: STYLE.note, merge: 6 }], 20)

  sheets.push({
    name: '看板',
    cols: [22, 18, 18, 18, 16, 18],
    color: 'FF0B6B62',
    grid: false,
    fitHeight: 1,
    heights: dashH,
    rows: dash
  })

  /* ② 汇总指标 --------------------------------------------------------- */
  const sumRows = [
    [{ v: (d.shopName || '我的小摊') + ' · 汇总指标', s: STYLE.title, merge: 5 }],
    [{ v: '范围：' + (d.rangeLabel || '') + '（' + (d.from || '') + ' - ' + (d.to || '') + '）', s: STYLE.note, merge: 5 }],
    [],
    headerRow(['指标', '数值', '占销售额', '占比条', '说明'])
  ]
  kpis.forEach((k, i) => {
    const isMoney = /[¥￥]/.test(String(k.value || ''))
    const isInt = /笔$|件$/.test(String(k.value || '')) || k.kind === 'int'
    const num = kpiNumber(k)
    const isShare = ['销售额', '成本', '毛利', '分摊杂费', '净利', '实收'].includes(k.label)
    sumRows.push([
      { v: k.label, s: zebra(i, 'text') },
      { v: num, s: zebra(i, isMoney ? 'money' : isInt ? 'int' : 'text') },
      { v: isShare ? pct(num, salesTotal) : '—', s: zebra(i, 'center') },
      { v: isShare ? '　' + bar(num, salesTotal, 12) : '', s: barStyle(i) },
      { v: k.hint || '', s: zebra(i, 'text') }
    ])
  })
  sheets.push({ name: '汇总指标', cols: [14, 15, 12, 16, 36], freeze: 3, rowHeight: 22, color: 'FF7C8A83', rows: sumRows })

  /* ③ 每日明细 --------------------------------------------------------- */
  const dayRows = [headerRow(['日期', '星期', '日环比', '销售额', '实收', '成本', '毛利', '分摊杂费', '净利', '单数', '客单价', '每日走势'])]
  const maxDay = daily.reduce((m, x) => Math.max(m, Number(x.sales) || 0), 0)
  daily.forEach((x, i) => {
    const prev = i > 0 ? (Number(daily[i - 1].sales) || 0) : 0
    const chg = prev ? (Number(x.sales) || 0) / prev - 1 : null
    dayRows.push([
      { v: x.day, s: zebra(i, 'center') },
      { v: weekday(x.day), s: zebra(i, 'center') },
      { v: chg === null ? (i === 0 ? '首日' : '—') : (chg >= 0 ? '+' : '') + (Math.round(chg * 1000) / 10).toFixed(1) + '%', s: zebra(i, 'center') },
      { v: r2(x.sales), s: zebra(i, 'money') },
      { v: r2(x.received), s: zebra(i, 'money') },
      { v: r2(x.cost), s: zebra(i, 'money') },
      { v: r2(x.profit), s: zebra(i, 'money') },
      { v: r2(x.expense), s: zebra(i, 'money') },
      { v: r2(x.net), s: zebra(i, 'money') },
      { v: Number(x.count) || 0, s: zebra(i, 'int') },
      { v: r2(x.count ? x.sales / x.count : 0), s: zebra(i, 'money') },
      { v: '　' + bar(x.sales, maxDay, 11), s: barStyle(i) }
    ])
  })
  if (daily.length) {
    dayRows.push([
      { v: '合计', s: STYLE.sumText },
      { v: '', s: STYLE.sumText },
      { v: '', s: STYLE.sumText },
      { v: r2(salesTotal), s: STYLE.sumMoney },
      { v: r2(received), s: STYLE.sumMoney },
      { v: r2(cost), s: STYLE.sumMoney },
      { v: r2(profit), s: STYLE.sumMoney },
      { v: r2(expense), s: STYLE.sumMoney },
      { v: r2(net), s: STYLE.sumMoney },
      { v: count, s: STYLE.sumText },
      { v: r2(avgTicket), s: STYLE.sumMoney },
      { v: '', s: STYLE.sumText }
    ])
  }
  sheets.push({
    name: '每日明细',
    rowHeight: 22,
    cols: [12, 7, 9, 13, 13, 12, 12, 12, 12, 8, 11, 20],
    freeze: 1,
    color: 'FF03B8A6',
    filter: true,
    printTitles: 1,
    rows: dayRows
  })

  /* ④ 商品排行（按销售额，带帕累托累计） --------------------------------- */
  const prodSorted = products.slice().sort((a, b) => (b.value || 0) - (a.value || 0))
  const prodRows = [headerRow(['排名', '商品', '卖了多少', '件均价', '销售额', '占比', '占比条', '累计占比', '毛利', '毛利率'])]
  const prodMax = prodSorted.reduce((m, p) => Math.max(m, Number(p.value) || 0), 0)
  let acc = 0
  prodSorted.forEach((p, i) => {
    acc += Number(p.value) || 0
    prodRows.push([
      { v: i + 1, s: zebra(i, 'center') },
      { v: p.name || '未命名', s: zebra(i, 'text') },
      { v: p.sub || '', s: zebra(i, 'center') },
      { v: (Number(p.qty) || 0) ? r2((Number(p.value) || 0) / Number(p.qty)) : 0, s: zebra(i, 'money') },
      { v: r2(p.value), s: zebra(i, 'money') },
      { v: pct(p.value, salesTotal), s: zebra(i, 'center') },
      { v: '　' + bar(p.value, prodMax, 12), s: barStyle(i) },
      { v: pct(acc, salesTotal), s: zebra(i, 'center') },
      { v: r2(p.profit), s: zebra(i, 'money') },
      { v: pct(p.profit, p.value), s: zebra(i, 'center') }
    ])
  })
  const topN = Math.min(5, prodSorted.length)
  if (topN) {
    const topShare = prodSorted.slice(0, topN).reduce((s, p) => s + (Number(p.value) || 0), 0)
    prodRows.push([])
    prodRows.push([{ v: '前 ' + topN + ' 个商品卖了 ' + money(topShare) + '，占全部销售额的 ' + pct(topShare, salesTotal) + '（帕累托：盯住这几位就够了）', s: STYLE.noteWarm, merge: 10 }])
  }
  sheets.push({
    name: '商品排行',
    rowHeight: 22,
    cols: [7, 24, 9, 10, 13, 9, 18, 10, 12, 10],
    freeze: 1,
    color: 'FF0A7F74',
    filter: true,
    printTitles: 1,
    rows: prodRows
  })

  /* ⑤ 分类构成 --------------------------------------------------------- */
  const catSorted = cats.slice().sort((a, b) => (b.value || 0) - (a.value || 0))
  const catRows = [headerRow(['排名', '分类', '销售额', '占比', '占比条'])]
  catSorted.forEach((c, i) => {
    catRows.push([
      { v: i + 1, s: zebra(i, 'center') },
      { v: c.name || '未分类', s: zebra(i, 'text') },
      { v: r2(c.value), s: zebra(i, 'money') },
      { v: pct(c.value, salesTotal), s: zebra(i, 'center') },
      { v: '　' + bar(c.value, catSorted[0] ? catSorted[0].value : salesTotal, 14), s: barStyle(i) }
    ])
  })
  sheets.push({
    name: '分类构成',
    rowHeight: 22,
    cols: [7, 22, 13, 9, 22],
    freeze: 1,
    color: 'FF7FCFC4',
    filter: true,
    printTitles: 1,
    rows: catRows
  })

  /* ⑥ 时段分布 --------------------------------------------------------- */
  const hourRows = [headerRow(['时段', '单数', '实收', '占实收', '分布'])]
  hours.forEach((h, i) => {
    const peak = bestHour && h.label === bestHour.label && (h.value || 0) > 0
    hourRows.push([
      { v: h.label, s: peak ? STYLE.sumCenter : zebra(i, 'center') },
      { v: Number(h.count) || 0, s: peak ? STYLE.sumCenter : zebra(i, 'int') },
      { v: r2(h.value), s: peak ? STYLE.sumMoney : zebra(i, 'money') },
      { v: pct(h.value, received || salesTotal), s: peak ? STYLE.sumCenter : zebra(i, 'center') },
      { v: '　' + bar(h.value, hours.reduce((m, x) => Math.max(m, Number(x.value) || 0), 0), 12), s: peak ? STYLE.barPeak : barStyle(i) }
    ])
  })
  sheets.push({ name: '时段分布', cols: [10, 8, 16, 11, 22], freeze: 1, rowHeight: 22, color: 'FFE0B84C', filter: true, printTitles: 1, rows: hourRows })

  /* ⑦ 收款方式 --------------------------------------------------------- */
  const mSorted = methods.slice().sort((a, b) => (b.value || 0) - (a.value || 0))
  const methodRows = [headerRow(['收款方式', '单数', '笔均', '金额', '占比', '占比条'])]
  mSorted.forEach((m, i) => {
    methodRows.push([
      { v: m.name, s: zebra(i, 'text') },
      { v: Number(m.count) || 0, s: zebra(i, 'int') },
      { v: (Number(m.count) || 0) ? r2((Number(m.value) || 0) / Number(m.count)) : 0, s: zebra(i, 'money') },
      { v: r2(m.value), s: zebra(i, 'money') },
      { v: pct(m.value, received || salesTotal), s: zebra(i, 'center') },
      { v: '　' + bar(m.value, mSorted[0] ? mSorted[0].value : (received || salesTotal), 12), s: barStyle(i) }
    ])
  })
  if (mSorted.length) {
    methodRows.push([
      { v: '合计', s: STYLE.sumText },
      { v: mSorted.reduce((s, m) => s + (Number(m.count) || 0), 0), s: STYLE.sumCenter },
      { v: r2(avgTicket), s: STYLE.sumMoney },
      { v: r2(mSorted.reduce((s, m) => s + (Number(m.value) || 0), 0)), s: STYLE.sumMoney },
      { v: '100%', s: STYLE.sumCenter },
      { v: '', s: STYLE.sumText }
    ])
  }
  sheets.push({ name: '收款方式', cols: [16, 9, 12, 17, 11, 22], freeze: 1, rowHeight: 22, color: 'FF6FA8DC', filter: true, printTitles: 1, rows: methodRows })

  /* ⑧ 分摊杂费（有才出） ------------------------------------------------ */
  {
    const expRows = [headerRow(['类型', '名称', '金额', '方式', '期间', '本期分摊'])]
    ;(d.expenses || []).forEach((e, i) => {
      expRows.push([
        { v: e.kind || '', s: zebra(i, 'text') },
        { v: e.name || '', s: zebra(i, 'text') },
        { v: r2(e.amount), s: zebra(i, 'money') },
        { v: e.mode || '', s: zebra(i, 'center') },
        { v: e.period || '', s: zebra(i, 'center') },
        { v: r2(e.allocated), s: zebra(i, 'money') }
      ])
    })
    if (!(d.expenses || []).length) {
      expRows.push([{ v: '这段时间还没有杂费记录；摊位费、运费记进「我的 → 杂费与摊位费」，净利才是真数。', s: STYLE.noteWarm, merge: 6 }])
    } else expRows.push([
      { v: '合计', s: STYLE.sumText },
      { v: '', s: STYLE.sumText },
      { v: r2(d.expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0)), s: STYLE.sumMoney },
      { v: '', s: STYLE.sumText },
      { v: '', s: STYLE.sumText },
      { v: r2(expense), s: STYLE.sumMoney }
    ])
    sheets.push({ name: '分摊杂费', cols: [12, 22, 15, 12, 24, 14], freeze: 1, color: 'FFD9A06B', rows: expRows })
  }

  /* ⑨ 代理贡献（有才出） ------------------------------------------------ */
  {
    const agRows = [headerRow(['代理 / 角色', '身份', '单数', '实收', '占比', '占比条'])]
    const agents = (d.agents || []).slice().sort((a, b) => (b.value || 0) - (a.value || 0))
    agents.forEach((a, i) => {
      agRows.push([
        { v: a.name || '', s: zebra(i, 'text') },
        { v: a.role || '', s: zebra(i, 'center') },
        { v: Number(a.count) || 0, s: zebra(i, 'int') },
        { v: r2(a.value), s: zebra(i, 'money') },
        { v: pct(a.value, received || salesTotal), s: zebra(i, 'center') },
        { v: '　' + bar(a.value, agents[0] ? agents[0].value : (received || salesTotal), 12), s: barStyle(i) }
      ])
    })
    if (!agents.length) {
      agRows.push([{ v: '这家店这段时间没有代理出单；加了代理之后，这里按人拆单数和实收。', s: STYLE.noteWarm, merge: 6 }])
    }
    sheets.push({ name: '代理贡献', cols: [20, 12, 8, 15, 10, 22], freeze: 1, color: 'FFB08BC9', rows: agRows })
  }

  /* ⑩ 使用说明 --------------------------------------------------------- */
  sheets.push({
    name: '使用说明',
    cols: [8, 78],
    heights: { 1: 34, 4: 22, 5: 30, 6: 30, 7: 34, 8: 26, 10: 30, 11: 26, 12: 26 },
    color: 'FFAAB4AC',
    rows: [
      [{ v: '这份表怎么用', s: STYLE.title, merge: 2 }],
      [{ v: '数字都备好了，图要你框一下（单元格里塞的是字符条，原生图表更好看也更好改）', s: STYLE.note, merge: 2 }],
      [],
      headerRow(['步骤', '做法']),
      [{ v: '1', s: STYLE.center }, { v: '先看「看板」：6 个大数字 + 钱去哪了 + 亮点 / 提醒，手机上也读得清', s: STYLE.wrap }],
      [{ v: '2', s: STYLE.center }, { v: '打开「每日明细」，框住「日期 / 销售额 / 净利」三列（按住 Ctrl 选不连续列），插入 → 折线图；销售额用柱、净利用线。日环比列能直接看出哪天掉得厉害', s: STYLE.wrap }],
      [{ v: '3', s: STYLE.center }, { v: '「分类构成」「收款方式」「时段分布」框住名称 + 金额两列，插入 → 饼图或柱形图', s: STYLE.wrap }],
      [{ v: '4', s: STYLE.center }, { v: '「商品排行」看累计占比：到 70%~80% 那一行截断，前面的就是主力商品', s: STYLE.wrap }],
      [],
      [{ v: '小提示：先框数据再插图表，图表会跟着数据走；以后换月份只改数据，图不用重画。', s: STYLE.note, merge: 2 }],
      [{ v: '筛选：明细表的表头都带下拉箭头，点一下就能按日期、商品、分类挑着看；想还原点「清除筛选」。', s: STYLE.note, merge: 2 }],
      [{ v: '打印：看板一张 A4 横向刚好；明细表已经把首行设成「重复标题行」，翻到第二页表头还在，直接打印即可。', s: STYLE.note, merge: 2 }]
    ]
  })

  return sheets
}

/**
 * 直接出 xlsx 二进制
 * @param {object} d 同 PDF / HTML 报表的数据对象
 * @returns {Uint8Array}
 */
export function buildAnalysisReportXlsx (d) {
  return buildXlsx(buildAnalysisReportSheets(d))
}

export default buildAnalysisReportXlsx
