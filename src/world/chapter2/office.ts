import { type Box3, DoubleSide, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type Object3D, PlaneGeometry, PointLight } from 'three'
import { OFFICE } from '../../materials/palette.ts'
import { painted } from '../../materials/painted.ts'
import { armchairPiece, type LodgeMaterials } from '../chapter1/groundFloor.ts'
import { panelDoor } from '../chapter1/joinery.ts'
import type { WalkableRegion } from '../collision.ts'
import { Piece, surface, type Point } from '../detail.ts'
import { aabb, mat, tagStorey } from '../kit.ts'
import { blindMaterial, deskPhone, folders, hangingCoat, outlook, pedestalDesk, sash, swivelChair, venetian, wallClock } from './fittings.ts'
import { certificateTexture, diaryTexture, doorGlassTexture, firmSignTexture, ledgerTexture, rugTexture, streetTexture, wallpaperTexture } from './office-art.ts'
import { buildRoom, OUT } from './room.ts'

/**
 * Sterling & Co., solicitors, up a flight off Acland Street. Late the same
 * afternoon: gold light through the blind, green paper, mahogany and law
 * reports.
 */

export interface Office {
  readonly group: Group
  readonly solids: Box3[]
  readonly floors: WalkableRegion[]
  readonly inside: Box3
  readonly props: Record<'ledger' | 'diary' | 'files' | 'safe' | 'deed' | 'birth' | 'books' | 'certificates' | 'window' | 'coats' | 'clock' | 'door' | 'desk', Object3D>
  /** Chapter 4: the safe door, and what the hands on the wall say. */
  setSafeOpen(open: boolean, atOnce?: boolean): void
  setClock(hours: number, minutes: number): void
  setCoat(there: boolean): void
  update(delta: number): void
}

const [X0, X1, Z0, Z1, H] = [-5.4, 5.4, -3.4, 3.8, 3.3]
const WINDOW = { a: -3.6, b: -2.1, y0: 0.95, y1: 2.6 } as const
/** The way out, in the right-hand wall. */
export const OFFICE_DOOR = { a: 0.55, b: 1.65, y1: 2.12 } as const

export function buildOffice(m: LodgeMaterials): Office {
  const group = new Group()
  group.name = 'office'
  const solids: Box3[] = []
  const floors: WalkableRegion[] = []

  const art = wallpaperTexture().image as HTMLCanvasElement
  const paper = painted(256, 1.0, (c, s) => c.drawImage(art, 0, 0, s, s), { roughness: 0.88 })
  const boards = surface('floorboards-oak', [1.8, 1.8], { roughness: 0.55, relief: 0.5, color: 0xa17a55 })
  const mahogany = surface('timber-dark', 0.9, { roughness: 0.42, relief: 0.35 })
  mahogany.color.setRGB(3.9, 2.1, 1.45)
  const dark = surface('timber-dark', 1.1, { roughness: 0.6, relief: 0.4 })
  dark.color.setRGB(2.3, 1.35, 0.95)
  const oxblood = mat(OFFICE.leather, 0.42)
  const inlay = mat(OFFICE.leatherTop, 0.62)
  const iron = mat(OFFICE.steel, 0.42, 0.5)
  const marble = surface('marble-step', 1.4, { roughness: 0.25, relief: 0.1, color: 0xcfcac2 })

  buildRoom(group, solids, floors, {
    x0: X0, x1: X1, z0: Z0, z1: Z1, height: H, thick: 0.2,
    outside: m.painted, lining: paper, boards, overhead: m.plaster,
    trim: { skirting: dark, rail: dark, plaster: m.plaster, dado: { material: dark, height: 1.0 } },
    holes: [
      { side: 'back', a: WINDOW.a, b: WINDOW.b, y0: WINDOW.y0, y1: WINDOW.y1 },
      { side: 'right', a: OFFICE_DOOR.a, b: OFFICE_DOOR.b, y0: -0.12, y1: OFFICE_DOOR.y1 },
    ],
    tread: 'floorboard',
  })

  // === Window, blind and drapes ===
  const window = new Group()
  window.name = 'office.window'
  group.add(window)
  sash(window, m, dark, WINDOW.a, WINDOW.b, WINDOW.y0, WINDOW.y1, Z1, 1)
  venetian(window, blindMaterial(OFFICE.blind), WINDOW.a + 0.02, WINDOW.b - 0.02, WINDOW.y1, 1.95, Z1 - 0.03, 1, 0.6)
  const view = outlook(group, streetTexture(), -2.85, 1.85, Z1 + 1.8, 6.6, 4.95, 1)
  view.color.setScalar(1.45)
  const velvet = mat(0x23402f, 0.9)
  velvet.side = DoubleSide
  const drapes = new Piece('office.drapes', window)
  for (const side of [-1, 1]) {
    const outer = side < 0 ? WINDOW.a - 0.3 : WINDOW.b + 0.3
    drapes.cloth(velvet, 48, 22, (u, v) => {
      const y = 0.03 + 2.78 * v
      const tie = Math.exp(-(((y - 1.1) / 0.36) ** 2))
      const spread = -side * 0.46 * (1 - 0.55 * tie)
      return [outer + spread * u, y, Z1 - 0.13 - Math.sin(u * Math.PI * 11) * (0.034 - 0.016 * tie)]
    }, [0.9, 2.7])
    drapes.tube(m.brass, [[outer, 1.15, Z1 - 0.03], [outer - side * 0.14, 1.08, Z1 - 0.19], [outer - side * 0.26, 1.15, Z1 - 0.08]], 0.011, 14)
    drapes.ball(m.brass, outer + side * 0.12, 2.84, Z1 - 0.13, 0.038)
  }
  drapes.rod(m.brass, [WINDOW.a - 0.4, 2.84, Z1 - 0.13], [WINDOW.b + 0.4, 2.84, Z1 - 0.13], 0.017)
  drapes.bake({ storey: 0 })

  // === Door, with the firm's name in the glass ===
  const door = new Group()
  door.name = 'office.door'
  door.position.set(X1 + 0.02, 0, OFFICE_DOOR.a)
  door.rotation.y = -Math.PI / 2
  const leaf = new Piece('office.door.leaf', door)
  panelDoor(leaf, mahogany, m.brass, OFFICE_DOOR.b - OFFICE_DOOR.a, OFFICE_DOOR.y1)
  leaf.bake({ storey: 0, wall: OUT.right })
  const etched = new Mesh(new PlaneGeometry(0.62, 0.82), new MeshStandardMaterial({ map: doorGlassTexture(), roughness: 0.3, emissive: 0xb9c4b0, emissiveIntensity: 0.12 }))
  etched.position.set(0.55, 1.55, 0.026)
  door.add(tagStorey(etched, 0, 'wall', OUT.right))
  group.add(door)
  const frame = new Piece('office.door.frame', group)
  for (const z of [OFFICE_DOOR.a - 0.12, OFFICE_DOOR.b]) frame.box(dark, X1 - 0.055, X1 + 0.02, 0, OFFICE_DOOR.y1 + 0.12, z, z + 0.12, 0.012, 2)
  frame.box(dark, X1 - 0.07, X1 + 0.02, OFFICE_DOOR.y1, OFFICE_DOOR.y1 + 0.16, OFFICE_DOOR.a - 0.16, OFFICE_DOOR.b + 0.16, 0.014, 3)
  frame.bake({ storey: 0, wall: OUT.right })
  solids.push(aabb(X1 - 0.02, X1 + 0.2, 0, 2.2, OFFICE_DOOR.a, OFFICE_DOOR.b))

  // === Sterling's desk ===
  const [dx0, dx1, dz0, dz1, dy] = [-0.2, 2.75, 1.85, 2.72, 0.79]
  const desk = new Piece('office.desk', group)
  pedestalDesk(desk, { timber: mahogany, top: mahogany, handle: m.brass }, dx0, dx1, dz0, dz1, dy, 1)
  // The clients' side: raised panels.
  for (let i = 0; i < 4; i += 1) {
    const a = dx0 + 0.1 + (i * (dx1 - dx0 - 0.2)) / 4
    const b = a + (dx1 - dx0 - 0.2) / 4
    desk.box(mahogany, a, b, 0.06, dy - 0.05, dz0 + 0.045, dz0 + 0.07, 0.006, 1)
    desk.box(mahogany, a + 0.07, b - 0.07, 0.17, dy - 0.15, dz0 + 0.028, dz0 + 0.06, 0.018, 3)
  }
  desk.moulding(mahogany, [dx0, dz0], [dx1, dz0], dy - 0.07, [0, -1], [[0, 0], [0.012, 0.004], [0.022, 0.03], [0.022, 0.05], [0, 0.05]])
  desk.box(inlay, dx0 + 0.16, dx1 - 0.16, dy - 0.002, dy + 0.003, dz0 + 0.12, dz1 - 0.12, 0.002, 1)
  for (const [a, b, c, d] of [[dx0 + 0.15, dx1 - 0.15, dz0 + 0.112, dz0 + 0.122], [dx0 + 0.15, dx1 - 0.15, dz1 - 0.122, dz1 - 0.112]] as const) desk.box(m.brass, a, b, dy, dy + 0.0035, c, d, 0, 1)
  // Blotter, tray of letters, fountain pens, a paperweight.
  desk.box(oxblood, 1.02, 1.66, dy + 0.002, dy + 0.01, 2.18, 2.6, 0.004, 1)
  desk.box(m.paper, 1.07, 1.61, dy + 0.009, dy + 0.012, 2.21, 2.57, 0.001, 1)
  desk.box(m.black, 1.08, 1.56, dy + 0.003, dy + 0.028, 1.96, 2.07, 0.008, 2)
  for (const x of [1.18, 1.46]) {
    desk.turned(m.brass, x, dy + 0.026, 2.015, [[0, 0], [0.022, 0], [0.018, 0.02], [0.008, 0.03], [0, 0.03]], 16)
    desk.rod(m.black, [x, dy + 0.045, 2.015], [x + 0.05, dy + 0.18, 1.98], 0.007, 0.004)
  }
  for (let i = 0; i < 3; i += 1) desk.box(m.paper, 2.42 + i * 0.012, 2.64 + i * 0.012, dy + 0.02 + i * 0.012, dy + 0.026 + i * 0.012, 2.34, 2.64, 0.001, 1)
  for (const z of [2.32, 2.66]) desk.tube(m.brass, [[2.4, dy + 0.08, z], [2.42, dy + 0.012, z], [2.66, dy + 0.012, z], [2.68, dy + 0.08, z]], 0.004, 16)
  desk.turned(new MeshPhysicalMaterial({ color: 0x4f7a66, roughness: 0.05, clearcoat: 1 }), 1.78, dy, 2.48, [[0, 0], [0.035, 0], [0.04, 0.014], [0.03, 0.034], [0, 0.044]], 22)
  const covers = [0x5c241f, 0x2c4334, 0x2f3a54]
  covers.forEach((c, i) => {
    desk.box(mat(c, 0.6), -0.1, 0.16, dy + i * 0.046, dy + 0.044 + i * 0.046, 1.98 + i * 0.01, 2.17 + i * 0.01, 0.006, 2)
    desk.box(m.paper, -0.09, 0.163, dy + 0.006 + i * 0.046, dy + 0.038 + i * 0.046, 1.986 + i * 0.01, 2.164 + i * 0.01, 0.002, 1)
  })
  const deskGroup = desk.bake()
  solids.push(aabb(dx0 - 0.03, dx1 + 0.03, 0, 0.9, dz0 - 0.03, dz1 + 0.02))
  bankersLamp(group, m, 0.24, dy, 2.46)
  deskPhone(group, m.black, m.cream, 2.5, dy, 2.12, 0)

  // The trust ledger and the desk diary, open on the desk for anyone to read upside down.
  const ledger = openBook(group, 'office.ledger', ledgerTexture(), mat(0x3b2a1d, 0.7), 0.68, dy, 2.18, 0.5, 0.32)
  const diary = openBook(group, 'office.diary', diaryTexture(), oxblood, 2.02, dy, 2.24, 0.42, 0.27)

  // His chair, and two for clients.
  swivelChair(group, oxblood, m.brass, 1.95, 3.34, Math.PI + 0.35, true)
  solids.push(aabb(1.68, 2.22, 0, 1.2, 3.08, 3.6))
  for (const [x, turn] of [[0.45, 0.14], [2.15, -0.16]] as const) {
    clientChair(group, mahogany, oxblood, m, x, 0.95, turn)
    solids.push(aabb(x - 0.3, x + 0.3, 0, 0.95, 0.66, 1.24))
  }

  // === Back wall ===
  const sign = new Mesh(new PlaneGeometry(1.7, 0.283), new MeshStandardMaterial({ map: firmSignTexture(), roughness: 0.45 }))
  sign.position.set(1.45, 2.36, Z1 - 0.042)
  sign.rotation.y = Math.PI
  group.add(tagStorey(sign, 0, 'wall', OUT.back))
  const plaque = new Piece('office.sign', group)
  plaque.box(dark, 0.57, 2.33, 2.19, 2.53, Z1 - 0.04, Z1 - 0.01, 0.01, 2)
  plaque.bake({ castShadow: false, storey: 0, wall: OUT.back })
  const clock = wallClock(group, 'office.clock', m, mahogany, -0.05, 2.4, Z1 - 0.012, 1, 0.17)
  clock.set(4, 15)

  const certificates = new Group()
  certificates.name = 'office.certificates'
  group.add(certificates)
  const frames = new Piece('office.certificates.frames', certificates)
  const prints = [[-1.35, 2.08, 'Barrister', 'E. Sterling', '1974'], [-0.75, 2.02, 'Solicitor', 'E. Sterling', '1971'], [-1.06, 1.46, 'Commissioner', 'E. Sterling', '1978']] as const
  prints.forEach(([x, y, title, name, year], i) => {
    const [w, h] = i === 2 ? [0.36, 0.45] : [0.4, 0.5]
    frames.box(m.black, x - w / 2 - 0.03, x + w / 2 + 0.03, y - h / 2 - 0.03, y + h / 2 + 0.03, Z1 - 0.034, Z1 - 0.012, 0.008, 2)
    frames.box(m.brass, x - w / 2 - 0.008, x + w / 2 + 0.008, y - h / 2 - 0.008, y + h / 2 + 0.008, Z1 - 0.037, Z1 - 0.03, 0.002, 1)
    const mesh = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map: certificateTexture(title, name, year), roughness: 0.3 }))
    mesh.position.set(x, y, Z1 - 0.0385)
    mesh.rotation.y = Math.PI
    certificates.add(tagStorey(mesh, 0, 'wall', OUT.back))
  })
  frames.bake({ castShadow: false, storey: 0, wall: OUT.back })

  const { safe, leaf: safeDoor, deed: trustPapers, birth } = safePiece(group, m, iron)
  let ajar = 0
  let ajarGoal = 0
  solids.push(aabb(3.38, 4.28, 0, 1.3, 3.0, 3.8))

  // === Law reports ===
  const books = new Group()
  books.name = 'office.books'
  group.add(books)
  bookcase(books, dark, 1.36, 2.55, 6).position.set(-4.52, 0, Z1 - 0.02)
  solids.push(aabb(-5.24, -3.82, 0, 2.6, 3.38, 3.8))
  for (const [x, w] of [[-1.95, 1.7], [-0.15, 1.7], [1.65, 1.7]] as const) {
    const shelf = bookcase(group, dark, w, 2.55, 6)
    shelf.position.set(x, 0, Z0 + 0.02)
    shelf.rotation.y = Math.PI
  }
  solids.push(aabb(-2.84, 2.54, 0, 2.6, Z0, Z0 + 0.42))

  // === Client files: oak cabinets with brass pulls ===
  const files = new Piece('office.files', group)
  for (let i = 0; i < 3; i += 1) {
    const a = 0.45 + i * 0.6
    files.box(mahogany, X0 + 0.02, X0 + 0.58, 0.02, 1.36, a, a + 0.59, 0.01, 2)
    for (let d = 0; d < 4; d += 1) {
      const y = 0.06 + d * 0.325
      files.box(mahogany, X0 + 0.57, X0 + 0.6, y, y + 0.3, a + 0.025, a + 0.565, 0.01, 2)
      files.box(m.brass, X0 + 0.598, X0 + 0.608, y + 0.18, y + 0.24, a + 0.22, a + 0.37, 0.003, 1)
      files.box(m.paper, X0 + 0.606, X0 + 0.61, y + 0.188, y + 0.232, a + 0.228, a + 0.362, 0, 1)
      files.turned(m.brass, X0 + 0.62, y + 0.1, a + 0.295, [[0, -0.02], [0.018, -0.014], [0.022, 0], [0.018, 0.014], [0, 0.02]], 14)
    }
  }
  files.box(mahogany, X0 + 0.012, X0 + 0.63, 1.36, 1.4, 0.42, 2.27, 0.012, 3)
  const deed = mat(0x1e2420, 0.35, 0.4)
  for (const [z, w] of [[0.8, 0.46], [1.42, 0.4]] as const) {
    files.box(deed, X0 + 0.12, X0 + 0.48, 1.4, 1.62, z - w / 2, z + w / 2, 0.012, 3)
    files.box(deed, X0 + 0.11, X0 + 0.49, 1.6, 1.655, z - w / 2 - 0.01, z + w / 2 + 0.01, 0.014, 3)
    files.box(m.brass, X0 + 0.488, X0 + 0.498, 1.55, 1.62, z - 0.03, z + 0.03, 0.003, 1)
  }
  folders(files, X0 + 0.3, 1.4, 1.98, 7, 1)
  const filesGroup = files.bake()
  solids.push(aabb(X0, X0 + 0.65, 0, 1.4, 0.42, 2.27))

  // === Fireplace corner ===
  fireplace(group, m, marble, dark)
  solids.push(aabb(X0, X0 + 0.42, 0, 1.3, -2.55, -0.95))
  const chairs = { ...m, velvet: oxblood }
  armchairPiece(group, chairs, -3.5, -2.55, -0.45)
  armchairPiece(group, chairs, -3.45, -0.85, Math.PI + 0.4)
  solids.push(aabb(-4.0, -3.0, 0, 1.0, -3.0, -2.08), aabb(-3.95, -2.95, 0, 1.0, -1.32, -0.38))
  const occasional = new Piece('office.side-table', group)
  occasional.turned(mahogany, -2.95, 0, -1.72, [[0, 0.02], [0.05, 0.03], [0.03, 0.1], [0.045, 0.3], [0.025, 0.4], [0.05, 0.5], [0.27, 0.52], [0.285, 0.535], [0.27, 0.55], [0, 0.55]], 30)
  for (const a of [0.4, 2.5, 4.6]) occasional.tube(mahogany, [[-2.95, 0.12, -1.72], [-2.95 + Math.cos(a) * 0.14, 0.09, -1.72 + Math.sin(a) * 0.14], [-2.95 + Math.cos(a) * 0.24, 0.015, -1.72 + Math.sin(a) * 0.24]], 0.018, 12)
  const crystal = new MeshPhysicalMaterial({ color: 0xe6efec, transparent: true, opacity: 0.45, roughness: 0.04 })
  const whisky = mat(0x9a5a1a, 0.12)
  occasional.turned(m.steel, -2.95, 0.55, -1.72, [[0, 0.004], [0.16, 0.004], [0.17, 0.014], [0.155, 0.01], [0, 0.008]], 30)
  occasional.turned(crystal, -2.99, 0.56, -1.76, [[0, 0], [0.05, 0], [0.052, 0.1], [0.02, 0.14], [0.018, 0.18], [0.03, 0.185], [0.022, 0.2], [0.026, 0.225], [0, 0.235]], 18)
  occasional.turned(whisky, -2.99, 0.563, -1.76, [[0, 0], [0.045, 0], [0.047, 0.07], [0, 0.07]], 18)
  for (const [x, z] of [[-2.88, -1.66], [-2.87, -1.78]] as const) occasional.turned(crystal, x, 0.56, z, [[0, 0], [0.028, 0], [0.032, 0.07]], 16)
  occasional.bake()
  solids.push(aabb(-3.2, -2.7, 0, 0.6, -1.97, -1.47))

  // === Rug ===
  const rug = new Piece('office.rug', group)
  const weave = new MeshStandardMaterial({ map: rugTexture(), roughness: 1 })
  rug.box(mat(0x3b161c, 1), -2.42, 1.62, 0.001, 0.012, -2.62, 0.22, 0.004, 1)
  rug.add(weave, new PlaneGeometry(4, 2.8).rotateX(-Math.PI / 2).translate(-0.4, 0.0135, -1.2), { keepUV: true })
  rug.bake({ castShadow: false })

  // === Coat stand, umbrella, a globe, and a palm that wants water ===
  const coats = new Piece('office.coats', group)
  coats.turned(dark, 4.3, 0, -2.35, [[0, 0], [0.22, 0], [0.22, 0.025], [0.08, 0.05], [0.03, 0.1], [0.036, 0.4], [0.024, 0.6], [0.022, 1.6], [0.036, 1.66], [0.03, 1.74], [0.045, 1.8], [0, 1.86]], 20)
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2
    coats.tube(dark, [[4.3, 1.55, -2.35], [4.3 + Math.cos(a) * 0.14, 1.56, -2.35 + Math.sin(a) * 0.14], [4.3 + Math.cos(a) * 0.2, 1.7, -2.35 + Math.sin(a) * 0.2], [4.3 + Math.cos(a) * 0.16, 1.76, -2.35 + Math.sin(a) * 0.16]], 0.013, 18)
  }
  coats.turned(mat(0x2b2622, 0.9), 4.45, 1.7, -2.42, [[0.16, 0], [0.165, 0.01], [0.09, 0.02], [0.085, 0.1], [0.06, 0.12], [0, 0.11]], 26)
  const coatsGroup = coats.bake()
  const wool = blindMaterial(OFFICE.coat)
  wool.roughness = 0.97
  const overcoat = new Group()
  overcoat.name = 'office.overcoat'
  group.add(overcoat)
  hangingCoat(overcoat, wool, m.black, 4.17, 1.64, -2.22, -0.8, 1.05)
  solids.push(aabb(4.0, 4.6, 0, 1.8, -2.62, -2.05))

  const globe = new Piece('office.globe', group)
  globe.turned(mahogany, 3.15, 0, -2.85, [[0, 0], [0.2, 0], [0.2, 0.03], [0.05, 0.07], [0.03, 0.3], [0.05, 0.42], [0.03, 0.5], [0, 0.5]], 22)
  const ring: [number, number, number][] = []
  for (let i = 0; i < 20; i += 1) ring.push([3.15 + Math.cos((i / 20) * Math.PI * 2) * 0.27, 0.78 + Math.sin((i / 20) * Math.PI * 2) * 0.27, -2.85])
  globe.tube(m.brass, ring, 0.009, 50, true)
  globe.ball(painted(256, [0.5, 0.5], (c, s, random) => {
    c.fillStyle = '#8fa39a'
    c.fillRect(0, 0, s, s)
    c.fillStyle = '#c2a873'
    for (let i = 0; i < 16; i += 1) {
      c.beginPath()
      c.ellipse(random() * s, random() * s, 14 + random() * 30, 10 + random() * 18, random() * 3, 0, 7)
      c.fill()
    }
  }, { roughness: 0.4 }), 3.15, 0.78, -2.85, 0.24)
  globe.bake()
  solids.push(aabb(2.9, 3.4, 0, 1.1, -3.1, -2.6))
  palm(group, m, 4.95, -0.35)
  solids.push(aabb(4.72, 5.18, 0, 1.0, -0.58, -0.12))

  // Ceiling rose and an opal globe.
  const pendant = new Piece('office.pendant', group)
  pendant.turned(m.plaster, 0, H, -0.6, [[0, -0.06], [0.06, -0.05], [0.1, -0.03], [0.22, -0.03], [0.26, -0.012], [0.36, -0.01], [0.38, 0]], 36)
  pendant.rod(m.brass, [0, H - 0.04, -0.6], [0, H - 0.6, -0.6], 0.008)
  pendant.turned(m.brass, 0, H - 0.66, -0.6, [[0.06, 0], [0.07, 0.03], [0.02, 0.07], [0, 0.08]], 22)
  pendant.ball(new MeshStandardMaterial({ color: 0xf6ead0, emissive: 0xffd9a0, emissiveIntensity: 0.7, roughness: 0.4 }), 0, H - 0.78, -0.6, 0.15, 0.9)
  pendant.bake({ castShadow: false, storey: 0 })

  const lamp = new PointLight(0xffc87a, 3.2, 4.5, 1.8)
  lamp.position.set(0.24, dy + 0.3, 2.36)
  const fill = new PointLight(0xffdcae, 4.5, 9, 1.6)
  fill.position.set(0, 2.3, -0.6)
  group.add(lamp, fill)

  return {
    group, solids, floors,
    inside: aabb(X0, X1, -2, 12, Z0, Z1),
    setSafeOpen(open, atOnce = false) {
      ajarGoal = open ? 1 : 0
      if (atOnce) safeDoor.rotation.y = -(ajar = ajarGoal) * SAFE_SWING
    },
    setClock: clock.set,
    setCoat(there) { overcoat.visible = there },
    update(delta) {
      if (ajar === ajarGoal) return
      ajar = ajar < ajarGoal ? Math.min(ajarGoal, ajar + delta * 0.8) : Math.max(ajarGoal, ajar - delta * 0.8)
      safeDoor.rotation.y = -ajar * ajar * (3 - 2 * ajar) * SAFE_SWING
    },
    props: { ledger, diary, files: filesGroup, safe, deed: trustPapers, birth, books, certificates, window, coats: coatsGroup, clock: clock.group, door, desk: deskGroup },
  }
}

function bankersLamp(parent: Object3D, m: LodgeMaterials, x: number, y: number, z: number): void {
  const p = new Piece('office.lamp', parent)
  p.turned(m.brass, x, y, z, [[0, 0], [0.095, 0], [0.1, 0.012], [0.07, 0.03], [0.02, 0.045], [0.012, 0.08], [0.012, 0.32], [0.02, 0.34], [0, 0.36]], 28)
  p.tube(m.brass, [[x - 0.14, y + 0.33, z], [x - 0.08, y + 0.35, z], [x + 0.08, y + 0.35, z], [x + 0.14, y + 0.33, z]], 0.007, 16)
  const glass = new MeshPhysicalMaterial({ color: 0x1f6a44, roughness: 0.12, clearcoat: 1, emissive: 0x1d7a48, emissiveIntensity: 0.55, side: DoubleSide })
  p.cloth(glass, 24, 14, (u, v) => {
    const a = (v - 0.5) * 2.5
    const end = 1 - 0.16 * Math.abs(u * 2 - 1) ** 6
    return [x - 0.16 + 0.32 * u, y + 0.29 + Math.cos(a) * 0.095 * end, z + Math.sin(a) * 0.1 * end]
  }, [1, 1])
  p.rod(new MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffdc9a, emissiveIntensity: 2.4 }), [x - 0.1, y + 0.325, z], [x + 0.1, y + 0.325, z], 0.018)
  p.rod(m.brass, [x + 0.05, y + 0.3, z + 0.04], [x + 0.05, y + 0.21, z + 0.04], 0.002)
  p.bake({ castShadow: false })
}

/** A bound volume lying open, its two pages printed from one picture. */
function openBook(parent: Object3D, name: string, map: ReturnType<typeof ledgerTexture>, cover: MeshStandardMaterial, x: number, y: number, z: number, width: number, depth: number): Group {
  const p = new Piece(name, parent)
  p.box(cover, -width / 2 - 0.015, width / 2 + 0.015, 0.004, 0.012, -depth / 2 - 0.012, depth / 2 + 0.012, 0.003, 1)
  const page = new MeshStandardMaterial({ map, roughness: 0.92, side: DoubleSide })
  const lift = (u: number): number => {
    const t = Math.abs(u * 2 - 1)
    return 0.014 + 0.026 * Math.sin(Math.min(1, t * 1.3) * Math.PI) * (1 - t * 0.4) + (1 - t) * 0.003
  }
  // Turned to face the man behind the desk.
  p.cloth(page, 32, 1, (u, v) => [width / 2 - width * u, lift(u) + 0.004, -depth / 2 + depth * (1 - (1 - v))], [1, 1])
  p.box(mat(0xd9cfb6, 0.95), -width / 2 + 0.004, width / 2 - 0.004, 0.011, 0.018, -depth / 2 + 0.002, depth / 2 - 0.002, 0.002, 1)
  p.box(mat(0x8e2a22, 0.8), -0.006, 0.006, 0.02, 0.0215, -depth / 2 - 0.06, depth / 2 - 0.02, 0, 1)
  const group = p.bake({ castShadow: false })
  group.position.set(x, y, z)
  return group
}

function clientChair(parent: Object3D, timber: MeshStandardMaterial, leather: MeshStandardMaterial, m: LodgeMaterials, x: number, z: number, turn: number): void {
  const p = new Piece('office.chair', parent)
  p.box(timber, -0.27, 0.27, 0.36, 0.42, -0.25, 0.26, 0.012, 3)
  p.box(leather, -0.25, 0.25, 0.41, 0.49, -0.22, 0.25, 0.035, 4)
  p.box(leather, -0.22, 0.22, 0.6, 0.93, -0.285, -0.225, 0.028, 4)
  p.box(timber, -0.27, 0.27, 0.93, 0.99, -0.3, -0.24, 0.02, 4)
  for (const s of [-1, 1]) {
    p.tube(timber, [[s * 0.24, 0, -0.3], [s * 0.24, 0.4, -0.23], [s * 0.245, 0.7, -0.25], [s * 0.245, 0.96, -0.275]], 0.021, 20)
    p.turned(timber, s * 0.24, 0, 0.22, [[0, 0], [0.016, 0], [0.022, 0.05], [0.017, 0.1], [0.027, 0.32], [0.027, 0.38], [0, 0.38]], 16)
    p.tube(timber, [[s * 0.25, 0.68, -0.25], [s * 0.29, 0.69, -0.05], [s * 0.29, 0.67, 0.15], [s * 0.26, 0.62, 0.2], [s * 0.245, 0.4, 0.21]], 0.018, 24)
  }
  for (let i = 0; i < 12; i += 1) p.ball(m.brass, -0.23 + i * 0.042, 0.42, 0.262, 0.007)
  const group = p.bake()
  group.position.set(x, 0, z)
  group.rotation.y = turn
}

const SAFE_SWING = 1.85

/** The firm's safe: cast iron, a dial, a wheel and a deed box with Crystal's name on it. */
function safePiece(parent: Object3D, m: LodgeMaterials, iron: MeshStandardMaterial): Record<'safe' | 'leaf' | 'deed' | 'birth', Group> {
  const safe = new Group()
  safe.name = 'office.safe'
  parent.add(safe)
  const p = new Piece('office.safe.body', safe)
  const [x0, x1, z0, z1] = [3.4, 4.26, 3.08, 3.74]
  const lining = mat(0x3a2f26, 0.9)
  // A box with a hollow in it.
  p.box(iron, x0, x0 + 0.1, 0.08, 1.28, z0 + 0.04, z1, 0.02, 3)
  p.box(iron, x1 - 0.1, x1, 0.08, 1.28, z0 + 0.04, z1, 0.02, 3)
  p.box(iron, x0 + 0.02, x1 - 0.02, 1.15, 1.28, z0 + 0.04, z1, 0.02, 3)
  p.box(iron, x0 + 0.02, x1 - 0.02, 0.08, 0.2, z0 + 0.04, z1, 0.02, 3)
  p.box(lining, x0 + 0.08, x1 - 0.08, 0.18, 1.17, z1 - 0.12, z1 - 0.1, 0, 1)
  for (const [a, b] of [[x0 + 0.098, x0 + 0.104], [x1 - 0.104, x1 - 0.098]] as const) p.box(lining, a, b, 0.2, 1.15, z0 + 0.06, z1 - 0.1, 0, 1)
  p.box(lining, x0 + 0.1, x1 - 0.1, 0.68, 0.7, z0 + 0.12, z1 - 0.1, 0.004, 1)
  for (const x of [x0 + 0.1, x1 - 0.1]) for (const z of [z0 + 0.12, z1 - 0.08]) p.turned(iron, x, 0, z, [[0, 0], [0.04, 0], [0.045, 0.03], [0.035, 0.085], [0, 0.085]], 16)
  p.box(mat(0x5a4327, 0.8), x0 + 0.1, x0 + 0.5, 1.28, 1.42, 3.3, 3.6, 0.01, 2)
  p.turned(m.brass, x1 - 0.2, 1.28, 3.42, [[0, 0], [0.05, 0], [0.05, 0.01], [0.012, 0.03], [0.012, 0.18], [0.03, 0.2], [0.03, 0.215], [0, 0.215]], 18)
  // Cash book, bundles of deeds in pink tape, and the box itself, lid back.
  const tape = mat(0xc97a83, 0.8)
  const tin = mat(0x1e2420, 0.35, 0.4)
  for (let i = 0; i < 3; i += 1) {
    const y = 0.2 + i * 0.062
    p.box(m.paper, x0 + 0.16, x0 + 0.42, y, y + 0.055, 3.28, 3.6, 0.008, 2)
    p.box(tape, x0 + 0.275, x0 + 0.292, y - 0.001, y + 0.057, 3.277, 3.603, 0.002, 1)
  }
  p.box(mat(0x5c241f, 0.6), x0 + 0.5, x0 + 0.7, 0.2, 0.5, 3.3, 3.6, 0.006, 2)
  for (const [a, b, c, d] of [[3.52, 4.14, 3.24, 3.25], [3.52, 4.14, 3.59, 3.6], [3.52, 3.53, 3.24, 3.6], [4.13, 4.14, 3.24, 3.6]] as const) p.box(tin, a, b, 0.7, 0.84, c, d, 0.003, 1)
  p.box(tin, 3.52, 4.14, 0.7, 0.71, 3.24, 3.6, 0, 1)
  p.box(tin, 3.515, 4.145, 0.84, 1.1, 3.605, 3.62, 0.004, 1)
  p.box(m.paper, 3.72, 3.94, 0.745, 0.8, 3.234, 3.241, 0, 1)
  p.box(m.paper, 3.55, 4.11, 0.712, 0.79, 3.27, 3.58, 0.006, 1)
  p.bake()

  const paper = (name: string, x: number, turn: number, tint: number): Group => {
    const sheet = new Piece(name, safe)
    sheet.box(mat(tint, 0.9), -0.12, 0.12, 0, 0.012, -0.16, 0.16, 0.002, 1)
    for (let i = 0; i < 7; i += 1) sheet.box(mat(0x4a4338, 0.9), -0.09, 0.07 - (i % 3) * 0.03, 0.012, 0.0126, -0.12 + i * 0.034, -0.116 + i * 0.034, 0, 1)
    if (name === 'office.deed') sheet.box(tape, -0.122, 0.122, 0.001, 0.0135, 0.04, 0.056, 0, 1)
    const holder = sheet.bake({ castShadow: false })
    holder.position.set(x, 0.795, 3.4)
    holder.rotation.set(-0.12, turn, 0)
    return holder
  }
  const deed = paper('office.deed', 3.68, 0.1, 0xe9dfc4)
  const birth = paper('office.birth', 3.98, -0.14, 0xd5e0d2)

  // The door, on hinges down its right-hand side.
  const leaf = new Group()
  leaf.name = 'office.safe.door'
  leaf.position.set(x1 - 0.05, 0, z0 + 0.03)
  safe.add(leaf)
  const d = new Piece('office.safe.leaf', leaf)
  const [ox, oz] = [leaf.position.x, leaf.position.z]
  const box = (material: MeshStandardMaterial, a: number, b: number, y0: number, y1: number, c: number, e: number, r: number, k: number): void => { d.box(material, a - ox, b - ox, y0, y1, c - oz, e - oz, r, k) }
  const at = (x: number, y: number, z: number): [number, number, number] => [x - ox, y, z - oz]
  box(iron, x0 + 0.05, x1 - 0.05, 0.14, 1.22, z0, z0 + 0.06, 0.02, 4)
  box(iron, x0 + 0.11, x1 - 0.11, 0.2, 1.16, z0 - 0.014, z0 + 0.02, 0.014, 3)
  box(lining, x0 + 0.13, x1 - 0.13, 0.24, 1.12, z0 + 0.055, z0 + 0.075, 0.004, 1)
  for (const y of [0.34, 1.0]) d.rod(iron, at(x1 - 0.04, y - 0.07, z0 - 0.01), at(x1 - 0.04, y + 0.07, z0 - 0.01), 0.028)
  for (const y of [0.4, 0.68, 0.96]) d.rod(m.steel, at(x0 + 0.02, y, z0 + 0.045), at(x0 + 0.1, y, z0 + 0.045), 0.016)
  const cx = (x0 + x1) / 2
  d.rod(m.brass, at(cx, 0.82, z0 - 0.012), at(cx, 0.82, z0 - 0.045), 0.062)
  d.rod(m.black, at(cx, 0.82, z0 - 0.045), at(cx, 0.82, z0 - 0.052), 0.048)
  for (let i = 0; i < 20; i += 1) {
    const a = (i / 20) * Math.PI * 2
    d.ball(m.brass, ...at(cx + Math.sin(a) * 0.04, 0.82 + Math.cos(a) * 0.04, z0 - 0.053), 0.003)
  }
  d.ball(m.brass, ...at(cx, 0.82, z0 - 0.064), 0.018)
  for (let i = 0; i < 3; i += 1) {
    const a = 0.5 + (i / 3) * Math.PI * 2
    d.rod(m.brass, at(cx - 0.16, 0.6, z0 - 0.04), at(cx - 0.16 + Math.cos(a) * 0.1, 0.6 + Math.sin(a) * 0.1, z0 - 0.045), 0.009)
    d.ball(m.brass, ...at(cx - 0.16 + Math.cos(a) * 0.1, 0.6 + Math.sin(a) * 0.1, z0 - 0.045), 0.016)
  }
  d.rod(m.brass, at(cx - 0.16, 0.6, z0 - 0.01), at(cx - 0.16, 0.6, z0 - 0.06), 0.022)
  box(m.brass, cx - 0.13, cx + 0.13, 1.02, 1.09, z0 - 0.02, z0 - 0.012, 0.004, 1)
  d.bake()
  return { safe, leaf, deed, birth }
}

/** Shelves of law reports. Stands with its back at z = 0, facing -Z. */
function bookcase(parent: Object3D, timber: MeshStandardMaterial, width: number, height: number, shelves: number): Group {
  const p = new Piece('office.bookcase', parent)
  const [a, b, depth] = [-width / 2, width / 2, 0.34]
  p.box(timber, a, b, 0.05, height, -0.02, 0, 0, 1)
  for (const x of [a, b - 0.04]) p.box(timber, x, x + 0.04, 0, height, -depth, 0, 0.008, 2)
  p.box(timber, a, b, 0, 0.1, -depth + 0.01, 0, 0.006, 1)
  p.moulding(timber, [a - 0.01, -depth], [b + 0.01, -depth], height, [0, -1], [[-depth, 0], [0.012, 0], [0.03, 0.04], [0.06, 0.06], [0.06, 0.09], [-depth, 0.09]])
  const leathers = [0x6a2c25, 0x7a3a24, 0x3e4a33, 0x2e3c4f, 0x5a4327, 0x4a2a33, 0x8a6a3c].map((c) => mat(c, 0.55))
  const gilt = mat(0xc9a85a, 0.35, 0.6)
  let seed = Math.round(width * 971) + Math.round(parent.children.length * 37)
  const random = (): number => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const pitch = (height - 0.14) / shelves
  for (let s = 0; s < shelves; s += 1) {
    const y = 0.1 + s * pitch
    p.box(timber, a + 0.03, b - 0.03, y - 0.024, y, -depth + 0.012, 0, 0.004, 1)
    let x = a + 0.055
    while (x < b - 0.1) {
      // Sets run in matching bindings, with a gap or a leaner now and then.
      const cover = leathers[Math.floor(random() * leathers.length)]!
      const run = 2 + Math.floor(random() * 8)
      const w = 0.028 + random() * 0.022
      const h = pitch * (0.62 + random() * 0.24)
      for (let i = 0; i < run && x < b - 0.055 - w; i += 1) {
        const back = -depth + 0.05 + random() * 0.01
        p.box(cover, x, x + w - 0.002, y, y + h, back, -0.05, 0, 1)
        for (const t of [0.16, 0.74]) p.box(gilt, x + 0.003, x + w - 0.005, y + h * t, y + h * t + 0.005, back - 0.0012, back, 0, 1)
        x += w
      }
      if (random() > 0.72) x += 0.05 + random() * 0.07
    }
  }
  return p.bake()
}

function fireplace(parent: Object3D, m: LodgeMaterials, marble: MeshStandardMaterial, dark: MeshStandardMaterial): void {
  const p = new Piece('office.fireplace', parent)
  const [x, za, zb] = [X0 + 0.02, -2.45, -1.05]
  for (const z of [za, zb - 0.24]) {
    p.box(marble, x, x + 0.22, 0, 1.08, z, z + 0.24, 0.012, 3)
    p.box(marble, x, x + 0.25, 0, 0.14, z - 0.015, z + 0.255, 0.012, 3)
    p.box(marble, x + 0.2, x + 0.235, 0.22, 0.9, z + 0.05, z + 0.19, 0.012, 3)
  }
  p.box(marble, x, x + 0.22, 0.88, 1.1, za, zb, 0.012, 3)
  p.box(marble, x, x + 0.34, 1.1, 1.15, za - 0.1, zb + 0.1, 0.018, 4)
  p.box(m.black, x, x + 0.06, 0, 0.9, za + 0.24, zb - 0.24, 0, 1)
  p.box(mat(0x2a2c2b, 0.5, 0.3), x + 0.05, x + 0.18, 0, 0.88, za + 0.24, za + 0.36, 0.01, 2)
  p.box(mat(0x2a2c2b, 0.5, 0.3), x + 0.05, x + 0.18, 0, 0.88, zb - 0.36, zb - 0.24, 0.01, 2)
  p.box(marble, x, x + 0.4, 0, 0.03, za - 0.05, zb + 0.05, 0.008, 2)
  // Summer: a basket grate with a paper fan in it.
  const mid = (za + zb) / 2
  for (let i = 0; i < 7; i += 1) p.rod(m.black, [x + 0.24, 0.05, mid - 0.24 + i * 0.08], [x + 0.26, 0.28, mid - 0.24 + i * 0.08], 0.008)
  for (const y of [0.08, 0.27]) p.rod(m.black, [x + 0.25, y, mid - 0.27], [x + 0.25, y, mid + 0.27], 0.009)
  const fan = blindMaterial(0xd9c79c)
  p.cloth(fan, 40, 1, (u, v) => {
    const a = Math.PI * u
    const r = 0.04 + 0.27 * v
    return [x + 0.17 + (Math.floor(u * 40) % 2) * 0.022 * v, 0.24 + Math.sin(a) * r, mid - Math.cos(a) * r]
  }, [1, 1])
  // Mantel: carriage clock, candlesticks, invitations.
  p.box(m.brass, x + 0.1, x + 0.22, 1.15, 1.33, mid - 0.06, mid + 0.06, 0.012, 3)
  p.box(m.paper, x + 0.219, x + 0.223, 1.19, 1.29, mid - 0.042, mid + 0.042, 0.001, 1)
  p.tube(m.brass, [[x + 0.16, 1.33, mid - 0.04], [x + 0.16, 1.375, mid], [x + 0.16, 1.33, mid + 0.04]], 0.006, 12)
  for (const z of [za + 0.12, zb - 0.12]) p.turned(m.brass, x + 0.16, 1.15, z, [[0, 0], [0.05, 0], [0.045, 0.015], [0.012, 0.04], [0.02, 0.1], [0.011, 0.14], [0.026, 0.2], [0.026, 0.215], [0.011, 0.215], [0.011, 0.36], [0, 0.365]], 18)
  p.box(m.paper, x + 0.07, x + 0.075, 1.15, 1.26, mid + 0.2, mid + 0.36, 0, 1)
  p.bake()
  const over = new Piece('office.overmantel', parent)
  over.box(new MeshPhysicalMaterial({ color: 0x8d9a98, roughness: 0.05, metalness: 0.9 }), X0 + 0.015, X0 + 0.03, 1.42, 2.4, za + 0.16, zb - 0.16, 0, 1)
  for (const [y0, y1, a, b] of [[1.36, 1.44, za + 0.1, zb - 0.1], [2.38, 2.46, za + 0.1, zb - 0.1], [1.36, 2.46, za + 0.1, za + 0.18], [1.36, 2.46, zb - 0.18, zb - 0.1]] as const) over.box(dark, X0 + 0.012, X0 + 0.06, y0, y1, a, b, 0.014, 3)
  over.bake({ castShadow: false, storey: 0, wall: OUT.left })
}

function palm(parent: Object3D, m: LodgeMaterials, x: number, z: number): void {
  const p = new Piece('office.palm', parent)
  const leaf = mat(0x4a6a3c, 0.6)
  leaf.side = DoubleSide
  p.turned(m.brass, x, 0, z, [[0, 0], [0.13, 0], [0.17, 0.1], [0.19, 0.26], [0.2, 0.3], [0.185, 0.31], [0.17, 0.26], [0, 0.25]] as Point[], 28)
  p.turned(mat(0x2c2118, 1), x, 0.25, z, [[0, 0.01], [0.17, 0.005]], 20)
  for (let i = 0; i < 15; i += 1) {
    const a = i * 2.39996
    const reach = 0.42 + (i % 4) * 0.1
    const rise = 1.25 - (i / 15) * 0.6
    const at = (t: number): [number, number, number] => [x + Math.cos(a) * reach * t ** 1.3, 0.26 + rise * Math.sin(t * 1.9) * 0.95, z + Math.sin(a) * reach * t ** 1.3]
    p.tube(leaf, [at(0), at(0.35), at(0.7), at(1)], 0.006, 12)
    for (let k = 3; k < 12; k += 1) {
      const [px, py, pz] = at(k / 11)
      const len = 0.2 * Math.sin((k / 12) * Math.PI) + 0.04
      for (const s of [-1, 1]) {
        p.cloth(leaf, 1, 2, (u, v) => {
          const w = (u - 0.5) * 0.026 * (1 - v)
          return [px - Math.sin(a) * s * len * v + Math.cos(a) * (w + len * v * 0.35), py - len * v * v * 0.6, pz + Math.cos(a) * s * len * v + Math.sin(a) * (w + len * v * 0.35)]
        }, [1, 1])
      }
    }
  }
  p.bake()
}
