import { BaseSideService } from '@zeppos/zml/base-side'

let pendingPhoto = null

function getQuality() {
  const v = parseInt(settings.settingsStorage.getItem('photoQuality') || '320', 10)
  return (v === 240 || v === 320 || v === 390) ? v : 320
}

function sendPhotoToWatch(sideCtx, item) {
  if (!item || !item.url) return
  const resW = getQuality()
  const photoId = 'p_' + Date.now()
  const proxiedUrl = 'https://wsrv.nl/?url=' + encodeURIComponent(item.url) + `&w=${resW}&output=png`
  const rawPath = `data://download/${photoId}.png`
  const tgaPath = `data://download/${photoId}.tga`

  sideCtx.call({ type: 'UPLOAD_PCT', pct: 10, title: item.title || 'Photo' })
  settings.settingsStorage.setItem('uploadStatus', 'Downloading photo...')

  const task = sideCtx.download(proxiedUrl, { filePath: rawPath, timeout: 22000 })

  task.onProgress = (ev) => {
    if (ev && ev.progress) {
      const p = 10 + Math.round(ev.progress * 0.4)
      sideCtx.call({ type: 'UPLOAD_PCT', pct: p, title: item.title || 'Photo' })
    }
  }

  task.onSuccess = (ev) => {
    const fp = (ev && (ev.filePath || ev.tempFilePath)) || rawPath
    sideCtx.call({ type: 'UPLOAD_PCT', pct: 55, title: item.title || 'Photo' })
    settings.settingsStorage.setItem('uploadStatus', 'Converting for Bip 6...')

    sideCtx
      .convert({ filePath: fp, targetFilePath: tgaPath })
      .then((res) => {
        const outPath = (res && res.targetFilePath) || tgaPath
        sideCtx.call({ type: 'UPLOAD_PCT', pct: 65, title: item.title || 'Photo' })
        settings.settingsStorage.setItem('uploadStatus', 'Transferring to watch...')

        const f = sideCtx.sendFile(outPath, {
          kind: 'photo',
          id: photoId,
          title: (item.title || 'Photo').slice(0, 24),
          album: item.album || 'All',
          fav: item.album === 'Favorites' ? 1 : 0,
          ts: Date.now()
        })

        if (f && f.on) {
          f.on('change', (cev) => {
            const st = cev && cev.data && cev.data.readyState
            if (st === 'transferred') {
              pendingPhoto = null
              settings.settingsStorage.setItem('uploadStatus', 'Sent "' + (item.title || 'Photo') + '" to watch!')
            } else if (st === 'error' || st === 'canceled') {
              settings.settingsStorage.setItem('uploadStatus', 'Transfer paused — open Photos on watch and tap Sync.')
            }
          })
        }
      })
      .catch(() => {
        settings.settingsStorage.setItem('uploadStatus', 'Image convert failed. Try another photo.')
        sideCtx.call({ type: 'UPLOAD_ERR', msg: 'Convert failed' })
      })
  }

  task.onFail = () => {
    settings.settingsStorage.setItem('uploadStatus', 'Download failed. Check internet and try again.')
    sideCtx.call({ type: 'UPLOAD_ERR', msg: 'Download failed' })
  }
}

AppSideService(
  BaseSideService({
    onInit() {
      settings.settingsStorage.addListener('change', ({ key, newValue }) => {
        if (key === 'uploadTrigger' && newValue) {
          try {
            const item = JSON.parse(newValue)
            if (item && item.url) {
              pendingPhoto = item
              sendPhotoToWatch(this, item)
            }
          } catch (e) {}
        }
      })
    },

    onRequest(req, res) {
      if (req.type === 'SYNC_PENDING') {
        if (pendingPhoto) {
          const item = pendingPhoto
          res(null, { ok: true, hasPending: true, title: item.title || 'Photo' })
          sendPhotoToWatch(this, item)
        } else {
          res(null, { ok: true, hasPending: false })
        }
      } else {
        res(null, { ok: false })
      }
    },

    onDestroy() {}
  })
)
