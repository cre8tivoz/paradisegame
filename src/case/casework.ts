import { asset } from '../core/asset.ts'
import type { EvidenceDef } from './evidence.ts'
import { GLASS_PRINT, HAMMER_PRINT, printSvg } from './fingerprint.ts'
import { handSvg, REGISTER_ENTRY, SIGNATURE } from './handwriting.ts'

/**
 * What goes in the case file after the first day. Chapters 1 and 2 are over by
 * the time this is used, so CARRIED is simply there when Chapter 3 opens.
 */

type Ring = readonly [x: number, y: number, r: number]

const typed = (rows: readonly string[], height = rows.length * 22 + 58, title = '', over = ''): string =>
  `<svg viewBox="0 0 400 ${height}" role="img" aria-hidden="true"><rect width="400" height="${height}" fill="#f3eee0"/>
  <text x="20" y="32" font-family="Georgia, serif" font-weight="700" font-size="17" fill="#22395e">${title}</text>
  <g font-family="'Courier New', monospace" font-size="14.5" fill="#26231f">${rows.map((row, i) => `<text x="20" y="${62 + i * 22}" xml:space="preserve">${row}</text>`).join('')}</g>${over}</svg>`

/** A red pencil round something. */
const pencil = (x: number, y: number, w: number, h: number): string => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="none" stroke="#c0392b" stroke-width="3.5"/>`

const ticket = (over = ''): string => typed(['MEL - LAX     06 APR 94', 'ONE WAY       1 ADULT', 'NAME          STERLING/S M', 'PAID          CASH'], undefined, 'Bayside Travel', over)

const birth = (over = ''): string => `<svg viewBox="0 0 440 250" role="img" aria-hidden="true"><rect width="440" height="250" fill="#e6ead9"/><rect x="10" y="10" width="420" height="230" fill="none" stroke="#5f7a63" stroke-width="2"/><rect x="15" y="15" width="410" height="220" fill="none" stroke="#5f7a63"/>
  <text x="220" y="42" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="17" fill="#2f4a36">VICTORIA. CERTIFICATE OF BIRTH</text>
  ${[['Name', 'Stephen Mark STERLING'], ['Born', '11 June 1965, St Kilda'], ['Father', 'Edward Sterling, clerk'], ['Mother', 'Joan Sterling, formerly Marks'], ['Registered', '2 July 1965']].map(([k, v], i) => `<text x="34" y="${80 + i * 34}" font-family="Georgia, serif" font-size="13" fill="#5f7a63">${k}</text><path d="M118 ${85 + i * 34}H406" stroke="#a9b7a2"/><text x="124" y="${80 + i * 34}" font-family="'Courier New', monospace" font-size="16" fill="#26231f">${v}</text>`).join('')}${over}</svg>`

const deed = `<svg viewBox="0 0 440 250" role="img" aria-hidden="true"><rect width="440" height="250" fill="#efe6cd"/><rect x="0" y="206" width="440" height="13" fill="#d08a92"/>
  <text x="220" y="40" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="19" fill="#26231f">DEED OF TRUST</text>
  <g font-family="Georgia, serif" font-size="14.5" fill="#26231f">${['Made for Crystal, by her mother, 3 May 1988.', 'Trustee: Edward Sterling, solicitor, Acland Street.', 'The whole of the fund to be paid to Crystal on', '5 April 1994, when she turns twenty-five.', 'The trustee to show his accounts on that day.'].map((row, i) => `<text x="32" y="${78 + i * 25}">${row}</text>`).join('')}</g></svg>`

const page = `<svg viewBox="0 0 400 300" role="img" aria-hidden="true"><path d="M14 0L30 6L46 1L70 7L98 2L124 8L160 1L196 7L240 2L282 8L320 2L356 7L400 1V300H0V4Z" fill="#f4efdf"/>
  <g stroke="#a9bccb" stroke-width="1">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M0 ${54 + i * 32}H400"/>`).join('')}</g><path d="M40 0V300" stroke="#d49a92"/>
  <g font-family="'Bradley Hand', 'Segoe Print', 'Comic Sans MS', cursive" font-size="17" fill="#2a3560">${["It's Mark's writing on the bank card.", 'Same S as the book at the lodge.', '3 x $1,500. Not a mistake.', 'Mr Sterling knows. He put him on it.', 'Police in the morning, then gone.', "If I'm not around, ask Mark to", 'write his name.'].map((row, i) => `<text x="50" y="${49 + i * 32}">${row}</text>`).join('')}</g></svg>`

const loops = `<svg viewBox="0 0 440 190" role="img" aria-hidden="true"><rect width="440" height="190" rx="12" fill="#4a2f22"/><rect x="12" y="12" width="416" height="166" rx="8" fill="#6d1f2a"/><path d="M12 96H428" stroke="#3a1016" stroke-width="3"/>
  ${[0, 1, 2, 3, 4, 5].map((i) => {
    const x = 52 + i * 56
    const syringe = i === 4 ? '' : `<rect x="${x - 8}" y="44" width="16" height="78" rx="2" fill="#dfe8ea" opacity=".9"/><path d="M${x} 122V152" stroke="#c9d1d4" stroke-width="2"/><path d="M${x} 44V24M${x - 10} 24H${x + 10}" stroke="#e8edef" stroke-width="4"/>${[56, 68, 80, 92, 104].map((y) => `<path d="M${x - 8} ${y}H${x}" stroke="#39434a" stroke-width="1.4"/>`).join('')}`
    return `${syringe}<rect x="${x - 14}" y="88" width="28" height="15" rx="3" fill="#2c1b13"/>`
  }).join('')}
  <rect x="386" y="50" width="26" height="60" rx="4" fill="#cfd8d2"/><rect x="386" y="44" width="26" height="11" rx="2" fill="#8d9490"/><text x="399" y="86" text-anchor="middle" font-family="Arial, sans-serif" font-size="5.6" font-weight="700" fill="#22395e">INSULIN</text></svg>`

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
  { id: 'ticket', label: "Travel agent's folder", look: "Torn in half, in Mark's bin.", examine: 'Melbourne to Los Angeles, 6 April 1994. One seat, one way, in the name of S. M. Sterling. Paid in cash.', landsIn: ['S4'], art: ticket() },
]

/** Filed on Tuesday, and in the small hours after it. */
export const CHAPTER4_EVIDENCE: readonly EvidenceDef[] = [
  { id: 'trust-deed', label: 'Trust papers', look: "From the deed box in Sterling's safe.", examine: "Everything her mother left goes to Crystal on 5 April 1994, the day she turns twenty-five. The day the trustee has to show his accounts.", landsIn: ['S4'], art: deed },
  { id: 'birth', label: 'Birth certificate', look: "Folded small, in with Crystal's papers.", examine: 'Stephen Mark Sterling, born 11 June 1965. Father, Edward Sterling.', landsIn: ['S4'], art: birth() },
  { id: 'insulin', label: 'Little leather case', look: "From the pocket of Sterling's overcoat.", examine: 'Insulin. There are loops for six syringes, and five syringes.', landsIn: ['S4'], art: loops },
  { id: 'mark-statement', label: "Mark's statement", look: 'Taken at the lodge on Sunday.', examine: "'An older bloke, blue shirt, coming down the side stairs from the verandah. Sterling. Her solicitor.' He never said that was his father.", landsIn: ['S4'] },
  { id: 'confession', label: "Sterling's statement", look: 'Taped on Tuesday morning.', examine: "Mark rang him at ten past two. He came in by the back gate, left the needle in her arm and stood the photograph up. He says she was already dead.", landsIn: ['S4'] },
  { id: 'page', label: "Crystal's page", look: 'Pinned behind the map in Room 1A.', examine: "Torn out of her notebook. She'd worked out whose writing it was.", landsIn: ['S4'], art: page },
]

/** Two things in the case file that belong together, and what shows it. */
export interface Pair {
  readonly id: 'hand' | 'thumb' | 'name'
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
  {
    id: 'name',
    of: ['birth', 'ticket'],
    verdict: "S. M. Sterling is Stephen Mark Sterling. Mark is Edward Sterling's son.",
    art: { birth: birth(pencil(224, 74, 112, 19)), ticket: ticket(pencil(194, 101, 64, 16)) },
  },
]

export function pairOf(a: string, b: string): Pair | undefined {
  return PAIRS.find(({ of }) => of.includes(a) && of.includes(b) && a !== b)
}
