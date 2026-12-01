<script setup>
/**
 * 图标：内联 SVG，一套线宽、一套圆角，不用图标字体、不用外部图片。
 * 注意：SVG 必须显式给 width/height —— 裸 svg 塞进 flex 行会被按 300×150 撑开，
 * 把整行文字挤成一字宽（这是很常见的坑）。
 */
const props = defineProps({
  name: { type: String, required: true },
  size: { type: [Number, String], default: 18 }
})

const PATHS = {
  cart: '<path d="M5 4h2.2l2 12h9.3l2-9H8.4"/><circle cx="10" cy="19.6" r="1.2"/><circle cx="17.6" cy="19.6" r="1.2"/>',
  box: '<path d="M4 8.4 12 4l8 4.4v7.2L12 20l-8-4.4z"/><path d="M4 8.4 12 12.8l8-4.4M12 12.8V20"/>',
  list: '<path d="M6 4h12v16H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M9 9.5v10M15 9.5v10"/>',
  chart: '<path d="M4 19h16"/><path d="M7 16V9M12 16V5M17 16v-4"/>',
  user: '<circle cx="12" cy="8.4" r="3.5"/><path d="M5 20c0-3.6 3.1-5.6 7-5.6s7 2 7 5.6"/>',
  layers: '<path d="m12 4 8 4-8 4-8-4z"/><path d="m4 12 8 4 8-4M4 16l8 4 8-4"/>',
  shop: '<path d="M4 9l1.6-4h12.8L20 9"/><path d="M5 9v10h14V9"/><path d="M9.5 19v-5h5v5"/>',
  plus: '<path d="M12 6v12M6 12h12"/>',
  minus: '<path d="M6 12h12"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  upload: '<path d="M12 18V8m0 0-3.5 3.5M12 8l3.5 3.5"/><path d="M5 4h14"/>',
  download: '<path d="M12 4v10m0 0-3.5-3.5M12 14l3.5-3.5"/><path d="M5 18h14"/>',
  link: '<path d="M10 14a4 4 0 0 1 0-5.7l3-3a4 4 0 0 1 5.7 5.7l-1.5 1.5"/><path d="M14 10a4 4 0 0 1 0 5.7l-3 3a4 4 0 0 1-5.7-5.7l1.5-1.5"/>',
  cloud: '<path d="M7.2 18.5h9.8a4.2 4.2 0 0 0 .8-8.3 6.4 6.4 0 0 0-12.3-1.5 4.6 4.6 0 0 0 1.7 9.8z"/><path d="M12 11v6m0 0-2.7-2.7M12 17l2.7-2.7"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.2"/>',
  check: '<path d="m5 13 5 5 9-11"/>',
  edit: '<path d="M4 20h4l10-10-4-4-10 10z"/><path d="M14 6l4 4"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V5h6v2M6 7l1 13h10l1-13"/>',
  split: '<path d="M4 6h6v6"/><path d="M20 18h-6v-6"/><path d="M10 12 4.5 6.5M14 12l5.5 5.5"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.6V12l3 2"/>',
  /* 日志/历史：逆时针回卷的箭头 + 时间指针，比单纯一个钟更像"记录" */
  history: '<path d="M3.6 12a8.4 8.4 0 1 0 2.7-6.1"/><path d="M3 4.4v4.6h4.6"/><path d="M12 8v4.2l3 1.8"/>',
  /* 操作日志：带项目符号的清单（比回卷箭头、单页纸更像「一条条记录」） */
  log: '<path d="M4.2 6.2h2M4.2 12h2M4.2 17.8h2"/><circle cx="4.2" cy="6.2" r="1.1"/><circle cx="4.2" cy="12" r="1.1"/><circle cx="4.2" cy="17.8" r="1.1"/><path d="M9 6.2h11M9 12h11M9 17.8h7.5"/>',
  /* 扫码：四角取景框 + 条码竖线 */
  redo: '<path d="M4 11a8 8 0 1 1 2.3 6"/><path d="M4 5v6h6"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
  down: '<path d="m6 10 6 6 6-6"/>',
  scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5A1.5 1.5 0 0 1 18.5 20H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M8 9v6M10.6 9v6M13.4 9v6M16 9v6"/>',
  sync: '<path d="M20 12a8 8 0 0 1-13.6 5.7"/><path d="M4 12a8 8 0 0 1 13.6-5.7"/><path d="M4 5v4h4M20 19v-4h-4"/>',
  theme: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16"/>',
  speaker: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  dots: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
  qrcode: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h.1"/>',
  /* 复制/再来一单：两张叠在一起的单据 */
  copy: '<rect x="8.5" y="8.5" width="10.5" height="10.5" rx="2"/><path d="M15.5 8.5V6.5A2 2 0 0 0 13.5 4.5h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  /* 闪光灯：一道闪电，开灯/关灯用同一个图标配合颜色状态 */
  flash: '<path d="M13 3 5.5 13H11l-1 8 7.5-10H13z"/>',
  /* 翻转：中间一条虚线轴 + 左右两个箭头，一眼看出是把收款码翻给对面 */
  flip: '<path d="M12 4v16" stroke-dasharray="3 3"/><path d="m8.5 7.5-4 3.5 4 3.5"/><path d="m15.5 7.5 4 3.5-4 3.5"/>',
  /* 收款方式：两个对话气泡（微信）、钱包（支付宝）、纸币（现金）、银行卡（其他） */
  wechat: '<path d="M3.2 5.6h9.8a2.8 2.8 0 0 1 2.8 2.8v2.3a2.8 2.8 0 0 1-2.8 2.8H9.2L6.4 15.5v-2H3.2A2.8 2.8 0 0 1 .4 10.7V8.4A2.8 2.8 0 0 1 3.2 5.6z"/><path d="M8.8 13.4v.8a2.4 2.4 0 0 0 2.4 2.4h2.3l2.2 1.6v-1.6h1.1a2.4 2.4 0 0 0 2.4-2.4v-2a2.4 2.4 0 0 0-2.4-2.4h-2.6"/>',
  alipay: '<rect x="3" y="6" width="18" height="13" rx="2.4"/><path d="M3 10h18M15.2 14.5h4"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6.4 9.2v5.6M17.6 9.2v5.6"/>',
  card: '<rect x="3" y="5.5" width="18" height="13" rx="2.4"/><path d="M3 9.5h18M6.5 15h4M14 15h3.5"/>',
  /* 反馈/联系作者：信封，点开直接拉起系统邮件 */
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4.2 7 7.8 5.9L19.8 7"/>',
  /* 打赏：一只礼盒，和「交流答疑群」的人像图标区分开 */
  gift: '<rect x="4" y="9.4" width="16" height="10.6" rx="1.8"/><path d="M4 13.6h16M12 9.4V20"/><path d="M12 9.4C9.6 9.4 7.6 8.6 7.6 7S9.1 4.2 10.4 5c1.2.7 1.6 2.3 1.6 4.4 0-2.1.4-3.7 1.6-4.4 1.3-.8 2.8.1 2.8 1.7s-2 2.7-4.4 2.7z"/>'
}
</script>

<template>
  <svg
    :width="size"
    :height="size"
    :style="{ width: size + 'px', height: size + 'px' }"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    v-html="PATHS[name] || ''"
  />
</template>
