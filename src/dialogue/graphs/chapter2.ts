import type { DialogueGraph } from '../graph.ts'

/**
 * Chapter 2. St Kilda Police Station, after hours and the next morning.
 *
 * Opening: Miller and Constable Moretti are at the records terminal, widening
 * the search past the lodge. Scene 1 found no history on Crystal because there
 * was none on the surface: the first pass is clean, and the terminal turns up
 * one withdrawn complaint from 1993 that names V. Rakov. Pulling his record
 * puts the man from the photograph on the screen.
 *
 * Next scene: the morning after. Everything with Rakov's name on it has come
 * off the printer. Crystal's 1993 complaint puts Rakov in Mahoney's Bar, the
 * same name on her lighter and in her diary, and leaves one question open:
 * who is the M she was meeting there?
 *
 * Scene 3: Mahoney's Bar, before the lunch crowd. The barman remembers
 * Crystal's Tuesday appointments, Rakov's drunken grab, and the man she called
 * M. He has a name from an open tab: Mark, staying at the Paradise Lodge.
 *
 * Scene 4: the Paradise Lodge, the same afternoon. Rosie and Mark fill in the
 * rest: Mark is M, Crystal was leaving with him, and her solicitor Sterling
 * handled her money and came down the side stairs the day she went missing.
 *
 * Scene 5: Sterling & Co., Acland Street. Sterling admits the trust drawings
 * and puts himself in room 1A on Tuesday, then claims he has made good what
 * was owed. The league shows three payments of $1,500 to S. Sterling.
 *
 * Scene 6: the National Bank, Fitzroy Street, the next morning. The bank's own
 * copy of the trust account has a fourth withdrawal: $1,500 in cash at ten
 * past three on Tuesday the 22nd, which emptied the account and closed it the
 * next morning. With Sterling in the frame as the man who tidied up, Miller
 * turns to the other name: Victor Rakov.
 *
 * Short and plain. The scenes stop where the evidence stops.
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

/** Next morning: the overnight file has come off the printer and is on the desk. */
export const CHAPTER2_MORNING_INTRO: DialogueGraph = {
  id: 'chapter2.morning.intro',
  start: 'printer',
  nodes: {
    printer: {
      id: 'printer',
      speaker: 'Moretti',
      line: "Morning, Detective. Everything with Rakov's name on it came off the printer at six.",
      next: 'new',
    },
    new: {
      id: 'new',
      speaker: 'Miller',
      line: "What's new?",
      next: 'file',
    },
    file: {
      id: 'file',
      speaker: 'Moretti',
      line: 'His 1993 charge sheet. And the complaint Crystal made against him, with a statement she signed.',
      next: 'desk',
    },
    desk: {
      id: 'desk',
      speaker: 'Moretti',
      line: "It's on your desk. The complaint's one page.",
      next: 'look',
    },
    look: {
      id: 'look',
      speaker: 'Miller',
      line: "Let's see what she said.",
    },
  },
}

/** Morning, before the complaint is read. */
export const CHAPTER2_MORETTI_MORNING_WAIT: DialogueGraph = {
  id: 'chapter2.moretti.morningWait',
  start: 'desk',
  nodes: {
    desk: {
      id: 'desk',
      speaker: 'Moretti',
      line: "The complaint's on your desk, Detective. One page. Start there.",
    },
  },
}

/** The complaint ties Rakov to Mahoney's Bar, and the diary ties Crystal to it too. */
export const CHAPTER2_MORETTI_LEAD: DialogueGraph = {
  id: 'chapter2.moretti.lead',
  start: 'bar',
  nodes: {
    bar: {
      id: 'bar',
      speaker: 'Moretti',
      line: "Mahoney's Bar, Fitzroy Street. That's where Rakov grabbed her.",
      next: 'lighter',
    },
    lighter: {
      id: 'lighter',
      speaker: 'Miller',
      line: "Her lighter came from there. And her diary had her meeting an M at Mahoney's, three o'clock Tuesday.",
      next: 'v',
    },
    v: {
      id: 'v',
      speaker: 'Moretti',
      line: "Rakov's a V.",
      next: 'who',
    },
    who: {
      id: 'who',
      speaker: 'Miller',
      line: "So who's M?",
      next: 'barman',
    },
    barman: {
      id: 'barman',
      speaker: 'Moretti',
      line: 'The barman pulled Rakov off her. He might remember who she was meeting.',
      next: 'coat',
    },
    coat: {
      id: 'coat',
      speaker: 'Miller',
      line: "Then get your coat. We're going to Mahoney's Bar.",
    },
  },
}

export const CHAPTER2_MORETTI_MORNING_WRAP: DialogueGraph = {
  id: 'chapter2.moretti.morningWrap',
  start: 'coat',
  nodes: {
    coat: {
      id: 'coat',
      speaker: 'Moretti',
      line: "I'll get my coat. We'll be at Mahoney's before the lunch crowd.",
    },
  },
}

/** Mahoney's Bar, before the lunch crowd. The barman is the only one in. */
export const CHAPTER2_BAR_INTRO: DialogueGraph = {
  id: 'chapter2.bar.intro',
  start: 'door',
  nodes: {
    door: {
      id: 'door',
      speaker: 'Moretti',
      line: "Mahoney's Bar. We're ahead of the lunch crowd.",
      next: 'quiet',
    },
    quiet: {
      id: 'quiet',
      speaker: 'Miller',
      line: 'Good. Quiet is what I want.',
      next: 'him',
    },
    him: {
      id: 'him',
      speaker: 'Moretti',
      line: "There's the barman. Wiping glasses behind the counter.",
      next: 'ask',
    },
    ask: {
      id: 'ask',
      speaker: 'Miller',
      line: 'Then ask him about Crystal.',
    },
  },
}

/** In the bar, before the barman has been questioned. */
export const CHAPTER2_BAR_MORETTI_WAIT: DialogueGraph = {
  id: 'chapter2.bar.moretti.wait',
  start: 'wait',
  nodes: {
    wait: {
      id: 'wait',
      speaker: 'Moretti',
      line: "Barman's all yours, Detective. I'll wait by the door.",
    },
  },
}

/** In the bar, after the barman gives them Mark's name and the lodge. */
export const CHAPTER2_BAR_MORETTI_WRAP: DialogueGraph = {
  id: 'chapter2.bar.moretti.wrap',
  start: 'car',
  nodes: {
    car: {
      id: 'car',
      speaker: 'Moretti',
      line: "Paradise Lodge. I'll bring the car round.",
    },
  },
}

/** The barman on Crystal, Rakov and the man she called M. */
export const CHAPTER2_BAR_BARMAN_TALK: DialogueGraph = {
  id: 'chapter2.bar.barman.talk',
  start: 'open',
  nodes: {
    open: {
      id: 'open',
      speaker: 'Barman',
      line: "Kitchen's not on yet. If it's a feed you're after, come back at twelve.",
      next: 'police',
    },
    police: {
      id: 'police',
      speaker: 'Moretti',
      line: "Police. We're asking about a woman called Crystal.",
      next: 'tuesdays',
    },
    tuesdays: {
      id: 'tuesdays',
      speaker: 'Barman',
      line: "Crystal. Tuesdays, three o'clock. The booth by the window.",
      next: 'met',
    },
    met: {
      id: 'met',
      speaker: 'Miller',
      line: 'She met someone here.',
      next: 'm',
    },
    m: {
      id: 'm',
      speaker: 'Barman',
      line: 'A man. She called him M. Big bloke, black shirt, beard. He never gave a surname.',
      next: 'regular',
    },
    regular: {
      id: 'regular',
      speaker: 'Moretti',
      line: 'Did he come in often?',
      next: 'cash',
    },
    cash: {
      id: 'cash',
      speaker: 'Barman',
      line: 'Every Tuesday. Sat where he could see the door. Paid cash.',
      next: 'rakov',
    },
    rakov: {
      id: 'rakov',
      speaker: 'Miller',
      line: 'What about Victor Rakov?',
      next: 'august',
    },
    august: {
      id: 'august',
      speaker: 'Barman',
      line: "Rakov? He came in drunk one night in August. Had her by the arm, said she owed him. I pulled him off her.",
      next: 'withdrew',
    },
    withdrew: {
      id: 'withdrew',
      speaker: 'Moretti',
      line: 'She withdrew the complaint the next day.',
      next: 'scared',
    },
    scared: {
      id: 'scared',
      speaker: 'Barman',
      line: 'She was scared. Not of Rakov. She kept looking at the door.',
      next: 'alone',
    },
    alone: {
      id: 'alone',
      speaker: 'Miller',
      line: 'For M.',
      next: 'tab',
    },
    tab: {
      id: 'tab',
      speaker: 'Barman',
      line: "One Tuesday M came in alone. Asked where she was. I told him I hadn't seen her. He left his tab open and never came back.",
      next: 'name',
    },
    name: {
      id: 'name',
      speaker: 'Moretti',
      line: 'Did you get a name?',
      next: 'mark',
    },
    mark: {
      id: 'mark',
      speaker: 'Barman',
      line: "Mark. That's the name on the tab. He told me he was staying up the road at the Paradise Lodge.",
      next: 'lodge',
    },
    lodge: {
      id: 'lodge',
      speaker: 'Moretti',
      line: 'The Paradise Lodge. Same house as Crystal.',
      next: 'done',
    },
    done: {
      id: 'done',
      speaker: 'Miller',
      line: "Let's go. We're done here.",
    },
  },
}

export const CHAPTER2_BAR_BARMAN_WRAP: DialogueGraph = {
  id: 'chapter2.bar.barman.wrap',
  start: 'polish',
  nodes: {
    polish: {
      id: 'polish',
      speaker: 'Barman',
      line: "That's all I know. Now, unless you're buying lunch, I've glasses to polish.",
    },
  },
}

/** The Paradise Lodge, the same afternoon. Mark is by the stairs with a bag. */
export const CHAPTER2_LODGE_INTRO: DialogueGraph = {
  id: 'chapter2.lodge.intro',
  start: 'door',
  nodes: {
    door: {
      id: 'door',
      speaker: 'Moretti',
      line: 'The Paradise Lodge. Back where it all started.',
      next: 'man',
    },
    man: {
      id: 'man',
      speaker: 'Miller',
      line: "And there's our man. Big bloke, black shirt, packed bag.",
      next: 'mark',
    },
    mark: {
      id: 'mark',
      speaker: 'Moretti',
      line: 'Mark?',
      next: 'ask',
    },
    ask: {
      id: 'ask',
      speaker: 'Miller',
      line: "Let's ask Rosie first. Then we'll have a word with him.",
    },
  },
}

/** Rosie at reception on Mark, Crystal and the man from the side stairs. */
export const CHAPTER2_LODGE_ROSIE_TALK: DialogueGraph = {
  id: 'chapter2.lodge.rosie.talk',
  start: 'open',
  nodes: {
    open: {
      id: 'open',
      speaker: 'Rosie',
      line: "Back again, Detective? And you've brought the constable this time.",
      next: 'mark',
    },
    mark: {
      id: 'mark',
      speaker: 'Miller',
      line: "We're looking for a guest. Mark.",
      next: 'room',
    },
    room: {
      id: 'room',
      speaker: 'Rosie',
      line: 'Room 4. Three weeks now, paid cash every Friday.',
      next: 'close',
    },
    close: {
      id: 'close',
      speaker: 'Moretti',
      line: 'Was he close to Crystal?',
      next: 'parlour',
    },
    parlour: {
      id: 'parlour',
      speaker: 'Rosie',
      line: "Close enough. He'd walk her to the parlour after dinner. She'd been brighter since he came.",
      next: 'leaving',
    },
    leaving: {
      id: 'leaving',
      speaker: 'Miller',
      line: "He's packing his bag.",
      next: 'leaving2',
    },
    leaving2: {
      id: 'leaving2',
      speaker: 'Rosie',
      line: "I noticed. He paid up this morning and said he'd be gone by two. I don't like it either.",
      next: 'older',
    },
    older: {
      id: 'older',
      speaker: 'Moretti',
      line: 'Did anyone else ask after Crystal?',
      next: 'sterling',
    },
    sterling: {
      id: 'sterling',
      speaker: 'Rosie',
      line: 'An older gentleman. Blue shirt, good watch. Mr Sterling. Said he was her solicitor.',
      next: 'when',
    },
    when: {
      id: 'when',
      speaker: 'Miller',
      line: 'When was this?',
      next: 'tuesday',
    },
    tuesday: {
      id: 'tuesday',
      speaker: 'Rosie',
      line: 'Tuesday afternoon. I told him she was out. Next I knew, he was coming down the side stairs.',
      next: 'rent',
    },
    rent: {
      id: 'rent',
      speaker: 'Rosie',
      line: 'And her rent comes from his account. Sterling and Company, every month, regular as clockwork.',
      next: 'done',
    },
    done: {
      id: 'done',
      speaker: 'Miller',
      line: "Let's have a word with Mark.",
    },
  },
}

export const CHAPTER2_LODGE_ROSIE_WRAP: DialogueGraph = {
  id: 'chapter2.lodge.rosie.wrap',
  start: 'keep',
  nodes: {
    keep: {
      id: 'keep',
      speaker: 'Rosie',
      line: "I'll be here, Detective. Try not to scare the rest of my guests.",
    },
  },
}

/** Mark by the stairs: he is M, and he puts Sterling on the side stairs. */
export const CHAPTER2_LODGE_MARK_TALK: DialogueGraph = {
  id: 'chapter2.lodge.mark.talk',
  start: 'open',
  nodes: {
    open: {
      id: 'open',
      speaker: 'Mark',
      line: 'Help you?',
      next: 'police',
    },
    police: {
      id: 'police',
      speaker: 'Moretti',
      line: "Police. You're Mark.",
      next: 'name',
    },
    name: {
      id: 'name',
      speaker: 'Mark',
      line: "Mark, yeah. What's this about?",
      next: 'crystal',
    },
    crystal: {
      id: 'crystal',
      speaker: 'Miller',
      line: 'You knew Crystal.',
      next: 'leaving',
    },
    leaving: {
      id: 'leaving',
      speaker: 'Mark',
      line: 'We were leaving together. She had a ticket for the sixth.',
      next: 'bar',
    },
    bar: {
      id: 'bar',
      speaker: 'Moretti',
      line: "You met her at Mahoney's. The barman knows you as M.",
      next: 'tuesday',
    },
    tuesday: {
      id: 'tuesday',
      speaker: 'Mark',
      line: "Three o'clock, Tuesdays. Last Tuesday she never showed. I waited till four.",
      next: 'back',
    },
    back: {
      id: 'back',
      speaker: 'Mark',
      line: "Then I came back here. That's when I saw him.",
      next: 'saw',
    },
    saw: {
      id: 'saw',
      speaker: 'Miller',
      line: 'Saw who?',
      next: 'sterling',
    },
    sterling: {
      id: 'sterling',
      speaker: 'Mark',
      line: 'An older bloke, blue shirt, coming down the side stairs from the verandah. Sterling. Her solicitor.',
      next: 'money',
    },
    money: {
      id: 'money',
      speaker: 'Mark',
      line: 'He handles her money. She found something in the accounts. She was going to fly out on the sixth and not come back.',
      next: 'scared',
    },
    scared: {
      id: 'scared',
      speaker: 'Moretti',
      line: 'Did she tell you she was scared of him?',
      next: 'scared2',
    },
    scared2: {
      id: 'scared2',
      speaker: 'Mark',
      line: "She said if Sterling found out she was leaving, he'd make her pay. I thought she meant the fare.",
      next: 'rakov',
    },
    rakov: {
      id: 'rakov',
      speaker: 'Miller',
      line: 'What about Victor Rakov?',
      next: 'rakov2',
    },
    rakov2: {
      id: 'rakov2',
      speaker: 'Mark',
      line: "Rakov? He's a nuisance. He'd hang round Mahoney's asking for money. She laughed at him.",
      next: 'bag',
    },
    bag: {
      id: 'bag',
      speaker: 'Moretti',
      line: 'So why the packed bag?',
      next: 'bag2',
    },
    bag2: {
      id: 'bag2',
      speaker: 'Mark',
      line: "Because she's dead and I'm not sticking round to be next.",
      next: 'stay',
    },
    stay: {
      id: 'stay',
      speaker: 'Miller',
      line: "Don't leave town, Mark.",
      next: 'done',
    },
    done: {
      id: 'done',
      speaker: 'Mark',
      line: "I'm not going anywhere. Not now.",
    },
  },
}

export const CHAPTER2_LODGE_MARK_WRAP: DialogueGraph = {
  id: 'chapter2.lodge.mark.wrap',
  start: 'stay',
  nodes: {
    stay: {
      id: 'stay',
      speaker: 'Mark',
      line: "That's all I know. I want to be out before dark.",
    },
  },
}

/** In the lodge, before Mark has been questioned. */
export const CHAPTER2_LODGE_MORETTI_WAIT: DialogueGraph = {
  id: 'chapter2.lodge.moretti.wait',
  start: 'wait',
  nodes: {
    wait: {
      id: 'wait',
      speaker: 'Moretti',
      line: "Rosie will know which room is his. I'll keep the door, Detective.",
    },
  },
}

/** After Mark names Sterling. The scene stops on the new name. */
export const CHAPTER2_LODGE_MORETTI_WRAP: DialogueGraph = {
  id: 'chapter2.lodge.moretti.wrap',
  start: 'sterling',
  nodes: {
    sterling: {
      id: 'sterling',
      speaker: 'Moretti',
      line: 'Sterling. A solicitor with his hand on her rent, and on the side stairs the day she went missing.',
      next: 'get',
    },
    get: {
      id: 'get',
      speaker: 'Miller',
      line: "Find out where he works. We're going to see Mr Sterling.",
    },
  },
}

/** Sterling & Co., Acland Street. The firm's front office, late afternoon. */
export const CHAPTER2_OFFICE_INTRO: DialogueGraph = {
  id: 'chapter2.office.intro',
  start: 'door',
  nodes: {
    door: {
      id: 'door',
      speaker: 'Moretti',
      line: "Sterling and Company. Acland Street. The light's on in the front office.",
      next: 'desk',
    },
    desk: {
      id: 'desk',
      speaker: 'Miller',
      line: 'A solicitor with his hand on her rent, and on the side stairs on Tuesday.',
      next: 'sterling',
    },
    sterling: {
      id: 'sterling',
      speaker: 'Moretti',
      line: "Blue shirt, gold watch. That's him behind the desk.",
      next: 'ask',
    },
    ask: {
      id: 'ask',
      speaker: 'Miller',
      line: "Let's see what he has to say about Tuesday.",
    },
  },
}

/** Mr Sterling at his desk: smooth, then cornered. */
export const CHAPTER2_OFFICE_STERLING_TALK: DialogueGraph = {
  id: 'chapter2.office.sterling.talk',
  start: 'open',
  nodes: {
    open: {
      id: 'open',
      speaker: 'Sterling',
      line: 'Gentlemen. We close at five, but I can spare a moment. Mr...?',
      next: 'police',
    },
    police: {
      id: 'police',
      speaker: 'Moretti',
      line: "Police. Detective Miller and Constable Moretti. We're here about Crystal.",
      next: 'client',
    },
    client: {
      id: 'client',
      speaker: 'Sterling',
      line: 'Ah. Crystal. A client of this firm. A most unhappy business.',
      next: 'rent',
    },
    rent: {
      id: 'rent',
      speaker: 'Miller',
      line: 'You paid her rent at the Paradise Lodge.',
      next: 'rent2',
    },
    rent2: {
      id: 'rent2',
      speaker: 'Sterling',
      line: "From her late mother's trust. I handle the family's affairs. Every penny is accounted for.",
      next: 'tuesday',
    },
    tuesday: {
      id: 'tuesday',
      speaker: 'Moretti',
      line: 'Where were you last Tuesday afternoon, Mr Sterling?',
      next: 'alibi',
    },
    alibi: {
      id: 'alibi',
      speaker: 'Sterling',
      line: "Here, at this desk. I don't leave the office before six.",
      next: 'stairs',
    },
    stairs: {
      id: 'stairs',
      speaker: 'Miller',
      line: 'Two witnesses put you on the side stairs at the Lodge. Room 1A.',
      next: 'stumble',
    },
    stumble: {
      id: 'stumble',
      speaker: 'Sterling',
      line: "That is... I called on her, yes. Her door was open. Her bag lay packed on the bed. She wasn't there.",
      next: 'why',
    },
    why: {
      id: 'why',
      speaker: 'Moretti',
      line: 'So why go in?',
      next: 'drawings',
    },
    drawings: {
      id: 'drawings',
      speaker: 'Sterling',
      line: 'The accounts. She had found entries in the trust she did not understand. Small transfers. She threatened to take it further.',
      next: 'money',
    },
    money: {
      id: 'money',
      speaker: 'Miller',
      line: 'She found your hand in the till.',
      next: 'careful',
    },
    careful: {
      id: 'careful',
      speaker: 'Sterling',
      line: 'Careful, Detective. She was alive when I left her. I went down the side stairs to the verandah. That was the last I saw of her.',
      next: 'repaid',
    },
    repaid: {
      id: 'repaid',
      speaker: 'Moretti',
      line: 'And the money you took?',
      next: 'repaid2',
    },
    repaid2: {
      id: 'repaid2',
      speaker: 'Sterling',
      line: 'A clerical matter. I have made good what was owed. I want that noted.',
      next: 'book',
    },
    book: {
      id: 'book',
      speaker: 'Miller',
      line: 'Your trust ledger, Mr Sterling. And your desk diary.',
      next: 'stop',
    },
    stop: {
      id: 'stop',
      speaker: 'Sterling',
      line: 'You have no right to those.',
      next: 'done',
    },
    done: {
      id: 'done',
      speaker: 'Miller',
      line: "Stay in town, Mr Sterling. We'll want the books.",
    },
  },
}

export const CHAPTER2_OFFICE_STERLING_WRAP: DialogueGraph = {
  id: 'chapter2.office.sterling.wrap',
  start: 'away',
  nodes: {
    away: {
      id: 'away',
      speaker: 'Sterling',
      line: 'If you have more questions, put them in writing. I have clients waiting.',
    },
  },
}

/** In the office, before Sterling has been questioned. */
export const CHAPTER2_OFFICE_MORETTI_WAIT: DialogueGraph = {
  id: 'chapter2.office.moretti.wait',
  start: 'wait',
  nodes: {
    wait: {
      id: 'wait',
      speaker: 'Moretti',
      line: "Go on, Detective. I'll keep the door. He's not going anywhere.",
    },
  },
}

/** After Sterling slips: the ledger, the diary and the bank on Fitzroy Street. */
export const CHAPTER2_OFFICE_MORETTI_WRAP: DialogueGraph = {
  id: 'chapter2.office.moretti.wrap',
  start: 'pictures',
  nodes: {
    pictures: {
      id: 'pictures',
      speaker: 'Moretti',
      line: 'He put himself in her room on Tuesday, with her money in his trust.',
      next: 'bank',
    },
    bank: {
      id: 'bank',
      speaker: 'Miller',
      line: "Then he's our man. Take the ledger and the diary. The bank on Fitzroy Street opens at nine.",
    },
  },
}

/** The National Bank, Fitzroy Street. The morning after the office. */
export const CHAPTER2_BANK_INTRO: DialogueGraph = {
  id: 'chapter2.bank.intro',
  start: 'door',
  nodes: {
    door: {
      id: 'door',
      speaker: 'Moretti',
      line: "The National Bank, Fitzroy Street. They're just opening up.",
      next: 'counter',
    },
    counter: {
      id: 'counter',
      speaker: 'Miller',
      line: "Crystal's trust is held here. The bank keeps its own record of every withdrawal.",
      next: 'barrow',
    },
    barrow: {
      id: 'barrow',
      speaker: 'Moretti',
      line: "Grey suit, behind the counter. That'll be the branch manager.",
      next: 'ask',
    },
    ask: {
      id: 'ask',
      speaker: 'Miller',
      line: "Let's have a word with him.",
    },
  },
}

/** Mr Barrow at the counter: the trust account, the fourth withdrawal, the lie. */
export const CHAPTER2_BANK_BARROW_TALK: DialogueGraph = {
  id: 'chapter2.bank.barrow.talk',
  start: 'open',
  nodes: {
    open: {
      id: 'open',
      speaker: 'Barrow',
      line: 'Good morning. Mr Barrow, branch manager. What can I do for you?',
      next: 'police',
    },
    police: {
      id: 'police',
      speaker: 'Moretti',
      line: "Police. Detective Miller and Constable Moretti. We're here about a trust account.",
      next: 'account',
    },
    account: {
      id: 'account',
      speaker: 'Miller',
      line: 'Crystal. Her late mother\'s trust. The trustee is Edward Sterling, of Sterling and Company.',
      next: 'know',
    },
    know: {
      id: 'know',
      speaker: 'Barrow',
      line: 'Yes. We heard the news. A shocking thing. The account is one of ours.',
      next: 'book',
    },
    book: {
      id: 'book',
      speaker: 'Miller',
      line: "We have Mr Sterling's trust ledger. The February statements are missing from his file.",
      next: 'own',
    },
    own: {
      id: 'own',
      speaker: 'Barrow',
      line: 'Missing? The bank keeps its own record. Every withdrawal is on a numbered slip.',
      next: 'three',
    },
    three: {
      id: 'three',
      speaker: 'Barrow',
      line: 'Three in February. Fifteen hundred dollars each. The third, the tenth and the seventeenth. Cash, over the counter, signed by Mr Sterling.',
      next: 'more',
    },
    more: {
      id: 'more',
      speaker: 'Miller',
      line: 'Is that the last of them?',
      next: 'four',
    },
    four: {
      id: 'four',
      speaker: 'Barrow',
      line: 'No. Here is one more. Tuesday the twenty-second. Fifteen hundred dollars, in cash.',
      next: 'time',
    },
    time: {
      id: 'time',
      speaker: 'Moretti',
      line: 'What time?',
      next: 'time2',
    },
    time2: {
      id: 'time2',
      speaker: 'Barrow',
      line: 'The slip is timed 3.10 p.m. Mr Sterling came in for it himself.',
      next: 'alibi',
    },
    alibi: {
      id: 'alibi',
      speaker: 'Miller',
      line: 'At ten past three he was at your counter. He told us he was at his desk all afternoon.',
      next: 'alibi2',
    },
    alibi2: {
      id: 'alibi2',
      speaker: 'Barrow',
      line: 'Then he told you wrong. I remember it. He counted the notes right there and left in a hurry.',
      next: 'emptied',
    },
    emptied: {
      id: 'emptied',
      speaker: 'Miller',
      line: 'Did he put it back?',
      next: 'emptied2',
    },
    emptied2: {
      id: 'emptied2',
      speaker: 'Barrow',
      line: 'Not a penny. That withdrawal left a nil balance. The account was closed the next morning. Cash, the balance in full.',
      next: 'ledger',
    },
    ledger: {
      id: 'ledger',
      speaker: 'Miller',
      line: 'And his own ledger stops at the seventeenth.',
      next: 'short',
    },
    short: {
      id: 'short',
      speaker: 'Barrow',
      line: 'Then his ledger is one entry short. Ours has the twenty-second.',
      next: 'copies',
    },
    copies: {
      id: 'copies',
      speaker: 'Miller',
      line: "We'll need copies of the slips and the account record, Mr Barrow.",
      next: 'done',
    },
    done: {
      id: 'done',
      speaker: 'Barrow',
      line: "I'll have them ready for you. Ten minutes, with my name on them.",
    },
  },
}

export const CHAPTER2_BANK_BARROW_WRAP: DialogueGraph = {
  id: 'chapter2.bank.barrow.wrap',
  start: 'copies',
  nodes: {
    copies: {
      id: 'copies',
      speaker: 'Barrow',
      line: "The copies are nearly done. I'll put my name to them.",
    },
  },
}

/** In the bank, before Mr Barrow has been questioned. */
export const CHAPTER2_BANK_MORETTI_WAIT: DialogueGraph = {
  id: 'chapter2.bank.moretti.wait',
  start: 'wait',
  nodes: {
    wait: {
      id: 'wait',
      speaker: 'Moretti',
      line: "Go on, Detective. I'll keep the door.",
    },
  },
}

/** After the bank: Sterling tidied up, and the other name comes back. */
export const CHAPTER2_BANK_MORETTI_WRAP: DialogueGraph = {
  id: 'chapter2.bank.moretti.wrap',
  start: 'slip',
  nodes: {
    slip: {
      id: 'slip',
      speaker: 'Moretti',
      line: 'Four withdrawals at fifteen hundred. Six thousand dollars. The last one at ten past three on Tuesday, and the account closed the morning after.',
      next: 'tidy',
    },
    tidy: {
      id: 'tidy',
      speaker: 'Miller',
      line: 'He emptied her trust and tidied her room. But Sterling never swung the hammer.',
      next: 'rakov',
    },
    rakov: {
      id: 'rakov',
      speaker: 'Miller',
      line: 'Victor Rakov. He kept asking Crystal for money. Find out where he lives.',
    },
  },
}
