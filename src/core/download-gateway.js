/**
 * 云端文件的对外下载入口
 * --------------------------------------------------------------------------
 * 临时文件真实地址在 tempfile.org，但用户复制出去的链接统一换成 8-3.de5.net：
 *   https://8-3.de5.net/dl/?id=<fileId>&name=<原始文件名>
 *
 * 8-3 是静态站，不能反向代理二进制；/dl/ 是一个轻下载页：
 * 带文件名时用 fetch + Blob 存成正确中文名，没带文件名时直接转到 /download。好处是：
 *   1. 分享出去的是自己的品牌域名，不像第三方临时网盘；
 *   2. 以后要换存储服务，只改 /dl/ 页，历史链接不用重新发；
 *   3. 微信里先打开 8-3，再引导到系统浏览器，比直接甩 tempfile 链接更容易点开。
 *
 * 注意：自动同步、拉包、解析仍然必须用原始 downloadUrl（tempfile 域），
 * 这里只负责「给人看、给人点」的链接；/dl/ 页本身只对单次下载做 CORS 读取。
 */
import { CLEAN_DOMAIN } from './domain'

const ID_RE = /^[A-Za-z0-9_-]{5,}$/

function originForGateway () {
  try {
    const host = location.hostname
    if (host === CLEAN_DOMAIN || host === '83.fivecc.cn') return 'https://' + CLEAN_DOMAIN
    /* 本地 / 预览环境用当前源，方便直接点 /dl/ 验证跳转 */
    return location.origin
  } catch (e) {
    return 'https://' + CLEAN_DOMAIN
  }
}

function fileIdOf (fileOrId) {
  if (!fileOrId) return ''
  if (typeof fileOrId === 'string') {
    const text = fileOrId.trim()
    if (ID_RE.test(text)) return text
    try {
      const u = new URL(text)
      const parts = u.pathname.split('/').filter(Boolean).filter(x => x !== 'download')
      return parts[parts.length - 1] || ''
    } catch (e) { return '' }
  }
  const direct = String(fileOrId.fileId || fileOrId.id || '').trim()
  if (ID_RE.test(direct)) return direct
  return fileIdOf(fileOrId.downloadUrl || fileOrId.url || '')
}

/**
 * 取原始文件名。
 * --------------------------------------------------------------------------
 * tempfile 上传接口会把中文文件名按 Latin-1 再编码一次（例如“商品明细.csv”
 * 变成“æ...ç».csv”），下载响应里的 filename 也是坏的。文件本体没有坏，
 * 所以这里把 App 里本来就知道的中文名字带进 /dl/ 链接，由下载页用 blob +
 * download 属性改回正确名字；不能再依赖 tempfile 的 Content-Disposition。
 */
function fileNameOf (fileOrId) {
  if (!fileOrId || typeof fileOrId === 'string') return ''
  return String(fileOrId.name || fileOrId.filename || '').trim()
}

/** 把 tempfile 的文件 id / 下载地址换成 8-3 的下载入口；识别不出来时保留原链接。 */
export function publicDownloadUrl (fileOrId) {
  const id = fileIdOf(fileOrId)
  if (!ID_RE.test(id)) {
    return typeof fileOrId === 'string' ? fileOrId : String((fileOrId && fileOrId.downloadUrl) || '')
  }
  const name = fileNameOf(fileOrId)
  return originForGateway() + '/dl/?id=' + encodeURIComponent(id) +
    (name ? '&name=' + encodeURIComponent(name) : '')
}
