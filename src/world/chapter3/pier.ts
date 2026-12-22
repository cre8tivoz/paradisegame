import { Box3, BufferAttribute, DoubleSide, Group, Mesh, MeshStandardMaterial, type Object3D, PlaneGeometry, PointLight, ShaderMaterial, Color, Vector3 } from 'three'
import { painted } from '../../materials/painted.ts'
import { asScenery } from '../chapter1/outdoors.ts'
import type { LodgeMaterials } from '../chapter1/groundFloor.ts'
import type { WalkableRegion } from '../collision.ts'
import { MOODS } from '../daylight.ts'
import { Piece, surface } from '../detail.ts'
import { aabb, mat, walk } from '../kit.ts'

/**
 * The far end of St Kilda Pier, sundown. The kiosk is shut, the lamps have
 * just come on, and there is one man left fishing. Out to sea is +Z.
 */

export interface Pier {
  readonly group: Group
  readonly solids: Box3[]
  readonly floors: WalkableRegion[]
  readonly inside: Box3
  readonly props: Record<'kiosk' | 'tackle' | 'rod' | 'city' | 'yachts' | 'steps' | 'coat', Object3D>
  update(elapsed: number): void
}

const HALF = 2.6
const [NEAR, FAR] = [-15, 19]
const SEA = -2.3
export const RAKOV_AT = [1.55, 0, 7.4] as const

export function buildPier(m: LodgeMaterials): Pier {
  const group = new Group()
  group.name = 'pier'
  const solids: Box3[] = []
  const floors: WalkableRegion[] = []

  const plank = surface('floorboards-oak', [1.6, 1.6], { roughness: 0.9, relief: 1.6, color: 0xc9cdd0 })
  const pile = surface('timber-dark', 1.2, { roughness: 0.95, relief: 1 })
  pile.color.setRGB(1.7, 1.55, 1.4)
  const white = mat(0xd9d8d0, 0.7)
  const green = mat(0x2f5a4c, 0.6)
  const dark = mat(0x23282a, 0.6, 0.4)

  // === Deck: planks across, a gap between each ===
  const deck = new Piece('pier.deck', group)
  for (let z = NEAR; z < FAR; z += 0.24) {
    const wob = Math.sin(z * 37) * 0.004
    deck.box(plank, -HALF - 0.05 + wob * 6, HALF + 0.05 + wob * 5, -0.06 + wob, wob, z + 0.006, z + 0.234, 0.005, 1)
  }
  for (const x of [-HALF, -0.9, 0.9, HALF]) deck.box(pile, x - 0.12, x + 0.12, -0.36, -0.07, NEAR, FAR, 0.01, 1)
  for (let z = NEAR + 0.6; z < FAR + 6; z += 3) {
    deck.box(pile, -HALF - 0.2, HALF + 0.2, -0.62, -0.36, z - 0.13, z + 0.13, 0.01, 1)
    for (const x of [-HALF + 0.15, HALF - 0.15]) deck.rod(pile, [x, SEA - 1.2, z], [x, -0.4, z], 0.17, 0.15)
  }
  deck.bake()
  walk(floors, 'verandah', -HALF, HALF, NEAR, FAR, 0)

  // === Rails either side ===
  const rails = new Piece('pier.rails', group)
  for (const x of [-HALF, HALF]) {
    for (let z = NEAR; z <= FAR; z += 2) {
      rails.box(white, x - 0.06, x + 0.06, -0.02, 1.08, z - 0.06, z + 0.06, 0.012, 2)
      rails.box(white, x - 0.08, x + 0.08, 1.08, 1.13, z - 0.08, z + 0.08, 0.02, 2)
    }
    for (const y of [0.42, 0.74]) rails.box(white, x - 0.022, x + 0.022, y - 0.045, y + 0.045, NEAR, FAR, 0.008, 1)
    rails.box(white, x - 0.06, x + 0.06, 1.0, 1.05, NEAR, FAR, 0.012, 2)
    solids.push(aabb(x - 0.1, x + 0.1, -0.2, 1.2, NEAR, FAR))
  }
  rails.bake()
  solids.push(aabb(-HALF, HALF, -0.2, 2, NEAR - 0.4, NEAR))

  // === Lamps ===
  const glass = new MeshStandardMaterial({ color: 0xffe3b0, emissive: 0xffc46a, emissiveIntensity: 2.6, roughness: 0.4 })
  const lamps = new Piece('pier.lamps', group)
  for (const [x, z] of [[-HALF + 0.12, -8], [HALF - 0.12, 0], [-HALF + 0.12, 8.4]] as const) {
    lamps.turned(green, x, 0, z, [[0, 0], [0.13, 0], [0.13, 0.1], [0.08, 0.16], [0.07, 0.5], [0.09, 0.54], [0.055, 0.62], [0.04, 3.2], [0.07, 3.24], [0.03, 3.3], [0.09, 3.36], [0, 3.36]], 18)
    lamps.ball(glass, x, 3.52, z, 0.17)
    lamps.turned(green, x, 3.68, z, [[0.09, 0], [0.06, 0.05], [0.015, 0.1], [0, 0.18]], 16)
    solids.push(aabb(x - 0.14, x + 0.14, 0, 2, z - 0.14, z + 0.14))
  }
  lamps.bake()
  for (const [x, z] of [[-2.2, 8.2], [2.2, 0]] as const) {
    const light = new PointLight(0xffc27a, 12, 8, 1.7)
    light.position.set(x, 3.3, z)
    group.add(light)
  }

  const kiosk = buildKiosk(group, m, white, green)
  solids.push(aabb(-HALF, HALF, 0, 5, 12.4, FAR))

  // === His gear ===
  const steel = mat(0x9ea5a6, 0.3, 0.8)
  const rod = new Piece('pier.rod', group)
  rod.rod(mat(0x8a5a30, 0.6), [2.05, 0.03, 8.35], [2.52, 1.12, 8.42], 0.013, 0.011)
  rod.tube(mat(0x2a3a34, 0.35), [[2.52, 1.12, 8.42], [2.92, 1.95, 8.48], [3.4, 2.7, 8.55], [3.95, 3.1, 8.62]], 0.0055, 26)
  rod.tube(mat(0xdfe4e2, 0.4), [[3.95, 3.1, 8.62], [4.35, 0.6, 8.7], [4.7, SEA, 8.8]], 0.0016, 20)
  rod.rod(steel, [2.17, 0.38, 8.3], [2.25, 0.38, 8.44], 0.035)
  rod.box(steel, 2.14, 2.2, 0.3, 0.34, 8.28, 8.32, 0.006, 1)
  const rodGroup = rod.bake()
  const tackle = new Piece('pier.tackle', group)
  const tin = mat(0x355c4d, 0.5, 0.3)
  tackle.box(tin, 1.72, 2.16, 0.0, 0.18, 8.74, 9.0, 0.012, 2)
  tackle.box(tin, 1.72, 2.16, 0.18, 0.4, 8.985, 9.005, 0.008, 2)
  for (let i = 0; i < 6; i += 1) tackle.box(mat([0xc8452f, 0xd9b04a, 0x3f7fa8][i % 3]!, 0.4), 1.76 + i * 0.066, 1.79 + i * 0.066, 0.18, 0.2, 8.8 + (i % 2) * 0.08, 8.86 + (i % 2) * 0.08, 0.004, 1)
  tackle.turned(mat(0xd8d6cc, 0.5), 1.45, 0, 8.86, [[0, 0.012], [0.12, 0.012], [0.145, 0.27], [0.155, 0.27], [0.13, 0], [0, 0]], 26)
  tackle.turned(mat(0x44606a, 0.12), 1.45, 0.16, 8.86, [[0, 0], [0.134, 0]], 26)
  for (const s of [-1, 1]) tackle.tube(mat(0x8a98a0, 0.25, 0.4), [[1.45 + s * 0.05, 0.166, 8.8], [1.45 + s * 0.02, 0.172, 8.87], [1.45 + s * 0.055, 0.166, 8.94]], 0.018, 14)
  const tackleGroup = tackle.bake()
  solids.push(aabb(1.3, 2.2, 0, 0.4, 8.7, 9.05))
  // A folding stool with a woman's coat over it.
  const coat = new Piece('pier.coat', group)
  for (const s of [-1, 1]) for (const [a, b] of [[-0.18, 0.18], [0.18, -0.18]] as const) coat.rod(steel, [0.98 + a, 0, 9.35 + s * 0.17], [0.98 + b, 0.45, 9.35 + s * 0.17], 0.011)
  const wool = mat(0x9a3b4a, 0.95)
  wool.side = DoubleSide
  coat.cloth(wool, 26, 26, (u, v) => {
    const x = (u - 0.5) * 0.56
    const z = (v - 0.5) * 0.66
    const over = Math.max(0, Math.abs(x) - 0.19) + Math.max(0, Math.abs(z) - 0.19)
    return [0.98 + Math.sign(x) * Math.min(Math.abs(x), 0.2 + over * 0.12), 0.475 - over * 1.25 + 0.012 * Math.sin(x * 34 + z * 18), 9.35 + Math.sign(z) * Math.min(Math.abs(z), 0.2 + over * 0.15)]
  }, [0.6, 0.7])
  const coatGroup = coat.bake()
  solids.push(aabb(0.74, 1.22, 0, 0.5, 9.1, 9.6))

  // === The shore he came from ===
  const steps = new Piece('pier.steps', group)
  steps.box(white, -1.5, 1.5, 2.55, 3.0, NEAR - 0.06, NEAR + 0.02, 0.02, 2)
  for (const x of [-1.6, 1.6]) steps.box(white, x - 0.08, x + 0.08, 0, 3.1, NEAR - 0.1, NEAR + 0.06, 0.02, 2)
  for (const y of [0.3, 0.62, 0.94]) steps.box(white, -HALF, HALF, y, y + 0.05, NEAR - 0.03, NEAR + 0.01, 0.01, 1)
  const stepsGroup = steps.bake()

  const { city, yachts } = roundTheBay(group, white, dark)

  // === Water ===
  const water = seaMaterial()
  const sea = new Mesh(new PlaneGeometry(420, 420, 90, 90).rotateX(-Math.PI / 2), water)
  sea.position.y = SEA
  sea.userData.kind = 'scenery'
  group.add(sea)

  return {
    group, solids, floors,
    // It has no inside.
    inside: new Box3(new Vector3(900, 0, 900), new Vector3(901, 1, 901)),
    props: { kiosk, tackle: tackleGroup, rod: rodGroup, city, yachts, steps: stepsGroup, coat: coatGroup },
    update(elapsed) {
      water.uniforms.time!.value = elapsed
    },
  }
}

/** The old pavilion on the end: weatherboard, a verandah and a little cupola. */
function buildKiosk(parent: Object3D, m: LodgeMaterials, white: MeshStandardMaterial, green: MeshStandardMaterial): Group {
  const group = new Group()
  group.name = 'pier.kiosk'
  parent.add(group)
  const boards = painted(256, 0.9, (c, s) => {
    c.fillStyle = '#d8d2c2'
    c.fillRect(0, 0, s, s)
    for (let y = 0; y < s; y += s / 6) {
      c.fillStyle = 'rgba(70,62,50,.5)'
      c.fillRect(0, y, s, 3)
      c.fillStyle = 'rgba(255,255,250,.35)'
      c.fillRect(0, y + 3, s, 3)
    }
  }, { roughness: 0.85, relief: 1.2 })
  const roof = painted(256, 0.8, (c, s) => {
    c.fillStyle = '#7c3a30'
    c.fillRect(0, 0, s, s)
    for (let x = 0; x < s; x += s / 8) {
      c.fillStyle = 'rgba(30,10,8,.35)'
      c.fillRect(x, 0, 6, s)
    }
  }, { roughness: 0.8 })
  const lit = new MeshStandardMaterial({ color: 0x3a3428, emissive: 0xffb45a, emissiveIntensity: 0.55, roughness: 0.3 })
  const p = new Piece('kiosk.walls', group)
  const [x0, x1, z0, z1] = [-4.4, 4.4, 13.6, 20.4]
  // The platform it stands on is wider than the pier.
  p.box(white, x0 - 1, x1 + 1, -0.2, 0.02, 12.6, z1 + 1, 0.02, 2)
  p.box(boards, x0, x1, 0, 3.1, z0, z1, 0.01, 1)
  for (const x of [x0, x1 - 0.12]) p.box(white, x, x + 0.12, 0, 3.1, z0 - 0.03, z0 + 0.09, 0.01, 1)
  // Shutters down over the counter, a door, two windows with a light left on.
  p.box(green, -1.7, 1.7, 1.02, 2.3, z0 - 0.05, z0 + 0.02, 0.01, 1)
  for (let i = 0; i < 12; i += 1) p.box(green, -1.68, 1.68, 1.05 + i * 0.104, 1.12 + i * 0.104, z0 - 0.075, z0 - 0.045, 0.012, 2)
  p.box(white, -1.85, 1.85, 0.94, 1.02, z0 - 0.34, z0, 0.014, 2)
  for (const s of [-1, 1]) {
    p.box(lit, s * 3 - 0.42, s * 3 + 0.42, 1.0, 2.2, z0 - 0.02, z0 + 0.01, 0, 1)
    for (const y of [0.92, 1.58, 2.2]) p.box(white, s * 3 - 0.5, s * 3 + 0.5, y, y + 0.08, z0 - 0.05, z0, 0.008, 1)
    for (const x of [-0.5, -0.04, 0.42]) p.box(white, s * 3 + x, s * 3 + x + 0.08, 0.92, 2.28, z0 - 0.05, z0, 0.008, 1)
  }
  // Verandah posts and a bullnose along the front.
  for (const x of [-4.2, -2.1, 2.1, 4.2]) {
    p.turned(white, x, 0, 12.75, [[0, 0], [0.08, 0], [0.08, 0.12], [0.05, 0.16], [0.045, 2.3], [0.075, 2.36], [0.075, 2.45], [0, 2.45]], 16)
    p.tube(white, [[x, 2.0, 12.78], [x, 2.24, 12.95], [x, 2.42, 13.3]], 0.022, 12)
  }
  p.box(white, x0 - 0.1, x1 + 0.1, 2.44, 2.58, 12.68, 12.82, 0.01, 1)
  const veranda = (u: number, v: number): readonly [number, number, number] => [x0 - 0.3 + (x1 - x0 + 0.6) * u, 2.56 + 0.62 * Math.sin((v * Math.PI) / 2), 12.55 + 1.15 * v]
  roof.side = DoubleSide
  p.cloth(roof, 2, 10, veranda, [9.4, 1.3])
  p.bake()
  // Hipped roof, cupola, flagpole.
  const top = new Piece('kiosk.roof', group)
  const hip = (a: readonly [number, number, number][], uv: number): void => {
    const g = new PlaneGeometry(1, 1, 1, 1)
    const at = g.getAttribute('position')
    ;[a[3]!, a[2]!, a[0]!, a[1]!].forEach((q, i) => at.setXYZ(i, ...q))
    g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 1.8, uv, 1.8, 0, 0, uv, 0]), 2))
    g.computeVertexNormals()
    top.add(roof, g, { keepUV: true })
  }
  const [e, r] = [3.08, 5.0]
  const [ex0, ex1, ez0, ez1] = [x0 - 0.35, x1 + 0.35, z0 - 0.35, z1 + 0.35]
  hip([[ex0, e, ez0], [ex1, e, ez0], [1, r, 17], [-1, r, 17]], 9)
  hip([[ex1, e, ez1], [ex0, e, ez1], [-1, r, 17], [1, r, 17]], 9)
  hip([[ex0, e, ez1], [ex0, e, ez0], [-1, r, 17], [-1, r, 17]], 7)
  hip([[ex1, e, ez0], [ex1, e, ez1], [1, r, 17], [1, r, 17]], 7)
  top.box(boards, -0.8, 0.8, 4.4, 5.7, 16.2, 17.8, 0.01, 1)
  for (const x of [-0.45, 0.05]) top.box(lit, x, x + 0.4, 4.95, 5.5, 16.17, 16.2, 0, 1)
  top.box(white, -0.95, 0.95, 5.68, 5.8, 16.05, 17.95, 0.02, 2)
  top.turned(roof, 0, 5.8, 17, [[1.2, 0], [0.95, 0.3], [0.5, 0.75], [0.12, 1.25], [0.05, 1.5], [0, 1.52]], 8)
  top.rod(white, [0, 7.2, 17], [0, 9.0, 17], 0.03, 0.018)
  top.ball(m.brass, 0, 9.03, 17, 0.06)
  top.bake()
  return group
}

/** City lights, palms and the breakwater. Shapes against the sky, nothing more. */
function roundTheBay(parent: Object3D, white: MeshStandardMaterial, dark: MeshStandardMaterial): { city: Group; yachts: Group } {
  const haze = mat(0x6d5a72, 1)
  const nearer = mat(0x2a2f3e, 1)
  const window = new MeshStandardMaterial({ color: 0x000000, emissive: 0xffc878, emissiveIntensity: 1.5 })
  const shore = new Piece('pier.shore', parent)
  // St Kilda behind, low and dark, with the Esplanade lights along it.
  shore.box(nearer, -120, 120, SEA - 0.5, 0.6, -92, -80, 0, 1)
  for (let i = 0; i < 44; i += 1) {
    const x = -112 + i * 5.2
    const h = 4 + ((i * 13) % 7) * 1.3
    shore.box(nearer, x, x + 4.6, 0.4, h, -98, -91, 0, 1)
    for (let k = 0; k < 3; k += 1) if ((i * 5 + k * 3) % 4 !== 0) shore.box(window, x + 0.8 + k * 1.2, x + 1.35 + k * 1.2, h * 0.55, h * 0.55 + 0.7, -90.96, -90.9, 0, 1)
    shore.ball(window, x + 2, 3.2, -80, 0.2)
  }
  shore.bake({ castShadow: false })
  const skyline = new Piece('pier.city', parent)
  // The city, across the water to the north-west.
  const towers = [9, 14, 11, 22, 17, 30, 24, 36, 27, 19, 33, 21, 15, 25, 12, 18, 10, 8]
  towers.forEach((h, i) => {
    const z = -58 + i * 6.4
    skyline.box(haze, 150, 156, SEA, h, z, z + 5, 0, 1)
    for (let k = 0; k < Math.floor(h / 3); k += 1) for (let w = 0; w < 3; w += 1) if ((i * 7 + k * 5 + w * 3) % 3 === 0) skyline.box(window, 149.8, 149.95, 2 + k * 2.8, 3 + k * 2.8, z + 0.6 + w * 1.5, z + 1.4 + w * 1.5, 0, 1)
  })
  // Port Melbourne along the waterline, so the towers stand on something.
  for (let i = 0; i < 34; i += 1) {
    const z = -110 + i * 6.4
    skyline.box(haze, 146, 150.5, SEA - 1, 2.2 + ((i * 7) % 5) * 0.8, z, z + 6.6, 0, 1)
    if (i % 3 !== 0) skyline.box(window, 145.8, 146, 1, 1.5, z + 2, z + 2.7, 0, 1)
  }
  skyline.box(haze, 144, 146.5, SEA - 1, 0.5, -130, 125, 0, 1)
  const city = skyline.bake({ castShadow: false })
  const paint = mat(0xd9d8d0, 0.5)
  const blue = mat(0x2a3f5c, 0.5)
  paint.side = blue.side = DoubleSide
  const harbour = new Piece('pier.yachts', parent)
  harbour.box(nearer, -46, -12, SEA - 0.4, SEA + 1.1, 26, 30, 0.3, 1)
  harbour.box(nearer, -46, -42, SEA - 0.4, SEA + 1.1, -6, 30, 0.3, 1)
  for (let i = 0; i < 11; i += 1) {
    const x = -38 + ((i * 11) % 24)
    const z = 2 + i * 1.9
    const hull = i % 3 === 0 ? blue : paint
    for (const side of [-1, 1]) harbour.cloth(hull, 14, 5, (u, v) => {
      const beam = 0.62 * Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * u)), 0.62) * (0.35 + 0.65 * Math.sin((v * Math.PI) / 2))
      return [x - 2.2 + u * 4.6 + u * v * 0.3, SEA - 0.25 + v * (0.95 + 0.25 * u * u), z + side * beam]
    }, [4, 1])
    harbour.box(white, x - 2.0, x + 1.5, SEA + 0.66, SEA + 0.72, z - 0.5, z + 0.5, 0.02, 1)
    harbour.box(white, x - 0.8, x + 0.9, SEA + 0.7, SEA + 1.15, z - 0.4, z + 0.4, 0.15, 3)
    harbour.rod(white, [x + 0.2, SEA + 0.7, z], [x + 0.2, SEA + 7.4 + (i % 4), z], 0.045, 0.025)
    harbour.rod(dark, [x + 0.2, SEA + 1.7, z], [x - 1.9, SEA + 1.75, z], 0.07)
  }
  const yachts = harbour.bake({ castShadow: false })
  asScenery(yachts)
  asScenery(city)
  return { city, yachts }
}

/** Low swell, and the sunset broken up in it. */
function seaMaterial(): ShaderMaterial {
  const mood = MOODS.dusk
  return new ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      sun: { value: mood.toSun },
      top: { value: new Color(mood.skyTop) },
      low: { value: new Color(mood.skyLow) },
    },
    vertexShader: /* glsl */ `
      uniform float time;
      varying vec3 vAt;
      void main() {
        vec3 p = position;
        p.y += 0.07 * sin(p.x * 0.7 + time * 0.9) * sin(p.z * 0.5 - time * 0.7);
        vAt = (modelMatrix * vec4(p, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 sun;
      uniform vec3 top;
      uniform vec3 low;
      varying vec3 vAt;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float swell(vec2 p) {
        return noise(p * 0.55 + vec2(time * 0.16, time * 0.3))
          + 0.5 * noise(p * mat2(0.8, -0.6, 0.6, 0.8) * 1.5 - vec2(time * 0.5, time * 0.2))
          + 0.24 * noise(p * 3.7 + vec2(-time * 0.7, time * 0.8));
      }
      void main() {
        vec3 toEye = cameraPosition - vAt;
        float far = length(toEye);
        vec3 v = toEye / far;
        // Ripples run together with distance, long before they are a pixel wide.
        float chop = 0.55 / (1.0 + far * far * 0.0022);
        vec2 e = vec2(0.09, 0.0);
        float h = swell(vAt.xz);
        vec3 n = normalize(vec3((h - swell(vAt.xz + e.xy)) / 0.09 * chop * 0.5, 1.0, (h - swell(vAt.xz + e.yx)) / 0.09 * chop * 0.5));
        vec3 r = reflect(-v, n);
        r.y = abs(r.y);
        vec3 sky = mix(low, top, smoothstep(-0.02, 0.5, r.y));
        float glow = max(dot(r, sun), 0.0);
        sky += vec3(1.0, 0.72, 0.42) * (pow(glow, 8.0) * 0.3 + pow(glow, 90.0) * 1.1);
        float fresnel = 0.12 + 0.88 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 deep = vec3(0.02, 0.05, 0.075);
        vec3 c = mix(deep, sky, fresnel);
        c = mix(c, low, smoothstep(60.0, 200.0, far) * 0.55);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}
