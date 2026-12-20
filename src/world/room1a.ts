import {
  Box3,
  BoxGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
  type Object3D,
} from 'three'
import { INTERIOR, ROOM_1A } from '../materials/palette.ts'
import { tiled, windowed } from '../materials/textures.ts'
import type { WalkableRegion } from './collision.ts'
import { createHitProxy } from './hitProxy.ts'
import { aabb, ceiling, chamfered, floor, mat, slab, walk, wall } from './kit.ts'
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
 * Kit pieces and the locked ROOM_1A palette only. Six clue objects carry
 * generous hit volumes; the rest is look-only dressing.
 */

export interface Room1A {
  readonly group: Group
  readonly solids: Box3[]
  readonly floors: WalkableRegion[]
  readonly props: {
    readonly bed: Object3D
    readonly body: Object3D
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
}

const F = FIRST_FLOOR
const CEIL = FIRST_CEILING
const X0 = ROOM_1A_X0
const X1 = ROOM_1A_X1
const Z0 = ROOM_1A_Z0
const Z1 = ROOM_1A_Z1
const WT = WALL_THICKNESS

export function buildRoom1A(): Room1A {
  const group = new Group()
  group.name = 'room1a'
  const solids: Box3[] = []
  const floors: WalkableRegion[] = []

  const wallpaper = new MeshStandardMaterial({
    color: 0xffffff,
    map: tiled('wallpaper-floral', 2.2, 1.4),
    roughness: 0.95,
  })
  const floorMat = new MeshStandardMaterial({
    color: 0xffffff,
    map: tiled('floorboards-oak', 2.2, 2.8),
    roughness: 0.86,
  })
  const ceilingMat = new MeshStandardMaterial({
    color: 0xffffff,
    map: tiled('render-cream', 2.2, 2.2),
    roughness: 0.96,
  })
  const timber = new MeshStandardMaterial({
    color: 0xffffff,
    map: tiled('timber-dark', 1.4, 1.4),
    roughness: 0.8,
  })
  const bedspread = new MeshStandardMaterial({
    color: 0xffffff,
    map: tiled('bedspread-rose', 1.5, 2.2),
    roughness: 0.98,
  })
  const carpet = new MeshStandardMaterial({
    color: 0xffffff,
    map: tiled('carpet-brown', 1.6, 2.0),
    roughness: 0.98,
  })
  const warm = mat(ROOM_1A.sunWarm, 0.9)
  const dress = mat(ROOM_1A.crystalDress, 0.92)
  const sheet = mat(0xe6e0d2, 0.95)
  const pillowMat = mat(ROOM_1A.daylight, 0.96)
  const paperMat = mat(0xd9d0bb, 0.95)
  const skin = mat(0xc9a88e, 0.85)
  const hairMat = mat(0x6b3a26, 0.9)
  const bruiseMat = mat(0x5a3a48, 0.9)
  const rubberMat = mat(0x2a2320, 0.9)
  const maroon = mat(INTERIOR.curtainMaroon, 0.9)
  const brassMat = mat(INTERIOR.brassVerdigris, 0.45, 0.5)
  const glassMat = new MeshBasicMaterial({
    color: ROOM_1A.daylight,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: DoubleSide,
  })

  // === Floor, ceiling, walkable surface ===

  floor(group, floorMat, X0, X1, F - 0.12, F, Z0, Z1, 1).receiveShadow = true
  ceiling(group, ceilingMat, HALL_X1 - WT, X1 + 0.1, CEIL, CEIL + 0.09, Z0, Z1 + WT, 1)

  // Overlaps the hall floor at x 1.61..1.75 and the verandah threshold at
  // x 6.2..6.42, so both doorways are continuous at first-floor height.
  walk(floors, 'floorboard', HALL_X1 - WT, X1 + 0.1, Z0, Z1, F)

  // Threshold board across the 7 cm between the room floor and the deck.
  slab(group, timber, X1, X1 + 0.075, F - 0.06, F, VERANDAH_DOOR.z0, VERANDAH_DOOR.z1)

  // === Walls ===

  // West wall, between the hall and 1A, with the hall doorway.
  wall(group, solids, wallpaper, HALL_X1 - WT, HALL_X1, F, CEIL, Z0, ROOM_1A_DOOR.z0, new Vector3(-1, 0, 0), 1)
  wall(group, solids, wallpaper, HALL_X1 - WT, HALL_X1, F, CEIL, ROOM_1A_DOOR.z1, Z1, new Vector3(-1, 0, 0), 1)
  wall(group, solids, wallpaper, HALL_X1 - WT, HALL_X1, F + DOOR_HEIGHT, CEIL, ROOM_1A_DOOR.z0, ROOM_1A_DOOR.z1, new Vector3(-1, 0, 0), 1)

  // Back wall.
  wall(group, solids, wallpaper, HALL_X1 - WT, X1 + 0.1, F, CEIL, Z1, Z1 + WT, new Vector3(0, 0, 1), 1)

  // East wall, facing the verandah, with the verandah doorway.
  wall(group, solids, wallpaper, X1, X1 + 0.1, F, CEIL, Z0, VERANDAH_DOOR.z0, new Vector3(1, 0, 0), 1)
  wall(group, solids, wallpaper, X1, X1 + 0.1, F, CEIL, VERANDAH_DOOR.z1, Z1, new Vector3(1, 0, 0), 1)
  wall(group, solids, wallpaper, X1, X1 + 0.1, F + VERANDAH_DOOR.height, CEIL, VERANDAH_DOOR.z0, VERANDAH_DOOR.z1, new Vector3(1, 0, 0), 1)

  // Architrave around both doorways, on the room side.
  slab(group, timber, X0 - 0.01, X0 + 0.035, F, F + DOOR_HEIGHT + 0.08, ROOM_1A_DOOR.z0 - 0.07, ROOM_1A_DOOR.z0)
  slab(group, timber, X0 - 0.01, X0 + 0.035, F, F + DOOR_HEIGHT + 0.08, ROOM_1A_DOOR.z1, ROOM_1A_DOOR.z1 + 0.07)
  slab(group, timber, X0 - 0.01, X0 + 0.035, F + DOOR_HEIGHT, F + DOOR_HEIGHT + 0.08, ROOM_1A_DOOR.z0, ROOM_1A_DOOR.z1)
  slab(group, timber, X1 - 0.05, X1, F, F + VERANDAH_DOOR.height + 0.08, VERANDAH_DOOR.z0 - 0.07, VERANDAH_DOOR.z0)
  slab(group, timber, X1 - 0.05, X1, F, F + VERANDAH_DOOR.height + 0.08, VERANDAH_DOOR.z1, VERANDAH_DOOR.z1 + 0.07)
  slab(group, timber, X1 - 0.05, X1, F + VERANDAH_DOOR.height, F + VERANDAH_DOOR.height + 0.08, VERANDAH_DOOR.z0, VERANDAH_DOOR.z1)

  // Skirting.
  slab(group, timber, X0, X0 + 0.025, F, F + 0.14, Z0, ROOM_1A_DOOR.z0 - 0.07)
  slab(group, timber, X0, X0 + 0.025, F, F + 0.14, ROOM_1A_DOOR.z1 + 0.07, Z1)
  slab(group, timber, X0, X1, F, F + 0.14, Z0, Z0 + 0.025)
  slab(group, timber, X0, X1, F, F + 0.14, Z1 - 0.025, Z1)
  slab(group, timber, X1 - 0.025, X1, F, F + 0.14, Z0, VERANDAH_DOOR.z0 - 0.07)
  slab(group, timber, X1 - 0.025, X1, F, F + 0.14, VERANDAH_DOOR.z1 + 0.07, Z1)

  // === Sash window and windowsill ===

  const w = FIRST_WINDOW
  const sash = new Group()
  sash.name = '1a.sash'
  group.add(sash)

  // Frame set inside the cut hole in the street wall.
  slab(sash, timber, w.x0 - 0.04, w.x0 + 0.02, w.y0, w.y1, -0.36, -0.08)
  slab(sash, timber, w.x1 - 0.02, w.x1 + 0.04, w.y0, w.y1, -0.36, -0.08)
  slab(sash, timber, w.x0, w.x1, w.y1 - 0.02, w.y1 + 0.04, -0.36, -0.08)

  const addGlass = (x0: number, x1: number, y0: number, y1: number): void => {
    const pane = new Mesh(new BoxGeometry(x1 - x0, y1 - y0, 0.012), glassMat)
    pane.position.set((x0 + x1) / 2, (y0 + y1) / 2, -0.24)
    pane.castShadow = false
    pane.receiveShadow = false
    sash.add(pane)
  }

  // Lower sash, raised a hand's width off the sill.
  const lowerBottom = w.y0 + 0.18
  const lowerTop = 5.22
  slab(sash, timber, w.x0 + 0.04, w.x1 - 0.04, lowerBottom, lowerBottom + 0.05, -0.3, -0.18)
  slab(sash, timber, w.x0 + 0.04, w.x1 - 0.04, lowerTop - 0.05, lowerTop, -0.3, -0.18)
  slab(sash, timber, w.x0 + 0.04, w.x0 + 0.09, lowerBottom, lowerTop, -0.3, -0.18)
  slab(sash, timber, w.x1 - 0.09, w.x1 - 0.04, lowerBottom, lowerTop, -0.3, -0.18)
  addGlass(w.x0 + 0.09, w.x1 - 0.09, lowerBottom + 0.05, lowerTop - 0.05)

  // Upper sash, fixed.
  slab(sash, timber, w.x0 + 0.04, w.x1 - 0.04, lowerTop, lowerTop + 0.05, -0.32, -0.2)
  slab(sash, timber, w.x0 + 0.04, w.x1 - 0.04, w.y1 - 0.03, w.y1, -0.32, -0.2)
  slab(sash, timber, w.x0 + 0.04, w.x0 + 0.09, lowerTop, w.y1, -0.32, -0.2)
  slab(sash, timber, w.x1 - 0.09, w.x1 - 0.04, lowerTop, w.y1, -0.32, -0.2)
  addGlass(w.x0 + 0.09, w.x1 - 0.09, lowerTop + 0.05, w.y1 - 0.03)

  // Curtains either side of the opening, so the beam itself is not blocked.
  slab(sash, maroon, w.x0 - 0.36, w.x0 - 0.09, F + 0.66, 6.3, Z0 - 0.02, Z0 + 0.04)
  slab(sash, maroon, w.x1 + 0.09, w.x1 + 0.36, F + 0.66, 6.3, Z0 - 0.02, Z0 + 0.04)
  slab(sash, timber, w.x0 - 0.42, w.x1 + 0.42, 6.3, 6.36, Z0 - 0.07, Z0 + 0.01)

  const sill = new Group()
  sill.name = '1a.sill'
  group.add(sill)
  slab(sill, timber, w.x0 - 0.14, w.x1 + 0.14, w.y0 - 0.06, w.y0, -0.3, 0.12)
  slab(sill, timber, w.x0 - 0.1, w.x1 + 0.1, w.y0 - 0.18, w.y0 - 0.06, Z0 - 0.01, Z0 + 0.035)
  // Faint partial mark, toe pointing out.
  slab(sill, mat(0x9a7f73, 0.95), 2.98, 3.14, w.y0, w.y0 + 0.004, -0.03, 0.06)
  slab(sill, mat(0x9a7f73, 0.95), 3.02, 3.09, w.y0, w.y0 + 0.004, 0.06, 0.13)

  // === Bed and body ===

  const bed = new Group()
  bed.name = '1a.bed'
  group.add(bed)
  slab(bed, timber, 2.02, 3.42, F, F + 0.28, 0.3, 2.42)
  slab(bed, sheet, 2.05, 3.39, F + 0.28, F + 0.5, 0.33, 2.39)
  slab(bed, pillowMat, 2.28, 3.16, F + 0.5, F + 0.6, 0.4, 0.78)
  slab(bed, bedspread, 2.0, 3.44, F + 0.5, F + 0.56, 1.82, 2.42)
  slab(bed, bedspread, 1.99, 2.03, F + 0.12, F + 0.52, 1.82, 2.42)
  slab(bed, bedspread, 3.41, 3.45, F + 0.12, F + 0.52, 1.82, 2.42)
  slab(bed, timber, 2.0, 3.44, F, F + 0.68, 2.42, 2.47)
  solids.push(aabb(1.99, 3.45, F, F + 0.68, 0.28, 2.47))

  const body = new Group()
  body.name = '1a.body'
  group.add(body)
  // Torso, shoulders and hips in the cream dress.
  slab(body, dress, 2.4, 3.02, F + 0.5, F + 0.66, 0.96, 1.76)
  slab(body, dress, 2.3, 3.12, F + 0.5, F + 0.64, 0.98, 1.18)
  slab(body, dress, 2.42, 3.0, F + 0.5, F + 0.62, 1.74, 1.86)
  // Left arm, on the +X side of the bed.
  slab(body, dress, 3.0, 3.14, F + 0.51, F + 0.63, 1.0, 1.34)
  slab(body, skin, 3.04, 3.15, F + 0.5, F + 0.62, 1.34, 1.5)
  slab(body, skin, 3.03, 3.15, F + 0.49, F + 0.61, 1.5, 1.92)
  slab(body, skin, 3.02, 3.16, F + 0.47, F + 0.59, 1.92, 2.06)
  // Right arm, on the -X side.
  slab(body, dress, 2.28, 2.42, F + 0.51, F + 0.63, 1.0, 1.34)
  slab(body, skin, 2.27, 2.39, F + 0.5, F + 0.62, 1.34, 1.5)
  slab(body, skin, 2.26, 2.39, F + 0.49, F + 0.61, 1.5, 1.86)
  // Neck and head.
  slab(body, skin, 2.64, 2.8, F + 0.58, F + 0.76, 0.74, 0.98)
  const head = chamfered(body, skin, 0.23, 0.22, 0.25, 0.04)
  head.position.set(2.72, F + 0.71, 0.8)
  const hairTop = chamfered(body, hairMat, 0.25, 0.09, 0.24, 0.03)
  hairTop.position.set(2.72, F + 0.82, 0.76)
  slab(body, hairMat, 2.6, 2.84, F + 0.64, F + 0.82, 0.64, 0.7)
  // Subtle legs under the bedspread.
  slab(body, dress, 2.46, 2.98, F + 0.56, F + 0.63, 1.86, 2.36)

  const temple = new Group()
  temple.name = '1a.temple'
  group.add(temple)
  // The mark on the left temple, on the +X side of the head.
  slab(temple, bruiseMat, 2.834, 2.844, F + 0.69, F + 0.74, 0.78, 0.86)

  const sling = new Group()
  sling.name = '1a.sling'
  group.add(sling)
  const sz0 = 1.33
  const sz1 = 1.39
  slab(sling, rubberMat, 3.02, 3.17, F + 0.63, F + 0.645, sz0, sz1)
  slab(sling, rubberMat, 3.02, 3.17, F + 0.5, F + 0.515, sz0, sz1)
  slab(sling, rubberMat, 3.155, 3.17, F + 0.5, F + 0.645, sz0, sz1)
  slab(sling, rubberMat, 3.02, 3.035, F + 0.5, F + 0.645, sz0, sz1)

  const needle = new Group()
  needle.name = '1a.needle'
  group.add(needle)
  slab(needle, mat(0xd8d8d2, 0.35, 0.2), 3.22, 3.255, F + 0.515, F + 0.545, 1.6, 1.82)
  slab(needle, mat(0x1e1d1c, 0.7), 3.225, 3.25, F + 0.52, F + 0.54, 1.5, 1.6)
  slab(needle, mat(0x9a9a96, 0.3, 0.4), 3.23, 3.245, F + 0.52, F + 0.54, 1.82, 1.9)

  // === Bedside table and lighter ===

  const bedside = new Group()
  bedside.name = 'bedside'
  group.add(bedside)
  slab(bedside, timber, 3.58, 4.06, F, F + 0.6, 0.36, 0.86)
  slab(bedside, timber, 3.54, 4.1, F + 0.6, F + 0.64, 0.32, 0.9)
  slab(bedside, warm, 3.6, 4.04, F + 0.3, F + 0.34, 0.87, 0.9)
  solids.push(aabb(3.54, 4.1, F, F + 0.64, 0.32, 0.9))

  const lighter = new Group()
  lighter.name = '1a.lighter'
  group.add(lighter)
  const lighterBody = chamfered(lighter, mat(0xb9b6ae, 0.32, 0.65), 0.075, 0.085, 0.05, 0.012)
  lighterBody.position.set(3.82, F + 0.685, 0.62)
  const lighterCap = chamfered(lighter, mat(0x8e8b84, 0.35, 0.6), 0.045, 0.035, 0.05, 0.008)
  lighterCap.position.set(3.82, F + 0.745, 0.62)
  slab(lighter, mat(ROOM_1A.daylight, 0.25), 3.8, 3.84, F + 0.7, F + 0.712, 0.6, 0.64)

  // === Dresser, frame, magazines, note ===

  const drawer = new Group()
  drawer.name = '1a.drawer'
  group.add(drawer)
  slab(drawer, timber, 5.68, 6.28, F, F + 0.92, 2.0, 3.8)
  slab(drawer, timber, 5.64, 6.29, F + 0.92, F + 0.96, 1.96, 3.84)
  for (const [y0, y1] of [
    [F + 0.08, F + 0.3],
    [F + 0.36, F + 0.58],
    [F + 0.64, F + 0.86],
  ] as const) {
    slab(drawer, timber, 5.64, 5.68, y0, y1, 2.08, 3.72)
    for (const z of [2.5, 3.3]) {
      const knob = chamfered(drawer, brassMat, 0.035, 0.06, 0.06, 0.01)
      knob.position.set(5.625, (y0 + y1) / 2, z)
    }
  }
  solids.push(aabb(5.62, 6.3, F, F + 0.96, 1.94, 3.86))

  const frame = new Group()
  frame.name = '1a.frame'
  frame.position.set(5.96, F + 0.96, 2.35)
  frame.rotation.y = -1.88
  group.add(frame)
  slab(frame, timber, -0.27, 0.27, 0.02, 0.64, -0.022, 0.022)
  const photo = new Mesh(
    new PlaneGeometry(0.44, 0.54),
    new MeshStandardMaterial({ map: windowed('photo-in-frame'), roughness: 0.85, side: DoubleSide }),
  )
  photo.position.set(0, 0.33, 0.024)
  frame.add(photo)
  slab(frame, timber, -0.24, 0.24, 0.04, 0.6, -0.032, -0.022)

  const magazines = new Group()
  magazines.name = '1a.magazines'
  group.add(magazines)
  slab(magazines, paperMat, 5.74, 6.16, F + 0.96, F + 1.0, 2.91, 3.19)
  const magTop = new Mesh(
    new PlaneGeometry(0.4, 0.28),
    new MeshStandardMaterial({ map: windowed('magazines'), roughness: 0.9 }),
  )
  magTop.rotation.x = -Math.PI / 2
  magTop.position.set(5.95, F + 1.002, 3.05)
  magazines.add(magTop)

  const note = new Group()
  note.name = '1a.note'
  group.add(note)
  slab(note, paperMat, 5.83, 6.07, F + 0.96, F + 0.966, 3.43, 3.73)
  const noteTop = new Mesh(
    new PlaneGeometry(0.24, 0.3),
    new MeshStandardMaterial({ map: windowed('note'), roughness: 0.95 }),
  )
  noteTop.rotation.x = -Math.PI / 2
  noteTop.position.set(5.95, F + 0.968, 3.58)
  note.add(noteTop)

  // === Map on the wall over the bed ===

  const map = new Group()
  map.name = '1a.map'
  group.add(map)
  const mapMesh = new Mesh(
    new PlaneGeometry(1.0, 0.78),
    new MeshStandardMaterial({ map: windowed('map-pins'), roughness: 0.95, side: DoubleSide }),
  )
  mapMesh.position.set(X0 + 0.008, 5.25, 1.75)
  mapMesh.rotation.y = Math.PI / 2
  map.add(mapMesh)
  for (const [py, pz] of [
    [4.91, 1.3],
    [5.59, 1.3],
    [4.91, 2.2],
    [5.59, 2.2],
  ] as const) {
    const pin = chamfered(map, brassMat, 0.02, 0.03, 0.03, 0.005)
    pin.position.set(X0 + 0.02, py, pz)
  }

  // === Wardrobe against the back wall ===

  const wardrobe = new Group()
  wardrobe.name = '1a.wardrobe'
  group.add(wardrobe)
  slab(wardrobe, timber, 1.85, 3.25, F, F + 2.05, 4.42, 5.02)
  slab(wardrobe, timber, 1.82, 3.28, F + 2.0, F + 2.12, 4.39, 5.03)
  slab(wardrobe, timber, 1.9, 2.53, F + 0.08, F + 1.95, 4.39, 4.42)
  slab(wardrobe, timber, 2.57, 3.2, F + 0.08, F + 1.95, 4.39, 4.42)
  const knobL = chamfered(wardrobe, brassMat, 0.04, 0.1, 0.1, 0.012)
  knobL.position.set(2.47, F + 1.0, 4.37)
  const knobR = chamfered(wardrobe, brassMat, 0.04, 0.1, 0.1, 0.012)
  knobR.position.set(2.63, F + 1.0, 4.37)
  solids.push(aabb(1.82, 3.28, F, F + 2.12, 4.39, 5.05))

  // Rug in the middle of the room.
  slab(group, carpet, 3.65, 5.35, F + 0.004, F + 0.014, 1.15, 3.55)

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

  return {
    group,
    solids,
    floors,
    props: {
      bed,
      body,
      needle,
      temple,
      sling,
      frame,
      sill,
      lighter,
      sash,
      wardrobe,
      drawer,
      magazines,
      note,
      map,
    },
    hits,
  }
}
