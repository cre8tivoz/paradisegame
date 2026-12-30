import {
  Box3,
  BoxGeometry,
  Camera,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Ray,
  Vector3,
} from 'three'
import { approach } from '../core/loop.ts'
import { FIRST_CEILING, FIRST_FLOOR, GROUND_LEVEL, LODGE_LEFT, LODGE_RIGHT } from '../world/layout.ts'
import { cutFace, Section, UNCUT } from './section.ts'

type Axis = 'x' | 'z'

interface Building {
  readonly inside: Box3
  /** Finished floor of each storey. */
  readonly floors: readonly [number, number]
  /** Where it is sliced for each storey: level with the ceiling. */
  readonly levels: readonly [number, number]
  /** Everything in it that is not on a wall. */
  readonly rest: Section
  /** Height it is sliced at, on its way to where it should be, and how fast. */
  level: number
  speed: number
}

/** One wall of one storey, with everything that hangs on it. */
interface WallLine {
  readonly storey: 0 | 1
  readonly axis: Axis
  readonly section: Section
  /** The solid boxes it is built from. */
  readonly solids: { readonly box: Box3; readonly casts: boolean }[]
  readonly box: Box3
  /** Which way is outside, for an outside wall. 0 for a wall between rooms. */
  outward: -1 | 0 | 1
  /** The building it belongs to. */
  readonly home: Building | null
  /** Down out of the way. */
  lowered: boolean
  /** World height it is cut off at, on its way to where it should be, and how fast. */
  cut: number
  speed: number
}

/** Furniture that fades out as one when it stands in the way. Follow mode only. */
interface Fader {
  readonly storey: number | undefined
  readonly meshes: Mesh[]
  readonly originals: Material[]
  readonly box: Box3
  opacity: number
}

/** Wide shot of the whole building, or the camera that follows Miller. */
export type CutawayMode = 'overview' | 'follow'

/** The inside of the lodge: in front of the street wall and behind the back wall are outside. */
export const LODGE_INSIDE = new Box3(new Vector3(LODGE_LEFT, -Infinity, -0.25), new Vector3(LODGE_RIGHT, Infinity, 10.75))

export interface CutawayOptions {
  /** The insides of the buildings under this root. */
  readonly interiors?: readonly Box3[]
}

/** How much of a lowered wall is left standing: clear of the skirting, below the sills. */
const STUB = 0.42
/** Every wall is level with the ceiling of the storey being looked into. */
const LEVELS = [3.18, FIRST_CEILING - 0.03] as const
const FLOORS = [GROUND_LEVEL, FIRST_FLOOR] as const

/**
 * How much of the building is left standing.
 *
 * Walls are never blinked off. One that is in the way comes down to a low stub
 * with a solid cut edge, and everything on it (skirting, frames, pictures,
 * curtains, the door) is cut with it. It goes back up once it is out of the way.
 *
 * Follow mode: rooms keep their ceilings, and a wall comes down only when it
 * stands between the camera and Miller. Tall furniture in the way fades.
 *
 * Overview mode is the dollhouse: sliced level at the ceiling of the storey
 * Miller is on, with the walls on the camera's side down and the far ones up.
 *
 * The walls that are seen throw no shadows. Boxes standing in for them do, so
 * the sun only comes in through the windows however much is cut away.
 */
export class Cutaway {
  private readonly camera: Camera
  private readonly root: Object3D
  private readonly walls: { readonly mesh: Mesh; readonly box: Box3 }[] = []
  private readonly ceilings: Mesh[] = []
  private readonly floorMeshes: Mesh[] = []
  private readonly threshold = FIRST_FLOOR - 0.2
  private storey: 0 | 1 = 0
  private readonly ray = new Ray()
  private readonly hitPoint = new Vector3()
  private readonly wallLines: WallLine[] = []
  private readonly furniture: Fader[] = []
  private readonly slabBoxes = new Map<Mesh, Box3>()
  /** The first is the one with the grounds round it. */
  private readonly buildings: readonly Building[]
  /** Things that go with a wall. */
  private readonly onWalls = new Set<Object3D>()
  /** Lamps on flexes: nothing to hang from once the ceiling is off. */
  private readonly hanging: Mesh[] = []
  private readonly lamps: Fader[] = []
  private readonly points = Array.from({ length: 6 }, () => new Vector3())
  private mode: CutawayMode = 'overview'
  private caps: InstancedMesh | null = null
  private stand: InstancedMesh | null = null
  private lids: InstancedMesh | null = null
  private stale = true
  private prepared = false
  /** True on the street, in the yard and on the verandah. Follow mode only. */
  outdoors = false
  /** Shadows for the walls and ceilings, seen or not. */
  readonly shadowCasters = new Group()
  /** The sawn tops of the walls. */
  readonly cutFaces = new Group()

  constructor(camera: Camera, root: Object3D, options: CutawayOptions = {}) {
    this.camera = camera
    this.root = root
    root.updateMatrixWorld(true)
    this.collect()
    this.buildings = (options.interiors ?? [LODGE_INSIDE]).map((inside) => this.survey(inside))
    this.collectLines()
    this.collectRest()
    this.buildStandIns()
    this.settle()
  }

  get currentStorey(): 0 | 1 {
    return this.storey
  }

  /**
   * Have the cut materials made ready before they're needed. Otherwise the first
   * wall to come down holds up the game while the graphics chip builds them all.
   */
  prepare(compile: () => void): void {
    if (this.prepared) return
    this.prepared = true
    const undo = [...this.buildings.map(({ rest }) => rest), ...this.wallLines.map(({ section }) => section)].map((section) => section.dressCut())
    compile()
    for (const back of undo) back()
  }

  /** Walk the scene graph once at load and bucket tagged meshes. */
  private collect(): void {
    this.root.traverse((object) => {
      const mesh = object as Mesh
      if (!mesh.isMesh) return
      switch (mesh.userData.kind as string | undefined) {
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
    for (const mesh of [...this.ceilings, ...this.floorMeshes]) this.slabBoxes.set(mesh, new Box3().setFromObject(mesh))
  }

  /** Find the floors and ceilings of a building. */
  private survey(inside: Box3): Building {
    const center = new Vector3()
    const lodge = inside === LODGE_INSIDE
    let floor = Infinity
    let top = Infinity
    if (!lodge) {
      for (const [mesh, box] of this.slabBoxes) {
        if (!within(inside, box.getCenter(center))) continue
        if (mesh.userData.kind === 'ceiling') top = Math.min(top, box.min.y)
        else floor = Math.min(floor, box.max.y)
      }
    }
    const level = Number.isFinite(top) ? top - 0.03 : UNCUT
    return {
      inside,
      floors: Number.isFinite(floor) ? [floor, FIRST_FLOOR] : FLOORS,
      levels: lodge ? LEVELS : [level, level],
      rest: new Section(),
      level: lodge ? LEVELS[0] : UNCUT,
      speed: 0,
    }
  }

  private homeOf(box: Box3): Building {
    const center = box.getCenter(this.hitPoint)
    return this.buildings.find(({ inside }, i) => i > 0 && within(inside, center, 1.2)) ?? this.buildings[0]!
  }

  setMode(mode: CutawayMode): void {
    if (mode === this.mode) return
    this.mode = mode
    for (const fader of [...this.furniture, ...this.lamps]) if (fader.opacity !== 1) this.setOpacity(fader, 1)
    if (mode === 'follow') {
      for (const building of this.buildings) {
        building.level = UNCUT
        building.speed = 0
        building.rest.cutAt(UNCUT)
      }
    } else {
      this.outdoors = false
      for (const building of this.buildings) {
        building.level = Math.min(building.level, building.levels[this.storey] + 1.2)
        building.speed = 0
        this.slice(building)
      }
    }
  }

  // === Follow mode ===

  /** Once per frame. `focus` is anything else that must stay in view. */
  follow(miller: Vector3, focus: Vector3 | null, delta: number): void {
    this.storey = miller.y >= this.threshold ? 1 : 0
    const camera = this.camera.position
    this.outdoors = !this.buildings.some(({ inside }) => within(inside, miller))
    const outside = this.storey === 0 && this.outdoors
    const above = this.storey + 1

    // From the street the building is whole. Inside, once the camera is up
    // through the ceiling, the house is sliced level there, as in the overview.
    const home = this.buildings.find(({ inside }) => within(inside, miller))
    const ceiling = home?.levels[this.storey] ?? UNCUT
    const open = home !== undefined && camera.y > ceiling + (home.level < UNCUT ? -0.12 : 0.1)
    for (const building of this.buildings) {
      const goal = building === home && open ? ceiling : UNCUT
      if (goal === building.level) continue
      if (goal === UNCUT) {
        building.level = UNCUT
        building.speed = 0
        building.rest.cutAt(UNCUT)
      } else [building.level, building.speed] = settle(Math.min(building.level, goal + 0.6), goal, building.speed, 0.16, delta)
    }

    for (const mesh of [...this.ceilings, ...this.floorMeshes]) {
      const overhead = mesh.userData.kind === 'ceiling' ? mesh.userData.storey === this.storey : mesh.userData.storey === above
      mesh.visible = overhead ? outside || !open : outside || (mesh.userData.storey ?? 0) <= this.storey
    }
    this.root.traverse((object) => {
      const { kind, storey } = object.userData as { kind?: string; storey?: number }
      if (storey === undefined || kind === 'wall' || kind === 'ceiling' || kind === 'floor' || this.onWalls.has(object)) return
      if ((object as Mesh).isMesh) object.visible = storey <= this.storey || outside
    })
    for (const mesh of this.hanging) mesh.visible &&= !open
    if (!open) for (const mesh of this.hanging) if (mesh.userData.storey === undefined) mesh.visible = true
    if (home !== undefined && open) {
      home.rest.cutAt(home.level)
      for (const mesh of this.ceilings) if (mesh.userData.storey === this.storey) mesh.visible = false
    }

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
        this.cutLine(line, -UNCUT)
        continue
      }
      line.lowered = this.separates(line, miller) || this.points.some((point) => this.blocks(line.box, point, 0.12))
      this.move(line, line.lowered ? this.stub(line) : (line.home?.level ?? UNCUT), delta)
    }
    for (const item of this.furniture) {
      if (item.storey === above && !outside) continue
      this.fade(item, this.blocks(item.box, this.points[0]!, 0.3) || this.blocks(item.box, this.points[1]!, 0.3), delta)
    }
    // A shade in front of his face goes too.
    if (!open) for (const lamp of this.lamps) if (lamp.storey !== above || outside) this.fade(lamp, this.blocks(lamp.box, this.points[1]!, 0.3) || this.blocks(lamp.box, this.points[0]!, 0.3), delta)
    this.refresh()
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

  // === Overview mode ===

  /** Once per frame. `delta` 0 or left out goes straight to the end. */
  update(miller: Vector3, delta = Infinity): void {
    this.storey = miller.y >= this.threshold ? 1 : 0
    for (const building of this.buildings) {
      const shut = building !== this.buildings[0] && !within(building.inside, miller)
      const goal = shut ? this.nextDoor(building, miller) : building.levels[this.storey]
      if (building.level === goal) continue
      // Down from the roof, not from the sky.
      const top = building.levels[1] + 6
      const from = Math.min(building.level, top)
      const next = settle(from, Math.min(goal, top), building.speed, shut ? 0.5 : 0.24, delta)
      building.speed = next[1]
      building.level = goal === UNCUT && next[0] >= top ? UNCUT : next[0]
      this.slice(building)
    }

    this.camera.updateMatrixWorld()
    // The way the camera faces, flat on the ground.
    const view = this.camera.getWorldDirection(this.hitPoint)
    const flat = Math.max(0.001, Math.hypot(view.x, view.z))
    const facing = { x: view.x / flat, z: view.z / flat }
    for (const line of this.wallLines) {
      const level = line.home?.level ?? UNCUT
      if (line.home !== this.buildings[0] && (line.home === null || !within(line.home.inside, miller))) {
        line.lowered = false
        this.cutLine(line, level > line.box.max.y ? UNCUT : level)
        continue
      }
      if (line.storey > this.storey) {
        this.cutLine(line, Math.min(level, line.cut))
        continue
      }
      line.lowered = line.storey === this.storey && this.inTheWay(line, facing, miller)
      this.move(line, line.lowered ? this.stub(line) : level, delta)
    }
    this.refresh()
  }

  /** A building he is not in stays whole, unless it stands in front of the picture. */
  private nextDoor({ inside, floors, level }: Building, miller: Vector3): number {
    const camera = this.camera.position
    const x = (inside.min.x + inside.max.x) / 2
    const z = (inside.min.z + inside.max.z) / 2
    // How far along the line of sight it is, and how far off to the side.
    const [dx, dz] = [miller.x - camera.x, miller.z - camera.z]
    const reach = Math.max(1, Math.hypot(dx, dz))
    const along = ((x - camera.x) * dx + (z - camera.z) * dz) / reach
    const aside = Math.abs((x - camera.x) * dz - (z - camera.z) * dx) / reach
    const low = level < UNCUT
    return along < reach - (low ? 4 : 7) && aside < (low ? 17 : 14) ? floors[0] + STUB : UNCUT
  }

  /** Is this one of the walls on the camera's side? Holds its answer near the turning point. */
  private inTheWay(line: WallLine, facing: { x: number; z: number }, miller: Vector3): boolean {
    const towards = facing[line.axis]
    if (line.outward !== 0) return towards * line.outward < (line.lowered ? -0.16 : -0.24)
    if (line.home === null) return false
    const room = line.home.inside
    // Almost edge on, it hides next to nothing.
    if (Math.abs(towards) < (line.lowered ? 0.26 : 0.36)) return false
    // Walls beyond Miller are the back of the room he is in: they stay. With
    // him outside, the middle of the house stands in for him.
    const inside = within(room, miller)
    const at = inside ? miller[line.axis] : (room.min[line.axis] + room.max[line.axis]) / 2
    const plane = (line.box.min[line.axis] + line.box.max[line.axis]) / 2
    return (plane - at) * Math.sign(towards) < (line.lowered ? 0.25 : -0.05)
  }

  /** Slice everything that is not on a wall. */
  private slice(building: Building): void {
    building.rest.cutAt(building.level)
    if (building.level === UNCUT) return
    // A roof on its way off is seen going. Once it is off, nothing hangs from it.
    if (building.level <= building.levels[this.storey]) for (const mesh of this.ceilings) if (this.homeOf(this.slabBoxes.get(mesh)!) === building) mesh.visible = false
    for (const mesh of this.hanging) mesh.visible = false
  }

  // === Moving walls ===

  private stub(line: WallLine): number {
    return (line.home?.floors ?? FLOORS)[line.storey] + STUB
  }

  /** Bring a wall towards a height. */
  private move(line: WallLine, goal: number, delta: number): void {
    const top = line.box.max.y
    // Uncut is only as far as the top of it.
    const from = Math.min(Math.max(line.cut, line.box.min.y), top + 0.01)
    const to = Math.min(goal, top + 0.01)
    if (from === to) {
      line.speed = 0
      this.cutLine(line, to >= top + 0.01 ? UNCUT : to)
      return
    }
    const [next, speed] = settle(from, to, line.speed, 0.2, delta)
    line.speed = speed
    this.cutLine(line, next >= top + 0.01 ? UNCUT : next)
  }

  private cutLine(line: WallLine, height: number): void {
    if (line.cut === height) return
    line.cut = height
    line.section.cutAt(height)
    this.stale = true
  }

  /** Put the sawn tops and the shadows where the walls now end. */
  private refresh(): void {
    if (!this.stale) return
    this.stale = false
    const overview = this.mode === 'overview'
    let cap = 0
    let stand = 0
    for (const line of this.wallLines) {
      for (const { box, casts } of line.solids) {
        const height = line.cut
        const sawn = height > box.min.y + 0.004 && height < box.max.y - 0.004
        if (sawn) this.caps!.setMatrixAt(cap++, spread(box, height + 0.001, height + 1.001))
        if (!casts) continue
        const top = overview ? Math.min(height, box.max.y) : box.max.y
        if (top > box.min.y + 0.01) this.stand!.setMatrixAt(stand++, spread(box, box.min.y, top))
      }
    }
    if (this.caps !== null) {
      this.caps.count = cap
      this.caps.visible = cap > 0
      this.caps.instanceMatrix.needsUpdate = true
    }
    if (this.stand !== null) {
      this.stand.count = stand
      this.stand.instanceMatrix.needsUpdate = true
    }
    if (this.lids !== null) this.lids.visible = !overview
  }

  private fade(fader: Fader, hidden: boolean, delta: number): void {
    if (!hidden && fader.opacity === 1) return
    let opacity = approach(fader.opacity, hidden ? 0 : 1, 9, delta)
    if (Math.abs(opacity - (hidden ? 0 : 1)) < 0.03) opacity = hidden ? 0 : 1
    this.setOpacity(fader, opacity)
  }

  private setOpacity(fader: Fader, opacity: number): void {
    fader.opacity = opacity
    fader.meshes.forEach((mesh, i) => {
      const original = fader.originals[i]!
      mesh.visible = opacity > 0
      if (opacity === 1) {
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

  // === Sorting the house out, once ===

  /** Group wall pieces by the line they stand on. */
  private collectLines(): void {
    const center = new Vector3()
    // The built walls first, then the paper and mouldings that go on them.
    const sorted = [...this.walls].sort((a, b) => Number(b.mesh.userData.solid === true && b.mesh.castShadow) - Number(a.mesh.userData.solid === true && a.mesh.castShadow))
    for (const { mesh, box } of sorted) {
      const normal = mesh.userData.normal as Vector3 | undefined
      const axis: Axis = normal !== undefined && Math.abs(normal.x) > Math.abs(normal.z) ? 'x' : 'z'
      const storey = (mesh.userData.storey as 0 | 1 | undefined) ?? 0
      box.getCenter(center)
      // Two buildings on the one street line are still two walls.
      const near = this.buildings.find(({ inside }) => within(inside, center, 1.2)) ?? null
      const room = near?.inside ?? null
      const outward = room === null ? 0 : center[axis] < room.min[axis] + 0.32 ? -1 : center[axis] > room.max[axis] - 0.32 ? 1 : 0
      // Walls out in the open, like the ones either side of the front steps, belong to nothing.
      const home = near !== null && (outward !== 0 || within(near.inside, center, 0.2)) ? near : null
      let line = this.wallLines.find(
        (other) =>
          other.home === home &&
          other.axis === axis &&
          other.storey === storey &&
          (outward !== 0
            ? other.outward === outward
            : other.outward === 0 && Math.min(other.box.max[axis], box.max[axis]) - Math.max(other.box.min[axis], box.min[axis]) > -0.06),
      )
      if (line === undefined) {
        line = { storey, axis, section: new Section(), solids: [], box: new Box3(), outward, home, lowered: false, cut: UNCUT, speed: 0 }
        this.wallLines.push(line)
      }
      line.section.add(mesh, box.min.y, box.max.y)
      line.box.union(box)
      if (mesh.userData.solid === true) line.solids.push({ box, casts: mesh.castShadow })
      // Its stand-in throws the shadow.
      if (mesh.userData.solid === true) mesh.castShadow = false
    }
    // Sheds, cheek walls and the like stay as they are.
    for (const line of this.wallLines) if (line.home === null) line.solids.length = 0
  }

  /** Skirting and pictures go with their wall. Tall furniture fades. Everything can be sliced. */
  private collectRest(): void {
    const size = new Vector3()
    const center = new Vector3()
    for (const [mesh, box] of this.slabBoxes) this.homeOf(box).rest.add(mesh, box.min.y, box.max.y)
    const units = new Map<Object3D, Fader>()
    this.root.traverse((object) => {
      const mesh = object as Mesh
      const kind = mesh.userData?.kind as string | undefined
      if (!mesh.isMesh || kind === 'wall' || kind === 'ceiling' || kind === 'floor' || kind === 'proxy' || kind === 'scenery') return
      if (!Array.isArray(mesh.material) && !mesh.material.visible) return
      const box = new Box3().setFromObject(mesh)
      const storey = mesh.userData.storey as number | undefined
      box.getSize(size)
      if (mesh.parent?.name.includes('pendant') === true) {
        this.hanging.push(mesh)
        let lamp = this.lamps.find(({ meshes }) => meshes[0]!.parent === mesh.parent)
        if (lamp === undefined) this.lamps.push((lamp = { storey, meshes: [], originals: [], box: new Box3(), opacity: 1 }))
        lamp.meshes.push(mesh)
        lamp.originals.push(mesh.material as Material)
        lamp.box.union(box)
        return
      }
      // Skirting, frames, pictures and curtains go with the wall they hang on.
      const host = this.wallLines.find((line) => {
        if (storey !== undefined && line.storey !== storey) return false
        const { axis } = line
        const other = axis === 'x' ? 'z' : 'x'
        // An awning sticks out a long way, but it only has the wall to hold it up.
        const awning = line.outward !== 0 && box.min.y > line.box.min.y + 1.8 && line.outward * (box.getCenter(center)[axis] - line.box.getCenter(this.hitPoint)[axis]) > 0.1
        return (
          size[axis] < (awning ? 1.9 : 0.4) &&
          (awning || size.y + size[other] > size[axis] * 1.5) &&
          box.min[axis] < line.box.max[axis] + 0.1 &&
          box.max[axis] > line.box.min[axis] - 0.1 &&
          box.min[other] > line.box.min[other] - 0.15 &&
          box.max[other] < line.box.max[other] + 0.15 &&
          box.max.y < line.box.max.y + 0.3 &&
          box.min.y > line.box.min.y - 0.3
        )
      })
      if (host !== undefined) {
        this.onWalls.add(mesh)
        host.section.add(mesh, box.min.y, box.max.y, storey === undefined)
        return
      }
      // Something its owner has hidden is its owner's business, but it still has a floor.
      if (mesh.visible || storey !== undefined) {
        // The underside of the storey above goes with the storey above.
        const bottom = storey === 1 && (box.min.y > FIRST_FLOOR - 0.5 || within(this.buildings[0]!.inside, box.getCenter(center))) ? Math.max(box.min.y, LEVELS[0]) : box.min.y
        this.homeOf(box).rest.add(mesh, bottom, Math.max(bottom, box.max.y), storey === undefined || !mesh.visible)
      }
      if (Array.isArray(mesh.material)) return
      const parent = mesh.parent
      // Without it the stairs would hang in the air.
      if (parent?.name === 'flight.under') return
      const small = parent !== null && parent.name !== '' && new Box3().setFromObject(parent).getSize(center).length() < 3.6
      const owner = small ? parent : mesh
      let unit = units.get(owner)
      if (unit === undefined) {
        unit = { storey, meshes: [], originals: [], box: new Box3(), opacity: 1 }
        units.set(owner, unit)
      }
      unit.meshes.push(mesh)
      unit.originals.push(mesh.material)
      unit.box.union(box)
    })
    for (const unit of units.values()) {
      // Beds and tables are too low to block the view.
      if (unit.box.getSize(size).y > 1.3) this.furniture.push(unit)
    }
  }

  private buildStandIns(): void {
    this.shadowCasters.name = 'shadow-casters'
    this.cutFaces.name = 'cut-faces'
    const boxes = this.wallLines.flatMap((line) => line.solids)
    const unseen = new MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    const instanced = (count: number, material: Material, geometry: BoxGeometry | PlaneGeometry): InstancedMesh | null => {
      if (count === 0) return null
      const mesh = new InstancedMesh(geometry, material, count)
      // It is spread over the whole house.
      mesh.frustumCulled = false
      return mesh
    }
    const block = (): BoxGeometry => new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)

    this.caps = instanced(boxes.length, cutFace, new PlaneGeometry(1, 1).rotateX(-Math.PI / 2))
    if (this.caps !== null) {
      this.caps.receiveShadow = true
      this.cutFaces.add(this.caps)
    }
    this.stand = instanced(boxes.filter((solid) => solid.casts).length, unseen, block())
    const slabs = [...this.slabBoxes].filter(([mesh, box]) => mesh.castShadow && box.max.y > GROUND_LEVEL - 0.3)
    this.lids = instanced(slabs.length, unseen, block())
    slabs.forEach(([mesh, box], i) => {
      mesh.castShadow = false
      this.lids!.setMatrixAt(i, spread(box, box.min.y, box.max.y))
    })
    for (const mesh of [this.stand, this.lids]) {
      if (mesh === null) continue
      mesh.castShadow = true
      this.shadowCasters.add(mesh)
    }
  }

  /** As it is before anybody has moved. */
  private settle(): void {
    for (const building of this.buildings) this.slice(building)
    for (const line of this.wallLines) this.cutLine(line, line.home?.level ?? UNCUT)
    this.refresh()
  }
}

const matrix = new Matrix4()
const at = new Vector3()
const scale = new Vector3()
const upright = new Quaternion()

/** A unit block, standing on its base, stretched over the plan of a box. */
function spread(box: Box3, bottom: number, top: number): Matrix4 {
  at.set((box.min.x + box.max.x) / 2, bottom, (box.min.z + box.max.z) / 2)
  scale.set(box.max.x - box.min.x, top - bottom, box.max.z - box.min.z)
  return matrix.compose(at, upright, scale)
}

/**
 * Move towards a height and stop dead on it: from rest it gathers speed, and it
 * is at rest again when it lands. Change its mind halfway and it carries its
 * speed into the turn, so nothing ever jumps. Returns the height and the speed.
 */
function settle(from: number, to: number, speed: number, time: number, delta: number): [number, number] {
  if (!Number.isFinite(delta)) return [to, 0]
  const omega = 2 / time
  const decay = Math.exp(-omega * delta)
  const gap = from - to
  const pull = (speed + omega * gap) * delta
  const next = to + (gap + pull) * decay
  const slowed = (speed - omega * pull) * decay
  // Close enough, or past it.
  if ((Math.abs(next - to) < 0.004 && Math.abs(slowed) < 0.05) || (next - to) * gap < 0) return [to, 0]
  return [next, slowed]
}

/** Standing within a building's walls, give or take a margin. Height does not matter. */
function within(room: Box3, point: Vector3, margin = 0): boolean {
  return point.x >= room.min.x - margin && point.x <= room.max.x + margin && point.z >= room.min.z - margin && point.z <= room.max.z + margin
}
