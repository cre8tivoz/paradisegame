import { type Box3, CanvasTexture, DoubleSide, type Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector3, type Object3D } from 'three'
import { kitchenTiles } from '../../materials/painted.ts'
import { texture } from '../../materials/textures.ts'
import { Piece, surface, type Point } from '../detail.ts'
import { elevation, mat, tagStorey, wall } from '../kit.ts'
import { FIRST_CEILING, FIRST_FLOOR, HALL_X0, HALL_X1 } from '../layout.ts'
import { doorCasing, dressWall, type Trim } from './joinery.ts'

/**
 * Furniture and finishes for the lodge's ground floor and stair hall. Purely
 * what you see: every wall you bump into and every floor you stand on is still
 * laid out in lodge.ts.
 */

const LEFT = -6.5
const RIGHT = 6.4
const FRONT = -0.1
const BACK = 10.5
const ROOM_BACK = 5.05
const INT = 0.14
const CEIL = 3.2
const F1 = FIRST_FLOOR
const DOOR = { z0: 1.9, z1: 3.05, height: 2.15 } as const

const NORTH = new Vector3(0, 0, -1)
const SOUTH = new Vector3(0, 0, 1)
const EAST = new Vector3(1, 0, 0)
const WEST = new Vector3(-1, 0, 0)

type V3 = readonly [number, number, number]

export interface LodgeMaterials {
  readonly timber: MeshStandardMaterial
  readonly timberWarm: MeshStandardMaterial
  readonly brass: MeshStandardMaterial
  readonly plaster: MeshStandardMaterial
  readonly paper: MeshStandardMaterial
  readonly velvet: MeshStandardMaterial
  readonly black: MeshStandardMaterial
  readonly cream: MeshStandardMaterial
  readonly steel: MeshStandardMaterial
  readonly shade: MeshStandardMaterial
  readonly glass: MeshPhysicalMaterial
  readonly hallPaper: MeshStandardMaterial
  readonly parlourPaper: MeshStandardMaterial
  readonly painted: MeshStandardMaterial
}

export function lodgeMaterials(): LodgeMaterials {
  const timber = surface('timber-dark', 1.1, { roughness: 0.55, relief: 0.5, envMapIntensity: 0.5 })
  timber.color.setRGB(2.2, 1.85, 1.6)
  const timberWarm = surface('timber-dark', 0.9, { roughness: 0.42, relief: 0.5 })
  timberWarm.color.setRGB(3.7, 2.75, 2.1)
  const parlourPaper = surface('wallpaper-floral', 1.5, { roughness: 0.92, relief: 0.35, color: 0xd8cdb4 })
  const hallPaper = surface('render-cream', 2.6, { roughness: 0.94, relief: 0.25, color: 0xe8cf9e })
  const velvet = mat(0x6b2630, 0.86)
  const plaster = mat(0xe2d8c2, 0.95)
  return {
    timber,
    timberWarm,
    parlourPaper,
    hallPaper,
    velvet,
    plaster,
    painted: mat(0xb9b08f, 0.9),
    brass: mat(0xb08a45, 0.32, 0.85),
    paper: mat(0xe4dcc6, 0.94),
    black: mat(0x17140f, 0.45),
    cream: mat(0xded5c0, 0.5),
    steel: mat(0xb6bab8, 0.28, 0.85),
    shade: new MeshStandardMaterial({ color: 0xe4c78f, roughness: 0.9, side: DoubleSide, emissive: 0xffb45a, emissiveIntensity: 0.35 }),
    glass: new MeshPhysicalMaterial({ color: 0xdfe8e4, transparent: true, opacity: 0.32, roughness: 0.06, depthWrite: false, side: DoubleSide }),
  }
}

/** Wallpaper, dados and mouldings. Fades away with the wall it is on. */
export function dressRooms(parent: Object3D, m: LodgeMaterials, frontOpenings: ReadonlyArray<{ x0: number; x1: number; y0: number; y1: number }>): void {
  const none: Box3[] = []
  const L = 0.012
  const hall: Trim = { skirting: m.timber, rail: m.timber, plaster: m.plaster, dado: { material: m.timber, height: 0.92 } }
  const parlour: Trim = { skirting: m.timber, rail: m.timber, plaster: m.plaster }
  const wallPiece = (name: string, normal: Vector3, storey: 0 | 1, build: (p: Piece) => void): void => {
    const p = new Piece(name, parent)
    build(p)
    p.bake({ castShadow: false, storey, wall: normal })
  }

  // --- Paper ---
  const cut = frontOpenings.filter((o) => o.y0 > 0)
  elevation(parent, none, m.parlourPaper, LEFT, HALL_X0, 0, CEIL, FRONT - 0.09, FRONT + L, cut, 0, NORTH)
  elevation(parent, none, m.painted, HALL_X1, RIGHT, 0, CEIL, FRONT - 0.09, FRONT + L, cut, 0, NORTH)
  wall(parent, none, m.parlourPaper, LEFT - 0.01, LEFT + L, 0, CEIL, FRONT, ROOM_BACK, WEST, 0)
  wall(parent, none, m.parlourPaper, LEFT, HALL_X0, 0, CEIL, ROOM_BACK - L, ROOM_BACK + 0.01, SOUTH, 0)
  wall(parent, none, m.painted, RIGHT - L, RIGHT + 0.01, 0, CEIL, FRONT, ROOM_BACK, EAST, 0)
  wall(parent, none, m.painted, HALL_X1, RIGHT, 0, CEIL, ROOM_BACK - L, ROOM_BACK + 0.01, SOUTH, 0)
  for (const [x, paper, normal] of [[HALL_X0, m.parlourPaper, WEST], [HALL_X1, m.painted, EAST]] as const) {
    const a = x < 0 ? x - L : x - 0.01
    const b = x < 0 ? x + 0.01 : x + L
    wall(parent, none, paper, a, b, 0, CEIL, FRONT, DOOR.z0, normal, 0)
    wall(parent, none, paper, a, b, 0, CEIL, DOOR.z1, ROOM_BACK, normal, 0)
    wall(parent, none, paper, a, b, DOOR.height, CEIL, DOOR.z0, DOOR.z1, normal, 0)
  }
  // The stair hall was open to the back of the parlour. Close it in, both storeys.
  wall(parent, none, m.hallPaper, HALL_X0 - 0.09, HALL_X0 + 0.02, 0, F1, ROOM_BACK + INT, BACK, WEST, 0)
  wall(parent, none, m.hallPaper, HALL_X0 - 0.09, HALL_X0 + 0.02, F1, FIRST_CEILING, ROOM_BACK + INT, BACK, WEST, 1)
  wall(parent, none, m.hallPaper, HALL_X0, HALL_X1, 0, F1, BACK - L, BACK + 0.01, SOUTH, 0)
  wall(parent, none, m.hallPaper, HALL_X0, HALL_X1, F1, FIRST_CEILING, BACK - L, BACK + 0.01, SOUTH, 1)
  // The passage side of the kitchen wall.
  for (const [z0, z1, y0] of [[ROOM_BACK + INT, 6.55, 0], [7.7, BACK, 0], [6.55, 7.7, DOOR.height]] as const) {
    wall(parent, none, m.hallPaper, HALL_X1 - INT - 0.003, HALL_X1 - INT + 0.01, y0, CEIL, z0, z1, EAST, 0)
  }
  // Kitchen: tiles to head height behind the bench, paint above.
  const tiles = kitchenTiles()
  wall(parent, none, m.painted, RIGHT - L, RIGHT + 0.01, 0, CEIL, ROOM_BACK + INT, BACK, EAST, 0)
  wall(parent, none, tiles, RIGHT - L - 0.012, RIGHT - L, 0.92, 1.62, 5.25, 9.93, EAST, 0)
  wall(parent, none, m.painted, HALL_X1, 4.55, 0, CEIL, BACK - L, BACK + 0.01, SOUTH, 0)
  wall(parent, none, m.painted, 5.55, RIGHT, 0, CEIL, BACK - L, BACK + 0.01, SOUTH, 0)
  wall(parent, none, m.painted, 4.55, 5.55, DOOR.height, CEIL, BACK - L, BACK + 0.01, SOUTH, 0)

  // --- Mouldings ---
  const gap: ReadonlyArray<readonly [number, number]> = [[DOOR.z0 - FRONT - 0.1, DOOR.z1 - FRONT + 0.1]]
  wallPiece('parlour.trim.west', WEST, 0, (p) => dressWall(p, parlour, [LEFT + L, FRONT], [LEFT + L, ROOM_BACK], [1, 0], 0, CEIL))
  wallPiece('parlour.trim.back', SOUTH, 0, (p) => dressWall(p, parlour, [LEFT, ROOM_BACK - L], [HALL_X0, ROOM_BACK - L], [0, -1], 0, CEIL))
  wallPiece('parlour.trim.hall', EAST, 0, (p) => dressWall(p, parlour, [HALL_X0 - L, FRONT], [HALL_X0 - L, ROOM_BACK], [-1, 0], 0, CEIL, gap))
  wallPiece('parlour.trim.front', NORTH, 0, (p) => dressWall(p, parlour, [LEFT, FRONT + L], [HALL_X0, FRONT + L], [0, 1], 0, CEIL, [], [[0.3, 2.0], [2.6, 4.3]]))
  const office: Trim = { ...hall, dado: { material: m.timber, height: 0.86 } }
  wallPiece('reception.trim.east', EAST, 0, (p) => dressWall(p, office, [RIGHT - L, FRONT], [RIGHT - L, ROOM_BACK], [-1, 0], 0, CEIL))
  wallPiece('reception.trim.back', SOUTH, 0, (p) => dressWall(p, office, [HALL_X1, ROOM_BACK - L], [RIGHT, ROOM_BACK - L], [0, -1], 0, CEIL))
  wallPiece('reception.trim.hall', WEST, 0, (p) => dressWall(p, office, [HALL_X1 + L, FRONT], [HALL_X1 + L, ROOM_BACK], [1, 0], 0, CEIL, gap))
  wallPiece('reception.trim.front', NORTH, 0, (p) => dressWall(p, office, [HALL_X1, FRONT + L], [RIGHT, FRONT + L], [0, 1], 0, CEIL, [], [[0.55, 2.2]]))
  wallPiece('hall.trim.left', WEST, 0, (p) => {
    dressWall(p, hall, [HALL_X0 + INT, FRONT], [HALL_X0 + INT, ROOM_BACK + INT], [1, 0], 0, CEIL, gap)
    doorCasing(p, m.timber, HALL_X0, HALL_X0 + INT, DOOR.z0, DOOR.z1, 0, DOOR.height)
  })
  wallPiece('hall.trim.right', EAST, 0, (p) => {
    dressWall(p, hall, [HALL_X1 - INT, FRONT], [HALL_X1 - INT, BACK], [-1, 0], 0, CEIL, [...gap, [6.55 - FRONT - 0.1, 7.7 - FRONT + 0.1]])
    doorCasing(p, m.timber, HALL_X1 - INT, HALL_X1, DOOR.z0, DOOR.z1, 0, DOOR.height)
    doorCasing(p, m.timber, HALL_X1 - INT, HALL_X1, 6.55, 7.7, 0, DOOR.height)
  })
  wallPiece('hall.trim.back', SOUTH, 0, (p) => dressWall(p, hall, [-0.2, BACK - L], [HALL_X1 - INT, BACK - L], [0, -1], 0, CEIL))
  const upper: Trim = { skirting: m.timber, rail: m.timber, plaster: m.plaster }
  wallPiece('landing.trim.right', EAST, 1, (p) => dressWall(p, upper, [HALL_X1 - INT, 5.2], [HALL_X1 - INT, BACK], [-1, 0], F1, FIRST_CEILING, [[0.7, 1.8], [2.8, 3.9]]))
  wallPiece('landing.trim.back', SOUTH, 1, (p) => dressWall(p, upper, [HALL_X0 + 0.1, BACK - L], [HALL_X1 - INT, BACK - L], [0, -1], F1, FIRST_CEILING))
  wallPiece('kitchen.trim.back', SOUTH, 0, (p) => dressWall(p, { skirting: m.cream, rail: m.cream, plaster: m.plaster }, [HALL_X1, BACK - L], [RIGHT, BACK - L], [0, -1], 0, CEIL, [[2.7, 3.9]], [[0, 5]]))
  wallPiece('kitchen.trim.hall', WEST, 0, (p) => dressWall(p, { skirting: m.cream, rail: m.cream, plaster: m.plaster }, [HALL_X1, 5.2], [HALL_X1, BACK], [1, 0], 0, CEIL, [[1.25, 2.6]], [[0, 6]]))

  // --- Pictures ---
  const picture = (name: string, normal: Vector3, at: V3, w: number, h: number, turn: number, art: MeshStandardMaterial): void => {
    const p = new Piece(name, parent)
    const box = (mt: MeshStandardMaterial, x0: number, x1: number, y0: number, y1: number, d0: number, d1: number, r = 0.008): void => {
      p.box(mt, x0, x1, y0, y1, d0, d1, r)
    }
    box(m.timberWarm, -w / 2, w / 2, h / 2 - 0.045, h / 2, 0, 0.028)
    box(m.timberWarm, -w / 2, w / 2, -h / 2, -h / 2 + 0.045, 0, 0.028)
    box(m.timberWarm, -w / 2, -w / 2 + 0.045, -h / 2, h / 2, 0, 0.028)
    box(m.timberWarm, w / 2 - 0.045, w / 2, -h / 2, h / 2, 0, 0.028)
    box(m.paper, -w / 2 + 0.04, w / 2 - 0.04, -h / 2 + 0.04, h / 2 - 0.04, 0, 0.012, 0.002)
    const group = p.bake({ castShadow: false, storey: 0, wall: normal })
    const image = new Mesh(new PlaneGeometry(w - 0.18, h - 0.18), art)
    image.position.z = 0.0135
    group.add(tagStorey(image, 0, 'wall', normal))
    group.position.set(...at)
    group.rotation.y = turn
  }
  const views = [seascape(0), seascape(1), seascape(2)]
  picture('picture.1', WEST, [LEFT + L, 1.78, 1.2], 0.86, 0.62, Math.PI / 2, views[0]!)
  picture('picture.2', SOUTH, [-3.5, 1.78, ROOM_BACK - L], 1.0, 0.7, Math.PI, views[1]!)
  picture('picture.3', WEST, [HALL_X0 + INT + 0.002, 1.72, 4.1], 0.5, 0.62, Math.PI / 2, views[2]!)
  picture('picture.4', EAST, [HALL_X1 - INT - 0.002, 1.72, 4.7], 0.5, 0.62, -Math.PI / 2, views[0]!)
  picture('picture.5', EAST, [RIGHT - L, 1.72, 1.0], 0.62, 0.5, -Math.PI / 2, views[1]!)
}

/** Faded prints of the bay, painted in code. */
function seascape(kind: number): MeshStandardMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 192
  const c = canvas.getContext('2d')!
  const sky = c.createLinearGradient(0, 0, 0, 110)
  sky.addColorStop(0, ['#8fa6a8', '#b79f86', '#93a48e'][kind]!)
  sky.addColorStop(1, '#e2d3b2')
  c.fillStyle = sky
  c.fillRect(0, 0, 256, 192)
  const sea = c.createLinearGradient(0, 104, 0, 192)
  sea.addColorStop(0, ['#5f7f84', '#75736a', '#5c7467'][kind]!)
  sea.addColorStop(1, '#3f5558')
  c.fillStyle = sea
  c.fillRect(0, 104, 256, 88)
  c.strokeStyle = 'rgba(236,226,200,.45)'
  for (let i = 0; i < 40; i += 1) {
    const y = 108 + ((i * 37) % 80)
    const x = (i * 71) % 256
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + 10 + (y - 104) * 0.4, y)
    c.stroke()
  }
  if (kind === 1) {
    // The pier, with its kiosk.
    c.fillStyle = '#43382c'
    c.fillRect(0, 112, 170, 5)
    for (let x = 6; x < 170; x += 14) c.fillRect(x, 114, 3, 20)
    c.fillRect(140, 88, 28, 25)
    c.beginPath()
    c.moveTo(134, 90)
    c.lineTo(154, 72)
    c.lineTo(174, 90)
    c.fill()
  } else {
    for (const [x, y, s] of [[70, 118, 1], [176, 110, 0.6]] as const) {
      c.fillStyle = '#efe6cf'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x, y - 46 * s)
      c.lineTo(x + 28 * s, y - 4 * s)
      c.fill()
      c.fillStyle = '#4c3626'
      c.beginPath()
      c.moveTo(x - 16 * s, y)
      c.lineTo(x + 30 * s, y)
      c.lineTo(x + 20 * s, y + 9 * s)
      c.lineTo(x - 10 * s, y + 9 * s)
      c.fill()
    }
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return new MeshStandardMaterial({ map, roughness: 0.6 })
}

/** Heavy velvet, pulled back either side of a window, on a brass pole, with nets behind. */
export function curtains(parent: Object3D, m: LodgeMaterials, x0: number, x1: number, y0: number, y1: number, z: number, normal: Vector3): void {
  const cloth = m.velvet.clone()
  cloth.side = DoubleSide
  const p = new Piece('curtains', parent)
  const top = y1 + 0.18
  const bottom = 0.03
  for (const side of [0, 1] as const) {
    const outer = side === 0 ? x0 - 0.26 : x1 + 0.26
    const reach = side === 0 ? 0.5 : -0.5
    p.cloth(cloth, 54, 26, (u, v) => {
      const y = bottom + (top - bottom) * v
      // Gathered at a tie two fifths of the way up.
      const tie = Math.exp(-(((y - 1.15) / 0.34) ** 2))
      const spread = reach * (1 - 0.5 * tie) * (0.86 + 0.14 * v)
      const fold = Math.sin(u * Math.PI * 13) * (0.034 - 0.016 * tie) + Math.sin(u * 31 + v * 2) * 0.006
      return [outer + spread * u, y, z + 0.1 + fold]
    }, [0.9, 2.6])
    p.tube(m.brass, [[outer, 1.2, z + 0.02], [outer + reach * 0.3, 1.14, z + 0.16], [outer + reach * 0.56, 1.2, z + 0.06]], 0.012, 16)
  }
  p.rod(m.brass, [x0 - 0.36, top + 0.02, z + 0.1], [x1 + 0.36, top + 0.02, z + 0.1], 0.016)
  for (const x of [x0 - 0.38, x1 + 0.38]) p.ball(m.brass, x, top + 0.02, z + 0.1, 0.034)
  p.bake({ storey: 0, wall: normal })
  const net = new MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.95, side: DoubleSide, transparent: true, opacity: 0.4, depthWrite: false })
  const n = new Piece('nets', parent)
  n.cloth(net, 60, 4, (u, v) => [x0 + (x1 - x0) * u, y0 + 0.02 + ((y1 - y0) * 0.5) * v, z - 0.04 + Math.sin(u * Math.PI * 22) * 0.01], [1, 1])
  n.bake({ castShadow: false, storey: 0, wall: normal })
}

// === Reception ===

export function receptionDesk(parent: Object3D, m: LodgeMaterials): Group {
  const p = new Piece('desk', parent)
  const [x0, x1, z0, z1] = [3.4, 5.6, 2.0, 2.6]
  p.box(m.timberWarm, x0 + 0.02, x1 - 0.02, 0.1, 1.04, z0 + 0.03, z1 - 0.02, 0.008)
  p.box(m.timber, x0 + 0.04, x1 - 0.04, 0, 0.1, z0 + 0.06, z1 - 0.05)
  // Front, facing the street: framed panels between pilasters.
  const bays = 4
  for (let i = 0; i <= bays; i += 1) {
    const x = x0 + ((x1 - x0) * i) / bays
    p.box(m.timberWarm, Math.max(x0, x - 0.05), Math.min(x1, x + 0.05), 0.02, 1.04, z0 - 0.012, z0 + 0.04, 0.008)
  }
  for (let i = 0; i < bays; i += 1) {
    const a = x0 + ((x1 - x0) * i) / bays + 0.05
    const b = x0 + ((x1 - x0) * (i + 1)) / bays - 0.05
    p.box(m.timberWarm, a, b, 0.88, 1.04, z0, z0 + 0.04)
    p.box(m.timberWarm, a, b, 0.02, 0.2, z0, z0 + 0.04)
    p.box(m.timberWarm, a + 0.05, b - 0.05, 0.26, 0.82, z0 + 0.008, z0 + 0.04, 0.016, 3)
  }
  for (const x of [x0, x1]) p.box(m.timberWarm, x - 0.012, x + 0.012, 0.26, 0.82, z0 + 0.1, z1 - 0.08, 0.01)
  p.moulding(m.timber, [x0, z0 - 0.012], [x1, z0 - 0.012], 0, [0, -1], [[0, 0], [0.03, 0], [0.03, 0.1], [0.012, 0.13], [0, 0.13]])
  p.moulding(m.timberWarm, [x0, z0 - 0.012], [x1, z0 - 0.012], 0.98, [0, -1], [[0, 0], [0.014, 0.01], [0.05, 0.05], [0.055, 0.08], [0, 0.08]])
  p.box(m.timberWarm, 3.32, 5.68, 1.06, 1.105, 1.92, 2.72, 0.016, 4)
  p.box(m.timberWarm, 3.34, 5.66, 1.105, 1.14, 1.94, 2.7, 0.014, 4)
  // A brass foot rail for the public side.
  p.rod(m.brass, [x0 + 0.12, 0.16, z0 - 0.13], [x1 - 0.12, 0.16, z0 - 0.13], 0.018)
  for (const x of [x0 + 0.2, (x0 + x1) / 2, x1 - 0.2]) p.rod(m.brass, [x, 0.16, z0 - 0.13], [x, 0.16, z0], 0.011)
  // Bell, pen, and a spike of receipts.
  p.turned(m.black, 4.88, 1.14, 2.14, [[0, 0], [0.052, 0], [0.052, 0.014], [0, 0.016]], 24)
  p.turned(m.brass, 4.88, 1.154, 2.14, [[0.044, 0], [0.042, 0.018], [0.026, 0.036], [0.008, 0.042], [0.008, 0.052], [0, 0.054]], 24)
  p.turned(m.black, 5.56, 1.14, 2.58, [[0, 0], [0.045, 0], [0.045, 0.012], [0.004, 0.018], [0.002, 0.17], [0, 0.18]], 16)
  for (let i = 0; i < 7; i += 1) p.box(m.paper, 5.52 - (i % 3) * 0.008, 5.61 + (i % 2) * 0.01, 1.166 + i * 0.008, 1.169 + i * 0.008, 2.52 + (i % 2) * 0.008, 2.64, 0.001, 1)
  return p.bake()
}

export function keyRackPiece(parent: Object3D, m: LodgeMaterials): Group {
  const p = new Piece('keyRack', parent)
  const [x0, x1, y0, y1] = [2.6, 5.2, 1.35, 2.5]
  const back = ROOM_BACK - 0.02
  const front = ROOM_BACK - 0.22
  const inside = mat(0x3a281a, 0.9)
  p.box(inside, x0 + 0.02, x1 - 0.02, y0 + 0.02, y1 - 0.02, back - 0.03, back, 0.002, 1)
  p.box(m.timberWarm, x0 - 0.02, x1 + 0.02, y0 - 0.03, y0 + 0.012, front - 0.02, back, 0.01)
  p.box(m.timberWarm, x0 - 0.02, x1 + 0.02, y1 - 0.012, y1 + 0.02, front - 0.02, back, 0.01)
  p.moulding(m.timberWarm, [x0 - 0.02, front], [x1 + 0.02, front], y1 + 0.02, [0, -1], [[-0.2, 0], [0.02, 0], [0.034, 0.03], [0.06, 0.05], [0.06, 0.07], [-0.2, 0.07]])
  const columns = 8
  const rows = 4
  for (let i = 0; i <= columns; i += 1) {
    const x = x0 + ((x1 - x0) * i) / columns
    p.box(m.timberWarm, x - 0.009, x + 0.009, y0, y1, front, back, 0.003, 1)
  }
  for (let j = 1; j < rows; j += 1) {
    const y = y0 + ((y1 - y0) * j) / rows
    p.box(m.timberWarm, x0, x1, y - 0.008, y + 0.008, front, back, 0.003, 1)
  }
  const tag = mat(0x7a2b2b, 0.5)
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < columns; i += 1) {
      const cx = x0 + ((x1 - x0) * (i + 0.5)) / columns
      const top = y0 + ((y1 - y0) * (j + 1)) / rows - 0.008
      const roll = (i * 7 + j * 5) % 11
      p.box(m.brass, cx - 0.022, cx + 0.022, top - 0.004, top + 0.012, front - 0.004, front, 0.002, 1)
      if (roll < 7) {
        // A key on its hook, with a fob.
        p.rod(m.brass, [cx, top - 0.03, front + 0.03], [cx, top - 0.03, back - 0.03], 0.003)
        p.tube(m.brass, [[cx, top - 0.032, front + 0.04], [cx + 0.013, top - 0.05, front + 0.04], [cx, top - 0.066, front + 0.04], [cx - 0.013, top - 0.05, front + 0.04]], 0.0022, 14, true)
        p.box(tag, cx - 0.014, cx + 0.014, top - 0.128, top - 0.07, front + 0.036, front + 0.044, 0.004)
        p.rod(m.brass, [cx + 0.018, top - 0.066, front + 0.04], [cx + 0.021, top - 0.118, front + 0.04], 0.0025)
      }
      if (roll === 3 || roll === 8 || roll === 9) {
        const s = y0 + ((y1 - y0) * j) / rows + 0.01
        p.box(m.paper, cx - 0.09, cx + 0.1, s, s + 0.012, front + 0.02, back - 0.04, 0.001, 1)
        p.box(m.cream, cx - 0.1, cx + 0.07, s + 0.013, s + 0.02, front + 0.03, back - 0.05, 0.001, 1)
      }
    }
  }
  return p.bake({ castShadow: false })
}

export function openLedger(parent: Object3D, m: LodgeMaterials): Group {
  const p = new Piece('ledger', parent)
  const cover = mat(0x2e3a33, 0.8)
  p.box(cover, 3.98, 4.72, 1.14, 1.15, 2.09, 2.53, 0.004)
  const pages = m.paper.clone()
  pages.side = DoubleSide
  for (const side of [-1, 1]) {
    p.cloth(pages, 14, 1, (u, v) => {
      const x = 4.35 + side * u * 0.355
      return [x, 1.152 + 0.034 * Math.sin(Math.min(1, u * 1.25) * Math.PI) * (1 - u * 0.45) + 0.006, 2.105 + 0.41 * v]
    }, [0.35, 0.4])
    for (let i = 0; i < 11; i += 1) {
      const z = 2.15 + i * 0.032
      for (const [a, b] of [[0.06, 0.13], [0.15, 0.15 + 0.08 + ((i * 5) % 4) * 0.014], [0.27, 0.32]] as const) {
        const u = (a + b) / 2 / 0.355
        const y = 1.1595 + 0.034 * Math.sin(Math.min(1, u * 1.25) * Math.PI) * (1 - u * 0.45)
        if (side > 0 && i > 6) continue
        p.box(cover, 4.35 + Math.min(side * a, side * b), 4.35 + Math.max(side * a, side * b), y, y + 0.0012, z, z + 0.004, 0.0004, 1)
      }
    }
  }
  p.rod(m.black, [4.52, 1.196, 2.2], [4.6, 1.178, 2.36], 0.0045)
  return p.bake({ castShadow: false })
}

/** The guests' pay phone: squat, black and tired. */
export function payPhone(parent: Object3D, m: LodgeMaterials): Group {
  const p = new Piece('phone', parent)
  const body = mat(0x2b2723, 0.42)
  const [cx, y, cz] = [5.22, 1.14, 2.28]
  p.box(body, cx - 0.16, cx + 0.16, y, y + 0.05, cz - 0.13, cz + 0.13, 0.016, 4)
  p.box(body, cx - 0.15, cx + 0.15, y + 0.03, y + 0.24, cz + 0.0, cz + 0.12, 0.025, 4)
  p.box(m.steel, cx - 0.14, cx + 0.14, y + 0.046, y + 0.058, cz - 0.115, cz - 0.01, 0.005)
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      p.box(m.cream, cx - 0.01 + c * 0.032, cx + 0.014 + c * 0.032, y + 0.056, y + 0.066, cz - 0.105 + r * 0.024, cz - 0.088 + r * 0.024, 0.003)
    }
  }
  // Coin slot and a scratched card.
  p.box(m.steel, cx + 0.06, cx + 0.12, y + 0.238, y + 0.246, cz + 0.03, cz + 0.09, 0.003)
  p.box(m.paper, cx - 0.04, cx + 0.11, y + 0.11, y + 0.2, cz - 0.006, cz + 0.002, 0.002)
  // Handset in its cradle down the left.
  p.box(m.black, cx - 0.145, cx - 0.09, y + 0.075, y + 0.105, cz - 0.1, cz + 0.02, 0.014, 4)
  p.tube(m.black, [[cx - 0.118, y + 0.1, cz - 0.1], [cx - 0.118, y + 0.13, cz - 0.05], [cx - 0.118, y + 0.13, cz + 0.05], [cx - 0.118, y + 0.1, cz + 0.1]], 0.02, 18)
  for (const z of [-0.1, 0.1]) p.turned(m.black, cx - 0.118, y + 0.068, cz + z, [[0, 0], [0.032, 0], [0.034, 0.02], [0.022, 0.05], [0, 0.056]], 18)
  const cord: V3[] = []
  for (let i = 0; i <= 60; i += 1) {
    const t = i / 60
    const a = t * Math.PI * 2 * 11
    cord.push([cx - 0.12 - Math.sin(t * Math.PI) * 0.14 + Math.cos(a) * 0.009, y + 0.014 + Math.sin(a) * 0.009, cz + 0.1 - t * 0.2])
  }
  p.tube(m.black, cord, 0.0036, 220)
  return p.bake()
}

export function glassAshtray(parent: Object3D, m: LodgeMaterials): Group {
  const p = new Piece('ashtray', parent)
  const amber = new MeshPhysicalMaterial({ color: 0x8a5a22, roughness: 0.08, transparent: true, opacity: 0.82, clearcoat: 1 })
  const [x, y, z] = [3.66, 1.14, 2.32]
  p.turned(amber, x, y, z, [[0, 0.002], [0.075, 0.002], [0.095, 0.014], [0.1, 0.036], [0.094, 0.042], [0.084, 0.038], [0.074, 0.014], [0, 0.011]], 32)
  p.turned(mat(0x6d6862, 1), x, y, z, [[0, 0.02], [0.03, 0.018], [0.062, 0.013], [0.07, 0.012]], 20)
  const filter = mat(0xc98f4e, 0.9)
  for (const [a, r, tilt] of [[0.4, 0.05, 0.02], [1.9, 0.045, 0.016], [2.7, 0.05, 0.02], [4.2, 0.04, 0.018], [5.3, 0.052, 0.02]] as const) {
    const [c, s] = [Math.cos(a), Math.sin(a)]
    p.rod(m.paper, [x + c * (r - 0.03), y + 0.02, z + s * (r - 0.03)], [x + c * r, y + 0.02 + tilt, z + s * r], 0.004)
    p.rod(filter, [x + c * r, y + 0.02 + tilt, z + s * r], [x + c * (r + 0.022), y + 0.034 + tilt, z + s * (r + 0.022)], 0.0041)
  }
  return p.bake({ castShadow: false })
}

/** Small things that make the office a place somebody works. */
export function receptionClutter(parent: Object3D, m: LodgeMaterials): void {
  const p = new Piece('reception.clutter', parent)
  // Low filing cabinet and a wireless on it, against the back wall.
  const green = mat(0x57645a, 0.55, 0.2)
  p.box(green, 5.55, 6.1, 0, 1.02, 4.45, 4.98, 0.012, 3)
  for (let i = 0; i < 3; i += 1) {
    p.box(green, 5.57, 6.08, 0.05 + i * 0.32, 0.35 + i * 0.32, 4.432, 4.46, 0.01, 2)
    p.box(m.steel, 5.74, 5.91, 0.2 + i * 0.32, 0.222 + i * 0.32, 4.405, 4.432, 0.008)
    p.box(m.paper, 5.78, 5.87, 0.25 + i * 0.32, 0.29 + i * 0.32, 4.427, 4.433, 0.001, 1)
  }
  p.box(m.timberWarm, 5.6, 5.96, 1.02, 1.24, 4.62, 4.8, 0.022, 4)
  p.box(m.cream, 5.62, 5.8, 1.05, 1.21, 4.61, 4.63, 0.006)
  for (const [x, r] of [[5.86, 0.022], [5.92, 0.014]] as const) {
    p.rod(m.black, [x, 1.12, 4.62], [x, 1.12, 4.595], r)
  }
  p.rod(m.steel, [5.93, 1.24, 4.74], [6.02, 1.66, 4.76], 0.003, 0.0015)
  // Umbrella stand by the door.
  p.turned(m.brass, 2.12, 0, 0.32, [[0, 0.01], [0.12, 0.01], [0.13, 0.03], [0.11, 0.2], [0.13, 0.5], [0.145, 0.53], [0.13, 0.54], [0.115, 0.5], [0.1, 0.2]], 24)
  for (const [dx, dz, c] of [[0.05, 0.02, m.black], [-0.04, 0.03, m.velvet]] as const) {
    p.rod(c, [2.12 + dx * 0.3, 0.05, 0.32 + dz * 0.3], [2.12 + dx * 1.6, 0.74, 0.32 + dz * 1.6], 0.012, 0.03)
    p.tube(m.timberWarm, [[2.12 + dx * 1.6, 0.74, 0.32 + dz * 1.6], [2.12 + dx * 1.9, 0.9, 0.32 + dz * 1.9], [2.16 + dx * 1.9, 0.94, 0.32 + dz * 1.9], [2.19 + dx * 1.9, 0.9, 0.32 + dz * 1.9]], 0.009, 14)
  }
  // Two bentwood chairs for people waiting, under the window.
  for (const x of [4.35, 5.1]) bentwood(p, m.timberWarm, x, 0, 0.42, 0)
  p.bake()

  // Wall clock beside the rack.
  const c = new Piece('reception.clock', parent)
  c.rod(m.timberWarm, [5.75, 2.05, ROOM_BACK - 0.012], [5.75, 2.05, ROOM_BACK - 0.06], 0.17)
  c.rod(m.paper, [5.75, 2.05, ROOM_BACK - 0.05], [5.75, 2.05, ROOM_BACK - 0.064], 0.145)
  c.rod(m.black, [5.75, 2.05, ROOM_BACK - 0.067], [5.815, 2.085, ROOM_BACK - 0.067], 0.005)
  c.rod(m.black, [5.75, 2.05, ROOM_BACK - 0.069], [5.79, 1.94, ROOM_BACK - 0.069], 0.0035)
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2
    c.ball(m.black, 5.75 + Math.sin(a) * 0.122, 2.05 + Math.cos(a) * 0.122, ROOM_BACK - 0.064, i % 3 === 0 ? 0.008 : 0.005)
  }
  c.bake({ castShadow: false, storey: 0, wall: SOUTH })
}

export function bentwood(p: Piece, timber: MeshStandardMaterial, x: number, y: number, z: number, turn: number): void {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const at = (dx: number, dy: number, dz: number): V3 => [x + dx * c + dz * s, y + dy, z - dx * s + dz * c]
  p.turned(timber, x, y + 0.43, z, [[0, 0], [0.19, 0], [0.205, 0.012], [0.205, 0.028], [0.19, 0.038], [0.14, 0.03], [0, 0.026]], 28)
  for (const [dx, dz] of [[-0.14, 0.14], [0.14, 0.14]] as const) p.tube(timber, [at(dx, 0.44, dz), at(dx * 1.12, 0.22, dz * 1.16), at(dx * 1.34, 0, dz * 1.4)], 0.014, 12)
  p.tube(timber, [at(-0.2, 0, -0.24), at(-0.165, 0.3, -0.18), at(-0.16, 0.55, -0.18), at(-0.165, 0.82, -0.23), at(0, 0.93, -0.255), at(0.165, 0.82, -0.23), at(0.16, 0.55, -0.18), at(0.165, 0.3, -0.18), at(0.2, 0, -0.24)], 0.0145, 56)
  p.tube(timber, [at(-0.1, 0.45, -0.17), at(-0.095, 0.66, -0.195), at(0, 0.8, -0.235), at(0.095, 0.66, -0.195), at(0.1, 0.45, -0.17)], 0.011, 32)
  const ring: V3[] = []
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2
    ring.push(at(Math.cos(a) * 0.165, 0.24, Math.sin(a) * 0.165))
  }
  p.tube(timber, ring, 0.008, 42, true)
}

// === Parlour ===

export function armchairPiece(parent: Object3D, m: LodgeMaterials, x: number, z: number, turn: number): void {
  const p = new Piece('chair', parent)
  // Arms and back swell; the seat is a loose cushion.
  p.box(m.velvet, -0.44, 0.44, 0.14, 0.34, -0.42, 0.4, 0.05, 3)
  p.box(m.velvet, -0.335, 0.335, 0.32, 0.5, -0.26, 0.43, 0.075, 4)
  const back = (y0: number, y1: number, z0: number, z1: number, w: number): void => {
    p.box(m.velvet, -w, w, y0, y1, z0, z1, 0.085, 4)
  }
  back(0.3, 0.98, -0.45, -0.24, 0.42)
  p.box(m.velvet, -0.31, 0.31, 0.46, 0.9, -0.28, -0.17, 0.052, 3)
  for (const side of [-1, 1]) {
    p.box(m.velvet, side * 0.42 - 0.075, side * 0.42 + 0.075, 0.16, 0.6, -0.42, 0.4, 0.05, 3)
    p.rod(m.velvet, [side * 0.43, 0.62, -0.4], [side * 0.43, 0.6, 0.41], 0.082)
    p.ball(m.velvet, side * 0.43, 0.6, 0.41, 0.081, 1)
    p.rod(m.brass, [side * 0.43, 0.6, 0.485], [side * 0.43, 0.6, 0.495], 0.012)
    for (const lz of [-0.34, 0.34]) p.turned(m.timberWarm, side * 0.36, 0, lz, [[0, 0], [0.018, 0], [0.024, 0.02], [0.02, 0.05], [0.036, 0.1], [0.036, 0.15], [0, 0.15]], 14)
  }
  // Buttons on the back.
  for (const [bx, by] of [[-0.15, 0.78], [0, 0.8], [0.15, 0.78], [-0.08, 0.64], [0.08, 0.64]] as const) p.ball(m.velvet, bx, by, -0.168, 0.016, 0.8)
  // Crocheted antimacassar.
  const lace = mat(0xe9e0c8, 0.95)
  lace.side = DoubleSide
  p.cloth(lace, 12, 10, (u, v) => {
    const t = v * 0.52
    const dx = (u - 0.5) * 0.44
    return t < 0.16 ? [dx, 0.985 + Math.sin((t / 0.16) * Math.PI) * 0.006, -0.42 + t * 1.2] : [dx, 0.985 - (t - 0.16) - Math.abs(Math.sin(u * Math.PI * 5)) * 0.02 * v, -0.222 + Math.min(0.062, (t - 0.16) * 1.4)]
  }, [0.44, 0.5])
  const g = p.bake()
  g.position.set(x, 0, z)
  g.rotation.y = turn
}

export function coffeeTable(parent: Object3D, m: LodgeMaterials): Group {
  const p = new Piece('parlourTable', parent)
  p.box(m.timberWarm, -3.92, -2.88, 0.445, 0.48, 2.08, 2.92, 0.014, 4)
  p.box(m.timberWarm, -3.84, -2.96, 0.37, 0.445, 2.16, 2.84, 0.006)
  p.box(m.timberWarm, -3.82, -2.98, 0.13, 0.152, 2.18, 2.82, 0.008)
  const leg: Point[] = [[0, 0], [0.018, 0], [0.026, 0.03], [0.018, 0.07], [0.028, 0.12], [0.03, 0.16], [0.02, 0.2], [0.027, 0.3], [0.03, 0.38], [0.03, 0.42], [0, 0.42]]
  for (const x of [-3.82, -2.98]) for (const z of [2.18, 2.82]) p.turned(m.timberWarm, x, 0, z, leg, 16)
  // A cup gone cold, and last week's paper on the shelf.
  p.turned(m.cream, -3.03, 0.48, 2.24, [[0, 0.004], [0.06, 0.006], [0.072, 0.014], [0.06, 0.012], [0.02, 0.008], [0.026, 0.016], [0.037, 0.06], [0.034, 0.06], [0.024, 0.02], [0, 0.018]], 26)
  p.turned(mat(0x3a2114, 0.2), -3.03, 0.48, 2.24, [[0, 0.046], [0.0325, 0.046]], 20)
  p.tube(m.cream, [[-2.994, 0.53, 2.24], [-2.972, 0.525, 2.24], [-2.974, 0.505, 2.24], [-2.999, 0.502, 2.24]], 0.0035, 14)
  p.box(m.paper, -3.7, -3.3, 0.152, 0.166, 2.3, 2.6, 0.003)
  p.box(m.cream, -3.66, -3.27, 0.166, 0.178, 2.33, 2.65, 0.003)
  return p.bake()
}

/** The diary, lying open. Its own pages, from the same photograph the notebook uses. */
export function openDiary(parent: Object3D): Group {
  const p = new Piece('diary', parent)
  const cover = mat(0x3a1f22, 0.7)
  const edge = mat(0xd9d0bb, 0.95)
  p.box(cover, -3.625, -3.175, 0.481, 0.489, 2.315, 2.685, 0.004)
  p.box(edge, -3.61, -3.4, 0.489, 0.505, 2.33, 2.67, 0.005)
  p.box(edge, -3.4, -3.19, 0.489, 0.502, 2.33, 2.67, 0.005)
  p.tube(cover, [[-3.4, 0.503, 2.34], [-3.395, 0.5065, 2.5], [-3.38, 0.504, 2.72], [-3.36, 0.483, 2.75]], 0.003, 16)
  const g = p.bake()
  const page = new MeshStandardMaterial({ map: texture('diary-page'), roughness: 0.95 })
  for (const [x, y] of [[-3.505, 0.5056], [-3.295, 0.5026]] as const) {
    const mesh = new Mesh(new PlaneGeometry(0.196, 0.325), page)
    mesh.rotation.x = -Math.PI / 2
    mesh.rotation.z = Math.PI
    mesh.position.set(x, y, 2.5)
    mesh.receiveShadow = true
    g.add(mesh)
  }
  return g
}

export function televisionSet(parent: Object3D, m: LodgeMaterials): Group {
  const p = new Piece('television', parent)
  const [x0, x1, z0, z1] = [-6.2, -5.52, 2.3, 2.9]
  p.box(m.timberWarm, x0, x1, 0.4, 1.0, z0, z1, 0.03, 4)
  p.box(m.black, x0 - 0.02, x0 + 0.25, 0.48, 0.92, z0 + 0.1, z1 - 0.1, 0.06, 4)
  p.box(m.black, x1 - 0.03, x1 + 0.012, 0.45, 0.95, z0 + 0.04, z1 - 0.04, 0.014, 3)
  // The tube bulges.
  const screen = new MeshPhysicalMaterial({ color: 0x1d2622, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 })
  p.cloth(screen, 16, 14, (u, v) => {
    const a = u * 2 - 1
    const b = v * 2 - 1
    // Rounded-off corners, and proud in the middle.
    const w = 0.2 * a * (1 - 0.05 * b * b)
    const h = 0.17 * b * (1 - 0.05 * a * a)
    return [x1 + 0.014 + 0.032 * (1 - a * a) * (1 - b * b) ** 0.6, 0.72 + h, 2.555 - w]
  }, [1, 1])
  for (const [y, r] of [[0.86, 0.02], [0.79, 0.02]] as const) p.rod(m.steel, [x1 + 0.01, y, z0 + 0.09], [x1 + 0.034, y, z0 + 0.09], r)
  for (let i = 0; i < 7; i += 1) p.box(m.timber, x1 + 0.01, x1 + 0.016, 0.5 + i * 0.026, 0.512 + i * 0.026, z0 + 0.06, z0 + 0.12, 0.002, 1)
  // Rabbit ears.
  p.turned(m.black, -5.88, 1.0, 2.6, [[0, 0], [0.06, 0], [0.06, 0.014], [0.02, 0.034], [0, 0.036]], 20)
  p.rod(m.steel, [-5.88, 1.03, 2.6], [-6.02, 1.56, 2.26], 0.004, 0.002)
  p.rod(m.steel, [-5.88, 1.03, 2.6], [-5.94, 1.56, 2.94], 0.004, 0.002)
  // Stand on splayed legs, with a shelf.
  p.box(m.timber, x0 + 0.02, x1 - 0.02, 0.36, 0.4, z0 + 0.02, z1 - 0.02, 0.01)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.rod(m.timber, [-5.86 + sx * 0.27, 0.37, 2.6 + sz * 0.23], [-5.86 + sx * 0.32, 0, 2.6 + sz * 0.27], 0.02, 0.012)
  p.tube(m.black, [[-6.2, 0.6, 2.6], [-6.4, 0.2, 2.6], [-6.42, 0.02, 2.4], [-6.44, 0.02, 1.7]], 0.006, 20)
  return p.bake()
}

export function standardLampPiece(parent: Object3D, m: LodgeMaterials): Group {
  const p = new Piece('standardLamp', parent)
  p.turned(m.timberWarm, -5.3, 0, 4.0, [[0, 0], [0.2, 0], [0.2, 0.02], [0.17, 0.045], [0.06, 0.07], [0.034, 0.11], [0.046, 0.15], [0.024, 0.2], [0.02, 0.6], [0.038, 0.66], [0.038, 0.7], [0.02, 0.76], [0.018, 1.32], [0.032, 1.36], [0.012, 1.4], [0.012, 1.62], [0, 1.62]], 24)
  p.rod(m.brass, [-5.3, 1.4, 4], [-5.3, 1.56, 4], 0.016)
  const shade: Point[] = [[0.27, 0], [0.272, 0.012], [0.22, 0.16], [0.165, 0.32], [0.165, 0.332]]
  p.turned(m.shade, -5.3, 1.46, 4.0, shade, 28)
  for (let i = 0; i < 48; i += 1) {
    const a = (i / 48) * Math.PI * 2
    p.rod(m.velvet, [-5.3 + Math.cos(a) * 0.268, 1.46, 4 + Math.sin(a) * 0.268], [-5.3 + Math.cos(a) * 0.268, 1.415, 4 + Math.sin(a) * 0.268], 0.004)
  }
  return p.bake()
}

export function parlourClutter(parent: Object3D, m: LodgeMaterials): void {
  // A worn rug under the table.
  const pile = surface('carpet-brown', 0.9, { roughness: 1, relief: 2.5, color: 0xd0605a })
  const border = surface('carpet-brown', 0.9, { roughness: 1, relief: 2.5, color: 0xb9a070 })
  const rug = new Piece('parlour.rug', parent)
  rug.box(border, -4.95, -2.3, 0.002, 0.014, 1.35, 3.72, 0.006)
  rug.box(pile, -4.8, -2.45, 0.004, 0.017, 1.5, 3.57, 0.004)
  rug.box(border, -4.6, -2.65, 0.006, 0.0185, 1.7, 3.37, 0.003)
  rug.box(pile, -4.54, -2.71, 0.008, 0.02, 1.76, 3.31, 0.003)
  rug.bake({ castShadow: false })

  // Sideboard.
  const p = new Piece('parlour.sideboard', parent)
  const [x0, x1, z0, z1] = [-4.3, -3.15, 4.68, 5.02]
  p.box(m.timberWarm, x0, x1, 0.1, 0.86, z0 + 0.02, z1, 0.01)
  p.box(m.timberWarm, x0 - 0.03, x1 + 0.03, 0.86, 0.895, z0 - 0.02, z1, 0.012, 4)
  for (let i = 0; i < 3; i += 1) {
    const a = x0 + 0.03 + i * 0.37
    p.box(m.timberWarm, a, a + 0.35, 0.68, 0.83, z0, z0 + 0.03, 0.01, 3)
    p.box(m.timberWarm, a, a + 0.35, 0.14, 0.65, z0, z0 + 0.03, 0.01, 3)
    p.box(m.timberWarm, a + 0.06, a + 0.29, 0.21, 0.58, z0 - 0.008, z0 + 0.01, 0.01, 3)
    p.ball(m.brass, a + 0.175, 0.755, z0 - 0.012, 0.014)
    p.ball(m.brass, a + 0.31, 0.42, z0 - 0.012, 0.012)
  }
  for (const x of [x0 + 0.05, x1 - 0.05]) for (const z of [z0 + 0.06, z1 - 0.05]) p.turned(m.timberWarm, x, 0, z, [[0, 0], [0.02, 0], [0.032, 0.05], [0.022, 0.1], [0, 0.1]], 12)
  // Mantel clock, vase of dead roses, stack of books.
  p.box(m.timber, -3.95, -3.5, 0.895, 0.94, 4.76, 4.94, 0.01)
  p.rod(m.timber, [-3.725, 1.06, 4.76], [-3.725, 1.06, 4.92], 0.13)
  p.rod(m.paper, [-3.725, 1.06, 4.764], [-3.725, 1.06, 4.752], 0.09)
  p.rod(m.black, [-3.725, 1.06, 4.75], [-3.69, 1.1, 4.75], 0.004)
  p.rod(m.black, [-3.725, 1.06, 4.748], [-3.745, 0.99, 4.748], 0.003)
  p.turned(m.cream, -4.16, 0.895, 4.85, [[0, 0], [0.04, 0], [0.066, 0.07], [0.06, 0.14], [0.03, 0.19], [0.042, 0.22], [0.034, 0.215], [0.02, 0.18]], 22)
  const stem = mat(0x5b5a34, 0.9)
  const rose = mat(0x5a2a26, 0.9)
  for (let i = 0; i < 7; i += 1) {
    const a = i * 2.4
    const r = 0.06 + (i % 3) * 0.03
    const top: V3 = [-4.16 + Math.cos(a) * r, 1.3 + (i % 4) * 0.035, 4.85 + Math.sin(a) * r * 0.6]
    p.tube(stem, [[-4.16, 1.08, 4.85], [-4.16 + Math.cos(a) * r * 0.4, 1.22, 4.85], top], 0.003, 8)
    p.ball(rose, top[0], top[1], top[2], 0.024, 0.85)
  }
  const spines = [0x6b2c28, 0x2f4238, 0x8a7340, 0x34364a]
  spines.forEach((c, i) => p.box(mat(c, 0.85), -3.38, -3.2 + (i % 2) * 0.01, 0.896 + i * 0.03, 0.924 + i * 0.03, 4.74, 4.92, 0.003))
  // Built facing the street, then stood against the outside wall.
  const g = p.bake()
  g.rotation.y = -Math.PI / 2
  g.position.set(-1.46, 0, 4.825)
}

// === Hall and stairs ===

export function stairFlight(parent: Object3D, m: LodgeMaterials, o: { treads: number; rise: number; going: number; x0: number; edge: number; z0: number; railTreads: number }): void {
  const carpet = surface('carpet-brown', 0.9, { roughness: 1, relief: 2.5, color: 0xd9837a })
  const { rise, going, x0, edge, z0 } = o
  // Three treads to a piece: the camera fades what it is close to, and must
  // never take the whole flight from under him.
  let steps = new Piece('flight.steps', parent)
  for (let n = 1; n <= o.treads; n += 1) {
    if (n > 1 && n % 3 === 1) {
      steps.bake()
      steps = new Piece('flight.steps', parent)
    }
    const p = steps
    const top = n * rise
    const z = z0 + (n - 1) * going
    p.box(m.timber, x0, edge, top - rise, top - 0.03, z, z + going, 0.002, 1)
    p.box(m.timberWarm, x0, edge + 0.03, top - 0.032, top, z - 0.028, z + going, 0.012, 3)
    p.box(carpet, x0 + 0.22, edge - 0.22, top - 0.002, top + 0.012, z - 0.036, z + going, 0.006, 2)
    p.box(carpet, x0 + 0.22, edge - 0.22, top - rise + 0.01, top, z - 0.036, z - 0.002, 0.006, 1)
    p.rod(m.brass, [x0 + 0.17, top - rise + 0.022, z - 0.034], [edge - 0.17, top - rise + 0.022, z - 0.034], 0.007)
  }
  steps.bake()
  const p = new Piece('flight.rail', parent)
  const spindle = (h: number): Point[] => [[0, 0], [0.017, 0], [0.017, 0.1], [0.011, 0.12], [0.019, 0.15], [0.012, 0.18], [0.021, 0.34], [0.015, h * 0.6], [0.01, h * 0.75], [0.018, h * 0.8], [0.011, h * 0.83], [0.016, h - 0.06], [0.016, h], [0, h]]
  for (let n = 3; n <= o.railTreads; n += 1) {
    for (const f of [0.25, 0.75]) p.turned(m.timberWarm, edge, n * rise, z0 + (n - 1 + f) * going, spindle(0.84 + (f - 0.25) * rise), 10)
  }
  // Rail, a moulded grip, raking with the flight.
  const from: V3 = [edge, 2 * rise + 0.92, z0 + 1.2 * going]
  const to: V3 = [edge, o.railTreads * rise + 0.92, z0 + (o.railTreads - 0.4) * going]
  p.rod(m.timberWarm, from, to, 0.036)
  p.rod(m.timberWarm, [from[0], from[1] - 0.035, from[2]], [to[0], to[1] - 0.035, to[2]], 0.024)
  const newel = (y: number, h: number, z: number): void => {
    p.box(m.timberWarm, edge - 0.055, edge + 0.055, y, y + 0.34, z - 0.055, z + 0.055, 0.008)
    p.turned(m.timberWarm, edge, y + 0.34, z, [[0.045, 0], [0.05, 0.02], [0.034, 0.05], [0.046, 0.2], [0.034, h - 0.72], [0.05, h - 0.68], [0.045, h - 0.66]], 20)
    p.box(m.timberWarm, edge - 0.052, edge + 0.052, y + h - 0.34, y + h - 0.08, z - 0.052, z + 0.052, 0.008)
    p.turned(m.timberWarm, edge, y + h - 0.08, z, [[0.075, 0], [0.08, 0.015], [0.07, 0.03], [0.03, 0.045], [0.05, 0.08], [0.056, 0.115], [0.04, 0.15], [0, 0.165]], 22)
  }
  newel(0, 1.3, z0 + 0.6)
  newel(o.railTreads * rise, 1.14, z0 + o.railTreads * going - 0.03)
  p.bake()

  // Balustrade round the well upstairs.
  const u = new Piece('landing.balustrade', parent)
  const zEnd = z0 + o.railTreads * going
  for (let z = z0 + 0.12; z < zEnd - 0.1; z += 0.13) u.turned(m.timberWarm, edge + 0.01, F1, z, spindle(0.92), 10)
  u.rod(m.timberWarm, [edge + 0.01, F1 + 0.95, z0 - 0.02], [edge + 0.01, F1 + 0.95, zEnd], 0.036)
  u.box(m.timberWarm, edge - 0.03, edge + 0.05, F1, F1 + 0.03, z0, zEnd, 0.006)
  u.bake({ storey: 1 })
}

export function hallClutter(parent: Object3D, m: LodgeMaterials): void {
  const p = new Piece('hall.stand', parent)
  // Hall stand: mirror, hooks and a shelf, against the right-hand wall.
  const x = HALL_X1 - INT
  p.box(m.timberWarm, x - 0.05, x - 0.022, 0.2, 2.05, 0.55, 1.45, 0.008)
  p.box(m.timberWarm, x - 0.24, x - 0.022, 0.74, 0.78, 0.55, 1.45, 0.01, 3)
  for (const z of [0.6, 1.4]) p.turned(m.timberWarm, x - 0.2, 0, z, [[0, 0], [0.02, 0], [0.028, 0.04], [0.016, 0.1], [0.024, 0.4], [0.016, 0.66], [0.026, 0.74], [0, 0.74]], 14)
  const mirror = new MeshPhysicalMaterial({ color: 0x8d9a98, roughness: 0.04, metalness: 0.9 })
  p.box(mirror, x - 0.058, x - 0.05, 1.06, 1.74, 0.76, 1.24, 0.003, 1)
  for (const z of [0.64, 1.36]) for (const y of [1.2, 1.62]) p.tube(m.brass, [[x - 0.05, y, z], [x - 0.13, y - 0.02, z], [x - 0.15, y + 0.05, z]], 0.007, 12)
  // A coat someone left behind.
  const wool = mat(0x3d3a35, 0.98)
  wool.side = DoubleSide
  p.cloth(wool, 20, 16, (u, v) => {
    const a = u * Math.PI * 2
    const y = 1.58 - v * 0.86
    const w = 0.07 + v * 0.1 + Math.sin(a * 5) * 0.012 * v
    return [x - 0.14 + Math.cos(a) * w * 0.55, y + Math.sin(a) * 0.01, 0.64 + Math.sin(a) * w]
  }, [1, 1])
  p.bake({ storey: 0, wall: EAST })

  const runner = new Piece('hall.runner', parent)
  const pile = surface('carpet-brown', 0.9, { roughness: 1, relief: 2.5, color: 0xd9837a })
  const border = surface('carpet-brown', 0.9, { roughness: 1, relief: 2.5, color: 0xb9a070 })
  runner.box(border, -0.62, 0.62, 0.001, 0.01, 0.2, 5.0, 0.004)
  runner.box(pile, -0.54, 0.54, 0.002, 0.012, 0.28, 4.92, 0.003)
  runner.box(border, 0.15, 1.25, 0.001, 0.01, 5.3, 10.2, 0.004)
  runner.box(pile, 0.22, 1.18, 0.002, 0.012, 5.38, 10.12, 0.003)
  runner.bake({ castShadow: false })
}

/** A pendant on a flex: enamel or fluted glass. Lit, but it casts no light of its own. */
export function pendant(parent: Object3D, m: LodgeMaterials, x: number, z: number, ceiling: number, drop: number, storey: 0 | 1): void {
  const p = new Piece('pendant', parent)
  const y = ceiling - drop
  p.turned(m.plaster, x, ceiling, z, [[0, -0.05], [0.05, -0.045], [0.12, -0.02], [0.2, -0.012], [0.22, 0]], 28)
  p.rod(m.black, [x, ceiling - 0.03, z], [x, y + 0.16, z], 0.005)
  p.turned(m.brass, x, y + 0.1, z, [[0.04, 0], [0.042, 0.02], [0.02, 0.05], [0.012, 0.08], [0, 0.08]], 18)
  p.turned(m.shade, x, y - 0.05, z, [[0.2, 0], [0.21, 0.01], [0.17, 0.07], [0.09, 0.12], [0.042, 0.155]], 28)
  p.ball(m.shade, x, y + 0.02, z, 0.045)
  p.bake({ castShadow: false, storey })
}

// === Kitchen ===

export function kitchenFittings(parent: Object3D, m: LodgeMaterials): { counter: Group; sink: Group; stove: Group; fridge: Group; table: Group } {
  const cupboard = mat(0x8fa08d, 0.62)
  const top = mat(0xc9bfa4, 0.38)
  const counter = new Piece('kitchenCounter', parent)
  // Carcass, broken where the sink bowl hangs and the stove stands.
  counter.box(cupboard, 5.8, 6.38, 0.09, 0.86, 5.45, 8.42, 0.004, 1)
  counter.box(cupboard, 5.8, 6.38, 0.09, 0.86, 9.18, 9.85, 0.004, 1)
  counter.box(m.black, 5.86, 6.38, 0, 0.09, 5.45, 9.85, 0.002, 1)
  for (const [z0, z1] of [[5.4, 6.98], [7.52, 8.43], [9.17, 9.9]] as const) counter.box(top, 5.74, 6.4, 0.86, 0.92, z0, z1, 0.012, 3)
  counter.box(top, 5.74, 5.93, 0.86, 0.92, 6.96, 7.54, 0.012, 3)
  counter.box(top, 6.24, 6.4, 0.86, 0.92, 6.96, 7.54, 0.012, 3)
  counter.box(m.steel, 5.734, 5.745, 0.872, 0.908, 5.4, 8.43, 0.003, 1)
  for (const z of [5.48, 6.07, 6.66, 7.25, 7.84, 9.22]) {
    const w = 0.56
    counter.box(cupboard, 5.775, 5.8, 0.7, 0.84, z, z + w, 0.006, 2)
    counter.box(cupboard, 5.775, 5.8, 0.12, 0.68, z, z + w, 0.006, 2)
    counter.box(cupboard, 5.768, 5.78, 0.19, 0.61, z + 0.07, z + w - 0.07, 0.006, 2)
    counter.tube(m.steel, [[5.776, 0.77, z + 0.21], [5.752, 0.77, z + 0.23], [5.752, 0.77, z + 0.33], [5.776, 0.77, z + 0.35]], 0.006, 12)
    counter.tube(m.steel, [[5.77, 0.56, z + 0.5], [5.748, 0.55, z + 0.5], [5.748, 0.47, z + 0.5], [5.77, 0.46, z + 0.5]], 0.006, 12)
  }
  // Shelf of canisters over the bench, and things left out on it.
  counter.box(m.timberWarm, 6.14, 6.38, 1.86, 1.89, 5.5, 6.75, 0.006)
  for (const z of [5.6, 6.65]) counter.tube(m.steel, [[6.375, 1.62, z], [6.3, 1.7, z], [6.18, 1.85, z]], 0.008, 10)
  const tin = [0x9b3b2d, 0xc9a24a, 0x5a7a72, 0xded5c0, 0x9b3b2d]
  tin.forEach((c, i) => {
    const h = 0.2 - i * 0.018
    counter.turned(mat(c, 0.45), 6.26, 1.89, 5.62 + i * 0.2, [[0, 0], [0.066, 0], [0.066, h], [0.069, h + 0.004], [0.069, h + 0.024], [0, h + 0.03]], 22)
  })
  counter.box(m.timberWarm, 6.05, 6.3, 0.92, 0.945, 5.6, 5.98, 0.008)
  counter.turned(mat(0xa8763e, 0.8), 6.17, 0.945, 5.79, [[0, 0], [0.07, 0.005], [0.088, 0.04], [0.07, 0.085], [0.03, 0.1], [0, 0.102]], 20)
  const kitchenCounter = counter.bake()

  const s = new Piece('kitchenSink', parent)
  s.box(m.cream, 5.915, 5.935, 0.74, 0.93, 6.955, 7.545, 0.008)
  s.box(m.cream, 6.235, 6.255, 0.74, 0.93, 6.955, 7.545, 0.008)
  s.box(m.cream, 5.915, 6.255, 0.74, 0.93, 6.955, 6.975, 0.008)
  s.box(m.cream, 5.915, 6.255, 0.74, 0.93, 7.525, 7.545, 0.008)
  s.box(m.cream, 5.915, 6.255, 0.73, 0.75, 6.955, 7.545, 0.008)
  s.turned(m.steel, 6.085, 0.75, 7.25, [[0, 0.002], [0.026, 0.003], [0.03, 0]], 18)
  s.tube(m.steel, [[6.33, 0.92, 7.25], [6.33, 1.14, 7.25], [6.27, 1.22, 7.25], [6.17, 1.2, 7.25], [6.15, 1.12, 7.25]], 0.013, 32)
  for (const z of [7.12, 7.38]) {
    s.turned(m.steel, 6.33, 0.92, z, [[0, 0], [0.022, 0], [0.016, 0.02], [0.014, 0.06], [0, 0.064]], 16)
    s.rod(m.steel, [6.298, 0.985, z], [6.362, 0.985, z], 0.007)
    s.rod(m.steel, [6.33, 0.985, z - 0.032], [6.33, 0.985, z + 0.032], 0.007)
  }
  // Draining rack with two plates and a mug.
  for (let i = 0; i < 9; i += 1) s.tube(m.steel, [[5.98, 0.935, 7.6 + i * 0.045], [6.0, 0.99, 7.6 + i * 0.045], [6.22, 0.99, 7.6 + i * 0.045], [6.24, 0.935, 7.6 + i * 0.045]], 0.0028, 14)
  for (const z of [7.67, 7.76]) s.rod(m.cream, [6.11, 1.05, z], [6.11, 1.052, z + 0.012], 0.105)
  const sink = s.bake()

  const v = new Piece('kitchenStove', parent)
  const enamel = mat(0xe6dfcb, 0.32)
  v.box(enamel, 5.76, 6.37, 0.06, 0.92, 8.44, 9.16, 0.014, 3)
  v.box(m.black, 5.75, 5.768, 0.2, 0.66, 8.52, 9.08, 0.012, 3)
  v.box(m.glass, 5.744, 5.752, 0.28, 0.56, 8.6, 9.0, 0.004, 1)
  v.rod(m.steel, [5.715, 0.69, 8.54], [5.715, 0.69, 9.06], 0.011)
  for (const z of [8.56, 9.04]) v.rod(m.steel, [5.715, 0.69, z], [5.76, 0.69, z], 0.008)
  for (let i = 0; i < 5; i += 1) v.turned(m.black, 5.79, 0.915, 8.55 + i * 0.125, [[0, 0], [0.024, 0], [0.02, 0.024], [0, 0.026]], 16)
  v.box(enamel, 6.32, 6.38, 0.92, 1.14, 8.44, 9.16, 0.014, 3)
  for (const [bx, bz, r] of [[5.94, 8.64, 0.085], [6.2, 8.64, 0.07], [5.94, 8.98, 0.07], [6.2, 8.98, 0.085]] as const) {
    v.turned(m.steel, bx, 0.918, bz, [[r + 0.024, 0.006], [r + 0.02, 0.01], [r + 0.006, 0.004], [0, 0.002]], 28)
    const coil: V3[] = []
    for (let i = 0; i <= 70; i += 1) {
      const t = i / 70
      coil.push([bx + Math.cos(t * 22) * r * (0.22 + 0.78 * t), 0.932, bz + Math.sin(t * 22) * r * (0.22 + 0.78 * t)])
    }
    v.tube(m.black, coil, 0.0068, 150)
  }
  // Kettle.
  v.turned(m.steel, 6.2, 0.94, 8.98, [[0, 0], [0.085, 0], [0.096, 0.02], [0.09, 0.08], [0.062, 0.125], [0.034, 0.14], [0.03, 0.15], [0.01, 0.155], [0.012, 0.175], [0, 0.178]], 26)
  v.tube(m.steel, [[6.12, 0.99, 8.95], [6.07, 1.03, 8.93], [6.04, 1.07, 8.92]], 0.014, 12)
  v.tube(m.black, [[6.14, 1.05, 8.96], [6.15, 1.15, 8.965], [6.25, 1.15, 8.995], [6.26, 1.05, 9.0]], 0.009, 18)
  const stove = v.bake()

  const f = new Piece('kitchenFridge', parent)
  f.box(enamel, 5.8, 6.37, 0.05, 1.56, 9.96, 10.44, 0.055, 6)
  f.box(enamel, 5.745, 5.81, 0.1, 1.12, 9.965, 10.435, 0.04, 6)
  f.box(enamel, 5.745, 5.81, 1.14, 1.54, 9.965, 10.435, 0.04, 6)
  for (const [y0, y1] of [[0.86, 1.06], [1.18, 1.34]] as const) f.tube(m.steel, [[5.748, y0, 10.02], [5.71, y0 + 0.02, 10.02], [5.71, y1 - 0.02, 10.02], [5.748, y1, 10.02]], 0.01, 18)
  for (const [y, z, c] of [[1.4, 10.2, 0xb03a30], [1.44, 10.32, 0x3c6b8a], [0.9, 10.3, 0xc9a24a]] as const) f.box(mat(c, 0.5), 5.738, 5.746, y, y + 0.03, z, z + 0.03, 0.004)
  f.box(m.paper, 5.741, 5.7435, 1.26, 1.41, 10.16, 10.27, 0.001, 1)
  f.box(m.black, 5.86, 6.3, 0, 0.06, 10, 10.4, 0.01)
  const fridge = f.bake()

  const t = new Piece('kitchenTable', parent)
  const laminate = mat(0xb8b49c, 0.3)
  t.box(laminate, 2.98, 4.22, 0.742, 0.78, 7.38, 8.42, 0.012, 3)
  t.box(m.steel, 2.972, 4.228, 0.748, 0.774, 7.372, 8.428, 0.008, 2)
  t.box(laminate, 3.1, 4.1, 0.67, 0.742, 7.5, 8.3, 0.006)
  for (const x of [3.09, 4.11]) for (const z of [7.49, 8.31]) t.rod(m.steel, [x, 0.72, z], [x + (x > 3.6 ? 0.04 : -0.04), 0, z + (z > 7.9 ? 0.04 : -0.04)], 0.017, 0.013)
  // Salt, sauce, a folded tea towel.
  for (const [x, c] of [[3.5, 0xe6dfcb], [3.57, 0x5c5648]] as const) t.turned(mat(c, 0.4), x, 0.78, 7.86, [[0, 0], [0.02, 0], [0.022, 0.05], [0.014, 0.068], [0, 0.072]], 16)
  t.turned(mat(0x9b2f22, 0.35), 3.64, 0.78, 7.9, [[0, 0], [0.032, 0], [0.033, 0.13], [0.014, 0.17], [0.016, 0.2], [0, 0.205]], 18)
  t.box(mat(0x8aa0a5, 0.95), 3.86, 4.08, 0.78, 0.792, 7.6, 7.86, 0.006, 3)
  // Chrome and vinyl chairs.
  const vinyl = mat(0x7a3b30, 0.42)
  for (const cx of [3.3, 3.95]) {
    const cz = 8.8
    t.box(vinyl, cx - 0.2, cx + 0.2, 0.43, 0.48, cz - 0.2, cz + 0.2, 0.024, 4)
    t.box(vinyl, cx - 0.18, cx + 0.18, 0.66, 0.92, cz + 0.17, cz + 0.205, 0.018, 4)
    for (const sx of [-1, 1]) {
      t.tube(m.steel, [[cx + sx * 0.19, 0, cz - 0.2], [cx + sx * 0.18, 0.4, cz - 0.18], [cx + sx * 0.18, 0.43, cz - 0.1], [cx + sx * 0.18, 0.43, cz + 0.14], [cx + sx * 0.18, 0.5, cz + 0.19], [cx + sx * 0.17, 0.9, cz + 0.215]], 0.011, 36)
      t.rod(m.steel, [cx + sx * 0.18, 0.43, cz + 0.1], [cx + sx * 0.2, 0, cz + 0.22], 0.011)
    }
  }
  const table = t.bake()

  // Pantry cupboard on the reception wall.
  const c = new Piece('kitchen.pantry', parent)
  const [pz0, pz1] = [ROOM_BACK + INT, ROOM_BACK + INT + 0.56]
  c.box(cupboard, 1.98, 3.12, 0.06, 1.88, pz0, pz1, 0.008)
  c.box(cupboard, 1.94, 3.16, 1.86, 1.92, pz0, pz1 + 0.05, 0.016, 3)
  c.box(m.black, 2.02, 3.08, 0, 0.06, pz0, pz1 - 0.03, 0.004, 1)
  for (const [a, b, k] of [[2.0, 2.54, 2.49], [2.56, 3.1, 2.61]] as const) {
    c.box(cupboard, a, b, 0.1, 1.84, pz1, pz1 + 0.022, 0.006)
    for (const [y0, y1] of [[0.18, 0.88], [0.98, 1.76]] as const) c.box(cupboard, a + 0.07, b - 0.07, y0, y1, pz1 + 0.01, pz1 + 0.034, 0.012, 3)
    c.ball(m.steel, k, 0.94, pz1 + 0.04, 0.016)
  }
  c.bake()
  return { counter: kitchenCounter, sink, stove, fridge, table }
}
