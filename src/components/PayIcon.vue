<script setup>
/**
 * 收款方式图标：用各渠道一眼能认出来的品牌标记，收银台和统计页共用。
 * - 微信：官方「绿色对话气泡 + 白色对勾」矢量图，小尺寸也清晰（不再用 95px 位图拉伸）
 * - 支付宝：官方蓝底 + 白色「支」
 * - 现金：琥珀底 + 白色纸币
 * - 其他：灰底 + 银行卡
 * 不引外部图片，离线、单文件部署都不会裂图。
 */
import alipayLogo from '../assets/pay/alipay.png'

const props = defineProps({
  name: { type: String, default: 'other' },
  size: { type: Number, default: 24 }
})

const LABEL = { wechat: '微信支付', alipay: '支付宝', cash: '现金', other: '其他' }
</script>

<template>
  <span
    class="pay-icon"
    :class="'pm-' + (LABEL[name] ? name : 'other')"
    :style="{ width: size + 'px', height: size + 'px', borderRadius: Math.max(5, Math.round(size * 0.22)) + 'px' }"
    :aria-label="LABEL[name] || '其他'"
  >
    <!-- 微信支付：官方绿色对话气泡 + 白色对勾。用内联 SVG，避免位图在 20/24px 下糊边。 -->
    <svg v-if="name === 'wechat'" :width="size" :height="size" viewBox="0 0 1024 1024" fill="none" aria-hidden="true">
      <path fill="#07C160" d="M512 84C306 84 140 230 140 410c0 108 54 202 138 258L252 800l140-40c38 10 78 16 120 16 206 0 372-146 372-326S718 84 512 84Z"/>
      <path d="M300 470l120 125 300-285" stroke="#fff" stroke-width="88" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
    <!-- 支付宝：使用官方蓝底「支」字 Logo（本地打包，离线不裂图） -->
    <img v-else-if="name === 'alipay'" :src="alipayLogo" class="official-logo" alt="" aria-hidden="true" />
    <!-- 现金：纸币轮廓 + 中间的 ¥ -->
    <svg v-else-if="name === 'cash'" :width="size * 0.82" :height="size * 0.82" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <!-- 纸币：外框 + 细内框 + 中间 ¥ + 两侧防伪线 -->
      <rect x="2.6" y="5.4" width="18.8" height="13.2" rx="2.2"/>
      <rect x="4.6" y="7.4" width="14.8" height="9.2" rx="1.1" opacity=".55"/>
      <path d="M7.1 9.2v5.6M16.9 9.2v5.6" opacity=".7"/>
      <path d="M10.3 9h3.4M10.3 11h3.4M12 9v6M9.8 15h4.4"/>
    </svg>
    <!-- 其他：银行卡 -->
    <svg v-else :width="size * 0.8" :height="size * 0.8" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="2.8" y="5.6" width="18.4" height="12.8" rx="2"/>
      <path d="M2.8 9.6h18.4M6.2 14.6h4M14 14.6h3.6"/>
    </svg>
  </span>
</template>

<style scoped>
.pay-icon {
  flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center;
  line-height: 1; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .16);
}
.pm-wechat { background: transparent; overflow: visible; box-shadow: none; }
.pm-wechat svg { display: block; width: 100%; height: 100%; }
.pm-alipay { background: #1677FF; overflow: hidden; }
.pm-cash { background: #C98A1E; }
.pm-other { background: #6B7280; }
.official-logo { width: 100%; height: 100%; object-fit: contain; display: block; }
</style>
