import * as hmUI from '@zos/ui'
import { readFileSync, writeFileSync, rmSync } from '@zos/fs'
import { BasePage } from '@zeppos/zml/base-page'

const { createWidget, widget, event, setStatusBarVisible, prop, align } = hmUI

const W = 390
const H = 450
const IDX_FILE = 'amazmedia_idx.json'

function loadIndex() {
  try {
    const raw = readFileSync({ path: IDX_FILE, options: { encoding: 'utf8' } })
    if (raw) {
      const arr = JSON.parse(raw)
      if (Array.isArray(arr)) return arr
    }
  } catch (e) {}
  return []
}

function saveIndex(arr) {
  try {
    writeFileSync({
      path: IDX_FILE,
      data: JSON.stringify(arr),
      options: { encoding: 'utf8' }
    })
  } catch (e) {}
}

Page(
  BasePage({
    state: {
      view: 'albums', // 'albums' | 'grid' | 'viewer' | 'stream'
      photos: [],     // [{ id, name, album, fav, path }]
      activeAlbum: 'All Photos',
      gridPage: 0,
      viewerIdx: 0,
      overlayVisible: true,
      confirmOpen: false,

      // Streamer state
      streamUrl: '',
      streamRes: 160,
      streamPlaying: false,
      streamFrame: 0,
      streamBusy: false,

      // Widget groups
      albumsWidgets: [],
      gridWidgets: [],
      viewerWidgets: [],
      viewerOverlayWidgets: [],
      confirmWidgets: [],
      streamWidgets: [],

      // Dynamic refs
      statusBanner: null,
      albumBtns: [],
      gridTitle: null,
      gridPageText: null,
      gridImgs: [],
      gridEmptyText: null,
      viewerImg: null,
      viewerTitle: null,
      viewerFavBtn: null,
      streamImg: null,
      streamStatus: null,
      streamPlayBtn: null
    },

    onInit() {
      this.state.photos = loadIndex()
    },

    onReceivedFile(fileObj) {
      if (!fileObj) return
      const handleDone = () => {
        const params = fileObj.params || {}
        if (params.kind === 'stream') {
          this.state.streamBusy = false
          if (this.state.streamImg) {
            this.state.streamImg.setProperty(prop.MORE, { src: fileObj.filePath })
          }
          if (this.state.streamStatus) {
            this.state.streamStatus.setProperty(
              prop.TEXT,
              'LIVE • Frame ' + (this.state.streamFrame + 1) + ' (' + (params.res || this.state.streamRes) + 'px)'
            )
          }
          if (this.state.streamPlaying && this.state.view === 'stream') {
            this.state.streamFrame++
            this.requestNextFrame()
          }
          return
        }

        // Photo received! Save permanently in index
        const entry = {
          id: params.id || String(Date.now()),
          name: params.name || 'Photo',
          album: params.album || 'Camera',
          fav: false,
          path: fileObj.filePath
        }
        this.state.photos.unshift(entry)
        saveIndex(this.state.photos)
        if (this.state.statusBanner) {
          this.state.statusBanner.setProperty(prop.TEXT, 'Saved to ' + entry.album + '!')
        }
        if (this.state.view === 'albums') this.refreshAlbums()
        else if (this.state.view === 'grid') this.refreshGrid()
      }

      if (fileObj.readyState === 'transferred') {
        handleDone()
        return
      }
      if (fileObj.on) {
        fileObj.on('change', (ev) => {
          const st = ev && ev.data && ev.data.readyState
          if (st === 'transferred') handleDone()
          else if (st === 'error') {
            this.state.streamBusy = false
            if (this.state.statusBanner) {
              this.state.statusBanner.setProperty(prop.TEXT, 'Transfer error')
            }
          }
        })
      }
    },

    onCall(data) {
      if (!data) return
      if (data.type === 'STATUS' && data.msg && this.state.statusBanner) {
        this.state.statusBanner.setProperty(prop.TEXT, data.msg)
      } else if (data.type === 'OPEN_STREAM' && data.url) {
        this.state.streamUrl = data.url
        this.state.streamRes = data.res || 160
        this.startStream()
      } else if (data.type === 'STREAM_ERR') {
        this.state.streamBusy = false
        this.state.streamPlaying = false
        if (this.state.streamStatus) {
          this.state.streamStatus.setProperty(prop.TEXT, data.msg || 'Stream paused')
        }
        if (this.state.streamPlayBtn) {
          this.state.streamPlayBtn.setProperty(prop.TEXT, '▶ PLAY')
        }
      }
    },

    build() {
      setStatusBarVisible(false)
      this.buildAlbumsView()
      this.buildGridView()
      this.buildViewer()
      this.buildDeleteConfirm()
      this.buildStreamView()
      this.showView('albums')
    },

    setVisible(arr, vis) {
      for (let i = 0; i < arr.length; i++) {
        arr[i].setProperty(prop.VISIBLE, vis)
      }
    },

    showView(v) {
      if (this.state.view === 'stream' && v !== 'stream') {
        this.state.streamPlaying = false
      }
      this.state.view = v
      this.state.confirmOpen = false
      this.setVisible(this.state.albumsWidgets, v === 'albums')
      this.setVisible(this.state.gridWidgets, v === 'grid')
      this.setVisible(this.state.viewerWidgets, v === 'viewer')
      this.setVisible(this.state.viewerOverlayWidgets, v === 'viewer' && this.state.overlayVisible)
      this.setVisible(this.state.confirmWidgets, false)
      this.setVisible(this.state.streamWidgets, v === 'stream')

      if (v === 'albums') this.refreshAlbums()
      else if (v === 'grid') this.refreshGrid()
      else if (v === 'viewer') this.refreshViewer()
    },

    // --- 1. ALBUMS HOME ---
    buildAlbumsView() {
      const a = this.state.albumsWidgets
      a.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x0b0e13 }))
      a.push(createWidget(widget.TEXT, {
        x: 20, y: 14, w: W - 40, h: 36,
        text_size: 26, color: 0xffffff, align_h: align.CENTER_H,
        text: 'AmazMedia'
      }))

      this.state.statusBanner = createWidget(widget.TEXT, {
        x: 16, y: 52, w: W - 32, h: 24,
        text_size: 14, color: 0x8ea4bd, align_h: align.CENTER_H,
        text: 'Send photos/streams via Zepp App Settings'
      })
      a.push(this.state.statusBanner)

      // 4 Album slots
      for (let i = 0; i < 4; i++) {
        const btn = createWidget(widget.BUTTON, {
          x: 20, y: 84 + i * 66, w: W - 40, h: 56, radius: 14,
          normal_color: 0x18212d, press_color: 0x29384d,
          text: '', text_size: 20, color: 0xffffff,
          click_func: () => this.openAlbumByIndex(i)
        })
        a.push(btn)
        this.state.albumBtns.push(btn)
      }

      // Live Video Stream button at bottom
      a.push(createWidget(widget.BUTTON, {
        x: 20, y: 368, w: W - 40, h: 58, radius: 14,
        normal_color: 0x2e7d32, press_color: 0x43a047,
        text: '▶ Live Video Stream', text_size: 20, color: 0xffffff,
        click_func: () => this.openStreamFromWatch()
      }))
    },

    getAlbumList() {
      const counts = {}
      let favCount = 0
      for (let i = 0; i < this.state.photos.length; i++) {
        const p = this.state.photos[i]
        counts[p.album] = (counts[p.album] || 0) + 1
        if (p.fav) favCount++
      }
      const list = [
        { name: 'All Photos', count: this.state.photos.length },
        { name: 'Favorites', count: favCount }
      ]
      const keys = Object.keys(counts)
      for (let i = 0; i < keys.length && list.length < 4; i++) {
        list.push({ name: keys[i], count: counts[keys[i]] })
      }
      return list
    },

    refreshAlbums() {
      const list = this.getAlbumList()
      for (let i = 0; i < 4; i++) {
        const btn = this.state.albumBtns[i]
        if (list[i]) {
          btn.setProperty(prop.VISIBLE, true)
          btn.setProperty(prop.TEXT, list[i].name + ' (' + list[i].count + ')')
        } else {
          btn.setProperty(prop.VISIBLE, false)
        }
      }
    },

    openAlbumByIndex(i) {
      const list = this.getAlbumList()
      if (!list[i]) return
      this.state.activeAlbum = list[i].name
      this.state.gridPage = 0
      this.showView('grid')
    },

    getFilteredPhotos() {
      if (this.state.activeAlbum === 'All Photos') return this.state.photos
      if (this.state.activeAlbum === 'Favorites') return this.state.photos.filter(p => p.fav)
      return this.state.photos.filter(p => p.album === this.state.activeAlbum)
    },

    // --- 2. 3x3 PHOTO GRID ---
    buildGridView() {
      const g = this.state.gridWidgets
      g.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x0b0e13 }))

      g.push(createWidget(widget.BUTTON, {
        x: 10, y: 8, w: 66, h: 38, radius: 10,
        normal_color: 0x1e2c3e, press_color: 0x334a69,
        text: 'BACK', text_size: 15, color: 0xffffff,
        click_func: () => this.showView('albums')
      }))

      this.state.gridTitle = createWidget(widget.TEXT, {
        x: 84, y: 10, w: 222, h: 34,
        text_size: 20, color: 0xffffff, align_h: align.CENTER_H, align_v: align.CENTER_V,
        text: 'All Photos'
      })
      g.push(this.state.gridTitle)

      this.state.gridEmptyText = createWidget(widget.TEXT, {
        x: 20, y: 180, w: W - 40, h: 70,
        text_size: 18, color: 0x8ea4bd, align_h: align.CENTER_H, text_style: 1,
        text: 'No photos here yet.\nSend one from Zepp App Settings!'
      })
      g.push(this.state.gridEmptyText)

      // 3x3 thumbnail grid (each cell 114x104)
      for (let i = 0; i < 9; i++) {
        const col = i % 3
        const row = Math.floor(i / 3)
        const x = 14 + col * 124
        const y = 56 + row * 112
        const img = createWidget(widget.IMG, {
          x, y, w: 114, h: 104, auto_scale: true, src: ''
        })
        img.addEventListener(event.CLICK_UP, () => {
          const list = this.getFilteredPhotos()
          const idx = this.state.gridPage * 9 + i
          if (list[idx]) {
            this.state.viewerIdx = idx
            this.state.overlayVisible = true
            this.showView('viewer')
          }
        })
        g.push(img)
        this.state.gridImgs.push(img)
      }

      // Bottom page controls
      g.push(createWidget(widget.BUTTON, {
        x: 20, y: 396, w: 90, h: 44, radius: 10,
        normal_color: 0x1e2c3e, press_color: 0x334a69,
        text: '◄', text_size: 20, color: 0xffffff,
        click_func: () => {
          if (this.state.gridPage > 0) {
            this.state.gridPage--
            this.refreshGrid()
          }
        }
      }))

      this.state.gridPageText = createWidget(widget.TEXT, {
        x: 120, y: 402, w: 150, h: 32,
        text_size: 16, color: 0x8ea4bd, align_h: align.CENTER_H, align_v: align.CENTER_V,
        text: '1 / 1'
      })
      g.push(this.state.gridPageText)

      g.push(createWidget(widget.BUTTON, {
        x: 280, y: 396, w: 90, h: 44, radius: 10,
        normal_color: 0x1e2c3e, press_color: 0x334a69,
        text: '►', text_size: 20, color: 0xffffff,
        click_func: () => {
          const maxP = Math.max(0, Math.ceil(this.getFilteredPhotos().length / 9) - 1)
          if (this.state.gridPage < maxP) {
            this.state.gridPage++
            this.refreshGrid()
          }
        }
      }))
    },

    refreshGrid() {
      const list = this.getFilteredPhotos()
      this.state.gridTitle.setProperty(prop.TEXT, this.state.activeAlbum)
      this.state.gridEmptyText.setProperty(prop.VISIBLE, list.length === 0)
      const totalPages = Math.max(1, Math.ceil(list.length / 9))
      if (this.state.gridPage >= totalPages) this.state.gridPage = totalPages - 1
      this.state.gridPageText.setProperty(prop.TEXT, (this.state.gridPage + 1) + ' / ' + totalPages)

      for (let i = 0; i < 9; i++) {
        const p = list[this.state.gridPage * 9 + i]
        const wImg = this.state.gridImgs[i]
        if (p) {
          wImg.setProperty(prop.VISIBLE, true)
          wImg.setProperty(prop.MORE, { src: p.path })
        } else {
          wImg.setProperty(prop.VISIBLE, false)
        }
      }
    },

    // --- 3. FULL-SCREEN PHOTO VIEWER ---
    buildViewer() {
      const v = this.state.viewerWidgets
      const o = this.state.viewerOverlayWidgets

      v.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x000000 }))

      this.state.viewerImg = createWidget(widget.IMG, {
        x: 0, y: 0, w: W, h: H, auto_scale: true, src: ''
      })
      this.state.viewerImg.addEventListener(event.CLICK_UP, () => {
        if (this.state.confirmOpen) return
        this.state.overlayVisible = !this.state.overlayVisible
        this.setVisible(this.state.viewerOverlayWidgets, this.state.overlayVisible)
      })
      v.push(this.state.viewerImg)

      // Overlay top bar
      o.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: 52, color: 0x101824 }))
      o.push(createWidget(widget.BUTTON, {
        x: 10, y: 6, w: 66, h: 40, radius: 10,
        normal_color: 0x1e2c3e, press_color: 0x334a69,
        text: 'BACK', text_size: 15, color: 0xffffff,
        click_func: () => this.showView('grid')
      }))
      this.state.viewerTitle = createWidget(widget.TEXT, {
        x: 84, y: 8, w: 222, h: 36,
        text_size: 18, color: 0xffffff, align_h: align.CENTER_H, align_v: align.CENTER_V,
        text: 'Photo'
      })
      o.push(this.state.viewerTitle)

      // Overlay bottom actions: Prev | Fav | Del | Next
      o.push(createWidget(widget.FILL_RECT, { x: 0, y: 388, w: W, h: 62, color: 0x101824 }))
      o.push(createWidget(widget.BUTTON, {
        x: 12, y: 396, w: 68, h: 46, radius: 10,
        normal_color: 0x1e2c3e, press_color: 0x334a69,
        text: '◄', text_size: 20, color: 0xffffff,
        click_func: () => this.stepViewer(-1)
      }))
      this.state.viewerFavBtn = createWidget(widget.BUTTON, {
        x: 88, y: 396, w: 102, h: 46, radius: 10,
        normal_color: 0x2c3847, press_color: 0x455870,
        text: '★ FAV', text_size: 16, color: 0xffffff,
        click_func: () => this.toggleFavorite()
      })
      o.push(this.state.viewerFavBtn)

      o.push(createWidget(widget.BUTTON, {
        x: 198, y: 396, w: 102, h: 46, radius: 10,
        normal_color: 0xa3322a, press_color: 0xd14338,
        text: 'DELETE', text_size: 16, color: 0xffffff,
        click_func: () => this.openDeleteConfirm()
      }))

      o.push(createWidget(widget.BUTTON, {
        x: 308, y: 396, w: 70, h: 46, radius: 10,
        normal_color: 0x1e2c3e, press_color: 0x334a69,
        text: '►', text_size: 20, color: 0xffffff,
        click_func: () => this.stepViewer(1)
      }))
    },

    refreshViewer() {
      const list = this.getFilteredPhotos()
      if (!list.length) {
        this.showView('grid')
        return
      }
      if (this.state.viewerIdx >= list.length) this.state.viewerIdx = list.length - 1
      if (this.state.viewerIdx < 0) this.state.viewerIdx = 0
      const p = list[this.state.viewerIdx]
      this.state.viewerImg.setProperty(prop.MORE, { src: p.path })
      this.state.viewerTitle.setProperty(prop.TEXT, p.name + ' (' + (this.state.viewerIdx + 1) + '/' + list.length + ')')
      this.state.viewerFavBtn.setProperty(prop.TEXT, p.fav ? '★ SAVED' : '☆ FAV')
    },

    stepViewer(dir) {
      const list = this.getFilteredPhotos()
      if (!list.length) return
      this.state.viewerIdx = (this.state.viewerIdx + dir + list.length) % list.length
      this.refreshViewer()
    },

    toggleFavorite() {
      const list = this.getFilteredPhotos()
      const p = list[this.state.viewerIdx]
      if (!p) return
      p.fav = !p.fav
      saveIndex(this.state.photos)
      this.refreshViewer()
    },

    // --- "ARE YOU SURE?" DELETE MODAL ---
    buildDeleteConfirm() {
      const c = this.state.confirmWidgets
      c.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x0a0d12 }))
      c.push(createWidget(widget.TEXT, {
        x: 24, y: 120, w: W - 48, h: 40,
        text_size: 26, color: 0xffffff, align_h: align.CENTER_H,
        text: 'Are you sure?'
      }))
      c.push(createWidget(widget.TEXT, {
        x: 24, y: 170, w: W - 48, h: 52,
        text_size: 18, color: 0x9aa8b8, align_h: align.CENTER_H, text_style: 1,
        text: 'This photo will be permanently deleted from your watch.'
      }))
      c.push(createWidget(widget.BUTTON, {
        x: 24, y: 264, w: 162, h: 58, radius: 14,
        normal_color: 0x2c3645, press_color: 0x435269,
        text: 'CANCEL', text_size: 19, color: 0xffffff,
        click_func: () => {
          this.state.confirmOpen = false
          this.setVisible(this.state.confirmWidgets, false)
        }
      }))
      c.push(createWidget(widget.BUTTON, {
        x: 204, y: 264, w: 162, h: 58, radius: 14,
        normal_color: 0xb8332a, press_color: 0xe0483e,
        text: 'DELETE', text_size: 19, color: 0xffffff,
        click_func: () => this.confirmDeletePhoto()
      }))
    },

    openDeleteConfirm() {
      this.state.confirmOpen = true
      this.setVisible(this.state.confirmWidgets, true)
    },

    confirmDeletePhoto() {
      const list = this.getFilteredPhotos()
      const p = list[this.state.viewerIdx]
      if (p) {
        try { rmSync({ path: p.path }) } catch (e) {}
        this.state.photos = this.state.photos.filter(item => item.id !== p.id)
        saveIndex(this.state.photos)
      }
      this.state.confirmOpen = false
      this.setVisible(this.state.confirmWidgets, false)
      this.refreshViewer()
    },

    // --- 4. LOW-STORAGE LIVE VIDEO STREAMER ---
    buildStreamView() {
      const s = this.state.streamWidgets
      s.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x000000 }))

      this.state.streamImg = createWidget(widget.IMG, {
        x: 0, y: 48, w: W, h: 332, auto_scale: true, src: ''
      })
      s.push(this.state.streamImg)

      this.state.streamStatus = createWidget(widget.TEXT, {
        x: 16, y: 12, w: W - 32, h: 28,
        text_size: 16, color: 0x9ac5f5, align_h: align.CENTER_H,
        text: 'Ready to stream'
      })
      s.push(this.state.streamStatus)

      s.push(createWidget(widget.FILL_RECT, { x: 0, y: 386, w: W, h: 64, color: 0x101824 }))
      s.push(createWidget(widget.BUTTON, {
        x: 16, y: 394, w: 110, h: 48, radius: 12,
        normal_color: 0x1e2c3e, press_color: 0x334a69,
        text: 'BACK', text_size: 18, color: 0xffffff,
        click_func: () => this.showView('albums')
      }))

      this.state.streamPlayBtn = createWidget(widget.BUTTON, {
        x: 140, y: 394, w: 234, h: 48, radius: 12,
        normal_color: 0x2e7d32, press_color: 0x43a047,
        text: '❚❚ PAUSE', text_size: 18, color: 0xffffff,
        click_func: () => {
          this.state.streamPlaying = !this.state.streamPlaying
          this.state.streamPlayBtn.setProperty(prop.TEXT, this.state.streamPlaying ? '❚❚ PAUSE' : '▶ PLAY')
          if (this.state.streamPlaying && !this.state.streamBusy) {
            this.requestNextFrame()
          }
        }
      })
      s.push(this.state.streamPlayBtn)
    },

    openStreamFromWatch() {
      this.request({ type: 'GET_STREAM_INFO' })
        .then((res) => {
          if (res && res.url) {
            this.state.streamUrl = res.url
            this.state.streamRes = res.res || 160
            this.startStream()
          } else {
            this.showView('stream')
            this.state.streamStatus.setProperty(prop.TEXT, 'Set Stream URL in Zepp App Settings')
            this.state.streamPlayBtn.setProperty(prop.TEXT, '▶ PLAY')
          }
        })
        .catch(() => {
          this.showView('stream')
          this.state.streamStatus.setProperty(prop.TEXT, 'Connect Zepp App on phone')
        })
    },

    startStream() {
      this.state.streamPlaying = true
      this.state.streamFrame = 0
      this.state.streamBusy = false
      this.showView('stream')
      this.state.streamPlayBtn.setProperty(prop.TEXT, '❚❚ PAUSE')
      this.state.streamStatus.setProperty(prop.TEXT, 'Starting stream (' + this.state.streamRes + 'px)...')
      this.requestNextFrame()
    },

    requestNextFrame() {
      if (!this.state.streamPlaying || this.state.streamBusy || !this.state.streamUrl) return
      this.state.streamBusy = true
      this.request({
        type: 'NEXT_FRAME',
        url: this.state.streamUrl,
        frame: this.state.streamFrame
      }).catch(() => {
        this.state.streamBusy = false
      })
    },

    onDestroy() {
      this.state.streamPlaying = false
    }
  })
)
