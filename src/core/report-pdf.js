/**
 * 多维度经营分析 · 真 PDF 导出
 * --------------------------------------------------------------------------
 * 为什么不用 jsPDF / html2canvas：
 *   · 这两个加起来 300KB 起，还要处理中文字体嵌入（一个中文字体 5MB 以上）；
 *   · 我们只需要「把已经算好的数画成几张 A4」，用 Canvas 直接画最省事：
 *     中文由系统字体渲染（不缺字），图表是自己画的矢量线条（落到 PDF 里是清晰图）。
 *
 * 做法：
 *   1) 每一页用 1240×1754 的画布（A4 比例）画版式，按 2 倍分辨率出图；
 *   2) canvas 转 JPEG，再用 60 行不到的 PDF 写入器把每页当作整页图片写进去；
 *   3) 返回 Uint8Array，交给 saveExportBytes 下载或云导出。
 * 好处：零依赖、离线可用、中文绝不出方块、文件不大（四页约 1~2MB）。
 *
 * 版式（v3.13.2 起）：
 *   封面抬头 + 本期数字 → 钱去哪了 → 亮点与提醒 → 每日走势｜分类构成 + 收款方式
 *   → 时段分布 → 商品排行 → 每日明细 → 代理业绩 / 杂费 → 结尾说明
 */

const C = {
  jade: '#03B8A6',
  jadeSoft: '#8EDCD2',
  jadeDeep: '#0A7F74',
  ink: '#0B2D27',
  inkSoft: '#3A4F49',
  muted: '#7C8F89',
  line: '#E4E8E2',
  paper: '#F8F5E9',
  card: '#FFFFFF',
  yellow: '#E8C400',
  clay: '#C2703C',
  claySoft: '#E8B79C',
  zebra: '#F6F8F5',
  track: '#EDF1EC'
}

const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Source Han Sans SC","Noto Sans CJK SC",system-ui,-apple-system,"Segoe UI",sans-serif'

/* A4 的逻辑尺寸：1240 × 1754（≈150dpi 下的 A4 像素），再乘 scale 出图 */
const PW = 1240
const PH = 1754
const SCALE = 2
const M = 64            /* 左右边距 */
const TOP = 64
const BOTTOM = 88
const INNER = PW - M * 2
const BODY_BOTTOM = PH - BOTTOM

const num = (v, d = 2) => (Number(v) || 0).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d })
const money = (v) => '¥' + num(v)
const pct = (v) => (Number(v) || 0).toFixed(1) + '%'
const shortDay = (s) => {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${Number(m[2])}/${Number(m[3])}` : String(s || '')
}
const shortMoney = (v) => {
  const n = Number(v) || 0
  const a = Math.abs(n)
  if (a >= 10000) return (n / 10000).toFixed(a >= 100000 ? 0 : 1) + '万'
  if (a >= 1000) return (n / 1000).toFixed(1) + 'k'
  return String(Math.round(n))
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
/* 件数可能带小数（整卷拆份按份算），整数就不带小数点，小数留一位 */
const qtyText = (v) => {
  const n = Number(v) || 0
  if (!n) return '-'
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

function roundRect (ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function text (ctx, str, x, y, { size = 18, weight = 400, color = C.ink, align = 'left', base = 'alphabetic' } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = base
  ctx.fillText(String(str == null ? '' : str), x, y)
}

/** 超宽就截断加省略号，保证长店名/长商品名不会画出界 */
function fitText (ctx, str, maxW, size, weight = 400) {
  ctx.font = `${weight} ${size}px ${FONT}`
  const s = String(str == null ? '' : str)
  if (ctx.measureText(s).width <= maxW) return s
  let cut = s
  while (cut.length > 1 && ctx.measureText(cut + '…').width > maxW) cut = cut.slice(0, -1)
  return cut + '…'
}

/** 白色卡片 + 极细描边，后面所有版块都用它兜住内容 */
function panel (ctx, x, y, w, h, { r = 18, fill = C.card, stroke = C.line } = {}) {
  ctx.fillStyle = fill
  roundRect(ctx, x, y, w, h, r)
  ctx.fill()
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = 1
    ctx.stroke()
  }
}

const MIX_COLORS = {
  cost: '#AFC0B8',
  expense: '#E9C976',
  net: '#03B8A6',
  lost: '#C2703C',
  other: '#D8DED8'
}
const DONUT_COLORS = ['#03B8A6', '#0A7F74', '#7FC9BE', '#E8C400', '#C2703C', '#A9B7AE', '#CFD8D2']

/* ---------------- 页面管理 ---------------- */

class Doc {
  constructor (meta) {
    this.meta = meta
    this.pages = []
    this.canvas = null
    this.ctx = null
    this.y = 0
    this.pageNo = 0
  }

  newPage () {
    const cv = document.createElement('canvas')
    cv.width = PW * SCALE
    cv.height = PH * SCALE
    const ctx = cv.getContext('2d')
    ctx.scale(SCALE, SCALE)
    /* 纸面底色：极浅米色，和宣传页同一套语言 */
    ctx.fillStyle = '#FDFCF7'
    ctx.fillRect(0, 0, PW, PH)
    this.canvas = cv
    this.ctx = ctx
    this.pageNo += 1
    this.pages.push(cv)
    this.y = TOP
    if (this.pageNo === 1) this.drawCoverHead()
    else this.drawSlimHead()
  }

  /** 第一页的抬头：深墨绿大色块，店名 + 期间 + 导出时间 + 三个关键数 */
  drawCoverHead () {
    const ctx = this.ctx
    const h = 214
    ctx.save()
    const g = ctx.createLinearGradient(M, this.y - 8, M + INNER, this.y + h)
    g.addColorStop(0, '#0B2D27')
    g.addColorStop(1, '#12463D')
    ctx.fillStyle = g
    roundRect(ctx, M, this.y - 8, INNER, h, 26)
    ctx.fill()
    /* 右上角淡金装饰弧线，避免整块死板 */
    ctx.save()
    ctx.globalAlpha = 0.16
    ctx.strokeStyle = C.yellow
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(M + INNER - 40, this.y + 20, 150, Math.PI * 0.15, Math.PI * 0.95)
    ctx.stroke()
    ctx.restore()
    ctx.restore()

    text(ctx, fitText(ctx, this.meta.shopName, INNER - 360, 34, 800), M + 36, this.y + 64, { size: 34, weight: 800, color: '#FFFFFF' })
    text(ctx, this.meta.rangeLabel + ' · ' + this.meta.from + ' - ' + this.meta.to, M + 36, this.y + 100, { size: 16.5, color: 'rgba(255,255,255,.72)' })
    text(ctx, '导出时间 ' + this.meta.exportedAt, M + 36, this.y + 124, { size: 13.5, color: 'rgba(255,255,255,.45)' })
    text(ctx, '83 摊盈助手', PW - M - 36, this.y + 58, { size: 20, weight: 800, color: C.yellow, align: 'right' })
    text(ctx, '多维度经营分析', PW - M - 36, this.y + 82, { size: 13.5, color: 'rgba(255,255,255,.6)', align: 'right' })

    /* 底部三个关键数：天数 / 单数 / 实收，用细竖线隔开 */
    const stats = [
      { k: '有成交的天数', v: String(this.meta.days) + ' 天' },
      { k: '成交单数', v: String(this.meta.orders) + ' 单' },
      { k: '实收合计', v: money(this.meta.received) }
    ]
    const sy = this.y + h - 74
    const colW = INNER / 3
    stats.forEach((s, i) => {
      const x = M + 36 + i * colW
      if (i > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,.16)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x - 18, sy - 2)
        ctx.lineTo(x - 18, sy + 46)
        ctx.stroke()
      }
      text(ctx, s.k, x, sy + 14, { size: 11.5, color: 'rgba(255,255,255,.5)' })
      text(ctx, fitText(ctx, s.v, colW - 40, 19, 800), x, sy + 42, { size: 19, weight: 800, color: '#FFFFFF' })
    })
    this.y += h + 30
  }

  /** 后续页的窄抬头 */
  drawSlimHead () {
    const ctx = this.ctx
    ctx.fillStyle = C.line
    ctx.fillRect(M, this.y + 6, INNER, 1)
    text(ctx, fitText(ctx, this.meta.shopName, 620, 16, 700), M, this.y - 12, { size: 16, weight: 700, color: C.inkSoft })
    text(ctx, '经营分析 · ' + this.meta.rangeLabel, PW - M, this.y - 12, { size: 14, color: C.muted, align: 'right' })
    this.y += 46
  }

  /** 空间不够就翻页；返回是否翻了 */
  ensure (h) {
    if (this.y + h <= BODY_BOTTOM) return false
    this.newPage()
    return true
  }

  sectionTitle (label, extra) {
    const ctx = this.ctx
    ctx.fillStyle = C.jade
    roundRect(ctx, M, this.y + 6, 6, 22, 3)
    ctx.fill()
    text(ctx, label, M + 18, this.y + 25, { size: 21, weight: 800 })
    if (extra) text(ctx, extra, PW - M, this.y + 24, { size: 13.5, color: C.muted, align: 'right' })
    this.y += 42
  }

  finish () {
    /* 页脚：页码 + 口径说明，每页都印 */
    this.pages.forEach((cv, i) => {
      const ctx = cv.getContext('2d')
      ctx.save()
      ctx.scale(SCALE, SCALE)
      ctx.fillStyle = C.line
      ctx.fillRect(M, PH - 62, INNER, 1)
      text(ctx, '83摊盈助手 · 净利 = 毛利 - 分摊杂费', M, PH - 38, { size: 11.5, color: C.muted })
      text(ctx, `${i + 1} / ${this.pages.length}`, PW - M, PH - 38, { size: 11.5, color: C.muted, align: 'right' })
      ctx.restore()
    })
  }
}

/* ---------------- 各个版块 ---------------- */

/** 九宫格关键数：左侧一条 4px 色条 + 标签 / 大数字 / 口径 */
function drawKpis (doc, kpis) {
  const ctx = doc.ctx
  const cols = 3
  const gap = 16
  const w = (INNER - gap * (cols - 1)) / cols
  const h = 118
  kpis.forEach((k, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    if (col === 0) doc.ensure(h + gap)
    const x = M + col * (w + gap)
    const y = doc.y + row * (h + gap)
    panel(ctx, x, y, w, h, {
      fill: k.tone === 'hi' ? '#EEF9F6' : C.card,
      stroke: k.tone === 'warn' ? '#EAD0C1' : (k.tone === 'hi' ? '#CBE9E2' : C.line)
    })
    const accent = k.tone === 'warn' ? C.clay : (k.tone === 'hi' ? C.jade : '#CBD8D2')
    ctx.fillStyle = accent
    roundRect(ctx, x + 16, y + 26, 4, 22, 2)
    ctx.fill()
    text(ctx, k.label, x + 28, y + 43, { size: 13.5, color: C.muted })
    text(ctx, fitText(ctx, k.value, w - 48, 28, 800), x + 18, y + 82, {
      size: 28,
      weight: 800,
      color: k.tone === 'warn' ? C.clay : C.ink
    })
    text(ctx, fitText(ctx, k.hint, w - 40, 12), x + 18, y + 103, { size: 12, color: C.muted })
  })
  doc.y += Math.ceil(kpis.length / cols) * (h + gap) + 8
}

/** 钱去哪了：一条按实收拆开的堆叠条 + 图例（成本 / 杂费 / 净利） */
function drawMix (doc, data) {
  const ctx = doc.ctx
  const h = 178
  doc.ensure(h + 40)
  doc.sectionTitle('钱去哪了', '按实收拆分 · 一段一段看')
  const y = doc.y
  const k = {}
  ;(data.kpis || []).forEach(item => { k[item.label] = item })
  const received = Number((k['实收'] || {}).raw) || 0
  const cost = Number((k['成本'] || {}).raw) || 0
  const expense = Number((k['分摊杂费'] || {}).raw) || 0
  const net = Number((k['净利'] || {}).raw) || 0
  const parts = [
    { key: 'cost', name: '商品成本', value: Math.max(0, cost) },
    { key: 'expense', name: '分摊杂费', value: Math.max(0, expense) },
    { key: 'net', name: '净利', value: Math.max(0, net) }
  ]
  const lost = net < 0 ? -net : 0
  if (lost) parts.push({ key: 'lost', name: '亏空', value: lost })
  const total = parts.reduce((s, p) => s + p.value, 0) || received || 1

  panel(ctx, M, y, INNER, h - 14)
  text(ctx, '实收 ' + money(received), M + 24, y + 36, { size: 15, weight: 700, color: C.inkSoft })
  text(ctx, parts.map(p => p.name + ' ' + pct(p.value / total * 100)).join('　·　'), PW - M - 24, y + 36, { size: 12, color: C.muted, align: 'right' })

  /* 堆叠条 */
  const bx = M + 24
  const by = y + 54
  const bw = INNER - 48
  const bh = 26
  let cx = bx
  ctx.save()
  roundRect(ctx, bx, by, bw, bh, 13)
  ctx.clip()
  parts.forEach(p => {
    const w = Math.max(0, (p.value / total) * bw)
    if (w <= 0) return
    ctx.fillStyle = MIX_COLORS[p.key] || C.jade
    ctx.fillRect(cx, by, Math.max(w, 2), bh)
    cx += w
  })
  ctx.restore()
  /* 图例 */
  let lx = bx
  const ly = by + 52
  parts.forEach(p => {
    ctx.fillStyle = MIX_COLORS[p.key] || C.jade
    roundRect(ctx, lx, ly - 10, 10, 10, 3)
    ctx.fill()
    const label = p.name + ' ' + money(p.value)
    text(ctx, label, lx + 16, ly, { size: 12.5, color: C.inkSoft })
    ctx.font = `400 12.5px ${FONT}`
    lx += 16 + ctx.measureText(label).width + 22
  })
  doc.y += h + 8
}

/** 亮点与提醒：四块「最好的一天 / 最旺时段 / 最赚商品 / 最赚分类」+ 提醒行 */
function drawHighlights (doc, data) {
  const ctx = doc.ctx
  const daily = (data.daily || []).slice().sort((a, b) => b.sales - a.sales)
  const hours = (data.hours || []).slice().sort((a, b) => b.value - a.value)
  const prods = (data.products || []).slice().sort((a, b) => (Number(b.profit) || 0) - (Number(a.profit) || 0))
  const cats = (data.cats || []).slice().sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0))
  const tiles = []
  if (daily.length && daily[0].sales > 0) {
    tiles.push({ k: '最好的一天', v: shortDay(daily[0].day), s: '销售额 ' + money(daily[0].sales) + ' · ' + daily[0].count + ' 单' })
  }
  if (hours.length && hours[0].value > 0) {
    tiles.push({ k: '最旺的时段', v: String(hours[0].label), s: '销售额 ' + money(hours[0].value) })
  }
  if (prods.length && Number(prods[0].profit) > 0) {
    tiles.push({ k: '最赚的商品', v: prods[0].name, s: '毛利 ' + money(prods[0].profit) })
  }
  if (cats.length && Number(cats[0].value) > 0) {
    tiles.push({ k: '最赚的分类', v: cats[0].name, s: '销售额 ' + money(cats[0].value) })
  }
  if (!tiles.length) return

  const alerts = []
  const k = {}
  ;(data.kpis || []).forEach(item => { k[item.label] = item })
  const lossCount = Number((k['亏本单'] || {}).raw) || 0
  const net = Number((k['净利'] || {}).raw) || 0
  const expense = Number((k['分摊杂费'] || {}).raw) || 0
  const grossHint = String((k['毛利'] || {}).hint || '')
  if (lossCount) alerts.push('有 ' + lossCount + ' 笔亏本单：回看当时的折扣或称重单价，别让卖得越多亏得越多。')
  if (net < 0) alerts.push('这段净利是负的：杂费 ' + money(expense) + ' 吃得比毛利多，先看摊位费 / 运费摊得对不对。')
  if (!net && !lossCount && grossHint) alerts.push(grossHint.replace('毛利率', '毛利率') + '，可以对照「钱去哪了」看成本占比。')

  const gap = 14
  const perRow = tiles.length >= 4 ? 2 : tiles.length
  const cols = perRow
  const rows = Math.ceil(tiles.length / cols)
  const w = (INNER - gap * (cols - 1)) / cols
  const h = 92
  doc.ensure(42 + rows * (h + gap) + (alerts.length ? alerts.length * 22 + 16 : 0))
  doc.sectionTitle('亮点与提醒', '一眼看这段经营长什么样')
  tiles.forEach((t, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    const x = M + col * (w + gap)
    const y = doc.y + row * (h + gap)
    panel(ctx, x, y, w, h, { fill: '#FBFCF9' })
    text(ctx, t.k, x + 18, y + 26, { size: 12, color: C.muted })
    text(ctx, fitText(ctx, t.v, w - 36, 19, 800), x + 18, y + 54, { size: 19, weight: 800, color: C.ink })
    text(ctx, fitText(ctx, t.s, w - 36, 12.5), x + 18, y + 76, { size: 12.5, color: C.inkSoft })
  })
  doc.y += rows * (h + gap)
  if (alerts.length) {
    alerts.forEach(a => {
      ctx.fillStyle = '#EFD9CB'
      roundRect(ctx, M + 2, doc.y - 8, 6, 6, 3)
      ctx.fill()
      text(ctx, fitText(ctx, a, INNER - 24, 12.5), M + 18, doc.y, { size: 12.5, color: C.clay })
      doc.y += 22
    })
    doc.y += 8
  }
}

/** 每日走势：渐变柱 + 净利折线 + 平均线 + 峰值标注 */
function drawDaily (doc, daily) {
  const h = 358
  doc.ensure(h + 40)
  doc.sectionTitle('每日走势', '柱：销售额　折线：净利　虚线：日均')
  const ctx = doc.ctx
  const x0 = M + 8
  const y0 = doc.y
  const w = INNER - 16
  const ch = 268
  if (!daily.length) {
    panel(ctx, x0, y0, w, ch - 40)
    text(ctx, '这段时间没有成交，画不出趋势', x0 + w / 2, y0 + (ch - 40) / 2, { size: 16, color: C.muted, align: 'center' })
    doc.y += ch + 10
    return
  }
  const padL = 62
  const padB = 30
  const iw = w - padL - 14
  const ih = ch - 24 - padB
  const maxV = Math.max(...daily.map(d => Math.max(d.sales, d.net, 0)), 1)
  const scaleMax = maxV * 1.18
  const n = daily.length
  const step = iw / n
  const bw = Math.max(3, Math.min(30, step * 0.5))
  const xOf = (i) => x0 + padL + step * i + step / 2
  const yOf = (v) => y0 + 14 + ih - (Math.max(0, v) / scaleMax) * ih
  const avg = daily.reduce((s, d) => s + d.sales, 0) / n
  const peak = daily.reduce((a, b) => (b.sales > a.sales ? b : a), daily[0])

  /* 网格 + 刻度 */
  for (let g = 0; g <= 4; g++) {
    const gy = y0 + 14 + (ih / 4) * g
    ctx.strokeStyle = C.line
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x0 + padL, gy)
    ctx.lineTo(x0 + w - 14, gy)
    ctx.stroke()
    text(ctx, shortMoney(scaleMax * (1 - g / 4)), x0 + padL - 10, gy + 4, { size: 11, color: C.muted, align: 'right' })
  }

  /* 柱：渐变，峰值深一点 */
  const grad = ctx.createLinearGradient(0, y0 + 14, 0, y0 + 14 + ih)
  grad.addColorStop(0, 'rgba(3,184,166,.95)')
  grad.addColorStop(1, 'rgba(3,184,166,.45)')
  daily.forEach((d, i) => {
    const bh = Math.max(2, (Math.max(0, d.sales) / scaleMax) * ih)
    ctx.fillStyle = d === peak ? C.jadeDeep : grad
    roundRect(ctx, xOf(i) - bw / 2, y0 + 14 + ih - bh, bw, bh, Math.min(4, bw / 2))
    ctx.fill()
  })

  /* 日均虚线 */
  if (avg > 0) {
    const ay = yOf(avg)
    ctx.save()
    ctx.setLineDash([6, 6])
    ctx.strokeStyle = 'rgba(11,45,39,.35)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(x0 + padL, ay)
    ctx.lineTo(x0 + w - 14, ay)
    ctx.stroke()
    ctx.restore()
    text(ctx, '日均 ' + shortMoney(avg), x0 + w - 18, ay - 7, { size: 10.5, color: C.muted, align: 'right' })
  }

  /* 净利折线 */
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 2
  ctx.beginPath()
  daily.forEach((d, i) => {
    const px = xOf(i)
    const py = Math.max(yOf(d.net), y0 + 14)
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  })
  ctx.stroke()
  daily.forEach((d, i) => {
    if (n > 18 && i % 2) return
    ctx.beginPath()
    ctx.fillStyle = '#FFFFFF'
    ctx.arc(xOf(i), Math.max(yOf(d.net), y0 + 14), 3, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = C.ink
    ctx.lineWidth = 1.5
    ctx.stroke()
  })

  /* 峰值标注 */
  const pi = daily.indexOf(peak)
  if (peak.sales > 0) {
    const px = xOf(pi)
    const py = Math.max(yOf(peak.sales) - 10, y0 + 24)
    text(ctx, shortMoney(peak.sales), px, py, { size: 11, weight: 700, color: C.jadeDeep, align: 'center' })
  }

  /* 横轴标签：天多就抽稀 */
  const every = Math.max(1, Math.ceil(n / 10))
  daily.forEach((d, i) => {
    if (i % every !== 0 && i !== n - 1) return
    text(ctx, shortDay(d.day), xOf(i), y0 + 14 + ih + 22, { size: 11, color: C.muted, align: 'center' })
  })
  doc.y += ch + 12
}

/** 分类构成：半宽面板里的圆角横条，带金额与占比 */
function drawCatBars (doc, cats, x, y, w) {
  const ctx = doc.ctx
  const list = (cats || []).slice(0, 7).filter(c => Number(c.value) > 0)
  const rowH = 40
  const innerH = 30 + Math.max(1, list.length) * rowH
  panel(ctx, x, y - 14, w, innerH + 18)
  text(ctx, '分类构成', x + 20, y + 14, { size: 15, weight: 800 })
  text(ctx, '按销售额', x + w - 20, y + 14, { size: 11.5, color: C.muted, align: 'right' })
  if (!list.length) {
    text(ctx, '这段时间没有分类数据', x + 20, y + 62, { size: 13, color: C.muted })
    return innerH + 18
  }
  const total = list.reduce((s, c) => s + (Number(c.value) || 0), 0) || 1
  const labelW = 108
  const valueW = 92
  const barW = w - 40 - labelW - valueW
  list.forEach((c, i) => {
    const ry = y + 44 + i * rowH
    text(ctx, fitText(ctx, c.name, labelW - 8, 13), x + 20, ry + 4, { size: 13, color: C.inkSoft })
    ctx.fillStyle = C.track
    roundRect(ctx, x + 20 + labelW, ry - 7, barW, 14, 7)
    ctx.fill()
    const wv = Math.max(4, (Number(c.value) / total) * barW)
    ctx.fillStyle = i === 0 ? C.jade : 'rgba(3,184,166,.55)'
    roundRect(ctx, x + 20 + labelW, ry - 7, wv, 14, 7)
    ctx.fill()
    text(ctx, money(c.value), x + w - 20, ry + 4, { size: 12, weight: 700, color: C.inkSoft, align: 'right' })
    text(ctx, pct((Number(c.value) / total) * 100), x + w - 20, ry + 19, { size: 10.5, color: C.muted, align: 'right' })
  })
  return innerH + 18
}

/** 收款方式：环形图 + 图例（笔数 / 实收） */
function drawDonut (doc, methods, x, y, w) {
  const ctx = doc.ctx
  const list = (methods || []).filter(m => Number(m.value) > 0).slice(0, 6)
  const h = 300
  panel(ctx, x, y - 14, w, h)
  text(ctx, '收款方式', x + 20, y + 14, { size: 15, weight: 800 })
  text(ctx, '笔数 / 实收', x + w - 20, y + 14, { size: 11.5, color: C.muted, align: 'right' })
  if (!list.length) {
    text(ctx, '这段时间没有收款记录', x + 20, y + 70, { size: 13, color: C.muted })
    return h
  }
  const total = list.reduce((s, m) => s + (Number(m.value) || 0), 0) || 1
  const cxc = x + 118
  const cyc = y + 158
  const rOut = 74
  const rIn = 46
  let a0 = -Math.PI / 2
  list.forEach((m, i) => {
    const span = (Number(m.value) / total) * Math.PI * 2
    ctx.beginPath()
    ctx.arc(cxc, cyc, rOut, a0, a0 + span)
    ctx.arc(cxc, cyc, rIn, a0 + span, a0, true)
    ctx.closePath()
    ctx.fillStyle = DONUT_COLORS[i % DONUT_COLORS.length]
    ctx.fill()
    a0 += span
  })
  text(ctx, shortMoney(total), cxc, cyc - 2, { size: 16, weight: 800, align: 'center' })
  text(ctx, '实收合计', cxc, cyc + 18, { size: 10.5, color: C.muted, align: 'center' })

  const lx = x + 230
  list.forEach((m, i) => {
    const ly = y + 66 + i * 34
    ctx.fillStyle = DONUT_COLORS[i % DONUT_COLORS.length]
    roundRect(ctx, lx, ly - 9, 10, 10, 3)
    ctx.fill()
    text(ctx, fitText(ctx, m.name, w - 250, 12.5), lx + 17, ly, { size: 12.5, color: C.inkSoft })
    text(ctx, money(m.value) + ' · ' + (m.count || 0) + ' 笔', x + w - 20, ly, { size: 12, color: C.ink, align: 'right' })
    text(ctx, pct((Number(m.value) / total) * 100), x + w - 20, ly + 14, { size: 10.5, color: C.muted, align: 'right' })
  })
  return h
}

/** 时段分布：柱子按热度上色，最高的那根描一下 */
function drawHours (doc, hours) {
  const list = (hours || []).slice(0, 24).filter(h => Number(h.value) > 0)
  const h = 300
  doc.ensure(h + 30)
  doc.sectionTitle('什么时候卖得动', '按进账时段 · 每格销售额')
  const ctx = doc.ctx
  if (!list.length) {
    text(ctx, '这段时间没有时段数据', M, doc.y + 24, { size: 15, color: C.muted })
    doc.y += 60
    return
  }
  const x0 = M
  const y0 = doc.y
  const w = INNER
  const ch = 224
  const padB = 26
  const ih = ch - padB
  const maxV = Math.max(...list.map(x => Number(x.value) || 0), 1)
  const n = list.length
  const step = w / n
  const bw = Math.max(4, Math.min(38, step * 0.56))
  const peakVal = maxV
  list.forEach((x, i) => {
    const bh = Math.max(2, (Number(x.value) / maxV) * ih)
    const bx = x0 + step * i + step / 2
    const ratio = Number(x.value) / maxV
    ctx.fillStyle = ratio === 1 ? C.jadeDeep : ratio > 0.72 ? C.jade : ratio > 0.4 ? 'rgba(3,184,166,.55)' : 'rgba(3,184,166,.33)'
    roundRect(ctx, bx - bw / 2, y0 + ih - bh, bw, bh, 4)
    ctx.fill()
    if (ratio === 1) {
      text(ctx, shortMoney(peakVal), bx, y0 + ih - bh - 8, { size: 10.5, weight: 700, color: C.jadeDeep, align: 'center' })
    }
    if (n <= 24) text(ctx, String(x.label), bx, y0 + ih + 18, { size: 10, color: C.muted, align: 'center' })
  })
  doc.y += ch + 24
}

function drawTable (doc, title, extra, headers, rows, widths) {
  const rowH = 38
  const headH = 38
  if (!rows.length) {
    doc.ensure(90)
    doc.sectionTitle(title, extra)
    text(doc.ctx, '这段时间没有数据', M, doc.y + 20, { size: 14, color: C.muted })
    doc.y += 60
    return
  }
  /* 别把表头孤零零留在页底：至少留 5 行的地方才在这页开表 */
  if (doc.y + headH + Math.min(rows.length, 5) * rowH > BODY_BOTTOM) doc.newPage()
  let i = 0
  const totalW = widths.reduce((a, b) => a + b, 0)
  const scale = INNER / totalW
  const cols = widths.map(w => w * scale)
  while (i < rows.length || i === 0) {
    const remain = BODY_BOTTOM - doc.y - 8
    const canRows = Math.max(1, Math.floor((remain - headH - 44) / rowH))
    const slice = rows.slice(i, i + canRows)
    doc.ensure(headH + rowH * Math.max(1, slice.length) + 44)
    const ctx = doc.ctx
    doc.sectionTitle(title, extra)
    /* 表头 */
    ctx.fillStyle = '#F1F4EF'
    roundRect(ctx, M, doc.y, INNER, headH, 10)
    ctx.fill()
    let x = M + 16
    headers.forEach((hd, ci) => {
      const right = ci > 0
      text(ctx, hd, right ? x + cols[ci] - 24 : x, doc.y + 25, {
        size: 13,
        weight: 700,
        color: C.inkSoft,
        align: right ? 'right' : 'left'
      })
      x += cols[ci]
    })
    doc.y += headH
    slice.forEach((r, ri) => {
      if (ri % 2 === 1) {
        ctx.fillStyle = C.zebra
        ctx.fillRect(M, doc.y, INNER, rowH)
      }
      let cx = M + 16
      r.forEach((cell, ci) => {
        const right = ci > 0
        const isMoney = /^[¥\d.,%-]+$/.test(String(cell))
        text(ctx, fitText(ctx, cell, cols[ci] - 32, 14), right ? cx + cols[ci] - 24 : cx, doc.y + 25, {
          size: 14,
          color: ci === 0 ? C.ink : (isMoney ? C.inkSoft : C.muted),
          weight: ci === 0 ? 600 : 400,
          align: right ? 'right' : 'left'
        })
        cx += cols[ci]
      })
      doc.y += rowH
    })
    doc.y += 26
    i += slice.length
    if (i < rows.length) doc.newPage()
    else break
  }
}

function drawFooterNote (doc, lines) {
  doc.ensure(30 + lines.length * 24)
  const ctx = doc.ctx
  ctx.fillStyle = '#F4F2E7'
  roundRect(ctx, M, doc.y, INNER, 22 + lines.length * 24, 14)
  ctx.fill()
  lines.forEach((l, i) => {
    text(ctx, l, M + 20, doc.y + 30 + i * 24, { size: 12.5, color: C.muted })
  })
  doc.y += 22 + lines.length * 24 + 14
}

/**
 * 结尾：优先「口径说明 + 品牌卡」；最后一页剩余空间不够时压成一条深色横条，
 * 绝不为了一张卡片单开一页（那样会出现整页空白）。
 */
function drawEnding (doc, meta, lines) {
  const ctx = doc.ctx
  const noteH = 22 + lines.length * 24
  const cardH = 150
  const remain = BODY_BOTTOM - doc.y

  if (remain >= noteH + cardH + 10) {
    drawFooterNote(doc, lines)
    drawEndCard(doc, meta)
    return
  }

  /* 空间紧张：先看能不能放下一条品牌横条（96 高） */
  if (BODY_BOTTOM - doc.y >= 96) {
    const h = 96
    ctx.save()
    const g = ctx.createLinearGradient(M, doc.y, M + INNER, doc.y + h)
    g.addColorStop(0, '#0B2D27')
    g.addColorStop(1, '#124038')
    ctx.fillStyle = g
    roundRect(ctx, M, doc.y, INNER, h, 16)
    ctx.fill()
    ctx.restore()
    text(ctx, '83 摊盈助手', M + 24, doc.y + 34, { size: 15, weight: 800, color: '#FFFFFF' })
    text(ctx, '净利 = 毛利 - 分摊杂费 · 报表按所选区间现算，数据留在你自己浏览器里', M + 24, doc.y + 60, { size: 11.5, color: 'rgba(255,255,255,.55)' })
    text(ctx, '导出 ' + meta.exportedAt, M + 24, doc.y + 80, { size: 10.5, color: 'rgba(255,255,255,.4)' })
    text(ctx, '83', PW - M - 24, doc.y + 74, { size: 38, weight: 800, color: 'rgba(232,196,0,.5)', align: 'right' })
    doc.y += h + 6
    return
  }

  /* 真的没地方了：另开一页，只放说明与品牌卡，内容仍完整 */
  doc.newPage()
  drawFooterNote(doc, lines)
  drawEndCard(doc, meta)
}

function drawEndCard (doc, meta) {
  const h = 150
  doc.ensure(h + 20)
  const ctx = doc.ctx
  ctx.save()
  const g = ctx.createLinearGradient(M, doc.y, M + INNER, doc.y + h)
  g.addColorStop(0, '#0B2D27')
  g.addColorStop(1, '#124038')
  ctx.fillStyle = g
  roundRect(ctx, M, doc.y, INNER, h, 20)
  ctx.fill()
  ctx.restore()
  text(ctx, '83 摊盈助手', M + 28, doc.y + 44, { size: 19, weight: 800, color: '#FFFFFF' })
  text(ctx, '卖一单记一单 · 账在你自己浏览器里', M + 28, doc.y + 70, { size: 12.5, color: 'rgba(255,255,255,.62)' })
  text(ctx, '本报表按你选的区间现算，不联网、不上传；导出时间 ' + meta.exportedAt, M + 28, doc.y + 96, { size: 11.5, color: 'rgba(255,255,255,.45)' })
  text(ctx, '83', PW - M - 28, doc.y + 96, { size: 46, weight: 800, color: 'rgba(232,196,0,.55)', align: 'right' })
  doc.y += h + 6
}

/* ---------------- 主流程 ---------------- */

export async function buildReportPdfBytes (data) {
  const now = new Date()
  const k = {}
  ;(data.kpis || []).forEach(item => { k[item.label] = item })
  const days = (data.daily || []).length
  const orders = Number((k['单数'] || {}).raw) || 0
  const received = Number((k['实收'] || {}).raw) || 0
  const doc = new Doc({
    shopName: data.shopName || '我的小摊',
    rangeLabel: data.rangeLabel || '',
    from: data.from || '',
    to: data.to || '',
    exportedAt: now.toLocaleString('zh-CN', { hour12: false }),
    days,
    orders,
    received
  })
  doc.newPage()

  doc.sectionTitle('本期数字', days ? '共 ' + days + ' 天 · ' + orders + ' 单' : '')
  drawKpis(doc, data.kpis || [])
  drawMix(doc, data)
  drawHighlights(doc, data)
  drawDaily(doc, data.daily || [])

  /* 分类 + 收款方式并排；时段整行放在下面 */
  const gap = 16
  const halfW = (INNER - gap) / 2
  const catH = 30 + Math.min(7, (data.cats || []).filter(c => Number(c.value) > 0).length || 1) * 40 + 18
  const rowH = Math.max(catH, 300)
  doc.ensure(rowH + 20)
  const rowY = doc.y
  drawCatBars(doc, data.cats, M, rowY, halfW)
  drawDonut(doc, data.methods, M + halfW + gap, rowY, halfW)
  doc.y = rowY + rowH + 18
  drawHours(doc, data.hours || [])

  const tops = (data.products || []).slice(0, 16)
  drawTable(
    doc,
    '商品排行',
    tops.length ? '前 ' + tops.length + ' 名 · 按销售额' : '',
    ['商品', '件数', '销售额', '毛利'],
    tops.map(p => [p.name, qtyText(p.qty), money(p.value), money(p.profit)]),
    [520, 180, 260, 260]
  )

  drawTable(
    doc,
    '每日明细',
    '按天 · 含当天分摊杂费',
    ['日期', '单数', '销售额', '分摊杂费', '净利'],
    (data.daily || []).map(d => [shortDay(d.day), String(d.count || 0), money(d.sales), money(d.expense), money(d.net)]),
    [220, 160, 300, 280, 280]
  )

  const agents = (data.agents || []).filter(a => Number(a.value) > 0)
  if (agents.length) {
    drawTable(
      doc,
      '代理业绩',
      '按实收',
      ['代理', '笔数', '实收'],
      agents.map(a => [a.name + (a.role ? '（' + a.role + '）' : ''), String(a.count || 0), money(a.value)]),
      [520, 200, 320]
    )
  }

  const exps = data.expenses || []
  if (exps.length) {
    drawTable(
      doc,
      '杂费明细',
      '按天摊开，计入净利',
      ['项目', '方式', '期间', '金额', '本段分摊'],
      exps.map(e => [e.name || e.kind, e.mode, e.period, money(e.amount), money(e.allocated)]),
      [300, 170, 380, 200, 220]
    )
  }

  drawEnding(doc, doc.meta, [
    '口径：销售额 = 折后应收合计；实收 = 真正收到的钱；毛利 = 实收 - 成本；净利 = 毛利 - 分摊杂费。',
    '杂费按天摊开：平摊 / 每天固定 / 一次性，分摊结果只影响本报表区间，不改原始流水。',
    '「每日明细」里的净利是当天毛利减当天分摊，跟首页今日小票口径一致。'
  ])
  doc.finish()

  return pagesToPdf(doc.pages)
}

/* ---------------- Canvas → PDF ---------------- */

function dataUrlToBytes (url) {
  const b64 = String(url).split(',')[1] || ''
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/**
 * 一个"只会写图片页"的 PDF 写入器：每页一张整页 JPEG。
 * PDF 的坐标单位是 pt，A4 = 595.28 × 841.89。
 */
function pagesToPdf (canvases) {
  const pageW = 595.28
  const pageH = 841.89
  const chunks = []
  let length = 0
  const push = (s) => {
    const b = typeof s === 'string' ? latin1(s) : s
    chunks.push(b)
    length += b.length
  }
  const offsets = []
  const obj = (n, body, stream) => {
    offsets[n] = length
    push(n + ' 0 obj\n')
    push(body)
    if (stream) {
      push('\nstream\n')
      push(stream)
      push('\nendstream')
    }
    push('\nendobj\n')
  }

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')

  const pageObjIds = []
  let nextId = 3
  const imgDatas = canvases.map(cv => dataUrlToBytes(cv.toDataURL('image/jpeg', 0.9)))
  canvases.forEach(() => {
    pageObjIds.push(nextId)
    nextId += 3   /* 每页三个对象：page / image / content */
  })
  /* 1 catalog，2 pages tree，之后每页三个对象：page / image / content */
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  obj(2, `<< /Type /Pages /Count ${canvases.length} /Kids [${pageObjIds.map(id => id + ' 0 R').join(' ')}] >>`)

  canvases.forEach((cv, i) => {
    const pageId = pageObjIds[i]
    const imgId = pageId + 1
    const stream = latin1(`q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`)
    obj(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${imgId + 1} 0 R >>`)
    obj(imgId, `<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgDatas[i].length} >>`, imgDatas[i])
    obj(imgId + 1, `<< /Length ${stream.length} >>`, stream)
  })

  const xrefStart = length
  let xref = 'xref\n0 ' + (nextId) + '\n0000000000 65535 f \n'
  for (let n = 1; n < nextId; n++) {
    const off = offsets[n] || 0
    xref += String(off).padStart(10, '0') + ' 00000 n \n'
  }
  push(xref)
  push(`trailer\n<< /Size ${nextId} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`)

  const out = new Uint8Array(length)
  let p = 0
  chunks.forEach(c => {
    out.set(c, p)
    p += c.length
  })
  return out
}

function latin1 (s) {
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xFF
  return out
}
