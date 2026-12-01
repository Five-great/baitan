/**
 * boot.html 的脚本：给「代理入口 HTML（本地文件）」当写库桥
 * --------------------------------------------------------------------------
 * 本地 HTML 的 file:// 页面不能直接写本站的 IndexedDB（不同源），
 * 但它可以 iframe 这个页面，再 postMessage 把数据递进来；
 * 于是「同源写库」这一步就由这里完成：
 *   收到 { type:'stall-boot', pack:<base64> } → 解码 → 逐集合写入 stall3 → 回 ok
 *
 * 安全性：只接受 stall-boot 这一种消息；写入的是整份数据覆盖（幂等），
 * 不会动别的键，也不会执行数据里的任何代码。
 */
import { initStorage, storage, addProfile, switchProfile, getOrCreateProfile, findProfileByAgentCode, findProfileWithAgentStore, dbNameForProfile } from '../api'
import { COLLECTIONS } from '../core/schema'

/** base64（UTF-8）→ 字符串 */
function fromBase64 (b64) {
  const bin = atob(String(b64 || ''))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

function say (text) {
  const el = document.getElementById('msg')
  if (el) el.textContent = text
}

window.addEventListener('message', async (event) => {
  const d = event.data || {}
  if (d.type !== 'stall-boot') return

  say('正在写入数据…')
  try {
    const pack = JSON.parse(fromBase64(d.pack))
    const seed = (pack && pack.seed) || {}
    const c = seed.collections || {}
    const agent = pack.agent || {}
    /* 入口 HTML 里的店铺还是店主视角的 mine:true；写进代理配置档前必须改成本机代理店，
       否则主程序会认不出这家店，又建空占位，表现为“数据被清掉、切不回自己的店”。 */
    const agentStore = agent.parentStoreId
      ? (c.stores || []).find(s => s.id === agent.parentStoreId)
      : null
    if (agentStore) {
      agentStore.mine = false
      agentStore.coManaged = false
      agentStore.asAgent = true
      agentStore.ownerAgentId = agent.id || ''
      agentStore.placeholder = false
      agentStore.updatedAt = Date.now()
    }

    /* 代理数据优先写进代理自己的配置档：每个配置档 = 独立的 IndexedDB，
       已存在「这家店 + 这个代理」时直接复用，不重写、不新建。 */
    const profileName = agent.name ? agent.name + '的店' : '代理店铺'
    const parentId = String(agent.parentStoreId || (agentStore && agentStore.id) || '')
    /* 【已存在就直接打开】-这台设备上如果已经有「这家店 + 这个代理身份」，
       不管它在当前配置档还是别的配置档，都不能再新建一个空档、也不能重写一遍数据。
       典型场景：店主自己打开过代理链接，店主账本里已经有这家店和代理记录；
       再打开入口 HTML 时应该回到那本账，而不是切到一个没有自己店铺的新档。 */
    try {
      const existing = await findProfileWithAgentStore({ code: agent.code, parentStoreId: parentId })
      if (existing) {
        switchProfile(existing.profileId)
        say('本机已有这家店和代理身份，直接进入…')
        if (event.source) event.source.postMessage({ type: 'stall-boot-ok', code: agent.code || '' }, '*')
        return
      }
    } catch (e) {
      console.warn('[boot] 查找已有代理配置档失败', e)
    }
    /* 【防重复】同一个代理入口 HTML 重复打开，已有配置档就不再写一遍全量数据 */
    const oldPid = findProfileByAgentCode(agent.code, profileName)
    if (oldPid) {
      /* 旧档存在但没有真实店铺（例如上次只建了空占位），继续往下写进这个档，
         不能像以前那样直接放行，否则代理永远看到空数据 */
      switchProfile(oldPid)
    } else {
      const newId = addProfile(profileName, { agentCode: agent.code })
      switchProfile(newId)
    }

    /* 用新配置档的实际库名初始化存储：压缩/重建后配置档可能指向 stall3_xxx__c2，
       这里不能再写死 stall3_<id>，否则数据写进旧库，主程序读新库会像“被清空”。 */
    const cur = getOrCreateProfile()
    await initStorage({ dbName: dbNameForProfile(cur.id) })

    for (const name of COLLECTIONS) {
      if (Array.isArray(c[name])) await storage.write(name, c[name])
    }
    if (seed.settings) await storage.write('settings', seed.settings)
    if (seed.meta) await storage.write('meta', seed.meta)

    say('写入完成，可以回代理页了')
    if (event.source) event.source.postMessage({ type: 'stall-boot-ok', code: agent.code || '' }, '*')
  } catch (e) {
    say('写入失败：' + (e && e.message ? e.message : e))
    if (event.source) event.source.postMessage({ type: 'stall-boot-error', message: String(e && e.message ? e.message : e) }, '*')
  }
})

/* 让本地页知道桥已经就绪（它也会自己再发一次，双保险） */
try {
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ type: 'stall-boot-ready' }, '*')
  }
} catch (e) { /* 跨源时忽略 */ }
