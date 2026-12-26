import * as hmUI from '@zos/ui'
import { readFileSync, writeFileSync } from '@zos/fs'
import { BasePage } from '@zeppos/zml/base-page'

const { createWidget, widget, event, setStatusBarVisible, prop, align } = hmUI

const W = 390
const H = 450
const CHUNK_LEN = 380
const HIST_FILE = 'aon_history.json'

const DEFAULT_BOOKMARKS = [
  { name: 'wikiHow', url: 'https://www.wikihow.com' },
  { name: 'Wikipedia', url: 'https://en.m.wikipedia.org/wiki/Main_Page' },
  { name: 'DuckDuckGo', url: 'https://duckduckgo.com/' },
  { name: 'Hacker News', url: 'https://news.ycombinator.com/' },
  { name: 'NPR Text', url: 'https://text.npr.org/' },
  { name: 'Example.com', url: 'https://example.com' }
]

function readHistoryFile() {
  try {
    const raw = readFileSync({ path: HIST_FILE, options: { encoding: 'utf8' } })
    if (raw) {
      const arr = JSON.parse(raw)
      if (Array.isArray(arr)) return arr
    }
  } catch (e) {}
  return []
}

function writeHistoryFile(arr) {
  try {
    writeFileSync({ path: HIST_FILE, data: JSON.stringify(arr), options: { encoding: 'utf8' } })
  } catch (e) {}
}

function shortHost(url) {
  return String(url || '')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .slice(0, 22)
}

Page(
  BasePage({
    state: {
      view: 'home',       // 'home' | 'browser' | 'bookmarks' | 'history' | 'links'
      displayMode: 'img', // 'img' | 'reader'
      menuOpen: false,
      searchQuery: 'wikihow.com',
      currentUrl: '',
      title: 'Amazfit On Net',
      textChunks: [],
      chunkIdx: 0,
      links: [],
      history: [],
      bookmarks: [],
      imgPath: '',
      imgScrollY: 0,
      imgCropH: 900,
      loadingMore: false,
      dragActive: false,
      dragStartY: 0,
      dragLastY: 0,
      dragTotalDy: 0,

      homeWidgets: [],
      browserWidgets: [],
      menuWidgets: [],
      listWidgets: [],

      searchLabel: null,
      recentBtns: [],
      navPillBtn: null,
      imgWidget: null,
      imgStatusText: null,
      readerText: null,
      menuToggleBtn: null,
      menuLinksBtn: null,
      listTitle: null,
      listBtns: []
    },

    onInit() {
      this.loadSavedLists()
    },

    onReceivedFile(fileObj) {
      if (!fileObj) return
      const finish = () => {
        const p = fileObj.params || {}
        if (p.cropH) this.state.imgCropH = p.cropH
        const wasLoadingMore = this.state.loadingMore
        this.state.imgPath = fileObj.filePath
        if (!wasLoadingMore) {
          this.state.imgScrollY = 0
        } else {
          const scaledH = Math.round(this.state.imgCropH * (390 / 640))
          const maxScroll = Math.max(120, scaledH - H)
          this.state.imgScrollY = Math.min(maxScroll, this.state.imgScrollY + 120)
        }
        this.state.loadingMore = false
        this.applyImageView()
      }
      if (fileObj.readyState === 'transferred') {
        finish()
        return
      }
      if (fileObj.on) {
        fileObj.on('progress', (ev) => {
          if (ev && ev.data && ev.data.fileSize > 0) {
            const p = 65 + Math.round((ev.data.loadedSize / ev.data.fileSize) * 35)
            if (!this.state.imgPath && this.state.imgStatusText) {
              this.state.imgStatusText.setProperty(prop.TEXT, 'Loading... ' + p + '%')
            } else if (this.state.loadingMore && this.state.navPillBtn) {
              this.state.navPillBtn.setProperty(prop.TEXT, 'More... ' + p + '%')
            }
          }
        })
        fileObj.on('change', (ev) => {
          const st = ev && ev.data && ev.data.readyState
          if (st === 'transferred') {
            finish()
          } else if (st === 'error') {
            this.state.loadingMore = false
            if (!this.state.imgPath && this.state.imgStatusText) {
              this.state.imgStatusText.setProperty(prop.TEXT, 'Transfer failed\nTap URL -> Reader Mode')
            } else if (this.state.currentUrl && this.state.navPillBtn) {
              this.state.navPillBtn.setProperty(prop.TEXT, shortHost(this.state.currentUrl))
            }
          }
        })
      }
    },

    loadSavedLists() {
      this.state.history = readHistoryFile()
      this.state.bookmarks = DEFAULT_BOOKMARKS.slice()
    },

    addHistory(url, title) {
      const label = shortHost(url)
      this.state.history = this.state.history.filter(item => item.url !== url)
      this.state.history.unshift({ name: label, title: title || label, url })
      if (this.state.history.length > 12) this.state.history.length = 12
      writeHistoryFile(this.state.history)
      this.refreshRecentChips()
    },

    build() {
      setStatusBarVisible(false)
      this.buildHome()
      this.buildBrowser()
      this.buildUrlMenu()
      this.buildListView()
      this.showView('home')
    },

    onCall(data) {
      if (!data) return
      if (data.type === 'OPEN_URL' && data.url) {
        this.navigate(data.url)
      } else if (data.type === 'IMG_PCT') {
        if (!this.state.imgPath && this.state.imgStatusText) {
          this.state.imgStatusText.setProperty(prop.TEXT, 'Loading... ' + data.pct + '%\n' + (data.msg || ''))
        } else if (this.state.loadingMore && this.state.navPillBtn) {
          this.state.navPillBtn.setProperty(prop.TEXT, 'More... ' + data.pct + '%')
        }
      } else if (data.type === 'IMG_ERR') {
        this.state.loadingMore = false
        if (!this.state.imgPath && this.state.imgStatusText) {
          this.state.imgStatusText.setProperty(prop.TEXT, data.msg || 'Failed — tap URL -> Reader')
        } else if (this.state.currentUrl && this.state.navPillBtn) {
          this.state.navPillBtn.setProperty(prop.TEXT, shortHost(this.state.currentUrl))
        }
      }
    },

    setVisible(arr, vis) {
      for (let i = 0; i < arr.length; i++) {
        arr[i].setProperty(prop.VISIBLE, vis)
      }
    },

    showView(v) {
      this.state.view = v
      this.state.menuOpen = false
      this.setVisible(this.state.homeWidgets, v === 'home')
      this.setVisible(this.state.browserWidgets, v === 'browser')
      this.setVisible(this.state.menuWidgets, false)
      this.setVisible(this.state.listWidgets, v === 'bookmarks' || v === 'history' || v === 'links')

      if (v === 'home') {
        this.refreshRecentChips()
      } else if (v === 'browser') {
        this.applyBrowserMode()
      } else {
        this.populateListView(v)
      }
    },

    // --- SCOUT-STYLE HOME ---
    buildHome() {
      const h = this.state.homeWidgets
      h.push(createWidget(widget.FILL_RECT, {
        x: 0, y: 0, w: W, h: H, color: 0x000000
      }))

      h.push(createWidget(widget.TEXT, {
        x: 20, y: 40, w: W - 40, h: 36,
        text_size: 28, color: 0xffffff, align_h: align.CENTER_H,
        text: 'Amazfit On Net'
      }))
      h.push(createWidget(widget.TEXT, {
        x: 20, y: 78, w: W - 40, h: 24,
        text_size: 16, color: 0x8ea4bd, align_h: align.CENTER_H,
        text: 'Explore the web'
      }))

      h.push(createWidget(widget.FILL_RECT, {
        x: 20, y: 126, w: 350, h: 64, radius: 32, color: 0x18212d
      }))

      this.state.searchLabel = createWidget(widget.BUTTON, {
        x: 30, y: 132, w: 274, h: 52, radius: 26,
        normal_color: 0x18212d, press_color: 0x243244,
        text: this.state.searchQuery,
        text_size: 20, color: 0xdce6f2,
        click_func: () => this.openKeyboard()
      })
      h.push(this.state.searchLabel)

      h.push(createWidget(widget.BUTTON, {
        x: 310, y: 132, w: 52, h: 52, radius: 26,
        normal_color: 0x1e88ff, press_color: 0x4ca3ff,
        text: '→', text_size: 26, color: 0xffffff,
        click_func: () => this.navigate(this.state.searchQuery)
      }))

      h.push(createWidget(widget.TEXT, {
        x: 24, y: 214, w: 200, h: 26,
        text_size: 17, color: 0x7ba7d9, text: 'Recent'
      }))
      h.push(createWidget(widget.BUTTON, {
        x: 320, y: 210, w: 48, h: 32, radius: 8,
        normal_color: 0x000000, press_color: 0x1a2433,
        text: '›', text_size: 24, color: 0x7ba7d9,
        click_func: () => this.showView('history')
      }))

      for (let i = 0; i < 2; i++) {
        const btn = createWidget(widget.BUTTON, {
          x: 20 + i * 178, y: 248, w: 170, h: 46, radius: 23,
          normal_color: 0x162233, press_color: 0x253954,
          text: i === 0 ? 'wikihow.com' : 'wikipedia.org',
          text_size: 16, color: 0xc2d8f0,
          click_func: () => {
            const item = this.getRecentList()[i]
            if (item) this.navigate(item.url)
          }
        })
        h.push(btn)
        this.state.recentBtns.push(btn)
      }

      const iconBar = createWidget(widget.CANVAS, {
        x: 20, y: 336, w: 350, h: 74
      })
      h.push(iconBar)

      iconBar.setPaint({ color: 0x9ac5f5, line_width: 2 })
      iconBar.strokePoly({
        color: 0x9ac5f5,
        data_array: [
          { x: 58, y: 18 }, { x: 63, y: 30 }, { x: 76, y: 31 },
          { x: 66, y: 39 }, { x: 69, y: 52 }, { x: 58, y: 45 },
          { x: 47, y: 52 }, { x: 50, y: 39 }, { x: 40, y: 31 },
          { x: 53, y: 30 }, { x: 58, y: 18 }
        ]
      })
      iconBar.strokeCircle({ center_x: 175, center_y: 36, radius: 16, color: 0x9ac5f5 })
      iconBar.drawLine({ x1: 175, y1: 36, x2: 175, y2: 26, color: 0x9ac5f5 })
      iconBar.drawLine({ x1: 175, y1: 36, x2: 183, y2: 41, color: 0x9ac5f5 })
      iconBar.strokeRect({ x1: 281, y1: 18, x2: 303, y2: 54, color: 0x9ac5f5 })
      iconBar.drawLine({ x1: 289, y1: 49, x2: 295, y2: 49, color: 0x9ac5f5 })

      iconBar.addEventListener(event.CLICK_UP, (info) => {
        const lx = info.x - 20
        if (lx < 116) this.showView('bookmarks')
        else if (lx < 234) this.showView('history')
        else this.pullPhoneUrl()
      })
    },

    getRecentList() {
      if (this.state.history.length >= 2) return this.state.history
      if (this.state.history.length === 1) return [this.state.history[0], this.state.bookmarks[0]]
      return [this.state.bookmarks[0], this.state.bookmarks[1]]
    },

    refreshRecentChips() {
      const rec = this.getRecentList()
      for (let i = 0; i < 2; i++) {
        if (rec[i]) {
          this.state.recentBtns[i].setProperty(prop.TEXT, shortHost(rec[i].url))
        }
      }
    },

    closeSysKeyboard() {
      try {
        if (typeof hmUI.deleteKeyboard === 'function') hmUI.deleteKeyboard()
      } catch (e) {}
    },

    openKeyboard() {
      try {
        if (typeof hmUI.createKeyboard === 'function' && hmUI.inputType) {
          hmUI.createKeyboard({
            inputType: hmUI.inputType.CHAR,
            text: this.state.searchQuery,
            onComplete: (kb, result) => {
              this.closeSysKeyboard()
              const raw = result && typeof result === 'object' ? result.data : result
              const val = String(raw || '').trim()
              if (val) {
                this.state.searchQuery = val
                this.state.searchLabel.setProperty(prop.TEXT, val.slice(0, 20))
                this.navigate(val)
              }
            },
            onCancel: () => {
              this.closeSysKeyboard()
            }
          })
          return
        }
      } catch (e) {}
      this.showView('bookmarks')
    },

    // --- FULL-SCREEN SCOUT BROWSER (Only URL pill on top, swipe to scroll, pull-down to refresh) ---
    buildBrowser() {
      const b = this.state.browserWidgets
      b.push(createWidget(widget.FILL_RECT, {
        x: 0, y: 0, w: W, h: H, color: 0x0b0e13
      }))

      // Full-screen webpage image (auto_scale stretches 200-320px capture to full 390px width!)
      this.state.imgWidget = createWidget(widget.IMG, {
        x: 0, y: 0, w: W, h: 740, auto_scale: true, src: ''
      })
      b.push(this.state.imgWidget)

      this.state.imgStatusText = createWidget(widget.TEXT, {
        x: 20, y: 185, w: W - 40, h: 80,
        text_size: 20, color: 0x9ac5f5, align_h: align.CENTER_H, text_style: 1,
        text: 'Loading... 0%'
      })
      b.push(this.state.imgStatusText)

      this.state.readerText = createWidget(widget.TEXT, {
        x: 16, y: 54, w: W - 32, h: H - 64,
        text_size: 19, color: 0xebf0f5, text_style: 1,
        text: ''
      })
      b.push(this.state.readerText)

      // Transparent touch layer for swipe-scrolling & pull-to-refresh
      const touchLayer = createWidget(widget.FILL_RECT, {
        x: 0, y: 52, w: W, h: H - 52, color: 0x000000, alpha: 0
      })
      b.push(touchLayer)

      touchLayer.addEventListener(event.CLICK_DOWN, (info) => {
        if (this.state.menuOpen || this.state.view !== 'browser') return
        this.state.dragActive = true
        this.state.dragStartY = info.y
        this.state.dragLastY = info.y
        this.state.dragTotalDy = 0
      })

      touchLayer.addEventListener(event.MOVE, (info) => {
        if (!this.state.dragActive || this.state.menuOpen) return
        const dy = info.y - this.state.dragLastY
        this.state.dragLastY = info.y
        this.state.dragTotalDy += dy

        if (this.state.displayMode === 'img' && this.state.imgPath) {
          const scaledH = Math.round(this.state.imgCropH * (390 / 640))
          const maxScroll = Math.max(120, scaledH - H)
          this.state.imgScrollY = Math.max(0, Math.min(maxScroll, this.state.imgScrollY - dy))
          this.state.imgWidget.setProperty(prop.MORE, { y: -Math.round(this.state.imgScrollY) })
        }
      })

      touchLayer.addEventListener(event.CLICK_UP, () => {
        if (!this.state.dragActive) return
        this.state.dragActive = false

        // Pull-down at top refreshes page from phone
        if (this.state.dragTotalDy > 80 && this.state.imgScrollY <= 5) {
          if (this.state.currentUrl) this.navigate(this.state.currentUrl)
          return
        }

        // Scroll past bottom in Image Mode -> fetch taller section from phone!
        if (this.state.displayMode === 'img' && this.state.imgPath && !this.state.loadingMore) {
          const scaledH = Math.round(this.state.imgCropH * (390 / 640))
          const maxScroll = Math.max(120, scaledH - H)
          if (this.state.dragTotalDy < -35 && this.state.imgScrollY >= maxScroll - 80 && this.state.imgCropH < 3800) {
            this.loadMoreImage()
            return
          }
        }

        // In Reader mode, swipe up/down flips chunks
        if (this.state.displayMode === 'reader') {
          if (this.state.dragTotalDy < -45) this.stepReader(1)
          else if (this.state.dragTotalDy > 45) this.stepReader(-1)
        }
      })

      // ONLY the floating URL pill on top (tapping opens all options!)
      this.state.navPillBtn = createWidget(widget.BUTTON, {
        x: 55, y: 8, w: 280, h: 36, radius: 18,
        normal_color: 0x161c24, press_color: 0x293545,
        text: 'wikihow.com', text_size: 16, color: 0xffffff,
        click_func: () => this.openUrlMenu()
      })
      b.push(this.state.navPillBtn)
    },

    // --- URL PILL OPTIONS OVERLAY ---
    buildUrlMenu() {
      const m = this.state.menuWidgets
      m.push(createWidget(widget.FILL_RECT, {
        x: 0, y: 0, w: W, h: H, color: 0x0d121a
      }))
      m.push(createWidget(widget.TEXT, {
        x: 20, y: 18, w: W - 40, h: 34,
        text_size: 22, color: 0xffffff, align_h: align.CENTER_H,
        text: 'Page Options'
      }))

      this.state.menuToggleBtn = createWidget(widget.BUTTON, {
        x: 28, y: 74, w: W - 56, h: 56, radius: 14,
        normal_color: 0x1e88ff, press_color: 0x4ca3ff,
        text: 'Switch to Reader Mode', text_size: 19, color: 0xffffff,
        click_func: () => {
          this.state.displayMode = this.state.displayMode === 'img' ? 'reader' : 'img'
          this.closeUrlMenu()
          this.applyBrowserMode()
        }
      })
      m.push(this.state.menuToggleBtn)

      this.state.menuLinksBtn = createWidget(widget.BUTTON, {
        x: 28, y: 144, w: W - 56, h: 56, radius: 14,
        normal_color: 0x1b2636, press_color: 0x2c3d57,
        text: 'Page Links (0)', text_size: 19, color: 0xffffff,
        click_func: () => {
          this.state.menuOpen = false
          this.showView('links')
        }
      })
      m.push(this.state.menuLinksBtn)

      m.push(createWidget(widget.BUTTON, {
        x: 28, y: 214, w: W - 56, h: 56, radius: 14,
        normal_color: 0x1b2636, press_color: 0x2c3d57,
        text: 'Refresh Page', text_size: 19, color: 0xffffff,
        click_func: () => {
          this.closeUrlMenu()
          if (this.state.currentUrl) this.navigate(this.state.currentUrl)
        }
      }))

      m.push(createWidget(widget.BUTTON, {
        x: 28, y: 284, w: W - 56, h: 56, radius: 14,
        normal_color: 0x1b2636, press_color: 0x2c3d57,
        text: 'Go Home', text_size: 19, color: 0xffffff,
        click_func: () => this.showView('home')
      }))

      m.push(createWidget(widget.BUTTON, {
        x: 28, y: 364, w: W - 56, h: 52, radius: 14,
        normal_color: 0x2d3542, press_color: 0x455163,
        text: 'Close', text_size: 18, color: 0xffffff,
        click_func: () => this.closeUrlMenu()
      }))
    },

    openUrlMenu() {
      this.state.menuOpen = true
      this.state.menuToggleBtn.setProperty(
        prop.TEXT,
        this.state.displayMode === 'img' ? 'Switch to Reader Mode' : 'Switch to Web Image'
      )
      this.state.menuLinksBtn.setProperty(
        prop.TEXT,
        'Page Links (' + Math.min(this.state.links.length, 6) + ')'
      )
      this.setVisible(this.state.menuWidgets, true)
    },

    closeUrlMenu() {
      this.state.menuOpen = false
      this.setVisible(this.state.menuWidgets, false)
    },

    loadMoreImage() {
      if (!this.state.currentUrl || this.state.loadingMore) return
      this.state.loadingMore = true
      const nextCrop = Math.min(3800, this.state.imgCropH + 800)
      this.state.navPillBtn.setProperty(prop.TEXT, 'More... 0%')
      this.request({
        type: 'LOAD_MORE_IMG',
        url: this.state.currentUrl,
        cropH: nextCrop
      }).catch(() => {
        this.state.loadingMore = false
        if (this.state.currentUrl && this.state.navPillBtn) {
          this.state.navPillBtn.setProperty(prop.TEXT, shortHost(this.state.currentUrl))
        }
      })
    },

    applyImageView() {
      if (this.state.imgPath && this.state.imgWidget) {
        const scaledH = Math.round(this.state.imgCropH * (390 / 640))
        this.state.imgWidget.setProperty(prop.MORE, {
          src: this.state.imgPath,
          w: W,
          h: scaledH,
          auto_scale: true,
          y: -Math.round(this.state.imgScrollY)
        })
        if (this.state.currentUrl) {
          this.state.navPillBtn.setProperty(prop.TEXT, shortHost(this.state.currentUrl))
        }
      }
      if (this.state.view === 'browser') this.applyBrowserMode()
    },

    applyBrowserMode() {
      const s = this.state
      const isImg = s.displayMode === 'img'
      s.readerText.setProperty(prop.VISIBLE, !isImg)
      s.imgWidget.setProperty(prop.VISIBLE, isImg && !!s.imgPath)
      s.imgStatusText.setProperty(prop.VISIBLE, isImg && !s.imgPath)
    },

    stepReader(dir) {
      const next = this.state.chunkIdx + dir
      if (next >= 0 && next < this.state.textChunks.length) {
        this.state.chunkIdx = next
        this.state.readerText.setProperty(prop.TEXT, this.state.textChunks[next] || '')
      }
    },

    buildListView() {
      const l = this.state.listWidgets
      l.push(createWidget(widget.FILL_RECT, {
        x: 0, y: 0, w: W, h: H, color: 0x000000
      }))
      this.state.listTitle = createWidget(widget.TEXT, {
        x: 16, y: 12, w: 240, h: 36,
        text_size: 22, color: 0xffffff, text: 'BOOKMARKS'
      })
      l.push(this.state.listTitle)
      l.push(createWidget(widget.BUTTON, {
        x: 286, y: 10, w: 92, h: 38, radius: 10,
        normal_color: 0x1e2c3e, press_color: 0x334a69,
        text: 'BACK', text_size: 16, color: 0xffffff,
        click_func: () => {
          this.showView(this.state.view === 'links' ? 'browser' : 'home')
        }
      }))

      for (let i = 0; i < 6; i++) {
        const btn = createWidget(widget.BUTTON, {
          x: 16, y: 62 + i * 62, w: W - 32, h: 52, radius: 12,
          normal_color: 0x151e2b, press_color: 0x24364d,
          text: '', text_size: 18, color: 0xb8d8ff,
          click_func: () => this.onListTap(i)
        })
        l.push(btn)
        this.state.listBtns.push(btn)
      }
    },

    getActiveList() {
      if (this.state.view === 'bookmarks') return this.state.bookmarks
      if (this.state.view === 'history') return this.state.history
      return this.state.links.map(lk => ({ name: lk.t, url: lk.u }))
    },

    populateListView(mode) {
      const titles = { bookmarks: 'BOOKMARKS', history: 'HISTORY', links: 'PAGE LINKS' }
      this.state.listTitle.setProperty(prop.TEXT, titles[mode] || 'LIST')
      const items = this.getActiveList()
      for (let i = 0; i < 6; i++) {
        const btn = this.state.listBtns[i]
        if (items[i]) {
          btn.setProperty(prop.VISIBLE, true)
          btn.setProperty(prop.TEXT, items[i].name)
        } else {
          btn.setProperty(prop.VISIBLE, false)
        }
      }
    },

    onListTap(idx) {
      const items = this.getActiveList()
      if (items[idx] && items[idx].url) {
        this.navigate(items[idx].url)
      }
    },

    chunkText(text) {
      const chunks = []
      const src = String(text || '')
      let pos = 0
      while (pos < src.length) {
        let end = Math.min(pos + CHUNK_LEN, src.length)
        if (end < src.length) {
          const cut = Math.max(src.lastIndexOf(' ', end), src.lastIndexOf('\n', end))
          if (cut > pos + 100) end = cut
        }
        chunks.push(src.slice(pos, end).trim())
        pos = end
      }
      return chunks.length ? chunks : ['(Empty page)']
    },

    pullPhoneUrl() {
      this.request({ type: 'GET_PHONE_URL' })
        .then((res) => {
          if (res && res.url) {
            this.navigate(res.url)
          } else {
            this.state.displayMode = 'reader'
            this.state.textChunks = ['In Zepp App -> Amazfit On Net -> Settings, type a URL and tap "Open on Watch".']
            this.state.chunkIdx = 0
            this.state.readerText.setProperty(prop.TEXT, this.state.textChunks[0])
            this.state.navPillBtn.setProperty(prop.TEXT, 'Phone URL')
            this.showView('browser')
          }
        })
        .catch(() => {})
    },

    navigate(rawInput) {
      this.state.currentUrl = rawInput
      this.state.imgPath = ''
      this.state.imgScrollY = 0
      this.state.imgCropH = 1400
      this.state.loadingMore = false
      this.state.displayMode = 'img'
      const isSearch = rawInput.indexOf(' ') !== -1 || rawInput.indexOf('.') === -1
      this.state.title = isSearch ? 'DuckDuckGo: ' + rawInput.slice(0, 12) : shortHost(rawInput)
      this.state.textChunks = ['Loading Reader Mode...']
      this.state.chunkIdx = 0
      this.state.links = []

      this.state.navPillBtn.setProperty(prop.TEXT, this.state.title)
      this.state.imgStatusText.setProperty(prop.TEXT, 'Loading... 0%')
      this.state.readerText.setProperty(prop.TEXT, 'Loading...')
      this.showView('browser')

      this.request({ type: 'LOAD_PAGE', url: rawInput, wantImage: true, cropH: 1400 })
        .then((data) => {
          if (!data) return
          this.state.currentUrl = data.url || rawInput
          this.state.title = data.title || shortHost(this.state.currentUrl)
          this.state.textChunks = this.chunkText(data.text)
          this.state.chunkIdx = 0
          this.state.links = Array.isArray(data.links) ? data.links : []
          this.state.navPillBtn.setProperty(prop.TEXT, shortHost(this.state.currentUrl))
          this.state.readerText.setProperty(prop.TEXT, this.state.textChunks[0] || '')
          this.addHistory(this.state.currentUrl, this.state.title)
          if (this.state.view === 'browser') this.applyBrowserMode()
        })
        .catch((err) => {
          this.state.displayMode = 'reader'
          this.state.navPillBtn.setProperty(prop.TEXT, 'Error')
          this.state.textChunks = ['Phone bridge error:\n' + String(err || 'Keep Zepp App open')]
          this.state.readerText.setProperty(prop.TEXT, this.state.textChunks[0])
          if (this.state.view === 'browser') this.applyBrowserMode()
        })
    },

    onDestroy() {}
  })
)
