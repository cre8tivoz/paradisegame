import * as THREE from 'three'
import { approach } from '../core/loop.ts'

/**
 * The game camera.
 *
 * Up close it follows Miller from behind and above, turns all the way round,
 * and moves in on whatever he is examining or whoever he is talking to.
 * Zoomed right out it settles into the dollhouse view of the whole building.
 */

export interface IsoCameraConfig {
  azimuth: number // radians, orbit around Y
  polar: number // radians from +Y down
  distance: number
  target: THREE.Vector3
  minDistance: number
  maxDistance: number
  /** Left out, the camera turns freely all the way round. */
  azimuthClamp?: [number, number]
  polarClamp: [number, number]
  sensitivity: number
  dollySpeed: number
  /** Below the first distance the camera follows Miller; past the second it holds the overview. */
  overview: [number, number]
}

/** How much higher the camera sits once it is all the way out. */
const OVERVIEW_LIFT = Math.PI * 0.1

/** The original wide shot of the lodge. */
export const LODGE_OVERVIEW = { azimuth: Math.PI * 1.05, polar: Math.PI * 0.3 + OVERVIEW_LIFT, distance: 26 } as const

const DEFAULT: IsoCameraConfig = {
  azimuth: LODGE_OVERVIEW.azimuth,
  polar: Math.PI * 0.4,
  distance: 4.4,
  target: new THREE.Vector3(0, 0, 4),
  minDistance: 2.4,
  maxDistance: 60,
  polarClamp: [Math.PI * 0.12, Math.PI * 0.47],
  sensitivity: 0.004,
  dollySpeed: 0.9,
  overview: [13, 20],
}

/** Height of the point the camera looks at, up from Miller's feet. */
const CHEST = 1.3
const FOCUS_POLAR = Math.PI * 0.39

export interface CameraFocus {
  /** What to look at. */
  readonly point: THREE.Vector3
  /** Heading from Miller to it. The camera comes round to one side of this. */
  readonly heading: number
  readonly distance: number
  /** From straight up, down. Past a right angle it looks up at things. */
  readonly polar?: number
  /** How far round to one side. */
  readonly swing?: number
}

export class IsoCamera {
  readonly camera: THREE.PerspectiveCamera
  private readonly cfg: IsoCameraConfig
  private dragging = false
  private lastX = 0
  private lastY = 0
  private sinceDrag = 99
  private easeTo: number | null = null

  private placed = false
  private readonly lastFeet = new THREE.Vector3()
  private readonly chest = new THREE.Vector3()
  private focus: CameraFocus | null = null
  /** Only the follow camera tips up into the overview. Chapter 2 does not. */
  private wide = 0
  private focusAmount = 0
  private readonly focusPoint = new THREE.Vector3()
  private focusAzimuth = 0
  private focusDistance = 2
  private focusPolar = FOCUS_POLAR
  /** Where the last four are gliding to. */
  private readonly goal = { point: new THREE.Vector3(), azimuth: 0, distance: 2, polar: FOCUS_POLAR }
  private readonly look = new THREE.Vector3()

  constructor(aspect: number, cfg: Partial<IsoCameraConfig> = {}) {
    this.cfg = { ...DEFAULT, ...cfg, target: (cfg.target ?? DEFAULT.target).clone() }
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 260)
    this.apply()
  }

  /** Where the camera looks. */
  get target(): THREE.Vector3 {
    return this.cfg.target
  }

  setTarget(x: number, y: number, z: number): void {
    this.cfg.target.set(x, y, z)
  }

  /** 0 following Miller, 1 fully in the overview. */
  get overviewAmount(): number {
    return THREE.MathUtils.smoothstep(this.cfg.distance, this.cfg.overview[0], this.cfg.overview[1])
  }

  /** Jump straight to a view. */
  setView(view: { azimuth: number; polar: number; distance: number }): void {
    this.cfg.azimuth = view.azimuth
    this.cfg.polar = view.polar
    this.cfg.distance = view.distance
    this.easeTo = null
    this.focusAmount = 0
    this.placed = false
    this.wide = this.overviewAmount
    this.apply()
  }

  /** Glide to a distance. Any zoom by the player takes over. */
  easeDistance(distance: number): void {
    this.easeTo = distance
  }

  setFocus(focus: CameraFocus | null): void {
    if (focus !== null && (this.focus === null || focus.point.distanceTo(this.goal.point) > 1)) {
      // Come round whichever side is the shorter swing.
      const behind = focus.heading + Math.PI
      const swing = focus.swing ?? 0.95
      const a = nearestAngle(this.cfg.azimuth, behind + swing)
      const b = nearestAngle(this.cfg.azimuth, behind - swing)
      const { goal } = this
      goal.azimuth = this.clampAzimuth(Math.abs(a - this.cfg.azimuth) < Math.abs(b - this.cfg.azimuth) ? a : b)
      goal.point.copy(focus.point)
      goal.distance = focus.distance
      goal.polar = focus.polar ?? FOCUS_POLAR
      // Already in on something: glide from there. Otherwise start at the goal.
      if (this.focusAmount < 0.05) this.glide(1)
    }
    this.focus = focus
  }

  get isFocused(): boolean {
    return this.focus !== null
  }

  /**
   * Track Miller for one frame.
   * @param feet Miller's position.
   * @param overview Where to look when zoomed right out.
   * @param steer Sideways input, -1 to 1. Walking sideways brings the camera round.
   */
  follow(feet: THREE.Vector3, overview: THREE.Vector3, delta: number, steer = 0): void {
    if (this.easeTo !== null) {
      this.cfg.distance = approach(this.cfg.distance, this.easeTo, 2.6, delta)
      if (Math.abs(this.cfg.distance - this.easeTo) < 0.02) this.easeTo = null
    }
    this.sinceDrag = this.dragging ? 0 : this.sinceDrag + delta
    if (steer !== 0 && this.sinceDrag > 0.8 && this.focus === null) {
      this.cfg.azimuth = this.clampAzimuth(this.cfg.azimuth - steer * 0.95 * delta)
    }
    if (!this.placed || feet.distanceTo(this.lastFeet) > 2.5) {
      this.chest.set(feet.x, feet.y + CHEST, feet.z)
      this.placed = true
    } else {
      this.chest.x = approach(this.chest.x, feet.x, 10, delta)
      this.chest.y = approach(this.chest.y, feet.y + CHEST, 6, delta)
      this.chest.z = approach(this.chest.z, feet.z, 10, delta)
    }
    this.lastFeet.copy(feet)
    const wide = this.overviewAmount
    this.wide = wide
    this.cfg.target.lerpVectors(this.chest, overview, wide)

    this.glide(1 - Math.exp(-3 * delta))
    const focusing = this.focus !== null && wide === 0
    this.focusAmount = approach(this.focusAmount, focusing ? 1 : 0, focusing ? 3.6 : 4.5, delta)
    if (this.focusAmount < 0.002) this.focusAmount = 0
    this.apply()
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
  }

  onPointerDown(x: number, y: number): void {
    this.dragging = true
    this.lastX = x
    this.lastY = y
  }

  /** @param gain Turns further for the same travel. Fingers have less room than a mouse. */
  onPointerMove(x: number, y: number, gain = 1): void {
    if (!this.dragging) return
    const dx = x - this.lastX
    const dy = y - this.lastY
    this.lastX = x
    this.lastY = y
    // The scene follows the pointer on both axes: drag right turns the house
    // right, drag up lifts the near side of the house up.
    this.cfg.azimuth = this.clampAzimuth(this.cfg.azimuth - dx * this.cfg.sensitivity * gain)
    this.cfg.polar = THREE.MathUtils.clamp(
      this.cfg.polar - dy * this.cfg.sensitivity * gain,
      this.cfg.polarClamp[0],
      this.cfg.polarClamp[1],
    )
    this.apply()
  }

  onPointerUp(): void {
    this.dragging = false
  }

  get isDragging(): boolean {
    return this.dragging
  }

  onWheel(deltaY: number): void {
    // Steps grow with distance, so close-up zooming is gentle.
    const step = deltaY * 0.01 * this.cfg.dollySpeed * THREE.MathUtils.clamp(this.cfg.distance / 14, 0.35, 1.6)
    this.setDistance(this.cfg.distance + step)
  }

  /** Current dolly distance from the target. */
  get distance(): number {
    return this.cfg.distance
  }

  /** Scale the dolly distance. factor > 1 zooms in, factor < 1 zooms out. */
  zoomBy(factor: number): void {
    if (!Number.isFinite(factor) || factor <= 0) return
    this.setDistance(this.cfg.distance / factor)
  }

  get furthest(): number {
    return this.cfg.maxDistance
  }

  /** How far out the camera may go. Small rooms hold it closer. */
  limit(furthest: number): void {
    this.cfg.maxDistance = furthest
    this.setDistance(this.cfg.distance)
  }

  /** One button-sized step closer. */
  zoomIn(): void {
    this.zoomBy(1.2)
  }

  /** One button-sized step farther away. */
  zoomOut(): void {
    this.zoomBy(1 / 1.2)
  }

  /** Recompute camera position from target + spherical angles. */
  apply(): void {
    const t = this.focusAmount
    const mix = THREE.MathUtils.lerp
    const azimuth = mix(this.cfg.azimuth, this.focusAzimuth, t)
    const lifted = Math.max(this.cfg.polarClamp[0], this.cfg.polar - OVERVIEW_LIFT * this.wide)
    const polar = mix(lifted, this.focusPolar, t)
    const distance = mix(this.cfg.distance, this.focusDistance, t)
    this.look.lerpVectors(this.cfg.target, this.focusPoint, t)
    this.camera.position.set(
      this.look.x + distance * Math.sin(polar) * Math.sin(azimuth),
      this.look.y + distance * Math.cos(polar),
      this.look.z + distance * Math.sin(polar) * Math.cos(azimuth),
    )
    this.camera.lookAt(this.look)
  }

  /** Point the camera is looking at this frame, focus included. */
  get lookPoint(): THREE.Vector3 {
    return this.look
  }

  /** Camera yaw (world space, 0 = +Z, matches character facing math). */
  get yaw(): number {
    return this.cfg.azimuth
  }

  private setDistance(distance: number): void {
    this.easeTo = null
    this.cfg.distance = THREE.MathUtils.clamp(distance, this.cfg.minDistance, this.cfg.maxDistance)
    this.apply()
  }

  private glide(amount: number): void {
    const { goal } = this
    this.focusPoint.lerp(goal.point, amount)
    this.focusAzimuth += (goal.azimuth - this.focusAzimuth) * amount
    this.focusDistance += (goal.distance - this.focusDistance) * amount
    this.focusPolar += (goal.polar - this.focusPolar) * amount
  }

  private clampAzimuth(azimuth: number): number {
    const clamp = this.cfg.azimuthClamp
    return clamp === undefined ? azimuth : THREE.MathUtils.clamp(azimuth, clamp[0], clamp[1])
  }
}

/** The same direction as `angle`, within half a turn of `from`. */
function nearestAngle(from: number, angle: number): number {
  const turn = Math.PI * 2
  return angle + Math.round((from - angle) / turn) * turn
}
