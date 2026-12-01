<script setup>
/**
 * 代理（虚拟店铺）管理
 * --------------------------------------------------------------------------
 * 代理不是另一份数据库，而是同一套数据的另一台终端：
 * - 商品、库存、价格都归店主，代理只能开单/挂单/看
 * - 代理端是同一个站点里的另一个页面（agent.html），店主复制链接发给代理就行
 * - 同一台设备/同一浏览器打开时，两边读写的是同一份数据（真共用）；
 *   换设备时给一个「本地入口 HTML」：里面内嵌整份数据，用 iframe 桥把数据
 *   写进对方浏览器的站点库，再自动跳到代理页（不用再手动导入）
 * - 代理页面里不出现成本与毛利（数据里有，只是不展示）
 * - 跨设备回流：代理导出店铺包 → 店主在「我的 → 导入店铺包」按店合并
 */
import { computed, ref, watch } from 'vue'
import { Popup, Button, Dialog } from '@varlet/ui'
import AppIcon from './AppIcon.vue'
import BrandLoading from './BrandLoading.vue'
import {
  state, agents, activeStore, isAgent, allow, createAgent, agentLinks,
  agentBootFile, exportAgentPack, downloadText, saveExportFile, tip, uploadAgentLinkPack, grantAgentShared
} from '../store/app'
import { holdTempAuto, releaseTempAuto } from '../store/temp-auto'
import { getTempConfig } from '../core/temp-config'

const props = defineProps({ show: Boolean, counts: { type: Object, default: null } })
const emit = defineEmits(['update:show'])

const form = ref({ name: '', ownerName: '' })
const working = ref('')
const packWorking = ref('')
/* 本次打开代理面板后已经复制过的链接：置灰到关闭面板重开为止，防止重复上传 */
const copied = ref({})
const linkOpen = ref(false)
const linkText = ref('')
const linkCopied = ref(false)
/* 打开代理面板时统计一次：代理 + 共享合计是否到 8 人，不在渲染时反复算。 */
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
  if (!v) {
    copied.value = {}
    linkOpen.value = false
  }
})
/* 【归属】-代理管理按店铺分：只列「当前这家店的代理」。
   代理是挂在某一家店下面的，跨店混在一起看会管理错对象（给别人的店建代理也点不着）。 */
const list = computed(() => {
  const sid = activeStore.value ? activeStore.value.id : ''
  return agents.value
    .filter(a => (!sid || a.parentStoreId === sid) && a.permission !== 'shared')
    .map(a => ({
      a,
      storeName: (state.collections.stores.find(s => s.id === a.parentStoreId) || {}).name || ''
    }))
})

function create () {
  if (!form.value.name.trim()) { tip('代理名称不能空'); return }
  const a = createAgent({ name: form.value.name, ownerName: form.value.ownerName, parentStoreId: activeStore.value && activeStore.value.id })
  if (a) {
    tip('已生成代理「' + a.name + '」，接着下载它的 HTML')
    form.value = { name: '', ownerName: '' }
    refreshMemberCounts()
  }
}

/** 每个代理两条链接：带代理包的（可直接下载）和带数据快照的（上传失败时兜底） */
function linksOf (agent, fileId, withData) {
  /* 普通链接不带整店快照：数据量大时不再为了复制一个短链接去序列化整库 */
  return agentLinks(agent.id, { fileId, data: !!withData }) || { plain: '', data: '', size: 0 }
}

function showLink (text, copiedOk) {
  linkText.value = text
  linkCopied.value = !!copiedOk
  linkOpen.value = true
}

function closeLink () { linkOpen.value = false }

async function copyModal () {
  const text = linkText.value || ''
  if (!text) return
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text)
      linkCopied.value = true
      tip('已复制到剪贴板')
      return
    }
    throw new Error('no clipboard')
  } catch (e) {
    /* 剪贴板不可用时选中文本，让用户长按/手动复制 */
    try {
      const el = document.querySelector('.agent-link-text')
      if (el) { el.focus(); el.select() }
      document.execCommand('copy')
      linkCopied.value = true
      tip('已复制到剪贴板')
    } catch (err) {
      linkCopied.value = false
      tip('请长按上面的链接手动复制')
    }
  }
}

async function writeClipboard (text) {
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('no clipboard')
    await navigator.clipboard.writeText(text)
    return true
  } catch (e) {
    return false
  }
}

async function copyLink (agent, withData) {
  if (!agent || working.value || copied.value[agent.id]) return
  /* 点击后立刻置灰：上传代理包期间和复制完成后都不允许再点，直到关闭面板重开 */
  copied.value = { ...copied.value, [agent.id]: true }
  working.value = agent.id
  let uploaded = null
  if (!withData) {
    holdTempAuto(60, 'share-link')
    try {
      uploaded = await uploadAgentLinkPack(agent.id)
    } catch (e) {
      /* 【失败不弹链接】-代理包没上传成功、或主文件没写成功，链接就是打不开的死链，
         以前会退成「带数据链接」再弹窗，用户以为发出去了，对方打开却是空店。
         这里直接报错并解锁按钮，让他重试，绝不弹可复制的链接。 */
      releaseTempAuto()
      copied.value = { ...copied.value, [agent.id]: false }
      working.value = ''
      tip('代理链接生成失败：' + (e && e.message ? e.message : '网络错误') + '，没有生成链接，请检查网络后重试', 'error')
      return
    }
    releaseTempAuto()
  }
  const l = linksOf(agent, uploaded && uploaded.file ? uploaded.file.id : '', withData)
  const text = withData ? (l.data || l.plain) : (uploaded ? l.plain : '')
  if (!text) {
    copied.value = { ...copied.value, [agent.id]: false }
    working.value = ''
    tip('链接生成失败，请重试')
    return
  }
  if (!props.show) { working.value = ''; return }
  const copiedOk = await writeClipboard(text)
  working.value = ''
  showLink(text, copiedOk)
  if (copiedOk) {
    tip(withData ? '带数据的链接已复制，发给代理首次打开用' : '代理链接已复制（含云群组 + 新代理包），旧代理包已失效')
  }
  /* 上传成功才走到这里；置灰直到重新打开代理面板 */
}

/** 跨设备首选：下载一个自带数据的本地 HTML，对方双击就能进代理页 */
function downloadBoot (agent) {
  const file = agentBootFile(agent.id)
  if (!file) { tip('生成失败：先确认代理还在'); return }
  const ok = downloadText(file.fileName, file.html, 'text/html')
  tip(ok
    ? '入口文件已下载，发给代理，用浏览器打开即可（数据会自动写进他的浏览器）'
    : '下载被浏览器拦住了，换个浏览器再试')
}

/** 备用：纯 JSON 店铺包（和「导出这家店」同一套结构），代理在自己的「我的」页导入即可 */
function downloadPack (agent) {
  if (!agent || packWorking.value) return
  const pack = exportAgentPack(agent.id)
  if (!pack) { tip('导出失败'); return }
  packWorking.value = agent.id
  const d = new Date().toISOString().slice(0, 10)
  const name = '代理店铺-' + agent.code + '-' + d + '.json'
  return (async () => {
    try {
      const r = await saveExportFile({ name, text: JSON.stringify(pack), mime: 'application/json' })
      if (!r.cloud && r.ok) tip('代理店铺包已下载，发给代理，在他的「我的 → 导入店铺包」里选这个文件')
      else if (!r.cloud && !r.ok) tip('下载被浏览器拦住了，可以打开「云导出」后再试')
      else if (r.cloud && r.ok) tip('代理店铺包已上传，复制结果里的链接发给代理')
    } finally {
      packWorking.value = ''
    }
  })()
}

/** 店主主动提升代理为共管：生成一份带 grant 的店铺包。
 *  普通全量包导入不会改角色；只有这份包能让代理升级。 */
async function promoteShared (agent) {
  if (working.value) return
  const answer = await Dialog({
    title: '把「' + agent.name + '」提升为共管？',
    message: '会生成一份「授权共管包」。对方导入这份包后，这家店才会从代理变成共管，能改商品和订单。'
      + '普通全量包导入不会自动升级。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '生成授权包',
    cancelButtonText: '取消'
  })
  if (answer !== 'confirm') return
  working.value = agent.id
  try {
    const g = grantAgentShared(agent.id)
    if (!g) return
    refreshMemberCounts()
    const d = new Date().toISOString().slice(0, 10)
    const out = await saveExportFile({ name: '授权共管-' + agent.code + '-' + d + '.json', text: JSON.stringify(g.pack), mime: 'application/json' })
    if (out.cloud && out.ok) tip('授权包已上传，复制结果里的链接发给该代理；导入后才会变成共管', 'success')
    else if (!out.cloud && out.ok) tip('授权包已下载，发给该代理导入；导入后才会变成共管', 'success')
    else if (!out.cloud && !out.ok) tip('下载被浏览器拦住了，打开「云导出」后再试', 'error')
  } catch (e) {
    tip('生成授权包失败：' + (e && e.message ? e.message : '未知错误'), 'error')
  } finally {
    working.value = ''
  }
}

function copy (text) {
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => tip('已复制'), () => tip('复制失败'))
  else tip(text)
}
</script>

<template>
  <var-popup :show="show" position="bottom" @update:show="v => emit('update:show', v)">
    <div class="sheet">
      <header class="sheet-head">
        <div>
          <b>代理代卖点</b>
          <div class="hint">同一套数据的另一台终端，只能卖、不能改货 · 代理+共享合计最多 8 人</div>
        </div>
        <button class="icon-btn" aria-label="关闭" @click="emit('update:show', false)"><AppIcon name="close" :size="18" /></button>
      </header>

      <div class="sheet-body">
        <div v-if="isAgent" class="banner">
          <AppIcon name="alert" :size="16" />你正处在代理模式，代理名单只有店主能改。
        </div>

        <template v-if="allow('agent:write')">
          <div class="field-label">新建一个代卖点</div>
          <div class="row-2">
            <input v-model="form.name" class="inp" placeholder="代理名，如 小刘夜市摊" />
            <input v-model="form.ownerName" class="inp" placeholder="对方称呼（可选）" />
          </div>
          <var-button type="primary" size="normal" block style="margin-top:10px" @click="create">
            <template #default><AppIcon name="plus" :size="16" /> 建代理</template>
          </var-button>
        </template>

        <div class="sec-head"><h2>已有代理</h2><div class="line" /><span class="hint">{{ (activeStore ? activeStore.name : '') }} · 代理 {{ shownCounts.agent }} · 共享 {{ shownCounts.shared }} / 8 人</span></div>
        <div class="card">
          <div v-for="x in list" :key="x.a.id" class="row" style="align-items:flex-start">
            <span class="ico"><AppIcon name="user" :size="18" /></span>
            <span class="txt">
              <b>{{ x.a.name }} <em v-if="x.a.permission === 'shared'" class="store-tag">已授权</em></b>
              <span>供货店：{{ x.storeName }} · 编号 <b class="mono" @click="copy(x.a.code)">{{ x.a.code }}</b></span>
              <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
                <button class="chip" :data-on="true" :disabled="working === x.a.id || copied[x.a.id]" @click="copyLink(x.a, false)">
                  <AppIcon name="link" :size="13" /> {{ working === x.a.id ? '正在上传代理包…' : (copied[x.a.id] ? '链接已复制' : '复制代理链接') }}
                </button>
                <button class="chip" :data-on="true" @click="downloadBoot(x.a)">
                  <AppIcon name="download" :size="13" /> 下载入口 HTML
                </button>
                <button class="chip" :disabled="packWorking === x.a.id" @click="downloadPack(x.a)">
                  <AppIcon name="download" :size="13" /> {{ packWorking === x.a.id ? '正在导出…' : '数据包' }}
                </button>
                <button v-if="allow('agent:write') && x.a.permission !== 'shared'" class="chip" @click="promoteShared(x.a)">
                  <AppIcon name="up" :size="13" /> 提升为共管
                </button>
                <button class="chip" @click="copy(x.a.code)">复制编号</button>
              </div>
            </span>
          </div>
          <div v-if="!list.length" class="empty">
            <b>这家店还没有代理</b>{{ activeStore ? activeStore.name : '' }} 名下没有代卖点；别的店的代理不会列在这里
          </div>
        </div>

        <div class="banner jade" style="margin-top:16px">
          <AppIcon name="link" :size="16" />
          <span>代理端是站点里的一个页面 <b>agent.html</b>。同设备直接发链接；换手机就发那个入口 HTML。</span>
        </div>
        <p class="hint" style="margin-top:10px;line-height:1.9">
          · <b>复制代理链接</b>：同一台设备/同一浏览器打开，两边读写同一份数据（代理卖一件，你这边库存就少一件）。<br>
          · <b>下载入口 HTML</b>：给<b>另一台手机</b>用。文件里内嵌整份数据，对方用浏览器打开时，页面会通过 iframe 把数据写进他浏览器里的站点存储，然后自动跳到代理页面——不用手动导入。<br>
          · <b>代理店铺包 .json</b>：只带这家店（店铺 + 挂载仓库 + 商品 + 订单），不含你的头像/主题设置。代理在他自己的「我的 → 导入店铺包」里选这个文件，就能接入这家店；本机已经有这家店时只合并数据，角色不变；本机没有就按代理包建成「代理店铺」。<br>
          · <b>全量包不会自动升级</b>：代理店导入普通店铺包/全量包，仍然只是代理、只能卖货；要变成共管，必须由店主在这个面板生成「授权共管包」。<br>
          · 代理端和你看的是同一套界面（收银/商品/订单/统计/我的），只是<b>成本、毛利、货值不显示</b>；<br>
          · 代理的单据会在他的订单页和操作日志里；要回流给你，让他在「我的 → 导出这家店」发回来，你导入同一家店就是一次数据更新。
        </p>
      </div>

      <!-- 上传代理包期间挡住重复点击：大店序列化+上传要几秒，不能让人以为没反应 -->
      <div v-if="working" class="sheet-busy">
        <div class="sheet-busy-box">
          <BrandLoading :size="46" />
          <b>正在生成代理链接…</b>
          <p class="hint">正在打包并上传，数据多时需要几秒，请别关页面</p>
        </div>
      </div>

      <div v-if="linkOpen" class="agent-link-mask" @click.self="closeLink">
        <div class="agent-link-box">
          <b>代理链接已生成</b>
          <p class="hint">{{ linkCopied ? '已放入剪贴板，可直接粘贴发给代理。' : '剪贴板不可用，请点下面「复制链接」，或长按文本框手动复制。' }}</p>
          <textarea class="inp agent-link-text" readonly :value="linkText"></textarea>
          <div class="agent-link-actions">
            <button class="chip" :data-on="true" @click="copyModal">复制链接</button>
            <button class="chip" @click="closeLink">关闭</button>
          </div>
          <p class="hint" style="margin:8px 0 0">关闭后本面板内该代理的「复制代理链接」仍保持置灰；关闭代理页面重新打开才可再次生成。</p>
        </div>
      </div>
    </div>
  </var-popup>
</template>

<style scoped>
.sheet { position: relative; display: flex; flex-direction: column; height: 88dvh; background: hsl(var(--hsl-body)); border-radius: 18px 18px 0 0; overflow: hidden; }
.sheet-head { display: flex; align-items: flex-start; justify-content: space-between; padding: 16px 16px 8px; }
.sheet-head b { font-size: 17px; }
.sheet-body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 16px calc(18px + env(safe-area-inset-bottom)); }
.inp { width: 100%; padding: 9px 11px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); font-size: 14px; }
.row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.mono { font-family: var(--mono); color: var(--jade); }
.store-tag { display: inline-block; margin-left: 5px; padding: 1px 5px; border-radius: 4px; font-size: 10px; font-style: normal; font-weight: 600; color: var(--jade); background: var(--jade-soft); vertical-align: 1px; }

.agent-link-mask { position: fixed; inset: 0; z-index: 20; background: rgba(0,0,0,.42); display: flex; align-items: center; justify-content: center; padding: 22px; }
.agent-link-box { width: min(520px, 94vw); background: var(--card); border-radius: 14px; padding: 16px; box-shadow: 0 12px 40px rgba(0,0,0,.2); }
.agent-link-box b { font-size: 16px; }
.agent-link-text { width: 100%; min-height: 110px; resize: vertical; margin-top: 8px; font-family: var(--mono, monospace); font-size: 12px; line-height: 1.5; word-break: break-all; }
.agent-link-actions { display: flex; gap: 8px; margin-top: 10px; }
.agent-link-actions .chip { flex: 1; }
/* 生成链接期间的挡板：底部弹层里绝对定位，不遮整屏，只挡住面板和底部导航 */
.sheet-busy { position: absolute; inset: 0; z-index: 25; background: color-mix(in srgb, var(--card) 86%, transparent); backdrop-filter: blur(3px); display: grid; place-items: center; }
.sheet-busy-box { display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; padding: 18px 22px; }
.sheet-busy-box b { font-size: 14px; }
.sheet-busy-box .hint { font-size: 11.5px; color: var(--mute); max-width: 220px; line-height: 1.6; }
</style>
