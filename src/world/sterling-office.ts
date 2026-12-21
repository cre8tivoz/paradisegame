import * as THREE from 'three'
import { OFFICE } from '../materials/palette.ts'
import type { WalkableRegion } from './collision.ts'
import { aabb, mat, slab, walk } from './kit.ts'

/**
 * Sterling & Co., solicitors. Chapter 2, scene 5.
 *
 * The firm's office on Acland Street, late the same afternoon. One room, three
 * walls, built from the same kit as the station, the bar and the Paradise
 * Lodge: bottle-green papered walls above a dark timber dado, a wide sash
 * window onto Acland Street with a half-drawn venetian blind, Sterling's
 * mahogany desk across the back with his banker's lamp and trust ledger,
 * bookcases and filing cabinets on the left, the firm's safe in the back right
 * corner, client chairs in front of the desk and a coat stand by the door.
 *
 * Everything is a primitive against the OFFICE palette. Generated textures
 * are the floorboards, the green-and-gold wallpaper, the rug, the Acland
 * Street view, the firm's sign, the trust ledger, the desk diary, the
 * certificates, the law reports, the clock face and the frosted door glass.
 */

export interface SterlingOffice {
  readonly group: THREE.Group
  readonly solids: THREE.Box3[]
  readonly floors: WalkableRegion[]
  readonly spawn: THREE.Vector3
  readonly spawnYaw: number
  readonly props: {
    readonly ledger: THREE.Object3D
    readonly diary: THREE.Object3D
    readonly files: THREE.Object3D
    readonly safe: THREE.Object3D
    readonly books: THREE.Object3D
    readonly certificates: THREE.Object3D
    readonly window: THREE.Object3D
    readonly coats: THREE.Object3D
    readonly clock: THREE.Object3D
  }
  update(elapsed: number): void
}

export const OFFICE_MORETTI_POSITION = new THREE.Vector3(4.25, 0, 0.45)
export const OFFICE_MORETTI_FACING = 2.35
export const OFFICE_STERLING_POSITION = new THREE.Vector3(1.35, 0, 3.0)
export const OFFICE_STERLING_FACING = Math.PI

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

/** Dark oak boards: warm brown, black seams, grain and years of polish. */
function woodFloorTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#5b3e29'
    ctx.fillRect(0, 0, 256, 256)
    for (let p = 0; p < 8; p += 1) {
      ctx.fillStyle = p % 2 === 0 ? 'rgba(255, 214, 158, 0.06)' : 'rgba(20, 10, 4, 0.1)'
      ctx.fillRect(p * 32, 0, 32, 256)
      ctx.fillStyle = 'rgba(18, 10, 5, 0.6)'
      ctx.fillRect(p * 32, 0, 2, 256)
      ctx.fillStyle = 'rgba(20, 11, 6, 0.4)'
      const off = (p * 97) % 256
      ctx.fillRect(p * 32, off, 32, 2)
      ctx.strokeStyle = 'rgba(30, 17, 8, 0.18)'
      ctx.lineWidth = 1
      for (let g = 0; g < 4; g += 1) {
        const gx = p * 32 + 6 + g * 7 + ((p * 13) % 5)
        ctx.beginPath()
        ctx.moveTo(gx, 0)
        ctx.lineTo(gx + (g % 2 === 0 ? 3 : -3), 256)
        ctx.stroke()
      }
    }
  })
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(5.4, 3.6)
  return tex
}

/** Bottle-green paper with a narrow gold lozenge pattern. */
function wallpaperTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#415345'
    ctx.fillRect(0, 0, 256, 256)
    for (let s = 0; s < 8; s += 1) {
      ctx.fillStyle = s % 2 === 0 ? 'rgba(255, 240, 200, 0.035)' : 'rgba(10, 20, 14, 0.08)'
      ctx.fillRect(s * 32, 0, 16, 256)
      ctx.fillStyle = 'rgba(12, 22, 16, 0.16)'
      ctx.fillRect(s * 32, 0, 1, 256)
    }
    ctx.strokeStyle = 'rgba(196, 165, 100, 0.34)'
    ctx.lineWidth = 1.4
    for (let gy = 0; gy < 4; gy += 1) {
      for (let gx = 0; gx < 4; gx += 1) {
        const cx = 32 + gx * 64 + (gy % 2 === 0 ? 0 : 32)
        const cy = 32 + gy * 64
        ctx.beginPath()
        ctx.moveTo(cx, cy - 11)
        ctx.lineTo(cx + 7, cy)
        ctx.lineTo(cx, cy + 11)
        ctx.lineTo(cx - 7, cy)
        ctx.closePath()
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(cx, cy, 2.2, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(196, 165, 100, 0.34)'
        ctx.fill()
      }
    }
    ctx.fillStyle = 'rgba(10, 18, 13, 0.3)'
    ctx.fillRect(0, 0, 256, 2)
  })
}

/** Oxblood rug with a cream-and-gold border and a centre medallion. */
function rugTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 352, (ctx) => {
    ctx.fillStyle = '#5a242b'
    ctx.fillRect(0, 0, 512, 352)
    // Outer border.
    ctx.strokeStyle = '#3b161c'
    ctx.lineWidth = 26
    ctx.strokeRect(13, 13, 486, 326)
    ctx.strokeStyle = '#c0a066'
    ctx.lineWidth = 4
    ctx.strokeRect(30, 30, 452, 292)
    ctx.strokeStyle = 'rgba(192, 160, 102, 0.5)'
    ctx.lineWidth = 2
    ctx.strokeRect(40, 40, 432, 272)
    // Border rosettes.
    ctx.fillStyle = '#c0a066'
    for (let i = 0; i < 13; i += 1) {
      const x = 52 + i * 34
      for (const y of [22, 330]) {
        ctx.beginPath()
        ctx.arc(x, y, 4.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    for (let i = 0; i < 8; i += 1) {
      const y = 52 + i * 35
      for (const x of [22, 490]) {
        ctx.beginPath()
        ctx.arc(x, y, 4.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // Centre medallion.
    ctx.save()
    ctx.translate(256, 176)
    ctx.strokeStyle = '#c0a066'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(0, -104)
    ctx.lineTo(168, 0)
    ctx.lineTo(0, 104)
    ctx.lineTo(-168, 0)
    ctx.closePath()
    ctx.stroke()
    ctx.strokeStyle = 'rgba(192, 160, 102, 0.55)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, -78)
    ctx.lineTo(126, 0)
    ctx.lineTo(0, 78)
    ctx.lineTo(-126, 0)
    ctx.closePath()
    ctx.stroke()
    ctx.fillStyle = 'rgba(59, 22, 28, 0.75)'
    ctx.beginPath()
    ctx.moveTo(0, -50)
    ctx.lineTo(80, 0)
    ctx.lineTo(0, 50)
    ctx.lineTo(-80, 0)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#c0a066'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(0, 0, 26, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#c0a066'
    for (const [dx, dy] of [[0, -44], [44, 0], [0, 44], [-44, 0]] as const) {
      ctx.beginPath()
      ctx.arc(dx, dy, 5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
    // Corner fans.
    ctx.strokeStyle = '#c0a066'
    ctx.lineWidth = 2.5
    for (const [cx, cy] of [[56, 56], [456, 56], [56, 296], [456, 296]] as const) {
      ctx.beginPath()
      ctx.arc(cx, cy, 16, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(cx, cy, 7, 0, Math.PI * 2)
      ctx.stroke()
    }
  })
}

/** Acland Street in the late afternoon: shops, awnings, a tram and people. */
function streetTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 384, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 200)
    sky.addColorStop(0, '#9fb5c4')
    sky.addColorStop(0.55, '#e8c99a')
    sky.addColorStop(1, '#f3d9a8')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 512, 210)
    // Far rooftops.
    ctx.fillStyle = '#7d6a5c'
    for (let i = 0; i < 8; i += 1) {
      const bx = i * 68 + (i % 2) * 14
      ctx.fillRect(bx, 118 + (i % 3) * 12, 58, 90)
      ctx.fillStyle = '#6b5a4e'
      ctx.fillRect(bx, 112 + (i % 3) * 12, 58, 8)
      ctx.fillStyle = '#7d6a5c'
    }
    // Row of shopfronts across the street.
    const shops: Array<[string, string, string, string]> = [
      ['BOOKS', '#6a3d2c', '#d8c9a4', '#3d1f17'],
      ['CAKE SHOP', '#3e5a48', '#e9dcc0', '#264134'],
      ['ESPRESSO', '#7a2f2b', '#e8cfa4', '#4c1a17'],
      ['CHEMIST', '#3a4c5e', '#dfe5e6', '#22303d'],
      ['TAILOR', '#5a4a32', '#d9c8a2', '#3a2f1e'],
    ]
    ctx.fillStyle = '#6b5847'
    ctx.fillRect(0, 192, 512, 124)
    shops.forEach(([name, fascia, panel, awning], i) => {
      const x = i * 104 + 4
      const w = 96
      // Upper storey windows with lace.
      ctx.fillStyle = '#8b7b64'
      ctx.fillRect(x, 70, w, 122)
      for (const wx of [x + 14, x + 58]) {
        ctx.fillStyle = '#e8dcc0'
        ctx.fillRect(wx, 82, 24, 38)
        ctx.fillStyle = '#55636b'
        ctx.fillRect(wx + 2, 84, 20, 34)
        ctx.fillStyle = 'rgba(240, 230, 210, 0.7)'
        ctx.fillRect(wx + 2, 84, 20, 12)
      }
      // Shop window and door.
      ctx.fillStyle = panel
      ctx.fillRect(x + 4, 212, w - 8, 78)
      ctx.fillStyle = '#3e4a50'
      ctx.fillRect(x + 10, 220, 50, 60)
      ctx.fillRect(x + 68, 220, 20, 68)
      ctx.fillStyle = 'rgba(255, 230, 170, 0.28)'
      ctx.fillRect(x + 12, 222, 46, 12)
      // Fascia and name.
      ctx.fillStyle = fascia
      ctx.fillRect(x, 196, w, 26)
      ctx.fillStyle = '#f1e4c2'
      ctx.font = '700 12px Georgia, serif'
      ctx.textAlign = 'center'
      ctx.fillText(name, x + w / 2, 214)
      ctx.textAlign = 'left'
      // Striped awning.
      for (let s = 0; s < 8; s += 1) {
        ctx.fillStyle = s % 2 === 0 ? awning : '#e9dcc0'
        ctx.fillRect(x + 2 + s * 11.5, 222, 12, 14)
      }
      ctx.fillStyle = 'rgba(20, 12, 8, 0.25)'
      ctx.fillRect(x + 2, 236, w - 4, 4)
    })
    // Footpath and kerb.
    ctx.fillStyle = '#b9aa8e'
    ctx.fillRect(0, 316, 512, 30)
    ctx.fillStyle = '#8e8a80'
    ctx.fillRect(0, 346, 512, 12)
    ctx.fillStyle = '#575a5c'
    ctx.fillRect(0, 358, 512, 26)
    // Tram pole, wires and a green-and-cream tram.
    ctx.fillStyle = '#3f413e'
    ctx.fillRect(54, 30, 5, 300)
    ctx.fillRect(456, 30, 5, 300)
    ctx.strokeStyle = 'rgba(40, 38, 34, 0.6)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, 44)
    ctx.lineTo(512, 41)
    ctx.stroke()
    ctx.fillStyle = '#335443'
    ctx.beginPath()
    ctx.roundRect(150, 286, 214, 56, 8)
    ctx.fill()
    ctx.fillStyle = '#e6d9b8'
    ctx.fillRect(150, 320, 214, 14)
    ctx.fillStyle = '#cfd8d2'
    for (let i = 0; i < 7; i += 1) ctx.fillRect(162 + i * 28, 296, 20, 18)
    ctx.fillStyle = '#1f2422'
    for (const wx of [184, 332]) {
      ctx.beginPath()
      ctx.arc(wx, 342, 9, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#e9dcc0'
    ctx.font = '700 11px Georgia, serif'
    ctx.fillText('68', 158, 300)
    // Parked car on the near kerb.
    ctx.fillStyle = '#8b98a0'
    ctx.beginPath()
    ctx.moveTo(382, 350)
    ctx.lineTo(394, 334)
    ctx.lineTo(440, 334)
    ctx.lineTo(456, 350)
    ctx.lineTo(456, 362)
    ctx.lineTo(382, 362)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#4b585f'
    ctx.fillRect(398, 337, 18, 11)
    ctx.fillRect(420, 337, 18, 11)
    ctx.fillStyle = '#1e2022'
    for (const wx of [398, 442]) {
      ctx.beginPath()
      ctx.arc(wx, 363, 7, 0, Math.PI * 2)
      ctx.fill()
    }
    // Pedestrians.
    const person = (px: number, py: number, coat: string, legs: string): void => {
      ctx.fillStyle = legs
      ctx.fillRect(px - 3, py + 12, 2.6, 14)
      ctx.fillRect(px + 1, py + 12, 2.6, 14)
      ctx.fillStyle = coat
      ctx.fillRect(px - 5, py - 4, 10, 18)
      ctx.fillStyle = '#d9b391'
      ctx.beginPath()
      ctx.arc(px, py - 8, 4.2, 0, Math.PI * 2)
      ctx.fill()
    }
    person(300, 318, '#5b3a4a', '#2b2f38')
    person(424, 316, '#3d4f63', '#332d26')
    // Warm sun wash from the left.
    const glow = ctx.createLinearGradient(0, 0, 512, 384)
    glow.addColorStop(0, 'rgba(255, 214, 150, 0.22)')
    glow.addColorStop(0.5, 'rgba(255, 214, 150, 0.04)')
    glow.addColorStop(1, 'rgba(30, 26, 20, 0.14)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 512, 384)
  })
}

/** Firm board on the wall behind the desk. */
function firmSignTexture(): THREE.CanvasTexture {
  return canvasTexture(768, 128, (ctx) => {
    ctx.fillStyle = '#1d2b22'
    ctx.fillRect(0, 0, 768, 128)
    ctx.strokeStyle = '#b48a46'
    ctx.lineWidth = 5
    ctx.strokeRect(8, 8, 752, 112)
    ctx.strokeStyle = 'rgba(180, 138, 70, 0.55)'
    ctx.lineWidth = 2
    ctx.strokeRect(18, 18, 732, 92)
    ctx.fillStyle = '#d2ad63'
    ctx.textAlign = 'center'
    ctx.font = '700 46px Georgia, serif'
    ctx.fillText('STERLING & CO.', 384, 64)
    ctx.font = '700 18px Georgia, serif'
    ctx.fillStyle = 'rgba(210, 173, 99, 0.85)'
    ctx.fillText('S O L I C I T O R S', 384, 94)
    ctx.textAlign = 'left'
  })
}

/** Sterling's trust ledger, open on the desk. */
function ledgerTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 320, (ctx) => {
    ctx.fillStyle = '#ebe2cc'
    ctx.fillRect(0, 0, 512, 320)
    const gutter = ctx.createLinearGradient(236, 0, 276, 0)
    gutter.addColorStop(0, 'rgba(90, 72, 48, 0.04)')
    gutter.addColorStop(0.5, 'rgba(70, 55, 36, 0.42)')
    gutter.addColorStop(1, 'rgba(90, 72, 48, 0.04)')
    ctx.fillStyle = gutter
    ctx.fillRect(236, 0, 40, 320)
    ctx.strokeStyle = 'rgba(110, 128, 140, 0.35)'
    ctx.lineWidth = 1
    for (let y = 126; y < 300; y += 36) {
      ctx.beginPath()
      ctx.moveTo(18, y)
      ctx.lineTo(236, y)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(278, y)
      ctx.lineTo(494, y)
      ctx.stroke()
    }
    ctx.fillStyle = '#3d3326'
    ctx.font = '700 22px Georgia, serif'
    ctx.fillText('TRUST ACCOUNT', 22, 42)
    ctx.font = 'italic 17px Georgia, serif'
    ctx.fillText('C. — 1994', 22, 68)
    ctx.font = '700 13px Georgia, serif'
    ctx.fillText('DATE', 22, 98)
    ctx.fillText('PARTICULARS', 92, 98)
    ctx.fillText('$', 226, 98)
    const rows: Array<[string, string, string, string]> = [
      ['Jan 12', 'Rent — Paradise Lodge', '140.00', '#3c4650'],
      ['Jan 28', 'Allowance', '200.00', '#3c4650'],
      ['Feb 03', 'S. Sterling — drawings', '1,500.00', '#8e2a22'],
      ['Feb 10', 'S. Sterling — drawings', '1,500.00', '#8e2a22'],
      ['Feb 17', 'S. Sterling — drawings', '1,500.00', '#8e2a22'],
    ]
    rows.forEach((row, i) => {
      const y = 156 + i * 36
      ctx.fillStyle = row[3]
      ctx.font = 'italic 17px Georgia, serif'
      ctx.fillText(row[0], 22, y)
      ctx.fillText(row[1], 88, y)
      ctx.textAlign = 'right'
      ctx.fillText(row[2], 230, y)
      ctx.textAlign = 'left'
    })
    ctx.fillStyle = '#3d3326'
    ctx.font = '700 13px Georgia, serif'
    ctx.fillText('BANK', 282, 98)
    ctx.fillText('NATIONAL — FITZROY ST', 282, 122)
    ctx.font = 'italic 16px Georgia, serif'
    ctx.fillStyle = '#3c4650'
    ctx.fillText('Statement to 18 Feb', 282, 166)
    ctx.fillText('Trustee: E. Sterling', 282, 204)
    ctx.fillText('Audit: —', 282, 242)
    ctx.strokeStyle = 'rgba(142, 42, 34, 0.65)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(280, 300)
    ctx.lineTo(486, 294)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(70, 60, 44, 0.3)'
    ctx.strokeRect(6, 6, 500, 308)
  })
}

/** Desk diary, open at the week of Tuesday the 22nd. */
function diaryTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 320, (ctx) => {
    ctx.fillStyle = '#efe6d0'
    ctx.fillRect(0, 0, 512, 320)
    const gutter = ctx.createLinearGradient(238, 0, 274, 0)
    gutter.addColorStop(0, 'rgba(90, 72, 48, 0.04)')
    gutter.addColorStop(0.5, 'rgba(70, 55, 36, 0.42)')
    gutter.addColorStop(1, 'rgba(90, 72, 48, 0.04)')
    ctx.fillStyle = gutter
    ctx.fillRect(238, 0, 36, 320)
    ctx.fillStyle = '#3d3326'
    ctx.font = '700 20px Georgia, serif'
    ctx.fillText('FEBRUARY 1994', 24, 44)
    ctx.font = '700 12px Georgia, serif'
    const days: Array<[string, string]> = [
      ['MON 21', 'Ellis — will'],
      ['TUE 22', 'Trust: C.'],
      ['WED 23', 'Court, 10'],
      ['THU 24', 'Nguyen'],
      ['FRI 25', 'Trust: audit'],
    ]
    days.forEach((day, i) => {
      const y = 92 + i * 42
      ctx.fillStyle = '#3d3326'
      ctx.font = '700 13px Georgia, serif'
      ctx.fillText(day[0], 24, y)
      ctx.fillStyle = '#3c4650'
      ctx.font = 'italic 16px Georgia, serif'
      ctx.fillText(day[1], 96, y)
      ctx.strokeStyle = 'rgba(110, 128, 140, 0.3)'
      ctx.beginPath()
      ctx.moveTo(20, y + 14)
      ctx.lineTo(238, y + 14)
      ctx.stroke()
    })
    // Right page: Tuesday.
    ctx.fillStyle = '#3d3326'
    ctx.font = '700 24px Georgia, serif'
    ctx.fillText('Tuesday 22', 280, 46)
    ctx.font = '700 12px Georgia, serif'
    ctx.fillText('TIME', 282, 82)
    ctx.fillText('APPOINTMENT', 340, 82)
    const times: Array<[string, string, string]> = [
      ['9.00', 'Ellis — probate', '#3c4650'],
      ['11.30', 'Crystal — trust', '#3c4650'],
      ['1.00', 'Lunch, club', '#3c4650'],
      ['3.00', 'Lodge, 1A — 3 p.m.', '#8e2a22'],
      ['5.00', 'Bank', '#3c4650'],
    ]
    times.forEach((t, i) => {
      const y = 122 + i * 38
      ctx.fillStyle = '#3c4650'
      ctx.font = 'italic 17px Georgia, serif'
      ctx.fillText(t[0], 282, y)
      ctx.fillStyle = t[2]
      ctx.font = t[2] === '#8e2a22' ? '700 17px Georgia, serif' : 'italic 17px Georgia, serif'
      ctx.fillText(t[1], 336, y)
      ctx.strokeStyle = 'rgba(110, 128, 140, 0.3)'
      ctx.beginPath()
      ctx.moveTo(280, y + 12)
      ctx.lineTo(488, y + 12)
      ctx.stroke()
    })
    ctx.strokeStyle = '#8e2a22'
    ctx.lineWidth = 2
    ctx.strokeRect(332, 200, 158, 26)
    ctx.strokeStyle = 'rgba(70, 60, 44, 0.3)'
    ctx.strokeRect(6, 6, 500, 308)
  })
}

/** A framed certificate or admission. */
function certificateTexture(title: string, name: string, year: string): THREE.CanvasTexture {
  return canvasTexture(256, 320, (ctx) => {
    ctx.fillStyle = '#e6d9b8'
    ctx.fillRect(0, 0, 256, 320)
    ctx.fillStyle = 'rgba(120, 96, 58, 0.12)'
    ctx.fillRect(0, 0, 256, 320)
    ctx.strokeStyle = '#7a5a2c'
    ctx.lineWidth = 4
    ctx.strokeRect(14, 14, 228, 292)
    ctx.strokeStyle = 'rgba(122, 90, 44, 0.5)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(22, 22, 212, 276)
    // Seal.
    ctx.fillStyle = '#8e2a22'
    ctx.beginPath()
    ctx.arc(128, 74, 20, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#c0a066'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(128, 74, 14, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#3d3326'
    ctx.textAlign = 'center'
    ctx.font = '700 11px Georgia, serif'
    ctx.fillText('SUPREME COURT', 128, 116)
    ctx.fillText('OF VICTORIA', 128, 130)
    ctx.font = '700 17px Georgia, serif'
    ctx.fillText(title, 128, 168)
    ctx.font = 'italic 24px Georgia, serif'
    ctx.fillStyle = '#2c3540'
    ctx.fillText(name, 128, 212)
    ctx.font = 'italic 15px Georgia, serif'
    ctx.fillStyle = '#3d3326'
    ctx.fillText(year, 128, 264)
    ctx.strokeStyle = '#2c3540'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(64, 280)
    ctx.lineTo(192, 274)
    ctx.stroke()
    ctx.textAlign = 'left'
  })
}

/** A row of law reports and statutes on a shelf. */
function booksTexture(seed: number): THREE.CanvasTexture {
  return canvasTexture(512, 128, (ctx) => {
    ctx.fillStyle = '#2b1c12'
    ctx.fillRect(0, 0, 512, 128)
    let s = seed * 7919 + 13
    const rnd = (): number => {
      s = (s * 1103515245 + 12345) % 2147483648
      return s / 2147483648
    }
    const covers = ['#6a2c25', '#7a3a24', '#3e4a33', '#2e3c4f', '#5a4327', '#4a2a33', '#3b3026', '#6e5230']
    let x = 4
    while (x < 508) {
      const w = 14 + Math.floor(rnd() * 20)
      const top = 8 + Math.floor(rnd() * 8)
      const color = covers[Math.floor(rnd() * covers.length)]!
      ctx.fillStyle = color
      ctx.fillRect(x, top, w - 2, 128 - top)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)'
      ctx.fillRect(x + w - 3, top, 2, 128 - top)
      ctx.fillStyle = 'rgba(255, 225, 170, 0.16)'
      ctx.fillRect(x + 2, top, 2, 128 - top)
      // Raised bands and a title label.
      ctx.fillStyle = '#c9a85a'
      ctx.fillRect(x + 2, top + 16, w - 6, 3)
      ctx.fillRect(x + 2, top + 56, w - 6, 3)
      ctx.fillRect(x + 2, top + 92, w - 6, 3)
      if (w > 18) {
        ctx.fillStyle = rnd() > 0.5 ? '#d8c79c' : '#b48a46'
        ctx.fillRect(x + 4, top + 28, w - 10, 18)
        ctx.fillStyle = 'rgba(40, 28, 18, 0.7)'
        ctx.fillRect(x + 5, top + 34, w - 12, 2)
        ctx.fillRect(x + 5, top + 39, w - 12, 2)
      }
      x += w
    }
    // Shelf shadow at the top.
    const shade = ctx.createLinearGradient(0, 0, 0, 128)
    shade.addColorStop(0, 'rgba(0, 0, 0, 0.4)')
    shade.addColorStop(0.2, 'rgba(0, 0, 0, 0)')
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.22)')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, 512, 128)
  })
}

/** Clock face: quarter past four. */
function clockTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#ece2c6'
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#e0d4b4'
    ctx.beginPath()
    ctx.arc(128, 128, 112, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#3d3326'
    ctx.lineWidth = 3
    for (let i = 0; i < 60; i += 1) {
      const a = (i / 60) * Math.PI * 2
      const outer = 110
      const inner = i % 5 === 0 ? 94 : 102
      ctx.beginPath()
      ctx.moveTo(128 + Math.sin(a) * inner, 128 - Math.cos(a) * inner)
      ctx.lineTo(128 + Math.sin(a) * outer, 128 - Math.cos(a) * outer)
      ctx.stroke()
    }
    ctx.fillStyle = '#3d3326'
    ctx.font = '700 20px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let n = 1; n <= 12; n += 1) {
      const a = (n / 12) * Math.PI * 2
      ctx.fillText(String(n), 128 + Math.sin(a) * 78, 128 - Math.cos(a) * 78)
    }
    // Minute hand at 3, hour hand a little past 4.
    const hand = (angle: number, length: number, width: number): void => {
      ctx.strokeStyle = '#241d16'
      ctx.lineWidth = width
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(128 - Math.sin(angle) * 12, 128 + Math.cos(angle) * 12)
      ctx.lineTo(128 + Math.sin(angle) * length, 128 - Math.cos(angle) * length)
      ctx.stroke()
    }
    hand(((4 + 15 / 60) / 12) * Math.PI * 2, 56, 7)
    hand((15 / 60) * Math.PI * 2, 86, 5)
    ctx.fillStyle = '#b48a46'
    ctx.beginPath()
    ctx.arc(128, 128, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
  })
}

/** Frosted glass in the office door, with the firm's monogram. */
function doorGlassTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 192, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 128, 192)
    grad.addColorStop(0, '#cfd8c8')
    grad.addColorStop(0.5, '#aebba9')
    grad.addColorStop(1, '#c6d0be')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 128, 192)
    ctx.strokeStyle = 'rgba(250, 245, 225, 0.5)'
    ctx.lineWidth = 2
    for (let i = 0; i < 8; i += 1) {
      ctx.beginPath()
      ctx.moveTo(0, 20 + i * 26)
      ctx.lineTo(128, 4 + i * 26)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(46, 62, 48, 0.75)'
    ctx.font = '700 46px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.fillText('S&C', 64, 112)
    ctx.font = '700 12px Georgia, serif'
    ctx.fillText('ADVOCATES', 64, 134)
    ctx.textAlign = 'left'
  })
}

export function buildSterlingOffice(): SterlingOffice {
  const group = new THREE.Group()
  group.name = 'sterling-office'
  const solids: THREE.Box3[] = []
  const floors: WalkableRegion[] = []

  // --- Materials ---

  const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodFloorTexture(), roughness: 0.6 })
  const wall = new THREE.MeshStandardMaterial({ color: 0xffffff, map: wallpaperTexture(), roughness: 0.94 })
  const wainscot = mat(OFFICE.wainscot, 0.82)
  const trim = mat(OFFICE.trim, 0.78)
  const mahogany = mat(OFFICE.mahogany, 0.62)
  const mahoganyDark = mat(OFFICE.mahoganyDark, 0.66)
  const deskTop = mat(OFFICE.deskTop, 0.48)
  const leatherTop = mat(OFFICE.leatherTop, 0.74)
  const brass = mat(OFFICE.brass, 0.34, 0.66)
  const brassDark = mat(OFFICE.brassDark, 0.5, 0.5)
  const black = mat(OFFICE.black, 0.62)
  const cream = mat(OFFICE.cream, 0.9)
  const leather = mat(OFFICE.leather, 0.78)
  const leatherDark = mat(OFFICE.leatherDark, 0.8)
  const green = mat(OFFICE.green, 0.8)
  const plantMat = mat(OFFICE.plant, 0.88)
  const potMat = mat(OFFICE.pot, 0.42, 0.5)
  const steel = mat(OFFICE.steel, 0.55, 0.35)
  const steelDark = mat(OFFICE.steelDark, 0.6, 0.3)
  const coatMat = mat(OFFICE.coat, 0.92)
  const blindMat = mat(OFFICE.blind, 0.9)
  const paperMat = mat(OFFICE.paper, 0.92)
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbfd0cf,
    roughness: 0.16,
    metalness: 0.08,
    transparent: true,
    opacity: 0.38,
  })

  // --- Room shell ---

  slab(group, floorMat, X0, X1, -0.12, 0, Z0, Z1).receiveShadow = true
  walk(floors, 'floorboard', X0 + 0.35, X1 - 0.35, Z0 + 0.35, Z1 - 0.35, 0)

  // Back wall: green paper above a dark timber dado.
  slab(group, wall, X0, X1, 1.08, H, ZI, Z1)
  slab(group, wainscot, X0, X1, 0, 1.08, ZI - 0.01, ZI + 0.03)
  slab(group, trim, X0, X1, 1.05, 1.13, ZI - 0.05, ZI + 0.04)
  slab(group, trim, X0, X1, 0, 0.15, ZI - 0.04, ZI)
  slab(group, trim, X0, X1, H - 0.13, H, ZI - 0.07, ZI + 0.02)
  for (let x = X0 + 0.62; x < X1 - 0.4; x += 0.94) {
    slab(group, mahoganyDark, x - 0.022, x + 0.022, 0.15, 1.05, ZI - 0.035, ZI - 0.005)
  }
  solids.push(aabb(X0, X1, 0, H, ZI, Z1))

  // Side walls.
  slab(group, wall, X0, X0 + WALL, 1.08, H, Z0, Z1)
  slab(group, wainscot, X0 + WALL - 0.03, X0 + WALL + 0.01, 0, 1.08, Z0, Z1)
  slab(group, trim, X0 + WALL - 0.05, X0 + WALL + 0.04, 1.05, 1.13, Z0, Z1)
  slab(group, trim, X0 + WALL, X0 + WALL + 0.04, 0, 0.15, Z0, Z1)
  slab(group, trim, X0 + WALL + 0.02, X0 + WALL + 0.07, H - 0.13, H, Z0, Z1)
  solids.push(aabb(X0, X0 + WALL, 0, H, Z0, Z1))

  slab(group, wall, X1 - WALL, X1, 1.08, H, Z0, Z1)
  slab(group, wainscot, X1 - WALL - 0.01, X1 - WALL + 0.03, 0, 1.08, Z0, Z1)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL + 0.05, 1.05, 1.13, Z0, Z1)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL, 0, 0.15, Z0, Z1)
  slab(group, trim, X1 - WALL - 0.07, X1 - WALL - 0.02, H - 0.13, H, Z0, Z1)
  solids.push(aabb(X1 - WALL, X1, 0, H, Z0, Z1))

  // Front edge trim.
  slab(group, trim, X0, X1, -0.1, -0.02, Z0 - 0.04, Z0 + 0.04)

  // --- Office door on the right wall, shut, with frosted glass ---

  const door = new THREE.Group()
  door.name = 'so-door'
  group.add(door)
  slab(door, trim, X1 - WALL - 0.05, X1 - WALL + 0.02, 0, 2.28, -1.3, -1.18)
  slab(door, trim, X1 - WALL - 0.05, X1 - WALL + 0.02, 0, 2.28, 0.02, 0.14)
  slab(door, trim, X1 - WALL - 0.05, X1 - WALL + 0.02, 2.14, 2.28, -1.3, 0.14)
  slab(door, mahoganyDark, X1 - WALL - 0.035, X1 - WALL, 0.02, 2.14, -1.16, 0.0)
  slab(door, mahogany, X1 - WALL - 0.048, X1 - WALL - 0.035, 0.16, 0.96, -1.02, -0.14)
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.88, 0.88),
    new THREE.MeshBasicMaterial({ map: doorGlassTexture(), toneMapped: false, transparent: true, opacity: 0.92 }),
  )
  glass.position.set(X1 - WALL - 0.044, 1.54, -0.58)
  glass.rotation.y = -Math.PI / 2
  door.add(glass)
  slab(door, mahoganyDark, X1 - WALL - 0.06, X1 - WALL - 0.035, 1.08, 1.12, -1.04, -0.12)
  slab(door, mahoganyDark, X1 - WALL - 0.06, X1 - WALL - 0.035, 1.96, 2.0, -1.04, -0.12)
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), brass)
  knob.position.set(X1 - WALL - 0.07, 1.0, -0.02)
  knob.castShadow = true
  door.add(knob)
  slab(door, brass, X1 - WALL - 0.06, X1 - WALL - 0.035, 0.9, 1.1, -0.06, 0.02)
  // Brass nameplate on the door.
  slab(door, brassDark, X1 - WALL - 0.045, X1 - WALL - 0.038, 1.18, 1.36, -0.8, -0.36)
  // Doormat inside the door.
  slab(door, mat(0x3a2a1c, 0.96), 4.3, 5.06, 0.001, 0.022, -1.04, -0.02)
  slab(door, mat(0x2c1f14, 0.96), 4.4, 4.96, 0.022, 0.026, -0.94, -0.12)

  // --- Wide sash window on the back wall, left of centre ---

  const windowGroup = new THREE.Group()
  windowGroup.name = 'so-window'
  group.add(windowGroup)
  const WX0 = -3.85
  const WX1 = -2.05
  const WY0 = 1.24
  const WY1 = 2.74
  const WZ = ZI - 0.02
  const streetPane = new THREE.Mesh(
    new THREE.PlaneGeometry(WX1 - WX0 - 0.1, WY1 - WY0 - 0.1),
    new THREE.MeshBasicMaterial({ map: streetTexture(), toneMapped: false }),
  )
  streetPane.position.set((WX0 + WX1) / 2, (WY0 + WY1) / 2, WZ)
  streetPane.rotation.y = Math.PI
  windowGroup.add(streetPane)
  // Frame and glazing bars.
  slab(windowGroup, trim, WX0 - 0.1, WX0, WY0 - 0.07, WY1 + 0.1, WZ - 0.09, WZ + 0.02)
  slab(windowGroup, trim, WX1, WX1 + 0.1, WY0 - 0.07, WY1 + 0.1, WZ - 0.09, WZ + 0.02)
  slab(windowGroup, trim, WX0, WX1, WY1, WY1 + 0.1, WZ - 0.09, WZ + 0.02)
  slab(windowGroup, trim, WX0, WX1, WY0 - 0.1, WY0, WZ - 0.09, WZ + 0.02)
  slab(windowGroup, mahoganyDark, (WX0 + WX1) / 2 - 0.03, (WX0 + WX1) / 2 + 0.03, WY0, WY1, WZ - 0.07, WZ - 0.03)
  slab(windowGroup, mahoganyDark, WX0, WX1, (WY0 + WY1) / 2 - 0.03, (WY0 + WY1) / 2 + 0.03, WZ - 0.07, WZ - 0.03)
  slab(windowGroup, trim, WX0 - 0.2, WX1 + 0.2, WY0 - 0.19, WY0 - 0.1, WZ - 0.22, WZ + 0.02)
  const latch = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.08, 8), brass)
  latch.position.set((WX0 + WX1) / 2, (WY0 + WY1) / 2 + 0.07, WZ - 0.09)
  latch.rotation.x = Math.PI / 2
  windowGroup.add(latch)
  // Half-drawn venetian blind: headrail, slats and cords.
  slab(windowGroup, mahoganyDark, WX0 - 0.04, WX1 + 0.04, WY1 - 0.04, WY1, WZ - 0.1, WZ - 0.05)
  for (let i = 0; i < 10; i += 1) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(WX1 - WX0 - 0.02, 0.016, 0.062), blindMat)
    slat.position.set((WX0 + WX1) / 2, WY1 - 0.1 - i * 0.064, WZ - 0.108)
    slat.rotation.x = 0.34
    slat.castShadow = true
    windowGroup.add(slat)
  }
  slab(windowGroup, blindMat, WX0, WX1, 2.08, 2.12, WZ - 0.13, WZ - 0.085)
  for (const cx of [WX0 + 0.24, WX1 - 0.24]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.46, 6), cream)
    cord.position.set(cx, 1.9, WZ - 0.14)
    windowGroup.add(cord)
  }
  const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 6), cream)
  pull.position.set(WX1 - 0.08, 1.98, WZ - 0.15)
  windowGroup.add(pull)
  const pullKnob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), brassDark)
  pullKnob.position.set(WX1 - 0.08, 1.71, WZ - 0.15)
  windowGroup.add(pullKnob)
  // Heavy green drapes on a brass rod, tied back at the sides.
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, WX1 - WX0 + 0.6, 10), brass)
  rod.rotation.z = Math.PI / 2
  rod.position.set((WX0 + WX1) / 2, WY1 + 0.19, WZ - 0.16)
  windowGroup.add(rod)
  for (const fx of [WX0 - 0.27, WX1 + 0.27]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), brass)
    finial.position.set(fx, WY1 + 0.19, WZ - 0.16)
    windowGroup.add(finial)
  }
  for (const side of [-1, 1] as const) {
    const dx = side < 0 ? WX0 + 0.03 : WX1 - 0.03
    for (let f = 0; f < 3; f += 1) {
      const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.14, 10), green)
      fold.scale.set(0.8, 1, 1.15)
      fold.position.set(dx + side * 0.07 + side * f * 0.055, 1.8, WZ - 0.17 - f * 0.035)
      fold.castShadow = true
      windowGroup.add(fold)
    }
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.018, 8, 16), brassDark)
    tie.rotation.x = Math.PI / 2
    tie.position.set(dx + side * 0.1, 1.36, WZ - 0.2)
    windowGroup.add(tie)
  }
  // A small potted fern on the sill.
  const sillPot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.13, 12), potMat)
  sillPot.position.set(-2.2, WY0 - 0.02, WZ - 0.13)
  sillPot.castShadow = true
  windowGroup.add(sillPot)
  for (const [fx, fz, s] of [
    [-2.27, -0.12, 0.14],
    [-2.13, -0.08, 0.12],
    [-2.2, 0.0, 0.11],
  ] as const) {
    const frond = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), plantMat)
    frond.position.set(fx, WY0 + 0.12, WZ + fz)
    frond.scale.set(1.15, 0.72, 0.95)
    frond.castShadow = true
    windowGroup.add(frond)
  }

  // --- Firm sign above the desk, on the back wall ---

  slab(group, mahoganyDark, 0.42, 2.28, 2.68, 2.96, ZI - 0.055, ZI)
  slab(group, brassDark, 0.46, 2.24, 2.71, 2.735, ZI - 0.062, ZI - 0.05)
  slab(group, brassDark, 0.46, 2.24, 2.905, 2.93, ZI - 0.062, ZI - 0.05)
  const firmSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 0.26),
    new THREE.MeshBasicMaterial({ map: firmSignTexture(), toneMapped: false }),
  )
  firmSign.position.set(1.35, 2.82, ZI - 0.068)
  firmSign.rotation.y = Math.PI
  group.add(firmSign)

  // --- Framed certificates between the window and the desk ---

  const certificatesGroup = new THREE.Group()
  certificatesGroup.name = 'so-certificates'
  group.add(certificatesGroup)
  const addCert = (
    cx: number,
    cy: number,
    w: number,
    h: number,
    tex: THREE.CanvasTexture,
  ): void => {
    slab(certificatesGroup, mahoganyDark, cx - w / 2 - 0.04, cx + w / 2 + 0.04, cy - h / 2 - 0.04, cy + h / 2 + 0.04, ZI - 0.045, ZI)
    slab(certificatesGroup, brassDark, cx - w / 2 - 0.01, cx + w / 2 + 0.01, cy - h / 2 - 0.01, cy - h / 2 + 0.012, ZI - 0.052, ZI - 0.04)
    slab(certificatesGroup, brassDark, cx - w / 2 - 0.01, cx + w / 2 + 0.01, cy + h / 2 - 0.012, cy + h / 2 + 0.01, ZI - 0.052, ZI - 0.04)
    const doc = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }),
    )
    doc.position.set(cx, cy, ZI - 0.054)
    doc.rotation.y = Math.PI
    certificatesGroup.add(doc)
  }
  addCert(-1.4, 2.22, 0.46, 0.58, certificateTexture('ADMITTED AS A SOLICITOR', 'Edward Sterling', '1971'))
  addCert(-0.86, 2.3, 0.34, 0.44, certificateTexture('COMMISSIONER FOR OATHS', 'E. Sterling', '1974'))
  addCert(-0.95, 1.66, 0.52, 0.38, certificateTexture('NOTARY PUBLIC', 'Sterling & Co.', '1982'))

  // --- Wall clock ---

  const clockGroup = new THREE.Group()
  clockGroup.name = 'so-clock'
  group.add(clockGroup)
  const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.055, 28), mahoganyDark)
  clockRim.rotation.x = Math.PI / 2
  clockRim.position.set(-0.18, 2.56, ZI - 0.03)
  clockRim.castShadow = true
  clockGroup.add(clockRim)
  const clockRimBrass = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.014, 8, 30), brass)
  clockRimBrass.position.set(-0.18, 2.56, ZI - 0.06)
  clockGroup.add(clockRimBrass)
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.156, 30),
    new THREE.MeshBasicMaterial({ map: clockTexture(), toneMapped: false }),
  )
  clockFace.position.set(-0.18, 2.56, ZI - 0.061)
  clockFace.rotation.y = Math.PI
  clockGroup.add(clockFace)

  // --- Bookcase on the back wall, left corner ---

  const booksGroup = new THREE.Group()
  booksGroup.name = 'so-books'
  group.add(booksGroup)
  const BX0 = -5.0
  const BX1 = -4.02
  const BZ0 = 3.3
  slab(booksGroup, mahoganyDark, BX0, BX1, 0, 2.68, ZI - 0.06, ZI)
  slab(booksGroup, mahogany, BX0 - 0.02, BX0 + 0.06, 0, 2.68, BZ0, ZI)
  slab(booksGroup, mahogany, BX1 - 0.06, BX1 + 0.02, 0, 2.68, BZ0, ZI)
  slab(booksGroup, mahoganyDark, BX0 - 0.04, BX1 + 0.04, 2.62, 2.72, BZ0 - 0.03, ZI)
  slab(booksGroup, mahoganyDark, BX0, BX1, 0, 0.16, BZ0 + 0.02, ZI)
  const shelfYs = [0.52, 0.92, 1.32, 1.72, 2.12]
  for (const sy of shelfYs) {
    slab(booksGroup, mahogany, BX0 + 0.04, BX1 - 0.04, sy - 0.025, sy + 0.025, BZ0 + 0.03, ZI - 0.02)
  }
  const rowSpans: Array<[number, number]> = [
    [0.17, 0.49],
    [0.55, 0.89],
    [0.95, 1.29],
    [1.35, 1.69],
    [1.75, 2.09],
    [2.15, 2.61],
  ]
  rowSpans.forEach(([y0, y1], i) => {
    const row = new THREE.Mesh(
      new THREE.PlaneGeometry(0.86, y1 - y0),
      new THREE.MeshStandardMaterial({ map: booksTexture(i + 1), roughness: 0.9 }),
    )
    row.position.set((BX0 + BX1) / 2, (y0 + y1) / 2, BZ0 + 0.07)
    row.rotation.y = Math.PI
    booksGroup.add(row)
  })
  solids.push(aabb(BX0 - 0.04, BX1 + 0.04, 0, 2.72, BZ0 - 0.04, ZI))

  // --- mahogany partner's desk across the back, right of centre ---

  const deskGroup = new THREE.Group()
  deskGroup.name = 'so-desk'
  group.add(deskGroup)
  const DX0 = 0.15
  const DX1 = 2.55
  const DTOP = 0.86
  slab(deskGroup, mahogany, DX0 + 0.06, DX1 - 0.06, 0.12, DTOP - 0.07, 2.02, 2.64)
  slab(deskGroup, deskTop, DX0 - 0.1, DX1 + 0.1, DTOP - 0.07, DTOP, 1.9, 2.72)
  slab(deskGroup, mahoganyDark, DX0 - 0.12, DX1 + 0.12, DTOP - 0.13, DTOP - 0.065, 1.87, 1.92)
  // Pedestal ends and the front drawer bank.
  slab(deskGroup, mahoganyDark, DX0 + 0.04, DX0 + 0.3, 0, DTOP - 0.07, 2.0, 2.66)
  slab(deskGroup, mahoganyDark, DX1 - 0.3, DX1 - 0.04, 0, DTOP - 0.07, 2.0, 2.66)
  for (let i = 0; i < 3; i += 1) {
    const cx = 0.78 + i * 0.56
    slab(deskGroup, mahoganyDark, cx - 0.24, cx + 0.24, 0.56, 0.74, 1.985, 2.02)
    slab(deskGroup, mahogany, cx - 0.2, cx + 0.2, 0.59, 0.71, 1.975, 1.985)
    const knobs = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), brass)
    knobs.position.set(cx, 0.65, 1.955)
    knobs.castShadow = true
    deskGroup.add(knobs)
  }
  // Green leather inlay on the top.
  slab(deskGroup, leatherTop, 0.84, 1.9, DTOP, DTOP + 0.008, 2.02, 2.56)
  solids.push(aabb(DX0 - 0.12, DX1 + 0.12, 0, DTOP, 1.88, 2.73))

  // Banker's lamp with its green glass shade.
  const deskLamp = new THREE.Group()
  deskLamp.position.set(0.36, DTOP, 2.44)
  deskGroup.add(deskLamp)
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.105, 0.035, 16), brass)
  lampBase.position.y = 0.018
  lampBase.castShadow = true
  deskLamp.add(lampBase)
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.34, 10), brass)
  lampStem.position.y = 0.2
  deskLamp.add(lampStem)
  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.17, 0.13, 16, 1, true),
    new THREE.MeshStandardMaterial({
      color: OFFICE.lampShade,
      roughness: 0.42,
      emissive: 0x1c5a3a,
      emissiveIntensity: 0.7,
      side: THREE.DoubleSide,
    }),
  )
  lampShade.scale.set(1.5, 1, 0.85)
  lampShade.position.y = 0.44
  lampShade.castShadow = true
  deskLamp.add(lampShade)
  const lampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe3ae, toneMapped: false }),
  )
  lampBulb.position.y = 0.375
  deskLamp.add(lampBulb)
  const deskLampLight = new THREE.PointLight(0xffcf8a, 0.62, 3.0, 2)
  deskLampLight.position.set(0.36, DTOP + 0.32, 2.28)
  group.add(deskLampLight)

  // Trust ledger, open on the desk.
  const ledgerGroup = new THREE.Group()
  ledgerGroup.name = 'so-ledger'
  ledgerGroup.position.set(0.66, DTOP, 2.18)
  ledgerGroup.rotation.y = 0.14
  group.add(ledgerGroup)
  slab(ledgerGroup, leatherDark, -0.27, 0.27, 0.004, 0.032, -0.2, 0.2)
  const ledgerPage = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.34),
    new THREE.MeshStandardMaterial({ map: ledgerTexture(), roughness: 0.9 }),
  )
  ledgerPage.rotation.x = -Math.PI / 2
  ledgerPage.position.set(0, 0.034, 0)
  ledgerGroup.add(ledgerPage)
  slab(ledgerGroup, mat(0x7a2a26, 0.85), 0.02, 0.08, 0.033, 0.038, 0.17, 0.24)

  // Desk diary, open beside the blotter.
  const diaryGroup = new THREE.Group()
  diaryGroup.name = 'so-diary'
  diaryGroup.position.set(2.02, DTOP, 2.22)
  diaryGroup.rotation.y = -0.1
  group.add(diaryGroup)
  slab(diaryGroup, leatherDark, -0.2, 0.2, 0.004, 0.03, -0.14, 0.14)
  const diaryPage = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.24),
    new THREE.MeshStandardMaterial({ map: diaryTexture(), roughness: 0.9 }),
  )
  diaryPage.rotation.x = -Math.PI / 2
  diaryPage.position.set(0, 0.032, 0)
  diaryGroup.add(diaryPage)

  // Blotter pad, letters, pen tray, phone and a small stack of books.
  slab(deskGroup, leatherTop, 0.98, 1.72, DTOP + 0.004, DTOP + 0.018, 2.14, 2.5)
  slab(deskGroup, paperMat, 1.03, 1.67, DTOP + 0.018, DTOP + 0.022, 2.19, 2.45)
  slab(deskGroup, mat(0xe4dbc4, 0.92), 1.2, 1.64, DTOP + 0.022, DTOP + 0.026, 2.08, 2.38)
  const phone = new THREE.Group()
  phone.position.set(1.62, DTOP, 2.5)
  phone.rotation.y = -0.28
  deskGroup.add(phone)
  slab(phone, black, -0.11, 0.11, 0, 0.065, -0.1, 0.09)
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.012, 18), cream)
  dial.position.set(0, 0.07, 0.03)
  phone.add(dial)
  const dialCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 12), black)
  dialCenter.position.set(0, 0.072, 0.03)
  phone.add(dialCenter)
  const handset = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.23, 10), black)
  handset.rotation.x = Math.PI / 2
  handset.position.set(0, 0.094, -0.02)
  handset.castShadow = true
  phone.add(handset)
  for (const hz of [-0.12, 0.09]) {
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), black)
    cup.scale.set(1.2, 0.62, 1)
    cup.position.set(0, 0.082, hz)
    phone.add(cup)
  }
  // Brass pen tray and fountain pen.
  slab(deskGroup, brassDark, 0.92, 1.16, DTOP + 0.002, DTOP + 0.018, 2.56, 2.64)
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.17, 8), black)
  pen.rotation.z = Math.PI / 2
  pen.position.set(1.04, DTOP + 0.032, 2.6)
  pen.castShadow = true
  deskGroup.add(pen)
  // A stack of statute books at the right end of the desk.
  const bookColors = [0x6a2c25, 0x2e4a3a, 0x2e3c4f]
  bookColors.forEach((color, i) => {
    slab(deskGroup, mat(color, 0.82), 2.22 + i * 0.012, 2.5 - i * 0.012, DTOP + i * 0.05, DTOP + 0.05 + i * 0.05, 2.36, 2.6 - i * 0.01)
  })
  // Loose letters in a wire tray on the right corner.
  slab(deskGroup, mahoganyDark, 2.26, 2.52, DTOP, DTOP + 0.012, 2.06, 2.28)
  slab(deskGroup, paperMat, 2.28, 2.5, DTOP + 0.012, DTOP + 0.02, 2.08, 2.26)

  // --- Filing cabinets along the left wall ---

  const filesGroup = new THREE.Group()
  filesGroup.name = 'so-files'
  group.add(filesGroup)
  const cabinetMat = mat(0x4c5647, 0.58, 0.28)
  const cardMat = mat(0xe4d9bc, 0.92)
  const cabinetZ: Array<[number, number]> = [
    [0.58, 1.32],
    [1.38, 2.12],
  ]
  for (const [z0, z1] of cabinetZ) {
    slab(filesGroup, cabinetMat, -5.26, -4.85, 0.05, 1.36, z0, z1)
    slab(filesGroup, mahoganyDark, -5.26, -4.83, 1.34, 1.39, z0 - 0.02, z1 + 0.02)
    slab(filesGroup, mahoganyDark, -5.26, -4.86, 0, 0.08, z0 + 0.02, z1 - 0.02)
    for (let d = 0; d < 4; d += 1) {
      const dy0 = 0.12 + d * 0.3
      const dy1 = dy0 + 0.26
      slab(filesGroup, mat(0x55614f, 0.55, 0.3), -4.85, -4.825, dy0, dy1, z0 + 0.03, z1 - 0.03)
      // Brass label holder with a paper card.
      const lz = (z0 + z1) / 2
      slab(filesGroup, brassDark, -4.83, -4.82, dy1 - 0.1, dy1 - 0.045, lz - 0.13, lz + 0.13)
      slab(filesGroup, cardMat, -4.82, -4.815, dy1 - 0.09, dy1 - 0.055, lz - 0.11, lz + 0.11)
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.2, 8), brass)
      handle.rotation.x = Math.PI / 2
      handle.position.set(-4.805, (dy0 + dy1) / 2 - 0.02, lz)
      handle.castShadow = true
      filesGroup.add(handle)
    }
  }
  // Two deed boxes on top of the cabinets.
  for (const [bx, bz] of [
    [-5.05, 0.82],
    [-5.05, 1.02],
  ] as const) {
    slab(filesGroup, mat(0x7a3a26, 0.86), bx - 0.16, bx + 0.16, 1.39, 1.71, bz - 0.18, bz + 0.18)
    slab(filesGroup, mat(0xd9c9a4, 0.92), bx - 0.12, bx + 0.12, 1.71, 1.715, bz - 0.14, bz + 0.14)
    slab(filesGroup, brassDark, bx - 0.07, bx + 0.07, 1.5, 1.57, bz - 0.185, bz - 0.178)
  }
  solids.push(aabb(-5.28, -4.82, 0, 1.42, 0.54, 2.16))

  // --- Safe in the back-right corner ---

  const safeGroup = new THREE.Group()
  safeGroup.name = 'so-safe'
  group.add(safeGroup)
  slab(safeGroup, steel, 3.32, 4.36, 0.06, 1.42, 3.08, ZI)
  slab(safeGroup, steelDark, 3.4, 4.28, 0.14, 1.32, 3.02, 3.08)
  slab(safeGroup, steelDark, 3.32, 4.36, 1.36, 1.46, 3.04, ZI)
  slab(safeGroup, steelDark, 3.36, 4.32, 0, 0.08, 3.12, ZI - 0.02)
  // Brass dial and handle.
  const safeDial = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.045, 24), brass)
  safeDial.rotation.x = Math.PI / 2
  safeDial.position.set(3.7, 0.82, 2.995)
  safeDial.castShadow = true
  safeGroup.add(safeDial)
  const safeDialInner = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.055, 20), brassDark)
  safeDialInner.rotation.x = Math.PI / 2
  safeDialInner.position.set(3.7, 0.82, 2.99)
  safeGroup.add(safeDialInner)
  const safeDialMark = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.09, 0.02), black)
  safeDialMark.position.set(3.7, 0.86, 2.972)
  safeGroup.add(safeDialMark)
  const safeHub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 14), brassDark)
  safeHub.rotation.x = Math.PI / 2
  safeHub.position.set(4.04, 0.78, 2.99)
  safeGroup.add(safeHub)
  const safeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 10), brass)
  safeHandle.rotation.z = Math.PI / 2
  safeHandle.position.set(4.04, 0.78, 2.97)
  safeHandle.castShadow = true
  safeGroup.add(safeHandle)
  for (const hy of [0.32, 1.14]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 10), brassDark)
    hinge.position.set(3.39, hy, 3.0)
    safeGroup.add(hinge)
  }
  slab(safeGroup, brassDark, 3.56, 3.84, 1.1, 1.18, 3.01, 3.03)
  // Deed boxes and loose papers beside the safe.
  for (const [box, color] of [
    [{ x: 2.86, z: 3.04, rot: 0.22 }, 0x7a3a26],
    [{ x: 3.1, z: 2.84, rot: -0.18 }, 0x4e3c28],
  ] as const) {
    const deed = new THREE.Group()
    deed.position.set(box.x, 0, box.z)
    deed.rotation.y = box.rot
    safeGroup.add(deed)
    slab(deed, mat(color, 0.86), -0.22, 0.22, 0, 0.3, -0.15, 0.15)
    slab(deed, mat(0x5a2c20, 0.86), -0.23, 0.23, 0.28, 0.33, -0.16, 0.16)
    slab(deed, paperMat, -0.16, 0.17, 0.33, 0.336, -0.1, 0.1)
    slab(deed, brassDark, -0.06, 0.06, 0.14, 0.2, 0.15, 0.158)
  }
  solids.push(aabb(3.28, 4.4, 0, 1.46, 3.0, ZI))
  solids.push(aabb(2.62, 3.3, 0, 0.36, 2.68, 3.24))

  // --- Low sideboard against the right wall with a sherry tray ---

  const sideboard = new THREE.Group()
  sideboard.name = 'so-sideboard'
  group.add(sideboard)
  slab(sideboard, mahogany, 4.66, 5.04, 0.08, 0.9, 1.44, 2.6)
  slab(sideboard, deskTop, 4.6, 5.04, 0.9, 0.96, 1.38, 2.66)
  slab(sideboard, mahoganyDark, 4.64, 4.67, 0.12, 0.86, 1.48, 2.56)
  for (const kz of [1.74, 2.3]) {
    slab(sideboard, mahoganyDark, 4.64, 4.665, 0.14, 0.84, kz - 0.02, kz + 0.02)
  }
  for (const kz of [1.6, 2.02, 2.44]) {
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), brass)
    k.position.set(4.63, 0.52, kz)
    sideboard.add(k)
  }
  // Silver tray with decanter and two glasses.
  slab(sideboard, mat(0x9a9c98, 0.32, 0.6), 4.66, 4.98, 0.962, 0.974, 1.86, 2.32)
  const decanter = new THREE.Group()
  decanter.position.set(4.8, 0.974, 2.08)
  sideboard.add(decanter)
  const decBody = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.075, 0.18, 14), glassMat)
  decBody.position.y = 0.09
  decanter.add(decBody)
  const decLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.09, 12), mat(0x8a5a22, 0.3))
  decLiquid.position.y = 0.055
  decanter.add(decLiquid)
  const decNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.11, 10), glassMat)
  decNeck.position.y = 0.23
  decanter.add(decNeck)
  const decStopper = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), glassMat)
  decStopper.position.y = 0.31
  decStopper.castShadow = true
  decanter.add(decStopper)
  for (const gz of [1.92, 2.24]) {
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.085, 10), glassMat)
    glass.position.set(4.82, 1.016, gz)
    glass.castShadow = true
    sideboard.add(glass)
  }
  solids.push(aabb(4.58, 5.06, 0, 0.96, 1.36, 2.68))

  // --- Client chairs and side table in front of the desk ---

  const seating = new THREE.Group()
  seating.name = 'so-seating'
  group.add(seating)
  const addTubChair = (x: number, z: number): void => {
    const chair = new THREE.Group()
    chair.position.set(x, 0, z)
    chair.rotation.y = Math.PI / 2
    seating.add(chair)
    slab(chair, leather, -0.38, 0.38, 0.12, 0.46, -0.36, 0.36)
    slab(chair, mat(0x6a352e, 0.78), -0.28, 0.28, 0.46, 0.58, -0.22, 0.34)
    slab(chair, leather, -0.38, 0.38, 0.44, 1.1, -0.38, -0.22)
    const backRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.76, 12), leatherDark)
    backRoll.rotation.z = Math.PI / 2
    backRoll.position.set(0, 1.1, -0.3)
    backRoll.castShadow = true
    chair.add(backRoll)
    for (const sx of [-0.41, 0.41]) {
      slab(chair, leather, sx - 0.07, sx + 0.07, 0.46, 0.78, -0.34, 0.34)
      const armRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.66, 12), leatherDark)
      armRoll.rotation.x = Math.PI / 2
      armRoll.position.set(sx, 0.78, 0)
      armRoll.castShadow = true
      chair.add(armRoll)
      for (const fz of [-0.11, 0.11]) {
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), brass)
        stud.position.set(sx, 0.6, fz)
        chair.add(stud)
      }
    }
    for (const fx of [-0.33, 0.33]) {
      for (const fz of [-0.3, 0.3]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 0.12, 8), mahoganyDark)
        foot.position.set(fx, 0.06, fz)
        chair.add(foot)
      }
    }
  }
  addTubChair(-2.88, 0.3)
  addTubChair(-2.88, -0.86)
  solids.push(aabb(-3.3, -2.42, 0, 1.1, -1.32, 0.76))

  // Round side table with a stack of law reports.
  const sideTable = new THREE.Group()
  sideTable.name = 'so-side-table'
  sideTable.position.set(-3.86, 0, -0.3)
  seating.add(sideTable)
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.05, 20), deskTop)
  tableTop.position.y = 0.57
  tableTop.castShadow = true
  tableTop.receiveShadow = true
  sideTable.add(tableTop)
  const tableStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.52, 10), mahoganyDark)
  tableStem.position.y = 0.29
  tableStem.castShadow = true
  sideTable.add(tableStem)
  const tableFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.045, 16), mahoganyDark)
  tableFoot.position.y = 0.03
  sideTable.add(tableFoot)
  for (let i = 0; i < 3; i += 1) {
    slab(sideTable, mat([0x6a2c25, 0x2e3c4f, 0x3e4a33][i]!, 0.84), -0.16 + i * 0.01, 0.16 - i * 0.01, 0.597 + i * 0.045, 0.64 + i * 0.045, -0.11 + i * 0.02, 0.11 - i * 0.01)
  }
  solids.push(aabb(-4.16, -3.56, 0, 0.62, -0.6, 0.0))

  // --- Coat stand in the front-right corner by the door ---

  const coatsGroup = new THREE.Group()
  coatsGroup.name = 'so-coats'
  coatsGroup.position.set(4.3, 0, -2.35)
  group.add(coatsGroup)
  const standFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.055, 16), mahoganyDark)
  standFoot.position.y = 0.028
  standFoot.castShadow = true
  coatsGroup.add(standFoot)
  const standPole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 1.86, 10), mahogany)
  standPole.position.y = 0.98
  standPole.castShadow = true
  coatsGroup.add(standPole)
  const standFinial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), mahoganyDark)
  standFinial.position.y = 1.95
  standFinial.castShadow = true
  coatsGroup.add(standFinial)
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + 0.4
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.17, 8), mahoganyDark)
    hook.rotation.z = Math.PI / 2
    hook.rotation.y = a
    hook.position.set(Math.cos(a) * 0.1, 1.68, Math.sin(a) * 0.1)
    coatsGroup.add(hook)
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), brassDark)
    tip.position.set(Math.cos(a) * 0.19, 1.68, Math.sin(a) * 0.19)
    coatsGroup.add(tip)
  }
  // Overcoat hanging on the side of the stand, facing the room.
  const overcoat = new THREE.Group()
  overcoat.position.set(-0.06, 0.58, -0.16)
  overcoat.rotation.y = 0.35
  coatsGroup.add(overcoat)
  slab(overcoat, coatMat, -0.2, 0.2, 0.1, 0.92, -0.09, 0.09)
  slab(overcoat, mat(0x3d332b, 0.92), -0.25, -0.15, 0.22, 0.86, -0.1, 0.02)
  slab(overcoat, mat(0x3d332b, 0.92), 0.15, 0.25, 0.22, 0.86, -0.1, 0.02)
  slab(overcoat, mat(0x33291f, 0.92), -0.21, 0.21, 0.5, 0.58, 0.085, 0.11)
  slab(overcoat, mat(0x2a231c, 0.92), -0.16, 0.16, 0.98, 1.08, -0.06, 0.08)
  for (const by of [0.34, 0.7]) {
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), black)
    button.position.set(0.03, by, 0.1)
    overcoat.add(button)
  }
  // Fedora on the next hook.
  const hat = new THREE.Group()
  hat.position.set(0.16, 1.58, -0.1)
  hat.rotation.z = -0.2
  coatsGroup.add(hat)
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.022, 20), mat(0x2f2a24, 0.86))
  brim.castShadow = true
  hat.add(brim)
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.13, 0.14, 18), mat(0x342e27, 0.86))
  crown.position.y = 0.075
  crown.castShadow = true
  hat.add(crown)
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.134, 0.035, 18), mat(0x15120f, 0.7))
  band.position.y = 0.03
  hat.add(band)
  // Furled umbrella leaning against the pole.
  const umbrella = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.012, 0.94, 8), black)
  umbrella.position.set(0.24, 0.5, 0.16)
  umbrella.rotation.z = 0.16
  umbrella.rotation.x = -0.1
  umbrella.castShadow = true
  coatsGroup.add(umbrella)
  const crook = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 14, Math.PI), mat(0x5a3a22, 0.6))
  crook.position.set(0.165, 0.99, 0.2)
  crook.rotation.z = -0.16
  coatsGroup.add(crook)
  solids.push(aabb(4.02, 4.58, 0, 1.96, -2.63, -2.09))

  // --- Aspidistra in a brass pot in the front-left corner ---

  const plant = new THREE.Group()
  plant.name = 'so-plant'
  plant.position.set(-4.72, 0, -2.55)
  group.add(plant)
  const plantPot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.38, 16), potMat)
  plantPot.position.y = 0.19
  plantPot.castShadow = true
  plantPot.receiveShadow = true
  plant.add(plantPot)
  const plantRim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.028, 8, 20), brass)
  plantRim.rotation.x = Math.PI / 2
  plantRim.position.y = 0.38
  plant.add(plantRim)
  const plantSoil = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 16), mat(0x2e2116, 0.98))
  plantSoil.position.y = 0.375
  plant.add(plantSoil)
  for (let i = 0; i < 11; i += 1) {
    const a = (i / 11) * Math.PI * 2
    const lean = 0.3 + (i % 3) * 0.16
    const len = 0.62 + (i % 4) * 0.1
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, len, 6), mat(0x3a5236, 0.9))
    stem.position.set(Math.cos(a) * 0.12, 0.4 + len / 2, Math.sin(a) * 0.12)
    stem.rotation.z = Math.cos(a) * lean * 0.45
    stem.rotation.x = -Math.sin(a) * lean * 0.45
    plant.add(stem)
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), plantMat)
    leaf.scale.set(0.42, 1.55, 0.1)
    leaf.position.set(Math.cos(a) * (0.14 + Math.sin(lean) * len * 0.6), 0.42 + len + 0.18, Math.sin(a) * (0.14 + Math.sin(lean) * len * 0.6))
    leaf.rotation.y = -a
    leaf.rotation.z = Math.cos(a) * 0.34
    leaf.rotation.x = Math.sin(a) * 0.34
    leaf.castShadow = true
    plant.add(leaf)
  }
  solids.push(aabb(-5.05, -4.4, 0, 1.4, -2.9, -2.2))

  // --- Oxblood rug in front of the desk ---

  const rugMat = new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 0.96 })
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 3.0), rugMat)
  rug.rotation.x = -Math.PI / 2
  rug.position.set(0.5, 0.012, 0.55)
  rug.receiveShadow = true
  group.add(rug)

  // --- Warm room fill ---

  const roomFill = new THREE.PointLight(0xffc888, 0.32, 8, 2)
  roomFill.position.set(0.8, 2.6, 0.4)
  group.add(roomFill)

  // --- Dust motes in the window light ---

  let moteSeed = 53
  const moteRand = (): number => {
    moteSeed = (moteSeed * 1103515245 + 12345) % 2147483648
    return moteSeed / 2147483648
  }
  const moteCount = 42
  const moteBase = new Float32Array(moteCount * 3)
  const motePhase = new Float32Array(moteCount)
  for (let i = 0; i < moteCount; i += 1) {
    moteBase[i * 3] = -4.0 + moteRand() * 2.6
    moteBase[i * 3 + 1] = 0.7 + moteRand() * 1.9
    moteBase[i * 3 + 2] = 1.0 + moteRand() * 2.2
    motePhase[i] = moteRand() * Math.PI * 2
  }
  const motePositions = new Float32Array(moteBase)
  const moteGeo = new THREE.BufferGeometry()
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3))
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: 0xffe6bc,
      size: 0.028,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  )
  motes.name = 'so-dust'
  group.add(motes)

  const props = {
    ledger: ledgerGroup,
    diary: diaryGroup,
    files: filesGroup,
    safe: safeGroup,
    books: booksGroup,
    certificates: certificatesGroup,
    window: windowGroup,
    coats: coatsGroup,
    clock: clockGroup,
  }

  return {
    group,
    solids,
    floors,
    spawn: new THREE.Vector3(4.02, 0, -1.55),
    spawnYaw: 0,
    props,
    update(elapsed: number): void {
      deskLampLight.intensity = 0.62 + Math.sin(elapsed * 6.1) * 0.026 + Math.sin(elapsed * 17.0) * 0.012
      roomFill.intensity = 0.32 + Math.sin(elapsed * 1.7) * 0.018
      for (let i = 0; i < moteCount; i += 1) {
        const ph = motePhase[i]!
        motePositions[i * 3] = moteBase[i * 3]! + Math.sin(elapsed * 0.19 + ph) * 0.13
        motePositions[i * 3 + 1] = moteBase[i * 3 + 1]! + Math.sin(elapsed * 0.31 + ph * 1.5) * 0.09
        motePositions[i * 3 + 2] = moteBase[i * 3 + 2]! + Math.cos(elapsed * 0.16 + ph) * 0.11
      }
      moteGeo.attributes.position!.needsUpdate = true
    },
  }
}
