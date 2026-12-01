/**
 * 云群组参数（可现场调）
 * --------------------------------------------------------------------------
 * 生产默认：自动同步 15 分钟一轮，上传和下拉之间隔 40 秒；
 * 云群组和主文件保留 48 小时；店铺包 1 小时；代理/共享店初始包 6 小时；
 * 手动上传/下拉之间也至少隔 40 秒。
 *
 * 改参数有两种方式：
 *   1) 页面控制台：stallTempConfig.set({ autoSyncMinutes: 15 })
 *   2) 直接改 localStorage: stall3:temp-config = {"autoSyncMinutes":15}
 * 所有读取都走 getTempConfig()，不需要重新构建。
 */
const KEY = 'stall3:temp-config'
const CONFIG_VERSION = 3

export const TEMP_CONFIG_DEFAULTS = {
  env: 'prod',
  /* 可选 Cloudflare Worker 反向代理根地址，如 https://xxx.workers.dev；
     留空=直连 tempfile，不影响现有使用。 Worker 失败会自动回退直连。 */
  proxyBase: '',
  /* 自动云对账总开关：默认开，现场调试需要临时关可在控制台 set({autoSyncEnabled:false}) */
  autoSyncEnabled: true,
  /* 自动上传/下拉一轮的间隔 */
  autoSyncMinutes: 15,
  /* 主文件到点更新间隔；和 auto 同频，但可单独调 */
  mainUpdateMinutes: 15,
  /* 自动同步里「先上传、再下拉」的间隔：给 tempfile 留出配额缓冲，不让请求挤在一起 */
  syncOpGapSeconds: 40,
  /* 手动上传/下拉两次操作之间至少隔多久；「立即对账」算一次完整操作，不拆开等 */
  manualIntervalSeconds: 40,
  /* 云群组过期时间（主文件随云群组同生命周期） */
  folderExpiryHours: 48,
  /* 店铺包等独立文件过期时间：1 小时，过期后重新导出一份 */
  packExpiryHours: 1,
  /* 代理/共享店初始包文件本体过期时间 */
  initialFileExpiryHours: 6,
  /* 初始链接业务有效期：和文件本体一致，应用导入时判过期 */
  initialValidMinutes: 360,
  /* 同步账本 / 续期检查，一般不用动 */
  ledgerSyncMinutes: 15,
  redirectCheckMinutes: 10
}

function clampNum (v, min, max, fallback) {
  const n = Number(v)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

/** 当前参数：默认 + localStorage 覆盖；坏值回退默认。 */
export function getTempConfig () {
  let saved = {}
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const j = JSON.parse(raw)
      if (j && typeof j === 'object') saved = j
    }
  } catch (e) {}
  const d = TEMP_CONFIG_DEFAULTS
  /* 【老配置迁移】-现场版曾把 5 分钟 / 1 小时写进 localStorage；
     v3.11.92 之前又沿用了「店铺包 48 小时 / 初始包 1 小时或 20 分钟」，
     这里把旧默认清掉，覆盖安装后直接落到新默认，避免旧值继续生效。 */
  if (saved._v !== CONFIG_VERSION) {
    if (Number(saved.autoSyncMinutes) === 5) delete saved.autoSyncMinutes
    if (Number(saved.mainUpdateMinutes) === 5) delete saved.mainUpdateMinutes
    if (Number(saved.folderExpiryHours) === 1) delete saved.folderExpiryHours
    if (Number(saved.packExpiryHours) === 48) delete saved.packExpiryHours
    if (Number(saved.initialFileExpiryHours) === 1) delete saved.initialFileExpiryHours
    if (Number(saved.initialValidMinutes) === 20) delete saved.initialValidMinutes
    saved._v = CONFIG_VERSION
    try { localStorage.setItem(KEY, JSON.stringify(saved)) } catch (e) {}
  }
  return {
    ...d,
    ...saved,
    proxyBase: String(saved.proxyBase == null ? d.proxyBase : saved.proxyBase).trim().replace(/\/+$/, ''),
    autoSyncEnabled: saved.autoSyncEnabled !== false,
    autoSyncMinutes: clampNum(saved.autoSyncMinutes, 1, 1440, d.autoSyncMinutes),
    mainUpdateMinutes: clampNum(saved.mainUpdateMinutes, 1, 1440, d.mainUpdateMinutes),
    syncOpGapSeconds: clampNum(saved.syncOpGapSeconds, 0, 600, d.syncOpGapSeconds),
    manualIntervalSeconds: clampNum(saved.manualIntervalSeconds, 0, 600, d.manualIntervalSeconds),
    folderExpiryHours: clampNum(saved.folderExpiryHours, 1, 168, d.folderExpiryHours),
    packExpiryHours: clampNum(saved.packExpiryHours, 1, 168, d.packExpiryHours),
    initialFileExpiryHours: clampNum(saved.initialFileExpiryHours, 1, 168, d.initialFileExpiryHours),
    initialValidMinutes: clampNum(saved.initialValidMinutes, 1, 1440, d.initialValidMinutes),
    ledgerSyncMinutes: clampNum(saved.ledgerSyncMinutes, 1, 1440, d.ledgerSyncMinutes),
    redirectCheckMinutes: clampNum(saved.redirectCheckMinutes, 1, 1440, d.redirectCheckMinutes)
  }
}

/** 合并保存参数；返回生效后的完整配置。 */
export function setTempConfig (patch = {}) {
  const next = { ...getTempConfig(), ...(patch || {}) }
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch (e) {}
  const cfg = getTempConfig()
  console.info('[临时配置] 参数已更新', cfg)
  return cfg
}

export function resetTempConfig () {
  try { localStorage.removeItem(KEY) } catch (e) {}
  console.info('[临时配置] 已恢复默认', getTempConfig())
  return getTempConfig()
}

/** 控制台入口：stallTempConfig.get() / set() / reset() */
export function installTempConfigConsole () {
  if (typeof window === 'undefined') return
  window.stallTempConfig = {
    get: getTempConfig,
    set: setTempConfig,
    reset: resetTempConfig,
    defaults: TEMP_CONFIG_DEFAULTS
  }
  console.info('[临时配置] 可用 stallTempConfig.get()/set()/reset() 调参数')
}
