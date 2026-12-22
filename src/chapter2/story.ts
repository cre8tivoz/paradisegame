import type { PlaceId } from '../game/place.ts'

/** The places this chapter goes to. */
export type Chapter2Place = Extract<PlaceId, 'street' | 'station' | 'office'>

/**
 * How far Miller has got through Chapter 2, and nothing else. No scene, no
 * screen: just the facts, what they unlock, and how they are saved.
 */

export type ScenePhase = 'opening' | 'morning' | 'bar' | 'lodge' | 'office'

export interface Progress {
  phase: ScenePhase
  /** 0 nothing searched, 1 Crystal's file found, 2 Rakov's record pulled. */
  stage: 0 | 1 | 2
  introDone: boolean
  openingDone: boolean
  morningIntroDone: boolean
  complaintRead: boolean
  leadDone: boolean
  barIntroDone: boolean
  barmanTalked: boolean
  lodgeIntroDone: boolean
  rosieTalked: boolean
  markTalked: boolean
  /** Moretti has the address in Acland Street. */
  officeKnown: boolean
  officeIntroDone: boolean
  sterlingTalked: boolean
  /** Miller and Moretti have agreed on Sterling. The end of the chapter so far. */
  caseMade: boolean
}

export interface Chapter2Save {
  readonly place: Chapter2Place
  readonly progress: Progress
}

export function newProgress(): Progress {
  return {
    phase: 'opening',
    stage: 0,
    introDone: false,
    openingDone: false,
    morningIntroDone: false,
    complaintRead: false,
    leadDone: false,
    barIntroDone: false,
    barmanTalked: false,
    lodgeIntroDone: false,
    rosieTalked: false,
    markTalked: false,
    officeKnown: false,
    officeIntroDone: false,
    sterlingTalked: false,
    caseMade: false,
  }
}

/** Where the car can go from here. */
export function destinations(progress: Progress, here: Chapter2Place): Chapter2Place[] {
  if (!progress.leadDone) return []
  const open: Chapter2Place[] = ['street', 'station']
  if (progress.officeKnown) open.push('office')
  return open.filter((id) => id !== here)
}

/** What to do next, in a few words. `indoors` is which building on the street he is in. */
export function objective(p: Progress, here: Chapter2Place, indoors: 'bar' | 'lodge' | null): string {
  if (p.phase === 'opening') {
    if (p.stage === 0) return 'Search the terminal for Crystal'
    return p.stage === 1 ? "Pull V. Rakov's record" : 'Talk to Moretti'
  }
  if (!p.complaintRead) return 'Read the printout on your desk'
  if (!p.leadDone) return 'Talk to Moretti about the complaint'
  if (p.caseMade) return 'The bank opens at nine. To be continued'
  if (p.sterlingTalked) return 'Talk to Moretti'
  if (p.officeKnown) return here === 'office' ? 'Question Mr Sterling' : 'Drive to Sterling & Co.'
  if (p.markTalked) return 'Talk to Moretti about Sterling'
  if (here !== 'street') return 'Drive to Fitzroy Street'
  if (!p.barmanTalked) return indoors === 'bar' ? 'Talk to the barman' : "Go into Mahoney's Bar"
  if (indoors !== 'lodge') return 'Go to the Paradise Lodge'
  return p.rosieTalked ? 'Talk to Mark, by the stairs' : 'Talk to Rosie at reception'
}

const PHASES: readonly unknown[] = ['opening', 'morning', 'bar', 'lodge', 'office']
const PLACES: readonly unknown[] = ['street', 'station', 'office']

export function isChapter2Save(value: unknown): value is Chapter2Save {
  if (typeof value !== 'object' || value === null) return false
  const { place, progress } = value as { place?: unknown; progress?: unknown }
  if (!PLACES.includes(place) || typeof progress !== 'object' || progress === null) return false
  const p = progress as Record<string, unknown>
  return Object.entries(newProgress()).every(([key, fresh]) => {
    if (key === 'phase') return PHASES.includes(p.phase)
    if (key === 'stage') return p.stage === 0 || p.stage === 1 || p.stage === 2
    return typeof p[key] === typeof fresh
  })
}
