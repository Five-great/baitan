<script setup>
/**
 * 「数字看全」弹层：把被压成「万 / 亿」的金额还原成分位完整显示。
 * 只在用户主动点数字时出现，平时不占地方。
 */
import { numberSheet, hideNumbers } from '../core/numberSheet'
import AppIcon from './AppIcon.vue'
</script>

<template>
  <div v-if="numberSheet.show" class="peek-mask ns-mask" @click.self="hideNumbers()">
    <div class="ns-card">
      <header class="ns-head">
        <b>{{ numberSheet.title }}</b>
        <button class="icon-btn" aria-label="关闭" @click="hideNumbers()">
          <AppIcon name="close" :size="18" />
        </button>
      </header>
      <div class="ns-body">
        <div v-for="(r, i) in numberSheet.rows" :key="i" class="ns-row">
          <span>{{ r.label }}</span>
          <div class="ns-val">
            <b>{{ r.value }}</b>
            <em v-if="r.hint">{{ r.hint }}</em>
          </div>
        </div>
      </div>
      <div class="ns-tip">完整金额带千分位；格子里的「万 / 亿」只是为了放得下。</div>
    </div>
  </div>
</template>

<style scoped>
.ns-mask { align-items: flex-end; }
.ns-card {
  width: 100%; max-width: 560px; margin: 0 auto;
  background: var(--card); color: var(--ink);
  border-radius: 16px 16px 0 0;
  padding-bottom: calc(12px + env(safe-area-inset-bottom, 0px));
  box-shadow: 0 -10px 30px rgba(0, 0, 0, .18);
}
.ns-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 16px 10px; border-bottom: 1px solid var(--line);
}
.ns-body { padding: 6px 16px 4px; }
.ns-row {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
  padding: 10px 0; border-bottom: 1px solid var(--line);
  font-size: 13px;
}
.ns-row:last-child { border-bottom: 0; }
.ns-row span { color: var(--mute); flex: 0 0 auto; }
.ns-val { text-align: right; min-width: 0; }
.ns-val b { font-size: 15px; font-variant-numeric: tabular-nums; word-break: break-all; }
.ns-val em { display: block; margin-top: 2px; font-style: normal; font-size: 11.5px; color: var(--mute); }
.ns-tip { padding: 6px 16px 0; font-size: 11.5px; color: var(--mute); }
</style>
