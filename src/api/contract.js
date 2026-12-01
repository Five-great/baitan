/**
 * 存储适配器接口（所有实现都必须满足这一份契约）
 * --------------------------------------------------------------------------
 * 目标是「数据层不关心存哪里」：今天用 IndexedDB，明天换成后端接口、
 * 飞书多维表格、甚至一个 U 盘上的 JSON，只换一个 adapter 就行。
 *
 * 契约：
 *   adapter.kind          string   人类可读的存储类型（界面上显示）
 *   adapter.init()        Promise  打开/准备存储，失败要 throw（上层会自动降级）
 *   adapter.read(key)     Promise<Array|Object|null>   key 是集合名或 'settings'/'meta'
 *   adapter.write(key,val) Promise  全量覆盖写该 key
 *   adapter.remove(key)   Promise  删除该 key
 *   adapter.clear()       Promise  清空全部
 *   adapter.close()       Promise  可选
 *
 * 只做「读一个 key / 写一个 key」，不做查询语言：
 * 数据量小（摆摊几千行封顶），SQL 那套没必要，反而挡住后续同步。
 */

export const ADAPTER_CONTRACT = [
  'kind', 'init', 'read', 'write', 'remove', 'clear'
]
