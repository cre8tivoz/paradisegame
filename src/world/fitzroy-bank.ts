import * as THREE from 'three'
import { BANK } from '../materials/palette.ts'
import type { WalkableRegion } from './collision.ts'
import { aabb, mat, slab, walk } from './kit.ts'

/**
 * The National Bank, Fitzroy Street branch. Chapter 2, scene 6.
 *
 * The morning after Sterling's office. One banking chamber, three walls, built
 * from the same kit as the station and the rooms before it: cream plaster
 * above a dark green dado, terrazzo tiles underfoot, a long mahogany teller
 * counter with a brass grille across the back left, the branch vault set into
 * the back wall on the right, a sash window onto Fitzroy Street between them,
 * and the manager's bay in the middle of the counter where Mr Barrow stands
 * with the trust ledger and the withdrawal slips.
 *
 * Everything is a primitive against the BANK palette. Generated textures are
 * the terrazzo floor, the plaster walls, the marble counter top, Fitzroy
 * Street in the morning, the bank sign, the clock face, the desk calendar, the
 * account ledger, the withdrawal slips, the savings poster, the hours notice,
 * the frosted door glass, the counter plaques, the vault plate and the rug.
 */

export interface FitzroyBank {
  readonly group: THREE.Group
  readonly solids: THREE.Box3[]
  readonly floors: WalkableRegion[]
  readonly spawn: THREE.Vector3
  readonly spawnYaw: number
  readonly props: {
    readonly counter: THREE.Object3D
    readonly account: THREE.Object3D
    readonly slips: THREE.Object3D
    readonly calendar: THREE.Object3D
    readonly vault: THREE.Object3D
    readonly window: THREE.Object3D
    readonly clock: THREE.Object3D
    readonly poster: THREE.Object3D
    readonly ledge: THREE.Object3D
  }
  update(elapsed: number): void
}

export const BANK_MORETTI_POSITION = new THREE.Vector3(4.2, 0, 0.4)
export const BANK_MORETTI_FACING = 2.35
export const BANK_BARROW_POSITION = new THREE.Vector3(2.4, 0, 3.16)
export const BANK_BARROW_FACING = Math.PI

const X0 = -5.4
const X1 = 5.4
const Z0 = -3.4
const Z1 = 3.8
const H = 3.2
const WALL = 0.14
const ZI = Z1 - WALL
const DTOP = 1.06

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

/** Cream terrazzo with sage inlays, four tiles to a repeat. */
function terrazzoTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#d8cfb6'
    ctx.fillRect(0, 0, 512, 512)
    let s = 7731
    const rnd = (): number => {
      s = (s * 1103515245 + 12345) % 2147483648
      return s / 2147483648
    }
    const chips = [
      'rgba(120, 104, 78, 0.34)',
      'rgba(86, 104, 88, 0.32)',
      'rgba(246, 239, 219, 0.5)',
      'rgba(150, 130, 100, 0.28)',
      'rgba(60, 76, 64, 0.26)',
    ]
    for (let i = 0; i < 460; i += 1) {
      ctx.fillStyle = chips[Math.floor(rnd() * chips.length)]!
      const cx = rnd() * 512
      const cy = rnd() * 512
      const r = 2 + rnd() * 5
      ctx.beginPath()
      ctx.moveTo(cx - r, cy)
      ctx.lineTo(cx, cy - r * (0.6 + rnd() * 0.6))
      ctx.lineTo(cx + r, cy)
      ctx.lineTo(cx, cy + r * (0.6 + rnd() * 0.6))
      ctx.closePath()
      ctx.fill()
    }
    for (let i = 0; i <= 4; i += 1) {
      ctx.fillStyle = 'rgba(96, 88, 70, 0.5)'
      ctx.fillRect(i * 128 - 1, 0, 2, 512)
      ctx.fillRect(0, i * 128 - 1, 512, 2)
    }
    for (let gy = 0; gy < 4; gy += 1) {
      for (let gx = 0; gx < 4; gx += 1) {
        const cx = gx * 128 + 64
        const cy = gy * 128 + 64
        ctx.strokeStyle = 'rgba(74, 96, 81, 0.5)'
        ctx.lineWidth = 3
        ctx.strokeRect(cx - 42, cy - 42, 84, 84)
        ctx.fillStyle = 'rgba(74, 96, 81, 0.62)'
        ctx.beginPath()
        ctx.moveTo(cx, cy - 23)
        ctx.lineTo(cx + 23, cy)
        ctx.lineTo(cx, cy + 23)
        ctx.lineTo(cx - 23, cy)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = 'rgba(228, 219, 196, 0.88)'
        ctx.beginPath()
        ctx.moveTo(cx, cy - 10)
        ctx.lineTo(cx + 10, cy)
        ctx.lineTo(cx, cy + 10)
        ctx.lineTo(cx - 10, cy)
        ctx.closePath()
        ctx.fill()
      }
    }
  })
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(5.4, 3.6)
  return tex
}

/** Cream plaster with soft panel bands and a little mottling. */
function plasterTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 128)
    g.addColorStop(0, '#e6dcc4')
    g.addColorStop(1, '#d7cbae')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 128)
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 246, 224, 0.18)' : 'rgba(90, 78, 58, 0.05)'
      ctx.fillRect(i * 64, 0, 64, 128)
      ctx.fillStyle = 'rgba(122, 104, 76, 0.16)'
      ctx.fillRect(i * 64, 0, 1.5, 128)
      ctx.fillStyle = 'rgba(255, 248, 230, 0.2)'
      ctx.fillRect(i * 64 + 3, 0, 1, 128)
    }
    let s = 991
    const rnd = (): number => {
      s = (s * 1103515245 + 12345) % 2147483648
      return s / 2147483648
    }
    for (let i = 0; i < 170; i += 1) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255, 250, 235, 0.07)' : 'rgba(80, 68, 50, 0.05)'
      ctx.fillRect(rnd() * 512, rnd() * 128, 10 + rnd() * 26, 3 + rnd() * 8)
    }
  })
}

/** Polished cream marble for the counter top. */
function counterMarbleTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 128, (ctx) => {
    ctx.fillStyle = '#dcd3bd'
    ctx.fillRect(0, 0, 512, 128)
    const sheen = ctx.createLinearGradient(0, 0, 512, 128)
    sheen.addColorStop(0, 'rgba(255, 250, 236, 0.35)')
    sheen.addColorStop(0.45, 'rgba(255, 250, 236, 0)')
    sheen.addColorStop(1, 'rgba(120, 110, 88, 0.12)')
    ctx.fillStyle = sheen
    ctx.fillRect(0, 0, 512, 128)
    const veins: Array<[number, number, number, number, number, number]> = [
      [0, 30, 150, 52, 300, 22],
      [120, 96, 260, 70, 420, 104],
      [220, 12, 330, 42, 512, 30],
      [0, 84, 90, 108, 210, 88],
      [340, 72, 410, 116, 512, 92],
    ]
    veins.forEach(([x0, y0, cx, cy, x1, y1], i) => {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(92, 108, 96, 0.34)' : 'rgba(150, 140, 118, 0.4)'
      ctx.lineWidth = i % 2 === 0 ? 2 : 1.2
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.quadraticCurveTo(cx, cy, x1, y1)
      ctx.stroke()
    })
    for (let i = 0; i < 40; i += 1) {
      ctx.fillStyle = 'rgba(110, 100, 80, 0.16)'
      ctx.fillRect((i * 97) % 512, (i * 53) % 128, 2, 1)
    }
  })
}

/** Morning on Fitzroy Street: low shops, a plane tree, a tram and a car. */
function streetTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 384, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 200)
    sky.addColorStop(0, '#9db9cc')
    sky.addColorStop(0.5, '#d5e2e0')
    sky.addColorStop(1, '#f4e0b4')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 512, 210)
    // Soft morning cloud.
    ctx.fillStyle = 'rgba(255, 248, 232, 0.55)'
    for (const [cx, cy, rx, ry] of [[96, 58, 52, 16], [140, 48, 36, 14], [408, 84, 60, 16]] as const) {
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    // Far rooftops.
    ctx.fillStyle = '#7f7668'
    for (let i = 0; i < 8; i += 1) {
      const bx = i * 68 + (i % 2) * 14
      ctx.fillRect(bx, 124 + (i % 3) * 10, 58, 84)
      ctx.fillStyle = '#6f6658'
      ctx.fillRect(bx, 118 + (i % 3) * 10, 58, 7)
      ctx.fillStyle = '#7f7668'
    }
    // Shop row across the street.
    const shops: Array<[string, string, string, string]> = [
      ['CAFE', '#7a2f2b', '#efe3c8', '#4c1a17'],
      ['NEWSAGENT', '#3e5a48', '#e6e2d2', '#264134'],
      ['BAKERY', '#8a6a30', '#f0e2bc', '#5a431a'],
      ['CHEMIST', '#3a4c5e', '#dfe5e6', '#22303d'],
      ['MILK BAR', '#5a4a32', '#eadfbe', '#3a2f1e'],
    ]
    ctx.fillStyle = '#6b5847'
    ctx.fillRect(0, 196, 512, 120)
    shops.forEach(([name, fascia, panel, awning], i) => {
      const x = i * 104 + 4
      const w = 96
      ctx.fillStyle = '#93876c'
      ctx.fillRect(x, 68, w, 124)
      ctx.fillStyle = '#a2957a'
      ctx.fillRect(x, 68, w, 6)
      for (const wx of [x + 14, x + 58]) {
        ctx.fillStyle = '#ece0c6'
        ctx.fillRect(wx, 82, 24, 38)
        ctx.fillStyle = '#55636b'
        ctx.fillRect(wx + 2, 84, 20, 34)
        ctx.fillStyle = 'rgba(242, 232, 212, 0.7)'
        ctx.fillRect(wx + 2, 84, 20, 12)
      }
      ctx.fillStyle = panel
      ctx.fillRect(x + 4, 212, w - 8, 76)
      ctx.fillStyle = '#3e4a50'
      ctx.fillRect(x + 10, 220, 50, 58)
      ctx.fillRect(x + 68, 220, 20, 66)
      ctx.fillStyle = 'rgba(255, 232, 176, 0.3)'
      ctx.fillRect(x + 12, 222, 46, 12)
      ctx.fillStyle = fascia
      ctx.fillRect(x, 196, w, 26)
      ctx.fillStyle = '#f3e6c4'
      ctx.font = '700 12px Georgia, serif'
      ctx.textAlign = 'center'
      ctx.fillText(name, x + w / 2, 214)
      ctx.textAlign = 'left'
      for (let s = 0; s < 8; s += 1) {
        ctx.fillStyle = s % 2 === 0 ? awning : '#ece0c4'
        ctx.fillRect(x + 2 + s * 11.5, 222, 12, 14)
      }
      ctx.fillStyle = 'rgba(20, 12, 8, 0.25)'
      ctx.fillRect(x + 2, 236, w - 4, 4)
    })
    // Footpath and road.
    ctx.fillStyle = '#c2b498'
    ctx.fillRect(0, 316, 512, 30)
    ctx.fillStyle = '#948f84'
    ctx.fillRect(0, 346, 512, 10)
    ctx.fillStyle = '#5d6264'
    ctx.fillRect(0, 356, 512, 28)
    // Plane tree on the right kerb.
    ctx.fillStyle = '#5a4d3c'
    ctx.fillRect(462, 78, 9, 252)
    ctx.fillStyle = '#4e6a48'
    for (const [tx, ty, tr] of [[440, 96, 28], [480, 80, 30], [462, 62, 30], [424, 120, 20], [496, 116, 22]] as const) {
      ctx.beginPath()
      ctx.ellipse(tx, ty, tr, tr * 0.78, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(166, 190, 118, 0.5)'
    for (const [tx, ty, tr] of [[430, 84, 14], [468, 54, 14], [490, 104, 12]] as const) {
      ctx.beginPath()
      ctx.ellipse(tx, ty, tr, tr * 0.7, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    // Green-and-cream tram heading up Fitzroy Street.
    ctx.fillStyle = '#3a6250'
    ctx.beginPath()
    ctx.roundRect(64, 280, 190, 62, 9)
    ctx.fill()
    ctx.fillStyle = '#eadfbe'
    ctx.fillRect(64, 320, 190, 14)
    ctx.fillStyle = '#d3dcd4'
    for (let i = 0; i < 6; i += 1) ctx.fillRect(76 + i * 28, 290, 21, 19)
    ctx.fillStyle = '#1f2422'
    for (const wx of [96, 220]) {
      ctx.beginPath()
      ctx.arc(wx, 344, 9, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#f0e4c2'
    ctx.font = '700 11px Georgia, serif'
    ctx.fillText('16', 72, 298)
    // Small delivery van beyond the tram.
    ctx.fillStyle = '#b9a070'
    ctx.beginPath()
    ctx.roundRect(292, 328, 74, 32, 5)
    ctx.fill()
    ctx.fillStyle = '#4b585f'
    ctx.fillRect(322, 334, 20, 11)
    ctx.fillStyle = '#1e2022'
    for (const wx of [308, 350]) {
      ctx.beginPath()
      ctx.arc(wx, 362, 7, 0, Math.PI * 2)
      ctx.fill()
    }
    // Pedestrians on the footpath.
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
    person(392, 318, '#5b3a4a', '#2b2f38')
    person(424, 316, '#3d4f63', '#332d26')
    // Cool morning wash from the right, warm at the horizon.
    const glow = ctx.createLinearGradient(0, 0, 512, 384)
    glow.addColorStop(0, 'rgba(255, 226, 170, 0.2)')
    glow.addColorStop(0.5, 'rgba(255, 226, 170, 0.03)')
    glow.addColorStop(1, 'rgba(24, 28, 26, 0.14)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 512, 384)
  })
}

/** Bronze-and-enamel board over the counter: the bank's name. */
function bankSignTexture(): THREE.CanvasTexture {
  return canvasTexture(768, 160, (ctx) => {
    ctx.fillStyle = '#1c2a22'
    ctx.fillRect(0, 0, 768, 160)
    ctx.strokeStyle = '#b9924c'
    ctx.lineWidth = 6
    ctx.strokeRect(9, 9, 750, 142)
    ctx.strokeStyle = 'rgba(185, 146, 76, 0.55)'
    ctx.lineWidth = 2
    ctx.strokeRect(21, 21, 726, 118)
    ctx.fillStyle = '#d6b168'
    ctx.textAlign = 'center'
    ctx.font = '700 58px Georgia, serif'
    ctx.fillText('THE NATIONAL BANK', 384, 82)
    ctx.font = '700 22px Georgia, serif'
    ctx.fillStyle = 'rgba(214, 177, 104, 0.88)'
    ctx.fillText('FITZROY STREET BRANCH', 384, 118)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#b9924c'
    for (const cx of [24, 744]) {
      for (const cy of [24, 136]) {
        ctx.beginPath()
        ctx.arc(cx, cy, 4, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  })
}

/** The bank clock on the back wall: ten past nine. */
function clockTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#efe6cc'
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#e2d6b6'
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
    const hand = (angle: number, length: number, width: number): void => {
      ctx.strokeStyle = '#241d16'
      ctx.lineWidth = width
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(128 - Math.sin(angle) * 12, 128 + Math.cos(angle) * 12)
      ctx.lineTo(128 + Math.sin(angle) * length, 128 - Math.cos(angle) * length)
      ctx.stroke()
    }
    hand(((9 + 10 / 60) / 12) * Math.PI * 2, 56, 7)
    hand((10 / 60) * Math.PI * 2, 86, 5)
    ctx.fillStyle = '#b9924c'
    ctx.beginPath()
    ctx.arc(128, 128, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
  })
}

/** Tear-off desk calendar: Monday, 28 February 1994. */
function calendarTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 300, (ctx) => {
    ctx.fillStyle = '#f1e8d2'
    ctx.fillRect(0, 0, 256, 300)
    ctx.fillStyle = '#2f4439'
    ctx.fillRect(0, 0, 256, 62)
    ctx.fillStyle = '#f0e4c4'
    ctx.textAlign = 'center'
    ctx.font = '700 26px Georgia, serif'
    ctx.fillText('FEBRUARY 1994', 128, 41)
    ctx.fillStyle = '#8e2a22'
    ctx.font = '700 156px Georgia, serif'
    ctx.fillText('28', 128, 208)
    ctx.fillStyle = '#3d3326'
    ctx.font = '700 26px Georgia, serif'
    ctx.fillText('MONDAY', 128, 268)
    ctx.strokeStyle = 'rgba(142, 42, 34, 0.55)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(40, 226)
    ctx.lineTo(216, 226)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(70, 60, 44, 0.34)'
    ctx.strokeRect(5, 5, 246, 290)
    ctx.textAlign = 'left'
  })
}

/** The bank's copy of the trust ledger, open on the counter. */
function ledgerTexture(): THREE.CanvasTexture {
  return canvasTexture(768, 480, (ctx) => {
    ctx.fillStyle = '#efe6d0'
    ctx.fillRect(0, 0, 768, 480)
    const gutter = ctx.createLinearGradient(352, 0, 416, 0)
    gutter.addColorStop(0, 'rgba(90, 72, 48, 0.04)')
    gutter.addColorStop(0.5, 'rgba(70, 55, 36, 0.44)')
    gutter.addColorStop(1, 'rgba(90, 72, 48, 0.04)')
    ctx.fillStyle = gutter
    ctx.fillRect(352, 0, 64, 480)
    ctx.strokeStyle = 'rgba(110, 128, 140, 0.32)'
    ctx.lineWidth = 1.4
    for (let y = 162; y < 400; y += 38) {
      ctx.beginPath()
      ctx.moveTo(18, y)
      ctx.lineTo(350, y)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(412, y)
      ctx.lineTo(748, y)
      ctx.stroke()
    }
    // Left page: the account.
    ctx.fillStyle = '#3d3326'
    ctx.font = '700 27px Georgia, serif'
    ctx.fillText('TRUST ACCOUNT', 22, 50)
    ctx.font = 'italic 18px Georgia, serif'
    ctx.fillText('C. — E. Sterling, trustee', 22, 78)
    ctx.font = '700 12px Georgia, serif'
    ctx.fillText('DATE', 22, 118)
    ctx.fillText('PARTICULARS', 86, 118)
    ctx.textAlign = 'right'
    ctx.fillText('WITHDRAWAL', 286, 118)
    ctx.fillText('BALANCE', 344, 118)
    ctx.textAlign = 'left'
    const rows: Array<[string, string, string, string, string]> = [
      ['Feb 1', 'Balance brought forward', '', '6,000.00', '#3c4650'],
      ['Feb 3', 'S. Sterling — drawings', '1,500.00', '4,500.00', '#3c4650'],
      ['Feb 10', 'S. Sterling — drawings', '1,500.00', '3,000.00', '#3c4650'],
      ['Feb 17', 'S. Sterling — drawings', '1,500.00', '1,500.00', '#3c4650'],
      ['Feb 22', 'CASH — counter', '1,500.00', 'NIL', '#8e2a22'],
      ['Feb 23', 'Account closed', '—', 'NIL', '#8e2a22'],
    ]
    rows.forEach((row, i) => {
      const y = 156 + i * 38
      ctx.fillStyle = row[4]
      ctx.font = 'italic 15px Georgia, serif'
      ctx.fillText(row[0], 22, y)
      ctx.fillText(row[1], 82, y)
      ctx.textAlign = 'right'
      ctx.fillText(row[2], 286, y)
      ctx.fillText(row[3], 344, y)
      ctx.textAlign = 'left'
    })
    ctx.strokeStyle = 'rgba(142, 42, 34, 0.7)'
    ctx.lineWidth = 2
    ctx.strokeRect(16, 302, 330, 36)
    // Right page: the slips.
    ctx.fillStyle = '#3d3326'
    ctx.font = '700 25px Georgia, serif'
    ctx.fillText('WITHDRAWAL SLIPS', 424, 50)
    ctx.font = 'italic 17px Georgia, serif'
    ctx.fillText('Branch copy — Fitzroy Street', 424, 78)
    ctx.font = '700 12px Georgia, serif'
    ctx.fillText('NO.', 424, 118)
    ctx.fillText('DATE', 498, 118)
    ctx.textAlign = 'right'
    ctx.fillText('AMOUNT', 628, 118)
    ctx.textAlign = 'left'
    ctx.fillText('SIGNED', 648, 118)
    const slips: Array<[string, string, string, string, boolean]> = [
      ['0417', '03 Feb', '$1,500', 'E. Sterling', false],
      ['0432', '10 Feb', '$1,500', 'E. Sterling', false],
      ['0451', '17 Feb', '$1,500', 'E. Sterling', false],
      ['0468', '22 Feb', '$1,500', 'E. Sterling', true],
    ]
    slips.forEach((slip, i) => {
      const y = 156 + i * 40
      ctx.fillStyle = slip[4] ? '#8e2a22' : '#3c4650'
      ctx.font = slip[4] ? '700 16px Georgia, serif' : 'italic 16px Georgia, serif'
      ctx.fillText(slip[0], 424, y)
      ctx.fillText(slip[1], 496, y)
      ctx.textAlign = 'right'
      ctx.fillText(slip[2], 630, y)
      ctx.textAlign = 'left'
      ctx.fillText(slip[3], 648, y)
    })
    ctx.strokeStyle = 'rgba(142, 42, 34, 0.8)'
    ctx.lineWidth = 2.4
    ctx.strokeRect(416, 268, 332, 40)
    ctx.fillStyle = '#8e2a22'
    ctx.font = '700 19px Georgia, serif'
    ctx.fillText('Slip 0468 — time 3.10 p.m.', 424, 356)
    ctx.fillStyle = '#3c4650'
    ctx.font = 'italic 17px Georgia, serif'
    ctx.fillText('Account closed 23 Feb', 424, 394)
    ctx.fillText('Cash — balance in full', 424, 422)
    ctx.strokeStyle = 'rgba(60, 54, 44, 0.6)'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(540, 448)
    ctx.bezierCurveTo(560, 430, 574, 460, 592, 442)
    ctx.bezierCurveTo(606, 430, 616, 452, 634, 440)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(70, 60, 44, 0.34)'
    ctx.lineWidth = 2
    ctx.strokeRect(8, 8, 752, 464)
  })
}

/** The last withdrawal slip, on top of the tray: 3.10 p.m., 22 February. */
function slipTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 352, (ctx) => {
    ctx.fillStyle = '#f5ecd8'
    ctx.fillRect(0, 0, 512, 352)
    ctx.strokeStyle = '#2f4439'
    ctx.lineWidth = 4
    ctx.strokeRect(12, 12, 488, 328)
    ctx.strokeStyle = 'rgba(47, 68, 57, 0.45)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(22, 22, 468, 308)
    ctx.fillStyle = '#2f4439'
    ctx.font = '700 24px Georgia, serif'
    ctx.fillText('THE NATIONAL BANK', 36, 58)
    ctx.font = 'italic 16px Georgia, serif'
    ctx.fillText('Fitzroy Street Branch', 36, 82)
    ctx.fillStyle = '#8e2a22'
    ctx.font = '700 20px Georgia, serif'
    ctx.textAlign = 'right'
    ctx.fillText('No. 0468', 476, 58)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#3d3326'
    ctx.font = '700 18px Georgia, serif'
    ctx.fillText('WITHDRAWAL', 36, 118)
    const fields: Array<[string, string, string]> = [
      ['Date', '22 February 1994', '#2c3540'],
      ['Amount', '$1,500-00', '#2c3540'],
      ['Time', '3.10 p.m.', '#8e2a22'],
    ]
    fields.forEach(([label, value, color], i) => {
      const y = 158 + i * 42
      ctx.fillStyle = '#6a5c48'
      ctx.font = '700 14px Georgia, serif'
      ctx.fillText(label.toUpperCase(), 36, y)
      ctx.fillStyle = color
      ctx.font = 'italic 22px Georgia, serif'
      ctx.fillText(value, 140, y)
      ctx.strokeStyle = 'rgba(110, 128, 140, 0.4)'
      ctx.beginPath()
      ctx.moveTo(136, y + 10)
      ctx.lineTo(476, y + 10)
      ctx.stroke()
    })
    ctx.fillStyle = '#6a5c48'
    ctx.font = '700 14px Georgia, serif'
    ctx.fillText('SIGNED', 36, 300)
    ctx.fillStyle = '#2c3540'
    ctx.font = 'italic 32px Georgia, serif'
    ctx.fillText('E. Sterling', 140, 306)
    ctx.strokeStyle = 'rgba(142, 42, 34, 0.75)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(436, 286, 32, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = 'rgba(142, 42, 34, 0.8)'
    ctx.font = '700 14px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.fillText('PAID', 436, 291)
    ctx.textAlign = 'left'
  })
}

/** Savings poster on the right wall. */
function posterTexture(): THREE.CanvasTexture {
  return canvasTexture(384, 512, (ctx) => {
    ctx.fillStyle = '#efe5cc'
    ctx.fillRect(0, 0, 384, 512)
    ctx.strokeStyle = '#2f4439'
    ctx.lineWidth = 7
    ctx.strokeRect(10, 10, 364, 492)
    ctx.strokeStyle = 'rgba(47, 68, 57, 0.5)'
    ctx.lineWidth = 2
    ctx.strokeRect(22, 22, 340, 468)
    ctx.fillStyle = '#2f4439'
    ctx.textAlign = 'center'
    ctx.font = '700 17px Georgia, serif'
    ctx.fillText('T H E   N A T I O N A L   B A N K', 192, 62)
    // Sunburst with the bank monogram.
    const cx = 192
    const cy = 176
    ctx.fillStyle = '#d8b472'
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a - 0.07) * 56, cy + Math.sin(a - 0.07) * 56)
      ctx.lineTo(cx + Math.cos(a) * 92, cy + Math.sin(a) * 92)
      ctx.lineTo(cx + Math.cos(a + 0.07) * 56, cy + Math.sin(a + 0.07) * 56)
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillStyle = '#2f4439'
    ctx.beginPath()
    ctx.arc(cx, cy, 54, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#d8b472'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(cx, cy, 45, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#e9d9a8'
    ctx.font = '700 44px Georgia, serif'
    ctx.fillText('NB', cx, cy + 16)
    ctx.fillStyle = '#2f4439'
    ctx.font = '700 42px Georgia, serif'
    ctx.fillText('A SECURE', 192, 322)
    ctx.fillText('FUTURE', 192, 366)
    ctx.fillStyle = '#5a4a36'
    ctx.font = 'italic 23px Georgia, serif'
    ctx.fillText('starts with a deposit.', 192, 402)
    ctx.fillStyle = '#2f4439'
    ctx.fillRect(24, 432, 336, 56)
    ctx.fillStyle = '#f0e4c4'
    ctx.font = '700 18px Georgia, serif'
    ctx.fillText('FITZROY STREET BRANCH', 192, 466)
    ctx.textAlign = 'left'
  })
}

/** Branch hours notice on the right wall, above the writing ledge. */
function hoursTexture(): THREE.CanvasTexture {
  return canvasTexture(384, 440, (ctx) => {
    ctx.fillStyle = '#efe5cc'
    ctx.fillRect(0, 0, 384, 440)
    ctx.strokeStyle = '#3b2a1d'
    ctx.lineWidth = 6
    ctx.strokeRect(9, 9, 366, 422)
    ctx.fillStyle = '#2f4439'
    ctx.textAlign = 'center'
    ctx.font = '700 29px Georgia, serif'
    ctx.fillText('THE NATIONAL BANK', 192, 64)
    ctx.fillStyle = '#3d3326'
    ctx.font = '700 21px Georgia, serif'
    ctx.fillText('FITZROY STREET BRANCH', 192, 98)
    ctx.strokeStyle = 'rgba(61, 51, 38, 0.5)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(70, 118)
    ctx.lineTo(314, 118)
    ctx.stroke()
    ctx.fillStyle = '#8e2a22'
    ctx.font = '700 32px Georgia, serif'
    ctx.fillText('OPEN', 192, 164)
    ctx.fillStyle = '#3c4650'
    ctx.font = 'italic 21px Georgia, serif'
    ctx.fillText('Monday to Thursday', 192, 212)
    ctx.font = '700 23px Georgia, serif'
    ctx.fillText('10 a.m. – 3 p.m.', 192, 244)
    ctx.font = 'italic 21px Georgia, serif'
    ctx.fillText('Friday', 192, 290)
    ctx.font = '700 23px Georgia, serif'
    ctx.fillText('10 a.m. – 5 p.m.', 192, 322)
    ctx.fillStyle = '#5a4a36'
    ctx.font = '600 15px Georgia, serif'
    ctx.fillText('SAVINGS  ·  TRUST  ·  TERM DEPOSITS', 192, 388)
    ctx.textAlign = 'left'
  })
}

/** Frosted glass in the front door, with the bank's monogram. */
function doorGlassTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 192, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 128, 192)
    grad.addColorStop(0, '#d6ddd0')
    grad.addColorStop(0.5, '#b4c0b2')
    grad.addColorStop(1, '#ccd4c6')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 128, 192)
    ctx.strokeStyle = 'rgba(250, 245, 225, 0.5)'
    ctx.lineWidth = 2
    for (let i = 0; i < 8; i += 1) {
      ctx.beginPath()
      ctx.moveTo(0, 18 + i * 26)
      ctx.lineTo(128, 4 + i * 26)
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(38, 58, 46, 0.8)'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(64, 88, 40, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = 'rgba(38, 58, 46, 0.85)'
    ctx.font = '700 42px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.fillText('NB', 64, 104)
    ctx.font = '700 11px Georgia, serif'
    ctx.fillText('NATIONAL BANK', 64, 150)
    ctx.textAlign = 'left'
  })
}

/** Engraved brass plate on the vault frame. */
function vaultPlateTexture(): THREE.CanvasTexture {
  return canvasTexture(384, 96, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 96)
    g.addColorStop(0, '#c09a52')
    g.addColorStop(0.5, '#9a7a38')
    g.addColorStop(1, '#7c602c')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 384, 96)
    ctx.strokeStyle = '#e2c482'
    ctx.lineWidth = 4
    ctx.strokeRect(4, 4, 376, 88)
    ctx.fillStyle = '#2a2014'
    ctx.textAlign = 'center'
    ctx.font = '700 21px Georgia, serif'
    ctx.fillText('THE NATIONAL BANK', 192, 38)
    ctx.font = '700 28px Georgia, serif'
    ctx.fillText('VAULT', 192, 76)
    ctx.textAlign = 'left'
  })
}

/** Brass plaque for the front of the counter. */
function plaqueTexture(text: string): THREE.CanvasTexture {
  return canvasTexture(384, 96, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 96)
    g.addColorStop(0, '#c6a05a')
    g.addColorStop(0.5, '#a5833f')
    g.addColorStop(1, '#836630')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 384, 96)
    ctx.strokeStyle = '#e2c482'
    ctx.lineWidth = 4
    ctx.strokeRect(5, 5, 374, 86)
    ctx.fillStyle = '#2a2014'
    ctx.textAlign = 'center'
    ctx.font = '700 38px Georgia, serif'
    ctx.fillText(text, 192, 63)
    ctx.textAlign = 'left'
  })
}

/** Green runner rug in front of the counter. */
function rugTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 128, (ctx) => {
    ctx.fillStyle = '#2f4a3b'
    ctx.fillRect(0, 0, 512, 128)
    ctx.strokeStyle = '#1f332a'
    ctx.lineWidth = 14
    ctx.strokeRect(7, 7, 498, 114)
    ctx.strokeStyle = '#c0a066'
    ctx.lineWidth = 3
    ctx.strokeRect(20, 20, 472, 88)
    ctx.strokeStyle = 'rgba(192, 160, 102, 0.55)'
    ctx.lineWidth = 1.6
    ctx.strokeRect(28, 28, 456, 72)
    ctx.fillStyle = '#c0a066'
    for (let i = 0; i < 9; i += 1) {
      const cx = 60 + i * 49
      ctx.beginPath()
      ctx.moveTo(cx, 46)
      ctx.lineTo(cx + 14, 64)
      ctx.lineTo(cx, 82)
      ctx.lineTo(cx - 14, 64)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#2f4a3b'
      ctx.beginPath()
      ctx.moveTo(cx, 54)
      ctx.lineTo(cx + 7, 64)
      ctx.lineTo(cx, 74)
      ctx.lineTo(cx - 7, 64)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#c0a066'
    }
  })
}

export function buildFitzroyBank(): FitzroyBank {
  const group = new THREE.Group()
  group.name = 'fitzroy-bank'
  const solids: THREE.Box3[] = []
  const floors: WalkableRegion[] = []

  // --- Materials ---

  const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: terrazzoTexture(), roughness: 0.42 })
  const wall = new THREE.MeshStandardMaterial({ color: 0xffffff, map: plasterTexture(), roughness: 0.92 })
  const wainscot = mat(BANK.wainscot, 0.46)
  const wainscotDark = mat(BANK.wainscotDark, 0.52)
  const trim = mat(BANK.trim, 0.76)
  const mahogany = mat(BANK.mahogany, 0.6)
  const mahoganyDark = mat(BANK.mahoganyDark, 0.66)
  const marble = new THREE.MeshStandardMaterial({ color: 0xffffff, map: counterMarbleTexture(), roughness: 0.32 })
  const brass = mat(BANK.brass, 0.32, 0.68)
  const brassDark = mat(BANK.brassDark, 0.46, 0.55)
  const black = mat(BANK.black ?? 0x1a1613, 0.62)
  const cream = mat(0xe9dfc8, 0.9)
  const paperMat = mat(BANK.paper, 0.92)
  const leather = mat(BANK.leather, 0.72)
  const leatherDark = mat(BANK.leatherDark, 0.8)
  const steel = mat(BANK.steel, 0.55, 0.4)
  const steelMid = mat(BANK.steelMid, 0.5, 0.42)
  const steelDark = mat(BANK.steelDark, 0.6, 0.35)
  const steelLight = mat(BANK.steelLight, 0.44, 0.5)
  const blindMat = mat(BANK.blind, 0.9)
  const plantMat = mat(BANK.plant, 0.88)
  const potMat = mat(BANK.pot, 0.42, 0.5)

  // --- Room shell ---

  slab(group, floorMat, X0, X1, -0.12, 0, Z0, Z1).receiveShadow = true
  walk(floors, 'marble', X0 + 0.35, X1 - 0.35, Z0 + 0.35, Z1 - 0.35, 0)

  // Back wall: cream plaster above a dark green dado.
  slab(group, wall, X0, X1, 1.12, H, ZI, Z1)
  slab(group, wainscot, X0, X1, 0, 1.12, ZI - 0.01, ZI + 0.03)
  slab(group, trim, X0, X1, 1.09, 1.17, ZI - 0.05, ZI + 0.04)
  slab(group, trim, X0, X1, 0, 0.16, ZI - 0.04, ZI)
  slab(group, trim, X0, X1, H - 0.13, H, ZI - 0.07, ZI + 0.02)
  for (let x = X0 + 0.62; x < X1 - 0.4; x += 0.94) {
    slab(group, wainscotDark, x - 0.022, x + 0.022, 0.16, 1.09, ZI - 0.035, ZI - 0.005)
  }
  solids.push(aabb(X0, X1, 0, H, ZI, Z1))

  // Side walls.
  slab(group, wall, X0, X0 + WALL, 1.12, H, Z0, Z1)
  slab(group, wainscot, X0 + WALL - 0.03, X0 + WALL + 0.01, 0, 1.12, Z0, Z1)
  slab(group, trim, X0 + WALL - 0.05, X0 + WALL + 0.04, 1.09, 1.17, Z0, Z1)
  slab(group, trim, X0 + WALL, X0 + WALL + 0.04, 0, 0.16, Z0, Z1)
  slab(group, trim, X0 + WALL + 0.02, X0 + WALL + 0.07, H - 0.13, H, Z0, Z1)
  solids.push(aabb(X0, X0 + WALL, 0, H, Z0, Z1))

  slab(group, wall, X1 - WALL, X1, 1.12, H, Z0, Z1)
  slab(group, wainscot, X1 - WALL - 0.01, X1 - WALL + 0.03, 0, 1.12, Z0, Z1)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL + 0.05, 1.09, 1.17, Z0, Z1)
  slab(group, trim, X1 - WALL - 0.04, X1 - WALL, 0, 0.16, Z0, Z1)
  slab(group, trim, X1 - WALL - 0.07, X1 - WALL - 0.02, H - 0.13, H, Z0, Z1)
  solids.push(aabb(X1 - WALL, X1, 0, H, Z0, Z1))

  // Front edge trim.
  slab(group, trim, X0, X1, -0.1, -0.02, Z0 - 0.04, Z0 + 0.04)

  // Green marble pilasters on the back and side walls.
  const addBackPilaster = (px: number): void => {
    slab(group, wainscot, px - 0.12, px + 0.12, 0.16, H - 0.14, ZI - 0.075, ZI - 0.005)
    slab(group, wainscotDark, px - 0.17, px + 0.17, 0, 0.34, ZI - 0.09, ZI - 0.005)
    slab(group, brass, px - 0.15, px + 0.15, 2.86, 2.95, ZI - 0.085, ZI - 0.005)
    slab(group, brassDark, px - 0.15, px + 0.15, 2.94, 3.0, ZI - 0.09, ZI - 0.005)
    slab(group, brassDark, px - 0.17, px + 0.17, 0.32, 0.37, ZI - 0.095, ZI - 0.005)
    slab(group, mat(BANK.green, 0.4), px - 0.015, px + 0.015, 0.4, 2.84, ZI - 0.088, ZI - 0.075)
  }
  addBackPilaster(5.1)
  addBackPilaster(-0.18)
  addBackPilaster(-2.56)

  const addSidePilaster = (sx: number, pz: number): void => {
    const xa = sx < 0 ? X0 + WALL : X1 - WALL
    const xb = sx < 0 ? X0 + WALL + 0.075 : X1 - WALL - 0.075
    const xl = Math.min(xa, xb)
    const xr = Math.max(xa, xb)
    slab(group, wainscot, xl, xr, 0.16, H - 0.14, pz - 0.12, pz + 0.12)
    const bl = sx < 0 ? X0 + WALL : X1 - WALL - 0.09
    const br = sx < 0 ? X0 + WALL + 0.09 : X1 - WALL
    slab(group, wainscotDark, bl, br, 0, 0.34, pz - 0.17, pz + 0.17)
    const cl = sx < 0 ? X0 + WALL : X1 - WALL - 0.085
    const cr = sx < 0 ? X0 + WALL + 0.085 : X1 - WALL
    slab(group, brass, cl, cr, 2.86, 2.95, pz - 0.15, pz + 0.15)
    slab(group, brassDark, cl, cr, 2.94, 3.0, pz - 0.15, pz + 0.15)
  }
  addSidePilaster(-1, -2.7)
  addSidePilaster(-1, 3.05)
  addSidePilaster(1, -2.7)
  addSidePilaster(1, 1.5)

  // --- Front door on the left wall, shut, with frosted glass ---

  const door = new THREE.Group()
  door.name = 'bk-door'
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
  slab(door, brassDark, X1 - WALL - 0.045, X1 - WALL - 0.038, 1.18, 1.36, -0.8, -0.36)
  // Doormat inside the door.
  slab(door, mat(0x2c3a31, 0.96), 4.28, 5.06, 0.001, 0.022, -1.06, -0.02)
  slab(door, mat(0x23302a, 0.96), 4.38, 4.96, 0.022, 0.026, -0.96, -0.12)

  // --- Wide sash window on the back wall between counter and vault ---

  const windowGroup = new THREE.Group()
  windowGroup.name = 'bk-window'
  group.add(windowGroup)
  const WX0 = -2.25
  const WX1 = -0.45
  const WY0 = 1.22
  const WY1 = 2.54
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
  // Cream roller blind, a quarter drawn.
  slab(windowGroup, mahoganyDark, WX0 - 0.04, WX1 + 0.04, WY1 - 0.05, WY1 + 0.02, WZ - 0.1, WZ - 0.04)
  slab(windowGroup, blindMat, WX0 + 0.01, WX1 - 0.01, 2.28, WY1 - 0.04, WZ - 0.075, WZ - 0.06)
  slab(windowGroup, mat(0xcfc3a6, 0.92), WX0 + 0.01, WX1 - 0.01, 2.24, 2.28, WZ - 0.078, WZ - 0.057)
  const pullCord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), cream)
  pullCord.position.set(WX1 - 0.12, 2.1, WZ - 0.09)
  windowGroup.add(pullCord)
  const pullKnob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), brassDark)
  pullKnob.position.set(WX1 - 0.12, 1.93, WZ - 0.09)
  windowGroup.add(pullKnob)

  // --- Wall clock above the window ---

  const clockGroup = new THREE.Group()
  clockGroup.name = 'bk-clock'
  group.add(clockGroup)
  const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.055, 28), mahoganyDark)
  clockRim.rotation.x = Math.PI / 2
  clockRim.position.set(-1.35, 2.84, ZI - 0.03)
  clockRim.castShadow = true
  clockGroup.add(clockRim)
  const clockRimBrass = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.014, 8, 30), brass)
  clockRimBrass.position.set(-1.35, 2.84, ZI - 0.06)
  clockGroup.add(clockRimBrass)
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.146, 30),
    new THREE.MeshBasicMaterial({ map: clockTexture(), toneMapped: false }),
  )
  clockFace.position.set(-1.35, 2.84, ZI - 0.061)
  clockFace.rotation.y = Math.PI
  clockGroup.add(clockFace)

  // --- The bank's sign above the counter ---

  slab(group, mahoganyDark, 0.55, 4.35, 2.56, 2.98, ZI - 0.055, ZI)
  slab(group, brassDark, 0.59, 4.31, 2.6, 2.63, ZI - 0.062, ZI - 0.05)
  slab(group, brassDark, 0.59, 4.31, 2.91, 2.94, ZI - 0.062, ZI - 0.05)
  const bankSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.68, 0.37),
    new THREE.MeshBasicMaterial({ map: bankSignTexture(), toneMapped: false }),
  )
  bankSign.position.set(2.45, 2.77, ZI - 0.068)
  bankSign.rotation.y = Math.PI
  group.add(bankSign)

  // --- Vault in the back-right corner ---

  const vaultGroup = new THREE.Group()
  vaultGroup.name = 'bk-vault'
  group.add(vaultGroup)
  const VX = -3.9
  const VY = 1.4
  slab(vaultGroup, steelDark, -4.93, -2.87, 0.1, 2.72, 3.54, ZI)
  slab(vaultGroup, steel, -4.95, -4.74, 0, 2.86, 3.46, ZI - 0.02)
  slab(vaultGroup, steel, -3.06, -2.85, 0, 2.86, 3.46, ZI - 0.02)
  slab(vaultGroup, steel, -4.95, -2.85, 2.66, 2.86, 3.46, ZI - 0.02)
  slab(vaultGroup, steelDark, -4.95, -2.85, 0, 0.08, 3.4, ZI - 0.02)
  slab(vaultGroup, brassDark, -4.73, -4.68, 0.2, 2.66, 3.45, 3.5)
  slab(vaultGroup, brassDark, -3.12, -3.07, 0.2, 2.66, 3.45, 3.5)
  // Round door, outer ring and inner plate.
  const vaultDoor = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.14, 36), steel)
  vaultDoor.rotation.x = Math.PI / 2
  vaultDoor.position.set(VX, VY, 3.44)
  vaultDoor.castShadow = true
  vaultGroup.add(vaultDoor)
  const vaultRing = new THREE.Mesh(new THREE.TorusGeometry(0.83, 0.05, 10, 40), steelLight)
  vaultRing.position.set(VX, VY, 3.365)
  vaultGroup.add(vaultRing)
  const vaultInner = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.05, 36), steelMid)
  vaultInner.rotation.x = Math.PI / 2
  vaultInner.position.set(VX, VY, 3.365)
  vaultGroup.add(vaultInner)
  const vaultHubRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.018, 8, 36), steelDark)
  vaultHubRing.position.set(VX, VY, 3.338)
  vaultGroup.add(vaultHubRing)
  // Rim bolts.
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2 + 0.11
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.06, 8), brassDark)
    bolt.rotation.x = Math.PI / 2
    bolt.position.set(VX + Math.cos(a) * 0.735, VY + Math.sin(a) * 0.735, 3.352)
    vaultGroup.add(bolt)
  }
  // Brass wheel: rim, spokes and hub.
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.032, 10, 28), brass)
  wheelRim.position.set(VX, VY, 3.27)
  wheelRim.castShadow = true
  vaultGroup.add(wheelRim)
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.5, 8), brass)
    spoke.rotation.z = a
    spoke.position.set(VX, VY, 3.27)
    vaultGroup.add(spoke)
  }
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 16), brassDark)
  wheelHub.rotation.x = Math.PI / 2
  wheelHub.position.set(VX, VY, 3.25)
  vaultGroup.add(wheelHub)
  const wheelBoss = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), brass)
  wheelBoss.position.set(VX, VY, 3.2)
  wheelBoss.castShadow = true
  vaultGroup.add(wheelBoss)
  // Hinges.
  slab(vaultGroup, brassDark, -4.78, -4.64, 0.78, 0.96, 3.35, 3.44)
  slab(vaultGroup, brassDark, -4.78, -4.64, 1.84, 2.02, 3.35, 3.44)
  // Engraved plate on the lintel.
  const vaultPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.74, 0.185),
    new THREE.MeshStandardMaterial({ map: vaultPlateTexture(), roughness: 0.36, metalness: 0.5 }),
  )
  vaultPlate.position.set(VX, 2.76, 3.455)
  vaultPlate.rotation.y = Math.PI
  vaultGroup.add(vaultPlate)
  solids.push(aabb(-4.95, -2.85, 0, 2.86, 3.3, ZI))

  // --- Teller counter across the back left ---

  const counterGroup = new THREE.Group()
  counterGroup.name = 'bk-counter'
  group.add(counterGroup)
  const CX0 = 0.0
  const CX1 = 4.92
  slab(counterGroup, mahoganyDark, CX0 + 0.02, CX1 - 0.02, 0, 0.14, 2.14, 2.94)
  slab(counterGroup, mahogany, CX0 + 0.04, CX1 - 0.04, 0.12, 0.97, 2.2, 2.94)
  // Raised front panels for the two teller bays and the manager's bay.
  const panelSpans: Array<[number, number]> = [
    [0.3, 1.44],
    [1.76, 3.04],
    [3.36, 4.62],
  ]
  for (const [p0, p1] of panelSpans) {
    slab(counterGroup, mahoganyDark, p0, p1, 0.2, 0.9, 2.165, 2.21)
    slab(counterGroup, mahogany, p0 + 0.07, p1 - 0.07, 0.26, 0.84, 2.15, 2.17)
    slab(counterGroup, mahoganyDark, p0 - 0.04, p1 + 0.04, 0.92, 0.98, 2.14, 2.2)
  }
  // Marble top with a dark timber edge under it.
  slab(counterGroup, mahoganyDark, CX0 - 0.03, CX1 + 0.03, 0.9, 0.965, 2.1, 2.97)
  slab(counterGroup, marble, CX0 - 0.06, CX1 + 0.06, 0.96, DTOP, 2.06, 3.0)
  // Slender posts dividing the bays.
  for (const px of [0.14, 1.6, 3.2, 4.78]) {
    slab(counterGroup, mahoganyDark, px - 0.06, px + 0.06, DTOP, 2.18, 2.22, 2.36)
    slab(counterGroup, brassDark, px - 0.085, px + 0.085, DTOP, DTOP + 0.07, 2.19, 2.39)
    slab(counterGroup, brass, px - 0.075, px + 0.075, 2.16, 2.21, 2.2, 2.38)
  }
  // Top rail across the whole counter, with a brass cap.
  slab(counterGroup, mahoganyDark, CX0 - 0.02, CX1 + 0.02, 2.16, 2.26, 2.22, 2.4)
  slab(counterGroup, brassDark, CX0 - 0.04, CX1 + 0.04, 2.21, 2.24, 2.2, 2.25)
  // Brass grille over the two teller bays.
  const addGrille = (gx0: number, gx1: number): void => {
    slab(counterGroup, mahoganyDark, gx0, gx1, DTOP, DTOP + 0.07, 2.25, 2.4)
    slab(counterGroup, brass, gx0 + 0.02, gx1 - 0.02, DTOP + 0.07, DTOP + 0.11, 2.27, 2.36)
    slab(counterGroup, brass, gx0 + 0.02, gx1 - 0.02, 1.98, 2.03, 2.27, 2.36)
    const bars = Math.round((gx1 - gx0 - 0.08) / 0.135)
    for (let i = 0; i < bars; i += 1) {
      const bx = gx0 + 0.09 + i * ((gx1 - gx0 - 0.18) / Math.max(1, bars - 1))
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 1.05, 8), brass)
      bar.position.set(bx, 1.53, 2.32)
      bar.castShadow = true
      counterGroup.add(bar)
      const mid = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), brassDark)
      mid.position.set(bx, 1.53, 2.32)
      counterGroup.add(mid)
    }
  }
  addGrille(0.24, 1.5)
  addGrille(3.3, 4.68)
  // Tills behind the grilles and a bell on the right-hand bay.
  for (const tx of [0.87, 4.0]) {
    slab(counterGroup, steel, tx - 0.2, tx + 0.2, DTOP, DTOP + 0.06, 2.56, 2.86)
    slab(counterGroup, mat(0x2f4a3b, 0.5, 0.3), tx - 0.17, tx + 0.17, DTOP + 0.06, DTOP + 0.2, 2.6, 2.84)
    slab(counterGroup, steelLight, tx - 0.14, tx + 0.14, DTOP + 0.2, DTOP + 0.225, 2.62, 2.82)
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        const key = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.022, 8), cream)
        key.position.set(tx - 0.09 + c * 0.06, DTOP + 0.236, 2.68 + r * 0.07)
        counterGroup.add(key)
      }
    }
    slab(counterGroup, paperMat, tx - 0.2, tx + 0.2, DTOP + 0.004, DTOP + 0.012, 2.36, 2.5)
  }
  const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.07, 0.024, 16), brassDark)
  bellBase.position.set(4.42, DTOP + 0.012, 2.5)
  counterGroup.add(bellBase)
  const bellDome = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), brass)
  bellDome.scale.set(1, 0.66, 1)
  bellDome.position.set(4.42, DTOP + 0.03, 2.5)
  bellDome.castShadow = true
  counterGroup.add(bellDome)
  const bellButton = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.022, 8), black)
  bellButton.position.set(4.42, DTOP + 0.074, 2.5)
  counterGroup.add(bellButton)
  // Brass plaques on the counter front.
  const addPlaque = (px: number, text: string): void => {
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.155),
      new THREE.MeshStandardMaterial({ map: plaqueTexture(text), roughness: 0.36, metalness: 0.5 }),
    )
    plaque.position.set(px, 0.62, 2.146)
    plaque.rotation.y = Math.PI
    counterGroup.add(plaque)
  }
  addPlaque(0.88, 'TELLERS')
  addPlaque(2.4, 'ENQUIRIES')
  // Pigeonhole cabinets on the wall behind the teller bays.
  const addPigeonholes = (hx0: number, hx1: number): void => {
    slab(counterGroup, mahoganyDark, hx0, hx1, 1.18, 2.14, ZI - 0.05, ZI)
    slab(counterGroup, mahogany, hx0 - 0.03, hx1 + 0.03, 2.1, 2.18, ZI - 0.19, ZI - 0.03)
    slab(counterGroup, mahogany, hx0 - 0.03, hx1 + 0.03, 1.14, 1.2, ZI - 0.19, ZI - 0.03)
    for (let i = 0; i <= 4; i += 1) {
      const vx = hx0 + ((hx1 - hx0) * i) / 4
      slab(counterGroup, mahogany, vx - 0.018, vx + 0.018, 1.18, 2.12, ZI - 0.18, ZI - 0.04)
    }
    for (let r = 0; r < 3; r += 1) {
      const ry = 1.43 + r * 0.31
      slab(counterGroup, mahogany, hx0, hx1, ry - 0.016, ry + 0.016, ZI - 0.18, ZI - 0.04)
    }
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        if ((r * 5 + c * 3) % 4 !== 0) continue
        const sx = hx0 + ((c + 0.5) * (hx1 - hx0)) / 4
        slab(counterGroup, paperMat, sx - 0.1, sx + 0.1, 1.2 + r * 0.31, 1.34 + r * 0.31, ZI - 0.16, ZI - 0.12)
      }
    }
  }
  addPigeonholes(0.28, 1.46)
  addPigeonholes(3.34, 4.64)
  solids.push(aabb(CX0, CX1, 0, DTOP, 2.08, 3.0))

  // --- Trust ledger, withdrawal slips and desk calendar on the counter ---

  const accountGroup = new THREE.Group()
  accountGroup.name = 'bk-account'
  accountGroup.position.set(2.36, DTOP, 2.56)
  accountGroup.rotation.y = 0.08
  group.add(accountGroup)
  slab(accountGroup, leatherDark, -0.31, 0.31, 0.004, 0.032, -0.21, 0.21)
  const accountPage = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.36),
    new THREE.MeshStandardMaterial({ map: ledgerTexture(), roughness: 0.9 }),
  )
  accountPage.rotation.x = -Math.PI / 2
  accountPage.position.set(0, 0.034, 0)
  accountGroup.add(accountPage)
  slab(accountGroup, mat(0x8e2a22, 0.85), -0.024, 0.024, 0.033, 0.038, 0.1, 0.22)

  const slipsGroup = new THREE.Group()
  slipsGroup.name = 'bk-slips'
  slipsGroup.position.set(2.94, DTOP, 2.56)
  slipsGroup.rotation.y = -0.07
  group.add(slipsGroup)
  slab(slipsGroup, mahoganyDark, -0.21, 0.21, 0.004, 0.026, -0.16, 0.16)
  slab(slipsGroup, mahoganyDark, -0.21, 0.21, 0.026, 0.07, -0.16, -0.135)
  slab(slipsGroup, mahoganyDark, -0.21, -0.185, 0.026, 0.06, -0.16, 0.16)
  slab(slipsGroup, mahoganyDark, 0.185, 0.21, 0.026, 0.06, -0.16, 0.16)
  slab(slipsGroup, cream, -0.17, 0.17, 0.026, 0.058, -0.12, 0.12)
  const slipPage = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.22),
    new THREE.MeshStandardMaterial({ map: slipTexture(), roughness: 0.92 }),
  )
  slipPage.rotation.x = -Math.PI / 2
  slipPage.position.set(0, 0.06, 0)
  slipsGroup.add(slipPage)
  slab(slipsGroup, brassDark, -0.04, 0.04, 0.06, 0.072, 0.1, 0.13)

  const calendarGroup = new THREE.Group()
  calendarGroup.name = 'bk-calendar'
  calendarGroup.position.set(1.86, DTOP, 2.66)
  calendarGroup.rotation.y = 0.06
  group.add(calendarGroup)
  slab(calendarGroup, leatherDark, -0.17, 0.17, 0.004, 0.022, -0.1, 0.12)
  slab(calendarGroup, mahoganyDark, -0.155, 0.155, 0.02, 0.34, 0.03, 0.06)
  const calendarPage = new THREE.Mesh(
    new THREE.PlaneGeometry(0.27, 0.3),
    new THREE.MeshStandardMaterial({ map: calendarTexture(), roughness: 0.92 }),
  )
  calendarPage.position.set(0, 0.18, 0.026)
  calendarPage.rotation.y = Math.PI
  calendarGroup.add(calendarPage)
  for (const rx of [-0.06, 0.06]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.006, 6, 12), brassDark)
    ring.position.set(rx, 0.345, 0.03)
    calendarGroup.add(ring)
  }

  // Brass pen stand at the back of the manager's bay.
  const penStand = new THREE.Group()
  penStand.position.set(2.66, DTOP, 2.86)
  group.add(penStand)
  const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.026, 14), brassDark)
  standBase.position.y = 0.013
  penStand.add(standBase)
  const standStem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.1, 8), brass)
  standStem.position.y = 0.075
  penStand.add(standStem)
  const counterPen = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.008, 0.2, 8), black)
  counterPen.rotation.z = -0.3
  counterPen.position.set(0.035, 0.16, 0.01)
  counterPen.castShadow = true
  penStand.add(counterPen)

  // --- Customer writing ledge on the right wall ---

  const ledgeGroup = new THREE.Group()
  ledgeGroup.name = 'bk-ledge'
  group.add(ledgeGroup)
  slab(ledgeGroup, mahoganyDark, -5.26, -4.96, 0, 0.08, 0.56, 1.64)
  slab(ledgeGroup, mahoganyDark, -5.25, -4.95, 0.06, 1.0, 0.62, 1.58)
  slab(ledgeGroup, mahogany, -5.25, -4.78, 1.0, 1.07, 0.46, 1.74)
  slab(ledgeGroup, leather, -5.22, -4.86, 1.07, 1.075, 0.54, 1.66)
  slab(ledgeGroup, mahogany, -4.955, -4.93, 0.8, 0.98, 0.68, 1.52)
  const ledgeKnob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), brass)
  ledgeKnob.position.set(-4.92, 0.89, 1.1)
  ledgeGroup.add(ledgeKnob)
  // Deposit slip pads and a wooden form tray.
  slab(ledgeGroup, mahoganyDark, -5.18, -4.9, 1.075, 1.088, 0.64, 0.92)
  slab(ledgeGroup, paperMat, -5.16, -4.92, 1.088, 1.115, 0.66, 0.9)
  slab(ledgeGroup, paperMat, -5.16, -4.92, 1.115, 1.12, 0.665, 0.895)
  slab(ledgeGroup, mahoganyDark, -5.18, -4.9, 1.075, 1.088, 1.28, 1.56)
  slab(ledgeGroup, paperMat, -5.16, -4.92, 1.088, 1.112, 1.3, 1.54)
  // Pen holder with two pens on brass chains.
  const ledgeHolder = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.075, 14), brassDark)
  ledgeHolder.position.set(-5.06, 1.108, 1.1)
  ledgeGroup.add(ledgeHolder)
  for (const [pz, tilt] of [[1.08, 0.18], [1.12, -0.16]] as const) {
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.008, 0.19, 8), black)
    pen.position.set(-5.055, 1.2, pz)
    pen.rotation.x = tilt
    pen.castShadow = true
    ledgeGroup.add(pen)
  }
  solids.push(aabb(-5.26, -4.78, 0, 1.12, 0.44, 1.76))

  // --- Savings poster and hours notice on the right wall ---

  const posterGroup = new THREE.Group()
  posterGroup.name = 'bk-poster'
  group.add(posterGroup)
  const addWallFrame = (
    cy: number,
    cz: number,
    fw: number,
    fh: number,
    tex: THREE.CanvasTexture,
  ): void => {
    slab(posterGroup, mahoganyDark, -5.26, -5.2, cy - fh / 2 - 0.05, cy + fh / 2 + 0.05, cz - fw / 2 - 0.05, cz + fw / 2 + 0.05)
    slab(posterGroup, brassDark, -5.2, -5.19, cy + fh / 2 + 0.01, cy + fh / 2 + 0.045, cz - fw / 2 - 0.04, cz + fw / 2 + 0.04)
    slab(posterGroup, brassDark, -5.2, -5.19, cy - fh / 2 - 0.045, cy - fh / 2 - 0.01, cz - fw / 2 - 0.04, cz + fw / 2 + 0.04)
    const doc = new THREE.Mesh(
      new THREE.PlaneGeometry(fw, fh),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }),
    )
    doc.position.set(-5.19, cy, cz)
    doc.rotation.y = Math.PI / 2
    posterGroup.add(doc)
  }
  addWallFrame(1.98, 2.32, 0.72, 0.96, posterTexture())
  addWallFrame(2.0, 1.1, 0.52, 0.6, hoursTexture())

  // --- Potted palm in the front-right corner ---

  const plant = new THREE.Group()
  plant.name = 'bk-plant'
  plant.position.set(-4.72, 0, -2.55)
  group.add(plant)
  const plantPot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 16), potMat)
  plantPot.position.y = 0.21
  plantPot.castShadow = true
  plantPot.receiveShadow = true
  plant.add(plantPot)
  const plantRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 8, 20), brass)
  plantRim.rotation.x = Math.PI / 2
  plantRim.position.y = 0.42
  plant.add(plantRim)
  const plantSoil = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 16), mat(0x2e2116, 0.98))
  plantSoil.position.y = 0.415
  plant.add(plantSoil)
  for (let i = 0; i < 13; i += 1) {
    const a = (i / 13) * Math.PI * 2
    const lean = 0.42 + (i % 3) * 0.17
    const len = 0.7 + (i % 4) * 0.12
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.02, len, 6), mat(0x3a5236, 0.9))
    stem.position.set(Math.cos(a) * 0.13, 0.44 + len / 2, Math.sin(a) * 0.13)
    stem.rotation.z = Math.cos(a) * lean * 0.45
    stem.rotation.x = -Math.sin(a) * lean * 0.45
    plant.add(stem)
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), plantMat)
    leaf.scale.set(0.42, 1.7, 0.1)
    leaf.position.set(Math.cos(a) * (0.15 + Math.sin(lean) * len * 0.6), 0.46 + len + 0.2, Math.sin(a) * (0.15 + Math.sin(lean) * len * 0.6))
    leaf.rotation.y = -a
    leaf.rotation.z = Math.cos(a) * 0.38
    leaf.rotation.x = Math.sin(a) * 0.38
    leaf.castShadow = true
    plant.add(leaf)
  }
  solids.push(aabb(-5.06, -4.38, 0, 1.45, -2.9, -2.2))

  // --- Green runner rug in front of the counter ---

  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(4.3, 0.88),
    new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 0.96 }),
  )
  rug.rotation.x = -Math.PI / 2
  rug.position.set(2.45, 0.012, 1.55)
  rug.receiveShadow = true
  group.add(rug)

  // --- Morning fill and dust in the window light ---

  const roomFill = new THREE.PointLight(0xffe2b4, 0.34, 9, 2)
  roomFill.position.set(0.9, 2.5, 1.3)
  group.add(roomFill)

  let moteSeed = 41
  const moteRand = (): number => {
    moteSeed = (moteSeed * 1103515245 + 12345) % 2147483648
    return moteSeed / 2147483648
  }
  const moteCount = 38
  const moteBase = new Float32Array(moteCount * 3)
  const motePhase = new Float32Array(moteCount)
  for (let i = 0; i < moteCount; i += 1) {
    moteBase[i * 3] = -2.3 + moteRand() * 1.9
    moteBase[i * 3 + 1] = 0.8 + moteRand() * 1.6
    moteBase[i * 3 + 2] = 0.6 + moteRand() * 2.2
    motePhase[i] = moteRand() * Math.PI * 2
  }
  const motePositions = new Float32Array(moteBase)
  const moteGeo = new THREE.BufferGeometry()
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3))
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: 0xfff0cc,
      size: 0.028,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  )
  motes.name = 'bk-dust'
  group.add(motes)

  const props = {
    counter: counterGroup,
    account: accountGroup,
    slips: slipsGroup,
    calendar: calendarGroup,
    vault: vaultGroup,
    window: windowGroup,
    clock: clockGroup,
    poster: posterGroup,
    ledge: ledgeGroup,
  }

  return {
    group,
    solids,
    floors,
    spawn: new THREE.Vector3(4.02, 0, -1.55),
    spawnYaw: 0,
    props,
    update(elapsed: number): void {
      roomFill.intensity = 0.34 + Math.sin(elapsed * 1.6) * 0.02
      for (let i = 0; i < moteCount; i += 1) {
        const ph = motePhase[i]!
        motePositions[i * 3] = moteBase[i * 3]! + Math.sin(elapsed * 0.18 + ph) * 0.13
        motePositions[i * 3 + 1] = moteBase[i * 3 + 1]! + Math.sin(elapsed * 0.29 + ph * 1.5) * 0.08
        motePositions[i * 3 + 2] = moteBase[i * 3 + 2]! + Math.cos(elapsed * 0.15 + ph) * 0.1
      }
      moteGeo.attributes.position!.needsUpdate = true
    },
  }
}
