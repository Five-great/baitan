/**
 * localStorage 适配器（降级用）
 * --------------------------------------------------------------------------
 * 什么时候用：file:// 本地打开时部分浏览器禁用 IndexedDB，
 * 或者隐私模式、存储配额异常。键名前缀 ns:'stall3:' 方便整组清掉。
 */
export function createLocalStorageAdapter (ns = 'stall3') {
  const key = k => ns + ':' + k

  return {
    kind: 'localStorage',
    label: 'localStorage（IndexedDB 不可用时的降级）',

    async init () {
      if (typeof localStorage === 'undefined') throw new Error('no-localstorage')
      const probe = '__stall_probe__'
      localStorage.setItem(probe, '1')
      localStorage.removeItem(probe)
    },

    async read (k) {
      const raw = localStorage.getItem(key(k))
      if (raw == null) return null
      try { return JSON.parse(raw) } catch (e) { return null }
    },

    async write (k, value) {
      localStorage.setItem(key(k), JSON.stringify(value))
      return true
    },

    async remove (k) {
      localStorage.removeItem(key(k))
      return true
    },

    async clear () {
      Object.keys(localStorage)
        .filter(x => x.indexOf(ns + ':') === 0)
        .forEach(x => localStorage.removeItem(x))
      return true
    }
  }
}
