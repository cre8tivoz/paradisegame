import { DoubleSide, type Group, Mesh, MeshBasicMaterial, type MeshStandardMaterial, type Object3D, PlaneGeometry, type Texture } from 'three'
import type { LodgeMaterials } from '../chapter1/groundFloor.ts'
import { Piece } from '../detail.ts'
import { mat } from '../kit.ts'
import { OUT } from './room.ts'

/** Office furniture shared by the police station and Sterling's rooms. */

export interface DeskLook {
  readonly timber: MeshStandardMaterial
  readonly top: MeshStandardMaterial
  readonly handle: MeshStandardMaterial
}

/** A double-pedestal desk. Drawers face `drawers` (-1 the street side, 1 the back). */
export function pedestalDesk(p: Piece, look: DeskLook, x0: number, x1: number, z0: number, z1: number, height: number, drawers: 1 | -1): void {
  const width = Math.min(0.52, (x1 - x0) * 0.27)
  const face = drawers < 0 ? z0 + 0.05 : z1 - 0.05
  for (const [a, b] of [[x0 + 0.05, x0 + 0.05 + width], [x1 - 0.05 - width, x1 - 0.05]] as const) {
    p.box(look.timber, a, b, 0.07, height - 0.05, z0 + 0.06, z1 - 0.06, 0.008, 2)
    p.box(look.timber, a - 0.012, b + 0.012, 0, 0.08, z0 + 0.045, z1 - 0.045, 0.01, 2)
    const rows = 3
    for (let i = 0; i < rows; i += 1) {
      const y0 = 0.1 + (i * (height - 0.18)) / rows
      const y1 = y0 + (height - 0.18) / rows - 0.02
      p.box(look.timber, a + 0.025, b - 0.025, y0, y1, face - 0.012, face + 0.012, 0.009, 2)
      const y = (y0 + y1) / 2
      const c = (a + b) / 2
      const f = face + drawers * 0.012
      p.tube(look.handle, [[c - 0.055, y, f], [c - 0.05, y - 0.012, f + drawers * 0.022], [c + 0.05, y - 0.012, f + drawers * 0.022], [c + 0.055, y, f]], 0.006, 14)
    }
  }
  // Modesty panel, apron and top.
  const far = drawers < 0 ? z1 - 0.1 : z0 + 0.1
  p.box(look.timber, x0 + 0.05 + width, x1 - 0.05 - width, 0.2, height - 0.05, far - 0.012, far + 0.012, 0.004, 1)
  p.box(look.timber, x0 + 0.05 + width, x1 - 0.05 - width, height - 0.17, height - 0.05, face - 0.012, face + 0.012, 0.008, 2)
  p.box(look.top, x0, x1, height - 0.05, height, z0, z1, 0.014, 4)
}

/** A swivel chair on five castors. `turn` is the way it faces, 0 = +Z. */
export function swivelChair(parent: Object3D, seat: MeshStandardMaterial, frame: MeshStandardMaterial, x: number, z: number, turn: number, tall = false): Group {
  const p = new Piece('chair', parent)
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2
    p.tube(frame, [[0, 0.13, 0], [Math.cos(a) * 0.15, 0.11, Math.sin(a) * 0.15], [Math.cos(a) * 0.28, 0.07, Math.sin(a) * 0.28]], 0.02, 10)
    p.ball(frame, Math.cos(a) * 0.28, 0.032, Math.sin(a) * 0.28, 0.032)
  }
  p.rod(frame, [0, 0.12, 0], [0, 0.42, 0], 0.028)
  p.box(seat, -0.25, 0.25, 0.42, 0.52, -0.24, 0.25, 0.045, 4)
  p.tube(frame, [[0, 0.42, -0.16], [0, 0.46, -0.29], [0, 0.66, -0.3]], 0.018, 14)
  const top = tall ? 1.22 : 0.96
  p.box(seat, -0.22, 0.22, 0.58, top, -0.3, -0.22, 0.038, 4)
  for (const s of [-1, 1]) p.tube(frame, [[s * 0.23, 0.45, -0.1], [s * 0.3, 0.55, -0.12], [s * 0.3, 0.68, -0.1], [s * 0.3, 0.69, 0.12], [s * 0.29, 0.62, 0.17]], 0.014, 22)
  const group = p.bake()
  group.position.set(x, 0, z)
  group.rotation.y = turn
  return group
}

/** A bank of steel cabinets standing along a side wall. */
export function filingCabinets(parent: Object3D, name: string, steel: MeshStandardMaterial, m: LodgeMaterials, wallX: number, z0: number, count: number, away: 1 | -1): Group {
  const p = new Piece(name, parent)
  const depth = 0.62
  const range = (a: number, b: number): [number, number] => (away > 0 ? [wallX + a, wallX + b] : [wallX - b, wallX - a])
  for (let i = 0; i < count; i += 1) {
    const a = z0 + i * 0.6
    p.box(steel, ...range(0.02, depth - 0.02), 0.02, 1.36, a, a + 0.58, 0.008, 2)
    for (let d = 0; d < 4; d += 1) {
      const y = 0.05 + d * 0.325
      p.box(steel, ...range(depth - 0.03, depth), y, y + 0.31, a + 0.018, a + 0.562, 0.01, 2)
      p.box(m.steel, ...range(depth, depth + 0.012), y + 0.2, y + 0.255, a + 0.23, a + 0.35, 0.003, 1)
      p.box(m.paper, ...range(depth + 0.004, depth + 0.013), y + 0.207, y + 0.248, a + 0.238, a + 0.342, 0.001, 1)
      const [h] = range(depth + 0.03, depth + 0.031)
      const [f] = range(depth, depth + 0.001)
      p.tube(m.steel, [[f, y + 0.12, a + 0.22], [h, y + 0.115, a + 0.235], [h, y + 0.115, a + 0.345], [f, y + 0.12, a + 0.36]], 0.006, 12)
    }
    p.rod(m.steel, [range(depth, depth)[0], 1.3, a + 0.52], [range(depth + 0.008, depth)[0], 1.3, a + 0.52], 0.012)
  }
  return p.bake()
}

/** Manila folders in an untidy heap. */
export function folders(p: Piece, x: number, y: number, z: number, count: number, turn = 0): void {
  const manila = [mat(0xc9a56a, 0.9), mat(0xb98f58, 0.9), mat(0xa9b08c, 0.9)]
  const paper = mat(0xe9e1cc, 0.95)
  for (let i = 0; i < count; i += 1) {
    const dx = ((i * 7) % 5) * 0.008 - 0.016 + Math.sin(turn + i) * 0.006
    const dz = ((i * 3) % 4) * 0.009 - 0.012
    p.box(manila[i % 3]!, x - 0.12 + dx, x + 0.12 + dx, y + i * 0.017, y + 0.004 + i * 0.017, z - 0.16 + dz, z + 0.16 + dz, 0.001, 1)
    p.box(paper, x - 0.105 + dx, x + 0.115 + dx, y + 0.004 + i * 0.017, y + 0.014 + i * 0.017, z - 0.15 + dz, z + 0.15 + dz, 0.001, 1)
  }
  const top = y + count * 0.017
  p.box(manila[count % 3]!, x - 0.12, x + 0.12, top - 0.002, top + 0.002, z - 0.16, z + 0.16, 0.001, 1)
}

/** A push-button desk telephone. `turn` is the way the buttons face. */
export function deskPhone(parent: Object3D, body: MeshStandardMaterial, keys: MeshStandardMaterial, x: number, y: number, z: number, turn: number): void {
  const p = new Piece('phone', parent)
  p.box(body, -0.11, 0.11, 0, 0.045, -0.1, 0.1, 0.014, 3)
  p.box(body, -0.11, -0.045, 0.03, 0.065, -0.1, 0.1, 0.012, 3)
  p.box(body, -0.103, -0.052, 0.07, 0.098, -0.11, 0.11, 0.014, 4)
  for (const s of [-1, 1]) p.box(body, -0.108, -0.047, 0.05, 0.098, s * 0.085 - 0.028, s * 0.085 + 0.028, 0.014, 3)
  for (let r = 0; r < 4; r += 1) for (let c = 0; c < 3; c += 1) p.box(keys, -0.015 + c * 0.034, 0.01 + c * 0.034, 0.044, 0.052, 0.05 - r * 0.032 - 0.01, 0.05 - r * 0.032 + 0.012, 0.003, 1)
  const cord: [number, number, number][] = []
  for (let i = 0; i <= 40; i += 1) {
    const t = i / 40
    const a = t * Math.PI * 16
    cord.push([-0.08 - Math.sin(t * Math.PI) * 0.1 + Math.cos(a) * 0.007, 0.01 + Math.sin(a) * 0.006, 0.11 - t * 0.22])
  }
  p.tube(body, cord, 0.003, 140)
  const group = p.bake()
  group.position.set(x, y, z)
  group.rotation.y = turn
}

/** Wooden venetian blind over a window in a wall that runs along x. `fall` is how far down it is. */
export function venetian(parent: Object3D, slats: MeshStandardMaterial, x0: number, x1: number, top: number, bottom: number, z: number, away: 1 | -1, tilt: number): void {
  const p = new Piece('blind', parent)
  const pitch = 0.052
  p.box(slats, x0, x1, top - 0.045, top, z - 0.03, z + 0.03, 0.006, 2)
  for (let y = top - 0.075; y > bottom + 0.03; y -= pitch) {
    p.cloth(slats, 1, 2, (u, v) => {
      const d = (v - 0.5) * 0.05
      return [x0 + (x1 - x0) * u, y + d * Math.sin(tilt) * away + 0.003 * (1 - (v * 2 - 1) ** 2), z + d * Math.cos(tilt)]
    }, [x1 - x0, 0.05])
  }
  p.box(slats, x0, x1, bottom, bottom + 0.022, z - 0.025, z + 0.025, 0.005, 1)
  for (const x of [x0 + 0.14, (x0 + x1) / 2, x1 - 0.14]) p.box(slats, x - 0.006, x + 0.006, bottom, top, z - 0.027 * away, z - 0.025 * away, 0, 1)
  p.rod(slats, [x1 - 0.06, top - 0.04, z - away * 0.05], [x1 - 0.06, top - 0.8, z - away * 0.05], 0.003)
  // Not tagged as wall: the sun comes through between the slats.
  p.bake({ storey: 0 })
}

export function blindMaterial(color: number): MeshStandardMaterial {
  const slats = mat(color, 0.7)
  slats.side = DoubleSide
  return slats
}

/** A sash window's frame in a wall along x whose inside face is at `z`. `away` points outdoors. */
export function sash(parent: Object3D, m: LodgeMaterials, timber: MeshStandardMaterial, x0: number, x1: number, y0: number, y1: number, z: number, away: 1 | -1): void {
  const p = new Piece('sash', parent)
  const at = (d0: number, d1: number): [number, number] => {
    const a = z + away * d0
    const b = z + away * d1
    return [Math.min(a, b), Math.max(a, b)]
  }
  const mid = (y0 + y1) / 2
  const [f0, f1] = at(0.05, 0.12)
  for (const x of [x0, x1 - 0.055, (x0 + x1) / 2 - 0.02]) p.box(timber, x, x + (x === (x0 + x1) / 2 - 0.02 ? 0.04 : 0.055), y0, y1, f0, f1, 0.008, 2)
  for (const y of [y0, mid - 0.025, y1 - 0.055]) p.box(timber, x0, x1, y, y + 0.055, f0, f1, 0.008, 2)
  // Architrave and sill, on the room side.
  const [a0, a1] = at(-0.05, 0.02)
  p.box(timber, x0 - 0.1, x0, y0 - 0.02, y1 + 0.1, a0, a1, 0.012, 2)
  p.box(timber, x1, x1 + 0.1, y0 - 0.02, y1 + 0.1, a0, a1, 0.012, 2)
  p.box(timber, x0 - 0.13, x1 + 0.13, y1, y1 + 0.13, ...at(-0.06, 0.02), 0.012, 2)
  p.box(timber, x0 - 0.16, x1 + 0.16, y0 - 0.055, y0, ...at(-0.15, 0.06), 0.014, 3)
  p.box(timber, x0 - 0.08, x1 + 0.08, y0 - 0.15, y0 - 0.055, ...at(-0.04, 0.02), 0.01, 2)
  p.bake({ storey: 0 })
  const pane = new Mesh(new PlaneGeometry(x1 - x0, y1 - y0), m.glass)
  pane.position.set((x0 + x1) / 2, mid, z + away * 0.085)
  pane.userData = { kind: 'wall', storey: 0, normal: OUT[away > 0 ? 'back' : 'front'].clone() }
  parent.add(pane)
}

/** What is outside a window: a painted street, a little way off so it shifts as you walk. */
export function outlook(parent: Object3D, map: Texture, x: number, y: number, z: number, width: number, height: number, away: 1 | -1): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ map })
  const mesh = new Mesh(new PlaneGeometry(width, height), material)
  mesh.position.set(x, y, z)
  mesh.rotation.y = away > 0 ? Math.PI : 0
  mesh.userData = { kind: 'scenery' }
  parent.add(mesh)
  return material
}

/** A jacket or long coat on a hook at (x, y, z), its front turned to `turn`. */
export function hangingCoat(parent: Object3D, cloth: MeshStandardMaterial, button: MeshStandardMaterial, x: number, y: number, z: number, turn: number, length: number): void {
  const p = new Piece('coat', parent)
  const half = (v: number): number => 0.045 + 0.165 * Math.min(1, v * 7) ** 0.6 + 0.03 * v
  p.cloth(cloth, 40, 22, (u, v) => {
    const a = u * Math.PI * 2
    const fold = 1 + 0.07 * Math.sin(a * 7 + 1) * v
    const drop = v * length + 0.05 * Math.abs(Math.cos(a)) * Math.min(1, v * 7)
    return [Math.cos(a) * half(v) * fold, -drop, Math.sin(a) * (0.05 + 0.055 * Math.min(1, v * 4)) * fold]
  }, [1, 1])
  for (const s of [-1, 1]) {
    p.tube(cloth, [[s * 0.16, -0.07, 0], [s * 0.225, -0.16, 0.01], [s * 0.245, -0.36, 0.025], [s * 0.235, -0.6, 0.05]], 0.052, 18)
    p.cloth(cloth, 4, 8, (u, v) => [s * (0.012 + (0.075 - 0.05 * v) * u), -0.02 - v * 0.3, 0.075 + 0.045 * Math.min(1, v * 4) + 0.012 * (1 - v)], [0.1, 0.3])
  }
  p.tube(cloth, [[-0.05, 0.015, -0.03], [0, 0.03, -0.045], [0.05, 0.015, -0.03]], 0.018, 10)
  for (let i = 0; i < 3; i += 1) p.ball(button, 0.012, -0.4 - i * 0.11, 0.118, 0.009, 0.6)
  const group = p.bake()
  group.position.set(x, y, z)
  group.rotation.y = turn
}

/** A round wall clock on the back or front wall, stopped at the given time. */
export function wallClock(parent: Object3D, name: string, m: LodgeMaterials, rim: MeshStandardMaterial, x: number, y: number, z: number, away: 1 | -1, radius: number): { group: Group; set(hours: number, minutes: number): void } {
  const p = new Piece(name, parent)
  p.rod(rim, [x, y, z], [x, y, z - away * 0.06], radius)
  p.rod(m.paper, [x, y, z - away * 0.05], [x, y, z - away * 0.064], radius * 0.88)
  for (let i = 0; i < 60; i += 1) {
    const a = (i / 60) * Math.PI * 2
    const r = radius * (i % 5 === 0 ? 0.74 : 0.79)
    p.rod(m.black, [x + Math.sin(a) * r, y + Math.cos(a) * r, z - away * 0.065], [x + Math.sin(a) * radius * 0.83, y + Math.cos(a) * radius * 0.83, z - away * 0.065], i % 5 === 0 ? 0.004 : 0.0018)
  }
  p.ball(m.black, x, y, z - away * 0.07, 0.01)
  const group = p.bake({ castShadow: false, storey: 0, wall: OUT[away > 0 ? 'back' : 'front'] })
  const hand = (length: number, width: number, depth: number): Mesh => {
    const h = new Piece('hand', group)
    h.box(m.black, -width / 2, width / 2, -length * 0.18, length, -0.002, 0.002, 0.001, 1)
    const g = h.bake({ castShadow: false, storey: 0, wall: OUT[away > 0 ? 'back' : 'front'] })
    g.position.set(x, y, z - away * depth)
    return g as unknown as Mesh
  }
  const hour = hand(radius * 0.46, 0.014, 0.068)
  const minute = hand(radius * 0.7, 0.009, 0.072)
  return {
    group,
    set(hours, minutes) {
      // Seen from inside the room, clockwise runs toward -x on the back wall.
      minute.rotation.z = away * (minutes / 60) * Math.PI * 2
      hour.rotation.z = away * ((hours + minutes / 60) / 12) * Math.PI * 2
    },
  }
}

