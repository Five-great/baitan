<script setup>
/**
 * 订单：按天分组，能改实收、能删单
 * 删单会把库存还回去（store.deleteOrder 里做），避免账实不符。
 * 代理卖的单会打「代理」标，店主可按代理筛。
 */
import { ask } from '../core/ask'
import { computed, ref, watch } from 'vue'
import { Popup, Button } from '@varlet/ui'
import AppIcon from '../components/AppIcon.vue'
import ProductThumb from '../components/ProductThumb.vue'
import MoneyText from '../components/MoneyText.vue'
import {
  state, orders, activeStore, isAgent, allow, updateOrderReceived, voidOrder, editOrderItems, setOrderRemark,
  products, productById, storeStockOf, showCost, tip, speak, repeatOrder
} from '../store/app'
import { nav, go, withBusy } from '../store/nav'
import { money, money2, r2, fmtQty, fmtTime } from '../core/units'
import { rangePresets, filterOrders, groupByDay, orderStats, isBigOrder } from '../core/stats'

const rangeKey = ref('today')
const agentKey = ref('all')
const detailId = ref('')
/* 已作废的订单：不混在正常列表里，单独一栏可查（留痕，便于回溯） */
const voidedOpen = ref(false)
const voidedOrders = computed(() => (state.collections.orders || [])
  .filter(o => o.voided && (!storeFilterId.value || o.storeId === storeFilterId.value))
  .sort((a, b) => (b.voidedAt || b.at) - (a.voidedAt || a.at)))
const storeFilterId = computed(() => (activeStore.value ? activeStore.value.id : ''))
/* 订单备注：点"改备注"进入编辑，回车或点保存落下 */
const remarkDraft = ref('')
const remarkEdit = ref(false)
function startRemark () {
  remarkDraft.value = detail.value ? (detail.value.remark || '') : ''
  remarkEdit.value = true
}
function saveRemark () {
  if (!detail.value) return
  if (setOrderRemark(detail.value.id, remarkDraft.value)) {
    tip('备注已保存')
    remarkEdit.value = false
  }
}
watch(detailId, () => { remarkEdit.value = false; remarkDraft.value = '' })
const editReceived = ref('')
const expandedIds = ref(new Set())
const editing = ref(false)
const draftLines = ref([])  // 编辑中的行
const showProductPicker = ref(false)
const pickerKw = ref('')

const ranges = rangePresets()
const current = computed(() => ranges.find(r => r.key === rangeKey.value) || ranges[0])
const store = computed(() => activeStore.value)

/**
 * 【范围】-代理随店铺：只列「本店的代理」，别店的代理不在这家店的订单里出现过就没有意义。
 * 兜底再多带一类：本店订单里真的出现过的 agentId（老数据 parentStoreId 为空时也不会漏掉）。
 * eg: 「城西夜市摊」没有代理 → 只显示「全部 / 店主自卖」两个筛选，不会冒出「我的小摊」的小刘。
 */
const agentOptions = computed(() => {
  const sid = store.value ? store.value.id : ''
  const seen = new Set((orders.value || []).filter(o => o.storeId === sid && o.agentId).map(o => o.agentId))
  const list = (state.collections.agents || []).filter(a => a.parentStoreId === sid || seen.has(a.id))
  return [{ id: 'all', name: '全部' }, { id: '__self', name: '店主自卖' }, ...list.map(a => ({ id: a.id, name: a.name }))]
})
/* 切店铺时把代理筛选复位：上一家店的代理 id 在这家店不存在，留着会筛出空列表 */
watch(() => (store.value ? store.value.id : ''), () => { agentKey.value = 'all' })

const filtered = computed(() => {
  let list = filterOrders(orders.value, {
    from: current.value.from,
    to: current.value.to,
    storeId: store.value ? store.value.id : ''
  })
  if (agentKey.value === '__self') list = list.filter(o => !o.agentId)
  else if (agentKey.value !== 'all') list = list.filter(o => o.agentId === agentKey.value)
  return list
})
/* 【范围】-一次只挂 60 笔到页面上：客户攒到几万单时，"累计"如果一次性渲染所有行，
   手机上要卡十几秒（3 万单实测 19s），这里改成往下翻再看下一批。
   统计数字仍然用 filtered 全量算，所以"多少笔 / 实收多少"不会因为分批而变。 */
const ORDER_PAGE = 60
const orderLimit = ref(ORDER_PAGE)
/* 【排序】-先按时间倒序再截断：库里的顺序是写入顺序（导入的数据甚至是正序），
   直接 slice 会先拿到最老的单子，看上去像"没排序"。 */
const sorted = computed(() => filtered.value.slice().sort((a, b) => b.at - a.at))
const shown = computed(() => sorted.value.slice(0, orderLimit.value))
const groups = computed(() => groupByDay(shown.value))
const restCount = computed(() => Math.max(0, sorted.value.length - shown.value.length))
/* 换时间范围 / 换代理筛选 / 换店铺，都从第一批重新开始 */
watch([rangeKey, agentKey, () => (store.value ? store.value.id : ''), () => current.value.from], () => {
  orderLimit.value = ORDER_PAGE
})
const total = computed(() => filtered.value.reduce((s, o) => s + orderStats(o, productById).received, 0))

const detail = computed(() => state.collections.orders.find(o => o.id === detailId.value) || null)
const detailStats = computed(() => detail.value ? orderStats(detail.value, productById) : null)

/* ---------- 详情页的展示口径 ---------- */
const METHOD = { wechat: '微信', alipay: '支付宝', cash: '现金', other: '其他' }
const methodName = o => METHOD[o.paymentMethod] || '其他'
/* 件数：所有行数量相加（散装按 kg 记，所以可能是小数） */
const detailQty = computed(() => (detail.value ? detail.value.items.reduce((s, l) => s + Number(l.qty || 0), 0) : 0))
/* 毛利率 = 毛利 ÷ 实收（实收为 0 时按 0 处理，避免除零） */
const detailMargin = computed(() => {
  const st = detailStats.value
  if (!st || !st.received) return 0
  return st.profit / st.received
})
/* 折扣省下来的钱 = 原价 − 折扣后（抹零前） */
const detailDiscSaving = computed(() => {
  const o = detail.value
  if (!o) return 0
  const afterDisc = o.total + (o.roundOff || 0)
  return Math.max(0, r2((o.origTotal || o.total) - afterDisc))
})
/* 顾客给的钱：现金单看 cashTendered，扫码单就是应收 */
const detailTendered = computed(() => {
  const o = detail.value
  if (!o) return 0
  return o.paymentMethod === 'cash' ? (o.cashTendered || o.total) : o.total
})
const detailStoreName = computed(() => (activeStore.value ? activeStore.value.name : '-'))

function setRange (key) {
  if (rangeKey.value === key) return
  return withBusy('正在筛选订单…', async () => { rangeKey.value = key })
}
function setAgent (key) {
  if (agentKey.value === key) return
  return withBusy('正在按记账人筛选…', async () => { agentKey.value = key })
}
function open (o) {
  return withBusy('正在打开订单…', async () => { openNow(o) })
}
function openNow (o) {
  detailId.value = o.id
  editReceived.value = String(o.received)
  editing.value = false
  draftLines.value = []
}
function startEdit () {
  if (!detail.value) return
  /* 深拷贝当前行 */
  draftLines.value = detail.value.items.map(l => ({ ...l }))
  editing.value = true
}
function cancelEdit () {
  editing.value = false
  draftLines.value = []
}
async function changeQty (i, delta) {
  const l = draftLines.value[i]
  l.qty = Math.max(0, r2(l.qty + delta))
  if (l.qty === 0) {
    const ok = await ask({ title: '删掉这一行？', message: '「' + l.name + '」数量已经减到 0，要把这一行从订单里去掉吗？', confirmText: '删掉' })
    if (ok) {
      draftLines.value.splice(i, 1)
    } else {
      l.qty = r2(-delta)
    }
  }
}
function removeLine (i) {
  draftLines.value.splice(i, 1)
}
function addProductToOrder (p) {
  const existing = draftLines.value.find(l => l.productId === p.id)
  if (existing) {
    existing.qty = r2(existing.qty + (p.step || 1))
  } else {
    draftLines.value.push({
      productId: p.id, name: p.name, price: r2(p.price), qty: r2(p.step || 1),
      unit: p.unit || '件', cost: r2(p.cost || 0), other: r2(p.other || 0)
    })
  }
  showProductPicker.value = false
  pickerKw.value = ''
}
function saveEdit () {
  if (!draftLines.value.length) { tip('订单至少要有一行商品'); return }
  if (editOrderItems(detailId.value, draftLines.value)) {
    tip('已保存修改')
    editing.value = false
    draftLines.value = []
  }
}
/* 选择商品的搜索结果：不硬截断，先给一页，点「加载更多」继续翻 */
const PICKER_PAGE = 30
const pickerLimit = ref(PICKER_PAGE)
const pickerAll = computed(() => {
  const kw = pickerKw.value.trim().toLowerCase()
  if (!kw) return products.value
  return products.value.filter(p => p.name.toLowerCase().includes(kw)
    || (p.barcode && String(p.barcode).toLowerCase().includes(kw)))
})
const pickerProducts = computed(() => pickerAll.value.slice(0, pickerLimit.value))
const pickerRest = computed(() => Math.max(0, pickerAll.value.length - pickerProducts.value.length))
watch(pickerKw, () => { pickerLimit.value = PICKER_PAGE })
watch(showProductPicker, v => { if (v) pickerLimit.value = PICKER_PAGE })
function saveReceived () {
  const n = parseFloat(editReceived.value)
  if (!isFinite(n)) { tip('填个数字'); return }
  if (updateOrderReceived(detailId.value, n)) { tip('实收已改'); detailId.value = '' }
}
async function remove () {
  if (!detail.value) return
  const ok = await ask({
    title: '作废这笔订单？',
    message: '作废后这一单不再计入销售和毛利，卖出去的货会按原数量还回店内库存；'
      + '记录本身会留在帐里（可以在「已作废」里翻到），不会凭空消失，合并到别的设备也不会冲突。',
    confirmText: '作废并还库存'
  })
  if (!ok) return
  if (voidOrder(detailId.value)) {
    tip('已作废，库存已还')
    detailId.value = ''
    voidedOpen.value = false
  }
}
function agentName (id) {
  return (state.collections.agents.find(a => a.id === id) || {}).name || '代理'
}
function toggleExpand (id) {
  const set = new Set(expandedIds.value)
  if (set.has(id)) set.delete(id); else set.add(id)
  expandedIds.value = set
}
function isExpanded (id) { return expandedIds.value.has(id) }

/* 日志点「结算」跳过来时带着订单号：直接打开这张单的详情 */
watch(() => nav.pendingOrderId, id => {
  if (!id) return
  rangeKey.value = 'all'
  detailId.value = id
  nav.pendingOrderId = ''
}, { immediate: true })

function firstProduct (o) {
  /* 用订单第一行商品的快照构造一个假 product 给 ProductThumb 用 */
  const it = o.items && o.items[0]
  if (!it) return { name: '', img: '', motif: 'tape' }
  /* 从 products 里找原图，拿到 motif */
  const real = (state.collections.products || []).find(p => p.id === it.productId)
  return { name: it.name, img: it.img || (real && real.img) || '', motif: (real && real.motif) || 'tape' }
}
/** 订单明细行也用商品缩略图；优先用订单当时的快照，其次找现在的商品图 */
function lineProduct (l) {
  const real = (state.collections.products || []).find(p => p.id === l.productId)
  return { name: l.name || '', img: l.img || (real && real.img) || '', motif: (real && real.motif) || 'tape' }
}
/** 再来一单：把这单的货复制成一笔挂单，回收银台直接结账 */
function repeatThis () {
  if (!detail.value) return
  return withBusy('正在复制这张单…', async () => {
    const hid = repeatOrder(detail.value.id)
    if (!hid) return
    detailId.value = ''
    go('home')
    tip('已复制成一笔挂单，在首页「挂着的单」里点继续收款')
  })
}
/* 关闭明细要重排整页列表，大库会卡一下：给个遮罩再收 */
function closeDetail () {
  return withBusy('正在收起订单明细…', async () => { detailId.value = '' })
}
function speakOrder () {
  if (!detail.value) return
  const o = detail.value
  const methodText = { wechat: '微信', alipay: '支付宝', cash: '现金', other: '其他' }[o.paymentMethod] || '其他'
  let text = methodText + '收款 ' + money(detailStats.value.received)
  if (o.change > 0) text += '，找零 ' + money(o.change)
  speak(text, true)
}
/* 单号只露后 4 位，够对账又不至于一长串看着像乱码 */
function orderCode (o) {
  const parts = String(o.id || '').split('-')
  /* 【追溯】-新单号长这样：o-b5fr-4mf3k9-x8b2c1 → 显示「#B5FR-X8B2C1」
     前段是设备号（谁开的这台机器），后段是随机段（同一毫秒也撞不了）；
     老数据（o1 / o-时间-随机）退回显示后 6 位 */
  if (parts.length >= 4) return '#' + parts[1].toUpperCase() + '-' + parts[3].toUpperCase()
  const tail = parts.pop() || ''
  return '#' + (tail.toUpperCase().slice(-6) || '------')
}
/* 详情里要完整日期：2026-11-06 09:45（列表里只有时分） */
function fullTime (ts) {
  const d = new Date(ts)
  const p = n => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
}
function dayLabel (g) {
  const d = new Date(g.at)
  return (d.getMonth() + 1) + '月' + d.getDate() + '日'
}
</script>

<template>
  <div class="page">
    <div class="topbar">
      <div>
        <div class="title">订单</div>
        <div class="sub">{{ filtered.length }} 笔 · 实收 {{ money(total) }}</div>
      </div>
    </div>

    <div class="chips">
      <button v-for="r in ranges" :key="r.key" class="chip" :data-on="rangeKey === r.key" @click="setRange(r.key)">
        {{ r.label }}
      </button>
    </div>

    <div class="chips" style="margin-top:6px">
      <button v-for="a in agentOptions" :key="a.id" class="chip" :data-on="agentKey === a.id" @click="setAgent(a.id)">
        {{ a.name }}
      </button>
    </div>

    <div v-for="g in groups" :key="g.key">
      <div class="sec-head">
        <h2>{{ dayLabel(g) }}</h2>
        <div class="line" />
        <span class="hint">{{ money(g.orders.reduce((s, o) => s + orderStats(o, productById).received, 0)) }}</span>
      </div>
      <div class="card">
        <button v-for="o in g.orders" :key="o.id" class="row order-row" @click="open(o)">
          <ProductThumb :product="firstProduct(o)" :size="44" />
          <span class="txt">
            <b class="order-name" :class="{ 'expanded': isExpanded(o.id) }"
               @click.stop="toggleExpand(o.id)">
              <span v-if="isExpanded(o.id)">{{ o.items.map(it => it.name).join('、') }}</span>
              <span v-else>{{ o.items.map(it => it.name).slice(0, 2).join('、') }}{{ o.items.length > 2 ? ' 等' : '' }}</span>
            </b>
            <span class="order-meta">
              {{ fmtTime(o.at) }} · {{ o.items.length }}行
              <template v-if="o.agentId"> · 代理{{ agentName(o.agentId) }}</template>
              <template v-if="isBigOrder(o)"> · <b style="color:var(--clay)">大单</b></template>
            </span>
            <span v-if="o.remark" class="order-remark">{{ o.remark }}</span>
          </span>
          <span class="right order-amount">
            <b><MoneyText :value="o.received" label="本单实收" /></b>
            <span v-if="o.paymentMethod === 'wechat'">微信</span>
            <span v-else-if="o.paymentMethod === 'alipay'">支付宝</span>
            <span v-else-if="o.paymentMethod === 'cash'">现金</span>
            <span v-else>其他</span>
          </span>
        </button>
      </div>
    </div>

    <button v-if="restCount" class="more-row load-more" @click="withBusy('正在加载更多订单…', async () => { orderLimit += ORDER_PAGE })">
      <span class="lm-main">还有 <b>{{ restCount }}</b> 笔</span>
      <span class="lm-sub">再看 {{ Math.min(ORDER_PAGE, restCount) }} 笔</span>
      <AppIcon name="chev" :size="14" class="lm-arrow" />
    </button>

    <button v-if="voidedOrders.length" class="voided-entry" @click="voidedOpen = true">
      已作废 {{ voidedOrders.length }} 单（不计入统计，点开可查）
    </button>

    <div v-if="!groups.length" class="empty">
      <b>这段时间没有订单</b>换个时间范围看看，或者回首页开一单
    </div>

    <!-- 订单详情 -->
    <var-popup :show="!!detailId" position="bottom" @update:show="v => { if (!v) closeDetail() }">
      <div class="sheet">
        <header class="sheet-head">
          <div>
            <b>订单详情</b>
            <div class="hint">{{ detail ? fullTime(detail.at) : '' }} · {{ detail ? detail.items.length : 0 }} 行</div>
          </div>
          <div class="head-acts">
            <button class="icon-btn" aria-label="语音重播" title="语音重播" @click="speakOrder"><AppIcon name="speaker" :size="18" /></button>
            <button class="icon-btn" aria-label="关闭" @click="closeDetail"><AppIcon name="close" :size="18" /></button>
          </div>
        </header>
        <div class="sheet-body">
          <div v-if="detail && detail.voided" class="voided-banner">
            这一单已作废（{{ fullTime(detail.voidedAt || detail.at) }}），库存已还回货架，不计入销售与毛利。
          </div>
          <!-- 编辑模式：可增删改行 -->
          <template v-if="editing">
            <div v-for="(l, i) in draftLines" :key="i" class="pay-line" style="flex-wrap:wrap">
              <div class="meta" style="flex:1;min-width:0">
                <b>{{ l.name }}</b>
                <span>{{ money(l.price) }} / {{ l.unit }}</span>
              </div>
              <div style="display:flex;align-items:center;gap:6px">
                <button class="qty-btn" @click="changeQty(i, -(l.step || 1))">−</button>
                <b class="tnum" style="min-width:36px;text-align:center">{{ fmtQty(l.qty, l.unit) }}</b>
                <button class="qty-btn" @click="changeQty(i, l.step || 1)">＋</button>
                <button class="qty-btn del" @click="removeLine(i)">×</button>
              </div>
            </div>
            <button class="add-prod-btn" @click="showProductPicker = true">
              <AppIcon name="plus" :size="16" /> 添加商品
            </button>
            <div class="pay-total"><span>小计</span><b>{{ money(draftLines.reduce((s,l) => s + l.price * l.qty, 0)) }}</b></div>
            <div class="edit-row" style="margin-top:14px">
              <var-button size="small" @click="cancelEdit">取消</var-button>
              <var-button size="small" type="primary" @click="saveEdit">保存修改</var-button>
            </div>
          </template>

          <!-- 查看模式 -->
          <template v-else>
            <!-- 支付方式 + 金额总览 -->
            <div class="pay-hero">
              <div class="pay-hero-l">
                <span class="pm-chip" :data-pm="detail ? detail.paymentMethod : 'other'">{{ detail ? methodName(detail) : '' }}</span>
                <b class="pay-hero-amt">{{ money(detailStats ? detailStats.received : 0) }}</b>
                <span class="pay-hero-sub">实收 · {{ detail ? fmtTime(detail.at) : '' }}</span>
              </div>
              <span class="pay-hero-qty">
                <b>{{ fmtQty(detailQty, '件') }}</b>
                <small>{{ detail ? detail.items.length : 0 }} 行</small>
              </span>
            </div>

            <!-- 商品明细 -->
            <div class="block-title">商品明细 <i>{{ detail ? detail.items.length : 0 }} 行 · {{ fmtQty(detailQty, '件') }}</i></div>
            <div class="items-block">
              <div v-for="(l, i) in (detail ? detail.items : [])" :key="i" class="item-line">
                <ProductThumb :product="lineProduct(l)" :size="44" />
                <span class="item-idx">{{ i + 1 }}</span>
                <div class="item-meta">
                  <b>{{ l.name }}</b>
                  <span>{{ money(l.price) }} × {{ fmtQty(l.qty, l.unit) }}<template v-if="showCost"> · 成本 {{ money2((l.cost + l.other) * l.qty) }}</template></span>
                </div>
                <b class="tnum">{{ money2(l.price * l.qty) }}</b>
              </div>
            </div>

            <!-- 金额链路：原价 → 折扣 → 抹零 → 应收 → 顾客给 → 找零 → 实收 -->
            <div class="block-title">金额明细</div>
            <div class="money-block">
              <div class="mline">
                <span>原价合计</span><b>{{ money(detail ? (detail.origTotal || detail.total) : 0) }}</b>
              </div>
              <div v-if="detail && detailDiscSaving > 0" class="mline disc">
                <span>折扣 <i>{{ detail.discount }} 折</i></span>
                <b>-{{ money(detailDiscSaving) }}</b>
              </div>
              <div v-if="detail && detail.roundOff" class="mline disc">
                <span>抹零</span><b>-{{ money(detail.roundOff) }}</b>
              </div>
              <div class="mline">
                <span>应收</span><b>{{ money(detail ? detail.total : 0) }}</b>
              </div>
              <div v-if="detail && detail.paymentMethod === 'cash'" class="mline">
                <span>顾客给的现金</span><b>{{ money(detailTendered) }}</b>
              </div>
              <div v-if="detail && detail.change > 0" class="mline">
                <span>找零（退回去，不算收入）</span><b>{{ money(detail.change) }}</b>
              </div>
              <div class="mline strong">
                <span>实收</span><b>{{ money(detailStats ? detailStats.received : 0) }}</b>
              </div>
            </div>

            <!-- 成本与毛利（代理看不到） -->
            <template v-if="showCost">
              <div class="block-title">成本与毛利</div>
              <div class="money-block">
                <div class="mline"><span>商品成本</span><b>{{ money(detailStats ? detailStats.cost : 0) }}</b></div>
                <div class="mline strong">
                  <span>毛利</span>
                  <b :style="{ color: detailStats && detailStats.profit < 0 ? 'var(--clay)' : 'var(--jade)' }">
                    {{ money(detailStats ? detailStats.profit : 0) }}
                  </b>
                </div>
                <div class="mline">
                  <span>毛利率</span>
                  <b :style="{ color: detailMargin < 0 ? 'var(--clay)' : '' }">{{ (detailMargin * 100).toFixed(1) }}%</b>
                </div>
              </div>
            </template>

            <!-- 订单信息：把「谁、什么时候、怎么收的」一次说清 -->
            <div class="block-title">订单信息</div>
            <div class="kv-grid">
              <div class="kv"><span>单号</span><b>{{ detail ? orderCode(detail) : '-' }}</b></div>
              <div class="kv"><span>件数</span><b>{{ fmtQty(detailQty, '件') }}</b></div>
              <div class="kv"><span>时间</span><b>{{ detail ? fullTime(detail.at) : '-' }}</b></div>
              <div class="kv"><span>支付方式</span><b>{{ detail ? methodName(detail) : '-' }}</b></div>
              <div class="kv"><span>店铺</span><b>{{ detailStoreName }}</b></div>
              <div class="kv"><span>记账人</span><b>{{ detail && detail.agentId ? '代理 · ' + agentName(detail.agentId) : '店主自卖' }}</b></div>
              <div class="kv"><span>大单</span><b>{{ detail && isBigOrder(detail) ? '是' : '否' }}</b></div>
              <div class="kv"><span>状态</span><b>{{ detail && detail.settled === false ? '挂单中' : '已完成' }}</b></div>
            </div>
            <div class="note-line remark">
              <div class="rk"><span>备注</span><button class="chip" style="margin-left:auto" @click="startRemark">{{ remarkEdit ? '取消' : (detail && detail.remark ? '改备注' : '加备注') }}</button></div>
              <div v-if="remarkEdit" class="row-2" style="display:grid;grid-template-columns:1fr auto;gap:8px;margin-top:6px">
                <input v-model="remarkDraft" class="inp" maxlength="120" placeholder="例如：给王姐留的，周三来取" @keyup.enter="saveRemark" />
                <var-button type="primary" size="small" @click="saveRemark">保存</var-button>
              </div>
              <b v-else-if="detail && detail.remark">{{ detail.remark }}</b>
              <span v-else class="hint">还没有备注</span>
            </div>
            <div v-if="detail && detail.note" class="note-line">
              <span>系统标记</span><b>{{ detail.note }}</b>
            </div>

            <button class="repeat-card" @click="repeatThis">
              <span class="rc-badge"><AppIcon name="copy" :size="17" /></span>
              <span class="rc-txt">
                <b>再来一单</b>
                <span>把{{ detail && detail.items ? '这 ' + detail.items.length + ' 行' : '这些' }}商品复制成挂单，回首页直接收款</span>
              </span>
              <AppIcon name="chev" :size="16" />
            </button>
            <div v-if="detail && detail.voided" class="edit-row">
              <span class="hint" style="flex:1">已作废的订单不能再改；需要重新记账请回收银台开新单。</span>
            </div>
            <div v-else-if="allow('order:edit')" class="edit-row">
              <var-button size="small" type="primary" @click="startEdit">编辑商品</var-button>
              <input v-model="editReceived" class="num-input" type="number" step="0.01" style="flex:1" />
              <var-button size="small" @click="saveReceived">改实收</var-button>
              <var-button size="small" type="danger" plain @click="remove">作废</var-button>
            </div>
            <p v-else class="hint" style="margin-top:10px">代理不能改历史订单，需要改请联系店主。</p>
          </template>
        </div>

        <!-- 添加商品选择弹层：两列大卡片，和收银台一样 -->
        <var-popup :show="showProductPicker" position="bottom" @update:show="v => showProductPicker = v">
          <div class="picker-sheet">
            <header class="sheet-head">
              <div><b>添加商品到订单</b></div>
              <button class="icon-btn" @click="showProductPicker = false"><AppIcon name="close" :size="18" /></button>
            </header>
            <div class="search" style="padding:0 16px 8px">
              <AppIcon name="search" :size="16" />
              <input v-model="pickerKw" type="search" placeholder="搜商品名" />
            </div>
            <div class="picker-grid">
              <button v-for="p in pickerProducts" :key="p.id" class="picker-card" @click="addProductToOrder(p)">
                <ProductThumb :product="p" :size="48" />
                <div class="picker-card-meta">
                  <b>{{ p.name }}</b>
                  <span>{{ money(p.price) }}/{{ p.unit }}</span>
                  <span class="picker-stock" :style="{color: p.lowStock && storeStockOf(p.id) <= p.lowStock ? 'var(--clay)' : ''}">
                    库存 {{ fmtQty(storeStockOf(p.id), p.unit) }}
                  </span>
                </div>
              </button>
              <button v-if="pickerRest" class="more-row" style="grid-column:1/-1" @click="pickerLimit += PICKER_PAGE">
                还有 {{ pickerRest }} 个商品 · 再看 {{ Math.min(PICKER_PAGE, pickerRest) }} 个
              </button>
            </div>
          </div>
        </var-popup>
      </div>
    </var-popup>

    <!-- 已作废的订单：只留痕，不参与统计 -->
    <var-popup :show="voidedOpen" position="bottom" @update:show="v => voidedOpen = v">
      <div class="sheet">
        <header class="sheet-head">
          <div>
            <b>已作废订单</b>
            <div class="hint">{{ voidedOrders.length }} 单 · 只留记录，不计入销售与毛利</div>
          </div>
          <button class="icon-btn" aria-label="关闭" @click="voidedOpen = false"><AppIcon name="close" :size="18" /></button>
        </header>
        <div class="sheet-body">
          <button v-for="o in voidedOrders" :key="o.id" class="row order-row voided-row" @click="voidedOpen = false; detailId = o.id">
            <ProductThumb :product="firstProduct(o)" :size="44" />
            <span class="txt">
              <b class="order-name">作废 · #{{ String(o.id).split('-').pop().slice(-6).toUpperCase() }}</b>
              <span class="order-meta">{{ fullTime(o.voidedAt || o.at) }} · {{ o.items ? o.items.length : 0 }} 行</span>
            </span>
            <span class="right order-amount"><b><MoneyText :value="o.received" label="本单实收" /></b></span>
          </button>
          <div v-if="!voidedOrders.length" class="empty"><b>没有作废记录</b>作废的单会留在这里备查</div>
        </div>
      </div>
    </var-popup>
  </div>
</template>

<style scoped>
/* 【近全屏】订单详情占满整屏：一单十几行时 80% 高度要滚好几屏，摊主翻着看很累。
   顶部留 10px，不贴状态栏，也让人一眼看出是浮层。 */
.sheet {
  display: flex; flex-direction: column;
  height: calc(100dvh - 10px); max-height: calc(100dvh - 10px);
  width: 100%; max-width: 640px; margin: 10px auto 0;
  background: hsl(var(--hsl-body)); border-radius: 16px 16px 0 0; overflow: hidden;
  box-shadow: 0 -10px 28px rgba(0, 0, 0, .16);
  padding-top: env(safe-area-inset-top);
}
.sheet-head { display: flex; align-items: flex-start; justify-content: space-between; padding: 16px; }
.sheet-head b { font-size: 22px; }
.sheet-body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 16px calc(16px + env(safe-area-inset-bottom)); }
/* ---------- 订单详情 ---------- */
/* 顶部金额块：支付方式 + 实收大字 + 件数，一眼看到这单值多少钱 */
.head-acts { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
.pay-hero {
  display: flex; align-items: flex-end; justify-content: space-between; gap: 12px;
  padding: 4px 0 14px; border-bottom: 1px solid var(--line);
}
.pay-hero-l { min-width: 0; }
.pm-chip {
  display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
  background: var(--jade-soft); color: var(--jade);
}
.pm-chip[data-pm='cash'] { background: var(--amber-soft); color: #8A5E10; }
.pm-chip[data-pm='alipay'] { background: var(--jade-soft); color: var(--jade); }
.pm-chip[data-pm='other'] { background: var(--paper-2); color: var(--ink2); }
.pay-hero-amt { display: block; font-size: 30px; line-height: 1.15; font-weight: 700; margin-top: 6px; font-variant-numeric: tabular-nums; color: var(--jade); }
.pay-hero-sub { display: block; font-size: 11.5px; color: var(--mute); margin-top: 2px; }
.pay-hero-qty { text-align: right; flex: 0 0 auto; }
.pay-hero-qty b { display: block; font-size: 15px; font-variant-numeric: tabular-nums; }
.pay-hero-qty small { display: block; font-size: 11px; color: var(--mute); }

/* 小节标题：比正文重一点，用来切分信息块 */
.block-title {
  display: flex; align-items: baseline; gap: 8px;
  margin: 16px 0 8px; font-size: 12.5px; font-weight: 700; color: var(--ink2);
}
.block-title i { font-style: normal; font-weight: 400; font-size: 11px; color: var(--mute); }

/* 订单信息：两列键值 */
.kv-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; }
.kv {
  padding: 9px 10px; border-radius: 10px; background: var(--paper-2);
  display: flex; flex-direction: column; gap: 3px; min-width: 0;
}
.kv span { font-size: 11px; color: var(--mute); }
.kv b { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.note-line {
  margin-top: 8px; padding: 10px 12px; border-radius: 10px;
  background: var(--paper-2); font-size: 12.5px; color: var(--ink2);
}
.note-line span { color: var(--mute); font-size: 11px; margin-right: 6px; }
.note-line b { font-weight: 500; }
.note-line .rk { display: flex; align-items: center; gap: 8px; }
/* 订单卡片上的备注：一行省略，点开订单看全文 */
.order-remark {
  display: block; margin-top: 3px; font-size: 11px; color: var(--clay);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

/* 金额明细：右对齐数字，方便竖着一列对账 */
.money-block { border-radius: 12px; background: var(--paper-2); padding: 4px 12px; }
.mline {
  display: flex; align-items: center; justify-content: space-between;
  padding: 9px 0; font-size: 13px; border-bottom: 1px solid var(--line);
}
.mline:last-child { border-bottom: 0; }
.mline span { color: var(--ink2); }
.mline i { font-style: normal; font-size: 11px; color: var(--mute); margin-left: 4px; }
.mline b { font-variant-numeric: tabular-nums; }
.mline.disc b { color: var(--clay); }
.mline.strong { border-top: 1px solid var(--line-2); border-bottom: 0; }
.mline.strong span { font-weight: 600; color: var(--ink); }
.mline.strong b { font-size: 18px; font-weight: 700; color: var(--jade); }

/* 商品明细：带序号的行 */
.items-block { border-radius: 12px; background: var(--paper-2); padding: 2px 12px; }
.item-line { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--line); }
.item-line:last-child { border-bottom: 0; }
.item-idx {
  flex: 0 0 auto; width: 20px; height: 20px; border-radius: 6px; font-size: 11px;
  background: var(--card); color: var(--mute); display: grid; place-items: center;
}
.item-meta { flex: 1; min-width: 0; }
.item-meta b { display: block; font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.item-meta span { display: block; font-size: 11px; color: var(--mute); font-family: var(--mono); }

.pay-line { display: flex; align-items: center; gap: 10px; padding: 9px 0; border-bottom: 1px solid var(--line); }
.pay-line .meta { flex: 1; min-width: 0; }
.pay-line .meta b { display: block; font-size: 13.5px; }
.pay-line .meta span { display: block; font-size: 11px; color: var(--mute); font-family: var(--mono); }
.edit-row { display: flex; gap: 8px; margin-top: 14px; align-items: center; flex-wrap: wrap; }
.edit-row .num-input { min-width: 96px; }
.order-row { padding: 12px 10px; }
/* 订单里的商品图：统一 4:3（44×33），圆角收到 8，不再像贴纸；图按比例完整显示，不裁切 */
.order-row :deep(.thumb) { border-radius: 8px !important; border: 1px solid var(--line); }
.order-row :deep(.thumb img),
.item-line :deep(.thumb img),
.picker-card :deep(.thumb img) { object-fit: contain !important; background: var(--jade-soft); }
.item-line :deep(.thumb) { border-radius: 7px !important; border: 1px solid var(--line); }
.picker-card :deep(.thumb) { border-radius: 10px !important; }
.order-name { font-size: 14.5px; line-height: 1.3; }
.order-meta { font-size: 11px; color: var(--mute); margin-top: 2px; }
.order-amount b { font-size: 17px; color: var(--jade); }
.order-amount span { font-size: 10px; color: var(--mute); }
.qty-btn {
  width: 28px; height: 28px; border-radius: 8px; border: 1px solid var(--line);
  background: var(--paper); font-size: 16px; display: grid; place-items: center; cursor: pointer;
  color: var(--ink2);
}
.qty-btn:active { background: var(--jade-soft); }
.qty-btn.del { color: var(--clay); border-color: var(--clay); }
.add-prod-btn {
  width: 100%; padding: 12px; margin-top: 10px; border: 1px dashed var(--line);
  border-radius: 10px; background: transparent; color: var(--jade); font-size: 14px;
  display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer;
}
.picker-sheet { height: 70dvh; display: flex; flex-direction: column; background: hsl(var(--hsl-body)); border-radius: 18px 18px 0 0; }
.search { display: flex; align-items: center; gap: 6px; padding: 8px 12px; border-radius: 10px; background: var(--card); border: 1px solid var(--line); }
.search input { flex: 1; border: 0; outline: 0; background: transparent; font-size: 14px; }
.picker-grid { flex: 1; overflow-y: auto; padding: 0 16px calc(16px + env(safe-area-inset-bottom)); display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.picker-card {
  display: flex; flex-direction: column; align-items: center; gap: 8px;
  padding: 14px 8px; border-radius: 14px; background: var(--card); border: 1px solid var(--line);
  cursor: pointer; text-align: center;
}
.picker-card:active { background: var(--jade-soft); }
.picker-card-meta b { font-size: 14px; display: block; }
.picker-card-meta span { font-size: 11px; color: var(--mute); display: block; }
.picker-stock { font-size: 10.5px !important; }
.picker-row { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 0; border: 0; border-bottom: 1px solid var(--line); background: transparent; cursor: pointer; text-align: left; }
.picker-row b { font-size: 14px; display: block; }
.picker-row .hint { font-size: 11px; color: var(--mute); }
</style>
