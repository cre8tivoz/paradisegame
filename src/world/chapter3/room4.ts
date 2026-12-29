import { Box3, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type Object3D, PlaneGeometry, PointLight, Vector3 } from 'three'
import type { LodgeMaterials } from '../chapter1/groundFloor.ts'
import { pendant } from '../chapter1/groundFloor.ts'
import { dressWall, panelDoor, type Trim } from '../chapter1/joinery.ts'
import { canvasTexture } from '../chapter2/canvas.ts'
import type { WalkableRegion } from '../collision.ts'
import { Piece, surface } from '../detail.ts'
import { aabb, ceiling, floor, mat, slab, tagStorey, walk, wall } from '../kit.ts'
import { DOOR_HEIGHT, FIRST_CEILING, FIRST_FLOOR, HALL_X1, LODGE_RIGHT, WALL_THICKNESS } from '../layout.ts'

/**
 * Room 4, at the back of the first floor: Mark's room, over the kitchen. Shut
 * until Chapter 3. Its window looks straight down on the shed and the back gate.
 */

const F = FIRST_FLOOR
const H = FIRST_CEILING
const [X0, X1, Z0, Z1] = [HALL_X1, LODGE_RIGHT, 7.35, 10.5]
export const ROOM_4_DOOR = { z0: 8.1, z1: 9.0 } as const
export const ROOM_4_WINDOW = { x0: 3.4, x1: 4.5, y0: F + 0.95, y1: F + 2.35 } as const

const OUTWARD = { front: new Vector3(0, 0, -1), back: new Vector3(0, 0, 1), left: new Vector3(-1, 0, 0), right: new Vector3(1, 0, 0) }

export interface Room4 {
  readonly group: Group
  readonly props: Record<'door' | 'bed' | 'wardrobe' | 'basin' | 'glass' | 'bin' | 'window' | 'table', Object3D>
  /** Furnish and light it, ready to be let into. */
  setUsed(on: boolean): void
  setOpen(open: boolean): void
}

export function buildRoom4(parent: Object3D, m: LodgeMaterials, hall: MeshStandardMaterial, solids: Box3[], floors: WalkableRegion[]): Room4 {
  const D = ROOM_4_DOOR
  const W = ROOM_4_WINDOW
  const inner = X0 - WALL_THICKNESS

  // === The hall wall, with the doorway in it ===
  wall(parent, solids, hall, inner, X0, F, H, 5.2, D.z0, OUTWARD.right, 1)
  wall(parent, solids, hall, inner, X0, F, H, D.z1, Z1, OUTWARD.right, 1)
  wall(parent, solids, hall, inner, X0, F + DOOR_HEIGHT, H, D.z0, D.z1, OUTWARD.right, 1)

  // The door, shut, and the same door standing open.
  const leaf = (name: string, x: number, turn: number): Group => {
    const p = new Piece(name, parent)
    panelDoor(p, m.timberWarm, m.brass, D.z1 - D.z0, DOOR_HEIGHT)
    const group = p.bake({ storey: 1, wall: OUTWARD.right })
    group.position.set(x, F, D.z0)
    group.rotation.y = turn
    const plate = new Mesh(new PlaneGeometry(0.11, 0.09), new MeshStandardMaterial({ map: numberTexture('4'), roughness: 0.35, metalness: 0.4 }))
    plate.position.set(0.45, 1.72, 0.026)
    group.add(tagStorey(plate, 1, 'wall', OUTWARD.right))
    return group
  }
  // Doors that move live in their own holders: the cutaway works on what is inside them.
  const shut = new Group()
  const open = new Group()
  parent.add(shut, open)
  shut.add(leaf('room4.door', inner - 0.022, -Math.PI / 2))
  open.add(leaf('room4.door.open', X0 + 0.02, -0.06))
  const frame = new Piece('room4.frame', parent)
  for (const at of [D.z0 - 0.1, D.z1]) frame.box(m.timber, inner - 0.03, inner + 0.01, F, F + DOOR_HEIGHT + 0.1, at, at + 0.1, 0.01)
  frame.box(m.timber, inner - 0.036, inner + 0.01, F + DOOR_HEIGHT, F + DOOR_HEIGHT + 0.13, D.z0 - 0.12, D.z1 + 0.12, 0.012)
  for (const at of [D.z0, D.z1 - 0.02]) frame.box(m.timber, inner, X0 + 0.012, F, F + DOOR_HEIGHT, at, at + 0.02, 0.003)
  frame.bake({ storey: 1, wall: OUTWARD.right })
  const doorShut = aabb(inner, X0, F, F + DOOR_HEIGHT, D.z0, D.z1)
  const doorOpen = aabb(X0, X0 + 0.9, F, F + DOOR_HEIGHT, D.z0 - 0.04, D.z0 + 0.03)
  const doorSolid = doorShut.clone()
  solids.push(doorSolid)

  // === The window, seen from the yard all along ===
  const sash = new Piece('room4.sash', parent)
  const mid = (W.y0 + W.y1) / 2
  for (const x of [W.x0, W.x1 - 0.05]) sash.box(m.cream, x, x + 0.05, W.y0, W.y1, Z1 + 0.06, Z1 + 0.13, 0.008)
  for (const y of [W.y0, mid - 0.025, W.y1 - 0.05]) sash.box(m.cream, W.x0, W.x1, y, y + 0.05, Z1 + 0.06, Z1 + 0.13, 0.008)
  sash.box(m.cream, W.x0 - 0.1, W.x1 + 0.1, W.y0 - 0.08, W.y0, Z1 + 0.1, Z1 + 0.34, 0.012)
  for (const x of [W.x0 - 0.1, W.x1]) sash.box(m.cream, x, x + 0.1, W.y0, W.y1 + 0.1, Z1 + 0.24, Z1 + 0.27, 0.006)
  sash.box(m.cream, W.x0 - 0.1, W.x1 + 0.1, W.y1, W.y1 + 0.12, Z1 + 0.24, Z1 + 0.28, 0.006)
  sash.bake({ storey: 1, wall: OUTWARD.back })
  const pane = new Mesh(new PlaneGeometry(W.x1 - W.x0, W.y1 - W.y0), m.glass)
  pane.position.set((W.x0 + W.x1) / 2, mid, Z1 + 0.09)
  parent.add(tagStorey(pane, 1, 'wall', OUTWARD.back))
  // A drawn blind, while there is nothing behind it.
  const drawn = new Group()
  parent.add(drawn)
  const blind = new Piece('room4.blind', drawn)
  blind.box(mat(0xb9ad8c, 0.9), W.x0 + 0.01, W.x1 - 0.01, W.y0, W.y1, Z1 + 0.03, Z1 + 0.045, 0.002, 1)
  blind.bake({ storey: 1, wall: OUTWARD.back })

  // === The room ===
  const group = new Group()
  group.name = 'room4'
  parent.add(group)
  // The bare room is always there: the lodge is seen cut open long before it is let.
  const shell = new Group()
  shell.name = 'room4.shell'
  parent.add(shell)

  const boards = surface('floorboards-oak', [1.9, 1.9], { roughness: 0.6, relief: 0.6, color: 0x9c8468 })
  const paper = surface('wallpaper-floral', 1.3, { roughness: 0.94, relief: 0.3, color: 0xa9ab8e })
  floor(shell, boards, X0, X1, F - 0.12, F + 0.005, Z0, Z1, 1).receiveShadow = true
  floor(shell, boards, inner, X0, F - 0.12, F + 0.005, D.z0, D.z1, 1).receiveShadow = true
  walk(floors, 'floorboard', X0, X1, Z0, Z1, F)
  walk(floors, 'floorboard', inner - 0.05, X0 + 0.05, D.z0, D.z1, F)
  ceiling(shell, m.plaster, X0, X1, H - 0.01, H + 0.08, Z0, Z1, 1)
  wall(shell, solids, paper, X0, X1, F, H, Z0 - WALL_THICKNESS, Z0, OUTWARD.front, 1)
  const sheet = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, out: Vector3): void => {
    const mesh = slab(shell, paper, x0, x1, y0, y1, z0, z1)
    mesh.castShadow = false
    tagStorey(mesh, 1, 'wall', out)
  }
  const L = 0.012
  sheet(X0, X0 + L, F, H, Z0, D.z0, OUTWARD.left)
  sheet(X0, X0 + L, F, H, D.z1, Z1, OUTWARD.left)
  sheet(X0, X0 + L, F + DOOR_HEIGHT, H, D.z0, D.z1, OUTWARD.left)
  sheet(X1 - L, X1, F, H, Z0, Z1, OUTWARD.right)
  sheet(X0, W.x0, F, H, Z1 - L, Z1, OUTWARD.back)
  sheet(W.x1, X1, F, H, Z1 - L, Z1, OUTWARD.back)
  sheet(W.x0, W.x1, F, W.y0, Z1 - L, Z1, OUTWARD.back)
  sheet(W.x0, W.x1, W.y1, H, Z1 - L, Z1, OUTWARD.back)

  const trim: Trim = { skirting: m.timber, rail: m.timber, plaster: m.plaster }
  const run = (name: string, from: readonly [number, number], to: readonly [number, number], out: readonly [number, number], normal: Vector3, gaps: ReadonlyArray<readonly [number, number]> = [], breaks: ReadonlyArray<readonly [number, number]> = []): void => {
    const p = new Piece(name, shell)
    dressWall(p, trim, from, to, out, F, H, gaps, breaks)
    p.bake({ castShadow: false, storey: 1, wall: normal })
  }
  run('room4.trim.front', [X0, Z0], [X1, Z0], [0, 1], OUTWARD.front)
  run('room4.trim.back', [X0, Z1 - L], [X1, Z1 - L], [0, -1], OUTWARD.back)
  run('room4.trim.left', [X0 + L, Z0], [X0 + L, Z1], [1, 0], OUTWARD.left, [[D.z0 - Z0 - 0.1, D.z1 - Z0 + 0.1]])
  run('room4.trim.right', [X1 - L, Z0], [X1 - L, Z1], [-1, 0], OUTWARD.right)
  const casing = new Piece('room4.casing', shell)
  for (const z of [D.z0 - 0.1, D.z1]) casing.box(m.timber, X0, X0 + 0.035, F, F + DOOR_HEIGHT + 0.1, z, z + 0.1, 0.01)
  casing.box(m.timber, X0, X0 + 0.04, F + DOOR_HEIGHT, F + DOOR_HEIGHT + 0.12, D.z0 - 0.12, D.z1 + 0.12, 0.012)
  casing.bake({ castShadow: false, storey: 1, wall: OUTWARD.left })

  const window = new Group()
  window.name = 'room4.window'
  group.add(window)
  const architrave = new Piece('room4.architrave', window)
  const f = Z1 - L
  for (const x of [W.x0 - 0.1, W.x1]) architrave.box(m.timber, x, x + 0.1, W.y0 - 0.02, W.y1 + 0.1, f - 0.035, f + 0.01, 0.01)
  architrave.box(m.timber, W.x0 - 0.13, W.x1 + 0.13, W.y1, W.y1 + 0.13, f - 0.045, f + 0.01, 0.012)
  architrave.box(m.timber, W.x0 - 0.15, W.x1 + 0.15, W.y0 - 0.05, W.y0, f - 0.11, f + 0.07, 0.012)
  // The blind is up. He has been watching.
  architrave.rod(mat(0xb9ad8c, 0.9), [W.x0 + 0.02, W.y1 - 0.04, f + 0.03], [W.x1 - 0.02, W.y1 - 0.04, f + 0.03], 0.035)
  architrave.box(mat(0xb9ad8c, 0.9), W.x0 + 0.03, W.x1 - 0.03, W.y1 - 0.2, W.y1 - 0.04, f + 0.055, f + 0.06, 0.001, 1)
  architrave.bake({ castShadow: false, storey: 1, wall: OUTWARD.back })

  const own: Box3[] = []
  const add = (x0: number, x1: number, h: number, z0: number, z1: number): void => {
    own.push(aabb(x0, x1, F, F + h, z0, z1))
  }

  // === Bed: iron, single, made too neatly ===
  const bed = new Piece('room4.bed', group)
  const iron = mat(0x2c2f30, 0.5, 0.5)
  const blanket = surface('carpet-brown', 0.7, { roughness: 1, relief: 1.2, color: 0x8b98a0 })
  const linen = mat(0xd9d4c6, 0.95)
  const [bx0, bx1, bz0, bz1] = [4.32, 6.3, 7.44, 8.36]
  for (const [x, h] of [[bx0, 0.78], [bx1, 1.08]] as const) {
    bed.tube(iron, [[x, F, bz0], [x, F + h - 0.14, bz0], [x, F + h - 0.02, bz0 + 0.1], [x, F + h, bz0 + 0.24], [x, F + h, bz1 - 0.24], [x, F + h - 0.02, bz1 - 0.1], [x, F + h - 0.14, bz1], [x, F, bz1]], 0.018, 60)
    bed.rod(iron, [x, F + 0.36, bz0], [x, F + 0.36, bz1], 0.012)
    for (let i = 1; i < 6; i += 1) bed.rod(iron, [x, F + 0.36, bz0 + (i * (bz1 - bz0)) / 6], [x, F + h - (i === 1 || i === 5 ? 0.03 : 0.004), bz0 + (i * (bz1 - bz0)) / 6], 0.0075)
  }
  for (const z of [bz0 + 0.02, bz1 - 0.02]) bed.box(iron, bx0, bx1, F + 0.28, F + 0.33, z - 0.015, z + 0.015, 0.004)
  bed.box(linen, bx0 + 0.04, bx1 - 0.04, F + 0.32, F + 0.52, bz0 + 0.03, bz1 - 0.03, 0.06, 5)
  bed.box(blanket, bx0 + 0.03, bx1 - 0.52, F + 0.3, F + 0.545, bz0 + 0.012, bz1 - 0.012, 0.05, 5)
  bed.box(linen, bx1 - 0.6, bx1 - 0.46, F + 0.36, F + 0.553, bz0 + 0.014, bz1 - 0.014, 0.04, 4)
  bed.box(linen, bx1 - 0.44, bx1 - 0.06, F + 0.5, F + 0.65, bz0 + 0.14, bz1 - 0.14, 0.07, 6)
  const bedGroup = bed.bake({ storey: 1 })
  add(bx0 - 0.02, bx1 + 0.05, 0.7, bz0 - 0.02, bz1 + 0.02)

  // === Wardrobe, both doors open, wire hangers and nothing else ===
  const robe = new Piece('room4.wardrobe', group)
  const [rx0, rx1, rz0, rz1, rh] = [2.0, 2.95, 9.96, 10.47, 1.95]
  robe.box(m.timberWarm, rx0, rx0 + 0.03, F + 0.08, F + rh, rz0, rz1, 0.006)
  robe.box(m.timberWarm, rx1 - 0.03, rx1, F + 0.08, F + rh, rz0, rz1, 0.006)
  robe.box(m.timber, rx0, rx1, F + 0.08, F + rh, rz1 - 0.02, rz1, 0.003, 1)
  robe.box(m.timberWarm, rx0 - 0.02, rx1 + 0.02, F, F + 0.16, rz0 - 0.02, rz1, 0.012)
  robe.box(m.timberWarm, rx0 - 0.03, rx1 + 0.03, F + rh, F + rh + 0.07, rz0 - 0.04, rz1, 0.02, 3)
  robe.rod(m.brass, [rx0 + 0.03, F + 1.72, 10.24], [rx1 - 0.03, F + 1.72, 10.24], 0.011)
  for (const [x, lean] of [[2.2, 0.1], [2.29, -0.06], [2.62, 0.2]] as const) {
    robe.tube(m.steel, [[x, F + 1.735, 10.24], [x + lean * 0.1, F + 1.66, 10.24], [x + lean * 0.4, F + 1.55, 10.05], [x + lean * 0.4, F + 1.54, 10.42], [x + lean * 0.1, F + 1.66, 10.245]], 0.0026, 30)
  }
  for (const [x, side] of [[rx0, -1], [rx1, 1]] as const) {
    const [a, b] = [x + side * 0.02, x + side * 0.05]
    robe.box(m.timberWarm, Math.min(a, b), Math.max(a, b), F + 0.17, F + rh - 0.01, rz0 - 0.46, rz0 - 0.005, 0.006)
    robe.box(m.timber, Math.min(a, b) - 0.004, Math.max(a, b) + 0.004, F + 0.3, F + 1.8, rz0 - 0.4, rz0 - 0.08, 0.01)
  }
  const robeGroup = robe.bake({ storey: 1 })
  add(rx0 - 0.06, rx1 + 0.06, 1.95, rz0 - 0.47, rz1)

  // === Table and chair under the window ===
  const table = new Piece('room4.table', group)
  const [tx0, tx1, tz0, tz1, ty] = [3.38, 4.52, 9.88, 10.42, F + 0.74]
  table.box(m.timberWarm, tx0, tx1, ty - 0.03, ty, tz0, tz1, 0.01, 3)
  table.box(m.timber, tx0 + 0.05, tx1 - 0.05, ty - 0.12, ty - 0.03, tz0 + 0.04, tz1 - 0.04, 0.004)
  for (const x of [tx0 + 0.06, tx1 - 0.06]) for (const z of [tz0 + 0.06, tz1 - 0.06]) table.turned(m.timberWarm, x, F, z, [[0.012, 0], [0.018, 0.08], [0.024, 0.5], [0.03, 0.56], [0.03, 0.64]], 14)
  // An ashtray that has had some use, matches, and the paper.
  table.turned(mat(0x7c2b20, 0.35), 3.62, ty, 10.1, [[0, 0.004], [0.05, 0.004], [0.062, 0.022], [0.068, 0.022], [0.06, 0], [0, 0]], 24)
  for (let i = 0; i < 7; i += 1) table.rod(mat(i % 2 === 0 ? 0xe8e0cc : 0xc58a4a, 0.9), [3.62 + Math.cos(i * 2.4) * 0.03, ty + 0.012 + (i % 3) * 0.004, 10.1 + Math.sin(i * 2.4) * 0.03], [3.62 + Math.cos(i * 2.4 + 0.9) * 0.012, ty + 0.018 + (i % 3) * 0.004, 10.1 + Math.sin(i * 2.4 + 0.9) * 0.012], 0.0038)
  table.box(mat(0x274a78, 0.7), 3.72, 3.77, ty, ty + 0.012, 10.02, 10.06, 0.002, 1)
  table.box(m.paper, 3.92, 4.34, ty, ty + 0.014, 10.0, 10.3, 0.003, 1)
  for (let i = 0; i < 6; i += 1) table.box(m.black, 3.95, 4.12, ty + 0.0145, ty + 0.0152, 10.03 + i * 0.04, 10.036 + i * 0.04, 0, 1)
  table.box(mat(0x6d6a64, 0.9), 4.15, 4.31, ty + 0.0145, ty + 0.0152, 10.1, 10.27, 0, 1)
  const tableGroup = table.bake({ storey: 1 })
  add(tx0, tx1, 0.76, tz0, tz1)
  const chair = new Piece('room4.chair', group)
  for (const [x, z] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.19], [0.19, 0.19]] as const) chair.rod(m.timber, [x, 0, z], [x * 0.92, z < 0 ? 0.95 : 0.45, z], 0.016)
  chair.box(m.timberWarm, -0.215, 0.215, 0.44, 0.47, -0.21, 0.21, 0.012, 3)
  for (const y of [0.62, 0.76, 0.9]) chair.box(m.timber, -0.18, 0.18, y - 0.03, y + 0.03, -0.192, -0.172, 0.008)
  const chairGroup = chair.bake({ storey: 1 })
  chairGroup.position.set(3.2, F, 9.55)
  chairGroup.rotation.y = 0.7
  add(2.98, 3.42, 0.9, 9.34, 9.76)

  // === Washbasin, mirror, and the glass he left on the shelf ===
  const china = mat(0xe9e6dc, 0.16)
  const basin = new Piece('room4.basin', group)
  const bz = 9.45
  basin.box(china, 5.98, 6.385, F + 0.72, F + 0.8, bz - 0.27, bz + 0.27, 0.035, 5)
  basin.turned(china, 6.16, F + 0.6, bz, [[0, 0], [0.05, 0], [0.13, 0.05], [0.17, 0.14], [0.17, 0.2]], 30)
  basin.turned(mat(0xb9b8b0, 0.3), 6.15, F + 0.8, bz, [[0.15, 0.003], [0.12, -0.012], [0.03, -0.03], [0, -0.032]], 30)
  basin.rod(m.steel, [6.18, F + 0.62, bz], [6.18, F + 0.3, bz], 0.02)
  basin.tube(m.steel, [[6.18, F + 0.34, bz], [6.2, F + 0.24, bz], [6.3, F + 0.26, bz], [6.39, F + 0.32, bz]], 0.018, 20)
  for (const s of [-1, 1]) {
    basin.tube(m.steel, [[6.33, F + 0.8, bz + s * 0.12], [6.33, F + 0.88, bz + s * 0.12], [6.27, F + 0.89, bz + s * 0.12], [6.25, F + 0.86, bz + s * 0.12]], 0.01, 16)
    basin.turned(m.steel, 6.33, F + 0.89, bz + s * 0.12, [[0, 0], [0.022, 0], [0.026, 0.014], [0, 0.02]], 14)
  }
  basin.box(china, 6.27, 6.39, F + 1.12, F + 1.14, bz - 0.28, bz + 0.28, 0.008, 3)
  basin.box(m.timber, 6.365, 6.39, F + 1.24, F + 1.88, bz - 0.24, bz + 0.24, 0.008, 2)
  basin.box(new MeshStandardMaterial({ color: 0xaab4b2, metalness: 0.75, roughness: 0.2 }), 6.36, 6.37, F + 1.27, F + 1.85, bz - 0.21, bz + 0.21, 0, 1)
  basin.box(mat(0xd9cfa8, 0.6), 6.0, 6.06, F + 0.8, F + 0.822, bz + 0.17, bz + 0.25, 0.008, 3)
  const towel = mat(0x8a9a8c, 1)
  towel.side = 2
  basin.rod(m.steel, [6.34, F + 0.98, bz - 0.62], [6.34, F + 0.98, bz - 0.32], 0.008)
  basin.cloth(towel, 10, 10, (u, v) => [6.325 - 0.012 * Math.sin(u * 14), F + 0.98 - v * 0.46, bz - 0.6 + u * 0.26], [0.3, 0.5])
  const basinGroup = basin.bake({ storey: 1 })
  add(5.96, 6.4, 1.2, bz - 0.28, bz + 0.28)
  const glass = new Piece('room4.glass', group)
  const tumbler = new MeshPhysicalMaterial({ color: 0xdceae6, transparent: true, opacity: 0.42, roughness: 0.05, side: 2 })
  glass.turned(tumbler, 6.32, F + 1.14, bz + 0.14, [[0, 0.006], [0.028, 0.006], [0.034, 0.1], [0.036, 0.1], [0.03, 0], [0, 0]], 24)
  glass.turned(mat(0x9a5a1a, 0.15), 6.32, F + 1.147, bz + 0.14, [[0, 0], [0.0275, 0], [0.0285, 0.012], [0, 0.012]], 20)
  const glassGroup = glass.bake({ storey: 1, castShadow: false })

  // === Bin, with something torn in it ===
  const bin = new Piece('room4.bin', group)
  bin.turned(mat(0x44584c, 0.5, 0.3), 4.92, F, 10.18, [[0, 0.01], [0.105, 0.01], [0.135, 0.3], [0.142, 0.3], [0.142, 0.31], [0.128, 0.31], [0.1, 0.02], [0, 0.02]], 26)
  bin.box(mat(0x2a5e8c, 0.6), 4.85, 4.98, F + 0.18, F + 0.36, 10.15, 10.157, 0.001, 1)
  for (let i = 0; i < 4; i += 1) bin.ball(m.paper, 4.88 + (i % 2) * 0.08, F + 0.2 + i * 0.012, 10.13 + Math.floor(i / 2) * 0.09, 0.045, 0.8)
  const binGroup = bin.bake({ storey: 1 })
  add(4.78, 5.06, 0.32, 10.04, 10.32)

  // === Bedside cupboard, rug ===
  const side = new Piece('room4.bedside', group)
  side.box(m.timberWarm, 5.98, 6.36, F + 0.06, F + 0.56, 8.5, 8.86, 0.01)
  side.box(m.timber, 5.95, 6.375, F + 0.55, F + 0.58, 8.47, 8.89, 0.01)
  side.box(m.timber, 5.968, 5.985, F + 0.12, F + 0.5, 8.54, 8.82, 0.008)
  side.ball(m.brass, 5.958, F + 0.34, 8.58, 0.013)
  side.turned(m.brass, 6.18, F + 0.58, 8.68, [[0, 0], [0.06, 0], [0.055, 0.015], [0.014, 0.03], [0.012, 0.19], [0, 0.19]], 20)
  side.turned(m.shade, 6.18, F + 0.72, 8.68, [[0.115, 0], [0.118, 0.004], [0.066, 0.13]], 24)
  side.bake({ storey: 1 })
  add(5.94, 6.4, 0.6, 8.46, 8.9)
  const rug = new Piece('room4.rug', group)
  rug.box(surface('carpet-brown', 0.9, { roughness: 1, relief: 2, color: 0x8a5a50 }), 3.1, 5.3, F + 0.006, F + 0.016, 8.62, 9.62, 0.004, 1)
  rug.bake({ castShadow: false, storey: 1 })

  pendant(group, m, 4.1, 8.95, H - 0.01, 0.62, 1)
  const lamp = new PointLight(0xffcf96, 9, 7, 1.7)
  lamp.position.set(4.1, F + 2.25, 8.95)
  group.add(lamp)

  // Nobody bumps into furniture through a shut door, but the yard's hens are safer without it.
  const furniture = own.map((box) => ({ box, solid: new Box3() }))
  solids.push(...furniture.map(({ solid }) => solid))

  const setOpen = (isOpen: boolean): void => {
    shut.visible = !isOpen
    open.visible = isOpen
    doorSolid.copy(isOpen ? doorOpen : doorShut)
  }
  const setUsed = (on: boolean): void => {
    group.visible = on
    drawn.visible = !on
    for (const { box, solid } of furniture) if (on) solid.copy(box); else solid.makeEmpty()
    if (!on) setOpen(false)
  }
  setOpen(false)
  setUsed(false)

  return {
    group,
    props: { door: shut, bed: bedGroup, wardrobe: robeGroup, basin: basinGroup, glass: glassGroup, bin: binGroup, window, table: tableGroup },
    setUsed,
    setOpen,
  }
}

/** A brass plate with a number stamped in it. */
export function numberTexture(text: string): ReturnType<typeof canvasTexture> {
  return canvasTexture(128, 104, (c) => {
    c.fillStyle = '#b8924c'
    c.fillRect(0, 0, 128, 104)
    c.strokeStyle = '#6f5323'
    c.lineWidth = 5
    c.strokeRect(7, 7, 114, 90)
    c.fillStyle = '#2a1d0c'
    c.font = '700 68px Georgia, serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, 64, 56)
  })
}
