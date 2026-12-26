import { createWidget, widget, setStatusBarVisible, prop, align } from '@zos/ui'
import { back } from '@zos/router'
import { loadConfig, saveConfig } from '../utils/storage'

const W = 390
const H = 450
const QUALITY_LABELS = ['EXTRA LOW', 'LOW (Fast)', 'MED', 'HIGH']
const SENS_LABELS = ['LOW', 'MED', 'HIGH']

Page({
  state: {
    cfg: { quality: 1, outlines: 0, fov: 0, sens: 1 },
    qBtn: null,
    oBtn: null,
    fBtn: null,
    sBtn: null
  },

  onInit() {
    this.state.cfg = loadConfig()
  },

  build() {
    setStatusBarVisible(false)

    createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x2b1f14 })
    createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: 58, color: 0x1e150e })

    createWidget(widget.TEXT, {
      x: 16, y: 12, w: 240, h: 34,
      text_size: 24, color: 0xffffff, align_v: align.CENTER_V,
      text: 'Options'
    })

    createWidget(widget.BUTTON, {
      x: 286, y: 10, w: 92, h: 38, radius: 4,
      normal_color: 0x4c8a3b, press_color: 0x63b34d,
      text: 'DONE', text_size: 16, color: 0xffffff,
      click_func: () => {
        saveConfig(this.state.cfg)
        back()
      }
    })

    const cfg = this.state.cfg
    if (cfg.quality < 0 || cfg.quality > 3) cfg.quality = 1

    this.state.qBtn = createWidget(widget.BUTTON, {
      x: 18, y: 78, w: W - 36, h: 58, radius: 4,
      normal_color: 0x666666, press_color: 0x858585,
      text: 'Quality: ' + QUALITY_LABELS[cfg.quality],
      text_size: 20, color: 0xffffff,
      click_func: () => {
        this.state.cfg.quality = (this.state.cfg.quality + 1) % 4
        this.state.qBtn.setProperty(prop.TEXT, 'Quality: ' + QUALITY_LABELS[this.state.cfg.quality])
        saveConfig(this.state.cfg)
      }
    })

    this.state.oBtn = createWidget(widget.BUTTON, {
      x: 18, y: 152, w: W - 36, h: 58, radius: 4,
      normal_color: 0x666666, press_color: 0x858585,
      text: 'Block Edges: ' + (cfg.outlines ? 'ON' : 'OFF'),
      text_size: 20, color: 0xffffff,
      click_func: () => {
        this.state.cfg.outlines = this.state.cfg.outlines ? 0 : 1
        this.state.oBtn.setProperty(prop.TEXT, 'Block Edges: ' + (this.state.cfg.outlines ? 'ON' : 'OFF'))
        saveConfig(this.state.cfg)
      }
    })

    this.state.fBtn = createWidget(widget.BUTTON, {
      x: 18, y: 226, w: W - 36, h: 58, radius: 4,
      normal_color: 0x666666, press_color: 0x858585,
      text: 'FOV: ' + (cfg.fov ? 'WIDE' : 'NORMAL'),
      text_size: 20, color: 0xffffff,
      click_func: () => {
        this.state.cfg.fov = this.state.cfg.fov ? 0 : 1
        this.state.fBtn.setProperty(prop.TEXT, 'FOV: ' + (this.state.cfg.fov ? 'WIDE' : 'NORMAL'))
        saveConfig(this.state.cfg)
      }
    })

    this.state.sBtn = createWidget(widget.BUTTON, {
      x: 18, y: 300, w: W - 36, h: 58, radius: 4,
      normal_color: 0x666666, press_color: 0x858585,
      text: 'Touch Sens: ' + SENS_LABELS[cfg.sens],
      text_size: 20, color: 0xffffff,
      click_func: () => {
        this.state.cfg.sens = (this.state.cfg.sens + 1) % 3
        this.state.sBtn.setProperty(prop.TEXT, 'Touch Sens: ' + SENS_LABELS[this.state.cfg.sens])
        saveConfig(this.state.cfg)
      }
    })
  }
})
