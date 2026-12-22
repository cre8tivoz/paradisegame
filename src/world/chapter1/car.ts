import { BufferAttribute, type BufferGeometry, CylinderGeometry, ExtrudeGeometry, Group, MeshPhysicalMaterial, Shape, type Object3D } from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { Piece, type Point } from '../detail.ts'
import { mat } from '../kit.ts'

/**
 * Beige 1993 VP Commodore, unmarked, fleet spec: steel wheels with plastic
 * caps, black bumper strips and one long aerial.
 *
 * Built nose toward -X around its own origin on the road. The body is the side
 * view extruded across the car, then pulled in toward the roof and at both
 * ends so it is a car and not a loaf.
 */

const HALF = 0.88
const AXLES = [-1.42, 1.32] as const
const WHEEL = 0.31

function outline(points: readonly (readonly [number, number, number?])[]): Shape {
  // The third number rounds that corner.
  const shape = new Shape()
  const n = points.length
  points.forEach(([x, y, r = 0], i) => {
    const [px, py] = points[(i + n - 1) % n]!
    const [nx, ny] = points[(i + 1) % n]!
    const toPrev = Math.hypot(px - x, py - y)
    const toNext = Math.hypot(nx - x, ny - y)
    const a = Math.min(r, toPrev * 0.49)
    const b = Math.min(r, toNext * 0.49)
    const sx = x + ((px - x) / toPrev) * a
    const sy = y + ((py - y) / toPrev) * a
    if (i === 0) shape.moveTo(sx, sy)
    else shape.lineTo(sx, sy)
    if (r > 0) shape.quadraticCurveTo(x, y, x + ((nx - x) / toNext) * b, y + ((ny - y) / toNext) * b)
  })
  shape.closePath()
  return shape
}

/** Half width of the car at a point on the side view, as a share of HALF. */
function girth(x: number, y: number): number {
  const nose = Math.max(0, (-x - 1.55) / 0.85)
  const tail = Math.max(0, (x - 1.65) / 0.75)
  const waist = y > 0.86 ? 1 - (y - 0.86) * 0.42 : 1 - Math.max(0, 0.42 - y) * 0.16
  return waist * (1 - 0.13 * nose * nose - 0.1 * tail * tail)
}

/** Extrude a side view across the car, `inset` in from the body sides. */
function across(shape: Shape, inset: number, bevel: number): BufferGeometry {
  const depth = (HALF - inset - bevel) * 2
  const geometry = new ExtrudeGeometry(shape, { depth, steps: 1, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 10 })
  geometry.translate(0, 0, -depth / 2)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i += 1) position.setZ(i, position.getZ(i) * girth(position.getX(i), position.getY(i)))
  return toCreasedNormals(geometry, 0.55)
}

export function buildCommodore(parent: Object3D, x: number, y: number, z: number): Group {
  const paint = new MeshPhysicalMaterial({ color: 0xb9a878, roughness: 0.42, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.22 })
  const glass = new MeshPhysicalMaterial({ color: 0x10171b, roughness: 0.08, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 })
  const rubber = mat(0x1b1b1c, 0.9)
  const trim = mat(0x232426, 0.62)
  const seam = mat(0x2d2920, 0.9)
  const chrome = mat(0xc4c8ca, 0.22, 0.9)
  const cap = mat(0x9ba0a1, 0.42, 0.6)
  const lamp = new MeshPhysicalMaterial({ color: 0xe9ecec, roughness: 0.12, metalness: 0.25, clearcoat: 1 })
  const amber = mat(0xd9801f, 0.25)
  const red = mat(0x9b1717, 0.22)
  const plate = mat(0xeef0ea, 0.5)
  const navy = mat(0x1d3f8a, 0.5)

  const car = new Piece('commodore-shell', parent)

  // === Lower body, with the wheel arches cut out of it ===
  const body = outline([
    [-2.36, 0.3, 0.05], [-2.4, 0.62, 0.08], [-2.3, 0.76, 0.12], [-1.05, 0.94, 0.25], [1.42, 0.98, 0.3], [2.3, 0.96, 0.09], [2.36, 0.6, 0.06], [2.34, 0.32, 0.06], [1.9, 0.22, 0.08], [-1.95, 0.2, 0.08],
  ])
  const arch = 0.375
  const withArches = new Shape()
  const pts = body.extractPoints(10).shape
  // Walk the outline; along the bottom edge, step up and over each wheel.
  const bottom: Point[] = []
  for (const ax of AXLES) {
    for (let i = 0; i <= 18; i += 1) {
      const a = Math.PI - (i / 18) * Math.PI
      bottom.push([ax + Math.cos(a) * arch, 0.3 + Math.sin(a) * arch])
    }
  }
  const top = pts.filter((p) => p.y > 0.27 || p.x > 1.95)
  // `top` runs nose, bonnet, boot, tail. Come back along the bottom from the tail.
  top.forEach((p, i) => (i === 0 ? withArches.moveTo(p.x, p.y) : withArches.lineTo(p.x, p.y)))
  withArches.lineTo(2.0, 0.23)
  for (const [bx, by] of [...bottom].reverse()) withArches.lineTo(bx, Math.max(by, 0.22))
  withArches.lineTo(-2.0, 0.21)
  withArches.closePath()
  car.add(paint, across(withArches, 0, 0.045))

  // Darkness inside the arches and under the floor.
  car.box(rubber, -2.0, 2.0, 0.24, 0.72, -0.62, 0.62, 0.02)

  // === Cabin ===
  const cabin = outline([[-0.98, 0.9], [-0.28, 1.36, 0.22], [0.92, 1.38, 0.34], [1.62, 0.94]])
  car.add(paint, across(cabin, 0.07, 0.05))
  // Side glass sits proud by a hair, split by the pillars.
  const pane = (points: readonly (readonly [number, number, number?])[]): void => {
    for (const side of [-1, 1]) {
      const g = new ExtrudeGeometry(outline(points), { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 8 })
      const p = g.getAttribute('position')
      for (let i = 0; i < p.count; i += 1) {
        const w = (HALF - 0.066) * girth(p.getX(i), p.getY(i))
        p.setZ(i, side * (w + (side > 0 ? p.getZ(i) : 0.012 - p.getZ(i)) - 0.006))
      }
      p.needsUpdate = true
      g.computeVertexNormals()
      car.add(glass, g)
    }
  }
  pane([[-0.7, 0.98, 0.02], [-0.22, 1.3, 0.06], [0.22, 1.32, 0.03], [0.24, 0.98, 0.02]])
  pane([[0.32, 0.98, 0.02], [0.3, 1.32, 0.03], [0.86, 1.32, 0.1], [1.12, 1.16, 0.05], [1.14, 0.98, 0.02]])
  // Windscreen and back glass, laid on the slopes.
  const screen = (x0: number, y0: number, x1: number, y1: number, lift: number): void => {
    const dx = x1 - x0
    const dy = y1 - y0
    const l = Math.hypot(dx, dy)
    const nx = (-dy / l) * lift
    const ny = (dx / l) * lift
    const rows = 6
    const columns = 14
    const flip = nx > 0
    const g = new Float32Array(rows * columns * 18)
    let k = 0
    const at = (u: number, v: number): [number, number, number] => {
      const px = x0 + dx * v + nx
      const py = y0 + dy * v + ny
      const crown = (1 - (u * 2 - 1) ** 2) * 0.03
      const w = (HALF - 0.14) * girth(px, py)
      return [px + (flip ? crown : -crown), py + crown * 0.4, (u * 2 - 1) * w]
    }
    for (let i = 0; i < columns; i += 1) {
      for (let j = 0; j < rows; j += 1) {
        const a = at(i / columns, j / rows)
        const b = at((i + 1) / columns, j / rows)
        const c = at((i + 1) / columns, (j + 1) / rows)
        const d = at(i / columns, (j + 1) / rows)
        for (const p of flip ? [a, d, c, a, c, b] : [a, b, c, a, c, d]) {
          g.set(p, k)
          k += 3
        }
      }
    }
    const geometry = new CylinderGeometry()
    geometry.setIndex(null)
    for (const name of Object.keys(geometry.attributes)) geometry.deleteAttribute(name)
    geometry.setAttribute('position', new BufferAttribute(g, 3))
    geometry.computeVertexNormals()
    car.add(glass, geometry)
  }
  screen(-0.93, 0.96, -0.36, 1.33, 0.065)
  screen(1.55, 1.0, 1.04, 1.32, -0.065)

  // === Panel gaps, handles, mouldings ===
  const flank = (px: number, py: number): number => HALF * girth(px, py)
  for (const side of [-1, 1]) {
    const line = (points: readonly (readonly [number, number])[], r = 0.0045): void => {
      car.tube(seam, points.map(([px, py]) => [px, py, side * (flank(px, py) - 0.001)] as const), r, points.length * 6)
    }
    line([[-0.9, 0.94], [-0.94, 0.7], [-0.92, 0.32]])
    line([[0.27, 0.95], [0.27, 0.6], [0.27, 0.28]])
    line([[1.18, 0.96], [1.12, 0.78], [0.94, 0.58], [0.88, 0.32]])
    line([[-0.92, 0.29], [0, 0.27], [0.88, 0.29]])
    for (const hx of [0.06, 0.92]) {
      const w = flank(hx, 0.86)
      car.box(trim, hx - 0.09, hx + 0.09, 0.835, 0.87, side * w - 0.012, side * w + 0.012, 0.01)
    }
    // Side rubbing strip, broken at the arches.
    for (const [a, b] of [[-0.98, 0.9]] as const) {
      const w = flank(0, 0.55)
      car.box(trim, a, b, 0.52, 0.585, side * w - 0.012, side * w + 0.014, 0.012)
    }
    // Wing mirror.
    car.box(trim, -0.76, -0.62, 0.97, 1.07, side * 0.93 - 0.07, side * 0.93 + 0.07, 0.035, 4)
    car.box(chrome, -0.622, -0.616, 0.985, 1.055, side * 0.93 - 0.055, side * 0.93 + 0.055, 0.003)
    // Lamps wrap the corners.
    const nose = flank(-2.3, 0.6)
    car.box(lamp, -2.425, -2.3, 0.565, 0.71, side * (nose - 0.24) - 0.17, side * (nose - 0.24) + 0.17, 0.025, 3)
    car.box(amber, -2.41, -2.24, 0.57, 0.705, side * (nose - 0.02) - 0.045, side * (nose - 0.02) + 0.045, 0.02, 3)
    const tail = flank(2.3, 0.75)
    car.box(red, 2.28, 2.395, 0.7, 0.88, side * (tail - 0.17) - 0.17, side * (tail - 0.17) + 0.17, 0.02, 3)
    car.box(amber, 2.28, 2.392, 0.7, 0.88, side * (tail - 0.4) - 0.05, side * (tail - 0.4) + 0.05, 0.015, 3)
  }
  // Bonnet and boot shut lines.
  car.tube(seam, [[-1.0, 0.955, -0.72], [-1.06, 0.957, 0], [-1.0, 0.955, 0.72]], 0.005, 20)
  for (const side of [-1, 1]) car.tube(seam, [[-1.02, 0.95, side * 0.72], [-1.7, 0.862, side * 0.71], [-2.27, 0.78, side * 0.66]], 0.0045, 20)
  car.tube(seam, [[1.66, 1.0, -0.72], [1.68, 1.003, 0], [1.66, 1.0, 0.72]], 0.005, 20)

  // Bumpers, grille, plates.
  car.box(trim, -2.47, -2.3, 0.3, 0.52, -0.76, 0.76, 0.05, 4)
  car.box(trim, 2.3, 2.44, 0.34, 0.6, -0.78, 0.78, 0.05, 4)
  car.box(paint, -2.485, -2.4, 0.42, 0.5, -0.74, 0.74, 0.03, 4)
  car.box(paint, 2.38, 2.455, 0.48, 0.57, -0.76, 0.76, 0.03, 4)
  car.box(rubber, -2.42, -2.36, 0.58, 0.7, -0.37, 0.37, 0.012)
  for (let i = 0; i < 4; i += 1) car.box(trim, -2.432, -2.4, 0.592 + i * 0.029, 0.602 + i * 0.029, -0.36, 0.36, 0.003)
  car.box(chrome, -2.44, -2.42, 0.61, 0.67, -0.035, 0.035, 0.02, 3)
  car.box(plate, -2.492, -2.482, 0.34, 0.415, -0.18, 0.18, 0.003)
  car.box(plate, 2.4, 2.408, 0.62, 0.72, -0.18, 0.18, 0.003)
  // Registration digits, as small dark strokes.
  for (let i = 0; i < 6; i += 1) {
    const z0 = -0.14 + i * 0.05 + (i > 2 ? 0.012 : 0)
    car.box(navy, -2.495, -2.49, 0.352, 0.403, z0, z0 + 0.028, 0.004)
    car.box(navy, 2.406, 2.411, 0.642, 0.698, z0, z0 + 0.028, 0.004)
  }
  // Wipers, aerial, exhaust.
  for (const wz of [-0.42, 0.12]) car.tube(rubber, [[-1.0, 0.975, wz], [-0.95, 1.01, wz + 0.2], [-0.92, 1.03, wz + 0.45]], 0.007, 10)
  car.rod(rubber, [1.36, 1.0, 0.62], [1.52, 1.92, 0.64], 0.006, 0.002)
  car.rod(cap, [2.2, 0.24, 0.45], [2.46, 0.22, 0.45], 0.026)

  // === Wheels ===
  const tyre: Point[] = [[0.2, -0.095], [0.27, -0.1], [0.3, -0.085], [WHEEL, -0.06], [WHEEL, 0.06], [0.3, 0.085], [0.27, 0.1], [0.2, 0.095]]
  for (const ax of AXLES) {
    for (const side of [-1, 1]) {
      const wheel = new Piece('wheel', new Group())
      wheel.turned(rubber, 0, 0, 0, tyre, 36)
      wheel.turned(cap, 0, 0, 0, [[0.205, 0.085], [0.2, 0.094], [0.17, 0.09], [0.15, 0.07], [0.09, 0.072], [0.075, 0.09], [0.05, 0.1], [0, 0.102]], 36)
      wheel.turned(trim, 0, 0, 0, [[0.2, -0.09], [0, -0.09]], 20)
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2
        wheel.ball(rubber, Math.cos(a) * 0.125, 0.071, Math.sin(a) * 0.125, 0.017, 0.3)
      }
      const group = wheel.bake()
      group.position.set(ax, WHEEL, side * 0.755)
      group.rotation.x = (side * Math.PI) / 2
      car.group.add(group)
    }
  }
  car.bake()
  car.group.position.set(x, y, z)
  return car.group
}
