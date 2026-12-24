import type { Card } from './cards.ts'

/** What comes up before the first title card. */
export const OPENING: readonly Card[] = [
  { lines: ['A death has occurred at the Paradise Lodge in St\u00a0Kilda, a run-down boarding house on Grey\u00a0Street.'], hold: 6.5 },
  { lines: ["Detective Graham Miller and Constable Joey Moretti investigate and find a case that's grubbier than it looks."], hold: 6.5 },
]

/** What comes up after the ending. Only things that are really in the game. */
export const CREDITS: readonly Card[] = [
  { over: 'Pictures', lines: ['Assets from Envato', 'Images generated in Nano Banana'], hold: 4 },
  { over: 'Sound', lines: ['Made from scratch for this game'], under: ['No recordings used'], hold: 3.6 },
  { over: 'Built with', lines: ['three.js', 'GSAP'], under: ['by the three.js authors and GreenSock'], hold: 3.6 },
  { over: '3D design by', lines: ['Claudia & Camillo & Claude'], hold: 4 },
]

export const DESIGNED_BY: Omit<Card, 'buttons'> = {
  over: 'Designed by',
  lines: ['Slopicelli Andronis'],
  under: ['at Witchdaddy Labs', 'for Bad Character Books'],
  hold: 0,
}
