import { createWidget, widget, event, setStatusBarVisible, prop } from '@zos/ui'
import { localStorage } from '@zos/storage'
import { onGesture, offGesture, gesture } from '@zos/interaction'

// --- Screen & Viewport constants (Amazfit Bip 6: 390 x 450) ---
const SCREEN_W = 390
const VIEW_H = 382
const HALF_W = SCREEN_W * 0.5
const HALF_H = VIEW_H * 0.5
const NEAR = 0.25

// --- World dimensions: 12 x 8 x 12 = 1152 bytes (1.1 KB per world) ---
const WX = 12
const WY = 8
const WZ = 12
const WORLD_SIZE = WX * WY * WZ
const MAX_REACH = 5.5
const EYE_H = 1.45
const PLAYER_R = 0.28
const MAX_WORLDS = 4
const META_KEY = 'tc3d_meta_v2'
const SETTINGS_KEY = 'tc3d_cfg_v2'

// Block IDs (0 = Air, 1..12 = Blocks)
const AIR = 0
const GRASS = 1
const DIRT = 2
const STONE = 3
const WOOD = 4
const LEAVES = 5
const BRICK = 6
const SAND = 7
const COBBLE = 8
const PLANKS = 9
const GLASS = 10
const GOLD = 11
const OBSIDIAN = 12

const BLOCK_NAMES = [
  'Air', 'Grass', 'Dirt', 'Stone', 'Wood', 'Leaves',
  'Brick', 'Sand', 'Cobble', 'Planks', 'Glass', 'Gold', 'Obsidian'
]

// [top, bottom, +Z/-Z, +X/-X, edge]
const BLOCK_COLORS = [
  null,
  [0x5db946, 0x6f4a2b, 0x4f8c39, 0x427530, 0x3b662b], // 1: Grass
  [0x8b5a2b, 0x5a391b, 0x7a4f25, 0x69431f, 0x4d3015], // 2: Dirt
  [0x9a9ea4, 0x5d6066, 0x858990, 0x71757b, 0x52565c], // 3: Stone
  [0xa47a4b, 0x6c4c2a, 0x6e4a29, 0x5a3c20, 0x3e2814], // 4: Wood
  [0x3e8f3b, 0x225620, 0x32782f, 0x2a6628, 0x1e4a1c], // 5: Leaves
  [0xb85242, 0x722d22, 0xa24436, 0x8a382c, 0x5c241b], // 6: Brick
  [0xe2d08e, 0xa8975f, 0xcfbc7c, 0xb8a66a, 0x91814f], // 7: Sand
  [0x7a7e85, 0x484b50, 0x686c73, 0x575a60, 0x3c3e42], // 8: Cobble
  [0xc79c5e, 0x876739, 0xb0874e, 0x997441, 0x6e522b], // 9: Planks
  [0x9ee6f5, 0x6bb8c9, 0x89d6e8, 0x75c4d6, 0x4fa3b8], // 10: Glass
  [0xf5cc3b, 0xb08d19, 0xdeb528, 0xc79f1e, 0x8a6d0f], // 11: Gold
  [0x3a284d, 0x1a1024, 0x2d1e3d, 0x231630, 0x120a1a]  // 12: Obsidian
]

const SKY_COLOR = 0x7bc2f5
const HORIZON_COLOR = 0x4b7d3b
const VOID_COLOR = 0x2f5425

// Pre-allocated face pool
const MAX_FACES = 260
const facePool = []
for (let i = 0; i < MAX_FACES; i++) {
  facePool.push({ x: 0, y: 0, z: 0, f: 0, d2: 0, color: 0, edge: 0, isTarget: false })
}
const activeFaces = []

const camX = new Float32Array(4)
const camY = new Float32Array(4)
const camZ = new Float32Array(4)
const clipX = new Float32Array(5)
const clipY = new Float32Array(5)
const clipZ = new Float32Array(5)
const poly3 = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }]
const poly4 = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }]
const poly5 = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }]

const FACES = [
  { nx: 0, ny: 1, nz: 0, shade: 0, c: [0, 1, 0,  1, 1, 0,  1, 1, 1,  0, 1, 1] },
  { nx: 0, ny: -1, nz: 0, shade: 1, c: [0, 0, 1,  1, 0, 1,  1, 0, 0,  0, 0, 0] },
  { nx: 0, ny: 0, nz: 1, shade: 2, c: [0, 0, 1,  0, 1, 1,  1, 1, 1,  1, 0, 1] },
  { nx: 0, ny: 0, nz: -1, shade: 2, c: [1, 0, 0,  1, 1, 0,  0, 1, 0,  0, 0, 0] },
  { nx: 1, ny: 0, nz: 0, shade: 3, c: [1, 0, 1,  1, 1, 1,  1, 1, 0,  1, 0, 0] },
  { nx: -1, ny: 0, nz: 0, shade: 3, c: [0, 0, 0,  0, 1, 0,  0, 1, 1,  0, 0, 1] }
]

const QUALITY_LABELS = ['LOW', 'MED', 'HIGH']
const QUALITY_DISTS = [4.6, 6.2, 7.6]
const SENS_LABELS = ['LOW', 'MED', 'HIGH']
const SENS_VALS = [0.008, 0.012, 0.018]

Page({
  state: {
    screen: 'menu', // 'menu' | 'settings' | 'game'
    world: null,
    worlds: [],     // [{ id, name }]
    currentWorldId: null,
    cfg: {
      quality: 1,   // 0=LOW, 1=MED, 2=HIGH
      outlines: 0,  // 0=OFF, 1=ON
      fov: 0,       // 0=NORMAL(250), 1=WIDE(205)
      sens: 1       // 0=LOW, 1=MED, 2=HIGH
    },
    px: 2.5,
    py: 3.45,
    pz: 2.5,
    vy: 0,
    yaw: 0.72,
    pitch: -0.2,
    onGround: true,
    placeMode: false,
    selectedBlock: GRASS,
    target: null,
    canvas: null,
    modeBtn: null,
    invBtn: null,
    menuWidgets: [],
    worldRowWidgets: [],
    settingsWidgets: [],
    gameWidgets: [],
    invWidgets: [],
    invOpen: false,
    physicsTimer: null,
    dragActive: false,
    dragMoved: false,
    dragStartX: 0,
    dragStartY: 0,
    lastX: 0,
    lastY: 0,
    lastRenderTime: 0,
    gestureCb: null
  },

  onInit() {
    this.state.world = new Uint8Array(WORLD_SIZE)
    this.loadSettings()
    this.loadWorldsMeta()

    // Intercept swipe-from-left (gesture.RIGHT) so rotating left doesn't close the app!
    this.state.gestureCb = (evt) => {
      if (evt === gesture.RIGHT) {
        return true
      }
      return false
    }
    onGesture({ callback: this.state.gestureCb })
  },

  loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (typeof parsed.quality === 'number') this.state.cfg.quality = parsed.quality
        if (typeof parsed.outlines === 'number') this.state.cfg.outlines = parsed.outlines
        if (typeof parsed.fov === 'number') this.state.cfg.fov = parsed.fov
        if (typeof parsed.sens === 'number') this.state.cfg.sens = parsed.sens
      }
    } catch (e) {}
  },

  saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.state.cfg))
    } catch (e) {}
  },

  loadWorldsMeta() {
    try {
      const raw = localStorage.getItem(META_KEY)
      if (raw) {
        const arr = JSON.parse(raw)
        if (Array.isArray(arr)) {
          this.state.worlds = arr
          return
        }
      }
    } catch (e) {}
    this.state.worlds = []
  },

  saveWorldsMeta() {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(this.state.worlds))
    } catch (e) {}
  },

  worldKey(id) {
    return 'tc3d_w_' + id
  },

  saveCurrentWorld() {
    if (!this.state.currentWorldId) return
    try {
      const w = this.state.world
      let s = ''
      for (let i = 0; i < WORLD_SIZE; i++) {
        s += String.fromCharCode(65 + w[i])
      }
      localStorage.setItem(this.worldKey(this.state.currentWorldId), s)
    } catch (e) {}
  },

  loadWorldById(id) {
    try {
      const s = localStorage.getItem(this.worldKey(id))
      if (!s || s.length !== WORLD_SIZE) return false
      const w = this.state.world
      for (let i = 0; i < WORLD_SIZE; i++) {
        const v = s.charCodeAt(i) - 65
        w[i] = v >= 0 && v <= 12 ? v : AIR
      }
      this.state.currentWorldId = id
      this.state.px = 2.5
      this.state.pz = 2.5
      this.state.py = this.getGroundY(2, 2) + EYE_H
      this.state.vy = 0
      this.state.yaw = 0.72
      this.state.pitch = -0.2
      this.state.onGround = true
      return true
    } catch (e) {
      return false
    }
  },

  createNewWorld() {
    if (this.state.worlds.length >= MAX_WORLDS) {
      // Overwrite oldest if full
      const oldest = this.state.worlds.shift()
      try { localStorage.removeItem(this.worldKey(oldest.id)) } catch (e) {}
    }
    const id = Date.now()
    const num = this.state.worlds.length + 1
    this.state.worlds.push({ id, name: 'World ' + num })
    this.saveWorldsMeta()
    this.state.currentWorldId = id
    this.generateRandomWorld()
    this.saveCurrentWorld()
    this.showGame()
  },

  deleteWorld(id) {
    this.state.worlds = this.state.worlds.filter(w => w.id !== id)
    this.saveWorldsMeta()
    try { localStorage.removeItem(this.worldKey(id)) } catch (e) {}
    this.refreshMenuWorlds()
  },

  getBlock(x, y, z) {
    if (x < 0 || x >= WX || y < 0 || y >= WY || z < 0 || z >= WZ) return AIR
    return this.state.world[(y * WZ + z) * WX + x]
  },

  setBlock(x, y, z, id) {
    if (x < 0 || x >= WX || y < 0 || y >= WY || z < 0 || z >= WZ) return
    this.state.world[(y * WZ + z) * WX + x] = id
  },

  getGroundY(x, z) {
    for (let y = WY - 1; y >= 0; y--) {
      if (this.getBlock(x, y, z) !== AIR) return y + 1
    }
    return 0
  },

  generateRandomWorld() {
    const w = this.state.world
    w.fill(AIR)

    const p1 = Math.random() * 6.28
    const p2 = Math.random() * 6.28
    const sandX = 2 + Math.floor(Math.random() * (WX - 4))
    const sandZ = 2 + Math.floor(Math.random() * (WZ - 4))

    for (let x = 0; x < WX; x++) {
      for (let z = 0; z < WZ; z++) {
        this.setBlock(x, 0, z, Math.random() < 0.15 ? COBBLE : STONE)
        const wave = Math.sin(x * 0.45 + p1) + Math.cos(z * 0.45 + p2)
        const h = wave > 0.7 ? 3 : wave > -0.3 ? 2 : 1
        for (let y = 1; y < h; y++) {
          this.setBlock(x, y, z, DIRT)
        }
        const isSand = Math.abs(x - sandX) <= 1 && Math.abs(z - sandZ) <= 1 && h === 1
        this.setBlock(x, h, z, isSand ? SAND : GRASS)
      }
    }

    const trees = 2 + Math.floor(Math.random() * 2)
    for (let i = 0; i < trees; i++) {
      const tx = 2 + Math.floor(Math.random() * (WX - 4))
      const tz = 2 + Math.floor(Math.random() * (WZ - 4))
      if (Math.abs(tx - 2) <= 1 && Math.abs(tz - 2) <= 1) continue
      this.placeTree(tx, tz)
    }

    const ox = 4 + Math.floor(Math.random() * (WX - 6))
    const oz = 4 + Math.floor(Math.random() * (WZ - 6))
    const oy = this.getGroundY(ox, oz)
    if (oy + 1 < WY) {
      this.setBlock(ox, oy, oz, COBBLE)
      if (Math.random() < 0.6) this.setBlock(ox, oy + 1, oz, GOLD)
    }

    this.state.px = 2.5
    this.state.pz = 2.5
    this.state.py = this.getGroundY(2, 2) + EYE_H
    this.state.vy = 0
    this.state.yaw = 0.72
    this.state.pitch = -0.2
    this.state.onGround = true
  },

  placeTree(tx, tz) {
    const baseY = this.getGroundY(tx, tz)
    if (baseY + 4 >= WY) return
    for (let i = 0; i < 3; i++) {
      this.setBlock(tx, baseY + i, tz, WOOD)
    }
    const ly = baseY + 2
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) continue
        this.setBlock(tx + dx, ly, tz + dz, LEAVES)
      }
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (Math.abs(dx) + Math.abs(dz) <= 1) {
          this.setBlock(tx + dx, ly + 1, tz + dz, LEAVES)
        }
      }
    }
    this.setBlock(tx, ly + 2, tz, LEAVES)
  },

  build() {
    setStatusBarVisible(false)
    this.buildGameWidgets()
    this.buildInventoryOverlay()
    this.buildSettingsWidgets()
    this.buildMenuWidgets()
    this.showMenu()
  },

  setGroupVisible(arr, vis) {
    for (let i = 0; i < arr.length; i++) {
      arr[i].setProperty(prop.VISIBLE, vis)
    }
  },

  showMenu() {
    this.stopPhysics()
    this.saveCurrentWorld()
    this.state.screen = 'menu'
    this.state.invOpen = false
    this.setGroupVisible(this.state.gameWidgets, false)
    this.setGroupVisible(this.state.invWidgets, false)
    this.setGroupVisible(this.state.settingsWidgets, false)
    this.setGroupVisible(this.state.menuWidgets, true)
    this.refreshMenuWorlds()
  },

  showSettings() {
    this.state.screen = 'settings'
    this.setGroupVisible(this.state.menuWidgets, false)
    this.setGroupVisible(this.state.worldRowWidgets, false)
    this.setGroupVisible(this.state.settingsWidgets, true)
  },

  showGame() {
    this.state.screen = 'game'
    this.state.invOpen = false
    this.setGroupVisible(this.state.menuWidgets, false)
    this.setGroupVisible(this.state.worldRowWidgets, false)
    this.setGroupVisible(this.state.settingsWidgets, false)
    this.setGroupVisible(this.state.invWidgets, false)
    this.setGroupVisible(this.state.gameWidgets, true)
    this.render()
  },

  // --- MAIN MENU ---
  buildMenuWidgets() {
    const m = this.state.menuWidgets
    m.push(createWidget(widget.FILL_RECT, {
      x: 0, y: 0, w: SCREEN_W, h: 450, color: 0x16181c
    }))
    m.push(createWidget(widget.FILL_RECT, {
      x: 0, y: 0, w: SCREEN_W, h: 66, color: 0x243b24
    }))
    m.push(createWidget(widget.TEXT, {
      x: 16, y: 14, w: 260, h: 38, text_size: 28, color: 0x8be068, text: 'TINYCRAFT 3D'
    }))
    m.push(createWidget(widget.BUTTON, {
      x: 292, y: 14, w: 86, h: 38, radius: 8,
      normal_color: 0x3a3f47, press_color: 0x5c6470,
      text: 'OPTS', text_size: 16, color: 0xffffff,
      click_func: () => this.showSettings()
    }))

    m.push(createWidget(widget.BUTTON, {
      x: 16, y: 78, w: SCREEN_W - 32, h: 48, radius: 10,
      normal_color: 0x3d8f44, press_color: 0x55b85e,
      text: '+ NEW RANDOM WORLD', text_size: 19, color: 0xffffff,
      click_func: () => this.createNewWorld()
    }))

    m.push(createWidget(widget.TEXT, {
      x: 16, y: 136, w: 200, h: 24, text_size: 16, color: 0x9aa0a6, text: 'SAVED WORLDS'
    }))

    // Pre-create 4 world row slots
    const rows = this.state.worldRowWidgets
    for (let i = 0; i < MAX_WORLDS; i++) {
      const y = 166 + i * 66
      const playBtn = createWidget(widget.BUTTON, {
        x: 16, y, w: 278, h: 54, radius: 10,
        normal_color: 0x2b2f36, press_color: 0x4a515e,
        text: 'World ' + (i + 1), text_size: 20, color: 0xffffff,
        click_func: () => {
          const w = this.state.worlds[i]
          if (w && this.loadWorldById(w.id)) {
            this.showGame()
          }
        }
      })
      const delBtn = createWidget(widget.BUTTON, {
        x: 302, y, w: 72, h: 54, radius: 10,
        normal_color: 0x8f332c, press_color: 0xc2483e,
        text: 'DEL', text_size: 16, color: 0xffffff,
        click_func: () => {
          const w = this.state.worlds[i]
          if (w) this.deleteWorld(w.id)
        }
      })
      rows.push({ playBtn, delBtn })
    }
  },

  refreshMenuWorlds() {
    const rows = this.state.worldRowWidgets
    for (let i = 0; i < MAX_WORLDS; i++) {
      const w = this.state.worlds[i]
      const vis = !!w && this.state.screen === 'menu'
      rows[i].playBtn.setProperty(prop.VISIBLE, vis)
      rows[i].delBtn.setProperty(prop.VISIBLE, vis)
      if (w) {
        rows[i].playBtn.setProperty(prop.MORE, { text: w.name })
      }
    }
  },

  // --- SETTINGS ---
  buildSettingsWidgets() {
    const s = this.state.settingsWidgets
    s.push(createWidget(widget.FILL_RECT, {
      x: 0, y: 0, w: SCREEN_W, h: 450, color: 0x16181c
    }))
    s.push(createWidget(widget.TEXT, {
      x: 16, y: 14, w: 220, h: 36, text_size: 24, color: 0xffffff, text: 'SETTINGS'
    }))
    s.push(createWidget(widget.BUTTON, {
      x: 286, y: 12, w: 90, h: 38, radius: 8,
      normal_color: 0x3d8f44, press_color: 0x55b85e,
      text: 'DONE', text_size: 16, color: 0xffffff,
      click_func: () => {
        this.saveSettings()
        this.showMenu()
      }
    }))

    const qBtn = createWidget(widget.BUTTON, {
      x: 16, y: 74, w: SCREEN_W - 32, h: 56, radius: 10,
      normal_color: 0x2b2f36, press_color: 0x4a515e,
      text: 'Quality: ' + QUALITY_LABELS[this.state.cfg.quality],
      text_size: 20, color: 0xffffff,
      click_func: () => {
        this.state.cfg.quality = (this.state.cfg.quality + 1) % 3
        qBtn.setProperty(prop.MORE, { text: 'Quality: ' + QUALITY_LABELS[this.state.cfg.quality] })
      }
    })
    s.push(qBtn)

    const oBtn = createWidget(widget.BUTTON, {
      x: 16, y: 144, w: SCREEN_W - 32, h: 56, radius: 10,
      normal_color: 0x2b2f36, press_color: 0x4a515e,
      text: 'Outlines: ' + (this.state.cfg.outlines ? 'ON' : 'OFF'),
      text_size: 20, color: 0xffffff,
      click_func: () => {
        this.state.cfg.outlines = this.state.cfg.outlines ? 0 : 1
        oBtn.setProperty(prop.MORE, { text: 'Outlines: ' + (this.state.cfg.outlines ? 'ON' : 'OFF') })
      }
    })
    s.push(oBtn)

    const fBtn = createWidget(widget.BUTTON, {
      x: 16, y: 214, w: SCREEN_W - 32, h: 56, radius: 10,
      normal_color: 0x2b2f36, press_color: 0x4a515e,
      text: 'FOV: ' + (this.state.cfg.fov ? 'WIDE' : 'NORMAL'),
      text_size: 20, color: 0xffffff,
      click_func: () => {
        this.state.cfg.fov = this.state.cfg.fov ? 0 : 1
        fBtn.setProperty(prop.MORE, { text: 'FOV: ' + (this.state.cfg.fov ? 'WIDE' : 'NORMAL') })
      }
    })
    s.push(fBtn)

    const sBtn = createWidget(widget.BUTTON, {
      x: 16, y: 284, w: SCREEN_W - 32, h: 56, radius: 10,
      normal_color: 0x2b2f36, press_color: 0x4a515e,
      text: 'Touch Sens: ' + SENS_LABELS[this.state.cfg.sens],
      text_size: 20, color: 0xffffff,
      click_func: () => {
        this.state.cfg.sens = (this.state.cfg.sens + 1) % 3
        sBtn.setProperty(prop.MORE, { text: 'Touch Sens: ' + SENS_LABELS[this.state.cfg.sens] })
      }
    })
    s.push(sBtn)
  },

  // --- GAMEPLAY HUD ---
  buildGameWidgets() {
    const g = this.state.gameWidgets

    const canvas = createWidget(widget.CANVAS, {
      x: 0, y: 0, w: SCREEN_W, h: VIEW_H
    })
    this.state.canvas = canvas
    g.push(canvas)

    canvas.addEventListener(event.CLICK_DOWN, (info) => {
      if (this.state.screen !== 'game' || this.state.invOpen) return
      this.state.dragActive = true
      this.state.dragMoved = false
      this.state.dragStartX = info.x
      this.state.dragStartY = info.y
      this.state.lastX = info.x
      this.state.lastY = info.y
    })

    canvas.addEventListener(event.MOVE, (info) => {
      if (!this.state.dragActive || this.state.screen !== 'game' || this.state.invOpen) return
      const dx = info.x - this.state.lastX
      const dy = info.y - this.state.lastY
      this.state.lastX = info.x
      this.state.lastY = info.y

      if (!this.state.dragMoved) {
        const tx = info.x - this.state.dragStartX
        const ty = info.y - this.state.dragStartY
        if (tx * tx + ty * ty > 64) {
          this.state.dragMoved = true
        }
      }

      if (this.state.dragMoved && (dx !== 0 || dy !== 0)) {
        const sens = SENS_VALS[this.state.cfg.sens]
        this.state.yaw += dx * sens
        this.state.pitch -= dy * (sens * 0.85)
        if (this.state.pitch > 1.05) this.state.pitch = 1.05
        if (this.state.pitch < -1.05) this.state.pitch = -1.05

        const now = Date.now()
        if (now - this.state.lastRenderTime >= 90) {
          this.state.lastRenderTime = now
          this.render()
        }
      }
    })

    canvas.addEventListener(event.CLICK_UP, () => {
      if (this.state.screen !== 'game' || this.state.invOpen) return
      if (this.state.dragActive) {
        if (!this.state.dragMoved) {
          this.doAction()
        } else {
          this.render()
        }
      }
      this.state.dragActive = false
    })

    g.push(createWidget(widget.FILL_RECT, {
      x: 0, y: VIEW_H, w: SCREEN_W, h: 450 - VIEW_H, color: 0x1e1e1e
    }))

    const btnY = 390
    const btnH = 52

    g.push(createWidget(widget.BUTTON, {
      x: 12, y: btnY, w: 84, h: btnH, radius: 10,
      normal_color: 0x3a3f47, press_color: 0x5c6470,
      text: 'FWD', text_size: 20, color: 0xffffff,
      click_func: () => this.moveForward(0.6)
    }))

    g.push(createWidget(widget.BUTTON, {
      x: 106, y: btnY, w: 84, h: btnH, radius: 10,
      normal_color: 0x3a6a9c, press_color: 0x5390d0,
      text: 'JMP', text_size: 20, color: 0xffffff,
      click_func: () => this.jump()
    }))

    this.state.modeBtn = createWidget(widget.BUTTON, {
      x: 200, y: btnY, w: 88, h: btnH, radius: 10,
      normal_color: 0xb84a39, press_color: 0xe0604c,
      text: 'BREAK', text_size: 18, color: 0xffffff,
      click_func: () => {
        this.state.placeMode = !this.state.placeMode
        this.updateModeBtn()
        this.render()
      }
    })
    g.push(this.state.modeBtn)

    this.state.invBtn = createWidget(widget.BUTTON, {
      x: 298, y: btnY, w: 80, h: btnH, radius: 10,
      normal_color: BLOCK_COLORS[this.state.selectedBlock][0],
      press_color: 0xffffff,
      text: 'INV', text_size: 18, color: 0xffffff,
      click_func: () => this.openInventory()
    })
    g.push(this.state.invBtn)
  },

  updateModeBtn() {
    this.state.modeBtn.setProperty(prop.MORE, {
      text: this.state.placeMode ? 'PLACE' : 'BREAK',
      normal_color: this.state.placeMode ? 0x3d8f44 : 0xb84a39,
      press_color: this.state.placeMode ? 0x55b85e : 0xe0604c
    })
  },

  buildInventoryOverlay() {
    const list = this.state.invWidgets
    list.push(createWidget(widget.FILL_RECT, {
      x: 0, y: 0, w: SCREEN_W, h: 450, color: 0x16181c
    }))
    list.push(createWidget(widget.TEXT, {
      x: 16, y: 12, w: 180, h: 32, text_size: 22, color: 0xffffff, text: 'BLOCKS'
    }))
    list.push(createWidget(widget.BUTTON, {
      x: 286, y: 10, w: 90, h: 36, radius: 8,
      normal_color: 0x444952, press_color: 0x666d7a,
      text: 'CLOSE', text_size: 16, color: 0xffffff,
      click_func: () => this.closeInventory()
    }))

    const cols = 3
    const cellW = 114
    const cellH = 68
    const gapX = 12
    const gapY = 12
    const startX = 12
    const startY = 56

    for (let id = 1; id <= 12; id++) {
      const idx = id - 1
      const col = idx % cols
      const row = Math.floor(idx / cols)
      const x = startX + col * (cellW + gapX)
      const y = startY + row * (cellH + gapY)

      list.push(createWidget(widget.FILL_RECT, {
        x, y, w: cellW, h: 16, radius: 4, color: BLOCK_COLORS[id][0]
      }))
      list.push(createWidget(widget.BUTTON, {
        x, y: y + 18, w: cellW, h: cellH - 18, radius: 6,
        normal_color: 0x2b2f36, press_color: 0x4a515e,
        text: BLOCK_NAMES[id], text_size: 17, color: 0xffffff,
        click_func: () => {
          this.state.selectedBlock = id
          this.state.placeMode = true
          this.updateModeBtn()
          this.state.invBtn.setProperty(prop.MORE, { normal_color: BLOCK_COLORS[id][0] })
          this.closeInventory()
        }
      }))
    }

    list.push(createWidget(widget.BUTTON, {
      x: 12, y: 384, w: SCREEN_W - 24, h: 52, radius: 10,
      normal_color: 0x2e6b9e, press_color: 0x468ec9,
      text: 'SAVE & MAIN MENU', text_size: 20, color: 0xffffff,
      click_func: () => this.showMenu()
    }))
  },

  openInventory() {
    this.state.invOpen = true
    this.setGroupVisible(this.state.invWidgets, true)
  },

  closeInventory() {
    this.state.invOpen = false
    this.setGroupVisible(this.state.invWidgets, false)
    this.render()
  },

  collides(nx, ny, nz) {
    const footY = ny - EYE_H
    const headY = ny + 0.15
    const minX = Math.floor(nx - PLAYER_R)
    const maxX = Math.floor(nx + PLAYER_R)
    const minZ = Math.floor(nz - PLAYER_R)
    const maxZ = Math.floor(nz + PLAYER_R)
    const minY = Math.floor(footY + 0.05)
    const maxY = Math.floor(headY)

    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let y = minY; y <= maxY; y++) {
          if (this.getBlock(x, y, z) !== AIR) return true
        }
      }
    }
    return false
  },

  moveForward(amt) {
    const s = this.state
    const nx = s.px + Math.sin(s.yaw) * amt
    const nz = s.pz + Math.cos(s.yaw) * amt

    if (nx > 0.3 && nx < WX - 0.3 && !this.collides(nx, s.py, s.pz)) s.px = nx
    if (nz > 0.3 && nz < WZ - 0.3 && !this.collides(s.px, s.py, nz)) s.pz = nz

    this.startPhysicsIfNeeded()
    this.render()
  },

  jump() {
    if (!this.state.onGround) return
    this.state.vy = 0.28
    this.state.onGround = false
    this.startPhysicsIfNeeded()
  },

  startPhysicsIfNeeded() {
    const s = this.state
    if (s.physicsTimer !== null) return
    if (s.onGround) {
      const footY = s.py - EYE_H
      if (!this.collides(s.px, s.py - 0.08, s.pz) && footY > 0.1) {
        s.onGround = false
      } else {
        return
      }
    }
    s.physicsTimer = setInterval(() => this.stepPhysics(), 65)
  },

  stopPhysics() {
    if (this.state.physicsTimer !== null) {
      clearInterval(this.state.physicsTimer)
      this.state.physicsTimer = null
    }
  },

  stepPhysics() {
    const s = this.state
    s.vy -= 0.06
    if (s.vy < -0.5) s.vy = -0.5

    const ny = s.py + s.vy
    if (s.vy < 0) {
      if (this.collides(s.px, ny, s.pz) || ny - EYE_H < 0) {
        const footBlock = Math.floor(ny - EYE_H + 0.01)
        s.py = Math.max(footBlock + 1, 0) + EYE_H
        s.vy = 0
        s.onGround = true
        this.stopPhysics()
      } else {
        s.py = ny
      }
    } else {
      if (this.collides(s.px, ny, s.pz) || ny > WY + 2) s.vy = 0
      else s.py = ny
    }
    this.render()
  },

  doAction() {
    const t = this.state.target
    if (!t) return

    if (!this.state.placeMode) {
      if (this.getBlock(t.x, t.y, t.z) !== AIR) {
        this.setBlock(t.x, t.y, t.z, AIR)
        this.saveCurrentWorld()
        this.startPhysicsIfNeeded()
        this.render()
      }
    } else {
      const bx = t.x + t.nx
      const by = t.y + t.ny
      const bz = t.z + t.nz
      if (bx < 0 || bx >= WX || by < 0 || by >= WY || bz < 0 || bz >= WZ) return
      if (this.getBlock(bx, by, bz) !== AIR) return

      const footY = this.state.py - EYE_H
      const headY = this.state.py + 0.15
      const inX = bx + 1 > this.state.px - PLAYER_R && bx < this.state.px + PLAYER_R
      const inZ = bz + 1 > this.state.pz - PLAYER_R && bz < this.state.pz + PLAYER_R
      const inY = by + 1 > footY && by < headY
      if (inX && inY && inZ) return

      this.setBlock(bx, by, bz, this.state.selectedBlock)
      this.saveCurrentWorld()
      this.render()
    }
  },

  raycast(fx, fy, fz) {
    let x = Math.floor(this.state.px)
    let y = Math.floor(this.state.py)
    let z = Math.floor(this.state.pz)

    const stepX = fx >= 0 ? 1 : -1
    const stepY = fy >= 0 ? 1 : -1
    const stepZ = fz >= 0 ? 1 : -1

    const tDeltaX = fx === 0 ? 1e9 : Math.abs(1 / fx)
    const tDeltaY = fy === 0 ? 1e9 : Math.abs(1 / fy)
    const tDeltaZ = fz === 0 ? 1e9 : Math.abs(1 / fz)

    let tMaxX = fx === 0 ? 1e9 : ((stepX > 0 ? x + 1 - this.state.px : this.state.px - x) * tDeltaX)
    let tMaxY = fy === 0 ? 1e9 : ((stepY > 0 ? y + 1 - this.state.py : this.state.py - y) * tDeltaY)
    let tMaxZ = fz === 0 ? 1e9 : ((stepZ > 0 ? z + 1 - this.state.pz : this.state.pz - z) * tDeltaZ)

    let dist = 0
    let nx = 0
    let ny = 0
    let nz = 0

    for (let i = 0; i < 20 && dist <= MAX_REACH; i++) {
      if (this.getBlock(x, y, z) !== AIR && i > 0) {
        return { x, y, z, nx, ny, nz }
      }
      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) { x += stepX; dist = tMaxX; tMaxX += tDeltaX; nx = -stepX; ny = 0; nz = 0 }
        else { z += stepZ; dist = tMaxZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ }
      } else {
        if (tMaxY < tMaxZ) { y += stepY; dist = tMaxY; tMaxY += tDeltaY; nx = 0; ny = -stepY; nz = 0 }
        else { z += stepZ; dist = tMaxZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ }
      }
    }
    return null
  },

  render() {
    const canvas = this.state.canvas
    if (!canvas || this.state.screen !== 'game' || this.state.invOpen) return
    const s = this.state
    const px = s.px
    const py = s.py
    const pz = s.pz

    const focal = s.cfg.fov ? 205 : 250
    const rDist = QUALITY_DISTS[s.cfg.quality]
    const rDistSq = rDist * rDist
    const showOutlines = s.cfg.outlines === 1

    const sinY = Math.sin(s.yaw)
    const cosY = Math.cos(s.yaw)
    const sinP = Math.sin(s.pitch)
    const cosP = Math.cos(s.pitch)

    const fx = sinY * cosP
    const fy = sinP
    const fz = cosY * cosP

    const rx = cosY
    const rz = -sinY

    const ux = -sinY * sinP
    const uy = cosP
    const uz = -cosY * sinP

    const target = this.raycast(fx, fy, fz)
    s.target = target

    const horizonY = Math.max(0, Math.min(VIEW_H, Math.round(HALF_H + Math.tan(s.pitch) * focal)))
    canvas.drawRect({ x1: 0, y1: 0, x2: SCREEN_W, y2: horizonY, color: SKY_COLOR })
    if (horizonY < VIEW_H) {
      canvas.drawRect({ x1: 0, y1: horizonY, x2: SCREEN_W, y2: VIEW_H, color: HORIZON_COLOR })
      const lowY = Math.min(VIEW_H, horizonY + 36)
      if (lowY < VIEW_H) {
        canvas.drawRect({ x1: 0, y1: lowY, x2: SCREEN_W, y2: VIEW_H, color: VOID_COLOR })
      }
    }

    let faceCount = 0
    activeFaces.length = 0

    // FOV half-angles for fast block/face frustum culling
    const tanH = (HALF_W / focal) + 0.15
    const tanV = (HALF_H / focal) + 0.15

    const rCeil = Math.ceil(rDist)
    const minX = Math.max(0, Math.floor(px - rCeil))
    const maxX = Math.min(WX - 1, Math.ceil(px + rCeil))
    const minZ = Math.max(0, Math.floor(pz - rCeil))
    const maxZ = Math.min(WZ - 1, Math.ceil(pz + rCeil))

    for (let x = minX; x <= maxX; x++) {
      const dxC = x + 0.5 - px
      for (let z = minZ; z <= maxZ; z++) {
        const dzC = z + 0.5 - pz
        if (dxC * dxC + dzC * dzC > rDistSq) continue

        for (let y = 0; y < WY; y++) {
          const b = this.getBlock(x, y, z)
          if (b === AIR) continue

          const dyC = y + 0.5 - py
          const czC = dxC * fx + dyC * fy + dzC * fz
          // Behind camera cull
          if (czC < -0.9) continue

          // Frustum cone cull (only process blocks overlapping screen view)
          if (czC > 0.9) {
            const cxC = dxC * rx + dzC * rz
            if (Math.abs(cxC) > czC * tanH + 0.95) continue
            const cyC = dxC * ux + dyC * uy + dzC * uz
            if (Math.abs(cyC) > czC * tanV + 0.95) continue
          }

          const colors = BLOCK_COLORS[b]
          const isTgtBlock = target !== null && target.x === x && target.y === y && target.z === z

          for (let fi = 0; fi < 6; fi++) {
            if (faceCount >= MAX_FACES) break
            const face = FACES[fi]
            if (this.getBlock(x + face.nx, y + face.ny, z + face.nz) !== AIR) continue

            const fcx = dxC + face.nx * 0.5
            const fcy = dyC + face.ny * 0.5
            const fcz = dzC + face.nz * 0.5

            if (fcx * face.nx + fcy * face.ny + fcz * face.nz >= 0) continue

            const fObj = facePool[faceCount++]
            fObj.x = x
            fObj.y = y
            fObj.z = z
            fObj.f = fi
            fObj.d2 = fcx * fcx + fcy * fcy + fcz * fcz
            fObj.color = colors[face.shade]
            fObj.edge = colors[4]
            fObj.isTarget = isTgtBlock && target.nx === face.nx && target.ny === face.ny && target.nz === face.nz
            activeFaces.push(fObj)
          }
        }
      }
    }

    activeFaces.sort((a, b) => b.d2 - a.d2)

    for (let i = 0; i < activeFaces.length; i++) {
      const fObj = activeFaces[i]
      const c = FACES[fObj.f].c

      let allBehind = true
      let allFront = true
      for (let v = 0; v < 4; v++) {
        const wx = fObj.x + c[v * 3] - px
        const wy = fObj.y + c[v * 3 + 1] - py
        const wz = fObj.z + c[v * 3 + 2] - pz

        const vz = wx * fx + wy * fy + wz * fz
        const vx = wx * rx + wz * rz
        const vy = wx * ux + wy * uy + wz * uz

        camX[v] = vx
        camY[v] = vy
        camZ[v] = vz
        if (vz >= NEAR) allBehind = false
        else allFront = false
      }
      if (allBehind) continue

      let pts
      let ptCount = 4
      if (allFront) {
        for (let v = 0; v < 4; v++) {
          const invZ = focal / camZ[v]
          poly4[v].x = Math.round(HALF_W + camX[v] * invZ)
          poly4[v].y = Math.round(HALF_H - camY[v] * invZ)
        }
        pts = poly4
      } else {
        let outCount = 0
        for (let v = 0; v < 4; v++) {
          const next = (v + 1) & 3
          const z1 = camZ[v]
          const z2 = camZ[next]
          const in1 = z1 >= NEAR
          const in2 = z2 >= NEAR

          if (in1) {
            clipX[outCount] = camX[v]; clipY[outCount] = camY[v]; clipZ[outCount] = z1; outCount++
          }
          if (in1 !== in2) {
            const t = (NEAR - z1) / (z2 - z1)
            clipX[outCount] = camX[v] + (camX[next] - camX[v]) * t
            clipY[outCount] = camY[v] + (camY[next] - camY[v]) * t
            clipZ[outCount] = NEAR
            outCount++
          }
        }
        if (outCount < 3) continue
        ptCount = outCount
        pts = outCount === 3 ? poly3 : outCount === 4 ? poly4 : poly5
        for (let v = 0; v < outCount; v++) {
          const invZ = focal / clipZ[v]
          pts[v].x = Math.round(HALF_W + clipX[v] * invZ)
          pts[v].y = Math.round(HALF_H - clipY[v] * invZ)
        }
      }

      // 2D viewport bounds + sub-pixel cull (skip faces off-screen or invisible)
      let pMinX = pts[0].x
      let pMaxX = pts[0].x
      let pMinY = pts[0].y
      let pMaxY = pts[0].y
      for (let v = 1; v < ptCount; v++) {
        const pxv = pts[v].x
        const pyv = pts[v].y
        if (pxv < pMinX) pMinX = pxv
        if (pxv > pMaxX) pMaxX = pxv
        if (pyv < pMinY) pMinY = pyv
        if (pyv > pMaxY) pMaxY = pyv
      }
      if (pMaxX < 0 || pMinX > SCREEN_W || pMaxY < 0 || pMinY > VIEW_H) continue
      if (pMaxX - pMinX < 2 && pMaxY - pMinY < 2) continue

      canvas.drawPoly({ data_array: pts, color: fObj.color })

      if (fObj.isTarget) {
        canvas.setPaint({ color: 0xffffff, line_width: 2 })
        canvas.strokePoly({ data_array: pts, color: 0xffffff })
      } else if (showOutlines && fObj.d2 < 25) {
        canvas.setPaint({ color: fObj.edge, line_width: 1 })
        canvas.strokePoly({ data_array: pts, color: fObj.edge })
      }
    }

    canvas.setPaint({ color: 0xffffff, line_width: 2 })
    canvas.drawLine({ x1: HALF_W - 8, y1: HALF_H, x2: HALF_W + 8, y2: HALF_H, color: 0xffffff })
    canvas.drawLine({ x1: HALF_W, y1: HALF_H - 8, x2: HALF_W, y2: HALF_H + 8, color: 0xffffff })

    canvas.drawText({
      x: 10, y: 8, text_size: 16, color: 0x111111,
      text: `${BLOCK_NAMES[s.selectedBlock]} | ${s.placeMode ? 'PLACE' : 'BREAK'}`
    })
  },

  onDestroy() {
    this.stopPhysics()
    this.saveCurrentWorld()
    if (this.state.gestureCb) {
      offGesture({ callback: this.state.gestureCb })
    }
  }
})
