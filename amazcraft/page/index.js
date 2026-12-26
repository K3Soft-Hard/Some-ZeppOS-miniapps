import { createWidget, widget, setStatusBarVisible, align } from '@zos/ui'
import { push } from '@zos/router'

const W = 390
const H = 450

Page({
  build() {
    setStatusBarVisible(false)

    // Classic Minecraft-style sky + grass + dirt background
    createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: 190, color: 0x62a8e5 })
    createWidget(widget.FILL_RECT, { x: 0, y: 190, w: W, h: 28, color: 0x55a842 })
    createWidget(widget.FILL_RECT, { x: 0, y: 218, w: W, h: H - 218, color: 0x3b2a1a })
    // Subtle dirt texture blocks
    for (let i = 0; i < 6; i++) {
      createWidget(widget.FILL_RECT, {
        x: (i * 67) % (W - 40),
        y: 230 + ((i * 37) % 190),
        w: 36,
        h: 24,
        color: i % 2 === 0 ? 0x4a3522 : 0x2e2014
      })
    }

    // Blocky title shadow + main title
    createWidget(widget.TEXT, {
      x: 3, y: 40, w: W, h: 52,
      text_size: 40, color: 0x222222, align_h: align.CENTER_H,
      text: 'AMAZCRAFT'
    })
    createWidget(widget.TEXT, {
      x: 0, y: 36, w: W, h: 52,
      text_size: 40, color: 0xe6e6e6, align_h: align.CENTER_H,
      text: 'AMAZCRAFT'
    })

    // Yellow Minecraft splash text
    createWidget(widget.TEXT, {
      x: 0, y: 92, w: W, h: 28,
      text_size: 18, color: 0xffe838, align_h: align.CENTER_H,
      text: 'Bip 6 Edition!'
    })

    // 1. Singleplayer (pressable Minecraft stone button)
    createWidget(widget.FILL_RECT, {
      x: 33, y: 158, w: W - 66, h: 58, color: 0x1a1a1a
    })
    createWidget(widget.BUTTON, {
      x: 36, y: 161, w: W - 72, h: 52, radius: 0,
      normal_color: 0x737373, press_color: 0x999999,
      text: 'Singleplayer', text_size: 22, color: 0xffffff,
      click_func: () => {
        push({ url: 'page/worlds' })
      }
    })

    // 2. Multiplayer (greyed out, NOT pressable)
    createWidget(widget.FILL_RECT, {
      x: 33, y: 232, w: W - 66, h: 58, color: 0x1a1a1a
    })
    createWidget(widget.FILL_RECT, {
      x: 36, y: 235, w: W - 72, h: 52, color: 0x3b3b3b
    })
    createWidget(widget.TEXT, {
      x: 36, y: 235, w: W - 72, h: 52,
      text_size: 22, color: 0x787878,
      align_h: align.CENTER_H, align_v: align.CENTER_V,
      text: 'Multiplayer'
    })

    // 3. Options... (below Multiplayer)
    createWidget(widget.FILL_RECT, {
      x: 33, y: 306, w: W - 66, h: 58, color: 0x1a1a1a
    })
    createWidget(widget.BUTTON, {
      x: 36, y: 309, w: W - 72, h: 52, radius: 0,
      normal_color: 0x737373, press_color: 0x999999,
      text: 'Options...', text_size: 22, color: 0xffffff,
      click_func: () => {
        push({ url: 'page/settings' })
      }
    })

    // Footer version
    createWidget(widget.TEXT, {
      x: 14, y: 416, w: W - 28, h: 24,
      text_size: 14, color: 0xb0a599, align_h: align.CENTER_H,
      text: 'AmazCraft 1.2'
    })
  }
})
