/**
 * 金额 → 播报词条序列（拼接语音包专用）
 * --------------------------------------------------------------------------
 * 语音包是按「词」拼的：一个 mp3 = 一个词（"amount_due.mp3" = "应收"）。
 * 所以要把「105.5」这种金额翻成一串词条 key，交给播放器按顺序播。
 *
 * 读法按标准中文，不是逐位念：
 *   105   → 一百零五      （不是 一零五）
 *   1005  → 一千零五
 *   1050  → 一千零五十
 *   10005 → 一万零五
 *   10    → 十           （不是 一十）
 *   10.05 → 十点零五      （末尾的 0 不念，10.50 只读到「五」）
 *
 * 离开浏览器的部分（纯函数、无副作用），方便单独跑自检：
 *   node -e "import('./src/core/money-speech.js').then(m => m.selfTest())"
 */

/* 词条 key：和 public/audio/<语言>/<音色>/*.mp3 的文件名一一对应。
   唯一的例外是 pause_short：它只是序列里的「这里停一下」标记，不查音频、不占文件，
   播放时直接按毫秒延时（见 voice-pack.js 的 pauseMs）。 */
export const KEYS = [
  'amount_due', 'actual_received', 'received', 'payment', 'change',
  'wechat', 'alipay', 'cash', 'other',
  'yuan', 'point',
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'hundred', 'thousand', 'ten_thousand', 'hundred_million',
  'total_count', 'category', 'piece', 'product',
  'pause_short'
]

/** 真正需要音频文件的词条：去掉 pause_short（它是延时标记，不是音频） */
export const REQUIRED_KEYS = KEYS.filter(k => k !== 'pause_short')
/** 可选的 4 个（「共计 N 类 M 件商品」用）；老语音包缺这几个词也能正常报金额 */
export const OPTIONAL_KEYS = ['total_count', 'category', 'piece', 'product']
/** 收银播报必须有的词（30 − 4 可选 = 26） */
export const CORE_KEYS = REQUIRED_KEYS.filter(k => !OPTIONAL_KEYS.includes(k))
/** 停顿标记：播放器遇到它就 sleep，不播 mp3 */
export const PAUSE_TOKEN = 'pause_short'

/* 中文词 → key。用于把现有 speak('应收 105 元…') 的整句拆成词条 */
const PHRASE_MAP = {
  应收: 'amount_due',
  实收: 'actual_received',
  收到: 'received',
  收款: 'payment',
  找零: 'change',
  微信: 'wechat',
  支付宝: 'alipay',
  现金: 'cash',
  其他: 'other'
}

const DIGIT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
/* 组内位（从高到低）：千 百 十 个 */
const UNIT_IN_GROUP = ['thousand', 'hundred', 'ten', '']
/* 组单位：个级 / 万级 / 亿级 */
const GROUP_UNIT = ['', 'ten_thousand', 'hundred_million']

/**
 * 把一段不超过 4 位的数字读成词条
 * @param {string} s 形如 "0105"、"1050"
 * @param {boolean} leadingZero 这一组前面是不是还有更高位（决定开头要不要补「零」）
 */
function readGroup (s, leadingZero) {
  const out = []
  const digits = s.split('').map(Number)
  const len = digits.length
  let pendingZero = false
  for (let i = 0; i < len; i++) {
    const d = digits[i]
    const pos = len - 1 - i          /* 这一位是小���位：3=千 2=百 1=十 0=个 */
    if (d === 0) {
      /* 记一个「待补零」，等下一个非零位真的出现才补，避免「一千零零五十」 */
      if (out.length) pendingZero = true
      continue
    }
    if (pendingZero) { out.push('zero'); pendingZero = false }
    /* 整组只有 10-19 里的「十」时要读「十」而不是「一十」：
       这个判断放在整段数字上做（见 readInteger），组内先按「一十」输出 */
    out.push(DIGIT[d])
    if (UNIT_IN_GROUP[i]) out.push(UNIT_IN_GROUP[i])
    void pos
  }
  /* 组内全 0（如 0000）返回空 */
  if (!out.length) return out
  /* 这一组不足 4 位、且前面还有更高位（如 1 0005 的「5」）→ 前面补「零」 */
  if (leadingZero && digits[0] === 0) out.unshift('zero')
  return out
}

/** 整数（0 ~ 9999亿）→ 词条 */
function readInteger (n) {
  if (n === 0) return ['zero']
  /* 按 4 位一组切开，低位在前 */
  const groups = []
  let rest = n
  while (rest > 0) {
    groups.unshift(rest % 10000)
    rest = Math.floor(rest / 10000)
  }
  if (groups.length > 3) return ['zero'] /* 超过千亿，摊主不会遇到，兜底 */
  const out = []
  groups.forEach((g, idx) => {
    const power = groups.length - 1 - idx      /* 0=个级 1=万级 2=亿级 */
    if (g === 0) return
    const s = String(g).padStart(4, '0')
    const isTop = !out.length
    const chunk = readGroup(s, !isTop && g < 1000)
    out.push(...chunk)
    if (GROUP_UNIT[power]) out.push(GROUP_UNIT[power])
  })
  /* 10~19：把开头的「一十」压成「十」 */
  if (n >= 10 && n <= 19) out.shift()
  return out
}

/**
 * 金额 → 词条序列（不含句首短语，末尾一定带「元」）
 * @param {number|string} amount 金额，最多两位小数
 * @returns {string[]|null} 负数或不合法返回 null（退单不播，避免把退款念成收款）
 */
export function moneyToTokens (amount) {
  const num = Number(amount)
  if (!isFinite(num) || num < 0) return null
  /* 摊主不会有一亿以上，超过就当异常不播（也能防止读法溢出） */
  if (num >= 1e12) return null
  const fixed = num.toFixed(2)
  const [intStr, decStr] = fixed.split('.')
  const intNum = Number(intStr)
  const tokens = intNum === 0 ? ['zero'] : readInteger(intNum)
  if (decStr !== '00') {
    tokens.push('point')
    /* 逐位读，末尾连续的 0 不读：10.50 → 十点五 */
    const dec = decStr.replace(/0+$/, '')
    for (const ch of dec) tokens.push(DIGIT[Number(ch)])
  }
  tokens.push('yuan')
  return tokens
}

/**
 * 数量 → 词条（不带「元」）：件数 / 类数用。
 * 整数 2 → two；小数 0.35 → zero point three five，和金额读法一致。
 */
export function numberToTokens (num) {
  const t = moneyToTokens(num)
  if (!t || !t.length) return null
  return t[t.length - 1] === 'yuan' ? t.slice(0, -1) : t
}

/** 中文单句 → 词条（能拆就拆，拆不出来返回 null，调用方降级到系统 TTS） */
export function textToTokens (text) {
  /* 界面上的金额是 units.money() 出来的「¥1,234.50」：
     先去掉货币符号和千分位逗号，否则 1,234 会被当成两句话切段，念成「一元 / 两百三十四元」。 */
  const raw = String(text == null ? '' : text)
    .replace(/[¥￥]/g, '')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .trim()
  if (!raw) return null
  /* 按逗号/句号切段，段与段之间用 pause_short 断开 */
  const segs = raw.split(/[，,。；;]/).map(s => s.trim()).filter(Boolean)
  if (!segs.length) return null
  const out = []
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i]
    const tokens = segmentToTokens(seg)
    if (!tokens) return null
    if (tokens.length) {
      if (out.length) out.push('pause_short')
      out.push(...tokens)
    }
  }
  return out.length ? out : null
}

/** 一段（没有逗号）→ 词条：短语 + 金额 */
function segmentToTokens (seg) {
  let rest = seg
  /* 短语：按「在句子里出现的先后」取，最多两个（「微信收款」要得 微信→收款，不能倒过来） */
  const hits = []
  for (const zh of Object.keys(PHRASE_MAP)) {
    const idx = rest.indexOf(zh)
    if (idx > -1) hits.push({ zh, idx })
  }
  hits.sort((a, b) => a.idx - b.idx)
  const out = []
  let cursor = -1
  for (const h of hits) {
    if (out.length >= 2) break
    if (h.idx <= cursor) continue            /* 和上一个短语重叠，跳过 */
    out.push(PHRASE_MAP[h.zh])
    cursor = h.idx + h.zh.length - 1
  }
  /* 把已识别的短语从串里去掉，剩下的找金额 */
  for (const k of out) {
    const zh = Object.keys(PHRASE_MAP).find(z => PHRASE_MAP[z] === k)
    if (zh) rest = rest.replace(zh, '')
  }
  /* 金额：抓第一个数字（允许带小数点） */
  const m = rest.match(/(\d+(?:\.\d{1,2})?)/)
  if (m) {
    const money = moneyToTokens(m[1])
    if (!money) return null
    out.push(...money)
  }
  return out.length ? out : null
}

/* ---------------- 句式 ---------------- */

/** 现金单：应收 X 元 / 收到 Y 元 / 找零 Z 元 */
export function cashSentence (total, received, change) {
  const a = moneyToTokens(total)
  const b = moneyToTokens(received)
  const c = moneyToTokens(change)
  if (!a || !b || !c) return null
  return ['amount_due', ...a, 'pause_short', 'received', ...b, 'pause_short', 'change', ...c]
}

/**
 * 非现金：微信 收款 X 元；withMethod=false 时只说「收款 X 元」
 * @param {string} methodKey wechat / alipay / cash / other
 */
export function paidSentence (amount, methodKey, withMethod = true) {
  const a = moneyToTokens(amount)
  if (!a) return null
  const METHODS = ['wechat', 'alipay', 'cash', 'other']
  const head = withMethod && METHODS.includes(methodKey) ? [methodKey] : []
  return [...head, 'payment', ...a]
}

/* ---------------- 自检（不进构建产物，手动跑） ---------------- */

const SELF_TEST_CASES = [
  [0, 'zero yuan'],
  [0.05, 'zero point zero five yuan'],
  [0.5, 'zero point five yuan'],
  [2, 'two yuan'],
  [10, 'ten yuan'],
  [12, 'ten two yuan'],
  [20, 'two ten yuan'],
  [100, 'one hundred yuan'],
  [105, 'one hundred zero five yuan'],
  [110, 'one hundred one ten yuan'],
  [1005, 'one thousand zero five yuan'],
  [1050, 'one thousand zero five ten yuan'],
  [10005, 'one ten_thousand zero five yuan'],
  [10500, 'one ten_thousand zero five hundred yuan'],
  [12345, 'one ten_thousand two thousand three hundred four ten five yuan'],
  [100000000, 'one hundred_million yuan'],
  [100010001, 'one hundred_million zero one ten_thousand zero one yuan'],
  [10.05, 'ten point zero five yuan'],
  [10.5, 'ten point five yuan'],
  [10.5, 'ten point five yuan'],
  [12345.67, 'one ten_thousand two thousand three hundred four ten five point six seven yuan'],
  [100.0, 'one hundred yuan']
]

export function selfTest () {
  const rows = []
  let bad = 0
  for (const [v, expect] of SELF_TEST_CASES) {
    const got = (moneyToTokens(v) || []).join(' ')
    const ok = got === expect
    if (!ok) bad++
    rows.push({ money: v, ok, got, expect })
  }
  return { bad, rows }
}

export default { KEYS, REQUIRED_KEYS, CORE_KEYS, OPTIONAL_KEYS, PAUSE_TOKEN, moneyToTokens, textToTokens, cashSentence, paidSentence, selfTest }
