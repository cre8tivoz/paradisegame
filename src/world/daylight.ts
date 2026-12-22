import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  Color,
  DirectionalLight,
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
}

export const MOODS = {
  /** Three in the afternoon on Fitzroy Street. */
  street: { toSun: LOW_SUN, color: 0xffd9a3, indoor: 5.2, outdoor: 2.7, ambient: 0.1, hemisphere: 0.35, environment: 0.78, sky: true },
  /** Ten at night: a street lamp through the blinds, and the tubes overhead. */
  night: { toSun: new Vector3(-0.35, 0.55, 1).normalize(), color: 0xffb765, indoor: 1.5, outdoor: 1.5, ambient: 0.1, hemisphere: 0.28, environment: 0.36, sky: false, still: true },
  /** Ten past seven, overcast. */
  morning: { toSun: new Vector3(-0.35, 0.5, 1).normalize(), color: 0xdfe9f2, indoor: 3.8, outdoor: 3.8, ambient: 0.16, hemisphere: 0.45, environment: 0.62, sky: false, still: true },
  /** Late sun over the bay, straight in at Sterling's window. */
  gold: { toSun: new Vector3(-0.5, 0.44, 1).normalize(), color: 0xffc27a, indoor: 6, outdoor: 6, ambient: 0.1, hemisphere: 0.32, environment: 0.5, sky: false, still: true },
} satisfies Record<string, Mood>

const SKY_TOP = 0x3f7fb8
const SKY_LOW = 0xb9c6cc

export class Daylight {
  private readonly scene: Scene
  private readonly sun = new DirectionalLight(0xffe2b8, 3)
  private readonly ambient = new AmbientLight(0xffffff, 0.2)
  private readonly hemisphere = new HemisphereLight(0xfff4e0, 0x6e6255, 0.5)
  private readonly sky: Mesh<SphereGeometry, ShaderMaterial>
  private readonly environment: Texture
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

    this.sky = new Mesh(
      new SphereGeometry(200, 32, 16),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        uniforms: {
          top: { value: new Color(SKY_TOP) },
          low: { value: new Color(SKY_LOW) },
          sun: { value: LOW_SUN },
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
          varying vec3 vDirection;
          void main() {
            vec3 d = normalize(vDirection);
            vec3 sky = mix(low, top, smoothstep(-0.02, 0.5, d.y));
            float glow = max(dot(d, sun), 0.0);
            sky += vec3(1.0, 0.82, 0.55) * (pow(glow, 6.0) * 0.16 + pow(glow, 900.0) * 3.0);
            gl_FragColor = vec4(sky, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.sky.renderOrder = -10
    scene.add(this.sun, this.sun.target, this.ambient, this.hemisphere, this.sky)
  }

  /** Change the light. Meant for behind a black fade: it happens at once. */
  setMood(mood: Mood): void {
    if (mood === this.mood) return
    this.mood = mood
    this.overview = null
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
      this.sun.color.set(overview ? 0xfff2dd : mood.color)
      this.sun.intensity = overview ? 2.4 : outdoors ? mood.outdoor : mood.indoor
      this.ambient.intensity = overview ? 0.35 : mood.ambient
      this.hemisphere.intensity = overview ? 0.5 : mood.hemisphere
      this.scene.environmentIntensity = overview ? 0.12 : mood.environment
      this.sky.visible = !overview && mood.sky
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
function softboxEnvironment(renderer: WebGLRenderer): Texture {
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
