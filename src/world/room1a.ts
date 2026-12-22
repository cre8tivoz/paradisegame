import {
  AdditiveBlending,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  SRGBColorSpace,
  Vector3,
  type Object3D,
} from 'three'
import { characterModel } from '../characters/character.ts'
import { ROOM_1A } from '../materials/palette.ts'
import { windowed } from '../materials/textures.ts'
import type { WalkableRegion } from './collision.ts'
import { LOW_SUN } from './daylight.ts'
import { metreUVs, Piece, surface, type Point } from './detail.ts'
import { createHitProxy } from './hitProxy.ts'
import { aabb, ceiling, floor, mat, slab, tagStorey, walk, wall } from './kit.ts'
import {
  DOOR_HEIGHT,
  FIRST_CEILING,
  FIRST_FLOOR,
  FIRST_WINDOW,
  HALL_X1,
  ROOM_1A_DOOR,
  ROOM_1A_X0,
  ROOM_1A_X1,
  ROOM_1A_Z0,
  ROOM_1A_Z1,
  VERANDAH_DOOR,
  WALL_THICKNESS,
} from './layout.ts'

/**
 * Room 1A — Crystal's guest room on the first floor, +X of the hall.
 *
 * The street sash is cut to FIRST_WINDOW in the shared layout. The verandah
 * door is cut at x = 6.3, z 0.6 to 1.5 to meet VERANDAH_DOOR and the deck
 * threshold. The bed sits under the sash, in the sun path, with the body on it.
 *
 * Walls, solids and hit volumes come from the kit. Everything you see on them
 * is built from the shapes in detail.ts. Six clue objects carry generous hit
 * volumes; the rest is look-only dressing.
 */

export interface Room1A {
  readonly group: Group
  readonly solids: Box3[]
  readonly floors: WalkableRegion[]
  readonly props: {
    readonly bed: Object3D
    readonly body: Object3D
    /** The bedspread over her, and as it lies once she has been taken away. */
    readonly spread: Object3D
    readonly spreadFlat: Object3D
    readonly needle: Object3D
    readonly temple: Object3D
    readonly sling: Object3D
    readonly frame: Object3D
    readonly sill: Object3D
    readonly lighter: Object3D
    readonly sash: Object3D
    readonly wardrobe: Object3D
    readonly drawer: Object3D
    readonly magazines: Object3D
    readonly note: Object3D
    readonly map: Object3D
  }
  readonly hits: Readonly<Record<string, Mesh>>
  /** Drifts the dust in the sunbeam. */
  update(elapsed: number): void
}

const F = FIRST_FLOOR
const CEIL = FIRST_CEILING
const X0 = ROOM_1A_X0
const X1 = ROOM_1A_X1
const Z0 = ROOM_1A_Z0
const Z1 = ROOM_1A_Z1
const WT = WALL_THICKNESS

/** Deterministic noise in 0..1, so the room is identical on every load. */
function rnd(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}

const SKIRTING: readonly Point[] = [
  [0, 0], [0.022, 0], [0.022, 0.12], [0.018, 0.135], [0.012, 0.145], [0.012, 0.158], [0.006, 0.17], [0, 0.17],
]
const PICTURE_RAIL: readonly Point[] = [
  [0, 0], [0.012, 0], [0.02, 0.012], [0.03, 0.018], [0.034, 0.03], [0.026, 0.042], [0.018, 0.05], [0, 0.055],
]
const CORNICE: readonly Point[] = [
  [0, 0], [0.012, 0], [0.016, 0.02], [0.03, 0.026], [0.05, 0.045], [0.066, 0.072], [0.074, 0.1], [0.095, 0.106], [0.1, 0.125], [0, 0.125],
]

export function buildRoom1A(): Room1A {
  const group = new Group()
  group.name = 'room1a'
  const solids: Box3[] = []
  const floors: WalkableRegion[] = []

  const wallpaper = surface('wallpaper-floral', 1.5, { roughness: 0.92, relief: 0.35 })
  const plaster = mat(0xe9e1d0, 0.94)
  const paint = mat(0xe4dac4, 0.55)
  const timber = surface('timber-dark', 1.1, { roughness: 0.6, relief: 0.5, envMapIntensity: 0.4 })
  timber.color.setRGB(2.3, 2.1, 1.95)
  const timberWarm = surface('timber-dark', 0.9, { roughness: 0.46, relief: 0.5 })
  timberWarm.color.setRGB(3.9, 2.95, 2.3)
  const bedspread = surface('bedspread-rose', 1.15, { roughness: 0.96, relief: 2.2, side: DoubleSide })
  const carpet = surface('carpet-brown', 1.2, { roughness: 1, relief: 2.5 })
  const sheet = mat(0xe9e4d8, 0.95)
  const pillowMat = mat(0xf0ebe0, 0.96)
  const paperMat = mat(0xd9d0bb, 0.95)
  const rubberMat = mat(0x2a2320, 0.78)
  const brass = mat(0xb08a45, 0.32, 0.85)
  const steel = mat(0xc9c9c6, 0.24, 0.9)
  const curtainCloth = new MeshStandardMaterial({ color: 0x7a2c33, roughness: 0.88, side: DoubleSide })
  const lace = new MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.95, side: DoubleSide, transparent: true, opacity: 0.55, depthWrite: false })
  const glassMat = new MeshPhysicalMaterial({
    color: ROOM_1A.daylight,
    transparent: true,
    opacity: 0.12,
    roughness: 0.05,
    depthWrite: false,
    side: DoubleSide,
  })
  const amber = new MeshPhysicalMaterial({ color: 0x8a4a16, roughness: 0.08, transparent: true, opacity: 0.82, clearcoat: 1 })
  const clear = new MeshPhysicalMaterial({ color: 0xdfe8ea, roughness: 0.04, transparent: true, opacity: 0.38, clearcoat: 1 })

  // === Floor, ceiling, walkable surface ===

  // Real boards over a dark slab, each a slightly different tone.
  floor(group, mat(0x1d130c, 1), X0, X1, F - 0.12, F - 0.014, Z0, Z1, 1)
  const oak = [0xffffff, 0xf0dcc4, 0xe0c6a8].map((color) =>
    surface('floorboards-oak', [1.9, 1.9], { roughness: 0.46, relief: 0.6, color }),
  )
  const boards = new Piece('1a.boards', group)
  const boardWidth = 0.13
  const count = Math.ceil((X1 - X0) / boardWidth)
  for (let i = 0; i < count; i += 1) {
    const x0 = X0 + i * boardWidth
    const x1 = Math.min(X1, x0 + boardWidth - 0.0035)
    let z = Z0 - rnd(i) * 1.6
    for (let k = 0; z < Z1; k += 1) {
      const length = 1.5 + rnd(i * 7 + k) * 1.3
      const z0 = Math.max(Z0, z)
      const z1 = Math.min(Z1, z + length - 0.003)
      if (z1 - z0 > 0.04) {
        const lift = rnd(i * 13 + k * 5) * 0.0012
        boards.box(oak[Math.floor(rnd(i * 3 + k * 11) * 3)]!, x0, x1, F - 0.02, F - 0.0012 + lift, z0, z1, 0.0022, 1)
      }
      z += length
    }
  }
  boards.bake({ castShadow: false })

  const top = ceiling(group, plaster, HALL_X1 - WT, X1 + 0.1, CEIL, CEIL + 0.09, Z0, Z1 + WT, 1)
  top.receiveShadow = true

  // Overlaps the hall floor at x 1.61..1.75 and the verandah threshold at
  // x 6.2..6.42, so both doorways are continuous at first-floor height.
  walk(floors, 'floorboard', HALL_X1 - WT, X1 + 0.1, Z0, Z1, F)

  // Threshold board across the 7 cm between the room floor and the deck.
  slab(group, timber, X1, X1 + 0.075, F - 0.06, F, VERANDAH_DOOR.z0, VERANDAH_DOOR.z1)

  // === Walls ===

  const WEST = new Vector3(-1, 0, 0)
  const EAST = new Vector3(1, 0, 0)
  const STREET = new Vector3(0, 0, -1)
  const walls = [
    // West wall, between the hall and 1A, with the hall doorway.
    wall(group, solids, wallpaper, HALL_X1 - WT, HALL_X1, F, CEIL, Z0, ROOM_1A_DOOR.z0, WEST, 1),
    wall(group, solids, wallpaper, HALL_X1 - WT, HALL_X1, F, CEIL, ROOM_1A_DOOR.z1, Z1, WEST, 1),
    wall(group, solids, wallpaper, HALL_X1 - WT, HALL_X1, F + DOOR_HEIGHT, CEIL, ROOM_1A_DOOR.z0, ROOM_1A_DOOR.z1, WEST, 1),
    // Back wall.
    wall(group, solids, wallpaper, HALL_X1 - WT, X1 + 0.1, F, CEIL, Z1, Z1 + WT, new Vector3(0, 0, 1), 1),
    // East wall, facing the verandah, with the verandah doorway.
    wall(group, solids, wallpaper, X1, X1 + 0.1, F, CEIL, Z0, VERANDAH_DOOR.z0, EAST, 1),
    wall(group, solids, wallpaper, X1, X1 + 0.1, F, CEIL, VERANDAH_DOOR.z1, Z1, EAST, 1),
    wall(group, solids, wallpaper, X1, X1 + 0.1, F + VERANDAH_DOOR.height, CEIL, VERANDAH_DOOR.z0, VERANDAH_DOOR.z1, EAST, 1),
  ]
  // The street wall belongs to the lodge. Paper its inside face.
  const w = FIRST_WINDOW
  const lining: ReadonlyArray<readonly [number, number, number, number]> = [
    [X0, w.x0, F, CEIL],
    [w.x1, X1, F, CEIL],
    [w.x0, w.x1, F, w.y0],
    [w.x0, w.x1, w.y1, CEIL],
  ]
  for (const [x0, x1, y0, y1] of lining) {
    const sheetOfPaper = slab(group, wallpaper, x0, x1, y0, y1, Z0 - 0.002, Z0 + 0.006)
    sheetOfPaper.castShadow = false
    walls.push(tagStorey(sheetOfPaper, 1, 'wall', STREET))
  }
  for (const mesh of walls) metreUVs(mesh.geometry, mesh.position)

  // === Joinery ===
  // One piece per wall, so trim fades away together with its wall.

  const D = ROOM_1A_DOOR
  const V = VERANDAH_DOOR
  const RAIL_Y = F + 2.34

  const west = new Piece('1a.trim.west', group)
  west.moulding(paint, [X0, Z0], [X0, D.z0 - 0.09], F, [1, 0], SKIRTING)
  west.moulding(paint, [X0, D.z1 + 0.09], [X0, Z1], F, [1, 0], SKIRTING)
  west.moulding(timber, [X0, Z0], [X0, Z1], RAIL_Y, [1, 0], PICTURE_RAIL)
  west.moulding(plaster, [X0, Z0], [X0, Z1], CEIL - 0.125, [1, 0], CORNICE)
  for (const side of [D.z0 - 0.09, D.z1]) {
    west.box(paint, X0 - 0.004, X0 + 0.024, F, F + DOOR_HEIGHT + 0.09, side, side + 0.09, 0.008)
    west.box(paint, X0, X0 + 0.034, F, F + DOOR_HEIGHT + 0.09, side + 0.03, side + 0.06, 0.012)
  }
  west.box(paint, X0 - 0.004, X0 + 0.03, F + DOOR_HEIGHT, F + DOOR_HEIGHT + 0.1, D.z0 - 0.1, D.z1 + 0.1, 0.01)
  west.box(brass, X0, X0 + 0.008, F + 1.16, F + 1.28, D.z1 + 0.2, D.z1 + 0.28, 0.004)
  west.box(paint, X0 + 0.006, X0 + 0.016, F + 1.2, F + 1.235, D.z1 + 0.233, D.z1 + 0.247, 0.003)
  west.bake()

  const south = new Piece('1a.trim.back', group)
  south.moulding(paint, [X0, Z1], [X1, Z1], F, [0, -1], SKIRTING)
  south.moulding(timber, [X0, Z1], [X1, Z1], RAIL_Y, [0, -1], PICTURE_RAIL)
  south.moulding(plaster, [X0, Z1], [X1, Z1], CEIL - 0.125, [0, -1], CORNICE)
  south.bake()

  const east = new Piece('1a.trim.east', group)
  east.moulding(paint, [X1, Z0], [X1, V.z0 - 0.09], F, [-1, 0], SKIRTING)
  east.moulding(paint, [X1, V.z1 + 0.09], [X1, Z1], F, [-1, 0], SKIRTING)
  east.moulding(timber, [X1, Z0], [X1, Z1], RAIL_Y, [-1, 0], PICTURE_RAIL)
  east.moulding(plaster, [X1, Z0], [X1, Z1], CEIL - 0.125, [-1, 0], CORNICE)
  for (const side of [V.z0 - 0.09, V.z1]) {
    east.box(paint, X1 - 0.024, X1 + 0.004, F, F + V.height + 0.09, side, side + 0.09, 0.008)
    east.box(paint, X1 - 0.034, X1, F, F + V.height + 0.09, side + 0.03, side + 0.06, 0.012)
  }
  east.box(paint, X1 - 0.03, X1 + 0.004, F + V.height, F + V.height + 0.1, V.z0 - 0.1, V.z1 + 0.1, 0.01)
  east.bake()

  const north = new Piece('1a.trim.street', group)
  const N = Z0 + 0.006
  north.moulding(paint, [X0, N], [X1, N], F, [0, 1], SKIRTING)
  north.moulding(timber, [X0, N], [w.x0 - 0.42, N], RAIL_Y, [0, 1], PICTURE_RAIL)
  north.moulding(timber, [w.x1 + 0.42, N], [X1, N], RAIL_Y, [0, 1], PICTURE_RAIL)
  north.moulding(plaster, [X0, N], [X1, N], CEIL - 0.125, [0, 1], CORNICE)
  for (const side of [w.x0 - 0.09, w.x1]) {
    north.box(paint, side, side + 0.09, w.y0 - 0.02, w.y1 + 0.09, N - 0.002, N + 0.026, 0.008)
  }
  north.box(paint, w.x0 - 0.1, w.x1 + 0.1, w.y1, w.y1 + 0.1, N - 0.002, N + 0.03, 0.01)
  north.bake()

  // The door, pushed right back against the wall. Four panels and a number.
  const door = new Piece('1a.door', group)
  const leafZ0 = D.z0 - 0.09 - 0.98
  const leafZ1 = D.z0 - 0.05
  const leafX = X0 + 0.05
  door.box(paint, leafX, leafX + 0.03, F + 0.012, F + DOOR_HEIGHT - 0.02, leafZ0, leafZ1, 0.004)
  const stile = (z0: number, z1: number, y0: number, y1: number): void => {
    door.box(paint, leafX, leafX + 0.045, F + y0, F + y1, z0, z1, 0.006)
  }
  const middle = (leafZ0 + leafZ1) / 2
  stile(leafZ0, leafZ0 + 0.11, 0.012, 2.13)
  stile(leafZ1 - 0.11, leafZ1, 0.012, 2.13)
  stile(middle - 0.05, middle + 0.05, 0.2, 2.02)
  stile(leafZ0 + 0.1, leafZ1 - 0.1, 0.012, 0.23)
  stile(leafZ0 + 0.1, leafZ1 - 0.1, 0.86, 1.02)
  stile(leafZ0 + 0.1, leafZ1 - 0.1, 2.0, 2.13)
  for (const [z0, z1] of [[leafZ0 + 0.14, middle - 0.08], [middle + 0.08, leafZ1 - 0.14]] as const) {
    door.box(paint, leafX + 0.02, leafX + 0.04, F + 0.27, F + 0.82, z0, z1, 0.009)
    door.box(paint, leafX + 0.02, leafX + 0.04, F + 1.06, F + 1.96, z0, z1, 0.009)
  }
  door.box(brass, leafX + 0.04, leafX + 0.05, F + 0.86, F + 1.06, leafZ0 + 0.035, leafZ0 + 0.085, 0.004)
  door.rod(brass, [leafX + 0.045, F + 0.98, leafZ0 + 0.06], [leafX + 0.085, F + 0.98, leafZ0 + 0.06], 0.009)
  door.ball(brass, leafX + 0.105, F + 0.98, leafZ0 + 0.06, 0.027)
  door.bake()
  const plate = new Mesh(new PlaneGeometry(0.17, 0.1), new MeshStandardMaterial({ map: numberPlate(), roughness: 0.35, metalness: 0.4 }))
  plate.rotation.y = Math.PI / 2
  plate.position.set(leafX + 0.047, F + 1.72, middle)
  door.group.add(plate)

  // === Sash window and windowsill ===

  const sash = new Piece('1a.sash', group)
  // Frame set inside the cut hole in the street wall.
  sash.box(paint, w.x0 - 0.04, w.x0 + 0.03, w.y0, w.y1, -0.38, -0.08)
  sash.box(paint, w.x1 - 0.03, w.x1 + 0.04, w.y0, w.y1, -0.38, -0.08)
  sash.box(paint, w.x0, w.x1, w.y1 - 0.03, w.y1 + 0.04, -0.38, -0.08)
  const pane = (y0: number, y1: number, z: number): void => {
    sash.box(paint, w.x0 + 0.03, w.x0 + 0.08, y0, y1, z - 0.02, z + 0.02, 0.005)
    sash.box(paint, w.x1 - 0.08, w.x1 - 0.03, y0, y1, z - 0.02, z + 0.02, 0.005)
    sash.box(paint, w.x0 + 0.03, w.x1 - 0.03, y0, y0 + 0.06, z - 0.02, z + 0.02, 0.005)
    sash.box(paint, w.x0 + 0.03, w.x1 - 0.03, y1 - 0.045, y1, z - 0.02, z + 0.02, 0.005)
    const mid = (w.x0 + w.x1) / 2
    sash.box(paint, mid - 0.012, mid + 0.012, y0, y1, z - 0.012, z + 0.012, 0.004)
    const glass = new Mesh(new PlaneGeometry(w.x1 - w.x0 - 0.16, y1 - y0 - 0.1), glassMat)
    glass.position.set(mid, (y0 + y1) / 2, z)
    sash.group.add(glass)
  }
  // Lower sash raised a hand's width off the sill, upper sash fixed.
  pane(w.y0 + 0.18, 5.24, -0.2)
  pane(5.2, w.y1 - 0.02, -0.26)
  sash.ball(brass, (w.x0 + w.x1) / 2, 5.255, -0.19, 0.018, 0.6)
  // Curtains either side of the opening, so the beam itself is not blocked.
  const ROD = 6.3
  sash.rod(brass, [w.x0 - 0.5, ROD, Z0 + 0.1], [w.x1 + 0.5, ROD, Z0 + 0.1], 0.013)
  for (const x of [w.x0 - 0.52, w.x1 + 0.52]) sash.ball(brass, x, ROD, Z0 + 0.1, 0.03)
  for (const x of [w.x0 - 0.44, w.x1 + 0.44]) sash.rod(brass, [x, ROD, Z0], [x, ROD, Z0 + 0.1], 0.008)
  const drape = (inner: number, outer: number, seed: number): void => {
    sash.cloth(curtainCloth, 90, 40, (u, v) => {
      const drop = 1 - v
      // Gathered at a tie-back two thirds of the way down.
      const tie = Math.exp(-(((drop - 0.64) / 0.2) ** 2))
      const spread = 1 - 0.5 * tie
      const x = outer + (inner - outer) * u * spread
      const fold = Math.sin(u * 38 + seed + Math.sin(drop * 5 + seed) * 0.5)
      const depth = (0.03 + 0.012 * drop) * (1 - 0.45 * tie) * fold + 0.008 * Math.sin(u * 91 + drop * 4)
      return [x, ROD - 0.02 - drop * (ROD - F - 0.5) + 0.012 * Math.sin(u * 19) * drop, Z0 + 0.1 + depth]
    }, [0.9, 2.4])
    for (let i = 0; i <= 7; i += 1) {
      const x = outer + ((inner - outer) * i) / 7
      sash.tube(brass, ring(x, ROD, Z0 + 0.1, 0.021), 0.003, 16, true)
    }
    const tieY = ROD - 0.02 - 0.64 * (ROD - F - 0.5)
    const far = outer + (inner - outer) * 0.52
    sash.tube(brass, [[outer, tieY + 0.04, Z0 + 0.02], [outer + (far - outer) * 0.3, tieY - 0.01, Z0 + 0.155], [far, tieY - 0.02, Z0 + 0.12], [far, tieY, Z0 + 0.04]], 0.009)
  }
  drape(w.x0 - 0.02, w.x0 - 0.46, 0)
  drape(w.x1 + 0.02, w.x1 + 0.46, 2)
  // A lace valance across the top of the window.
  sash.cloth(lace, 80, 6, (u, v) => {
    const drop = 1 - v
    const scallop = 0.035 * Math.abs(Math.sin(u * Math.PI * 9))
    return [w.x0 + (w.x1 - w.x0) * u, ROD - 0.1 - drop * (0.26 + scallop), Z0 + 0.05 + 0.014 * Math.sin(u * 60)]
  }, [2, 0.3])
  sash.bake()
  for (const child of sash.group.children) if ((child as Mesh).material === lace) child.castShadow = false

  const sill = new Piece('1a.sill', group)
  sill.box(paint, w.x0 - 0.14, w.x1 + 0.14, w.y0 - 0.04, w.y0, -0.34, 0.06, 0.012, 3)
  sill.box(paint, w.x0 - 0.1, w.x1 + 0.1, w.y0 - 0.15, w.y0 - 0.04, Z0, Z0 + 0.03, 0.008)
  // Faint partial mark, toe pointing out.
  const print = mat(0x8f7a6d, 0.98)
  sill.ball(print, 3.06, w.y0 - 0.002, 0.0, 0.045, 0.09)
  sill.ball(print, 3.055, w.y0 - 0.002, -0.07, 0.036, 0.1)
  sill.ball(print, 3.06, w.y0 - 0.002, -0.15, 0.042, 0.09)
  sill.bake()

  // === Bed and body ===

  const bed = new Piece('1a.bed', group)
  const post: readonly Point[] = [
    [0, 0], [0.024, 0], [0.03, 0.02], [0.03, 0.05], [0.022, 0.07], [0.034, 0.12], [0.036, 0.3], [0.036, 0.42], [0.028, 0.44], [0.034, 0.46],
  ]
  const finial = (h: number): Point[] => [
    ...post, [0.034, h - 0.12], [0.024, h - 0.1], [0.032, h - 0.08], [0.02, h - 0.06], [0.034, h - 0.03], [0.026, h - 0.006], [0, h],
  ]
  for (const x of [2.035, 3.405]) {
    bed.turned(timberWarm, x, F, 0.33, finial(1.12))
    bed.turned(timberWarm, x, F, 2.43, finial(0.74))
    bed.box(timberWarm, x - 0.016, x + 0.016, F + 0.2, F + 0.34, 0.33, 2.43, 0.006)
  }
  const board = (z: number, y0: number, y1: number, rise: number): void => {
    // An arched rail over a row of turned spindles.
    const steps = 18
    for (let i = 0; i < steps; i += 1) {
      const at = (k: number): readonly [number, number, number] => {
        const t = k / steps
        return [2.05 + 1.34 * t, y1 + rise * Math.sin(t * Math.PI), z]
      }
      bed.rod(timberWarm, at(i), at(i + 1), 0.022)
    }
    bed.box(timberWarm, 2.05, 3.39, y0, y0 + 0.06, z - 0.016, z + 0.016)
    for (let i = 1; i < 11; i += 1) {
      const t = i / 11
      const h = y1 + rise * Math.sin(t * Math.PI) - y0
      bed.turned(timberWarm, 2.05 + 1.34 * t, y0, z, [
        [0.008, 0], [0.012, h * 0.2], [0.018, h * 0.45], [0.018, h * 0.55], [0.012, h * 0.8], [0.008, h],
      ], 12)
    }
  }
  board(0.33, F + 0.34, F + 0.94, 0.12)
  board(2.43, F + 0.3, F + 0.6, 0.05)
  const M = F + 0.5
  bed.box(sheet, 2.06, 3.38, F + 0.28, M, 0.36, 2.4, 0.07, 6)
  // Rumpled bottom sheet.
  bed.cloth(sheet, 60, 80, (u, v) => {
    const x = 2.05 + 1.34 * u
    const z = 0.37 + 2.0 * v
    const edge = Math.min(u, 1 - u, v, 1 - v)
    const crease = 0.004 * Math.sin(x * 34 + Math.sin(z * 9) * 2) + 0.004 * Math.sin(z * 27 - x * 12)
    return [x, M + 0.006 + crease * Math.min(1, edge * 14) - 0.05 * Math.max(0, 1 - edge * 22), z]
  }, [1.4, 2])
  // Pillow, dented where her head rests.
  for (const face of [1, -1]) {
    bed.cloth(pillowMat, 44, 34, (u, v) => {
      const a = face > 0 ? u : 1 - u
      const px = a * 2 - 1
      const pz = v * 2 - 1
      const puff = Math.max(0, (1 - px ** 4) * (1 - pz ** 4)) ** 0.5
      // Round the corners off.
      const reach = Math.max(Math.abs(px), Math.abs(pz), 1e-6)
      const pinch = reach / (Math.abs(px) ** 5 + Math.abs(pz) ** 5 + 1e-9) ** 0.2
      const dent = Math.exp(-((px * 2.4) ** 2) - ((pz - 0.35) * 1.8) ** 2)
      const wrinkle = 0.004 * Math.sin(px * 17 + pz * 9) * puff
      const up = face > 0 ? 0.085 * puff * (1 - 0.6 * dent) + wrinkle : -0.045 * puff
      return [2.72 + px * 0.36 * pinch, M + 0.052 + up, 0.68 + pz * 0.24 * pinch]
    }, [0.8, 0.5])
  }
  // Bedspread turned down to her waist, draped over her legs and the sides.
  const cover = (lying: number): ((u: number, v: number) => [number, number, number]) => (u, v) => {
    const across = (u - 0.5) * 2.22
    const z = 1.47 + 0.95 * v + 0.02 * Math.sin(u * 9) * (1 - v)
    const half = 0.71
    const over = Math.max(0, Math.abs(across) - half)
    // Her shape underneath: hips, then two legs, then feet.
    const t = Math.min(1, Math.max(0, (z - 1.84) / 0.22))
    const feet = Math.exp(-(((z - 2.27) / 0.08) ** 2))
    const width = 0.37 - 0.11 * t
    const shape = Math.max(0, 1 - (Math.abs(across) / width) ** 2.4) ** 0.8
    const between = 1 - 0.3 * t * Math.exp(-((across / 0.045) ** 2))
    const raise = lying * shape * between * (0.3 - 0.12 * t + 0.1 * feet) + (1 - lying) * 0.012 * (1 + Math.sin(across * 7 + z * 11) * Math.sin(z * 6 - across * 3))
    const ripple = 0.005 * Math.sin(across * 23 + z * 8) + 0.004 * Math.sin(z * 31 - across * 14)
    const fold = Math.sin(z * 26 + (across > 0 ? 0 : 2)) * 0.02 * Math.min(1, over * 6)
    const corner = over > 0 ? Math.min(over, 0.05) : 0
    const x = 2.72 + Math.sign(across) * (Math.min(Math.abs(across), half) + corner * 0.5 + fold)
    const hem = 0.02 * Math.max(0, 1 - v * 14)
    return [x, M + 0.028 + raise + ripple + hem - Math.max(0, over - corner * 0.4), z]
  }
  const [spread, spreadFlat] = [1, 0].map((lying) => {
    const cloth = new Piece(lying === 1 ? '1a.spread' : '1a.spread.flat', group)
    cloth.cloth(bedspread, 130, 90, cover(lying), [2.2, 0.98])
    return cloth.bake()
  }) as [Group, Group]
  spreadFlat.visible = false
  bed.bake()
  solids.push(aabb(1.99, 3.45, F, F + 0.68, 0.28, 2.47))

  // Crystal, as Miller finds her: on her back, eyes closed, covered to the waist.
  const body = new Group()
  body.name = '1a.body'
  group.add(body)
  const crystal = characterModel('crystal')
  crystal.rotation.x = -Math.PI / 2
  crystal.position.set(2.72, M + 0.105, 2.37)
  body.add(crystal)
  const pose = (bone: string, x: number, y: number, z: number): void => {
    crystal.getObjectByName(bone)?.rotation.set(x, y, z)
  }
  pose('neck', 0.16, 0, 0)
  pose('head', 0.12, -0.2, 0.05)
  pose('upperArmL', 0.13, 0, 0)
  pose('foreArmL', -0.04, 0, -0.62)
  pose('upperArmR', 0.13, 0, 0.42)
  pose('foreArmR', -0.35, 0, 0.55)
  pose('thighL', 0, 0, -0.02)
  pose('thighR', 0, 0, 0.03)

  const temple = new Group()
  temple.name = '1a.temple'
  group.add(temple)
  // The mark on the left temple, on the +X side of the head.
  const mark = new Mesh(
    new PlaneGeometry(0.036, 0.03),
    new MeshBasicMaterial({ map: softSpot('90,48,66'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
  )
  mark.name = '1a.temple.mark'
  temple.add(mark)

  const sling = new Piece('1a.sling', group)
  // A strip of rubber tied round her upper arm, with loose ends. Placed from
  // the posed arm itself, so it always fits.
  body.updateMatrixWorld(true)
  const joint = (bone: string): Vector3 => crystal.getObjectByName(bone)?.getWorldPosition(new Vector3()) ?? new Vector3()
  const shoulder = joint('upperArmL')
  const along = joint('foreArmL').sub(shoulder)
  const wrap = shoulder.clone().addScaledVector(along, 0.76)
  along.normalize()
  const sideways = new Vector3(0, 1, 0).cross(along).normalize()
  const upward = along.clone().cross(sideways)
  const round = (angle: number, shift: number, r: number): [number, number, number] => {
    const p = wrap.clone().addScaledVector(along, shift)
    p.addScaledVector(sideways, Math.cos(angle) * r).addScaledVector(upward, Math.sin(angle) * r)
    return [p.x, p.y, p.z]
  }
  for (const shift of [-0.011, 0, 0.01]) {
    sling.tube(rubberMat, Array.from({ length: 14 }, (_, i) => round((i / 14) * Math.PI * 2, shift, 0.0385)), 0.0055, 48, true)
  }
  const knot = round(0.9, 0, 0.047)
  sling.ball(rubberMat, ...knot, 0.011)
  sling.tube(rubberMat, [knot, round(0.6, -0.02, 0.07), round(0.1, -0.03, 0.088), round(-0.45, -0.034, 0.1)], 0.0045)
  sling.tube(rubberMat, [knot, round(0.7, 0.025, 0.066), round(0.3, 0.05, 0.075)], 0.0045)
  sling.bake()

  const needle = new Piece('1a.needle', group)
  const NY = M + 0.047
  needle.rod(clear, [3.255, NY, 1.6], [3.235, NY, 1.7], 0.0085)
  needle.rod(rubberMat, [3.2445, NY, 1.652], [3.2425, NY, 1.662], 0.0075)
  needle.rod(paperMat, [3.262, NY, 1.565], [3.2445, NY, 1.652], 0.003)
  needle.rod(paperMat, [3.2625, NY, 1.5625], [3.2615, NY, 1.5675], 0.011)
  needle.rod(paperMat, [3.2555, NY, 1.5975], [3.2545, NY, 1.6025], 0.014)
  needle.rod(steel, [3.235, NY, 1.7], [3.2275, NY, 1.737], 0.0014, 0.0006)
  needle.bake()

  // === Bedside table, lamp and lighter ===

  const T = F + 0.64
  const bedside = new Piece('bedside', group)
  bedside.box(timberWarm, 3.545, 4.095, T - 0.03, T, 0.325, 0.895, 0.01, 3)
  bedside.box(timberWarm, 3.59, 4.05, F + 0.42, T - 0.03, 0.365, 0.85)
  bedside.box(timberWarm, 3.615, 4.025, F + 0.45, F + 0.585, 0.845, 0.868, 0.009)
  bedside.ball(brass, 3.82, F + 0.517, 0.884, 0.014)
  bedside.box(timberWarm, 3.6, 4.04, F + 0.14, F + 0.16, 0.375, 0.84)
  const leg: readonly Point[] = [[0, 0], [0.012, 0], [0.017, 0.03], [0.013, 0.05], [0.021, 0.12], [0.023, 0.17], [0.015, 0.19], [0.022, 0.22], [0.022, 0.42]]
  for (const x of [3.615, 4.025]) for (const z of [0.39, 0.825]) bedside.turned(timberWarm, x, F, z, leg)
  // Lamp.
  const ceramic = mat(0x54726b, 0.18)
  const shadeMat = new MeshStandardMaterial({ color: 0xf1d9ae, emissive: 0xffab54, emissiveIntensity: 0.55, roughness: 0.95, side: DoubleSide })
  bedside.turned(ceramic, 3.95, T, 0.47, [
    [0, 0], [0.058, 0], [0.06, 0.012], [0.04, 0.022], [0.034, 0.03], [0.058, 0.07], [0.066, 0.105], [0.056, 0.15], [0.028, 0.18], [0.02, 0.2], [0.024, 0.208], [0, 0.21],
  ], 32)
  bedside.rod(brass, [3.95, T + 0.2, 0.47], [3.95, T + 0.3, 0.47], 0.006)
  bedside.turned(shadeMat, 3.95, T + 0.24, 0.47, [[0.135, 0], [0.132, 0.02], [0.082, 0.18], [0.08, 0.185]], 40)
  bedside.tube(rubberMat, [[3.95, T + 0.012, 0.41], [3.96, T + 0.006, 0.35], [3.98, T - 0.02, 0.315], [3.98, F + 0.2, 0.26], [3.96, F + 0.02, 0.1], [3.9, F + 0.012, -0.06]], 0.0035)
  // Glass of water, and an ashtray.
  bedside.turned(clear, 3.66, T, 0.45, [[0, 0.002], [0.027, 0.002], [0.029, 0.01], [0.034, 0.105], [0.032, 0.105], [0.027, 0.012], [0, 0.01]], 28)
  bedside.turned(amber, 3.66, T, 0.74, [[0, 0.004], [0.05, 0.002], [0.058, 0.01], [0.06, 0.028], [0.052, 0.03], [0.045, 0.012], [0, 0.01]], 28)
  for (const [x, z, a] of [[3.655, 0.73, 0.3], [3.672, 0.752, 1.9]] as const) {
    bedside.rod(paperMat, [x, T + 0.016, z], [x + Math.cos(a) * 0.024, T + 0.019, z + Math.sin(a) * 0.024], 0.0038)
  }
  bedside.bake()
  const glow = new PointLight(0xffa85a, 0.7, 2.6, 2)
  glow.position.set(3.95, T + 0.3, 0.47)
  bedside.group.add(glow)
  solids.push(aabb(3.54, 4.1, F, F + 0.64, 0.32, 0.9))

  const lighter = new Piece('1a.lighter', group)
  lighter.box(steel, 3.8, 3.838, T, T + 0.04, 0.655, 0.668, 0.004, 3)
  lighter.box(steel, 3.8, 3.838, T + 0.0412, T + 0.057, 0.655, 0.668, 0.004, 3)
  lighter.box(brass, 3.811, 3.827, T + 0.014, T + 0.03, 0.6675, 0.669, 0.0006)
  lighter.bake()

  // === Dresser, frame, magazines, note ===

  const drawer = new Piece('1a.drawer', group)
  const DX = 5.68
  drawer.box(timberWarm, DX, 6.28, F + 0.1, F + 0.925, 2.0, 3.8)
  drawer.box(timberWarm, 5.635, 6.29, F + 0.925, F + 0.96, 1.955, 3.845, 0.012, 4)
  drawer.box(timberWarm, DX - 0.012, 6.28, F + 0.9, F + 0.928, 1.985, 3.815, 0.01)
  drawer.box(timberWarm, DX - 0.018, 6.28, F + 0.085, F + 0.13, 1.98, 3.82, 0.012)
  const foot: readonly Point[] = [[0, 0], [0.024, 0], [0.036, 0.02], [0.042, 0.045], [0.034, 0.07], [0.022, 0.08], [0.03, 0.09], [0.03, 0.1]]
  for (const z of [2.05, 3.75]) for (const x of [5.73, 6.23]) drawer.turned(timberWarm, x, F, z, foot)
  for (const [y0, y1] of [[0.15, 0.385], [0.4, 0.635], [0.65, 0.885]] as const) {
    for (const [z0, z1] of [[2.03, 2.89], [2.91, 3.77]] as const) {
      drawer.box(timberWarm, DX - 0.016, DX + 0.01, F + y0, F + y1, z0, z1, 0.007)
      drawer.box(timberWarm, DX - 0.026, DX, F + y0 + 0.035, F + y1 - 0.035, z0 + 0.05, z1 - 0.05, 0.011)
      const cz = (z0 + z1) / 2
      const cy = F + (y0 + y1) / 2
      for (const dz of [-0.2, 0.2]) {
        drawer.ball(brass, DX - 0.027, cy + 0.01, cz + dz, 0.017, 1.1)
        drawer.tube(brass, [[DX - 0.034, cy + 0.01, cz + dz - 0.035], [DX - 0.046, cy - 0.02, cz + dz - 0.02], [DX - 0.048, cy - 0.027, cz + dz], [DX - 0.046, cy - 0.02, cz + dz + 0.02], [DX - 0.034, cy + 0.01, cz + dz + 0.035]], 0.0042, 24)
      }
    }
  }
  // Runner cloth, perfume, powder and a brush.
  const DT = F + 0.96
  drawer.cloth(sheet, 60, 24, (u, v) => {
    const z = 1.95 + 1.9 * u
    return [5.74 + 0.44 * v + 0.012 * Math.sin(u * 70), DT + 0.0025 + 0.0012 * Math.sin(u * 40 + v * 7) - 0.12 * Math.max(0, Math.abs(u - 0.5) * 2 - 0.985) * 10, z]
  }, [1.9, 0.45])
  drawer.turned(amber, 6.12, DT, 2.72, [[0, 0], [0.032, 0], [0.036, 0.01], [0.036, 0.06], [0.026, 0.078], [0.01, 0.086], [0.01, 0.1], [0, 0.1]], 28)
  drawer.ball(brass, 6.12, DT + 0.112, 2.72, 0.016)
  drawer.box(clear, 6.17, 6.21, DT + 0.002, DT + 0.075, 2.81, 2.86, 0.007, 3)
  drawer.turned(brass, 6.19, DT + 0.075, 2.835, [[0, 0], [0.011, 0], [0.011, 0.024], [0, 0.026]])
  drawer.turned(mat(0xd8a9a4, 0.4), 6.06, DT, 2.84, [[0, 0], [0.043, 0], [0.045, 0.006], [0.045, 0.03], [0.047, 0.032], [0.047, 0.04], [0.03, 0.05], [0, 0.052]], 32)
  drawer.box(timber, 5.8, 5.83, DT + 0.004, DT + 0.02, 2.64, 2.77, 0.007, 3)
  drawer.box(timber, 5.785, 5.845, DT + 0.004, DT + 0.024, 2.77, 2.87, 0.01, 3)
  drawer.box(sheet, 5.793, 5.837, DT + 0.022, DT + 0.038, 2.778, 2.862, 0.003, 1)
  drawer.bake()
  solids.push(aabb(5.62, 6.3, F, F + 0.96, 1.94, 3.86))

  const frame = new Piece('1a.frame', group)
  frame.group.position.set(5.96, DT, 2.35)
  frame.group.rotation.set(0, -1.88, 0)
  const FW = 0.2
  frame.box(timber, -FW, FW, 0.02, 0.055, -0.014, 0.02, 0.009, 3)
  frame.box(timber, -FW, FW, 0.485, 0.52, -0.014, 0.02, 0.009, 3)
  frame.box(timber, -FW, -FW + 0.035, 0.02, 0.52, -0.014, 0.02, 0.009, 3)
  frame.box(timber, FW - 0.035, FW, 0.02, 0.52, -0.014, 0.02, 0.009, 3)
  frame.box(brass, -FW + 0.032, FW - 0.032, 0.052, 0.488, -0.01, 0.004, 0.003)
  frame.box(timber, -0.03, 0.03, 0.004, 0.36, -0.13, -0.12, 0.004)
  frame.bake()
  const photo = new Mesh(
    new PlaneGeometry(0.325, 0.425),
    new MeshStandardMaterial({ map: windowed('photo-in-frame'), roughness: 0.35 }),
  )
  photo.position.set(0, 0.27, 0.006)
  frame.group.add(photo)

  const magazines = new Piece('1a.magazines', group)
  for (let i = 0; i < 4; i += 1) {
    const s = rnd(i + 40) * 0.024 - 0.012
    magazines.box(i % 2 === 0 ? paperMat : mat(0x8c5247, 0.6), 5.74 + s, 6.16 + s, DT + 0.004 + i * 0.0095, DT + 0.013 + i * 0.0095, 2.91 - s, 3.19 - s, 0.002, 1)
  }
  magazines.bake()
  const magTop = new Mesh(
    new PlaneGeometry(0.4, 0.27),
    new MeshStandardMaterial({ map: windowed('magazines'), roughness: 0.42 }),
  )
  magTop.rotation.x = -Math.PI / 2
  magTop.position.set(5.95, DT + 0.0425, 3.05)
  magazines.group.add(magTop)

  const note = new Group()
  note.name = '1a.note'
  group.add(note)
  const noteTop = new Mesh(
    new PlaneGeometry(0.24, 0.3, 12, 16),
    new MeshStandardMaterial({ map: windowed('note'), roughness: 0.95, side: DoubleSide }),
  )
  const curl = noteTop.geometry.getAttribute('position')
  for (let i = 0; i < curl.count; i += 1) {
    const d = Math.hypot(curl.getX(i) / 0.12, curl.getY(i) / 0.15)
    curl.setZ(i, 0.007 * d ** 3 + 0.0015 * Math.sin(curl.getY(i) * 60))
  }
  noteTop.geometry.computeVertexNormals()
  noteTop.rotation.x = -Math.PI / 2
  noteTop.position.set(5.95, DT + 0.006, 3.58)
  noteTop.castShadow = true
  note.add(noteTop)

  // === Map on the wall over the bed ===

  const map = new Piece('1a.map', group)
  for (const [py, pz] of [[4.89, 1.28], [5.61, 1.28], [4.89, 2.22], [5.61, 2.22]] as const) {
    map.ball(brass, X0 + 0.016, py, pz, 0.009)
  }
  map.bake()
  const mapMesh = new Mesh(
    new PlaneGeometry(1.0, 0.78, 20, 16),
    new MeshStandardMaterial({ map: windowed('map-pins'), roughness: 0.95 }),
  )
  const ripple = mapMesh.geometry.getAttribute('position')
  for (let i = 0; i < ripple.count; i += 1) {
    ripple.setZ(i, 0.006 + 0.004 * Math.sin(ripple.getX(i) * 11) * Math.cos(ripple.getY(i) * 9))
  }
  mapMesh.geometry.computeVertexNormals()
  mapMesh.position.set(X0 + 0.002, 5.25, 1.75)
  mapMesh.rotation.y = Math.PI / 2
  mapMesh.receiveShadow = true
  map.group.add(mapMesh)

  // === Wardrobe against the back wall ===

  const wardrobe = new Piece('1a.wardrobe', group)
  wardrobe.box(timberWarm, 1.86, 3.24, F + 0.1, F + 2.0, 4.44, 5.02)
  wardrobe.box(timberWarm, 1.84, 3.26, F, F + 0.12, 4.42, 5.03, 0.01)
  wardrobe.moulding(timberWarm, [1.86, 4.44], [3.24, 4.44], F + 1.96, [0, -1], CORNICE.map(([o, h]) => [o * 0.55, h * 1.1] as const))
  wardrobe.box(timberWarm, 1.8, 3.3, F + 2.095, F + 2.12, 4.385, 5.04, 0.008)
  for (const [x0, x1, knob] of [[1.89, 2.545, 2.505], [2.555, 3.21, 2.595]] as const) {
    wardrobe.box(timberWarm, x0, x1, F + 0.14, F + 1.94, 4.42, 4.45, 0.006)
    for (const [y0, y1] of [[0.14, 0.24], [0.88, 0.98], [1.84, 1.94]] as const) {
      wardrobe.box(timberWarm, x0, x1, F + y0, F + y1, 4.405, 4.44, 0.006)
    }
    for (const x of [x0, x1 - 0.085]) wardrobe.box(timberWarm, x, x + 0.085, F + 0.14, F + 1.94, 4.4055, 4.44, 0.006)
    wardrobe.box(timberWarm, x0 + 0.12, x1 - 0.12, F + 0.28, F + 0.84, 4.408, 4.44, 0.014, 3)
    wardrobe.box(timberWarm, x0 + 0.12, x1 - 0.12, F + 1.02, F + 1.8, 4.408, 4.44, 0.014, 3)
    wardrobe.ball(brass, knob, F + 1.02, 4.385, 0.017)
    wardrobe.rod(brass, [knob, F + 1.02, 4.41], [knob, F + 1.02, 4.39], 0.007)
  }
  // A suitcase on top.
  const vinyl = mat(0x6f4a33, 0.55)
  wardrobe.box(vinyl, 2.1, 2.78, F + 2.122, F + 2.32, 4.52, 4.95, 0.028, 5)
  wardrobe.box(steel, 2.097, 2.783, F + 2.214, F + 2.224, 4.517, 4.953, 0.004)
  for (const x of [2.26, 2.62]) wardrobe.box(brass, x - 0.022, x + 0.022, F + 2.2, F + 2.24, 4.51, 4.524, 0.004)
  wardrobe.tube(vinyl, [[2.36, F + 2.23, 4.518], [2.375, F + 2.235, 4.485], [2.44, F + 2.235, 4.475], [2.505, F + 2.235, 4.485], [2.52, F + 2.23, 4.518]], 0.009)
  wardrobe.bake()
  solids.push(aabb(1.82, 3.28, F, F + 2.12, 4.39, 5.05))

  // Rug in the middle of the room, with a border and a fringe at each end.
  const rug = new Piece('1a.rug', group)
  const pile = surface('carpet-brown', 0.9, { roughness: 1, relief: 2.5, color: 0xd9837a })
  rug.box(pile, 3.65, 5.35, F + 0.001, F + 0.011, 1.18, 3.52, 0.005)
  rug.box(carpet, 3.79, 5.21, F + 0.003, F + 0.0125, 1.33, 3.37, 0.004)
  rug.box(pile, 3.87, 5.13, F + 0.004, F + 0.0135, 1.42, 3.28, 0.004)
  for (let x = 3.66; x < 5.34; x += 0.017) {
    for (const [z, way] of [[1.185, -1], [3.515, 1]] as const) {
      const sway = (rnd(x * 100 + way) - 0.5) * 0.016
      rug.rod(sheet, [x, F + 0.007, z], [x + sway, F + 0.003, z + way * (0.05 + rnd(x * 77) * 0.014)], 0.0028, 0.0016)
    }
  }
  rug.bake({ castShadow: false })

  // Slippers by the bed.
  const slippers = new Piece('1a.slippers', group)
  const felt = mat(0xb9787c, 0.95)
  felt.side = DoubleSide
  for (const [x, z, turn] of [[3.63, 1.24, 0.1], [3.76, 1.3, -0.25]] as const) {
    const part = new Piece('slipper', slippers.group)
    part.box(rubberMat, -0.043, 0.043, 0, 0.012, -0.12, 0.12, 0.006, 3)
    part.cloth(felt, 16, 14, (u, v) => {
      const a = (u - 0.5) * Math.PI
      const r = 0.045 * Math.sqrt(Math.max(0.02, 1 - (v * 0.96) ** 3))
      return [Math.sin(a) * r, 0.01 + Math.cos(a) * (0.045 * (1 - v * 0.55)), v * 0.115]
    }, [0.1, 0.1])
    part.group.position.set(x, F + 0.013, z)
    part.group.rotation.y = turn
    part.bake()
  }

  // Pendant light, unlit in the daytime.
  const pendant = new Piece('1a.pendant', group)
  pendant.turned(plaster, 4.2, CEIL - 0.035, 2.5, [[0, 0], [0.05, 0.002], [0.09, 0.012], [0.16, 0.016], [0.19, 0.028], [0.2, 0.035]], 40)
  pendant.rod(rubberMat, [4.2, CEIL - 0.62, 2.5], [4.2, CEIL - 0.03, 2.5], 0.004)
  pendant.turned(mat(0xe8dcc0, 0.3), 4.2, CEIL - 0.76, 2.5, [[0.16, 0], [0.155, 0.02], [0.11, 0.075], [0.04, 0.115], [0.022, 0.15], [0, 0.152]], 40)
  pendant.bake()

  // === Sunbeam and dust ===

  const beam = sunbeam()
  group.add(beam.group)

  // === Hit proxies ===

  const hits: Record<string, Mesh> = {
    // Crystal herself, over the legs and lower dress so the needle, tie and
    // temple keep their own smaller proxies in front of it.
    '1a.body': createHitProxy('1a.body', [0.58, 0.36, 0.78], [2.72, F + 0.58, 1.98], 1, group),
    '1a.needle': createHitProxy('1a.needle', [0.4, 0.3, 0.36], [3.23, F + 0.55, 1.7], 1, group),
    '1a.temple': createHitProxy('1a.temple', [0.34, 0.34, 0.36], [2.88, F + 0.72, 0.82], 1, group),
    '1a.sling': createHitProxy('1a.sling', [0.42, 0.34, 0.28], [3.1, F + 0.57, 1.36], 1, group),
    '1a.frame': createHitProxy('1a.frame', [0.6, 0.8, 0.52], [5.96, F + 1.4, 2.35], 1, group),
    '1a.sill': createHitProxy('1a.sill', [1.36, 0.3, 0.5], [3.1, F + 0.95, -0.02], 1, group),
    '1a.lighter': createHitProxy('1a.lighter', [0.42, 0.38, 0.42], [3.82, F + 0.73, 0.62], 1, group),
    // Upper sash only: the lower panes are seen through from the front camera,
    // so a full-window box would block the needle, sling and temple behind it.
    // The bottom stays clear of the rail at 5.22 so the needle on the bedside
    // table is still tappable from the tighter portrait camera on a phone.
    '1a.sash': createHitProxy('1a.sash', [1.16, 0.6, 0.34], [3.1, 5.72, -0.16], 1, group),
    '1a.wardrobe': createHitProxy('1a.wardrobe', [1.3, 1.95, 0.48], [2.55, F + 1.02, 4.66], 1, group),
    '1a.drawer': createHitProxy('1a.drawer', [0.55, 0.86, 1.8], [5.94, F + 0.43, 2.9], 1, group),
    '1a.magazines': createHitProxy('1a.magazines', [0.55, 0.3, 0.46], [5.95, F + 1.11, 3.05], 1, group),
    '1a.note': createHitProxy('1a.note', [0.5, 0.3, 0.46], [5.95, F + 1.11, 3.58], 1, group),
    '1a.map': createHitProxy('1a.map', [0.24, 0.95, 1.15], [1.85, 5.25, 1.75], 1, group),
  }

  // Tag every remaining mesh for cutaway storey culling.
  group.traverse((object) => {
    const mesh = object as Mesh
    if (!mesh.isMesh) return
    if (mesh.userData.kind === undefined) {
      mesh.userData.kind = 'prop'
      mesh.userData.storey = 1
    }
  })

  // Settle the mark onto her temple now that she is posed.
  body.updateMatrixWorld(true)
  const headBone = crystal.getObjectByName('head')
  if (headBone !== undefined) {
    const scalp = headBone.localToWorld(new Vector3(0.0665, 0.098, 0.05))
    const away = headBone.localToWorld(new Vector3(0.16, 0.11, 0.1))
    mark.position.copy(scalp)
    mark.lookAt(away)
  }

  return {
    group,
    update: beam.update,
    solids,
    floors,
    props: {
      bed: bed.group,
      body,
      spread,
      spreadFlat,
      needle: needle.group,
      temple,
      sling: sling.group,
      frame: frame.group,
      sill: sill.group,
      lighter: lighter.group,
      sash: sash.group,
      wardrobe: wardrobe.group,
      drawer: drawer.group,
      magazines: magazines.group,
      note,
      map: map.group,
    },
    hits,
  }
}

/** A ring of points, for curtain rings. */
function ring(x: number, y: number, z: number, r: number): Array<[number, number, number]> {
  return Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2
    return [x, y + Math.sin(a) * r, z + Math.cos(a) * r]
  })
}

function canvas(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): CanvasTexture {
  const element = document.createElement('canvas')
  element.width = width
  element.height = height
  const ctx = element.getContext('2d')
  if (ctx !== null) draw(ctx)
  const texture = new CanvasTexture(element)
  texture.colorSpace = SRGBColorSpace
  return texture
}

function numberPlate(): CanvasTexture {
  return canvas(256, 150, (ctx) => {
    ctx.fillStyle = '#b08a45'
    ctx.fillRect(0, 0, 256, 150)
    ctx.strokeStyle = '#4a3516'
    ctx.lineWidth = 6
    ctx.strokeRect(12, 12, 232, 126)
    ctx.fillStyle = '#2c1f0d'
    ctx.font = 'bold 104px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('1A', 128, 82)
  })
}

function softSpot(rgb: string): CanvasTexture {
  return canvas(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31)
    g.addColorStop(0, `rgba(${rgb},0.7)`)
    g.addColorStop(0.55, `rgba(${rgb},0.38)`)
    g.addColorStop(1, `rgba(${rgb},0)`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })
}

/** Light hanging in the air under the window, along the path of the sun. */
function sunbeam(): { group: Group; update: (elapsed: number) => void } {
  const beam = new Group()
  beam.name = '1a.sunbeam'
  const run = LOW_SUN.clone().negate()
  // The verandah roof shades the top of the window, so the beam starts low.
  const x0 = FIRST_WINDOW.x0 + 0.08
  const x1 = FIRST_WINDOW.x1 - 0.08
  const y0 = FIRST_WINDOW.y0 + 0.03
  const y1 = 5.36
  const length = 3.6
  const position: number[] = []
  const color: number[] = []
  const quad = (a: Vector3, b: Vector3): void => {
    const far = (v: Vector3): Vector3 => v.clone().addScaledVector(run, length)
    for (const [v, k] of [[a, 1], [b, 1], [far(b), 0], [a, 1], [far(b), 0], [far(a), 0]] as const) {
      position.push(v.x, v.y, v.z)
      color.push(k, k * 0.82, k * 0.55)
    }
  }
  for (let i = 0; i <= 6; i += 1) {
    const x = x0 + ((x1 - x0) * i) / 6
    quad(new Vector3(x, y0, -0.12), new Vector3(x, y1, -0.12))
    const y = y0 + ((y1 - y0) * i) / 6
    quad(new Vector3(x0, y, -0.12), new Vector3(x1, y, -0.12))
  }
  const shaft = new BufferGeometry()
  shaft.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  shaft.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  beam.add(
    new Mesh(
      shaft,
      new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.022, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
    ),
  )

  const motes = 160
  const seeds = Array.from({ length: motes }, (_, i) => [rnd(i + 1), rnd(i + 300), rnd(i + 600), rnd(i + 900)] as const)
  const dust = new BufferGeometry()
  const points = new BufferAttribute(new Float32Array(motes * 3), 3)
  dust.setAttribute('position', points)
  const cloud = new Points(
    dust,
    new PointsMaterial({ color: 0xffe2b0, size: 0.009, map: softSpot('255,255,255'), transparent: true, opacity: 0.75, blending: AdditiveBlending, depthWrite: false }),
  )
  cloud.frustumCulled = false
  beam.add(cloud)
  const update = (elapsed: number): void => {
    seeds.forEach(([a, b, c, d], i) => {
      const along = ((c + elapsed * 0.004 * (0.4 + d)) % 1) * length
      points.setXYZ(
        i,
        x0 + a * (x1 - x0) + run.x * along + 0.05 * Math.sin(elapsed * 0.23 + d * 40),
        y0 + b * (y1 - y0) + run.y * along + 0.04 * Math.sin(elapsed * 0.31 + a * 40),
        -0.12 + run.z * along,
      )
    })
    points.needsUpdate = true
  }
  update(0)
  return { group: beam, update }
}
