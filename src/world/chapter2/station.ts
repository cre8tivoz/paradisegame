import { type Box3, CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, PlaneGeometry, PointLight, SRGBColorSpace } from 'three'
import { asset } from '../../core/asset.ts'
import { POLICE } from '../../materials/palette.ts'
import { painted } from '../../materials/painted.ts'
import { texture } from '../../materials/textures.ts'
import type { LodgeMaterials } from '../chapter1/groundFloor.ts'
import { panelDoor } from '../chapter1/joinery.ts'
import type { WalkableRegion } from '../collision.ts'
import { Piece, surface } from '../detail.ts'
import { aabb, mat, tagStorey } from '../kit.ts'
import { blindMaterial, deskPhone, filingCabinets, folders, hangingCoat, outlook, pedestalDesk, sash, swivelChair, venetian, wallClock } from './fittings.ts'
import { buildRoom, OUT, picture } from './room.ts'
import { morningTexture, nightTexture, printoutTexture, signTexture } from './station-art.ts'

/**
 * St Kilda Police Station, the squad room. Miller's desk faces the room with
 * the terminal on it; Moretti's is alongside. Night at first, then morning.
 */

export type TerminalStage = 0 | 1 | 2 | 3

export interface Station {
  readonly group: Group
  readonly solids: Box3[]
  readonly floors: WalkableRegion[]
  readonly inside: Box3
  readonly props: Record<'terminal' | 'complaint' | 'files' | 'board' | 'window' | 'printer' | 'clock' | 'door', Object3D>
  setTerminalStage(stage: TerminalStage): void
  setMorning(morning: boolean): void
  update(elapsed: number): void
}

const [X0, X1, Z0, Z1, H] = [-5.4, 5.4, -3.4, 3.8, 3.2]
const WINDOW = { a: -4.35, b: -2.75, y0: 1.15, y1: 2.55 } as const
/** The way out, in the right-hand wall. */
export const STATION_DOOR = { a: 0.55, b: 1.65, y1: 2.12 } as const
const DESK = { x0: 0.15, x1: 2.85, z0: 1.75, z1: 2.65, y: 0.78 } as const

export function buildStation(m: LodgeMaterials): Station {
  const group = new Group()
  group.name = 'station'
  const solids: Box3[] = []
  const floors: WalkableRegion[] = []

  const lino = painted(512, 1.2, (c, s, random) => {
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        const v = (random() - 0.5) * 8
        const [r, g, b] = (x + y) % 2 === 0 ? [92, 104, 96] : [72, 84, 77]
        c.fillStyle = `rgb(${r + v},${g + v},${b + v})`
        c.fillRect((x * s) / 4, (y * s) / 4, s / 4, s / 4)
        c.strokeStyle = 'rgba(30,38,34,.55)'
        c.strokeRect((x * s) / 4, (y * s) / 4, s / 4, s / 4)
      }
    }
    for (let i = 0; i < 900; i += 1) {
      c.fillStyle = random() > 0.5 ? 'rgba(200,210,200,.1)' : 'rgba(18,24,20,.12)'
      c.fillRect(random() * s, random() * s, 2 + random() * 5, 1 + random() * 2)
    }
  }, { roughness: 0.42, relief: 0.15 })
  const overhead = painted(256, 1.2, (c, s, random) => {
    c.fillStyle = '#c9c8bb'
    c.fillRect(0, 0, s, s)
    for (let i = 0; i < 700; i += 1) {
      c.fillStyle = 'rgba(70,72,64,.35)'
      c.fillRect(random() * s, random() * s, 1.6, 1.6)
    }
    c.strokeStyle = '#8f9088'
    c.lineWidth = 5
    c.strokeRect(0, 0, s, s)
  }, { roughness: 0.95 })
  const paint = mat(0xc6c3ae, 0.9)
  const dado = mat(POLICE.wainscot, 0.72)
  const trim = mat(0x3c4a44, 0.6)
  const oak = surface('timber-dark', 1.0, { roughness: 0.46, relief: 0.4 })
  oak.color.setRGB(5.2, 3.7, 2.5)
  const steel = mat(0x7a857d, 0.42, 0.45)
  const plastic = mat(POLICE.beige, 0.5)
  const plasticDark = mat(POLICE.beigeDark, 0.55)
  const vinyl = mat(0x33302e, 0.62)
  const cloth = mat(0x3f4f5e, 0.95)
  const green = mat(0x3e564b, 0.5)
  const tube = new MeshStandardMaterial({ color: 0xf6ffee, emissive: 0xe8fff0, emissiveIntensity: 2.2 })

  buildRoom(group, solids, floors, {
    x0: X0, x1: X1, z0: Z0, z1: Z1, height: H, thick: 0.2,
    outside: paint, lining: paint, boards: lino, overhead,
    trim: { skirting: trim, rail: trim, plaster: m.plaster, dado: { material: dado, height: 1.0 } },
    holes: [
      { side: 'back', a: WINDOW.a, b: WINDOW.b, y0: WINDOW.y0, y1: WINDOW.y1 },
      { side: 'right', a: STATION_DOOR.a, b: STATION_DOOR.b, y0: -0.12, y1: STATION_DOOR.y1 },
    ],
    tread: 'floorboard',
  })

  // === Window: Fitzroy Street through venetian blinds ===
  const night = nightTexture()
  const morning = morningTexture()
  const window = new Group()
  window.name = 'station.window'
  group.add(window)
  sash(window, m, trim, WINDOW.a, WINDOW.b, WINDOW.y0, WINDOW.y1, Z1, 1)
  venetian(window, blindMaterial(0xcfc7b0), WINDOW.a + 0.02, WINDOW.b - 0.02, WINDOW.y1, 1.72, Z1 - 0.03, 1, 0.5)
  const view = outlook(group, night, -3.55, 1.9, Z1 + 1.6, 6.4, 4.8, 1)

  // === Door ===
  const door = new Group()
  door.name = 'station.door'
  door.position.set(X1 + 0.02, 0, STATION_DOOR.a)
  door.rotation.y = -Math.PI / 2
  const leaf = new Piece('station.door.leaf', door)
  panelDoor(leaf, green, m.brass, STATION_DOOR.b - STATION_DOOR.a, STATION_DOOR.y1, m.glass)
  leaf.bake({ storey: 0, wall: OUT.right })
  group.add(door)
  const frame = new Piece('station.door.frame', group)
  for (const z of [STATION_DOOR.a - 0.1, STATION_DOOR.b]) frame.box(trim, X1 - 0.05, X1 + 0.02, 0, STATION_DOOR.y1 + 0.1, z, z + 0.1, 0.01, 2)
  frame.box(trim, X1 - 0.055, X1 + 0.02, STATION_DOOR.y1, STATION_DOOR.y1 + 0.12, STATION_DOOR.a - 0.12, STATION_DOOR.b + 0.12, 0.01, 2)
  frame.bake({ storey: 0, wall: OUT.right })
  solids.push(aabb(X1 - 0.02, X1 + 0.2, 0, 2.2, STATION_DOOR.a, STATION_DOOR.b))

  // === Miller's desk ===
  const { x0, x1, z0, z1, y } = DESK
  const desks = new Piece('station.desk', group)
  pedestalDesk(desks, { timber: oak, top: oak, handle: m.steel }, x0, x1, z0, z1, y, -1)
  folders(desks, 0.42, y, 2.4, 5)
  desks.box(m.black, 0.27, 0.61, y, y + 0.006, 1.86, 2.1, 0.003, 1)
  // Mug, pens, stapler.
  const mug = mat(0xdcd5c2, 0.35)
  desks.turned(mug, 0.6, y, 1.9, [[0, 0.004], [0.036, 0.004], [0.04, 0.02], [0.04, 0.095], [0.036, 0.095], [0.035, 0.02], [0, 0.018]], 22)
  desks.turned(mat(0x2c1d12, 0.2), 0.6, y, 1.9, [[0, 0.074], [0.0355, 0.074]], 18)
  desks.tube(mug, [[0.64, y + 0.078, 1.9], [0.668, y + 0.07, 1.9], [0.668, y + 0.036, 1.9], [0.64, y + 0.028, 1.9]], 0.006, 14)
  desks.turned(vinyl, 2.68, y, 2.5, [[0, 0], [0.04, 0], [0.04, 0.1], [0.036, 0.1], [0.036, 0.01], [0, 0.01]], 18)
  for (const [dx, dz, c] of [[0.01, 0.01, m.black], [-0.015, 0.005, m.brass], [0.004, -0.014, m.velvet]] as const) desks.rod(c, [2.68, y + 0.02, 2.5], [2.68 + dx * 2.6, y + 0.17, 2.5 + dz * 2.6], 0.004)
  // Spike of messages and a full ashtray.
  desks.turned(m.steel, 2.45, y, 2.48, [[0, 0.004], [0.05, 0.004], [0.052, 0.02], [0.04, 0.016], [0, 0.01]], 22)
  desks.bake()
  solids.push(aabb(x0 - 0.03, x1 + 0.03, 0, 0.9, z0 - 0.02, z1 + 0.02))
  deskPhone(group, vinyl, m.cream, 2.6, y, 2.05, Math.PI)
  swivelChair(group, vinyl, steel, 2.28, 1.12, 0.9)
  solids.push(aabb(2.02, 2.54, 0, 0.95, 0.86, 1.38))
  // A straight chair for whoever is being asked questions.
  const straight = new Piece('station.chair', group)
  straight.box(vinyl, -0.21, 0.21, 0.43, 0.48, -0.2, 0.21, 0.02, 3)
  straight.box(vinyl, -0.2, 0.2, 0.62, 0.88, -0.235, -0.2, 0.016, 3)
  for (const s of [-0.19, 0.19]) {
    straight.tube(steel, [[s, 0, 0.2], [s, 0.43, 0.17], [s, 0.44, -0.18], [s, 0.6, -0.22], [s, 0.88, -0.25]], 0.012, 26)
    straight.tube(steel, [[s, 0.42, -0.14], [s, 0, -0.24]], 0.012, 8)
  }
  const spare = straight.bake()
  spare.position.set(-0.58, 0, 2.3)
  spare.rotation.y = 1.1
  solids.push(aabb(-0.86, -0.3, 0, 0.9, 2.02, 2.58))

  const { group: terminal, setStage, redraw } = terminalPiece(group, m, plastic, plasticDark)

  // === The overnight printout: Crystal's complaint, propped where he cannot miss it ===
  const complaint = new Group()
  complaint.name = 'station.complaint'
  complaint.position.set(1.95, y, 1.93)
  complaint.rotation.x = 0.22
  group.add(complaint)
  const prop = new Piece('station.complaint.board', complaint)
  prop.box(oak, -0.17, 0.17, 0, 0.45, 0, 0.012, 0.003, 1)
  prop.box(m.steel, -0.05, 0.05, 0.42, 0.465, -0.012, 0.006, 0.004, 1)
  prop.rod(m.steel, [0, 0.36, 0.01], [0, 0, 0.17], 0.005)
  prop.bake()
  const sheet = new Mesh(new PlaneGeometry(0.3, 0.4), new MeshStandardMaterial({ map: printoutTexture(), roughness: 0.95 }))
  sheet.rotation.y = Math.PI
  sheet.position.set(0, 0.215, -0.002)
  complaint.add(sheet)

  // === Moretti's desk ===
  const second = new Piece('station.desk.moretti', group)
  pedestalDesk(second, { timber: oak, top: oak, handle: m.steel }, 2.9, 4.6, -2.2, -1.4, y, -1)
  folders(second, 4.3, y, -1.72, 3, 1)
  second.box(m.paper, 3.3, 3.51, y, y + 0.004, -2.0, -1.7, 0.001, 1)
  second.box(m.paper, 3.36, 3.57, y + 0.004, y + 0.007, -1.98, -1.68, 0.001, 1)
  second.rod(m.black, [3.46, y + 0.012, -1.95], [3.56, y + 0.012, -1.84], 0.004)
  // His lunch.
  second.box(m.paper, 3.74, 3.96, y, y + 0.006, -1.78, -1.58, 0.002, 1)
  second.box(mat(0xc48c4a, 0.9), 3.78, 3.92, y + 0.006, y + 0.05, -1.74, -1.63, 0.018, 3)
  second.bake()
  solids.push(aabb(2.88, 4.62, 0, 0.85, -2.22, -1.38))
  typewriter(group, plasticDark, m, 3.05, y, -1.82)
  deskPhone(group, plastic, vinyl, 4.32, y, -2.02, Math.PI)
  swivelChair(group, cloth, vinyl, 3.75, -2.62, 0.2)
  solids.push(aabb(3.46, 4.04, 0, 0.95, -2.9, -2.34))

  // A third desk by the front wall, for the night shift.
  const third = new Piece('station.desk.shared', group)
  pedestalDesk(third, { timber: oak, top: oak, handle: m.steel }, -3.6, -1.9, -2.0, -1.2, y, 1)
  folders(third, -3.3, y, -1.55, 7, 2)
  folders(third, -2.2, y, -1.7, 2, 3)
  third.turned(green, -2.72, y, -1.8, [[0, 0], [0.09, 0], [0.09, 0.02], [0.02, 0.035], [0.014, 0.06], [0.014, 0.3], [0, 0.3]], 22)
  third.tube(m.brass, [[-2.72, y + 0.28, -1.8], [-2.72, y + 0.4, -1.77], [-2.72, y + 0.42, -1.66]], 0.01, 16)
  third.turned(green, -2.72, y + 0.33, -1.62, [[0.12, 0], [0.125, 0.008], [0.08, 0.07], [0.03, 0.1], [0, 0.1]], 24)
  third.bake()
  solids.push(aabb(-3.62, -1.88, 0, 0.85, -2.02, -1.18))
  swivelChair(group, cloth, vinyl, -2.75, -0.82, Math.PI - 0.3)
  solids.push(aabb(-3.02, -2.48, 0, 0.95, -1.1, -0.54))

  // === Files, down the left wall ===
  const files = filingCabinets(group, 'station.files', steel, m, X0 + 0.02, 0.45, 4, 1)
  solids.push(aabb(X0, X0 + 0.68, 0, 1.4, 0.43, 2.87))
  const onTop = new Piece('station.files.top', group)
  folders(onTop, -5.1, 1.36, 0.75, 6, 1)
  onTop.box(mat(0x9a7a4a, 0.9), -5.3, -4.92, 1.36, 1.64, 1.5, 2.02, 0.008, 1)
  onTop.box(mat(0x8a6a3e, 0.9), -5.31, -4.91, 1.6, 1.67, 1.49, 2.03, 0.008, 1)
  onTop.box(m.paper, -4.912, -4.908, 1.44, 1.53, 1.66, 1.86, 0, 1)
  onTop.bake()

  // === Along the back wall ===
  const board = new Group()
  board.name = 'station.board'
  group.add(board)
  noticeboard(board, m, oak)

  const clock = wallClock(group, 'station.clock', m, vinyl, 0.42, 2.38, Z1 - 0.012, 1, 0.2)
  picture(group, signTexture(), 2.3, 0.36, [2.6, 2.36, Z1 - 0.02], 'back', { glow: 0.72 })

  const bench = new Piece('station.printer.stand', group)
  bench.box(steel, 3.35, 4.98, 0.04, 0.74, 3.14, 3.74, 0.012, 2)
  bench.box(oak, 3.31, 5.02, 0.74, 0.78, 3.08, 3.78, 0.012, 3)
  for (const a of [3.39, 4.19]) {
    bench.box(steel, a, a + 0.76, 0.08, 0.7, 3.122, 3.145, 0.01, 2)
    bench.rod(m.steel, [a + (a < 4 ? 0.68 : 0.08), 0.44, 3.12], [a + (a < 4 ? 0.68 : 0.08), 0.44, 3.09], 0.014)
  }
  // Reams, and the box the paper comes up out of.
  for (let i = 0; i < 4; i += 1) bench.box(m.paper, 4.62, 4.92, 0.78 + i * 0.05, 0.826 + i * 0.05, 3.3, 3.52, 0.004, 1)
  bench.bake()
  solids.push(aabb(3.31, 5.02, 0, 0.8, 3.06, 3.8))
  const printer = printerPiece(group, m, plastic, plasticDark)

  // === Loose furniture ===
  const loose = new Piece('station.coats', group)
  // Coat stand with a uniform jacket.
  loose.turned(oak, 5.02, 0, 2.45, [[0, 0], [0.2, 0], [0.2, 0.02], [0.06, 0.05], [0.026, 0.1], [0.022, 1.6], [0.034, 1.66], [0.02, 1.72], [0, 1.78]], 18)
  for (let i = 0; i < 4; i += 1) {
    const a = 0.4 + (i / 4) * Math.PI * 2
    loose.tube(oak, [[5.02, 1.62, 2.45], [5.02 + Math.cos(a) * 0.12, 1.6, 2.45 + Math.sin(a) * 0.12], [5.02 + Math.cos(a) * 0.17, 1.7, 2.45 + Math.sin(a) * 0.17]], 0.012, 12)
  }
  loose.bake()
  const wool = blindMaterial(0x24405f)
  wool.roughness = 0.95
  hangingCoat(group, wool, m.steel, 4.88, 1.62, 2.36, -2.2, 0.72)
  const bin = new Piece('station.bin', group)
  // Waste bin with paper over the top.
  bin.turned(steel, 3.05, 0, 2.55, [[0, 0.01], [0.12, 0.01], [0.15, 0.36], [0.156, 0.365], [0.15, 0.37], [0.14, 0.36], [0.115, 0.03]], 26)
  for (let i = 0; i < 6; i += 1) bin.ball(m.paper, 3.05 + Math.cos(i * 2.2) * 0.06, 0.32 + (i % 3) * 0.03, 2.55 + Math.sin(i * 2.2) * 0.06, 0.045, 0.8)
  bin.bake()
  // Water cooler in the front corner.
  const cooler = new Piece('station.cooler', group)
  cooler.box(plastic, 4.86, 5.22, 0, 0.98, -0.42, -0.08, 0.02, 3)
  cooler.box(plastic, 4.845, 4.87, 0.62, 0.86, -0.38, -0.12, 0.008, 2)
  cooler.box(steel, 4.8, 4.87, 0.6, 0.62, -0.36, -0.14, 0.004, 1)
  for (const [z, c] of [[-0.31, 0x9a2a24], [-0.19, 0x2a4c86]] as const) cooler.box(mat(c, 0.4), 4.82, 4.85, 0.76, 0.8, z - 0.016, z + 0.016, 0.005, 1)
  cooler.bake()
  const water = new Piece('station.water', group)
  water.turned(new MeshStandardMaterial({ color: 0x8fb6c4, transparent: true, opacity: 0.5, roughness: 0.08 }), 5.04, 0.98, -0.25, [[0, 0], [0.05, 0], [0.06, 0.06], [0.13, 0.12], [0.135, 0.36], [0.12, 0.4], [0, 0.41]], 26)
  water.bake({ castShadow: false })
  solids.push(aabb(4.84, 5.4, 0, 1.4, -0.44, -0.06), aabb(4.82, 5.24, 0, 1.7, 2.24, 2.68), aabb(2.9, 3.2, 0, 0.36, 2.4, 2.7))

  // === Front wall: the corridor door to the cells, lockers, a map of the beat ===
  const front = new Piece('station.front', group)
  const f = Z0 + 0.012
  for (const x of [-0.42, 0.62]) front.box(trim, x, x + 0.1, 0, 2.2, f, f + 0.05, 0.01, 2)
  front.box(trim, -0.44, 0.74, 2.12, 2.24, f, f + 0.055, 0.01, 2)
  front.box(steel, -0.32, 0.62, 0.01, 2.12, f, f + 0.035, 0.006, 1)
  for (let i = 0; i < 6; i += 1) for (const x of [-0.27, 0.57]) front.ball(steel, x, 0.15 + i * 0.36, f + 0.036, 0.016, 1)
  front.box(vinyl, 0.0, 0.3, 1.55, 1.75, f + 0.03, f + 0.04, 0.004, 1)
  for (let i = 0; i < 4; i += 1) front.rod(steel, [0.05 + i * 0.066, 1.55, f + 0.044], [0.05 + i * 0.066, 1.75, f + 0.044], 0.007)
  front.box(m.steel, 0.44, 0.52, 0.95, 1.12, f + 0.03, f + 0.05, 0.004, 1)
  front.bake({ castShadow: false, storey: 0, wall: OUT.front })
  const lockers = new Piece('station.lockers', group)
  for (let i = 0; i < 4; i += 1) {
    const x = 1.0 + i * 0.4
    lockers.box(steel, x, x + 0.39, 0, 1.86, Z0 + 0.02, Z0 + 0.5, 0.008, 2)
    lockers.box(steel, x + 0.015, x + 0.375, 0.06, 1.82, Z0 + 0.49, Z0 + 0.512, 0.008, 2)
    for (let s = 0; s < 5; s += 1) lockers.box(vinyl, x + 0.1, x + 0.29, 1.58 + s * 0.035, 1.592 + s * 0.035, Z0 + 0.511, Z0 + 0.516, 0, 1)
    lockers.box(m.steel, x + 0.31, x + 0.335, 0.9, 1.02, Z0 + 0.512, Z0 + 0.53, 0.005, 1)
    lockers.box(m.paper, x + 0.13, x + 0.26, 1.46, 1.5, Z0 + 0.511, Z0 + 0.515, 0, 1)
  }
  lockers.box(mat(0x7a4a2a, 0.9), 1.5, 1.95, 1.86, 2.12, Z0 + 0.08, Z0 + 0.42, 0.01, 2)
  lockers.bake()
  solids.push(aabb(0.98, 2.62, 0, 1.9, Z0, Z0 + 0.54))
  const map = new Piece('station.map', group)
  map.box(oak, -2.95, -1.15, 1.22, 2.5, f, f + 0.03, 0.01, 2)
  map.bake({ castShadow: false, storey: 0, wall: OUT.front })
  const beat = new Mesh(new PlaneGeometry(1.7, 1.18), new MeshStandardMaterial({ map: texture('map-pins'), roughness: 0.85 }))
  beat.position.set(-2.05, 1.86, f + 0.032)
  group.add(tagStorey(beat, 0, 'wall', OUT.front))
  // A bench under it, worn by people waiting.
  const wait = new Piece('station.bench', group)
  wait.box(oak, -5.1, -3.9, 0.42, 0.46, -3.3, -2.88, 0.014, 3)
  wait.box(oak, -5.1, -3.9, 0.6, 0.86, -3.36, -3.32, 0.012, 3)
  for (const x of [-4.95, -4.05]) {
    wait.box(oak, x - 0.03, x + 0.03, 0, 0.43, -3.28, -2.92, 0.01, 2)
    wait.box(oak, x - 0.025, x + 0.025, 0.42, 0.88, -3.35, -3.31, 0.008, 1)
  }
  wait.bake()
  solids.push(aabb(-5.12, -3.88, 0, 0.9, -3.4, -2.86))

  // === Fluorescent battens ===
  for (const [x, z] of [[-2.9, 1.4], [1.5, 1.4], [-2.6, -1.7], [2.2, -1.7]] as const) {
    const batten = new Piece('station.batten', group)
    batten.box(plastic, x - 0.68, x + 0.68, H - 0.07, H - 0.005, z - 0.09, z + 0.09, 0.012, 2)
    for (const s of [-0.045, 0.045]) batten.rod(tube, [x - 0.63, H - 0.085, z + s], [x + 0.63, H - 0.085, z + s], 0.016)
    batten.bake({ castShadow: false, storey: 0 })
  }
  const lamps = [new PointLight(0xe9fff2, 9, 9, 1.7), new PointLight(0xe9fff2, 8, 9, 1.7)]
  lamps[0]!.position.set(1.4, 2.7, 1.0)
  lamps[1]!.position.set(-2.6, 2.7, -0.4)
  const screenGlow = new PointLight(0x66ff99, 1.1, 2.6, 2)
  screenGlow.position.set(1.12, y + 0.35, 1.6)
  group.add(...lamps, screenGlow)

  redraw()
  const setMorning = (isMorning: boolean): void => {
    view.map = isMorning ? morning : night
    view.color.setScalar(isMorning ? 1.05 : 0.85)
    complaint.visible = isMorning
    lamps.forEach((lamp) => {
      lamp.intensity = isMorning ? 2.4 : 8.5
    })
    clock.set(isMorning ? 7 : 9, isMorning ? 10 : 56)
  }
  setMorning(false)

  return {
    group, solids, floors,
    inside: aabb(X0, X1, -2, 12, Z0, Z1),
    props: { terminal, complaint, files, board, window, printer, clock: clock.group, door },
    setTerminalStage: setStage,
    setMorning,
    update(elapsed) {
      screenGlow.intensity = 1.05 + Math.sin(elapsed * 11) * 0.06
      // One tube on its way out.
      const crook = Math.sin(elapsed * 0.7) > 0.985 && Math.sin(elapsed * 60) > 0
      tube.emissiveIntensity = crook ? 1.4 : 2.2
    },
  }
}

/** Miller's green-screen terminal, with a tube that shows what it is up to. */
function terminalPiece(parent: Object3D, m: LodgeMaterials, plastic: MeshStandardMaterial, dark: MeshStandardMaterial): { group: Group; setStage(stage: TerminalStage): void; redraw(): void } {
  const [x, y, z] = [1.12, DESK.y, 2.2]
  const p = new Piece('station.terminal', parent)
  // Foot, neck, and a case that narrows to the back.
  p.box(plastic, x - 0.2, x + 0.2, y, y + 0.03, z - 0.15, z + 0.17, 0.014, 3)
  p.turned(dark, x, y + 0.03, z + 0.02, [[0, 0], [0.09, 0], [0.075, 0.03], [0.075, 0.05], [0, 0.05]], 22)
  p.box(plastic, x - 0.235, x + 0.235, y + 0.08, y + 0.47, z - 0.13, z + 0.1, 0.022, 4)
  p.box(plastic, x - 0.17, x + 0.17, y + 0.12, y + 0.42, z + 0.08, z + 0.32, 0.03, 4)
  for (const s of [-1, 1]) p.box(plastic, x + s * 0.2 - 0.035, x + s * 0.2 + 0.035, y + 0.085, y + 0.465, z - 0.165, z - 0.12, 0.012, 3)
  p.box(plastic, x - 0.235, x + 0.235, y + 0.43, y + 0.465, z - 0.165, z - 0.12, 0.012, 3)
  p.box(plastic, x - 0.235, x + 0.235, y + 0.08, y + 0.135, z - 0.165, z - 0.12, 0.012, 3)
  for (let i = 0; i < 8; i += 1) p.box(dark, x - 0.13, x + 0.13, y + 0.468, y + 0.474, z - 0.06 + i * 0.018, z - 0.05 + i * 0.018, 0, 1)
  // System box, with a drive slot.
  p.box(plastic, 1.52, 1.72, y, y + 0.42, z - 0.12, z + 0.3, 0.012, 3)
  p.box(m.black, 1.545, 1.695, y + 0.33, y + 0.345, z - 0.125, z - 0.115, 0.002, 1)
  p.box(m.black, 1.545, 1.695, y + 0.27, y + 0.285, z - 0.125, z - 0.115, 0.002, 1)
  p.box(dark, 1.64, 1.69, y + 0.06, y + 0.09, z - 0.13, z - 0.115, 0.004, 1)
  // Keyboard, keys and all.
  const k = z - 0.4
  p.box(plastic, x - 0.23, x + 0.23, y, y + 0.022, k - 0.075, k + 0.085, 0.008, 2)
  for (let r = 0; r < 5; r += 1) {
    for (let i = 0; i < 14; i += 1) {
      if (r === 0 && i > 3 && i < 10) continue
      const kx = x + 0.2 - i * 0.0305
      p.box(i === 0 || i === 13 || r === 4 ? dark : m.cream, kx - 0.0125, kx + 0.0125, y + 0.02, y + 0.034 + r * 0.002, k - 0.062 + r * 0.028, k - 0.038 + r * 0.028, 0.0036, 1)
    }
  }
  p.box(m.cream, x - 0.075, x + 0.075, y + 0.02, y + 0.034, k - 0.062, k - 0.038, 0.004, 1)
  p.tube(dark, [[x + 0.05, y + 0.012, k + 0.08], [x + 0.12, y + 0.012, k + 0.16], [x + 0.08, y + 0.012, z - 0.1]], 0.005, 20)
  const group = p.bake()

  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 480
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  // The tube bulges, like the television in the lodge.
  const geometry = new PlaneGeometry(0.35, 0.29, 12, 10)
  const at = geometry.getAttribute('position')
  for (let i = 0; i < at.count; i += 1) {
    const [a, b] = [at.getX(i) / 0.175, at.getY(i) / 0.145]
    at.setZ(i, 0.016 * (1 - a * a) * (1 - b * b) ** 0.6)
  }
  geometry.computeVertexNormals()
  const screen = new Mesh(geometry, new MeshBasicMaterial({ map, toneMapped: false }))
  screen.position.set(x, y + 0.283, z - 0.134)
  screen.rotation.y = Math.PI
  group.add(screen)

  let stage: TerminalStage = 0
  let mugshot: HTMLImageElement | null = null
  const redraw = (): void => drawTerminal(canvas, map, stage, mugshot)
  const image = new Image()
  image.onload = () => {
    mugshot = image
    redraw()
  }
  image.src = asset('textures/victor-record.jpg')
  return {
    group,
    redraw,
    setStage(next) {
      stage = next
      redraw()
    },
  }
}

const SCREENS: Record<TerminalStage, readonly string[]> = {
  0: ['VICPOL RECORDS', 'ST KILDA', '', '> SEARCH: CRYSTAL', 'NO PRIORS', 'NO LICENCE', 'NO INDEX MATCH', '', 'READY _'],
  1: ['VICPOL RECORDS', 'ST KILDA', '', '> SEARCH: V. RAKOV', 'RECORD FOUND', 'PULLING FILE...', '', 'PLEASE WAIT _'],
  2: ['VICPOL RECORDS', 'ST KILDA', '', '> SEARCH: V. RAKOV', 'RECORD FOUND', 'PULLING FILE...', '', 'PLEASE WAIT _'],
  3: ['VICPOL RECORDS', 'ST KILDA', '', '> CROSS-REF: V. RAKOV', 'ASSOCIATE: CRYSTAL', "PLACE: MAHONEY'S BAR", 'FITZROY ST', '', 'READY _'],
}

function drawTerminal(canvas: HTMLCanvasElement, map: CanvasTexture, stage: TerminalStage, mugshot: HTMLImageElement | null): void {
  const c = canvas.getContext('2d')
  if (c === null) return
  const [w, h] = [canvas.width, canvas.height]
  c.shadowBlur = 0
  c.fillStyle = '#03140b'
  c.fillRect(0, 0, w, h)
  c.strokeStyle = 'rgba(110, 240, 150, 0.4)'
  c.lineWidth = 4
  c.strokeRect(10, 10, w - 20, h - 20)
  c.fillStyle = '#8dff9e'
  c.shadowColor = '#4dff88'
  c.shadowBlur = 8
  if (stage === 2 && mugshot !== null) {
    c.globalAlpha = 0.9
    c.drawImage(mugshot, 0, 0, 1024, 1024, 120, 42, 400, 400)
    c.globalAlpha = 1
    c.fillStyle = 'rgba(3, 32, 14, 0.3)'
    c.fillRect(120, 42, 400, 400)
    c.fillStyle = '#03140b'
    c.fillRect(18, 428, w - 36, 42)
    c.fillStyle = '#8dff9e'
    c.font = '700 30px "Courier New", monospace'
    c.fillText('V. RAKOV   VICPOL 1993', 32, 460)
    c.font = '600 22px "Courier New", monospace'
    c.fillText('ASSAULT / ARMED ROBBERY', 112, 32)
  } else {
    c.font = '700 28px "Courier New", monospace'
    SCREENS[stage].forEach((line, i) => c.fillText(line, 38, 72 + i * 40))
  }
  c.shadowBlur = 0
  c.fillStyle = 'rgba(0, 0, 0, 0.2)'
  for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 2)
  map.needsUpdate = true
}

function printerPiece(parent: Object3D, m: LodgeMaterials, plastic: MeshStandardMaterial, dark: MeshStandardMaterial): Group {
  const p = new Piece('station.printer', parent)
  const [x, y, z] = [3.98, 0.78, 3.4]
  p.box(plastic, x - 0.33, x + 0.33, y + 0.01, y + 0.16, z - 0.2, z + 0.2, 0.025, 4)
  p.box(dark, x - 0.31, x + 0.31, y + 0.14, y + 0.2, z - 0.08, z + 0.16, 0.02, 3)
  p.rod(m.black, [x - 0.24, y + 0.175, z - 0.1], [x + 0.24, y + 0.175, z - 0.1], 0.022)
  p.rod(m.black, [x + 0.33, y + 0.12, z + 0.02], [x + 0.37, y + 0.12, z + 0.02], 0.034)
  for (let i = 0; i < 4; i += 1) p.box(i === 3 ? mat(0x4fa05a, 0.4) : dark, x - 0.27 + i * 0.05, x - 0.235 + i * 0.05, y + 0.158, y + 0.166, z - 0.17, z - 0.145, 0.003, 1)
  // Fanfold paper: up over the platen, down the front, piling on the bench.
  const paper = blindMaterial(0xe9e4d2)
  paper.roughness = 0.95
  p.cloth(paper, 1, 40, (u, v) => {
    const px = x - 0.21 + 0.42 * u
    if (v < 0.35) return [px, y + 0.36 - (v / 0.35) * 0.18, z + 0.2 - (v / 0.35) * 0.26]
    const t = (v - 0.35) / 0.65
    return [px, y + 0.19 + 0.05 * Math.sin(t * 3) - t * 0.17, z - 0.09 - t * 0.2]
  }, [0.42, 0.8])
  for (let i = 0; i < 5; i += 1) p.box(m.paper, x - 0.21, x + 0.21, y + 0.002 + i * 0.004, y + 0.005 + i * 0.004, z - 0.31 + (i % 2) * 0.006, z - 0.2, 0, 1)
  return p.bake()
}

function typewriter(parent: Object3D, body: MeshStandardMaterial, m: LodgeMaterials, x: number, y: number, z: number): void {
  const p = new Piece('station.typewriter', parent)
  p.box(body, x - 0.17, x + 0.17, y, y + 0.07, z - 0.17, z + 0.17, 0.02, 3)
  p.box(body, x - 0.17, x + 0.17, y + 0.05, y + 0.14, z + 0.0, z + 0.17, 0.025, 3)
  p.rod(m.black, [x - 0.2, y + 0.155, z + 0.09], [x + 0.2, y + 0.155, z + 0.09], 0.02)
  p.tube(m.steel, [[x + 0.2, y + 0.155, z + 0.09], [x + 0.24, y + 0.19, z + 0.05]], 0.005, 6)
  for (let r = 0; r < 4; r += 1) for (let i = 0; i < 10; i += 1) p.turned(m.cream, x - 0.135 + i * 0.03, y + 0.07 + r * 0.008, z - 0.13 + r * 0.03, [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.011]], 10)
  p.cloth(blindMaterial(0xefe9d8), 1, 10, (u, v) => [x - 0.1 + 0.2 * u, y + 0.17 + v * 0.17, z + 0.105 + v * v * 0.06], [0.2, 0.2])
  p.bake()
}

function noticeboard(parent: Object3D, m: LodgeMaterials, frame: MeshStandardMaterial): void {
  const p = new Piece('station.board.frame', parent)
  const [a, b, c, d, f] = [-2.15, -0.45, 1.36, 2.5, Z1 - 0.012]
  p.box(painted(128, 0.4, (ctx, s, random) => {
    ctx.fillStyle = '#9a7b55'
    ctx.fillRect(0, 0, s, s)
    for (let i = 0; i < 500; i += 1) {
      ctx.fillStyle = random() > 0.5 ? 'rgba(70,48,26,.35)' : 'rgba(210,176,128,.35)'
      ctx.fillRect(random() * s, random() * s, 2, 2)
    }
  }), a, b, c, d, f - 0.02, f, 0, 1)
  for (const [x0, x1, y0, y1] of [[a - 0.04, a, c - 0.04, d + 0.04], [b, b + 0.04, c - 0.04, d + 0.04], [a, b, c - 0.04, c], [a, b, d, d + 0.04]] as const) p.box(frame, x0, x1, y0, y1, f - 0.035, f, 0.008, 2)
  const ink = mat(0x2a2a2a, 0.9)
  const papers = [m.paper, mat(0xe0d27c, 0.9), mat(0xa9c2c9, 0.9), mat(0xe3b7a4, 0.9), m.paper]
  const pins = [mat(0xb23a32, 0.3), mat(0x2c4f8a, 0.3), mat(0xd0a22c, 0.3)]
  const sheets = [[-2.0, 1.9, 0.21, 0.3], [-1.72, 2.02, 0.21, 0.297], [-1.44, 1.86, 0.26, 0.36], [-1.1, 2.0, 0.21, 0.3], [-0.82, 1.9, 0.24, 0.34], [-2.02, 1.48, 0.24, 0.32], [-1.7, 1.44, 0.3, 0.42], [-1.32, 1.42, 0.21, 0.3], [-1.04, 1.52, 0.3, 0.21], [-0.72, 1.46, 0.2, 0.28]] as const
  sheets.forEach(([x, y, w, h], i) => {
    const z = f - 0.021 - (i % 3) * 0.002
    p.box(papers[i % 5]!, x, x + w, y, y + h, z - 0.0015, z, 0, 1)
    p.box(ink, x + 0.03, x + w - 0.05, y + h - 0.05, y + h - 0.035, z - 0.002, z - 0.001, 0, 1)
    for (let line = 0; line < Math.floor((h - 0.1) / 0.026); line += 1) p.box(ink, x + 0.025, x + w - 0.03 - ((line * 7 + i) % 4) * 0.016, y + h - 0.082 - line * 0.026, y + h - 0.076 - line * 0.026, z - 0.002, z - 0.001, 0, 1)
    p.ball(pins[i % 3]!, x + w / 2, y + h - 0.015, z - 0.006, 0.009)
  })
  p.bake({ castShadow: false, storey: 0, wall: OUT.back })
}
