import { Box3, Camera, Mesh, Object3D, Ray, Vector3 } from 'three'
import { FIRST_FLOOR } from '../world/layout.ts'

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

/**
 * Wall/ceiling/floor culling for the dollhouse camera.
 *
 * Storey changes hide the floor and props of the storey above Miller, hide
 * ceilings, and cull walls by camera angle. A wall between the camera and
 * Miller is also hidden, so a shared wall such as the hall/1A partition does
 * not block the room Miller is standing in.
 */
export class Cutaway {
  private readonly camera: Camera
  private readonly root: Object3D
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

  constructor(camera: Camera, root: Object3D) {
    this.camera = camera
    this.root = root
    root.updateMatrixWorld(true)
    this.collect()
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

  /** Call once per frame, after every world group is attached. */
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

      this.toCam.copy(this.camera.position).sub(mesh.position).normalize()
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
