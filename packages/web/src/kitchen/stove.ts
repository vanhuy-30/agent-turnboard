import * as THREE from 'three'
import { DEPTH } from './layout'
import { ball, bowl, box, group, paint, put, ring, tube } from './shapes'

export type StoveMode = 'off' | 'cooking' | 'smoking'
const PUFFS = 4

export class Stove {
  mode: StoveMode = 'off'
  private readonly flame: THREE.Group
  private readonly wok: THREE.Group
  private readonly food: THREE.Group
  private readonly puffs: { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial }[]

  constructor(scene: THREE.Scene, x: number, private readonly phase: number) {
    const g = group(scene, x, 0, DEPTH.stove)
    put(g, box(0.98, 0.86, 0.85), '#d5dcdf', 0, 0.44)
    put(g, box(1.02, 0.07, 0.9, 0.03), '#7f8a90', 0, 0.89)
    put(g, box(0.66, 0.42, 0.05, 0.03), '#39434c', 0, 0.4, 0.42)
    put(g, box(0.5, 0.04, 0.06, 0.015), '#eef2f3', 0, 0.66, 0.46)
    for (const knob of [-0.3, 0, 0.3]) put(g, tube(0.045, 0.045, 0.05, 14), '#39434c', knob, 0.79, 0.44).rotation.x = Math.PI / 2
    put(g, ring(0.21, 0.03), '#30383f', 0, 0.95).rotation.x = Math.PI / 2

    this.flame = group(g, 0, 0.97)
    for (let i = 0; i < 7; i++) {
      const color = i % 2 ? paint('#ff7a2f', { emissive: '#ff5a1f', emissiveIntensity: 0.9 }) : paint('#4aa8ff', { emissive: '#2f8cff', emissiveIntensity: 0.9 })
      put(this.flame, new THREE.ConeGeometry(0.05, 0.17, 8), color, Math.cos(i * 0.9) * 0.19, 0, Math.sin(i * 0.9) * 0.19).castShadow = false
    }

    this.wok = group(g, 0, 1.05)
    const iron = paint('#343b42', { side: THREE.DoubleSide, metalness: 0.4, roughness: 0.45 })
    put(this.wok, bowl([[0, 0], [0.16, 0.015], [0.29, 0.08], [0.38, 0.2], [0.4, 0.2], [0.31, 0.06], [0.17, -0.02], [0, -0.03]]), iron)
    put(this.wok, tube(0.03, 0.035, 0.36, 10), '#8c5a3c', 0.52, 0.2).rotation.z = -1.35
    this.food = group(this.wok)
    for (let i = 0; i < 11; i++) {
      const r = 0.0675 * Math.sqrt(i)
      const bite = put(this.food, i % 3 ? box(0.11, 0.05, 0.07, 0.02) : ball(0.05), ['#d9653b', '#5fae55', '#f0dcae', '#b5482f'][i % 4]!, Math.cos(i * 2.4) * r, 0.1, Math.sin(i * 2.4) * r)
      bite.rotation.y = i
    }

    this.puffs = Array.from({ length: PUFFS }, () => {
      const material = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false })
      const mesh = put(g, ball(0.13), material)
      mesh.castShadow = mesh.receiveShadow = false
      return { mesh, material }
    })
  }

  /** `life` fades from 1 to 0 as the scene comes to rest. */
  update(t: number, life: number) {
    const cooking = this.mode === 'cooking'
    const smoking = this.mode === 'smoking'
    this.flame.visible = this.food.visible = cooking
    this.flame.children.forEach((f, i) => (f.scale.y = 1 + Math.sin(t * 17 + i * 2) * 0.3 * life))
    const toss = cooking ? Math.max(0, Math.sin(t * 2.6 + this.phase)) * life : 0
    this.wok.rotation.z = toss * 0.16
    this.food.position.y = toss ** 2 * 0.22
    this.puffs.forEach(({ mesh, material }, i) => {
      const age = (t * 0.38 + i / PUFFS + this.phase * 0.3) % 1
      mesh.visible = cooking || smoking
      material.color.set(smoking ? '#565b66' : '#ffffff')
      material.opacity = Math.sin(age * Math.PI) * (smoking ? 0.5 : 0.34)
      mesh.position.set(Math.sin(age * 5 + i) * 0.1, 1.3 + age * 1.05, 0)
      mesh.scale.setScalar(0.45 + age * 1.1)
    })
  }
}
