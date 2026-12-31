import type { Turn } from '@turnboard/core'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Chef, type Pose } from './chef'
import type { TimeOfDay } from './Kitchen'
import { STOVES } from './layout'
import { buildRoom } from './room'
import { Stove } from './stove'

export type Guest = { id: string; number: number; title: string; color: string; look: number; turn: Turn }
export type Scene = { guests: Guest[]; selected: string | null; outside: string }
export interface World {
  update(scene: Scene): void
  setTime(time: TimeOfDay): void
  ring(): void
  dispose(): void
}

/** Motion goes on this long after something happens; then the kitchen holds still and draws nothing. */
const LIVELY_MS = 25_000
const AFTER_CAMERA_MS = 4000
const CENTER_FIRST = STOVES.map((_, i) => i).sort((a, b) => Math.abs(a - 3.4) - Math.abs(b - 3.4))
const HOME = new THREE.Vector3(0, 1.45, 0.2)
const VIEW = new THREE.Vector3().setFromSphericalCoords(1, 1.12, 0.24)
const ROOM = { width: 20.6, height: 12.2 }

const POSES: Partial<Record<Turn, Pose>> = { working: 'cook', interrupted: 'tired', done_unseen: 'done' }
const MARKS: Partial<Record<Turn, string>> = { asking: ' ?', needs_permission: ' !', interrupted: ' !', done_unseen: ' ✓' }

type Light = { sun: string; sunPower: number; sky: string; skyPower: number; lanterns: number; lamp: number; pane: string; paneGlow: number; from: [number, number, number] }
const LIGHT: Record<TimeOfDay, Light> = {
  morning: { sun: '#fff1d8', sunPower: 2.6, sky: '#d9f1ee', skyPower: 1.5, lanterns: 0.12, lamp: 0, pane: '#cdeef2', paneGlow: 0.3, from: [-6, 11, 9] },
  noon: { sun: '#ffffff', sunPower: 3.1, sky: '#e3f6fa', skyPower: 1.7, lanterns: 0.08, lamp: 0, pane: '#cdeef2', paneGlow: 0.4, from: [3, 14, 7] },
  evening: { sun: '#ffb27a', sunPower: 2.5, sky: '#e9b7b4', skyPower: 1.25, lanterns: 0.7, lamp: 22, pane: '#ffb48c', paneGlow: 0.5, from: [-10, 7, 7] },
  night: { sun: '#9db4ff', sunPower: 0.9, sky: '#6c7bb5', skyPower: 1, lanterns: 1.7, lamp: 45, pane: '#33457d', paneGlow: 0.9, from: [5, 12, 6] },
}

/** Fails when the browser cannot draw 3D. */
export async function createWorld(host: HTMLElement, onSelect: (id: string | null) => void): Promise<World> {
  // The signs are painted once, so their font must be ready first.
  await Promise.all(['Quán ?!', 'ửỗếơ'].map((text) => document.fonts.load('600 40px "Barlow Condensed"', text)))

  const canvas = document.createElement('canvas')
  const labels = document.createElement('div')
  labels.className = 'marks'
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  host.append(canvas, labels)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 120)
  const controls = new OrbitControls(camera, canvas)
  Object.assign(controls, { enablePan: false, enableDamping: false, minPolarAngle: 0.5, maxPolarAngle: 1.38, minAzimuthAngle: -0.45, maxAzimuthAngle: 1.1 })
  const sun = new THREE.DirectionalLight()
  const sky = new THREE.HemisphereLight('#fff', '#b98d6d')
  const lamp = new THREE.PointLight('#ffb070', 0, 14, 1.4)
  lamp.position.set(0, 3.2, -1.2)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 10, bottom: -10, near: 1, far: 34 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.03
  scene.add(sun, sky, lamp)

  const room = buildRoom(scene)
  const stoves = STOVES.map((x, i) => new Stove(scene, x, i))
  const chefs = new Map<string, Chef>()
  const leaving = new Set<Chef>()
  const marks = new Map<string, HTMLButtonElement>()
  const door = label('mark door')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const listeners = new AbortController()
  const { signal } = listeners

  let shown: Scene = { guests: [], selected: null, outside: '' }
  let isFirst = true
  let fullDistance = 30
  let flight: { progress: number; from: [THREE.Vector3, THREE.Vector3]; to: [THREE.Vector3, THREE.Vector3] } | null = null
  let ringing = 0
  let livelyUntil = 0
  let lastFrame = 0
  let request = 0

  function label(className: string): HTMLButtonElement {
    const button = document.createElement('button')
    button.type = 'button'
    button.tabIndex = -1
    button.className = className
    labels.append(button)
    return button
  }

  function update(next: Scene) {
    const before = shown.selected
    shown = next
    const atOnce = isFirst || reduced.matches
    isFirst = false
    for (const [id, chef] of chefs) {
      if (next.guests.some((g) => g.id === id)) continue
      chef.pose = 'idle'
      chef.go('door', atOnce)
      chefs.delete(id)
      leaving.add(chef)
      marks.get(id)?.remove()
      marks.delete(id)
    }
    for (const guest of next.guests) seat(guest, atOnce)
    stoves.forEach((stove, i) => {
      const owner = next.guests.find((g) => chefs.get(g.id)!.station === i)
      stove.mode = owner?.turn === 'interrupted' ? 'smoking' : 'off'
    })
    door.textContent = next.outside
    if (next.selected !== before) flyTo(next.selected)
    wake()
  }

  function seat(guest: Guest, atOnce: boolean) {
    let chef = chefs.get(guest.id)
    if (!chef) {
      const taken = new Set([...chefs.values()].map((c) => c.station))
      chef = new Chef(scene, CENTER_FIRST.find((i) => !taken.has(i))!, guest.color, guest.look)
      chefs.set(guest.id, chef)
      const mark = label('mark')
      mark.addEventListener('click', () => onSelect(guest.id))
      marks.set(guest.id, mark)
    }
    chef.pose = POSES[guest.turn] ?? 'ask'
    if (chef.pose === 'ask') chef.holdSign(guest.turn === 'needs_permission' ? '!' : '?')
    chef.go(chef.pose === 'cook' || chef.pose === 'tired' ? 'stove' : 'counter', atOnce)

    const mark = marks.get(guest.id)!
    const tone = guest.turn === 'working' ? '' : guest.turn === 'done_unseen' ? 'finished' : 'urgent'
    mark.className = `mark ${tone} ${shown.selected === guest.id ? 'selected' : ''}`
    const title = document.createElement('span')
    title.textContent = guest.title
    mark.replaceChildren(`${guest.number}${MARKS[guest.turn] ?? ''}`, title)
  }

  function flyTo(id: string | null) {
    const chef = id === null ? undefined : chefs.get(id)
    const target = HOME.clone()
    if (chef) target.set(chef.destination[0] * 0.75, 1, chef.destination[1] * 0.75)
    const away = camera.position.clone().sub(controls.target).normalize()
    const place = target.clone().addScaledVector(away, fullDistance * (chef ? 0.55 : 1))
    flight = { progress: reduced.matches ? 1 : 0, from: [controls.target.clone(), camera.position.clone()], to: [target, place] }
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    const spread = 2 * Math.tan((camera.fov * Math.PI) / 360)
    fullDistance = Math.max(ROOM.width / (spread * camera.aspect), ROOM.height / spread) + 2.5
    controls.minDistance = fullDistance * 0.4
    controls.maxDistance = fullDistance * 1.25
    if (shown.selected === null) {
      flight = null
      controls.target.copy(HOME)
      camera.position.copy(HOME).addScaledVector(VIEW, fullDistance)
    }
    controls.update()
    wake(0)
  }

  function wake(ms = LIVELY_MS) {
    const now = performance.now()
    livelyUntil = Math.max(livelyUntil, now + (reduced.matches ? 0 : ms))
    if (request) return
    lastFrame = now
    request = requestAnimationFrame(frame)
  }

  function frame(now: number) {
    const dt = Math.min(0.05, Math.max(0, now - lastFrame) / 1000)
    const t = now / 1000
    const life = reduced.matches ? 0 : Math.max(0, Math.min(1, (livelyUntil - now) / 1500))
    lastFrame = now

    if (flight) {
      flight.progress = Math.min(1, flight.progress + dt / 0.7)
      const eased = 1 - (1 - flight.progress) ** 3
      controls.target.lerpVectors(flight.from[0], flight.to[0], eased)
      camera.position.lerpVectors(flight.from[1], flight.to[1], eased)
      controls.update()
      if (flight.progress === 1) flight = null
    }
    for (const chef of [...chefs.values(), ...leaving]) {
      // Without motion, settle into the final pose within one frame.
      for (let i = reduced.matches ? 40 : 1; i > 0; i--) chef.update(reduced.matches ? 0.05 : dt, t, life)
      if (leaving.has(chef) && !chef.isWalking) {
        chef.remove()
        leaving.delete(chef)
      }
    }
    for (const chef of chefs.values()) {
      if (chef.pose === 'cook') stoves[chef.station]!.mode = chef.isAtStove ? 'cooking' : 'off'
    }
    for (const stove of stoves) stove.update(t, life)
    ringing = Math.max(0, ringing - dt * 1.4)
    room.bell.rotation.z = Math.sin(t * 40) * 0.2 * ringing
    room.cat.scale.y = 0.72 + Math.sin(t * 1.6) * 0.025 * life
    renderer.render(scene, camera)
    placeLabels()

    const isBusy = flight !== null || leaving.size > 0 || [...chefs.values()].some((c) => c.isWalking)
    request = isBusy || now < livelyUntil ? requestAnimationFrame(frame) : 0
  }

  const point = new THREE.Vector3()
  function place(el: HTMLElement, x: number, y: number, z: number) {
    point.set(x, y, z).project(camera)
    const left = ((point.x + 1) * host.clientWidth) / 2
    const top = ((1 - point.y) * host.clientHeight) / 2 - 8
    el.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -100%)`
  }
  function placeLabels() {
    for (const [id, mark] of marks) {
      const chef = chefs.get(id)!
      mark.hidden = !chef.body.visible
      place(mark, chef.body.position.x, chef.top, chef.body.position.z)
    }
    door.hidden = !shown.outside
    place(door, -7.7, 2.9, -0.55)
  }

  let pressed: { x: number; y: number } | null = null
  canvas.addEventListener('pointerdown', (e) => {
    pressed = { x: e.clientX, y: e.clientY }
    flight = null
  }, { signal })
  canvas.addEventListener('pointerup', (e) => {
    if (!pressed || Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 5) return
    const area = canvas.getBoundingClientRect()
    const pointer = new THREE.Vector2(((e.clientX - area.left) / area.width) * 2 - 1, 1 - ((e.clientY - area.top) / area.height) * 2)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(pointer, camera)
    const chef = ray.intersectObjects(scene.children)[0]?.object.userData.chef as Chef | undefined
    onSelect([...chefs].find(([, c]) => c === chef)?.[0] ?? null)
  }, { signal })
  canvas.addEventListener('webglcontextrestored', () => wake(0), { signal })
  host.addEventListener('pointerenter', () => wake(), { signal })
  reduced.addEventListener('change', () => wake(), { signal })
  controls.addEventListener('change', () => wake(AFTER_CAMERA_MS))
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  return {
    update,
    setTime(time) {
      const light = LIGHT[time]
      sun.color.set(light.sun)
      sun.intensity = light.sunPower
      sun.position.set(...light.from)
      sky.color.set(light.sky)
      sky.intensity = light.skyPower
      lamp.intensity = light.lamp
      for (const lantern of room.lanterns) lantern.emissiveIntensity = light.lanterns
      room.pane.color.set(light.pane)
      room.pane.emissive.set(light.pane)
      room.pane.emissiveIntensity = light.paneGlow
      wake(0)
    },
    ring() {
      ringing = 1
      wake()
    },
    dispose() {
      cancelAnimationFrame(request)
      request = -1
      listeners.abort()
      observer.disconnect()
      controls.dispose()
      renderer.dispose()
      canvas.remove()
      labels.remove()
    },
  }
}
