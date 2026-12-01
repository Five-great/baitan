<script setup>
/**
 * 云导出结果面板（全局）
 * --------------------------------------------------------------------------
 * 所有导出入口共用：上传时给进度，成功后给「1 小时有效」的下载链接。
 * 微信里下载被拦时，用户只要复制链接，去系统浏览器粘贴打开即可。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import BrandLoading from './BrandLoading.vue'
import { cloudExportState, closeCloudExport } from '../core/cloudExport'
import { go } from '../store/nav'

const now = ref(Date.now())
const copied = ref('')
const fallbackTip = ref('')
const linkEl = ref(null)
let timer = null

onMounted(() => {
  timer = setInterval(() => { now.value = Date.now() }, 1000)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
  document.removeEventListener('keydown', onKey)
})
function onKey (e) { if (e.key === 'Escape' && cloudExportState.show && !cloudExportState.busy) closeCloudExport() }

const expiryText = computed(() => {
  const t = Number(cloudExportState.expiresAt) || 0
  if (!t) return '1 小时内有效'
  const left = t - now.value
  if (left <= 0) return '已过期，请重新导出'
  const minutes = Math.ceil(left / 60000)
  return minutes >= 60 ? Math.ceil(minutes / 60) + ' 小时内有效' : minutes + ' 分钟内有效'
})
const sizeText = computed(() => {
  const n = Number(cloudExportState.size) || 0
  if (!n) return ''
  if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB'
  return Math.max(1, Math.round(n / 1024)) + ' KB'
})

/** 剪贴板不可用时自动选中输入框：手机端还能长按复制，不会出现「按钮点了没结果」 */
async function copyLink () {
  const url = cloudExportState.url
  if (!url) return
  copied.value = ''
  fallbackTip.value = ''
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url)
      copied.value = '已复制，去浏览器打开'
      return
    }
    throw new Error('clipboard unavailable')
  } catch (e) {
    try {
      if (linkEl.value) {
        linkEl.value.focus()
        linkEl.value.select()
        linkEl.value.setSelectionRange(0, url.length)
      }
      const ok = document.execCommand && document.execCommand('copy')
      if (ok) {
        copied.value = '已复制，去浏览器打开'
        return
      }
    } catch (err) {}
    fallbackTip.value = '剪贴板不可用：链接已选中，请长按复制'
  }
}

/** 导出完成后给一条明确的退路：关面板并回首页收银台，不用自己找返回 */
function backHome () {
  closeCloudExport()
  go('home')
}

function retryHint () {
  fallbackTip.value = '请关闭本面板后重新点导出；若一直失败，检查网络后再试。'
}
</script>

<template>
  <!-- 上传中：全局轻遮罩。按钮点下去就出现，避免用户重复点 -->
  <div v-if="cloudExportState.busy" class="ce-mask" role="status" aria-live="polite">
    <div class="ce-busy">
      <BrandLoading :size="54" />
      <b>正在上传到云端…</b>
      <span>{{ cloudExportState.name || '正在准备导出文件' }}</span>
      <p>默认存 1 小时；上传完成后会给你下载链接，微信里也能复制到浏览器打开。</p>
    </div>
  </div>

  <!-- 结果：成功给链接；失败给原因，不让页面停在转圈 -->
  <div v-else-if="cloudExportState.show" class="ce-mask" @click.self="closeCloudExport">
    <div class="ce-card" role="dialog" aria-modal="true" aria-label="云导出结果">
      <header class="ce-head">
        <span class="ce-ico" :data-ok="!cloudExportState.error">
          <AppIcon :name="cloudExportState.error ? 'alert' : 'cloud'" :size="20" />
        </span>
        <div>
          <b>{{ cloudExportState.error ? '云导出失败' : '云导出成功' }}</b>
          <span>{{ cloudExportState.error ? '数据还在本机，未丢失' : '文件已上传，下载链接默认 1 小时有效' }}</span>
        </div>
        <button class="ce-close" aria-label="关闭" @click="closeCloudExport"><AppIcon name="close" :size="18" /></button>
      </header>

      <div v-if="cloudExportState.error" class="ce-error">
        <p>{{ cloudExportState.error }}</p>
        <p class="ce-fallback">{{ fallbackTip || '可以重试；如果云端文件服务不可用，建议暂时关闭云导出改用本地下载。' }}</p>
        <button class="ce-secondary" @click="retryHint">知道了</button>
      </div>

      <div v-else class="ce-body">
        <div class="ce-file">
          <b :title="cloudExportState.name">{{ cloudExportState.name }}</b>
          <span>{{ sizeText }}<template v-if="sizeText"> · </template>{{ expiryText }}</span>
        </div>

        <label class="ce-label">下载链接</label>
        <textarea
          ref="linkEl"
          class="ce-link"
          readonly
          :value="cloudExportState.url"
          rows="3"
          @focus="$event.target.select()"
        ></textarea>

        <div class="ce-actions">
          <button class="ce-primary" @click="copyLink">
            <AppIcon name="copy" :size="16" /> {{ copied || '复制下载链接' }}
          </button>
          <a class="ce-secondary" :href="cloudExportState.url" target="_blank" rel="noopener">
            <AppIcon name="download" :size="16" /> 直接打开下载
          </a>
        </div>

        <button class="ce-home" type="button" @click="backHome">
          <AppIcon name="cart" :size="16" /> 返回主页
        </button>

        <p v-if="fallbackTip" class="ce-fallback">{{ fallbackTip }}</p>
        <p class="ce-tip">
          链接是 8-3.de5.net 的下载入口，打开后会转到云端文件；默认 1 小时有效。<br>
          微信内如果点「直接打开下载」没反应，请点「复制下载链接」，到手机系统浏览器（Safari / Chrome）粘贴打开。
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ce-mask {
  position: fixed; inset: 0; z-index: 4000;
  display: grid; place-items: center;
  padding: 18px;
  background: rgba(9, 18, 15, .42);
  backdrop-filter: blur(3px);
}
.ce-busy {
  display: flex; flex-direction: column; align-items: center; gap: 7px;
  width: min(88vw, 340px); padding: 22px 22px 18px; border-radius: 20px;
  background: var(--card, #fff); color: var(--ink); text-align: center;
  box-shadow: 0 18px 50px rgba(0, 0, 0, .24);
}
.ce-busy b { font-size: 16px; }
.ce-busy span { max-width: 100%; font-size: 12px; color: var(--ink-2); word-break: break-all; }
.ce-busy p { margin: 2px 0 0; font-size: 11.5px; line-height: 1.7; color: var(--mute); }

.ce-card {
  width: min(92vw, 460px); max-height: calc(100dvh - 36px); overflow: auto;
  border-radius: 22px; background: var(--card, #fff); color: var(--ink);
  box-shadow: 0 24px 70px rgba(0, 0, 0, .28);
  animation: ce-in .18s ease-out;
}
@keyframes ce-in { from { opacity: .6; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.ce-head { display: flex; align-items: center; gap: 10px; padding: 18px 18px 12px; border-bottom: 1px solid var(--line); }
.ce-ico {
  width: 38px; height: 38px; flex: 0 0 auto; border-radius: 12px;
  display: grid; place-items: center;
  color: var(--jade); background: color-mix(in srgb, var(--jade) 12%, #fff);
}
.ce-ico[data-ok='false'] { color: var(--clay); background: color-mix(in srgb, var(--clay) 12%, #fff); }
.ce-head > div { min-width: 0; flex: 1; }
.ce-head b { display: block; font-size: 16px; }
.ce-head span { display: block; margin-top: 2px; font-size: 11.5px; color: var(--mute); }
.ce-close { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; color: var(--ink-2); background: var(--paper-2); }

.ce-body { padding: 14px 18px 18px; }
.ce-file { padding: 11px 12px; border-radius: 12px; background: var(--paper-2); }
.ce-file b { display: block; font-size: 13px; word-break: break-all; }
.ce-file span { display: block; margin-top: 3px; font-size: 11.5px; color: var(--mute); }
.ce-label { display: block; margin: 14px 0 6px; font-size: 12px; color: var(--ink-2); }
.ce-link {
  display: block; width: 100%; resize: none; padding: 9px 10px;
  border: 1px solid var(--line); border-radius: 10px; background: var(--paper);
  font-family: var(--mono); font-size: 11px; line-height: 1.6; color: var(--ink-2);
  word-break: break-all;
}
.ce-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
.ce-primary, .ce-secondary {
  min-height: 42px; border-radius: 11px; display: flex; align-items: center; justify-content: center; gap: 6px;
  padding: 9px 10px; font-size: 13px; text-align: center; text-decoration: none;
}
.ce-primary { color: #fff; background: var(--jade); font-weight: 600; }
.ce-secondary { color: var(--jade); background: color-mix(in srgb, var(--jade) 10%, #fff); border: 1px solid color-mix(in srgb, var(--jade) 26%, transparent); }
.ce-home {
  width: 100%; min-height: 42px; margin-top: 10px;
  display: flex; align-items: center; justify-content: center; gap: 6px;
  border-radius: 11px; border: 1px solid var(--line); background: var(--paper-2);
  color: var(--ink-2); font-size: 13px; font-weight: 600;
}
.ce-home:active { background: var(--paper); }
.ce-fallback { margin: 9px 0 0; font-size: 11.5px; line-height: 1.7; color: var(--clay); }
.ce-tip { margin: 12px 0 0; font-size: 11.5px; line-height: 1.75; color: var(--mute); }
.ce-error { padding: 18px; }
.ce-error p { margin: 0; font-size: 12.5px; line-height: 1.75; color: var(--clay); }
.ce-error .ce-fallback { color: var(--mute); }
.ce-error .ce-secondary { margin-top: 12px; width: 100%; }

@media (max-width: 380px) {
  .ce-actions { grid-template-columns: 1fr; }
  .ce-card { border-radius: 18px; }
}
</style>
