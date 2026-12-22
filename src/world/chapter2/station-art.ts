import type * as THREE from 'three'
import { canvasTexture } from './canvas.ts'

/** Pictures and signs painted in code for the police station. */

export function nightTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 384, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 384)
    sky.addColorStop(0, '#16294a')
    sky.addColorStop(1, '#2b4567')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 512, 384)
    // Rooftops across the street.
    ctx.fillStyle = '#0c1624'
    ctx.fillRect(0, 250, 512, 134)
    ctx.fillRect(40, 210, 110, 50)
    ctx.fillRect(300, 190, 150, 70)
    ctx.fillRect(360, 172, 24, 18)
    // A few lit windows.
    ctx.fillStyle = 'rgba(255, 210, 140, 0.35)'
    ctx.fillRect(66, 226, 14, 18)
    ctx.fillRect(104, 226, 14, 18)
    ctx.fillRect(330, 208, 16, 20)
    ctx.fillRect(400, 208, 16, 20)
    // Streetlamp haze.
    const glow = ctx.createRadialGradient(420, 150, 4, 420, 150, 150)
    glow.addColorStop(0, 'rgba(255, 222, 164, 0.95)')
    glow.addColorStop(0.3, 'rgba(255, 198, 120, 0.42)')
    glow.addColorStop(1, 'rgba(255, 190, 110, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(260, 0, 252, 330)
    ctx.fillStyle = '#1a1a1a'
    ctx.fillRect(416, 150, 6, 160)
    ctx.fillRect(408, 142, 22, 8)
    // Fine rain streaks against the glass.
    ctx.strokeStyle = 'rgba(190, 210, 230, 0.14)'
    ctx.lineWidth = 1
    for (let i = 0; i < 40; i += 1) {
      const x = (i * 67) % 512
      const y = (i * 41) % 320
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x - 6, y + 26)
      ctx.stroke()
    }
  })
}

/** The next morning: cold sky, a low sun, rooftops across Fitzroy Street. */
export function morningTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 384, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 384)
    sky.addColorStop(0, '#b3c6d8')
    sky.addColorStop(0.6, '#e7e3d8')
    sky.addColorStop(0.82, '#f7d7a8')
    sky.addColorStop(1, '#f3c894')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 512, 384)
    // Low cloud bands.
    ctx.fillStyle = 'rgba(250, 244, 230, 0.5)'
    ctx.fillRect(0, 100, 512, 18)
    ctx.fillRect(140, 148, 300, 14)
    // Sun rising low on the left, behind the roofs.
    const sunGlow = ctx.createRadialGradient(100, 290, 6, 100, 290, 150)
    sunGlow.addColorStop(0, 'rgba(255, 248, 220, 0.98)')
    sunGlow.addColorStop(0.22, 'rgba(255, 231, 176, 0.75)')
    sunGlow.addColorStop(0.55, 'rgba(255, 214, 150, 0.32)')
    sunGlow.addColorStop(1, 'rgba(255, 205, 140, 0)')
    ctx.fillStyle = sunGlow
    ctx.fillRect(0, 130, 270, 254)
    ctx.fillStyle = 'rgba(255, 246, 216, 0.95)'
    ctx.beginPath()
    ctx.arc(100, 292, 22, 0, Math.PI * 2)
    ctx.fill()
    // Rooftops across the street, lower than the night view so the sky shows.
    ctx.fillStyle = '#44556b'
    ctx.fillRect(0, 306, 512, 78)
    ctx.fillRect(48, 286, 104, 28)
    ctx.fillRect(308, 276, 140, 38)
    ctx.fillRect(366, 260, 22, 16)
    // A few dark windows on the roofs.
    ctx.fillStyle = 'rgba(24, 32, 44, 0.65)'
    for (const [x, y] of [
      [66, 320],
      [110, 320],
      [150, 320],
      [330, 300],
      [372, 300],
      [414, 300],
    ] as const) {
      ctx.fillRect(x, y, 16, 20)
    }
  })
}

/** The overnight printout on Miller's desk: Crystal's 1993 complaint. */
export function printoutTexture(): THREE.CanvasTexture {
  return canvasTexture(384, 512, (ctx) => {
    ctx.fillStyle = '#e8e1ca'
    ctx.fillRect(0, 0, 384, 512)
    ctx.strokeStyle = 'rgba(26, 22, 19, 0.3)'
    ctx.lineWidth = 2
    ctx.strokeRect(8, 8, 368, 496)
    ctx.fillStyle = '#1a1613'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.font = '700 24px "Courier New", monospace'
    ctx.fillText('VICTORIA POLICE', 26, 48)
    ctx.font = '600 15px "Courier New", monospace'
    ctx.fillText('STATEMENT OF COMPLAINT', 26, 74)
    ctx.fillStyle = 'rgba(26, 22, 19, 0.6)'
    ctx.fillRect(26, 88, 332, 2)
    ctx.fillStyle = '#1a1613'
    ctx.font = '16px "Courier New", monospace'
    const lines = [
      'Complainant: Crystal',
      'Other party: V. Rakov',
      'Date: 14 August 1993',
      "Place: Mahoney's Bar",
      'Fitzroy Street, St Kilda',
    ]
    let y = 122
    for (const line of lines) {
      ctx.fillText(line, 26, y)
      y += 28
    }
    ctx.fillStyle = 'rgba(26, 22, 19, 0.72)'
    const widths = [330, 300, 326, 250, 318, 280, 190]
    for (let i = 0; i < widths.length; i += 1) {
      ctx.fillRect(26, y + 10 + i * 20, widths[i]!, 2)
    }
    // Withdrawn stamp, angled across the lower right.
    ctx.save()
    ctx.translate(232, 436)
    ctx.rotate(-0.14)
    ctx.strokeStyle = 'rgba(150, 38, 30, 0.8)'
    ctx.lineWidth = 4
    ctx.strokeRect(-96, -28, 192, 56)
    ctx.fillStyle = 'rgba(150, 38, 30, 0.85)'
    ctx.font = '700 27px "Courier New", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('WITHDRAWN', 0, 1)
    ctx.restore()
  })
}

export function signTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 160, (ctx) => {
    ctx.fillStyle = '#1b3a6b'
    ctx.fillRect(0, 0, 1024, 160)
    ctx.strokeStyle = 'rgba(240, 238, 220, 0.75)'
    ctx.lineWidth = 6
    ctx.strokeRect(10, 10, 1004, 140)
    ctx.fillStyle = '#f2eedd'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 64px "Segoe UI", Arial, sans-serif'
    ctx.fillText('ST KILDA POLICE STATION', 512, 84)
  })
}
