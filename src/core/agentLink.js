/**
 * 代理链接生成
 * --------------------------------------------------------------------------
 * 代理端是同一个站点里的另一个页面（agent.html），店主把链接发给代理即可：
 *   agent.html?code=AG-8F2C               短链接：本机/同浏览器直接读共用数据
 *   agent.html?code=AG-8F2C&s=<快照>       带数据：换设备首次打开也能直接用
 * 快照带整本账：商品、库存、分类、店铺、代理、仓库、订单、挂单、日志。
 * 代理看到的是和店主同一套界面，历史单与统计要能对上，缺一份就会显示成「没有记录」。
 * 界面上代理看不到成本与毛利（showCost 开关），但数据本身要在，才能回流给店主合并。
 */

/** UTF-8 → base64url，链接里安全，不用再转义 */
function encodeSnap (obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj))
  let bin = ''
  bytes.forEach(b => { bin += String.fromCharCode(b) })
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** base64url → 对象（代理页首次打开时把链接里的快照落地） */
export function decodeSnap (str) {
  const b64 = String(str).replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return JSON.parse(new TextDecoder().decode(bytes))
}

/** 相对当前站点解析出代理页地址（兼容部署在子目录的情况）
 *  tf：当前供给店的 tempfile 分组 { folderId, manageToken }
 *  带上 f/t 后，代理打开链接会自动把分组凭证存到本机，不用再手抄。
 */
export function agentLink (code, base, tf, fileId, storeId) {
  const b = base || (typeof location !== 'undefined' ? location.href : 'http://localhost/')
  const url = new URL('agent.html', b)
  url.searchParams.set('code', code)
  if (tf && tf.folderId && tf.manageToken) {
    url.searchParams.set('f', tf.folderId)
    url.searchParams.set('t', tf.manageToken)
  }
  /* 店主复制链接时把代理包已经传到分组，这里只带文件 id；
     代理打开后能直接下载，不用再让店主另外发文件。 */
  if (fileId) url.searchParams.set('p', fileId)
  /* 新用户打开代理链接：先用这个店铺 id 建一个本地代理店占位，再等代理包落地 */
  if (storeId) url.searchParams.set('sid', storeId)
  return url.href
}

/** 带数据的长链接：首次给代理（尤其是换设备）时用 */
export function agentDataLink (code, bundle, base, tf, fileId, storeId) {
  if (!bundle) return null
  const c = bundle.seed.collections
  const parent = (bundle.agent && bundle.agent.parentStoreId) || (bundle.store && bundle.store.id) || ''
  const pack = {
    kind: 'agent',
    storeRole: 'agent',
    parentStoreId: parent,
    agent: bundle.agent,
    /* 首次落库要按“代理店”进来，不能仍带着店主的 mine:true */
    store: bundle.store ? { ...bundle.store, mine: false, coManaged: false, asAgent: true, ownerAgentId: bundle.agent && bundle.agent.id } : undefined,
    meta: { role: 'agent', agentId: (bundle.agent && bundle.agent.id) || '', activeStoreId: parent },
    collections: {
      categories: c.categories,
      products: c.products,
      stocks: c.stocks,
      agents: c.agents,
      stores: c.stores,
      warehouses: c.warehouses,
      orders: c.orders,
      holds: c.holds,
      logs: c.logs
    },
    settings: bundle.seed.settings
  }
  return agentLink(code, base, tf, fileId, storeId) + '&s=' + encodeSnap(pack)
}
