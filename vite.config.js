import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

/* 多页构建：店主端 index.html + 代理端 agent.html + 写库桥 boot.html + 宣传主页 home/index.html。
   宣传页独立入口，不加载账本 store，构建后通过 /home/ 访问。
   不再打成单文件 —— 代理端要作为一个可访问的链接存在。 */
export default defineConfig({
  base: './',
  plugins: [vue()],
  build: {
    target: 'es2019',
    minify: false,              // 保留注释，交付时源码可读
    reportCompressedSize: false,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        agent: resolve(__dirname, 'agent.html'),
        boot: resolve(__dirname, 'boot.html'),
        home: resolve(__dirname, 'home/index.html'),
        audioTest: resolve(__dirname, 'audio-test.html'),
        importTool: resolve(__dirname, 'import-tool.html')
      }
    }
  }
})
