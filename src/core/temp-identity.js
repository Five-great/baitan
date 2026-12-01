/**
 * 身份哈希：跨设备认「同一个人」，不把 Authing token 写进主文件。
 * - 优先 Web Crypto SHA-256；http 内网/旧浏览器没有 subtle 时退回 FNV。
 * - 只截前 16 位十六进制，足够做去重键，不暴露完整身份。
 */
function fnv (text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

export async function identityHashOf (text) {
  const raw = String(text || '')
  if (!raw) return ''
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && crypto.subtle.digest) {
      const data = new TextEncoder().encode(raw)
      const buf = await crypto.subtle.digest('SHA-256', data)
      const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('')
      return hex.slice(0, 16)
    }
  } catch (e) {}
  return 'fnv' + fnv(raw) + fnv(raw.split('').reverse().join(''))
}
