import * as hmUI from '@zos/ui'
import { readFileSync, writeFileSync } from '@zos/fs'
import { BasePage } from '@zeppos/zml/base-page'

const { createWidget, widget, setStatusBarVisible, prop, align } = hmUI

const W = 390
const H = 450
const PER_PAGE = 4
const YT_HIST_FILE = 'amaztube_hist.json'

const QUICK_TOPICS = ['Minecraft', 'Music', 'Tech', 'Gaming']

function readYtHistory() {
  try {
    const raw = readFileSync({ path: YT_HIST_FILE, options: { encoding: 'utf8' } })
    if (raw) {
      const arr = JSON.parse(raw)
      if (Array.isArray(arr)) return arr
    }
  } catch (e) {}
  return []
}

function writeYtHistory(arr) {
  try {
    writeFileSync({ path: YT_HIST_FILE, data: JSON.stringify(arr), options: { encoding: 'utf8' } })
  } catch (e) {}
}

Page(
  BasePage({
    state: {
      view: 'home', // 'home' | 'results' | 'player'
      query: 'Minecraft',
      results: [],
      history: [],
      resPage: 0,

      videoId: '',
      videoTitle: '',
      videoChannel: '',
      framePaths: [],
      playIdx: 0,
      totalFrames: 72,
      intervalMs: 2000,
      quality: 96,
      playing: false,
      playTimer: null,

      homeWidgets: [],
      resultsWidgets: [],
      playerWidgets: [],

      searchBtn: null,
      resHeader: null,
      resCards: [],
      resPageText: null,
      playerTitle: null,
      playerChannel: null,
      playerImg: null,
      playerStatus: null,
      playPauseBtn: null
    },

    onInit() {
      this.state.history = readYtHistory()
    },

    addYtHistory(id, title, channel) {
      this.state.history = this.state.history.filter(item => item.id !== id)
      this.state.history.unshift({
        id,
        title: (title || 'YouTube').slice(0, 32),
        channel: (channel || 'YouTube').slice(0, 24)
      })
      if (this.state.history.length > 16) this.state.history.length = 16
      writeYtHistory(this.state.history)
    },

    openHistory() {
      this.state.history = readYtHistory()
      this.state.results = this.state.history.slice()
      this.state.resPage = 0
      this.state.resHeader.setProperty(
        prop.TEXT,
        this.state.results.length ? 'History (' + this.state.results.length + ')' : 'No history yet'
      )
      this.showView('results')
    },

    onReceivedFile(fileObj) {
      if (!fileObj) return
      const done = () => {
        const p = fileObj.params || {}
        if (p.videoId && p.videoId !== this.state.videoId) return
        const slot = typeof p.slot === 'number' ? p.slot : this.state.framePaths.length
        if (p.total) this.state.totalFrames = p.total
        if (p.res) this.state.quality = p.res
        if (p.intervalMs && p.intervalMs !== this.state.intervalMs) {
          this.state.intervalMs = p.intervalMs
          if (this.state.playTimer && this.state.playing) this.startPlaybackLoop()
        }

        this.state.framePaths[slot] = fileObj.filePath
        const loadedCount = this.getLoadedFrames().length
        const initTarget = Math.min(6, Math.max(2, this.state.totalFrames))

        // First preload initial buffer (6 frames), then display & play while preloading the rest!
        if (!this.state.playTimer) {
          if (loadedCount >= initTarget) {
            this.state.playIdx = 0
            const frames = this.getLoadedFrames()
            if (this.state.playerImg && frames[0]) {
              this.state.playerImg.setProperty(prop.MORE, {
                src: frames[0],
                w: W,
                h: 220,
                auto_scale: true
              })
            }
            if (this.state.playing && this.state.view === 'player') {
              this.startPlaybackLoop()
            }
            this.updatePlayerStatus()
          } else if (this.state.playerStatus) {
            const pct = Math.round((loadedCount / initTarget) * 100)
            this.state.playerStatus.setProperty(
              prop.TEXT,
              'Preloading... ' + pct + '% (' + loadedCount + '/' + initTarget + ')'
            )
          }
          return
        }

        this.updatePlayerStatus()
      }

      if (fileObj.readyState === 'transferred') {
        done()
        return
      }
      if (fileObj.on) {
        fileObj.on('change', (ev) => {
          const st = ev && ev.data && ev.data.readyState
          if (st === 'transferred') done()
        })
      }
    },

    onCall(data) {
      if (!data) return
      if (data.type === 'PLAY_VIDEO' && data.videoId) {
        this.openVideo(data.videoId, 'Phone Video', 'YouTube')
      } else if (data.type === 'SEARCH_PCT' && this.state.view === 'results' && this.state.resHeader) {
        this.state.resHeader.setProperty(prop.TEXT, 'Searching... ' + data.pct + '%')
      } else if (data.type === 'BUF_PCT' && this.state.view === 'player' && this.state.playerStatus) {
        if (data.total) this.state.totalFrames = data.total
        if (data.intervalMs) this.state.intervalMs = data.intervalMs
        const loaded = this.getLoadedFrames().length
        const initTarget = Math.min(6, Math.max(2, this.state.totalFrames))
        if (!this.state.playTimer && loaded === 0) {
          this.state.playerStatus.setProperty(
            prop.TEXT,
            'Preloading... ' + Math.min(15, data.pct) + '% (0/' + initTarget + ')'
          )
        }
      }
    },

    getLoadedFrames() {
      const out = []
      for (let i = 0; i < this.state.framePaths.length; i++) {
        if (this.state.framePaths[i]) out.push(this.state.framePaths[i])
      }
      return out
    },

    startPlaybackLoop() {
      this.stopPlaybackLoop()
      const stepMs = Math.max(300, this.state.intervalMs || 2000)
      this.state.playTimer = setInterval(() => {
        if (!this.state.playing || this.state.view !== 'player') return
        const frames = this.getLoadedFrames()
        if (!frames.length) return
        this.state.playIdx = (this.state.playIdx + 1) % frames.length
        this.state.playerImg.setProperty(prop.MORE, {
          src: frames[this.state.playIdx],
          w: W,
          h: 220,
          auto_scale: true
        })
        this.updatePlayerStatus()
      }, stepMs)
    },

    stopPlaybackLoop() {
      if (this.state.playTimer) {
        clearInterval(this.state.playTimer)
        this.state.playTimer = null
      }
    },

    build() {
      setStatusBarVisible(false)
      this.buildHome()
      this.buildResults()
      this.buildPlayer()
      this.showView('home')
    },

    setVisible(arr, vis) {
      for (let i = 0; i < arr.length; i++) {
        arr[i].setProperty(prop.VISIBLE, vis)
      }
    },

    showView(v) {
      if (this.state.view === 'player' && v !== 'player') {
        this.state.playing = false
        this.stopPlaybackLoop()
        this.request({ type: 'STOP_VIDEO' }).catch(() => {})
      }
      this.state.view = v
      this.setVisible(this.state.homeWidgets, v === 'home')
      this.setVisible(this.state.resultsWidgets, v === 'results')
      this.setVisible(this.state.playerWidgets, v === 'player')
      if (v === 'results') this.refreshResultsPage()
    },

    // --- 1. HOME ---
    buildHome() {
      const h = this.state.homeWidgets
      h.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x0a0a0a }))

      h.push(createWidget(widget.FILL_RECT, {
        x: 68, y: 36, w: 50, h: 34, radius: 9, color: 0xe53935
      }))
      h.push(createWidget(widget.TEXT, {
        x: 68, y: 36, w: 50, h: 34,
        text_size: 20, color: 0xffffff, align_h: align.CENTER_H, align_v: align.CENTER_V,
        text: '▶'
      }))
      h.push(createWidget(widget.TEXT, {
        x: 126, y: 34, w: 200, h: 38,
        text_size: 28, color: 0xffffff, text: 'AmazTube'
      }))

      h.push(createWidget(widget.FILL_RECT, {
        x: 20, y: 96, w: 350, h: 60, radius: 30, color: 0x1c1c1c
      }))
      this.state.searchBtn = createWidget(widget.BUTTON, {
        x: 28, y: 102, w: 274, h: 48, radius: 24,
        normal_color: 0x1c1c1c, press_color: 0x2e2e2e,
        text: this.state.query, text_size: 20, color: 0xe0e0e0,
        click_func: () => this.openKeyboard()
      })
      h.push(this.state.searchBtn)

      h.push(createWidget(widget.BUTTON, {
        x: 310, y: 102, w: 48, h: 48, radius: 24,
        normal_color: 0xe53935, press_color: 0xff5f52,
        text: '→', text_size: 24, color: 0xffffff,
        click_func: () => this.doSearch(this.state.query)
      }))

      for (let i = 0; i < 4; i++) {
        const col = i % 2
        const row = Math.floor(i / 2)
        h.push(createWidget(widget.BUTTON, {
          x: 20 + col * 180, y: 182 + row * 62, w: 170, h: 50, radius: 14,
          normal_color: 0x1c1c1c, press_color: 0x333333,
          text: QUICK_TOPICS[i], text_size: 19, color: 0xffffff,
          click_func: () => this.doSearch(QUICK_TOPICS[i])
        }))
      }

      h.push(createWidget(widget.BUTTON, {
        x: 20, y: 332, w: 170, h: 56, radius: 14,
        normal_color: 0x262626, press_color: 0x404040,
        text: 'History', text_size: 19, color: 0xffffff,
        click_func: () => this.openHistory()
      }))

      h.push(createWidget(widget.BUTTON, {
        x: 200, y: 332, w: 170, h: 56, radius: 14,
        normal_color: 0xb71c1c, press_color: 0xe53935,
        text: 'Phone URL', text_size: 19, color: 0xffffff,
        click_func: () => this.pullPhoneVideo()
      }))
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
            text: this.state.query,
            onComplete: (kb, result) => {
              this.closeSysKeyboard()
              const raw = result && typeof result === 'object' ? result.data : result
              const val = String(raw || '').trim()
              if (val) {
                this.state.query = val
                this.state.searchBtn.setProperty(prop.TEXT, val.slice(0, 18))
                this.doSearch(val)
              }
            },
            onCancel: () => this.closeSysKeyboard()
          })
          return
        }
      } catch (e) {}
      this.doSearch(this.state.query)
    },

    // --- 2. SCROLLABLE SEARCH RESULTS WITH CHANNEL NAMES ---
    buildResults() {
      const r = this.state.resultsWidgets
      r.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x0a0a0a }))
      r.push(createWidget(widget.BUTTON, {
        x: 10, y: 8, w: 68, h: 38, radius: 10,
        normal_color: 0x262626, press_color: 0x404040,
        text: 'BACK', text_size: 15, color: 0xffffff,
        click_func: () => this.showView('home')
      }))
      this.state.resHeader = createWidget(widget.TEXT, {
        x: 86, y: 10, w: 290, h: 34,
        text_size: 18, color: 0xffffff, align_v: align.CENTER_V,
        text: 'Searching... 0%'
      })
      r.push(this.state.resHeader)

      // 4 rich cards per page (title + channel)
      for (let i = 0; i < PER_PAGE; i++) {
        const y = 56 + i * 82
        const bg = createWidget(widget.BUTTON, {
          x: 14, y, w: W - 28, h: 74, radius: 12,
          normal_color: 0x1a1a1a, press_color: 0x333333,
          text: '', text_size: 14, color: 0xffffff,
          click_func: () => {
            const item = this.state.results[this.state.resPage * PER_PAGE + i]
            if (item) this.openVideo(item.id, item.title, item.channel)
          }
        })
        const titleTxt = createWidget(widget.TEXT, {
          x: 26, y: y + 8, w: W - 52, h: 30,
          text_size: 18, color: 0xffffff, text: ''
        })
        const chanTxt = createWidget(widget.TEXT, {
          x: 26, y: y + 40, w: W - 52, h: 24,
          text_size: 15, color: 0x9e9e9e, text: ''
        })
        r.push(bg, titleTxt, chanTxt)
        this.state.resCards.push({ bg, titleTxt, chanTxt })
      }

      // Bottom page scroll buttons
      r.push(createWidget(widget.BUTTON, {
        x: 16, y: 392, w: 96, h: 46, radius: 10,
        normal_color: 0x242424, press_color: 0x3d3d3d,
        text: '▲ PREV', text_size: 15, color: 0xffffff,
        click_func: () => {
          if (this.state.resPage > 0) {
            this.state.resPage--
            this.refreshResultsPage()
          }
        }
      }))

      this.state.resPageText = createWidget(widget.TEXT, {
        x: 120, y: 398, w: 150, h: 34,
        text_size: 16, color: 0xaaaaaa, align_h: align.CENTER_H, align_v: align.CENTER_V,
        text: '1 / 1'
      })
      r.push(this.state.resPageText)

      r.push(createWidget(widget.BUTTON, {
        x: 278, y: 392, w: 96, h: 46, radius: 10,
        normal_color: 0x242424, press_color: 0x3d3d3d,
        text: 'NEXT ▼', text_size: 15, color: 0xffffff,
        click_func: () => {
          const maxP = Math.max(0, Math.ceil(this.state.results.length / PER_PAGE) - 1)
          if (this.state.resPage < maxP) {
            this.state.resPage++
            this.refreshResultsPage()
          }
        }
      }))
    },

    refreshResultsPage() {
      const list = this.state.results
      const totalPages = Math.max(1, Math.ceil(list.length / PER_PAGE))
      if (this.state.resPage >= totalPages) this.state.resPage = totalPages - 1
      this.state.resPageText.setProperty(prop.TEXT, (this.state.resPage + 1) + ' / ' + totalPages)

      for (let i = 0; i < PER_PAGE; i++) {
        const item = list[this.state.resPage * PER_PAGE + i]
        const card = this.state.resCards[i]
        const vis = !!item && this.state.view === 'results'
        card.bg.setProperty(prop.VISIBLE, vis)
        card.titleTxt.setProperty(prop.VISIBLE, vis)
        card.chanTxt.setProperty(prop.VISIBLE, vis)
        if (item) {
          card.titleTxt.setProperty(prop.TEXT, item.title)
          card.chanTxt.setProperty(prop.TEXT, item.channel || 'YouTube')
        }
      }
    },

    doSearch(q) {
      this.state.results = []
      this.state.resPage = 0
      this.state.resHeader.setProperty(prop.TEXT, 'Searching... 0%')
      this.showView('results')

      this.request({ type: 'SEARCH', query: q })
        .then((data) => {
          const list = (data && data.results) || []
          this.state.results = list
          this.state.resPage = 0
          this.state.resHeader.setProperty(prop.TEXT, list.length ? 'Results (' + list.length + ')' : 'No videos found')
          this.refreshResultsPage()
        })
        .catch(() => {
          this.state.resHeader.setProperty(prop.TEXT, 'Connect Zepp App')
        })
    },

    pullPhoneVideo() {
      this.request({ type: 'GET_PHONE_YT' })
        .then((res) => {
          if (res && res.videoId) {
            this.openVideo(res.videoId, 'Phone Video', 'YouTube')
          } else {
            this.doSearch('Trending')
          }
        })
        .catch(() => {})
    },

    // --- 3. SMOOTH PRELOADED 16:9 VIDEO PLAYER ---
    buildPlayer() {
      const p = this.state.playerWidgets
      p.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x000000 }))

      p.push(createWidget(widget.BUTTON, {
        x: 10, y: 8, w: 66, h: 38, radius: 10,
        normal_color: 0x222222, press_color: 0x3b3b3b,
        text: 'BACK', text_size: 15, color: 0xffffff,
        click_func: () => this.showView(this.state.results.length ? 'results' : 'home')
      }))
      this.state.playerTitle = createWidget(widget.TEXT, {
        x: 84, y: 6, w: 294, h: 24,
        text_size: 16, color: 0xffffff, text: 'Loading...'
      })
      p.push(this.state.playerTitle)
      this.state.playerChannel = createWidget(widget.TEXT, {
        x: 84, y: 30, w: 294, h: 20,
        text_size: 14, color: 0x9e9e9e, text: ''
      })
      p.push(this.state.playerChannel)

      // Exact 16:9 full-width Video Frame (390x220 matches 160x90 storyboard frames!)
      this.state.playerImg = createWidget(widget.IMG, {
        x: 0, y: 66, w: W, h: 220, auto_scale: true, src: ''
      })
      p.push(this.state.playerImg)

      this.state.playerStatus = createWidget(widget.TEXT, {
        x: 16, y: 306, w: W - 32, h: 28,
        text_size: 16, color: 0xaaaaaa, align_h: align.CENTER_H,
        text: 'Preloading... 0%'
      })
      p.push(this.state.playerStatus)

      p.push(createWidget(widget.BUTTON, {
        x: 16, y: 356, w: 86, h: 56, radius: 14,
        normal_color: 0x222222, press_color: 0x3d3d3d,
        text: '◄◄', text_size: 20, color: 0xffffff,
        click_func: () => this.scrub(-1)
      }))

      this.state.playPauseBtn = createWidget(widget.BUTTON, {
        x: 114, y: 356, w: 162, h: 56, radius: 14,
        normal_color: 0xe53935, press_color: 0xff5f52,
        text: '❚❚ PAUSE', text_size: 19, color: 0xffffff,
        click_func: () => {
          this.state.playing = !this.state.playing
          this.state.playPauseBtn.setProperty(prop.TEXT, this.state.playing ? '❚❚ PAUSE' : '▶ PLAY')
          if (this.state.playing) this.startPlaybackLoop()
          else this.stopPlaybackLoop()
        }
      })
      p.push(this.state.playPauseBtn)

      p.push(createWidget(widget.BUTTON, {
        x: 288, y: 356, w: 86, h: 56, radius: 14,
        normal_color: 0x222222, press_color: 0x3d3d3d,
        text: '►►', text_size: 20, color: 0xffffff,
        click_func: () => this.scrub(1)
      }))
    },

    fmtTime(sec) {
      const s = Math.max(0, Math.floor(sec))
      const m = Math.floor(s / 60)
      const r = s % 60
      return m + ':' + (r < 10 ? '0' : '') + r
    },

    updatePlayerStatus() {
      const loaded = this.getLoadedFrames().length
      const total = Math.max(1, this.state.totalFrames)
      const pct = Math.min(100, Math.round((loaded / total) * 100))
      const secPerFrame = (this.state.intervalMs || 2000) / 1000
      const curStr = this.fmtTime(this.state.playIdx * secPerFrame)
      const bufStr = this.fmtTime(loaded * secPerFrame)
      if (loaded < total) {
        this.state.playerStatus.setProperty(
          prop.TEXT,
          curStr + ' / ' + bufStr + ' • Buffer ' + pct + '%'
        )
      } else {
        this.state.playerStatus.setProperty(
          prop.TEXT,
          curStr + ' / ' + bufStr + ' • ' + this.state.quality + 'px'
        )
      }
    },

    openVideo(videoId, title, channel) {
      this.stopPlaybackLoop()
      this.state.videoId = videoId
      this.state.videoTitle = title || 'YouTube'
      this.state.videoChannel = channel || 'YouTube'
      this.addYtHistory(videoId, this.state.videoTitle, this.state.videoChannel)
      this.state.framePaths = []
      this.state.playIdx = 0
      this.state.totalFrames = 72
      this.state.intervalMs = 2000
      this.state.playing = true

      this.state.playerTitle.setProperty(prop.TEXT, this.state.videoTitle)
      this.state.playerChannel.setProperty(prop.TEXT, this.state.videoChannel)
      this.state.playerImg.setProperty(prop.MORE, { src: '' })
      this.state.playerStatus.setProperty(prop.TEXT, 'Preloading... 0% (0/6)')
      this.state.playPauseBtn.setProperty(prop.TEXT, '❚❚ PAUSE')
      this.showView('player')

      this.request({ type: 'START_VIDEO', videoId })
        .then((res) => {
          if (res && res.ok) {
            this.state.totalFrames = res.total || 72
            this.state.quality = res.res || 160
          } else {
            this.state.playing = false
            this.state.playerStatus.setProperty(prop.TEXT, (res && res.msg) || 'Load failed')
          }
        })
        .catch(() => {
          this.state.playing = false
          this.state.playerStatus.setProperty(prop.TEXT, 'Connect Zepp App')
        })
    },

    scrub(dir) {
      const frames = this.getLoadedFrames()
      if (!frames.length) return
      this.state.playIdx = (this.state.playIdx + dir + frames.length) % frames.length
      this.state.playerImg.setProperty(prop.MORE, {
        src: frames[this.state.playIdx],
        w: W,
        h: 220,
        auto_scale: true
      })
      this.updatePlayerStatus()
    },

    onDestroy() {
      this.state.playing = false
      this.stopPlaybackLoop()
      this.request({ type: 'STOP_VIDEO' }).catch(() => {})
    }
  })
)
