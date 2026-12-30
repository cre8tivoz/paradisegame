import { type Box3, BufferGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Group, type Material, MeshPhysicalMaterial, type MeshStandardMaterial, type Object3D, Shape, Vector3 } from 'three'
import { canvasTexture } from '../chapter2/canvas.ts'
import { Piece, surface } from '../detail.ts'
import { ceiling, floor, mat, wall } from '../kit.ts'
import { DOOR_HEIGHT, FIRST_CEILING, FIRST_FLOOR, HALL_X1, LODGE_RIGHT } from '../layout.ts'
import type { LodgeMaterials } from './groundFloor.ts'
import { dressWall, panelDoor, type Trim } from './joinery.ts'

/**
 * The rest of the house: rooms Miller never goes into, but which show when the
 * lodge is cut open. A laundry behind the parlour, and upstairs an empty front
 * room, the shared bathroom, and Room 3.
 */

const F = FIRST_FLOOR
const H = FIRST_CEILING
const LEFT = -6.5
const RIGHT = LODGE_RIGHT
const FRONT = -0.1
const BACK = 10.5
/** The hall side of the walls, as the lodge builds them. */
const FRONT_ROOM_X1 = -0.46
const STAIR_WALL_X = -1.84
const PARTITION = [5.05, 5.19] as const
const CEIL_GROUND = 3.2

const NORTH = new Vector3(0, 0, -1)
const SOUTH = new Vector3(0, 0, 1)
const EAST = new Vector3(1, 0, 0)
const WEST = new Vector3(-1, 0, 0)

interface Plan {
  readonly name: string
  readonly storey: 0 | 1
  readonly x0: number
  readonly x1: number
  readonly z0: number
  readonly z1: number
  readonly y: number
  readonly top: number
  readonly paper: MeshStandardMaterial
  readonly trim: Trim
  /** Tiles up to this height, in place of paper. */
  readonly tiles?: { readonly material: MeshStandardMaterial; readonly height: number }
}

/** Paper the four walls and run the mouldings round. */
function line(parent: Object3D, plan: Plan): void {
  const none: Box3[] = []
  const { x0, x1, z0, z1, y, top, storey, paper, trim, tiles, name } = plan
  const T = 0.012
  const sides = [
    [x0, x0 + T, z0, z1, WEST, [x0 + T, z0], [x0 + T, z1], [1, 0]],
    [x1 - T, x1, z0, z1, EAST, [x1 - T, z0], [x1 - T, z1], [-1, 0]],
    [x0, x1, z0, z0 + T, NORTH, [x0, z0 + T], [x1, z0 + T], [0, 1]],
    [x0, x1, z1 - T, z1, SOUTH, [x0, z1 - T], [x1, z1 - T], [0, -1]],
  ] as const
  sides.forEach(([a, b, c, d, normal, from, to, out], i) => {
    const split = tiles === undefined ? y : y + tiles.height
    if (tiles !== undefined) wall(parent, none, tiles.material, a, b, y, split, c, d, normal, storey).castShadow = false
    wall(parent, none, paper, a, b, split, top, c, d, normal, storey).castShadow = false
    const p = new Piece(`${name}.trim.${i}`, parent)
    dressWall(p, trim, from, to, out, y, top)
    p.bake({ castShadow: false, storey, wall: normal })
  })
}

/** Small square tiles with dark grout, and the odd cracked one. */
function tileWork(size: number, light: string, dark: string, chequered: boolean): MeshStandardMaterial {
  const texture = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#6f6a5e'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 4; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        c.fillStyle = chequered && (i + j) % 2 === 1 ? dark : light
        c.fillRect(i * 64 + 2, j * 64 + 2, 60, 60)
        c.fillStyle = `rgba(70,50,25,${0.03 + ((i * 7 + j * 5) % 4) * 0.022})`
        c.fillRect(i * 64 + 2, j * 64 + 2, 60, 60)
      }
    }
    c.strokeStyle = 'rgba(50,40,30,.5)'
    c.beginPath()
    c.moveTo(70, 66)
    c.lineTo(92, 88)
    c.lineTo(96, 122)
    c.stroke()
  })
  texture.wrapS = texture.wrapT = 1000
  texture.repeat.setScalar(1 / (size * 4))
  const material = mat(0xffffff, 0.32)
  material.map = texture
  material.userData.metres = true
  return material
}

function ironBed(parent: Object3D, name: string, m: LodgeMaterials, cover: Material | null, at: readonly [number, number, number], turn: number, storey: 0 | 1 = 1): void {
  const p = new Piece(name, parent)
  const iron = mat(0x33302c, 0.55, 0.45)
  const ticking = tickingCloth()
  const [w, l] = [0.92, 1.95]
  for (const [z, h] of [[0, 1.05], [l, 0.76]] as const) {
    p.tube(iron, [[0, 0, z], [0, h - 0.14, z], [0.1, h - 0.02, z], [0.24, h, z], [w - 0.24, h, z], [w - 0.1, h - 0.02, z], [w, h - 0.14, z], [w, 0, z]], 0.018, 48)
    p.rod(iron, [0, 0.36, z], [w, 0.36, z], 0.012)
    for (let i = 1; i < 6; i += 1) p.rod(iron, [(i * w) / 6, 0.36, z], [(i * w) / 6, h - (i === 1 || i === 5 ? 0.03 : 0.004), z], 0.0075)
  }
  for (const x of [0.02, w - 0.02]) p.box(iron, x - 0.015, x + 0.015, 0.28, 0.33, 0, l, 0.004)
  p.box(ticking, 0.03, w - 0.03, 0.32, 0.5, 0.04, l - 0.04, 0.06, 5)
  if (cover !== null) {
    p.box(cover, 0.012, w - 0.012, 0.3, 0.53, 0.52, l - 0.03, 0.05, 5)
    p.box(m.cream, 0.014, w - 0.014, 0.36, 0.54, 0.46, 0.62, 0.04, 4)
    p.box(m.cream, 0.14, w - 0.14, 0.48, 0.62, 0.07, 0.43, 0.07, 6)
  } else {
    // Stripped, blankets folded at the foot.
    p.box(ticking, 0.16, w - 0.16, 0.49, 0.6, 0.08, 0.42, 0.055, 5)
    p.box(mat(0x7c7466, 1), 0.18, w - 0.2, 0.5, 0.58, 1.42, 1.82, 0.03, 4)
    p.box(mat(0x8f5148, 1), 0.2, w - 0.23, 0.575, 0.64, 1.44, 1.8, 0.03, 4)
  }
  p.group.position.set(...at)
  p.group.rotation.y = turn
  p.bake({ storey })
}

function tickingCloth(): MeshStandardMaterial {
  const texture = canvasTexture(64, 64, (c) => {
    c.fillStyle = '#d8d1bd'
    c.fillRect(0, 0, 64, 64)
    c.fillStyle = '#6b7688'
    for (let x = 4; x < 64; x += 16) {
      c.fillRect(x, 0, 3, 64)
      c.fillRect(x + 6, 0, 1, 64)
    }
    c.fillStyle = 'rgba(120,90,40,.18)'
    c.fillRect(20, 26, 30, 22)
  })
  texture.wrapS = texture.wrapT = 1000
  texture.repeat.setScalar(5)
  const material = mat(0xffffff, 0.98)
  material.map = texture
  material.userData.metres = true
  return material
}

function wardrobe(parent: Object3D, name: string, m: LodgeMaterials, x: number, z: number, out: 1 | -1): void {
  const p = new Piece(name, parent)
  const [w, d, h] = [1.05, 0.52, 1.92]
  const front = out > 0 ? z + d : z - d
  const [z0, z1] = [Math.min(z, front), Math.max(z, front)]
  p.box(m.timberWarm, x, x + w, F + 0.1, F + h, z0, z1, 0.01)
  p.box(m.timber, x - 0.03, x + w + 0.03, F + h, F + h + 0.07, z0 - 0.02, z1 + 0.03, 0.02, 3)
  p.box(m.timber, x - 0.02, x + w + 0.02, F, F + 0.13, z0, z1 + 0.01, 0.01)
  for (const [a, b] of [[x + 0.03, x + w / 2 - 0.006], [x + w / 2 + 0.006, x + w - 0.03]] as const) {
    p.box(m.timberWarm, a, b, F + 0.16, F + h - 0.04, front - 0.012, front + 0.018, 0.008)
    p.box(m.timber, a + 0.08, b - 0.08, F + 0.28, F + h - 0.16, front - 0.01, front + 0.026, 0.012)
  }
  for (const s of [-1, 1]) p.ball(m.brass, x + w / 2 + s * 0.045, F + 1.02, front + out * 0.032, 0.014)
  p.bake({ storey: 1 })
}

/** Heavy curtains, drawn, behind the windows of the front room. */
function drawnCurtains(parent: Object3D, m: LodgeMaterials, x0: number, x1: number, z: number): void {
  const p = new Piece('room2.curtains', parent)
  const cloth = m.velvet.clone()
  cloth.color.set(0x7d7448)
  cloth.side = DoubleSide
  p.rod(m.brass, [x0 - 0.18, F + 2.42, z + 0.07], [x1 + 0.18, F + 2.42, z + 0.07], 0.014)
  const half = (x1 - x0) / 2 + 0.1
  for (const start of [x0 - 0.12, x0 - 0.12 + half + 0.02]) {
    p.cloth(cloth, 44, 10, (u, v) => [start + u * half, F + 2.4 - v * 1.72, z + 0.07 + Math.sin(u * 44) * (0.022 + v * 0.012)], [1, 1])
  }
  p.bake({ storey: 1, wall: NORTH, castShadow: false })
}

function laundry(parent: Object3D, m: LodgeMaterials): void {
  const group = new Group()
  group.name = 'laundry'
  parent.add(group)
  const [x0, x1, z0, z1] = [LEFT, STAIR_WALL_X, PARTITION[1], BACK]
  const concrete = mat(0x8f8a7e, 0.95)
  floor(group, tileWork(0.24, '#a39478', '#5d4b3c', true), x0, x1, -0.09, 0.005, z0, z1, 0).receiveShadow = true
  ceiling(group, m.plaster, x0, x1, CEIL_GROUND, CEIL_GROUND + 0.09, z0, z1, 0)
  line(group, { name: 'laundry', storey: 0, x0, x1, z0, z1, y: 0, top: CEIL_GROUND, paper: m.painted, trim: { skirting: m.timber, rail: m.timber, plaster: m.plaster, dado: { material: mat(0x7f8a74, 0.75), height: 1.1 } } })

  // Twin concrete troughs under the taps, against the back wall.
  const wash = new Piece('laundry.troughs', group)
  for (const x of [-6.1, -5.44]) {
    wash.box(concrete, x, x + 0.62, 0.42, 0.5, 9.88, 10.44, 0.02, 3)
    wash.box(concrete, x, x + 0.06, 0.42, 0.94, 9.88, 10.44, 0.015, 3)
    wash.box(concrete, x + 0.56, x + 0.62, 0.42, 0.94, 9.88, 10.44, 0.015, 3)
    wash.box(concrete, x, x + 0.62, 0.42, 0.94, 9.88, 9.94, 0.015, 3)
    wash.box(concrete, x, x + 0.62, 0.42, 0.98, 10.38, 10.46, 0.015, 3)
    wash.tube(m.brass, [[x + 0.31, 1.22, 10.46], [x + 0.31, 1.22, 10.34], [x + 0.31, 1.18, 10.3], [x + 0.31, 1.12, 10.3]], 0.014, 16)
    wash.rod(m.brass, [x + 0.26, 1.27, 10.4], [x + 0.36, 1.27, 10.4], 0.008)
  }
  for (const x of [-6.02, -4.94]) wash.box(concrete, x - 0.05, x + 0.05, 0, 0.44, 9.96, 10.38, 0.01)
  wash.bake({ storey: 0 })

  // The twin tub, lid up.
  const tub = new Piece('laundry.machine', group)
  const enamel = mat(0xe4e2d8, 0.28)
  tub.box(enamel, -4.5, -3.66, 0.06, 0.92, 9.9, 10.42, 0.03, 4)
  tub.box(m.steel, -4.48, -3.68, 0.9, 0.93, 9.92, 10.3, 0.01)
  tub.box(enamel, -4.5, -3.66, 0.92, 1.06, 10.3, 10.42, 0.02, 3)
  for (const x of [-4.3, -4.08, -3.86]) tub.turned(m.black, x, 0.985, 10.3, [[0, -0.02], [0.03, -0.02], [0.03, 0.02], [0, 0.02]], 16)
  tub.box(enamel, -4.46, -4.06, 0.93, 1.42, 10.24, 10.265, 0.01)
  tub.box(m.black, -4.46, -3.7, 0, 0.06, 9.94, 10.38, 0.005)
  tub.bake({ storey: 0 })

  // Slatted shelves of linen along the outside wall.
  const shelves = new Piece('laundry.shelves', group)
  const linens = [0xd9d3c2, 0xc9bfa6, 0x9fae9f, 0xb58d84, 0xd7cdb6].map((c) => mat(c, 1))
  for (const z of [6.0, 7.1, 8.2]) for (const x of [-6.46, -6.06]) shelves.box(m.timber, x, x + 0.045, 0, 1.92, z - 0.022, z + 0.022, 0.004)
  for (const y of [0.3, 0.84, 1.38, 1.88]) {
    shelves.box(m.timberWarm, -6.47, -6.01, y, y + 0.026, 5.97, 8.23, 0.005)
    if (y > 1.8) continue
    for (let i = 0; i < 5; i += 1) {
      if ((i + Math.round(y * 10)) % 4 === 3) continue
      const z = 6.06 + i * 0.43
      const high = 2 + ((i * 3 + Math.round(y * 7)) % 3)
      for (let n = 0; n < high; n += 1) shelves.box(linens[(i + n + Math.round(y * 5)) % 5]!, -6.4 + (n % 2) * 0.012, -6.06, y + 0.028 + n * 0.062, y + 0.086 + n * 0.062, z, z + 0.35 - (n % 2) * 0.014, 0.026, 3)
    }
  }
  shelves.bake({ storey: 0 })

  // Ironing board, the iron on its heel, and a basket on the floor.
  const board = new Piece('laundry.board', group)
  board.box(mat(0xb9b2a0, 1), -4.4, -3.05, 0.86, 0.9, 7.5, 7.84, 0.02, 3)
  board.turned(mat(0xb9b2a0, 1), -3.05, 0.86, 7.67, [[0, 0], [0.165, 0], [0.17, 0.02], [0.165, 0.04], [0, 0.04]], 26)
  for (const s of [-1, 1]) {
    board.rod(m.steel, [-4.2, 0.02, 7.67 + s * 0.13], [-3.3, 0.86, 7.67 + s * 0.06], 0.011)
    board.rod(m.steel, [-3.3, 0.02, 7.67 + s * 0.13], [-4.2, 0.86, 7.67 + s * 0.06], 0.011)
  }
  board.box(m.steel, -4.27, -4.23, 0.9, 1.13, 7.61, 7.73, 0.012, 3)
  board.box(m.black, -4.22, -4.14, 0.94, 1.1, 7.645, 7.695, 0.02, 3)
  board.box(linens[0]!, -3.85, -3.3, 0.895, 0.93, 7.46, 7.88, 0.014, 3)
  board.bake({ storey: 0 })
  const basket = new Piece('laundry.basket', group)
  const cane = mat(0xa07a48, 0.9)
  cane.side = DoubleSide
  basket.turned(cane, -2.75, 0.005, 8.75, [[0, 0.01], [0.24, 0.01], [0.3, 0.3], [0.32, 0.31], [0.3, 0.33], [0.28, 0.3], [0.22, 0.03]], 30)
  for (const [dx, dz, i] of [[-0.08, 0.04, 0], [0.1, -0.05, 3], [0.02, 0.1, 4], [0.04, -0.12, 1]] as const) basket.ball(linens[i]!, -2.75 + dx, 0.25 + i * 0.01, 8.75 + dz, 0.15, 0.6)
  basket.bake({ storey: 0 })

  // Sheets on a line across the room.
  const sheets = new Piece('laundry.line', group)
  const cotton = mat(0xddd8ca, 1)
  cotton.side = DoubleSide
  sheets.tube(m.paper, [[-6.45, 2.32, 9.2], [-4.2, 2.22, 9.2], [-1.88, 2.32, 9.2]], 0.005, 20)
  for (const [a, b, drop] of [[-5.9, -4.5, 1.35], [-4.35, -3.4, 0.9]] as const) {
    sheets.cloth(cotton, 26, 12, (u, v) => [a + (b - a) * u, 2.25 - v * drop + Math.sin(u * 3.1) * -0.015, 9.2 + Math.sin(u * 17 + v * 2) * 0.03 * (0.3 + v)], [1, 1])
  }
  sheets.bake({ storey: 0 })
}

function frontRoom(parent: Object3D, m: LodgeMaterials): void {
  const group = new Group()
  group.name = 'room2'
  parent.add(group)
  const [x0, x1, z0, z1] = [LEFT, FRONT_ROOM_X1, FRONT, PARTITION[0]]
  const boards = surface('floorboards-oak', [1.9, 1.9], { roughness: 0.62, relief: 0.6, color: 0xb39a7a })
  const paper = surface('wallpaper-floral', 1.4, { roughness: 0.94, relief: 0.3, color: 0xc6cdb8 })
  floor(group, boards, x0, x1, F - 0.12, F + 0.002, z0, z1 + 0.14, 1).receiveShadow = true
  ceiling(group, m.plaster, x0, x1, H - 0.01, H + 0.08, z0, z1, 1)
  line(group, { name: 'room2', storey: 1, x0, x1, z0, z1, y: F, top: H, paper, trim: { skirting: m.timber, rail: m.timber, plaster: m.plaster } })
  drawnCurtains(group, m, -5.9, -4.8, z0)
  drawnCurtains(group, m, -3.6, -2.5, z0)
  ironBed(group, 'room2.bed', m, null, [-6.4, F, 1.7], Math.PI / 2)
  ironBed(group, 'room2.bed.far', m, null, [-6.4, F, 4.4], Math.PI / 2)
  wardrobe(group, 'room2.wardrobe', m, -2.6, z1 - 0.03, -1)
  const bits = new Piece('room2.bits', group)
  // Bedside, a chair with a case on it, a rug rolled against the wall.
  bits.box(m.timberWarm, -6.42, -6.0, F + 0.08, F + 0.6, 2.35, 2.75, 0.01)
  bits.box(m.timber, -6.44, -5.97, F + 0.59, F + 0.62, 2.32, 2.78, 0.008)
  bits.ball(m.brass, -5.99, F + 0.45, 2.55, 0.013)
  for (const [x, z] of [[-1.55, 1.2], [-1.17, 1.2], [-1.55, 1.58], [-1.17, 1.58]] as const) bits.rod(m.timber, [x, F, z], [x, F + (x < -1.3 ? 0.45 : 0.92), z], 0.016)
  bits.box(m.timberWarm, -1.58, -1.14, F + 0.44, F + 0.47, 1.17, 1.61, 0.012, 3)
  for (const y of [0.62, 0.76, 0.9]) bits.box(m.timber, -1.182, -1.162, F + y - 0.03, F + y + 0.03, 1.2, 1.58, 0.008)
  bits.box(mat(0x6a4a30, 0.7), -1.57, -1.27, F + 0.47, F + 0.89, 1.1, 1.68, 0.03, 3)
  bits.rod(m.brass, [-1.58, F + 0.7, 1.25], [-1.58, F + 0.7, 1.29], 0.02)
  bits.rod(surface('carpet-brown', 0.9, { roughness: 1, relief: 2, color: 0x9a6a58 }), [-4.6, F + 0.1, 4.86], [-2.95, F + 0.1, 4.86], 0.1)
  bits.box(surface('carpet-brown', 0.9, { roughness: 1, relief: 2, color: 0x70604e }), -4.2, -2.2, F + 0.003, F + 0.012, 1.4, 3.3, 0.004, 1)
  bits.bake({ storey: 1 })
}

function bathroom(parent: Object3D, m: LodgeMaterials): void {
  const group = new Group()
  group.name = 'bathroom'
  parent.add(group)
  const [x0, x1, z0, z1] = [LEFT, STAIR_WALL_X, PARTITION[1], BACK]
  const none: Box3[] = []
  // Between it and the front room.
  wall(group, none, m.hallPaper, LEFT, -0.32, F, H, PARTITION[0], PARTITION[1], SOUTH, 1)
  floor(group, tileWork(0.2, '#cfc8b4', '#3d4540', true), x0, x1, F - 0.12, F + 0.002, z0, z1, 1).receiveShadow = true
  ceiling(group, m.plaster, x0, x1, H - 0.01, H + 0.08, z0, z1, 1)
  line(group, { name: 'bathroom', storey: 1, x0, x1, z0, z1, y: F, top: H, paper: mat(0xa9b3a0, 0.8), trim: { skirting: m.cream, rail: m.cream, plaster: m.plaster }, tiles: { material: tileWork(0.15, '#dcdccc', '#dcdccc', false), height: 1.35 } })

  const china = mat(0xeeece3, 0.14)
  const bath = new Piece('bathroom.bath', group)
  // Cast-iron tub on feet: an oval, rolled at the rim.
  const inside = mat(0xe6e2d2, 0.2)
  inside.side = DoubleSide
  const [cx, cz, rx, rz] = [-5.95, 8.9, 0.36, 0.8]
  const oval = (u: number, r: number, y: number): readonly [number, number, number] => {
    const a = u * Math.PI * 2
    const flat = (n: number): number => Math.sign(n) * Math.abs(n) ** 0.72
    return [cx + flat(Math.cos(a)) * rx * r, F + y, cz + flat(Math.sin(a)) * rz * r]
  }
  bath.cloth(china, 48, 10, (u, v) => oval(u, 1.02 - 0.24 * v ** 2.2, 0.6 - v * 0.46), [2, 1])
  bath.cloth(inside, 48, 10, (u, v) => oval(u, 0.95 - 0.26 * v ** 2.4, 0.6 - v * 0.36), [2, 1])
  bath.cloth(inside, 48, 4, (u, v) => oval(u, 0.69 * (1 - v) + 0.001, 0.24), [2, 1])
  bath.tube(china, Array.from({ length: 33 }, (_, i) => oval(i / 32, 1, 0.605)), 0.026, 96, false)
  for (const [dx, dz] of [[-0.24, -0.56], [0.24, -0.56], [-0.24, 0.56], [0.24, 0.56]] as const) bath.tube(m.brass, [[cx + dx, F + 0.2, cz + dz], [cx + dx * 1.35, F + 0.12, cz + dz], [cx + dx * 1.15, F + 0.03, cz + dz], [cx + dx * 1.4, F + 0.015, cz + dz]], 0.024, 14)
  for (const s of [-1, 1]) bath.tube(m.steel, [[cx + s * 0.1, F, 9.78], [cx + s * 0.1, F + 0.7, 9.78], [cx + s * 0.1, F + 0.76, 9.7], [cx + s * 0.1, F + 0.7, 9.63]], 0.013, 24)
  bath.bake({ storey: 1 })

  const basin = new Piece('bathroom.basin', group)
  basin.box(china, -4.72, -4.12, F + 0.74, F + 0.84, 10.02, 10.47, 0.04, 5)
  basin.turned(china, -4.42, F, 10.27, [[0, 0], [0.13, 0], [0.12, 0.04], [0.075, 0.12], [0.07, 0.6], [0.14, 0.74]], 28)
  basin.turned(mat(0xb9b8b0, 0.3), -4.42, F + 0.84, 10.22, [[0.17, 0.004], [0.13, -0.012], [0.03, -0.03], [0, -0.032]], 30)
  for (const s of [-1, 1]) basin.tube(m.steel, [[-4.42 + s * 0.16, F + 0.84, 10.42], [-4.42 + s * 0.16, F + 0.92, 10.42], [-4.42 + s * 0.16, F + 0.93, 10.34]], 0.011, 14)
  basin.bake({ storey: 1 })
  const mirror = new Piece('bathroom.mirror', group)
  mirror.box(m.cream, -4.78, -4.06, F + 1.22, F + 1.98, 10.43, 10.484, 0.01)
  mirror.box(new MeshPhysicalMaterial({ color: 0x9aa5a3, roughness: 0.06, metalness: 0.9 }), -4.73, -4.11, F + 1.27, F + 1.93, 10.424, 10.44, 0, 1)
  mirror.bake({ storey: 1, wall: SOUTH, castShadow: false })

  const pan = new Piece('bathroom.toilet', group)
  pan.turned(china, -2.9, F, 9.95, [[0, 0], [0.14, 0], [0.13, 0.06], [0.1, 0.18], [0.17, 0.34], [0.2, 0.39], [0.2, 0.41]], 30)
  pan.turned(m.timber, -2.9, F + 0.41, 9.95, [[0, 0.012], [0.19, 0.012], [0.215, 0.008], [0.215, 0.028], [0.19, 0.034], [0, 0.034]], 32)
  pan.box(china, -3.14, -2.66, F + 1.55, F + 1.88, 10.28, 10.48, 0.03, 4)
  pan.rod(m.steel, [-2.9, F + 0.36, 10.4], [-2.9, F + 1.56, 10.4], 0.02)
  pan.tube(m.brass, [[-2.68, F + 1.8, 10.34], [-2.6, F + 1.78, 10.34], [-2.6, F + 1.2, 10.34]], 0.004, 14)
  pan.ball(m.timberWarm, -2.6, F + 1.17, 10.34, 0.022, 1.4)
  pan.bake({ storey: 1 })

  const towels = new Piece('bathroom.towels', group)
  const towel = mat(0x9a6f63, 1)
  towel.side = DoubleSide
  towels.rod(m.steel, [-1.92, F + 1.12, 6.9], [-1.92, F + 1.12, 7.9], 0.01)
  towels.cloth(towel, 12, 12, (u, v) => [-1.935 - 0.015 * Math.sin(u * 14), F + 1.13 - v * 0.62, 7.05 + u * 0.44], [0.4, 0.6])
  towels.bake({ storey: 1, wall: EAST, castShadow: false })
  const mats = new Piece('bathroom.floor', group)
  mats.box(mat(0x8a9a8c, 1), -5.4, -4.9, F + 0.003, F + 0.02, 8.5, 9.3, 0.008, 2)
  // Chair with a dressing gown over it.
  for (const [x, z] of [[-5.9, 5.7], [-5.52, 5.7], [-5.9, 6.08], [-5.52, 6.08]] as const) mats.rod(m.cream, [x, F, z], [x, F + (z < 5.8 ? 0.92 : 0.45), z], 0.016)
  mats.box(m.cream, -5.93, -5.49, F + 0.44, F + 0.47, 5.67, 6.11, 0.012, 3)
  for (const y of [0.62, 0.9]) mats.box(m.cream, -5.9, -5.52, F + y - 0.03, F + y + 0.03, 5.69, 5.71, 0.006)
  mats.bake({ storey: 1 })
}

function roomThree(parent: Object3D, m: LodgeMaterials): void {
  const group = new Group()
  group.name = 'room3'
  parent.add(group)
  const [x0, x1, z0, z1] = [HALL_X1, RIGHT, PARTITION[1], 7.21]
  const boards = surface('floorboards-oak', [1.9, 1.9], { roughness: 0.6, relief: 0.6, color: 0xb0967a })
  const paper = surface('wallpaper-floral', 1.2, { roughness: 0.94, relief: 0.3, color: 0xc2a88c })
  floor(group, boards, x0, x1, F - 0.12, F + 0.002, 5.05, 7.35, 1).receiveShadow = true
  ceiling(group, m.plaster, x0, x1, H - 0.01, H + 0.08, z0, z1, 1)
  line(group, { name: 'room3', storey: 1, x0, x1, z0, z1, y: F, top: H, paper, trim: { skirting: m.timber, rail: m.timber, plaster: m.plaster } })
  ironBed(group, 'room3.bed', m, surface('carpet-brown', 0.7, { roughness: 1, relief: 1.2, color: 0x7f8f9f }), [6.3, F, 5.28], -Math.PI / 2)
  const bits = new Piece('room3.bits', group)
  bits.box(m.timberWarm, 5.98, 6.36, F + 0.06, F + 0.56, 6.32, 6.68, 0.01)
  bits.box(m.timber, 5.95, 6.375, F + 0.55, F + 0.58, 6.29, 6.71, 0.01)
  bits.turned(m.brass, 6.18, F + 0.58, 6.5, [[0, 0], [0.06, 0], [0.055, 0.015], [0.014, 0.03], [0.012, 0.19], [0, 0.19]], 20)
  bits.turned(m.shade, 6.18, F + 0.72, 6.5, [[0.115, 0], [0.118, 0.004], [0.066, 0.13]], 24)
  bits.box(surface('carpet-brown', 0.9, { roughness: 1, relief: 2, color: 0x80584c }), 2.9, 4.9, F + 0.003, F + 0.012, 6.25, 7.0, 0.004, 1)
  // Tea chests, never unpacked.
  const ply = surface('floorboards-oak', [1.2, 1.2], { roughness: 0.85, relief: 0.3, color: 0xc9a878 })
  for (const [x, y, z, turn] of [[2.05, 0, 5.3, 0], [2.08, 0.5, 5.33, 0.02], [2.68, 0, 5.32, 0.03]] as const) {
    bits.box(ply, x + turn, x + 0.5 + turn, F + y, F + y + 0.49, z, z + 0.46, 0.006)
    for (const ex of [0, 0.488]) bits.box(m.steel, x + turn + ex - 0.004, x + turn + ex + 0.016, F + y, F + y + 0.492, z - 0.003, z + 0.012, 0.001, 1)
  }
  bits.bake({ storey: 1 })
  // It has had a door on the hall side all along.
  const door = new Piece('room3.door.inside', group)
  panelDoor(door, m.timberWarm, m.brass, 0.9, DOOR_HEIGHT)
  door.group.position.set(HALL_X1 + 0.034, F, 6.0)
  door.group.rotation.y = -Math.PI / 2
  door.bake({ storey: 1, wall: WEST, castShadow: false })
}

/** Close in the triangle under the flight, so the stairs stand on something. */
export function underStairs(parent: Object3D, m: LodgeMaterials, o: { treads: number; rise: number; going: number; x0: number; edge: number; z0: number }): void {
  const run = o.treads * o.going
  const height = (o.treads - 1) * o.rise
  const triangle = new Shape()
  triangle.moveTo(o.going * 1.05, 0)
  triangle.lineTo(run, 0)
  triangle.lineTo(run, height)
  triangle.closePath()
  const width = o.edge - 0.035 - (o.x0 - 0.02)
  const solid = new ExtrudeGeometry(triangle, { depth: width, bevelEnabled: false })
  // Drawn in (z, y) and pushed out along x.
  solid.rotateY(-Math.PI / 2)
  solid.translate(o.edge - 0.035, 0, o.z0)
  const p = new Piece('flight.under', parent)
  p.add(m.timber, solid)
  // Panels down the passage side: a rail under the string, a skirting, stiles.
  const face = o.edge - 0.035
  const slope = o.rise / o.going
  p.box(m.timber, face, face + 0.022, 0, 0.18, o.z0 + 0.7, o.z0 + run, 0.006)
  for (let z = 1.3; z < run - 0.1; z += 0.72) p.box(m.timber, face, face + 0.016, 0.16, slope * (z - o.going * 1.05) - 0.03, o.z0 + z, o.z0 + z + 0.08, 0.004)
  const strip = new BufferGeometry()
  const [a, b] = [0.62, run - 0.02]
  const y = (z: number): number => slope * (z - o.going * 1.05)
  const X = face + 0.018
  const quad = [[X, y(a) - 0.12, a], [X, y(b) - 0.12, b], [X, y(b), b], [X, y(a), a]].map(([qx, qy, qz]) => [qx!, qy!, qz! + o.z0])
  const lower = quad.slice(0, 2).map(([qx, qy, qz]) => [qx! - 0.018, qy!, qz!])
  const faces = [quad[0]!, quad[2]!, quad[1]!, quad[0]!, quad[3]!, quad[2]!, quad[0]!, quad[1]!, lower[1]!, quad[0]!, lower[1]!, lower[0]!]
  strip.setAttribute('position', new Float32BufferAttribute(faces.flat(), 3))
  strip.computeVertexNormals()
  strip.setAttribute('uv', new Float32BufferAttribute(new Float32Array(faces.length * 2), 2))
  p.add(m.timber, strip)
  p.bake({ storey: 0 })
}

export function spareRooms(parent: Object3D, m: LodgeMaterials): void {
  laundry(parent, m)
  frontRoom(parent, m)
  bathroom(parent, m)
  roomThree(parent, m)
}
