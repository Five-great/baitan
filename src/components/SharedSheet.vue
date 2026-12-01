<script setup>
/**
 * 共享店主管理
 * --------------------------------------------------------------------------
 * 共享店主 = 店主把这家店的“共同管理权”交给另一个账号：
 * - 不是代理：能改商品/库存/订单，界面按店主口径显示
 * - 也不是“我的店”：店铺归属仍是原店主，只是 coManaged=true
 * - 授权靠一份带 role-grant 的包；收回靠 role-revoke 包，对方导入后才降为代理
 *
 * 代理名单在 AgentSheet；这里只列 permission='shared' 的人，避免两套身份混在一起。
 */
import { computed, ref, watch } from 'vue'
import { Popup, Button, Dialog } from '@varlet/ui'
import AppIcon from './AppIcon.vue'
import BrandLoading from './BrandLoading.vue'
import {
  agents, activeStore, tip, createAgent, agentLinks, uploadAgentLinkPack,
  grantAgentShared, revokeAgentShared, saveExportFile
} from '../store/app'
import { holdTempAuto, releaseTempAuto } from '../store/temp-auto'

const props = defineProps({ show: Boolean, counts: { type: Object, default: null } })
const emit = defineEmits(['update:show'])

const form = ref({ name: '' })
const working = ref('')
const linkOpen = ref(false)
const linkText = ref('')
const linkCopied = ref(false)
/* 打开共享店主面板时统计一次：代理 + 共享合计，避免只显示共享数造成“还有 8 个名额”的误解。 */
const memberCounts = ref({ agent: 0, shared: 0 })
const shownCounts = computed(() => (props.counts ? props.counts : memberCounts.value))
function refreshMemberCounts () {
  const sid = activeStore.value ? activeStore.value.id : ''
  const list = agents.value.filter(a => a.parentStoreId === sid)
  memberCounts.value = {
    agent: list.filter(a => a.permission !== 'shared').length,
    shared: list.filter(a => a.permission === 'shared').length
  }
}

watch(() => props.show, v => {
  if (v) refreshMemberCounts()
  if (!v) { linkOpen.value = false; working.value = '' }
})

const list = computed(() => {
  const sid = activeStore.value ? activeStore.value.id : ''
  return agents.value
    .filter(a => a.parentStoreId === sid && a.permission === 'shared')
    .map(a => ({ a }))
})

function create () {
  if (!form.value.name.trim()) { tip('共享店主名称不能空'); return }
  const a = createAgent({ name: form.value.name, permission: 'shared' })
  if (a) {
    tip('已添加共享店主「' + a.name + '」，接着复制共享链接给他')
    form.value = { name: '' }
    refreshMemberCounts()
  }
}

async function copyText (text) {
  if (!text) return false
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch (e) {}
  return false
}

function showLink (text, copiedOk) {
  linkText.value = text
  linkCopied.value = !!copiedOk
  linkOpen.value = true
}

async function copyLink (agent) {
  if (!agent || working.value) return
  working.value = agent.id
  holdTempAuto(60, 'share-link')
  try {
    const up = await uploadAgentLinkPack(agent.id)
    /* 共享链接只取短链接；快照长链接在数据量大时会让复制按钮卡住 */
    const link = agentLinks(agent.id, { fileId: up && up.file ? up.file.id : '', data: false })
    const text = link && (link.plain || link.data)
    if (!text) { tip('共享链接生成失败，请重试', 'error'); return }
    const copiedOk = await copyText(text)
    showLink(text, copiedOk)
    tip(copiedOk ? '共享店主链接已复制' : '链接已生成，请手动复制')
  } catch (e) {
    /* 【失败不弹窗】-上传或主文件写入失败时不留死链，直接报错让店主重试 */
    linkOpen.value = false
    tip('共享链接没生成：' + (e && e.message ? e.message : '网络错误') + '，请检查网络后重试', 'error')
  } finally {
    releaseTempAuto()
    working.value = ''
  }
}

/** 重新生成授权包：对方本机已有代理店/占位店时，导入这个包才会翻成共管。 */
async function downloadGrant (agent) {
  if (!agent || working.value) return
  working.value = agent.id
  try {
    const r = grantAgentShared(agent.id)
    if (!r) return
    refreshMemberCounts()
    const d = new Date().toISOString().slice(0, 10)
    const out = await saveExportFile({ name: '授权共享-' + agent.code + '-' + d + '.json', text: JSON.stringify(r.pack), mime: 'application/json' })
    if (out.cloud && out.ok) tip('授权包已上传，复制结果里的链接发给对方', 'success')
    else if (!out.cloud && out.ok) tip('授权包已下载，发给对方导入', 'success')
    else if (!out.cloud && !out.ok) tip('下载被浏览器拦住，打开「云导出」后再试', 'error')
  } catch (e) {
    tip('生成授权包失败：' + (e && e.message ? e.message : '未知错误'), 'error')
  } finally { working.value = '' }
}

/** 收回共享：本机先降为代理；再生成收回包，对方导入后才会降权。 */
async function revoke (agent) {
  if (!agent || working.value) return
  const answer = await Dialog({
    title: '收回「' + agent.name + '」的共享权？',
    message: '会生成一份收回包；对方导入后，这家店会从共管降为代理（只能卖、不能改商品/订单）。不导入收回包，对方本机仍保留旧权限。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '收回并生成包',
    cancelButtonText: '取消'
  })
  if (answer !== 'confirm') return
  working.value = agent.id
  try {
    const r = revokeAgentShared(agent.id)
    if (!r) return
    refreshMemberCounts()
    const d = new Date().toISOString().slice(0, 10)
    const out = await saveExportFile({ name: '收回共享-' + agent.code + '-' + d + '.json', text: JSON.stringify(r.pack), mime: 'application/json' })
    if (out.cloud && out.ok) tip('已收回本机共享授权；收回包已上传，复制链接尽快发给对方导入', 'success')
    else if (!out.cloud && out.ok) tip('已收回本机共享授权；收回包已下载，尽快发给对方导入', 'success')
    else if (!out.cloud && !out.ok) tip('已收回本机授权，但收回包下载被拦；可打开「云导出」后重试', 'error')
  } catch (e) {
    tip('收回失败：' + (e && e.message ? e.message : '未知错误'), 'error')
  } finally { working.value = '' }
}

function copyCode (code) {
  copyText(code).then(ok => tip(ok ? '编号已复制' : code))
}
</script>

<template>
  <var-popup :show="show" position="bottom" @update:show="v => emit('update:show', v)">
    <div class="sheet">
      <header class="sheet-head">
        <div>
          <b>共享店主</b>
          <div class="hint">给另一个账号共同管理权；代理 + 共享店主合计最多 8 人</div>
        </div>
        <button class="icon-btn" aria-label="关闭" @click="emit('update:show', false)"><AppIcon name="close" :size="18" /></button>
      </header>

      <div class="sheet-body">
        <div class="banner">
          <AppIcon name="user" :size="16" />共享店主不是代理：代理只能卖，共享店主按店主权限操作；收回后对方降为代理只读。
        </div>

        <div class="field-label">直接添加共享店主</div>
        <input v-model="form.name" class="inp" placeholder="对方称呼，如 合伙人老李" />
        <var-button type="primary" size="normal" block style="margin-top:10px" @click="create">
          <template #default><AppIcon name="plus" :size="16" /> 添加共享店主</template>
        </var-button>

        <div class="sec-head"><h2>已授权共享店主</h2><div class="line" /><span class="hint">{{ activeStore ? activeStore.name : '' }} · 代理 {{ shownCounts.agent }} · 共享 {{ shownCounts.shared }} / 8 人</span></div>
        <div class="card">
          <div v-for="x in list" :key="x.a.id" class="row" style="align-items:flex-start">
            <span class="ico"><AppIcon name="user" :size="18" /></span>
            <span class="txt">
              <b>{{ x.a.name }} <em class="store-tag">共享店主</em></b>
              <span>编号 <b class="mono" @click="copyCode(x.a.code)">{{ x.a.code }}</b> · 成员码 <b class="mono">{{ x.a.memberCode || '待分配' }}</b>
                <span v-if="x.a.sharedAt"> · 授权于 {{ new Date(x.a.sharedAt).toLocaleDateString() }}</span>
              </span>
              <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
                <button class="chip" :data-on="true" :disabled="working === x.a.id" @click="copyLink(x.a)">
                  <AppIcon name="link" :size="13" /> {{ working === x.a.id ? '正在生成…' : '复制共享链接' }}
                </button>
                <button class="chip" :disabled="working === x.a.id" @click="downloadGrant(x.a)">
                  <AppIcon name="download" :size="13" /> 重发授权包
                </button>
                <button class="chip danger" :disabled="working === x.a.id" @click="revoke(x.a)">
                  <AppIcon name="trash" :size="13" /> 收回共享
                </button>
              </div>
            </span>
          </div>
          <div v-if="!list.length" class="empty">
            <b>还没有共享店主</b>只有你能添加；代理名单在「代理管理」里
          </div>
        </div>

        <p class="hint" style="margin-top:12px;line-height:1.9">
          · <b>复制共享链接</b>：带云群组 + 初始包 + role-grant；对方打开后若本机是代理店/占位店，会翻成共管。<br>
          · <b>重发授权包</b>：对方已经导入过但仍是代理时，用这个包重新授权；普通全量包不会升级。<br>
          · <b>收回共享</b>：生成本机收回 + role-revoke 包；对方必须导入这份包才会降为代理，网络那端不会自动失效。<br>
          · 共享店主在「我的 → 店铺与身份」里会显示为「共管」店铺；退出后本机数据清掉，但店主那边记录还在，可重新发链接。
        </p>
      </div>

      <div v-if="working" class="sheet-busy">
        <div class="sheet-busy-box">
          <BrandLoading :size="46" />
          <b>正在生成共享链接…</b>
          <p class="hint">正在打包并上传，数据多时需要几秒，请别关页面</p>
        </div>
      </div>

      <div v-if="linkOpen" class="link-mask" @click.self="linkOpen = false">
        <div class="link-box">
          <b>共享店主链接</b>
          <p class="hint">{{ linkCopied ? '已复制，可直接发给对方。' : '剪贴板不可用，请手动复制。' }}</p>
          <textarea class="inp link-text" readonly :value="linkText"></textarea>
          <div class="link-actions">
            <button class="chip" :data-on="true" @click="copyText(linkText).then(ok => { linkCopied = ok; tip(ok ? '已复制' : '请手动复制') })">复制链接</button>
            <button class="chip" @click="linkOpen = false">关闭</button>
          </div>
        </div>
      </div>
    </div>
  </var-popup>
</template>

<style scoped>
.sheet { position: relative; display: flex; flex-direction: column; height: 82dvh; background: hsl(var(--hsl-body)); border-radius: 18px 18px 0 0; overflow: hidden; }
.sheet-head { display: flex; align-items: flex-start; justify-content: space-between; padding: 16px 16px 8px; }
.sheet-head b { font-size: 17px; }
.sheet-body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 16px calc(18px + env(safe-area-inset-bottom)); }
.inp { width: 100%; padding: 9px 11px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); font-size: 14px; }
.mono { font-family: var(--mono); color: var(--jade); }
.store-tag { display: inline-block; margin-left: 5px; padding: 1px 5px; border-radius: 4px; font-size: 10px; font-style: normal; font-weight: 600; color: var(--jade); background: var(--jade-soft); vertical-align: 1px; }
.link-mask { position: fixed; inset: 0; z-index: 20; background: rgba(0,0,0,.42); display: flex; align-items: center; justify-content: center; padding: 22px; }
.link-box { width: min(520px, 94vw); background: var(--card); border-radius: 14px; padding: 16px; }
.link-text { width: 100%; min-height: 110px; margin-top: 8px; font-family: var(--mono, monospace); font-size: 12px; }
.link-actions { display: flex; gap: 8px; margin-top: 10px; }
.link-actions .chip { flex: 1; }
.sheet-busy { position: absolute; inset: 0; z-index: 25; background: color-mix(in srgb, var(--card) 86%, transparent); backdrop-filter: blur(3px); display: grid; place-items: center; }
.sheet-busy-box { display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; padding: 18px 22px; }
.sheet-busy-box b { font-size: 14px; }
.sheet-busy-box .hint { font-size: 11.5px; color: var(--mute); max-width: 220px; line-height: 1.6; }
</style>
