import {
  Box3,
  BoxGeometry,
  Camera,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Ray,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { approach } from '../core/loop.ts'
import { FIRST_FLOOR, GROUND_LEVEL, LODGE_LEFT, LODGE_RIGHT } from '../world/layout.ts'

interface CutawayMesh extends Mesh {
  userData: {
    kind: 'wall' | 'ceiling' | 'floor'
    normal?: Vector3
    storey?: 0 | 1
  }
}

interface WallEntry {
  readonly mesh: CutawayMesh
  readonly box: Box3
}

/** Meshes that fade in and out together: one wall line, or one piece of furniture. */
interface Fader {
  readonly storey: number | undefined
  readonly meshes: Mesh[]
  readonly originals: Array<Material | Material[]>
  readonly box: Box3
  opacity: number
}

interface WallLine extends Fader {
  readonly axis: 'x' | 'z'
}

/** Wide shot of the whole building, or the camera that follows Miller. */
export type CutawayMode = 'overview' | 'follow'

/** The inside of the lodge: in front of the street wall and behind the back wall are outside. */
export const LODGE_INSIDE = new Box3(new Vector3(LODGE_LEFT, -Infinity, -0.25), new Vector3(LODGE_RIGHT, Infinity, 10.75))

export interface CutawayOptions {
  /** The insides of the buildings under this root. */
  readonly interiors?: readonly Box3[]
}

/**
 * Wall/ceiling/floor culling.
 *
 * Follow mode: rooms keep their ceilings and walls. Whatever stands between
 * the camera and Miller fades out as a whole wall or a whole piece of
 * furniture. Unseen walls and ceilings still throw shadows, so sun only comes
 * in through the windows.
 *
 * Overview mode is the dollhouse:
 *
 * Storey changes hide the floor and props of the storey above Miller, hide
 * ceilings, and cull walls by camera angle. A wall between the camera and
 * Miller is also hidden, so a shared wall such as the hall/1A partition does
 * not block the room Miller is standing in.
 */
export class Cutaway {
  private readonly camera: Camera
  private readonly root: Object3D
  private readonly interiors: readonly Box3[]
  private readonly walls: WallEntry[] = []
  private readonly ceilings: CutawayMesh[] = []
  private readonly floorMeshes: CutawayMesh[] = []
  private readonly threshold = FIRST_FLOOR - 0.2
  private storey: 0 | 1 = 0
  private readonly lastCamPos = new Vector3(Infinity, 0, 0)
  private readonly lastPlayerPos = new Vector3(Infinity, 0, 0)
  private readonly toCam = new Vector3()
  private readonly toPlayer = new Vector3()
  private readonly eye = new Vector3()
  private readonly ray = new Ray()
  private readonly hitPoint = new Vector3()
  private readonly wallLines: WallLine[] = []
  private readonly furniture: Fader[] = []
  private readonly ceilingBoxes = new Map<Mesh, Box3>()
  private readonly casters: Mesh[] = []
  private readonly points = Array.from({ length: 6 }, () => new Vector3())
  private mode: CutawayMode = 'overview'
  /** True on the street, in the yard and on the verandah. Follow mode only. */
  outdoors = false
  /** Adds shadows from walls and ceilings the player cannot currently see. */
  readonly shadowCasters = new Group()

  constructor(camera: Camera, root: Object3D, options: CutawayOptions = {}) {
    this.camera = camera
    this.root = root
    this.interiors = options.interiors ?? [LODGE_INSIDE]
    root.updateMatrixWorld(true)
    this.collect()
    this.collectFaders()
    this.buildShadowCasters()
    this.applyInitial()
  }

  get currentStorey(): 0 | 1 {
    return this.storey
  }

  /** Walk the scene graph once at load and bucket tagged meshes. */
  private collect(): void {
    this.root.traverse((obj) => {
      const mesh = obj as CutawayMesh
      if (!mesh.isMesh || !mesh.userData?.kind) return
      switch (mesh.userData.kind) {
        case 'wall':
          this.walls.push({ mesh, box: new Box3().setFromObject(mesh) })
          break
        case 'ceiling':
          this.ceilings.push(mesh)
          break
        case 'floor':
          this.floorMeshes.push(mesh)
          break
      }
    })
  }

  /** Initial state: hide ceilings, cull the storey above, and cull walls. */
  private applyInitial(): void {
    for (const c of this.ceilings) c.visible = false
    this.applyStoreyCulling()
    this.updateWallVisibility(undefined)
  }

  setMode(mode: CutawayMode): void {
    if (mode === this.mode) return
    this.mode = mode
    const follow = mode === 'follow'
    this.shadowCasters.visible = follow
    for (const mesh of this.casters) mesh.castShadow = !follow
    for (const fader of [...this.wallLines, ...this.furniture]) this.setOpacity(fader, 1)
    if (!follow) {
      for (const c of this.ceilings) c.visible = false
      this.applyStoreyCulling()
      this.lastCamPos.set(Infinity, 0, 0)
    }
  }

  /** Follow mode, once per frame. `focus` is anything else that must stay in view. */
  follow(miller: Vector3, focus: Vector3 | null, delta: number): void {
    this.storey = miller.y >= this.threshold ? 1 : 0
    const camera = this.camera.position
    this.outdoors = !this.interiors.some((room) => within(room, miller))
    const outside = this.storey === 0 && this.outdoors
    const above = this.storey + 1

    // From the street the building is whole. Inside, a ceiling shows whenever
    // the camera is underneath it.
    for (const mesh of [...this.ceilings, ...this.floorMeshes]) {
      const overhead = mesh.userData.kind === 'ceiling' ? mesh.userData.storey === this.storey : mesh.userData.storey === above
      const underneath = camera.y < this.ceilingBoxes.get(mesh)!.min.y - 0.05
      mesh.visible = overhead ? outside || underneath : outside || (mesh.userData.storey ?? 0) <= this.storey
    }
    this.root.traverse((object) => {
      const { kind, storey } = object.userData as { kind?: string; storey?: number }
      if (storey === undefined || kind === 'wall' || kind === 'ceiling' || kind === 'floor') return
      if ((object as Mesh).isMesh) object.visible = storey <= this.storey || outside
    })

    this.points[0]!.set(miller.x, miller.y + 1.3, miller.z)
    this.points[1]!.set(miller.x, miller.y + 1.72, miller.z)
    this.points[2]!.set(miller.x, miller.y + 0.6, miller.z)
    this.points[3]!.copy(focus ?? this.points[0]!)
    // A little room either side of him, so he is not framed by a sliver of door.
    const sideX = camera.z - miller.z
    const sideZ = miller.x - camera.x
    const side = 0.5 / Math.max(0.01, Math.hypot(sideX, sideZ))
    this.points[4]!.copy(this.points[0]!).add(this.hitPoint.set(sideX * side, 0, sideZ * side))
    this.points[5]!.copy(this.points[0]!).sub(this.hitPoint)
    for (const line of this.wallLines) {
      if (line.storey === above && !outside) {
        for (const mesh of line.meshes) mesh.visible = false
        continue
      }
      this.fade(line, this.separates(line, miller) || this.points.some((point) => this.blocks(line.box, point, 0.12)), delta)
    }
    for (const item of this.furniture) {
      if (item.storey === above && !outside) continue
      this.fade(item, this.blocks(item.box, this.points[0]!, 0.3) || this.blocks(item.box, this.points[1]!, 0.3), delta)
    }
  }

  /**
   * Is the camera on the far side of this wall from Miller, close by? Catches
   * the second wall when the camera is outside the corner of a room.
   */
  private separates(line: WallLine, miller: Vector3): boolean {
    const camera = this.camera.position
    const { axis, box } = line
    const plane = (box.min[axis] + box.max[axis]) / 2
    if ((miller[axis] - plane) * (camera[axis] - plane) >= 0) return false
    const other = axis === 'x' ? 'z' : 'x'
    return (
      box.max[other] > Math.min(miller[other], camera[other]) - 0.4 &&
      box.min[other] < Math.max(miller[other], camera[other]) + 0.4 &&
      box.max.y > miller.y + 0.5
    )
  }

  /** Does this box stand between the camera and a point? */
  private blocks(box: Box3, point: Vector3, margin: number): boolean {
    const camera = this.camera.position
    if (box.containsPoint(camera)) return true
    this.ray.origin.copy(camera)
    this.ray.direction.copy(point).sub(camera)
    const distance = this.ray.direction.length()
    this.ray.direction.divideScalar(distance)
    const hit = this.ray.intersectBox(box, this.hitPoint)
    return hit !== null && hit.distanceTo(camera) < distance - margin
  }

  private fade(fader: Fader, hidden: boolean, delta: number): void {
    let opacity = approach(fader.opacity, hidden ? 0 : 1, 9, delta)
    if (Math.abs(opacity - (hidden ? 0 : 1)) < 0.03) opacity = hidden ? 0 : 1
    this.setOpacity(fader, opacity)
  }

  private setOpacity(fader: Fader, opacity: number): void {
    fader.opacity = opacity
    fader.meshes.forEach((mesh, i) => {
      const original = fader.originals[i]!
      mesh.visible = opacity > 0
      if (opacity === 1 || Array.isArray(original)) {
        mesh.material = original
        return
      }
      // One faded copy per mesh, made the first time it is needed.
      let copy = mesh.userData.fadeMaterial as Material | undefined
      if (copy === undefined) {
        copy = original.clone()
        copy.transparent = true
        mesh.userData.fadeMaterial = copy
      }
      copy.opacity = original.opacity * opacity
      copy.depthWrite = original.depthWrite && opacity > 0.6
      mesh.material = copy
    })
  }

  /** Group wall pieces by the line they stand on, and furniture by its group. */
  private collectFaders(): void {
    const add = (fader: Fader, mesh: Mesh, box: Box3): void => {
      fader.meshes.push(mesh)
      fader.originals.push(mesh.material)
      fader.box.union(box)
    }
    const empty = (storey: number | undefined): Fader => ({ storey, meshes: [], originals: [], box: new Box3(), opacity: 1 })
    for (const mesh of [...this.ceilings, ...this.floorMeshes]) {
      this.ceilingBoxes.set(mesh, new Box3().setFromObject(mesh))
    }
    const lines = new Map<string, WallLine>()
    const size = new Vector3()
    const center = new Vector3()
    for (const { mesh, box } of this.walls) {
      const normal = mesh.userData.normal
      const axis = normal !== undefined && Math.abs(normal.x) > Math.abs(normal.z) ? 'x' : 'z'
      box.getCenter(center)
      // Two buildings on the one street line are still two walls.
      const building = this.interiors.findIndex((room) => within(room, center, 1.2))
      const key = `${building}:${axis}${Math.round(center[axis] / 0.45)}:${mesh.userData.storey ?? 0}`
      let line = lines.get(key)
      if (line === undefined) {
        line = { ...empty(mesh.userData.storey ?? 0), axis }
        lines.set(key, line)
        this.wallLines.push(line)
      }
      add(line, mesh, box)
    }

    const units = new Map<Object3D, Fader>()
    this.root.traverse((object) => {
      const mesh = object as Mesh
      const kind = mesh.userData?.kind as string | undefined
      if (!mesh.isMesh || kind === 'wall' || kind === 'ceiling' || kind === 'floor' || kind === 'proxy' || kind === 'scenery') return
      if (Array.isArray(mesh.material) || !mesh.material.visible) return
      const box = new Box3().setFromObject(mesh)
      const storey = mesh.userData.storey as number | undefined
      box.getSize(size)
      // Skirting, frames, pictures and curtains go with the wall they hang on.
      const host = this.wallLines.find((line) => {
        if (storey !== undefined && line.storey !== storey) return false
        const { axis } = line
        const other = axis === 'x' ? 'z' : 'x'
        return (
          size[axis] < 0.4 &&
          size.y + size[other] > size[axis] * 1.5 &&
          box.min[axis] < line.box.max[axis] + 0.1 &&
          box.max[axis] > line.box.min[axis] - 0.1 &&
          box.min[other] > line.box.min[other] - 0.15 &&
          box.max[other] < line.box.max[other] + 0.15 &&
          box.max.y < line.box.max.y + 0.3 &&
          box.min.y > line.box.min.y - 0.3
        )
      })
      if (host !== undefined) {
        host.meshes.push(mesh)
        host.originals.push(mesh.material)
        return
      }
      const parent = mesh.parent
      const small = parent !== null && parent.name !== '' && new Box3().setFromObject(parent).getSize(center).length() < 3.6
      const owner = small ? parent : mesh
      let unit = units.get(owner)
      if (unit === undefined) {
        unit = empty(storey)
        units.set(owner, unit)
      }
      add(unit, mesh, box)
    })
    for (const unit of units.values()) {
      // Beds and tables are too low to block the view.
      if (unit.box.getSize(size).y > 1.3) this.furniture.push(unit)
    }
  }

  private buildShadowCasters(): void {
    this.shadowCasters.name = 'shadow-casters'
    this.shadowCasters.visible = false
    const boxes: BoxGeometry[] = []
    const size = new Vector3()
    const center = new Vector3()
    const solid = [...this.walls.map((wall) => wall.mesh), ...this.ceilings, ...this.floorMeshes] as Mesh[]
    for (const mesh of solid) {
      if (!mesh.castShadow || mesh.getWorldPosition(center).y < GROUND_LEVEL - 0.3) continue
      const box = new Box3().setFromObject(mesh)
      box.getSize(size)
      box.getCenter(center)
      boxes.push(new BoxGeometry(size.x, size.y, size.z).translate(center.x, center.y, center.z))
      this.casters.push(mesh)
    }
    // Out on the pier there is nothing to stand in for.
    if (boxes.length === 0) return
    const merged = mergeGeometries(boxes)
    const caster = new Mesh(merged, new MeshBasicMaterial({ colorWrite: false, depthWrite: false }))
    caster.castShadow = true
    this.shadowCasters.add(caster)
  }

  /** Overview mode, once per frame, after every world group is attached. */
  update(millerPosition: Vector3): void {
    const newStorey: 0 | 1 = millerPosition.y >= this.threshold ? 1 : 0
    const storeyChanged = newStorey !== this.storey
    if (storeyChanged) {
      this.storey = newStorey
      this.applyStoreyCulling()
    }

    const camMoved = this.camera.position.distanceToSquared(this.lastCamPos) > 0.0001
    const playerMoved = millerPosition.distanceToSquared(this.lastPlayerPos) > 0.0025
    if (storeyChanged || camMoved || playerMoved) {
      this.lastCamPos.copy(this.camera.position)
      this.lastPlayerPos.copy(millerPosition)
      this.updateWallVisibility(millerPosition)
    }
  }

  /** Hide the storey above Miller entirely; show the storey below. */
  private applyStoreyCulling(): void {
    const targetStorey = this.storey

    // Floors: hide the slab of the storey above Miller.
    for (const f of this.floorMeshes) {
      f.visible = f.userData.storey !== targetStorey + 1
    }

    // Props and proxies on the storey above: hide. On Miller's storey: show.
    this.root.traverse((obj) => {
      const mesh = obj as Mesh
      if (!mesh.isMesh) return
      const ud = mesh.userData
      if (ud?.storey === undefined) return
      const managed = ud.kind !== 'wall' && ud.kind !== 'ceiling' && ud.kind !== 'floor'
      if (!managed) return
      if (ud.storey === targetStorey + 1) {
        mesh.visible = false
      } else if (ud.storey === targetStorey) {
        mesh.visible = true
      }
    })
  }

  /** Show only walls whose outward normal points away from the camera. */
  private updateWallVisibility(millerPosition: Vector3 | undefined): void {
    this.camera.updateMatrixWorld()
    if (millerPosition !== undefined) {
      this.eye.copy(millerPosition)
      this.eye.y += 1.2
    }

    for (const entry of this.walls) {
      const { mesh, box } = entry
      // Storey above Miller: always hidden.
      if (mesh.userData.storey === this.storey + 1) {
        mesh.visible = false
        continue
      }

      mesh.getWorldPosition(this.hitPoint)
      this.toCam.copy(this.camera.position).sub(this.hitPoint).normalize()
      const normal = mesh.userData.normal
      const dot = normal === undefined ? 0 : this.toCam.dot(normal)
      let visible = dot < 0.1

      if (visible && millerPosition !== undefined) {
        // A wall between the camera and Miller blocks the current room.
        this.toPlayer.copy(this.eye).sub(this.camera.position)
        const distToPlayer = this.toPlayer.length()
        if (distToPlayer > 0.001) {
          this.ray.origin.copy(this.camera.position)
          this.ray.direction.copy(this.toPlayer).multiplyScalar(1 / distToPlayer)
          const hit = this.ray.intersectBox(box, this.hitPoint)
          if (hit !== null) {
            const hitDist = hit.distanceTo(this.camera.position)
            if (hitDist < distToPlayer - 0.05) {
              visible = false
            }
          }
        }
      }

      mesh.visible = visible
    }
  }

  /** Reveal everything (for establishing shot / photo mode). */
  revealAll(): void {
    for (const c of this.ceilings) c.visible = true
    for (const entry of this.walls) entry.mesh.visible = true
    for (const f of this.floorMeshes) f.visible = true
    this.root.traverse((obj) => {
      const mesh = obj as Mesh
      if (mesh.isMesh && mesh.userData?.storey !== undefined) mesh.visible = true
    })
  }
}

/** Standing within a building's walls, give or take a margin. Height does not matter. */
function within(room: Box3, point: Vector3, margin = 0): boolean {
  return point.x >= room.min.x - margin && point.x <= room.max.x + margin && point.z >= room.min.z - margin && point.z <= room.max.z + margin
}
