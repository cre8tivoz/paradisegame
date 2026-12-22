import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace, MeshStandardMaterial, type MeshStandardMaterialParameters } from 'three'

/**
 * Surfaces painted in code: bitumen, paving, grass, tiles, cast iron.
 * Each covers a known number of metres, so nothing stretches with the shape it
 * is put on.
 */

type Paint = (c: CanvasRenderingContext2D, size: number, random: () => number) => void

function seeded(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

export function painted(
  size: number,
  metres: number | readonly [number, number],
  paint: Paint,
  options: MeshStandardMaterialParameters & { relief?: number } = {},
): MeshStandardMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  paint(canvas.getContext('2d')!, size, seeded(size + 7))
  const [w, h] = typeof metres === 'number' ? [metres, metres] : metres
  const { relief = 0, ...rest } = options
  const texture = (colour: boolean): CanvasTexture => {
    const map = new CanvasTexture(canvas)
    map.colorSpace = colour ? SRGBColorSpace : NoColorSpace
    map.wrapS = RepeatWrapping
    map.wrapT = RepeatWrapping
    map.repeat.set(1 / w, 1 / h)
    map.anisotropy = 8
    return map
  }
  const material = new MeshStandardMaterial({ map: texture(true), roughness: 1, ...rest })
  if (relief > 0) {
    material.bumpMap = texture(false)
    material.bumpScale = relief
  }
  material.userData.metres = true
  return material
}

/** Specks scattered so the tile repeats without a seam. */
function speckle(c: CanvasRenderingContext2D, size: number, random: () => number, count: number, colours: readonly string[], min: number, max: number): void {
  for (let i = 0; i < count; i += 1) {
    const x = random() * size
    const y = random() * size
    const r = min + random() * (max - min)
    c.fillStyle = colours[Math.floor(random() * colours.length)]!
    for (const ox of [0, size]) {
      for (const oy of [0, size]) {
        c.beginPath()
        c.arc(x - (ox > 0 && x > size / 2 ? size : 0), y - (oy > 0 && y > size / 2 ? size : 0), r, 0, 7)
        c.fill()
      }
    }
  }
}

/** Soft patches of wear, with no edge to them. */
function stains(c: CanvasRenderingContext2D, size: number, random: () => number, count: number, colours: readonly string[], min: number, max: number): void {
  for (let i = 0; i < count; i += 1) {
    const x = random() * size
    const y = random() * size
    const r = min + random() * (max - min)
    const colour = colours[i % colours.length]!
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const fade = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r)
        fade.addColorStop(0, `rgba(${colour},.13)`)
        fade.addColorStop(1, `rgba(${colour},0)`)
        c.fillStyle = fade
        c.fillRect(x + ox - r, y + oy - r, r * 2, r * 2)
      }
    }
  }
}

export const bitumen = (): MeshStandardMaterial =>
  painted(512, 3.6, (c, s, r) => {
    c.fillStyle = '#46464a'
    c.fillRect(0, 0, s, s)
    stains(c, s, r, 16, ['16,16,20', '150,148,142'], 60, 190)
    speckle(c, s, r, 5200, ['#5c5c60', '#38383b', '#6d6c6b', '#2f2f32', '#4f4f53'], 0.6, 1.9)
  }, { roughness: 0.88, relief: 1.2 })

/** Bluestone-grey concrete flags, laid in a running bond. */
export const paving = (): MeshStandardMaterial =>
  painted(512, 1.8, (c, s, r) => {
    c.fillStyle = '#6f6b64'
    c.fillRect(0, 0, s, s)
    const w = s / 2
    const h = s / 3
    for (let row = 0; row < 3; row += 1) {
      for (let col = -1; col < 3; col += 1) {
        const x = col * w + (row % 2) * (w / 2)
        const tone = 146 + ((row * 7 + (((col % 2) + 2) % 2) * 13) % 17)
        c.fillStyle = `rgb(${tone + 6},${tone + 1},${tone - 9})`
        c.fillRect(x + 3, row * h + 3, w - 6, h - 6)
      }
    }
    speckle(c, s, r, 2600, ['rgba(70,64,56,.28)', 'rgba(220,214,200,.22)', 'rgba(100,96,88,.3)'], 0.5, 1.8)
    stains(c, s, r, 10, ['58,50,42', '200,194,180'], 40, 130)
  }, { roughness: 0.92, relief: 1.6 })

export const dryGrass = (): MeshStandardMaterial =>
  painted(512, 2.6, (c, s, r) => {
    c.fillStyle = '#77743f'
    c.fillRect(0, 0, s, s)
    stains(c, s, r, 26, ['120,96,58', '64,80,34', '168,152,92'], 50, 150)
    const blades = ['#8f8a52', '#6a6c36', '#a59c62', '#575f2e', '#b0a26c', '#7d7a44']
    c.lineWidth = 1.5
    for (let i = 0; i < 6200; i += 1) {
      const x = r() * s
      const y = r() * s
      const a = r() * Math.PI * 2
      const l = 4 + r() * 9
      c.strokeStyle = blades[Math.floor(r() * blades.length)]!
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
      c.stroke()
    }
  }, { roughness: 1, relief: 2.4 })

/** Cream wall tiles with a green line, for behind the kitchen bench. */
export const kitchenTiles = (): MeshStandardMaterial =>
  painted(256, 0.3, (c, s) => {
    c.fillStyle = '#b9b199'
    c.fillRect(0, 0, s, s)
    for (const x of [0, 1]) {
      for (const y of [0, 1]) {
        c.fillStyle = (x + y) % 2 === 0 ? '#e9e2cd' : '#e3dbc3'
        c.fillRect((x * s) / 2 + 3, (y * s) / 2 + 3, s / 2 - 6, s / 2 - 6)
      }
    }
  }, { roughness: 0.28, relief: 0.8 })

/** Bricks for the buildings across the road. */
export const brick = (base: readonly [number, number, number]): MeshStandardMaterial =>
  painted(256, [0.96, 0.7], (c, s, r) => {
    c.fillStyle = '#a99f8e'
    c.fillRect(0, 0, s, s)
    const h = s / 8
    const w = s / 4
    for (let row = 0; row < 8; row += 1) {
      for (let col = -1; col < 5; col += 1) {
        const k = 0.86 + r() * 0.24
        c.fillStyle = `rgb(${base.map((v) => Math.round(v * k)).join()})`
        c.fillRect(col * w + (row % 2) * (w / 2) + 1.5, row * h + 1.5, w - 3, h - 3)
      }
    }
  }, { roughness: 0.95, relief: 1 })

/** Weathered hardwood palings: vertical grain, knots and grey bleaching. */
export const weatheredTimber = (): MeshStandardMaterial =>
  painted(512, 1.2, (c, s, r) => {
    c.fillStyle = '#85735b'
    c.fillRect(0, 0, s, s)
    for (let i = 0; i < 900; i += 1) {
      const x = r() * s
      const y = r() * s
      const l = 40 + r() * 260
      c.strokeStyle = ['rgba(60,46,32,.22)', 'rgba(168,154,132,.24)', 'rgba(96,78,56,.3)'][i % 3]!
      c.lineWidth = 0.6 + r() * 1.8
      c.beginPath()
      c.moveTo(x, y)
      c.bezierCurveTo(x + l * 0.3, y + r() * 3 - 1.5, x + l * 0.6, y + r() * 3 - 1.5, x + l, y)
      c.stroke()
    }
  }, { roughness: 0.96, relief: 1.6 })

/**
 * Cast-iron lace: an openwork panel. `alphaTest` cuts it out, so the sun lays
 * the pattern across the deck.
 */
export function ironLace(kind: 'panel' | 'frieze', colour: number): MeshStandardMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = kind === 'panel' ? 512 : 256
  const c = canvas.getContext('2d')!
  const h = canvas.height
  c.strokeStyle = '#fff'
  c.lineCap = 'round'
  const scroll = (x: number, y: number, r: number, turn: number, flip: 1 | -1): void => {
    c.beginPath()
    for (let t = 0; t <= 1; t += 0.03) {
      const a = turn + flip * t * Math.PI * 3
      const d = r * (1 - t * 0.82)
      const px = x + Math.cos(a) * d
      const py = y + Math.sin(a) * d
      if (t === 0) c.moveTo(px, py)
      else c.lineTo(px, py)
    }
    c.stroke()
  }
  for (const x0 of [0, 256]) {
    c.lineWidth = 14
    c.strokeRect(x0, 0, 256, h)
    c.lineWidth = 11
    if (kind === 'panel') {
      for (const f of [1, -1] as const) {
        const mid = x0 + 128
        scroll(mid + f * 56, 128, 52, f > 0 ? Math.PI : 0, f)
        scroll(mid + f * 56, 256, 52, f > 0 ? Math.PI : 0, f === 1 ? -1 : 1)
        scroll(mid + f * 56, 390, 52, f > 0 ? Math.PI : 0, f)
        c.beginPath()
        c.moveTo(mid, 6)
        c.bezierCurveTo(mid + f * 120, 60, mid + f * 120, 452, mid, 506)
        c.stroke()
      }
      c.beginPath()
      c.moveTo(x0 + 128, 0)
      c.lineTo(x0 + 128, 512)
      c.stroke()
      for (const y of [60, 192, 322, 456]) {
        c.beginPath()
        c.arc(x0 + 128, y, 17, 0, 7)
        c.fillStyle = '#fff'
        c.fill()
      }
    } else {
      for (const f of [1, -1] as const) {
        scroll(x0 + 128 + f * 62, 84, 50, f > 0 ? Math.PI : 0, f)
        c.beginPath()
        c.moveTo(x0 + 128 + f * 128, 140)
        c.quadraticCurveTo(x0 + 128 + f * 60, 160, x0 + 128, 250)
        c.stroke()
      }
      c.beginPath()
      c.arc(x0 + 128, 190, 20, 0, 7)
      c.stroke()
    }
  }
  const map = new CanvasTexture(canvas)
  map.wrapS = RepeatWrapping
  map.anisotropy = 8
  const material = new MeshStandardMaterial({ color: colour, roughness: 0.5, metalness: 0.4, alphaMap: map, alphaTest: 0.45, side: 2 })
  return material
}

/** Hexagonal netting. Clear between the wires. */
export function chickenWire(): MeshStandardMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const c = canvas.getContext('2d')!
  c.strokeStyle = '#fff'
  c.lineWidth = 3
  const w = 32
  const h = 32
  for (let row = -1; row < 9; row += 1) {
    for (let col = -1; col < 9; col += 1) {
      const x = col * w + (row % 2 === 0 ? 0 : w / 2)
      const y = row * h
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x, y + h * 0.55)
      c.lineTo(x + w / 2, y + h)
      c.moveTo(x, y + h * 0.55)
      c.lineTo(x - w / 2, y + h)
      c.stroke()
    }
  }
  const map = new CanvasTexture(canvas)
  map.wrapS = RepeatWrapping
  map.wrapT = RepeatWrapping
  map.anisotropy = 8
  return new MeshStandardMaterial({ color: 0xa3a8a2, roughness: 0.6, metalness: 0.4, alphaMap: map, transparent: true, depthWrite: false, side: 2 })
}
