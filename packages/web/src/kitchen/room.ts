import * as THREE from 'three'
import { DEPTH, DOOR } from './layout'
import { ball, box, drawing, group, paint, put, ring, tube } from './shapes'

const WIDTH = 16
const LENGTH = 11.4
const MIDDLE = 0.55
const BACK = MIDDLE - LENGTH / 2
const LEFT = -WIDTH / 2
const FRONT_OF_WALL = MIDDLE + 1.4
const GREEN = '#3d9a8b'
const LIME = '#fbf1dc'
const TRIM = '#2a6e64'
const WOOD = '#8c5a3c'
const DARK_WOOD = '#6d4630'

export type Room = { lanterns: THREE.MeshStandardMaterial[]; pane: THREE.MeshStandardMaterial; bell: THREE.Object3D; cat: THREE.Object3D }

export function buildRoom(scene: THREE.Scene): Room {
  const room = group(scene)
  buildFloor(room)
  buildWalls(room)
  buildSign(room)
  buildShelf(room)
  buildTable(room, -4.4, ['#d8452f', '#2f7fb8', '#d8452f'])
  buildTable(room, 3.7, ['#2f7fb8', '#d8452f', '#2f7fb8'])
  for (const x of [-7.2, 7.2]) buildPlant(room, x)
  return { lanterns: buildLanterns(room), pane: buildWindow(room), bell: buildCounter(room), cat: buildCat(room) }
}

function buildFloor(room: THREE.Group) {
  put(room, box(WIDTH + 0.5, 0.7, LENGTH + 0.5, 0.2), WOOD, 0, -0.36, MIDDLE)
  const tiles = drawing(256, 256, (g) => {
    const disc = (x: number, y: number, r: number, color: string) => {
      g.fillStyle = color
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#f2ead8'
    g.fillRect(0, 0, 256, 256)
    for (const [x, y] of [[0, 0], [256, 0], [0, 256], [256, 256]] as const) {
      disc(x, y, 112, '#dcd9c4')
      disc(x, y, 92, '#f2ead8')
      disc(x, y, 44, '#e3c3a6')
      disc(x, y, 22, '#f2ead8')
    }
    g.fillStyle = '#b9cfc4'
    for (let i = 0; i < 4; i++) {
      g.beginPath()
      g.ellipse(128 + 24 * Math.cos((i * Math.PI) / 2), 128 + 24 * Math.sin((i * Math.PI) / 2), 24, 10, (i * Math.PI) / 2, 0, Math.PI * 2)
      g.fill()
    }
    g.strokeStyle = '#cfc4ab'
    g.lineWidth = 3
    g.strokeRect(0, 0, 256, 256)
  })
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping
  tiles.repeat.set(WIDTH, LENGTH)
  put(room, new THREE.BoxGeometry(WIDTH, 0.04, LENGTH), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.6 }), 0, 0.01, MIDDLE)
}

/** The paint of an old Vietnamese shop: green up to the shoulder, lime wash above. */
function buildWalls(room: THREE.Group) {
  put(room, box(WIDTH + 0.3, 1.6, 0.3, 0.03), GREEN, 0, 0.8, BACK)
  put(room, box(WIDTH + 0.3, 2.5, 0.3, 0.03), LIME, 0, 2.85, BACK)
  put(room, box(WIDTH + 0.34, 0.1, 0.36, 0.03), TRIM, 0, 1.62, BACK)
  put(room, box(WIDTH + 0.5, 0.16, 0.5), TRIM, 0, 4.15, BACK)

  for (const [from, to] of [[BACK, DOOR.z - 0.75], [DOOR.z + 0.75, FRONT_OF_WALL]] as const) {
    const length = to - from
    const z = (from + to) / 2
    put(room, box(0.3, 1.6, length, 0.03), GREEN, LEFT, 0.8, z)
    put(room, box(0.3, 2.5, length, 0.03), LIME, LEFT, 2.85, z)
    put(room, box(0.36, 0.1, length, 0.03), TRIM, LEFT, 1.62, z)
  }
  put(room, box(0.3, 1.45, 1.6, 0.03), LIME, LEFT, 3.38, DOOR.z)
  put(room, box(0.5, 0.16, FRONT_OF_WALL - BACK), TRIM, LEFT, 4.15, (BACK + FRONT_OF_WALL) / 2)
  put(room, box(0.4, 0.12, 1.7, 0.03), '#8c3b2e', LEFT, 2.66, DOOR.z)
  for (let i = 0; i < 9; i++) {
    const short = i % 2
    put(room, tube(0.035, 0.035, 0.62 + short * 0.16), ['#c8503f', '#f4ead2', '#3b78a8'][i % 3]!, LEFT + 0.05, 2.32 - short * 0.08, DOOR.z - 0.68 + i * 0.17)
  }
}

function buildSign(room: THREE.Group) {
  const face = drawing(1400, 330, (g) => {
    g.fillStyle = '#b13a2c'
    g.fillRect(0, 0, 1400, 330)
    g.strokeStyle = g.fillStyle = '#fff6e2'
    g.lineWidth = 12
    g.strokeRect(22, 22, 1356, 286)
    g.textAlign = 'center'
    g.font = '600 170px "Barlow Condensed"'
    g.fillText('Quán Turnboard', 700, 188)
    g.font = '600 66px "Barlow Condensed"'
    g.fillText('Cơm, phở, sửa lỗi, viết test', 700, 273)
  })
  put(room, box(6.4, 1.5, 0.2), '#7d2519', 0, 5.05, BACK)
  for (const x of [-2.4, 2.4]) put(room, box(0.14, 0.4, 0.14, 0.02), TRIM, x, 4.3, BACK)
  const board = new THREE.MeshStandardMaterial({ map: face, roughness: 0.7 })
  put(room, new THREE.PlaneGeometry(6.2, 1.46), board, 0, 5.05, BACK + 0.11).castShadow = false
}

function buildWindow(room: THREE.Group): THREE.MeshStandardMaterial {
  const x = 4.6
  const y = 2.75
  const pane = new THREE.MeshStandardMaterial()
  put(room, box(1.7, 1.5, 0.1, 0.03), TRIM, x, y, BACK + 0.18)
  put(room, box(1.44, 1.24, 0.1, 0.02), pane, x, y, BACK + 0.21)
  put(room, box(0.07, 1.24, 0.13, 0.01), TRIM, x, y, BACK + 0.22)
  for (const side of [-1, 1]) {
    const shutter = group(room, x + side * 0.86, y, BACK + 0.22)
    shutter.rotation.y = -side * 0.35
    put(shutter, box(0.78, 1.45, 0.07, 0.02), '#347f74', side * 0.4)
    for (let i = 0; i < 7; i++) put(shutter, box(0.6, 0.05, 0.1, 0.01), '#5bab9d', side * 0.4, -0.54 + i * 0.18, 0.02)
  }
  return pane
}

function buildShelf(room: THREE.Group) {
  put(room, box(2.6, 0.1, 0.5, 0.03), WOOD, -5.6, 2.5, BACK + 0.36)
  for (let i = 0; i < 5; i++) {
    for (let k = 0; k <= i % 3; k++) put(room, tube(0.2, 0.11, 0.12), k % 2 ? '#3b78a8' : '#fffaf0', -6.6 + i * 0.5, 2.62 + k * 0.09, BACK + 0.36)
  }
  put(room, box(1.5, 0.08, 0.4, 0.03), WOOD, -6.05, 1.62, BACK + 0.34)
  ;['#7d2519', '#2f5d3a', '#53372a'].forEach((color, i) => put(room, tube(0.09, 0.11, 0.42), color, -6.4 + i * 0.32, 1.86, BACK + 0.42))
}

function buildLanterns(room: THREE.Group): THREE.MeshStandardMaterial[] {
  const z = -2.9
  const cap = '#3a2a20'
  put(room, box(WIDTH - 0.4, 0.09, 0.09, 0.02), DARK_WOOD, 0, 4.02, z)
  return ['#d8452f', '#2f8fb0', '#3f9a5a', '#c53d6b', '#d8452f', '#2f8fb0'].map((color, i) => {
    const x = -6.2 + i * 2.48
    const y = 3.38 - (i % 2) * 0.16
    const paper = new THREE.MeshStandardMaterial({ color, emissive: color, roughness: 0.6 })
    put(room, tube(0.012, 0.012, 4 - y, 6), cap, x, (4 + y) / 2, z)
    put(room, ball(0.3), paper, x, y, z).scale.y = 0.82
    put(room, tube(0.12, 0.12, 0.07), cap, x, y + 0.25, z)
    put(room, tube(0.12, 0.12, 0.07), cap, x, y - 0.25, z)
    put(room, tube(0.035, 0.06, 0.26, 8), color, x, y - 0.4, z)
    return paper
  })
}

function buildCounter(room: THREE.Group): THREE.Object3D {
  const z = DEPTH.counter
  put(room, box(13.6, 0.66, 0.8), '#a86b43', 0, 0.33, z)
  put(room, box(13.9, 0.12, 1.05), DARK_WOOD, 0, 0.7, z)
  for (let i = 0; i < 34; i++) put(room, tube(0.09, 0.09, 0.56, 10), i % 2 ? '#c98f5e' : '#bb7f50', -6.6 + i * 0.4, 0.33, z + 0.4)
  const bell = group(room, 6.62, 0.76, z)
  put(bell, tube(0.2, 0.22, 0.05), '#53372a', 0, 0.02)
  put(bell, new THREE.SphereGeometry(0.17, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), paint('#cfd6da', { metalness: 0.7, roughness: 0.25 }), 0, 0.05)
  put(bell, ball(0.035), '#53372a', 0, 0.24)
  return bell
}

function buildStool(room: THREE.Group, x: number, z: number, color: string) {
  const stool = group(room, x, 0, z)
  put(stool, tube(0.27, 0.27, 0.07), color, 0, 0.46)
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    put(stool, tube(0.045, 0.055, 0.46, 10), color, a * 0.19, 0.23, b * 0.19).rotation.set(b * 0.12, 0, -a * 0.12)
  }
  put(stool, ring(0.22, 0.025), color, 0, 0.2).rotation.x = Math.PI / 2
}

function buildTable(room: THREE.Group, x: number, [left, right, front]: [string, string, string]) {
  const z = 4.55
  put(room, box(1.5, 0.09, 1.1), '#4c97c4', x, 0.72, z)
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) put(room, tube(0.05, 0.05, 0.7, 10), '#e9eef0', x + a * 0.6, 0.36, z + b * 0.4)
  buildStool(room, x - 1.25, 4.6, left)
  buildStool(room, x + 1.25, 4.4, right)
  buildStool(room, x + 0.1, 5.6, front)
  put(room, tube(0.07, 0.08, 0.26, 14), '#b13a2c', x - 0.3, 0.9, 4.4)
  put(room, tube(0.07, 0.08, 0.22, 14), '#2f5d3a', x - 0.08, 0.88, 4.35)
  put(room, tube(0.1, 0.08, 0.2, 16), '#e9eef0', x + 0.3, 0.87, 4.6)
  for (let i = 0; i < 5; i++) {
    const chopstick = put(room, tube(0.012, 0.012, 0.34, 6), '#c98f5e', x + 0.3 + Math.cos(i * 1.3) * 0.04, 1.02, 4.6 + Math.sin(i * 1.3) * 0.04)
    chopstick.rotation.z = Math.cos(i * 1.3) * 0.2
  }
}

function buildPlant(room: THREE.Group, x: number) {
  put(room, tube(0.3, 0.22, 0.5), '#b5683f', x, 0.27, 5.3)
  for (let i = 0; i < 7; i++) {
    const leaf = put(room, ball(0.2), i % 2 ? '#3f8f56' : '#56a868', x + Math.cos(i * 0.9) * 0.2, 0.72 + (i % 3) * 0.17, 5.3 + Math.sin(i * 0.9) * 0.2)
    leaf.scale.set(0.8, 1.35, 0.8)
  }
}

/** The cat owns this stool. Returns its body, which breathes. */
function buildCat(room: THREE.Group): THREE.Object3D {
  const fur = '#e08a45'
  const cream = '#f7e3c6'
  const dark = '#3b1f0c'
  buildStool(room, 0, 4.7, '#d8452f')
  const cat = group(room, 0, 0.5, 4.7)
  cat.scale.setScalar(1.3)

  const body = put(cat, ball(0.27), fur, 0.02, 0.15)
  body.scale.set(1.15, 0.72, 0.95)
  put(cat, ring(0.27, 0.05, 2.6), fur, 0.06, 0.06, 0.04).rotation.set(Math.PI / 2, 0, 5.4)
  for (let i = 0; i < 3; i++) put(cat, ring(0.2, 0.018, 2), '#a9582a', 0.02 + i * 0.1, 0.15).rotation.set(0, Math.PI / 2, 0.55)
  for (const side of [-1, 1]) put(cat, ball(0.07), cream, -0.2 + side * 0.1, 0.05, 0.3)

  const head = group(cat, -0.26, 0.32, 0.16)
  put(head, ball(0.2), fur).scale.set(1.08, 0.92, 0.95)
  put(head, ball(0.085), cream, 0, -0.06, 0.14).scale.set(1.2, 0.8, 0.8)
  put(head, ball(0.024), '#c5607a', 0, -0.02, 0.21)
  for (const side of [-1, 1]) {
    put(head, new THREE.ConeGeometry(0.085, 0.17, 4), fur, side * 0.12, 0.19).rotation.z = -side * 0.25
    put(head, box(0.07, 0.016, 0.02, 0.006), dark, side * 0.085, 0.03, 0.178)
    for (const tilt of [-1, 1]) put(head, box(0.13, 0.008, 0.008, 0.003), '#fff6e6', side * 0.17, -0.05 + tilt * 0.02, 0.15).rotation.z = side * tilt * 0.15
  }
  return body
}
