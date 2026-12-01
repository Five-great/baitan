/**
 * 「数字看全」弹层
 * --------------------------------------------------------------------------
 * 手机上统计三格/仓库货值只能用「万 / 亿」这类紧凑写法，完整金额在格子宽度里放不下。
 * 但摊主对账时就是要看分位，所以：点一下这些格子，弹层里给出完整金额（带千分位），
 * 需要时还能顺带算一遍旁边几个指标。
 *
 * 用法：showNumbers('累计统计', [{ label: '销售额', value: '¥14,159,760.31' }])
 */
import { reactive } from 'vue'

export const numberSheet = reactive({ show: false, title: '', rows: [] })

/**
 * @param {string} title 弹层标题
 * @param {Array<{label:string, value:string, hint?:string}>} rows 一行一个指标
 */
export function showNumbers (title, rows) {
  numberSheet.title = title
  numberSheet.rows = rows || []
  numberSheet.show = true
}
export function hideNumbers () { numberSheet.show = false }
