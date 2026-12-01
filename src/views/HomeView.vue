<script setup>
/**
 * 首页 = 今天的账 + 开单入口
 * 不堆功能：一眼看到今天卖了多少钱、开了几单、赚了多少，然后直接开单。
 */
import { computed, ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import BrandMark from '../components/BrandMark.vue'
import ProductThumb from '../components/ProductThumb.vue'
import SellSheet from '../components/SellSheet.vue'
import ScanSheet from '../components/ScanSheet.vue'
import ProductDetailSheet from '../components/ProductDetailSheet.vue'
import {
  state, activeStore, isAgent, showCost, agentProfile, orders, holds, refillList, dropHold, tip, storeStockOf, allow, productById, products,
  scanSellOn, scanFindOn
} from '../store/app'
import { moneyFit, money, money2, startOfDay, fmtQty } from '../core/units'
import { filterOrders, summarize, orderStats } from '../core/stats'
import { go, goOrder, goWarehouses } from '../store/nav'
import { showNumbers } from '../core/numberSheet'
import { barcodeMatch, scanEnabled } from '../core/scanner'
import { currentBrandDomain } from '../core/domain'

const sellOpen = ref(false)
/* 开单按钮的即时反馈：第一下按下就锁住，弹层还在准备时再点不会重复触发。
   0.45 秒后自动解锁；此时选择商品面板已经盖上来，用户不会觉得“点了没反应”。 */
const sellOpening = ref(false)
let sellOpeningTimer = 0
const preset = ref([])
const brandDomain = currentBrandDomain()

const store = computed(() => activeStore.value)
const todayOrders = computed(() => filterOrders(orders.value, {
  from: startOfDay(),
  storeId: store.value ? store.value.id : ''
}))
const today = computed(() => summarize(todayOrders.value, productById))
const recent = computed(() => todayOrders.value.slice().sort((a, b) => b.at - a.at).slice(0, 3))
const refills = computed(() => refillList())

/** 今日小票里的数字也点得开：手机上毛利/客单价常被压成「万」 */
function showTodayNumbers () {
  const rows = [
    { label: '销售额', value: money2(today.value.sales) },
    { label: '单数', value: String(today.value.count) + ' 笔' },
    { label: '实收', value: money2(today.value.received) }
  ]
  if (showCost.value) rows.push({ label: '毛利', value: money2(today.value.profit) })
  rows.push({ label: '客单价', value: money2(today.value.count ? today.value.sales / today.value.count : 0) })
  showNumbers('今日小票', rows)
}

const scanAuto = ref(false)

/** 今天的单也要看得见货：取第一行商品，优先订单快照里的图，其次找现在的商品图 */
function orderThumb (o) {
  const it = o.items && o.items[0]
  if (!it) return { name: '', img: '', motif: 'tape' }
  const real = products.value.find(p => p.id === it.productId)
  return { name: it.name || '', img: it.img || (real && real.img) || '', motif: (real && real.motif) || 'tape' }
}

function openSell () {
  if (sellOpen.value || sellOpening.value) return
  sellOpening.value = true
  preset.value = []
  resumeHoldId.value = ''
  scanAuto.value = false
  sellOpen.value = true
  if (sellOpeningTimer) clearTimeout(sellOpeningTimer)
  sellOpeningTimer = setTimeout(() => { sellOpening.value = false }, 450)
}
/* 扫码开单：直接开收银台 + 连续扫码，扫到的商品一路加进本单
   扫码关闭时，首页连入口都不显示；这里再兜一层，防止旧页面/快捷键调进来。 */
function openSellByScan () {
  if (!scanSellOn.value) { tip('扫码开单已关闭：到「我的 → 收银台」打开'); return }
  preset.value = []
  resumeHoldId.value = ''
  scanAuto.value = true
  sellOpen.value = true
}
const resumeHoldId = ref('')
function resumeHold (h) {
  preset.value = h.items.map(it => ({ productId: it.productId, qty: it.qty }))
  /* 不在这里删挂单：万一用户点开又取消，单子就丢了。
     成交时由 checkout 按 holdId 把它收口（closed=true），跨设备也能同步这个"已结算"。 */
  resumeHoldId.value = h.id
  sellOpen.value = true
}
function onSellClose (v) {
  sellOpen.value = v
  if (!v) {
    scanAuto.value = false
    resumeHoldId.value = ''
    sellOpening.value = false
    if (sellOpeningTimer) { clearTimeout(sellOpeningTimer); sellOpeningTimer = 0 }
  }
}
/* ---------- 扫码 ----------
   两种模式：扫码开单（扫到直接进购物车）/ 扫码查价（只报价格与店内库存）。
   识别不到的条码不猜，直接提示去商品页补条码。 */
const scanOpen = ref(false)
const scanMode = ref('sell')
/* 扫码查价的结果用商品详情展示，比一串文字提示更清楚 */
const detailOpen = ref(false)
const detailId = ref('')
function openScan (mode) {
  if (mode === 'sell' && !scanSellOn.value) { tip('扫码开单已关闭：到「我的 → 收银台」打开'); return }
  if (mode === 'find' && !scanFindOn.value) { tip('扫码查价已关闭：到「我的 → 收银台」打开'); return }
  scanMode.value = mode; scanOpen.value = true
}
function onScan (code) {
  const p = products.value.find(x => barcodeMatch(x.barcode, code))
  if (!p) { tip('没找到条码 ' + code + '：先到商品页给这个商品填上条码', 'error'); return }
  if (scanMode.value === 'sell') {
    preset.value = [{ productId: p.id, qty: p.unit === 'kg' ? 1 : (Number(p.step) || 1) }]
    resumeHoldId.value = ''
    sellOpen.value = true
    tip('已加入：' + p.name)
  } else {
    /* 查价不是弹一句就消失：直接把商品详情摊开，价格、店内/仓库库存、分类、介绍都在一屏里。
       只读展示，不加入订单；要卖就关掉详情走「扫码开单」。 */
    detailId.value = p.id
    detailOpen.value = true
    tip(p.name + ' · 售价 ' + money(p.price) + ' · 店内 ' + fmtQty(storeStockOf(p.id), p.unit))
  }
}
</script>

<template>
  <div class="page">
    <div class="topbar">
      <div>
        <div class="title">{{ store ? store.name : '未选店铺' }}</div>
        <div class="sub">
          {{ isAgent ? ('代理 · ' + (agentProfile ? agentProfile.name : '')) : '店主 · 收银台' }}
        </div>
      </div>
      <div class="spacer" />
      <button class="icon-btn" aria-label="设置" @click="go('me')"><AppIcon name="theme" :size="18" /></button>
    </div>

    <!-- 品牌条：把首页顶部这块空地用来立品牌（点一下去「我的」看版本/数据） -->
    <button class="brand-hero" @click="go('me')">
      <BrandMark :size="40" />
      <span class="bh-txt">
        <b>83摊盈助手</b>
        <span class="bh-slogan">八收三扣，盈利有数 · {{ brandDomain }}</span>
      </span>
      <span class="bh-tag">本地账本</span>
    </button>

    <!-- 今天的小票 -->
    <div class="receipt">
      <div class="tape" />
      <div class="receipt-head">
        <span>今日小票</span>
        <span class="grow" />
        <span>{{ new Date().getMonth() + 1 }}月{{ new Date().getDate() }}日</span>
      </div>
      <div class="amount">
        <small>¥</small>
        <b class="tnum">{{ money2(today.sales) }}</b>
      </div>
      <div class="metrics tappable" @click="showTodayNumbers">
        <div>单数<b>{{ today.count }}</b></div>
        <!-- 毛利只给店主看：代理端换成「实收」，成本与毛利一个字都不出现 -->
        <div v-if="showCost">毛利<b :title="money2(today.profit)">{{ moneyFit(today.profit) }}</b></div>
        <div v-else>实收<b :title="money2(today.received)">{{ moneyFit(today.received) }}</b></div>
        <div>客单价<b :title="money2(today.count ? today.sales / today.count : 0)">{{ moneyFit(today.count ? today.sales / today.count : 0) }}</b></div>
      </div>
    </div>

    <!-- 手动开单：全宽大按钮 -->
    <button class="big-sell-btn" :class="{ 'is-opening': sellOpening }" :disabled="sellOpening" :aria-busy="sellOpening" @click="openSell">
      <span class="bs-ico"><BrandMark :size="34" /></span>
      <span class="bs-txt">
        <b>{{ sellOpening ? '正在打开选品…' : '手动开单' }}</b>
        <small>{{ sellOpening ? '点一次就够，正在准备商品' : '选商品 · 结账 · 找零，一步到位' }}</small>
      </span>
      <span v-if="sellOpening" class="bs-spin" aria-hidden="true"></span>
      <AppIcon v-else name="chev" :size="22" style="opacity:.85" />
    </button>
    <!-- 拍照/条码：小按钮一行。扫码关闭时整行消失，不留下点了会报错的空入口 -->
    <div v-if="scanSellOn || scanFindOn" class="quick-mini">
      <button v-if="scanSellOn" class="q-mini" @click="openSellByScan">
        <AppIcon name="search" :size="16" />
        <span>扫码开单</span>
      </button>
      <button v-if="scanFindOn" class="q-mini" @click="openScan('find')">
        <AppIcon name="list" :size="16" />
        <span>扫码查价</span>
      </button>
    </div>

    <!-- 代理提示 -->
    <div v-if="isAgent" class="banner jade" style="margin-top:14px">
      <AppIcon name="alert" :size="16" />
      你在代卖点模式：能开单、能挂单，商品和库存是店主的，不能改。
    </div>

    <!-- 挂单 -->
    <template v-if="holds.length">
      <div class="sec-head"><h2>挂着的单</h2><div class="line" /><span class="hint">{{ holds.length }}</span></div>
      <div class="card">
        <button v-for="h in holds" :key="h.id" class="row" @click="resumeHold(h)">
          <span class="ico"><AppIcon name="clock" :size="18" /></span>
          <span class="txt">
            <b>{{ money(h.items.reduce((s, it) => s + it.price * it.qty, 0)) }}</b>
            <span>{{ h.items.map(it => it.name + ' ×' + fmtQty(it.qty, it.unit)).join('，') }}</span>
          </span>
          <span class="right"><b style="color:var(--jade)">继续</b><span>接着卖</span></span>
        </button>
      </div>
    </template>

    <!-- 补货 -->
    <template v-if="refills.length && allow('stock:write')">
      <div class="sec-head"><h2>该补货了</h2><div class="line" /><button class="hint" style="color:var(--jade)" @click="goWarehouses">去调拨</button></div>
      <div class="card">
        <button v-for="r in refills.slice(0, 3)" :key="r.product.id" class="row" @click="goWarehouses">
          <span class="ico" style="background:var(--amber-soft);color:#7C5409"><AppIcon name="layers" :size="18" /></span>
          <span class="txt">
            <b>{{ r.product.name }}</b>
            <span>店内 {{ fmtQty(r.store, r.product.unit) }} · 仓库还有 {{ fmtQty(r.whTotal, r.product.unit) }}</span>
          </span>
          <span class="right"><b>调拨</b><span>从仓库拿</span></span>
        </button>
      </div>
    </template>

    <!-- 最近订单 -->
    <div class="sec-head"><h2>今天的单</h2><div class="line" /><button class="hint" style="color:var(--jade)" @click="go('orders')">全部</button></div>
    <div class="card">
      <button v-for="o in recent" :key="o.id" class="row today-row" @click="goOrder(o.id)">
        <ProductThumb :product="orderThumb(o)" :size="44" />
        <span class="txt">
          <b>{{ o.agentId ? '代理单 · ' + ((state.collections.agents.find(a => a.id === o.agentId) || {}).name || '') : (o.items.map(i => i.name).join('、')) }}</b>
          <span v-if="showCost">{{ o.items.length }} 行 · 毛利 {{ money2(orderStats(o, productById).profit) }}</span>
          <span v-else>{{ o.items.length }} 行商品{{ o.agentId ? ' · 代理开单' : '' }}</span>
        </span>
        <span class="right"><b>{{ money2(o.received) }}</b><span>{{ new Date(o.at).getHours() }}:{{ String(new Date(o.at).getMinutes()).padStart(2, '0') }}</span></span>
        <AppIcon name="chev" :size="13" style="opacity:.5" />
      </button>
      <div v-if="!recent.length" class="empty"><b>今天还没开单</b>点上面的「手动开单」，选货、收款就完事</div>
    </div>

    <p class="hint" style="text-align:center;margin-top:18px">
      数据存在本机 {{ state.storageKind }}，可以导出 JSON 同步到别的设备
    </p>

    <SellSheet v-model:show="sellOpen" :preset="preset" :hold-id="resumeHoldId" :auto-scan="scanAuto" @update:show="onSellClose" />
    <ScanSheet v-model:show="scanOpen" title="扫码识别"
      :subtitle="scanMode === 'sell' ? '扫到商品条码，直接加入本单' : '扫到条码，打开这个商品的详情与价格'"
      @scan="onScan" />
    <!-- 扫码查价的结果：只读商品详情，不加单 -->
    <ProductDetailSheet v-model:show="detailOpen" :product-id="detailId" />
  </div>
</template>

<style scoped>
.big-sell-btn {
  width: 100%; margin-top: 18px; padding: 22px 20px; border-radius: 20px;
  background: var(--jade); border: 0; color: #fff;
  display: flex; align-items: center; gap: 14px; cursor: pointer;
  min-height: 104px;
  box-shadow: 0 6px 20px rgba(0,120,80,.28);
  transition: transform .12s, box-shadow .2s, background .2s;
}
.big-sell-btn:active { transform: scale(.985); }
.big-sell-btn:disabled { cursor: progress; opacity: .96; }
.big-sell-btn.is-opening { background: var(--jade-deep); box-shadow: 0 4px 14px rgba(0,120,80,.22); }
.bs-spin {
  flex: 0 0 auto; width: 22px; height: 22px; border-radius: 999px;
  border: 2px solid rgba(255,255,255,.32); border-top-color: var(--yellow);
  animation: bsSpin .7s linear infinite;
}
@keyframes bsSpin { to { transform: rotate(360deg); } }
/* 左侧圆形图标底，让按钮看起来像个「入口」而不是个长条 */
.bs-ico {
  flex: 0 0 auto; width: 56px; height: 56px; border-radius: 16px;
  background: rgba(255,255,255,.16); display: grid; place-items: center;
}
.bs-txt { flex: 1 1 auto; min-width: 0; text-align: left; }
.bs-txt b { display: block; font-size: 21px; font-weight: 700; letter-spacing: .5px; }
.bs-txt small { display: block; margin-top: 4px; font-size: 12.5px; opacity: .82; }
.quick-mini { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
.q-mini {
  display: flex; align-items: center; justify-content: center; gap: 6px;
  padding: 11px 8px; border-radius: 12px; background: var(--card); border: 1px solid var(--line);
  font-size: 13px; color: var(--ink-2); cursor: pointer;
}
/* 今天的单：商品图 4:3、圆角收敛到 8，行里不再用通用图标占位 */
.today-row :deep(.thumb) { border-radius: 8px !important; border: 1px solid var(--line); }
.today-row :deep(.thumb img) { object-fit: contain !important; background: var(--jade-soft); }
</style>
