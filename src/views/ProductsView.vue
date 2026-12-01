<script setup>
/**
 * 商品库：手机一列、平板两列、电脑三列
 * 代理模式下列表只读，点击只会提示（店主才能编辑）。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import ProductThumb from '../components/ProductThumb.vue'
import MoneyText from '../components/MoneyText.vue'
import ProductEditor from '../components/ProductEditor.vue'
import ProductDetailSheet from '../components/ProductDetailSheet.vue'
import ImportSheet from '../components/ImportSheet.vue'
import CategorySheet from '../components/CategorySheet.vue'
import SplitSheet from '../components/SplitSheet.vue'
import HelpTip from '../components/HelpTip.vue'
import {
  state, products, categories, categoryTree, productsInCategory, activeStore, allow, showCost, isAgent,
  storeStockOf, totalStockOf, overviewOf, refillList, storeWarehouseIds, tip, productShares, saveExportFile
} from '../store/app'
const shares = computed(() => productShares.value)
import { money, fmtQty, money2 } from '../core/units'
import { toCSV } from '../core/csv'
import { buildProductSalesDetail, PRODUCT_SALES_HEADERS } from '../core/productSales'
import { go, goWarehouses, withBusy, nav } from '../store/nav'

const q = ref('')
/* 本店挂载了几个仓库：显示在库存卡右侧，让「总数」的口径一眼能对上 */
const whCount = computed(() => storeWarehouseIds.value.length)
const cat = ref('all')
const editorOpen = ref(false)
const editingId = ref('')
/* 商品详情：卡片点开先看图和介绍；店主可在详情里再进编辑 */
const detailOpen = ref(false)
const detailId = ref('')
const importOpen = ref(false)
/* 导入完成：强制回到「全部」+ 清搜索，保证 0 库存的新商品也能看到 */
function afterImport () {
  cat.value = 'all'
  q.value = ''
}
const catOpen = ref(false)
const splitOpen = ref(false)

/**
 * 导出商品销售细则
 * ------------------------------------------------------------------------
 * 和「商品表」不同：这份表把商品档案 + 当前店累计销量 + 毛利 + 库存货值放一行，
 * 用来回答“哪个商品卖得多、赚得多、还压了多少货”。
 *
 * 为什么用 withBusy：
 *   1 万笔订单要遍历两遍（销量/成交单数），手机上要几百毫秒；按钮必须先给遮罩，
 *   否则用户会连点导出，重复上传云文件。
 * 为什么走 saveExportFile：
 *   v3.11.81 的云导出开关统一在 store/app.js，这份新表也必须自动跟随开关，
 *   不能在页面里直接 downloadText，否则开了云导出还是落本地。
 */
async function exportSalesDetail () {
  const store = activeStore.value
  if (!store) return
  if (!allow('product:write')) { tip('当前身份只能查看商品，销售细则含成本，请用店主身份导出'); return }
  return withBusy('正在汇总商品销售细则…', async () => {
    /* 【统计范围】-当前店铺全部商品 + 当前店铺累计订单，不受页面分类/搜索影响：
       导出是一份总账，用户搜了“胶带”也不该只导出胶带。 */
    const { rows, summary } = buildProductSalesDetail({
      products: products.value,
      orders: state.collections.orders,
      categories: state.collections.categories,
      stocks: state.collections.stocks,
      storeId: store.id,
      warehouseIds: storeWarehouseIds.value
    })
    const date = new Date().toISOString().slice(0, 10)
    const meta = [
      ['# 83摊盈助手 · 商品销售细则'],
      ['# 店铺', store.name || ''],
      ['# 统计范围', '当前店铺累计订单（全部历史订单，含已完成的现金/扫码单）'],
      ['# 商品数', summary.productCount],
      ['# 库存成本总价值', summary.stockCostValue],
      ['# 库存售价总价值', summary.stockRetailValue],
      ['# 累计销售实收', summary.salesReceived],
      ['# 累计销售成本', summary.salesCost],
      ['# 累计销售毛利', summary.salesProfit],
      ['# 综合毛利率%', summary.grossRate],
      ['# 金额口径', '实收按订单行原价占比分摊整单折扣/抹零；毛利=分摊实收-行成本；库存=本店+已挂载仓库'],
      ['# 导出时间', new Date().toLocaleString('zh-CN', { hour12: false })],
      []
    ]
    const csv = toCSV([...meta, PRODUCT_SALES_HEADERS, ...rows])
    const safeStore = String(store.name || '本店').replace(/[\\/:*?"<>|]/g, '-')
    const name = '83摊盈助手-商品销售细则-' + safeStore + '-' + date + '.csv'
    const r = await saveExportFile({ name, text: csv, mime: 'text/csv;charset=utf-8' })
    if (!r.cloud && r.ok) tip('已导出 ' + summary.productCount + ' 个商品的销售细则')
    else if (!r.cloud && !r.ok) tip('这个浏览器不让下载，请在浏览器里打开本页', 'error')
  }, { immediate: true, min: 420 })
}


const store = computed(() => activeStore.value)
const overview = computed(() => store.value ? overviewOf('store', store.value.id) : { count: 0, value: 0, lines: [] })
/* 一级分类连同它的二级一起计数：点「胶带」应该看到整卷 + 分装 */
const tree = computed(() => categoryTree.value.map(t => ({
  ...t,
  n: productsInCategory(t.id).length,
  children: t.children.map(ch => ({ ...ch, n: products.value.filter(p => p.cat === ch.id).length }))
})))

/** 当前选中项所属的一级分类（用来决定第二排二级分类要不要出现） */
const activeParent = computed(() => {
  if (cat.value === 'all' || cat.value === 'stock') return null
  return tree.value.find(t => t.id === cat.value || t.children.some(ch => ch.id === cat.value)) || null
})

/* 有库存：只按「店里能卖的」算（店内 + 已挂载仓库），和收银台口径一致 */
/* 【性能】-库存索引：一次遍历 stocks 建好映射，别在模板里对每个商品各扫一遍库存数组。
   500 商品 × 1300 库存行那种体量下，逐个 find 会让开商品页卡一秒多。 */
const stockIdx = computed(() => {
  const sid = store.value ? store.value.id : ''
  const whIds = new Set(storeWarehouseIds.value || [])
  const map = new Map()   // productId -> { store, total }
  for (const s of state.collections.stocks) {
    const cur = map.get(s.productId) || { store: 0, total: 0 }
    if (s.locType === 'store' && s.locId === sid) cur.store += Number(s.qty) || 0
    if ((s.locType === 'store' && s.locId === sid) || (s.locType === 'warehouse' && whIds.has(s.locId))) cur.total += Number(s.qty) || 0
    map.set(s.productId, cur)
  }
  return map
})
const sq = p => (stockIdx.value.get(p.id) || {}).store || 0
const tq = p => (stockIdx.value.get(p.id) || {}).total || 0

const stockCount = computed(() => products.value.filter(p => sq(p) > 0).length)
const list = computed(() => {
  const kw = q.value.trim().toLowerCase()
  /* 【范围】-分类筛选：点一级分类要连带它下面的二级一起出来（productsInCategory 已处理） */
  const scope = cat.value === 'all'
    ? products.value
    : cat.value === 'stock'
      ? products.value.filter(p => sq(p) > 0)
      : productsInCategory(cat.value)
  return scope.filter(p => {
    if (!kw) return true
    return (p.name || '').toLowerCase().includes(kw) || (p.barcode || '').includes(kw)
  })
})

/* 列表卡片只留名称、库存、价格，介绍收进「商品详情」里，避免长介绍把卡片撑得参差不齐。
   想读介绍：点卡片 → 详情弹层；想改商品：详情里点「编辑这件商品」。 */

/* 【虚拟滚动】-商品库超过 120 款才启用，几百上千款也只挂可视区的卡片。
   卡片在虚拟模式下固定 124px 高、介绍只留一行，这样行高稳定，滚动条不会跳。
   120 款以内保持原来的自适应高度，介绍仍可点开看全文。 */
const VIRTUAL_MIN = 120
const CARD_H = 100
const CARD_GAP = 9
const ROW_STRIDE = CARD_H + CARD_GAP
const scrollerEl = ref(null)
const gridEl = ref(null)
const listW = ref(360)
const vStart = ref(0)
const vEnd = ref(40)
const strictVirtual = computed(() => list.value.length > VIRTUAL_MIN)
const perRow = computed(() => (listW.value >= 640 ? 2 : 1))
const totalRows = computed(() => Math.ceil(list.value.length / perRow.value))
const visibleList = computed(() => strictVirtual.value
  ? list.value.slice(vStart.value, vEnd.value)
  : list.value)
const padTop = computed(() => strictVirtual.value
  ? Math.floor(vStart.value / perRow.value) * ROW_STRIDE
  : 0)
const padBottom = computed(() => {
  if (!strictVirtual.value) return 0
  const lastRow = Math.ceil(vEnd.value / perRow.value)
  return Math.max(0, (totalRows.value - lastRow) * ROW_STRIDE)
})
/* 【虚拟高度】-总高度必须一次算死：只给上下 padding 时，可视行数一变，
   grid 的实际高度会跟着变，滚动条和滚动区就会越滚越短。
   这里按“总行数 × 行距”给 minHeight，padding 只负责把首尾空白顶开，总高度始终不变。 */
const gridTotalHeight = computed(() => totalRows.value * ROW_STRIDE)
const gridStyle = computed(() => strictVirtual.value
  ? {
      paddingTop: padTop.value + 'px',
      paddingBottom: padBottom.value + 'px',
      minHeight: gridTotalHeight.value + 'px'
    }
  : null)
let scrollRaf = 0
function updateVirtual () {
  scrollRaf = 0
  const scroller = scrollerEl.value
  const grid = gridEl.value
  if (!scroller || !grid || !strictVirtual.value) return
  /* 【内部滚动】-网格在滚动容器内，offsetParent 就是 .prod-scroll（已设 position:relative）。
     offsetTop 是它相对容器内容顶部的固定位置，不会随 scrollTop 变化；
     用它减去当前 scrollTop，才知道“已经滚过商品区多少”，再去算首行。 */
  const gridTop = grid.offsetTop
  const firstVisibleRow = Math.max(0, Math.floor(Math.max(0, scroller.scrollTop - gridTop) / ROW_STRIDE) - 2)
  const needRows = Math.ceil((scroller.clientHeight || 800) / ROW_STRIDE) + 4
  const start = Math.min(list.value.length, firstVisibleRow * perRow.value)
  const end = Math.min(list.value.length, start + needRows * perRow.value)
  vStart.value = start
  vEnd.value = end
}
function onListScroll () {
  if (scrollRaf) return
  scrollRaf = requestAnimationFrame(updateVirtual)
}
function resetListScroll () {
  vStart.value = 0
  vEnd.value = perRow.value * 30
  nextTick(() => {
    const scroller = scrollerEl.value
    if (scroller) scroller.scrollTop = 0
    updateVirtual()
  })
}
function measureList () {
  const grid = gridEl.value
  if (grid && grid.clientWidth > 0) listW.value = grid.clientWidth
  updateVirtual()
}
let listRO = null
function attachListResize () {
  if (listRO) { listRO.disconnect(); listRO = null }
  const grid = gridEl.value
  if (!grid || typeof ResizeObserver === 'undefined') { measureList(); return }
  /* 只观察滚动容器。不要再观察 grid：updateVirtual 会改 grid 的 padding，
     grid 尺寸一变又回调 measureList，容易形成“改 padding → 触发 resize → 再算可视区”的回路。 */
  listRO = new ResizeObserver(measureList)
  const scroller = scrollerEl.value
  if (scroller) listRO.observe(scroller)
  measureList()
}
/* 【批量录入】-工具页填完会把行留在 localStorage，再发一条同源消息。
   这里只负责把导入弹层打开；弹层挂载时会自己把行读成预览，不重复传数据。 */
function onBulkHandoff (e) {
  if (e.origin !== location.origin) return
  if (!e.data || e.data.type !== '83-bulk-import') return
  if (nav.view !== 'products') go('products')
  nextTick(openImport)
}
onMounted(() => {
  /* 滚动事件挂在自己的列表容器上；window 只负责尺寸变化时补算可视区 */
  window.addEventListener('resize', onListScroll, { passive: true })
  window.addEventListener('message', onBulkHandoff)
  nextTick(() => {
    attachListResize()
    updateVirtual()
    /* 地址栏兜底：工具页没有 opener 时用 ?open=import 跳回来 */
    if (nav.pendingImport) {
      nav.pendingImport = false
      openImport()
    }
  })
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', onListScroll)
  window.removeEventListener('message', onBulkHandoff)
  if (listRO) { listRO.disconnect(); listRO = null }
  if (scrollRaf) cancelAnimationFrame(scrollRaf)
})
watch([() => cat.value, () => q.value, () => (store.value ? store.value.id : '')], () => {
  nextTick(resetListScroll)
})
watch([() => list.value.length, perRow], () => nextTick(updateVirtual))

const uncosted = computed(() => products.value.filter(p => !p.cost).length)
const refills = computed(() => refillList())

function openNew () {
  if (!allow('product:write')) { tip('代理模式不能新增商品'); return }
  editingId.value = ''
  editorOpen.value = true
}
function openDetail (p) {
  detailId.value = p.id
  detailOpen.value = true
}
function editFromDetail (id) {
  if (!allow('product:write')) { tip('代理只能看商品：名称、价格、库存由店主维护'); return }
  detailOpen.value = false
  editingId.value = id
  editorOpen.value = true
}
function openEdit (p) {
  if (!allow('product:write')) { tip('代理只能看商品：名称、价格、库存由店主维护'); return }
  editingId.value = p.id
  editorOpen.value = true
}
function openImport () {
  if (!allow('import:write')) { tip('代理模式不能导入商品'); return }
  importOpen.value = true
}
</script>

<template>
  <div class="page prod-page">
    <!-- 【固定区】-标题、库存、搜索、提示、分类 tabs 全部不滚，只有下面的商品列表滚。
         这样翻几百个商品时，顶部身份和分类筛选始终在原地，不会滑走。 -->
    <div class="prod-fixed">
      <div class="topbar prod-topbar">
      <div>
        <div class="title title-with-tip">
          商品库
          <HelpTip
            title="毛利是怎么算的"
            tip="每件商品的进价、包装这类花费记成成本，售价减去成本就是这个商品每卖一件大概能赚多少。没填成本的商品不好算，所以不参与毛利统计。"
            example="卖 ¥15.80，进货 ¥8，包装 ¥1 → 每件大约赚 ¥6.80。"
          />
        </div>
        <div class="sub">{{ store ? store.name : '当前店铺' }} · {{ products.length }} 个商品</div>
      </div>
      <div class="spacer" />
      <!-- 分类管理放在顶栏：它是「结构维护」，不是筛选条件，和分类 chips 混在一起会被误点 -->
      <button class="icon-btn" aria-label="分装拆卷" @click="splitOpen = true"><AppIcon name="split" :size="17" /></button>
      <button class="icon-btn" aria-label="分类管理" @click="catOpen = true"><AppIcon name="list" :size="17" /></button>
      <template v-if="allow('product:write')">
        <button class="icon-btn" aria-label="导入导出" @click="openImport"><AppIcon name="upload" :size="18" /></button>
        <button class="icon-btn" aria-label="新增" @click="openNew"><AppIcon name="plus" :size="18" /></button>
      </template>
    </div>

    <!-- 【界面】-标题和四个动作按钮吸顶，商品库不会滚着滚着失去标题。
         库存卡和搜索回到正常文档流、上下分开：不再挤成一行，也不会盖住标题。 -->
    <button v-if="!isAgent" class="prod-inv-row" :title="'去仓库调拨：本店已挂 ' + whCount + ' 个仓库'" @click="goWarehouses">
      <span class="ico"><AppIcon name="layers" :size="18" /></span>
      <span class="txt">
        <b>{{ showCost ? '店内库存 ' + money(overview.value) : '店内可卖 ' + overview.count + ' 款' }}</b>
        <span>{{ overview.count }} 个商品在店 · 仓库里的货另算</span>
      </span>
      <span class="right">仓库<AppIcon name="chev" :size="14" /><em>{{ whCount }} 个已挂</em></span>
    </button>
    <div v-else class="prod-inv-row static">
      <span class="ico"><AppIcon name="layers" :size="18" /></span>
      <span class="txt">
        <b>店内可卖 {{ overview.count }} 个商品</b>
        <span>{{ store ? store.name : '' }} · 库存与价格由店主维护</span>
      </span>
      <span class="right"><b>代理</b><em>只读商品</em></span>
    </div>

    <div class="search prod-search">
      <AppIcon name="search" :size="16" />
      <input v-model="q" type="search" placeholder="搜商品名或条码" />
    </div>

    <div v-if="showCost && uncosted" class="banner" style="margin-top:12px">
      <AppIcon name="alert" :size="16" />
      {{ uncosted }} 个商品没填成本，毛利会偏高。买货时顺手记一下成本，统计才准。
    </div>
    <div v-if="refills.length" class="banner jade" style="margin-top:12px" @click="goWarehouses">
      <AppIcon name="layers" :size="16" />
      {{ refills.length }} 个商品店里见底了，仓库还有货 —— 去仓库调拨
    </div>

    <!-- 分类：和收银台同一套 tabs 样式（下划线切换，横滑，不占竖排高度） -->
    <div class="tabs" style="margin-top:8px">
      <button :data-on="cat === 'all'" @click="cat = 'all'">全部<span class="n">{{ products.length }}</span></button>
      <button :data-on="cat === 'stock'" @click="cat = 'stock'">有库存 {{ stockCount }}</button>
      <button
        v-for="x in tree"
        :key="x.id"
        :data-on="cat === x.id || x.children.some(ch => cat === ch.id)"
        @click="cat = x.id"
      >{{ x.name }}<span class="n">{{ x.n }}</span></button>
    </div>

    <!-- 二级分类：选中某个一级（或它的子类）时才展开，同样用 tabs -->
    <div v-if="activeParent && activeParent.children.length" class="tabs sub" style="margin-top:4px">
      <button :data-on="cat === activeParent.id" @click="cat = activeParent.id">全部</button>
      <button v-for="ch in activeParent.children" :key="ch.id" :data-on="cat === ch.id" @click="cat = ch.id">{{ ch.name }}<span class="n">{{ ch.n }}</span></button>
    </div>
    </div><!-- /prod-fixed -->

    <!-- 【列表区】-独立滚动：只有商品卡片滚动，上面的标题、库存、搜索、tabs 全部固定。 -->
    <div ref="scrollerEl" class="prod-scroll" @scroll.passive="onListScroll">
    <div ref="gridEl" class="grid-products" :class="{ vgrid: strictVirtual }" style="margin-top:10px" :style="gridStyle">
      <button v-for="p in visibleList" :key="p.id" class="prod p-card" :class="{ 'low-stock': p.lowStock && sq(p) <= p.lowStock, virtual: strictVirtual }" @click="openDetail(p)">
        <ProductThumb :product="p" :size="104" />
        <div class="meta">
          <!-- 标题固定两行：超出裁掉，角标另起一行，长名字不会压住下面的介绍和库存 -->
          <b class="p-name" :title="p.name">{{ p.name }}</b>
          <div v-if="(p.lowStock && sq(p) <= p.lowStock) || (p.storeId && store && p.storeId !== store.id) || shares[p.id]" class="p-badges">
            <span v-if="p.lowStock && sq(p) <= p.lowStock" class="low-badge">补货</span>
            <span v-if="p.storeId && store && p.storeId !== store.id" class="share-badge">仓库共享</span>
            <!-- 反向提示：这是我的货，但有别的店通过挂载仓库在卖它 -->
            <span v-if="shares[p.id]" class="share-badge out" :title="'共享给：' + shares[p.id].join('、')">共享给 {{ shares[p.id].length }} 店</span>
          </div>
          <span class="p-stock" :class="{ low: p.lowStock && sq(p) <= p.lowStock }">
            <em class="st-store">店内 <b>{{ fmtQty(sq(p), '') }}</b></em>
            <em class="st-total">总 {{ fmtQty(tq(p), p.unit) }}</em>
          </span>
        </div>
        <div class="p-side">
          <div class="price"><MoneyText :value="p.price" :label="p.name + '·售价'" /></div>
          <div class="p-unit">/{{ p.unit }}</div>
          <span class="p-view">详情 ›</span>
        </div>
      </button>
      <div v-if="!list.length" class="empty" style="grid-column:1/-1">
        <b>本店还没有商品</b>点右上角 + 新增，或去仓库页把有货的仓库挂到本店 —— 仓库里商品的分类和商品会自动带到本店
      </div>
    </div>
    </div><!-- /prod-scroll -->


    <ProductDetailSheet v-model:show="detailOpen" :product-id="detailId" @edit="editFromDetail" />
    <ProductEditor v-model:show="editorOpen" :product-id="editingId" />
    <ImportSheet v-model:show="importOpen" @done="afterImport" @detail="importOpen = false; exportSalesDetail()" />
    <CategorySheet v-model:show="catOpen" />
    <SplitSheet v-model:show="splitOpen" />
  </div>
</template>

<style scoped>
/* ---------- 顶部：只让商品列表滚，标题/库存/搜索/tabs 全部留在原地 ----------
   旧方案整页滚，只做一个吸顶标题栏；翻到第 200 个商品时，库存、搜索和分类 tabs 都滑走了。
   现在页面自身不滚，固定区高度不变，下面的 .prod-scroll 单独滚。 */
.prod-page {
  --prod-pad: 16px;
  height: calc(100dvh - 74px);
  display: flex; flex-direction: column;
  padding: 0 var(--prod-pad);
  overflow: hidden;
}
.prod-fixed { flex: 0 0 auto; padding-top: calc(14px + env(safe-area-inset-top, 0px)); }
.prod-scroll {
  position: relative;
  flex: 1 1 auto; min-height: 0;
  overflow-y: auto; overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  /* 滚动条占位固定：出现/消失时不挤掉内容宽度；关闭滚动锚定，避免 padding 变化时浏览器自行挪 scrollTop */
  scrollbar-gutter: stable;
  overflow-anchor: none;
  margin: 0 calc(-1 * var(--prod-pad));
  padding: 0 var(--prod-pad) calc(14px + env(safe-area-inset-bottom, 0px));
}
.prod-topbar {
  position: static;
  margin: 0 0 10px;
  padding: 0 0 8px;
  background: transparent;
  border-bottom: 1px solid var(--line);
}
.prod-inv-row {
  width: 100%; display: flex; align-items: center; gap: 10px;
  padding: 8px 11px; border-radius: 12px; border: 1px solid var(--line);
  background: var(--card); color: var(--ink-2); font-family: inherit; text-align: left;
}
.prod-inv-row.static { cursor: default; }
.prod-inv-row .ico {
  width: 30px; height: 30px; flex: 0 0 auto; border-radius: 9px;
  display: grid; place-items: center;
  background: var(--jade-soft); color: var(--jade);
}
.prod-inv-row .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.prod-inv-row .txt b { font-size: 13px; line-height: 1.3; color: var(--ink); }
.prod-inv-row .txt span {
  display: block; margin-top: 1px; font-size: 10.5px; line-height: 1.35;
  color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.prod-inv-row .right {
  flex: 0 0 auto; display: flex; align-items: center; gap: 2px;
  font-size: 11px; color: var(--ink-3);
}
.prod-inv-row .right em { font-style: normal; font-size: 9.5px; color: var(--mute); }
.prod-inv-row .right b { font-size: 12px; color: var(--ink-2); }
.prod-search { width: 100%; height: 38px; margin-top: 8px; }
.prod-search input { font-size: 14px; }
@media (min-width: 860px) {
  .prod-page { --prod-pad: 28px; height: calc(100dvh - 24px); padding: 0 var(--prod-pad); }
  .prod-fixed { padding-top: 26px; }
  .prod-scroll { padding-bottom: 28px; }
  .prod-inv-row { padding: 9px 13px; }
  .prod-search { height: 42px; margin-top: 9px; }
  .prod-search input { font-size: 15px; }
}

/* ---------- 商品库卡片：图 4:3 固定、名称两行、库存和价格分开看得清 ----------
   原来的行是「一列全塞满 + 价格靠右挤」，长名字和长介绍都会把数字吃掉，
   这里把图片、正文、价格分成三块，正文里名称/介绍/库存各占一行。 */
.p-card {
  gap: 12px; padding: 9px 12px; align-items: stretch; border-radius: 15px;
  background: var(--card); border: 1px solid var(--line);
  transition: border-color .16s ease, background .16s ease;
}
.p-card:hover { border-color: var(--jade-line); }
/* 虚拟滚动模式：固定行高 + 裁掉溢出，行高稳定滚动条才不会来回跳 */
.grid-products.vgrid { grid-auto-rows: 100px; align-content: start; overflow-anchor: none; }
.p-card.virtual { height: 100px; overflow: hidden; }
.p-card:active { background: var(--paper-2); }
/* 标题 + 说明问号同一行，问号紧跟在字后面不撑开布局 */
.title-with-tip { display: flex; align-items: center; gap: 6px; }
.p-card :deep(.thumb) {
  width: 96px !important; height: 72px !important;
  align-self: center;
  border-radius: 10px !important; box-shadow: none; border: 1px solid var(--line);
  background: var(--jade-soft);
}
/* 缩略图只缩不裁：不管原图是横是竖，都保持原比例放进 4:3 框里 */
.p-card :deep(.thumb img) { object-fit: contain !important; background: var(--jade-soft); }
.p-card .meta {
  display: flex; flex-direction: column; justify-content: center; gap: 3px; min-width: 0; padding: 2px 0;
}
/* 名称不固定高度：一行就占一行，字多自然撑到两行为止，不再为了对齐留一行空白 */
.p-card .meta .p-name {
  white-space: normal; overflow: hidden; text-overflow: clip;
  display: -webkit-box !important; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  font-size: 14px; line-height: 1.3; word-break: break-word;
  max-height: 2.6em;
}
.p-badges { display: flex; flex-wrap: wrap; gap: 4px; }
.p-badges .low-badge,
.p-badges .share-badge {
  display: inline-block; padding: 1px 5px; border-radius: 6px;
  font-size: 10px; line-height: 15px; font-weight: 600; white-space: nowrap;
}
.p-badges .low-badge { background: var(--clay-soft); color: var(--clay); }
.p-badges .share-badge { background: var(--jade-soft); color: var(--jade); }
.p-badges .share-badge.out { background: var(--amber-soft); color: var(--amber); }
/* 卡片不再放介绍，只留价格旁的「详情」提示，整张卡片都可点开 */
.p-view {
  margin-top: 2px; font-size: 10px; line-height: 1.4; color: var(--mute);
  white-space: nowrap;
}
/* 库存一行读完：店内是自己能卖的（墨色），总数含仓库（浅灰），缺货才转红 */
/* 选择器要压过全局 `.prod .meta span`（它把 span 变成 block + 灰色 11px） */
.p-card .meta .p-stock {
  display: block; font-size: 10.5px; font-family: var(--mono);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  color: var(--ink-2);
}
.p-card .meta .p-stock em { font-style: normal; display: inline; }
.p-stock .st-store { color: var(--ink-2); }
/* 全局 `.prod .meta b` 是 block，会把「店内 / 18 件」拆成两行 */
.p-card .meta .p-stock b { display: inline; font-weight: 700; }
.p-stock .st-total { color: var(--mute); }
.p-stock em.st-store { margin-right: 6px; }
.p-stock.low .st-store,
.p-stock.low .st-store b { color: var(--clay); }
.p-side {
  flex: 0 0 auto; display: flex; flex-direction: column; justify-content: center; align-items: flex-end;
  gap: 2px; min-width: 62px;
}
.p-side .price { font-size: 16px; font-weight: 700; max-width: 110px; color: var(--jade); font-family: var(--mono); letter-spacing: -.3px; }
.p-unit { font-size: 10.5px; color: var(--mute); font-family: var(--mono); }
/* 窄屏把图收一点，保证价格不被挤出卡片 */
@media (max-width: 420px) {
  .p-card { gap: 10px; padding: 9px 10px; }
  .p-card :deep(.thumb) { width: 80px !important; height: 60px !important; }
  .p-side .price { font-size: 15px; max-width: 88px; }
}
</style>
