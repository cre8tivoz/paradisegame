/** Captions and look lines for Chapter 3. */

const caption = (place: string, detail: string): string => `<span>${place}</span><span>${detail}</span>`
const DATE = '28 February 1994'

export const CAPTIONS = {
  station: caption('St Kilda Police Station', DATE),
  bank: caption('Southern Savings Bank', `Fitzroy Street &middot; ${DATE}`),
  pier: caption('St Kilda Pier', `Sunset &middot; ${DATE}`),
  street: caption('Grey Street', `St Kilda &middot; ${DATE}`),
  bar: caption("Mahoney's Bar", `Grey Street &middot; ${DATE}`),
  lodge: caption('Paradise Lodge', `Grey Street &middot; ${DATE}`),
  room4: caption('Room 4', `Paradise Lodge &middot; ${DATE}`),
} as const

export const LOOK = {
  station: {
    moretti: 'Constable Moretti, at the next desk.',
    'ps.report': "The lab's report on the hammer.",
    'ps.terminal': 'The terminal. Moretti has run the print. No match.',
    'ps.window': 'A sash window. Monday, and the trams are full.',
    'ps.printer': 'A dot matrix printer, idle.',
    'ps.clock': 'A station clock. Ten past seven.',
  },
  bank: {
    moretti: 'Constable Moretti, by the door.',
    'bk.bench': 'Deposit slips, withdrawal slips, and pens on chains.',
    'bk.rates': "Term deposits. 'Your money, looked after.'",
    'bk.vault': 'The vault. Shut, and a lot newer than the building.',
    'bk.camera': "A security camera. The tape's wiped every Sunday.",
    'bk.clock': 'Four minutes past nine. She was here at ten past three.',
    'bk.seats': 'Vinyl seats under the window. Nobody waiting.',
    'bk.barrow': 'Mr Barrow, behind the counter.',
    'bk.account': 'A trust ledger, open at this month.',
    'bk.slips': 'A tray of withdrawal slips, each one numbered and timed.',
    'bk.calendar': 'A desk calendar. Monday, 28 February.',
  },
  pier: {
    moretti: 'Constable Moretti, keeping his distance.',
    'sk.rod': 'A rod against the rail, the line out past the piles.',
    'sk.tackle': 'A tackle box and a bucket. Two flathead.',
    'sk.kiosk': 'The kiosk. Shut for the night, with a light left on.',
    'sk.yachts': 'Yachts behind the breakwater. The boatshed is over that way.',
    'sk.city': 'The city, across the water.',
  },
} as const

/** The street, where the day is as it was except for these. */
export const BARMAN = 'The barman, wiping a glass.'
export const STREET_MORETTI = 'Constable Moretti, your offsider.'
export const CLOCK = { morning: 'The hall clock. Coming up to ten.', night: 'The hall clock. Twenty past nine.' } as const
export const FRONT_WINDOW = { morning: 'Lace curtains over the front window. A police car across the road.', night: 'Lace curtains over the front window. The neon has come on outside.' } as const
export const ROSIE = { morning: 'Rosie, behind the reception desk.', night: 'Rosie. She has been tidying the same three envelopes since you came in.', after: 'Rosie, sitting down for once.' } as const
export const CAR = { morning: 'The Commodore, parked out the front.', night: "The Commodore. You're not done here yet." } as const
export const KEYS = { before: "Pigeonholes for nine rooms. There's a spare for Room 4 on the hook.", after: 'Pigeonholes for nine rooms. The hook for Room 4 is empty.' } as const

export const ROOM_4 = {
  door: 'Room 4. Locked.',
  doorKey: "Room 4. Rosie's spare fits.",
  'r4.glass': 'A glass on the shelf over the basin. He had a drink before he went.',
  'r4.glass.done': 'The shelf over the basin. Moretti has bagged the glass.',
  'r4.bin': "A tin bin. There's blue card torn up in it.",
  'r4.bin.done': 'A tin bin. Tissues and an empty matchbook.',
  'r4.wardrobe': 'Empty. Three wire hangers, one still moving when the door opened.',
  'r4.bed': 'Made, and not slept in.',
  'r4.table': "Sunday's paper, open at the page about Crystal. The ashtray's full.",
  'r4.window': 'Straight down on the shed and the back gate.',
} as const

export const COAT = { before: "A woman's coat, folded over a stool.", after: "Crystal's coat. He's kept it dry." } as const
export const RAKOV = { before: 'Victor Rakov, with a line in the water.', after: 'Rakov. He has gone back to watching the line.' } as const
export const TELLER = { before: 'The teller. His badge says Neville.', after: 'Neville. He keeps looking at the card.' } as const
export const PAPERS = { 'bk.card': "A signature card. 'S. Sterling'.", 'bk.statement': "Crystal's statement, January and February." } as const
/** What Mr Barrow's own record adds to the counter once he has talked. */
export const RECORD = {
  barrow: 'Mr Barrow, writing up copies of the slips.',
  account:
    "Crystal's trust account. Three drawings of $1,500 to 'S. Sterling'. The balance of $410 went out on the 22nd, and the account was closed.",
  slips:
    "Crystal's last slip: $410 in cash, timed 3.10 p.m. on the 22nd, signed by Crystal. The three before are 'S. Sterling'.",
} as const
export const DOORS = { station: 'The door to the street. There is work to do here first.', stationOpen: 'The door to the street. The Commodore is out the front.', bank: 'The doors to Fitzroy Street.', pier: 'The gate, and the way back to the shore.' } as const
