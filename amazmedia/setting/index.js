AppSettingsPage({
  build(props) {
    const photoUrl = props.settingsStorage.getItem('photoUrl') || ''
    const albumName = props.settingsStorage.getItem('albumName') || 'Camera'
    const photoRes = props.settingsStorage.getItem('photoRes') || '260'
    const streamUrl = props.settingsStorage.getItem('streamUrl') || ''
    const streamRes = props.settingsStorage.getItem('streamRes') || '160'

    return Section(
      {},
      [
        Text({ bold: true, paragraph: true }, '1. Send Photo to Watch Gallery'),
        TextInput({
          label: 'Image URL (PNG / JPG / WebP)',
          settingsKey: 'photoUrl',
          placeholder: 'https://...',
          value: photoUrl,
          onChange: (val) => {
            props.settingsStorage.setItem('photoUrl', String(val || ''))
          }
        }),
        TextInput({
          label: 'Album Name',
          settingsKey: 'albumName',
          placeholder: 'Camera',
          value: albumName,
          onChange: (val) => {
            props.settingsStorage.setItem('albumName', String(val || 'Camera'))
          }
        }),
        Text({ paragraph: true, style: { marginTop: '8px' } }, 'Photo Resolution: ' + photoRes + 'px'),
        Button({
          label: '180px (Fast)',
          onClick: () => props.settingsStorage.setItem('photoRes', '180')
        }),
        Button({
          label: '260px (Balanced)',
          onClick: () => props.settingsStorage.setItem('photoRes', '260')
        }),
        Button({
          label: '390px (Full Bip 6)',
          onClick: () => props.settingsStorage.setItem('photoRes', '390')
        }),
        Button({
          label: 'Send Photo to Watch',
          style: {
            backgroundColor: '#1e88ff',
            color: '#ffffff',
            borderRadius: '10px',
            marginTop: '10px'
          },
          onClick: () => {
            const u = (props.settingsStorage.getItem('photoUrl') || '').trim()
            if (!u) return
            const alb = (props.settingsStorage.getItem('albumName') || 'Camera').trim()
            props.settingsStorage.setItem(
              'sendPhotoTrigger',
              JSON.stringify({ url: u, album: alb, ts: Date.now() })
            )
          }
        }),

        Text({ bold: true, paragraph: true, style: { marginTop: '20px' } }, '2. Live Video / GIF Streamer (Zero Storage)'),
        TextInput({
          label: 'Stream / GIF / Frame URL',
          settingsKey: 'streamUrl',
          placeholder: 'https://.../clip.gif or webcam jpg',
          value: streamUrl,
          onChange: (val) => {
            props.settingsStorage.setItem('streamUrl', String(val || ''))
          }
        }),
        Text({ paragraph: true, style: { marginTop: '8px' } }, 'Stream Resolution: ' + streamRes + 'px'),
        Button({
          label: '120px (Fastest Stream)',
          onClick: () => props.settingsStorage.setItem('streamRes', '120')
        }),
        Button({
          label: '160px (Balanced)',
          onClick: () => props.settingsStorage.setItem('streamRes', '160')
        }),
        Button({
          label: '200px (Sharp)',
          onClick: () => props.settingsStorage.setItem('streamRes', '200')
        }),
        Button({
          label: 'Start Stream on Watch',
          style: {
            backgroundColor: '#3d8f44',
            color: '#ffffff',
            borderRadius: '10px',
            marginTop: '10px'
          },
          onClick: () => {
            const u = (props.settingsStorage.getItem('streamUrl') || '').trim()
            if (!u) return
            props.settingsStorage.setItem(
              'startStreamTrigger',
              JSON.stringify({ url: u, ts: Date.now() })
            )
          }
        })
      ]
    )
  }
})
