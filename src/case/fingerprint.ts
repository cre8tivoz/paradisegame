/**
 * One thumb, drawn in code: a loop, with an old cut across it. The hammer and
 * the glass both carry it, so anyone who looks at the two can see for
 * themselves that they agree.
 */

/** Every ridge, as SVG path data in a box 160 wide and 200 high. */
function ridges(): string[] {
  const out: string[] = []
  for (let i = 0; i < 15; i += 1) {
    const r = 3 + i * 5.7
    const points: string[] = []
    const put = (x: number, y: number): void => {
      // Everything below the core leans over to one side and runs out there.
      const fall = Math.max(0, y - 78)
      const wave = Math.sin(y * 0.07 + i * 0.9) * 1.2 + Math.sin(x * 0.09 + i * 1.7) * 0.8
      points.push(`${(x - fall * fall * 0.0042 + wave).toFixed(1)} ${(y + wave * 0.4).toFixed(1)}`)
    }
    for (let y = 206; y > 82; y -= 8) put(82 - r * (1 + (y - 82) * 0.0022), y)
    for (let k = 0; k <= 24; k += 1) {
      const a = Math.PI * (1 - k / 24)
      put(82 + Math.cos(a) * r, 82 - Math.sin(a) * r * 1.12)
    }
    for (let y = 90; y < 210; y += 8) put(82 + r * (1 + (y - 82) * 0.0022), y)
    out.push(`M${points.join('L')}`)
  }
  return out
}

/** Where the ridges break. Different on each ridge, the same on every print. */
const BREAKS = ['46 3 25 2.6', '31 2.6 58 3', '70 3', '24 2.8 40 2.6 63 3', '88 3 30 2.6', '52 2.6', '37 3 81 2.6'] as const

export interface PrintLook {
  readonly paper: string
  readonly ink: string
  /** What of the thumb came off, as an SVG shape. */
  readonly mask: string
  /** Turned, as it was when it touched. */
  readonly turn: number
}

export const HAMMER_PRINT: PrintLook = {
  paper: '#ece6d4', ink: '#24211d', turn: -4,
  mask: '<ellipse cx="80" cy="98" rx="60" ry="84"/>',
}
export const GLASS_PRINT: PrintLook = {
  paper: '#39454a', ink: '#e9eeea', turn: 13,
  mask: '<path d="M34 44C52 14 118 16 134 56C146 92 136 128 116 142C92 158 48 150 32 120C22 96 24 66 34 44Z"/>',
}

export function printSvg(id: string, look: PrintLook, rings = false): string {
  const lines = ridges().map((d, i) => `<path d="${d}" stroke-dasharray="${BREAKS[i % BREAKS.length]}"/>`).join('')
  const marks = [[82, 78, 12], [58, 106, 11], [109, 64, 11]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')
  return `<svg viewBox="0 0 160 200" role="img" aria-hidden="true"><rect width="160" height="200" fill="${look.paper}"/>
    <defs><clipPath id="${id}">${look.mask}</clipPath></defs>
    <g transform="rotate(${look.turn} 80 100)"><g clip-path="url(#${id})">
      <g fill="none" stroke="${look.ink}" stroke-width="2.7" stroke-linecap="round">${lines}</g>
      <path d="M40 122L122 52" stroke="${look.paper}" stroke-width="4.2"/>
    </g>${rings ? `<g class="notebook-ring" fill="none" stroke="#d2402f" stroke-width="2.6">${marks}</g>` : ''}</g></svg>`
}
