import * as THREE from 'three'
import { PLAYER } from '../core/config.ts'
import type { Surface } from '../core/events.ts'
import type { Billboard } from '../sprites/billboard.ts'
import type { CollisionSolver } from '../world/collision.ts'

/**
 * Player — Miller on the real walkable floors.
 *
 * Click-to-move: the game picks a point on a walkable surface and calls
 * `moveTo`. Each frame the player walks toward it in small steps, resolving
 * every step against the shared collision solver. Feet height is the floor
 * height, so stairs and the first floor work.
 */
export class Player {
  readonly root: THREE.Group
  readonly billboard: Billboard
  /** Feet position in world space. `y` is the real floor height. */
  readonly position = new THREE.Vector3()
  facing = 0
  /** Set from the IsoCamera each frame. */
  cameraYaw = 0
  /** Current horizontal speed in metres per second. */
  speed = 0
  /** Surface under the feet, from the collision solver. */
  surface: Surface = 'bitumen'

  private solver: CollisionSolver | null = null
  private hasTarget = false
  private readonly target = new THREE.Vector2()
  private blockedFrames = 0
  private readonly scratch = new THREE.Vector3()

  constructor(billboard: Billboard) {
    this.billboard = billboard
    this.root = billboard.root
  }

  setSolver(solver: CollisionSolver): void {
    this.solver = solver
  }

  spawn(x: number, y: number, z: number, facing: number): void {
    const ground = this.solver?.groundAt(x, z, y)
    this.position.set(x, ground?.y ?? y, z)
    this.surface = ground?.surface ?? 'bitumen'
    this.facing = facing
    this.cameraYaw = facing
    this.speed = 0
    this.hasTarget = false
    this.blockedFrames = 0
    this.billboard.facing = facing
    this.syncBillboard()
  }

  /** Walk toward a floor point. The collision solver decides where Miller stops. */
  moveTo(x: number, z: number): void {
    this.target.set(x, z)
    this.hasTarget = true
    this.blockedFrames = 0
  }

  get isMoving(): boolean {
    return this.hasTarget
  }

  get targetX(): number {
    return this.target.x
  }

  get targetZ(): number {
    return this.target.y
  }

  stop(): void {
    this.hasTarget = false
    this.speed = 0
  }

  update(delta: number, speed = PLAYER.walkSpeed): void {
    const solver = this.solver
    if (solver === null) {
      this.speed = 0
      this.syncBillboard()
      return
    }

    if (!this.hasTarget) {
      const ground = solver.groundAt(this.position.x, this.position.z, this.position.y)
      if (ground !== undefined) {
        this.position.y = ground.y
        this.surface = ground.surface
      }
      this.speed = 0
      this.syncBillboard()
      return
    }

    const dx = this.target.x - this.position.x
    const dz = this.target.y - this.position.z
    const dist = Math.hypot(dx, dz)
    if (dist < 0.06) {
      this.hasTarget = false
      this.speed = 0
      this.syncBillboard()
      return
    }

    const dirX = dx / dist
    const dirZ = dz / dist
    const beforeX = this.position.x
    const beforeZ = this.position.z
    let left = Math.min(speed * delta, dist)
    const maxStep = 0.07

    // Small steps so no frame tunnels through a wall or skips a stair riser.
    for (let i = 0; i < 8 && left > 1e-5; i += 1) {
      const step = Math.min(maxStep, left)
      this.scratch.set(
        this.position.x + dirX * step,
        this.position.y,
        this.position.z + dirZ * step,
      )
      const resolved = solver.resolve(this.position, this.scratch, PLAYER.radius)
      const moved = Math.hypot(resolved.x - this.position.x, resolved.z - this.position.z)
      this.position.copy(resolved)
      left -= step
      if (moved < 1e-4) {
        break
      }
    }

    const movedXZ = Math.hypot(this.position.x - beforeX, this.position.z - beforeZ)
    if (movedXZ > 0.0005) {
      this.facing = Math.atan2(this.position.x - beforeX, this.position.z - beforeZ)
      this.billboard.facing = this.facing
      this.blockedFrames = 0
      this.speed = movedXZ / Math.max(delta, 1e-4)
      const ground = solver.groundAt(this.position.x, this.position.z, this.position.y)
      if (ground !== undefined) {
        this.position.y = ground.y
        this.surface = ground.surface
      }
    } else {
      this.blockedFrames += 1
      this.speed = 0
      if (this.blockedFrames >= 3) {
        // Straight route blocked: stop at the nearest reachable point.
        this.hasTarget = false
      }
    }

    if (Math.hypot(this.target.x - this.position.x, this.target.y - this.position.z) < 0.07) {
      this.hasTarget = false
      this.speed = 0
    }

    this.syncBillboard()
  }

  private syncBillboard(): void {
    this.billboard.setPosition(this.position.x, this.position.y, this.position.z)
    this.billboard.update(this.cameraYaw)
  }
}
