import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const materials = new Map<string, THREE.MeshStandardMaterial>()

/** Materials are shared, so change one only if you made it yourself. */
export function paint(color: string, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const key = color + JSON.stringify(extra)
  let material = materials.get(key)
  if (!material) materials.set(key, (material = new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra })))
  return material
}

export function put(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: string | THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, typeof material === 'string' ? paint(material) : material)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

export function group(parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

export const box = (w: number, h: number, d: number, r = 0.05) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2))
export const tube = (top: number, bottom: number, h: number, sides = 28) => new THREE.CylinderGeometry(top, bottom, h, sides)
export const ball = (r: number) => new THREE.SphereGeometry(r, 28, 20)
export const ring = (r: number, thick: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, thick, 10, 30, arc)
export const bowl = (profile: [number, number][]) => new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 36)

export function drawing(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
  draw(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
