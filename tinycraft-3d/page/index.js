import { createWidget, widget, event, setStatusBarVisible, prop } from '@zos/ui'

// --- Screen & Viewport constants (Amazfit Bip 6: 390 x 450) ---
const SCREEN_W = 390
const VIEW_H = 340
const HALF_W = SCREEN_W * 0.5
const HALF_H = VIEW_H * 0.5
const FOCAL = 250
const NEAR = 0.2

// --- World dimensions: 12 x 8 x 12 = 1152 bytes (1.1 KB!) ---
const WX = 12
const WY = 8
const WZ = 12
const RENDER_DIST_SQ = 7.5 * 7.5
const MAX_REACH = 5.5
const EYE_H = 1.45
const PLAYER_R = 0.28

// Block IDs
const AIR = 0
const GRASS = 1
const DIRT = 2
const STONE = 3
const WOOD = 4
const LEAVES = 5
const BRICK = 6
const SAND = 7

// Precomputed shaded RGB colors per block: [top, bottom, +Z/-Z, +X/-X, edge]
const BLOCK_COLORS = [
  null,
  [0x5db946, 0x6f4a2b, 0x4f8c39, 0x427530, 0x3b662b], // 1: Grass
  [0x8b5a2b, 0x5a391b, 0x7a4f25, 0x69431f, 0x4d3015], // 2: Dirt
  [0x9a9ea4, 0x5d6066, 0x858990, 0x71757b, 0x52565c], // 3: Stone
  [0xa47a4b, 0x6c4c2a, 0x6e4a29, 0x5a3c20, 0x3e2814], // 4: Wood
  [0x3e8f3b, 0x225620, 0x32782f, 0x2a6628, 0x1e4a1c], // 5: Leaves
  [0xb85242, 0x722d22, 0xa24436, 0x8a382c, 0x5c241b], // 6: Brick
  [0xe2d08e, 0xa8975f, 0xcfbc7c, 0xb8a66a, 0x91814f]  // 7: Sand
]

// Hotbar choices (6 blocks)
const HOTBAR = [GRASS, DIRT, STONE, WOOD, BRICK, LEAVES]
const HOTBAR_COLORS = [0x5db946, 0x8b5a2b, 0x9a9ea4, 0x7e552f, 0xb85242, 0x3e8f3b]

// 6 cube faces: neighbor offset, 4 corner offsets (CCW from outside), shade index
const FACES = [
  { nx: 0, ny: 1, nz: 0, shade: 0, c: [0, 1, 0,  1, 1, 0,  1, 1, 1,  0, 1, 1] },  // +Y top
  { nx: 0, ny: -1, nz: 0, shade: 1, c: [0, 0, 1,  1, 0, 1,  1, 0, 0,  0, 0, 0] }, // -Y bottom
  { nx: 0, ny: 0, nz: 1, shade: 2, c: [0, 0, 1,  0, 1, 1,  1, 1, 1,  1, 0, 1] },  // +Z south
  { nx: 0, ny: 0, nz: -1, shade: 2, c: [1, 0, 0,  1, 1, 0,  0, 1, 0,  0, 0, 0] }, // -Z north
  { nx: 1, ny: 0, nz: 0, shade: 3, c: [1, 0, 1,  1, 1, 1,  1, 1, 0,  1, 0, 0] },  // +X east
  { nx: -1, ny: 0, nz: 0, shade: 3, c: [0, 0, 0,  0, 1, 0,  0, 1, 1,  0, 0, 1] }  // -X west
]

const SKY_COLOR = 0x7bc2f5
const HORIZON_COLOR = 0x4b7d3b
const VOID_COLOR = 0x2f5425

// Pre-allocated face pool to keep GC pressure near zero on 32 MB RAM Bip 6
const MAX_FACES = 420
const facePool = []
for (let i = 0; i < MAX_FACES; i++) {
  facePool.push({ x: 0, y: 0, z: 0, f: 0, d2: 0, color: 0, edge: 0, isTarget: false })
}
const activeFaces = []

// Pre-allocated camera-space & clipped polygon buffers
const camX = new Float32Array(4)
const camY = new Float32Array(4)
const camZ = new Float32Array(4)
const clipX = new Float32Array(5)
const clipY = new Float32Array(5)
const clipZ = new Float32Array(5)
const polyPts = [
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 0, y: 0 }
]

Page({
  state: {
    world: null,
    px: 2.2,
    py: 3.45,
    pz: 2.2,
    vy: 0,
    yaw: 0.72,
    pitch: -0.22,
    onGround: true,
    placeMode: false,
    hotbarIdx: 0,
    target: null,
    canvas: null,
    modeBtn: null,
    slotBorders: [],
    physicsTimer: null,
    dragActive: false,
    dragMoved: false,
    dragStartX: 0,
    dragStartY: 0,
    lastX: 0,
    lastY: 0
  },

  onInit() {
    this.state.world = new Uint8Array(WX * WY * WZ)
    this.generateWorld()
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

  generateWorld() {
    const w = this.state.world
    w.fill(AIR)

    for (let x = 0; x < WX; x++) {
      for (let z = 0; z < WZ; z++) {
        this.setBlock(x, 0, z, STONE)
        // Rolling corner hill for classic Minecraft feel
        let h = 1
        if (x >= 7 && z >= 7) h = 2
        if (x >= 9 && z >= 9) h = 3
        for (let y = 1; y < h; y++) {
          this.setBlock(x, y, z, DIRT)
        }
        this.setBlock(x, h, z, GRASS)
      }
    }

    // Small sandy patch
    this.setBlock(4, 1, 7, SAND)
    this.setBlock(5, 1, 7, SAND)
    this.setBlock(4, 1, 8, SAND)
    this.setBlock(5, 1, 8, SAND)

    // Simple brick starter wall + stone accent
    this.setBlock(5, 2, 4, BRICK)
    this.setBlock(6, 2, 4, BRICK)
    this.setBlock(5, 3, 4, BRICK)
    this.setBlock(7, 2, 5, STONE)

    // Grounded oak trees (auto-placed on top of ground so they never float)
    this.placeTree(8, 3)
    this.placeTree(3, 7)

    // Spawn facing the brick wall, hill, sand, and trees
    this.state.px = 2.2
    this.state.pz = 2.2
    this.state.py = this.getGroundY(2, 2) + EYE_H
    this.state.vy = 0
    this.state.yaw = 0.72
    this.state.pitch = -0.22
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

    // 3D Viewport Canvas
    const canvas = createWidget(widget.CANVAS, {
      x: 0,
      y: 0,
      w: SCREEN_W,
      h: VIEW_H
    })
    this.state.canvas = canvas

    // Touch look + tap to mine/place
    canvas.addEventListener(event.CLICK_DOWN, (info) => {
      this.state.dragActive = true
      this.state.dragMoved = false
      this.state.dragStartX = info.x
      this.state.dragStartY = info.y
      this.state.lastX = info.x
      this.state.lastY = info.y
    })

    canvas.addEventListener(event.MOVE, (info) => {
      if (!this.state.dragActive) return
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
        this.state.yaw += dx * 0.012
        this.state.pitch -= dy * 0.01
        if (this.state.pitch > 1.05) this.state.pitch = 1.05
        if (this.state.pitch < -1.05) this.state.pitch = -1.05
        this.render()
      }
    })

    canvas.addEventListener(event.CLICK_UP, () => {
      if (this.state.dragActive && !this.state.dragMoved) {
        this.doAction()
      }
      this.state.dragActive = false
    })

    // HUD background panel
    createWidget(widget.FILL_RECT, {
      x: 0,
      y: VIEW_H,
      w: SCREEN_W,
      h: 450 - VIEW_H,
      color: 0x1e1e1e
    })

    // Hotbar row (y = 346, height = 28)
    const slotW = 48
    const slotGap = 8
    const hotbarStartX = 31
    for (let i = 0; i < HOTBAR.length; i++) {
      const sx = hotbarStartX + i * (slotW + slotGap)
      const border = createWidget(widget.FILL_RECT, {
        x: sx - 2,
        y: 344,
        w: slotW + 4,
        h: 32,
        radius: 6,
        color: i === 0 ? 0xffffff : 0x333333
      })
      this.state.slotBorders.push(border)

      createWidget(widget.BUTTON, {
        x: sx,
        y: 346,
        w: slotW,
        h: 28,
        radius: 4,
        normal_color: HOTBAR_COLORS[i],
        press_color: 0xffffff,
        text: '',
        click_func: () => {
          this.selectSlot(i)
        }
      })
    }

    // Bottom controls row (y = 384, height = 54)
    const btnY = 384
    const btnH = 54

    createWidget(widget.BUTTON, {
      x: 10,
      y: btnY,
      w: 50,
      h: btnH,
      radius: 10,
      normal_color: 0x3a3f47,
      press_color: 0x5c6470,
      text: '◄',
      text_size: 22,
      color: 0xffffff,
      click_func: () => this.move(0, -0.55)
    })

    createWidget(widget.BUTTON, {
      x: 66,
      y: btnY,
      w: 50,
      h: btnH,
      radius: 10,
      normal_color: 0x3a3f47,
      press_color: 0x5c6470,
      text: '▲',
      text_size: 22,
      color: 0xffffff,
      click_func: () => this.move(0.55, 0)
    })

    createWidget(widget.BUTTON, {
      x: 122,
      y: btnY,
      w: 50,
      h: btnH,
      radius: 10,
      normal_color: 0x3a3f47,
      press_color: 0x5c6470,
      text: '▼',
      text_size: 22,
      color: 0xffffff,
      click_func: () => this.move(-0.55, 0)
    })

    createWidget(widget.BUTTON, {
      x: 178,
      y: btnY,
      w: 50,
      h: btnH,
      radius: 10,
      normal_color: 0x3a3f47,
      press_color: 0x5c6470,
      text: '►',
      text_size: 22,
      color: 0xffffff,
      click_func: () => this.move(0, 0.55)
    })

    // Mine / Place toggle
    this.state.modeBtn = createWidget(widget.BUTTON, {
      x: 240,
      y: btnY,
      w: 76,
      h: btnH,
      radius: 10,
      normal_color: 0xb84a39,
      press_color: 0xe0604c,
      text: 'MINE',
      text_size: 18,
      color: 0xffffff,
      click_func: () => {
        this.state.placeMode = !this.state.placeMode
        this.state.modeBtn.setProperty(prop.MORE, {
          text: this.state.placeMode ? 'PLACE' : 'MINE',
          normal_color: this.state.placeMode ? 0x3d8f44 : 0xb84a39,
          press_color: this.state.placeMode ? 0x55b85e : 0xe0604c
        })
        this.render()
      }
    })

    // Jump button
    createWidget(widget.BUTTON, {
      x: 322,
      y: btnY,
      w: 58,
      h: btnH,
      radius: 10,
      normal_color: 0x3a6a9c,
      press_color: 0x5390d0,
      text: 'JMP',
      text_size: 18,
      color: 0xffffff,
      click_func: () => this.jump()
    })

    // Initial frame
    this.render()
  },

  selectSlot(i) {
    const oldIdx = this.state.hotbarIdx
    if (oldIdx === i) return
    this.state.slotBorders[oldIdx].setProperty(prop.COLOR, 0x333333)
    this.state.slotBorders[i].setProperty(prop.COLOR, 0xffffff)
    this.state.hotbarIdx = i
    // Auto-switch to place mode when picking a block
    if (!this.state.placeMode) {
      this.state.placeMode = true
      this.state.modeBtn.setProperty(prop.MORE, {
        text: 'PLACE',
        normal_color: 0x3d8f44,
        press_color: 0x55b85e
      })
    }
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

  move(fwdAmt, rightAmt) {
    const s = this.state
    const sy = Math.sin(s.yaw)
    const cy = Math.cos(s.yaw)
    const dx = sy * fwdAmt + cy * rightAmt
    const dz = cy * fwdAmt - sy * rightAmt

    const nx = s.px + dx
    const nz = s.pz + dz

    if (nx > 0.3 && nx < WX - 0.3 && !this.collides(nx, s.py, s.pz)) {
      s.px = nx
    }
    if (nz > 0.3 && nz < WZ - 0.3 && !this.collides(s.px, s.py, nz)) {
      s.pz = nz
    }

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
    s.physicsTimer = setInterval(() => {
      this.stepPhysics()
    }, 55)
  },

  stopPhysics() {
    if (this.state.physicsTimer !== null) {
      clearInterval(this.state.physicsTimer)
      this.state.physicsTimer = null
    }
  },

  stepPhysics() {
    const s = this.state
    s.vy -= 0.055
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
      if (this.collides(s.px, ny, s.pz) || ny > WY + 2) {
        s.vy = 0
      } else {
        s.py = ny
      }
    }
    this.render()
  },

  doAction() {
    const t = this.state.target
    if (!t) return

    if (!this.state.placeMode) {
      if (this.getBlock(t.x, t.y, t.z) !== AIR) {
        this.setBlock(t.x, t.y, t.z, AIR)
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

      this.setBlock(bx, by, bz, HOTBAR[this.state.hotbarIdx])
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

    for (let i = 0; i < 24 && dist <= MAX_REACH; i++) {
      if (this.getBlock(x, y, z) !== AIR && i > 0) {
        return { x, y, z, nx, ny, nz }
      }
      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) {
          x += stepX
          dist = tMaxX
          tMaxX += tDeltaX
          nx = -stepX
          ny = 0
          nz = 0
        } else {
          z += stepZ
          dist = tMaxZ
          tMaxZ += tDeltaZ
          nx = 0
          ny = 0
          nz = -stepZ
        }
      } else {
        if (tMaxY < tMaxZ) {
          y += stepY
          dist = tMaxY
          tMaxY += tDeltaY
          nx = 0
          ny = -stepY
          nz = 0
        } else {
          z += stepZ
          dist = tMaxZ
          tMaxZ += tDeltaZ
          nx = 0
          ny = 0
          nz = -stepZ
        }
      }
    }
    return null
  },

  render() {
    const canvas = this.state.canvas
    if (!canvas) return
    const s = this.state
    const px = s.px
    const py = s.py
    const pz = s.pz

    const sinY = Math.sin(s.yaw)
    const cosY = Math.cos(s.yaw)
    const sinP = Math.sin(s.pitch)
    const cosP = Math.cos(s.pitch)

    const fx = sinY * cosP
    const fy = sinP
    const fz = cosY * cosP

    const rx = cosY
    const ry = 0
    const rz = -sinY

    const ux = -sinY * sinP
    const uy = cosP
    const uz = -cosY * sinP

    const target = this.raycast(fx, fy, fz)
    s.target = target

    // Background sky + distant horizon band
    const horizonY = Math.max(0, Math.min(VIEW_H, Math.round(HALF_H + Math.tan(s.pitch) * FOCAL)))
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

    const minX = Math.max(0, Math.floor(px - 7))
    const maxX = Math.min(WX - 1, Math.ceil(px + 7))
    const minZ = Math.max(0, Math.floor(pz - 7))
    const maxZ = Math.min(WZ - 1, Math.ceil(pz + 7))

    for (let x = minX; x <= maxX; x++) {
      const dxC = x + 0.5 - px
      for (let z = minZ; z <= maxZ; z++) {
        const dzC = z + 0.5 - pz
        const horizD2 = dxC * dxC + dzC * dzC
        if (horizD2 > RENDER_DIST_SQ) continue

        for (let y = 0; y < WY; y++) {
          const b = this.getBlock(x, y, z)
          if (b === AIR) continue

          const dyC = y + 0.5 - py
          const blockDot = dxC * fx + dyC * fy + dzC * fz
          if (blockDot < -0.95) continue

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
      const face = FACES[fObj.f]
      const c = face.c

      let allBehind = true
      let allFront = true
      for (let v = 0; v < 4; v++) {
        const wx = fObj.x + c[v * 3] - px
        const wy = fObj.y + c[v * 3 + 1] - py
        const wz = fObj.z + c[v * 3 + 2] - pz

        const vz = wx * fx + wy * fy + wz * fz
        const vx = wx * rx + wy * ry + wz * rz
        const vy = wx * ux + wy * uy + wz * uz

        camX[v] = vx
        camY[v] = vy
        camZ[v] = vz
        if (vz >= NEAR) allBehind = false
        else allFront = false
      }
      if (allBehind) continue

      let outCount = 0
      if (allFront) {
        outCount = 4
        for (let v = 0; v < 4; v++) {
          const invZ = FOCAL / camZ[v]
          polyPts[v].x = Math.round(HALF_W + camX[v] * invZ)
          polyPts[v].y = Math.round(HALF_H - camY[v] * invZ)
        }
      } else {
        for (let v = 0; v < 4; v++) {
          const next = (v + 1) & 3
          const z1 = camZ[v]
          const z2 = camZ[next]
          const in1 = z1 >= NEAR
          const in2 = z2 >= NEAR

          if (in1) {
            clipX[outCount] = camX[v]
            clipY[outCount] = camY[v]
            clipZ[outCount] = z1
            outCount++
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
        for (let v = 0; v < outCount; v++) {
          const invZ = FOCAL / clipZ[v]
          polyPts[v].x = Math.round(HALF_W + clipX[v] * invZ)
          polyPts[v].y = Math.round(HALF_H - clipY[v] * invZ)
        }
      }

      const pts = outCount === 4 ? polyPts.slice(0, 4) : polyPts.slice(0, outCount)
      canvas.drawPoly({
        data_array: pts,
        color: fObj.color
      })

      // Subtle voxel edge outlines so individual blocks read clearly (no textures needed!)
      if (fObj.isTarget) {
        canvas.setPaint({ color: 0xffffff, line_width: 2 })
        canvas.strokePoly({ data_array: pts, color: 0xffffff })
      } else if (fObj.d2 < 36) {
        canvas.setPaint({ color: fObj.edge, line_width: 1 })
        canvas.strokePoly({ data_array: pts, color: fObj.edge })
      }
    }

    // Center crosshair
    canvas.setPaint({ color: 0xffffff, line_width: 2 })
    canvas.drawLine({ x1: HALF_W - 8, y1: HALF_H, x2: HALF_W + 8, y2: HALF_H, color: 0xffffff })
    canvas.drawLine({ x1: HALF_W, y1: HALF_H - 8, x2: HALF_W, y2: HALF_H + 8, color: 0xffffff })

    // Tiny coordinate / mode label
    canvas.drawText({
      x: 10,
      y: 8,
      text_size: 16,
      color: 0x111111,
      text: `${Math.floor(px)},${Math.floor(py - EYE_H)},${Math.floor(pz)} ${s.placeMode ? 'PLACE' : 'MINE'}`
    })
  },

  onDestroy() {
    this.stopPhysics()
  }
})
