/**
 * 【扫码】-摄像头商品条码识别（ZXing-WASM 优化版）
 * --------------------------------------------------------------------------
 * 主引擎：zxing-wasm（ZXing-C++ 编译成 WASM，比纯 JS 版召回高、单帧快）
 * 兜底：@zxing/library（只有 WASM 加载失败/浏览器不支持时才动态引入）
 *
 * 参照「商品条形码扫码（ZXing-WASM 优化版）」的实测结论落地：
 *   1) 采集尽量上 1080p + 30fps，拉流后回读真实分辨率，低端机自动降回 720p；
 *   2) 一帧跑 5～6 路解码：原图 / 灰度 / 对比度拉伸 / 局部均值 / 全局直方图 /
 *      锐化 / 放大 1.6x / 180° 旋转，弱光、反光、曲面、拿反都能多一次机会；
 *   3) 取景框与裁切区域同步（96%×60%），不再出现“框里有码但裁掉了”；
 *   4) 连续约 2.5 秒没读到码时，主动触发一次 single-shot 重新对焦；
 *   5) 拍照识别按原图长边 2000px 解码，不再把高清图先缩小再放大。
 *
 * 【资源开关】-控制台可以彻底关闭扫码：
 *   stallScan.disable()   // 关闭并写入 localStorage，下次打开仍关闭
 *   stallScan.enable()    // 打开
 *   stallScan.status()    // 看当前状态
 * 关闭时 start() 会在动态 import 任何扫码库之前直接返回，
 * 因此 zxing-wasm / @zxing/library / wasm 文件都不会被下载和执行。
 */
import { ref, watch, onBeforeUnmount } from 'vue'

/* 【扫码】-只收 1D 商品条码：二维码常出现在包装上（网址/溯源码），
   对着商品条码扫时容易先命中二维码，结果"识别成一个链接"，所以不启用 QR。 */
export const SCAN_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'codabar']

/* zxing-wasm 的格式名是 EAN13 / EAN8 / UPCA / UPCE / Code128…，和上面的 BarcodeDetector 名不同。
   DataBar 也加上：部分零食/生鲜包装会用 GS1 DataBar。 */
const WASM_FORMATS = ['EAN13', 'EAN8', 'UPCA', 'UPCE', 'Code128', 'Code39', 'ITF', 'Codabar', 'DataBar']

/* 归一化：全角数字转半角、去空白/零宽字符；网址直接丢弃，不当作商品码 */
export function cleanScan (raw) {
  let v = String(raw == null ? '' : raw)
    .replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/[\s\u200b-\u200d\ufeff]/g, '')
  if (!v) return ''
  if (/^(https?:\/\/|www\.)/i.test(v)) return ''
  if (/^\d+$/.test(v)) return v.length >= 6 && v.length <= 14 ? v : ''
  if (v.length > 32) return ''
  if (!/^[0-9A-Za-z\-\.\/\+\$%]+$/.test(v)) return ''
  return v
}

/* ---------------- 扫码开关 ----------------
   为什么放 localStorage：同一台设备关掉后，下次打开页面不应该又偷偷下载 1MB wasm。
   默认关闭：新用户不扫码就不下载 ZXing；需要时在「我的 → 本机存储」打开，或控制台 stallScan.enable()。 */
const SCAN_FLAG_KEY = 'stall3.scan.enabled'
export const scanEnabled = ref(false)
let consoleInstalled = false

function readScanFlag () {
  try {
    const raw = localStorage.getItem(SCAN_FLAG_KEY)
    /* 没有设置过 = 默认关；只有明确写 '1' 才开启 */
    return raw === null ? false : raw === '1'
  } catch (e) {
    return false
  }
}
scanEnabled.value = readScanFlag()

export function setScanEnabled (on) {
  const next = !!on
  scanEnabled.value = next
  try { localStorage.setItem(SCAN_FLAG_KEY, next ? '1' : '0') } catch (e) {}
  if (typeof window !== 'undefined') {
    /* 已打开的扫码面板收到事件会立刻 stop，关掉摄像头；不用刷新页面 */
    window.dispatchEvent(new CustomEvent('stall:scan-toggle', { detail: { enabled: next } }))
  }
  return next
}

/** 在控制台挂 stallScan：页面加载即可用，不触发任何扫码库下载 */
export function installScanConsole () {
  if (consoleInstalled || typeof window === 'undefined') return
  consoleInstalled = true
  window.stallScan = {
    get enabled () { return scanEnabled.value },
    enable () { return setScanEnabled(true) },
    disable () { return setScanEnabled(false) },
    set (v) { return setScanEnabled(v) },
    status () {
      const s = scanEnabled.value ? '开启' : '关闭'
      console.info('[扫码] 当前：' + s + '（stallScan.enable() / stallScan.disable()）')
      return scanEnabled.value
    }
  }
}
installScanConsole()

export function useScanner () {
  const video = ref(null)
  const active = ref(false)
  const error = ref('')
  const ready = ref(false)
  /* 给面板显示走的是哪条引擎：'' / 'wasm' / 'zxing' */
  const engine = ref('')
  /* 闪光灯：只有设备真的开放 torch 能力才显示按钮；不支持时不要给用户一个点不动的假按钮 */
  const torchAvailable = ref(false)
  const torchOn = ref(false)
  let stream = null
  let timer = 0
  let stopped = false
  let keepAlive = false
  let lastHitCode = ''
  let lastHitAt = 0
  let lastSeenAt = 0
  /* 对焦：记录设备实际支持哪些模式，页面能控制的只有浏览器开放的这几项 */
  let focusModes = []
  let lastFocusAt = 0
  let missFrames = 0
  let loggedCamera = false

  /** 出码：连续模式下不停镜头，但同一张码 1.5 秒内只报一次，避免对着一个码狂加 */
  function emitCode (raw, onCode) {
    const code = cleanScan(raw)
    if (!code) return
    const now = Date.now()
    if (keepAlive) {
      /* 同一张码还停在镜头里：只更新"还看得见"，不再加第二次。
         等它离开画面 1.2 秒后再放回来，才算新的一件。 */
      lastSeenAt = now
      if (code === lastHitCode || (lastHitCode && /^\d+$/.test(code) && /^\d+$/.test(lastHitCode) && code.replace(/^0+/, '') === lastHitCode.replace(/^0+/, ''))) return
      lastHitCode = code
      lastHitAt = now
      onCode(code)
      return
    }
    stop()
    onCode(code)
  }

  /* 等 video 元素挂上（最多 1.5s）：弹层刚打开时 ref 可能还是 null */
  async function waitVideo (timeout = 1500) {
    const t0 = Date.now()
    while (!video.value && Date.now() - t0 < timeout) {
      await new Promise(r => setTimeout(r, 60))
    }
    return video.value
  }

  /** 拉流：先试 1080p / 30fps，设备不支持（OverconstrainedError）再退回 720p。
     注意：focusMode 不放进基础约束里，部分 iOS / 安卓机把它当硬性条件会直接拒绝拉流。 */
  async function openStream () {
    const tries = [
      {
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 }
        }
      },
      {
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }
        }
      }
    ]
    let lastErr = null
    for (const constraints of tries) {
      try {
        return await navigator.mediaDevices.getUserMedia(constraints)
      } catch (e) {
        lastErr = e
        /* 权限被拒绝 / 没有摄像头，重试分辨率没有意义 */
        if (e && (e.name === 'NotAllowedError' || e.name === 'NotFoundError')) break
      }
    }
    throw lastErr || new Error('摄像头打不开')
  }

  async function attach () {
    const el = await waitVideo()
    if (!el) return null
    el.srcObject = stream
    try { await el.play() } catch (e) { /* iOS 偶发需要再点一次，忽略 */ }
    el.onloadedmetadata = () => { ready.value = true }
    if (el.readyState >= 1) ready.value = true
    return el
  }

  /** 能力检测 + 连续自动对焦；不支持就静默跳过（iOS Safari 基本不开放 focusMode） */
  async function applyAutoFocus () {
    try {
      const track = stream && stream.getVideoTracks()[0]
      if (!track || !track.getCapabilities) return
      const caps = track.getCapabilities()
      focusModes = Array.isArray(caps.focusMode) ? caps.focusMode : []
      torchAvailable.value = !!caps.torch
      if (focusModes.includes('continuous')) {
        await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {})
      }
      if (!loggedCamera) {
        loggedCamera = true
        const s = track.getSettings ? track.getSettings() : {}
        /* 打开页面 → 开始扫码 → 控制台看这一行，确认是否真拿到 1080p */
        console.info('[扫码] 实际采集 ' + (s.width || '?') + '×' + (s.height || '?') +
          ' @' + (s.frameRate || '?') + 'fps，对焦能力：' + (focusModes.join(',') || '未开放'))
      }
    } catch (e) { /* 老设备没有 getCapabilities，不影响扫码 */ }
  }

  /** 闪光灯开关：优先走 advanced 约束，少数浏览器只认顶层 torch，再兜底试一次 */
  async function setTorch (on) {
    const track = stream && stream.getVideoTracks()[0]
    if (!track || !torchAvailable.value) return false
    const want = !!on
    try {
      await track.applyConstraints({ advanced: [{ torch: want }] })
      torchOn.value = want
      return true
    } catch (e) {
      try {
        await track.applyConstraints({ torch: want })
        torchOn.value = want
        return true
      } catch (e2) {
        return false
      }
    }
  }
  function toggleTorch () { return setTorch(!torchOn.value) }

  /** 连续读不到码时，主动拉一次单次对焦；600ms 后切回连续对焦 */
  async function triggerFocusOnce () {
    const now = Date.now()
    if (!focusModes.includes('single-shot') || now - lastFocusAt < 2500) return
    lastFocusAt = now
    try {
      const track = stream && stream.getVideoTracks()[0]
      if (!track) return
      await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] }).catch(() => {})
      setTimeout(() => {
        if (track && focusModes.includes('continuous')) {
          track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {})
        }
      }, 600)
    } catch (e) {}
  }

  async function start (onCode, opts = {}) {
    keepAlive = !!opts.continuous
    lastHitCode = ''
    lastHitAt = 0
    lastSeenAt = 0
    missFrames = 0
    lastFocusAt = 0
    loggedCamera = false
    torchAvailable.value = false
    torchOn.value = false
    error.value = ''
    stopped = false
    engine.value = ''

    /* 【资源开关】-必须在任何动态 import 之前判断。
       关闭时连 zxing-wasm 的 JS / wasm 都不会请求，手输条码仍然可用。 */
    if (!scanEnabled.value) {
      error.value = '扫码下单未开启：到「我的 → 本机存储 → 扫码下单」打开，也可以直接手输条码。'
      return false
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      error.value = '当前浏览器不支持摄像头调用（需要 https 或 localhost），可以手输条码。'
      return false
    }

    try {
      stream = await openStream()
    } catch (e) {
      error.value = (e && e.name === 'NotAllowedError')
        ? '摄像头权限被拒绝：到浏览器设置里允许本页使用摄像头再试。'
        : (e && e.name === 'NotFoundError')
          ? '没找到可用的摄像头，改用手输条码。'
          : '摄像头打不开（' + (e && e.message ? e.message : '未知') + '），可以手输条码。'
      return false
    }

    const el = await attach()
    if (!el) {
      error.value = '摄像头画面没挂上（面板还没渲染完），点「重试」再扫一次。'
      stop()
      return false
    }
    active.value = true
    await applyAutoFocus()

    /* 【主引擎】ZXing-WASM：WASM 里是 ZXing-C++，一帧 6 路解码比纯 JS 快很多。
       先把 wasm 动态下载/编译好；失败才退回纯 JS 引擎。 */
    try {
      await ensureZXingWasm()
      engine.value = 'wasm'
      startZXingWasm(onCode)
      return true
    } catch (e) {
      console.warn('[扫码] zxing-wasm 加载失败，退回 @zxing/library', e)
      return startZXingLegacy(onCode)
    }
  }

  /* ======================================================================
   * 一、ZXing-WASM 解码（主引擎）
   * ==================================================================== */

  let wasmLib = null
  let wasmReady = null
  let wasmUrl = ''

  /** 动态加载 zxing-wasm + 本地 wasm 文件（Vite 会把它作为资源打包，不依赖外网 CDN） */
  async function ensureZXingWasm () {
    if (wasmReady) return wasmReady
    wasmReady = (async () => {
      /* 两个 import 都只在真正开启扫码时执行：
         - reader 是 JS 胶水层（约几十 KB）
         - wasm?url 让 Vite 产出本地 .wasm 资源，断网/大陆网络也能用 */
      const [mod, wasmMod] = await Promise.all([
        import('zxing-wasm/reader'),
        import('zxing-wasm/reader/zxing_reader.wasm?url')
      ])
      wasmUrl = (wasmMod && (wasmMod.default || wasmMod)) + ''
      const prepareZXingModule = mod.prepareZXingModule
      prepareZXingModule({
        overrides: {
          /* 覆盖默认的 jsDelivr CDN 地址，改成同站点打包出来的 wasm */
          locateFile: (path, prefix) => {
            if (String(path).endsWith('.wasm')) {
              try { return new URL(wasmUrl, document.baseURI).href } catch (e) { return wasmUrl }
            }
            return prefix + path
          }
        }
      })
      wasmLib = mod
      return mod
    })().catch(e => {
      /* 失败后允许下次重试，不要把错误 Promise 永久缓存 */
      wasmReady = null
      throw e
    })
    return wasmReady
  }

  /* 抓帧 / 处理复用同一组 canvas，避免每帧新建造成 GC 抖动 */
  const grabCanvas = document.createElement('canvas')
  const grabCtx = grabCanvas.getContext('2d', { willReadFrequently: true })
  const procCanvas = document.createElement('canvas')
  const procCtx = procCanvas.getContext('2d', { willReadFrequently: true })
  const scaleCanvas = document.createElement('canvas')
  const scaleCtx = scaleCanvas.getContext('2d', { willReadFrequently: true })

  /** 从 video 抓一块区域，按 outW 缩放成 ImageData；失败返回 null */
  function grabFrame (el, ratioW, ratioH, outW) {
    if (!el || !el.videoWidth || !el.videoHeight) return null
    const vw = el.videoWidth
    const vh = el.videoHeight
    const cw = Math.max(1, Math.round(vw * ratioW))
    const ch = Math.max(1, Math.round(vh * ratioH))
    const sx = Math.round((vw - cw) / 2)
    const sy = Math.round((vh - ch) / 2)
    const w = Math.max(1, Math.round(outW))
    const h = Math.max(1, Math.round(w * ch / cw))
    if (grabCanvas.width !== w || grabCanvas.height !== h) {
      grabCanvas.width = w
      grabCanvas.height = h
    }
    try {
      grabCtx.drawImage(el, sx, sy, cw, ch, 0, 0, w, h)
      return grabCtx.getImageData(0, 0, w, h)
    } catch (e) {
      return null
    }
  }

  /** 复制一份 ImageData（后续通道会改像素，不能动到原图） */
  const cloneImage = img => {
    if (!img) return null
    try {
      const out = procCtx.createImageData(img.width, img.height)
      out.data.set(img.data)
      return out
    } catch (e) { return null }
  }

  /** 转灰度：商品条码只看明暗，去掉颜色能减少反光/底色的干扰 */
  function toGray (img) {
    const out = cloneImage(img)
    if (!out) return null
    const d = out.data
    for (let i = 0; i < d.length; i += 4) {
      const v = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8
      d[i] = d[i + 1] = d[i + 2] = v
    }
    return out
  }

  /** 对比度拉伸（全局直方图线性拉伸）：低光、发灰、透明包装底色弱时最有效 */
  function stretchContrast (img) {
    const out = cloneImage(img)
    if (!out) return null
    const d = out.data
    let min = 255
    let max = 0
    for (let i = 0; i < d.length; i += 4) {
      const v = d[i] /* 已经转灰度，取 R 即可 */
      if (v < min) min = v
      if (v > max) max = v
    }
    if (max <= min) return out
    const k = 255 / (max - min)
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.max(0, Math.min(255, Math.round((d[i] - min) * k)))
      d[i] = d[i + 1] = d[i + 2] = v
    }
    return out
  }

  /** 轻度锐化（3×3 卷积，中心 3.4，上下左右 -0.6）：
      只增强条边，不放大噪点；对付轻微失焦/软包装褶皱。 */
  function sharpen (img, amount = 0.6) {
    const out = cloneImage(img)
    if (!out) return null
    const src = img.data
    const d = out.data
    const w = img.width
    const h = img.height
    const k = amount
    const center = 1 + 4 * k
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        const l = ((x > 0 ? src[i - 4] : src[i]) + (x < w - 1 ? src[i + 4] : src[i]) +
          (y > 0 ? src[i - w * 4] : src[i]) + (y < h - 1 ? src[i + w * 4] : src[i])) * k
        const v = Math.max(0, Math.min(255, Math.round(src[i] * center - l)))
        d[i] = d[i + 1] = d[i + 2] = v
        d[i + 3] = 255
      }
    }
    return out
  }

  /** 放大 1.6x：小条码 / 离得远时，给 WASM 更多像素；双线性插值即可 */
  function upscale (img, factor = 1.6) {
    if (!img) return null
    const w = Math.round(img.width * factor)
    const h = Math.round(img.height * factor)
    if (scaleCanvas.width !== img.width || scaleCanvas.height !== img.height) {
      scaleCanvas.width = img.width
      scaleCanvas.height = img.height
    }
    procCanvas.width = img.width
    procCanvas.height = img.height
    procCtx.putImageData(img, 0, 0)
    scaleCanvas.width = w
    scaleCanvas.height = h
    scaleCtx.imageSmoothingEnabled = true
    scaleCtx.clearRect(0, 0, w, h)
    scaleCtx.drawImage(procCanvas, 0, 0, w, h)
    try { return scaleCtx.getImageData(0, 0, w, h) } catch (e) { return null }
  }

  /** 180° 旋转：商品拿反、手机倒过来扫时多一条路 */
  function rotate180 (img) {
    if (!img) return null
    procCanvas.width = img.width
    procCanvas.height = img.height
    procCtx.putImageData(img, 0, 0)
    scaleCanvas.width = img.width
    scaleCanvas.height = img.height
    scaleCtx.save()
    scaleCtx.translate(img.width, img.height)
    scaleCtx.rotate(Math.PI)
    scaleCtx.drawImage(procCanvas, 0, 0)
    scaleCtx.restore()
    try { return scaleCtx.getImageData(0, 0, img.width, img.height) } catch (e) { return null }
  }

  /** 单次 WASM 解码：返回码值；解析失败/校验失败都返回 '' */
  async function readWasm (img, binarizer) {
    if (!img || !wasmLib || !wasmLib.readBarcodes) return ''
    try {
      const results = await wasmLib.readBarcodes(img, {
        formats: WASM_FORMATS,
        tryHarder: true,
        tryRotate: true,          // 90 / 180 / 270 都试
        tryInvert: true,          // 深底浅码 / 屏幕上反色码
        tryDownscale: true,       // 大图自动降采样，兼顾速度
        tryDenoise: false,        // 一维码用不上，开着只会慢
        minLineCount: 1,          // 弱码只要求一条扫描线一致；EAN/UPC 仍有校验位兜底
        maxNumberOfSymbols: 1,
        eanAddOnSymbol: 'Ignore', // 不读 EAN-2/5 附加码，避免把附加码拼进条码
        textMode: 'HRI',
        binarizer
      })
      const hit = (results || []).find(r => r && r.isValid !== false && String(r.text || '').trim())
      return hit ? String(hit.text).trim() : ''
    } catch (e) {
      return ''
    }
  }

  /**
   * 一帧多路解码：顺序是「最可能成功 → 最费时」。
   * 找到就立刻返回，后面的通道不再跑；没找到才继续。
   */
  async function decodeWasmChannels (base, opts = {}) {
    if (!base) return ''
    const still = !!opts.still
    const gray = toGray(base)
    if (!gray) return ''
    const stretched = stretchContrast(gray)

    /* 1) 原图：正常纸盒、条码居中最容易中 */
    let code = await readWasm(base, 'LocalAverage')
    if (code) return code
    /* 2) 灰度拉伸：低光 / 发灰 / 透明包装 */
    code = await readWasm(stretched, 'LocalAverage')
    if (code) return code
    /* 3) 拉伸 + 全局直方图：局部均值覆盖不到的光照不均 */
    code = await readWasm(stretched, 'GlobalHistogram')
    if (code) return code

    const sharp = sharpen(stretched, still ? 0.8 : 0.6)
    /* 4) 锐化：轻微失焦 / 软包装褶皱 */
    code = await readWasm(sharp, 'LocalAverage')
    if (code) return code

    if (!still) {
      const up = upscale(stretched, 1.6)
      /* 5) 放大 1.6x：小条码 / 离得远 */
      code = await readWasm(up, 'LocalAverage')
      if (code) return code
    }

    /* 6) 180°：商品拿反 / 手机倒过来。
       注意 tryRotate 已经会转 90/180/270，这一路只在极端情况下再兜一次。 */
    const rot = rotate180(stretched)
    code = await readWasm(rot, 'LocalAverage')
    return code
  }

  function startZXingWasm (onCode) {
    let tick = 0
    const grab = async () => {
      if (stopped) return
      const el = video.value
      if (el && el.readyState >= 2 && el.videoWidth) {
        tick++
        /* 取景框 CSS 是 96%×60%，裁切区域必须一致。
           每 3 帧再补一次中心 60%×36% 的高清裁切，给远距离小条码更高像素密度。 */
        const base = (tick % 3 === 0)
          ? grabFrame(el, 0.60, 0.36, 1600)
          : grabFrame(el, 0.96, 0.60, 1400)
        let code = ''
        if (base) {
          try { code = await decodeWasmChannels(base) } catch (e) { code = '' }
        }
        if (stopped) return
        if (code) {
          missFrames = 0
          emitCode(code, onCode)
          if (!keepAlive) return
        } else {
          missFrames++
          if (missFrames >= 18) { triggerFocusOnce(); missFrames = 0 }
          if (keepAlive && lastHitCode && Date.now() - lastSeenAt > 1200) lastHitCode = ''
        }
      }
      if (!stopped) timer = setTimeout(grab, 140)
    }
    grab()
  }

  /* ======================================================================
   * 二、@zxing/library 兜底（只在 WASM 加载失败时用）
   * ==================================================================== */
  let zxLib = null
  let zxReader = null

  async function ensureZXingLegacy () {
    if (zxReader) return zxReader
    const zx = await import('@zxing/library')
    zxLib = zx
    const hints = new Map()
    hints.set(zx.DecodeHintType.POSSIBLE_FORMATS, [
      zx.BarcodeFormat.EAN_13, zx.BarcodeFormat.EAN_8,
      zx.BarcodeFormat.UPC_A, zx.BarcodeFormat.UPC_E,
      zx.BarcodeFormat.CODE_128, zx.BarcodeFormat.CODE_39,
      zx.BarcodeFormat.ITF, zx.BarcodeFormat.CODABAR
    ])
    hints.set(zx.DecodeHintType.TRY_HARDER, true)
    const reader = new zx.MultiFormatReader()
    reader.setHints(hints)
    zxReader = reader
    return reader
  }

  const work = document.createElement('canvas')
  const workCtx = work.getContext('2d', { willReadFrequently: true })

  function decodeLegacyRegion (el, sx, sy, sw, sh, outW, invert) {
    if (!zxLib || !zxReader) return ''
    const w = Math.max(1, Math.round(outW))
    const h = Math.max(1, Math.round(outW * sh / sw))
    if (work.width !== w || work.height !== h) { work.width = w; work.height = h }
    try {
      workCtx.drawImage(el, sx, sy, sw, sh, 0, 0, w, h)
      const frame = workCtx.getImageData(0, 0, w, h)
      const rgba = frame.data
      const gray = new Uint8ClampedArray(w * h)
      for (let i = 0, j = 0; i < rgba.length; i += 4, j++) {
        const v = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8
        gray[j] = invert ? 255 - v : v
      }
      const source = new zxLib.RGBLuminanceSource(gray, w, h)
      for (const bin of [new zxLib.HybridBinarizer(source), new zxLib.GlobalHistogramBinarizer(source)]) {
        try {
          const result = zxReader.decode(new zxLib.BinaryBitmap(bin))
          const code = String(result.getText() || '').trim()
          if (code) return code
        } catch (e) { /* NotFound */ }
      }
    } catch (e) { /* 画帧失败，交给下一轮 */ }
    return ''
  }

  async function startZXingLegacy (onCode) {
    try {
      await ensureZXingLegacy()
      engine.value = 'zxing'
      let tick = 0
      const grab = () => {
        if (stopped) return
        const el = video.value
        if (el && el.readyState >= 2 && el.videoWidth) {
          tick++
          const vw = el.videoWidth
          const vh = el.videoHeight
          let code = decodeLegacyRegion(el, 0, 0, vw, vh, Math.min(1100, vw), false)
          if (!code) {
            const cw = Math.round(vw * 0.62)
            const ch = Math.round(vh * 0.42)
            code = decodeLegacyRegion(el, (vw - cw) / 2, (vh - ch) / 2, cw, ch, Math.min(1200, cw), false)
          }
          if (!code && tick % 4 === 0) {
            const cw = Math.round(vw * 0.75)
            const ch = Math.round(vh * 0.55)
            code = decodeLegacyRegion(el, (vw - cw) / 2, (vh - ch) / 2, cw, ch, Math.min(1000, cw), true)
          }
          if (code) {
            emitCode(code, onCode)
            if (!keepAlive) return
          } else if (keepAlive && lastHitCode && Date.now() - lastSeenAt > 1200) {
            lastHitCode = ''
          }
        }
        timer = setTimeout(grab, 220)
      }
      grab()
      return true
    } catch (e) {
      error.value = '识别组件没加载起来（' + (e && e.message ? e.message : '未知') + '），先手输条码。'
      stop()
      return false
    }
  }

  /** 手动「拍一下识别」：按原图分辨率抓一张静止帧，多策略连解几次。
      视频帧一直被压缩/对焦拖累时，这条路成功率明显更高。 */
  async function captureDecode () {
    if (!scanEnabled.value) {
      error.value = '扫码下单未开启：到「我的 → 本机存储 → 扫码下单」打开。'
      return ''
    }
    const el = video.value
    if (!el || el.readyState < 2 || !el.videoWidth) {
      error.value = '画面还没准备好，等一两秒再点一次。'
      return ''
    }
    const base = grabFrame(el, 0.96, 0.72, Math.min(2000, el.videoWidth))
    if (!base) return ''
    /* 主引擎：WASM 高清多路；不 stop()，连续扫码时镜头要继续开着 */
    try {
      await ensureZXingWasm()
      const code = await decodeWasmChannels(base, { still: true })
      if (code) return code
    } catch (e) { /* 落回纯 JS */ }
    try {
      await ensureZXingLegacy()
      const vw = el.videoWidth
      const vh = el.videoHeight
      const shots = [
        { sx: 0, sy: 0, sw: vw, sh: vh, w: Math.min(1600, vw), inv: false },
        { sx: vw * 0.15, sy: vh * 0.2, sw: vw * 0.7, sh: vh * 0.6, w: Math.min(1400, vw * 0.7), inv: false },
        { sx: 0, sy: 0, sw: vw, sh: vh, w: Math.min(1600, vw), inv: true }
      ]
      for (const sh of shots) {
        const code = decodeLegacyRegion(el, sh.sx, sh.sy, sh.sw, sh.sh, sh.w, sh.inv)
        if (code) return code
      }
    } catch (e) {}
    return ''
  }

  function stop () {
    stopped = true
    active.value = false
    ready.value = false
    torchOn.value = false
    if (timer) { clearTimeout(timer); timer = 0 }
    if (stream) {
      stream.getTracks().forEach(t => { try { t.stop() } catch (e) {} })
      stream = null
    }
    if (video.value) video.value.srcObject = null
  }

  /* 面板关掉/组件卸载都停：摄像头不能悄悄常开 */
  function bind (show) {
    watch(show, v => { if (!v) stop() })
  }
  /* 控制台关闭扫码时，已经开着的摄像头立刻停掉 */
  watch(scanEnabled, v => { if (!v) stop() })
  window.addEventListener('stall:scan-toggle', e => { if (!e.detail.enabled) stop() })
  onBeforeUnmount(stop)

  return {
    video, active, ready, error, engine, start, stop, bind, captureDecode,
    torchAvailable, torchOn, setTorch, toggleTorch, enabled: scanEnabled
  }
}

/**
 * 条码容错匹配：EAN-13 印出来是 13 位（含校验位），店家录的常是 12 位；
 * 位数差 1 且长串以短串打头就当同一个码，避免「扫得到却匹配不上」。
 */
export function barcodeMatch (stored, code) {
  const norm = v => cleanScan(v)
  const a = norm(stored)
  const b = norm(code)
  if (!a || !b) return false
  if (a === b) return true
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) {
    /* 数字码：忽略前导零（有的扫码枪给 12 位 UPC，库里存的是 13 位 EAN） */
    const da = a.replace(/^0+/, '')
    const db = b.replace(/^0+/, '')
    if (da === db) return true
    const long = da.length > db.length ? da : db
    const short = da.length > db.length ? db : da
    /* 常见差一位：一边带校验位、一边没带；或 EAN-13 比 UPC-A 多一个前导 0 */
    if (long.length === short.length + 1 && (long.startsWith(short) || long.slice(1) === short)) return true
    return false
  }
  return a.toUpperCase() === b.toUpperCase()
}
