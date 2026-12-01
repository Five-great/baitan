/**
 * 多维度经营分析报表（HTML · 旧版入口，保留兼容）
 * --------------------------------------------------------------------------
 * 为什么是 HTML 而不是 xlsx：不想为了几张图再引一个几 MB 的 Excel 库，
 * 也不想让用户装 Office 才能看。HTML 报表在这三件事上都更省事：
 *   1) 图表用内联 SVG 现画，不依赖任何外部资源，微信里发出去双击就能看；
 *   2) 手机上直接看，电脑上浏览器打开，Cmd/Ctrl+P 就能存成 PDF；
 *   3) 数据与排版都在一个文件里，发给会计、存档、打印都不掉样。
 *
 * 图表按数据形状选：
 *   每日趋势（多天）→ 柱（销售额）+ 折线（净利）组合图
 *   分类构成（占比）→ 环形图，最多 6 块 + 其他
 *   时段分布（周期性）→ 柱状图
 *   商品排行（对比）→ 横向条形图
 *   收款方式 / 销售贡献 → 横向进度条 + 占比
 * 数据为空时给一句人话占位，不画空图。
 */

const C = {
  jade: '#03B8A6',
  jadeDeep: '#0A7F74',
  ink: '#0B2D27',
  inkSoft: '#3A4F49',
  muted: '#7C8F89',
  line: '#E4E8E2',
  paper: '#F8F5E9',
  card: '#FFFFFF',
  yellow: '#E8C400',
  clay: '#C2703C',
  amber: '#B07B18'
}

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

const num = (v, digits = 2) => {
  const n = Number(v) || 0
  return n.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}
const money = (v) => '¥' + num(v)
const pct = (v) => (Number(v) || 0).toFixed(1) + '%'

/* ---------------- 图表 ---------------- */

/** 柱 + 折线组合图：柱看销售额，折线看净利 */
function comboDailyChart (daily) {
  if (!daily.length) return emptyChart('这段时间没有成交，画不出趋势')
  const W = 880; const H = 260
  const padL = 52; const padR = 16; const padT = 14; const padB = 34
  const iw = W - padL - padR
  const ih = H - padT - padB
  const maxV = niceMax(Math.max(...daily.map(d => Math.max(d.sales, d.net, 0)), 1))
  const step = iw / daily.length
  const bw = Math.max(3, Math.min(26, step * 0.52))
  const x = i => padL + step * i + step / 2
  const y = v => padT + ih - (Math.max(0, v) / maxV) * ih

  /* 4 条横向参考线 + 刻度 */
  let grid = ''
  for (let g = 0; g <= 4; g++) {
    const gy = padT + (ih / 4) * g
    const val = maxV * (1 - g / 4)
    grid += `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}" stroke="${C.line}" stroke-width="1"/>`
    grid += `<text x="${padL - 8}" y="${(gy + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="${C.muted}">${shortMoney(val)}</text>`
  }

  const bars = daily.map((d, i) => {
    const bh = Math.max(1, (Math.max(0, d.sales) / maxV) * ih)
    return `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${(padT + ih - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${C.jade}" opacity=".82"/>`
  }).join('')

  const linePts = daily.map((d, i) => `${x(i).toFixed(1)},${y(d.net).toFixed(1)}`).join(' ')
  const dots = daily.map((d, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(d.net).toFixed(1)}" r="2.6" fill="${C.ink}" opacity=".75"/>`).join('')

  /* x 轴标签：天多就抽稀，避免糊成一片 */
  const every = Math.max(1, Math.ceil(daily.length / 9))
  const labels = daily.map((d, i) => (i % every === 0 || i === daily.length - 1)
    ? `<text x="${x(i).toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="10" fill="${C.muted}">${esc(shortDay(d.day))}</text>`
    : '').join('')

  return `<div class="chart">
    <div class="chart-legend"><span class="lg"><i style="background:${C.jade}"></i>销售额</span><span class="lg"><i class="ln" style="background:${C.ink}"></i>净利</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="每日销售额与净利">
      ${grid}${bars}
      <polyline points="${linePts}" fill="none" stroke="${C.ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" opacity=".78"/>
      ${dots}${labels}
    </svg>
  </div>`
}

/** 环形图：看构成占比 */
function donut (items, { size = 210, title = '' } = {}) {
  const list = (items || []).filter(i => Number(i.value) > 0)
  if (!list.length) return emptyChart('这段时间没有分类数据')
  const total = list.reduce((s, i) => s + Number(i.value), 0) || 1
  const colors = [C.jade, C.yellow, C.clay, C.amber, '#5C8C7F', '#9BB3AC']
  const r = 62; const cx = size / 2; const cy = size / 2
  const circ = 2 * Math.PI * r
  let offset = 0
  const arcs = list.map((it, i) => {
    const frac = Number(it.value) / total
    const dash = circ * frac
    const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none"
      stroke="${colors[i % colors.length]}" stroke-width="22"
      stroke-dasharray="${(dash - 2).toFixed(2)} ${(circ - dash + 2).toFixed(2)}"
      stroke-dashoffset="${(-offset).toFixed(2)}"
      transform="rotate(-90 ${cx} ${cy})" stroke-linecap="butt"/>`
    offset += dash
    return seg
  }).join('')
  const legend = list.map((it, i) => `<li><i style="background:${colors[i % colors.length]}"></i><span class="ln-name">${esc(it.name)}</span><b>${pct(Number(it.value) / total * 100)}</b><em>${money(it.value)}</em></li>`).join('')
  return `<div class="donut-wrap">
    <svg viewBox="0 0 ${size} ${size}" class="donut" role="img" aria-label="${esc(title || '构成占比')}">
      ${arcs}
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="11" fill="${C.muted}">合计</text>
      <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="14" font-weight="700" fill="${C.ink}">${shortMoney(total)}</text>
    </svg>
    <ul class="donut-legend">${legend}</ul>
  </div>`
}

/** 柱状图：时段分布这类固定刻度 */
function barChart (items, { unit = '¥', color = C.jade } = {}) {
  const list = (items || []).filter(i => i)
  if (!list.length) return emptyChart('没有数据')
  const W = 430; const H = 230
  const padL = 44; const padR = 10; const padT = 12; const padB = 30
  const iw = W - padL - padR; const ih = H - padT - padB
  const maxV = niceMax(Math.max(...list.map(i => Number(i.value) || 0), 1))
  const step = iw / list.length
  const bw = Math.max(3, Math.min(30, step * 0.6))
  let grid = ''
  for (let g = 0; g <= 2; g++) {
    const gy = padT + (ih / 2) * g
    grid += `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" stroke="${C.line}" stroke-width="1"/>`
    grid += `<text x="${padL - 6}" y="${gy + 4}" text-anchor="end" font-size="11" fill="${C.muted}">${shortMoney(maxV * (1 - g / 2))}</text>`
  }
  const bars = list.map((it, i) => {
    const v = Math.max(0, Number(it.value) || 0)
    const bh = (v / maxV) * ih
    const bx = padL + step * i + step / 2
    return `<rect x="${(bx - bw / 2).toFixed(1)}" y="${(padT + ih - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, bh).toFixed(1)}" rx="3" fill="${color}" opacity="${v ? '.85' : '.25'}"/>`
  }).join('')
  const every = Math.max(1, Math.ceil(list.length / 12))
  const labels = list.map((it, i) => (i % every === 0
    ? `<text x="${(padL + step * i + step / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="${C.muted}">${esc(it.label)}</text>`
    : '')).join('')
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="时段分布">${grid}${bars}${labels}</svg>
    <p class="chart-unit">单位：${unit}</p></div>`
}

/** 横向条形：排行 / 占比 */
function hbars (items, { max = 10, valueKey = 'value', labelKey = 'name', unitText = '' } = {}) {
  const list = (items || []).slice(0, max)
  if (!list.length) return emptyChart('没有数据')
  const maxV = Math.max(...list.map(i => Number(i[valueKey]) || 0), 1)
  return `<ul class="hbars">${list.map((it, i) => {
    const v = Number(it[valueKey]) || 0
    const w = Math.max(2, (v / maxV) * 100)
    return `<li>
      <span class="hb-rank">${i + 1}</span>
      <span class="hb-name">${esc(it[labelKey])}${it.sub ? `<em>${esc(it.sub)}</em>` : ''}</span>
      <span class="hb-track"><i style="width:${w.toFixed(1)}%"></i></span>
      <b class="hb-val">${unitText === '%' ? pct(v) : money(v)}</b>
    </li>`
  }).join('')}</ul>`
}

function emptyChart (text) {
  return `<div class="chart-empty">${esc(text)}</div>`
}
function shortMoney (v) {
  const n = Number(v) || 0
  const a = Math.abs(n)
  if (a >= 10000) return (n / 10000).toFixed(a >= 100000 ? 0 : 1) + '万'
  if (a >= 1000) return (n / 1000).toFixed(n % 1000 === 0 ? 0 : 1) + 'k'
  return String(Math.round(n))
}
/** 坐标轴上限取「好看的整数」：1 / 2 / 2.5 / 5 / 10 × 10^n，避免出现 798 这种刻度 */
function niceMax (v) {
  const n = Number(v) || 0
  if (n <= 0) return 1
  const exp = Math.pow(10, Math.floor(Math.log10(n)))
  const f = n / exp
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10
  return nice * exp
}
function shortDay (day) {
  const s = String(day || '')
  const m = s.match(/^\d{4}-(\d{2})-(\d{2})$/)
  return m ? Number(m[1]) + '/' + Number(m[2]) : s
}

/* ---------------- 报表 ---------------- */

/**
 * @param {object} d
 * @param {string} d.shopName  店铺名
 * @param {string} d.rangeLabel 区间说明（今日/本月/累计 等）
 * @param {string} d.from / d.to 起止时间文案
 * @param {object} d.kpis      [{label, value, hint, tone}]
 * @param {array}  d.daily     [{day, sales, received, cost, profit, expense, net, count}]
 * @param {array}  d.cats      [{name, value}]
 * @param {array}  d.hours     [{label, value, count}]
 * @param {array}  d.products  [{name, sub, value}]  value=销售额
 * @param {array}  d.methods   [{name, value, count}]
 * @param {array}  d.agents    [{name, role, value, count}]
 * @param {array}  d.expenses  [{kind, name, amount, mode, period, allocated}]
 * @param {string} d.build    版本号
 */
export function buildAnalysisReportHtml (d) {
  const kpis = d.kpis || []
  const daily = d.daily || []
  const cats = d.cats || []
  const hours = d.hours || []
  const products = d.products || []
  const methods = d.methods || []
  const agents = d.agents || []
  const expenses = d.expenses || []
  const generated = new Date()
  const stamp = generated.getFullYear() + '-' + pad(generated.getMonth() + 1) + '-' + pad(generated.getDate()) + ' '
    + pad(generated.getHours()) + ':' + pad(generated.getMinutes())

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${esc(d.shopName || '经营分析')} · 经营分析报表</title>
<style>
  :root{--jade:${C.jade};--jade-deep:${C.jadeDeep};--ink:${C.ink};--ink-soft:${C.inkSoft};--muted:${C.muted};--line:${C.line};--paper:${C.paper};--card:${C.card};--yellow:${C.yellow}}
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:var(--paper);color:var(--ink);
    font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
    -webkit-font-smoothing:antialiased}
  .wrap{max-width:940px;margin:0 auto;padding:30px 22px 60px}
  .hd{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding-bottom:18px;border-bottom:1px solid var(--line)}
  .hd h1{margin:0;font-size:24px;letter-spacing:-.02em}
  .hd .sub{margin-top:6px;font-size:12.5px;color:var(--muted);line-height:1.7}
  .hd .sub b{color:var(--ink-soft);font-weight:600}
  .badge{flex:none;padding:6px 11px;border-radius:999px;background:rgba(3,184,166,.1);color:var(--jade-deep);
    border:1px solid rgba(3,184,166,.24);font-size:11px;font-weight:700;white-space:nowrap}
  .kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:22px 0 6px}
  .kpi{padding:14px 15px;border-radius:16px;background:var(--card);border:1px solid var(--line)}
  .kpi .l{font-size:11.5px;color:var(--muted)}
  .kpi .v{margin-top:5px;font-size:22px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
  .kpi .h{margin-top:4px;font-size:10.5px;color:var(--muted)}
  .kpi.hi{background:linear-gradient(150deg,rgba(3,184,166,.12),var(--card) 76%);border-color:rgba(3,184,166,.24)}
  .kpi.hi .v{color:var(--jade-deep)}
  .kpi.warn .v{color:#B4432E}
  .sec{margin-top:26px;padding:20px 20px 16px;border-radius:18px;background:var(--card);border:1px solid var(--line)}
  .sec h2{margin:0 0 4px;font-size:15px;letter-spacing:-.01em}
  .sec .cap{margin:0 0 14px;font-size:11.5px;color:var(--muted);line-height:1.7}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:16px}
  .chart svg{display:block;width:100%;height:auto}
  .chart-legend{display:flex;gap:14px;margin-bottom:6px;font-size:11px;color:var(--muted)}
  .lg{display:inline-flex;align-items:center;gap:5px}
  .lg i{width:9px;height:9px;border-radius:3px;display:inline-block}
  .lg i.ln{height:2px;border-radius:2px}
  .chart-unit{margin:6px 0 0;font-size:10.5px;color:var(--muted);text-align:right}
  .chart-empty{padding:26px 12px;text-align:center;font-size:12px;color:var(--muted);
    border:1px dashed var(--line);border-radius:12px;background:rgba(11,45,39,.015)}
  .donut-wrap{display:flex;align-items:center;gap:16px;flex-wrap:wrap}
  .donut{width:190px;height:190px;flex:none}
  .donut-legend{flex:1;min-width:170px;margin:0;padding:0;list-style:none;display:grid;gap:7px}
  .donut-legend li{display:flex;align-items:center;gap:7px;font-size:11.5px;color:var(--ink-soft)}
  .donut-legend i{width:8px;height:8px;border-radius:2px;flex:none}
  .donut-legend .ln-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .donut-legend b{font-variant-numeric:tabular-nums}
  .donut-legend em{font-style:normal;color:var(--muted);font-size:10.5px;min-width:62px;text-align:right}
  .hbars{margin:0;padding:0;list-style:none;display:grid;gap:9px}
  .hbars li{display:flex;align-items:center;gap:9px;font-size:12px}
  .hb-rank{flex:none;width:18px;height:18px;border-radius:6px;display:grid;place-items:center;
    background:rgba(3,184,166,.1);color:var(--jade-deep);font-size:10px;font-weight:800}
  .hb-name{flex:none;width:180px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink-soft)}
  .hb-name em{font-style:normal;color:var(--muted);font-size:10.5px;margin-left:6px}
  .hb-track{flex:1;height:9px;border-radius:999px;background:rgba(11,45,39,.06);overflow:hidden;min-width:40px}
  .hb-track i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--jade),#8FE0D6)}
  .hb-val{flex:none;min-width:74px;text-align:right;font-variant-numeric:tabular-nums;color:var(--ink)}
  table{width:100%;border-collapse:collapse;font-size:11.5px}
  th,td{padding:7px 8px;text-align:right;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}
  th{font-weight:600;color:var(--muted);background:rgba(11,45,39,.02);white-space:nowrap}
  th:first-child,td:first-child{text-align:left}
  tbody tr:last-child td{border-bottom:0}
  tr.total td{font-weight:800;background:rgba(3,184,166,.05)}
  .tbl-scroll{overflow-x:auto}
  .foot{margin-top:26px;padding-top:14px;border-top:1px solid var(--line);font-size:11px;color:var(--muted);line-height:1.8}
  @media (max-width:720px){
    .kpis{grid-template-columns:repeat(2,1fr)}
    .kpis .kpi:last-child{grid-column:1/-1}
    .two{grid-template-columns:1fr}
    .hb-name{width:112px}
    .wrap{padding:20px 14px 40px}
    .hd{flex-direction:column}
    .donut{width:160px;height:160px}
  }
  @media print{
    html,body{background:#fff}
    .wrap{max-width:none;padding:0}
    .sec,.kpi{break-inside:avoid;box-shadow:none}
    .sec{margin-top:14px}
  }
</style>
</head>
<body>
<div class="wrap">
  <header class="hd">
    <div>
      <h1>${esc(d.shopName || '经营分析')} · 经营分析报表</h1>
      <div class="sub">
        <b>${esc(d.rangeLabel || '')}</b>　${esc(d.from || '')} — ${esc(d.to || '')}<br/>
        口径：净利 = 毛利 − 分摊杂费；杂费按天摊开（平摊 / 每天 / 一次性）· 生成于 ${stamp}
      </div>
    </div>
    <span class="badge">83 摊盈助手${d.build ? ' v' + esc(d.build) : ''}</span>
  </header>

  <section class="kpis">
    ${kpis.map(k => `<div class="kpi ${k.tone || ''}"><div class="l">${esc(k.label)}</div><div class="v">${esc(k.value)}</div>${k.hint ? `<div class="h">${esc(k.hint)}</div>` : ''}</div>`).join('')}
  </section>

  <section class="sec">
    <h2>每日走势</h2>
    <p class="cap">柱子是当天的销售额，折线是扣掉成本与分摊杂费后的净利；净利掉到 0 以下的那几天要回头看看是不是让价太多或杂费压得太重。</p>
    ${comboDailyChart(daily)}
  </section>

  <div class="two">
    <section class="sec">
      <h2>分类构成</h2>
      <p class="cap">按销售额占比，看钱主要从哪类货来。</p>
      ${donut(cats, { title: '分类销售额占比' })}
    </section>
    <section class="sec">
      <h2>时段分布</h2>
      <p class="cap">按时段看实收，找出真正的高峰，备货和排班心里有数。</p>
      ${barChart(hours)}
    </section>
  </div>

  <section class="sec">
    <h2>商品排行</h2>
    <p class="cap">按销售额前 10 名（含原价口径，未分摊整单折扣与抹零）。</p>
    ${hbars(products, { max: 10 })}
  </section>

  <div class="two">
    <section class="sec">
      <h2>收款方式</h2>
      <p class="cap">钱从哪个渠道进来。</p>
      ${hbars(methods.map(m => ({ name: m.name, value: m.value, sub: m.count ? m.count + ' 单' : '' })), { max: 6 })}
    </section>
    <section class="sec">
      <h2>销售贡献</h2>
      <p class="cap">店主自卖与代理 / 共享店主各贡献了多少实收。</p>
      ${hbars(agents.map(a => ({ name: a.name, value: a.value, sub: a.role || '' })), { max: 8 })}
    </section>
  </div>

  ${daily.length ? `<section class="sec">
    <h2>每日明细</h2>
    <p class="cap">对账用：一天一行，含当天分摊的杂费。</p>
    <div class="tbl-scroll"><table>
      <thead><tr><th>日期</th><th>单数</th><th>销售额</th><th>实收</th><th>成本</th><th>毛利</th><th>分摊杂费</th><th>净利</th><th>客单价</th></tr></thead>
      <tbody>
        ${daily.map(x => `<tr><td>${esc(x.day)}</td><td>${x.count || 0}</td><td>${num(x.sales)}</td><td>${num(x.received)}</td><td>${num(x.cost)}</td><td>${num(x.profit)}</td><td>${num(x.expense)}</td><td>${num(x.net)}</td><td>${num(x.count ? x.sales / x.count : 0)}</td></tr>`).join('')}
        <tr class="total"><td>合计</td><td>${daily.reduce((s, x) => s + (x.count || 0), 0)}</td><td>${num(daily.reduce((s, x) => s + x.sales, 0))}</td><td>${num(daily.reduce((s, x) => s + x.received, 0))}</td><td>${num(daily.reduce((s, x) => s + x.cost, 0))}</td><td>${num(daily.reduce((s, x) => s + x.profit, 0))}</td><td>${num(daily.reduce((s, x) => s + (x.expense || 0), 0))}</td><td>${num(daily.reduce((s, x) => s + (x.net || 0), 0))}</td><td></td></tr>
      </tbody>
    </table></div>
  </section>` : ''}

  ${products.length ? `<section class="sec">
    <h2>商品销售明细</h2>
    <p class="cap">卖得多的在前，方便看哪些货值得多进。</p>
    <div class="tbl-scroll"><table>
      <thead><tr><th>商品</th><th>销量</th><th>销售额</th><th>单品毛利</th></tr></thead>
      <tbody>${products.map(p => `<tr><td>${esc(p.name)}</td><td>${esc(p.qty || '')}</td><td>${num(p.value)}</td><td>${num(p.profit)}</td></tr>`).join('')}</tbody>
    </table></div>
  </section>` : ''}

  ${expenses.length ? `<section class="sec">
    <h2>杂费明细</h2>
    <p class="cap">本段摊到的摊位费、运费等。</p>
    <div class="tbl-scroll"><table>
      <thead><tr><th>类型</th><th>名称</th><th>原始金额</th><th>计法</th><th>起止</th><th>本期分摊</th></tr></thead>
      <tbody>${expenses.map(e => `<tr><td>${esc(e.kind)}</td><td>${esc(e.name)}</td><td>${num(e.amount)}</td><td>${esc(e.mode)}</td><td>${esc(e.period)}</td><td>${num(e.allocated)}</td></tr>`).join('')}</tbody>
    </table></div>
  </section>` : ''}

  <p class="foot">
    数据来源：本机账本（这台设备的 IndexedDB）· 报表由 83 摊盈助手生成，不含上传与第三方统计。<br/>
    想存档成 PDF：在浏览器里用「打印 → 另存为 PDF」，排版已按 A4 做过分页处理。
  </p>
</div>
</body>
</html>`
}

function pad (n) { return String(n).padStart(2, '0') }

export default buildAnalysisReportHtml
