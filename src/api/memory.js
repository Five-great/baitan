/**
 * 内存适配器（最后兜底 / 单元测试用）
 * 页面刷新数据就没了，但保证界面永远能跑起来，不会因为存储异常白屏。
 */
export function createMemoryAdapter () {
  const mem = new Map()
  return {
    kind: 'memory',
    label: '内存（临时，刷新即丢）',
    async init () { return true },
    async read (k) { return mem.has(k) ? mem.get(k) : null },
    async write (k, v) { mem.set(k, v); return true },
    async remove (k) { mem.delete(k); return true },
    async clear () { mem.clear(); return true }
  }
}
