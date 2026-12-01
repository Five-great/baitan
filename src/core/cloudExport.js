/**
 * 云导出：把「导出文件」先传成 tempfile 独立文件，再把下载链接交给用户。
 * --------------------------------------------------------------------------
 * 解决的是微信内置浏览器里点下载没反应、文件被拦的问题：
 *   本地导出 = 浏览器直接下载（微信里经常打不开）
 *   云导出   = 先上传，拿到 1 小时有效的链接，复制到系统浏览器下载
 *
 * 只有用户在本机「我的 → 数据同步」里明确开启 cloudExport 才会走这里；
 * 没有开启时，所有导出仍然保持原来的本地下载，不擅自把用户的数据传到第三方。
 */
import { reactive } from 'vue'

export const cloudExportState = reactive({
  /** 上传中：界面先给反馈，别让按钮看起来没点动 */
  busy: false,
  show: false,
  name: '',
  url: '',
  size: 0,
  expiresAt: 0,
  error: ''
})

/** 开始上传：文件名先亮出来，结果面板等成功后再弹 */
export function beginCloudExport (name = '') {
  cloudExportState.busy = true
  cloudExportState.show = false
  cloudExportState.name = name
  cloudExportState.url = ''
  cloudExportState.size = 0
  cloudExportState.expiresAt = 0
  cloudExportState.error = ''
}

/** 上传成功：展开结果面板，链接和到期时间都由这里统一展示 */
export function finishCloudExport ({ name, url, size = 0, expiresAt = 0 } = {}) {
  cloudExportState.busy = false
  cloudExportState.show = true
  cloudExportState.name = name || cloudExportState.name
  cloudExportState.url = url || ''
  cloudExportState.size = Number(size) || 0
  cloudExportState.expiresAt = Number(expiresAt) || 0
  cloudExportState.error = ''
}

/** 上传失败：结果面板显示原因，同时保留关闭入口，不让页面卡在转圈 */
export function failCloudExport (message = '') {
  cloudExportState.busy = false
  cloudExportState.show = true
  cloudExportState.url = ''
  cloudExportState.error = String(message || '上传失败，请稍后重试')
}

export function closeCloudExport () {
  cloudExportState.show = false
  cloudExportState.error = ''
}
