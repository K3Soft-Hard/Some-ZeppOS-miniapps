import { createWidget, widget, setStatusBarVisible, prop, align } from '@zos/ui'
import { push, back } from '@zos/router'
import { showToast } from '@zos/interaction'
import { BasePage } from '@zeppos/zml/base-page'
import {
  MAX_WORLDS,
  loadWorldsList,
  saveWorldsList,
  saveWorldData,
  loadWorldData,
  deleteWorldData,
  encodeWorldString,
  decodeWorldString,
  generateRandomWorldArray
} from '../utils/storage'

const W = 390
const H = 450

Page(
  BasePage({
    state: {
      worlds: [],
      rows: [],
      emptyText: null,
      loadWidgets: [],
      loadTitle: null,
      loadPctText: null,
      loadBarFill: null,
      loadTimer: null
    },

    onInit() {
      this.state.worlds = loadWorldsList()
    },

    onCall(data) {
      if (data && data.type === 'IMPORT_WORLD' && data.code) {
        const arr = decodeWorldString(data.code)
        if (!arr) {
          try { showToast({ content: 'Invalid world code!' }) } catch (e) {}
          return
        }
        const list = loadWorldsList()
        if (list.length >= MAX_WORLDS) {
          const oldest = list.shift()
          deleteWorldData(oldest.id)
        }
        const id = Date.now()
        const name = (data.name || 'Imported').slice(0, 14)
        list.push({ id, name })
        saveWorldsList(list)
        saveWorldData(id, arr)
        this.refreshList()
        try { showToast({ content: 'Imported: ' + name }) } catch (e) {}
      }
    },

    build() {
      setStatusBarVisible(false)

      createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x2b1f14 })
      createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: 58, color: 0x1e150e })

      createWidget(widget.BUTTON, {
        x: 10, y: 10, w: 68, h: 38, radius: 4,
        normal_color: 0x6b6b6b, press_color: 0x8f8f8f,
        text: 'BACK', text_size: 15, color: 0xffffff,
        click_func: () => back()
      })

      createWidget(widget.TEXT, {
        x: 84, y: 12, w: 220, h: 34,
        text_size: 22, color: 0xffffff, align_h: align.CENTER_H, align_v: align.CENTER_V,
        text: 'Select World'
      })

      createWidget(widget.FILL_RECT, { x: 16, y: 68, w: W - 32, h: 52, color: 0x141414 })
      createWidget(widget.BUTTON, {
        x: 18, y: 70, w: W - 36, h: 48, radius: 0,
        normal_color: 0x4c8a3b, press_color: 0x63b34d,
        text: '+ Create New World', text_size: 20, color: 0xffffff,
        click_func: () => this.startCreateWorld()
      })

      this.state.emptyText = createWidget(widget.TEXT, {
        x: 20, y: 190, w: W - 40, h: 60,
        text_size: 18, color: 0xa89b8c, align_h: align.CENTER_H,
        text: 'No saved worlds yet.\nTap "+ Create New World"!'
      })

      for (let i = 0; i < MAX_WORLDS; i++) {
        const y = 136 + i * 72
        const border = createWidget(widget.FILL_RECT, {
          x: 16, y, w: 226, h: 58, color: 0x141414
        })
        const playBtn = createWidget(widget.BUTTON, {
          x: 18, y: y + 2, w: 222, h: 54, radius: 0,
          normal_color: 0x5c5c5c, press_color: 0x7d7d7d,
          text: 'World ' + (i + 1), text_size: 19, color: 0xffffff,
          click_func: () => {
            const w = this.state.worlds[i]
            if (w) this.startOpenWorld(w.id, w.name)
          }
        })
        const expBtn = createWidget(widget.BUTTON, {
          x: 248, y: y + 2, w: 62, h: 54, radius: 0,
          normal_color: 0x2e6b9e, press_color: 0x468ec9,
          text: 'EXP', text_size: 15, color: 0xffffff,
          click_func: () => {
            const w = this.state.worlds[i]
            if (w) this.exportWorld(w)
          }
        })
        const delBtn = createWidget(widget.BUTTON, {
          x: 314, y: y + 2, w: 60, h: 54, radius: 0,
          normal_color: 0x8f332c, press_color: 0xc2483e,
          text: 'DEL', text_size: 15, color: 0xffffff,
          click_func: () => {
            const w = this.state.worlds[i]
            if (w) {
              this.state.worlds = this.state.worlds.filter(item => item.id !== w.id)
              saveWorldsList(this.state.worlds)
              deleteWorldData(w.id)
              this.refreshList()
            }
          }
        })
        this.state.rows.push({ border, playBtn, expBtn, delBtn })
      }

      this.buildLoadingOverlay()
      this.refreshList()
    },

    exportWorld(w) {
      const data = loadWorldData(w.id)
      if (!data) {
        try { showToast({ content: 'World data missing' }) } catch (e) {}
        return
      }
      const code = encodeWorldString(data)
      this.request({ type: 'EXPORT_WORLD', name: w.name, code })
        .then(() => {
          try { showToast({ content: 'Exported to Zepp App Settings!' }) } catch (e) {}
        })
        .catch(() => {
          try { showToast({ content: 'Open Zepp App on phone first' }) } catch (e) {}
        })
    },

    buildLoadingOverlay() {
      const lw = this.state.loadWidgets
      lw.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x382718 }))
      for (let i = 0; i < 8; i++) {
        lw.push(createWidget(widget.FILL_RECT, {
          x: (i * 53) % (W - 44),
          y: (i * 61) % (H - 44),
          w: 44,
          h: 44,
          color: i % 2 === 0 ? 0x2c1e12 : 0x45311f
        }))
      }

      this.state.loadTitle = createWidget(widget.TEXT, {
        x: 20, y: 155, w: W - 40, h: 36,
        text_size: 22, color: 0xffffff, align_h: align.CENTER_H,
        text: 'Building terrain...'
      })
      lw.push(this.state.loadTitle)

      lw.push(createWidget(widget.FILL_RECT, { x: 45, y: 210, w: 300, h: 18, color: 0x1a1a1a }))
      lw.push(createWidget(widget.FILL_RECT, { x: 47, y: 212, w: 296, h: 14, color: 0x555555 }))
      this.state.loadBarFill = createWidget(widget.FILL_RECT, { x: 47, y: 212, w: 4, h: 14, color: 0x62d44c })
      lw.push(this.state.loadBarFill)

      this.state.loadPctText = createWidget(widget.TEXT, {
        x: 20, y: 240, w: W - 40, h: 32,
        text_size: 20, color: 0xe6e6e6, align_h: align.CENTER_H,
        text: '0%'
      })
      lw.push(this.state.loadPctText)

      this.setLoadingVisible(false)
    },

    setLoadingVisible(vis) {
      for (let i = 0; i < this.state.loadWidgets.length; i++) {
        this.state.loadWidgets[i].setProperty(prop.VISIBLE, vis)
      }
    },

    refreshList() {
      this.state.worlds = loadWorldsList()
      const hasAny = this.state.worlds.length > 0
      this.state.emptyText.setProperty(prop.VISIBLE, !hasAny)

      for (let i = 0; i < MAX_WORLDS; i++) {
        const w = this.state.worlds[i]
        const vis = !!w
        this.state.rows[i].border.setProperty(prop.VISIBLE, vis)
        this.state.rows[i].playBtn.setProperty(prop.VISIBLE, vis)
        this.state.rows[i].expBtn.setProperty(prop.VISIBLE, vis)
        this.state.rows[i].delBtn.setProperty(prop.VISIBLE, vis)
        if (w) {
          this.state.rows[i].playBtn.setProperty(prop.TEXT, w.name)
        }
      }
    },

    startCreateWorld() {
      this.runJavaLoader('Generating world...', () => {
        const list = loadWorldsList()
        if (list.length >= MAX_WORLDS) {
          const oldest = list.shift()
          deleteWorldData(oldest.id)
        }
        const id = Date.now()
        const num = list.length + 1
        list.push({ id, name: 'World ' + num })
        saveWorldsList(list)
        const data = generateRandomWorldArray()
        saveWorldData(id, data)
        getApp().globalData.currentWorldId = id
        return id
      })
    },

    startOpenWorld(id, name) {
      this.runJavaLoader('Loading ' + name + '...', () => {
        getApp().globalData.currentWorldId = id
        return id
      })
    },

    runJavaLoader(label, workFn) {
      if (this.state.loadTimer) return
      this.state.loadTitle.setProperty(prop.TEXT, label)
      this.state.loadPctText.setProperty(prop.TEXT, '0%')
      this.state.loadBarFill.setProperty(prop.MORE, { w: 4 })
      this.setLoadingVisible(true)

      let step = 0
      const steps = [24, 58, 86, 100]
      let worldId = null

      this.state.loadTimer = setInterval(() => {
        const pct = steps[step]
        this.state.loadPctText.setProperty(prop.TEXT, pct + '%')
        this.state.loadBarFill.setProperty(prop.MORE, { w: Math.round((296 * pct) / 100) })

        if (step === 1) worldId = workFn()

        step++
        if (step >= steps.length) {
          clearInterval(this.state.loadTimer)
          this.state.loadTimer = null
          this.setLoadingVisible(false)
          this.refreshList()
          push({
            url: 'page/game',
            params: JSON.stringify({ id: worldId })
          })
        }
      }, 110)
    },

    onDestroy() {
      if (this.state.loadTimer) {
        clearInterval(this.state.loadTimer)
        this.state.loadTimer = null
      }
    }
  })
)
