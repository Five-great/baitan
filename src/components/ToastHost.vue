<script setup>
/**
 * 提示气泡（Toast）
 * --------------------------------------------------------------------------
 * 以前直接用 Varlet Snackbar：固定 256px 宽、深灰底、4px 直角，永远是同一个长相，
 * 换主题也不跟着变，夜里看还很刺眼。这里改成自己画：
 *   - 颜色全部取自主题变量（--card / --ink / --jade / --clay / --amber），深浅色和配色方案都自动跟随
 *   - 按类型给不同图标和强调色：成功=对勾绿、失败=叉红、提醒=感叹琥珀、中性=信息灰
 *   - 顶部居中、堆叠最多 3 条、不挡点击
 */
import { computed } from 'vue'
import { toasts } from '../store/app'
import AppIcon from './AppIcon.vue'

/* 图标映射：已有的图标集里挑最贴近的，没有的用符号兜底 */
const ICON = {
  success: 'check',
  error: 'alert',
  warn: 'alert',
  info: 'alert'
}
const LABEL = { success: '好', error: '失败', warn: '提醒', info: '' }

const list = computed(() => toasts)
</script>

<template>
  <div class="toast-host" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="t in list" :key="t.id" class="toast" :data-type="t.type">
        <span class="toast-ico"><AppIcon :name="ICON[t.type] || 'alert'" :size="14" /></span>
        <span class="toast-msg">{{ t.msg }}</span>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toast-host {
  position: fixed;
  top: max(54px, calc(env(safe-area-inset-top) + 46px));
  left: 0; right: 0;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 0 16px;
  pointer-events: none;
}
/* 胶囊卡：浅色底 + 1px 描边 + 图标徽章，四种类型只换色不改形，看着是一套东西 */
.toast {
  display: flex; align-items: center; gap: 9px;
  max-width: min(92vw, 380px);
  padding: 9px 15px 9px 10px;
  border-radius: 16px;
  background: var(--card);
  border: 1px solid var(--line-2);
  color: var(--ink);
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.4;
  letter-spacing: .2px;
  box-shadow: 0 10px 26px rgba(9, 18, 14, 0.16), 0 2px 6px rgba(9, 18, 14, 0.08);
  /* 气泡只是通知，永远不吃点击：哪怕它压到了关闭按钮，也不会挡住操作 */
  pointer-events: none;
  backdrop-filter: none;
}
/* 每类一个底色倾向：成功偏绿、失败偏红、提醒偏黄，仍然是很浅的一层 */
.toast[data-type='success'] { background: color-mix(in srgb, var(--jade) 7%, var(--card)); border-color: color-mix(in srgb, var(--jade) 26%, var(--line-2)); }
.toast[data-type='error'] { background: color-mix(in srgb, var(--clay) 8%, var(--card)); border-color: color-mix(in srgb, var(--clay) 30%, var(--line-2)); }
.toast[data-type='warn'] { background: color-mix(in srgb, var(--amber) 9%, var(--card)); border-color: color-mix(in srgb, var(--amber) 28%, var(--line-2)); }

/* 图标徽章：实色圆底 + 白色图标，比小方块更醒目 */
.toast-ico {
  flex: 0 0 auto;
  width: 22px; height: 22px; border-radius: 50%;
  display: grid; place-items: center;
  background: var(--jade); color: #fff;
}
.toast[data-type='error'] .toast-ico { background: var(--clay); }
.toast[data-type='warn'] .toast-ico { background: var(--amber); }
.toast[data-type='info'] .toast-ico { background: var(--ink-2, var(--mute)); }

.toast-msg { min-width: 0; word-break: break-word; }

.toast-enter-active { transition: opacity .22s ease, transform .28s cubic-bezier(.22,1.2,.36,1); }
.toast-leave-active { transition: opacity .18s ease, transform .18s ease; }
.toast-enter-from { opacity: 0; transform: translateY(-14px) scale(.94); }
.toast-leave-to { opacity: 0; transform: translateY(-6px) scale(.96); }
.toast-move { transition: transform .24s cubic-bezier(.3,.9,.3,1); }

@media (prefers-reduced-motion: reduce) {
  .toast-enter-active, .toast-leave-active, .toast-move { transition: none; }
}
</style>
