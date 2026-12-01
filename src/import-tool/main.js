/**
 * 批量录入工具的独立入口。
 * 只挂这一个页面，不加载账本 store：工具本身不碰本机数据，
 * 填完通过 localStorage + postMessage 把行交回主应用的商品导入。
 */
import { createApp } from 'vue'
import '@varlet/ui/es/style.mjs'
import '../styles/app.css'
import ImportToolApp from './ImportToolApp.vue'

createApp(ImportToolApp).mount('#bulk')
