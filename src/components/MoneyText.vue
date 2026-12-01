<script setup>
/**
 * 通用「大金额」组件
 * --------------------------------------------------------------------------
 * 手机上很多地方要把金额塞进窄格子/卡片角落，几万以上只能写成「万 / 亿」，
 * 完整金额就看不到了。这个组件把这件事统一收口：
 *   · 平时显示紧凑写法（不足一万仍是 ¥1,234.56，和原来一样）
 *   · 一旦被压缩（≥ 1 万），文字下面加一条虚线，点一下弹层给出完整金额（带千分位）
 * 只做展示，不掺业务计算，任何页面都能直接用：
 *   <MoneyText :value="x.ov.value" label="仓库货值" />
 */
import { computed } from 'vue'
import { money2, moneyFit } from '../core/units'
import { showNumbers } from '../core/numberSheet'

const props = defineProps({
  value: { type: Number, default: 0 },
  /** 弹层标题用，例如「仓库货值」「卖得最好·本周」 */
  label: { type: String, default: '金额' },
  /** 弹层里补充一句话（口径说明） */
  hint: { type: String, default: '' }
})

const text = computed(() => moneyFit(props.value))
/* 只有真被压缩成「万」时才给可点的视觉提示，避免页面上处处是虚线 */
const compacted = computed(() => Math.abs(props.value) >= 1e4)

function open () {
  showNumbers(props.label, [
    { label: '完整金额', value: '¥' + money2(props.value), hint: props.hint }
  ])
}
</script>

<template>
  <span
    class="money-text"
    style="display: inline"
    :class="{ compacted }"
    :title="'¥' + money2(value)"
    @click.stop="open"
  >{{ text }}</span>
</template>

<style scoped>
.money-text {
  display: inline; padding: 0; margin: 0; border: 0; background: none;
  font: inherit; color: inherit; letter-spacing: inherit;
  cursor: default;
}
.money-text.compacted {
  cursor: pointer;
  border-bottom: 1px dashed color-mix(in srgb, currentColor 45%, transparent);
  line-height: 1.25;
}
</style>
