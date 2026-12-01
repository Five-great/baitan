#!/usr/bin/env node
/**
 * 生成语音包索引 public/audio/manifest.json
 * --------------------------------------------------------------------------
 * 用法：node _tools/build-audio-manifest.mjs [--base=assets.fivecc.cn/83/audio/] [--local]
 *
 * 【线上语音包】-音频已经搬到 https://assets.fivecc.cn/83/audio/，App 不打包 mp3。
 * 所以清单里的 baseUrl 默认写线上地址（只写域名，不写协议，前端会补 https://）；
 * 加 --local 才写 './audio/'，用于纯本地调试。
 *
 * 目录约定（你只管往这里放 mp3）：
 *   public/audio/<语言>/<音色>/*.mp3
 *   public/audio/<语言>/<音色>/meta.json   ← 可选，只想改显示名时才需要：{"label":"四川·温柔女声"}
 *
 * 脚本会自己数文件、算体积、算版本指纹（v）。你重录了某套音频，
 * 跑一遍这个脚本，v 变了前端就会丢掉旧缓存重下 —— 不用手动改版本号。
 * 生成的 manifest.json 上传到 CDN 的 /83/audio/ 下即可，站点里的那份只是兜底镜像。
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { KEYS, REQUIRED_KEYS, CORE_KEYS, OPTIONAL_KEYS } from '../src/core/money-speech.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const AUDIO_DIR = path.join(ROOT, 'public/audio')
const OUT = path.join(AUDIO_DIR, 'manifest.json')

/* 线上音频根地址（清单里的 baseUrl）：只写域名+路径，前端补 https:// */
const REMOTE_BASE = 'assets.fivecc.cn/83/audio/'
const argv = process.argv.slice(2)
const baseArg = (argv.find(a => a.startsWith('--base=')) || '').slice(7)
const useLocalBase = argv.includes('--local')
const BASE_URL = useLocalBase ? './audio/' : (baseArg || REMOTE_BASE)

/* 语言 id → 中文名。新加方言只要在这里补一行，或在音色目录的 meta.json 里写 langLabel */
const LANG_LABEL = {
  moren: '默认（普通话）',
  beijing: '北京话',
  dongbei: '东北话',
  henan: '河南话',
  shaanxi: '陕西话',
  shanghai: '上海话',
  sichuan: '四川话',
  tianjin: '天津话',
  yue: '粤语'
}

/* 语言排序：默认在最前，其余按拼音 */
const LANG_ORDER = ['moren', 'beijing', 'dongbei', 'henan', 'shaanxi', 'shanghai', 'sichuan', 'tianjin', 'yue']

/* 音色 id → 兜底显示名（meta.json 里有 label 就用 meta 的） */
const VOICE_LABEL = {
  zh_female_vv_uranus_bigtts: '温柔女声',
  zh_female_daimengchuanmei_moon_bigtts: '呆萌女声'
}

const KEY_SET = new Set(KEYS)
/* 必需词 = 全部词条去掉 pause_short；停顿是延时实现的，不需要音频文件 */
const REQUIRED_SET = new Set(REQUIRED_KEYS)

const dirs = fs.existsSync(AUDIO_DIR)
  ? fs.readdirSync(AUDIO_DIR, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('_'))
  : []

const languages = []

for (const langDir of dirs) {
  const langId = langDir.name
  const langPath = path.join(AUDIO_DIR, langId)
  const voiceDirs = fs.readdirSync(langPath, { withFileTypes: true }).filter(d => d.isDirectory())
  const voices = []

  for (const vd of voiceDirs) {
    const voiceId = vd.name
    const vPath = path.join(langPath, voiceId)
    const files = fs.readdirSync(vPath)
    const mp3s = files.filter(f => f.toLowerCase().endsWith('.mp3'))

    let meta = {}
    if (files.includes('meta.json')) {
      try { meta = JSON.parse(fs.readFileSync(path.join(vPath, 'meta.json'), 'utf8')) } catch (e) {
        console.warn(`  ! ${langId}/${voiceId}/meta.json 不是合法 JSON，已忽略`)
      }
    }

    /* 只认标准词表里的文件；大小写不一致的也算（统一转小写比对） */
    const present = new Map()
    let bytes = 0
    for (const f of mp3s) {
      const key = f.replace(/\.mp3$/i, '').toLowerCase()
      const full = path.join(vPath, f)
      present.set(key, fs.statSync(full).size)
      bytes += fs.statSync(full).size
    }
    const unknown = [...present.keys()].filter(k => !KEY_SET.has(k))
    /* missing 给播放器用：全部缺的文件都列进来，省得去 404 请求它们 */
    const missing = REQUIRED_KEYS.filter(k => !present.has(k))
    /* 区分「播报必需」和「可选（件数播报才用）」 */
    const missingCore = CORE_KEYS.filter(k => !present.has(k))
    const missingOptional = OPTIONAL_KEYS.filter(k => !present.has(k))

    /* 版本指纹：文件名 + 体积；重录（体积变了）或增删文件都会变 */
    const fingerprint = crypto.createHash('sha1')
      .update([...present.entries()].sort().map(([k, s]) => `${k}:${s}`).join('|'))
      .digest('hex').slice(0, 8)

    voices.push({
      id: voiceId,
      label: meta.label || VOICE_LABEL[voiceId] || voiceId,
      dir: `${langId}/${voiceId}`,
      v: fingerprint,
      count: present.size,
      bytes,
      missing,
      missingCore,
      ...(missingOptional.length ? { missingOptional } : {}),
      ...(unknown.length ? { unknown } : {})
    })

    const flag = missingCore.length
      ? `缺必需 ${missingCore.length} 词: ${missingCore.join(',')}`
      : (missingOptional.length ? `收银可播（可选缺 ${missingOptional.length}：${missingOptional.join(',')}）` : '全齐')
    const optionalPause = present.has('pause_short') ? ' · 自带 pause_short（会被忽略，停顿用延时）' : ''
    console.log(`  ${langId}/${voiceId}  ${CORE_KEYS.filter(k => present.has(k)).length}/${CORE_KEYS.length} 必需  ${(bytes / 1024).toFixed(0)}KB  v${fingerprint}  ${flag}${optionalPause}`)
    if (unknown.length) console.log(`    多余文件（不在词表，会被忽略）: ${unknown.join(', ')}`)
  }

  if (!voices.length) continue
  languages.push({
    id: langId,
    label: LANG_LABEL[langId] || langId,
    /* 有 meta.json 且写了 langLabel 时优先用 */
    voices: voices.sort((a, b) => a.label.localeCompare(b.label, 'zh'))
  })
}

languages.sort((a, b) => {
  const ia = LANG_ORDER.indexOf(a.id)
  const ib = LANG_ORDER.indexOf(b.id)
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
})

/* 「默认包随包、其他按需下载」：有 moren 语言就标 bundled */
for (const l of languages) if (l.id === 'moren') l.bundled = true

const manifest = {
  version: 1,
  generatedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
  baseUrl: BASE_URL,
  /* pause_short 是延时标记、不占文件，所以清单里只列真正要 mp3 的词 */
  keys: REQUIRED_KEYS,
  languages
}

fs.writeFileSync(OUT, JSON.stringify(manifest, null, 2) + '\n', 'utf8')

const totalBytes = languages.reduce((s, l) => s + l.voices.reduce((n, v) => n + v.bytes, 0), 0)
console.log(`\n✓ ${OUT}`)
console.log(`  baseUrl ${BASE_URL}`)
console.log(`  ${languages.length} 种语言 / ${languages.reduce((n, l) => n + l.voices.length, 0)} 套音色 / ${(totalBytes / 1024).toFixed(0)}KB`)
if (!useLocalBase) {
  console.log('  下一步：把 manifest.json 和 mp3 目录一起上传到 ' +
    BASE_URL.replace(/^https?:\/\//, '').replace(/\/$/, '') + '/ ，App 会直接读线上清单')
  console.log('  （站点里的 public/audio/manifest.json 只作兜底镜像，不必放 mp3）')
}
