/**
 * Heads.
 *
 * A face is sculpted in head space: x is out to the side, y is up from the
 * middle of the eyes, z is forward. The big forms are blended solids; the lips,
 * lids, folds and lines are pushed in and out of them. Each person passes only
 * what makes them different from an ordinary face.
 */
import { capsule, clamp, column, ellipsoid, hex, mix, mixRgb, noise, smax, smin, smooth } from './sculpt.mjs'

const bump = (v, at, width) => Math.exp(-(((v - at) / width) ** 2))

const ORDINARY = {
  scale: 1,
  /** Skull, jaw corners, chin and cheekbones, side to side. */
  width: 1, jaw: 1, chin: 1, cheek: 1,
  /** How far the chin comes forward, and how much longer the bottom of the face is. Metres. */
  chinOut: 0, long: 0,
  /** 0 to 1: sunken under the cheekbones, or padded. */
  hollow: 0.3, full: 0.2,
  brow: 1,
  eyeOpen: 0.0052, eyeWide: 1, tilt: 0.05, hood: 0.3, eyesClosed: false,
  noseWide: 1, noseLong: 0, noseOut: 0, hump: 0, tipUp: 0, bent: 0,
  mouthWide: 1, upperLip: 1, lowerLip: 1, corners: 0,
  ear: 1, earOut: 0,
  /** 0 to 1. Lines and folds. */
  age: 0, bags: 0.2, frown: 0,
  /** Which way this face is uneven. Nobody's matches. */
  skew: 0.5,
  browHair: 1, browLift: 0,
}

export function head(cx, cy, cz, features) {
  const f = { ...ORDINARY, ...features }
  const s = f.scale
  const at = (fn) => (x, y, z) => fn((x - cx) / s, (y - cy) / s, (z - cz) / s) * s
  const w = f.width
  const j = f.jaw
  const c = f.chin
  const L = f.long
  const eyeX = 0.0322
  const eyeY = -0.001
  const eyeZ = 0.0695
  const eyeR = 0.0127

  // === Bone ===
  const cranium = ellipsoid(0, 0.036, -0.017, 0.0765 * w, 0.085, 0.0955)
  const mask = column([
    [-0.1115 - L, 0.019 * c, 0.029, 0.047 + f.chinOut],
    [-0.103 - L, 0.0315 * c, 0.0375, 0.0415 + f.chinOut],
    [-0.09 - L * 0.9, 0.0425 * mix(c, j, 0.5), 0.047, 0.034 + f.chinOut * 0.6],
    [-0.07 - L * 0.6, 0.0525 * j, 0.054, 0.0275],
    [-0.045 - L * 0.3, 0.0595 * mix(j, w, 0.5), 0.057, 0.025],
    [-0.015, 0.0655 * w, 0.0585, 0.0235],
    [0.012, 0.0665 * w, 0.0605, 0.023],
    [0.038, 0.066 * w, 0.0635, 0.0205],
    [0.062, 0.0615 * w, 0.0595, 0.0165],
    [0.082, 0.05 * w, 0.049, 0.012],
  ], 2.25)
  const jawCorner = ellipsoid(0.0475 * j, -0.063 - L * 0.4, 0.0, 0.0135, 0.02, 0.022)
  const chin = ellipsoid(0.0045, -0.0995 - L, 0.0715 + f.chinOut, 0.0185 * c, 0.0125, 0.0125)
  const cheekBone = capsule(0.042 * w, -0.0175, 0.0635, 0.0605 * w, -0.0075, 0.031, 0.0125 * f.cheek, 0.0095 * f.cheek)
  const arch = capsule(0.0605 * w, -0.0075, 0.031, 0.066 * w, -0.008, -0.004, 0.0085, 0.0075)
  const chewing = ellipsoid(0.0515 * mix(j, w, 0.5), -0.042 - L * 0.2, 0.014, 0.0135, 0.03, 0.021)
  const temple = ellipsoid(0.0835 * w, 0.024, 0.05, 0.0155, 0.028, 0.027)
  const pad = ellipsoid(0.036 * w, -0.046 - L * 0.3, 0.063, 0.021, 0.024, 0.0165)
  const browIn = capsule(0.008, 0.0165, 0.0805, 0.034, 0.0205, 0.0765, 0.0078 * f.brow, 0.0082 * f.brow)
  const browOut = capsule(0.034, 0.0205, 0.0765, 0.0565, 0.0115, 0.057, 0.0082 * f.brow, 0.0066)
  const socket = ellipsoid(0.0315, -0.0005, 0.0945, 0.0205, 0.0135, 0.0165)

  // === Nose ===
  const n = f.noseWide
  const tipY = -0.0335 - f.noseLong + f.tipUp * 0.5
  const tipZ = 0.1015 + f.noseOut
  const bridge = capsule(0, 0.0115, 0.0808, 0, tipY + 0.008, tipZ - 0.0065, 0.0059 * mix(1, n, 0.6), 0.0078 * n)
  const hump = ellipsoid(0, -0.0075, 0.0885 + f.noseOut * 0.5, 0.0062, 0.0105, 0.0052)
  const tip = ellipsoid(0, tipY, tipZ, 0.0096 * n, 0.0083, 0.0092)
  const wing = ellipsoid(0.0122 * n, tipY - 0.0035 - f.tipUp * 0.3, tipZ - 0.0105, 0.0056 * n, 0.0065, 0.0092)
  const columella = capsule(0, tipY - 0.0065, tipZ - 0.0035, 0, tipY - 0.0085 - f.tipUp * 0.4, tipZ - 0.0155, 0.0036, 0.0042)
  const nostril = ellipsoid(0.0068 * n, tipY - 0.0098, tipZ - 0.0068, 0.0033 * n, 0.0042, 0.0056)

  // === Mouth ===
  const muzzle = ellipsoid(0, -0.0665 - L * 0.45, 0.0625, 0.034, 0.0265, 0.0245)
  const mw = 0.0262 * f.mouthWide
  const mouthY = -0.0685 - L * 0.45
  /** Where the lips meet. */
  const seam = (x) => {
    const t = Math.abs(x) / mw
    return mouthY + 0.0009 * Math.cos(Math.min(t, 1) * Math.PI * 1.7) - (0.0012 - f.corners * 0.0035) * t * t
  }
  const upperTall = (x) => {
    const t = Math.min(1, Math.abs(x) / mw)
    const bow = 1 - 0.2 * bump(x, 0, 0.0034) + 0.05 * bump(Math.abs(x), 0.0062, 0.003)
    return 0.0074 * f.upperLip * bow * (1 - t ** 1.7) + 0.0004
  }
  const lowerTall = (x) => 0.0092 * f.lowerLip * (1 - Math.min(1, Math.abs(x) / mw) ** 2.3) + 0.0004

  // === Ear ===
  const ear = (x, y, z) => {
    const k = f.ear
    const ex = x - 0.0745 * w - 0.0015
    const ey = (y + 0.009) / k
    const ez = z + 0.013
    const out = 0.36 + f.earOut
    const co = Math.cos(out)
    const si = Math.sin(out)
    // o is out from the ear, u is towards the back, v is up. It leans back.
    const o = ex * co + ez * si
    const uu = ex * si - ez * co
    const u = uu * 0.97 - ey * 0.2
    const v = ey * 0.97 + uu * 0.2
    // Egg shaped: wide at the top, narrow at the lobe.
    const half = 0.0172 - 0.0052 * smooth(0.008, -0.03, v)
    const rr = Math.hypot(u / half, v / 0.0305)
    const edge = (rr - 1) * half
    const cup = 0.0045 * rr * rr
    const plate = smax(Math.abs(o - 0.003 - cup) - 0.0019, edge, 0.0035)
    // Rim, rolled over, all the way but the front; the inner fold; the bowl.
    const round = Math.max(smooth(-0.95, -0.4, u / half), smooth(-0.1, 0.5, v / 0.03))
    const rim = Math.hypot(edge + 0.0022, o - 0.0078) - 0.0029 * mix(0.45, 1, round) * mix(0.6, 1, smooth(-0.026, -0.012, v))
    const inner = Math.hypot((Math.hypot((u + 0.001) / 0.0108, (v - 0.0005) / 0.0185) - 1) * 0.0108, o - 0.006) - 0.0026 * smooth(-0.3, 0.4, u / half)
    const lobe = ellipsoid(0.0035, -0.0255, 0, 0.0036, 0.0078, 0.0075)(o, v, -u)
    const flap = ellipsoid(0.0045, -0.001, 0.0118, 0.0034, 0.0058, 0.0038)(o, v, -u)
    let d = smin(plate, rim, 0.003)
    d = smin(d, inner, 0.003)
    d = smin(d, lobe, 0.006)
    d = smax(d, -ellipsoid(0.0106, -0.002, 0.002, 0.006, 0.0115, 0.0085)(o, v, -u), 0.0035)
    return smin(d, flap, 0.003) * k
  }

  const base = (px, y, z) => {
    const x = Math.abs(px)
    let d = smin(cranium(x, y, z), mask(x, y, z), 0.04)
    d = smin(d, jawCorner(x, y, z), 0.032)
    d = smin(d, chewing(x, y, z), 0.03)
    d = smin(d, cheekBone(x, y, z), 0.024)
    d = smin(d, arch(x, y, z), 0.026)
    d = smax(d, -temple(x, y, z), 0.032)
    d = smin(d, pad(x, y, z) + (1 - f.full) * 0.007, 0.03)
    // A gentle dip under the cheekbone, deeper in a thin face.
    return d + 0.0052 * f.hollow * bump(y, -0.046 - L * 0.2, 0.02) * bump(z, 0.046, 0.023) * smooth(0.03, 0.05, x)
  }

  const across = (x) => (x - eyeX) / (0.0149 * f.eyeWide)
  const lidUp = (x) => {
    const t = clamp(across(x), -1, 1)
    return eyeY + f.tilt * (x - eyeX) + f.eyeOpen * 0.7 * (1 - Math.abs(t + 0.08) ** 2.3 * 0.96)
  }
  const lidLow = (x) => {
    const t = clamp(across(x), -1, 1)
    return eyeY + f.tilt * (x - eyeX) - f.eyeOpen * 0.86 * (1 - Math.abs(t - 0.1) ** 2.1 * 0.97)
  }

  /** Every mouth and forehead is a little off. */
  const uneven = (x, y) => y + (f.skew - 0.5) * (0.05 * x * smooth(-0.035, -0.06, y) + 0.06 * x * smooth(0.008, 0.016, y))

  const skin = (px, y0, z) => {
    const x = Math.abs(px)
    const y = uneven(px, y0)
    let d = base(px, y0, z)
    if (z < 0.02) return x > 0.06 ? smin(d, ear(x, y0, z), 0.006) : d
    const front = smooth(0.025, 0.055, z)
    d = smin(d, muzzle(x, y, z), 0.028)
    d = smin(d, chin(x, y, z), 0.018)
    d = smin(d, smin(browIn(x, y, z), browOut(x, y, z), 0.012), 0.017)
    d = smax(d, -socket(x, y, z), 0.013)

    // Lids: a shell over the eye, slit open.
    if (y > -0.03 && y < 0.03) {
      let l = Math.hypot(x - eyeX, y - eyeY, z - eyeZ) - eyeR - 0.0021
      const up = lidUp(x)
      const low = lidLow(x)
      if (!f.eyesClosed && Math.abs(across(x)) < 1.05) l = smax(l, Math.min(up - y, y - low), 0.0016)
      d = smin(d, l, 0.0055)
      const over = clamp(1 - Math.abs(across(x)) ** 4, 0, 1)
      // The crease above the lid, and skin that hangs over it with age.
      const fold = f.eyesClosed ? eyeY + 0.0035 : up + 0.0036 - f.hood * 0.0016
      d += front * over * ((f.eyesClosed ? 0.0005 : 0.0016) * bump(y, fold, 0.0011) - (0.0006 + 0.0024 * f.hood) * bump(y, fold + 0.0034, 0.0028))
      // Under the eye: a bag, and the groove below it.
      const under = low - 0.0062 - 0.0035 * over
      d += front * (f.eyesClosed ? 0 : 0.35 + 0.65 * f.bags) * smooth(0.012, 0.02, x) * (1 - smooth(0.043, 0.052, x)) * (0.0015 * bump(y, under, 0.0018) - 0.0014 * f.bags * bump(y, under + 0.0045, 0.0026))
      // The pink corner by the nose.
      d -= 0.0012 * Math.exp(-(((x - eyeX + 0.0152 * f.eyeWide) / 0.0021) ** 2) - ((y - eyeY + 0.001) / 0.0019) ** 2) * front
    }

    const nx = px - f.bent * bump(y, -0.014, 0.012)
    d = smin(d, bridge(nx, y, z), 0.0145)
    if (f.hump > 0) d = smin(d, hump(nx, y, z) + (1 - f.hump) * 0.003, 0.008)
    d = smin(d, tip(nx, y, z), 0.013)
    d = smin(d, wing(Math.abs(nx), y, z), 0.0095)
    d = smin(d, columella(nx, y, z), 0.004)
    d = smax(d, -nostril(Math.abs(nx), y, z), 0.0022)
    // The crease round the wing of the nose.
    d += 0.0007 * front * bump(Math.hypot((x - 0.0125 * n) / 0.0072 / n, (y - tipY + 0.0035) / 0.0085), 1, 0.17) * smooth(0.011, 0.015, x) * smooth(tipY + 0.012, tipY + 0.002, y)

    // Lips.
    const line = seam(px)
    const t = x / mw
    if (y < mouthY + 0.03 && y > mouthY - 0.03) {
      const u = (y - line) / upperTall(px)
      const v = (line - y) / lowerTall(px)
      const inside = 1 - smooth(0.86, 1.12, t)
      if (u > 0 && u < 1.5) d -= front * inside * 0.0027 * Math.sqrt(f.upperLip) * Math.max(0, 1 - ((u - 0.35) / 0.95) ** 2) ** 0.8
      if (v > 0 && v < 1.6) d -= front * inside * 0.0033 * Math.sqrt(f.lowerLip) * Math.max(0, 1 - ((v - 0.45) / 0.95) ** 2) ** 0.8
      d += front * 0.0034 * bump(y, line, 0.00115) * (1 - smooth(0.85, 1.12, t))
      // Tucked in at the corners.
      d += front * 0.0016 * Math.exp(-(((x - mw * 1.03) / 0.0028) ** 2) - ((y - line) / 0.0032) ** 2)
      // The groove under the nose, and the dip above the chin.
      d += front * 0.0011 * bump(x, 0, 0.0026) * smooth(line + 0.0065, line + 0.01, y) * smooth(tipY - 0.008, tipY - 0.012, y)
      d += front * 0.0024 * bump(y, line - 0.0165 - L * 0.1, 0.0046) * (1 - smooth(0.012, 0.026, x))
    }

    // From the nose to the corners of the mouth: a line, with the cheek over it.
    const a = f.age
    {
      const t2 = clamp((tipY + 0.002 - y) / (tipY + 0.002 - mouthY + 0.008), 0, 1.15)
      const path = 0.0195 * mix(1, n, 0.5) + 0.0165 * t2 ** 0.8
      const live = smooth(-0.02, 0.12, t2) * (1 - smooth(0.85, 1.12, t2)) * front
      d += live * (0.0003 + 0.0011 * a) * bump(x, path, 0.0026) - live * (0.0004 + 0.0014 * a) * bump(x, path + 0.0078, 0.0062)
      // And on down to the jaw.
      const t3 = clamp((mouthY - 0.005 - y) / 0.024, 0, 1)
      d += a * a * front * 0.0013 * bump(x, mw + 0.003 + 0.003 * t3, 0.0018) * smooth(0, 0.2, t3) * (1 - smooth(0.6, 1, t3))
    }
    if (a > 0.3) {
      const old = (a - 0.3) / 0.7
      // Forehead lines: three, wavering, none of them unbroken.
      if (y > 0.028 && y < 0.07) {
        for (let i = 0; i < 3; i += 1) {
          const yy = 0.0375 + i * 0.0095 + 0.0022 * Math.cos(px * 62 + i) + 0.0012 * noise(px * 90, i * 7, f.skew * 9)
          d += old * front * 0.0005 * (bump(y, yy, 0.0016) - 0.6 * bump(y, yy + 0.0042, 0.003)) * (1 - smooth(0.02 - i * 0.003, 0.045, x)) * (0.7 + 0.3 * Math.sin(px * 70 + i * 2.1 + f.skew * 9))
        }
      }
      // Crow's feet.
      if (x > 0.045 && x < 0.064 && y > -0.018 && y < 0.016) {
        const ang = Math.atan2(y - eyeY, x - 0.041)
        d += old * 0.0004 * Math.max(0, Math.cos(ang * 9 + 0.6)) ** 4 * smooth(0.045, 0.049, x) * (1 - smooth(0.056, 0.063, x))
      }
    }
    if (f.frown > 0) d += f.frown * front * 0.0014 * bump(x, 0.0068 + 0.08 * (y - 0.012), 0.0013) * smooth(0.004, 0.011, y) * (1 - smooth(0.022, 0.032, y))
    return x > 0.06 ? smin(d, ear(x, y0, z), 0.006) : d
  }

  /** Where the lips are, for the paint: 0 off them, 1 on them. And the line between. */
  const lips = (px, y0) => {
    const y = uneven(px, y0)
    const line = seam(px)
    const t = Math.abs(px) / mw
    const k = y > line ? (y - line) / upperTall(px) : (line - y) / lowerTall(px)
    return { on: (1 - smooth(0.72, 1.16, k)) * (1 - smooth(0.82, 1.03, t)), parting: bump(y, line, 0.0011) * (1 - smooth(0.7, 1.0, t)), k }
  }
  /** How much a point goes with the upper lid when it shuts. */
  const lid = (px, y, z) => {
    if (f.eyesClosed || z < 0.05) return 0
    const x = Math.abs(px)
    const up = lidUp(x)
    return smooth(up - 0.0034, up - 0.002, y) * (1 - smooth(up + 0.0005, up + 0.0125, y)) * (1 - smooth(0.92, 1.15, Math.abs(across(x))))
  }
  return { f, at, to: (x, y, z) => [(x - cx) / s, (y - cy) / s, (z - cz) / s], from: (x, y, z) => [x * s + cx, y * s + cy, z * s + cz], scale: s, base, raw: skin, skin: at(skin), lips, lid, lidUp, lidLow, across, uneven, eyeX, eyeY, eyeZ, eyeR, mw, mouthY, tipY }
}

/** Triangles go where people look: eyes, nose and mouth, then the ears. */
export function faceCells(h, fine = 1) {
  const s = h.scale * fine
  const [, cy, cz] = h.from(0, 0, 0)
  const near = (v, a, b, soft) => 1 - Math.min(1, Math.max(0, Math.max(a - v, v - b)) / soft)
  return {
    x: (x) => s * mix(0.0042, 0.0021, Math.max(near(Math.abs(x) / h.scale, 0, 0.047, 0.012), 0.75 * near(Math.abs(x) / h.scale, 0.072, 0.092, 0.006))),
    y: (y) => s * mix(0.0056, 0.0018, near((y - cy) / h.scale, -0.082 - (h.f.long ?? 0) * 0.5, 0.012, 0.022)),
    z: (z) => s * mix(0.006, 0.0025, Math.max(near((z - cz) / h.scale, 0.062, 0.12, 0.02), 0.9 * near((z - cz) / h.scale, -0.034, 0.004, 0.016))),
  }
}

/** Skin, a little less orange than it is easy to pick. */
export function flesh(value) {
  const c = hex(value)
  const grey = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
  return [mix(c[0], grey, 0.12), mix(c[1], grey, 0.1) * 0.985, mix(c[2], grey, 0.16) * 1.04]
}

/** Colour of the face at a point in head space. */
export function facePaint(h, x, y, z) {
  const { f } = h
  const ax = Math.abs(x)
  const flush = hex(f.flush)
  const front = z > 0 ? 1 : 0
  let c = flesh(f.skin)
  // Blood close to the surface: cheeks, nose, ears, chin. Bone close to it: paler.
  const blotch = 0.75 + 0.5 * noise(x * 70 + 5, y * 70, z * 70)
  c = mixRgb(c, flush, 0.36 * blotch * Math.exp(-(((ax - 0.044) / 0.019) ** 2) - ((y + 0.03) / 0.017) ** 2) * front)
  c = mixRgb(c, flush, 0.42 * blotch * Math.exp(-((ax / 0.0155) ** 2) - ((y - h.tipY + 0.003) / 0.0125) ** 2) * smooth(0.082, 0.1, z))
  c = mixRgb(c, flush, 0.18 * Math.exp(-((ax / 0.016) ** 2) - ((y + 0.1 + (f.long ?? 0)) / 0.012) ** 2) * front)
  c = mixRgb(c, flush, 0.5 * smooth(0.073, 0.084, ax) * (1 - smooth(0.0, 0.03, z)))
  c = mixRgb(c, hex(0xe8cfae), 0.12 * smooth(0.025, 0.05, y) * front)
  c = mixRgb(c, hex(f.shadow), 0.42 * Math.exp(-(((ax - 0.0315) / 0.016) ** 2) - ((y + 0.0035) / 0.0115) ** 2) * (z > 0.045 ? 1 : 0))
  // Thin blue skin under the eyes.
  c = mixRgb(c, hex(0x7d6470), (0.1 + 0.22 * f.bags) * Math.exp(-(((ax - 0.029) / 0.012) ** 2) - ((y + 0.0125) / 0.0045) ** 2) * (z > 0.045 ? 1 : 0))
  if (f.stubble > 0) c = mixRgb(c, hex(f.stubbleColor), f.stubble * 0.62 * beard(h, x, y, z) * (0.9 + 0.2 * noise(x * 260, y * 260, z * 260)))
  // Age spots, moles and sun.
  if (f.age > 0.4 || f.freckles) {
    const spot = noise(x * 155 + 40, y * 155, z * 155) + 0.35 * noise(x * 400, y * 400, z * 400)
    c = mixRgb(c, hex(f.freckles ?? f.shadow), (f.freckles ? 0.4 : 0.3 * f.age) * smooth(0.45, 0.8, spot) * smooth(-0.07, -0.03, y))
  }
  const m = 1 + 0.035 * noise(x * 120, y * 120, z * 120) + 0.045 * noise(x * 38, y * 38, z * 38)
  c = [c[0] * m, c[1] * m * (1 - 0.02 * noise(x * 60, y * 60 + 9, z * 60)), c[2] * m]
  if (z > 0.05) {
    const { on, parting, k } = h.lips(x, y)
    c = mixRgb(c, hex(f.lipColor), (f.lipstick ?? 0.62) * on)
    c = c.map((v) => v * (1 + 0.12 * on * (y < h.mouthY ? smooth(0.1, 0.5, k) - 0.4 : -0.6)))
    c = mixRgb(c, hex(0x2c1210), 0.9 * parting)
    // Wet rims to the lids, and the dark root of the lashes.
    if (!f.eyesClosed) {
      const t = Math.abs(h.across(ax))
      if (t < 1.25) {
        const up = h.lidUp(ax)
        const low = h.lidLow(ax)
        const rim = (1 - smooth(1, 1.2, t))
        c = mixRgb(c, hex(0x9d5a50), 0.55 * rim * Math.exp(-(((y - low + 0.0004) / 0.0011) ** 2)))
        c = mixRgb(c, hex(f.lash ?? 0x2a1a14), 0.6 * rim * Math.exp(-(((y - up + 0.0002) / 0.0009) ** 2)))
        c = mixRgb(c, hex(0x96483f), 0.7 * Math.exp(-(((ax - h.eyeX + 0.0158) / 0.0018) ** 2) - ((y - h.eyeY + 0.001) / 0.0018) ** 2))
      }
    }
    if (y < h.tipY - 0.003 && y > h.tipY - 0.016) c = mixRgb(c, hex(0x3a1712), 0.75 * Math.exp(-(((ax - 0.0068 * f.noseWide) / 0.0034) ** 2) - ((y - h.tipY + 0.009) / 0.0032) ** 2) * smooth(0.082, 0.09, z))
  }
  return c
}

/** Where a beard grows. */
export function beard(h, x, y, z) {
  const ax = Math.abs(x)
  const L = h.f.long
  const jawline = smooth(-0.02, -0.05 - 0.1 * Math.max(0, 0.05 - z), y)
  const cheek = smooth(-0.036 - 0.35 * Math.max(0, 0.066 - ax) - L * 0.3, -0.05 - 0.35 * Math.max(0, 0.066 - ax) - L * 0.3, y)
  const tash = smooth(h.tipY - 0.009, h.tipY - 0.014, y) * (1 - smooth(0.024, 0.032, ax))
  const lip = h.lips(x, y).on
  const bare = Math.exp(-((ax / 0.01) ** 2) - ((y - h.mouthY + 0.0155) / 0.004) ** 2) * 0.35
  return clamp(Math.max(cheek * jawline, tash) * smooth(-0.022, 0.006, z) * (1 - lip) - bare, 0, 1)
}

/** What the skin shader needs to know: oil, stubble, lid, and thinness that glows. */
export function faceMask(h, x, y, z) {
  const ax = Math.abs(x)
  const lips = z > 0.05 ? h.lips(x, y).on : 0
  const oil = clamp(0.35 * Math.exp(-((ax / 0.02) ** 2)) * smooth(0.02, 0.05, z) + 0.45 * Math.exp(-((ax / 0.012) ** 2) - ((y - h.tipY) / 0.016) ** 2) + 0.55 * lips + 0.8 * Math.exp(-(((ax - h.eyeX) / 0.016) ** 2) - ((y - h.lidLow(ax)) / 0.0013) ** 2) * (z > 0.05 ? 1 : 0), 0, 1)
  const thin = Math.max(smooth(0.074, 0.084, ax) * (1 - smooth(0.0, 0.03, z)), 0.5 * Math.exp(-(((ax - 0.0122) / 0.006) ** 2) - ((y - h.tipY + 0.004) / 0.007) ** 2) * smooth(0.085, 0.095, z))
  return [oil, h.f.stubble > 0 ? h.f.stubble * beard(h, x, y, z) : 0, h.lid(x, y, z), thin]
}

/** Two eyeballs. The iris is painted by the game, so it can look about. */
export function eyeballs(h) {
  const part = { pos: [], nrm: [], idx: [] }
  const rings = 14
  const turns = 28
  for (const side of [1, -1]) {
    const start = part.pos.length / 3
    for (let i = 0; i <= rings; i += 1) {
      const a = (i / rings) * 1.35
      for (let k = 0; k < turns; k += 1) {
        const b = (k / turns) * Math.PI * 2
        const n = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)]
        // The clear front of the eye stands out a little.
        const r = h.eyeR + 0.00055 * Math.exp(-((a / 0.4) ** 4))
        part.pos.push(...h.from(side * h.eyeX + n[0] * r, h.eyeY + n[1] * r, h.eyeZ + n[2] * r))
        part.nrm.push(...n)
      }
    }
    for (let i = 0; i < rings; i += 1)
      for (let k = 0; k < turns; k += 1) {
        const a = start + i * turns + k
        const b = start + i * turns + ((k + 1) % turns)
        part.idx.push(a, a + turns, b + turns, a, b + turns, b)
      }
  }
  return part
}
