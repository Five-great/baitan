/**
 * 【图片】-图床上传（img.scdn.io）
 *
 * 为什么要有它：商品图/头像以前都压成 dataURL 直接塞进 IndexedDB，
 * 一张 600px 的图 ≈ 40–70KB，500 个商品就是二三十兆，手机很快就满。
 * 开启图床后本机只存一个 https 链接，导出包也小得多。
 *
 * 服务端约束（官方文档 + 实测，2026-11-17）：
 *   · 唯一上传入口 POST https://img.scdn.io/api/v1.php，字段名 image
 *   · 固定用 ESA-大陆域名 esaimg.cdn1.vip（大陆往返最快；同文件换域名可取，不改存量链接）
 *   · storage_destination=local；outputFormat 传了不生效，干脆不传
 *   · 限流：5 秒 5 次 / 60 秒 120 次 → 这里串行上传 + 每次至少间隔 1s，宁慢不撞 429
 *
 * 失败策略：抛错，由调用方回退成本地 dataURL —— 图床挂了不能让人存不了商品。
 */

export const IMG_HOST = {
  endpoint: 'https://img.scdn.io/api/v1.php',
  cdn: 'esaimg.cdn1.vip',
  /* 单张允许的等待上限：手机弱网下 20 秒还没动静就当失败，别把编辑表单卡死 */
  timeout: 20000,
  /* 两次上传的最小间隔（ms）。官方短窗口是 5 秒 5 次，1s 间隔既合规又不至于太慢 */
  gap: 1000
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

/* 串行队列：所有上传排一条队，保证不会同时打出去撞限流 */
let chain = Promise.resolve()
let lastAt = 0

function enqueue (task) {
  const run = async () => {
    const wait = Math.max(0, IMG_HOST.gap - (Date.now() - lastAt))
    if (wait) await sleep(wait)
    lastAt = Date.now()
    return task()
  }
  const next = chain.then(run, run)
  /* 队尾吞掉异常，免得上一条失败把整条队列卡死 */
  chain = next.catch(() => {})
  return next
}

/**
 * 压缩图片：按最长边缩到 max，输出 jpeg。
 * 返回 { dataUrl, blob, width, height } —— dataUrl 用于回退存本机，blob 用于上传。
 */
export function compressImageFile (file, max = 600, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('read-failed'))
    reader.onload = ev => {
      const img = new Image()
      img.onerror = () => reject(new Error('image-load-failed'))
      img.onload = () => {
        try {
          const scale = Math.min(1, max / Math.max(img.width, img.height))
          const cv = document.createElement('canvas')
          cv.width = Math.max(1, Math.round(img.width * scale))
          cv.height = Math.max(1, Math.round(img.height * scale))
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height)
          const dataUrl = cv.toDataURL('image/jpeg', quality)
          cv.toBlob(blob => {
            if (!blob) { reject(new Error('blob-failed')); return }
            resolve({ dataUrl, blob, width: cv.width, height: cv.height })
          }, 'image/jpeg', quality)
        } catch (e) { reject(e) }
      }
      img.src = ev.target.result
    }
    reader.readAsDataURL(file)
  })
}

/**
 * 上传一个图片 blob/file 到图床，返回可直接放进 <img src> 的 https 链接。
 * 失败（网络/限流/格式/服务端 5xx）统一抛错，错误信息带状态码，界面好提示。
 */
export function uploadToImgHost (blobOrFile) {
  return enqueue(async () => {
    const fd = new FormData()
    const name = 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '.jpg'
    fd.append('image', blobOrFile, blobOrFile.name || name)
    fd.append('storage_destination', 'local')
    fd.append('cdn_domain', IMG_HOST.cdn)

    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), IMG_HOST.timeout)
    try {
      const res = await fetch(IMG_HOST.endpoint, { method: 'POST', body: fd, signal: ctl.signal })
      const text = await res.text()
      let json = null
      try { json = JSON.parse(text) } catch (e) { /* 非 JSON 走下面统一错误 */ }
      if (!res.ok || !json || json.success !== true || !(json.url || (json.data && json.data.url))) {
        const msg = (json && (json.message || json.error)) || ('HTTP ' + res.status)
        throw new Error(msg)
      }
      return json.url || json.data.url
    } finally {
      clearTimeout(timer)
    }
  })
}


/** dataURL → Blob（迁移老图时用：老数据里存的是 base64，上传要先转成二进制） */
export function dataUrlToBlob (dataUrl) {
  return new Promise((resolve, reject) => {
    try {
      const comma = dataUrl.indexOf(',')
      const head = dataUrl.slice(0, comma)
      const body = dataUrl.slice(comma + 1)
      const mime = (head.match(/data:([^;]+)/) || [])[1] || 'image/jpeg'
      let bytes
      if (/;base64/i.test(head)) {
        const bin = atob(body)
        const arr = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
        bytes = arr
      } else {
        const txt = decodeURIComponent(body)
        const arr = new Uint8Array(txt.length)
        for (let i = 0; i < txt.length; i++) arr[i] = txt.charCodeAt(i)
        bytes = arr
      }
      resolve(new Blob([bytes], { type: mime }))
    } catch (e) { reject(e) }
  })
}
