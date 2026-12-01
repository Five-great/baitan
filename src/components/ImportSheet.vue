<script setup>
/**
 * 商品导入导出
 * --------------------------------------------------------------------------
 * 一页两件事：上面「导入商品」把 CSV / Excel 读进来，下面「导出备份」把本店商品带走。
 * 解析在 core/csv.js（纯函数），写库在 store.applyTableImport（带权限与冲突策略）；
 * 这里只负责：选文件 → 看预览 → 选同名策略 → 点导入。
 *
 * xlsx 需要 SheetJS（CDN），断网时会提示另存为 CSV —— CSV 是纯手写解析，永远可用。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Popup, Button } from '@varlet/ui'
import AppIcon from './AppIcon.vue'
import {
  state, products, categories, activeStore, previewTable, applyTableImport, tip,
  templateCSV, productsToTable, downloadText, saveExportBytes, allow
} from '../store/app'
import { buildXlsx, STYLE } from '../core/xlsx-lite'
import { IMP_COLS, detectMap, buildRows } from '../core/csv'

const props = defineProps({ show: Boolean })
const emit = defineEmits(['update:show', 'done', 'detail'])

const tab = ref('import')
const preview = ref(null)
const error = ref('')
const loading = ref(false)
const exporting = ref(false)
const mode = ref('merge')
/* 批量录入工具交回来的行：读到后直接变预览，用户不用再选一次文件 */
const handoff = ref(null)
const HANDOFF_KEY = 'bz83_bulk_import_handoff'
const cloudExportOn = computed(() => !!state.settings.cloudExport)
/* 只有勾上的字段允许被表格覆盖；其余以本机为准（防止反复导入把手工改的价格冲掉） */
const FIELD_OPTS = [
  ['price', '售价'], ['cost', '成本'], ['other', '其他成本'],
  ['stock', '库存'], ['unit', '单位'], ['step', '步长'],
  ['cat', '分类'], ['barcode', '条形码'], ['traceCode', '追溯码'], ['lowStock', '低库存阈值'],
  ['desc', '描述'], ['img', '图片']
]
const fields = ref(['price', 'stock'])
/* 文件里有分类列时，默认勾上「分类」——很多人导入 500 款就是为了把二级分类一起带进来；
   没分类列时不勾，避免把已有商品的分类全冲成「未分类」。 */
function defaultFields (p) {
  const base = ['price', 'stock']
  if (p && p.map && (p.map.cat != null || p.map.cat1 != null || p.map.cat2 != null)) base.push('cat')
  return base
}
function toggleField (k) {
  fields.value = fields.value.includes(k)
    ? fields.value.filter(x => x !== k)
    : [...fields.value, k]
}
const allFields = computed(() => fields.value.length === FIELD_OPTS.length)

/**
 * 批量录入工具交回的行：按固定 15 列拼成一张「虚拟文件」，复用现有 buildRows/preview。
 * 不删 localStorage 里的包，用户关掉弹层再打开还能看到；只有真的导入或换成别的文件才清。
 */
function loadHandoff () {
  handoff.value = null
  let payload = null
  try {
    const raw = localStorage.getItem(HANDOFF_KEY)
    payload = raw ? JSON.parse(raw) : null
  } catch (e) { payload = null }
  if (!payload || !Array.isArray(payload.rows) || !payload.rows.length) return
  const table = [IMP_COLS, ...payload.rows.map(r => Array.isArray(r) ? r.slice(0, IMP_COLS.length) : [])]
  const map = detectMap(IMP_COLS)
  const rows = buildRows(table, 0, map)
  if (!rows.length) return
  preview.value = {
    kind: 'bulk',
    raw: table,
    headerIndex: 0,
    map,
    rows,
    fileName: '批量录入工具 · ' + rows.length + ' 行'
  }
  fields.value = defaultFields(preview.value)
  handoff.value = { count: rows.length, at: payload.at || 0 }
}

function clearHandoff (resetPreview = true) {
  handoff.value = null
  try { localStorage.removeItem(HANDOFF_KEY) } catch (e) { /* 存不进去时也不用拦 */ }
  if (resetPreview) {
    preview.value = null
    error.value = ''
  }
}

function openBulkTool () {
  const url = new URL('import-tool.html', location.href).href
  const w = window.open(url, '_blank')
  if (!w) tip('浏览器拦了新标签，允许弹窗后再点一次')
}

watch(() => props.show, v => {
  if (v) {
    tab.value = 'import'
    preview.value = null
    error.value = ''
    mode.value = 'merge'
    fields.value = defaultFields(null)
    loadHandoff()
  }
})

/* 工具页是同源新标签；消息到的时候导入页通常已经开着。
   props.show 没变化就不会触发 watch，所以这里主动把新行读成预览。 */
function onBulkHandoff (e) {
  if (e.origin !== location.origin) return
  if (!e.data || e.data.type !== '83-bulk-import') return
  tab.value = 'import'
  loadHandoff()
  if (!props.show) emit('update:show', true)
}
onMounted(() => window.addEventListener('message', onBulkHandoff))
onBeforeUnmount(() => window.removeEventListener('message', onBulkHandoff))

const stats = computed(() => {
  if (!preview.value) return null
  const valid = preview.value.rows.filter(r => !r.errs.length)
  const bad = preview.value.rows.length - valid.length
  const sid = activeStore.value ? activeStore.value.id : ''
  const storeProducts = products.value.filter(p => p.storeId === sid)
  const same = valid.filter(r => storeProducts.some(p => p.name === r.name))
  /* 【同名】-同名不是错误：文件里很多款叫同一个名字，但追溯码/条码不同就是不同货。
     dupRows 只用于提示，让用户知道"读 500 行不等于 500 个名字"。 */
  const dupRows = valid.length - new Set(valid.map(r => r.name)).size
  const dupKeyed = valid.filter((r, i) => {
    const first = valid.findIndex(x => x.name === r.name)
    return first !== i && (String(r.traceCode || '').trim() || String(r.barcode || '').trim())
  }).length
  /* 只把「本机还没有的路径」列成会新建，避免把已经有的一级/二级分类全列一遍 */
  const catById = new Map(categories.value.map(c => [c.id, c]))
  const known = new Set(categories.value.map(c => {
    const parent = c.parentId && catById.get(c.parentId)
    return parent ? parent.name + ' / ' + c.name : c.name
  }))
  const newCats = [...new Set(valid.map(r => (r.catPath || r.cat || '').trim()).filter(n => n && !known.has(n)))]
  const zero = valid.filter(r => isFinite(r.stock) && Number(r.stock) === 0).length
  return { valid, bad, same, dupRows, dupKeyed, newCats, zero }
})

async function onFile (e) {
  const f = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!f) return
  loading.value = true
  error.value = ''
  handoff.value = null
  try { localStorage.removeItem(HANDOFF_KEY) } catch (err) { /* 清不掉也不影响读新文件 */ }
  try {
    preview.value = await previewTable(f)
    fields.value = defaultFields(preview.value)
  } catch (err) {
    preview.value = null
    error.value = err && err.message ? err.message : '读不出这个文件'
  } finally {
    loading.value = false
  }
}

function doImport () {
  if (!preview.value) return
  if (mode.value === 'merge' && !fields.value.length) { tip('至少勾一个允许被表格覆盖的字段'); return }
  const res = applyTableImport(preview.value, mode.value, mode.value === 'merge' ? fields.value : null)
  if (!res) return
  if (handoff.value) clearHandoff(false)
  tip('导入完成：新增 ' + res.created + '，更新 ' + res.updated + (res.skipped ? '，跳过 ' + res.skipped : '') + (res.zeroStock ? '（含 0 库存 ' + res.zeroStock + ' 个）' : ''))
  /* 【反馈】-导入后让商品页切回「全部」并清掉搜索：
     否则用户原来停在「有库存 / 某个分类」筛选中，新导入的 0 库存商品会被筛掉，
     看起来像是"导入完 0 个商品"。 */
  emit('done', res)
  emit('update:show', false)
}

function downloadTemplate () {
  if (downloadText('83摊盈助手-商品导入模板-含示例.csv', templateCSV())) tip('模板已下载：15 列 + 4 条示例，照着改')
  else tip('下载被浏览器拦住了')
}

async function exportCurrent () {
  if (exporting.value) return
  const store = activeStore.value
  if (!store) return
  exporting.value = true
  try {
    /* 【导出分类】-必须传全量分类：当前店铺可见的是过滤后的列表，
       如果某个二级分类可见、父分类只因 storeIds 不同被过滤掉，导出就会只剩子分类名。 */
    const table = productsToTable(products.value, state.collections.categories, state.collections.stocks, store.id)
    /* 【长文本】-商品描述和图片链接动辄几十上百字，CSV 在 Excel 里会溢出到右边格子。
       这里改出 xlsx，给这两列固定列宽 + 自动换行，文字只在自己的格子里长高。 */
    const rows = [table[0].map(v => ({ v, s: STYLE.head }))]
    table.slice(1).forEach(r => {
      rows.push(r.map((v, i) => {
        if (i === 11 || i === 12) return { v: String(v == null ? '' : v), s: STYLE.wrapBorder }
        if (i === 1 || i === 2 || i === 3) return { v: Number(v) || 0, s: STYLE.moneyTop }
        if ((i === 4 || i === 9 || i === 10 || i === 14) && String(v).trim() !== '' && isFinite(Number(v))) {
          return { v: Number(v), s: STYLE.top }
        }
        return { v: String(v == null ? '' : v), s: STYLE.top }
      }))
    })
    /* 自动换行只是不串格；行太矮会把字藏起来。按描述 / 链接的估算行数给行高，
       最长封顶 180，避免一条超长描述把整张表撑成一页只有一行。 */
    const visualWidth = v => Array.from(String(v || '')).reduce((n, ch) => n + (/[^\x00-\xff]/.test(ch) ? 2 : 1), 0)
    const lineCount = (v, width) => String(v || '').split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(visualWidth(part) / width)), 0)
    const heights = {}
    rows.slice(1).forEach((r, i) => {
      const lines = Math.max(lineCount(r[11].v, 36), lineCount(r[12].v, 36), 1)
      heights[i + 2] = Math.min(180, Math.max(22, lines * 16 + 8))
    })
    const bytes = buildXlsx([{
      name: '商品档案',
      cols: [20, 9, 9, 9, 9, 18, 17, 17, 7, 7, 9, 38, 38, 18, 9],
      rows,
      heights,
      freeze: 1,
      filter: true
    }])
    const safeStore = String(store.name || '本店').replace(/[\\/:*?"<>|]/g, '-')
    const name = '83摊盈助手-商品档案与库存-' + safeStore + '-' + new Date().toISOString().slice(0, 10) + '.xlsx'
    const r = await saveExportBytes({
      name,
      bytes,
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    })
    if (!r.cloud && r.ok) tip('已导出 ' + products.value.length + ' 个商品（Excel，长文字自动换行）')
    else if (!r.cloud && !r.ok) tip('这个浏览器不让下载，请在浏览器里打开本页', 'error')
    else if (r.cloud && r.ok) tip('商品表已上传，复制结果里的 8-3 下载链接到浏览器打开')
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <var-popup :show="show" position="bottom" @update:show="v => emit('update:show', v)">
    <div class="sheet imp-sheet">
      <header class="sheet-head imp-head">
        <div class="head-main">
          <b>商品导入导出</b>
          <span>{{ activeStore ? activeStore.name : '当前店铺' }} · {{ products.length }} 个商品</span>
        </div>
        <button class="icon-btn" aria-label="关闭" @click="emit('update:show', false)"><AppIcon name="close" :size="18" /></button>
      </header>

      <!-- 【界面】-导入和导出分成两页，别让「导出与备份」沉在预览表格下面：
           先选要做的事，正文只展示当前这件事，手机上一屏就能看完主操作。 -->
      <nav class="sheet-tabs" role="tablist" aria-label="商品导入导出切换">
        <button role="tab" :aria-selected="tab === 'import'" :data-on="tab === 'import'" @click="tab = 'import'">
          <b>导入商品</b><span>CSV / Excel</span>
        </button>
        <button role="tab" :aria-selected="tab === 'export'" :data-on="tab === 'export'" @click="tab = 'export'">
          <b>导出备份</b><span>档案 · 库存 · 销售</span>
        </button>
      </nav>

      <div class="sheet-body imp-body">
        <template v-if="tab === 'import'">
          <!-- 批量录入工具交回来的行：已经变成下面的预览，不用再选文件 -->
          <div v-if="handoff" class="bulk-handoff">
            <span class="bh-ico"><AppIcon name="check" :size="16" /></span>
            <span class="bh-txt">
              <b>已收到批量录入工具的 {{ handoff.count }} 行</b>
              <span>下面已经是预览，不用再选文件；核对同名和分类后直接确认导入。</span>
            </span>
            <button class="chip sm" type="button" @click="clearHandoff(true)">取消</button>
          </div>

          <label class="drop" :data-loading="loading">
            <input type="file" accept=".xlsx,.xls,.csv,text/csv" style="display:none" @change="onFile" />
            <span class="drop-ico"><AppIcon name="upload" :size="20" /></span>
            <span class="drop-txt">
              <b>{{ loading ? '正在读文件…' : '选择表格文件' }}</b>
              <span>支持 .xlsx / .xls / .csv，只读第一个工作表</span>
            </span>
            <span class="drop-act">{{ loading ? '稍等' : '浏览' }}</span>
          </label>

          <button class="tpl-row" type="button" @click="downloadTemplate">
            <span class="tpl-ico"><AppIcon name="download" :size="16" /></span>
            <span class="tpl-txt">
              <b>没有现成的表？下载导入模板</b>
              <span>15 列 · 4 条示例，整卷 / 分装 / 称重 / 零库存都有，填好再传</span>
            </span>
            <span class="tpl-tag">CSV</span>
          </button>

          <!-- 商品多时的入口：独立工具页负责填表，填完把行送回来，导入仍走这一页的预览与确认 -->
          <button class="bulk-row" type="button" @click="openBulkTool">
            <span class="bulk-ico"><AppIcon name="table" :size="17" /></span>
            <span class="bulk-txt">
              <b>商品多？用批量录入工具 <em>新</em></b>
              <span>表格里一次填几十款，能从 Excel 粘贴、图片链接可预览，填完直接送回这里。</span>
            </span>
            <span class="bulk-go">打开<AppIcon name="chev" :size="13" /></span>
          </button>

          <div class="quick-facts">
            <span><b>2 列必填</b>商品名称、售价</span>
            <span><b>0 库存</b>也会建商品</span>
            <span><b>新分类</b>自动创建</span>
          </div>

          <details class="imp-help">
            <summary>15 列都怎么填（含分类、分装、图片）</summary>
            <div class="col-legend">
              <span><b>商品名称</b>必填，同名不同货请带条形码或追溯码</span>
              <span><b>售价</b>必填，填数字，不要带「元」</span>
              <span><b>商品成本 / 其他成本</b>进价、包装耗材，算毛利用；不填按 0</span>
              <span><b>库存</b>写进当前店铺；填 0 也会建商品，到货再补</span>
              <span><b>分类</b>写「胶带 / 分装」建二级；也可拆成「一级分类 / 二级分类」两列</span>
              <span><b>条形码 / 追溯码</b>扫码开单和多次导入认货用；追溯码可写批次、来源编号</span>
              <span><b>单位 / 步长</b>卷、份、kg、张；称重填 0.01，整件填 1</span>
              <span><b>低库存阈值</b>低于这个数在商品页提醒补货，不填默认 5</span>
              <span><b>商品描述</b>一句话说明，收银台点开商品能看到</span>
              <span><b>图片链接</b>只认 http(s) 地址；本机相册图不会跟着表格走</span>
              <span><b>分装来源 / 每卷可拆</b>分装子商品填母商品名和一份拆几份，整卷商品留空</span>
            </div>
            <p>
              第一行当表头，列顺序随意，认不出的列会忽略；表头写「售价（元）」这类带括号的也能认。<br>
              分类只写一个名字时：本机已有同名二级分类就挂到它下面，没有才按一级新建。
            </p>
          </details>

          <p v-if="error" class="banner" style="margin-top:12px;background:var(--clay-soft);color:var(--clay)">
            <AppIcon name="alert" :size="16" />{{ error }}
          </p>

          <template v-if="preview">
            <div class="imp-metrics">
              <div><b>{{ preview.rows.length }}</b><span>读入行</span></div>
              <div class="ok"><b>{{ stats.valid.length }}</b><span>可导入</span></div>
              <div :class="{ bad: stats.bad }"><b>{{ stats.bad }}</b><span>有问题</span></div>
            </div>
            <div class="imp-file">
              {{ preview.fileName }} · 表头在第 {{ preview.headerIndex + 1 }} 行 · 认出 {{ Object.keys(preview.map).length }} 列
              <span v-if="stats.zero"> · 其中 0 库存 {{ stats.zero }} 个也会导入</span>
            </div>

            <div class="imp-table-wrap">
              <table class="imp">
                <colgroup><col style="width:34%"><col style="width:16%"><col style="width:14%"><col style="width:14%"><col style="width:22%"></colgroup>
                <tr><th>名称</th><th>分类</th><th style="text-align:right">售价</th><th style="text-align:right">库存</th><th>状态</th></tr>
                <tr v-for="r in preview.rows.slice(0, 8)" :key="r.line">
                  <td :class="{ bad: !r.name }">{{ r.name || '—' }}</td>
                  <td>{{ r.catPath || r.cat || '未分类' }}</td>
                  <td class="num">{{ isFinite(r.price) ? r.price.toFixed(2) : '—' }}</td>
                  <td class="num">{{ isFinite(r.stock) ? r.stock : 0 }} {{ r.unit }}</td>
                  <td :class="{ bad: r.errs.length }">{{ r.errs.length ? r.errs.join('、') : '可导入' }}</td>
                </tr>
              </table>
            </div>
            <div v-if="preview.rows.length > 8" class="hint" style="margin-top:6px">还有 {{ preview.rows.length - 8 }} 行没显示</div>

            <div class="field-label">遇到同名商品怎么办（店里有 {{ stats.same.length }} 行同名）</div>
            <div v-if="stats.dupRows" class="hint" style="margin:-2px 0 8px;line-height:1.7">
              文件里有 {{ stats.dupRows }} 行同名，其中 {{ stats.dupKeyed }} 行带条形码/追溯码，会按不同商品分别导入，不会合并掉。
            </div>
            <div class="mode-row">
              <button v-for="m in [['merge','覆盖勾选字段'],['skip','跳过不动'],['new','另建一个']]" :key="m[0]"
                      class="chip" :data-on="mode === m[0]" @click="mode = m[0]">{{ m[1] }}</button>
            </div>

            <!-- 哪些字段听表格的：反复导同一张旧表时，没勾的字段保持本机现值 -->
            <template v-if="mode === 'merge'">
              <div class="field-label" style="display:flex;align-items:center;justify-content:space-between">
                <span>表格可以覆盖这些字段</span>
                <button class="chip" style="height:28px" :data-on="allFields" @click="fields = allFields ? [] : FIELD_OPTS.map(f => f[0])">
                  {{ allFields ? '全不选' : '全选' }}
                </button>
              </div>
              <div class="mode-row" style="flex-wrap:wrap;gap:6px">
                <button v-for="f in FIELD_OPTS" :key="f[0]" class="chip"
                        :data-on="fields.includes(f[0])" @click="toggleField(f[0])">{{ f[1] }}</button>
              </div>
              <div class="hint" style="margin-top:6px">没勾的字段以本机为准，不会被这张表改掉。</div>
            </template>

            <div class="imp-foot-note">
              <div v-if="stats.newCats.length">会新建分类：{{ stats.newCats.join('、') }}</div>
              库存写进当前店铺「{{ activeStore ? activeStore.name : '' }}」，仓库库存不动。
            </div>
          </template>
        </template>

        <template v-else>
          <section class="export-hero">
            <div class="export-title">
              <span class="export-ico"><AppIcon name="box" :size="20" /></span>
              <div>
                <b>整店商品，随时带走</b>
                <span>商品档案与库存导成 Excel，描述和图片链接只在各自格子里换行；改完也能导回来。</span>
              </div>
            </div>
            <div class="export-kpis">
              <div><b>{{ products.length }}</b><span>商品档案</span></div>
              <div><b>40</b><span>销售细则列</span></div>
              <div><b>{{ cloudExportOn ? '云链接' : '本地' }}</b><span>当前导出方式</span></div>
            </div>
          </section>

          <div class="export-mode" :data-on="cloudExportOn">
            <AppIcon :name="cloudExportOn ? 'cloud' : 'download'" :size="17" />
            <div>
              <b>{{ cloudExportOn ? '云导出已开启' : '直接下载到本机' }}</b>
              <span>{{ cloudExportOn
                ? '导出后会给 8-3.de5.net 的下载链接，默认 1 小时有效；微信里复制到系统浏览器打开。'
                : '导出直接落到本机；微信里如果点不动下载，可去「我的 → 数据同步」打开云导出。' }}</span>
            </div>
          </div>

          <div class="tools">
            <div class="tools-head">
              <div>
                <b>导出与备份</b>
                <span>导入前先导一份，改错了还能对照回来</span>
              </div>
              <em>{{ products.length }} 个商品</em>
            </div>
            <div class="tool-grid">
              <button class="tool" type="button" :disabled="exporting" @click="exportCurrent">
                <span class="tool-ico"><AppIcon name="box" :size="17" /></span>
                <span class="tool-txt"><b>{{ exporting ? '正在导出…' : '导出商品档案与库存' }}</b><span>15 列档案 + 本店库存；描述、图片链接各自换行，不串格</span></span>
                <span class="tool-tag">Excel</span>
              </button>
              <button class="tool wide accent" type="button" :disabled="!allow('product:write')" @click="emit('detail')">
                <span class="tool-ico"><AppIcon name="chart" :size="18" /></span>
                <span class="tool-txt"><b>商品销售细则</b><span>销量 · 实收 · 毛利 · 毛利率 · 库存货值 · 分装统计，共 40 列</span></span>
                <span class="tool-tag hot">经营分析</span>
              </button>
            </div>
            <p class="tools-note">销售细则按当前店铺累计订单汇总；整单折扣会按原价占比分摊到每个商品，毛利加总能对上订单。</p>
          </div>
        </template>
      </div>

      <footer class="sheet-foot">
        <var-button size="normal" @click="emit('update:show', false)">关闭</var-button>
        <var-button v-if="tab === 'import'" type="primary" size="normal" :disabled="!preview || !stats.valid.length" @click="doImport">
          导入 {{ stats ? stats.valid.length : 0 }} 个
        </var-button>
        <var-button v-else type="primary" size="normal" @click="tab = 'import'">去导入商品</var-button>
      </footer>
    </div>
  </var-popup>
</template>

<style scoped>
.sheet { display: flex; flex-direction: column; height: 88dvh; background: hsl(var(--hsl-body)); border-radius: 18px 18px 0 0; overflow: hidden; }
/* 桌面预览时别把弹层拉成整屏宽：内容按手机卡片设计，限宽后阅读距离更短 */
.imp-sheet { width: min(100%, 680px); margin: 0 auto; height: auto; max-height: 88dvh; }
/* 内容少时贴着底部收起来，预览表格变长后再撑到 88dvh 内部滚动，不再固定留一大片空白 */
.imp-sheet .sheet-head { padding: 16px 16px 8px; }
.imp-head .head-main { min-width: 0; }
.imp-head b { font-size: 18px; letter-spacing: -.2px; }
.imp-head span { display: block; margin-top: 2px; font-size: 11px; color: var(--mute); }

/* 分段切换：导入 / 导出各占一半，选中项抬成白卡，正文只显示当前那一页 */
.sheet-tabs {
  flex: 0 0 auto; display: grid; grid-template-columns: 1fr 1fr; gap: 4px;
  margin: 0 16px 10px; padding: 4px; border-radius: 13px;
  background: var(--paper-2); border: 1px solid var(--line);
}
.sheet-tabs button {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
  min-width: 0; padding: 7px 8px; border-radius: 9px; color: var(--mute);
  transition: background .16s ease, color .16s ease, box-shadow .16s ease;
}
.sheet-tabs button b { font-size: 13px; font-weight: 650; }
.sheet-tabs button span { font-size: 10px; opacity: .85; white-space: nowrap; }
.sheet-tabs button[data-on='true'] {
  background: var(--card); color: var(--jade);
  box-shadow: 0 2px 8px -5px rgba(0, 0, 0, .4);
}
.imp-body { padding-top: 2px; }

.drop { display: flex; align-items: center; gap: 12px; padding: 14px; border: 1px dashed var(--line-2); border-radius: 14px; background: var(--card); cursor: pointer; }
.drop[data-loading='true'] { opacity: .75; }
.drop-ico { width: 42px; height: 42px; border-radius: 12px; background: var(--jade-soft); color: var(--jade); display: grid; place-items: center; flex: 0 0 auto; }
.drop-txt { flex: 1; min-width: 0; }
.drop-txt b { display: block; font-size: 14px; }
.drop-txt span { display: block; font-size: 11.5px; color: var(--mute); }
.drop-act { flex: 0 0 auto; font-size: 12.5px; color: var(--jade); border: 1px solid var(--jade); border-radius: 8px; padding: 5px 10px; }

/* 三条最关键的口径先摆出来；详细列名收进 details，避免一打开就是一大段说明 */
.tpl-row {
  display: flex; align-items: center; gap: 10px; width: 100%; margin-top: 10px;
  padding: 10px 11px; border-radius: 12px; text-align: left;
  border: 1px dashed var(--jade-line); background: var(--jade-soft);
}
.tpl-ico {
  flex: 0 0 30px; height: 30px; border-radius: 9px; background: #fff;
  color: var(--jade); display: inline-flex; align-items: center; justify-content: center;
}
.tpl-txt { flex: 1; min-width: 0; display: block; }
.tpl-txt b { display: block; font-size: 12.5px; color: var(--ink); }
.tpl-txt span { display: block; margin-top: 2px; font-size: 10.5px; line-height: 1.55; color: var(--mute); }
.tpl-tag { flex: 0 0 auto; font-size: 9.5px; color: var(--jade); font-family: var(--mono); }

/* 批量录入：和「下载模板」同一条视觉带，但用实线+右侧箭头，表示是另一个页面 */
.bulk-row {
  display: flex; align-items: center; gap: 10px; width: 100%; margin-top: 8px;
  padding: 10px 11px; border-radius: 12px; text-align: left;
  border: 1px solid var(--line); background: var(--card);
}
.bulk-row:active { opacity: .82; }
.bulk-ico {
  flex: 0 0 30px; height: 30px; border-radius: 9px; background: #F0F7F4;
  color: var(--jade); display: inline-flex; align-items: center; justify-content: center;
}
.bulk-txt { flex: 1; min-width: 0; display: block; }
.bulk-txt b { display: flex; align-items: center; gap: 5px; font-size: 12.5px; color: var(--ink); }
.bulk-txt b em {
  font-style: normal; font-size: 8.5px; font-weight: 800; line-height: 1;
  color: #fff; background: var(--clay); border-radius: 4px; padding: 2px 4px;
}
.bulk-txt span { display: block; margin-top: 2px; font-size: 10.5px; line-height: 1.55; color: var(--mute); }
.bulk-go { flex: 0 0 auto; display: inline-flex; align-items: center; font-size: 10px; color: var(--jade); }

/* 工具交回的行：先明确告诉用户「不用再选文件」 */
.bulk-handoff {
  display: flex; align-items: center; gap: 9px; margin-bottom: 10px; padding: 10px 11px;
  border-radius: 12px; border: 1px solid var(--jade-line); background: var(--jade-soft);
}
.bh-ico { flex: 0 0 28px; height: 28px; border-radius: 50%; background: #fff; color: var(--jade); display: grid; place-items: center; }
.bh-txt { flex: 1; min-width: 0; }
.bh-txt b { display: block; font-size: 11.5px; color: var(--ink); }
.bh-txt span { display: block; margin-top: 1px; font-size: 10px; line-height: 1.5; color: var(--mute); }
.col-legend { display: grid; gap: 4px; margin: 7px 0 6px; }
.col-legend span { display: block; font-size: 11px; line-height: 1.65; color: var(--ink-2, var(--mute)); }
.col-legend b { color: var(--ink); font-weight: 650; }
.quick-facts {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; margin-top: 10px;
}
.quick-facts span {
  min-width: 0; padding: 8px 9px; border-radius: 10px; background: var(--card);
  border: 1px solid var(--line); font-size: 10px; line-height: 1.45; color: var(--mute);
}
.quick-facts b { display: block; margin-bottom: 1px; font-size: 11px; color: var(--ink-2); }
.imp-help { margin-top: 10px; border: 1px solid var(--line); border-radius: 11px; background: var(--card); }
.imp-help summary {
  padding: 9px 11px; font-size: 11.5px; color: var(--ink-2); cursor: pointer; list-style: none;
  display: flex; align-items: center; justify-content: space-between;
}
.imp-help summary::after { content: '展开'; font-size: 10px; color: var(--jade); }
.imp-help[open] summary::after { content: '收起'; }
.imp-help p { margin: 0; padding: 0 11px 11px; font-size: 11px; line-height: 1.8; color: var(--mute); }
.imp-help[open] summary { border-bottom: 1px solid var(--line); }

/* 预览先给三个数字，再落到表格；表格横向不撑破弹层 */
.imp-metrics {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 14px;
  padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--card);
}
.imp-metrics div { min-width: 0; }
.imp-metrics b { display: block; font-size: 17px; font-family: var(--mono); line-height: 1.25; color: var(--ink); }
.imp-metrics span { display: block; margin-top: 1px; font-size: 10px; color: var(--mute); }
.imp-metrics .ok b { color: var(--jade); }
.imp-metrics .bad b { color: var(--clay); }
.imp-file { margin-top: 7px; font-size: 11px; line-height: 1.6; color: var(--mute); word-break: break-all; }

.imp-table-wrap { margin-top: 10px; overflow-x: auto; border-radius: 10px; }
.imp { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 12px; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
.imp th { background: var(--paper-2, #E6EAE3); text-align: left; padding: 7px 6px; font-weight: 600; color: var(--ink-2); }
.imp td { padding: 6px; border-top: 1px solid var(--line); color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.imp td.num { text-align: right; font-family: var(--mono); }
.imp td.bad { color: var(--clay); }
.mode-row { display: flex; gap: 7px; flex-wrap: wrap; }
.imp-foot-note { margin-top: 12px; font-size: 11px; line-height: 1.75; color: var(--mute); }

/* 导出页：先给整店概览 + 当前导出方式，再给三张可点的导出卡 */
.export-hero {
  padding: 13px; border: 1px solid var(--line); border-radius: 15px;
  background: linear-gradient(135deg, var(--jade-soft), var(--card) 68%);
}
.export-title { display: flex; align-items: flex-start; gap: 10px; }
.export-ico {
  width: 38px; height: 38px; flex: 0 0 auto; border-radius: 11px;
  display: grid; place-items: center; background: var(--jade); color: #fff;
}
.export-title > div { min-width: 0; }
.export-title b { display: block; font-size: 14px; color: var(--ink); }
.export-title span { display: block; margin-top: 3px; font-size: 10.5px; line-height: 1.55; color: var(--mute); }
.export-kpis {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px;
  margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--jade-line);
}
.export-kpis div { min-width: 0; }
.export-kpis b { display: block; font-size: 15px; font-family: var(--mono); color: var(--jade); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.export-kpis span { display: block; margin-top: 1px; font-size: 10px; color: var(--mute); }

.export-mode {
  display: flex; align-items: flex-start; gap: 9px; margin-top: 10px; padding: 10px 11px;
  border: 1px solid var(--line); border-radius: 11px; background: var(--card); color: var(--mute);
}
.export-mode[data-on='true'] { border-color: var(--jade-line); background: var(--jade-soft); color: var(--jade); }
.export-mode > svg { flex: 0 0 auto; margin-top: 1px; }
.export-mode div { min-width: 0; }
.export-mode b { display: block; font-size: 12px; color: var(--ink); }
.export-mode span { display: block; margin-top: 2px; font-size: 10.5px; line-height: 1.55; color: var(--mute); }

.tools { margin-top: 12px; padding: 13px; border: 1px solid var(--line); border-radius: 15px; background: var(--card); }
.tools-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.tools-head b { display: block; font-size: 13.5px; color: var(--ink); }
.tools-head span { display: block; margin-top: 2px; font-size: 11px; color: var(--mute); line-height: 1.5; }
.tools-head em { flex: 0 0 auto; font-style: normal; font-size: 10.5px; color: var(--jade-deep); background: var(--jade-soft); border: 1px solid var(--jade-line); border-radius: 999px; padding: 3px 8px; }
.tool-grid { display: grid; gap: 8px; }
@media (min-width: 560px) { .tool-grid { grid-template-columns: 1fr 1fr; } .tool-grid .wide { grid-column: 1 / -1; } }
.tool { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 11px; text-align: left; border: 1px solid var(--line); border-radius: 12px; background: var(--paper-2, #F6F8F5); color: var(--ink); cursor: pointer; transition: .16s; }
.tool:active { transform: scale(.985); }
.tool:disabled { opacity: .55; cursor: default; }
.tool.accent { border-color: var(--jade-line); background: linear-gradient(135deg, var(--jade-soft), var(--card) 70%); }
.tool-ico { flex: 0 0 auto; width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: var(--card); border: 1px solid var(--line); color: var(--jade-deep); }
.tool.accent .tool-ico { background: var(--jade); border-color: var(--jade); color: #fff; }
.tool-txt { flex: 1; min-width: 0; }
.tool-txt b { display: block; font-size: 12.5px; }
.tool-txt span { display: block; margin-top: 2px; font-size: 10.5px; color: var(--mute); line-height: 1.5; }
.tool-tag { flex: 0 0 auto; font-size: 9.5px; letter-spacing: .04em; color: var(--ink-3); border: 1px solid var(--line); border-radius: 999px; padding: 3px 7px; }
.tool-tag.hot { color: var(--jade-deep); border-color: var(--jade-line); background: var(--card); }
.tools-note { margin: 9px 2px 0; font-size: 10.5px; line-height: 1.65; color: var(--mute); }

.sheet-foot { display: flex; gap: 10px; justify-content: flex-end; padding: 10px 16px calc(14px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: var(--card); }
</style>
