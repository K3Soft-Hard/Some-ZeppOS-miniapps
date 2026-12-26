const PICKER_URL = 'https://k3soft-hard.github.io/Some-ZeppOS-miniapps/photo-picker.html'

AppSettingsPage({
  build(props) {
    const album = props.settingsStorage.getItem('uploadAlbum') || 'All'
    const quality = props.settingsStorage.getItem('photoQuality') || '320'
    const lastStatus = props.settingsStorage.getItem('uploadStatus') || 'Ready — pick any photo from your phone.'

    return Section(
      {},
      [
        Text({ bold: true, paragraph: true }, 'Photos for Amazfit'),
        Text({ paragraph: true, style: { color: '#666666', fontSize: '13px' } }, lastStatus),

        Auth({
          label: 'Upload Photo from Phone Gallery',
          description: 'Opens your phone photo picker, optimizes for Bip 6, and sends straight to your watch.',
          authorizeUrl: PICKER_URL,
          clientId: 'photos-for-amazfit',
          scope: album,
          onReturn: (code) => {
            if (!code) return
            try {
              const decoded = decodeURIComponent(String(code))
              const parts = decoded.split('|')
              const url = (parts[0] || '').trim()
              const title = (parts[1] || 'Photo').slice(0, 24)
              const chosenAlbum = props.settingsStorage.getItem('uploadAlbum') || 'All'
              if (url && /^https?:\/\//i.test(url)) {
                props.settingsStorage.setItem('uploadStatus', 'Sending "' + title + '" to watch...')
                props.settingsStorage.setItem(
                  'uploadTrigger',
                  JSON.stringify({ url, title, album: chosenAlbum, ts: Date.now() })
                )
              }
            } catch (e) {
              props.settingsStorage.setItem('uploadStatus', 'Could not read selected photo.')
            }
          }
        }),

        Text({ bold: true, paragraph: true, style: { marginTop: '18px' } }, 'Target Album: ' + album),
        Button({
          label: 'All Photos',
          onClick: () => props.settingsStorage.setItem('uploadAlbum', 'All')
        }),
        Button({
          label: 'Favorites',
          onClick: () => props.settingsStorage.setItem('uploadAlbum', 'Favorites')
        }),
        Button({
          label: 'Family',
          onClick: () => props.settingsStorage.setItem('uploadAlbum', 'Family')
        }),
        Button({
          label: 'Trips',
          onClick: () => props.settingsStorage.setItem('uploadAlbum', 'Trips')
        }),

        Text({ bold: true, paragraph: true, style: { marginTop: '18px' } }, 'Photo Quality: ' + quality + 'px'),
        Button({
          label: '240px (Fast / Small Storage)',
          onClick: () => props.settingsStorage.setItem('photoQuality', '240')
        }),
        Button({
          label: '320px (Crisp Default)',
          onClick: () => props.settingsStorage.setItem('photoQuality', '320')
        }),
        Button({
          label: '390px (Full Bip 6 Resolution)',
          onClick: () => props.settingsStorage.setItem('photoQuality', '390')
        })
      ]
    )
  }
})
