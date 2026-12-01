<script setup>
/**
 * 手机控制台（只在开发模式下出现）
 * 右下角一个 DEV 小圆钮，点开是一块整屏面板：按时间倒序看 console / 报错。
 * 现场没有电脑接调试器，这个面板就是"看得见的控制台"。
 */
import { computed, ref } from 'vue'
import { Popup, Button } from '@varlet/ui'
import AppIcon from './AppIcon.vue'
import { consoleRows, clearConsoleRows, devMode } from '../core/devmode'
import { codecMode, codecSelfTest, codecLastError, codecRetryWorker } from '../core/sync-codec'
import { tip } from '../store/app'

const open = ref(false)
const filter = ref('all')   // all | error | warn | net | log

const rows = computed(() => {
  const list = consoleRows.value.slice().reverse()
  if (filter.value === 'all') return list
  if (filter.value === 'error') return list.filter(r => r.level === 'error')
  if (filter.value === 'warn') return list.filter(r => r.level === 'warn')
  if (filter.value === 'net') return list.filter(r => r.level === 'net')
  if (filter.value === 'log') return list.filter(r => r.level === 'log')
  return list
})
const counts = computed(() => ({
  all: consoleRows.value.length,
  error: consoleRows.value.filter(r => r.level === 'error').length,
  warn: consoleRows.value.filter(r => r.level === 'warn').length,
  net: consoleRows.value.filter(r => r.level === 'net').length
}))

function hhmmss (t) {
  const d = new Date(t)
  const p = n => String(n).padStart(2, '0')
  return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
}
function levelName (l) { return l === 'error' ? '报错' : l === 'warn' ? '警告' : l === 'net' ? '网络' : '日志' }

async function copyAll () {
  const text = ConsoleStoreText()
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(text)
    else {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    tip('已复制 ' + rows.value.length + ' 条')
  } catch (e) { tip('复制失败，长按文字手动复制') }
}
function ConsoleStoreText () {
  return rows.value.slice().reverse()
    .map(r => '[' + hhmmss(r.at) + '] ' + levelName(r.level) + ' ' + r.text)
    .join('\n')
}
function clearAll () { clearConsoleRows(); tip('已清空') }

/** 同步线程自检：一键跑打包+解包，结果直接打一条日志进面板（现场能给技术看） */
async function runSelfTest () {
  tip('正在自检同步线程…')
  try {
    const r = await codecSelfTest()
    const err = codecLastError()
    console.info('[自检] 同步线程 ' + (r.ok ? '正常' : '异常') +
      ' · 运行在 ' + (r.mode === 'worker' ? 'Worker 线程' : '主线程（已回退）') +
      ' · 打包 ' + r.encodeMs + 'ms · 解包 ' + r.decodeMs + 'ms · ' + r.bytes + ' 字节' +
      (r.mode !== 'worker' && err ? ' · 最近失败原因：' + err : ''))
    tip('自检完成：' + (r.mode === 'worker' ? 'Worker 线程' : '主线程回退'))
  } catch (e) {
    console.error('[自检] 同步线程失败 ' + (e && e.message ? e.message : e))
    tip('自检失败，详见面板日志', 'error')
  }
}
const codecLabel = computed(() => {
  const m = codecMode()
  if (m === 'worker' || m === 'worker-idle') return 'Worker'
  if (m === 'worker-retry') return 'Worker 待重试'
  return '主线程'
})
/** 一键重置线程判定：现场偶尔报「已回退」时点一下，下次同步会重新拉起 Worker */
async function retryWorker () {
  codecRetryWorker()
  tip('已重置，正在重新拉起同步线程…')
  await runSelfTest()
}
</script>

<template>
  <!-- 浮动按钮：只在开发模式出现；不挡住底部导航，所以贴在导航上方 -->
  <div v-if="devMode && !open" class="dev-fab-wrap">
    <button class="dev-fab" aria-label="打开手机控制台" @click="open = true">
      <b>DEV</b>
      <span v-if="counts.error" class="dev-badge">{{ counts.error > 99 ? '99+' : counts.error }}</span>
    </button>
  </div>

  <var-popup v-model:show="open" position="full">
    <div class="dev-sheet">
      <header class="dev-head">
        <b>手机控制台</b>
        <span class="dev-sub">共 {{ counts.all }} 条 · 报错 {{ counts.error }} · 警告 {{ counts.warn }} · 同步线程 {{ codecLabel }}</span>
        <div class="dev-spacer" />
        <button class="icon-btn" aria-label="关闭" @click="open = false"><AppIcon name="close" :size="18" /></button>
      </header>

      <div class="dev-filters">
        <button class="chip sm" :data-on="filter === 'all'" @click="filter = 'all'">全部 {{ counts.all }}</button>
        <button class="chip sm" :data-on="filter === 'error'" @click="filter = 'error'">报错 {{ counts.error }}</button>
        <button class="chip sm" :data-on="filter === 'warn'" @click="filter = 'warn'">警告 {{ counts.warn }}</button>
        <button class="chip sm" :data-on="filter === 'net'" @click="filter = 'net'">网络 {{ counts.net }}</button>
        <button class="chip sm" :data-on="filter === 'log'" @click="filter = 'log'">日志</button>
        <div class="dev-spacer" />
        <button class="chip sm" @click="runSelfTest">线程自检</button>
        <button class="chip sm" @click="retryWorker">重试线程</button>
        <button class="chip sm" @click="copyAll">复制</button>
        <button class="chip sm danger" @click="clearAll">清空</button>
      </div>

      <div class="dev-body">
        <div v-for="r in rows" :key="r.id" class="dev-row" :data-level="r.level">
          <span class="dev-time">{{ hhmmss(r.at) }}</span>
          <span class="dev-lv">{{ levelName(r.level) }}</span>
          <span class="dev-txt">{{ r.text }}</span>
        </div>
        <div v-if="!rows.length" class="dev-empty">
          <b>还没有记录</b>页面里的 console 输出、报错和网络请求会按时间倒序出现在这里
        </div>
      </div>
    </div>
  </var-popup>
</template>

<style scoped>
.dev-fab-wrap {
  /* 桌面上页面本身限宽 640，按钮也跟着贴到内容区右下角，别飘到屏幕最边上 */
  position: fixed; right: max(14px, calc((100vw - 640px) / 2 + 14px));
  bottom: calc(78px + env(safe-area-inset-bottom));
  /* 层级压在弹层之下：一打开选品/结算/订单详情这类整屏面板，DEV 按钮就被遮住，
     不会飘在「去结算」上挡住手指；关掉面板它自然又露出来 */
  z-index: 900; pointer-events: none;
}
.dev-fab {
  pointer-events: auto;
  position: relative;
  width: 46px; height: 46px; border-radius: 14px;
  display: grid; place-items: center;
  background: rgba(11, 107, 98, .92); color: #fff;
  border: 1px solid rgba(255, 255, 255, .35);
  box-shadow: 0 6px 16px rgba(0, 0, 0, .22);
  font-size: 11px; letter-spacing: .08em; font-weight: 700;
  backdrop-filter: blur(6px);
}
.dev-fab:active { transform: scale(.95); }
.dev-fab b { font-size: 11px; }
.dev-badge {
  position: absolute; top: -5px; right: -5px;
  min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px;
  display: grid; place-items: center;
  background: #B4482E; color: #fff; font-size: 10.5px; font-weight: 700;
}
.dev-sheet {
  /* 和其它全屏面板一致：顶部留 10px，圆角上沿，看得出是浮层 */
  display: flex; flex-direction: column;
  height: calc(100dvh - 10px); width: 100%;
  max-width: 640px; margin: 10px auto 0;
  background: hsl(var(--hsl-body)); padding-top: env(safe-area-inset-top);
  border-radius: 16px 16px 0 0;
  box-shadow: 0 -10px 28px rgba(0, 0, 0, .16);
}
.dev-head {
  display: flex; align-items: center; gap: 8px; padding: 14px 16px 8px;
}
.dev-head b { font-size: 17px; }
.dev-sub { font-size: 11px; color: var(--mute); min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dev-spacer { flex: 1; }
.dev-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 4px 16px 8px; }
.dev-filters .chip.sm { height: 28px; padding: 0 9px; font-size: 11.5px; }
.chip.danger { color: var(--clay); border-color: color-mix(in srgb, var(--clay) 30%, var(--line)); }
.dev-body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 12px calc(14px + env(safe-area-inset-bottom)); }
.dev-row {
  display: flex; gap: 8px; align-items: flex-start;
  padding: 8px 10px; margin-bottom: 6px; border-radius: 10px;
  background: var(--card); border: 1px solid var(--line);
  font-size: 12px; line-height: 1.6;
}
.dev-row[data-level='error'] { border-color: color-mix(in srgb, var(--clay) 38%, var(--line)); background: color-mix(in srgb, var(--clay-soft) 45%, var(--card)); }
.dev-row[data-level='warn'] { border-color: color-mix(in srgb, var(--amber) 30%, var(--line)); background: color-mix(in srgb, var(--amber-soft) 40%, var(--card)); }
.dev-row[data-level='net'] { border-color: color-mix(in srgb, var(--jade) 24%, var(--line)); }
.dev-row[data-level='net'] .dev-lv { color: var(--jade); }
.dev-time { flex: 0 0 auto; color: var(--mute); font-family: var(--mono); font-size: 11px; padding-top: 1px; }
.dev-lv { flex: 0 0 auto; font-size: 10.5px; font-weight: 700; color: var(--ink-2); padding-top: 2px; }
.dev-row[data-level='error'] .dev-lv { color: var(--clay); }
.dev-row[data-level='warn'] .dev-lv { color: var(--amber); }
.dev-txt { flex: 1; min-width: 0; white-space: pre-wrap; word-break: break-word; font-family: var(--mono); color: var(--ink); }
@media (max-width: 420px) {
  /* 窄屏：标题已经够长，条数交给下面的筛选按钮显示，别把关闭按钮挤出去 */
  .dev-sub { display: none; }
}
.dev-empty { padding: 40px 16px; text-align: center; color: var(--mute); }
.dev-empty b { display: block; color: var(--ink-2); font-size: 14px; margin-bottom: 6px; }
</style>
