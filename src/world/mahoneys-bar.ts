import * as THREE from 'three'
import { BAR } from '../materials/palette.ts'
import type { WalkableRegion } from './collision.ts'
import { aabb, chamfered, mat, slab, unlit, walk } from './kit.ts'

/**
 * Mahoney's Bar, Fitzroy Street, before the lunch crowd. Chapter 2, scene 3.
 *
 * A small kit-built pub diorama in the same language as the police station:
 * one room, three walls, the bar running across the back right and the corner
 * booth under the front window on the left. Daylight comes in low through the
 * window, the pendants over the bar are already on, and the jukebox is lit.
 * The barman works the aisle between the counter and the back bar.
 *
 * Everything is a primitive against the BAR palette. The generated textures
 * are the floorboards, the wallpaper, the Fitzroy Street view, the back-bar
 * mirror, the neon sign, the jukebox front, the dartboard and the team photos.
 */

export interface MahoneysBar {
  readonly group: THREE.Group
  readonly solids: THREE.Box3[]
  readonly floors: WalkableRegion[]
  readonly spawn: THREE.Vector3
  readonly spawnYaw: number
  readonly barman: THREE.Vector3
  readonly barmanFacing: number
  readonly props: {
    readonly counter: THREE.Object3D
    readonly shelves: THREE.Object3D
    readonly window: THREE.Object3D
    readonly booth: THREE.Object3D
    readonly jukebox: THREE.Object3D
    readonly till: THREE.Object3D
    readonly photos: THREE.Object3D
    readonly dartboard: THREE.Object3D
  }
  update(elapsed: number): void
}

export const BAR_MORETTI_POSITION = new THREE.Vector3(4.25, 0, 0.45)
export const BAR_MORETTI_FACING = 2.35
export const BAR_BARMAN_POSITION = new THREE.Vector3(1.35, 0, 2.95)
export const BAR_BARMAN_FACING = Math.PI

const X0 = -5.4
const X1 = 5.4
const Z0 = -3.4
const Z1 = 3.8
const H = 3.2
const WALL = 0.14
const ZI = Z1 - WALL

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx !== null) {
    draw(ctx)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Worn timber floorboards: dark seams, grain, scuffs. */
function woodFloorTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#5d3c25'
    ctx.fillRect(0, 0, 256, 256)
    for (let p = 0; p < 8; p += 1) {
      ctx.fillStyle = p % 2 === 0 ? 'rgba(255, 205, 150, 0.05)' : 'rgba(20, 10, 5, 0.09)'
      ctx.fillRect(p * 32, 0, 32, 256)
      ctx.fillStyle = 'rgba(24, 12, 6, 0.55)'
      ctx.fillRect(p * 32, 0, 2, 256)
      // Board ends, staggered per row so the courses do not line up.
      ctx.fillStyle = 'rgba(22, 11, 6, 0.45)'
      ctx.fillRect(p * 32, (p * 67 + 23) % 256, 32, 2)
      ctx.fillRect(p * 32, (p * 113 + 141) % 256, 32, 2)
      // Grain.
      ctx.strokeStyle = 'rgba(30, 16, 8, 0.2)'
      ctx.lineWidth = 1
      for (let g = 0; g < 5; g += 1) {
        const gx = p * 32 + 5 + ((g * 9 + p * 7) % 22)
        ctx.beginPath()
        ctx.moveTo(gx, 0)
        ctx.bezierCurveTo(gx + 2, 70, gx - 2, 170, gx + 1, 256)
        ctx.stroke()
      }
    }
    // Foot-worn scuffs.
    ctx.fillStyle = 'rgba(235, 205, 165, 0.06)'
    for (let i = 0; i < 12; i += 1) {
      ctx.beginPath()
      ctx.ellipse(20 + ((i * 47) % 216), 30 + ((i * 89) % 196), 12 + (i % 4) * 5, 4, i * 0.5, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 4)
  return tex
}

/** Warm ochre wallpaper with narrow stripes and a faint diamond print. */
function wallpaperTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#b39162'
    ctx.fillRect(0, 0, 128, 128)
    for (let x = 0; x < 128; x += 32) {
      ctx.fillStyle = 'rgba(255, 226, 176, 0.1)'
      ctx.fillRect(x, 0, 14, 128)
      ctx.fillStyle = 'rgba(60, 32, 14, 0.14)'
      ctx.fillRect(x + 16, 0, 2, 128)
    }
    ctx.fillStyle = 'rgba(84, 44, 20, 0.14)'
    for (let y = 0; y < 128; y += 32) {
      for (let x = 8; x < 128; x += 32) {
        ctx.save()
        ctx.translate(x, y + 16)
        ctx.rotate(Math.PI / 4)
        ctx.fillRect(-3, -3, 6, 6)
        ctx.restore()
      }
    }
  })
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(5, 2)
  return tex
}

/** Fitzroy Street from inside the front window, late morning. */
function streetTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 384, (ctx) => {
    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, 210)
    sky.addColorStop(0, '#cfdfe3')
    sky.addColorStop(0.62, '#eee4cc')
    sky.addColorStop(1, '#f7d9ac')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 512, 384)

    // Across-the-street terraces, from the roof line down.
    ctx.fillStyle = '#c9b592'
    ctx.fillRect(0, 120, 122, 170)
    ctx.fillStyle = '#b98a70'
    ctx.fillRect(122, 104, 108, 186)
    ctx.fillStyle = '#8f9c86'
    ctx.fillRect(230, 132, 132, 158)
    ctx.fillStyle = '#d2c5aa'
    ctx.fillRect(362, 112, 150, 178)

    // Parapets and cornice lines.
    ctx.fillStyle = '#7d6d58'
    ctx.fillRect(0, 116, 122, 8)
    ctx.fillRect(122, 100, 108, 8)
    ctx.fillRect(230, 128, 132, 8)
    ctx.fillRect(362, 108, 150, 8)

    // Upper-storey windows.
    const window = (x: number, y: number, w: number, h: number): void => {
      ctx.fillStyle = '#e8e2d2'
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4)
      ctx.fillStyle = '#33434b'
      ctx.fillRect(x, y, w, h)
      ctx.fillStyle = 'rgba(190, 215, 220, 0.35)'
      ctx.fillRect(x, y, w * 0.45, h * 0.5)
      ctx.fillStyle = '#d8d2c2'
      ctx.fillRect(x, y + h / 2 - 1, w, 2)
      ctx.fillRect(x + w / 2 - 1, y, 2, h)
    }
    window(14, 146, 28, 46)
    window(66, 146, 28, 46)
    window(136, 132, 28, 46)
    window(188, 132, 28, 46)
    window(246, 158, 28, 44)
    window(300, 158, 28, 44)
    window(380, 138, 30, 48)
    window(434, 138, 30, 48)
    window(480, 138, 24, 48)

    // Awnings over the shopfronts.
    const awning = (x0: number, x1: number, y: number, color: string): void => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(x0 + 6, y)
      ctx.lineTo(x1 - 6, y)
      ctx.lineTo(x1, y + 24)
      ctx.lineTo(x0, y + 24)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = 'rgba(255, 240, 210, 0.22)'
      for (let x = x0 + 10; x < x1 - 4; x += 20) {
        ctx.fillRect(x, y + 2, 8, 20)
      }
    }
    awning(8, 114, 224, '#6e2229')
    awning(128, 224, 216, '#2f4a3b')
    awning(236, 356, 228, '#7a3a26')
    awning(368, 504, 220, '#3a4a5e')

    // Shop glass and doors under the awnings.
    ctx.fillStyle = '#1f2a2c'
    ctx.fillRect(16, 252, 86, 34)
    ctx.fillRect(134, 244, 80, 42)
    ctx.fillRect(246, 256, 98, 30)
    ctx.fillRect(378, 248, 112, 38)
    ctx.fillStyle = 'rgba(220, 200, 160, 0.5)'
    ctx.fillRect(24, 258, 20, 20)
    ctx.fillRect(146, 250, 18, 28)
    ctx.fillRect(264, 262, 24, 16)
    ctx.fillRect(398, 254, 26, 24)

    // Footpath, kerb and road.
    ctx.fillStyle = '#b7b0a0'
    ctx.fillRect(0, 288, 512, 38)
    ctx.fillStyle = 'rgba(70, 62, 52, 0.2)'
    for (let x = 0; x < 512; x += 48) {
      ctx.fillRect(x, 288, 2, 38)
    }
    ctx.fillStyle = '#807b73'
    ctx.fillRect(0, 324, 512, 8)
    ctx.fillStyle = '#54565a'
    ctx.fillRect(0, 332, 512, 52)
    ctx.strokeStyle = 'rgba(235, 230, 210, 0.35)'
    ctx.lineWidth = 2
    ctx.setLineDash([22, 18])
    ctx.beginPath()
    ctx.moveTo(0, 360)
    ctx.lineTo(512, 360)
    ctx.stroke()
    ctx.setLineDash([])

    // A parked 1993 sedan, dusty blue.
    ctx.fillStyle = 'rgba(20, 20, 24, 0.35)'
    ctx.beginPath()
    ctx.ellipse(388, 330, 74, 7, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#3d566a'
    ctx.beginPath()
    ctx.roundRect(318, 300, 150, 28, 8)
    ctx.fill()
    ctx.beginPath()
    ctx.roundRect(340, 284, 86, 22, 8)
    ctx.fill()
    ctx.fillStyle = '#9fb4bd'
    ctx.fillRect(348, 288, 30, 14)
    ctx.fillRect(384, 288, 32, 14)
    ctx.fillStyle = '#15191b'
    for (const wheel of [348, 438] as const) {
      ctx.beginPath()
      ctx.arc(wheel, 328, 11, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#9aa0a2'
      ctx.beginPath()
      ctx.arc(wheel, 328, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#15191b'
    }

    // Tram pole, lamp arm, wires and the street sign.
    ctx.fillStyle = '#3c4042'
    ctx.fillRect(268, 64, 5, 262)
    ctx.fillRect(240, 78, 56, 4)
    ctx.fillRect(242, 78, 4, 14)
    ctx.strokeStyle = 'rgba(30, 34, 36, 0.65)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(0, 70)
    ctx.lineTo(512, 84)
    ctx.moveTo(0, 88)
    ctx.lineTo(512, 76)
    ctx.stroke()
    ctx.fillStyle = '#1f5a3a'
    ctx.fillRect(248, 150, 46, 16)
    ctx.fillStyle = '#f1eedf'
    ctx.font = '700 10px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('FITZROY ST', 271, 158)

    // Glare on the glass.
    const glare = ctx.createLinearGradient(0, 0, 512, 384)
    glare.addColorStop(0, 'rgba(255, 245, 220, 0.22)')
    glare.addColorStop(0.4, 'rgba(255, 245, 220, 0)')
    glare.addColorStop(1, 'rgba(255, 245, 220, 0.12)')
    ctx.fillStyle = glare
    ctx.fillRect(0, 0, 512, 384)
  })
}

/** The back-bar mirror: dim room reflections with the pendants glowing in it. */
function mirrorTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 256, (ctx) => {
    const base = ctx.createLinearGradient(0, 0, 0, 256)
    base.addColorStop(0, '#b9c4bc')
    base.addColorStop(0.55, '#93a29b')
    base.addColorStop(1, '#7d8c86')
    ctx.fillStyle = base
    ctx.fillRect(0, 0, 512, 256)
    // Dim reflection of the room opposite: dark timber and warm walls.
    ctx.fillStyle = 'rgba(74, 44, 26, 0.35)'
    ctx.fillRect(0, 188, 512, 68)
    ctx.fillStyle = 'rgba(196, 152, 92, 0.22)'
    ctx.fillRect(0, 150, 512, 46)
    // Reflected pendant glows.
    for (const [x, y, r] of [
      [86, 92, 46],
      [256, 84, 52],
      [420, 96, 44],
    ] as const) {
      const glow = ctx.createRadialGradient(x, y, 2, x, y, r)
      glow.addColorStop(0, 'rgba(255, 232, 176, 0.85)')
      glow.addColorStop(0.4, 'rgba(255, 204, 128, 0.35)')
      glow.addColorStop(1, 'rgba(255, 198, 120, 0)')
      ctx.fillStyle = glow
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    // Diagonal sheen across the glass.
    ctx.save()
    ctx.translate(240, 128)
    ctx.rotate(-0.5)
    const sheen = ctx.createLinearGradient(0, -160, 0, 160)
    sheen.addColorStop(0, 'rgba(255, 255, 245, 0)')
    sheen.addColorStop(0.5, 'rgba(255, 255, 245, 0.2)')
    sheen.addColorStop(1, 'rgba(255, 255, 245, 0)')
    ctx.fillStyle = sheen
    ctx.fillRect(-170, -160, 110, 320)
    ctx.fillRect(-20, -160, 34, 320)
    ctx.restore()
  })
}

/** Neon sign: MAHONEY'S in rose pink over BAR in cyan. */
function neonSignTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(1024, 256, (ctx) => {
    ctx.clearRect(0, 0, 1024, 256)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    // Pink script.
    ctx.font = 'italic 700 148px Georgia, "Times New Roman", serif'
    ctx.shadowColor = '#ff2e6a'
    ctx.shadowBlur = 34
    ctx.strokeStyle = '#ff4d85'
    ctx.lineWidth = 7
    ctx.strokeText("Mahoney's", 512, 110)
    ctx.shadowBlur = 12
    ctx.fillStyle = '#ffe3ea'
    ctx.fillText("Mahoney's", 512, 110)
    // Cyan BAR, spaced.
    ctx.font = '700 54px Arial, sans-serif'
    ctx.shadowColor = '#2ee6ff'
    ctx.shadowBlur = 26
    ctx.strokeStyle = '#42dcff'
    ctx.lineWidth = 4
    ctx.strokeText('B  A  R', 512, 212)
    ctx.shadowBlur = 8
    ctx.fillStyle = '#e2fbff'
    ctx.fillText('B  A  R', 512, 212)
  })
  tex.anisotropy = 8
  return tex
}

/** Jukebox front: walnut arch, rainbow tubes, selection buttons and speaker grille. */
function jukeboxTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 512, (ctx) => {
    ctx.clearRect(0, 0, 256, 512)
    // Silhouette: straight body up to y = 132, then a semicircular arch that
    // fills the 3D cabinet so no dark rim shows around the face.
    const drawShape = (): void => {
      ctx.beginPath()
      ctx.moveTo(6, 506)
      ctx.lineTo(6, 132)
      ctx.arc(128, 132, 122, Math.PI, 0, false)
      ctx.lineTo(250, 506)
      ctx.closePath()
    }
    drawShape()
    ctx.save()
    ctx.clip()
    // Walnut body.
    const wood = ctx.createLinearGradient(0, 0, 256, 0)
    wood.addColorStop(0, '#3a2113')
    wood.addColorStop(0.5, '#5a3520')
    wood.addColorStop(1, '#331c10')
    ctx.fillStyle = wood
    ctx.fillRect(0, 0, 256, 512)
    // Glowing tube arch around the record window.
    ctx.shadowBlur = 20
    for (const [color, radius, offset] of [
      ['#ff4d7e', 92, 0],
      ['#ffb347', 82, 0],
      ['#55e0ff', 72, 0],
    ] as const) {
      ctx.strokeStyle = color
      ctx.shadowColor = color
      ctx.lineWidth = 7
      ctx.beginPath()
      ctx.arc(128, 150, radius + offset, Math.PI * 1.06, Math.PI * 1.94)
      ctx.stroke()
    }
    ctx.shadowBlur = 0
    // Record window, warm yellow.
    const glass = ctx.createLinearGradient(0, 60, 0, 250)
    glass.addColorStop(0, '#ffd77a')
    glass.addColorStop(0.55, '#e88a2c')
    glass.addColorStop(1, '#7a2e12')
    ctx.fillStyle = glass
    ctx.beginPath()
    ctx.arc(128, 150, 62, Math.PI, 0, false)
    ctx.lineTo(190, 248)
    ctx.lineTo(66, 248)
    ctx.closePath()
    ctx.fill()
    // Records stacked in the window.
    ctx.fillStyle = '#2a1710'
    for (let i = 0; i < 6; i += 1) {
      ctx.fillRect(84 + i * 16, 128 + (i % 2) * 14, 10, 78)
    }
    ctx.fillStyle = '#ffe8b0'
    for (let i = 0; i < 6; i += 1) {
      ctx.fillRect(86 + i * 16, 136 + (i % 2) * 14, 6, 10)
    }
    // Chrome trim bars.
    ctx.fillStyle = '#c9c6bc'
    ctx.fillRect(44, 268, 168, 5)
    ctx.fillRect(40, 282, 176, 3)
    ctx.fillRect(40, 332, 176, 3)
    // Title strip cards.
    ctx.fillStyle = '#efe4c4'
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(52, 292 + i * 9, 152, 4)
    }
    // Selection buttons.
    const buttonColors = ['#e0a13a', '#c43a36', '#3a8f5a', '#e0a13a', '#3f6fb0', '#c43a36']
    for (let i = 0; i < 6; i += 1) {
      ctx.fillStyle = buttonColors[i]!
      ctx.fillRect(50 + i * 27, 342, 20, 12)
      ctx.fillStyle = '#f6edd2'
      ctx.fillRect(52 + i * 27, 344, 16, 3)
    }
    // Speaker grille.
    ctx.fillStyle = '#24140c'
    ctx.fillRect(50, 376, 156, 112)
    ctx.fillStyle = '#6f6257'
    for (let x = 58; x < 204; x += 12) {
      ctx.fillRect(x, 384, 4, 96)
    }
    ctx.fillStyle = '#c9c6bc'
    ctx.fillRect(42, 368, 172, 4)
    // Chrome side strips.
    ctx.fillStyle = 'rgba(210, 205, 190, 0.55)'
    ctx.fillRect(28, 300, 4, 200)
    ctx.fillRect(224, 300, 4, 200)
    ctx.restore()
  })
}

/** Dartboard face: cream and black wedges, red and green rings. */
function dartboardTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#18181a'
    ctx.fillRect(0, 0, 256, 256)
    const cx = 128
    const cy = 128
    const wedges = 20
    for (let w = 0; w < wedges; w += 1) {
      const a0 = (w / wedges) * Math.PI * 2 - Math.PI / 2 - Math.PI / wedges
      const a1 = a0 + (Math.PI * 2) / wedges
      const even = w % 2 === 0
      // Outer double ring segment.
      ctx.fillStyle = even ? '#b8302c' : '#2f6a44'
      ctx.beginPath()
      ctx.arc(cx, cy, 118, a0, a1)
      ctx.arc(cx, cy, 104, a1, a0, true)
      ctx.closePath()
      ctx.fill()
      // Single bed.
      ctx.fillStyle = even ? '#e8dfc6' : '#22201d'
      ctx.beginPath()
      ctx.arc(cx, cy, 104, a0, a1)
      ctx.arc(cx, cy, 76, a1, a0, true)
      ctx.closePath()
      ctx.fill()
      // Treble ring.
      ctx.fillStyle = even ? '#b8302c' : '#2f6a44'
      ctx.beginPath()
      ctx.arc(cx, cy, 76, a0, a1)
      ctx.arc(cx, cy, 64, a1, a0, true)
      ctx.closePath()
      ctx.fill()
      // Inner single.
      ctx.fillStyle = even ? '#e8dfc6' : '#22201d'
      ctx.beginPath()
      ctx.arc(cx, cy, 64, a0, a1)
      ctx.arc(cx, cy, 26, a1, a0, true)
      ctx.closePath()
      ctx.fill()
    }
    ctx.strokeStyle = 'rgba(210, 205, 195, 0.5)'
    ctx.lineWidth = 1
    for (let w = 0; w < wedges; w += 1) {
      const a = (w / wedges) * Math.PI * 2 - Math.PI / 2 - Math.PI / wedges
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26)
      ctx.lineTo(cx + Math.cos(a) * 118, cy + Math.sin(a) * 118)
      ctx.stroke()
    }
    // Bull.
    ctx.fillStyle = '#2f6a44'
    ctx.beginPath()
    ctx.arc(cx, cy, 26, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#b8302c'
    ctx.beginPath()
    ctx.arc(cx, cy, 13, 0, Math.PI * 2)
    ctx.fill()
    // Number ring.
    ctx.strokeStyle = '#111111'
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.arc(cx, cy, 124, 0, Math.PI * 2)
    ctx.stroke()
  })
}

/** Sepia team photo in a frame: a row of heads and shoulders over a caption. */
function teamPhotoTexture(year: string): THREE.CanvasTexture {
  return canvasTexture(192, 240, (ctx) => {
    const bg = ctx.createLinearGradient(0, 0, 0, 240)
    bg.addColorStop(0, '#c9b48e')
    bg.addColorStop(1, '#8f7a58')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 192, 240)
    // Grandstand blur.
    ctx.fillStyle = 'rgba(70, 55, 38, 0.22)'
    ctx.fillRect(0, 24, 192, 52)
    // Two rows of players.
    const row = (y: number, startX: number, count: number, step: number): void => {
      for (let i = 0; i < count; i += 1) {
        const x = startX + i * step
        ctx.fillStyle = '#3a2c1d'
        ctx.beginPath()
        ctx.arc(x, y, 10, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = i % 3 === 1 ? '#e2d6ba' : '#4b3a27'
        ctx.beginPath()
        ctx.roundRect(x - 13, y + 9, 26, 34, 6)
        ctx.fill()
        ctx.fillStyle = 'rgba(30, 22, 14, 0.65)'
        ctx.fillRect(x - 13, y + 25, 26, 4)
      }
    }
    row(98, 30, 7, 22)
    row(154, 38, 6, 23)
    // Caption strip.
    ctx.fillStyle = '#e6dcc2'
    ctx.fillRect(0, 208, 192, 32)
    ctx.fillStyle = '#2c2218'
    ctx.font = '700 13px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText("MAHONEY'S FC", 96, 219)
    ctx.font = '600 11px Georgia, serif'
    ctx.fillText(year, 96, 232)
  })
}

function bottleMaterial(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.1 })
}

export function buildMahoneysBar(): MahoneysBar {
  const group = new THREE.Group()
  group.name = 'mahoneys-bar'
  const solids: THREE.Box3[] = []
  const floors: WalkableRegion[] = []

  // --- Materials ---

  const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodFloorTexture(), roughness: 0.74 })
  const wall = new THREE.MeshStandardMaterial({ color: 0xffffff, map: wallpaperTexture(), roughness: 0.94 })
  const wainscot = mat(BAR.wainscot, 0.88)
  const trim = mat(BAR.trim, 0.8)
  const timber = mat(BAR.timber, 0.78)
  const timberDark = mat(BAR.timberDark, 0.76)
  const counterTop = mat(BAR.counterTop, 0.62)
  const brass = mat(BAR.brass, 0.4, 0.6)
  const burgundyDark = mat(BAR.burgundyDark, 0.84)
  const vinyl = mat(BAR.vinyl, 0.72)
  const green = mat(BAR.green, 0.84)
  const chrome = mat(BAR.chrome, 0.32, 0.72)
  const black = mat(BAR.black, 0.7)
  const glassMat = new THREE.MeshStandardMaterial({
    color: BAR.glass,
    roughness: 0.18,
    metalness: 0.1,
    transparent: true,
    opacity: 0.45,
  })

  // --- Room shell ---

  slab(group, floorMat, X0, X1, -0.12, 0, Z0, Z1).receiveShadow = true
  walk(floors, 'floorboard', X0 + 0.35, X1 - 0.35, Z0 + 0.35, Z1 - 0.35, 0)

  // Back wall: striped wallpaper above a dark timber dado.
  slab(group, wall, X0, X1, 1.05, H, ZI, Z1)
  slab(group, wainscot, X0, X1, 0, 1.05, ZI - 0.01, ZI + 0.03)
  slab(group, trim, X0, X1, 1.02, 1.08, ZI - 0.04, ZI + 0.04)
  slab(group, trim, X0, X1, 0, 0.14, ZI - 0.04, ZI)
  // Dado panel grooves.
  for (let x = X0 + 0.9; x < X1 - 0.5; x += 1.15) {
    slab(group, timberDark, x - 0.02, x + 0.02, 0.14, 1.02, ZI - 0.03, ZI - 0.005)
  }
  solids.push(aabb(X0, X1, 0, H, ZI, Z1))

  // Side walls.
  slab(group, wall, X0, X0 + WALL, 1.05, H, Z0, Z1)
  slab(group, wainscot, X0 + WALL - 0.03, X0 + WALL + 0.01, 0, 1.05, Z0, Z1)
  slab(group, trim, X0 + WALL - 0.04, X0 + WALL + 0.04, 1.02, 1.08, Z0, Z1)
  slab(group, trim, X0 + WALL, X0 + WALL + 0.04, 0, 0.14, Z0, Z1)
  solids.push(aabb(X0, X0 + WALL, 0, H, Z0, Z1))

  slab(group, wall, X1 - WALL, X1, 1.05, H, Z0, Z1)
  slab(group, wainscot, X1 - WALL - 0.01, X1 - WALL + 0.03, 0, 1.05, Z0, Z1)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL + 0.04, 1.02, 1.08, Z0, Z1)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL, 0, 0.14, Z0, Z1)
  solids.push(aabb(X1 - WALL, X1, 0, H, Z0, Z1))

  slab(group, trim, X0, X1, -0.1, -0.02, Z0 - 0.04, Z0 + 0.04)

  // Front door on the right wall, shut, with frosted glass.
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL + 0.02, 0, 2.22, 0.42, 0.54)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL + 0.02, 0, 2.22, 1.7, 1.82)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL + 0.02, 2.12, 2.22, 0.42, 1.82)
  slab(group, green, X1 - WALL - 0.035, X1 - WALL + 0.0, 0.02, 2.12, 0.55, 1.7)
  slab(group, glassMat, X1 - WALL - 0.05, X1 - WALL - 0.04, 1.2, 1.9, 0.68, 1.56)
  slab(group, brass, X1 - WALL - 0.08, X1 - WALL - 0.03, 0.98, 1.06, 0.65, 0.73)
  // A small glowing EXIT-style red lamp over the door.
  unlit(group, new THREE.MeshBasicMaterial({ color: 0xff5a48, toneMapped: false }), X1 - WALL - 0.1, X1 - WALL - 0.06, 2.26, 2.34, 1.04, 1.2)

  // --- Front window, left of the back wall ---

  const windowGroup = new THREE.Group()
  windowGroup.name = 'mb-window'
  group.add(windowGroup)
  const WX0 = -4.75
  const WX1 = -2.65
  const WY0 = 1.28
  const WY1 = 2.62
  const WZ = ZI - 0.02
  const streetTex = streetTexture()
  const windowPane = new THREE.Mesh(
    new THREE.PlaneGeometry(WX1 - WX0 - 0.12, WY1 - WY0 - 0.12),
    new THREE.MeshBasicMaterial({ map: streetTex, toneMapped: false }),
  )
  windowPane.position.set((WX0 + WX1) / 2, (WY0 + WY1) / 2, WZ)
  windowPane.rotation.y = Math.PI
  windowGroup.add(windowPane)
  // Frame and muntins.
  slab(windowGroup, trim, WX0 - 0.09, WX0, WY0 - 0.06, WY1 + 0.09, WZ - 0.08, WZ + 0.02)
  slab(windowGroup, trim, WX1, WX1 + 0.09, WY0 - 0.06, WY1 + 0.09, WZ - 0.08, WZ + 0.02)
  slab(windowGroup, trim, WX0, WX1, WY1, WY1 + 0.09, WZ - 0.08, WZ + 0.02)
  slab(windowGroup, trim, WX0, WX1, WY0 - 0.1, WY0, WZ - 0.08, WZ + 0.02)
  slab(windowGroup, timberDark, (WX0 + WX1) / 2 - 0.028, (WX0 + WX1) / 2 + 0.028, WY0, WY1, WZ - 0.06, WZ - 0.025)
  slab(windowGroup, timberDark, WX0, WX1, (WY0 + WY1) / 2 - 0.028, (WY0 + WY1) / 2 + 0.028, WZ - 0.06, WZ - 0.025)
  // Sill.
  slab(windowGroup, trim, WX0 - 0.16, WX1 + 0.16, WY0 - 0.16, WY0 - 0.1, WZ - 0.2, WZ + 0.02)
  // Neon sign in the top pane, facing the room.
  const windowNeon = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.375),
    new THREE.MeshBasicMaterial({ map: neonSignTexture(), transparent: true, depthWrite: false, toneMapped: false }),
  )
  windowNeon.position.set((WX0 + WX1) / 2, WY1 - 0.34, WZ - 0.015)
  windowNeon.rotation.y = Math.PI
  windowGroup.add(windowNeon)
  // Three small potted plants on the sill.
  for (const [px, size] of [
    [-4.45, 0.13],
    [-4.2, 0.1],
    [-2.95, 0.12],
  ] as const) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.8, size * 0.62, size * 1.15, 12), mat(0x8a4a2c, 0.85))
    pot.position.set(px, WY0 - 0.08 + size * 0.575, WZ - 0.1)
    pot.castShadow = true
    windowGroup.add(pot)
    const leaves = new THREE.Mesh(new THREE.SphereGeometry(size * 1.15, 10, 8), mat(0x40663c, 0.9))
    leaves.position.set(px, WY0 - 0.08 + size * 1.65, WZ - 0.1)
    leaves.scale.y = 1.25
    leaves.castShadow = true
    windowGroup.add(leaves)
  }

  // --- Framed photos between the window and the back bar ---

  const photosGroup = new THREE.Group()
  photosGroup.name = 'mb-photos'
  group.add(photosGroup)
  const addPhoto = (
    x: number,
    y: number,
    w: number,
    h: number,
    year: string,
    parent: THREE.Group = photosGroup,
    zBack: number = ZI,
  ): void => {
    slab(parent, timberDark, x - w / 2 - 0.045, x + w / 2 + 0.045, y - h / 2 - 0.045, y + h / 2 + 0.045, zBack - 0.055, zBack)
    slab(parent, brass, x - w / 2 - 0.012, x + w / 2 + 0.012, y - h / 2 - 0.012, y + h / 2 + 0.012, zBack - 0.062, zBack - 0.05)
    const photo = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: teamPhotoTexture(year), toneMapped: false }),
    )
    photo.position.set(x, y, zBack - 0.064)
    photo.rotation.y = Math.PI
    parent.add(photo)
  }
  addPhoto(-2.18, 2.06, 0.62, 0.74, '1974')
  addPhoto(-1.52, 2.14, 0.44, 0.52, '1984')
  addPhoto(-1.52, 1.66, 0.5, 0.36, '1989')

  // --- Back bar: cabinets, mirrors, shelves and bottles ---

  const shelvesGroup = new THREE.Group()
  shelvesGroup.name = 'mb-shelves'
  group.add(shelvesGroup)

  // Back counter cabinet.
  slab(shelvesGroup, timberDark, -1.22, 3.22, 0, 0.92, 3.2, ZI)
  slab(shelvesGroup, counterTop, -1.3, 3.3, 0.92, 1.0, 3.12, ZI)
  for (const [dx0, dx1] of [
    [-1.12, -0.05],
    [0.1, 1.2],
    [1.35, 2.45],
    [2.6, 3.12],
  ] as const) {
    slab(shelvesGroup, timber, dx0, dx1, 0.14, 0.86, 3.185, 3.2)
    slab(shelvesGroup, brass, (dx0 + dx1) / 2 - 0.07, (dx0 + dx1) / 2 + 0.07, 0.47, 0.52, 3.16, 3.19)
  }
  solids.push(aabb(-1.3, 3.3, 0, 1.0, 3.1, ZI))

  // Mirror across the back wall, with timber pilasters and rails.
  const mirror = new THREE.Mesh(
    new THREE.PlaneGeometry(4.1, 1.48),
    new THREE.MeshBasicMaterial({ map: mirrorTexture(), toneMapped: false }),
  )
  mirror.position.set(1.0, 1.94, ZI - 0.03)
  mirror.rotation.y = Math.PI
  shelvesGroup.add(mirror)
  slab(shelvesGroup, timberDark, -1.16, -1.0, 1.14, 2.72, 3.6, ZI)
  slab(shelvesGroup, timberDark, 3.0, 3.16, 1.14, 2.72, 3.6, ZI)
  slab(shelvesGroup, timberDark, -1.16, 3.16, 2.66, 2.78, 3.58, ZI)
  slab(shelvesGroup, timberDark, -1.16, 3.16, 1.08, 1.2, 3.6, ZI)

  // Three shelf boards with bottles.
  const shelfYs = [1.44, 1.86, 2.28] as const
  for (const sy of shelfYs) {
    slab(shelvesGroup, timber, -1.02, 3.02, sy - 0.035, sy, 3.44, ZI)
  }
  const bodyGeo = new THREE.CylinderGeometry(0.04, 0.044, 0.24, 10)
  const neckGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.1, 8)
  const capGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.03, 8)
  const labelGeo = new THREE.CylinderGeometry(0.044, 0.046, 0.075, 10, 1, true)
  const bottleMats = {
    green: bottleMaterial(BAR.bottleGreen),
    amber: bottleMaterial(BAR.bottleAmber),
    clear: bottleMaterial(BAR.bottleClear),
    red: bottleMaterial(BAR.bottleRed),
    dark: bottleMaterial(0x3a2418),
  }
  const labelMats = {
    cream: mat(0xe4d9bd, 0.9),
    red: mat(0x9a2c26, 0.85),
    gold: mat(0xc7953e, 0.6, 0.2),
    green: mat(0x2f583a, 0.85),
  }
  let bottleSeed = 7
  const nextRand = (): number => {
    bottleSeed = (bottleSeed * 1103515245 + 12345) % 2147483648
    return bottleSeed / 2147483648
  }
  const bottleColors = ['green', 'amber', 'clear', 'red', 'dark'] as const
  const labelColors = ['cream', 'red', 'gold', 'green'] as const
  for (let s = 0; s < shelfYs.length; s += 1) {
    const sy = shelfYs[s]!
    for (let i = 0; i < 13; i += 1) {
      // Leave a gap here and there so the shelves do not look machine-stocked.
      if ((i + s * 3) % 7 === 4) continue
      const x = -0.86 + i * 0.305 + (nextRand() - 0.5) * 0.04
      const scaleY = 0.82 + nextRand() * 0.32
      const color = bottleColors[(i + s * 2) % bottleColors.length]!
      const labelColor = labelColors[(i * 3 + s) % labelColors.length]!
      const b = new THREE.Group()
      b.position.set(x, sy, 3.55 + (nextRand() - 0.5) * 0.04)
      b.scale.y = scaleY
      const body = new THREE.Mesh(bodyGeo, bottleMats[color])
      body.position.y = 0.12
      body.castShadow = true
      b.add(body)
      const neck = new THREE.Mesh(neckGeo, bottleMats[color])
      neck.position.y = 0.29
      b.add(neck)
      const cap = new THREE.Mesh(capGeo, brass)
      cap.position.y = 0.35
      b.add(cap)
      const label = new THREE.Mesh(labelGeo, labelMats[labelColor])
      label.position.y = 0.125
      b.add(label)
      shelvesGroup.add(b)
    }
  }

  // A small row of glasses and a bottle on the back counter.
  const glassGeo = new THREE.CylinderGeometry(0.04, 0.032, 0.11, 10)
  for (const gx of [-0.95, -0.82, -0.69]) {
    const glass = new THREE.Mesh(glassGeo, glassMat)
    glass.position.set(gx, 1.055, 3.3)
    shelvesGroup.add(glass)
  }
  const backBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.3, 12), bottleMats.dark)
  backBottle.position.set(2.95, 1.15, 3.32)
  backBottle.castShadow = true
  shelvesGroup.add(backBottle)
  const backBottleNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.12, 8), bottleMats.dark)
  backBottleNeck.position.set(2.95, 1.36, 3.32)
  shelvesGroup.add(backBottleNeck)

  // Big neon sign above the back bar.
  const neonMat = new THREE.MeshBasicMaterial({
    map: neonSignTexture(),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })
  const bigNeon = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), neonMat)
  bigNeon.position.set(1.0, 2.97, ZI - 0.13)
  bigNeon.rotation.y = Math.PI
  group.add(bigNeon)
  const neonLight = new THREE.PointLight(0xff5a80, 0.85, 2.6, 2)
  neonLight.position.set(1.0, 2.85, 3.3)
  group.add(neonLight)

  // --- The bar counter ---

  const counterGroup = new THREE.Group()
  counterGroup.name = 'mb-counter'
  group.add(counterGroup)
  const CX0 = -1.22
  const CX1 = 3.42
  const CTOP = 1.12
  // Body and top with an overhang.
  slab(counterGroup, timber, CX0, CX1, 0.12, 1.04, 1.92, 2.58)
  slab(counterGroup, counterTop, CX0 - 0.08, CX1 + 0.08, 1.04, CTOP, 1.8, 2.64)
  slab(counterGroup, timberDark, CX0 - 0.1, CX1 + 0.1, 0.98, 1.05, 1.76, 1.82)
  slab(counterGroup, timberDark, CX0, CX1, 0, 0.14, 1.88, 2.58)
  // Raised front panels.
  const panelCount = 7
  for (let i = 0; i < panelCount; i += 1) {
    const px0 = CX0 + 0.12 + (i * (CX1 - CX0 - 0.24)) / panelCount
    const px1 = px0 + (CX1 - CX0 - 0.24) / panelCount - 0.1
    slab(counterGroup, timberDark, px0, px1, 0.18, 0.94, 1.9, 1.93)
    slab(counterGroup, timber, px0 + 0.06, px1 - 0.06, 0.24, 0.88, 1.885, 1.9)
  }
  // Brass foot rail on brackets.
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, CX1 - CX0, 12), brass)
  rail.rotation.z = Math.PI / 2
  rail.position.set((CX0 + CX1) / 2, 0.3, 1.7)
  rail.castShadow = true
  counterGroup.add(rail)
  for (const bx of [-0.9, 0.15, 1.2, 2.25, 3.1]) {
    slab(counterGroup, brass, bx - 0.025, bx + 0.025, 0.25, 0.33, 1.7, 1.92)
  }
  solids.push(aabb(CX0 - 0.1, CX1 + 0.1, 0, CTOP, 1.78, 2.66))

  // Beer taps near the left end of the counter.
  const taps = new THREE.Group()
  taps.name = 'mb-taps'
  group.add(taps)
  const TAPX = 0.45
  const tapBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.07, 14), chrome)
  tapBase.position.set(TAPX, CTOP + 0.035, 2.08)
  tapBase.castShadow = true
  taps.add(tapBase)
  const tapColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.46, 12), chrome)
  tapColumn.position.set(TAPX, CTOP + 0.27, 2.08)
  tapColumn.castShadow = true
  taps.add(tapColumn)
  slab(taps, chrome, TAPX - 0.24, TAPX + 0.24, CTOP + 0.48, CTOP + 0.53, 2.04, 2.12)
  const handleMats = [mat(0xa52c26, 0.5), mat(0x2f6a44, 0.5), mat(0xd0a04a, 0.5), mat(0xe6dcc0, 0.5)]
  const handleXs = [-0.21, -0.07, 0.07, 0.21]
  handleXs.forEach((hx, i) => {
    slab(taps, handleMats[i]!, TAPX + hx - 0.018, TAPX + hx + 0.018, CTOP + 0.31, CTOP + 0.5, 2.0, 2.06)
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), handleMats[i]!)
    knob.position.set(TAPX + hx, CTOP + 0.52, 2.0)
    knob.castShadow = true
    taps.add(knob)
  })
  // Drip tray.
  slab(taps, chrome, TAPX - 0.28, TAPX + 0.28, CTOP, CTOP + 0.025, 1.86, 1.99)
  slab(taps, black, TAPX - 0.24, TAPX + 0.24, CTOP + 0.025, CTOP + 0.032, 1.89, 1.96)
  // A half-poured glass under the middle tap.
  const stubby = new THREE.Mesh(glassGeo, glassMat)
  stubby.position.set(TAPX + 0.07, CTOP + 0.08, 1.93)
  taps.add(stubby)
  const beer = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.03, 0.07, 10), mat(0xc98a36, 0.4))
  beer.position.set(TAPX + 0.07, CTOP + 0.065, 1.93)
  taps.add(beer)

  // --- Till and bar tab on the right end of the counter ---

  const tillGroup = new THREE.Group()
  tillGroup.name = 'mb-till'
  group.add(tillGroup)
  const TILLX = 2.86
  chamfered(tillGroup, timberDark, 0.54, 0.34, 0.44, 0.02).position.set(TILLX, CTOP + 0.17, 2.2)
  slab(tillGroup, brass, TILLX - 0.24, TILLX + 0.24, CTOP + 0.3, CTOP + 0.36, 2.02, 2.38)
  const tillDisplay = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xf2e6c2, toneMapped: false }),
  )
  tillDisplay.position.set(TILLX, CTOP + 0.44, 2.0)
  tillDisplay.rotation.y = Math.PI
  tillGroup.add(tillDisplay)
  slab(tillGroup, timberDark, TILLX - 0.29, TILLX + 0.29, CTOP + 0.36, CTOP + 0.51, 2.04, 2.1)
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      slab(tillGroup, brass, TILLX - 0.23 + c * 0.095, TILLX - 0.17 + c * 0.095, CTOP + 0.16 + r * 0.045, CTOP + 0.19 + r * 0.045, 1.965, 1.985)
    }
  }
  // The tab slip, clipped to the till: white paper with a line of red ink.
  const tabSlip = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, 0.22),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(96, 132, (ctx) => {
        ctx.fillStyle = '#efe6cc'
        ctx.fillRect(0, 0, 96, 132)
        ctx.strokeStyle = 'rgba(40, 30, 20, 0.45)'
        ctx.lineWidth = 2
        ctx.strokeRect(4, 4, 88, 124)
        ctx.fillStyle = '#2c2218'
        ctx.font = '700 14px "Courier New", monospace'
        ctx.fillText('TAB', 12, 26)
        ctx.fillStyle = '#9a2c26'
        ctx.font = '700 18px "Courier New", monospace'
        ctx.fillText('M.', 12, 52)
        ctx.fillStyle = 'rgba(44, 34, 24, 0.7)'
        for (let i = 0; i < 4; i += 1) ctx.fillRect(12, 66 + i * 14, 70 - i * 12, 2)
      }),
      toneMapped: false,
    }),
  )
  tabSlip.position.set(TILLX - 0.37, CTOP + 0.17, 2.06)
  tabSlip.rotation.set(-0.28, Math.PI - 0.18, 0.04)
  tillGroup.add(tabSlip)
  const tillClip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.05), chrome)
  tillClip.position.set(TILLX - 0.37, CTOP + 0.26, 2.03)
  tillGroup.add(tillClip)

  // A couple of glasses on the counter by the taps.
  for (const [gx, gz] of [
    [-0.35, 2.22],
    [1.62, 2.34],
  ] as const) {
    const glass = new THREE.Mesh(glassGeo, glassMat)
    glass.position.set(gx, CTOP + 0.055, gz)
    counterGroup.add(glass)
  }

  // --- Bar stools ---

  const stoolXs = [-0.9, -0.2, 1.95, 3.3] as const
  const stoolSeatMat = mat(BAR.stoolVinyl, 0.7)
  for (const sx of stoolXs) {
    const stool = new THREE.Group()
    stool.position.set(sx, 0, 1.46)
    group.add(stool)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.045, 16), chrome)
    base.position.y = 0.025
    base.castShadow = true
    stool.add(base)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.64, 10), chrome)
    pole.position.y = 0.36
    pole.castShadow = true
    stool.add(pole)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.014, 8, 18), chrome)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.26
    stool.add(ring)
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.19, 0.09, 18), stoolSeatMat)
    seat.position.y = 0.74
    seat.castShadow = true
    stool.add(seat)
    const seatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 16), burgundyDark)
    seatTop.position.y = 0.79
    stool.add(seatTop)
    solids.push(aabb(sx - 0.21, sx + 0.21, 0, 0.82, 1.25, 1.67))
  }

  // Runner carpet along the front of the bar.
  slab(group, burgundyDark, -1.3, 3.55, 0.003, 0.014, 1.14, 1.72)
  slab(group, brass, -1.3, 3.55, 0.012, 0.018, 1.2, 1.235)
  slab(group, brass, -1.3, 3.55, 0.012, 0.018, 1.625, 1.66)

  // --- Pendant lamps over the bar ---

  const pendantShadeMat = new THREE.MeshStandardMaterial({
    color: 0x244535,
    roughness: 0.55,
    metalness: 0.2,
    side: THREE.DoubleSide,
  })
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe3ad, toneMapped: false })
  const pendantXs = [-0.75, 0.55, 1.9] as const
  const pendantLights: THREE.PointLight[] = []
  for (const px of pendantXs) {
    const pz = 2.02
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 8), timberDark)
    rod.position.set(px, 3.04, pz)
    group.add(rod)
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.25, 0.22, 18, 1, true), pendantShadeMat)
    shade.position.set(px, 2.84, pz)
    shade.castShadow = true
    group.add(shade)
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.23, 18), bulbMat)
    inner.rotation.x = Math.PI / 2
    inner.position.set(px, 2.735, pz)
    group.add(inner)
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), bulbMat)
    bulb.position.set(px, 2.76, pz)
    group.add(bulb)
    const light = new THREE.PointLight(0xffc47a, 1.15, 4.6, 2)
    light.position.set(px, 2.6, pz)
    group.add(light)
    pendantLights.push(light)
  }

  // --- Corner booth under the window ---

  const boothGroup = new THREE.Group()
  boothGroup.name = 'mb-booth'
  group.add(boothGroup)
  // Bench along the back wall under the window.
  slab(boothGroup, timberDark, -4.66, -2.74, 0, 0.42, 3.06, 3.6)
  slab(boothGroup, vinyl, -4.66, -2.74, 0.42, 0.52, 2.98, 3.58)
  slab(boothGroup, vinyl, -4.68, -2.72, 0.52, 1.2, 3.5, 3.6)
  for (const bx of [-4.22, -3.7, -3.18]) {
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), burgundyDark)
    button.position.set(bx, 0.92, 3.485)
    boothGroup.add(button)
  }
  // Table.
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.055, 24), counterTop)
  tableTop.position.set(-3.7, 0.74, 2.55)
  tableTop.castShadow = true
  tableTop.receiveShadow = true
  boothGroup.add(tableTop)
  const tableStem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.68, 12), timberDark)
  tableStem.position.set(-3.7, 0.4, 2.55)
  tableStem.castShadow = true
  boothGroup.add(tableStem)
  const tableFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.05, 18), timberDark)
  tableFoot.position.set(-3.7, 0.05, 2.55)
  tableFoot.castShadow = true
  boothGroup.add(tableFoot)
  // Two glasses, an ashtray and a candle on the table.
  for (const [gx, gz] of [
    [-3.96, 2.42],
    [-3.42, 2.68],
  ] as const) {
    const glass = new THREE.Mesh(glassGeo, glassMat)
    glass.position.set(gx, 0.825, gz)
    boothGroup.add(glass)
  }
  const ashtray = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.035, 14), glassMat)
  ashtray.position.set(-3.72, 0.785, 2.42)
  boothGroup.add(ashtray)
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.1, 10), mat(0xe8d9b8, 0.7))
  candle.position.set(-3.66, 0.815, 2.7)
  boothGroup.add(candle)
  // Two bentwood chairs facing the bench.
  const addChair = (parent: THREE.Group, x: number, z: number, rotY: number): void => {
    const chair = new THREE.Group()
    chair.position.set(x, 0, z)
    chair.rotation.y = rotY
    parent.add(chair)
    slab(chair, timberDark, -0.21, 0.21, 0.42, 0.48, -0.21, 0.21)
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 16), vinyl)
    cushion.position.set(0, 0.5, 0)
    cushion.castShadow = true
    chair.add(cushion)
    slab(chair, timberDark, -0.2, -0.16, 0, 0.42, -0.19, -0.15)
    slab(chair, timberDark, 0.16, 0.2, 0, 0.42, -0.19, -0.15)
    slab(chair, timberDark, -0.2, -0.16, 0, 0.42, 0.15, 0.19)
    slab(chair, timberDark, 0.16, 0.2, 0, 0.42, 0.15, 0.19)
    slab(chair, timberDark, -0.2, -0.16, 0.42, 0.96, -0.24, -0.19)
    slab(chair, timberDark, 0.16, 0.2, 0.42, 0.96, -0.24, -0.19)
    slab(chair, timberDark, -0.2, 0.2, 0.84, 0.96, -0.25, -0.2)
    slab(chair, timberDark, -0.2, 0.2, 0.56, 0.64, -0.24, -0.2)
  }
  // Chairs face the bench (+Z); rotation 0 puts the backrest at -Z.
  addChair(boothGroup, -4.12, 2.12, Math.PI)
  addChair(boothGroup, -3.28, 2.12, Math.PI)
  solids.push(aabb(-4.78, -2.62, 0, 1.22, 1.86, 3.62))

  // --- Jukebox, back right corner ---

  const jukeboxGroup = new THREE.Group()
  jukeboxGroup.name = 'mb-jukebox'
  group.add(jukeboxGroup)
  const JX = 4.38
  const JZ = 3.08
  chamfered(jukeboxGroup, timberDark, 0.8, 0.8, 0.52, 0.03).position.set(JX, 0.44, JZ)
  const archShape = new THREE.Shape()
  archShape.moveTo(-0.4, 0)
  archShape.lineTo(0.4, 0)
  archShape.lineTo(0.4, 0.32)
  archShape.absarc(0, 0.32, 0.4, 0, Math.PI, false)
  archShape.lineTo(-0.4, 0)
  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 0.5, bevelEnabled: false, curveSegments: 18 })
  archGeo.translate(0, 0, -0.25)
  const arch = new THREE.Mesh(archGeo, timberDark)
  arch.position.set(JX, 0.84, JZ)
  arch.castShadow = true
  jukeboxGroup.add(arch)
  const jukeboxFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 1.5),
    new THREE.MeshBasicMaterial({
      map: jukeboxTexture(),
      transparent: true,
      alphaTest: 0.04,
      toneMapped: false,
    }),
  )
  jukeboxFace.position.set(JX, 0.79, JZ - 0.262)
  jukeboxFace.rotation.y = Math.PI
  jukeboxGroup.add(jukeboxFace)
  const jukeboxLight = new THREE.PointLight(0xffb668, 0.75, 2.6, 2)
  jukeboxLight.position.set(JX, 0.95, 2.55)
  group.add(jukeboxLight)
  solids.push(aabb(JX - 0.42, JX + 0.42, 0, 1.55, JZ - 0.28, JZ + 0.28))

  // A team photo above the jukebox, part of the same photo group.
  addPhoto(4.38, 2.42, 0.62, 0.48, '1990', group)

  // --- Waiter station / partition between the bar and the jukebox ---

  const stationGroup = new THREE.Group()
  stationGroup.name = 'mb-partition'
  group.add(stationGroup)
  slab(stationGroup, timber, 3.45, 3.88, 0, 0.95, 1.98, 3.56)
  slab(stationGroup, counterTop, 3.42, 3.91, 0.95, 1.02, 1.94, 3.58)
  slab(stationGroup, timberDark, 3.47, 3.86, 0.14, 0.86, 1.955, 1.98)
  slab(stationGroup, brass, 3.58, 3.76, 0.47, 0.52, 1.93, 1.96)
  // Stack of glasses and a folded cloth on the station top.
  for (let i = 0; i < 3; i += 1) {
    const g = new THREE.Mesh(glassGeo, glassMat)
    g.position.set(3.58, 1.075 + i * 0.045, 2.2 + i * 0.03)
    stationGroup.add(g)
  }
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.3), mat(0xd8d2c0, 0.92))
  cloth.position.set(3.68, 1.04, 2.75)
  cloth.castShadow = true
  stationGroup.add(cloth)
  // A small chalk board on the station facing the room.
  const chalk = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.46),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(128, 176, (ctx) => {
        ctx.fillStyle = '#1f2a24'
        ctx.fillRect(0, 0, 128, 176)
        ctx.strokeStyle = '#6a4a2c'
        ctx.lineWidth = 8
        ctx.strokeRect(4, 4, 120, 168)
        ctx.fillStyle = '#e8e2d0'
        ctx.textAlign = 'center'
        ctx.font = '700 18px "Comic Sans MS", "Segoe Script", cursive'
        ctx.fillText('LUNCH', 64, 44)
        ctx.font = '600 15px "Comic Sans MS", "Segoe Script", cursive'
        ctx.fillText('12 til 2', 64, 72)
        ctx.fillText('Counter meals', 64, 104)
        ctx.fillText('Cold beer', 64, 132)
      }),
      toneMapped: false,
    }),
  )
  chalk.position.set(3.665, 0.54, 1.94)
  chalk.rotation.y = Math.PI
  stationGroup.add(chalk)
  solids.push(aabb(3.44, 3.9, 0, 1.02, 1.92, 3.58))

  // --- Dartboard on the left wall ---

  const dartboardGroup = new THREE.Group()
  dartboardGroup.name = 'mb-dartboard'
  group.add(dartboardGroup)
  const DX = X0 + WALL + 0.09
  slab(dartboardGroup, timber, DX - 0.035, DX, 1.42, 2.38, 0.24, 1.16)
  slab(dartboardGroup, mat(0x2c3a2e, 0.9), DX, DX + 0.012, 1.5, 2.3, 0.34, 1.06)
  const dartFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.3, 32),
    new THREE.MeshBasicMaterial({ map: dartboardTexture(), toneMapped: false }),
  )
  dartFace.rotation.y = Math.PI / 2
  dartFace.position.set(DX + 0.016, 1.9, 0.7)
  dartboardGroup.add(dartFace)
  // Three darts left in the board.
  for (const [dy, dz, tilt] of [
    [1.96, 0.62, 0.25],
    [1.83, 0.8, -0.3],
    [1.9, 0.72, 0.05],
  ] as const) {
    const dart = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6), chrome)
    dart.rotation.x = tilt
    dart.rotation.z = -Math.PI / 2
    dart.position.set(DX + 0.09, dy, dz)
    dartboardGroup.add(dart)
  }
  // Chalk score on a small slate beside the board.
  const slate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.42),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(112, 140, (ctx) => {
        ctx.fillStyle = '#222c25'
        ctx.fillRect(0, 0, 112, 140)
        ctx.strokeStyle = '#e6dfcc'
        ctx.lineWidth = 2
        ctx.font = '600 13px "Courier New", monospace'
        ctx.fillText('301', 12, 26)
        ctx.fillText('M   60', 12, 54)
        ctx.fillText('J   45', 12, 76)
        ctx.fillText('D   100', 12, 98)
        ctx.beginPath()
        ctx.moveTo(10, 110)
        ctx.lineTo(102, 110)
        ctx.stroke()
      }),
      toneMapped: false,
    }),
  )
  slate.rotation.y = Math.PI / 2
  slate.position.set(DX + 0.02, 1.88, 1.42)
  dartboardGroup.add(slate)

  // --- Foreground tables and chairs ---

  const tableGroup = new THREE.Group()
  tableGroup.name = 'mb-tables'
  group.add(tableGroup)
  const addRoundTable = (x: number, z: number): void => {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 24), counterTop)
    top.position.set(x, 0.74, z)
    top.castShadow = true
    top.receiveShadow = true
    tableGroup.add(top)
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.68, 12), timberDark)
    stem.position.set(x, 0.4, z)
    stem.castShadow = true
    tableGroup.add(stem)
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.05, 18), timberDark)
    foot.position.set(x, 0.05, z)
    foot.castShadow = true
    tableGroup.add(foot)
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.03, 14), glassMat)
    tray.position.set(x, 0.785, z + 0.06)
    tableGroup.add(tray)
    const g = new THREE.Mesh(glassGeo, glassMat)
    g.position.set(x + 0.22, 0.825, z - 0.12)
    tableGroup.add(g)
  }
  addRoundTable(-2.5, -0.6)
  addChair(tableGroup, -3.12, -0.6, Math.PI / 2)
  addChair(tableGroup, -1.88, -0.6, -Math.PI / 2)
  solids.push(aabb(-3.4, -1.6, 0, 0.95, -1.06, -0.14))

  addRoundTable(2.85, -0.8)
  addChair(tableGroup, 2.23, -0.8, Math.PI / 2)
  addChair(tableGroup, 3.47, -0.8, -Math.PI / 2)
  solids.push(aabb(2.05, 3.65, 0, 0.95, -1.26, -0.34))

  // --- Dust motes drifting in the window light ---

  let moteSeed = 19
  const moteRand = (): number => {
    moteSeed = (moteSeed * 1103515245 + 12345) % 2147483648
    return moteSeed / 2147483648
  }
  const moteCount = 64
  const moteBase = new Float32Array(moteCount * 3)
  const motePhase = new Float32Array(moteCount)
  for (let i = 0; i < moteCount; i += 1) {
    moteBase[i * 3] = -4.4 + moteRand() * 3.0
    moteBase[i * 3 + 1] = 0.45 + moteRand() * 2.2
    moteBase[i * 3 + 2] = 0.2 + moteRand() * 2.8
    motePhase[i] = moteRand() * Math.PI * 2
  }
  const motePositions = new Float32Array(moteBase)
  const moteGeo = new THREE.BufferGeometry()
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3))
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: 0xffe8c0,
      size: 0.032,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  )
  motes.name = 'mb-dust'
  group.add(motes)

  // --- Props lookup and update ---

  const props = {
    counter: taps,
    shelves: shelvesGroup,
    window: windowGroup,
    booth: boothGroup,
    jukebox: jukeboxGroup,
    till: tillGroup,
    photos: photosGroup,
    dartboard: dartboardGroup,
  }

  return {
    group,
    solids,
    floors,
    spawn: new THREE.Vector3(0.9, 0, -1.7),
    spawnYaw: 0,
    barman: BAR_BARMAN_POSITION,
    barmanFacing: BAR_BARMAN_FACING,
    props,
    update(elapsed: number): void {
      // Neon breathes a little.
      neonMat.opacity = 0.93 + Math.sin(elapsed * 8.7) * 0.04 + Math.sin(elapsed * 23.1) * 0.015
      neonLight.intensity = 0.85 + Math.sin(elapsed * 8.7) * 0.06
      // Pendants hold steady with a faint mains hum.
      const hum = 1 + Math.sin(elapsed * 31.0) * 0.012
      for (let i = 0; i < pendantLights.length; i += 1) {
        pendantLights[i]!.intensity = 1.15 * hum
      }
      jukeboxLight.intensity = 0.75 + Math.sin(elapsed * 2.3) * 0.05
      // Dust drifts in the window light.
      for (let i = 0; i < moteCount; i += 1) {
        const ph = motePhase[i]!
        motePositions[i * 3] = moteBase[i * 3]! + Math.sin(elapsed * 0.22 + ph) * 0.16
        motePositions[i * 3 + 1] = moteBase[i * 3 + 1]! + Math.sin(elapsed * 0.31 + ph * 1.7) * 0.12
        motePositions[i * 3 + 2] = moteBase[i * 3 + 2]! + Math.cos(elapsed * 0.19 + ph) * 0.14
      }
      moteGeo.attributes.position!.needsUpdate = true
    },
  }
}
