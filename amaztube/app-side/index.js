import { BaseSideService } from '@zeppos/zml/base-side'

const MAX_SB_FRAMES = 72
const movingThumbCache = {}
const sbCache = {}

function extractVideoId(input) {
  const s = String(input || '').trim()
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s
  const m =
    s.match(/[?&]v=([a-zA-Z0-9_-]{11})/) ||
    s.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/) ||
    s.match(/shorts\/([a-zA-Z0-9_-]{11})/) ||
    s.match(/embed\/([a-zA-Z0-9_-]{11})/)
  return m ? m[1] : null
}

function getQuality() {
  const v = parseInt(settings.settingsStorage.getItem('ytQuality') || '160', 10)
  return (v === 96 || v === 128 || v === 160 || v === 220) ? v : 160
}

async function fetchStoryboardSpec(videoId) {
  if (sbCache[videoId]) return sbCache[videoId]
  try {
    const res = await fetch({
      url: 'https://www.youtube.com/watch?v=' + videoId,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        Cookie: 'CONSENT=YES+cb'
      }
    })
    const html = typeof res.body === 'string' ? res.body : res.text ? await res.text() : ''
    const m = html.match(/"playerStoryboardSpecRenderer":\{"spec":"([^"]+)"/)
    if (!m) return null
    const spec = m[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/')
    const parts = spec.split('|')
    if (parts.length < 2) return null
    const baseTemplate = parts[0]

    // Pick best level (prefer 160x90, else 320x180, else 80x45)
    let chosen = null
    let chosenLvl = 0
    for (let lvl = 1; lvl < parts.length; lvl++) {
      const segs = parts[lvl].split('#')
      if (segs.length < 8) continue
      const fw = parseInt(segs[0], 10)
      const fh = parseInt(segs[1], 10)
      const count = parseInt(segs[2], 10)
      const cols = parseInt(segs[3], 10)
      const rows = parseInt(segs[4], 10)
      const intervalMs = parseInt(segs[5], 10) || 2000
      const namePattern = segs[6]
      const sigh = segs[7]
      if (fw > 0 && fh > 0 && count > 0 && cols > 0 && rows > 0 && namePattern !== 'default') {
        if (!chosen || fw === 160 || (chosen.fw < 160 && fw >= 80)) {
          chosen = { fw, fh, count, cols, rows, intervalMs, namePattern, sigh, lvl: lvl - 1, baseTemplate }
          chosenLvl = lvl - 1
        }
      }
    }
    if (chosen) {
      chosen.lvl = chosenLvl
      sbCache[videoId] = chosen
    }
    return chosen
  } catch (e) {
    return null
  }
}

function getStoryboardFrameUrl(sb, frameIdx, resW) {
  const perSheet = sb.cols * sb.rows
  const sheetIdx = Math.floor(frameIdx / perSheet)
  const inSheet = frameIdx % perSheet
  const col = inSheet % sb.cols
  const row = Math.floor(inSheet / sb.cols)
  const cx = col * sb.fw
  const cy = row * sb.fh
  const sheetName = sb.namePattern.replace('$M', String(sheetIdx))
  let sheetUrl = sb.baseTemplate.replace('$L', String(sb.lvl)).replace('$N', sheetName)
  if (sb.sigh) {
    sheetUrl += (sheetUrl.indexOf('?') === -1 ? '?' : '&') + 'sigh=' + encodeURIComponent(sb.sigh)
  }
  // precrop=1 ensures wsrv.nl crops ONE single frame BEFORE resizing (no tiled grid!)
  return `https://wsrv.nl/?url=${encodeURIComponent(sheetUrl)}&cx=${cx}&cy=${cy}&cw=${sb.fw}&ch=${sb.fh}&precrop=1&w=${resW}&output=png`
}

async function searchYouTube(query, sideCtx) {
  const q = encodeURIComponent(String(query || 'minecraft').trim())
  try {
    if (sideCtx) sideCtx.call({ type: 'SEARCH_PCT', pct: 20 })
    const res = await fetch({
      url: 'https://www.youtube.com/results?search_query=' + q,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    })
    if (sideCtx) sideCtx.call({ type: 'SEARCH_PCT', pct: 65 })
    const html = typeof res.body === 'string' ? res.body : res.text ? await res.text() : ''

    const animRe = /https:\/\/i\.ytimg\.com\/an_webp\/([a-zA-Z0-9_-]{11})\/[^"\\]+/g
    let am
    while ((am = animRe.exec(html)) !== null) {
      const vid = am[1]
      if (!movingThumbCache[vid]) {
        movingThumbCache[vid] = am[0].replace(/\\u0026/g, '&')
      }
    }

    const results = []
    const seen = {}
    const re = /"videoId":"([a-zA-Z0-9_-]{11})"[\s\S]{0,1400}?"title":\{"runs":\[\{"text":"([^"]{2,90})"[\s\S]{0,1800}?"(?:ownerText|longBylineText|shortBylineText)":\{"runs":\[\{"text":"([^"]{1,50})"/g
    let m
    while ((m = re.exec(html)) !== null && results.length < 15) {
      const id = m[1]
      if (seen[id]) continue
      seen[id] = true
      const title = m[2].replace(/\\u0026/g, '&').replace(/\\"/g, '"').slice(0, 32)
      const channel = m[3].replace(/\\u0026/g, '&').replace(/\\"/g, '"').slice(0, 24)
      results.push({ id, title, channel })
    }
    if (sideCtx) sideCtx.call({ type: 'SEARCH_PCT', pct: 100 })
    return { ok: true, results }
  } catch (err) {
    return { ok: false, results: [], err: String(err || 'Search error') }
  }
}

function getFrameUrl(videoId, idx, resW) {
  const sb = sbCache[videoId]
  if (sb) return getStoryboardFrameUrl(sb, idx, resW)
  const animUrl = movingThumbCache[videoId]
  if (animUrl) {
    const pageNum = idx * 2
    return 'https://wsrv.nl/?url=' + encodeURIComponent(animUrl) + `&page=${pageNum}&w=${resW}&output=png`
  }
  return getFallbackUrl(videoId, idx, resW)
}

function getFallbackUrl(videoId, idx, resW) {
  const fallback = [
    `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/1.jpg`,
    `https://i.ytimg.com/vi/${videoId}/2.jpg`,
    `https://i.ytimg.com/vi/${videoId}/3.jpg`
  ]
  return 'https://wsrv.nl/?url=' + encodeURIComponent(fallback[idx % fallback.length]) + `&w=${resW}&output=png`
}

function sendFileAndWait(sideCtx, tgaPath, params) {
  return new Promise((resolve) => {
    let settled = false
    const done = (ok) => {
      if (settled) return
      settled = true
      resolve(ok)
    }
    const timer = setTimeout(() => done(true), 8000)
    try {
      const f = sideCtx.sendFile(tgaPath, params)
      if (f && f.on) {
        f.on('change', (ev) => {
          const st = ev && ev.data && ev.data.readyState
          if (st === 'transferred' || st === 'error' || st === 'canceled') {
            clearTimeout(timer)
            done(st === 'transferred')
          }
        })
      } else {
        clearTimeout(timer)
        setTimeout(() => done(true), 800)
      }
    } catch (e) {
      clearTimeout(timer)
      done(false)
    }
  })
}

function downloadConvertSend(sideCtx, dlUrl, videoId, slotIdx, totalSlots, resW, intervalMs) {
  return new Promise((resolve) => {
    const rawPath = `data://download/yt_${slotIdx % 64}.png`
    const tgaPath = `data://download/yt_${slotIdx % 64}.tga`

    const task = sideCtx.download(dlUrl, { filePath: rawPath, timeout: 10000 })
    task.onSuccess = (ev) => {
      const fp = (ev && (ev.filePath || ev.tempFilePath)) || rawPath
      sideCtx
        .convert({ filePath: fp, targetFilePath: tgaPath })
        .then((res) => {
          const outPath = (res && res.targetFilePath) || tgaPath
          return sendFileAndWait(sideCtx, outPath, {
            kind: 'yt_frame',
            videoId,
            slot: slotIdx,
            total: totalSlots,
            res: resW,
            intervalMs
          })
        })
        .then((ok) => resolve(ok))
        .catch(() => resolve(false))
    }
    task.onFail = () => resolve(false)
  })
}

let activeStreamToken = 0

async function preloadAndStreamVideo(sideCtx, videoId) {
  const token = ++activeStreamToken
  const resW = getQuality()

  sideCtx.call({ type: 'BUF_PCT', pct: 2, slot: 0, total: MAX_SB_FRAMES, res: resW })
  const sb = await fetchStoryboardSpec(videoId)
  if (token !== activeStreamToken) return

  const hasSb = !!sb
  const hasAnim = !!movingThumbCache[videoId]
  const total = hasSb ? Math.min(MAX_SB_FRAMES, sb.count) : (hasAnim ? 8 : 4)
  const intervalMs = hasSb ? Math.max(1000, Math.min(2500, sb.intervalMs)) : 350

  for (let i = 0; i < total; i++) {
    if (token !== activeStreamToken) return
    const pct = Math.round(((i + 0.5) / total) * 100)
    sideCtx.call({ type: 'BUF_PCT', pct, slot: i, total, res: resW, intervalMs })

    let ok = await downloadConvertSend(
      sideCtx,
      getFrameUrl(videoId, i, resW),
      videoId,
      i,
      total,
      resW,
      intervalMs
    )
    if (!ok && (hasSb || hasAnim) && token === activeStreamToken) {
      await downloadConvertSend(
        sideCtx,
        getFallbackUrl(videoId, i, resW),
        videoId,
        i,
        total,
        resW,
        intervalMs
      )
    }
  }
  if (token === activeStreamToken) {
    sideCtx.call({ type: 'BUF_PCT', pct: 100, slot: total, total, res: resW, intervalMs })
  }
}

AppSideService(
  BaseSideService({
    onInit() {
      settings.settingsStorage.addListener('change', ({ key, newValue }) => {
        if (key === 'playYtTrigger' && newValue) {
          try {
            const p = JSON.parse(newValue)
            const id = extractVideoId(p && p.url)
            if (id) this.call({ type: 'PLAY_VIDEO', videoId: id })
          } catch (e) {}
        }
      })
    },

    onRequest(req, res) {
      if (req.type === 'SEARCH') {
        searchYouTube(req.query, this).then((data) => res(null, data))
      } else if (req.type === 'START_VIDEO') {
        const id = extractVideoId(req.videoId)
        if (!id) {
          res(null, { ok: false, msg: 'Invalid video ID' })
          return
        }
        const total = MAX_SB_FRAMES
        res(null, { ok: true, videoId: id, total, res: getQuality() })
        preloadAndStreamVideo(this, id)
      } else if (req.type === 'STOP_VIDEO') {
        activeStreamToken++
        res(null, { ok: true })
      } else if (req.type === 'GET_PHONE_YT') {
        const u = settings.settingsStorage.getItem('ytUrl') || ''
        res(null, { videoId: extractVideoId(u) })
      } else {
        res(null, { ok: false })
      }
    },

    onDestroy() {
      activeStreamToken++
    }
  })
)
