import { type MeshStandardMaterial, type Object3D, Vector3 } from 'three'
import { Piece } from '../detail.ts'
import { mat } from '../kit.ts'
import { FIRST_WINDOW } from '../layout.ts'

/**
 * Stucco dressings for the front of the lodge: quoins, string course, window
 * surrounds and a bracketed cornice. All of it fades with the front wall.
 */

const NORTH = new Vector3(0, 0, -1)
const Z = -0.45
const PATH = -0.72

export function dressFacade(parent: Object3D, timber: MeshStandardMaterial, o: { left: number; right: number; first: number; parapet: number; bays: readonly number[]; bayWidth: number; sill: number; head: number }): void {
  const stucco = mat(0xe9e0cc, 0.9)
  const lower = new Piece('facade.ground', parent)
  const upper = new Piece('facade.first', parent)
  const { left, right, first, parapet } = o

  // Plinth and quoins.
  lower.moulding(stucco, [left, Z], [-2.05, Z], PATH + 0.68, [0, -1], [[0, 0], [0.05, 0.01], [0.05, 0.05], [0.02, 0.1], [0, 0.1]])
  lower.moulding(stucco, [2.05, Z], [right, Z], PATH + 0.68, [0, -1], [[0, 0], [0.05, 0.01], [0.05, 0.05], [0.02, 0.1], [0, 0.1]])
  for (let i = 0; ; i += 1) {
    const y = PATH + 0.8 + i * 0.36
    if (y + 0.34 > parapet - 0.7) break
    const w = i % 2 === 0 ? 0.46 : 0.3
    const piece = y < first ? lower : upper
    piece.box(stucco, left - 0.02, left + w, y, y + 0.34, Z - 0.035, Z + 0.01, 0.014, 2)
    piece.box(stucco, right - w, right + 0.02, y, y + 0.34, Z - 0.035, Z + 0.01, 0.014, 2)
  }
  // String course between the storeys. The sign hangs over the middle of it.
  const course: readonly (readonly [number, number])[] = [[0, 0], [0.03, 0.01], [0.05, 0.05], [0.1, 0.07], [0.1, 0.12], [0.06, 0.15], [0, 0.16]]
  lower.moulding(stucco, [left - 0.02, Z], [-2.2, Z], 3.2, [0, -1], course)
  lower.moulding(stucco, [2.2, Z], [right + 0.02, Z], 3.2, [0, -1], course)

  // Cornice on brackets, under the parapet.
  const y = parapet - 0.66
  upper.moulding(stucco, [left - 0.06, Z], [right + 0.06, Z], y, [0, -1], [[0, 0], [0.04, 0], [0.06, 0.05], [0.2, 0.1], [0.26, 0.16], [0.3, 0.17], [0.3, 0.23], [0, 0.26]])
  for (let x = left + 0.3; x < right; x += 0.62) {
    upper.box(stucco, x - 0.055, x + 0.055, y - 0.2, y + 0.06, Z - 0.13, Z + 0.01, 0.03, 3)
  }
  upper.box(stucco, left - 0.05, right + 0.05, parapet, parapet + 0.09, Z - 0.07, Z + 0.3, 0.02, 2)

  // Window surrounds.
  const surround = (p: Piece, x0: number, x1: number, y0: number, y1: number): void => {
    for (const [a, b] of [[x0 - 0.17, x0 - 0.005], [x1 + 0.005, x1 + 0.17]] as const) {
      p.box(stucco, a, b, y0, y1 + 0.02, Z - 0.05, Z + 0.02, 0.012, 2)
      p.box(stucco, a - 0.01, b + 0.01, y1 + 0.02, y1 + 0.24, Z - 0.1, Z + 0.01, 0.03, 3)
    }
    p.box(stucco, x0 - 0.17, x1 + 0.17, y1 + 0.005, y1 + 0.14, Z - 0.05, Z + 0.02, 0.012, 2)
    p.moulding(stucco, [x0 - 0.26, Z], [x1 + 0.26, Z], y1 + 0.2, [0, -1], [[0, 0], [0.06, 0.01], [0.09, 0.05], [0.16, 0.08], [0.16, 0.12], [0, 0.17]])
    // Sill on two little corbels.
    p.box(stucco, x0 - 0.2, x1 + 0.2, y0 - 0.1, y0, Z - 0.15, Z + 0.03, 0.02, 3)
    for (const x of [x0 - 0.08, x1 + 0.08]) p.box(stucco, x - 0.05, x + 0.05, y0 - 0.26, y0 - 0.08, Z - 0.09, Z + 0.01, 0.025, 3)
  }
  for (const x0 of o.bays) {
    surround(lower, x0, x0 + o.bayWidth, o.sill, o.head)
    surround(upper, x0, x0 + o.bayWidth, FIRST_WINDOW.y0, FIRST_WINDOW.y1)
  }
  // Upstairs, the two sashes that are only seen from outside.
  const net = mat(0xb8b1a0, 0.95)
  for (const x0 of o.bays) {
    if (x0 === FIRST_WINDOW.x0) continue
    const x1 = x0 + o.bayWidth
    const { y0, y1 } = FIRST_WINDOW
    const mid = (y0 + y1) / 2
    upper.box(net, x0 + 0.06, x0 + 0.34, y0 + 0.05, y1 - 0.04, Z - 0.024, Z - 0.018, 0.002, 1)
    upper.box(net, x1 - 0.34, x1 - 0.06, y0 + 0.05, y1 - 0.04, Z - 0.024, Z - 0.018, 0.002, 1)
    for (const [a, b, c, d] of [[x0, x0 + 0.06, y0, y1], [x1 - 0.06, x1, y0, y1], [x0, x1, mid - 0.035, mid + 0.035], [x0, x1, y1 - 0.06, y1], [x0, x1, y0, y0 + 0.07]] as const) {
      upper.box(timber, a, b, c, d, Z - 0.05, Z - 0.015, 0.006, 1)
    }
  }

  // Door surround: pilasters, and a hood under the sign.
  for (const side of [-1, 1]) {
    const a = side * 0.8
    lower.box(stucco, a - 0.14, a + 0.14, 0, 2.3, Z - 0.09, Z + 0.02, 0.014, 2)
    lower.box(stucco, a - 0.17, a + 0.17, 0, 0.28, Z - 0.12, Z + 0.02, 0.014, 2)
    lower.box(stucco, a - 0.17, a + 0.17, 2.3, 2.44, Z - 0.13, Z + 0.02, 0.03, 3)
  }
  lower.box(stucco, -0.97, 0.97, 2.44, 2.72, Z - 0.09, Z + 0.02, 0.014, 2)
  lower.moulding(stucco, [-1.08, Z], [1.08, Z], 2.72, [0, -1], [[0, 0], [0.12, 0.02], [0.16, 0.08], [0.28, 0.12], [0.28, 0.18], [0, 0.26]])
  // Frame round the sign board.
  for (const [a, b, c, d] of [[-2.21, 2.21, 5.13, 5.23], [-2.21, 2.21, 3.27, 3.37], [-2.21, -2.11, 3.27, 5.23], [2.11, 2.21, 3.27, 5.23]] as const) {
    lower.box(timber, a, b, c, d, Z - 0.22, Z - 0.01, 0.015, 2)
  }

  lower.bake({ storey: 0, wall: NORTH })
  upper.bake({ storey: 1, wall: NORTH })
}
