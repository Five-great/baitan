/**
 * 语音包试听台
 * --------------------------------------------------------------------------
 * 单独一个页面，测的是正式引擎（voice-pack.js / money-speech.js），
 * 不是另写一份播放逻辑 —— 这样这里听什么样，收银台就什么样。
 * 用途：换音频后自查（每个词读得对不对、金额读法顺不顺、停顿长不长）。
 */
import {
  loadManifest, findVoice, preparePack, isReady, cachedSummary, clearCache,
  playTokens, stopPlay, audioBase, cachedManifestSource
} from '../core/voice-pack'
import { moneyToTokens, cashSentence, paidSentence, KEYS, REQUIRED_KEYS } from '../core/money-speech'

const $ = (id) => document.getElementById(id)
const els = {
  langs: $('langs'),
  voices: $('voices'),
  manifestCap: $('manifestCap'),
  storeCap: $('storeCap'),
  amts: $('amts'),
  keys: $('keys'),
  log: $('log')
}

let manifest = null
let curLang = ''
let curVoice = ''
/* 停顿不再用音频，改成一个可调的延时（毫秒） */
let pauseMs = 380
/* 每套的下载状态：dir → 'idle' | 'loading' | 'ready' | 'error' */
const packState = {}

const AMOUNTS = [0.5, 2, 10, 10.05, 10.5, 105, 1005, 1050, 10005, 12345.67, 100000000]

function log (msg) {
  const t = new Date().toLocaleTimeString('zh-CN', { hour12: false })
  els.log.textContent += `[${t}] ${msg}\n`
  els.log.scrollTop = els.log.scrollHeight
}

function tagOf (v) {
  const miss = (v.missing || []).length
  if (miss) return `<span class="tag warn">缺 ${miss} 词</span>`
  return `<span class="tag">全齐 ${v.count} 词</span>`
}

/* ---------------- 渲染 ---------------- */

async function boot () {
  log('读取线上清单 assets.fivecc.cn/83/audio/manifest.json …')
  try {
    manifest = await loadManifest(true)
  } catch (e) {
    els.manifestCap.textContent = '清单读取失败：' + e.message
    log('✗ ' + e.message)
    return
  }
  const packs = manifest.languages.reduce((n, l) => n + (l.voices || []).length, 0)
  if (!packs) {
    els.manifestCap.innerHTML = '清单里没有任何音色：线上语音库可能是空的。<br>' +
      '把 mp3 放进 <code>public/audio/&lt;语言&gt;/&lt;音色&gt;/</code>，跑 <code>node _tools/build-audio-manifest.mjs</code>，' +
      '再把清单和目录上传到 <code>assets.fivecc.cn/83/audio/</code>。'
    els.voices.innerHTML = '<div style="padding:14px;border:1px dashed var(--line);border-radius:12px;font-size:12px;color:var(--mute);line-height:1.8">' +
      '还没有可用音色。<br>目录示例：<b>moren/zh_female_vv_uranus_bigtts/</b>（30 个 mp3）</div>'
    els.keys.innerHTML = ''
    els.amts.innerHTML = ''
    log('清单里没有任何音色，检查线上语音库')
    return
  }
  els.manifestCap.innerHTML = `清单 v${manifest.version} · ${manifest.languages.length} 种方言 · ${packs} 套音色 · 生成于 ${manifest.generatedAt || '—'}`
  log(`✓ 清单就绪（${cachedManifestSource() === 'remote' ? '线上' : '站点兜底'}）：${manifest.languages.map(l => l.label + '(' + l.voices.length + ')').join('、')}`)
  log(`音频根地址：${audioBase(manifest)}`)

  renderLangs()
  curLang = (manifest.languages[0] || {}).id || ''
  curVoice = curLang ? manifest.languages[0].voices[0].id : ''
  renderLangs()
  renderVoices()
  renderKeys()
  renderPauseBtns()
  renderAmounts()
  refreshStore()
}

function renderLangs () {
  els.langs.innerHTML = ''
  for (const l of manifest.languages) {
    const b = document.createElement('button')
    b.className = 'chip' + (l.id === curLang ? ' on' : '')
    b.textContent = `${l.label} · ${l.voices.length} 音色`
    b.onclick = () => {
      curLang = l.id
      curVoice = l.voices[0].id
      stopPlay()
      renderLangs(); renderVoices(); renderKeys()
    }
    els.langs.appendChild(b)
  }
}

function renderVoices () {
  els.voices.innerHTML = ''
  const lang = manifest.languages.find(l => l.id === curLang)
  if (!lang) return
  for (const v of lang.voices) {
    const state = packState[v.dir] || (isReady(curLang, v.id) ? 'ready' : 'idle')
    const div = document.createElement('div')
    div.className = 'voice' + (v.id === curVoice ? ' on' : '')
    div.innerHTML = `
      <div class="head">
        <div>
          <b>${v.label}</b>
          <div class="meta">${v.id} · ${v.count}/${(manifest.keys || []).length} 词 · ${(v.bytes / 1024).toFixed(0)}KB · v${v.v}</div>
        </div>
        <div>${tagOf(v)}</div>
      </div>
      <div class="ops">
        <button data-act="use" class="${state === 'ready' ? 'on' : ''}">${v.id === curVoice ? '当前使用' : '用这套'}</button>
        <button data-act="dl" class="primary" ${state === 'ready' || state === 'loading' ? 'disabled' : ''}>
          ${state === 'ready' ? '已就绪' : state === 'loading' ? '下载中…' : '下载 / 准备'}
        </button>
        <button data-act="try" ${state === 'ready' ? '' : 'disabled'}>试听 88.88</button>
      </div>
      <div class="bar"><i data-bar></i></div>
    `
    const bar = div.querySelector('[data-bar]')
    const tips = div.querySelector('.meta')
    div.querySelector('[data-act="use"]').onclick = () => {
      curVoice = v.id
      renderVoices(); renderKeys()
      log(`选用 ${lang.label} / ${v.label}`)
    }
    div.querySelector('[data-act="dl"]').onclick = async () => {
      packState[v.dir] = 'loading'
      renderVoices()
      log(`开始准备 ${lang.label}/${v.label} …`)
      const t0 = performance.now()
      const r = await preparePack(curLang, v.id, ({ done, total, phase }) => {
        const b = els.voices.querySelector('.voice.on [data-bar]')
        const pct = total ? Math.round(done / total * 100) : 0
        if (b) b.style.width = pct + '%'
        const m = els.voices.querySelector('.voice.on .meta')
        if (m) m.textContent = `${v.id} · ${phase === 'download' ? '下载' : phase === 'decode' ? '解码' : '就绪'} ${done}/${total}`
      })
      const ms = Math.round(performance.now() - t0)
      packState[v.dir] = r.ok ? 'ready' : 'error'
      curVoice = v.id
      renderVoices()
      log(r.ok
        ? `✓ ${v.label} 就绪（${ms}ms，${r.fromCache ? '命中本地缓存' : '本次下载'}${r.missing.length ? '，缺 ' + r.missing.length + ' 词' : ''}）`
        : `✗ ${v.label} 失败：${r.reason || '未知原因'}`)
      refreshStore()
    }
    div.querySelector('[data-act="try"]').onclick = async () => {
      curVoice = v.id
      log('试听 88.88 …')
      const ok = await playTokens(paidSentence(88.88, 'wechat', true), { lang: curLang, voice: v.id, pauseMs })
      log(ok ? '✓ 试听播完' : '✗ 没播出来')
    }
    void bar; void tips
    els.voices.appendChild(div)
  }
}

function renderPauseBtns () {
  const box = document.getElementById('pauseBtns')
  if (!box) return
  box.innerHTML = ''
  for (const ms of [280, 380, 520, 700]) {
    const b = document.createElement('button')
    b.className = 'chip' + (ms === pauseMs ? ' on' : '')
    b.textContent = ms + 'ms'
    b.onclick = () => { pauseMs = ms; renderPauseBtns(); renderKeys(); log('停顿改为 ' + ms + 'ms') }
    box.appendChild(b)
  }
}

function renderAmounts () {
  els.amts.innerHTML = ''
  for (const a of AMOUNTS) {
    const b = document.createElement('button')
    b.className = 'chip'
    const toks = moneyToTokens(a) || []
    b.innerHTML = `${a}<span style="color:var(--mute);font-size:10px;margin-left:4px">${toks.filter(t => t !== 'yuan').length}词</span>`
    b.title = toks.join(' ')
    b.onclick = async () => {
      if (!curVoice) return log('先选一套音色')
      log(`播 ${a}：${toks.join(' ')}`)
      const ok = await playTokens(['payment', ...toks], { lang: curLang, voice: curVoice, pauseMs })
      log(ok ? '✓ 播完' : '✗ 没播出来（这套没就绪或缺词？）')
    }
    els.amts.appendChild(b)
  }
}

function renderKeys () {
  els.keys.innerHTML = ''
  const v = manifest ? findVoice(manifest, curLang, curVoice) : null
  const missing = new Set((v && v.missing) || [])
  for (const k of KEYS) {
    const b = document.createElement('button')
    b.textContent = k
    if (k === 'pause_short') {
      /* 停顿不需要音频文件：点一下就是纯延时 */
      b.textContent = `pause_short（延时 ${pauseMs}ms）`
      b.classList.add('pause')
      b.onclick = async () => {
        const t0 = performance.now()
        await new Promise(r => setTimeout(r, pauseMs))
        log(`⏸ 停顿 ${pauseMs}ms（实测 ${Math.round(performance.now() - t0)}ms，没调音频）`)
      }
      els.keys.appendChild(b)
      continue
    }
    if (missing.has(k)) { b.className = 'miss'; b.disabled = true }
    b.onclick = async () => {
      const ok = await playTokens([k], { lang: curLang, voice: curVoice, gapMs: 0, pauseMs })
      if (!ok) log(`✗ 【${k}】没播出来`)
      else log(`▶ 【${k}】`)
    }
    els.keys.appendChild(b)
  }
  void REQUIRED_KEYS
}

async function refreshStore () {
  const s = await cachedSummary()
  els.storeCap.textContent = `已下载 ${s.packs} 套 · 占用 ${(s.bytes / 1024).toFixed(0)}KB`
}

/* ---------------- 交互 ---------------- */

$('cashBtn').onclick = async () => {
  if (!curVoice) return log('先选一套音色')
  const toks = cashSentence(105, 200, 95)
  log('现金单：' + toks.join(' '))
  const ok = await playTokens(toks, { lang: curLang, voice: curVoice, pauseMs })
  log(ok ? '✓ 播完' : '✗ 没播出来')
}
$('wechatBtn').onclick = async () => {
  if (!curVoice) return log('先选一套音色')
  const toks = paidSentence(18.5, 'wechat', true)
  log('微信收款：' + toks.join(' '))
  const ok = await playTokens(toks, { lang: curLang, voice: curVoice, pauseMs })
  log(ok ? '✓ 播完' : '✗ 没播出来')
}
$('plainBtn').onclick = async () => {
  if (!curVoice) return log('先选一套音色')
  const toks = paidSentence(18.5, 'wechat', false)
  log('不带方式：' + toks.join(' '))
  const ok = await playTokens(toks, { lang: curLang, voice: curVoice, pauseMs })
  log(ok ? '✓ 播完' : '✗ 没播出来')
}
$('stopBtn').onclick = () => { stopPlay(); log('■ 已停止') }
$('clearBtn').onclick = async () => {
  if (!confirm('清空所有已下载的语音包？下次要重新下。')) return
  stopPlay()
  await clearCache()
  for (const k of Object.keys(packState)) packState[k] = 'idle'
  renderVoices()
  await refreshStore()
  log('已清空语音包缓存')
}

boot()
