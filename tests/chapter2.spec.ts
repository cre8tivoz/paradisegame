import { expect, test, type Page } from '@playwright/test'

interface Chapter2State {
  active: boolean
  phase: 'opening' | 'morning' | 'bar' | 'lodge' | 'office'
  transitioning: boolean
  stage: 0 | 1 | 2
  introDone: boolean
  openingDone: boolean
  morningIntroDone: boolean
  recordOpen: boolean
  complaintOpen: boolean
  complaintRead: boolean
  leadDone: boolean
  barIntroDone: boolean
  barmanTalked: boolean
  lodgeIntroDone: boolean
  rosieTalked: boolean
  markTalked: boolean
  officeIntroDone: boolean
  sterlingTalked: boolean
  selectedId: string | null
  interactionState: string
  officeKnown: boolean
  caseMade: boolean
  place: 'street' | 'station' | 'office'
  indoors: 'bar' | 'lodge' | null
  mapOpen: boolean
  dialogue: { active: boolean; graphId: string | null; nodeId: string | null }
}

interface Diagnostics {
  frame: number
  complete: boolean
  completedSceneId: string | null
  chapter: 'scene1' | 'chapter2' | 'chapter3'
  chapter2: Chapter2State | null
  evidence: string[]
  audioUnlocked: boolean
}

type WindowWithExtras = Window & {
  __GAME__?: any
  __THREE_GAME_DIAGNOSTICS__?: any
  __THREE_GAME_TEST_HOOKS__?: any
  __testElapsed?: number
}

const SAVE_KEY = 'paradise-lodge.save'

const MORETTI_LOOK = 'Constable Moretti, at the next desk.'
const TERMINAL_LOOK = [
  'A police terminal, green text on a black screen.',
  'The terminal is pulling V. Rakov’s record.',
  'V. Rakov’s record is on the screen. A 1993 charge sheet and a photograph.',
] as const

const LOOK_PROPS = {
  'ps.files': 'Filing cabinets along the wall, drawers shut.',
  'ps.board': 'A noticeboard, mostly memos.',
  'ps.window': 'A sash window. The blinds are shut against the night.',
  'ps.printer': 'A dot matrix printer, idle.',
  'ps.clock': 'A station clock. Nearly ten.',
} as const

const TERMINAL_MORNING_LOOK = 'The terminal is quiet. The Rakov file has gone to print.'
const COMPLAINT_LOOK = "A printout on the desk. Crystal's 1993 complaint."
const COMPLAINT_LOOK_READ = "Crystal's 1993 complaint, open on the desk."

const MORNING_LOOK_PROPS = {
  'ps.files': 'Filing cabinets along the wall, drawers shut.',
  'ps.board': 'A noticeboard, mostly memos.',
  'ps.window': 'A sash window. Grey morning over Fitzroy Street.',
  'ps.printer': 'A dot matrix printer, warm from the overnight run.',
  'ps.clock': 'A station clock. Ten past seven.',
} as const

const MORNING_INTRO_LINES = [
  {
    node: 'printer',
    speaker: 'Moretti',
    line: "Morning, Detective. Everything with Rakov's name on it came off the printer at six.",
  },
  { node: 'new', speaker: 'Miller', line: "What's new?" },
  {
    node: 'file',
    speaker: 'Moretti',
    line: 'His 1993 charge sheet. And the complaint Crystal made against him, with a statement she signed.',
  },
  { node: 'desk', speaker: 'Moretti', line: "It's on your desk. The complaint's one page." },
  { node: 'look', speaker: 'Miller', line: "Let's see what she said." },
] as const

const MORNING_WAIT_LINE = {
  node: 'desk',
  speaker: 'Moretti',
  line: "The complaint's on your desk, Detective. One page. Start there.",
} as const

const MORNING_LEAD_LINES = [
  {
    node: 'bar',
    speaker: 'Moretti',
    line: "Mahoney's Bar, Fitzroy Street. That's where Rakov grabbed her.",
  },
  {
    node: 'lighter',
    speaker: 'Miller',
    line: "Her lighter came from there. And her diary had her meeting an M at Mahoney's, three o'clock Tuesday.",
  },
  { node: 'v', speaker: 'Moretti', line: "Rakov's a V." },
  { node: 'who', speaker: 'Miller', line: "So who's M?" },
  {
    node: 'barman',
    speaker: 'Moretti',
    line: 'The barman pulled Rakov off her. He might remember who she was meeting.',
  },
  { node: 'coat', speaker: 'Miller', line: "Then get your coat. We're going to Mahoney's Bar." },
] as const

const MORNING_WRAP_LINE = {
  node: 'coat',
  speaker: 'Moretti',
  line: "I'll get my coat. We'll be at Mahoney's before the lunch crowd.",
} as const

const COMPLAINT_STATEMENT =
  "“He'd been drinking at the bar. He said I owed him. He took my arm and twisted it behind my back. The barman pulled him off me. I don't want to take it further.”"

const BAR_MORETTI_LOOK = 'Constable Moretti, by the door.'
const BARMAN_LOOK = 'The barman, wiping a glass.'
const BARMAN_LOOK_TALKED = 'The barman, back at his glasses.'
const BAR_BOOTH_LOOK_BEFORE = 'A red vinyl booth by the window.'

const BAR_LOOK_PROPS = {
  'mb.counter': 'Beer taps and a worn timber counter. One tap drips into the tray.',
  'mb.shelves': 'Bottles along the back bar, most of them half full.',
  'mb.window': 'The front window. Fitzroy Street is quiet before lunch.',
  'mb.booth': "Crystal's booth. From it she could watch the door.",
  'mb.jukebox': 'A Wurlitzer jukebox, lit up and humming to itself.',
  'mb.till': "Mark's open tab. 'M. — Tuesdays.' He never came back to settle it.",
  'mb.photos': "Framed photos of Mahoney's football teams, 1974 to 1989.",
  'mb.dartboard': 'A dartboard on the side wall. The chalk score is half rubbed out.',
} as const

const BAR_INTRO_LINES = [
  {
    node: 'door',
    speaker: 'Moretti',
    line: "Mahoney's Bar. We're ahead of the lunch crowd.",
  },
  { node: 'quiet', speaker: 'Miller', line: 'Good. Quiet is what I want.' },
  {
    node: 'him',
    speaker: 'Moretti',
    line: "There's the barman. Wiping glasses behind the counter.",
  },
  { node: 'ask', speaker: 'Miller', line: 'Then ask him about Crystal.' },
] as const

const BAR_MORETTI_WAIT_LINE = {
  node: 'wait',
  speaker: 'Moretti',
  line: "Barman's all yours, Detective. I'll wait by the door.",
} as const

const BAR_MORETTI_WRAP_LINE = {
  node: 'car',
  speaker: 'Moretti',
  line: "Paradise Lodge. I'll bring the car round.",
} as const

const BARMAN_TALK_LINES = [
  {
    node: 'open',
    speaker: 'Barman',
    line: "Kitchen's not on yet. If it's a feed you're after, come back at twelve.",
  },
  {
    node: 'police',
    speaker: 'Moretti',
    line: "Police. We're asking about a woman called Crystal.",
  },
  {
    node: 'tuesdays',
    speaker: 'Barman',
    line: "Crystal. Tuesdays, three o'clock. The booth by the window.",
  },
  { node: 'met', speaker: 'Miller', line: 'She met someone here.' },
  {
    node: 'm',
    speaker: 'Barman',
    line: 'A man. She called him M. Big bloke, black shirt, beard. He never gave a surname.',
  },
  { node: 'regular', speaker: 'Moretti', line: 'Did he come in often?' },
  {
    node: 'cash',
    speaker: 'Barman',
    line: 'Every Tuesday. Sat where he could see the door. Paid cash.',
  },
  { node: 'rakov', speaker: 'Miller', line: 'What about Victor Rakov?' },
  {
    node: 'august',
    speaker: 'Barman',
    line: "Rakov? He came in drunk one night in August. Had her by the arm, said she owed him. I pulled him off her.",
  },
  {
    node: 'withdrew',
    speaker: 'Moretti',
    line: 'She withdrew the complaint the next day.',
  },
  {
    node: 'scared',
    speaker: 'Barman',
    line: 'She was scared. Not of Rakov. She kept looking at the door.',
  },
  { node: 'alone', speaker: 'Miller', line: 'For M.' },
  {
    node: 'tab',
    speaker: 'Barman',
    line: "One Tuesday M came in alone. Asked where she was. I told him I hadn't seen her. He left his tab open and never came back.",
  },
  { node: 'name', speaker: 'Moretti', line: 'Did you get a name?' },
  {
    node: 'mark',
    speaker: 'Barman',
    line: "Mark. That's the name on the tab. He told me he was staying up the road at the Paradise Lodge.",
  },
  {
    node: 'lodge',
    speaker: 'Moretti',
    line: 'The Paradise Lodge. Same house as Crystal.',
  },
  { node: 'done', speaker: 'Miller', line: "Let's go. We're done here." },
] as const

const BARMAN_WRAP_LINE = {
  node: 'polish',
  speaker: 'Barman',
  line: "That's all I know. Now, unless you're buying lunch, I've glasses to polish.",
} as const

const LODGE_MORETTI_LOOK = 'Constable Moretti, by the door.'
const LODGE_ROSIE_LOOK = 'Rosie, behind the reception desk.'
const LODGE_ROSIE_LOOK_TALKED = 'Rosie, watching the stairs.'
const LODGE_MARK_LOOK = 'Mark, by the stairs with a packed bag.'
const LODGE_MARK_LOOK_TALKED = 'Mark, waiting by his bag.'
const LODGE_REGISTER_LOOK = "The guest register. Room 4 is signed 'M.' in a hard hand."
const LODGE_REGISTER_LOOK_TALKED =
  "The guest register. Room 4: 'M.', paid by the week in cash. Room 1A: Crystal, four years."
const LODGE_LEDGER_LOOK = "Rosie's rent book. Every room has a line and a date."
const LODGE_LEDGER_LOOK_TALKED = "Crystal's rent came from a solicitor's account: Sterling & Co."
const LODGE_KEYS_LOOK = "Pigeonholes for nine rooms. Room 1A's key is gone; Room 4's is still on its hook."
const LODGE_WINDOW_LOOK = 'Lace curtains over the front window. Fitzroy Street on a quiet afternoon.'
const LODGE_STAIRS_LOOK = 'The main stairs. Room 1A is up on the first floor.'
const LODGE_STAIRS_LOOK_TALKED = 'The main stairs. Room 1A is sealed off with police tape.'
const LODGE_PARLOUR_LOOK = 'The parlour door. Crystal wrote in her notebook at the table inside.'
const LODGE_CLOCK_LOOK = 'The hall clock. Ten to two.'
const LODGE_CASE_LOOK = "Mark's suitcase, packed."
const LODGE_CASE_LOOK_TALKED = "Mark's suitcase, still packed. He's staying put for now."

const LODGE_LOOK_PROPS_AFTER = {
  'pl.register': LODGE_REGISTER_LOOK_TALKED,
  'pl.ledger': LODGE_LEDGER_LOOK_TALKED,
  'pl.keys': LODGE_KEYS_LOOK,
  'pl.window': LODGE_WINDOW_LOOK,
  'pl.stairs': LODGE_STAIRS_LOOK_TALKED,
  'pl.parlour': LODGE_PARLOUR_LOOK,
  'pl.clock': LODGE_CLOCK_LOOK,
  'pl.case': LODGE_CASE_LOOK_TALKED,
} as const

const LODGE_INTRO_LINES = [
  { node: 'door', speaker: 'Moretti', line: 'The Paradise Lodge. Back where it all started.' },
  {
    node: 'man',
    speaker: 'Miller',
    line: "And there's our man. Big bloke, black shirt, packed bag.",
  },
  { node: 'mark', speaker: 'Moretti', line: 'Mark?' },
  { node: 'ask', speaker: 'Miller', line: "Let's ask Rosie first. Then we'll have a word with him." },
] as const

const LODGE_ROSIE_TALK_LINES = [
  {
    node: 'open',
    speaker: 'Rosie',
    line: "Back again, Detective? And you've brought the constable this time.",
  },
  { node: 'mark', speaker: 'Miller', line: "We're looking for a guest. Mark." },
  { node: 'room', speaker: 'Rosie', line: 'Room 4. Three weeks now, paid cash every Friday.' },
  { node: 'close', speaker: 'Moretti', line: 'Was he close to Crystal?' },
  {
    node: 'parlour',
    speaker: 'Rosie',
    line: "Close enough. He'd walk her to the parlour after dinner. She'd been brighter since he came.",
  },
  { node: 'leaving', speaker: 'Miller', line: "He's packing his bag." },
  {
    node: 'leaving2',
    speaker: 'Rosie',
    line: "I noticed. He paid up this morning and said he'd be gone by two. I don't like it either.",
  },
  { node: 'older', speaker: 'Moretti', line: 'Did anyone else ask after Crystal?' },
  {
    node: 'sterling',
    speaker: 'Rosie',
    line: 'An older gentleman. Blue shirt, good watch. Mr Sterling. Said he was her solicitor.',
  },
  { node: 'when', speaker: 'Miller', line: 'When was this?' },
  {
    node: 'tuesday',
    speaker: 'Rosie',
    line: 'Tuesday afternoon. I told him she was out. Next I knew, he was coming down the side stairs.',
  },
  {
    node: 'rent',
    speaker: 'Rosie',
    line: 'And her rent comes from his account. Sterling and Company, every month, regular as clockwork.',
  },
  { node: 'done', speaker: 'Miller', line: "Let's have a word with Mark." },
] as const

const LODGE_MARK_TALK_LINES = [
  { node: 'open', speaker: 'Mark', line: 'Help you?' },
  { node: 'police', speaker: 'Moretti', line: "Police. You're Mark." },
  { node: 'name', speaker: 'Mark', line: "Mark, yeah. What's this about?" },
  { node: 'crystal', speaker: 'Miller', line: 'You knew Crystal.' },
  { node: 'leaving', speaker: 'Mark', line: 'We were leaving together. She had a ticket for the sixth.' },
  {
    node: 'bar',
    speaker: 'Moretti',
    line: "You met her at Mahoney's. The barman knows you as M.",
  },
  {
    node: 'tuesday',
    speaker: 'Mark',
    line: "Three o'clock, Tuesdays. Last Tuesday she never showed. I waited till four.",
  },
  { node: 'back', speaker: 'Mark', line: "Then I came back here. That's when I saw him." },
  { node: 'saw', speaker: 'Miller', line: 'Saw who?' },
  {
    node: 'sterling',
    speaker: 'Mark',
    line: 'An older bloke, blue shirt, coming down the side stairs from the verandah. Sterling. Her solicitor.',
  },
  {
    node: 'money',
    speaker: 'Mark',
    line: 'He handles her money. She found something in the accounts. She was going to fly out on the sixth and not come back.',
  },
  { node: 'scared', speaker: 'Moretti', line: 'Did she tell you she was scared of him?' },
  {
    node: 'scared2',
    speaker: 'Mark',
    line: "She said if Sterling found out she was leaving, he'd make her pay. I thought she meant the fare.",
  },
  { node: 'rakov', speaker: 'Miller', line: 'What about Victor Rakov?' },
  {
    node: 'rakov2',
    speaker: 'Mark',
    line: "Rakov? He's a nuisance. He'd hang round Mahoney's asking for money. She laughed at him.",
  },
  { node: 'bag', speaker: 'Moretti', line: 'So why the packed bag?' },
  { node: 'bag2', speaker: 'Mark', line: "Because she's dead and I'm not sticking round to be next." },
  { node: 'stay', speaker: 'Miller', line: "Don't leave town, Mark." },
  { node: 'done', speaker: 'Mark', line: "I'm not going anywhere. Not now." },
] as const

const LODGE_ROSIE_WRAP_LINE = {
  node: 'keep',
  speaker: 'Rosie',
  line: "I'll be here, Detective. Try not to scare the rest of my guests.",
} as const

const LODGE_MARK_WRAP_LINE = {
  node: 'stay',
  speaker: 'Mark',
  line: "That's all I know. I want to be out before dark.",
} as const

const LODGE_MORETTI_WAIT_LINE = {
  node: 'wait',
  speaker: 'Moretti',
  line: "Rosie will know which room is his. I'll keep the door, Detective.",
} as const

const LODGE_MORETTI_WRAP_LINES = [
  {
    node: 'sterling',
    speaker: 'Moretti',
    line: 'Sterling. A solicitor with his hand on her rent, and on the side stairs the day she went missing.',
  },
  {
    node: 'get',
    speaker: 'Miller',
    line: "Find out where he works. We're going to see Mr Sterling.",
  },
] as const

const OFFICE_STERLING_LOOK = 'Mr Sterling, behind his desk.'
const OFFICE_STERLING_LOOK_TALKED = 'Mr Sterling, watching the door.'
const OFFICE_MORETTI_LOOK = 'Constable Moretti, by the door.'
const OFFICE_LEDGER_LOOK = 'An open trust ledger. Columns of figures in a neat hand.'
const OFFICE_LEDGER_LOOK_TALKED =
  "Crystal's trust account. Three payments to 'S. Sterling — drawings', $4,500 since January."
const OFFICE_DIARY_LOOK = 'A leather desk diary, open at this week.'
const OFFICE_DIARY_LOOK_TALKED = "Tuesday the 22nd: 'Lodge, 1A — 3 p.m.' In Sterling's own hand."
const OFFICE_FILES_LOOK = 'Filing cabinets. Drawers labelled by client.'
const OFFICE_FILES_LOOK_TALKED = 'The Crystal file. The February bank statements have been torn out.'
const OFFICE_SAFE_LOOK = 'A steel safe in the corner, dial and brass handle.'
const OFFICE_SAFE_LOOK_TALKED = "The safe. A deed box inside is marked 'Crystal — trust'."
const OFFICE_BOOKS_LOOK = 'Law reports along the wall. Sterling & Co., established 1968.'
const OFFICE_CERTIFICATES_LOOK = 'Framed admissions on the wall. Edward Sterling, admitted 1971.'
const OFFICE_WINDOW_LOOK = 'A sash window over Acland Street, late afternoon.'
const OFFICE_COATS_LOOK = 'A coat stand by the door. Overcoat, hat and umbrella.'
const OFFICE_CLOCK_LOOK = 'A wall clock. Quarter past four.'

const OFFICE_LOOK_PROPS_AFTER = {
  'so.ledger': OFFICE_LEDGER_LOOK_TALKED,
  'so.diary': OFFICE_DIARY_LOOK_TALKED,
  'so.files': OFFICE_FILES_LOOK_TALKED,
  'so.safe': OFFICE_SAFE_LOOK_TALKED,
  'so.books': OFFICE_BOOKS_LOOK,
  'so.certificates': OFFICE_CERTIFICATES_LOOK,
  'so.window': OFFICE_WINDOW_LOOK,
  'so.coats': OFFICE_COATS_LOOK,
  'so.clock': OFFICE_CLOCK_LOOK,
} as const

const OFFICE_INTRO_LINES = [
  {
    node: 'door',
    speaker: 'Moretti',
    line: "Sterling and Company. Acland Street. The light's on in the front office.",
  },
  {
    node: 'desk',
    speaker: 'Miller',
    line: 'A solicitor with his hand on her rent, and on the side stairs on Tuesday.',
  },
  {
    node: 'sterling',
    speaker: 'Moretti',
    line: "Blue shirt, gold watch. That's him behind the desk.",
  },
  { node: 'ask', speaker: 'Miller', line: "Let's see what he has to say about Tuesday." },
] as const

const OFFICE_STERLING_TALK_LINES = [
  {
    node: 'open',
    speaker: 'Sterling',
    line: "Gentlemen. We're closed Sundays. I only came in to go through the books. Mr...?",
  },
  {
    node: 'police',
    speaker: 'Moretti',
    line: "Police. Detective Miller and Constable Moretti. We're here about Crystal.",
  },
  {
    node: 'client',
    speaker: 'Sterling',
    line: 'Ah. Crystal. A client of this firm. A most unhappy business.',
  },
  { node: 'rent', speaker: 'Miller', line: 'You paid her rent at the Paradise Lodge.' },
  {
    node: 'rent2',
    speaker: 'Sterling',
    line: "From her late mother's trust. I handle the family's affairs. Every penny is accounted for.",
  },
  {
    node: 'tuesday',
    speaker: 'Moretti',
    line: 'Where were you last Tuesday afternoon, Mr Sterling?',
  },
  {
    node: 'alibi',
    speaker: 'Sterling',
    line: "Here, at this desk. I don't leave the office before six.",
  },
  {
    node: 'stairs',
    speaker: 'Miller',
    line: 'Two witnesses put you on the side stairs at the Lodge. Room 1A.',
  },
  {
    node: 'stumble',
    speaker: 'Sterling',
    line: "That is... I called on her, yes. Her door was open. Her bag lay packed on the bed. She wasn't there.",
  },
  { node: 'why', speaker: 'Moretti', line: 'So why go in?' },
  {
    node: 'drawings',
    speaker: 'Sterling',
    line: 'The accounts. She had found entries in the trust she did not understand. Small transfers. She threatened to take it further.',
  },
  { node: 'money', speaker: 'Miller', line: 'She found your hand in the till.' },
  {
    node: 'careful',
    speaker: 'Sterling',
    line: 'Careful, Detective. She was alive when I left her. I went down the side stairs to the verandah. That was the last I saw of her.',
  },
  { node: 'repaid', speaker: 'Moretti', line: 'And the money you took?' },
  {
    node: 'repaid2',
    speaker: 'Sterling',
    line: 'A clerical matter. I have made good what was owed. I want that noted.',
  },
  {
    node: 'book',
    speaker: 'Miller',
    line: 'Your trust ledger, Mr Sterling. And your desk diary.',
  },
  { node: 'stop', speaker: 'Sterling', line: 'You have no right to those.' },
  {
    node: 'done',
    speaker: 'Miller',
    line: "Stay in town, Mr Sterling. We'll want the books.",
  },
] as const

const OFFICE_STERLING_WRAP_LINE = {
  node: 'away',
  speaker: 'Sterling',
  line: "If you have more questions, put them in writing. I'd like what's left of my Sunday.",
} as const

const OFFICE_MORETTI_WAIT_LINE = {
  node: 'wait',
  speaker: 'Moretti',
  line: "Go on, Detective. I'll keep the door. He's not going anywhere.",
} as const

const OFFICE_MORETTI_WRAP_LINES = [
  {
    node: 'pictures',
    speaker: 'Moretti',
    line: 'He put himself in her room on Tuesday, with her money in his trust.',
  },
  {
    node: 'bank',
    speaker: 'Miller',
    line: "Then he's our man. Take the ledger and the diary. The bank on Fitzroy Street opens at nine.",
  },
] as const

const INTRO_LINES = [
  {
    node: 'terminal',
    speaker: 'Moretti',
    line: "Forensics won't have the hammer till morning. I got the station terminal up and pulled what we had on her.",
  },
  { node: 'and', speaker: 'Miller', line: 'And?' },
  {
    node: 'clean',
    speaker: 'Moretti',
    line: 'Crystal. No middle name on the register. No licence. No priors. Nothing on the police index.',
  },
  {
    node: 'widen',
    speaker: 'Miller',
    line: 'Then widen it. Every complaint, every address, every name next to hers. Start at the terminal.',
  },
] as const

const SEARCH_CRYSTAL_LINES = [
  {
    node: 'index',
    speaker: 'Moretti',
    line: 'Police index. Crystal. One entry, 1993. A complaint she made, then withdrew.',
  },
  { node: 'kind', speaker: 'Miller', line: 'What kind?' },
  {
    node: 'assault',
    speaker: 'Moretti',
    line: 'Assault. The other party is named V. Rakov. No charges laid.',
  },
  { node: 'pull', speaker: 'Miller', line: 'Pull his record.' },
] as const

const SEARCH_RAKOV_LINES = [
  {
    node: 'record',
    speaker: 'Moretti',
    line: 'Victor Rakov. Born 1946. Assault. Armed robbery. Released in 1993.',
  },
  { node: 'photo', speaker: 'Miller', line: "There's a photograph on the file." },
  {
    node: 'man',
    speaker: 'Moretti',
    line: "Black shirt. Ponytail. That's the man in Crystal's photo.",
  },
  {
    node: 'print',
    speaker: 'Miller',
    line: "Print it. Then get me everything with Rakov's name on it.",
  },
] as const

async function getDiagnostics(page: Page): Promise<Diagnostics> {
  return page.evaluate(() => {
    const win = window as WindowWithExtras
    if (!win.__THREE_GAME_DIAGNOSTICS__) throw new Error('diagnostics not ready')
    return JSON.parse(JSON.stringify(win.__THREE_GAME_DIAGNOSTICS__)) as Diagnostics
  })
}

async function tick(page: Page, count = 1): Promise<void> {
  await page.evaluate((count) => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    if (!g) throw new Error('missing game')
    let elapsed = typeof g.__testElapsed === 'number' ? g.__testElapsed : 0
    for (let i = 0; i < count; i += 1) {
      elapsed += 0.05
      g.update(0.05, elapsed)
    }
    g.__testElapsed = elapsed
  }, count)
}

async function pressKey(page: Page, key: string): Promise<void> {
  await page.keyboard.press(key)
  await tick(page, 1)
}

async function stopAndPrepare(page: Page): Promise<void> {
  await page.evaluate(() => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    if (!g) throw new Error('missing game')
    g.loop.stop()
    g.renderer.render = () => {}
    if (typeof g.__testElapsed !== 'number') g.__testElapsed = 0
  })
}

async function bootChapter2(page: Page): Promise<void> {
  await page.goto('/')
  // The loading screen goes once the game is running.
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  await expect(page.locator('#game-canvas')).toBeVisible()
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10)
  await page.evaluate(() => (window as WindowWithExtras).__THREE_GAME_TEST_HOOKS__?.skipTitleCard?.())
  await expect(page.locator('.title-card')).toHaveCount(0)
  await stopAndPrepare(page)

  await page.evaluate(() => (window as WindowWithExtras).__THREE_GAME_TEST_HOOKS__?.startChapter2())
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.chapter === 'chapter2', null, { timeout: 30_000 })

  // The ending fade lifts to show the room.
  await page.waitForFunction(() => {
    const el = document.querySelector('.scene-fade')
    if (!(el instanceof HTMLElement)) return false
    return !el.classList.contains('is-out') && Number(getComputedStyle(el).opacity) < 0.05
  }, null, { timeout: 5_000 })
}

async function stepUntil(
  page: Page,
  mode: 'arrived' | 'recordOpen' | 'dialogueClosed' | 'stage',
  arg: string | number | null = null,
  maxSteps = 4000,
) {
  return page.evaluate(({ mode, arg, maxSteps }) => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    if (!g?.chapter2) throw new Error('missing chapter 2')
    let elapsed = typeof g.__testElapsed === 'number' ? g.__testElapsed : 0
    const now = (): Chapter2State => win.__THREE_GAME_DIAGNOSTICS__.chapter2
    const done = (): boolean => {
      const state = now()
      switch (mode) {
        case 'arrived':
          return state.selectedId === arg && state.interactionState === 'inRange'
        case 'recordOpen':
          return state.recordOpen
        case 'dialogueClosed':
          return !g.runner.isActive
        case 'stage':
          return state.stage === arg
        default:
          throw new Error(`unknown step mode ${mode}`)
      }
    }
    let steps = 0
    while (steps < maxSteps && !done()) {
      elapsed += 0.05
      g.update(0.05, elapsed)
      steps += 1
    }
    g.__testElapsed = elapsed
    const state = now()
    return {
      ok: steps < maxSteps,
      steps,
      selectedId: state.selectedId,
      interactionState: state.interactionState,
      stage: state.stage,
      recordOpen: state.recordOpen,
      x: g.player.position.x,
      z: g.player.position.z,
    }
  }, { mode, arg, maxSteps })
}

/** Turn the camera to something the way a player would, then really click on it. */
async function clickChapter2Target(page: Page, id: string) {
  const point = await page.evaluate((id) => {
    const g = (window as WindowWithExtras).__GAME__
    if (!g?.chapter2) return { ok: false as const, reason: 'missing-chapter2' }
    const entry = g.registry.get(id)
    if (!entry) return { ok: false as const, reason: 'missing-entry' }
    const offsets: Array<[number, number]> = [[0, 0]]
    for (let r = 6; r <= 90; r += 6) {
      for (let i = 0; i < 16; i += 1) {
        const angle = (i * Math.PI * 2) / 16
        offsets.push([Math.cos(angle) * r, Math.sin(angle) * r])
      }
    }
    entry.proxy.updateWorldMatrix(true, false)
    const box = g.tmpBox.setFromObject(entry.proxy)
    const at = { x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, z: (box.min.z + box.max.z) / 2 }
    const bearing = Math.atan2(at.x - g.player.position.x, at.z - g.player.position.z)
    let elapsed = typeof g.__testElapsed === 'number' ? g.__testElapsed : 0
    for (const [turn, polar, distance] of [[0.35, 1.2, 4.4], [-0.35, 1.2, 4.4], [0, 1.0, 5.5], [0.8, 1.1, 5.5], [-0.8, 1.1, 5.5], [1.6, 1.1, 5], [-1.6, 1.1, 5], [3.1, 1.1, 5], [0, 0.75, 6.5], [1.6, 0.75, 6.5], [-1.6, 0.75, 6.5]] as const) {
      g.iso.setView({ azimuth: bearing + Math.PI + turn, polar, distance })
      elapsed += 0.05
      g.update(0.05, elapsed)
      g.__testElapsed = elapsed
      const p = g.debugProject(at.x, at.y, at.z)
      for (const [ox, oy] of offsets) {
        const cx = Math.round(p.x + ox)
        const cy = Math.round(p.y + oy)
        if (cx < 1 || cy < 1 || cx > window.innerWidth - 1 || cy > window.innerHeight - 1) continue
        if (g.pickEntryAt(cx, cy)?.id !== id) continue
        if (document.elementFromPoint(cx, cy)?.id !== 'game-canvas') continue
        return { ok: true as const, x: cx, y: cy }
      }
    }
    return { ok: false as const, reason: 'no-pixel' }
  }, id)
  expect(point.ok, `click point for ${id}: ${JSON.stringify(point)}`).toBe(true)
  if (!point.ok) throw new Error(`No click point for ${id}`)

  await page.mouse.click(point.x, point.y)
  await tick(page, 1)
  const clicked = (await getDiagnostics(page)).chapter2!
  expect(clicked.selectedId, `click selected ${id}`).toBe(id)
  if (clicked.interactionState !== 'inRange') {
    const walk = await stepUntil(page, 'arrived', id)
    expect(walk.ok, `walk to ${id}: ${JSON.stringify(walk)}`).toBe(true)
    expect(walk.interactionState, `arrive at ${id}: ${JSON.stringify(walk)}`).toBe('inRange')
    expect(walk.selectedId, `focused after arriving at ${id}: ${JSON.stringify(walk)}`).toBe(id)
  }
}

async function readSave(page: Page): Promise<any> {
  return JSON.parse((await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)) ?? 'null')
}

/** Hold W until Moretti speaks up. Miller arrives facing the door. */
async function walkIn(page: Page, graphId: string): Promise<void> {
  await page.keyboard.down('w')
  for (let i = 0; i < 40 && !(await getDiagnostics(page)).chapter2!.dialogue.active; i += 1) await tick(page, 4)
  await page.keyboard.up('w')
  await tick(page, 1)
  expect((await getDiagnostics(page)).chapter2?.dialogue.graphId).toBe(graphId)
}

/** Wait for the black to lift after a drive. */
async function arrive(page: Page, phase: Chapter2State['phase']): Promise<void> {
  await page.waitForFunction((phase) => {
    const state = (window as WindowWithExtras).__GAME__?.chapter2?.debugState()
    if (state?.phase !== phase || state.transitioning) return false
    const fade = document.querySelector('.c2-fade')
    if (!(fade instanceof HTMLElement)) return false
    return !fade.classList.contains('is-out') && Number(getComputedStyle(fade).opacity) < 0.05
  }, phase, { timeout: 15_000 })
  await tick(page, 1)
}

async function expectDialogue(
  page: Page,
  graphId: string,
  nodeId: string,
  speaker: string,
  line: string,
): Promise<void> {
  const d = await getDiagnostics(page)
  expect(d.chapter).toBe('chapter2')
  expect(d.chapter2?.dialogue).toEqual({ active: true, graphId, nodeId })
  await expect(page.locator('.dialogue')).toHaveClass(/is-open/)
  await expect(page.locator('.dialogue')).toHaveAttribute('aria-hidden', 'false')
  await expect(page.locator('.dialogue-speaker')).toHaveText(speaker)
  await expect(page.locator('.dialogue-line')).toHaveText(line)
  await expect(page.locator('#notebook-button')).toBeHidden()
  await expect(page.locator('#action-button')).toBeHidden()
}

test('Chapter 2: police terminal, Rakov record, morning complaint, Mahoney\'s Bar, the Paradise Lodge and Sterling & Co.', async ({ page, isMobile }) => {
  test.setTimeout(400_000)

  const errors: string[] = []
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`)
  })
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return
    const text = msg.text()
    if (text.includes('favicon.ico')) return
    errors.push(`console: ${text}`)
  })

  await bootChapter2(page)
  const savedAtStart = await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)
  expect(savedAtStart).not.toBeNull()
  expect(JSON.parse(savedAtStart!)).toMatchObject({
    version: 1,
    current: 'scene1',
    completed: ['scene1'],
  })

  // The opening mounts at St Kilda Police Station with the intro running.
  let d = await getDiagnostics(page)
  expect(d.chapter).toBe('chapter2')
  expect(d.complete).toBe(true)
  expect(d.completedSceneId).toBe('scene1')
  expect(d.chapter2).toMatchObject({
    active: true,
    stage: 0,
    introDone: false,
    openingDone: false,
    recordOpen: false,
    selectedId: null,
    interactionState: 'blocked',
  })
  await expect(page.locator('#game-canvas')).toBeVisible()
  await expect(page.locator('.c2-goal')).toHaveText('Search the terminal for Crystal')
  await expect(page.locator('.c2-location')).toBeVisible()
  await expect(page.locator('.c2-location')).toContainText('St Kilda Police Station')
  await expect(page.locator('.c2-location')).toContainText('26 February 1994')
  await expect(page.locator('#notebook-button')).toBeHidden()
  await expect(page.locator('#action-button')).toBeHidden()
  await expect(page.locator('.c2-record')).toHaveAttribute('aria-hidden', 'true')
  await expect(page.locator('.c2-record')).toBeHidden()

  // Intro: Moretti brings Miller up to speed, then Miller sets the task.
  for (let i = 0; i < INTRO_LINES.length; i += 1) {
    const entry = INTRO_LINES[i]!
    await expectDialogue(page, 'chapter2.intro', entry.node, entry.speaker, entry.line)
    if (i === 0) {
      await expect(page.locator('.dialogue-hint')).toHaveText(isMobile ? /tap to continue/i : /space or f continue/i)
    }
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    introDone: true,
    stage: 0,
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#action-button')).toBeHidden()

  // Moretti before the search: just one line, then back to play.
  await clickChapter2Target(page, 'moretti')
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(MORETTI_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  await expectDialogue(
    page,
    'chapter2.moretti.wait',
    'wait',
    'Moretti',
    "Terminal's up, Detective. I'll be here.",
  )
  await pressKey(page, 'Space')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    selectedId: 'moretti',
    interactionState: 'inRange',
    stage: 0,
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#look-line')).toHaveText(MORETTI_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // First search: the police index returns one withdrawn 1993 complaint.
  await clickChapter2Target(page, 'ps.terminal')
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(TERMINAL_LOOK[0])
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Search')
  await pressKey(page, 'e')
  for (let i = 0; i < SEARCH_CRYSTAL_LINES.length; i += 1) {
    const entry = SEARCH_CRYSTAL_LINES[i]!
    await expectDialogue(page, 'chapter2.search.crystal', entry.node, entry.speaker, entry.line)
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    stage: 1,
    openingDone: false,
    recordOpen: false,
    selectedId: 'ps.terminal',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#look-line')).toHaveText(TERMINAL_LOOK[1])
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Search')

  // Second search: Rakov's record and photograph come up, then the printout.
  await pressKey(page, 'e')
  for (let i = 0; i < SEARCH_RAKOV_LINES.length; i += 1) {
    const entry = SEARCH_RAKOV_LINES[i]!
    await expectDialogue(page, 'chapter2.search.rakov', entry.node, entry.speaker, entry.line)
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    stage: 2,
    introDone: true,
    openingDone: true,
    recordOpen: true,
    selectedId: 'ps.terminal',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)

  // Record overlay: photograph, fields, and the HUD steps out of its way.
  const record = page.locator('.c2-record')
  await expect(record).toHaveClass(/is-open/)
  await expect(record).toBeVisible()
  await expect(record).toHaveAttribute('aria-hidden', 'false')
  await expect(record).toHaveAttribute('role', 'dialog')
  await expect(record).toHaveAttribute('aria-label', 'V. Rakov criminal record')
  await expect(page.locator('.c2-record-kicker')).toHaveText('Victoria Police — Criminal Record')
  const photo = page.locator('.c2-record-photo img')
  await expect(photo).toHaveAttribute('src', '/textures/victor-record.jpg')
  await expect(photo).toHaveAttribute('alt', 'V. Rakov, 1993')
  await expect(page.locator('.c2-record-photo figcaption')).toHaveText('V. Rakov · 1993')
  await page.waitForFunction(() => {
    const img = document.querySelector('.c2-record-photo img')
    return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0
  })
  expect(await page.locator('.c2-record-fields dt').allTextContents()).toEqual([
    'Name',
    'Born',
    'Record',
    'Released',
    'Associate',
  ])
  expect(await page.locator('.c2-record-fields dd').allTextContents()).toEqual([
    'Victor Rakov',
    '1946',
    'Assault. Armed robbery.',
    '1993',
    'Crystal. Complaint withdrawn, 1993.',
  ])
  await expect(page.locator('#c2-record-close')).toBeVisible()
  await expect(page.locator('#c2-record-close')).toHaveText('Close record')
  await expect(page.locator('#action-button')).toBeHidden()
  await expect(page.locator('#notebook-button')).toBeHidden()
  await expect(page.locator('#look-line')).not.toHaveClass(/is-visible/)

  // Close it with the button: the terminal look returns and offers Look.
  await page.locator('#c2-record-close').click()
  await tick(page, 1)
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    stage: 2,
    openingDone: true,
    recordOpen: false,
    selectedId: 'ps.terminal',
    interactionState: 'inRange',
  })
  await expect(record).not.toHaveClass(/is-open/)
  await expect(record).toHaveAttribute('aria-hidden', 'true')
  await expect(record).toBeHidden()
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(TERMINAL_LOOK[2])
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Look')

  // The record does not reopen: the terminal is now a look-only object.
  await pressKey(page, 'e')
  await tick(page, 3)
  d = await getDiagnostics(page)
  expect(d.chapter2?.recordOpen).toBe(false)
  await expect(record).toBeHidden()
  await expect(page.locator('#look-line')).toHaveText(TERMINAL_LOOK[2])

  // Look-only props around the squad room at night.
  const nightPropIds: Array<keyof typeof LOOK_PROPS> = isMobile
    ? ['ps.board', 'ps.window', 'ps.clock']
    : ['ps.files', 'ps.board', 'ps.window', 'ps.printer', 'ps.clock']
  for (const id of nightPropIds) {
    await clickChapter2Target(page, id)
    await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
    await expect(page.locator('#look-line')).toHaveText(LOOK_PROPS[id])
    await expect(page.locator('#action-button')).toBeVisible()
    await expect(page.locator('#action-button')).toHaveText('Look')
    await pressKey(page, 'e')
    d = await getDiagnostics(page)
    expect(d.chapter2).toMatchObject({
      phase: 'opening',
      stage: 2,
      openingDone: true,
      recordOpen: false,
      selectedId: id,
      interactionState: 'inRange',
      dialogue: { active: false, graphId: null, nodeId: null },
    })
    await expect(page.locator('#look-line')).toHaveText(LOOK_PROPS[id])
    await expect(page.locator('#action-button')).toHaveText('Look')
  }

  // Moretti after the record: everything will be on Miller's desk by morning.
  await clickChapter2Target(page, 'moretti')
  await expect(page.locator('#look-line')).toHaveText(MORETTI_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  await expectDialogue(
    page,
    'chapter2.moretti.wrap',
    'wrap',
    'Moretti',
    "I'll get everything with Rakov's name on it. It'll be on your desk by morning.",
  )
  await pressKey(page, 'Space')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'opening',
    transitioning: true,
    stage: 2,
    selectedId: null,
    interactionState: 'idle',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.c2-fade')).toHaveClass(/is-out/)
  await expect(page.locator('#action-button')).toBeHidden()
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)

  // Input is locked while the fade runs to the next scene.
  await pressKey(page, 'e')
  expect((await getDiagnostics(page)).chapter2?.phase).toBe('opening')

  // The fade swaps the squad room to the next morning, 27 February 1994.
  await arrive(page, 'morning')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'morning',
    transitioning: false,
    stage: 2,
    introDone: true,
    openingDone: true,
    morningIntroDone: false,
    recordOpen: false,
    complaintOpen: false,
    complaintRead: false,
    leadDone: false,
    selectedId: null,
    interactionState: 'blocked',
    dialogue: { active: true, graphId: 'chapter2.morning.intro', nodeId: 'printer' },
  })
  await expect(page.locator('.c2-fade')).not.toHaveClass(/is-out/)
  await expect(page.locator('.c2-location')).toBeVisible()
  await expect(page.locator('.c2-location')).toContainText('St Kilda Police Station')
  await expect(page.locator('.c2-location')).toContainText('27 February 1994')
  await expect(page.locator('.c2-complaint')).toHaveAttribute('aria-hidden', 'true')
  await expect(page.locator('.c2-complaint')).toBeHidden()
  await expect(page.locator('.dialogue')).toHaveClass(/is-open/)

  // Morning intro: Moretti has the overnight file and the complaint is on the desk.
  for (let i = 0; i < MORNING_INTRO_LINES.length; i += 1) {
    const entry = MORNING_INTRO_LINES[i]!
    await expectDialogue(page, 'chapter2.morning.intro', entry.node, entry.speaker, entry.line)
    if (i === 0) {
      await expect(page.locator('.dialogue-hint')).toHaveText(isMobile ? /tap to continue/i : /space or f continue/i)
    }
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'morning',
    morningIntroDone: true,
    complaintOpen: false,
    complaintRead: false,
    leadDone: false,
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#action-button')).toBeHidden()

  // Moretti before the complaint is read: the complaint is on the desk.
  await clickChapter2Target(page, 'moretti')
  await expect(page.locator('#look-line')).toHaveText(MORETTI_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  await expectDialogue(
    page,
    'chapter2.moretti.morningWait',
    MORNING_WAIT_LINE.node,
    MORNING_WAIT_LINE.speaker,
    MORNING_WAIT_LINE.line,
  )
  await pressKey(page, 'Space')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'morning',
    morningIntroDone: true,
    complaintRead: false,
    leadDone: false,
    selectedId: 'moretti',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // The printout on the desk: Read opens Crystal's 1993 complaint.
  await clickChapter2Target(page, 'ps.complaint')
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(COMPLAINT_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Read')
  await pressKey(page, 'e')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'morning',
    complaintOpen: true,
    complaintRead: true,
    selectedId: 'ps.complaint',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  const complaint = page.locator('.c2-complaint')
  await expect(complaint).toHaveClass(/is-open/)
  await expect(complaint).toBeVisible()
  await expect(complaint).toHaveAttribute('aria-hidden', 'false')
  await expect(complaint).toHaveAttribute('role', 'dialog')
  await expect(complaint).toHaveAttribute('aria-label', 'Crystal 1993 complaint')
  await expect(page.locator('.c2-complaint-kicker')).toHaveText('Victoria Police — Statement of Complaint')
  expect(await page.locator('.c2-complaint-fields dt').allTextContents()).toEqual([
    'Complainant',
    'Other party',
    'Date',
    'Place',
    'Witness',
    'Outcome',
  ])
  expect(await page.locator('.c2-complaint-fields dd').allTextContents()).toEqual([
    'Crystal',
    'Victor Rakov',
    '14 August 1993',
    "Mahoney's Bar, Fitzroy Street",
    'Barman on duty',
    'Withdrawn 16 August 1993. No charges.',
  ])
  await expect(page.locator('.c2-complaint-statement')).toHaveText(COMPLAINT_STATEMENT)
  await expect(page.locator('#c2-complaint-close')).toBeVisible()
  await expect(page.locator('#c2-complaint-close')).toHaveText('Close statement')
  await expect(page.locator('#action-button')).toBeHidden()
  await expect(page.locator('#notebook-button')).toBeHidden()
  await expect(page.locator('#look-line')).not.toHaveClass(/is-visible/)

  // Close it with the button: the printout look returns and still offers Read.
  await page.locator('#c2-complaint-close').click()
  await tick(page, 1)
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'morning',
    complaintOpen: false,
    complaintRead: true,
    selectedId: 'ps.complaint',
    interactionState: 'inRange',
  })
  await expect(complaint).not.toHaveClass(/is-open/)
  await expect(complaint).toHaveAttribute('aria-hidden', 'true')
  await expect(complaint).toBeHidden()
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(COMPLAINT_LOOK_READ)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Read')

  // It reopens from the action key and closes with Escape.
  await pressKey(page, 'e')
  d = await getDiagnostics(page)
  expect(d.chapter2?.complaintOpen).toBe(true)
  await expect(complaint).toHaveClass(/is-open/)
  await pressKey(page, 'Escape')
  d = await getDiagnostics(page)
  expect(d.chapter2?.complaintOpen).toBe(false)
  await expect(complaint).toBeHidden()
  await expect(page.locator('#look-line')).toHaveText(COMPLAINT_LOOK_READ)

  // Moretti after the complaint: Mahoney's Bar, and the M in the diary.
  await clickChapter2Target(page, 'moretti')
  await expect(page.locator('#look-line')).toHaveText(MORETTI_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  for (let i = 0; i < MORNING_LEAD_LINES.length; i += 1) {
    const entry = MORNING_LEAD_LINES[i]!
    await expectDialogue(page, 'chapter2.moretti.lead', entry.node, entry.speaker, entry.line)
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'morning',
    complaintRead: true,
    leadDone: true,
    selectedId: 'moretti',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#look-line')).toHaveText(MORETTI_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // The terminal is quiet now: a look-only prop with the morning description.
  await clickChapter2Target(page, 'ps.terminal')
  await expect(page.locator('#look-line')).toHaveText(TERMINAL_MORNING_LOOK)
  await expect(page.locator('#action-button')).toHaveText('Look')
  await pressKey(page, 'e')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'morning',
    leadDone: true,
    selectedId: 'ps.terminal',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('#look-line')).toHaveText(TERMINAL_MORNING_LOOK)

  // Look-only props around the squad room in the morning.
  const morningPropIds: Array<keyof typeof MORNING_LOOK_PROPS> = isMobile
    ? ['ps.board', 'ps.window', 'ps.clock']
    : ['ps.files', 'ps.board', 'ps.window', 'ps.printer', 'ps.clock']
  for (const id of morningPropIds) {
    await clickChapter2Target(page, id)
    await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
    await expect(page.locator('#look-line')).toHaveText(MORNING_LOOK_PROPS[id])
    await expect(page.locator('#action-button')).toBeVisible()
    await expect(page.locator('#action-button')).toHaveText('Look')
    await pressKey(page, 'e')
    d = await getDiagnostics(page)
    expect(d.chapter2).toMatchObject({
      phase: 'morning',
      stage: 2,
      openingDone: true,
      morningIntroDone: true,
      complaintRead: true,
      leadDone: true,
      complaintOpen: false,
      recordOpen: false,
      selectedId: id,
      interactionState: 'inRange',
      dialogue: { active: false, graphId: null, nodeId: null },
    })
    await expect(page.locator('#look-line')).toHaveText(MORNING_LOOK_PROPS[id])
    await expect(page.locator('#action-button')).toHaveText('Look')
  }

  // After the lead Moretti is ready to go. His wrap line takes them to Mahoney's.
  await clickChapter2Target(page, 'moretti')
  await expect(page.locator('#look-line')).toHaveText(MORETTI_LOOK)
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  await expectDialogue(
    page,
    'chapter2.moretti.morningWrap',
    MORNING_WRAP_LINE.node,
    MORNING_WRAP_LINE.speaker,
    MORNING_WRAP_LINE.line,
  )
  await pressKey(page, 'Space')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'morning',
    transitioning: true,
    leadDone: true,
    selectedId: null,
    interactionState: 'idle',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.c2-fade')).toHaveClass(/is-out/)
  await expect(page.locator('#action-button')).toBeHidden()

  // Input is locked while the fade runs to the bar.
  await pressKey(page, 'e')
  expect((await getDiagnostics(page)).chapter2?.phase).toBe('morning')

  // The fade swaps the squad room for Fitzroy Street, outside Mahoney's Bar.
  // They pull up outside. Nothing starts until Miller walks in himself.
  await arrive(page, 'bar')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({ place: 'street', indoors: null, interactionState: 'idle', dialogue: { active: false } })
  await expect(page.locator('.c2-goal')).toHaveText("Go into Mahoney's Bar")
  await walkIn(page, 'chapter2.bar.intro')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'bar',
    transitioning: false,
    leadDone: true,
    barIntroDone: false,
    barmanTalked: false,
    selectedId: null,
    interactionState: 'blocked',
    dialogue: { active: true, graphId: 'chapter2.bar.intro', nodeId: 'door' },
  })
  await expect(page.locator('.c2-fade')).not.toHaveClass(/is-out/)
  await expect(page.locator('.c2-location')).toBeVisible()
  await expect(page.locator('.c2-location')).toContainText("Mahoney's Bar")
  await expect(page.locator('.c2-location')).toContainText('Fitzroy Street')
  await expect(page.locator('#action-button')).toBeHidden()
  await expect(page.locator('.dialogue')).toHaveClass(/is-open/)

  // Bar intro: Miller and Moretti arrive before the lunch crowd.
  for (let i = 0; i < BAR_INTRO_LINES.length; i += 1) {
    const entry = BAR_INTRO_LINES[i]!
    await expectDialogue(page, 'chapter2.bar.intro', entry.node, entry.speaker, entry.line)
    if (i === 0) {
      await expect(page.locator('.dialogue-hint')).toHaveText(isMobile ? /tap to continue/i : /space or f continue/i)
    }
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'bar',
    barIntroDone: true,
    barmanTalked: false,
    selectedId: null,
    interactionState: 'idle',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#action-button')).toBeHidden()

  // Before the barman talks: the booth is just a booth.
  await clickChapter2Target(page, 'mb.booth')
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(BAR_BOOTH_LOOK_BEFORE)
  await expect(page.locator('#action-button')).toHaveText('Look')
  await pressKey(page, 'e')
  await expect(page.locator('#look-line')).toHaveText(BAR_BOOTH_LOOK_BEFORE)

  // Moretti in the bar: he waits by the door until the barman has talked.
  await clickChapter2Target(page, 'moretti')
  await expect(page.locator('#look-line')).toHaveText(BAR_MORETTI_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  await expectDialogue(
    page,
    'chapter2.bar.moretti.wait',
    BAR_MORETTI_WAIT_LINE.node,
    BAR_MORETTI_WAIT_LINE.speaker,
    BAR_MORETTI_WAIT_LINE.line,
  )
  await pressKey(page, 'Space')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'bar',
    barIntroDone: true,
    barmanTalked: false,
    selectedId: 'moretti',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // The barman: Crystal, Rakov and the man she called M.
  await clickChapter2Target(page, 'mb.barman')
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(BARMAN_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  for (let i = 0; i < BARMAN_TALK_LINES.length; i += 1) {
    const entry = BARMAN_TALK_LINES[i]!
    await expectDialogue(page, 'chapter2.bar.barman.talk', entry.node, entry.speaker, entry.line)
    if (i === 0) {
      await expect(page.locator('.dialogue-hint')).toHaveText(isMobile ? /tap to continue/i : /space or f continue/i)
    }
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'bar',
    barIntroDone: true,
    barmanTalked: true,
    selectedId: 'mb.barman',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#look-line')).toHaveText(BARMAN_LOOK_TALKED)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // Talking to the barman again gives his wrap line, not the story again.
  await pressKey(page, 'e')
  await expectDialogue(
    page,
    'chapter2.bar.barman.wrap',
    BARMAN_WRAP_LINE.node,
    BARMAN_WRAP_LINE.speaker,
    BARMAN_WRAP_LINE.line,
  )
  await pressKey(page, 'Space')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'bar',
    barmanTalked: true,
    selectedId: 'mb.barman',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // Look-only props around Mahoney's Bar, before they leave for the lodge.
  const barPropIds: Array<keyof typeof BAR_LOOK_PROPS> = isMobile
    ? ['mb.shelves', 'mb.window', 'mb.booth']
    : ['mb.counter', 'mb.shelves', 'mb.window', 'mb.booth', 'mb.jukebox', 'mb.till', 'mb.photos', 'mb.dartboard']
  for (const id of barPropIds) {
    await clickChapter2Target(page, id)
    await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
    await expect(page.locator('#look-line')).toHaveText(BAR_LOOK_PROPS[id])
    await expect(page.locator('#action-button')).toBeVisible()
    await expect(page.locator('#action-button')).toHaveText('Look')
    await pressKey(page, 'e')
    d = await getDiagnostics(page)
    expect(d.chapter2).toMatchObject({
      phase: 'bar',
      barIntroDone: true,
      barmanTalked: true,
      selectedId: id,
      interactionState: 'inRange',
      dialogue: { active: false, graphId: null, nodeId: null },
    })
    await expect(page.locator('#look-line')).toHaveText(BAR_LOOK_PROPS[id])
    await expect(page.locator('#action-button')).toHaveText('Look')
  }

  // Moretti has the next stop now: the Paradise Lodge.
  await clickChapter2Target(page, 'moretti')
  await expect(page.locator('#look-line')).toHaveText(BAR_MORETTI_LOOK)
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  await expectDialogue(
    page,
    'chapter2.bar.moretti.wrap',
    BAR_MORETTI_WRAP_LINE.node,
    BAR_MORETTI_WRAP_LINE.speaker,
    BAR_MORETTI_WRAP_LINE.line,
  )
  await pressKey(page, 'Space')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'bar',
    transitioning: true,
    barmanTalked: true,
    selectedId: null,
    interactionState: 'idle',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.c2-fade')).toHaveClass(/is-out/)
  await expect(page.locator('#action-button')).toBeHidden()

  // Input is locked while the fade runs to the lodge.
  await pressKey(page, 'e')
  expect((await getDiagnostics(page)).chapter2?.phase).toBe('bar')

  // The fade moves them up the road, to the lodge steps.
  await arrive(page, 'lodge')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({ place: 'street', indoors: null, interactionState: 'idle', dialogue: { active: false } })
  await expect(page.locator('.c2-goal')).toHaveText('Go to the Paradise Lodge')
  await walkIn(page, 'chapter2.lodge.intro')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'lodge',
    transitioning: false,
    barmanTalked: true,
    lodgeIntroDone: false,
    rosieTalked: false,
    markTalked: false,
    selectedId: null,
    interactionState: 'blocked',
    dialogue: { active: true, graphId: 'chapter2.lodge.intro', nodeId: 'door' },
  })
  await expect(page.locator('.c2-fade')).not.toHaveClass(/is-out/)
  await expect(page.locator('.c2-location')).toBeVisible()
  await expect(page.locator('.c2-location')).toContainText('Paradise Lodge')
  await expect(page.locator('.c2-location')).toContainText('Fitzroy Street')
  await expect(page.locator('#action-button')).toBeHidden()
  await expect(page.locator('.dialogue')).toHaveClass(/is-open/)

  // Lodge intro: Miller and Moretti arrive back at the Paradise Lodge.
  for (let i = 0; i < LODGE_INTRO_LINES.length; i += 1) {
    const entry = LODGE_INTRO_LINES[i]!
    await expectDialogue(page, 'chapter2.lodge.intro', entry.node, entry.speaker, entry.line)
    if (i === 0) {
      await expect(page.locator('.dialogue-hint')).toHaveText(isMobile ? /tap to continue/i : /space or f continue/i)
    }
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'lodge',
    lodgeIntroDone: true,
    rosieTalked: false,
    markTalked: false,
    selectedId: null,
    interactionState: 'idle',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#action-button')).toBeHidden()

  // Before anyone talks: the open books read as ordinary desk clutter.
  await clickChapter2Target(page, 'pl.register')
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(LODGE_REGISTER_LOOK)
  await expect(page.locator('#action-button')).toHaveText('Look')
  await pressKey(page, 'e')
  await expect(page.locator('#look-line')).toHaveText(LODGE_REGISTER_LOOK)
  await clickChapter2Target(page, 'pl.ledger')
  await expect(page.locator('#look-line')).toHaveText(LODGE_LEDGER_LOOK)
  await expect(page.locator('#action-button')).toHaveText('Look')

  // Before anyone talks: Mark's suitcase is just a packed bag.
  await clickChapter2Target(page, 'pl.case')
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(LODGE_CASE_LOOK)
  await expect(page.locator('#action-button')).toHaveText('Look')
  await pressKey(page, 'e')
  await expect(page.locator('#look-line')).toHaveText(LODGE_CASE_LOOK)

  // Moretti in the lodge: he waits by the door until Mark has talked.
  await clickChapter2Target(page, 'moretti')
  await expect(page.locator('#look-line')).toHaveText(LODGE_MORETTI_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  await expectDialogue(
    page,
    'chapter2.lodge.moretti.wait',
    LODGE_MORETTI_WAIT_LINE.node,
    LODGE_MORETTI_WAIT_LINE.speaker,
    LODGE_MORETTI_WAIT_LINE.line,
  )
  await pressKey(page, 'Space')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'lodge',
    lodgeIntroDone: true,
    selectedId: 'moretti',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // Rosie at reception: Mark, Crystal, and Mr Sterling on the side stairs.
  await clickChapter2Target(page, 'rosie')
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(LODGE_ROSIE_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  for (let i = 0; i < LODGE_ROSIE_TALK_LINES.length; i += 1) {
    const entry = LODGE_ROSIE_TALK_LINES[i]!
    await expectDialogue(page, 'chapter2.lodge.rosie.talk', entry.node, entry.speaker, entry.line)
    if (i === 0) {
      await expect(page.locator('.dialogue-hint')).toHaveText(isMobile ? /tap to continue/i : /space or f continue/i)
    }
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'lodge',
    lodgeIntroDone: true,
    rosieTalked: true,
    markTalked: false,
    selectedId: 'rosie',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#look-line')).toHaveText(LODGE_ROSIE_LOOK_TALKED)
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // Rosie again gives her wrap line.
  await pressKey(page, 'e')
  await expectDialogue(
    page,
    'chapter2.lodge.rosie.wrap',
    LODGE_ROSIE_WRAP_LINE.node,
    LODGE_ROSIE_WRAP_LINE.speaker,
    LODGE_ROSIE_WRAP_LINE.line,
  )
  await pressKey(page, 'Space')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'lodge',
    rosieTalked: true,
    markTalked: false,
    selectedId: 'rosie',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // Before Mark talks: the stairs are just the way up to 1A.
  await clickChapter2Target(page, 'pl.stairs')
  await expect(page.locator('#look-line')).toHaveText(LODGE_STAIRS_LOOK)
  await expect(page.locator('#action-button')).toHaveText('Look')
  await pressKey(page, 'e')
  await expect(page.locator('#look-line')).toHaveText(LODGE_STAIRS_LOOK)

  // Mark by the stairs: he is M, and he puts Sterling on the side stairs.
  await clickChapter2Target(page, 'pl.mark')
  await expect(page.locator('#look-line')).toHaveText(LODGE_MARK_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  for (let i = 0; i < LODGE_MARK_TALK_LINES.length; i += 1) {
    const entry = LODGE_MARK_TALK_LINES[i]!
    await expectDialogue(page, 'chapter2.lodge.mark.talk', entry.node, entry.speaker, entry.line)
    if (i === 0) {
      await expect(page.locator('.dialogue-hint')).toHaveText(isMobile ? /tap to continue/i : /space or f continue/i)
    }
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'lodge',
    lodgeIntroDone: true,
    rosieTalked: true,
    markTalked: true,
    selectedId: 'pl.mark',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#look-line')).toHaveText(LODGE_MARK_LOOK_TALKED)
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // Mark's wrap line.
  await pressKey(page, 'e')
  await expectDialogue(
    page,
    'chapter2.lodge.mark.wrap',
    LODGE_MARK_WRAP_LINE.node,
    LODGE_MARK_WRAP_LINE.speaker,
    LODGE_MARK_WRAP_LINE.line,
  )
  await pressKey(page, 'Space')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'lodge',
    markTalked: true,
    selectedId: 'pl.mark',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // Look-only props around the Paradise Lodge, after the talks update them.
  const lodgePropIds: Array<keyof typeof LODGE_LOOK_PROPS_AFTER> = isMobile
    ? ['pl.keys', 'pl.window', 'pl.stairs', 'pl.case']
    : ['pl.register', 'pl.ledger', 'pl.keys', 'pl.window', 'pl.stairs', 'pl.parlour', 'pl.clock', 'pl.case']
  for (const id of lodgePropIds) {
    await clickChapter2Target(page, id)
    await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
    await expect(page.locator('#look-line')).toHaveText(LODGE_LOOK_PROPS_AFTER[id])
    await expect(page.locator('#action-button')).toBeVisible()
    await expect(page.locator('#action-button')).toHaveText('Look')
    await pressKey(page, 'e')
    d = await getDiagnostics(page)
    expect(d.chapter2).toMatchObject({
      phase: 'lodge',
      lodgeIntroDone: true,
      rosieTalked: true,
      markTalked: true,
      selectedId: id,
      interactionState: 'inRange',
      dialogue: { active: false, graphId: null, nodeId: null },
    })
    await expect(page.locator('#look-line')).toHaveText(LODGE_LOOK_PROPS_AFTER[id])
    await expect(page.locator('#action-button')).toHaveText('Look')
  }

  // Moretti has the new name now: Sterling. His wrap takes them to his office.
  await clickChapter2Target(page, 'moretti')
  await expect(page.locator('#look-line')).toHaveText(LODGE_MORETTI_LOOK)
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  for (const entry of LODGE_MORETTI_WRAP_LINES) {
    await expectDialogue(page, 'chapter2.lodge.moretti.wrap', entry.node, entry.speaker, entry.line)
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'lodge',
    transitioning: true,
    lodgeIntroDone: true,
    rosieTalked: true,
    markTalked: true,
    selectedId: null,
    interactionState: 'idle',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.c2-fade')).toHaveClass(/is-out/)
  await expect(page.locator('#action-button')).toBeHidden()

  // Input is locked while the fade runs to Sterling's office.
  await pressKey(page, 'e')
  expect((await getDiagnostics(page)).chapter2?.phase).toBe('lodge')

  // The fade swaps the Paradise Lodge for Sterling & Co. on Acland Street.
  await arrive(page, 'office')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'office',
    transitioning: false,
    barmanTalked: true,
    lodgeIntroDone: true,
    rosieTalked: true,
    markTalked: true,
    officeIntroDone: false,
    sterlingTalked: false,
    selectedId: null,
    interactionState: 'blocked',
    dialogue: { active: true, graphId: 'chapter2.office.intro', nodeId: 'door' },
  })
  await expect(page.locator('.c2-fade')).not.toHaveClass(/is-out/)
  await expect(page.locator('.c2-location')).toBeVisible()
  await expect(page.locator('.c2-location')).toContainText('Sterling & Co.')
  await expect(page.locator('.c2-location')).toContainText('Acland Street')
  await expect(page.locator('#action-button')).toBeHidden()
  await expect(page.locator('.dialogue')).toHaveClass(/is-open/)

  // Office intro: Miller and Moretti arrive at Sterling's office.
  for (let i = 0; i < OFFICE_INTRO_LINES.length; i += 1) {
    const entry = OFFICE_INTRO_LINES[i]!
    await expectDialogue(page, 'chapter2.office.intro', entry.node, entry.speaker, entry.line)
    if (i === 0) {
      await expect(page.locator('.dialogue-hint')).toHaveText(isMobile ? /tap to continue/i : /space or f continue/i)
    }
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'office',
    officeIntroDone: true,
    sterlingTalked: false,
    selectedId: null,
    interactionState: 'idle',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#action-button')).toBeHidden()

  // Before Sterling talks: the open ledger and diary read as ordinary desk clutter.
  await clickChapter2Target(page, 'so.ledger')
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(OFFICE_LEDGER_LOOK)
  await expect(page.locator('#action-button')).toHaveText('Look')
  await pressKey(page, 'e')
  await expect(page.locator('#look-line')).toHaveText(OFFICE_LEDGER_LOOK)
  await clickChapter2Target(page, 'so.diary')
  await expect(page.locator('#look-line')).toHaveText(OFFICE_DIARY_LOOK)
  await expect(page.locator('#action-button')).toHaveText('Look')
  await pressKey(page, 'e')
  await expect(page.locator('#look-line')).toHaveText(OFFICE_DIARY_LOOK)
  if (!isMobile) {
    await clickChapter2Target(page, 'so.files')
    await expect(page.locator('#look-line')).toHaveText(OFFICE_FILES_LOOK)
    await expect(page.locator('#action-button')).toHaveText('Look')
    await pressKey(page, 'e')
    await expect(page.locator('#look-line')).toHaveText(OFFICE_FILES_LOOK)
    await clickChapter2Target(page, 'so.safe')
    await expect(page.locator('#look-line')).toHaveText(OFFICE_SAFE_LOOK)
    await expect(page.locator('#action-button')).toHaveText('Look')
    await pressKey(page, 'e')
    await expect(page.locator('#look-line')).toHaveText(OFFICE_SAFE_LOOK)
  }

  // Moretti in the office: he waits by the door until Sterling has talked.
  await clickChapter2Target(page, 'moretti')
  await expect(page.locator('#look-line')).toHaveText(OFFICE_MORETTI_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  await expectDialogue(
    page,
    'chapter2.office.moretti.wait',
    OFFICE_MORETTI_WAIT_LINE.node,
    OFFICE_MORETTI_WAIT_LINE.speaker,
    OFFICE_MORETTI_WAIT_LINE.line,
  )
  await pressKey(page, 'Space')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'office',
    officeIntroDone: true,
    selectedId: 'moretti',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // Sterling at his desk: smooth, then cornered by the side stairs and the trust.
  await clickChapter2Target(page, 'so.sterling')
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(OFFICE_STERLING_LOOK)
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  for (let i = 0; i < OFFICE_STERLING_TALK_LINES.length; i += 1) {
    const entry = OFFICE_STERLING_TALK_LINES[i]!
    await expectDialogue(page, 'chapter2.office.sterling.talk', entry.node, entry.speaker, entry.line)
    if (i === 0) {
      await expect(page.locator('.dialogue-hint')).toHaveText(isMobile ? /tap to continue/i : /space or f continue/i)
    }
    await pressKey(page, 'Space')
  }
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'office',
    officeIntroDone: true,
    sterlingTalked: true,
    selectedId: 'so.sterling',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#look-line')).toHaveText(OFFICE_STERLING_LOOK_TALKED)
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // Sterling again gives his wrap line.
  await pressKey(page, 'e')
  await expectDialogue(
    page,
    'chapter2.office.sterling.wrap',
    OFFICE_STERLING_WRAP_LINE.node,
    OFFICE_STERLING_WRAP_LINE.speaker,
    OFFICE_STERLING_WRAP_LINE.line,
  )
  await pressKey(page, 'Space')
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({
    phase: 'office',
    sterlingTalked: true,
    selectedId: 'so.sterling',
    interactionState: 'inRange',
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('#action-button')).toHaveText('Talk')

  // Look-only props around Sterling & Co., after Sterling's talk updates them.
  const officePropIds: Array<keyof typeof OFFICE_LOOK_PROPS_AFTER> = isMobile
    ? ['so.ledger', 'so.diary', 'so.safe', 'so.clock']
    : [
        'so.ledger',
        'so.diary',
        'so.files',
        'so.safe',
        'so.books',
        'so.certificates',
        'so.window',
        'so.coats',
        'so.clock',
      ]
  for (const id of officePropIds) {
    await clickChapter2Target(page, id)
    await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
    await expect(page.locator('#look-line')).toHaveText(OFFICE_LOOK_PROPS_AFTER[id])
    await expect(page.locator('#action-button')).toBeVisible()
    await expect(page.locator('#action-button')).toHaveText('Look')
    await pressKey(page, 'e')
    d = await getDiagnostics(page)
    expect(d.chapter2).toMatchObject({
      phase: 'office',
      officeIntroDone: true,
      sterlingTalked: true,
      selectedId: id,
      interactionState: 'inRange',
      dialogue: { active: false, graphId: null, nodeId: null },
    })
    await expect(page.locator('#look-line')).toHaveText(OFFICE_LOOK_PROPS_AFTER[id])
    await expect(page.locator('#action-button')).toHaveText('Look')
  }

  // Moretti has the next stop now: the bank on Fitzroy Street.
  await clickChapter2Target(page, 'moretti')
  await expect(page.locator('#look-line')).toHaveText(OFFICE_MORETTI_LOOK)
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await pressKey(page, 'e')
  for (const entry of OFFICE_MORETTI_WRAP_LINES) {
    await expectDialogue(page, 'chapter2.office.moretti.wrap', entry.node, entry.speaker, entry.line)
    await pressKey(page, 'Space')
  }
  // That is the end of the day. Monday starts by itself, and the save knows both.
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.chapter === 'chapter3', null, { timeout: 60_000 })
  const { chapter2: progress, chapter3: next, ...scenes } = await readSave(page)
  expect(scenes).toEqual(JSON.parse(savedAtStart!))
  expect(progress).toMatchObject({ place: 'office', progress: { phase: 'office', sterlingTalked: true, caseMade: true } })
  expect(next).toMatchObject({ place: 'station', progress: { phase: 'morning', reportRead: false } })
  d = await getDiagnostics(page)
  expect(d.chapter2).toBeNull()
  expect(d.complete).toBe(true)
  expect(d.completedSceneId).toBe('scene1')
  await expect(page.locator('#notebook-button')).toBeAttached()
  expect(errors).toEqual([])
})

// === Going about freely ===

const DAY = {
  phase: 'bar', stage: 2, introDone: true, openingDone: true, morningIntroDone: true, complaintRead: true, leadDone: true,
  barIntroDone: false, barmanTalked: false, lodgeIntroDone: false, rosieTalked: false, markTalked: false,
  officeKnown: false, officeIntroDone: false, sterlingTalked: false, caseMade: false,
}

/** Load the game with Chapter 2 part done, and carry on from the title. */
async function resume(page: Page, place: string, progress: Partial<Record<keyof typeof DAY, unknown>>): Promise<void> {
  const save = { version: 1, current: 'scene1', completed: ['scene1'], evidence: [], chapter2: { place, progress: { ...DAY, ...progress } } }
  await page.addInitScript(([key, value]) => {
    if (localStorage.getItem(key!) === null) localStorage.setItem(key!, value!)
  }, [SAVE_KEY, JSON.stringify(save)])
  await page.goto('/')
  await carryOn(page)
}

async function carryOn(page: Page): Promise<void> {
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 2)
  await stopAndPrepare(page)
  // Past the opening words.
  await page.keyboard.press('Escape')
  await expect(page.locator('.cards')).toHaveCount(0, { timeout: 20_000 })
  await expect(page.locator('.title-card')).toHaveCount(0, { timeout: 20_000 })
  await page.getByRole('button', { name: 'Continue Chapter 2' }).click()
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.chapter === 'chapter2', null, { timeout: 30_000 })
  await expect(page.locator('.chapter-picker')).toHaveCount(0)
  await expect(page.locator('.scene-fade')).not.toHaveClass(/is-out/, { timeout: 15_000 })
}

/** Walk to a point on this level, then report where he ended up. */
async function walkTo(page: Page, x: number, z: number): Promise<{ x: number; y: number; z: number }> {
  return page.evaluate(({ x, z }) => {
    const g = (window as WindowWithExtras).__GAME__
    const to = g.player.position.clone()
    to.x = x
    to.z = z
    g.routeQueue = g.buildRoute(to)
    const first = g.routeQueue.shift()
    g.player.moveTo(first.x, first.z)
    g.interactionState = 'walking'
    let elapsed = g.__testElapsed
    for (let i = 0; i < 1200 && g.interactionState === 'walking'; i += 1) g.update(0.05, (elapsed += 0.05))
    g.__testElapsed = elapsed
    const p = g.player.position
    return { x: p.x, y: p.y, z: p.z }
  }, { x, z })
}

test('Chapter 2: Miller can walk Fitzroy Street in any order, and people answer for it', async ({ page, isMobile }) => {
  test.setTimeout(240_000)
  await resume(page, 'street', {})
  await expect(page.locator('.c2-location')).toContainText('Fitzroy Street')
  await expect(page.locator('#notebook-button')).toBeHidden()
  if (isMobile) await expect(page.locator('.move-zone')).toBeVisible()

  // Yesterday's tape and constables have gone from the steps.
  expect(await page.evaluate(() => {
    const { props } = (window as WindowWithExtras).__GAME__.lodge
    return [props.tape.visible, props.uniforms.visible]
  })).toEqual([false, false])

  // Past Mahoney's and up the road to the lodge, before anyone has sent him.
  const steps = await walkTo(page, 0, -3.3)
  expect(Math.hypot(steps.x, steps.z + 3.3)).toBeLessThan(0.3)
  const hall = await walkTo(page, 0, 1.6)
  expect(hall.y).toBeCloseTo(0, 1)
  let d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({ indoors: 'lodge', lodgeIntroDone: false, dialogue: { active: false } })
  await expect(page.locator('.c2-location')).toContainText('Paradise Lodge')
  await clickChapter2Target(page, 'rosie')
  await pressKey(page, 'e')
  await expectDialogue(page, 'chapter2.lodge.rosie.early', 'line', 'Rosie', "Crystal's room's still taped off, Detective. Nothing's changed since yesterday.")
  await pressKey(page, 'Space')
  expect((await getDiagnostics(page)).chapter2?.rosieTalked).toBe(false)

  // Mark is not here yet.
  expect(await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    return g.registry.activeProxies(0).some((proxy: any) => proxy.userData.interactableId === 'pl.mark')
  })).toBe(false)

  // Moretti followed him in, and says where they should be.
  await tick(page, 120)
  d = await getDiagnostics(page)
  await clickChapter2Target(page, 'moretti')
  await pressKey(page, 'e')
  await expectDialogue(page, 'chapter2.moretti.barFirst', 'line', 'Moretti', "Mahoney's first, Detective. The barman might know who she was meeting.")
  await pressKey(page, 'Space')

  // Room 1A is sealed: he can walk right up to the tape and no further.
  const sealed = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.player.spawn(1.0, 3.45, 4.12, Math.PI / 2)
    g.player.moveTo(3, 4.12)
    let elapsed = g.__testElapsed
    for (let i = 0; i < 60; i += 1) g.update(0.05, (elapsed += 0.05))
    g.__testElapsed = elapsed
    return { x: g.player.position.x, y: g.player.position.y }
  })
  expect(sealed.y).toBeCloseTo(3.45, 1)
  expect(sealed.x).toBeLessThan(1.6)
})

test('Chapter 2: driving between places, and carrying on after closing the game', async ({ page }) => {
  test.setTimeout(240_000)
  await resume(page, 'street', { phase: 'lodge', barIntroDone: true, barmanTalked: true, lodgeIntroDone: true, rosieTalked: true })
  await expect(page.locator('.c2-goal')).toHaveText('Go to the Paradise Lodge')

  // The Commodore only goes where the case has got to.
  await clickChapter2Target(page, 'lodge.commodore')
  await expect(page.locator('#action-button')).toHaveText('Get in')
  await pressKey(page, 'e')
  await expect(page.locator('.c2-map')).toBeVisible()
  await expect(page.locator('.c2-trip')).toHaveCount(1)
  await expect(page.locator('#action-button')).toBeHidden()
  await pressKey(page, 'Escape')
  await expect(page.locator('.c2-map')).toBeHidden()
  await expect(page.locator('#action-button')).toHaveText('Get in')
  await pressKey(page, 'e')
  await page.getByRole('button', { name: 'St Kilda Police Station' }).click()
  await arrive(page, 'lodge')
  let d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({ place: 'station', dialogue: { active: false } })
  await expect(page.locator('.c2-goal')).toHaveText('Drive to Fitzroy Street')
  await clickChapter2Target(page, 'moretti')
  await pressKey(page, 'e')
  expect((await getDiagnostics(page)).chapter2?.dialogue.graphId).toBe('chapter2.moretti.lodgeNext')
  await pressKey(page, 'Space')

  // Close the game here and open it again.
  expect((await readSave(page)).chapter2).toMatchObject({ place: 'station', progress: { rosieTalked: true, markTalked: false } })
  await page.reload()
  await carryOn(page)
  d = await getDiagnostics(page)
  expect(d.chapter2).toMatchObject({ place: 'station', phase: 'lodge', rosieTalked: true, markTalked: false, dialogue: { active: false } })

  // Out of the door and back to the street, where Mark is still waiting.
  await clickChapter2Target(page, 'ps.door')
  await expect(page.locator('#action-button')).toHaveText('Leave')
  await pressKey(page, 'e')
  await page.getByRole('button', { name: 'Fitzroy Street' }).click()
  await arrive(page, 'lodge')
  expect((await getDiagnostics(page)).chapter2).toMatchObject({ place: 'street', indoors: null })
  await walkTo(page, 0, 1.6)
  await clickChapter2Target(page, 'pl.mark')
  await pressKey(page, 'e')
  expect((await getDiagnostics(page)).chapter2?.dialogue.graphId).toBe('chapter2.lodge.mark.talk')
})
