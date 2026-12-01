const STORE = "docs";
function tx(db, mode) {
  try {
    return db.transaction(STORE, mode, { durability: "relaxed" });
  } catch (e) {
    return db.transaction(STORE, mode);
  }
}
function createIndexedDBAdapter(dbName = "stall3") {
  let dbp = null;
  const OPEN_TIMEOUT = 9e3;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        dbp = null;
        reject(new Error("indexeddb-unsupported"));
        return;
      }
      let settled = false;
      const finish = (fn, arg) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (fn === reject) dbp = null;
        fn(arg);
      };
      const timer = setTimeout(() => {
        finish(reject, new Error("indexeddb-open-timeout（另一个标签页可能还占着这个库）"));
      }, OPEN_TIMEOUT);
      let req;
      try {
        req = indexedDB.open(dbName, 1);
      } catch (e) {
        finish(reject, e);
        return;
      }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          try {
            db.close();
          } catch (e) {
          }
          dbp = null;
        };
        db.onclose = () => {
          dbp = null;
        };
        finish(resolve, db);
      };
      req.onerror = () => finish(reject, req.error || new Error("indexeddb-open-failed"));
      req.onblocked = () => {
      };
    });
    return dbp;
  }
  return {
    kind: "indexedDB",
    label: "IndexedDB · " + dbName,
    async init() {
      await open();
    },
    async read(key) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction(STORE, "readonly");
        const req = t.objectStore(STORE).get(key);
        req.onsuccess = () => resolve(req.result == null ? null : req.result);
        req.onerror = () => reject(req.error);
      });
    },
    async write(key, value) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = tx(db, "readwrite");
        t.objectStore(STORE).put(value, key);
        t.oncomplete = () => resolve(true);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || new Error("tx-aborted"));
      });
    },
    /**
     * 【体积】-一次事务写完多个集合
     * 每开一个事务，浏览器都要单独提交一次、留一条日志；收一单要写 orders/stocks/stockOps 三组，
     * 单开就是三次提交。合并成一次事务后，同样的数据只留一份日志 —— 库文件涨得慢很多。
     */
    async writeMany(pairs) {
      if (!pairs || !pairs.length) return true;
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = tx(db, "readwrite");
        const st = t.objectStore(STORE);
        pairs.forEach(([key, value]) => st.put(value, key));
        t.oncomplete = () => resolve(true);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || new Error("tx-aborted"));
      });
    },
    /**
     * 【体积】-按行存：给某个集合的所有行键（集合名: 前缀）
     * 背景：整组写一个集合时，浏览器会把整个数组当成一个新版本追加，
     *      加一单就要重写全部订单，文件涨得比数据快。改成一行一个键，只追加那一行。
     */
    async listKeys(prefix) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const out = [];
        const t = db.transaction(STORE, "readonly");
        const req = t.objectStore(STORE).openKeyCursor(IDBKeyRange.bound(prefix, prefix + "￿"));
        req.onsuccess = () => {
          const cur = req.result;
          if (cur) {
            out.push(cur.key);
            cur.continue();
          } else resolve(out);
        };
        req.onerror = () => reject(req.error);
      });
    },
    /**
     * 【启动速度】-一次把某个前缀下的所有行值取回来
     * 原来是一行一个事务、一次 await，8 万行就要 8 万次往返，
     * 关掉标签再打开能卡 40 秒。getAll 一个事务内批量取，快一个数量级。
     */
    async readPrefix(prefix) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction(STORE, "readonly");
        const req = t.objectStore(STORE).getAll(IDBKeyRange.bound(prefix, prefix + "￿"));
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    },
    async deleteMany(keys) {
      if (!keys || !keys.length) return true;
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = tx(db, "readwrite");
        const st = t.objectStore(STORE);
        keys.forEach((k) => st.delete(k));
        t.oncomplete = () => resolve(true);
        t.onerror = () => reject(t.error);
      });
    },
    async remove(key) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction(STORE, "readwrite");
        t.objectStore(STORE).delete(key);
        t.oncomplete = () => resolve(true);
        t.onerror = () => reject(t.error);
      });
    },
    async clear() {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction(STORE, "readwrite");
        t.objectStore(STORE).clear();
        t.oncomplete = () => resolve(true);
        t.onerror = () => reject(t.error);
      });
    },
    async close() {
      if (!dbp) return;
      const db = await dbp;
      db.close();
      dbp = null;
    }
  };
}
function createLocalStorageAdapter(ns = "stall3") {
  const key = (k) => ns + ":" + k;
  return {
    kind: "localStorage",
    label: "localStorage（IndexedDB 不可用时的降级）",
    async init() {
      if (typeof localStorage === "undefined") throw new Error("no-localstorage");
      const probe = "__stall_probe__";
      localStorage.setItem(probe, "1");
      localStorage.removeItem(probe);
    },
    async read(k) {
      const raw = localStorage.getItem(key(k));
      if (raw == null) return null;
      try {
        return JSON.parse(raw);
      } catch (e) {
        return null;
      }
    },
    async write(k, value) {
      localStorage.setItem(key(k), JSON.stringify(value));
      return true;
    },
    async remove(k) {
      localStorage.removeItem(key(k));
      return true;
    },
    async clear() {
      Object.keys(localStorage).filter((x) => x.indexOf(ns + ":") === 0).forEach((x) => localStorage.removeItem(x));
      return true;
    }
  };
}
function createMemoryAdapter() {
  const mem = /* @__PURE__ */ new Map();
  return {
    kind: "memory",
    label: "内存（临时，刷新即丢）",
    async init() {
      return true;
    },
    async read(k) {
      return mem.has(k) ? mem.get(k) : null;
    },
    async write(k, v) {
      mem.set(k, v);
      return true;
    },
    async remove(k) {
      mem.delete(k);
      return true;
    },
    async clear() {
      mem.clear();
      return true;
    }
  };
}
let current = null;
const storageErrors = [];
const DRIVER_KEY = "stall3:driver";
const PROFILES_KEY = "stall3:profiles";
const CURRENT_PROFILE_KEY = "stall3:currentProfile";
function readProfiles() {
  try {
    const raw = window.localStorage.getItem(PROFILES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}
function saveProfiles(list) {
  try {
    window.localStorage.setItem(PROFILES_KEY, JSON.stringify(list));
  } catch (e) {
  }
}
function readCurrentProfileId() {
  try {
    return window.localStorage.getItem(CURRENT_PROFILE_KEY) || "";
  } catch (e) {
    return "";
  }
}
function saveCurrentProfileId(id) {
  try {
    if (id) window.localStorage.setItem(CURRENT_PROFILE_KEY, id);
  } catch (e) {
  }
}
function getOrCreateProfile() {
  let list = readProfiles();
  let curId = readCurrentProfileId();
  if (!curId || !list.find((p) => p.id === curId)) {
    if (!list.length) {
      const id = "p-" + Date.now().toString(36);
      list = [{ id, name: "我的小店", createdAt: Date.now() }];
      saveProfiles(list);
    }
    curId = list[0].id;
    saveCurrentProfileId(curId);
  }
  return list.find((p) => p.id === curId) || list[0];
}
function findProfileByAgentCode(code, name = "") {
  const c = String(code || "").trim().toUpperCase();
  if (!c) return "";
  const list = readProfiles();
  const exact = list.find((p) => String(p.agentCode || "").toUpperCase() === c);
  if (exact) return exact.id;
  if (name) {
    const legacy = list.find((p) => !p.agentCode && String(p.name || "") === String(name));
    if (legacy) return legacy.id;
  }
  return "";
}
function addProfile(name, extra = {}) {
  const code = String(extra.agentCode || "").trim().toUpperCase();
  const list = readProfiles();
  if (code) {
    const exact = list.find((p) => String(p.agentCode || "").toUpperCase() === code);
    if (exact) return exact.id;
    const legacy = list.find((p) => !p.agentCode && String(p.name || "") === String(name || ""));
    if (legacy) {
      legacy.agentCode = code;
      saveProfiles(list);
      return legacy.id;
    }
  }
  const id = "p-" + Date.now().toString(36);
  list.push({ id, name: name || "新配置档", createdAt: Date.now(), ...code ? { agentCode: code } : {} });
  saveProfiles(list);
  return id;
}
function switchProfile(id) {
  saveCurrentProfileId(id);
}
const DB_OVERRIDE_KEY = "stall3:dbOverride";
function readOverride() {
  try {
    return JSON.parse(window.localStorage.getItem(DB_OVERRIDE_KEY) || "{}");
  } catch (e) {
    return {};
  }
}
function dbNameForProfile(profileId) {
  const base = "stall3_" + profileId;
  const map = readOverride();
  return map[profileId] || base;
}
function currentDbName() {
  return dbNameForProfile(getOrCreateProfile().id);
}
function setDbOverride(profileId, dbName) {
  const map = readOverride();
  if (dbName) map[profileId] = dbName;
  else delete map[profileId];
  try {
    window.localStorage.setItem(DB_OVERRIDE_KEY, JSON.stringify(map));
  } catch (e) {
  }
}
function baseDbName(profileId) {
  return "stall3_" + profileId;
}
async function dbExists(name) {
  try {
    if (typeof indexedDB === "undefined" || !indexedDB.databases) return true;
    const dbs = await indexedDB.databases();
    return dbs.some((d) => d.name === name);
  } catch (e) {
    return true;
  }
}
async function findProfileWithAgentStore({ code = "", parentStoreId = "" } = {}) {
  const c = String(code || "").trim().toUpperCase();
  if (!c || typeof indexedDB === "undefined") return null;
  const list = readProfiles();
  if (!list.length) return null;
  const curId = readCurrentProfileId();
  const ordered = list.slice().sort((a, b) => a.id === curId ? -1 : b.id === curId ? 1 : 0);
  for (const p of ordered) {
    const dbName = dbNameForProfile(p.id);
    if (!await dbExists(dbName)) continue;
    const adapter = createIndexedDBAdapter(dbName);
    try {
      await adapter.init();
      const agents = await adapter.read("agents");
      const stores = await adapter.read("stores");
      const agent = (Array.isArray(agents) ? agents : []).find((a) => String(a.code || "").toUpperCase() === c);
      if (!agent) continue;
      const ids = [String(parentStoreId || ""), String(agent.parentStoreId || "")].filter(Boolean);
      const store = (Array.isArray(stores) ? stores : []).find((s) => !s.placeholder && ids.includes(String(s.id)));
      if (store) return { profileId: p.id, dbName, storeId: store.id, agentId: agent.id };
    } catch (e) {
    } finally {
      try {
        await adapter.close();
      } catch (e) {
      }
    }
  }
  return null;
}
function readDriverPref() {
  try {
    return window.localStorage.getItem(DRIVER_KEY) || "";
  } catch (e) {
    return "";
  }
}
function saveDriverPref(kind) {
  try {
    if (kind) window.localStorage.setItem(DRIVER_KEY, kind);
  } catch (e) {
  }
}
function clearDriverPref() {
  try {
    window.localStorage.removeItem(DRIVER_KEY);
  } catch (e) {
  }
}
function factoryOf(kind, dbName) {
  const k = String(kind || "").toLowerCase();
  if (k === "indexeddb") return () => createIndexedDBAdapter(dbName);
  if (k === "localstorage") return () => createLocalStorageAdapter(dbName);
  if (k === "memory") return () => createMemoryAdapter();
  return null;
}
async function initStorage(opts = {}) {
  const dbName = opts.dbName || currentDbName();
  if (opts.adapter) {
    await opts.adapter.init();
    current = opts.adapter;
    return opts.adapter;
  }
  const pref = readDriverPref();
  const prefFactory = pref ? factoryOf(pref, dbName) : null;
  const defaults = [
    () => createIndexedDBAdapter(dbName),
    () => createLocalStorageAdapter(dbName),
    () => createMemoryAdapter()
  ];
  const candidates = prefFactory ? [prefFactory, ...defaults] : defaults;
  for (const make of candidates) {
    const adapter = make();
    try {
      await adapter.init();
      current = adapter;
      saveDriverPref(adapter.kind);
      return adapter;
    } catch (e) {
      storageErrors.push((adapter.kind || "?") + ": " + (e && e.message ? e.message : e));
    }
  }
  clearDriverPref();
  throw new Error("没有可用的存储：" + storageErrors.join(" / "));
}
async function storageUsage() {
  let estimate = null;
  try {
    estimate = await navigator.storage.estimate();
  } catch (e) {
  }
  let localBytes = 0;
  let localKeys = 0;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i) || "";
      const v = window.localStorage.getItem(k) || "";
      localBytes += (k.length + v.length) * 2;
      localKeys++;
    }
  } catch (e) {
  }
  return {
    kind: current ? current.kind : "",
    label: current ? current.label : "未初始化",
    driver: readDriverPref(),
    estimate,
    localBytes,
    localKeys
  };
}
async function dbBreakdown(currentName) {
  const out = { dbs: [], current: currentName || "", total: 0 };
  let names = [];
  try {
    names = (await indexedDB.databases()).map((d) => d.name).filter(Boolean);
  } catch (e) {
    names = currentName ? [currentName] : [];
  }
  for (const name of names) {
    const keys = [];
    let size = 0;
    await new Promise((resolve) => {
      let db = null;
      try {
        const req = indexedDB.open(name);
        req.onsuccess = () => {
          db = req.result;
          try {
            const store = db.transaction("docs", "readonly").objectStore("docs");
            const g = store.getAllKeys();
            g.onsuccess = () => {
              const ks = g.result || [];
              if (!ks.length) {
                db.close();
                resolve();
                return;
              }
              let i = 0;
              ks.forEach((k) => {
                const v = store.get(k);
                v.onsuccess = () => {
                  const bytes = JSON.stringify(v.result == null ? null : v.result).length;
                  size += bytes;
                  keys.push([k, bytes]);
                  if (++i === ks.length) {
                    db.close();
                    resolve();
                  }
                };
                v.onerror = () => {
                  if (++i === ks.length) {
                    db.close();
                    resolve();
                  }
                };
              });
            };
            g.onerror = () => {
              db.close();
              resolve();
            };
          } catch (e) {
            db.close();
            resolve();
          }
        };
        req.onerror = () => resolve();
      } catch (e) {
        resolve();
      }
    });
    out.dbs.push({ name, size, keys: keys.sort((a, b) => b[1] - a[1]) });
    out.total += size;
  }
  out.dbs.sort((a, b) => b.size - a.size);
  return out;
}
async function dropOtherDbs(keepName) {
  let names = [];
  try {
    names = (await indexedDB.databases()).map((d) => d.name).filter(Boolean);
  } catch (e) {
    return { dropped: 0 };
  }
  let dropped = 0;
  const keepShardPrefix = keepName ? keepName + "__s_" : "";
  for (const name of names) {
    if (!/^stall3/.test(name) || name === keepName) continue;
    if (keepShardPrefix && name.startsWith(keepShardPrefix)) continue;
    await new Promise((resolve) => {
      const req = indexedDB.deleteDatabase(name);
      req.onsuccess = () => {
        dropped++;
        resolve();
      };
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  }
  return { dropped };
}
const storage = {
  async read(key) {
    return current.read(key);
  },
  async write(key, value) {
    return current.write(key, value);
  },
  /* 多个 key 合并成一次事务写（IndexedDB 才有意义，其它适配器退化成循环） */
  async writeMany(pairs) {
    if (!pairs || !pairs.length) return true;
    if (current && typeof current.writeMany === "function") return current.writeMany(pairs);
    for (const [key, value] of pairs) await current.write(key, value);
    return true;
  },
  /* 【启动速度】-一次取某个前缀下的所有行（IndexedDB 走 getAll，一个事务搞定）。
     老适配器没实现就返回 null，上层退回 listKeys + 逐行 read */
  async readPrefix(prefix) {
    if (current && typeof current.readPrefix === "function") return current.readPrefix(prefix);
    return null;
  },
  /* 按行存要用到的三个能力；适配器没实现就退化（上层自己判断） */
  async listKeys(prefix) {
    if (current && typeof current.listKeys === "function") return current.listKeys(prefix);
    return [];
  },
  async deleteMany(keys) {
    if (!keys || !keys.length) return true;
    if (current && typeof current.deleteMany === "function") return current.deleteMany(keys);
    for (const k of keys) await current.remove(k);
    return true;
  },
  async remove(key) {
    return current.remove(key);
  },
  async clear() {
    return current.clear();
  },
  /* 关掉当前连接：删库之前必须先松手，否则 deleteDatabase 会一直 blocked */
  async close() {
    if (current && current.close) return current.close();
  }
};
const DB_NAME = "stall3";
const COLLECTIONS = [
  "categories",
  "products",
  "stocks",
  "orders",
  "holds",
  "stores",
  "warehouses",
  "agents",
  "logs",
  /* 库存流水：每一次数量变动都留一条 {productId, locType, locId, delta, reason, refId, at}
     —— 合并时不能只比 updatedAt（A 加了库存、B 卖了货，谁新谁旧都算不对），
        要靠这张流水把两边发生的变动叠加，见 core/merge.js 的 reconcileStocks */
  "stockOps",
  /* 【成本】-经营杂费：摊位费、运费、水电燃料、平台推广、宣传物料、人工……
     一条记录 = 一笔钱 + 一种算法（平摊到某段日子 / 每天固定 / 一次性）。
     统计时按「这段日子里该摊多少」扣，而不是把一整笔砸在某一天，看盈亏才不失真。 */
  "expenses"
];
const ROLE = { OWNER: "owner", AGENT: "agent" };
const UNITS = [
  { v: "件", step: 1 },
  { v: "个", step: 1 },
  { v: "份", step: 1 },
  { v: "卷", step: 1 },
  { v: "包", step: 1 },
  { v: "盒", step: 1 },
  { v: "套", step: 1 },
  { v: "条", step: 1 },
  { v: "张", step: 1 },
  { v: "袋", step: 1 },
  { v: "瓶", step: 1 },
  { v: "罐", step: 1 },
  { v: "支", step: 1 },
  { v: "只", step: 1 },
  { v: "双", step: 1 },
  { v: "把", step: 1 },
  { v: "串", step: 1 },
  { v: "打", step: 1 },
  { v: "箱", step: 1 },
  { v: "组", step: 1 },
  { v: "kg", step: 0.01 },
  { v: "g", step: 1 },
  { v: "斤", step: 0.01 },
  { v: "两", step: 0.1 },
  { v: "米", step: 0.1 },
  { v: "cm", step: 0.1 },
  { v: "ml", step: 1 },
  { v: "L", step: 0.01 }
];
const THEME_COLORS = [
  { key: "jade", name: "青绿" },
  { key: "indigo", name: "靛蓝" },
  { key: "clay", name: "陶土" },
  { key: "plum", name: "莓紫" },
  { key: "stone", name: "岩灰" }
];
const FONT_STEPS = [
  { key: 0.92, name: "小" },
  { key: 1, name: "标准" },
  { key: 1.1, name: "大" },
  { key: 1.2, name: "特大" }
];
function defaultSettings() {
  return {
    themeColor: "jade",
    dark: false,
    fontScale: 1,
    shopName: "我的小摊",
    avatar: "",
    // 头像：dataURL（压缩后）或 http(s) 外链，空就用默认图标
    /* 【图片】-开启后商品图/头像先传图床（esaimg.cdn1.vip），本机只存链接；
       关掉就还是老办法：压缩成 dataURL 存本机。默认关，不擅自把用户的图传到第三方 */
    imageHost: false,
    /* 【导出】-云导出：开启后所有数据导出先传 tempfile（默认 1 小时），
       返回下载链接供复制到浏览器；微信内置浏览器里文件下载被拦时尤其有用。
       默认关：不擅自把库存/订单/营收数据上传到第三方。 */
    cloudExport: false,
    // —— 收银台设置（店主配，代理端共用同一份设置、不能改）——
    showCost: true,
    // 店主视角是否显示成本/毛利（代理永远不显示）
    voice: false,
    // 收款后语音播报金额/找零（总开关）
    /* 【语音来源】-system = 浏览器自带语音（默认，零配置）；
       pack = 拼接语音包（本地 mp3 按词拼，支持方言/音色，音频在 public/audio）。 */
    voiceMode: "system",
    voiceLang: "",
    // 拼接包：语言 id（如 sichuan / yue），空=用清单里第一套
    voiceVoice: "",
    // 拼接包：音色 id，空=用该语言第一个音色
    voicePause: 380,
    // 拼接包：句内停顿毫秒（pause_short 走延时，不读音频）
    voiceWithMethod: true,
    // 非现金单是否先念「微信/支付宝」
    /* 【播报内容】-金额念完以后还要不要带商品信息，默认都不带，嫌吵的保持原样。
       开了之后一句话会变长，路口很吵时反而听不清金额，按自己摊位调。 */
    voiceQty: false,
    // 念「共计 3 件商品」
    voiceCat: false,
    // 念「共计 2 类商品」
    minDiscount: 8,
    // 最低折扣：8 = 8 折，低于这个不给折
    sellLayout: "single",
    // 收银选品布局：single=单栏大按钮，two=两栏网格
    /* 【扫码】-两个入口分开开关，都放在「我的 → 收银台」：
       scanSell 管首页「扫码开单」，scanFind 管「扫码查价」。
       任一个开着才会加载识别组件（ZXing / wasm 仍按需下载，不扫码不下载）。 */
    scanSell: true,
    scanFind: true,
    /* 【高级】美化版经营分析报表：开了之后「导出表格」出的是带统计图的 HTML 报表，
       不是纯 CSV；不开发旧版 CSV，两边都在。 */
    reportPro: false,
    wechatQR: "",
    // 微信收款码图片链接（http/https）
    alipayQR: "",
    // 支付宝收款码图片链接
    updatedAt: 0
  };
}
function defaultMeta() {
  return {
    deviceId: "dev-" + Math.random().toString(36).slice(2, 8),
    activeStoreId: "",
    role: ROLE.OWNER,
    agentId: "",
    // 代理模式下的代理 id
    authUserId: "",
    // 登录后：Authing 用户 id（跨设备的用户层唯一标识）
    authEmail: "",
    // 登录后：账号邮箱，界面上显示用
    schemaVersion: 1,
    updatedAt: 0,
    lastSyncAt: 0,
    // 上次「设备同步」覆盖的时间，界面用来提示
    lastSyncDevice: ""
    // 上次是从哪台设备同步过来的
  };
}
function newId(prefix = "x") {
  return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}
function newStoreId(userId) {
  const u = String(userId || "").replace(/[^0-9a-zA-Z]/g, "").slice(-8) || "local";
  return "s-" + u + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
}
export {
  COLLECTIONS as C,
  DB_NAME as D,
  FONT_STEPS as F,
  ROLE as R,
  THEME_COLORS as T,
  UNITS as U,
  findProfileByAgentCode as a,
  addProfile as b,
  storage as c,
  dbNameForProfile as d,
  createIndexedDBAdapter as e,
  findProfileWithAgentStore as f,
  getOrCreateProfile as g,
  defaultMeta as h,
  initStorage as i,
  defaultSettings as j,
  newId as k,
  currentDbName as l,
  storageErrors as m,
  newStoreId as n,
  dbBreakdown as o,
  baseDbName as p,
  setDbOverride as q,
  dropOtherDbs as r,
  switchProfile as s,
  storageUsage as t
};
