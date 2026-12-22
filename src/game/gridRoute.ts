import { Vector3 } from 'three'
import { PLAYER } from '../core/config.ts'
import type { CollisionSolver } from '../world/collision.ts'

export interface Step {
  readonly x: number
  readonly z: number
  readonly y: number
}

const CELL = 0.15
/** How far round the outside of the two ends a route may wander. */
const MARGIN = 4.5
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

const probe = new Vector3()

/** Can someone walk straight from one point to the other, with `spare` room either side? */
export function clearWalk(solver: CollisionSolver, from: Step, to: Step, spare = 0): boolean {
  // Fine steps: a coarse one can hop through a gap he then gets wedged in.
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.025))
  let y = from.y
  for (let i = 1; i <= steps; i += 1) {
    const x = from.x + ((to.x - from.x) * i) / steps
    const z = from.z + ((to.z - from.z) * i) / steps
    const ground = solver.groundAt(x, z, y)
    if (ground === undefined || !solver.isClear(probe.set(x, ground.y, z), PLAYER.radius + spare)) return false
    y = ground.y
  }
  return Math.abs(y - to.y) <= 0.3
}

/**
 * A walk across one level: furniture, footpaths, a step or two. Searches a
 * small grid between the two ends, then cuts the corners. Without a way
 * through it heads straight there and lets the walls decide.
 */
export function gridRoute(solver: CollisionSolver, from: Step, to: Step): Step[] {
  if (clearWalk(solver, from, to)) return [to]
  // Lined up with where he stands, so the first cell is not inside a chair.
  const minX = from.x - Math.ceil((from.x - Math.min(from.x, to.x) + MARGIN) / CELL) * CELL
  const minZ = from.z - Math.ceil((from.z - Math.min(from.z, to.z) + MARGIN) / CELL) * CELL
  const columns = Math.ceil((Math.abs(from.x - to.x) + MARGIN * 2) / CELL) + 1
  const rows = Math.ceil((Math.abs(from.z - to.z) + MARGIN * 2) / CELL) + 1
  const index = (x: number, z: number): number => Math.round((z - minZ) / CELL) * columns + Math.round((x - minX) / CELL)
  const xOf = (cell: number): number => minX + (cell % columns) * CELL
  const zOf = (cell: number): number => minZ + Math.floor(cell / columns) * CELL

  const heights = new Float32Array(columns * rows).fill(NaN)
  const parents = new Int32Array(columns * rows).fill(-1)
  const start = index(from.x, from.z)
  heights[start] = from.y
  parents[start] = start
  const queue = [start]
  let best = start
  let bestGap = Infinity
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head]!
    const gap = Math.hypot(xOf(cell) - to.x, zOf(cell) - to.z) + Math.abs(heights[cell]! - to.y)
    if (gap < bestGap) {
      bestGap = gap
      best = cell
      if (gap < CELL) break
    }
    for (const [dx, dz] of NEIGHBOURS) {
      const column = (cell % columns) + dx
      const row = Math.floor(cell / columns) + dz
      if (column < 0 || column >= columns || row < 0 || row >= rows) continue
      const next = row * columns + column
      if (parents[next] !== -1) continue
      const ground = solver.groundAt(xOf(next), zOf(next), heights[cell]!)
      if (ground === undefined || !solver.isClear(probe.set(xOf(next), ground.y, zOf(next)), PLAYER.radius + 0.03)) continue
      parents[next] = cell
      heights[next] = ground.y
      queue.push(next)
    }
  }

  const trail: Step[] = [to]
  for (let cell = best; cell !== start; cell = parents[cell]!) trail.push({ x: xOf(cell), z: zOf(cell), y: heights[cell]! })
  trail.reverse()
  const route: Step[] = []
  let at = from
  while (trail.length > 0) {
    let furthest = trail.length - 1
    while (furthest > 0 && !clearWalk(solver, at, trail[furthest]!, 0.02)) furthest -= 1
    at = trail[furthest]!
    trail.splice(0, furthest + 1)
    route.push(at)
  }
  return route
}
