<script setup>
/**
 * 分装（拆卷）面板：把整卷商品拆成小份
 * --------------------------------------------------------------------------
 * 为什么单独做一个面板：
 * 上一版把「拆卷」塞在仓库明细的输入框行里，一行里挤着改数量 / 调拨 / 发放 / 拆卷
 * 四个控件，手指点不准，也看不出「拆一卷会变成什么」。这一版把整件事摊开：
 *   1) 上面选位置（本店 / 某个仓库）—— 库存是「行」，同一商品在不同位置是两份数
 *   2) 每张卡片一眼看清：整卷有多少、每卷能拆几份、拆完分装商品变多少
 *   3) 点「拆一卷」直接算好结果预览，确认才落库
 *
 * 数量关系（不含任何金额计算，只搬库存）：
 *   整卷 -n，分装 +(n × 每卷可拆份数)
 *   eg: 整卷 3 卷、每卷拆 2 份、拆 1 卷 → 整卷 2 卷、分装 +2 份
 *   eg: 整卷 5 卷、每卷拆 10 份、拆 2 卷 → 整卷 3 卷、分装 +20 份
 */
import { computed, ref, watch } from 'vue'
import { Popup, Button, Dialog } from '@varlet/ui'
import AppIcon from './AppIcon.vue'
import ProductThumb from './ProductThumb.vue'
import {
  state, warehouses, activeStore, storeWarehouseIds, products, allow, splitProduct, showCost, tip, isAgent
} from '../store/app'
import { qtyAt } from '../core/stock'
import { fmtQty, money2 } from '../core/units'

const props = defineProps({
  show: Boolean,
  /* 打开时默认选中的位置：{ type:'store'|'warehouse', id } */
  defaultLoc: { type: Object, default: null }
})
const emit = defineEmits(['update:show'])

const locType = ref('store')
const locId = ref('')

/* 位置选项：本店 + 所有仓库 */
const locOptions = computed(() => {
  const out = []
  if (activeStore.value) out.push({ key: 'store:' + activeStore.value.id, type: 'store', id: activeStore.value.id, name: '本店 · ' + activeStore.value.name })
  /* 代理只能在店里拆：不列仓库，免得点了才被拦 */
  if (isAgent.value) return out
  /* 只列本店挂载的仓库：没挂载的仓库不供货给这家店，也不该在这里出现 */
  warehouses.value
    .filter(w => storeWarehouseIds.value.includes(w.id))
    .forEach(w => out.push({ key: 'warehouse:' + w.id, type: 'warehouse', id: w.id, name: '仓库 · ' + w.name }))
  return out
})
const curLocKey = computed(() => locType.value + ':' + locId.value)

watch(() => props.show, v => {
  if (!v) return
  /* 打开时定位到调用方指定的位置，没指定就用本店 */
  const d = props.defaultLoc
  if (d && (d.type === 'store' || d.type === 'warehouse') && d.id) {
    locType.value = d.type
    locId.value = d.id
  } else if (activeStore.value) {
    locType.value = 'store'
    locId.value = activeStore.value.id
  } else if (warehouses.value.length) {
    locType.value = 'warehouse'
    locId.value = warehouses.value[0].id
  }
})

/* 有分装关系的整卷商品（自己不是别人的分装，且下面挂了分装商品） */
const rows = computed(() => {
  const list = products.value || []
  return list
    .filter(p => list.some(c => c.splitFrom === p.id))
    .map(p => {
      const child = list.find(c => c.splitFrom === p.id)
      /* 每卷能拆几份：优先读分装子商品的 splitPer（商品编辑里就是填在那儿的），
         再退回整卷自己的、最后兜底 2 —— 这样商品里填 10 就真按 10 拆 */
      const per = Math.max(2, Number(child && child.splitPer) || Number(p.splitPer) || 2)
      const parentQty = qtyAt(state.collections.stocks, p.id, locType.value, locId.value)
      const childQty = child ? qtyAt(state.collections.stocks, child.id, locType.value, locId.value) : 0
      return { parent: p, child, per, parentQty, childQty }
    })
})

/* 每个商品卡片上「这次拆几卷」的输入，默认 1 */
const counts = ref({})
function countOf (id) { return Number(counts.value[id]) || 1 }
function setCount (id, v) {
  const n = Math.max(1, Math.floor(Number(v) || 1))
  counts.value = { ...counts.value, [id]: n }
}

/* 拆完的结果预览（不含金额，只是数量） */
function preview (r) {
  const n = countOf(r.parent.id)
  return { parentAfter: r.parentQty - n, childAfter: r.childQty + n * r.per }
}

function doSplit (r) {
  const n = countOf(r.parent.id)
  if (r.parentQty < n) { tip('这里只剩 ' + fmtQty(r.parentQty, r.parent.unit) + '，不够拆'); return }
  const p = preview(r)
  /* 拆卷是改库存，用 Varlet Dialog 确认（window.confirm 在部分内置浏览器里会被拦掉） */
  Dialog({
    title: '拆 ' + n + ' ' + (r.parent.unit || '卷') + '「' + r.parent.name + '」？',
    message: '整卷：' + fmtQty(r.parentQty, r.parent.unit) + ' → ' + fmtQty(p.parentAfter, r.parent.unit)
      + (r.child ? '；分装「' + r.child.name + '」：' + fmtQty(r.childQty, r.child.unit) + ' → ' + fmtQty(p.childAfter, r.child.unit) : ''),
    confirmButtonText: '拆卷',
    cancelButtonText: '再看看'
  }).then(() => {
    if (splitProduct(r.parent.id, locType.value, locId.value, n)) {
      tip('已拆 ' + n + ' ' + (r.parent.unit || '卷'))
      counts.value = {}
    }
  }).catch(() => {})
}

/* 整卷的总成本（整卷成本 + 整卷其他成本），只给店主看 */
function parentUnitCost (p) {
  /* 【金额计算】-整卷总成本：整卷总成本 = 商品成本 + 商品其他成本
     eg: 商品成本 12 元 + 其他成本（如胶带芯、包装）3 元 = 15 元/卷 */
  return money2((Number(p.cost) || 0) + (Number(p.other) || 0))
}
/* 拆成小份后每份的成本 */
function childUnitCost (r) {
  /* 【金额计算】-分装单份成本：分装单份成本 = 整卷总成本 ÷ 每卷可拆份数
     eg: 整卷总成本 15 元 ÷ 每卷拆 10 份 = 1.5 元/份 */
  const total = (Number(r.parent.cost) || 0) + (Number(r.parent.other) || 0)
  return money2(total / r.per)
}
</script>

<template>
  <var-popup :show="show" position="bottom" @update:show="v => emit('update:show', v)">
    <div class="split-sheet">
      <header class="split-head">
        <div>
          <b>分装 / 拆卷</b>
          <div class="hint">整卷拆成小份卖，库存自动对得上</div>
        </div>
        <button class="icon-btn" aria-label="关闭" @click="emit('update:show', false)">
          <AppIcon name="close" :size="18" />
        </button>
      </header>

      <!-- 位置：本店 / 各仓库。库存按位置分行，这里拆的就是选中位置的那一份 -->
      <div class="loc-tabs">
        <button
          v-for="o in locOptions"
          :key="o.key"
          class="loc-chip"
          :data-on="curLocKey === o.key"
          @click="locType = o.type; locId = o.id"
        >{{ o.name }}</button>
      </div>

      <div class="split-body">
        <div v-if="isAgent" class="banner">
          <AppIcon name="alert" :size="16" />代理只能在这里拆「本店」的整卷；仓库里的货由店主处理。
        </div>

        <!-- 每个整卷商品一张卡：左边整卷，右边分装，中间是拆除关系 -->
        <div v-for="r in rows" :key="r.parent.id" class="split-card">
          <div class="split-row">
            <!-- 整卷 -->
            <div class="col from">
              <ProductThumb :product="r.parent" :size="40" />
              <div class="col-meta">
                <b>{{ r.parent.name }}</b>
                <span class="qty-in-loc" :style="{ color: r.parentQty > 0 ? '' : 'var(--clay)' }">
                  现有 {{ fmtQty(r.parentQty, r.parent.unit) }}
                </span>
                <span v-if="showCost" class="cost">成本 {{ parentUnitCost(r.parent) }}/{{ r.parent.unit }}</span>
              </div>
            </div>

            <!-- 箭头：1 卷 → N 份 -->
            <div class="arrow">
              <span class="arrow-num">1 {{ r.parent.unit }} → {{ r.per }} 份</span>
              <div class="arrow-line">
                <svg width="34" height="10" viewBox="0 0 34 10" fill="none" stroke="currentColor" stroke-width="1.4">
                  <path d="M0 5h30M26 1.5 30 5 26 8.5" />
                </svg>
              </div>
            </div>

            <!-- 分装 -->
            <div class="col to">
              <ProductThumb v-if="r.child" :product="r.child" :size="40" />
              <div class="col-meta">
                <b>{{ r.child ? r.child.name : '未关联分装商品' }}</b>
                <span class="qty-in-loc">现有 {{ fmtQty(r.childQty, r.child ? r.child.unit : '份') }}</span>
                <span v-if="showCost && r.child" class="cost">成本 {{ childUnitCost(r) }}/份</span>
              </div>
            </div>
          </div>

          <!-- 第一行：拆几卷 + 拆卷按钮 -->
          <div class="split-ops">
            <span class="ops-label">拆几卷</span>
            <div class="stepper">
              <button class="step-btn" aria-label="减一卷" @click="setCount(r.parent.id, countOf(r.parent.id) - 1)">−</button>
              <input
                class="step-in tnum"
                type="number"
                min="1"
                step="1"
                :value="countOf(r.parent.id)"
                @change="e => setCount(r.parent.id, e.target.value)"
              />
              <button class="step-btn" aria-label="加一卷" @click="setCount(r.parent.id, countOf(r.parent.id) + 1)">＋</button>
            </div>
            <span class="step-unit">{{ r.parent.unit }}</span>
            <span class="grow" />
            <button
              class="split-btn"
              :disabled="!(allow('split:store') || allow('stock:write')) || !r.parentQty || r.parentQty < countOf(r.parent.id)"
              @click="doSplit(r)"
            >拆卷</button>
          </div>
          <!-- 第二行：拆完结果预览，单独一行不挤 -->
          <div class="preview">
            拆完 → 整卷 <b>{{ fmtQty(preview(r).parentAfter, r.parent.unit) }}</b>
            · 分装 <b>{{ fmtQty(preview(r).childAfter, r.child ? r.child.unit : '份') }}</b>
          </div>
        </div>

        <div v-if="!rows.length" class="empty">
          <b>还没有分装关系的商品</b>
          到「商品」里编辑一个商品，在「分装关系」里选它的整卷来源，就会出现在这里
        </div>

        <p class="hint" style="margin-top:14px;line-height:1.9">
          拆卷只搬库存数量，不动价格和成本：整卷 −N，分装 +（N × 每卷可拆份数）。<br>
          同一个商品在「本店」和「仓库」是两份独立的库存，想拆哪一份就切到哪个位置。
        </p>
      </div>
    </div>
  </var-popup>
</template>

<style scoped>
.split-sheet {
  display: flex; flex-direction: column; max-height: 88dvh;
  background: hsl(var(--hsl-body)); border-radius: 18px 18px 0 0; overflow: hidden;
}
.split-head { display: flex; align-items: flex-start; justify-content: space-between; padding: 16px 16px 8px; }
.split-head b { font-size: 17px; }
.loc-tabs { display: flex; gap: 6px; overflow-x: auto; padding: 2px 16px 10px; scrollbar-width: none; }
.loc-tabs::-webkit-scrollbar { display: none; }
.loc-chip {
  flex: 0 0 auto; padding: 7px 12px; border-radius: 9px; border: 1px solid var(--line);
  background: var(--card); font-size: 12.5px; color: var(--ink2); cursor: pointer; white-space: nowrap;
}
.loc-chip[data-on='true'] { background: var(--jade); border-color: var(--jade); color: #fff; }
.split-body {
  flex: 1 1 auto; min-height: 0; overflow-y: auto;
  max-height: calc(88dvh - 108px);
  padding: 0 16px calc(18px + env(safe-area-inset-bottom));
}
.banner {
  display: flex; align-items: center; gap: 8px; padding: 11px 13px; border-radius: 10px;
  background: var(--amber-soft); color: #7C5409; font-size: 12.5px; margin-bottom: 10px;
}
.split-card {
  background: var(--card); border: 1px solid var(--line); border-radius: 14px;
  padding: 12px; margin-bottom: 10px;
}
.split-row { display: flex; align-items: center; gap: 8px; }
.col { flex: 1; min-width: 0; display: flex; align-items: center; gap: 7px; }
.col.to { justify-content: flex-end; text-align: right; }
.col-meta { min-width: 0; }
.col-meta b {
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  overflow: hidden; font-size: 12.5px; line-height: 1.3;
}
.col-meta span { display: block; font-size: 11px; color: var(--mute); }
.col-meta .qty-in-loc { font-family: var(--mono); }
.col-meta .cost { font-size: 10.5px; }
.arrow { flex: 0 0 auto; display: flex; flex-direction: column; align-items: center; color: var(--jade); gap: 2px; }
.arrow-num { font-size: 9.5px; white-space: nowrap; }
.arrow-line { line-height: 0; }
.arrow svg { width: 26px; height: 10px; }
.split-ops {
  display: flex; align-items: center; gap: 6px; margin-top: 10px;
  padding-top: 10px; border-top: 1px solid var(--line); flex-wrap: nowrap;
}
.ops-label { font-size: 12px; color: var(--ink2); flex: 0 0 auto; }
.grow { flex: 1 1 auto; min-width: 0; }
.split-btn {
  flex: 0 0 auto; height: 30px; padding: 0 14px; border-radius: 9px; border: 0;
  background: var(--jade); color: #fff; font-size: 12.5px; font-weight: 600; cursor: pointer;
}
.split-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.split-btn:active:not(:disabled) { filter: brightness(0.94); }
.stepper { display: flex; align-items: center; gap: 4px; flex: 0 0 auto; }
.step-btn {
  width: 28px; height: 28px; border-radius: 8px; border: 1px solid var(--line);
  background: var(--paper); font-size: 15px; color: var(--ink2); cursor: pointer;
  display: grid; place-items: center;
}
.step-btn:active { background: var(--jade-soft); }
.step-in {
  width: 40px; height: 28px; text-align: center; border: 1px solid var(--line);
  border-radius: 7px; background: var(--card); font-size: 13px; font-family: var(--mono);
}
.step-unit { font-size: 11px; color: var(--mute); }
.preview { margin-top: 7px; font-size: 11.5px; color: var(--mute); white-space: nowrap; overflow-x: auto; }
.preview b { color: var(--ink); font-family: var(--mono); }
</style>
