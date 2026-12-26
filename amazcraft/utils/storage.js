import { readFileSync, writeFileSync, rmSync } from '@zos/fs'

export const WX = 10
export const WY = 6
export const WZ = 10
export const WORLD_SIZE = WX * WY * WZ
export const MAX_WORLDS = 4

export const AIR = 0
export const GRASS = 1
export const DIRT = 2
export const STONE = 3
export const WOOD = 4
export const LEAVES = 5
export const BRICK = 6
export const SAND = 7
export const COBBLE = 8
export const PLANKS = 9
export const GLASS = 10
export const GOLD = 11
export const OBSIDIAN = 12

const META_FILE = 'ac_worlds.json'
const CFG_FILE = 'ac_cfg.json'

function readJsonFile(path, fallback) {
  try {
    const raw = readFileSync({ path, options: { encoding: 'utf8' } })
    if (raw && typeof raw === 'string') {
      return JSON.parse(raw)
    }
  } catch (e) {}
  return fallback
}

function writeJsonFile(path, obj) {
  try {
    writeFileSync({
      path,
      data: JSON.stringify(obj),
      options: { encoding: 'utf8' }
    })
    return true
  } catch (e) {
    return false
  }
}

export function loadConfig() {
  const def = { quality: 1, outlines: 0, fov: 0, sens: 1 }
  const p = readJsonFile(CFG_FILE, null)
  if (p) {
    if (typeof p.quality === 'number') def.quality = p.quality
    if (typeof p.outlines === 'number') def.outlines = p.outlines
    if (typeof p.fov === 'number') def.fov = p.fov
    if (typeof p.sens === 'number') def.sens = p.sens
  }
  return def
}

export function saveConfig(cfg) {
  return writeJsonFile(CFG_FILE, cfg)
}

export function loadWorldsList() {
  const arr = readJsonFile(META_FILE, [])
  return Array.isArray(arr) ? arr : []
}

export function saveWorldsList(list) {
  return writeJsonFile(META_FILE, list)
}

export function encodeWorldString(worldArr) {
  let s = ''
  for (let i = 0; i < WORLD_SIZE; i++) {
    s += String.fromCharCode(65 + worldArr[i])
  }
  return s
}

export function decodeWorldString(str) {
  if (!str || typeof str !== 'string' || str.length !== WORLD_SIZE) return null
  const arr = new Uint8Array(WORLD_SIZE)
  for (let i = 0; i < WORLD_SIZE; i++) {
    const v = str.charCodeAt(i) - 65
    arr[i] = v >= 0 && v <= 12 ? v : AIR
  }
  return arr
}

export function saveWorldData(id, worldArr) {
  try {
    writeFileSync({
      path: 'ac_w_' + id + '.txt',
      data: encodeWorldString(worldArr),
      options: { encoding: 'utf8' }
    })
    return true
  } catch (e) {
    return false
  }
}

export function loadWorldData(id) {
  try {
    const s = readFileSync({
      path: 'ac_w_' + id + '.txt',
      options: { encoding: 'utf8' }
    })
    return decodeWorldString(s)
  } catch (e) {
    return null
  }
}

export function deleteWorldData(id) {
  try {
    rmSync({ path: 'ac_w_' + id + '.txt' })
  } catch (e) {}
}

export function generateRandomWorldArray() {
  const arr = new Uint8Array(WORLD_SIZE)
  const setB = (x, y, z, v) => {
    if (x < 0 || x >= WX || y < 0 || y >= WY || z < 0 || z >= WZ) return
    arr[(y * WZ + z) * WX + x] = v
  }
  const getGround = (x, z) => {
    for (let y = WY - 1; y >= 0; y--) {
      if (arr[(y * WZ + z) * WX + x] !== AIR) return y + 1
    }
    return 0
  }

  const p1 = Math.random() * 6.28
  const p2 = Math.random() * 6.28
  const sandX = 2 + Math.floor(Math.random() * (WX - 4))
  const sandZ = 2 + Math.floor(Math.random() * (WZ - 4))

  for (let x = 0; x < WX; x++) {
    for (let z = 0; z < WZ; z++) {
      setB(x, 0, z, Math.random() < 0.2 ? COBBLE : STONE)
      const wave = Math.sin(x * 0.55 + p1) + Math.cos(z * 0.55 + p2)
      const h = wave > 0.75 ? 2 : 1
      for (let y = 1; y < h; y++) setB(x, y, z, DIRT)
      const isSand = Math.abs(x - sandX) <= 1 && Math.abs(z - sandZ) <= 1 && h === 1
      setB(x, h, z, isSand ? SAND : GRASS)
    }
  }

  for (let i = 0; i < 2; i++) {
    const tx = 2 + Math.floor(Math.random() * (WX - 4))
    const tz = 2 + Math.floor(Math.random() * (WZ - 4))
    if (Math.abs(tx - 2) <= 1 && Math.abs(tz - 2) <= 1) continue
    const gy = getGround(tx, tz)
    if (gy + 3 >= WY) continue
    setB(tx, gy, tz, WOOD)
    setB(tx, gy + 1, tz, WOOD)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) continue
        setB(tx + dx, gy + 1, tz + dz, LEAVES)
      }
    }
    setB(tx, gy + 2, tz, LEAVES)
    setB(tx + 1, gy + 2, tz, LEAVES)
    setB(tx - 1, gy + 2, tz, LEAVES)
    setB(tx, gy + 2, tz + 1, LEAVES)
    setB(tx, gy + 2, tz - 1, LEAVES)
  }

  const ox = 4 + Math.floor(Math.random() * (WX - 6))
  const oz = 4 + Math.floor(Math.random() * (WZ - 6))
  const oy = getGround(ox, oz)
  if (oy + 1 < WY) {
    setB(ox, oy, oz, COBBLE)
    if (Math.random() < 0.65) setB(ox, oy + 1, oz, GOLD)
  }

  return arr
}
