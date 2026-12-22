import type { Material } from 'three'
import type { Piece, Point } from '../detail.ts'

/** Mouldings and doors shared by every room of the lodge. Profiles are [out, up]. */

export const SKIRTING: readonly Point[] = [[0, 0], [0.022, 0], [0.022, 0.13], [0.017, 0.145], [0.012, 0.155], [0.012, 0.17], [0.005, 0.185], [0, 0.185]]
export const DADO_CAP: readonly Point[] = [[0, 0], [0.014, 0], [0.02, 0.012], [0.036, 0.02], [0.04, 0.034], [0.03, 0.046], [0, 0.05]]
export const PICTURE_RAIL: readonly Point[] = [[0, 0], [0.012, 0], [0.02, 0.012], [0.03, 0.018], [0.034, 0.03], [0.026, 0.042], [0.018, 0.05], [0, 0.055]]
export const CORNICE: readonly Point[] = [[0, 0], [0.014, 0], [0.018, 0.022], [0.034, 0.03], [0.056, 0.05], [0.074, 0.082], [0.084, 0.116], [0.11, 0.124], [0.116, 0.145], [0, 0.145]]

export interface Trim {
  readonly skirting: Material
  readonly rail: Material
  readonly plaster: Material
  /** Panelled dado up to this height. */
  readonly dado?: { readonly material: Material; readonly height: number }
}

/** Skirting, dado, picture rail and cornice along one wall, broken at doorways. */
export function dressWall(piece: Piece, trim: Trim, from: Point, to: Point, out: Point, floor: number, ceiling: number, gaps: ReadonlyArray<readonly [number, number]> = [], railBreaks: ReadonlyArray<readonly [number, number]> = []): void {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const dir: Point = [(to[0] - from[0]) / length, (to[1] - from[1]) / length]
  const at = (d: number): Point => [from[0] + dir[0] * d, from[1] + dir[1] * d]
  const runs = (breaks: ReadonlyArray<readonly [number, number]>): Array<[number, number]> => {
    const list: Array<[number, number]> = []
    let start = 0
    for (const [a, b] of [...breaks].sort((p, q) => p[0] - q[0])) {
      if (a - start > 0.05) list.push([start, a])
      start = Math.max(start, b)
    }
    if (length - start > 0.05) list.push([start, length])
    return list
  }
  for (const [a, b] of runs(gaps)) {
    piece.moulding(trim.skirting, at(a), at(b), floor, out, SKIRTING)
    if (trim.dado === undefined) continue
    const { material, height } = trim.dado
    const top = floor + height
    const slab = (d0: number, d1: number, y0: number, y1: number, depth: number): void => {
      const p = at(d0)
      const q = at(d1)
      const xs = [p[0], q[0], p[0] + out[0] * depth, q[0] + out[0] * depth]
      const zs = [p[1], q[1], p[1] + out[1] * depth, q[1] + out[1] * depth]
      piece.box(material, Math.min(...xs), Math.max(...xs), y0, y1, Math.min(...zs), Math.max(...zs), 0.005, 1)
    }
    slab(a, b, floor, top, 0.008)
    slab(a, b, top - 0.1, top, 0.02)
    slab(a, b, floor + 0.17, floor + 0.25, 0.02)
    const count = Math.max(1, Math.round((b - a) / 0.55))
    for (let i = 0; i <= count; i += 1) {
      const d = a + ((b - a) * i) / count
      slab(Math.max(a, d - 0.04), Math.min(b, d + 0.04), floor + 0.2, top - 0.05, 0.02)
    }
    piece.moulding(material, at(a), at(b), top, out, DADO_CAP)
  }
  for (const [a, b] of runs(railBreaks)) piece.moulding(trim.rail, at(a), at(b), ceiling - 0.62, out, PICTURE_RAIL)
  piece.moulding(trim.plaster, from, to, ceiling - 0.145, out, CORNICE)
}

/** A four-panel door, hinged at the origin: x from 0 to `width`, faces at z ±0.022. */
export function panelDoor(piece: Piece, timber: Material, brass: Material, width: number, height: number, glazing?: Material): void {
  piece.box(timber, 0.01, width - 0.01, 0.012, height - 0.02, -0.01, 0.01, 0.003, 1)
  const mid = height * 0.46
  const bar = (x0: number, x1: number, y0: number, y1: number): void => {
    piece.box(timber, x0, x1, y0, y1, -0.022, 0.022, 0.006)
  }
  bar(0.01, 0.12, 0.012, height - 0.02)
  bar(width - 0.12, width - 0.01, 0.012, height - 0.02)
  bar(width / 2 - 0.05, width / 2 + 0.05, 0.2, height - 0.12)
  bar(0.12, width - 0.12, 0.012, 0.22)
  bar(0.12, width - 0.12, mid - 0.09, mid + 0.09)
  bar(0.12, width - 0.12, height - 0.14, height - 0.02)
  for (const [x0, x1] of [[0.12, width / 2 - 0.05], [width / 2 + 0.05, width - 0.12]] as const) {
    for (const [y0, y1, upper] of [[0.22, mid - 0.09, false], [mid + 0.09, height - 0.14, true]] as const) {
      if (upper && glazing !== undefined) piece.box(glazing, x0, x1, y0, y1, -0.013, 0.013, 0.002, 1)
      else piece.box(timber, x0 + 0.035, x1 - 0.035, y0 + 0.035, y1 - 0.035, -0.018, 0.018, 0.012, 2)
    }
  }
  for (const side of [-1, 1]) {
    piece.box(brass, width - 0.1, width - 0.04, mid - 0.1, mid + 0.1, side * 0.022 - 0.003, side * 0.022 + 0.003, 0.003, 1)
    piece.rod(brass, [width - 0.07, mid + 0.02, side * 0.02], [width - 0.07, mid + 0.02, side * 0.065], 0.01)
    piece.ball(brass, width - 0.07, mid + 0.02, side * 0.075, 0.028)
  }
}

/** Cased opening through a wall that runs along z, at faces x0 and x1. */
export function doorCasing(piece: Piece, timber: Material, x0: number, x1: number, z0: number, z1: number, floor: number, height: number): void {
  const w = 0.1
  piece.box(timber, x0 - 0.004, x1 + 0.004, floor, floor + height, z0 - 0.002, z0 + 0.018, 0.003, 1)
  piece.box(timber, x0 - 0.004, x1 + 0.004, floor, floor + height, z1 - 0.018, z1 + 0.002, 0.003, 1)
  piece.box(timber, x0 - 0.004, x1 + 0.004, floor + height - 0.018, floor + height + 0.002, z0, z1, 0.003, 1)
  for (const [a, b] of [[x0 - 0.028, x0], [x1, x1 + 0.028]] as const) {
    piece.box(timber, a, b, floor, floor + height + w, z0 - w, z0, 0.01, 2)
    piece.box(timber, a, b, floor, floor + height + w, z1, z1 + w, 0.01, 2)
    piece.box(timber, a - 0.006, b + 0.006, floor + height, floor + height + w + 0.03, z0 - w - 0.02, z1 + w + 0.02, 0.012, 2)
  }
}
