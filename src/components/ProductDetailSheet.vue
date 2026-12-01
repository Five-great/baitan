<script setup>
/**
 * 商品详情：点商品卡片进来，先看完整图片、价格、库存和介绍。
 * 列表卡片不再塞介绍，详情里给足空间；店主可以从这里继续进编辑。
 * 图片按 4:3 容器 + object-fit: contain 展示，不裁切、不拉变形。
 */
import { computed } from 'vue'
import { Popup, Button } from '@varlet/ui'
import AppIcon from './AppIcon.vue'
import ProductThumb from './ProductThumb.vue'
import { activeStore, products, categories, allow, showCost, isAgent, storeStockOf, totalStockOf } from '../store/app'
import { money2, fmtQty } from '../core/units'

const props = defineProps({
  show: Boolean,
  productId: { type: String, default: '' }
})
const emit = defineEmits(['update:show', 'edit'])

const show = computed({
  get: () => props.show,
  set: v => emit('update:show', v)
})
const p = computed(() => products.value.find(x => x.id === props.productId) || null)
const catName = computed(() => {
  if (!p.value) return '未分类'
  const c = (categories.value || []).find(x => x.id === p.value.cat)
  return c ? c.name : '未分类'
})
const storeQty = computed(() => p.value ? storeStockOf(p.value.id) : 0)
const totalQty = computed(() => p.value ? totalStockOf(p.value.id) : 0)
const canEdit = computed(() => !isAgent.value && allow('product:write'))
/* 参考毛利只在店主且开启了成本显示时出现，代理端不暴露成本 */
const unitProfit = computed(() => {
  if (!p.value || isAgent.value || !showCost.value) return null
  const price = Number(p.value.price) || 0
  const cost = (Number(p.value.cost) || 0) + (Number(p.value.other) || 0)
  if (!cost) return null
  return price - cost
})
const parentName = computed(() => {
  if (!p.value || !p.value.splitFrom) return ''
  const parent = products.value.find(x => x.id === p.value.splitFrom)
  return parent ? parent.name : ''
})
</script>

<template>
  <Popup v-model:show="show" position="bottom" :style="{ background: 'transparent' }" @update:show="v => emit('update:show', v)">
    <div v-if="p" class="sheet">
      <header class="sheet-head">
        <div>
          <b>商品详情</b>
          <div class="hint">{{ activeStore ? activeStore.name : '当前店铺' }} · {{ catName }}</div>
        </div>
        <button class="icon-btn" aria-label="关闭商品详情" @click="show = false"><AppIcon name="close" :size="18" /></button>
      </header>

      <div class="sheet-body">
        <!-- 图片保持原比例：容器只负责给底色和圆角，图片用 contain，不裁切不拉伸 -->
        <div class="pd-hero">
          <ProductThumb :product="p" :size="320" class="pd-hero-thumb" />
        </div>

        <div class="pd-name-row">
          <h2>{{ p.name }}</h2>
          <div class="pd-tags">
            <span v-if="p.lowStock && storeQty <= p.lowStock" class="pd-tag low">库存偏低</span>
            <span v-if="p.storeId && activeStore && p.storeId !== activeStore.id" class="pd-tag share">仓库共享</span>
          </div>
        </div>

        <div class="pd-price-row">
          <div class="pd-price">
            <small>售价</small>
            <b>{{ money2(p.price) }}</b><span>/{{ p.unit }}</span>
          </div>
          <span class="pd-price-note">按店内售价</span>
        </div>

        <div class="pd-grid">
          <div class="pd-cell"><span>店内库存</span><b>{{ fmtQty(storeQty, '') }}</b><em>{{ p.unit }}</em></div>
          <div class="pd-cell"><span>总库存</span><b>{{ fmtQty(totalQty, p.unit) }}</b><em>含挂载仓库</em></div>
          <div class="pd-cell"><span>分类</span><b>{{ catName }}</b><em>商品归类</em></div>
          <div class="pd-cell"><span>最低库存</span><b>{{ fmtQty(p.lowStock, p.unit) }}</b><em>低于会提醒补货</em></div>
        </div>

        <div class="pd-card">
          <div class="pd-sec-title"><b>商品介绍</b><span>列表里不占位置，详情里完整看</span></div>
          <p v-if="p.desc" class="pd-desc">{{ p.desc }}</p>
          <p v-else class="pd-desc pd-empty">还没有写介绍。编辑商品时可以补充口味、规格或使用场景。</p>
        </div>

        <div v-if="p.barcode || unitProfit !== null || parentName" class="pd-card pd-facts">
          <div v-if="p.barcode"><span>条形码</span><b>{{ p.barcode }}</b></div>
          <div v-if="unitProfit !== null"><span>单件参考毛利</span><b>{{ money2(unitProfit) }}</b></div>
          <div v-if="parentName"><span>分装来源</span><b>{{ parentName }}</b></div>
        </div>

        <div class="pd-actions">
          <Button v-if="canEdit" block type="primary" @click="emit('edit', p.id)">编辑这件商品</Button>
          <Button v-else block @click="show = false">关闭</Button>
        </div>
      </div>
    </div>
  </Popup>
</template>

<style scoped>
/* 和代理/共享弹窗同一套壳：底部上推、顶部圆角、标题 + 关闭按钮、内容区独立滚动 */
.sheet {
  position: relative; display: flex; flex-direction: column;
  width: 100%; max-width: 620px; height: 88dvh; margin: 0 auto;
  background: hsl(var(--hsl-body)); border-radius: 18px 18px 0 0; overflow: hidden;
}
.sheet-head { display: flex; align-items: flex-start; justify-content: space-between; padding: 16px 16px 8px; flex: 0 0 auto; }
.sheet-head b { font-size: 17px; }
.sheet-body { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 16px calc(18px + env(safe-area-inset-bottom)); -webkit-overflow-scrolling: touch; }

.pd-hero {
  width: 100%; height: clamp(190px, 30vh, 260px); border-radius: 16px; overflow: hidden;
  background: var(--paper-2); border: 1px solid var(--line);
  display: flex; align-items: center; justify-content: center;
}
.pd-hero-thumb { width: 100% !important; height: 100% !important; }
.pd-hero-thumb :deep(.thumb) { width: 100% !important; height: 100% !important; }
.pd-hero-thumb :deep(.thumb img) { object-fit: contain; background: var(--paper-2); }
.pd-hero-thumb :deep(.ph) { background: var(--jade-soft); color: var(--jade); }

.pd-name-row { display: flex; align-items: flex-start; gap: 8px; margin-top: 13px; }
.pd-name-row h2 { flex: 1; min-width: 0; margin: 0; font-size: 19px; line-height: 1.38; color: var(--ink); word-break: break-word; }
.pd-tags { display: flex; gap: 5px; flex-wrap: wrap; justify-content: flex-end; padding-top: 1px; }
.pd-tag { flex: 0 0 auto; padding: 3px 7px; border-radius: 7px; font-size: 10.5px; font-weight: 700; white-space: nowrap; }
.pd-tag.low { background: var(--clay-soft); color: var(--clay); }
.pd-tag.share { background: var(--amber-soft); color: var(--amber); }

.pd-price-row { display: flex; align-items: baseline; gap: 8px; margin-top: 10px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.pd-price { display: flex; align-items: baseline; gap: 4px; flex: 1; min-width: 0; }
.pd-price small { font-size: 11px; color: var(--mute); margin-right: 2px; }
.pd-price b { font-family: var(--mono); font-size: 28px; line-height: 1; color: var(--jade); letter-spacing: -.5px; }
.pd-price span { font-size: 11.5px; color: var(--mute); font-family: var(--mono); }
.pd-price-note { flex: 0 0 auto; font-size: 10.5px; color: var(--mute); }

.pd-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
.pd-cell { padding: 10px 11px; border-radius: 12px; background: var(--paper-2); display: flex; flex-direction: column; gap: 2px; }
.pd-cell span { font-size: 10.5px; color: var(--mute); }
.pd-cell b { font-size: 16px; line-height: 1.35; color: var(--ink); font-family: var(--mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pd-cell em { font-style: normal; font-size: 10px; color: var(--mute); }

.pd-card { margin-top: 12px; padding: 12px 13px; border-radius: 14px; background: var(--card); border: 1px solid var(--line); }
.pd-sec-title { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 7px; }
.pd-sec-title b { font-size: 13px; color: var(--ink); }
.pd-sec-title span { font-size: 10.5px; color: var(--mute); text-align: right; }
.pd-desc { margin: 0; font-size: 13px; line-height: 1.7; color: var(--ink-2); white-space: pre-wrap; word-break: break-word; }
.pd-empty { color: var(--mute) !important; font-size: 12px !important; }

.pd-facts { padding: 4px 13px; }
.pd-facts div { display: flex; justify-content: space-between; gap: 12px; padding: 9px 0; font-size: 12px; }
.pd-facts div + div { border-top: 1px solid var(--line); }
.pd-facts span { color: var(--mute); flex: 0 0 auto; }
.pd-facts b { font-weight: 600; color: var(--ink-2); font-family: var(--mono); text-align: right; word-break: break-all; }

.pd-actions { display: grid; gap: 8px; margin-top: 14px; }
</style>
