# tempfile Worker 代理（可选）

应用默认直连 tempfile，不配置 Worker 也能正常用。

需要绕过下载接口 CORS 或直连不稳定时：

1. 在 Cloudflare Workers 新建 Worker，把 `tempfile-proxy.js` 内容贴进去部署。
2. 回到应用控制台执行：

```js
stallTempConfig.set({ proxyBase: 'https://你的-worker.workers.dev' })
```

3. 控制台出现「Worker 代理失败，回退直连」说明 Worker 不可达，应用会自动改直连，不影响现场使用。

安全：Worker 只允许代理 `https://tempfile.org`，不会变成任意 URL 跳板。分组 token 仍由应用通过 `X-Folder-Token` 转发，Worker 不落盘、不记录。
