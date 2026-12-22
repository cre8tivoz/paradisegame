import { asset } from '../core/asset.ts'
import type { EvidenceDef } from './evidence.ts'
import { GLASS_PRINT, HAMMER_PRINT, printSvg } from './fingerprint.ts'
import { handSvg, REGISTER_ENTRY, SIGNATURE } from './handwriting.ts'

/**
 * What goes in the case file after the first day. Chapters 1 and 2 are over by
 * the time this is used, so CARRIED is simply there when Chapter 3 opens.
 */

type Ring = readonly [x: number, y: number, r: number]

const typed = (rows: readonly string[], height = rows.length * 22 + 58, title = ''): string =>
  `<svg viewBox="0 0 400 ${height}" role="img" aria-hidden="true"><rect width="400" height="${height}" fill="#f3eee0"/>
  <text x="20" y="32" font-family="Georgia, serif" font-weight="700" font-size="17" fill="#22395e">${title}</text>
  <g font-family="'Courier New', monospace" font-size="14.5" fill="#26231f">${rows.map((row, i) => `<text x="20" y="${62 + i * 22}" xml:space="preserve">${row}</text>`).join('')}</g></svg>`

const register = (mark: readonly Ring[] = []): string => `<svg viewBox="0 0 440 190" role="img" aria-hidden="true"><rect width="440" height="190" fill="#f1e8d0"/>
  <g stroke="#9db0bd" stroke-width="1">${[52, 100, 170].map((y) => `<path d="M0 ${y}H440"/>`).join('')}</g><path d="M66 0V190" stroke="#c98a80"/>
  <text x="80" y="24" font-family="Georgia, serif" font-size="13" fill="#6a5a48">Name</text><text x="244" y="24" font-family="Georgia, serif" font-size="13" fill="#6a5a48">Of</text>
  <text x="20" y="44" font-family="Georgia, serif" font-size="13" fill="#6a5a48">Room</text>
  <text x="28" y="92" font-family="Georgia, serif" font-style="italic" font-size="20" fill="#54443a">7</text><text x="82" y="92" font-family="Georgia, serif" font-style="italic" font-size="20" fill="#54443a">Mr and Mrs Doyle</text><text x="252" y="92" font-family="Georgia, serif" font-style="italic" font-size="20" fill="#54443a">Ballarat</text>
  <text x="26" y="160" font-family="Georgia, serif" font-style="italic" font-size="24" fill="#54443a">4</text>
  <g transform="translate(80 103) scale(0.74)">${handSvg(REGISTER_ENTRY, mark)}</g></svg>`

const card = (mark: readonly Ring[] = []): string => `<svg viewBox="0 0 440 190" role="img" aria-hidden="true"><rect width="440" height="190" fill="#ece4cc"/><rect width="440" height="30" fill="#22395e"/>
  <text x="16" y="21" font-family="Arial, sans-serif" font-weight="700" font-size="14" fill="#f3ecd9">SPECIMEN SIGNATURE</text>
  <text x="16" y="52" font-family="Arial, sans-serif" font-size="12.5" fill="#4a4a4a">Account: Crystal, trust. Second signatory. Lodged 10 January 1994</text>
  <path d="M16 162H424" stroke="#6a6a6a"/>
  <g transform="translate(24 74) scale(0.98)">${handSvg(SIGNATURE, mark)}</g></svg>`

/** Crystal's account since New Year. The bank's paper shows these rows as well. */
export const STATEMENT_ROWS = [
  '10 JAN  SIGNATORY ADDED',
  '14 JAN  CASH, C.          85.00',
  '18 JAN  S. STERLING     1500.00',
  '21 JAN  CASH, C.          85.00',
  '28 JAN  CASH, C.          85.00',
  '01 FEB  S. STERLING     1500.00',
  '04 FEB  CASH, C.          85.00',
  '11 FEB  CASH, C.          85.00',
  '15 FEB  S. STERLING     1500.00',
  '18 FEB  CASH, C.          85.00',
  '22 FEB  BALANCE          410.00',
] as const

/** Filed over the first two days, whichever way they were played. */
export const CARRIED: readonly EvidenceDef[] = [
  { id: 'complaint', label: 'Complaint, 1993', look: "Crystal's statement about Victor Rakov.", examine: "14 August 1993, Mahoney's Bar. He twisted her arm behind her back. She withdrew it two days later.", landsIn: ['S2'] },
  { id: 'record', label: "Rakov's record", look: 'Victor Rakov, born 1946.', examine: 'Assault. Armed robbery. Released in 1993.', landsIn: ['S2'], art: `<img src="${asset('textures/victor-record.jpg')}" alt="" />` },
  { id: 'register', label: 'Guest register', look: 'Room 4, signed in three weeks ago.', examine: "'M.', of St Kilda. He writes hard. The full stop has nearly gone through the page.", landsIn: ['S3'], art: register() },
  { id: 'rentbook', label: "Rosie's rent book", look: 'A line and a date for every room.', examine: "Room 1A is paid by Sterling & Co., every month, regular as clockwork. Room 4 is cash.", landsIn: ['S3'] },
  { id: 'trust', label: 'Trust ledger', look: "Crystal's trust, from Sterling's desk.", examine: "Three payments since January, $4,500 in all, marked 'S. Sterling, drawings'.", landsIn: ['S3'] },
  { id: 'sterling-diary', label: "Sterling's diary", look: 'Tuesday the 22nd of February.', examine: "'Lodge, 1A, 3 p.m.' in his own hand.", landsIn: ['S4'] },
]

/** Filed on Monday. */
export const CHAPTER3_EVIDENCE: readonly EvidenceDef[] = [
  { id: 'print', label: 'Print from the hammer', look: 'Lab report, 28 February.', examine: "Blood on the head is Crystal's group. One clear thumb on the handle, with an old cut across it. It isn't Rakov's, and it isn't on file. The syringe and the photo frame were wiped clean.", landsIn: ['S3', 'S4'], art: printSvg('print-hammer', HAMMER_PRINT) },
  { id: 'card', label: 'Signature card', look: "From the bank. 'S. Sterling'.", examine: 'It gave him the right to draw on her money. The pen has been dug in on the down strokes, and the full stop has nearly gone through the card.', landsIn: ['S3', 'S4'], art: card() },
  { id: 'statement', label: 'Bank statement', look: "Crystal's account since New Year.", examine: "Three withdrawals of $1,500, signed 'S. Sterling'. Crystal drew $85 in cash every Friday. She told the teller it was for her rent.", landsIn: ['S3'], art: typed(STATEMENT_ROWS, undefined, 'Southern Savings Bank') },
  { id: 'rakov-statement', label: "Rakov's statement", look: 'Taken on St Kilda Pier.', examine: "Crystal hid with him from Tuesday night. At two on Saturday he was in the lane behind the lodge. Two bangs, then the bolt. A young man with his hair tied back let an older man in by the gate. Good coat, little case.", landsIn: ['S4'] },
  { id: 'glass', label: 'Glass from Room 4', look: 'He left it on the shelf over the basin.', examine: "Moretti's dusted it. One good thumb.", landsIn: ['S3', 'S4'], art: printSvg('print-glass', GLASS_PRINT) },
  { id: 'ticket', label: "Travel agent's folder", look: "Torn in half, in Mark's bin.", examine: 'Melbourne to Los Angeles, 6 April 1994. One seat, one way, in the name of S. M. Sterling. Paid in cash.', landsIn: ['S4'], art: typed(['MEL - LAX     06 APR 94', 'ONE WAY       1 ADULT', 'NAME          STERLING/S M', 'PAID          CASH'], undefined, 'Bayside Travel') },
]

/** Two things in the case file that belong together, and what shows it. */
export interface Pair {
  readonly id: 'hand' | 'thumb'
  readonly of: readonly [string, string]
  readonly verdict: string
  /** The two with the places that agree ringed. */
  readonly art: Readonly<Record<string, string>>
}

export const PAIRS: readonly Pair[] = [
  {
    id: 'hand',
    of: ['card', 'register'],
    verdict: "The same S. The same hard down stroke on the t, and the same full stop dug into the paper. One man wrote both.",
    art: {
      card: card([[25, 46, 34], [151, 45, 22], [59, 75, 10]]),
      register: register([[155, 46, 34], [206, 45, 22], [113, 75, 10]]),
    },
  },
  {
    id: 'thumb',
    of: ['print', 'glass'],
    verdict: 'The same loop, the same breaks, the same old cut across it. Whoever drank from the glass held the hammer.',
    art: { print: printSvg('pair-hammer', HAMMER_PRINT, true), glass: printSvg('pair-glass', GLASS_PRINT, true) },
  },
]

export function pairOf(a: string, b: string): Pair | undefined {
  return PAIRS.find(({ of }) => of.includes(a) && of.includes(b) && a !== b)
}
