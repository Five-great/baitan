/**
 * IndexedDB 适配器（默认）
 * --------------------------------------------------------------------------
 * 结构很简单：一个数据库 stall3 + 一个对象仓库 docs，
 * docs 的 key 就是集合名（products / orders / settings …），value 是整组数据。
 *
 * 为什么不按行建对象仓库？
 * 摆摊的数据量很小（几千行），按集合整组读写更简单、更抗错；
 * 合并（merge）本来就是整组做的，拆成行反而要做游标对账。
 * 真要上百万行，换 adapter 即可，上层无感。
 */

const STORE = 'docs'
/**
 * 【体积】-relaxed 事务
 * 默认 durable 事务每次提交都要落盘、追加日志；账本这类"丢了也能手工补"的数据没必要。
 * relaxed 让浏览器把多次提交攒在内存里一起写，日志文件（Chrome 里那个 NNNNNN.log）长得慢很多。
 * 老浏览器不支持第三个参数会抛错，这里就地退回普通事务。
 */
function tx (db, mode) {
  try { return db.transaction(STORE, mode, { durability: 'relaxed' }) } catch (e) { return db.transaction(STORE, mode) }
}


export function createIndexedDBAdapter (dbName = 'stall3') {
  let dbp = null

  /* 【界面】-打开库必须有超时：别的标签页还占着库、或浏览器把页面挂起时，
     indexedDB.open 可以永远不回调，界面就卡在「正在打开本地仓库」不动。
     这里到点就报错，让上层给「重试 / 清空缓存」的出路；失败后清掉缓存的 promise，允许再试。 */
  const OPEN_TIMEOUT = 9000

  function open () {
    if (dbp) return dbp
    dbp = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { dbp = null; reject(new Error('indexeddb-unsupported')); return }
      let settled = false
      const finish = (fn, arg) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (fn === reject) dbp = null      // 失败后允许下一次重新 open
        fn(arg)
      }
      const timer = setTimeout(() => {
        finish(reject, new Error('indexeddb-open-timeout（另一个标签页可能还占着这个库）'))
      }, OPEN_TIMEOUT)

      let req
      try {
        req = indexedDB.open(dbName, 1)
      } catch (e) {
        finish(reject, e)
        return
      }
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
      }
      req.onsuccess = () => {
        const db = req.result
        /* 别的标签页要升级/删库时，本页必须让路，否则对方会一直 blocked */
        db.onversionchange = () => { try { db.close() } catch (e) {} dbp = null }
        db.onclose = () => { dbp = null }
        finish(resolve, db)
      }
      req.onerror = () => finish(reject, req.error || new Error('indexeddb-open-failed'))
      req.onblocked = () => {
        /* 不立刻失败：给别的连接一点时间关掉；超时兜底在上面 */
      }
    })
    return dbp
  }

  return {
    kind: 'indexedDB',
    label: 'IndexedDB · ' + dbName,

    async init () { await open() },

    async read (key) {
      const db = await open()
      return new Promise((resolve, reject) => {
        const t = db.transaction(STORE, 'readonly')
        const req = t.objectStore(STORE).get(key)
        req.onsuccess = () => resolve(req.result == null ? null : req.result)
        req.onerror = () => reject(req.error)
      })
    },

    async write (key, value) {
      const db = await open()
      return new Promise((resolve, reject) => {
        const t = tx(db, 'readwrite')
        t.objectStore(STORE).put(value, key)
        t.oncomplete = () => resolve(true)
        t.onerror = () => reject(t.error)
        t.onabort = () => reject(t.error || new Error('tx-aborted'))
      })
    },

    /**
     * 【体积】-一次事务写完多个集合
     * 每开一个事务，浏览器都要单独提交一次、留一条日志；收一单要写 orders/stocks/stockOps 三组，
     * 单开就是三次提交。合并成一次事务后，同样的数据只留一份日志 —— 库文件涨得慢很多。
     */
    async writeMany (pairs) {
      if (!pairs || !pairs.length) return true
      const db = await open()
      return new Promise((resolve, reject) => {
        const t = tx(db, 'readwrite')
        const st = t.objectStore(STORE)
        pairs.forEach(([key, value]) => st.put(value, key))
        t.oncomplete = () => resolve(true)
        t.onerror = () => reject(t.error)
        t.onabort = () => reject(t.error || new Error('tx-aborted'))
      })
    },

    /**
     * 【体积】-按行存：给某个集合的所有行键（集合名: 前缀）
     * 背景：整组写一个集合时，浏览器会把整个数组当成一个新版本追加，
     *      加一单就要重写全部订单，文件涨得比数据快。改成一行一个键，只追加那一行。
     */
    async listKeys (prefix) {
      const db = await open()
      return new Promise((resolve, reject) => {
        const out = []
        const t = db.transaction(STORE, 'readonly')
        const req = t.objectStore(STORE).openKeyCursor(IDBKeyRange.bound(prefix, prefix + '\uffff'))
        req.onsuccess = () => {
          const cur = req.result
          if (cur) { out.push(cur.key); cur.continue() } else resolve(out)
        }
        req.onerror = () => reject(req.error)
      })
    },

    /**
     * 【启动速度】-一次把某个前缀下的所有行值取回来
     * 原来是一行一个事务、一次 await，8 万行就要 8 万次往返，
     * 关掉标签再打开能卡 40 秒。getAll 一个事务内批量取，快一个数量级。
     */
    async readPrefix (prefix) {
      const db = await open()
      return new Promise((resolve, reject) => {
        const t = db.transaction(STORE, 'readonly')
        const req = t.objectStore(STORE).getAll(IDBKeyRange.bound(prefix, prefix + '￿'))
        req.onsuccess = () => resolve(req.result || [])
        req.onerror = () => reject(req.error)
      })
    },

    async deleteMany (keys) {
      if (!keys || !keys.length) return true
      const db = await open()
      return new Promise((resolve, reject) => {
        const t = tx(db, 'readwrite')
        const st = t.objectStore(STORE)
        keys.forEach(k => st.delete(k))
        t.oncomplete = () => resolve(true)
        t.onerror = () => reject(t.error)
      })
    },

    async remove (key) {
      const db = await open()
      return new Promise((resolve, reject) => {
        const t = db.transaction(STORE, 'readwrite')
        t.objectStore(STORE).delete(key)
        t.oncomplete = () => resolve(true)
        t.onerror = () => reject(t.error)
      })
    },

    async clear () {
      const db = await open()
      return new Promise((resolve, reject) => {
        const t = db.transaction(STORE, 'readwrite')
        t.objectStore(STORE).clear()
        t.oncomplete = () => resolve(true)
        t.onerror = () => reject(t.error)
      })
    },

    async close () {
      if (!dbp) return
      const db = await dbp
      db.close()
      dbp = null
    }
  }
}
