<script setup>
/**
 * 开单弹层：选品 → 结算，两步走，手机上一屏能完成
 * --------------------------------------------------------------------------
 * 关键点：
 * - 数量按商品的最小步长走：件类 +1，kg/米类 +0.1（0.01 步长点一百下会疯），
 *   想精确到 0.01 直接在结算页的输入框里改。
 * - 结算调 store.checkout()，价格与成本在那里拍快照，界面不自己算钱。
 * - 库存不足不拦单，只提示「含欠货」——摆摊现场先收钱更实际。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Popup, Button } from '@varlet/ui'
import AppIcon from './AppIcon.vue'
import PayIcon from './PayIcon.vue'
import ProductThumb from './ProductThumb.vue'
import HelpTip from './HelpTip.vue'
import ScanSheet from './ScanSheet.vue'
import { barcodeMatch, scanEnabled } from '../core/scanner'
import {
  state, products, activeStore, storePayQR, categories, categoryTree, productsInCategory, storeStockOf, checkout, saveHold, tip, isAgent, speak
} from '../store/app'
import { money, money2, r2, fmtQty, qtyText } from '../core/units'
import { moneyToTokens, numberToTokens } from '../core/money-speech'

const props = defineProps({
  show: Boolean,
  /* 从挂单恢复时传进来：[{productId, qty}] */
  preset: { type: Array, default: () => [] },
  /* 从哪张挂单恢复来的：结算成功后要把那张挂单收口（closed=true） */
  holdId: { type: String, default: '' },
  /* 首页点「扫码开单」：打开收银台后直接进连续扫码，边扫边往购物车里加 */
  autoScan: { type: Boolean, default: false }
})
const emit = defineEmits(['update:show', 'settled'])

const step = ref('pick')
const scanOpen = ref(false)   // 收银页连续扫码：扫一件加一件，不打断当前单
const q = ref('')
const cat = ref('all')
const inStockOnly = ref(false)
/* 【收银布局】-单栏：图片贴左、加减按钮更大；两栏：2 列商品卡，适合货多时快速扫。
   设置存在 state.settings.sellLayout，在「我的 → 收银台」切换。 */
const sellLayout = computed(() => state.settings.sellLayout === 'two' ? 'two' : 'single')
/* 一级分类树（含二级），和商品管理里一样 */
const catTree = computed(() => categoryTree.value.map(t => ({
  id: t.id, name: t.name,
  children: (t.children || []).map(ch => ({ id: ch.id, name: ch.name }))
})))
const activeParent = computed(() => {
  if (cat.value === 'all' || cat.value === 'stock') return null
  return catTree.value.find(t => t.id === cat.value || t.children.some(ch => ch.id === cat.value)) || null
})
const cart = ref([])
const receivedInput = ref('')
/* 结算时的可选备注：开单顺手写一句（"给王姐留的"），存进订单 remark，不填就不写 */
const remarkInput = ref('')
const payMethod = ref('wechat')     // wechat / alipay / cash / other
const discount = ref(0)              // 0 = 不打折；9 = 9 折
const showQR = ref(false)
/* 记账锁：paying 防连点，paid 防「成功后按钮还没来得及消失又被点一次」 */
const paying = ref(false)
const paid = ref(false)
/* 【收款码】-优先本店专用码；自己的店没单独设置时回落到店主的通用码，
   别人的店（共享/代理）只用这家店自己的码，不会串成我的收款码 */
const wechatQR = computed(() => storePayQR('wechat'))
const alipayQR = computed(() => storePayQR('alipay'))
/* 【收款码】-默认 180°：商家把手机顶部朝向顾客，二维码和金额对顾客都是正的 */
const qrRotate = ref(180)

watch(() => props.show, v => {
  if (!v) { scanOpen.value = false; return }
  /* 每开一张新单都重置「已收款」锁；否则上一单成功后，这一单会被误判成重复提交 */
  paid.value = false
  paying.value = false
  showQR.value = false
  step.value = 'pick'
  q.value = ''
  cat.value = 'all'
  receivedInput.value = ''
  payMethod.value = 'wechat'
  discount.value = 0
  remarkInput.value = ''
  cart.value = (props.preset || [])
    .filter(it => products.value.some(p => p.id === it.productId))
    .map(it => ({ productId: it.productId, qty: r2(it.qty) }))
  nextTick(resetListScroll)
})

const filtered = computed(() => {
  const kw = q.value.trim().toLowerCase()
  let arr
  if (cat.value === 'all') {
    arr = products.value
  } else if (cat.value === 'stock') {
    arr = products.value.filter(p => storeStockOf(p.id) > 0)
  } else {
    /* productsInCategory 会自动带上该大类下的所有小类 */
    arr = productsInCategory(cat.value)
  }
  if (kw) arr = arr.filter(p => (p.name || '').toLowerCase().includes(kw) || (p.barcode || '').includes(kw))
  return arr.sort((a, b) => (b.sort || 0) - (a.sort || 0))
})
const list = computed(() => filtered.value)

/* 【虚拟滚动】-大店 500 个商品一次全挂 DOM 会卡；只渲染视口附近的商品。
   单栏每行 1 个、两栏每行 2 个；行高固定，算出上下 padding 撑住总高度。
   切分类/搜索时 scrollTop 归 0，从该分类第一个商品重新看起。 */
const sellBody = ref(null)
const listEl = ref(null)
const vStart = ref(0)
const vCount = ref(24)
/* 【两栏密度】-两栏的目的不是把卡片画大，而是一屏多看货。
   所以两栏改成「左小图 + 右名称价格 + 底部加减」的横卡：单张 110px 高，
   和单栏 116px 基本一致，一屏能放两列，商品数量接近单栏的两倍。 */
const listW = ref(360)
/* 两栏的图仍统一 4:3：宽 60、高 45；行高不跟着图走，卡片整体仍是 110。 */
const twoImgW = computed(() => 60)
const twoImgH = computed(() => Math.round(twoImgW.value * 3 / 4))
const twoRowH = computed(() => 110)
/* 【单栏图更大】-图贴在卡片左边、占满整行高度，宽度按 4:3 反推（高 × 4/3）。
   手机上一行约 130×98，桌面上约 158×118：图更醒目，右边仍留得下名称和加减。 */
/* 行高先按「图 4:3」算，再保证至少 116px：两行标题 + 价格库存 + 加减按钮都要装得下 */
const oneImgH0 = computed(() => Math.round(Math.min(132, Math.max(116, listW.value * 0.42 * 0.75))))
const oneRowH = computed(() => oneImgH0.value)
const oneImgW = computed(() => Math.round(oneRowH.value * 4 / 3))
const layoutMetrics = computed(() => sellLayout.value === 'two'
  ? { perRow: 2, rowH: twoRowH.value, gap: 8 }
  : { perRow: 1, rowH: oneRowH.value, gap: 8 })
const rowStride = computed(() => layoutMetrics.value.rowH + layoutMetrics.value.gap)
const totalRows = computed(() => Math.ceil(list.value.length / layoutMetrics.value.perRow))
const visibleList = computed(() => list.value.slice(vStart.value, vStart.value + vCount.value))
const padTop = computed(() => Math.floor(vStart.value / layoutMetrics.value.perRow) * rowStride.value)
const padBottom = computed(() => {
  const lastRow = Math.ceil((vStart.value + vCount.value) / layoutMetrics.value.perRow)
  return Math.max(0, (totalRows.value - lastRow) * rowStride.value)
})
let scrollRaf = 0
function updateVirtual () {
  scrollRaf = 0
  const body = sellBody.value
  const el = listEl.value
  if (!body || !el) return
  const bodyRect = body.getBoundingClientRect()
  /* 列表在滚动内容里的绝对顶部；sticky 搜索头的高度也算进去 */
  const listTop = el.getBoundingClientRect().top - bodyRect.top + body.scrollTop
  const rowTop = Math.max(0, body.scrollTop - listTop)
  const bufferedRows = Math.floor(rowTop / rowStride.value) - 2
  const firstRow = Math.max(0, bufferedRows)
  const needRows = Math.ceil(body.clientHeight / rowStride.value) + 4
  const start = Math.min(list.value.length, firstRow * layoutMetrics.value.perRow)
  const end = Math.min(list.value.length, start + needRows * layoutMetrics.value.perRow)
  vStart.value = start
  vCount.value = end - start
}
function onListScroll () {
  if (scrollRaf) return
  scrollRaf = requestAnimationFrame(updateVirtual)
}
function resetListScroll () {
  const body = sellBody.value
  if (body) body.scrollTop = 0
  vStart.value = 0
  vCount.value = 24
  nextTick(updateVirtual)
}
function measureList () {
  const el = listEl.value
  if (el && el.clientWidth > 0) listW.value = el.clientWidth
}
let listRO = null
function attachListResize () {
  if (listRO) { listRO.disconnect(); listRO = null }
  const el = listEl.value
  if (!el || typeof ResizeObserver === 'undefined') { measureList(); return }
  listRO = new ResizeObserver(measureList)
  listRO.observe(el)
  measureList()
}
onMounted(() => nextTick(attachListResize))
onBeforeUnmount(() => { if (listRO) { listRO.disconnect(); listRO = null } })
watch([() => props.show, step, sellLayout], () => nextTick(attachListResize))
watch([twoImgH, twoRowH, oneRowH], () => nextTick(updateVirtual))

watch([q, cat, inStockOnly], () => { nextTick(resetListScroll) })
watch(() => list.value.length, () => { nextTick(updateVirtual) })
watch(sellLayout, () => { nextTick(resetListScroll) })

const origTotal = computed(() => r2(cart.value.reduce((s, it) => {
  const p = products.value.find(x => x.id === it.productId)
  return s + (p ? p.price * it.qty : 0)
}, 0)))
/**
 * 【金额计算】-折扣后金额：折扣后金额 = 原价合计 × 折扣数 ÷ 10（打折一定对应原价）
 * eg: 原价 108 元、打 9 折 → 108 × 9 ÷ 10 = 97.2 元
 * eg: 原价 37.8 元、打 8.5 折 → 37.8 × 8.5 ÷ 10 = 32.13 元
 */
/* 购物车商品总件数：底部除了"N 行"，也让摊主一眼知道一共有多少件货 */
const cartQty = computed(() => r2(cart.value.reduce((sum, it) => sum + r2(it.qty), 0)))
const total = computed(() => discount.value > 0 ? r2(origTotal.value * discount.value / 10) : origTotal.value)

/* 抹零开关：只有折扣后/原价有「零头」时才可用。改了折扣或数量会自动关掉，要重新点一次 */
const roundOffOn = ref(false)
/* 零头 = 折扣后金额的小数部分（56.7 → 0.7）；为 0 说明本来就没零头，不用抹 */
const tail = computed(() => r2(total.value - Math.floor(total.value)))
const hasTail = computed(() => tail.value > 0.001)
/**
 * 【金额计算】-抹零金额：抹零金额 = 折扣后金额 − 抹零后的整数金额
 * eg: 折扣后 56.70 元、抹零到 56 元 → 抹零金额 = 0.70 元
 * eg: 折扣后 60.00 元（本来就整）→ 没有零头，抹零不可用
 * ⚠ 抹零是主动降价：应收变小、销售额变小、毛利也跟着变小（和找零完全不同）
 */
const roundOffAmt = computed(() => (roundOffOn.value && hasTail.value) ? tail.value : 0)

/**
 * 【金额计算】-应收（=销售额）：应收 = 抹零后的整数金额；没抹零就是折扣后金额
 * eg: 原价 108、9 折 = 97.2、抹零到 97 → 应收 97 元
 * eg: 原价 56.7、不打折、抹零到 56 → 应收 56 元
 */
const payable = computed(() => roundOffOn.value && hasTail.value ? Math.floor(total.value) : total.value)

/**
 * 【金额计算】-找零：找零 = 顾客给的钱 − 应收（钱不够就是 0，不倒找）
 * eg: 应收 56.7 元、顾客给 100 元 → 找零 = 100 − 56.7 = 43.3 元
 * ⚠ 找零只是把钱退回去，不进销售额、不影响毛利
 */
const change = computed(() => r2(received.value - payable.value))

/** 改了折扣 / 改了商品数量 → 抹零状态失效，必须重新点一次（避免抹零金额和应收对不上） */
/* 首页「扫码开单」：收银台一打开就把扫码面板拉起来，扫到几件都留在本单 */
watch(() => props.show, async v => {
  if (!v || !props.autoScan || !scanEnabled.value) return
  await nextTick()
  scanOpen.value = true
})

watch([() => discount.value, () => origTotal.value], () => { roundOffOn.value = false })
/* 云群组创建者统一发布的最低折扣（如 8 = 最低 8 折）。
   所有成员都先看「当前店铺记录里的 minDiscount」；只有老店铺还没写过这个字段时，
   才退回本机设置。这样创建者改完、成员下一次合并主文件后，收银台折扣一起变。 */
const minDiscount = computed(() => {
  const st = activeStore.value
  const v = st && Number(st.minDiscount) >= 1
    ? st.minDiscount
    : state.settings.minDiscount
  return Math.max(1, Number(v) || 8)
})

/**
 * 【金额计算】-本单成本：本单成本 = Σ（商品成本 + 其他成本）× 数量
 * eg: 街景胶带整卷 成本 8 + 其他 0.4，卖 2 卷 → (8 + 0.4) × 2 = 16.8 元
 */
const cartCost = computed(() => r2(cart.value.reduce((s, it) => {
  const p = products.value.find(x => x.id === it.productId)
  return s + (p ? ((Number(p.cost) || 0) + (Number(p.other) || 0)) * it.qty : 0)
}, 0)))

/**
 * 【金额计算】-毛利保底折扣：毛利保底折扣 = max(店主最低折扣, 10 × 本单成本 ÷ 原价合计)
 * 意思是：折到「刚好不亏本」为止，再低就是卖一件亏一件，所以比店主设的底线还要紧。
 * eg: 原价合计 50 元、本单成本 45 元 → 10 × 45 ÷ 50 = 9 → 最多只能打 9 折（50×0.9=45，正好保本）
 * eg: 原价合计 50 元、本单成本 10 元 → 10 × 10 ÷ 50 = 2 → 店主设 7 折时仍按 7 折（7 &gt; 2）
 * eg: 本单成本 ≥ 原价合计（进价就快等于卖价）→ 只能原价卖，不打折
 */
const costFloor = computed(() => {
  if (!origTotal.value) return 0
  return r2((cartCost.value / origTotal.value) * 10)
})
/* 折扣只能从「更紧的那条线」往上挑，并且按 0.5 折取整 */
const effMin = computed(() => {
  const raw = Math.max(minDiscount.value, costFloor.value)
  const stepped = Math.ceil(raw * 2) / 2
  return Math.min(10, Math.max(1, stepped))
})
/* 成本占比已经到 10 折以上 → 一折都不能打，只留「原价」 */
const noDiscount = computed(() => effMin.value >= 10)
/* 折扣候选：从 effMin 到 9.5 折，原价单独一个按钮 */
const discountOptions = computed(() => {
  const arr = []
  for (let x = effMin.value; x < 10; x += 0.5) arr.push(x)
  return arr
})
/* 换了商品/数量后，原来挑的折扣如果已经低于新底线，就自动抬到保底线并提示 */
watch(effMin, v => {
  if (discount.value > 0 && discount.value < v) {
    discount.value = noDiscount.value ? 0 : v
    tip(noDiscount.value
      ? '这批货成本已经顶到卖价，只能按原价收'
      : '这批货成本偏高，最低只能打到 ' + v + ' 折')
  }
})
const totalQty = computed(() => r2(cart.value.reduce((s, it) => s + it.qty, 0)))

/** 步长：件类 1，称重类 0.1（更细的手改） */
/* 收银时扫码：扫到就加一件；连续模式下扫码面板不关，接着扫下一件 */
function onScanAdd (code) {
  const p = products.value.find(x => barcodeMatch(x.barcode, code))
  if (!p) { tip('没找到条码 ' + code + '：先到商品页给商品填条码', 'error'); return }
  add(p)
  tip('已加入：' + p.name)
}

function incStep (p) {
  return (p && p.step && p.step < 1) ? 0.1 : 1
}
function qtyOf (pid) {
  const it = cart.value.find(x => x.productId === pid)
  return it ? it.qty : 0
}
 /** 商品快照：结算页/缩略图用，找不到也给个空对象兜底 */
function prodOf (pid) {
  return products.value.find(p => p.id === pid) || { name: '', img: '', motif: 'tape' }
}
function add (p) {
  const it = cart.value.find(x => x.productId === p.id)
  if (it) it.qty = r2(it.qty + incStep(p))
  else cart.value.push({ productId: p.id, qty: incStep(p) })
}
function dec (p) {
  const it = cart.value.find(x => x.productId === p.id)
  if (!it) return
  it.qty = r2(it.qty - incStep(p))
  if (it.qty <= 0) cart.value = cart.value.filter(x => x.productId !== p.id)
}
function setQty (pid, v) {
  const it = cart.value.find(x => x.productId === pid)
  if (!it) return
  const n = parseFloat(v)
  it.qty = isFinite(n) && n > 0 ? r2(n) : 0
  if (it.qty <= 0) cart.value = cart.value.filter(x => x.productId !== pid)
}
/* 结算页的加减：按商品 id 找原商品，步长仍走 incStep（称重类 0.1） */
function addById (pid) {
  const p = products.value.find(x => x.id === pid)
  if (p) add(p)
}
function decById (pid) {
  const p = products.value.find(x => x.id === pid)
  if (p) dec(p)
}

const received = computed(() => {
  /* 现金单里「顾客给的钱」，空着就按应收处理（等于不找零） */
  const n = parseFloat(receivedInput.value)
  return isFinite(n) ? r2(n) : payable.value
})

function toPay () {
  if (!cart.value.length) { tip('先选商品'); return }
  /* 微信/支付宝/其他是扫码收款，实收=应收；现金才需要手敲实收算找零 */
  receivedInput.value = payable.value.toFixed(2)
  step.value = 'pay'
}
function setMethod (m) {
  payMethod.value = m
  if (m !== 'cash') receivedInput.value = payable.value.toFixed(2)
}
function setDiscount (d) {
  /* 再点一次取消折扣（回到原价）；换折扣或回原价都要重新决定抹不抹零 */
  discount.value = discount.value === d ? 0 : d
  roundOffOn.value = false
}
/* 抹零开关：点一下抹掉零头，再点一下恢复 */
function toggleRoundOff () {
  if (!hasTail.value) { tip('这单没有零头，不用抹'); return }
  roundOffOn.value = !roundOffOn.value
  if (payMethod.value === 'cash') receivedInput.value = payable.value.toFixed(2)
  else receivedInput.value = payable.value.toFixed(2)
}
/* 快捷金额：按「顾客会掏的钞票面值」推，往上取整，不出现 70/80/200 这种怪数 */
function quickAmount (v) {
  receivedInput.value = String(v)
}
/**
 * 建议的付款金额：应收 → 到整元 → 到整 5 元 → 到整 50 元 / 整 100 元，去重后取前 4 个
 * eg: 应收 56.7 → 56.7 / 57 / 60 / 100（零钱凑齐 / 到整元 / 凑整十 / 掏百元）
 * eg: 应收 378 → 378 / 380 / 400
 * eg: 应收 27 → 27 / 30 / 50
 */
const quickAmounts = computed(() => {
  const t = payable.value
  const out = []
  const push = v => {
    const n = r2(v)
    if (n >= t - 0.001 && !out.some(x => Math.abs(x - n) < 0.005)) out.push(n)
  }
  push(t)                          /* 刚好够（零钱凑齐） */
  push(Math.ceil(t))               /* 到整元: 56.7 → 57 */
  push(Math.ceil(t / 10) * 10)     /* 到整 10 元: 56.7 → 60, 378 → 380 */
  push(Math.ceil(t / 50) * 50)     /* 到整 50 元: 56.7 → 100, 378 → 400 */
  push(Math.ceil(t / 100) * 100)   /* 到整 100 元: 56.7 → 100（有重复就自动去重） */
  return out.slice(0, 4)
})
function roundOff () { receivedInput.value = String(Math.floor(total.value)) }
function minusOne () { receivedInput.value = String(r2(Math.max(0, total.value - 1))) }
function origin () { receivedInput.value = total.value.toFixed(2) }

function openQR (m) {
  payMethod.value = m
  showQR.value = true
}
/* 收款方式的念法：开了「播报收款方式」，微信 / 支付宝 / 现金 / 其他都先念出来；
   关掉就只念金额。现金单以前不念「现金」，现在按同一套开关走。 */
const METHOD_ZH = { wechat: '微信', alipay: '支付宝', cash: '现金', other: '其他' }
function withMethod () { return state.settings.voiceWithMethod !== false }
function paymentSpeech (amount) {
  const zh = withMethod() ? (METHOD_ZH[payMethod.value] || '') : ''
  const tokens = [...(zh ? [payMethod.value] : []), 'payment', ...(moneyToTokens(amount) || [])]
  return { text: zh + '收款' + money(amount), tokens }
}
/**
 * 现金单播报：应收一律用「抹零后」的 payable，收到/实收用顾客真给的钱。
 * - 没填实收、或给的钱不足：只念应收，不念「收到 0 元」这种假数
 * - 找零为 0（刚好付清）：不再多念一句「找零 0 元」
 */
function cashSpeech (due, handed) {
  const d = r2(due)          // 应收（折扣 + 抹零之后，顾客真正该付的）
  const h = r2(handed)       // 顾客实际给的钱
  const head = (withMethod() ? '现金 ' : '') + '应收' + money(d)
  const tokens = [...(withMethod() ? ['cash'] : []), 'amount_due', ...(moneyToTokens(d) || [])]
  if (!(h > d + 0.001)) {
    /* 没填实收 / 给的钱不够：只念应收，别念「收到 0 元」这种假数 */
    console.log('[voice] 现金播报', { due: d, handed: h, change: 0, text: head })
    return { text: head, tokens }
  }
  const ch = r2(h - d)
  tokens.push('pause_short', 'received', ...(moneyToTokens(h) || []))
  if (ch > 0.001) tokens.push('pause_short', 'change', ...(moneyToTokens(ch) || []))
  const text = head + '，收到' + money(h) + (ch > 0.001 ? '，找零' + money(ch) : '')
  console.log('[voice] 现金播报', { due: d, handed: h, change: ch, text })
  return { text, tokens }
}
/**
 * 【播报内容】-金额之后要不要再报商品，由「我的 → 收银台」两个开关控制：
 *   件数：共计 N 件商品；种类：共计 X 类商品；两个都开：共计 X 类 N 件商品。
 * 不报商品名——一句话太长，路口听不清金额。
 * 词条按语音包现有词：total_count / category / piece / product，不用再新增音频。
 */
function goodsSpeech (items) {
  const st = state.settings
  if (!st.voiceQty && !st.voiceCat) return { text: '', tokens: [] }
  const rows = (items || []).map(it => ({
    p: products.value.find(x => x.id === it.productId),
    qty: Number(it.qty) || 0
  })).filter(x => x.p)
  if (!rows.length) return { text: '', tokens: [] }
  const parts = []
  const tokens = ['pause_short', 'total_count']
  if (st.voiceCat) {
    /* 没挂分类的商品也算一种，不然会出现「共计 0 类」 */
    const keys = [...new Set(rows.map(x => x.p.cat || '__none'))]
    const n = numberToTokens(keys.length) || []
    parts.push(keys.length + ' 类')
    tokens.push(...n, 'category')
  }
  if (st.voiceQty) {
    const total = r2(rows.reduce((n, x) => n + x.qty, 0))
    const n = numberToTokens(total) || []
    parts.push(qtyText(total) + ' 件')
    tokens.push(...n, 'piece')
  }
  tokens.push('product')
  return { text: '，共计 ' + parts.join(' ') + '商品', tokens }
}
function speakNow () {
  const base = payMethod.value === 'cash'
    ? cashSpeech(payable.value, received.value)
    : paymentSpeech(payable.value)
  const tail = goodsSpeech(cart.value)
  speak(base.text + tail.text, true, [...base.tokens, ...tail.tokens])
}
/* 【界面】-记账要落库、日志/流水一起写，数据多时会有几百毫秒的卡顿。
   点下收款立刻给出「记账中」的反馈，再真正执行，避免手指按了没反应的错觉。
   paid：这一单已经成功记账。成功后不再允许第二次 settle，
   即使按钮连点、页面还没关掉，也不会重复下单。 */
async function settle () {
  if (paying.value || paid.value) return
  paying.value = true
  /* 先让「记账中」遮罩上屏一帧，再做同步的库存/订单写入，避免用户以为没点上又点一次 */
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)))
  try {
    const ok = doSettle()
    if (ok) {
      paid.value = true
      /* 二维码收款页：成功即自动收起，回到结算页并由外层关闭整张单 */
      showQR.value = false
    }
  } finally {
    paying.value = false
  }
}
function doSettle () {
  /* 【金额计算】-下单金额：应收 payable = 折扣后金额（抹零时取整数）
     eg: 原价 108、9 折 97.2、抹零 → 应收 97，roundOff 传 97，折扣传 9
     eg: 原价 56.7、不抹零 → 应收 56.7，roundOff 传 0 */
  const finalReceived = received.value
  const res = checkout({
    items: cart.value.map(it => ({ productId: it.productId, qty: it.qty })),
    received: finalReceived,
    paymentMethod: payMethod.value,
    discount: discount.value,
    roundOff: roundOffOn.value && hasTail.value ? payable.value : 0,
    /* 挂单收口：带上 holdId，checkout 里会把它标成已结算，别的设备也能看到 */
    holdId: props.holdId || '',
    note: roundOffAmt.value > 0 ? '抹零' : '',
    remark: remarkInput.value.trim()
  })
  if (!res) return false
  /* 语音播报：应收/实收/找零 +（可选）件数 / 种类 */
  const tail = goodsSpeech(cart.value)
  const base = payMethod.value === 'cash'
    /* 结算后以订单实际落库的金额为准：res.total 是抹零后的应收，res.cashTendered 是顾客给的钱 */
    ? cashSpeech(res.total, res.cashTendered || res.total)
    : paymentSpeech(res.received)
  speak(base.text + tail.text, false, [...base.tokens, ...tail.tokens])
  if (res.shortages.length) {
    tip('含欠货：' + res.shortages.map(s => s.name + ' 缺 ' + fmtQty(s.need - s.have, '')).join('，'))
  } else {
    tip(payMethod.value === 'cash' && res.change > 0
      ? '已收 ' + money(res.received) + '，找零 ' + money(res.change)
      : '已收 ' + money(res.received))
  }
  emit('settled', res)
  emit('update:show', false)
  return true
}
function hold () {
  if (!cart.value.length) { tip('先选商品'); return }
  if (saveHold(cart.value.map(it => ({ productId: it.productId, qty: it.qty })))) {
    tip('已挂单，回头接着卖')
    emit('update:show', false)
  }
}
function close () {
  if (paying.value) return
  emit('update:show', false)
}
/* 弹层外部点击关闭：记账中不允许关，避免用户以为关了其实还在写库 */
function onSheetShow (v) {
  if (paying.value) return
  emit('update:show', v)
}
function onQRShow (v) {
  if (paying.value) return
  showQR.value = v
}
</script>

<template>
  <var-popup :show="show" position="bottom" :close-on-click-overlay="!paying" @update:show="onSheetShow">
    <div class="sell">
      <header class="sell-head">
        <div class="txt">
          <b>{{ step === 'pick' ? '选择商品' : '确认结算' }}</b>
          <span>{{ step === 'pick' ? (isAgent ? '代理 · 货是店里的' : '店铺库存') : '应收与实收' }}</span>
        </div>
        <button v-if="step === 'pick' && scanEnabled" class="icon-btn scan-add" aria-label="扫码添加" @click="scanOpen = true">
          <AppIcon name="search" :size="22" />
          <span class="sa-tip">扫码</span>
        </button>
        <button v-if="step === 'pay'" class="icon-btn" aria-label="语音播报" @click="speakNow"><AppIcon name="speaker" :size="18" /></button>
        <button class="icon-btn" aria-label="关闭" :disabled="paying" @click="close"><AppIcon name="close" :size="18" /></button>
      </header>

      <!-- 第一步：选品 -->
      <div v-if="step === 'pick'" class="sell-body" ref="sellBody" @scroll.passive="onListScroll">
        <!-- 搜索 + 两级分类一起做成一个 sticky 头：
             之前三块各自 sticky + 写死 top:36/66px，字大一点就会互相压住，
             现在只有外层粘住，里面按正常流排，滑到哪里都不会挡住搜索框。 -->
        <div class="pick-head">
          <div class="search">
            <AppIcon name="search" :size="16" />
            <input v-model="q" type="search" placeholder="搜商品名或条码" />
          </div>
          <div class="tabs">
            <button :data-on="cat === 'all'" @click="cat = 'all'; inStockOnly = false">全部</button>
            <button :data-on="cat === 'stock'" @click="cat = 'stock'; inStockOnly = true">有库存</button>
            <button
              v-for="c in catTree"
              :key="c.id"
              :data-on="cat === c.id || (activeParent && activeParent.id === c.id)"
              @click="cat = c.id; inStockOnly = false"
            >{{ c.name }}</button>
          </div>
          <!-- 二级分类 -->
          <div v-if="activeParent && activeParent.children.length" class="tabs sub">
            <button :data-on="cat === activeParent.id" @click="cat = activeParent.id">全部</button>
            <button v-for="ch in activeParent.children" :key="ch.id" :data-on="cat === ch.id" @click="cat = ch.id">{{ ch.name }}</button>
          </div>
        </div>

        <div class="list" ref="listEl" :class="{ 'two-col': sellLayout === 'two' }"
            :style="{ paddingTop: padTop + 'px', paddingBottom: padBottom + 'px', '--two-img-w': twoImgW + 'px', '--two-img-h': twoImgH + 'px', '--two-row-h': twoRowH + 'px', '--one-img-w': oneImgW + 'px', '--one-row-h': oneRowH + 'px' }">
          <div v-for="p in visibleList" :key="p.id" class="prod sell-prod" :class="{ 'two-col': sellLayout === 'two' }">
            <ProductThumb :product="p" :size="sellLayout === 'two' ? 60 : 112" />
            <div class="meta">
              <b class="prod-title">{{ p.name }}</b>
              <div class="facts">
                <span class="f-price">{{ money(p.price) }}<i class="f-unit"> / {{ p.unit }}</i></span>
                <span class="f-stock" :class="{ 'no-stock': storeStockOf(p.id) <= 0 }">库存 {{ fmtQty(storeStockOf(p.id), p.unit) }}</span>
              </div>
            </div>
            <!-- 【连点】-加减和三格输入框始终占位，不能点一下 + 才长出 - 和输入框：
                 否则布局横向跳一下，第二下会点到突然出现的输入框里。 -->
            <div class="ctrl" :class="{ 'zero-qty': qtyOf(p.id) <= 0 }">
              <button class="round" :disabled="qtyOf(p.id) <= 0" @click="dec(p)"><AppIcon name="minus" :size="14" /></button>
              <!-- 数量直接可编辑：称重商品（kg）没法靠 +1 点到 0.35，点开键盘自己敲 -->
              <input
                class="qty-in tnum"
                type="text"
                inputmode="decimal"
                :value="qtyOf(p.id) || ''"
                placeholder="0"
                @focus="e => e.target.select()"
                @change="e => setQty(p.id, e.target.value)"
                @keyup.enter="e => { setQty(p.id, e.target.value); e.target.blur() }"
              />
              <button class="round jade" @click="add(p)"><AppIcon name="plus" :size="14" /></button>
            </div>
          </div>
          <div v-if="!filtered.length" class="empty"><b>没有匹配的商品</b>换个关键词，或者去商品页添加</div>
        </div>
      </div>

      <!-- 第二步：结算 -->
      <div v-else class="sell-body">
        <div class="pay-lines">
          <div v-for="it in cart" :key="it.productId" class="pay-line">
            <ProductThumb :product="prodOf(it.productId)" :size="72" />
            <div class="pl-main">
              <b>{{ prodOf(it.productId).name }}</b>
              <span>{{ money(prodOf(it.productId).price) }} × {{ fmtQty(it.qty, prodOf(it.productId).unit) }}</span>
            </div>
            <b class="pl-amt tnum">{{ money2(prodOf(it.productId).price * it.qty) }}</b>
            <!-- 结算页也能直接加减：按钮比选品页小一号，但三格位置固定，不会点一下跳开 -->
            <div class="pl-ctrl">
              <button class="pl-btn" @click="decById(it.productId)"><AppIcon name="minus" :size="12" /></button>
              <input
                class="pl-qty tnum"
                type="text"
                inputmode="decimal"
                :value="it.qty"
                @focus="e => e.target.select()"
                @change="e => setQty(it.productId, e.target.value)"
                @keyup.enter="e => { setQty(it.productId, e.target.value); e.target.blur() }"
              />
              <button class="pl-btn jade" @click="addById(it.productId)"><AppIcon name="plus" :size="12" /></button>
            </div>
          </div>
        </div>

        <!-- 折扣 chips + 抹零开关：底线同时受「店主设的最低折扣」和「本单成本」两条约束 -->
        <div v-if="cart.length && costFloor >= minDiscount" class="hint-line" style="margin-top:8px">
          <span>这批货进价 {{ money(cartCost) }}，最多只能打到 <b class="tnum">{{ noDiscount ? '原价' : effMin + ' 折' }}</b></span>
          <HelpTip
            title="为什么不能打更低"
            tip="把这几件货的进价加起来，就知道最低能卖多少钱。打得太狠会亏本，所以系统给你卡了一条底线；你自己设的最低折扣也会一起生效，两个谁更「不能低」就按谁。"
            example="这批进价 ¥60，底线是 6 折。顾客要 5 折（卖 ¥50）就点不了，最低只能到 6 折。"
          />
        </div>
        <!-- 折扣：折数多的时候横着滑很难点，这里改成自动换行的格子；
             抹零是"少收钱"的另一种动作，单独一行，别和折数混在一起 -->
        <div class="disc-wrap" style="margin-top:10px">
          <!-- 【金额计算】-原价：不打折；折扣区间由店主设置的下限卡住（minDiscount） -->
          <button class="chip" :data-on="discount === 0" @click="setDiscount(0)">原价</button>
          <button
            v-for="d in discountOptions"
            :key="d"
            class="chip disc"
            :data-on="discount === d"
            @click="setDiscount(d)"
          >{{ d }}折</button>
        </div>
        <!-- 抹零：折扣后还有零头才出现；点了再点可以取消，改了折扣要重新点 -->
        <button v-if="hasTail || roundOffOn" class="round-row" :data-on="roundOffOn" @click="toggleRoundOff">
          <span class="rr-l">
            <b>抹零</b>
            <small>抹掉 {{ money(tail) }} 零头，实收 {{ money(Math.floor(total)) }}</small>
          </span>
          <em>{{ roundOffOn ? '已抹掉' : '抹掉' }}</em>
        </button>

        <!-- 结算备注：可选，写一句留给自己的话，存进订单备注 -->
        <input v-model="remarkInput" class="sale-remark" maxlength="120" placeholder="备注（可不填）：例如给王姐留的，周三来取" />

        <div class="pay-total">
          <span>应收<template v-if="discount">（{{ discount }}折）</template></span>
          <b class="tnum">{{ money(payable) }}</b>
        </div>
        <div v-if="discount || roundOffOn" class="pay-total" style="padding-top:0">
          <span style="text-decoration:line-through;color:var(--mute)">原价 {{ money(origTotal) }}</span>
          <span style="color:var(--jade);font-size:12px">省 {{ money(r2(origTotal - payable)) }}</span>
        </div>
        <!-- 【金额计算】-优惠明细：折扣省的钱 + 抹零让的钱，分开列清楚，方便对账 -->
        <div v-if="discount || roundOffOn" class="hint-line" style="margin-top:2px">
          <span>给顾客便宜了 <b class="money-b">{{ money(r2(origTotal - payable)) }}</b><template v-if="roundOffAmt > 0">（打折 {{ money(r2(origTotal - total)) }} + 抹零 {{ money(roundOffAmt) }}）</template></span>
        </div>

        <!-- 支付方式：选中微信/支付宝且有二维码链接时，旁边出现二维码图标按钮 -->
        <div class="pay-methods">
          <button :data-on="payMethod==='wechat'" @click="setMethod('wechat')"><PayIcon name="wechat" :size="18" /><span>微信</span></button>
          <button v-if="payMethod==='wechat' && state.settings.showQR !== false && wechatQR" class="qr-icon-btn" aria-label="展示微信收款码" @click.stop="openQR('wechat')">
            <AppIcon name="qrcode" :size="18" />
          </button>
          <button :data-on="payMethod==='alipay'" @click="setMethod('alipay')"><PayIcon name="alipay" :size="18" /><span>支付宝</span></button>
          <button v-if="payMethod==='alipay' && state.settings.showQR !== false && alipayQR" class="qr-icon-btn" aria-label="展示支付宝收款码" @click.stop="openQR('alipay')">
            <AppIcon name="qrcode" :size="18" />
          </button>
          <button :data-on="payMethod==='cash'" @click="setMethod('cash')"><PayIcon name="cash" :size="18" /><span>现金</span></button>
          <button :data-on="payMethod==='other'" @click="setMethod('other')"><PayIcon name="other" :size="18" /><span>其他</span></button>
        </div>

        <!-- 现金：顾客给的钱 + 找零 + 按人民币面值推荐 -->
        <template v-if="payMethod === 'cash'">
          <div class="pay-total">
            <span>顾客给 ¥</span>
            <input v-model="receivedInput" class="num-input pay-input" type="number" step="0.01" />
          </div>
          <div class="change-row" :data-ok="change >= 0">
            <span>找零</span>
            <b class="tnum">{{ change >= 0 ? money(change) : '欠 ' + money(-change) }}</b>
          </div>

          <div class="chips" style="margin-top:8px">
            <button v-for="v in quickAmounts" :key="v" class="chip" @click="quickAmount(v)">
              {{ v === payable ? '刚好 ' + money(v) : money(v) }}
            </button>
          </div>
        </template>
        <div v-else class="pay-total">
          <span class="pay-label">实收
            <HelpTip
              title="实收是怎么算的"
              tip="实收就是这一单真正记进账的钱 = 应收金额。顾客多给的部分要找零退回去，不算收入；现金、微信、支付宝都一样。"
              example="报价 ¥88，顾客给 ¥100，找零 ¥12，账上记的是 ¥88，不是 ¥100。"
            />
          </span>
          <b class="tnum">{{ money(payable) }}</b>
        </div>

        <div v-if="roundOffOn && roundOffAmt > 0" class="banner" style="margin-top:10px">
          <AppIcon name="alert" :size="16" />
          已抹零 {{ money(roundOffAmt) }}<template v-if="showCost">，这部分直接从销售额和毛利里扣掉</template>。
        </div>
      </div>

      <div v-if="paying" class="pay-mask" role="status" aria-live="polite">
        <div class="pay-mask-card">
          <b>正在记账…</b>
          <span>订单与库存写入中，请不要关闭或重复点击</span>
        </div>
      </div>
      <footer class="sell-foot">
        <div class="foot-sum">
          <!-- 【金额计算】-底部合计：选品阶段显示折扣后金额，结算阶段显示实际应收（含抹零） -->
          <b class="tnum">{{ money(step === 'pick' ? total : payable) }}</b>
          <span>
            {{ cart.length }} 行 · 共 {{ cartQty }} 件
            <template v-if="step === 'pay' && payMethod === 'cash' && change > 0"> · 找零 {{ money(change) }}</template>
          </span>
        </div>
        <div class="foot-btns">
          <var-button size="small" @click="hold">挂单</var-button>
          <var-button
            v-if="step === 'pick'"
            type="primary"
            size="normal"
            :disabled="!cart.length"
            @click="toPay"
          >去结算</var-button>
          <template v-else>
            <var-button size="normal" :disabled="paying" @click="step = 'pick'">返回</var-button>
            <var-button type="primary" size="normal" :disabled="paying || paid" @click="settle">
              {{ paying ? '记账中…' : (paid ? '已收款' : (payMethod === 'cash' ? '确认收款' : '收款')) }}
            </var-button>
          </template>
        </div>
      </footer>
    </div>

    <!-- 全屏二维码展示 -->
    <var-popup :show="showQR" position="full" :close-on-click-overlay="!paying" @update:show="onQRShow">
      <div class="qr-full-screen">
        <div class="qr-full-head">
          <b>{{ payMethod === 'wechat' ? '微信收款' : '支付宝收款' }}</b>
          <div style="display:flex;gap:8px">
            <button class="icon-btn" aria-label="旋转二维码" @click="qrRotate = qrRotate ? 0 : 180">
              <AppIcon name="flip" :size="18" />
            </button>
            <button class="icon-btn" aria-label="关闭" :disabled="paying" @click="showQR = false"><AppIcon name="close" :size="18" /></button>
          </div>
        </div>
        <!-- 【收款码】-金额和二维码同向旋转：手机顶部朝顾客时，两边都能正着看 -->
        <div class="qr-face" :style="{ transform: 'rotate(' + qrRotate + 'deg)' }">
          <div class="qr-amount">应付 <b class="tnum">{{ money(payable) }}</b></div>
          <div class="qr-img-wrap">
            <img loading="lazy" decoding="async" v-if="payMethod==='wechat' ? wechatQR : alipayQR"
                 :src="payMethod==='wechat' ? wechatQR : alipayQR"
                 class="qr-img"
                 alt="收款码" />
          </div>
        </div>
        <p class="hint" style="text-align:center;margin-top:14px">请顾客扫码支付 {{ money(payable) }}</p>
        <var-button type="primary" size="normal" style="width:100%;margin-top:16px" :disabled="paying || paid" @click="settle">
          {{ paying ? '正在记账…' : (paid ? '已收款' : '已扫码收款 ' + money(payable)) }}
        </var-button>
        <div v-if="paying" class="pay-mask" role="status" aria-live="polite">
          <div class="pay-mask-card">
            <b>正在记账…</b>
            <span>请稍候，成功后会自动关闭收款页</span>
          </div>
        </div>
      </div>
    </var-popup>
  </var-popup>
  <!-- 连续扫码：不关面板，加一件后自动继续取景 -->
  <ScanSheet v-model:show="scanOpen" title="扫码添加商品" subtitle="扫到后先确认商品，再逐件加入本单"
    continuous confirm @scan="onScanAdd" />
</template>

<style scoped>
/* 收银台的扫码入口做得更醒目：连续扫码是高频动作，太小不好按 */
.scan-add {
  width: 50px; height: 40px; border-radius: 10px;
  display: inline-flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 1px; background: var(--jade-soft); color: var(--jade);
  border: 1px solid var(--jade-line);
}
.scan-add .sa-tip { font-size: 9.5px; line-height: 1; }
.pick-head {
  position: sticky; top: 0; z-index: 6;
  background: hsl(var(--hsl-body));
  padding: 4px 0 8px;
  /* 下面内容滑上来时给一道很淡的阴影，边界看得见，不会糊成一片 */
  box-shadow: 0 6px 10px -10px rgba(0, 0, 0, .35);
}
.pick-head .tabs { background: transparent; padding: 0; margin-top: 6px; }

.sell {
  display: flex;
  flex-direction: column;
  /* 【近全屏】选择商品/确认结算都占满整屏：商品 3 个还是 30 个都一样高，
     不会换个分类面板就缩一下，手指也不会点空。
     顶部留 10px：面板不贴到状态栏，露出一条底下的页面，看得出这是层浮层，也能点遮罩退出。 */
  height: calc(100dvh - 10px);
  width: 100%;
  /* 手机上整屏铺满；平板/桌面被 640 卡住并居中，否则一行商品拉太长，加减会跑到屏幕最右边 */
  max-width: 640px;
  margin: 10px auto 0;
  background: hsl(var(--hsl-body));
  border-radius: 16px 16px 0 0;
  box-shadow: 0 -10px 28px rgba(0, 0, 0, .16);
  overflow: hidden;
  padding-top: env(safe-area-inset-top);
}
.sell-head {
  display: flex; align-items: center; gap: 10px;
  padding: 16px 16px 10px;
}
.sell-head .txt { flex: 1; min-width: 0; }
.sell-head b { display: block; font-size: 17px; }
.sell-head span { display: block; font-size: 11.5px; color: var(--mute); margin-top: 1px; }
.sell-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; overflow-anchor: none; padding: 0 16px 12px; }
.list { display: flex; flex-direction: column; gap: 8px; margin-top: 6px; }
/* ---------- 收银单栏：图贴左侧、占满整行（4:3），信息在右，加减贴在右下 ----------
   商品名最多 20 字，允许两行完整换行；价格/库存用 facts 自动折行，不做单行省略。 */
.list:not(.two-col) .sell-prod {
  display: grid;
  grid-template-columns: var(--one-img-w, 136px) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) auto;
  height: var(--one-row-h, 102px); min-height: var(--one-row-h, 102px);
  background: var(--card); border: 1px solid var(--line); border-radius: 14px;
  overflow: hidden; align-items: stretch; column-gap: 0;
  box-shadow: 0 1px 2px rgba(0, 0, 0, .03);
}
.list:not(.two-col) .sell-prod :deep(.thumb) {
  grid-row: 1 / span 2;
  width: var(--one-img-w, 136px) !important; height: var(--one-row-h, 102px) !important;
  margin: 0; border-radius: 0 !important;
  background: var(--jade-soft);
}
.list:not(.two-col) .sell-prod :deep(.thumb svg) { width: 40% !important; height: 40% !important; }
.list:not(.two-col) .sell-prod :deep(.thumb img) {
  object-fit: contain !important;
  background: var(--jade-soft);
}
.list:not(.two-col) .sell-prod .meta {
  grid-column: 2; grid-row: 1; min-width: 0; display: block; align-self: center;
  padding: 6px 12px 0; overflow: hidden;
}
.list:not(.two-col) .sell-prod .meta b { font-size: 14px; line-height: 1.3; }
.list:not(.two-col) .sell-prod .ctrl {
  grid-column: 2; grid-row: 2;
  padding: 0 12px 9px; justify-content: flex-end;
}
/* 单栏的加减比两栏再大一号：摆摊戴手套、手上有水也按得准 */
.list:not(.two-col) .sell-prod .round { width: 40px; height: 36px; border-radius: 10px; }
.list:not(.two-col) .sell-prod .qty-in { width: 54px; height: 36px; font-size: 15px; }

/* ---------- 收银两栏：左小图，右侧名称/价格/库存，底部加减 ----------
   目标是一屏数量接近单栏两倍，不是把卡片做成大图橱窗；图框仍是统一 4:3。 */
.list.two-col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.list.two-col .sell-prod {
  display: grid;
  grid-template-columns: var(--two-img-w, 60px) minmax(0, 1fr);
  grid-template-rows: 54px auto;
  align-items: start; column-gap: 8px; row-gap: 3px;
  padding: 7px 7px 6px;
  height: var(--two-row-h, 110px); min-height: var(--two-row-h, 110px);
  background: var(--card); border: 1px solid var(--line); border-radius: 13px; overflow: hidden;
  box-shadow: 0 2px 8px -6px rgba(0, 0, 0, .35);
}
.list.two-col .sell-prod :deep(.thumb) {
  grid-column: 1; grid-row: 1;
  width: var(--two-img-w, 60px) !important; height: var(--two-img-h, 45px) !important;
  aspect-ratio: 4 / 3; align-self: start;
  border-radius: 9px !important; margin: 0; box-shadow: none;
  background: var(--jade-soft);
}
.list.two-col .sell-prod :deep(.thumb svg) { width: 55% !important; height: 55% !important; }
.list.two-col .sell-prod :deep(.thumb img) {
  object-fit: contain !important;
  background: var(--jade-soft);
}
.list.two-col .sell-prod .meta {
  grid-column: 2; grid-row: 1; min-width: 0;
  padding: 0; text-align: left; align-items: flex-start; justify-content: flex-start;
}
.list.two-col .sell-prod .meta b { font-size: 11px; line-height: 1.22; min-height: 0; max-height: 2.44em; -webkit-line-clamp: 2; }

/* ---------- 两种布局共用：名称最多两行，价格/库存折行不省略 ---------- */
.prod.sell-prod .meta b,
.prod.sell-prod .meta span {
  white-space: normal; overflow: visible; text-overflow: clip;
}
.prod.sell-prod .meta b {
  display: -webkit-box !important; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  word-break: break-word; overflow: hidden;
  line-height: 1.3; max-height: 2.6em;
}
.prod.sell-prod .facts {
  display: flex; flex-wrap: wrap; align-items: flex-start; align-content: flex-start;
  gap: 2px 8px; margin-top: 4px;
  font-size: 11px; color: var(--mute); font-family: var(--mono);
}
.prod.sell-prod .facts span {
  display: inline !important; max-width: none !important;
  overflow: visible !important; white-space: normal !important; text-overflow: clip !important;
  font-size: inherit;
}
.list:not(.two-col) .sell-prod .facts {
  display: block; margin-top: 1px;
  /* 单栏金额与库存两行压紧：13px 价格 + 11px 库存，行高 1.2 足够，换行时也不再互相压字 */
  line-height: 1.2;
}
.list:not(.two-col) .sell-prod .facts span { display: inline-block !important; margin-right: 8px; line-height: 1.2; }
.list:not(.two-col) .sell-prod .facts .f-price { line-height: 1.2; }
.prod.sell-prod .f-price { color: var(--jade); font-weight: 700; font-size: 13px; letter-spacing: -.2px; }
.prod.sell-prod .f-stock.no-stock { color: var(--clay); }
/* 两栏信息区：价格单独占一行加粗，库存小字跟在下面，扫一眼就能报价 */
.list.two-col .sell-prod .facts {
  display: flex; flex-direction: column; align-items: flex-start; gap: 1px;
  margin-top: 2px; font-size: 9px; line-height: 1.22;
}
.list.two-col .sell-prod .facts .f-price { font-size: 11.5px; font-family: var(--mono); line-height: 1.2; white-space: nowrap; }
.list.two-col .sell-prod .facts .f-unit { font-style: normal; font-size: 9px; letter-spacing: 0; color: var(--muted); }
/* 两栏底部一条横排加减：三格始终占位，连点不会跳位 */
.list.two-col .sell-prod .ctrl {
  grid-column: 1 / span 2; grid-row: 2;
  padding: 0; margin: 0; width: auto; justify-content: center; gap: 4px;
}
.list.two-col .sell-prod .round { width: 30px; height: 30px; border-radius: 8px; }
.list.two-col .sell-prod .qty-in { flex: 0 0 auto; width: 36px; min-width: 0; height: 30px; font-size: 12.5px; }
.ctrl { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
/* 单栏加减按钮加大：30px 对拇指太小，尤其摊主戴手套/手上有水时 */
.round {
  width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center;
  background: var(--card); border: 1px solid var(--line); color: var(--ink-2);
}
.round.jade { background: var(--jade); border-color: var(--jade); color: #fff; }
.qty-in {
  width: 50px; min-width: 0; height: 36px; text-align: center; font-size: 14px;
  font-family: var(--mono); border-radius: 9px; border: 1px solid var(--line);
  background: var(--paper); color: var(--ink); outline: none;
}
.qty-in:focus { border-color: var(--jade); }
/* 数量为 0 时减号和输入框保留位置但弱化，避免点 + 后控件突然从 1 个变 3 个 */
.ctrl.zero-qty .round,
.ctrl.zero-qty .qty-in { opacity: .42; }
.ctrl.zero-qty .round.jade { opacity: 1; }
.ctrl .round:disabled { box-shadow: none; cursor: default; }
/* ---------- 结算页商品行：大图贴左（不留内边距），右侧金额 + 加减 ----------
   图 4:3 撑满整行高度；名称、单价×数量在中间；金额在上、加减在下，互不挤压。 */
.pay-lines { display: flex; flex-direction: column; gap: 8px; }
.pay-line {
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; grid-template-rows: auto auto;
  align-items: center; gap: 0; padding: 0; overflow: hidden;
  background: var(--card); border-radius: 13px; border: 1px solid var(--line);
}
.pay-line :deep(.thumb) {
  grid-row: 1 / span 2; width: 104px !important; height: 78px !important;
  border-radius: 0 !important; margin: 0; box-shadow: none; background: var(--jade-soft);
}
.pay-line :deep(.thumb img) { object-fit: contain !important; background: var(--jade-soft); }
.pay-line :deep(.thumb svg) { width: 44% !important; height: 44% !important; }
.pl-main { grid-column: 2; grid-row: 1 / span 2; min-width: 0; padding: 8px 8px 8px 10px; }
.pl-main b {
  display: -webkit-box !important; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  font-size: 13.5px; line-height: 1.3; word-break: break-word; overflow: hidden;
  max-height: 2.6em;
}
.pl-main span { display: block; margin-top: 3px; font-size: 11.5px; color: var(--mute); font-family: var(--mono); }
.pl-amt { grid-column: 3; grid-row: 1; padding: 8px 10px 0; font-size: 14px; text-align: right; white-space: nowrap; color: var(--jade); font-weight: 700; }
.pl-ctrl { grid-column: 3; grid-row: 2; display: flex; align-items: center; gap: 4px; padding: 4px 10px 8px; justify-self: end; }
.pl-btn {
  width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center;
  background: var(--card); border: 1px solid var(--line); color: var(--ink-2);
}
.pl-btn.jade { background: var(--jade); border-color: var(--jade); color: #fff; }
.pl-qty {
  width: 40px; height: 28px; text-align: center; font-size: 13px; font-family: var(--mono);
  border-radius: 8px; border: 1px solid var(--line); background: var(--paper); color: var(--ink); outline: none;
}
/* 窄屏（手机）收一点图宽，保证金額和加减按钮都不被挤掉 */
@media (max-width: 420px) {
  .pay-line :deep(.thumb) { width: 92px !important; height: 69px !important; }
  .pl-main { padding: 7px 6px 7px 9px; }
  .pl-ctrl { padding: 3px 9px 7px; }
}
.pay-total {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 2px; margin-top: 6px; border-bottom: 1px dashed var(--line);
}
.pay-total span { font-size: 13px; color: var(--ink-2); }
/* 说明类小字：一句话 + 末尾「?」，不再整段铺在页面上 */
.hint-line { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--mute); line-height: 1.6; }
.hint-line > span { flex: 1; min-width: 0; }
.hint-line b { color: var(--ink-2); }
.hint-line .money-b { color: var(--jade); font-family: var(--mono); font-weight: 700; }
.pay-label { display: inline-flex; align-items: center; gap: 5px; }
.pay-total b { font-size: 22px; color: var(--jade); }
.pay-input { width: 132px; padding: 6px 9px; border-radius: 9px; border: 1px solid var(--line); background: var(--card); font-size: 18px; }
.sell-foot {
  border-top: 1px solid var(--line);
  padding: 10px 16px calc(12px + env(safe-area-inset-bottom));
  background: var(--card);
  display: flex; align-items: center; gap: 12px;
}
.foot-sum { flex: 1; min-width: 0; }
.foot-sum b { display: block; font-size: 19px; }
.foot-sum span { display: block; font-size: 11px; color: var(--mute); }
.foot-btns { display: flex; gap: 8px; }
.pay-methods {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 12px 0 4px;
}
.pay-methods button {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  padding: 11px 0; border-radius: 11px; font-size: 13.5px; font-weight: 600;
  background: var(--card); border: 1px solid var(--line); color: var(--ink-2);
}
.pay-methods button[data-on='true'] {
  background: var(--jade); border-color: var(--jade); color: #fff;
}
.qr-icon-btn {
  padding: 11px 8px !important; flex: 0 0 auto !important;
  background: var(--jade-soft) !important; border-color: var(--jade-line) !important; color: var(--jade) !important;
}
.qr-icon-btn:active { transform: scale(.95); }
.change-row {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 12px; margin-top: 8px; border-radius: 10px;
  background: var(--jade-soft); color: var(--jade); font-weight: 600;
}
.change-row[data-ok='false'] { background: var(--clay-soft); color: var(--clay); }
.change-row b { font-size: 20px; }
.qr-hint {
  display: flex; align-items: center; gap: 6px; margin-top: 10px; padding: 10px 12px;
  border-radius: 10px; background: var(--jade-soft); color: var(--jade); font-size: 12.5px;
}
.qr-full-screen { height: 100%; display: flex; flex-direction: column; padding: 20px 20px calc(24px + env(safe-area-inset-bottom)); background: hsl(var(--hsl-body)); }
.qr-full-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; }
.qr-full-head b { font-size: 18px; }
.qr-face {
  flex: 1; min-height: 0; width: 100%;
  display: flex; flex-direction: column; align-items: center;
  transition: transform .22s ease;
  transform-origin: center center;
}
.qr-amount { text-align: center; font-size: 14px; color: var(--mute); margin-bottom: 20px; }
.qr-amount b { display: block; font-size: 36px; color: var(--ink); margin-top: 4px; }
.qr-img-wrap { flex: 1; display: grid; place-items: center; }
.qr-img {
  width: min(320px, 85vw); aspect-ratio: 1; object-fit: contain;
  border-radius: 18px; border: 1px solid var(--line);
  transition: transform .3s ease;
}

/* 折扣格子：自动换行，手机上不用横向滑动就能点到 8 折、8.5 折这些常用档 */
.disc-wrap { display: flex; flex-wrap: wrap; gap: 7px; }
.disc-wrap .chip.disc { min-width: 52px; justify-content: center; }
/* 抹零：整行按钮，左边解释清楚"让了多少钱"，右边一个动作词 */
.round-row {
  width: 100%; margin-top: 9px; padding: 10px 12px;
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  border-radius: 12px; border: 1px dashed var(--line); background: var(--card);
  text-align: left;
}
.round-row .rr-l { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.round-row .rr-l b { font-size: 13px; color: var(--ink); font-weight: 600; }
.round-row .rr-l small { font-size: 11px; color: var(--mute); }
.round-row em { font-style: normal; font-size: 12px; color: var(--mute); flex: 0 0 auto; }
.round-row[data-on='true'] { border-style: solid; border-color: var(--jade); background: color-mix(in srgb, var(--jade) 8%, var(--card)); }
.round-row[data-on='true'] em { color: var(--jade); font-weight: 600; }

/* 结算备注：一行输入框，跟支付方式同宽，不抢应收的注意力 */
.sale-remark {
  width: 100%; margin-top: 9px; padding: 9px 12px; border-radius: 10px;
  border: 1px solid var(--line); background: var(--paper-2);
  font-size: 13px; color: var(--ink);
}
.sale-remark::placeholder { color: var(--mute); }

/* 记账中的轻遮罩：只罩结算面板，不拦语音与关闭，几百毫秒就消失 */
.pay-mask {
  position: fixed; inset: 0; z-index: 1100;
  display: flex; align-items: center; justify-content: center;
  background: rgba(255, 255, 255, .74);
}
html[data-theme='dark'] .pay-mask { background: rgba(20, 22, 20, .7); }
.pay-mask-card {
  display: flex; flex-direction: column; gap: 4px; align-items: center;
  padding: 14px 22px; border-radius: 14px; background: var(--card);
  box-shadow: 0 10px 30px rgba(0, 0, 0, .16);
  font-size: 14px; font-weight: 600; color: var(--ink);
}
.pay-mask-card span { font-size: 11.5px; font-weight: 400; color: var(--mute); }
</style>
