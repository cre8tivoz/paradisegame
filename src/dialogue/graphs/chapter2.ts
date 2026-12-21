import type { DialogueGraph } from '../graph.ts'

/**
 * Chapter 2 opening. St Kilda Police Station, after hours.
 *
 * Miller and Constable Moretti are at the records terminal, widening the
 * search past the lodge. Scene 1 found no history on Crystal because there was
 * none on the surface: the first pass is clean, and the terminal turns up one
 * withdrawn complaint from 1993 that names V. Rakov. Pulling his record puts
 * the man from the photograph on the screen.
 *
 * Short, plain, and it stops at the record. Everything after this belongs to
 * the rest of chapter 2.
 */

export const CHAPTER2_INTRO: DialogueGraph = {
  id: 'chapter2.intro',
  start: 'terminal',
  nodes: {
    terminal: {
      id: 'terminal',
      speaker: 'Moretti',
      line: "Forensics won't have the hammer till morning. I got the station terminal up and pulled what we had on her.",
      next: 'and',
    },
    and: {
      id: 'and',
      speaker: 'Miller',
      line: 'And?',
      next: 'clean',
    },
    clean: {
      id: 'clean',
      speaker: 'Moretti',
      line: 'Crystal. No middle name on the register. No licence. No priors. Nothing on the police index.',
      next: 'widen',
    },
    widen: {
      id: 'widen',
      speaker: 'Miller',
      line: 'Then widen it. Every complaint, every address, every name next to hers. Start at the terminal.',
    },
  },
}

/** First search: the police index finally returns one line. */
export const CHAPTER2_SEARCH_CRYSTAL: DialogueGraph = {
  id: 'chapter2.search.crystal',
  start: 'index',
  nodes: {
    index: {
      id: 'index',
      speaker: 'Moretti',
      line: 'Police index. Crystal. One entry, 1993. A complaint she made, then withdrew.',
      next: 'kind',
    },
    kind: {
      id: 'kind',
      speaker: 'Miller',
      line: 'What kind?',
      next: 'assault',
    },
    assault: {
      id: 'assault',
      speaker: 'Moretti',
      line: 'Assault. The other party is named V. Rakov. No charges laid.',
      next: 'pull',
    },
    pull: {
      id: 'pull',
      speaker: 'Miller',
      line: 'Pull his record.',
    },
  },
}

/** Second search: Rakov's 1993 record and photograph. */
export const CHAPTER2_SEARCH_RAKOV: DialogueGraph = {
  id: 'chapter2.search.rakov',
  start: 'record',
  nodes: {
    record: {
      id: 'record',
      speaker: 'Moretti',
      line: 'Victor Rakov. Born 1946. Assault. Armed robbery. Released in 1993.',
      next: 'photo',
    },
    photo: {
      id: 'photo',
      speaker: 'Miller',
      line: "There's a photograph on the file.",
      next: 'man',
    },
    man: {
      id: 'man',
      speaker: 'Moretti',
      line: "Black shirt. Ponytail. That's the man in Crystal's photo.",
      next: 'print',
    },
    print: {
      id: 'print',
      speaker: 'Miller',
      line: "Print it. Then get me everything with Rakov's name on it.",
    },
  },
}

export const CHAPTER2_MORETTI_WAIT: DialogueGraph = {
  id: 'chapter2.moretti.wait',
  start: 'wait',
  nodes: {
    wait: {
      id: 'wait',
      speaker: 'Moretti',
      line: "Terminal's up, Detective. I'll be here.",
    },
  },
}

export const CHAPTER2_MORETTI_WRAP: DialogueGraph = {
  id: 'chapter2.moretti.wrap',
  start: 'wrap',
  nodes: {
    wrap: {
      id: 'wrap',
      speaker: 'Moretti',
      line: "I'll get everything with Rakov's name on it. It'll be on your desk by morning.",
    },
  },
}
