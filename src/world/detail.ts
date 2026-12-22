import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  NoColorSpace,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Object3D,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { tiled, type TileTexture } from '../materials/textures.ts'

/**
 * Shapes for furnishing a room properly: rounded edges, turned legs, mouldings
 * and cloth. A `Piece` gathers shapes and bakes them into one mesh per
 * material, so detail costs triangles but not draw calls.
 */

/** A photographic material whose tile covers `metres` of surface, with relief. */
export function surface(
  name: TileTexture,
  metres: number | [number, number],
  options: MeshStandardMaterialParameters & { relief?: number } = {},
): MeshStandardMaterial {
  const [w, h] = typeof metres === 'number' ? [metres, metres] : metres
  const { relief = 1, ...rest } = options
  const bump = tiled(name, 1 / w, 1 / h)
  bump.colorSpace = NoColorSpace
  const material = new MeshStandardMaterial({
    map: tiled(name, 1 / w, 1 / h),
    bumpMap: bump,
    bumpScale: relief,
    ...rest,
  })
  material.userData.metres = true
  return material
}

/** Rewrite UVs so one unit is one metre, projected along the main face axis. */
export function metreUVs(geometry: BufferGeometry, offset: Vector3 = new Vector3(), grain: 'x' | 'y' | 'z' = 'x'): void {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i) + offset.x
    const y = position.getY(i) + offset.y
    const z = position.getZ(i) + offset.z
    const nx = Math.abs(normal.getX(i))
    const ny = Math.abs(normal.getY(i))
    const nz = Math.abs(normal.getZ(i))
    let u: number
    let v: number
    if (ny >= nx && ny >= nz) [u, v] = [x, z]
    else if (nx >= nz) [u, v] = [z, y]
    else [u, v] = [x, y]
    // Turn the grain to run along the long side.
    const swap = (ny >= nx && ny >= nz && grain === 'z') || (!(ny >= nx && ny >= nz) && grain === 'y')
    uv[i * 2] = swap ? v : u
    uv[i * 2 + 1] = swap ? u : v
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
}

export type Point = readonly [number, number]

export class Piece {
  readonly group = new Group()
  private readonly parts = new Map<Material, BufferGeometry[]>()

  constructor(name: string, parent: Object3D) {
    this.group.name = name
    parent.add(this.group)
  }

  /** Add any shape. UVs become metres unless `keepUV`. */
  add(material: Material, geometry: BufferGeometry, options: { grain?: 'x' | 'y' | 'z'; keepUV?: boolean } = {}): this {
    const flat = geometry.index === null ? geometry : geometry.toNonIndexed()
    if (options.keepUV !== true) metreUVs(flat, undefined, options.grain)
    for (const name of Object.keys(flat.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) flat.deleteAttribute(name)
    }
    const list = this.parts.get(material)
    if (list === undefined) this.parts.set(material, [flat])
    else list.push(flat)
    return this
  }

  /** A box by its extents, with softened edges. Grain follows the longest side. */
  box(material: Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, round = 0.006, segments = 2): this {
    const size = [x1 - x0, y1 - y0, z1 - z0] as const
    const radius = Math.min(round, Math.min(...size) * 0.49)
    // Too fine an edge to see: spend twelve triangles, not a hundred.
    const geometry = radius < 0.0035 ? new BoxGeometry(...size) : new RoundedBoxGeometry(...size, segments, radius)
    geometry.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    const longest = size[1] >= size[0] && size[1] >= size[2] ? 'y' : size[0] >= size[2] ? 'x' : 'z'
    return this.add(material, geometry, { grain: longest })
  }

  /** A shape spun on a lathe, standing at (x, y, z). Profile is [radius, height]. */
  turned(material: Material, x: number, y: number, z: number, profile: readonly Point[], segments = 20): this {
    const geometry = new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), segments)
    geometry.translate(x, y, z)
    return this.add(material, geometry, { grain: 'y' })
  }

  /**
   * A moulding run between two points in plan. The profile is [out, up] from
   * the wall face, and `out` is the direction it stands proud of the wall.
   */
  moulding(material: Material, from: Point, to: Point, y: number, out: Point, profile: readonly Point[]): this {
    const shape = new Shape(profile.map(([o, h]) => new Vector2(o, h)))
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const geometry = toCreasedNormals(new ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, steps: 1 }), 0.6)
    const along = new Vector3((to[0] - from[0]) / length, 0, (to[1] - from[1]) / length)
    const outward = new Vector3(out[0], 0, out[1])
    const matrix = new Matrix4().makeBasis(outward, new Vector3(0, 1, 0), along)
    matrix.setPosition(from[0], y, from[1])
    geometry.applyMatrix4(matrix)
    // A left-handed frame turns the faces inside out.
    if (matrix.determinant() < 0) flip(geometry)
    return this.add(material, geometry, { grain: Math.abs(along.x) > 0.5 ? 'x' : 'z' })
  }

  ball(material: Material, x: number, y: number, z: number, r: number, squash = 1): this {
    return this.add(material, new SphereGeometry(r, 18, 12).scale(1, squash, 1).translate(x, y, z))
  }

  tube(material: Material, points: ReadonlyArray<readonly [number, number, number]>, r: number, segments = 32, closed = false): this {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed)
    return this.add(material, new TubeGeometry(curve, segments, r, 8, closed))
  }

  rod(material: Material, a: readonly [number, number, number], b: readonly [number, number, number], r: number, r2 = r): this {
    const from = new Vector3(...a)
    const to = new Vector3(...b)
    const direction = to.clone().sub(from)
    const geometry = new CylinderGeometry(r2, r, direction.length(), 14)
    const matrix = new Matrix4().lookAt(new Vector3(), direction, Math.abs(direction.y) > direction.length() * 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0))
    geometry.rotateX(-Math.PI / 2).applyMatrix4(matrix).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    return this.add(material, geometry)
  }

  /**
   * A sheet of cloth. `place` turns (u, v) in 0..1 into a point in the room;
   * folds and drape live in there.
   */
  cloth(material: Material, columns: number, rows: number, place: (u: number, v: number) => readonly [number, number, number], size: Point): this {
    const geometry = new PlaneGeometry(1, 1, columns, rows)
    const position = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    for (let i = 0; i < position.count; i += 1) {
      const u = uv.getX(i)
      const v = uv.getY(i)
      position.setXYZ(i, ...place(u, v))
      uv.setXY(i, u * size[0], v * size[1])
    }
    geometry.computeVertexNormals()
    return this.add(material, geometry, { keepUV: true })
  }

  /** Merge everything into the group. Call once. */
  bake(options: { castShadow?: boolean; storey?: 0 | 1; wall?: Vector3 } = {}): Group {
    for (const [material, list] of this.parts) {
      const geometry = mergeGeometries(list)
      const mesh = new Mesh(geometry, material)
      mesh.castShadow = options.castShadow ?? true
      mesh.receiveShadow = true
      if (options.storey !== undefined) {
        mesh.userData.storey = options.storey
        mesh.userData.kind = options.wall === undefined ? 'prop' : 'wall'
        if (options.wall !== undefined) mesh.userData.normal = options.wall.clone()
      }
      this.group.add(mesh)
      for (const part of list) part.dispose()
    }
    this.parts.clear()
    return this.group
  }
}

function flip(geometry: BufferGeometry): void {
  for (const name of Object.keys(geometry.attributes)) {
    const attribute = geometry.getAttribute(name)
    const size = attribute.itemSize
    for (let i = 0; i < attribute.count; i += 3) {
      for (let c = 0; c < size; c += 1) {
        const keep = attribute.getComponent(i + 1, c)
        attribute.setComponent(i + 1, c, attribute.getComponent(i + 2, c))
        attribute.setComponent(i + 2, c, keep)
      }
    }
  }
}
