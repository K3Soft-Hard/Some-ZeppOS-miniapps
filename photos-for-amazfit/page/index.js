import * as hmUI from '@zos/ui'
import { readFileSync, writeFileSync, rmSync } from '@zos/fs'
import { onGesture, offGesture, GESTURE_RIGHT, GESTURE_LEFT } from '@zos/interaction'
import { BasePage } from '@zeppos/zml/base-page'

const { createWidget, widget, event, setStatusBarVisible, prop, align } = hmUI

const W = 390
const H = 450
const PER_PAGE = 4
const INDEX_FILE = 'photos_index.json'
const ALBUMS = ['All', 'Favorites', 'Family', 'Trips']
const ZOOM_LEVELS = [1, 1.6, 2.4]

function loadPhotoIndex() {
  try {
    const raw = readFileSync({ path: INDEX_FILE, options: { encoding: 'utf8' } })
    if (raw) {
      const arr = JSON.parse(raw)
      if (Array.isArray(arr)) return arr
    }
  } catch (e) {}
  return []
}

function savePhotoIndex(arr) {
  try {
    writeFileSync({ path: INDEX_FILE, data: JSON.stringify(arr), options: { encoding: 'utf8' } })
  } catch (e) {}
}

Page(
  BasePage({
    state: {
      view: 'grid', // 'grid' | 'viewer'
      photos: [],
      albumIdx: 0,
      gridPage: 0,
      viewIdx: 0,
      zoomIdx: 0,
      panX: 0,
      panY: 0,
      hudVisible: true,
      confirmDelete: false,

      dragActive: false,
      dragMoved: false,
      dragStartX: 0,
      dragStartY: 0,
      dragLastX: 0,
      dragLastY: 0,
      gestureCb: null,

      gridWidgets: [],
      viewerWidgets: [],
      viewerHudWidgets: [],
      confirmWidgets: [],

      headerCount: null,
      albumBtn: null,
      statusBanner: null,
      emptyCanvas: null,
      emptyText: null,
      syncBtn: null,
      tiles: [],
      pageText: null,

      viewImg: null,
      viewCounter: null,
      viewFavBtn: null,
      viewZoomBtn: null,
      viewAlbumText: null
    },

    onInit() {
      this.state.photos = loadPhotoIndex()
      this.state.gestureCb = (evt) => {
        if (this.state.view === 'viewer' && (evt === GESTURE_RIGHT || evt === GESTURE_LEFT)) {
          return true
        }
        return false
      }
      onGesture({ callback: this.state.gestureCb })
    },

    getFilteredPhotos() {
      const alb = ALBUMS[this.state.albumIdx]
      if (alb === 'All') return this.state.photos
      if (alb === 'Favorites') return this.state.photos.filter(p => p.fav)
      return this.state.photos.filter(p => p.album === alb)
    },

    onReceivedFile(fileObj) {
      if (!fileObj) return
      const finish = () => {
        const p = fileObj.params || {}
        const item = {
          id: p.id || ('p_' + Date.now()),
          path: fileObj.filePath,
          title: p.title || 'Photo',
          album: p.album || 'All',
          fav: !!p.fav,
          ts: p.ts || Date.now()
        }
        this.state.photos = this.state.photos.filter(x => x.path !== item.path && x.id !== item.id)
        this.state.photos.unshift(item)
        if (this.state.photos.length > 36) {
          const removed = this.state.photos.pop()
          try { if (removed && removed.path) rmSync({ path: removed.path }) } catch (e) {}
        }
        savePhotoIndex(this.state.photos)
        this.setBanner('')
        if (this.state.view === 'grid') {
          this.state.gridPage = 0
          this.refreshGrid()
        }
      }

      if (fileObj.readyState === 'transferred') {
        finish()
        return
      }
      if (fileObj.on) {
        fileObj.on('progress', (ev) => {
          if (ev && ev.data && ev.data.fileSize > 0) {
            const pct = 65 + Math.round((ev.data.loadedSize / ev.data.fileSize) * 35)
            this.setBanner('Receiving photo... ' + pct + '%')
          }
        })
        fileObj.on('change', (ev) => {
          const st = ev && ev.data && ev.data.readyState
          if (st === 'transferred') finish()
          else if (st === 'error') this.setBanner('Transfer failed — try Sync')
        })
      }
    },

    onCall(data) {
      if (!data) return
      if (data.type === 'UPLOAD_PCT') {
        this.setBanner('Receiving ' + (data.title || 'photo') + '... ' + data.pct + '%')
      } else if (data.type === 'UPLOAD_ERR') {
        this.setBanner(data.msg || 'Upload error')
      }
    },

    setBanner(msg) {
      if (!this.state.statusBanner) return
      this.state.statusBanner.setProperty(prop.TEXT, msg)
      this.state.statusBanner.setProperty(prop.VISIBLE, !!msg && this.state.view === 'grid')
    },

    build() {
      setStatusBarVisible(false)
      this.buildGridView()
      this.buildViewer()
      this.buildDeleteConfirm()
      this.showView('grid')
    },

    setVisible(arr, vis) {
      for (let i = 0; i < arr.length; i++) {
        arr[i].setProperty(prop.VISIBLE, vis)
      }
    },

    showView(v) {
      this.state.view = v
      this.state.confirmDelete = false
      this.setVisible(this.state.gridWidgets, v === 'grid')
      this.setVisible(this.state.viewerWidgets, v === 'viewer')
      this.setVisible(this.state.viewerHudWidgets, v === 'viewer' && this.state.hudVisible)
      this.setVisible(this.state.confirmWidgets, false)

      if (v === 'grid') {
        this.refreshGrid()
      } else {
        this.renderViewerPhoto()
      }
    },

    // --- 1. CLEAN PHOTO GRID ---
    buildGridView() {
      const g = this.state.gridWidgets
      g.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x090b0f }))

      g.push(createWidget(widget.TEXT, {
        x: 18, y: 12, w: 150, h: 32,
        text_size: 26, color: 0xffffff, text: 'Photos'
      }))

      this.state.headerCount = createWidget(widget.TEXT, {
        x: 18, y: 44, w: 160, h: 20,
        text_size: 14, color: 0x7d8a99, text: '0 items'
      })
      g.push(this.state.headerCount)

      this.state.albumBtn = createWidget(widget.BUTTON, {
        x: 242, y: 14, w: 132, h: 38, radius: 19,
        normal_color: 0x1b2330, press_color: 0x2c394d,
        text: 'All ▾', text_size: 16, color: 0xdce8f7,
        click_func: () => {
          this.state.albumIdx = (this.state.albumIdx + 1) % ALBUMS.length
          this.state.gridPage = 0
          this.state.albumBtn.setProperty(prop.TEXT, ALBUMS[this.state.albumIdx] + ' ▾')
          this.refreshGrid()
        }
      })
      g.push(this.state.albumBtn)

      // 2x2 photo tiles
      for (let i = 0; i < PER_PAGE; i++) {
        const col = i % 2
        const row = Math.floor(i / 2)
        const tx = 14 + col * 186
        const ty = 72 + row * 160
        const tw = 176
        const th = 148

        const frame = createWidget(widget.FILL_RECT, {
          x: tx, y: ty, w: tw, h: th, radius: 16, color: 0x151b24
        })
        const img = createWidget(widget.IMG, {
          x: tx + 2, y: ty + 2, w: tw - 4, h: th - 4, auto_scale: true, src: ''
        })
        const tapArea = createWidget(widget.FILL_RECT, {
          x: tx, y: ty, w: tw, h: th, color: 0x000000, alpha: 0
        })
        tapArea.addEventListener(event.CLICK_UP, () => {
          const list = this.getFilteredPhotos()
          const idx = this.state.gridPage * PER_PAGE + i
          if (list[idx]) {
            this.state.viewIdx = idx
            this.state.zoomIdx = 0
            this.state.panX = 0
            this.state.panY = 0
            this.state.hudVisible = true
            this.showView('viewer')
          }
        })
        const favDot = createWidget(widget.TEXT, {
          x: tx + tw - 28, y: ty + 6, w: 22, h: 22,
          text_size: 16, color: 0xff5252, text: '♥'
        })
        g.push(frame, img, tapArea, favDot)
        this.state.tiles.push({ frame, img, tapArea, favDot })
      }

      // Clean empty-state graphic (drawn camera/mountain icon — no initials!)
      this.state.emptyCanvas = createWidget(widget.CANVAS, {
        x: 135, y: 118, w: 120, h: 90
      })
      const ec = this.state.emptyCanvas
      ec.setPaint({ color: 0x5c728a, line_width: 3 })
      ec.strokeRect({ x1: 14, y1: 12, x2: 106, y2: 78, color: 0x5c728a })
      ec.strokeCircle({ center_x: 78, center_y: 32, radius: 8, color: 0x5c728a })
      ec.drawLine({ x1: 18, y1: 74, x2: 46, y2: 44, color: 0x5c728a })
      ec.drawLine({ x1: 46, y1: 44, x2: 68, y2: 64, color: 0x5c728a })
      ec.drawLine({ x1: 68, y1: 64, x2: 84, y2: 50, color: 0x5c728a })
      ec.drawLine({ x1: 84, y1: 50, x2: 102, y2: 74, color: 0x5c728a })
      g.push(this.state.emptyCanvas)

      this.state.emptyText = createWidget(widget.TEXT, {
        x: 28, y: 216, w: W - 56, h: 66,
        text_size: 17, color: 0x8a99ab, align_h: align.CENTER_H, text_style: 1,
        text: 'No photos yet\nUpload in Zepp App Settings'
      })
      g.push(this.state.emptyText)

      this.state.syncBtn = createWidget(widget.BUTTON, {
        x: 110, y: 296, w: 170, h: 48, radius: 24,
        normal_color: 0x1e88ff, press_color: 0x4ca3ff,
        text: 'Sync Photo', text_size: 18, color: 0xffffff,
        click_func: () => this.syncPending()
      })
      g.push(this.state.syncBtn)

      // Bottom page controls
      g.push(createWidget(widget.BUTTON, {
        x: 18, y: 394, w: 88, h: 44, radius: 12,
        normal_color: 0x181f29, press_color: 0x2b3647,
        text: '◄', text_size: 19, color: 0xffffff,
        click_func: () => {
          if (this.state.gridPage > 0) {
            this.state.gridPage--
            this.refreshGrid()
          }
        }
      }))

      this.state.pageText = createWidget(widget.TEXT, {
        x: 118, y: 400, w: 154, h: 32,
        text_size: 16, color: 0x8a99ab, align_h: align.CENTER_H, align_v: align.CENTER_V,
        text: '1 / 1'
      })
      g.push(this.state.pageText)

      g.push(createWidget(widget.BUTTON, {
        x: 284, y: 394, w: 88, h: 44, radius: 12,
        normal_color: 0x181f29, press_color: 0x2b3647,
        text: '►', text_size: 19, color: 0xffffff,
        click_func: () => {
          const maxP = Math.max(0, Math.ceil(this.getFilteredPhotos().length / PER_PAGE) - 1)
          if (this.state.gridPage < maxP) {
            this.state.gridPage++
            this.refreshGrid()
          }
        }
      }))

      this.state.statusBanner = createWidget(widget.TEXT, {
        x: 20, y: 356, w: W - 40, h: 28,
        text_size: 15, color: 0x79c0ff, align_h: align.CENTER_H,
        text: ''
      })
      this.state.statusBanner.setProperty(prop.VISIBLE, false)
      g.push(this.state.statusBanner)
    },

    refreshGrid() {
      const list = this.getFilteredPhotos()
      const totalPages = Math.max(1, Math.ceil(list.length / PER_PAGE))
      if (this.state.gridPage >= totalPages) this.state.gridPage = totalPages - 1

      this.state.headerCount.setProperty(
        prop.TEXT,
        list.length + (list.length === 1 ? ' photo' : ' photos')
      )
      this.state.pageText.setProperty(prop.TEXT, (this.state.gridPage + 1) + ' / ' + totalPages)

      const isEmpty = list.length === 0
      this.state.emptyCanvas.setProperty(prop.VISIBLE, isEmpty)
      this.state.emptyText.setProperty(prop.VISIBLE, isEmpty)
      this.state.syncBtn.setProperty(prop.VISIBLE, isEmpty)

      for (let i = 0; i < PER_PAGE; i++) {
        const item = list[this.state.gridPage * PER_PAGE + i]
        const tile = this.state.tiles[i]
        const vis = !!item
        tile.frame.setProperty(prop.VISIBLE, vis)
        tile.img.setProperty(prop.VISIBLE, vis)
        tile.tapArea.setProperty(prop.VISIBLE, vis)
        tile.favDot.setProperty(prop.VISIBLE, vis && !!item.fav)
        if (item) {
          tile.img.setProperty(prop.MORE, { src: item.path, auto_scale: true })
        }
      }
    },

    syncPending() {
      this.setBanner('Checking phone...')
      this.request({ type: 'SYNC_PENDING' })
        .then((res) => {
          if (res && res.hasPending) {
            this.setBanner('Receiving ' + (res.title || 'photo') + '...')
          } else {
            this.setBanner('Pick a photo in Zepp App Settings')
          }
        })
        .catch(() => this.setBanner('Keep Zepp App open'))
    },

    // --- 2. FULL-SCREEN PHOTO VIEWER WITH ZOOM, PAN & SWIPE ---
    buildViewer() {
      const v = this.state.viewerWidgets
      const h = this.state.viewerHudWidgets

      v.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x000000 }))

      this.state.viewImg = createWidget(widget.IMG, {
        x: 0, y: 30, w: W, h: 390, auto_scale: true, src: ''
      })
      v.push(this.state.viewImg)

      // Full-screen touch layer for swipe next/prev, drag-to-pan when zoomed, and tap-to-toggle HUD
      const touch = createWidget(widget.FILL_RECT, {
        x: 0, y: 54, w: W, h: H - 118, color: 0x000000, alpha: 0
      })
      v.push(touch)

      touch.addEventListener(event.CLICK_DOWN, (info) => {
        if (this.state.confirmDelete || this.state.view !== 'viewer') return
        this.state.dragActive = true
        this.state.dragMoved = false
        this.state.dragStartX = info.x
        this.state.dragStartY = info.y
        this.state.dragLastX = info.x
        this.state.dragLastY = info.y
      })

      touch.addEventListener(event.MOVE, (info) => {
        if (!this.state.dragActive || this.state.confirmDelete) return
        const dx = info.x - this.state.dragLastX
        const dy = info.y - this.state.dragLastY
        this.state.dragLastX = info.x
        this.state.dragLastY = info.y
        if (Math.abs(info.x - this.state.dragStartX) > 12 || Math.abs(info.y - this.state.dragStartY) > 12) {
          this.state.dragMoved = true
        }
        if (this.state.zoomIdx > 0) {
          const z = ZOOM_LEVELS[this.state.zoomIdx]
          const maxPanX = Math.round((W * (z - 1)) * 0.5)
          const maxPanY = Math.round((390 * (z - 1)) * 0.5)
          this.state.panX = Math.max(-maxPanX, Math.min(maxPanX, this.state.panX + dx))
          this.state.panY = Math.max(-maxPanY, Math.min(maxPanY, this.state.panY + dy))
          this.applyZoomLayout()
        }
      })

      touch.addEventListener(event.CLICK_UP, (info) => {
        if (!this.state.dragActive) return
        this.state.dragActive = false
        if (!this.state.dragMoved) {
          this.state.hudVisible = !this.state.hudVisible
          this.setVisible(this.state.viewerHudWidgets, this.state.hudVisible)
          return
        }
        if (this.state.zoomIdx === 0) {
          const totalDx = info.x - this.state.dragStartX
          if (totalDx < -50) this.stepPhoto(1)
          else if (totalDx > 50) this.stepPhoto(-1)
        }
      })

      // Top translucent-style bar
      h.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: 52, color: 0x10141c }))
      h.push(createWidget(widget.BUTTON, {
        x: 10, y: 8, w: 86, h: 36, radius: 18,
        normal_color: 0x202938, press_color: 0x354359,
        text: '‹ Back', text_size: 16, color: 0xffffff,
        click_func: () => this.showView('grid')
      }))
      this.state.viewCounter = createWidget(widget.TEXT, {
        x: 110, y: 10, w: 170, h: 32,
        text_size: 17, color: 0xd8e2ee, align_h: align.CENTER_H, align_v: align.CENTER_V,
        text: '1 / 1'
      })
      h.push(this.state.viewCounter)

      this.state.viewFavBtn = createWidget(widget.BUTTON, {
        x: 328, y: 8, w: 50, h: 36, radius: 18,
        normal_color: 0x202938, press_color: 0x354359,
        text: '♡', text_size: 20, color: 0xffffff,
        click_func: () => this.toggleFavorite()
      })
      h.push(this.state.viewFavBtn)

      // Bottom action bar: Zoom, Album tag, Delete
      h.push(createWidget(widget.FILL_RECT, { x: 0, y: 386, w: W, h: 64, color: 0x10141c }))

      this.state.viewZoomBtn = createWidget(widget.BUTTON, {
        x: 14, y: 394, w: 108, h: 46, radius: 12,
        normal_color: 0x1e88ff, press_color: 0x4ca3ff,
        text: 'Zoom 1x', text_size: 16, color: 0xffffff,
        click_func: () => {
          this.state.zoomIdx = (this.state.zoomIdx + 1) % ZOOM_LEVELS.length
          this.state.panX = 0
          this.state.panY = 0
          this.applyZoomLayout()
        }
      })
      h.push(this.state.viewZoomBtn)

      this.state.viewAlbumText = createWidget(widget.TEXT, {
        x: 130, y: 402, w: 130, h: 30,
        text_size: 15, color: 0x8fa1b5, align_h: align.CENTER_H, align_v: align.CENTER_V,
        text: 'All'
      })
      h.push(this.state.viewAlbumText)

      h.push(createWidget(widget.BUTTON, {
        x: 268, y: 394, w: 108, h: 46, radius: 12,
        normal_color: 0xb71c1c, press_color: 0xe53935,
        text: 'Delete', text_size: 16, color: 0xffffff,
        click_func: () => this.openDeleteConfirm()
      }))
    },

    applyZoomLayout() {
      const list = this.getFilteredPhotos()
      const item = list[this.state.viewIdx]
      if (!item || !this.state.viewImg) return
      const z = ZOOM_LEVELS[this.state.zoomIdx]
      const zw = Math.round(W * z)
      const zh = Math.round(390 * z)
      const zx = Math.round((W - zw) * 0.5 + this.state.panX)
      const zy = Math.round((H - zh) * 0.5 + this.state.panY)
      this.state.viewImg.setProperty(prop.MORE, {
        src: item.path,
        x: zx,
        y: zy,
        w: zw,
        h: zh,
        auto_scale: true
      })
      this.state.viewZoomBtn.setProperty(prop.TEXT, 'Zoom ' + z + 'x')
    },

    renderViewerPhoto() {
      const list = this.getFilteredPhotos()
      if (!list.length) {
        this.showView('grid')
        return
      }
      if (this.state.viewIdx >= list.length) this.state.viewIdx = list.length - 1
      if (this.state.viewIdx < 0) this.state.viewIdx = 0
      const item = list[this.state.viewIdx]

      this.applyZoomLayout()
      this.state.viewCounter.setProperty(prop.TEXT, (this.state.viewIdx + 1) + ' / ' + list.length)
      this.state.viewFavBtn.setProperty(prop.TEXT, item.fav ? '♥' : '♡')
      this.state.viewFavBtn.setProperty(prop.COLOR, item.fav ? 0xff5252 : 0xffffff)
      this.state.viewAlbumText.setProperty(prop.TEXT, item.album || 'All')
    },

    stepPhoto(dir) {
      const list = this.getFilteredPhotos()
      if (list.length < 2) return
      this.state.viewIdx = (this.state.viewIdx + dir + list.length) % list.length
      this.state.zoomIdx = 0
      this.state.panX = 0
      this.state.panY = 0
      this.renderViewerPhoto()
    },

    toggleFavorite() {
      const list = this.getFilteredPhotos()
      const item = list[this.state.viewIdx]
      if (!item) return
      item.fav = !item.fav
      savePhotoIndex(this.state.photos)
      this.renderViewerPhoto()
    },

    // --- 3. DELETE CONFIRMATION MODAL ---
    buildDeleteConfirm() {
      const c = this.state.confirmWidgets
      c.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x090b0f }))
      c.push(createWidget(widget.FILL_RECT, {
        x: 24, y: 120, w: W - 48, h: 210, radius: 22, color: 0x161c26
      }))
      c.push(createWidget(widget.TEXT, {
        x: 36, y: 146, w: W - 72, h: 36,
        text_size: 22, color: 0xffffff, align_h: align.CENTER_H,
        text: 'Delete this photo?'
      }))
      c.push(createWidget(widget.TEXT, {
        x: 36, y: 186, w: W - 72, h: 40,
        text_size: 16, color: 0x8fa1b5, align_h: align.CENTER_H,
        text: 'It will be removed from watch.'
      }))
      c.push(createWidget(widget.BUTTON, {
        x: 40, y: 248, w: 144, h: 56, radius: 14,
        normal_color: 0x2b3647, press_color: 0x3e4d63,
        text: 'Cancel', text_size: 18, color: 0xffffff,
        click_func: () => {
          this.state.confirmDelete = false
          this.setVisible(this.state.confirmWidgets, false)
        }
      }))
      c.push(createWidget(widget.BUTTON, {
        x: 206, y: 248, w: 144, h: 56, radius: 14,
        normal_color: 0xc62828, press_color: 0xe53935,
        text: 'Delete', text_size: 18, color: 0xffffff,
        click_func: () => this.confirmDeleteNow()
      }))
    },

    openDeleteConfirm() {
      this.state.confirmDelete = true
      this.setVisible(this.state.confirmWidgets, true)
    },

    confirmDeleteNow() {
      const list = this.getFilteredPhotos()
      const item = list[this.state.viewIdx]
      if (item) {
        try { if (item.path) rmSync({ path: item.path }) } catch (e) {}
        this.state.photos = this.state.photos.filter(p => p.id !== item.id)
        savePhotoIndex(this.state.photos)
      }
      this.state.confirmDelete = false
      this.setVisible(this.state.confirmWidgets, false)
      const nextList = this.getFilteredPhotos()
      if (!nextList.length) {
        this.showView('grid')
      } else {
        if (this.state.viewIdx >= nextList.length) this.state.viewIdx = nextList.length - 1
        this.state.zoomIdx = 0
        this.state.panX = 0
        this.state.panY = 0
        this.renderViewerPhoto()
      }
    },

    onDestroy() {
      if (this.state.gestureCb) offGesture({ callback: this.state.gestureCb })
    }
  })
)
