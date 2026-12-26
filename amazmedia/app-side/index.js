import { BaseSideService } from '@zeppos/zml/base-side'

function buildResizedPngUrl(rawUrl, width, pageFrame) {
  // wsrv.nl is a free, no-key image proxy that resizes & converts JPG/WebP/GIF frames to PNG
  const clean = String(rawUrl || '').trim()
  let proxy = 'https://wsrv.nl/?url=' + encodeURIComponent(clean) + '&w=' + width + '&output=png'
  if (typeof pageFrame === 'number' && pageFrame >= 0) {
    proxy += '&page=' + pageFrame
  }
  return proxy
}

function getPhotoRes() {
  const v = parseInt(settings.settingsStorage.getItem('photoRes') || '260', 10)
  return (v === 180 || v === 260 || v === 390) ? v : 260
}

function getStreamRes() {
  const v = parseInt(settings.settingsStorage.getItem('streamRes') || '160', 10)
  return (v === 120 || v === 160 || v === 200) ? v : 160
}

function sendPhotoToWatch(sideCtx, url, album) {
  const resW = getPhotoRes()
  const id = String(Date.now())
  const dlUrl = buildResizedPngUrl(url, resW, -1)
  const rawPath = 'data://download/photo_' + id + '.png'
  const tgaPath = 'data://download/photo_' + id + '.tga'

  sideCtx.call({ type: 'STATUS', msg: 'Downloading photo...' })
  const task = sideCtx.download(dlUrl, { filePath: rawPath, timeout: 22000 })

  task.onSuccess = (ev) => {
    const fp = (ev && (ev.filePath || ev.tempFilePath)) || rawPath
    sideCtx.call({ type: 'STATUS', msg: 'Converting photo...' })
    sideCtx
      .convert({ filePath: fp, targetFilePath: tgaPath })
      .then((res) => {
        const outPath = (res && res.targetFilePath) || tgaPath
        sideCtx.call({ type: 'STATUS', msg: 'Sending to watch...' })
        sideCtx.sendFile(outPath, {
          kind: 'photo',
          id,
          album: album || 'Camera',
          name: 'Photo ' + id.slice(-4)
        })
      })
      .catch(() => {
        sideCtx.call({ type: 'STATUS', msg: 'Convert failed' })
      })
  }

  task.onFail = () => {
    sideCtx.call({ type: 'STATUS', msg: 'Download failed' })
  }
}

function sendStreamFrame(sideCtx, url, frameIdx) {
  const resW = getStreamRes()
  // For animated GIFs, &page=frameIdx extracts frame N; for live webcam URLs, cache-busting works cleanly
  const isGif = /\.gif(\?|$)/i.test(url)
  const dlUrl = isGif
    ? buildResizedPngUrl(url, resW, frameIdx % 16)
    : buildResizedPngUrl(url + (url.indexOf('?') === -1 ? '?t=' : '&t=') + Date.now(), resW, -1)

  const rawPath = 'data://download/stream_frame.png'
  const tgaPath = 'data://download/stream_frame.tga'

  const task = sideCtx.download(dlUrl, { filePath: rawPath, timeout: 15000 })

  task.onSuccess = (ev) => {
    const fp = (ev && (ev.filePath || ev.tempFilePath)) || rawPath
    sideCtx
      .convert({ filePath: fp, targetFilePath: tgaPath })
      .then((res) => {
        const outPath = (res && res.targetFilePath) || tgaPath
        sideCtx.sendFile(outPath, {
          kind: 'stream',
          frame: frameIdx,
          res: resW
        })
      })
      .catch(() => {
        sideCtx.call({ type: 'STREAM_ERR', msg: 'Frame convert failed' })
      })
  }

  task.onFail = () => {
    sideCtx.call({ type: 'STREAM_ERR', msg: 'Frame fetch failed' })
  }
}

AppSideService(
  BaseSideService({
    onInit() {
      settings.settingsStorage.addListener('change', ({ key, newValue }) => {
        if (key === 'sendPhotoTrigger' && newValue) {
          try {
            const p = JSON.parse(newValue)
            if (p && p.url) sendPhotoToWatch(this, p.url, p.album || 'Camera')
          } catch (e) {}
        } else if (key === 'startStreamTrigger' && newValue) {
          try {
            const p = JSON.parse(newValue)
            if (p && p.url) {
              this.call({ type: 'OPEN_STREAM', url: p.url, res: getStreamRes() })
            }
          } catch (e) {}
        }
      })
    },

    onRequest(req, res) {
      if (req.type === 'NEXT_FRAME') {
        const url = req.url || settings.settingsStorage.getItem('streamUrl') || ''
        if (!url) {
          res(null, { ok: false, msg: 'Set a Stream URL in Zepp App Settings' })
          return
        }
        sendStreamFrame(this, url, req.frame || 0)
        res(null, { ok: true, res: getStreamRes() })
      } else if (req.type === 'GET_STREAM_INFO') {
        const url = settings.settingsStorage.getItem('streamUrl') || ''
        res(null, { url, res: getStreamRes() })
      } else {
        res(null, { ok: false })
      }
    },

    onDestroy() {}
  })
)
