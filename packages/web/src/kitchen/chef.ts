import * as THREE from 'three'
import { DEPTH, DOOR, servingX, STOVES } from './layout'
import { ball, bowl, box, drawing, group, paint, put, ring, tube } from './shapes'

export type Pose = 'idle' | 'cook' | 'ask' | 'done' | 'tired'
export type Spot = 'stove' | 'counter' | 'door'

const SPEED = 4.6
const SIZE = 1.32
const SKIN = ['#f3c39c', '#e2a878', '#f6cfae']
const HAIR = ['#2b1d18', '#4a2d1f', '#1c1a22']
const WHITE = '#fffaf0'
const INK = '#1c2430'

type Angles = { x?: number; z?: number }

export class Chef {
  pose: Pose = 'idle'
  leaving = false
  readonly body: THREE.Group
  private readonly dish: THREE.Group
  private path: [x: number, z: number][] = []
  private spot: Spot = 'door'
  private heading = 0
  private readonly phase: number

  private readonly hop: THREE.Group
  private readonly torso: THREE.Group
  private readonly head: THREE.Group
  private readonly legs: [THREE.Group, THREE.Group]
  private readonly arms: [THREE.Group, THREE.Group]
  private readonly eyes: THREE.Mesh[]
  private readonly mouth: THREE.Mesh
  private readonly ladle: THREE.Group
  private readonly sign: THREE.Group
  private readonly signFace: THREE.Mesh

  constructor(private readonly scene: THREE.Scene, readonly station: number, color: string, look: number) {
    this.phase = (look % 97) / 7
    const skin = SKIN[look % 3]!
    this.body = group(scene, DOOR.x, 0, DOOR.z)
    this.body.scale.setScalar(SIZE)
    this.hop = group(this.body)

    const leg = (side: number) => {
      const g = group(this.hop, side * 0.13, 0.34)
      put(g, new THREE.CapsuleGeometry(0.09, 0.16, 6, 14), '#333c4d', 0, -0.14)
      put(g, ball(0.11), INK, 0, -0.27, 0.05).scale.set(0.9, 0.6, 1.3)
      return g
    }
    this.legs = [leg(-1), leg(1)]

    this.torso = group(this.hop, 0, 0.34)
    put(this.torso, new THREE.CapsuleGeometry(0.29, 0.26, 10, 28), WHITE, 0, 0.34)
    put(this.torso, new THREE.CylinderGeometry(0.302, 0.325, 0.46, 28, 1, true, -1.15, 2.3), paint(color, { side: THREE.DoubleSide }), 0, 0.24)
    put(this.torso, box(0.24, 0.2, 0.04, 0.03), color, 0, 0.5, 0.285)
    put(this.torso, ring(0.2, 0.055), color, 0, 0.66).rotation.x = Math.PI / 2
    const arm = (side: number) => {
      const g = group(this.torso, side * 0.32, 0.56)
      put(g, new THREE.CapsuleGeometry(0.08, 0.26, 6, 14), WHITE, 0, -0.16)
      put(g, ball(0.085), skin, 0, -0.36)
      return g
    }
    this.arms = [arm(-1), arm(1)]
    this.ladle = group(this.arms[1], 0, -0.38)
    put(this.ladle, tube(0.018, 0.018, 0.5, 8), '#8c5a3c', 0, -0.1, 0.14).rotation.x = -0.9
    put(this.ladle, ball(0.07), '#aab4ba', 0, -0.26, 0.34)

    this.head = group(this.torso, 0, 0.92)
    put(this.head, ball(0.29), skin).scale.set(1, 0.94, 0.96)
    put(this.head, new THREE.SphereGeometry(0.302, 28, 16, 0, Math.PI * 2, 0, 1.45), HAIR[look % 3]!, 0, 0.01, -0.03).rotation.x = -0.28
    this.eyes = [-1, 1].map((side) => {
      put(this.head, ball(0.05), '#ee8f7d', side * 0.175, -0.075, 0.225).scale.set(1, 0.6, 0.4)
      const eye = put(this.head, ball(0.036), INK, side * 0.105, 0.015, 0.27)
      eye.scale.z = 0.5
      return eye
    })
    this.mouth = put(this.head, ring(0.055, 0.013, Math.PI), '#7d2f28', 0, -0.07, 0.27)
    putHat(this.head, look % 3, color)

    this.sign = group(this.hop, 0.5, 1.62, 0.1)
    put(this.sign, tube(0.02, 0.02, 0.55, 8), '#8c5a3c', 0, -0.3)
    put(this.sign, box(0.52, 0.46, 0.05, 0.03), '#ffc629')
    this.signFace = put(this.sign, new THREE.PlaneGeometry(0.48, 0.42), signMaterial('?'), 0, 0, 0.031)
    this.signFace.castShadow = false
    this.dish = buildDish(scene)
    this.body.traverse((o) => (o.userData.chef = this))
  }

  get isWalking(): boolean {
    return this.path.length > 0
  }

  get isAtStove(): boolean {
    return this.spot === 'stove' && !this.isWalking
  }

  /** Where this chef stands, or is on the way to. */
  get destination(): [x: number, z: number] {
    return this.path.at(-1) ?? [this.body.position.x, this.body.position.z]
  }

  /** Height above the floor where a label fits. */
  get top(): number {
    return this.pose === 'ask' ? 2.62 : 2.4
  }

  holdSign(text: '?' | '!') {
    this.signFace.material = signMaterial(text)
  }

  /** Walks round the stoves, never through them. */
  go(spot: Spot, atOnce: boolean) {
    this.spot = spot
    const stoveX = STOVES[this.station]!
    const end: [number, number] = spot === 'stove' ? [stoveX, DEPTH.cook] : spot === 'counter' ? [servingX(this.station), DEPTH.serve] : [DOOR.x, DOOR.z]
    const { position } = this.body
    if (atOnce) {
      position.set(end[0], 0, end[1])
      this.path = []
      return
    }
    if (Math.hypot(this.destination[0] - end[0], this.destination[1] - end[1]) < 0.02) return
    const gap = stoveX + 0.8
    const isBehindStoves = position.z < DEPTH.stove + 0.3
    this.path = isBehindStoves ? [[gap, DEPTH.cook], [gap, DEPTH.aisle]] : [[position.x, DEPTH.aisle]]
    if (spot === 'stove') this.path.push([gap, DEPTH.aisle], [gap, DEPTH.cook])
    if (spot === 'counter') this.path.push([end[0], DEPTH.aisle])
    this.path.push(end)
  }

  /** `life` fades from 1 to 0 as the scene comes to rest; every pose must look finished at 0. */
  update(dt: number, t: number, life: number) {
    this.walk(dt)
    const pose = this.isWalking ? 'walk' : this.pose
    const step = Math.sin(t * 13 + this.phase)
    const slow = t * 3 + this.phase
    const wave = Math.sin(slow * 2) * life

    const ease = Math.min(1, dt * 12)
    const turn = (part: THREE.Object3D, { x = 0, z = 0 }: Angles) => {
      part.rotation.x += (x - part.rotation.x) * ease
      part.rotation.z += (z - part.rotation.z) * ease
    }
    const [left, right]: [Angles, Angles] = {
      idle: [{ z: -0.12 }, { z: 0.12 }],
      walk: [{ x: -step * 0.8, z: -0.12 }, { x: step * 0.8, z: 0.12 }],
      cook: [{ x: -1 + wave * 0.12, z: -0.12 }, { x: -1.1 + Math.cos(slow * 2) * 0.3 * life, z: wave * 0.3 }],
      ask: [{ x: -0.15, z: -0.12 }, { z: 2.65 + wave * 0.12 }],
      done: [{ x: -0.5, z: 0.55 }, { x: -0.5, z: -0.55 }],
      tired: [{ z: -0.12 }, { z: 0.12 }],
    }[pose] as [Angles, Angles]
    turn(this.arms[0], left)
    turn(this.arms[1], right)
    turn(this.legs[0], { x: pose === 'walk' ? step * 0.8 : 0 })
    turn(this.legs[1], { x: pose === 'walk' ? -step * 0.8 : 0 })
    turn(this.torso, { x: pose === 'tired' ? 0.3 : pose === 'cook' ? 0.1 : 0, z: pose === 'cook' ? Math.sin(slow) * 0.05 * life : 0 })
    turn(this.head, { x: pose === 'tired' ? 0.5 : pose === 'cook' ? 0.22 : 0, z: pose === 'ask' ? Math.sin(slow) * 0.1 * life : 0 })
    const height = pose === 'walk' ? Math.abs(step) * 0.09 : pose === 'ask' ? Math.max(0, wave) * 0.1 : pose === 'tired' ? -0.06 : 0
    this.hop.position.y += (height - this.hop.position.y) * ease

    const isBlinking = pose === 'tired' || (life > 0.1 && (t + this.phase) % 3.7 < 0.12)
    for (const eye of this.eyes) eye.scale.y = isBlinking ? 0.15 : 1.25
    this.mouth.rotation.z = pose === 'tired' ? 0 : Math.PI
    this.ladle.visible = pose === 'cook'
    this.sign.visible = pose === 'ask'
    this.sign.rotation.z = wave * 0.08
    this.dish.visible = pose === 'done'
    this.dish.position.set(this.body.position.x, 0.76, DEPTH.counter + 0.05)
    this.body.visible = this.body.position.x > DOOR.x + 0.15
  }

  remove() {
    this.scene.remove(this.body, this.dish)
    // Materials are shared between chefs, shapes are not.
    for (const part of [this.body, this.dish]) part.traverse((o) => o instanceof THREE.Mesh && (o.geometry as THREE.BufferGeometry).dispose())
  }

  private walk(dt: number) {
    const { position, rotation } = this.body
    const next = this.path[0]
    if (next) {
      const dx = next[0] - position.x
      const dz = next[1] - position.z
      const distance = Math.hypot(dx, dz)
      const step = SPEED * dt
      if (distance > 0.01) this.heading = Math.atan2(dx, dz)
      if (distance <= step) {
        position.set(next[0], 0, next[1])
        this.path.shift()
      } else {
        position.x += (dx / distance) * step
        position.z += (dz / distance) * step
      }
    } else this.heading = 0
    const off = this.heading - rotation.y
    rotation.y += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 14)
  }
}

const signs = new Map<string, THREE.MeshStandardMaterial>()

function signMaterial(text: string): THREE.MeshStandardMaterial {
  let material = signs.get(text)
  if (!material) {
    const map = drawing(256, 224, (g) => {
      g.fillStyle = '#ffc629'
      g.fillRect(0, 0, 256, 224)
      g.fillStyle = INK
      g.font = '600 220px "Barlow Condensed"'
      g.textAlign = 'center'
      g.fillText(text, 128, 188)
    })
    signs.set(text, (material = new THREE.MeshStandardMaterial({ roughness: 0.6, map })))
  }
  return material
}

function putHat(head: THREE.Group, kind: number, color: string) {
  if (kind === 0) {
    put(head, tube(0.24, 0.24, 0.16), WHITE, 0, 0.27)
    for (let i = 0; i < 6; i++) put(head, ball(0.145), WHITE, Math.cos(i * 1.05) * 0.15, 0.42, Math.sin(i * 1.05) * 0.15)
    put(head, ball(0.18), WHITE, 0, 0.46)
    put(head, tube(0.246, 0.246, 0.05), color, 0, 0.21)
  } else if (kind === 1) {
    put(head, new THREE.ConeGeometry(0.52, 0.33, 36), '#e6cf9c', 0, 0.32)
    put(head, tube(0.525, 0.525, 0.02, 36), '#c7a868', 0, 0.155)
  } else {
    put(head, new THREE.SphereGeometry(0.315, 28, 14, 0, Math.PI * 2, 0, 1.2), color, 0, 0.03, -0.01).rotation.x = -0.12
    put(head, ball(0.07), color, 0, 0.1, -0.31)
    for (const side of [-1, 1]) put(head, box(0.07, 0.2, 0.03, 0.015), color, side * 0.07, -0.02, -0.34).rotation.z = side * 0.3
  }
}

/** A bowl of phở on its tray. */
function buildDish(scene: THREE.Scene): THREE.Group {
  const dish = group(scene)
  put(dish, box(0.86, 0.05, 0.62, 0.03), '#7d2519', 0, 0.02)
  const china = paint(WHITE, { side: THREE.DoubleSide, roughness: 0.35 })
  put(dish, bowl([[0, 0], [0.14, 0], [0.16, 0.04], [0.29, 0.2], [0.31, 0.27], [0.285, 0.27], [0.24, 0.14], [0, 0.1]]), china, 0, 0.05)
  put(dish, ring(0.298, 0.014), '#3b78a8', 0, 0.315).rotation.x = Math.PI / 2
  put(dish, tube(0.27, 0.25, 0.02), '#c98146', 0, 0.27)
  for (let i = 0; i < 4; i++) put(dish, ring(0.07 + i * 0.035, 0.016), '#fff3d6', -0.05, 0.285, 0.03).rotation.x = Math.PI / 2
  for (let i = 0; i < 3; i++) put(dish, box(0.17, 0.02, 0.09, 0.01), '#a5553f', 0.09, 0.3 + i * 0.012, -0.07 + i * 0.065).rotation.y = 0.4 + i * 0.2
  for (let i = 0; i < 9; i++) {
    const herb = put(dish, box(0.045, 0.014, 0.045, 0.005), i % 2 ? '#4f9f4c' : '#7cc06a', -0.14 + (i % 3) * 0.06, 0.305, -0.1 + Math.floor(i / 3) * 0.07)
    herb.rotation.y = i
  }
  for (const x of [0.37, 0.405]) put(dish, tube(0.01, 0.014, 0.55, 6), '#53372a', x, 0.06).rotation.x = Math.PI / 2
  return dish
}
