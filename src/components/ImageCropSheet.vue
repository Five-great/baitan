<script setup>
/**
 * 商品图裁剪：固定 4:3，拖动 + 缩放，导出 600×450 JPEG。
 * 只在“选择本地图片”后打开，避免远程图床图片跨域污染 canvas。
 */
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  show: Boolean,
  src: { type: String, default: '' },
  aspect: { type: Number, default: 4 / 3 }
})
const emit = defineEmits(['update:show', 'confirm'])

const boxEl = ref(null)
const imgEl = ref(null)
const boxW = ref(320)
const boxH = ref(240)
const natW = ref(1)
const natH = ref(1)
const zoom = ref(1)
const offX = ref(0)
const offY = ref(0)
const ready = ref(false)
const busy = ref(false)
const error = ref('')
let drag = null

const baseScale = computed(() => Math.max(boxW.value / natW.value, boxH.value / natH.value))
const dispW = computed(() => Math.max(1, natW.value * baseScale.value * zoom.value))
const dispH = computed(() => Math.max(1, natH.value * baseScale.value * zoom.value))
const imgStyle = computed(() => ({
  width: dispW.value + 'px',
  height: dispH.value + 'px',
  left: 'calc(50% + ' + offX.value + 'px)',
  top: 'calc(50% + ' + offY.value + 'px)',
  transform: 'translate(-50%, -50%)'
}))

function measure () {
  const el = boxEl.value
  if (!el) return
  if (el.clientWidth > 0) boxW.value = el.clientWidth
  if (el.clientHeight > 0) boxH.value = el.clientHeight
  clampOffsets()
}

function clampOffsets () {
  const maxX = Math.max(0, (dispW.value - boxW.value) / 2)
  const maxY = Math.max(0, (dispH.value - boxH.value) / 2)
  offX.value = Math.min(maxX, Math.max(-maxX, offX.value))
  offY.value = Math.min(maxY, Math.max(-maxY, offY.value))
}

function resetView () {
  zoom.value = 1
  offX.value = 0
  offY.value = 0
  nextTick(clampOffsets)
}

function onImgLoad (e) {
  natW.value = e.target.naturalWidth || 1
  natH.value = e.target.naturalHeight || 1
  ready.value = true
  nextTick(() => { measure(); resetView() })
}

function onImgError () {
  ready.value = false
  error.value = '这张图读不出来，换一张试试'
}

function onPointerDown (e) {
  if (!ready.value || busy.value) return
  drag = { x: e.clientX, y: e.clientY, ox: offX.value, oy: offY.value }
  if (e.currentTarget && e.currentTarget.setPointerCapture) {
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch (_) {}
  }
}

function onPointerMove (e) {
  if (!drag) return
  offX.value = drag.ox + (e.clientX - drag.x)
  offY.value = drag.oy + (e.clientY - drag.y)
  clampOffsets()
}

function onPointerUp () { drag = null }

function onWheel (e) {
  if (!ready.value || busy.value) return
  zoom.value = Math.min(3, Math.max(1, zoom.value + (e.deltaY > 0 ? -0.08 : 0.08)))
  clampOffsets()
}

function canvasBlob (canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(b => b ? resolve(b) : reject(new Error('blob-failed')), 'image/jpeg', 0.84)
  })
}

async function confirm () {
  if (!ready.value || busy.value || !imgEl.value) return
  busy.value = true
  error.value = ''
  try {
    const outW = 600
    const outH = Math.round(outW / props.aspect)
    const cv = document.createElement('canvas')
    cv.width = outW
    cv.height = outH
    const scale = dispW.value / natW.value
    const sx = (dispW.value / 2 - boxW.value / 2 - offX.value) / scale
    const sy = (dispH.value / 2 - boxH.value / 2 - offY.value) / scale
    const sw = boxW.value / scale
    const sh = boxH.value / scale
    cv.getContext('2d').drawImage(imgEl.value, sx, sy, sw, sh, 0, 0, outW, outH)
    const blob = await canvasBlob(cv)
    const dataUrl = cv.toDataURL('image/jpeg', 0.84)
    emit('confirm', { blob, dataUrl, width: outW, height: outH })
    emit('update:show', false)
  } catch (e) {
    error.value = '裁剪失败，换一张本地图片试试'
  } finally {
    busy.value = false
  }
}

function close () {
  if (busy.value) return
  emit('update:show', false)
}

watch([() => props.show, () => props.src], async ([show]) => {
  if (!show) { drag = null; return }
  zoom.value = 1
  offX.value = 0
  offY.value = 0
  ready.value = false
  busy.value = false
  error.value = ''
  await nextTick()
  measure()
  setTimeout(measure, 80)
})
</script>

<template>
  <var-popup :show="show" position="bottom" :close-on-click-overlay="!busy" @update:show="v => emit('update:show', v)">
    <div class="crop-sheet">
      <header class="crop-head">
        <b>裁剪商品图</b>
        <button class="icon-btn" aria-label="关闭" :disabled="busy" @click="close"><AppIcon name="close" :size="18" /></button>
      </header>
      <p class="crop-hint">拖动图片调整位置，滑块缩放。商品图统一按 4:3 保存，避免列表里比例不一致。</p>

      <div class="crop-stage">
        <div
          ref="boxEl"
          class="crop-box"
          :style="{ aspectRatio: String(aspect), '--crop-aspect': String(aspect) }"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
          @wheel.prevent="onWheel"
          @dblclick="resetView"
        >
          <img ref="imgEl" v-if="src" :src="src" alt="待裁剪图片" :style="imgStyle" draggable="false"
               @load="onImgLoad" @error="onImgError" />
          <div class="crop-grid" aria-hidden="true"></div>
          <div v-if="!ready && !error" class="crop-loading">图片加载中…</div>
          <div v-if="error" class="crop-error">{{ error }}</div>
        </div>
      </div>

      <div class="crop-controls">
        <span class="crop-zoom-label">缩放</span>
        <input v-model.number="zoom" class="crop-range" type="range" min="1" max="3" step="0.01"
               :disabled="!ready || busy" @input="clampOffsets" />
        <button class="chip" :disabled="!ready || busy" @click="resetView">重置</button>
      </div>
      <div class="crop-actions">
        <button class="crop-btn ghost" :disabled="busy" @click="close">取消</button>
        <button class="crop-btn primary" :disabled="!ready || busy" @click="confirm">
          {{ busy ? '正在生成…' : '裁剪并使用' }}
        </button>
      </div>
    </div>
  </var-popup>
</template>

<style scoped>
.crop-sheet {
  width: min(100%, 560px); margin: 0 auto;
  background: hsl(var(--hsl-body));
  border-radius: 18px 18px 0 0;
  padding: 16px 16px calc(16px + env(safe-area-inset-bottom));
}
.crop-head { display: flex; align-items: center; justify-content: space-between; }
.crop-head b { font-size: 17px; color: var(--ink); }
.crop-hint { margin: 8px 0 12px; font-size: 11.5px; line-height: 1.6; color: var(--mute); }
.crop-stage { background: var(--paper-2); border-radius: 14px; padding: 10px; }
.crop-box {
  position: relative; width: min(100%, calc(52dvh * var(--crop-aspect))); max-height: 52dvh; margin: 0 auto;
  overflow: hidden; border-radius: 10px; background: var(--jade-soft);
  touch-action: none; cursor: grab; user-select: none;
}
.crop-box:active { cursor: grabbing; }
.crop-box img { position: absolute; max-width: none; pointer-events: none; }
.crop-grid {
  position: absolute; inset: 0; pointer-events: none;
  background-image:
    linear-gradient(to right, transparent calc(33.33% - 1px), rgba(255,255,255,.55) 33.33%, transparent calc(33.33% + 1px)),
    linear-gradient(to right, transparent calc(66.66% - 1px), rgba(255,255,255,.55) 66.66%, transparent calc(66.66% + 1px)),
    linear-gradient(to bottom, transparent calc(33.33% - 1px), rgba(255,255,255,.55) 33.33%, transparent calc(33.33% + 1px)),
    linear-gradient(to bottom, transparent calc(66.66% - 1px), rgba(255,255,255,.55) 66.66%, transparent calc(66.66% + 1px));
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.25);
}
.crop-loading, .crop-error {
  position: absolute; inset: 0; display: grid; place-items: center;
  font-size: 12px; color: var(--mute); background: color-mix(in srgb, var(--paper-2) 75%, transparent);
}
.crop-error { color: var(--clay); }
.crop-controls { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
.crop-zoom-label { font-size: 12px; color: var(--mute); flex: none; }
.crop-range { flex: 1; accent-color: var(--jade); }
.crop-actions { display: flex; gap: 10px; margin-top: 14px; }
.crop-btn {
  flex: 1; height: 42px; border-radius: 11px; border: 1px solid var(--line);
  font-size: 14px; font-weight: 600; background: var(--card); color: var(--ink);
}
.crop-btn.primary { background: var(--jade); border-color: var(--jade); color: #fff; }
.crop-btn:disabled { opacity: .55; }
</style>
