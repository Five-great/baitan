# 摆摊助手 v3 · Vue3 + Varlet 源码工程

手机优先的自适应摊位记账应用。仓库 → 店铺 → 代理 三层供货结构，IndexedDB 存储，JSON 流转同步。
本目录是**可直接阅读、修改、二次开发的源码工程**，不是打包产物。

---

## 1. 怎么跑起来

```bash
npm install        # 安装依赖（vue / @varlet/ui / vite）
npm run dev        # 开发模式，浏览器打开终端里给的地址
npm run build      # 构建（可选，构建只用于本地验证）
```

- Node 18+ 均可，开发时用 `npm run dev` 最舒服（有热更新）。
- 构建产物是**多页**目录（`dist/index.html` + `dist/agent.html` + `dist/boot.html` + `dist/assets/`），
  必须整份放到 http 服务下打开（`file://` 下浏览器会拦 `type="module"` 的脚本，且 IndexedDB 多数被禁用）：
  `python3 -m http.server 8080 -d dist` 即可。
- 部署时把 `dist/` 放到**同一个域名**下，代理链接（`agent.html?code=…`）才和店主端共享同一个 IndexedDB。
- `.xlsx` 解析依赖 SheetJS CDN（`fastly.jsdelivr.net` 主源、`cdnjs` 备源），断网时只支持 CSV（CSV 是手写解析，零依赖）。

---

## 2. 目录与职责（严格四层）

```
agent.html               ← 代理端页面入口（同一个站点里的第二个页面）
boot.html                ← 代理入口 HTML 的「写库桥」（被 iframe 加载，只在导入数据时跑）
src/boot/main.js         ← 桥页逻辑：接受 postMessage，把整份数据写进本站 stall3
src/
├── api/                  ← 只做「按 key 读写」，不认识业务
│   ├── contract.js         存储契约（kind/init/read/write/remove/clear 六个方法）
│   ├── indexeddb.js        主存储，库名 stall3，对象仓库 docs（key = 集合名）
│   ├── localstorage.js     降级实现，前缀 stall3:
│   ├── memory.js           最后兜底（隐私模式/被禁用时）
│   ├── remote.js           REST 模板，默认不启用，接后端时照着改
│   └── index.js            initStorage()：首次探测并记住方案（stall3:driver）；storageUsage() 给「我的」显示用量
├── core/                 ← 纯函数，无状态、不碰 DOM、不碰存储
│   ├── schema.js           集合名、角色、单位表、主题色、字号档位、settings/meta 默认值
│   ├── units.js            金额/数量取整、单位换算、时间与日切分
│   ├── stock.js            库存行模型：确定性 id、调拨、卖货扣减、补货建议
│   ├── merge.js            多端合并（LWW + 订单并集 + 库存按位置去重）
│   ├── perms.js            权限矩阵（owner / agent）
│   ├── stats.js            统计口径：销售额/实收/成本/毛利、畅销榜、按天序列
│   ├── agentLink.js         代理链接：短链接 + 带数据快照的长链接（兼容保留）
│   ├── agentBootTemplate.js 生成「代理入口 HTML」：内嵌数据 + iframe 写库 + 跳代理页
│   ├── csv.js              CSV 手写解析 + xlsx(SheetJS) + 导出下载
│   └── seed.js             示例数据
├── store/
│   ├── app.js              ★ 唯一可变层：state(reactive) + 派生 computed + 业务动作
│   └── nav.js              极简视图切换（不引路由库）
├── components/             AppIcon / ProductThumb / PickerField（通用选择器）/ SellSheet / ProductEditor /
│                           ImportSheet / AgentSheet / CategorySheet（两级分类管理）
├── views/                  Home / Products / Warehouses / Orders / Stats / Me
│                           （代理端复用同一套视图，按 showCost 隐藏成本与毛利；仓库入口对代理隐藏）
├── styles/app.css          亮暗两套 + 5 套主题色 + 响应式外壳
├── App.vue                 外壳：导航、主题注入、初始化
└── main.js                 全局注册 Varlet 组件（Popup/Button/Switch/Input）
```

依赖方向单向：`views/components → store → core → api`。
上层只读 state、只调 action；`core` 不许 import 存储；`api` 不许 import 业务。

> 想换存储（后端 / 云 KV / 文件）时，只改 `src/api/`：
> 在 `remote.js` 里实现 `contract.js` 的六个方法，然后在 `index.js` 的 `initStorage()` 里把它排到最前面即可，
> `store` 与 `views` 一行都不用动。

---

## 3. 数据模型

`stall3` 库里对象仓库 `docs`，每个 key 存一个集合（数组）。

| key | 内容 |
| --- | --- |
| `categories` | `{id,name,updatedAt}` 分类 |
| `products` | `{id,name,price,cost,other,unit,step,cat,barcode,motif,img,splitFrom,splitPer,createdAt,updatedAt}` |
| `stocks` | **库存是行不是字段**：`{id,productId,locType:'store'\|'warehouse',locId,qty,updatedAt}` |
| `orders` | `{id,storeId,agentId,at,items[],total,received,note,updatedAt}`，items 里 **price/cost/other 是下单时的快照** |
| `holds` | 挂单，结构同 orders |
| `stores` | `{id,name,role,mine,warehouseIds[],createdAt,updatedAt}` |
| `warehouses` | `{id,name,note,createdAt,updatedAt}` |
| `agents` | `{id,name,ownerName,parentStoreId,code,createdAt,updatedAt}` |
| `logs` | 操作日志 |
| `settings` | `{themeColor,dark,fontScale,shopName,updatedAt}` |
| `meta` | `{deviceId,activeStoreId,role,agentId,schemaVersion,updatedAt}` |
| `boot` | 仅代理 HTML 写入的一次性引导包，`initApp()` 读完立刻删除 |

要点：

- **库存行的 id 是确定性的**：`st-<productId>-<locType>-<locId>`。两台设备各自建同一行时 id 相同，合并不会算两遍。
- `qty` 允许为负（保留「欠货」现场能力），卖超时 `deductForOrder()` 会返回 `shortages` 供界面提示。
- 每个记录都有 `updatedAt`，它是 LWW（最后写入胜出）的唯一裁判。
- `unit/step` 就是为称重准备的：`kg` + `step: 0.01` 时能卖 `0.1 / 0.35 kg`，步长同时约束输入框和加减按钮。

---

## 4. 业务规则

**供货关系**：仓库（最高一级）→ 店铺（可被多个仓供货，`store.warehouseIds`）→ 代理（虚拟店铺，挂在 `agent.parentStoreId`）。

**调拨** `transfer(productId, 'warehouse', whId, 'store', storeId, qty)`：
整笔成功或整笔拒绝，源仓不足直接返回失败，不会出现「半路少货」。

**合并** `merge.js`（用于导入 JSON、代理上报）：
1. 同 id 取 `updatedAt` 大者；
2. 时间戳相同但内容不同 → 记为 conflict，保留本地值；
3. `orders / holds / logs` 走并集（不同设备各有各的单，谁也不能删谁）；
4. `stocks` **按「商品 + 位置」去重**，不按 id，防两设备各建一行算两遍；
5. `settings` 走 LWW；`meta` 的 `deviceId / role / agentId` 永不被远端覆盖；
6. 代理上报时只让 `orders / holds / logs` 生效（`AGENT_ALLOWED`），代理改不了商品和库存。

报告结构 `{added, updated, conflicts[], skipped[], deduped}`，`reportText()` 输出人话。

**权限** `perms.js`：`product:write / stock:write / warehouse:write / agent:write / store:write / order:edit / import:write`
只有 owner 有；`sell / hold / export / merge / settings:local` 两种角色都有。
界面藏按钮只是礼貌，`store` 的动作里还有一层拦截（代理点商品会看到「代理只能看商品」的提示）。

---

## 5. 主题 / 夜间 / 字号

- 主题色：5 套（青绿 jade / 靛蓝 indigo / 陶土 clay / 莓紫 plum / 岩灰 stone）。每套只定义 `--jade*` 一组自有变量，
  同时通过 `--hsl-primary` 三元组喂给 Varlet，组件主色自动跟着变。
- 夜间模式：整批覆盖同名 CSS 变量；Varlet 侧额外给 `--hsl-on-primary` 一个深色，避免浅亮主色配白字看不清。
- 字号：`body { zoom: var(--app-zoom) }`（0.92 / 1 / 1.1 / 1.2）。用 zoom 而不是改根字号，
  是为了让挂在 body 下的 Varlet 弹层一起缩放，不会出现「弹层字小、页面字大」。
- 三件套写在 `settings` 里，随库持久化，换设备也被 LWW 带过去。

---

## 6. 代理端是怎么工作的（站内页面 + 链接）

代理端不是「下载一个 HTML」，而是同一个站点里的另一个页面：**`agent.html`**。
店主在「我的 → 代理管理」里点一下就能复制链接：

| 方式 | 适用 | 行为 |
| --- | --- | --- |
| `agent.html?code=AG-8F2C` | 同一台设备 / 同一浏览器 | 直接读写同一份数据（同库 `stall3`）→ 真正的共用：代理卖一件，店主那边库存就少一件 |
| **代理入口 HTML**（`代理-小刘-AG-8F2C-入口.html`） | 代理换手机 | 文件内嵌整份数据；打开后页面用 iframe 加载站点的 `boot.html`，把数据 postMessage 给桥页写进对方的 `stall3`，再 `location.replace` 到 `agent.html?code=…`。全程自动，不用手动导入 |
| 代理数据包 `.json` | 备用 | 代理在「我的 → 导入并合并」里选文件 |

入口 HTML 能成立，是因为 `file://` 页面虽然写不了站点库，但可以 iframe 一个同源的页面、把数据交给它——
`boot.html` + `src/boot/main.js` 就是这个「写库桥」，它只接受 `{type:'stall-boot'}` 一种消息，幂等覆盖写入。

代理看到的是**和店主一模一样的界面**：收银、商品、订单、统计、我的（只少「仓库」一个入口），
「我的」里也有操作日志——代理的操作会记进同一本 `logs`，店主那边看得到。
能开单、能挂单、能看订单和自己/全店的销售额、能看操作日志；不能改商品、库存、店铺、分类。
**成本、毛利、货值、毛利率一次都不渲染**——数据仍在库里（合并与报表要用），只是 `showCost=false` 时这些块不出现；
`core/perms.js` 还有一层数据级拦截（代理点商品会提示「代理只能看商品」）。

跨设备回流：代理「我的 → 导出全部数据（JSON）」→ 店主「我的 → 导入并合并」。
合并规则见 `core/merge.js`：只认同 `orders / holds / logs`，商品与库存以店主为准，重复导入不会重复计单。

> 代理端从 v3.4 起**不再有单独界面**：`agent.html` 只是多页入口，脚本直接加载 `src/main.js`，
> 和 `index.html` 是同一套 App、同一套视图；身份在 `initApp({ agentCode })` 里按 `?code=` 判定。
> 数据可见性只由一个开关 `showCost` 控制（`store/app.js` 导出），视图里按它决定渲染成本/毛利相关块。

## 7. 功能清单

- **收银**：小票概览（今日销售额/单数/毛利/客单价；代理端把毛利换成实收）、手动开单、挂单与恢复、每日订单流。
  拍照识别与条码识别目前是**演示占位**（点了只弹提示，没有真识别）。
- **商品**：搜索（名称/条码）、**两级分类 chips（点大类带二级，选中大类后再出一排二级）**、分类管理弹层、库存概览、按品类画的占位图案（无图也不裂）、
  编辑（图片可**上传压缩到 600px 的 dataURL**，也可**直接贴 http(s) 外链**；外链失效自动回落成占位图案）、
  单位与步长、整卷/分装的父子关系；
  **新建商品时可顺手记「首笔库存」**（选进店内还是进某个仓库）。
- **仓库**：供货仓列表、货值汇总、明细弹层里做调拨、**「入库 / 盘点」面板**（给任意商品在本仓建/改库存行，空仓也能入）、补货建议。
- **订单**：时间范围 chips、按代理筛选、按天分组、改实收、删单。
- **统计**：销售额/实收/成本/毛利/毛利率（代理端只留销售额/实收/客单价）、近 7 天柱状图、畅销榜、代理贡献。
- **我的**：主题三件套、店铺切换与建店、代理管理、JSON 导出/导入合并、恢复示例数据、存储状态、
  **操作日志**（最近 6 条 + 全量弹层，记录了商品/库存/调拨/结算/挂单/导入/合并，最多留 120 条）。
- **导入**：CSV / xlsx 商品导入（自动认列、预览、确认后入库），可导出模板 CSV。

---

## 8. 已知限制（如实说明）

1. 浏览器存储是按设备隔离的：代理在**另一台**设备上要靠「带数据的链接」或数据包起步，
   之后两边的单据仍靠 JSON 手动回流（想实时同步要接 `api/remote.js` 的服务端）。
2. `.xlsx` 解析需联网（SheetJS CDN），断网只支持 CSV。
3. 拍照识别、条码识别是占位，未接真实识别。
4. 没有后端，没有账号体系；「同店多端」靠 JSON 导入合并，不是实时同步。
5. 数据只在本机浏览器里，清理站点数据 = 清空账本（重要数据请定期导出 JSON 备份）。
6. 构建现在是标准的**多页**输出：`dist/index.html`（店主端）+ `dist/agent.html`（代理端）+ `dist/assets/`，
   部署时整份 `dist/` 放到同一个域名下即可（代理链接就是那个域名下的 `agent.html`）。

---

## 9. 改代码时的几个坑（踩过）

- **别把 Vue reactive 对象直接交给 IndexedDB**：Proxy 不能结构化克隆，会 `DataCloneError`。
  `store/app.js` 的 `flush()` 里统一做了 `JSON.parse(JSON.stringify(v))` 净化，自己加新集合时走同一个出口就行。
- **Varlet `var-switch` 的 `size` 只收 px 数字/字符串**，写成 `"small"` 会在内部 `multiplySizeUnit` 里崩。
- **Varlet 组件要显式全局注册**（`main.js`），否则 `<var-popup>` 不报错但整块空白。
- **计算属性在 `<script setup>` 里要 `.value`**，在模板里反而不要（模板会自动解包）——
  `overviewOf('store', store.id)` 这种漏 `.value` 的 bug 表现是「库存永远是 0」，很难一眼看出。
- **别用 `totalQty` 去合计不同单位**（件 + kg 相加没有意义），界面上只报行数与金额。

---

## 10. v3.1 修正记录（按你的反馈）

1. **仓库没法入仓**：原来只能在「已有库存行」上改数量，没有库存行的商品根本进不来，空仓永远空着。
   现在仓库明细右上角有「入库 / 盘点」：搜商品 → 填数量 → 存，直接建/改该仓的库存行（填 0 等于清零）。
   相关：`src/views/WarehousesView.vue`（`inShow / inQty / saveIn`）。
2. **新增商品没有库存**：`saveProduct()` 现在返回商品 id，商品编辑里新增了「首笔库存」区块
   （选「进店内」或「进仓库」+ 数量 + 单位跟随商品单位），保存时建库存行并写日志。
   相关：`src/store/app.js`（`saveProduct` 返回值）、`src/components/ProductEditor.vue`。
3. **没有操作日志**：日志一直在写（`addLog`），只是没有界面。现在「我的」页有「操作日志」卡片
   （时间 / 类型 / 内容，最近 6 条 + 全部弹层）。相关：`src/store/app.js` 新增 `logs` 计算属性、`src/views/MeView.vue`、`.log-row` 样式。
4. 顺带修的两处体验问题：
   - Varlet Snackbar 是 `position:fixed` 的整块，会挡住它下方的点击（比如商品页库存卡），改为容器 `pointer-events:none`、气泡本身可点。
   - 日志时间列加宽 + 不换行；日志类型标签补上 `warehouse / settle / hold / edit / import / system`，不再一律显示「操作」。

---

## 11. v3.2 修正记录

1. **代理端改成独立可用**：原来生成的 HTML 靠「写同源 IndexedDB + 跳主程序」，必须托管到 `/agents/…` 才能用；
   现在这份 HTML 自带卖货界面与商品快照，双击打开即可开单，单据落本机 localStorage，导出 JSON 交回店主合并。
   相关：新增 `src/core/agentTemplate.js`，`store/app.js` 的 `buildAgentHtml()` 改为调用它，
   `components/AgentSheet.vue` 去掉「主程序地址」输入并更新说明。
2. **商品图片支持外链**：商品编辑里新增「图片链接」，支持 `http(s)://` 与 `data:image/`，与上传二选一；
   `ProductThumb` 加了加载失败回落（外链 404 / 防盗链时显示品类图案，不再是破图）。
3. 代理端样式独立（不依赖主程序 CSS 与 Varlet），桌面打开会居中到 560px 宽，手机全屏。

---

## 12. v3.3 修正记录（代理端改成链接）

1. 代理端从「下载独立 HTML」改成「站点内的一个页面」：新增 `agent.html` 多页入口 + `src/agent/`，
   店主发链接而不是发文件；同一浏览器下两边读写同一份数据，库存真正联动。
2. 新增 `src/core/agentLink.js`：短链接 + 带数据快照的长链接（base64url），首次跨设备打开即可用。
3. 代理页不渲染成本与毛利（字段保留），只有售价 / 可卖 / 单据 / 上报。
4. 构建改成多页（`index.html` + `agent.html`），不再有单文件打包；`vite.config.js` 去掉了 singlefile 插件。
5. 又踩了一次同一个坑：Vue 的 reactive 数组直接写 IndexedDB 会 `DataCloneError`，
   代理端落盘统一先过 `JSON.parse(JSON.stringify())`。

---

## 13. v3.4 修正记录（代理 = 同款界面 + 二级分类）

按「代理要和店主一模一样，只是看不到成本和毛利」重做了一轮：

1. **代理端不再有单独界面**：删掉 `src/agent/`（AgentPage / agentStore / agent.css），
   `agent.html` 的脚本改成 `/src/main.js`，和 `index.html` 加载同一个 App。身份靠 `initApp({ agentCode })`
   从 `?code=` 判定，`meta.role=AGENT`、`meta.agentId`、`activeStoreId=该代理的 parentStoreId`。
2. **一个开关控制可见性**：`store/app.js` 导出 `showCost = computed(() => !isAgent)`。
   HomeView（毛利→实收）、ProductsView（货值卡→可卖数、没填成本横幅、毛利说明）、
   StatsView（成本/毛利/毛利率/单品毛利）、OrdersView（行成本、合计成本与毛利）、SellSheet（抹零说明）
   都按它条件渲染。数据里的 `cost/other` 原样保留，合并与报表照常用。
3. **代理能做店主能做的事**：开单、挂单、看订单、看销售额与客单价、看操作日志、导出数据；
   不能改商品/库存/店铺/分类（`allow()` 拦一层，core 再拦一层）。代理端隐藏「仓库」入口与建店、恢复示例数据。
4. **换设备的两种起步方式**：短链接只带编号——本机没数据时显示引导屏（可选取店主给的 JSON 文件）；
   带数据链接（`&s=`）首次打开自动落地快照。快照现在带全账（含订单、挂单、日志），
   代理的界面上记录是齐的，只是不显示成本毛利。链接长度约 8.8KB。
5. **新增两级分类管理**：`components/CategorySheet.vue`（一级列表 + 缩进二级、改名、+二级、删除），
   入口在商品页 chips 末尾；商品页 chips 用 `categoryTree` 显示（点一级会带上它的二级，选中一级后出现二级那一排）；
   ProductEditor 的分类下拉改成 `optgroup` 分组。`saveCategory()` 拦同级重名，`deleteCategory()`
   在有二级或有商品时拒绝。
6. 自检：`_check/check5.py` 按新版重写（链接、同款界面、代理开单回流、新设备引导/带数据落地、导出角色），
   新增 `_check/check6.py`（两級分类增删筛 + 代理四页均无「成本/毛利」字样 + 店主端仍可见成本）；
   `check.py / check2.py / check3.py / check5.py / check6.py` 全部 PASS。

---

## 14. v3.5 修正记录（选择器 / 分类重做 / 数量输入 / 头像 / 入口 HTML / 存储方案）

1. **原生 `<select>` 全换掉**：新增 `components/PickerField.vue`——一个像输入框的按钮 + 底部选择层，
   选项超过 7 个自动出搜索框，选中项打勾，二级分类缩进显示；每次打开清空搜索词。
   `ProductEditor` 的单位、分类、首笔库存仓库、分装父商品四处都换成它；`CategorySheet` 的「挂在哪个一级下」同样用它。
2. **分类管理重做**（`CategorySheet.vue` 整篇重写）：结构是「顶部统计 + 搜索 + 新建表单；一级分类卡片可折叠；
   每行显示商品数与二级数；改名就地编辑；底部「未分类商品」逐行给一个选择器，选完立刻落库」。
   新增 `store/app.js` 的 `setProductCategory(productId, catId)`（带 `product:write` 拦截、写日志、`touch('products')`），
   解决「分类只能建和删、散货永远归不了位」的问题。
3. **收银数量可直接输入**：选品行的 `<b class="qty">` 改成 `input.qty-in`（`inputmode=decimal`、聚焦全选、
   `change` 与回车都落库），称重商品（kg）不用再靠 +0.1 点到手指疼；结算行本来就有输入框，保留。
4. **头像可换**：`schema.defaultSettings()` 增 `avatar: ''`；「我的」身份卡头像变成按钮，
   点开可「从相册选一张（压到 128px 存 dataURL）/ 贴图片外链 / 恢复默认」，值进 `settings`，随库同步。
5. **存储方案第一次打开定下来**：`api/index.js` 加 `stall3:driver` 偏好（`readDriverPref/saveDriverPref/clearDriverPref`
   + `factoryOf`）。第一次按 IndexedDB → localStorage → 内存探测，成功后把种类写回 localStorage；
   之后启动直接把上次那种排到候选首位，全部失败才清偏好重探。
6. **「我的」显示用量**：新增 `api.storageUsage()`（`navigator.storage.estimate()` 拿 IndexedDB 用量/配额，
   localStorage 按 2 字节/字符累加 key+value），「我的」里三行：存储方案 / IndexedDB 用量·配额 / localStorage 用量·键数，
   带「刷新用量」按钮。
7. **代理「带数据」改成入口 HTML + iframe 写库**：新增 `core/agentBootTemplate.js`（生成自包含 HTML）、
   `boot.html` + `src/boot/main.js`（写库桥）、`store.agentBootFile()`；`AgentSheet` 的「带数据的链接」换成
   「下载入口 HTML」。长链接（`&s=` 快照）不再作为推荐路径，代码保留向后兼容。
8. 自检：新增 `_check/check7.py`（存储方案记忆与用量、头像上传与持久化、数量键盘输入、分类弹层新交互、
   PickerField、代理页日志）；`check5.py` 的带数据链路改成「下载入口 HTML → file:// 打开 → 自动跳代理页」，
   `check6.py` 改成操作新分类界面与新选择器。六套全 PASS。

---

## 15. v3.6 修正记录（双身份 / 清空存储 / 分类入口）

1. **一台设备可同时拥有店主与代理身份**：角色不再读库里的 `meta.role`，改成「本机身份」`state.viewRole + viewAgentId`，
   存 `localStorage['stall3:identity']`（空 = 店主，否则是代理 id）。因为两个身份共用同一个 `stall3` 库，
   把角色写进库会让代理页一开、店主页也变成代理。现在：
   - 「我的 → 身份」列出店主 + 本库所有代理（带「挂在哪个店」），点一下就切，不用重新加载、不丢数据；
   - 代理链接 `?code=` 仍会直接把身份切成该代理并记住；刷新后保持；
   - 切身份时 `activeStoreId` 跟着走（代理 → 它的上级店铺；店主 → 自己的店），`showCost`/导航/只读逻辑自动跟着变。
2. **清空存储**（「我的」存储卡两个按钮）：
   - `clearStoreData('indexeddb')` 清 `docs` 里的全部键（不 `deleteDatabase`，避免被别的标签页占住卡死），
     重开后回到示例账本；
   - `clearStoreData('localstorage')` 删掉所有 `stall3:` 前缀的键（含存储方案记忆与本机身份）；
   - 两者都走 Varlet `Dialog()`（注意是函数式调用、文案用 `confirmButtonText`），清完 `location.reload()`。
3. **分类管理入口挪位**：从商品页筛选 chips 里搬进顶栏（`aria-label="分类管理"`，图标 `list`）。
   筛选 chips 只放筛选条件，结构维护放操作区，避免「想筛分类却点开管理弹层」。
4. 自检：新增 `_check/check8.py`（双身份列表与切换、身份记忆、切回店主恢复仓库/成本、顶栏入口、
   清空 localStorage 与 IndexedDB 的确认与结果）；`check2.py` 的导入按钮改成按 `aria-label="导入"`；
   七套自检全 PASS。

---

## 16. v3.7 第一步：图片优化 + Bug 修复

1. **商品图变大**：商品列表缩略图从 44px 提到 64px，卡片圆角/阴影微调，图片更醒目。
2. **订单列表缩略图**：每笔订单行左侧加 36px 商品缩略图（取第一个商品的图，没有就回退到品类 motif），一眼能认出是什么货。
3. **商品介绍字段**：商品模型加 `desc` 字段，编辑页加输入框（可选一句话描述），列表卡片显示在名称下方（省略一行）。
4. **二级目录部署 404 修复**：`agentLinks()` 之前用 `location.href.replace(/index\.html.*$/, '')` 算基址，
   部署到子目录（如 `/stall/`）时链接拼接不对。改成 `location.origin + location.pathname.replace(/[^/]*$/, '')`，
   直接从路径取目录，不依赖文件名，任何子目录都能算对。
5. **Snackbar 位置**：从底部挪到顶部（`position: 'top'` + CSS `top: max(12px, safe-area)`），
   不再挡住底部导航栏和卡片操作。
6. **长文字点击展开**：订单行商品名默认省略一行，点击后展开显示全部商品名（再点收起），
   不用进详情就能看到整单内容。

---

## 17. v3.7 第二步：收银台设置 + 支付方式/找零/折扣/播报

1. **收银台设置**（我的 → 收银台）：店主可配、代理共用只读：
   - 显示成本/毛利开关（代理永远不显示）
   - 收款后语音播报开关（speechSynthesis 读金额/找零）
   - 最低折扣（8 折起等，低于此不给折）
   - 微信/支付宝收款码图片链接（http/https）
2. **支付方式**：结算页底部四选一（微信/支付宝/现金/其他），订单记录 `paymentMethod` 字段。
3. **现金找零**：选现金后显示实收输入框 + 找零自动计算 + 快捷金额按钮（应收/40/500/1000）。
4. **折扣**：结算页 chips 按店主设的最低折扣到 10 折，步进 0.5 折；折扣后应收重算、原价划线、省多少。
5. **语音播报**：收款后 `speak()` 读「应收 X，实收 Y，找零 Z」（现金）或「收款 X」，可在设置关。
6. **收款方式统计**：统计页新增「收款方式」区块，按微信/支付宝/现金/其他分组统计笔数和金额。
7. **分类 tabs**：商品页和收银页的分类筛选从圆角 chip 改成下划线 tabs（全部/分类名），和参考图一致。
