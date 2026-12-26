import { BaseSideService } from '@zeppos/zml/base-side'

AppSideService(
  BaseSideService({
    onInit() {
      settings.settingsStorage.addListener('change', ({ key, newValue }) => {
        if (key === 'importTrigger' && newValue) {
          const code = (settings.settingsStorage.getItem('importCode') || '').trim()
          const name = (settings.settingsStorage.getItem('importName') || 'Imported').trim()
          if (code) {
            this.call({ type: 'IMPORT_WORLD', name, code })
          }
        }
      })
    },

    onRequest(req, res) {
      if (req.type === 'EXPORT_WORLD' && req.code) {
        const name = req.name || 'World'
        settings.settingsStorage.setItem('exportedWorldName', name)
        settings.settingsStorage.setItem('exportedWorldCode', req.code)
        res(null, { ok: true })
      } else {
        res(null, { ok: false })
      }
    },

    onDestroy() {}
  })
)
