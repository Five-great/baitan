<script setup>
/**
 * 品牌 Loading：83 Logo 呼吸 + 三圈错峰扩散波。
 * 不再用"转圈 + 小 logo"的通用 spinner：大 logo 本身在呼吸，用户一眼知道是 App 在忙。
 * 白色托盘保证 logo 在深色/主题色遮罩上都看得清。
 *
 * 节奏：一轮 1.2s（原来 1.9s 太慢，短任务只看得到"亮一下"），三圈错峰 0.4s，
 * 上传一张图这种 1~2 秒的活也能看到完整的扩散；长任务节奏稳定，不会越看越急。
 */
import BrandMark from './BrandMark.vue'
defineProps({ size: { type: Number, default: 58 } })
</script>

<template>
  <span class="brand-loading" :style="{ width: size + 'px', height: size + 'px' }">
    <span class="bl-wave w1" aria-hidden="true" />
    <span class="bl-wave w2" aria-hidden="true" />
    <span class="bl-wave w3" aria-hidden="true" />
    <span class="bl-mark"><BrandMark :size="Math.round(size * 0.68)" /></span>
  </span>
</template>

<style scoped>
.brand-loading { position: relative; display: inline-grid; place-items: center; flex: 0 0 auto; }
.bl-wave {
  position: absolute; inset: 8%; border-radius: 50%;
  border: 2px solid var(--jade, #03C7B7);
  opacity: 0; transform-origin: 50% 50%;
  will-change: transform, opacity;
  animation: bl-pulse 1.2s cubic-bezier(.22, .68, .36, 1) infinite;
}
.bl-wave.w1 { animation-delay: 0s; }
.bl-wave.w2 { animation-delay: .4s; border-width: 1.5px; }
.bl-wave.w3 { animation-delay: .8s; border-width: 1px; }
.bl-mark {
  position: relative; z-index: 1; display: grid; place-items: center;
  width: 74%; height: 74%; border-radius: 50%; background: #fff;
  box-shadow: 0 3px 12px rgba(4, 74, 70, .14), 0 0 0 1px rgba(0, 0, 0, .04);
  will-change: transform;
  animation: bl-breathe 1.2s ease-in-out infinite;
}
@keyframes bl-pulse {
  0% { transform: scale(.72); opacity: .34; }
  55% { opacity: .16; }
  100% { transform: scale(1.5); opacity: 0; }
}
@keyframes bl-breathe {
  0%, 100% { transform: scale(.97); }
  50% { transform: scale(1.03); }
}
@media (prefers-reduced-motion: reduce) {
  .bl-wave { animation: none; opacity: .14; }
  .bl-mark { animation: none; }
}
</style>
