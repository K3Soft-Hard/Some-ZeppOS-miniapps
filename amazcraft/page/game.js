import { createWidget, widget, event, setStatusBarVisible, prop, align } from '@zos/ui'
import { back } from '@zos/router'
import { onGesture, offGesture, GESTURE_RIGHT, GESTURE_LEFT, GESTURE_UP, GESTURE_DOWN } from '@zos/interaction'
import {
  WX, WY, WZ, AIR, GRASS,
  loadConfig, loadWorldData, saveWorldData, generateRandomWorldArray
} from '../utils/storage'

const SCREEN_W = 390
const SCREEN_H = 450
const VIEW_H = 380
const HALF_W = SCREEN_W * 0.5
const HALF_H = VIEW_H * 0.5
const NEAR = 0.25
const MAX_REACH = 4.8
const EYE_H = 1.45
const PLAYER_R = 0.28

const BLOCK_NAMES = [
  'Air', 'Grass', 'Dirt', 'Stone', 'Wood', 'Leaves',
  'Brick', 'Sand', 'Cobble', 'Planks', 'Glass', 'Gold', 'Obsidian'
]

const BLOCK_COLORS = [
  null,
  [0x5db946, 0x6f4a2b, 0x4f8c39, 0x427530, 0x3b662b],
  [0x8b5a2b, 0x5a391b, 0x7a4f25, 0x69431f, 0x4d3015],
  [0x9a9ea4, 0x5d6066, 0x858990, 0x71757b, 0x52565c],
  [0xa47a4b, 0x6c4c2a, 0x6e4a29, 0x5a3c20, 0x3e2814],
  [0x3e8f3b, 0x225620, 0x32782f, 0x2a6628, 0x1e4a1c],
  [0xb85242, 0x722d22, 0xa24436, 0x8a382c, 0x5c241b],
  [0xe2d08e, 0xa8975f, 0xcfbc7c, 0xb8a66a, 0x91814f],
  [0x7a7e85, 0x484b50, 0x686c73, 0x575a60, 0x3c3e42],
  [0xc79c5e, 0x876739, 0xb0874e, 0x997441, 0x6e522b],
  [0x9ee6f5, 0x6bb8c9, 0x89d6e8, 0x75c4d6, 0x4fa3b8],
  [0xf5cc3b, 0xb08d19, 0xdeb528, 0xc79f1e, 0x8a6d0f],
  [0x3a284d, 0x1a1024, 0x2d1e3d, 0x231630, 0x120a1a]
]

const SKY_COLOR = 0x7bc2f5
const HORIZON_COLOR = 0x447536

// Ultra-lean face budgets for 2-5+ FPS on early 32 MB Bip 6
const QUALITY_DISTS = [2.6, 3.2, 4.0, 5.0]
const QUALITY_MAX_FACES = [14, 24, 36, 54]
const SENS_VALS = [0.009, 0.014, 0.020]

const MAX_MESH = 1200
const meshX = new Uint8Array(MAX_MESH)
const meshY = new Uint8Array(MAX_MESH)
const meshZ = new Uint8Array(MAX_MESH)
const meshF = new Uint8Array(MAX_MESH)
const meshCX = new Float32Array(MAX_MESH)
const meshCY = new Float32Array(MAX_MESH)
const meshCZ = new Float32Array(MAX_MESH)
const meshColor = new Int32Array(MAX_MESH)
const meshEdge = new Int32Array(MAX_MESH)
let meshCount = 0

const POOL_SIZE = 60
const facePool = []
for (let i = 0; i < POOL_SIZE; i++) {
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
const FNX = [0, 0, 0, 0, 1, -1]
const FNY = [1, -1, 0, 0, 0, 0]
const FNZ = [0, 0, 1, -1, 0, 0]

Page({
  state: {
    worldId: null,
    world: null,
    cfg: { quality: 1, outlines: 0, fov: 0, sens: 1 },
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
    statusLabel: null,
    modeBtn: null,
    invBtn: null,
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

  onInit(params) {
    this.state.cfg = loadConfig()
    let id = getApp().globalData.currentWorldId
    try {
      if (params) {
        const p = typeof params === 'string' ? JSON.parse(params) : params
        if (p && p.id) id = p.id
      }
    } catch (e) {}

    this.state.worldId = id
    let loaded = id ? loadWorldData(id) : null
    if (!loaded) {
      loaded = generateRandomWorldArray()
      if (id) saveWorldData(id, loaded)
    }
    this.state.world = loaded
    this.rebuildMesh()
    this.state.px = 2.5
    this.state.pz = 2.5
    this.state.py = this.getGroundY(2, 2) + EYE_H
    this.state.vy = 0
    this.state.onGround = true

    this.state.gestureCb = (evt) => {
      if (evt === GESTURE_RIGHT || evt === GESTURE_LEFT || evt === GESTURE_UP || evt === GESTURE_DOWN) {
        return true
      }
      return true
    }
    onGesture({ callback: this.state.gestureCb })
  },

  getBlock(x, y, z) {
    if (x < 0 || x >= WX || y < 0 || y >= WY || z < 0 || z >= WZ) return AIR
    return this.state.world[(y * WZ + z) * WX + x]
  },

  setBlock(x, y, z, id) {
    if (x < 0 || x >= WX || y < 0 || y >= WY || z < 0 || z >= WZ) return
    this.state.world[(y * WZ + z) * WX + x] = id
    this.rebuildMesh()
  },

  // Precompute ONLY exposed faces in flat typed arrays (0 neighbor lookups during render!)
  rebuildMesh() {
    meshCount = 0
    const world = this.state.world
    if (!world) return
    for (let y = 0; y < WY; y++) {
      const yOff = y * WZ
      for (let z = 0; z < WZ; z++) {
        const yzOff = (yOff + z) * WX
        for (let x = 0; x < WX; x++) {
          const b = world[yzOff + x]
          if (b === AIR) continue
          const colors = BLOCK_COLORS[b]
          for (let fi = 0; fi < 6; fi++) {
            const nx = x + FNX[fi]
            const ny = y + FNY[fi]
            const nz = z + FNZ[fi]
            if (nx >= 0 && nx < WX && ny >= 0 && ny < WY && nz >= 0 && nz < WZ) {
              if (world[(ny * WZ + nz) * WX + nx] !== AIR) continue
            }
            if (meshCount >= MAX_MESH) return
            const idx = meshCount++
            meshX[idx] = x
            meshY[idx] = y
            meshZ[idx] = z
            meshF[idx] = fi
            meshCX[idx] = x + 0.5 + FNX[fi] * 0.5
            meshCY[idx] = y + 0.5 + FNY[fi] * 0.5
            meshCZ[idx] = z + 0.5 + FNZ[fi] * 0.5
            meshColor[idx] = colors[FACES[fi].shade]
            meshEdge[idx] = colors[4]
          }
        }
      }
    }
  },

  getGroundY(x, z) {
    for (let y = WY - 1; y >= 0; y--) {
      if (this.getBlock(x, y, z) !== AIR) return y + 1
    }
    return 0
  },

  persist() {
    if (this.state.worldId && this.state.world) {
      saveWorldData(this.state.worldId, this.state.world)
    }
  },

  build() {
    setStatusBarVisible(false)

    // Full-screen 390x380 3D Viewport Canvas (no side bars!)
    const canvas = createWidget(widget.CANVAS, {
      x: 0, y: 0, w: SCREEN_W, h: VIEW_H
    })
    this.state.canvas = canvas

    // Static native crosshair overlay
    createWidget(widget.FILL_RECT, {
      x: HALF_W - 7, y: HALF_H - 1, w: 14, h: 2, color: 0xffffff
    })
    createWidget(widget.FILL_RECT, {
      x: HALF_W - 1, y: HALF_H - 7, w: 2, h: 14, color: 0xffffff
    })

    // Compact top status label
    this.state.statusLabel = createWidget(widget.TEXT, {
      x: 10, y: 6, w: 220, h: 24,
      text_size: 16, color: 0x111111,
      text: 'Grass | BREAK'
    })

    canvas.addEventListener(event.CLICK_DOWN, (info) => {
      if (this.state.invOpen) return
      this.state.dragActive = true
      this.state.dragMoved = false
      this.state.dragStartX = info.x
      this.state.dragStartY = info.y
      this.state.lastX = info.x
      this.state.lastY = info.y
    })

    canvas.addEventListener(event.MOVE, (info) => {
      if (!this.state.dragActive || this.state.invOpen) return
      const dx = info.x - this.state.lastX
      const dy = info.y - this.state.lastY
      this.state.lastX = info.x
      this.state.lastY = info.y

      if (!this.state.dragMoved) {
        const tx = info.x - this.state.dragStartX
        const ty = info.y - this.state.dragStartY
        if (tx * tx + ty * ty > 49) this.state.dragMoved = true
      }

      if (this.state.dragMoved && (dx !== 0 || dy !== 0)) {
        const sens = SENS_VALS[this.state.cfg.sens]
        this.state.yaw += dx * sens
        this.state.pitch -= dy * (sens * 1.1)
        if (this.state.pitch > 1.52) this.state.pitch = 1.52
        if (this.state.pitch < -1.52) this.state.pitch = -1.52

        const now = Date.now()
        if (now - this.state.lastRenderTime >= 85) {
          this.state.lastRenderTime = now
          this.render(true)
        }
      }
    })

    canvas.addEventListener(event.CLICK_UP, () => {
      if (this.state.invOpen) return
      if (this.state.dragActive) {
        if (!this.state.dragMoved) this.doAction()
        else this.render(false)
      }
      this.state.dragActive = false
    })

    // Bottom 4-button action bar (y = 380..450)
    createWidget(widget.FILL_RECT, {
      x: 0, y: VIEW_H, w: SCREEN_W, h: SCREEN_H - VIEW_H, color: 0x1e1e1e
    })

    const btnY = 388
    const btnH = 52

    createWidget(widget.BUTTON, {
      x: 12, y: btnY, w: 84, h: btnH, radius: 10,
      normal_color: 0x3a3f47, press_color: 0x5c6470,
      text: 'FWD', text_size: 20, color: 0xffffff,
      click_func: () => this.moveForward(0.65)
    })

    createWidget(widget.BUTTON, {
      x: 106, y: btnY, w: 84, h: btnH, radius: 10,
      normal_color: 0x3a6a9c, press_color: 0x5390d0,
      text: 'JMP', text_size: 20, color: 0xffffff,
      click_func: () => this.jump()
    })

    this.state.modeBtn = createWidget(widget.BUTTON, {
      x: 200, y: btnY, w: 88, h: btnH, radius: 10,
      normal_color: 0xb84a39, press_color: 0xe0604c,
      text: 'BREAK', text_size: 18, color: 0xffffff,
      click_func: () => {
        this.state.placeMode = !this.state.placeMode
        this.updateHudLabels()
      }
    })

    this.state.invBtn = createWidget(widget.BUTTON, {
      x: 298, y: btnY, w: 80, h: btnH, radius: 10,
      normal_color: BLOCK_COLORS[this.state.selectedBlock][0],
      press_color: 0xffffff,
      text: 'INV', text_size: 18, color: 0xffffff,
      click_func: () => this.openInventory()
    })

    this.buildInventoryOverlay()
    this.render(false)
  },

  updateHudLabels() {
    this.state.modeBtn.setProperty(prop.MORE, {
      text: this.state.placeMode ? 'PLACE' : 'BREAK',
      normal_color: this.state.placeMode ? 0x3d8f44 : 0xb84a39,
      press_color: this.state.placeMode ? 0x55b85e : 0xe0604c
    })
    this.state.statusLabel.setProperty(
      prop.TEXT,
      BLOCK_NAMES[this.state.selectedBlock] + ' | ' + (this.state.placeMode ? 'PLACE' : 'BREAK')
    )
  },

  buildInventoryOverlay() {
    const list = this.state.invWidgets
    list.push(createWidget(widget.FILL_RECT, {
      x: 0, y: 0, w: SCREEN_W, h: SCREEN_H, color: 0x16181c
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

    for (let id = 1; id <= 12; id++) {
      const idx = id - 1
      const x = 12 + (idx % cols) * (cellW + gapX)
      const y = 56 + Math.floor(idx / cols) * (cellH + gapY)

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
          this.updateHudLabels()
          this.state.invBtn.setProperty(prop.MORE, { normal_color: BLOCK_COLORS[id][0] })
          this.closeInventory()
        }
      }))
    }

    list.push(createWidget(widget.BUTTON, {
      x: 12, y: 384, w: SCREEN_W - 24, h: 52, radius: 10,
      normal_color: 0x2e6b9e, press_color: 0x468ec9,
      text: 'SAVE & QUIT', text_size: 20, color: 0xffffff,
      click_func: () => {
        this.persist()
        back()
      }
    }))

    for (let i = 0; i < list.length; i++) {
      list[i].setProperty(prop.VISIBLE, false)
    }
  },

  openInventory() {
    this.state.invOpen = true
    for (let i = 0; i < this.state.invWidgets.length; i++) {
      this.state.invWidgets[i].setProperty(prop.VISIBLE, true)
    }
  },

  closeInventory() {
    this.state.invOpen = false
    for (let i = 0; i < this.state.invWidgets.length; i++) {
      this.state.invWidgets[i].setProperty(prop.VISIBLE, false)
    }
    this.render(false)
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
    this.render(false)
  },

  jump() {
    if (!this.state.onGround) return
    this.state.vy = 0.50
    this.state.onGround = false
    this.startPhysicsIfNeeded()
  },

  startPhysicsIfNeeded() {
    const s = this.state
    if (s.physicsTimer !== null) return
    if (s.onGround) {
      if (!this.collides(s.px, s.py - 0.08, s.pz) && s.py - EYE_H > 0.1) s.onGround = false
      else return
    }
    s.physicsTimer = setInterval(() => this.stepPhysics(), 110)
  },

  stopPhysics() {
    if (this.state.physicsTimer !== null) {
      clearInterval(this.state.physicsTimer)
      this.state.physicsTimer = null
    }
  },

  stepPhysics() {
    const s = this.state
    s.vy -= 0.10
    if (s.vy < -0.5) s.vy = -0.5
    const ny = s.py + s.vy
    if (s.vy < 0) {
      if (this.collides(s.px, ny, s.pz) || ny - EYE_H < 0) {
        const footBlock = Math.floor(ny - EYE_H + 0.01)
        s.py = Math.max(footBlock + 1, 0) + EYE_H
        s.vy = 0
        s.onGround = true
        this.stopPhysics()
        this.render(false)
        return
      } else {
        s.py = ny
      }
    } else {
      if (this.collides(s.px, ny, s.pz) || ny > WY + 2) s.vy = 0
      else s.py = ny
    }
    this.render(true)
  },

  doAction() {
    const t = this.state.target
    if (!t) return
    if (!this.state.placeMode) {
      if (this.getBlock(t.x, t.y, t.z) !== AIR) {
        this.setBlock(t.x, t.y, t.z, AIR)
        this.persist()
        this.startPhysicsIfNeeded()
        this.render(false)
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
      this.persist()
      this.render(false)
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
    let nx = 0, ny = 0, nz = 0

    for (let i = 0; i < 16 && dist <= MAX_REACH; i++) {
      if (this.getBlock(x, y, z) !== AIR && i > 0) return { x, y, z, nx, ny, nz }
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

  render(fastMode) {
    const canvas = this.state.canvas
    if (!canvas || this.state.invOpen) return
    const s = this.state
    const px = s.px, py = s.py, pz = s.pz

    const focal = s.cfg.fov ? 200 : 245
    const rDist = fastMode ? 3.2 : QUALITY_DISTS[s.cfg.quality]
    const rDistSq = rDist * rDist
    const maxFaces = fastMode ? 20 : QUALITY_MAX_FACES[s.cfg.quality]
    const showOutlines = !fastMode && s.cfg.outlines === 1

    const sinY = Math.sin(s.yaw), cosY = Math.cos(s.yaw)
    const sinP = Math.sin(s.pitch), cosP = Math.cos(s.pitch)

    const fx = sinY * cosP, fy = sinP, fz = cosY * cosP
    const rx = cosY, rz = -sinY
    const ux = -sinY * sinP, uy = cosP, uz = -cosY * sinP

    const target = fastMode ? null : this.raycast(fx, fy, fz)
    if (!fastMode) s.target = target

    const horizonY = Math.max(0, Math.min(VIEW_H, Math.round(HALF_H + Math.tan(s.pitch) * focal)))
    canvas.drawRect({ x1: 0, y1: 0, x2: SCREEN_W, y2: horizonY, color: SKY_COLOR })
    if (horizonY < VIEW_H) {
      canvas.drawRect({ x1: 0, y1: horizonY, x2: SCREEN_W, y2: VIEW_H, color: HORIZON_COLOR })
    }

    let faceCount = 0
    activeFaces.length = 0

    const tanH = (HALF_W / focal) + 0.12
    const tanV = (HALF_H / focal) + 0.12
    const hasTgt = target !== null
    const tx = hasTgt ? target.x : -1
    const ty = hasTgt ? target.y : -1
    const tz = hasTgt ? target.z : -1
    const tnx = hasTgt ? target.nx : 0
    const tny = hasTgt ? target.ny : 0
    const tnz = hasTgt ? target.nz : 0

    // Single-pass culling over precomputed exposed faces (zero neighbor lookups!)
    for (let k = 0; k < meshCount; k++) {
      const fdx = meshCX[k] - px
      const fdy = meshCY[k] - py
      const fdz = meshCZ[k] - pz

      const fi = meshF[k]
      // 1. Fast back-face cull (eliminates ~50% of all faces immediately!)
      if (fdx * FNX[fi] + fdy * FNY[fi] + fdz * FNZ[fi] >= 0) continue

      // 2. Distance cull
      const d2 = fdx * fdx + fdy * fdy + fdz * fdz
      if (d2 > rDistSq) continue

      // 3. Camera-space depth & frustum cull
      const cz = fdx * fx + fdy * fy + fdz * fz
      if (cz < -0.65) continue
      if (cz > 0.75) {
        const cx = fdx * rx + fdz * rz
        if (cx > cz * tanH + 0.85 || cx < -(cz * tanH + 0.85)) continue
        const cy = fdx * ux + fdy * uy + fdz * uz
        if (cy > cz * tanV + 0.85 || cy < -(cz * tanV + 0.85)) continue
      }

      const fObj = facePool[faceCount++]
      const bx = meshX[k], by = meshY[k], bz = meshZ[k]
      fObj.x = bx; fObj.y = by; fObj.z = bz; fObj.f = fi
      fObj.d2 = d2
      fObj.color = meshColor[k]
      fObj.edge = meshEdge[k]
      fObj.isTarget = hasTgt && bx === tx && by === ty && bz === tz && FNX[fi] === tnx && FNY[fi] === tny && FNZ[fi] === tnz
      activeFaces.push(fObj)
      if (faceCount >= maxFaces) break
    }

    // Fast in-place insertion sort (far -> near, zero closure allocation in QuickJS!)
    for (let i = 1; i < faceCount; i++) {
      const cur = activeFaces[i]
      const curD = cur.d2
      let j = i - 1
      while (j >= 0 && activeFaces[j].d2 < curD) {
        activeFaces[j + 1] = activeFaces[j]
        j--
      }
      activeFaces[j + 1] = cur
    }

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
        camX[v] = wx * rx + wz * rz
        camY[v] = wx * ux + wy * uy + wz * uz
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
          const z1 = camZ[v], z2 = camZ[next]
          const in1 = z1 >= NEAR, in2 = z2 >= NEAR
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

      let pMinX = pts[0].x, pMaxX = pts[0].x, pMinY = pts[0].y, pMaxY = pts[0].y
      for (let v = 1; v < ptCount; v++) {
        const pxv = pts[v].x, pyv = pts[v].y
        if (pxv < pMinX) pMinX = pxv
        if (pxv > pMaxX) pMaxX = pxv
        if (pyv < pMinY) pMinY = pyv
        if (pyv > pMaxY) pMaxY = pyv
      }
      if (pMaxX < 0 || pMinX > SCREEN_W || pMaxY < 0 || pMinY > VIEW_H) continue
      if (pMaxX - pMinX < 3 && pMaxY - pMinY < 3) continue

      canvas.drawPoly({ data_array: pts, color: fObj.color })

      if (fObj.isTarget) {
        canvas.setPaint({ color: 0xffffff, line_width: 2 })
        canvas.strokePoly({ data_array: pts, color: 0xffffff })
      } else if (showOutlines && fObj.d2 < 16) {
        canvas.setPaint({ color: fObj.edge, line_width: 1 })
        canvas.strokePoly({ data_array: pts, color: fObj.edge })
      }
    }
  },

  onDestroy() {
    this.stopPhysics()
    this.persist()
    if (this.state.gestureCb) offGesture({ callback: this.state.gestureCb })
  }
})
