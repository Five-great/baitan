/**
 * 合并规则：两台设备（或店主 + 代理）各自改了数据，怎么并成一份
 * --------------------------------------------------------------------------
 * 规则（按优先级写清楚，别靠感觉）：
 * 1. 每条记录用 id 对齐；同一 id 取 updatedAt 更大的那条（Last-Write-Wins）。
 * 2. 内容不同但时间戳相同 → 记一条冲突，保留本地，冲突写进合并报告给人看。
 * 3. 订单 / 挂单 / 操作记录：并集。同 id 也是取更新的那条（比如代理改过实收）。
 * 4. 库存行按「商品 + 位置」去重，不是按 id：
 *    两边各自建过同一行（id 相同）就取新；万一 id 不同但位置相同，
 *    取 updatedAt 更新的那条，避免同一堆货被算两遍。
 * 5. 代理上报的数据只允许订单 / 挂单 / 记录进入合并，
 *    商品、库存、仓库、店铺、代理名单一律以店主为准 —— 这是权限规则在数据层的兜底。
 * 6. settings 走 LWW；meta 里的 deviceId / role / agentId 是「设备身份」，永远以本地为准。
 */
import { COLLECTIONS } from './schema'

/* 代理上报的数据：订单、挂单、日志，外加库存流水
   —— 代理卖的货必须有流水，否则店主合并后库存不会减少（营业额对了、库存不对） */
const AGENT_ALLOWED = ['orders', 'holds', 'logs', 'stockOps']

function sameContent (a, b) {
  /* 只比较业务字段，不比较 updatedAt 本身 */
  const ka = Object.keys(a).filter(k => k !== 'updatedAt')
  const kb = Object.keys(b).filter(k => k !== 'updatedAt')
  if (ka.length !== kb.length) return false
  return ka.every(k => JSON.stringify(a[k]) === JSON.stringify(b[k]))
}

function mergeList (local, remote, name, report) {
  const map = new Map(local.map(r => [r.id, r]))
  remote.forEach(rec => {
    if (!rec || !rec.id) return
    const cur = map.get(rec.id)
    if (!cur) {
      map.set(rec.id, rec)
      report.added++
      return
    }
    const lt = Number(cur.updatedAt) || 0
    const rt = Number(rec.updatedAt) || 0
    if (rt > lt) {
      map.set(rec.id, rec)
      report.updated++
    } else if (rt === lt && !sameContent(cur, rec) && report.conflicts.length < 60) {
      report.conflicts.push({ collection: name, id: rec.id, kept: 'local' })
    }
  })
  return Array.from(map.values())
}

/**
 * 【同步规则】-库存合并（不能只比 updatedAt）
 * 问题：A 加库存、B 卖货，导来导去"谁新就用谁"，库存和营业额就互相打架（买过的都不算数）。
 * 做法：把两边库存行的 qty 当作"快照"，用 stockOps 流水把"更晚发生的那部分变动"叠加起来。
 *   new = 较早那条快照的 qty + Σ（at 晚于它 updatedAt 的流水 delta）
 * eg: 同步时两边都是 10；A 入库 +5、B 卖 2 → 10 + 5 − 2 = 13
 *   老数据没有任何流水时退回原来的"新的覆盖旧的"，行为不变。
 */
function reconcileStocks (localRows, remoteRows, localOps, remoteOps, ops, report) {
  /* 【同步规则】-同一条流水在两边都有 => 它已经在两份快照里都算过，不能再加一次。
     以前只按 id 去重、却仍按时间叠加，两台设备各自从同一份示例数据起步时，
     同 id 的旧流水时间戳不同，就会被重复叠加，库存越导越离谱。 */
  const opKey = o => o.originId || o.id
  const lIds = new Set((localOps || []).map(opKey))
  const rIds = new Set((remoteOps || []).map(opKey))
  const commonIds = new Set([...lIds].filter(id => rIds.has(id)))
  const uniqueOps = (ops || []).filter(o => !commonIds.has(opKey(o)))
  const fromL = new Set((localOps || []).filter(o => !commonIds.has(opKey(o))).map(opKey))
  const fromR = new Set((remoteOps || []).filter(o => !commonIds.has(opKey(o))).map(opKey))
  const keyOf = r => r.productId + '|' + r.locType + '|' + r.locId
  const pairs = new Map()
  const put = (r, side) => {
    if (!r) return
    const k = keyOf(r)
    const e = pairs.get(k) || {}
    e[side] = r
    pairs.set(k, e)
  }
  ;(localRows || []).forEach(r => put(r, 'l'))
  ;(remoteRows || []).forEach(r => put(r, 'r'))

  const opsByKey = new Map()
  ;(ops || []).forEach(o => {
    const k = keyOf(o)
    if (!opsByKey.has(k)) opsByKey.set(k, [])
    opsByKey.get(k).push(o)
  })

  const sumDelta = list => list.reduce((sum, o) => sum + (Number(o.delta) || 0), 0)
  const out = []
  pairs.forEach((e, k) => {
    const l = e.l, r = e.r
    const list = opsByKey.get(k) || []
    /* 【同步规则】-流水必须按「同商品 + 同位置」筛，不能拿全店流水一起加。
       之前这里用的是全局 uniqueOps，别的商品的入库/卖货会被加到这一行上，
       库存会莫名变成几百（小数据包尤其明显）。 */
    const keyOps = uniqueOps.filter(o => keyOf(o) === k)
    if (!l || !r) {
      const one = l || r
      const after = keyOps.filter(o => o.id && (Number(o.at) || 0) > (Number(one.updatedAt) || 0))
      if (after.length) {
        out.push({ ...one, qty: round2(Number(one.qty) + sumDelta(after)), updatedAt: Math.max(Number(one.updatedAt) || 0, ...after.map(o => Number(o.at) || 0)) })
        report.reconciled = (report.reconciled || 0) + 1
      } else {
        out.push(one)
      }
      return
    }
    const lt = Number(l.updatedAt) || 0
    const rt = Number(r.updatedAt) || 0
    /* 两边快照数量一样：说明最终状态已经一致，直接取较新的那条。
       不能再叠加"各自独有的流水"，否则两套独立但等价的示例数据会互相翻倍。 */
    if (round2(l.qty) === round2(r.qty)) {
      out.push(rt > lt ? r : l)
      report.deduped = (report.deduped || 0) + 1
      return
    }
    if (!list.length) {                                   // 老数据：没有流水，退回 LWW
      out.push(rt > lt ? r : l)
      report.deduped = (report.deduped || 0) + 1
      return
    }
    /* 以"时间更早的那条快照"为起点：
       - 较新那边独有的流水全部叠上（它们不在旧快照里）；
       - 较旧这边只叠"在旧快照之后"的独有流水（之前的已经包含在旧快照里）；
       - 两边同 id 的流水是共同历史，已经在两份快照里，跳过。 */
    const baseIsLocal = lt <= rt
    const base = baseIsLocal ? l : r
    const after = keyOps.filter(o => {
      const at = Number(o.at) || 0
      if (baseIsLocal) return fromR.has(opKey(o)) || at > lt
      return fromL.has(opKey(o)) || at > rt
    })
    const newer = baseIsLocal ? r : l
    out.push({
      ...newer,
      qty: round2(Number(base.qty) + sumDelta(after)),
      updatedAt: Math.max(lt, rt)
    })
    report.reconciled = (report.reconciled || 0) + 1
  })
  return out
}

function round2 (n) { return Math.round((Number(n) || 0) * 100) / 100 }

/** 库存行按位置去重（老接口保留，给没有流水的场景兜底） */
function dedupeStocks (rows, report) {
  const map = new Map()
  rows.forEach(r => {
    const key = r.productId + '|' + r.locType + '|' + r.locId
    const cur = map.get(key)
    if (!cur) { map.set(key, r); return }
    const keepNew = (Number(r.updatedAt) || 0) > (Number(cur.updatedAt) || 0)
    if (keepNew) map.set(key, r)
    report.deduped = (report.deduped || 0) + 1
  })
  return Array.from(map.values())
}

/**
 * @param {{collections:object, settings:object, meta:object}} local 本地全量
 * @param {object} remote 外部 JSON（同结构）
 * @param {{fromRole?:'owner'|'agent'}} opts
 * @returns {{collections:object, settings:object, meta:object, report:object}}
 */
export function mergeAll (local, remote, opts = {}) {
  const fromRole = opts.fromRole || 'owner'
  const report = { added: 0, updated: 0, conflicts: [], skipped: [], deduped: 0, reconciled: 0 }

  const collections = {}
  COLLECTIONS.forEach(name => {
    const base = (local.collections && local.collections[name]) || []
    if (fromRole === 'agent' && !AGENT_ALLOWED.includes(name)) {
      report.skipped.push(name)
      collections[name] = base
      return
    }
    let incoming = (remote && remote.collections && remote.collections[name]) || []
    /* 库存特殊处理：先合流水，再用流水把两边快照对账（见 reconcileStocks） */
    if (name === 'stocks') {
      const lok = (local.collections && local.collections.stockOps) || []
      const rok = (remote && remote.collections && remote.collections.stockOps) || []
      const ops = mergeList(lok, rok, 'stockOps', report)
      collections.stockOps = ops
      collections.stocks = reconcileStocks(base, incoming, lok, rok, ops, report)
      return
    }
    let merged = mergeList(base, incoming, name, report)
    collections[name] = merged
  })

  /* 设置：谁更新谁算数 */
  let settings = local.settings
  const rs = remote && remote.settings
  if (rs && (Number(rs.updatedAt) || 0) > (Number(local.settings && local.settings.updatedAt) || 0)) {
    settings = { ...local.settings, ...rs }
    report.updated++
  }

  /* 身份信息不许被远端覆盖 */
  const meta = { ...(local.meta || {}) }
  const rm = remote && remote.meta
  if (rm && !meta.activeStoreId && rm.activeStoreId) meta.activeStoreId = rm.activeStoreId

  return { collections, settings, meta, report }
}

/** 给界面看的一句话总结 */
export function reportText (report) {
  if (!report) return ''
  const parts = []
  if (report.added) parts.push('新增 ' + report.added + ' 条')
  if (report.updated) parts.push('更新 ' + report.updated + ' 条')
  if (report.deduped) parts.push('去重 ' + report.deduped + ' 条库存')
  if (report.reconciled) parts.push('按流水对账 ' + report.reconciled + ' 处库存')
  if (report.conflicts.length) parts.push('冲突 ' + report.conflicts.length + ' 条（保留本地版本）')
  if (report.skipped.length) parts.push('忽略 ' + report.skipped.length + ' 类无权修改的数据')
  return parts.length ? parts.join('，') : '没有变化，两份数据已经一致'
}
