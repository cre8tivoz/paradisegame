import type * as THREE from 'three'
import { canvasTexture } from './canvas.ts'

/** Pictures and signs painted in code for Mahoney's Bar. */

/** The back-bar mirror: dim room reflections with the pendants glowing in it. */
export function mirrorTexture(): THREE.CanvasTexture {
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
export function neonSignTexture(): THREE.CanvasTexture {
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
export function jukeboxTexture(): THREE.CanvasTexture {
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
export function dartboardTexture(): THREE.CanvasTexture {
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
export function teamPhotoTexture(year: string): THREE.CanvasTexture {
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
