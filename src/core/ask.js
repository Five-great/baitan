/**
 * 【界面】-统一的确认框
 * 原来有几处用了 window.confirm / window.prompt：在手机上会弹浏览器原生框，
 * 顶部还带一串网址，既丑又会让人以为跳到了别的网站。这里统一换成 Varlet 的 Dialog。
 *
 * 用法：
 *   if (!await ask({ title: '删除商品？', message: '删掉会连库存记录一起清空', confirmText: '删除' })) return
 */
import { Dialog } from '@varlet/ui'

export async function ask ({ title = '确认操作', message = '', confirmText = '确定', cancelText = '取消' } = {}) {
  const answer = await Dialog({
    title,
    message,
    confirmButton: true,
    cancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText
  })
  return answer === 'confirm'
}

/** 只提示、没有取消按钮的那种（替代 alert） */
export async function tell ({ title = '提示', message = '', confirmText = '知道了' } = {}) {
  const answer = await Dialog({
    title,
    message,
    confirmButton: true,
    cancelButton: false,
    confirmButtonText: confirmText
  })
  return answer === 'confirm'
}
