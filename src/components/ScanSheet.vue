<script setup>
/**
 * 扫码面板：摄像头识别 + 手输兜底
 * 只负责「拿到一个条码」，拿到后 emit('scan', code)，具体干什么由调用方决定
 * （首页拿去开单，商品编辑拿去填条形码）。
 */
import { computed, nextTick, ref, watch } from 'vue'
import { Popup } from '@varlet/ui'
import AppIcon from './AppIcon.vue'
import ProductThumb from './ProductThumb.vue'
import { useScanner, cleanScan, barcodeMatch } from '../core/scanner'
import { products } from '../store/app'
import { money } from '../core/units'

const props = defineProps({
  show: Boolean,
  title: { type: String, default: '扫码识别' },
  subtitle: { type: String, default: '对准商品条形码，扫到自动停' },
  /* 开单时连续扫：扫到不关面板，加进单后自动继续取景扫下一件 */
  continuous: { type: Boolean, default: false },
  /* 扫到后不直接交出去，先显示识别到的商品让店员二次确认；商品填条码时不需要确认 */
  confirm: { type: Boolean, default: false }
})
const emit = defineEmits(['update:show', 'scan'])

const manual = ref('')
const last = ref('')
const snapBusy = ref(false)
const snapHint = ref('')
/* pending：待确认的条码；pendingProduct：按条码在商品库里找到的那款商品 */
const pending = ref('')
const pendingProduct = computed(() => {
  if (!pending.value) return null
  return products.value.find(p => barcodeMatch(p.barcode, pending.value)) || null
})
const { video, active, ready, error, engine, start, stop, captureDecode, torchAvailable, torchOn, toggleTorch } = useScanner()

function close () { emit('update:show', false) }

async function begin () {
  manual.value = ''
  last.value = ''
  pending.value = ''
  await nextTick()
  /* continuous 必须传进去：不传的话 scanner 扫到就 stop，表现就是"扫一次摄像头黑了" */
  await start(code => handle(code), { continuous: props.continuous })
}

function handle (raw) {
  const v = cleanScan(raw)
  if (!v) return
  /* 二次确认：先把条码和匹配到的商品亮出来，停住镜头，等人点「确认加入」。
     这一步专门防「扫到相近条码 / 包装上的别的码」直接把错货加进购物车。 */
  if (props.confirm) {
    pending.value = v
    last.value = ''
    stop()
    return
  }
  if (!props.continuous) {
    close()
    emit('scan', v)
    return
  }
  /* 连续模式：镜头不关，直接扫下一件；同一张码由 scanner 做 1.5 秒去重，
     所以不会出现"一码连加三次"，也不用每件都点一次按钮。 */
  last.value = v
  emit('scan', v)
}

/** 确认加入：只有商品库真的匹配到条码才允许，避免把未知码硬塞进订单 */
function confirmPending () {
  if (!pendingProduct.value) return
  const v = pending.value
  pending.value = ''
  last.value = v
  emit('scan', v)
  if (props.continuous) begin()
  else close()
}
function rescan () {
  pending.value = ''
  begin()
}
async function flipTorch () {
  const ok = await toggleTorch()
  if (!ok) snapHint.value = '当前设备没有开放闪光灯控制'
}

/** 拍一张静止帧精细识别：视频一直糊/一直没反应时用这个 */
async function snap () {
  snapBusy.value = true
  snapHint.value = ''
  try {
    const code = await captureDecode()
    if (code) { handle(code); return }
    snapHint.value = '这张没读到，把条码放在框里、离近一点，再点一次'
  } finally { snapBusy.value = false }
}

watch(() => props.show, v => {
  if (v) begin()
  else stop()
})
</script>

<template>
  <!-- lazy-render=false：弹层一打开 video 就在 DOM 里，摄像头流才能立刻挂上 -->
  <var-popup :show="show" :lazy-render="false" position="bottom" @update:show="v => emit('update:show', v)">
    <div class="sheet scan-sheet">
      <header class="sheet-head">
        <div>
          <b>{{ title }}</b>
          <div class="hint">{{ subtitle }}</div>
        </div>
        <button class="icon-btn" aria-label="关闭" @click="close"><AppIcon name="close" :size="18" /></button>
      </header>

      <div class="scan-stage">
        <video ref="video" class="scan-video" playsinline muted />
        <!-- 闪光灯：只有摄像头真的报告 torch 能力才出现，避免给一个点了没反应的假按钮 -->
        <button v-if="torchAvailable && !pending" class="scan-torch" :data-on="torchOn" aria-label="切换闪光灯" @click="flipTorch">
          <AppIcon name="flash" :size="17" />
          <span>{{ torchOn ? '关灯' : '开灯' }}</span>
        </button>
        <!-- 取景框：四角 + 一条扫描线，用户知道该把码放哪 -->
        <div class="scan-frame"><span class="scan-line" v-if="active" /></div>
        <div v-if="!ready && !last && !pending" class="scan-mask">
          <AppIcon name="search" :size="26" />
          <span>{{ error || '正在打开摄像头…' }}</span>
          <button v-if="error" class="btn retry" @click="begin">重试</button>
        </div>
      </div>

      <!-- 扫到条码先亮商品，二次确认后才真正加进本单 -->
      <div v-if="confirm && pending" class="scan-confirm">
        <div class="sc-prod">
          <ProductThumb v-if="pendingProduct" :product="pendingProduct" :size="54" />
          <div class="sc-txt">
            <b>{{ pendingProduct ? pendingProduct.name : '商品库里没有这个条码' }}</b>
            <span v-if="pendingProduct">条码 {{ pending }} · {{ money(pendingProduct.price) }} / {{ pendingProduct.unit }}</span>
            <span v-else>条码 {{ pending }} · 先到商品页补上条码，再扫一次</span>
          </div>
        </div>
        <div class="sc-acts">
          <button class="btn ghost" @click="rescan">重新扫</button>
          <button class="btn" :disabled="!pendingProduct" @click="confirmPending">确认加入</button>
        </div>
        <p v-if="!pendingProduct" class="hint" style="margin:4px 0 0;text-align:center">未知条码不会加入订单</p>
      </div>

      <div v-if="ready && !last && !pending" class="scan-snap">
        <button class="btn ghost" :disabled="snapBusy" @click="snap">
          {{ snapBusy ? '正在识别这张…' : '拍一下识别' }}
        </button>
        <span class="hint">{{ snapHint || '一直在转但没结果？对着条码拍一张再解' }}</span>
      </div>

      <p v-if="last && !pending" class="last-hit">已识别 {{ last }}<span v-if="continuous"> · 确认后已加入本单</span></p>
      <div v-if="continuous && last && !pending" class="scan-next">
        <p class="hint" style="text-align:center;margin:0 0 8px">镜头保持开启，直接对准下一件继续扫</p>
        <button class="btn" @click="handle(last)">同一款再记一件</button>
      </div>
      <p class="hint" style="text-align:center;margin:10px 0 0">
        <template v-if="last">镜头已就绪，继续对准下一件即可</template>
        <template v-else-if="ready">识别中（{{ engine === 'wasm' ? 'ZXing-WASM 高速识别' : (engine === 'zxing' ? 'ZXing 纯 JS 兜底' : '兼容识别') }}）· 把条码放进框里，光线不足时靠近一点</template>
        <template v-else-if="error">摄像头不可用也可以直接手输，不影响开单</template>
        <template v-else>正在准备摄像头…</template>
      </p>

      <div class="scan-manual" style="margin-bottom:6px">
        <input v-model="manual" class="inp" inputmode="numeric" placeholder="也可以手输 / 扫码枪输入条码"
               @keyup.enter="handle(manual)" />
        <button class="btn" @click="handle(manual)">确定</button>
      </div>
      <p class="hint" style="margin:8px 0 8px">
        支持 EAN-13 / EAN-8 / UPC / Code128 / Code39 / ITF / Codabar。二维码不当商品码，避免把包装网址扫进来。
      </p>
    </div>
  </var-popup>
</template>

<style scoped>
.scan-sheet { padding-bottom: 0; }
.scan-sheet .hint { padding: 0 16px; }
.scan-manual { padding-bottom: 6px; }
.scan-snap { padding: 10px 16px 0; display: flex; flex-direction: column; gap: 5px; align-items: center; }
.scan-snap .btn { min-height: 38px; padding: 0 22px; border-radius: 999px; border: 1px solid var(--jade-line); background: var(--card); color: var(--jade); font-size: 13px; }
.scan-snap .btn:disabled { opacity: .6; }
.scan-snap .hint { text-align: center; margin: 0; }
.scan-next { padding: 10px 16px 0; }
.scan-next .btn { width: 100%; min-height: 42px; }
.last-hit {
  margin: 8px 16px 0; padding: 7px 10px; border-radius: 9px;
  background: var(--jade-soft); color: var(--jade); font-size: 12.5px; text-align: center;
}
.scan-torch {
  position: absolute; right: 10px; top: 10px; z-index: 2;
  display: inline-flex; align-items: center; gap: 4px;
  padding: 6px 10px; border-radius: 999px;
  background: rgba(13, 21, 18, .58); color: #fff;
  border: 1px solid rgba(255, 255, 255, .25);
  font-size: 11px; backdrop-filter: blur(6px);
}
.scan-torch[data-on='true'] {
  background: var(--brand-yellow, #F6EF03); color: #1b250a;
  border-color: var(--brand-yellow, #F6EF03);
}
.scan-confirm { margin: 10px 16px 0; padding: 10px; border-radius: 12px; background: var(--card); border: 1px solid var(--line); }
.sc-prod { display: flex; align-items: center; gap: 10px; }
.sc-prod .sc-txt { flex: 1; min-width: 0; }
.sc-prod .sc-txt b { display: block; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sc-prod .sc-txt span { display: block; font-size: 11.5px; color: var(--mute); margin-top: 2px; }
.sc-acts { display: flex; gap: 8px; margin-top: 10px; }
.sc-acts .btn { flex: 1; min-height: 40px; }
.sc-acts .btn.ghost { background: var(--paper-2); color: var(--ink-2); }
.sc-acts .btn:disabled { opacity: .45; }
.scan-stage {
  position: relative; margin: 0 16px; border-radius: 14px; overflow: hidden;
  background: #0d1512; aspect-ratio: 4 / 3; max-height: 38vh;
}
.scan-video { width: 100%; height: 100%; object-fit: cover; display: block; }
.scan-frame {
  position: absolute; inset: 16% 12%; border-radius: 12px;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, .55) inset;
  pointer-events: none;
}
.scan-frame::before, .scan-frame::after {
  content: ''; position: absolute; width: 22px; height: 22px; border: 3px solid var(--brand-yellow, #F6EF03);
}
.scan-frame::before { left: -3px; top: -3px; border-right: 0; border-bottom: 0; border-radius: 10px 0 0 0; }
.scan-frame::after { right: -3px; bottom: -3px; border-left: 0; border-top: 0; border-radius: 0 0 10px 0; }
.scan-line {
  position: absolute; left: 8%; right: 8%; height: 2px; top: 50%;
  background: var(--brand-yellow, #F6EF03);
  box-shadow: 0 0 10px rgba(246, 239, 3, .7);
  animation: scanmove 1.8s ease-in-out infinite alternate;
}
@keyframes scanmove {
  from { transform: translateY(-34px); opacity: .55; }
  to { transform: translateY(34px); opacity: 1; }
}
.retry { margin-top: 4px; min-height: 32px; padding: 0 14px; }
.scan-mask {
  position: absolute; inset: 0; display: flex; flex-direction: column; gap: 8px;
  align-items: center; justify-content: center; padding: 18px;
  background: rgba(13, 21, 18, .78); color: #fff; font-size: 12.5px; text-align: center;
}
.scan-manual { display: flex; gap: 8px; padding: 12px 16px 0; align-items: center; }
.scan-manual .inp { flex: 1; min-width: 0; }
.scan-manual .btn { flex: 0 0 auto; min-height: 40px; padding: 0 18px; }
</style>
