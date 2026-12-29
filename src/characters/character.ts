import {
  CanvasTexture,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SkinnedMesh,
  Sphere,
  Vector2,
  Vector3,
  type Object3D,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { asset } from '../core/asset.ts'
import { approach } from '../core/loop.ts'
import type { Actor } from './actor.ts'
import { dress, faceState } from './surface.ts'

/**
 * A rigged 3D person.
 *
 * Models come from scripts/characters. There are no recorded animations: the
 * walk, run, idle and crouch are worked out each frame. Feet are planted with
 * leg IK, so a planted foot stays where it is on the floor at any speed.
 */

export type CharacterId = 'miller' | 'crystal' | 'moretti' | 'rosie' | 'constable-a' | 'constable-b' | 'mark' | 'sterling' | 'barman' | 'rakov' | 'teller' | 'barrow'

const models = new Map<CharacterId, Promise<Group>>()
const ready = new Map<CharacterId, Group>()

/** Phones and small tablets get the lighter models. */
const LITE = window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 820

/** Fetch a model once. Safe to call again. */
export function loadCharacter(id: CharacterId): Promise<Group> {
  const existing = models.get(id)
  if (existing !== undefined) return existing
  const pending = new GLTFLoader().loadAsync(asset(`models/${id}${LITE ? '-lite' : ''}.glb`)).then(({ scene }) => {
    scene.traverse((object) => {
      const mesh = object as Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = !SMALL_PARTS.has(mesh.name)
      mesh.receiveShadow = true
      // Bones move the mesh outside its resting bounds, so give it a roomy one.
      if (mesh instanceof SkinnedMesh) mesh.boundingSphere = new Sphere(new Vector3(0, 0.95, 0), 1.6)
      if (mesh.material instanceof MeshStandardMaterial) mesh.material.envMapIntensity = 0.9
    })
    ready.set(id, scene)
    return scene
  })
  models.set(id, pending)
  return pending
}

/** Too small to throw a visible shadow of their own. */
const SMALL_PARTS = new Set(['eyes', 'brows', 'buckle', 'tie', 'belt', 'collar', 'pockets', 'epaulettes', 'badge', 'star', 'moustache', 'glasses', 'cigarette', 'cuffs'])

/** A fresh copy of a loaded model. Geometry and materials are shared. */
export function characterModel(id: CharacterId): Object3D {
  const source = ready.get(id)
  if (source === undefined) throw new Error(`Character "${id}" is not loaded`)
  return cloneSkinned(source)
}

/** Arms are sculpted 38 degrees out from the body. */
const REST_ARM = MathUtils.degToRad(38)

/** How each person stands. Angles are degrees out from the body. */
interface Manner {
  /** Arms clear a duty belt or a thick cardigan. */
  readonly hang: number
  /** Extra bend in the right elbow when standing: a cigarette, say. */
  readonly rightBend: number
}
const MANNERS: Readonly<Record<CharacterId, Manner>> = {
  miller: { hang: 8, rightBend: 0 },
  crystal: { hang: 8, rightBend: 0 },
  moretti: { hang: 13, rightBend: 0 },
  'constable-a': { hang: 14, rightBend: 0 },
  'constable-b': { hang: 13, rightBend: 0 },
  rosie: { hang: 17, rightBend: 1.15 },
  mark: { hang: 19, rightBend: 0 },
  sterling: { hang: 14, rightBend: 0 },
  barman: { hang: 11, rightBend: 0 },
  rakov: { hang: 11, rightBend: 0 },
  teller: { hang: 10, rightBend: 0 },
  barrow: { hang: 10, rightBend: 0 },
}

/** How high the hip joint is on a chair. */
const SEAT = 0.57

type Side = 'L' | 'R'

interface Leg {
  readonly sign: 1 | -1
  readonly offset: number
  readonly thigh: Object3D
  readonly shin: Object3D
  readonly foot: Object3D
  readonly toe: Object3D
}

interface Arm {
  readonly sign: 1 | -1
  readonly upper: Object3D
  readonly fore: Object3D
  readonly hand: Object3D
  readonly bendAxis: Vector3
}

let contactMaterial: MeshBasicMaterial | undefined
function contactShadow(): Mesh {
  if (contactMaterial === undefined) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const ctx = canvas.getContext('2d')
    if (ctx !== null) {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32)
      g.addColorStop(0, 'rgba(0,0,0,0.5)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 64, 64)
    }
    contactMaterial = new MeshBasicMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false })
  }
  const mesh = new Mesh(new PlaneGeometry(0.85, 0.85), contactMaterial)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.022
  return mesh
}

export class Character implements Actor {
  readonly root = new Group()
  facing = 0
  /** 0 stands, 1 is down on the haunches. Eased. */
  crouch = 0
  /** 0 to 1, how far the right hand reaches out in front. Eased. */
  reach = 0
  /** Sat down on something of ordinary height, hands in front. */
  seated = false
  /** 0 to 1, how far each arm is lifted out sideways to above the shoulder. */
  readonly raise = { L: 0, R: 0 }
  /** A world point to turn the head to, or null to look ahead. */
  lookAt: Vector3 | null = null

  private readonly manner: Manner
  private readonly hang: number
  private look = 0
  private shadowed = true
  private readonly body = new Group()
  private readonly face = faceState()
  /** Seconds to the next blink and the next glance, and how far through a blink. */
  private blinkIn = 1 + Math.random() * 3
  private blinking = 1
  private glanceIn = 0.5
  private readonly glance = new Vector2()
  private readonly hips: Object3D
  private readonly spine: Object3D
  private readonly chest: Object3D
  private readonly neck: Object3D
  private readonly head: Object3D
  private readonly legs: readonly Leg[]
  private readonly arms: readonly Arm[]
  private readonly hipY: number
  private readonly thighLength: number
  private readonly shinLength: number
  private readonly ankleY: number
  private readonly scale: number

  private phase = 0
  private time = 0
  private move = 0
  private pace = 0
  private yaw = 0
  private turn = 0
  private crouchNow = 0
  private reachNow = 0
  private placed = false
  private stepOffset = 0

  static async create(id: CharacterId, scale = 1): Promise<Character> {
    await loadCharacter(id)
    return Character.from(id, scale)
  }

  /** The same, for a model that has already been loaded. */
  static from(id: CharacterId, scale = 1): Character {
    return new Character(characterModel(id), id, scale)
  }

  /** Skip the drawing cost of someone who cannot be seen from here. */
  setShown(shown: boolean, shadow = shown): void {
    this.body.visible = shown
    if (shadow === this.shadowed) return
    this.shadowed = shadow
    this.body.traverse((object) => {
      if ((object as Mesh).isMesh) object.castShadow = shadow && !SMALL_PARTS.has(object.name)
    })
  }

  /** World position of a hand, as last posed. */
  handPosition(side: Side, target: Vector3): Vector3 {
    const { hand } = this.arms[side === 'L' ? 0 : 1]!
    this.root.updateWorldMatrix(true, true)
    // The palm, a little past the wrist.
    return hand.localToWorld(target.set((side === 'L' ? 1 : -1) * Math.sin(REST_ARM) * 0.08, -Math.cos(REST_ARM) * 0.08, 0))
  }

  private constructor(model: Object3D, id: CharacterId, scale: number) {
    const bone = (name: string): Object3D => {
      const found = model.getObjectByName(name)
      if (found === undefined) throw new Error(`Character "${id}" has no bone "${name}"`)
      return found
    }
    this.scale = scale
    this.manner = MANNERS[id]
    this.hang = MathUtils.degToRad(this.manner.hang)
    this.root.name = id
    this.body.scale.setScalar(scale)
    model.traverse((object) => {
      const mesh = object as Mesh
      if (mesh.isMesh && !Array.isArray(mesh.material)) mesh.material = dress(mesh.material, this.face)
    })
    this.body.add(model)
    this.root.add(this.body, contactShadow())
    this.hips = bone('hips')
    this.spine = bone('spine')
    this.chest = bone('chest')
    this.neck = bone('neck')
    this.head = bone('head')
    const leg = (side: Side, sign: 1 | -1, offset: number): Leg => ({
      sign,
      offset,
      thigh: bone(`thigh${side}`),
      shin: bone(`shin${side}`),
      foot: bone(`foot${side}`),
      toe: bone(`toe${side}`),
    })
    this.legs = [leg('L', 1, 0), leg('R', -1, 0.5)]
    const arm = (side: Side, sign: 1 | -1): Arm => ({
      sign,
      upper: bone(`upperArm${side}`),
      fore: bone(`foreArm${side}`),
      hand: bone(`hand${side}`),
      // Swings the forearm forward, whichever way the arm was sculpted.
      bendAxis: new Vector3(-Math.cos(REST_ARM), -sign * Math.sin(REST_ARM), 0),
    })
    this.arms = [arm('L', 1), arm('R', -1)]
    const first = this.legs[0]!
    this.hipY = this.hips.position.y
    this.thighLength = first.shin.position.length()
    this.shinLength = first.foot.position.length()
    this.ankleY = this.hipY + first.thigh.position.y + first.shin.position.y + first.foot.position.y
    this.pose()
  }

  setPosition(x: number, y: number, z: number): void {
    const p = this.root.position
    if (!this.placed || Math.hypot(x - p.x, z - p.z) > 1 || Math.abs(y - p.y) > 0.6) {
      // Placed or teleported: no easing from the old spot.
      this.placed = true
      this.stepOffset = 0
      this.yaw = this.facing
    } else {
      // Stairs lift the feet a tread at a time. The body follows smoothly.
      this.stepOffset = MathUtils.clamp(this.stepOffset + p.y - y, -0.35, 0.35)
    }
    p.set(x, y, z)
  }

  update(): void {
    // Nothing to do with the camera: this one has a back.
  }

  animate(delta: number, speed: number): void {
    this.time += delta
    this.move = approach(this.move, speed > 0.15 ? 1 : 0, 11, delta)
    this.pace = approach(this.pace, MathUtils.clamp((speed - 2.4) / 1.8, 0, 1), 8, delta)
    this.crouchNow = approach(this.crouchNow, this.crouch, 7, delta)
    this.reachNow = approach(this.reachNow, this.reach, 7, delta)
    this.stepOffset = approach(this.stepOffset, 0, 11, delta)
    const cycle = MathUtils.lerp(1.5, 2.5, this.pace) * this.scale
    this.phase = (this.phase + (speed * delta) / cycle) % 1

    let gap = (this.facing - this.yaw) % (Math.PI * 2)
    if (gap > Math.PI) gap -= Math.PI * 2
    if (gap < -Math.PI) gap += Math.PI * 2
    const turned = gap * (1 - Math.exp(-12 * delta))
    this.yaw += turned
    this.turn = approach(this.turn, delta > 0 ? MathUtils.clamp(turned / delta, -5, 5) : 0, 8, delta)
    this.look = approach(this.look, this.lookAngle(), 4, delta)
    this.moveEyes(delta)
    this.pose()
  }

  /** How far to turn the head towards `lookAt`. Behind them, they give up. */
  private lookAngle(): number {
    if (this.lookAt === null) return 0
    const p = this.root.position
    const dx = this.lookAt.x - p.x
    const dz = this.lookAt.z - p.z
    if (Math.hypot(dx, dz) < 0.2) return 0
    const angle = Math.atan2(dx, dz) - this.yaw
    const wrapped = Math.atan2(Math.sin(angle), Math.cos(angle))
    return Math.abs(wrapped) > 1.9 ? 0 : MathUtils.clamp(wrapped, -1.05, 1.05)
  }

  /** Eyes get there first and the head follows. In between they wander a little, and blink. */
  private moveEyes(delta: number): void {
    const { blink, gaze } = this.face
    this.blinkIn -= delta
    if (this.blinkIn <= 0) {
      this.blinking = 0
      // Now and then, two in a row.
      this.blinkIn = Math.random() < 0.15 ? 0.32 : 2.2 + Math.random() * 3.6
    }
    this.blinking = Math.min(1, this.blinking + delta / 0.2)
    // Down quickly, up more slowly.
    blink.value = this.blinking < 0.35 ? this.blinking / 0.35 : 1 - MathUtils.smoothstep(this.blinking, 0.45, 1)

    this.glanceIn -= delta
    if (this.glanceIn <= 0) {
      const settled = this.lookAt !== null
      this.glance.set((Math.random() - 0.5) * (settled ? 0.07 : 0.3), (Math.random() - 0.55) * (settled ? 0.05 : 0.1))
      this.glanceIn = settled ? 0.5 + Math.random() * 1.4 : 0.8 + Math.random() * 2.6
    }
    const ahead = MathUtils.clamp(this.lookAngle() - this.look, -0.5, 0.5)
    gaze.value.x = approach(gaze.value.x, ahead + this.glance.x, 26, delta)
    gaze.value.y = approach(gaze.value.y, this.glance.y - this.crouchNow * 0.15, 26, delta)
  }

  private pose(): void {
    const { move, pace, time } = this
    const still = 1 - move
    const crouch = this.crouchNow
    const wave = this.phase * Math.PI * 2
    this.body.rotation.y = this.yaw
    this.body.position.y = this.stepOffset

    // Pelvis: dips at each heel strike, sways over the planted foot.
    const dip = MathUtils.lerp(0.028, 0.075, pace)
    const bob = MathUtils.lerp(0.018, 0.045, pace)
    const breathe = Math.sin(time * 1.55)
    this.hips.position.set(
      move * Math.sin(wave) * -0.017 + still * Math.sin(time * 0.6) * 0.007,
      this.hipY - 0.008 - move * (dip + bob * Math.cos(wave * 2 + 0.5)) - crouch * 0.4,
      -crouch * 0.1,
    )
    const twist = move * Math.sin(wave) * MathUtils.lerp(0.1, 0.17, pace)
    this.hips.rotation.set(0, -twist, 0)
    if (this.seated) this.hips.position.set(0, SEAT, 0)

    // Upper body: counter-twists, leans into speed, turns and crouches.
    const lean = move * MathUtils.lerp(0.045, 0.2, pace) + crouch * 0.62
    this.spine.rotation.set(lean * 0.55, twist * 0.9, -this.turn * 0.018 * move)
    this.chest.rotation.set(lean * 0.45 + still * breathe * 0.011, twist * 0.85, -this.turn * 0.014 * move)
    this.neck.rotation.set(-lean * 0.3, -twist * 0.3 + this.turn * 0.03 + this.look * 0.4, 0)
    this.head.rotation.set(-lean * 0.32 + still * Math.sin(time * 0.83) * 0.018, still * Math.sin(time * 0.41) * 0.07 - twist * 0.3 + this.look * 0.6, 0)

    for (const leg of this.legs) this.poseLeg(leg)
    for (const arm of this.arms) this.poseArm(arm, wave, breathe)
  }

  private poseLeg(leg: Leg): void {
    const { move, pace } = this
    const p = (this.phase + leg.offset) % 1
    const planted = MathUtils.lerp(0.62, 0.4, pace)
    const cycle = MathUtils.lerp(1.5, 2.5, pace)
    const half = (planted * cycle) / 2
    let z: number
    let lift: number
    let pitch: number
    if (p < planted) {
      // On the ground, travelling back at exactly walking speed.
      const t = p / planted
      z = half * (1 - 2 * t)
      const heelOff = MathUtils.smoothstep(t, 0.6, 1)
      lift = heelOff * MathUtils.lerp(0.095, 0.13, pace)
      pitch = -0.32 * (1 - MathUtils.smoothstep(t, 0, 0.16)) * (1 - pace * 0.7) + heelOff * 0.85
    } else {
      const t = (p - planted) / (1 - planted)
      const ease = t * t * (3 - 2 * t)
      z = half * (2 * ease - 1)
      const arc = Math.sin(Math.PI * Math.min(1, t * 1.05))
      lift = MathUtils.lerp(0.095, 0.13, pace) * (1 - t) ** 2 + arc * MathUtils.lerp(0.075, 0.27, pace)
      pitch = MathUtils.lerp(0.85, -0.32 * (1 - pace * 0.7), MathUtils.smoothstep(t, 0, 0.75))
    }
    if (this.seated) {
      // Knees over the front of the chair, one foot a little ahead of the other.
      z = 0.4 + leg.sign * 0.05
      lift = 0
      pitch = 0
    }
    const c = this.crouchNow
    const idleZ = leg.sign * 0.03 + leg.sign * c * 0.17
    const backFoot = leg.sign < 0 ? c : 0
    if (!this.seated) {
      z = MathUtils.lerp(idleZ, z * 0.98, move)
      lift = MathUtils.lerp(backFoot * 0.075, lift, move)
      pitch = MathUtils.lerp(backFoot * 0.6, pitch, move)
    }

    // Two-bone leg in the side plane.
    const hipY = this.hips.position.y + leg.thigh.position.y
    const dy = hipY - (this.ankleY + lift)
    const dz = z - this.hips.position.z
    const a = this.thighLength
    const b = this.shinLength
    const reach = MathUtils.clamp(Math.hypot(dy, dz), 0.25, a + b - 0.0015)
    const toFoot = Math.atan2(dz, dy)
    const atHip = Math.acos(MathUtils.clamp((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1))
    const atKnee = Math.acos(MathUtils.clamp((a * a + b * b - reach * reach) / (2 * a * b), -1, 1))
    const thigh = -(toFoot + atHip)
    const shin = Math.PI - atKnee
    const splay = leg.sign * (0.03 * (1 - move) + c * 0.2)
    leg.thigh.rotation.set(thigh, -this.hips.rotation.y + splay, leg.sign * (0.025 * (1 - move) + c * 0.06))
    leg.shin.rotation.set(shin, 0, 0)
    leg.foot.rotation.set(pitch - thigh - shin, 0, 0)
    leg.toe.rotation.set(-Math.max(0, pitch) * 0.75, 0, 0)
  }

  private poseArm(arm: Arm, wave: number, breathe: number): void {
    const { move, pace } = this
    const swing = Math.sin(wave + (arm.sign > 0 ? 0 : Math.PI)) * move
    const reach = arm.sign < 0 ? this.reachNow : 0
    const c = this.crouchNow
    const forward =
      -0.04 + swing * MathUtils.lerp(0.42, 0.72, pace) - c * (arm.sign > 0 ? 1 : 0.35) - reach * 0.95
    const lifted = this.raise[arm.sign > 0 ? 'L' : 'R']
    const out = this.hang + (1 - move) * breathe * 0.006 + pace * 0.07 + c * 0.1 - reach * 0.12 + lifted * 2.2
    arm.upper.rotation.set(forward, 0, -arm.sign * (REST_ARM - out))
    const bend =
      0.16 + move * (0.14 - swing * 0.16) + pace * 1.15 + c * (arm.sign > 0 ? 0.4 : 0.35) + reach * 0.25 +
      (arm.sign < 0 ? this.manner.rightBend * (1 - move) : 0)
    arm.fore.quaternion.setFromAxisAngle(arm.bendAxis, bend * (1 - lifted * 0.9))
    if (this.seated) {
      // Forearms on the table.
      arm.upper.rotation.set(-0.62, 0, -arm.sign * (REST_ARM - this.hang - 0.02))
      arm.fore.quaternion.setFromAxisAngle(arm.bendAxis, 0.98)
    }
    arm.hand.quaternion.setFromAxisAngle(arm.bendAxis, 0.08 + pace * 0.1 - reach * 0.2)
  }
}
