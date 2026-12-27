/**
 * Sculpts the 3D cast and writes public/models/<name>.glb.
 *
 *   npm run build:characters            all characters
 *   npm run build:characters -- miller  one character
 *
 * Phones load <name>-lite.glb, the same person with about 40% of the triangles.
 *
 * Units are metres. Characters stand on y = 0 and face +Z, so their left side
 * is +X. Arms are sculpted held away from the body; the game lowers them.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  capsule,
  clamp,
  column,
  ellipsoid,
  hex,
  mesh,
  mix,
  mixRgb,
  noise,
  roundBox,
  smax,
  smin,
  smooth,
  table,
  toGlb,
} from './sculpt.mjs'

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/models')
const ARM_ANGLE = (38 * Math.PI) / 180
const ARM = [Math.sin(ARM_ANGLE), -Math.cos(ARM_ANGLE)]

/** Joint positions for a body, from its main measurements. */
function skeleton(m) {
  const sx = m.shoulderX
  const sy = m.shoulderY
  const elbow = [sx + ARM[0] * m.upperArm, sy + ARM[1] * m.upperArm, m.armZ]
  const wrist = [elbow[0] + ARM[0] * m.foreArm, elbow[1] + ARM[1] * m.foreArm, m.armZ + 0.012]
  const bones = [
    { name: 'hips', parent: -1, at: [0, m.hipY, 0] },
    { name: 'spine', parent: 0, at: [0, m.waistY, 0] },
    { name: 'chest', parent: 1, at: [0, m.chestY, 0] },
    { name: 'neck', parent: 2, at: [0, m.neckY, -0.015] },
    { name: 'head', parent: 3, at: [0, m.neckY + 0.085, -0.005] },
  ]
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const i = bones.length
    bones.push(
      { name: `upperArm${side}`, parent: 2, at: [sx * s, sy, m.armZ] },
      { name: `foreArm${side}`, parent: i, at: [elbow[0] * s, elbow[1], elbow[2]] },
      { name: `hand${side}`, parent: i + 1, at: [wrist[0] * s, wrist[1], wrist[2]] },
      { name: `thigh${side}`, parent: 0, at: [m.legX * s, m.hipY - 0.05, 0] },
      { name: `shin${side}`, parent: i + 3, at: [(m.legX + 0.008) * s, m.kneeY, 0.008] },
      { name: `foot${side}`, parent: i + 4, at: [(m.legX + 0.012) * s, m.ankleY, -0.022] },
      { name: `toe${side}`, parent: i + 5, at: [(m.legX + 0.018) * s, 0.028, 0.105] },
    )
  }
  return { bones, elbow, wrist }
}

/** Weighting: which bones each point follows, and how much. */
function rig(m, sk) {
  const index = Object.fromEntries(sk.bones.map((b, i) => [b.name, i]))
  const pack = (list) => {
    const top = list.filter(([, w]) => w > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 4)
    const sum = top.reduce((t, [, w]) => t + w, 0)
    const joints = [0, 0, 0, 0]
    const weights = [0, 0, 0, 0]
    top.forEach(([name, w], i) => {
      joints[i] = index[name]
      weights[i] = w / sum
    })
    return { joints, weights }
  }
  const torso = (y) => {
    const spine = smooth(m.waistY - 0.07, m.waistY + 0.05, y)
    const chest = smooth(m.chestY - 0.09, m.chestY + 0.06, y)
    const neck = smooth(m.neckY - 0.02, m.neckY + 0.035, y)
    const head = smooth(m.neckY + 0.06, m.neckY + 0.105, y)
    return [
      ['hips', 1 - spine],
      ['spine', spine * (1 - chest)],
      ['chest', chest * (1 - neck)],
      ['neck', neck * (1 - head)],
      ['head', head],
    ]
  }
  const arm = (x, y, share) => {
    const side = x >= 0 ? 'L' : 'R'
    const t = (Math.abs(x) - m.shoulderX) * ARM[0] + (y - m.shoulderY) * ARM[1]
    const fore = smooth(m.upperArm - 0.05, m.upperArm + 0.05, t)
    const hand = smooth(m.upperArm + m.foreArm - 0.018, m.upperArm + m.foreArm + 0.018, t)
    return [
      [`upperArm${side}`, share * (1 - fore)],
      [`foreArm${side}`, share * fore * (1 - hand)],
      [`hand${side}`, share * hand],
    ]
  }
  const leg = (x, y, z) => {
    const left = smooth(-0.035, 0.035, x)
    const thigh = 1 - smooth(m.hipY - 0.15, m.hipY + 0.02, y)
    const shin = 1 - smooth(m.kneeY - 0.055, m.kneeY + 0.055, y)
    const foot = 1 - smooth(m.ankleY - 0.02, m.ankleY + 0.03, y)
    const toe = foot * smooth(0.07, 0.13, z)
    return [
      ['hips', 1 - thigh],
      ...[['L', left], ['R', 1 - left]].flatMap(([s, w]) => [
        [`thigh${s}`, w * thigh * (1 - shin)],
        [`shin${s}`, w * shin * (1 - foot)],
        [`foot${s}`, w * (foot - toe)],
        [`toe${s}`, w * toe],
      ]),
    ]
  }
  return { pack, torso, arm, leg }
}

/** A hand and its fingers, relaxed, in arm space. Returns a distance function. */
function hand(m, sk, size) {
  const [wx, wy, wz] = sk.wrist
  const d = ARM
  // Along the arm, across the palm (front to back), and out from the palm.
  const to = (u, v, w) => [wx + d[0] * u * size - d[1] * w * size, wy + d[1] * u * size + d[0] * w * size, wz + v * size]
  const cap = (a, b, ra, rb) => capsule(...to(...a), ...to(...b), ra * size, rb * size)
  const parts = [
    [cap([-0.03, 0, 0], [0.02, 0, 0], 0.027, 0.026), 0.02],
    [cap([0.03, 0.02, 0], [0.085, 0.026, 0.002], 0.017, 0.0155), 0.02],
    [cap([0.03, 0, 0.002], [0.09, 0.004, 0.004], 0.018, 0.016), 0.02],
    [cap([0.03, -0.02, 0], [0.082, -0.022, 0.002], 0.017, 0.015), 0.02],
    [cap([0.012, 0.022, -0.004], [0.05, 0.05, -0.014], 0.017, 0.0135), 0.018],
    [cap([0.05, 0.05, -0.014], [0.082, 0.056, -0.022], 0.0115, 0.0095), 0.006],
  ]
  const fingers = [[0.03, 0.09, 0.034, 0.028], [0.01, 0.095, 0.038, 0.032], [-0.01, 0.092, 0.036, 0.029], [-0.028, 0.082, 0.028, 0.024]]
  fingers.forEach(([v, u, a, b], i) => {
    const r = i === 3 ? 0.0082 : 0.0095
    const w1 = -0.006 - i * 0.002
    const w2 = -0.024 - i * 0.004
    parts.push([cap([u - 0.008, v, 0.002], [u + a, v, w1], r + 0.0008, r), 0.007])
    parts.push([cap([u + a, v, w1], [u + a + b, v - 0.001, w2], r, r - 0.0018), 0.003])
  })
  return (x, y, z) => {
    const ax = Math.abs(x)
    let f = 1
    for (const [p, k] of parts) f = smin(f, p(ax, y, z), k)
    return f
  }
}

/**
 * Head, sculpted around its own centre. `f` holds the features that make one
 * face different from another.
 */
function head(cx, cy, cz, f) {
  const s = f.scale ?? 1
  const at = (fn) => (x, y, z) => fn((x - cx) / s, (y - cy) / s, (z - cz) / s) * s
  const w = f.width
  const j = f.jaw
  const cranium = ellipsoid(0, 0.035, -0.014, 0.077 * w, 0.086, 0.096)
  const face = ellipsoid(0, -0.03, 0.026, 0.063 * w, 0.088, 0.064)
  const jaw = roundBox(0, -0.077, 0.024, 0.05 * j, 0.03, 0.05, 0.022)
  const chin = ellipsoid(0, -0.0985, 0.0725, 0.024 * j, 0.0155, 0.0155)
  const jawCorner = ellipsoid(0.051 * j, -0.064, -0.002, 0.016, 0.024, 0.024)
  const cheek = ellipsoid(0.043 * w, -0.021, 0.058, 0.02, 0.016, 0.02)
  const browIn = capsule(0.004, 0.017, 0.0875, 0.032, 0.0215, 0.081, 0.0085 * f.brow, 0.0085 * f.brow)
  const browOut = capsule(0.032, 0.0215, 0.081, 0.054, 0.013, 0.061, 0.0085 * f.brow, 0.007)
  const socket = ellipsoid(0.0315, -0.001, 0.0945, 0.0185, 0.0135, 0.0165)
  const eyeX = 0.0315
  const eyeY = -0.0025
  const eyeZ = 0.0715
  const lid = ellipsoid(eyeX, eyeY, eyeZ, 0.0158, 0.0152, 0.0154)
  const bag = capsule(eyeX - 0.012, eyeY - 0.0145, 0.081, eyeX + 0.013, eyeY - 0.0125, 0.075, 0.0042, 0.0038)
  const n = f.nose
  const bridge = capsule(0, 0.012, 0.086, 0, -0.026, 0.1 + 0.007 * n, 0.0072 * n, 0.0088 * n)
  const tip = ellipsoid(0, -0.0305, 0.101 + 0.009 * n, 0.0102 * n, 0.0088 * n, 0.0098 * n)
  const wing = ellipsoid(0.0112 * n, -0.0345, 0.0945 + 0.003 * n, 0.0062 * n, 0.0066 * n, 0.0092)
  const nostril = ellipsoid(0.0062 * n, -0.0405, 0.1005 + 0.003 * n, 0.0032, 0.0034, 0.0046)
  const muzzle = ellipsoid(0, -0.067, 0.0655, 0.032, 0.026, 0.0235)
  const lipU = capsule(0, -0.0632, 0.0905, 0.0235, -0.0668, 0.0785, 0.0044 * f.lips, 0.0024)
  const lipL = capsule(0, -0.0742, 0.089, 0.021, -0.0703, 0.0785, 0.0055 * f.lips, 0.0026)
  const fold = capsule(0.0185, -0.039, 0.0985, 0.0325, -0.064, 0.0855, 0.002, -0.002)
  const ear = ellipsoid(0, 0, 0, 0.0085, 0.031, 0.0185)
  const earBowl = ellipsoid(0.008, 0.003, 0.002, 0.0065, 0.019, 0.0105)
  const lobe = ellipsoid(0.001, -0.026, 0.005, 0.006, 0.009, 0.008)
  const temple = ellipsoid(0.082 * w, 0.02, 0.052, 0.016, 0.028, 0.026)

  const base = (px, y, z) => {
    const x = Math.abs(px)
    let d = smin(cranium(x, y, z), face(x, y, z), 0.05)
    d = smin(d, jaw(x, y, z), 0.026)
    d = smin(d, jawCorner(x, y, z), 0.03)
    d = smin(d, chin(x, y, z), 0.022)
    d = smin(d, cheek(x, y, z), 0.032)
    return smax(d, -temple(x, y, z), 0.03)
  }
  const skin = (px, y, z) => {
    const x = Math.abs(px)
    let d = base(px, y, z)
    d = smin(d, muzzle(x, y, z), 0.03)
    d = smin(d, browIn(x, y, z), 0.016)
    d = smin(d, browOut(x, y, z), 0.018)
    d = smax(d, -socket(x, y, z), 0.014)
    // Eyelids: a shell over the eye, cut open unless the eyes are closed.
    let l = lid(x, y, z)
    if (!f.eyesClosed) {
      const across = (x - eyeX) / 0.0142
      const upper = eyeY + f.eyeOpen * 0.8 * (1 - across * across * 0.95)
      const lower = eyeY - f.eyeOpen * 0.95 * (1 - across * across * 0.85)
      l = smax(l, Math.min(upper - y, y - lower), 0.0024)
    }
    d = smin(d, l, 0.004)
    d = smin(d, bag(x, y, z), 0.008 + 0.004 * (1 - f.age))
    d = smin(d, bridge(x, y, z), 0.013)
    d = smin(d, tip(x, y, z), 0.009)
    d = smin(d, wing(x, y, z), 0.008)
    d = smax(d, -nostril(x, y, z), 0.003)
    d = smax(d, -fold(x, y, z), 0.008 * f.age + 0.001)
    d = smin(d, lipU(x, y, z), 0.0045)
    d = smin(d, lipL(x, y, z), 0.005)
    // Ear, tilted back and turned out a little.
    const ex = x - 0.0765 * w
    const ey = y + 0.011
    const ez = z + 0.012
    const tx = ex * 0.94 + ez * 0.34
    const tz = -ex * 0.34 + ez * 0.94 - ey * 0.18
    let e = smin(ear(tx, ey, tz), lobe(tx, ey, tz), 0.008)
    e = smax(e, -earBowl(tx, ey, tz), 0.005)
    d = smin(d, e, 0.007)
    // Forehead lines.
    if (f.age > 0.5 && z > 0.05) {
      d += 0.0007 * smooth(0.035, 0.045, y) * (1 - smooth(0.062, 0.072, y)) * Math.sin(y * 640) * (1 - smooth(0.03, 0.045, x))
    }
    return d
  }
  const eyes = (px, y, z) => Math.hypot(Math.abs(px) - eyeX, y - eyeY, z - eyeZ) - 0.0136
  const browHair = (px, y, z) => {
    // A thin layer that follows the skin, so brows never float or sink.
    const x = Math.abs(px)
    const a = capsule(0.0125, 0.0165 + (f.browLift ?? 0), 0, 0.034, 0.0222, 0, 0.0036 * f.browHair, 0.0034 * f.browHair)(x, y, 0)
    const b = capsule(0.034, 0.0222, 0, 0.0525, 0.0145, 0, 0.0034 * f.browHair, 0.0012)(x, y, 0)
    if (z < 0.04) return 0.02
    const layer = Math.abs(skin(px, y, z) - 0.0002) - 0.0017
    return smax(smin(a, b, 0.004), layer, 0.0025)
  }
  return { at, base, raw: skin, skin: at(skin), eyes: at(eyes), brows: at(browHair), eyeX, eyeY, eyeZ }
}

const EYE_WHITE = hex(0xc9c0b6)

/** Colour for a face point, in head space. */
function facePaint(f, x, y, z) {
  const ax = Math.abs(x)
  const skin = hex(f.skin)
  let c = skin
  const flush = hex(f.flush)
  c = mixRgb(c, flush, 0.45 * Math.exp(-(((ax - 0.043) / 0.02) ** 2) - ((y + 0.028) / 0.018) ** 2) * (z > 0 ? 1 : 0))
  c = mixRgb(c, flush, 0.5 * Math.exp(-((ax / 0.014) ** 2) - ((y + 0.036) / 0.013) ** 2) * smooth(0.09, 0.105, z))
  c = mixRgb(c, flush, 0.5 * smooth(0.072, 0.084, ax) * (1 - smooth(-0.005, 0.03, z)))
  // Darker skin round the eyes.
  c = mixRgb(c, hex(f.shadow), 0.55 * Math.exp(-(((ax - 0.031) / 0.017) ** 2) - ((y + 0.004) / 0.013) ** 2) * (z > 0.05 ? 1 : 0))
  if (f.stubble > 0) {
    const beard =
      smooth(-0.036, -0.052, y) * smooth(-0.03, 0.01, z) * (1 - 0.85 * Math.exp(-((ax / 0.022) ** 2) - ((y + 0.068) / 0.0075) ** 2))
    c = mixRgb(c, hex(f.stubbleColor), f.stubble * beard * (0.85 + 0.15 * noise(x * 900, y * 900, z * 900)))
  }
  const edge = -0.0685
  const lip =
    (1 - smooth(0.017, 0.0235, ax)) *
    smooth(edge - 0.0098 * f.lips, edge - 0.0068 * f.lips, y) *
    (1 - smooth(edge + 0.0064 * f.lips, edge + 0.009 * f.lips, y)) *
    (z > 0.07 ? 1 : 0)
  c = mixRgb(c, hex(f.lipColor), 0.8 * lip)
  // The line where the lips meet, and lashes along the upper lid.
  if (z > 0.07) c = mixRgb(c, hex(0x3a1d18), 0.85 * Math.exp(-(((y - edge) / 0.0019) ** 2)) * (1 - smooth(0.018, 0.026, ax)))
  const m = 1 + 0.05 * noise(x * 160, y * 160, z * 160)
  return c.map((v) => v * m)
}

/** Round eyes painted with an iris, a pupil and a catchlight. */
function eyePaint(h, f, x, y, z) {
  const dx = Math.abs(x) - h.eyeX
  const dy = y - h.eyeY
  const r = Math.hypot(dx, dy)
  if (z < h.eyeZ) return EYE_WHITE
  if (Math.hypot(dx - 0.002, dy - 0.0022) < 0.0011) return [1, 1, 1]
  if (r < 0.0026) return hex(0x0a0808)
  const lidShade = 1 - 0.55 * smooth(0.0005, 0.005, dy)
  const c = r < 0.0068 ? mixRgb(hex(f.iris), hex(0x15100c), smooth(0.005, 0.0068, r)) : mixRgb(EYE_WHITE, hex(0xa67b6c), smooth(0.008, 0.013, r))
  return c.map((v) => v * lidShade)
}

/** Turn a part definition into finished triangles with colour, shade and weights. */
function finish(def, everything, others) {
  const g = mesh(def.sdf, def.bounds, def.cell)
  const col = []
  const joints = []
  const weights = []
  for (let v = 0; v < g.pos.length; v += 3) {
    const [x, y, z] = [g.pos[v], g.pos[v + 1], g.pos[v + 2]]
    const n = [g.nrm[v], g.nrm[v + 1], g.nrm[v + 2]]
    // Soft shading where surfaces sit close together: collars, armpits, folds.
    let shade = 0
    for (let i = 1; i <= 5; i += 1) {
      const step = 0.009 * i * (def.shadeScale ?? 1)
      shade += Math.max(0, step - everything(x + n[0] * step, y + n[1] * step, z + n[2] * step)) / (step * 5)
    }
    const light = clamp(1 - shade * (def.shade ?? 0.75), 0.25, 1)
    const c = def.paint(x, y, z, n)
    col.push(c[0] * light, c[1] * light, c[2] * light, 1)
    const w = def.weigh(x, y, z)
    joints.push(...w.joints)
    weights.push(...w.weights)
  }
  // Drop triangles buried inside another part: scalp under hair, neck under
  // the collar. They cost time and can never be seen.
  const part = { name: def.name, roughness: def.roughness, metalness: def.metalness, pos: [], nrm: [], col: [], joints: [], weights: [], idx: [] }
  const buried = []
  for (let v = 0; v < g.pos.length; v += 3) buried.push(others(def, g.pos[v], g.pos[v + 1], g.pos[v + 2]) < -(def.bury ?? 0.0045))
  const map = new Map()
  for (let t = 0; t < g.idx.length; t += 3) {
    const tri = [g.idx[t], g.idx[t + 1], g.idx[t + 2]]
    if (tri.every((i) => buried[i])) continue
    for (const i of tri) {
      if (!map.has(i)) {
        map.set(i, map.size)
        part.pos.push(...g.pos.slice(i * 3, i * 3 + 3))
        part.nrm.push(...g.nrm.slice(i * 3, i * 3 + 3))
        for (const [k, list] of [['col', col], ['joints', joints], ['weights', weights]]) part[k].push(...list.slice(i * 4, i * 4 + 4))
      }
      part.idx.push(map.get(i))
    }
  }
  return part
}

/** Thin parts tear if they are built any coarser. */
const THIN = new Set(['collar', 'pockets', 'epaulettes', 'peak', 'band', 'tie', 'badge', 'eyes', 'brows', 'glasses', 'moustache', 'cigarette', 'star', 'buckle', 'cuffs'])

/** Everyone is built twice: in full, and lighter for phones. */
function write(name, sk, defs) {
  bake(name, sk, defs)
  // Faces keep most of their detail; cloth, hair and hands give up the rest.
  bake(`${name}-lite`, sk, defs.map((def) => ({ ...def, cell: def.cell * (THIN.has(def.name) ? 1.08 : def.name === 'skin' ? 1.4 : 1.6) })))
}

function bake(name, sk, defs) {
  const near = (skip, x, y, z) => {
    let d = 1
    for (const def of defs) {
      if (def === skip) continue
      const b = def.bounds
      if (x < b[0] - 0.05 || x > b[1] + 0.05 || y < b[2] - 0.05 || y > b[3] + 0.05 || z < b[4] - 0.05 || z > b[5] + 0.05) continue
      const v = def.sdf(x, y, z)
      if (v < d) d = v
    }
    return d
  }
  const parts = defs.map((def) => finish(def, (x, y, z) => near(null, x, y, z), near))
  mkdirSync(OUT, { recursive: true })
  const file = toGlb(name, sk.bones, parts)
  writeFileSync(path.join(OUT, `${name}.glb`), file)
  const tris = parts.map((p) => `${p.name} ${p.idx.length / 3}`)
  console.log(`${name}: ${parts.reduce((t, p) => t + p.idx.length / 3, 0)} triangles, ${(file.length / 1024).toFixed(0)} KB (${tris.join(', ')})`)
}

/** One colour with a little variation, so nothing looks like flat plastic. */
const plain = (c, amount = 0.05, scale = 40) => {
  const base = hex(c)
  return (x, y, z) => {
    const k = 1 + amount * noise(x * scale, y * scale, z * scale)
    return base.map((v) => v * k)
  }
}

// === Shared clothing =========================================================

/** Pressed trousers, a belt and its buckle. */
function trouserShapes(m) {
  const pelvis = column([
    [0.84, 0.172, 0.125, -0.014], [0.9, 0.181, 0.134, -0.012], [0.96, 0.181, 0.135, -0.005], [1.03, 0.181, 0.138, 0.002],
  ])
  const thigh = capsule(m.legX - 0.008, 0.885, -0.004, m.legX + 0.006, m.kneeY, 0.012, 0.096, 0.071)
  const calf = capsule(m.legX + 0.006, m.kneeY, 0.012, m.legX + 0.01, 0.075, -0.014, 0.071, 0.064)
  const trousers = (x, y, z) => {
    const ax = Math.abs(x)
    const legs = smin(thigh(ax, y, z), calf(ax, y, z), 0.04)
    const seat = ellipsoid(0.075, 0.915, -0.072, 0.088, 0.088, 0.07)(ax, y, z)
    let d = smin(smin(pelvis(x, y, z), seat, 0.05), legs, 0.055)
    // Pressed crease, then breaks at the knee, hip and hem.
    const lx = ax - (m.legX + 0.006)
    if (y < 0.86) d -= 0.0052 * Math.exp(-((lx / 0.011) ** 2)) * smooth(0.86, 0.7, y)
    const knee = Math.exp(-(((y - 0.49) / 0.09) ** 2)) * (z < 0.02 ? 1 : 0.5)
    const hem = Math.exp(-(((y - 0.12) / 0.065) ** 2))
    const hip = Math.exp(-(((y - 0.87) / 0.05) ** 2)) * (z > 0 ? 1 : 0.4)
    d -= (0.009 * knee + 0.0115 * hem + 0.008 * hip + 0.0028) * noise(lx * 14 + y * 6, y * 27 + ax * 12, z * 12)
    d = smax(d, y - 1.018, 0.004)
    return smax(d, 0.05 - y, 0.004)
  }
  const belt = (x, y, z) => {
    return smax(pelvis(x, clamp(y, 0.98, 1.03), z) - 0.0085, Math.abs(y - 1.006) - 0.0185, 0.011)
  }
  const buckleZ = 0.138 + 0.002 + 0.0085
  const buckle = (x, y, z) =>
    Math.max(roundBox(0, 1.006, buckleZ, 0.024, 0.0195, 0.004, 0.003)(x, y, z), -roundBox(0.002, 1.006, buckleZ, 0.016, 0.0125, 0.02, 0.002)(x, y, z))

  return { pelvis, trousers, belt, buckle }
}

/** Laced leather shoes. */
function shoeShape(m) {
  const fx = m.legX + 0.016
  return (x, y, z) => {
    const ax = Math.abs(x) - z * 0.06
    const toe = ellipsoid(fx, 0.03, 0.128, 0.051, 0.037, 0.083)
    const mid = ellipsoid(fx, 0.045, 0.045, 0.043, 0.05, 0.095)
    const heel = ellipsoid(fx, 0.05, -0.05, 0.039, 0.058, 0.046)
    const ankle = capsule(fx - 0.004, 0.05, -0.028, fx - 0.004, 0.13, -0.022, 0.043, 0.041)
    let d = smin(smin(toe(ax, y, z), mid(ax, y, z), 0.04), smin(heel(ax, y, z), ankle(ax, y, z), 0.03), 0.035)
    d = smin(d, capsule(fx, 0.086, 0.05, fx, 0.06, 0.098, 0.012, 0.012)(ax, y, z), 0.02)
    // Toe cap seam.
    d += 0.0016 * Math.exp(-(((z - 0.142) / 0.0025) ** 2))
    // Welt and sole, with a raised heel block.
    const outline = Math.min(ellipsoid(fx, 0.012, 0.108, 0.054, 0.5, 0.108)(ax, 0.012, z), ellipsoid(fx, 0.012, -0.042, 0.043, 0.5, 0.056)(ax, 0.012, z))
    const waist = Math.max(Math.abs(ax - fx) - 0.036, Math.abs(z - 0.03) - 0.07)
    const plan = smin(outline, waist, 0.03)
    const arch = z > -0.012 && z < 0.04 ? 0.011 : 0
    const sole = smax(plan - 0.003, Math.max(y - 0.022, arch - y), 0.012)
    return Math.min(smax(d, 0.012 - y, 0.004), sole)
  }
}

/** A folded shirt collar lying on the given chest. */
function collarShape(chestShape) {
  return (x, y, z) => {
    // A folded collar: a tilted band, open at the front, with two points.
    const cz = z + 0.022
    const rr = Math.hypot(x, cz * 0.96)
    const top = 1.574 - 0.026 * smooth(-0.02, 0.07, cz)
    const flare = 0.0675 + 0.022 * smooth(top, top - 0.05, y)
    let d = smax(Math.abs(rr - flare) - 0.0052, Math.max(y - top, top - 0.046 - y), 0.005)
    const ax = Math.abs(x)
    const front = ax * 0.72 + (1.548 - y) * 0.42 - 0.004
    d = Math.max(d, z > 0 ? -front : -1)
    // The points lie flat on the shirt front.
    const p = capsule(0.024, 1.54, 0, 0.05, 1.482, 0, 0.0165, 0.003)(ax, y, 0)
    const flat = Math.abs(chestShape(x, y, z) - 0.0085) - 0.0042
    return smin(d, z > 0 ? smax(p, flat, 0.004) : 1, 0.006)
  }
}

/**
 * Short back and sides. `recede` lifts the hairline, `slick` combs it straight
 * back, `full` thickens it.
 */
function shortHair(h, { recede = 0, slick = false, full = 1 } = {}) {
  const hairLine = (x, y, z) => {
    // Where hair is allowed, in head space. Negative is hair.
    const ax = Math.abs(x)
    const front = 0.078 + recede * (0.6 + 0.7 * smooth(0.012, 0.04, ax)) - 0.02 * smooth(0.028, 0.052, ax) - 0.004 * Math.cos(x * 90)
    const side = mix(front, -0.018, smooth(0.052, 0.022, z))
    const back = mix(side, -0.062, smooth(-0.012, -0.05, z))
    const round = Math.hypot((z + 0.012) / 0.024, (y + 0.012) / 0.036) - 1
    return Math.max(back - y, -round * 0.02)
  }
  return h.at((x, y, z) => {
    const top = smooth(0.03, 0.1, y)
    const thick = (0.0042 + 0.0105 * top + 0.0025 * smooth(0.03, 0.08, z) * top) * full
    // Short, combed forward and to one side, or in lines from front to back.
    const s = slick ? noise(x * 260, y * 60 + 9, z * 12) * 0.0013 : noise(x * 210 + z * 60, y * 90, z * 70) * 0.0016 + noise(x * 480 + z * 90, y * 200, z * 130) * 0.0008
    // Taper to nothing at the hairline, so it grows out of the scalp.
    const line = hairLine(x, y, z)
    const taper = smooth(-0.002, 0.024, -line)
    const shell = h.base(x, y, z) - 0.0012 - (thick + s * (0.6 + top)) * taper
    return smax(shell, line * 0.75, 0.003)
  })
}

// === Detective Miller ========================================================

function miller() {
  const m = {
    hipY: 0.985, waistY: 1.09, chestY: 1.27, neckY: 1.545, shoulderX: 0.194, shoulderY: 1.442, armZ: -0.012,
    upperArm: 0.292, foreArm: 0.262, legX: 0.102, kneeY: 0.515, ankleY: 0.092,
  }
  const sk = skeleton(m)
  const r = rig(m, sk)
  const f = {
    width: 1.0, jaw: 1.1, brow: 1.12, nose: 1.08, lips: 0.9, age: 0.85, eyesClosed: false, eyeOpen: 0.0047, browHair: 1.1,
    skin: 0xbd8f76, flush: 0xa5604f, shadow: 0x8b5b49, lipColor: 0x9a5c50, stubble: 0.5, stubbleColor: 0x5d524c, iris: 0x5f7487,
  }
  const HY = 1.722
  const HZ = 0.012
  const h = head(0, HY, HZ, f)
  const neck = capsule(0, 1.47, -0.03, 0, 1.665, -0.016, 0.066, 0.058)
  const adam = ellipsoid(0, 1.6, 0.034, 0.009, 0.014, 0.009)

  const torso = column([
    [0.94, 0.176, 0.128, -0.002], [1.02, 0.183, 0.139, 0.004], [1.08, 0.194, 0.152, 0.012], [1.17, 0.191, 0.152, 0.013],
    [1.28, 0.199, 0.146, 0.007], [1.37, 0.198, 0.134, 0], [1.43, 0.17, 0.112, -0.012], [1.48, 0.115, 0.09, -0.02], [1.55, 0.07, 0.072, -0.02],
  ])
  const A = [m.shoulderX, m.shoulderY, m.armZ]
  const E = sk.elbow
  const W = sk.wrist
  const upper = capsule(A[0] - 0.014, A[1] - 0.012, A[2], ...E, 0.069, 0.057)
  const fore = capsule(...E, W[0] - ARM[0] * 0.02, W[1] - ARM[1] * 0.02, W[2], 0.057, 0.041)
  const alongArm = (x, y) => (Math.abs(x) - A[0]) * ARM[0] + (y - A[1]) * ARM[1]
  const armLen = m.upperArm + m.foreArm
  const sleeve = (x, y, z) => {
    const ax = Math.abs(x)
    const t = alongArm(x, y)
    let d = smin(upper(ax, y, z), fore(ax, y, z), 0.03)
    // Gathers at the elbow and above the cuff.
    const elbow = Math.exp(-(((t - m.upperArm) / 0.075) ** 2))
    const low = smooth(armLen - 0.15, armLen - 0.05, t)
    const spiral = t * 46 + z * 26
    d -= (0.0085 * elbow + 0.0075 * low + 0.0028) * noise(spiral, x * 8, z * 16) * smooth(0.02, 0.12, t)
    // Buttoned cuff: a firmer band at the wrist.
    const cuff = smax(Math.abs(t - (armLen - 0.02)) - 0.033, fore(ax, y, z) - 0.004, 0.008)
    d = Math.min(Math.max(d, t - (armLen - 0.03)), cuff)
    return d
  }
  const chestShape = (x, y, z) => {
    let d = torso(x, y, z)
    d = smin(d, ellipsoid(0.085, 1.375, 0.066, 0.088, 0.066, 0.058)(Math.abs(x), y, z), 0.05)
    d = smin(d, capsule(0.045, 1.508, -0.032, 0.165, 1.448, -0.018, 0.046, 0.054)(Math.abs(x), y, z), 0.05)
    return d
  }
  const shirt = (x, y, z) => {
    let d = smin(chestShape(x, y, z), sleeve(x, y, z), 0.045)
    // Shirt bloused over the belt, with pull lines.
    const waist = Math.exp(-(((y - 1.07) / 0.05) ** 2))
    d -= waist * (0.004 + 0.009 * noise(x * 30, y * 9, z * 30))
    const side = smooth(0.05, 0.16, Math.abs(x))
    d -= (0.0022 + 0.0045 * side) * noise(Math.abs(x) * 15 + y * 25, y * 9 - Math.abs(x) * 16, z * 13)
    // Creases running into the armpit.
    const pit = Math.exp(-(((Math.abs(x) - 0.165) / 0.055) ** 2) - ((y - 1.36) / 0.07) ** 2)
    d -= 0.0055 * pit * Math.sin((Math.abs(x) * 0.8 + y * 0.9) * 150)
    // Placket and chest pocket.
    if (z > 0.05) {
      d -= 0.0016 * (1 - smooth(0.013, 0.016, Math.abs(x)))
      d -= 0.0018 * (1 - smooth(0.047, 0.05, Math.abs(x - 0.098))) * (1 - smooth(0.054, 0.057, Math.abs(y - 1.345)))
    }
    d = smax(d, 1.012 - y, 0.012)
    return smax(d, y - 1.545, 0.01)
  }
  const frontZ = (y) => {
    let lo = 0
    let hi = 0.24
    for (let i = 0; i < 22; i += 1) {
      const mid = (lo + hi) / 2
      if (chestShape(0, y, mid) < 0) lo = mid
      else hi = mid
    }
    return hi
  }
  const frontTable = table(Array.from({ length: 32 }, (_, i) => [1.0 + i * 0.018, frontZ(1.0 + i * 0.018)]))
  const tie = (x, y, z) => {
    const yy = clamp(y, 1.03, 1.53)
    const fz = frontTable(yy)[0] + 0.0085 + 0.006 * Math.exp(-(((yy - 1.06) / 0.05) ** 2))
    const half = y > 1.505 ? mix(0.0135, 0.021, smooth(1.505, 1.54, y)) : mix(0.045, 0.0145, smooth(1.08, 1.5, y))
    const tip = Math.max(0, 1.075 - y) * 0.95
    const curve = z - fz + x * x * 2.2
    const blade = smax(Math.abs(x) - half + tip, Math.abs(curve) - 0.0052, 0.008)
    const knot = ellipsoid(0, 1.523, frontTable(1.523)[0] + 0.012, 0.021, 0.021, 0.0125)
    return smin(Math.max(blade, 1.03 - y, y - 1.52), Math.max(knot(x, y, z), y - 1.54), 0.006)
  }

  const { trousers, belt, buckle } = trouserShapes(m)
  const shoes = shoeShape(m)
  const collar = collarShape(chestShape)
  const hair = shortHair(h)
  const hands = hand(m, sk, 1.08)

  const skinAll = (x, y, z) => {
    const d = h.skin(x, y, z)
    let n = smin(neck(x, y, z), adam(x, y, z), 0.03)
    n = Math.max(n, 1.49 - y)
    return smin(d, n, 0.026)
  }
  const hairPaint = (x, y, z) => {
    const grey = smooth(0.05, -0.02, y - HY) * 0.65 + 0.16
    const s = 0.5 + 0.5 * noise(x * 520 + z * 80, y * 160, z * 160)
    return mixRgb(hex(0x2b2320), hex(0x8d8680), clamp(grey * (0.4 + s), 0, 0.85))
  }
  const byTorso = (x, y) => r.pack(r.torso(y))
  const byShirt = (x, y, z) => {
    const share = smooth(-0.03, 0.03, chestShape(x, y, z) - sleeve(x, y, z)) * smooth(0.1, 0.17, Math.abs(x))
    return r.pack([...r.torso(Math.min(y, m.neckY - 0.03)).map(([n, w]) => [n, w * (1 - share)]), ...r.arm(x, y, share)])
  }
  const onHead = () => r.pack([['head', 1]])
  const byLeg = (x, y, z) => r.pack(r.leg(x, Math.max(y, m.ankleY + 0.03), z))
  const byFoot = (x, y, z) => r.pack(r.leg(x, Math.min(y, m.ankleY - 0.02), z))
  const reach = W[0] + 0.16
  const defs = [
    { name: 'skin', roughness: 0.58, cell: 0.0032, bounds: [-0.105, 0.105, 1.485, 1.86, -0.14, 0.15], sdf: skinAll, shade: 0.7, shadeScale: 0.55,
      paint: (x, y, z) => facePaint(f, x, y - HY, z - HZ), weigh: (x, y) => r.pack(r.torso(Math.max(y, m.neckY))) },
    { name: 'hands', roughness: 0.6, cell: 0.0072, bounds: [-reach, reach, W[1] - 0.2, W[1] + 0.05, -0.08, 0.1], sdf: hands, shadeScale: 0.5,
      paint: plain(0xbb8568, 0.08, 90), weigh: (x, y) => r.pack(r.arm(x, y, 1)) },
    { name: 'eyes', roughness: 0.12, cell: 0.0026, bounds: [-0.05, 0.05, HY - 0.02, HY + 0.016, HZ + 0.054, HZ + 0.09], sdf: h.eyes, shade: 0.35, shadeScale: 0.2,
      paint: (x, y, z) => eyePaint(h, f, x, y - HY, z - HZ), weigh: onHead },
    { name: 'hair', roughness: 0.72, cell: 0.0058, bounds: [-0.1, 0.1, HY - 0.075, HY + 0.15, HZ - 0.14, HZ + 0.125], sdf: hair, shade: 0.5, shadeScale: 0.4, paint: hairPaint, weigh: onHead },
    { name: 'brows', roughness: 0.85, cell: 0.0024, bounds: [-0.062, 0.062, HY + 0.006, HY + 0.034, HZ + 0.045, HZ + 0.11], sdf: h.brows, shade: 0.2, paint: plain(0x51443d, 0.2, 500), weigh: onHead },
    { name: 'shirt', roughness: 0.82, cell: 0.0135, bounds: [-reach, reach, 0.98, 1.57, -0.2, 0.2], sdf: shirt, paint: plain(0xe7e5df, 0.02), weigh: byShirt },
    { name: 'collar', roughness: 0.8, cell: 0.0048, bounds: [-0.11, 0.11, 1.48, 1.585, -0.13, 0.12], sdf: collar, shadeScale: 0.5, paint: plain(0xecebe6, 0.02), weigh: (x, y) => r.pack(r.torso(Math.min(y, m.neckY - 0.005))) },
    { name: 'tie', roughness: 0.62, cell: 0.0058, bounds: [-0.06, 0.06, 1.02, 1.56, 0.03, 0.2], sdf: tie, shade: 0.4, shadeScale: 0.4,
      paint: (x, y) => mixRgb(hex(0x32353d), hex(0x4c505b), 0.5 + 0.5 * Math.sin((x + y) * 420)), weigh: (x, y) => r.pack(r.torso(Math.min(y, m.neckY - 0.02))) },
    { name: 'trousers', roughness: 0.88, cell: 0.0145, bounds: [-0.26, 0.26, 0.03, 1.04, -0.18, 0.18], sdf: trousers, paint: plain(0x43464c, 0.05, 60), weigh: byLeg },
    { name: 'belt', roughness: 0.42, cell: 0.0085, bounds: [-0.21, 0.21, 0.975, 1.04, -0.17, 0.17], sdf: belt, shade: 0.4, paint: plain(0x17130f, 0.1), weigh: byTorso },
    { name: 'buckle', roughness: 0.28, metalness: 0.9, cell: 0.0042, bounds: [-0.035, 0.035, 0.978, 1.034, 0.13, 0.165], sdf: buckle, shade: 0.2, paint: plain(0xc4bfae, 0), weigh: byTorso },
    { name: 'shoes', roughness: 0.3, cell: 0.0085, bounds: [-0.2, 0.2, -0.008, 0.18, -0.12, 0.24], sdf: shoes, shade: 0.5, paint: plain(0x14110f, 0.1), weigh: byFoot },
  ]
  write('miller', sk, defs)
}

// === Crystal =================================================================

/** Crystal as Miller finds her: at rest, eyes closed, in the cream dress. */
function crystal() {
  const m = {
    hipY: 0.9, waistY: 1.02, chestY: 1.16, neckY: 1.385, shoulderX: 0.152, shoulderY: 1.3, armZ: -0.01,
    upperArm: 0.262, foreArm: 0.235, legX: 0.08, kneeY: 0.47, ankleY: 0.08,
  }
  const sk = skeleton(m)
  const r = rig(m, sk)
  const f = {
    scale: 0.94, width: 0.95, jaw: 0.84, brow: 0.75, nose: 0.84, lips: 1.08, age: 0, eyesClosed: true, eyeOpen: 0, browHair: 0.62, browLift: 0.0045,
    skin: 0xd3b4a0, flush: 0xc49a8a, shadow: 0xa98679, lipColor: 0xb27f76, stubble: 0, stubbleColor: 0, iris: 0x5f7487,
  }
  const HY = 1.55
  const HZ = 0.004
  const h = head(0, HY, HZ, f)
  const neck = capsule(0, 1.32, -0.025, 0, 1.49, -0.012, 0.05, 0.045)
  const A = [m.shoulderX, m.shoulderY, m.armZ]
  const E = sk.elbow
  const W = sk.wrist
  const upperArm = capsule(...A, ...E, 0.042, 0.034)
  const foreArm = capsule(...E, ...W, 0.035, 0.0235)
  const upperBody = column([
    [0.94, 0.14, 0.1, 0], [1.02, 0.12, 0.092, 0], [1.1, 0.126, 0.097, 0.004], [1.2, 0.14, 0.1, 0.004],
    [1.27, 0.137, 0.088, -0.006], [1.315, 0.1, 0.07, -0.015], [1.36, 0.052, 0.052, -0.02],
  ])
  const legs = (ax, y, z) =>
    smin(capsule(m.legX, 0.84, 0, m.legX + 0.006, m.kneeY, 0.01, 0.078, 0.05)(ax, y, z), capsule(m.legX + 0.006, m.kneeY, 0.01, m.legX + 0.01, 0.07, -0.016, 0.052, 0.033)(ax, y, z), 0.04)
  const feet = (ax, y, z) => smin(capsule(m.legX + 0.012, 0.06, -0.03, m.legX + 0.018, 0.028, 0.13, 0.03, 0.022)(ax, y, z), 1, 0.01)
  const hands = hand(m, sk, 0.9)
  const skin = (x, y, z) => {
    const ax = Math.abs(x)
    let body = smin(smin(neck(x, y, z), upperBody(x, y, z), 0.04), smin(upperArm(ax, y, z), foreArm(ax, y, z), 0.03), 0.035)
    body = smin(body, smin(legs(ax, y, z), feet(ax, y, z), 0.03), 0.03)
    body = smin(body, hands(x, y, z), 0.018)
    return y > 1.36 ? smin(h.skin(x, y, z), body, 0.024) : body
  }
  const dressBody = column([
    [0.5, 0.235, 0.165, 0.01], [0.62, 0.22, 0.158, 0.008], [0.76, 0.196, 0.146, 0.004], [0.88, 0.173, 0.13, 0], [0.96, 0.146, 0.108, 0],
    [1.02, 0.127, 0.099, 0], [1.1, 0.133, 0.104, 0.004], [1.2, 0.147, 0.107, 0.004], [1.27, 0.144, 0.095, -0.006], [1.33, 0.095, 0.075, -0.015],
  ])
  const dress = (x, y, z) => {
    const ax = Math.abs(x)
    let d = smin(dressBody(x, y, z), ellipsoid(0.062, 1.185, 0.058, 0.06, 0.058, 0.05)(ax, y, z), 0.05)
    d = smin(d, capsule(A[0] - 0.01, A[1], A[2], A[0] + ARM[0] * 0.06, A[1] + ARM[1] * 0.06, A[2], 0.05, 0.05)(ax, y, z), 0.03)
    const t = (ax - A[0]) * ARM[0] + (y - A[1]) * ARM[1]
    if (ax > A[0]) d = smax(d, t - 0.085, 0.004)
    // Skirt gathers from the waist seam.
    const skirt = smooth(1.0, 0.8, y)
    d -= skirt * 0.008 * Math.sin(Math.atan2(x, z) * 17 + noise(x * 6, y * 5, z * 6) * 2)
    d -= 0.004 * noise(x * 24, y * 17, z * 24) + 0.003 * Math.exp(-(((y - 1.02) / 0.008) ** 2))
    // V neckline.
    const v = ax * 0.92 + (1.225 - y) * 0.4
    if (z > -0.02) d = smax(d, -v, 0.004)
    d = smax(d, y - 1.335, 0.004)
    return smax(d, 0.5 - y, 0.004)
  }
  const hair = h.at((x, y, z) => {
    const ax = Math.abs(x)
    const strand = noise(Math.atan2(x, z + 0.02) * 17, y * 8, 3) * 0.0055 + noise(Math.atan2(x, z + 0.02) * 32, y * 12, 9) * 0.0016
    const frontEdge = 0.056 + 0.03 * Math.exp(-(((x + 0.018) / 0.022) ** 2))
    const line = Math.max(mix(frontEdge, -0.2, smooth(0.04, 0.0, z)) - y, -99)
    const shell = smax(h.base(x, y, z) - 0.0145 - strand, line * 0.8, 0.01)
    const fall = smin(capsule(0.068, 0.02, -0.01, 0.079, -0.115, -0.006, 0.026, 0.03)(ax, y, z), ellipsoid(0, -0.06, -0.07, 0.078, 0.115, 0.045)(x, y, z), 0.05) - strand * 1.6
    return smin(shell, fall, 0.022)
  })
  const hairPaint = (x, y, z) => {
    const s = 0.5 + 0.5 * noise(Math.atan2(x, z) * 40, (y - HY) * 12, 5)
    return mixRgb(hex(0x9c7440), hex(0xd9b982), clamp(s * 1.1 - 0.05, 0, 1))
  }
  const dressPaint = (x, y, z) => {
    const spot = noise(x * 62, y * 62, z * 62)
    return mixRgb(hex(0xe6dcc6), hex(spot > 0 ? 0xc79a92 : 0x9aa386), smooth(0.42, 0.62, Math.abs(spot)) * 0.55)
  }
  const arms = (x, y, z) => smooth(-0.025, 0.025, upperBody(x, y, z) - upperArm(Math.abs(x), y, z)) * smooth(0.08, 0.14, Math.abs(x))
  const byUpper = (x, y, z, cap) => {
    const share = y > m.neckY - 0.03 ? 0 : arms(x, y, z)
    return r.pack([...r.torso(Math.min(y, cap)).map(([n, w]) => [n, w * (1 - share)]), ...r.arm(x, y, share)])
  }
  const reach = W[0] + 0.15
  const paint = (x, y, z) => {
    const onFace = y > 1.42
    const c = onFace ? facePaint(f, x / f.scale, (y - HY) / f.scale, (z - HZ) / f.scale) : hex(f.skin)
    if (!onFace) return c.map((v) => v * (1 + 0.04 * noise(x * 60, y * 60, z * 60)))
    // Closed lashes.
    const ax = Math.abs(x) / f.scale
    const ly = (y - HY) / f.scale - h.eyeY + 0.0075 - ((ax - h.eyeX) / 0.014) ** 2 * 0.004
    const lash = Math.exp(-((ly / 0.0016) ** 2)) * (1 - smooth(0.0125, 0.0155, Math.abs(ax - h.eyeX))) * (z > 0.05 ? 1 : 0)
    return mixRgb(c, hex(0x4a342a), 0.85 * lash)
  }
  const weighSkin = (x, y, z) => (Math.abs(x) < 0.2 && y < 0.86 ? r.pack(r.leg(x, y, z)) : byUpper(x, y, z, 9))
  const defs = [
    { name: 'skin', roughness: 0.62, cell: 0.0034, bounds: [-0.1, 0.1, 1.4, 1.67, -0.12, 0.14], sdf: (x, y, z) => skin(x, y, z), shade: 0.6, shadeScale: 0.55, paint, weigh: weighSkin },
    { name: 'body', roughness: 0.62, cell: 0.0078, bounds: [-reach, reach, 0.42, 1.408, -0.14, 0.16], sdf: skin, shade: 0.6, paint, weigh: weighSkin },
    { name: 'hair', roughness: 0.55, cell: 0.0056, bounds: [-0.14, 0.14, HY - 0.2, HY + 0.14, -0.16, 0.13], sdf: hair, shade: 0.55, shadeScale: 0.6, paint: hairPaint, weigh: () => r.pack([['head', 1]]) },
    { name: 'brows', roughness: 0.85, cell: 0.0024, bounds: [-0.06, 0.06, HY + 0.004, HY + 0.034, HZ + 0.04, HZ + 0.105], sdf: h.brows, shade: 0.2, paint: plain(0xa88a66, 0.1, 300), weigh: () => r.pack([['head', 1]]) },
    { name: 'dress', roughness: 0.9, cell: 0.0095, bounds: [-0.27, 0.27, 0.48, 1.36, -0.2, 0.21], sdf: dress, paint: dressPaint, weigh: (x, y, z) => (y < 0.86 ? r.pack([['hips', 1]]) : byUpper(x, y, z, 1.35)) },
  ]
  write('crystal', sk, defs)
}

// === Police ==================================================================

/**
 * A uniformed constable in summer blues: open collar, short sleeves, duty belt.
 * `o` holds the face, hair, build and whether the cap is on.
 */
function officer(name, o) {
  const m = {
    hipY: 0.985, waistY: 1.09, chestY: 1.27, neckY: 1.545, shoulderX: 0.2, shoulderY: 1.442, armZ: -0.012,
    upperArm: 0.292, foreArm: 0.262, legX: 0.102, kneeY: 0.515, ankleY: 0.092,
  }
  const sk = skeleton(m)
  const r = rig(m, sk)
  const f = o.face
  const q = o.coarse ?? 1
  const HY = 1.722
  const HZ = 0.012
  const h = head(0, HY, HZ, f)
  const A = [m.shoulderX, m.shoulderY, m.armZ]
  const E = sk.elbow
  const W = sk.wrist
  const along = (x, y) => (Math.abs(x) - A[0]) * ARM[0] + (y - A[1]) * ARM[1]

  const g = o.girth
  const torso = column([
    [0.94, 0.174, 0.126, -0.002], [1.02, 0.176 * g, 0.132 * g, 0.002], [1.08, 0.178 * g, 0.136 * g, 0.006], [1.17, 0.184 * g, 0.138 * g, 0.006],
    [1.28, 0.202, 0.143, 0.005], [1.37, 0.204, 0.134, 0], [1.43, 0.174, 0.112, -0.012], [1.48, 0.117, 0.09, -0.02], [1.55, 0.07, 0.072, -0.02],
  ])
  const chestShape = (x, y, z) => {
    const ax = Math.abs(x)
    let d = smin(torso(x, y, z), ellipsoid(0.088, 1.37, 0.064, 0.09, 0.066, 0.06)(ax, y, z), 0.05)
    d = smin(d, capsule(0.045, 1.508, -0.032, 0.17, 1.45, -0.018, 0.046, 0.054)(ax, y, z), 0.05)
    return d
  }
  // The open neck shows the throat and the top of the chest.
  const vee = (x, y) => Math.abs(x) * 0.9 + (1.46 - y) * 0.42
  const sleeveLen = 0.232
  const sleeveCore = capsule(A[0] - 0.014, A[1] - 0.012, A[2], A[0] + ARM[0] * 0.26, A[1] + ARM[1] * 0.26, A[2], 0.069, 0.071)
  const shirt = (x, y, z) => {
    const ax = Math.abs(x)
    const t = along(x, y)
    let sleeve = sleeveCore(ax, y, z)
    sleeve -= 0.0045 * noise(t * 34 + z * 18, x * 8, z * 14) * smooth(0.03, 0.12, t)
    sleeve = smax(sleeve, t - sleeveLen, 0.012)
    let d = smin(chestShape(x, y, z), sleeve, 0.045)
    const waist = Math.exp(-(((y - 1.07) / 0.045) ** 2))
    d -= waist * (0.004 + 0.008 * noise(x * 30, y * 9, z * 30))
    const side = smooth(0.05, 0.16, ax)
    d -= (0.002 + 0.0042 * side) * noise(ax * 15 + y * 25, y * 9 - ax * 16, z * 13)
    const pit = Math.exp(-(((ax - 0.17) / 0.055) ** 2) - ((y - 1.36) / 0.07) ** 2)
    d -= 0.0045 * pit * Math.sin((ax * 0.8 + y * 0.9) * 150)
    if (z > 0.05) d -= 0.0016 * (1 - smooth(0.013, 0.016, ax))
    if (z > 0) d = smax(d, -vee(x, y), 0.004)
    d = smax(d, 1.012 - y, 0.012)
    return smax(d, y - 1.545, 0.01)
  }
  // Flapped chest pockets, buttons, name badge and epaulettes sit on the cloth.
  const onChest = (x, y, z, lift, half) => (z < 0 ? 1 : Math.abs(chestShape(x, y, z) - lift) - half)
  const pockets = (x, y, z) => {
    const ax = Math.abs(x) - 0.092
    const bag = smax(Math.max(Math.abs(ax) - 0.049, Math.abs(y - 1.325) - 0.058), onChest(x, y, z, 0.005, 0.0042), 0.004)
    const drop = 1.349 + 0.016 * Math.min(1, Math.abs(ax) / 0.05)
    const flap = smax(Math.max(Math.abs(ax) - 0.052, drop - y, y - 1.394), onChest(x, y, z, 0.0085, 0.0042), 0.004)
    const button = Math.max(Math.hypot(ax, y - 1.359) - 0.0062, onChest(x, y, z, 0.0125, 0.002))
    return Math.min(bag, flap, button)
  }
  const epaulettes = (x, y, z) => {
    const strip = Math.max(Math.abs(z + 0.02) - 0.024, 0.104 - Math.abs(x), Math.abs(x) - 0.2)
    return y < 1.4 ? 1 : smax(strip, Math.abs(Math.min(chestShape(x, y, z), sleeveCore(Math.abs(x), y, z)) - 0.0075) - 0.006, 0.006)
  }
  const badge = (x, y, z) => smax(Math.max(Math.abs(x + 0.092) - 0.036, Math.abs(y - 1.412) - 0.0085), onChest(x, y, z, 0.007, 0.005), 0.003)

  const upper = capsule(A[0] + ARM[0] * 0.1, A[1] + ARM[1] * 0.1, A[2], ...E, 0.05, 0.043)
  const biceps = ellipsoid(A[0] + ARM[0] * 0.19, A[1] + ARM[1] * 0.19, A[2] + 0.014, 0.043, 0.06, 0.044)
  const fore = capsule(...E, ...W, 0.043, 0.0275)
  const bulk = capsule(E[0] + ARM[0] * 0.04, E[1] + ARM[1] * 0.04, E[2], E[0] + ARM[0] * 0.1, E[1] + ARM[1] * 0.1, E[2] + 0.004, 0.046, 0.04)
  const hands = hand(m, sk, 1.06)
  const arms = (x, y, z) => {
    const ax = Math.abs(x)
    if (along(x, y) < 0.13) return 1
    const d = smin(smin(upper(ax, y, z), biceps(ax, y, z), 0.03), smin(fore(ax, y, z), bulk(ax, y, z), 0.03), 0.02)
    return smin(d, hands(x, y, z), 0.02)
  }
  const neck = capsule(0, 1.47, -0.03, 0, 1.665, -0.016, 0.063, 0.056)
  const adam = ellipsoid(0, 1.6, 0.034, 0.009, 0.014, 0.009)
  const skin = (x, y, z) => {
    let n = smin(neck(x, y, z), adam(x, y, z), 0.03)
    n = smin(n, chestShape(x, y, z) + 0.009, 0.036)
    return smin(h.skin(x, y, z), Math.max(n, 1.4 - y), 0.026)
  }

  const { pelvis, trousers, belt, buckle } = trouserShapes(m)
  const shoes = shoeShape(m)
  const collar = (x, y, z) => {
    // Worn open: a fold round the back and sides, and two wings flat on the chest.
    const ax = Math.abs(x)
    const top = 1.572 - 0.03 * smooth(-0.04, 0.05, z)
    const flare = 0.077 + 0.022 * smooth(top, top - 0.05, y)
    let fold = smax(Math.abs(Math.hypot(x, (z + 0.022) * 0.96) - flare) - 0.006, Math.max(y - top, top - 0.05 - y), 0.006)
    if (z > 0) fold = smax(fold, -vee(x, y) + 0.002, 0.004)
    if (z < 0) return fold
    const side = (px, py, qx, qy) => ((ax - px) * (qy - py) - (y - py) * (qx - px)) / Math.hypot(qx - px, qy - py)
    const wing = Math.max(side(0.027, 1.484, 0.072, 1.55), side(0.072, 1.55, 0.09, 1.462), side(0.09, 1.462, 0.027, 1.484))
    const other = Math.max(-side(0.027, 1.484, 0.072, 1.55), -side(0.072, 1.55, 0.09, 1.462), -side(0.09, 1.462, 0.027, 1.484))
    const flat = Math.abs(chestShape(x, y, z) - 0.0095) - 0.0062
    return smin(fold, smax(Math.min(wing, other), flat, 0.007), 0.014)
  }
  const dutyBelt = (x, y, z) => smax(belt(x, y, z) - 0.002, Math.abs(y - 1.006) - 0.025, 0.006)
  // Pouches round the belt. Angle runs from the front towards the left hip.
  const pouches = [[42, 0.026, 0.036, 0.018, -0.004], [-46, 0.032, 0.046, 0.02, -0.014], [128, 0.03, 0.04, 0.018, -0.004], [-128, 0.036, 0.055, 0.022, -0.028], [180, 0.03, 0.036, 0.016, 0]].map(
    ([deg, hw, hh, hd, dy]) => {
      const a = (deg * Math.PI) / 180
      const px = Math.sin(a) * 0.206
      const pz = Math.cos(a) * 0.158
      const n = Math.atan2(Math.sin(a) / 0.206, Math.cos(a) / 0.158)
      const c = Math.cos(n)
      const s = Math.sin(n)
      const box = roundBox(0, 1.004 + dy, 0, hw, hh, hd, 0.008)
      const lid = roundBox(0, 1.004 + dy + hh * 0.55, 0.003, hw + 0.003, hh * 0.45, hd + 0.002, 0.007)
      return (x, y, z) => {
        const u = (x - px) * c - (z - pz) * s
        const w = (x - px) * s + (z - pz) * c
        return Math.min(box(u, y, w), lid(u, y, w))
      }
    },
  )
  const kit = (x, y, z) => pouches.reduce((d, p) => Math.min(d, p(x, y, z)), 1)
  const uncut = shortHair(h)
  // Under a cap, hair stops at the band.
  const hair = o.cap ? (x, y, z) => smax(uncut(x, y, z), y - HY - 0.07 - (z - HZ) * 0.1, 0.004) : uncut

  const hairPaint = (x, y, z) => mixRgb(hex(o.hair[0]), hex(o.hair[1]), clamp(0.5 + 0.7 * noise(x * 520 + z * 80, y * 160, z * 160), 0, 1))
  const byTorso = (x, y) => r.pack(r.torso(y))
  const byShirt = (x, y, z) => {
    const share = smooth(-0.03, 0.03, chestShape(x, y, z) - sleeveCore(Math.abs(x), y, z)) * smooth(0.1, 0.17, Math.abs(x))
    return r.pack([...r.torso(Math.min(y, m.neckY - 0.03)).map(([n, w]) => [n, w * (1 - share)]), ...r.arm(x, y, share)])
  }
  const onHead = () => r.pack([['head', 1]])
  const byLeg = (x, y, z) => r.pack(r.leg(x, Math.max(y, m.ankleY + 0.03), z))
  const byFoot = (x, y, z) => r.pack(r.leg(x, Math.min(y, m.ankleY - 0.02), z))
  const reach = W[0] + 0.16
  const SHIRT = 0x9db6d8
  const cloth = plain(SHIRT, 0.03)
  const armSkin = plain(o.armSkin, 0.06, 70)
  const defs = [
    { name: 'skin', roughness: 0.58, cell: 0.0034 * Math.min(q, 1.12), bounds: [-0.105, 0.105, 1.41, 1.86, -0.14, 0.16], sdf: skin, shade: 0.7, shadeScale: 0.55,
      paint: (x, y, z) => facePaint(f, x, y - HY, z - HZ), weigh: (x, y) => r.pack(r.torso(y > 1.52 ? Math.max(y, m.neckY) : y)) },
    { name: 'arms', roughness: 0.6, cell: 0.0074 * q, bounds: [-reach, reach, W[1] - 0.2, A[1] - 0.08, -0.09, 0.1], sdf: arms, shadeScale: 0.5, paint: armSkin, weigh: (x, y) => r.pack(r.arm(x, y, 1)) },
    { name: 'eyes', roughness: 0.12, cell: 0.0026, bounds: [-0.05, 0.05, HY - 0.02, HY + 0.016, HZ + 0.054, HZ + 0.09], sdf: h.eyes, shade: 0.35, shadeScale: 0.2,
      paint: (x, y, z) => eyePaint(h, f, x, y - HY, z - HZ), weigh: onHead },
    { name: 'hair', roughness: 0.6, cell: 0.0058 * q, bounds: [-0.1, 0.1, HY - 0.075, HY + 0.15, HZ - 0.14, HZ + 0.125], sdf: hair, shade: 0.5, shadeScale: 0.4, paint: hairPaint, weigh: onHead },
    { name: 'brows', roughness: 0.85, cell: 0.0025, bounds: [-0.062, 0.062, HY + 0.006, HY + 0.034, HZ + 0.045, HZ + 0.11], sdf: h.brows, shade: 0.2, paint: plain(o.brows, 0.2, 500), weigh: onHead },
    { name: 'shirt', roughness: 0.82, cell: 0.0115 * q, bounds: [-reach, reach, 0.98, 1.57, -0.2, 0.2], sdf: shirt, paint: cloth, weigh: byShirt },
    { name: 'pockets', roughness: 0.82, cell: 0.005 * q, bounds: [-0.16, 0.16, 1.255, 1.405, 0.03, 0.2], sdf: pockets, shade: 0.6, shadeScale: 0.5, bury: 0.0075, paint: cloth, weigh: byTorso },
    { name: 'epaulettes', roughness: 0.82, cell: 0.0062, bounds: [-0.21, 0.21, 1.4, 1.56, -0.06, 0.02], sdf: epaulettes, shade: 0.4, shadeScale: 0.4, bury: 0.008, paint: plain(0x1d2740, 0.04), weigh: byShirt },
    { name: 'badge', roughness: 0.3, metalness: 0.3, cell: 0.0045, bounds: [-0.14, -0.05, 1.395, 1.43, 0.03, 0.2], sdf: badge, shade: 0.2, paint: plain(0x10131c, 0), weigh: byTorso },
    { name: 'collar', roughness: 0.8, cell: 0.0046, bounds: [-0.115, 0.11, 1.48, 1.585, -0.13, 0.12], sdf: collar, shadeScale: 0.5, paint: cloth, weigh: (x, y) => r.pack(r.torso(Math.min(y, m.neckY - 0.005))) },
    { name: 'trousers', roughness: 0.88, cell: 0.0145 * q, bounds: [-0.26, 0.26, 0.03, 1.04, -0.18, 0.18], sdf: trousers, paint: plain(0x1f2a45, 0.05, 60), weigh: byLeg },
    { name: 'belt', roughness: 0.42, cell: 0.0085 * q, bounds: [-0.22, 0.22, 0.97, 1.045, -0.18, 0.18], sdf: dutyBelt, shade: 0.4, paint: plain(0x12110f, 0.1), weigh: byTorso },
    { name: 'kit', roughness: 0.4, cell: 0.0072 * q, bounds: [-0.25, 0.25, 0.9, 1.06, -0.2, 0.2], sdf: kit, shade: 0.5, shadeScale: 0.5, paint: plain(0x151412, 0.1), weigh: () => r.pack([['hips', 1]]) },
    { name: 'buckle', roughness: 0.28, metalness: 0.9, cell: 0.0045, bounds: [-0.035, 0.035, 0.978, 1.034, 0.13, 0.165], sdf: buckle, shade: 0.2, paint: plain(0xc4bfae, 0), weigh: byTorso },
    { name: 'shoes', roughness: 0.34, cell: 0.0088 * q, bounds: [-0.2, 0.2, -0.008, 0.18, -0.12, 0.24], sdf: shoes, shade: 0.5, paint: plain(0x121110, 0.1), weigh: byFoot },
  ]
  if (o.moustache) {
    const tache = h.at((px, y, z) => {
      const x = Math.abs(px)
      const bar = capsule(0.004, -0.0535, 0, 0.028, -0.0625, 0, 0.0062, 0.0034)(x, y, 0)
      if (z < 0.05) return 0.02
      return smax(bar, Math.abs(h.raw(px, y, z) - 0.0015) - 0.0034 - 0.0008 * noise(px * 600, y * 120, z * 120), 0.003)
    })
    defs.push({ name: 'moustache', roughness: 0.85, cell: 0.0027, bounds: [-0.045, 0.045, HY - 0.076, HY - 0.04, HZ + 0.06, HZ + 0.13], sdf: tache, shade: 0.3, shadeScale: 0.3, paint: plain(o.brows, 0.25, 500), weigh: onHead })
  }
  if (o.cap) {
    // Peaked cap: a checked band, a soft crown that rises to the front, a gloss peak.
    const ring = (x, z) => (Math.hypot(x / 0.0905, (z - HZ + 0.012) / 0.113) - 1) * 0.1
    const lean = (y, z) => y - HY - 0.062 - (z - HZ) * 0.1
    const band = (x, y, z) => smax(Math.abs(ring(x, z)) - 0.004, Math.abs(lean(y, z) - 0.004) - 0.019, 0.004)
    const crown = (x, y, z) => {
      const l = lean(y, z) - 0.018 - Math.max(0, z - HZ) * 0.12
      const wide = 0.024 * smooth(-0.002, 0.03, l)
      const plan = ring(x, z) - wide
      return smax(plan, Math.max(l - 0.05 + 0.09 * Math.hypot(x, z), -l - 0.002), 0.014)
    }
    const peak = (x, y, z) => {
      const dz = z - HZ - 0.075
      const drop = y - (HY + 0.054 - dz * 0.52 - x * x * 3.2)
      const plan = (Math.hypot(x / 0.082, (z - HZ - 0.066) / 0.088) - 1) * 0.08
      return smax(Math.max(plan, -ring(x, z) - 0.002), Math.abs(drop) - 0.0046, 0.005)
    }
    const star = (x, y, z) => ellipsoid(0, HY + 0.108, HZ + 0.128, 0.015, 0.019, 0.007)(x, y, z)
    const checks = (x, y, z) => {
      const u = Math.floor((Math.atan2(x, z - HZ + 0.012) / (Math.PI * 2)) * 40)
      const v = Math.floor((lean(y, z) + 0.015) / 0.0127)
      return hex(((u + v) & 1) === 0 ? 0xdfe3e6 : 0x1c2b57)
    }
    const box = [-0.13, 0.13, HY + 0.01, HY + 0.18, HZ - 0.16, HZ + 0.17]
    defs.push(
      { name: 'cap', roughness: 0.85, cell: 0.0078, bounds: box, sdf: crown, shade: 0.5, paint: plain(0x1c2540, 0.04), weigh: onHead },
      { name: 'band', roughness: 0.75, cell: 0.0046, bounds: box, sdf: band, shade: 0.3, shadeScale: 0.5, paint: checks, weigh: onHead },
      { name: 'peak', roughness: 0.16, cell: 0.0048, bury: 0.02, bounds: box, sdf: peak, shade: 0.3, paint: plain(0x0c0c0e, 0), weigh: onHead },
      { name: 'star', roughness: 0.3, metalness: 0.85, cell: 0.004, bounds: [-0.03, 0.03, HY + 0.08, HY + 0.135, HZ + 0.1, HZ + 0.15], sdf: star, shade: 0.1, paint: plain(0xc9ccd0, 0), weigh: onHead },
    )
  }
  write(name, sk, defs)
}

/** Constable Moretti, Miller's offsider: young, dark, bareheaded. */
const moretti = () =>
  officer('moretti', {
    girth: 0.97, hair: [0x14100e, 0x2e2520], brows: 0x1d1512, armSkin: 0xb98662,
    face: {
      width: 0.98, jaw: 1.04, brow: 1.02, nose: 1.02, lips: 1.25, age: 0.1, eyesClosed: false, eyeOpen: 0.0054, browHair: 0.95, browLift: 0.0015,
      skin: 0xbf8b69, flush: 0xa8624b, shadow: 0x8c5c45, lipColor: 0xa0604f, stubble: 0.42, stubbleColor: 0x4a3b34, iris: 0x4a2f1c,
    },
  })

/** The two on the tape. */
const constableA = () =>
  officer('constable-a', {
    girth: 1.04, coarse: 1.32, cap: true, moustache: true, hair: [0x4d3420, 0x7c5a38], brows: 0x5e4127, armSkin: 0xc99a7e,
    face: {
      width: 1.03, jaw: 1.12, brow: 1.05, nose: 1.12, lips: 0.85, age: 0.7, eyesClosed: false, eyeOpen: 0.0046, browHair: 1.15,
      skin: 0xcb9a80, flush: 0xb4644f, shadow: 0x976452, lipColor: 0xa5665a, stubble: 0.12, stubbleColor: 0x6d5a4c, iris: 0x54707f,
    },
  })
const constableB = () =>
  officer('constable-b', {
    girth: 0.96, coarse: 1.32, cap: true, hair: [0x231a15, 0x43332a], brows: 0x2c201a, armSkin: 0xc6977b,
    face: {
      width: 0.96, jaw: 0.98, brow: 0.95, nose: 0.94, lips: 1.02, age: 0, eyesClosed: false, eyeOpen: 0.0055, browHair: 1,
      skin: 0xcfa288, flush: 0xbb705a, shadow: 0x9c6c58, lipColor: 0xad6c60, stubble: 0.1, stubbleColor: 0x5c4b42, iris: 0x4f5b3c,
    },
  })

// === Rosie ===================================================================

/** Rosie: sixties, heavy, red hair growing out grey, and that cardigan. */
function rosie() {
  const m = {
    hipY: 0.89, waistY: 1.01, chestY: 1.165, neckY: 1.415, shoulderX: 0.188, shoulderY: 1.31, armZ: -0.014,
    upperArm: 0.27, foreArm: 0.235, legX: 0.098, kneeY: 0.455, ankleY: 0.082,
  }
  const sk = skeleton(m)
  const r = rig(m, sk)
  const f = {
    width: 1.06, jaw: 1.14, brow: 0.86, nose: 1.0, lips: 0.82, age: 1, eyesClosed: false, eyeOpen: 0.0043, browHair: 0.85, browLift: 0.001,
    skin: 0xd0a28c, flush: 0xbe7464, shadow: 0xa27062, lipColor: 0xa9665c, stubble: 0, stubbleColor: 0, iris: 0x71808a,
  }
  const HY = 1.592
  const HZ = 0.02
  const h = head(0, HY, HZ, f)
  const A = [m.shoulderX, m.shoulderY, m.armZ]
  const E = sk.elbow
  const W = sk.wrist
  const along = (x, y) => (Math.abs(x) - A[0]) * ARM[0] + (y - A[1]) * ARM[1]

  const torso = column([
    [0.8, 0.21, 0.18, 0.006], [0.88, 0.22, 0.198, 0.016], [0.98, 0.222, 0.202, 0.026], [1.07, 0.212, 0.186, 0.024], [1.16, 0.206, 0.168, 0.014],
    [1.25, 0.196, 0.142, 0], [1.31, 0.164, 0.114, -0.014], [1.36, 0.112, 0.092, -0.02], [1.43, 0.072, 0.074, -0.02],
  ])
  const chestShape = (x, y, z) => {
    const ax = Math.abs(x)
    let d = smin(torso(x, y, z), ellipsoid(0.088, 1.135, 0.108, 0.096, 0.088, 0.088)(ax, y, z), 0.05)
    d = smin(d, capsule(0.04, 1.375, -0.03, 0.16, 1.318, -0.016, 0.048, 0.056)(ax, y, z), 0.05)
    return d
  }
  const tee = (x, y, z) => {
    let d = chestShape(x, y, z)
    d -= 0.004 * noise(x * 16, y * 26, z * 14) * smooth(1.12, 1.0, y) + 0.0016 * noise(x * 22, y * 22, z * 22)
    // Scoop neck with a bound edge, and a hem that hangs over the skirt.
    const scoop = Math.hypot(x / 0.098, (y - 1.405) / 0.108) - 1
    d -= 0.002 * Math.exp(-(((scoop - 0.07) / 0.05) ** 2))
    if (z > -0.03) d = smax(d, -scoop * 0.09, 0.004)
    d -= 0.002 * (1 - smooth(0.868, 0.872, y))
    return smax(smax(d, 0.85 - y, 0.005), y - 1.385, 0.006)
  }
  const neck = capsule(0, 1.34, -0.026, 0, 1.53, -0.008, 0.064, 0.06)
  const jowl = capsule(0.0, 1.503, 0.06, 0.038, 1.512, 0.045, 0.021, 0.021)
  const underChin = ellipsoid(0, 1.487, 0.045, 0.042, 0.03, 0.042)
  const skin = (x, y, z) => {
    let n = smin(neck(x, y, z), underChin(x, y, z), 0.04)
    n = smin(n, chestShape(x, y, z) + 0.007, 0.045)
    const d = smin(h.skin(x, y, z), jowl(Math.abs(x), y, z), 0.028)
    return smin(d, Math.max(n, 1.25 - y), 0.028)
  }

  const legs = (x, y, z) => {
    const ax = Math.abs(x)
    const lx = m.legX + 0.008
    let d = capsule(lx, 0.5, 0, lx + 0.002, 0.28, -0.016, 0.066, 0.064)(ax, y, z)
    d = smin(d, capsule(lx + 0.002, 0.28, -0.016, lx + 0.005, 0.07, -0.02, 0.058, 0.04)(ax, y, z), 0.03)
    return smin(d, capsule(lx + 0.006, 0.06, -0.02, lx + 0.012, 0.045, 0.06, 0.036, 0.03)(ax, y, z), 0.03)
  }
  const skirtBody = column([[0.32, 0.234, 0.186, 0], [0.45, 0.236, 0.186, 0], [0.62, 0.23, 0.186, -0.004], [0.78, 0.222, 0.184, 0], [0.9, 0.208, 0.182, 0.012]])
  const skirt = (x, y, z) => {
    let d = skirtBody(x, y, z)
    const low = smooth(0.8, 0.36, y)
    d -= low * 0.0075 * Math.sin(Math.atan2(x, z) * 7 + noise(x * 4, y * 3, z * 4) * 2.4) + 0.002 * noise(x * 20, y * 14, z * 20)
    return smax(smax(d, 0.355 - y, 0.005), y - 0.9, 0.006)
  }
  const fx = m.legX + 0.02
  const loafers = (x, y, z) => {
    const ax = Math.abs(x) - z * 0.08
    let d = smin(ellipsoid(fx, 0.03, 0.105, 0.046, 0.032, 0.078)(ax, y, z), ellipsoid(fx, 0.034, -0.03, 0.038, 0.044, 0.07)(ax, y, z), 0.05)
    // Cut away for the foot, with a raised apron seam.
    d = smax(d, -ellipsoid(fx, 0.085, -0.006, 0.031, 0.05, 0.066)(ax, y, z), 0.005)
    d -= 0.002 * Math.exp(-(((Math.hypot((ax - fx) / 0.03, (z - 0.085) / 0.05) - 1) / 0.12) ** 2)) * (y > 0.03 ? 1 : 0)
    const plan = Math.min(ellipsoid(fx, 0.01, 0.088, 0.049, 0.5, 0.1)(ax, 0.01, z), ellipsoid(fx, 0.01, -0.03, 0.041, 0.5, 0.076)(ax, 0.01, z))
    return Math.min(smax(d, 0.01 - y, 0.004), smax(plan, Math.max(y - 0.014, -y), 0.006))
  }

  // The cardigan hangs open: a thick knit over everything, cut back at the front.
  const cardBody = column([
    [0.6, 0.262, 0.216, -0.012], [0.68, 0.268, 0.22, -0.01], [0.82, 0.262, 0.222, 0], [0.98, 0.256, 0.226, 0.012], [1.08, 0.244, 0.208, 0.01],
    [1.17, 0.234, 0.186, 0.002], [1.26, 0.218, 0.158, -0.01], [1.32, 0.182, 0.13, -0.022], [1.37, 0.128, 0.108, -0.028], [1.43, 0.09, 0.09, -0.032],
  ])
  const opening = table([[0.6, 0.118], [0.8, 0.112], [1.0, 0.108], [1.2, 0.094], [1.34, 0.078], [1.42, 0.062]])
  const sleeveUp = capsule(A[0] - 0.012, A[1] - 0.014, A[2], ...E, 0.09, 0.079)
  const sleeveLow = capsule(...E, W[0] - ARM[0] * 0.012, W[1] - ARM[1] * 0.012, W[2], 0.079, 0.056)
  const armLen = m.upperArm + m.foreArm
  const sleeve = (x, y, z) => {
    const ax = Math.abs(x)
    const t = along(x, y)
    let d = smin(sleeveUp(ax, y, z), sleeveLow(ax, y, z), 0.03)
    d -= 0.006 * noise(t * 26 + z * 14, x * 7, z * 12) * smooth(0.03, 0.12, t) + 0.004 * smooth(armLen - 0.06, armLen - 0.05, t)
    return smax(d, t - armLen + 0.004, 0.008)
  }
  const STITCH = 0.02
  const cardBase = (x, y, z) => {
    const ax = Math.abs(x)
    let d = smin(cardBody(x, y, z), ellipsoid(0.1, 1.12, 0.1, 0.112, 0.1, 0.104)(ax, y, z), 0.05)
    return smin(d, capsule(0.05, 1.378, -0.034, 0.165, 1.322, -0.018, 0.062, 0.07)(ax, y, z), 0.05)
  }
  const cardigan = (x, y, z) => {
    const ax = Math.abs(x)
    const body = cardBase(x, y, z)
    const edge = opening(clamp(y, 0.6, 1.42))[0]
    // Knit: rows of stitches, with a ribbed band down the front and round the hem.
    const arm = sleeve(x, y, z)
    const row = Math.sin(((arm < body ? along(x, y) : y) / STITCH) * Math.PI * 2) * smooth(1.35, 1.27, arm < body ? 0 : y)
    const band = z > 0 ? 1 - smooth(edge + 0.03, edge + 0.036, ax) : 0
    const hem = 1 - smooth(0.672, 0.68, y)
    let d = smin(body, arm, 0.04)
    d -= 0.0026 * row * (1 - band) * (1 - hem) + 0.005 * band + 0.004 * hem + 0.004 * noise(x * 13, y * 11, z * 13)
    if (z > 0) d = smax(d, edge - ax, 0.009)
    d = smax(d, 0.625 - y, 0.009)
    return smax(d, y - 1.415 + 0.35 * Math.max(0, z), 0.01)
  }
  const TAN = hex(0x68451f)
  const PATCHES = [hex(0x8f672f), hex(0x471d27), hex(0x35261a), hex(0x6c4822), hex(0x54222b)]
  const cardPaint = (x, y, z) => {
    const ax = Math.abs(x)
    const t = along(x, y)
    const onArm = ax > A[0] + 0.03 && sleeve(x, y, z) < cardBase(x, y, z)
    const edge = opening(clamp(y, 0.6, 1.42))[0]
    const trim = (z > 0 && !onArm && ax < edge + 0.034) || (!onArm && y < 0.676) || (onArm && t > armLen - 0.055)
    // Colour changes stitch by stitch, so patches have a knitted, stepped edge.
    const v = Math.round((onArm ? t : y) / STITCH) * STITCH
    const around = onArm ? Math.atan2(z - A[2], (ax - A[0]) * -ARM[1] + (y - A[1]) * ARM[0]) * 0.07 : Math.atan2(x, z) * 0.23
    const u = Math.round(around / STITCH) * STITCH + (onArm ? (x > 0 ? 3 : 7) : 0)
    const jag = 0.02 * noise(u * 60, v * 14, 4)
    const n = noise(u * 9 + 20, (v + jag) * 11, 1.5) + 0.35 * noise(u * 22, v * 20, 8)
    const c = trim ? TAN : PATCHES[n > 0.26 ? 0 : n > 0.06 ? 3 : n > -0.12 ? 1 : n > -0.32 ? 2 : 4]
    const wool = 1 + 0.16 * noise(x * 210, y * 210, z * 210) + 0.1 * Math.sin(((onArm ? t : y) / STITCH) * Math.PI * 2)
    return c.map((k) => k * wool)
  }

  const hands = hand(m, sk, 0.98)
  const cigTo = (u, v, w) => [W[0] + ARM[0] * u - ARM[1] * w, W[1] + ARM[1] * u + ARM[0] * w, W[2] + v]
  const cig = capsule(...cigTo(0.118, 0.021, -0.018), ...cigTo(0.142, 0.026, 0.052), 0.0042, 0.0042)
  const cigarette = (x, y, z) => cig(-x, y, z)
  const cigFrom = cigTo(0.118, 0.021, -0.018)
  const cigPaint = (x, y, z) => {
    const along2 = Math.hypot(-x - cigFrom[0], y - cigFrom[1], z - cigFrom[2])
    return hex(along2 < 0.02 ? 0xb07a45 : along2 > 0.071 ? 0x5b534e : 0xe9e6de)
  }

  const hair = h.at((x, y, z) => {
    const ax = Math.abs(x)
    const ang = Math.atan2(x, z + 0.02)
    const strand = noise(ang * 15 + y * 6, y * 9, 3) * 0.0062 + noise(ang * 34, y * 14, 9) * 0.002
    // Centre parting, falling either side of the face to the shoulders.
    const frontEdge = 0.084 - 0.05 * smooth(0.012, 0.062, ax)
    const line = mix(frontEdge, -0.2, smooth(0.045, 0.0, z)) - y
    const part = 0.005 * Math.exp(-((x / 0.006) ** 2)) * smooth(0.06, 0.09, y)
    const taper = smooth(-0.004, 0.05, -line)
    const shell = smax(h.base(x, y, z) - 0.001 - (0.0135 + strand - part) * taper, line * 0.8, 0.004)
    const wave = 0.008 * Math.sin(y * 52 + 1)
    const sides = capsule(0.073 + wave * 0.4, 0.03, -0.006, 0.096, -0.135, -0.004, 0.024, 0.04)(ax, y, z)
    const back = ellipsoid(0, -0.065, -0.066, 0.094, 0.112, 0.05)(x, y, z)
    return smin(shell, smin(sides, back, 0.04) - strand * 1.15 * smooth(0.07, 0.1, Math.max(ax, -z * 1.4)), 0.03)
  })
  const hairPaint = (x, y, z) => {
    const s = clamp(0.5 + 0.75 * noise(Math.atan2(x, z) * 38, (y - HY) * 11, 5), 0, 1)
    const red = mixRgb(hex(0x3d160b), hex(0x7e3519), s)
    // Grey roots: strongest at the parting and hairline, gone by the ears.
    const root = smooth(0.0, 0.075, y - HY) * smooth(-0.075, 0.03, z - HZ)
    return mixRgb(red, mixRgb(hex(0x6d6157), hex(0xa09587), s), clamp(root * 1.15, 0, 0.92))
  }

  // Reading glasses pushed up into her hair.
  const glasses = h.at((px, y, z) => {
    const x = Math.abs(px)
    const gy = y - 0.099
    const gz = z - 0.068
    const u = gy * 0.62 - gz * 0.78
    const w = gy * 0.78 + gz * 0.62
    const lens = Math.abs(Math.hypot((x - 0.034) / 0.029, u / 0.019) - 1) * 0.021
    const rim = Math.hypot(lens, w) - 0.0024
    const bridge = capsule(0, 0.004, 0, 0.006, 0.003, 0, 0.0024)(x, u, w)
    const arm = capsule(0.063, 0.1, 0.064, 0.0885, 0.045, -0.02, 0.0026, 0.0026)(x, y, z)
    return Math.min(rim, bridge, arm)
  })

  const byTorso = (x, y) => r.pack(r.torso(y))
  const armShare = (x, y, z) => smooth(-0.035, 0.035, cardBase(x, y, z) - sleeve(x, y, z)) * smooth(0.11, 0.19, Math.abs(x))
  const byCardigan = (x, y, z) => {
    const share = armShare(x, y, z)
    return r.pack([...r.torso(Math.min(y, m.neckY - 0.03)).map(([n, w]) => [n, w * (1 - share)]), ...r.arm(x, y, share)])
  }
  const onHead = () => r.pack([['head', 1]])
  const onHips = () => r.pack([['hips', 1]])
  const reach = W[0] + 0.15
  const defs = [
    { name: 'skin', roughness: 0.62, cell: 0.0035, bounds: [-0.125, 0.125, 1.26, 1.73, -0.13, 0.17], sdf: skin, shade: 0.65, shadeScale: 0.55,
      paint: (x, y, z) => facePaint(f, x, y - HY, z - HZ), weigh: (x, y) => r.pack(r.torso(y > 1.39 ? Math.max(y, m.neckY) : y)) },
    { name: 'hands', roughness: 0.62, cell: 0.007, bounds: [-reach, reach, W[1] - 0.19, W[1] + 0.05, -0.08, 0.1], sdf: hands, shadeScale: 0.5, paint: plain(0xcb9a86, 0.08, 90), weigh: (x, y) => r.pack(r.arm(x, y, 1)) },
    { name: 'eyes', roughness: 0.12, cell: 0.0026, bounds: [-0.05, 0.05, HY - 0.02, HY + 0.016, HZ + 0.054, HZ + 0.09], sdf: h.eyes, shade: 0.35, shadeScale: 0.2,
      paint: (x, y, z) => eyePaint(h, f, x, y - HY, z - HZ), weigh: onHead },
    { name: 'brows', roughness: 0.85, cell: 0.0025, bounds: [-0.062, 0.062, HY + 0.006, HY + 0.034, HZ + 0.045, HZ + 0.11], sdf: h.brows, shade: 0.2, paint: plain(0x9b8272, 0.2, 500), weigh: onHead },
    { name: 'hair', roughness: 0.55, cell: 0.0056, bounds: [-0.16, 0.16, HY - 0.22, HY + 0.14, -0.15, 0.14], sdf: hair, shade: 0.55, shadeScale: 0.6, bury: 0.014, paint: hairPaint, weigh: onHead },
    { name: 'glasses', roughness: 0.25, cell: 0.0028, bounds: [-0.1, 0.1, HY + 0.03, HY + 0.135, HZ - 0.03, HZ + 0.1], sdf: glasses, shade: 0.1, bury: 0.002, paint: plain(0x3a2018, 0.1), weigh: onHead },
    { name: 'tee', roughness: 0.88, cell: 0.0105, bounds: [-0.26, 0.26, 0.83, 1.4, -0.22, 0.26], sdf: tee, paint: plain(0x553f3b, 0.04), weigh: byTorso },
    { name: 'cardigan', roughness: 0.96, cell: 0.0088, bounds: [-reach, reach, 0.6, 1.44, -0.27, 0.27], sdf: cardigan, shade: 0.7, bury: 0.007, paint: cardPaint, weigh: byCardigan },
    { name: 'skirt', roughness: 0.9, cell: 0.0125, bounds: [-0.27, 0.27, 0.33, 0.92, -0.22, 0.22], sdf: skirt, paint: plain(0x17171c, 0.06), weigh: onHips },
    { name: 'legs', roughness: 0.65, cell: 0.0078, bounds: [-0.2, 0.2, 0.01, 0.47, -0.1, 0.12], sdf: legs, shade: 0.6, paint: plain(0xc9a08d, 0.07, 30), weigh: (x, y, z) => r.pack(r.leg(x, y, z)) },
    { name: 'shoes', roughness: 0.75, cell: 0.0068, bounds: [-0.19, 0.19, -0.008, 0.1, -0.12, 0.21], sdf: loafers, shade: 0.6, paint: plain(0x33261d, 0.12, 80), weigh: (x, y, z) => r.pack(r.leg(x, Math.min(y, m.ankleY - 0.02), z)) },
    { name: 'cigarette', roughness: 0.9, cell: 0.0026, bounds: [-(W[0] + 0.16), -(W[0] + 0.02), W[1] - 0.17, W[1] - 0.02, W[2] - 0.01, W[2] + 0.06], sdf: cigarette, shade: 0, paint: cigPaint, weigh: () => r.pack([['handR', 1]]) },
  ]
  write('rosie', sk, defs)
}

// === Civilians ===============================================================

/**
 * A man in an open-necked shirt, belt and trousers. `o` holds the face, hair,
 * build, sleeve length and extras: waistcoat, watch, beard, ponytail.
 */
function civilian(name, o) {
  const m = {
    hipY: 0.985, waistY: 1.09, chestY: 1.27, neckY: 1.545, shoulderX: 0.2 * o.wide, shoulderY: 1.442, armZ: -0.012,
    upperArm: 0.292, foreArm: 0.262, legX: 0.102, kneeY: 0.515, ankleY: 0.092,
  }
  const sk = skeleton(m)
  const r = rig(m, sk)
  const f = o.face
  const HY = 1.722
  const HZ = 0.012
  const h = head(0, HY, HZ, f)
  const A = [m.shoulderX, m.shoulderY, m.armZ]
  const E = sk.elbow
  const W = sk.wrist
  const along = (x, y) => (Math.abs(x) - A[0]) * ARM[0] + (y - A[1]) * ARM[1]
  const g = o.girth
  const w = o.wide
  const k = o.arm

  const torso = column([
    [0.94, 0.174, 0.126, -0.002], [1.02, 0.177 * g, 0.133 * g, 0.004 + o.belly * 0.4], [1.08, 0.18 * g, 0.138 * g, 0.006 + o.belly], [1.17, 0.186 * g, 0.14 * g, 0.006 + o.belly * 0.9],
    [1.28, 0.202 * w, 0.143, 0.005 + o.belly * 0.3], [1.37, 0.204 * w, 0.134, 0], [1.43, 0.174 * w, 0.114, -0.012], [1.48, 0.117 * w, 0.092, -0.02], [1.53, 0.062, 0.062, -0.022], [1.56, 0.04, 0.04, -0.024],
  ])
  const chestShape = (x, y, z) => {
    const ax = Math.abs(x)
    let d = smin(torso(x, y, z), ellipsoid(0.088 * w, 1.37, 0.064 + o.chest, 0.092 * w, 0.066, 0.06)(ax, y, z), 0.05)
    d = smin(d, capsule(0.045, 1.508 + o.trap, -0.032, 0.17 * w, 1.45, -0.018, 0.046 + o.trap, 0.056 * k)(ax, y, z), 0.05)
    return d
  }
  const vee = (x, y) => Math.abs(x) * 0.9 + (o.open - y) * 0.42
  const sleeveLen = o.sleeve
  const rolled = sleeveLen > 0.28
  const sleeveUp = capsule(A[0] - 0.014, A[1] - 0.012, A[2], ...E, 0.069 * k, (rolled ? 0.061 : 0.068) * k)
  const sleeveLow = capsule(...E, W[0], W[1], W[2], 0.061 * k, 0.05 * k)
  const sleeveCore = (ax, y, z) => (rolled ? smin(sleeveUp(ax, y, z), sleeveLow(ax, y, z), 0.03) : sleeveUp(ax, y, z))
  const shirt = (x, y, z) => {
    const ax = Math.abs(x)
    const t = along(x, y)
    let sleeve = sleeveCore(ax, y, z)
    const elbow = Math.exp(-(((t - m.upperArm) / 0.07) ** 2))
    sleeve -= (0.0045 + (rolled ? 0.006 * elbow : 0)) * noise(t * 34 + z * 18, x * 8, z * 14) * smooth(0.03, 0.12, t)
    sleeve = smax(sleeve, t - sleeveLen + 0.012, 0.008)
    let d = smin(chestShape(x, y, z), sleeve, 0.045)
    const waist = Math.exp(-(((y - 1.07) / 0.045) ** 2))
    d -= waist * (0.004 + 0.008 * noise(x * 30, y * 9, z * 30))
    const side = smooth(0.05, 0.16, ax)
    d -= (0.002 + 0.0042 * side) * noise(ax * 15 + y * 25, y * 9 - ax * 16, z * 13)
    const pit = Math.exp(-(((ax - 0.17 * w) / 0.055) ** 2) - ((y - 1.36) / 0.07) ** 2)
    d -= 0.0045 * pit * Math.sin((ax * 0.8 + y * 0.9) * 150)
    if (z > 0.05) d -= 0.0016 * (1 - smooth(0.013, 0.016, ax))
    if (z > 0.05 && o.pocket) d -= 0.0018 * (1 - smooth(0.047, 0.05, Math.abs(x - 0.098))) * (1 - smooth(0.054, 0.057, Math.abs(y - 1.335)))
    if (z > 0) d = smax(d, -vee(x, y), 0.004)
    d = smax(d, 1.012 - y, 0.012)
    return smax(d, y - 1.545, 0.01)
  }
  // A turned-back cuff in two folds, or a stitched hem.
  const cuffs = (x, y, z) => {
    const ax = Math.abs(x)
    const t = along(x, y)
    const core = sleeveCore(ax, y, z) - 0.0012 * noise(t * 60 + z * 40, x * 30, z * 40)
    if (!rolled) return smax(core - 0.003, Math.abs(t - sleeveLen + 0.011) - 0.013, 0.004)
    return smin(smax(core - 0.0075, Math.abs(t - sleeveLen + 0.027) - 0.027, 0.006), smax(core - 0.0115, Math.abs(t - sleeveLen + 0.016) - 0.015, 0.006), 0.003)
  }
  const lift = o.vest ? 0.012 : 0

  const upper = capsule(A[0] + ARM[0] * 0.1, A[1] + ARM[1] * 0.1, A[2], ...E, 0.05 * k, 0.043 * k)
  const biceps = ellipsoid(A[0] + ARM[0] * 0.19, A[1] + ARM[1] * 0.19, A[2] + 0.01, 0.043 * k, 0.062, 0.044 * k)
  const fore = capsule(...E, ...W, 0.043 * k, 0.0275 * (0.5 + k / 2))
  const bulk = capsule(E[0] + ARM[0] * 0.04, E[1] + ARM[1] * 0.04, E[2], E[0] + ARM[0] * 0.1, E[1] + ARM[1] * 0.1, E[2] + 0.004, 0.046 * k, 0.04 * k)
  const hands = hand(m, sk, 1.04 * (0.55 + k * 0.45))
  const arms = (x, y, z) => {
    const ax = Math.abs(x)
    if (along(x, y) < (rolled ? sleeveLen - 0.03 : 0.13)) return 1
    const d = smin(smin(upper(ax, y, z), biceps(ax, y, z), 0.03), smin(fore(ax, y, z), bulk(ax, y, z), 0.03), 0.02)
    return smin(d, hands(x, y, z), 0.02)
  }
  const nk = o.neck
  const neck = capsule(0, 1.47, -0.03, 0, 1.665, -0.016, 0.063 * nk, 0.056 * nk)
  const adam = ellipsoid(0, 1.6, 0.034 * nk, 0.009, 0.014, 0.009)
  const jowl = o.jowl > 0 ? capsule(0, 1.634, 0.055, 0.036, 1.644, 0.04, 0.019 * o.jowl, 0.019 * o.jowl) : null
  const skin = (x, y, z) => {
    let n = smin(neck(x, y, z), adam(x, y, z), 0.03)
    // Only the open collar shows any chest.
    n = smin(n, chestShape(x, y, z) + 0.009 + 0.03 * smooth(0.012, 0.03, vee(x, y)) + 0.03 * smooth(0.03, 0, z), 0.036)
    let d = h.skin(x, y, z)
    if (jowl !== null) d = smin(d, jowl(Math.abs(x), y, z), 0.026)
    return smin(d, Math.max(n, 1.33 - y), 0.026)
  }

  const { trousers, belt, buckle } = trouserShapes(m)
  const shoes = shoeShape(m)
  const collar = (x, y, z) => {
    const ax = Math.abs(x)
    const top = 1.572 - 0.03 * smooth(-0.04, 0.05, z)
    const flare = 0.077 * (0.4 + nk * 0.6) + 0.022 * smooth(top, top - 0.05, y)
    let fold = smax(Math.abs(Math.hypot(x, (z + 0.022) * 0.96) - flare) - 0.006, Math.max(y - top, top - 0.05 - y), 0.006)
    if (z > 0) fold = smax(fold, -vee(x, y) + 0.002, 0.004)
    if (z < 0) return fold
    const side = (px, py, qx, qy) => ((ax - px) * (qy - py) - (y - py) * (qx - px)) / Math.hypot(qx - px, qy - py)
    const wing = Math.max(side(0.027, 1.484, 0.072, 1.55), side(0.072, 1.55, 0.09, 1.462), side(0.09, 1.462, 0.027, 1.484))
    const other = Math.max(-side(0.027, 1.484, 0.072, 1.55), -side(0.072, 1.55, 0.09, 1.462), -side(0.09, 1.462, 0.027, 1.484))
    const flat = Math.abs(chestShape(x, y, z) - 0.0095 - lift) - 0.0062
    return smin(fold, smax(Math.min(wing, other), flat, 0.007), 0.014)
  }
  const buttons = (x, y, z) => {
    if (z < 0) return 1
    const low = o.vest ? 1.02 : 1.06
    const high = o.vest ? 1.235 : o.open - 0.03
    const n = o.vest ? 5 : 5
    const i = clamp(Math.round(((y - low) / (high - low)) * (n - 1)), 0, n - 1)
    return smax(Math.hypot(x - (o.vest ? -0.008 : 0), y - (low + ((high - low) * i) / (n - 1))) - 0.0058, Math.abs(chestShape(x, y, z) - 0.0045 - lift * 1.25) - 0.0034, 0.002)
  }
  const vest = (x, y, z) => {
    const ax = Math.abs(x)
    let d = chestShape(x, y, z) - lift
    d -= 0.0024 * noise(ax * 14 + y * 18, y * 8, z * 12) + (z > 0 ? 0.0016 * (1 - smooth(0.016, 0.019, Math.abs(x + 0.006))) : 0)
    // Welted pockets low on each side.
    if (z > 0.03) d -= 0.0026 * (1 - smooth(0.006, 0.0085, Math.abs(y - 1.1 - (ax - 0.1) * 0.12))) * (1 - smooth(0.036, 0.04, Math.abs(ax - 0.105)))
    if (z > -0.02) d = smax(d, -(ax * 0.95 + (1.262 - y) * 0.42), 0.005)
    // Armholes, deep to the side of the chest.
    const hole = Math.hypot((ax - A[0] - 0.012) / 0.052, (y - 1.4) / 0.105) - 1
    d = smax(d, -hole * 0.05, 0.007)
    d = smax(d, ax - mix(0.24, 0.152, smooth(1.3, 1.43, y)), 0.006)
    const hem = z > 0 ? 0.996 - 0.05 * Math.max(0, 1 - Math.abs(ax - 0.045) / 0.075) : 0.985
    d = smax(d, hem - y, 0.006)
    return smax(d, y - 1.525, 0.008)
  }

  const cut = shortHair(h, o.cut)
  const tail = o.ponytail
    ? (x, y, z) => {
        const s = 0.0035 * noise(x * 160, y * 16, z * 160)
        const knot = ellipsoid(0, HY - 0.005, HZ - 0.112, 0.022, 0.022, 0.02)(x, y, z)
        const a = capsule(0, HY - 0.004, HZ - 0.122, 0.004, HY - 0.08, HZ - 0.15, 0.021, 0.029)(x, y, z)
        const b = capsule(0.004, HY - 0.08, HZ - 0.15, 0.01, HY - 0.185, HZ - 0.158, 0.029, 0.009)(x, y, z)
        return smin(knot, smin(a, b, 0.03) - s, 0.006)
      }
    : null
  const hair = tail === null ? cut : (x, y, z) => smin(cut(x, y, z), tail(x, y, z), 0.008)
  const hairPaint = (x, y, z) => mixRgb(hex(o.hair[0]), hex(o.hair[1]), clamp(0.5 + 0.7 * (o.cut?.slick ? noise(x * 420, y * 70, z * 22) : noise(x * 520 + z * 80, y * 160, z * 160)), 0, 1))
  const byTorso = (x, y) => r.pack(r.torso(y))
  const byShirt = (x, y, z) => {
    const share = smooth(-0.03, 0.03, chestShape(x, y, z) - sleeveCore(Math.abs(x), y, z)) * smooth(0.1 * w, 0.17 * w, Math.abs(x))
    return r.pack([...r.torso(Math.min(y, m.neckY - 0.03)).map(([n, v]) => [n, v * (1 - share)]), ...r.arm(x, y, share)])
  }
  const onHead = () => r.pack([['head', 1]])
  const reach = W[0] + 0.18
  const cloth = plain(o.shirt, 0.03)
  // Skin inside an open collar catches the light like the rest of him.
  const defs = [
    { name: 'skin', roughness: 0.58, cell: 0.0034, bounds: [-0.125, 0.125, 1.34, 1.86, -0.14, 0.19], sdf: skin, shade: 0.7, shadeScale: 0.55,
      paint: (x, y, z) => facePaint(f, x, y - HY, z - HZ), weigh: (x, y) => r.pack(r.torso(y > 1.52 ? Math.max(y, m.neckY) : y)) },
    { name: 'arms', roughness: 0.6, cell: 0.0074, bounds: [-reach, reach, W[1] - 0.21, A[1] - 0.08, -0.1, 0.11], sdf: arms, shadeScale: 0.5, paint: plain(o.armSkin, 0.07, 70), weigh: (x, y) => r.pack(r.arm(x, y, 1)) },
    { name: 'eyes', roughness: 0.12, cell: 0.0026, bounds: [-0.05, 0.05, HY - 0.02, HY + 0.016, HZ + 0.054, HZ + 0.09], sdf: h.eyes, shade: 0.35, shadeScale: 0.2,
      paint: (x, y, z) => eyePaint(h, f, x, y - HY, z - HZ), weigh: onHead },
    { name: 'hair', roughness: o.cut?.slick ? 0.36 : 0.62, cell: 0.0056, bounds: [-0.105, 0.105, tail === null ? HY - 0.075 : HY - 0.24, HY + 0.15, HZ - (tail === null ? 0.14 : 0.2), HZ + 0.125], sdf: hair, shade: 0.5, shadeScale: 0.4, paint: hairPaint, weigh: onHead },
    { name: 'brows', roughness: 0.85, cell: 0.0025, bounds: [-0.062, 0.062, HY + 0.006, HY + 0.034, HZ + 0.045, HZ + 0.11], sdf: h.brows, shade: 0.2, paint: plain(o.brows, 0.2, 500), weigh: onHead },
    { name: 'shirt', roughness: 0.84, cell: 0.0115, bounds: [-reach, reach, 0.98, 1.57, -0.21, 0.24], sdf: shirt, paint: cloth, weigh: byShirt },
    { name: 'cuffs', roughness: 0.84, cell: 0.0066, bounds: [-reach, reach, A[1] + ARM[1] * sleeveLen - 0.09, A[1] + ARM[1] * sleeveLen + 0.13, -0.12, 0.11], sdf: (x, y, z) => (Math.abs(x) < A[0] + 0.02 ? 1 : cuffs(x, y, z)), shade: 0.5, shadeScale: 0.5, paint: cloth, weigh: (x, y) => r.pack(r.arm(x, y, 1)) },
    { name: 'collar', roughness: 0.82, cell: 0.0046, bounds: [-0.12, 0.12, 1.45, 1.585, -0.14, 0.15], sdf: collar, shadeScale: 0.5, paint: cloth, weigh: (x, y) => r.pack(r.torso(Math.min(y, m.neckY - 0.005))) },
    { name: 'pockets', roughness: 0.4, cell: 0.0036, bounds: [-0.03, 0.03, 1.0, 1.42, 0.05, 0.24], sdf: buttons, shade: 0.3, shadeScale: 0.4, bury: 0.006, paint: plain(o.buttons, 0.05), weigh: byTorso },
    { name: 'trousers', roughness: 0.88, cell: 0.0142, bounds: [-0.26, 0.26, 0.03, 1.04, -0.18, 0.18], sdf: trousers, paint: plain(o.trousers, 0.05, 60), weigh: (x, y, z) => r.pack(r.leg(x, Math.max(y, m.ankleY + 0.03), z)) },
    { name: 'belt', roughness: 0.42, cell: 0.0085, bounds: [-0.21, 0.21, 0.975, 1.04, -0.17, 0.17], sdf: belt, shade: 0.4, paint: plain(o.belt, 0.1), weigh: byTorso },
    { name: 'buckle', roughness: 0.28, metalness: 0.9, cell: 0.0042, bounds: [-0.035, 0.035, 0.978, 1.034, 0.13, 0.165], sdf: buckle, shade: 0.2, paint: plain(o.metal, 0), weigh: byTorso },
    { name: 'shoes', roughness: 0.32, cell: 0.0085, bounds: [-0.2, 0.2, -0.008, 0.18, -0.12, 0.24], sdf: shoes, shade: 0.5, paint: plain(o.shoes, 0.12), weigh: (x, y, z) => r.pack(r.leg(x, Math.min(y, m.ankleY - 0.02), z)) },
  ]
  if (o.vest) {
    const weave = plain(o.vest, 0.05, 90)
    defs.push({ name: 'vest', roughness: 0.9, cell: 0.0078, bounds: [-0.24, 0.24, 0.93, 1.54, -0.2, 0.23], sdf: vest, shade: 0.6, bury: 0.006, paint: weave, weigh: (x, y) => r.pack(r.torso(Math.min(y, m.neckY - 0.03))) })
  }
  if (o.tie) {
    // Knotted at the collar, and tucked into whatever he has on over it.
    const tie = (x, y, z) => {
      if (z < 0) return 1
      const ax = Math.abs(x)
      const blade = ax - mix(0.031, 0.016, smooth(1.2, 1.5, y))
      const strip = smax(smax(blade, Math.abs(chestShape(x, y, z) - 0.0075) - 0.0042, 0.004), Math.max(y - 1.505, 1.25 - y), 0.004)
      const knot = smax(ax - mix(0.012, 0.019, smooth(1.488, 1.52, y)), Math.max(Math.abs(y - 1.506) - 0.017, Math.abs(chestShape(x, Math.min(y, 1.5), z) - 0.013) - 0.0085), 0.005)
      return smin(strip, knot, 0.004)
    }
    defs.push({ name: 'tie', roughness: 0.6, cell: 0.0046, bounds: [-0.04, 0.04, 1.23, 1.535, 0.02, 0.24], sdf: tie, shade: 0.4, shadeScale: 0.4, paint: plain(o.tie, 0.05, 90), weigh: byTorso })
  }
  if (o.watch) {
    // On his left wrist, over the bone.
    const at = m.upperArm + m.foreArm - 0.03
    const dial = [A[0] + ARM[0] * at, A[1] + ARM[1] * at, A[2] + 0.01]
    const strap = (x, y, z) => {
      const band = smax(Math.abs(fore(x, y, z) - 0.0035) - 0.0028, Math.abs(along(x, y) - at) - 0.0075, 0.003)
      // The face sits on the outside of the wrist.
      const ox = x - dial[0] + ARM[1] * 0.032
      const oy = y - dial[1] - ARM[0] * 0.032
      const u = ox * ARM[0] + oy * ARM[1]
      const v = -ox * ARM[1] + oy * ARM[0]
      return x < 0 ? 1 : Math.min(band, smax(Math.hypot(u, z - dial[2]) - 0.0175, Math.abs(v) - 0.0055, 0.003))
    }
    defs.push({ name: 'badge', roughness: 0.24, metalness: 0.9, cell: 0.004, bounds: [dial[0] - 0.06, dial[0] + 0.07, dial[1] - 0.06, dial[1] + 0.06, -0.06, 0.06], sdf: strap, shade: 0.2, paint: plain(o.watch, 0), weigh: () => r.pack([['foreArmL', 1]]) })
  }
  if (o.beard) {
    const beard = h.at((px, y, z) => {
      const x = Math.abs(px)
      if (z < 0.035) return 0.02
      const bar = capsule(0.003, -0.053, 0, 0.027, -0.0605, 0, 0.0068, 0.0052)(x, y, 0)
      if (o.beard === 'moustache') return smax(bar, Math.abs(h.raw(px, y, z) - 0.0022) - 0.0045 - 0.001 * noise(px * 600, y * 120, z * 120), 0.003)
      // Goatee: moustache, down round the mouth, and full on the chin.
      const down = capsule(0.028, -0.062, 0, 0.026, -0.092, 0, 0.0062, 0.009)(x, y, 0)
      const chin = ellipsoid(0, -0.101, 0, 0.029, 0.0185, 1)(x, y, 0)
      const shape = smin(smin(bar, down, 0.006), chin, 0.01)
      const thick = 0.0036 + 0.006 * smooth(-0.075, -0.1, y)
      return smax(shape, Math.abs(h.raw(px, y, z) - 0.001) - thick - 0.0009 * noise(px * 500, y * 90, z * 200), 0.003)
    })
    defs.push({ name: 'moustache', roughness: 0.85, cell: 0.0027, bounds: [-0.05, 0.05, HY - 0.13, HY - 0.038, HZ + 0.03, HZ + 0.135], sdf: beard, shade: 0.3, shadeScale: 0.3, paint: plain(o.beardColor, 0.22, 500), weigh: onHead })
  }
  write(name, sk, defs)
}

/** Mark: very big, black shirt, hair tied back, goatee. */
const mark = () =>
  civilian('mark', {
    wide: 1.17, girth: 1.03, belly: 0, chest: 0.014, trap: 0.012, arm: 1.22, neck: 1.15, jowl: 0, sleeve: 0.215, open: 1.415,
    shirt: 0x1c1c1f, buttons: 0x37373b, trousers: 0x1a1b1e, belt: 0x0f0e0d, metal: 0xb9b7b0, shoes: 0x100f0e, armSkin: 0xb27d5c,
    hair: [0x0e0b0a, 0x2a211d], brows: 0x17110e, cut: { slick: true, recede: 0.004, full: 0.72 }, ponytail: true, beard: 'goatee', beardColor: 0x1b1411,
    face: {
      width: 1.02, jaw: 1.16, brow: 1.2, nose: 1.08, lips: 0.95, age: 0.3, eyesClosed: false, eyeOpen: 0.0045, browHair: 1.2,
      skin: 0xbb8765, flush: 0xa4604a, shadow: 0x835642, lipColor: 0x96594b, stubble: 0.5, stubbleColor: 0x40322b, iris: 0x4b3321,
    },
  })

/** Mr Sterling: fifties, well fed, good shirt, gold watch. */
const sterling = () =>
  civilian('sterling', {
    wide: 1.02, girth: 1.1, belly: 0.024, chest: 0, trap: 0, arm: 1.05, neck: 1.1, jowl: 1, sleeve: 0.372, open: 1.45, pocket: true,
    shirt: 0xabc2e0, buttons: 0xe6e9ee, trousers: 0x2a3142, belt: 0x4a2a18, metal: 0xc7a860, shoes: 0x55301b, armSkin: 0xcb9a80, watch: 0xc9a24c,
    hair: [0x74583c, 0xb0926c], brows: 0x9a7c5c, cut: { recede: 0.017, full: 0.9 },
    face: {
      width: 1.05, jaw: 1.14, brow: 0.92, nose: 1.14, lips: 0.82, age: 0.85, eyesClosed: false, eyeOpen: 0.0044, browHair: 0.85, browLift: 0.003,
      skin: 0xd0a086, flush: 0xbe6f58, shadow: 0xa06f5b, lipColor: 0xab6c5f, stubble: 0.05, stubbleColor: 0x8a7768, iris: 0x6b87a0,
    },
  })

/** The barman: sixties, silver hair and moustache, wine-coloured waistcoat. */
const barman = () =>
  civilian('barman', {
    wide: 0.99, girth: 1.02, belly: 0.01, chest: 0, trap: 0, arm: 1, neck: 1.02, jowl: 0.75, sleeve: 0.34, open: 1.462,
    shirt: 0xe9e7e2, buttons: 0x1c1012, trousers: 0x1c1c20, belt: 0x121110, metal: 0xb9b7b0, shoes: 0x121110, armSkin: 0xc9957b, vest: 0x431c26,
    hair: [0x8b8883, 0xcfccc6], brows: 0x8f8a83, cut: { recede: 0.003, full: 1.35 }, beard: 'moustache', beardColor: 0xb0aca4,
    face: {
      width: 0.99, jaw: 1.02, brow: 1.0, nose: 1.12, lips: 0.8, age: 1, eyesClosed: false, eyeOpen: 0.0046, browHair: 1.2,
      skin: 0xd0a088, flush: 0xbf6e59, shadow: 0x9c6a57, lipColor: 0xa9685b, stubble: 0.08, stubbleColor: 0x9a938b, iris: 0x5d7488,
    },
  })

/** Victor Rakov: forty-seven, lean and weathered, cropped hair going grey. */
const rakov = () =>
  civilian('rakov', {
    wide: 0.98, girth: 0.95, belly: -0.004, chest: 0, trap: 0.004, arm: 0.97, neck: 0.96, jowl: 0, sleeve: 0.515, open: 1.43,
    shirt: 0x4a5560, buttons: 0x2a2c2e, trousers: 0x33363a, belt: 0x2a1d14, metal: 0x8f8d86, shoes: 0x2b2019, armSkin: 0xb58468, vest: 0x25282a,
    hair: [0x1c1816, 0x55504b], brows: 0x2f2621, cut: { recede: 0.012, full: 0.5 },
    face: {
      width: 0.93, jaw: 0.97, brow: 1.14, nose: 1.2, lips: 0.7, age: 0.95, eyesClosed: false, eyeOpen: 0.0044, browHair: 0.95,
      skin: 0xbd8c70, flush: 0xa9604a, shadow: 0x83553f, lipColor: 0x935c4f, stubble: 0.62, stubbleColor: 0x4d4642, iris: 0x7391a2,
    },
  })

/** Neville, the teller: thirties, neat, a bank tie and a knitted waistcoat. */
const teller = () =>
  civilian('teller', {
    wide: 0.93, girth: 0.97, belly: 0.004, chest: 0, trap: 0, arm: 0.9, neck: 0.94, jowl: 0, sleeve: 0.5, open: 1.5,
    shirt: 0xe4e6ea, buttons: 0x33414f, trousers: 0x2b303a, belt: 0x1a1512, metal: 0xb9b7b0, shoes: 0x1a1512, armSkin: 0xd0a288, vest: 0x2f4358, tie: 0x7a2430, watch: 0xb8bcc0,
    hair: [0x4a2f1c, 0x7d5434], brows: 0x5a3d28, cut: { recede: 0.002, full: 1.25 },
    face: {
      width: 0.97, jaw: 0.93, brow: 0.86, nose: 0.98, lips: 0.95, age: 0.25, eyesClosed: false, eyeOpen: 0.0052, browHair: 0.9, browLift: 0.002,
      skin: 0xd6a88e, flush: 0xc67a66, shadow: 0xa9785f, lipColor: 0xb47567, stubble: 0.06, stubbleColor: 0x8a6f5c, iris: 0x5b6b45,
    },
  })

/** Mr Barrow, the bank manager: sixties, silver hair, charcoal three-piece suit. */
const barrow = () =>
  civilian('barrow', {
    wide: 1.01, girth: 1.06, belly: 0.012, chest: 0, trap: 0, arm: 1.0, neck: 1.02, jowl: 0.85, sleeve: 0.368, open: 1.47, pocket: true,
    shirt: 0xc5d6e8, buttons: 0x2b3440, trousers: 0x33353b, belt: 0x15171a, metal: 0xb9b7b0, shoes: 0x101113, armSkin: 0xd0a088, watch: 0xc9a24c, vest: 0x3b3e44, tie: 0x1f3a2e,
    hair: [0x8a8680, 0xd6d2ca], brows: 0x8f8a83, cut: { recede: 0.012, full: 1.05 },
    face: {
      width: 1.0, jaw: 1.04, brow: 0.98, nose: 1.08, lips: 0.88, age: 0.92, eyesClosed: false, eyeOpen: 0.0046, browHair: 1.05,
      skin: 0xd3a68d, flush: 0xc37660, shadow: 0xa4725d, lipColor: 0xb17466, stubble: 0.04, stubbleColor: 0x9a938b, iris: 0x6a8296,
    },
  })

const cast = { miller, crystal, moretti, 'constable-a': constableA, 'constable-b': constableB, rosie, mark, sterling, barman, rakov, teller, barrow }
const wanted = process.argv.slice(2)
for (const [name, build] of Object.entries(cast)) if (wanted.length === 0 || wanted.includes(name)) build()
