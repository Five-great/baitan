<script setup>
/**
 * 仓库：最高一级的货源地
 * --------------------------------------------------------------------------
 * 结构：仓库 → 店铺（一个店可挂多个供货仓）→ 代理（虚拟店，只卖货）
 * 这里做三件事：看每个仓库的货值、把货调拨给店铺、看补货建议。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Popup, Button, Dialog } from '@varlet/ui'
import { toCSV, readTableFile, detectMap, splitCatPath } from '../core/csv'
import { barcodeMatch } from '../core/scanner'
import AppIcon from '../components/AppIcon.vue'
import MoneyText from '../components/MoneyText.vue'
import ProductThumb from '../components/ProductThumb.vue'
import SplitSheet from '../components/SplitSheet.vue'
import {
  state, activeStore, warehouses, products, overviewOf, transferToStore, transferToWarehouse, refillList, shareWarehouseCategories,
  allow, saveWarehouse, tip, setStock, touch, addLog, logs,
  deleteWarehouse, storesUsingWarehouse, warehouseOwnerText, downloadText, importWarehouseStock,
  saveExportFile
} from '../store/app'
import { nav, withBusy } from '../store/nav'
import { showNumbers } from '../core/numberSheet'
import { money, money2, fmtQty, fmtTime, r2 } from '../core/units'

const store = computed(() => activeStore.value)
const detailId = ref('')
const splitOpen = ref(false)
const splitLoc = ref(null)
/* 【性能】-仓库明细也用虚拟滚动：一仓 500 款时全量上屏要一秒多，
   现在只渲染可视区十几行，滚动时再换内容。 */
const WH_ROW_H = 62
const WH_VIEW = 14
const whBodyEl = ref(null)
const whScrollTop = ref(0)
const whStart = computed(() => Math.max(0, Math.floor(whScrollTop.value / WH_ROW_H) - 2))
const detailShown = computed(() => (detail.value.lines || []).slice(whStart.value, whStart.value + WH_VIEW))
function onWhScroll (e) { whScrollTop.value = e.target.scrollTop || 0 }

/** 仓库货值太大时格子里放不下：点一下看完整金额与估算依据 */
function showDetailNumbers () {
  const d = detail.value
  const rows = [
    { label: '在仓商品', value: String(d.count) + ' 款' },
    { label: '在仓件数', value: fmtQty(d.lines.reduce((n, l) => n + l.qty, 0), '件') },
    { label: '成本货值', value: money(d.value), hint: '按商品（成本 + 其他成本）× 数量累加' },
    { label: '供货门店', value: detailStores.value.length ? detailStores.value.map(x => x.name).join('、') : '未挂载任何店铺' }
  ]
  showNumbers((detailWh.value ? detailWh.value.name : '仓库') + '·完整数字', rows)
}

const detail = computed(() => detailId.value
  ? overviewOf('warehouse', detailId.value)
  : { lines: [], count: 0, value: 0 })

const mine = computed(() => {
  const ids = store.value ? (store.value.warehouseIds || []) : []
  return warehouses.value.filter(w => ids.includes(w.id)).map(w => ({ w, ov: overviewOf('warehouse', w.id) }))
})
/**
 * 【范围】-「可以挂」的仓库列表
 * 只列「我自己建的、还没挂到这家店」的仓库：
 *   · 共管别人的店 / 代卖别人的店时，不该看到对方没挂给我的仓（那是人家的货架）
 *   · 别人建的仓库本来就不许我挂（挂上去等于用别人的货）
 */
const others = computed(() => {
  const ids = store.value ? (store.value.warehouseIds || []) : []
  const me = state.meta.deviceId || 'local'
  if (store.value && store.value.asAgent) return []
  const out = warehouses.value
    .filter(w => !ids.includes(w.id) && (w.ownerId || me) === me)
    .map(w => ({ w, ov: overviewOf('warehouse', w.id) }))
  return out
})

/* ---------- 仓库作业面板：入库 / 盘点 / 调货，一个面板三种语义 ----------
   【库存】-为什么合成一个面板：明细里再塞几排输入框和按钮，手机上会挤成一团、
            手指点不准，而且"入库"和"盘点"两种语义本来就该二选一，不该并排出现在每一行。
            现在只在点「入库 / 盘点」时才打开这个面板，进来先选这次要做哪种动作。 */
const jobShow = ref(false)
const jobAct = ref('in')           // in 入库（累加） / count 盘点（覆盖） / transfer 调货到店
const jobQty = ref({})
const jobSearch = ref('')
/* 【批量备注】-一次入库/盘点/调货可能有很多款，日志只写统计不够；
   给这批操作留一句备注（例如“供应商到货”“月末盘点”），会一起写进操作日志。 */
const jobNote = ref('')
/* 【备注重设计】-默认收起，点底部“批量备注”才展开；高频原因做成快捷标签，
   既不长期占一行高度，也不用每次重新打字。 */
const jobNoteOpen = ref(false)
const JOB_NOTE_PRESETS = ['供应商到货', '月末盘点', '退货入库', '临时补货']
/* 【键盘】-visualViewport 变矮（手机键盘弹出）时切紧凑头部，不再用固定 media query：
   这样即使浏览器只缩 visualViewport、不改 layout viewport，也能给商品列表腾高度。 */
const jobCompact = ref(false)
function syncJobCompact () {
  const vv = window.visualViewport
  const h = Math.min(window.innerHeight || 9999, vv ? vv.height : 9999)
  jobCompact.value = h < 650
}
/* 【批量】-作业面板勾选 + 统一数量：几百款时逐行点数字太慢，
   勾一批、填一个数、一键套用，才是仓库该有的操作方式 */
const jobSel = ref({})
const jobBulkQty = ref('')
/* 【性能】-虚拟滚动：只渲染可视区十几行，商品库几千款也不会一次挂满 DOM。
   行高固定 64px（缩略图 36 + 上下内边距），滚到哪算到哪。 */
const JOB_ROW_H = 58
const JOB_VIEW = 14
const jobBodyEl = ref(null)
const jobScrollTop = ref(0)

const whName = computed(() => (warehouses.value.find(w => w.id === detailId.value) || {}).name || '仓库')
/** 当前仓里该商品已有的数量 */
const whHave = (pid) => {
  const row = state.collections.stocks.find(s =>
    s.productId === pid && s.locType === 'warehouse' && s.locId === detailId.value)
  return row ? r2(row.qty) : 0
}
/** 当前店里该商品已有的数量：退回仓库时看这个 */
const storeHave = (pid) => {
  const sid = store.value ? store.value.id : ''
  if (!sid) return 0
  const row = state.collections.stocks.find(s =>
    s.productId === pid && s.locType === 'store' && s.locId === sid)
  return row ? r2(row.qty) : 0
}
const jobIsReturn = computed(() => jobAct.value === 'return')
/** 当前作业口径下"手上现有多少"：退回看店存，其余看仓存 */
const jobHave = (pid) => jobIsReturn.value ? storeHave(pid) : whHave(pid)

/* 【反馈】-打开作业面板要遍历商品排货，先走一个"超 300ms 才亮"的遮罩，短则无感 */
function openJob (act = 'in') {
  return withBusy('正在打开仓库作业面板…', () => openJobNow(act))
}
function openJobNow (act = 'in') {
  syncJobCompact()
  jobAct.value = act
  jobQty.value = {}
  jobSel.value = {}
  jobBulkQty.value = ''
  jobSearch.value = ''
  jobNote.value = ''
  jobNoteOpen.value = false
  jobShow.value = true
  jobScrollTop.value = 0
  nextTick(() => { if (jobBodyEl.value) jobBodyEl.value.scrollTop = 0 })
}
function closeJob () {
  jobShow.value = false
  jobQty.value = {}
  jobSel.value = {}
  jobBulkQty.value = ''
  jobNote.value = ''
  jobNoteOpen.value = false
}
/** 切换动作时一并清空数量、勾选和备注，避免把入库备注带到盘点里 */
function pickJobAct (act) {
  jobAct.value = act
  jobQty.value = {}
  jobSel.value = {}
  jobNote.value = ''
  jobNoteOpen.value = false
}
onMounted(() => {
  syncJobCompact()
  window.addEventListener('resize', syncJobCompact)
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncJobCompact)
    window.visualViewport.addEventListener('scroll', syncJobCompact)
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', syncJobCompact)
  if (window.visualViewport) {
    window.visualViewport.removeEventListener('resize', syncJobCompact)
    window.visualViewport.removeEventListener('scroll', syncJobCompact)
  }
})
/* 换动作 / 搜索后列表内容变了，滚回顶部，避免停在空白处 */
watch([jobAct, jobSearch], () => {
  jobScrollTop.value = 0
  nextTick(() => { if (jobBodyEl.value) jobBodyEl.value.scrollTop = 0 })
})

/**
 * 店内见底的商品：一步到位 —— 打开"真有这款货"的仓，直接进调货面板，
 * 搜索框预填这款商品名，光标落在它的数量框上，不用再手动翻找。
 */
function goRefill (r) {
  return withBusy('正在定位要补货的商品…', () => goRefillNow(r))
}
async function goRefillNow (r) {
  const whId = r.bestWh || r.whIds[0]
  if (!whId) { openDetail(''); return }
  detailId.value = whId
  openJob('transfer')
  jobSearch.value = r.product.name
  await nextTick()
  const el = document.querySelector('.job-body .job-row .num-input')
  if (el && el.focus) el.focus()
}

/* 面板里列哪些商品：有货的排前面，其余按商品库顺序；不再截 40 行，全量交给虚拟滚动 */
const jobList = computed(() => {
  const kw = jobSearch.value.trim().toLowerCase()
  const have = products.value.map(p => ({ p, have: jobHave(p.id) }))
  const sorted = have.slice().sort((a, b) => (r2(b.have) > 0 ? 1 : 0) - (r2(a.have) > 0 ? 1 : 0))
  return sorted.filter(l => !kw || l.p.name.toLowerCase().includes(kw) || (l.p.barcode || '').includes(kw))
})
const jobFilled = computed(() => jobList.value.filter(l => {
  const v = jobQty.value[l.p.id]
  return v !== undefined && v !== '' && isFinite(parseFloat(v)) && parseFloat(v) > 0
}))
const jobTotal = computed(() => r2(jobFilled.value.reduce((sum, l) => sum + parseFloat(jobQty.value[l.p.id]), 0)))

/* 【批量】-勾选、全选、统一数量 */
const jobSelCount = computed(() => jobList.value.filter(l => jobSel.value[l.p.id]).length)
const jobAllOn = computed(() => jobList.value.length > 0 && jobList.value.every(l => jobSel.value[l.p.id]))
function toggleAllJobs () {
  const next = {}
  if (!jobAllOn.value) jobList.value.forEach(l => { next[l.p.id] = true })
  jobSel.value = next
}
function clearJobSel () { jobSel.value = {} }
/** 把统一数量套到所有勾选行；没勾就提示，不偷偷改全部 */
function applyBulkQty () {
  const n = parseFloat(jobBulkQty.value)
  if (!jobSelCount.value) { tip('先勾选要处理的商品'); return }
  if (!isFinite(n) || n < 0) { tip('先填一个不小于 0 的数量'); return }
  const next = { ...jobQty.value }
  jobList.value.forEach(l => { if (jobSel.value[l.p.id]) next[l.p.id] = String(n) })
  jobQty.value = next
  tip('已把 ' + n + ' 套到 ' + jobSelCount.value + ' 款')
}
/** 提交范围：勾了只提交勾选的；没勾就提交所有填了数量的（兼容原来的单款用法） */
const jobSubmitList = computed(() => jobSelCount.value
  ? jobFilled.value.filter(l => jobSel.value[l.p.id])
  : jobFilled.value)

/* 虚拟滚动窗口：start 前留 2 行缓冲，避免快速滑动出现白边 */
const jobStart = computed(() => Math.max(0, Math.floor(jobScrollTop.value / JOB_ROW_H) - 2))
const jobVisible = computed(() => jobList.value.slice(jobStart.value, jobStart.value + JOB_VIEW))
function onJobScroll (e) { jobScrollTop.value = e.target.scrollTop || 0 }

/** 行内实时预览：现存 → 处理后的数（没填就不显示） */
function jobAfter (line) {
  const v = parseFloat(jobQty.value[line.p.id])
  if (!isFinite(v) || v <= 0) return null
  if (jobAct.value === 'in') return r2(whHave(line.p.id) + v)
  if (jobAct.value === 'count') return r2(v)
  if (jobAct.value === 'return') return r2(whHave(line.p.id) + v)  // 退回：仓里增加
  return r2(whHave(line.p.id) - v)          // 调货到店：仓里减少
}

const jobHint = computed(() => ({
  in: '补货入库：仓里数量往上加；可勾选多款、统一填数一次入库',
  count: '盘点：直接把数量改成你数出来的数，以本次为准；可勾选多款批量盘',
  transfer: '调货到店：仓里减少、店里增加；可勾选多款一次发过去',
  return: '退回仓库：店里没卖完的货退回仓，店里减少、仓里增加；可批量退回'
}[jobAct.value]))

/* 【反馈】-批量入库/盘点/调货会写多款流水+日志，整页遮罩防连点 */
function submitJob () {
  return withBusy('正在保存仓库作业…', submitJobNow, { immediate: true, min: 400 })
}
function submitJobNow () {
  const rows = jobSubmitList.value
  if (!rows.length) { tip(jobSelCount.value ? '勾选的商品还没填数量' : '先给要处理的商品填上数量'); return }
  const whId = detailId.value
  const acts = []
  let ok = 0, fail = 0
  let sum = 0
  const opStart = state.collections.stockOps.length
  /* 【批量】-同一批操作共用一个 batchId：流水按它归组，日志只留一条汇总；
     行数多到超过日志 opIds 的 120 条上限时，仍能靠 batchId 找回全部明细 */
  const batchId = rows.length > 1 ? 'b-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) : ''
  rows.forEach(l => {
    const n = parseFloat(jobQty.value[l.p.id])
    sum += n
    if (jobAct.value === 'in') {
      setStock(l.p.id, 'warehouse', whId, r2(whHave(l.p.id) + n), { silent: true, reason: 'in', batchId }); ok++
      acts.push(l.p.name + ' +' + fmtQty(n, l.p.unit))
    } else if (jobAct.value === 'count') {
      setStock(l.p.id, 'warehouse', whId, r2(n), { silent: true, reason: 'count', batchId }); ok++
      acts.push(l.p.name + ' → ' + fmtQty(n, l.p.unit))
    } else if (jobAct.value === 'return') {
      if (transferToWarehouse(l.p.id, whId, n, { silent: true, batchId })) {
        ok++; acts.push(l.p.name + ' 退回 ' + fmtQty(n, l.p.unit))
      } else fail++
    } else {
      if (transferToStore(l.p.id, whId, n, { silent: true, batchId })) {
        ok++; acts.push(l.p.name + ' ' + fmtQty(n, l.p.unit))
      } else fail++
    }
  })
  /* 批量入库/盘点/调货会生成多条流水：把 id 收进日志，点日志能落到具体流水上 */
  const opIds = state.collections.stockOps.slice(opStart).map(o => o.id)
  const word = { in: '入库', count: '盘点', transfer: '调货', return: '退回' }[jobAct.value]
  const failText = jobAct.value === 'return' ? '店里不够' : '仓里不够'
  /* 【批量日志】-多款批量只写一条汇总，不再把每一款的「商品名 + 数量」抄进日志，
     也不再让 setStock / 调拨函数各自写一条（它们已传 silent）。
     真实的增减仍在 stockOps 流水里，opIds 全部挂在这条汇总上，点日志能定位。 */
  const title = rows.length === 1 && acts[0]
    ? word + '「' + whName.value + '」：' + acts[0]
    : '批量' + word + '「' + whName.value + '」' + ok + ' 款'
  const note = jobNote.value.trim().slice(0, 40)
  addLog('stock', title + (fail ? '（' + fail + ' 款' + failText + '）' : '') + (note ? ' · 备注：' + note : ''),
    { warehouseId: whId, opIds, batchId, note })
  const unit = rows.length === 1 ? rows[0].p.unit : ''
  tip(word + '：' + ok + ' 款 · ' + fmtQty(r2(sum), unit) + (fail ? '，' + fail + ' 款' + failText : ''))
  closeJob()
}

/* 每个商品在不同仓的库存，调拨面板里给一行输入 */
const qtyInput = ref({})
const newWh = ref({ show: false, name: '', note: '' })

/* 切仓/导入后回到顶部，别停在上一仓的滚动位置 */
function resetWhScroll () {
  whScrollTop.value = 0
  nextTick(() => { if (whBodyEl.value) whBodyEl.value.scrollTop = 0 })
}

/* ---------- 仓库表格导入 ----------
   【口径】两种模式：
     · 盘点导入（覆盖）：表里的数量就是这个仓最后清点出来的数；
     · 入库导入（增加）：表里的数量加到现有库存上。
   匹配规则：先条形码（容错 EAN/UPC 前导零与校验位），再商品名忽略大小写。
   找不到商品的行不写库，单独列出来，别静默丢掉。 */
const whImp = ref({ show: false, fileName: '', rows: [], error: '', mode: 'add' })
const whImpAll = ref(false)
const whExportZero = ref(false)
const whImpValid = computed(() => whImp.value.rows.filter(r => r.productId && !r.err))
const whImpStats = computed(() => {
  const total = whImp.value.rows.length
  const valid = whImpValid.value.length
  return { total, valid, bad: total - valid }
})

function openWhImport () {
  whImp.value = { show: true, fileName: '', rows: [], error: '', mode: 'add' }
  whImpAll.value = false
  whExportZero.value = false
}
function closeWhImport () { whImp.value.show = false }

/** 商品分类：一级/二级/完整路径；仓库表导出和同名商品匹配都用它 */
function catPartsOf (p) {
  const cats = state.collections.categories || []
  const c = cats.find(x => x.id === (p && p.cat))
  if (!c) return { parent: '', leaf: '', path: '' }
  const parent = c.parentId ? cats.find(x => x.id === c.parentId) : null
  return {
    parent: parent ? parent.name : '',
    leaf: c.name,
    path: parent ? parent.name + ' | ' + c.name : c.name
  }
}

async function onWhImportFile (e) {
  const f = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!f) return
  whImp.value.fileName = f.name
  whImp.value.error = ''
  whImp.value.rows = []
  try {
    const data = await readTableFile(f)
    const raw = data.raw || []
    let hIdx = -1
    let map = null
    for (let i = 0; i < Math.min(raw.length, 8); i++) {
      const m = detectMap(raw[i] || [])
      if (m.name != null && m.stock != null) { hIdx = i; map = m; break }
    }
    if (hIdx < 0) throw new Error('认不出表头：至少要有「商品名称」和「数量 / 库存」两列')
    const all = state.collections.products || []
    const byName = new Map()
    all.forEach(p => {
      const k = String(p.name || '').trim().toLowerCase()
      if (!byName.has(k)) byName.set(k, [])
      byName.get(k).push(p)
    })
    const rows = []
    for (let r = hIdx + 1; r < raw.length; r++) {
      const cells = raw[r] || []
      const g = k => String(map[k] == null ? (cells[k] || '') : (cells[map[k]] == null ? '' : cells[map[k]])).trim()
      const name = g('name')
      if (!name || name === '合计' || name === '总计') continue
      const barcode = g('barcode')
      const traceCode = g('traceCode')
      const catRaw = g('cat')
      const catPath = splitCatPath(catRaw)
      const catLeaf = g('cat2') || catPath.leaf
      const catParent = g('cat1') || catPath.parent
      const rawQty = String(map.stock == null ? '' : (cells[map.stock] == null ? '' : cells[map.stock]))
      const qty = Number(rawQty.replace(/[^0-9.-]/g, ''))
      /* 匹配优先级：条形码 → 追溯码 → 唯一同名 → 分类+同名。
         同名商品不硬猜，猜错会把库存改到别的款上。 */
      let p = barcode ? all.find(x => x.barcode && barcodeMatch(x.barcode, barcode)) : null
      if (!p && traceCode) p = all.find(x => x.traceCode && String(x.traceCode).trim() === traceCode)
      if (!p) {
        const same = byName.get(name.toLowerCase()) || []
        if (same.length === 1) p = same[0]
        else if (same.length > 1 && (catLeaf || catParent)) {
          const hit = same.filter(x => {
            const c = catPartsOf(x)
            return (!catLeaf || c.leaf === catLeaf) && (!catParent || c.parent === catParent)
          })
          if (hit.length === 1) p = hit[0]
        }
      }
      const row = {
        line: r + 1, name, qty, productId: p ? p.id : '', unit: p ? p.unit : '',
        cat: p ? catPartsOf(p).path : (catPath.path || ''), err: ''
      }
      if (!p) row.err = (byName.get(name.toLowerCase()) || []).length > 1 ? '同名商品多款，请补条形码/追溯码或分类' : '商品库里没有这个名称/条码'
      else if (!isFinite(qty) || qty < 0) row.err = '数量不是非负数'
      rows.push(row)
    }
    whImp.value.rows = rows
    if (!rows.length) whImp.value.error = '表里没有可读的数据行'
  } catch (err) {
    whImp.value.error = err && err.message ? err.message : '读不出这个文件'
  }
}

/** 同一商品多行：覆盖模式取最后一行，入库模式把数量相加 */
function whImportRows () {
  const map = new Map()
  whImpValid.value.forEach(r => {
    const cur = map.get(r.productId)
    if (!cur) map.set(r.productId, { productId: r.productId, qty: Number(r.qty) })
    else if (whImp.value.mode === 'add') cur.qty = r2(cur.qty + Number(r.qty))
    else cur.qty = Number(r.qty)
  })
  return [...map.values()]
}

function runWhImport () {
  if (!whImpValid.value.length) { tip('没有可导入的行'); return }
  const rows = whImportRows()
  return withBusy(whImp.value.mode === 'count' ? '正在盘点导入…' : '正在入库导入…', async () => {
    const res = importWarehouseStock(detailId.value, rows, whImp.value.mode)
    if (!res) return
    tip((whImp.value.mode === 'count' ? '盘点导入' : '入库导入') + '完成：' + res.ok + ' 款'
      + (whImpStats.value.bad ? '，跳过 ' + whImpStats.value.bad + ' 行' : ''))
    closeWhImport()
    resetWhScroll()
  }, { immediate: true, min: 450 })
}

function closeWhDetail () {
  return withBusy('正在收起仓库明细…', async () => { detailId.value = '' })
}
function openDetail (id) {
  /* 大库打开详情要遍历商品/库存，先给遮罩再算，别让用户以为没点上而连点 */
  return withBusy('正在打开仓库…', async () => {
    detailId.value = id
    resetWhScroll()
    qtyInput.value = {}
  })
}

const moreShow = ref(false)
const sec = ref({ help: false })
/** 这个仓是不是本店挂着的（决定能不能取消挂载） */
const mountedHere = computed(() => !!(detailId.value && store.value && (store.value.warehouseIds || []).includes(detailId.value)))
/** 是不是我建的（只有主人能删仓） */
const isOwner = computed(() => !!detailWh.value && ((detailWh.value.ownerId || (state.meta.deviceId || 'local')) === (state.meta.deviceId || 'local')))

/* 当前明细仓库的记录：归属、被哪些店铺挂着 —— 点开仓库先看清「这是谁的仓、谁在用」 */
const detailWh = computed(() => warehouses.value.find(w => w.id === detailId.value) || null)
const detailStores = computed(() => (detailId.value ? storesUsingWarehouse(detailId.value) : []))
const detailOwner = computed(() => (detailWh.value ? warehouseOwnerText(detailWh.value) : ''))

/**
 * 【导出规则】-库存表：只导当前仓库里真的有货的行，字段固定，
 * 用成本口径算货值（成本 + 其他成本 × 数量），方便和店铺那边的库存表对账。
 * eg: 主仓 · 家里 里 街景胶带整卷 14 卷、成本 8.40 → 行值 117.60
 */
function exportWhStock () {
  return withBusy('正在导出库存表…', exportWhStockNow, { immediate: true, min: 350 })
}
async function exportWhStockNow () {
  const w = detailWh.value
  if (!w) return
  const rows = [[
    '仓库', '商品名称', '一级分类', '二级分类', '分类路径', '条形码', '追溯码', '单位',
    '仓库数量', '成本单价', '成本合计', '成本口径货值'
  ]]
  const lineMap = new Map(detail.value.lines.map(l => [l.product.id, l]))
  /* 盘点时经常要把某个款清成 0；默认只导有货行，打开后连 0 库存商品一起导。 */
  const source = whExportZero.value
    ? products.value.map(p => lineMap.get(p.id) || { product: p, qty: 0, value: 0 })
    : detail.value.lines
  source.forEach(l => {
    const p = l.product
    const c = catPartsOf(p)
    rows.push([
      w.name, p.name, c.parent, c.leaf, c.path,
      p.barcode || '', p.traceCode || '', p.unit || '件',
      Number(l.qty || 0), Number(p.cost || 0).toFixed(2), Number(p.other || 0).toFixed(2),
      Number(l.value || 0).toFixed(2)
    ])
  })
  rows.push(['合计', '', '', '', '', '', '', '', '', '', '', Number(detail.value.value || 0).toFixed(2)])
  const zeroTag = whExportZero.value ? '-含零库存' : ''
  const safeWh = String(w.name || '仓库').replace(/[\\/:*?"<>|]/g, '-')
  const name = '83摊盈助手-仓库库存-' + safeWh + zeroTag + '-' + new Date().toISOString().slice(0, 10) + '.csv'
  const r = await saveExportFile({ name, text: toCSV(rows), mime: 'text/csv;charset=utf-8' })
  addLog('warehouse', '导出仓库库存表：' + w.name + (whExportZero.value ? '（含零库存）' : ''), { warehouseId: w.id })
  if (!r.cloud && r.ok) tip('已导出「' + w.name + '」库存表' + (whExportZero.value ? '（含二级分类与零库存）' : '（含二级分类）'))
  else if (!r.cloud && !r.ok) tip('这个浏览器不让下载，请在浏览器里打开本页', 'error')
  else if (r.cloud && r.ok) tip('库存表已上传，点结果里的链接复制到浏览器下载')
}

/**
 * 仓库库存导入模板：只要「商品名称 + 仓库数量」就能导，其余列用来认货。
 * 三种示例覆盖：有条形码的、同名靠分类区分的、只有名字的新款。
 * 注意「仓库数量」这一列名必须保留：导入端按「数量 / 库存」认列，改名会认不出。
 */
function downloadWhTemplate () {
  const rows = [
    ['商品名称', '条形码', '追溯码', '一级分类', '二级分类', '分类', '单位', '仓库数量'],
    ['街景胶带分装2循', '690000000002', 'B20261201-2', '胶带', '分装', '胶带 | 分装', '份', '3'],
    ['卡通贴纸（混装）', '690000000004', '', '贴纸', '', '贴纸', '张', '40'],
    ['散装和纸胶带', '', 'SC-1218', '散装', '称重', '散装 / 称重', 'kg', '2.5'],
    ['示例 · 只有名称的新款', '', '', '', '', '', '件', '6']
  ]
  downloadText('83摊盈助手-仓库库存导入模板.csv', toCSV(rows))
  tip('仓库库存模板已下载：改「仓库数量」这一列，其他列用来认货')
}

/** 删除仓库：只有所有者能删，且不能被任何店铺挂着（挂着的先去取消挂载） */
async function removeWarehouse () {
  const w = detailWh.value
  if (!w) return
  const used = storesUsingWarehouse(w.id)
  if (used.length) {
    await Dialog({ title: '还有店铺挂着它', message: used.map(s => s.name).join('、') + ' 正在用这个仓库供货。先到店铺里取消挂载，再删。', confirmButtonText: '知道了' })
    return
  }
  const answer = await Dialog({
    title: '删除仓库「' + w.name + '」？',
    message: '仓库里还有 ' + detail.value.count + ' 个商品、成本货值 ' + money(detail.value.value)
      + '，一起清掉。这个仓库没挂任何店铺，所以不影响店里的货。',
    confirmButton: true, cancelButton: true,
    confirmButtonText: '删除', cancelButtonText: '再想想'
  })
  if (answer !== 'confirm') return
  return withBusy('正在删除仓库…', async () => {
    if (deleteWarehouse(w.id)) { detailId.value = '' }
  }, { immediate: true, min: 400 })
}

/* 【反馈】-发放调拨会改两处库存和流水，点一下先罩住 */
function doTransfer (line) {
  return withBusy('正在调拨到本店…', () => doTransferNow(line), { immediate: true, min: 350 })
}
function doTransferNow (line) {
  const n = parseFloat(qtyInput.value[line.product.id])
  if (!(n > 0)) { tip('先填调拨数量'); return }
  if (transferToStore(line.product.id, detailId.value, n)) {
    qtyInput.value[line.product.id] = ''
    tip('已调拨 ' + fmtQty(n, line.product.unit) + ' 到「' + (store.value ? store.value.name : '') + '」')
  }
}

/* 【反馈】-挂载会认领分类、共享商品，大仓可能上百款，必须给遮罩 */
function attach (w) {
  return withBusy('正在把仓库挂到本店…', () => attachNow(w), { immediate: true, min: 350 })
}
function attachNow (w) {
  if (!allow('warehouse:write')) { tip('代理不能改仓库归属'); return }
  if (!store.value) return
  /* 【归属】-只有自己的店 / 别人交我共管的店才能挂仓库；
     代理店（asAgent）是别人的店，我只是代卖，不该能给它挂仓。 */
  if (store.value.asAgent) { tip('这是别人的店，你只是代卖，不能帮它挂仓库', 'error'); return }
  /* 【归属】-仓库有主人：别人建的仓库只能看，不能挂到我的店上（挂了等于用别人的货） */
  if (w.ownerId && w.ownerId !== (state.meta.deviceId || 'local')) {
    tip('这个仓库属于别人，只能看不能挂', 'error'); return
  }
  const st = state.collections.stores.find(x => x.id === store.value.id)
  if (!st) return
  if (!(st.warehouseIds || []).includes(w.id)) {
    st.warehouseIds = [...(st.warehouseIds || []), w.id]
    st.updatedAt = Date.now()
    touch('stores')
    /* 挂上之后，仓库里商品的分类自动认领到本店，商品也会出现在本店商品库（共享） */
    const cats = shareWarehouseCategories(w.id)
    const shared = products.value.filter(p => p.storeId !== st.id).length
    tip('已挂「' + w.name + '」' + (cats ? '，带回 ' + cats + ' 个分类' : '') + (shared ? '、' + shared + ' 个共享商品' : ''))
  }
}

/** 取消挂载：把仓库从本店摘掉（货不动，只是本店不再从它补货）。
 *  删仓库前必须先做这一步 —— 只要还有店挂着，删除就会被拦。 */
function detach (w) {
  return withBusy('正在取消挂载…', () => detachNow(w), { immediate: true, min: 300 })
}
function detachNow (w) {
  if (!allow('warehouse:write')) { tip('代理不能改仓库归属'); return }
  const st = state.collections.stores.find(x => x.id === (store.value ? store.value.id : ''))
  if (!st) return
  const next = (st.warehouseIds || []).filter(id => id !== w.id)
  if (next.length === (st.warehouseIds || []).length) return
  st.warehouseIds = next
  st.updatedAt = Date.now()
  touch('stores')
  addLog('warehouse', '取消挂载：「' + st.name + '」不再从「' + w.name + '」补货', { warehouseId: w.id })
  tip('已取消挂载「' + w.name + '」')
}

function createWh () {
  return withBusy('正在建仓…', createWhNow, { immediate: true, min: 300 })
}
function createWhNow () {
  if (!newWh.value.name.trim()) { tip('仓库名不能空'); return }
  saveWarehouse({ name: newWh.value.name, note: newWh.value.note })
  newWh.value = { show: false, name: '', note: '' }
}

const refills = computed(() => refillList())

/**
 * 【追溯】-最近仓库流水
 * 【口径】现在直接读「库存流水」本身（stockOps），而不是日志里那句摘要：
 *   日志只做映射（一句摘要 + opIds 指回来），事实（商品 / 位置 / 增减 / 原因 / 操作人 / 关联单）都在流水里。
 *   好处是日志不用再抄一遍商品清单，体积更小；点开一行能看到完整的一条。
 */
const opReasonText = {
  count: '盘点（改成实测数量）',
  in: '入库',
  inbound: '入库',
  'import-in': '入库导入',
  'transfer-out': '调拨出仓',
  'transfer-in': '调拨进店',
  sell: '卖出扣减',
  'order-void': '订单作废，还货',
  'order-edit': '改单扣减',
  'order-edit-undo': '改单先还旧货',
  'split-out': '拆卷扣原料',
  'split-in': '拆分产出',
  'return-out': '退仓出店',
  'return-in': '退仓进仓',
  import: '导入库存'
}
function opProductName (id) {
  const p = products.value.find(x => x.id === id)
  return p ? p.name : id
}
function storeNameOf (id) {
  return (state.collections.stores.find(x => x.id === id) || {}).name || ''
}
function whNameOf (id) {
  return (warehouses.value.find(w => w.id === id) || {}).name || ''
}

/** 一条流水 → 展示对象（列表、弹层共用） */
function viewOfOp (o) {
  return {
    id: o.id,
    product: opProductName(o.productId),
    unit: (products.value.find(x => x.id === o.productId) || {}).unit || '件',
    delta: o.delta,
    reason: o.reason,
    reasonText: opReasonText[o.reason] || (o.reason || '库存变动'),
    at: o.at,
    who: o.operatorName || '',
    wh: (warehouses.value.find(w => w.id === (o.locType === 'warehouse' ? o.locId : o.storeId)) || {}).name
      || (o.locType === 'warehouse' ? (o.locId || '') : ''),
    locType: o.locType,
    store: o.locType === 'store' ? storeNameOf(o.locId) : '',
    raw: o,
    merged: false
  }
}

/**
 * 【合并展示】一进一出其实是同一次调拨/退仓产生的两条流水：
 *   transfer-out（仓 -N）+ transfer-in（店 +N）。
 * 数据必须保留两条（合并数据时靠两条各自的增减来对账，删掉就丢事实），
 * 但界面上一行一条更费解，所以这里只在"展示层"成对合并成一条。
 */
const PAIR_TEXT = { transfer: '调拨（仓 → 店）', return: '退仓（店 → 仓）' }

/**
 * 【性能】-仓库流水先按当前店铺收口：
 * 以前这里直接扫全局 stockOps。导入后所有分片都在内存里时，
 * 哪怕当前是小店，也会把大店的 8 万条流水全扫一遍；再对每条做一次全局 find，
 * 就是 8 万 × 8 万的量级，仓库页自然卡死。
 * 现在先用 storeId 过滤（老数据没有 storeId 时，用 locId 判断仓库是否挂在本店）。
 */
const scopeOps = computed(() => {
  const sid = store.value ? store.value.id : ''
  const mounted = new Set((store.value && store.value.warehouseIds) || [])
  const rows = state.collections.stockOps || []
  if (!sid) return rows
  return rows.filter(o => {
    if (o.storeId) return o.storeId === sid
    if (o.locType === 'store') return o.locId === sid
    if (o.locType === 'warehouse') return mounted.has(o.locId)
    return false
  })
})

function pairOf (o, pool) {
  if (!o || o.reason !== 'transfer-out' && o.reason !== 'transfer-in' && o.reason !== 'return-out' && o.reason !== 'return-in') return null
  const kind = o.reason.split('-')[0]
  const mateName = o.reason.endsWith('-out') ? kind + '-in' : kind + '-out'
  /* pool 必传时只在本店流水里找，避免跨店误配，也避免重复扫全局 */
  const mate = (pool || scopeOps.value || []).find(x =>
    x.id !== o.id && x.productId === o.productId && x.reason === mateName &&
    Math.abs(Math.abs(Number(x.delta)) - Math.abs(Number(o.delta))) < 0.001 &&
    Math.abs((x.at || 0) - (o.at || 0)) <= 5000)
  if (!mate) return null
  const out = o.reason.endsWith('-out') ? o : mate
  const inn = out === o ? mate : o
  const from = out.locType === 'warehouse' ? ('仓库「' + whNameOf(out.locId) + '」') : ('店铺「' + storeNameOf(out.locId) + '」')
  const to = inn.locType === 'warehouse' ? ('仓库「' + whNameOf(inn.locId) + '」') : ('店铺「' + storeNameOf(inn.locId) + '」')
  return {
    id: out.id + '+' + inn.id,
    product: opProductName(o.productId),
    delta: Number(inn.delta),
    reason: kind,
    reasonText: '调拨/退仓（一进一出）',
    at: Math.max(out.at || 0, inn.at || 0),
    who: out.operatorName || inn.operatorName || '',
    wh: whNameOf(out.locType === 'warehouse' ? out.locId : inn.locId),
    fromText: from,
    toText: to,
    qty: Math.abs(Number(out.delta)),
    raw: out,
    legs: [out, inn],
    merged: true
  }
}

/* 【批量流水】-日志里的批量汇总 + 流水上的 batchId 是同一批操作的两面：
   日志负责"一句话说明做了什么"，batchId 负责把 N 款流水收成一个展示组。
   旧数据没有 batchId 时，退回用日志 opIds 归组（最多 120 条，历史数据够用）。 */
const batchMeta = computed(() => {
  const byBatch = new Map()
  const byOp = new Map()
  for (const l of logs.value) {
    if (l.type !== 'stock') continue
    const isBatch = !!l.batchId || (Array.isArray(l.opIds) && l.opIds.length > 1 && /款|批量/.test(l.text || ''))
    if (!isBatch) continue
    const meta = {
      id: l.id,
      batchId: l.batchId || '',
      text: l.text || '批量操作',
      at: Number(l.at) || 0,
      whId: l.warehouseId || '',
      who: l.operatorName || '',
      opIds: Array.isArray(l.opIds) ? l.opIds : []
    }
    if (meta.batchId) byBatch.set(meta.batchId, meta)
    meta.opIds.forEach(id => byOp.set(id, meta))
  }
  return { byBatch, byOp }
})

/** 一批流水 → 一行汇总；items 按商品聚合，调拨的两条出/入不会重复列出 */
function viewBatch (meta, members) {
  const byPid = new Map()
  let whId = meta.whId || ''
  let who = meta.who || ''
  let at = meta.at || 0
  for (const m of members) {
    at = Math.max(at, Number(m.at) || 0)
    if (!who && m.operatorName) who = m.operatorName
    if (!whId && m.locType === 'warehouse') whId = m.locId
    const v = viewOfOp(m)
    let it = byPid.get(m.productId)
    if (!it) {
      it = { product: v.product, unit: v.unit, qty: 0, move: '', hasWh: false, hasStore: false, whOut: false }
      byPid.set(m.productId, it)
    }
    it.qty = Math.max(it.qty, Math.abs(Number(m.delta) || 0))
    if (m.locType === 'warehouse') { it.hasWh = true; if (Number(m.delta) < 0) it.whOut = true }
    if (m.locType === 'store') it.hasStore = true
  }
  for (const it of byPid.values()) {
    it.move = it.hasWh && it.hasStore
      ? (it.whOut ? '仓 → 店' : '店 → 仓')
      : (it.hasWh ? '仓库' : '店铺')
  }
  return {
    id: 'batch:' + (meta.batchId || meta.id),
    batch: true,
    text: meta.text,
    product: '批量操作 · ' + byPid.size + ' 款',
    count: byPid.size,
    at,
    who,
    wh: whId ? whNameOf(whId) : '',
    reasonText: '批量操作',
    items: [...byPid.values()],
    legs: members,
    raw: members[0] || null,
    merged: false
  }
}

const recentOps = computed(() => {
  const opRelevant = o => o.locType === 'warehouse' ||
    String(o.reason || '').indexOf('transfer') >= 0 ||
    String(o.reason || '').indexOf('return') >= 0
  const { byBatch, byOp } = batchMeta.value
  /* 批量的成员可能很多（500 款 × 2 条调拨流水），但仍只占一行；
     非批量流水仍只保留最近 20 条，避免扫 8 万条后排序。 */
  const groups = new Map()
  const latest = []
  for (const o of scopeOps.value) {
    if (!opRelevant(o)) continue
    let meta = o.batchId ? byBatch.get(o.batchId) : null
    if (!meta) meta = byOp.get(o.id)
    if (meta) {
      const key = meta.batchId || meta.id
      let g = groups.get(key)
      if (!g) { g = { meta, members: [] }; groups.set(key, g) }
      g.members.push(o)
      continue
    }
    let at = Number(o.at) || 0
    if (latest.length >= 20 && at <= (Number(latest[19].at) || 0)) continue
    let i = latest.length
    while (i > 0 && (Number(latest[i - 1].at) || 0) < at) i--
    if (i >= 20) continue
    latest.splice(i, 0, o)
    if (latest.length > 20) latest.pop()
  }

  /* 【旧数据兜底】-老版本批量入库/盘点没有 batchId，也没有一条汇总日志，
     仓库流水里会留下"同原因、同仓、同操作人、同一分钟"的一串单品记录。
     这里把它们合成一条（只限入库/盘点类），点开仍能看到每一款；
     新数据有 batchId，走上面的精确分组，不受这个兜底影响。 */
  const legacyMap = new Map()
  const pairMap = new Map()
  const pairSeen = new Set()
  const singles = []
  for (const o of latest) {
    if (o.reason === 'count' || o.reason === 'inbound' || o.reason === 'import-in') {
      const key = [o.reason, o.locType, o.locId, o.operatorId || o.operatorName || '', Math.floor((Number(o.at) || 0) / 60000)].join('|')
      let g = legacyMap.get(key)
      if (!g) { g = { meta: null, members: [] }; legacyMap.set(key, g) }
      g.members.push(o)
      continue
    }
    const pair = pairOf(o, latest)
    if (!pair) { singles.push(o); continue }
    if (pairSeen.has(pair.id)) continue
    pairSeen.add(pair.id)
    const pOut = pair.legs.find(x => x.reason && x.reason.endsWith('-out')) || pair.legs[0]
    const key = [pair.reason, pOut.locType, pOut.locId,
      pOut.operatorId || pOut.operatorName || '', Math.floor((Number(pair.at) || 0) / 60000)].join('|')
    let g = pairMap.get(key)
    if (!g) { g = { pair, members: [] }; pairMap.set(key, g) }
    g.members.push(...pair.legs)
  }
  const entries = []
  for (const g of groups.values()) {
    if (!g.members.length) continue
    let at = g.meta.at || 0
    for (const x of g.members) at = Math.max(at, Number(x.at) || 0)
    entries.push({ at, batch: viewBatch(g.meta, g.members) })
  }
  for (const g of legacyMap.values()) {
    const first = g.members[0]
    if (!first) continue
    if (g.members.length > 1) {
      const meta = {
        id: 'legacy:' + first.reason + ':' + first.locId + ':' + (first.at || 0),
        batchId: '', text: opReasonText[first.reason] || '库存操作',
        at: Math.max(...g.members.map(x => Number(x.at) || 0)),
        whId: first.locType === 'warehouse' ? first.locId : '',
        who: first.operatorName || '',
        opIds: []
      }
      entries.push({ at: meta.at, batch: viewBatch(meta, g.members) })
    } else singles.push(first)
  }
  for (const g of pairMap.values()) {
    const pair = g.pair
    const products = new Set(g.members.map(x => x.productId))
    if (products.size > 1) {
      const meta = {
        id: 'legacy-pair:' + pair.id,
        batchId: '', text: pair.reason === 'return' ? '退仓（店 → 仓）' : '调拨（仓 → 店）',
        at: pair.at, whId: pair.wh ? '' : '', who: pair.who, opIds: []
      }
      entries.push({ at: pair.at, batch: viewBatch(meta, g.members) })
    } else entries.push({ at: pair.at, view: pair })
  }
  for (const o of singles) entries.push({ at: Number(o.at) || 0, raw: o })
  entries.sort((a, b) => b.at - a.at)

  const seen = new Set()
  const rows = []
  for (const e of entries) {
    if (e.batch) {
      rows.push(e.batch)
      e.batch.legs.forEach(x => seen.add(x.id))
    } else if (e.view) {
      rows.push(e.view)
      e.view.legs.forEach(x => seen.add(x.id))
    } else {
      const o = e.raw
      if (seen.has(o.id)) continue
      const pair = pairOf(o, latest)
      if (pair) {
        pair.legs.forEach(x => seen.add(x.id))
        rows.push(pair)
      } else {
        seen.add(o.id)
        rows.push(viewOfOp(o))
      }
    }
    if (rows.length >= 8) break
  }
  /* 日志跳转带来的那条如果不在最近 8 条里，放到最前面，保证「点了能看到」 */
  if (focusOpId.value && !seen.has(focusOpId.value)) {
    const raw = scopeOps.value.find(x => x.id === focusOpId.value)
    if (raw) {
      const meta = raw.batchId ? byBatch.get(raw.batchId) : byOp.get(raw.id)
      if (meta) {
        const members = scopeOps.value.filter(x => (meta.batchId ? x.batchId === meta.batchId : meta.opIds.includes(x.id)))
        rows.unshift(viewBatch(meta, members))
      } else {
        rows.unshift(pairOf(raw, scopeOps.value) || viewOfOp(raw))
      }
    }
  }
  return rows.slice(0, 8)
})
const openOp = ref(null)
/* 从日志跳过来时要定位的那条流水：不用弹层盖住页面，直接滚到「最近的仓库流水」并高亮 */
const focusOpId = ref('')
const focusOp = computed(() => {
  if (!focusOpId.value) return null
  const raw = (state.collections.stockOps || []).find(x => x.id === focusOpId.value)
  if (!raw) return null
  return pairOf(raw) || viewOfOp(raw)
})

/* 【跳转】-「我的 → 操作日志」里点仓库那一条：
   打开这个仓 → 滚到仓库流水列表 → 高亮那条。以前是直接弹出流水详情，
   用户得先关掉弹层才看得到下面的流水，容易以为跳错页。 */
watch(() => nav.pendingWarehouseId, id => {
  if (!id) return
  const opId = nav.pendingOpId
  nav.pendingWarehouseId = ''
  nav.pendingOpId = ''
  /* 有 opId 是「从日志追一条流水」：只滚到下面的流水列表并高亮，
     不打开仓库详情弹层（那层会盖住流水，用户还得先关一次，等于白跳）。 */
  if (!opId) {
    const w = warehouses.value.find(x => x.id === id)
    if (w) detailId.value = w.id
  } else {
    focusOpId.value = opId
    nextTick(() => {
      const el = document.getElementById('wh-op-detail') || document.getElementById('wh-log')
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }
}, { immediate: true })
/* 【口径】顶部合计只算「挂到当前店铺」的供货仓：
   没挂载的仓库是别人家的货架，里面的货不算给这家店，也不该挤进本店仓库货值。
   （全仓明细在打开某个仓库时看，那里才按整个仓库算。） */
const allWh = computed(() => {
  const rows = mine.value
  return {
    count: rows.length,
    value: r2(rows.reduce((s, x) => s + x.ov.value, 0)),
    lines: rows.reduce((s, x) => s + x.ov.count, 0),
    unmounted: others.value.length
  }
})
</script>

<template>
  <div class="page">
    <div class="topbar">
      <div>
        <div class="title">仓库</div>
        <div class="sub">货先进仓，再按天发放到店</div>
      </div>
      <div class="spacer" />
      <button class="icon-btn" aria-label="新增仓库" @click="newWh.show = true"><AppIcon name="plus" :size="18" /></button>
    </div>

    <!-- 汇总：一个主数（总货值）+ 两个辅数，不做三格平均排版 -->
    <div class="wh-sum">
      <div class="sum-main">
        <span>本店供货仓货值</span>
        <b class="tnum"><em>¥</em>{{ ' ' }}<MoneyText :value="allWh.value" label="本店供货仓货值" hint="只算挂到当前店铺的供货仓，按「成本 + 其他成本 × 数量」累加；未挂载仓库不计入" /></b>
      </div>
      <div class="sum-side">
        <div><span>在库商品</span><b class="tnum">{{ allWh.lines }}</b></div>
        <div><span>供货仓</span><b class="tnum">{{ allWh.count }}</b></div>
      </div>
    </div>

    <div class="sec-head">
      <h2>{{ store ? store.name : '' }} 的供货仓</h2><div class="line" /><span class="hint">{{ mine.length }} 个</span>
    </div>
    <div class="wh-grid">
      <button v-for="x in mine" :key="x.w.id" class="prod wh-card" @click="openDetail(x.w.id)">
        <div class="wh-top">
          <span class="wh-ico"><AppIcon name="layers" :size="16" /></span>
          <span class="wtag">{{ warehouseOwnerText(x.w) }}</span>
        </div>
        <b class="wh-name">{{ x.w.name }}</b>
        <div class="wh-value tnum"><MoneyText :value="x.ov.value" :label="x.w.name + '·成本货值'" hint="按成本算，不是能卖多少钱" /></div>
        <div class="wh-foot">
          <span>{{ x.ov.count }} 款在库</span>
          <span class="dot">·</span>
          <span>{{ storesUsingWarehouse(x.w.id).length }} 店在用</span>
        </div>
      </button>
    </div>
    <div v-if="!mine.length" class="empty">
      <b>本店还没有供货仓</b>下面挂一个仓库上来，就能从仓里往店里发货
    </div>

    <template v-if="others.length">
      <div class="sec-head"><h2>未挂载的仓库</h2><div class="line" /><span class="hint">不计入本店库存</span></div>
      <div class="card">
        <div v-for="x in others" :key="x.w.id" class="row" @click="openDetail(x.w.id)">
          <span class="ico"><AppIcon name="layers" :size="18" /></span>
          <span class="txt">
            <b>{{ x.w.name }}</b>
            <span>{{ x.ov.count }} 款在库 · <MoneyText :value="x.ov.value" :label="x.w.name + '·成本货值'" /> · {{ storesUsingWarehouse(x.w.id).length ? storesUsingWarehouse(x.w.id).length + ' 家店在用' : '没有店铺在用' }}</span>
          </span>
          <span class="right">
            <button class="chip" :data-on="true" @click.stop="attach(x.w)">挂到本店</button>
          </span>
        </div>
      </div>
    </template>

    <template v-if="refills.length">
      <div class="sec-head"><h2>该往下发的货</h2><div class="line" /><span class="hint">店内见底</span></div>
      <div class="card">
        <!-- 【范围】-点一行直接进"真的有这款货"的仓，并把面板搜到这件商品上（光标落在数量框） -->
        <div v-for="r in refills" :key="r.product.id" class="row" @click="goRefill(r)">
          <span class="ico amber"><AppIcon name="alert" :size="18" /></span>
          <span class="txt">
            <b>{{ r.product.name }}</b>
            <span>店内剩 {{ fmtQty(r.store, r.product.unit) }} · 仓里还有 {{ fmtQty(r.whTotal, r.product.unit) }}</span>
          </span>
          <span class="right go">去调拨<AppIcon name="chev" :size="14" /></span>
        </div>
      </div>
    </template>

    <!-- 从日志点进来的那条流水：直接在上方展开完整详情，不用再弹层、也不用先关什么 -->
    <div v-if="focusOp" id="wh-op-detail" class="card op-focus">
      <div class="of-head">
        <span class="of-tag">来自日志</span>
        <b>{{ focusOp.product }} · {{ focusOp.delta > 0 ? '+' : '' }}{{ focusOp.delta }}</b>
        <button class="icon-btn" aria-label="收起流水详情" @click="focusOpId = ''"><AppIcon name="close" :size="16" /></button>
      </div>
      <div class="of-body">
        <div class="kv"><span>原因</span><b>{{ focusOp.reasonText }}</b></div>
        <div v-if="focusOp.merged" class="kv"><span>去向</span><b>{{ focusOp.fromText }} → {{ focusOp.toText }}</b></div>
        <div v-else class="kv"><span>位置</span><b>{{ focusOp.locType === 'warehouse' ? '仓库 · ' + (focusOp.wh || '—') : '店铺 · ' + (focusOp.wh || '本店') }}</b></div>
        <div class="kv"><span>操作人</span><b>{{ focusOp.who || '本机' }}</b></div>
        <div class="kv"><span>时间</span><b>{{ fmtTime(focusOp.at) }}</b></div>
        <div class="kv"><span>流水号</span><b class="brk">{{ focusOp.merged ? focusOp.legs.map(l => l.id).join(' / ') : focusOp.id }}</b></div>
      </div>
    </div>

    <template v-if="recentOps.length">
      <div class="sec-head" id="wh-log"><h2>最近的仓库流水</h2><div class="line" /><span class="hint">可追溯</span></div>
      <div class="card">
        <div v-for="o in recentOps" :key="o.id" class="row op tappable"
             :class="{ hl: focusOpId && (o.id === focusOpId || (o.legs && o.legs.some(x => x.id === focusOpId))) }"
             @click="openOp = o">
          <span class="ico"><AppIcon name="log" :size="17" /></span>
          <span class="txt">
            <b v-if="o.batch">{{ o.text }}</b>
            <b v-else>{{ o.product }}　<span class="op-delta" :class="{ minus: o.delta < 0 }">{{ o.delta > 0 ? '+' : '' }}{{ o.delta }}</span></b>
            <span v-if="o.batch">{{ o.count }} 款 · {{ o.wh || '本店' }} · {{ o.who || '本机' }} · {{ fmtTime(o.at) }}<span class="hint">　点开看明细</span></span>
            <span v-else-if="o.merged">{{ o.fromText }} → {{ o.toText }} · 操作人 {{ o.who || '本机' }} · {{ fmtTime(o.at) }}</span>
            <span v-else>{{ o.reasonText }} · {{ o.wh || '本店' }} · {{ o.who || '本机' }} · {{ fmtTime(o.at) }}</span>
          </span>
          <span class="right"><AppIcon name="chev" :size="14" /></span>
        </div>
      </div>
    </template>

    <button class="how-toggle" @click="sec.help = !sec.help">
      <AppIcon name="list" :size="15" />
      <span>仓库怎么用</span>
      <AppIcon :name="sec.help ? 'minus' : 'plus'" :size="14" />
    </button>
    <div v-if="sec.help" class="card how-card">
      <div class="how"><b>1</b><span>买回来的货先进仓库，「入库」是在原有数量上累加，「盘点」是直接改成你数出来的数。</span></div>
      <div class="how"><b>2</b><span>出摊前把今天要卖的量「发放」到店铺，店内库存才是能卖的量。</span></div>
      <div class="how"><b>3</b><span>调拨是整笔成功的：仓里不够就整笔拒绝，不会半路少货。</span></div>
      <div class="how"><b>4</b><span>一家店的商品总数 = 店内 + 已挂载仓库的货；没挂载的仓库，里面的同款货不算给这家店。</span></div>
    </div>

    <!-- 一条库存流水的完整详情：日志只留摘要，事实在这里 -->
    <var-popup class="wh-sheet wh-fill" :show="!!openOp" position="bottom" @update:show="v => { if (!v) openOp = null }">
      <div class="sheet op-sheet">
        <div class="drag" />
        <header class="sheet-head">
          <div>
            <div class="t">库存流水</div>
            <div class="s">合并数据时按这里的增减相加，不看快照</div>
          </div>
          <button class="icon-btn" aria-label="关闭" @click="openOp = null"><AppIcon name="close" :size="18" /></button>
        </header>
        <div v-if="openOp" class="ops-detail">
          <template v-if="openOp.batch">
            <div class="kv"><span>操作</span><b>{{ openOp.text }}</b></div>
            <div class="kv"><span>商品</span><b>{{ openOp.count }} 款</b></div>
            <div class="kv"><span>原因</span><b>{{ openOp.reasonText }}</b></div>
            <div class="kv"><span>位置</span><b>{{ openOp.wh || '—' }}</b></div>
            <div class="kv"><span>操作人</span><b>{{ openOp.who || '本机' }}</b></div>
            <div class="kv"><span>时间</span><b>{{ fmtTime(openOp.at) }}</b></div>
            <div class="batch-lines">
              <div v-for="(it, i) in openOp.items" :key="i" class="batch-line">
                <span class="nm">{{ it.product }}</span>
                <span class="qt tnum">{{ fmtQty(it.qty, it.unit) }}</span>
                <span class="mv">{{ it.move }}</span>
              </div>
            </div>
            <p class="kv-hint">这里是这批操作涉及的全部商品；原始流水仍按款保留，合并数据时用它们对账。</p>
          </template>
          <template v-else>
            <div class="kv"><span>商品</span><b>{{ openOp.product }}</b></div>
            <div class="kv"><span>变动</span><b :class="{ minus: openOp.delta < 0 }">{{ openOp.delta > 0 ? '+' : '' }}{{ openOp.delta }}</b></div>
            <div class="kv"><span>原因</span><b>{{ openOp.reasonText }}（{{ openOp.reason }}）</b></div>
            <template v-if="openOp.merged">
              <div class="kv"><span>去向</span><b>{{ openOp.fromText }} → {{ openOp.toText }}</b></div>
              <div class="kv"><span>数量</span><b>{{ openOp.qty }}（两条流水，数据各自留着）</b></div>
            </template>
            <div v-else class="kv"><span>位置</span><b>{{ openOp.locType === 'warehouse' ? '仓库 · ' : '店铺 · ' }}{{ openOp.wh || '—' }}</b></div>
            <div class="kv"><span>操作人</span><b>{{ openOp.who || '本机' }}</b></div>
            <div class="kv"><span>时间</span><b>{{ fmtTime(openOp.at) }}</b></div>
            <div class="kv"><span>关联</span><b>{{ openOp.raw.refId || '—' }}</b></div>
            <div class="kv"><span>流水号</span><b>{{ openOp.merged ? openOp.legs.map(l => l.id).join(' / ') : openOp.id }}</b></div>
            <p class="kv-hint">这一条是库存变动的原始记录：谁、在哪、动了多少、因为哪一单。日志里只留一句摘要指向它。</p>
          </template>
        </div>
      </div>
    </var-popup>

    <!-- 仓库明细 -->
    <var-popup class="wh-sheet wh-fill" :show="!!detailId" position="bottom" @update:show="v => { if (!v) closeWhDetail() }">
      <div class="sheet">
        <div class="drag" />
        <header class="sheet-head wh-head">
          <div class="wh-title">
            <b>{{ detailWh ? detailWh.name : '仓库' }}</b>
            <span class="wtag">{{ detailOwner }}</span>
          </div>
          <button class="icon-btn" aria-label="关闭" @click="closeWhDetail"><AppIcon name="close" :size="18" /></button>
        </header>

        <button class="wh-stats tappable" @click="showDetailNumbers">
          <div><span>在仓商品</span><b class="tnum">{{ detail.count }}</b></div>
          <div><span>成本货值</span><b class="tnum">{{ money(detail.value) }}</b></div>
          <div><span>供货门店</span><b>{{ detailStores.length ? detailStores.length + ' 家' : '未挂载' }}</b></div>
        </button>

        <div class="wh-acts">
          <button v-if="allow('stock:write')" class="act" @click="splitLoc = { type: 'warehouse', id: detailId }; splitOpen = true">
            <AppIcon name="split" :size="15" />分装
          </button>
          <button v-if="allow('stock:write')" class="act jade" @click="openJob('in')">
            <AppIcon name="box" :size="15" />入库 / 盘点
          </button>
          <button v-if="allow('stock:write')" class="act" @click="openWhImport"><AppIcon name="table" :size="15" />库存表</button>
          <button v-else class="act" :disabled="!!nav.busy" @click="exportWhStock"><AppIcon name="download" :size="15" />{{ nav.busy ? '正在导出…' : '导出库存表' }}</button>
          <button class="icon-btn" aria-label="更多" @click="moreShow = true"><AppIcon name="dots" :size="18" /></button>
        </div>
        <p v-if="!mountedHere" class="hint" style="padding:0 16px 8px;line-height:1.6">
          这个仓没挂到本店：上面的数字是<b>整仓口径</b>，不计入本店「供货仓货值」。
        </p>
        <div v-if="detailStores.length" class="wh-supply">
          <span>供货给</span>
          <span v-for="s2 in detailStores" :key="s2.id" class="store-tag">{{ s2.name }}</span>
        </div>

        <div ref="whBodyEl" class="sheet-body wh-body" @scroll="onWhScroll">
          <div v-if="!detail.lines.length" class="empty">
            <b>这个仓库是空的</b>点上面「入库 / 盘点」，把商品和数量记进来
            <div style="margin-top:10px" v-if="allow('stock:write')">
              <button class="chip" :data-on="true" @click="openJob('in')">去入库</button>
            </div>
          </div>
          <div v-else class="wh-vlist" :style="{ height: detail.lines.length * WH_ROW_H + 'px' }">
            <div class="wh-vwin" :style="{ transform: 'translateY(' + whStart * WH_ROW_H + 'px)' }">
              <div v-for="l in detailShown" :key="l.product.id" class="wh-line">
                <ProductThumb :product="l.product" :size="40" />
                <div class="meta">
                  <b>{{ l.product.name }}</b>
                  <span class="tnum">成本 {{ money((l.product.cost || 0) + (l.product.other || 0)) }} / {{ l.product.unit || '件' }}</span>
                </div>
                <div class="qty"><b class="tnum">{{ l.qty }}</b><span>{{ l.product.unit || '件' }}</span></div>
                <!-- 【界面】-明细页只做「调货」一件事：入库/盘点进专门的面板，不在这里挤一行按钮 -->
                <div v-if="allow('stock:write')" class="ops">
                  <input v-model="qtyInput[l.product.id]" class="num-input tiny" type="number" step="0.01" placeholder="数" />
                  <button class="send" @click="doTransfer(l)">发放</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </var-popup>

    <!-- 仓库操作：取消挂载 / 删除（低频动作收进这里，别把明细头挤爆） -->
    <var-popup class="wh-sheet" :show="moreShow" position="bottom" @update:show="v => moreShow = v">
      <div class="sheet" style="height:auto">
        <div class="drag" />
        <header class="sheet-head"><b>仓库操作</b>
          <button class="icon-btn" aria-label="关闭" @click="moreShow = false"><AppIcon name="close" :size="18" /></button>
        </header>
        <div class="card" style="margin:0 16px calc(16px + env(safe-area-inset-bottom))">
          <button v-if="mountedHere" class="row" @click="moreShow = false; detach(detailWh)">
            <span class="ico"><AppIcon name="link" :size="18" /></span>
            <span class="txt"><b>取消挂载</b><span>本店不再从它补货，仓里的货不动</span></span>
          </button>
          <button v-if="isOwner && allow('warehouse:write')" class="row" @click="moreShow = false; removeWarehouse()">
            <span class="ico clay"><AppIcon name="trash" :size="18" /></span>
            <span class="txt"><b style="color:var(--clay)">删除仓库</b><span>仅能删自己建的、且没有任何店铺挂着</span></span>
          </button>
          <div v-if="!mountedHere && !(isOwner && allow('warehouse:write'))" class="empty" style="padding:16px">这个仓库没有可以做的操作</div>
        </div>
      </div>
    </var-popup>

    <SplitSheet v-model:show="splitOpen" :default-loc="splitLoc" />

    <!-- 库存表格：导出对账 + 导入（入库 / 盘点）放在同一个面板里，操作条不再堆两个按钮 -->
    <var-popup class="wh-sheet wh-fill" :show="whImp.show" position="bottom" @update:show="v => { if (!v) closeWhImport() }">
      <div class="sheet wh-imp-sheet">
        <header class="sheet-head">
          <div>
            <b>仓库库存导入导出</b>
            <div class="hint">仓库 · {{ whName }} · 先导出改数量，或下载模板填好导回</div>
          </div>
          <button class="icon-btn" aria-label="关闭" @click="closeWhImport"><AppIcon name="close" :size="18" /></button>
        </header>
        <div class="sheet-body">
          <button class="wh-export-card" @click="exportWhStock">
            <span class="ico"><AppIcon name="download" :size="18" /></span>
            <span class="txt">
              <b>导出仓库库存表（CSV）</b>
              <span>含分类、条码、追溯码和成本；用 Excel/WPS 改完数量可原样导回</span>
            </span>
            <AppIcon name="chev" :size="15" />
          </button>
          <div class="wh-export-opt">
            <span><b>连零库存商品一起导出</b><small>盘点时把没货的款也清成 0，适合整仓核对</small></span>
            <var-switch :model-value="whExportZero" :size="18" @update:model-value="v => whExportZero = !!v" />
          </div>

          <div class="field-label" style="margin-top:16px">导入方式</div>
          <div class="wh-mode-grid">
            <button class="wh-mode" :data-on="whImp.mode === 'add'" @click="whImp.mode = 'add'">
              <b>按表补货</b>
              <span>表里数量加到现有库存，适合新到货</span>
            </button>
            <button class="wh-mode" :data-on="whImp.mode === 'count'" @click="whImp.mode = 'count'">
              <b>按表盘点</b>
              <span>表里数量直接覆盖，适合盘完一次改对</span>
            </button>
          </div>
          <div class="wh-imp-tip">
            <p class="hint">同一商品多行：{{ whImp.mode === 'add' ? '数量相加' : '取最后一行' }}。优先按条形码 / 追溯码匹配，同名商品请带上分类。</p>
          </div>

          <button class="wh-tpl" type="button" @click="downloadWhTemplate">
            <span class="ico"><AppIcon name="download" :size="16" /></span>
            <span class="txt">
              <b>下载仓库库存模板</b>
              <span>8 列 + 4 条示例，只改「仓库数量」；没有货的款写 0</span>
            </span>
            <span class="tag">CSV</span>
          </button>

          <label class="wh-imp-drop">
            <input type="file" accept=".xlsx,.xls,.csv,text/csv" style="display:none" @change="onWhImportFile" />
            <span class="ico"><AppIcon name="upload" :size="18" /></span>
            <span class="txt">
              <b>{{ whImp.fileName || '选择 CSV / Excel 库存表' }}</b>
              <span>支持 .xlsx / .xls / .csv；至少要有「商品名称」和「仓库数量（或库存）」</span>
            </span>
            <span class="act">选文件</span>
          </label>

          <p v-if="whImp.error" class="banner" style="margin-top:12px;background:var(--clay-soft);color:var(--clay)">
            <AppIcon name="alert" :size="16" />{{ whImp.error }}
          </p>

          <template v-if="whImp.rows.length">
            <div class="wh-imp-sum">
              读到 <b>{{ whImpStats.total }}</b> 行 · 可导入 <b>{{ whImpStats.valid }}</b> 款
              <span v-if="whImpStats.bad" style="color:var(--clay)"> · {{ whImpStats.bad }} 行会跳过</span>
            </div>
            <div class="wh-imp-list">
              <div v-for="r in (whImpAll ? whImp.rows : whImp.rows.slice(0, 8))" :key="r.line" class="wh-imp-row">
                <span class="nm"><b>{{ r.name }}</b><small>{{ r.cat || '未分类' }}</small></span>
                <span class="qt tnum">{{ isFinite(r.qty) ? r.qty : '—' }} {{ r.unit }}</span>
                <span class="st" :class="{ bad: r.err }">{{ r.err || '可导入' }}</span>
              </div>
              <button v-if="whImp.rows.length > 8" class="wh-imp-more" @click="whImpAll = !whImpAll">
                {{ whImpAll ? '收起，只看前 8 行' : '查看全部 ' + whImp.rows.length + ' 行' }}
              </button>
            </div>
          </template>
        </div>
        <footer class="wh-imp-foot">
          <button class="btn ghost" @click="closeWhImport">取消</button>
          <button class="btn jade" :disabled="!whImpValid.length" @click="runWhImport">
            {{ whImp.mode === 'count' ? '确认按表盘点' : '确认按表补货' }}
          </button>
        </footer>
      </div>
    </var-popup>

    <!-- 仓库作业：补货入库 / 盘点 / 调货，一个面板三种语义，都能一次填多款（明细页只保留调拨） -->
    <var-popup class="wh-sheet wh-fill job-fill" :class="{ 'job-compact': jobCompact }" :show="jobShow" position="bottom" @update:show="v => jobShow = v">
      <div class="sheet job-sheet" :class="{ compact: jobCompact }">
        <div class="drag" />
        <header class="sheet-head job-head">
          <div style="min-width:0">
            <b>{{ jobAct === 'transfer' ? '调货到店' : (jobAct === 'count' ? '盘点' : '补货入库') }} · {{ whName }}</b>
            <div class="hint">{{ jobHint }}</div>
          </div>
          <button class="icon-btn" aria-label="关闭" @click="closeJob"><AppIcon name="close" :size="18" /></button>
        </header>
        <div class="seg seg4">
          <button :data-on="jobAct === 'in'" @click="pickJobAct('in')">补货入库 <em>+</em></button>
          <button :data-on="jobAct === 'count'" @click="pickJobAct('count')">盘点 <em>=</em></button>
          <button :data-on="jobAct === 'transfer'" @click="pickJobAct('transfer')">调货到店</button>
          <button :data-on="jobAct === 'return'" @click="pickJobAct('return')">退回仓库</button>
        </div>
        <div class="job-search">
          <AppIcon name="search" :size="16" />
          <input v-model="jobSearch" placeholder="搜商品名或条码" />
        </div>

        <!-- 【批量】-先勾选再统一填数字；没勾时仍然可以像以前一样逐行填 -->
        <div class="job-tool">
          <button class="job-all" :data-on="jobAllOn" @click="toggleAllJobs">
            <span class="job-tick">{{ jobAllOn ? '✓' : '' }}</span><span>{{ jobAllOn ? '取消全选' : '全选' }}</span>
          </button>
          <span class="job-sel-n">已选 <b>{{ jobSelCount }}</b> 款</span>
          <div class="job-bulk">
            <input v-model="jobBulkQty" class="num-input tiny" type="number" step="0.01" placeholder="统一数量" />
            <button @click="applyBulkQty">填入已选</button>
          </div>
        </div>

        <div ref="jobBodyEl" class="sheet-body job-body" @scroll="onJobScroll">
          <div v-if="!jobList.length" class="empty"><b>没找到商品</b>换个关键词，或先去「商品」页新建</div>
          <div v-else class="job-vlist" :style="{ height: jobList.length * JOB_ROW_H + 'px' }">
            <div class="job-vwin" :style="{ transform: 'translateY(' + jobStart * JOB_ROW_H + 'px)' }">
              <div v-for="l in jobVisible" :key="l.p.id" class="job-row">
                <input v-model="jobSel[l.p.id]" class="job-check" type="checkbox" :aria-label="'选择 ' + l.p.name" />
                <ProductThumb :product="l.p" :size="36" />
                <div class="job-meta">
                  <b>{{ l.p.name }}</b>
                  <span class="tnum">
                    <template v-if="jobAct === 'return'">店存 {{ fmtQty(storeHave(l.p.id), l.p.unit) }} · 仓存 {{ fmtQty(whHave(l.p.id), l.p.unit) }}</template>
                    <template v-else>现存 {{ fmtQty(jobHave(l.p.id), l.p.unit) }}</template>
                    <template v-if="jobAfter(l) !== null"> → <em>{{ fmtQty(jobAfter(l), l.p.unit) }}</em></template>
                  </span>
                </div>
                <input
                  v-model="jobQty[l.p.id]"
                  class="num-input tiny"
                  type="number"
                  step="0.01"
                  :placeholder="jobAct === 'count' ? '盘成' : jobAct === 'in' ? '加多少' : jobAct === 'return' ? '退多少' : '发多少'"
                />
              </div>
            </div>
          </div>
        </div>
        <footer class="sheet-foot job-foot">
          <!-- 【批量备注】-默认收起，避免占掉商品列表高度；需要时再展开，带常用快捷标签 -->
          <div v-if="jobNoteOpen" class="job-note-box">
            <div class="job-note-presets">
              <button v-for="t in JOB_NOTE_PRESETS" :key="t" :data-on="jobNote === t" @click="jobNote = t">{{ t }}</button>
            </div>
            <div class="job-note-line">
              <AppIcon name="edit" :size="14" />
              <input v-model="jobNote" maxlength="40" placeholder="这批操作的备注，可选（如：供应商到货）" @keyup.enter="jobNoteOpen = false" />
              <button v-if="jobNote" class="job-note-clear" @click="jobNote = ''">清除</button>
            </div>
          </div>
          <div class="job-sum">
            <button class="job-note-chip" :data-on="!!jobNote" @click="jobNoteOpen = !jobNoteOpen">
              <AppIcon name="edit" :size="12" />{{ jobNote ? '备注：' + jobNote : '批量备注' }}
            </button>
            <span>已填 {{ jobFilled.length }} 款<span v-if="jobSelCount"> · 勾选 {{ jobSelCount }} 款</span></span>
            <b class="tnum">{{ fmtQty(jobTotal, '') }}</b>
            <span v-if="jobAct === 'transfer'" class="job-dest">发到「{{ store ? store.name : '本店' }}」</span>
            <span v-else-if="jobAct === 'return'" class="job-dest">从「{{ store ? store.name : '本店' }}」退回「{{ whName }}」</span>
          </div>
          <var-button type="primary" size="normal" block @click="submitJob">
            全部提交<template v-if="jobSubmitList.length">（{{ jobSubmitList.length }} 款）</template>
          </var-button>
        </footer>
      </div>
    </var-popup>

    <!-- 新增仓库 -->
    <var-popup class="wh-sheet wh-fill" :show="newWh.show" position="bottom" @update:show="v => newWh.show = v">
      <div class="sheet" style="height:auto">
        <div class="drag" />
        <header class="sheet-head"><b>新增仓库</b>
          <button class="icon-btn" aria-label="关闭" @click="newWh.show = false"><AppIcon name="close" :size="18" /></button>
        </header>
        <div class="sheet-body">
          <div class="field-label">仓库名</div>
          <input v-model="newWh.name" class="inp" placeholder="例如 家里柜子 / 车库存货" />
          <div class="field-label">备注</div>
          <input v-model="newWh.note" class="inp" placeholder="放什么、谁在管" />
        </div>
        <footer class="sheet-foot">
          <var-button type="primary" size="normal" block @click="createWh">建仓并挂到本店</var-button>
        </footer>
      </div>
    </var-popup>
  </div>
</template>

<style scoped>
.row.hl { background: var(--jade-soft); border-radius: 10px; }
.op-focus { margin-top: 12px; border-left: 3px solid var(--jade); }
.of-head { display: flex; align-items: center; gap: 8px; padding: 10px 12px 8px; }
.of-tag { font-size: 11px; color: var(--jade); background: var(--jade-soft); border-radius: 6px; padding: 2px 6px; }
.of-head b { flex: 1; min-width: 0; font-size: 13.5px; }
.of-body { padding: 0 12px 10px; }
.of-body .kv { padding: 6px 0; font-size: 12.5px; }
.of-body .kv b { font-weight: 500; text-align: right; }
.brk { word-break: break-all; }
.row.hl .ico { color: var(--jade); }
/* ---------- 顶部汇总：主数 + 辅数，不用三等分格子 ---------- */
.wh-sum {
  display: flex; align-items: stretch; gap: 0;
  background: var(--card); border: 1px solid var(--line); border-radius: 14px;
  padding: 14px 15px;
}
.sum-main { flex: 1; min-width: 0; }
.sum-main > span { display: block; font-size: 13px; font-weight: 600; color: var(--ink-2); }
.sum-main b em { font-style: normal; font-size: 19px; margin-right: 2px; vertical-align: 2px; opacity: .8; }
.sum-main b { display: block; margin-top: 4px; font-size: 34px; line-height: 1.15; letter-spacing: -.5px; color: var(--jade); }
.sum-side {
  flex: 0 0 auto; display: flex; flex-direction: column; justify-content: center; gap: 8px;
  padding-left: 14px; margin-left: 14px; border-left: 1px solid var(--line);
}
.sum-side div { display: flex; align-items: baseline; gap: 8px; }
.sum-side span { font-size: 12.5px; color: var(--ink-2); }
.sum-side b { font-size: 16px; color: var(--ink); }

/* ---------- 供货仓卡片：两列，名字 + 大货值 + 一行脚注 ---------- */
.wh-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 9px; }
/* 宽屏三列：两列拉满 900px 会显得空，卡片本身信息量撑得住三列 */
@media (min-width: 760px) { .wh-grid { grid-template-columns: repeat(3, 1fr); } }
.wh-grid > * { min-width: 0; }
.wh-card {
  display: flex; flex-direction: column; align-items: stretch; gap: 0;
  padding: 12px 12px 11px; border-radius: 14px;
}
.wh-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.wh-ico {
  width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center;
  background: var(--jade-soft); color: var(--jade); flex: 0 0 auto;
}
.wh-name {
  display: block; margin-top: 9px; font-size: 14px; font-weight: 650; line-height: 1.35;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.wh-value { margin-top: 2px; font-size: 17px; font-weight: 600; color: var(--jade); letter-spacing: -.3px; }
.wh-foot { margin-top: 6px; font-size: 10.5px; color: var(--mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wh-foot .dot { margin: 0 3px; opacity: .6; }

/* 归属标签：不许撑成一条色块（父级是 flex，必须自己是 inline-flex 且不伸缩） */
.wtag {
  display: inline-flex; align-items: center; flex: 0 0 auto; white-space: nowrap;
  padding: 1px 6px; border-radius: 6px; font-size: 10px; line-height: 15px;
  background: var(--paper-2); color: var(--mute); border: 1px solid var(--line);
}

.ico.amber { background: var(--amber-soft); color: var(--amber); }
.ico.clay { background: var(--clay-soft); color: var(--clay); }
.op .txt b { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; white-space: normal; line-height: 1.45; }
.right.go { display: inline-flex; align-items: center; gap: 2px; color: var(--jade); font-size: 12.5px; font-weight: 600; }

/* ---------- 说明：默认收起 ---------- */
.how-toggle {
  display: flex; align-items: center; gap: 7px; width: 100%;
  margin: 22px 0 8px; padding: 0; color: var(--mute); font-size: 12px;
}
.how-toggle span { flex: 1; text-align: left; }
.how-card { padding: 4px 14px 6px; }
.how { display: flex; gap: 9px; padding: 9px 0; border-bottom: 1px solid var(--line); font-size: 12.5px; color: var(--ink-2); line-height: 1.6; }
.how:last-child { border-bottom: 0; }
.how b { flex: 0 0 18px; height: 18px; border-radius: 50%; background: var(--jade-soft); color: var(--jade);
         display: grid; place-items: center; font-size: 11px; font-family: var(--mono); margin-top: 2px; }

/* ---------- 弹层骨架 ---------- */
.sheet { display: flex; flex-direction: column; height: 100%; min-height: 0; background: hsl(var(--hsl-body)); border-radius: 18px 18px 0 0; overflow: hidden; }
.drag { width: 36px; height: 4px; border-radius: 2px; background: var(--line-2); margin: 8px auto 0; flex: 0 0 auto; }
.sheet-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; padding: 12px 16px 8px; }
.sheet-head b { font-size: 16px; }
.sheet-body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 16px 16px; }
.sheet-foot { padding: 10px 16px calc(14px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: var(--card); }

/* ---------- 仓库明细 ---------- */
.wh-sheet { height: auto; max-height: 86dvh; }
/* 仓库详情/入库/新建：真正占满 92% 屏，内部正文自己滚，底部不再空一截 */
/* 高度跟着内容走，最多占 92% 屏：货少时不空一截，货多时占满并内部滚动 */
.wh-fill { height: auto; max-height: 92dvh; }
.wh-fill .sheet { height: auto; max-height: 92dvh; min-height: 0; }
.wh-fill .wh-head { position: sticky; top: 0; z-index: 3; background: hsl(var(--hsl-body)); }
.wh-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; padding: 10px 16px 0; }
.wh-title { flex: 1; min-width: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
.wh-title b { font-size: 17px; font-weight: 700; letter-spacing: -.2px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wh-stats {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;
  margin: 12px 16px 0; padding: 10px 12px; border-radius: 12px; background: var(--card); border: 1px solid var(--line);
}
.wh-stats div { min-width: 0; }
.wh-stats span { display: block; font-size: 10.5px; color: var(--mute); }
.wh-stats b { display: block; margin-top: 2px; font-size: 15px; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wh-stats div:nth-child(2) b { color: var(--jade); }

.wh-acts { display: flex; align-items: center; gap: 8px; padding: 12px 16px 0; }
.wh-acts .act {
  flex: 1 1 auto; min-width: 0; height: 36px; border-radius: 10px; border: 1px solid var(--line);
  background: var(--card); color: var(--ink-2); font-size: 12.5px;
  display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap;
}
.wh-acts .act.jade { background: var(--jade-soft); border-color: var(--jade-line); color: var(--jade); font-weight: 600; }
.wh-acts .act:active { transform: scale(.98); }
.wh-acts .icon-btn { width: 36px; height: 36px; border-radius: 10px; }

.wh-supply { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 9px 16px 0; font-size: 10.5px; color: var(--mute); }
.store-tag { padding: 1px 7px; border-radius: 5px; background: var(--jade-soft); color: var(--jade); font-size: 10.5px; }

.wh-body { padding-top: 12px; max-height: none; flex: 1; min-height: 0; overflow-y: auto; padding-bottom: calc(16px + env(safe-area-inset-bottom)); position: relative; }
/* 仓库弹层：头固定在顶部，正文占满剩余高度；键盘弹出时关闭按钮不会被挤走 */
.wh-vlist { position: relative; width: 100%; }
.wh-vwin { position: absolute; top: 0; left: 0; right: 0; will-change: transform; }
.wh-line { height: 62px; box-sizing: border-box; display: flex; align-items: center; gap: 10px; padding: 0; border-bottom: 1px solid var(--line); }
.wh-line:last-child { border-bottom: 0; }
.wh-line .meta { flex: 1; min-width: 0; }
.wh-line .meta b { display: block; font-size: 13.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wh-line .meta span { display: block; font-size: 10.5px; color: var(--mute); margin-top: 1px; }
.wh-line .qty { flex: 0 0 auto; text-align: right; min-width: 38px; }
.wh-line .qty b { display: block; font-size: 16px; font-weight: 700; line-height: 1.1; color: var(--ink); }
.wh-line .qty span { font-size: 10px; color: var(--mute); }
.wh-line .ops { display: flex; align-items: center; gap: 5px; flex: 0 0 auto; }
.wh-line .send {
  height: 30px; padding: 0 10px; border-radius: 8px; background: var(--jade); color: #fff;
  font-size: 12px; font-weight: 600; white-space: nowrap;
}
.wh-line .send:active { transform: scale(.97); }
html[data-theme='dark'] .wh-line .send { color: #0B1310; }
.tiny { width: 64px; height: 34px; padding: 4px 6px; font-size: 12.5px; text-align: center;
        border: 1px solid var(--line); background: var(--card); }

/* ---------- 作业面板 ---------- */
.wh-imp-sheet { display: flex; flex-direction: column; height: auto; max-height: calc(var(--app-vh, 100dvh) - 16px); }
.wh-imp-sheet .sheet-body { flex: 0 1 auto; min-height: 0; overflow-y: auto; padding-bottom: 10px; }
.wh-export-card {
  display: flex; align-items: center; gap: 10px; width: 100%; margin-top: 4px; padding: 12px;
  border-radius: 13px; border: 1px solid var(--jade-line); background: var(--jade-soft); color: var(--ink);
  text-align: left;
}
.wh-export-card .ico { width: 36px; height: 36px; flex: 0 0 auto; border-radius: 10px; display: grid; place-items: center; background: var(--card); color: var(--jade); }
.wh-export-card .txt { flex: 1; min-width: 0; }
.wh-export-card .txt b { display: block; font-size: 14px; }
.wh-export-card .txt span { display: block; font-size: 10.5px; color: var(--mute); line-height: 1.5; }
.wh-export-card > svg { color: var(--jade); flex: 0 0 auto; }
.wh-export-opt {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  margin-top: 8px; padding: 10px 12px; border-radius: 12px; background: var(--paper-2);
}
.wh-export-opt b { display: block; font-size: 12.5px; }
.wh-export-opt small { display: block; margin-top: 2px; font-size: 10.5px; color: var(--mute); line-height: 1.45; }
.wh-imp-tip { display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; margin-top: 8px; }
.wh-imp-tip .hint { margin: 0; line-height: 1.7; }
.link-btn { flex: 0 0 auto; border: 0; background: transparent; padding: 0 0 2px; color: var(--jade); font-size: 11.5px; font-family: inherit; white-space: nowrap; }
.wh-mode-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 6px; }
.wh-mode {
  padding: 10px 11px; border-radius: 12px; border: 1px solid var(--line); background: var(--card);
  text-align: left; color: var(--ink-2); min-width: 0;
}
.wh-mode b { display: block; font-size: 13px; color: var(--ink); }
.wh-mode span { display: block; margin-top: 3px; font-size: 10.5px; color: var(--mute); line-height: 1.45; }
.wh-mode[data-on='true'] { border-color: var(--jade); background: var(--jade-soft); }
.wh-mode[data-on='true'] b { color: var(--jade); }
.wh-tpl {
  display: flex; align-items: center; gap: 10px; width: 100%; margin-top: 10px;
  padding: 9px 11px; border-radius: 11px; text-align: left;
  border: 1px dashed var(--jade-line); background: var(--jade-soft);
}
.wh-tpl .ico {
  flex: 0 0 28px; height: 28px; border-radius: 8px; background: #fff;
  color: var(--jade); display: inline-flex; align-items: center; justify-content: center;
}
.wh-tpl .txt { flex: 1; min-width: 0; }
.wh-tpl .txt b { display: block; font-size: 12px; color: var(--ink); }
.wh-tpl .txt span { display: block; margin-top: 2px; font-size: 10px; line-height: 1.5; color: var(--mute); }
.wh-tpl .tag { flex: 0 0 auto; font-size: 9px; color: var(--jade); font-family: var(--mono); }
.wh-imp-drop {
  display: flex; align-items: center; gap: 10px; padding: 12px; margin-top: 14px;
  border-radius: 13px; border: 1px dashed var(--line); background: var(--card);
}
.wh-imp-drop .ico { width: 36px; height: 36px; flex: 0 0 auto; border-radius: 10px; display: grid; place-items: center; background: var(--jade-soft); color: var(--jade); }
.wh-imp-drop .txt { flex: 1; min-width: 0; text-align: left; }
.wh-imp-drop .txt b { display: block; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wh-imp-drop .txt span { display: block; font-size: 10.5px; color: var(--mute); line-height: 1.5; }
.wh-imp-drop .act { flex: 0 0 auto; padding: 5px 10px; border-radius: 8px; background: var(--paper-2); border: 1px solid var(--line); font-size: 12px; color: var(--jade); }
.wh-imp-sum { margin-top: 14px; font-size: 12px; color: var(--mute); }
.wh-imp-sum b { font-family: var(--mono); color: var(--jade); font-size: 14px; }
.wh-imp-list { margin-top: 8px; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
.wh-imp-row { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-bottom: 1px solid var(--line); font-size: 12px; }
.wh-imp-row:last-child { border-bottom: 0; }
.wh-imp-row .nm { flex: 1; min-width: 0; overflow: hidden; }
.wh-imp-row .nm b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wh-imp-row .nm small { display: block; margin-top: 1px; font-size: 9.5px; color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wh-imp-row .qt { flex: 0 0 auto; color: var(--ink-2); }
.wh-imp-row .st { flex: 0 0 auto; max-width: 42%; font-size: 10.5px; color: var(--jade); line-height: 1.35; text-align: right; }
.wh-imp-row .st.bad { color: var(--clay); }
.wh-imp-more { width: 100%; border: 0; border-top: 1px solid var(--line); background: var(--paper-2); color: var(--jade); font-size: 11.5px; padding: 9px; font-family: inherit; }
.wh-imp-foot { flex: 0 0 auto; display: flex; gap: 10px; padding: 10px 16px calc(14px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: var(--card); }
.wh-imp-foot .btn { flex: 1; border-radius: 12px; padding: 12px; font-weight: 600; }
.wh-imp-foot .btn.jade { background: var(--jade); color: #fff; }
.wh-imp-foot .btn:disabled { opacity: .5; }

/* 作业面板：直接跟 visualViewport（--app-vh）满屏，键盘弹出时按键盘后的可视高度收缩，
   不再用 86dvh - 70px 把商品区压到只剩一行。
   注意弹层外层也要满屏，否则 .wh-fill 的 92dvh 会把底部按钮顶出屏幕。 */
/* var-popup 的内容节点不继承本组件 scoped 属性，必须用 :global 才压得住 .wh-sheet */
:global(.job-fill) {
  /* 顶部留 10px：不满屏贴边，和选品页/订单详情一个观感 */
  height: calc(var(--app-vh, 100dvh) - 10px) !important;
  max-height: calc(var(--app-vh, 100dvh) - 10px) !important;
  margin-top: 10px !important;
  border-radius: 16px 16px 0 0;
  overflow: hidden;
}
/* 键盘弹出时不要继续贴屏幕底部（部分浏览器 bottom:0 会被键盘盖住），
   改成贴可视区顶部，整个面板都在键盘上方。 */
:global(.job-compact) {
  top: 0 !important;
  bottom: auto !important;
}
.job-sheet, .wh-fill .job-sheet {
  height: 100% !important;
  max-height: 100% !important;
  border-radius: 0;
  display: flex; flex-direction: column;
}
.job-head { padding: 8px 14px 0; }
.job-sheet .seg { margin: 4px 14px 0; }
.job-search { margin: 6px 14px 0; }
.job-tool { margin: 6px 14px 0; }
.seg {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;
  margin: 6px 16px 0; padding: 4px; border-radius: 11px; background: var(--paper-2);
}
.seg button {
  height: 32px; border-radius: 8px; font-size: 12.5px; color: var(--mute);
  display: inline-flex; align-items: center; justify-content: center; gap: 3px;
}
.seg button em { font-style: normal; font-family: var(--mono); opacity: .55; }
.seg button[data-on='true'] { background: var(--card); color: var(--jade); font-weight: 700; box-shadow: 0 1px 2px rgba(0, 0, 0, .06); }
.seg4 { grid-template-columns: repeat(4, 1fr); }
.seg4 button { font-size: 11px; gap: 2px; padding: 0 2px; }
.job-search {
  display: flex; align-items: center; gap: 7px; margin: 10px 16px 0; padding: 0 11px; height: 38px;
  border-radius: 10px; border: 1px solid var(--line); background: var(--card); color: var(--mute);
}
.job-search input { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; font-size: 15px; color: var(--ink); }
/* 批量条：全选 / 已选数 / 统一数量 */
.job-tool { display: flex; align-items: center; gap: 8px; margin: 8px 16px 0; flex-wrap: nowrap; min-width: 0; }
.job-all {
  flex: 0 0 auto; display: inline-flex; align-items: center; gap: 5px; height: 30px;
  padding: 0 9px; border-radius: 8px; border: 1px solid var(--line); background: var(--card); font-size: 11.5px; color: var(--ink-2);
}
.job-all[data-on='true'] { background: var(--jade-soft); border-color: var(--jade-line); color: var(--jade); }
.job-tick { width: 16px; height: 16px; border-radius: 4px; border: 1px solid var(--line); display: grid; place-items: center; font-size: 11px; color: var(--jade); background: var(--card); }
.job-all[data-on='true'] .job-tick { border-color: var(--jade); background: var(--jade); color: #fff; }
.job-sel-n { flex: 0 0 auto; font-size: 10.5px; color: var(--mute); white-space: nowrap; }
.job-sel-n b { color: var(--jade); font-family: var(--mono); }
.job-bulk { margin-left: auto; display: flex; align-items: center; gap: 5px; min-width: 0; }
.job-bulk .num-input { width: 74px; height: 30px; }
.job-bulk button { flex: 0 0 auto; height: 30px; padding: 0 9px; border-radius: 8px; background: var(--jade-soft); border: 1px solid var(--jade-line); color: var(--jade); font-size: 11.5px; font-weight: 600; white-space: nowrap; }

/* 虚拟滚动：容器只挂可视区十几行，几千款也不卡 */
.job-body { padding: 0; position: relative; }
.job-vlist { position: relative; width: 100%; }
.job-vwin { position: absolute; top: 0; left: 0; right: 0; will-change: transform; }
.job-row { height: 58px; box-sizing: border-box; display: flex; align-items: center; gap: 9px; padding: 0 0 0 14px; border-bottom: 1px solid var(--line); }
.job-row:last-child { border-bottom: 0; }
.job-check {
  flex: 0 0 auto; width: 20px; height: 20px; border-radius: 6px; border: 1px solid var(--line);
  background: var(--card); appearance: none; -webkit-appearance: none; position: relative; cursor: pointer;
}
.job-check:checked { background: var(--jade); border-color: var(--jade); }
.job-check:checked::after {
  content: ''; position: absolute; left: 5px; top: 2px; width: 6px; height: 11px;
  border-right: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(45deg);
}
.job-meta { flex: 1; min-width: 0; }
.job-meta b { display: block; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.job-meta span { display: block; font-size: 10.5px; color: var(--mute); margin-top: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.job-meta em { font-style: normal; color: var(--jade); font-weight: 700; }
.job-row .num-input { flex: 0 0 auto; }
.job-foot { padding: 6px 14px calc(8px + env(safe-area-inset-bottom)); }
.job-sum { display: flex; align-items: center; gap: 5px; margin-bottom: 6px; font-size: 11px; color: var(--mute); min-width: 0; }
.job-sum b { flex: 0 0 auto; font-size: 15px; color: var(--ink); }
.job-sum .job-dest { margin-left: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 【批量备注】-收起时只是底部一个小按钮；展开后提供常用标签，减少打字 */
.job-note-chip {
  flex: 0 1 auto; max-width: 44%; display: inline-flex; align-items: center; gap: 3px;
  height: 25px; padding: 0 7px; border-radius: 7px; border: 1px solid var(--line);
  background: var(--card); color: var(--mute); font-size: 10.5px; white-space: nowrap; overflow: hidden;
}
.job-note-chip span { overflow: hidden; text-overflow: ellipsis; }
.job-note-chip[data-on='true'] { color: var(--jade); border-color: var(--jade-line); background: var(--jade-soft); }
.job-note-box { margin: 0 0 6px; padding: 7px 9px 8px; border: 1px solid var(--line); border-radius: 10px; background: var(--paper-2); }
.job-note-presets { display: flex; gap: 5px; overflow-x: auto; padding-bottom: 6px; scrollbar-width: none; }
.job-note-presets::-webkit-scrollbar { display: none; }
.job-note-presets button { flex: 0 0 auto; height: 25px; padding: 0 8px; border-radius: 7px; border: 1px solid var(--line); background: var(--card); color: var(--mute); font-size: 10.5px; white-space: nowrap; }
.job-note-presets button[data-on='true'] { border-color: var(--jade); color: var(--jade); background: var(--jade-soft); }
.job-note-line { display: flex; align-items: center; gap: 6px; color: var(--mute); }
.job-note-line input { flex: 1; min-width: 0; height: 30px; padding: 0 9px; border-radius: 8px; border: 1px solid var(--line); background: var(--card); font-size: 12px; color: var(--ink); }
.job-note-line input::placeholder { color: var(--mute); }
.job-note-clear { flex: 0 0 auto; height: 28px; padding: 0 6px; border: 0; background: transparent; color: var(--clay); font-size: 10.5px; }
/* 键盘弹出后隐藏非必要说明、压缩顶部，给商品列表让出高度 */
.job-sheet.compact .job-head { padding-top: 3px; padding-bottom: 0; }
.job-sheet.compact .job-head .hint { display: none; }
.job-sheet.compact .job-head b { font-size: 15px; }
.job-sheet.compact .seg { margin-top: 2px; padding: 3px; }
.job-sheet.compact .seg4 button { height: 28px; font-size: 10.5px; }
.job-sheet.compact .job-search { height: 32px; margin-top: 4px; }
.job-sheet.compact .job-tool { margin-top: 4px; }
.job-sheet.compact .job-foot { padding-top: 4px; }
.job-sheet.compact .job-sum { margin-bottom: 4px; }
@media (max-height: 650px) {
  .job-head { padding-top: 3px; padding-bottom: 0; }
  .job-head .hint { display: none; }
  .job-head b { font-size: 15px; }
  .job-sheet .seg { margin-top: 2px; padding: 3px; }
  .seg4 button { height: 28px; font-size: 10.5px; }
  .job-search { height: 32px; margin-top: 4px; }
  .job-tool { margin-top: 4px; }
  .job-foot { padding-top: 4px; }
  .job-sum { margin-bottom: 4px; }
}

.inp { width: 100%; padding: 9px 11px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); font-size: 15px; }
/* 【批量流水】-汇总点开后的商品明细：限高滚动，500 款也不会把弹层撑爆 */
.batch-lines {
  margin: 10px 0 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line);
  max-height: 46vh; overflow: auto; -webkit-overflow-scrolling: touch;
}
.batch-line {
  display: grid; grid-template-columns: minmax(0, 1fr) auto 54px; align-items: center; gap: 8px;
  min-height: 40px; padding: 7px 0; border-bottom: 1px solid var(--line); font-size: 12.5px;
}
.batch-line:last-child { border-bottom: 0; }
.batch-line .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.batch-line .qt { color: var(--ink); font-weight: 600; }
.batch-line .mv { color: var(--mute); font-size: 11px; text-align: right; white-space: nowrap; }
.job-note { display: flex; align-items: center; gap: 6px; margin: 0 14px 6px; color: var(--mute); }
.job-note input { flex: 1; min-width: 0; height: 32px; padding: 0 9px; border-radius: 9px; border: 1px solid var(--line); background: var(--card); font-size: 12px; color: var(--ink); }
.job-note input::placeholder { color: var(--mute); }

</style>

