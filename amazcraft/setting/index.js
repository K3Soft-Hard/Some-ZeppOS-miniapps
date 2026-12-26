AppSettingsPage({
  build(props) {
    const exportedName = props.settingsStorage.getItem('exportedWorldName') || 'None yet'
    const exportedCode = props.settingsStorage.getItem('exportedWorldCode') || ''
    const importName = props.settingsStorage.getItem('importName') || 'Imported'
    const importCode = props.settingsStorage.getItem('importCode') || ''

    return Section(
      {},
      [
        Text({ bold: true, paragraph: true }, 'Exported World: ' + exportedName),
        Text(
          { paragraph: true },
          exportedCode
            ? 'Copy this 600-char code (tap EXP on a world on your watch to update):'
            : 'Tap EXP next to any world on your watch to export it here.'
        ),
        TextInput({
          label: 'Exported World Code',
          settingsKey: 'exportedWorldCode',
          value: exportedCode,
          onChange: () => {}
        }),
        Text({ bold: true, paragraph: true, style: { marginTop: '16px' } }, 'Import World to Watch'),
        TextInput({
          label: 'World Name',
          settingsKey: 'importName',
          placeholder: 'My World',
          value: importName,
          onChange: (val) => {
            props.settingsStorage.setItem('importName', String(val || 'Imported'))
          }
        }),
        TextInput({
          label: 'Paste 600-char World Code',
          settingsKey: 'importCode',
          placeholder: 'Paste exported world code here',
          value: importCode,
          onChange: (val) => {
            props.settingsStorage.setItem('importCode', String(val || ''))
          }
        }),
        Button({
          label: 'Import World to Watch',
          style: {
            backgroundColor: '#4c8a3b',
            color: '#ffffff',
            borderRadius: '8px',
            marginTop: '10px'
          },
          onClick: () => {
            const code = (props.settingsStorage.getItem('importCode') || '').trim()
            if (!code) return
            props.settingsStorage.setItem('importTrigger', String(Date.now()))
          }
        })
      ]
    )
  }
})
