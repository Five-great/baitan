/**
 * 可选 Cloudflare Worker：tempfile.org 反向代理
 * --------------------------------------------------------------------------
 * 用途：解决 tempfile 下载接口无 CORS、以及部分网络直连不稳定的问题。
 * 部署后把 Worker 根地址填进应用：
 *   stallTempConfig.set({ proxyBase: 'https://你的-worker.workers.dev' })
 *
 * 请求格式：GET/POST/... https://worker/?url=<encodeURIComponent(tempfile完整URL)>
 * 只允许代理 https://tempfile.org 下的地址，避免变成公开跳板。
 */
const ALLOW_ORIGIN = 'https://tempfile.org'

function cors (origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Folder-Id,X-Folder-Token,X-Requested-With',
    'Access-Control-Expose-Headers': 'Content-Disposition,Content-Length,X-RateLimit-Limit,X-RateLimit-Remaining,X-RateLimit-Reset,Retry-After',
    'Access-Control-Max-Age': '86400'
  }
}

export default {
  async fetch (request) {
    const origin = request.headers.get('Origin') || ''
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(origin) })
    }
    const u = new URL(request.url)
    const target = u.searchParams.get('url')
    if (!target) {
      return new Response(JSON.stringify({ success: false, error: 'missing url' }), {
        status: 400, headers: { 'Content-Type': 'application/json', ...cors(origin) }
      })
    }
    let t
    try { t = new URL(target) } catch (e) {
      return new Response(JSON.stringify({ success: false, error: 'bad url' }), {
        status: 400, headers: { 'Content-Type': 'application/json', ...cors(origin) }
      })
    }
    if (t.protocol !== 'https:' || t.hostname !== 'tempfile.org') {
      return new Response(JSON.stringify({ success: false, error: 'target not allowed' }), {
        status: 403, headers: { 'Content-Type': 'application/json', ...cors(origin) }
      })
    }
    const headers = new Headers(request.headers)
    headers.delete('host')
    headers.delete('origin')
    headers.delete('referer')
    const init = { method: request.method, headers, redirect: 'follow' }
    if (request.method !== 'GET' && request.method !== 'HEAD') init.body = request.body
    const res = await fetch(t.toString(), init)
    const out = new Headers(res.headers)
    for (const [k, v] of Object.entries(cors(origin))) out.set(k, v)
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out })
  }
}
