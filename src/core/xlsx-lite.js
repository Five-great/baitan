/**
 * 极简 xlsx 生成器（零依赖）
 * --------------------------------------------------------------------------
 * 只做「导出报表」这一件事：多工作表、文字/金额/整数、表头配色、列宽、冻结首行。
 * 不引 SheetJS（几百 KB），也不用 zip 库 —— xlsx 本质就是个 zip 包 XML，
 * 这里手写 ZIP（store 模式，不压缩）+ 最小的 OOXML 结构，任何 Office / WPS 都能打开。
 *
 * 用法：
 *   buildXlsx([{
 *     name: '每日明细',
 *     cols: [12, 8, 12],          // 列宽（按字符宽）
 *     freeze: 1,                  // 冻结前 N 行（0/不填 = 不冻结）
 *     rows: [ [cell, cell, ...], ... ]
 *   }])
 *
 * cell 支持：null / '' / string / number / { v, s, merge }
 *   s     = 样式编号（见 STYLE），不填自动判断：数字→金额、文字→正文
 *   merge = 横向合并列数（从本格往右合并）
 */

/* ---------------- ZIP（store，无压缩） ---------------- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1
    t[i] = c >>> 0
  }
  return t
})()

function crc32 (bytes) {
  let c = 0xFFFFFFFF
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8)
  return (c ^ 0xFFFFFFFF) >>> 0
}

function zipStore (files) {
  const enc = new TextEncoder()
  const chunks = []
  const central = []
  let offset = 0
  const now = new Date()
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF

  for (const f of files) {
    const nameBytes = enc.encode(f.name)
    const data = f.data
    const crc = crc32(data)
    const local = new Uint8Array(30 + nameBytes.length)
    const dv = new DataView(local.buffer)
    dv.setUint32(0, 0x04034b50, true)      // local file header
    dv.setUint16(4, 20, true)              // version needed
    dv.setUint16(6, 0x0800, true)          // flags: UTF-8 文件名
    dv.setUint16(8, 0, true)               // method: store
    dv.setUint16(10, dosTime, true)
    dv.setUint16(12, dosDate, true)
    dv.setUint32(14, crc, true)
    dv.setUint32(18, data.length, true)
    dv.setUint32(22, data.length, true)
    dv.setUint16(26, nameBytes.length, true)
    dv.setUint16(28, 0, true)
    local.set(nameBytes, 30)
    chunks.push(local, data)

    const cen = new Uint8Array(46 + nameBytes.length)
    const cv = new DataView(cen.buffer)
    cv.setUint32(0, 0x02014b50, true)       // central directory
    cv.setUint16(4, 20, true)              // version made by
    cv.setUint16(6, 20, true)              // version needed
    cv.setUint16(8, 0x0800, true)
    cv.setUint16(10, 0, true)
    cv.setUint16(12, dosTime, true)
    cv.setUint16(14, dosDate, true)
    cv.setUint32(16, crc, true)
    cv.setUint32(20, data.length, true)
    cv.setUint32(24, data.length, true)
    cv.setUint16(28, nameBytes.length, true)
    cv.setUint16(30, 0, true)
    cv.setUint16(32, 0, true)
    cv.setUint16(34, 0, true)
    cv.setUint16(36, 0, true)
    cv.setUint32(38, 0, true)
    cv.setUint32(42, offset, true)
    cen.set(nameBytes, 46)
    central.push(cen)

    offset += local.length + data.length
  }

  const centralSize = central.reduce((n, c) => n + c.length, 0)
  const end = new Uint8Array(22)
  const ev = new DataView(end.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, files.length, true)
  ev.setUint16(10, files.length, true)
  ev.setUint32(12, centralSize, true)
  ev.setUint32(16, offset, true)

  const total = offset + centralSize + end.length
  const out = new Uint8Array(total)
  let p = 0
  for (const c of chunks) { out.set(c, p); p += c.length }
  for (const c of central) { out.set(c, p); p += c.length }
  out.set(end, p)
  return out
}

/* ---------------- XML 小工具 ---------------- */

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;')
  /* XML 1.0 不允许的控制字符，Excel 会直接报文件损坏 */
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')

const colName = (i) => {
  let n = i + 1
  let s = ''
  while (n > 0) {
    const m = (n - 1) % 26
    s = String.fromCharCode(65 + m) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

/* ---------------- 样式表 ---------------- */
/* 编号和下面的 STYLE 常量一一对应，改顺序要两处一起改 */
const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="4"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0"/><numFmt numFmtId="166" formatCode="0.0%"/><numFmt numFmtId="167" formatCode="&quot;¥&quot;#,##0.00"/></numFmts>
<fonts count="9">
<font><sz val="11"/><name val="等线"/></font>
<font><b/><sz val="16"/><color rgb="FF0B6B62"/><name val="等线"/></font>
<font><sz val="9"/><color rgb="FF7C8A83"/><name val="等线"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="等线"/></font>
<font><b/><sz val="11"/><name val="等线"/></font>
<font><b/><sz val="19"/><color rgb="FF0B2D27"/><name val="等线"/></font>
<font><b/><sz val="12"/><color rgb="FF0A7F74"/><name val="等线"/></font>
<font><sz val="10"/><color rgb="FF03B8A6"/><name val="等线"/></font>
<font><b/><sz val="10"/><color rgb="FF0A7F74"/><name val="等线"/></font>
</fonts>
<fills count="6">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF0B6B62"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF1FAF7"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFFF6E9"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEDF6F1"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFDCE2DB"/></left><right style="thin"><color rgb="FFDCE2DB"/></right><top style="thin"><color rgb="FFDCE2DB"/></top><bottom style="thin"><color rgb="FFDCE2DB"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="30">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="5" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf numFmtId="167" fontId="5" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="165" fontId="5" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="7" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="7" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="8" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="常规" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

export const STYLE = {
  normal: 0,
  title: 1,
  note: 2,
  head: 3,
  text: 4,
  money: 5,
  int: 6,
  sumMoney: 7,
  sumText: 8,
  center: 9,
  /* 以下是「多维度报表」用的看板样式 */
  section: 10,
  kpiValue: 11,
  kpiLabel: 12,
  noteWrap: 13,
  zebraText: 14,
  zebraMoney: 15,
  zebraInt: 16,
  zebraCenter: 17,
  kpiBold: 18,
  noteWarm: 19,
  kpiMoney: 20,
  kpiInt: 21,
  barText: 22,
  zebraBar: 23,
  barPeak: 24,
  wrap: 25,
  sumCenter: 26,
  wrapBorder: 27,
  top: 28,
  moneyTop: 29
}

/* ---------------- 单个工作表 ---------------- */

function sheetXml (sheet) {
  const rows = sheet.rows || []
  const cols = sheet.cols || []
  const heights = sheet.heights || {}
  const merges = []
  const parts = []
  let maxCol = 0

  rows.forEach((cells, ri) => {
    const r = ri + 1
    const h = Number(heights[r]) || Number(sheet.rowHeight) || 0
    const rowAttr = h > 0 ? ` ht="${h}" customHeight="1"` : ''
    const cs = []
    ;(cells || []).forEach((cell, ci) => {
      if (ci + 1 > maxCol) maxCol = ci + 1
      if (cell === null || cell === undefined || cell === '') return
      const obj = (typeof cell === 'object') ? cell : { v: cell }
      const v = obj.v
      if (v === null || v === undefined || v === '') return
      const isNum = typeof v === 'number' && Number.isFinite(v)
      const s = obj.s !== undefined ? obj.s : (isNum ? STYLE.money : STYLE.text)
      const ref = colName(ci) + r
      if (isNum) {
        cs.push(`<c r="${ref}" s="${s}"><v>${v}</v></c>`)
      } else {
        cs.push(`<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`)
      }
      if (obj.merge && obj.merge > 1) {
        merges.push(`${ref}:${colName(ci + obj.merge - 1)}${r}`)
      }
    })
    if (cs.length) parts.push(`<row r="${r}"${rowAttr}>${cs.join('')}</row>`)
  })

  const colsXml = cols.length
    ? '<cols>' + cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>'
    : ''
  const freeze = Number(sheet.freeze) || 0
  const gridAttr = sheet.grid === false ? ' showGridLines="0"' : ''
  const viewXml = freeze > 0
    ? `<sheetViews><sheetView workbookViewId="0"${gridAttr}><pane ySplit="${freeze}" topLeftCell="A${freeze + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : `<sheetViews><sheetView workbookViewId="0"${gridAttr}/></sheetViews>`
  /* 表头筛选：明细表加一行下拉箭头，摊主能自己按日期/商品排序筛 */
  const filterXml = (sheet.filter && maxCol > 1 && rows.length > 1)
    ? `<autoFilter ref="A1:${colName(maxCol - 1)}${rows.length}"/>`
    : ''
  const mergesXml = merges.length ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''
  /* 条件格式里的数据条（Excel / WPS 都认）：让占比列长出一条色条，比纯数字直观 */
  const barsXml = (sheet.bars || []).map((b, i) => {
    const from = Number(b.from) || 2
    const to = Number(b.to) || from
    const color = b.color || 'FF03B8A6'
    return `<conditionalFormatting sqref="${b.col}${from}:${b.col}${to}"><cfRule type="dataBar" priority="${i + 1}"><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="${color}"/></dataBar></cfRule></conditionalFormatting>`
  }).join('')
  const sheetPr = (sheet.color || sheet.print !== false)
    ? '<sheetPr>' + (sheet.color ? `<tabColor rgb="${sheet.color}"/>` : '') + (sheet.print !== false ? '<pageSetUpPr fitToPage="1"/>' : '') + '</sheetPr>'
    : ''
  /* 打印：默认横向、按一页宽缩放，摊主直接打 A4 不会横着断成两页 */
  const printXml = sheet.print === false
    ? ''
    : `<printOptions horizontalCentered="1"/><pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="${Number(sheet.fitHeight) || 0}"/>`

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${sheetPr}${viewXml}${colsXml}<sheetData>${parts.join('')}</sheetData>${filterXml}${mergesXml}${barsXml}${printXml}</worksheet>`
}

/**
 * 生成 xlsx 二进制
 * @param {Array<{name:string, cols?:number[], rows:Array<Array>, freeze?:number}>} sheets
 * @returns {Uint8Array}
 */
export function buildXlsx (sheets) {
  const list = (sheets || []).filter(s => s && s.rows && s.rows.length)
  const enc = new TextEncoder()
  const files = []

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${list.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n')}
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`

  const printSheets = list.map((s, i) => (s.printTitles ? { i, s } : null)).filter(Boolean)
  const definedNames = printSheets.length
    ? '<definedNames>' + printSheets.map(({ i, s }) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${esc((s.name || 'Sheet').slice(0, 31))}'!$${s.printTitles}:$${s.printTitles}</definedName>`).join('') + '</definedNames>'
    : ''
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${list.map((s, i) => `<sheet name="${esc((s.name || ('Sheet' + (i + 1))).slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${definedNames}
</workbook>`

  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${list.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n')}
<Relationship Id="rId${list.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`

  files.push({ name: '[Content_Types].xml', data: enc.encode(contentTypes) })
  files.push({ name: '_rels/.rels', data: enc.encode(rootRels) })
  files.push({ name: 'xl/workbook.xml', data: enc.encode(workbook) })
  files.push({ name: 'xl/_rels/workbook.xml.rels', data: enc.encode(wbRels) })
  files.push({ name: 'xl/styles.xml', data: enc.encode(STYLES_XML) })
  list.forEach((s, i) => {
    files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: enc.encode(sheetXml(s)) })
  })

  return zipStore(files)
}

export default buildXlsx
