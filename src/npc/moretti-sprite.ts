import { Box3, MathUtils, Vector3 } from 'three'
import { PLAYER } from '../core/config.ts'
import type { CollisionSolver } from '../world/collision.ts'
import { createHitProxy } from '../world/hitProxy.ts'
import type { Billboard } from '../sprites/billboard.ts'

/**
 * Constable Moretti as a sprite, with the follow and bag logic from
 * src/npc/moretti.ts. That module loads the missing moretti.glb and stays
 * unused; this controller drives the existing sprite sheet instead.
 */

export type MorettiState = 'waiting' | 'following' | 'approaching' | 'bagging'

/** Waits near the tape until Miller walks past. */
export const MORETTI_SPAWN = new Vector3(2.2, -0.72, -1.9)
const SPAWN_YAW = Math.PI

/** How close Miller has to get before Moretti falls in behind. */
const PICKUP = 4.5
const CRUMB_SPACING = 0.36
const CRUMB_LIMIT = 200
const STANDOFF = 2.0
const YIELD = 1.35
const WALK_SPEED = 2.45
const TURN_RATE = 6.5
const ARRIVE = 0.12
const BAG_RANGE = 0.85
const BAG_HOLD = 1.1
const BAG_DOWN = 0.7
const BAG_UP = 0.7
const STAND_HEIGHT = 1.82
const GIRTH = 0.28
const STRIDE = 0.72

export class MorettiSprite {
  readonly billboard: Billboard
  readonly hitProxy: ReturnType<typeof createHitProxy>
  /** One dynamic box, empty while he moves so he cannot trap Miller. */
  readonly solids: Box3[] = [new Box3()]
  readonly position = MORETTI_SPAWN.clone()
  onBagged: ((objectId: string) => void) | undefined = undefined

  private readonly solver: CollisionSolver
  private stateValue: MorettiState = 'waiting'
  private yaw = SPAWN_YAW
  private elapsed = 0
  private stridePhase = 0

  private readonly crumbs: Vector3[] = []
  private readonly lastCrumb = new Vector3()
  private hasCrumbed = false

  private readonly bagTarget = new Vector3()
  private readonly route: Vector3[] = []
  private bagObjectId: string | undefined = undefined
  private bagTimer = 0
  private stalled = 0
  private approachTime = 0

  private readonly step = new Vector3()
  private readonly scratch = new Vector3()
  private readonly before = new Vector3()
  private readonly goalPoint = new Vector3()

  constructor(billboard: Billboard, solver: CollisionSolver) {
    this.billboard = billboard
    this.solver = solver
    billboard.root.name = 'moretti'
    billboard.facing = SPAWN_YAW
    billboard.setPosition(MORETTI_SPAWN.x, MORETTI_SPAWN.y, MORETTI_SPAWN.z)
    billboard.setPose(0, 0)
    // Generous proxy parented to the root, so it follows him.
    this.hitProxy = createHitProxy('moretti', [1.0, 2.0, 0.9], [0, 1.0, 0], 0, billboard.root)
    this.setSolid(true)
  }

  get state(): MorettiState {
    return this.stateValue
  }

  get hasJoined(): boolean {
    return this.stateValue !== 'waiting'
  }

  get isBusy(): boolean {
    return this.stateValue === 'approaching' || this.stateValue === 'bagging'
  }

  /** Call Moretti over to bag something. Approach from Miller's feet. */
  sendTo(target: Vector3, approachFrom: Vector3, objectId: string): void {
    this.bagTarget.copy(target)
    this.route.length = 0
    for (const crumb of this.crumbs) {
      this.route.push(crumb.clone())
    }
    this.route.push(approachFrom.clone())
    this.bagObjectId = objectId
    this.bagTimer = 0
    this.stalled = 0
    this.approachTime = 0
    this.stateValue = 'approaching'
  }

  update(delta: number, playerFeet: Vector3): void {
    this.elapsed += delta
    let moved = 0

    if (this.stateValue === 'waiting') {
      if (playerFeet.distanceTo(this.position) < PICKUP) {
        this.crumbs.length = 0
        this.lastCrumb.copy(playerFeet)
        this.hasCrumbed = true
        this.stateValue = 'following'
      }
    }

    if (this.stateValue !== 'waiting') {
      if (!this.hasCrumbed || playerFeet.distanceTo(this.lastCrumb) >= CRUMB_SPACING) {
        this.crumbs.push(playerFeet.clone())
        this.lastCrumb.copy(playerFeet)
        this.hasCrumbed = true
        if (this.crumbs.length > CRUMB_LIMIT) {
          this.crumbs.shift()
        }
      }
    }

    if (this.stateValue === 'approaching') {
      this.rejoin(this.route)
      this.approachTime += delta
      const goal = this.route[0]
      const gap = Math.hypot(this.bagTarget.x - this.position.x, this.bagTarget.z - this.position.z)
      if (goal !== undefined) {
        moved = this.walkToward(goal, delta)
        if (Math.hypot(goal.x - this.position.x, goal.z - this.position.z) < ARRIVE) {
          this.route.shift()
        }
      }
      this.stalled = moved > 1e-4 ? 0 : this.stalled + delta
      if (
        this.route.length === 0 ||
        (this.stalled > 1.2 && gap < BAG_RANGE * 3) ||
        this.stalled > 2.5 ||
        this.approachTime > 14
      ) {
        this.stateValue = 'bagging'
        this.bagTimer = 0
      }
    } else if (this.stateValue === 'bagging') {
      this.bagTimer += delta
      const holdEnd = BAG_DOWN + BAG_HOLD
      const total = holdEnd + BAG_UP
      const crouch = this.bagTimer < BAG_DOWN
        ? smoothstep(this.bagTimer / BAG_DOWN)
        : this.bagTimer < holdEnd
          ? 1
          : 1 - smoothstep((this.bagTimer - holdEnd) / BAG_UP)
      this.yaw = turnToward(
        this.yaw,
        Math.atan2(this.bagTarget.x - this.position.x, this.bagTarget.z - this.position.z),
        TURN_RATE * delta,
      )
      this.billboard.setPose(0, crouch)
      if (this.bagTimer >= total) {
        this.billboard.setPose(0, 0)
        const done = this.bagObjectId
        this.bagObjectId = undefined
        this.stateValue = 'following'
        this.crumbs.length = 0
        this.hasCrumbed = false
        const dx = playerFeet.x - this.position.x
        const dz = playerFeet.z - this.position.z
        if (Math.hypot(dx, dz) > 1e-4) {
          this.yaw = Math.atan2(dx, dz)
          this.billboard.facing = this.yaw
        }
        if (done !== undefined) {
          this.onBagged?.(done)
        }
      }
    } else if (this.stateValue === 'following' && playerFeet.distanceTo(this.position) < YIELD) {
      this.step.set(this.position.x - playerFeet.x, 0, this.position.z - playerFeet.z)
      if (this.step.lengthSq() < 1e-6) {
        this.step.set(0, 0, 1)
      }
      this.goalPoint.copy(this.position).addScaledVector(this.step.normalize(), YIELD)
      this.goalPoint.y = this.position.y
      moved = this.walkToward(this.goalPoint, delta)
    } else if (this.stateValue === 'following') {
      this.rejoin(this.crumbs)
      const goal = this.crumbs[0]
      if (goal !== undefined) {
        const toGoal = Math.hypot(goal.x - this.position.x, goal.z - this.position.z)
        const remaining = toGoal + (this.crumbs.length - 1) * CRUMB_SPACING
        if (remaining > STANDOFF) {
          moved = this.walkToward(goal, delta)
        }
        if (toGoal < ARRIVE) {
          this.crumbs.shift()
        }
      }
    }

    if (this.stateValue !== 'bagging') {
      if (moved > 1e-4) {
        this.stridePhase += (moved / STRIDE) * Math.PI
        this.billboard.setPose(Math.abs(Math.sin(this.stridePhase)) * 0.035, 0)
      } else {
        this.stridePhase = 0
        this.billboard.setPose(0, 0)
        if (this.stateValue === 'following' && playerFeet.distanceTo(this.position) < 3.2) {
          this.yaw = turnToward(
            this.yaw,
            Math.atan2(playerFeet.x - this.position.x, playerFeet.z - this.position.z),
            2.6 * delta,
          )
        }
      }
    }

    this.billboard.facing = this.yaw
    this.billboard.setPosition(this.position.x, this.position.y, this.position.z)
    this.setSolid(moved <= 1e-4)
  }

  private setSolid(present: boolean): void {
    if (!present) {
      this.solids[0].makeEmpty()
      return
    }
    this.solids[0].min.set(this.position.x - GIRTH, this.position.y, this.position.z - GIRTH)
    this.solids[0].max.set(this.position.x + GIRTH, this.position.y + STAND_HEIGHT, this.position.z + GIRTH)
  }

  private rejoin(trail: Vector3[]): void {
    if (trail.length < 2) {
      return
    }
    let best = 0
    let bestDistance = Infinity
    for (let i = 0; i < trail.length; i += 1) {
      const d = trail[i].distanceToSquared(this.position)
      if (d < bestDistance) {
        bestDistance = d
        best = i
      }
    }
    if (best > 0) {
      trail.splice(0, best)
    }
  }

  private walkToward(goal: Vector3, delta: number): number {
    this.step.set(goal.x - this.position.x, 0, goal.z - this.position.z)
    const distance = this.step.length()
    if (distance < 1e-4) {
      return 0
    }
    const travel = Math.min(WALK_SPEED * delta, distance)
    this.step.multiplyScalar(travel / distance)

    this.setSolid(false)
    this.before.copy(this.position)
    this.scratch.copy(this.position).add(this.step)
    const resolved = this.solver.resolve(this.position, this.scratch, GIRTH)
    const moved = Math.hypot(resolved.x - this.before.x, resolved.z - this.before.z)
    this.position.copy(resolved)
    this.billboard.root.position.copy(this.position)

    if (moved > 1e-4) {
      this.yaw = turnToward(
        this.yaw,
        Math.atan2(resolved.x - this.before.x, resolved.z - this.before.z),
        TURN_RATE * delta,
      )
    }
    return moved
  }
}

function turnToward(from: number, to: number, maxStep: number): number {
  let diff = (to - from) % (Math.PI * 2)
  if (diff > Math.PI) {
    diff -= Math.PI * 2
  }
  if (diff < -Math.PI) {
    diff += Math.PI * 2
  }
  return from + MathUtils.clamp(diff, -maxStep, maxStep)
}

function smoothstep(t: number): number {
  const x = MathUtils.clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

export const MORETTI_RADIUS = PLAYER.radius
