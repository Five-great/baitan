<script setup>
/**
 * 说明小问号：长段的「开发者式」说明不再直接铺在界面上，
 * 收成一个「?」，点开才看到通俗解释 + 一个具体例子。
 *
 * points：可选。传了就按「编号 + 图标 + 小标题 + 一句正文」一条条排，
 * 比一整段文字更容易扫读；不传时仍显示原来的完整段落，老入口不用改。
 */
import { ref, watch } from 'vue'
import { Popup, Button } from '@varlet/ui'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  title: { type: String, default: '这段说明是什么意思' },
  tip: { type: String, default: '' },
  example: { type: String, default: '' },
  points: { type: Array, default: () => [] },
  inline: { type: Boolean, default: true }   // 跟随文字排；false 时单独占一行靠右
})
const show = ref(false)
/* 【滚动位置】-弹窗打开前记住当前滚动位置；关闭后强制回到原处。
   否则焦点回到问号时，浏览器会把整页滚回顶部，刚看的位置就丢了。 */
let savedY = 0
let restoreTimers = []
function clearRestoreTimers () {
  restoreTimers.forEach(t => clearTimeout(t))
  restoreTimers = []
}
function openHelp () {
  clearRestoreTimers()
  savedY = window.scrollY || window.pageYOffset || 0
  show.value = true
}
function restoreScroll () {
  const y = savedY
  const run = () => window.scrollTo(0, y)
  run()
  clearRestoreTimers()
  restoreTimers = [setTimeout(run, 60), setTimeout(run, 220)]
}
watch(show, (v) => {
  if (!v) restoreScroll()
})
</script>

<template>
  <button
    type="button"
    class="help-dot"
    :class="{ block: !inline }"
    :aria-label="title"
    @click.stop="openHelp"
  >?</button>

  <var-popup v-model:show="show" position="bottom">
    <div class="help-sheet" @click.stop>
      <header class="help-head">
        <b>{{ title }}</b>
        <button class="help-x" aria-label="关闭" @click="show = false">✕</button>
      </header>
      <div class="help-body">
        <p v-if="tip" class="help-lead">{{ tip }}</p>
        <div v-if="points.length" class="help-steps">
          <div v-for="(p, i) in points" :key="i" class="help-step">
            <span class="hs-no">{{ i + 1 }}</span>
            <span class="hs-ico"><AppIcon :name="p.icon || 'check'" :size="15" /></span>
            <div class="hs-copy">
              <b>{{ p.title }}</b>
              <p>{{ p.text }}</p>
              <span v-if="p.note" class="hs-note">{{ p.note }}</span>
            </div>
          </div>
        </div>
        <div v-if="example" class="help-eg">
          <span>照着用</span>
          <p>{{ example }}</p>
        </div>
      </div>
      <footer class="help-foot">
        <var-button block type="primary" @click="show = false">知道了</var-button>
      </footer>
    </div>
  </var-popup>
</template>

<style scoped>
.help-dot {
  flex: 0 0 auto;
  width: 17px; height: 17px;
  display: inline-grid; place-items: center;
  border-radius: 50%;
  border: 1px solid var(--jade-line, #cfdfd9);
  background: var(--jade-soft, #eaf4f0);
  color: var(--jade, #1f6f5c);
  font-size: 11px; font-weight: 700; line-height: 1;
  vertical-align: middle;
  padding: 0;
  cursor: pointer;
}
.help-dot:active { transform: scale(.92); }
.help-dot.block { display: grid; margin-left: auto; }

.help-sheet {
  background: hsl(var(--hsl-body));
  border-radius: 18px 18px 0 0;
  padding-bottom: calc(10px + env(safe-area-inset-bottom));
  max-height: 80dvh;
  max-width: 640px;
  margin: 0 auto;
  display: flex; flex-direction: column;
}
.help-head {
  display: flex; align-items: center; gap: 10px;
  padding: 16px 16px 8px;
}
.help-head b { flex: 1; min-width: 0; font-size: 17px; }
.help-x {
  width: 30px; height: 30px; border-radius: 9px; border: 1px solid var(--line);
  background: var(--card); color: var(--ink-2); font-size: 14px; line-height: 1;
}
.help-body { flex: 1; min-height: 0; padding: 0 16px 4px; overflow-y: auto; }
.help-body p { margin: 0; font-size: 13.5px; line-height: 1.75; color: var(--ink-2); }
.help-lead { margin-bottom: 10px !important; font-size: 13px !important; color: var(--ink-3) !important; }
.help-steps { display: flex; flex-direction: column; gap: 8px; }
.help-step {
  display: flex; align-items: flex-start; gap: 8px;
  padding: 9px 10px 10px; border-radius: 11px;
  border: 1px solid var(--line); background: var(--card);
}
.hs-no {
  flex: 0 0 auto; width: 18px; height: 18px; margin-top: 4px;
  display: grid; place-items: center; border-radius: 50%;
  background: var(--jade); color: #fff;
  font-size: 10px; font-weight: 700; line-height: 1;
}
.hs-ico {
  flex: 0 0 auto; width: 27px; height: 27px; border-radius: 8px;
  display: grid; place-items: center;
  background: var(--jade-soft, #eaf4f0); color: var(--jade, #1f6f5c);
}
.hs-copy { flex: 1; min-width: 0; }
.hs-copy b { display: block; font-size: 13px; line-height: 1.4; color: var(--ink); }
.hs-copy p { margin-top: 2px !important; font-size: 12.5px !important; line-height: 1.6 !important; color: var(--ink-2) !important; }
.hs-note {
  display: inline-block; margin-top: 5px; padding: 1px 6px;
  border-radius: 5px; background: var(--jade-soft, #eaf4f0);
  font-size: 10px; font-weight: 600; color: var(--jade, #1f6f5c);
}
.help-eg {
  margin-top: 12px; padding: 10px 12px; border-radius: 12px;
  background: var(--jade-soft, #eaf4f0); border: 1px solid var(--jade-line, #cfdfd9);
}
.help-eg span { display: block; font-size: 11px; font-weight: 700; color: var(--jade, #1f6f5c); margin-bottom: 3px; }
.help-eg p { font-size: 13px; line-height: 1.7; color: var(--ink); }
.help-foot { padding: 10px 16px 2px; }
</style>
