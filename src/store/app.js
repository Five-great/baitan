/**
 * 应用状态（唯一可变层）
 * --------------------------------------------------------------------------
 * 分层职责：
 *   api/      只负责「把某个 key 读出来 / 写回去」
 *   core/     纯函数：单位、库存、合并、权限、统计、表格
 *   store/    这里：把 core + api 组合成业务动作，并持有响应式状态
 *   views/    只读 state、只调 actions，不自己算账
 *
 * 持久化策略：改动先打在内存，标记「脏集合」，250ms 后批量落盘。
 * 这样一次结算（订单 + 库存 + 日志）只触发 1 次写入，手机上也顺。
 */
import { reactive, computed, ref, watch } from 'vue'
import { initStorage, storage, storageInfo, storageErrors, getOrCreateProfile, listProfiles, renameProfile, removeProfile, currentDbName, setDbOverride, baseDbName, dbBreakdown, dropOtherDbs, switchProfile, findProfileWithAgentStore } from '../api'
import { SHARD_COLLECTIONS, setShardBase, currentShardBase, readShard, shardWriteMany, shardDeleteMany, shardCount, shardListKeys, closeShard, closeAllShards, deleteShard, listShardDbNames, shardNameOf } from '../api/shard'
import {
  COLLECTIONS, ROLE, DB_NAME, newId, newStoreId, defaultSettings, defaultMeta, stamp
} from '../core/schema'
import { seedData, blankData } from '../core/seed'
import { agentLink, agentDataLink, decodeSnap } from '../core/agentLink'
import { textToTokens } from '../core/money-speech'
import { playTokens, prepareFromCache } from '../core/voice-pack'
import {
  loadFolder, saveFolder, clearFolder, createFolder, listFiles as listTempFiles, uploadFile as uploadTempFile,
  deleteFile as deleteTempFile, getFolder as getTempFolder, renameFolder as renameTempFolder,
  uploadStandaloneFile, fetchFileText as fetchTempFileText, nearTempExpiry
} from '../core/tempfile'
import { ensureMembers, markMember, ledgerMembers, parseLedger, currentMemberKey, memberCode } from '../core/temp-ledger'
import { parseFolderRedirect, tempFileLabel } from '../core/temp-package'
import {
  MAIN_KIND, MAIN_VERSION, MAIN_FILE_PREFIX, OWNER_CODE, nextMemberCode, isMemberCode, roleOfCode,
  normalizeMain, normalizeMember, mergeMember, mergeMainCopies, mainFileName, parseMainFileName
} from '../core/temp-main'
import { identityHashOf } from '../core/temp-identity'
import { getTempConfig } from '../core/temp-config'
import { beginCloudExport, finishCloudExport, failCloudExport } from '../core/cloudExport'
import { agentBootHtml } from '../core/agentBootTemplate'
import { r2, money, fmtQty } from '../core/units'
import { authPack } from '../core/auth'
import { stringifyAsync } from '../core/sync-codec'
import { autoMergePlan } from '../core/auto-sync-worker'
import { shareSiteBase } from '../core/domain'
/* 扫码能力：两个入口任一开启才加载识别组件 */
import { setScanEnabled } from '../core/scanner'
import { publicDownloadUrl } from '../core/download-gateway'
function dataLog (event, detail) {
  try { console.info('[临时数据] ' + event, detail || '') } catch (e) {}
}
import { uploadToImgHost, dataUrlToBlob } from '../core/imgHost'
import {
  qtyAt, storeQty, whQty, totalQty, setQty, addQty, stockId, transfer as transferStock,
  deductForOrder, stockOverview, refillSuggestions
} from '../core/stock'
import { mergeAll, reportText } from '../core/merge'
import { can } from '../core/perms'
import { orderStats, summarize, filterOrders } from '../core/stats'
import {
  buildRows, findHeader, readTableFile, parseCSV, toCSV, productsToCSV, productsToTable,
  templateCSV, downloadText, downloadJSON, downloadBytes, IMP_COLS
} from '../core/csv'
/* 提示气泡自己实现（ToastHost.vue 渲染），这样才能跟随主题配色、区分成功/失败/提醒 */

const emptyCollections = () => COLLECTIONS.reduce((acc, k) => { acc[k] = []; return acc }, {})

export const state = reactive({
  ready: false,
  storageKind: '',
  storageLabel: '',
  /** 开机读数据时正在读哪个集合：让「正在打开本地仓库」这行有变化，不像卡死 */
  bootStep: '',
  storageErrors: [],
  collections: emptyCollections(),
  settings: defaultSettings(),
  meta: defaultMeta(),
  syncing: false,
  /** 代理链接打开但本机没有任何店铺数据时为 true：界面显示引导而不是空账本 */
  agentNoData: false,
  /** 链接里的代理编号在本机数据里找不到时的提示 */
  agentCodeError: '',
  /** 本机当前以什么身份看这份数据：owner / agent（同一台设备可以随时切） */
  viewRole: ROLE.OWNER,
  viewAgentId: ''
})

/* ---------------- 派生数据（只读，界面直接用） ---------------- */

export const activeStore = computed(() => {
  return state.collections.stores.find(s => s.id === state.meta.activeStoreId) || stores.value[0] || null
})
/*
 * 身份不是「数据库里的属性」，而是「这台设备当前选的身份」。
 * 原因：同一个人可能既有自己的摊（店主），又接了一个别人的摊位当代卖点（代理），
 * 两者共用同一个 stall3 库，所以角色只能存在本机（localStorage），不能存进库里，
 * 否则在代理页切一次，店主页也跟着变成代理，两边互相覆盖。
 */
export const role = computed(() => state.viewRole || ROLE.OWNER)
export const isAgent = computed(() => {
  const st = activeStore.value
  /* 显式切到某个代理：只要这个代理确实挂当前这家店，就按代理视角走。
     店主在自己店里也能切到「代理视角」看代理看到的样子（成本、毛利隐藏，商品只读）。 */
  if (state.viewRole === ROLE.AGENT && state.viewAgentId) {
    const a = state.collections.agents.find(x => x.id === state.viewAgentId)
    if (a && (!st || !a.parentStoreId || a.parentStoreId === st.id)) return true
  }
  /* 代理设备上那家店本身就是 asAgent；店主店/共管店没有显式代理身份时是店主 */
  if (st && st.asAgent) return true
  if (st && !st.asAgent && (st.mine || st.coManaged)) return false
  return role.value === ROLE.AGENT
})
/** 成本与毛利只给店主看：代理端整个页面不渲染这些字段（数据仍在库里） */
/* 【规则】-成本毛利显隐：店主可以在「我的 → 显示成本/毛利」里关掉，代理永远看不到。
   关掉只是不显示，数据照常算（统计、订单、商品页都走这个开关）。 */
export const showCost = computed(() => !!state.settings.showCost && !isAgent.value)
/* 【扫码入口开关】-两个入口分开给用户控制：
   scanSell=首页「扫码开单」，scanFind=首页「扫码查价」。
   任一个开着，底层识别能力（scanEnabled）就跟着开；都关掉才彻底不加载扫码组件。 */
export const scanSellOn = computed(() => state.settings.scanSell !== false)
export const scanFindOn = computed(() => state.settings.scanFind !== false)
function syncScanAbility () {
  const on = state.settings.scanSell !== false || state.settings.scanFind !== false
  try { setScanEnabled(on) } catch (e) {}
}
/* 启动和每次设置变动都把「两个入口」同步成底层的扫码能力 */
watch(() => [state.settings.scanSell, state.settings.scanFind], syncScanAbility, { immediate: true })
/** 全库商品：含别的店铺的商品。只在迁移、按 id 反查、代理上级店判断时用 */
export const allProducts = computed(() => state.collections.products)

/**
 * 【归属】-商品库：商品属于某一家店（product.storeId）
 *   同一个用户开两家店时，两家的商品各是各的：售价、成本、库存互不影响，
 *   不会出现「A 店改了价，B 店跟着变」。
 *   老数据（重构前）没有 storeId，启动时由 assignProductStores() 补上。
 */
export const products = computed(() => {
  const sid = activeStore.value ? activeStore.value.id : ''
  if (!sid) return state.collections.products
  const all = state.collections.products
  const own = all.filter(p => p.storeId === sid)
  /* 共享商品：本店挂载的仓库里还有货的别店商品。
     摆摊场景里这很常见 —— 同一批贴纸存在备货仓，两个摊都卖，
     各自卖货扣各自店铺那一行，仓库里的货由谁调拨谁负责。 */
  const whIds = storeWarehouseIds.value
  const sharedIds = new Set(
    state.collections.stocks
      .filter(s => r2(s.qty) > 0)
      .filter(s =>
        (s.locType === 'warehouse' && whIds.includes(s.locId)) || /* 挂载仓里有货 */
        (s.locType === 'store' && s.locId === sid)                /* 或已经调拨进本店 */
      )
      .map(s => s.productId)
  )
  if (!sharedIds.size) return own
  /* 代理店铺（asAgent）的商品不参与"共享"：那只是我代卖的货，
     不该因为库存行放到同一个仓库里就混进我自己的商品库。 */
  const agentStoreIds = new Set(
    state.collections.stores.filter(x => x.asAgent).map(x => x.id)
  )
  const shared = all.filter(p =>
    p.storeId !== sid && sharedIds.has(p.id) && !agentStoreIds.has(p.storeId)
  )
  return own.concat(shared)
})

/**
 * 【归属】-挂载仓库：这家店正在用的仓库 id（仓库本身可以几店共用）
 *   没挂载的仓库 = 不供货给这家店，它的库存不计入本店总数。
 */
export const storeWarehouseIds = computed(() => {
  const st = activeStore.value
  if (!st) return []
  const all = state.collections.warehouses
  return (st.warehouseIds || []).filter(id => all.some(w => w.id === id))
})
/**
 * 分类也属于店铺：一份分类记录用 storeIds 记住「哪几家店在用」
 *   - 本店自建：storeIds = [本店]
 *   - 挂载了别人的仓库：仓库里商品用到的分类会自动追加本店，于是本店分类栏里就能看到它
 * 这样既不会把别人店的分类全塞给你，也不会出现「商品有分类、分类栏里却没有」的断链。
 */
export const categories = computed(() => {
  const sid = activeStore.value ? activeStore.value.id : ''
  const all = state.collections.categories
  const visible = new Set()
  /* 【父子链】-二级分类可见时，父分类也必须一起带上。
     以前只按自己的 storeIds 过滤：仓库共享过来的二级分类 visible、它的一级不可见，
     分类树就只剩一个“找不到父级”的孤儿，导出商品表时也只剩子分类名。
     这里沿 parentId 往上补，最多两级，但写成递归以防历史数据有更深的链。 */
  const addWithParent = (c) => {
    if (!c || visible.has(c.id)) return
    visible.add(c.id)
    if (c.parentId) addWithParent(all.find(x => x.id === c.parentId))
  }
  all.forEach(c => {
    if (!c.storeIds || !c.storeIds.length) { addWithParent(c); return } // 老数据迁移前先都显示
    if (!sid || c.storeIds.includes(sid)) addWithParent(c)
  })
  return all
    .filter(c => visible.has(c.id))
    .slice()
    .sort((a, b) => (a.sort || 0) - (b.sort || 0))
})
export const warehouses = computed(() => state.collections.warehouses)

/**
 * 【归属】-我的货被谁在卖（共享去向）
 * 商品属于哪家店（storeId），但当它所在仓库被别的店铺挂载后，那家店也能卖它。
 * 原店铺需要知道这件事：不然"我的货怎么越来越少"没人解释得清。
 * 返回 { productId: ['店名·仓库名', ...] }
 */
export const productShares = computed(() => {
  const map = {}
  const whs = state.collections.warehouses
  const stocks = state.collections.stocks
  state.collections.stores.forEach(st => {
    ;(st.warehouseIds || []).forEach(wid => {
      const rows = stocks.filter(s => s.locType === 'warehouse' && s.locId === wid && r2(s.qty) !== 0)
      rows.forEach(row => {
        const p = state.collections.products.find(x => x.id === row.productId)
        if (!p || !p.storeId || p.storeId === st.id) return      // 自己的店不算共享
        const wh = whs.find(w => w.id === wid)
        const label = st.name + '·' + ((wh && wh.name) || '仓库')
        if (!map[p.id]) map[p.id] = []
        if (!map[p.id].includes(label)) map[p.id].push(label)
      })
    })
  })
  return map
})
export const agents = computed(() => state.collections.agents)
/* 【账本】-作废的单不进列表/统计（数据仍在库里，需要时单独查） */
/* 【性能】-一个大店 3 万单时，任何一次写入都让"全部订单"重算一遍，别的店跟着卡。
   这里按 storeId 建一次索引，切店/下单只碰本店那一小段；voided 在取出后再过滤。 */
const orderIndex = new Map()
let orderIndexLen = -1
const ordersRev = ref(0)
function rebuildOrderIndex () {
  orderIndex.clear()
  const arr = state.collections.orders
  for (let i = 0; i < arr.length; i++) {
    const o = arr[i]
    const sid = o.storeId || ''
    let list = orderIndex.get(sid)
    if (!list) { list = []; orderIndex.set(sid, list) }
    list.push(o)
  }
  orderIndexLen = arr.length
}
export function appendOrderIndex (order) {
  if (orderIndexLen !== state.collections.orders.length) { rebuildOrderIndex(); return }
  const sid = order.storeId || ''
  let list = orderIndex.get(sid)
  if (!list) { list = []; orderIndex.set(sid, list) }
  list.push(order)
  orderIndexLen++
}
export const orders = computed(() => {
  ordersRev.value
  if (orderIndexLen !== state.collections.orders.length) rebuildOrderIndex()
  const sid = activeStore.value ? activeStore.value.id : ''
  return (orderIndex.get(sid) || []).filter(o => !o.voided)
})
/* 挂单列表：已被「继续收款」或手动删掉的挂单不再显示，但记录不删
   （记录留着带 closed 标记，跨设备合并时别的那台才会知道它已经结了，见 closeHold） */
export const holds = computed(() => state.collections.holds.filter(h =>
  h.storeId === (activeStore.value && activeStore.value.id) && !h.closed))
/* 【成本】-经营杂费：按店铺分家（代理店看到的只有它自己的） */
export const expenses = computed(() => {
  const sid = activeStore.value ? activeStore.value.id : ''
  const isAgentNow = state.meta.role === ROLE.AGENT
  const myAgent = state.meta.agentId || ''
  return (state.collections.expenses || [])
    .filter(e => (!sid || !e.storeId || e.storeId === sid))
    /* 【代理隔离】-代理只看到自己记的摊位费/杂费，店主的成本不进代理的账 */
    .filter(e => !isAgentNow || (e.agentId && e.agentId === myAgent))
    .slice()
    /* 同一天记的多笔，再按“记账那一刻”倒序；否则同一天只按插入顺序，最新一笔会排后面 */
    .sort((a, b) => (b.at || 0) - (a.at || 0)
      || (((b.createdBy && b.createdBy.at) || b.updatedAt || 0) - ((a.createdBy && a.createdBy.at) || a.updatedAt || 0)))
})

/** 全部店铺（含「我只是代理」的那家）；界面要标清哪家是代理店，不能当成自己的 */
export const stores = computed(() => state.collections.stores)
/* 操作日志：最新的在前（addLog 里已经 unshift），界面直接取前 N 条 */
export const logs = computed(() => {
  const sid = activeStore.value ? activeStore.value.id : ''
  /* 【顺序】最新的在最上面：addLog 是 unshift，但重开页面后是按行键读回来的（键按 id 递增），
     数组会变成老的在前，所以这里统一按时间倒序，别让用户自己翻着找最新那条。 */
  return state.collections.logs
    .filter(l => !l.storeId || l.storeId === sid)
    .slice()
    .sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))
})

/* 代理身份：代理模式下，当前"店铺"其实是它的上级店铺 */
export const agentProfile = computed(() => {
  if (!isAgent.value) return null
  return state.collections.agents.find(a => a.id === state.viewAgentId) || null
})

/* ---------------- 本机身份：店主 / 某个代理，随时可切 ---------------- */
const IDENTITY_KEY = 'stall3:identity'

function readLocalIdentity () {
  try { return window.localStorage.getItem(IDENTITY_KEY) || '' } catch (e) { return '' }
}
function writeLocalIdentity (v) {
  try {
    if (v) window.localStorage.setItem(IDENTITY_KEY, v)
    else window.localStorage.removeItem(IDENTITY_KEY)
  } catch (e) { /* 隐私模式写不了就当没记住 */ }
}

/** 生效一份身份：代理 → 店切到上级店铺；店主 → 切回自己的店 */
function emitTempStoreSwitch (from, to, reason = 'store-switch') {
  if (!from || from === to) return
  try {
    window.dispatchEvent(new CustomEvent('temp-store-switch', { detail: { from, to, reason } }))
  } catch (e) {}
}

function applyIdentity (agentId) {
  const prevStoreId = state.meta.activeStoreId
  const agent = agentId ? state.collections.agents.find(a => a.id === agentId) : null
  if (agent) {
    state.viewRole = ROLE.AGENT
    state.viewAgentId = agent.id
    if (agent.parentStoreId) state.meta.activeStoreId = agent.parentStoreId
  } else {
    state.viewRole = ROLE.OWNER
    state.viewAgentId = ''
    /* 店主身份只能落在"自己的店"或"共管店"上：
       代理店铺（asAgent）只属于那个代理身份，不能因为切回店主就顺手拿到它的所有权。 */
    /* 【切店保持】-启动时这里以前一律把当前店改回第一家，导致切到大店后一刷新又回小店。
       只有"当前店不是自己能管的店"（不存在 / 代理店）才回落，否则保留上次选中的店。 */
    const cur = state.collections.stores.find(x => x.id === state.meta.activeStoreId)
    const curAccessible = cur && !cur.asAgent && (cur.mine || cur.coManaged)
    const own = state.collections.stores.find(x => x.mine) ||
      state.collections.stores.find(x => !x.asAgent) ||
      null
    if (!curAccessible && own) state.meta.activeStoreId = own.id
  }
  /* meta 里同步记一份：导出/上报时要用 role 字段，但它不再决定界面 */
  state.meta.role = state.viewRole
  state.meta.agentId = state.viewAgentId
  touch('meta')
  emitTempStoreSwitch(prevStoreId, state.meta.activeStoreId, 'identity-switch')
}

/** 本机真正能用的店主身份：必须有自己建/共管的非代理店铺。
    只有代理店时，不能凭空出现一个“我的小店”——那会切过去后下面没有店。 */
function ownerStoreOf (stores) {
  return stores.find(x => !x.asAgent && (x.mine || x.coManaged)) || null
}

/** 代理身份对应的上级店：必须存在；如果上级店自己也是代理店，
    它只能对应同一个代理（代理设备上就是这种结构），不能串到别人身上。 */
function agentStoreOf (agent, stores) {
  const st = stores.find(x => x.id === agent.parentStoreId)
  if (!st) return null
  if (st.asAgent && st.ownerAgentId && st.ownerAgentId !== agent.id) return null
  return st
}

/** 可切换的身份列表：只列**当前这家店**的店主/共享店主/代理。
 *  以前把全库代理都列出来，切到另一家店还能看到别家店的代理，点了会切错店；
 *  现在身份跟店走：切店后这里只剩这家店的人。 */
export const identities = computed(() => {
  const st = activeStore.value
  if (!st) return []
  const list = []
  /* 【代理店切回自己】-代理配置档里当前店只是对方的代理店；本机另外那家
     “自己的店”不属于这家店，旧的“身份跟店走”逻辑会把店主身份漏掉，
     显示成只能当代理、永远切不回去。这里补一条跨店店主身份。 */
  if (st.asAgent) {
    const own = ownerStoreOf(state.collections.stores)
    if (own) {
      list.push({
        id: '',
        kind: own.mine === false ? 'shared' : 'owner',
        name: own.name || state.settings.shopName || '我的小店',
        sub: own.mine === false
          ? '共享店主 · 切回自己的店'
          : '自己的店 · 商品、订单与代理店分开',
        storeId: own.id
      })
    }
  }
  if (!st.asAgent) {
    const shared = st.mine === false
    list.push({
      id: '',
      kind: shared ? 'shared' : 'owner',
      name: shared ? (st.name || '共享店铺') : (st.name || state.settings.shopName || '我的小摊'),
      sub: shared ? '共享店主 · 能改商品/订单，店铺归别人' : '店主 · 可以改商品、库存、分类',
      storeId: st.id
    })
  }
  const ownAgent = st.asAgent
    ? (state.collections.agents.find(a => a.id === st.ownerAgentId) ||
       state.collections.agents.find(a => a.parentStoreId === st.id))
    : null
  if (ownAgent) {
    list.push({
      id: ownAgent.id,
      kind: ownAgent.permission === 'shared' ? 'shared' : 'agent',
      name: ownAgent.name || ownAgent.code || '代理',
      sub: (ownAgent.permission === 'shared' ? '共享店主 · ' : '代卖点 · ') + st.name + ' · 看不到成本毛利',
      storeId: st.id
    })
  }
  state.collections.agents
    .filter(a => a && a.parentStoreId === st.id && (!ownAgent || a.id !== ownAgent.id))
    .forEach(a => {
      list.push({
        id: a.id,
        kind: a.permission === 'shared' ? 'shared' : 'agent',
        name: a.name || a.code || '代理',
        sub: (a.permission === 'shared' ? '共享店主 · ' : '代卖点 · ') + st.name + ' · 看不到成本毛利',
        storeId: st.id
      })
    })
  return list
})
export const currentIdentity = computed(() => (isAgent.value ? state.viewAgentId : ''))

/**
 * 切身份：只换「谁在看」，不换数据，也不重新加载页面。
 * 代理视角下 showCost=false，仓库入口消失，商品/分类只读；切回店主全部恢复。
 */
export async function switchIdentity (id) {
  const target = id || ''
  /* 【身份校验】-切回店主前，本机必须真的有一家自己能管的店。
     代理店里没有自己的摊时，不能把“我的小摊”切成功，否则页面下面没有店。 */
  if (!target && !ownerStoreOf(state.collections.stores)) {
    tip('本机没有你的店主店铺，不能切到“我的小摊”', 'error')
    return false
  }
  const targetAgent = target ? state.collections.agents.find(a => a.id === target) : null
  if (target && !targetAgent) { tip('找不到这个代理', 'error'); return false }
  /* 代理身份必须挂在有效的上级店铺上；上级店被删/串到别的代理时不允许切换 */
  const parent = targetAgent ? agentStoreOf(targetAgent, state.collections.stores) : null
  if (target && !parent) {
    tip('这个代理的上级店铺不存在，不能切换', 'error')
    return false
  }
  /* 切身份可能换到另一家店：先把当前店铺还没落盘的单据写完，否则会按新店分片去比较 */
  await flush()
  const prevStore = state.meta.activeStoreId
  applyIdentity(target)
  writeLocalIdentity(target)
  /* 身份切换可能落到另一家店（例如代理挂到别的上级店）：懒加载下要换读那家店的分片 */
  if (shardStorageOn() && !allShardsLoaded && state.meta.activeStoreId !== prevStore) {
    await loadActiveStoreShard(state.collections, state.meta.activeStoreId)
  }
  const who = target ? (agentProfileName(target) || '代理') : '店主'
  tip('已切换为' + who + '视角')
  return true
}
function agentProfileName (id) {
  const a = state.collections.agents.find(x => x.id === id)
  return a ? a.name : ''
}

export function catName (id) {
  const c = state.collections.categories.find(x => x.id === id)
  return c ? c.name : '未分类'
}

/**
 * 分类树：一级分类（没有 parentId）+ 各自的二级分类。
 * 只做两层是刻意的：摆摊的品类撑不起无限嵌套，两层够用又好点。
 */
export const categoryTree = computed(() => {
  const all = categories.value
  return all
    .filter(c => !c.parentId)
    .map(c => ({
      ...c,
      children: all.filter(x => x.parentId === c.id)
    }))
})

/** 某个分类（含它的二级）下的商品 */
export function productsInCategory (catId, list) {
  const kids = state.collections.categories.filter(c => c.parentId === catId).map(c => c.id)
  const ids = [catId, ...kids]
  return (list || state.collections.products).filter(p => ids.includes(p.cat))
}

/** 新建或改名分类；parentId 传了就挂到某个一级分类下面 */
export function saveCategory ({ id, name, parentId }) {
  if (!allow('product:write')) { tip('代理不能改分类'); return null }
  const n = String(name || '').trim()
  if (!n) { tip('分类名不能空'); return null }
  const visible = categories.value
  if (visible.some(c => c.id !== id && c.name === n && (c.parentId || '') === (parentId || ''))) {
    tip('同一级里已经有这个分类了'); return null
  }
  const sid = activeStore.value ? activeStore.value.id : ''
  if (id) {
    const c = state.collections.categories.find(x => x.id === id)
    if (!c) return null
    c.name = n
    c.parentId = parentId || ''
    if (!c.storeIds || !c.storeIds.length) c.storeIds = sid ? [sid] : []
    c.updatedAt = Date.now()
  } else {
    const rec = {
      id: newId('c'), name: n, parentId: parentId || '',
      /* 分类归当前店铺：别的店看不到，也不会被别的店改名 */
      storeIds: sid ? [sid] : [],
      sort: categories.value.length + 1, updatedAt: Date.now()
    }
    state.collections.categories.push(rec)
    touch('categories')
    addLog('edit', '新建分类「' + n + '」' + (parentId ? '（二级）' : ''))
    return rec
  }
  touch('categories')
  return null
}

/** 把一个商品挪到别的分类（分类管理里「归置未分类商品」用） */
export function setProductCategory (productId, catId) {
  if (!allow('product:write')) { tip('代理不能改分类'); return false }
  const p = productById(productId)
  if (!p) return false
  p.cat = catId || ''
  p.updatedAt = Date.now()
  touch('products')
  addLog('edit', '把「' + p.name + '」归到「' + (catId ? catName(catId) : '未分类') + '」')
  return true
}

/** 删分类：有二级分类或有商品挂在下面时挡住，避免悄悄把商品变成「未分类」 */
/** 拖拽/上下移动排序：把 id 移到 targetId 之前（before=true）或之后 */
/**
 * 分类排序：把 id 挪到 targetId 前面（before=true）或后面（before=false）
 * --------------------------------------------------------------------------
 * 老实现直接在扁平数组里 splice：一级和二级混在同一个数组里，挪动后
 * 树形展示（按 parentId 分组）根本没变，所以看起来「点了没反应」。
 * 现在只在同级组内重排，再写回 sort。
 */
export function reorderCategory (id, targetId, before = true) {
  /* 只在当前店铺可见的分类里重排，别把别的店的分类顺序一起挪了 */
  const visibleIds = new Set(categories.value.map(c => c.id))
  const all = state.collections.categories.filter(c => visibleIds.has(c.id))
  const moving = all.find(c => c.id === id)
  const target = all.find(c => c.id === targetId)
  if (!moving || !target || moving.id === target.id) return false
  /* 只能和同一级的分类换位置：一级对一级，二级和它的兄弟 */
  if ((moving.parentId || '') !== (target.parentId || '')) {
    tip('只能和同一级的分类调换顺序')
    return false
  }
  const group = all
    .filter(c => (c.parentId || '') === (moving.parentId || ''))
    .sort((a, b) => (a.sort || 0) - (b.sort || 0))
  const from = group.findIndex(c => c.id === id)
  if (from < 0) return false
  group.splice(from, 1)
  let to = group.findIndex(c => c.id === targetId)
  if (to < 0) to = group.length
  if (!before) to += 1
  group.splice(Math.max(0, Math.min(to, group.length)), 0, moving)

  if (!moving.parentId) {
    /* 一级：按新顺序整体重编号，二级紧跟自己的父级，保证树的展示顺序唯一 */
    let n = 1
    group.forEach(p => {
      p.sort = n++
      p.updatedAt = Date.now()
      all.filter(c => c.parentId === p.id)
        .sort((a, b) => (a.sort || 0) - (b.sort || 0))
        .forEach(k => { k.sort = n++; k.updatedAt = Date.now() })
    })
  } else {
    group.forEach((c, i) => { c.sort = i + 1; c.updatedAt = Date.now() })
  }
  touch('categories')
  return true
}

export function deleteCategory (id) {
  if (!allow('product:write')) { tip('代理不能改分类'); return false }
  const hasChild = state.collections.categories.some(c => c.parentId === id)
  if (hasChild) { tip('先删掉它下面的二级分类'); return false }
  const used = state.collections.products.filter(p => p.cat === id)
  if (used.length) { tip('还有 ' + used.length + ' 个商品在这个分类里'); return false }
  state.collections.categories = state.collections.categories.filter(c => c.id !== id)
  touch('categories')
  addLog('edit', '删除分类「' + catName(id) + '」')
  return true
}

export function productById (id) {
  return state.collections.products.find(p => p.id === id)
}

/** 店铺库存（代理看的就是店主这堆货） */
/* 【性能】-库存按商品建索引：原来商品列表里每行都扫一遍全库库存，
   大店 8 万条流水时，500 个商品就是 4000 万次比较，小店的商品页也跟着卡。
   现在每行只取"这个商品那几条"，索引在库存变化时才重建一次。 */
const stocksRev = ref(0)
let stockMap = new Map()
let stockMapRev = -1
function rebuildStockMap () {
  stockMap = new Map()
  const rows = state.collections.stocks
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    let list = stockMap.get(r.productId)
    if (!list) { list = []; stockMap.set(r.productId, list) }
    list.push(r)
  }
  stockMapRev = stocksRev.value
}
function stockRowsOf (productId) {
  if (stockMapRev !== stocksRev.value) rebuildStockMap()
  return stockMap.get(productId) || []
}

export function storeStockOf (productId) {
  const sid = activeStore.value && activeStore.value.id
  return sid ? storeQty(stockRowsOf(productId), productId, sid) : 0
}

/** 总库存 = 本店店内 + 本店挂载的仓库
    不算其他店铺那一行（哪怕是同一个商品的库存行），也不算没挂载到本店的仓库。
    【库存】-总数：总数 = 店内库存 + Σ(已挂载仓库库存)
      eg: 街景胶带整卷：店内 1 卷 + 主仓 12 卷 + 备用仓 6 卷（两仓都已挂载）= 19 卷
      eg: 若车库仓没挂到本店，则 6 卷不计入，总数只有 13 卷 */
export function totalStockOf (productId) {
  const sid = activeStore.value ? activeStore.value.id : ''
  const rows = stockRowsOf(productId)
  const inStore = sid ? storeQty(rows, productId, sid) : 0
  const inWh = storeWarehouseIds.value.reduce((sum, wid) => sum + whQty(rows, productId, wid), 0)
  return r2(inStore + inWh)
}

/** 判断某个动作在当前角色下能不能做 */
export function allow (action) {
  return can(role.value, action)
}

/**
 * 全局提示队列：tip() 往这里塞，App.vue 里的 ToastHost 负责渲染
 * 每条 { id, msg, type }，type 决定图标和强调色（success / error / warn / info）
 */
export const toasts = reactive([])
let toastSeq = 0

/** 按文案猜类型：写错/不够/失败一类的算错误，已…/完成算成功，其余中性 */
function guessToastType (msg) {
  const t = String(msg)
  if (/不能|失败|不够|要大于|错误|不支持|没有|先|拒绝|异常/.test(t)) return 'error'
  if (/已|成功|完成|保存|复制|同步/.test(t)) return 'success'
  return 'info'
}

/**
 * 统一提示：默认按文案自动判断类型，也可以显式传 type
 * eg: tip('已收款 56 元')            → 绿色对勾
 * eg: tip('库存不够拆 2 卷', 'error') → 红色叉
 */
export function tip (msg, type) {
  const text = String(msg)
  const kind = type || guessToastType(text)
  console.log('[tip:' + kind + ']', text)
  const item = { id: ++toastSeq, msg: text, type: kind }
  toasts.push(item)
  /* 最多同时 2 条，多了挤掉最老的（3 条一起堆在顶上太吵） */
  if (toasts.length > 2) toasts.shift()
  setTimeout(() => {
    const i = toasts.findIndex(x => x.id === item.id)
    if (i > -1) toasts.splice(i, 1)
  }, kind === 'error' ? 2800 : 2000)
  return item.id
}

/* 语音包没下载时的提示只说一次，别每单都弹 */
let packHinted = false

/**
 * 语音播报（两个引擎，设置里二选一）
 * --------------------------------------------------------------------------
 * system：浏览器自带语音，零配置，但音色取决于系统、没有方言。
 * pack  ：拼接语音包（public/audio 下按词切的 mp3），可方言可选音色，
 *         金额按 105→「一百零五」读，停顿是延时不是音频。
 *
 * 两条硬约束：
 * 1) 任何一步失败都必须还能出声 —— pack 播不出来就静默降级到 system，不让用户「收款了但没声」；
 * 2) 不许阻塞结账 —— 调用方都不 await，最多几百毫秒的音频队列在后台跑。
 */
export async function speak (text, force, presetTokens) {
  /* force=true 时手动点喇叭，不管 voice 设置都播；否则只在开了播报时播 */
  if (!force && !state.settings.voice) return
  if (state.settings.voiceMode === 'pack') {
    try {
      /* 有现成词条就直接用：商品件数 / 种类这类句子不是金额，
         交给 textToTokens 会被当成「X 元」念错，所以由调用方拼好词条传进来。 */
      const tokens = (Array.isArray(presetTokens) && presetTokens.length) ? presetTokens : textToTokens(text)
      if (tokens && tokens.length) {
        const opt = {
          lang: state.settings.voiceLang || '',
          voice: state.settings.voiceVoice || '',
          pauseMs: Number(state.settings.voicePause) || 380,
          gapMs: 45
        }
        /* 只从本地缓存恢复，不在这里联网下载：没下过就直接用系统语音，
           免得结账时偷偷下几十个文件、还把第一单拖慢一秒。 */
        let ok = false
        if (await prepareFromCache(opt.lang, opt.voice)) ok = await playTokens(tokens, opt)
        if (ok) return
        if (!packHinted) {
          packHinted = true
          tip('语音包还没下载，这单用系统语音播报；可在「我的 → 收银台」下载', 'info')
        }
      }
    } catch (e) {
      /* 语音包异常不弹窗打扰，直接走系统语音 */
      console.warn('[voice] 拼接播报失败，改用系统语音', e && e.message)
    }
  }
  speakBySystem(text)
}

/** 浏览器自带语音（原逻辑，保留给「系统语音」模式和降级用） */
export function speakBySystem (text) {
  try {
    if (!('speechSynthesis' in window)) { tip('这台设备不支持语音播报'); return }
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(String(text))
    u.lang = 'zh-CN'
    u.rate = 1.05
    u.onend = () => {}
    u.onerror = (e) => tip('语音播报失败：' + (e.error || '未知错误'))
    window.speechSynthesis.speak(u)
  } catch (e) { tip('语音播报异常：' + (e && e.message ? e.message : e)) }
}

/* ---------------- 持久化 ---------------- */

const dirty = new Set()
let flushTimer = null
/* 【性能】数据版本号：自动同步用它判断“这 5 分钟有没有真的改过数据”。
   以前每 5 分钟都把整店包 JSON.stringify 一遍来算 hash，主店几万单时会直接卡主线程；
   现在只比较这个数字，没改就不重复导出、上传。 */
let dataVersion = 1

export function dataRev () { return dataVersion }

export function touch (...names) {
  dataVersion++
  names.forEach(n => {
    dirty.add(n)
    if (n === 'orders') ordersRev.value++
    if (n === 'stocks') stocksRev.value++
  })
  clearTimeout(flushTimer)
  flushTimer = setTimeout(() => { flush().catch(() => {}) }, 250)
}

/* 【体积】-会话内写库次数：每次提交浏览器都会在文件里追加日志，用它解释"数据没变、数字在涨" */
let writeCount = 0

/**
 * 【体积】-按行存：products / orders / stockOps 这三个集合改成"一行一个键"（集合名:id）
 * 原因：整组写一个集合时，浏览器把整个数组当新版本追加。加一单要重写全部订单与全部流水，
 *      改一个商品要重写全部商品（含所有商品图 base64）—— 数据没涨，文件飞快涨。
 * 做法：boot 时把老的整组数组迁移成行（删掉老键），之后 flush 只写变化的那几行、删掉没了的行。
 * 注意：内存里仍然是完整数组，导出/合并/统计全按老结构走，不受影响。
 */
/* 【按行存】-按店铺分片的五个集合必须按行写：
   以前 expenses/holds 不在这个名单里，落盘走的是「整组数组写主库」，
   而开机懒加载只读分片、把主库里属于店铺的行全当脏数据丢掉 ——
   结果就是「杂费明明记了一笔，重开页面就没了」。
   杂费/挂单的量很小（几十到几百行），按行存不会有性能问题。 */
const ROW_COLLECTIONS = ['products', 'orders', 'stockOps', 'logs', 'stocks', 'expenses', 'holds']
const rowKeyOf = (name, id) => name + ':' + id
const rowIndex = {
  products: new Map(), orders: new Map(), stockOps: new Map(), logs: new Map(), stocks: new Map(),
  expenses: new Map(), holds: new Map()
}
/* 【性能】-上一次落盘时用的是哪一批对象 + 被就地改过的行。
   行对象没被换掉、也没被标记，就不用再 JSON.stringify（3 万单时这一步就要 100ms+，
   一收单全站卡一下，别的店铺也跟着遭殃）。 */
const lastRefs = {
  products: new Map(), orders: new Map(), stockOps: new Map(), logs: new Map(), stocks: new Map(),
  expenses: new Map(), holds: new Map()
}
/* 【按店铺分片】-每个集合里，每家店有哪些行键。
   日常落盘只处理当前店铺这一小撮，小店铺收单不再扫描大店的 3 万单/8 万流水。
   全量写入（导入、删店、重建）会走 allShards，不依赖这个索引。 */
const storeKeySets = {}
SHARD_COLLECTIONS.forEach(n => { storeKeySets[n] = new Map() })
function rebuildStoreKeySets (name, rows) {
  const map = new Map()
  for (const r of rows || []) {
    const sid = rowStoreOf(r)
    if (!sid) continue
    const key = rowIdentity(name, r)
    if (!key) continue
    let set = map.get(sid)
    if (!set) { set = new Set(); map.set(sid, set) }
    set.add(key)
  }
  storeKeySets[name] = map
}
/** 重建一个集合的行索引 / 上次对象引用 / 店铺键索引 */
function primeRowCache (name, rows) {
  const keyOf = r => rowIdentity(name, r)
  rowIndex[name] = new Map((rows || []).map(r => [keyOf(r), JSON.stringify(r)]).filter(([k]) => k))
  lastRefs[name] = new Map((rows || []).map(r => [keyOf(r), r]).filter(([k]) => k))
  if (SHARD_COLLECTIONS.includes(name)) rebuildStoreKeySets(name, rows)
}
let forceRows = new WeakSet()
/** 就地改（Object.assign / x.field = ...）之后必须标一下，否则会被当成没变而漏写 */
export function markRow (name, row) { if (row && typeof row === 'object') forceRows.add(row) }
/** 每行的稳定身份：多数集合有 id；库存行是"商品|位置类型|位置"三件套，本身没有 id */
function rowIdentity (name, row) {
  if (!row || typeof row !== 'object') return ''
  if (name === 'stocks') {
    const pid = row.productId || ''
    const lt = row.locType || ''
    const lid = row.locId || ''
    if (!pid || !lt) return ''
    return pid + '|' + lt + '|' + lid
  }
  return row.id || ''
}


/* ---------------- 【按店铺分片】迁移与装载 ----------------
   目标：订单 / 日志 / 库存流水 / 挂单 / 杂费不再挤在一张主表里，
   每家店一个 `stall3_<配置档>__s_<店铺ID>` 库。
   启动顺序：
     1) 照旧读主库（兼容老版本：老数据还在主库的 orders:/logs: 行里）；
     2) 店铺列表出来后，把主库里属于各店的行搬到分片；
     3) 分片写成功、条数校验通过，才删主库里那几行（绝不先删后写）；
     4) 最后把分片行和主库里剩余的“无店铺”行合并成内存数组。
   这样中途断电/浏览器崩溃，最多是迁移没完成，下一次启动会从主库补。
*/
function shardStorageOn () {
  return state.storageKind === 'indexedDB' && typeof indexedDB !== 'undefined'
}

/** 这一行属于哪家店；空的表示全局行（例如系统日志），继续留在主库 */
function rowStoreOf (row) { return (row && row.storeId) || '' }

/** 同一行在主库和分片都有时，取更新时间较新的那条（没有 updatedAt 就用 at） */
function rowFreshness (row) {
  if (!row) return 0
  return Number(row.updatedAt) || Number(row.at) || Number(row.createdAt) || 0
}

function mergeRowsByKey (name, baseRows, extraRows) {
  const map = new Map()
  const keyOf = r => rowIdentity(name, r)
  baseRows.forEach(r => { const k = keyOf(r); if (k) map.set(k, r) })
  extraRows.forEach(r => {
    const k = keyOf(r)
    if (!k) return
    const old = map.get(k)
    if (!old || rowFreshness(r) >= rowFreshness(old)) map.set(k, r)
  })
  return Array.from(map.values())
}

/**
 * 老数据补店铺归属：库存流水是最大的一块，老版本经常只记 locId、不记 storeId，
 * 如果不补，它们会全部留在主库，分片就失去意义。
 * 规则：
 *   - locType=store  → 流水本来就属于 locId 那家店；
 *   - locType=warehouse → 找挂载这个仓的店，找不到就留主库（不硬塞给别家）；
 *   - 日志/杂费/挂单没有 storeId 的老数据 → 当前店铺，没有当前就第一家店。
 */
function backfillShardStoreIds (loaded, meta) {
  const stores = loaded.stores || []
  const active = (meta && meta.activeStoreId) || (stores[0] && stores[0].id) || ''
  const fallback = stores.find(s => s.id === active) || stores[0] || null
  const mountedBy = wid => stores.find(st => (st.warehouseIds || []).includes(wid))
  let changed = false
  for (const name of SHARD_COLLECTIONS) {
    const rows = loaded[name] || []
    rows.forEach(r => {
      if (!r || typeof r !== 'object' || r.storeId) return
      let sid = ''
      if (name === 'stockOps') {
        if (r.locType === 'store' && r.locId) sid = r.locId
        else if (r.locType === 'warehouse' && r.locId) {
          const st = mountedBy(r.locId)
          sid = st ? st.id : ''
        }
      }
      if (!sid && fallback) sid = fallback.id
      if (!sid) return
      r.storeId = sid
      r.updatedAt = r.updatedAt || Date.now()
      markRow(name, r)
      changed = true
    })
  }
  return changed
}

/**
 * 把主库里按店铺的行迁移到分片，并把分片数据并回 loaded。
 * 失败时只 warn，不阻塞启动：主库数据还在，下次启动继续迁移。
 */
async function hydrateStoreShards (loaded) {
  if (!shardStorageOn()) return
  const stores = loaded.stores || []
  if (!stores.length) return

  /* 分片读一次（每个店一个库、五个集合）。分片不存在时 readShard 返回空对象。 */
  const shardData = new Map()
  for (const st of stores) {
    state.bootStep = '读取「' + (st.name || '店铺') + '」的订单与日志…'
    try { shardData.set(st.id, await readShard(st.id)) } catch (e) {
      console.warn('[shard] 读取失败，先用主库数据', st.id, e)
      shardData.set(st.id, {})
    }
  }

  const merged = {}
  for (const name of SHARD_COLLECTIONS) {
    /* 主库里这个集合的行（老版本整组已经在上面的 loadRowCollection 里拆成行了） */
    const mainRows = loaded[name] || []
    const keyOf = r => rowIdentity(name, r)
    const finalMap = new Map()
    /* 先放“没有店铺”的全局行，它们不进分片 */
    mainRows.filter(r => !rowStoreOf(r)).forEach(r => { const k = keyOf(r); if (k) finalMap.set(k, r) })

    for (const st of stores) {
      const sid = st.id
      const fromShard = (shardData.get(sid) || {})[name] || []
      const fromMain = mainRows.filter(r => rowStoreOf(r) === sid)
      const storeRows = mergeRowsByKey(name, fromShard, fromMain)
      if (!storeRows.length) continue

      /* 只写“分片里还没有 / 主库这版更新”的行：已经迁好的 3 万单不要每次开机重写一遍 */
      const shardByKey = new Map(fromShard.map(r => [rowIdentity(name, r), r]).filter(([k]) => k))
      const pairs = storeRows
        .filter(r => {
          const key = rowIdentity(name, r)
          if (!key) return false
          const old = shardByKey.get(key)
          if (!old) return true
          return JSON.stringify(old) !== JSON.stringify(r)
        })
        .map(r => [rowKeyOf(name, rowIdentity(name, r)), JSON.parse(JSON.stringify(r))])
        .filter(([k]) => k && k !== name + ':')
      try {
        for (let i = 0; i < pairs.length; i += SHARD_WRITE_CHUNK) {
          await shardWriteMany(sid, pairs.slice(i, i + SHARD_WRITE_CHUNK))
        }
        /* 校验分片里至少有这么多行；不对就保留主库数据，下次再迁 */
        const got = await shardCount(sid, name)
        if (got < storeRows.length) throw new Error('分片条数不足 ' + got + '/' + storeRows.length)
        /* 写成功才删主库里这个店的行 */
        if (fromMain.length) {
          const mainKeys = fromMain.map(r => rowKeyOf(name, rowIdentity(name, r))).filter(Boolean)
          if (mainKeys.length) await storage.deleteMany(mainKeys)
        }
      } catch (e) {
        console.warn('[shard] 迁移失败，保留主库数据', sid, name, e)
        state.storageErrors.push('分片迁移未完成（' + (st.name || sid) + '·' + name + '）：' + (e && e.message ? e.message : e))
      }
      storeRows.forEach(r => { const k = keyOf(r); if (k) finalMap.set(k, r) })
    }
    merged[name] = Array.from(finalMap.values())
  }

  for (const name of SHARD_COLLECTIONS) loaded[name] = merged[name] || []
  /* 分片合并后，行索引必须按最终数组重建，否则会把分片里已有的行当成“还没写”而重复写 */
  for (const name of SHARD_COLLECTIONS) primeRowCache(name, loaded[name])
}

/* 【懒加载】-启动只把“当前店铺”的分片读进内存，切店再读目标店。
   大店 16 万行时，旧做法每次开机都要读完整 6 秒，小店也跟着等；现在小店开机只读自己的几十行。
   allShardsLoaded=true 表示内存里是全店数据（导出/重建/整包合并前才需要）。 */
let allShardsLoaded = false
/* 清空/恢复示例时状态已经被整体替换，不能在 flush 里再把旧分片读回来把旧数据复活 */
let skipShardLoad = false

async function loadActiveStoreShard (loaded, storeId) {
  if (!shardStorageOn()) return
  const stores = loaded.stores || []
  const sid = storeId && stores.some(s => s.id === storeId) ? storeId : (stores[0] && stores[0].id)
  if (!sid) return
  let shard = {}
  try {
    state.bootStep = '读取「' + ((stores.find(s => s.id === sid) || {}).name || '店铺') + '」的订单与日志…'
    shard = await readShard(sid)
  } catch (e) {
    console.warn('[shard] 当前店读取失败，先用主库里的全局行', sid, e)
    state.storageErrors.push('当前店铺分片读取失败：' + (e && e.message ? e.message : e))
  }
  for (const name of SHARD_COLLECTIONS) {
    /* 主库里只留“没有 storeId”的全局行（正常情况一条都没有），当前店的行全部来自它自己的分片 */
    const mainRows = loaded[name] || []
    const blanks = mainRows.filter(r => !rowStoreOf(r))
    const fromShard = (shard && shard[name]) || []
    const fromMain = mainRows.filter(r => rowStoreOf(r) === sid)
    const merged = mergeRowsByKey(name, fromShard, fromMain)
    loaded[name] = blanks.concat(merged)
    primeRowCache(name, loaded[name])

    /* 【修复】-旧版本把杂费/挂单整组写在主库里，分片里一条都没有：
       开机如果只按分片装配，这些行会被当成“别家店的”直接丢掉（用户看到就是记一笔、重开没了）。
       这里把还留在主库、属于当前店的行补写进它自己的分片，校验条数后再删主库那几行；
       写失败就留在内存里先用着，下次开机再补，绝不先删后写。 */
    if (fromMain.length) {
      try {
        const shardByKey = new Map(fromShard.map(r => [rowIdentity(name, r), r]).filter(([k]) => k))
        const pairs = fromMain
          .filter(r => {
            const k = rowIdentity(name, r); if (!k) return false
            const old = shardByKey.get(k)
            return !old || rowFreshness(r) >= rowFreshness(old)
          })
          .map(r => [rowKeyOf(name, rowIdentity(name, r)), JSON.parse(JSON.stringify(r))])
          .filter(([k]) => k)
        for (let i = 0; i < pairs.length; i += SHARD_WRITE_CHUNK) {
          await shardWriteMany(sid, pairs.slice(i, i + SHARD_WRITE_CHUNK))
        }
        const got = await shardCount(sid, name)
        if (got < merged.length) throw new Error('分片条数不足 ' + got + '/' + merged.length)
        const mainKeys = fromMain.map(r => rowKeyOf(name, rowIdentity(name, r))).filter(Boolean)
        if (mainKeys.length) await storage.deleteMany(mainKeys)
      } catch (e) {
        console.warn('[shard] 主库残留行补写分片失败，本次先用内存里的', sid, name, e)
        state.storageErrors.push('分片补写未完成（' + name + '）：' + (e && e.message ? e.message : e))
      }
    }
  }
  allShardsLoaded = false
  orderIndex.clear(); orderIndexLen = -1; ordersRev.value++
}

/** 导出/重建/整包合并前，把所有店铺分片读回内存（只在这类“要全量”的动作里付一次代价） */
export async function ensureAllShardsLoaded () {
  if (allShardsLoaded || !shardStorageOn()) return
  const stores = state.collections.stores || []
  if (!stores.length) { allShardsLoaded = true; return }
  state.bootStep = '读取所有店铺的订单与日志…'
  const maps = {}
  SHARD_COLLECTIONS.forEach(n => { maps[n] = new Map() })
  /* 先放全局行，再按店铺分片合并 */
  for (const name of SHARD_COLLECTIONS) {
    (state.collections[name] || []).filter(r => !rowStoreOf(r)).forEach(r => {
      const k = rowIdentity(name, r); if (k) maps[name].set(k, r)
    })
  }
  for (const st of stores) {
    let shard = {}
    try { shard = await readShard(st.id) } catch (e) {
      console.warn('[shard] 读取失败，跳过这家店', st.id, e)
      state.storageErrors.push('读取分片失败（' + (st.name || st.id) + '）：' + (e && e.message ? e.message : e))
      continue
    }
    for (const name of SHARD_COLLECTIONS) {
      (shard[name] || []).forEach(r => { const k = rowIdentity(name, r); if (k) maps[name].set(k, r) })
    }
  }
  for (const name of SHARD_COLLECTIONS) {
    state.collections[name] = Array.from(maps[name].values())
    primeRowCache(name, state.collections[name])
  }
  allShardsLoaded = true
  orderIndex.clear(); orderIndexLen = -1; ordersRev.value++; stocksRev.value++
}

/** 清掉已经不存在的店铺留下的分片库（删店、清空示例、恢复示例后调用） */
async function cleanupOrphanShards () {
  if (!shardStorageOn()) return 0
  const keep = new Set((state.collections.stores || []).map(st => shardNameOf(st.id)))
  const names = await listShardDbNames(currentDbName())
  let dropped = 0
  for (const name of names) {
    if (keep.has(name)) continue
    await deleteDB(name)
    dropped++
  }
  return dropped
}

/** 读回一个集合：老整组数组 + 行记录，合并成数组；第一次遇到老数组时顺手迁移成行 */
async function loadRowCollection (name) {
  const base = await storage.read(name)
  const legacy = Array.isArray(base) ? base : []
  let rows = []
  /* 【启动速度】-有批量读就用它：8 万行从 40 秒降到 1 秒级 */
  const all = await storage.readPrefix(name + ':')
  if (all) {
    rows = all.filter(v => v && typeof v === 'object')
  } else {
    const keys = await storage.listKeys(name + ':')
    for (const k of keys) {
      const v = await storage.read(k)
      if (v && typeof v === 'object') rows.push(v)
    }
  }
  const map = new Map()
  const keyOf = r => rowIdentity(name, r)
  legacy.forEach(r => { const k = keyOf(r); if (k) map.set(k, r) })
  rows.forEach(r => { const k = keyOf(r); if (k) map.set(k, r) })
  const merged = Array.from(map.values())
  primeRowCache(name, merged)
  /* 只在还留着老的「整组数组」时才迁移一次；已经按行存的库不要每次启动重写一遍
     （原来这里无条件 writeMany 全部行，8 万行每次开屏都要重写，启动慢、磁盘还白涨） */
  if (legacy.length) {
    try {
      const pairs = merged.map(r => [rowKeyOf(name, keyOf(r)), r])
      await writePairsChunked(pairs)
      await storage.remove(name)
    } catch (e) { console.warn('[storage] 迁移到按行存失败，继续用整组写', name, e) }
  }
  return merged
}

let flushSeq = 0
/* 【大数据】-164k 行塞进一个 IndexedDB 事务，浏览器会直接超时/失败，
   结果就是「导入看起来成功、重开却什么都没写进去」。按 1200 行一批提交，
   每批都是独立事务，失败也只影响这一批。 */
const WRITE_CHUNK = 1200
/* 分片库一次写 1500 行：同一个店铺、同一个事务。
   实测 162k 行导入从 73s 降到 23s；16 万行一次性写仍会失败，所以不能无限放大。
   每批独立事务，失败只影响这一批，下一次导入会重试。 */
const SHARD_WRITE_CHUNK = 1500
function isQuotaError (e) {
  return !!e && (e.name === 'QuotaExceededError' || e.code === 22 || /quota/i.test(String(e.message || '')))
}
async function writePairsChunked (pairs, chunk = WRITE_CHUNK) {
  if (!pairs || !pairs.length) return
  let step = Math.max(1, chunk)
  let i = 0
  while (i < pairs.length) {
    try {
      await storage.writeMany(pairs.slice(i, i + step))
      i += step
    } catch (e) {
      /* 同一批行太多时 Safari/Chrome 也可能报 QuotaExceededError；
         对半拆小再试，直到单行。真没空间时最后一行会失败并把错误抛给上层。 */
      if (isQuotaError(e) && step > 1) {
        step = Math.max(1, Math.floor(step / 2))
        continue
      }
      throw e
    }
  }
}
/** 下一次落盘是否把所有店铺的分片都写一遍（导入/删店/重建这类全局动作调用） */
let allShardsOnce = false
export function flushAllShardsOnce () { allShardsOnce = true }

/** 把某个集合里属于当前店铺的行挑出来：这是小店铺不被大店拖住的关键 */
function rowsOfStore (value, sid) {
  return (value || []).filter(r => rowStoreOf(r) === sid)
}

/** 分片写入辅助：按店铺分组，一次事务写一个店 */
async function writeShardBuckets (buckets, deletes) {
  for (const [sid, pairs] of buckets.entries()) {
    let step = SHARD_WRITE_CHUNK
    let i = 0
    while (i < pairs.length) {
      try {
        await shardWriteMany(sid, pairs.slice(i, i + step))
        i += step
      } catch (e) {
        if (isQuotaError(e) && step > 1) { step = Math.max(1, Math.floor(step / 2)); continue }
        throw e
      }
    }
  }
  for (const [sid, keys] of deletes.entries()) {
    for (let i = 0; i < keys.length; i += WRITE_CHUNK) {
      await shardDeleteMany(sid, keys.slice(i, i + WRITE_CHUNK))
    }
  }
}

/**
 * 写回一个集合：行模式只写变化行；其它集合照旧整组写。
 * 【按店铺分片】-订单/日志/库存流水/挂单/杂费不再写主库：
 *   日常落盘只比较“当前店铺”的行，写进当前店铺分片；
 *   导入/删店/重建时 allShardsOnce=true，才会遍历所有店铺、把所有分片对齐。
 */
async function persistCollections (pairs, opts = {}) {
  const rowPairs = []
  const rowDeletes = []
  const wholePairs = []
  const shardPairs = new Map()
  const shardDeletes = new Map()
  const applyQueue = []
  const activeSid = activeStore.value ? activeStore.value.id : ''
  const shardedOn = shardStorageOn()
  const allFull = !!(opts.fullShards || allShardsOnce)
  const chunk = Math.max(1, Number(opts.chunk) || WRITE_CHUNK)

  const pushShardPair = (sid, key, row) => {
    if (!sid) { rowPairs.push([key, JSON.parse(JSON.stringify(row))]); return }
    let list = shardPairs.get(sid)
    if (!list) { list = []; shardPairs.set(sid, list) }
    list.push([key, JSON.parse(JSON.stringify(row))])
  }
  const pushShardDelete = (sid, key) => {
    if (!sid) { rowDeletes.push(key); return }
    let list = shardDeletes.get(sid)
    if (!list) { list = []; shardDeletes.set(sid, list) }
    list.push(key)
  }

  for (const [name, value] of pairs) {
    if (!ROW_COLLECTIONS.includes(name) || !Array.isArray(value)) { wholePairs.push([name, value]); continue }

    /* ---- 分片集合：订单 / 日志 / 库存流水 / 挂单 / 杂费 ---- */
    if (shardedOn && SHARD_COLLECTIONS.includes(name)) {
      const idx = rowIndex[name] || new Map()
      const prev = lastRefs[name] || new Map()
      const keyOf = r => rowIdentity(name, r)
      const full = allFull || !activeSid || (flushSeq++ % 200 === 0)

      if (!full) {
        /* 只处理当前店铺：小店铺的收单不扫描大店的 3 万单 */
        const rows = rowsOfStore(value, activeSid)
        const activeKeys = new Set()
        const updates = new Map()
        const refs = new Map()
        for (const row of rows) {
          const key = keyOf(row)
          if (!key) continue
          activeKeys.add(key)
          refs.set(key, row)
          const cached = idx.get(key)
          if (cached !== undefined && prev.get(key) === row && !forceRows.has(row)) continue
          const json = JSON.stringify(row)
          updates.set(key, json)
          if (cached !== json) pushShardPair(activeSid, rowKeyOf(name, key), row)
        }
        /* 当前店铺被删掉的行（例如删单、清空本店日志） */
        const oldKeys = storeKeySets[name].get(activeSid) || new Set()
        for (const key of oldKeys) {
          if (!activeKeys.has(key)) pushShardDelete(activeSid, rowKeyOf(name, key))
        }
        /* 先不更新索引：写成功才提交，写失败下次还能重新算出来 */
        applyQueue.push(() => {
          updates.forEach((json, key) => idx.set(key, json))
          refs.forEach((row, key) => { prev.set(key, row) })
          for (const key of oldKeys) { if (!activeKeys.has(key)) { idx.delete(key); prev.delete(key) } }
          storeKeySets[name].set(activeSid, activeKeys)
        })
        continue
      }

      /* ---- 全量：导入、删店、重建、周期性兜底 ---- */
      const nextRefs = new Map()
      const nextIdx = new Map()
      for (const row of value) {
        const key = keyOf(row)
        if (!key) continue
        const cached = idx.get(key)
        if (cached !== undefined && prev.get(key) === row && !forceRows.has(row)) {
          nextIdx.set(key, cached); nextRefs.set(key, row); continue
        }
        const json = JSON.stringify(row)
        nextIdx.set(key, json); nextRefs.set(key, row)
        if (cached !== json) pushShardPair(rowStoreOf(row), rowKeyOf(name, key), row)
      }
      for (const [key, oldRow] of prev.entries()) {
        if (!nextIdx.has(key)) pushShardDelete(rowStoreOf(oldRow), rowKeyOf(name, key))
      }
      applyQueue.push(() => {
        lastRefs[name] = nextRefs
        rowIndex[name] = nextIdx
        rebuildStoreKeySets(name, value)
      })
      continue
    }

    /* ---- 主库行集合：商品 / 库存（跨店共用，保持原逻辑） ---- */
    const idx = rowIndex[name] || new Map()
    const prev = lastRefs[name] || new Map()
    const nextRefs = new Map()
    const nextIdx = new Map()
    const full = allFull || (flushSeq++ % 200 === 0)
    for (const row of value) {
      const key = rowIdentity(name, row)
      if (!key) continue
      const cached = idx.get(key)
      if (!full && cached !== undefined && prev.get(key) === row && !forceRows.has(row)) {
        nextIdx.set(key, cached); nextRefs.set(key, row); continue
      }
      const json = JSON.stringify(row)
      nextIdx.set(key, json); nextRefs.set(key, row)
      if (cached !== json) rowPairs.push([rowKeyOf(name, key), JSON.parse(json)])
    }
    for (const id of idx.keys()) {
      if (!nextIdx.has(id)) rowDeletes.push(rowKeyOf(name, id))
    }
    applyQueue.push(() => { lastRefs[name] = nextRefs; rowIndex[name] = nextIdx })
  }

  flushSeq++
  if (!opts.fullShards) allShardsOnce = false
  forceRows = new WeakSet()
  await writePairsChunked(rowPairs, chunk)
  if (rowDeletes.length) {
    for (let i = 0; i < rowDeletes.length; i += WRITE_CHUNK) {
      await storage.deleteMany(rowDeletes.slice(i, i + WRITE_CHUNK))
    }
  }
  if (shardedOn && (shardPairs.size || shardDeletes.size)) await writeShardBuckets(shardPairs, shardDeletes)
  await writePairsChunked(wholePairs, chunk)
  /* 全部写成功了，才认这批差异已经落盘 */
  applyQueue.forEach(fn => fn())
}
export function writeStats () { return { count: writeCount } }

/* 【并发】-定时 flush 和切店/导入的 await flush 可能撞在一起：
   两个事务都读同一份 meta，后提交的旧值会把新值盖回去（切店后一刷新又回原店）。
   这里用一条 Promise 链把所有 flush 串起来，保证“上一次写完才开始下一次”。 */
let flushChain = Promise.resolve()
export function flush () {
  const next = flushChain.then(() => doFlush())
  flushChain = next.catch(() => {})
  return next
}

async function doFlush () {
  clearTimeout(flushTimer)
  if (!state.ready) return
  /* 全量落盘会对比所有店铺的行，内存里必须先是全量；懒加载下先把各店分片读回来 */
  if (allShardsOnce && !allShardsLoaded && shardStorageOn() && !skipShardLoad) await ensureAllShardsLoaded()
  /* 全量落盘前先把老流水/老日志的店铺归属补齐，否则 7 万多条仓库流水会全留在主库 */
  if (allShardsOnce) backfillShardStoreIds(state.collections, state.meta)
  const jobs = Array.from(dirty)
  dirty.clear()
  /* 关键：Vue 的 reactive 是 Proxy，直接丢给 IndexedDB 会 DataCloneError。
     用 JSON 往返拿一份纯数据（顺带去掉 undefined / 函数）。 */
  const plain = v => {
    try { return JSON.parse(JSON.stringify(v)) } catch (e) { return v }
  }
  /* 【体积】-一次事务写完好几个集合：收一单会脏 orders/stocks/stockOps 三组，
     分开写就是三次提交、三份日志，库文件涨得比数据快得多。合并成一次提交省钱也省体积。 */
  const pairs = []
  const filled = []
  for (const name of jobs) {
    try {
      if (name === 'settings') pairs.push(['settings', plain(state.settings)])
      else if (name === 'meta') pairs.push(['meta', plain(state.meta)])
      /* 【性能】-按行存的集合不要再整组 JSON 往返：
         3 万单时这一句会把所有订单/日志/流水各克隆一遍，每次收单都卡住整个主线程，
         小店铺也跟着顿。直接把响应式数组交给 persistCollections，它只对有变化的行做
         JSON.stringify + JSON.parse 得到纯对象再落库；没变的行完全跳过。 */
      else if (ROW_COLLECTIONS.includes(name) && Array.isArray(state.collections[name])) {
        pairs.push([name, state.collections[name]])
      } else pairs.push([name, plain(state.collections[name] || [])])
      filled.push(name)
    } catch (e) { console.warn('[flush] 序列化失败', name, e) }
  }
  if (pairs.length) {
    const allShardsAtStart = allShardsOnce
    try {
      await persistCollections(pairs)
      writeCount++
    } catch (e) {
      /* 写失败就留回脏集合，下次改动时再试。不能把行集合退回“整组写主库”：
         那会把几万行再复制一份到主库，反而更容易 QuotaExceeded，还会留下重复的大数组。
         这里改成小批量、全分片重试一次，只作为兜底。 */
      filled.forEach(n => dirty.add(n))
      console.warn('[flush] 合并写入失败，改用小批量重试', e)
      try {
        await persistCollections(pairs, { fullShards: allShardsAtStart, chunk: 200 })
        writeCount++
        filled.forEach(n => dirty.delete(n))
      } catch (e2) {
        filled.forEach(n => dirty.add(n))
        const msg = '本机存储空间不足，刚才的改动没有完整写入。请先清理旧库/减少商品图片，再重试。'
        if (!state.storageErrors.includes(msg)) state.storageErrors.push(msg)
        console.warn('[flush] 小批量重试仍失败', e2)
        throw new Error(msg)
      }
    }
  }
}

/* ---------------- 启动 ---------------- */

/**
 * 启动流程：
 * 1) 探测存储（IndexedDB → localStorage → 内存）
 * 2) 读回九个集合 + settings + meta；空库就灌示例数据
 * 3) 消费「代理引导包」：代理 HTML 会先把 boot 写进同一个库，再跳到这里
 */
/**
 * @param {{agentCode?:string}} opts
 *   opts.agentCode —— 来自 agent.html?code=AG-8F2C。有这个参数就按「代理」开机：
 *   不种示例数据（那是店主的账本），先从链接快照落地再认店铺与代理身份。
 */
export async function initApp (opts = {}) {
  const agentCode = (opts.agentCode || '').trim().toUpperCase()
  /* 【直接打开】-代理链接重复打开时，先看这台设备上是不是已经有「这家店 + 这个代理」。
     如果有，不管它在当前配置档还是别的配置档，都直接切过去读，不再把整包数据导一遍。
     这一步必须放在 initStorage 之前：切了配置档，后面读到的库才是已经落过数据的那本。 */
  if (agentCode) {
    try {
      const sidParam = new URLSearchParams(location.search).get('sid') || ''
      const existing = await findProfileWithAgentStore({ code: agentCode, parentStoreId: sidParam })
      if (existing && existing.profileId !== getOrCreateProfile().id) {
        switchProfile(existing.profileId)
        state.bootStep = '打开已有代理店铺…'
      }
    } catch (e) {
      console.warn('[agent] 查找已有代理配置档失败', e)
    }
  }
  const adapter = await initStorage({ dbName: currentDbName() })
  state.storageKind = adapter.kind
  state.storageLabel = adapter.label
  state.storageErrors = storageErrors.slice()
  /* 分片库名跟着当前主库走：配置档切换/重建库后不会读到上一套分片 */
  setShardBase(currentDbName())

  const loaded = emptyCollections()
  /* 【界面】-几万条订单时逐集合读要十几秒，开屏那行文案跟着变，用户才知道还在动 */
  const STEP_LABEL = {
    products: '商品', orders: '订单', stocks: '库存', stockOps: '出入库流水',
    logs: '操作日志', categories: '分类', stores: '店铺', warehouses: '仓库',
    agents: '代理', identities: '身份'
  }
  for (const name of COLLECTIONS) {
    state.bootStep = '读取' + (STEP_LABEL[name] || name) + '…'
    if (ROW_COLLECTIONS.includes(name)) {
      loaded[name] = await loadRowCollection(name)
    } else {
      const rows = await storage.read(name)
      loaded[name] = Array.isArray(rows) ? rows : []
    }
  }
  state.bootStep = '读取设置…'
  const settings = (await storage.read('settings')) || null
  const meta = (await storage.read('meta')) || null
  /* 【按店铺分片】-首轮只做一次“主库 → 各店分片”的搬家；搬完后每台设备开机只读当前店。
     迁移是“先写分片、校验条数、再删主库旧行”，中途失败只是下次再迁，不会丢数据。 */
  if (shardStorageOn()) {
    const m = meta || {}
    if (!m.shardMigratedAt) {
      state.bootStep = '整理各店铺的订单与日志分片…'
      backfillShardStoreIds(loaded, m)
      await hydrateStoreShards(loaded)
      /* 必须写在本地 meta 对象上：下面构造 state.meta 时是从这个对象展开的，
         只写 state.meta 会在重新赋值时丢掉标记，下次开机又走一遍全量迁移。 */
      const migratedAt = Date.now()
      m.shardMigratedAt = migratedAt
      if (state.meta) state.meta.shardMigratedAt = migratedAt
      touch('meta')
      await loadActiveStoreShard(loaded, m.activeStoreId || (loaded.stores[0] && loaded.stores[0].id))
    } else {
      /* 已经搬过家：主库只剩全局行，当前店的行从它自己的分片读 */
      await loadActiveStoreShard(loaded, m.activeStoreId || (loaded.stores[0] && loaded.stores[0].id))
    }
  }

  const isEmpty = COLLECTIONS.every(n => loaded[n].length === 0)

  /* ---------- 代理在别的设备首次打开：先把链接里的数据落盘 ---------- */
  let snapPack = null
  if (agentCode) {
    const raw = new URLSearchParams(location.search).get('s')
    if (raw) {
      try { snapPack = decodeSnap(raw) } catch (e) {
        state.storageErrors.push('链接数据包解析失败：' + (e && e.message ? e.message : e))
      }
    }
  }

  if (snapPack) {
    /* 【已有代理店不换库】-同一个代理已经在本机某个配置档落过真实数据时，
       再点带快照的链接只切身份，不再新建配置档。否则旧库看着像被清空，
       而且新库和历史数据分成两套，越导越乱。 */
    const knownAgent = loaded.agents.find(a => String(a.code || '').toUpperCase() === agentCode)
    const knownStore = knownAgent
      ? loaded.stores.find(s => s.id === knownAgent.parentStoreId && !s.placeholder)
      : null
    if (knownStore) {
      snapPack = null
      try {
        const u = new URL(location.href)
        u.searchParams.delete('s')
        u.searchParams.delete('snap')
        history.replaceState(null, '', u.toString())
      } catch (e) {}
    }
  }

  if (snapPack) {
    /* 【不再另起配置档】-代理快照直接并进当前这本账：
       原来每打开一次代理链接就新建一个空配置档，用户本机原来的商品、订单看起来“被清空”，
       而且代理库和原店主库永远分成两套，切回自己的店只能落到一个空店。
       现在先合并当前库，再切代理身份；同一条链接重复打开也只会合并同一家店，不会重复建库。 */
    state.collections = loaded
    state.settings = { ...defaultSettings(), ...(settings || {}) }
    state.meta = { ...defaultMeta(), ...(meta || {}) }
    state.ready = true
    try {
      /* 长链接快照只带 collections/settings，没有包头；这里按 code 补成一份
         完整的代理包，导入器才知道这是“代理店”而不是共管店。 */
      const sa = (snapPack.collections && snapPack.collections.agents || [])
        .find(a => String(a.code || '').toUpperCase() === agentCode) ||
        (snapPack.collections && snapPack.collections.agents || [])[0]
      const ss = sa
        ? (snapPack.collections.stores || []).find(st => st.id === sa.parentStoreId)
        : null
      const fullPack = ss ? {
        ...snapPack,
        kind: 'agent',
        storeRole: 'agent',
        parentStoreId: ss.id,
        store: { ...ss, mine: false, coManaged: false, asAgent: true, ownerAgentId: sa.id },
        agent: { id: sa.id, name: sa.name, code: sa.code, parentStoreId: sa.parentStoreId, permission: sa.permission },
        meta: { ...(snapPack.meta || {}), role: ROLE.AGENT, agentId: sa.id }
      } : snapPack
      await importStorePack(fullPack)
      try {
        const u = new URL(location.href)
        u.searchParams.delete('s')
        u.searchParams.delete('snap')
        history.replaceState(null, '', u.toString())
      } catch (e) {}
    } catch (e) {
      state.storageErrors.push('代理链接数据写入失败：' + (e && e.message ? e.message : e))
      state.agentNoData = !state.collections.stores.some(s => !s.placeholder)
    }
  } else if (agentCode && isEmpty) {
    /* 代理这台设备还没有店铺数据：不要种示例账本（那是店主的账本），界面给引导 */
    state.collections = loaded
    state.settings = { ...defaultSettings(), ...(settings || {}) }
    state.meta = { ...defaultMeta(), ...(meta || {}), role: ROLE.AGENT, agentId: '', activeStoreId: '' }
    state.ready = true
    state.agentNoData = true
  } else if (isEmpty && !settings) {
    /* 【上生产】-新装不再种示例账本：直接给一家自己的空店（带一个主仓），
       用户打开就是干净账本，不会把示例商品当成自己的旧货。
       想看示例去「我的 → 恢复示例数据」。 */
    const seed = blankData(state.meta.authUserId || (authPack() || {}).id)
    Object.assign(loaded, seed.collections)
    state.collections = loaded
    state.settings = { ...defaultSettings(), ...seed.settings }
    state.meta = { ...defaultMeta(), ...seed.meta, deviceId: 'dev-' + Math.random().toString(36).slice(2, 8) }
    state.ready = true
    COLLECTIONS.forEach(n => dirty.add(n))
    dirty.add('settings'); dirty.add('meta')
    flushAllShardsOnce()
    await flush()
  } else {
    state.collections = loaded
    state.settings = { ...defaultSettings(), ...(settings || {}) }
    state.meta = { ...defaultMeta(), ...(meta || {}) }
    state.ready = true
  }

  /* 【性能】-启动后重建一次订单索引；日志按时间倒序（只排这一次，addLog 之后都是 unshift，保持有序） */
  orderIndex.clear(); orderIndexLen = -1; ordersRev.value++
  stockMap = new Map(); stockMapRev = -1; stocksRev.value++
  state.collections.logs.sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))

  /* ---------- 代理身份：认链接里的编号，店铺用它的上级店铺 ---------- */
  const curProfile = getOrCreateProfile()
  const isAgentProfile = !!(agentCode && curProfile &&
    String(curProfile.agentCode || '').toUpperCase() === agentCode)
  if (agentCode && !state.agentNoData) {
    const found = state.collections.agents.find(a => a.code === agentCode) ||
                  (state.collections.agents.length === 1 ? state.collections.agents[0] : null)
    if (found) {
      /* 【老代理库修复】-快照/入口 HTML 曾经把店主的 mine:true 店铺原样写进代理库，
         导致这里一直认为“没有代理店”，每次打开又建空占位。配置档已标记为这个代理时，
         直接把上级店认成本机代理店，并落到它上面。 */
      if (isAgentProfile) {
        const parent = state.collections.stores.find(s => s.id === found.parentStoreId)
        if (parent) {
          if (parent.mine || parent.coManaged || !parent.asAgent || parent.ownerAgentId !== found.id) {
            parent.mine = false
            parent.coManaged = false
            parent.asAgent = true
            parent.ownerAgentId = found.id
            parent.placeholder = false
            parent.updatedAt = Date.now()
            touch('stores')
          }
          state.meta.activeStoreId = parent.id
          state.meta.role = ROLE.AGENT
          state.meta.agentId = found.id
          touch('meta')
        }
      }
      applyIdentity(found.id)
      /* 走这个链接 = 明确要用代理身份，本机记住它；之后从「我的」也能切回店主 */
      writeLocalIdentity(found.id)
      state.agentCodeError = ''
    } else {
      state.agentCodeError = '本机数据里没有编号 ' + agentCode + ' 的代理'
    }
  } else if (!state.agentNoData) {
    /* 没带链接：沿用这台设备上次选的身份（没有就店主）。
       【身份校验】-如果本机根本没有店主店（只有代理店），不能默认落到“店主”，
       否则会显示一个下面没有店的“我的小店”；自动落到这个真实存在的代理身份。 */
    let identity = readLocalIdentity()
    if (identity && !state.collections.agents.some(a => a.id === identity)) identity = ''
    if (!identity && !ownerStoreOf(state.collections.stores)) {
      const firstAgent = state.collections.agents.find(a => agentStoreOf(a, state.collections.stores))
      identity = firstAgent ? firstAgent.id : ''
    }
    applyIdentity(identity)
  }

  /* 代理引导包：读一次就删，避免重复合并 */
  try {
    const boot = await storage.read('boot')
    if (boot && boot.seed) {
      await consumeBootPackage(boot)
      await storage.remove('boot')
    }
  } catch (e) { console.warn('[boot] 引导包处理失败', e) }

  if (!state.meta.activeStoreId || !state.collections.stores.some(s => s.id === state.meta.activeStoreId)) {
    const first = state.collections.stores[0]
    state.meta.activeStoreId = first ? first.id : ''
    touch('meta')
  }
  /* 【体积/安全】让浏览器别在空间紧张时把这个站点的数据清掉（尽力而为，不支持的浏览器忽略） */
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist() } catch (e) {}
  /* 重建遗留的旧库在启动时静默清掉 */
  dropPendingDb().catch(() => {})

  /* 商品归属补全：老数据在这里一次补齐，之后所有列表/统计都按 storeId 走 */
  normalizeStockRows()
  assignCategoryStores()
  assignProductStores()
  assignWarehouseOwners()
  assignAgentStores()
  pruneStockOps()
  backfillOrderCosts()
  ensureStoreCategories()
  /* 启动迁移会补全所有店铺的订单成本/流水，不能只落当前店铺分片 */
  if (dirty.size) { flushAllShardsOnce(); await flush() }
  return state
}


/**
 * 迁移：库存行去重 / 补确定性 id
 * --------------------------------------------------------------------------
 * 正常写入的库存行一定有 id（st-商品-位置类型-位置id）。但老包、外部表格、
 * 早期没有 id 的导入行会出现同一个「商品+位置」有两行：10 和 11 各一份，
 * 仓库货值和合并都会算错。这里每个键只留一行：
 *   1) 优先已经有正确 id 的行（它是本系统正常写出来的）；
 *   2) 都没有正确 id 时，取 updatedAt 最新的那行；
 *   3) 统一把 id 补成确定性 id，后续 setQty 不会再新建第二行。
 * 注意：不是把数量相加 —— 两行是同一堆货的快照副本，相加会直接翻倍。
 */
function normalizeStockRows () {
  const map = new Map()
  let changed = false
  for (const row of state.collections.stocks) {
    if (!row || !row.productId || !row.locType || !row.locId) { changed = true; continue }
    const key = row.productId + '|' + row.locType + '|' + row.locId
    const want = stockId(row.productId, row.locType, row.locId)
    const cur = map.get(key)
    if (!cur) {
      const next = { ...row, id: want }
      if (row.id !== want) changed = true
      map.set(key, next)
      continue
    }
    const score = r => (r.id === want ? 2 : (r.id ? 1 : 0))
    const keepNew = score(row) > score(cur) ||
      (score(row) === score(cur) && (Number(row.updatedAt) || 0) > (Number(cur.updatedAt) || 0))
    if (keepNew) map.set(key, { ...row, id: want })
    changed = true
  }
  if (changed) {
    state.collections.stocks = Array.from(map.values())
    dirty.add('stocks')
  }
}

/**
 * 迁移：商品归属店铺
 * 老版本（v3.6 之前）只有一套全局商品库，商品没有 storeId。
 * 这里统一归到「当前店铺」，否则新逻辑会把商品算成"哪家店都没有"，
 * 界面上商品列表直接空掉。新建商品在 saveProduct 里已写好 storeId。
 */
/** 迁移：分类归属店铺（老数据没有 storeIds，统一归当前店铺） */
function assignCategoryStores () {
  const st = activeStore.value || state.collections.stores[0]
  if (!st) return
  let changed = false
  state.collections.categories.forEach(c => {
    if (!c.storeIds || !c.storeIds.length) { c.storeIds = [st.id]; changed = true }
  })
  if (changed) dirty.add('categories')
}

/** 每家店认领自己商品用到的分类：避免老数据/导入数据里商品有分类、分类栏里却没有 */
function ensureStoreCategories () {
  let changed = false
  state.collections.stores.forEach(st => {
    const used = new Set(
      state.collections.products
        .filter(p => p.storeId === st.id && p.cat)
        .map(p => p.cat)
    )
    if (!used.size) return
    state.collections.categories.forEach(c => {
      if (!used.has(c.id)) return
      if (!c.storeIds) c.storeIds = []
      if (!c.storeIds.includes(st.id)) { c.storeIds.push(st.id); changed = true }
    })
  })
  if (changed) dirty.add('categories')
}

/**
 * 【归属】-仓库归属迁移：老数据没有 ownerId，按"本机用户"补上。
 *   以后导入别人家的店铺包时，靠 ownerId 区分「我的仓库」和「他的仓库」，
 *   名字一样 id 撞了也不会互相覆盖（见 importStorePack 里的 remap 逻辑）。
 */
function assignWarehouseOwners () {
  let changed = false
  state.collections.warehouses.forEach(w => {
    if (!w.ownerId) { w.ownerId = state.meta.deviceId || 'local'; changed = true }
    /* 【归属】-originId 是仓库的"永久身份证"：
       导入时如果 id 撞了会被换新 id，但 originId 不变，导回原设备就能认回同一个仓，
       不会再因为 id 不同而多长出一个同名仓、多挂一次。
       eg: A 的主仓 w1 → B 导入时换成 w-new，但 originId 仍是 A:w1 → 导回 A 认回 w1 */
    if (!w.originId) { w.originId = (w.ownerId || 'local') + ':' + w.id; changed = true }
  })
  /* 【挂载去重】-老数据可能已经把同一个仓的两个 id 都挂上了（导入换 id 留下的）。
     同一 originId 只保留第一次挂载，避免库存被两个同名仓算两遍。
     仓库记录本身不删（可能还有库存行），只是不再重复挂到同一家店。 */
  const all = state.collections.warehouses
  state.collections.stores.forEach(st => {
    const seen = new Set()
    const next = []
    ;(st.warehouseIds || []).forEach(id => {
      const w = all.find(x => x.id === id)
      if (!w) { changed = true; return }
      const o = originOf(w, state.meta.deviceId || 'local')
      if (seen.has(o)) { changed = true; return }
      seen.add(o)
      next.push(id)
    })
    if (next.length !== (st.warehouseIds || []).length) {
      st.warehouseIds = next
      st.updatedAt = Date.now()
      changed = true
      dirty.add('stores')
    }
  })
  if (changed) dirty.add('warehouses')
}

/** 仓库永久身份：老数据没有 originId 时按「主人 + 原 id」补一个 */
function originOf (w, fallbackOwner) {
  if (!w) return ''
  return w.originId || ((w.ownerId || fallbackOwner || 'local') + ':' + w.id)
}

/**
 * 【体积】-库存流水只留最近 90 天（再老的对合并没意义，还会把数据包撑大）
 *   行数上限 4000 条兜底，防止有人一天点几百次盘点。
 */
/**
 * 【追溯】-库存流水：不再按"90 天 / 4000 条"砍
 * 合并时要靠流水把两边的库存变动叠加算准（A 加货、B 卖货），砍掉旧流水就等于
 * 让那段历史消失，重算出来的库存和营业额会对不上。这里只做无损整理：
 * 去掉 delta=0 的行、按 id 去重，其余全部保留。
 */
function pruneStockOps () {
  const ops = state.collections.stockOps || []
  const seen = new Set()
  const next = []
  let changed = false
  const me = state.meta.deviceId || 'local'
  for (const o of ops) {
    if (!o || !o.id) { changed = true; continue }
    if (!Number(o.delta)) { changed = true; continue }
    if (seen.has(o.id)) { changed = true; continue }
    seen.add(o.id)
    /* 【同步】-每条流水也要有永久身份：仓库 id 被换新后，流水 id 可能跟着换，
       但 originId 不变，导回原设备/重复导入时才能认出"这是同一条变动"而不是再加一次。 */
    if (!o.originId) { o.originId = (o.deviceId || me) + ':' + o.id; changed = true }
    next.push(o)
  }
  if (changed || next.length !== ops.length) {
    state.collections.stockOps = next
    dirty.add('stockOps')
  }
}

/**
 * 【金额计算】-订单成本快照兜底：
 *   老订单（v3.6 之前）或别人设备导进来的订单，行里可能没有 cost/other 字段，
 *   统计时成本按 0 算 → 毛利虚高；更糟的是拿"商品当前成本"去乘数量时口径不一致。
 *   这里在启动/导入后统一补一次快照，让代理端和店主端算出来的毛利完全一致（只是代理不显示）。
 *   eg: 一行 2 份、缺 cost → 补成商品成本 9.2 + 其他 0.3 → 成本 19 元
 */
function backfillOrderCosts () {
  let changed = 0
  ;(state.collections.orders || []).forEach(o => {
    (o.items || []).forEach(l => {
      if (l.cost !== undefined && l.other !== undefined) return
      const p = state.collections.products.find(x => x.id === l.productId)
      if (!p) return
      markRow('orders', o)
      if (l.cost === undefined) l.cost = p.cost || 0
      if (l.other === undefined) l.other = p.other || 0
      changed++
    })
  })
  if (changed) {
    state.collections.orders.forEach(o => { o.updatedAt = o.updatedAt || Date.now() })
    dirty.add('orders')
  }
}

/**
 * 迁移：代理归属店铺
 * 老版本的代理只有名字和 code，没有 parentStoreId（那时代理还是全局的）。
 * 现在统计/代理管理都按店铺取，缺这个字段会让老代理在两家店里都"不存在"，
 * 于是界面看起来像没生效。这里按"它的单记在哪家店"倒推，实在推不出来再归到当前店。
 * eg: 小刘代卖点卖过 s1 的单，但字段是空的 → 补成 parentStoreId = s1
 */
function assignAgentStores () {
  const c = state.collections
  const st = activeStore.value || c.stores[0]
  if (!c.agents.length) return
  let changed = false
  c.agents.forEach(a => {
    if (a.parentStoreId) return
    const o = (c.orders || []).find(x => x.agentId === a.id && x.storeId)
    const storeId = (o && o.storeId) || (st ? st.id : '')
    if (storeId) { a.parentStoreId = storeId; changed = true }
  })
  if (changed) { dirty.add('agents'); c.agents.forEach(a => { a.updatedAt = a.updatedAt || Date.now() }) }
}

function assignProductStores () {
  const st = activeStore.value || state.collections.stores[0]
  if (!st) return
  let changed = false
  state.collections.products.forEach(p => {
    /* 寄存在仓库里的商品（原店铺删了、货还在仓）不认领，否则下一个打开的店会把它当成自己的货 */
    if (!p.storeId && !p.parked) { p.storeId = st.id; changed = true }
  })
  if (changed) dirty.add('products')
}

/**
 * 代理引导包：{ seed, agent:{id,name}, appUrl, generatedAt }
 * 合并进来后把角色切成 agent，并把当前店铺指到代理的上级店铺。
 */
async function consumeBootPackage (boot) {
  const merged = mergeAll(
    { collections: state.collections, settings: state.settings, meta: state.meta },
    boot.seed,
    { fromRole: 'owner' }
  )
  state.collections = merged.collections
  state.settings = { ...state.settings, ...(boot.seed.settings || {}) }
  /* 老版引导包进来时也要把「本机身份」切成代理，否则界面仍是店主 */
  const bootAgentId = boot.agent && boot.agent.id ? boot.agent.id : state.meta.agentId
  applyIdentity(bootAgentId)
  if (bootAgentId) writeLocalIdentity(bootAgentId)
  state.meta.activeStoreId = (boot.seed.meta && boot.seed.meta.activeStoreId) || state.meta.activeStoreId
  COLLECTIONS.forEach(n => dirty.add(n))
  dirty.add('settings'); dirty.add('meta')
  flushAllShardsOnce()
  await flush()
}

/**
 * 清空数据（「我的」页两个按钮用）
 * - indexeddb：清掉 docs 里的全部键（不 deleteDatabase，避免被别的标签页占住卡死）
 * - localstorage：删掉 stall3: 前缀的所有键（含驱动偏好与本机身份）
 * 清完由界面负责 location.reload()。
 */
/** 删掉某个库；被别的标签页占着时 onblocked 也要收口，否则 Promise 永久挂着 */
function deleteDB (name) {
  return new Promise(resolve => {
    try {
      const req = indexedDB.deleteDatabase(name)
      req.onsuccess = () => resolve(true)
      req.onerror = () => resolve(false)
      req.onblocked = () => resolve(false)
    } catch (e) { resolve(false) }
  })
}

/**
 * 清空本机 IndexedDB
 * 【清理范围】-不只当前库：本程序按「配置档」分库（stall3_<profileId>），
 *   只清当前库会留下一堆旧配置档的库在磁盘上，所以顺手把 stall3 开头的库全删掉。
 *   eg: 本机有 stall3 / stall3_p-a1 / stall3_p-b2 三个库 → 清完只剩页面重开后新建的那一个
 */
async function wipeIndexedDBAll () {
  /* 先把当前连接关掉：页面自己占着库，deleteDatabase 就会卡在 blocked，
     表现成"点了没反应 / 提示还有别的标签页占着" */
  try { await storage.close() } catch (e) { /* 非 IndexedDB 适配器没有 close，忽略 */ }
  /* 【分片】-各店分片也占着连接，不关掉的话 deleteDatabase 会 blocked，库删不干净 */
  try { await closeAllShards() } catch (e) {}
  if (window.indexedDB && indexedDB.databases) {
    try {
      const names = (await indexedDB.databases()).map(d => d.name).filter(Boolean)
      const targets = names.filter(n => n === 'stall3' || n.indexOf('stall3') === 0)
      if (targets.length) {
        const results = await Promise.all(targets.map(n => deleteDB(n)))
        return results.some(Boolean) || targets.length === 0
      }
    } catch (e) { /* 不支持 databases() 就退回逐库 clear */ }
  }
  return wipeIndexedDB()
}

function wipeIndexedDB () {
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs')
      }
      req.onsuccess = () => {
        const db = req.result
        try {
          const tx = db.transaction('docs', 'readwrite')
          tx.objectStore('docs').clear()
          tx.oncomplete = () => { db.close(); resolve(true) }
          tx.onerror = () => { db.close(); resolve(false) }
          tx.onabort = () => { db.close(); resolve(false) }
        } catch (e) { db.close(); resolve(false) }
      }
      req.onerror = () => resolve(false)
      req.onblocked = () => resolve(false)
    } catch (e) { resolve(false) }
  })
}

function wipeLocalStorage () {
  try {
    const keys = []
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i)
      if (k && k.indexOf('stall3:') === 0) keys.push(k)
    }
    keys.forEach(k => window.localStorage.removeItem(k))
    return true
  } catch (e) { return false }
}

/**
 * 清空本机数据
 * @param {'indexeddb'|'localstorage'|'all'} kind
 *   all = 两样一起清（IndexedDB 里的账本 + localStorage 里的 stall3: 键，含当前身份记忆）
 *   eg: 点了「清空全部」→ 库和本地键都没了，重开后是一台全新的机器，回到初始示例账本
 */
export async function clearStoreData (kind) {
  let ok = true
  if (kind === 'all') {
    const dbOk = await wipeIndexedDBAll()
    /* localStorage 失败不算整体失败：它多半只是存了身份记忆，库清掉才是主要目标 */
    wipeLocalStorage()
    ok = dbOk
  } else {
    ok = kind === 'localstorage' ? wipeLocalStorage() : await wipeIndexedDBAll()
  }
  if (!ok) { tip('清空失败：可能还有别的标签页占着这个库'); return false }
  /* 内存里也清掉，避免 reload 前的几百毫秒还显示旧账 */
  if (kind !== 'localstorage') {
    state.collections = emptyCollections()
    state.settings = defaultSettings()
    state.meta = defaultMeta()
  }
  return true
}

/** 集合里是否已经有货（代理开机时不能靠示例数据撑场面） */
function isEmptySnapshot (stateObj) {
  return !stateObj.collections.products || stateObj.collections.products.length === 0
}

/* ---------------- 设置 ---------------- */

/** 当前设备能不能改这家店的「经营规则」（最低折扣 / 收款码 / 对账方式）。
 *  规则归这家店的店主：写在这家店的店铺记录上，不是云群组的组策略。
 *  共享店铺者（共管）也是这家店的经营者，同样能改；代理永远只读。 */
export function canEditStoreRules (storeId) {
  if (isAgent.value) return false
  const sid = storeId || (activeStore.value && activeStore.value.id)
  if (!sid) return false
  const st = state.collections.stores.find(s => s.id === sid)
  if (!st) return false
  if (st.asAgent) return false
  /* mine 缺省（老数据）= 自己的店；coManaged=店主交给我共管的店。两种都是「店主这一侧」 */
  return st.mine !== false || !!st.coManaged
}

/** 兼容旧名字：业务代码里还留着 canEditGroupRules 的调用点 */
export const canEditGroupRules = canEditStoreRules

/** 本机现在是不是这家店的店主（默认收款码这类「店主基准」的值只由店主写） */
export function isStoreOwnerDevice (storeId) {
  const sid = storeId || (activeStore.value && activeStore.value.id)
  if (!sid) return false
  const st = state.collections.stores.find(s => s.id === sid)
  return !!(st && st.mine !== false && !st.asAgent)
}

/** 把主文件里的经营规则应用到本机店铺记录。
 *  店主和共享店铺者都能发布，所以不再看「谁写的」，只按更新时间取最新一份：
 *  别人的规则比本机新就跟随，本机刚改过就保留本机。 */
export function applyTempGroupPolicy (main, storeId) {
  const b = main && main.policy && main.policy.business
  if (!b) return false
  const st = state.collections.stores.find(s => s.id === storeId)
  if (!st) return false
  /* 本机规则比这份新 → 说明本机刚改过，别被旧主文件盖回去 */
  const updatedAt = Number(b.updatedAt) || 0
  if (updatedAt && updatedAt <= Number(st.groupPolicyUpdatedAt || 0)) return false
  let changed = false
  const min = Number(b.minDiscount)
  if (min >= 1 && Number(st.minDiscount) !== min) { st.minDiscount = min; changed = true }
  for (const key of ['wechatQR', 'alipayQR']) {
    if (typeof b[key] === 'string' && String(st[key] || '') !== b[key]) { st[key] = b[key]; changed = true }
  }
  if (Array.isArray(b.syncModes)) {
    const next = [...new Set(b.syncModes.filter(m => SYNC_MODES.includes(m)))]
    if (next.length) {
      const prev = syncModesOf(st)
      if (next.length !== prev.length || next.some(m => !prev.includes(m))) {
        st.syncModes = next
        st.syncMode = next.includes('auto') ? 'auto' : 'manual'
        changed = true
      }
    }
  }
  if (Number(st.groupPolicyUpdatedAt || 0) !== updatedAt) { st.groupPolicyUpdatedAt = updatedAt; changed = true }
  if (changed) {
    st.groupPolicySyncedAt = Date.now()
    st.updatedAt = Date.now()
    touch('stores')
  }
  return changed
}

export function setSetting (key, value) {
  /* 【权限】最低折扣是这家店的经营规则：代理不能改；店主和共享店铺者都能改 */
  if (key === 'minDiscount' && !canEditStoreRules()) {
    tip(isAgent.value ? '代理只能按店主定的最低折扣卖，不能改这个设置' : '这家店不是你在经营，折扣只能由店主或共享店铺者设置', 'error')
    return false
  }
  const activeBefore = activeStore.value
  /* 共享店铺者改的是「这家店」的规则，不该顺手改掉本机的默认折扣（那是自己店的基准） */
  if (key === 'minDiscount' && activeBefore && activeBefore.mine === false) {
    activeBefore.minDiscount = Number(value) || 8
    activeBefore.groupPolicyUpdatedAt = Date.now()
    activeBefore.updatedAt = Date.now()
    touch('stores')
    refreshTempMainFile(activeBefore.id).catch(() => {})
    return true
  }
  state.settings[key] = value
  state.settings.updatedAt = Date.now()
  touch('settings')
  /* 扫码两个入口改动后立刻同步底层识别能力，不用刷新页面 */
  if (key === 'scanSell' || key === 'scanFind') syncScanAbility()
  /* 【规则归属】-最低折扣不是「这台设备怎么显示」，而是这家店经营规则：
     写进当前店铺记录，店铺包 / 云群组主文件把 minDiscount 带给别的设备。 */
  if (key === 'minDiscount' && !isAgent.value) {
    const st = activeStore.value
    if (st) {
      st.minDiscount = Number(value) || 8
      st.groupPolicyUpdatedAt = Date.now()
      st.updatedAt = Date.now()
      touch('stores')
      /* 已经接入云群组的店：立刻刷新主文件，别的设备下一轮对账就能看到新折扣 */
      refreshTempMainFile(st.id).catch(() => {})
    }
  }
  /* 「我的默认收款码」是店主基准：只有店主本人的设备写这个默认值 */
  if ((key === 'wechatQR' || key === 'alipayQR') && !isAgent.value) {
    const st = activeStore.value
    if (st && st.mine && canEditStoreRules(st.id)) {
      st.groupPolicyUpdatedAt = Date.now()
      st.updatedAt = Date.now()
      touch('stores')
      refreshTempMainFile(st.id).catch(() => {})
    }
  }
  return true
}

/* ---------------- 日志 ---------------- */

/**
 * 【归属】-操作日志：一条日志必须能回答「谁 / 在哪个店 / 哪个仓 / 干了什么」。
 *   只写一句话的话，数据合并后看到别人的日志根本无从判断，回溯也没法用。
 *   字段：storeId（哪家店）、warehouseId（涉及哪个仓，没有就空）、
 *        operatorId / operatorName / operatorRole（店主还是哪个代卖点）、deviceId（哪台设备）、refId（关联订单/商品）
 *   eg: 小刘代卖点在「我的小摊」结算 ¥30 → storeId=s1、operatorName=小刘代卖点、operatorRole=agent、refId=o2
 * @param {string} type 日志类型（settle/stock/product/store/agent/split/sync/import/system…）
 * @param {string} text 一句话说明
 * @param {object} [extra] 可选覆盖：storeId / warehouseId / operatorId / operatorName / operatorRole / deviceId / refId
 */
/** 当前是谁在操作（店主 / 哪个代理），日志和库存流水共用同一套口径 */
function currentActor () {
  const agentId = isAgent.value ? state.meta.agentId : ''
  const rec = agentId ? state.collections.agents.find(a => a.id === agentId) : null
  return {
    operatorId: agentId,
    /* 操作人写「人」，不写店名：以前这里用了 shopName，日志会变成「操作人：我的小摊」 */
    operatorName: rec ? (rec.name || rec.code || '代理') : (state.settings.ownerName || '店主'),
    operatorRole: agentId ? 'agent' : 'owner'
  }
}

export function addLog (type, text, extra) {
  const e = extra || {}
  const agentId = isAgent.value ? state.meta.agentId : ''
  const agentRec = agentId ? state.collections.agents.find(a => a.id === agentId) : null
  const rec = {
    id: newId('l'),
    at: Date.now(),
    type,
    text,
    storeId: e.storeId !== undefined ? e.storeId : (activeStore.value ? activeStore.value.id : ''),
    warehouseId: e.warehouseId || '',
    refId: e.refId || '',
    /* 【追溯】-仓库类日志把产生它的流水 id 留下来（只存 id，不复制流水内容，
       点进日志能直接定位到那条增减记录；没这个就只能落到仓库页干瞪眼） */
    opIds: Array.isArray(e.opIds) ? e.opIds.filter(Boolean).slice(0, 120) : [],
    batchId: e.batchId || '',
    note: e.note || '',
    deviceId: e.deviceId || (state.meta.deviceId || ''),
    operatorId: e.operatorId !== undefined ? e.operatorId : agentId,
    operatorName: e.operatorName || (agentRec ? (agentRec.name || agentRec.code || '代理') : (state.settings.shopName || '店主')),
    operatorRole: e.operatorRole || (agentId ? 'agent' : 'owner'),
    updatedAt: Date.now()
  }
  /* 【追溯】-日志全量保留：数据是靠 .json 在人和设备之间流转的，
     别人拿到这份包要能完整回溯"谁在哪家店、哪个仓、动了什么"。
     120 条那种截断会让合并后的时间线缺段，所以这里只追加、不截断。
     体积由按行存储兜住（每条日志一行，追加写入）。 */
  state.collections.logs.unshift(rec)
  touch('logs')
}

/* ---------------- 商品 ---------------- */

export function saveProduct (payload, id) {
  if (!allow('product:write')) { tip('代理模式不能改商品'); return false }
  const name = String(payload.name || '').trim()
  if (!name) { tip('商品名称不能空'); return false }
  if (name.length > 20) { tip('商品名称最多 20 个字'); return false }
  /* 【业务规则】-售价允许为 0（赠品/搭头），只有负数和不填才算错，和编辑器里的校验保持一致 */
  const price = Number(payload.price)
  if (!Number.isFinite(price) || price < 0) { tip('售价不能是负数，免费商品填 0'); return false }
  const desc = String(payload.desc || '').trim().slice(0, 200)

  let p = id ? productById(id) : null
  if (!p) {
    p = {
      id: newId('p'), name: '', price: 0, cost: 0, other: 0, unit: '件', step: 1, cat: '', barcode: '', traceCode: '', motif: 'tape',
      img: '', splitFrom: '', splitPer: 0, lowStock: 5,
      /* 新建商品落在当前店铺的商品库；之后切店不会跟着跑 */
      storeId: activeStore.value ? activeStore.value.id : '',
      createdAt: Date.now(), updatedAt: Date.now()
    }
    state.collections.products.push(p)
  }
  Object.assign(p, {
    name,
    price: r2(payload.price),
    cost: r2(payload.cost || 0),
    other: r2(payload.other || 0),
    unit: payload.unit || '件',
    step: Number(payload.step) > 0 ? Number(payload.step) : 1,
    cat: payload.cat || '',
    barcode: payload.barcode || '',
    /* 追溯码：批次/来源编号，摊主自己看得懂就行，别处平台也能对上这款货的来历 */
    traceCode: payload.traceCode || '',
    motif: payload.motif || 'tape',
    img: payload.img || p.img || '',
    splitFrom: payload.splitFrom || '',
    splitPer: payload.splitFrom ? Math.max(2, Number(payload.splitPer) || 2) : 0,
    desc,
    /* 低库存阈值：每个商品自己的预警线，库存 ≤ 这个值就提示补货 */
    lowStock: Number.isFinite(Number(payload.lowStock)) ? Math.max(0, Number(payload.lowStock)) : 5,
    updatedAt: Date.now()
  })
  markRow('products', p)
  touch('products')
  addLog('product', (id ? '修改商品：' : '新增商品：') + name + '（' + money(p.price) + '/' + p.unit + '）')
  /* 返回商品 id：新增时调用方要拿它建首笔库存行 */
  return p.id
}

export function deleteProduct (id) {
  if (!allow('product:write')) { tip('代理模式不能删商品'); return false }
  const p = productById(id)
  if (!p) return false
  state.collections.products = state.collections.products.filter(x => x.id !== id)
  state.collections.stocks = state.collections.stocks.filter(s => s.productId !== id)
  touch('products', 'stocks')
  addLog('product', '删除商品：' + p.name)
  return true
}

/* ---------------- 仓库 / 库存 ---------------- */

export function saveWarehouse (payload, id) {
  if (!allow('warehouse:write')) { tip('代理模式不能管仓库'); return false }
  /* 【归属】-仓库：仓库属于"建它的那个用户"（ownerId = 本机用户 id）。
     别人家的仓库哪怕名字一样也不该被我的仓库覆盖，导入时按 ownerId 分辨（见 importStorePack）。 */
  if (activeStore.value && activeStore.value.asAgent) { tip('这是别人的店，你只是代卖，不能在这里建仓 / 挂仓', 'error'); return false }
  const name = String(payload.name || '').trim()
  if (!name) { tip('仓库名不能空'); return false }
  let w = state.collections.warehouses.find(x => x.id === id)
  if (!w) {
    const id = newId('w')
    const ownerId = state.meta.deviceId || 'local'
    w = { id, name, note: '', ownerId, originId: ownerId + ':' + id, createdAt: Date.now(), updatedAt: Date.now() }
    state.collections.warehouses.push(w)
    /* 仓库归属：默认挂到当前店铺 */
    const st = activeStore.value
    if (st && !st.warehouseIds.includes(w.id)) { st.warehouseIds = [...(st.warehouseIds || []), w.id]; st.updatedAt = Date.now(); touch('stores') }
  }
  w.name = name
  w.note = payload.note || ''
  w.updatedAt = Date.now()
  touch('warehouses')
  addLog('warehouse', (id ? '修改仓库：' : '新增仓库：') + name)
  return true
}

/**
 * 删除仓库：只有仓库所有者能删，且必须没有任何店铺挂着它。
 * 【归属】-仓库归属看 ownerId（建它的人）；别人的仓库在本机看得到也删不掉。
 * 【规则】-为什么要求"没被任何店挂载"：挂着就说明有店在靠它供货，
 *   直接删会把这些店的补货来源抽走，店里就永远补不上货了。先「挂到本店 → 取消挂载」再删。
 */
export async function deleteWarehouse (whId) {
  if (!allow('warehouse:write')) { tip('代理不能删仓库'); return false }
  const c = state.collections
  const w = c.warehouses.find(x => x.id === whId)
  if (!w) { tip('找不到这个仓库'); return false }
  const me = state.meta.deviceId || 'local'
  if ((w.ownerId || me) !== me) { tip('这个仓库属于别人，只能看不能删', 'error'); return false }
  const mountedBy = c.stores.filter(s => (s.warehouseIds || []).includes(whId))
  if (mountedBy.length) {
    tip('还有 ' + mountedBy.map(s => s.name).join('、') + ' 挂着这个仓库，先取消挂载再删', 'error')
    return false
  }
  const rows = c.stocks.filter(s => s.locType === 'warehouse' && s.locId === whId && r2(s.qty) !== 0)
  c.stocks = c.stocks.filter(s => !(s.locType === 'warehouse' && s.locId === whId))
  c.warehouses = c.warehouses.filter(x => x.id !== whId)
  touch('warehouses', 'stocks')
  addLog('warehouse', '删除仓库「' + w.name + '」' + (rows.length ? '（清掉 ' + rows.length + ' 条库存行）' : ''), { warehouseId: whId })
  return true
}

/** 一个仓库被哪些店铺挂着 —— 仓库明细里要写清「谁在用它」 */
export function storesUsingWarehouse (whId) {
  return state.collections.stores.filter(s => (s.warehouseIds || []).includes(whId))
}

/** 仓库归属文案：我建的 / 别人的（导入别人的店铺包带进来的仓） */
export function warehouseOwnerText (w) {
  const me = state.meta.deviceId || 'local'
  return (w.ownerId || me) === me ? '我建的' : '别人建的（' + (w.ownerName || '其他设备') + '）'
}

/** 盘点/改库存（owner only）：qty 允许 0，不允许负数以外的乱值 */
/** 这个位置是不是「本店 + 本店挂载的仓库」里的一个 —— 越界就拒绝写 */
function locInScope (locType, locId) {
  const st = activeStore.value
  if (!st) return false
  if (locType === 'store') return locId === st.id
  if (locType === 'warehouse') return storeWarehouseIds.value.includes(locId)
  return false
}

/**
 * 记一条库存变动流水（合并库存时靠它把两边的变动叠加，而不是只看 updatedAt）
 * 【同步规则】-库存：库存行 qty 只是"当前快照"，真正的事实是「起点 + 之后发生的所有变动」。
 *   eg: 同步时两边都是 10 件；A 入库 +5（流水一条 +5），B 卖了 2 件（流水一条 −2）；
 *       导回后 10 + 5 − 2 = 13 件，而不是"谁的 updatedAt 新就用谁"（那会变成 15 或 8）
 */
function pushStockOp (productId, locType, locId, delta, reason = '', refId = '', batchId = '') {
  const d = r2(delta)
  if (!d) return ''
  /* 【追溯】-谁动的：库存流水本身就是追溯依据（合并靠 delta 相加），
     所以操作人直接记在流水上，而不是只写在日志文字里 —— 这样日志可以只留一句摘要，
     点开流水就能看到"谁、在哪、动了多少、因为哪一单"。 */
  const actor = currentActor()
  const id = newId('so')
  const rec = {
    id, originId: (state.meta.deviceId || 'local') + ':' + id,
    productId, locType, locId, delta: d,
    reason, refId, batchId, at: Date.now(), updatedAt: Date.now(),
    operatorId: actor.operatorId, operatorName: actor.operatorName, operatorRole: actor.operatorRole,
    deviceId: state.meta.deviceId || 'local',
    storeId: activeStore.value ? activeStore.value.id : ''
  }
  state.collections.stockOps.push(rec)
  /* 【同步】-库存快照的时间必须和这条流水对齐：
     以前先 setQty（updatedAt=t1）再 pushStockOp（at=t2，晚几毫秒），
     合并时会把"快照已经算过"的这笔又加一次（卖 1 件变卖 2 件）。
     这里把库存行的 updatedAt 拉到流水时间，并记下 lastOpId，快照和流水就不会错位。 */
  const row = state.collections.stocks.find(x =>
    x.productId === productId && x.locType === locType && x.locId === locId
  )
  if (row) { row.updatedAt = rec.at; row.lastOpId = rec.id }
  touch('stockOps', 'stocks')
  return rec.id
}

export function setStock (productId, locType, locId, qty, opts = {}) {
  if (!allow('stock:write')) { tip('代理模式不能改库存'); return false }
  if (!locInScope(locType, locId)) { tip(locType === 'warehouse' ? '这个仓库没挂到当前店铺，先去仓库页挂上' : '只能改当前店铺的库存', 'error'); return false }
  const p = productById(productId)
  const before = qtyAt(state.collections.stocks, productId, locType, locId)
  setQty(state.collections.stocks, productId, locType, locId, r2(qty))
  /* 【口径】-盘点/改库存是"以本次数量为准"，流水里记的是差值，合并时才能算对；
     入库是另一码事（累加），必须把原因分开，否则仓库流水里入库也会显示成盘点。 */
  const opReason = opts.reason || 'count'
  const opId = pushStockOp(productId, locType, locId, r2(qty) - before, opReason, '', opts.batchId || '')
  touch('stocks')
  /* 【批量】-批量作业每款都会调一次 setStock，如果这里每款写一条日志，
     操作日志会被几十条明细淹没；opts.silent=true 时只写库存流水，由批处理统一写一条汇总日志。 */
  if (!opts.silent) {
    addLog('stock', (opReason === 'in' ? '入库' : '盘点') + '：' + (p ? p.name : productId) + ' → ' + r2(qty) + (p ? p.unit : ''),
      { warehouseId: locType === 'warehouse' ? locId : '', refId: productId, opIds: [opId] })
  }
  return true
}

/**
 * 仓库表格导入：一次写多款库存，只留一条汇总日志。
 * mode='count' → 盘点导入（表里的数量直接覆盖）
 * mode='add'   → 入库导入（表里的数量加到现有库存上）
 * rows: [{ productId, qty }]，同一商品多行由调用方先合并。
 */
export function importWarehouseStock (whId, rows, mode = 'add') {
  if (!allow('stock:write')) { tip('当前身份不能改库存'); return null }
  const wh = state.collections.warehouses.find(w => w.id === whId)
  if (!wh) { tip('仓库不存在', 'error'); return null }
  const me = state.meta.deviceId || 'local'
  const mine = !wh.ownerId || wh.ownerId === me
  const mounted = !!(activeStore.value && (activeStore.value.warehouseIds || []).includes(whId))
  /* 【范围】只能写自己的仓，或本店挂着的供货仓；别家没挂过来的仓不能动 */
  if (!mine && !mounted) { tip('只能导入自己的仓库，或本店已挂载的供货仓', 'error'); return null }
  const list = (rows || []).filter(r => r && r.productId && Number.isFinite(Number(r.qty)) && Number(r.qty) >= 0)
  if (!list.length) { tip('没有可导入的行'); return null }
  const overwrite = mode === 'count'
  const batchId = 'b-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6)
  const opStart = state.collections.stockOps.length
  let ok = 0
  const changed = []
  list.forEach(r => {
    const p = productById(r.productId)
    const before = qtyAt(state.collections.stocks, r.productId, 'warehouse', whId)
    const next = overwrite ? r2(Number(r.qty)) : r2(before + Number(r.qty))
    setQty(state.collections.stocks, r.productId, 'warehouse', whId, next)
    const opId = pushStockOp(r.productId, 'warehouse', whId, next - before,
      overwrite ? 'count' : 'import-in', '', batchId)
    if (opId) ok++
    if (p) changed.push(p.name + (overwrite ? ' → ' : ' +') + r2(Number(r.qty)) + (p.unit || ''))
  })
  touch('stocks')
  const opIds = state.collections.stockOps.slice(opStart).map(o => o.id)
  /* 批量导入也只留统计摘要，商品清单在流水/详情里看，日志不逐个抄名字 */
  addLog('stock', '表格导入' + (overwrite ? '盘点' : '入库') + '「' + wh.name + '」' + changed.length + ' 款',
    { warehouseId: whId, opIds, batchId })
  return { ok: changed.length, skipped: list.length - changed.length }
}

/**
 * 【库存】-店铺 → 仓库：没卖完的货退回仓库
 * 和 transferToStore 完全对称：店里不够就整笔拒绝，不会半路少货；
 * 仓必须已经挂到当前店铺，否则不允许把货塞进一个本店没用到的仓。
 */
export function transferToWarehouse (productId, whId, qty, opts = {}) {
  if (!allow('warehouse:write')) { tip('代理模式不能调拨'); return false }
  const store = activeStore.value
  if (!store) return false
  if (!storeWarehouseIds.value.includes(whId)) { tip('这个仓库没挂到当前店铺，调不了货', 'error'); return false }
  const res = transferStock(state.collections.stocks, productId,
    { type: 'store', id: store.id },
    { type: 'warehouse', id: whId },
    qty)
  if (!res.ok) { tip('店里不够：' + res.msg); return false }
  touch('stocks')
  const p = productById(productId)
  const opOut = pushStockOp(productId, 'store', store.id, -r2(qty), 'transfer-out', '', opts.batchId || '')
  const opIn = pushStockOp(productId, 'warehouse', whId, r2(qty), 'transfer-in', '', opts.batchId || '')
  if (!opts.silent) {
    addLog('stock', '退回：「' + store.name + '」→「'
      + ((state.collections.warehouses.find(w => w.id === whId) || {}).name || '仓库') + '」'
      + (p ? p.name : '') + ' ' + r2(qty) + (p ? p.unit : ''),
      { warehouseId: whId, refId: productId, opIds: [opOut, opIn] })
  }
  return true
}

export function transferToStore (productId, whId, qty, opts = {}) {
  if (!allow('warehouse:write')) { tip('代理模式不能调拨'); return false }
  const store = activeStore.value
  if (!store) return false
  if (!storeWarehouseIds.value.includes(whId)) { tip('这个仓库没挂到当前店铺，调不了货', 'error'); return false }
  const res = transferStock(state.collections.stocks, productId,
    { type: 'warehouse', id: whId },
    { type: 'store', id: store.id },
    qty)
  if (!res.ok) { tip(res.msg); return false }
  touch('stocks')
  const p = productById(productId)
  const opOut = pushStockOp(productId, 'warehouse', whId, -r2(qty), 'transfer-out', '', opts.batchId || '')
  const opIn = pushStockOp(productId, 'store', store.id, r2(qty), 'transfer-in', '', opts.batchId || '')
  /* 日志只留摘要 + 指回流水（opIds），商品名/数量/仓库都在流水里，别两处各抄一份 */
  if (!opts.silent) {
    addLog('stock', '调拨：「' + (state.collections.warehouses.find(w => w.id === whId) || {}).name + '」→「' + store.name + '」'
      + (p ? p.name : '') + ' +' + r2(qty) + (p ? p.unit : ''),
      { warehouseId: whId, refId: productId, opIds: [opOut, opIn] })
  }
  return true
}

/**
 * 挂载仓库后：把这个仓库里商品用到的分类，自动加到当前店铺的分类栏
 * 【逻辑】新店要用公用仓库的货 → 货所属的分类必须在本店可见，否则商品会显示「未分类」，
 *        也筛不出来。这里只追加 storeIds，不复制分类记录，避免同名分类满库乱飞。
 * 返回新加进来的分类个数，界面用来提示。
 */
export function shareWarehouseCategories (whId) {
  const st = activeStore.value
  if (!st) return 0
  const stocks = state.collections.stocks.filter(
    s => s.locType === 'warehouse' && s.locId === whId && r2(s.qty) > 0
  )
  const catIds = new Set()
  stocks.forEach(s => {
    const p = state.collections.products.find(x => x.id === s.productId)
    if (p && p.cat) catIds.add(p.cat)
  })
  let added = 0
  catIds.forEach(cid => {
    const c = state.collections.categories.find(x => x.id === cid)
    if (!c) return
    if (!c.storeIds) c.storeIds = []
    if (!c.storeIds.includes(st.id)) { c.storeIds.push(st.id); c.updatedAt = Date.now(); added++ }
  })
  if (added) touch('categories')
  return added
}

export function refillList () {
  const store = activeStore.value
  if (!store) return []
  const whIds = (store.warehouseIds || []).filter(id => state.collections.warehouses.some(w => w.id === id))
  return refillSuggestions(state.collections.stocks, state.collections.products, store.id, whIds)
}

/** 某位置（本店 or 本店挂载仓库）的库存概览：只列本店商品，别的店的货不串进来 */
export function overviewOf (locType, locId) {
  /* 【范围】-仓库看自己：仓库的口径是"这个仓库里到底压了多少钱"，
     所以按全库商品算 —— 包括别的店寄存在这里的货、已经没了店铺的商品。
     店铺口径则只看本店商品（+ 已挂载仓库里的共享款），避免别家店的货串进来。 */
  const list = locType === 'warehouse' ? state.collections.products : products.value
  return stockOverview(state.collections.stocks, list, locType, locId)
}

/* ---------------- 经营杂费 ---------------- */

/**
 * 保存一笔杂费（新增或改）。
 * 【口径】见 core/expenses.js：spread=总额平摊 / daily=每天固定 / once=一次性。
 * 金额只允许正数；时间窗 end 不能早于 start（早于就按同一天算）。
 */
export function saveExpense (form) {
  const store = activeStore.value
  if (!store) { tip('先选一家店铺'); return null }
  if (!allow('expense:write')) { tip('当前身份不能记杂费'); return null }
  const amount = r2(Number(form.amount) || 0)
  if (amount <= 0) { tip('金额要大于 0'); return null }
  const mode = ['spread', 'daily', 'once'].includes(form.mode) ? form.mode : 'once'
  const from = Number(form.from) || Date.now()
  const to = Math.max(from, Number(form.to) || from)
  const patch = {
    storeId: store.id,
    /* 【归属】-代理记的花费写上自己的身份，方便"只看自己的"和跨设备合并 */
    agentId: isAgent.value ? (state.meta.agentId || '') : '',
    kind: form.kind || 'other',
    name: String(form.name || '').slice(0, 40),
    amount,
    mode,
    from,
    to,
    at: mode === 'once' ? from : from,
    note: String(form.note || '').slice(0, 80),
    updatedAt: Date.now()
  }
  let row = form.id ? (state.collections.expenses || []).find(e => e.id === form.id) : null
  if (row) {
    /* 代理不能改店主或别的代理记的账，只能改自己的 */
    if (isAgent.value && row.agentId !== (state.meta.agentId || '')) { tip('只能改自己记的杂费'); return null }
    Object.assign(row, patch); row.id = form.id
  }
  else {
    /* 【记录人】-新记的这笔写上是谁记的：店主/代理/共享店主 + 设备 + 时间。
       合并别人的数据后，杂费列表能看出"这笔摊位费是谁报的"，编辑时也显示。 */
    patch.createdBy = {
      id: (authPack() || {}).id || state.meta.authUserId || '',
      name: (authPack() || {}).email || state.meta.authEmail || (isAgent.value ? (agentProfile.value && agentProfile.value.name) : '我') || '我',
      role: isAgent.value ? 'agent' : (store.mine === false && store.coManaged && !store.asAgent ? 'shared' : 'owner'),
      deviceId: state.meta.deviceId || '',
      at: Date.now()
    }
    row = { id: newId('ex'), ...patch }
    state.collections.expenses.push(row)
  }
  touch('expenses')
  addLog('expense', '杂费：' + (row.name || kindNameForLog(row.kind)) + ' ' + money(amount)
    + '（' + modeTextForLog(mode) + '）', { refId: row.id })
  flush()
  return row
}
function kindNameForLog (kind) {
  const m = { stall: '摊位费', freight: '运费', utility: '水电燃料', promo: '平台推广', material: '宣传物料', labor: '人工' }
  return m[kind] || '杂费'
}
function modeTextForLog (mode) {
  return mode === 'spread' ? '总额平摊' : mode === 'daily' ? '每天固定' : '一次性'
}
export function removeExpense (id) {
  if (!allow('expense:write')) { tip('当前身份不能删杂费'); return false }
  const list = state.collections.expenses || []
  const idx = list.findIndex(e => e.id === id)
  if (idx < 0) return false
  const row = list[idx]
  if (isAgent.value && row.agentId !== (state.meta.agentId || '')) { tip('只能删自己记的杂费'); return false }
  list.splice(idx, 1)
  touch('expenses')
  addLog('expense', '删掉杂费：' + (row.name || kindNameForLog(row.kind)) + ' ' + money(row.amount), {})
  flush()
  return true
}

/* ---------------- 结算 / 挂单 ---------------- */

/**
 * 开单：items 是 [{productId, qty}]，价格与成本从商品上取快照
 * 为什么要快照：以后改售价/成本，历史订单不能被改账。
 */
/**
 * 【追溯】-订单号带设备号：o-<设备 4 位>-<时间36>-<随机6>
 * 为什么：同一摊主可能手机、平板各开一单，光靠时间+随机撞号后无法判断是哪台机器记的账；
 * 带上设备号，合并多台设备的数据时一眼能看出这单出自谁手，也不容易重号。
 * eg: o-a7c2-4mf3k9-x8b2c1
 */
function newOrderId () {
  const tag = String(state.meta.deviceId || '').replace(/^dev-/, '').slice(0, 4) || 'local'
  return 'o-' + tag + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
}

export function checkout ({ items, received, note, remark, paymentMethod, discount, roundOff, holdId }) {
  if (!allow('sell')) { tip('当前角色不能开单'); return null }
  const store = activeStore.value
  if (!store || !items.length) { tip('先选商品'); return null }

  const lines = items.map(it => {
    const p = productById(it.productId)
    return {
      productId: it.productId,
      name: p ? p.name : '未知商品',
      price: r2(p ? p.price : 0),
      qty: r2(it.qty),
      unit: p ? p.unit : '件',
      cost: r2(p ? p.cost : 0),
      other: r2(p ? p.other : 0)
    }
  })
  /* 【金额计算】-原价合计：原价合计 = Σ(单价 × 数量)，折扣前
     eg: 柠檬茶 12 元 × 2 杯 + 烤肠 6 元 × 14 根 = 24 + 84 = 108 元 */
  const origTotal = r2(lines.reduce((s, l) => s + l.price * l.qty, 0))

  /* 【金额计算】-折扣后金额：折扣后金额 = 原价合计 × 折扣数 ÷ 10（discount 是「几折」）
     由界面按店主设置的 minDiscount 卡过下限，低于下限的点不出来
     eg: 原价 100 元、打 9 折 → 100 × 9 ÷ 10 = 90 元
     eg: 原价 37.8 元、打 8.5 折 → 37.8 × 8.5 ÷ 10 = 32.13 元
     ⚠ 折扣始终对应「原价」，和抹零叠加时也是先在原价上打折 */
  let afterDisc = (discount && discount > 0 && discount < 10) ? r2(origTotal * discount / 10) : origTotal

  /* 【金额计算】-抹零金额：抹零金额 = 折扣后金额 − 抹零后金额（差额就是让掉的零头）
     eg: 折扣后 37.80 元、抹零到 37 元 → 抹零金额 = 0.80 元
     ⚠ 抹零是主动降价，会影响销售额和毛利（和找零不一样） */
  const roundOffAmt = roundOff ? r2(Math.max(0, afterDisc - roundOff)) : 0

  /* 【金额计算】-应收（=销售额）：应收 = 抹零后金额（没抹零就是折扣后金额）
     eg: 原价 100、9 折 = 90、抹零到 90 → 应收 90 元
     eg: 原价 37.8、不打折、抹零到 37 → 应收 37 元 */
  const total = roundOff ? r2(roundOff) : afterDisc

  /* 【金额计算】-客户给的现金：现金单才需要记「顾客递过来的钱」，扫码单就是应收
     eg: 应收 378 元，顾客递 500 元 → cashTendered = 500
     eg: 微信收款 378 元 → cashTendered = 378（等于应收） */
  /* 空串 / 0 / 没填 都按「顾客给得刚好」处理：
     以前 received 传 0 会记成 cashTendered=0、实收看着像 0 元，播报也跟着念错。 */
  const paidIn = Number(received)
  const cashTendered = paymentMethod === 'cash'
    ? r2(paidIn > 0 ? paidIn : total)
    : total

  /* 【金额计算】-找零：找零 = 顾客给的钱 − 应收（不够就是 0，不找负钱）
     eg: 应收 378 元、顾客给 500 元 → 找零 = 500 − 378 = 122 元
     eg: 应收 378 元、顾客给 378 元 → 找零 = 0 元
     ⚠ 找零不进销售额也不进毛利：那 122 元本来就不是你的收入，只是过手的钱 */
  const change = paymentMethod === 'cash' ? r2(Math.max(0, cashTendered - total)) : 0
  const order = {
    id: newOrderId(),
    storeId: store.id,
    agentId: isAgent.value ? state.meta.agentId : '',
    at: Date.now(),
    items: lines,
    total,                              // 实收（折扣+抹零后）= 销售额
    origTotal,                          // 原价（折扣前）
    discount: discount || 0,             // 折扣数
    roundOff: roundOffAmt,              // 抹零金额
    paymentMethod: paymentMethod || 'other',
    /* 【金额计算】-实收：实收 = 应收 total（找零已经退给顾客，剩下就是实际留下的钱）
       eg: 应收 378、顾客给 500、找零 122 → 实收 = 378 元 */
    received: total,
    /* 顾客递过来的现金原值，只用于「账怎么对」，不参与收入计算 eg: 500 */
    cashTendered: paymentMethod === 'cash' ? cashTendered : 0,
    /* 找零金额，只用于核对，不参与收入计算 eg: 122 */
    change,
    note: note || '',
    /* 摊主手写的备注（结算面板可填），和系统写的 note（抹零标记）分开 */
    remark: (remark || '').slice(0, 120),
    updatedAt: Date.now()
  }
  state.collections.orders.push(order)
  appendOrderIndex(order)
  /* 从挂单恢复来的单：生成订单后把那张挂单收口（不删，带 closed 标记，跨设备才同步得过去） */
  if (holdId) closeHold(holdId, order.id)
  const shortages = deductForOrder(state.collections.stocks, lines, store.id)
  /* 卖出也记流水：卖给 A 或 B 谁都不重要，反正合并时按流水叠加 */
  lines.forEach(l => pushStockOp(l.productId, 'store', store.id, -r2(l.qty), 'sell', order.id))
  touch('orders', 'stocks', 'stockOps')

  const methodText = { wechat: '微信', alipay: '支付宝', cash: '现金', other: '其他' }[order.paymentMethod] || '其他'
  /* 【体积】-日志只做「订单映射」：不再把商品清单抄一遍（那是整单里最大的一段文本）。
     记金额、行数、支付方式，明细点日志就能跳到订单详情看。
     8 万条日志里，每条约省 60~200 字，包体积和合并耗时才降得下来。 */
  addLog('settle', '结算[' + methodText + '] ' + money(total) + ' · ' + lines.length + ' 行'
    + (discount ? ' · ' + discount + '折' : '')
    + (order.roundOff > 0 ? ' · 抹零 ' + money(order.roundOff) : '')
    + (order.change > 0 ? ' · 找零 ' + money(order.change) : '')
    + (shortages.length ? ' · 含欠货' : ''), { refId: order.id })
  /* cashTendered 也带出来：收银台播报「收到多少」要用它，以前只留在 order 里，
     外面拿 res.cashTendered 永远是 undefined，现金单就念成了「收到 = 应收」。 */
  return { order, total, origTotal, discount, roundOff: order.roundOff, received: total, cashTendered: order.cashTendered, change: order.change, shortages }
}

export function saveHold (items, note) {
  if (!allow('hold')) { tip('当前角色不能挂单'); return false }
  const store = activeStore.value
  const lines = items.map(it => {
    const p = productById(it.productId)
    return { productId: it.productId, name: p ? p.name : '', price: p ? p.price : 0, qty: r2(it.qty), unit: p ? p.unit : '件', cost: p ? p.cost : 0, other: p ? p.other : 0 }
  })
  state.collections.holds.push({ id: newId('h'), storeId: store.id, agentId: isAgent.value ? state.meta.agentId : '', at: Date.now(), items: lines, note: note || '', updatedAt: Date.now() })
  touch('holds')
  addLog('hold', '挂单：' + lines.map(l => l.name + ' ' + fmtQty(l.qty, l.unit)).join('、'), { refId: 'h' })
  return true
}

/**
 * 【收银】-再来一单：把某张历史订单的商品复制成一笔新挂单
 * 用途：常客每次买同样一堆东西（或邻摊客人看到说"给我也来一份"），
 *      不用一件件重挑，回首页点「继续收款」就能直接结账。
 * 价格按**今天的商品价**取，不沿用旧单价（商品涨价后不该照旧价卖）；
 * 商品已被删掉的，退回旧单里的快照，仍能照旧结账。
 */
export function repeatOrder (orderId) {
  if (!allow('hold')) { tip('当前角色不能复制订单'); return '' }
  const o = state.collections.orders.find(x => x.id === orderId)
  if (!o || !(o.items || []).length) { tip('这张单没有商品可复制'); return '' }
  const store = activeStore.value
  const lines = o.items.map(it => {
    const p = productById(it.productId)
    return {
      productId: it.productId,
      name: p ? p.name : it.name,
      price: r2(p ? p.price : it.price),
      qty: r2(it.qty),
      unit: p ? p.unit : it.unit,
      cost: r2(p ? p.cost : it.cost),
      other: r2(p ? p.other : it.other)
    }
  })
  const hold = {
    id: newId('h'),
    storeId: store.id,
    agentId: isAgent.value ? state.meta.agentId : '',
    at: Date.now(),
    items: lines,
    note: '复制自原单',
    updatedAt: Date.now()
  }
  state.collections.holds.push(hold)
  touch('holds')
  addLog('hold', '再来一单：复制 ' + lines.map(l => l.name + '×' + fmtQty(l.qty, l.unit)).join('、'), { refId: hold.id })
  return hold.id
}

/**
 * 关掉一张挂单（不物理删除）
 * 【同步规则】-挂单收口：挂单在 A 设备上被「继续收款」或删掉后，记录保留并打 closed 标记，
 *   否则 B 设备合并时"并集"会把它又捞回来（订单已经生成了，挂单却还挂着）。
 *   eg: A 挂单 ¥37 → 继续收款生成订单 → 挂单 closed=true；
 *       数据导到 B 后，B 有这笔订单、挂单列表里却没有它
 */
export function closeHold (id, orderId = '') {
  const h = state.collections.holds.find(x => x.id === id)
  if (!h) return false
  h.closed = true
  h.closedOrderId = orderId
  h.updatedAt = Date.now()
  touch('holds')
  return true
}

export function dropHold (id) {
  /* 同样走"标记关闭"，不然别的设备合并时会把删掉的挂单恢复回来 */
  return closeHold(id)
}

/** 改实收（店主）；代理不能改 */
export function updateOrderReceived (orderId, received) {
  if (!allow('order:edit')) { tip('代理不能改历史订单'); return false }
  const o = state.collections.orders.find(x => x.id === orderId)
  if (!o) return false
  o.received = r2(received)
  o.updatedAt = Date.now()
  markRow('orders', o)
  touch('orders')
  addLog('edit', '改实收：' + money(o.total) + ' → ' + money(o.received))
  return true
}

/**
 * 【账本】-订单只作废、不物理删除
 * 删掉的订单 = 账本上凭空少一笔，合并到别的设备后又会被对方的数据"捞回来"，
 * 两边永远对不上。所以这里改成：打 voided 标记 + 把库存还回去。
 *   - 作废的单不进统计、不进首页小票、不在订单列表里显示（另开一栏「已作废」可查）
 *   - 记录本身保留，导出的 json 里也带着，方便回溯「那天为什么少了一单」
 *   eg: 客人说不要了 → 作废 → 库存回到货架，销售额里也不再算这一笔
 */
export function voidOrder (orderId) {
  if (!allow('order:edit')) { tip('代理不能作废订单'); return false }
  const o = state.collections.orders.find(x => x.id === orderId)
  if (!o) return false
  if (o.voided) return true
  markRow('orders', o)
  /* 作废要把这批货还回货架，别让账对不上 */
  o.items.forEach(it => {
    addQty(state.collections.stocks, it.productId, 'store', o.storeId, it.qty)
    pushStockOp(it.productId, 'store', o.storeId, r2(it.qty), 'order-void', o.id)
  })
  o.voided = true
  o.voidedAt = Date.now()
  o.updatedAt = Date.now()
  touch('orders', 'stocks', 'stockOps')
  addLog('edit', '作废订单 ' + money(o.received) + ' · ' + o.items.length + ' 行', { refId: o.id })
  return true
}

/** 兼容旧调用：以前叫「删单」，现在语义是作废（数据不再真删） */
export function deleteOrder (orderId) { return voidOrder(orderId) }

/** 编辑订单商品：增删行、改数量。库存先还旧行再扣新行，重算 total。 */
/**
 * 【追溯】-订单备注：摊主自己写的一句话（"给王姐留的""客户说周三取"）
 * 和系统自己写的 note（抹零标记）分开存，互不覆盖；合并时整条订单一起走，备注也跟着同步。
 */
export function setOrderRemark (orderId, text) {
  const o = state.collections.orders.find(x => x.id === orderId)
  if (!o) return false
  const next = String(text || '').slice(0, 120)
  if ((o.remark || '') === next) return true
  o.remark = next
  o.updatedAt = Date.now()
  markRow('orders', o)
  touch('orders')
  addLog('order', '改备注：' + (o.remark || '（清空）'), { refId: o.id, storeId: o.storeId })
  flush()
  return true
}

export function editOrderItems (orderId, newLines) {
  if (!allow('order:edit')) { tip('代理不能改历史订单'); return false }
  const o = state.collections.orders.find(x => x.id === orderId)
  if (!o) return false
  if (!newLines || !newLines.length) { tip('订单至少要有一行商品'); return false }
  markRow('orders', o)

  /* 1) 把旧行库存还回去 */
  o.items.forEach(it => {
    addQty(state.collections.stocks, it.productId, 'store', o.storeId, it.qty)
    pushStockOp(it.productId, 'store', o.storeId, r2(it.qty), 'order-edit-undo', o.id)
  })

  /* 2) 用新行扣库存（库存不足不拦，和开单一致） */
  deductForOrder(state.collections.stocks, newLines, o.storeId)
  newLines.forEach(l => pushStockOp(l.productId, 'store', o.storeId, -r2(l.qty), 'order-edit', o.id))

  /* 3) 重算金额：改商品 = 按原价重新算，旧的折扣和抹零一律作废
     【业务口径】-折扣/抹零是「当时那一单」的让利，商品换了之后让利金额本来就不成立；
     继续套用一个旧折扣，会出现"改了货还在按 7 折算"这种说不清的价格。要再打折请回收银台重开一单。 */
  /* 【金额计算】-改单后金额：应收 = 新原价合计（不再叠加原来的折扣/抹零）
     eg: 原单 108 元 9 折 97.2 抹零到 97 → 改单后剩 27 元 → 应收就是 27 元，折扣和抹零都清掉 */
  const origTotal = r2(newLines.reduce((sum, l) => sum + l.price * l.qty, 0))
  const total = origTotal

  /* 4) 更新订单 */
  o.items = newLines
  o.origTotal = origTotal
  o.total = total
  /* 折扣与抹零跟着商品一起失效：这单再打折要回收银台重开 */
  o.discount = 0
  o.roundOff = 0
  o.received = total
  /* 现金找零：如果之前是现金，按新 total 重算 */
  if (o.paymentMethod === 'cash' && o.cashTendered > 0) {
    o.change = r2(Math.max(0, o.cashTendered - total))
  }
  o.updatedAt = Date.now()
  /* 【落盘】改单是就地改对象，必须标记这一行，否则会等 200 次兜底才写、期间刷新就丢 */
  markRow('orders', o)

  touch('orders', 'stocks')
  addLog('edit', '修改订单商品（' + newLines.length + ' 行，按原价重算 ' + money(total) + '）', { refId: o.id })
  return true
}

/** 拆卷分装：整卷 -n，分装 +n*per。位置可以是店铺（store）或仓库（warehouse）。 */
export function splitProduct (parentId, locType, locId, count) {
  /* 【权限】-分装：店主可以拆本店和挂载仓库；代理只能拆"自己守着的那家店"，
     不能碰店主的仓库（仓库里的货归店主，代理只负责卖）
     eg: 代理点「本店」→ 允许；代理点「仓库·主仓」→ 拦下并提示 */
  if (isAgent.value) {
    if (!allow('split:store')) { tip('当前角色不能拆卷'); return false }
    if (locType !== 'store') { tip('代理只能在「本店」分装，仓库里的货由店主处理', 'error'); return false }
  } else if (!allow('stock:write')) { tip('当前角色不能拆卷'); return false }
  if (!locInScope(locType, locId)) { tip('只能在当前店铺或它挂载的仓库里分装', 'error'); return false }
  const parent = state.collections.products.find(p => p.id === parentId)
  if (!parent) return false
  /* 商品归属校验：不能把别家店的商品在本店拆开 */
  if (parent.storeId && activeStore.value && parent.storeId !== activeStore.value.id) { tip('这是别的店铺的商品', 'error'); return false }
  const child = state.collections.products.find(p => p.splitFrom === parentId)
  if (!child) { tip('这个商品没有关联的分装商品，先去商品编辑里设置分装关系'); return false }
  /* 每卷拆几份读分装子商品的设置（商品编辑里填在分装商品上），读不到才退回 2 */
  const per = Math.max(2, Number(child.splitPer) || Number(parent.splitPer) || 2)
  const n = Math.max(1, Number(count) || 1)
  /* 整卷不够拆就拒绝，不做「拆出负库存」 */
  const have = qtyAt(state.collections.stocks, parentId, locType, locId)
  if (have < n) { tip('这里只剩 ' + have + ' ' + (parent.unit || '卷') + '，不够拆 ' + n); return false }
  /* 【金额计算】不涉及金额：只搬库存数量，整卷 -n，分装 +(n × 每卷份数) */
  addQty(state.collections.stocks, parentId, locType, locId, -n)
  addQty(state.collections.stocks, child.id, locType, locId, n * per)
  pushStockOp(parentId, locType, locId, -n, 'split-out', child.id)
  pushStockOp(child.id, locType, locId, n * per, 'split-in', child.id)
  touch('stocks')
  addLog('split', '拆卷 ' + n + ' ' + (parent.unit || '卷') + '：' + parent.name + ' -' + n + ' → ' + child.name + ' +' + (n * per),
    { refId: parent.id })
  return true
}

/* ---------------- 店铺 / 代理 ---------------- */

/** 本店专用收款码：没单独设置时，自己的店用店主的通用码；别人的店只用它自己的码 */
export function storePayQR (kind) {
  const st = activeStore.value
  if (!st) return ''
  const own = st[kind === 'wechat' ? 'wechatQR' : 'alipayQR']
  if (own) return String(own)
  if (st.mine) return String(state.settings[kind === 'wechat' ? 'wechatQR' : 'alipayQR'] || '')
  return ''
}

/** 改本店收款码：代理不能改；店主和共享店铺者（共管）都能改这家店的码 */
export function setStorePayQR (kind, url) {
  if (!canEditStoreRules()) {
    tip(isAgent.value ? '代理不能改收款码' : '这家店的收款码只能由店主或共享店铺者修改', 'error')
    return false
  }
  const st = activeStore.value
  if (!st) return false
  const key = kind === 'wechat' ? 'wechatQR' : 'alipayQR'
  const v = String(url || '').trim()
  if ((st[key] || '') === v) return true
  st[key] = v
  st.groupPolicyUpdatedAt = Date.now()
  st.updatedAt = Date.now()
  touch('stores')
  /* 创建者改完立刻刷新主文件：成员下一轮拿到的是同一套收款码 */
  refreshTempMainFile(st.id).catch(() => {})
  addLog('store', '改本店' + (kind === 'wechat' ? '微信' : '支付宝') + '收款码')
  return true
}

export async function switchStore (id) {
  /* 【自动同步】-切店前先让旧店的自动上传/下拉整轮退出；不能等切完再停，
     否则旧店的上传会把新店的 activeStore 当成自己的。 */
  emitTempStoreSwitch(state.meta.activeStoreId, id, 'store-switch')
  /* 【分片】-切店前必须先把上一家店写完：落盘按 activeStoreId 找分片，
     如果先切了 id，上一家刚收的单会被当成新店的行走，写错库。 */
  await flush()
  state.meta.activeStoreId = id
  /* 【身份跟店走】只看 state.viewRole 会在"先当代理、再切回自己的店"时留下 AGENT，
     结果店主把自己的店当代理店：只收 o01 的包、还把代理包全过滤掉。
     切店时按目标店重算身份：代理店=代理，自己的店/共管店=店主。 */
  const target = state.collections.stores.find(x => x.id === id)
  if (target && target.asAgent) {
    state.viewRole = ROLE.AGENT
    state.viewAgentId = target.ownerAgentId || state.viewAgentId || state.meta.agentId || ''
  } else if (target && (target.mine || target.coManaged)) {
    state.viewRole = ROLE.OWNER
    state.viewAgentId = ''
  }
  /* 记住「这次是切店，不是切身份」：下次打开还停在这家店。
     以前只改内存不写本机身份，刷新后会被上次的代理身份拉回上级店。 */
  writeLocalIdentity(target && target.asAgent ? state.viewAgentId : '')
  state.meta.role = state.viewRole
  state.meta.agentId = state.viewAgentId
  state.meta.updatedAt = Date.now()
  touch('meta')
  await flush()
  /* 懒加载：切到哪家就只读哪家的分片；已经全量加载过（导出/导入之后）就不用再切 */
  if (shardStorageOn() && !allShardsLoaded) await loadActiveStoreShard(state.collections, id)
}

/* 对账方式（可多选）：auto=自动云对账 / manual=手动云对账 / file=文件对账。
   默认 ['auto','file']：自动云对账在跑，同时随时能自己导出/导入文件兜底。 */
export const SYNC_MODES = ['auto', 'manual', 'file']
export function syncModesOf (store) {
  const raw = store && store.syncModes
  if (Array.isArray(raw) && raw.length) {
    return raw.filter(m => SYNC_MODES.includes(m))
  }
  /* 新店默认三种方式都开：自动云对账负责后台，手动云对账留着现场随时点，文件对账兜底。
     以前默认只有「自动 + 文件」，现场想手动点一次「立即对账」还得先去开开关。 */
  if (store && store.syncMode === 'manual') return ['file']
  return ['auto', 'manual', 'file']
}

/** 设置这家店的对账方式（多选，至少留一项） */
export function setStoreSyncModes (storeId, modes) {
  /* 对账方式是这家店的规则：店主和共享店铺者能选，代理只读；
     避免不相干的人一按就把全店的自动云对账关掉，别的设备跟着失联。 */
  if (!canEditStoreRules(storeId || (activeStore.value && activeStore.value.id))) {
    tip(isAgent.value ? '代理不能改这家店的对账方式' : '这家店的对账方式只能由店主或共享店铺者设置', 'error')
    return false
  }
  const st = state.collections.stores.find(s => s.id === (storeId || (activeStore.value && activeStore.value.id)))
  if (!st) return false
  const clean = (Array.isArray(modes) ? modes : [modes]).filter(m => SYNC_MODES.includes(m))
  const next = [...new Set(clean)]
  if (!next.length) { tip('至少要留一种对账方式'); return false }
  const prev = syncModesOf(st)
  if (next.length === prev.length && next.every(m => prev.includes(m))) return true
  st.syncModes = next
  /* 兼容旧字段：auto 关掉就当手动，其它情况标 auto */
  st.syncMode = next.includes('auto') ? 'auto' : 'manual'
  st.groupPolicyUpdatedAt = Date.now()
  st.updatedAt = Date.now()
  touch('stores')
  /* 已经接入云群组的店：立刻把新对账方式写进主文件，成员下一轮对账就能看到 */
  refreshTempMainFile(st.id).catch(() => {})
  addLog('store', '对账方式改为：' + next.map(m => (m === 'auto' ? '自动云对账' : m === 'manual' ? '手动云对账' : '文件对账')).join(' + '))
  return true
}

/** 单个开关的老接口：内部转成多选数组 */
export function setStoreSyncMode (storeId, mode) {
  if (mode === 'manual') return setStoreSyncModes(storeId, ['manual', 'file'])
  return setStoreSyncModes(storeId, ['auto', 'file'])
}

export function saveStore (payload) {
  if (!allow('store:write')) { tip('代理模式不能加店铺'); return false }
  const name = String(payload.name || '').trim()
  if (!name) { tip('店铺名不能空'); return false }
  const st = {
    id: newStoreId(state.meta.authUserId || (authPack() || {}).id), name, role: 'owner', mine: true,
    warehouseIds: payload.warehouseIds || [],
    minDiscount: Number(state.settings.minDiscount) || 8,
    /* 【收款码】-新店默认带上店主的通用收款码，之后可以单独改这一家 */
    wechatQR: payload.wechatQR !== undefined ? payload.wechatQR : (state.settings.wechatQR || ''),
    alipayQR: payload.alipayQR !== undefined ? payload.alipayQR : (state.settings.alipayQR || ''),
    ownerAuthUserId: state.meta.authUserId || '',
    ownerAuthEmail: state.meta.authEmail || '',
    createdAt: Date.now(), updatedAt: Date.now()
  }
  state.collections.stores.push(st)
  /* 新建店铺会把 activeStoreId 指到新店：先把别的店还没落盘的单据全写一遍 */
  flushAllShardsOnce()
  state.meta.activeStoreId = st.id
  touch('stores', 'meta')
  addLog('store', '新增店铺：' + name)
  return st
}

function usedMemberCodes (storeId) {
  const used = [OWNER_CODE]
  for (const a of state.collections.agents) {
    if (storeId && a.parentStoreId !== storeId) continue
    if (a.memberCode) used.push(String(a.memberCode).toLowerCase())
  }
  for (const st of state.collections.stores) {
    if (storeId && st.id !== storeId) continue
    if (st.memberCode) used.push(String(st.memberCode).toLowerCase())
  }
  return used
}

/** 老代理/老共管店没有 memberCode：第一次用到时补一个并落库，之后跨设备稳定。 */
export function ensureAgentMemberCode (agent) {
  if (!agent) return ''
  if (isMemberCode(agent.memberCode)) return String(agent.memberCode).toLowerCase()
  const used = usedMemberCodes(agent.parentStoreId)
  agent.memberCode = nextMemberCode(agent.permission === 'shared' ? 'shared' : 'agent', used)
  agent.updatedAt = Date.now()
  touch('agents')
  return agent.memberCode
}

export function createAgent (payload = {}) {
  /* 【归属】-能生成代理的只有"管这家店的人"：
     - 自己建的店（mine）
     - 店主交给我共管的店（coManaged）—— 共管能生成和管理代理
     - 代理（asAgent）不行：我只是代卖，不能往下再发展代理
     【规则】代理不能被"共管者"提升成共管，只有店铺所有人能这么做。 */
  if (!allow('agent:write')) { tip('只有店主能生成代理'); return false }
  const st = activeStore.value
  if (st && st.asAgent) { tip('这是别人的店，你只是代卖，不能给它生成代理', 'error'); return false }
  const permission = payload.permission === 'shared' ? 'shared' : 'agent'
  if (permission === 'shared' && !(st && st.mine)) {
    tip('共享店主只能由店铺所有人直接添加', 'error'); return false
  }
  const name = String(payload.name || '').trim()
  if (!name) { tip(permission === 'shared' ? '共享店主名称不能空' : '代理名称不能空'); return false }
  const parentStoreId = payload.parentStoreId || (activeStore.value && activeStore.value.id)
  /* 代理 + 共享店主合计上限 8 人（店主 o01 不算在内）。 */
  const memberCount = state.collections.agents.filter(a => a.parentStoreId === parentStoreId).length
  if (memberCount >= 8) {
    tip('这家店的代理 + 共享店主最多 8 个，已达上限', 'error'); return false
  }
  /* 直接建共享店主：跳过代理阶段，一次授权；成员码用 s01/s02…，代理仍用 a01/a02… */
  const a = {
    id: newId('a'),
    name,
    ownerName: payload.ownerName || '',
    parentStoreId,
    code: (permission === 'shared' ? 'SH-' : 'AG-') + Math.random().toString(36).slice(2, 6).toUpperCase(),
    memberCode: nextMemberCode(permission, usedMemberCodes(parentStoreId)),
    /* 首次接入时的权限：agent=只能代卖；shared=店主主动授权后共管。
       这个字段只由店主在本机改，代理导入任何数据包都不能自行升级。 */
    permission,
    sharedAt: permission === 'shared' ? Date.now() : 0,
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
  state.collections.agents.push(a)
  touch('agents')
  addLog('agent', (permission === 'shared' ? '新建共享店主：' : '生成代理：') + name)
  /* 【主文件】-新增代理/共享店主后，如果这家店已经有 tempfile 分组，异步刷新主文件里的成员名单 */
  refreshTempMainFile(a.parentStoreId).catch(e => console.warn('[tempfile] 主文件刷新失败', e))
  return a
}

/** 代理店的数据包：只带它需要用的那些集合 */
export function agentBundle (agentId) {
  const agent = state.collections.agents.find(a => a.id === agentId)
  if (!agent) return null
  const storeId = agent.parentStoreId
  const collections = {
    stores: state.collections.stores.filter(s => s.id === storeId),
    warehouses: [],
    categories: state.collections.categories,
    products: state.collections.products,
    stocks: state.collections.stocks.filter(s => (s.locType === 'store' && s.locId === storeId)),
    /* 代理卖货也要留下流水，否则店主合并后库存不会跟着减 */
    stockOps: state.collections.stockOps.filter(o => o.locType === 'store' && o.locId === storeId),
    orders: state.collections.orders.filter(o => o.storeId === storeId),
    holds: state.collections.holds.filter(h => h.storeId === storeId),
    agents: [agent],
    /* 操作日志也带上：代理看到的是和店主同一套界面，记录不该凭空缺一段 */
    logs: state.collections.logs
  }
  const exportable = exportAgentPack(agent.id)
  return {
    agent: {
      id: agent.id,
      name: agent.name,
      code: agent.code,
      parentStoreId: storeId,
      permission: agent.permission === 'shared' ? 'shared' : 'agent'
    },
    /* 顶层放开一份：代理数据包下载后能被「我的 → 导入店铺数据包」直接吃进去；
       seed 保留老结构，入口 HTML（boot.html）仍按 seed 写入 */
    kind: 'agent',
    from: exportable ? exportable.from : undefined,
    store: exportable ? exportable.store : undefined,
    collections: exportable ? exportable.collections : undefined,
    seed: {
      collections,
      settings: { ...state.settings, updatedAt: Date.now() },
      meta: {
        deviceId: 'agent-' + agent.id,
        activeStoreId: storeId,
        role: ROLE.AGENT,
        agentId: agent.id,
        schemaVersion: 1,
        updatedAt: Date.now()
      }
    },
    generatedAt: Date.now()
  }
}

/**
 * 生成「代理店」HTML：
 * 文件自带全店 JSON + 角色信息；被打开时先把数据写进该站点的 IndexedDB，
 * 再跳到主程序 —— 所以它必须和主程序放在同一个域名下（同源才能共用库）。
 * 本地 file:// 打开时 IndexedDB 常被禁用，页面会自动降级成「下载 JSON 交回店主」。
 */
/**
 * 代理链接：代理端是同站点里的另一个页面（agent.html），不再是「下载一个 HTML」。
 * plain  —— 只带代理编号，靠本机已有的店铺数据（同设备/同浏览器就是真共用）
 * data   —— 把商品与库存快照压进链接，代理换设备首次打开也能直接用
 */
/**
 * 跨设备用的「代理入口 HTML」：数据内嵌 + iframe 写入站点库 + 跳到代理页。
 * 返回 { fileName, html }，由界面负责下载。
 */
/**
 * 站点根目录地址（结尾带 /），兼容部署在子目录的情况。
 * 处理三种 URL：
 *   /baitan/index.html  → 去掉文件名 → /baitan/
 *   /baitan/            → 已经是目录 → /baitan/
 *   /baitan             → 没有尾斜杠，补一个 / → /baitan/
 * 之前用 new URL('.', location.href) 在 /baitan（无尾斜杠）时会错解析成上级目录。
 */
function siteBase () {
  let p = location.pathname
  if (/\.html?$/i.test(p)) p = p.replace(/[^/]*$/, '')   // 去掉文件名
  if (!p.endsWith('/')) p += '/'                            // 补尾斜杠
  return location.origin + p
}

export function agentBootFile (agentId) {
  const agent = state.collections.agents.find(a => a.id === agentId)
  if (!agent) return null
  const pack = agentBundle(agentId)
  if (!pack) return null
  /* 分享物料里的站点根地址：统一用 83.fivecc.cn，避免入口 HTML 又把用户带回被风控的域 */
  const origin = shareSiteBase()
  return agentBootHtml({
    code: agent.code,
    name: agent.name || agent.ownerName || '代理',
    origin,
    pack
  })
}

export function agentLinks (agentId, opts = {}) {
  const agent = state.collections.agents.find(a => a.id === agentId)
  if (!agent) return null
  /* 【性能】-普通「复制代理/共享链接」只需要短链接，不要顺手把整店快照
     agentBundle + JSON.stringify + base64 全做一遍；大数据量时这一步会卡死主线程。
     只有调用方明确要 data（长链接兜底）才生成快照。 */
  const withData = opts.data !== false
  const pack = withData ? agentBundle(agentId) : null
  /* 对外分享统一用 83.fivecc.cn 生成；本地开发保留 localhost。
     入口 HTML 里的站点根仍用当前域名（见 agentBootFile），两者用途不同。 */
  const base = shareSiteBase()
  /* 【代理同步】-供给店已经建了 tempfile 分组，就把 FolderId/Token 一起写进链接；
     代理打开后 App 会自动把凭证落到本机，不用再手输。 */
  const tf = loadFolder(agent.parentStoreId)
  const fileId = String(opts.fileId || '')
  const plain = agentLink(agent.code, base, tf, fileId, agent.parentStoreId)
  const data = withData ? agentDataLink(agent.code, pack, base, tf, fileId, agent.parentStoreId) : null
  return { plain, data, size: data ? data.length : 0, hasFolder: !!(tf && tf.folderId && tf.manageToken), fileId }
}

/** 当前这台设备在这个分组里的成员 key：代理用代理 id，店主/共管用账号或设备 */
function tempMemberKey (storeId) {
  const auth = authPack() || {}
  const st = state.collections.stores.find(s => s.id === storeId)
  const agent = currentViewAgent(storeId)
  const ownerId = (st && st.mine !== false && !st.asAgent) ? (st.ownerAuthUserId || '') : ''
  return currentMemberKey({
    agentId: agent ? agent.id : '',
    userId: ownerId || auth.id || state.meta.authUserId || '',
    email: ownerId ? '' : (auth.email || state.meta.authEmail || ''),
    deviceId: state.meta.deviceId || ''
  })
}

function currentViewAgent (storeId) {
  if (state.viewRole !== ROLE.AGENT) return null
  const target = storeId ? state.collections.stores.find(x => x.id === storeId) : activeStore.value
  const id = state.viewAgentId || state.meta.agentId
  if (!id) return null
  /* 显式身份优先：店主在自己店里切到「代理视角」时，也要按 a01 的身份写包/看权限。
     以前这里一律把「自己的店」判成店主，导致切过去界面没反应、也写不出代理身份。 */
  return state.collections.agents.find(a => a.id === id && (!target || !a.parentStoreId || a.parentStoreId === target.id)) || null
}

/** 当前身份在这家店的 3 位成员码：店主 o01，代理 a01，共管 s01。
 *  店主分配、存在店铺/代理记录里，跨设备稳定；老数据没有就补一个。 */
export function tempMemberCode (storeId) {
  const st = state.collections.stores.find(s => s.id === storeId)
  const agent = currentViewAgent(storeId)
  if (agent) return ensureAgentMemberCode(agent)
  if (st && st.mine !== false && !st.asAgent) return OWNER_CODE
  if (st && isMemberCode(st.memberCode)) return String(st.memberCode).toLowerCase()
  /* 兜底：没有分配过码的共管店用 mXX；不要静默改成 o01，否则会和店主的包互相覆盖。 */
  return memberCode(tempMemberKey(storeId))
}

/** 数据包文件名里的成员标签，继续沿用旧导出名 */
export function tempUploadTag (storeId) {
  return tempMemberCode(storeId)
}

/** 分组里应该出现的成员：自己 + 店主 + 该店所有代理。
 *  代理 code 由店主分配并存在 agent.memberCode；主文件 key 必须是 code，不是 role。 */
function tempMembers (storeId) {
  const list = [{ key: tempMemberKey(storeId), code: tempMemberCode(storeId), time: 0 }]
  const st = state.collections.stores.find(s => s.id === storeId)
  if (!st) return list
  if (st.ownerAuthUserId || st.mine !== false) {
    list.push({ key: currentMemberKey({ userId: st.ownerAuthUserId || '' }), code: OWNER_CODE, time: 0 })
  }
  for (const a of state.collections.agents.filter(a => a.parentStoreId === storeId)) {
    list.push({ key: currentMemberKey({ agentId: a.id }), code: ensureAgentMemberCode(a), time: 0 })
  }
  return list
}

/** 新用户打开代理链接：先建一个代理店占位，这样临时分组凭证/主文件有地方落，
 *  代理包导入后按同一店铺 id 合并，不会因为“没有当前店铺”卡在入口。 */
export async function ensureAgentLinkStore ({ code = '', storeId = '' } = {}) {
  const c = String(code || '').trim().toUpperCase()
  const linkedAgent = c ? state.collections.agents.find(a => String(a.code || '').toUpperCase() === c) : null
  let existing = storeId ? state.collections.stores.find(s => s.id === storeId) : null
  /* 【防重复】老链接没有 sid 时，用代理编号找回已经落地过的代理店/共管店，
     不再每次打开都新建一家“代理店（待接入）”。 */
  if (!existing && linkedAgent) {
    const candidate = agentStoreOf(linkedAgent, state.collections.stores)
    /* 兼容旧代理库：上级店曾被原样写成 mine:true，不能因此当成“没有代理店”
       再建一个空占位。只要店铺 id 就是该代理的上级店，就先复用它。 */
    if (candidate && (candidate.asAgent || candidate.coManaged || candidate.mine === false ||
        candidate.id === linkedAgent.parentStoreId)) existing = candidate
  }
  if (existing) {
    const isShared = (linkedAgent && linkedAgent.permission === 'shared') || (!linkedAgent && !!existing.coManaged)
    state.meta.activeStoreId = existing.id
    state.meta.updatedAt = Date.now()
    if (existing.asAgent || existing.coManaged || existing.mine === false || linkedAgent) {
      state.meta.role = isShared ? ROLE.OWNER : ROLE.AGENT
      state.viewRole = isShared ? ROLE.OWNER : ROLE.AGENT
      state.viewAgentId = isShared ? '' : ((linkedAgent && linkedAgent.id) || existing.ownerAgentId || '')
      if (!isShared) state.meta.agentId = (linkedAgent && linkedAgent.id) || existing.ownerAgentId || ''
      /* 已有真实数据就不再进入“空代理店自动下载包”的流程，避免重复导入 */
      state.agentNoData = !!existing.placeholder
      state.agentCodeError = ''
    }
    touch('meta')
    try { await flush() } catch (e) {}
    return existing.id
  }
  const id = String(storeId || newStoreId(state.meta.authUserId || (authPack() || {}).id))
  const st = {
    id,
    name: '代理店（待接入）',
    mine: false,
    coManaged: false,
    asAgent: true,
    ownerAgentId: '',
    ownerAuthUserId: '',
    warehouseIds: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    placeholder: true
  }
  state.collections.stores = [...state.collections.stores, st]
  state.meta.activeStoreId = id
  state.meta.role = ROLE.AGENT
  state.meta.agentId = ''
  state.viewRole = ROLE.AGENT
  state.viewAgentId = ''
  state.agentNoData = true
  state.agentCodeError = ''
  touch('stores')
  touch('meta')
  try { await flush() } catch (e) {}
  return id
}

/** 新用户打开别人的代理/共享链接时，顺手给他建一家「自己的店」。
 *  原因：链接会把当前店铺切成代理店/共管店，如果本机一家自己的店都没有，
 *  之后在「店铺与身份」里永远切不回店主身份，也没地方建自己的货。
 *  只补店铺记录，不抢当前 activeStoreId（当前仍是对方分享的店）。 */
export function ensurePersonalOwnerStore () {
  const own = state.collections.stores.find(s => s.mine && !s.asAgent && !s.placeholder)
  if (own) return { id: own.id, created: false }
  const st = {
    id: newStoreId(state.meta.authUserId || (authPack() || {}).id),
    name: '我的小店',
    role: 'owner',
    mine: true,
    coManaged: false,
    asAgent: false,
    warehouseIds: [],
    wechatQR: state.settings.wechatQR || '',
    alipayQR: state.settings.alipayQR || '',
    ownerAuthUserId: state.meta.authUserId || '',
    ownerAuthEmail: state.meta.authEmail || '',
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
  state.collections.stores.push(st)
  touch('stores')
  try { console.info('[身份] 新用户首次接入分享链接，已创建自己的店主店', { storeId: st.id }) } catch (e) {}
  return { id: st.id, created: true }
}

/** 读取分组标题里的旧账本；v3 不再用 PATCH 改标题（分组标题只在建组/续期时写），
 *  成员状态改由主文件 members 维护，避免每轮同步都改 /folder。 */

export async function syncTempLedger (folder, storeId, { markSelf = false } = {}) {
  if (!folder || !folder.folderId) return folder
  const info = await getTempFolder(folder, { reason: 'ensure-folder-before-main' })
  if (info.expiresAt) folder.expiresAt = info.expiresAt
  const before = String(info.title || '')
  const redirect = parseFolderRedirect(before)
  if (redirect) {
    folder.redirectTo = redirect
    saveFolder(storeId, folder)
    return folder
  }
  let title = before
  const members = tempMembers(storeId)
  title = ensureMembers(title, members)
  if (markSelf) title = markMember(title, tempMemberCode(storeId), Date.now())
  /* v3：这里只更新本机账本，不再 PATCH 分组标题；标题只由建组/续期写入。 */
  folder.ledger = title
  folder.remoteTitle = title
  saveFolder(storeId, folder)
  return folder
}

/** 只读账本（刷新列表时用，不改标题） */
export async function readTempLedger (folder) {
  if (!folder || !folder.folderId) return ''
  try {
    const info = await getTempFolder(folder, { reason: 'ensure-folder-before-main' })
    if (info.expiresAt) folder.expiresAt = info.expiresAt
    folder.remoteTitle = String(info.title || '')
    const redirect = parseFolderRedirect(folder.remoteTitle)
    if (redirect) folder.redirectTo = redirect
    if (parseLedger(folder.remoteTitle)) folder.ledger = folder.remoteTitle
    return folder.ledger || ''
  } catch (e) {
    return folder.ledger || ''
  }
}

/** 分组主文件：把「分组 + 店主 + 成员 profile / 初始包 / 店铺包」写成一份可追踪 JSON。
 *  文件名带 writer code：多个人同时写会生成多份主文件，读取时按 members[code] 合并。 */
export function isTempMainFile (name) {
  return /^83-main-/i.test(String(name || ''))
}

function setMainMember (map, code, patch) {
  if (!isMemberCode(code)) return
  const next = normalizeMember({ code, ...patch })
  if (next) map[code] = mergeMember(map[code], next)
}

function roleOfStore (store) {
  if (!store) return 'owner'
  if (store.asAgent) return 'agent'
  return store.mine === false ? 'shared' : 'owner'
}

/** 构建主文件 v3。async 因为 identityHash 走 SHA-256；失败会退回 FNV，不影响主流程。 */
async function buildTempMain (folder, storeId) {
  const store = state.collections.stores.find(s => s.id === storeId)
  if (!store) throw new Error('找不到这家店，无法生成主文件')
  const cfg = loadFolder(storeId) || folder || {}
  const auth = authPack() || {}
  const storeRole = roleOfStore(store)
  const selfAgent = currentViewAgent(storeId)
  /* 写主文件的人是「当前身份」，不是店铺归属：代理打开店主店时 writer=a01、role=agent，
     但 store.role 仍是 owner。两者混用会把代理包标成 audience=all。 */
  const role = selfAgent ? (selfAgent.permission === 'shared' ? 'shared' : 'agent') : storeRole
  const selfCode = tempMemberCode(storeId)
  /* 【云群组主文件合并者】谁创建这个云群组，谁负责合并所有成员的主文件。
     旧组没有这个字段时回退 o01，保持老行为；字段由创建/接入/读取主文件时写入 cfg。 */
  const groupOwnerCode = isMemberCode(cfg.groupOwnerCode) ? cfg.groupOwnerCode : OWNER_CODE
  const groupOwnerRole = cfg.groupOwnerRole || (groupOwnerCode === OWNER_CODE ? 'owner' : 'shared')
  const isCoordinator = selfCode === groupOwnerCode
  const identityHash = await identityHashOf(auth.id || auth.email || state.meta.deviceId || '')
  const mainMembers = {}
  for (const [code, mem] of Object.entries(cfg.mainMembers || {})) {
    setMainMember(mainMembers, code, mem)
  }
  /* 店主档案：代理/共管端也把店主 o01 挂上，但身份来源是 store.ownerAuthUserId，不是本机登录账号 */
  setMainMember(mainMembers, OWNER_CODE, {
    role: 'owner',
    name: '店主',
    userId: store.ownerAuthUserId || (role === 'owner' ? (auth.id || '') : ''),
    email: store.ownerAuthEmail || (role === 'owner' ? (auth.email || '') : ''),
    identityHash: role === 'owner' ? identityHash : (cfg.ownerIdentityHash || ''),
    storeId: store.id,
    updatedAt: Date.now()
  })
  /* 本机身份 */
  setMainMember(mainMembers, selfCode, {
    role: selfAgent ? (selfAgent.permission === 'shared' ? 'shared' : 'agent') : role,
    name: selfAgent ? (selfAgent.name || selfAgent.code || '代理') : (role === 'owner' ? '店主' : '本机'),
    agentId: selfAgent ? selfAgent.id : '',
    parentStoreId: selfAgent ? selfAgent.parentStoreId : (role === 'agent' ? (store.parentStoreId || '') : ''),
    userId: auth.id || '',
    email: auth.email || '',
    identityHash,
    storeId: store.id,
    updatedAt: Date.now()
  })
  /* 这家店所有代理的档案（店主端写全；代理端只写自己 + 店主） */
  for (const a of state.collections.agents.filter(a => a.parentStoreId === storeId)) {
    setMainMember(mainMembers, ensureAgentMemberCode(a), {
      role: a.permission === 'shared' ? 'shared' : 'agent',
      name: a.name || a.code || '代理',
      agentId: a.id,
      parentStoreId: storeId,
      storeId: store.id,
      updatedAt: a.updatedAt || a.createdAt || 0
    })
  }
  /* 本机待发布包：auto 上传后写 cfg.pendingPack；手动上传也写这里，等下一次主文件更新发布 */
  if (cfg.pendingPack) {
    setMainMember(mainMembers, selfCode, {
      pack: {
        ...cfg.pendingPack,
        targetStoreId: cfg.pendingPack.targetStoreId || store.id,
        storeRole: cfg.pendingPack.storeRole || role,
        parentStoreId: cfg.pendingPack.parentStoreId || store.parentStoreId || '',
        audience: cfg.pendingPack.audience || (isCoordinator ? 'all' : 'owner')
      }
    })
  }
  /* 店主已经生成的初始包：按成员 code 存档 */
  for (const [code, info] of Object.entries(cfg.initialPacks || {})) {
    if (!info || !info.downloadUrl) continue
    setMainMember(mainMembers, code, { initialPack: info })
  }
  const agents = state.collections.agents
    .filter(a => a.parentStoreId === storeId)
    .map(a => ({
      id: a.id,
      name: a.name || '',
      ownerName: a.ownerName || '',
      code: a.code || '',
      memberCode: ensureAgentMemberCode(a),
      parentStoreId: a.parentStoreId,
      permission: a.permission === 'shared' ? 'shared' : 'agent',
      createdAt: a.createdAt || 0,
      updatedAt: a.updatedAt || 0
    }))
  return {
    app: 'stall-assistant',
    kind: MAIN_KIND,
    version: MAIN_VERSION,
    generatedAt: Date.now(),
    mainUpdatedAt: Date.now(),
    folder: {
      id: folder.folderId,
      title: folder.title || '',
      url: folder.url || ('https://tempfile.org/' + folder.folderId + '/'),
      expiresAt: folder.expiresAt || 0,
      next: folder.next || null
    },
    store: {
      id: store.id,
      name: store.name || '',
      role: storeRole,
      ownerAuthUserId: store.ownerAuthUserId || (storeRole === 'owner' ? (auth.id || '') : ''),
      parentStoreId: store.parentStoreId || '',
      createdAt: store.createdAt || 0
    },
    owner: {
      code: OWNER_CODE,
      userId: store.ownerAuthUserId || (role === 'owner' ? (auth.id || '') : ''),
      email: store.ownerAuthEmail || (role === 'owner' ? (auth.email || '') : ''),
      name: state.settings.shopName || store.name || '',
      identityHash: role === 'owner' ? identityHash : (cfg.ownerIdentityHash || ''),
      deviceId: state.meta.deviceId || ''
    },
    writer: {
      code: selfCode,
      deviceId: state.meta.deviceId || '',
      role,
      updatedAt: Date.now()
    },
    groupOwner: {
      code: groupOwnerCode,
      role: groupOwnerRole,
      since: Number(cfg.groupOwnerSince) || 0
    },
    policy: {
      packExpiryHours: getTempConfig().packExpiryHours,
      initialPackExpiryHours: getTempConfig().initialFileExpiryHours,
      initialValidMinutes: getTempConfig().initialValidMinutes,
      mainUpdateMinutes: getTempConfig().mainUpdateMinutes,
      audience: isCoordinator ? 'all' : 'owner',
      /* 【规则发布】折扣、收款码、对账方式归这家店的店主，共享店铺者也能改：
         任何有权限的一侧写主文件都带上这份 business，谁改得更晚谁生效。 */
      business: canEditStoreRules(storeId) ? {
        minDiscount: Number(store.minDiscount) >= 1 ? Number(store.minDiscount) : (Number(state.settings.minDiscount) || 8),
        wechatQR: String(store.wechatQR || (store.mine ? (state.settings.wechatQR || '') : '') || ''),
        alipayQR: String(store.alipayQR || (store.mine ? (state.settings.alipayQR || '') : '') || ''),
        syncModes: syncModesOf(store),
        updatedAt: Number(store.groupPolicyUpdatedAt) || Number(store.updatedAt) || Date.now(),
        by: selfCode
      } : null
    },
    agents,
    members: mainMembers,
    counts: {
      agents: agents.length,
      products: (state.collections.products || []).length,
      orders: (state.collections.orders || []).length,
      stocks: (state.collections.stocks || []).length
    }
  }
}

/** 直接写一份本机主文件：不再先 list 删所有主文件。
 *  文件名带成员码，同一个分组里多个人同时写不会互相覆盖。 */
export async function writeTempMainFile (folder, storeId) {
  if (!folder || !folder.folderId || !storeId) return null
  const cfg = loadFolder(storeId) || folder
  const code = tempMemberCode(storeId)
  const pack = await buildTempMain(folder, storeId)
  const name = mainFileName({ storeId, code, deviceId: state.meta.deviceId, at: Date.now() })
  const file = new File([JSON.stringify(pack)], name, { type: 'application/json' })
  dataLog('主文件开始写入', {
    storeId, code, writerRole: pack.writer && pack.writer.role,
    members: Object.keys(pack.members || {}).length, name
  })
  const info = await uploadTempFile(folder, file)
  if (!info || !info.id) throw new Error('主文件上传后没有返回文件 id')
  /* 不在这里直接 DELETE 旧主文件：ownMainFileIds 可能残留旧组 id，
     直接删会拿到 403；旧副本统一交给 cleanupOwnMainCopies，
     先列当前组、跳过已过期/临近过期的文件，再删当前组里真实存在的同码副本。 */
  const saved = loadFolder(storeId) || cfg
  saved.ownMainFileIds = [info.id]
  saved.mainFileIds = [info.id]
  saved.mainFileId = info.id
  saved.mainUpdatedAt = Date.now()
  saved.mainDirty = false
  delete saved.pendingMainRetry
  delete saved.pendingMainRetryAt
  saved.mainMembers = pack.members
  /* 主文件里把创建者身份落回本机：下次上传/合并不用再猜自己是店主还是共管 */
  if (pack.groupOwner && pack.groupOwner.code) {
    saved.groupOwnerCode = pack.groupOwner.code
    saved.groupOwnerRole = pack.groupOwner.role || roleOfCode(pack.groupOwner.code)
    saved.groupOwnerSince = Number(pack.groupOwner.since) || 0
  }
  saved.activated = true
  saveFolder(storeId, saved)
  dataLog('主文件登记完成', {
    storeId, code, writerRole: pack.writer && pack.writer.role, policy: pack.policy,
    members: Object.keys(pack.members || {}).length,
    fileId: info.id, name, bytes: JSON.stringify(pack).length
  })
  return { file: info, name, pack }
}

/** 读分组里的所有主文件副本；下载接口无 CORS 时 blocked=true，不阻断本机写主文件。 */
export async function readTempMainCopies (folder, opts = {}) {
  let list = []
  try { list = await listTempFiles(folder, { reason: opts.reason || '读主文件列表' }) } catch (e) {
    if (e && e.code === 'FOLDER_NOT_FOUND') return { copies: [], blocked: false }
    throw e
  }
  const skipIds = new Set(opts.skipIds || [])
  const skipCodes = new Set(opts.skipCodes || [])
  /* 分组最多 50 个文件，先全收再按成员码 + 设备分组；不能先切 20 个，否则可能漏掉最新那份。 */
  const mains = list.filter(f => isTempMainFile(f.name) && !skipIds.has(f.id)).slice(0, 50)
  const groups = new Map()
  const legacy = []
  for (const f of mains) {
    const parsed = parseMainFileName(f.name)
    if (!parsed || parsed.legacy || !parsed.code) { legacy.push(f); continue }
    if (skipCodes.has(parsed.code)) continue
    /* 【同人同设备】-成员码只代表身份，同一身份可能在多台设备各写一份。
       主文件按「成员码 + deviceId」分组：同一台设备只看它最新那份，
       不同设备各自读自己的最新，不会因为另一台设备写了新文件就把这台的历史全跳过。 */
    const deviceId = parsed.deviceId || ''
    const key = parsed.storeId + '/' + parsed.code + '/' + deviceId
    if (!groups.has(key)) groups.set(key, { storeId: parsed.storeId, code: parsed.code, deviceId, files: [] })
    groups.get(key).files.push(f)
  }
  /* 同一个成员码 + 同一台设备只读最新一份；最新那份下载失败，才回退历史副本。
     回退有上限，避免一个坏设备把整个目录几十份历史全打一遍。 */
  for (const group of groups.values()) {
    group.files.sort((a, b) => {
      const at = Number(a.createdAt) || 0
      const bt = Number(b.createdAt) || 0
      if (bt !== at) return bt - at
      return (Number(b.position) || 0) - (Number(a.position) || 0)
    })
  }
  const copies = []
  let blocked = false
  let fallbacks = 0
  const selected = []
  const fallbackMax = Number.isFinite(Number(opts.maxFallbacks))
    ? Math.max(0, Math.min(3, Number(opts.maxFallbacks)))
    : 2
  for (const group of groups.values()) {
    let used = null
    let usedFallback = false
    /* 先读最新。只有最新失败（下载、解析或结构校验失败）才回退到次新/更早；
       回退命中会记 fallback=true，便于现场看出“这次用的是历史副本”。 */
    const candidates = group.files.slice(0, 1 + fallbackMax)
    for (let i = 0; i < candidates.length; i++) {
      const f = candidates[i]
      try {
        /* reason 会进 [temp-data] 日志；同一 URL 会命中 tempfile 的正文缓存 */
        const text = await fetchTempFileText({ ...f, reason: i === 0 ? 'read-main' : 'read-main-fallback' })
        const raw = JSON.parse(String(text || '').replace(/^\uFEFF/, '').trim())
        const main = normalizeMain(raw)
        if (main) {
          copies.push(main)
          used = f
          usedFallback = i > 0
          if (usedFallback) fallbacks++
          break
        }
      } catch (e) {
        continue
      }
    }
    if (!used) blocked = true
    selected.push({
      code: group.code,
      deviceId: group.deviceId,
      files: group.files.length,
      used: used ? used.name : '',
      fallback: usedFallback
    })
    dataLog('主文件按成员码与设备取最新', {
      code: group.code,
      deviceId: group.deviceId,
      files: group.files.length,
      used: used ? used.name : '',
      fallback: usedFallback
    })
  }
  /* 旧文件名没有成员码：只在完全没有"成员码主文件"时才读（从老版本升级的一次性迁移），
     否则每次同步都会把历史备份成员一起并进来，成员人数、权限看起来忽多忽少。
     迁移时也只试最新 1 份。 */
  if (groups.size > 0) legacy.length = 0
  legacy.sort((a, b) => {
    const at = Number(a.createdAt) || 0
    const bt = Number(b.createdAt) || 0
    if (bt !== at) return bt - at
    return (Number(b.position) || 0) - (Number(a.position) || 0)
  })
  for (const f of legacy.slice(0, 1)) {
    try {
      const text = await fetchTempFileText({ ...f, reason: 'read-main-legacy' })
      const raw = JSON.parse(String(text || '').replace(/^\uFEFF/, '').trim())
      const main = normalizeMain(raw)
      if (main) copies.push(main)
    } catch (e) { blocked = true }
  }
  dataLog('读主文件完成', {
    folderId: folder && folder.folderId,
    mains: mains.length,
    memberDevices: groups.size,
    copies: copies.length,
    blocked,
    fallbacks,
    newestOnly: selected
  })
  return { copies, blocked }
}

/** 刷新本机主文件：先把分组里其他人的主文件按成员 key 合并进来，再写自己那份。 */
/** 同一成员同一设备可能开多个标签页，各自写出一份主文件；更新完只留这台设备最新的那份。
 *  不同设备各自保留自己的最新主文件，不能替对方删；删除前还要跳过已过期/临近过期的文件。 */
async function cleanupOwnMainCopies (folder, storeId, code, keepId, reason = '清理同成员旧主文件') {
  if (!folder || !folder.folderId || !code) return
  let list = []
  try { list = await listTempFiles(folder, { reason }) } catch (e) { return }
  const selfDevice = String(state.meta.deviceId || 'dev').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16)
  const victims = []
  for (const f of list) {
    if (!f.id || f.id === keepId || !isTempMainFile(f.name)) continue
    if (nearTempExpiry(f, undefined, folder.expiresAt)) continue
    const parsed = parseMainFileName(f.name)
    if (!parsed || parsed.legacy) continue
    if (parsed.storeId !== storeId || parsed.code !== code) continue
    if (String(parsed.deviceId || '') !== selfDevice) continue
    victims.push(f.id)
  }
  /* 并发删，且一次最多清 10 份，避免一个坏请求把整轮同步拖到超时 */
  await Promise.all(victims.slice(0, 10).map(id => deleteTempFile(folder, id).catch(() => {})))
}

export async function syncTempMainFile (folder, storeId, { mergeRemote = true, cleanupOwn = true } = {}) {
  if (!folder || !folder.folderId || !storeId) return null
  const cfg = loadFolder(storeId) || folder
  if (mergeRemote) {
    try {
      /* 【只读别人的】-合并前只读其它成员的最新主文件：
         · 跳过自己这个成员码：自己那份就是本机内存里的状态，读回旧备份会把刚删的单/改的价复活；
         · 跳过自己已知的主文件 id：同一份文件不再下载第二次；
         · 旧格式（文件名没成员码）只在"一个成员码主文件都没有"时读，避免每次都把历史备份翻出来。 */
      const remote = await readTempMainCopies(folder, {
        skipCodes: [tempMemberCode(storeId)],
        skipIds: cfg.ownMainFileIds || [],
        reason: '合并前读取其它成员主文件'
      })
      if (remote.copies.length) {
        /* 【主文件合并权】创建者合并所有人的主文件；成员只把创建者那份合并进来。
           这样成员端看到的成员列表来自创建者汇总后的主文件，而不是自己再并一遍别人的。 */
        const selfCode = tempMemberCode(storeId)
        const coordinator = isMemberCode(cfg.groupOwnerCode)
          ? cfg.groupOwnerCode
          : ((remote.copies.find(c => c.groupOwner && isMemberCode(c.groupOwner.code)) || {}).groupOwner || {}).code || OWNER_CODE
        const allowedCopies = selfCode === coordinator
          ? remote.copies
          : remote.copies.filter(c => {
              const writer = c.writer && c.writer.code
              return !writer || writer === coordinator
            })
        const merged = mergeMainCopies(allowedCopies)
        if (merged) {
          const next = { ...(cfg.mainMembers || {}) }
          for (const [code, mem] of Object.entries(merged.members || {})) {
            next[code] = mergeMember(next[code], mem)
          }
          cfg.mainMembers = next
          /* 读到别人的主文件时，把「云群组创建者」同步到本机：
             创建者负责合并所有人；其他成员只合并创建者的主文件。 */
          if (merged.groupOwner && merged.groupOwner.code) {
            cfg.groupOwnerCode = merged.groupOwner.code
            cfg.groupOwnerRole = merged.groupOwner.role || roleOfCode(merged.groupOwner.code)
            cfg.groupOwnerSince = Number(merged.groupOwner.since) || 0
          }
          /* 【规则发布】店主的规则谁改得晚谁生效：不再只看创建者那一份，
             从所有成员副本里挑 updatedAt 最新的 policy.business 应用到本机。 */
          try {
            const bestBiz = remote.copies
              .map(c => (c && c.policy && c.policy.business) || null)
              .filter(Boolean)
              .sort((x, y) => (Number(y.updatedAt) || 0) - (Number(x.updatedAt) || 0))[0] || null
            if (bestBiz) applyTempGroupPolicy({ policy: { business: bestBiz }, groupOwner: merged.groupOwner }, storeId)
          } catch (e) {}
          /* 主文件也带分组续期信息：旧组无法改标题时，成员读旧主文件也能拿到 next。
             只接受「不是当前组、且还没过期」的 next，避免自指/过期目标。 */
          const mf = merged.folder || {}
          if (mf.expiresAt && (!cfg.expiresAt || Number(mf.expiresAt) > Number(cfg.expiresAt))) {
            cfg.expiresAt = Number(mf.expiresAt)
          }
          const mn = mf.next && mf.next.folderId ? mf.next : null
          if (mn && mn.folderId !== cfg.folderId && (!mn.expiresAt || Number(mn.expiresAt) > Date.now())) {
            cfg.next = { ...mn }
          }
        }
      }
      if (remote.blocked) cfg.mainReadBlocked = true
      else delete cfg.mainReadBlocked
    } catch (e) {}
  }
  saveFolder(storeId, cfg)
  const written = await writeTempMainFile(folder, storeId)
  if (cleanupOwn && written && written.file && written.file.id) {
    await cleanupOwnMainCopies(folder, storeId, tempMemberCode(storeId), written.file.id, '清理同成员旧主文件')
  }
  return written
}

/** 店铺已经有分组时，刷新主文件；没有分组就安静跳过 */
export function refreshTempMainFile (storeId) {
  const tf = loadFolder(storeId)
  if (!tf) return Promise.resolve(null)
  return syncTempMainFile(tf, storeId).catch(e => null)
}

/** 复制/分享代理或共享链接前：确保有分组，生成 6 小时初始包，
 *  独立单文件上传，再把链接/到期时间写进主文件。新建代理时不再预传。 */
export async function uploadAgentLinkPack (agentId) {
  const agent = state.collections.agents.find(a => a.id === agentId)
  if (!agent) throw new Error('代理不存在')
  const storeId = agent.parentStoreId
  let tf = loadFolder(storeId)
  let created = false
  if (!tf) {
    tf = await createFolder({
      title: '83-' + (state.collections.stores.find(s => s.id === storeId)?.name || '店铺') + '-' + getTempConfig().folderExpiryHours + 'h',
      expiryHours: getTempConfig().folderExpiryHours
    })
    saveFolder(storeId, tf)
    created = true
  }
  const code = ensureAgentMemberCode(agent)
  /* 先把按钮的“正在上传代理包…”画出来，再开始同步提取；否则大店点下去像没反应。 */
  await new Promise(resolve => setTimeout(resolve, 30))
  const pack = exportAgentPack(agentId)
  if (!pack) throw new Error('代理包生成失败')
  const uploadedAt = Date.now()
  const packId = 'ip-' + code + '-' + uploadedAt.toString(36) + '-' + Math.random().toString(36).slice(2, 6)
  pack.packId = packId
  pack.uploadedAt = uploadedAt
  pack.exportedAt = pack.exportedAt || uploadedAt
  pack.targetStoreId = storeId
  pack.parentStoreId = storeId
  pack.storeRole = agent.permission === 'shared' ? 'shared' : 'agent'
  pack.audience = 'owner'
  /* 共享店主链接必须带 grant：对方如果是旧代理店/占位店，导入后才会从代理翻成共管；
     普通代理链接不带 grant，导入后仍然只能卖货。 */
  if (agent.permission === 'shared') {
    const st = state.collections.stores.find(s => s.id === storeId)
    const by = authPack() || {}
    pack.grant = {
      kind: 'role-grant',
      role: 'shared',
      storeId,
      agentId: agent.id,
      grantedByUserId: by.id || (st && st.ownerAuthUserId) || '',
      grantedByEmail: by.email || (st && st.ownerAuthEmail) || '',
      grantedAt: Date.now()
    }
  }
  /* 服务端最短只能存 1 小时；代理/共享店初始包默认 6 小时，靠包内 validUntil 判过期。 */
  const conf = getTempConfig()
  pack.initial = true
  pack.validUntil = uploadedAt + conf.initialValidMinutes * 60 * 1000
  pack.issuedFor = {
    memberCode: code,
    role: pack.storeRole,
    expectedAuthUserId: agent.authUserId || '',
    expectedEmail: agent.authEmail || '',
    issuedAt: uploadedAt
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16)
  const name = '83-agentlink-' + agent.code + '-' + code + '-' + stamp + '.json'
  /* 大店（几万单）序列化本身要几百毫秒：丢给同步线程做，避免点「复制代理链接」时页面卡住 */
  const packText = await stringifyAsync(pack)
  dataLog('代理包已序列化', { storeId, agentCode: agent.code, bytes: packText.length, counts: pack.counts || null })
  const file = new File([packText], name, { type: 'application/json' })
  const fileInfo = await uploadStandaloneFile(file, { expiryHours: conf.initialFileExpiryHours })
  if (!fileInfo || !fileInfo.id) throw new Error('上传返回里没有文件 id')
  dataLog('生成初始包', { storeId, agentCode: agent.code, memberCode: code, fileId: fileInfo.id, name, validUntil: pack.validUntil, expiresAt: fileInfo.expiresAt })
  const initial = {
    packId,
    downloadUrl: fileInfo.downloadUrl,
    fileId: fileInfo.id,
    expiresAt: fileInfo.expiresAt || (uploadedAt + conf.initialFileExpiryHours * 3600 * 1000),
    validUntil: pack.validUntil,
    uploadedAt,
    issuedFor: pack.issuedFor
  }
  tf.initialPacks = { ...(tf.initialPacks || {}), [code]: initial }
  tf.mainMembers = { ...(tf.mainMembers || {}) }
  setMainMember(tf.mainMembers, code, { initialPack: initial })
  saveFolder(storeId, tf)
  /* 主文件更新：不再 list 分组，直接覆盖本机那份；2 条主文件请求 + 1 条初始包 */
  await writeTempMainFile(tf, storeId)
  return { folder: tf, file: fileInfo, name, created, initialPack: initial }
}

/** 初始包领取校验：未登录先 pending，登录后绑定；身份不匹配直接拒绝。 */
function checkIssuedFor (pack) {
  const issued = pack && pack.issuedFor
  if (!issued) return { ok: true, pending: false }
  const auth = authPack() || {}
  const uid = auth.id || ''
  const email = auth.email || ''
  if (!uid && !email) return { ok: true, pending: true }
  if (issued.expectedAuthUserId && uid && issued.expectedAuthUserId !== uid) {
    return { ok: false, reason: '初始包是发给另一个账号的，请让店主重新生成' }
  }
  if (issued.expectedEmail && email && issued.expectedEmail !== email) {
    return { ok: false, reason: '初始包是发给另一个邮箱的，请让店主重新生成' }
  }
  return { ok: true, pending: false }
}

/* ---------------- 存储体检 ---------------- */

/** 存储体检：每个库多大、库里每个集合多大（含"历史配置档残留库"） */
export async function storageDetail () {
  const cur = currentDbName()
  return dbBreakdown(cur)
}

/**
 * 【体积】-重建当前库：IndexedDB 删数据不会缩文件
 * 问题：反复"恢复示例""导入覆盖""清空数据"之后，库文件只会涨不会落 ——
 *      实际数据只有 286KB，浏览器却可能报 2.6MB（删掉的记录只标记为空洞，页面不回收）。
 * 做法：把当前数据整份读进内存 → 关连接 → 删掉这个库 → 重新开一个空库 → 写回去。
 *      eg: 陆续导过 5 次大包后文件到 2.6MB → 重建后回到 300KB 上下
 * 安全：删之前数据已经在内存 snapshot 里；中途失败会把这个 snapshot 写进新库，不会丢数据。
 */
/**
 * 【体积】-重建全过程回调：界面靠它画全屏进度
 * onStep(step, pct, text) —— 步骤名 + 百分比 + 给用户看的一句话
 */
export async function rebuildDb (onStep) {
  const step = typeof onStep === 'function' ? onStep : () => {}
  /* 重建要按下所有店铺的行，懒加载时先把其它店分片读回来 */
  await ensureAllShardsLoaded()
  if (typeof indexedDB === 'undefined' || state.storageKind !== 'indexedDB') {
    throw new Error('当前不是 IndexedDB 存储，没有重建这一步')
  }
  const oldName = currentDbName()
  const pid = getOrCreateProfile().id
  /* 新库用另一个名字：old 一直不动，写全并校验通过才切指针 —— 中途崩了也不会丢数据 */
  const newName = baseDbName(pid) + '__n' + Date.now().toString(36)
  const plain = v => JSON.parse(JSON.stringify(v))
  step(1, 10, '正在把内存里的数据打包')
  const snap = {
    collections: plain(state.collections),
    settings: plain(state.settings),
    meta: plain(state.meta)
  }
  step(2, 25, '正在把数据写进一个新库（旧库原地不动）')
  await closeAllShards()
  await initStorage({ dbName: newName })
  setShardBase(newName)
  ROW_COLLECTIONS.forEach(n => { rowIndex[n] = new Map() })
  SHARD_COLLECTIONS.forEach(n => { storeKeySets[n] = new Map() })
  const names = COLLECTIONS.slice()
  try {
    for (let i = 0; i < names.length; i++) {
      const name = names[i]
      step(3, 25 + Math.round((i / names.length) * 45), '正在写入 ' + name + '（' + (i + 1) + '/' + names.length + '）')
      const rows = snap.collections[name] || []
      if (ROW_COLLECTIONS.includes(name) && SHARD_COLLECTIONS.includes(name)) {
        /* 分片集合：按店铺写进各自的库；没有店铺归属的行留主库 */
        const byStore = new Map()
        const mainRows = []
        rows.forEach(r => {
          const key = rowIdentity(name, r)
          if (!key) return
          const sid = rowStoreOf(r)
          if (!sid) { mainRows.push([rowKeyOf(name, key), r]); return }
          let list = byStore.get(sid)
          if (!list) { list = []; byStore.set(sid, list) }
          list.push([rowKeyOf(name, key), r])
        })
        for (const [sid, list] of byStore.entries()) {
          for (let j = 0; j < list.length; j += WRITE_CHUNK) await shardWriteMany(sid, list.slice(j, j + WRITE_CHUNK))
        }
        if (mainRows.length) await storage.writeMany(mainRows)
        primeRowCache(name, rows)
      } else if (ROW_COLLECTIONS.includes(name)) {
        const keyed = rows.map(r => [rowIdentity(name, r), r]).filter(([k]) => k)
        if (keyed.length) {
          for (let j = 0; j < keyed.length; j += WRITE_CHUNK) {
            await storage.writeMany(keyed.slice(j, j + WRITE_CHUNK).map(([k, r]) => [rowKeyOf(name, k), r]))
          }
        }
        primeRowCache(name, rows)
      } else {
        await storage.write(name, rows)
      }
    }
    step(4, 74, '正在校验条数与设置')
    /* 校验：条数对不上就回滚，绝不去动旧库 */
    for (const name of names) {
      const rows = snap.collections[name] || []
      let got = 0
      if (ROW_COLLECTIONS.includes(name) && SHARD_COLLECTIONS.includes(name)) {
        const mainRows = rows.filter(r => !rowStoreOf(r))
        if (mainRows.length) got += (await storage.listKeys(name + ':')).length
        const byStore = new Map()
        rows.forEach(r => { const sid = rowStoreOf(r); if (sid) byStore.set(sid, (byStore.get(sid) || 0) + 1) })
        for (const [sid, count] of byStore.entries()) got += await shardCount(sid, name)
      } else if (ROW_COLLECTIONS.includes(name)) {
        const keys = await storage.listKeys(name + ':')
        got = keys.length
      } else {
        const stored = await storage.read(name)
        got = Array.isArray(stored) ? stored.length : 0
      }
      if (got !== rows.length) throw new Error('校验失败：' + name + ' 期望 ' + rows.length + ' 条，实际 ' + got + ' 条')
    }
    step(5, 82, '正在写回设置')
    await storage.write('settings', snap.settings)
    const meta = { ...snap.meta, lastRebuildAt: Date.now(), pendingDropDb: oldName }
    await storage.write('meta', meta)
    await storage.close()
    step(6, 92, '正在把指针切到新库')
    setDbOverride(pid, newName)
    setShardBase(newName)
    step(7, 100, '切换完成，刷新后就是新库')
    return { ok: true, newName, oldName }
  } catch (e) {
    /* 失败：删掉半成品新库，指针还没切，旧库原封不动 */
    try { await storage.close() } catch (err) {}
    try { await new Promise(r => { const q = indexedDB.deleteDatabase(newName); q.onsuccess = q.onerror = q.onblocked = () => r(1) }) } catch (err) {}
    try {
      const shardNames = await listShardDbNames(newName)
      for (const n of shardNames) await deleteDB(n)
    } catch (err) {}
    throw e
  }
}

/** 重建后遗留的旧库：下次启动时静默删掉（此时指针已经指向新库，旧库没有连接） */
async function dropPendingDb () {
  const name = state.meta && state.meta.pendingDropDb
  if (!name) return
  if (name === currentDbName()) return
  try {
    await closeAllShards()
    await new Promise(r => { const q = indexedDB.deleteDatabase(name); q.onsuccess = q.onerror = q.onblocked = () => r(1) })
    const oldShards = await listShardDbNames(name)
    for (const n of oldShards) await deleteDB(n)
    state.meta.pendingDropDb = ''
    touch('meta')
    await flush()
  } catch (e) { /* 删不掉下次再试 */ }
}

/** 清理非当前配置档的旧库（危险动作，界面上必须二次确认） */
export async function dropStaleDbs () {
  const cur = currentDbName()
  const r = await dropOtherDbs(cur)
  addLog('local', '清理历史库：删掉 ' + (r.dropped || 0) + ' 个旧库')
  return r
}

/**
 * 【体积】-压缩数据：把最容易膨胀的三类东西收一收
 *   1) 商品图：dataURL 超过 60KB 的重新压到 320px / jpeg 0.7（商品图本来只在列表里显示小图）
 *   2) 库存流水：只留 90 天（超过 4000 条再截断）
 *   3) 库存行：同一「商品 + 位置」重复的行只留最新一条（老版本或手改数据可能留下重复）
 * eg: 12 张 200KB 的商品图 → 12 张 30KB，直接省 2MB
 */
export async function compactData () {
  let savedImg = 0, imgCount = 0
  const list = state.collections.products || []
  for (const p of list) {
    const v = p.img || ''
    if (!v.startsWith('data:image') || v.length < 60000) continue
    try {
      const next = await shrinkImage(v, 320, 0.7)
      if (next && next.length < v.length) {
        savedImg += v.length - next.length
        p.img = next
        p.updatedAt = Date.now()
        imgCount++
      }
    } catch (e) { /* 压不动就跳过，不能因为一张图让整次压缩失败 */ }
  }
  if (imgCount) touch('products')

  /* 流水属于"追溯依据"，压缩时一律不动（只压图、合并重复库存行） */

  /* 库存行去重：按 商品|位置 分组，留 updatedAt 最新的 */
  const seen = new Map()
  let dup = 0
  ;(state.collections.stocks || []).forEach(r => {
    const k = r.productId + '|' + r.locType + '|' + r.locId
    const cur = seen.get(k)
    if (!cur) { seen.set(k, r); return }
    dup++
    if ((Number(r.updatedAt) || 0) > (Number(cur.updatedAt) || 0)) seen.set(k, r)
  })
  if (dup) {
    state.collections.stocks = Array.from(seen.values())
    touch('stocks')
  }

  await flush()
  const kb = Math.round(savedImg / 1024)
  addLog('local', '压缩数据：' + imgCount + ' 张图收小（省 ' + kb + ' KB）' + (dup ? '、合并重复库存行 ' + dup + ' 条' : ''))
  return { imgCount, savedKb: kb, dup }
}

/** 把 dataURL 重新画到 canvas 再导出，返回更小的 dataURL */
function shrinkImage (dataUrl, max, quality) {
  return new Promise((resolve, reject) => {
    const im = new Image()
    im.onload = () => {
      try {
        const scale = Math.min(1, max / Math.max(im.width, im.height))
        const cv = document.createElement('canvas')
        cv.width = Math.round(im.width * scale)
        cv.height = Math.round(im.height * scale)
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height)
        resolve(cv.toDataURL('image/jpeg', quality))
      } catch (e) { reject(e) }
    }
    im.onerror = () => reject(new Error('image-load-failed'))
    im.src = dataUrl
  })
}

/**
 * 【图片】-把本机已存的 dataURL 旧图迁到图床（用户手动点，带确认与进度）
 *   逐张串行上传（core/imgHost 内部已有 1s 间隔与限流处理），成功才替换成本地链接；
 *   失败的那张保持原样，绝不丢图。全部跑完再落库一次。
 * 返回 { total, done, failed, savedKb }，界面用来写完成提示。
 */
export async function migrateImagesToHost (onProgress) {
  const prods = (state.collections.products || []).filter(p => typeof p.img === 'string' && p.img.startsWith('data:image'))
  const hasAvatar = typeof state.settings.avatar === 'string' && state.settings.avatar.startsWith('data:image')
  const total = prods.length + (hasAvatar ? 1 : 0)
  if (!total) return { total: 0, done: 0, failed: 0, savedKb: 0 }

  let done = 0, failed = 0, saved = 0
  const runOne = async (read, write) => {
    const before = read()
    try {
      const url = await uploadToImgHost(await dataUrlToBlob(before))
      write(url)
      saved += Math.max(0, before.length - url.length)
      done++
    } catch (e) {
      failed++
    }
    if (onProgress) onProgress(done + failed, total, failed)
  }

  for (const p of prods) {
    await runOne(() => p.img, u => { p.img = u; p.updatedAt = Date.now() })
    /* 每 5 张先落一次库：万一中途断电，已传好的不会白费 */
    if ((done + failed) % 5 === 0) { touch('products'); await flush() }
  }
  if (hasAvatar) {
    await runOne(() => state.settings.avatar, u => { state.settings.avatar = u; state.settings.updatedAt = Date.now() })
  }
  touch('products', 'settings')
  await flush()
  addLog('local', '图片迁图床：成功 ' + done + ' 张、跳过 ' + failed + ' 张，省 ' + Math.round(saved / 1024) + ' KB')
  return { total, done, failed, savedKb: Math.round(saved / 1024) }
}

/* ---------------- 用户层：Authing 邮箱账号 ---------------- */

/**
 * 登录/退出后把账号写进 meta。
 * 【用户层】-authUserId 是 Authing 的 sub，导出任何数据包都会带上；
 * 登出只清账号层，本机账本一条不动，离线照样能开单。
 */
export function setAuthIdentity (user, opts = {}) {
  const id = user ? String(user.id || user.sub || user.email || '') : ''
  const email = user ? String(user.email || '') : ''
  if (!id && !email) return false
  state.meta.authUserId = id
  state.meta.authEmail = email
  state.meta.updatedAt = Date.now()
  /* 【归属】-自己的店打上创建者账号，导出整包/店铺包时都能追溯 */
  let tagged = false
  ;(state.collections.stores || []).forEach(st => {
    if (st.mine && !st.ownerAuthUserId) { st.ownerAuthUserId = id; st.ownerAuthEmail = email; tagged = true }
  })
  if (tagged) { touch('stores') }
  touch('meta')
  if (!opts.silent) {
    addLog('auth', opts.logout ? '退出账号' : '登录账号：' + (email || id))
  }
  flush()
  return true
}
export function clearAuthIdentity () {
  if (!state.meta.authUserId && !state.meta.authEmail) return true
  state.meta.authUserId = ''
  state.meta.authEmail = ''
  state.meta.updatedAt = Date.now()
  touch('meta')
  addLog('auth', '退出账号')
  flush()
  return true
}
/** 当前登录账号（没登录返回 null） */
export function currentAuth () {
  return (state.meta.authUserId || state.meta.authEmail)
    ? { id: state.meta.authUserId, email: state.meta.authEmail }
    : null
}

/* ---------------- 数据流转（JSON） ---------------- */

/** 导出：整包（店主/代理都能导，用来跨设备或交回店主） */
export async function exportBundle () {
  /* 全量导出必须把没加载的其他店铺分片也读回来 */
  await ensureAllShardsLoaded()
  return {
    app: 'stall-assistant',
    version: 3,
    kind: 'full',
    exportedAt: Date.now(),
    role: role.value,
    deviceId: state.meta.deviceId,
    /* 【用户层】-登录后把 Authing 用户唯一值带进包里，跨设备/交给别人都能追溯归属 */
    user: authPack(),
    from: { deviceId: state.meta.deviceId, userId: (authPack() || {}).id || '' },
    collections: state.collections,
    settings: state.settings,
    meta: state.meta
  }
}

/**
 * 导入并合并：返回合并报告
 * 规则见 core/merge.js —— 代理导入只让订单/挂单/日志生效。
 */
export async function importBundle (remote) {
  if (!remote || !remote.collections) throw new Error('文件不是有效的 83摊盈助手 JSON')
  await ensureAllShardsLoaded()
  const fromRole = (remote.meta && remote.meta.role) || remote.role || ROLE.OWNER
  const merged = mergeAll(
    { collections: state.collections, settings: state.settings, meta: state.meta },
    remote,
    { fromRole }
  )
  state.collections = merged.collections
  orderIndex.clear(); orderIndexLen = -1; ordersRev.value++
  stockMap = new Map(); stockMapRev = -1; stocksRev.value++
  state.collections.logs.sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))
  /* 设置是设备级偏好（主题/字号/语音），代理导入别人的店时不覆盖本机设置；
     店主自己合并时才按 updatedAt 合并。 */
  if (fromRole === ROLE.OWNER && merged.settings && merged.settings.updatedAt > (state.settings.updatedAt || 0)) {
    state.settings = { ...state.settings, ...merged.settings }
    touch('settings')
  }
  COLLECTIONS.forEach(n => dirty.add(n))
  assignCategoryStores()
  assignProductStores()
  ensureStoreCategories()
  flushAllShardsOnce()
  await flush()
  await cleanupOrphanShards()
  const text = reportText(merged.report)
  addLog('sync', '合并数据：' + text)
  return text
}

/* ---------------- 设备同步：同一个人的手机 ↔ 电脑 ----------------
   场景：两台上都是"我"，想让电脑上看到手机卖出的单子。
   和「导入并合并」不同，这里是【全量覆盖】——本机旧库整个被替掉，
   所以走的是一次性搬运，不是日常合并。合并语义留给 importBundle。
   ---------------------------------------------------------- */

/** 导出同步包：整包 + 同步元信息（哪台设备、什么时候、多少条），文件名用 .json */
export async function exportSyncPack () {
  const base = await exportBundle()
  const c = state.collections
  /* 【云群组随整机走】-「同步全部店铺和设置」不只是账本，还要把每家店绑定的云群组一起带走。
     同步到另一台设备后，当前店铺能直接续上原来的云群组，不用重新扫码/输码。
     ⚠ 配置里含 manageToken，等于这家店云群组的管理凭证，文件只给本人设备之间传。 */
  const cloudFolders = {}
  ;(c.stores || []).forEach(st => {
    const cfg = st && st.id ? loadFolder(st.id) : null
    if (cfg) cloudFolders[st.id] = cfg
  })
  return {
    ...base,
    kind: 'sync',
    cloudFolders,
    sync: {
      deviceId: state.meta.deviceId || '',
      syncedAt: Date.now(),
      /* 给用户看的规模，导入前能一眼判断"是不是空包" */
      counts: {
        products: (c.products || []).length,
        categories: (c.categories || []).length,
        stocks: (c.stocks || []).length,
        orders: (c.orders || []).length,
        warehouses: (c.warehouses || []).length,
        stores: (c.stores || []).length,
        agents: (c.agents || []).length,
        cloudStores: Object.keys(cloudFolders).length
      }
    }
  }
}

/**
 * 导入同步包：全量覆盖本机
 * 【同步规则】-覆盖：本机 collections 整个换成另一台设备的那份，不留本机旧数据
 *   eg: 手机导出 11 商品/6 订单 → 电脑导入后电脑也是 11 商品/6 订单，电脑原有数据不作保留
 * 设备级偏好（主题/字号/语音播报）不动，因为那是"这台设备上怎么显示"，不是"店里的数据"。
 */
export async function importSyncPack (remote) {
  if (!remote || !remote.collections) throw new Error('文件不是有效的 83摊盈助手同步包')
  /* 【入口校验】只有 kind=sync 的整机同步包才允许覆盖全部店铺。
     本店包 / 旧版 full 备份走错入口时，绝不能整机覆盖。 */
  if (String(remote.kind || '') !== 'sync') {
    throw new Error('这是本店包或普通备份，不能用「全部数据同步」覆盖整机；请用「导入店铺包」或对应的备份入口')
  }
  await ensureAllShardsLoaded()
  /* 【角色锁】-同步包是整包覆盖，但不能把代理设备覆盖成店主。
     代理身份由本机第一次导入时决定，整包只换数据，不换权限。 */
  const prevStore = state.collections.stores.find(s => s.id === state.meta.activeStoreId)
  const prevAgentId = state.viewAgentId || state.meta.agentId || ''
  const prevIsAgent = state.viewRole === ROLE.AGENT && !!(prevStore && prevStore.asAgent)
  /* 以空库做底合并：结果等于"完全采用对面那份"，同时补齐 schema 缺省字段 */
  const merged = mergeAll(
    { collections: {}, settings: {}, meta: {} },
    remote,
    { fromRole: ROLE.OWNER }
  )
  state.collections = merged.collections
  if (prevIsAgent) {
    const st = state.collections.stores.find(s => s.id === (prevStore && prevStore.id)) ||
      state.collections.stores.find(s => s.asAgent)
    if (st) {
      st.mine = false
      st.coManaged = false
      st.asAgent = true
      st.ownerAgentId = st.ownerAgentId || prevAgentId
    }
  }
  /* 身份相关：谁在用这台机器、当前店铺是哪家，跟着数据一起走，否则会指向不存在的店 */
  const remoteMeta = remote.meta || {}
  const remoteDev = (remote.sync && remote.sync.deviceId) || remoteMeta.deviceId || ''
  const me = state.meta.deviceId || 'local'

  /* 【归属】-同一台人的另一台设备：仓库/店铺的"主人"要跟着人走，不跟设备走。
     否则手机导进来以后，自己电脑上建的仓全变成"别人建的（dev-xxx）"，删仓、挂载都被权限拦住。 */
  if (remoteDev && remoteDev !== me) {
    state.collections.warehouses.forEach(w => {
      if (w.ownerId === remoteDev) { w.ownerId = me; w.updatedAt = Date.now() }
    })
    state.collections.stores.forEach(st => {
      if (st.sharedFrom === remoteDev) st.sharedFrom = me
    })
    state.collections.agents.forEach(a => {
      if (a.ownerDeviceId === remoteDev) a.ownerDeviceId = me
    })
  }

  /* 【同步规则】-设置也一起覆盖：主题、字号、头像、店名、播报这些是"我把这套界面带走"，
     用户要的是手机和电脑长得一模一样，所以同步包不再把设置留在本机。 */
  if (remote.settings) {
    state.settings = { ...state.settings, ...remote.settings, updatedAt: Date.now() }
    dirty.add('settings')
  }

  state.meta = {
    ...state.meta,
    activeStoreId: (prevIsAgent && prevStore)
      ? (state.collections.stores.find(s => s.id === prevStore.id) || {}).id || prevStore.id
      : (remoteMeta.activeStoreId || (merged.collections.stores[0] && merged.collections.stores[0].id) || ''),
    role: prevIsAgent ? ROLE.AGENT : ROLE.OWNER,
    agentId: prevIsAgent ? prevAgentId : '',
    lastSyncAt: Date.now(),
    lastSyncDevice: (remote.sync && remote.sync.deviceId) || remoteMeta.deviceId || ''
  }
  if (prevIsAgent) {
    state.viewRole = ROLE.AGENT
    state.viewAgentId = prevAgentId
  }
  /* 【云群组跟随】-同步包带着每家店的云群组凭证：逐店写回本机。
     没有凭证的店要清掉旧绑定，避免整机覆盖后还留着上一台设备的云群组。
     当前店铺的凭证写回后，立即触发一轮自动对账，做到“同步完就自动绑上”。 */
  const hasCloudPayload = !!(remote.cloudFolders && typeof remote.cloudFolders === 'object')
  const cloudFolders = hasCloudPayload ? remote.cloudFolders : {}
  if (hasCloudPayload) {
    const importedStoreIds = new Set((state.collections.stores || []).map(st => st.id))
    importedStoreIds.forEach(id => {
      const cfg = cloudFolders[id]
      if (cfg && cfg.folderId && cfg.manageToken) saveFolder(id, cfg)
      else clearFolder(id)
    })
  }
  const activeStoreId = state.meta.activeStoreId
  const activeCloud = !!(activeStoreId && cloudFolders[activeStoreId] && cloudFolders[activeStoreId].folderId)
  COLLECTIONS.forEach(n => dirty.add(n))
  dirty.add('meta')
  assignCategoryStores()
  assignProductStores()
  assignWarehouseOwners()
  assignAgentStores()
  pruneStockOps()
  backfillOrderCosts()
  ensureStoreCategories()
  flushAllShardsOnce()
  await flush()
  await cleanupOrphanShards()
  const c = state.collections
  const text = '覆盖为 ' + c.products.length + ' 商品 / ' + c.orders.length + ' 订单'
  addLog('sync', '设备同步（全量覆盖）：' + text)
  /* 当前店铺有云群组：同步完成立刻跑一轮自动对账（无 auto 模式时 run 会自行跳过） */
  if (activeCloud) {
    setTimeout(() => {
      import('./temp-auto').then(m => m.runTempAutoOnce(true)).catch(() => {})
    }, 0)
  }
  return text
}


/* ---------------- 数据流转总览（三种包，一个解析器） ----------------
   1) 同步包 kind=sync  —— 同一个人的手机 ↔ 电脑。整包，全量覆盖本机，连设置一起走。
   2) 店铺包 kind=store —— 只带「这一家店」：店铺 + 它挂载的仓库 + 商品 + 库存 + 订单 +
                           挂单 + 统计要用的日志。不带外观/头像/主题这些设备设置。
                           导入到别人设备上 = 把这家店交给他共管；导回自己设备 = 直接更新。
   3) 代理包 kind=agent —— 店铺包 + 代理身份，导入后是代理视角（看不到成本毛利、改不了商品库存）。
   三种包的顶层都有 collections，所以界面里一个导入入口就能吃下全部。
   ---------------------------------------------------------------- */

/**
 * 店铺范围快照：把一家店"用得上的数据"圈出来
 * 【范围】-店铺数据：店铺本身 + 它已挂载的仓库 + 本店商品 + 挂载仓里有货的共享商品
 *        + 与这些商品相关的库存行 + 本店订单 + 本店挂单 + 本店日志 + 该店的代理
 *   eg: 「我的小摊」挂载了主仓 → 包里有 10 个自有商品、主仓 4 个共享商品、主仓库存行、
 *       本店 6 笔订单；没挂载的车库仓的货不进包。
 */
export function storeScopeData (storeId, extra) {
  /* extra：分片集合的覆盖行（按需只读这一家店的分片，见 exportStorePackReady）。
     不传就用内存里的全量（老调用方行为不变）。 */
  const c = extra ? { ...state.collections, ...extra } : state.collections
  const store = c.stores.find(s => s.id === storeId)
  if (!store) return null
  const whIds = (store.warehouseIds || []).filter(id => c.warehouses.some(w => w.id === id))
  const inScopeStock = s =>
    (s.locType === 'store' && s.locId === storeId) ||
    (s.locType === 'warehouse' && whIds.includes(s.locId))
  const inScopeStocks = c.stocks.filter(inScopeStock)
  const scopedIds = new Set(inScopeStocks.filter(s => r2(s.qty) !== 0).map(s => s.productId))
  const products = c.products.filter(p => p.storeId === storeId || scopedIds.has(p.id))
  const productIds = new Set(products.map(p => p.id))
  const catIds = new Set(products.map(p => p.cat).filter(Boolean))
  return {
    store: { ...store, warehouseIds: whIds },
    data: {
      stores: [store],
      warehouses: c.warehouses.filter(w => whIds.includes(w.id)),
      products,
      /* 只带这些商品的库存行，别家店的货不跟着跑 */
      stocks: inScopeStocks.filter(s => productIds.has(s.productId)),
      categories: c.categories.filter(cat => catIds.has(cat.id) || (cat.storeIds || []).includes(storeId)),
      orders: c.orders.filter(o => o.storeId === storeId),
      holds: c.holds.filter(h => h.storeId === storeId),
      logs: c.logs.filter(l => l.storeId === storeId),
      agents: c.agents.filter(a => a.parentStoreId === storeId),
      /* 库存流水也带：对方合并时靠它把两边的变动叠加（不能只比 updatedAt） */
      stockOps: (c.stockOps || []).filter(o => productIds.has(o.productId) && inScopeStock(o)),
      /* 杂费（摊位费/运费/水电…）是这家店的经营成本，导出/共管时不能丢，否则对方看到的净利是虚的 */
      expenses: (c.expenses || []).filter(e => !e.storeId || e.storeId === storeId)
    }
  }
}

/** 店铺包：交给别人共管 / 交回自己 */
/**
 * 【统一导出入口】本地下载 / 云导出二选一
 * --------------------------------------------------------------------------
 * 所有「库存 / 商品 / 经营分析 / 店铺包 / 同步包 / 代理授权包」都走这里：
 *   · 关闭云导出：和以前一样，浏览器直接下载；
 *   · 开启云导出：先上传 tempfile 独立文件（默认 1 小时），成功后在全局面板给下载链接。
 * 微信内置浏览器经常拦下载，云导出至少还能复制链接去系统浏览器打开。
 *
 * 返回值约定：
 *   { cloud:false, ok:true }      本地下载成功
 *   { cloud:false, ok:false }     本地下载被拦（调用方给提示）
 *   { cloud:true,  ok:true, ... } 云导出成功（结果面板已自动打开）
 *   { cloud:true,  ok:false }     云导出失败（结果面板显示原因，数据仍在本机）
 */
export async function saveExportFile ({ name, text, mime = 'text/csv;charset=utf-8', expiryHours = 1 } = {}) {
  if (!name || typeof text !== 'string') return { cloud: false, ok: false }
  if (!state.settings.cloudExport) {
    return { cloud: false, ok: downloadText(name, text, mime) }
  }
  beginCloudExport(name)
  try {
    let file
    try {
      file = new File([text], name, { type: mime })
    } catch (e) {
      file = new Blob([text], { type: mime })
      file.name = name
    }
    /* tempfile 服务端最小 1 小时；这里固定默认 1 小时，和界面文案一致。 */
    const info = await uploadStandaloneFile(file, { expiryHours: Math.max(1, Number(expiryHours) || 1) })
    if (!info || !info.id || !info.downloadUrl) throw new Error('上传成功但没有拿到下载链接')
    const expiresAt = Number(info.expiresAt) || (Date.now() + 60 * 60 * 1000)
    /* 【链接口径】-给用户看的下载链接统一走 8-3.de5.net/dl/ 跳板，
       真实 tempfile 地址仍留在 info.downloadUrl 里给自动同步/拉包用。 */
    finishCloudExport({ name, url: publicDownloadUrl({ ...info, name }), size: info.size || 0, expiresAt })
    return { cloud: true, ok: true, info }
  } catch (e) {
    const message = (e && e.message) ? e.message : '网络不通或临时文件服务不可用'
    failCloudExport(message)
    return { cloud: true, ok: false, error: message }
  }
}

/**
 * 导出二进制文件（xlsx 等）。和 saveExportFile 同一套「本机下载 / 云导出」两条路，
 * 只是内容从字符串换成字节，云导出照样上传成临时链接。
 */
export async function saveExportBytes ({ name, bytes, mime = 'application/octet-stream', expiryHours = 1 } = {}) {
  if (!name || !bytes) return { cloud: false, ok: false }
  if (!state.settings.cloudExport) {
    return { cloud: false, ok: downloadBytes(name, bytes, mime) }
  }
  beginCloudExport(name)
  try {
    let file
    try {
      file = new File([bytes], name, { type: mime })
    } catch (e) {
      file = new Blob([bytes], { type: mime })
      file.name = name
    }
    const info = await uploadStandaloneFile(file, { expiryHours: Math.max(1, Number(expiryHours) || 1) })
    if (!info || !info.id || !info.downloadUrl) throw new Error('上传成功但没有拿到下载链接')
    const expiresAt = Number(info.expiresAt) || (Date.now() + 60 * 60 * 1000)
    finishCloudExport({ name, url: publicDownloadUrl({ ...info, name }), size: info.size || 0, expiresAt })
    return { cloud: true, ok: true, info }
  } catch (e) {
    const message = (e && e.message) ? e.message : '网络不通或临时文件服务不可用'
    failCloudExport(message)
    return { cloud: true, ok: false, error: message }
  }
}

export function exportStorePack (storeId, opts = {}, extra) {
  const scope = storeScopeData(storeId || (activeStore.value && activeStore.value.id), extra)
  if (!scope) return null
  const pack = {
    app: 'stall-assistant',
    version: 3,
    kind: 'store',
    exportedAt: Date.now(),
    from: { deviceId: state.meta.deviceId, storeName: scope.store.name, userId: (authPack() || {}).id || '' },
    user: authPack(),
    store: {
      ...storePayForPack(scope.store),
      /* 店铺创建者的用户层 id：共管/代理导入后能知道这家店是谁的 */
      ownerAuthUserId: scope.store.ownerAuthUserId || (authPack() || {}).id || ''
    },
    /* 导入端用它校验「这份包到底属于哪家店」，防止把 B 店的包导进 A 店 */
    targetStoreId: scope.store.id,
    /* 注意：故意不带 settings —— 头像、主题、字号、语音都是"这台设备怎么显示"，不随店走 */
    collections: scope.data,
    meta: { activeStoreId: scope.store.id, role: ROLE.OWNER, schemaVersion: 1 }
  }
  /* 自带条目数：导入端先核对数量，包被截断/被别的过滤器吃掉时立刻报错，
     不会悄悄只导入一半还以为成功。老包没有 counts，跳过校验。 */
  pack.counts = {
    products: (scope.data.products || []).length,
    stocks: (scope.data.stocks || []).length,
    orders: (scope.data.orders || []).length,
    holds: (scope.data.holds || []).length,
    logs: (scope.data.logs || []).length,
    stockOps: (scope.data.stockOps || []).length,
    expenses: (scope.data.expenses || []).length
  }
  /* 导出端先自检一遍：宁可这里报错，也不要传一个「只有条目数、没有内容」的空包给对方 */
  verifyPackBodies(pack)
  if (opts.grant) pack.grant = { ...opts.grant }
  return pack
}

/** 把一个代理包的数据改挂到店主的店上：
 *  代理本机的店 id 可能和店主店 id 不同，直接导入会在店主手机上多出一家
 *  「别人的代理店」，订单/库存也进不了本店统计。这里把包内所有本店维度的引用统一改成店主店 id。
 *  只改数据归属，不改代理身份（订单上的 agentId 原样保留，代理贡献照常算）。 */
export function retargetAgentPack (pack, ownerStoreId) {
  if (!pack || !pack.store || !ownerStoreId) return pack
  const from = String(pack.store.id || '')
  if (!from || from === ownerStoreId) return pack
  const c = pack.collections || {}
  ;['orders', 'holds', 'expenses', 'logs'].forEach(k => {
    c[k] = (c[k] || []).map(r => (r && r.storeId === from ? { ...r, storeId: ownerStoreId } : r))
  })
  ;['stocks', 'stockOps'].forEach(k => {
    c[k] = (c[k] || []).map(r => (r && r.locType === 'store' && r.locId === from ? { ...r, locId: ownerStoreId } : r))
  })
  c.stores = (c.stores || []).filter(x => x && x.id !== from)
  c.agents = (c.agents || []).map(a => (a && a.parentStoreId === from ? { ...a, parentStoreId: ownerStoreId } : a))
  /* 店名/挂载仓/归属都以店主本机为准：代理包里的店名是代理本机的名字，
     直接带过来会把「我的小摊」改成「代理测试店」，还会把店主挂的仓冲掉 */
  const keepStore = { ...pack.store, id: ownerStoreId, mine: false, parentStoreId: '' }
  delete keepStore.name
  delete keepStore.warehouseIds
  pack.store = keepStore
  pack.targetStoreId = ownerStoreId
  pack.parentStoreId = ''
  pack.retargetedFrom = from
  return pack
}

/** 导入前核对 pack.counts：数量对不上说明包在压缩/上传/下载过程中丢了内容。
 *  【关键】不只比数组长度，还要比「真正有内容的行」。
 *  有的手机 WebView 把包对象交给 Worker 克隆时，会把响应式数组的元素变成 null：
 *  数组长度仍然是 508，但 508 行全是空壳，长度校验照样通过，
 *  后面合并时读 o.id 就抛错 → 整个包被当成「没有新包」。 */
function verifyPackCounts (pack) {
  const cnt = pack && pack.counts
  if (!cnt) return
  const c = (pack && pack.collections) || {}
  const bad = []
  for (const k of Object.keys(cnt)) {
    const want = Number(cnt[k]) || 0
    const arr = Array.isArray(c[k]) ? c[k] : []
    const got = arr.filter(Boolean).length
    if (got < want) {
      bad.push(k + ' 应 ' + want + ' 条、有内容 ' + got + ' 条' + (arr.length !== got ? '（数组长度 ' + arr.length + '，其余是空壳）' : ''))
    }
  }
  if (bad.length) {
    throw new Error('数据包是空壳（' + bad.join('；') + '）。发送方导出时数据没带上，请让对方升级到最新版后重新上传一次')
  }
}

/** 导出自检：包里的条目不能是 null 空壳，否则上传上去对方也合并不了 */
function verifyPackBodies (pack) {
  const cnt = (pack && pack.counts) || {}
  const c = (pack && pack.collections) || {}
  const bad = []
  for (const k of Object.keys(cnt)) {
    const want = Number(cnt[k]) || 0
    if (!want) continue
    const arr = Array.isArray(c[k]) ? c[k] : []
    const got = arr.filter(Boolean).length
    if (got < want) bad.push(k + ' 应 ' + want + ' 条、有内容 ' + got + ' 条')
  }
  if (bad.length) throw new Error('导出数据不完整（' + bad.join('；') + '），本次没有上传；请重开应用再试')
}

/** 只读一家店的分片，给"导出一家店的全量包"用。
   以前导出前要先 ensureAllShardsLoaded（把所有店铺的订单/日志/流水全部读进响应式 state），
   店一多这一步就要几百毫秒甚至更久，收银正好卡在这时候。
   现在只读当前这家店的分片，读出来放在普通数组里（不进 Vue 响应式），
   主线程只多一份本店数据，别的店一行都不碰。 */
async function shardRowsForStore (storeId) {
  const maps = {}
  SHARD_COLLECTIONS.forEach(n => { maps[n] = new Map() })
  /* 1) 内存里已有的本店行优先（比如刚收的单还没落盘，不能漏） */
  for (const n of SHARD_COLLECTIONS) {
    for (const r of (state.collections[n] || [])) {
      const sid = rowStoreOf(r)
      if (sid && sid !== storeId) continue
      const k = rowIdentity(n, r)
      if (k) maps[n].set(k, r)
    }
  }
  /* 2) 缺的从这家店的分片补齐（不会覆盖内存里的行） */
  let shard = {}
  try { shard = await readShard(storeId) } catch (e) {
    console.warn('[shard] 导出前读分片失败', storeId, e)
  }
  for (const n of SHARD_COLLECTIONS) {
    for (const r of (shard[n] || [])) {
      const k = rowIdentity(n, r)
      if (k && !maps[n].has(k)) maps[n].set(k, r)
    }
  }
  const out = {}
  SHARD_COLLECTIONS.forEach(n => { out[n] = Array.from(maps[n].values()) })
  return out
}

/** 导出前确保「这家店」的数据是齐的：分片还没全读时只补这家店，已全读时直接用内存。
 *  返回的是拼好的 pack（同步等待一次分片读，通常几十毫秒，但不再全店全量扫描）。 */
let lastPackMode = ''
export function packLastMode () { return lastPackMode }
export async function exportStorePackReady (storeId, opts = {}) {
  const sid = storeId || (activeStore.value && activeStore.value.id)
  if (!sid) return null
  if (allShardsLoaded || !shardStorageOn()) {
    lastPackMode = 'memory'
    return exportStorePack(sid, opts)
  }
  lastPackMode = 'shard:' + sid
  const rows = await shardRowsForStore(sid)
  return exportStorePack(sid, opts, rows)
}

/** 店主主动把某个代理提升为共管：生成一份带 grant 的店铺包。
 *  普通店铺包不带 grant，代理导入后仍然是代理；只有店主点这个按钮生成的包才允许改角色。 */
export function grantAgentShared (agentId) {
  const agent = state.collections.agents.find(a => a.id === agentId)
  if (!agent) { tip('代理不存在', 'error'); return null }
  const st = state.collections.stores.find(s => s.id === agent.parentStoreId)
  if (!st || !st.mine) { tip('只有这家店的所有者能提升代理权限', 'error'); return null }
  const by = authPack() || {}
  const grant = {
    kind: 'role-grant',
    role: 'shared',
    storeId: st.id,
    agentId: agent.id,
    grantedByUserId: by.id || st.ownerAuthUserId || '',
    grantedByEmail: by.email || st.ownerAuthEmail || '',
    grantedAt: Date.now()
  }
  agent.permission = 'shared'
  agent.sharedAt = grant.grantedAt
  agent.updatedAt = grant.grantedAt
  touch('agents')
  const pack = exportStorePack(st.id, { grant })
  if (!pack) { tip('这家店导不出授权包', 'error'); return null }
  addLog('agent', '提升代理为共管：' + (agent.name || agent.code))
  refreshTempMainFile(st.id).catch(e => console.warn('[tempfile] 主文件刷新失败', e))
  return { pack, agent }
}

/** 店主收回共享授权：本机先降回代理；再生成一份 role-revoke 店铺包，
 *  对方导入后本地共管店会降成代理店（只读），不能继续改货。 */
export function revokeAgentShared (agentId) {
  const agent = state.collections.agents.find(a => a.id === agentId)
  if (!agent) { tip('共享店主不存在', 'error'); return null }
  const st = state.collections.stores.find(s => s.id === agent.parentStoreId)
  if (!st || !st.mine) { tip('只有这家店的所有者能收回共享授权', 'error'); return null }
  if (agent.permission !== 'shared') { tip('这个人当前不是共享店主', 'error'); return null }
  const by = authPack() || {}
  const grant = {
    kind: 'role-revoke',
    role: 'agent',
    storeId: st.id,
    agentId: agent.id,
    grantedByUserId: by.id || st.ownerAuthUserId || '',
    grantedByEmail: by.email || st.ownerAuthEmail || '',
    grantedAt: Date.now()
  }
  const pack = exportStorePack(st.id, { grant })
  agent.permission = 'agent'
  agent.sharedAt = 0
  agent.updatedAt = grant.grantedAt
  touch('agents')
  addLog('agent', '收回共享店主：' + (agent.name || agent.code))
  refreshTempMainFile(st.id).catch(e => console.warn('[tempfile] 主文件刷新失败', e))
  return { pack, agent }
}

/** 代理包：店铺包 + 代理身份（数据齐全但界面按代理权限显示） */
/** 代理包/店铺包里的店铺：带上店主已生效的收款码（店铺没单独设置时回落到店主通用码），
    代理端和共管店收银台才能显示店主的收款二维码 */
function agentStoreWithPay (store) {
  return storePayForPack(store)
}
function storePayForPack (store) {
  /* 只给"自己的店"兜底：别人的店用它自己的码，不能拿本机通用码顶替 */
  const canFallback = !!store.mine
  return {
    ...store,
    wechatQR: store.wechatQR || (canFallback ? (state.settings.wechatQR || '') : ''),
    alipayQR: store.alipayQR || (canFallback ? (state.settings.alipayQR || '') : ''),
    /* 折扣下限必须随店铺包走：老店铺记录还没写这个字段时，用店主当前的设置补上；
       代理端收银台按这个值卡折扣，不会因为包里缺字段退回自己的旧 8 折。 */
    minDiscount: Number(store.minDiscount) || (canFallback ? (Number(state.settings.minDiscount) || 8) : 8)
  }
}

export function exportAgentPack (agentId) {
  const agent = state.collections.agents.find(a => a.id === agentId)
  if (!agent) return null
  const scope = storeScopeData(agent.parentStoreId)
  if (!scope) return null
  const agentStore = agentStoreWithPay(scope.store)
  const pack = {
    app: 'stall-assistant',
    version: 3,
    kind: 'agent',
    exportedAt: Date.now(),
    from: { deviceId: state.meta.deviceId, storeName: scope.store.name, userId: (authPack() || {}).id || '' },
    user: authPack(),
    agent: { id: agent.id, name: agent.name, code: agent.code, parentStoreId: agent.parentStoreId, permission: agent.permission === 'shared' ? 'shared' : 'agent' },
    targetStoreId: scope.store.id,
    store: { ...agentStore, ownerAuthUserId: scope.store.ownerAuthUserId || (authPack() || {}).id || '' },
    collections: { ...scope.data, stores: [agentStore] },
    meta: { activeStoreId: agent.parentStoreId, role: ROLE.AGENT, agentId: agent.id, schemaVersion: 1 },
    /* 导入端核对条目数，代理包被截断时能立刻报错，而不是少一半数据还显示导入成功 */
    counts: {
      products: (scope.data.products || []).length,
      stocks: (scope.data.stocks || []).length,
      orders: (scope.data.orders || []).length,
      holds: (scope.data.holds || []).length,
      logs: (scope.data.logs || []).length,
      stockOps: (scope.data.stockOps || []).length,
      expenses: (scope.data.expenses || []).length
    }
  }
  verifyPackBodies(pack)
  return pack
}
/**
 * 代理交账包：代理把「自己在这一单店里干出来的活」交回给店主 / 共管店主。
 * 只带它自己的订单、挂单、日志、库存流水和店内库存快照；
 * 不带商品目录、成本、仓库、杂费 —— 那些是店主的底稿，不该由代理带回。
 * 店主导入后按代理包合并：新订单/流水并进来，库存用流水对账，不会覆盖商品和仓库。
 */
export function exportAgentSalesPack () {
  const st = activeStore.value
  const aid = (state.meta && state.meta.agentId) ||
    (agentProfile.value && agentProfile.value.id) || ''
  if (!st || !aid) return null
  const scope = storeScopeData(st.id)
  if (!scope) return null
  const agentStore = agentStoreWithPay(scope.store)
  const d = scope.data
  const mineOrder = o => o.agentId === aid
  const mineOp = o => o.operatorId === aid
  return {
    app: 'stall-assistant',
    version: 3,
    kind: 'agent',
    exportedAt: Date.now(),
    from: { deviceId: state.meta.deviceId, storeName: st.name, userId: (authPack() || {}).id || '' },
    user: authPack(),
    agent: (agentProfile.value || { id: aid }),
    store: agentStore,
    collections: {
      stores: [agentStore],
      warehouses: [],
      products: [],
      categories: [],
      stocks: d.stocks.filter(s => s.locType === 'store'),
      orders: d.orders.filter(mineOrder),
      holds: d.holds.filter(h => h.agentId === aid),
      logs: d.logs.filter(l => l.operatorId === aid),
      stockOps: d.stockOps.filter(mineOp),
      expenses: [],
      agents: []
    },
    meta: {
      activeStoreId: st.id,
      role: ROLE.AGENT,
      agentId: aid,
      schemaVersion: 1
    }
  }
}


/**
 * 自动同步专用「轻量合并」：只合当前这家店，不再 ensureAllShardsLoaded / flushAllShardsOnce。
 * --------------------------------------------------------------------------
 * 为什么单独写一份而不复用 importStorePack：
 *   1) importStorePack 上来就 ensureAllShardsLoaded()，多店用户每次自动同步都会把所有历史分片
 *      读进 Vue 响应式 state，几万单时就是明显的一卡；
 *   2) 它结尾 flushAllShardsOnce()，又会把所有店铺的分片全量对齐一遍；
 *   3) 自动同步只会把「同一家店」的包并回同一家店，角色/归属/成员码都不会变，
 *      没必要每次都跑一遍新店接入、代理换绑、身份切换那一整套。
 * 这里只做：校验 → Worker 里合并出差异行 → 主线程按 id 就地更新 → 只脏当前店 → 正常落盘。
 * 返回 null 表示「这家店/这个包不适合轻量路径」，调用方回退到完整 importStorePack。
 */
export async function importStorePackLight (remote) {
  const pack = remote && !remote.collections && remote.seed
    ? { kind: 'agent', collections: remote.seed.collections, meta: remote.seed.meta, agent: remote.agent }
    : remote
  if (!pack || !pack.collections) return null
  const kind = String(pack.kind || '')
  if (kind === 'sync' || kind === 'full') return null
  if (kind && kind !== 'store' && kind !== 'agent') return null
  /* 授权包/初始包/新店：走完整导入，别用轻量路径把角色或成员码漏掉 */
  if (pack.grant || pack.initial) return null
  const storeRec = pack.store || (pack.collections.stores && pack.collections.stores[0])
  if (!storeRec || !storeRec.id) return null
  const existing = state.collections.stores.find(s => s.id === storeRec.id)
  if (!existing) return null
  /* 只有 IndexedDB（按店分片）才走 Worker 读库；localStorage / 内存存储没有分片，必须走完整导入 */
  if (state.storageKind !== 'indexedDB' || typeof indexedDB === 'undefined') return null
  verifyPackCounts(pack)
  dataLog('导入店铺包(轻量)', { kind, storeId: storeRec.id, targetStoreId: pack.targetStoreId, role: pack.meta && pack.meta.role })
  const plan = await autoMergePlan({
    pack,
    storeId: existing.id,
    dbName: currentDbName(),
    shardBase: currentShardBase() || currentDbName(),
    deviceId: state.meta.deviceId || 'local'
  })
  /* Worker 起不来 / 超时：让调用方回退到原来的完整导入，功能不能坏 */
  if (!plan) return null
  const c = state.collections
  const affected = new Set()
  const keyOf = (name, row) => name === 'stocks'
    ? (row && row.productId + '|' + row.locType + '|' + row.locId)
    : String((row && row.id) || '')
  /* 【按 id 就地更新】-不整组替换：老对象引用保留，落盘时只写真正变化的那几行，
     否则 Worker 回传的新对象会让 lastRefs 全部失效，等于把整店重新 stringify 一遍。 */
  for (const name of COLLECTIONS) {
    if (name === 'stores') continue
    const rows = (plan.upserts && plan.upserts[name]) || []
    if (!rows.length) continue
    const arr = c[name] || (c[name] = [])
    const byKey = new Map()
    for (const r of arr) {
      const k = keyOf(name, r)
      if (k && !byKey.has(k)) byKey.set(k, r)
    }
    for (const row of rows) {
      const k = keyOf(name, row)
      if (!k) continue
      const old = byKey.get(k)
      if (old) {
        Object.assign(old, row)
        markRow(name, old)
      } else {
        arr.push(row)
        byKey.set(k, row)
      }
    }
    affected.add(name)
  }
  /* 店铺记录：只跟随名字/收款码/折扣下限/挂载仓，归属和角色永远以本机为准 */
  const storePatch = plan.store || {}
  if (storePatch.id === existing.id) {
    if (storePatch.name) existing.name = storePatch.name
    existing.placeholder = false
    const isAgentPack = kind === 'agent'
    if (!isAgentPack) {
      if (!existing.wechatQR && storePatch.wechatQR) existing.wechatQR = storePatch.wechatQR
      if (!existing.alipayQR && storePatch.alipayQR) existing.alipayQR = storePatch.alipayQR
      if (Number(storePatch.minDiscount) >= 1) existing.minDiscount = Number(storePatch.minDiscount)
      if (Array.isArray(storePatch.syncModes) && storePatch.syncModes.length) {
        existing.syncModes = storePatch.syncModes.filter(m => ['auto', 'manual', 'file'].includes(m))
        existing.syncMode = existing.syncModes.includes('auto') ? 'auto' : 'manual'
      }
    }
    if (Array.isArray(storePatch.warehouseIds)) {
      const valid = id => c.warehouses.some(w => w.id === id)
      existing.warehouseIds = [...new Set(storePatch.warehouseIds.filter(valid))]
    }
    existing.updatedAt = Date.now()
    affected.add('stores')
  }
  const report = plan.report || {}
  const text = '合并店铺「' + (existing.name || existing.id) + '」'
    + (report.added ? '：新增 ' + report.added + ' 条' : '')
    + (report.updated ? '，更新 ' + report.updated + ' 条' : '')
    + (report.reconciled ? '，按流水对账 ' + report.reconciled + ' 处库存' : '')
  addLog('sync', '导入店铺包（自动合并）：「' + (existing.name || existing.id) + '」'
    + (report.added || report.updated ? '新增 ' + (report.added || 0) + ' / 更新 ' + (report.updated || 0) : '无新增'))
  affected.add('logs')
  touch(...Array.from(affected))
  dataLog('轻量合并完成', { storeId: existing.id, counts: plan.counts, ms: plan.ms, report })
  return { ok: true, text, report, counts: plan.counts, ms: plan.ms }
}

/**
 * 导入店铺包 / 代理包
 * 【导入规则】-同店还是新店：
 *   · 本机已有同 id 的店（自己导自己，或这家店本来就归我/已经共管）→ 直接做一次数据更新：
 *     包里有的 id 以包里为准覆盖，本机独有的记录保留，不动"我的店"这个归属标记。
 *   · 本机没有这家店 → 建一家"共管店铺"挂进来（mine=false，coManaged=true），
 *     商品、仓库、订单、日志一起落地，切到这家店就能开始用。
 *   · 设备设置（头像/主题/字号/语音）一律不动。
 */
export async function importStorePack (remote, opts = {}) {
  /* 合并前需要本机所有店铺的数据都在内存里，否则全量落盘会误删别的分片 */
  await ensureAllShardsLoaded()
  /* 兼容老版代理数据包：{ agent, seed:{ collections } }
     用 let：下面「店主收代理包」会把 pack 重新挂到本店 id，const 会直接抛 TypeError */
  let pack = remote && !remote.collections && remote.seed
    ? { kind: 'agent', collections: remote.seed.collections, meta: remote.seed.meta, agent: remote.agent, settings: remote.seed.settings }
    : remote
  if (!pack || !pack.collections) throw new Error('这不是本程序导出的店铺数据包')
  /* 【入口校验】店铺包只吃 store / agent。整包（sync/full）如果走这里，
     会把一家店的数据当成店包合并，或者把全部店铺塞进一个店铺记录，必须走「导入全部数据」。 */
  const packKind = String(pack.kind || '')
  if (packKind === 'sync' || packKind === 'full') {
    throw new Error('这是「全部店铺」的同步包，请用「导入全部数据」入口，不能用「导入店铺包」入口')
  }
  if (packKind && packKind !== 'store' && packKind !== 'agent') {
    throw new Error('不认识的数据包类型：' + packKind + '，请确认文件是不是选错了')
  }
  /* 【店主收代理包】代理包明确 audience=owner 时，如果包头指向的是本机某家店主店，
     把数据改挂到那家店，避免多建一家「别人的代理店」、数据也进不了本店统计。 */
  if ((pack.storeRole === 'agent' || pack.storeRole === 'shared') && pack.audience === 'owner' && pack.store) {
    const parent = String(pack.parentStoreId || pack.store.parentStoreId || '')
    const ownerStore = parent ? state.collections.stores.find(x => x.id === parent && (x.mine || x.coManaged)) : null
    if (ownerStore && ownerStore.id !== pack.store.id) pack = retargetAgentPack(pack, ownerStore.id)
  }
  verifyPackCounts(pack)
  /* 【店铺 id 校验】包内 store / collections.stores / targetStoreId 必须指向同一家店；
     对不上说明包被改过或串了店，宁可拒绝也不要把 A 店订单写进 B 店。 */
  const declaredStoreId = String((pack.store && pack.store.id) || (pack.collections.stores && pack.collections.stores[0] && pack.collections.stores[0].id) || '')
  const targetStoreId = String(pack.targetStoreId || '')
  if (declaredStoreId && targetStoreId && declaredStoreId !== targetStoreId) {
    throw new Error('数据包里的店铺 id 对不上（' + targetStoreId + ' ≠ ' + declaredStoreId + '），可能选错了包或包已损坏')
  }
  dataLog('导入店铺包', { kind: pack.kind, storeId: declaredStoreId, targetStoreId: pack.targetStoreId, role: pack.meta && pack.meta.role, initial: !!pack.initial })
  /* 初始包防转发：带 issuedFor 时校验当前登录身份；未登录先按 pending 导入，登录后由成员码绑定。 */
  if (pack.initial && pack.validUntil && Date.now() > pack.validUntil) {
    throw new Error('初始包已过期：代理/共享链接只有 6 小时有效期，请让店主重新复制')
  }
  const issuedCheck = checkIssuedFor(pack)
  if (!issuedCheck.ok) throw new Error(issuedCheck.reason || '这个初始包不能在当前账号导入')
  /* 先判"这是不是代理包"：后面剥仓库、定归属都要用它，不能等店铺记录解析完再算 */
  const isAgentPack = pack.kind === 'agent' || (pack.meta && pack.meta.role === ROLE.AGENT)
  /* 【导入规则】-角色与数据分开：
     1. 角色由「第一次导入时的包类型」决定：代理包=代理，店铺包=共管；已存在的店
        永远保持本机原角色，后续导入全量店铺包也不会自动升级（除非带店主主动授权 grant）。
     2. 数据按全量合并：代理店也需要店主的商品/仓库/订单，权限仍由角色控制，界面只读。
     3. 代理包只保留它自己的代理身份，防止代理设备上出现别人的身份。 */
  const localOwner = state.meta.deviceId || 'local'
  const packOwner = (pack.from && pack.from.deviceId) || 'pack'
  let c = pack.collections
  let remap = {}
  const ownAgentId = (pack.agent && pack.agent.id) || (pack.meta && pack.meta.agentId) || ''
  if (isAgentPack) {
    c = {
      ...c,
      /* 【代理隔离】-代理之间各自独立：每个代理包只留它自己这一条身份，
         老包里把整店所有代理一起带进来的，导入时也在这里剥掉，不能互相切换 */
      agents: ownAgentId ? (c.agents || []).filter(a => a.id === ownAgentId) : []
    }
  }
  {
    const whs = (c.warehouses || []).map(w => ({ ...w }))
    whs.forEach(w => {
      if (!w.ownerId) w.ownerId = packOwner
      if (!w.originId) w.originId = (w.ownerId || packOwner) + ':' + w.id
      const origin = w.originId
      /* 【第一优先】按 originId 认仓：id 被换过也能认回原仓，避免同名仓重复挂载 */
      const twinByOrigin = state.collections.warehouses.find(x => originOf(x, localOwner) === origin)
      if (twinByOrigin) {
        remap[w.id] = twinByOrigin.id
        w.id = twinByOrigin.id
        if ((Number(twinByOrigin.updatedAt) || 0) > (Number(w.updatedAt) || 0)) w.updatedAt = twinByOrigin.updatedAt
        return
      }
      /* 【第二优先】老包没有 originId 时，用「主人 + 仓库名」认旧仓 */
      const twinByName = state.collections.warehouses.find(x =>
        (x.ownerId || localOwner) === w.ownerId && x.name === w.name
      )
      if (twinByName) {
        remap[w.id] = twinByName.id
        w.id = twinByName.id
        w.originId = originOf(twinByName, localOwner)
        if ((Number(twinByName.updatedAt) || 0) > (Number(w.updatedAt) || 0)) w.updatedAt = twinByName.updatedAt
        return
      }
      /* 同 id 但不同主人：给包里的仓换新 id，originId 仍保留包里的原始身份 */
      const clash = state.collections.warehouses.find(x => x.id === w.id && originOf(x, localOwner) !== origin)
      if (clash) {
        const nid = newId('w')
        remap[w.id] = nid
        w.id = nid
      }
    })
    const opRemap = {}
    const localOps = state.collections.stockOps || []
    const localOrigin = o => o.originId || ((o.deviceId || localOwner) + ':' + o.id)
    /* 【性能】-以前这里对每一条外来流水都扫一遍本地流水（find + some 两次），
       库存流水上千条时就是「平方级」比较：5000×5000 = 2500 万次，合并一次几百毫秒起步，
       正好卡在收银/切店的时候。改成先建两张索引表，按行 O(1) 查。 */
    const originIndex = new Map()
    const idIndex = new Map()
    for (const x of localOps) {
      const org = localOrigin(x)
      if (!originIndex.has(org)) originIndex.set(org, x)
      if (x.id && !idIndex.has(x.id)) idIndex.set(x.id, x)
    }
    const ops = (c.stockOps || []).map(o => {
      if (!o.originId) o.originId = (o.deviceId || packOwner) + ':' + o.id
      /* 同一 origin 的流水 = 同一件历史变动：id 换过也认回本地 id，避免重复叠加 */
      const twin = originIndex.get(o.originId)
      if (twin) {
        opRemap[o.id] = twin.id
        return { ...o, id: twin.id }
      }
      /* id 撞了但 origin 不同 = 两条不同设备的真实变动，保留两条，给导入的换新 id */
      if (idIndex.has(o.id)) {
        const nid = newId('so')
        opRemap[o.id] = nid
        return { ...o, id: nid }
      }
      return o
    })
    c = {
      ...c,
      warehouses: whs,
      stores: (c.stores || []).map(st => ({ ...st, warehouseIds: (st.warehouseIds || []).map(id => remap[id] || id) })),
      stocks: (c.stocks || []).map(st => (st.locType === 'warehouse' && remap[st.locId] ? { ...st, locId: remap[st.locId] } : st)),
      /* 【同步】-库存流水的仓库 id 必须跟库存行一起重映射，否则对账时按 locId 找不到流水，
         库存会退回"谁新用谁"，营业额和库存又对不上。 */
      stockOps: ops.map(o => (o.locType === 'warehouse' && remap[o.locId] ? { ...o, locId: remap[o.locId] } : o)),
      logs: (c.logs || []).map(l => ({
        ...l,
        warehouseId: l.warehouseId && remap[l.warehouseId] ? remap[l.warehouseId] : l.warehouseId,
        opIds: (l.opIds || []).map(id => opRemap[id] || id)
      }))
    }
    /* 包里单独放的那份 store 也要跟着重映射，否则新建店会指向旧 id（= 我家的仓库） */
    if (pack.store) pack.store = { ...pack.store, warehouseIds: (pack.store.warehouseIds || []).map(id => remap[id] || id) }
  }
  const storeRec = pack.store || (c.stores && c.stores[0])
  if (!storeRec || !storeRec.id) throw new Error('数据包里没有店铺信息')
  const rid = storeRec.id
  /* 【当前店铺校验】在「我的小摊」点导入，却选了另一家已有店铺的包：拒绝并说明，
     不让用户以为在更新本店。若是本机没有的新店（别人发来的共管包），允许新建，界面会给出确认。 */
  if (opts.expectStoreId && String(opts.expectStoreId) !== String(rid)) {
    const other = state.collections.stores.find(s => s.id === rid)
    if (other) {
      const cur = state.collections.stores.find(s => s.id === opts.expectStoreId)
      throw new Error('选错包了：这份包属于「' + (other.name || rid) + '」，当前在「' + ((cur && cur.name) || '当前店铺') + '」。请先切到那家店，或用「导入全部数据」')
    }
  }
  const prevActiveStoreId = state.meta.activeStoreId || ''
  const prevActivePlaceholder = !!(state.collections.stores.find(x => x.id === prevActiveStoreId) || {}).placeholder
  const prevActiveCfg = prevActiveStoreId ? loadFolder(prevActiveStoreId) : null

  const existing = state.collections.stores.find(s => s.id === rid)
  const isNew = !existing
  /* 【角色锁】-角色只由第一次导入决定；后续导入只合数据，不改权限。
     唯一的例外：店主主动生成的 grant 店铺包（role-grant / shared）。 */
  const grant = pack.grant && (pack.grant.kind === 'role-grant' || pack.grant.kind === 'role-revoke') ? pack.grant : null
  const grantShared = !!(grant &&
    grant.kind === 'role-grant' &&
    grant.role === 'shared' &&
    grant.storeId === rid &&
    existing &&
    existing.asAgent &&
    (!grant.agentId || !existing.ownerAgentId || grant.agentId === existing.ownerAgentId))
  /* 收回共享：只对"我本机是共管、不是自己店"的那家店生效，降为代理只读。 */
  const grantRevoke = !!(grant &&
    grant.kind === 'role-revoke' &&
    grant.role === 'agent' &&
    grant.storeId === rid &&
    existing &&
    !existing.mine &&
    existing.coManaged &&
    !existing.asAgent &&
    (!grant.agentId || !existing.ownerAgentId || grant.agentId === existing.ownerAgentId))
  let roleAfter = existing
    ? (existing.mine ? ROLE.OWNER : (existing.asAgent ? ROLE.AGENT : ROLE.OWNER))
    : ((isAgentPack && !(pack.agent && pack.agent.permission === 'shared')) ? ROLE.AGENT : ROLE.OWNER)
  if (grantShared) roleAfter = ROLE.OWNER
  if (grantRevoke) roleAfter = ROLE.AGENT
  const isLocalAgent = roleAfter === ROLE.AGENT
  const localAgentId = isLocalAgent
    ? ((existing && existing.ownerAgentId) || ownAgentId || (grantRevoke && grant.agentId) ||
       ((state.collections.agents.find(a => a.parentStoreId === rid) || {}).id) || '')
    : ''
  /* 代理本机只保留自己的代理身份；导入全量包也不把别人家的代理身份带进来 */
  if (isLocalAgent) {
    c = {
      ...c,
      agents: localAgentId ? (c.agents || []).filter(a => a.id === localAgentId) : []
    }
  }

  if (isNew) {
    /* 两种"别人的店"，权限不同，标记必须不一样：
       - asAgent=true：我只是这家店的代理（代理包导进来的），只能卖货，永远不能当店主管它
       - coManaged=true：店主把店交给我共管（店铺包导进来的），能改商品/库存/订单
       mine 一律 false：不是自己建的就永远不是自己的 */
    state.collections.stores.push({
      ...storeRec,
      mine: false,
      coManaged: roleAfter !== ROLE.AGENT,
      asAgent: roleAfter === ROLE.AGENT,
      ownerAgentId: roleAfter === ROLE.AGENT ? (ownAgentId || '') : '',
      sharedFrom: (pack.from && pack.from.deviceId) || '',
      placeholder: false,
      createdAt: Date.now(),
      updatedAt: Date.now()
    })
  } else {
    /* 自己的店 / 已共管的店 / 代理店：只有名字和仓库跟随包里更新，归属标记保持本机原样 */
    existing.name = storeRec.name || existing.name
    existing.placeholder = false
    if (grantShared) {
      /* 店主主动授权：只升不降，且只对原来就是代理的这家店生效 */
      existing.asAgent = false
      existing.coManaged = true
      existing.ownerAgentId = ''
      existing.permissionGrantedAt = grant.grantedAt || Date.now()
    }
    if (grantRevoke) {
      /* 店主收回共享：本机从共管降为代理，只能卖、不能改货。 */
      existing.asAgent = true
      existing.coManaged = false
      existing.ownerAgentId = grant.agentId || existing.ownerAgentId || ''
      existing.permissionRevokedAt = grant.grantedAt || Date.now()
    }
    /* 【收款码】-共管店第一次导入时包里带的是店主生效码；本机为空就补上，
       已经自己设置过的码不覆盖 */
    if (!isAgentPack) {
      if (!existing.wechatQR && storeRec.wechatQR) existing.wechatQR = storeRec.wechatQR
      if (!existing.alipayQR && storeRec.alipayQR) existing.alipayQR = storeRec.alipayQR
      /* 【店主策略跟随】-折扣下限和对账方式是店主定的店铺规则，不是设备偏好。
         代理/共管本机刷新店铺数据包时，必须把这两项一起更新，
         否则店主改了折扣或对账开关，代理端还停在第一次导入时的旧值。 */
      if (Number(storeRec.minDiscount) >= 1) existing.minDiscount = Number(storeRec.minDiscount)
      if (Array.isArray(storeRec.syncModes) && storeRec.syncModes.length) {
        existing.syncModes = storeRec.syncModes.filter(m => ['auto', 'manual', 'file'].includes(m))
        existing.syncMode = existing.syncModes.includes('auto') ? 'auto' : 'manual'
      }
    }
    /* 【归属】-挂载仓库：共管店要能看到"店主给这家店挂的仓库"（和店主看到的一样），
       否则店主新挂一个仓再导给我，我这边永远看不到货。
       做法是以包内为准：包里的挂载关系就是这家店此刻的事实，不再把本机私人仓并进来。
       代理包不会走到这里（代理包的 warehouseIds 在解析前就被清空了）。 */
    if (!isAgentPack && Array.isArray(storeRec.warehouseIds)) {
      /* 先按包内事实收口；merge 之后再统一过滤一次（见下方 storeNow） */
      existing.warehouseIds = [...new Set(storeRec.warehouseIds)]
    }
    existing.updatedAt = Date.now()
  }

  /* 数据合并（不是覆盖）：同 id 取 updatedAt 更新的那条，包里没有的本机记录照样保留，
     库存行按「商品 + 位置」去重 —— 和「导入并合并」同一套规则，见 core/merge.js。 */
  const merged = mergeAll(
    { collections: state.collections, settings: state.settings, meta: state.meta },
    { collections: c },
    { fromRole: ROLE.OWNER }
  )
  state.collections = merged.collections
  if (grantShared && grant.agentId) {
    const promoted = state.collections.agents.find(a => a.id === grant.agentId)
    if (promoted) {
      promoted.permission = 'shared'
      promoted.sharedAt = grant.grantedAt || Date.now()
      promoted.updatedAt = grant.grantedAt || Date.now()
    }
  }
  if (grantRevoke && grant.agentId) {
    const demoted = state.collections.agents.find(a => a.id === grant.agentId)
    if (demoted) {
      demoted.permission = 'agent'
      demoted.sharedAt = 0
      demoted.updatedAt = grant.grantedAt || Date.now()
    }
  }
  /* 【代理隔离】-合并时会把本机已有的代理身份也留下；代理本机只能有它自己，
     否则代理设备上会出现"能切换成别的代理"的身份列表。全量店铺包也一样。 */
  if (isLocalAgent) {
    state.collections.agents = localAgentId
      ? state.collections.agents.filter(a => a.id === localAgentId)
      : []
  }

  /* 店铺记录的归属标记不能被包里的覆盖掉：是不是"我的店"由本机说了算 */
  const storeNow = state.collections.stores.find(x => x.id === rid)
  if (storeNow) {
    if (existing) {
      storeNow.mine = existing.mine
      storeNow.coManaged = !!existing.coManaged
      storeNow.asAgent = !!existing.asAgent
      storeNow.ownerAgentId = existing.ownerAgentId || ''
      storeNow.sharedFrom = existing.sharedFrom || ''
    } else {
      storeNow.mine = false
      storeNow.coManaged = roleAfter !== ROLE.AGENT
      storeNow.asAgent = roleAfter === ROLE.AGENT
      storeNow.ownerAgentId = roleAfter === ROLE.AGENT ? (ownAgentId || '') : ''
      storeNow.sharedFrom = (pack.from && pack.from.deviceId) || ''
    }
    storeNow.name = storeRec.name || storeNow.name
    /* 初始包/代理包指定的成员码：落到店铺和代理身份上，后续主文件按同一个 key 合并 */
    const issuedCode = pack.issuedFor && isMemberCode(pack.issuedFor.memberCode) ? String(pack.issuedFor.memberCode).toLowerCase() : ''
    if (issuedCode && !isMemberCode(storeNow.memberCode)) storeNow.memberCode = issuedCode
    if (issuedCode && ownAgentId) {
      const ownAgent = state.collections.agents.find(a => a.id === ownAgentId)
      if (ownAgent && !isMemberCode(ownAgent.memberCode)) ownAgent.memberCode = issuedCode
    }
    /* 【用户层】-包里带了 Authing id 就记到这家店的创建者上（已有值不覆盖） */
    const packUserId = (pack.user && (pack.user.id || pack.user.sub)) || (pack.from && pack.from.userId) || ''
    if (packUserId && !storeNow.ownerAuthUserId) storeNow.ownerAuthUserId = packUserId
    const packEmail = (pack.user && pack.user.email) || ''
    if (packEmail && !storeNow.ownerAuthEmail) storeNow.ownerAuthEmail = packEmail
    if (!isAgentPack) {
      if (!storeNow.wechatQR && storeRec.wechatQR) storeNow.wechatQR = storeRec.wechatQR
      if (!storeNow.alipayQR && storeRec.alipayQR) storeNow.alipayQR = storeRec.alipayQR
    }
    /* 【挂载关系】-全量包里的挂载关系是"这家店当前的事实"；代理店也保留这份事实，
       但角色仍是代理，界面只读，不能建仓/挂仓。代理交账包不带仓库，不覆盖本机已有关系。 */
    if (Array.isArray(storeRec.warehouseIds)) {
      const valid = id => state.collections.warehouses.some(w => w.id === id)
      storeNow.warehouseIds = [...new Set((storeRec.warehouseIds || []).map(id => remap[id] || id).filter(valid))]
    }
    storeNow.updatedAt = Date.now()
  }
  /* 代理链接占位店只用于“还没有数据时先落脚”；真正的数据包进来后清掉，避免留下空店 */
  if (state.collections.stores.some(s => s.placeholder && s.id !== rid)) {
    state.collections.stores = state.collections.stores.filter(s => !s.placeholder || s.id === rid)
  }

  const agentId = isLocalAgent
    ? (localAgentId ||
       (state.collections.agents.find(a => a.parentStoreId === rid) || {}).id || '')
    : ''
  /* 先定身份，再钉当前店铺：applyIdentity 当店主时会把 activeStoreId 拉回"自己的店"，
     所以顺序必须是"先身份、后店铺"，否则导入完就跳回原来那家 */
  applyIdentity(agentId)
  /* 旧代理链接没有 sid 时，分组凭证可能存到了随机占位店 id；真正店铺 id 出来后把凭证迁过去，
     否则自动同步会在 activeStore 上找不到 folder 配置，表现成“代理没有自动上传”。 */
  if (prevActiveStoreId && prevActiveStoreId !== rid && prevActivePlaceholder) {
    if (prevActiveCfg && !loadFolder(rid)) saveFolder(rid, prevActiveCfg)
  }
  state.meta.activeStoreId = rid
  state.meta.role = isLocalAgent ? ROLE.AGENT : ROLE.OWNER
  state.meta.agentId = agentId
  writeLocalIdentity(agentId)
  state.meta.updatedAt = Date.now()

  COLLECTIONS.forEach(n => dirty.add(n))
  dirty.add('meta')
  assignCategoryStores()
  assignProductStores()
  assignWarehouseOwners()
  assignAgentStores()
  pruneStockOps()
  backfillOrderCosts()
  ensureStoreCategories()
  flushAllShardsOnce()
  await flush()

  const counts = {
    products: (c.products || []).length,
    orders: (c.orders || []).length,
    warehouses: (c.warehouses || []).length
  }
  const text = (isNew ? (isAgentPack ? '接入代理店铺「' : '接入共管店铺「') : '合并店铺「') + (storeRec.name || rid) + '」：'
    + counts.products + ' 商品 / ' + counts.orders + ' 订单 / ' + counts.warehouses + ' 仓库'
    + (merged.report && merged.report.added ? '（新增 ' + merged.report.added + ' 条，更新 ' + merged.report.updated + ' 条）' : '')
  addLog('sync', (isNew ? '导入店铺包（新建共管）：' : '导入店铺包（合并）：') + (storeRec.name || rid)
    + (pack.user && pack.user.email ? '（账号 ' + pack.user.email + '）' : ''))
  return text
}

/**
 * 清理一家店铺的全部痕迹（退出共管 / 退出代理时用）
 * 【清理范围】-删干净：
 *   1. 这家店自有的商品，以及这些商品在所有位置的库存行
 *   2. 这家店的订单、挂单、操作日志、它的代理记录
 *   3. 店铺记录本身
 *   4. 分类：去掉这家店的归属；一个店都不剩的分类才删（别的店还在用就留着）
 *   5. 仓库：退出后没有任何店铺挂着的仓库才删（别人还挂着的保留，里面的货不能跟着没了）
 *   eg: 共管店铺「城西摊」挂着主仓 w1（我的小摊也挂着）→ 退出时 w1 保留，
 *       只删「城西摊」的 3 个商品、2 笔订单和它自己的库存行；主仓里我自己的货一件不动。
 * 注意：这里只做数据删除，不动设备设置（头像/主题/字号）。
 */
function purgeStoreData (storeId, keepProductIds) {
  const keep = new Set(keepProductIds || [])
  const c = state.collections
  const st = c.stores.find(s => s.id === storeId)
  if (!st) return null
  const whIds = (st.warehouseIds || []).slice()
  const ownIds = c.products.filter(p => p.storeId === storeId).map(p => p.id)

  c.products = c.products.filter(p => p.storeId !== storeId)
  c.stocks = c.stocks.filter(s =>
    (!ownIds.includes(s.productId) || keep.has(s.productId)) && !(s.locType === 'store' && s.locId === storeId)
  )
  c.orders = c.orders.filter(o => o.storeId !== storeId)
  c.holds = c.holds.filter(h => h.storeId !== storeId)
  c.logs = c.logs.filter(l => l.storeId !== storeId)
  /* 【清理】-库存流水也要跟着走：只删商品/库存/订单，会留下几十万条指向已删商品的流水，
     数据包和本机库都白白变大（退出代理后体积不降反升就是这么来的）。 */
  const removedIds = new Set(ownIds.filter(id => !keep.has(id)))
  c.stockOps = (c.stockOps || []).filter(op =>
    op.storeId !== storeId &&
    !(op.locType === 'store' && op.locId === storeId) &&
    !removedIds.has(op.productId)
  )
  c.agents = c.agents.filter(a => a.parentStoreId !== storeId)
  /* 杂费是跟着店铺走的账：店删了，它的摊位费/运费记录一起走，不能留在别人店里 */
  c.expenses = (c.expenses || []).filter(e => e.storeId !== storeId)
  c.stores = c.stores.filter(s => s.id !== storeId)

  /* 分类：解除这家店的归属，没人认领了才整条删掉 */
  const stillUsed = new Set(c.products.map(p => p.cat).filter(Boolean))
  const catChanged = []
  c.categories = c.categories.filter(cat => {
    if (!Array.isArray(cat.storeIds)) return true
    const next = cat.storeIds.filter(id => id !== storeId)
    if (next.length !== cat.storeIds.length) catChanged.push(cat.id)
    cat.storeIds = next
    if (next.length) return true
    return stillUsed.has(cat.id)
  })

  /* 仓库：没别的店再挂着才清，连它的库存行一起 */
  const usedElsewhere = new Set()
  c.stores.forEach(s => (s.warehouseIds || []).forEach(id => usedElsewhere.add(id)))
  whIds.forEach(wid => {
    if (usedElsewhere.has(wid)) return
    c.warehouses = c.warehouses.filter(w => w.id !== wid)
    c.stocks = c.stocks.filter(s => !(s.locType === 'warehouse' && s.locId === wid))
  })

  /* 当前店铺回落到第一家还在的店 */
  const first = c.stores[0]
  state.meta.activeStoreId = first ? first.id : ''
  state.meta.updatedAt = Date.now()
  if (state.meta.agentId && !c.agents.some(a => a.id === state.meta.agentId)) {
    applyIdentity('')
    state.meta.agentId = ''
    writeLocalIdentity('')
  }
  return { products: ownIds.length, orders: (st && 1) || 0, name: st.name, cats: catChanged.length }
}

/**
 * 【规则】-删除自己建的店铺
 *   只有店铺所有人（mine === true）能删；共管店请用「退出」，代理店请用「退出代理」。
 * 【盘点】-删店前必须先把「店内库存」退回本店挂载的仓库：
 *   店一删，店里那堆货的账就没了（商品记录随店走），所以先让货回到仓里过一次账，
 *   每一步都写库存流水 + 一份日志，之后就算对不上也能查是谁在什么时候退了多少。
 *   没挂任何仓库就退不了货 → 直接拦下，提示先挂一个仓。
 * 退回目标仓的挑法：仓里已经有这款货的优先（同款归堆），没有就放挂载的第一个仓。
 * eg: 「城西夜市摊」店里 p13 剩 7 杯、挂着「备用仓 · 车库」→ 7 杯退回备用仓，再删这家店。
 */
export async function deleteStore (storeId) {
  if (!allow('store:write')) { tip('代理不能删店铺'); return false }
  await ensureAllShardsLoaded()
  const c = state.collections
  const st = c.stores.find(s => s.id === storeId)
  if (!st) { tip('找不到这家店'); return false }
  if (st.asAgent) { tip('这是别人的店（你只是代卖），请用「退出代理」', 'error'); return false }
  if (st.mine === false) { tip('这是共管店铺，只能用「退出」', 'error'); return false }
  /* 【规则】-必须留一家「自己建的店」：示例店、代理店、共管店都不算，
     否则删完连记账的地方都没有。 */
  const ownStores = c.stores.filter(x => x.mine !== false && !x.asAgent && !x.sample)
  if (ownStores.length <= 1 && ownStores.some(x => x.id === storeId)) {
    tip('这是你自己唯一一家店，删了就没地方记账了；先在「店铺与身份」建一家新的', 'error')
    return false
  }

  const whIds = (st.warehouseIds || []).filter(id => c.warehouses.some(w => w.id === id))
  const ownProducts = c.products.filter(p => p.storeId === storeId)
  const rows = c.stocks.filter(s => s.locType === 'store' && s.locId === storeId &&
    r2(s.qty) > 0 && ownProducts.some(p => p.id === s.productId))
  if (rows.length && !whIds.length) {
    tip('这家店还挂着 ' + rows.length + ' 款货，但没有可退的仓库：先去仓库页给它挂一个仓，把货退回去再删', 'error')
    return false
  }

  let movedLines = 0
  let movedQty = 0
  const movedNames = []
  rows.forEach(row => {
    const p = ownProducts.find(x => x.id === row.productId)
    if (!p) return
    const target = whIds.find(id => c.stocks.some(s => s.productId === p.id && s.locType === 'warehouse' && s.locId === id && r2(s.qty) > 0)) || whIds[0]
    if (!target) return
    const qty = r2(row.qty)
    const res = transferStock(c.stocks, p.id, { type: 'store', id: storeId }, { type: 'warehouse', id: target }, qty)
    if (!res.ok) return
    pushStockOp(p.id, 'store', storeId, -qty, 'return-out', target)
    pushStockOp(p.id, 'warehouse', target, qty, 'return-in', storeId)
    movedLines++
    movedQty = r2(movedQty + qty)
    movedNames.push(p.name + ' ' + fmtQty(qty, p.unit))
    const wh = c.warehouses.find(w => w.id === target)
    addLog('stock', '删除店铺前退仓：「' + st.name + '」→「' + (wh ? wh.name : target) + '」' + p.name + ' ' + fmtQty(qty, p.unit),
      { warehouseId: target, refId: p.id })
  })
  if (rows.length && !movedLines) { tip('货没能退回仓库，先检查挂载关系', 'error'); return false }

  /* 【规则】-退回仓库的货不能跟着店铺一起消失：
     把这些商品标成「寄存在仓库」（storeId 置空 + parked），删店时保留它们和仓库里那行库存。
     之后任何挂着这个仓的店都会在商品库里看到它们（共享商品），随时能再调出来卖。 */
  const parkedIds = []
  ownProducts.forEach(p => {
    const whRows = c.stocks.filter(s => s.productId === p.id && s.locType === 'warehouse' && r2(s.qty) > 0)
    if (!whRows.length) return
    p.storeId = ''
    p.parked = true
    p.updatedAt = Date.now()
    parkedIds.push(p.id)
  })
  if (parkedIds.length) touch('products')

  const info = purgeStoreData(storeId, parkedIds)
  if (!info) return false
  COLLECTIONS.forEach(n => dirty.add(n))
  dirty.add('meta')
  flushAllShardsOnce()
  await flush()
  /* 分片库整个删掉：订单/日志/流水的墓碑空间不会留在主库 */
  await deleteShard(storeId)
  addLog('store', '删除店铺「' + info.name + '」' + (movedLines ? '，' + movedLines + ' 款货（' + movedNames.join('、') + '）已退回仓库并寄存在库里' : ''))
  tip('已删除「' + info.name + '」' + (movedLines ? '，' + movedLines + ' 款货已退回仓库' : ''))
  return { ok: true, movedLines, movedQty, movedNames, parked: parkedIds.length }
}

/** 删除店铺前的预览：有多少款货要退、退到哪些仓、会删掉多少条数据 */
export function storeDeletePreview (storeId) {
  const c = state.collections
  const st = c.stores.find(s => s.id === storeId)
  if (!st) return null
  const whIds = (st.warehouseIds || []).filter(id => c.warehouses.some(w => w.id === id))
  const ownProducts = c.products.filter(p => p.storeId === storeId)
  const rows = c.stocks.filter(s => s.locType === 'store' && s.locId === storeId &&
    r2(s.qty) > 0 && ownProducts.some(p => p.id === s.productId))
  const value = r2(rows.reduce((sum, r) => {
    const p = ownProducts.find(x => x.id === r.productId)
    return sum + (p ? (Number(p.cost || 0) + Number(p.other || 0)) * r.qty : 0)
  }, 0))
  return {
    name: st.name,
    products: ownProducts.length,
    orders: c.orders.filter(o => o.storeId === storeId).length,
    holds: c.holds.filter(h => h.storeId === storeId).length,
    agents: c.agents.filter(a => a.parentStoreId === storeId).length,
    moveLines: rows.length,
    moveValue: value,
    warehouses: whIds.map(id => (c.warehouses.find(w => w.id === id) || {}).name).filter(Boolean)
  }
}

/** 退出共管店铺：这家店和它的数据整个从本机消失，像没来过一样 */
export async function leaveSharedStore (storeId) {
  await ensureAllShardsLoaded()
  const st = state.collections.stores.find(s => s.id === storeId)
  if (!st) { tip('找不到这家店'); return false }
  if (st.mine !== false) { tip('这是你自己建的店，不能「退出」，要删就删数据', 'error'); return false }
  if (st.asAgent) { tip('这是代理店铺，请用「退出代理」', 'error'); return false }
  const info = purgeStoreData(storeId)
  if (!info) return false
  COLLECTIONS.forEach(n => dirty.add(n))
  dirty.add('meta')
  flushAllShardsOnce()
  await flush()
  await deleteShard(storeId)
  addLog('store', '退出共管店铺：' + info.name)
  tip('已退出「' + info.name + '」，它的 ' + info.products + ' 个商品和数据都清掉了')
  return true
}

/** 退出代理：卸掉这个代理身份；如果这家店本来就是代理包导进来的（共管），连店一起清 */
export async function leaveAgent (agentId) {
  await ensureAllShardsLoaded()
  const agent = state.collections.agents.find(a => a.id === agentId)
  if (!agent) { tip('找不到这个代理'); return false }
  const st = state.collections.stores.find(s => s.id === agent.parentStoreId)
  const isOwnStore = st && st.mine !== false
  state.collections.agents = state.collections.agents.filter(a => a.id !== agentId)
  touch('agents')
  if (state.viewAgentId === agentId) {
    applyIdentity('')
    state.meta.agentId = ''
    writeLocalIdentity('')
  }
  /* 这家店不是我自己的，就是代理包带进来的 → 一起清掉，等于没接入过 */
  let purged = false
  if (st && !isOwnStore) { purgeStoreData(st.id); purged = true }
  COLLECTIONS.forEach(n => dirty.add(n))
  dirty.add('meta')
  flushAllShardsOnce()
  await flush()
  if (purged) await deleteShard(st.id)
  /* 【体积】-退出代理后大量删除只会写墓碑，IndexedDB 的 .log 反而暴涨。
     这里把剩下的数据重写进一个新库（校验通过才切指针），旧库下次启动静默删掉。 */
  if (purged && state.storageKind === 'indexedDB') {
    try { await rebuildDb() } catch (e) { /* 重建失败不影响已完成的清理，旧库仍然可用 */ }
  }
  addLog('agent', '退出代理：' + (agent.name || agentId))
  tip('已退出代理「' + (agent.name || '') + '」' + (st && !isOwnStore ? '，' + st.name + ' 的数据也清了' : ''))
  return true
}

/**
 * 去掉示例数据：把示例账本清空，只留一家空白店铺
 * 【清理范围】-只清业务数据：
 *   商品、分类、库存、订单、挂单、日志、代理、仓库全部清掉；
 *   头像 / 主题 / 字号 / 语音这些设备设置保留（那是"这台设备怎么显示"），
 *   店铺列表也只留一家「我的小摊」当容器，不然界面没有当前店铺会空掉。
 *   eg: 点一下 → 0 商品 / 0 订单 / 0 仓库 / 0 分类，店铺列表就一行「我的小摊」，可以开始录自己的货
 * 与「恢复示例数据」互为反向操作，随时能切回来。
 */
export async function clearDemoData () {
  const now = Date.now()
  const sid = newStoreId(state.meta.authUserId || (authPack() || {}).id)
  state.collections = emptyCollections()
  state.collections.stores = [{
    id: sid, name: state.settings.shopName || '我的小摊', role: 'owner',
    mine: true, coManaged: false, sharedFrom: '',
    minDiscount: Number(state.settings.minDiscount) || 8,
    warehouseIds: [], createdAt: now, updatedAt: now
  }]
  state.meta.activeStoreId = sid
  state.meta.role = ROLE.OWNER
  state.meta.agentId = ''
  state.meta.updatedAt = now
  applyIdentity('')
  writeLocalIdentity('')
  COLLECTIONS.forEach(n => dirty.add(n))
  dirty.add('meta')
  flushAllShardsOnce()
  skipShardLoad = true
  try { await flush() } finally { skipShardLoad = false }
  await cleanupOrphanShards()
  addLog('system', '清空示例数据')
}

/** 恢复示例数据（危险操作，界面会二次确认） */
export async function resetDemo () {
  const seed = seedData(state.meta.authUserId || (authPack() || {}).id)
  /* 【保留】-用户自己的空店不能被示例顶掉：把它挪到店铺列表最前，示例店跟在后面，
     当前店铺仍然停在用户自己的店上（示例只是给你看的）。 */
  const own = (state.collections.stores || []).find(s => s.mine !== false && !s.asAgent && !s.sample)
  state.collections = seed.collections
  if (own) {
    const kept = { ...own, warehouseIds: [], updatedAt: Date.now() }
    state.collections.stores = [kept, ...seed.collections.stores]
  }
  state.settings = { ...defaultSettings(), ...seed.settings, shopName: own ? own.name : seed.settings.shopName }
  state.meta = { ...state.meta, activeStoreId: own ? own.id : seed.meta.activeStoreId, role: ROLE.OWNER, agentId: '' }
  COLLECTIONS.forEach(n => dirty.add(n))
  dirty.add('settings'); dirty.add('meta')
  flushAllShardsOnce()
  skipShardLoad = true
  try { await flush() } finally { skipShardLoad = false }
  await cleanupOrphanShards()
  addLog('system', '恢复示例数据')
}

/* ---------------- 表格导入 ---------------- */

/** 解析文件 → 预览（不写库） */
export async function previewTable (file) {
  const { raw, kind } = await readTableFile(file)
  const head = findHeader(raw)
  if (!head) throw new Error('没认出表头：前 6 行里要同时有「商品名称」和「售价」')
  const rows = buildRows(raw, head.idx, head.map)
  return { kind, raw, headerIndex: head.idx, map: head.map, rows, fileName: file.name }
}

/**
 * 执行导入（owner only）
 * mode: merge=同名更新 / skip=跳过同名 / new=另建
 * fields: merge 时"允许被表格覆盖的字段"白名单，别的字段以本机为准。
 *   —— 一份表反复导入（比如每进一次货就导一次库存表）很容易把手工改过的价格、
 *      成本、低库存阈值冲掉，所以更新前先让用户勾清楚哪些字段听表格的。
 *   可选字段：price / cost / other / unit / step / cat / barcode / traceCode / lowStock / desc / img / stock
 *   eg: 只勾「售价 + 库存」再导一次旧表 → 价格和库存跟着表格走，
 *       描述、图片、条码、阈值仍然保持本机最后改过的样子
 *   新建商品不受白名单限制（新商品总得写全，否则建出来是空壳）。
 */
export function applyTableImport (preview, mode = 'merge', fields = null) {
  const ALL_FIELDS = ['price', 'cost', 'other', 'unit', 'step', 'cat', 'barcode', 'traceCode', 'lowStock', 'desc', 'img', 'stock']
  const picked = Array.isArray(fields) && fields.length ? fields : ALL_FIELDS
  const take = k => picked.includes(k)
  if (!allow('import:write')) { tip('代理模式不能导入商品'); return null }
  const store = activeStore.value
  const valid = preview.rows.filter(r => !r.errs.length)
  let created = 0, updated = 0, skipped = 0, splitBad = 0

  /** 分类：同名分类只认「本店可见的那条」，并把本店加进它的 storeIds
      —— 否则分类建出来挂在别的店名下，导入完本店分类栏里还是看不到。
      【二级分类】-父分类名一起传进来时，先确保父分类存在，再把子分类挂到它下面：
      导入「一级分类=胶带、二级分类=分装」不能建成两个一级分类。 */
  const ensureCat = (name, parentName = '') => {
    const n = String(name || '').trim() || '未分类'
    const sid = store ? store.id : ''
    const visible = x => !sid || !x.storeIds || !x.storeIds.length || x.storeIds.includes(sid)
    let parent = null
    const pn = String(parentName || '').trim()
    if (pn && pn !== n) parent = ensureCat(pn)
    const parentId = parent ? parent.id : ''
    /* 【单级分类】-文件里只写了「分装」这种二级名、没写父级时：
       如果本机已经有一个同名的二级分类（例如 胶带 → 分装），直接用它，
       不要再建一个同名的「一级 分装」，否则商品会落到一级，看起来像"二级没导进来"。
       同名二级不唯一时无法判断挂哪个父级，才退回建一级。 */
    if (!parentId) {
      const childMatches = state.collections.categories.filter(x =>
        x.name === n && x.parentId && visible(x)
      )
      if (childMatches.length === 1) {
        const c = childMatches[0]
        if (sid && Array.isArray(c.storeIds) && !c.storeIds.includes(sid)) {
          c.storeIds = [...c.storeIds, sid]
          c.updatedAt = Date.now()
        }
        return c
      }
    }
    let c = state.collections.categories.find(x =>
      x.name === n && (x.parentId || '') === parentId && visible(x)
    )
    if (!c) {
      c = {
        id: newId('c'), name: n, parentId,
        sort: state.collections.categories.length + 1,
        storeIds: sid ? [sid] : [], updatedAt: Date.now()
      }
      state.collections.categories.push(c)
    } else if (sid && Array.isArray(c.storeIds) && !c.storeIds.includes(sid)) {
      c.storeIds = [...c.storeIds, sid]
      c.updatedAt = Date.now()
    }
    return c
  }

  const made = []
  /* 【同名商品】-同名不等于同一件：这份 500 行表里有 90 行同名（410 个不同名称），
     旧逻辑只按 name 找本店商品，重复行会把第一款覆盖掉，最后只剩 410 个。
     现在商品身份按「条形码 → 追溯码 → 同名旧商品」依次匹配：
       · 条码/追溯码不同  → 是另一件货，必须新建一行；
       · 条码/追溯码相同  → 是同一条货再次导入，走更新；
       · 两者都没有      → 只能退回按名称匹配（和以前一致）。
     这样首次导入 500 行就是 500 个商品，原表再导一次也不会翻倍。 */
  const used = new Set()
  const seenIdentity = new Set()
  const idText = v => String(v == null ? '' : v).trim()
  const findExist = (r, sid) => {
    const barcode = idText(r.barcode)
    const trace = idText(r.traceCode)
    const pool = state.collections.products.filter(p => p.storeId === sid && !used.has(p.id))
    if (barcode) {
      const hit = pool.find(p => idText(p.barcode) === barcode)
      if (hit) return hit
    }
    if (trace) {
      const hit = pool.find(p => idText(p.traceCode) === trace)
      if (hit) return hit
    }
    const sameName = pool.filter(p => p.name === r.name)
    if (!barcode && !trace) return sameName[0] || null
    /* 有标识但没命中：如果店里同名旧商品本来就没条码/追溯码，认领它并补上标识，
       避免第一次导入漏了标识、第二次导入又凭空多出一个。 */
    return sameName.find(p => !idText(p.traceCode) && !idText(p.barcode)) || null
  }
  valid.forEach(r => {
    /* 只在「本店自有商品」里找：
       别的店的同名商品（包括挂在仓库里共享过来的）不能拿来更新，
       否则 app 会显示"更新了 N 条"，但本店商品库里什么都没有变。 */
    const sid = store ? store.id : ''
    const identity = idText(r.barcode) ? 'b:' + idText(r.barcode)
      : idText(r.traceCode) ? 't:' + idText(r.traceCode) : ''
    /* 同一份表里同一个条码/追溯码出现两次：第二行不重复建，按跳过处理 */
    if (identity && mode !== 'new') {
      if (seenIdentity.has(identity)) { skipped++; return }
      seenIdentity.add(identity)
    }
    const exist = mode === 'new' ? null : findExist(r, sid)
    if (exist && mode === 'skip') { skipped++; return }
    let p
    const isNewProduct = !exist || mode === 'new'
    if (exist && mode === 'merge') { p = exist; used.add(exist.id); updated++ } else {
      p = {
      id: newId('p'), name: '', price: 0, cost: 0, other: 0, unit: '件', step: 1, cat: '', barcode: '', traceCode: '', motif: 'tape',
      img: '', splitFrom: '', splitPer: 0, lowStock: 5,
      /* 新建商品落在当前店铺的商品库；之后切店不会跟着跑 */
      storeId: activeStore.value ? activeStore.value.id : '',
      createdAt: Date.now(), updatedAt: Date.now()
    }
      state.collections.products.push(p); created++
    }
    const cat = ensureCat(r.cat, r.catParent)
    /* 只在 B 里保留的旧值：更新时按白名单逐项决定要不要被表格覆盖 */
    const patch = { name: r.name, updatedAt: Date.now() }
    if (take('price')) patch.price = r2(r.price)
    if (take('cost')) patch.cost = isFinite(r.cost) ? r2(Math.max(0, r.cost)) : 0
    if (take('other')) patch.other = isFinite(r.other) ? r2(Math.max(0, r.other)) : 0
    if (take('unit')) patch.unit = r.unit || '件'
    if (take('step')) patch.step = isFinite(r.step) && r.step > 0 ? r.step : 1
    if (take('cat')) patch.cat = cat.id
    if (take('barcode')) patch.barcode = r.barcode || p.barcode || ''
    if (take('traceCode')) patch.traceCode = r.traceCode || p.traceCode || ''
    /* 低库存阈值：表格里没写就沿用商品原来的值，不硬盖成 5 */
    if (take('lowStock')) patch.lowStock = Number.isFinite(Number(r.lowStock)) ? Math.max(0, Number(r.lowStock)) : (p.lowStock ?? 5)
    if (take('desc')) patch.desc = r.desc || p.desc || ''
    if (take('img')) patch.img = r.img || p.img || ''
    /* 【导入规则】-白名单只管"更新"，不管"新建"：
       本地没有同名商品时，这张表就是它唯一的资料，字段再少也得全量落下来，
       否则新建出来的商品会出现"描述没导进来、图片没导进来"的空壳。 */
    if (isNewProduct) {
      patch.price = r2(r.price)
      patch.cost = isFinite(r.cost) ? r2(Math.max(0, r.cost)) : 0
      patch.other = isFinite(r.other) ? r2(Math.max(0, r.other)) : 0
      patch.unit = r.unit || '件'
      patch.step = isFinite(r.step) && r.step > 0 ? r.step : 1
      patch.cat = cat.id
      patch.barcode = r.barcode || ''
      patch.traceCode = r.traceCode || ''
      patch.lowStock = Number.isFinite(Number(r.lowStock)) ? Math.max(0, Number(r.lowStock)) : 5
      patch.desc = r.desc || ''
      patch.img = r.img || ''
    }
    Object.assign(p, patch)
    markRow('products', p)
    if (take('stock') && isFinite(r.stock) && store) {
      const before = qtyAt(state.collections.stocks, p.id, 'store', store.id)
      setQty(state.collections.stocks, p.id, 'store', store.id, r2(r.stock))
      pushStockOp(p.id, 'store', store.id, r2(r.stock) - before, 'import')
    }
    made.push({ row: r, product: p })
  })

  /* 分装关系第二轮再连，避免引用顺序问题 */
  made.forEach(m => {
    const src = (m.row.splitFrom || '').trim()
    if (!src || src === m.row.name) return
    const sid = store ? store.id : ''
    const target = state.collections.products.find(p => p.name === src && p !== m.product && p.storeId === sid)
    if (!target) { splitBad++; return }
    m.product.splitFrom = target.id
    m.product.splitPer = Math.max(2, m.row.splitPer || 2)
  })

  /* 导入完补一遍归属：分类要挂到本店、商品要认出自己的店，否则列表里看不到 */
  assignCategoryStores()
  ensureStoreCategories()
  touch('products', 'stocks', 'categories')
  const zeroStock = made.filter(m => Number(m.row.stock) === 0).length
  addLog('import', '导入表格：新增 ' + created + '、更新 ' + updated + (skipped ? '、跳过 ' + skipped : '') + (zeroStock ? '、0 库存 ' + zeroStock : '') + '（' + preview.fileName + '）')
  return { created, updated, skipped, splitBad, zeroStock }
}

export {
  templateCSV, productsToCSV, productsToTable, downloadText, downloadJSON, downloadBytes, parseCSV, toCSV, IMP_COLS,
  filterOrders, summarize, orderStats, storeQty, whQty, qtyAt, stockOverview, refillSuggestions,
  storageInfo, mergeAll, reportText
}
