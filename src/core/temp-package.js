/**
 * tempfile 数据包命名里的成员标签
 * 83-store-<storeId>-<tag>-<device>-<stamp>.json
 * 83-agent-<storeId>-<tag>-<device>-<stamp>.json
 * 83-store-full-<storeId>-<tag>-<device>-<stamp>.json
 * 83-sync-<tag>-<device>-<stamp>.json
 * tag 是 2 位 base36 成员码：同一个店主/同一个代理在不同设备上也一致，
 * 这样上传新包时能把这个人之前的旧包全删掉，只留最新一份。
 */
const TAG_RE = /^[0-9a-z]{2,3}$/

export function packageTag (name) {
  const p = String(name || '').replace(/\.json$/i, '').split('-')
  if (p[0] !== '83') return ''
  if (p[1] === 'sync') return TAG_RE.test(p[2] || '') ? p[2] : ''
  if (p[1] === 'store' && p[2] === 'full') return TAG_RE.test(p[4] || '') ? p[4] : ''
  if (p[1] === 'store' || p[1] === 'agent') return TAG_RE.test(p[3] || '') ? p[3] : ''
  if (p[1] === 'main') return TAG_RE.test(p[2] || '') ? p[2] : ''
  return ''
}

/** 老版本文件名没有 tag：只能按设备号认，升级后第一轮把它清掉 */
export function legacyOwnPackage (name, deviceId) {
  if (!deviceId) return false
  const text = String(name || '')
  if (!/^83-(store|agent|sync)-/i.test(text)) return false
  return text.includes('-' + deviceId + '-')
}

/** 旧云群组标题改成这样：83R|<新FolderId>|<新Token>|<新到期时间>，其他人读到就切到新组 */
export const FOLDER_REDIRECT_PREFIX = '83R|'

export function folderRedirectTitle ({ folderId, manageToken, expiresAt } = {}) {
  const id = String(folderId || '').trim()
  const token = String(manageToken || '').trim()
  if (!id || !token) return ''
  return FOLDER_REDIRECT_PREFIX + id + '|' + token + '|' + String(Number(expiresAt) || 0)
}

export function parseFolderRedirect (title) {
  const text = String(title || '')
  if (!text.startsWith(FOLDER_REDIRECT_PREFIX)) return null
  const parts = text.slice(FOLDER_REDIRECT_PREFIX.length).split('|')
  const folderId = String(parts[0] || '').trim()
  const manageToken = String(parts[1] || '').trim()
  if (!folderId || !manageToken) return null
  return { folderId, manageToken, expiresAt: Number(parts[2]) || 0 }
}

/** 数据包文件名 -> 可展示的类型/店铺/时间；界面不再直接显示原始长文件名 */
export function tempFileLabel (name) {
  const raw = String(name || '')
  const n = raw.replace(/\.json$/i, '')
  const time = fileStampTime(n)
  if (/^83-main-/i.test(n)) {
    const p = n.slice(8).split('-')
    const storeId = p[0] || ''
    const code = TAG_RE.test(p[1] || '') ? p[1] : ''
    return { kind: 'main', storeId, code, tag: code, time }
  }
  if (/^83-agentlink-/i.test(n)) {
    const m = n.match(/^83-agentlink-(.+?)-\d{4}-\d{2}-\d{2}/)
    return { kind: 'agentlink', storeId: '', code: m ? m[1] : '', tag: '', time }
  }
  if (/^83-store-full-/i.test(n)) {
    const m = n.match(/^83-store-full-([^-]+)-([^-]+)-(.+?)-(\d{8}-\d{4})/)
    return { kind: 'agentfull', storeId: m ? m[1] : '', code: '', tag: m ? m[2] : '', time }
  }
  if (/^83-agent-/i.test(n)) {
    const m = n.match(/^83-agent-([^-]+)-([^-]+)-(.+?)-(\d{8}-\d{4})/)
    return { kind: 'agent', storeId: m ? m[1] : '', code: '', tag: m ? m[2] : '', time }
  }
  if (/^83-store-/i.test(n)) {
    const m = n.match(/^83-store-([^-]+)-([^-]+)-(.+?)-(\d{8}-\d{4})/)
    return { kind: 'store', storeId: m ? m[1] : '', code: '', tag: m ? m[2] : '', time }
  }
  if (/^83-sync-/i.test(n)) {
    const m = n.match(/^83-sync-([^-]+)-(.+?)-(\d{8}-\d{4})/)
    return { kind: 'sync', storeId: '', code: '', tag: m ? m[1] : '', time }
  }
  return { kind: 'unknown', storeId: '', code: '', tag: '', time }
}

function fileStampTime (n) {
  const m = n.match(/(\d{8})-(\d{4})/)
  if (m) {
    const t = Date.parse(m[1].slice(0, 4) + '-' + m[1].slice(4, 6) + '-' + m[1].slice(6, 8) + 'T' + m[2].slice(0, 2) + ':' + m[2].slice(2, 4) + ':00')
    if (Number.isFinite(t)) return t
  }
  const m2 = n.match(/(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})/)
  if (m2) {
    const t = Date.parse(m2[1] + '-' + m2[2] + '-' + m2[3] + 'T' + m2[4] + ':' + m2[5] + ':00')
    if (Number.isFinite(t)) return t
  }
  return 0
}
