/**
 * 数据层：集合定义、单位表、默认设置
 * --------------------------------------------------------------------------
 * 设计要点：
 * - 所有记录都是「扁平的 JSON 对象」，每条都带 id + updatedAt。
 *   updatedAt 是合并（merge）时的唯一裁判：同一 id 冲突就取更新的那条。
 * - 库存不挂在商品上，而是一行一条 stock：
 *     { productId, locType: 'store' | 'warehouse', locId: 店铺id/仓库id, qty }
 *   这样「一个商品在多个仓库、店铺都有货」天然成立，调拨只是改两行。
 * - 订单带 agentId：店主能和代理共用一套数据，同时知道这单是谁卖的。
 * --------------------------------------------------------------------------
 */

export const DB_NAME = 'stall3'

/** 集合名单：存储适配器按名字读写整组数据 */
export const COLLECTIONS = [
  'categories',
  'products',
  'stocks',
  'orders',
  'holds',
  'stores',
  'warehouses',
  'agents',
  'logs',
  /* 库存流水：每一次数量变动都留一条 {productId, locType, locId, delta, reason, refId, at}
     —— 合并时不能只比 updatedAt（A 加了库存、B 卖了货，谁新谁旧都算不对），
        要靠这张流水把两边发生的变动叠加，见 core/merge.js 的 reconcileStocks */
  'stockOps',
  /* 【成本】-经营杂费：摊位费、运费、水电燃料、平台推广、宣传物料、人工……
     一条记录 = 一笔钱 + 一种算法（平摊到某段日子 / 每天固定 / 一次性）。
     统计时按「这段日子里该摊多少」扣，而不是把一整笔砸在某一天，看盈亏才不失真。 */
  'expenses'
]

/** 角色：店主（有全部权限）/ 代理（代卖点，只读商品与库存） */
export const ROLE = { OWNER: 'owner', AGENT: 'agent' }

/** 常用单位。step 是最小步长：按 kg 卖就按 0.01，按件卖就按 1 */
export const UNITS = [
  { v: '件', step: 1 },
  { v: '个', step: 1 },
  { v: '份', step: 1 },
  { v: '卷', step: 1 },
  { v: '包', step: 1 },
  { v: '盒', step: 1 },
  { v: '套', step: 1 },
  { v: '条', step: 1 },
  { v: '张', step: 1 },
  { v: '袋', step: 1 },
  { v: '瓶', step: 1 },
  { v: '罐', step: 1 },
  { v: '支', step: 1 },
  { v: '只', step: 1 },
  { v: '双', step: 1 },
  { v: '把', step: 1 },
  { v: '串', step: 1 },
  { v: '打', step: 1 },
  { v: '箱', step: 1 },
  { v: '组', step: 1 },
  { v: 'kg', step: 0.01 },
  { v: 'g', step: 1 },
  { v: '斤', step: 0.01 },
  { v: '两', step: 0.1 },
  { v: '米', step: 0.1 },
  { v: 'cm', step: 0.1 },
  { v: 'ml', step: 1 },
  { v: 'L', step: 0.01 }
]

/** 主题色预设：只存一个 key，真正的颜色在 app.css 里 */
export const THEME_COLORS = [
  { key: 'jade', name: '青绿' },
  { key: 'indigo', name: '靛蓝' },
  { key: 'clay', name: '陶土' },
  { key: 'plum', name: '莓紫' },
  { key: 'stone', name: '岩灰' }
]

/** 字号档位：zoom 因子，作用在 body 上 */
export const FONT_STEPS = [
  { key: 0.92, name: '小' },
  { key: 1, name: '标准' },
  { key: 1.1, name: '大' },
  { key: 1.2, name: '特大' }
]

/** 默认设置（同时是「设置」表单的初值） */
export function defaultSettings () {
  return {
    themeColor: 'jade',
    dark: false,
    fontScale: 1,
    shopName: '我的小摊',
    avatar: '',             // 头像：dataURL（压缩后）或 http(s) 外链，空就用默认图标
    /* 【图片】-开启后商品图/头像先传图床（esaimg.cdn1.vip），本机只存链接；
       关掉就还是老办法：压缩成 dataURL 存本机。默认关，不擅自把用户的图传到第三方 */
    imageHost: false,
    /* 【导出】-云导出：开启后所有数据导出先传 tempfile（默认 1 小时），
       返回下载链接供复制到浏览器；微信内置浏览器里文件下载被拦时尤其有用。
       默认关：不擅自把库存/订单/营收数据上传到第三方。 */
    cloudExport: false,
    // —— 收银台设置（店主配，代理端共用同一份设置、不能改）——
    showCost: true,         // 店主视角是否显示成本/毛利（代理永远不显示）
    voice: false,           // 收款后语音播报金额/找零（总开关）
    /* 【语音来源】-system = 浏览器自带语音（默认，零配置）；
       pack = 拼接语音包（本地 mp3 按词拼，支持方言/音色，音频在 public/audio）。 */
    voiceMode: 'system',
    voiceLang: '',          // 拼接包：语言 id（如 sichuan / yue），空=用清单里第一套
    voiceVoice: '',         // 拼接包：音色 id，空=用该语言第一个音色
    voicePause: 380,        // 拼接包：句内停顿毫秒（pause_short 走延时，不读音频）
    voiceWithMethod: true,  // 非现金单是否先念「微信/支付宝」
    /* 【播报内容】-金额念完以后还要不要带商品信息，默认都不带，嫌吵的保持原样。
       开了之后一句话会变长，路口很吵时反而听不清金额，按自己摊位调。 */
    voiceQty: false,        // 念「共计 3 件商品」
    voiceCat: false,        // 念「共计 2 类商品」
    minDiscount: 8,        // 最低折扣：8 = 8 折，低于这个不给折
    sellLayout: 'single',  // 收银选品布局：single=单栏大按钮，two=两栏网格
    /* 【扫码】-两个入口分开开关，都放在「我的 → 收银台」：
       scanSell 管首页「扫码开单」，scanFind 管「扫码查价」。
       任一个开着才会加载识别组件（ZXing / wasm 仍按需下载，不扫码不下载）。 */
    scanSell: true,
    scanFind: true,
    /* 【高级】美化版经营分析报表：开了之后「导出表格」出的是带统计图的 HTML 报表，
       不是纯 CSV；不开发旧版 CSV，两边都在。 */
    reportPro: false,
    wechatQR: '',           // 微信收款码图片链接（http/https）
    alipayQR: '',           // 支付宝收款码图片链接
    updatedAt: 0
  }
}

/** 默认 meta：这台设备是谁、当前在哪个店铺 */
export function defaultMeta () {
  return {
    deviceId: 'dev-' + Math.random().toString(36).slice(2, 8),
    activeStoreId: '',
    role: ROLE.OWNER,
    agentId: '',            // 代理模式下的代理 id
    authUserId: '',         // 登录后：Authing 用户 id（跨设备的用户层唯一标识）
    authEmail: '',          // 登录后：账号邮箱，界面上显示用
    schemaVersion: 1,
    updatedAt: 0,
    lastSyncAt: 0,          // 上次「设备同步」覆盖的时间，界面用来提示
    lastSyncDevice: ''      // 上次是从哪台设备同步过来的
  }
}

/** 生成一个短 id（可读性优先，不做全局唯一性保证，合并时靠 id 对齐） */
export function newId (prefix = 'x') {
  /* 【唯一性】-随机段从 4 位加到 6 位：同一毫秒里连开几单也不会撞号
     （4 位只有 160 万种组合，几千单就有撞的概率；6 位是 21 亿量级）
     eg: o-4mf3k9-a7b2c1 */
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
}

/** 店铺 id：带上用户身份，再叠时间和随机段。
 *  为什么要带用户 id：不同用户各自离线建店，纯随机 id 虽然在概率上不撞，
 *  但一旦撞了（同一台设备切换账号、导入同一个包）分片库、主文件名、代理店 id 会互相覆盖。
 *  带上用户 id 后，"我的店"天然带身份前缀，跨账号几乎不可能重号。
 *  eg: s-u8f3a21c-mj4k2p-a7b2（未登录时用户段为 local） */
export function newStoreId (userId) {
  const u = String(userId || '').replace(/[^0-9a-zA-Z]/g, '').slice(-8) || 'local'
  return 's-' + u + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
}

/** 统一的记录时间戳 */
export function stamp (rec) {
  rec.updatedAt = Date.now()
  return rec
}

/** 品类图案 key（缩略图用内联 SVG，不依赖外部图片） */
export const MOTIFS = ['tape', 'sticker', 'card', 'dayf', 'note', 'shaped', 'magnet', 'book', 'page']
