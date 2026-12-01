/**
 * 导航：跨页面跳转用一个极小的响应式对象，不引路由库
 * 摆摊这种单机小应用，hash 路由 + 一个 view 变量就够，
 * 少一个依赖就少一份打包体积和出错面。
 */
import { reactive } from 'vue'

export const nav = reactive({
  view: 'home',
  /* 【跳转】-别的页面要"直接打开某一单/某一条仓库流水"时，把目标 id 放这儿，
     目标页面挂个 watch 消费掉（商品页/仓库页都在自己的组件里，免得为了跳转去引路由） */
  pendingOrderId: '',
  pendingWarehouseId: '',
  pendingOpId: '',
  /* 【批量录入】-从 bulk 工具用地址栏跳回来时，商品页挂载后自动打开导入弹层 */
  pendingImport: false,
  /* 全局遮罩文案：数据量大时按钮要几十毫秒到几秒，先用带 logo 的遮罩顶住，避免用户狂点 */
  busy: ''
})

const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))

/** 包一段重操作：先亮遮罩并让它真的画出来，再执行，结束后再撤
 *  opts.immediate：日志跳订单/打开日志这类"点了要有反应"的动作立刻亮遮罩，
 *                  并至少停 min 毫秒，避免一闪而过；普通后台计算仍默认 300ms 后亮。 */
export async function withBusy (text, fn, opts = {}) {
  if (nav.busy) return fn()
  const immediate = !!opts.immediate
  const minShow = Number(opts.min) || 300
  const t0 = Date.now()
  let shown = immediate
  let timer = null
  if (immediate) {
    nav.busy = text || '处理中…'
    await frame()
  } else {
    /* 【体验】-300ms 内就完成的操作用户根本感觉不到等待，这时再弹遮罩只会闪一下。
       先挂个计时器，真超过 300ms 才亮；提前完成就直接取消，连 DOM 都不出现。 */
    timer = setTimeout(() => { shown = true; nav.busy = text || '处理中…' }, 300)
  }
  try {
    return await fn()
  } finally {
    if (timer) clearTimeout(timer)
    if (shown) {
      const left = immediate ? Math.max(0, minShow - (Date.now() - t0)) : 0
      if (left) await new Promise(r => setTimeout(r, left))
      await frame()
      nav.busy = ''
    } else {
      nav.busy = ''
    }
  }
}
export function go (view) {
  nav.view = view
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

/** 打开某一单：首页今天的单、日志映射都用它 */
export function goOrder (orderId) {
  if (!orderId) return
  nav.pendingOrderId = orderId
  go('orders')
}

/** 打开仓库：带 opId 就直接停在某条流水上，否则只打开这个仓
 *  仓库页要算货值/流水，数据多时会有停顿，这里立即亮品牌遮罩，别让用户以为点空了 */
export function goWarehouses () {
  return withBusy('正在打开仓库…', async () => { go('warehouses') }, { immediate: true, min: 320 })
}
export function goWarehouse (warehouseId, opId) {
  return withBusy('正在定位仓库…', async () => {
    nav.pendingWarehouseId = warehouseId || ''
    nav.pendingOpId = opId || ''
    go('warehouses')
  }, { immediate: true, min: 320 })
}
