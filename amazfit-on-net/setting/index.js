AppSettingsPage({
  build(props) {
    const currentUrl = props.settingsStorage.getItem('lastUrl') || ''
    const resPreset = props.settingsStorage.getItem('imgRes') || '390'
    const resLabels = {
      '200': 'Ultra Fast (200px)',
      '240': 'Fast (240px)',
      '320': 'Balanced (320px)',
      '390': 'Sharp (390px)'
    }

    return Section(
      {},
      [
        TextInput({
          label: 'Open URL on Watch',
          settingsKey: 'lastUrl',
          placeholder: 'wikihow.com',
          value: currentUrl,
          onChange: (val) => {
            props.settingsStorage.setItem('lastUrl', String(val || ''))
          }
        }),
        Button({
          label: 'Open on Watch',
          style: {
            backgroundColor: '#1e88ff',
            color: '#ffffff',
            borderRadius: '10px',
            marginTop: '10px'
          },
          onClick: () => {
            const url = (props.settingsStorage.getItem('lastUrl') || '').trim()
            if (!url) return
            props.settingsStorage.setItem(
              'pushUrl',
              JSON.stringify({ url, ts: Date.now() })
            )
          }
        }),
        Text(
          { bold: true, paragraph: true, style: { marginTop: '18px' } },
          'Image Resolution: ' + (resLabels[resPreset] || 'Fast (240px)')
        ),
        Button({
          label: 'Ultra Fast (200px)',
          onClick: () => props.settingsStorage.setItem('imgRes', '200')
        }),
        Button({
          label: 'Fast (240px)',
          onClick: () => props.settingsStorage.setItem('imgRes', '240')
        }),
        Button({
          label: 'Balanced (320px)',
          onClick: () => props.settingsStorage.setItem('imgRes', '320')
        }),
        Button({
          label: 'Sharp (390px)',
          onClick: () => props.settingsStorage.setItem('imgRes', '390')
        })
      ]
    )
  }
})
