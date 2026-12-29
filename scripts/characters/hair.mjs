/**
 * Hair, a lock at a time.
 *
 * Each lock is a narrow ribbon that grows out of the skin and is combed along
 * it. The game splits every ribbon into finer strands and lights them along
 * their length, so what is stored here is only where the hair goes.
 */
import { clamp, mesh, mix, mixRgb, random, smooth } from './sculpt.mjs'

const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const slope = (f, x, y, z, e = 0.0012) => unit([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)])

export const emptyPart = () => ({ pos: [], nrm: [], idx: [], col: [], mask: [], flow: [] })

/** Points spread evenly over a surface, inside a box. */
function scatter(surface, bounds, count, grows, rand) {
  const g = mesh(surface, bounds, 0.006)
  const areas = []
  let total = 0
  const p = (i) => g.pos.slice(i * 3, i * 3 + 3)
  for (let t = 0; t < g.idx.length; t += 3) {
    const [a, b, c] = [p(g.idx[t]), p(g.idx[t + 1]), p(g.idx[t + 2])]
    const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]
    const n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])
    total += (Math.hypot(...n) / 2) * clamp(grows(...m), 0, 1)
    areas.push(total)
  }
  const out = []
  let t = 0
  // Evenly stepped through the area, so there are no bald patches.
  for (let i = 0; i < count; i += 1) {
    const want = ((i + rand()) / count) * total
    while (t < areas.length - 1 && areas[t] < want) t += 1
    let u = rand()
    let v = rand()
    if (u + v > 1) [u, v] = [1 - u, 1 - v]
    const [a, b, c] = [p(g.idx[t * 3]), p(g.idx[t * 3 + 1]), p(g.idx[t * 3 + 2])]
    out.push([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v))
  }
  return out
}

/**
 * Grow locks over a surface, in head space.
 *
 *   surface   what the hair grows from and lies on
 *   grows     0 to 1, how thick it grows at a point
 *   comb      which way it is combed at a point, [x, y, z]
 *   length    metres at a point
 *   lift      how far a lock stands off the surface, for t from root to tip
 *   hang      0 to 1, how much of it falls free under its own weight
 *   solid     something else it must not go through, such as shoulders
 */
export function locks(h, o) {
  const rand = random(o.seed ?? 7)
  const part = o.into ?? emptyPart()
  const steps = o.steps ?? 5
  const roots = scatter(o.surface, o.bounds, o.count, o.grows, rand)
  for (const root of roots) {
    const id = rand()
    const wild = o.wild ?? 0.18
    const reach = o.length(...root) * mix(1 - (o.uneven ?? 0.25), 1, rand())
    if (reach < 0.001) continue
    const stand = mix(0.55, 1.25, rand())
    const wave = rand() * 6.3
    const jitter = [rand() - 0.5, rand() - 0.5, rand() - 0.5]
    let p = [...root]
    const spine = []
    let drift = 0
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps
      let n = slope(o.surface, ...p)
      const want = o.comb(...p, t, root)
      let d = [want[0] + jitter[0] * wild * 2, want[1] + jitter[1] * wild * 2, want[2] + jitter[2] * wild * 2]
      const curl = o.curl ?? 0
      if (curl > 0) {
        const side = cross(n, unit(d))
        const k = curl * Math.sin(wave + t * (o.turns ?? 1.5) * 6.28)
        d = [d[0] + side[0] * k, d[1] + side[1] * k, d[2] + side[2] * k]
      }
      const free = o.hang ? o.hang(...p, t) : 0
      const into = dot(d, n)
      const keep = mix(1, 0, free)
      d = unit([d[0] - n[0] * into * keep, d[1] - n[1] * into * keep, d[2] - n[2] * into * keep])
      if (i === 0) spine.push({ p: [...p], n, d })
      if (i === steps) break
      p = [p[0] + d[0] * (reach / steps), p[1] + d[1] * (reach / steps), p[2] + d[2] * (reach / steps)]
      // Lie at the right height over the skin; never go into it.
      const height = o.lift((i + 1) / steps, root) * stand
      const off = o.surface(...p)
      n = slope(o.surface, ...p)
      const fix = mix(height - off, Math.max(0, height - off), free)
      p = [p[0] + n[0] * fix, p[1] + n[1] * fix, p[2] + n[2] * fix]
      if (o.solid) {
        const inside = 0.004 + drift - o.solid(...p)
        if (inside > 0) {
          const m = slope(o.solid, ...p)
          p = [p[0] + m[0] * inside, p[1] + m[1] * inside, p[2] + m[2] * inside]
          n = m
        }
        drift += 0.0005 * rand()
      }
      spine.push({ p: [...p], n, d })
    }
    for (let i = 1; i < spine.length; i += 1) {
      const a = spine[i - 1].p
      const b = spine[Math.min(i + 1, spine.length - 1)].p
      spine[i].d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
    }
    const first = part.pos.length / 3
    const wide = o.width * mix(0.7, 1.3, rand())
    const tilt = (rand() - 0.5) * (o.twist ?? 0.7)
    const shade = o.paint(root, id, rand)
    spine.forEach(({ p: q, n, d }, i) => {
      const t = i / steps
      const side = unit(cross(n, d))
      const turned = unit([side[0] + n[0] * tilt, side[1] + n[1] * tilt, side[2] + n[2] * tilt])
      const half = (wide / 2) * (o.taper ? o.taper(t) : mix(0.5, 1, smooth(0, 0.3, t)) * (1 - 0.7 * t ** 2.2))
      // Darker down at the roots, where the light doesn't get.
      const light = mix(o.rootShade ?? 0.55, 1.08, smooth(0, 0.6, t)) * mix(0.9, 1.1, stand - 0.4)
      const c = shade(t).map((v) => v * light)
      for (const s of [-1, 1]) {
        const at = [q[0] + turned[0] * half * s, q[1] + turned[1] * half * s, q[2] + turned[2] * half * s]
        part.pos.push(...h.from(...at))
        part.nrm.push(...n)
        part.col.push(...c, 1)
        part.mask.push(s < 0 ? 0 : 1, t, id, 1)
        part.flow.push(...d, 0)
      }
      if (i > 0) {
        const a = first + (i - 1) * 2
        part.idx.push(a, a + 1, a + 3, a, a + 3, a + 2)
      }
    })
  }
  return part
}

/** Colour for a lock: somewhere between two shades, with the odd grey one. */
export function shades(from, to, { grey = null, greyAt = () => 0, tip = 1.12 } = {}) {
  return (root, id, rand) => {
    const own = grey === null ? mixRgb(from, to, id) : mixRgb(mixRgb(from, to, id), grey, clamp(greyAt(...root) * mix(0.25, 1.5, rand() ** 1.5), 0, 0.92))
    const k = mix(0.85, 1.12, rand())
    return (t) => own.map((v) => v * k * mix(1, tip, t))
  }
}
