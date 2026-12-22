/** Captions and look lines for Chapter 4. */

const caption = (place: string, detail: string): string => `<span>${place}</span><span>${detail}</span>`

export const CAPTIONS = {
  office: caption('Sterling &amp; Co.', 'Acland Street &middot; 1 March 1994'),
  interview: caption('Interview room', 'St Kilda Police &middot; 1 March 1994'),
  room1a: caption('Room 1A', 'After midnight &middot; 2 March 1994'),
  street: caption('Fitzroy Street', 'Dawn &middot; 2 March 1994'),
  lodge: caption('Paradise Lodge', 'Fitzroy Street &middot; 2 March 1994'),
} as const

export const OFFICE = {
  moretti: 'Constable Moretti, with the warrant.',
  'so.ledger': "The trust ledger. It's been moved since Sunday.",
  'so.diary': "His desk diary. Today's page is blank.",
  'so.files': 'Filing cabinets. The gap where Crystal\'s file was is still there.',
  'so.books': 'Law reports along the wall. Sterling & Co., established 1968.',
  'so.certificates': 'Framed admissions on the wall. Edward Sterling, admitted 1971.',
  'so.window': 'A sash window over Acland Street. The cake shops are just opening.',
  'so.clock': 'A wall clock. Five to eight.',
  'so.door': "The door to the stairs. Nobody's leaving yet.",
  'so.deed': "Crystal's trust papers, tied in pink tape.",
  'so.birth': 'A birth certificate, folded small.',
} as const
export const STERLING = { before: 'Mr Sterling. He was in before you were.', after: 'Mr Sterling, standing very straight.' } as const
export const SAFE = { shut: 'The safe. Dial, wheel, and a deed box somewhere inside.', open: "The safe, open. The deed box has 'Crystal' on the label." } as const
export const COATS = { before: 'A coat stand by the door. Overcoat, hat and umbrella.', wanted: "Sterling's good overcoat. He'll need it where he's going.", after: 'The coat stand. Just the hat and the umbrella now.' } as const

export const INTERVIEW = {
  moretti: 'Constable Moretti, by the door.',
  'ir.sterling': "Mr Sterling. He hasn't touched his tea.",
  'ir.recorder': "Two decks, two tapes. One's for the court and one's for him.",
  'ir.mirror': "A mirror. There's nobody behind it this morning.",
  'ir.clock': "The clock's four minutes fast. It's always been four minutes fast.",
  'ir.notice': 'Two signs. Most people only read the second one.',
  'ir.chair': "A chair for his solicitor. He said he wouldn't be needing one.",
  'ir.radiator': 'A radiator, stone cold.',
  'ir.door': 'The door. It locks from the outside.',
  'ir.cup': "Tea, gone cold. No sugar. He'd asked twice about the sugar.",
} as const

export const ROOM_1A = {
  moretti: 'Constable Moretti, behind the door.',
  '1a.sash': "The sash, down and latched. The neon's still going outside.",
  '1a.wardrobe': 'The wardrobe. Four hangers, and nothing taped underneath.',
  '1a.drawer': "The dresser. You've had all the drawers out. Nothing.",
  '1a.magazines': 'Magazines. You shake each one by the spine. Nothing falls out.',
} as const
export const MARK = { before: "Mark. He's looking at the wall behind you.", after: 'Mark. He\'s looking at the floor.' } as const
export const MAP = { before: 'A street map over the bed. The top pins are rusty. The bottom two are new.', after: 'The street map, with the bottom corner hanging loose.' } as const

export const DAWN = {
  moretti: 'Constable Moretti. He could do with a shave.',
  rosie: 'Rosie, out on the footpath in her cardigan.',
  'lodge.commodore': 'The Commodore, with dew on the roof.',
  'lodge.desk': 'The reception desk. The rent book is shut.',
} as const
