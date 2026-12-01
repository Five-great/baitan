<script setup>
/**
 * 选择器（替代原生 <select>）
 * --------------------------------------------------------------------------
 * 原生下拉在手机上又小又难戳，iOS 还会弹一个全屏滚轮；这里统一做成：
 *   一个像输入框的按钮（显示当前值）→ 点开底部列表 → 选项多时可搜索。
 *
 * options: [{ value, label, hint?, level? }]
 *   level: 0 一级 / 1 二级（只影响缩进与字号，用来表达分类层级）
 * 用法：
 *   <PickerField v-model="form.cat" :options="catOptions" title="选择分类" placeholder="未分类" />
 */
import { computed, ref, watch } from 'vue'
import { Popup } from '@varlet/ui'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  modelValue: { type: [String, Number], default: '' },
  options: { type: Array, default: () => [] },
  title: { type: String, default: '请选择' },
  placeholder: { type: String, default: '请选择' },
  disabled: Boolean
})
const emit = defineEmits(['update:modelValue', 'change'])

const open = ref(false)
const kw = ref('')

const current = computed(() =>
  props.options.find(o => String(o.value) === String(props.modelValue)) || null
)
const label = computed(() => (current.value ? current.value.label : props.placeholder))

const filtered = computed(() => {
  const k = kw.value.trim()
  if (!k) return props.options
  return props.options.filter(o => (o.label || '').includes(k))
})

/* 每次打开都清空搜索，避免上次的关键词把列表卡住 */
watch(open, v => { if (v) kw.value = '' })

function pick (o) {
  emit('update:modelValue', o.value)
  emit('change', o.value)
  open.value = false
}
</script>

<template>
  <div>
    <button
      type="button"
      class="picker-field"
      :class="{ empty: !current, disabled }"
      :disabled="disabled"
      @click="!disabled && (open = true)"
    >
      <span class="pf-label">{{ label }}</span>
      <AppIcon name="down" :size="14" />
    </button>

    <var-popup :show="open" position="bottom" @update:show="v => (open = v)">
      <div class="picker-sheet">
        <header class="picker-head">
          <b>{{ title }}</b>
          <button class="icon-btn" aria-label="关闭" @click="open = false">
            <AppIcon name="close" :size="18" />
          </button>
        </header>

        <div v-if="options.length > 7" class="picker-search">
          <AppIcon name="search" :size="16" />
          <input v-model="kw" type="search" placeholder="搜一下" />
        </div>

        <div class="picker-list">
          <button
            v-for="o in filtered"
            :key="String(o.value) + o.label"
            class="picker-opt"
            :class="{ on: String(o.value) === String(modelValue), child: o.level === 1 }"
            @click="pick(o)"
          >
            <span class="po-main">
              <b>{{ o.label }}</b>
              <span v-if="o.hint" class="po-hint">{{ o.hint }}</span>
            </span>
            <AppIcon v-if="String(o.value) === String(modelValue)" name="check" :size="16" />
          </button>
          <div v-if="!filtered.length" class="empty"><b>没有匹配项</b>换个词试试</div>
        </div>
      </div>
    </var-popup>
  </div>
</template>

<style scoped>
.picker-field {
  width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 9px 11px; border-radius: 10px; border: 1px solid var(--line);
  background: var(--card); font-size: 15px; color: var(--ink); cursor: pointer;
}
.picker-field.empty { color: var(--mute); }
.picker-field.disabled { opacity: .5; cursor: not-allowed; }
.pf-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.picker-sheet { display: flex; flex-direction: column; height: 62dvh; background: hsl(var(--hsl-body)); border-radius: 18px 18px 0 0; overflow: hidden; }
.picker-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px 8px; }
.picker-head b { font-size: 16px; }
.picker-search { display: flex; align-items: center; gap: 8px; margin: 0 16px 8px; padding: 8px 10px; border-radius: 10px; background: var(--card); border: 1px solid var(--line); }
.picker-search input { flex: 1; border: 0; outline: 0; background: transparent; font-size: 14px; color: var(--ink); }
.picker-list { flex: 1; min-height: 0; overflow-y: auto; padding: 0 16px calc(16px + env(safe-area-inset-bottom)); }
.picker-opt {
  width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 12px 10px; border: 0; border-bottom: 1px solid var(--line); background: transparent;
  text-align: left; font-size: 14px; color: var(--ink); cursor: pointer;
}
.picker-opt.on { color: var(--jade); }
.picker-opt.child { padding-left: 26px; font-size: 13.5px; color: var(--ink2); }
.po-main b { display: block; font-weight: 600; }
.po-hint { font-size: 11.5px; color: var(--mute); }
</style>
