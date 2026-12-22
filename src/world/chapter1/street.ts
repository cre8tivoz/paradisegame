import { type Box3, Color, Group, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, Vector3, type MeshStandardMaterial, type Object3D } from 'three'
import { bitumen, brick, dryGrass, paving } from '../../materials/painted.ts'
import { Piece, type Point } from '../detail.ts'
import { aabb, mat } from '../kit.ts'
import { BAR_ROW } from '../chapter2/bar.ts'
import { asScenery } from './outdoors.ts'

/**
 * Fitzroy Street around the lodge: road, tram tracks, kerbs, palms, and the
 * terraces either side and across the way. Only the road and the footpath can
 * be walked on. The buildings are far enough off to be simple.
 */

const ROAD = -0.85
const PATH = -0.72

export interface Street {
  /** Ground, kerbs and street furniture. Always drawn. */
  readonly near: Group
  /** Buildings and trees round about. Hidden in the overview, where they would stand in the way. */
  readonly around: Group
  /** The terraces either side of the bar. In the camera's way while Miller is in there. */
  readonly beside: Group
  /** Lamps lit, and lights on behind the curtains. */
  setNight(on: boolean): void
}

const STUCCO = [0xd9cdb4, 0xc9b9a0, 0xbfc4bb, 0xd7b9a4, 0xb9a88f, 0xd4cfc0] as const

/** One Victorian terrace, front on the line `z`, facing `face` (-1 or 1 in z). */
function terrace(piece: Piece, x0: number, x1: number, z: number, face: 1 | -1, height: number, wall: MeshStandardMaterial, shop: boolean, shared: Record<'trim' | 'glass' | 'dark' | 'awning' | 'curtain', MeshStandardMaterial>): void {
  const depth = 7
  const box = (m: MeshStandardMaterial, a: number, b: number, y0: number, y1: number, out0: number, out1: number): void => {
    const p = z + face * out0
    const q = z + face * out1
    piece.box(m, a, b, y0, y1, Math.min(p, q), Math.max(p, q), 0)
  }
  box(wall, x0, x1, ROAD, height, -depth, 0)
  // Parapet, cornice and string course.
  box(shared.trim, x0, x1, height - 0.62, height - 0.44, 0, 0.26)
  box(shared.trim, x0, x1, height - 0.44, height - 0.34, 0, 0.16)
  box(shared.trim, x0 - 0.03, x1 + 0.03, height, height + 0.12, -0.3, 0.12)
  box(shared.trim, x0, x1, 2.98, 3.14, 0, 0.12)
  for (const px of [x0 + 0.18, x1 - 0.18]) {
    box(shared.trim, px - 0.18, px + 0.18, PATH, height + 0.35, -0.1, 0.1)
    piece.ball(shared.trim, px, height + 0.5, z, 0.2)
  }
  const width = x1 - x0
  const bays = Math.max(2, Math.round(width / 1.9))
  for (let floor = 1; 3.9 + (floor - 1) * 3.3 < height - 1.6; floor += 1) {
    const y = 3.95 + (floor - 1) * 3.3
    for (let i = 0; i < bays; i += 1) {
      const cx = x0 + ((i + 0.5) * width) / bays
      box(shared.glass, cx - 0.46, cx + 0.46, y, y + 1.65, 0.01, 0.03)
      box(shared.curtain, cx - 0.42, cx - 0.22, y + 0.04, y + 1.62, 0.02, 0.035)
      box(shared.curtain, cx + 0.22, cx + 0.42, y + 0.04, y + 1.62, 0.02, 0.035)
      box(shared.trim, cx - 0.58, cx - 0.46, y - 0.02, y + 1.72, 0, 0.09)
      box(shared.trim, cx + 0.46, cx + 0.58, y - 0.02, y + 1.72, 0, 0.09)
      box(shared.trim, cx - 0.66, cx + 0.66, y + 1.7, y + 1.86, 0, 0.18)
      box(shared.trim, cx - 0.62, cx + 0.62, y - 0.12, y, 0, 0.16)
      box(shared.trim, cx - 0.46, cx + 0.46, y + 0.8, y + 0.86, 0, 0.06)
    }
  }
  if (shop) {
    // Shopfront under a cantilevered awning.
    const door = x0 + width * 0.7
    box(shared.dark, x0 + 0.4, x1 - 0.4, PATH, 2.55, 0.0, 0.05)
    box(shared.glass, x0 + 0.5, door - 0.5, -0.1, 2.1, 0.05, 0.07)
    box(shared.glass, door - 0.34, door + 0.34, -0.3, 1.9, 0.05, 0.07)
    box(shared.glass, door + 0.5, x1 - 0.5, -0.1, 2.1, 0.05, 0.07)
    box(shared.awning, x0 + 0.1, x1 - 0.1, 2.62, 2.92, 0, 2.3)
    box(shared.trim, x0 + 0.1, x1 - 0.1, 2.58, 2.64, 2.24, 2.34)
  } else {
    const cx = x0 + width * 0.26
    box(shared.dark, cx - 0.5, cx + 0.5, PATH, 1.75, 0.0, 0.04)
    box(shared.trim, cx - 0.64, cx - 0.5, PATH, 1.85, 0, 0.12)
    box(shared.trim, cx + 0.5, cx + 0.64, PATH, 1.85, 0, 0.12)
    box(shared.trim, cx - 0.72, cx + 0.72, 1.85, 2.05, 0, 0.2)
    const wx = x0 + width * 0.68
    box(shared.glass, wx - 0.6, wx + 0.6, 0.2, 1.95, 0.01, 0.03)
    box(shared.trim, wx - 0.74, wx - 0.6, 0.1, 2.0, 0, 0.1)
    box(shared.trim, wx + 0.6, wx + 0.74, 0.1, 2.0, 0, 0.1)
    box(shared.trim, wx - 0.8, wx + 0.8, 1.95, 2.13, 0, 0.18)
    box(shared.trim, wx - 0.78, wx + 0.78, 0.06, 0.2, 0, 0.16)
  }
}

/** Canary palms: a fat scarred trunk and a round head of arching fronds. */
function palms(parent: Object3D, places: readonly (readonly [number, number, number])[]): void {
  const bark = mat(0x6f5b44, 1)
  const trunk = new Piece('palm-trunks', parent)
  const leaf = mat(0x4d5e30, 0.85)
  leaf.side = 2
  const fronds = 34
  const frond = new PlaneGeometry(1, 1, 2, 9)
  const p = frond.getAttribute('position')
  for (let i = 0; i < p.count; i += 1) {
    const across = p.getX(i)
    const along = p.getY(i) + 0.5
    const width = 0.62 * Math.sin(Math.PI * Math.min(1, along * 0.86 + 0.1))
    // Leaflets fold up from the spine like a shallow V.
    p.setXYZ(i, across * width, 0.42 * along - 1.05 * along * along + Math.abs(across) * 0.3 * width, along * 2.7)
  }
  frond.computeVertexNormals()
  const crowns = new InstancedMesh(frond, leaf, fronds * places.length)
  crowns.name = 'palm-fronds'
  const matrix = new Matrix4()
  const tint = new Color()
  let n = 0
  for (const [x, z, height] of places) {
    const profile: Point[] = [[0, 0], [0.46, 0], [0.4, 0.4]]
    for (let y = 0.6; y < height; y += 0.22) {
      profile.push([0.31, y], [0.265, y + 0.13])
    }
    profile.push([0.36, height + 0.1], [0.3, height + 0.5], [0, height + 0.6])
    trunk.turned(bark, x, ROAD, z, profile, 12)
    for (let i = 0; i < fronds; i += 1) {
      const turn = i * 2.39996
      const lift = 0.95 - (i / fronds) * 1.55
      const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -lift))
      const s = 0.85 + ((i * 7) % 5) * 0.06
      matrix.compose(new Vector3(x, ROAD + height + 0.35, z), q, new Vector3(s, s, s))
      crowns.setMatrixAt(n, matrix)
      crowns.setColorAt(n, tint.setHSL(0.21 + (i % 4) * 0.012, 0.28, 0.42 + lift * 0.09))
      n += 1
    }
  }
  crowns.castShadow = true
  crowns.frustumCulled = false
  parent.add(crowns)
  trunk.bake()
}

export function buildStreet(parent: Object3D, solids: Box3[]): Street {
  const near = new Group()
  near.name = 'street'
  const around = new Group()
  around.name = 'street-around'
  const beside = new Group()
  beside.name = 'street-beside'
  around.add(beside)
  parent.add(near, around)

  const road = bitumen()
  const flags = paving()
  const stone = mat(0x77756f, 0.85)
  const steel = mat(0x8d8f8e, 0.35, 0.8)
  const paint = mat(0xd9d7cc, 0.8)
  const dark = mat(0x26282a, 0.6, 0.3)

  const ground = new Piece('road', near)
  ground.box(road, -70, 70, ROAD - 0.4, ROAD, -24, -4.45, 0.001, 1)
  // Concrete channel, then bluestone kerbs in lengths.
  ground.box(stone, -70, 70, ROAD - 0.3, ROAD + 0.004, -4.45, -4.12, 0.002, 1)
  for (let x = -40; x < 40; x += 1.2) ground.box(stone, x + 0.006, x + 1.194, ROAD - 0.2, PATH + 0.004, -4.16, -3.96, 0.03, 1)
  ground.box(flags, -70, 70, PATH - 0.35, PATH, -3.98, -0.45, 0.001, 1)
  // The far side.
  ground.box(stone, -70, 70, ROAD - 0.2, PATH + 0.004, -24.2, -24, 0.03, 1)
  ground.box(flags, -70, 70, PATH - 0.35, PATH, -28, -24.18, 0.001, 1)
  // Tram tracks, set in concrete.
  for (const centre of [-12.4, -16.0]) {
    ground.box(stone, -70, 70, ROAD - 0.2, ROAD + 0.003, centre - 1.05, centre + 1.05, 0.001, 1)
    for (const rail of [-0.72, 0.72]) {
      ground.box(dark, -70, 70, ROAD - 0.1, ROAD + 0.006, centre + rail - 0.075, centre + rail + 0.075, 0.001, 1)
      ground.box(steel, -70, 70, ROAD - 0.1, ROAD + 0.012, centre + rail - 0.055, centre + rail + 0.015, 0.002, 1)
    }
  }
  // Lane dashes and parking ticks.
  for (let x = -60; x < 60; x += 6) ground.box(paint, x, x + 2.6, ROAD, ROAD + 0.006, -8.9, -8.8, 0.001, 1)
  for (let x = -24.9; x < 40; x += 6) {
    ground.box(paint, x, x + 0.09, ROAD, ROAD + 0.006, -6.5, -4.5, 0.001, 1)
    ground.box(paint, x - 0.4, x + 0.49, ROAD, ROAD + 0.006, -6.55, -6.46, 0.001, 1)
  }
  // A drain in the channel and a couple of covers.
  ground.box(dark, 5.2, 6.1, ROAD, ROAD + 0.01, -4.44, -4.14, 0.004)
  for (let i = 0; i < 9; i += 1) ground.box(steel, 5.26 + i * 0.09, 5.3 + i * 0.09, ROAD + 0.004, ROAD + 0.016, -4.42, -4.16, 0.003)
  ground.turned(dark, 7.6, PATH, -2.9, [[0, 0.008], [0.3, 0.008], [0.31, 0.002], [0.32, -0.01]], 28)
  ground.bake({ castShadow: false })

  // === Street furniture ===
  const things = new Piece('street-furniture', near)
  const green = mat(0x27402f, 0.5, 0.2)
  const globe = mat(0xd9d7cc, 0.8)
  const lamp = (x: number, z: number, reach: number): void => {
    things.turned(green, x, PATH, z, [[0, 0], [0.19, 0], [0.19, 0.08], [0.14, 0.14], [0.13, 0.7], [0.16, 0.76], [0.1, 0.86], [0.075, 1.1], [0.055, 4.9], [0.075, 5.0], [0.05, 5.1], [0, 5.2]], 18)
    things.tube(green, [[x, PATH + 5.05, z], [x, PATH + 5.5, z + reach * 0.3], [x, PATH + 5.6, z + reach * 0.75], [x, PATH + 5.45, z + reach]], 0.03, 24)
    things.turned(green, x, PATH + 5.12, z + reach, [[0, 0.36], [0.05, 0.34], [0.09, 0.26], [0.2, 0.14], [0.21, 0.1]], 20)
    things.ball(globe, x, PATH + 5.2, z + reach, 0.13, 0.9)
  }
  lamp(9.4, -3.6, -1.1)
  lamp(-10.6, -3.6, -1.1)
  lamp(-1, -24.6, 1.1)
  // Parking sign.
  things.rod(steel, [-7.4, PATH, -3.66], [-7.4, PATH + 2.4, -3.66], 0.028)
  things.box(paint, -7.6, -7.2, PATH + 1.85, PATH + 2.38, -3.71, -3.695, 0.004)
  things.box(green, -7.56, -7.24, PATH + 2.05, PATH + 2.33, -3.716, -3.708, 0.003)
  // Litter bin and a letterbox.
  things.turned(green, 5.4, PATH, -3.35, [[0, 0.02], [0.23, 0.02], [0.25, 0.08], [0.27, 0.86], [0.3, 0.88], [0.3, 0.93], [0.21, 0.95], [0.2, 0.86], [0, 0.84]], 24)
  const post = mat(0xa82420, 0.42)
  things.box(post, 11.0, 11.55, PATH + 0.12, PATH + 1.2, -3.6, -3.08, 0.05, 4)
  things.box(dark, 11.05, 11.5, PATH, PATH + 0.12, -3.55, -3.13, 0.01)
  things.box(dark, 11.1, 11.45, PATH + 0.98, PATH + 1.02, -3.612, -3.59, 0.004)
  things.box(paint, 11.14, 11.41, PATH + 0.62, PATH + 0.82, -3.608, -3.59, 0.004)
  things.bake()

  // === Round about ===
  const shared = {
    trim: mat(0xe2dac7, 0.9),
    glass: mat(0x2c3438, 0.12, 0.35),
    dark: mat(0x2b231d, 0.7),
    awning: mat(0x6d2a2a, 0.85),
    curtain: mat(0xcfc6b2, 0.95),
  }
  const walls = [...STUCCO.map((c) => mat(c, 0.94)), brick([142, 74, 54]), brick([120, 82, 62])]
  let row = new Piece('terraces', around)
  let k = 0
  const run = (x0: number, x1: number, z: number, face: 1 | -1, shops = true): void => {
    let x = x0
    while (x < x1 - 3) {
      const w = Math.min(x1 - x, 4.8 + ((k * 5) % 4) * 0.9)
      terrace(row, x, x + w, z, face, 6.9 + ((k * 3) % 4) * 0.85 + (k % 3 === 0 ? 2.6 : 0), walls[(k * 5) % walls.length]!, shops && k % 2 === 0, shared)
      x += w
      k += 1
    }
  }
  run(-46, 46, -28, 1)
  run(12.9, 46, -0.45, -1)
  // Backs of the houses over the lane, seen from the yard.
  run(-46, -11.4, 12, -1, false)
  run(14.6, 46, 12, -1, false)
  run(-22, 26, 27.5, -1, false)
  row.bake({ castShadow: false })
  // Mahoney's stands in a gap in this side of the street.
  row = new Piece('terraces.beside', beside)
  run(-46, BAR_ROW[0], -0.45, -1)
  run(BAR_ROW[1], -9.7, -0.45, -1)
  row.bake({ castShadow: false })
  // Whatever is over the side fences.
  const beyond = new Piece('beyond', around)
  const scrub = dryGrass()
  beyond.box(scrub, -70, BAR_ROW[0], -0.6, -0.2, 0, 27.5, 0)
  beyond.box(scrub, BAR_ROW[0], BAR_ROW[1], -0.6, -0.2, 7.3, 27.5, 0)
  beyond.box(scrub, BAR_ROW[1], -9.4, -0.6, -0.2, 0, 27.5, 0)
  beyond.box(scrub, 12.6, 70, -0.6, -0.2, 0, 27.5, 0)
  beyond.bake({ castShadow: false })
  const trees = [[-13.5, -10.6, 6.4], [-4.5, -20.4, 7.2], [7.5, -20.4, 6.6], [17.5, -10.6, 7.0], [19, -20.4, 7.4], [-17, -20.4, 6.8], [-27, -10.6, 7.1], [30, -10.6, 6.5]] as const
  palms(around, trees)
  const obstacle = (x: number, z: number, r: number): void => {
    solids.push(aabb(x - r, x + r, ROAD, ROAD + 2.2, z - r, z + r))
  }
  for (const [x, z] of trees) obstacle(x, z, 0.36)
  for (const x of [9.4, -10.6]) obstacle(x, -3.6, 0.16)
  obstacle(-7.4, -3.66, 0.06)
  obstacle(5.4, -3.35, 0.28)
  obstacle(11.28, -3.34, 0.3)

  asScenery(near)
  asScenery(around)
  return {
    near, around, beside,
    setNight(on) {
      globe.emissive.set(on ? 0xffb765 : 0)
      globe.emissiveIntensity = on ? 3 : 0
      shared.curtain.emissive.set(on ? 0xffa850 : 0)
      shared.curtain.emissiveIntensity = on ? 0.55 : 0
    },
  }
}
