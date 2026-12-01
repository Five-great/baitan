/**
 * 权限：谁能改什么
 * --------------------------------------------------------------------------
 * 代理（虚拟店铺）是「代卖点」：能开单、能挂单、能看货和看自己的业绩，
 * 但不能改商品资料、库存、图片、价格，也不能改别人的历史订单。
 * 权限判断只读取 role，不依赖界面：界面藏按钮 + 这里再拦一次，
 * 这样即使有人手改 JSON / 控制台，也拦得住关键写入。
 */
import { ROLE } from './schema'

/** 动作 → 允许的角色 */
const MATRIX = {
  'product:write': [ROLE.OWNER],     // 新增/编辑商品（名称、售价、成本、图片、单位）
  'stock:write': [ROLE.OWNER],       // 盘点、改库存
  /* 分装只在自己的店里：代理能拆自己店的整卷，但动不了店主挂载仓库里的货 */
  'split:store': [ROLE.OWNER, ROLE.AGENT],
  'warehouse:write': [ROLE.OWNER],   // 新增仓库、调拨
  'agent:write': [ROLE.OWNER],       // 生成/管理代理店铺
  'store:write': [ROLE.OWNER],       // 新增店铺
  /* 【杂费】-摊位费/运费：代理也能记自己的花费，但只能看和删自己记的 */
  'expense:write': [ROLE.OWNER, ROLE.AGENT],
  'order:edit': [ROLE.OWNER],        // 改价、删除历史订单
  'import:write': [ROLE.OWNER],      // 从表格导入商品
  'sell': [ROLE.OWNER, ROLE.AGENT],  // 开单结算
  'hold': [ROLE.OWNER, ROLE.AGENT],  // 挂单
  'export': [ROLE.OWNER, ROLE.AGENT],// 导出 JSON（代理要把单子交回店主）
  'merge': [ROLE.OWNER, ROLE.AGENT], // 合并外部 JSON
  'settings:local': [ROLE.OWNER, ROLE.AGENT] // 主题/夜间/字号（只影响本机显示）
}

export function can (role, action) {
  const allow = MATRIX[action]
  if (!allow) return false
  return allow.indexOf(role || ROLE.OWNER) >= 0
}

/** 给界面用：代理模式下要隐藏/禁用的入口 */
export function isReadOnlyRole (role) {
  return (role || ROLE.OWNER) === ROLE.AGENT
}

/** 权限说明文案 */
export const ROLE_TEXT = {
  [ROLE.OWNER]: '店主：商品、库存、仓库、代理、订单全部可改',
  [ROLE.AGENT]: '代理：能卖货开单，商品与库存只读'
}
