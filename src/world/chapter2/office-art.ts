import type * as THREE from 'three'
import { canvasTexture } from './canvas.ts'

/** Pictures and papers painted in code for Sterling's office. */

/** Bottle-green paper with a narrow gold lozenge pattern. */
export function wallpaperTexture(): THREE.CanvasTexture {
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
export function rugTexture(): THREE.CanvasTexture {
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
export function streetTexture(): THREE.CanvasTexture {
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
export function firmSignTexture(): THREE.CanvasTexture {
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
export function ledgerTexture(): THREE.CanvasTexture {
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
    ctx.fillText('SOUTHERN SAVINGS', 282, 120)
    ctx.fillText('FITZROY ST', 282, 140)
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
export function diaryTexture(): THREE.CanvasTexture {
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
export function certificateTexture(title: string, name: string, year: string): THREE.CanvasTexture {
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
export function booksTexture(seed: number): THREE.CanvasTexture {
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
export function clockTexture(): THREE.CanvasTexture {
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
export function doorGlassTexture(): THREE.CanvasTexture {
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
