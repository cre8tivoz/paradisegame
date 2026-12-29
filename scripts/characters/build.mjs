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
import { eyeballs, faceCells, faceMask, facePaint, flesh, head } from './head.mjs'
import { emptyPart, locks, shades } from './hair.mjs'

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
  const fingers = [[0.029, 0.09, 0.04, 0.024, 0.02], [0.0095, 0.095, 0.044, 0.027, 0.022], [-0.0095, 0.092, 0.041, 0.025, 0.021], [-0.0275, 0.083, 0.031, 0.02, 0.018]]
  fingers.forEach(([v, u, a, b, c], i) => {
    const r = i === 3 ? 0.0078 : 0.009
    // Each joint bends in towards the palm.
    let bend = 0.3 + i * 0.09
    let p = [u - 0.004, v, 0.002]
    let last = r + 0.001
    for (const [k, len] of [a, b, c].entries()) {
      const q = [p[0] + Math.cos(bend) * len, p[1] - 0.001 * (i - 1), p[2] - Math.sin(bend) * len]
      const next = r - 0.0008 * (k + 1)
      parts.push([cap(p, q, last, next), k === 0 ? 0.006 : 0.002])
      p = q
      last = next + 0.0003
      bend += 0.42 + i * 0.05
    }
  })
  return (x, y, z) => {
    const ax = Math.abs(x)
    let f = 1
    for (const [p, k] of parts) f = smin(f, p(ax, y, z), k)
    return f
  }
}

/** Turn a part definition into finished triangles with colour, shade and weights. */
function finish(def, everything, others, fine) {
  if (def.make) return { name: def.name, roughness: def.roughness, metalness: def.metalness, extras: def.extras, ...def.make(fine) }
  const g = mesh(def.sdf, def.bounds, typeof def.cell === 'function' ? def.cell(1 / fine) : def.cell)
  const col = []
  const joints = []
  const weights = []
  const mask = []
  const flow = []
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
    if (def.mask) mask.push(...def.mask(x, y, z))
    if (def.flow) flow.push(...def.flow(x, y, z))
  }
  // Drop triangles buried inside another part: scalp under hair, neck under
  // the collar. They cost time and can never be seen.
  const part = { name: def.name, roughness: def.roughness, metalness: def.metalness, extras: def.extras, pos: [], nrm: [], col: [], joints: [], weights: [], idx: [], ...(def.mask ? { mask: [] } : {}), ...(def.flow ? { flow: [] } : {}) }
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
        for (const [k, list] of [['col', col], ['joints', joints], ['weights', weights], ['mask', mask], ['flow', flow]]) if (part[k]) part[k].push(...list.slice(i * 4, i * 4 + 4))
      }
      part.idx.push(map.get(i))
    }
  }
  if (def.more) {
    // Hair by hair, on top of the solid part.
    const extra = def.more(fine)
    const first = part.pos.length / 3
    for (const k of ['pos', 'nrm', 'col', 'joints', 'weights', 'mask', 'flow']) if (part[k]) for (const v of extra[k]) part[k].push(v)
    for (const i of extra.idx) part.idx.push(first + i)
  }
  return part
}

/** Thin parts tear if they are built any coarser. */
const THIN = new Set(['collar', 'pockets', 'epaulettes', 'peak', 'band', 'tie', 'badge', 'eyes', 'brows', 'glasses', 'moustache', 'cigarette', 'star', 'buckle', 'cuffs'])

/** Everyone is built twice: in full, and lighter for phones. */
function write(name, sk, defs) {
  bake(name, sk, defs, 1)
  // Faces keep most of their detail; cloth, hair and hands give up the rest.
  bake(`${name}-lite`, sk, defs.map((def) => ({ ...def, cell: typeof def.cell === 'function' ? def.cell : def.cell * (THIN.has(def.name) ? 1.08 : 1.6) })), 0.62)
}

/** Threads to the metre, height of the creases, fuzz; and the weave. */
const FABRIC = {
  shirt: [1500, 0.0011, 0.25, 0], collar: [1500, 0.0003, 0.25, 0], cuffs: [1500, 0.0005, 0.25, 0], tee: [1300, 0.0011, 0.35, 0], dress: [1300, 0.0011, 0.35, 0],
  trousers: [1000, 0.0013, 0.35, 1], skirt: [1000, 0.0009, 0.4, 1], epaulettes: [1000, 0.0001, 0.3, 1], cap: [1000, 0.0003, 0.4, 1], band: [1000, 0, 0.2, 1], tie: [1500, 0.0002, 0.4, 1],
  vest: [800, 0.0007, 0.7, 2], cardigan: [560, 0.0003, 1.1, 2],
}
const HIDE = new Set(['shoes', 'belt', 'kit'])
const BARE = new Set(['hands', 'arms', 'legs', 'body'])

/** Tell the game what a part is made of. */
function surfaced(def) {
  if (def.extras) return def
  if (BARE.has(def.name)) return { ...def, extras: { surface: 'skin' }, mask: () => [0.08, 0, 0, 0] }
  if (HIDE.has(def.name)) return { ...def, extras: { surface: 'leather' } }
  const cloth = def.fabric ?? FABRIC[def.name]
  return cloth ? { ...def, extras: { surface: 'cloth', cloth: cloth.slice(0, 3), weave: cloth[3] } } : def
}

function bake(name, sk, list, fine) {
  const defs = list.map(surfaced)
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
  const parts = defs.map((def) => finish(def, (x, y, z) => near(null, x, y, z), near, fine))
  mkdirSync(OUT, { recursive: true })
  const file = toGlb(name, sk.bones, parts)
  writeFileSync(path.join(OUT, `${name}.glb`), file)
  const tris = parts.map((p) => `${p.name} ${p.idx.length / 3}`)
  console.log(`${name}: ${parts.reduce((t, p) => t + p.idx.length / 3, 0)} triangles, ${(file.length / 1024).toFixed(0)} KB (${tris.join(', ')})`)
}

/** One colour with a little variation, so nothing looks like flat plastic. */
const plain = (c, amount = 0.05, scale = 40) => {
  const base = typeof c === 'number' ? hex(c) : c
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
    d -= (0.0055 * knee + 0.0095 * hem + 0.004 * hip + 0.0012) * noise(lx * 14 + y * 6, y * 27 + ax * 12, z * 12)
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
    // Laces over the tongue.
    for (let i = 0; i < 4; i += 1) d = smin(d, capsule(fx - 0.013, 0.0985 - i * 0.0082, 0.045 + i * 0.0135, fx + 0.013, 0.0985 - i * 0.0082, 0.045 + i * 0.0135, 0.0026, 0.0026)(ax, y, z), 0.0025)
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

/** A folded shirt collar lying on the given chest, done up to `open`. */
function collarShape(chestShape, open = 1.5) {
  return (x, y, z) => {
    const ax = Math.abs(x)
    const top = 1.572 - 0.03 * smooth(-0.04, 0.05, z)
    const flare = 0.077 + 0.022 * smooth(top, top - 0.05, y)
    let fold = smax(Math.abs(Math.hypot(x, (z + 0.022) * 0.96) - flare) - 0.006, Math.max(y - top, top - 0.05 - y), 0.006)
    if (z < 0) return fold
    fold = smax(fold, 0.002 - ax * 0.9 - (open - y) * 0.42, 0.004)
    const side = (px, py, qx, qy) => ((ax - px) * (qy - py) - (y - py) * (qx - px)) / Math.hypot(qx - px, qy - py)
    const edges = [side(0.02, 1.495, 0.072, 1.55), side(0.072, 1.55, 0.082, 1.462), side(0.082, 1.462, 0.02, 1.495)]
    const wing = Math.min(Math.max(...edges), Math.max(...edges.map((e) => -e)))
    return smin(fold, smax(wing, Math.abs(chestShape(x, y, z) - 0.0095) - 0.0058, 0.007), 0.014)
  }
}

/** Where the hair stops, in head space. Negative is hair. */
const hairLine = (recede) => (x, y, z) => {
  const ax = Math.abs(x)
  const wander = 0.0022 * noise(x * 130, y * 130, z * 130 + 3)
  const front = 0.0775 + recede * (0.45 + 0.95 * smooth(0.012, 0.036, ax)) - 0.019 * smooth(0.03, 0.054, ax)
  // Sideburns to the middle of the ear, then up and round behind it.
  const side = mix(front, -0.016, smooth(0.049, 0.026, z))
  const back = mix(side, -0.066, smooth(-0.014, -0.05, z))
  const round = Math.hypot((z + 0.014) / 0.023, (y + 0.013) / 0.036) - 1
  return Math.max(back - y + wander, ax > 0.05 ? -round * 0.02 : -1)
}

/** The first hairs of a hairline: short, fine and sparse, so it never starts at a hard edge. */
function edging(h, line, comb, { fine, seed, count, length, into, paint }) {
  return locks(h, {
    surface: h.base, seed, count: Math.round(count * fine), steps: 2, into,
    bounds: [-0.095, 0.095, -0.075, 0.13, -0.125, 0.1],
    grows: (x, y, z) => { const l = line(x, y, z); return smooth(0.0035, -0.001, l) * smooth(-0.014, -0.007, l) },
    comb, length: () => length, lift: (t) => 0.0007 + 0.0016 * t, width: 0.0021 / Math.sqrt(fine), wild: 0.24, uneven: 0.6, rootShade: 0.8,
    // All root and no tip, whatever has been dyed further down.
    paint: (...lock) => { const shade = paint(...lock); return (t) => shade(t * 0.12) },
  })
}

/**
 * Short back and sides. `recede` lifts the hairline, `slick` combs it straight
 * back, `full` lengthens it, `part` says which side it is parted on, `curl`
 * stops it lying flat. Returns the mass of it, and the locks on top.
 */
function shortHair(h, { recede = 0, slick = false, full = 1, part = 1, curl = 0, seed = 3, count = 2100, below = null } = {}, paint) {
  const line = hairLine(recede)
  const cut = below === null ? line : (x, y, z) => Math.max(line(x, y, z), y - below(z))
  const thick = (x, y, z) => (0.0028 + 0.0068 * smooth(0.03, 0.1, y)) * (0.35 + 0.65 * full)
  const mass = (x, y, z) => {
    const l = cut(x, y, z)
    return smax(h.base(x, y, z) - 0.0002 - thick(x, y, z) * 0.62 * smooth(0.001, 0.022, -l), l * 0.75 + 0.0078, 0.002)
  }
  const comb = slick
    ? (x, y, z) => [x * 5, y > 0.05 ? 0.12 : -0.5, -1]
    : (x, y, z) => {
        const top = smooth(0.045, 0.078, y)
        const behind = smooth(-0.03, -0.075, z)
        // Across the top from the parting, forward at the front; down at the sides and back.
        const over = part * mix(-1, 1, smooth(0.012, 0.042, x * part))
        return [mix(0, over * 0.85, top) * (1 - behind), mix(-1, -0.15, top) - behind, mix(-0.55, mix(0.62, 0.2, smooth(0.02, 0.07, z)), top) * (1 - behind)]
      }
  const grow = (fine, into) =>
    locks(h, {
      into: edging(h, cut, comb, { fine, seed: seed + 40, count: 1500, length: slick ? 0.017 : 0.0115, into, paint }),
      surface: h.base, seed, count: Math.round(count * fine), steps: 4,
      bounds: [-0.095, 0.095, -0.075, 0.13, -0.125, 0.1],
      grows: (x, y, z) => smooth(0.001, 0.006, -cut(x, y, z)),
      comb,
      length: (x, y, z) => mix(0.021, slick ? 0.06 : 0.05, smooth(0.03, 0.085, y)) * (0.35 + 0.65 * full) * mix(0.45, 1, smooth(0.0, 0.02, -cut(x, y, z))),
      lift: (t, root) => mix(0.0012, thick(...root) * (slick ? 0.95 : 1.25), Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62)) * mix(0.5, 1, smooth(0, 0.02, -cut(...root))),
      width: 0.0056 / Math.sqrt(fine), wild: slick ? 0.05 : 0.2, curl, uneven: 0.35, paint,
    })
  return { mass, comb, grow, line: cut }
}

/**
 * Hair to the shoulders, parted at `partAt` and falling either side of the face.
 * `edge` is the hairline at the parting, which comes down by `dip` at the temples.
 */
function longHair(h, { edge, dip, partAt, fall, spread, wave, count, seed, solid }, paint) {
  const line = (x, y, z) => {
    const front = edge - dip * smooth(0.012, 0.06, Math.abs(x - partAt)) + 0.002 * noise(x * 120, y * 120, z * 120)
    return Math.max(mix(front, -0.05, smooth(0.05, 0.01, z)) - y, z > 0.02 ? -1 : -0.05 - y)
  }
  const curtain = (x, y, z) => {
    const ax = Math.abs(x)
    const wide = 0.071 + spread * smooth(0.02, -0.1, y)
    const sides = capsule(0.074, 0.018, -0.012, wide + 0.003, -0.125, -0.016, 0.015, 0.02)(ax, y, z)
    return smin(sides, ellipsoid(0, -0.05, -0.06, 0.077 + spread * 0.6, 0.1, 0.045)(x, y, z), 0.03)
  }
  const mass = (x, y, z) => {
    const l = line(x, y, z)
    const cap = smax(h.base(x, y, z) - 0.0025 * smooth(0, 0.03, -l), l * 0.8 + 0.0085, 0.003)
    return smin(cap, curtain(x, y, z) + 0.004, 0.018)
  }
  const comb = (x, y, z) => {
    const side = x < partAt ? -1 : 1
    const top = smooth(0.05, 0.095, y)
    return [side * mix(0.12, 1, top), mix(-1, -0.25, top), mix(-0.12, -1.5, smooth(0.0, 0.04, z) * smooth(-0.03, 0.03, y)) - 0.25 * top * smooth(0.02, -0.06, z)]
  }
  const grow = (fine, into) => {
    const p = into ?? emptyPart()
    edging(h, (x, y, z) => (z > 0.0 ? line(x, y, z) : 1), comb, { fine, seed: seed + 40, count: 700, length: 0.022, into: p, paint })
    const common = { surface: (x, y, z) => smin(h.base(x, y, z), curtain(x, y, z) + 0.002, 0.018), into: p, comb, solid, curl: wave, turns: 1.6, paint, uneven: 0.2, wild: 0.07 }
    // From the scalp, over the top and down.
    locks(h, { ...common, seed, count: Math.round(count * fine), steps: 9, bounds: [-0.1, 0.1, -0.05, 0.13, -0.13, 0.1],
      grows: (x, y, z) => smooth(0, 0.006, -line(x, y, z)) * mix(1, 2, 0) * (y > 0 ? 1 : 0.5),
      length: (x, y) => fall + Math.max(0, y) * 0.75, lift: (t) => 0.002 + 0.0085 * Math.sin(Math.min(1, t * 1.6) * 1.57), hang: (x, y) => 0.75 * smooth(-0.01, -0.09, y), width: 0.0085 / Math.sqrt(fine) })
    return p
  }
  return { mass, comb, grow, line }
}

/** Everything on a head but the skin: eyes, lashes, brows, hair and beard. */
function headParts(h, onHead, { style, line = style?.line, mass = style.mass, grow = style.grow, comb = style.comb, box, colours, roughness = 0.6, gloss = 1, brow, moustache, bury = 0.0045, under = null }) {
  const { f } = h
  const inHead = (b) => { const a = h.from(b[0], b[2], b[4]); const c = h.from(b[1], b[3], b[5]); return [a[0], c[0], a[1], c[1], a[2], c[2]] }
  const surface = (x, y, z) => h.raw(x, y, z)
  const weigh = (part) => {
    const w = onHead()
    for (let i = 0; i < part.pos.length / 3; i += 1) {
      part.joints.push(...w.joints)
      part.weights.push(...w.weights)
    }
    return part
  }
  if (line) h.scalp = { line, colour: (under ? (x, y, z) => under(...h.from(x, y, z)) : () => mixRgb(hex(colours[0]), hex(colours[1]), 0.4)) }
  const defs = []
  if (!f.eyesClosed) {
    defs.push({
      name: 'eyes', roughness: 0.09, bounds: inHead([-0.05, 0.05, -0.016, 0.014, 0.054, 0.085]),
      sdf: h.at((x, y, z) => Math.hypot(Math.abs(x) - h.eyeX, y - h.eyeY, z - h.eyeZ) - h.eyeR),
      extras: { surface: 'eyes', eye: h.from(h.eyeX, h.eyeY, h.eyeZ), radius: f.eyeOpen * h.scale, iris: f.iris },
      make: () => {
        const p = { ...emptyPart(), ...eyeballs(h), joints: [], weights: [] }
        for (let i = 0; i < p.pos.length / 3; i += 1) p.col.push(1, 1, 1, 1)
        return weigh({ pos: p.pos, nrm: p.nrm, idx: p.idx, col: p.col, joints: [], weights: [] })
      },
    })
  }
  // The mass of the hair, combed the same way as the locks that lie on it.
  defs.push({
    name: 'hair', roughness, cell: 0.005, bounds: inHead(box), sdf: h.at(mass), shade: 0.5, shadeScale: 0.4, bury, weigh: onHead,
    paint: under ?? ((x, y, z) => mixRgb(hex(colours[0]), hex(colours[1]), 0.45).map((v) => v * 0.8 * (1 + 0.35 * noise(x * 300, y * 60, z * 60)))),
    mask: () => [0.5, 0, 0.5, 0],
    flow: (x, y, z) => { const d = comb(...h.to(x, y, z), 0); const l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l, d[2] / l, 0] },
    extras: { surface: 'hair', gloss },
    more: (fine) => {
      const p = grow(fine)
      // Brows: short hairs, up at the inner end and out along the ridge.
      const lift = f.browLift
      const ridge = (ax) => 0.0168 + lift + (ax < 0.036 ? smooth(0.011, 0.036, ax) * 0.0055 : 0.0055 - smooth(0.036, 0.056, ax) * 0.0085)
      const bh = f.browHair
      locks(h, {
        surface, seed: 11, count: Math.round(330 * Math.sqrt(fine)), steps: 2, into: p, bounds: [-0.06, 0.06, 0.004, 0.034, 0.05, 0.1],
        grows: (x, y0) => { const ax = Math.abs(x); const y = h.uneven(x, y0); const half = 0.0036 * bh * mix(0.75, 1, smooth(0.01, 0.02, ax)) * mix(1, 0.3, smooth(0.038, 0.056, ax)); return smooth(0.0095, 0.014, ax) * (1 - smooth(0.052, 0.057, ax)) * (1 - smooth(half * 0.6, half * 1.15, Math.abs(y - ridge(ax)))) },
        comb: (x, y) => { const ax = Math.abs(x); const up = mix(0.6, -0.25, smooth(0.012, 0.045, ax)) - (h.uneven(x, y) - ridge(ax)) * 130; return [Math.sign(x) * 1, up, -0.2] },
        length: (x) => 0.0088 * mix(0.75, 1.05, smooth(0.01, 0.03, Math.abs(x))) * Math.sqrt(bh), lift: (t) => 0.0006 + 0.0011 * t, width: 0.0019, wild: 0.16, rootShade: 0.8, paint: shades(hex(brow), hex(brow).map((v) => v * 1.35)),
      })
      if (moustache) moustache(p, fine)
      return weigh({ ...p, joints: [], weights: [] })
    },
  })
  return defs
}

/** Lashes, on the edge of the upper lid, which they shut with. Two-sided slivers. */
function lashes(h, weigh, colour) {
  const { f } = h
  const p = { pos: [], nrm: [], idx: [], col: [], joints: [], weights: [], mask: [] }
  const c = hex(colour)
  const rand = (i) => 0.5 + 0.5 * noise(i * 3.7, 2, 9)
  const n = 26
  for (const side of [1, -1])
    for (let i = 0; i <= n; i += 1) {
      const t = -0.8 + (1.78 * i) / n
      const x = h.eyeX + t * 0.0149 * f.eyeWide
      const y = f.eyesClosed ? h.eyeY - 0.0062 + 0.0034 * t * t : h.lidUp(x) + 0.0003
      const z = h.eyeZ + Math.sqrt(Math.max(0, (h.eyeR + 0.0019) ** 2 - (x - h.eyeX) ** 2 - (y - h.eyeY) ** 2))
      const long = (0.0034 + 0.0026 * smooth(-0.8, 0.6, t)) * mix(0.75, 1.1, rand(i + side * 50)) * (f.lashLong ?? 1)
      const dir = [t * 0.75, f.eyesClosed ? -0.5 : 0.42, 0.8]
      const base = p.pos.length / 3
      const w = 0.00042
      for (const [dx, k] of [[-w, 0], [w, 0], [0, 1]]) {
        p.pos.push(...h.from(side * (x + dx + dir[0] * long * k), y + dir[1] * long * k * (0.4 + 0.6 * k), z - 0.0002 + dir[2] * long * k))
        p.nrm.push(0, 0.5, 0.86)
        p.col.push(...c, 1)
        p.mask.push(0, 0, 1, 0)
        const j = weigh()
        p.joints.push(...j.joints)
        p.weights.push(...j.weights)
      }
      p.idx.push(base, base + 1, base + 2, base, base + 2, base + 1)
    }
  return p
}

/** The skin of a head and neck. */
function faceSkin(h, onHead, { sdf, bounds, weigh, lash = 0x1c120e }) {
  const { f } = h
  return {
    name: 'skin', roughness: 0.56, cell: (fine) => faceCells(h, fine), bounds, sdf, shade: 0.62, shadeScale: 0.5, weigh,
    paint: (x, y, z) => {
      const at = h.to(x, y, z)
      const c = facePaint(h, ...at)
      if (!h.scalp) return c
      // Hair too short to see one by one darkens the skin where it starts.
      const l = h.scalp.line(...at) + 0.0022 * noise(at[0] * 420, at[1] * 420, at[2] * 420)
      const k = 0.82 * smooth(0.0045, -0.0055, l)
      return k > 0 ? mixRgb(c, h.scalp.colour(...at), k) : c
    },
    mask: (x, y, z) => faceMask(h, ...h.to(x, y, z)),
    extras: { surface: 'skin', eye: h.from(h.eyeX, h.eyeY, h.eyeZ), shut: f.eyesClosed ? 0 : (f.eyeOpen * 1.64) / (h.eyeR + 0.002) },
    more: () => lashes(h, onHead, lash),
  }
}

/** A moustache or a goatee, hair by hair. */
function whiskers(h, kind, colours, count = 420) {
  const { mouthY, tipY, mw } = h
  return (into, fine) => {
    const top = tipY - 0.0125
    const paint = shades(hex(colours[0]), hex(colours[1]))
    const surface = h.raw
    locks(h, {
      surface, seed: 21, count: Math.round(count * Math.sqrt(fine)), steps: 3, into, bounds: [-0.042, 0.042, mouthY - 0.012, tipY, 0.055, 0.12],
      grows: (x, y) => { const ax = Math.abs(x); const droop = 0.011 * smooth(0.014, 0.034, ax); return (1 - smooth(mw + 0.002, mw + 0.007, ax)) * smooth(mouthY + 0.0035 - droop, mouthY + 0.006 - droop, y) * (1 - smooth(top - 0.001 - droop * 0.9, top + 0.0015 - droop * 0.9, y)) },
      comb: (x) => [Math.sign(x) * mix(0.25, 1, smooth(0, 0.016, Math.abs(x))), -1, 0.15], length: () => 0.0125, lift: (t) => 0.001 + 0.0042 * Math.sin(t * 2.4), width: 0.0026, wild: 0.16, rootShade: 0.62, paint,
    })
    if (kind === 'moustache') return
    locks(h, {
      surface, seed: 22, count: Math.round(count * 1.5 * Math.sqrt(fine)), steps: 3, into, bounds: [-0.045, 0.045, -0.135, mouthY + 0.004, 0.03, 0.11],
      grows: (x, y, z) => { const ax = Math.abs(x); const down = Math.exp(-(((ax - mw - 0.0035) / 0.0055) ** 2)) * (y < mouthY + 0.002 ? 1 : 0); const chin = (1 - smooth(0.022, 0.034, ax)) * smooth(mouthY - 0.019, mouthY - 0.0245, y); const tuft = (1 - smooth(0.005, 0.009, ax)) * smooth(mouthY - 0.011, mouthY - 0.0135, y); return Math.max(down, chin, tuft) * smooth(0.035, 0.05, z) },
      comb: (x) => [-x * 9, -1, 0.35], length: (x, y) => mix(0.01, 0.021, smooth(mouthY - 0.012, mouthY - 0.035, y)), lift: (t) => 0.001 + 0.0055 * t, width: 0.0032, wild: 0.2, rootShade: 0.6, paint,
    })
  }
}

// === Detective Miller ========================================================

function miller() {
  const m = {
    hipY: 0.985, waistY: 1.09, chestY: 1.27, neckY: 1.53, shoulderX: 0.182, shoulderY: 1.436, armZ: -0.012,
    upperArm: 0.292, foreArm: 0.262, legX: 0.102, kneeY: 0.515, ankleY: 0.092,
  }
  const sk = skeleton(m)
  const r = rig(m, sk)
  const f = {
    width: 1, jaw: 1.05, chin: 1.08, chinOut: 0.002, long: 0.003, hollow: 0.35, brow: 1.2, eyeOpen: 0.0048, hood: 0.75, bags: 0.8, noseWide: 1.1, noseLong: 0.003, hump: 0.7, bent: 0.0012, mouthWide: 1.04, upperLip: 0.75, lowerLip: 0.85, corners: -0.4, age: 0.7, frown: 0.7, skew: 0.62, browHair: 1.1,
    skin: 0xbd8f76, flush: 0xa5604f, shadow: 0x8b5b49, lipColor: 0x9a5c50, stubble: 0.5, stubbleColor: 0x5d524c, iris: 0x5f7487,
  }
  const HY = 1.7
  const HZ = 0.012
  const h = head(0, HY, HZ, f)
  const neck = capsule(0, 1.47, -0.03, 0, 1.64, -0.018, 0.064, 0.0555)
  const adam = ellipsoid(0, 1.578, 0.034, 0.009, 0.014, 0.009)

  const torso = column([
    [0.94, 0.176, 0.128, -0.002], [1.02, 0.183, 0.139, 0.004], [1.08, 0.19, 0.15, 0.012], [1.17, 0.186, 0.15, 0.013],
    [1.28, 0.189, 0.144, 0.007], [1.37, 0.187, 0.132, 0], [1.43, 0.161, 0.112, -0.012], [1.48, 0.115, 0.09, -0.02], [1.55, 0.07, 0.072, -0.02],
  ])
  const A = [m.shoulderX, m.shoulderY, m.armZ]
  const E = sk.elbow
  const W = sk.wrist
  const upper = capsule(A[0] - 0.014, A[1] - 0.012, A[2], ...E, 0.064, 0.053)
  const fore = capsule(...E, W[0] - ARM[0] * 0.02, W[1] - ARM[1] * 0.02, W[2], 0.053, 0.038)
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
    d -= (0.0055 * elbow + 0.006 * low + 0.0012) * noise(spiral, x * 8, z * 16) * smooth(0.02, 0.12, t)
    // Buttoned cuff: a firmer band at the wrist.
    const cuff = smax(Math.abs(t - (armLen - 0.02)) - 0.033, fore(ax, y, z) - 0.004, 0.008)
    d = Math.min(Math.max(d, t - (armLen - 0.03)), cuff)
    return d
  }
  const chestShape = (x, y, z) => {
    let d = torso(x, y, z)
    d = smin(d, ellipsoid(0.085, 1.375, 0.066, 0.088, 0.066, 0.058)(Math.abs(x), y, z), 0.05)
    d = smin(d, capsule(0.045, 1.508, -0.032, 0.155, 1.442, -0.018, 0.046, 0.051)(Math.abs(x), y, z), 0.05)
    return d
  }
  const shirt = (x, y, z) => {
    let d = smin(chestShape(x, y, z), sleeve(x, y, z), 0.045)
    // Shirt bloused over the belt, with pull lines.
    const waist = Math.exp(-(((y - 1.07) / 0.05) ** 2))
    d -= waist * (0.004 + 0.009 * noise(x * 30, y * 9, z * 30))
    const side = smooth(0.05, 0.16, Math.abs(x))
    d -= (0.0014 + 0.003 * side) * noise(Math.abs(x) * 15 + y * 25, y * 9 - Math.abs(x) * 16, z * 13)
    // Creases running into the armpit.
    const pit = Math.exp(-(((Math.abs(x) - 0.165) / 0.055) ** 2) - ((y - 1.36) / 0.07) ** 2)
    d -= 0.0026 * pit * Math.sin((Math.abs(x) * 0.8 + y * 0.9) * 150)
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
    const ax = Math.abs(x)
    const knot = smax(ax - mix(0.0135, 0.021, smooth(1.486, 1.524, y)), Math.max(Math.abs(y - 1.506) - 0.02, Math.abs(chestShape(x, Math.min(y, 1.5), z) - 0.0145) - 0.0095), 0.006)
    return z < 0 ? 1 : smin(Math.max(blade, 1.03 - y, y - 1.505), knot, 0.004)
  }

  const { trousers, belt, buckle } = trouserShapes(m)
  const shoes = shoeShape(m)
  const collar = collarShape(chestShape)
  const hands = hand(m, sk, 1.08)

  const skinAll = (x, y, z) => {
    const d = h.skin(x, y, z)
    let n = smin(neck(x, y, z), adam(x, y, z), 0.03)
    n = Math.max(n, 1.49 - y)
    return smin(d, n, 0.026)
  }
  const style = shortHair(h, { recede: 0.006, full: 0.85, seed: 5 }, shades(hex(0x241c18), hex(0x4a3c33), { grey: hex(0x9a938b), greyAt: (x, y) => 0.12 + 0.62 * smooth(0.055, 0.0, y) }))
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
    faceSkin(h, onHead, { sdf: skinAll, bounds: [-0.105, 0.105, 1.485, 1.86, -0.14, 0.15], weigh: (x, y) => r.pack(r.torso(Math.max(y, m.neckY))) }),
    ...headParts(h, onHead, { style, box: [-0.1, 0.1, -0.09, 0.14, -0.14, 0.115], colours: [0x2a211c, 0x4a3c33], brow: 0x3a2f29 }),
    { name: 'hands', roughness: 0.6, cell: 0.0052, bounds: [-reach, reach, W[1] - 0.2, W[1] + 0.05, -0.08, 0.1], sdf: hands, shadeScale: 0.5,
      paint: plain(flesh(0xbb8568), 0.08, 90), weigh: (x, y) => r.pack(r.arm(x, y, 1)) },
    { name: 'shirt', roughness: 0.82, cell: 0.0135, bounds: [-reach, reach, 0.98, 1.57, -0.2, 0.2], sdf: shirt, paint: plain(0xe7e5df, 0.02), weigh: byShirt },
    { name: 'collar', roughness: 0.8, cell: 0.0048, bounds: [-0.12, 0.12, 1.45, 1.585, -0.14, 0.15], sdf: collar, shadeScale: 0.5, paint: plain(0xecebe6, 0.02), weigh: (x, y) => r.pack(r.torso(Math.min(y, m.neckY - 0.005))) },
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
    scale: 0.94, width: 0.95, jaw: 0.86, chin: 0.8, long: -0.003, full: 0.4, hollow: 0.1, brow: 0.55, eyeOpen: 0, eyesClosed: true, hood: 0, bags: 0, noseWide: 0.82, noseLong: -0.002, tipUp: 0.002, mouthWide: 0.95, upperLip: 1.15, lowerLip: 1.2, ear: 0.9, lipstick: 0.75, browHair: 0.7, browLift: 0.0035,
    skin: 0xd3b4a0, flush: 0xc49a8a, shadow: 0xa98679, lipColor: 0xb27f76, stubble: 0, stubbleColor: 0, iris: 0x5f7487,
  }
  const HY = 1.518
  const HZ = 0.004
  const h = head(0, HY, HZ, f)
  const neck = capsule(0, 1.32, -0.025, 0, 1.462, -0.012, 0.049, 0.044)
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
    d = smin(d, capsule(A[0] - 0.01, A[1], A[2], A[0] + ARM[0] * 0.06, A[1] + ARM[1] * 0.06, A[2], 0.054, 0.053)(ax, y, z), 0.03)
    const t = (ax - A[0]) * ARM[0] + (y - A[1]) * ARM[1]
    if (ax > A[0]) d = smax(d, t - 0.085, 0.004)
    // Skirt gathers from the waist seam.
    const skirt = smooth(1.0, 0.8, y)
    d -= skirt * 0.008 * Math.sin(Math.atan2(x, z) * 17 + noise(x * 6, y * 5, z * 6) * 2)
    d -= 0.004 * noise(x * 24, y * 17, z * 24) + 0.003 * Math.exp(-(((y - 1.02) / 0.008) ** 2))
    // V neckline.
    const v = ax * 0.92 + (1.225 - y) * 0.4
    if (z > -0.02) d = smax(d, -v, 0.004)
    d = smax(d, y - 1.36, 0.004)
    return smax(d, 0.5 - y, 0.004)
  }
  // Blonde and wavy, parted off centre, down past her shoulders.
  const flowing = longHair(h, { seed: 31, edge: 0.074, dip: 0.03, partAt: -0.012, fall: 0.215, spread: 0.017, wave: 0.3, count: 1500, solid: (x, y, z) => { const p = h.from(x, y, z); return Math.min(upperBody(...p), neck(...p)) / h.scale } }, shades(hex(0x7d6140), hex(0xb99c70), { tip: 1.12 }))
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
    const c = onFace ? facePaint(h, ...h.to(x, y, z)) : flesh(f.skin)
    if (!onFace) return c.map((v) => v * (1 + 0.04 * noise(x * 60, y * 60, z * 60)))
    // Closed lashes.
    const ax = Math.abs(x) / f.scale
    const ly = (y - HY) / f.scale - h.eyeY + 0.0062 - ((ax - h.eyeX) / 0.0149) ** 2 * 0.0034
    const lash = Math.exp(-((ly / 0.0016) ** 2)) * (1 - smooth(0.0125, 0.0155, Math.abs(ax - h.eyeX))) * (z > 0.05 ? 1 : 0)
    return mixRgb(c, hex(0x4a342a), 0.85 * lash)
  }
  const weighSkin = (x, y, z) => (Math.abs(x) < 0.2 && y < 0.86 ? r.pack(r.leg(x, y, z)) : byUpper(x, y, z, 9))
  const defs = [
    { ...faceSkin(h, () => r.pack([['head', 1]]), { sdf: skin, bounds: [-0.1, 0.1, 1.4, 1.67, -0.12, 0.14], weigh: weighSkin, lash: 0x4a342a }), paint },
    { name: 'body', roughness: 0.62, cell: 0.0078, bounds: [-reach, reach, 0.42, 1.408, -0.14, 0.16], sdf: skin, shade: 0.6, paint, weigh: weighSkin },
    ...headParts(h, () => r.pack([['head', 1]]), { ...flowing, box: [-0.14, 0.14, -0.17, 0.14, -0.15, 0.115], colours: [0x7d6140, 0xb99c70], brow: 0x8a6d49, bury: 0.012 }),
    { name: 'dress', roughness: 0.9, cell: 0.0095, bounds: [-0.27, 0.27, 0.48, 1.39, -0.2, 0.21], sdf: dress, paint: dressPaint, weigh: (x, y, z) => (y < 0.86 ? r.pack([['hips', 1]]) : byUpper(x, y, z, 1.35)) },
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
    hipY: 0.985, waistY: 1.09, chestY: 1.27, neckY: 1.53, shoulderX: 0.186, shoulderY: 1.436, armZ: -0.012,
    upperArm: 0.292, foreArm: 0.262, legX: 0.102, kneeY: 0.515, ankleY: 0.092,
  }
  const sk = skeleton(m)
  const r = rig(m, sk)
  const f = o.face
  const q = o.coarse ?? 1
  const HY = 1.7
  const HZ = 0.012
  const h = head(0, HY, HZ, f)
  const A = [m.shoulderX, m.shoulderY, m.armZ]
  const E = sk.elbow
  const W = sk.wrist
  const along = (x, y) => (Math.abs(x) - A[0]) * ARM[0] + (y - A[1]) * ARM[1]

  const g = o.girth
  const torso = column([
    [0.94, 0.174, 0.126, -0.002], [1.02, 0.176 * g, 0.132 * g, 0.002], [1.08, 0.178 * g, 0.136 * g, 0.006], [1.17, 0.184 * g, 0.138 * g, 0.006],
    [1.28, 0.191, 0.141, 0.005], [1.37, 0.191, 0.132, 0], [1.43, 0.164, 0.112, -0.012], [1.48, 0.115, 0.09, -0.02], [1.53, 0.062, 0.062, -0.022], [1.56, 0.04, 0.04, -0.024],
  ])
  const chestShape = (x, y, z) => {
    const ax = Math.abs(x)
    let d = smin(torso(x, y, z), ellipsoid(0.088, 1.37, 0.064, 0.09, 0.066, 0.06)(ax, y, z), 0.05)
    d = smin(d, capsule(0.045, 1.508, -0.032, 0.158, 1.444, -0.018, 0.046, 0.051)(ax, y, z), 0.05)
    return d
  }
  // The open neck shows the throat and the top of the chest.
  const vee = (x, y) => Math.abs(x) * 0.9 + (1.46 - y) * 0.42
  const sleeveLen = 0.232
  const sleeveCore = capsule(A[0] - 0.014, A[1] - 0.012, A[2], A[0] + ARM[0] * 0.26, A[1] + ARM[1] * 0.26, A[2], 0.064, 0.066)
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
    d -= (0.0012 + 0.0028 * side) * noise(ax * 15 + y * 25, y * 9 - ax * 16, z * 13)
    const pit = Math.exp(-(((ax - 0.17) / 0.055) ** 2) - ((y - 1.36) / 0.07) ** 2)
    d -= 0.0022 * pit * Math.sin((ax * 0.8 + y * 0.9) * 150)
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
    const strip = Math.max(Math.abs(z + 0.02) - 0.024, 0.1 - Math.abs(x), Math.abs(x) - 0.187)
    return y < 1.4 ? 1 : smax(strip, Math.abs(Math.min(chestShape(x, y, z), sleeveCore(Math.abs(x), y, z)) - 0.0075) - 0.006, 0.006)
  }
  const badge = (x, y, z) => smax(Math.max(Math.abs(x + 0.092) - 0.036, Math.abs(y - 1.412) - 0.0085), onChest(x, y, z, 0.007, 0.005), 0.003)

  const upper = capsule(A[0] + ARM[0] * 0.1, A[1] + ARM[1] * 0.1, A[2], ...E, 0.05, 0.043)
  const biceps = ellipsoid(A[0] + ARM[0] * 0.19, A[1] + ARM[1] * 0.19, A[2] + 0.006, 0.037, 0.048, 0.039)
  const fore = capsule(...E, ...W, 0.043, 0.0275)
  const bulk = capsule(E[0] + ARM[0] * 0.04, E[1] + ARM[1] * 0.04, E[2], E[0] + ARM[0] * 0.1, E[1] + ARM[1] * 0.1, E[2] + 0.004, 0.046, 0.04)
  const hands = hand(m, sk, 1.06)
  const arms = (x, y, z) => {
    const ax = Math.abs(x)
    if (along(x, y) < 0.13) return 1
    const d = smin(smin(upper(ax, y, z), biceps(ax, y, z), 0.03), smin(fore(ax, y, z), bulk(ax, y, z), 0.03), 0.02)
    return smin(d, hands(x, y, z), 0.02)
  }
  const neck = capsule(0, 1.47, -0.03, 0, 1.64, -0.018, 0.061, 0.0535)
  const adam = ellipsoid(0, 1.578, 0.034, 0.009, 0.014, 0.009)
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
  // Under a cap, hair stops at the band.
  const style = shortHair(h, { ...o.cut, below: o.cap ? (z) => 0.058 + z * 0.1 : null }, shades(hex(o.hair[0]), hex(o.hair[1])))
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
  const armSkin = plain(flesh(o.armSkin), 0.06, 70)
  const defs = [
    faceSkin(h, onHead, { sdf: skin, bounds: [-0.105, 0.105, 1.41, 1.86, -0.14, 0.16], weigh: (x, y) => r.pack(r.torso(y > 1.52 ? Math.max(y, m.neckY) : y)) }),
    ...headParts(h, onHead, { style, box: [-0.1, 0.1, -0.09, 0.14, -0.14, 0.115], colours: o.hair, brow: o.brows, moustache: o.moustache ? whiskers(h, 'moustache', o.hair) : undefined }),
    { name: 'arms', roughness: 0.6, cell: 0.0062 * q, bounds: [-reach, reach, W[1] - 0.2, A[1] - 0.08, -0.09, 0.1], sdf: arms, shadeScale: 0.5, paint: armSkin, weigh: (x, y) => r.pack(r.arm(x, y, 1)) },
    { name: 'shirt', roughness: 0.82, cell: 0.0115 * q, bounds: [-reach, reach, 0.98, 1.57, -0.2, 0.2], sdf: shirt, paint: cloth, weigh: byShirt },
    { name: 'pockets', fabric: [1500, 0.0003, 0.25, 0], roughness: 0.82, cell: 0.005 * q, bounds: [-0.16, 0.16, 1.255, 1.405, 0.03, 0.2], sdf: (x, y, z) => pockets(x, y, z) - 0.0012, shade: 0.6, shadeScale: 0.5, bury: 0.0075, paint: cloth, weigh: byTorso },
    { name: 'epaulettes', roughness: 0.82, cell: 0.0062, bounds: [-0.21, 0.21, 1.4, 1.56, -0.06, 0.02], sdf: epaulettes, shade: 0.4, shadeScale: 0.4, bury: 0.008, paint: plain(0x1d2740, 0.04), weigh: byShirt },
    { name: 'badge', roughness: 0.3, metalness: 0.3, cell: 0.0045, bounds: [-0.14, -0.05, 1.395, 1.43, 0.03, 0.2], sdf: badge, shade: 0.2, paint: plain(0x10131c, 0), weigh: byTorso },
    { name: 'collar', roughness: 0.8, cell: 0.0046, bounds: [-0.12, 0.12, 1.45, 1.585, -0.14, 0.15], sdf: collar, shadeScale: 0.5, paint: cloth, weigh: (x, y) => r.pack(r.torso(Math.min(y, m.neckY - 0.005))) },
    { name: 'trousers', roughness: 0.88, cell: 0.0145 * q, bounds: [-0.26, 0.26, 0.03, 1.04, -0.18, 0.18], sdf: trousers, paint: plain(0x1f2a45, 0.05, 60), weigh: byLeg },
    { name: 'belt', roughness: 0.42, cell: 0.0085 * q, bounds: [-0.22, 0.22, 0.97, 1.045, -0.18, 0.18], sdf: dutyBelt, shade: 0.4, paint: plain(0x12110f, 0.1), weigh: byTorso },
    { name: 'kit', roughness: 0.4, cell: 0.0072 * q, bounds: [-0.25, 0.25, 0.9, 1.06, -0.2, 0.2], sdf: kit, shade: 0.5, shadeScale: 0.5, paint: plain(0x151412, 0.1), weigh: () => r.pack([['hips', 1]]) },
    { name: 'buckle', roughness: 0.28, metalness: 0.9, cell: 0.0045, bounds: [-0.035, 0.035, 0.978, 1.034, 0.13, 0.165], sdf: buckle, shade: 0.2, paint: plain(0xc4bfae, 0), weigh: byTorso },
    { name: 'shoes', roughness: 0.34, cell: 0.0088 * q, bounds: [-0.2, 0.2, -0.008, 0.18, -0.12, 0.24], sdf: shoes, shade: 0.5, paint: plain(0x121110, 0.1), weigh: byFoot },
  ]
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
    // Eight points round a domed middle, lying on the front of the crown.
    const star = (x, y, z) => {
      const v = y - HY - 0.106
      const out = z < HZ + 0.05 ? 1 : crown(x, y, z) - 0.002
      const ray = Math.hypot(x, v)
      const points = ray - 0.0145 - 0.0035 * Math.cos(Math.atan2(x, v) * 8)
      return smin(smax(points * 0.8, Math.abs(out) - 0.0035 + ray * 0.08, 0.0012), ellipsoid(0, 0, 0.003, 0.0068, 0.0068, 0.0035)(x, v, out), 0.001)
    }
    const box = [-0.13, 0.13, HY + 0.01, HY + 0.18, HZ - 0.16, HZ + 0.17]
    defs.push(
      { name: 'cap', roughness: 0.85, cell: 0.0078, bounds: box, sdf: crown, shade: 0.5, paint: plain(0x1c2540, 0.04), weigh: onHead },
      { name: 'band', roughness: 0.75, extras: { surface: 'cloth', cloth: [1000, 0, 0.2], weave: 1, check: [HY + 0.062, HZ] }, cell: 0.0046, bounds: box, sdf: band, shade: 0.3, shadeScale: 0.5, paint: () => [1, 1, 1], weigh: onHead },
      { name: 'peak', roughness: 0.16, cell: 0.0034, bury: 0.02, bounds: box, sdf: peak, shade: 0.3, paint: plain(0x0c0c0e, 0), weigh: onHead },
      { name: 'star', roughness: 0.3, metalness: 0.85, cell: 0.0019, bounds: [-0.03, 0.03, HY + 0.08, HY + 0.135, HZ + 0.06, HZ + 0.15], sdf: star, shade: 0.1, paint: plain(0xc9ccd0, 0), weigh: onHead },
    )
  }
  write(name, sk, defs)
}

/** Constable Moretti, Miller's offsider: young, dark, bareheaded. */
const moretti = () =>
  officer('moretti', {
    girth: 0.97, cut: { full: 1.15, curl: 0.45, part: -1, seed: 8 }, hair: [0x14100e, 0x2e2520], brows: 0x1d1512, armSkin: 0xb98662,
    face: {
      width: 0.97, jaw: 0.96, chin: 0.98, cheek: 1.05, eyeOpen: 0.0057, tilt: 0.07, hood: 0.1, bags: 0.05, noseWide: 1.05, noseLong: 0.002, noseOut: 0.002, hump: 0.9, upperLip: 1.1, lowerLip: 1.15, corners: 0.4, skew: 0.4, browHair: 1.15, browLift: 0.001,
      skin: 0xbf8b69, flush: 0xa8624b, shadow: 0x8c5c45, lipColor: 0xa0604f, stubble: 0.42, stubbleColor: 0x4a3b34, iris: 0x4a2f1c,
    },
  })

/** The two on the tape. */
const constableA = () =>
  officer('constable-a', {
    girth: 1.04, coarse: 1.32, cap: true, moustache: true, hair: [0x4d3420, 0x7c5a38], brows: 0x5e4127, armSkin: 0xc99a7e,
    face: {
      width: 1.05, jaw: 1.09, chin: 1.1, full: 0.6, hollow: 0, brow: 1.1, eyeOpen: 0.0048, hood: 0.4, bags: 0.5, noseWide: 1.25, noseLong: -0.001, corners: -0.2, age: 0.5, skew: 0.7, browHair: 1.2,
      skin: 0xcb9a80, flush: 0xb4644f, shadow: 0x976452, lipColor: 0xa5665a, stubble: 0.12, stubbleColor: 0x6d5a4c, iris: 0x54707f,
    },
  })
const constableB = () =>
  officer('constable-b', {
    girth: 0.96, coarse: 1.32, cap: true, hair: [0x231a15, 0x43332a], brows: 0x2c201a, armSkin: 0xc6977b,
    face: {
      width: 0.93, jaw: 0.94, chin: 0.9, long: 0.002, cheek: 1.1, brow: 0.9, eyeOpen: 0.0056, hood: 0.1, bags: 0.1, noseWide: 0.92, noseLong: 0.002, tipUp: 0.001, lowerLip: 1.1, corners: 0.3, earOut: 0.15, skew: 0.35, freckles: 0x9a5f3c,
      skin: 0xcfa288, flush: 0xbb705a, shadow: 0x9c6c58, lipColor: 0xad6c60, stubble: 0.1, stubbleColor: 0x5c4b42, iris: 0x4f5b3c,
    },
  })

// === Rosie ===================================================================

/** Rosie: sixties, heavy, red hair growing out grey, and that cardigan. */
function rosie() {
  const m = {
    hipY: 0.89, waistY: 1.01, chestY: 1.165, neckY: 1.398, shoulderX: 0.188, shoulderY: 1.31, armZ: -0.014,
    upperArm: 0.27, foreArm: 0.235, legX: 0.098, kneeY: 0.455, ankleY: 0.082,
  }
  const sk = skeleton(m)
  const r = rig(m, sk)
  const f = {
    width: 1.05, jaw: 1.06, chin: 0.95, long: -0.004, full: 0.9, hollow: 0, brow: 0.75, eyeOpen: 0.0047, eyeWide: 0.96, tilt: -0.02, hood: 0.85, bags: 1, noseWide: 1.15, noseLong: -0.001, tipUp: 0.002, mouthWide: 0.95, upperLip: 0.55, lowerLip: 0.7, corners: -0.7, age: 0.9, skew: 0.3, browHair: 0.8, browLift: 0.002,
    skin: 0xd0a28c, flush: 0xbe7464, shadow: 0xa27062, lipColor: 0xa9665c, stubble: 0, stubbleColor: 0, iris: 0x71808a,
  }
  const HY = 1.566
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
  const jowl = capsule(0.0, 1.477, 0.06, 0.038, 1.486, 0.045, 0.021, 0.021)
  const underChin = ellipsoid(0, 1.461, 0.045, 0.042, 0.03, 0.042)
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

  const flowing = longHair(h, { seed: 41, edge: 0.08, dip: 0.05, partAt: 0, fall: 0.2, spread: 0.028, wave: 0.42, count: 1700, solid: (x, y, z) => { const p = h.from(x, y, z); return Math.min(cardBase(...p), neck(...p)) } }, (root, id, rand) => {
    // Red out of a bottle, with a couple of months of grey at the roots.
    const red = mixRgb(hex(0x35140b), hex(0x74341d), id)
    const grey = mixRgb(hex(0x6d6157), hex(0xb5aa9c), rand())
    const line = 0.1 + 0.12 * rand()
    return (t) => mixRgb(grey, red, smooth(line, line + 0.16, t))
  })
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
    faceSkin(h, onHead, { sdf: skin, bounds: [-0.125, 0.125, 1.26, 1.73, -0.13, 0.17], weigh: (x, y) => r.pack(r.torso(y > 1.39 ? Math.max(y, m.neckY) : y)) }),
    { name: 'hands', roughness: 0.62, cell: 0.0052, bounds: [-reach, reach, W[1] - 0.19, W[1] + 0.05, -0.08, 0.1], sdf: hands, shadeScale: 0.5, paint: plain(flesh(0xcb9a86), 0.08, 90), weigh: (x, y) => r.pack(r.arm(x, y, 1)) },
    ...headParts(h, onHead, { ...flowing, box: [-0.15, 0.15, -0.17, 0.14, -0.15, 0.115], colours: [0x4a1c0e, 0x9a4420], brow: 0x7d6656, bury: 0.012, under: (x, y, z) => mixRgb(hex(0x4a1c0e), hex(0x857a6d), smooth(-0.005, 0.04, y - HY + Math.max(0, z - HZ) * 0.5)).map((v) => v * (0.8 + 0.3 * noise(x * 300, y * 40, z * 40))) }),
    { name: 'glasses', roughness: 0.25, cell: 0.0028, bounds: [-0.1, 0.1, HY + 0.03, HY + 0.135, HZ - 0.03, HZ + 0.1], sdf: glasses, shade: 0.1, bury: 0.002, paint: plain(0x3a2018, 0.1), weigh: onHead },
    { name: 'tee', roughness: 0.88, cell: 0.0105, bounds: [-0.26, 0.26, 0.83, 1.4, -0.22, 0.26], sdf: tee, paint: plain(0x553f3b, 0.04), weigh: byTorso },
    { name: 'cardigan', roughness: 0.96, cell: 0.0088, bounds: [-reach, reach, 0.6, 1.44, -0.27, 0.27], sdf: cardigan, shade: 0.7, bury: 0.007, paint: cardPaint, weigh: byCardigan },
    { name: 'skirt', roughness: 0.9, cell: 0.0125, bounds: [-0.27, 0.27, 0.33, 0.92, -0.22, 0.22], sdf: skirt, paint: plain(0x17171c, 0.06), weigh: onHips },
    { name: 'legs', roughness: 0.65, cell: 0.0078, bounds: [-0.2, 0.2, 0.01, 0.47, -0.1, 0.12], sdf: legs, shade: 0.6, paint: plain(flesh(0xc9a08d), 0.07, 30), weigh: (x, y, z) => r.pack(r.leg(x, y, z)) },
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
    hipY: 0.985, waistY: 1.09, chestY: 1.27, neckY: 1.53, shoulderX: 0.186 * o.wide, shoulderY: 1.436, armZ: -0.012,
    upperArm: 0.292, foreArm: 0.262, legX: 0.102, kneeY: 0.515, ankleY: 0.092,
  }
  const sk = skeleton(m)
  const r = rig(m, sk)
  const f = o.face
  const HY = 1.7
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
    [1.28, 0.191 * w, 0.141, 0.005 + o.belly * 0.3], [1.37, 0.191 * w, 0.132, 0], [1.43, 0.164 * w, 0.114, -0.012], [1.48, 0.117 * w, 0.092, -0.02], [1.53, 0.062, 0.062, -0.022], [1.56, 0.04, 0.04, -0.024],
  ])
  const chestShape = (x, y, z) => {
    const ax = Math.abs(x)
    let d = smin(torso(x, y, z), ellipsoid(0.088 * w, 1.37, 0.064 + o.chest, 0.092 * w, 0.066, 0.06)(ax, y, z), 0.05)
    d = smin(d, capsule(0.045, 1.508 + o.trap, -0.032, 0.158 * w, 1.444, -0.018, 0.046 + o.trap, 0.053 * k)(ax, y, z), 0.05)
    return d
  }
  const vee = (x, y) => Math.abs(x) * 0.9 + (o.open - y) * 0.42
  const sleeveLen = o.sleeve
  const rolled = sleeveLen > 0.28
  const sleeveUp = capsule(A[0] - 0.014, A[1] - 0.012, A[2], ...E, 0.064 * k, (rolled ? 0.056 : 0.064) * k)
  const sleeveLow = capsule(...E, W[0], W[1], W[2], 0.056 * k, 0.047 * k)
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
    d -= (0.0012 + 0.0028 * side) * noise(ax * 15 + y * 25, y * 9 - ax * 16, z * 13)
    const pit = Math.exp(-(((ax - 0.17 * w) / 0.055) ** 2) - ((y - 1.36) / 0.07) ** 2)
    d -= 0.0022 * pit * Math.sin((ax * 0.8 + y * 0.9) * 150)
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
  const biceps = ellipsoid(A[0] + ARM[0] * 0.19, A[1] + ARM[1] * 0.19, A[2] + 0.006, 0.038 * k, 0.05, 0.04 * k)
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
  const neck = capsule(0, 1.47, -0.03, 0, 1.64, -0.018, 0.061 * nk, 0.0535 * nk)
  const adam = ellipsoid(0, 1.578, 0.034 * nk, 0.009, 0.014, 0.009)
  const jowl = o.jowl > 0 ? capsule(0, 1.612, 0.055, 0.036, 1.622, 0.04, 0.019 * o.jowl, 0.019 * o.jowl) : null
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

  const paintHair = shades(hex(o.hair[0]), hex(o.hair[1]), o.grey ? { grey: hex(o.grey), greyAt: (x, y) => 0.15 + 0.5 * smooth(0.06, 0, y) } : {})
  const cut = shortHair(h, o.cut, paintHair)
  // Tied back: a knot, and the tail hanging from it.
  const tail = (x, y, z) => smin(ellipsoid(0, -0.002, -0.118, 0.017, 0.017, 0.018)(x, y, z), capsule(0, -0.006, -0.128, 0.003, -0.09, -0.15, 0.013, 0.0165)(x, y, z), 0.01)
  const style = !o.ponytail ? cut : {
    mass: (x, y, z) => smin(cut.mass(x, y, z), tail(x, y, z), 0.008),
    comb: (x, y, z) => (z < -0.112 ? [0, -1, -0.12] : cut.comb(x, y, z)),
    grow: (fine, into) => {
      const p = cut.grow(fine, into)
      return locks(h, { surface: tail, seed: 9, count: Math.round(260 * fine), steps: 6, into: p, bounds: [-0.04, 0.04, -0.12, 0.03, -0.185, -0.1], grows: (x, y, z) => (z < -0.113 ? 1 : 0), comb: () => [0, -1, -0.1], hang: (x, y) => smooth(-0.07, -0.1, y), length: () => 0.115, lift: (t) => 0.001 + 0.003 * Math.sin(t * 3), width: 0.008 / Math.sqrt(fine), wild: 0.06, curl: 0.12, paint: paintHair })
    },
  }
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
    faceSkin(h, onHead, { sdf: skin, bounds: [-0.125, 0.125, 1.34, 1.86, -0.14, 0.19], weigh: (x, y) => r.pack(r.torso(y > 1.52 ? Math.max(y, m.neckY) : y)) }),
    ...headParts(h, onHead, { style, box: o.ponytail ? [-0.1, 0.1, -0.13, 0.14, -0.19, 0.115] : [-0.1, 0.1, -0.09, 0.14, -0.14, 0.115], colours: o.hair, gloss: o.cut?.slick ? 0.8 : 1, brow: o.brows, moustache: o.beard ? whiskers(h, o.beard, [o.beardColor, o.beardTip ?? o.beardColor]) : undefined }),
    { name: 'arms', roughness: 0.6, cell: 0.0062, bounds: [-reach, reach, W[1] - 0.21, A[1] - 0.08, -0.1, 0.11], sdf: arms, shadeScale: 0.5, paint: plain(flesh(o.armSkin), 0.07, 70), weigh: (x, y) => r.pack(r.arm(x, y, 1)) },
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
      const knot = smax(ax - mix(0.0135, 0.021, smooth(1.486, 1.524, y)), Math.max(Math.abs(y - 1.506) - 0.02, Math.abs(chestShape(x, Math.min(y, 1.5), z) - 0.0145) - 0.0095), 0.006)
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
  write(name, sk, defs)
}

/** Mark: very big, black shirt, hair tied back, goatee. */
const mark = () =>
  civilian('mark', {
    wide: 1.17, girth: 1.03, belly: 0, chest: 0.014, trap: 0.012, arm: 1.22, neck: 1.15, jowl: 0, sleeve: 0.215, open: 1.415,
    shirt: 0x1c1c1f, buttons: 0x37373b, trousers: 0x1a1b1e, belt: 0x0f0e0d, metal: 0xb9b7b0, shoes: 0x100f0e, armSkin: 0xb27d5c,
    hair: [0x0e0b0a, 0x2a211d], brows: 0x17110e, cut: { slick: true, recede: 0.004, full: 0.72 }, ponytail: true, beard: 'goatee', beardColor: 0x1b1411,
    face: {
      width: 1.04, jaw: 1.15, chin: 1.2, chinOut: 0.003, long: 0.004, hollow: 0.1, brow: 1.35, eyeOpen: 0.0045, eyeWide: 0.97, hood: 0.7, bags: 0.3, noseWide: 1.3, bent: 0.002, hump: 0.4, mouthWide: 1.1, upperLip: 0.8, lowerLip: 1.1, corners: -0.4, frown: 0.9, age: 0.3, skew: 0.66, browHair: 1.25,
      skin: 0xbb8765, flush: 0xa4604a, shadow: 0x835642, lipColor: 0x96594b, stubble: 0.5, stubbleColor: 0x40322b, iris: 0x4b3321,
    },
  })

/** Mr Sterling: fifties, well fed, good shirt, gold watch. */
const sterling = () =>
  civilian('sterling', {
    wide: 1.02, girth: 1.1, belly: 0.024, chest: 0, trap: 0, arm: 1.05, neck: 1.1, jowl: 1, sleeve: 0.372, open: 1.45, pocket: true,
    shirt: 0xabc2e0, buttons: 0xe6e9ee, trousers: 0x2a3142, belt: 0x4a2a18, metal: 0xc7a860, shoes: 0x55301b, armSkin: 0xcb9a80, watch: 0xc9a24c,
    hair: [0x74583c, 0xb0926c], brows: 0x9a7c5c, cut: { recede: 0.017, full: 0.9, part: -1, seed: 12 },
    face: {
      width: 1.07, jaw: 1.07, chin: 1.02, full: 1, hollow: 0, long: 0.001, brow: 0.85, eyeOpen: 0.0047, hood: 0.6, bags: 0.7, noseWide: 1.16, noseLong: 0.002, mouthWide: 1.06, upperLip: 0.6, lowerLip: 0.9, corners: 0.5, ear: 1.06, age: 0.7, skew: 0.38, browHair: 0.85, browLift: 0.002,
      skin: 0xd0a086, flush: 0xbe6f58, shadow: 0xa06f5b, lipColor: 0xab6c5f, stubble: 0.05, stubbleColor: 0x8a7768, iris: 0x6b87a0,
    },
  })

/** The barman: sixties, silver hair and moustache, wine-coloured waistcoat. */
const barman = () =>
  civilian('barman', {
    wide: 0.99, girth: 1.02, belly: 0.01, chest: 0, trap: 0, arm: 1, neck: 1.02, jowl: 0.75, sleeve: 0.34, open: 1.462,
    shirt: 0xe9e7e2, buttons: 0x1c1012, trousers: 0x1c1c20, belt: 0x121110, metal: 0xb9b7b0, shoes: 0x121110, armSkin: 0xc9957b, vest: 0x431c26,
    hair: [0x8b8883, 0xcfccc6], brows: 0x8f8a83, cut: { recede: 0.003, full: 1.35, curl: 0.35, seed: 14 }, beard: 'moustache', beardColor: 0xb0aca4,
    face: {
      width: 0.97, jaw: 0.93, chin: 0.9, long: 0.005, hollow: 0.6, cheek: 1.1, eyeOpen: 0.0051, tilt: -0.03, hood: 0.7, bags: 0.9, noseWide: 1.12, noseLong: 0.005, noseOut: 0.002, hump: 0.5, upperLip: 0.7, lowerLip: 0.85, corners: 0.3, ear: 1.15, age: 1, skew: 0.6, browHair: 1.5,
      skin: 0xd0a088, flush: 0xbf6e59, shadow: 0x9c6a57, lipColor: 0xa9685b, stubble: 0.08, stubbleColor: 0x9a938b, iris: 0x5d7488,
    },
  })

/** Victor Rakov: forty-seven, lean and weathered, cropped hair going grey. */
const rakov = () =>
  civilian('rakov', {
    wide: 0.98, girth: 0.95, belly: -0.004, chest: 0, trap: 0.004, arm: 0.97, neck: 0.96, jowl: 0, sleeve: 0.515, open: 1.43,
    shirt: 0x4a5560, buttons: 0x2a2c2e, trousers: 0x33363a, belt: 0x2a1d14, metal: 0x8f8d86, shoes: 0x2b2019, armSkin: 0xb58468, vest: 0x25282a,
    hair: [0x1c1816, 0x55504b], brows: 0x2f2621, grey: 0x8a8580, cut: { recede: 0.012, full: 0.3, seed: 15 },
    face: {
      width: 0.93, jaw: 0.91, chin: 0.88, chinOut: 0.001, long: 0.005, hollow: 0.9, cheek: 1.15, brow: 1.25, eyeOpen: 0.0045, eyeWide: 0.98, tilt: 0.1, hood: 0.4, bags: 0.6, noseWide: 0.98, noseLong: 0.004, hump: 1, bent: -0.0018, mouthWide: 1.05, upperLip: 0.5, lowerLip: 0.65, corners: -0.4, age: 0.8, frown: 0.8, skew: 0.3,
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
      width: 0.95, jaw: 0.88, chin: 0.82, chinOut: -0.004, long: -0.001, full: 0.5, hollow: 0.1, brow: 0.75, eyeOpen: 0.0057, tilt: 0, hood: 0.1, bags: 0.3, noseWide: 0.92, noseLong: 0.001, tipUp: 0.002, mouthWide: 0.9, upperLip: 0.9, ear: 1.12, earOut: 0.2, age: 0.1, skew: 0.58, browHair: 0.85, browLift: 0.002, freckles: 0xa86f4c,
      skin: 0xd6a88e, flush: 0xc67a66, shadow: 0xa9785f, lipColor: 0xb47567, stubble: 0.06, stubbleColor: 0x8a6f5c, iris: 0x5b6b45,
    },
  })

/** Mr Barrow, the bank manager: sixties, silver hair, charcoal three-piece suit. */
const barrow = () =>
  civilian('barrow', {
    wide: 1.01, girth: 1.06, belly: 0.012, chest: 0, trap: 0, arm: 1.0, neck: 1.02, jowl: 0.85, sleeve: 0.368, open: 1.47, pocket: true,
    shirt: 0xc5d6e8, buttons: 0x2b3440, trousers: 0x33353b, belt: 0x15171a, metal: 0xb9b7b0, shoes: 0x101113, armSkin: 0xd0a088, watch: 0xc9a24c, vest: 0x3b3e44, tie: 0x1f3a2e,
    hair: [0x8a8680, 0xd6d2ca], brows: 0x8f8a83, cut: { recede: 0.015, part: -1, full: 0.8, seed: 17 },
    face: {
      width: 1, jaw: 1, chin: 1.05, long: 0.004, hollow: 0.2, full: 0.6, eyeOpen: 0.0048, hood: 0.5, bags: 0.9, noseWide: 1.08, noseLong: 0.004, tipUp: -0.002, upperLip: 0.55, lowerLip: 0.7, corners: -0.2, ear: 1.08, age: 0.95, skew: 0.42, browHair: 1.1,
      skin: 0xd3a68d, flush: 0xc37660, shadow: 0xa4725d, lipColor: 0xb17466, stubble: 0.04, stubbleColor: 0x9a938b, iris: 0x6a8296,
    },
  })

const cast = { miller, crystal, moretti, 'constable-a': constableA, 'constable-b': constableB, rosie, mark, sterling, barman, rakov, teller, barrow }
const wanted = process.argv.slice(2)
for (const [name, build] of Object.entries(cast)) if (wanted.length === 0 || wanted.includes(name)) build()
