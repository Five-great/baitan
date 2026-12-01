<!--
  收款二维码设置（弹窗）
  --------------------------------------------------------------------------
  · 「我的默认收款码」：自己的店默认都用它；共享店不会拿它顶替店主的码
  · 「本店专用」：留空 = 跟随默认；共享/共管店改的是这家店自己的码
  · 每个码都支持上传图片，超过 5MB 才压缩；开了图床就传图床，没开就存本机
  视觉：顶部品牌色块 + 分段切页 + 大预览，手机上不用为了一格输入框滚半天。
-->
<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { Button, Popup } from '@varlet/ui'
import AppIcon from './AppIcon.vue'
import BrandLoading from './BrandLoading.vue'
import { state, activeStore, isAgent, setSetting, setStorePayQR, canEditStoreRules, tip } from '../store/app'
import { compressImageFile, uploadToImgHost } from '../core/imgHost'

const props = defineProps({ show: { type: Boolean, default: false } })
const emit = defineEmits(['update:show'])

const generic = reactive({ wechat: '', alipay: '' })
const own = reactive({ wechat: '', alipay: '' })
/* 上传态分两层：
   ① 卡片里的小脉冲：点完立刻有反馈，占位不挡视线（1 秒内传完就只看到它）；
   ② 整页遮罩：只有超过 900ms 还没好才出现，避免短上传"闪一下遮罩"更晃眼。 */
const uploading = ref('')
const uploadingSlow = ref(false)
let slowTimer = 0
const tab = ref('generic')
const store = computed(() => activeStore.value)
/* 收款码以店主为基准：自己的店「默认码 + 本店专用」都能改；
   共享店（共管）改这家店自己的码，不动我的默认码；代理只读。 */
const canEdit = computed(() => !isAgent.value && canEditStoreRules(store.value && store.value.id))
const canEditStore = computed(() => canEdit.value && !!store.value && !store.value.asAgent)
const showGeneric = computed(() => !!store.value && !!store.value.mine)
const tabs = computed(() => {
  const arr = []
  if (showGeneric.value) arr.push({ k: 'generic', t: '默认收款码', s: '自己的店默认用它' })
  if (canEditStore.value) arr.push({ k: 'store', t: '本店专用', s: showGeneric.value ? '留空跟随默认' : '共享店自己的码' })
  return arr
})
const genericSet = computed(() => !!(generic.wechat || generic.alipay))
const ownSet = computed(() => !!(own.wechat || own.alipay))

watch(() => props.show, v => {
  if (!v) return
  generic.wechat = String(state.settings.wechatQR || '')
  generic.alipay = String(state.settings.alipayQR || '')
  own.wechat = String((store.value && store.value.wechatQR) || '')
  own.alipay = String((store.value && store.value.alipayQR) || '')
  tab.value = showGeneric.value ? 'generic' : 'store'
})

function close () { emit('update:show', false) }

function setVal (scope, kind, v) {
  if (scope === 'generic') generic[kind] = v
  else own[kind] = v
}
function current (scope, kind) { return scope === 'generic' ? generic[kind] : own[kind] }
function hasVal (scope, kind) { return !!String(current(scope, kind) || '').trim() }

/** 读原图 dataURL（小于 5MB 时保留原始清晰度，收款码别被压糊） */
function readDataURL (file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onerror = () => reject(new Error('这张图读不出来'))
    r.onload = () => resolve(String(r.result || ''))
    r.readAsDataURL(file)
  })
}

/** 超过 5MB 才压缩：QR 用 1600px / 0.88，再不行继续降，直到落到 5MB 以下 */
async function normalizeImage (file) {
  if (file.size <= 5 * 1024 * 1024) return { blob: file, dataUrl: await readDataURL(file) }
  let max = 1600, q = 0.88, r = await compressImageFile(file, max, q)
  while (r.blob.size > 5 * 1024 * 1024 && max > 900) {
    max = Math.round(max * 0.8)
    q = Math.max(0.68, q - 0.06)
    r = await compressImageFile(file, max, q)
  }
  if (r.blob.size > 5 * 1024 * 1024) throw new Error('压缩后仍超过 5MB，换一张小一点的图')
  return r
}

async function pickQR (scope, kind, e) {
  const f = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!f) return
  if (!canEdit.value) { tip(isAgent.value ? '代理不能改收款码' : '这家店的收款码只能由店主或共享店铺者修改', 'error'); return }
  /* 同一张卡正在传时忽略重复点击，避免并发上传互相覆盖 */
  if (uploading.value) return
  uploading.value = scope + ':' + kind
  slowTimer = setTimeout(() => { uploadingSlow.value = true }, 900)
  try {
    const r = await normalizeImage(f)
    let url = r.dataUrl
    if (state.settings.imageHost) {
      try { url = await uploadToImgHost(r.blob) } catch (err) {
        tip('图床上传失败（' + (err && err.message ? err.message : '网络') + '），先存本机', 'error')
      }
    }
    setVal(scope, kind, url)
    tip('图片已选好，点「保存」生效')
  } catch (err) {
    tip(err && err.message ? err.message : '这张图处理失败，换一张试试', 'error')
  } finally {
    uploading.value = ''
    uploadingSlow.value = false
    if (slowTimer) { clearTimeout(slowTimer); slowTimer = 0 }
  }
}

function clearQR (scope, kind) { setVal(scope, kind, '') }

function save () {
  if (!canEdit.value) { close(); return }
  /* 自己的店：默认码写进 settings；本店专用写进 store，留空就回落到默认码 */
  if (showGeneric.value) {
    setSetting('wechatQR', generic.wechat.trim())
    setSetting('alipayQR', generic.alipay.trim())
  }
  if (canEditStore.value) {
    setStorePayQR('wechat', own.wechat.trim())
    setStorePayQR('alipay', own.alipay.trim())
  }
  close()
  tip('收款码已保存')
}
</script>

<template>
  <var-popup class="qr-popup" :show="show" position="bottom" @update:show="v => emit('update:show', v)">
    <div class="sheet qr-sheet">
      <header class="qr-hero">
        <span class="qr-hero-ico"><AppIcon name="qrcode" :size="23" /></span>
        <div class="qr-hero-txt">
          <b>收款二维码</b>
          <span>{{ store ? store.name : '当前店铺' }} · 微信 / 支付宝</span>
        </div>
        <button class="qr-close" aria-label="关闭" @click="close"><AppIcon name="close" :size="18" /></button>
      </header>

      <div class="sheet-body qr-body">
        <div v-if="!canEdit" class="banner clay qr-readonly">
          <AppIcon name="alert" :size="16" />
          <span>{{ isAgent ? '代理身份只能查看店主设的收款码，不能修改。' : '这家店的收款码只能由店主或共享店铺者修改。' }}</span>
        </div>

        <div class="qr-tipbox">
          <span class="ico"><AppIcon name="upload" :size="15" /></span>
          <span>直接上传收款码图片，或贴图片链接；超过 5MB 会自动压缩。</span>
        </div>

        <!-- 分段切页：默认码 / 本店专用，避免两组长表单一起铺满屏幕 -->
        <div v-if="tabs.length > 1" class="qr-tabs">
          <button v-for="t in tabs" :key="t.k" :data-on="tab === t.k" @click="tab = t.k">
            <b>{{ t.t }}</b>
            <span :class="{ on: (t.k === 'generic' ? genericSet : ownSet) }">{{ (t.k === 'generic' ? genericSet : ownSet) ? '已设置' : '未设置' }}</span>
          </button>
        </div>

        <div v-if="!canEdit" class="qr-group qr-read-group">
          <div class="qr-group-head"><b>当前生效</b><em>店主设置</em></div>
          <div class="qr-grid">
            <div v-for="it in [{ k: 'wechat', t: '微信', c: 'wechat' }, { k: 'alipay', t: '支付宝', c: 'alipay' }]" :key="'r-' + it.k" class="qr-card">
              <div class="qr-card-head">
                <span class="qr-brand" :class="it.c">{{ it.t }}</span>
                <span class="qr-state" :class="{ on: hasVal('store', it.k) }">{{ hasVal('store', it.k) ? '已设置' : '未设置' }}</span>
              </div>
              <div class="qr-preview" :class="{ empty: !hasVal('store', it.k) }">
                <img loading="lazy" decoding="async" v-if="hasVal('store', it.k)" :src="own[it.k]" :alt="it.t + '收款码'" />
                <span v-else class="qr-empty"><AppIcon name="qrcode" :size="28" /><b>店主还没设置</b></span>
              </div>
            </div>
          </div>
        </div>

        <template v-for="scope in (canEdit ? [tab] : [])" :key="scope">
          <div v-if="scope === 'generic'" class="qr-group">
            <div class="qr-group-head">
              <b>我的默认收款码</b><em>自己的店默认都用它</em>
            </div>
            <div class="qr-grid">
              <div v-for="it in [{ k: 'wechat', t: '微信', c: 'wechat' }, { k: 'alipay', t: '支付宝', c: 'alipay' }]" :key="'g-' + it.k" class="qr-card">
                <div class="qr-card-head">
                  <span class="qr-brand" :class="it.c">{{ it.t }}</span>
                  <button v-if="hasVal('generic', it.k)" class="qr-clear" @click="clearQR('generic', it.k)">清除</button>
                  <span v-else class="qr-state">未设置</span>
                </div>
                <div class="qr-preview" :class="{ empty: !hasVal('generic', it.k) }">
                  <img loading="lazy" decoding="async" v-if="hasVal('generic', it.k)" :src="generic[it.k]" :alt="it.t + '收款码'" />
                  <span v-else class="qr-empty"><AppIcon name="qrcode" :size="30" /><b>还没有收款码</b><i>上传图片即可</i></span>
                  <div v-if="uploading === 'generic:' + it.k" class="qr-up" role="status" aria-live="polite">
                    <BrandLoading :size="30" /><span>上传中</span>
                  </div>
                  <label v-else class="qr-cam">
                    <input type="file" accept="image/*" style="display:none" @change="e => pickQR('generic', it.k, e)" />
                    <AppIcon name="upload" :size="14" /><span>{{ hasVal('generic', it.k) ? '更换' : '上传' }}</span>
                  </label>
                </div>
                <div class="qr-link-row">
                  <AppIcon name="link" :size="13" />
                  <input class="qr-link" :value="generic[it.k]" placeholder="也可粘贴图片链接 https://…"
                    @input="e => setVal('generic', it.k, e.target.value)" />
                </div>
              </div>
            </div>
          </div>

          <div v-else class="qr-group">
            <div class="qr-group-head">
              <b>本店专用</b><em>{{ showGeneric ? '留空 = 跟随上面的默认码' : '共享店用它自己的码' }}</em>
            </div>
            <div class="qr-grid">
              <div v-for="it in [{ k: 'wechat', t: '微信', c: 'wechat' }, { k: 'alipay', t: '支付宝', c: 'alipay' }]" :key="'s-' + it.k" class="qr-card">
                <div class="qr-card-head">
                  <span class="qr-brand" :class="it.c">{{ it.t }}</span>
                  <button v-if="hasVal('store', it.k)" class="qr-clear" @click="clearQR('store', it.k)">清除</button>
                  <span v-else class="qr-state">跟随默认</span>
                </div>
                <div class="qr-preview" :class="{ empty: !hasVal('store', it.k) }">
                  <img loading="lazy" decoding="async" v-if="hasVal('store', it.k)" :src="own[it.k]" :alt="it.t + '本店收款码'" />
                  <span v-else class="qr-empty"><AppIcon name="qrcode" :size="30" /><b>还没有本店码</b><i>留空就用默认码</i></span>
                  <div v-if="uploading === 'store:' + it.k" class="qr-up" role="status" aria-live="polite">
                    <BrandLoading :size="30" /><span>上传中</span>
                  </div>
                  <label v-else class="qr-cam">
                    <input type="file" accept="image/*" style="display:none" @change="e => pickQR('store', it.k, e)" />
                    <AppIcon name="upload" :size="14" /><span>{{ hasVal('store', it.k) ? '更换' : '上传' }}</span>
                  </label>
                </div>
                <div class="qr-link-row">
                  <AppIcon name="link" :size="13" />
                  <input class="qr-link" :value="own[it.k]" placeholder="也可粘贴本店专用链接"
                    @input="e => setVal('store', it.k, e.target.value)" />
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>

      <footer class="qr-foot">
        <button class="qr-btn ghost" @click="close">取消</button>
        <button v-if="canEdit" class="qr-btn primary" @click="save">
          <AppIcon name="check" :size="15" />保存收款码
        </button>
      </footer>

      <div v-if="uploading && uploadingSlow" class="qr-busy" role="status" aria-live="polite">
        <div class="qr-busy-card"><BrandLoading :size="40" /><b>图床有点慢，还在传…</b><span>传完自动填入，别关这个弹窗</span></div>
      </div>
    </div>
  </var-popup>
</template>

<style scoped>
.qr-popup { max-height: calc(var(--app-vh, 100dvh) - 10px); }
.qr-sheet {
  /* 用 app 的 visualViewport 高度，不用 92vh：手机上 vh 会大于可视区，
     底部弹窗从下往上排时顶部就被折掉一截。这里给顶部至少留 10px。 */
  max-height: calc(var(--app-vh, 100dvh) - 10px); height: auto; display: flex; flex-direction: column;
  background: var(--card); border-radius: 20px 20px 0 0; overflow: hidden;
}
.qr-hero {
  flex: 0 0 auto; display: flex; align-items: center; gap: 11px;
  padding: 17px 16px 16px; color: #fff;
  background: linear-gradient(135deg, var(--jade) 0%, #226b56 100%);
}
.qr-hero-ico {
  width: 40px; height: 40px; flex: 0 0 auto; border-radius: 12px; display: grid; place-items: center;
  background: rgba(255, 255, 255, .16); border: 1px solid rgba(255, 255, 255, .22);
}
.qr-hero-txt { flex: 1; min-width: 0; }
.qr-hero-txt b { display: block; font-size: 17px; letter-spacing: .2px; }
.qr-hero-txt span { display: block; margin-top: 2px; font-size: 11px; opacity: .78; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.qr-close {
  width: 34px; height: 34px; flex: 0 0 auto; border-radius: 10px; display: grid; place-items: center;
  background: rgba(255, 255, 255, .12); color: #fff; border: 1px solid rgba(255, 255, 255, .18);
}
.qr-body { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 16px 8px; }
.qr-readonly { margin-bottom: 10px; }
.qr-tipbox {
  display: flex; align-items: flex-start; gap: 7px; padding: 9px 11px; margin-bottom: 12px;
  border-radius: 10px; background: var(--jade-soft); color: var(--ink-2); font-size: 11px; line-height: 1.55;
}
.qr-tipbox .ico { width: 22px; height: 22px; flex: 0 0 auto; border-radius: 7px; display: grid; place-items: center; background: var(--card); color: var(--jade); }
.qr-tabs {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: 5px; padding: 4px;
  border-radius: 12px; background: var(--paper-2); margin-bottom: 14px;
}
.qr-tabs button {
  min-width: 0; padding: 8px 6px; border-radius: 9px; display: flex; flex-direction: column; align-items: center; gap: 1px;
  color: var(--mute);
}
.qr-tabs button b { font-size: 12.5px; font-weight: 600; }
.qr-tabs button span { font-size: 9.5px; opacity: .8; }
.qr-tabs button span.on { color: var(--jade); opacity: 1; }
.qr-tabs button[data-on='true'] { background: var(--card); color: var(--jade); box-shadow: 0 2px 8px rgba(20, 40, 32, .08); }
.qr-tabs button[data-on='true'] b { font-weight: 700; }
.qr-group { margin-bottom: 14px; }
.qr-group-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 9px; min-width: 0; }
.qr-group-head b { font-size: 14px; color: var(--ink); flex: 0 0 auto; }
.qr-group-head em { font-style: normal; font-size: 10.5px; color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.qr-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.qr-card {
  min-width: 0; padding: 9px; border-radius: 14px; border: 1px solid var(--line);
  background: linear-gradient(180deg, var(--card) 0%, var(--paper-2) 100%);
  box-shadow: 0 2px 8px rgba(20, 40, 32, .04);
}
.qr-card-head { display: flex; align-items: center; justify-content: space-between; gap: 5px; min-height: 20px; }
.qr-brand {
  display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 700;
  padding: 2px 7px; border-radius: 6px;
}
.qr-brand::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.qr-brand.wechat { color: #1AAD19; background: rgba(26, 173, 25, .09); }
.qr-brand.alipay { color: #1677FF; background: rgba(22, 119, 255, .09); }
.qr-state { font-size: 9.5px; color: var(--mute); padding: 2px 5px; border-radius: 5px; background: var(--paper-2); }
.qr-state.on { color: var(--jade); background: var(--jade-soft); }
.qr-clear { font-size: 9.5px; color: var(--clay); padding: 2px 6px; border-radius: 5px; background: var(--clay-soft); }
.qr-preview {
  position: relative; margin: 8px 0; height: 108px; border-radius: 11px;
  background: #fff; border: 1px solid var(--line); display: flex; align-items: center; justify-content: center; overflow: hidden;
}
.qr-preview.empty { background: repeating-linear-gradient(45deg, #fff, #fff 9px, var(--paper-2) 9px, var(--paper-2) 18px); }
.qr-preview img { width: 100%; height: 100%; object-fit: contain; }
.qr-empty { display: flex; flex-direction: column; align-items: center; gap: 3px; color: var(--mute); text-align: center; padding: 8px; }
.qr-empty b { font-size: 11px; color: var(--ink-2); font-weight: 600; }
.qr-empty i { font-style: normal; font-size: 9.5px; }
.qr-cam {
  position: absolute; left: 50%; bottom: 7px; transform: translateX(-50%);
  display: inline-flex; align-items: center; gap: 4px; height: 27px; padding: 0 10px;
  border-radius: 8px; background: rgba(20, 32, 27, .72); color: #fff; font-size: 10.5px; font-weight: 600;
  cursor: pointer; backdrop-filter: blur(4px); white-space: nowrap;
}
.qr-cam:active { transform: translateX(-50%) scale(.96); }
.qr-link-row {
  display: flex; align-items: center; gap: 5px; height: 30px; padding: 0 8px;
  border-radius: 9px; border: 1px solid var(--line); background: var(--card); color: var(--mute);
}
.qr-link-row svg { flex: 0 0 auto; }
.qr-link { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; font-size: 10px; color: var(--ink-2); }
.qr-foot {
  flex: 0 0 auto; display: flex; gap: 9px; padding: 10px 16px calc(14px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--line); background: var(--card);
}
.qr-btn {
  flex: 1; height: 44px; border-radius: 12px; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  font-size: 14px; font-weight: 600;
}
.qr-btn.ghost { flex: 0 0 104px; border: 1px solid var(--line); background: var(--card); color: var(--ink-2); }
.qr-btn.primary { background: var(--jade); color: #fff; box-shadow: 0 6px 16px rgba(47, 154, 120, .24); }
html[data-theme='dark'] .qr-btn.primary { color: #0B1310; }
.qr-up {
  position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px;
  background: rgba(255, 255, 255, .82); backdrop-filter: blur(2px); color: var(--jade);
  font-size: 10.5px; font-weight: 600; z-index: 2;
}
.qr-up .brand-loading { opacity: 1; }
.qr-busy { position: absolute; inset: 0; background: rgba(14, 22, 18, .4); display: flex; align-items: center; justify-content: center; z-index: 3; }
.qr-busy-card { background: var(--card); border-radius: 14px; padding: 18px 24px; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,.18); }
.qr-busy-card { animation: qr-busy-in .22s ease-out both; }
@keyframes qr-busy-in { from { opacity: 0; transform: translateY(6px) scale(.96); } to { opacity: 1; transform: none; } }
.qr-busy-card .brand-loading { margin: 0 auto 8px; }
.qr-busy-card b { display: block; font-size: 14px; }
.qr-busy-card span { display: block; font-size: 11px; color: var(--mute); margin-top: 4px; }
@media (max-width: 360px) { .qr-grid { grid-template-columns: 1fr; } .qr-btn.ghost { flex-basis: 88px; } .qr-preview { height: 120px; } }
</style>
