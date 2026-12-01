/**
 * 同步数据编解码线程（Web Worker）
 * --------------------------------------------------------------------------
 * 为什么单独开线程：一轮自动同步里最吃 CPU 的不是网络，而是这几步同步代码：
 *   ① 把整店数据 JSON.stringify → ② LZString 压缩成 base64 文本（上传用）
 *   ③ 把下载回来的文本解压 → ④ JSON.parse 成对象（合并用）
 * 数据一大（几百单 + 上千条库存流水），这几步一次就要几十到几百毫秒，
 * 正好卡在收银点「+」「结算」的瞬间，手感就是"点了没反应"。
 *
 * 放到 Worker 里以后，主线程只负责「发对象 / 收对象」，压缩和解析都在另一条线程上跑，
 * 收银、加减、结算不会被同步卡住。
 *
 * 通信协议（一一对应）：
 *   { id, op: 'encode', payload: pack }        → { id, result: 'PACK1:....' }
 *   { id, op: 'decode', payload: text }        → { id, result: pack }
 *   { id, op: 'stringify', payload: obj }      → { id, result: text }
 *   { id, op: 'parse', payload: text }         → { id, result: obj }
 * 出错统一回 { id, error: '...' }，由主线程决定要不要退回同步实现。
 */
import LZString from 'lz-string'

/** 与主线程 parsePack 完全一致的容错：BOM、首尾空白、聊天工具加的说明行、老版 PACK1 压缩包 */
function decodeText (raw) {
  let t = String(raw || '').replace(/^\uFEFF/, '').trim()
  if (!t) throw new Error('内容是空的')
  if (/^PACK1:/i.test(t)) {
    const plain = LZString.decompressFromBase64(t.slice(6).replace(/\s+/g, ''))
    if (!plain) throw new Error('压缩包不完整（可能被截断了）')
    return JSON.parse(plain)
  }
  try { return JSON.parse(t) } catch (e) {}
  const a = t.indexOf('{')
  const b = t.lastIndexOf('}')
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1))
  throw new Error('数据包格式不对')
}

function encodePack (pack) {
  return 'PACK1:' + LZString.compressToBase64(JSON.stringify(pack))
}

/** 主线程已经 stringify 好的 JSON 文本：只在这里压缩，避免结构化克隆不了代理对象 */
function encodeText (json) {
  return 'PACK1:' + LZString.compressToBase64(String(json || ''))
}

self.onmessage = function (e) {
  const msg = e.data || {}
  const id = msg.id
  try {
    /* 握手：主线程用它确认"这条线程真的起来了"，起不来就立刻退回主线程，不用等超时 */
    if (msg.op === 'ping') {
      self.postMessage({ id, pong: true })
      return
    }
    let result
    if (msg.op === 'encode') result = encodePack(msg.payload)
    else if (msg.op === 'encodeText') result = encodeText(msg.payload)
    else if (msg.op === 'decode') result = decodeText(msg.payload)
    else if (msg.op === 'stringify') result = JSON.stringify(msg.payload)
    else if (msg.op === 'parse') result = JSON.parse(msg.payload)
    else throw new Error('未知操作：' + msg.op)
    self.postMessage({ id, result })
  } catch (err) {
    self.postMessage({ id, error: (err && err.message) ? err.message : String(err) })
  }
}
