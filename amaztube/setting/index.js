AppSettingsPage({
  build(props) {
    const ytUrl = props.settingsStorage.getItem('ytUrl') || ''
    const quality = props.settingsStorage.getItem('ytQuality') || '160'

    return Section(
      {},
      [
        Text({ bold: true, paragraph: true }, 'AmazTube — Play YouTube on Watch'),
        TextInput({
          label: 'YouTube URL or Video ID',
          settingsKey: 'ytUrl',
          placeholder: 'https://youtu.be/... or 11-char ID',
          value: ytUrl,
          onChange: (val) => {
            props.settingsStorage.setItem('ytUrl', String(val || ''))
          }
        }),
        Button({
          label: 'Play on Watch',
          style: {
            backgroundColor: '#e53935',
            color: '#ffffff',
            borderRadius: '10px',
            marginTop: '10px'
          },
          onClick: () => {
            const u = (props.settingsStorage.getItem('ytUrl') || '').trim()
            if (!u) return
            props.settingsStorage.setItem(
              'playYtTrigger',
              JSON.stringify({ url: u, ts: Date.now() })
            )
          }
        }),
        Text({ bold: true, paragraph: true, style: { marginTop: '18px' } }, 'Video Resolution (Scaled to 390x220): ' + quality + 'px'),
        Button({
          label: '96px (Fastest)',
          onClick: () => props.settingsStorage.setItem('ytQuality', '96')
        }),
        Button({
          label: '128px (Fast)',
          onClick: () => props.settingsStorage.setItem('ytQuality', '128')
        }),
        Button({
          label: '160px (Balanced Default)',
          onClick: () => props.settingsStorage.setItem('ytQuality', '160')
        }),
        Button({
          label: '220px (Sharp)',
          onClick: () => props.settingsStorage.setItem('ytQuality', '220')
        })
      ]
    )
  }
})
