import { type Box3, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, type Object3D, PlaneGeometry, Shape, Vector3 } from 'three'
import { BAR, EXTERIOR } from '../../materials/palette.ts'
import { painted } from '../../materials/painted.ts'
import type { WalkableRegion } from '../collision.ts'
import type { LodgeMaterials } from '../chapter1/groundFloor.ts'
import { panelDoor } from '../chapter1/joinery.ts'
import { Piece, surface, type Point } from '../detail.ts'
import { aabb, ceiling, mat, tagStorey, walk } from '../kit.ts'
import { dartboardTexture, jukeboxTexture, mirrorTexture, neonSignTexture, teamPhotoTexture } from './bar-art.ts'
import { canvasTexture } from './canvas.ts'
import { buildRoom, OUT, picture, type Hole } from './room.ts'

/**
 * Mahoney's Bar: a corner-of-the-block pub a few doors up Fitzroy Street from
 * the lodge. A real building in the terrace. You look in through the front
 * window from the footpath and out through it from the booth.
 *
 * Built around its own origin (inside face of the street wall, floor level)
 * and then stood in the row.
 */

/** Where the bar stands on the street. */
export const BAR_AT = new Vector3(-18.6, -0.55, -0.2)
const [X0, X1, Z0, Z1, H, T] = [-5.4, 5.4, 0, 7.2, 3.3, 0.25]
const DOOR = { a: 2.55, b: 3.75, y1: 2.2 } as const
const WINDOW = { a: -4.75, b: -0.95, y0: 0.82, y1: 2.52 } as const
const COUNTER = { x0: -1.7, x1: X1, z0: 4.75, z1: 5.4, y: 1.1 } as const

/** Outside faces of the building in the row, in world x. */
export const BAR_ROW = [BAR_AT.x + X0 - T, BAR_AT.x + X1 + T] as const
/** Inside of the room in world coordinates. */
export const BAR_INSIDE = aabb(BAR_AT.x + X0 - 0.12, BAR_AT.x + X1 + 0.12, -2, 12, BAR_AT.z - 0.05, BAR_AT.z + Z1 + 0.12)

export const BARMAN_AT = new Vector3(0.9, 0, 6.02).add(BAR_AT)

export interface Bar {
  readonly group: Group
  readonly props: Record<'counter' | 'shelves' | 'till' | 'window' | 'booth' | 'jukebox' | 'photos' | 'dartboard' | 'door' | 'pool', Object3D>
  /** Shut in Chapter 1. */
  setOpen(open: boolean): void
  update(elapsed: number): void
}

export function buildBar(parent: Object3D, solids: Box3[], floors: WalkableRegion[], m: LodgeMaterials): Bar {
  const group = new Group()
  group.name = 'mahoneys'
  const own: Box3[] = []
  const treads: WalkableRegion[] = []

  const stripes = painted(256, [0.64, 0.64], (c, s) => {
    c.fillStyle = '#b28a55'
    c.fillRect(0, 0, s, s)
    for (let i = 0; i < 4; i += 1) {
      const x = (i * s) / 4
      c.fillStyle = 'rgba(255,226,170,.16)'
      c.fillRect(x, 0, s / 9, s)
      c.fillStyle = 'rgba(70,34,12,.28)'
      c.fillRect(x + s / 7.4, 0, 3, s)
      c.fillStyle = 'rgba(92,40,20,.3)'
      for (let j = 0; j < 4; j += 1) {
        c.save()
        c.translate(x + s / 5.4, ((j + 0.5) * s) / 4)
        c.rotate(Math.PI / 4)
        c.fillRect(-5, -5, 10, 10)
        c.restore()
      }
    }
  }, { roughness: 0.9 })
  const boards = surface('floorboards-oak', [1.7, 1.7], { roughness: 0.5, relief: 0.8, color: 0x8a6243 })
  const tiles = painted(256, [0.6, 0.3], (c, s, random) => {
    c.fillStyle = '#0f2a20'
    c.fillRect(0, 0, s, s)
    for (let row = 0; row < 2; row += 1) {
      for (let i = -1; i < 2; i += 1) {
        const x = i * (s / 1.0) * 0.5 + (row * s) / 4
        for (const ox of [0, s]) {
          c.fillStyle = `rgb(${20 + random() * 8},${50 + random() * 12},${38 + random() * 8})`
          c.fillRect(x + ox + 2, (row * s) / 2 + 3, s / 2 - 4, s / 2 - 6)
        }
      }
    }
  }, { roughness: 0.16, relief: 0.6 })
  const tin = painted(256, 0.6, (c, s) => {
    c.fillStyle = '#a58c62'
    c.fillRect(0, 0, s, s)
    c.lineWidth = 6
    for (const [inset, shade] of [[5, '#8f774f'], [18, '#bda478'], [40, '#957d55']] as const) {
      c.strokeStyle = shade
      c.strokeRect(inset, inset, s - inset * 2, s - inset * 2)
    }
    c.strokeStyle = '#c4ab7e'
    for (let i = 0; i < 8; i += 1) {
      c.beginPath()
      c.ellipse(s / 2 + Math.cos((i * Math.PI) / 4) * 34, s / 2 + Math.sin((i * Math.PI) / 4) * 34, 28, 11, (i * Math.PI) / 4, 0, 7)
      c.stroke()
    }
  }, { roughness: 0.55, relief: 1.6 })
  const cream = mat(0xcfc09a, 0.92)
  const green = mat(BAR.green, 0.42)
  const vinyl = mat(BAR.vinyl, 0.36)
  const chrome = mat(BAR.chrome, 0.2, 0.9)
  const top = surface('timber-dark', 1.4, { roughness: 0.2, relief: 0.2 })
  top.color.setRGB(4.4, 2.9, 1.9)
  const dado = surface('timber-dark', 1.0, { roughness: 0.4, relief: 0.4 })
  dado.color.setRGB(2.4, 1.5, 1.05)
  const glow = new MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc070, emissiveIntensity: 2.4, roughness: 0.6 })
  const spirit = (color: number, opacity = 0.86): MeshPhysicalMaterial => new MeshPhysicalMaterial({ color, roughness: 0.08, transparent: opacity < 1, opacity, clearcoat: 1 })

  // === Shell ===
  const holes: Hole[] = [
    { side: 'front', a: WINDOW.a, b: WINDOW.b, y0: WINDOW.y0, y1: WINDOW.y1 },
    { side: 'front', a: DOOR.a, b: DOOR.b, y0: -0.12, y1: DOOR.y1 },
  ]
  buildRoom(group, own, treads, {
    x0: X0, x1: X1, z0: Z0, z1: Z1, height: H, thick: T,
    outside: cream, lining: stripes, boards, overhead: tin,
    trim: { skirting: dado, rail: dado, plaster: m.plaster, dado: { material: dado, height: 1.02 } },
    holes, tread: 'floorboard',
  })
  walk(treads, 'marble', DOOR.a, DOOR.b, -0.62, 0.1, 0)
  const step = new Piece('bar.step', group)
  step.box(mat(0x8b8982, 0.7), DOOR.a - 0.12, DOOR.b + 0.12, -0.2, 0, -0.6, -T + 0.01, 0.02, 3)
  step.box(boards, DOOR.a, DOOR.b, -0.1, 0.002, -T, 0.02, 0.004)
  step.bake()

  facade(group, m, tiles, green, glow)

  // === Front window and door ===
  const window = new Group()
  window.name = 'bar.window'
  group.add(window)
  const w = new Piece('bar.window.frame', window)
  const lights = 3
  for (let i = 0; i <= lights; i += 1) {
    const x = WINDOW.a + ((WINDOW.b - WINDOW.a) * i) / lights
    w.box(green, Math.max(WINDOW.a, x - 0.045), Math.min(WINDOW.b, x + 0.045), WINDOW.y0, WINDOW.y1, -0.16, -0.06, 0.012, 2)
  }
  for (const [y0, y1] of [[WINDOW.y0, WINDOW.y0 + 0.09], [1.98, 2.04], [WINDOW.y1 - 0.08, WINDOW.y1]] as const) w.box(green, WINDOW.a, WINDOW.b, y0, y1, -0.155, -0.065, 0.01, 2)
  w.box(dado, WINDOW.a - 0.12, WINDOW.b + 0.12, WINDOW.y0 - 0.045, WINDOW.y0, -0.06, 0.19, 0.014, 3)
  for (const x of [WINDOW.a - 0.09, WINDOW.b]) w.box(dado, x, x + 0.09, WINDOW.y0, WINDOW.y1 + 0.1, 0, 0.045, 0.01, 2)
  w.box(dado, WINDOW.a - 0.13, WINDOW.b + 0.13, WINDOW.y1, WINDOW.y1 + 0.13, 0, 0.06, 0.012, 2)
  // Half curtain on a brass rail, the way pubs keep the street out of your beer.
  w.rod(m.brass, [WINDOW.a + 0.04, 1.34, -0.02], [WINDOW.b - 0.04, 1.34, -0.02], 0.012)
  for (let i = 0; i < 16; i += 1) w.ball(m.brass, WINDOW.a + 0.14 + i * 0.235, 1.34, -0.02, 0.019)
  w.bake({ storey: 0, wall: OUT.front })
  const lace = new MeshStandardMaterial({ color: 0xd9c79c, roughness: 0.95, side: DoubleSide })
  const nets = new Piece('bar.window.curtain', window)
  nets.cloth(lace, 90, 6, (u, v) => [WINDOW.a + 0.05 + (WINDOW.b - WINDOW.a - 0.1) * u, WINDOW.y0 + 0.02 + 0.49 * v, -0.02 + Math.sin(u * Math.PI * 38) * 0.018 * (1.15 - v * 0.5)], [3, 0.5])
  nets.bake({ storey: 0, wall: OUT.front })
  const pane = new Mesh(new PlaneGeometry(WINDOW.b - WINDOW.a, WINDOW.y1 - WINDOW.y0), m.glass)
  pane.position.set((WINDOW.a + WINDOW.b) / 2, (WINDOW.y0 + WINDOW.y1) / 2, -0.11)
  window.add(tagStorey(pane, 0, 'wall', OUT.front))
  const plants = new Piece('bar.window.plants', window)
  const clay = mat(0x9a5532, 0.8)
  const leaf = mat(0x466b38, 0.7)
  leaf.side = DoubleSide
  for (const [x, s] of [[-4.4, 1], [-1.3, 0.85]] as const) {
    plants.turned(clay, x, WINDOW.y0, 0.09, [[0, 0], [0.055 * s, 0], [0.075 * s, 0.11 * s], [0.082 * s, 0.112 * s], [0.082 * s, 0.135 * s], [0.07 * s, 0.135 * s], [0, 0.115 * s]], 20)
    for (let i = 0; i < 16; i += 1) {
      const a = i * 2.4
      const reach = (0.12 + (i % 4) * 0.03) * s
      plants.cloth(leaf, 2, 6, (u, v) => {
        const across = (u - 0.5) * 0.05 * Math.sin(Math.PI * Math.min(1, v + 0.08))
        const r = reach * v
        return [x + Math.cos(a) * r - Math.sin(a) * across, WINDOW.y0 + 0.12 * s + (0.24 - (i % 3) * 0.05) * s * Math.sin(v * 2), 0.09 + Math.sin(a) * r * 0.6 + Math.cos(a) * across]
      }, [1, 1])
    }
  }
  plants.bake({ storey: 0, wall: OUT.front })
  // Neon, hung in the glass to be read from the street.
  const neon = neonSignTexture()
  const sign = new Mesh(new PlaneGeometry(1.7, 0.425), new MeshBasicMaterial({ map: neon, transparent: true, depthWrite: false, toneMapped: false }))
  sign.position.set(-2.85, 2.24, -0.17)
  sign.rotation.y = Math.PI
  window.add(tagStorey(sign, 0, 'wall', OUT.front))

  const door = new Group()
  door.name = 'bar.door'
  door.position.set(DOOR.a + 0.02, 0, -0.03)
  const leafPiece = new Piece('bar.door.leaf', door)
  panelDoor(leafPiece, green, m.brass, DOOR.b - DOOR.a - 0.04, DOOR.y1, m.glass)
  leafPiece.box(m.brass, 0.14, 1.02, 0.03, 0.2, -0.027, 0.027, 0.004, 1)
  leafPiece.bake({ storey: 0, wall: OUT.front })
  group.add(door)
  const frame = new Piece('bar.door.frame', group)
  for (const [a, b] of [[DOOR.a - 0.1, DOOR.a], [DOOR.b, DOOR.b + 0.1]] as const) frame.box(dado, a, b, 0, DOOR.y1 + 0.1, -0.02, 0.05, 0.012, 2)
  frame.box(dado, DOOR.a - 0.13, DOOR.b + 0.13, DOOR.y1, DOOR.y1 + 0.13, -0.02, 0.06, 0.012, 2)
  frame.bake({ storey: 0, wall: OUT.front })

  // === The bar ===
  const counter = barCounter(group, m, dado, top, chrome, spirit)
  const till = cashRegister(group, m, chrome)
  const shelves = backBar(group, m, dado, top, spirit, glow)
  const { x0, x1, z0, z1, y } = COUNTER
  own.push(aabb(x0 - 0.06, x1, 0, y, z0 - 0.08, z1 + 0.05), aabb(x0 - 0.06, x0 + 0.5, 0, y, z1, Z1), aabb(x0, x1, 0, 1, Z1 - 0.55, Z1))
  // Nobody goes behind the bar.
  own.push(aabb(x0, x1, 0, 0.9, z1, Z1 - 0.5))

  const stools = new Piece('bar.stools', group)
  for (const x of [-0.7, 0.3, 2.2, 3.2]) {
    barStool(stools, vinyl, chrome, x, 4.22)
    own.push(aabb(x - 0.19, x + 0.19, 0, 0.8, 4.03, 4.41))
  }
  stools.bake()

  // Pendants over the counter and the pool table.
  for (const x of [-0.5, 1.3, 3.1]) enamelPendant(group, m, glow, x, 5.05, 1.12)
  enamelPendant(group, m, glow, -3.55, 3.95, 1.25)
  enamelPendant(group, m, glow, -3.55, 4.95, 1.25)

  // === The rest of the room ===
  const booth = cornerBooth(group, m, vinyl, top, dado)
  own.push(aabb(-5.4, -4.78, 0, 1.15, 0, 2.5), aabb(-4.78, -2.6, 0, 1.15, 0, 0.6), aabb(-4.35, -2.95, 0, 0.78, 0.95, 1.75))
  const pool = poolTable(group, m)
  own.push(aabb(-4.24, -2.86, 0, 0.86, 3.35, 5.6))

  const seats = new Piece('bar.tables', group)
  for (const [x, z] of [[0.35, 1.75], [-0.85, 2.95]] as const) {
    pubTable(seats, m, top, x, z)
    own.push(aabb(x - 0.36, x + 0.36, 0, 0.76, z - 0.36, z + 0.36))
    for (const a of [0.6, 2.5, 4.4]) {
      const [sx, sz] = [x + Math.cos(a) * 0.72, z + Math.sin(a) * 0.72]
      lowStool(seats, vinyl, dado, sx, sz)
      own.push(aabb(sx - 0.17, sx + 0.17, 0, 0.48, sz - 0.17, sz + 0.17))
    }
  }
  seats.bake()

  const jukebox = jukeboxPiece(group, dado, chrome)
  own.push(aabb(4.78, 5.4, 0, 1.6, 2.15, 3.05))

  // Runner down the counter, and one from the door.
  const pile = surface('carpet-brown', 0.9, { roughness: 1, relief: 2.5, color: 0xb0483f })
  const runner = new Piece('bar.runner', group)
  runner.box(pile, 2.5, 3.8, 0.001, 0.012, 0.15, 3.5, 0.004)
  runner.box(pile, -1.6, 4.9, 0.001, 0.012, 3.65, 4.62, 0.004)
  runner.bake({ castShadow: false })

  // Photographs on the back wall by the pool table.
  const photos = new Group()
  photos.name = 'bar.photos'
  group.add(photos)
  const frames = new Piece('bar.photos.frames', photos)
  const shots = [[-4.55, 1.9, 0.62, 0.78, '1974'], [-3.6, 1.98, 0.5, 0.62, '1984'], [-2.75, 1.88, 0.62, 0.78, '1989']] as const
  for (const [x, py, pw, ph] of shots) {
    const [a, b, c, d] = [x - pw / 2 - 0.04, x + pw / 2 + 0.04, py - ph / 2 - 0.04, py + ph / 2 + 0.04]
    const f = Z1 - 0.012
    frames.box(dado, a, b, c, c + 0.05, f - 0.03, f, 0.008, 2)
    frames.box(dado, a, b, d - 0.05, d, f - 0.03, f, 0.008, 2)
    frames.box(dado, a, a + 0.05, c, d, f - 0.03, f, 0.008, 2)
    frames.box(dado, b - 0.05, b, c, d, f - 0.03, f, 0.008, 2)
  }
  frames.bake({ castShadow: false, storey: 0, wall: OUT.back })
  for (const [x, py, pw, ph, year] of shots) lit(photos, teamPhotoTexture(year), pw, ph, [x, py, Z1 - 0.018], 'back')

  // Dartboard on the left wall, on a cork surround, with a scoreboard.
  const dartboard = new Group()
  dartboard.name = 'bar.dartboard'
  group.add(dartboard)
  const d = new Piece('bar.dartboard.board', dartboard)
  const wallX = X0 + 0.012
  d.box(mat(0x7e5f3f, 1), wallX, wallX + 0.03, 1.2, 2.24, 5.7, 6.74, 0.006, 1)
  d.rod(mat(0x141312, 0.8), [wallX + 0.03, 1.73, 6.22], [wallX + 0.07, 1.73, 6.22], 0.27)
  d.box(mat(BAR.chalkboard, 0.95), wallX, wallX + 0.02, 1.4, 2.05, 5.05, 5.5, 0.005, 1)
  for (let i = 0; i < 9; i += 1) d.box(mat(BAR.chalk, 1), wallX + 0.021, wallX + 0.022, 1.5 + (i % 5) * 0.1, 1.55 + (i % 5) * 0.1, 5.12 + (i > 4 ? 0.2 : 0), 5.12 + (i > 4 ? 0.2 : 0) + 0.07 + (i % 3) * 0.02, 0, 1)
  const flight = mat(0xb03028, 0.6)
  for (const [dy, dz] of [[0.02, 0.05], [-0.06, -0.03], [0.11, 0.02]] as const) {
    d.rod(m.brass, [wallX + 0.07, 1.73 + dy, 6.22 + dz], [wallX + 0.14, 1.735 + dy, 6.22 + dz], 0.004)
    d.box(flight, wallX + 0.14, wallX + 0.18, 1.72 + dy, 1.755 + dy, 6.218 + dz, 6.222 + dz, 0, 1)
  }
  d.bake({ castShadow: false, storey: 0, wall: OUT.left })
  const face = lit(dartboard, dartboardTexture(), 0.5, 0.5, [wallX + 0.072, 1.73, 6.22], 'left')
  face.material.alphaTest = 0
  tagStorey(face, 0, 'wall', OUT.left)

  // A door to the toilets, cigarette machine, and a mirror with a brewery's name.
  const back = new Piece('bar.rightwall', group)
  const rx = X1 - 0.012
  back.box(dado, rx - 0.05, rx, 0, 2.2, 3.42, 3.52, 0.01, 2)
  back.box(dado, rx - 0.05, rx, 0, 2.2, 4.32, 4.42, 0.01, 2)
  back.box(dado, rx - 0.055, rx, 2.1, 2.22, 3.4, 4.44, 0.01, 2)
  back.box(green, rx - 0.03, rx, 0.01, 2.1, 3.52, 4.32, 0.004, 1)
  for (const [a, b] of [[0.2, 0.95], [1.12, 1.95]] as const) back.box(green, rx - 0.042, rx - 0.02, a, b, 3.64, 4.2, 0.012, 2)
  back.ball(m.brass, rx - 0.075, 1.02, 3.6, 0.028)
  back.bake({ castShadow: false, storey: 0, wall: OUT.right })
  lit(group, plate('TOILETS'), 0.34, 0.085, [rx - 0.045, 1.72, 3.92], 'right')

  const machine = new Piece('bar.cigarettes', group)
  const mustard = mat(0x9a3a22, 0.4)
  machine.box(mustard, 4.94, 5.38, 0.1, 1.62, 0.55, 1.35, 0.03, 4)
  machine.box(chrome, 4.925, 4.95, 0.95, 1.5, 0.63, 1.27, 0.01, 2)
  machine.box(m.black, 4.97, 5.36, 0, 0.1, 0.58, 1.32, 0.01, 1)
  machine.box(m.black, 4.925, 4.95, 0.2, 0.36, 0.68, 1.22, 0.015, 2)
  const packs = [0xc9c4b4, 0xa8322a, 0x2c4f7a, 0xb99a4a, 0x3c6a4a]
  for (let r = 0; r < 2; r += 1) for (let i = 0; i < 5; i += 1) machine.box(mat(packs[(i + r * 2) % 5]!, 0.5), 4.915, 4.93, 1.02 + r * 0.24, 1.18 + r * 0.24, 0.67 + i * 0.12, 0.745 + i * 0.12, 0.003, 1)
  for (let i = 0; i < 5; i += 1) machine.rod(chrome, [4.94, 0.86, 0.71 + i * 0.12], [4.9, 0.86, 0.71 + i * 0.12], 0.015)
  machine.bake()
  own.push(aabb(4.92, 5.4, 0, 1.62, 0.52, 1.38))

  group.position.copy(BAR_AT)
  parent.add(group)
  for (const box of own) solids.push(box.translate(BAR_AT))
  for (const region of treads) floors.push({ box: region.box.translate(BAR_AT), surface: region.surface })
  const doorSolid = aabb(DOOR.a, DOOR.b, 0, DOOR.y1, -0.2, 0).translate(BAR_AT)
  const shut = doorSolid.clone()
  solids.push(doorSolid)
  const setOpen = (open: boolean): void => {
    door.rotation.y = open ? -1.95 : 0
    if (open) doorSolid.makeEmpty()
    else doorSolid.copy(shut)
  }
  setOpen(false)

  return {
    group,
    props: { counter, shelves, till, window, booth, jukebox: jukebox.group, photos, dartboard, door, pool },
    setOpen,
    update(elapsed) {
      const hum = 0.92 + 0.08 * Math.sin(elapsed * 9) * Math.sin(elapsed * 2.3)
      ;(sign.material as MeshBasicMaterial).color.setScalar(hum)
      jukebox.face.color.setScalar(0.92 + 0.12 * Math.sin(elapsed * 1.7))
    },
  }
}

/** A printed or painted picture that takes the room's light. */
function lit(parent: Object3D, map: ReturnType<typeof canvasTexture>, width: number, height: number, at: readonly [number, number, number], side: 'front' | 'back' | 'left' | 'right'): Mesh<PlaneGeometry, MeshStandardMaterial> {
  const mesh = new Mesh(new PlaneGeometry(width, height), new MeshStandardMaterial({ map, roughness: 0.55 }))
  mesh.position.set(...at)
  mesh.rotation.y = { front: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 }[side]
  mesh.receiveShadow = true
  parent.add(mesh)
  return tagStorey(mesh, 0, 'wall', OUT[side])
}

function plate(text: string): ReturnType<typeof canvasTexture> {
  return canvasTexture(256, 64, (c) => {
    c.fillStyle = '#b89550'
    c.fillRect(0, 0, 256, 64)
    c.strokeStyle = '#5d4520'
    c.lineWidth = 4
    c.strokeRect(5, 5, 246, 54)
    c.fillStyle = '#2b1d0c'
    c.font = '700 34px Georgia, serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, 128, 35)
  })
}

/** Tiled base, fascia, awning and the storey above. */
function facade(group: Group, m: LodgeMaterials, tiles: MeshStandardMaterial, green: MeshStandardMaterial, glow: MeshStandardMaterial): void {
  const F = -T
  const low = new Piece('facade.bar.base', group)
  const trim = mat(0xe2d6ba, 0.85)
  for (const [a, b, y1] of [[X0 - T, WINDOW.a, 2.72], [WINDOW.a, WINDOW.b, WINDOW.y0 - 0.06], [WINDOW.b, DOOR.a - 0.02, 2.72], [DOOR.b + 0.02, X1 + T, 2.72]] as const) {
    low.box(tiles, a, b, -0.17, y1, F - 0.035, F, 0, 1)
    low.box(green, a, b, 1.02, 1.09, F - 0.05, F, 0.01, 2)
    low.box(mat(0x20211f, 0.5), a, b, -0.17, -0.02, F - 0.055, F, 0.01, 2)
  }
  low.box(trim, WINDOW.a - 0.06, WINDOW.b + 0.06, WINDOW.y0 - 0.1, WINDOW.y0, F - 0.13, F, 0.02, 3)
  for (const x of [WINDOW.a - 0.1, WINDOW.b, DOOR.a - 0.12, DOOR.b + 0.02]) low.box(green, x, x + 0.1, x < 0 ? WINDOW.y0 : 0, 2.6, F - 0.07, F, 0.012, 2)
  low.box(green, WINDOW.a - 0.12, WINDOW.b + 0.12, WINDOW.y1, WINDOW.y1 + 0.1, F - 0.08, F, 0.012, 2)
  low.box(green, DOOR.a - 0.14, DOOR.b + 0.14, DOOR.y1, DOOR.y1 + 0.4, F - 0.08, F, 0.012, 2)
  // Brass lamps either side of the door.
  for (const x of [DOOR.a - 0.34, DOOR.b + 0.34]) {
    low.tube(m.brass, [[x, 1.95, F - 0.03], [x, 2.06, F - 0.14], [x, 1.98, F - 0.2]], 0.012, 14)
    low.ball(glow, x, 1.9, F - 0.2, 0.085)
  }
  low.bake({ storey: 0, wall: OUT.front })

  const over = new Piece('facade.bar.awning', group)
  over.box(green, X0 - T, X1 + T, 2.74, 3.3, F - 0.09, F, 0.014, 2)
  over.moulding(trim, [X0 - T, F - 0.09], [X1 + T, F - 0.09], 3.3, [0, -1], [[0, 0], [0.05, 0.02], [0.1, 0.08], [0.12, 0.13], [0, 0.13]])
  over.bake({ storey: 0, wall: OUT.front })
  const fascia = canvasTexture(2048, 128, (c) => {
    c.fillStyle = '#17392b'
    c.fillRect(0, 0, 2048, 128)
    c.fillStyle = '#d9b566'
    c.font = '700 92px Georgia, serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.letterSpacing = '26px'
    c.fillText("MAHONEY'S BAR", 1024, 68)
    c.font = '700 34px Georgia, serif'
    c.letterSpacing = '10px'
    c.fillText('WINES', 260, 68)
    c.fillText('SPIRITS', 1788, 68)
  })
  const name = lit(group, fascia, 8.6, 0.5, [0, 3.02, F - 0.096], 'back')
  tagStorey(name, 0, 'wall', OUT.front)
  const canvasMat = painted(128, [0.5, 1], (c, s) => {
    c.fillStyle = '#6d2424'
    c.fillRect(0, 0, s, s)
    c.fillStyle = '#d8c9a2'
    c.fillRect(0, 0, s / 2, s)
  }, { roughness: 0.95 })
  canvasMat.side = DoubleSide
  const blind = new Piece('facade.bar.blind', group)
  blind.cloth(canvasMat, 60, 8, (u, v) => {
    const x = WINDOW.a - 0.2 + (WINDOW.b - WINDOW.a + 0.4) * u
    if (v < 0.18) return [x, 2.42 - Math.abs(Math.sin(u * Math.PI * 9)) * 0.05 + (v / 0.18) * 0.12, F - 0.78]
    const t = (v - 0.18) / 0.82
    return [x, 2.54 + 0.2 * t, F - 0.78 + 0.68 * t]
  }, [4.2, 1])
  blind.bake({ storey: 0 })

  // Upstairs: rendered, three sashes, a parapet with the year on it.
  const up = new Piece('facade.bar.upper', group)
  const wallMat = mat(0xcdb990, 0.94)
  const [y0, y1] = [H + 0.13, 7.6]
  up.box(wallMat, X0 - T, X1 + T, y0, y1, F, Z1 + T, 0, 1)
  up.box(trim, X0 - T, X1 + T, y0 + 0.16, y0 + 0.28, F - 0.1, F, 0.02, 2)
  up.moulding(trim, [X0 - T, F], [X1 + T, F], y1 - 0.62, [0, -1], [[0, 0], [0.05, 0], [0.08, 0.06], [0.2, 0.1], [0.26, 0.2], [0.3, 0.22], [0.3, 0.3], [0, 0.3]])
  for (let x = X0; x < X1; x += 0.42) up.box(trim, x, x + 0.16, y1 - 0.74, y1 - 0.52, F - 0.16, F, 0.02, 2)
  up.box(trim, X0 - T, X1 + T, y1, y1 + 0.14, F - 0.1, F + 0.3, 0.02, 2)
  up.box(wallMat, -1.3, 1.3, y1 + 0.1, y1 + 0.85, F - 0.06, F + 0.26, 0.02, 2)
  up.box(trim, -1.45, 1.45, y1 + 0.85, y1 + 1.0, F - 0.14, F + 0.3, 0.03, 3)
  for (const x of [X0 - T + 0.2, -1.3, 1.3, X1 + T - 0.2]) {
    up.box(trim, x - 0.17, x + 0.17, y1 + 0.1, y1 + 0.6, F - 0.1, F + 0.26, 0.02, 2)
    up.turned(trim, x, y1 + (Math.abs(x) < 2 ? 1.0 : 0.6), F + 0.08, [[0, 0], [0.12, 0], [0.08, 0.06], [0.17, 0.2], [0.13, 0.34], [0.04, 0.42], [0, 0.44]], 18)
  }
  const dark = mat(0x23292b, 0.14, 0.3)
  const nets = mat(0xcabd9e, 0.95)
  for (const x of [-3.4, 0, 3.4]) {
    const [a, b, c, d] = [x - 0.55, x + 0.55, y0 + 0.72, y0 + 2.62]
    up.box(dark, a, b, c, d, F - 0.01, F + 0.02, 0, 1)
    for (const s of [-1, 1]) up.box(nets, x + s * 0.36 - 0.14, x + s * 0.36 + 0.14, c + 0.03, d - 0.03, F - 0.014, F - 0.01, 0, 1)
    up.box(green, a, b, (c + d) / 2 - 0.03, (c + d) / 2 + 0.03, F - 0.05, F, 0.01, 2)
    for (const s of [a - 0.05, b - 0.05]) up.box(green, s, s + 0.1, c, d, F - 0.06, F, 0.01, 2)
    up.box(trim, a - 0.2, a - 0.05, c - 0.04, d + 0.05, F - 0.1, F, 0.02, 2)
    up.box(trim, b + 0.05, b + 0.2, c - 0.04, d + 0.05, F - 0.1, F, 0.02, 2)
    up.box(trim, a - 0.26, b + 0.26, c - 0.16, c - 0.04, F - 0.2, F, 0.025, 3)
    up.box(trim, a - 0.26, b + 0.26, d + 0.05, d + 0.2, F - 0.16, F, 0.02, 2)
    up.tube(trim, [[a - 0.2, d + 0.2, F - 0.08], [x - 0.3, d + 0.42, F - 0.08], [x, d + 0.48, F - 0.08], [x + 0.3, d + 0.42, F - 0.08], [b + 0.2, d + 0.2, F - 0.08]], 0.05, 20)
  }
  up.bake({ storey: 1 })
  const year = lit(group, canvasTexture(256, 64, (c) => {
    c.fillStyle = '#cdb990'
    c.fillRect(0, 0, 256, 64)
    c.fillStyle = '#7d6a48'
    c.font = '700 44px Georgia, serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('1888', 128, 34)
  }), 1.5, 0.375, [0, y1 + 0.47, F - 0.066], 'back')
  year.userData = { kind: 'prop', storey: 1 }

  // Hanging sign over the footpath.
  const hang = new Piece('facade.bar.sign', group)
  const x = 1.7
  hang.rod(m.black, [x, 4.35, F], [x, 4.35, F - 1.1], 0.02)
  hang.tube(m.black, [[x, 3.8, F], [x, 4.0, F - 0.5], [x, 4.33, F - 0.9]], 0.012, 14)
  hang.box(green, x - 0.03, x + 0.03, 3.62, 4.25, F - 1.02, F - 0.24, 0.015, 2)
  hang.bake({ storey: 0 })
  const board = canvasTexture(256, 208, (c) => {
    c.fillStyle = '#17392b'
    c.fillRect(0, 0, 256, 208)
    c.strokeStyle = '#d9b566'
    c.lineWidth = 6
    c.strokeRect(12, 12, 232, 184)
    c.fillStyle = '#d9b566'
    c.textAlign = 'center'
    c.font = 'italic 700 46px Georgia, serif'
    c.fillText("Mahoney's", 128, 100)
    c.font = '700 30px Georgia, serif'
    c.fillText('B A R', 128, 152)
  })
  for (const side of [-1, 1]) {
    const mesh = new Mesh(new PlaneGeometry(0.74, 0.59), new MeshStandardMaterial({ map: board, roughness: 0.6 }))
    mesh.position.set(x + side * 0.032, 3.935, F - 0.63)
    mesh.rotation.y = (side * Math.PI) / 2
    group.add(tagStorey(mesh, 0))
  }
  // Roof, so the sun cannot get in over the ceiling.
  ceiling(group, mat(EXTERIOR.renderStain, 0.95), X0 - T, X1 + T, H + 0.1, H + 0.12, F, Z1 + T, 0)
}

function barCounter(parent: Object3D, m: LodgeMaterials, dado: MeshStandardMaterial, top: MeshStandardMaterial, chrome: MeshStandardMaterial, spirit: (c: number, o?: number) => MeshStandardMaterial): Group {
  const p = new Piece('bar.counter', parent)
  const { x0, x1, z0, z1, y } = COUNTER
  p.box(dado, x0 + 0.02, x1, 0.08, y - 0.06, z0 + 0.06, z1 - 0.03, 0.006, 1)
  p.box(dado, x0 + 0.02, x0 + 0.42, 0.08, y - 0.06, z1 - 0.05, Z1, 0.006, 1)
  p.box(m.black, x0 + 0.06, x1, 0, 0.09, z0 + 0.12, z1 - 0.05, 0.004, 1)
  const bays = 9
  for (let i = 0; i <= bays; i += 1) {
    const x = x0 + ((x1 - x0) * i) / bays
    p.box(dado, Math.max(x0, x - 0.055), Math.min(x1, x + 0.055), 0.04, y - 0.06, z0 + 0.015, z0 + 0.09, 0.01, 2)
    if (i === bays) break
    const [a, b] = [x + 0.055, x + (x1 - x0) / bays - 0.055]
    p.box(dado, a, b, 0.86, y - 0.06, z0 + 0.035, z0 + 0.08, 0.006, 1)
    p.box(dado, a, b, 0.06, 0.24, z0 + 0.035, z0 + 0.08, 0.006, 1)
    p.box(dado, a + 0.05, b - 0.05, 0.3, 0.8, z0 + 0.04, z0 + 0.08, 0.018, 3)
    p.turned(dado, x, y - 0.24, z0 - 0.01, [[0, 0], [0.02, 0.01], [0.035, 0.06], [0.05, 0.14], [0.06, 0.18], [0, 0.18]], 14)
  }
  p.box(top, x0 - 0.06, x1, y - 0.055, y, z0 - 0.09, z1 + 0.05, 0.022, 4)
  p.box(top, x0 - 0.06, x0 + 0.5, y - 0.055, y, z1, Z1 - 0.01, 0.022, 4)
  // Towel runner, foot rail.
  const towel = mat(0x7d2a2a, 1)
  for (const [a, b] of [[-0.6, 0.35], [1.5, 2.45]] as const) p.box(towel, a, b, y, y + 0.008, z0 - 0.02, z0 + 0.2, 0.004, 1)
  p.rod(m.brass, [x0 + 0.1, 0.17, z0 - 0.14], [x1 - 0.02, 0.17, z0 - 0.14], 0.024)
  for (let x = x0 + 0.3; x < x1; x += 1.3) p.tube(m.brass, [[x, 0.17, z0 - 0.14], [x, 0.1, z0 - 0.05], [x, 0.09, z0 + 0.06]], 0.014, 10)
  // The beer font: a chrome bridge with four taps and a drip tray.
  const fx = 1.02
  p.box(chrome, fx - 0.42, fx + 0.42, y, y + 0.018, z0 + 0.16, z0 + 0.4, 0.006, 2)
  for (const s of [-0.3, 0.3]) p.turned(chrome, fx + s, y + 0.01, z0 + 0.36, [[0, 0], [0.055, 0], [0.05, 0.02], [0.032, 0.05], [0.032, 0.36], [0, 0.36]], 20)
  p.rod(chrome, [fx - 0.44, y + 0.38, z0 + 0.36], [fx + 0.44, y + 0.38, z0 + 0.36], 0.045)
  const badge = [0xa9322a, 0x2f5a3a, 0xc09a3e, 0x2c4a78]
  for (let i = 0; i < 4; i += 1) {
    const x = fx - 0.3 + i * 0.2
    p.tube(chrome, [[x, y + 0.38, z0 + 0.32], [x, y + 0.37, z0 + 0.25], [x, y + 0.29, z0 + 0.24]], 0.012, 12)
    p.rod(m.black, [x, y + 0.41, z0 + 0.34], [x, y + 0.55, z0 + 0.32], 0.012, 0.02)
    p.rod(mat(badge[i]!, 0.35), [x, y + 0.49, z0 + 0.305], [x, y + 0.49, z0 + 0.296], 0.042)
  }
  // Glasses upside down on a mat, ashtrays, peanuts, beer mats.
  const glass = spirit(0xdfeae6, 0.35)
  for (let i = 0; i < 10; i += 1) {
    const x = 1.72 + (i % 5) * 0.095
    p.turned(glass, x, y, z0 + 0.44 + Math.floor(i / 5) * 0.1, [[0.034, 0], [0.028, 0.12], [0, 0.12]], 16)
  }
  p.turned(glass, -0.15, y, z0 + 0.1, [[0, 0.004], [0.027, 0.004], [0.036, 0.14]], 18)
  p.turned(mat(0xc4862a, 0.15), -0.15, y, z0 + 0.1, [[0, 0.01], [0.025, 0.01], [0.031, 0.09], [0, 0.09]], 18)
  p.turned(mat(0xefe5cc, 0.9), -0.15, y, z0 + 0.1, [[0, 0.09], [0.031, 0.09], [0.033, 0.108], [0, 0.112]], 18)
  for (const x of [-1.2, 0.35, 2.75, 4.5]) p.box(m.paper, x, x + 0.095, y, y + 0.003, z0 + 0.03, z0 + 0.125, 0.001, 1)
  for (const x of [-1.0, 2.55]) p.turned(m.black, x, y, z0 + 0.22, [[0, 0.004], [0.07, 0.004], [0.075, 0.03], [0.065, 0.03], [0.055, 0.012], [0, 0.01]], 22)
  return p.bake()
}

/** An old brass-and-cream mechanical till. */
function cashRegister(parent: Object3D, m: LodgeMaterials, chrome: MeshStandardMaterial): Group {
  const p = new Piece('bar.till', parent)
  const [x, y, z] = [3.75, COUNTER.y, 5.08]
  const body = mat(0x6e6658, 0.38, 0.3)
  p.box(m.timberWarm, x - 0.26, x + 0.26, y, y + 0.12, z - 0.22, z + 0.22, 0.012, 3)
  p.box(body, x - 0.24, x + 0.24, y + 0.12, y + 0.3, z - 0.2, z + 0.18, 0.03, 4)
  p.box(body, x - 0.2, x + 0.2, y + 0.28, y + 0.52, z - 0.14, z + 0.06, 0.03, 4)
  p.box(m.black, x - 0.17, x + 0.17, y + 0.39, y + 0.48, z - 0.148, z - 0.13, 0.004, 1)
  p.box(m.black, x - 0.17, x + 0.17, y + 0.39, y + 0.48, z + 0.05, z + 0.068, 0.004, 1)
  for (let i = 0; i < 4; i += 1) p.box(m.paper, x - 0.14 + i * 0.075, x - 0.09 + i * 0.075, y + 0.4, y + 0.47, z - 0.152, z - 0.146, 0.001, 1)
  // Keys on the barman's side, banked up.
  for (let r = 0; r < 4; r += 1) for (let c = 0; c < 6; c += 1) p.turned(c === 5 ? mat(0xa8322a, 0.4) : m.cream, x - 0.17 + c * 0.066, y + 0.3 - r * 0.035, z + 0.09 + r * 0.03, [[0, 0], [0.015, 0], [0.015, 0.03], [0, 0.034]], 10)
  p.box(chrome, x - 0.05, x + 0.05, y + 0.05, y + 0.075, z + 0.22, z + 0.235, 0.006, 1)
  p.rod(chrome, [x + 0.24, y + 0.2, z + 0.02], [x + 0.33, y + 0.3, z + 0.06], 0.012)
  p.ball(m.black, x + 0.335, y + 0.31, z + 0.06, 0.025)
  return p.bake()
}

function backBar(parent: Object3D, m: LodgeMaterials, dado: MeshStandardMaterial, top: MeshStandardMaterial, spirit: (c: number, o?: number) => MeshStandardMaterial, glow: MeshStandardMaterial): Group {
  const group = new Group()
  group.name = 'bar.shelves'
  parent.add(group)
  const p = new Piece('bar.shelves.case', group)
  const [a, b, f] = [-1.1, 4.7, Z1 - 0.012]
  p.box(dado, a - 0.05, b + 0.05, 0.06, 0.95, f - 0.5, f, 0.008, 1)
  p.box(top, a - 0.1, b + 0.1, 0.95, 1.0, f - 0.55, f, 0.016, 3)
  const doors = 6
  for (let i = 0; i < doors; i += 1) {
    const x0 = a + ((b - a) * i) / doors + 0.03
    const x1 = a + ((b - a) * (i + 1)) / doors - 0.03
    p.box(dado, x0, x1, 0.12, 0.88, f - 0.525, f - 0.49, 0.01, 2)
    p.box(dado, x0 + 0.08, x1 - 0.08, 0.2, 0.8, f - 0.54, f - 0.5, 0.014, 2)
    p.ball(m.brass, i % 2 === 0 ? x1 - 0.04 : x0 + 0.04, 0.55, f - 0.54, 0.018)
  }
  // Mirror-backed arches between turned columns.
  const bays = [a, a + (b - a) / 3, a + ((b - a) * 2) / 3, b]
  for (const x of bays) {
    p.box(dado, x - 0.07, x + 0.07, 1.0, 1.12, f - 0.24, f, 0.01, 2)
    p.turned(dado, x, 1.12, f - 0.13, [[0, 0], [0.06, 0], [0.065, 0.03], [0.04, 0.06], [0.045, 0.3], [0.034, 0.9], [0.05, 1.18], [0.065, 1.22], [0.065, 1.28], [0, 1.28]], 18)
  }
  p.box(dado, a - 0.12, b + 0.12, 2.4, 2.58, f - 0.24, f, 0.012, 2)
  p.moulding(dado, [a - 0.12, f - 0.24], [b + 0.12, f - 0.24], 2.58, [0, -1], [[-0.24, 0], [0.02, 0], [0.05, 0.05], [0.1, 0.08], [0.1, 0.13], [-0.24, 0.13]])
  for (const y of [1.42, 1.92]) p.box(top, a, b, y, y + 0.028, f - 0.2, f, 0.008, 2)
  // Strip lights tucked under the shelves.
  for (const y of [1.408, 1.908, 2.388]) p.box(glow, a + 0.12, b - 0.12, y, y + 0.012, f - 0.06, f - 0.03, 0.002, 1)
  p.bake({ castShadow: false, storey: 0, wall: OUT.back })
  picture(group, mirrorTexture(), b - a, 1.4, [(a + b) / 2, 1.7, f - 0.006], 'back', { glow: 0.55 })

  // Bottles: thirteen shapes and colours between them.
  const bottles = new Piece('bar.bottles', group)
  const colours = [spirit(0x3c6e44), spirit(0x9a5a1e), spirit(0xcfdcd2, 0.45), spirit(0x7a2420), spirit(0x2c4a78), spirit(0xc08a34)]
  const labels = [mat(0xe8ddc0, 0.8), mat(0xa8322a, 0.7), mat(0x1f2a3c, 0.7), mat(0xc4a04c, 0.5)]
  const shapes: Point[][] = [
    [[0, 0], [0.037, 0], [0.038, 0.02], [0.038, 0.17], [0.03, 0.2], [0.013, 0.235], [0.013, 0.3], [0.016, 0.3], [0.016, 0.315], [0, 0.315]],
    [[0, 0], [0.043, 0], [0.043, 0.14], [0.036, 0.17], [0.014, 0.19], [0.014, 0.26], [0.018, 0.262], [0.018, 0.28], [0, 0.28]],
    [[0, 0], [0.032, 0], [0.034, 0.12], [0.028, 0.18], [0.012, 0.25], [0.011, 0.33], [0.014, 0.33], [0.014, 0.345], [0, 0.345]],
  ]
  let n = 0
  for (const y of [1.0, 1.448, 1.948]) {
    for (let x = a + 0.16; x < b - 0.12; x += 0.112) {
      n += 1
      if (bays.some((bay) => Math.abs(bay - x) < 0.09) || (n * 7) % 11 === 0) continue
      const profile = shapes[(n * 5) % 3]!
      const z = f - (y < 1.2 ? 0.2 : 0.11)
      bottles.turned(colours[(n * 7 + Math.floor(n / 5)) % 6]!, x, y, z, profile, 14)
      const r = profile[1]![0] + 0.002
      bottles.turned(labels[(n * 3) % 4]!, x, y, z, [[r, 0.05], [r, 0.125]], 14)
    }
  }
  bottles.bake({ castShadow: false, storey: 0, wall: OUT.back })
  const sign = neonSignTexture()
  picture(group, sign, 1.9, 0.475, [(a + b) / 2, 2.98, f - 0.05], 'back', { transparent: true })
  return group
}

function barStool(p: Piece, vinyl: MeshStandardMaterial, chrome: MeshStandardMaterial, x: number, z: number): void {
  p.turned(chrome, x, 0, z, [[0, 0], [0.2, 0], [0.205, 0.012], [0.16, 0.03], [0.05, 0.05], [0.032, 0.08], [0.032, 0.68], [0.06, 0.7], [0, 0.7]], 26)
  p.turned(vinyl, x, 0.69, z, [[0, 0], [0.16, 0], [0.18, 0.02], [0.185, 0.05], [0.165, 0.08], [0.09, 0.095], [0, 0.092]], 28)
  p.turned(chrome, x, 0.7, z, [[0.183, 0], [0.19, 0.01], [0.19, 0.03], [0.183, 0.036]], 28)
  const ring: [number, number, number][] = []
  for (let i = 0; i < 16; i += 1) ring.push([x + Math.cos((i / 16) * Math.PI * 2) * 0.17, 0.27, z + Math.sin((i / 16) * Math.PI * 2) * 0.17])
  p.tube(chrome, ring, 0.011, 40, true)
  for (const a of [0, 2.09, 4.19]) p.rod(chrome, [x, 0.27, z], [x + Math.cos(a) * 0.17, 0.27, z + Math.sin(a) * 0.17], 0.008)
}

function lowStool(p: Piece, vinyl: MeshStandardMaterial, timber: MeshStandardMaterial, x: number, z: number): void {
  p.turned(vinyl, x, 0.4, z, [[0, 0], [0.15, 0], [0.165, 0.02], [0.165, 0.045], [0.14, 0.07], [0, 0.078]], 24)
  p.turned(timber, x, 0.36, z, [[0, 0], [0.15, 0], [0.155, 0.04], [0, 0.04]], 24)
  for (const a of [0.78, 2.36, 3.93, 5.5]) p.rod(timber, [x + Math.cos(a) * 0.1, 0.37, z + Math.sin(a) * 0.1], [x + Math.cos(a) * 0.16, 0, z + Math.sin(a) * 0.16], 0.018, 0.014)
}

function pubTable(p: Piece, m: LodgeMaterials, top: MeshStandardMaterial, x: number, z: number): void {
  p.turned(top, x, 0.7, z, [[0, 0], [0.37, 0], [0.385, 0.012], [0.385, 0.028], [0.37, 0.04], [0, 0.04]], 40)
  p.turned(m.black, x, 0, z, [[0, 0.04], [0.05, 0.05], [0.07, 0.1], [0.035, 0.18], [0.04, 0.5], [0.06, 0.6], [0.14, 0.69], [0, 0.7]], 20)
  for (const a of [0.5, 2.6, 4.7]) p.tube(m.black, [[x, 0.16, z], [x + Math.cos(a) * 0.16, 0.12, z + Math.sin(a) * 0.16], [x + Math.cos(a) * 0.29, 0.02, z + Math.sin(a) * 0.29]], 0.024, 12)
  p.turned(m.black, x + 0.1, 0.74, z - 0.05, [[0, 0.004], [0.06, 0.004], [0.065, 0.028], [0.055, 0.028], [0.046, 0.01], [0, 0.01]], 20)
  p.box(m.paper, x - 0.2, x - 0.105, 0.74, 0.743, z + 0.02, z + 0.115, 0.001, 1)
}

function enamelPendant(parent: Object3D, m: LodgeMaterials, glow: MeshStandardMaterial, x: number, z: number, drop: number): void {
  const p = new Piece('bar.pendant', parent)
  const y = H - drop
  const shade = mat(BAR.lampGreen, 0.25)
  shade.side = DoubleSide
  p.rod(m.black, [x, H, z], [x, y + 0.2, z], 0.006)
  p.turned(m.brass, x, H, z, [[0, -0.05], [0.05, -0.04], [0.07, 0]], 20)
  p.turned(shade, x, y, z, [[0.24, 0], [0.245, 0.012], [0.21, 0.05], [0.1, 0.13], [0.045, 0.17], [0.04, 0.22], [0, 0.22]], 32)
  p.ball(glow, x, y + 0.045, z, 0.055)
  p.bake({ castShadow: false, storey: 0 })
}

/** Buttoned banquette round the corner under the window, with a table. */
function cornerBooth(parent: Object3D, m: LodgeMaterials, vinyl: MeshStandardMaterial, top: MeshStandardMaterial, dado: MeshStandardMaterial): Group {
  const p = new Piece('bar.booth', parent)
  p.box(dado, X0 + 0.02, -4.82, 0, 0.36, 0.03, 2.48, 0.01, 2)
  p.box(dado, -4.82, -2.62, 0, 0.36, 0.03, 0.55, 0.01, 2)
  // Seat cushions, channelled.
  for (let i = 0; i < 6; i += 1) p.box(vinyl, X0 + 0.14, -4.78, 0.35, 0.49, 0.04 + i * 0.407, 0.04 + (i + 1) * 0.407 - 0.006, 0.05, 4)
  for (let i = 0; i < 5; i += 1) p.box(vinyl, -4.78 + i * 0.432, -4.78 + (i + 1) * 0.432 - 0.006, 0.35, 0.49, 0.12, 0.6, 0.05, 4)
  // Upright backs; the one under the window stops at the sill.
  for (let i = 0; i < 9; i += 1) p.box(vinyl, X0 + 0.02, X0 + 0.17, 0.46, 1.08, 0.04 + i * 0.271, 0.04 + (i + 1) * 0.271 - 0.004, 0.055, 4)
  for (let i = 0; i < 8; i += 1) p.box(vinyl, -5.2 + i * 0.322, -5.2 + (i + 1) * 0.322 - 0.004, 0.46, 0.77, 0.02, 0.15, 0.05, 4)
  p.box(dado, X0 + 0.012, X0 + 0.19, 1.08, 1.13, 0.02, 2.5, 0.014, 3)
  p.box(dado, X0 + 0.02, -4.74, 0, 1.13, 2.48, 2.53, 0.014, 3)
  p.box(dado, -2.62, -2.57, 0, 0.77, 0.03, 0.62, 0.014, 3)
  // Table on a cast base.
  p.box(top, -4.35, -2.95, 0.72, 0.762, 0.95, 1.75, 0.018, 4)
  for (const x of [-4.05, -3.25]) {
    p.turned(m.black, x, 0, 1.35, [[0, 0], [0.2, 0], [0.2, 0.02], [0.06, 0.06], [0.03, 0.12], [0.034, 0.62], [0.12, 0.7], [0.12, 0.72], [0, 0.72]], 24)
  }
  const glass = new MeshPhysicalMaterial({ color: 0xdfeae6, transparent: true, opacity: 0.35, roughness: 0.05 })
  p.turned(m.black, -3.5, 0.762, 1.4, [[0, 0.004], [0.07, 0.004], [0.075, 0.03], [0.065, 0.03], [0.055, 0.012], [0, 0.01]], 22)
  p.turned(glass, -3.9, 0.762, 1.2, [[0, 0.004], [0.027, 0.004], [0.036, 0.14]], 18)
  p.turned(m.paper, -3.62, 0.762, 1.62, [[0, 0], [0.02, 0], [0.022, 0.07], [0, 0.075]], 12)
  return p.bake()
}

function poolTable(parent: Object3D, m: LodgeMaterials): Group {
  const p = new Piece('bar.pool', parent)
  const [x0, x1, z0, z1] = [-4.2, -2.9, 3.4, 5.55]
  const felt = mat(0x2a6a48, 1)
  p.box(felt, x0 + 0.1, x1 - 0.1, 0.76, 0.8, z0 + 0.1, z1 - 0.1, 0.004, 1)
  p.box(m.timberWarm, x0 + 0.05, x1 - 0.05, 0.5, 0.77, z0 + 0.05, z1 - 0.05, 0.02, 3)
  const mid = (z0 + z1) / 2
  // Rails and cushions, broken at six pockets.
  for (const [a, b] of [[z0 + 0.13, mid - 0.07], [mid + 0.07, z1 - 0.13]] as const) {
    for (const [r0, r1, c0, c1] of [[x0, x0 + 0.1, x0 + 0.1, x0 + 0.145], [x1 - 0.1, x1, x1 - 0.145, x1 - 0.1]] as const) {
      p.box(m.timberWarm, r0, r1, 0.76, 0.86, a, b, 0.018, 3)
      p.box(felt, c0, c1, 0.8, 0.848, a + 0.02, b - 0.02, 0.014, 2)
    }
  }
  for (const [r0, r1, c0, c1] of [[z0, z0 + 0.1, z0 + 0.1, z0 + 0.145], [z1 - 0.1, z1, z1 - 0.145, z1 - 0.1]] as const) {
    p.box(m.timberWarm, x0 + 0.13, x1 - 0.13, 0.76, 0.86, r0, r1, 0.018, 3)
    p.box(felt, x0 + 0.15, x1 - 0.15, 0.8, 0.848, c0, c1, 0.014, 2)
  }
  for (const x of [x0 + 0.075, x1 - 0.075]) for (const z of [z0 + 0.075, mid, z1 - 0.075]) {
    p.turned(m.black, x, 0.62, z, [[0, 0], [0.055, 0], [0.062, 0.19], [0, 0.19]], 18)
    p.turned(m.brass, x, 0.8, z, [[0.062, 0], [0.078, 0.03], [0.078, 0.058], [0.062, 0.058], [0.058, 0.02]], 18)
  }
  for (const x of [x0 + 0.17, x1 - 0.17]) for (const z of [z0 + 0.2, z1 - 0.2]) p.turned(m.timberWarm, x, 0, z, [[0, 0], [0.06, 0], [0.065, 0.04], [0.04, 0.09], [0.07, 0.24], [0.075, 0.36], [0.05, 0.44], [0.08, 0.5], [0, 0.5]], 20)
  // Balls left where the last game finished.
  const colours = [0xf0ead8, 0xd8a62a, 0x24407c, 0xa8281f, 0x4a2a62, 0xc05a20, 0x1f5a3a, 0x161514]
  const at: Point[] = [[-3.55, 3.95], [-3.3, 4.7], [-3.82, 4.55], [-3.42, 5.12], [-3.72, 5.02], [-3.2, 5.3], [-3.9, 4.15], [-3.6, 4.78]]
  at.forEach(([x, z], i) => p.ball(mat(colours[i]!, 0.12), x, 0.829, z, 0.029))
  // A cue across the corner and two in a wall rack.
  p.rod(m.timberWarm, [-3.95, 0.87, 3.42], [-2.95, 0.87, 4.45], 0.013, 0.006)
  p.rod(m.timberWarm, [X0 + 0.07, 0.04, 4.55], [X0 + 0.05, 1.5, 4.55], 0.014, 0.006)
  p.rod(m.timberWarm, [X0 + 0.07, 0.04, 4.66], [X0 + 0.05, 1.5, 4.66], 0.014, 0.006)
  return p.bake()
}

function jukeboxPiece(parent: Object3D, dado: MeshStandardMaterial, chrome: MeshStandardMaterial): { group: Group; face: MeshBasicMaterial } {
  const p = new Piece('bar.jukebox', parent)
  const [x1, zc] = [5.36, 2.6]
  const outline = new Shape().moveTo(-0.42, 0.06).lineTo(-0.42, 1.12).absarc(0, 1.12, 0.42, Math.PI, 0, true).lineTo(0.42, 0.06)
  p.add(dado, new ExtrudeGeometry(outline, { depth: 0.5, bevelSize: 0.012, bevelThickness: 0.012, curveSegments: 28 }).rotateY(Math.PI / 2).translate(x1 - 0.512, 0, zc))
  const rim: [number, number, number][] = [[x1 - 0.52, 0.06, zc - 0.42], [x1 - 0.52, 0.6, zc - 0.42]]
  for (let i = 0; i <= 16; i += 1) rim.push([x1 - 0.52, 1.12 + Math.sin((i / 16) * Math.PI) * 0.42, zc - Math.cos((i / 16) * Math.PI) * 0.42])
  rim.push([x1 - 0.52, 0.6, zc + 0.42], [x1 - 0.52, 0.06, zc + 0.42])
  p.tube(chrome, rim, 0.022, 90)
  p.box(dado, x1 - 0.5, x1, 0, 0.08, zc - 0.38, zc + 0.38, 0.01, 1)
  p.rod(chrome, [x1 - 0.535, 0.62, zc - 0.38], [x1 - 0.535, 0.62, zc + 0.38], 0.014)
  const group = p.bake()
  const map = jukeboxTexture()
  const face = new MeshBasicMaterial({ map, transparent: true, toneMapped: false })
  const front = new Mesh(new PlaneGeometry(0.82, 1.52), face)
  front.position.set(x1 - 0.532, 0.79, zc)
  front.rotation.y = -Math.PI / 2
  group.add(front)
  return { group, face }
}

