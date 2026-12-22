import { Mesh, MeshBasicMaterial, type MeshStandardMaterial, type Object3D, PlaneGeometry, type Texture, Vector3, type Box3 } from 'three'
import type { WalkableRegion } from '../collision.ts'
import { dressWall, type Trim } from '../chapter1/joinery.ts'
import { Piece, type Point } from '../detail.ts'
import { ceiling, floor, tagStorey, walk, wall } from '../kit.ts'

/** Which wall of a room. Front is -Z, right is +X. */
export type Side = 'front' | 'back' | 'left' | 'right'

/** A hole in a wall: `a` to `b` along it, `y0` to `y1` up it. */
export interface Hole {
  readonly side: Side
  readonly a: number
  readonly b: number
  readonly y0: number
  readonly y1: number
}

export interface RoomPlan {
  readonly x0: number
  readonly x1: number
  readonly z0: number
  readonly z1: number
  readonly height: number
  /** Thickness of the outside walls. */
  readonly thick: number
  readonly outside: MeshStandardMaterial
  readonly lining: MeshStandardMaterial
  readonly boards: MeshStandardMaterial
  readonly overhead: MeshStandardMaterial
  readonly trim: Trim
  readonly holes: readonly Hole[]
  readonly tread: WalkableRegion['surface']
}

export const OUT: Readonly<Record<Side, Vector3>> = {
  front: new Vector3(0, 0, -1),
  back: new Vector3(0, 0, 1),
  left: new Vector3(-1, 0, 0),
  right: new Vector3(1, 0, 0),
}

/**
 * A four-walled room with a lid: outside walls, lining, mouldings, floor and
 * ceiling. Everything is tagged, so the camera can fade whichever wall it is
 * behind.
 */
export function buildRoom(parent: Object3D, solids: Box3[], floors: WalkableRegion[], plan: RoomPlan): void {
  const { x0, x1, z0, z1, height: h, thick: t } = plan
  const lining = 0.012
  for (const side of ['front', 'back', 'left', 'right'] as const) {
    const alongX = side === 'front' || side === 'back'
    const holes = plan.holes.filter((hole) => hole.side === side)
    const [from, to] = alongX ? [x0, x1] : [z0, z1]
    const face = { front: z0, back: z1, left: x0, right: x1 }[side]
    const away = side === 'front' || side === 'left' ? -1 : 1
    const outward = OUT[side]
    const put = (material: MeshStandardMaterial, a: number, b: number, y0: number, y1: number, d0: number, d1: number, solid: boolean): void => {
      const p = face + away * d0
      const q = face + away * d1
      const box: [number, number, number, number, number, number] = alongX ? [a, b, y0, y1, Math.min(p, q), Math.max(p, q)] : [Math.min(p, q), Math.max(p, q), y0, y1, a, b]
      wall(parent, solid ? solids : [], material, ...box, outward, 0)
    }
    const cut = (material: MeshStandardMaterial, a0: number, a1: number, top: number, d0: number, d1: number, solid: boolean): void => {
      const edges = [...new Set([a0, a1, ...holes.flatMap((hole) => [hole.a, hole.b])])].sort((p, q) => p - q)
      for (let i = 0; i < edges.length - 1; i += 1) {
        const [a, b] = [edges[i]!, edges[i + 1]!]
        let y = solid ? -0.12 : 0
        for (const hole of holes.filter((o) => o.a < (a + b) / 2 && o.b > (a + b) / 2)) {
          if (hole.y0 > y) put(material, a, b, y, hole.y0, d0, d1, solid)
          y = hole.y1
        }
        if (y < top) put(material, a, b, y, top, d0, d1, solid)
      }
    }
    // Corners belong to the front and back walls.
    cut(plan.outside, alongX ? from - t : from, alongX ? to + t : to, h + 0.12, 0, t, true)
    cut(plan.lining, from, to, h, -lining, 0.004, false)

    const p = new Piece(`${side}.trim`, parent)
    const inner = face - away * lining
    const start: Point = alongX ? [from, inner] : [inner, from]
    const end: Point = alongX ? [to, inner] : [inner, to]
    const out: Point = alongX ? [0, -away] : [-away, 0]
    const doors = holes.filter((hole) => hole.y0 <= 0.3).map((hole) => [hole.a - from - 0.1, hole.b - from + 0.1] as const)
    const tall = holes.filter((hole) => hole.y1 > h - 0.8).map((hole) => [hole.a - from - 0.12, hole.b - from + 0.12] as const)
    dressWall(p, plan.trim, start, end, out, 0, h, doors, tall)
    p.bake({ castShadow: false, storey: 0, wall: outward })
  }
  floor(parent, plan.boards, x0, x1, -0.1, 0, z0, z1, 0)
  ceiling(parent, plan.overhead, x0, x1, h, h + 0.09, z0, z1, 0)
  walk(floors, plan.tread, x0, x1, z0, z1, 0)
}

/** A flat picture facing into the room: a view, a sign, a photograph. */
export function picture(parent: Object3D, map: Texture, width: number, height: number, at: readonly [number, number, number], side: Side, options: { glow?: number; transparent?: boolean } = {}): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const material = new MeshBasicMaterial({ map, transparent: options.transparent ?? false, depthWrite: options.transparent !== true })
  material.color.setScalar(options.glow ?? 1)
  const mesh = new Mesh(new PlaneGeometry(width, height), material)
  mesh.position.set(...at)
  mesh.rotation.y = { front: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 }[side]
  parent.add(mesh)
  return tagStorey(mesh, 0, 'wall', OUT[side])
}
