<script setup>
/**
 * 我的：设置 + 店铺/代理 + 数据流转
 * 主题三件套（颜色/夜间/字号）在这里改，App.vue 统一落到 document 上。
 */
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { Switch, Button, Dialog, Popup } from '@varlet/ui'
import AppIcon from '../components/AppIcon.vue'
import BrandMark from '../components/BrandMark.vue'
import BrandLoading from '../components/BrandLoading.vue'
import AgentSheet from '../components/AgentSheet.vue'
import SharedSheet from '../components/SharedSheet.vue'
import HelpSheet from '../components/HelpSheet.vue'
import HelpTip from '../components/HelpTip.vue'
import LoginSheet from '../components/LoginSheet.vue'
import QrCodeSheet from '../components/QrCodeSheet.vue'
import {
  state, activeStore, role, isAgent, agentProfile, stores, allow, setSetting, switchStore, saveStore, setStorePayQR, storePayQR, canEditGroupRules, canEditStoreRules, applyTempGroupPolicy,
  exportBundle, importBundle, exportSyncPack, importSyncPack, exportStorePackReady, importStorePack, exportAgentSalesPack, ensureAllShardsLoaded, storeScopeData,
  leaveSharedStore, leaveAgent, deleteStore, storeDeletePreview, setStoreSyncModes, syncModesOf,
  storageDetail, dropStaleDbs, compactData, rebuildDb, writeStats,
  resetDemo, saveExportFile, tip, touch, logs, migrateImagesToHost,
  expenses, saveExpense, removeExpense,
  identities, currentIdentity, switchIdentity, clearStoreData, clearDemoData,
  syncTempMainFile, writeTempMainFile, isTempMainFile, syncTempLedger, readTempLedger, tempUploadTag, tempMemberCode, dataRev,
  readTempMainCopies
} from '../store/app'
import { holdTempAuto, releaseTempAuto, waitTempAutoIdle, packToText, abortTempAutoForStore, runTempAutoOnce, packTargetsStore, retargetPackForStore, renewAheadMs, renewAheadForCfg } from '../store/temp-auto'
import { decodePack, stringifyAsync } from '../core/sync-codec'
import { THEME_COLORS, FONT_STEPS, ROLE } from '../core/schema'
import { storageUsage } from '../api'
import { authUser, authState, updateAuthNickname, MEMBER_LEVELS, MEMBER_ENABLED, currentLevel, refreshAuthProfile } from '../core/auth'
import { devMode, setDevMode } from '../core/devmode'
import { money, fmtTime, startOfDay } from '../core/units'
import { ledgerAckTime } from '../core/temp-ledger'
import { packageTag, legacyOwnPackage, parseFolderRedirect, tempFileLabel, folderRedirectTitle } from '../core/temp-package'
import { mergeMainCopies, mainPullState, OWNER_CODE } from '../core/temp-main'
import { compressImageFile, uploadToImgHost } from '../core/imgHost'
import { getTempConfig } from '../core/temp-config'
import {
  loadFolder as loadTempFolder,
  saveFolder as saveTempFolder,
  clearFolder as clearTempFolder,
  createFolder as createTempFolder,
  getFolder as getTempFolder,
  deleteFolder as deleteTempFolder,
  listFiles as listTempFiles,
  uploadStandaloneFile as uploadTempStandalone,
  deleteFile as deleteTempFile,
  renameFolder as renameTempFolder,
  fetchFileText as fetchTempFileText,
  nearTempExpiry,
  standaloneFileFromCode,
  folderShareText as tempFolderShareText,
  parseFolderShareText,
  tempRequestStats
} from '../core/tempfile'
import { ask } from '../core/ask'
import { EXPENSE_KINDS, EXPENSE_MODES, kindName as expKindName, modeName as expModeName, expensePreview, expensesInRange } from '../core/expenses'
import { currentBrandDomain } from '../core/domain'
import { publicDownloadUrl } from '../core/download-gateway'
import { nav, go, goWarehouse, withBusy } from '../store/nav'
import { loadManifest, preparePack, isReady as packReady, cachedKeySet, cachedSummary, clearCache as clearPackCache, playTokens } from '../core/voice-pack'
import { paidSentence } from '../core/money-speech'

const brandDomain = currentBrandDomain()
const agentOpen = ref(false)
const sharedOpen = ref(false)
/* 折叠分区：默认全收起来，页面先只露「身份 + 四个常用动作」，
   想改哪块再点开，手机上不用一路划过十几张卡。 */
const sec = ref({ stores: false, data: false, team: false, cash: false, cost: false, report: false, member: false, look: false, local: false })

/* ---------------- 语音播报（来源：系统语音 / 拼接语音包）----------------
   拼接包的音频放在线上（https://assets.fivecc.cn/83/audio/），App 只下载清单里
   用户选中的那一套；站点自带的 public/audio/manifest.json 只作兜底镜像。
   这里只做「清单 → 下载 → 就绪 → 试听 → 清理」，播放本身在 core/voice-pack，
   收银台调 store/app.js 的 speak()，两边共用同一份设置。 */
const voiceManifest = ref(null)
const voiceStore = ref({ packs: 0, bytes: 0 })
const voiceCached = ref(new Set())
const voiceTick = ref(0)               // 就绪状态是非响应式的，改完手动 +1 让界面刷新
const voiceBusy = ref('')              // 正在下载的 "语言/音色"
const voiceProgress = ref({ done: 0, total: 0, phase: '' })

/* 语音示例：按当前开关实时拼一句，用户不用真收一单才知道会多吵 */
const voiceDemo = computed(() => {
  const st = state.settings
  const head = st.voiceWithMethod !== false ? '微信收款¥15.00' : '收款¥15.00'
  if (st.voiceCat && st.voiceQty) return head + '，共计 2 类 3 件商品'
  if (st.voiceCat) return head + '，共计 2 类商品'
  if (st.voiceQty) return head + '，共计 3 件商品'
  return head
})
const voiceMode = computed(() => state.settings.voiceMode || 'system')
const voiceLangs = computed(() => (voiceManifest.value && voiceManifest.value.languages) || [])
const curLangId = computed(() => {
  const want = state.settings.voiceLang
  return voiceLangs.value.some(l => l.id === want) ? want : ((voiceLangs.value[0] && voiceLangs.value[0].id) || '')
})
const curVoices = computed(() => {
  const l = voiceLangs.value.find(x => x.id === curLangId.value)
  return (l && l.voices) || []
})
const curVoiceId = computed(() => {
  const want = state.settings.voiceVoice
  return curVoices.value.some(v => v.id === want) ? want : ((curVoices.value[0] && curVoices.value[0].id) || '')
})

/* 这套是不是已经在内存里能直接播 */
function voiceIsReady (v) {
  voiceTick.value
  return packReady(curLangId.value, v.id)
}
/* 刷新过页面后内存是空的，但音频还在 IndexedDB 里 —— 显示「已缓存」，点一下秒开 */
function voiceIsCached (v) {
  voiceTick.value
  return voiceCached.value.has(curLangId.value + '/' + v.id + '/' + v.v)
}
/* 缺词提示：核心 26 个词缺了会念错，可选的缺了只是少念 */
function missingTip (v) {
  const miss = (v.missingCore || []).length
  if (!miss) return ''
  return '缺 ' + miss + ' 个必需词，播放会跳过'
}

async function loadVoices () {
  try {
    voiceManifest.value = await loadManifest()
    voiceCached.value = await cachedKeySet()
    voiceStore.value = await cachedSummary()
  } catch (e) {
    voiceManifest.value = { languages: [] }
  }
}

function pickVoiceLang (id) {
  setSetting('voiceLang', id)
  /* 换方言时音色 id 很可能对不上，让它跟着回到新方言的第一套 */
  const l = voiceLangs.value.find(x => x.id === id)
  const vs = (l && l.voices) || []
  if (vs.length && !vs.some(v => v.id === state.settings.voiceVoice)) setSetting('voiceVoice', vs[0].id)
}

function pickVoice (id) {
  setSetting('voiceVoice', id)
  /* 主动选一套就等于确认用它：没下载就顺手开始下，别让人多点一次 */
  const v = curVoices.value.find(x => x.id === id)
  if (v && !voiceIsReady(v) && !voiceIsCached(v) && !voiceBusy.value) downloadVoice(v)
}

async function downloadVoice (v) {
  const key = curLangId.value + '/' + v.id
  voiceBusy.value = key
  voiceProgress.value = { done: 0, total: v.count || 0, phase: 'download' }
  try {
    const r = await preparePack(curLangId.value, v.id, p => { voiceProgress.value = p })
    voiceCached.value = await cachedKeySet()
    voiceStore.value = await cachedSummary()
    if (!r.ok) tip('这套语音包没准备好：' + (r.reason || '文件缺失'), 'error')
    else if ((r.missing || []).length) tip('下载完成，有 ' + r.missing.length + ' 个词缺失，播放时会跳过')
    else tip(r.fromCache ? '语音包已就绪' : '语音包下载完成')
  } catch (e) {
    tip('下载失败：' + (e && e.message ? e.message : e), 'error')
  }
  voiceBusy.value = ''
  voiceTick.value++
}

async function tryVoice (v) {
  if (!voiceIsReady(v)) {
    const key = curLangId.value + '/' + v.id
    voiceBusy.value = key
    const r = await preparePack(curLangId.value, v.id, p => { voiceProgress.value = p })
    voiceBusy.value = ''
    voiceTick.value++
    if (!r.ok) { tip('试听不了：' + (r.reason || '文件缺失'), 'error'); return }
    voiceCached.value = await cachedKeySet()
  }
  const toks = paidSentence(88.88, 'wechat', state.settings.voiceWithMethod !== false)
  const ok = await playTokens(toks, {
    lang: curLangId.value, voice: v.id,
    pauseMs: Number(state.settings.voicePause) || 380, gapMs: 45
  })
  if (!ok) tip('没播出来，看看这套是不是还缺文件', 'error')
}

async function clearVoices () {
  await clearPackCache()
  voiceCached.value = await cachedKeySet()
  voiceStore.value = await cachedSummary()
  voiceTick.value++
  tip('已清理本地语音包')
}

onMounted(loadVoices)

/* 会员等级：只读 Authing 的 customData.role，改完点刷新即可，不用重新登录 */
const level = computed(() => currentLevel())
async function refreshLevel () {
  const l = await refreshAuthProfile()
  tip('会员等级：' + l.name)
}
/* 数据区默认只露“云群组自动同步”；手动导入/导出/存储体检收进高级折叠 */
const dataAdv = ref(false)
/* 快捷动作「切换店铺」和店铺折叠区隔得远：点完把对应分区滚进视野并高亮一下，避免用户以为没反应 */
/* 用户层：Authing 邮箱登录（不登录也能开单） */
const loginOpen = ref(false)
/* 收款二维码：链接 + 上传都收进一个弹窗，收银台设置区只留一个入口 */
const qrOpen = ref(false)
/* 存储体检：默认不算（要遍历整个库），点开「数据同步与备份」里的按钮才按需跑 */
const detail = ref(null)
const busying = ref('')
/* 重建库要删库再新建：全程用全屏遮罩挡住，不给用户中途点别的入口的机会，
   同时在 beforeunload 上挂着，关页面会弹浏览器的"确认离开" */
const rebuild = ref({ on: false, title: '', text: '', pct: 0, step: 0, mode: 'rebuild' })
let unloadGuard = null
function holdPage (on) {
  if (on && !unloadGuard) {
    unloadGuard = e => { e.preventDefault(); e.returnValue = '正在整理数据，离开可能让库停在半完成状态'; return e.returnValue }
    window.addEventListener('beforeunload', unloadGuard)
  } else if (!on && unloadGuard) {
    window.removeEventListener('beforeunload', unloadGuard)
    unloadGuard = null
  }
}
onBeforeUnmount(() => {
  holdPage(false)
  if (tfClock) { clearInterval(tfClock); tfClock = 0 }
  window.removeEventListener('temp-folder-rotated', onFolderRotated)
  window.removeEventListener('temp-auto-status', onAutoStatus)
})

/* ---------- 通用全屏遮罩 ----------
   【界面】-凡是会锁住页面几百毫秒到十几秒的动作（清空、导入、导出、重建、压缩）都罩住整页：
   挡住 tabbar 与所有入口，给标题 + 一句话 + 进度条，并挂 beforeunload 防误关。 */
function showBusy (title, text, mode = 'spinner') {
  rebuild.value = { on: true, title, text, pct: mode === 'spinner' ? 40 : 0, step: 0, mode }
  holdPage(true)
}
function busyStep (text, pct) {
  rebuild.value = { ...rebuild.value, text, pct: Math.max(0, Math.min(99, pct)) }
}
function hideBusy () {
  holdPage(false)
  rebuild.value = { ...rebuild.value, on: false, pct: 0 }
}

async function loadDetail () {
  busying.value = 'detail'
  try { detail.value = await storageDetail() } catch (e) { detail.value = null; tip('读不出存储明细') }
  busying.value = ''
}

/** 当前库各集合的占比，取前 5 名 —— 手机上体积基本都是商品图/流水/日志撑起来的 */
const topCollections = computed(() => {
  if (!detail.value) return []
  const cur = detail.value.dbs.find(d => d.name === detail.value.current)
  if (!cur) return []
  return cur.keys.slice(0, 5).map(([k, b]) => ({ k, b }))
})
/* 本次打开写了多少次库：每写一次浏览器都会往文件里追加日志，这就是"数据没涨、数字在涨"的来源 */
const writeInfo = computed(() => {
  const w = writeStats()
  if (!w.count) return ''
  return '本次打开已写库 ' + w.count + ' 次（收一单算 1 次）；每次提交都会留下一点日志，属于正常开销'
})
/* 浏览器给的分项（indexedDB / caches / localStorage…）：能看出是不是缓存也占了地方 */
const usageBreakdown = computed(() => {
  const d = usage.value && usage.value.estimate && usage.value.estimate.usageDetails
  if (!d) return ''
  return ' · ' + Object.keys(d).map(k => k + ' ' + fmtBytes(d[k])).join(' / ')
})
const staleDbs = computed(() => {
  if (!detail.value) return []
  return detail.value.dbs.filter(d => d.name !== detail.value.current)
})

async function doCompact () {
  busying.value = 'compact'
  const r = await compactData()
  busying.value = ''
  await loadUsage()
  detail.value = null
  tip('已压缩：' + (r.imgCount ? r.imgCount + ' 张图收小、省 ' + r.savedKb + ' KB' : '没有需要压缩的图') + (r.dup ? '，合并 ' + r.dup + ' 条重复库存' : ''))
}

/**
 * 重建当前库：编译器/浏览器删数据不缩文件，2.6MB 里可能只有 300KB 是真数据。
 * 重建 = 数据原样搬去一个新库、丢掉旧文件的空洞。做完刷新页面才算真正落盘。
 */
async function doRebuild () {
  const answer = await Dialog({
    title: '重建数据库？',
    message: '做法：先把数据原样写进一个新库 → 逐集合校验条数 → 校验通过才把指针切过去，旧库随后自动删掉。\n'
      + '好处：中途断电、关页面、写失败都不会丢数据 —— 旧库一直没被动过，下次打开还是原来那份。\n'
      + '整个过程几秒，页面会全屏锁住，结束后自动刷新。',
    confirmButton: true, cancelButton: true,
    confirmButtonText: '重建并刷新', cancelButtonText: '算了'
  })
  if (answer !== 'confirm') return
  busying.value = 'rebuild'
  rebuild.value = { on: true, title: '正在重建数据库', text: '准备中…', pct: 0, step: 0, mode: 'rebuild' }
  holdPage(true)
  const started = Date.now()
  try {
    await rebuildDb((step, pct, text) => {
      rebuild.value = { ...rebuild.value, step, pct: Math.min(99, pct), text }
    })
    rebuild.value = { ...rebuild.value, pct: 100, text: '整理完成，马上刷新' }
    /* 库小的时候重建可能一秒内就完，进度条一闪而过反而让人以为没执行 —— 至少露 1.2 秒 */
    const left = Math.max(0, 1200 - (Date.now() - started))
    await new Promise(r => setTimeout(r, left + 260))
    holdPage(false)
    location.reload()
  } catch (e) {
    holdPage(false)
    busying.value = ''
    rebuild.value = { ...rebuild.value, on: false }
    tip('重建失败（数据还在原处）：' + (e && e.message ? e.message : '未知错误'), 'error')
  }
}

async function doDropStale () {
  const answer = await Dialog({
    title: '清理 ' + staleDbs.value.length + ' 个旧库？',
    message: '这些是换配置档/清空数据后留下的旧数据库，里面是以前那份数据，清掉不影响现在这份。',
    confirmButton: true, cancelButton: true,
    confirmButtonText: '清理旧库', cancelButtonText: '算了'
  })
  if (answer !== 'confirm') return
  rebuild.value = { on: true, title: '正在清理旧库', text: '删掉别的配置档留下的数据库', pct: 30, step: 0, mode: 'spinner' }
  holdPage(true)
  try {
    const r = await dropStaleDbs()
    detail.value = null
    await loadUsage()
    tip('已清理 ' + (r.dropped || 0) + ' 个旧库')
  } finally {
    holdPage(false)
    rebuild.value = { ...rebuild.value, on: false }
  }
}
/* ---------- 开发模式 ----------
   现场是手机、没有电脑接调试器：连续点 6 次页脚的品牌 Logo（每次间隔不超过 2.5 秒）
   弹出确认，开启后右下角出现 DEV 按钮，点开就是手机控制台。
   反过来点「关闭开发模式」就能收起，状态存在本机。 */
const devTapCount = ref(0)
const devTapAt = ref(0)
async function tapDevTrigger () {
  const now = Date.now()
  if (now - devTapAt.value > 2500) devTapCount.value = 0
  devTapAt.value = now
  devTapCount.value++
  if (devTapCount.value < 6) return
  devTapCount.value = 0
  if (devMode.value) {
    await Dialog({
      title: '关闭开发模式？',
      message: '关闭后右下角的 DEV 按钮和手机控制台都会收起来，已经记录的报错也会清掉。',
      confirmButton: true,
      cancelButton: true,
      confirmButtonText: '关闭',
      cancelButtonText: '继续保留'
    }).then(v => { if (v === 'confirm') { setDevMode(false); tip('已关闭开发模式') } })
    return
  }
  const ans = await Dialog({
    title: '开启开发模式？',
    message: '开启后右下角会出现一个 DEV 小按钮，点开是手机控制台：能看到页面里的日志、警告和报错，'
      + '排查问题时可以复制出来发给技术。平时不用可以再点 6 次 Logo 关掉。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '开启',
    cancelButtonText: '不用了'
  })
  if (ans === 'confirm') { setDevMode(true); tip('开发模式已开启，右下角 DEV 按钮可打开控制台') }
}

/* ---------------- 杂费与摊位费 ---------------- */
function ymd (t) {
  const d = new Date(t)
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}
function blankExpense () {
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth(), 1)
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  /* 默认就按「这个月的摊位费」预填：开始=月初，结束=月末，少点几次日期 */
  return {
    id: '', kind: 'stall', name: '', amount: '', mode: 'spread',
    from: ymd(first), to: ymd(last), note: ''
  }
}
/* 常用金额：点一下直接填，摊主不用掏计算器 */
const EXP_QUICK_AMOUNTS = [10, 20, 50, 100, 200, 500]
const expKindMeta = computed(() => EXPENSE_KINDS.find(k => k.key === expForm.value.kind) || EXPENSE_KINDS[0])
const expNamePlaceholder = computed(() => {
  const f = expForm.value
  const d = f.from ? new Date(f.from + 'T00:00:00') : new Date()
  return '给这笔起个名，例如「' + (d.getMonth() + 1) + ' 月' + expKindMeta.value.name + '」'
})
/** 记录人文字：新数据带 createdBy；老数据没有就按「店主」显示 */
function expRecorderText (e) {
  const c = (e && e.createdBy) || {}
  const role = c.role === 'agent' ? '代理' : (c.role === 'shared' ? '共享店主' : '店主')
  const name = c.name || (c.role === 'agent' ? '代理' : '店主')
  if (!name) return role
  /* 名字里已经写了身份（如「我（店主）」）就不再重复后缀 */
  if (name.indexOf(role) >= 0 || name.indexOf('店主') >= 0) return name
  return name + '（' + role + '）'
}
const editingExpense = computed(() => expenses.value.find(e => e.id === expEditId.value) || null)
/* 杂费默认只占三行，避免把「我的」页拉得很长；更多记录放到弹层里按时间倒序看。 */
const latestExpenses = computed(() => (expenses.value || []).slice(0, 3))
const expAllOpen = ref(false)
function openAllExpenses () { expAllOpen.value = true }
function editExpenseFromAll (e) { expAllOpen.value = false; editExpense(e) }
function pickExpKind (k) {
  expForm.value.kind = k.key
  /* 切到「摊位费」且日期还是默认整月时不用动；切到一次性类目时把结束日拉回开始日，少填一个日期 */
  if (k.key !== 'stall' && expForm.value.mode === 'spread' && expForm.value.from === expForm.value.to) return
}
const expForm = ref(blankExpense())
const expOpen = ref(false)
const expEditId = ref('')
function newExpense () {
  if (!activeStore.value) { tip('先选一家店铺'); return }
  expForm.value = blankExpense()
  expEditId.value = ''
  expOpen.value = true
}
function editExpense (e) {
  expForm.value = {
    id: e.id, kind: e.kind || 'other', name: e.name || '', amount: String(e.amount || ''),
    mode: e.mode || 'spread', from: ymd(e.from || e.at || Date.now()), to: ymd(e.to || e.from || e.at || Date.now()), note: e.note || ''
  }
  expEditId.value = e.id
  expOpen.value = true
}
/* 表单里的实时提示：这笔会摊成每天多少、覆盖多少天 */
const expHint = computed(() => {
  const f = expForm.value
  const amount = Number(f.amount) || 0
  if (!amount) return '填上金额，这里会算好每天摊多少钱'
  const pv = expensePreview({ amount, mode: f.mode, from: startOfDay(new Date(f.from + 'T00:00:00')), to: startOfDay(new Date((f.mode === 'once' ? f.from : f.to) + 'T00:00:00')) })
  if (f.mode === 'spread') return '分到 ' + pv.days + ' 天里：每天 ' + money(pv.perDay) + '，合计 ' + money(pv.total)
  if (f.mode === 'daily') return '按天算：每天 ' + money(pv.perDay) + '，' + pv.days + ' 天一共 ' + money(pv.total)
  return '只算 ' + f.from + ' 这一天，不往后摊'
})
function submitExpense () {
  const f = expForm.value
  if (!Number(f.amount)) { tip('先填金额'); return }
  const from = startOfDay(new Date(f.from + 'T00:00:00'))
  const to = startOfDay(new Date((f.mode === 'once' ? f.from : f.to) + 'T00:00:00'))
  /* 没起名就自动用「11 月摊位费」这种名字，省一步输入 */
  const autoName = (f.from ? (new Date(f.from + 'T00:00:00').getMonth() + 1) : (new Date().getMonth() + 1)) + ' 月' + expKindMeta.value.name
  const row = saveExpense({ id: expEditId.value || undefined, kind: f.kind, name: f.name.trim() || autoName, amount: Number(f.amount), mode: f.mode, from, to, note: f.note.trim() })
  if (row) { expOpen.value = false; tip(expEditId.value ? '已更新' : '记好了') }
}
async function delExpense (e) {
  const ok = await ask({ title: '删掉这笔杂费？', message: (e.name || expKindName(e.kind)) + ' ' + money(e.amount) + '，删掉后统计里的净利会跟着变。', confirmText: '删除' })
  if (!ok) return
  if (removeExpense(e.id)) tip('已删除')
}
/* 本月（或当前范围）摊到的杂费合计，页面上给个总 */
const costMonth = computed(() => {
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).getTime()
  return expensesInRange(expenses.value, first, last)
})

function toggle (k) { sec.value[k] = !sec.value[k] }
/* 【界面】-危险动作收进「⋯」菜单：切换店铺/身份这类高频、无害的动作留在行上，
   删除/退出这种不可逆的放到二级菜单里，避免手指一滑就点掉一家店。 */
const menu = ref({ show: false, title: '', sub: '', items: [] })
function openMenu (title, sub, items) { menu.value = { show: true, title, sub, items } }
function runMenu (item) {
  menu.value.show = false
  /* 延一帧再执行：菜单还没收起就弹确认框，手机上会两个弹层打架 */
  setTimeout(() => { item.run() }, 80)
}
function storeOps (st) {
  const items = []
  if (!(store.value && store.value.id === st.id) && !st.asAgent && allow('store:write')) {
    items.push({ label: '切换到这个店铺', desc: '把收银、商品、订单都切到这家店', run: () => pickStore(st) })
  }
  if (st.mine === false && !st.asAgent && allow('store:write')) {
    items.push({ label: '退出共享', danger: true, desc: '这家店和它的数据会从本机删掉，像没来过一样', run: () => quitStore(st) })
  }
  /* 【规则】-示例店随时能删；自己建的店必须留一家，免得删完没地方记账 */
  const ownCount = stores.value.filter(x => x.mine !== false && !x.asAgent && !x.sample).length
  const canDel = st.mine && !st.asAgent && allow('store:write') &&
    (st.sample ? ownCount >= 1 : ownCount > 1)
  if (canDel) {
    items.push({ label: '删除店铺', danger: true, desc: st.sample ? '示例店删掉不影响你自己的账本' : '先把店内货物退回挂载仓库，再删掉这家店', run: () => delStore(st) })
  }
  return items
}
async function openStoreMenu (st) {
  await ensureAllShardsLoaded()
  const items = storeOps(st)
  if (!items.length) { tip('这家店没有可操作的项'); return }
  openMenu(st.name, st.asAgent ? '代理店铺 · 只读' : (st.mine === false ? '共享店主 · 共管店铺' : '自己建的店铺'), items)
}
function openIdentityMenu (it) {
  const items = []
  if (it.kind === 'agent') {
    items.push({ label: '退出代理', danger: true, desc: '删掉这个代理身份和它代卖的店，只保留自己的店', run: () => quitAgent(it) })
  }
  if (currentIdentity.value !== it.id) {
    items.unshift({ label: '切换到这个身份', desc: '店主看全部；代理只读、不显示成本与毛利', run: () => useIdentity(it.id) })
  }
  if (!items.length) { tip('没有可操作的项'); return }
  openMenu(it.name, it.sub, items)
}

const avatarOpen = ref(false)
const helpOpen = ref(false)
/* 有没有示例店：有就只给「去掉」，没有就只给「恢复」，避免两个按钮同时摆着让人犹豫 */
const hasSample = computed(() => stores.value.some(s => s.sample))
/* 交流群与打赏：官方图固定在这几个地址，换图只改这里 */
const COMMUNITY_QR = 'https://assets.fivecc.cn/83/community.jpg'
const REWARD_WECHAT = 'https://assets.fivecc.cn/wexincode.png'
const REWARD_ALIPAY = 'https://assets.fivecc.cn/zfbcode.png'
const supportOpen = ref('')
const avatarUrl = ref('')
const usage = ref(null)
const newStoreName = ref('')
const report = ref('')
const importing = ref(false)
/** 导出按钮状态：云导出上传期间置灰并改文案，避免大包重复点 */
const exportingKind = ref('')
/* 微信内置浏览器会拦掉 <a download> 和文件选择，这里先判断出来，好提示用户去浏览器 */
const inWeChat = /MicroMessenger/i.test(navigator.userAgent || '')

const store = computed(() => activeStore.value)
/** 首页 hero 的「商品 / 订单」只算当前这家店，不再把别家店的历史算进来。
    走 storeScopeData 同一套口径（含挂在店内/仓库的库存商品），避免和导出口径不一致。 */
const heroStats = computed(() => {
  const sid = store.value && store.value.id
  if (!sid) return { products: 0, orders: 0 }
  const scope = storeScopeData(sid)
  if (!scope || !scope.data) return { products: 0, orders: 0 }
  return { products: (scope.data.products || []).length, orders: (scope.data.orders || []).length }
})
const isSharedOwner = computed(() => !!(store.value && store.value.mine === false && store.value.coManaged && !store.value.asAgent))
/* 代理视角只允许看当前代理店 + 本机自己的店；自己的店要能被点着切回去 */
const visibleStores = computed(() => {
  const all = stores.value || []
  if (allow('store:write')) return all
  const cur = store.value
  if (!cur) return []
  return all.filter(s => s.id === cur.id || (!s.asAgent && (s.mine || s.coManaged)))
})
/** 这家店的对账方式（可多选）：auto=自动云对账 / manual=手动云对账 / file=文件对账 */
const syncModes = computed(() => syncModesOf(store.value))
/* 折扣下限：云群组里统一看当前店铺记录里的值（由创建者发布并合并进来）。
   没有店铺记录时才退回本机设置；不再按「代理/店主」分两套口径。 */
const discountFloor = computed(() => {
  const st = store.value
  const v = st && Number(st.minDiscount) >= 1 ? st.minDiscount : state.settings.minDiscount
  return Number(v) || 8
})
/* 当前设备能不能改这家店的经营规则：折扣、收款码、对账方式都以店主为基准，
   共享店铺者（共管）同样能改；代理只读。 */
const canEditCloudRules = computed(() => canEditStoreRules(store.value && store.value.id))
const cloudRulesHint = computed(() => {
  if (isAgent.value) return '代理只读'
  if (!canEditCloudRules.value) return '只读'
  return isSharedOwner.value ? '共享店铺可改' : '店主设定'
})
/* 折扣尺：7 折在左、10 折原价在右；fill 表示从最低档走到当前选择 */
const discountSteps = [7, 7.5, 8, 8.5, 9, 9.5, 10]
const discountFill = computed(() => {
  const p = Math.min(100, Math.max(0, ((Number(discountFloor.value) - 7) / 3) * 100))
  return p + '%'
})
const discountExample = computed(() => Math.round(100 * Number(discountFloor.value) / 10))
const hasSyncMode = m => syncModes.value.includes(m)
const cloudOn = computed(() => hasSyncMode('auto') || hasSyncMode('manual'))
const syncModesShort = computed(() => ['auto', 'manual', 'file']
  .filter(m => syncModes.value.includes(m))
  .map(m => (m === 'auto' ? '自动云' : m === 'manual' ? '手动云' : '文件'))
  .join(' + '))
/* 手动云对账次数：1 小时内最多 10 次操作；上传算 1 次、下拉算 1 次，点「立即对账」= 上传 + 下拉算 2 次。
   两次独立操作至少隔 40 秒，防止连点把 tempfile 配额打满；「立即对账」是一次完整操作，不拆开等。 */
const MANUAL_LIMIT = 10
const MANUAL_WINDOW_MS = 60 * 60 * 1000
function manualOpsUsed () {
  const list = (tf.value && Array.isArray(tf.value.manualOps)) ? tf.value.manualOps : []
  const since = Date.now() - MANUAL_WINDOW_MS
  return list.filter(t => Number(t) > since)
}
const manualOpsLeft = computed(() => Math.max(0, MANUAL_LIMIT - manualOpsUsed().length))
function consumeManualOps (n = 1) {
  const used = manualOpsUsed()
  const gapSec = Number(tempCfg.value.manualIntervalSeconds) || 0
  const lastAt = used.length ? Math.max(...used.map(Number)) : 0
  const waitMs = gapSec * 1000 - (Date.now() - lastAt)
  if (lastAt && waitMs > 0) {
    tip('两次上传 / 下拉至少间隔 ' + gapSec + ' 秒，还剩 ' + Math.ceil(waitMs / 1000) + ' 秒', 'info')
    return false
  }
  if (used.length + n > MANUAL_LIMIT) {
    const oldest = Math.min(...used)
    const mins = Math.max(1, Math.ceil((oldest + MANUAL_WINDOW_MS - Date.now()) / 60000))
    tip('手动云对账 1 小时最多 ' + MANUAL_LIMIT + ' 次（上传和下拉各算 1 次），还剩 ' + Math.max(0, MANUAL_LIMIT - used.length) + ' 次；约 ' + mins + ' 分钟后恢复', 'error')
    return false
  }
  if (tf.value) {
    tf.value.manualOps = [...used, ...Array.from({ length: n }, () => Date.now())].slice(-MANUAL_LIMIT * 2)
    saveTempFolder(store.value.id, tf.value)
  }
  return true
}
/* 统一时间格式：M-D HH:mm */
function fmtClock (ts) {
  const d = new Date(Number(ts) || 0)
  return (d.getMonth() + 1) + '-' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}
/* 上次「开始」时间：按开始排下一轮，显示完成时间会让节奏看起来总在往后漂 */
const autoLastText = computed(() => {
  const at = Number(tf.value && (tf.value.lastRunStartedAt || tf.value.lastAutoAt)) || 0
  if (!at) return '还没跑过'
  return fmtClock(at)
})
const autoRunStartText = computed(() => {
  const at = Number(tf.value && tf.value.syncStartedAt) || 0
  return at ? fmtClock(at) : ''
})
/** 云群组本地记录：最近一次真的读过主文件的时间 */
const cloudCheckedText = computed(() => {
  const at = Number((tf.value && tf.value.cloudCheckedAt) || ((tf.value && tf.value.cloudFolder && tf.value.cloudFolder.fetchedAt)) || 0)
  if (!at) return '还没检查'
  const d = new Date(at)
  const today = new Date()
  const sameDay = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate()
  const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
  return sameDay ? '今天 ' + hm : (d.getMonth() + 1) + '-' + d.getDate() + ' ' + hm
})
const cloudMembersText = computed(() => {
  const n = Number((tf.value && tf.value.cloudFolder && tf.value.cloudFolder.members) || 0)
  return n ? n + ' 位成员' : '成员信息待同步'
})
const autoNextText = computed(() => {
  const at = Number(tf.value && (tf.value.lastRunStartedAt || tf.value.syncStartedAt || tf.value.lastAutoAt)) || 0
  if (!at) return '马上跑第一轮'
  const next = at + tempCfg.value.autoSyncMinutes * 60 * 1000
  const left = next - Number(tfNow.value)
  if (left <= 0) return '这一轮马上开始'
  const mins = Math.ceil(left / 60000)
  return fmtClock(next).slice(-5) + '（' + mins + ' 分钟后）'
})
async function toggleSyncMode (mode) {
  if (!store.value) { tip('先选一家店铺'); return }
  const cur = syncModes.value.slice()
  let next = cur.includes(mode) ? cur.filter(m => m !== mode) : [...cur, mode]
  /* 开「自动云对账」时默认把「手动云对账」一起打开：
     自动负责后台每 15 分钟一轮，手动留着现场随时点「立即对账」，两种不冲突。 */
  if (mode === 'auto' && !cur.includes('auto') && !next.includes('manual')) next.push('manual')
  if (!next.length) { tip('至少要留一种对账方式'); return }
  /* 关掉自动云对账时先中断这一轮，避免刚点完后台又跑一遍 */
  if (cur.includes('auto') && !next.includes('auto')) {
    try { abortTempAutoForStore(store.value.id, 'sync-mode-off') } catch (e) {}
  }
  if (setStoreSyncModes(store.value.id, next)) {
    /* 动态调整：刚打开自动云对账就立刻补一轮，不用干等一刻钟 */
    if (!cur.includes('auto') && next.includes('auto')) {
      setTimeout(() => { try { runTempAutoOnce() } catch (e) {} }, 300)
    }
    const on = next.includes(mode)
    tip(on ? '已开启「' + (mode === 'auto' ? '自动云对账' : mode === 'manual' ? '手动云对账' : '文件对账') + '」'
      : '已关闭「' + (mode === 'auto' ? '自动云对账' : mode === 'manual' ? '手动云对账' : '文件对账') + '」')
  }
}
/* 代理/共享人数只在页面打开或点开对应面板时统计一次，不在渲染过程中反复算。 */
const collabCounts = ref({ agent: 0, shared: 0 })
function refreshCollabCounts () {
  const sid = store.value ? store.value.id : ''
  const list = (state.collections.agents || []).filter(a => a.parentStoreId === sid)
  collabCounts.value = {
    agent: list.filter(a => a.permission !== 'shared').length,
    shared: list.filter(a => a.permission === 'shared').length
  }
}
/* 打开面板时不仅数本机 agents，还从当前云群组主文件补一次：
   换设备/别人建的代理可能只在主文件里，本机列表没有。 */
async function refreshCollabCountsFromMain () {
  refreshCollabCounts()
  const st = store.value
  if (!st) return
  const cfg = tf.value || loadTempFolder(st.id)
  if (!cfg || !cfg.folderId) return
  try {
    const remote = await readTempMainCopies(cfg, { skipCodes: [tempMemberCode(st.id)], reason: '统计成员人数' })
    const main = mergeMainCopies((remote && remote.copies) || [])
    if (!main) return
    const byCode = new Map()
    for (const a of (state.collections.agents || [])) {
      if (a.parentStoreId !== st.id) continue
      const code = String(a.memberCode || a.code || '').toLowerCase()
      if (code) byCode.set(code, a.permission === 'shared' ? 'shared' : 'agent')
    }
    for (const a of (main.agents || [])) {
      if (a.parentStoreId && a.parentStoreId !== st.id) continue
      const code = String(a.memberCode || a.code || '').toLowerCase()
      if (code) byCode.set(code, a.permission === 'shared' ? 'shared' : 'agent')
    }
    /* 新主文件有 agents 名单，以名单为准，避免 members 里历史成员把人数算多；
       老主文件没有 agents 时才退回 members。 */
    if (!Array.isArray(main.agents)) {
      for (const [code, mem] of Object.entries(main.members || {})) {
        if (code === 'o01') continue
        if (mem.storeId && mem.storeId !== st.id) continue
        if (mem.role === 'agent' || mem.role === 'shared') byCode.set(code, mem.role)
      }
    }
    let agent = 0, shared = 0
    for (const role of byCode.values()) {
      if (role === 'shared') shared++
      else if (role === 'agent') agent++
    }
    collabCounts.value = { agent, shared }
  } catch (e) {}
}
function openAgentPanel () { refreshCollabCountsFromMain(); agentOpen.value = true }
function openSharedPanel () { refreshCollabCountsFromMain(); sharedOpen.value = true }

/* ---------- 操作日志 ----------
   日志本来就在写（addLog），只是以前没地方看。这里给最近 6 条 + 一个全量弹层。 */
const logOpen = ref(false)
/* 日志全量保留之后可能有上千条：弹层先渲染 80 条，点按钮再追加，
   避免一次挂几千个节点把手机卡住 */
const logLimit = ref(80)
const shownLogs = computed(() => scopedLogs.value.slice(0, logLimit.value))
/* 【归属】-日志范围：只显示「当前店铺」+ 无店铺归属的系统/同步日志。
   别的店的日志留在库里（合并别人数据后仍在），但不在这一页混着看，
   需要跨店回溯时切到那家店再展开日志。 */
/* 【批量日志展示】-旧版本一次批量入库/盘点会给每款各写一条单品日志，再写一条「N 款」汇总。
   流水必须留着（对账要用），但日志页不该一款一条地刷屏：
   先收集所有「批量汇总」日志里的 opIds，再把只指向其中一条流水的单品日志在展示层过滤掉。
   新版本的批量操作已直接静默单品日志，这里主要是兼容历史数据。 */
const scopedLogs = computed(() => {
  const batchOps = new Set()
  for (const l of logs.value) {
    if (l.type !== 'stock' || !Array.isArray(l.opIds) || !l.opIds.length) continue
    if (!/款/.test(l.text || '')) continue
    l.opIds.forEach(id => batchOps.add(id))
  }
  return logs.value.filter(l => {
    if (l.type !== 'stock' || !l.refId) return true
    if (!Array.isArray(l.opIds) || l.opIds.length !== 1) return true
    return !batchOps.has(l.opIds[0])
  })
})
const recentLogs = computed(() => scopedLogs.value.slice(0, 6))
/* 日志里的仓库/店铺名字：合并别人数据后也能显示成「小刘代卖点 · 主仓 · 家里」 */
/** 【体积】-日志只做订单映射：结算过的单在日志里只留一句摘要，
    想知道这单具体卖了什么，点一下这行就跳到那张订单的详情（不把商品清单抄进日志） */
/**
 * 日志点进去看哪儿：
 *  · 订单类（结算/改单/作废/挂单）→ 订单详情，看整单；
 *  · 仓库类（调拨/退仓/盘点）→ 仓库页，并且直接打开那条库存流水
 *    （日志里只留一句摘要，事实在流水上：谁、从哪到哪、动了多少）。
 */
function logTarget (l) {
  if (!l) return ''
  if (l.refId && (state.collections.orders || []).some(o => o.id === l.refId && !o.voided)) return 'order'
  if (l.warehouseId && (state.collections.warehouses || []).some(w => w.id === l.warehouseId)) return 'wh'
  return ''
}
/** 大数据时全量日志要遍历几万条：先亮遮罩再算，避免点完像死机 */
function openLogs () {
  return withBusy('正在整理操作日志…', async () => { logOpen.value = true }, { immediate: true, min: 260 })
}
/** 日志"再看 80 条"：大数据下取 + 渲染会有停顿，立刻给遮罩并至少停留一下 */
function loadMoreLogs () {
  return withBusy('正在加载更多日志…', async () => {
    logLimit.value += 80
    await new Promise(r => setTimeout(r, 20))
  }, { immediate: true, min: 300 })
}
function openAllLogs () {
  return withBusy('正在打开全部日志…', async () => {
    logLimit.value = 80
    logOpen.value = true
  }, { immediate: true, min: 260 })
}

function openLogRow (l) {
  /* 日志跳订单/仓库都要重算列表，大库会明显停顿：统一先罩住再跳 */
  const t = logTarget(l)
  const text = t === 'wh' ? '正在定位这条库存流水…' : '正在打开这张订单…'
  return withBusy(text, async () => { openLogRowNow(l) }, { immediate: true, min: 320 })
}
function openLogRowNow (l) {
  const t = logTarget(l)
  if (t === 'order') {
    nav.pendingOrderId = l.refId
    go('orders')
    logOpen.value = false
    return
  }
  if (t === 'wh') {
    const opId = (Array.isArray(l.opIds) && l.opIds[0]) || ''
    goWarehouse(l.warehouseId, opId)
    logOpen.value = false
  }
}
/** 只有确实能跳到东西时才做得可点（别人的日志指向本机没有的店/仓，就只当纯文字） */
function logClickable (l) {
  return !!logTarget(l)
}

function whName (id) {
  const w = state.collections.warehouses.find(x => x.id === id)
  return w ? w.name : ''
}
function logWhere (l) {
  const parts = []
  if (l.warehouseId) parts.push(whName(l.warehouseId) || '仓库')
  if (l.operatorRole === 'agent') parts.push('代卖')
  return parts.join(' · ')
}
/* 日志类型 → 中文短标签。key 必须和 store 里 addLog 用的 type 对齐，
   对不上就会一律显示成「操作」（之前结算、挂单、导入都落在这条兜底里）。 */
const TYPE_TEXT = {
  product: '商品', stock: '库存', warehouse: '仓库', store: '店铺', agent: '代理',
  settle: '结算', hold: '挂单', edit: '改单', split: '拆卷', import: '导入', sync: '同步', system: '系统'
}
const typeText = t => TYPE_TEXT[t] || '操作'
const deviceId = computed(() => state.meta.deviceId || '—')

/* ---------- 头像 ----------
   和商品图一样：上传的图压到 128px 存 dataURL（头像不需要大图），
   也允许直接贴外链；空值就回到默认的人形图标。 */
function saveAvatar (v) { setSetting('avatar', v || ''); avatarOpen.value = false; tip(v ? '头像已更新' : '已恢复默认头像') }

/* 本机还有多少张 dataURL 旧图（商品图 + 头像），用来决定要不要显示「迁移」按钮 */
const localImgCount = computed(() => {
  const n = (state.collections.products || []).filter(p => typeof p.img === 'string' && p.img.startsWith('data:image')).length
  return n + (state.settings.avatar && state.settings.avatar.startsWith('data:image') ? 1 : 0)
})

/* 旧图迁移：确认 → 全屏遮罩 + 百分比 → 逐张串行上传（图床挂了跳过，不丢图） */
async function migrateImages () {
  const n = localImgCount.value
  if (!n) { tip('本机没有需要迁移的旧图'); return }
  const ok = await ask({
    title: '把 ' + n + ' 张旧图迁到图床？',
    message: '这些图会上传到 esaimg.cdn1.vip，本机只留链接，可省下不少空间。\n'
      + '上传失败的图会原样留在本机，不会丢；迁完后图片仍然看得到。',
    confirmText: '开始迁移'
  })
  if (!ok) return
  showBusy('正在迁移图片', '逐张上传，每张间隔 1 秒（图床限流）…')
  try {
    const r = await migrateImagesToHost((d, t) => busyStep('已处理 ' + d + ' / ' + t + ' 张…', Math.round(d / t * 90)))
    busyStep('写入本机账本…', 97)
    if (!r.total) tip('没有需要迁移的图')
    else if (r.failed) tip('迁移完成：' + r.done + ' 张成功、' + r.failed + ' 张失败（失败的已留在本机），省约 ' + r.savedKb + ' KB', 'error')
    else tip('迁移完成：' + r.done + ' 张全部上传，省约 ' + r.savedKb + ' KB')
  } catch (e) {
    tip('迁移中断：' + (e && e.message ? e.message : '未知错误'), 'error')
  } finally {
    hideBusy()
  }
}

/* 头像上传：图床慢时在预览圈里直接显示脉冲，不让用户以为没反应 */
const avatarUploading = ref(false)
async function pickAvatar (e) {
  const f = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!f) return
  let r
  try {
    r = await compressImageFile(f, 128, 0.8)
  } catch (err) {
    tip('这张图读不出来，换一张试试', 'error')
    return
  }
  if (state.settings.imageHost) {
    avatarUploading.value = true
    try {
      saveAvatar(await uploadToImgHost(r.blob))
      return
    } catch (err) {
      tip('图床上传失败（' + (err && err.message ? err.message : '网络') + '），先存本机', 'error')
    } finally {
      avatarUploading.value = false
    }
  }
  saveAvatar(r.dataUrl)
}

function useAvatarUrl () {
  const v = avatarUrl.value.trim()
  if (!v) { tip('先贴一个图片链接'); return }
  if (!/^(https?:\/\/|data:image\/)/i.test(v)) { tip('链接要以 http(s):// 开头'); return }
  saveAvatar(v)
}

/* ---------- 存储用量 ----------
   进入「我的」时算一次：IndexedDB 走 navigator.storage.estimate()（整个 origin 的用量/配额），
   localStorage 自己数 key/value 长度。只作参考，不承诺精确。 */
function fmtBytes (n) {
  if (n == null) return '—'
  if (n < 1024) return n + ' B'
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
  if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB'
  return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB'
}
async function loadUsage () {
  try { usage.value = await storageUsage() } catch (e) { usage.value = null }
}
onMounted(loadUsage)
onMounted(refreshCollabCounts)
watch(() => (store.value ? store.value.id : ''), refreshCollabCounts)
onMounted(() => {
  window.addEventListener('temp-folder-rotated', onFolderRotated)
  window.addEventListener('temp-auto-status', onAutoStatus)
  loadTf()
  /* 让“约剩几小时”随时间自己走，不要停在渲染那一刻 */
  tfClock = window.setInterval(() => { tfNow.value = Date.now(); refreshReqStats() }, 60000)
  refreshReqStats()
})

/* ---------- 身份切换 ----------
   同一台设备可以既是自己的摊（店主），又是别人摊位的代理；
   切换只换「谁在看」，数据还是同一个库，不用重新登录也不用重新导入。 */
/* 切身份会先 flush 当前店铺，给遮罩防止连点；短操作由 withBusy 自己判断不闪 */
function useIdentity (id) {
  return withBusy('正在切换身份…', async () => { await switchIdentity(id) })
}

/**
 * 点店铺行：普通店 = 切店；代理店 = 切到它的代理身份
 * 代理店是「别人的店，我只是代卖」，不能因为点一下就变成我的店。
 */
function pickStore (s) {
  if (s.asAgent) {
    const agent = state.collections.agents.find(a => a.id === s.ownerAgentId) ||
      state.collections.agents.find(a => a.parentStoreId === s.id)
    if (!agent) { tip('这家代理店铺的代理身份已经不在了', 'error'); return }
    return withBusy('正在切换到代理「' + (agent.name || agent.code) + '」…', async () => {
      await switchIdentity(agent.id)
      tip('已切到代理「' + (agent.name || agent.code) + '」')
    })
  }
  if (!allow('store:write')) {
    /* 代理视角下也能看到自己的店：点它 = 切回店主身份，不能直接 switchStore 抢权限 */
    if (isAgent.value && (s.mine || s.coManaged) && !s.asAgent) {
      return withBusy('正在切回自己的店…', async () => { await switchIdentity('') })
    }
    return
  }
  /* 切店要重新装载整店数据，大库时会停顿：遮罩顶住，顺便防止连点切到别的店 */
  return withBusy('正在切换到「' + (s.name || '这家店') + '」…', async () => { await switchStore(s.id) })
}

/* ---------- 退出共管店铺 / 退出代理 ----------
   退出 = 这家店在本机彻底消失：商品、库存、订单、挂单、日志一起删，
   别的店还挂着的仓库和数据一件不动。不可撤销，所以先二次确认。 */
async function dropDemo () {
  const answer = await Dialog({
    title: '去掉示例数据？',
    message: '示例里的商品、分类、库存、订单、挂单、日志、代理、仓库都会清掉，只留一家空白店铺「'
      + (state.settings.shopName || '83摊盈助手') + '」。头像、主题、字号、语音设置保留。'
      + '清完想反悔可以点下面的「恢复示例数据」。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '清空示例数据',
    cancelButtonText: '算了'
  })
  if (answer !== 'confirm') return
  showBusy('正在清空示例数据', '删掉示例商品、订单、库存与日志…', 'spinner')
  try {
    await clearDemoData()
    busyStep('完成', 100)
    tip('示例数据已清空，可以开始录自己的货了')
  } finally {
    hideBusy()
  }
}

async function quitStore (st) {
  const answer = await Dialog({
    title: '退出「' + st.name + '」？',
    message: '这家店在本机的商品、库存、订单、挂单、日志会全部删掉，等于没接入过。'
      + '别的店还在用的仓库不会被删。要先备份就先「导出这家店」。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '退出并清掉',
    cancelButtonText: '再想想'
  })
  if (answer !== 'confirm') return
  const ok = await leaveSharedStore(st.id)
  if (ok) report.value = ''
}

/**
 * 【规则】-删除自己建的店铺：只有店主能删（共管走「退出」，代理走「退出代理」）。
 * 【盘点】-删之前先把店内库存退回挂载仓库，每一步都落流水和日志；
 *         没挂仓库就退不了货，会拦下并提示先挂一个仓。
 */
async function delStore (st) {
  if (st.mine === false) { tip('共管店铺只能用「退出」'); return }
  await ensureAllShardsLoaded()
  const pv = storeDeletePreview(st.id)
  if (!pv) { tip('找不到这家店'); return }
  if (pv.moveLines && !pv.warehouses.length) {
    await Dialog({ title: '这家店没挂仓库', message: '店里还有 ' + pv.moveLines + ' 款货（成本货值 ¥' + pv.moveValue.toFixed(2) + '），没地方退。先去仓库页给它挂一个仓，把货退回去再删。', confirmButtonText: '知道了' })
    return
  }
  const answer = await Dialog({
    title: '删除「' + pv.name + '」？',
    message: '删除前先把店里 ' + pv.moveLines + ' 款货（货值 ¥' + pv.moveValue.toFixed(2) + '）退回'
      + (pv.warehouses.length ? '「' + pv.warehouses.join('、') + '」' : '（没有可退的仓）')
      + '，退仓会记一条库存流水和日志。\n然后会删掉这家店的 ' + pv.products + ' 个商品、' + pv.orders + ' 笔订单'
      + (pv.holds ? '、' + pv.holds + ' 张挂单' : '') + (pv.agents ? '、' + pv.agents + ' 个代理' : '')
      + ' 和它的日志。想留个底就先「导出这家店」。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '退仓并删除',
    cancelButtonText: '再想想'
  })
  if (answer !== 'confirm') return
  const r = await deleteStore(st.id)
  if (r && r.ok) report.value = ''
}

async function quitAgent (it) {
  const answer = await Dialog({
    title: '退出代理「' + it.name + '」？',
    message: '会卸掉这个代理身份。如果这家店本来就是代理包导进来的，店和它的商品、订单也会一起清掉；'
      + '你自己的店不受影响。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '退出代理',
    cancelButtonText: '再想想'
  })
  if (answer !== 'confirm') return
  const ok = await withBusy('正在退出代理并清理数据…', () => leaveAgent(it.id), { immediate: true, min: 600 })
  if (ok) report.value = ''
}

/* ---------- 清空存储 ----------
   两个按钮分别清 IndexedDB / localStorage，清完都需要重开页面（内存里的旧账要一起丢掉）。
   二次确认，因为这操作不可撤销。 */
async function wipe (kind) {
  const isAll = kind === 'all'
  const isDB = kind !== 'localstorage'
  /* Varlet 的 Dialog 是函数式调用：Dialog(options) 返回 Promise<'confirm'|'cancel'|'close'> */
  const answer = await Dialog({
    title: isAll ? '清空这台设备的全部数据？' : isDB ? '清空 IndexedDB？' : '清空 localStorage？',
    message: isAll
      ? 'IndexedDB 里的账本和 localStorage 里的本地键（含当前身份记忆）一起删掉，其他设备不受影响。'
        + '清空后页面自动重开，回到初始示例账本。要留住数据就先「导出全部数据」。'
      : isDB
        ? '会删掉这台设备上的商品、库存、订单、日志、设置，其他设备不受影响。清空后页面自动重开，并回到初始示例账本。'
        : '会删掉这台设备上所有 stall3: 开头的本地键（含「用哪种存储」的记忆与当前身份）。清空后页面会自动重开。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '清空',
    cancelButtonText: '算了'
  })
  if (answer !== 'confirm') return
  showBusy('正在清空本机数据', isAll ? '删除 IndexedDB 与本地键…' : isDB ? '删除这台设备上的账本库…' : '删除本地键…')
  busyStep('正在删除 ' + (isDB ? '数据库' : '本地键') + '…', 35)
  let ok = false
  try {
    ok = await clearStoreData(kind)
  } finally {
    if (!ok) hideBusy()
  }
  if (!ok) { tip('清空失败：可能还有别的标签页占着这个库'); return }
  busyStep('删除完成，正在重开页面…', 100)
  tip(isAll ? '已清空全部数据，正在重开' : isDB ? 'IndexedDB 已清空，正在重开' : 'localStorage 已清空，正在重开')
  setTimeout(() => location.reload(), 900)
}

function themeColor (k) { setSetting('themeColor', k) }
function toggleDark (v) { setSetting('dark', !!v) }
function setFont (k) { setSetting('fontScale', k) }
/** 【云导出】-设备级功能开关：开时所有导出先传临时文件，1 小时链接；
    微信里下载被拦也能复制去系统浏览器。 */
function toggleCloudExport (v) {
  const on = !!v
  setSetting('cloudExport', on)
  tip(on
    ? '已开启云导出：导出按钮会先上传到云端（默认 1 小时），结果里给下载链接'
    : '已关闭云导出：恢复浏览器直接下载', 'success')
}
/**
 * 【昵称同步】-本机店主名也是用户昵称：
 * 已登录时改这里，顺手把 Authing 的 nickname 一起改；同步失败不回滚本机，只提示。
 */
async function setName (e) {
  const v = String(e.target.value || '').trim()
  setSetting('shopName', v)
  if (!v || !(authUser.id || authUser.email) || v === authUser.name) return
  try {
    await updateAuthNickname(v)
    tip('昵称已同步到 Authing')
  } catch (err) {
    tip('本机昵称已改；Authing 昵称同步失败：' + ((err && err.message) || '网络或权限问题'), 'error')
  }
}

function addStore () {
  if (!newStoreName.value.trim()) { tip('写个店名'); return }
  const st = saveStore({ name: newStoreName.value, warehouseIds: [] })
  if (st) { newStoreName.value = ''; tip('已建店并切换过去') }
}

/* ---------- 店铺包（文件对账） ----------
   【范围】-店铺包：这家店 + 它挂载的仓库 + 商品 + 库存 + 订单 + 挂单 + 本店日志
   不带设备设置（头像/主题/字号/语音）—— 那些是"这台设备怎么显示"，不跟着店走 */
/** 导出店铺包：当前店 + 挂载仓库 + 商品/库存/订单/日志
 *  【体积】-文件对账也走压缩：先用 sync-codec 的 encodePack（Worker LZString）压一遍，
 *  只有压缩后比原始 JSON 更小才写 PACK1 文本，否则仍写普通 JSON。
 *  导入端 parsePack() 两种格式都认，所以扩展名只是给用户看的：
 *  .txt = 已压缩（纯文本，任何手机/聊天软件都收得下），.json = 没压（已经足够小）。 */
async function doExportStore () {
  if (!store.value) { tip('先建一家店铺'); return }
  if (exportingKind.value) return
  exportingKind.value = 'store'
  /* 代理店也能导出全量：代理需要和店主双向同步商品/仓库/订单；
     包里带成本，但代理界面本来就不显示成本。 */
  showBusy('正在打包这家店', '店 + 挂载仓库 + 商品/库存/订单/日志…', 'spinner')
  try {
    /* 不再先把所有店铺的分片全读进内存：只补这家店的，导出立刻开始 */
    const pack = await exportStorePackReady(store.value.id)
    if (!pack) { tip('导出失败：这家店的数据读不出来', 'error'); return }
    const d = new Date().toISOString().slice(0, 10)
    const text = await packToText(pack)
    const compressed = /^PACK1:/i.test(text)
    const name = '店铺-' + store.value.name + '-' + d + (compressed ? '.txt' : '.json')
    const mime = compressed ? 'text/plain;charset=utf-8' : 'application/json;charset=utf-8'
    const c = pack.collections
    const r = await saveExportFile({ name, text, mime })
    if (!r.cloud && r.ok) {
      const bytes = (() => { try { return new TextEncoder().encode(text).length } catch (e) { return text.length } })()
      tip('店铺包已导出（' + (compressed ? '已压缩 ' : '') + Math.max(1, Math.round(bytes / 1024)) + ' KB）：' + c.products.length + ' 商品 / ' + c.orders.length + ' 订单 / ' + c.warehouses.length + ' 仓库')
    } else if (!r.cloud && !r.ok) {
      tip('这个浏览器不让下载，请在浏览器里打开本页', 'error')
    } else if (r.cloud && r.ok) {
      tip('店铺包已上传，点结果里的链接复制到浏览器下载（1 小时有效）')
    }
  } finally {
    exportingKind.value = ''
    hideBusy()
  }
}

/** 代理交账：把自己的订单/流水/库存快照打包交给店主或共管店主 */
async function doExportAgent () {
  if (exportingKind.value) return
  exportingKind.value = 'agent'
  showBusy('正在打包交账包', '订单 / 库存流水 / 库存快照…', 'spinner')
  try {
    await ensureAllShardsLoaded()
    const pack = exportAgentSalesPack()
    if (!pack) { tip('没有可交账的代理数据', 'error'); return }
    const c = pack.collections
    const text = await packToText(pack)
    const compressed = /^PACK1:/i.test(text)
    const name = '代理交账-' + (agentProfile ? agentProfile.name : '代理') + '-' + new Date().toISOString().slice(0, 10) + (compressed ? '.txt' : '.json')
    const r = await saveExportFile({ name, text, mime: compressed ? 'text/plain;charset=utf-8' : 'application/json;charset=utf-8' })
    if (!r.cloud && r.ok) {
      tip('交账包已导出：' + c.orders.length + ' 订单 / ' + c.stockOps.length + ' 条库存流水，发给云群组创建者导入即可')
    } else if (!r.cloud && !r.ok) {
      tip('这个浏览器不让下载，请在浏览器里打开本页', 'error')
    } else if (r.cloud && r.ok) {
      tip('交账包已上传，点结果里的链接复制到浏览器下载（1 小时有效）')
    }
  } finally {
    exportingKind.value = ''
    hideBusy()
  }
}

/** 导入店铺包：本机有同 id 的店就合并数据、角色不变；没有就按第一次导入的包类型建代理/共管 */
async function onImportStore (e) {
  const f = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!f) return
  if (importing.value) return
  importing.value = true
  showBusy('正在导入并合并', '读文件…', 'spinner')
  try {
    const text = await f.text()
    busyStep('解析数据包…', 45)
    const pack = await parsePack(text)
    const rec = pack.store || (pack.collections && pack.collections.stores && pack.collections.stores[0]) || null
    const known = rec ? stores.value.find(s => s.id === rec.id) : null
    const newRole = pack.kind === 'agent' || (pack.meta && pack.meta.role === ROLE.AGENT) ? '代理店铺' : '共管店铺'
    /* 【入口文案】-这个按钮不叫「导入本店包」了：它既可以更新当前店，也可以接入另一家已有店，
       还可能导入本机从来没有的新店。只要不是当前店，先把「会新增/切换」说清楚再执行。 */
    if (rec && known && store.value && known.id !== store.value.id) {
      const answer = await Dialog({
        title: '导入另一家店？',
        message: '这份包属于「' + (known.name || rec.name || rec.id) + '」，当前在「' + (store.value.name || '当前店铺') + '」。'
          + '导入会把数据合并到那家店，并切换到它；当前店铺的数据不会被清空。',
        confirmButton: true,
        cancelButton: true,
        confirmButtonText: '合并并切换',
        cancelButtonText: '取消'
      })
      if (answer !== 'confirm') return
    } else if (rec && !known) {
      const answer = await Dialog({
        title: '导入一家新店？',
        message: '本机还没有「' + (rec.name || rec.id) + '」。导入后会新增为' + newRole + '并切换过去，'
          + '不会覆盖当前店铺。新店的身份由这份包的类型决定；如果是自己的店，建议整机导入「全部数据」恢复归属。',
        confirmButton: true,
        cancelButton: true,
        confirmButtonText: '新增并切换',
        cancelButtonText: '取消'
      })
      if (answer !== 'confirm') return
    }
    busyStep('合并店铺数据…', 70)
    /* 不再限定「只能导当前店」：同店更新、另一家已有店、本机没有的新店都由上面的确认兜住。
       数据归属和角色仍由 importStorePack 的原有规则判断。 */
    const r = await importStorePack(pack, {})
    report.value = r || ''
    busyStep('完成', 100)
    tip('店铺数据已接入')
  } catch (err) {
    tip('导入失败：' + (err && err.message ? err.message : '文件格式不对'), 'error')
  } finally {
    importing.value = false
    hideBusy()
  }
}

/** 代理「交给店主」：
 *  · 接了云群组 → 走全量包 + 主文件，直接上传到店主的群组；
 *  · 没接云群组（文件对账）→ 和「导出店铺包」完全一样，导出一个文件自己发给店主，
 *    店主在「导入店铺包」里导进去即可，不逼用户先去建群组。 */
function agentHandoff () {
  if (!tf.value) {
    tip('本店没接云群组，改成导出一份店铺文件发给店主', 'info')
    return doExportStore()
  }
  tfUploadStore()
}

/* ---------- 设备同步（同一个人的手机 ↔ 电脑） ---------- */
const syncing = ref(false)
/* 云中转同步码：把整机包传成 tempfile 独立文件（1 小时），文件 id 当同步码。
   另一台只输入这一串，不用下载文件再找入口。 */
const SYN_CODE_KEY = 'stall3:syncCode:last'
const syncCodeInput = ref('')
const syncCodeInfo = ref(readSyncCodeCache())
const syncCodeBusy = ref(false)
function readSyncCodeCache () {
  try {
    const j = JSON.parse(localStorage.getItem(SYN_CODE_KEY) || 'null')
    if (!j || !j.code || !Number(j.expiresAt) || Number(j.expiresAt) <= Date.now()) return null
    return j
  } catch (e) { return null }
}
function saveSyncCodeCache (info) {
  try {
    if (info) localStorage.setItem(SYN_CODE_KEY, JSON.stringify(info))
    else localStorage.removeItem(SYN_CODE_KEY)
  } catch (e) {}
}
const syncCodeExpiryText = computed(() => {
  const t = Number(syncCodeInfo.value && syncCodeInfo.value.expiresAt) || 0
  if (!t) return ''
  const left = t - Date.now()
  if (left <= 0) return '已过期，请重新生成'
  const m = Math.ceil(left / 60000)
  return (m >= 60 ? Math.ceil(m / 60) + ' 小时' : m + ' 分钟') + '内有效'
})

/** 生成同步码：整机全部店铺 + 设置 → tempfile 独立文件，1 小时过期，返回文件 id。 */
async function makeSyncCode () {
  if (syncCodeBusy.value) return
  syncCodeBusy.value = true
  showBusy('正在生成同步码', '读取所有店铺分片并上传到临时中转…', 'spinner')
  try {
    await ensureAllShardsLoaded()
    const pack = await exportSyncPack()
    const text = await packToText(pack)
    const dev = state.meta.deviceId || 'device'
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16)
    const name = '83用户同步-' + dev + '-' + stamp + '.json'
    const file = new File([text], name, { type: 'application/json' })
    const info = await uploadTempStandalone(file, { expiryHours: 1 })
    if (!info || !info.id) throw new Error('上传返回里没有文件 id')
    const record = {
      code: info.id,
      name,
      downloadUrl: info.downloadUrl,
      expiresAt: Number(info.expiresAt) || (Date.now() + 60 * 60 * 1000),
      bytes: text.length,
      counts: pack.sync && pack.sync.counts
    }
    syncCodeInfo.value = record
    saveSyncCodeCache(record)
    busyStep('完成', 100)
    tip('同步码已生成：' + record.code + '（1 小时内有效）')
  } catch (e) {
    tip('生成同步码失败：' + (e && e.message ? e.message : '网络不通'), 'error')
  } finally {
    syncCodeBusy.value = false
    hideBusy()
  }
}

async function copySyncCode () {
  const code = syncCodeInfo.value && syncCodeInfo.value.code
  if (!code) return
  try {
    await navigator.clipboard.writeText(code)
    tip('同步码已复制')
  } catch (e) { tip('复制失败，请手动记下：' + code, 'error') }
}

/** 用同步码导入：只接受整机同步包，先确认再整机覆盖。 */
async function importFromSyncCode () {
  const raw = syncCodeInput.value.trim() || (syncCodeInfo.value && syncCodeInfo.value.code) || ''
  if (!raw) { tip('先输入另一台设备生成的同步码', 'error'); return }
  let file
  try { file = standaloneFileFromCode(raw) } catch (e) { tip(e.message, 'error'); return }
  const answer = await Dialog({
    title: '用同步码覆盖本机？',
    message: '同步码里是另一台设备的全部店铺和设置，导入后会整个替换本机现有数据，不作保留。想留底先「导出全部数据」。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '覆盖导入',
    cancelButtonText: '取消'
  })
  if (answer !== 'confirm') return
  syncCodeBusy.value = true
  showBusy('正在用同步码同步', '从云端下载数据文件并校验…', 'spinner')
  let gotText = false
  try {
    const text = await fetchTempFileText(file)
    gotText = true
    busyStep('解析同步包…', 45)
    const pack = await parsePack(text)
    if (!pack || String(pack.kind || '') !== 'sync') {
      throw new Error('这个同步码里不是整机同步包，可能是店铺包，请用对应的店铺入口')
    }
    busyStep('整体替换本机数据…', 80)
    const r = await importSyncPack(pack)
    report.value = r || ''
    busyStep('完成', 100)
    tip('同步码导入完成')
  } catch (e) {
    /* 只有「正文没读到」才打开下载；包类型不对不要顺手弹下载 */
    if (!gotText) {
      try { if (file.downloadUrl) window.open(publicDownloadUrl(file), '_blank', 'noopener') } catch (err) {}
    }
    tip('同步码导入失败：' + (e && e.message ? e.message : '文件读不到') + (gotText ? '' : '（已尝试打开下载，可用「导入全部数据」选文件）'), 'error')
  } finally {
    syncCodeBusy.value = false
    hideBusy()
  }
}

/* ---------- tempfile 云群组（纯前端 MVP） ----------
   只做「建组 / 接入组 / 上传本店包 / 列文件 / 尝试拉取」。
   tempfile 的下载接口没有 CORS，浏览器读不到正文时自动退化成「打开下载 + 手动导入」。
   token 按店铺存在本机，切店不会串；不要把 token 放进导出包或群聊。 */
const tf = ref(null)
const tfFolderId = ref('')
const tfToken = ref('')
const tfPaste = ref('')
const tfFiles = ref([])
const tfBusy = ref('')
/* 当前设备是不是这个云群组的创建者：只有创建者负责合并所有人的主文件 */
const tfIsCoordinator = computed(() => {
  if (!tf.value || !store.value) return false
  return tempMemberCode(store.value.id) === (tf.value.groupOwnerCode || OWNER_CODE)
})
const tfError = ref('')
const tfNow = ref(Date.now())
const reqStats = ref({ count: 0, limit: 200, resetInMs: 0 })
function refreshReqStats () { reqStats.value = tempRequestStats() }
const reqResetText = computed(() => {
  const ms = Number(reqStats.value.resetInMs) || 0
  if (ms <= 0) return '窗口已滚动'
  const m = Math.ceil(ms / 60000)
  return m + ' 分钟后释放'
})
let tfClock = 0
/* 自动同步由 App 级 temp-auto 统一跑；本页只监听状态事件，不再自己开定时器。 */
const tempCfg = computed(() => getTempConfig())
function packTtlMs () { return getTempConfig().packExpiryHours * 60 * 60 * 1000 }
const autoRunning = ref(false)
const autoStatus = ref('')

function isOwnTempFile (f) {
  if (!f) return false
  const ids = (tf.value && tf.value.ownFileIds) || []
  return !!(f.id && ids.includes(f.id))
}

function rememberOwnFile (f) {
  if (!tf.value || !f) return
  const ids = (tf.value.ownFileIds || []).slice(-60)
  if (f.id && !ids.includes(f.id)) ids.push(f.id)
  tf.value.ownFileIds = ids
  if (store.value) saveTempFolder(store.value.id, tf.value)
}

/** 手动上传后同样只留自己最新一份：同成员标签的旧包直接删，不等别人下载 */
async function deleteOlderOwnUploads (tag, keepId) {
  if (!tf.value || !tag) return
  let list
  try { list = await listTempFilesRetry(tf.value) } catch (e) { return }
  for (const f of list) {
    if (!f.id || f.id === keepId || isTempMainFile(f.name)) continue
    if (nearTempExpiry(f, undefined, tf.value.expiresAt)) continue
    const ft = packageTag(f.name)
    if (ft) {
      if (ft === tag) { try { await deleteTempFile(tf.value, f.id) } catch (e) {} }
      continue
    }
    if (legacyOwnPackage(f.name, state.meta.deviceId || '')) {
      try { await deleteTempFile(tf.value, f.id) } catch (e) {}
    }
  }
}

function applyFolderConfig (cfg) {
  tf.value = cfg
  tfFolderId.value = cfg.folderId
  tfToken.value = cfg.manageToken
}

/** 切到 next/旧组标题里的新组：清掉旧组专属的缓存，保留店铺身份。 */
function switchToFolder (cfg, red) {
  const next = {
    ...red,
    title: (cfg.title || '云群组') + ' · 已续期',
    url: red.url || ('https://tempfile.org/' + red.folderId + '/'),
    expiresAt: Number(red.expiresAt) || 0,
    activated: true,
    previousFolderId: cfg.folderId,
    ownFileIds: [],
    mergedFileIds: [],
    mergedPackIds: [],
    lastMergedAt: 0,
    ledger: '',
    mainUpdatedAt: 0,
    mainFileIds: [],
    mainFileId: '',
    mainMembers: {},
    next: null,
    pendingMainRetry: false,
    memberTag: cfg.memberTag || ''
  }
  saveTempFolder(store.value.id, next)
  applyFolderConfig(next)
  tip('同步有效期已延长，已切到新的云群组')
  return next
}

/** 检查续期：优先本机 next（主文件带下来的），其次旧组标题 83R|新组。 */
async function followFolderRedirect (cfg) {
  if (!cfg || !cfg.folderId) return cfg
  if (cfg.next && cfg.next.folderId) {
    const nextExp = Number(cfg.next.expiresAt) || 0
    if (!nextExp || nextExp + 60 * 1000 > Date.now()) {
      return switchToFolder(cfg, cfg.next)
    }
    delete cfg.next
    saveTempFolder(store.value.id, cfg)
  }
  try {
    const info = await getTempFolder(cfg)
    if (info.expiresAt) cfg.expiresAt = info.expiresAt
    const red = parseFolderRedirect(info.title)
    if (!red) return cfg
    return switchToFolder(cfg, red)
  } catch (e) { return cfg }
}

function onAutoStatus (e) {
  const d = e && e.detail
  if (!d || !store.value || d.storeId !== store.value.id) return
  autoRunning.value = !!d.running
  if (d.status) autoStatus.value = d.status
  /* 自动一轮跑完会把 lastAutoAt / pendingMainRetry / 文件 id 写回本机配置；
     即使这轮没列到文件（d.list 为空）也要把最新配置同步到页面，否则「上次对账」一直显示没跑过 */
  const saved = loadTempFolder(store.value.id)
  if (saved) applyFolderConfig(saved)
  if (d.list) tfFiles.value = visibleTempFiles(d.list)
}

function onFolderRotated (e) {
  const d = e && e.detail
  if (!d || !store.value || d.storeId !== store.value.id || !d.cfg) return
  applyFolderConfig(d.cfg)
  saveTempFolder(store.value.id, d.cfg)
  tfRefresh(true)
}

function visibleTempFiles (list) {
  const oldest = Date.now() - packTtlMs()
  const merged = (tf.value && tf.value.mergedFileIds) || []
  return (list || []).filter(f => {
    if (isTempMainFile(f.name) || /^__83-init/i.test(f.name)) return false
    /* 自己上传的包自己不用再拉取合并 */
    if (isOwnTempFile(f)) return false
    const lab = tempFileLabel(f.name)
    /* 整包同步只走“跨设备用户同步”手动线，不再混进店铺云群组 */
    if (lab.kind === 'sync') return false
    /* 代理邀请包只给代理看；店主看自己的云群组时不需要它，已经导入过的也不再显示 */
    if (lab.kind === 'agentlink') {
      if (!isAgent.value) return false
      if (merged.includes(f.id)) return false
    }
    /* 和自动引擎一致：按文件 id 去重，不按分钟级文件时间去截断，避免新包被误判 */
    if (f.id && merged.includes(f.id)) return false
    /* 超过配置时长（packExpiryHours）的数据包不再展示（服务端删失败时也不会一直占列表） */
    if (f.createdAt && f.createdAt < oldest) return false
    return true
  })
}

/** 文件名 -> 用户看得懂的包名；原始长文件名只放在 title 里供排查 */
function tempTimeText (ts) {
  const t = Number(ts) || 0
  if (!t) return ''
  const d = new Date(t)
  const p = n => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
}

function friendlyTempFileName (f) {
  const m = tempFileLabel(f && f.name)
  const store = (state.collections.stores || []).find(x => x.id === m.storeId)
  const storeName = (store && store.name) || ''
  let label = '数据包'
  if (m.kind === 'main') label = '店铺主文件'
  else if (m.kind === 'agentlink') label = '代理邀请包' + (m.code ? '（' + m.code + '）' : '')
  else if (m.kind === 'agentfull') label = (storeName ? storeName + ' · ' : '') + '代理全店数据包'
  else if (m.kind === 'agent') label = (storeName ? storeName + ' · ' : '') + '代理交账包'
  else if (m.kind === 'sync') label = '整店同步包（覆盖）'
  else if (m.kind === 'store') {
    const shared = store && (store.coManaged || (store.mine === false && !store.asAgent))
    label = (storeName ? storeName + ' · ' : '') + (shared ? '共享店铺数据包' : '店主数据同步包')
  }
  const t = tempTimeText((f && f.createdAt) || m.time)
  return label + (t ? '（' + t + '）' : '')
}

/** 所有成员都同步过的旧文件直接删掉，避免 50 个文件上限被历史包占满 */
async function cleanupTempFiles (cfg, list) {
  const ack = ledgerAckTime(cfg && cfg.ledger ? cfg.ledger : '')
  if (!ack) return list
  let changed = false
  for (const f of list || []) {
    if (!f.id || isTempMainFile(f.name)) continue
    if (nearTempExpiry(f, undefined, cfg.expiresAt)) continue
    if (!f.createdAt || f.createdAt >= ack) continue
    try {
      await deleteTempFile(cfg, f.id)
      changed = true
    } catch (e) {
      /* 别的设备刚好删了，或权限/网络抖动：保持原样，下次再试 */
    }
  }
  return changed ? await listTempFilesRetry(cfg) : list
}

/** 数据包默认只留配置的 packExpiryHours：超时的非主文件直接删，主文件保留元信息 */
async function cleanupExpiredPackages (cfg, list) {
  const oldest = Date.now() - packTtlMs()
  let changed = false
  for (const f of list || []) {
    if (!f.id || isTempMainFile(f.name)) continue
    if (nearTempExpiry(f, undefined, cfg.expiresAt)) continue
    if (!f.createdAt || f.createdAt >= oldest) continue
    try {
      await deleteTempFile(cfg, f.id)
      changed = true
    } catch (e) { /* 权限/网络抖动，下一轮再删 */ }
  }
  return changed ? await listTempFilesRetry(cfg) : list
}

/** 云群组标题里的成员账本；失败不挡主流程（老云群组/接口抖动时仍然能传） */
const LEDGER_SYNC_MS = 15 * 60 * 1000
async function syncGroupLedger (markSelf = false) {
  if (!tf.value || !store.value) return
  /* 普通刷新在 autoSyncMinutes 内不重复读/改云群组标题；自己刚合并(markSelf)必须立刻写 */
  if (!markSelf && tf.value.lastLedgerAt && Date.now() - Number(tf.value.lastLedgerAt) < LEDGER_SYNC_MS) return
  const before = String(tf.value.ledger || '')
  try {
    await syncTempLedger(tf.value, store.value.id, { markSelf })
    tf.value.lastLedgerAt = Date.now()
  } catch (e) {}
  /* 账本变了 = 成员/同步时间变了：店主把主文件也刷一遍，让别处读到一致的时间 */
  if (!isAgent.value && tf.value.mainUpdatedAt && String(tf.value.ledger || '') !== before) {
    try {
      await syncTempMainFile(tf.value, store.value.id)
      tf.value.mainUpdatedAt = Date.now()
      saveTempFolder(store.value.id, tf.value)
    } catch (e) {}
  }
}

/** tempfile 新建/首次上传后列表可能有短暂延迟；FOLDER_NOT_FOUND 时退避重试几次再判死 */
function tfExpired (cfg) {
  const t = Number(cfg && cfg.expiresAt) || 0
  return !!t && Date.now() > t + 60 * 1000
}

async function listTempFilesRetry (cfg, tries = 4) {
  let last = null
  for (let i = 0; i < tries; i++) {
    /* 本机已知过期就不做 4 次退避：过期组每次 list 都是 404，连续重试只会放大日志和请求数 */
    if (tfExpired(cfg)) {
      const e = new Error('云群组已过期')
      e.code = 'FOLDER_EXPIRED'
      throw e
    }
    try { return await listTempFiles(cfg) } catch (e) {
      last = e
      if (!(e && e.code === 'FOLDER_NOT_FOUND')) throw e
      await new Promise(r => setTimeout(r, 600 + i * 400))
    }
  }
  throw last
}

/* 到期与续期时间都落到具体时刻：避免只写「约剩 2 天」，看不出到底几点换组 */
/* 提前量按「当前这个组自己的有效期」算，和后台续期判定同一套口径：
   否则全局配过 48 小时、实际组只有 12 小时时，界面会说「已进续期窗口」，后台却认为还早。 */
const renewLeadMs = computed(() => (tf.value && tf.value.expiresAt) ? renewAheadForCfg(tf.value) : renewAheadMs(tempCfg.value.folderExpiryHours))
const renewLeadText = computed(() => {
  const ms = renewLeadMs.value
  if (ms >= 3600000) return Math.round(ms / 3600000) + ' 小时'
  return Math.round(ms / 60000) + ' 分钟'
})
const tfExpiryText = computed(() => {
  const t = Number(tf.value && tf.value.expiresAt) || 0
  if (!t) return '到期时间未知'
  const left = t - Number(tfNow.value)
  if (left <= 0) return '已过期'
  return fmtClock(t) + ' 到期'
})
const tfExpiryShort = computed(() => {
  const t = Number(tf.value && tf.value.expiresAt) || 0
  if (!t) return '到期时间未知'
  const left = t - Number(tfNow.value)
  if (left <= 0) return '已过期'
  const h = Math.floor(left / 3600000)
  if (h >= 24) return '约剩 ' + Math.floor(h / 24) + ' 天 ' + (h % 24) + ' 小时'
  if (h >= 1) return '约剩 ' + h + ' 小时 ' + Math.floor((left % 3600000) / 60000) + ' 分'
  return '约剩 ' + Math.max(1, Math.floor(left / 60000)) + ' 分钟'
})
const tfRenewAtText = computed(() => {
  const t = Number(tf.value && tf.value.expiresAt) || 0
  if (!t) return '续期时间待确认'
  if (t <= Number(tfNow.value)) return '已过期，等创建者续期'
  const at = t - renewLeadMs.value
  if (at <= Number(tfNow.value)) {
    return (tfIsCoordinator.value ? '续期窗口 ' : '创建者续期窗口 ') + fmtClock(at) + ' 起已到，等本轮检查'
  }
  return (tfIsCoordinator.value ? '预计 ' : '创建者预计 ') + fmtClock(at) + ' 自动续期'
})

function loadTf () {
  const sid = store.value && store.value.id
  tf.value = sid ? loadTempFolder(sid) : null
  tfFiles.value = []
  tfBusy.value = ''
  tfError.value = ''
  if (tf.value) {
    tfFolderId.value = tf.value.folderId
    tfToken.value = tf.value.manageToken
    /* 打开「我的」页不自动打一轮 files/title 接口：自动引擎和手动刷新已经能覆盖，
       否则每次进页面都和自动同步重复请求。文件列表以手动刷新/自动状态事件为准。 */
  }
}

watch(() => store.value && store.value.id, () => loadTf())

function tfErr (e) {
  const msg = e && e.message ? e.message : '云端文件服务暂时不可用；本机数据没动'
  tfError.value = msg
  /* 云群组失效不是网络抖动：提示用户找店主重新建组，而不是反复点刷新 */
  if (e && (e.code === 'FOLDER_NOT_FOUND' || e.code === 'FOLDER_EXPIRED')) {
    tip('这个云群组不存在或已过期，请让创建者重新发一次链接', 'error')
  } else if (e && (e.code === 'FOLDER_STORE_MISMATCH' || e.code === 'FOLDER_STORE_UNVERIFIED')) {
    tip(msg, 'error')
  } else {
    tip(msg, 'error')
  }
}

async function tfCreate () {
  if (!store.value) { tip('先选一家店', 'error'); return }
  /* 代理不自己建组；店主和共享店主都能建组，谁建组谁就是创建者，负责续期/合并/发布规则 */
  if (isAgent.value) { tip('代理不用自己开云群组，让创建者发代理链接给你就行', 'error'); return }
  /* 先暂停自动引擎：否则自动建组和手动建组可能同时创建两个云群组、互相抢 files 接口 */
  holdTempAuto(180)
  const existing = loadTempFolder(store.value.id)
  if (existing) {
    tf.value = existing
    tfFolderId.value = existing.folderId
    tfToken.value = existing.manageToken
    tip('这家店已经开通过自动云对账，已切过去', 'info')
    return
  }
  if (tf.value) { tip('这家店已经接了云群组；想换，先点「退出云群组」再开', 'error'); return }
  tfBusy.value = 'create'
  showBusy('正在开启云群组', '大约 1 分钟，开好后 ' + tempCfg.value.folderExpiryHours + ' 小时内有效…', 'spinner')
  try {
    const f = await createTempFolder({
      title: '83-' + (store.value.name || '店铺') + '-' + store.value.id,
      expiryHours: tempCfg.value.folderExpiryHours
    })
    /* 【谁建组谁合并】把创建者身份写进本机配置和主文件：
       共享店主建组时，接下来由这个共享店主合并店主/代理/其他共享店主。 */
    const selfRole = isAgent.value ? 'agent' : (store.value.asAgent ? 'agent' : (store.value.mine === false ? 'shared' : 'owner'))
    f.groupOwnerCode = tempMemberCode(store.value.id)
    f.groupOwnerRole = selfRole
    f.groupOwnerSince = Date.now()
    saveTempFolder(store.value.id, f)
    tf.value = f
    tfError.value = ''
    tfFolderId.value = f.folderId
    tfToken.value = f.manageToken
    busyStep('写入云群组主文件…', 70)
    await writeTempMainFile(f, store.value.id)
    f.mainUpdatedAt = Date.now()
    /* 刚建组不要把自动引擎立刻触发：新组刚写完主文件，先隔一轮再上传店铺包；
       同时跳过 10 分钟内的续期检查，少一次 GET /folder。 */
    f.lastAutoAt = Date.now()
    f.lastRedirectAt = Date.now()
    f.activated = true
    tf.value = f
    saveTempFolder(store.value.id, f)
    busyStep('完成', 100)
    /* 新组刚上传完主文件就不要再走完整刷新：刷新会再拉标题、写账本、删旧主文件、
       重新上传，建一个组会多打 10 多个 tempfile 接口。这里只更新本地状态。 */
    tfFiles.value = []
    releaseTempAuto()
    tip('云群组已开启：' + tempCfg.value.folderExpiryHours + ' 小时内有效')
  } catch (e) {
    tfErr(e)
  } finally {
    tfBusy.value = ''
    hideBusy()
  }
}

async function tfPasteBind () {
  const raw = String(tfPaste.value || '').trim()
  if (!raw) { tip('先把创建者发你的云群组信息粘进来', 'error'); return }
  const parsed = parseFolderShareText(raw)
  if (!parsed.folderId || !parsed.manageToken) {
    tip('没认出链接里的钥匙，请把创建者发的那整段话原样粘进来', 'error')
    return
  }
  tfFolderId.value = parsed.folderId
  tfToken.value = parsed.manageToken
  await tfJoin()
  if (tf.value && tf.value.folderId === parsed.folderId) tfPaste.value = ''
}

async function tfJoin () {
  holdTempAuto(180)
  const id = String(tfFolderId.value || '').trim()
  const token = String(tfToken.value || '').trim()
  if (!id || !token) { tip('FolderId 和 ManageToken 都要填', 'error'); return }
  if (tf.value && tf.value.folderId && tf.value.folderId !== id) {
    tip('这台设备已经接在另一个云群组里，先点「退出云群组」再换', 'error')
    return
  }
  tfBusy.value = 'join'
  showBusy('正在接入云群组', '先确认创建者的钥匙还有效…', 'spinner')
  try {
    const cfg = { folderId: id, manageToken: token, title: '接入的云群组', expiresAt: 0, url: '', activated: false }
    /* 只读一次云群组信息来验证凭证，不先列文件：空组的 list 会 404，
       连续退避重试会让接入卡十几秒，也会产生多条 404。 */
    let info = null
    try {
      info = await getTempFolder(cfg)
    } catch (e) {
      if (!(e && (e.code === 'FOLDER_NOT_FOUND' || e.code === 'FOLDER_EXPIRED'))) throw e
    }
    if (!info || info.empty) {
      /* tempfile 的云群组信息接口并不稳定：有主文件的组也可能返回 404。
         这里再用 list 验一次——list 能拿到文件，就说明组和 token 都是有效的。
         只有 list 也 404 才按“空组/过期组”处理。 */
      try {
        const list = await listTempFiles(cfg)
        if (Array.isArray(list)) info = { ...(info || cfg), empty: false, title: (info && info.title) || '' }
      } catch (e) {}
    }
    /* 【归属校验】接入前必须确认这个云群组是不是当前店铺的：
       代理/共管店的父店号可以等于云群组店号；不同店主的两家店绝不能互相绑，
       否则两家的商品、库存、订单会写进同一个主文件。 */
    const remote = await readTempMainCopies(cfg, { skipCodes: [tempMemberCode(store.value.id)], reason: '核对云群组归属' })
    const copies = (remote && Array.isArray(remote.copies)) ? remote.copies : []
    /* 接入时就从主文件里读出创建者：后面上传的包要按创建者决定 audience，不能默认成店主。 */
    const mergedMain = mergeMainCopies(copies)
    if (mergedMain && mergedMain.groupOwner && mergedMain.groupOwner.code) {
      cfg.groupOwnerCode = mergedMain.groupOwner.code
      cfg.groupOwnerRole = mergedMain.groupOwner.role || 'owner'
      cfg.groupOwnerSince = Number(mergedMain.groupOwner.since) || 0
    }
    const allowedStoreIds = [store.value.id, store.value.parentStoreId].filter(Boolean)
    const badCopy = copies.find(c => {
      const sid = c && c.store && String(c.store.id || '')
      return sid && !allowedStoreIds.includes(sid)
    })
    if (badCopy) {
      const gs = badCopy.store || {}
      const err = new Error('这个云群组属于「' + (gs.name || gs.id || '另一家店') + '」，不能绑定到当前店铺「' + (store.value.name || store.value.id) + '」；不同店的数据会混在一起')
      err.code = 'FOLDER_STORE_MISMATCH'
      throw err
    }
    if (!copies.length && !info.empty) {
      if (remote && remote.blocked) {
        const err = new Error('浏览器读不到云群组主文件，无法确认这个云群组属于哪家店；先换直连/刷新后再接入')
        err.code = 'FOLDER_STORE_UNVERIFIED'
        throw err
      }
      const err = new Error('云群组里没有可读取的主文件，无法确认归属；让创建者先刷新一次主文件再接入')
      err.code = 'FOLDER_STORE_UNVERIFIED'
      throw err
    }
    if (!info || info.empty) {
      /* 空组：本机非代理用主文件把它激活；代理只接受创建者已经写好的组 */
      if (isAgent.value) {
        const e = new Error('云群组里还没有创建者的主文件，确认链接完整或让创建者先刷新一次')
        e.code = 'FOLDER_NOT_FOUND'
        throw e
      }
      await writeTempMainFile(cfg, store.value.id)
      cfg.mainUpdatedAt = Date.now()
      try { info = await getTempFolder(cfg) } catch (e) {}
    }
    if (info) {
      if (info.expiresAt) cfg.expiresAt = info.expiresAt
      if (info.title) cfg.title = info.title
      if (info.url) cfg.url = info.url
    }
    /* 极端情况下接口不返回到期时间：按当前配置兜底，避免 expiresAt=0 时永远不续期、过期后一直 404 */
    if (!cfg.expiresAt) cfg.expiresAt = Date.now() + tempCfg.value.folderExpiryHours * 60 * 60 * 1000
    cfg.activated = true
    applyFolderConfig(cfg)
    saveTempFolder(store.value.id, cfg)
    tfFiles.value = []
    tfError.value = ''
    releaseTempAuto()
    busyStep('完成', 100)
    tip('已绑定，文件列表点「刷新文件」再看')
  } catch (e) {
    tfErr(e)
  } finally {
    tfBusy.value = ''
    hideBusy()
  }
}

/** 手动操作前先让自动引擎这一轮结束，再暂停自动；避免同一云群组两个上传并发把请求拖到超时 */
async function pauseAutoForManual (seconds = 60) {
  /* 先暂停，防止等待期间自动引擎又起一轮；再等当前这一轮真正结束。
     不能先等后暂停：刚好在等待结束的一瞬间自动引擎启动，两个上传仍会撞车。 */
  holdTempAuto(seconds)
  await waitTempAutoIdle(20000)
  holdTempAuto(seconds)
}

async function tfRefresh (quiet = false) {
  if (!tf.value) return
  await pauseAutoForManual(120)
  tfBusy.value = 'refresh'
  try {
    /* 手动刷新也要先查续期：旧组有 next 就切到新组，别在过期旧组上刷。 */
    await followFolderRedirect(tf.value)
    if (tfExpired(tf.value)) {
      tfErr({ code: 'FOLDER_EXPIRED' })
      return
    }
    let list = await listTempFilesRetry(tf.value)
    await syncGroupLedger(false)
    list = await cleanupExpiredPackages(tf.value, list)
    list = await cleanupTempFiles(tf.value, list)
    /* 老云群组可能还没有主文件：创建者刷新时补写一次，代理只读不改主文件 */
    if (!isAgent.value && !tf.value.mainUpdatedAt) {
      try {
        await syncTempMainFile(tf.value, store.value.id)
        tf.value.mainUpdatedAt = Date.now()
        list = await listTempFiles(tf.value)
      } catch (e) {}
    }
    tfFiles.value = visibleTempFiles(list)
    tf.value.activated = true
    saveTempFolder(store.value.id, tf.value)
    tfError.value = ''
    if (!quiet) tip('已刷新：' + tfFiles.value.length + ' 个文件')
  } catch (e) {
    /* 新云群组第一次 list 必 404：自动传一个初始化标记激活，再重试一次。
       真正过期/Token 不对时，初始化上传也会失败，再按错误提示。 */
    if (e && e.code === 'FOLDER_NOT_FOUND' && tf.value && !isAgent.value && !tfExpired(tf.value)) {
      try {
        /* 新/空云群组没有文件时 list 必 404：先写主文件，把云群组真正变成“有文件”的状态 */
        await writeTempMainFile(tf.value, store.value.id)
        tf.value.mainUpdatedAt = Date.now()
        tf.value.activated = true
        saveTempFolder(store.value.id, tf.value)
        try {
          tfFiles.value = visibleTempFiles(await listTempFilesRetry(tf.value, 6))
        } catch (e2) {
          /* 主文件都传成功了，说明云群组和 token 是有效的；列表只是还没生效，不能误报过期 */
          tfFiles.value = []
          tfError.value = ''
          if (!quiet) tip('主文件已写入，云端文件列表还在生成，稍等几秒再刷新')
          return
        }
        tfError.value = ''
        if (!quiet) tip('主文件已写入，现在可以刷新和上传了')
      } catch (e2) {
        tfErr(e2)
      }
    } else if (!quiet) {
      tfErr(e)
    }
  } finally {
    if (tfBusy.value === 'refresh') tfBusy.value = ''
    /* 手动刷新结束就解除自动引擎暂停，否则用户刷新后要干等 2 分钟才看到自动同步 */
    releaseTempAuto()
    refreshReqStats()
  }
}

function stamp () {
  const d = new Date()
  const pad = n => String(n).padStart(2, '0')
  return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes())
}

/** 上传后必须回读一次列表：tempfile 上传接口返回 success 也可能是假成功（token 不对时 HTTP 仍 200），
    只信「云群组里真的能查到这个名字」，否则就报错，不骗用户。 */
async function verifyUploaded (name, fileId) {
  let last = null
  for (let i = 0; i < 3; i++) {
    try {
      const list = await listTempFiles(tf.value)
      /* 同名文件可能重复上传，必须按上传接口返回的 fileId 核对，不能只看名字 */
      const hit = fileId ? list.find(f => f.id === fileId) : list.find(f => f.name === name)
      if (hit) { tfFiles.value = visibleTempFiles(list); return hit }
    } catch (e) { last = e }
    await new Promise(r => setTimeout(r, 500))
  }
  /* 上传已经返回了 fileId，只是回读列表时网络断了（tempfile 的 HTTP/2 偶发 ERR_HTTP2_PROTOCOL_ERROR）：
     不能把“上传成功”误报成“上传失败”。返回一个待核对对象，下一次刷新会补上真实列表。 */
  if (fileId) return { id: fileId, name, size: 0, unverified: true }
  if (last && last.code) throw last
  throw new Error('上传返回成功，但云群组里查不到文件；FolderId 与 Token 可能不是同一组')
}

/** 上传当前店铺全量包：独立单文件，不放进云群组；成功后更新本机主文件（不读别人的主文件）。 */
async function uploadCurrentPack (pack, label, { writeMain = true } = {}) {
  if (!tf.value || !store.value) throw new Error('先建组或接入云群组')
  const st = store.value
  /* 店主店被代理打开时 st.asAgent 可能为空；当前视角 isAgent 才是真实写包身份。 */
  const role = isAgent.value ? 'agent' : (st.asAgent ? 'agent' : (st.mine === false ? 'shared' : 'owner'))
  const code = tempMemberCode(st.id)
  /* 云群组创建者才把包公开给所有人；其他成员只交给创建者合并。
     这里读一次本机配置，避免页面里的 tf 还是自动同步前的旧对象。 */
  const cfgNow = loadTempFolder(st.id) || tf.value || {}
  const coordinatorCode = cfgNow.groupOwnerCode || OWNER_CODE
  const isCoordinator = code === coordinatorCode
  const uploadedAt = Date.now()
  const packId = 'pk-' + code + '-' + uploadedAt.toString(36) + '-' + Math.random().toString(36).slice(2, 6)
  pack.packId = packId
  pack.uploadedAt = uploadedAt
  pack.exportedAt = pack.exportedAt || uploadedAt
  pack.dataRev = String(dataRev())
  pack.targetStoreId = st.id
  pack.storeRole = role
  pack.parentStoreId = st.parentStoreId || ''
  pack.audience = isCoordinator ? 'all' : 'owner'
  const prefix = role === 'owner' ? '83-store-' : '83-store-full-'
  const name = prefix + st.id + '-' + code + '-' + (state.meta.deviceId || 'dev') + '-' + stamp() + '.json'
  const file = new File([await packToText(pack)], name, { type: 'application/json' })
  const up = await uploadTempStandalone(file, { expiryHours: tempCfg.value.packExpiryHours })
  if (!up || !up.id) throw new Error('上传后没有返回文件 id')
  const info = {
    packId,
    fileId: up.id,
    size: Number(up.size) || 0,
    downloadUrl: up.downloadUrl,
    expiresAt: up.expiresAt || (uploadedAt + tempCfg.value.packExpiryHours * 3600 * 1000),
    uploadedAt,
    exportedAt: pack.exportedAt,
    dataRev: pack.dataRev,
    targetStoreId: st.id,
    storeRole: role,
    parentStoreId: st.parentStoreId || '',
    audience: pack.audience
  }
  tf.value.pendingPack = info
  tf.value.memberTag = code
  tf.value.lastAutoRev = dataRev()
  tf.value.lastAutoUploadAt = uploadedAt
  tf.value.mainDirty = true
  saveTempFolder(st.id, tf.value)
  let mainError = null
  if (!writeMain) return { info, mainError, label }
  /* 数据包已经上传成功，不要因为主文件写失败就重传数据包：
     主文件只引用 pendingPack 的链接，重试写主文件即可。 */
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await syncTempMainFile(tf.value, st.id, { mergeRemote: false, cleanupOwn: false })
      mainError = null
      if (tf.value) delete tf.value.pendingMainRetry
      break
    } catch (e) {
      mainError = e
      if (attempt < 2) await new Promise(r => setTimeout(r, 500 * (attempt + 1)))
    }
  }
  if (mainError && tf.value) {
    tf.value.pendingMainRetry = true
    tf.value.pendingMainRetryAt = Date.now()
    saveTempFolder(st.id, tf.value)
  }
  const saved = loadTempFolder(st.id)
  if (saved) applyFolderConfig(saved)
  return { info, mainError, label, attempts: 3 }
}

async function tfUploadStore () {
  if (!tf.value || !store.value) { tip('先建云群组或接入云群组', 'error'); return }
  if (tfBusy.value) { tip('上一次同步还在进行，先等它完成', 'error'); return }
  if (!consumeManualOps(1)) return
  /* 【反馈】先置忙、先出遮罩，再开始暂停自动同步和提取数据；
     大数据量提取是同步的，不能等提取完才给用户反馈。 */
  tfBusy.value = 'upload'
  showBusy('正在准备本店全量包', '暂停自动同步 → 导出当前店 → 上传并写主文件…', 'spinner')
  try {
    await pauseAutoForManual(120)
    busyStep('正在导出本店数据…', 30)
    /* 不再有增量交账包：店主/代理/共管都上传当前店铺全量包，导入方按店铺角色合并。 */
    const pack = await exportStorePackReady(store.value.id)
    if (!pack) throw new Error('这家店导不出店铺包')
    busyStep('正在压缩并上传…', 55)
    const r = await uploadCurrentPack(pack, '本店全量包')
    if (tf.value) {
      tf.value.lastAutoAt = Date.now()
      saveTempFolder(store.value.id, tf.value)
    }
    busyStep('完成', 100)
    tip(r.mainError
      ? '数据包已上传，主文件重试 2 次仍失败：' + (r.mainError.message || '网络错误') + '；数据包没有重传，可点「重试写主文件」'
      : '已上传并更新主文件：' + fmtBytes(r.info ? r.info.size : 0))
  } catch (e) {
    tfErr(e)
  } finally {
    tfBusy.value = ''
    hideBusy()
  }
}

/** 兼容旧入口：代理全量包和店主全量包现在同一条路径。 */
async function tfUploadAgentFull () {
  if (!tf.value || !store.value) { tip('先接入创建者的云群组', 'error'); return }
  if (!isAgent.value) { tip('这个入口只给代理店用', 'error'); return }
  return tfUploadStore()
}


/* ---------- 自动同步：每 15 分钟上传 + 等 40 秒下拉一次 ---------- */
function packHash (pack) {
  const text = JSON.stringify({
    store: pack && pack.store,
    collections: pack && pack.collections,
    agent: pack && pack.agent,
    meta: pack && pack.meta,
    user: pack && pack.user
  })
  let h = 0
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0
  return h.toString(36) + ':' + text.length
}

/** 本地存一份云群组信息：下次打开不用先请求服务端，也能看到组名、到期时间和上次检查时间。
 *  只存展示用的元信息，Token 仍在云群组凭证里，不重复写。 */
function rememberCloudFolder (main, copies) {
  if (!tf.value) return
  const members = Object.keys((main && main.members) || {}).length
  tf.value.cloudFolder = {
    folderId: tf.value.folderId || '',
    title: tf.value.title || '',
    url: tf.value.url || '',
    expiresAt: Number(tf.value.expiresAt) || 0,
    mainUpdatedAt: Number(main && main.mainUpdatedAt) || 0,
    members,
    mainCopies: (copies || []).length,
    fetchedAt: Date.now()
  }
  saveTempFolder(store.value.id, tf.value)
}

/** 手动/自动下拉：从主文件 members[code].pack 里拿别人的独立单文件链接并合并。 */
async function autoPullOthers (manual = false) {
  if (!tf.value || !store.value) return { merged: 0, skipped: 0, blocked: false }
  let merged = 0
  let skipped = 0
  let skippedTarget = 0
  let blocked = false
  let lastError = ''
  const st = store.value
  const selfCode = tempMemberCode(st.id)
  const ownerView = !isAgent.value && st.mine !== false && !st.asAgent
  let remote = { copies: [], blocked: false }
  try { remote = await readTempMainCopies(tf.value, { skipCodes: [selfCode], reason: '查看云群组主文件' }) } catch (e) {
    if (manual) tfErr(e)
    return { merged, skipped, blocked }
  }
  if (remote.blocked) blocked = true
  const main = mergeMainCopies(remote.copies)
  /* 立即对账也把这家店的规则（折扣/收款码/对账方式）跟上最新的那一份 */
  try { applyTempGroupPolicy(main, st.id) } catch (e) {}
  rememberCloudFolder(main, remote.copies)
  /* 【先看有没有新东西】除自己以外成员的包 id / 上传时间都没变，并且都记过「已合并」，
     说明上一轮已经对过：直接停，不再下载包正文。 */
  const pullState = mainPullState(main, selfCode, (tf.value && tf.value.mergedPackIds) || [])
  if (pullState.sig && tf.value.lastPullSig === pullState.sig && pullState.allMerged) {
    tf.value.cloudCheckedAt = Date.now()
    saveTempFolder(st.id, tf.value)
    return { merged: 0, skipped: 0, blocked, skippedTarget: 0, unchanged: true }
  }
  for (const [code, mem] of Object.entries((main && main.members) || {})) {
    if (code === selfCode || !mem || !mem.pack) continue
    const p = mem.pack
    if (!p.downloadUrl) continue
    if (!packTargetsStore(p, st.id)) { skippedTarget++; continue }
    if (!ownerView && p.audience !== 'all') continue
    if (p.expiresAt && p.expiresAt + 60 * 1000 < Date.now()) continue
    if (p.packId && (tf.value.mergedPackIds || []).includes(p.packId)) { skipped++; continue }
    let text
    try {
      text = await fetchTempFileText({ downloadUrl: p.downloadUrl })
    } catch (e) {
      blocked = true
      if (manual) tip('浏览器限制直接读云端文件，请点文件行的「下载」再用「导入临时文件」')
      break
    }
    let pack
    try { pack = await parsePack(text) } catch (e) { skipped++; continue }
    if (!pack || (pack.kind !== 'store' && pack.kind !== 'agent')) { skipped++; continue }
    if (!packTargetsStore(pack, st.id)) { skipped++; continue }
    pack = retargetPackForStore(pack, st.id)
    if (!ownerView && pack.audience === 'owner') { skipped++; continue }
    try {
      await importStorePack(pack)
      merged++
      tf.value.mergedPackIds = (tf.value.mergedPackIds || []).slice(-80)
      if (p.packId) tf.value.mergedPackIds.push(p.packId)
      tf.value.mainMembers = { ...(tf.value.mainMembers || {}), [code]: mem }
    } catch (e) {
      skipped++
      lastError = (e && e.message) ? e.message : '格式不对'
      autoStatus.value = '有包导入失败：' + lastError
    }
  }
  /* 兼容旧云群组里还没删的包文件 */
  let list = []
  try { list = await listTempFilesRetry(tf.value) } catch (e) {}
  for (const f of visibleTempFiles(list)) {
    if (!f || !f.id) continue
    if (isOwnTempFile(f)) { skipped++; continue }
    if ((tf.value.mergedFileIds || []).includes(f.id)) { skipped++; continue }
    let text
    try { text = await fetchTempFileText(f) } catch (e) {
      blocked = true
      break
    }
    let pack
    try { pack = await parsePack(text) } catch (e) { skipped++; continue }
    if (pack.kind === 'sync') { skipped++; continue }
    try {
      if (pack.kind === 'store' || pack.kind === 'agent') await importStorePack(pack)
      else await importBundle(pack)
      merged++
      tf.value.mergedFileIds = (tf.value.mergedFileIds || []).slice(-60)
      if (f.id) tf.value.mergedFileIds.push(f.id)
    } catch (e) {
      skipped++
      lastError = (e && e.message) ? e.message : '格式不对'
    }
  }
  if (merged) {
    tf.value.lastMergedAt = Date.now()
    await syncGroupLedger(true)
    saveTempFolder(store.value.id, tf.value)
    autoStatus.value = '本轮已合并 ' + merged + ' 个包'
  }
  if (!lastError && !blocked) {
    tf.value.lastPullSig = pullState.sig
    tf.value.cloudCheckedAt = Date.now()
    saveTempFolder(store.value.id, tf.value)
  }
  return { merged, skipped, blocked, skippedTarget, lastError, unchanged: false }
}

/** 手动下拉同步：从主文件里找别人发布的包，不覆盖整包。 */
/** 数据包已上传、主文件写失败：只重写主文件，不重传数据包。 */
async function tfRetryMainOnly () {
  if (!tf.value || !store.value) { tip('先建组或接入云群组', 'error'); return }
  tfBusy.value = 'retryMain'
  showBusy('重试写主文件', '复用已上传的数据包链接，不重新上传数据包…', 'spinner')
  try {
    await pauseAutoForManual(60)
    let last = null
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await syncTempMainFile(tf.value, store.value.id, { mergeRemote: false, cleanupOwn: false })
        last = null
        if (tf.value) delete tf.value.pendingMainRetry
        saveTempFolder(store.value.id, tf.value)
        break
      } catch (e) {
        last = e
        if (attempt < 1) await new Promise(r => setTimeout(r, 600))
      }
    }
    if (last) {
      tip('主文件仍未写入：' + (last.message || '网络错误') + '；数据包已保留，可稍后再试', 'error')
    } else {
      tip('主文件已写入，数据包没有重复上传')
    }
  } catch (e) {
    tfErr(e)
  } finally {
    releaseTempAuto()
    tfBusy.value = ''
    hideBusy()
  }
}

async function tfPullAll () {
  if (!tf.value) { tip('先建云群组或接入云群组', 'error'); return }
  /* 立即对账 = 上传本店 + 下拉别人的包，算 2 次手动操作 */
  if (!consumeManualOps(2)) return
  tfBusy.value = 'autoPull'
  showBusy('正在立即对账', '先上传本店最新数据，再拉别人改的包…', 'spinner')
  try {
    await pauseAutoForManual(120)
    /* 下拉前必须查续期：旧组有 next 或标题 83R| 先切到新组，再拉包。 */
    await followFolderRedirect(tf.value)
    if (tfExpired(tf.value)) { tfErr({ code: 'FOLDER_EXPIRED' }); return }
    /* 先上传本店（数据版本没变会自动跳过），再下拉 */
    try {
      const pack = await exportStorePackReady(store.value.id)
      if (pack) await uploadCurrentPack(pack, '立即对账')
    } catch (e) {
      if (e && e.code !== 'TEMP_ABORTED') tfErr(e)
    }
    if (!tf.value) return
    const r = await autoPullOthers(true)
    if (r.merged) tip('已同步 ' + r.merged + ' 个包' + (r.skippedTarget ? '；另有 ' + r.skippedTarget + ' 个包不属于本店，已跳过' : ''))
    else if (r.unchanged) tip('本店已上传；云群组没有更新的内容（上次已合并）')
    else if (r.lastError) tip('有包但没合进来：' + r.lastError, 'error')
    else if (r.blocked) tip('浏览器限制自动读取云端文件，请用文件行的「下载」再「导入临时文件」')
    else if (r.skippedTarget) tip('读到 ' + r.skippedTarget + ' 个包但不属于这家店，已跳过（代理包要先由创建者拉取）')
    else tip('没有需要合并的新包')
  } catch (e) {
    tfErr(e)
  } finally {
    releaseTempAuto()
    tfBusy.value = ''
    hideBusy()
  }
}

/** 一次导入成功后：记本机合并时间、把自己写进成员账本、清掉所有成员都同步过的旧包 */
async function markTempMerged (file) {
  if (!tf.value) return
  const t = Number(file && file.createdAt) || Date.now()
  tf.value.lastMergedAt = Math.max(Number(tf.value.lastMergedAt) || 0, t)
  tf.value.mergedFileIds = (tf.value.mergedFileIds || []).slice(-30)
  if (file && file.id) tf.value.mergedFileIds.push(file.id)
  await syncGroupLedger(true)
  try {
    const list = await listTempFilesRetry(tf.value)
    const left = await cleanupTempFiles(tf.value, list)
    tfFiles.value = visibleTempFiles(left)
  } catch (e) {}
  saveTempFolder(store.value.id, tf.value)
}

/** 先尝试 fetch 读取；失败（CORS）就打开下载，让用户用下面的「导入临时文件」 */
async function tfPull (file) {
  if (!file) return
  if (!consumeManualOps(1)) return
  if (isOwnTempFile(file)) { rememberOwnFile(file); tip('这是本机上传的包，不用再拉取合并'); return }
  tfBusy.value = 'pull:' + (file.id || file.name)
  /* 第一步只负责“读正文”：tempfile 的 /download 没 CORS，失败就打开下载，
     不要把它和后面的“导入失败”混成同一个提示。 */
  let text
  try {
    text = await fetchTempFileText(file)
  } catch (e) {
    try { window.open(publicDownloadUrl(file), '_blank', 'noopener') } catch (err) {}
    tip('浏览器限制直接读云端文件，已打开下载；下载后用「导入临时文件」选它')
    tfBusy.value = ''
    return
  }
  try {
    const pack = await parsePack(text)
    if (pack.kind === 'sync') {
      const answer = await Dialog({
        title: '整包覆盖本机？',
        message: '这是整包同步包，会整个替换本机所有店铺和设置；想留底先导出全部数据。',
        confirmButton: true,
        cancelButton: true,
        confirmButtonText: '覆盖导入',
        cancelButtonText: '取消'
      })
      if (answer !== 'confirm') return
      const r = await importSyncPack(pack)
      report.value = r || ''
    } else if (pack.kind === 'store' || pack.kind === 'agent') {
      const r = await importStorePack(pack)
      report.value = r || ''
    } else {
      const r = await importBundle(pack)
      report.value = r || ''
    }
    await markTempMerged(file)
    tip('已拉取并合并：' + friendlyTempFileName(file))
  } catch (e) {
    tip('导入失败：' + (e && e.message ? e.message : '文件格式不对'), 'error')
  } finally {
    tfBusy.value = ''
    refreshReqStats()
  }
}

/** 手动导入从 tempfile 下载到本机的文件：按 kind 自动走覆盖/店铺合并 */
async function onTempImport (e) {
  const f = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!f) return
  showBusy('正在导入云端文件', '读文件并合并…', 'spinner')
  try {
    const pack = await parsePack(await f.text())
    if (pack.kind === 'sync') {
      const answer = await Dialog({
        title: '整包覆盖本机？',
        message: '这是整包同步包，会整个替换本机所有店铺和设置；想留底先导出全部数据。',
        confirmButton: true,
        cancelButton: true,
        confirmButtonText: '覆盖导入',
        cancelButtonText: '取消'
      })
      if (answer !== 'confirm') return
      const r = await importSyncPack(pack)
      report.value = r || ''
    } else if (pack.kind === 'store' || pack.kind === 'agent') {
      const r = await importStorePack(pack)
      report.value = r || ''
    } else {
      const r = await importBundle(pack)
      report.value = r || ''
    }
    const matched = (tfFiles.value || []).find(x => x.name === f.name)
    await markTempMerged(matched || { name: f.name, createdAt: Date.now() })
    busyStep('完成', 100)
    tip('云端文件已导入')
  } catch (err) {
    tip('导入失败：' + (err && err.message ? err.message : '文件格式不对'), 'error')
  } finally {
    hideBusy()
  }
}

/* 分享应用给摊友：和品牌页同一个套路——手机上直接调系统分享（能发微信），
   没有 navigator.share 就复制链接。分享的是本站首页地址，不涉及任何店铺数据。 */
/* 分享的是品牌与功能页（/home/），不是收银台首页：
   对方点开看到的是完整介绍和真实截图，比直接丢一个收银界面更容易看懂。
   用相对路径解析，换域名、挂在子目录都能指对。 */
function appShareUrl () {
  try { return new URL('home/', window.location.href).href } catch (e) { return window.location.href }
}
async function copyPlainText (text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch (e) {}
  /* 微信内置浏览器 / http 环境没有 clipboard 时用老办法 */
  try {
    const el = document.createElement('input')
    el.value = text
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(el)
    return !!ok
  } catch (e) { return false }
}
async function shareStall () {
  const url = appShareUrl()
  const data = {
    title: '83摊盈助手 · 摆摊经营，一本明白账',
    text: '开单、找零、库存、分仓、代理对账，一个手机就够；不联网也能卖货。',
    url
  }
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share(data)
      return
    } catch (e) {
      /* 用户点了取消不算失败，安静退出 */
      if (e && e.name === 'AbortError') return
    }
  }
  const ok = await copyPlainText(url)
  tip(ok ? '链接已复制，去微信粘贴发给摊友' : '复制失败，请手动复制地址栏链接')
}

async function tfCopyShare () {
  if (!tf.value) return
  const text = tempFolderShareText(tf.value)
  try {
    await navigator.clipboard.writeText(text)
    tip('云群组信息已复制，只发给本店的人')
  } catch (e) {
    tip('复制失败，请手动记录 FolderId 和 Token', 'error')
  }
}

/** 云群组创建者手动续期：立刻建新组、把当前主文件写过去，旧组标题写新组凭证。
 *  自动续期只在到期前 1/4 有效期（48 小时组为 12 小时）内跑；现场调试/想马上换组时用这个按钮。 */
async function tfRenew () {
  if (!tf.value || !store.value) { tip('先建组或接入云群组', 'error'); return }
  if (isAgent.value) { tip('代理不用续期，等创建者换组后自动跟随', 'error'); return }
  if (!tfIsCoordinator.value) { tip('只有云群组创建者能续期；其他成员等创建者换组后自动跟随', 'error'); return }
  const bound = loadTempFolder(store.value.id)
  if (!bound) { tip('本机没有云群组凭证，先接入', 'error'); return }
  if (bound.next && bound.next.folderId && !tfExpired({ ...bound.next, expiresAt: Number(bound.next.expiresAt) || 0 })) {
    tip('已经有续期云群组了，等旧组到期后会自动切过去', 'info')
    return
  }
  const answer = await Dialog({
    title: '手动续期云群组？',
    message: '会立刻新建一个 ' + tempCfg.value.folderExpiryHours + ' 小时云群组，把当前主文件写过去并切换到新组；旧组主文件会写入 next 续组信息，并尝试改旧组标题；其他成员下次同步读到 next 就切到新组。旧组里已有的数据包不会搬过去。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '续期',
    cancelButtonText: '取消'
  })
  if (answer !== 'confirm') return
  holdTempAuto(180)
  tfBusy.value = 'renew'
  showBusy('正在手动续期云群组', '新建云群组 → 写旧组主文件/next → 续期包 → 新组主文件…', 'spinner')
  try {
    const fresh = await createTempFolder({
      title: '83-' + (store.value.name || '店铺') + '-续期',
      expiryHours: tempCfg.value.folderExpiryHours
    })
    const next = {
      ...bound,
      ...fresh,
      /* 手动续期仍由当前创建者续：不把合并权交回店主本人 */
      groupOwnerCode: bound.groupOwnerCode || tempMemberCode(store.value.id),
      groupOwnerRole: bound.groupOwnerRole || (store.value.mine === false ? 'shared' : 'owner'),
      groupOwnerSince: Number(bound.groupOwnerSince) || Date.now(),
      title: (store.value.name || '店铺') + ' · 续期云群组',
      activated: true,
      previousFolderId: bound.folderId,
      previousFolder: bound.folderId,
      ownFileIds: [],
      ownMainFileIds: [],
      mergedFileIds: [],
      mergedPackIds: [],
      lastMergedAt: 0,
      ledger: '',
      mainUpdatedAt: 0,
      mainFileIds: [],
      mainFileId: '',
      next: null,
      lastAutoAt: Date.now(),
      lastRedirectAt: Date.now(),
      activatedAt: Date.now(),
      rotating: false
    }
    const redirect = {
      folderId: fresh.folderId,
      manageToken: fresh.manageToken,
      expiresAt: fresh.expiresAt,
      url: fresh.url
    }
    /* 先把新组准备好，再回头改旧组；旧组任何一步失败都不影响新组。 */
    saveTempFolder(store.value.id, next)
    applyFolderConfig(next)
    let packError = null
    try {
      const pack = await exportStorePackReady(store.value.id)
      if (pack) {
        busyStep('上传续期数据包…', 62)
        await uploadCurrentPack(pack, '续期数据包', { writeMain: false })
      }
    } catch (e) { packError = e }
    busyStep('写入新组主文件…', 82)
    await writeTempMainFile(next, store.value.id)
    const saved = loadTempFolder(store.value.id)
    /* 旧组最后处理：写带 next 的主文件 + 改标题。
       - 空云群组直接 PATCH 会 404，所以必须先有文件；
       - 就算标题没改成功，成员读旧主文件的 folder.next 也能切到新组。 */
    let oldMainError = null
    let oldRedirectError = null
    let oldExpired = tfExpired(bound)
    if (!oldExpired) {
      bound.next = redirect
      saveTempFolder(store.value.id, bound)
      try {
        busyStep('写入旧组主文件…', 92)
        await writeTempMainFile(bound, store.value.id)
      } catch (e) {
        oldMainError = e
        /* 写旧主文件都 404，说明旧组已经整组被回收，后面的改名也一定 404。 */
        if (e && (e.code === 'FOLDER_NOT_FOUND' || e.message === '云群组已过期')) {
          oldExpired = true
        }
      }
      if (!oldExpired) {
        try {
          await renameTempFolder(bound, folderRedirectTitle(redirect))
        } catch (e) {
          oldRedirectError = e
          if (e && e.code === 'FOLDER_NOT_FOUND') oldExpired = true
        }
      }
      if (saved) saveTempFolder(store.value.id, saved)
    }
    if (saved) applyFolderConfig(saved)
    tfFiles.value = []
    busyStep('完成', 100)
    const errs = []
    if (oldExpired) errs.push('旧组已过期/被回收，next 和标题都写不进去，请把新组链接直接发给成员')
    else {
      if (oldMainError) errs.push('旧组主文件写入失败：' + (oldMainError.message || '网络错误'))
      if (oldRedirectError) errs.push('旧组跳转标题写入失败：' + (oldRedirectError.message || '网络错误'))
    }
    if (packError) errs.push('数据包上传失败：' + (packError.message || '网络错误'))
    if (errs.length) tip('已续期并切到新组，但' + errs.join('；'), 'error')
    else tip('已手动续期，本机已切换到新云群组')
  } catch (e) {
    tfErr(e)
  } finally {
    tfBusy.value = ''
    hideBusy()
  }
}

async function tfUnbind () {
  const answer = await Dialog({
    title: '解除本机的云群组绑定？',
    message: '会清掉本机的 FolderId/Token。若自动续期已经新建过云群组，也会把那个续期云群组一并删除；当前云群组保留，避免影响其他成员。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '解除',
    cancelButtonText: '取消'
  })
  if (answer !== 'confirm') return
  const bound = loadTempFolder(store.value.id)
  /* 自动续期会生成 cfg.next；解绑时把这个“已经建出来但可能没人用”的续期组删掉，
     避免它继续占着 50 个文件额度、也避免自动引擎再往这里写包。 */
  const renewal = bound && bound.next && bound.next.folderId && bound.next.manageToken
    ? { ...bound.next }
    : null
  holdTempAuto(180)
  clearTempFolder(store.value.id)
  tf.value = null
  tfFiles.value = []
  tfFolderId.value = ''
  tfToken.value = ''
  tfError.value = ''
  if (renewal) {
    try {
      await deleteTempFolder(renewal)
      tip('已解除；续期云群组也已删除')
    } catch (e) {
      tip('已解除；续期云群组删除失败，可稍后在云端文件页手动清理', 'error')
    }
  } else {
    tip('已解除，本机不再保存这个云群组的 token')
  }
}


/** 导出同步包：整包 + 同步元信息，文件名带 sync 标记，避免和普通备份混在一起 */
async function doExportSync () {
  if (exportingKind.value) return
  exportingKind.value = 'sync'
  showBusy('正在打包同步包', '正在读取所有店铺分片 + 设置…', 'spinner')
  try {
    await ensureAllShardsLoaded()
    const pack = await exportSyncPack()
    const dev = state.meta.deviceId || 'device'
    const name = '83摊盈助手-同步-' + dev + '-' + new Date().toISOString().slice(0, 10) + '.json'
    const r = await saveExportFile({ name, text: await stringifyAsync(pack), mime: 'application/json;charset=utf-8' })
    if (!r.cloud && r.ok) {
      const c = pack.sync.counts
      tip('同步包已导出：' + c.products + ' 商品 / ' + c.orders + ' 订单，拿到另一台导入')
    } else if (!r.cloud && !r.ok) {
      tip('这个浏览器不让下载，请在浏览器里打开本页', 'error')
    } else if (r.cloud && r.ok) {
      tip('同步包已上传，点结果里的链接复制到浏览器下载（1 小时有效）')
    }
  } finally {
    exportingKind.value = ''
    hideBusy()
  }
}

/** 导入同步包：全量覆盖本机（不是合并），所以先二次确认 */
async function onImportSync (e) {
  const f = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!f) return
  /* 全量覆盖不可撤销：说清代价再确认（沿用页面里已有的 Dialog 函数式调用写法） */
  const answer = await Dialog({
    title: '覆盖本机数据？',
    message: '同步包会整个替换本机的商品、库存、订单、店铺和代理，连主题、字号、头像、店名也一起变成对面那台的样子；本机现有数据不作保留。想留底就先「导出全部数据」。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '覆盖导入',
    cancelButtonText: '取消'
  })
  if (answer !== 'confirm') return
  syncing.value = true
  showBusy('正在导入同步包', '读文件…', 'spinner')
  try {
    const text = await f.text()
    busyStep('解析同步包…', 45)
    const pack = await parsePack(text)
    busyStep('整体替换本机数据…', 75)
    const r = await importSyncPack(pack)
    report.value = r || ''
    busyStep('完成', 100)
    tip('设备同步完成')
  } catch (err) {
    tip('同步失败：' + (err && err.message ? err.message : '文件格式不对'), 'error')
  } finally {
    syncing.value = false
    hideBusy()
  }
}

/** 上次同步的人类可读时间 */
const lastSyncText = computed(() => {
  const t = state.meta.lastSyncAt || 0
  if (!t) return '还没同步过'
  const d = new Date(t)
  const pad = n => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
})

/** 把文本里的 JSON 抠出来解析：容忍 BOM、前后空白、被聊天工具加的说明行。
 *  真正的解压和 JSON.parse 在 Worker 线程里做（见 core/sync-codec），所以是异步的。 */
function parsePack (raw) {
  return decodePack(raw)
}
async function onImport (e) {
  const f = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!f) return
  importing.value = true
  showBusy('正在导入并合并', '读文件…', 'spinner')
  try {
    const text = await f.text()
    busyStep('解析数据包…', 45)
    const pack = await parsePack(text)
    busyStep('合并到本机数据库…', 70)
    const r = await importBundle(pack)
    report.value = r ? r : ''
    busyStep('完成', 100)
    tip('合并完成')
  } catch (err) {
    tip('导入失败：' + (err && err.message ? err.message : '文件格式不对'))
  } finally {
    importing.value = false
    hideBusy()
  }
}

/* 恢复示例数据：同样走 Varlet Dialog（和别的危险操作保持一致，别一半 window.confirm 一半弹窗） */
async function reset () {
  /* 【安全】-示例是整份覆盖写回，账本里已经有货有单时不能一键盖掉：
     先让用户导出或清空，别把真账本当演示数据洗了。 */
  const busyLedger = (state.collections.products || []).length + (state.collections.orders || []).length
  if (busyLedger > 0) {
    await Dialog({
      title: '账本里已经有数据了',
      message: '示例账本是整份写回的，会盖掉你现在的商品和订单。'
        + '想留着真账本：先去「数据同步」导出店铺包，或用「清空全部」腾出一台干净设备，再来恢复示例。',
      confirmButtonText: '知道了'
    })
    return
  }
  const answer = await Dialog({
    title: '恢复示例数据？',
    message: '会用示例账本替换这份空账本，写进两家示范店（商品、订单、库存、仓库、日志），'
      + '头像和主题设置保留。示例里的收款码是官方演示图，换成自己的在「收款二维码」里改。',
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: '恢复示例',
    cancelButtonText: '算了'
  })
  if (answer !== 'confirm') return
  showBusy('正在恢复示例数据', '写回示例商品、分类、库存与订单…', 'spinner')
  try {
    await resetDemo()
    busyStep('完成', 100)
    tip('已恢复示例数据')
  } finally {
    hideBusy()
  }
}
</script>

<template>
  <div class="page me">

    <div class="topbar">
      <div class="topbar-id">
        <span class="topbar-mark"><BrandMark :size="26" /></span>
        <div>
          <div class="title">我的</div>
          <div class="sub">{{ isAgent ? '代理 · ' + (agentProfile ? agentProfile.name : '') : '店主' }} · 83摊盈助手</div>
        </div>
      </div>
      <button class="icon-btn" aria-label="操作日志" @click="openLogs"><AppIcon name="log" :size="18" /></button>
    </div>

    <!-- 身份卡：一眼看清「我是谁 / 在哪家店」，其余全收进下面几折叠。
         账号登录收进副标题右侧的小胶囊：游客也能离线开单，登录只是可选动作，
         不值得在首屏单独占一张卡。 -->
    <div class="card hero">
      <BrandMark class="hero-ip" :size="104" aria-hidden="true" />
      <div class="hero-top">
        <button class="thumb avatar-btn" :style="{ width: '60px', height: '60px' }" aria-label="更换头像" @click="avatarOpen = true">
          <img loading="lazy" decoding="async" v-if="state.settings.avatar" :src="state.settings.avatar" alt="头像" />
          <AppIcon v-else name="user" :size="24" />
        </button>
        <div style="flex:1;min-width:0">
          <input class="name-input" :value="state.settings.shopName" @change="setName" />
          <div class="hero-sub">
            <span class="pill" :class="isAgent ? 'agent' : 'owner'">{{ isAgent ? '代理身份' : (isSharedOwner ? '共享店主' : '店主身份') }}</span>
            <span class="hero-store"><i class="store-dot"></i>{{ tf ? '已接云群组' : '数据存本机' }}</span>
            <button
              class="hero-account"
              type="button"
              :title="authUser.id ? ('已登录 ' + (authUser.email || '邮箱账号') + '，点开账号') : '邮箱登录 / 注册，登录后数据包带用户 ID'"
              @click="loginOpen = true"
            >
              <AppIcon name="user" :size="11" />{{ authUser.id ? '账号' : '邮箱登录' }}
            </button>
          </div>
        </div>
      </div>
      <div class="hero-stats">
        <span><b>{{ heroStats.products }}</b><small>商品</small></span>
        <span><b>{{ heroStats.orders }}</b><small>订单</small></span>
        <span><b>{{ stores.length }}</b><small>家店</small></span>
      </div>
      <!-- 底行：左边本机号、右边分享。分享按钮放这一行而不是右上角，
           是因为卡片右上角有 104px 的品牌水印图形，按钮压上去会挡住它。 -->
      <div class="hero-foot">
        <span class="hero-device mono">本机 {{ deviceId }}</span>
        <button class="hero-share" type="button" aria-label="分享 83摊盈助手给摊友" @click="shareStall">
          <AppIcon name="link" :size="13" /><span>分享给摊友</span>
        </button>
      </div>
    </div>

    <div class="me-zone"><span>店铺</span><i>认店、对账、拉人一起干</i></div>

    <!-- 店铺与身份 -->
    <div class="fold fold-stores" :class="{ open: sec.stores }">
      <button class="fold-head" @click="toggle('stores')">
        <span class="fh-l"><AppIcon name="shop" :size="17" /><b>店铺与身份</b></span>
        <span class="fh-r"><span>{{ stores.length }} 家店 · 本店 {{ identities.length }} 个身份</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </button>
      <div v-if="sec.stores" class="fold-body">
        <div class="mini-head">店铺</div>
        <button
          v-for="s in visibleStores"
          :key="s.id"
          class="row"
          @click="pickStore(s)"
        >
          <span class="ico"><AppIcon name="shop" :size="18" /></span>
          <span class="txt">
            <b>{{ s.name }}</b>
            <span>
              <em v-if="s.asAgent" class="store-tag agent">代理</em>
              <em v-else-if="!s.mine" class="store-tag">共享店主</em>
              <em v-else-if="s.sample" class="store-tag">示例</em>
              {{ s.warehouseIds && s.warehouseIds.length ? s.warehouseIds.length + ' 个供货仓' : '未挂仓库' }}
            </span>
          </span>
          <span class="row-tail">
            <span v-if="store && store.id === s.id" class="using sm">使用中</span>
            <span v-else-if="s.asAgent" class="hint">走代理身份</span>
            <button v-else-if="isAgent && (s.mine || s.coManaged)" class="chip sm" @click.stop="pickStore(s)">切回</button>
            <button v-else-if="allow('store:write')" class="chip sm" @click.stop="pickStore(s)">切换</button>
            <span v-else class="hint">只读</span>
            <button
              v-if="!isAgent && storeOps(s).length"
              class="more-btn"
              aria-label="店铺操作"
              @click.stop="openStoreMenu(s)"
            ><AppIcon name="dots" :size="17" /></button>
          </span>
        </button>
        <div v-if="allow('store:write')" style="display:flex;gap:8px;margin-top:10px">
          <input v-model="newStoreName" class="inp" placeholder="新店铺名，如 周末市集摊位" style="flex:1" />
          <var-button size="normal" type="primary" @click="addStore">建店</var-button>
        </div>

        <div class="mini-head" style="margin-top:16px">身份（店主 / 代理，随时切）</div>
        <div v-for="it in identities" :key="it.id || 'owner'" class="id-row">
          <span class="id-badge" :class="it.kind">{{ it.kind === 'owner' ? '店' : (it.kind === 'shared' ? '共' : '代') }}</span>
          <span class="id-meta">
            <b>{{ it.name }}</b>
            <span class="hint">{{ it.sub }}</span>
          </span>
          <span class="row-tail">
            <span v-if="currentIdentity === it.id" class="using sm">使用中</span>
            <button v-else class="chip sm" @click="useIdentity(it.id)">切到这里</button>
            <button class="more-btn" aria-label="身份操作" @click.stop="openIdentityMenu(it)">
              <AppIcon name="dots" :size="17" />
            </button>
          </span>
        </div>
        <div class="hint" style="padding:8px 0 2px;line-height:1.8">
          代理身份看不到成本和毛利，商品、分类、库存只能看不能改；切换身份用的是同一份数据，不会重新加载。
        </div>
      </div>
    </div>

    <!-- 数据同步：自动 / 手动 / 文件，按这家店选，店主与共享店铺者可改 -->
    <div class="fold fold-data" :class="{ open: sec.data }">
      <button class="fold-head" @click="toggle('data')">
        <span class="fh-l"><AppIcon name="sync" :size="17" /><b>数据同步</b></span>
        <span class="fh-r"><span>{{ syncModesShort }}<template v-if="cloudOn"> · {{ tf ? tfExpiryShort : '未开云群组' }}</template></span><AppIcon class="chev" name="chev" :size="14" /></span>
      </button>
      <div v-if="sec.data" class="fold-body">
        <div class="mini-head mini-head-help">
          <span class="mh-left">
            <b>对账方式</b><i>可多选</i>
            <HelpTip
              title="对账方式怎么选"
              tip="三种方式可以叠加，至少留一种。先按店里的实际情况选，不用全开。"
              :points="[
                { icon: 'sync', title: '自动云对账', note: '推荐', text: '应用开着就每 15 分钟上传本店、等 40 秒再拉别人的包，不用人管。' },
                { icon: 'clock', title: '手动云对账', text: '不后台跑；点「立即对账」才上传并拉取，省流量、时机自己掌握。' },
                { icon: 'box', title: '文件对账', text: '不接云群组，只有导出 / 导入文件时才动数据，适合换手机或发给别人。' }
              ]"
              example="店里有代理经常收单 → 自动云 + 手动云；换手机或把整店交给合伙人 → 文件对账导出店铺包。"
            />
          </span>
        </div>
        <div class="sync-mode-list">
          <button class="sync-mode" :data-on="hasSyncMode('auto')" :disabled="!canEditCloudRules" :title="canEditCloudRules ? '自动云对账（推荐）' : '只能由店主或共享店铺者设置'" @click="toggleSyncMode('auto')">
            <span class="sm-check"><AppIcon v-if="hasSyncMode('auto')" name="check" :size="12" /></span>
            <b>自动云对账</b><em>荐</em>
          </button>
          <button class="sync-mode" :data-on="hasSyncMode('manual')" :disabled="!canEditCloudRules" @click="toggleSyncMode('manual')">
            <span class="sm-check"><AppIcon v-if="hasSyncMode('manual')" name="check" :size="12" /></span>
            <b>手动云对账</b>
          </button>
          <button class="sync-mode" :data-on="hasSyncMode('file')" :disabled="!canEditCloudRules" @click="toggleSyncMode('file')">
            <span class="sm-check"><AppIcon v-if="hasSyncMode('file')" name="check" :size="12" /></span>
            <b>文件对账</b>
          </button>
        </div>
        <div v-if="!canEditCloudRules" class="hint" style="margin-top:7px">对账方式以这家店为准，由店主或共享店铺者设置；代理只读。</div>

        <!-- 【云导出】-微信里直接下载常被拦：开启后所有导出先传 tempfile，给 1 小时链接 -->
        <div class="mini-head mini-head-help">
          <span class="mh-left"><b>导出方式</b>
            <HelpTip
              title="云导出是什么"
              tip="微信里直接点下载经常被拦；云导出先把文件放到临时链接，再用浏览器取回。"
              :points="[
                { icon: 'upload', title: '开启后', text: '导出先上传到临时云空间，默认存 1 小时，完成后给你一条下载链接。' },
                { icon: 'link', title: '微信里取文件', text: '复制链接，到系统浏览器粘贴打开就能下载；也可以点右上角「···」→「在浏览器打开」。' },
                { icon: 'box', title: '不开也能导', text: '仍由浏览器直接下载；微信内置浏览器可能拦截，适合电脑或系统浏览器。' }
              ]"
              example="在微信里把商品明细发给合伙人 → 开云导出，复制链接到 Safari / Chrome 下载。"
            />
          </span>
        </div>
        <div class="export-row">
          <span class="ex-ico"><AppIcon name="cloud" :size="16" /></span>
          <span class="ex-txt"><b>云导出</b><small>微信里取文件更稳 · 链接存 1 小时</small></span>
          <var-switch :model-value="!!state.settings.cloudExport" :size="19" @update:model-value="toggleCloudExport" />
        </div>

        <div v-if="inWeChat" class="banner" style="margin:10px 0">
          <AppIcon name="alert" :size="16" />
          <span v-if="state.settings.cloudExport">微信里已开启云导出：导出后复制结果里的下载链接，到系统浏览器粘贴打开；也可以点右上角「···」→「在浏览器打开」。</span>
          <span v-else>微信里点不动下载。可以在上面打开「云导出」，导出后拿链接去浏览器下载；或点右上角「···」→「在浏览器打开」。</span>
        </div>

        <div v-if="cloudOn">
        <div class="mini-head mini-head-help">
          <span class="mh-left"><b>云群组</b><i>{{ tempCfg.folderExpiryHours }} 小时有效</i>
            <HelpTip
              title="云群组怎么用"
              tip="云群组就是一台多设备共用的云端文件柜，所有人最后看同一份主文件。"
              :points="[
                { icon: 'user', title: '谁来合并', text: '创建者统一合并所有成员；其他成员只拉创建者那一份，避免互相覆盖。' },
                { icon: 'clock', title: '有效期', text: '默认 ' + tempCfg.folderExpiryHours + ' 小时；创建者会在到期前 ' + renewLeadText.value + '（有效期的 1/4）自动续一期，也可以点「延长云群组有效期」手动续。' },
                { icon: 'layers', title: '容量', text: '最多 50 个文件，单个文件不超过 100MB。' },
                { icon: 'link', title: '怎么接入', text: '自己开一个，或把创建者发来的整段信息粘进来；信息只存本机，别发群里。' },
                { icon: 'box', title: '数据中转', text: '云群组由 tempfile 提供文件暂存，到期自动清理；本机账本才是主数据。' }
              ]"
              example="创建者开组并复制信息发给代理 → 代理粘贴接入，收单后点「立即对账」，创建者那边就能合并到。"
            />
          </span>
        </div>
        <div v-if="devMode" class="hint sync-quota">
          本机记录 <b>{{ reqStats.count }}</b> 次 · 服务端剩余
          <b :style="{ color: (reqStats.serverRemaining != null && reqStats.serverRemaining <= 40) ? 'var(--clay)' : 'var(--jade)' }">{{ reqStats.serverRemaining == null ? '—' : reqStats.serverRemaining }}/{{ reqStats.limit }}</b>
          · {{ reqResetText }}
        </div>
        <div class="cloud-credit">云群组功能由 <a href="https://tempfile.org" target="_blank" rel="noopener noreferrer">tempfile</a> 支持</div>
        <div v-if="!tf" class="store-box" style="padding:10px 11px">
          <textarea v-model="tfPaste" class="inp" rows="3" placeholder="把创建者发来的云群组信息整段粘到这里（链接或 FolderId + Token 都行）" style="width:100%;resize:vertical;line-height:1.6"></textarea>
          <div class="chips" style="margin-top:9px">
            <button class="chip sm" :disabled="!!tfBusy" @click="tfPasteBind">{{ tfBusy === 'join' ? '正在识别…' : '粘贴，自动接上' }}</button>
            <span class="hint" style="margin-left:auto;align-self:center">只存本机，别发群里</span>
          </div>
          <div class="hint" style="padding:8px 2px 4px">识别失败时，手动填这两项：</div>
          <input v-model="tfFolderId" class="inp" placeholder="FolderId（创建者发你的那串）" style="width:100%" />
          <input v-model="tfToken" class="inp" placeholder="ManageToken" style="width:100%;margin-top:6px" />
          <div class="chips" style="margin-top:9px">
            <button v-if="!isAgent" class="chip" :disabled="!!tfBusy" @click="tfCreate">{{ tfBusy === 'create' ? '正在开启…' : '开启云群组' }}</button>
            <button class="chip sm" :disabled="!!tfBusy" @click="tfJoin">{{ tfBusy === 'join' ? '正在接入…' : '用云群组信息接入' }}</button>
          </div>
        </div>

        <div v-else class="store-box" style="padding:10px 11px">
          <div class="db-head">
            <b>{{ tf.title || '云群组' }}</b>
            <span class="tnum" :style="{ color: tfExpiryShort === '已过期' ? 'var(--clay)' : 'var(--jade)' }">{{ tfExpiryShort }}</span>
          </div>
          <div class="hint" style="margin-top:4px;line-height:1.7">
            <span class="tnum">{{ tfExpiryText }}</span> · <span class="tnum" :style="{ color: tfExpired(tf) ? 'var(--clay)' : 'var(--mute)' }">{{ tfRenewAtText }}</span>
            <span v-if="!tfExpired(tf)">（提前 {{ renewLeadText }}）</span>
          </div>
          <div class="hint mono" style="word-break:break-all;margin-top:2px">{{ tf.folderId }}</div>
          <!-- 成员数：日常只讲「几个人在用」，记不记、检没检这些调试信息只在开发模式显示 -->
          <div class="hint" style="margin-top:4px;line-height:1.7">
            本机已接入 · {{ cloudMembersText }}
          </div>
          <div v-if="devMode" class="hint dev-meta" style="margin-top:2px;line-height:1.7">
            创建者：{{ tfIsCoordinator ? '本机' : (tf.groupOwnerCode || OWNER_CODE) }}<br>
            本机记录：{{ cloudMembersText }} · {{ cloudCheckedText }} 检查
            <span v-if="tf.cloudFolder && tf.cloudFolder.mainCopies">· {{ tf.cloudFolder.mainCopies }} 份主文件</span>
            <span v-if="tf.lastPullSig" style="color:var(--jade)">· 已对齐</span>
          </div>
          <div v-if="tfError" class="cloud-fail">
            <b>云群组暂时不可用</b>
            <span>{{ tfError }}</span>
            <small>本机账本没有受影响；先点「刷新文件」重试，或重新接入云群组。</small>
          </div>
          <div class="chips" style="margin-top:8px">
            <button class="chip sm" :disabled="!!tfBusy" @click="tfRefresh()">{{ tfBusy === 'refresh' ? '刷新中…' : '刷新文件' }}</button>
            <button class="chip sm" :disabled="!!tfBusy" @click="tfPullAll">{{ tfBusy === 'autoPull' ? '正在对账…' : '立即对账' }}</button>
            <button class="chip sm" :disabled="!!tfBusy" @click="tfCopyShare">复制云群组信息</button>
            <button v-if="tf && tf.pendingMainRetry" class="chip sm" :disabled="!!tfBusy" @click="tfRetryMainOnly">重试写主文件</button>
            <button v-if="tfIsCoordinator && !isAgent" class="chip sm" :disabled="!!tfBusy" @click="tfRenew">{{ tfBusy === 'renew' ? '正在续期…' : '延长云群组有效期' }}</button>
            <button class="chip sm danger" :disabled="!!tfBusy" @click="tfUnbind">退出云群组</button>
          </div>

          <div v-if="hasSyncMode('auto')" class="hint-line" style="margin:9px 0 2px">
            <span>自动云对账每 {{ tempCfg.autoSyncMinutes }} 分钟跑一轮</span>
            <HelpTip
              title="自动云对账是怎么跑一轮的"
              tip="自动云对账在后台按固定节奏跑，不用一直盯着页面。"
              :points="[
                { icon: 'clock', title: '多久一次', text: '应用开着时每 ' + tempCfg.autoSyncMinutes + ' 分钟跑一轮，不是每秒实时传。' },
                { icon: 'sync', title: '一轮做什么', text: '先把本店整包传上去，等 ' + tempCfg.syncOpGapSeconds + ' 秒再拉别人的包合并，避免两个请求挤在一起。' },
                { icon: 'history', title: '息屏后回来', text: '关页或息屏很久再打开，会按上次对账时间补跑一轮。' },
                { icon: 'alert', title: '什么时候停', text: '切店、点手动按钮、页面切到后台时，会先停下当前这一轮。' }
              ]"
              example="代理收了几单后息屏 1 小时 → 再打开时自动补对一次，创建者那边就能看到这几单。"
            />
          </div>
          <div class="hint" :style="{ color: autoRunning ? 'var(--jade)' : 'var(--mute)', marginTop: '7px' }">
            <template v-if="hasSyncMode('auto')">
              {{ autoRunning ? ('本轮 ' + autoRunStartText + ' 开始') : ('上次开始 ' + autoLastText) }} · 下次约 {{ autoNextText }} · {{ autoRunning ? '正在对账…' : (autoStatus || '等待下一轮') }}
            </template>
            <template v-else>手动模式 · 点「立即对账」才运行</template>
          </div>
          <div class="hint-line" style="margin-top:2px;color:var(--mute)">
            <span>手动对账本小时还剩 {{ manualOpsLeft }} 次 · 两次间隔 {{ tempCfg.manualIntervalSeconds }} 秒</span>
            <HelpTip
              title="手动对账次数怎么算"
              :tip="'手动云对账每小时最多 ' + MANUAL_LIMIT + ' 次，留给现场补对。'"
              :points="[
                { icon: 'upload', title: '上传 / 下拉', text: '上传一次算 1 次，下拉一次算 1 次；两次独立操作至少隔 ' + tempCfg.manualIntervalSeconds + ' 秒。' },
                { icon: 'sync', title: '立即对账', text: '会同时上传和下拉，所以一次算 2 次。' },
                { icon: 'clock', title: '额度什么时候回', text: '按最近 1 小时滚动计算，过一小时自动释放。' },
                { icon: 'check', title: '自动不占额度', text: '自动云对账后台跑的轮次，不扣这里的 ' + MANUAL_LIMIT + ' 次。' }
              ]"
            />
            <span v-if="tf && tf.pendingMainRetry" style="color:#b45309">· 主文件待补写</span>
          </div>
          <button class="row" :disabled="!!tfBusy" @click="tfUploadStore">
            <span class="ico"><AppIcon name="upload" :size="18" /></span>
            <span class="txt"><b>{{ tfBusy === 'upload' ? '正在上传…' : '手动上传本店全量包' }}</b></span>
          </button>

          <div v-if="tfFiles.length" style="margin-top:8px">
            <div v-for="f in tfFiles" :key="f.id || f.name" class="db-line">
              <div class="db-head">
                <b style="font-size:12px;word-break:break-all" :title="f.name">{{ friendlyTempFileName(f) }}</b>
                <span class="tnum">{{ fmtBytes(f.size) }}</span>
              </div>
              <div class="chips" style="margin-top:4px">
                <button class="chip sm" :disabled="!!tfBusy" @click="tfPull(f)">{{ tfBusy === 'pull:' + f.id ? '正在拉取…' : '拉取并导入' }}</button>
                <a class="chip sm" :href="publicDownloadUrl(f)" target="_blank" rel="noopener" style="text-decoration:none">下载</a>
              </div>
            </div>
          </div>
        </div>

        </div>

        <div class="mini-head mini-head-help">
          <span class="mh-left"><b>数据交账</b><i>按场景选</i>
            <HelpTip
              title="什么时候用文件交账"
              tip="店铺包只搬「一家店」，日常还是走上面的云群组。"
              :points="[
                { icon: 'shop', title: '导出店铺包', text: '只带这一家店的商品、库存、订单，文件小，适合发给代理或共管店主。' },
                { icon: 'box', title: '导入店铺包', text: '同店就合并更新；本机没有的新店会新建并切换，你原来的店不动。' },
                { icon: 'alert', title: '什么时候别用', text: '同一台设备、同一个浏览器本来就看同一份数据，不用来回传。' }
              ]"
              example="把店铺包发给代理 → 代理手机上多一家共管店，他自己原来的店不受影响。"
            />
          </span>
        </div>

        <div class="handoff-grid">
          <button class="handoff-card shop" :disabled="!!exportingKind" @click="doExportStore">
            <span class="hc-ico"><AppIcon name="shop" :size="18" /></span>
            <b>{{ exportingKind === 'store' ? '正在准备导出…' : '导出店铺包' }} <em class="hc-tag">只这家店</em></b>
          </button>
          <label class="handoff-card shop" style="cursor:pointer">
            <input type="file" accept=".json,.txt,.pack,application/json,text/plain" style="display:none" :disabled="importing" @change="onImportStore" />
            <span class="hc-ico"><AppIcon name="box" :size="18" /></span>
            <b>{{ importing ? '正在导入…' : '导入店铺包' }} <em class="hc-tag">更新 / 新店</em></b>
          </label>
        </div>

        <div class="mini-head mini-head-help">
          <span class="mh-left"><b>同一人 · 另一台设备</b><i>整机</i>
            <HelpTip
              title="整机同步怎么选"
              tip="换手机或手机 ↔ 电脑时，整台设备的店铺和设置一起搬。"
              :points="[
                { icon: 'layers', title: '整机搬什么', text: '所有店铺、商品、订单和设置一起走，不是只搬一家店。' },
                { icon: 'link', title: '云中转同步码', text: '上传成 1 小时云端文件，另一台输一串码就能取回，不用找文件。' },
                { icon: 'alert', title: '覆盖风险', text: '用码导入会整机覆盖；只想更新一家店，请用上面的「导入店铺包」。' }
              ]"
              example="旧手机生成同步码 → 新手机输入同一串码，全部店铺和设置一次搬完。"
            />
          </span>
        </div>
        <div class="sync-code-card">
          <div class="sc-head">
            <span class="sc-ico"><AppIcon name="link" :size="18" /></span>
            <div><b>云中转同步码</b></div>
          </div>
          <div v-if="syncCodeInfo" class="sc-result">
            <div class="sc-code"><span>同步码</span><b class="mono">{{ syncCodeInfo.code }}</b></div>
            <button class="chip sm" @click="copySyncCode">复制</button>
          </div>
          <button v-else class="sc-make" :disabled="syncCodeBusy" @click="makeSyncCode">
            <AppIcon name="upload" :size="16" />
            {{ syncCodeBusy ? '正在上传全部数据…' : '生成同步码（上传全部数据）' }}
          </button>
          <div v-if="syncCodeInfo" class="sc-meta">
            <span>{{ syncCodeExpiryText }}</span>
            <span v-if="syncCodeInfo.bytes"> · {{ fmtBytes(syncCodeInfo.bytes) }}</span>
            <span v-if="syncCodeInfo.counts"> · {{ syncCodeInfo.counts.stores }} 店 / {{ syncCodeInfo.counts.orders }} 订单</span>
            <button class="link-btn" :disabled="syncCodeBusy" @click="makeSyncCode">重新生成</button>
          </div>
          <div class="sc-import">
            <input v-model="syncCodeInput" class="inp" placeholder="输入另一台生成的同步码" />
            <button class="sc-import-btn" :disabled="syncCodeBusy" @click="importFromSyncCode">用码同步</button>
          </div>
          <div class="hint" style="line-height:1.7;margin-top:6px">
            1 小时内有效 · 用码导入会整机覆盖
          </div>
        </div>

        <div class="handoff-grid">
          <button class="handoff-card all" :disabled="!!exportingKind" @click="doExportSync">
            <span class="hc-ico"><AppIcon name="layers" :size="18" /></span>
            <b>{{ exportingKind === 'sync' ? '正在准备导出…' : '导出全部数据' }} <em class="hc-tag">整机</em></b>
          </button>
          <label class="handoff-card all" style="cursor:pointer">
            <input type="file" accept=".json,application/json" style="display:none" @change="onImportSync" />
            <span class="hc-ico"><AppIcon name="sync" :size="18" /></span>
            <b>{{ syncing ? '正在覆盖…' : '导入全部数据' }} <em class="hc-tag">整机</em></b>
          </label>
        </div>

        <div class="mini-head mini-head-help">
          <span class="mh-left"><b>兜底</b><i>已下载的文件</i>
            <HelpTip
              title="什么时候从这里导入"
              tip="浏览器或微信不让直接取回时，先落成文件，再从这里选回来。"
              :points="[
                { icon: 'download', title: '先把文件存下来', text: '在微信里长按下载链接，存到「文件」或手机的下载目录。' },
                { icon: 'upload', title: '再从这里选它', text: '店铺包、整机包都认，按文件内容自动判断，不需要你区分。' }
              ]"
              example="微信里点下载没反应 → 长按链接存到「文件」，再回来从这里选。"
            />
          </span>
        </div>
        <div class="handoff-grid">
          <label class="handoff-card wide" style="cursor:pointer">
            <input type="file" accept=".json,.txt,.pack,application/json,text/plain" style="display:none" @change="onTempImport" />
            <span class="hc-ico"><AppIcon name="upload" :size="18" /></span>
            <b>导入下载好的数据文件</b>
          </label>
        </div>

        <button class="data-more" :data-on="dataAdv" @click="dataAdv = !dataAdv">
          <span class="dm-l">
            <span class="dm-ico"><AppIcon name="box" :size="15" /></span>
            <span class="dm-txt"><b>本机存储与维护</b><em>体检 · 压缩 · 重建</em></span>
          </span>
          <AppIcon name="chev" :size="15" class="chev" :style="{ transform: dataAdv ? 'rotate(90deg)' : 'none' }" />
        </button>
        <div v-if="dataAdv">
        <div class="mini-head mini-head-help">
          <span class="mh-left"><b>存储体检</b>
            <HelpTip
              title="为什么数据会越占越多"
              tip="数据都存在这台设备上，商品图、订单、库存流水会越用越多。这里能看清每类数据各占多少；想立刻把占位收回去，点下面的「重建当前库」，数据不会丢，只是把文件重新整理一遍。"
              example="导过几次大包以后文件变大 → 点「重建当前库」，体积从 2.6MB 回到 300KB 左右，商品和订单一条不少。"
            />
          </span>
        </div>
        <button class="row" @click="loadDetail">
          <span class="ico"><AppIcon name="box" :size="18" /></span>
          <span class="txt">
            <b>{{ detail ? '明细合计 ' + fmtBytes(detail.total) + ' · ' + detail.dbs.length + ' 个库' : (usage && usage.estimate && usage.estimate.usage != null ? '站点用量 ' + fmtBytes(usage.estimate.usage) : '点一下测量') }}</b>
            <span v-if="writeInfo" class="hint" style="display:block;margin-top:2px">{{ writeInfo }}</span>
            <span>{{ detail ? '浏览器口径 ' + (usage && usage.estimate ? fmtBytes(usage.estimate.usage) : '—') + usageBreakdown + '（这个数字是估算、会滞后，以左边明细为准）' : '浏览器只给整个站点一个数；点开能看清每个库、每类数据各占多少' }}</span>
          </span>
          <span class="right" style="color:var(--jade)">{{ busying === 'detail' ? '测量中…' : '明细' }}</span>
        </button>

        <div v-if="detail" class="store-box">
          <div v-for="d in detail.dbs" :key="d.name" class="db-line">
            <div class="db-head">
              <b>{{ d.name === detail.current ? '当前库' : (/^stall3/i.test(d.name) ? '旧库' : '其他库') }} · {{ d.name }}</b>
              <span class="tnum">{{ fmtBytes(d.size) }}</span>
            </div>
            <div v-if="d.name === detail.current && topCollections.length" class="db-keys">
              <span v-for="c in topCollections" :key="c.k" class="db-k">
                {{ c.k }} <em class="tnum">{{ fmtBytes(c.b) }}</em>
              </span>
            </div>
            <div v-else-if="d.name !== detail.current" class="hint">{{ /^stall3/i.test(d.name) ? '换配置档 / 清空数据时留下的旧数据' : '同站点下别的应用留下的库，不归本程序管' }}</div>
          </div>
        </div>

        <button class="row" :disabled="busying === 'compact'" @click="doCompact">
          <span class="ico"><AppIcon name="layers" :size="18" /></span>
          <span class="txt"><b>压缩数据（图片）</b><span>商品图超过 60KB 重压到 320px；重复的库存行合并。日志和库存流水属追溯依据，一律不动</span></span>
        </button>
        <button class="row danger" :disabled="busying === 'rebuild'" @click="doRebuild">
          <span class="ico"><AppIcon name="sync" :size="18" /></span>
          <span class="txt"><b>重建当前库（缩回真实体积）</b><span>搬进新库 + 校验通过才切换 + 旧库自动删除；旧库全程不动，中断也不丢数据</span></span>
        </button>
        <button v-if="staleDbs.length" class="row danger" @click="doDropStale">
          <span class="ico clay"><AppIcon name="trash" :size="18" /></span>
          <span class="txt"><b style="color:var(--clay)">清理 {{ staleDbs.length }} 个旧库</b><span>只删历史配置档留下的库，当前库一律保留</span></span>
        </button>

        </div>

        <div v-if="report" class="banner jade" style="margin:10px 0 0">
          <AppIcon name="sync" :size="16" />{{ report }}
        </div>
      </div>
    </div>

    <!-- 成员与协作：和店铺、对账同属「这家店怎么运转」，做成第三行折叠，
         不再用一张常驻卡片把「收银与账本」的分区标题顶下去。 -->
    <div v-if="allow('store:write') || isAgent" class="fold" :class="{ open: sec.team }">
      <button class="fold-head" @click="toggle('team')">
        <span class="fh-l"><AppIcon name="user" :size="17" /><b>成员与协作</b></span>
        <span class="fh-r"><span>{{ isAgent ? '代卖身份' : ('代理 ' + collabCounts.agent + ' · 共享 ' + collabCounts.shared + ' / 8') }}</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </button>
      <div v-if="sec.team" class="fold-body">
        <div class="collab-actions" style="margin-top:0">
          <button v-if="allow('store:write')" class="chip" @click="openAgentPanel">
            <AppIcon name="user" :size="14" /> 代理管理
          </button>
          <button v-if="allow('store:write') && store && store.mine" class="chip" @click="openSharedPanel">
            <AppIcon name="layers" :size="14" /> 共享店主
          </button>
          <button v-if="isAgent" class="chip" @click="agentHandoff">
            <AppIcon :name="tf ? 'upload' : 'download'" :size="14" /> {{ tf ? '交给店主（本店数据）' : '文件对账（导出店铺包）' }}
          </button>
        </div>
        <div class="hint" style="margin-top:9px;line-height:1.7">
          {{ isAgent ? '代理只能卖货，成本和毛利不可见；订单会合并回店主。' : '代理帮卖、共享店主一起管账，权限随时能收回；共享名额最多 8 个。' }}
        </div>
        <div v-if="isAgent && !tf" class="collab-hint">
          本店还没接云群组：点上面的按钮会把这家店打包成文件，发给店主在「导入店铺包」里导入就行。
        </div>
      </div>
    </div>

    <div class="me-zone"><span>收银与账本</span><i>每天开摊要用的</i></div>

    <!-- 收银台 -->
    <div class="fold fold-cash" :class="{ open: sec.cash }">
      <button class="fold-head" @click="toggle('cash')">
        <span class="fh-l"><BrandMark :size="18" /><b>收银台</b></span>
        <span class="fh-r"><span>{{ state.settings.sellLayout === 'two' ? '两栏' : '单栏' }} · 折扣 {{ discountFloor }}折起</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </button>
      <div v-if="sec.cash" class="fold-body">
        <!-- 收银偏好：三条开关做成带图标的行卡，和下面的布局/折扣块同宽同圆角 -->
        <div class="cash-switch-list">
          <div class="cash-switch">
            <span class="cs-ico"><AppIcon name="chart" :size="16" /></span>
            <span class="cs-txt"><b>显示成本 / 毛利</b><small>给自己看；代理身份永远不显示</small></span>
            <var-switch :model-value="!!state.settings.showCost" :size="19" @update:model-value="v => setSetting('showCost', !!v)" />
          </div>
          <div class="cash-switch">
            <span class="cs-ico"><AppIcon name="speaker" :size="16" /></span>
            <span class="cs-txt"><b>收款后语音播报</b><small>报金额和找零，手上忙时不用盯屏</small></span>
            <var-switch :model-value="!!state.settings.voice" :size="19" @update:model-value="v => setSetting('voice', !!v)" />
          </div>
          <div class="cash-switch">
            <span class="cs-ico"><AppIcon name="qrcode" :size="16" /></span>
            <span class="cs-txt"><b>显示收款二维码</b><small>没填码就不占收银台位置</small></span>
            <var-switch :model-value="state.settings.showQR !== false" :size="19" @update:model-value="v => setSetting('showQR', !!v)" />
          </div>
        </div>

        <!-- 语音来源：开着播报才展开。系统语音零配置；拼接语音包按方言/音色念，音频按需下载 -->
        <div v-if="state.settings.voice" class="vp-panel">
          <div class="vp-row">
            <span class="vp-label">语音来源</span>
            <div class="vp-seg">
              <button :class="{ on: voiceMode === 'system' }" @click="setSetting('voiceMode', 'system')">系统语音</button>
              <button :class="{ on: voiceMode === 'pack' }" @click="setSetting('voiceMode', 'pack')">拼接语音包</button>
            </div>
          </div>

              <div class="vp-row">
                <span class="vp-label">播报收款方式</span>
                <var-switch :model-value="state.settings.voiceWithMethod !== false" :size="17" @update:model-value="v => setSetting('voiceWithMethod', !!v)" />
              </div>
              <div class="vp-row">
                <span class="vp-label">播报商品件数</span>
                <var-switch :model-value="!!state.settings.voiceQty" :size="17" @update:model-value="v => setSetting('voiceQty', !!v)" />
              </div>
              <div class="vp-row">
                <span class="vp-label">播报商品种类</span>
                <var-switch :model-value="!!state.settings.voiceCat" :size="17" @update:model-value="v => setSetting('voiceCat', !!v)" />
              </div>
              <div class="vp-demo">
                <span>现在会这么念</span>
                <b>{{ voiceDemo }}</b>
                <small>现金单会先念「现金」；种类和件数都开时合成一句，不念商品名。</small>
              </div>
          <template v-if="voiceMode === 'pack'">
            <div v-if="!voiceLangs.length" class="vp-empty">
              语音包清单没读出来。检查一下网络，或稍后重试；连不上线上语音库时会先用系统语音顶着。
            </div>
            <template v-else>
              <div class="vp-row">
                <span class="vp-label">方言</span>
                <div class="vp-seg">
                  <button v-for="l in voiceLangs" :key="l.id" :class="{ on: l.id === curLangId }" @click="pickVoiceLang(l.id)">{{ l.label }}</button>
                </div>
              </div>

              <div v-for="v in curVoices" :key="v.id" class="vp-voice" :class="{ on: v.id === curVoiceId }" @click="pickVoice(v.id)">
                <div class="vpv-top">
                  <b>{{ v.label }}</b>
                  <span v-if="voiceBusy === curLangId + '/' + v.id" class="vpv-state">下载中 {{ voiceProgress.done }}/{{ voiceProgress.total }}</span>
                  <span v-else-if="voiceIsReady(v)" class="vpv-state ok">已就绪</span>
                  <span v-else-if="voiceIsCached(v)" class="vpv-state ok">已缓存</span>
                  <span v-else class="vpv-state">未下载 · {{ (v.bytes / 1024).toFixed(0) }}KB</span>
                </div>
                <div class="vpv-ops">
                  <button v-if="!voiceIsReady(v)" class="vp-btn" :disabled="!!voiceBusy" @click.stop="downloadVoice(v)">
                    {{ voiceBusy === curLangId + '/' + v.id ? Math.round((voiceProgress.done / Math.max(1, voiceProgress.total)) * 100) + '%' : (voiceIsCached(v) ? '载入' : '下载') }}
                  </button>
                  <button class="vp-btn" :disabled="!voiceIsReady(v)" @click.stop="tryVoice(v)">试听 88.88</button>
                  <span v-if="missingTip(v)" class="vpv-miss">{{ missingTip(v) }}</span>
                </div>
                <div v-if="voiceBusy === curLangId + '/' + v.id" class="vpv-bar"><i :style="{ width: Math.round((voiceProgress.done / Math.max(1, voiceProgress.total)) * 100) + '%' }"></i></div>
              </div>

              <div class="vp-row">
                <span class="vp-label">停顿</span>
                <div class="vp-seg">
                  <button v-for="ms in [280, 380, 520, 700]" :key="ms" :class="{ on: Number(state.settings.voicePause || 380) === ms }" @click="setSetting('voicePause', ms)">{{ ms }}ms</button>
                </div>
              </div>
              <div class="vp-foot">
                <span>已下载 {{ voiceStore.packs }} 套 · {{ (voiceStore.bytes / 1024).toFixed(0) }}KB</span>
                <button v-if="voiceStore.packs" class="vp-link" @click="clearVoices">清理</button>
              </div>
            </template>
          </template>
        </div>

        <div class="cash-block">
          <div class="cb-head">
            <span class="cb-ico"><AppIcon name="list" :size="15" /></span>
            <b>商品布局</b><small>开单时商品怎么排</small>
          </div>
          <div class="layout-pick">
            <button class="layout-opt" :data-on="state.settings.sellLayout !== 'two'" @click="setSetting('sellLayout', 'single')">
              <span class="lp-visual single"><i /><i /><i /></span>
              <span class="lp-txt"><b>单栏</b><small>按钮更大好按</small></span>
              <span class="lp-check"><AppIcon name="check" :size="10" /></span>
            </button>
            <button class="layout-opt" :data-on="state.settings.sellLayout === 'two'" @click="setSetting('sellLayout', 'two')">
              <span class="lp-visual two"><i /><i /><i /><i /></span>
              <span class="lp-txt"><b>两栏</b><small>一屏多看一倍</small></span>
              <span class="lp-check"><AppIcon name="check" :size="10" /></span>
            </button>
          </div>
          <div class="cb-note">货少、想慢慢点，用单栏；货多、要在一屏里快速找到，用两栏。</div>
        </div>

        <div class="cash-block">
          <div class="cb-head">
            <span class="cb-ico"><AppIcon name="chart" :size="15" /></span>
            <b>最低折扣</b><small>店主定，共享店铺者可改</small>
          </div>
          <div class="discount-readout">
            <div class="dr-num"><b>{{ discountFloor }}</b><small>折</small></div>
            <div class="dr-txt">
              <b>最低可售</b>
              <small>售价 100 元时，最低卖 {{ discountExample }} 元</small>
            </div>
            <span class="dr-role" :class="{ agent: isAgent || !canEditCloudRules }">{{ cloudRulesHint }}</span>
          </div>
          <div class="discount-scale">
            <div class="ds-track"><i :style="{ width: discountFill }"></i></div>
            <div class="ds-steps">
              <button
                v-for="d in discountSteps"
                :key="d"
                class="discount-step"
                :disabled="isAgent || !canEditCloudRules"
                :data-on="Number(discountFloor) === d"
                @click="setSetting('minDiscount', d)"
              ><em class="ds-dot"></em><b>{{ d }}</b></button>
            </div>
            <div class="ds-foot"><span>7 折 · 更低</span><span>10 折 · 原价</span></div>
          </div>
          <div class="cb-note">
            <template v-if="isAgent">代理只能按店主定的最低折扣卖，不能改这一项。</template>
            <template v-else-if="!canEditCloudRules">这家店不是你在经营，最低折扣只能由店主或共享店铺者设置。</template>
            <template v-else>折扣以店主为准，共享店铺者也能改：改完会写进主文件，别的设备下一轮自动跟上。开单时还会看这批货的成本，成本顶到卖价就不给折。</template>
          </div>
        </div>

        <!-- 【扫码入口】-两个入口分开开关：扫码开单 / 扫码查价。
             以前藏在「本机存储、功能与日志」里，现场找不到；这两个是按收银习惯调的，就该在收银台。 -->
        <div class="cash-block">
          <div class="cb-head">
            <span class="cb-ico"><AppIcon name="search" :size="15" /></span>
            <b>扫码入口</b><small>首页那两个扫码按钮</small>
          </div>
          <div class="cash-switch-list" style="margin-top:8px">
            <div class="cash-switch">
              <span class="cs-ico"><AppIcon name="search" :size="16" /></span>
              <span class="cs-txt"><b>扫码开单</b><small>扫到条码直接加进本单</small></span>
              <var-switch :model-value="state.settings.scanSell !== false" :size="19" @update:model-value="v => setSetting('scanSell', !!v)" />
            </div>
            <div class="cash-switch">
              <span class="cs-ico"><AppIcon name="list" :size="16" /></span>
              <span class="cs-txt"><b>扫码查价</b><small>扫到条码看商品详情与价格</small></span>
              <var-switch :model-value="state.settings.scanFind !== false" :size="19" @update:model-value="v => setSetting('scanFind', !!v)" />
            </div>
          </div>
          <div class="cb-note">
            两个都关掉，首页就不显示扫码入口，也不会加载任何扫码组件；开着时识别组件只在真正扫码时才下载。
          </div>
        </div>

        <button class="qr-entry" style="margin-top:10px" @click="qrOpen = true">
          <span class="qr-entry-ico"><AppIcon name="qrcode" :size="19" /></span>
          <span class="qr-entry-txt">
            <b>收款二维码</b>
            <small>微信 / 支付宝，可上传图片或贴链接</small>
          </span>
          <span class="qr-entry-right">
            <span class="qr-thumbs">
              <img loading="lazy" decoding="async" v-if="storePayQR('wechat')" :src="storePayQR('wechat')" alt="微信收款码" />
              <span v-else class="qr-thumb-empty">微</span>
              <img loading="lazy" decoding="async" v-if="storePayQR('alipay')" :src="storePayQR('alipay')" alt="支付宝收款码" />
              <span v-else class="qr-thumb-empty">支</span>
            </span>
            <span class="qr-go">{{ (isAgent || !canEditCloudRules) ? '查看' : '设置' }}<AppIcon name="chev" :size="13" /></span>
          </span>
        </button>
        <div class="hint" style="margin-top:8px">收款码以店主为基准：自己的店默认用「我的默认码」，共享店用它自己的码；共享店铺者可以改这家店的码，代理只读。</div>
      </div>
    </div>

    <!-- 杂费与摊位费：摊位费/运费/水电/推广/物料/人工，按天摊进统计 -->
    <div class="fold" :class="{ open: sec.cost }">
      <button class="fold-head" @click="toggle('cost')">
        <span class="fh-l"><AppIcon name="chart" :size="17" /><b>杂费与摊位费</b></span>
        <span class="fh-r"><span>{{ expenses.length }} 笔 · 本月摊 {{ money(costMonth) }}</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </button>
      <div v-if="sec.cost" class="fold-body">
        <div class="hint" style="line-height:1.8;padding:6px 0 2px">
          摊位费、进货运费、水电、平台抽成、宣传物料、帮工工钱，都记在这儿。<br>
          金额选「平摊到这段时间」，统计会按天摊开——不会因为交了一次月租，那一天的利润就变成负的。
        </div>

        <div v-for="e in latestExpenses" :key="e.id" class="exp-row">
          <div class="exp-main">
            <b>{{ e.name || expKindName(e.kind) }}</b>
            <span class="hint">{{ expModeName(e.mode) }}<template v-if="e.mode !== 'once'"> · {{ ymd(e.from) }} → {{ ymd(e.to) }}</template><template v-else> · {{ ymd(e.at || e.from) }}</template> · {{ expRecorderText(e) }}</span>
          </div>
          <div class="exp-right">
            <b class="tnum">{{ money(e.amount) }}</b>
            <div class="exp-btns">
              <button class="icon-btn" aria-label="编辑" @click="editExpense(e)"><AppIcon name="edit" :size="15" /></button>
              <button class="icon-btn danger" aria-label="删除" @click="delExpense(e)"><AppIcon name="trash" :size="15" /></button>
            </div>
          </div>
        </div>
        <div v-if="!expenses.length" class="empty"><b>还没记过杂费</b>摊位费按天摊进去，净利才准</div>
        <button v-if="expenses.length > 3" class="btn block ghost exp-more" @click="openAllExpenses">
          查看更多 · 还有 {{ expenses.length - 3 }} 笔
        </button>

        <button class="btn block" style="margin-top:10px" @click="newExpense">
          <AppIcon name="plus" :size="16" style="margin-right:6px" />记一笔杂费
        </button>

      </div>
    </div>

    <!-- 报表与导出：高级功能开关。开了之后统计页「导出表格」变成带图表的 HTML 报表 -->
    <div class="fold fold-report" :class="{ open: sec.report }">
      <button class="fold-head" @click="toggle('report')">
        <span class="fh-l"><AppIcon name="chart" :size="17" /><b>报表与导出</b><em class="fh-tag">10 张表</em></span>
        <span class="fh-r"><span>Excel / PDF / CSV</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </button>
      <div v-if="sec.report" class="fold-body">
        <div class="rep-card" :class="{ on: !!state.settings.reportPro }">
          <div class="rep-top">
            <span class="rep-ico"><AppIcon name="chart" :size="17" /></span>
            <span class="rep-txt">
              <b>多维度经营报表</b>
              <small>{{ state.settings.reportPro ? '导出 Excel（10 张表）/ PDF 文件' : '导出纯数据 CSV 表格' }}</small>
            </span>
            <var-switch :model-value="!!state.settings.reportPro" :size="20" @update:model-value="v => setSetting('reportPro', !!v)" />
          </div>
          <ul class="rep-list">
            <li><b>看板</b><span>6 个大数字 + 一句话结论 + 钱去哪了 + 亮点 / 质量 / 提醒</span></li>
            <li><b>每日走势</b><span>每天带日环比和走势条，掉得厉害一眼看见</span></li>
            <li><b>商品排行</b><span>带占比条和累计占比（帕累托）</span></li>
            <li><b>分类 / 时段 / 收款方式</b><span>占比条横向对比</span></li>
            <li><b>明细表</b><span>每日（日环比）、商品（件均价）、杂费、代理四张</span></li>
          </ul>
          <p class="rep-note">
            开启后，统计页多出两个按钮：<b>导出 Excel</b>（10 张表：看板、汇总、每日、商品排行、分类、时段、收款方式、杂费、代理、使用说明）
            和 <b>导出 PDF</b>（点一下直接生成 .pdf 下载到本地，图表和表格原样带上）。
            每日明细带星期、日环比和走势条；商品排行加了件均价、累计占比；收款方式多了笔均。
            表头都能筛选，打印时首行自动重复。原来那八段 CSV 还在——关掉这个开关就用回 CSV。
          </p>
          <button class="hc-btn" style="margin-top:10px" @click="go('stats')">
            <AppIcon name="chart" :size="13" />去统计页导出
          </button>
        </div>
      </div>
    </div>

    <!-- 会员与权益：等级来自 Authing 的 customData.role，只读不改写 -->
    <div v-if="MEMBER_ENABLED" class="fold fold-member" :class="{ open: sec.member }">
      <button class="fold-head" @click="toggle('member')">
        <span class="fh-l"><AppIcon name="user" :size="17" /><b>会员与权益</b></span>
        <span class="fh-r"><span>{{ authUser.id ? level.name : '未登录' }}</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </button>
      <div v-if="sec.member" class="fold-body">
        <div class="mem-card" :class="'tone-' + (level.key || 'free')">
          <div class="mem-top">
            <span class="mem-badge">{{ level.name }}</span>
            <button class="mem-refresh" @click="refreshLevel"><AppIcon name="sync" :size="12" />刷新等级</button>
          </div>
          <div class="mem-mail">{{ authUser.id ? (authUser.email || '已登录') : '登录后自动识别会员等级' }}</div>
          <ul class="mem-perks">
            <li v-for="p in level.perks" :key="p">{{ p }}</li>
          </ul>
        </div>

        <div class="mem-ladder">
          <div v-for="l in MEMBER_LEVELS" :key="l.role" class="mem-row" :class="{ on: l.rank === level.rank }">
            <span class="mem-dot" :class="'dot-' + (l.key || 'free')" />
            <b>{{ l.name }}</b>
            <small>{{ l.rank === 0 ? '基础功能 + CSV' : l.rank === 1 ? 'Excel 10 张表' : l.rank === 2 ? '再加 PDF 报告' : '再加优先答疑 / 新功能先试' }}</small>
          </div>
        </div>

        <p class="hint mem-note">
          等级读的是 Authing 账号里的 <b>customData.role</b>：<b>member</b> 普通会员、<b>vip</b> 高级会员、<b>svip</b> 白银会员；
          没填或填了别的就是普通用户。在 Authing 控制台改完，回到这里点「刷新等级」即可生效，不用退出重登。
        </p>
      </div>
    </div>

    <div class="me-zone"><span>应用设置</span><i>外观、字号、本机数据</i></div>

    <!-- 外观 -->
    <div class="fold" :class="{ open: sec.look }">
      <button class="fold-head" @click="toggle('look')">
        <span class="fh-l"><AppIcon name="theme" :size="17" /><b>外观</b></span>
        <span class="fh-r"><span>{{ state.settings.dark ? '夜间' : '日间' }} · 字号{{ (FONT_STEPS.find(f => f.key === state.settings.fontScale) || {}).name || '标准' }}</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </button>
      <div v-if="sec.look" class="fold-body">
        <div class="field-label">主题色</div>
        <div class="chips">
          <button v-for="c in THEME_COLORS" :key="c.key" class="chip"
            :data-on="state.settings.themeColor === c.key" @click="themeColor(c.key)">{{ c.name }}</button>
        </div>
        <div class="kv-row" style="margin-top:8px">
          <span>夜间模式</span>
          <var-switch :model-value="!!state.settings.dark" :size="19" @update:model-value="toggleDark" />
        </div>
        <div class="field-label">字号</div>
        <div class="chips">
          <button v-for="f in FONT_STEPS" :key="f.key" class="chip"
            :data-on="state.settings.fontScale === f.key" @click="setFont(f.key)">{{ f.name }}</button>
        </div>
      </div>
    </div>

    <!-- 本机与日志 -->
    <div class="fold fold-local" :class="{ open: sec.local }">
      <button class="fold-head" @click="toggle('local')">
        <span class="fh-l"><AppIcon name="box" :size="17" /><b>本机存储、功能与日志</b></span>
        <span class="fh-r"><span>{{ usage && usage.estimate && usage.estimate.usage != null ? fmtBytes(usage.estimate.usage) : '—' }}</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </button>
      <div v-if="sec.local" class="fold-body">
        <div class="kv-row"><span>存储方案</span><b>{{ state.storageLabel || state.storageKind }}</b></div>
        <div class="kv-row">
          <span>IndexedDB</span>
          <b>{{ usage && usage.estimate && usage.estimate.usage != null ? fmtBytes(usage.estimate.usage) : '—' }}
            <span class="hint" style="margin-left:4px">配额 {{ usage && usage.estimate && usage.estimate.quota != null ? fmtBytes(usage.estimate.quota) : '—' }}</span></b>
        </div>
        <div class="kv-row"><span>localStorage</span><b>{{ usage ? fmtBytes(usage.localBytes) : '—' }}<span class="hint" style="margin-left:4px">{{ usage ? usage.localKeys + ' 个键' : '' }}</span></b></div>
        <div class="kv-row"><span>设备</span><b class="mono">{{ deviceId }}</b></div>
        <div class="kv-row" style="border-bottom:0"><span>数据量</span><b>{{ state.collections.products.length }} 商品 · {{ state.collections.orders.length }} 订单</b></div>
        <div v-if="state.storageErrors.length" class="hint" style="color:var(--clay);margin-top:6px">降级原因：{{ state.storageErrors.join(' / ') }}</div>
        <div class="chips" style="margin-top:10px">
          <button class="chip" @click="loadUsage">刷新用量</button>
          <button class="chip danger" @click="wipe('all')">清空全部（IndexedDB + localStorage）</button>
        </div>
        <div class="hint" style="margin-top:8px">清空只影响这台设备，换设备/换浏览器各有一份自己的库。</div>

        <div class="mini-head" style="margin-top:18px">功能与图片</div>
        <!-- 【图片】-图床开关：开了本机只存链接，图在 esaimg.cdn1.vip；关了压成 dataURL 存本机。
             做成卡片而不是一行开关：这是会改变「图存在哪」的设置，需要说清代价与收益。 -->
        <div class="host-card" :class="{ on: !!state.settings.imageHost }">
          <div class="hc-top">
            <span class="hc-ico"><AppIcon name="upload" :size="17" /></span>
            <span class="hc-txt">
              <b>图片上传到图床</b>
              <small>{{ state.settings.imageHost ? '本机只存链接，导出包更小' : '图片压缩后存本机，不经过第三方' }}</small>
            </span>
            <var-switch :model-value="!!state.settings.imageHost" :size="20" @update:model-value="v => setSetting('imageHost', !!v)" />
          </div>
          <div class="hc-state">
            <span class="hc-dot" aria-hidden="true"></span>
            <span>{{ state.settings.imageHost ? '已开启 · 商品图与头像走图床' : '未开启 · 图留在本机 IndexedDB' }}</span>
            <em v-if="localImgCount">{{ localImgCount }} 张本机图</em>
          </div>
          <button v-if="state.settings.imageHost && localImgCount" class="hc-btn" @click="migrateImages">
            <AppIcon name="upload" :size="13" />
            迁移本机旧图
            <em>{{ localImgCount }} 张</em>
          </button>
          <p class="hc-note">
            <template v-if="state.settings.imageHost">图会上传到 esaimg.cdn1.vip，本机只留链接；上传失败会自动回退存本机，不会丢图。换手机时店铺包里带上链接，图照样能显示。</template>
            <template v-else>不开也能正常用：图片压缩到 600px 后存本机，没有网络请求、不上传任何图片；商品多、图多时本机空间涨得快，可以随时打开迁移。</template>
          </p>
        </div>

        <div class="mini-head" style="margin-top:14px">示例数据</div>
        <div class="chips">
          <button v-if="allow('store:write') && hasSample" class="chip danger" @click="dropDemo">去掉示例数据</button>
          <button v-if="allow('store:write') && !hasSample" class="chip danger" @click="reset">恢复示例数据</button>
        </div>

        <div class="mini-head" style="margin-top:16px">最近操作</div>
        <div v-for="l in recentLogs" :key="l.id" class="log-row" :class="{ linkable: logClickable(l) }"
             @click="openLogRow(l)">
          <span class="lt">{{ fmtTime(l.at) }}</span>
          <span class="lb">{{ typeText(l.type) }}</span>
          <span class="lx">
            {{ l.text }}<AppIcon v-if="logClickable(l)" name="chev" :size="12" class="log-go" />
            <em class="lwho">
              {{ l.operatorName || '我' }}<template v-if="logWhere(l)"> · {{ logWhere(l) }}</template><template v-if="l.deviceId"> · {{ l.deviceId }}</template>
            </em>
          </span>
        </div>
        <div v-if="!recentLogs.length" class="hint" style="padding:10px 0">还没有记录。开单、改库存、调拨、建店都会自动留一条。</div>
        <button class="chip" style="margin-top:10px" @click="openAllLogs">查看全部 {{ scopedLogs.length }} 条</button>
      </div>
    </div>

    <div class="me-zone"><span>说明与支持</span><i>怎么用、有问题找谁</i></div>

    <!-- 使用说明：按场景分节的手册，比规则说明更好查。
         用 menu-row 而不是 fold-head：它不是折叠项，点开就是整篇说明 -->
    <div class="card" style="margin-top:0;padding:2px 12px">
      <button class="menu-row" style="width:100%" @click="helpOpen = true">
        <span class="fh-l"><AppIcon name="list" :size="17" /><b>功能使用说明</b></span>
        <span class="fh-r"><span>开单 / 库存 / 代理 / 导出</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </button>
      <!-- 品牌与功能：独立静态介绍页，放在 /home/；新标签打开，不打断正在进行的收银 -->
      <a class="menu-row" style="width:100%;border-top:1px solid #E4E8E2" href="/home/" target="_blank" rel="noopener">
        <span class="fh-l"><AppIcon name="link" :size="17" /><b>品牌与功能</b></span>
        <span class="fh-r"><span>全部功能 / 真实截图</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </a>
    </div>

    <!-- 联系与支持：和说明书分开一张卡，找群、打赏、发邮件不用在长列表里找 -->
    <div class="card" style="margin-top:10px;padding:2px 12px">
      <!-- 反馈与联系：用 mailto 拉起本机邮箱，不在应用里再存一份表单，避免填了没人收 -->
      <button class="menu-row" style="width:100%" type="button" @click="supportOpen = 'community'">
        <span class="fh-l"><AppIcon name="user" :size="17" /><b>交流答疑群</b></span>
        <span class="fh-r"><span>企业微信群 · 用法 / 报 bug</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </button>
      <button class="menu-row" style="width:100%;border-top:1px solid #E4E8E2" type="button" @click="supportOpen = 'reward'">
        <span class="fh-l"><AppIcon name="gift" :size="17" /><b>打赏作者</b></span>
        <span class="fh-r"><span>微信 / 支付宝 · 金额随意</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </button>
      <a class="menu-row" style="width:100%;border-top:1px solid #E4E8E2" href="mailto:fivecc@qq.com?subject=83%E6%91%8A%E7%9B%88%E5%8A%A9%E6%89%8B%E4%BD%BF%E7%94%A8%E5%8F%8D%E9%A6%88">
        <span class="fh-l"><AppIcon name="mail" :size="17" /><b>反馈与联系作者</b></span>
        <span class="fh-r"><span>fivecc@qq.com</span><AppIcon class="chev" name="chev" :size="14" /></span>
      </a>
    </div>

    <!-- 品牌页脚：版本锚点放到底部，不抢上方功能入口 -->
    <div class="brand-strip brand-footer">
      <!-- 连点 6 次这里的 Logo 触发开发模式（现场手机排查用） -->
      <span class="brand-tap" @click="tapDevTrigger" role="button" aria-label="品牌标志">
        <BrandMark :size="30" word tagline="八收三扣，盈利有数" />
      </span>
      <span class="brand-site mono"><b>{{ brandDomain }}</b><span>v3.14.0</span></span>
    </div>

    <var-popup :show="logOpen" position="bottom" @update:show="v => logOpen = v">
      <div class="sheet">
        <header class="sheet-head">
          <div><b>全部操作日志 · {{ store ? store.name : '' }}</b><div class="hint">本店日志（含代理/共管在他店的操作）· 共 {{ scopedLogs.length }} 条，全量保留、随同步包一起流转</div></div>
          <button class="icon-btn" aria-label="关闭" @click="withBusy('正在收起日志…', async () => { logOpen = false })"><AppIcon name="close" :size="18" /></button>
        </header>
        <div class="sheet-body">
          <div v-for="l in shownLogs" :key="l.id" class="log-row" :class="{ linkable: logClickable(l) }"
               @click="openLogRow(l)">
            <span class="lt">{{ fmtTime(l.at) }}</span>
            <span class="lb">{{ typeText(l.type) }}</span>
            <span class="lx">
              {{ l.text }}<AppIcon v-if="logClickable(l)" name="chev" :size="12" class="log-go" />
              <em class="lwho">
                {{ l.operatorName || '我' }}<template v-if="logWhere(l)"> · {{ logWhere(l) }}</template><template v-if="l.deviceId"> · {{ l.deviceId }}</template>
              </em>
            </span>
          </div>
          <div v-if="!scopedLogs.length" class="empty"><b>这家店还没有日志</b>开单、改库存、调拨都会记下来</div>
          <button v-else-if="shownLogs.length < scopedLogs.length" class="more-row load-more" style="margin-top:12px" @click="loadMoreLogs">
            <span class="lm-main">还有 <b>{{ scopedLogs.length - shownLogs.length }}</b> 条</span>
            <span class="lm-sub">再看 80 条</span>
            <AppIcon name="chev" :size="14" class="lm-arrow" />
          </button>
        </div>
      </div>
    </var-popup>



    <!-- 交流答疑群 / 打赏作者：都是官方图，直接给图，用户长按识别或截屏扫 -->
    <var-popup :show="!!supportOpen" position="bottom" @update:show="v => { if (!v) supportOpen = '' }">
      <div class="sheet support-sheet">
        <header class="sheet-head">
          <div>
            <b>{{ supportOpen === 'community' ? '交流答疑群' : '打赏作者' }}</b>
            <div class="hint">{{ supportOpen === 'community' ? '用法不清楚、想报 bug、有想加的功能，进群说' : '用得顺手就请作者喝杯茶，不打赏也照常用' }}</div>
          </div>
          <button class="icon-btn" aria-label="关闭" @click="supportOpen = ''"><AppIcon name="close" :size="18" /></button>
        </header>
        <div class="sheet-body">
          <template v-if="supportOpen === 'community'">
            <div class="sup-qr big">
              <img :src="COMMUNITY_QR" alt="83摊盈助手 官方企业微信社群二维码" />
            </div>
            <p class="sup-tip">长按图片识别，或用微信「扫一扫」。群里主要是摊主之间互相答疑，作者也会在。</p>
          </template>
          <template v-else>
            <div class="sup-qrs">
              <figure>
                <img :src="REWARD_WECHAT" alt="微信赞赏码" />
                <figcaption>微信</figcaption>
              </figure>
              <figure>
                <img :src="REWARD_ALIPAY" alt="支付宝赞赏码" />
                <figcaption>支付宝</figcaption>
              </figure>
            </div>
            <p class="sup-tip">长按识别对应图片即可，金额随意。这份心意会用在继续把功能做扎实上。</p>
          </template>
        </div>
      </div>
    </var-popup>

    <!-- 收款二维码：默认码 + 本店专用，支持上传 / 贴链接 -->
    <QrCodeSheet v-model:show="qrOpen" />

    <!-- 头像：上传（压缩到 128px）或贴外链，两者都存进 settings.avatar -->
    <var-popup :show="avatarOpen" position="bottom" @update:show="v => avatarOpen = v">
      <div class="sheet avatar-sheet">
        <header class="sheet-head">
          <div><b>更换头像</b><div class="hint">上传的图会压到 128px，不占本机空间</div></div>
          <button class="icon-btn" aria-label="关闭" @click="avatarOpen = false"><AppIcon name="close" :size="18" /></button>
        </header>
        <div class="sheet-body">
          <div class="avatar-preview">
            <img loading="lazy" decoding="async" v-if="state.settings.avatar" :src="state.settings.avatar" alt="当前头像" />
            <AppIcon v-else name="user" :size="30" />
            <span v-if="avatarUploading" class="avatar-up"><BrandLoading :size="26" /></span>
          </div>
          <label class="q-btn jade" style="width:100%;margin-top:12px;cursor:pointer">
            <input type="file" accept="image/*" style="display:none" @change="pickAvatar" />
            <AppIcon name="upload" :size="18" /><span>从相册选一张</span>
          </label>
          <div class="field-label" style="margin-top:14px">或者贴一个图片链接</div>
          <div class="row-2" style="display:grid;grid-template-columns:1fr auto;gap:8px">
            <input v-model="avatarUrl" class="inp" placeholder="https://…/avatar.jpg" />
            <var-button type="primary" @click="useAvatarUrl">用这个</var-button>
          </div>
          <button class="chip" style="margin-top:14px" @click="saveAvatar('')">恢复默认头像</button>
        </div>
      </div>
    </var-popup>

    <!-- 店铺 / 身份的操作菜单：危险动作放最下面，带一句后果说明 -->
    <var-popup :show="menu.show" position="bottom" @update:show="v => menu.show = v">
      <div class="menu-sheet">
        <div class="drag" />
        <div class="menu-head">
          <b>{{ menu.title }}</b>
          <span class="hint">{{ menu.sub }}</span>
        </div>
        <button
          v-for="(it, i) in menu.items"
          :key="i"
          class="menu-row"
          :class="{ danger: it.danger }"
          @click="runMenu(it)"
        >
          <span class="menu-txt">
            <b>{{ it.label }}</b>
            <span>{{ it.desc }}</span>
          </span>
          <AppIcon v-if="it.danger" name="alert" :size="15" />
          <AppIcon v-else name="chev" :size="14" />
        </button>
        <button class="menu-cancel" @click="menu.show = false">取消</button>
      </div>
    </var-popup>

    <AgentSheet v-model:show="agentOpen" />
    <SharedSheet v-model:show="sharedOpen" />
    <LoginSheet v-model:show="loginOpen" />
    <!-- 全部杂费：从「查看更多」进入，按记录时间倒序，最新在最上面 -->
    <var-popup :show="expAllOpen" position="bottom" @update:show="v => expAllOpen = v">
      <div class="sheet exp-sheet exp-all-sheet">
        <header class="sheet-head">
          <div>
            <b>全部杂费</b>
            <div class="hint">{{ expenses.length }} 笔 · 按记录时间倒序，最新在最上面</div>
          </div>
          <button class="icon-btn" aria-label="关闭" @click="expAllOpen = false"><AppIcon name="close" :size="18" /></button>
        </header>
        <div class="sheet-body">
          <div v-for="e in expenses" :key="e.id" class="exp-row">
            <div class="exp-main">
              <b>{{ e.name || expKindName(e.kind) }}</b>
              <span class="hint">{{ expModeName(e.mode) }}<template v-if="e.mode !== 'once'"> · {{ ymd(e.from) }} → {{ ymd(e.to) }}</template><template v-else> · {{ ymd(e.at || e.from) }}</template> · {{ expRecorderText(e) }}</span>
            </div>
            <div class="exp-right">
              <b class="tnum">{{ money(e.amount) }}</b>
              <div class="exp-btns">
                <button class="icon-btn" aria-label="编辑" @click="editExpenseFromAll(e)"><AppIcon name="edit" :size="15" /></button>
                <button class="icon-btn danger" aria-label="删除" @click="delExpense(e)"><AppIcon name="trash" :size="15" /></button>
              </div>
            </div>
          </div>
          <div v-if="!expenses.length" class="empty"><b>还没记过杂费</b>摊位费按天摊进去，净利才准</div>
        </div>
        <footer class="sheet-foot">
          <button class="btn ghost" @click="expAllOpen = false">关闭</button>
        </footer>
      </div>
    </var-popup>

    <!-- 杂费 / 摊位费：独立底部弹层，手机上不用在长表单里滑来滑去 -->
    <var-popup :show="expOpen" position="bottom" @update:show="v => expOpen = v">
      <div class="sheet exp-sheet">
        <header class="sheet-head">
          <div>
            <b>{{ expEditId ? '修改杂费' : '记一笔杂费' }}</b>
            <div class="hint" v-if="editingExpense">记录人：{{ expRecorderText(editingExpense) }}<template v-if="editingExpense.createdBy && editingExpense.createdBy.at"> · {{ fmtTime(editingExpense.createdBy.at) }}</template></div>
            <div class="hint" v-else>这条会记在你名下（{{ isAgent ? '代理' : (isSharedOwner ? '共享店主' : '店主') }}）</div>
          </div>
          <button class="icon-btn" aria-label="关闭" @click="expOpen = false"><AppIcon name="close" :size="18" /></button>
        </header>
        <div class="sheet-body">
          <div class="field-label">类型</div>
          <div class="chips wrap">
            <button v-for="k in EXPENSE_KINDS" :key="k.key" class="chip"
              :data-on="expForm.kind === k.key" @click="pickExpKind(k)">{{ k.name }}</button>
          </div>
          <div class="hint" style="padding:6px 2px 0">{{ expKindMeta.hint }}</div>
          <input class="inp" style="margin-top:10px" v-model="expForm.name" :placeholder="expNamePlaceholder" maxlength="40" />
          <div class="field-label" style="margin-top:10px">金额</div>
          <input class="inp tnum" v-model="expForm.amount" inputmode="decimal" placeholder="0.00" />
          <div class="chips wrap" style="margin-top:8px">
            <button v-for="a in EXP_QUICK_AMOUNTS" :key="a" class="chip sm" @click="expForm.amount = String(a)">¥{{ a }}</button>
          </div>
          <div class="field-label" style="margin-top:10px">怎么算</div>
          <div class="chips wrap">
            <button v-for="m in EXPENSE_MODES" :key="m.key" class="chip"
              :data-on="expForm.mode === m.key" @click="expForm.mode = m.key">{{ m.name }}</button>
          </div>
          <div class="chips" style="margin-top:8px">
            <button class="chip sm" @click="expForm.from = ymd(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); expForm.to = ymd(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0))">按本月</button>
            <button class="chip sm" @click="expForm.from = ymd(startOfDay()); expForm.to = ymd(startOfDay())">只记今天</button>
          </div>
          <div class="date-row">
            <label>
              <span>{{ expForm.mode === 'once' ? '发生日期' : '开始' }}</span>
              <input class="inp" type="date" v-model="expForm.from" />
            </label>
            <label v-if="expForm.mode !== 'once'">
              <span>结束</span>
              <input class="inp" type="date" v-model="expForm.to" />
            </label>
          </div>
          <input class="inp" style="margin-top:10px" v-model="expForm.note" placeholder="备注（选填）" maxlength="80" />
          <div class="exp-hint">{{ expHint }}</div>
        </div>
        <footer class="sheet-foot">
          <button class="btn ghost" @click="expOpen = false">取消</button>
          <button class="btn jade" @click="submitExpense">{{ expEditId ? '保存修改' : '记下这笔' }}</button>
        </footer>
      </div>
    </var-popup>

    <!-- 重建/清理时的全屏遮罩：挡住底部 tabbar 与所有入口，防止中途切页 -->
    <div v-if="rebuild.on" class="busy-mask" role="status" aria-live="assertive">
      <div class="busy-card">
        <div class="busy-head">
          <BrandLoading :size="58" />
          <div class="busy-slogan">八方营收，减除三费<br>摆摊算盈</div>
        </div>
        <div class="busy-title">{{ rebuild.title }}</div>
        <div class="busy-text">{{ rebuild.text }}</div>
        <div class="busy-bar"><i :style="{ width: rebuild.pct + '%' }" /></div>
        <div class="busy-hint">{{ rebuild.mode === 'rebuild' ? '完成后页面自动刷新。' : '' }}请不要关闭页面、切到别的标签页或锁屏。</div>
      </div>
    </div>
    <HelpSheet v-model:show="helpOpen" />
</div>
</template>

<style scoped>
.kv-sub { font-size: 10.5px; color: var(--mute); font-weight: 400; margin-left: 6px; }
/* 日志第二行：谁、在哪个仓、哪台设备 —— 合并别人数据后靠这行回溯 */
.lwho { display: block; font-style: normal; font-size: 11px; color: var(--mute); margin-top: 2px; }
/* 顶部身份卡：头像 + 店名 + 一行小字，下面一条数据摘要 */
.hero {
  position: relative; overflow: hidden; padding: 16px;
  border-color: var(--jade-line);
  background:
    radial-gradient(90% 110% at 100% 0%, color-mix(in srgb, var(--jade) 10%, transparent), transparent 58%),
    linear-gradient(140deg, var(--card), var(--jade-soft) 150%);
}
.hero-ip { position: absolute; right: -16px; top: -18px; opacity: .09; pointer-events: none; filter: saturate(.8); }
.hero-top { position: relative; z-index: 1; display: flex; align-items: center; gap: 13px; }
.hero-sub { display: flex; align-items: center; gap: 8px; margin-top: 4px; flex-wrap: wrap; font-size: 12px; color: var(--mute); }
.hero-store {
  flex: 1 1 auto; min-width: 0;                 /* 关键：不写 min-width:0，长店名会把整行顶开 */
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  display: inline-flex; align-items: center; gap: 5px;
}
.store-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--jade); opacity: .55; flex: 0 0 auto; }
.pill {
  flex: 0 0 auto; padding: 1px 7px; border-radius: 999px; font-size: 11px; font-weight: 600;
  background: var(--jade-soft); color: var(--jade);
}
.pill.agent { background: var(--amber-soft); color: #7C5409; }
.hero-stats {
  position: relative; z-index: 1;
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;
  margin-top: 14px; padding: 9px 4px; border-radius: 12px;
  background: color-mix(in srgb, var(--card) 72%, transparent);
  border: 1px solid var(--line);
}
.hero-stats span { display: flex; flex-direction: column; align-items: center; gap: 1px; border-right: 1px solid var(--line); }
.hero-stats span:last-child { border-right: 0; }
.hero-stats b { font-size: 17px; line-height: 1.1; color: var(--ink); font-family: var(--mono); }
.hero-stats small { font-size: 10px; color: var(--mute); }
.hero-foot { position: relative; z-index: 1; display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 8px; }
.hero-device { font-size: 9.5px; color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 分享按钮：小号胶囊，压在底行右侧，离右上角水印有足够距离 */
.hero-share {
  display: inline-flex; align-items: center; gap: 4px; flex: none;
  padding: 4px 9px; border-radius: 999px; cursor: pointer;
  font-size: 11px; line-height: 1; font-family: inherit;
  color: var(--brand, #03C7B7); background: rgba(3, 199, 183, .1);
  border: 1px solid rgba(3, 199, 183, .26);
  transition: background .16s, transform .12s;
}
.hero-share:active { background: rgba(3, 199, 183, .2); transform: scale(.96); }
.hero-share span { font-weight: 600; }

/* 常用动作：2 列大卡片，名字和店铺都看得清；导入数据包单独占一整行 */
.quick { display: flex; flex-wrap: wrap; gap: 9px; margin-top: 12px; }
.quick > button, .quick > .q-label {
  display: flex; flex-direction: row; align-items: center; gap: 10px;
  flex: 1 1 calc(50% - 5px); min-width: 0; overflow: hidden;
  min-height: 72px; padding: 12px; border-radius: 16px; border: 1px solid var(--line);
  background: var(--card); color: var(--ink); font-family: inherit; text-align: left;
  box-shadow: 0 1px 2px rgba(0, 0, 0, .03);
}
.quick > button:active, .quick > .q-label:active { background: var(--paper-2); transform: scale(.99); }
.quick > .q-label { flex: 1 0 100%; min-height: 60px; }
.quick > button.q-sync { flex: 1 1 calc(50% - 5px); }
.q-ico {
  width: 38px; height: 38px; flex: 0 0 auto; border-radius: 11px; display: grid; place-items: center;
  background: var(--jade-soft); color: var(--jade);
}
.q-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.quick b { font-size: 13px; font-weight: 600; line-height: 1.25; max-width: 100%; white-space: nowrap; overflow: visible; text-overflow: clip; }
.quick small {
  font-size: 10.5px; color: var(--mute); line-height: 1.25; max-width: 100%;
  white-space: normal; overflow: visible; text-overflow: clip;
}
.q-go { flex: 0 0 auto; font-size: 11px; color: var(--jade); border: 1px solid var(--jade-line); border-radius: 999px; padding: 4px 9px; background: var(--jade-soft); }
@media (max-width: 359px) {
  /* 超窄屏才改整行；360 以上保持两列，和顶部身份卡形成规整的 2×1 宫格 */
  .quick { flex-direction: column; }
  .quick > button { flex: 1 1 100%; min-height: 60px; }
  .quick > button.q-sync .q-go { display: none; }
}
@media (max-width: 420px) {
  .quick > button { min-height: 66px; }
  .quick > button.q-sync .q-go { display: none; }
  .quick b { font-size: 12.5px; }
  .quick small { font-size: 10px; line-height: 1.3; }
}
/* 成员与协作：和常用动作分开，不再把代理/共享/交账三件事挤进快捷宫格 */
.collab-hint { margin: 9px 2px 0; font-size: 11px; line-height: 1.65; color: var(--mute); }
.collab-actions { display: flex; gap: 7px; flex-wrap: wrap; }
.collab-actions .chip { min-height: 30px; }

/* 设置导航：横向可滚的一排小胶囊，替代原来和折叠标题重复的分区标题 */
.sec-label { display: flex; align-items: center; gap: 6px; margin: 22px 2px 2px; }
.hint-line { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--mute); line-height: 1.65; }
.hint-line > span { flex: 1; min-width: 0; }
.sec-label::before { content: ''; width: 3px; height: 11px; border-radius: 2px; background: var(--jade); flex: 0 0 auto; }
.sec-label b { font-size: 12.5px; font-weight: 700; letter-spacing: .01em; color: var(--ink); }
.sec-label span { font-size: 10.5px; color: var(--mute); }
.brand-footer { margin-top: 18px; padding: 10px 13px; border-radius: 13px; border: 1px solid var(--line); }

.brand-tap { display: inline-flex; min-width: 0; cursor: default; -webkit-tap-highlight-color: transparent; }
/* 页脚在 390 宽的小屏上是三样东西挤一行（logo / 开发模式 / 域名版本），
   不允许任何一样被压成竖排 —— 角标和版本固定宽度，品牌名让位并省略。 */
.brand-footer .brand-tap { flex: 1 1 auto; overflow: hidden; }
.brand-footer .brand-tap :deep(.brand-text) { overflow: hidden; }
.brand-footer .brand-tap :deep(.brand-text b),
.brand-footer .brand-tap :deep(.brand-text span) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.brand-footer .brand-site { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; line-height: 1.35; }
.brand-footer .brand-site b { font-weight: 600; font-size: 10.5px; color: var(--ink-2); letter-spacing: .02em; }
.brand-footer .brand-site span { font-size: 10.5px; color: var(--mute); }
/* 小屏（390 一类）：域名和版本始终贴在 Logo 右边上下两行，
   空间不够时只收字号、隐掉口号，不让整块掉到下一行（下面明明还有空间）。 */
@media (max-width: 430px) {
  .brand-footer { gap: 8px; padding: 9px 11px; }
  .brand-footer .brand-tap { flex: 1 1 0; min-width: 0; }
  /* 口号在窄屏隐去，只留 IP + 名字，保证右侧两行不被挤走 */
  .brand-footer .brand-tap :deep(.brand-text span) { display: none; }
  .brand-footer .brand-site b, .brand-footer .brand-site span { font-size: 10px; }
}
/* 折叠分区：标题一行 + 右侧摘要，点开才占竖向空间 */
.me-zone {
  display: flex; align-items: baseline; gap: 8px;
  margin: 18px 3px 7px;
}
.me-zone span { font-size: 12px; font-weight: 800; color: var(--ink); letter-spacing: .01em; }
.me-zone i { font-style: normal; font-size: 10px; color: var(--mute); }
.me-zone::after { content: ''; flex: 1; height: 1px; background: var(--line); }
.me-zone + .fold { margin-top: 0; }
.fold {
  margin-top: 12px; border-radius: 16px; border: 1px solid var(--line);
  background: var(--card); overflow: hidden;
  box-shadow: 0 1px 2px rgba(0, 0, 0, .03);
}
.fold-head {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%;
  padding: 12px 13px; border: 0; background: transparent; color: var(--ink); font-family: inherit; text-align: left;
}
.fold-head:active { background: var(--paper-2); }
/* 每个折叠标题前的图标统一成圆角小色块，扫一眼就能定位分区 */
.fh-l > :first-child {
  width: 28px; height: 28px; border-radius: 9px; flex: 0 0 auto;
  display: grid; place-items: center;
  background: var(--jade-soft); color: var(--jade);
}
.fold.open .fold-head { border-bottom: 1px solid var(--line); }
/* 折叠标题左侧是固定文案，不能被右侧摘要挤成竖排；微信自带字体放大时尤其明显。
   让左边不收缩、文字禁止折行，右侧摘要和箭头负责让位并省略。 */
.fh-l { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 0 0 auto; max-width: 70%; }
.fh-l b { font-size: 14px; font-weight: 600; white-space: nowrap; }
.fh-r { display: flex; align-items: center; justify-content: flex-end; gap: 6px; font-size: 11.5px; color: var(--mute); min-width: 0; flex: 1 1 auto; }
.fh-r > :first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chev { flex: 0 0 auto; color: var(--mute); transition: transform .18s ease; }
.fold.open .chev { transform: rotate(90deg); }
.fold-body { padding: 4px 14px 14px; }
/* 对账方式：一行三个勾选项；说明收进标题后的问号，按钮只留勾选和名称 */
.sync-mode-list {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px;
  align-items: stretch; margin-bottom: 10px;
}
.sync-mode {
  position: relative;
  display: flex; align-items: center; justify-content: flex-start; gap: 5px;
  width: 100%; min-width: 0; height: 40px; padding: 0 6px;
  border-radius: 10px; border: 1px solid var(--line);
  background: var(--paper-2); color: var(--ink-2); font-family: inherit; text-align: left;
  transition: border-color .15s, background .15s, transform .12s;
}
.sync-mode:disabled { opacity: .52; cursor: not-allowed; }
.sync-mode:disabled:active { transform: none; }
.sync-mode:active { transform: scale(.985); }
.sync-mode[data-on='true'] { border-color: var(--jade-line); background: var(--jade-soft); }
.sm-check {
  flex: 0 0 auto; width: 16px; height: 16px; border-radius: 4px;
  display: grid; place-items: center;
  border: 1px solid var(--line-2); background: var(--card);
  color: transparent; transition: background .15s, border-color .15s, color .15s;
}
.sync-mode[data-on='true'] .sm-check { border-color: var(--jade); background: var(--jade); color: #fff; }
.sync-mode b { font-size: 11.5px; line-height: 1.2; color: var(--ink); white-space: nowrap; }
.sync-mode em {
  position: absolute; top: 3px; right: 4px;
  font-style: normal; font-size: 8px; font-weight: 700; line-height: 1.2;
  color: var(--jade); padding: 0 2px; border-radius: 3px;
  background: color-mix(in srgb, var(--jade) 12%, transparent);
}
/* 桌面：保持一排，勾选项略高一点，点击区域更稳 */
@media (min-width: 560px) {
  .sync-mode-list { gap: 9px; }
  .sync-mode { height: 46px; gap: 7px; padding: 0 10px; }
  .sm-check { width: 17px; height: 17px; }
  .sync-mode b { font-size: 12px; }
}
@media (max-width: 359px) {
  .sync-mode { gap: 4px; padding: 0 4px; }
  .sm-check { width: 14px; height: 14px; }
  .sync-mode b { font-size: 10.5px; }
}
.sync-quota { padding: 0 2px 7px; line-height: 1.65; }
/* 云群组的存储来源说明：放在额度行下面，轻量、右对齐，不抢主信息 */
.cloud-credit { margin: -2px 2px 7px; text-align: right; font-size: 10.5px; color: var(--mute); line-height: 1.5; }
.cloud-credit a { color: var(--jade); text-decoration: none; font-weight: 600; }
/* 失败不再只甩一行英文：标题 + 原因 + 本机是否安全，用户能判断要不要重试 */
.cloud-fail { margin-top: 7px; padding: 8px 9px; border: 1px solid rgba(196, 92, 60, .22); border-radius: 10px; background: rgba(196, 92, 60, .06); line-height: 1.55; }
.cloud-fail b { display: block; margin-bottom: 2px; font-size: 12px; color: var(--clay); }
.cloud-fail span { display: block; font-size: 11.5px; color: var(--ink-2); word-break: break-word; }
.cloud-fail small { display: block; margin-top: 3px; font-size: 10.5px; color: var(--mute); }
/* 对账方式标题：标题 +「可多选」+ 问号；说明都收进问号，不再占正文 */
.mini-head-help { display: flex; align-items: center; gap: 8px; }
.mh-left { flex: 1; display: flex; align-items: center; gap: 6px; min-width: 0; }
.mh-left b { font-size: 12.5px; font-weight: 700; color: var(--ink); letter-spacing: .01em; }
.mh-left i {
  font-style: normal; font-size: 10px; line-height: 1.5; color: var(--mute);
  padding: 0 5px; border-radius: 4px; border: 1px solid var(--line); background: var(--paper);
}
/* 数据交账：标题收说明，卡片只留图标、动作和范围标签 */
.handoff-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
.handoff-card {
  display: flex; flex-direction: row; align-items: center; gap: 8px;
  padding: 9px 10px; border-radius: 11px; border: 1px solid var(--line);
  background: var(--card); color: var(--ink-2); font-family: inherit; text-align: left;
  transition: border-color .15s, transform .12s;
}
.handoff-card:active { transform: scale(.985); }
.handoff-card.wide { grid-column: 1 / -1; }
.hc-ico {
  width: 28px; height: 28px; flex: 0 0 auto; border-radius: 8px; display: grid; place-items: center;
  background: var(--jade-soft); color: var(--jade);
}
.handoff-card b { flex: 1; min-width: 0; font-size: 12px; color: var(--ink); line-height: 1.35; }
.handoff-card.shop { border-color: color-mix(in srgb, var(--jade) 34%, var(--line)); }
.handoff-card.shop .hc-ico { background: var(--jade-soft); color: var(--jade); }
.handoff-card.all { border-color: var(--amber-line, color-mix(in srgb, #C58A2A 32%, var(--line))); }
.handoff-card.all .hc-ico { background: var(--amber-soft); color: #7C5409; }
.hc-tag {
  display: inline-block; margin-left: 3px; padding: 1px 5px; border-radius: 6px;
  font-size: 9px; font-style: normal; font-weight: 600; vertical-align: 1px;
  background: var(--paper-2); color: var(--mute); border: 1px solid var(--line);
}
.handoff-card.all .hc-tag { background: var(--amber-soft); color: #7C5409; border-color: transparent; }
/* 云中转同步码：上传 1 小时临时文件，用文件 id 当码 */
.sync-code-card {
  border: 1px solid var(--jade-line); border-radius: 14px; padding: 12px;
  background: var(--card); margin-bottom: 10px;
}
.sc-head { display: flex; gap: 9px; align-items: flex-start; }
.sc-ico {
  width: 32px; height: 32px; flex: 0 0 auto; border-radius: 10px;
  background: var(--jade-soft); color: var(--jade); display: grid; place-items: center;
}
.sc-head b { display: block; font-size: 13px; color: var(--ink); }
.sc-head span { display: block; font-size: 11px; color: var(--mute); line-height: 1.55; margin-top: 1px; }
.sc-result {
  display: flex; align-items: center; gap: 8px; margin-top: 9px;
  padding: 9px 10px; border-radius: 10px; background: var(--paper-2); border: 1px dashed var(--jade-line);
}
.sc-result .sc-code { flex: 1; min-width: 0; }
.sc-result .sc-code span { display: block; font-size: 10px; color: var(--mute); }
.sc-result .sc-code b { display: block; font-size: 17px; letter-spacing: .5px; color: var(--jade); overflow-wrap: anywhere; }
.sc-make {
  width: 100%; margin-top: 9px; padding: 10px; border-radius: 10px;
  border: 1px solid var(--jade); background: var(--jade-soft); color: var(--jade);
  font-size: 12.5px; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 6px;
}
.sc-make:disabled { opacity: .55; }
.sc-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 6px; font-size: 10.5px; color: var(--mute); }
.sc-meta .link-btn { margin-left: auto; background: none; border: 0; color: var(--jade); font-size: 10.5px; padding: 2px 0; }
.sc-import { display: flex; gap: 7px; margin-top: 9px; }
.sc-import .inp { flex: 1; min-width: 0; }
.sc-import-btn {
  flex: 0 0 auto; padding: 0 12px; border-radius: 9px; border: 1px solid var(--jade);
  background: var(--jade); color: #fff; font-size: 12px; font-weight: 600;
}
.sc-import-btn:disabled { opacity: .55; }
.data-more {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%;
  margin: 12px 0 4px; padding: 9px 10px; border-radius: 12px;
  border: 1px solid var(--line); background: var(--paper-2); color: var(--ink-2);
  font-size: 12px; font-family: inherit; text-align: left;
}
.dm-l { display: flex; align-items: center; gap: 9px; min-width: 0; }
.dm-ico { width: 27px; height: 27px; flex: 0 0 auto; border-radius: 8px; display: grid; place-items: center; background: var(--card); color: var(--jade); border: 1px solid var(--line); }
.dm-txt { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.data-more b { font-size: 12.5px; color: var(--ink); line-height: 1.3; }
.data-more em { font-style: normal; font-size: 10.5px; color: var(--mute); line-height: 1.35; }
.data-more .chev { color: var(--mute); }
.row.danger { border-color: color-mix(in srgb, var(--clay) 28%, var(--line)); background: color-mix(in srgb, var(--clay-soft) 55%, var(--card)); }
.row.danger .ico { background: var(--clay-soft) !important; color: var(--clay) !important; }
.row.danger .txt b { color: var(--clay); }
/* 【二级标题】-我的页所有分组标题统一：深色、加粗、左侧一道玉色小竖条，
   和 10.5～11px 的灰色说明文字拉开层级；不能只照顾数据同步一块。 */
.mini-head {
  display: flex; align-items: center; gap: 6px;
  font-size: 12.5px; font-weight: 700; color: var(--ink); letter-spacing: .01em;
  padding: 12px 0 6px;
}
.mini-head::before {
  content: ''; flex: 0 0 auto; width: 3px; height: 11px; border-radius: 2px; background: var(--jade);
}
.quick .q-label { cursor: pointer; }

/* 行尾：切换 + 「⋯」，中间留出距离，避免和切换贴在一起误触 */
.row-tail { display: inline-flex; align-items: center; gap: 10px; flex: 0 0 auto; margin-left: auto; }
.chip.sm { padding: 4px 10px; font-size: 11.5px; height: 30px; }
.using.sm { padding: 2px 8px; font-size: 11px; }
.more-btn {
  width: 32px; height: 32px; flex: 0 0 auto; border-radius: 9px;
  display: grid; place-items: center; color: var(--mute);
  background: var(--paper); border: 1px solid var(--line);
}
.more-btn:active { background: var(--paper-2); color: var(--ink-2); }

/* 菜单弹层 */
.store-box { margin: 8px 0 4px; border: 1px solid var(--line); border-radius: 11px; overflow: hidden; }
.db-line { padding: 10px 12px; border-bottom: 1px solid var(--line); }
.db-line:last-child { border-bottom: 0; }
.db-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.db-head b { font-size: 12.5px; font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.db-head span { flex: 0 0 auto; font-size: 12px; color: var(--ink-2); }
.db-keys { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.db-k { font-size: 10.5px; color: var(--mute); background: var(--paper); border-radius: 6px; padding: 1px 6px; }
.db-k em { font-style: normal; color: var(--ink-2); }
.menu-sheet { background: hsl(var(--hsl-body)); border-radius: 18px 18px 0 0; padding-bottom: calc(10px + env(safe-area-inset-bottom)); overflow: hidden; }
.drag { width: 36px; height: 4px; border-radius: 2px; background: var(--line-2); margin: 8px auto 0; }
.menu-head { padding: 10px 18px 8px; display: flex; flex-direction: column; gap: 2px; }
.menu-head b { font-size: 16px; }
.menu-row {
  display: flex; align-items: center; gap: 10px; width: 100%; text-align: left;
  padding: 13px 18px; background: var(--card); border-top: 1px solid var(--line); color: var(--ink);
  text-decoration: none;
}
.menu-row + .menu-row { border-top: 1px solid var(--line); }
.menu-row:active { background: var(--paper-2); }
.menu-txt { flex: 1; min-width: 0; }
.menu-txt b { display: block; font-size: 14.5px; font-weight: 600; }
.menu-txt span { display: block; font-size: 11.5px; color: var(--mute); margin-top: 2px; line-height: 1.5; }
.menu-row.danger { background: color-mix(in srgb, var(--clay-soft) 60%, var(--card)); }
.menu-row.danger .menu-txt b { color: var(--clay); }
.menu-row.danger .menu-txt span { color: color-mix(in srgb, var(--clay) 55%, var(--mute)); }
.menu-row.danger svg { color: var(--clay); }
.menu-cancel {
  width: 100%; margin-top: 8px; padding: 14px 0; background: var(--card);
  border-top: 1px solid var(--line); border-bottom: 1px solid var(--line);
  font-size: 14.5px; color: var(--ink-2);
}

/* 退出类操作：文字按钮，别做成大按钮抢主操作的位置 */
.quit-btn {
  margin-left: 8px; padding: 2px 8px; border-radius: 8px;
  border: 1px solid var(--line); background: transparent; color: var(--mute);
  font-size: 11px; font-family: inherit;
}
.quit-btn:active { background: var(--clay-soft); color: var(--clay); border-color: transparent; }

/* 共管 / 代理标识：一眼分清"自己建的"、"别人发来给我管的"、"我只是代卖的" */
.store-tag {
  display: inline-block; margin-right: 5px; padding: 1px 5px; border-radius: 6px;
  font-size: 10px; font-weight: 600; font-style: normal;
  background: var(--jade-soft); color: var(--jade);
}
.store-tag.agent {
  background: var(--amber-soft); color: #7C5409;
}

.name-input {
  width: 100%; border: 0; background: transparent; font-size: 17px; font-weight: 700;
  color: inherit; outline: none; padding: 0;
}
.topbar-id { display: flex; align-items: center; gap: 10px; min-width: 0; }
.topbar-mark {
  width: 40px; height: 40px; flex: 0 0 auto; border-radius: 12px; display: grid; place-items: center;
  background: var(--card); border: 1px solid var(--jade-line); box-shadow: 0 2px 8px color-mix(in srgb, var(--jade) 8%, transparent);
}
.fold { scroll-margin-top: 10px; }
.fold.jump-focus { animation: foldFocus 1.6s ease; }
@keyframes foldFocus {
  0% { border-color: var(--jade); box-shadow: 0 0 0 0 color-mix(in srgb, var(--jade) 32%, transparent); }
  35% { border-color: var(--jade); box-shadow: 0 0 0 5px color-mix(in srgb, var(--jade) 14%, transparent); }
  100% { border-color: var(--line); box-shadow: 0 0 0 0 transparent; }
}
/* ---------- 报表与导出 ---------- */
.fh-tag {
  font-style: normal; margin-left: 6px; padding: 1px 5px; border-radius: 5px;
  background: rgba(232, 196, 0, .18); color: #7C5409; font-size: 9.5px; font-weight: 700; vertical-align: 1px;
}
.rep-card {
  margin-top: 6px; padding: 12px 13px 11px; border-radius: 14px;
  border: 1px solid var(--line); background: var(--card);
  transition: border-color .18s, background .18s, box-shadow .18s;
}
.rep-card.on {
  border-color: var(--jade-line);
  background: linear-gradient(150deg, var(--jade-soft), var(--card) 78%);
  box-shadow: 0 6px 18px rgba(3, 184, 166, .08);
}
.rep-top { display: flex; align-items: center; gap: 10px; }
.rep-ico {
  flex: 0 0 auto; width: 32px; height: 32px; border-radius: 10px;
  display: grid; place-items: center; background: var(--paper-2); color: var(--mute);
  transition: background .18s, color .18s;
}
.rep-card.on .rep-ico { background: var(--jade); color: #fff; }
.rep-txt { flex: 1; min-width: 0; }
.rep-txt b { display: block; font-size: 13px; color: var(--ink); }
.rep-txt small { display: block; margin-top: 1px; font-size: 11px; color: var(--mute); line-height: 1.5; }
.rep-list { margin: 10px 0 0; padding: 0; list-style: none; display: grid; gap: 6px; }
.rep-list li { display: flex; align-items: baseline; gap: 7px; font-size: 11.5px; color: var(--mute); }
.rep-list li::before {
  content: ''; flex: none; width: 4px; height: 4px; border-radius: 50%;
  background: var(--jade); opacity: .55; transform: translateY(-2px);
}
.rep-list b { font-weight: 600; color: var(--ink-soft); flex: none; }
.rep-list span { color: var(--mute); min-width: 0; }
.rep-note { margin: 9px 0 0; font-size: 11px; line-height: 1.65; color: var(--mute); }
/* 平板 / 宽屏：卡片别拉满整屏，说明分两列排更紧凑 */
@media (min-width: 720px) {
  .rep-card { max-width: 760px; }
  .rep-list { grid-template-columns: 1fr 1fr; column-gap: 18px; row-gap: 7px; }
}

/* ---------- 图床卡片：说清「图存在哪」，不是一个光秃秃的开关 ---------- */
.host-card {
  margin-top: 10px; padding: 12px 13px 11px; border-radius: 14px;
  border: 1px solid var(--line); background: var(--card);
  transition: border-color .18s, background .18s, box-shadow .18s;
}
.host-card.on {
  border-color: var(--jade-line);
  background: linear-gradient(150deg, var(--jade-soft), var(--card) 78%);
  box-shadow: 0 6px 18px rgba(3, 184, 166, .08);
}
.hc-top { display: flex; align-items: center; gap: 10px; }
.hc-ico {
  flex: 0 0 auto; width: 32px; height: 32px; border-radius: 10px;
  display: grid; place-items: center;
  background: var(--paper-2); color: var(--mute);
  transition: background .18s, color .18s;
}
.host-card.on .hc-ico { background: var(--jade); color: #fff; }
.hc-txt { flex: 1; min-width: 0; }
.hc-txt b { display: block; font-size: 13px; color: var(--ink); }
.hc-txt small { display: block; margin-top: 1px; font-size: 11px; line-height: 1.5; color: var(--mute); }
.hc-state {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
  margin-top: 9px; font-size: 11px; color: var(--mute);
}
.hc-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--mute); flex: none; }
.host-card.on .hc-dot { background: var(--jade); box-shadow: 0 0 0 3px rgba(3, 184, 166, .16); }
.hc-state em { font-style: normal; color: var(--mute); }
.hc-btn {
  display: flex; align-items: center; justify-content: center; gap: 5px;
  width: 100%; margin-top: 9px; padding: 9px 10px; border-radius: 10px;
  border: 1px solid var(--jade-line); background: var(--card); color: var(--jade);
  font-family: inherit; font-size: 12px; cursor: pointer;
}
.hc-btn:active { background: var(--jade-soft); transform: scale(.99); }
.hc-btn em { font-style: normal; color: var(--mute); font-size: 11px; }
.hc-note { margin: 9px 0 0; font-size: 11px; line-height: 1.65; color: var(--mute); }

.kv-row { display: flex; align-items: center; justify-content: space-between; padding: 9px 0; border-bottom: 1px solid var(--line); font-size: 12.5px; }
/* 导出方式里的云导出：不再是一行裸文字 + 开关，改成和正文其它设置同构的小卡 */
.export-row {
  display: flex; align-items: center; gap: 9px;
  margin: 7px 0 4px; padding: 9px 10px; border-radius: 11px;
  border: 1px solid var(--line); background: var(--paper-2);
}
.ex-ico { width: 27px; height: 27px; flex: 0 0 auto; border-radius: 8px; display: grid; place-items: center; background: var(--card); color: var(--jade); border: 1px solid var(--line); }
.ex-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.ex-txt b { font-size: 12.5px; line-height: 1.3; color: var(--ink); }
.ex-txt small { font-size: 10.5px; line-height: 1.4; color: var(--mute); }
.kv-row span { color: var(--mute); }
/* 用户层账号条：比身份卡低一级，登录可选 */
/* 账号入口：收进店主卡副标题，登录与否一眼可见，不另占一张卡 */
.hero-account {
  flex: 0 0 auto; display: inline-flex; align-items: center; gap: 3px;
  min-height: 24px; padding: 1px 8px; border-radius: 999px;
  border: 1px solid var(--jade-line); background: var(--card); color: var(--jade);
  font-size: 10.5px; line-height: 1;
}
.hero-account:active { opacity: .7; }
.acc-lv.lv-svip { color: #4A6E8A; background: rgba(91, 124, 153, .18); }

/* 会员与权益 */
.mem-card { border: 1px solid var(--line); border-radius: 14px; padding: 12px 13px; background: linear-gradient(160deg, #F6FBF8, #FFFDF8); }
.mem-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.mem-badge { font-size: 14px; font-weight: 800; color: var(--ink); }
.tone-member .mem-badge { color: #8A6A2F; }
.tone-vip .mem-badge { color: #0A7F74; }
.tone-svip .mem-badge { color: #4A6E8A; }
.mem-refresh { display: inline-flex; align-items: center; gap: 3px; font-size: 11px; color: var(--jade); background: rgba(3, 184, 166, .1); border: 0; border-radius: 999px; padding: 4px 9px; }
.mem-mail { margin-top: 3px; font-size: 11px; color: var(--mute); }
.mem-perks { margin: 9px 0 0; padding: 0; list-style: none; display: grid; gap: 5px; }
.mem-perks li { position: relative; padding-left: 14px; font-size: 11.5px; line-height: 1.5; color: var(--ink-2, #3E4A44); }
.mem-perks li::before { content: ''; position: absolute; left: 2px; top: 6px; width: 5px; height: 5px; border-radius: 50%; background: var(--teal, #03B8A6); }
.mem-ladder { margin-top: 10px; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
.mem-row { display: flex; align-items: center; gap: 8px; padding: 8px 11px; font-size: 12px; border-top: 1px solid var(--line); }
.mem-row:first-child { border-top: 0; }
.mem-row.on { background: rgba(3, 184, 166, .07); }
.mem-row b { flex: 0 0 68px; font-size: 12px; }
.mem-row small { color: var(--mute); font-size: 11px; }
.mem-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--line); }
.dot-member { background: #C89E4C; }
.dot-vip { background: #03B8A6; }
.dot-svip { background: #5B7C99; }
.mem-note { margin-top: 10px; line-height: 1.7; }
.kv-row b { font-weight: 500; }
.mono { font-family: var(--mono); font-size: 11.5px; color: var(--ink-2); }
.inp { padding: 9px 11px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); font-size: 14px; }
/* 杂费弹层：标题/正文/底部按钮三段，正文滚动，手机上不再被长表单撑爆 */
.exp-sheet { display: flex; flex-direction: column; height: auto; max-height: 82dvh; background: hsl(var(--hsl-body)); border-radius: 20px 20px 0 0; overflow: hidden; }
.exp-sheet .sheet-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px 8px; }
.exp-sheet .sheet-head b { font-size: 16px; }
.exp-sheet .sheet-body { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 16px 12px; }
.exp-sheet .sheet-foot { display: flex; gap: 10px; padding: 10px 16px calc(14px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: var(--card); }
.exp-sheet .sheet-foot .btn { flex: 1; border-radius: 12px; padding: 12px; font-weight: 600; }
.exp-sheet .sheet-foot .btn.jade { background: var(--jade); color: #fff; }

/* 交流群 / 打赏：底部弹层里放大图，长按识别 */
.support-sheet .sheet-body { padding: 6px 16px calc(18px + env(safe-area-inset-bottom)); }
.sup-qr.big {
  display: grid; place-items: center;
  padding: 10px; border-radius: 16px;
  background: #fff; border: 1px solid var(--line);
}
.sup-qr.big img { display: block; width: min(260px, 68vw); height: auto; border-radius: 10px; }
.sup-qrs { display: flex; gap: 12px; justify-content: center; }
.sup-qrs figure { margin: 0; display: grid; justify-items: center; gap: 6px; }
.sup-qrs img {
  display: block; width: min(150px, 40vw); height: auto;
  padding: 7px; border-radius: 14px;
  background: #fff; border: 1px solid var(--line);
}
.sup-qrs figcaption { font-size: 11px; color: var(--mute); }
.sup-tip { margin: 12px 2px 0; font-size: 12px; line-height: 1.8; color: var(--mute); }
.exp-more { margin-top: 8px; padding: 8px 12px; font-size: 12.5px; border-style: dashed; color: var(--jade); }
.exp-all-sheet { max-height: 78dvh; }

/* 身份列表 */
.id-row { display: flex; align-items: center; gap: 10px; padding: 11px 0; border-bottom: 1px solid var(--line); }
.id-badge {
  width: 30px; height: 30px; flex: 0 0 auto; border-radius: 9px; display: grid; place-items: center;
  font-size: 12px; font-weight: 700; background: var(--jade-soft); color: var(--jade);
}
.id-badge.agent { background: var(--clay-soft, rgba(0,0,0,.06)); color: var(--clay); }
.id-badge.shared { background: var(--amber-soft); color: #7C5409; }
.id-meta { flex: 1; min-width: 0; }
.id-meta b { display: block; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.id-meta .hint { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.using { flex: 0 0 auto; font-size: 11.5px; color: var(--jade); border: 1px solid var(--jade); border-radius: 999px; padding: 3px 8px; }
.chip.danger { color: var(--clay); border-color: color-mix(in srgb, var(--clay) 40%, transparent); }
/* 重建数据库时的全屏遮罩：盖住 tabbar 和所有行，逼用户等它做完 */
.busy-mask {
  position: fixed; inset: 0; z-index: 999;
  display: flex; align-items: center; justify-content: center;
  background: rgba(28, 30, 26, .46); backdrop-filter: blur(2px);
  padding: 28px;
}
.busy-card {
  width: 100%; max-width: 320px; padding: 22px 20px 18px;
  border-radius: 18px; background: var(--card, #fff);
  box-shadow: 0 18px 50px rgba(0, 0, 0, .22);
  text-align: left;
}
.busy-head {
  display: flex; align-items: center; gap: 14px;
  margin-bottom: 14px;
}
.busy-slogan {
  flex: 1; text-align: right; white-space: nowrap;
  font-size: 12px; line-height: 1.7; letter-spacing: .01em;
  color: color-mix(in srgb, var(--jade, #2f7d63) 62%, #777);
}
.busy-title { font-size: 16px; font-weight: 700; color: var(--ink, #222); }
.busy-text { font-size: 12.5px; color: var(--mute, #777); margin-top: 6px; min-height: 18px; }
.busy-bar { height: 6px; border-radius: 99px; background: var(--line2, #e8e6e1); margin-top: 14px; overflow: hidden; }
.busy-bar i { display: block; height: 100%; background: var(--jade, #2f7d63); border-radius: 99px; transition: width .25s ease; }
.busy-hint { font-size: 11.5px; color: var(--mute, #777); margin-top: 12px; line-height: 1.5; }

/* ---------- 收银台设置：开关行卡 + 布局选择 + 折扣网格，三段同构 ---------- */
.cash-switch-list {
  border: 1px solid var(--line); border-radius: 13px;
  background: var(--card); overflow: hidden;
}
.cash-switch {
  display: flex; align-items: center; gap: 10px;
  padding: 10px 11px; border-bottom: 1px solid var(--line);
}
.cash-switch:last-child { border-bottom: 0; }

/* 语音设置面板：和上面的开关行卡同宽，缩进一个图标宽度，视觉上从属关系清楚 */
.vp-panel {
  margin: 10px 0 0; padding: 10px 11px 8px;
  border: 1px solid var(--line); border-radius: 12px; background: #fff;
}
.vp-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 5px 0; }
.vp-label { font-size: 11px; color: var(--mute); flex: 0 0 auto; }
.vp-seg { display: flex; flex-wrap: wrap; gap: 5px; justify-content: flex-end; }
.vp-seg button {
  border: 1px solid var(--line); background: #fff; color: var(--ink-2);
  font-size: 11px; line-height: 1; padding: 6px 8px; border-radius: 8px;
}
.vp-seg button.on { border-color: var(--jade); color: var(--jade); background: var(--jade-soft); font-weight: 600; }
.vp-empty { font-size: 10.5px; line-height: 1.7; color: var(--mute); padding: 6px 0; }
.vp-empty code { font-size: 10px; background: var(--paper-2); border: 1px solid var(--line); border-radius: 4px; padding: 1px 4px; }
.vp-voice {
  margin-top: 6px; padding: 8px 9px; border: 1px solid var(--line);
  border-radius: 10px; background: var(--paper-2);
}
.vp-voice.on { border-color: var(--jade); box-shadow: 0 0 0 1px var(--jade-line); }
.vpv-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.vpv-top b { font-size: 11.5px; }
.vpv-state { font-size: 10px; color: var(--mute); }
.vpv-state.ok { color: var(--jade); }
.vpv-ops { display: flex; align-items: center; gap: 6px; margin-top: 6px; flex-wrap: wrap; }
.vp-btn {
  border: 1px solid var(--line); background: #fff; color: var(--ink-2);
  font-size: 10.5px; padding: 5px 9px; border-radius: 7px;
}
.vp-btn:disabled { opacity: .45; }
.vpv-miss { font-size: 10px; color: #c07a1e; }
.vpv-bar { height: 3px; border-radius: 2px; background: var(--line); margin-top: 7px; overflow: hidden; }
.vpv-bar i { display: block; height: 100%; background: var(--jade); transition: width .2s; }
.vp-demo {
  margin: 8px 0 2px; padding: 9px 10px; border-radius: 10px;
  border: 1px dashed var(--jade-line); background: var(--jade-soft);
}
.vp-demo span { display: block; font-size: 10px; color: var(--mute); }
.vp-demo b { display: block; margin-top: 3px; font-size: 12px; line-height: 1.6; color: var(--ink); font-weight: 650; }
.vp-demo small { display: block; margin-top: 4px; font-size: 10px; line-height: 1.6; color: var(--mute); }
.vp-foot {
  display: flex; align-items: center; justify-content: space-between;
  margin-top: 8px; padding-top: 7px; border-top: 1px dashed var(--line);
  font-size: 10px; color: var(--mute);
}
.vp-link { border: 0; background: none; color: var(--mute); font-size: 10px; text-decoration: underline; padding: 0; }
.cs-ico {
  width: 28px; height: 28px; flex: 0 0 auto; border-radius: 8px;
  display: grid; place-items: center; background: var(--jade-soft); color: var(--jade);
}
.cs-txt { flex: 1; min-width: 0; }
.cs-txt b { display: block; font-size: 12.5px; line-height: 1.35; color: var(--ink); }
.cs-txt small { display: block; margin-top: 1px; font-size: 10.5px; line-height: 1.4; color: var(--mute); }
.cash-block {
  margin-top: 10px; padding: 10px 11px 11px;
  border: 1px solid var(--line); border-radius: 13px; background: var(--card);
}
.cb-head { display: flex; align-items: center; gap: 7px; margin-bottom: 8px; }
.cb-ico {
  width: 22px; height: 22px; flex: 0 0 auto; border-radius: 7px;
  display: grid; place-items: center; background: var(--jade-soft); color: var(--jade);
}
.cb-head b { font-size: 12.5px; color: var(--ink); }
.cb-head small { margin-left: auto; font-size: 10.5px; color: var(--mute); white-space: nowrap; }
.cb-note { margin-top: 7px; font-size: 10.5px; line-height: 1.55; color: var(--mute); }
/* 布局：用两块小线框直接画出单栏/两栏的样子，比两个文字 chip 更像“选布局” */
.layout-pick { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.layout-opt {
  position: relative; display: flex; align-items: center; gap: 9px;
  padding: 8px 9px; border: 1px solid var(--line); border-radius: 10px;
  background: var(--paper-2); color: var(--ink-2); text-align: left;
  transition: border-color .15s, background .15s;
}
.layout-opt[data-on='true'] { border-color: var(--jade-line); background: var(--jade-soft); }
.lp-visual {
  width: 38px; height: 34px; flex: 0 0 auto; padding: 4px; gap: 3px;
  border: 1px solid var(--line); border-radius: 7px; background: var(--card);
  display: flex;
}
.lp-visual.single { flex-direction: column; }
.lp-visual.two { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; }
.lp-visual i {
  display: block; flex: 1 1 0; min-height: 0; border-radius: 2px;
  background: color-mix(in srgb, var(--jade) 18%, var(--card));
}
.layout-opt[data-on='true'] .lp-visual i { background: color-mix(in srgb, var(--jade) 44%, var(--card)); }
.lp-txt { min-width: 0; }
.lp-txt b { display: block; font-size: 12px; line-height: 1.3; color: var(--ink); }
.lp-txt small { display: block; margin-top: 1px; font-size: 9.5px; line-height: 1.35; color: var(--mute); }
.lp-check {
  position: absolute; top: 5px; right: 5px;
  width: 15px; height: 15px; border-radius: 50%;
  display: grid; place-items: center;
  background: var(--jade); color: #fff; opacity: 0; transform: scale(.7);
  transition: opacity .15s, transform .15s;
}
.layout-opt[data-on='true'] .lp-check { opacity: 1; transform: scale(1); }
/* 最低折扣：先给当前值一个大数字读数，再用 7 个点做一把“折扣尺” */
.discount-readout {
  display: flex; align-items: center; gap: 10px;
  padding: 9px 11px; border: 1px solid var(--jade-line); border-radius: 11px;
  background: linear-gradient(135deg, var(--jade-soft) 0%, var(--card) 72%);
}
.dr-num { min-width: 48px; display: flex; align-items: baseline; gap: 1px; color: var(--jade); }
.dr-num b { font-size: 26px; line-height: 1; font-family: var(--sans); font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: -.03em; }
.dr-num small { font-size: 11px; font-weight: 600; }
.dr-txt { flex: 1; min-width: 0; }
.dr-txt b { display: block; font-size: 11.5px; line-height: 1.35; color: var(--ink); }
.dr-txt small { display: block; margin-top: 1px; font-size: 10px; line-height: 1.4; color: var(--mute); }
.dr-role {
  flex: 0 0 auto; padding: 3px 7px; border: 1px solid var(--jade-line); border-radius: 999px;
  background: var(--card); color: var(--jade); font-size: 9.5px; font-weight: 600; white-space: nowrap;
}
.dr-role.agent { color: var(--clay); border-color: color-mix(in srgb, var(--clay) 28%, transparent); background: var(--card); }
.discount-scale { position: relative; max-width: 640px; margin: 12px 0 0; }
.ds-track {
  position: absolute; top: 4px; left: calc(100% / 14); right: calc(100% / 14);
  height: 2px; border-radius: 999px; background: var(--line); overflow: hidden;
}
.ds-track i { display: block; height: 100%; border-radius: 999px; background: var(--jade); transition: width .18s ease; }
.ds-steps { position: relative; display: grid; grid-template-columns: repeat(7, 1fr); }
.discount-step {
  height: 43px; display: flex; flex-direction: column; align-items: center; gap: 3px;
  padding: 0; color: var(--mute); font-family: inherit;
}
.ds-dot {
  width: 9px; height: 9px; margin-top: 0; border-radius: 50%;
  background: var(--card); border: 1px solid color-mix(in srgb, var(--ink) 22%, transparent);
  box-shadow: 0 0 0 2px var(--card);
  transition: transform .15s, background .15s, border-color .15s;
}
.discount-step b { font-size: 10.5px; line-height: 1; color: var(--mute); font-family: var(--mono); }
.discount-step[data-on='true'] .ds-dot {
  background: var(--jade); border-color: var(--jade); transform: scale(1.25);
}
.discount-step[data-on='true'] b { color: var(--jade); font-weight: 700; }
.discount-step:disabled { opacity: .5; }
.ds-foot { display: flex; justify-content: space-between; margin-top: 1px; padding: 0 2px; font-size: 9px; line-height: 1.4; color: var(--mute); }
@media (max-width: 359px) {
  .layout-pick { grid-template-columns: 1fr; }
  .dr-num { min-width: 43px; }
  .dr-role { display: none; }
}

/* 收款二维码入口：一张行卡，左右各露两个缩略图，点进去才展开设置 */
.qr-entry {
  width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 10px 12px; border: 1px solid var(--line); border-radius: 13px;
  background: linear-gradient(135deg, var(--paper-2) 0%, var(--card) 100%); text-align: left;
}
.qr-entry-ico {
  width: 36px; height: 36px; flex: 0 0 auto; border-radius: 10px; display: grid; place-items: center;
  color: var(--jade); background: var(--jade-soft); border: 1px solid var(--jade-line);
}
.qr-entry-txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.qr-entry-txt b { font-size: 13px; color: var(--ink); }
.qr-entry-txt small { font-size: 11px; color: var(--mute); }
.qr-entry-right { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.qr-thumbs { display: flex; gap: 4px; }
.qr-thumbs img, .qr-thumb-empty {
  width: 28px; height: 28px; border-radius: 6px; border: 1px solid var(--line);
  object-fit: cover; background: #fff;
}
.qr-thumb-empty { display: inline-flex; align-items: center; justify-content: center; font-size: 10px; color: var(--mute); }
.qr-go { display: inline-flex; align-items: center; gap: 1px; font-size: 11.5px; color: var(--jade); }

</style>