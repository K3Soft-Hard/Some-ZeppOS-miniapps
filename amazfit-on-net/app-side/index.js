import { BaseSideService } from '@zeppos/zml/base-side'

const MAX_TEXT_LEN = 3200
const MAX_LINKS = 10

function normalizeInputToUrl(raw) {
  let u = String(raw || '').trim()
  if (!u) return 'https://www.wikihow.com'
  if (/^https?:\/\//i.test(u)) return u
  if (u.indexOf(' ') !== -1 || u.indexOf('.') === -1) {
    return 'https://duckduckgo.com/?q=' + encodeURIComponent(u)
  }
  return 'https://' + u
}

function resolveUrl(href, baseUrl) {
  let h = decodeEntities(String(href || '').trim())
  if (!h || h.startsWith('#') || /^javascript:/i.test(h) || /^mailto:/i.test(h)) return null
  if (h.startsWith('//')) h = 'https:' + h

  // Unwrap DuckDuckGo Lite redirect links (/l/?uddg=...) and skip ad tracking links
  if (h.indexOf('duckduckgo.com/l/?') !== -1) {
    const um = h.match(/[?&]uddg=([^&]+)/)
    if (um) {
      try {
        h = decodeURIComponent(um[1])
      } catch (e) {}
    }
  }
  if (h.indexOf('duckduckgo.com/y.js') !== -1 || h.indexOf('bing.com/aclick') !== -1 || h.indexOf('duckduckgo-help-pages') !== -1) {
    return null
  }

  if (/^https?:\/\//i.test(h)) return h
  try {
    const m = baseUrl.match(/^(https?:\/\/[^\/?#]+)(\/[^?#]*)?/i)
    if (!m) return null
    const origin = m[1]
    const path = m[2] || '/'
    if (h.startsWith('/')) return origin + h
    const dir = path.slice(0, path.lastIndexOf('/') + 1)
    return origin + dir + h
  } catch (e) {
    return null
  }
}

function decodeEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = parseInt(n, 10)
      return code > 0 && code < 65535 ? String.fromCharCode(code) : ' '
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      const code = parseInt(h, 16)
      return code > 0 && code < 65535 ? String.fromCharCode(code) : ' '
    })
}

function parseHtmlForReader(html, baseUrl) {
  const src = String(html || '')
  let title = ''
  const tm = src.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  if (tm) {
    title = decodeEntities(tm[1].replace(/\s+/g, ' ').trim()).slice(0, 50)
  }

  const links = []
  const seen = {}
  const linkRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  let lm
  while ((lm = linkRe.exec(src)) !== null && links.length < MAX_LINKS) {
    const resolved = resolveUrl(lm[1], baseUrl)
    if (!resolved || seen[resolved]) continue
    const label = decodeEntities(lm[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
    if (!label || label.length < 2) continue
    seen[resolved] = true
    links.push({ t: label.slice(0, 32), u: resolved })
  }

  let body = src
  const bodyMatch = src.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
  if (bodyMatch) body = bodyMatch[1]

  let text = body
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|iframe|form)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<[^>]+>/g, ' ')

  text = decodeEntities(text)
    .replace(/[ \t\r]+/g, ' ')
    .replace(/\n\s+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  if (text.length > MAX_TEXT_LEN) {
    text = text.slice(0, MAX_TEXT_LEN) + '\n\n[End of Reader Mode]'
  }

  return {
    title: title || baseUrl.replace(/^https?:\/\//i, '').slice(0, 36),
    text: text || '(No readable article text found)',
    links
  }
}

async function fetchReaderData(url) {
  try {
    let fetchUrl = url
    const ddgMatch = url.match(/^https?:\/\/(?:www\.)?duckduckgo\.com\/\?q=([^&]+)/i)
    if (ddgMatch) {
      fetchUrl = 'https://lite.duckduckgo.com/lite/?q=' + ddgMatch[1]
    }
    const res = await fetch({
      url: fetchUrl,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36',
        Accept: 'text/html,text/plain;q=0.9,*/*;q=0.5'
      }
    })
    const status = res.status || 200
    const body = typeof res.body === 'string'
      ? res.body
      : res.text
        ? await res.text()
        : ''

    if (status >= 400) {
      return {
        ok: false,
        url,
        title: 'HTTP ' + status,
        text: 'Server returned status ' + status + ' for:\n' + url,
        links: []
      }
    }
    const parsed = parseHtmlForReader(body, url)
    return {
      ok: true,
      url,
      title: parsed.title,
      text: parsed.text,
      links: parsed.links
    }
  } catch (err) {
    return {
      ok: false,
      url,
      title: 'Load Error',
      text: 'Could not load:\n' + url + '\n\n' + String(err || 'Network error'),
      links: []
    }
  }
}

let imgSeq = 0

function getTargetWidth() {
  const raw = parseInt(settings.settingsStorage.getItem('imgRes') || '260', 10)
  if (raw === 200 || raw === 240 || raw === 260 || raw === 320 || raw === 390) return raw
  return 260
}

function renderAndSendPageImage(url, sideCtx, cropH) {
  try {
    const outW = getTargetWidth()
    const targetCrop = cropH && cropH > 800 ? Math.min(3800, cropH) : 1400
    const slot = (imgSeq++) % 2
    // Render 640px mobile viewport at 260px default width (2.25x faster BLE transfer, auto_scale fills 390px!)
    const shotUrl = `https://image.thum.io/get/png/viewportWidth/640/width/${outW}/crop/${targetCrop}/noanimate/${url}`
    const rawPath = `data://download/web_page_${slot}.png`
    const tgaPath = `data://download/web_page_${slot}.tga`
    const scaledH = Math.round(targetCrop * (390 / 640))

    sideCtx.call({ type: 'IMG_PCT', pct: 5, msg: 'Fetching page...' })
    const task = sideCtx.download(shotUrl, {
      filePath: rawPath,
      timeout: 24000
    })

    task.onProgress = (ev) => {
      if (ev && ev.progress) {
        const p = 5 + Math.round(ev.progress * 0.45)
        sideCtx.call({ type: 'IMG_PCT', pct: p, msg: 'Downloading...' })
      }
    }

    task.onSuccess = (ev) => {
      const fp = (ev && (ev.filePath || ev.tempFilePath)) || rawPath
      sideCtx.call({ type: 'IMG_PCT', pct: 55, msg: 'Converting...' })
      sideCtx
        .convert({ filePath: fp, targetFilePath: tgaPath })
        .then((res) => {
          const outPath = (res && res.targetFilePath) || tgaPath
          sideCtx.call({ type: 'IMG_PCT', pct: 65, msg: 'Sending to watch...' })
          const f = sideCtx.sendFile(outPath, { type: 'webpage', url, cropH: targetCrop, scaledH })
          if (f && f.on) {
            f.on('change', (cev) => {
              const st = cev && cev.data && cev.data.readyState
              if (st === 'error' || st === 'canceled') {
                sideCtx.call({ type: 'IMG_ERR', msg: 'BLE transfer failed — retry' })
              }
            })
          }
        })
        .catch(() => {
          sideCtx.call({ type: 'IMG_ERR', msg: 'Convert failed — tap URL -> Reader' })
        })
    }

    task.onFail = () => {
      sideCtx.call({ type: 'IMG_ERR', msg: 'Image failed — tap URL -> Reader' })
    }
  } catch (e) {
    sideCtx.call({ type: 'IMG_ERR', msg: 'Transfer unavailable — tap URL -> Reader' })
  }
}

AppSideService(
  BaseSideService({
    onInit() {
      settings.settingsStorage.addListener('change', ({ key, newValue }) => {
        if (key === 'pushUrl' && newValue) {
          try {
            const payload = JSON.parse(newValue)
            if (payload && payload.url) {
              this.call({ type: 'OPEN_URL', url: normalizeInputToUrl(payload.url) })
            }
          } catch (e) {
            this.call({ type: 'OPEN_URL', url: normalizeInputToUrl(newValue) })
          }
        }
      })
    },

    onRequest(req, res) {
      if (req.type === 'LOAD_PAGE') {
        const url = normalizeInputToUrl(req.url)
        if (req.wantImage !== false) {
          renderAndSendPageImage(url, this, req.cropH || 900)
        }
        fetchReaderData(url).then((data) => {
          res(null, data)
        })
      } else if (req.type === 'LOAD_MORE_IMG') {
        const url = normalizeInputToUrl(req.url)
        renderAndSendPageImage(url, this, req.cropH || 1600)
        res(null, { ok: true })
      } else if (req.type === 'GET_PHONE_URL') {
        const raw = settings.settingsStorage.getItem('lastUrl') || ''
        res(null, { url: raw ? normalizeInputToUrl(raw) : '' })
      } else {
        res('Unknown request', null)
      }
    },

    onDestroy() {}
  })
)
