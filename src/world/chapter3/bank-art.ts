import type { CanvasTexture } from 'three'
import { canvasTexture } from '../chapter2/canvas.ts'
import { STATEMENT_ROWS } from '../../case/casework.ts'
import { drawHand, SIGNATURE } from '../../case/handwriting.ts'

/** Signs and paper painted in code for the bank. */

export function bankSignTexture(): CanvasTexture {
  return canvasTexture(1024, 160, (c) => {
    c.fillStyle = '#22395e'
    c.fillRect(0, 0, 1024, 160)
    // The bank's mark: a cross of stars in a gold ring.
    c.strokeStyle = '#d9b25c'
    c.lineWidth = 7
    c.beginPath()
    c.arc(96, 80, 54, 0, 7)
    c.stroke()
    c.fillStyle = '#d9b25c'
    for (const [x, y, r] of [[96, 46, 9], [122, 72, 8], [72, 76, 8], [98, 114, 10], [108, 90, 5]] as const) star(c, x, y, r)
    c.font = '700 62px Georgia, serif'
    c.textBaseline = 'middle'
    c.fillStyle = '#f3ecd9'
    c.fillText('Southern Savings Bank', 186, 76)
    c.font = '700 21px Arial, sans-serif'
    c.fillStyle = '#d9b25c'
    c.fillText('F I T Z R O Y   S T R E E T   S T   K I L D A', 190, 126)
  })
}

function star(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.beginPath()
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2 - Math.PI / 2
    const d = i % 2 === 0 ? r : r * 0.5
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  c.fill()
}

export function noticeTexture(text: string, back: string, ink: string, size: number): CanvasTexture {
  return canvasTexture(448, 136, (c) => {
    c.fillStyle = back
    c.fillRect(0, 0, 448, 136)
    c.fillStyle = ink
    c.font = `700 ${size}px Arial, sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, 224, 70, 410)
  })
}

export function ratesTexture(): CanvasTexture {
  return canvasTexture(512, 708, (c) => {
    c.fillStyle = '#f3efe2'
    c.fillRect(0, 0, 512, 708)
    c.fillStyle = '#22395e'
    c.fillRect(0, 0, 512, 128)
    c.fillStyle = '#f3ecd9'
    c.font = '700 42px Arial, sans-serif'
    c.fillText('Term deposits', 32, 62)
    c.font = '400 24px Arial, sans-serif'
    c.fillText('Rates from 21 February 1994', 32, 100)
    const rows = [['3 months', '4.25%'], ['6 months', '4.50%'], ['12 months', '4.75%'], ['2 years', '5.25%'], ['5 years', '6.00%']] as const
    rows.forEach(([term, rate], i) => {
      const y = 196 + i * 80
      c.fillStyle = '#2a2a2a'
      c.font = '400 32px Arial, sans-serif'
      c.fillText(term, 32, y)
      c.font = '700 40px Arial, sans-serif'
      c.fillText(rate, 336, y)
      c.fillStyle = 'rgba(34,57,94,.3)'
      c.fillRect(32, y + 26, 448, 2)
    })
    c.fillStyle = '#7a2430'
    c.fillRect(0, 604, 512, 104)
    c.fillStyle = '#f3ecd9'
    c.font = 'italic 700 34px Georgia, serif'
    c.fillText('Your money, looked after.', 42, 666)
  })
}

export function calendarTexture(): CanvasTexture {
  return canvasTexture(256, 340, (c) => {
    c.fillStyle = '#f5f1e6'
    c.fillRect(0, 0, 256, 340)
    c.fillStyle = '#7a2430'
    c.fillRect(0, 0, 256, 84)
    c.fillStyle = '#f5f1e6'
    c.font = '700 32px Arial, sans-serif'
    c.textAlign = 'center'
    c.fillText('FEBRUARY', 128, 40)
    c.font = '400 22px Arial, sans-serif'
    c.fillText('1994', 128, 68)
    // The first of February 1994 was a Tuesday.
    c.font = '400 18px Arial, sans-serif'
    c.fillStyle = '#888'
    for (const [i, day] of [...'MTWTFSS'].entries()) c.fillText(day, 26 + i * 34, 112)
    for (let d = 1; d <= 28; d += 1) {
      const slot = d
      const x = 26 + (slot % 7) * 34
      const y = 148 + Math.floor(slot / 7) * 42
      c.fillStyle = d === 28 ? '#c03020' : '#2a2a2a'
      c.fillText(String(d), x, y)
      if (d < 28) {
        c.strokeStyle = 'rgba(60,60,60,.45)'
        c.lineWidth = 1.5
        c.beginPath()
        c.moveTo(x - 10, y)
        c.lineTo(x + 10, y - 13)
        c.stroke()
      }
    }
  })
}

/** The signature card, as it lies on the counter. */
export function cardTexture(): CanvasTexture {
  return canvasTexture(480, 300, (c) => {
    c.fillStyle = '#ece4cc'
    c.fillRect(0, 0, 480, 300)
    c.fillStyle = '#22395e'
    c.fillRect(0, 0, 480, 44)
    c.fillStyle = '#f3ecd9'
    c.font = '700 21px Arial, sans-serif'
    c.fillText('SPECIMEN SIGNATURE', 18, 30)
    c.fillStyle = '#4a4a4a'
    c.font = '400 16px Arial, sans-serif'
    c.fillText('Account: Crystal, trust', 18, 80)
    c.fillText('Authority to sign: second signatory', 18, 106)
    c.fillText('Lodged 10 January 1994', 18, 132)
    c.strokeStyle = '#6a6a6a'
    c.lineWidth = 1.5
    c.beginPath()
    c.moveTo(18, 256)
    c.lineTo(462, 256)
    c.stroke()
    drawHand(c, SIGNATURE, 40, 160, 0.95)
  })
}

export function statementTexture(): CanvasTexture {
  return canvasTexture(420, 580, (c) => {
    c.fillStyle = '#f1eee4'
    c.fillRect(0, 0, 420, 580)
    c.fillStyle = 'rgba(80,130,190,.13)'
    for (let y = 120; y < 560; y += 44) c.fillRect(0, y, 420, 22)
    c.fillStyle = '#22395e'
    c.font = '700 22px Arial, sans-serif'
    c.fillText('Southern Savings Bank', 20, 40)
    c.fillStyle = '#2c2c2c'
    c.font = '15px "Courier New", monospace'
    STATEMENT_ROWS.forEach((row, i) => c.fillText(row, 20, 136 + i * 34))
  })
}

/** The bank's own trust ledger, open at this month, with the closing stamped in red. */
export function ledgerTexture(): CanvasTexture {
  return canvasTexture(640, 420, (c) => {
    c.fillStyle = '#f1ead6'
    c.fillRect(0, 0, 640, 420)
    c.strokeStyle = 'rgba(90,120,160,.32)'
    c.lineWidth = 1.5
    for (let y = 126; y < 400; y += 46) {
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(640, y)
      c.stroke()
    }
    c.fillStyle = 'rgba(120,90,60,.16)'
    c.fillRect(312, 0, 14, 420)
    c.fillStyle = '#22395e'
    c.font = '700 27px Georgia, serif'
    c.fillText('Southern Savings Bank', 26, 40)
    c.font = '700 14px Arial, sans-serif'
    c.fillText('TRUST LEDGER   ·   CRYSTAL, TRUST A/C', 26, 64)
    c.fillStyle = '#4a4a4a'
    c.font = '400 13px Arial, sans-serif'
    c.fillText('DATE', 26, 96)
    c.fillText('PARTICULARS', 112, 96)
    c.fillText('WITHDRAWN', 368, 96)
    c.fillText('BALANCE', 520, 96)
    const rows = [
      ['18 JAN', 'S. STERLING  DRAWING', '1,500.00', '3,410.00'],
      ['01 FEB', 'S. STERLING  DRAWING', '1,500.00', '1,910.00'],
      ['15 FEB', 'S. STERLING  DRAWING', '1,500.00', '410.00'],
      ['22 FEB', 'CASH, C.   CLOSING', '410.00', '0.00'],
    ] as const
    c.font = '400 20px "Courier New", monospace'
    rows.forEach(([day, what, out, left], i) => {
      const y = 142 + i * 46
      c.fillStyle = '#26231f'
      c.fillText(day, 26, y)
      c.fillText(what, 112, y)
      c.fillText(out, 368, y)
      c.fillText(left, 520, y)
    })
    c.save()
    c.translate(486, 336)
    c.rotate(-0.14)
    c.strokeStyle = 'rgba(176,40,32,.8)'
    c.lineWidth = 4
    c.strokeRect(-104, -34, 208, 66)
    c.fillStyle = 'rgba(176,40,32,.85)'
    c.font = '700 24px Arial, sans-serif'
    c.textAlign = 'center'
    c.fillText('CLOSED', 0, -4)
    c.font = '700 15px Arial, sans-serif'
    c.fillText('23 FEB 1994', 0, 19)
    c.restore()
  })
}

/** The last withdrawal slip in the tray: $410 in cash, ten past three on the 22nd. */
export function slipTexture(): CanvasTexture {
  return canvasTexture(420, 280, (c) => {
    c.fillStyle = '#f4efe0'
    c.fillRect(0, 0, 420, 280)
    c.fillStyle = '#22395e'
    c.fillRect(0, 0, 420, 42)
    c.fillStyle = '#f3ecd9'
    c.font = '700 19px Arial, sans-serif'
    c.fillText('SOUTHERN SAVINGS BANK', 16, 29)
    c.fillStyle = '#26231f'
    c.font = '700 23px "Courier New", monospace'
    c.fillText('WITHDRAWAL SLIP', 16, 82)
    c.fillStyle = '#555'
    c.font = '400 13px Arial, sans-serif'
    c.fillText('No. 0417', 322, 80)
    c.fillStyle = '#26231f'
    c.font = '400 19px "Courier New", monospace'
    c.fillText('Date   22 FEB 1994', 16, 120)
    c.fillText('Time   3.10 p.m.', 16, 148)
    c.fillText('Cash   410.00', 16, 176)
    c.fillStyle = '#555'
    c.font = '400 12px Arial, sans-serif'
    c.fillText('RECEIVED', 16, 220)
    c.strokeStyle = '#777'
    c.beginPath()
    c.moveTo(90, 242)
    c.lineTo(300, 242)
    c.stroke()
    // Crystal's own signature, quick and small.
    c.strokeStyle = '#1f2a44'
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(104, 232)
    c.bezierCurveTo(122, 204, 140, 240, 128, 236)
    c.bezierCurveTo(152, 214, 158, 244, 172, 226)
    c.bezierCurveTo(190, 206, 196, 240, 210, 228)
    c.bezierCurveTo(224, 216, 236, 238, 262, 226)
    c.stroke()
  })
}

/** A small tent calendar for the manager's bay. */
export function deskCalendarTexture(): CanvasTexture {
  return canvasTexture(256, 200, (c) => {
    c.fillStyle = '#f5f1e6'
    c.fillRect(0, 0, 256, 200)
    c.fillStyle = '#7a2430'
    c.fillRect(0, 0, 256, 42)
    c.fillStyle = '#f5f1e6'
    c.font = '700 21px Arial, sans-serif'
    c.textAlign = 'center'
    c.fillText('FEBRUARY', 128, 29)
    c.fillStyle = '#2a2a2a'
    c.font = '700 96px Georgia, serif'
    c.fillText('28', 128, 136)
    c.fillStyle = '#888'
    c.font = '400 17px Arial, sans-serif'
    c.fillText('MONDAY', 128, 178)
  })
}
