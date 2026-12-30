/**
 * Small sculpting kit used by build.mjs.
 *
 * A body part is a signed distance function: negative inside, positive
 * outside. Shapes are blended with smooth unions, turned into triangles with
 * surface nets, then every vertex is pulled exactly onto the surface so curves
 * stay clean at a modest triangle count.
 */

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
/** Smooth union, subtraction and intersection. k is the blend width in metres. */
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
export const smax = (a, b, k) => -smin(-a, -b, k)

/** Tapered capsule from a to b. */
export function capsule(ax, ay, az, bx, by, bz, ra, rb = ra) {
  const dx = bx - ax
  const dy = by - ay
  const dz = bz - az
  const len2 = dx * dx + dy * dy + dz * dz
  return (x, y, z) => {
    const px = x - ax
    const py = y - ay
    const pz = z - az
    const t = clamp((px * dx + py * dy + pz * dz) / len2, 0, 1)
    return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - mix(ra, rb, t)
  }
}

export function ellipsoid(cx, cy, cz, rx, ry, rz) {
  return (x, y, z) => {
    const px = x - cx
    const py = y - cy
    const pz = z - cz
    const k0 = Math.hypot(px / rx, py / ry, pz / rz)
    const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz))
    return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1
  }
}

export function roundBox(cx, cy, cz, hx, hy, hz, r) {
  return (x, y, z) => {
    const qx = Math.abs(x - cx) - hx + r
    const qy = Math.abs(y - cy) - hy + r
    const qz = Math.abs(z - cz) - hz + r
    return (
      Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) +
      Math.min(Math.max(qx, qy, qz), 0) -
      r
    )
  }
}

/** Smooth interpolation through a table of [key, ...values] rows. */
export function table(rows) {
  const n = rows[0].length - 1
  return (key) => {
    if (key <= rows[0][0]) return rows[0].slice(1)
    const last = rows[rows.length - 1]
    if (key >= last[0]) return last.slice(1)
    let i = 0
    while (key > rows[i + 1][0]) i += 1
    const a = rows[Math.max(0, i - 1)]
    const b = rows[i]
    const c = rows[i + 1]
    const d = rows[Math.min(rows.length - 1, i + 2)]
    const t = (key - b[0]) / (c[0] - b[0])
    const out = []
    for (let v = 1; v <= n; v += 1) {
      const span = c[0] - b[0]
      const mb = c[0] === a[0] ? 0 : ((c[v] - a[v]) / (c[0] - a[0])) * span
      const mc = d[0] === b[0] ? 0 : ((d[v] - b[v]) / (d[0] - b[0])) * span
      const t2 = t * t
      const t3 = t2 * t
      out.push(
        (2 * t3 - 3 * t2 + 1) * b[v] + (t3 - 2 * t2 + t) * mb + (-2 * t3 + 3 * t2) * c[v] + (t3 - t2) * mc,
      )
    }
    return out
  }
}

/** Vertical body section: rows of [y, halfWidth, halfDepth, centreZ]. */
export function column(rows, power = 2.3) {
  const at = table(rows)
  const y0 = rows[0][0]
  const y1 = rows[rows.length - 1][0]
  return (x, y, z) => {
    const cy = clamp(y, y0, y1)
    const [w, d, cz] = at(cy)
    const k = (Math.abs(x / w) ** power + Math.abs((z - cz) / d) ** power) ** (1 / power)
    // Scale by the local radius in this direction, so width and depth both
    // give a distance close to metres.
    const r = Math.hypot(x, z - cz)
    const radial = k < 1e-6 ? -Math.min(w, d) : r - r / k
    const over = Math.abs(y - cy)
    return over === 0 ? radial : radial > 0 ? Math.hypot(radial, over) : Math.max(radial, over)
  }
}

const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
/** Value noise in -1..1. */
export function noise(x, y, z) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = x - ix
  const fy = y - iy
  const fz = z - iz
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const w = fz * fz * (3 - 2 * fz)
  const c = (a, b, d) => hash(ix + a, iy + b, iz + d)
  return (
    mix(
      mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v),
      mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v),
      w,
    ) *
      2 -
    1
  )
}

function gradient(f, x, y, z, e) {
  return [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]
}

/** Grid lines from a to b. `step` is a size, or a function giving the size at a point. */
function lines(a, b, step) {
  const at = typeof step === 'function' ? step : () => step
  const out = [a]
  while (out[out.length - 1] < b) out.push(out[out.length - 1] + at(out[out.length - 1]))
  return out
}

/**
 * Surface nets. bounds = [x0, x1, y0, y1, z0, z1]. `cell` is one size for all,
 * or { x, y, z } with a function for each axis, to spend triangles on eyes and
 * mouths and not on the back of the skull.
 */
export function mesh(f, bounds, cell) {
  const graded = typeof cell !== 'number'
  const xs = lines(bounds[0], bounds[1], graded ? cell.x : cell)
  const ys = lines(bounds[2], bounds[3], graded ? cell.y : cell)
  const zs = lines(bounds[4], bounds[5], graded ? cell.z : cell)
  const nx = xs.length
  const ny = ys.length
  const nz = zs.length
  const grid = new Float32Array(nx * ny * nz)
  const at = (i, j, k) => i + nx * (j + ny * k)
  for (let k = 0; k < nz; k += 1)
    for (let j = 0; j < ny; j += 1)
      for (let i = 0; i < nx; i += 1) grid[at(i, j, k)] = f(xs[i], ys[j], zs[k])

  const id = new Int32Array(nx * ny * nz).fill(-1)
  const pos = []
  const size = []
  for (let k = 0; k < nz - 1; k += 1)
    for (let j = 0; j < ny - 1; j += 1)
      for (let i = 0; i < nx - 1; i += 1) {
        let sx = 0
        let sy = 0
        let sz = 0
        let n = 0
        const cross = (a, b, pa, pb) => {
          if (a < 0 === b < 0) return
          const t = a / (a - b)
          sx += mix(pa[0], pb[0], t)
          sy += mix(pa[1], pb[1], t)
          sz += mix(pa[2], pb[2], t)
          n += 1
        }
        const g = (a, b, c) => grid[at(i + a, j + b, k + c)]
        for (let a = 0; a < 2; a += 1)
          for (let b = 0; b < 2; b += 1) {
            cross(g(0, a, b), g(1, a, b), [0, a, b], [1, a, b])
            cross(g(a, 0, b), g(a, 1, b), [a, 0, b], [a, 1, b])
            cross(g(a, b, 0), g(a, b, 1), [a, b, 0], [a, b, 1])
          }
        if (n === 0) continue
        id[at(i, j, k)] = pos.length / 3
        const d = [xs[i + 1] - xs[i], ys[j + 1] - ys[j], zs[k + 1] - zs[k]]
        size.push(Math.min(...d))
        pos.push(xs[i] + (sx / n) * d[0], ys[j] + (sy / n) * d[1], zs[k] + (sz / n) * d[2])
      }

  // Pull each vertex onto the true surface, then read its normal there.
  const nrm = []
  for (let v = 0; v < pos.length; v += 3) {
    const cell = size[v / 3]
    const e = cell * 0.25
    const o = [pos[v], pos[v + 1], pos[v + 2]]
    for (let s = 0; s < 3; s += 1) {
      const d = f(pos[v], pos[v + 1], pos[v + 2])
      const g = gradient(f, pos[v], pos[v + 1], pos[v + 2], e)
      const l2 = (g[0] ** 2 + g[1] ** 2 + g[2] ** 2) / (4 * e * e)
      if (l2 < 0.04) break
      for (let a = 0; a < 3; a += 1) {
        const next = pos[v + a] - ((d * g[a]) / (2 * e) / l2) * 0.8
        pos[v + a] = clamp(next, o[a] - cell * 0.6, o[a] + cell * 0.6)
      }
    }
    const g = gradient(f, pos[v], pos[v + 1], pos[v + 2], cell * 0.5)
    const l = Math.hypot(g[0], g[1], g[2]) || 1
    nrm.push(g[0] / l, g[1] / l, g[2] / l)
  }

  const idx = []
  const dist = (a, b) =>
    Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2])
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    const q = flip ? [a, d, c, b] : [a, b, c, d]
    if (dist(q[0], q[2]) < dist(q[1], q[3])) idx.push(q[0], q[1], q[2], q[0], q[2], q[3])
    else idx.push(q[0], q[1], q[3], q[1], q[2], q[3])
  }
  for (let k = 1; k < nz - 1; k += 1)
    for (let j = 1; j < ny - 1; j += 1)
      for (let i = 1; i < nx - 1; i += 1) {
        const a = grid[at(i, j, k)] < 0
        if (a !== grid[at(i + 1, j, k)] < 0)
          quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a)
        if (a !== grid[at(i, j + 1, k)] < 0)
          quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a)
        if (a !== grid[at(i, j, k + 1)] < 0)
          quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a)
      }
  return { pos, nrm, idx }
}

/** A repeatable stream of numbers from 0 to 1. */
export function random(seed) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
/** sRGB hex to linear rgb. */
export const hex = (h) => [linear(((h >> 16) & 255) / 255), linear(((h >> 8) & 255) / 255), linear((h & 255) / 255)]
export const mixRgb = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/** One byte per axis, padded to four. */
function packNormals(nrm) {
  const out = new Int8Array((nrm.length / 3) * 4)
  for (let i = 0; i < nrm.length / 3; i += 1) for (let a = 0; a < 3; a += 1) out[i * 4 + a] = Math.round(nrm[i * 3 + a] * 127)
  return out
}

/** One byte per weight. Each set must still add up to exactly 255. */
function packWeights(weights) {
  const out = new Uint8Array(weights.length)
  for (let i = 0; i < weights.length; i += 4) {
    let left = 255
    for (let a = 1; a < 4; a += 1) {
      out[i + a] = Math.round(weights[i + a] * 255)
      left -= out[i + a]
    }
    out[i] = left
  }
  return out
}

/** Pack parts and a skeleton into one binary glTF file. */
export function toGlb(name, bones, parts) {
  const chunks = []
  let offset = 0
  const bufferViews = []
  const accessors = []
  const add = (array, type, componentType, extra = {}, target, byteStride) => {
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength)
    const pad = (4 - (bytes.length % 4)) % 4
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(target ? { target } : {}), ...(byteStride ? { byteStride } : {}) })
    chunks.push(bytes, Buffer.alloc(pad))
    offset += bytes.length + pad
    const size = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type]
    accessors.push({ bufferView: bufferViews.length - 1, componentType, count: array.length / size, type, ...extra })
    return accessors.length - 1
  }

  const nodes = bones.map((b) => ({
    name: b.name,
    translation: b.parent < 0 ? b.at : b.at.map((v, i) => v - bones[b.parent].at[i]),
    children: bones.flatMap((c, i) => (bones[c.parent] === b ? [i] : [])),
  }))
  for (const n of nodes) if (n.children.length === 0) delete n.children
  const inverse = new Float32Array(bones.flatMap((b) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.at[0], -b.at[1], -b.at[2], 1]))
  const materials = []
  const meshes = []
  for (const part of parts) {
    const min = [0, 1, 2].map((a) => part.pos.reduce((m, v, i) => (i % 3 === a ? Math.min(m, v) : m), Infinity))
    const max = [0, 1, 2].map((a) => part.pos.reduce((m, v, i) => (i % 3 === a ? Math.max(m, v) : m), -Infinity))
    const count = part.pos.length / 3
    // Four bytes per normal keeps the stride aligned.
    const attributes = {
      POSITION: add(new Float32Array(part.pos), 'VEC3', 5126, { min: min.map(Math.fround), max: max.map(Math.fround) }, 34962),
      NORMAL: add(packNormals(part.nrm), 'VEC3', 5120, { normalized: true, count }, 34962, 4),
      ...(part.mask ? { _MASK: add(new Uint8Array(part.mask.map((v) => Math.round(clamp(v, 0, 1) * 255))), 'VEC4', 5121, { normalized: true }, 34962) } : {}),
      ...(part.flow ? { _FLOW: add(new Int8Array(part.flow.map((v) => Math.round(clamp(v, -1, 1) * 127))), 'VEC4', 5120, { normalized: true }, 34962) } : {}),
      COLOR_0: add(new Uint16Array(part.col.map((c) => Math.round(clamp(c, 0, 1) * 65535))), 'VEC4', 5123, { normalized: true }, 34962),
      JOINTS_0: add(new Uint8Array(part.joints), 'VEC4', 5121, {}, 34962),
      WEIGHTS_0: add(packWeights(part.weights), 'VEC4', 5121, { normalized: true }, 34962),
    }
    const index = count > 65535 ? new Uint32Array(part.idx) : new Uint16Array(part.idx)
    const indices = add(index, 'SCALAR', count > 65535 ? 5125 : 5123, {}, 34963)
    materials.push({
      name: part.name,
      pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], roughnessFactor: part.roughness, metallicFactor: part.metalness ?? 0 },
      ...(part.extras ? { extras: part.extras } : {}),
    })
    meshes.push({ name: part.name, primitives: [{ attributes, indices, material: materials.length - 1 }] })
    nodes.push({ name: part.name, mesh: meshes.length - 1, skin: 0 })
  }
  const partNodes = parts.map((_, i) => bones.length + i)
  nodes.push({ name, children: [0, ...partNodes] })
  const skins = [{ inverseBindMatrices: add(inverse, 'MAT4', 5126), joints: bones.map((_, i) => i), skeleton: 0 }]
  const json = {
    extensionsUsed: ['KHR_mesh_quantization'],
    extensionsRequired: ['KHR_mesh_quantization'],
    asset: { version: '2.0', generator: 'paradise-lodge scripts/characters' },
    scene: 0,
    scenes: [{ nodes: [nodes.length - 1] }],
    nodes,
    meshes,
    materials,
    skins,
    accessors,
    bufferViews,
    buffers: [{ byteLength: offset }],
  }
  let text = Buffer.from(JSON.stringify(json))
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)])
  const bin = Buffer.concat(chunks)
  const head = Buffer.alloc(20)
  head.writeUInt32LE(0x46546c67, 0)
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(28 + text.length + bin.length, 8)
  head.writeUInt32LE(text.length, 12)
  head.writeUInt32LE(0x4e4f534a, 16)
  const binHead = Buffer.alloc(8)
  binHead.writeUInt32LE(bin.length, 0)
  binHead.writeUInt32LE(0x004e4942, 4)
  return Buffer.concat([head, text, binHead, bin])
}
