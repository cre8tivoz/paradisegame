import { BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, InstancedMesh, Matrix4, type Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector3, type Group, type Object3D } from 'three'
import { chickenWire, ironLace } from '../../materials/painted.ts'
import { Piece, type Point } from '../detail.ts'
import { mat } from '../kit.ts'

/** Things that stand outside: lace, palings, corrugated iron, hens, washing, weeds. */

type V3 = readonly [number, number, number]

/** The cutaway leaves scenery alone: it never fades out of the way. */
export function asScenery(root: Object3D): void {
  root.traverse((object) => {
    if ((object as Mesh).isMesh) object.userData.kind = 'scenery'
  })
}

/** Corrugated iron, lying flat and centred on the origin. The waves run across x. */
export function corrugated(width: number, length: number, pitch = 0.12, depth = 0.011): BufferGeometry {
  const geometry = new PlaneGeometry(width, length, Math.ceil(width / pitch) * 5, 1).rotateX(-Math.PI / 2)
  const p = geometry.getAttribute('position')
  for (let i = 0; i < p.count; i += 1) p.setY(i, Math.sin((p.getX(i) / pitch) * Math.PI * 2) * depth)
  geometry.computeVertexNormals()
  return geometry
}

/** A strip of cast lace standing between two points. The pattern repeats whole. */
export function laceStrip(piece: Piece, material: MeshStandardMaterial, from: V3, to: V3, height: number, module: number): void {
  const length = Math.hypot(to[0] - from[0], to[2] - from[2])
  const repeats = Math.max(1, Math.round(length / module)) / 2
  const geometry = new BufferGeometry()
  const [a, b] = [from, to]
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, b[0], b[1] + height, b[2], ...a, b[0], b[1] + height, b[2], a[0], a[1] + height, a[2]]), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, repeats, 0, repeats, 1, 0, 0, repeats, 1, 0, 1]), 2))
  geometry.computeVertexNormals()
  piece.add(material, geometry, { keepUV: true })
}

export function laceMaterials(colour: number): { panel: MeshStandardMaterial; frieze: MeshStandardMaterial } {
  return { panel: ironLace('panel', colour), frieze: ironLace('frieze', colour) }
}

/** A cast-iron column with a base, a collar and a capital. */
export function column(parent: Object3D, iron: MeshStandardMaterial, x: number, z: number, y0: number, y1: number, storey?: 0 | 1): void {
  const h = y1 - y0
  const profile: Point[] = [[0, 0], [0.085, 0], [0.085, 0.1], [0.07, 0.13], [0.075, 0.18], [0.055, 0.22], [0.05, 0.9], [0.062, 0.93], [0.062, 0.98], [0.048, 1.02], [0.044, h - 0.42], [0.06, h - 0.38], [0.048, h - 0.34], [0.052, h - 0.2], [0.09, h - 0.1], [0.095, h], [0, h]]
  const p = new Piece('verandah.post', parent)
  p.turned(iron, x, y0, z, profile, 18)
  p.bake(storey === undefined ? {} : { storey })
}

/** Rows of split palings, no two quite the same height or lean. */
export function palings(parent: Object3D, timbers: readonly MeshStandardMaterial[], rail: MeshStandardMaterial, x0: number, x1: number, z0: number, z1: number, y: number, height: number): void {
  const alongX = x1 - x0 > z1 - z0
  const from = alongX ? x0 : z0
  const to = alongX ? x1 : z1
  const mid = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2
  const piece = new Piece('palings', parent)
  const put = (material: MeshStandardMaterial, a: number, b: number, low: number, high: number, d0: number, d1: number): void => {
    if (alongX) piece.box(material, a, b, low, high, mid + d0, mid + d1, 0)
    else piece.box(material, mid + d0, mid + d1, low, high, a, b, 0)
  }
  let n = Math.round(Math.abs(mid) * 10)
  for (let at = from; at < to - 0.02; at += 0.118) {
    n = (n * 1103 + 377) % 10007
    const wobble = (n % 100) / 100
    put(timbers[n % timbers.length]!, at + 0.003, Math.min(to, at + 0.113), y + 0.02 + (n % 7) * 0.004, y + height - 0.05 + wobble * 0.07, -0.012 + (n % 5) * 0.0015, 0.008 + (n % 5) * 0.0015)
  }
  for (const h of [0.32, height - 0.4]) {
    put(rail, from, to, y + h, y + h + 0.075, 0.012, 0.05)
    put(rail, from, to, y + h, y + h + 0.075, -0.05, -0.012)
  }
  for (let at = from + 0.06; at < to; at += 2.4) put(rail, at - 0.05, at + 0.05, y, y + height - 0.08, -0.055, 0.055)
  piece.bake()
}

/** Long dry grass over everything, and thicker weeds where they have got away. */
export function longGrass(parent: Object3D, areas: ReadonlyArray<{ x0: number; x1: number; z0: number; z1: number }>, clumps: readonly (readonly [number, number, number])[], clear: ReadonlyArray<readonly [number, number, number]>, y: number): void {
  const blades = 9
  const position: number[] = []
  const normal: number[] = []
  for (let i = 0; i < blades; i += 1) {
    const turn = i * 2.4
    const lean = 0.22 + (i % 4) * 0.13
    const height = 0.62 + ((i * 5) % 7) * 0.06
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    const r = 0.1 + (i % 3) * 0.12
    const at = (t: number, w: number): V3 => {
      const out = r + lean * t * t
      return [c * out - s * w, height * t * (1 - 0.18 * lean * t), s * out + c * w]
    }
    const [a, b, d, e, tip] = [at(0, -0.045), at(0, 0.045), at(0.55, -0.032), at(0.55, 0.032), at(1, 0)]
    for (const v of [a, b, e, a, e, d, d, e, tip]) {
      position.push(...v)
      // Lit like the ground they grow from, not like paper.
      normal.push(c * 0.3, 0.9, s * 0.3)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  const matrices: Matrix4[] = []
  const colours: Color[] = []
  let seed = 71
  const random = (): number => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const up = new Vector3(0, 1, 0)
  const plant = (x: number, z: number, size: number, green: number): void => {
    if (clear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r)) return
    matrices.push(new Matrix4().compose(new Vector3(x, y - 0.01, z), new Quaternion().setFromAxisAngle(up, random() * 7), new Vector3(size, size * (0.8 + random() * 0.5), size)))
    colours.push(new Color().setHSL(0.135 + green * 0.07, 0.3 + green * 0.08, 0.3 + random() * 0.12 - green * 0.05))
  }
  for (const { x0, x1, z0, z1 } of areas) {
    const count = Math.round((x1 - x0) * (z1 - z0) * 2.1)
    for (let i = 0; i < count; i += 1) {
      const x = x0 + random() * (x1 - x0)
      const z = z0 + random() * (z1 - z0)
      // It grows up along the fences, where nobody mows.
      const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z)
      plant(x, z, edge < 0.45 ? 0.3 + random() * 0.26 : 0.1 + random() * 0.13, random() * 0.7)
    }
  }
  for (const [x, z, r] of clumps) {
    for (let i = 0; i < 16; i += 1) {
      const a = random() * 7
      const d = Math.sqrt(random()) * r
      plant(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.34 + random() * 0.32, 0.7 + random() * 0.5)
    }
  }
  const mesh = new InstancedMesh(geometry, new MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: DoubleSide }), matrices.length)
  mesh.name = 'long-grass'
  matrices.forEach((m, i) => {
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, colours[i]!)
  })
  mesh.receiveShadow = true
  mesh.userData.kind = 'scenery'
  parent.add(mesh)
}

export interface HenMaterials {
  readonly body: MeshStandardMaterial
  readonly dark: MeshStandardMaterial
  readonly red: MeshStandardMaterial
  readonly horn: MeshStandardMaterial
}

/** A brown hen facing +z. `peck` tips the head down to the ground. */
export function buildHen(parent: Object3D, m: HenMaterials, x: number, y: number, z: number, turn: number, peck: number): void {
  const p = new Piece('hen', parent)
  const blob = (material: MeshStandardMaterial, at: V3, size: V3, tilt = 0): void => {
    p.add(material, new SphereGeometry(1, 14, 10).scale(...size).rotateX(tilt).translate(...at))
  }
  blob(m.body, [0, 0.215, 0], [0.098, 0.105, 0.15], -0.18)
  blob(m.body, [0, 0.235, 0.075], [0.076, 0.088, 0.085])
  for (const side of [-1, 1]) {
    blob(m.dark, [side * 0.086, 0.23, -0.015], [0.026, 0.066, 0.115], -0.24)
    p.rod(m.horn, [side * 0.042, 0.13, 0.0], [side * 0.045, 0.012, 0.012], 0.008, 0.007)
    for (const toe of [-0.5, 0, 0.5]) p.rod(m.horn, [side * 0.045, 0.01, 0.012], [side * 0.045 + Math.sin(toe) * 0.045, 0.005, 0.012 + Math.cos(toe) * 0.045], 0.005, 0.003)
    p.rod(m.horn, [side * 0.045, 0.01, 0.012], [side * 0.045, 0.005, -0.02], 0.005, 0.003)
  }
  // Tail feathers, fanned.
  for (let i = -3; i <= 3; i += 1) {
    const feather = new SphereGeometry(1, 8, 6).scale(0.011, 0.085, 0.026).translate(0, 0.07, 0).rotateX(-0.75 - Math.abs(i) * 0.06).rotateY(i * 0.13).translate(i * 0.008, 0.245, -0.115)
    p.add(i % 2 === 0 ? m.dark : m.body, feather)
  }
  // Neck and head, swung about the base of the neck.
  const swing = peck * 1.7
  const place = (dy: number, dz: number): V3 => [0, 0.26 + dy * Math.cos(swing) - dz * Math.sin(swing), 0.1 + dy * Math.sin(swing) + dz * Math.cos(swing)]
  const head = place(0.155, 0.03)
  p.tube(m.body, [place(-0.03, -0.02), place(0.06, 0.012), head], 0.036, 10)
  blob(m.body, head, [0.036, 0.04, 0.045], swing)
  p.add(m.horn, new ConeGeometry(0.013, 0.042, 8).rotateX(Math.PI / 2 + swing).translate(...place(0.15, 0.085)))
  for (let i = 0; i < 4; i += 1) blob(m.red, place(0.2 - Math.abs(i - 1.5) * 0.007, 0.0 + i * 0.017), [0.006, 0.017, 0.012], swing)
  for (const side of [-1, 1]) {
    const [, hy, hz] = place(0.115, 0.058)
    blob(m.red, [side * 0.01, hy, hz], [0.007, 0.018, 0.01], swing)
    const [, ey, ez] = place(0.163, 0.05)
    blob(m.dark, [side * 0.033, ey, ez], [0.005, 0.006, 0.006])
  }
  const g = p.bake()
  g.position.set(x, y, z)
  g.rotation.y = turn
}

/** Claw hammer standing on the end of its handle, head at the top. */
export function hammerPiece(parent: Object3D, timber: MeshStandardMaterial, steel: MeshStandardMaterial): void {
  const p = new Piece('hammer.shape', parent)
  p.turned(timber, 0, 0, 0, [[0, 0], [0.017, 0.003], [0.021, 0.02], [0.02, 0.09], [0.0155, 0.17], [0.0135, 0.27], [0.015, 0.36], [0.013, 0.42], [0, 0.42]], 16)
  p.rod(steel, [0, 0.385, -0.03], [0, 0.385, 0.045], 0.017, 0.015)
  p.rod(steel, [0, 0.385, 0.045], [0, 0.385, 0.075], 0.021, 0.02)
  p.box(steel, -0.019, 0.019, 0.362, 0.41, -0.034, 0.024, 0.006, 2)
  for (const side of [-1, 1]) p.tube(steel, [[side * 0.008, 0.39, -0.028], [side * 0.012, 0.388, -0.066], [side * 0.017, 0.364, -0.106]], 0.0075, 10)
  p.bake()
}

/** Rotary clothes line at the origin, with washing nobody has brought in. */
export function hillsHoist(parent: Group, galv: MeshStandardMaterial): void {
  const p = new Piece('hoist.frame', parent)
  p.rod(galv, [0, 0, 0], [0, 1.2, 0], 0.036)
  p.rod(galv, [0, 1.1, 0], [0, 2.12, 0], 0.027)
  p.rod(galv, [0, 1.12, 0], [0, 1.24, 0], 0.05)
  p.tube(galv, [[0.04, 1.18, 0], [0.12, 1.18, 0], [0.13, 1.08, 0], [0.13, 1.02, 0]], 0.01, 14)
  p.turned(mat(0x6b1f1c, 0.6), 0.13, 0.94, 0, [[0, 0], [0.016, 0], [0.018, 0.08], [0, 0.085]], 12)
  const R = 1.72
  const top = 1.9
  const corner = (i: number, r: number, y = top): V3 => [Math.cos((i * Math.PI) / 2 + 0.3) * r, y, Math.sin((i * Math.PI) / 2 + 0.3) * r]
  for (let i = 0; i < 4; i += 1) {
    p.rod(galv, [0, 1.98, 0], corner(i, R), 0.017, 0.014)
    p.rod(galv, [0, 1.62, 0], corner(i, R * 0.52, 1.945), 0.011)
    for (const r of [0.5, 0.8, 1.1, 1.4, R]) p.rod(galv, corner(i, r, top + (1 - r / R) * 0.075), corner(i + 1, r, top + (1 - r / R) * 0.075), 0.0045)
  }
  p.bake()
  const cloth = (colour: number, stripe: number | null, i: number, r: number, from: number, to: number, drop: number): void => {
    const material = new MeshStandardMaterial({ color: colour, roughness: 0.95, side: DoubleSide })
    const [a, b] = [corner(i, r), corner(i + 1, r)]
    const w = new Piece('washing', parent)
    const y = top + (1 - r / R) * 0.075
    const at = (u: number, v: number): V3 => {
      const t = from + (to - from) * u
      const push = Math.sin(u * 9 + v * 2) * 0.035 * v + 0.07 * v * v
      return [a[0] + (b[0] - a[0]) * t + a[0] * push * 0.5, y - v * drop - Math.sin(u * Math.PI) * 0.02, a[2] + (b[2] - a[2]) * t + a[2] * push * 0.5]
    }
    w.cloth(material, 22, 14, at, [1, 1])
    if (stripe !== null) {
      const band = new MeshStandardMaterial({ color: stripe, roughness: 0.95, side: DoubleSide })
      w.cloth(band, 22, 2, (u, v) => {
        const [x, by, z] = at(u, 0.78 + v * 0.1)
        return [x * 1.004, by, z * 1.004]
      }, [1, 1])
    }
    for (const u of [0.06, 0.94]) {
      const [x, py, z] = at(u, 0)
      w.box(mat(0xc7a368, 0.9), x - 0.007, x + 0.007, py - 0.05, py + 0.03, z - 0.007, z + 0.007, 0)
    }
    w.bake()
  }
  cloth(0xe9e4d6, null, 0, 1.4, 0.12, 0.84, 1.05)
  cloth(0x7fa0a4, 0xe6dfcb, 2, 1.1, 0.14, 0.5, 0.78)
  cloth(0xb98a6a, null, 2, 1.1, 0.58, 0.86, 0.6)
  asScenery(parent)
}

/** Posts, top rails and netting for the hens. One piece per side, so each fades alone. */
export function wireRun(parent: Object3D, timber: MeshStandardMaterial, x0: number, x1: number, z0: number, z1: number, y: number, h: number): void {
  const net = chickenWire()
  const side = (a: Point, b: Point): void => {
    const p = new Piece('run.side', parent)
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const plane = new PlaneGeometry(length, h, 1, 1)
    const uv = plane.getAttribute('uv')
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * length * 2.5, uv.getY(i) * h * 2.5)
    plane.rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, y + h / 2, (a[1] + b[1]) / 2)
    p.add(net, plane, { keepUV: true })
    p.rod(timber, [a[0], y + h, a[1]], [b[0], y + h, b[1]], 0.024)
    p.rod(timber, [a[0], y + 0.03, a[1]], [b[0], y + 0.03, b[1]], 0.02)
    for (const [px, pz] of [a, b]) p.rod(timber, [px, y, pz], [px, y + h + 0.07, pz], 0.036, 0.032)
    p.bake()
  }
  side([x0, z0], [x0, z1])
  side([x1, z0], [x1, z1])
  side([x0, z1], [(x0 + x1) / 2, z1])
  side([(x0 + x1) / 2, z1], [x1, z1])
}
