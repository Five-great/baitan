<script setup>
/**
 * 批量商品录入工具
 * --------------------------------------------------------------------------
 * 定位：商品导入的前置填写页，不是另一套商品库。
 * - 列顺序固定用 IMP_COLS 的 15 列，和「商品导入」完全一致；
 * - 图片只收链接，和账本里商品的 img 字段同口径，不在这里存二进制；
 * - 填完优先 localStorage + postMessage 直接送回主应用，自动打开导入页；
 *   打不开主应用时再退回「导出 Excel，手动选文件」。
 *
 * 工具本身不读写 IndexedDB，刷新最多丢草稿；草稿也自动存在 localStorage。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import BrandMark from '../components/BrandMark.vue'
import AppIcon from '../components/AppIcon.vue'
import { IMP_COLS, templateCSV, parseCSV, detectMap, buildRows, readTableFile } from '../core/csv'
import { buildXlsx, STYLE } from '../core/xlsx-lite'

const DRAFT_KEY = 'bz83_bulk_import_draft_v1'
const HANDOFF_KEY = 'bz83_bulk_import_handoff'

/* 列宽按账本里的使用频率排：名称最宽，金额/数字窄，描述和图片链接给足位置 */
const COLS = [
  { i: 0, k: 'name', label: '商品名称', w: 184, ph: '如 街景胶带整卷', req: true, hint: '导入时靠名称认商品，同名会按「更新 / 跳过 / 另建」处理' },
  { i: 1, k: 'price', label: '售价', w: 82, ph: '0.00', req: true, type: 'number', hint: '必须大于 0' },
  { i: 2, k: 'cost', label: '商品成本', w: 88, ph: '0.00', type: 'number', hint: '进价，用来算毛利' },
  { i: 3, k: 'other', label: '其他成本', w: 88, ph: '0.00', type: 'number', hint: '包装、耗材等' },
  { i: 4, k: 'stock', label: '库存', w: 76, ph: '0', type: 'number', hint: '可填小数，称重商品也用它' },
  { i: 5, k: 'cat', label: '分类', w: 152, ph: '胶带 / 分装', hint: '一级 / 二级，用斜杠或竖线分隔' },
  { i: 6, k: 'barcode', label: '条形码', w: 130, ph: '扫码或手填', hint: '12 / 13 位都能扫' },
  { i: 7, k: 'trace', label: '追溯码', w: 116, ph: '批次 / 来源', hint: '自己记批次用，可空' },
  { i: 8, k: 'unit', label: '单位', w: 62, ph: '件' },
  { i: 9, k: 'step', label: '步长', w: 62, ph: '1', type: 'number', hint: '称重填 0.01' },
  { i: 10, k: 'low', label: '低库存阈值', w: 86, ph: '5', type: 'number', hint: '0 表示不提醒' },
  { i: 11, k: 'desc', label: '商品描述', w: 220, ph: '一句话说明，可空', long: true },
  { i: 12, k: 'img', label: '图片链接', w: 208, ph: 'https://…', hint: '只收 http(s) 链接，右边可预览' },
  { i: 13, k: 'split', label: '分装来源', w: 136, ph: '母商品名', hint: '从整卷拆出来时填' },
  { i: 14, k: 'per', label: '每卷可拆', w: 78, ph: '份数', type: 'number' }
]

const rows = ref([])
const gridEl = ref(null)
const saveState = ref('本机草稿')
const toast = ref('')
let toastTimer = null

const editorOpen = ref(false)
const editIndex = ref(-1)
const draft = ref(emptyRow())

const pasteOpen = ref(false)
const pasteText = ref('')

const handoffOpen = ref(false)
const sending = ref(false)

function emptyRow () { return new Array(IMP_COLS.length).fill('') }
function padRow (r) {
  const out = emptyRow()
  for (let i = 0; i < out.length; i++) out[i] = r && r[i] != null ? String(r[i]) : ''
  return out
}
function rowHasContent (r) { return (r || []).some(v => String(v == null ? '' : v).trim() !== '') }
function trimRow (r) { return r.map(v => String(v == null ? '' : v).trim()) }

function say (text) {
  toast.value = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 2600)
}

/* ---------------- 草稿 ---------------- */
function saveDraft () {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, rows: rows.value, at: Date.now() }))
    saveState.value = '已自动存草稿'
  } catch (e) {
    saveState.value = '草稿存不下，先导出'
  }
}
let saveTimer = null
watch(rows, () => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(saveDraft, 450)
}, { deep: true })

function restoreDraft () {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    const obj = raw ? JSON.parse(raw) : null
    if (obj && Array.isArray(obj.rows)) rows.value = obj.rows.map(padRow)
  } catch (e) { /* 草稿坏了就当没有，不阻塞新录入 */ }
  if (!rows.value.length) addRows(8, false)
  else if (rows.value.length < 4) addRows(4 - rows.value.length, false)
}

function addRows (n = 1, scroll = true) {
  for (let i = 0; i < n; i++) rows.value.push(emptyRow())
  if (scroll) {
    nextTick(() => {
      if (gridEl.value) gridEl.value.scrollTop = gridEl.value.scrollHeight
    })
  }
}
function dropEmpty () {
  const kept = rows.value.filter(rowHasContent)
  rows.value = kept.length ? kept : [emptyRow()]
  addRows(Math.max(0, 4 - rows.value.length), false)
  say('空行已收掉，剩 ' + dataRows.value.length + ' 行')
}

/* ---------------- 校验 ---------------- */
function errorsOf (r) {
  const e = []
  const name = String(r[0] || '').trim()
  const price = String(r[1] || '').trim()
  if (!name) e.push('缺名称')
  if (!price) e.push('缺售价')
  else if (!isFinite(Number(price)) || Number(price) <= 0) e.push('售价要大于 0')
  const stock = String(r[4] || '').trim()
  if (stock && (!isFinite(Number(stock)) || Number(stock) < 0)) e.push('库存要是 0 或正数')
  const step = String(r[9] || '').trim()
  if (step && (!isFinite(Number(step)) || Number(step) <= 0)) e.push('步长要大于 0')
  const low = String(r[10] || '').trim()
  if (low && (!isFinite(Number(low)) || Number(low) < 0)) e.push('阈值要是 0 或正数')
  const split = String(r[13] || '').trim()
  const per = String(r[14] || '').trim()
  if (per && (!split || !isFinite(Number(per)) || Number(per) <= 0)) e.push('填了每卷可拆，就要写分装来源')
  return e
}

const dataRows = computed(() => rows.value.filter(rowHasContent))
const errorRows = computed(() => dataRows.value.filter(r => errorsOf(r).length))
const stats = computed(() => ({
  rows: dataRows.value.length,
  bad: errorRows.value.length,
  img: dataRows.value.filter(r => /^https?:\/\//i.test(String(r[12] || '').trim())).length,
  split: dataRows.value.filter(r => String(r[13] || '').trim()).length
}))
function rowError (r) { return errorsOf(r)[0] || '' }
function imgUrl (v) {
  const s = String(v || '').trim()
  return /^https?:\/\//i.test(s) ? s : ''
}
function imgBroken (e) { e.target.style.display = 'none' }

/* ---------------- 行编辑 ---------------- */
function editRow (i) {
  editIndex.value = i
  draft.value = [...rows.value[i]]
  editorOpen.value = true
}
function saveEditor () {
  if (editIndex.value < 0) return
  rows.value[editIndex.value] = padRow(draft.value)
  editorOpen.value = false
  editIndex.value = -1
}
function duplicateRow () {
  if (editIndex.value < 0) return
  const copy = padRow(rows.value[editIndex.value])
  rows.value.splice(editIndex.value + 1, 0, copy)
  editorOpen.value = false
  say('已复制一行，接着改')
}
function deleteRow () {
  if (editIndex.value < 0) return
  rows.value.splice(editIndex.value, 1)
  if (!rows.value.length) addRows(4, false)
  editorOpen.value = false
  editIndex.value = -1
  say('这一行已删除')
}
const draftErrors = computed(() => errorsOf(draft.value))

/* ---------------- 粘贴 ---------------- */
function pasteFromClipboard () {
  if (!navigator.clipboard || !navigator.clipboard.readText) {
    say('浏览器不让读剪贴板，点输入框长按粘贴也一样')
    return
  }
  navigator.clipboard.readText().then(t => { pasteText.value = t }).catch(() => {
    say('没读到剪贴板，点输入框长按粘贴也一样')
  })
}

function appendTable (table, fromFile) {
  const data = table.filter(r => r && r.some(c => String(c == null ? '' : c).trim() !== ''))
  if (!data.length) { say('没读到内容'); return 0 }
  let out = []
  const headMap = detectMap(data[0] || [])
  if (headMap.name != null && headMap.price != null) {
    out = buildRows(data, 0, headMap).map(productToRow)
  } else {
    /* 没有表头就按 15 列位置读；少填的格子留空，多出来的列忽略 */
    out = data.map(r => padRow(r.slice(0, IMP_COLS.length)))
  }
  out = out.filter(rowHasContent)
  if (!out.length) { say('这些行里没有可用的商品'); return 0 }
  rows.value = rows.value.filter(rowHasContent).concat(out)
  addRows(Math.max(0, 5 - rows.value.length), false)
  say((fromFile ? '读入 ' : '粘贴了 ') + out.length + ' 行，检查一下再导入')
  return out.length
}

function doPaste () {
  const text = String(pasteText.value || '').replace(/^\uFEFF/, '').trim()
  if (!text) { say('先粘贴点内容'); return }
  let table = []
  if (text.indexOf('\t') >= 0) {
    table = text.split(/\r?\n/).filter(l => l.trim() !== '').map(l => l.split('\t'))
  } else {
    table = parseCSV(text)
  }
  if (appendTable(table, false)) {
    pasteOpen.value = false
    pasteText.value = ''
  }
}

/* ---------------- 导入表格 ---------------- */
async function onFile (e) {
  const f = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!f) return
  try {
    const { raw } = await readTableFile(f)
    let head = null
    for (let i = 0; i < Math.min(6, raw.length); i++) {
      const map = detectMap(raw[i] || [])
      if (map.name != null && map.price != null) { head = { idx: i, map }; break }
    }
    if (!head) { say('没认出表头：前 6 行要同时有「商品名称」和「售价」'); return }
    appendTable(raw.slice(head.idx), true)
  } catch (err) {
    say(err && err.message ? err.message : '这个文件读不出来，另存为 xlsx / csv 再试')
  }
}

/* ---------------- 模板 / 导出 ---------------- */
function downloadBlob (name, data, mime) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
function downloadTemplate () {
  downloadBlob('83摊盈助手-商品导入模板-含示例.csv', new Blob([templateCSV()], { type: 'text/csv;charset=utf-8' }))
  say('模板已下载：15 列 + 4 条示例')
}

function productToRow (p) {
  const n = v => (v == null || v === '' || !isFinite(Number(v)) ? '' : String(v))
  const cat = p.catPath || (p.catParent && p.cat ? p.catParent + ' / ' + p.cat : (p.cat || ''))
  return padRow([
    p.name || '', n(p.price), n(p.cost), n(p.other), n(p.stock),
    cat, p.barcode || '', p.traceCode || '', p.unit || '', n(p.step),
    p.lowStock == null ? '' : String(p.lowStock), p.desc || '', p.img || '',
    p.splitFrom || '', p.splitPer ? String(p.splitPer) : ''
  ])
}

function exportXlsx (silent) {
  const data = dataRows.value.map(trimRow)
  if (!data.length) { say('先填至少一款商品'); return false }
  if (errorRows.value.length) {
    const first = rows.value.findIndex(r => rowHasContent(r) && errorsOf(r).length)
    if (first >= 0) editRow(first)
    say('还有 ' + errorRows.value.length + ' 行没填对，先补名称和售价')
    return false
  }
  const out = [IMP_COLS.map(v => ({ v, s: STYLE.head }))]
  data.forEach(r => {
    out.push(r.map((v, i) => {
      if (i === 11 || i === 12) return { v, s: STYLE.wrapBorder }
      if (i === 1 || i === 2 || i === 3) return { v: Number(v) || 0, s: STYLE.moneyTop }
      if ((i === 4 || i === 9 || i === 10 || i === 14) && v !== '' && isFinite(Number(v))) {
        return { v: Number(v), s: STYLE.top }
      }
      return { v, s: STYLE.top }
    }))
  })
  const visualWidth = v => Array.from(String(v || '')).reduce((n, ch) => n + (/[^\x00-\xff]/.test(ch) ? 2 : 1), 0)
  const lineCount = (v, width) => String(v || '').split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(visualWidth(part) / width)), 0)
  const heights = {}
  out.slice(1).forEach((r, i) => {
    const lines = Math.max(lineCount(r[11].v, 36), lineCount(r[12].v, 36), 1)
    heights[i + 2] = Math.min(180, Math.max(22, lines * 16 + 8))
  })
  const bytes = buildXlsx([{
    name: '商品导入',
    cols: [20, 9, 9, 9, 9, 18, 17, 17, 7, 7, 9, 38, 38, 18, 9],
    rows: out,
    heights,
    freeze: 1,
    filter: true
  }])
  const name = '83摊盈助手-商品导入-批量录入-' + new Date().toISOString().slice(0, 10) + '.xlsx'
  downloadBlob(name, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  if (!silent) say('已导出 ' + data.length + ' 行 Excel，回账本「导入商品」选它')
  return true
}

/* ---------------- 送回账本 ---------------- */
function sendToLedger () {
  if (sending.value) return
  const data = dataRows.value.map(trimRow)
  if (!data.length) { say('先填至少一款商品'); return }
  if (errorRows.value.length) {
    const first = rows.value.findIndex(r => rowHasContent(r) && errorsOf(r).length)
    if (first >= 0) editRow(first)
    say('还有 ' + errorRows.value.length + ' 行没填对，先补名称和售价')
    return
  }
  const payload = { v: 1, type: '83-bulk-import', at: Date.now(), rows: data }
  try {
    localStorage.setItem(HANDOFF_KEY, JSON.stringify(payload))
  } catch (e) {
    say('行数太多，浏览器存不下，先导出 Excel 再手动选文件')
    exportXlsx(true)
    return
  }
  sending.value = true
  if (window.opener && !window.opener.closed) {
    try { window.opener.postMessage({ type: '83-bulk-import' }, location.origin) } catch (e) { /* 跨域就退回地址栏跳转 */ }
    try { window.opener.focus() } catch (e) { /* 有的浏览器不让聚焦，不影响跳转 */ }
    handoffOpen.value = true
    setTimeout(() => { try { window.close() } catch (e) { /* 关不掉就留着提示 */ } }, 900)
    setTimeout(() => { sending.value = false }, 1200)
  } else {
    location.href = './?open=import'
  }
}

onMounted(() => {
  restoreDraft()
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  clearTimeout(saveTimer)
  clearTimeout(toastTimer)
})
function onKey (e) {
  if (e.key === 'Escape') {
    if (editorOpen.value) saveEditor()
    else if (pasteOpen.value) pasteOpen.value = false
    else if (handoffOpen.value) handoffOpen.value = false
  }
}
</script>

<template>
  <div class="bulk-page">
    <header class="bulk-top">
      <a class="back-link" href="./" aria-label="返回账本">
        <AppIcon name="back" :size="15" />
        <span>返回账本</span>
      </a>
      <div class="top-title">
        <BrandMark :size="30" />
        <span><b>批量录入商品</b><small>83摊盈助手 · 商品导入前置页</small></span>
      </div>
      <span class="col-badge">15 列对齐</span>
    </header>

    <main class="bulk-main">
      <section class="hero-card">
        <div class="hero-copy">
          <span class="eyebrow"><i></i>商品多的时候，别再一款一款点新增</span>
          <h1>在表里一次填几十款，<br class="br-pc" />填完直接送回账本。</h1>
          <p>列名、顺序和「商品导入」一模一样，不用记字段。能从 Excel 粘贴，也能导入现成表格；图片链接填上就能预览。</p>
          <div class="hero-actions">
            <button class="btn primary" type="button" @click="addRows(10)">
              <AppIcon name="plus" :size="15" />一次加 10 行
            </button>
            <button class="btn" type="button" @click="pasteOpen = true">
              <AppIcon name="list" :size="15" />从 Excel 粘贴
            </button>
            <label class="btn file-btn">
              <AppIcon name="upload" :size="15" />导入表格
              <input type="file" accept=".xlsx,.xls,.csv,text/csv" @change="onFile" />
            </label>
          </div>
        </div>
        <div class="hero-side">
          <div class="stat"><b>{{ stats.rows }}</b><span>行有内容</span></div>
          <div class="stat" :class="{ warn: stats.bad }"><b>{{ stats.bad }}</b><span>行待补</span></div>
          <div class="stat"><b>{{ stats.img }}</b><span>张图有链接</span></div>
          <div class="privacy"><AppIcon name="box" :size="13" />数据只在这台设备的浏览器里，不上传</div>
        </div>
      </section>

      <section class="steps" aria-label="使用步骤">
        <div class="step"><em>1</em><span><b>粘贴或导入</b><small>从 Excel 选一整块复制，粘进来自动分列</small></span></div>
        <div class="step"><em>2</em><span><b>补名称和售价</b><small>红框行点「⋯」单独改，图片链接可预览</small></span></div>
        <div class="step"><em>3</em><span><b>送回账本导入</b><small>自动打开「导入商品」，预览后确认</small></span></div>
      </section>

      <section class="work-card">
        <div class="work-head">
          <div class="work-title">
            <b>商品清单</b>
            <span>{{ saveState }} · 空行不会导出</span>
          </div>
          <div class="work-actions">
            <button class="btn sm" type="button" @click="downloadTemplate">下载模板</button>
            <button class="btn sm" type="button" @click="exportXlsx(false)">导出 Excel</button>
            <button class="btn sm primary" type="button" :disabled="sending" @click="sendToLedger">
              {{ sending ? '正在送回…' : '送去账本导入' }}
            </button>
          </div>
        </div>

        <div class="grid-hint">
          <span><i class="dot jade"></i>横向滑动看后面几列；名称列固定在左边</span>
          <span v-if="stats.bad" class="bad-hint"><i class="dot clay"></i>{{ stats.bad }} 行待补，点行首「⋯」改</span>
          <span v-else class="ok-hint"><i class="dot jade"></i>当前行都填对了</span>
        </div>

        <div ref="gridEl" class="grid-wrap">
          <table class="grid">
            <colgroup>
              <col v-for="c in COLS" :key="c.k" :style="{ width: c.w + 'px' }" />
            </colgroup>
            <thead>
              <tr>
                <th v-for="(c, ci) in COLS" :key="c.k" :class="{ 'name-th': ci === 0 }" :style="{ left: ci === 0 ? '0px' : '' }">
                  <span>{{ c.label }}<em v-if="c.req">*</em></span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(r, ri) in rows" :key="ri" :class="{ bad: rowHasContent(r) && errorsOf(r).length }">
                <td class="name-cell" :class="{ 'name-th': true }">
                  <div class="name-line">
                    <span class="rowno">{{ ri + 1 }}</span>
                    <input v-model="r[0]" :placeholder="COLS[0].ph" autocomplete="off" />
                    <button class="row-more" type="button" aria-label="编辑这一行" @click="editRow(ri)">
                      <AppIcon name="dots" :size="15" />
                    </button>
                  </div>
                  <span v-if="rowHasContent(r) && rowError(r)" class="row-err">{{ rowError(r) }}</span>
                </td>
                <td v-for="c in COLS.slice(1)" :key="c.k" :class="{ 'img-td': c.k === 'img' }">
                  <div v-if="c.k === 'img'" class="img-line">
                    <input v-model="r[c.i]" :placeholder="c.ph" autocomplete="off" />
                    <span v-if="imgUrl(r[c.i])" class="thumb"><img :src="imgUrl(r[c.i])" alt="" loading="lazy" @error="imgBroken" /></span>
                    <span v-else class="thumb empty"><AppIcon name="link" :size="13" /></span>
                  </div>
                  <input v-else v-model="r[c.i]" :placeholder="c.ph" :inputmode="c.type === 'number' ? 'decimal' : 'text'" autocomplete="off" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="grid-foot">
          <div>
            <button class="btn sm" type="button" @click="addRows(1)">+ 加一行</button>
            <button class="btn sm" type="button" @click="addRows(10)">+ 加 10 行</button>
            <button class="btn sm" type="button" @click="dropEmpty">收掉空行</button>
          </div>
          <span>{{ stats.rows }} 行 · {{ stats.split }} 个分装 · 导出为 15 列 xlsx</span>
        </div>
      </section>

      <section class="tail-card">
        <div class="tail-ico"><AppIcon name="box" :size="18" /></div>
        <div>
          <b>填完为什么还要回账本点一次「导入」？</b>
          <p>这里只负责填表，不直接改商品库。送回账本后，导入页会先给你看预览：多少行会新增、多少行同名、会不会新建分类，确认后才落库，填错了还能退。</p>
        </div>
      </section>
    </main>

    <!-- 行编辑：表格里只放一行摘要，长描述、图片、分装关系在这里完整改 -->
    <div v-if="editorOpen" class="mask" @click.self="saveEditor">
      <div class="sheet">
        <header class="sheet-head">
          <div>
            <b>第 {{ editIndex + 1 }} 行 · 商品详情</b>
            <span>{{ draftErrors.length ? draftErrors.join(' / ') : '这一行已经填对了' }}</span>
          </div>
          <button class="icon-btn" type="button" aria-label="关闭" @click="saveEditor"><AppIcon name="close" :size="18" /></button>
        </header>
        <div class="sheet-body">
          <div class="edit-grid">
            <div v-for="c in COLS" :key="c.k" class="edit-field" :class="{ wide: c.k === 'name' || c.k === 'desc' || c.k === 'img' }">
              <label>{{ c.label }}<em v-if="c.req">*</em></label>
              <textarea v-if="c.k === 'desc'" v-model="draft[c.i]" rows="3" :placeholder="c.ph"></textarea>
              <input v-else v-model="draft[c.i]" :placeholder="c.ph" :inputmode="c.type === 'number' ? 'decimal' : 'text'" autocomplete="off" />
              <small v-if="c.hint">{{ c.hint }}</small>
              <span v-if="c.k === 'img' && imgUrl(draft[c.i])" class="edit-thumb"><img :src="imgUrl(draft[c.i])" alt="图片预览" loading="lazy" /></span>
            </div>
          </div>
        </div>
        <footer class="sheet-foot">
          <button class="btn danger-ghost" type="button" @click="deleteRow">删除此行</button>
          <button class="btn" type="button" @click="duplicateRow">复制一行</button>
          <button class="btn primary" type="button" @click="saveEditor">完成</button>
        </footer>
      </div>
    </div>

    <!-- 粘贴：Excel 复制出来是 Tab 分列，CSV 是逗号；两种都认 -->
    <div v-if="pasteOpen" class="mask" @click.self="pasteOpen = false">
      <div class="sheet">
        <header class="sheet-head">
          <div><b>从 Excel 粘贴</b><span>整块选中复制，直接粘；第一行有表头也能认</span></div>
          <button class="icon-btn" type="button" aria-label="关闭" @click="pasteOpen = false"><AppIcon name="close" :size="18" /></button>
        </header>
        <div class="sheet-body">
          <textarea v-model="pasteText" class="paste-box" rows="9" placeholder="商品名称&#9;售价&#9;商品成本&#9;其他成本&#9;库存&#9;分类&#9;条形码…&#10;街景胶带整卷&#9;16.80&#9;8.00&#9;0.40&#9;3&#9;胶带&#9;690000000001…"></textarea>
          <div class="paste-tip">
            <span>没有表头时，按 15 列顺序读；只有名称和售价两列也能先粘进来。</span>
            <button class="btn sm" type="button" @click="pasteFromClipboard">读剪贴板</button>
          </div>
        </div>
        <footer class="sheet-foot">
          <button class="btn" type="button" @click="pasteOpen = false">算了</button>
          <button class="btn primary" type="button" @click="doPaste">粘进来</button>
        </footer>
      </div>
    </div>

    <!-- 送回后的兜底提示：浏览器不让关标签时，至少告诉用户账本已经打开 -->
    <div v-if="handoffOpen" class="mask" @click.self="handoffOpen = false">
      <div class="modal">
        <div class="modal-ico"><AppIcon name="check" :size="26" /></div>
        <b>已送回账本</b>
        <p>{{ stats.rows }} 行商品已经交给「导入商品」，账本那边会自动打开预览。</p>
        <div class="modal-steps">
          <span><em>1</em>看预览：新增 / 同名 / 新分类</span>
          <span><em>2</em>勾选允许覆盖的字段</span>
          <span><em>3</em>点「确认导入」才落库</span>
        </div>
        <div class="modal-actions">
          <a class="btn primary" href="./?open=import">没跳过去？点这里</a>
          <button class="btn" type="button" @click="handoffOpen = false">留在这页</button>
        </div>
      </div>
    </div>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>

<style scoped>
.bulk-page { min-height: 100dvh; background: var(--paper); color: var(--ink); padding-bottom: 40px; }
.bulk-page * { box-sizing: border-box; }

.bulk-top {
  position: sticky; top: 0; z-index: 30;
  display: flex; align-items: center; gap: 12px;
  padding: 10px max(14px, env(safe-area-inset-left)) 10px max(14px, env(safe-area-inset-right));
  background: color-mix(in srgb, var(--paper) 90%, transparent);
  border-bottom: 1px solid var(--line);
  backdrop-filter: blur(14px);
}
.back-link { display: inline-flex; align-items: center; gap: 2px; flex: 0 0 auto; color: var(--jade); text-decoration: none; font-size: 12px; font-weight: 600; padding: 6px 2px; }
.top-title { display: flex; align-items: center; gap: 9px; min-width: 0; flex: 1; }
.top-title span { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
.top-title b { font-size: 15px; letter-spacing: .01em; }
.top-title small { font-size: 10px; color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.col-badge { flex: 0 0 auto; font-size: 10px; font-weight: 700; color: var(--jade); background: var(--jade-soft); border: 1px solid var(--jade-line); border-radius: 999px; padding: 4px 8px; }

.bulk-main { width: min(1180px, 100%); margin: 0 auto; padding: 14px 12px 0; }

.hero-card {
  position: relative; overflow: hidden;
  display: grid; grid-template-columns: minmax(0, 1fr) 286px; gap: 20px;
  padding: 22px 22px 18px; border-radius: 22px;
  background: linear-gradient(135deg, #E7F8F3 0%, #F7FBF2 56%, #FFF9E8 100%);
  border: 1px solid #CDE8DF;
}
.hero-card::after {
  content: ''; position: absolute; right: -70px; top: -90px; width: 230px; height: 230px;
  border-radius: 50%; background: rgba(3, 199, 183, .10); pointer-events: none;
}
.hero-copy { position: relative; z-index: 1; }
.eyebrow { display: inline-flex; align-items: center; gap: 6px; font-size: 10.5px; color: #467062; font-weight: 600; }
.eyebrow i { width: 6px; height: 6px; border-radius: 50%; background: var(--brand); box-shadow: 0 0 0 4px rgba(3, 199, 183, .14); }
.hero-copy h1 { margin: 8px 0 8px; font-size: clamp(22px, 3.1vw, 31px); line-height: 1.24; letter-spacing: -.02em; color: #12312A; }
.hero-copy p { margin: 0; max-width: 610px; font-size: 12.5px; line-height: 1.75; color: #4D655D; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 15px; }
.hero-side { position: relative; z-index: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; align-content: start; }
.hero-side .stat { padding: 9px 9px; border-radius: 13px; background: rgba(255, 255, 255, .72); border: 1px solid rgba(180, 214, 203, .7); }
.hero-side .stat b { display: block; font-size: 24px; line-height: 1; color: #0B6B62; letter-spacing: -.02em; }
.hero-side .stat span { display: block; margin-top: 4px; font-size: 10px; color: #698077; }
.hero-side .stat.warn b { color: var(--clay); }
.privacy { grid-column: 1 / -1; display: flex; align-items: center; gap: 5px; font-size: 10px; color: #647A72; padding: 2px 2px 0; }

.steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 10px 0; }
.step { display: flex; gap: 9px; align-items: flex-start; padding: 10px 12px; border-radius: 14px; background: var(--card); border: 1px solid var(--line); }
.step em { flex: 0 0 auto; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: var(--jade-soft); color: var(--jade); font-style: normal; font-size: 10px; font-weight: 800; }
.step span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.step b { font-size: 11.5px; }
.step small { font-size: 10px; line-height: 1.5; color: var(--mute); }

.work-card { border-radius: 18px; border: 1px solid var(--line); background: var(--card); box-shadow: 0 1px 2px rgba(18, 26, 23, .03); overflow: hidden; }
.work-head { display: flex; align-items: center; gap: 10px; padding: 12px 13px; flex-wrap: wrap; }
.work-title { flex: 1; min-width: 160px; display: flex; align-items: baseline; gap: 8px; }
.work-title b { font-size: 14px; }
.work-title span { font-size: 10px; color: var(--mute); }
.work-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.grid-hint { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 0 13px 9px; font-size: 10.5px; color: var(--mute); }
.grid-hint span { display: inline-flex; align-items: center; gap: 4px; }
.dot { width: 5px; height: 5px; border-radius: 50%; display: inline-block; }
.dot.jade { background: var(--jade); }
.dot.clay { background: var(--clay); }
.bad-hint { color: var(--clay); }
.ok-hint { color: var(--jade); }

.grid-wrap { overflow: auto; max-height: calc(100dvh - 318px); min-height: 300px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); overscroll-behavior: contain; }
.grid { border-collapse: separate; border-spacing: 0; table-layout: fixed; width: max-content; background: var(--card); }
.grid th {
  position: sticky; top: 0; z-index: 5;
  padding: 8px 8px; text-align: left; font-size: 10.5px; font-weight: 700; color: #566A62;
  background: #F2F5F0; border-right: 1px solid var(--line); border-bottom: 1px solid var(--line);
  white-space: nowrap;
}
.grid th em { color: var(--clay); font-style: normal; margin-left: 1px; }
.grid th.name-th { z-index: 7; }
.grid td { padding: 0; border-right: 1px solid #EDF0EA; border-bottom: 1px solid #EDF0EA; background: var(--card); height: 40px; }
.grid tr:last-child td { border-bottom: 0; }
.grid tr.bad td { background: #FFF9F7; }
.grid td input { width: 100%; height: 39px; border: 0; outline: 0; background: transparent; padding: 0 8px; font: inherit; font-size: 11.5px; color: var(--ink); }
.grid td input:focus { box-shadow: inset 0 0 0 2px var(--jade-line); background: #FBFEFC; }
.grid td input::placeholder { color: #B4BDB7; font-size: 10.5px; }
.grid td.name-cell { position: sticky; left: 0; z-index: 4; background: var(--card); box-shadow: 1px 0 0 var(--line); padding: 0 4px 0 6px; }
.grid tr.bad td.name-cell { background: #FFF9F7; }
.name-line { display: flex; align-items: center; gap: 3px; }
.rowno { flex: 0 0 auto; width: 18px; text-align: right; font-size: 9px; color: #A4B0A9; font-variant-numeric: tabular-nums; }
.name-line input { padding: 0 3px; font-weight: 600; }
.row-more { flex: 0 0 auto; width: 26px; height: 26px; border: 1px solid transparent; border-radius: 7px; background: transparent; color: #8A9A92; display: grid; place-items: center; }
.row-more:active { background: var(--jade-soft); color: var(--jade); }
.row-err { display: block; margin: -5px 0 4px 21px; font-size: 9px; color: var(--clay); line-height: 1.2; }
.img-line { display: flex; align-items: center; gap: 4px; padding-right: 4px; }
.img-line input { flex: 1; min-width: 0; }
.thumb { flex: 0 0 auto; width: 25px; height: 25px; border-radius: 6px; overflow: hidden; border: 1px solid var(--line); background: #F4F7F3; display: grid; place-items: center; color: #A3B0A9; }
.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }

.grid-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 12px; flex-wrap: wrap; }
.grid-foot > div { display: flex; gap: 6px; flex-wrap: wrap; }
.grid-foot > span { font-size: 10px; color: var(--mute); }

.btn {
  min-height: 36px; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  padding: 0 12px; border-radius: 10px; border: 1px solid var(--line-2);
  background: var(--card); color: var(--ink); font-size: 12px; font-weight: 600; text-decoration: none;
  cursor: pointer; -webkit-tap-highlight-color: transparent;
}
.btn:active { transform: translateY(1px); }
.btn.primary { background: var(--jade); border-color: var(--jade); color: #fff; }
.btn.primary:disabled { opacity: .55; }
.btn.sm { min-height: 30px; padding: 0 9px; font-size: 11px; border-radius: 8px; }
.btn.danger-ghost { color: var(--clay); border-color: #E9C9C0; background: #FFF8F6; margin-right: auto; }
.file-btn { position: relative; overflow: hidden; }
.file-btn input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }

.tail-card { display: flex; gap: 10px; margin: 10px 0 0; padding: 13px; border-radius: 15px; background: #F7FAF5; border: 1px dashed #D4E2D9; }
.tail-ico { flex: 0 0 auto; width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; background: var(--jade-soft); color: var(--jade); }
.tail-card b { font-size: 11.5px; }
.tail-card p { margin: 4px 0 0; font-size: 10.5px; line-height: 1.7; color: var(--mute); }

.mask { position: fixed; inset: 0; z-index: 60; background: rgba(12, 22, 18, .42); display: flex; align-items: flex-end; justify-content: center; padding: 0; }
.sheet { width: min(760px, 100%); max-height: 88dvh; background: var(--card); border-radius: 20px 20px 0 0; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 -12px 40px rgba(0, 0, 0, .18); }
.sheet-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; padding: 14px 16px 10px; border-bottom: 1px solid var(--line); }
.sheet-head b { display: block; font-size: 14px; }
.sheet-head span { display: block; margin-top: 3px; font-size: 10.5px; color: var(--mute); line-height: 1.45; }
.icon-btn { flex: 0 0 auto; width: 32px; height: 32px; border: 0; border-radius: 9px; background: #F3F6F1; color: var(--ink-2); display: grid; place-items: center; }
.sheet-body { padding: 13px 16px; overflow: auto; min-height: 0; }
.sheet-foot { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: #FBFCFA; }

.edit-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.edit-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.edit-field.wide { grid-column: 1 / -1; }
.edit-field label { font-size: 10.5px; font-weight: 700; color: #4C6158; }
.edit-field label em { color: var(--clay); font-style: normal; }
.edit-field input, .edit-field textarea {
  width: 100%; border: 1px solid var(--line-2); border-radius: 9px; background: #FBFCFA;
  padding: 9px 10px; font: inherit; font-size: 12px; color: var(--ink); outline: 0; resize: vertical;
}
.edit-field input:focus, .edit-field textarea:focus { border-color: var(--jade); box-shadow: 0 0 0 3px rgba(11, 107, 98, .10); background: #fff; }
.edit-field small { font-size: 9.5px; color: var(--mute); line-height: 1.45; }
.edit-thumb { margin-top: 3px; width: 72px; height: 72px; border-radius: 10px; overflow: hidden; border: 1px solid var(--line); background: #F4F7F3; }
.edit-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }

.paste-box { width: 100%; border: 1px solid var(--line-2); border-radius: 10px; padding: 10px; font-family: var(--mono); font-size: 11px; line-height: 1.6; color: var(--ink); background: #FBFCFA; resize: vertical; outline: 0; }
.paste-box:focus { border-color: var(--jade); box-shadow: 0 0 0 3px rgba(11, 107, 98, .10); }
.paste-tip { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 8px; font-size: 10px; color: var(--mute); }

.modal { width: min(420px, calc(100% - 28px)); margin-bottom: 18vh; background: var(--card); border-radius: 20px; padding: 20px 18px 16px; box-shadow: 0 18px 50px rgba(0, 0, 0, .2); text-align: center; }
.modal-ico { width: 48px; height: 48px; margin: 0 auto 9px; border-radius: 50%; display: grid; place-items: center; background: var(--jade-soft); color: var(--jade); }
.modal > b { display: block; font-size: 16px; }
.modal > p { margin: 6px 0 12px; font-size: 11.5px; line-height: 1.65; color: var(--mute); }
.modal-steps { text-align: left; display: grid; gap: 6px; padding: 10px; border-radius: 11px; background: #F7FAF6; border: 1px solid var(--line); }
.modal-steps span { display: flex; align-items: center; gap: 6px; font-size: 10.5px; color: var(--ink-2); }
.modal-steps em { width: 16px; height: 16px; flex: 0 0 auto; border-radius: 50%; display: grid; place-items: center; background: var(--jade-soft); color: var(--jade); font-style: normal; font-size: 9px; font-weight: 800; }
.modal-actions { display: flex; gap: 8px; margin-top: 12px; }
.modal-actions .btn { flex: 1; }

.toast {
  position: fixed; left: 50%; bottom: calc(22px + env(safe-area-inset-bottom)); transform: translateX(-50%);
  z-index: 80; max-width: calc(100% - 40px); padding: 9px 14px; border-radius: 999px;
  background: rgba(18, 30, 25, .9); color: #fff; font-size: 11.5px; line-height: 1.4;
  box-shadow: 0 8px 24px rgba(0, 0, 0, .18); text-align: center;
}

@media (max-width: 820px) {
  .hero-card { grid-template-columns: 1fr; gap: 14px; padding: 17px 15px 13px; border-radius: 19px; }
  .hero-side { grid-template-columns: repeat(3, 1fr); }
  .hero-side .stat { padding: 8px 9px; }
  .hero-side .stat b { font-size: 20px; }
  .privacy { grid-column: 1 / -1; }
}

@media (max-width: 640px) {
  .bulk-top { gap: 8px; padding-top: 8px; padding-bottom: 8px; }
  .top-title b { font-size: 14px; }
  .top-title small { display: none; }
  .col-badge { display: none; }
  .back-link span { display: none; }
  .back-link { padding: 6px; }
  .bulk-main { padding: 10px 9px 0; }
  .hero-card { gap: 10px; padding: 14px 12px 11px; }
  .hero-copy h1 { margin: 6px 0; font-size: 20px; line-height: 1.26; }
  .hero-copy p {
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    font-size: 11px; line-height: 1.65;
  }
  .hero-actions { grid-template-columns: 1.15fr 1fr 1fr; gap: 6px; margin-top: 10px; }
  .hero-actions .btn { min-height: 34px; padding: 0 7px; font-size: 10.5px; }
  .hero-actions .btn.primary { grid-column: auto; }
  .hero-side .stat { padding: 7px 8px; }
  .hero-side .stat b { font-size: 19px; }
  .hero-side .stat span { font-size: 9px; }
  .steps { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; margin: 7px 0; }
  .step { padding: 7px 7px; gap: 5px; border-radius: 11px; }
  .step em { width: 17px; height: 17px; font-size: 9px; }
  .step b { font-size: 10px; line-height: 1.3; }
  .step small { display: none; }
  .work-head { padding: 10px 10px 7px; }
  .work-title { min-width: 100%; }
  .work-actions { width: 100%; display: grid; grid-template-columns: repeat(3, 1fr); }
  .work-actions .btn { padding: 0 6px; font-size: 10.5px; }
  .grid-hint { padding: 0 10px 7px; font-size: 9.5px; gap: 7px; }
  .grid-wrap { max-height: calc(100dvh - 352px); min-height: 260px; }
  .grid-foot { padding: 8px 9px; }
  .grid-foot > span { display: none; }
  .edit-grid { grid-template-columns: 1fr; }
  .edit-field.wide { grid-column: auto; }
  .sheet-body { padding: 11px 12px; }
  .sheet-foot { padding-left: 12px; padding-right: 12px; }
  .tail-card { padding: 11px; }
}
</style>
