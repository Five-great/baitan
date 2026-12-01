/**
 * 应用入口：只做三件事
 * 1) 引入 Varlet 的基础样式（组件用到的 CSS 变量都在这里）
 * 2) 全局注册用到的几个 Varlet 组件，让模板里能直接写 <var-popup> / <var-button>
 * 3) 挂载 App.vue
 *
 * 数据加载不放这里：store 的 initApp() 负责探测存储 + 读数据，
 * 这样 UI 与存储实现（IndexedDB / localStorage / 远端）完全解耦。
 */
import { createApp } from 'vue'
import { Popup, Button, Switch, Input, Snackbar, Dialog } from '@varlet/ui'
import '@varlet/ui/es/style.mjs'
import './styles/app.css'
import App from './App.vue'
import { tip } from './store/app'
/* 单标签守卫：同一个浏览器只跑一个页面，重复打开时把旧标签提到前面 */
import { installSingleTab } from './core/singleTab'
/* 控制台报错也留一份在页面上：手机上没有控制台，出问题只能靠这个面板 */
import { installConsoleWatch } from './core/consoleWatch'
import { maybeShowWechatGuide } from './core/wechat-guide'
import { redirectToCleanDomain } from './core/domain'
/* 弹窗开合时保住页面滚动位置，避免关掉弹窗直接回到顶部 */
import './core/scroll-restore'
/* 分片 404（站点更新后旧 HTML 指着旧 hash）自动刷新一次，别让功能"点了没反应" */
import { installChunkRecovery } from './core/chunk-recovery'

installChunkRecovery()

/* 控制台报错面板一直有；开发者模式的 console / 网络抓包等真正打开时再装上（见 App.vue） */
installConsoleWatch()

const app = createApp(App)

/* 组件注册：模板里用 kebab-case（<var-popup>）也能解析到 VarPopup */
app.component('VarPopup', Popup)
app.component('VarButton', Button)
app.component('VarSwitch', Switch)
app.component('VarInput', Input)

/* Dialog 是函数式调用，挂到全局方便调试 */
window.$dialog = Dialog
/* 提示气泡也挂出去，排查「为什么没弹」时直接在控制台打 $tip('测试') */
window.$tip = tip

/* 同步编解码调试入口：$codec.mode() 看压缩/解析是否真的跑在 Worker 线程，
   $codec.encodePack(obj) / decodePack(text) 可单独验证往返 */
import { encodePack, decodePack, codecMode, codecSelfTest } from './core/sync-codec'
window.$codec = { encodePack, decodePack, mode: codecMode, test: codecSelfTest }

/* 全量包调试入口：$pack.export('s-xxxx') 看一家店的包与时耗（现场排查"导出卡"用） */
import { exportStorePackReady, packLastMode, importStorePack } from './store/app'
window.$pack = { export: exportStorePackReady, import: importStorePack, mode: packLastMode }



/* 【界面】-单标签：只有店主主页面（index.html）才做单标签守卫。
   代理入口（agent.html）本来就要单独开一个页面看代理视角，不能把它挡在门外。
   守卫内部先问 0.2 秒「有没有别的页面」，没人应答才真正挂载。 */
const isAgentEntry = /agent\.html/i.test(location.pathname)
async function boot () {
  /* 【环境判断优先】非微信浏览器打开 83.fivecc.cn：不初始化任何业务，先同路径跳到 8-3.de5.net。
     跳转失败才继续后续逻辑。分享链接本身仍统一用 83 生成。 */
  if (redirectToCleanDomain()) return
  /* 微信内打开 83：先停在引导页，复制 8-3 链接去外部浏览器；
     用户点「仍在微信里打开」后才继续挂载，后续品牌域名/IP 物料统一显示 83.fivecc.cn。 */
  try { await maybeShowWechatGuide() } catch (e) {}
  if (isAgentEntry) app.mount('#app')
  else installSingleTab(() => app.mount('#app'))
}
boot()
