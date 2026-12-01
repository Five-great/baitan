<script setup>
/**
 * 功能使用说明
 * 写成「按场景分节 + 手风琴」，不是一坨长文：
 *   新手先看顶部「三步上手」，遇到具体问题再翻对应一节。
 * 文案跟界面用词保持一致（挂单、抹零、调货、店铺包…），别出现只有开发者懂的词。
 */
import { ref, computed, watch } from 'vue'
import { Popup } from '@varlet/ui'
import AppIcon from './AppIcon.vue'

const props = defineProps({ show: Boolean })
const emit = defineEmits(['update:show'])



const QUICK = [
  { icon: 'cart', t: '开一单', d: '首页「手动开单」→ 点商品或扫码 → 去结算 → 选收款方式 → 收款' },
  { icon: 'scan', t: '扫条码', d: '首页「扫码开单」对准包装条码，扫到直接进单；扫不到会提示先给商品填条码' },
  { icon: 'chart', t: '看赚了多少', d: '「统计」看经营分析；商品库「导入导出」里可导出销售细则，按商品看销量和毛利' }
]

/* 亮点：只挑「别的账本没有 / 摊主最常用」的六件事，放在三步上手下面当门面 */
const HIGHLIGHTS = [
  { icon: 'speaker', t: '收款不用盯屏', d: '现金报「应收 / 收到 / 找零」，扫码报渠道' },
  { icon: 'chart', t: '毛利不虚高', d: '折扣、抹零、成本、摊费全算进去' },
  { icon: 'layers', t: '整卷拆份不乱账', d: '拆卷自动一减一加，父子商品不重复算' },
  { icon: 'shop', t: '代理只卖不看成本', d: '数据合并回同一家店，不占你的店' },
  { icon: 'download', t: '账在自己手机里', d: '不注册也能开单，断网照常卖' },
  { icon: 'check', t: '报表拿来就能用', d: 'Excel 10 张表 + PDF，表头可筛选' }
]

const SECTIONS = [
  {
    id: 'sell',
    icon: 'cart',
    lead: '从选品到收款，一步扣库存。',
    chips: ['选品', '折扣', '抹零', '挂单'],
    title: '开单与结算',
    items: [
      '选品：手动点、搜名称/条码、或首页扫码开单（扫到自动加进本单）。',
      '折扣：整单打折，不能低于「最低折扣」；如果这一单按当前折扣会亏本，会被成本线拦下（售价总额必须覆盖成本）。',
      '抹零：结算面板可抹到 0.1 / 0.5 / 1 元，抹掉的金额记进订单，不吞账。',
      '收款：现金/微信/支付宝，现金会算找零；收款后库存自动扣减并写一条日志。',
      '挂单：客人暂时不结账时点「挂单」，货不扣库存；回来点「继续卖」接着结。'
    ]
  },
  {
    id: 'voice',
    icon: 'speaker',
    lead: '收款那一下，耳朵替你盯屏。',
    chips: ['找零播报', '报件数/种类', '方言音色', '系统语音', '停顿'],
    title: '语音播报',
    items: [
      '开关在「我的 → 收银台 → 收款后语音播报」；关着完全不响，也不下载任何语音资源。',
      '现金单：抹零后应收 15、顾客给 20，念「应收¥15.00，收到¥20.00，找零¥5.00」；刚好付清就只念「应收¥15.00」，不会多念一句找零 0 元。',
      '扫码单：念「微信收款¥15.00」或「支付宝收款¥15.00」；现金单会先念「现金」。四种渠道都归「播报收款方式」一个开关管，关掉就只念金额。',
      '金额之外还能带商品信息：打开「播报商品件数」念「共计 3 件商品」，打开「播报商品种类」念「共计 2 类商品」，两个都开就合成一句「共计 2 类 3 件商品」。两项默认关，不念商品名，嫌吵就只留金额。',
      '两种来源二选一：系统语音（手机自带，零下载，音色跟着系统走）；拼接语音包（按词拼音频，可选方言和音色，一套约 250KB）。',
      '语音包按需下载：只下你选中的那一套，下过的永久缓存在本机，下次启动几十毫秒就绪；版本更新会自动重下，不用手动管。',
      '断网也不耽误收款：已缓存的照常播；没缓存或加载失败，这一句自动改由系统语音读，不会卡住结账。',
      '细节可调：每个音色都有「试听 88.88」；三段之间的停顿可选 280 / 380 / 520 / 700ms，默认 380ms，嫌连成一单就调大。',
      '占空间可查：「收银台」面板底部显示已下载几套、共多少 KB，点「清理」随时释放；清理后下次用到再下。',
      '收银台很吵时，手机媒体音量才是播报音量；iPhone 开了静音键，系统语音可能不响，语音包不受静音键影响。'
    ]
  },
  {
    id: 'product',
    icon: 'box',
    lead: '分类、条码、导入与分装。',
    chips: ['分类', '商品导入', '条码', '分装', '低库存'],
    title: '商品与分类',
    items: [
      '分类支持两级（大类 → 二级），商品挂哪一级都能被父类筛出来；分类后面的数字是这一类的商品种数。',
      '新增商品：商品库右上「+」逐个建，填名称、售价、成本、条码、库存、低库存阈值；有整卷分装的，把「分装来源」和「每卷拆几份」填上。',
      '商品导入：「导入导出」→「导入商品」页直接点「下载导入模板」，模板是 15 列 + 4 条示例（整卷、分装、称重、零库存），照着改、别动表头；只有商品名称和售价必填，库存写 0 也会建商品。',
      '同一弹层的「导出备份」页可导出「商品档案与库存」Excel，文件名带店名和日期；描述和图片链接只在各自单元格里换行，不串格，改完能原样导回；要销量毛利就再导「商品销售细则」。',
      '条码：商品编辑里点「扫码填入」，填好后首页「扫码开单」就能直接开单；12 位与 13 位（含校验位）会自动兼容，也可以手输。',
      '分装：整卷拆成小份时设置「分装来源」，拆卷会整卷 −1、分装 +N，不会出现负库存；本店拆和仓库拆各自落在对应位置。',
      '低库存阈值：低于设定值会在首页「该补货了」里提醒，不用等卖空才发现。'
    ]
  },
  {
    id: 'stock',
    icon: 'layers',
    lead: '入库、盘点、调货、退仓，一个面板。',
    chips: ['补货入库', '盘点', '调货到店', '店退仓', '表入库', '表盘点'],
    title: '库存与仓库',
    items: [
      '店内库存 = 摊上能直接卖的货；仓库里的货要「调货到店」上来才能卖。',
      '仓库页点「入库 / 盘点」打开作业面板，先选这次要做哪种：补货入库、盘点、调货。',
      '补货入库（+）：仓里数量往上加，适合供应商到货；可勾选多款、统一填数一次入库。',
      '盘点（=）：数量直接改成你数出来的数，以本次为准；可勾选多款批量盘，也可以「确认按表盘点」按表格整批来。',
      '调货到店：仓里减少、店里增加；可勾选多款一次发过去，先填数量再确认。',
      '店退仓（退货入库）：卖不动或收摊清货，把店里的货退回仓库，方向与调货相反。',
      '调货与退仓会生成一进一出两条库存流水，数据保留两条，列表里合并成一行，点开可看两条流水号；批量操作按批次合并成一行汇总，点开能看每一款。',
      '表入库 / 表盘点：货多时用「入库导入」「盘点导入」按表格整批处理；导入前会给对照，确认后才写库，事后能在日志里按批次查。',
      '每次作业可以留一句备注（如“供应商到货”“月末盘点”），会一起写进操作日志。',
      '仓库归建它的人所有；只有仓库所有者能改名/删除，且仓库没挂任何店铺时才能删。点仓库能看归属、挂载了哪些店，也能导出库存表。'
    ]
  },
  {
    id: 'store',
    icon: 'shop',
    lead: '多店切换、代理与共管。',
    chips: ['切店', '代理', '共管'],
    title: '多店铺与代理',
    items: [
      '「我的 → 切换店铺」在多店之间切换；每个店有自己的商品、订单、库存、日志。',
      '代理：店主生成代理链接发给对方，代理只能卖货、看不到成本/毛利；代理数据合并回同一个上级店。',
      '代理店不会占掉你自己的店：在「我的 → 店铺与身份」点自己的店，或点店主身份，就能切回自己的商品和订单。',
      '共管：把店铺包发给共管的人，对方能改商品和订单；代理包导入不会升级成共管。',
      '删除自己建的店需要店主身份，删除前要把货盘点退回挂载仓库。'
    ]
  },
  {
    id: 'stats',
    icon: 'chart',
    lead: '经营分析、多维度报表、整表导出。',
    chips: ['环比', '毛利', '多维度报表', 'Excel 10 张表', 'PDF', '销售细则'],
    title: '统计与导出',
    items: [
      '经营分析：环比、日均、毛利率/净利率、钱去哪了、时段分布、分类排行、亏本单提示；可按今日 / 本月 / 累计切换。',
      '多维度报表：在「我的 → 报表与导出」打开后，统计页出现「导出 Excel」和「导出 PDF」两个按钮，数据口径和页面上的经营分析完全一致。',
      'Excel 一共 10 张表：看板、汇总指标、每日明细、商品排行、分类构成、时段分布、收款方式、分摊杂费、代理贡献、使用说明。看板是给忙的时候扫一眼的：6 个大数字 + 一句话结论 + 钱去哪了 + 亮点 + 经营质量 + 要留意。',
      '每日明细带星期、日环比和走势条，哪天人少一眼看得出；商品排行加件均价和累计占比（帕累托），盯前几个就够；收款方式加笔均，能看出哪种方式客单更高。',
      '明细表表头都带筛选箭头，能按日期、商品、分类挑着看；打印时首行自动重复，A4 横向一张宽，不会断成两页。',
      'PDF 是真正的 .pdf 文件：封面三个大数、KPI 九宫格、钱去哪了、亮点与提醒、每日走势、分类与收款环形图、商品排行、每日明细、代理贡献和落款，直接发人也能看。',
      '当前版本所有导出都免费开放，没有会员拦截：登录与否、什么身份都能导 Excel 和 PDF。',
      'CSV 八段还在：把「报表与导出」的开关关掉，就回到原来的汇总 / 每日 / 分类 / 时段 / 杂费纯数据表。',
      '数字太长被压成「万」的地方，点一下能看到完整金额。',
      '商品销售细则：在商品库「导入导出」弹层里导出。整卷父商品行汇总分装库存与分装销量，子商品行留 0，避免同一批货算两遍。',
      '导出全店：店 + 仓库 + 商品 + 库存 + 分类 + 订单 + 日志 + 代理 + 库存流水 + 杂费，JSON 店铺包。',
      '云导出：在「我的 → 数据同步」打开后，所有导出都会先传成 8-3.de5.net/dl/ 的临时下载链接再给你复制；关闭时仍然直接下载到本机。'
    ]
  },
  {
    id: 'data',
    icon: 'download',
    lead: '云群组、店铺包与备份。',
    chips: ['云对账', '自动同步', '店铺包', '换手机', '有效期'],
    title: '数据同步与备份',
    items: [
      '数据默认存本机 IndexedDB，换设备/换浏览器各有一份，不会自己跑过去。',
      '同步包 = 整包覆盖本机（连主题、头像、店名一起变）；店铺包导入 = 把这家店合并进来。',
      '导入会按 id 合并，订单/库存流水有变动会叠加而不是覆盖；合并结果会给出报告。',
      '有效期：云群组和主文件保留 48 小时；其他店铺包等独立文件保留 1 小时；代理/共享店初始包保留 6 小时，过期后让对方重新生成。云群组到期前按有效期的 1/4 自动续期（48 小时组就是提前 12 小时），只有创建者负责续期，也可以手动延长。',
      '自动同步：创建者建云群组后，成员包每 15 分钟上传一次、等 40 秒再下拉（避免请求挤在一起）；创建者合并所有人的主文件，成员只合并创建者那一份。折扣、收款码、对账方式以店主为基准，写在这家店自己的记录里；店主和共享店铺者都能改，代理只读。',
      '自动同步只在打开应用时跑；切店、手动建组、导入、收银等前台操作会先中断这一轮，避免和你的操作抢资源。',
      '「我的 → 数据同步」可看到期具体时刻、预计续期时刻、上次开始和下次开始时间，以及云群组成员数和当前模式；不再只写“约剩几天”。',
      '「本机存储与操作日志」可看各库占用、压缩数据、清理旧库、重建当前库；这些动作都会整页罩住并给进度。',
      '日志全量保留（不限条数），随包一起流转，用于回溯谁在哪个店/仓做了什么。'
    ]
  },
  {
    id: 'image',
    icon: 'upload',
    lead: '图片、主题与字号。',
    chips: ['压缩', '图床', '夜间'],
    title: '图片、主题与字号',
    items: [
      '图片默认压到 600px 存本机；「我的 → 外观」可开启图床上传，开了本机只存链接，省空间。',
      '开启图床后，本机已有的旧图会出现「迁移本机旧图」，逐张上传、失败不丢图。',
      '主题色 5 套，切换后按钮、弹窗、Logo 配色一起变；夜间模式独立。',
      '字号四档，特大字号下布局会换行而不是撑出屏幕。'
    ]
  },
  {
    id: 'faq',
    icon: 'alert',
    lead: '现场最常遇到的几个问题。',
    chips: ['扫码', '零点', '卡住'],
    title: '常见问题',
    items: [
      '扫码没反应：摄像头只在 https 或 localhost 可用；iOS/微信里若没有原生识别会自动加载兼容组件，首次会慢一点，也可以手输条码。',
      '同一条码扫了却匹配不上：检查商品里填的是 12 位还是 13 位，系统会自动兼容差一位校验位的情况。',
      '扫码开单提示“先给商品填条码”：这个条码还没录进商品库。去商品编辑里点「扫码填入」，或直接手输条码加到本单。',
      '表格导入失败：多半是表头被改过或列名不一致。先在「导入导出」里重新下载模板，只填内容、别动表头，再导入。',
      '订单「今天」是空的：示例数据按「几小时前」生成，跨过零点后昨天的不算今天，点「累计」能看到全部。',
      '打开一直停在「正在打开本地库」：等 15 秒会给出重试/清空缓存的出口。',
      '本机存储涨得快：看「本机存储与操作日志」里的明细；开启图床并迁移旧图通常能降一大截。',
      '自动同步时点按钮有点钝：先看「数据同步」里的状态；大店第一次同步要把整店账本传一次，之后只补变化。同步过程在后台自动整理，不用守着页面。',
      '收款没声音：先确认「我的 → 收银台 → 收款后语音播报」是开的，再看手机媒体音量和 iOS 静音键；拼接语音包没下完时会自动退回系统语音，系统语音没有中文引擎就只剩静音。',
      '语音念到一半停住：多半是某段音频没取到，等语音包缓存完再试，或把停顿调大一点；也可以在「收银台」里点「试听 88.88」单独验证。',
      'Excel 打开提示修复 / 一片空白：先确认下载完整（文件几十 KB 以上），再用 Excel 或 WPS 打开；手机端建议用 WPS，浏览器预览对多工作表支持有限。',
      'PDF 找不到：导出后走浏览器下载，安卓在「文件 / 下载」，iPhone 在「文件 → 下载」；开了云导出会先给一条临时链接。',
      '「品牌与功能」在哪：在「我的 → 帮助」点「品牌与功能」，会新开一个独立介绍页：先讲 8 − 3 = 5 的品牌释义，再看全部功能和真实截图。用得不顺手，同一页底部可以直接写信给作者 fivecc@qq.com。'
    ]
  }
]

const open = ref({ sell: true })
const toggle = id => { open.value = { ...open.value, [id]: !open.value[id] } }
const kw = ref('')

/* 【搜索】-不按整句话 contains 硬匹配：
   1) 空格/中文逗号拆成多个关键词，必须全部命中（“自动 同步”也能搜到）；
   2) 同时比标题、导语、标签和正文，忽略大小写/多余空格，48小时也能命中 48 小时；
   3) 只渲染命中的小节；正文按命中词高亮，没有结果时给可点的常用词。 */
const SUGGEST = ['抹零', '调货', '云群组', '续期', '初始包', '销售细则']
const terms = computed(() => {
  const raw = String(kw.value || '').toLowerCase().trim()
  if (!raw) return []
  return Array.from(new Set(raw
    .split(/[\s,，、;；|/]+/)
    .map(t => t.replace(/^[!?！？.。:：]+|[!?！？.。:：]+$/g, '').trim())
    .filter(Boolean)))
})
const hasKw = computed(() => terms.value.length > 0)
const compact = v => String(v || '').toLowerCase().replace(/\s+/g, '')
const hit = (text, term) => {
  const h = String(text || '').toLowerCase()
  return h.includes(term) || compact(h).includes(compact(term))
}
const sectionHay = s => [s.title, s.lead, ...(s.chips || []), ...(s.items || [])].join(' ')
const filteredSections = computed(() => {
  const ts = terms.value
  if (!ts.length) return []
  return SECTIONS.map(s => {
    if (!ts.every(t => hit(sectionHay(s), t))) return null
    /* 先找同时命中所有词的正文；没有就放宽成命中任一关键词，避免标题命中却一条不显示 */
    let items = (s.items || []).filter(it => ts.every(t => hit(it, t)))
    if (!items.length) items = (s.items || []).filter(it => ts.some(t => hit(it, t)))
    return { ...s, items: items.length ? items : s.items }
  }).filter(Boolean)
})
const resultCount = computed(() => filteredSections.value.reduce((n, s) => n + s.items.length, 0))
const viewSections = computed(() => hasKw.value ? filteredSections.value : SECTIONS)

const HTML_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escHtml = s => String(s || '').replace(/[&<>"']/g, c => HTML_ESC[c])
const escapeReg = ch => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function highlight (text) {
  const raw = String(text || '')
  const ts = terms.value
  if (!ts.length) return escHtml(raw)
  /* 每个字之间允许空白，输入“48小时”也能高亮正文里的“48 小时” */
  const re = new RegExp('(' + ts.map(t => t.split('').map(escapeReg).join('\\s*')).join('|') + ')', 'gi')
  let out = ''
  let last = 0
  let m
  while ((m = re.exec(raw))) {
    if (m.index > last) out += escHtml(raw.slice(last, m.index))
    out += '<mark>' + escHtml(m[0]) + '</mark>'
    last = m.index + m[0].length
    if (!m[0].length) re.lastIndex++
  }
  return out + escHtml(raw.slice(last))
}

watch(() => props.show, v => { if (!v) kw.value = '' })
</script>

<template>
  <var-popup :show="show" position="bottom" @update:show="v => emit('update:show', v)">
    <div class="sheet help-sheet">
      <header class="sheet-head">
        <div>
          <b>83摊盈助手 · 使用说明</b>
          <div class="hint">按场景分节，先看三步上手，遇到问题再翻对应一节</div>
        </div>
        <button class="icon-btn" aria-label="关闭" @click="emit('update:show', false)"><AppIcon name="close" :size="18" /></button>
      </header>

      <div class="help-body">
        <div v-if="!hasKw" class="help-hero">
          <div class="hero-top">
            <span class="hero-ico"><AppIcon name="check" :size="18" /></span>
            <div><b>三步开张</b><span>第一次用，照这条线走一遍就会了</span></div>
          </div>
          <div class="quick3">
            <div v-for="(q, i) in QUICK" :key="q.t" class="quick-step">
              <span class="step-ico"><AppIcon :name="q.icon" :size="17" /></span>
              <div class="qs-txt"><b><em>{{ i + 1 }}</em>{{ q.t }}</b><span>{{ q.d }}</span></div>
              <span v-if="i < QUICK.length - 1" class="qs-line" />
            </div>
          </div>
        </div>

        <div v-if="!hasKw" class="hl-wrap">
          <div class="hl-title"><b>几个用得上的亮点</b><span>挑最影响每天收摊算账的六件事</span></div>
          <div class="hl-grid">
            <div v-for="h in HIGHLIGHTS" :key="h.t" class="hl-card">
              <span class="hl-ico"><AppIcon :name="h.icon" :size="15" /></span>
              <div><b>{{ h.t }}</b><span>{{ h.d }}</span></div>
            </div>
          </div>
        </div>

        <div class="help-search">
          <AppIcon name="search" :size="15" />
          <input
            v-model="kw"
            type="search"
            enterkeyhint="search"
            autocapitalize="off"
            autocorrect="off"
            placeholder="搜关键词，可空格分词：自动 同步 / 初始包"
            @keydown.esc="kw = ''"
          />
        </div>

        <div v-if="hasKw" class="search-sum">
          <span>“{{ kw.trim() }}” · {{ resultCount ? '匹配 ' + resultCount + ' 条' : '暂无匹配' }}</span>
          <button type="button" class="search-reset" @click="kw = ''">清空</button>
        </div>

        <div v-if="hasKw && !filteredSections.length" class="help-empty">
          <span class="he-ico"><AppIcon name="search" :size="18" /></span>
          <b>没找到“{{ kw.trim() }}”</b>
          <span>换个短一点的关键词，或试试下面这些：</span>
          <div class="he-chips">
            <button v-for="w in SUGGEST" :key="w" type="button" @click="kw = w">{{ w }}</button>
          </div>
        </div>

        <div v-for="s in viewSections" :key="s.id" class="card help-sec" :class="{ open: open[s.id] || hasKw }">
          <button class="help-head" @click="toggle(s.id)">
            <span class="ico" :class="'ico-' + s.id"><AppIcon :name="s.icon" :size="18" /></span>
            <span class="help-title"><b>{{ s.title }}</b><span>{{ s.lead }}</span></span>
            <AppIcon name="down" :size="14" class="caret" :class="{ closed: !(open[s.id] || hasKw) }" />
          </button>
          <div class="help-chips">
            <button v-for="c in s.chips" :key="c" type="button" class="help-chip" @click="kw = c">{{ c }}</button>
          </div>
          <ul v-if="open[s.id] || hasKw" class="help-list">
            <li v-for="(it, i) in s.items" :key="i">
              <span v-if="hasKw" v-html="highlight(it)"></span>
              <template v-else>{{ it }}</template>
            </li>
          </ul>
        </div>

        <p class="hint" style="margin:14px 0 calc(18px + env(safe-area-inset-bottom));line-height:1.9">
          说明随功能更新（当前 v3.13.1）；入口在「我的 → 功能使用说明」。遇到没写到的情况，先把当前页截图记下来再看日志。
        </p>
      </div>
    </div>
  </var-popup>
</template>

<style scoped>
.help-sheet { display: flex; flex-direction: column; height: calc(88dvh * var(--app-zoom-inv, 1)); }
.help-body { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 16px 0; }
.help-hero {
  margin: 4px 0 0; padding: 12px 13px; border-radius: 14px;
  border: 1px solid var(--jade-line);
  background: linear-gradient(140deg, var(--jade-soft), var(--card) 72%);
}
.hero-top { display: flex; align-items: center; gap: 9px; }
.hero-ico {
  width: 32px; height: 32px; flex: 0 0 auto; border-radius: 10px;
  display: grid; place-items: center; background: var(--jade); color: #fff;
}
.hero-top b { display: block; font-size: 14px; color: var(--ink); }
.hero-top span { display: block; font-size: 11px; color: var(--ink-3); margin-top: 1px; }
.quick3 { margin-top: 10px; display: flex; flex-direction: column; }
.quick-step { position: relative; display: flex; gap: 9px; align-items: flex-start; padding: 5px 0; }
.step-ico {
  flex: 0 0 auto; width: 30px; height: 30px; border-radius: 9px;
  background: var(--card); border: 1px solid var(--jade-line); color: var(--jade);
  display: grid; place-items: center; position: relative; z-index: 1;
}
.qs-txt { flex: 1; min-width: 0; padding-top: 1px; }
.qs-txt b { display: flex; align-items: center; gap: 6px; font-size: 12.8px; color: var(--ink); }
.qs-txt em {
  font-style: normal; width: 16px; height: 16px; border-radius: 999px;
  background: var(--jade); color: #fff; font-size: 10px; font-weight: 700;
  display: inline-grid; place-items: center;
}
.qs-txt span { display: block; font-size: 11.2px; color: var(--ink-3); line-height: 1.6; margin-top: 2px; }
.qs-line { position: absolute; left: 14px; top: 34px; bottom: -7px; width: 1px; background: var(--jade-line); }
.hl-wrap { margin-top: 10px; }
.hl-title { display: flex; align-items: baseline; gap: 7px; margin: 0 2px 7px; }
.hl-title b { font-size: 12.5px; color: var(--ink); }
.hl-title span { font-size: 10.5px; color: var(--mute); }
.hl-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.hl-card {
  display: flex; gap: 7px; align-items: flex-start; padding: 9px 9px;
  border: 1px solid var(--line); border-radius: 11px; background: var(--card); min-width: 0;
}
.hl-ico {
  flex: 0 0 auto; width: 25px; height: 25px; border-radius: 8px;
  background: var(--jade-soft); color: var(--jade); display: grid; place-items: center;
}
.hl-card b { display: block; font-size: 11.6px; color: var(--ink); line-height: 1.35; }
.hl-card span { display: block; font-size: 10.2px; color: var(--ink-3); line-height: 1.45; margin-top: 2px; }
.help-head .ico-voice { background: var(--jade-soft); color: var(--jade); }
.help-search {
  display: flex; align-items: center; gap: 6px; margin: 10px 0 0;
  padding: 8px 10px; border-radius: 10px; background: var(--card); border: 1px solid var(--line);
}
.help-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-size: 13px; color: var(--ink); }
.help-search input::-webkit-search-cancel-button { -webkit-appearance: none; }
.search-sum {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  margin: 7px 2px 0; font-size: 10.5px; line-height: 1.5; color: var(--mute);
}
.search-sum > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.search-reset {
  flex: 0 0 auto; padding: 2px 4px; border: 0; border-radius: 6px;
  background: transparent; color: var(--jade); font-family: inherit; font-size: 10.5px; cursor: pointer;
}
.search-reset:active { background: var(--jade-soft); }
.help-empty {
  display: flex; flex-direction: column; align-items: center; gap: 6px;
  margin: 10px 0 0; padding: 22px 16px; border: 1px dashed var(--jade-line); border-radius: 13px;
  background: var(--card); text-align: center;
}
.he-ico { width: 36px; height: 36px; border-radius: 11px; background: var(--jade-soft); color: var(--jade); display: grid; place-items: center; }
.help-empty b { font-size: 13px; color: var(--ink); }
.help-empty b + span { font-size: 11px; line-height: 1.6; color: var(--mute); }
.he-chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin-top: 4px; }
.he-chips button {
  padding: 5px 9px; border: 1px solid var(--line); border-radius: 999px;
  background: var(--paper-2); color: var(--ink-3); font-family: inherit; font-size: 10.5px; cursor: pointer;
}
.he-chips button:active { background: var(--jade-soft); border-color: var(--jade-line); color: var(--jade); }
.help-sec { margin-top: 8px; padding: 2px 12px; }
.help-head { display: flex; align-items: center; gap: 9px; width: 100%; padding: 10px 0 6px; text-align: left; }
.help-head .ico { width: 32px; height: 32px; border-radius: 10px; background: var(--jade-soft); color: var(--jade); display: grid; place-items: center; flex: 0 0 auto; }
.help-head .ico-product, .help-head .ico-stats { background: var(--amber-soft); color: #7C5409; }
.help-head .ico-stock, .help-head .ico-image, .help-head .ico-faq { background: var(--clay-soft, rgba(0,0,0,.05)); color: var(--clay); }
.help-title { flex: 1; min-width: 0; }
.help-title b { display: block; font-size: 13.5px; color: var(--ink); }
.help-title span { display: block; font-size: 11px; color: var(--ink-3); margin-top: 1px; line-height: 1.5; }
.help-chips { display: flex; flex-wrap: wrap; gap: 5px; padding: 0 0 8px 41px; }
.help-chip {
  font-size: 10px; line-height: 1; padding: 4px 7px; border-radius: 999px;
  background: var(--paper-2); border: 1px solid var(--line); color: var(--ink-3);
  font-family: inherit; cursor: pointer;
}
.help-chip:active { background: var(--jade-soft); border-color: var(--jade-line); color: var(--jade); }
.help-head .caret { color: var(--mute); transition: transform .15s ease; }
.help-head .caret.closed { transform: rotate(-90deg); }
.help-list { margin: 0; padding: 0 0 10px; list-style: none; }
.help-list li {
  position: relative; padding: 6px 0 6px 14px; font-size: 12.5px; line-height: 1.75; color: var(--ink2);
  border-top: 1px solid var(--line);
}
.help-list li::before { content: ''; position: absolute; left: 2px; top: 14px; width: 4px; height: 4px; border-radius: 50%; background: var(--jade); opacity: .55; }
.help-list li :deep(mark) { padding: 0 1px; border-radius: 3px; background: var(--jade-soft); color: var(--jade); font-weight: 700; }
</style>
