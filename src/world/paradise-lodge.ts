import * as THREE from 'three'
import { LODGE } from '../materials/palette.ts'
import type { WalkableRegion } from './collision.ts'
import { aabb, mat, slab, walk } from './kit.ts'

/**
 * The Paradise Lodge, Fitzroy Street. Chapter 2, scene 4.
 *
 * The ground-floor reception and stair hall of the guesthouse, the same
 * afternoon as Mahoney's Bar. A small kit-built diorama in the same language
 * as the station and the bar: one room, three walls, the staircase rising on
 * the left, reception and the key rack across the back wall, the parlour
 * doorway and lace-curtained front window on the right. Mark waits by the
 * stairs with his suitcase; Rosie is behind the desk; the police tape on 1A
 * is implied by the sealed stairs.
 *
 * Everything is a primitive against the LODGE palette. The generated textures
 * are the floorboards, the wallpaper, the hall rug, the Fitzroy Street view,
 * the guest register, the rent book, the key rack, the lodge sign, the room
 * plaque, the clock face, the parlour glimpse, the paintings and the lace.
 */

export interface ParadiseLodge {
  readonly group: THREE.Group
  readonly solids: THREE.Box3[]
  readonly floors: WalkableRegion[]
  readonly spawn: THREE.Vector3
  readonly spawnYaw: number
  readonly props: {
    readonly register: THREE.Object3D
    readonly ledger: THREE.Object3D
    readonly keys: THREE.Object3D
    readonly window: THREE.Object3D
    readonly stairs: THREE.Object3D
    readonly parlour: THREE.Object3D
    readonly clock: THREE.Object3D
    readonly case: THREE.Object3D
  }
  update(elapsed: number): void
}

export const LODGE_MORETTI_POSITION = new THREE.Vector3(4.25, 0, 0.55)
export const LODGE_MORETTI_FACING = 2.35
export const LODGE_ROSIE_POSITION = new THREE.Vector3(-0.35, 0, 3.02)
export const LODGE_ROSIE_FACING = Math.PI
export const LODGE_MARK_POSITION = new THREE.Vector3(2.78, 0, 1.85)
export const LODGE_MARK_FACING = Math.PI * 0.96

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

/** Worn oak floorboards: warm boards, dark seams, grain and scuffs. */
function woodFloorTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#6a4a2f'
    ctx.fillRect(0, 0, 256, 256)
    for (let p = 0; p < 8; p += 1) {
      ctx.fillStyle = p % 2 === 0 ? 'rgba(255, 214, 158, 0.07)' : 'rgba(26, 14, 6, 0.08)'
      ctx.fillRect(p * 32, 0, 32, 256)
      ctx.fillStyle = 'rgba(28, 15, 7, 0.55)'
      ctx.fillRect(p * 32, 0, 2, 256)
      ctx.fillStyle = 'rgba(26, 14, 7, 0.42)'
      ctx.fillRect(p * 32, (p * 71 + 29) % 256, 32, 2)
      ctx.fillRect(p * 32, (p * 117 + 151) % 256, 32, 2)
      ctx.strokeStyle = 'rgba(34, 18, 9, 0.22)'
      ctx.lineWidth = 1
      for (let g = 0; g < 5; g += 1) {
        const gx = p * 32 + 5 + ((g * 9 + p * 7) % 22)
        ctx.beginPath()
        ctx.moveTo(gx, 0)
        ctx.bezierCurveTo(gx + 2, 70, gx - 2, 170, gx + 1, 256)
        ctx.stroke()
      }
    }
    ctx.fillStyle = 'rgba(240, 208, 165, 0.06)'
    for (let i = 0; i < 10; i += 1) {
      ctx.beginPath()
      ctx.ellipse(20 + ((i * 47) % 216), 30 + ((i * 89) % 196), 11 + (i % 4) * 5, 4, i * 0.5, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 4)
  return tex
}

/** Sage-cream Edwardian wallpaper with narrow stripes and a small rose sprig. */
function wallpaperTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#b1a584'
    ctx.fillRect(0, 0, 128, 128)
    for (let x = 0; x < 128; x += 32) {
      ctx.fillStyle = 'rgba(245, 236, 205, 0.13)'
      ctx.fillRect(x, 0, 12, 128)
      ctx.fillStyle = 'rgba(72, 60, 38, 0.14)'
      ctx.fillRect(x + 16, 0, 2, 128)
    }
    for (let y = 16; y < 128; y += 32) {
      for (let x = 24; x < 128; x += 32) {
        ctx.fillStyle = 'rgba(122, 82, 78, 0.32)'
        ctx.beginPath()
        ctx.arc(x, y, 2.6, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'rgba(86, 104, 76, 0.3)'
        ctx.beginPath()
        ctx.ellipse(x - 4, y + 4, 3, 1.4, 0.6, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.ellipse(x + 4, y + 4, 3, 1.4, -0.6, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  })
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 2)
  return tex
}

/** Burgundy hall rug with a gold border and repeated medallions. */
function rugTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 320, (ctx) => {
    ctx.fillStyle = '#5c2730'
    ctx.fillRect(0, 0, 512, 320)
    // Border bands.
    ctx.fillStyle = '#3f1a21'
    ctx.fillRect(0, 0, 512, 22)
    ctx.fillRect(0, 298, 512, 22)
    ctx.fillRect(0, 0, 22, 320)
    ctx.fillRect(490, 0, 22, 320)
    ctx.strokeStyle = '#b08a52'
    ctx.lineWidth = 3
    ctx.strokeRect(30, 30, 452, 260)
    ctx.strokeStyle = 'rgba(232, 216, 178, 0.45)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(40, 40, 432, 240)
    // Medallions.
    const med = (cx: number, cy: number, s: number): void => {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(Math.PI / 4)
      ctx.fillStyle = 'rgba(63, 26, 33, 0.75)'
      ctx.fillRect(-s, -s, s * 2, s * 2)
      ctx.strokeStyle = 'rgba(176, 138, 82, 0.85)'
      ctx.lineWidth = 2.5
      ctx.strokeRect(-s + 4, -s + 4, s * 2 - 8, s * 2 - 8)
      ctx.restore()
      ctx.fillStyle = 'rgba(214, 190, 140, 0.7)'
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2 + Math.PI / 4
        ctx.beginPath()
        ctx.ellipse(cx + Math.cos(a) * s * 0.75, cy + Math.sin(a) * s * 0.75, s * 0.36, s * 0.18, a, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = '#b08a52'
      ctx.beginPath()
      ctx.arc(cx, cy, s * 0.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#3f1a21'
      ctx.beginPath()
      ctx.arc(cx, cy, s * 0.13, 0, Math.PI * 2)
      ctx.fill()
    }
    med(128, 160, 46)
    med(256, 160, 52)
    med(384, 160, 46)
    // Small corner diamonds.
    for (const [cx, cy] of [
      [64, 58],
      [448, 58],
      [64, 262],
      [448, 262],
    ] as const) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(Math.PI / 4)
      ctx.fillStyle = 'rgba(176, 138, 82, 0.8)'
      ctx.fillRect(-10, -10, 20, 20)
      ctx.fillStyle = '#5c2730'
      ctx.fillRect(-4, -4, 8, 8)
      ctx.restore()
    }
    // Worn patches.
    ctx.fillStyle = 'rgba(20, 8, 10, 0.16)'
    for (let i = 0; i < 12; i += 1) {
      ctx.beginPath()
      ctx.ellipse(40 + ((i * 97) % 432), 50 + ((i * 61) % 220), 26 + (i % 3) * 12, 8, i * 0.4, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

/** Fitzroy Street from the front window, early afternoon. */
function streetTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 384, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 210)
    sky.addColorStop(0, '#cfdfe6')
    sky.addColorStop(0.6, '#efe6cf')
    sky.addColorStop(1, '#f8e2bb')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 512, 384)

    // Across-the-street terraces.
    ctx.fillStyle = '#c9b592'
    ctx.fillRect(0, 118, 122, 172)
    ctx.fillStyle = '#b98a70'
    ctx.fillRect(122, 102, 108, 188)
    ctx.fillStyle = '#8f9c86'
    ctx.fillRect(230, 130, 132, 160)
    ctx.fillStyle = '#d2c5aa'
    ctx.fillRect(362, 110, 150, 180)
    ctx.fillStyle = '#7d6d58'
    ctx.fillRect(0, 114, 122, 8)
    ctx.fillRect(122, 98, 108, 8)
    ctx.fillRect(230, 126, 132, 8)
    ctx.fillRect(362, 106, 150, 8)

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
    window(136, 130, 28, 46)
    window(188, 130, 28, 46)
    window(246, 156, 28, 44)
    window(300, 156, 28, 44)
    window(380, 136, 30, 48)
    window(434, 136, 30, 48)
    window(480, 136, 24, 48)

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
    awning(8, 114, 222, '#6e2229')
    awning(128, 224, 214, '#2f4a3b')
    awning(236, 356, 226, '#7a3a26')
    awning(368, 504, 218, '#3a4a5e')

    ctx.fillStyle = '#1f2a2c'
    ctx.fillRect(16, 250, 86, 36)
    ctx.fillRect(134, 242, 80, 44)
    ctx.fillRect(246, 254, 98, 32)
    ctx.fillRect(378, 246, 112, 40)
    ctx.fillStyle = 'rgba(220, 200, 160, 0.5)'
    ctx.fillRect(24, 256, 20, 22)
    ctx.fillRect(146, 248, 18, 30)
    ctx.fillRect(264, 260, 24, 18)
    ctx.fillRect(398, 252, 26, 26)

    // Footpath and road.
    ctx.fillStyle = '#bbb3a2'
    ctx.fillRect(0, 286, 512, 38)
    ctx.fillStyle = 'rgba(70, 62, 52, 0.2)'
    for (let x = 0; x < 512; x += 48) {
      ctx.fillRect(x, 286, 2, 38)
    }
    ctx.fillStyle = '#847f76'
    ctx.fillRect(0, 322, 512, 8)
    ctx.fillStyle = '#56585c'
    ctx.fillRect(0, 330, 512, 54)
    ctx.strokeStyle = 'rgba(235, 230, 210, 0.35)'
    ctx.lineWidth = 2
    ctx.setLineDash([22, 18])
    ctx.beginPath()
    ctx.moveTo(0, 358)
    ctx.lineTo(512, 358)
    ctx.stroke()
    ctx.setLineDash([])

    // A parked 1970s sedan on the far kerb.
    ctx.fillStyle = '#7c8a91'
    ctx.beginPath()
    ctx.moveTo(164, 316)
    ctx.lineTo(178, 296)
    ctx.lineTo(236, 296)
    ctx.lineTo(254, 316)
    ctx.lineTo(254, 332)
    ctx.lineTo(164, 332)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#46545c'
    ctx.fillRect(180, 299, 22, 14)
    ctx.fillRect(208, 299, 22, 14)
    ctx.fillStyle = '#1c1d1f'
    ctx.beginPath()
    ctx.arc(186, 332, 9, 0, Math.PI * 2)
    ctx.arc(234, 332, 9, 0, Math.PI * 2)
    ctx.fill()
    // A tram pole and overhead wire.
    ctx.fillStyle = '#5c5a55'
    ctx.fillRect(486, 70, 4, 250)
    ctx.fillRect(352, 70, 4, 250)
    ctx.strokeStyle = 'rgba(50, 48, 45, 0.55)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(0, 78)
    ctx.lineTo(512, 74)
    ctx.stroke()
  })
}

/** Open guest register on the desk. */
function registerTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = '#ebe2ca'
    ctx.fillRect(0, 0, 512, 256)
    // Gutter shadow.
    const gutter = ctx.createLinearGradient(236, 0, 276, 0)
    gutter.addColorStop(0, 'rgba(90, 72, 48, 0.04)')
    gutter.addColorStop(0.5, 'rgba(70, 55, 36, 0.4)')
    gutter.addColorStop(1, 'rgba(90, 72, 48, 0.04)')
    ctx.fillStyle = gutter
    ctx.fillRect(236, 0, 40, 256)
    // Ruled lines.
    ctx.strokeStyle = 'rgba(110, 128, 140, 0.35)'
    ctx.lineWidth = 1
    for (let y = 56; y < 238; y += 30) {
      ctx.beginPath()
      ctx.moveTo(18, y)
      ctx.lineTo(236, y)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(278, y)
      ctx.lineTo(494, y)
      ctx.stroke()
    }
    ctx.fillStyle = '#4b4032'
    ctx.font = '700 17px Georgia, serif'
    ctx.fillText('GUESTS', 22, 34)
    ctx.fillText('ROOM', 22, 52)
    ctx.fillText('NAME', 108, 52)
    ctx.fillText('PAID', 190, 52)
    const rows: Array<[string, string, string]> = [
      ['1A', 'Crystal', 'paid'],
      ['2', 'Ellis', 'paid'],
      ['3', '—', ''],
      ['4', 'M.', 'cash'],
      ['5', 'Brennan', 'paid'],
      ['6', '—', ''],
    ]
    ctx.fillStyle = '#2c3540'
    ctx.font = 'italic 21px Georgia, serif'
    rows.forEach((row, i) => {
      const y = 78 + i * 30
      ctx.fillText(row[0], 26, y)
      ctx.fillText(row[1], 100, y)
      ctx.font = 'italic 16px Georgia, serif'
      ctx.fillText(row[2], 192, y + 1)
      ctx.font = 'italic 21px Georgia, serif'
    })
    ctx.fillStyle = '#4b4032'
    ctx.font = '700 15px Georgia, serif'
    ctx.fillText('TERMS', 282, 40)
    ctx.font = 'italic 16px Georgia, serif'
    ctx.fillStyle = '#3c4650'
    ctx.fillText('Weekly in advance.', 282, 78)
    ctx.fillText('No refunds.', 282, 108)
    ctx.fillText('Visitors sign in.', 282, 138)
    ctx.fillText('Keys at the desk.', 282, 168)
    ctx.strokeStyle = 'rgba(70, 60, 44, 0.3)'
    ctx.strokeRect(6, 6, 500, 244)
  })
}

/** Rosie's rent book. */
function ledgerTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 320, (ctx) => {
    ctx.fillStyle = '#e7dcc2'
    ctx.fillRect(0, 0, 512, 320)
    ctx.strokeStyle = 'rgba(110, 128, 140, 0.3)'
    ctx.lineWidth = 1
    for (let y = 76; y < 300; y += 34) {
      ctx.beginPath()
      ctx.moveTo(20, y)
      ctx.lineTo(492, y)
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(84, 66, 44, 0.4)'
    ctx.strokeRect(10, 10, 492, 300)
    ctx.fillStyle = '#3d3326'
    ctx.font = '700 26px Georgia, serif'
    ctx.fillText('RENT BOOK', 26, 50)
    ctx.font = '700 15px Georgia, serif'
    ctx.fillText('ROOM', 28, 70)
    ctx.fillText('NAME', 104, 70)
    ctx.fillText('PAID BY', 236, 70)
    const rows: Array<[string, string, string, string]> = [
      ['1A', 'Crystal', 'Sterling & Co.', '#1f3f75'],
      ['2', 'Ellis', 'cash', '#3b3b3b'],
      ['4', 'M.', 'cash', '#3b3b3b'],
      ['5', 'Brennan', 'cheque', '#3b3b3b'],
      ['7', 'Nguyen', 'cash', '#3b3b3b'],
    ]
    rows.forEach((row, i) => {
      const y = 100 + i * 34
      ctx.fillStyle = '#2f3742'
      ctx.font = 'italic 21px Georgia, serif'
      ctx.fillText(row[0], 30, y)
      ctx.fillText(row[1], 100, y)
      ctx.fillStyle = row[3]
      ctx.font = 'italic 21px Georgia, serif'
      ctx.fillText(row[2], 234, y)
    })
    ctx.strokeStyle = '#1f3f75'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(234, 106)
    ctx.lineTo(404, 104)
    ctx.stroke()
    ctx.fillStyle = '#7a2a26'
    ctx.font = 'italic 17px Georgia, serif'
    ctx.fillText('pd to end of month', 300, 212)
  })
}

/** Key rack: pigeonholes, numbered brass tags and keys on hooks. */
function keyRackTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 288, (ctx) => {
    ctx.fillStyle = '#4a3626'
    ctx.fillRect(0, 0, 512, 288)
    // Frame bevel.
    ctx.strokeStyle = '#2c1e12'
    ctx.lineWidth = 10
    ctx.strokeRect(5, 5, 502, 278)
    ctx.strokeStyle = 'rgba(255, 220, 170, 0.12)'
    ctx.lineWidth = 2
    ctx.strokeRect(12, 12, 488, 264)

    const labels = ['1A', '2', '3', '4', '5', '6', '7', '8', '9']
    const cols = 5
    const cw = 92
    const ch = 108
    for (let i = 0; i < labels.length; i += 1) {
      const row = Math.floor(i / cols)
      const col = i % cols
      const cx = 26 + col * cw
      const cy = 24 + row * ch
      // Pigeonhole recess.
      ctx.fillStyle = '#1d140d'
      ctx.fillRect(cx, cy, 82, 92)
      ctx.fillStyle = 'rgba(80, 54, 32, 0.45)'
      ctx.fillRect(cx, cy, 82, 8)
      ctx.fillStyle = '#3c2a1b'
      ctx.fillRect(cx + 82, cy, 6, 92)
      // Brass number tag.
      ctx.fillStyle = '#b48a46'
      ctx.fillRect(cx + 22, cy + 6, 38, 22)
      ctx.fillStyle = '#2a1f12'
      ctx.font = '700 16px Georgia, serif'
      ctx.textAlign = 'center'
      ctx.fillText(labels[i]!, cx + 41, cy + 23)
      ctx.textAlign = 'left'
      // Hook and key (1A's hook is bare).
      ctx.strokeStyle = '#8a7a62'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(cx + 41, cy + 34)
      ctx.lineTo(cx + 41, cy + 44)
      ctx.stroke()
      if (labels[i] === '1A') {
        ctx.fillStyle = 'rgba(230, 220, 200, 0.75)'
        ctx.font = 'italic 12px Georgia, serif'
        ctx.textAlign = 'center'
        ctx.fillText('key out', cx + 41, cy + 64)
        ctx.textAlign = 'left'
        continue
      }
      // Key shaft and bow.
      ctx.fillStyle = '#c9a85a'
      ctx.fillRect(cx + 38, cy + 46, 6, 26)
      ctx.fillRect(cx + 44, cy + 64, 8, 4)
      ctx.fillRect(cx + 44, cy + 70, 6, 4)
      ctx.beginPath()
      ctx.arc(cx + 41, cy + 46, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#1d140d'
      ctx.beginPath()
      ctx.arc(cx + 41, cy + 46, 3.5, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

/** Carved lodge sign above the stairs. */
function lodgeSignTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 152, (ctx) => {
    ctx.fillStyle = '#24382d'
    ctx.fillRect(0, 0, 512, 152)
    ctx.strokeStyle = '#c9a85a'
    ctx.lineWidth = 4
    ctx.strokeRect(10, 10, 492, 132)
    ctx.strokeStyle = 'rgba(201, 168, 90, 0.45)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(18, 18, 476, 116)
    ctx.fillStyle = '#e2c27a'
    ctx.font = 'italic 700 58px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.fillText('Paradise Lodge', 256, 84)
    ctx.font = '600 17px Georgia, serif'
    ctx.fillStyle = 'rgba(226, 194, 122, 0.85)'
    ctx.fillText('F I T Z R O Y   S T R E E T', 256, 118)
    ctx.textAlign = 'left'
  })
}

/** Small brass plaque, e.g. the room number at the top of the stairs. */
function plaqueTexture(text: string): THREE.CanvasTexture {
  return canvasTexture(128, 80, (ctx) => {
    ctx.fillStyle = '#2f2316'
    ctx.fillRect(0, 0, 128, 80)
    ctx.strokeStyle = '#b48a46'
    ctx.lineWidth = 5
    ctx.strokeRect(5, 5, 118, 70)
    ctx.fillStyle = '#e2c27a'
    ctx.font = '700 40px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 64, 44)
  })
}

/** Green board with gold leaf over the entrance door. */
function transomTexture(): THREE.CanvasTexture {
  return canvasTexture(384, 80, (ctx) => {
    ctx.fillStyle = '#1f3328'
    ctx.fillRect(0, 0, 384, 80)
    ctx.strokeStyle = '#c9a85a'
    ctx.lineWidth = 3
    ctx.strokeRect(6, 6, 372, 68)
    ctx.fillStyle = '#e2c27a'
    ctx.font = '600 26px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('THE PARADISE LODGE', 192, 42)
  })
}

/** Wall clock face, a few minutes short of two. */
function clockTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#efe7d2'
    ctx.fillRect(0, 0, 256, 256)
    ctx.strokeStyle = '#8e7c5c'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(128, 128, 114, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#3b3024'
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2
      const r0 = i % 3 === 0 ? 84 : 94
      ctx.strokeStyle = '#3b3024'
      ctx.lineWidth = i % 3 === 0 ? 6 : 3
      ctx.beginPath()
      ctx.moveTo(128 + Math.sin(a) * r0, 128 - Math.cos(a) * r0)
      ctx.lineTo(128 + Math.sin(a) * 106, 128 - Math.cos(a) * 106)
      ctx.stroke()
    }
    ctx.font = '700 30px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('12', 128, 48)
    ctx.fillText('3', 208, 130)
    ctx.fillText('6', 128, 212)
    ctx.fillText('9', 48, 130)
    // Hour hand at ten to two, minute hand on ten.
    const hand = (angle: number, length: number, width: number): void => {
      ctx.strokeStyle = '#2b2118'
      ctx.lineWidth = width
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(128, 128)
      ctx.lineTo(128 + Math.sin(angle) * length, 128 - Math.cos(angle) * length)
      ctx.stroke()
    }
    hand(((1 + 50 / 60) / 12) * Math.PI * 2, 54, 8)
    hand((50 / 60) * Math.PI * 2, 86, 5)
    ctx.fillStyle = '#b48a46'
    ctx.beginPath()
    ctx.arc(128, 128, 8, 0, Math.PI * 2)
    ctx.fill()
  })
}

/** Glimpse through the parlour doorway: table, lamp, window and curtain. */
function parlourTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 640, (ctx) => {
    const bg = ctx.createLinearGradient(0, 0, 0, 640)
    bg.addColorStop(0, '#2c2118')
    bg.addColorStop(0.55, '#4a3627')
    bg.addColorStop(1, '#3a2a1d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 256, 640)
    // Back wall in dusty rose.
    ctx.fillStyle = '#5a3a34'
    ctx.fillRect(28, 60, 200, 380)
    // Window with daylight and curtain.
    ctx.fillStyle = '#d9d2b8'
    ctx.fillRect(148, 120, 62, 150)
    ctx.fillStyle = '#e9e2c8'
    ctx.fillRect(153, 126, 52, 138)
    ctx.fillStyle = '#8a9ca0'
    ctx.fillRect(156, 130, 20, 60)
    ctx.fillStyle = '#f2e6c8'
    ctx.fillRect(178, 130, 24, 130)
    ctx.fillStyle = '#c7bda0'
    ctx.fillRect(176, 126, 4, 138)
    ctx.fillRect(153, 194, 52, 4)
    // Framed picture.
    ctx.fillStyle = '#b48a46'
    ctx.fillRect(64, 140, 54, 44)
    ctx.fillStyle = '#3d4c44'
    ctx.fillRect(70, 146, 42, 32)
    // Floor boards.
    ctx.fillStyle = '#3b2a1c'
    ctx.fillRect(0, 440, 256, 200)
    ctx.strokeStyle = 'rgba(20, 12, 6, 0.5)'
    ctx.lineWidth = 2
    for (let x = 20; x < 256; x += 34) {
      ctx.beginPath()
      ctx.moveTo(x, 440)
      ctx.lineTo(x - 10, 640)
      ctx.stroke()
    }
    // Table and lamp.
    ctx.fillStyle = '#5c3d25'
    ctx.beginPath()
    ctx.ellipse(100, 430, 78, 20, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#3a2515'
    ctx.fillRect(92, 444, 16, 90)
    ctx.fillRect(54, 528, 92, 10)
    // Lamp with warm glow.
    const glow = ctx.createRadialGradient(56, 360, 4, 56, 360, 70)
    glow.addColorStop(0, 'rgba(255, 214, 140, 0.85)')
    glow.addColorStop(0.5, 'rgba(255, 196, 110, 0.32)')
    glow.addColorStop(1, 'rgba(255, 196, 110, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 290, 130, 150)
    ctx.fillStyle = '#c9a85a'
    ctx.fillRect(53, 368, 4, 40)
    ctx.beginPath()
    ctx.arc(55, 408, 12, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f0cf92'
    ctx.beginPath()
    ctx.moveTo(36, 350)
    ctx.lineTo(76, 350)
    ctx.lineTo(66, 376)
    ctx.lineTo(46, 376)
    ctx.closePath()
    ctx.fill()
    // Chair silhouette.
    ctx.fillStyle = '#2b1c11'
    ctx.fillRect(150, 400, 10, 96)
    ctx.fillRect(162, 400, 44, 10)
    ctx.fillRect(196, 400, 10, 96)
    // Vignette at the edges.
    const dark = ctx.createLinearGradient(0, 0, 0, 640)
    dark.addColorStop(0, 'rgba(12, 8, 5, 0.72)')
    dark.addColorStop(0.16, 'rgba(12, 8, 5, 0)')
    dark.addColorStop(0.88, 'rgba(12, 8, 5, 0)')
    dark.addColorStop(1, 'rgba(12, 8, 5, 0.5)')
    ctx.fillStyle = dark
    ctx.fillRect(0, 0, 256, 640)
  })
}

/** Small framed landscape for the hall wall. */
function paintingTexture(kind: 'bay' | 'hills'): THREE.CanvasTexture {
  return canvasTexture(256, 192, (ctx) => {
    if (kind === 'bay') {
      const sky = ctx.createLinearGradient(0, 0, 0, 110)
      sky.addColorStop(0, '#d9d3bb')
      sky.addColorStop(1, '#f0d9ad')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, 256, 192)
      ctx.fillStyle = '#6d8e96'
      ctx.fillRect(0, 104, 256, 58)
      ctx.fillStyle = '#49656d'
      ctx.fillRect(0, 128, 256, 34)
      ctx.fillStyle = 'rgba(240, 228, 200, 0.35)'
      for (let i = 0; i < 8; i += 1) {
        ctx.fillRect(14 + i * 30, 114 + (i % 3) * 8, 18, 2)
      }
      // Pier and boat.
      ctx.fillStyle = '#4c3a28'
      ctx.fillRect(150, 96, 8, 70)
      ctx.fillRect(182, 104, 6, 58)
      ctx.fillRect(142, 98, 54, 6)
      ctx.fillStyle = '#efe7d2'
      ctx.beginPath()
      ctx.moveTo(48, 118)
      ctx.lineTo(92, 118)
      ctx.lineTo(84, 130)
      ctx.lineTo(54, 130)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#c9b48a'
      ctx.beginPath()
      ctx.moveTo(68, 118)
      ctx.lineTo(68, 84)
      ctx.lineTo(86, 112)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#6a5c44'
      ctx.fillRect(0, 162, 256, 30)
      ctx.fillStyle = '#51462f'
      ctx.fillRect(0, 156, 256, 8)
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, 120)
      sky.addColorStop(0, '#d7d0b6')
      sky.addColorStop(1, '#e7cfa4')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, 256, 192)
      ctx.fillStyle = '#8a8f72'
      ctx.beginPath()
      ctx.moveTo(0, 130)
      ctx.lineTo(70, 78)
      ctx.lineTo(140, 122)
      ctx.lineTo(206, 70)
      ctx.lineTo(256, 110)
      ctx.lineTo(256, 192)
      ctx.lineTo(0, 192)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#69705a'
      ctx.beginPath()
      ctx.moveTo(0, 160)
      ctx.lineTo(90, 118)
      ctx.lineTo(180, 154)
      ctx.lineTo(256, 126)
      ctx.lineTo(256, 192)
      ctx.lineTo(0, 192)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#4a4433'
      for (let i = 0; i < 5; i += 1) {
        ctx.beginPath()
        ctx.ellipse(34 + i * 48, 150 + (i % 2) * 14, 14, 24, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // Aged varnish.
    ctx.fillStyle = 'rgba(92, 66, 30, 0.12)'
    ctx.fillRect(0, 0, 256, 192)
  })
}

/** Sheer lace curtain panel with a scalloped hem. */
function laceTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(128, 320, (ctx) => {
    ctx.clearRect(0, 0, 128, 320)
    ctx.fillStyle = 'rgba(244, 239, 224, 0.86)'
    ctx.beginPath()
    ctx.moveTo(4, 0)
    ctx.lineTo(124, 0)
    ctx.lineTo(124, 300)
    for (let x = 124; x > 4; x -= 16) {
      ctx.quadraticCurveTo(x - 8, 326, x - 16, 300)
    }
    ctx.closePath()
    ctx.fill()
    // Fold shading.
    for (let x = 12; x < 128; x += 20) {
      const g = ctx.createLinearGradient(x, 0, x + 18, 0)
      g.addColorStop(0, 'rgba(180, 168, 140, 0.22)')
      g.addColorStop(0.5, 'rgba(255, 252, 240, 0.18)')
      g.addColorStop(1, 'rgba(180, 168, 140, 0.18)')
      ctx.fillStyle = g
      ctx.fillRect(x, 0, 18, 300)
    }
    // Lace motif rows.
    ctx.fillStyle = 'rgba(255, 252, 240, 0.55)'
    for (let row = 0; row < 6; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const cx = 18 + col * 31 + (row % 2) * 15
        const cy = 26 + row * 48
        ctx.beginPath()
        ctx.arc(cx, cy, 4.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.arc(cx - 7, cy + 6, 2.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.arc(cx + 7, cy + 6, 2.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  })
  return tex
}

export function buildParadiseLodge(): ParadiseLodge {
  const group = new THREE.Group()
  group.name = 'paradise-lodge'
  const solids: THREE.Box3[] = []
  const floors: WalkableRegion[] = []

  // --- Materials ---

  const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodFloorTexture(), roughness: 0.72 })
  const wall = new THREE.MeshStandardMaterial({ color: 0xffffff, map: wallpaperTexture(), roughness: 0.94 })
  const wainscot = mat(LODGE.wainscot, 0.86)
  const trim = mat(LODGE.trim, 0.8)
  const timber = mat(LODGE.timber, 0.76)
  const timberDark = mat(LODGE.timberDark, 0.74)
  const deskTop = mat(LODGE.deskTop, 0.56)
  const brass = mat(LODGE.brass, 0.38, 0.62)
  const black = mat(LODGE.black, 0.66)
  const green = mat(LODGE.green, 0.8)
  const cream = mat(LODGE.cream, 0.9)
  const leather = mat(LODGE.leather, 0.78)
  const leatherDark = mat(LODGE.leatherDark, 0.8)
  const plantMat = mat(LODGE.plant, 0.88)
  const potMat = mat(LODGE.pot, 0.82)
  const maroon = mat(LODGE.maroon, 0.94)
  const olive = mat(LODGE.olive, 0.94)
  const brassDark = mat(0x8a6a34, 0.5, 0.5)
  const glassMat = new THREE.MeshStandardMaterial({
    color: LODGE.glass,
    roughness: 0.2,
    metalness: 0.08,
    transparent: true,
    opacity: 0.42,
  })
  const paperMat = mat(LODGE.paper, 0.92)

  // --- Room shell ---

  slab(group, floorMat, X0, X1, -0.12, 0, Z0, Z1).receiveShadow = true
  walk(floors, 'floorboard', X0 + 0.35, X1 - 0.35, Z0 + 0.35, Z1 - 0.35, 0)

  // Back wall: striped wallpaper above a dark timber dado.
  slab(group, wall, X0, X1, 1.02, H, ZI, Z1)
  slab(group, wainscot, X0, X1, 0, 1.02, ZI - 0.01, ZI + 0.03)
  slab(group, trim, X0, X1, 0.99, 1.06, ZI - 0.045, ZI + 0.04)
  slab(group, trim, X0, X1, 0, 0.14, ZI - 0.04, ZI)
  for (let x = X0 + 0.9; x < X1 - 0.5; x += 1.15) {
    slab(group, timberDark, x - 0.02, x + 0.02, 0.14, 0.99, ZI - 0.03, ZI - 0.005)
  }
  solids.push(aabb(X0, X1, 0, H, ZI, Z1))

  // Side walls.
  slab(group, wall, X0, X0 + WALL, 1.02, H, Z0, Z1)
  slab(group, wainscot, X0 + WALL - 0.03, X0 + WALL + 0.01, 0, 1.02, Z0, Z1)
  slab(group, trim, X0 + WALL - 0.045, X0 + WALL + 0.04, 0.99, 1.06, Z0, Z1)
  slab(group, trim, X0 + WALL, X0 + WALL + 0.04, 0, 0.14, Z0, Z1)
  solids.push(aabb(X0, X0 + WALL, 0, H, Z0, Z1))

  slab(group, wall, X1 - WALL, X1, 1.02, H, Z0, Z1)
  slab(group, wainscot, X1 - WALL - 0.01, X1 - WALL + 0.03, 0, 1.02, Z0, Z1)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL + 0.045, 0.99, 1.06, Z0, Z1)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL, 0, 0.14, Z0, Z1)
  solids.push(aabb(X1 - WALL, X1, 0, H, Z0, Z1))

  // Front edge trim.
  slab(group, trim, X0, X1, -0.1, -0.02, Z0 - 0.04, Z0 + 0.04)

  // --- Entrance door on the left wall, shut, with frosted glass ---

  const door = new THREE.Group()
  door.name = 'pl-door'
  group.add(door)
  slab(door, trim, X1 - WALL - 0.05, X1 - WALL + 0.02, 0, 2.26, -1.27, -1.15)
  slab(door, trim, X1 - WALL - 0.05, X1 - WALL + 0.02, 0, 2.26, 0.05, 0.17)
  slab(door, trim, X1 - WALL - 0.05, X1 - WALL + 0.02, 2.12, 2.26, -1.27, 0.17)
  slab(door, green, X1 - WALL - 0.035, X1 - WALL, 0.02, 2.12, -1.13, 0.03)
  slab(door, mat(0x243c2f, 0.82), X1 - WALL - 0.045, X1 - WALL - 0.035, 0.16, 0.94, -0.98, -0.12)
  slab(door, glassMat, X1 - WALL - 0.05, X1 - WALL - 0.035, 1.12, 1.94, -0.98, -0.12)
  slab(door, timberDark, X1 - WALL - 0.06, X1 - WALL - 0.04, 1.12, 1.94, -0.57, -0.53)
  slab(door, timberDark, X1 - WALL - 0.06, X1 - WALL - 0.04, 1.5, 1.54, -0.98, -0.12)
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), brass)
  knob.position.set(X1 - WALL - 0.065, 1.0, -0.06)
  knob.castShadow = true
  door.add(knob)
  slab(door, brass, X1 - WALL - 0.06, X1 - WALL - 0.035, 0.9, 1.1, -0.1, -0.02)
  // Sign over the door, facing into the hall.
  const transom = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 0.21),
    new THREE.MeshBasicMaterial({ map: transomTexture(), toneMapped: false }),
  )
  transom.position.set(X1 - WALL - 0.045, 2.46, -0.55)
  transom.rotation.y = -Math.PI / 2
  door.add(transom)
  // Doormat inside the door.
  slab(door, mat(0x3a2a1c, 0.96), 4.35, 5.06, 0.001, 0.022, -1.0, -0.1)
  slab(door, mat(0x2c1f14, 0.96), 4.45, 4.96, 0.022, 0.026, -0.9, -0.2)

  // --- Staircase along the back-left, rising toward the left wall ---

  const stairsGroup = new THREE.Group()
  stairsGroup.name = 'pl-stairs'
  group.add(stairsGroup)
  const SX0 = 1.45
  const RUN = 0.27
  const RISE = 0.155
  const STEPS = 13
  const SZ0 = 2.52
  const SZ1 = 3.58
  for (let i = 0; i < STEPS; i += 1) {
    const x0 = SX0 + i * RUN
    const x1 = x0 + RUN
    const top = (i + 1) * RISE
    slab(stairsGroup, timberDark, x0, x1, 0, top, SZ0, SZ1)
    slab(stairsGroup, timber, x0 - 0.015, x1 + 0.015, top - 0.03, top, SZ0 - 0.02, SZ1 + 0.02)
  }
  const stairLen = Math.hypot(STEPS * RUN, STEPS * RISE)
  const stairAngle = Math.atan2(RISE, RUN)
  const stairMidX = SX0 + (STEPS * RUN) / 2
  const stairMidY = (STEPS * RISE) / 2
  const stringer = new THREE.Mesh(new THREE.BoxGeometry(stairLen + 0.1, 0.24, 0.07), timberDark)
  stringer.position.set(stairMidX, stairMidY - 0.02, SZ0 - 0.04)
  stringer.rotation.z = stairAngle
  stringer.castShadow = true
  stringer.receiveShadow = true
  stairsGroup.add(stringer)
  const railY = (x: number): number => stairMidY + (x - stairMidX) * Math.tan(stairAngle) + 0.96
  const rail = new THREE.Mesh(new THREE.BoxGeometry(stairLen + 0.16, 0.075, 0.1), timber)
  rail.position.set(stairMidX, stairMidY + 0.96, SZ0 - 0.08)
  rail.rotation.z = stairAngle
  rail.castShadow = true
  stairsGroup.add(rail)
  // Balusters.
  for (let i = 0; i < 8; i += 1) {
    const bx = SX0 + 0.2 + i * 0.43
    const stepIndex = Math.min(STEPS - 1, Math.max(0, Math.floor((bx - SX0) / RUN)))
    const baseY = (stepIndex + 1) * RISE
    const topY = railY(bx) - 0.04
    const h = Math.max(0.1, topY - baseY)
    const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, h, 8), timberDark)
    bal.position.set(bx, baseY + h / 2, SZ0 - 0.085)
    bal.castShadow = true
    stairsGroup.add(bal)
  }
  // Newel posts with brass ball caps.
  const addNewel = (x: number, height: number): void => {
    slab(stairsGroup, timberDark, x - 0.075, x + 0.075, 0, height, SZ0 - 0.155, SZ0 - 0.005)
    slab(stairsGroup, timber, x - 0.095, x + 0.095, height - 0.07, height, SZ0 - 0.175, SZ0 + 0.015)
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), brass)
    cap.position.set(x, height + 0.07, SZ0 - 0.08)
    cap.castShadow = true
    stairsGroup.add(cap)
  }
  addNewel(SX0 - 0.08, 1.14)
  addNewel(SX0 + STEPS * RUN + 0.06, 2.94)
  solids.push(aabb(SX0 - 0.12, X1 - WALL, 0, 2.95, SZ0 - 0.18, ZI))

  // Carved sign above the stairs and the 1A plaque at the top.
  slab(group, timberDark, 2.02, 3.98, 2.64, 3.12, ZI - 0.062, ZI)
  slab(group, brassDark, 2.07, 3.93, 2.68, 2.72, ZI - 0.068, ZI - 0.06)
  const lodgeSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.86, 0.44),
    new THREE.MeshBasicMaterial({ map: lodgeSignTexture(), toneMapped: false }),
  )
  lodgeSign.position.set(3.0, 2.88, ZI - 0.074)
  lodgeSign.rotation.y = Math.PI
  group.add(lodgeSign)
  slab(group, timberDark, 4.46, 4.78, 2.6, 2.82, ZI - 0.05, ZI)
  const plaque1A = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.16),
    new THREE.MeshBasicMaterial({ map: plaqueTexture('1A'), toneMapped: false }),
  )
  plaque1A.position.set(4.62, 2.71, ZI - 0.056)
  plaque1A.rotation.y = Math.PI
  group.add(plaque1A)

  // --- Reception desk across the back centre ---

  const reception = new THREE.Group()
  reception.name = 'pl-reception'
  group.add(reception)
  const DX0 = -1.64
  const DX1 = 1.04
  const DTOP = 1.08
  slab(reception, timber, DX0, DX1, 0.1, DTOP - 0.07, 2.42, 3.24)
  slab(reception, deskTop, DX0 - 0.18, DX1 + 0.18, DTOP - 0.07, DTOP, 2.26, 3.32)
  slab(reception, timberDark, DX0 - 0.2, DX1 + 0.2, DTOP - 0.13, DTOP - 0.065, 2.22, 2.28)
  slab(reception, timberDark, DX0 - 0.06, DX1 + 0.06, 0, 0.14, 2.36, 3.28)
  // Raised front panels.
  const panelCount = 5
  for (let i = 0; i < panelCount; i += 1) {
    const px0 = DX0 + 0.1 + (i * (DX1 - DX0 - 0.2)) / panelCount
    const px1 = px0 + (DX1 - DX0 - 0.2) / panelCount - 0.08
    slab(reception, timberDark, px0, px1, 0.17, 0.94, 2.4, 2.43)
    slab(reception, timber, px0 + 0.05, px1 - 0.05, 0.23, 0.88, 2.385, 2.4)
  }
  // Brass edge strip under the counter top.
  slab(reception, brass, DX0 - 0.02, DX1 + 0.02, 0.955, 0.985, 2.4, 2.45)
  solids.push(aabb(DX0 - 0.18, DX1 + 0.18, 0, DTOP, 2.24, 3.32))

  // Desk lamp, brass bell and black rotary phone.
  const deskLamp = new THREE.Group()
  deskLamp.position.set(-1.46, DTOP, 2.74)
  reception.add(deskLamp)
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.035, 16), brass)
  lampBase.position.y = 0.018
  lampBase.castShadow = true
  deskLamp.add(lampBase)
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.3, 10), brass)
  lampStem.position.y = 0.18
  deskLamp.add(lampStem)
  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.17, 0.18, 16, 1, false),
    new THREE.MeshStandardMaterial({ color: LODGE.green, roughness: 0.6, emissive: 0x1c3a28, emissiveIntensity: 0.55 }),
  )
  lampShade.position.y = 0.36
  lampShade.castShadow = true
  deskLamp.add(lampShade)
  const lampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe3ae, toneMapped: false }),
  )
  lampBulb.position.y = 0.29
  deskLamp.add(lampBulb)
  const deskLampLight = new THREE.PointLight(0xffcf8a, 0.55, 2.6, 2)
  deskLampLight.position.set(-1.46, DTOP + 0.32, 2.6)
  group.add(deskLampLight)

  const bell = new THREE.Group()
  bell.position.set(0.2, DTOP, 2.46)
  reception.add(bell)
  const bellDome = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.078, 0.045, 18), brass)
  bellDome.position.y = 0.024
  bellDome.castShadow = true
  bell.add(bellDome)
  const bellStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.035, 8), brass)
  bellStem.position.y = 0.06
  bell.add(bellStem)
  const bellKnob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), brass)
  bellKnob.position.y = 0.085
  bell.add(bellKnob)
  const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.014, 18), black)
  bellBase.position.y = 0.007
  bell.add(bellBase)

  const phone = new THREE.Group()
  phone.position.set(0.64, DTOP, 2.68)
  phone.rotation.y = -0.25
  reception.add(phone)
  slab(phone, black, -0.12, 0.12, 0, 0.07, -0.11, 0.1)
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.012, 18), cream)
  dial.position.set(0.0, 0.076, 0.035)
  phone.add(dial)
  const dialCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.014, 12), black)
  dialCenter.position.set(0.0, 0.078, 0.035)
  phone.add(dialCenter)
  const handset = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.25, 10), black)
  handset.rotation.x = Math.PI / 2
  handset.position.set(-0.01, 0.1, -0.02)
  handset.castShadow = true
  phone.add(handset)
  for (const hz of [-0.13, 0.1]) {
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), black)
    cup.scale.set(1.2, 0.62, 1)
    cup.position.set(-0.01, 0.088, hz)
    phone.add(cup)
  }

  // Guest register on the desk.
  const registerGroup = new THREE.Group()
  registerGroup.name = 'pl-register'
  group.add(registerGroup)
  slab(registerGroup, leatherDark, -1.38, -0.72, DTOP, DTOP + 0.035, 2.38, 2.84)
  const registerPage = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.42),
    new THREE.MeshStandardMaterial({ map: registerTexture(), roughness: 0.9 }),
  )
  registerPage.rotation.x = -Math.PI / 2
  registerPage.position.set(-1.05, DTOP + 0.038, 2.61)
  registerGroup.add(registerPage)
  slab(registerGroup, mat(0x7a2a26, 0.85), -1.04, -0.98, DTOP + 0.038, DTOP + 0.043, 2.8, 2.88)

  // Rent ledger on the desk.
  const ledgerGroup = new THREE.Group()
  ledgerGroup.name = 'pl-ledger'
  group.add(ledgerGroup)
  slab(ledgerGroup, leatherDark, -0.6, -0.1, DTOP, DTOP + 0.045, 2.4, 2.82)
  const ledgerPage = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.38),
    new THREE.MeshStandardMaterial({ map: ledgerTexture(), roughness: 0.9 }),
  )
  ledgerPage.rotation.x = -Math.PI / 2
  ledgerPage.position.set(-0.35, DTOP + 0.048, 2.61)
  ledgerGroup.add(ledgerPage)

  // --- Key rack on the back wall behind the desk ---

  const keysGroup = new THREE.Group()
  keysGroup.name = 'pl-keys'
  group.add(keysGroup)
  slab(keysGroup, timberDark, -1.4, 1.0, 1.44, 2.78, ZI - 0.075, ZI)
  slab(keysGroup, timber, -1.34, 0.94, 1.5, 2.72, ZI - 0.09, ZI - 0.07)
  const keyRack = new THREE.Mesh(
    new THREE.PlaneGeometry(2.24, 1.2),
    new THREE.MeshBasicMaterial({ map: keyRackTexture(), toneMapped: false }),
  )
  keyRack.position.set(-0.2, 2.11, ZI - 0.096)
  keyRack.rotation.y = Math.PI
  keysGroup.add(keyRack)
  // A few brass hooks along the bottom rail.
  for (let i = 0; i < 5; i += 1) {
    const hook = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), brass)
    hook.position.set(-1.05 + i * 0.44, 1.44, ZI - 0.1)
    keysGroup.add(hook)
  }

  // --- Front window with lace curtains, on the back wall right of the desk ---

  const windowGroup = new THREE.Group()
  windowGroup.name = 'pl-window'
  group.add(windowGroup)
  const WX0 = -3.95
  const WX1 = -2.1
  const WY0 = 1.22
  const WY1 = 2.72
  const WZ = ZI - 0.02
  const streetPane = new THREE.Mesh(
    new THREE.PlaneGeometry(WX1 - WX0 - 0.1, WY1 - WY0 - 0.1),
    new THREE.MeshBasicMaterial({ map: streetTexture(), toneMapped: false }),
  )
  streetPane.position.set((WX0 + WX1) / 2, (WY0 + WY1) / 2, WZ)
  streetPane.rotation.y = Math.PI
  windowGroup.add(streetPane)
  slab(windowGroup, trim, WX0 - 0.09, WX0, WY0 - 0.06, WY1 + 0.09, WZ - 0.08, WZ + 0.02)
  slab(windowGroup, trim, WX1, WX1 + 0.09, WY0 - 0.06, WY1 + 0.09, WZ - 0.08, WZ + 0.02)
  slab(windowGroup, trim, WX0, WX1, WY1, WY1 + 0.09, WZ - 0.08, WZ + 0.02)
  slab(windowGroup, trim, WX0, WX1, WY0 - 0.09, WY0, WZ - 0.08, WZ + 0.02)
  slab(windowGroup, timberDark, (WX0 + WX1) / 2 - 0.026, (WX0 + WX1) / 2 + 0.026, WY0, WY1, WZ - 0.06, WZ - 0.025)
  slab(windowGroup, timberDark, WX0, WX1, (WY0 + WY1) / 2 - 0.026, (WY0 + WY1) / 2 + 0.026, WZ - 0.06, WZ - 0.025)
  slab(windowGroup, trim, WX0 - 0.16, WX1 + 0.16, WY0 - 0.17, WY0 - 0.09, WZ - 0.2, WZ + 0.02)
  // Radiator under the sill.
  for (let i = 0; i < 9; i += 1) {
    slab(windowGroup, mat(0x8f9188, 0.65, 0.25), -3.72 + i * 0.15, -3.65 + i * 0.15, 0.24, 0.86, ZI - 0.13, ZI - 0.06)
  }
  slab(windowGroup, mat(0x7d7f76, 0.65, 0.25), -3.78, -2.34, 0.2, 0.24, ZI - 0.14, ZI - 0.05)
  // Curtain rod and finials.
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, WX1 - WX0 + 0.52, 10), brass)
  rod.rotation.z = Math.PI / 2
  rod.position.set((WX0 + WX1) / 2, WY1 + 0.16, WZ - 0.15)
  windowGroup.add(rod)
  for (const ex of [WX0 - 0.27, WX1 + 0.27]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), brass)
    finial.position.set(ex, WY1 + 0.16, WZ - 0.15)
    windowGroup.add(finial)
  }
  const laceMat = new THREE.MeshBasicMaterial({
    map: laceTexture(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
  const curtainGeo = new THREE.PlaneGeometry(0.62, 1.84)
  const curtainL = new THREE.Mesh(curtainGeo, laceMat)
  curtainL.position.set(WX0 + 0.21, (WY1 + 0.12 + WY0 - 0.24) / 2, WZ - 0.13)
  windowGroup.add(curtainL)
  const curtainR = new THREE.Mesh(curtainGeo, laceMat)
  curtainR.position.set(WX1 - 0.21, (WY1 + 0.12 + WY0 - 0.24) / 2, WZ - 0.13)
  curtainR.scale.x = -1
  windowGroup.add(curtainR)
  // Fern on the sill.
  const fernPot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.14, 12), potMat)
  fernPot.position.set(-2.95, WY0 - 0.02, WZ - 0.11)
  fernPot.castShadow = true
  windowGroup.add(fernPot)
  for (const [fx, fz, s] of [
    [-3.02, -0.1, 0.16],
    [-2.88, -0.06, 0.14],
    [-2.96, 0.02, 0.13],
  ] as const) {
    const frond = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), plantMat)
    frond.position.set(fx, WY0 + 0.14, WZ + fz)
    frond.scale.set(1.15, 0.72, 0.95)
    frond.castShadow = true
    windowGroup.add(frond)
  }

  // --- Parlour doorway at the right end of the back wall ---

  const parlourGroup = new THREE.Group()
  parlourGroup.name = 'pl-parlour'
  group.add(parlourGroup)
  const PX0 = -5.02
  const PX1 = -4.14
  const parlourView = new THREE.Mesh(
    new THREE.PlaneGeometry(PX1 - PX0, 2.12),
    new THREE.MeshBasicMaterial({ map: parlourTexture(), toneMapped: false }),
  )
  parlourView.position.set((PX0 + PX1) / 2, 1.06, ZI - 0.054)
  parlourView.rotation.y = Math.PI
  parlourGroup.add(parlourView)
  slab(parlourGroup, trim, PX0 - 0.1, PX0, 0, 2.3, ZI - 0.11, ZI + 0.01)
  slab(parlourGroup, trim, PX1, PX1 + 0.1, 0, 2.3, ZI - 0.11, ZI + 0.01)
  slab(parlourGroup, trim, PX0 - 0.1, PX1 + 0.1, 2.14, 2.3, ZI - 0.11, ZI + 0.01)
  slab(parlourGroup, timberDark, PX0 - 0.02, PX1 + 0.02, 0, 0.04, ZI - 0.12, ZI)

  // --- Wall clock above the key rack ---

  const clockGroup = new THREE.Group()
  clockGroup.name = 'pl-clock'
  group.add(clockGroup)
  const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.055, 28), timberDark)
  clockRim.rotation.x = Math.PI / 2
  clockRim.position.set(-0.2, 2.97, ZI - 0.03)
  clockRim.castShadow = true
  clockGroup.add(clockRim)
  const clockRimBrass = new THREE.Mesh(new THREE.TorusGeometry(0.176, 0.014, 8, 30), brass)
  clockRimBrass.position.set(-0.2, 2.97, ZI - 0.06)
  clockGroup.add(clockRimBrass)
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.164, 30),
    new THREE.MeshBasicMaterial({ map: clockTexture(), toneMapped: false }),
  )
  clockFace.position.set(-0.2, 2.97, ZI - 0.061)
  clockFace.rotation.y = Math.PI
  clockGroup.add(clockFace)

  // --- Framed landscape on the left wall above the palm ---

  const wallArt = new THREE.Group()
  wallArt.name = 'pl-wall-art'
  group.add(wallArt)
  const artX = X1 - WALL - 0.03
  slab(wallArt, timberDark, artX - 0.04, artX + 0.02, 1.76, 2.42, -2.42, -1.7)
  slab(wallArt, brassDark, artX - 0.055, artX - 0.038, 1.83, 1.86, -2.37, -1.75)
  slab(wallArt, brassDark, artX - 0.055, artX - 0.038, 2.32, 2.35, -2.37, -1.75)
  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.48),
    new THREE.MeshStandardMaterial({ map: paintingTexture('bay'), roughness: 0.85 }),
  )
  art.position.set(artX - 0.06, 2.09, -2.06)
  art.rotation.y = -Math.PI / 2
  wallArt.add(art)

  // A second smaller print between the key rack and the window.
  slab(group, timberDark, -1.95, -1.57, 1.64, 2.14, ZI - 0.055, ZI)
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.4),
    new THREE.MeshStandardMaterial({ map: paintingTexture('hills'), roughness: 0.85 }),
  )
  print.position.set(-1.76, 1.89, ZI - 0.066)
  print.rotation.y = Math.PI
  group.add(print)

  // --- Hall rug ---

  const rugMat = new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 0.96 })
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.6), rugMat)
  rug.rotation.x = -Math.PI / 2
  rug.position.set(0.5, 0.012, -0.75)
  rug.receiveShadow = true
  group.add(rug)

  // --- Armchairs and side table in the front right ---

  const seating = new THREE.Group()
  seating.name = 'pl-seating'
  group.add(seating)
  const addArmchair = (x: number, z: number, rotY: number, fabric: THREE.MeshStandardMaterial): void => {
    const chair = new THREE.Group()
    chair.position.set(x, 0, z)
    chair.rotation.y = rotY
    seating.add(chair)
    slab(chair, fabric, -0.39, 0.39, 0.12, 0.46, -0.36, 0.36)
    slab(chair, fabric, -0.3, 0.3, 0.46, 0.59, -0.22, 0.34)
    slab(chair, fabric, -0.39, 0.39, 0.44, 1.12, -0.38, -0.22)
    const backRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.78, 12), fabric)
    backRoll.rotation.z = Math.PI / 2
    backRoll.position.set(0, 1.12, -0.3)
    backRoll.castShadow = true
    chair.add(backRoll)
    for (const sx of [-0.42, 0.42]) {
      slab(chair, fabric, sx - 0.07, sx + 0.07, 0.46, 0.8, -0.34, 0.34)
      const armRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.68, 12), fabric)
      armRoll.rotation.x = Math.PI / 2
      armRoll.position.set(sx, 0.8, -0.01)
      armRoll.castShadow = true
      chair.add(armRoll)
    }
    for (const fx of [-0.34, 0.34]) {
      for (const fz of [-0.3, 0.3]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.12, 8), timberDark)
        foot.position.set(fx, 0.06, fz)
        chair.add(foot)
      }
    }
  }
  addArmchair(-4.0, -0.65, Math.PI / 2, maroon)
  addArmchair(-2.5, -0.65, -Math.PI / 2, olive)
  // Side table between the chairs.
  const sideTop = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.055, 20), deskTop)
  sideTop.position.set(-3.25, 0.56, -0.65)
  sideTop.castShadow = true
  sideTop.receiveShadow = true
  seating.add(sideTop)
  const sideStem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.5, 10), timberDark)
  sideStem.position.set(-3.25, 0.29, -0.65)
  sideStem.castShadow = true
  seating.add(sideStem)
  const sideFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.045, 16), timberDark)
  sideFoot.position.set(-3.25, 0.03, -0.65)
  seating.add(sideFoot)
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 14), cream)
  saucer.position.set(-3.15, 0.594, -0.6)
  seating.add(saucer)
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.06, 12), cream)
  cup.position.set(-3.15, 0.63, -0.6)
  cup.castShadow = true
  seating.add(cup)
  slab(seating, paperMat, -3.44, -3.22, 0.59, 0.605, -0.72, -0.55)
  slab(seating, mat(0xcfc5aa, 0.9), -3.42, -3.24, 0.605, 0.612, -0.71, -0.56)
  solids.push(aabb(-4.56, -2.08, 0, 1.14, -1.28, 0.02))

  // --- Potted palm in the front-left corner by the entrance ---

  const palm = new THREE.Group()
  palm.name = 'pl-palm'
  palm.position.set(4.72, 0, -2.3)
  group.add(palm)
  const palmPot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 16), potMat)
  palmPot.position.y = 0.21
  palmPot.castShadow = true
  palmPot.receiveShadow = true
  palm.add(palmPot)
  const palmRim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.028, 8, 20), brass)
  palmRim.rotation.x = Math.PI / 2
  palmRim.position.y = 0.42
  palm.add(palmRim)
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 16), mat(0x2e2116, 0.98))
  soil.position.y = 0.415
  palm.add(soil)
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 1.15, 10), mat(0x5a4630, 0.92))
  trunk.position.set(0.04, 0.98, 0.02)
  trunk.rotation.z = -0.1
  trunk.castShadow = true
  palm.add(trunk)
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2
    const frond = new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 8), plantMat)
    frond.scale.set(1.0, 0.13, 0.36)
    frond.position.set(0.1 + Math.cos(a) * 0.34, 1.62 + (i % 2) * 0.14, 0.02 + Math.sin(a) * 0.3)
    frond.rotation.y = -a
    frond.rotation.z = 0.42 + (i % 2) * 0.16
    frond.castShadow = true
    palm.add(frond)
  }
  solids.push(aabb(4.4, 5.06, 0, 1.8, -2.62, -1.98))

  // --- Mark's suitcase by the foot of the stairs ---

  const caseGroup = new THREE.Group()
  caseGroup.name = 'pl-case'
  caseGroup.position.set(1.84, 0, 1.48)
  caseGroup.rotation.y = 0.2
  group.add(caseGroup)
  slab(caseGroup, leather, -0.28, 0.28, 0.07, 0.42, -0.12, 0.12)
  slab(caseGroup, leatherDark, -0.28, 0.28, 0.36, 0.44, -0.125, 0.125)
  for (const bx of [-0.16, 0.16]) {
    slab(caseGroup, leatherDark, bx - 0.022, bx + 0.022, 0.06, 0.445, -0.135, 0.135)
    slab(caseGroup, brass, bx - 0.032, bx + 0.032, 0.29, 0.335, 0.12, 0.142)
  }
  slab(caseGroup, leatherDark, -0.09, 0.09, 0.46, 0.5, -0.035, 0.035)
  slab(caseGroup, brass, -0.09, -0.06, 0.44, 0.48, -0.03, 0.03)
  slab(caseGroup, brass, 0.06, 0.09, 0.44, 0.48, -0.03, 0.03)
  slab(caseGroup, paperMat, 0.08, 0.17, 0.16, 0.27, 0.118, 0.124)
  solids.push(aabb(1.54, 2.16, 0, 0.5, 1.28, 1.68))

  // --- Warm hall fill light over the rug ---

  const hallLight = new THREE.PointLight(0xffcb8a, 0.38, 6, 2)
  hallLight.position.set(0.5, 2.6, 0.1)
  group.add(hallLight)

  // --- Dust motes in the window light ---

  let moteSeed = 41
  const moteRand = (): number => {
    moteSeed = (moteSeed * 1103515245 + 12345) % 2147483648
    return moteSeed / 2147483648
  }
  const moteCount = 48
  const moteBase = new Float32Array(moteCount * 3)
  const motePhase = new Float32Array(moteCount)
  for (let i = 0; i < moteCount; i += 1) {
    moteBase[i * 3] = -4.2 + moteRand() * 2.5
    moteBase[i * 3 + 1] = 0.65 + moteRand() * 2.1
    moteBase[i * 3 + 2] = 1.5 + moteRand() * 1.8
    motePhase[i] = moteRand() * Math.PI * 2
  }
  const motePositions = new Float32Array(moteBase)
  const moteGeo = new THREE.BufferGeometry()
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3))
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: 0xffe8c0,
      size: 0.03,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  )
  motes.name = 'pl-dust'
  group.add(motes)

  // --- Props lookup and update ---

  const props = {
    register: registerGroup,
    ledger: ledgerGroup,
    keys: keysGroup,
    window: windowGroup,
    stairs: stairsGroup,
    parlour: parlourGroup,
    clock: clockGroup,
    case: caseGroup,
  }

  return {
    group,
    solids,
    floors,
    spawn: new THREE.Vector3(3.85, 0, -1.15),
    spawnYaw: 0,
    props,
    update(elapsed: number): void {
      // Table lamp and hall lantern breathe a little.
      deskLampLight.intensity = 0.55 + Math.sin(elapsed * 6.3) * 0.025 + Math.sin(elapsed * 19.0) * 0.012
      hallLight.intensity = 0.38 + Math.sin(elapsed * 2.1) * 0.02
      // Lace curtains stir in the draught from the sash.
      curtainL.rotation.z = Math.sin(elapsed * 0.55) * 0.007
      curtainR.rotation.z = Math.sin(elapsed * 0.47 + 1.3) * 0.007
      // Dust drifts in the window light.
      for (let i = 0; i < moteCount; i += 1) {
        const ph = motePhase[i]!
        motePositions[i * 3] = moteBase[i * 3]! + Math.sin(elapsed * 0.21 + ph) * 0.14
        motePositions[i * 3 + 1] = moteBase[i * 3 + 1]! + Math.sin(elapsed * 0.33 + ph * 1.6) * 0.1
        motePositions[i * 3 + 2] = moteBase[i * 3 + 2]! + Math.cos(elapsed * 0.18 + ph) * 0.12
      }
      moteGeo.attributes.position!.needsUpdate = true
    },
  }
}
