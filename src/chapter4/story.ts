/**
 * How far Miller has got through Chapter 4, "Two Pairs of Hands", Tuesday
 * 1 March 1994. Just the facts, what they unlock, and how they are saved.
 */

export type Chapter4Place = 'office' | 'interview' | 'room1a' | 'street'

export interface Progress {
  officeIntroDone: boolean
  /** Sterling has been handed the warrant, and has given up the numbers. */
  warrantServed: boolean
  safeOpen: boolean
  deedSeen: boolean
  birthSeen: boolean
  /** The birth certificate and the plane ticket, side by side. */
  nameMatched: boolean
  /** Sterling's overcoat, and what was in the pocket. */
  coatSearched: boolean
  interviewIntroDone: boolean
  interviewBegun: boolean
  /** How many of the questions Sterling has run out of answers to. */
  sterlingStep: number
  roomIntroDone: boolean
  pageFound: boolean
  markArrived: boolean
  markBegun: boolean
  /** How much of the night has been put back together. */
  markStep: number
  dawnIntroDone: boolean
  rosieTold: boolean
  done: boolean
}

export interface Chapter4Save {
  readonly place: Chapter4Place
  readonly progress: Progress
}

export function newProgress(): Progress {
  return {
    officeIntroDone: false,
    warrantServed: false,
    safeOpen: false,
    deedSeen: false,
    birthSeen: false,
    nameMatched: false,
    coatSearched: false,
    interviewIntroDone: false,
    interviewBegun: false,
    sterlingStep: 0,
    roomIntroDone: false,
    pageFound: false,
    markArrived: false,
    markBegun: false,
    markStep: 0,
    dawnIntroDone: false,
    rosieTold: false,
    done: false,
  }
}

/** Something to put in front of somebody, and what they say if it is not the right thing. */
export interface Question {
  readonly ask: string
  readonly right: readonly string[]
  /** The rest of what is offered, with the answer it gets. */
  readonly wrong: Readonly<Record<string, string>>
  /** Everything offered, in the order it is shown. */
  readonly offer: readonly string[]
}

export const STERLING_QUESTIONS: readonly Question[] = [
  {
    ask: 'What puts Sterling at the lodge that night?',
    offer: ['sterling-diary', 'gate', 'rakov-statement', 'trust'],
    right: ['rakov-statement'],
    wrong: {
      'sterling-diary': "That's the Tuesday, Detective. I've told you about the Tuesday.",
      gate: "A back gate was open. I'd imagine it often is.",
      trust: "That may say I'm a poor bookkeeper. It doesn't say where I was at two in the morning.",
    },
  },
  {
    ask: 'What was in the little case?',
    offer: ['trust-deed', 'needle', 'insulin', 'frame'],
    right: ['insulin'],
    wrong: {
      'trust-deed': 'Papers, then. I am a solicitor. I carry papers.',
      needle: "You'd find one of those in any gutter on Fitzroy Street. What has it got to do with me?",
      frame: "That's Mr Rakov in the photograph. I'd have thought that was your answer.",
    },
  },
  {
    ask: "He's covering for somebody. What hasn't he been told?",
    offer: ['ticket', 'mark-statement', 'glass', 'birth'],
    right: ['mark-statement'],
    wrong: {
      ticket: "A young man's bought himself a ticket. He'd have told me in his own time.",
      glass: "You've got a thumb. You haven't got the hand it goes with.",
      birth: "I have a son. A lot of men do. I haven't seen him since Christmas.",
    },
  },
]

export const MARK_QUESTIONS: readonly Question[] = [
  {
    ask: 'Tuesday, ten past three. What did she find out at the bank?',
    offer: ['statement', 'card', 'rentbook', 'diary'],
    right: ['card'],
    wrong: {
      statement: "So there was money missing. That's Sterling's office, not me.",
      rentbook: "That's Rosie's book. I paid mine in cash.",
      diary: "That's right. Three o'clock, lunch with me. She never showed. I told you that.",
    },
  },
  {
    ask: 'Where was she until Friday night?',
    offer: ['complaint', 'lighter', 'rakov-statement', 'register'],
    right: ['rakov-statement'],
    wrong: {
      complaint: "Rakov? He broke her arm, near enough. It's in your own files. She wouldn't go near him.",
      lighter: "Half of Fitzroy Street's got one of those.",
      register: "That's me signing in. I never said I wasn't staying here.",
    },
  },
  {
    ask: 'Two on Saturday morning. What puts him in this room?',
    offer: ['hammer', 'print', 'needle', 'temple'],
    right: ['print'],
    wrong: {
      hammer: "It's Rosie's hammer. It lives by the shed. Anybody could've picked it up.",
      needle: 'I never touched that needle.',
      temple: "I know what happened to her. Everybody on the street knows. It doesn't mean I was here.",
    },
  },
  {
    ask: 'What did he do next?',
    offer: ['sling', 'sill', 'gate', 'frame'],
    right: ['gate'],
    wrong: {
      sling: "I didn't do that. I didn't tie anything on her.",
      sill: "So somebody opened a window. It's a hot room.",
      frame: "I never touched the photo. It was always lying on its face.",
    },
  },
  {
    ask: 'What says he was never taking her with him?',
    offer: ['note', 'ticket', 'trust-deed', 'page'],
    right: ['ticket'],
    wrong: {
      note: "She wrote that. 'Can't wait.' That's her and me. That's what I'm telling you.",
      'trust-deed': "That's her birthday. We were going the day after. She had it all worked out.",
      page: "She was upset when she wrote that. She'd have come round.",
    },
  },
]

/** The papers in the safe have both been read. */
export const papersRead = (p: Progress): boolean => p.deedSeen && p.birthSeen


/** What to do next, in a few words. */
export function objective(p: Progress, here: Chapter4Place): string {
  if (here === 'office') {
    if (!p.warrantServed) return 'Serve the warrant on Sterling'
    if (!p.safeOpen) return 'Open the safe'
    if (!papersRead(p)) return "Examine the papers in Crystal's deed box"
    if (!p.nameMatched) return "Open your notebook. Whose name's on that ticket?"
    if (!p.coatSearched) return "Fetch Sterling's overcoat"
    return 'Talk to Moretti'
  }
  if (here === 'interview') {
    if (!p.interviewBegun) return 'Question Sterling'
    if (p.sterlingStep < STERLING_QUESTIONS.length) return "Show Sterling what he can't explain"
    return 'Talk to Moretti'
  }
  if (here === 'room1a') {
    if (!p.pageFound) return 'Find the page before Mark does'
    if (!p.markArrived) return 'Wait for Mark'
    if (!p.markBegun) return 'Talk to Mark'
    if (p.markStep < MARK_QUESTIONS.length) return 'Take Mark through that night, one step at a time'
    return 'Talk to Moretti'
  }
  if (!p.rosieTold) return 'Tell Rosie'
  return p.done ? 'Case closed' : 'Talk to Moretti'
}

/** What is in the case file by now, on top of everything from the first three days. */
export function evidenceSoFar(p: Progress): string[] {
  const ids: string[] = []
  if (p.deedSeen) ids.push('trust-deed')
  if (p.birthSeen) ids.push('birth')
  if (p.coatSearched) ids.push('insulin', 'mark-statement')
  if (p.sterlingStep >= STERLING_QUESTIONS.length) ids.push('confession')
  if (p.pageFound) ids.push('page')
  return ids
}

const PLACES: readonly unknown[] = ['office', 'interview', 'room1a', 'street']

export function isChapter4Save(value: unknown): value is Chapter4Save {
  if (typeof value !== 'object' || value === null) return false
  const { place, progress } = value as { place?: unknown; progress?: unknown }
  if (!PLACES.includes(place) || typeof progress !== 'object' || progress === null) return false
  const p = progress as Record<string, unknown>
  return Object.entries(newProgress()).every(([key, fresh]) => typeof p[key] === typeof fresh)
}
