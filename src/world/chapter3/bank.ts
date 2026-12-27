import { type Box3, DoubleSide, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type Object3D, PlaneGeometry, PointLight, type Vector3 } from 'three'
import { painted } from '../../materials/painted.ts'
import type { LodgeMaterials } from '../chapter1/groundFloor.ts'
import { streetTexture } from '../chapter2/office-art.ts'
import { outlook, swivelChair, wallClock } from '../chapter2/fittings.ts'
import { buildRoom, OUT } from '../chapter2/room.ts'
import type { WalkableRegion } from '../collision.ts'
import { Piece, surface } from '../detail.ts'
import { aabb, mat, tagStorey } from '../kit.ts'
import { bankSignTexture, calendarTexture, cardTexture, deskCalendarTexture, ledgerTexture, noticeTexture, ratesTexture, slipTexture, statementTexture } from './bank-art.ts'

/**
 * Southern Savings Bank, Fitzroy Street, nine on a Monday morning. An old
 * banking hall done over in the eighties: high plaster ceiling and a marble
 * floor, laminate and brass and toughened glass. The far bay is the manager's,
 * with the bank's own trust ledger, numbered slips and desk calendar on the
 * counter.
 */

export interface Bank {
  readonly group: Group
  readonly solids: Box3[]
  readonly floors: WalkableRegion[]
  readonly inside: Box3
  /** Take the counter's surround out of the way when the camera is on the staff side. */
  update(camera: Vector3): void
  readonly props: Record<'card' | 'statement' | 'bench' | 'rates' | 'vault' | 'camera' | 'clock' | 'door' | 'seats' | 'counter' | 'ledger' | 'slips' | 'calendar', Object3D>
}

const [X0, X1, Z0, Z1, H] = [-5.4, 5.4, -3.6, 3.8, 3.9]
const WINDOW = { a: -4.5, b: -1.3, y0: 0.75, y1: 3.0 } as const
const DOOR = { a: 1.5, b: 3.3, y1: 2.35 } as const
/** Where he stands to serve, and where Miller stands to be served. */
export const TELLER_AT = [0, 0, 2.42] as const
export const COUNTER_AT = [0, 0, 0.72] as const
/** Mr Barrow, the manager, keeps the far bay. */
export const BARROW_AT = [2.6, 0, 2.42] as const
export const BARROW_STAND = [2.6, 0, 0.72] as const

export function buildBank(m: LodgeMaterials): Bank {
  const group = new Group()
  group.name = 'bank'
  const solids: Box3[] = []
  const floors: WalkableRegion[] = []

  const cream = mat(0xe3dccb, 0.93)
  const oak = surface('timber-dark', 1.0, { roughness: 0.4, relief: 0.2 })
  oak.color.setRGB(4.6, 3.3, 2.2)
  const navy = mat(0x22395e, 0.45)
  const laminate = mat(0xc9c2b0, 0.42)
  const carpet = mat(0x30456a, 1)
  const chrome = mat(0xc4c8ca, 0.2, 0.9)
  const tiles = painted(512, 1.2, (c, s, random) => {
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      c.fillStyle = (i + j) % 2 === 0 ? '#d8d2c4' : '#8f948f'
      c.fillRect((i * s) / 2, (j * s) / 2, s / 2, s / 2)
      c.strokeStyle = (i + j) % 2 === 0 ? 'rgba(120,112,98,.35)' : 'rgba(220,222,216,.3)'
      for (let k = 0; k < 7; k += 1) {
        c.lineWidth = 0.6 + random() * 1.6
        c.beginPath()
        let x = (i * s) / 2 + (random() * s) / 2
        let y = (j * s) / 2
        c.moveTo(x, y)
        for (let q = 0; q < 6; q += 1) {
          x = Math.min(((i + 1) * s) / 2 - 2, Math.max((i * s) / 2 + 2, x + (random() - 0.5) * 60))
          y += s / 12
          c.lineTo(x, y)
        }
        c.stroke()
      }
    }
    c.strokeStyle = 'rgba(60,56,50,.5)'
    c.lineWidth = 2
    for (const v of [0, s / 2, s]) {
      c.beginPath()
      c.moveTo(v, 0)
      c.lineTo(v, s)
      c.moveTo(0, v)
      c.lineTo(s, v)
      c.stroke()
    }
  }, { roughness: 0.28 })

  buildRoom(group, solids, floors, {
    x0: X0, x1: X1, z0: Z0, z1: Z1, height: H, thick: 0.25,
    outside: m.painted, lining: cream, boards: tiles, overhead: m.plaster,
    trim: { skirting: oak, rail: m.plaster, plaster: m.plaster, dado: { material: oak, height: 0.95 } },
    holes: [
      { side: 'front', a: WINDOW.a, b: WINDOW.b, y0: WINDOW.y0, y1: WINDOW.y1 },
      { side: 'front', a: DOOR.a, b: DOOR.b, y0: -0.12, y1: DOOR.y1 },
    ],
    tread: 'marble',
  })

  // === Street side: shopfront window, glass doors, Fitzroy Street outside ===
  const front = new Piece('bank.front', group)
  for (const x of [WINDOW.a, (WINDOW.a + WINDOW.b) / 2 - 0.03, WINDOW.b - 0.06]) front.box(chrome, x, x + 0.06, WINDOW.y0, WINDOW.y1, Z0 - 0.14, Z0 - 0.08, 0.006, 2)
  for (const y of [WINDOW.y0, WINDOW.y1 - 0.06, 2.35]) front.box(chrome, WINDOW.a, WINDOW.b, y, y + 0.06, Z0 - 0.14, Z0 - 0.08, 0.006, 2)
  front.box(oak, WINDOW.a - 0.1, WINDOW.b + 0.1, WINDOW.y0 - 0.05, WINDOW.y0, Z0 - 0.06, Z0 + 0.16, 0.012, 3)
  front.bake({ storey: 0 })
  const doors = new Piece('bank.door', group)
  const middle = (DOOR.a + DOOR.b) / 2
  for (const [a, b] of [[DOOR.a, middle - 0.01], [middle + 0.01, DOOR.b]] as const) {
    for (const x of [a, b - 0.09]) doors.box(chrome, x, x + 0.09, 0, DOOR.y1, Z0 - 0.13, Z0 - 0.08, 0.006, 2)
    for (const y of [0, DOOR.y1 - 0.09]) doors.box(chrome, a, b, y, y + (y === 0 ? 0.2 : 0.09), Z0 - 0.13, Z0 - 0.08, 0.006, 2)
  }
  for (const s of [-1, 1]) doors.tube(m.brass, [[middle + s * 0.05, 0.85, Z0 - 0.08], [middle + s * 0.05, 0.87, Z0 - 0.02], [middle + s * 0.05, 1.27, Z0 - 0.02], [middle + s * 0.05, 1.29, Z0 - 0.08]], 0.013, 24)
  const doorGroup = doors.bake({ storey: 0, wall: OUT.front })
  const pane = (a: number, b: number, y0: number, y1: number): void => {
    const mesh = new Mesh(new PlaneGeometry(b - a, y1 - y0), m.glass)
    mesh.position.set((a + b) / 2, (y0 + y1) / 2, Z0 - 0.105)
    group.add(tagStorey(mesh, 0, 'wall', OUT.front))
  }
  pane(WINDOW.a, WINDOW.b, WINDOW.y0, WINDOW.y1)
  pane(DOOR.a, DOOR.b, 0, DOOR.y1)
  solids.push(aabb(DOOR.a, DOOR.b, 0, 2.3, Z0 - 0.2, Z0 - 0.02))
  outlook(group, streetTexture(), 0, 1.7, Z0 - 2.6, 13, 6, -1).color.setScalar(1.5)
  const mat1 = new Piece('bank.mat', group)
  mat1.box(mat(0x2a2c2e, 1), DOOR.a + 0.1, DOOR.b - 0.1, 0.001, 0.012, Z0 + 0.12, Z0 + 1.0, 0.004, 1)
  mat1.bake({ castShadow: false })

  // === The counter, wall to wall ===
  const [cz0, cz1, top] = [1.2, 1.86, 1.06]
  const counter = new Piece('bank.counter', group)
  counter.box(laminate, X0 + 0.02, X1 - 0.02, 0.1, top - 0.05, cz0 + 0.1, cz1, 0.006)
  counter.box(m.black, X0 + 0.02, X1 - 0.02, 0, 0.1, cz0 + 0.15, cz1, 0.004, 1)
  for (let i = 0; i < 9; i += 1) {
    const a = X0 + 0.06 + (i * (X1 - X0 - 0.12)) / 9
    counter.box(navy, a + 0.04, a + (X1 - X0 - 0.12) / 9 - 0.04, 0.18, top - 0.13, cz0 + 0.085, cz0 + 0.11, 0.008, 2)
  }
  counter.box(oak, X0 + 0.02, X1 - 0.02, top - 0.05, top, cz0 - 0.06, cz1 + 0.03, 0.016, 4)
  counter.rod(m.brass, [X0 + 0.05, 0.16, cz0 - 0.02], [X1 - 0.05, 0.16, cz0 - 0.02], 0.022)
  const posts = [X0 + 0.05, -3.9, -1.3, 1.3, 3.9, X1 - 0.05]
  const counterGroup = counter.bake()
  solids.push(aabb(X0, X1, 0, 2.6, cz0 - 0.04, cz1))
  // Glass from post to post, with a slot to pass things under.
  const safety = new MeshPhysicalMaterial({ color: 0xcfe0d8, transparent: true, opacity: 0.16, roughness: 0.03, side: DoubleSide, depthWrite: false })
  // The surround is a piece of its own: it goes when the camera is behind it.
  const surround = new Piece('bank.surround', group)
  surround.box(oak, X0 + 0.02, X1 - 0.02, 2.34, 2.62, 1.44, 1.62, 0.014, 3)
  for (const x of posts) surround.box(oak, x - 0.035, x + 0.035, top, 2.36, 1.48, 1.58, 0.01, 2)
  const over = surround.bake()
  const screens = new Piece('bank.screens', group)
  for (let i = 0; i < posts.length - 1; i += 1) screens.box(safety, posts[i]! + 0.035, posts[i + 1]! - 0.035, top + 0.24, 2.34, 1.525, 1.535, 0, 1)
  screens.bake({ castShadow: false })
  const stations = new Piece('bank.stations', group)
  for (const x of [-2.6, 0, 2.6]) {
    stations.box(chrome, x - 0.24, x + 0.24, top, top + 0.012, 1.36, 1.7, 0.005, 1)
    stations.box(navy, x - 0.3, x + 0.3, 2.66, 2.86, 1.5, 1.54, 0.012, 2)
    // Behind the glass: a terminal, a cash drawer, a stamp, a sponge.
    const plastic = laminate
    stations.box(plastic, x + 0.38, x + 0.74, top, top + 0.32, 1.66, 1.98, 0.03, 4)
    stations.box(m.black, x + 0.41, x + 0.71, top + 0.05, top + 0.28, 1.972, 1.985, 0.006, 1)
    stations.box(plastic, x + 0.36, x + 0.76, top - 0.3, top - 0.08, cz1, cz1 + 0.05, 0.006, 1)
    stations.box(m.black, x - 0.62, x - 0.42, top, top + 0.05, 1.62, 1.78, 0.012, 2)
    stations.turned(oak, x - 0.35, top, 1.7, [[0, 0], [0.025, 0], [0.025, 0.02], [0.01, 0.03], [0.018, 0.08], [0, 0.09]], 16)
  }
  stations.bake()
  for (const [x, text] of [[-2.6, 'TELLER 1'], [0, 'TELLER 2'], [2.6, 'ENQUIRIES']] as const) {
    const plate = new Mesh(new PlaneGeometry(0.56, 0.17), new MeshStandardMaterial({ map: noticeTexture(text, '#22395e', '#f0ead8', 58), roughness: 0.5 }))
    plate.position.set(x, 2.76, 1.497)
    plate.rotation.y = Math.PI
    over.add(plate)
    if (x !== -2.6) continue
    // Blind half down on the one teller who has not opened yet.
    const shut = new Mesh(new PlaneGeometry(0.44, 0.2), new MeshStandardMaterial({ map: noticeTexture('NEXT TELLER PLEASE', '#efe8d4', '#5b2a24', 34), roughness: 0.8 }))
    shut.position.set(x, 1.27, 1.5)
    shut.rotation.y = Math.PI
    over.add(shut)
  }

  // What he slides under the glass.
  const slip = (name: string, map: MeshStandardMaterial['map'], w: number, d: number, x: number, turn: number): Group => {
    const holder = new Group()
    holder.name = name
    const paper = new Mesh(new PlaneGeometry(w, d), new MeshStandardMaterial({ map, roughness: 0.85 }))
    paper.rotation.set(-Math.PI / 2, 0, Math.PI + turn)
    paper.position.set(x, top + 0.004, 1.29)
    paper.receiveShadow = true
    holder.add(paper)
    group.add(holder)
    holder.visible = false
    return holder
  }
  const card = slip('bank.card', cardTexture(), 0.24, 0.15, 0.27, 0.1)
  const statement = slip('bank.statement', statementTexture(), 0.21, 0.29, -0.3, -0.08)

  // === The manager's bay: the bank's own record of Crystal's trust ===
  const ledger = new Group()
  ledger.name = 'bank.ledger'
  group.add(ledger)
  const ledgerBook = new Piece('bank.ledger.book', ledger)
  ledgerBook.box(mat(0x2f1c17, 0.7), -0.22, 0.22, 0.002, 0.02, -0.15, 0.15, 0.004, 1)
  ledgerBook.box(m.paper, -0.212, 0.212, 0.02, 0.031, -0.142, 0.142, 0.003, 1)
  ledgerBook.bake({ castShadow: false })
  const ledgerPage = new Mesh(new PlaneGeometry(0.414, 0.276), new MeshStandardMaterial({ map: ledgerTexture(), roughness: 0.85 }))
  ledgerPage.rotation.x = -Math.PI / 2
  ledgerPage.position.y = 0.0325
  ledgerPage.receiveShadow = true
  ledger.add(ledgerPage)
  ledger.position.set(2.62, top, 1.3)
  ledger.rotation.y = 0.05

  const slips = new Group()
  slips.name = 'bank.slips'
  group.add(slips)
  const tray = new Piece('bank.slips.tray', slips)
  tray.box(mat(0x3a241a, 0.6), -0.13, 0.13, 0.002, 0.014, -0.09, 0.09, 0.003, 1)
  for (const [x0, x1, z0, z1] of [[-0.13, 0.13, -0.09, -0.075], [-0.13, 0.13, 0.075, 0.09], [-0.13, -0.115, -0.075, 0.075], [0.115, 0.13, -0.075, 0.075]] as const) tray.box(oak, x0, x1, 0.014, 0.042, z0, z1, 0.003, 2)
  tray.bake({ castShadow: false })
  const paperSlip = new Mesh(new PlaneGeometry(0.2, 0.133), new MeshStandardMaterial({ map: slipTexture(), roughness: 0.85 }))
  paperSlip.rotation.set(-Math.PI / 2, 0, 0.14)
  paperSlip.position.set(0.005, 0.038, 0)
  paperSlip.receiveShadow = true
  slips.add(paperSlip)
  const penStand = new Piece('bank.pen', slips)
  penStand.turned(m.brass, 0.2, 0, 0.01, [[0, 0], [0.032, 0], [0.034, 0.012], [0.022, 0.03], [0.02, 0.062], [0.03, 0.078], [0.026, 0.084], [0, 0.084]], 20)
  penStand.rod(m.black, [0.2, 0.06, 0.01], [0.225, 0.215, 0.035], 0.006)
  penStand.bake({ castShadow: false })
  slips.position.set(3.12, top, 1.31)

  const deskCalendar = new Group()
  deskCalendar.name = 'bank.calendar'
  group.add(deskCalendar)
  const tent = new Piece('bank.calendar.card', deskCalendar)
  tent.box(laminate, -0.075, 0.075, 0.012, 0.14, -0.011, 0.011, 0.006, 2)
  tent.box(m.black, -0.1, 0.1, 0, 0.012, -0.048, 0.048, 0.006, 1)
  tent.bake({ castShadow: false })
  const calFace = new Mesh(new PlaneGeometry(0.15, 0.118), new MeshStandardMaterial({ map: deskCalendarTexture(), roughness: 0.8 }))
  calFace.position.set(0, 0.078, -0.0125)
  calFace.rotation.y = Math.PI
  deskCalendar.add(calFace)
  deskCalendar.position.set(2.12, top, 1.32)

  // === Behind the counter ===
  const works = new Piece('bank.works', group)
  works.box(carpet, X0 + 0.02, X1 - 0.02, 0.001, 0.01, cz1, Z1 - 0.02, 0, 1)
  for (let i = 0; i < 4; i += 1) {
    const x = -4.7 + i * 0.62
    works.box(mat(0x8a918c, 0.45, 0.4), x, x + 0.6, 0.02, 1.3, Z1 - 0.62, Z1 - 0.04, 0.01, 2)
    for (let d = 0; d < 4; d += 1) {
      works.box(mat(0x969d97, 0.45, 0.4), x + 0.02, x + 0.58, 0.05 + d * 0.31, 0.34 + d * 0.31, Z1 - 0.645, Z1 - 0.61, 0.008, 2)
      works.box(chrome, x + 0.2, x + 0.4, 0.23 + d * 0.31, 0.25 + d * 0.31, Z1 - 0.665, Z1 - 0.645, 0.004, 1)
    }
  }
  works.bake()
  swivelChair(group, navy, chrome, 1.0, 2.75, Math.PI + 0.5)
  solids.push(aabb(X0, X1, 0, 2, 3.0, Z1))
  const vault = vaultDoor(group, m, 3.35)
  const sign = new Mesh(new PlaneGeometry(3.7, 0.58), new MeshStandardMaterial({ map: bankSignTexture(), roughness: 0.4 }))
  sign.position.set(-0.55, 3.02, Z1 - 0.045)
  sign.rotation.y = Math.PI
  group.add(tagStorey(sign, 0, 'wall', OUT.back))
  const board = new Piece('bank.sign', group)
  board.box(navy, -2.46, 1.36, 2.69, 3.35, Z1 - 0.04, Z1 - 0.014, 0.012, 2)
  board.bake({ castShadow: false, storey: 0, wall: OUT.back })
  const clock = wallClock(group, 'bank.clock', m, chrome, -0.55, 2.3, Z1 - 0.012, 1, 0.22)
  clock.set(9, 4)
  const calendar = new Mesh(new PlaneGeometry(0.42, 0.56), new MeshStandardMaterial({ map: calendarTexture(), roughness: 0.8 }))
  calendar.position.set(0.55, 2.2, Z1 - 0.016)
  calendar.rotation.y = Math.PI
  group.add(tagStorey(calendar, 0, 'wall', OUT.back))

  // === Customers' side ===
  // A writing bench with slips in pigeonholes and pens on chains.
  const bench = new Piece('bank.bench', group)
  bench.box(oak, X0 + 0.02, X0 + 0.52, 1.0, 1.045, -1.75, 0.35, 0.012, 3)
  for (const z of [-1.7, 0.27]) bench.box(oak, X0 + 0.03, X0 + 0.46, 0, 1.0, z, z + 0.05, 0.008, 2)
  bench.box(oak, X0 + 0.03, X0 + 0.16, 1.045, 1.28, -1.6, 0.2, 0.006, 1)
  for (let i = 0; i < 7; i += 1) {
    const z = -1.52 + i * 0.245
    bench.box(m.black, X0 + 0.155, X0 + 0.163, 1.07, 1.25, z, z + 0.2, 0, 1)
    bench.box([m.paper, mat(0xcfdce8, 0.9), mat(0xe8cfc6, 0.9)][i % 3]!, X0 + 0.1, X0 + 0.2, 1.075, 1.16, z + 0.01, z + 0.19, 0.002, 1)
  }
  for (const z of [-1.1, -0.2]) {
    bench.box(m.paper, X0 + 0.27, X0 + 0.41, 1.045, 1.049, z - 0.12, z + 0.1, 0.001, 1)
    bench.turned(m.black, X0 + 0.24, 1.045, z + 0.22, [[0, 0], [0.03, 0], [0.026, 0.02], [0.008, 0.03], [0, 0.03]], 16)
    bench.rod(m.black, [X0 + 0.24, 1.07, z + 0.22], [X0 + 0.2, 1.2, z + 0.26], 0.005)
    const chain: [number, number, number][] = []
    for (let i = 0; i <= 10; i += 1) chain.push([X0 + 0.2 + i * 0.012, 1.2 - Math.sin((i / 10) * Math.PI * 0.5) * 0.15, z + 0.26 - Math.sin((i / 10) * Math.PI) * 0.09])
    bench.tube(chrome, chain, 0.002, 24)
  }
  const benchGroup = bench.bake()
  solids.push(aabb(X0, X0 + 0.54, 0, 1.1, -1.78, 0.38))

  // Rates, on the right-hand wall.
  const rates = new Group()
  rates.name = 'bank.rates'
  group.add(rates)
  const frame = new Piece('bank.rates.frame', rates)
  frame.box(chrome, X1 - 0.05, X1 - 0.014, 1.2, 2.56, -1.5, -0.5, 0.01, 2)
  frame.bake({ castShadow: false, storey: 0, wall: OUT.right })
  const rate = new Mesh(new PlaneGeometry(0.94, 1.3), new MeshStandardMaterial({ map: ratesTexture(), roughness: 0.6 }))
  rate.position.set(X1 - 0.053, 1.88, -1.0)
  rate.rotation.y = -Math.PI / 2
  rates.add(tagStorey(rate, 0, 'wall', OUT.right))

  // Seats under the window, and a fern doing its best.
  const seats = new Piece('bank.seats', group)
  for (let i = 0; i < 3; i += 1) {
    const x = -3.75 + i * 0.62
    seats.box(navy, x - 0.27, x + 0.27, 0.4, 0.5, -3.3, -2.8, 0.035, 5)
    seats.box(navy, x - 0.27, x + 0.27, 0.54, 0.94, -3.42, -3.33, 0.03, 4)
  }
  seats.box(chrome, -4.0, -2.25, 0.34, 0.39, -3.1, -3.04, 0.006, 1)
  for (const x of [-3.85, -2.4]) seats.tube(chrome, [[x, 0.01, -2.84], [x, 0.03, -3.06], [x, 0.36, -3.08], [x, 0.4, -3.3], [x, 0.9, -3.4]], 0.016, 30)
  const seatsGroup = seats.bake()
  solids.push(aabb(-4.05, -2.2, 0, 0.95, -3.45, -2.78))
  const fern = new Piece('bank.fern', group)
  fern.turned(mat(0xb9b2a4, 0.6), 4.85, 0, -3.05, [[0, 0], [0.17, 0], [0.21, 0.34], [0.23, 0.36], [0.19, 0.35], [0, 0.32]], 24)
  const leaf = mat(0x4b7a42, 0.7)
  leaf.side = DoubleSide
  for (let i = 0; i < 26; i += 1) {
    const a = i * 2.4
    const reach = 0.3 + ((i * 7) % 5) * 0.055
    const lift = 0.62 - (i % 4) * 0.08
    fern.cloth(leaf, 2, 9, (u, v) => {
      const w = (u - 0.5) * 0.085 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1))
      const r = reach * v
      const y = 0.34 + lift * Math.sin(v * 2.1) * 0.75
      return [4.85 + Math.cos(a) * r - Math.sin(a) * w, y + Math.abs(u - 0.5) * 0.02, -3.05 + Math.sin(a) * r + Math.cos(a) * w]
    }, [0.1, 0.5])
  }
  fern.bake()
  solids.push(aabb(4.6, 5.1, 0, 0.7, -3.3, -2.8))

  // Brass posts and a rope, to keep a queue that has not turned up.
  const queue = new Piece('bank.queue', group)
  const rope = mat(0x7a2430, 0.85)
  const stands = [[-1.5, -0.6], [-1.5, -2.0], [1.05, -0.6]] as const
  for (const [x, z] of stands) {
    queue.turned(m.brass, x, 0, z, [[0, 0], [0.15, 0], [0.155, 0.015], [0.05, 0.04], [0.021, 0.07], [0.021, 0.9], [0.035, 0.92], [0.03, 0.95], [0.04, 0.98], [0, 1.02]], 24)
    solids.push(aabb(x - 0.12, x + 0.12, 0, 1.0, z - 0.12, z + 0.12))
  }
  queue.tube(rope, [[-1.5, 0.9, -2.0], [-1.5, 0.68, -1.65], [-1.5, 0.62, -1.3], [-1.5, 0.68, -0.95], [-1.5, 0.9, -0.6]], 0.018, 36)
  queue.bake()
  solids.push(aabb(-1.54, -1.46, 0, 0.95, -2.0, -0.6))

  // A green runner in front of the manager's bay.
  const runner = new Piece('bank.runner', group)
  runner.box(mat(0x21423a, 0.95), 1.78, 3.58, 0.002, 0.009, 0.14, 1.02, 0.001, 1)
  runner.box(m.brass, 1.78, 3.58, 0.009, 0.0105, 0.14, 0.175, 0, 1)
  runner.box(m.brass, 1.78, 3.58, 0.009, 0.0105, 0.985, 1.02, 0, 1)
  runner.box(m.brass, 1.78, 1.81, 0.009, 0.0105, 0.175, 0.985, 0, 1)
  runner.box(m.brass, 3.55, 3.58, 0.009, 0.0105, 0.175, 0.985, 0, 1)
  runner.bake({ castShadow: false })

  // The camera over the counter. It has its own opinion of everybody.
  const watch = new Piece('bank.camera', group)
  watch.rod(chrome, [X1 - 0.02, 2.95, 0.55], [X1 - 0.24, 2.92, 0.5], 0.014)
  watch.rod(laminate, [X1 - 0.2, 2.94, 0.52], [X1 - 0.5, 2.82, 0.32], 0.048)
  watch.rod(m.black, [X1 - 0.5, 2.82, 0.32], [X1 - 0.56, 2.796, 0.28], 0.03)
  watch.ball(mat(0xc02a1c, 0.4), X1 - 0.3, 2.95, 0.42, 0.007)
  const cameraGroup = watch.bake({ castShadow: false })

  // === Lights ===
  const tube = new MeshStandardMaterial({ color: 0xf4f6ee, emissive: 0xf2f6ea, emissiveIntensity: 1.5 })
  for (const [x, z] of [[-2.7, -1.2], [2.7, -1.2], [-2.7, 2.7], [2.7, 2.7]] as const) {
    const panel = new Piece('bank.light', group)
    panel.box(laminate, x - 0.68, x + 0.68, H - 0.07, H - 0.002, z - 0.34, z + 0.34, 0.01, 2)
    panel.box(tube, x - 0.6, x + 0.6, H - 0.078, H - 0.069, z - 0.27, z + 0.27, 0, 1)
    panel.bake({ castShadow: false, storey: 0 })
  }
  for (const [x, z, power] of [[0, 2.7, 6], [0, -0.7, 5]] as const) {
    const lamp = new PointLight(0xf6f4e6, power, 9, 1.6)
    lamp.position.set(x, 3.1, z)
    group.add(lamp)
  }

  return {
    group, solids, floors,
    inside: aabb(X0, X1, -2, 12, Z0, Z1),
    update(camera) {
      over.visible = camera.z < 1.35
    },
    props: {
      card, statement, bench: benchGroup, rates, vault, camera: cameraGroup, clock: clock.group, door: doorGroup, seats: seatsGroup, counter: counterGroup,
      ledger, slips, calendar: deskCalendar,
    },
  }
}

/** A round steel door as thick as a mattress, shut. */
function vaultDoor(parent: Object3D, m: LodgeMaterials, x: number): Group {
  const steel = mat(0x9aa1a3, 0.28, 0.85)
  const dark = mat(0x4b5356, 0.4, 0.7)
  const p = new Piece('bank.vault', parent)
  p.box(dark, x - 0.95, x + 0.95, 0.02, 2.2, Z1 - 0.2, Z1 - 0.02, 0.02, 3)
  p.rod(steel, [x, 1.1, Z1 - 0.18], [x, 1.1, Z1 - 0.36], 0.82)
  p.rod(dark, [x, 1.1, Z1 - 0.35], [x, 1.1, Z1 - 0.38], 0.66)
  p.rod(steel, [x, 1.1, Z1 - 0.37], [x, 1.1, Z1 - 0.4], 0.6)
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2
    p.ball(steel, x + Math.cos(a) * 0.74, 1.1 + Math.sin(a) * 0.74, Z1 - 0.362, 0.032, 1)
  }
  for (const y of [0.55, 1.65]) p.box(steel, x + 0.7, x + 0.98, y - 0.1, y + 0.1, Z1 - 0.34, Z1 - 0.16, 0.02, 3)
  // The wheel and the dial.
  p.rod(m.brass, [x, 1.1, Z1 - 0.4], [x, 1.1, Z1 - 0.52], 0.03)
  const ring: [number, number, number][] = []
  for (let i = 0; i < 20; i += 1) ring.push([x + Math.cos((i / 20) * Math.PI * 2) * 0.24, 1.1 + Math.sin((i / 20) * Math.PI * 2) * 0.24, Z1 - 0.5])
  p.tube(m.brass, ring, 0.016, 60, true)
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + 0.3
    p.rod(m.brass, [x, 1.1, Z1 - 0.5], [x + Math.cos(a) * 0.31, 1.1 + Math.sin(a) * 0.31, Z1 - 0.5], 0.011)
  }
  p.rod(m.black, [x, 1.5, Z1 - 0.4], [x, 1.5, Z1 - 0.44], 0.055)
  p.rod(steel, [x, 1.5, Z1 - 0.44], [x, 1.5, Z1 - 0.46], 0.03)
  return p.bake()
}
