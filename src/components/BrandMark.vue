<script setup>
/**
 * 83摊盈助手 · 品牌图形标
 * --------------------------------------------------------------------------
 * 图形来自定稿母版（83 字形 + 小推车双轮 + 黄绿色盈余折线），青绿 #03C7B7 / 盈余黄 #F6EF03。
 * 统一从这里引用，别再各处画一遍 —— 内外不一致就是这么来的。
 */
/* 母版是纯 SVG，直接用 ?raw 拿原文，再把两种品牌色换成 CSS 变量：
   · 青绿 → var(--jade)：跟随「主题色」（青绿/靛蓝/陶土/莓紫/岩灰）
   · 盈余黄 → var(--brand-yellow)，暗色下自动提亮
   这样 logo 是矢量、任何尺寸都清晰，而且和界面主题同一个色。 */
import markRaw from '../assets/brand-mark.svg?raw'

const SVG = markRaw
  .replace(/^\s*<\?xml[\s\S]*?\?>/,'')
  .replace(/width="512"\s+height="512"/, '')
  .replace(/#03C7B7/g, 'var(--jade)')
  .replace(/#F6EF03/g, 'var(--brand-yellow)')

defineProps({
  /** 图形边长（px），默认 28 */
  size: { type: Number, default: 28 },
  /** 是否连着显示「83摊盈助手」文字标 */
  word: { type: Boolean, default: false },
  /** 文字标下面的小字（slogan） */
  tagline: { type: String, default: '' }
})
</script>

<template>
  <span class="brand-mark" :class="{ 'with-word': word }" :style="{ color: 'var(--jade)' }">
    <span class="brand-img" :style="{ width: size + 'px', height: size + 'px' }" role="img" aria-label="83摊盈助手" v-html="SVG" />
    <span v-if="word" class="brand-text">
      <b>83摊盈助手</b>
      <span v-if="tagline">{{ tagline }}</span>
    </span>
  </span>
</template>

<style scoped>
.brand-mark { display: inline-flex; align-items: center; gap: 8px; }
.brand-img { display: block; flex: none; }
.brand-img :deep(svg) { width: 100%; height: 100%; display: block; }
.brand-text { display: flex; flex-direction: column; line-height: 1.25; min-width: 0; }
.brand-text b { font-size: 14.5px; font-weight: 700; letter-spacing: .2px; color: var(--ink); }
.brand-text span { font-size: 11px; color: var(--mute); white-space: nowrap; }
</style>
