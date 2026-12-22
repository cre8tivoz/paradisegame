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
