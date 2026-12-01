/**
 * 表格导入 / 导出（商品）
 * --------------------------------------------------------------------------
 * 单文件页面不能 fetch 本地文件，所以走 <input type=file> + FileReader/arrayBuffer。
 * xlsx 本质是 zip 包，浏览器里没法徒手解开，用 SheetJS（jsDelivr，备用 cdnjs）；
 * 解析库加载不到（断网）时退回只用 CSV —— CSV 解析是纯手写，零依赖。
 *
 * 这一层只负责「文件 ↔ 规整数组」：
 * 把表格洗成 {name, price, cost, other, unit, step, stock, cat, barcode, splitFrom, splitPer}
 * 真正写库、判重、建分类由 store 决定，方便以后换存储或换来源（比如飞书表格）。
 */

export const IMP_COLS = [
  '商品名称', '售价', '商品成本', '其他成本', '库存', '分类', '条形码', '追溯码', '单位', '步长',
  '低库存阈值', '商品描述', '图片链接', '分装来源', '每卷可拆'
]

const FIELDS = [
  { k: 'name', label: '名称', alias: ['商品名称', '名称', '品名', '商品', '货品'] },
  { k: 'price', label: '售价', alias: ['售价', '价格', '单价', '销售价', '零售价'] },
  { k: 'cost', label: '商品成本', alias: ['商品成本', '成本', '进价', '进货价'] },
  { k: 'other', label: '其他成本', alias: ['其他成本', '其他费用', '包装成本', '杂费'] },
  { k: 'stock', label: '库存', alias: ['库存', '库存数量', '剩余', '数量'] },
  { k: 'cat', label: '分类', alias: ['分类', '类目', '品类', '类别', '分类路径'] },
  /* 兼容「一级分类 / 二级分类」两列：很多 Excel 商品表是拆开写的，
     以前只认一个「分类」列，二级列会被丢掉，导入后全挂成一级。 */
  { k: 'cat1', label: '一级分类', alias: ['一级分类', '上级分类', '父分类', '大类', '一级类目', '分类1'] },
  { k: 'cat2', label: '二级分类', alias: ['二级分类', '下级分类', '子分类', '小类', '二级类目', '分类2'] },
  { k: 'barcode', label: '条形码', alias: ['条形码', '条码', '编码', 'sku', 'barcode'] },
  /* 追溯码：摊主在自己这套里记一个批次/来源编号，导到别的平台也能对上货是从哪来的 */
  { k: 'traceCode', label: '追溯码', alias: ['追溯码', '溯源码', '追溯编号', '批次号', '批次', 'tracecode', 'trace'] },
  { k: 'unit', label: '单位', alias: ['单位', '计量单位', 'unit'] },
  { k: 'step', label: '步长', alias: ['步长', '最小单位', '精度'] },
  { k: 'splitFrom', label: '分装来源', alias: ['分装来源', '来源商品', '整卷商品', '母商品', '父商品'] },
  { k: 'splitPer', label: '每卷可拆', alias: ['每卷可拆', '可拆份数', '每卷份数', '拆分份数'] },
  { k: 'lowStock', label: '低库存阈值', alias: ['低库存阈值', '低库存', '补货阈值', '库存预警', '预警数量', '安全库存'] },
  { k: 'desc', label: '商品描述', alias: ['商品描述', '描述', '商品说明', '备注'] },
  { k: 'img', label: '图片链接', alias: ['图片链接', '图片', '图片地址', 'img', 'image'] }
]

/** 去空格、去括号备注、去单位符号，方便「售价（元）」这种表头也能认 */
function hkey (s) {
  return String(s == null ? '' : s)
    .replace(/[\s\u3000]/g, '')
    .replace(/[（(\[【].*?[）)\]】]/g, '')
    .replace(/[:：*]/g, '')
    .toLowerCase()
}

/** 表头 → 字段下标。先精确匹配，再包含匹配，避免「其他成本」抢走「成本」列 */
export function detectMap (header = []) {
  const used = {}
  const out = {}
  const plan = FIELDS.map(f => ({ k: f.k, alias: f.alias.map(hkey) }))
  plan.forEach(f => {
    for (let i = 0; i < header.length; i++) {
      if (used[i]) continue
      const h = hkey(header[i])
      if (h && f.alias.indexOf(h) >= 0) { out[f.k] = i; used[i] = 1; return }
    }
  })
  plan.forEach(f => {
    if (out[f.k] != null) return
    for (let i = 0; i < header.length; i++) {
      if (used[i]) continue
      const h = hkey(header[i])
      if (!h) continue
      const al = f.alias.slice().sort((a, b) => b.length - a.length).find(a => h.indexOf(a) >= 0)
      if (al) { out[f.k] = i; used[i] = 1; return }
    }
  })
  return out
}

/** 找表头行：前 6 行里同时认出「名称 + 售价」的那一行 */
export function findHeader (raw) {
  if (!Array.isArray(raw)) return null
  for (let i = 0; i < Math.min(raw.length, 6); i++) {
    const map = detectMap(raw[i] || [])
    if (map.name != null && map.price != null) return { idx: i, map }
  }
  return null
}

/** 分类路径拆成「父 / 子」：支持 胶带/分装、胶带＞分装、胶带·分装、胶带｜分装 这些常见写法。
 *  只做两层（App 的分类结构就是两级），多段时取第一段做父、最后一段做子。
 *  `·` 是导出文件/中文分类里最常见的分隔符（xx·vvv），必须和 /、> 一样认。 */
export function splitCatPath (value) {
  const raw = String(value == null ? '' : value).trim()
  if (!raw) return { parent: '', leaf: '', path: '' }
  /* 分隔符优先级：有 `|`（含全角）时只按它拆，避免分类名本身带 `/`（如「散装/称重」）被拆坏；
     没有竖线时再认 `/`、`>`、`·`、反斜杠等。 */
  let parts
  if (/\s*[|｜]\s*/.test(raw)) parts = raw.split(/\s*[|｜]\s*/).filter(Boolean)
  else parts = raw.split(/\s*(?:\/|／|>|＞|›|→|\\|·|•|・|‧)\s*/).filter(Boolean)
  if (parts.length < 2) return { parent: '', leaf: raw, path: raw }
  return { parent: parts[0], leaf: parts[parts.length - 1], path: parts[0] + ' / ' + parts[parts.length - 1] }
}

/** 温和的数字解析："¥1,280.00" / "0.35kg" / "12" 都能读 */
function num (v) {
  if (v == null) return NaN
  const s = String(v).replace(/[¥￥$,\s]/g, '').replace(/(kg|g|ml|米|件|个|份|卷|包|盒|套)$/i, '')
  if (s === '') return NaN
  const n = parseFloat(s)
  return isFinite(n) ? n : NaN
}

/** 洗行：只保留可用的字段，问题记在 errs 里，不抛异常 */
export function buildRows (raw, hIdx, map) {
  const out = []
  for (let r = hIdx + 1; r < raw.length; r++) {
    const cells = raw[r] || []
    const txt = c => String(c == null ? '' : c).trim()
    if (!cells.some(c => txt(c) !== '')) continue
    const g = k => (map[k] == null ? '' : txt(cells[map[k]]))
    const name = g('name')
    const price = num(g('price'))
    const errs = []
    /* 分类的两种来源：
       1) 单独「一级分类 / 二级分类」两列（优先）；
       2) 一个「分类」列里写路径（胶带/分装、胶带 > 分装）。
       单写二级列时没有父级，就按一级处理，避免生成孤儿分类。 */
    let cat = ''
    let catParent = ''
    if (g('cat2')) {
      const p = splitCatPath(g('cat1'))
      const c = splitCatPath(g('cat2'))
      /* 二级列自己写成「父/子」时用它带的父；否则用一级列（一级列也可能写成路径） */
      catParent = c.parent || p.leaf || p.parent
      cat = c.leaf
    } else {
      const parsed = splitCatPath(g('cat1') || g('cat'))
      catParent = parsed.parent
      cat = parsed.leaf
    }
    const catPath = catParent && catParent !== cat ? catParent + ' / ' + cat : cat
    if (!name) errs.push('缺名称')
    if (!isFinite(price) || price <= 0) errs.push('售价不是正数')
    const unit = g('unit') || '件'
    out.push({
      line: r + 1,
      name,
      price,
      cost: num(g('cost')),
      other: num(g('other')),
      stock: num(g('stock')),
      unit,
      step: num(g('step')),
      cat,
      catParent,
      catPath,
      barcode: g('barcode'),
      traceCode: g('traceCode'),
      splitFrom: g('splitFrom'),
      splitPer: Math.round(num(g('splitPer')) || 0),
      /* 阈值缺省 5：和商品编辑页默认一致；0 表示不提醒 */
      lowStock: isFinite(num(g('lowStock'))) ? Math.max(0, num(g('lowStock'))) : 5,
      desc: g('desc'),
      img: g('img'),
      errs
    })
  }
  return out
}

/** CSV 解析：支持引号、字段内逗号/换行、"" 转义 */
export function parseCSV (text) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  const src = String(text || '').replace(/^\uFEFF/, '')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++ } else quoted = false }
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (c !== '\r') cell += c
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows
}

function csvCell (v) {
  const s = String(v == null ? '' : v)
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

export function toCSV (rows) {
  /* BOM 必须有，否则 Excel 打开中文是乱码 */
  return '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n')
}

/** 浏览器里存文件（模板、商品表、代理 JSON 都用它） */
export function downloadText (name, text, mime = 'text/csv;charset=utf-8') {
  try {
    const blob = new Blob([text], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
    return true
  } catch (e) { return false }
}

/** 二进制下载（xlsx 这类）：和 downloadText 一条路，只是内容换成 Blob */
export function downloadBytes (name, bytes, mime = 'application/octet-stream') {
  try {
    const blob = new Blob([bytes], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
    return true
  } catch (e) { return false }
}

export function downloadJSON (name, obj) {
  return downloadText(name, JSON.stringify(obj, null, 2), 'application/json')
}

/**
 * 导入模板：四行示例覆盖整卷、分装子商品、称重散装、零库存，
 * 每一行列数都必须和 IMP_COLS 的 15 列对齐 —— 少一格，后面单位、阈值会整体串列，
 * 导进去就变成「单位=5」这种脏数据，所以这里按字段逐个写，别偷懒省略空串。
 */
export function templateCSV () {
  return toCSV([
    IMP_COLS,
    /* 整卷：常规件类商品 */
    ['街景胶带整卷', '16.80', '8.00', '0.40', '3', '胶带', '690000000001', 'B20261201', '卷', '1', '5', '整卷 2 米，撕下来就能用', '', '', ''],
    /* 分装：从整卷拆出来卖，分装来源写母商品名，每卷可拆写份数 */
    ['街景胶带分装2循', '3.50', '1.60', '0.10', '10', '胶带 / 分装', '690000000002', 'B20261201-2', '份', '1', '10', '从整卷拆的 2 循小份', '', '街景胶带整卷', '5'],
    /* 称重：步长 0.01，库存可以是小数 */
    ['散装和纸胶带', '120.00', '58.00', '0.00', '3.20', '散装 / 称重', '', 'SC-1218', 'kg', '0.01', '2', '按顾客要的长度现称', '', '', ''],
    /* 零库存：先把商品建上，到货再补；图片链接要 http(s) 开头 */
    ['卡通贴纸（混装）', '5.00', '1.20', '0.00', '0', '贴纸', '690000000004', '', '张', '1', '20', '一包 20 张，按张卖', '', '', '']
  ])
}

/**
 * 当前商品 → 二维表（分类名、分装来源都还原成名字）。
 * CSV 和 Excel 共用这一份，避免两边列顺序或口径走散。
 */
export function productsToTable (products, categories, stocks, storeId) {
  const rows = [[...IMP_COLS]]
  products.forEach(p => {
    const c = categories.find(x => x.id === p.cat)
    const parent = c && c.parentId ? categories.find(x => x.id === c.parentId) : null
    /* 导出二级分类统一用「父 | 子」，两侧各留一个空格：
       用 `|` 而不是 `/`，是因为一级分类名本身可能含 `/`（如「散装/称重」），
       用斜杠会把路径拆坏；导入端已同时兼容 `|`、`/`、`>` 等。 */
    const cat = c ? (parent ? parent.name + ' | ' + c.name : c.name) : ''
    const src = p.splitFrom ? (products.find(x => x.id === p.splitFrom) || {}).name || '' : ''
    const qty = stocks.find(s => s.productId === p.id && s.locType === 'store' && s.locId === storeId)
    rows.push([
      p.name,
      Number(p.price || 0).toFixed(2),
      Number(p.cost || 0).toFixed(2),
      Number(p.other || 0).toFixed(2),
      qty ? qty.qty : 0,
      cat,
      p.barcode || '',
      p.traceCode || '',
      p.unit || '件',
      p.step || 1,
      /* 顺序必须和 IMP_COLS 一模一样，否则导回去会串列 */
      Number.isFinite(Number(p.lowStock)) ? Number(p.lowStock) : 5,
      p.desc || '',
      p.img || '',
      src,
      p.splitFrom ? (p.splitPer || 0) : ''
    ])
  })
  return rows
}

/** 当前商品 → CSV（用于纯文本备份 / 老版本导入） */
export function productsToCSV (products, categories, stocks, storeId) {
  return toCSV(productsToTable(products, categories, stocks, storeId))
}

/* ---------- xlsx：按需从 CDN 拉 SheetJS，失败就只支持 CSV ---------- */

const XLSX_SRC = [
  'https://fastly.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
]
let xlsxPromise = null

export function loadXLSX () {
  if (window.XLSX) return Promise.resolve(window.XLSX)
  if (xlsxPromise) return xlsxPromise
  xlsxPromise = new Promise((resolve, reject) => {
    let i = 0
    const next = () => {
      if (i >= XLSX_SRC.length) { reject(new Error('xlsx-unavailable')); return }
      const s = document.createElement('script')
      s.src = XLSX_SRC[i++]
      s.onload = () => (window.XLSX ? resolve(window.XLSX) : next())
      s.onerror = next
      document.head.appendChild(s)
    }
    next()
  })
  return xlsxPromise
}

/**
 * 读文件 → 二维数组（表头和空格都在）
 * @param {File} file
 * @returns {Promise<{raw:array, kind:'xlsx'|'csv'}>}
 */
export async function readTableFile (file) {
  const isCSV = /\.csv$/i.test(file.name)
  if (isCSV) return { raw: parseCSV(await file.text()), kind: 'csv' }
  const X = await loadXLSX()
  const buf = await file.arrayBuffer()
  const wb = X.read(new Uint8Array(buf), { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  if (!ws) throw new Error('empty-workbook')
  const raw = X.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: '', raw: false })
  return { raw, kind: 'xlsx' }
}
