/**
 * How far Miller has got through Chapter 3, "The Money", Monday 28 February
 * 1994. Just the facts, what they unlock, and how they are saved.
 */

export type Chapter3Place = 'station' | 'bank' | 'street' | 'pier'
export type Chapter3Phase = 'morning' | 'dusk' | 'night'

export interface Progress {
  phase: Chapter3Phase
  introDone: boolean
  /** The lab's report on the hammer. */
  reportRead: boolean
  leadDone: boolean
  bankIntroDone: boolean
  tellerTalked: boolean
  /** Mr Barrow, the manager, has gone through the bank's own record. */
  barrowTalked: boolean
  cardSeen: boolean
  statementSeen: boolean
  /** The bank's card and the lodge's register, side by side. */
  handMatched: boolean
  /** Moretti has said where Rakov fishes. */
  pierKnown: boolean
  pierIntroDone: boolean
  rakovTalked: boolean
  lodgeIntroDone: boolean
  rosieTalked: boolean
  /** Shown the statement, she has handed over the spare key. */
  rosieConfronted: boolean
  roomOpen: boolean
  roomIntroDone: boolean
  glassFound: boolean
  ticketFound: boolean
  /** The glass and the hammer, side by side. */
  printMatched: boolean
  /** Miller and Moretti know who swung it, and who let him. */
  done: boolean
}

export interface Chapter3Save {
  readonly place: Chapter3Place
  readonly progress: Progress
}

export function newProgress(): Progress {
  return {
    phase: 'morning',
    introDone: false,
    reportRead: false,
    leadDone: false,
    bankIntroDone: false,
    tellerTalked: false,
    barrowTalked: false,
    cardSeen: false,
    statementSeen: false,
    handMatched: false,
    pierKnown: false,
    pierIntroDone: false,
    rakovTalked: false,
    lodgeIntroDone: false,
    rosieTalked: false,
    rosieConfronted: false,
    roomOpen: false,
    roomIntroDone: false,
    glassFound: false,
    ticketFound: false,
    printMatched: false,
    done: false,
  }
}

/** The card has been set against the register, and the statement has been read. */
export const handSettled = (p: Progress): boolean => p.handMatched && p.statementSeen

/** Where the car can go from here. */
export function destinations(p: Progress, here: Chapter3Place): Chapter3Place[] {
  if (!p.leadDone) return []
  if (p.phase === 'morning') {
    const open: Chapter3Place[] = ['bank', 'street', 'station']
    if (p.pierKnown) open.unshift('pier')
    return open.filter((id) => id !== here)
  }
  return p.phase === 'dusk' && p.rakovTalked ? ['street'] : []
}

export type Whereabouts = 'bar' | 'lodge' | 'room4' | null

/** What to do next, in a few words. */
export function objective(p: Progress, here: Chapter3Place, indoors: Whereabouts): string {
  if (p.phase === 'morning') {
    if (!p.reportRead) return 'Read the lab report on your desk'
    if (!p.leadDone) return 'Talk to Moretti about the hammer'
    if (p.pierKnown) return 'Drive to St Kilda Pier'
    if (!p.tellerTalked) return here === 'bank' ? 'Talk to the teller' : 'Drive to the bank on Fitzroy Street'
    if (!p.barrowTalked) return here === 'bank' ? 'Talk to Mr Barrow, the manager' : 'Go back to the bank'
    if (!p.cardSeen || !p.statementSeen) return here === 'bank' ? 'Examine the papers on the counter' : 'Go back to the bank'
    if (!p.handMatched) return 'Open your notebook. Who else writes like that card?'
    return 'Talk to Moretti'
  }
  if (p.phase === 'dusk') return p.rakovTalked ? 'Talk to Moretti' : 'Find Rakov on the pier'
  if (p.done) return "Sterling's office, first thing. To be continued"
  if (!p.rosieConfronted) {
    if (indoors === null) return 'Go into the Paradise Lodge'
    return p.rosieTalked ? "Show Rosie what doesn't add up" : 'Talk to Rosie at reception'
  }
  if (!p.roomOpen) return 'Unlock Room 4, upstairs at the back'
  if (!p.glassFound || (p.printMatched && !p.ticketFound)) return 'Search Room 4'
  if (!p.printMatched) return 'Open your notebook. Compare the glass'
  return 'Talk to Moretti'
}

/** What is in the case file by now, on top of everything from the first two days. */
export function evidenceSoFar(p: Progress): string[] {
  const ids: string[] = []
  if (p.reportRead) ids.push('print')
  if (p.cardSeen) ids.push('card')
  if (p.statementSeen) ids.push('statement')
  if (p.rakovTalked) ids.push('rakov-statement')
  if (p.glassFound) ids.push('glass')
  if (p.ticketFound) ids.push('ticket')
  return ids
}

const PHASES: readonly unknown[] = ['morning', 'dusk', 'night']
const PLACES: readonly unknown[] = ['station', 'bank', 'street', 'pier']

export function isChapter3Save(value: unknown): value is Chapter3Save {
  if (typeof value !== 'object' || value === null) return false
  const { place, progress } = value as { place?: unknown; progress?: unknown }
  if (!PLACES.includes(place) || typeof progress !== 'object' || progress === null) return false
  const p = progress as Record<string, unknown>
  return Object.entries(newProgress()).every(([key, fresh]) => (key === 'phase' ? PHASES.includes(p.phase) : typeof p[key] === typeof fresh))
}
