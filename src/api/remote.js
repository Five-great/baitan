/**
 * 远端存储适配器（示例，默认不启用）
 * --------------------------------------------------------------------------
 * 这是「想把数据放到自己服务器」时的模板：
 *   const remote = createRemoteAdapter({ baseUrl: 'https://api.example.com/stall', token })
 *   await initStorage({ adapter: remote })
 * 只要满足 contract.js 里那 6 个方法，上层（store / 合并 / 界面）一行都不用改。
 *
 * 约定：GET /:key 返回该 key 的 JSON；PUT /:key 覆盖写；DELETE /:key 删除；
 *       DELETE / 清空。真实项目里记得带鉴权与版本号。
 */
export function createRemoteAdapter ({ baseUrl, token = '', timeout = 8000 } = {}) {
  const headers = () => ({
    'Content-Type': 'application/json',
    ...(token ? { Authorization: 'Bearer ' + token } : {})
  })

  async function req (method, path, body) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeout)
    try {
      const res = await fetch(baseUrl.replace(/\/$/, '') + path, {
        method,
        headers: headers(),
        signal: ctrl.signal,
        body: body === undefined ? undefined : JSON.stringify(body)
      })
      if (!res.ok) throw new Error('http-' + res.status)
      if (method === 'GET') return await res.json()
      return true
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    kind: 'remote',
    label: '远端 · ' + baseUrl,
    async init () { await req('GET', '/ping').catch(() => true) },
    async read (key) { return req('GET', '/' + encodeURIComponent(key)) },
    async write (key, value) { return req('PUT', '/' + encodeURIComponent(key), value) },
    async remove (key) { return req('DELETE', '/' + encodeURIComponent(key)) },
    async clear () { return req('DELETE', '/') }
  }
}
