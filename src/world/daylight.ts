import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  CircleGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Texture,
  type WebGLRenderer,
} from 'three'
import { approach } from '../core/loop.ts'

/**
 * Sun, sky and bounced light.
 *
 * Up close it is a low afternoon sun, 23 degrees up and in line with the
 * street, so it comes under the verandah roof, through Crystal's window and
 * across the bed. The overview keeps the old high sun, which reads better from
 * above.
 */

/** From the ground toward the sun. */
export const LOW_SUN = new Vector3(-2.6, 4, -9).normalize()
const HIGH_SUN = new Vector3(6, 9, -4)

/** How a place is lit. `indoor` and `outdoor` are the strength of the sun. */
export interface Mood {
  readonly toSun: Vector3
  readonly color: number
  readonly indoor: number
  readonly outdoor: number
  readonly ambient: number
  readonly hemisphere: number
  readonly environment: number
  /** Rooms with no street outside have no sky either, just the dark. */
  readonly sky: boolean
  /** A single room: hold the shadows on all of it. Otherwise they go with Miller. */
  readonly still?: boolean
  /** Overhead, at the horizon, and how much the sun lights up the sky round it. */
  readonly skyTop?: number
  readonly skyLow?: number
  readonly glow?: number
  /** Streaks of cloud, 0 to 1. */
  readonly cloud?: number
}

export const MOODS = {
  /** Three in the afternoon on Grey Street. */
  street: { toSun: LOW_SUN, color: 0xffd9a3, indoor: 5.2, outdoor: 2.7, ambient: 0.1, hemisphere: 0.35, environment: 0.78, sky: true },
  /** Ten at night: a street lamp through the blinds, and the tubes overhead. */
  night: { toSun: new Vector3(-0.35, 0.55, 1).normalize(), color: 0xffb765, indoor: 1.5, outdoor: 1.5, ambient: 0.1, hemisphere: 0.28, environment: 0.36, sky: false, still: true },
  /** Ten past seven, overcast. */
  morning: { toSun: new Vector3(-0.35, 0.5, 1).normalize(), color: 0xdfe9f2, indoor: 3.8, outdoor: 3.8, ambient: 0.16, hemisphere: 0.45, environment: 0.62, sky: false, still: true },
  /** Late sun over the bay, straight in at Sterling's window. */
  gold: { toSun: new Vector3(-0.5, 0.44, 1).normalize(), color: 0xffc27a, indoor: 6, outdoor: 6, ambient: 0.1, hemisphere: 0.32, environment: 0.5, sky: false, still: true },
  /** Nine on Monday, sun straight down Fitzroy Street into the bank. */
  bank: { toSun: new Vector3(-0.45, 0.62, -1).normalize(), color: 0xffe6c2, indoor: 4.6, outdoor: 4.6, ambient: 0.16, hemisphere: 0.42, environment: 0.6, sky: false, still: true },
  /** Sun going into the bay off the end of St Kilda Pier. */
  dusk: { toSun: new Vector3(-0.42, 0.13, 1).normalize(), color: 0xff9a58, indoor: 3.4, outdoor: 3.4, ambient: 0.16, hemisphere: 0.42, environment: 0.42, sky: true, skyTop: 0x27406f, skyLow: 0xf0925a, glow: 2.6, cloud: 0.85 },
  /** Twenty past nine at night outside the lodge. */
  late: { toSun: new Vector3(3, 6, -5).normalize(), color: 0x8fa9d8, indoor: 0.35, outdoor: 0.75, ambient: 0.07, hemisphere: 0.14, environment: 0.16, sky: true, skyTop: 0x070c1a, skyLow: 0x1c2238, glow: 0 },
  /** Five to eight on Acland Street, the sun not long up. */
  early: { toSun: new Vector3(-0.62, 0.34, 1).normalize(), color: 0xffe3bd, indoor: 4.4, outdoor: 4.4, ambient: 0.13, hemisphere: 0.4, environment: 0.54, sky: false, still: true },
  /** The interview room has no window. Just the tube. */
  tube: { toSun: new Vector3(0.12, 1, -0.2).normalize(), color: 0xe9f2e4, indoor: 1.7, outdoor: 1.7, ambient: 0.13, hemisphere: 0.36, environment: 0.42, sky: false, still: true },
  /** Ten to two in the morning, waiting in 1A. */
  vigil: { toSun: new Vector3(-2.6, 4, -9).normalize(), color: 0x8fa9d8, indoor: 0.7, outdoor: 0.75, ambient: 0.05, hemisphere: 0.1, environment: 0.12, sky: true, skyTop: 0x070c1a, skyLow: 0x1c2238, glow: 0 },
  /** First light down Grey Street. */
  dawn: { toSun: new Vector3(-0.62, 0.2, -1).normalize(), color: 0xffb98a, indoor: 2.4, outdoor: 2.5, ambient: 0.14, hemisphere: 0.42, environment: 0.44, sky: true, skyTop: 0x54719c, skyLow: 0xf2b99a, glow: 1.7, cloud: 0.55 },
} satisfies Record<string, Mood>

/** The dollhouse stands on a dark table, and the street runs off into the dark. */
const TABLE = 0x1b2024

const SKY_TOP = 0x3f7fb8
const SKY_LOW = 0xb9c6cc

export class Daylight {
  private readonly scene: Scene
  private readonly sun = new DirectionalLight(0xffe2b8, 3)
  private readonly ambient = new AmbientLight(0xffffff, 0.2)
  private readonly hemisphere = new HemisphereLight(0xfff4e0, 0x6e6255, 0.5)
  private readonly sky: Mesh<SphereGeometry, ShaderMaterial>
  private readonly environment: Texture
  private readonly table: Mesh<CircleGeometry, MeshBasicMaterial>
  private readonly dark = new Fog(TABLE, 1e4, 2e4)
  private readonly behind = new Color()
  private overview: boolean | null = null
  private mood: Mood = MOODS.street

  constructor(renderer: WebGLRenderer, scene: Scene) {
    this.scene = scene
    const phone = window.matchMedia('(pointer: coarse)').matches
    this.sun.castShadow = true
    this.sun.shadow.mapSize.setScalar(phone ? 1024 : 2048)
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.022
    this.sun.shadow.camera.near = 0.5
    this.sun.shadow.camera.far = 60
    this.environment = softboxEnvironment(renderer)
    scene.environment = this.environment
    scene.fog = this.dark

    this.sky = new Mesh(
      new SphereGeometry(200, 32, 16),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        uniforms: {
          top: { value: new Color(SKY_TOP) },
          low: { value: new Color(SKY_LOW) },
          sun: { value: LOW_SUN.clone() },
          glow: { value: 1 },
          cloud: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDirection;
          void main() {
            vDirection = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 top;
          uniform vec3 low;
          uniform vec3 sun;
          uniform float glow;
          uniform float cloud;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          varying vec3 vDirection;
          void main() {
            vec3 d = normalize(vDirection);
            vec3 sky = mix(low, top, smoothstep(-0.02, 0.5, d.y));
            float near = max(dot(d, sun), 0.0);
            if (cloud > 0.0 && d.y > 0.0) {
              vec2 at = d.xz / (d.y + 0.12);
              float streak = noise(at * vec2(0.7, 1.9)) * 0.6 + noise(at * vec2(1.6, 4.6) + 7.0) * 0.28 + noise(at * vec2(4.0, 9.0)) * 0.12;
              float cover = smoothstep(0.46, 0.74, streak) * cloud * smoothstep(0.015, 0.12, d.y);
              sky = mix(sky, mix(vec3(0.24, 0.13, 0.2), vec3(1.0, 0.42, 0.22), 0.25 + 0.75 * near), cover * 0.75);
            }
            sky += vec3(1.0, 0.82, 0.55) * (pow(near, 6.0) * 0.16 * glow + pow(near, 900.0) * 3.0 * min(glow, 1.0));
            gl_FragColor = vec4(sky, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.sky.renderOrder = -10
    // Just under the road, for where the ground runs out.
    this.table = new Mesh(new CircleGeometry(110, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x262c30 }))
    this.table.position.y = -0.95
    this.table.visible = false
    scene.add(this.sun, this.sun.target, this.ambient, this.hemisphere, this.sky, this.table)
  }

  /** Change the light. Meant for behind a black fade: it happens at once. */
  setMood(mood: Mood, behind?: number): void {
    if (behind !== undefined) this.behind.set(behind)
    this.overview = null
    if (mood === this.mood) return
    this.mood = mood
  }

  /** Keep the sun's shadows centred on Miller, where they are seen. */
  update(player: Vector3, overview: boolean, outdoors: boolean, delta: number): void {
    if (overview !== this.overview) {
      this.overview = overview
      const reach = overview ? 14 : 9
      const lens = this.sun.shadow.camera
      lens.left = lens.bottom = -reach
      lens.right = lens.top = reach
      lens.updateProjectionMatrix()
      const { mood } = this
      this.sun.color.set(overview ? 0xffe9c8 : mood.color)
      this.sun.intensity = overview ? 2.9 : outdoors ? mood.outdoor : mood.indoor
      this.ambient.intensity = overview ? 0.3 : mood.ambient
      this.hemisphere.intensity = overview ? 0.5 : mood.hemisphere
      this.scene.environmentIntensity = overview ? 0.6 : mood.environment
      this.sky.visible = !overview && mood.sky
      this.table.visible = overview
      // Never taken away, only moved out of sight: every material would have to be rebuilt.
      this.dark.near = overview ? 34 : 1e4
      this.dark.far = overview ? 66 : 2e4
      this.scene.background = overview ? this.dark.color : this.behind
      const { top, low, sun, glow, cloud } = this.sky.material.uniforms as Record<'top' | 'low' | 'sun' | 'glow' | 'cloud', { value: Color & Vector3 & number }>
      top.value.set(mood.skyTop ?? SKY_TOP)
      low.value.set(mood.skyLow ?? SKY_LOW)
      sun.value.copy(mood.toSun)
      glow.value = (mood.glow ?? 1) as typeof glow.value
      cloud.value = (mood.cloud ?? 0) as typeof cloud.value
    }
    // Eyes adjust: a beam through a window looks brighter than the same sun outside.
    if (!overview) this.sun.intensity = approach(this.sun.intensity, outdoors ? this.mood.outdoor : this.mood.indoor, 1.6, delta)
    this.sky.position.copy(player)
    if (overview) {
      this.sun.target.position.set(0, 0, 0)
      this.sun.position.copy(HIGH_SUN)
    } else {
      // Whole steps, so shadow edges do not crawl as he walks.
      const step = 0.5
      const target = this.sun.target.position
      if (this.mood.still === true) target.set(0, 0, 0)
      else target.set(Math.round(player.x / step) * step, Math.round(player.y / step) * step, Math.round(player.z / step) * step)
      this.sun.position.copy(this.mood.toSun).multiplyScalar(26).add(target)
    }
    this.sun.target.updateMatrixWorld()
  }

  dispose(): void {
    this.environment.dispose()
    this.sun.shadow.dispose()
  }
}

/** Light bouncing round a warm room, built from boxes. Nothing to download. */
export function softboxEnvironment(renderer: WebGLRenderer): Texture {
  const room = new Scene()
  const panel = (color: number, power: number, size: [number, number, number], at: [number, number, number]): void => {
    const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: BackSide })
    if (at.some((v) => v !== 0)) material.side = 2
    const mesh = new Mesh(new BoxGeometry(...size), material)
    mesh.position.set(...at)
    room.add(mesh)
  }
  panel(0x9c8f80, 0.7, [10, 6, 10], [0, 0, 0])
  panel(0xd9e6f2, 3.6, [3.4, 3, 0.1], [-1, 0.6, -4.8])
  panel(0xffe6c4, 2.6, [0.1, 2.6, 2.4], [4.8, 0.2, -1])
  panel(0xf6ecdc, 1.1, [9, 0.1, 9], [0, 2.9, 0])
  panel(0x5c4433, 0.7, [9, 0.1, 9], [0, -2.9, 0])
  const generator = new PMREMGenerator(renderer)
  const texture = generator.fromScene(room, 0.03).texture
  generator.dispose()
  room.traverse((object) => {
    const mesh = object as Mesh
    if (!mesh.isMesh) return
    mesh.geometry.dispose()
    ;(mesh.material as MeshBasicMaterial).dispose()
  })
  return texture
}
