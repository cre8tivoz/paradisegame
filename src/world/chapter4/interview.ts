import { type Box3, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type Object3D, PlaneGeometry, PointLight } from 'three'
import { painted } from '../../materials/painted.ts'
import type { LodgeMaterials } from '../chapter1/groundFloor.ts'
import { panelDoor } from '../chapter1/joinery.ts'
import { wallClock, folders } from '../chapter2/fittings.ts'
import { buildRoom, OUT } from '../chapter2/room.ts'
import { noticeTexture } from '../chapter3/bank-art.ts'
import type { WalkableRegion } from '../collision.ts'
import { Piece } from '../detail.ts'
import { aabb, mat, tagStorey } from '../kit.ts'

/**
 * The interview room at St Kilda Police Station. Painted brick, one tube, a
 * table bolted to the floor and a tape recorder with two decks. No window.
 */

export interface Interview {
  readonly group: Group
  readonly solids: Box3[]
  readonly floors: WalkableRegion[]
  readonly inside: Box3
  readonly props: Record<'recorder' | 'mirror' | 'clock' | 'notice' | 'chair' | 'radiator' | 'door' | 'cup', Object3D>
  /** The reels turn and the light stays on. */
  update(delta: number): void
}

const [X0, X1, Z0, Z1, H] = [-3.1, 3.1, -2.5, 2.7, 2.9]
const DOOR = { a: -1.95, b: -0.95, y1: 2.1 } as const
const TABLE = { x0: -0.92, x1: 0.92, z0: 0.12, z1: 0.88, y: 0.75 } as const
/** Where the chair on the far side of the table is, and so whoever is on it. */
export const SEAT_AT = [0.12, 0, 1.3] as const

export function buildInterview(m: LodgeMaterials): Interview {
  const group = new Group()
  group.name = 'interview'
  const solids: Box3[] = []
  const floors: WalkableRegion[] = []

  const brick = (top: string, joint: string): MeshStandardMaterial =>
    painted(512, 1.2, (c, s, random) => {
      c.fillStyle = joint
      c.fillRect(0, 0, s, s)
      const rows = 14
      for (let r = 0; r < rows; r += 1) {
        for (let i = -1; i < 5; i += 1) {
          const w = s / 5
          const x = i * w + (r % 2) * (w / 2)
          c.globalAlpha = 0.9 + random() * 0.1
          c.fillStyle = top
          c.fillRect(x + 2, (r * s) / rows + 2, w - 4, s / rows - 4)
          c.globalAlpha = 0.05 + random() * 0.07
          c.fillStyle = random() > 0.5 ? '#ffffff' : '#20261f'
          c.fillRect(x + 2, (r * s) / rows + 2, w - 4, s / rows - 4)
        }
      }
      c.globalAlpha = 1
    }, { roughness: 0.62, relief: 0.35 })
  const cream = brick('#cfc9b2', '#b9b39c')
  const lino = painted(512, 1.2, (c, s, random) => {
    c.fillStyle = '#59635c'
    c.fillRect(0, 0, s, s)
    for (let i = 0; i < 2600; i += 1) {
      c.fillStyle = random() > 0.5 ? 'rgba(210,214,200,.13)' : 'rgba(16,22,18,.18)'
      c.fillRect(random() * s, random() * s, 1 + random() * 5, 1 + random() * 3)
    }
    c.strokeStyle = 'rgba(20,26,22,.5)'
    c.strokeRect(0, 0, s, s)
  }, { roughness: 0.4, relief: 0.1 })
  const green = mat(0x4b5f54, 0.55)
  const overhead = mat(0xcac8b8, 0.95)
  const steel = mat(0x8d9490, 0.35, 0.7)
  const frameSteel = mat(0x3a403d, 0.45, 0.5)
  const laminate = mat(0xb9ab8d, 0.4)
  const vinyl = mat(0x5b3b2c, 0.55)
  const black = mat(0x1d1e1f, 0.5)

  buildRoom(group, solids, floors, {
    x0: X0, x1: X1, z0: Z0, z1: Z1, height: H, thick: 0.2,
    outside: m.painted, lining: cream, boards: lino, overhead,
    trim: { skirting: green, rail: cream, plaster: overhead, dado: { material: green, height: 1.05 } },
    holes: [{ side: 'right', a: DOOR.a, b: DOOR.b, y0: -0.12, y1: DOOR.y1 }],
    tread: 'floorboard',
  })

  // === Door, painted steel with a wired pane ===
  const door = new Group()
  door.name = 'interview.door'
  door.position.set(X1 + 0.02, 0, DOOR.a)
  door.rotation.y = -Math.PI / 2
  const leaf = new Piece('interview.door.leaf', door)
  panelDoor(leaf, green, steel, DOOR.b - DOOR.a, DOOR.y1, m.glass)
  leaf.bake({ storey: 0, wall: OUT.right })
  group.add(door)
  const frame = new Piece('interview.door.frame', group)
  for (const z of [DOOR.a - 0.09, DOOR.b]) frame.box(frameSteel, X1 - 0.05, X1 + 0.02, 0, DOOR.y1 + 0.09, z, z + 0.09, 0.008, 2)
  frame.box(frameSteel, X1 - 0.052, X1 + 0.02, DOOR.y1, DOOR.y1 + 0.1, DOOR.a - 0.1, DOOR.b + 0.1, 0.008, 2)
  frame.bake({ storey: 0, wall: OUT.right })
  solids.push(aabb(X1 - 0.02, X1 + 0.2, 0, 2.2, DOOR.a, DOOR.b))

  // === The table, bolted down ===
  const { x0, x1, z0, z1, y } = TABLE
  const table = new Piece('interview.table', group)
  table.box(laminate, x0, x1, y - 0.032, y, z0, z1, 0.012, 3)
  table.box(black, x0 - 0.004, x1 + 0.004, y - 0.026, y - 0.006, z0 - 0.004, z1 + 0.004, 0.008, 2)
  for (const x of [x0 + 0.1, x1 - 0.1]) {
    for (const z of [z0 + 0.09, z1 - 0.09]) {
      table.rod(steel, [x, 0.01, z], [x, y - 0.03, z], 0.021)
      table.rod(steel, [x, 0, z], [x, 0.012, z], 0.055)
      for (const a of [0.8, 3.9]) table.ball(steel, x + Math.cos(a) * 0.038, 0.014, z + Math.sin(a) * 0.038, 0.008, 0.6)
    }
    table.rod(steel, [x, 0.2, z0 + 0.09], [x, 0.2, z1 - 0.09], 0.012)
  }
  table.rod(steel, [x0 + 0.1, 0.2, (z0 + z1) / 2], [x1 - 0.1, 0.2, (z0 + z1) / 2], 0.012)
  // A manila folder, a pad and a pen on Miller's side; an ashtray nobody has used.
  folders(table, 0.52, y, 0.3, 3, 0.4)
  table.box(m.paper, 0.0, 0.2, y, y + 0.012, 0.2, 0.47, 0.002, 1)
  for (let i = 0; i < 8; i += 1) table.box(mat(0x39425e, 0.9), 0.02, 0.17 - ((i * 5) % 4) * 0.02, y + 0.012, y + 0.0126, 0.23 + i * 0.026, 0.233 + i * 0.026, 0, 1)
  table.rod(black, [0.23, y + 0.006, 0.24], [0.27, y + 0.006, 0.37], 0.005)
  table.turned(steel, 0.74, y, 0.62, [[0, 0.004], [0.05, 0.004], [0.062, 0.022], [0.056, 0.022], [0.046, 0.009], [0, 0.009]], 22)
  table.bake()
  solids.push(aabb(x0, x1, 0, 0.8, z0, z1))

  // === The recorder: two decks, so there is a copy for each side ===
  const recorder = new Piece('interview.recorder', group)
  const [rx, rz] = [-0.56, 0.42]
  recorder.box(black, rx - 0.24, rx + 0.24, y, y + 0.13, rz - 0.15, rz + 0.15, 0.012, 3)
  recorder.box(steel, rx - 0.23, rx + 0.23, y + 0.128, y + 0.134, rz - 0.14, rz + 0.14, 0.004, 1)
  const smoked = new MeshPhysicalMaterial({ color: 0x20262a, transparent: true, opacity: 0.55, roughness: 0.08, clearcoat: 1 })
  for (const s of [-1, 1]) {
    recorder.box(black, rx + s * 0.11 - 0.085, rx + s * 0.11 + 0.085, y + 0.133, y + 0.138, rz - 0.03, rz + 0.1, 0.003, 1)
    recorder.box(mat(0xd9cfb4, 0.7), rx + s * 0.11 - 0.06, rx + s * 0.11 + 0.06, y + 0.138, y + 0.142, rz - 0.005, rz + 0.075, 0.003, 1)
    recorder.box(smoked, rx + s * 0.11 - 0.085, rx + s * 0.11 + 0.085, y + 0.152, y + 0.156, rz - 0.03, rz + 0.1, 0.003, 1)
    for (let i = 0; i < 5; i += 1) recorder.box(i === 0 ? mat(0xb23a2c, 0.5) : steel, rx + s * 0.11 - 0.08 + i * 0.033, rx + s * 0.11 - 0.053 + i * 0.033, y + 0.133, y + 0.146, rz - 0.12, rz - 0.08, 0.003, 2)
  }
  recorder.ball(new MeshStandardMaterial({ color: 0xff4030, emissive: 0xff2a18, emissiveIntensity: 2.4 }), rx + 0.205, y + 0.137, rz - 0.055, 0.007)
  recorder.turned(black, -0.18, y, 0.66, [[0, 0], [0.045, 0], [0.045, 0.008], [0.012, 0.018], [0, 0.018]], 20)
  recorder.tube(steel, [[-0.18, y + 0.015, 0.66], [-0.18, y + 0.1, 0.66], [-0.16, y + 0.16, 0.7], [-0.14, y + 0.18, 0.76]], 0.005, 18)
  recorder.rod(black, [-0.145, y + 0.176, 0.745], [-0.12, y + 0.194, 0.8], 0.014)
  recorder.tube(black, [[-0.2, y + 0.006, 0.66], [-0.3, y + 0.006, 0.72], [-0.38, y + 0.006, 0.66], [-0.42, y + 0.02, 0.57]], 0.004, 22)
  const recorderGroup = recorder.bake()
  const reels: Mesh[] = []
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      const reel = new Piece('reel', recorderGroup)
      reel.rod(black, [0, 0, 0], [0, 0.004, 0], 0.017)
      for (let i = 0; i < 3; i += 1) reel.box(m.paper, -0.002, 0.002, 0.003, 0.006, 0.006, 0.014, 0, 1)
      const turning = reel.bake({ castShadow: false })
      turning.position.set(rx + s * 0.11 + k * 0.03, y + 0.142, rz + 0.035)
      turning.traverse((o) => { if ((o as Mesh).isMesh) reels.push(o as Mesh) })
    }
  }

  const cup = new Piece('interview.cup', group)
  cup.turned(mat(0xf0ede4, 0.7), 0.36, y, 0.72, [[0, 0.003], [0.026, 0], [0.037, 0.085], [0.039, 0.087], [0.034, 0.085], [0.028, 0.03], [0, 0.03]], 24)
  cup.turned(mat(0x4a2f1d, 0.25), 0.36, y, 0.72, [[0, 0.068], [0.033, 0.068]], 20)
  const cupGroup = cup.bake()

  // === Chairs ===
  const chair = (x: number, z: number, turn: number): Group => {
    const p = new Piece('interview.chair', group)
    p.box(vinyl, -0.21, 0.21, 0.43, 0.475, -0.2, 0.22, 0.02, 4)
    p.box(vinyl, -0.2, 0.2, 0.6, 0.86, -0.245, -0.215, 0.014, 3)
    for (const s of [-1, 1]) {
      p.tube(steel, [[s * 0.2, 0.01, 0.23], [s * 0.2, 0.42, 0.2], [s * 0.2, 0.425, -0.18], [s * 0.2, 0.01, -0.24]], 0.011, 30)
      p.tube(steel, [[s * 0.2, 0.425, -0.18], [s * 0.2, 0.6, -0.225], [s * 0.2, 0.85, -0.255]], 0.011, 14)
    }
    const holder = p.bake()
    holder.position.set(x, 0, z)
    holder.rotation.y = turn
    return holder
  }
  chair(SEAT_AT[0], SEAT_AT[2], Math.PI)
  const spare = chair(1.02, 1.42, Math.PI + 0.32)
  chair(-0.34, -0.34, 0.2)
  solids.push(aabb(SEAT_AT[0] - 0.32, SEAT_AT[0] + 0.32, 0, 1.4, 0.88, 1.62), aabb(0.76, 1.28, 0, 0.9, 1.15, 1.7), aabb(-0.58, -0.1, 0, 0.9, -0.62, 0.0))

  // === The mirror ===
  const mirror = new Piece('interview.mirror', group)
  const [ma, mb, my0, my1] = [-0.9, 1.1, 1.12, 2.12]
  mirror.box(new MeshPhysicalMaterial({ color: 0x55636a, roughness: 0.06, metalness: 0.95, envMapIntensity: 1.4 }), X0 + 0.012, X0 + 0.02, my0, my1, ma, mb, 0, 1)
  for (const [a, b, c, d] of [[ma - 0.05, mb + 0.05, my0 - 0.05, my0], [ma - 0.05, mb + 0.05, my1, my1 + 0.05], [ma - 0.05, ma, my0, my1], [mb, mb + 0.05, my0, my1]] as const) mirror.box(frameSteel, X0 + 0.01, X0 + 0.04, c, d, a, b, 0.005, 2)
  const mirrorGroup = mirror.bake({ castShadow: false, storey: 0, wall: OUT.left })

  // === Back wall ===
  const clock = wallClock(group, 'interview.clock', m, frameSteel, -0.95, 2.12, Z1 - 0.012, 1, 0.17)
  clock.set(10, 40)
  const notice = new Group()
  notice.name = 'interview.notice'
  group.add(notice)
  for (const [text, x, yy, w] of [['THIS INTERVIEW IS TAPED', 1.35, 1.92, 0.86], ['NO SMOKING', 1.35, 1.6, 0.5]] as const) {
    const plate = new Mesh(new PlaneGeometry(w, w * 0.303), new MeshStandardMaterial({ map: noticeTexture(text, '#e9e4d2', text === 'NO SMOKING' ? '#a3271c' : '#1f2e3d', text === 'NO SMOKING' ? 62 : 32), roughness: 0.6 }))
    plate.position.set(x, yy, Z1 - 0.02)
    plate.rotation.y = Math.PI
    notice.add(tagStorey(plate, 0, 'wall', OUT.back))
  }
  const bars = mat(0xc9c4b0, 0.5)
  const radiator = new Piece('interview.radiator', group)
  for (let i = 0; i < 12; i += 1) radiator.box(bars, -2.55 + i * 0.095, -2.475 + i * 0.095, 0.16, 0.82, Z1 - 0.17, Z1 - 0.06, 0.022, 3)
  radiator.rod(steel, [-2.62, 0.2, Z1 - 0.11], [-1.36, 0.2, Z1 - 0.11], 0.014)
  radiator.tube(steel, [[-2.62, 0.2, Z1 - 0.11], [-2.7, 0.2, Z1 - 0.11], [-2.72, 0.14, Z1 - 0.11], [-2.72, 0, Z1 - 0.11]], 0.014, 14)
  const radiatorGroup = radiator.bake()
  solids.push(aabb(-2.76, -1.34, 0, 0.9, Z1 - 0.2, Z1))
  // A panic strip along the wall by the door.
  const fittings = new Piece('interview.fittings', group)
  fittings.box(mat(0xa53226, 0.5), X1 - 0.03, X1 - 0.014, 1.12, 1.16, -0.75, 2.2, 0.006, 2)
  fittings.box(mat(0xd8d2c0, 0.6), X1 - 0.03, X1 - 0.014, 1.2, 1.32, -0.68, -0.6, 0.006, 2)
  fittings.bake({ castShadow: false, storey: 0, wall: OUT.right })
  const bin = new Piece('interview.bin', group)
  bin.turned(frameSteel, 2.7, 0, 2.3, [[0, 0], [0.12, 0], [0.155, 0.32], [0.16, 0.325], [0.15, 0.32], [0.115, 0.02], [0, 0.02]], 24)
  bin.ball(m.paper, 2.68, 0.2, 2.31, 0.05, 0.8)
  bin.bake()
  solids.push(aabb(2.52, 2.88, 0, 0.5, 2.12, 2.48))

  // === One tube in a cage ===
  const light = new Piece('interview.light', group)
  const glow = new MeshStandardMaterial({ color: 0xf6ffee, emissive: 0xecfff0, emissiveIntensity: 2.2 })
  light.box(mat(0xd8d6c8, 0.6), -0.68, 0.68, H - 0.07, H - 0.002, 0.33, 0.51, 0.01, 2)
  light.rod(glow, [-0.62, H - 0.1, 0.42], [0.62, H - 0.1, 0.42], 0.018)
  for (let i = 0; i < 8; i += 1) light.tube(steel, [[-0.6 + i * 0.171, H - 0.06, 0.32], [-0.6 + i * 0.171, H - 0.14, 0.36], [-0.6 + i * 0.171, H - 0.14, 0.48], [-0.6 + i * 0.171, H - 0.06, 0.52]], 0.004, 12)
  light.bake({ castShadow: false, storey: 0 })
  const lamp = new PointLight(0xf0f6e2, 9, 8, 1.5)
  lamp.position.set(0, 2.45, 0.42)
  group.add(lamp)

  return {
    group, solids, floors,
    inside: aabb(X0, X1, -2, 12, Z0, Z1),
    props: { recorder: recorderGroup, mirror: mirrorGroup, clock: clock.group, notice, chair: spare, radiator: radiatorGroup, door, cup: cupGroup },
    update(delta) {
      for (const reel of reels) reel.rotation.y -= delta * 1.6
    },
  }
}
