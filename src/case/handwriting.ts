/**
 * Handwriting as pen strokes, so the same hand can turn up on a bank card, in
 * the guest register and side by side in the notebook without needing a font.
 * Each stroke is an SVG path in a box 400 wide and 100 high.
 */

export interface Hand {
  readonly strokes: readonly string[]
  /** Where the pen was dug in: full stops and hard down strokes. */
  readonly dug: readonly string[]
  readonly ink: string
  readonly weight: number
}

/** "S. Sterling", as it is signed on the bank's card. */
export const SIGNATURE: Hand = {
  ink: '#1b2340',
  weight: 3.4,
  strokes: [
    'M46 22 C34 8 12 16 18 32 C24 46 46 46 44 64 C42 82 16 84 8 70',
    'M122 20 C108 6 84 14 90 32 C96 46 120 46 118 66 C116 84 88 86 80 70',
    'M118 66 C126 62 134 58 142 48',
    'M128 44 L170 38',
    'M150 74 C156 80 164 72 170 62 C178 48 190 50 184 60 C178 68 168 66 168 70 C170 82 188 78 196 62',
    'M196 62 C198 54 204 52 206 58 C208 64 214 54 220 56',
    'M208 58 L202 80 C206 84 216 72 224 58',
    'M224 74 C236 60 250 26 240 20 C230 18 226 60 230 74 C234 84 246 70 252 58',
    'M252 58 L248 76 C252 82 260 70 264 60',
    'M264 58 L260 80 C264 64 276 50 282 58 C284 64 278 80 286 78 C292 76 298 66 302 60',
    'M324 58 C312 50 298 60 302 72 C308 82 322 70 325 56 C322 84 318 104 302 98 C292 92 320 82 372 62',
    'M88 92 C150 84 250 90 340 84',
  ],
  dug: ['M58 74 l2 2', 'M152 14 L148 76', 'M262 38 l3 -2'],
}

/** "M.", and what he paid, as it is written in the lodge's register. */
export const REGISTER_ENTRY: Hand = {
  ink: '#1b2340',
  weight: 3.4,
  strokes: [
    'M14 80 C20 60 26 38 30 18',
    'M32 18 C38 36 42 52 48 62 C54 46 62 30 72 16',
    'M72 16 C70 40 68 62 74 76 C80 82 90 74 98 62',
    // "St K", for the address: the same S, the same t.
    'M176 22 C164 8 142 16 148 32 C154 46 176 46 174 64 C172 82 146 84 138 70',
    'M174 64 C182 60 190 56 198 48',
    'M184 44 L226 38',
    'M208 74 C214 82 224 74 230 64',
    'M286 24 C276 38 266 46 256 52 C270 58 280 70 296 78',
  ],
  dug: ['M112 74 l2 2', 'M208 14 L204 76', 'M258 18 L252 80'],
}

/** Put a piece of handwriting on a canvas. */
export function drawHand(c: CanvasRenderingContext2D, hand: Hand, x: number, y: number, scale: number): void {
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.strokeStyle = hand.ink
  c.lineWidth = hand.weight
  for (const d of hand.strokes) c.stroke(new Path2D(d))
  c.lineWidth = hand.weight * 1.9
  for (const d of hand.dug) c.stroke(new Path2D(d))
  c.restore()
}

/** The same as markup, for the notebook. `mark` rings the strokes that give him away. */
export function handSvg(hand: Hand, mark: readonly (readonly [number, number, number])[] = []): string {
  const line = (d: string, w: number): string => `<path d="${d}" stroke-width="${w}"/>`
  const ink = [...hand.strokes.map((d) => line(d, hand.weight)), ...hand.dug.map((d) => line(d, hand.weight * 1.9))].join('')
  const rings = mark.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')
  return `<g fill="none" stroke="${hand.ink}" stroke-linecap="round" stroke-linejoin="round">${ink}</g><g class="notebook-ring" fill="none" stroke="#b3271e" stroke-width="2.2">${rings}</g>`
}
