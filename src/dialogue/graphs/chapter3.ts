import type { DialogueGraph } from '../graph.ts'
import { run, strand } from './run.ts'

/**
 * Chapter 3, "The Money", Monday 28 February 1994.
 *
 * What Miller learns, in order: the hammer print is nobody's on file; Crystal
 * went to the bank on Tuesday and knew the handwriting on the card, while Mr
 * Barrow's own ledger shows the trust drained and the account closed; the same
 * hand signed for Room 4; Rakov hid her for three nights and saw a young man
 * let an older one in by the back gate; Rosie was paid twice; and the glass in
 * Room 4 carries the thumb from the hammer.
 */

// === The station, Monday morning ===

export const INTRO = run('chapter3.intro', [
  ['Moretti', "Morning, sir. Hammer's back from the lab. The report's on your desk."],
  ['Miller', 'And Rakov?'],
  ['Moretti', 'Nobody at his last address. Nobody surprised, either.'],
])

export const MORETTI_WAIT = run('chapter3.moretti.wait', [['Moretti', "Report's on your desk, sir. I had a look. You'll want to sit down."]])

export const MORETTI_LEAD = run('chapter3.moretti.lead', [
  ['Miller', "It isn't Rakov's thumb."],
  ['Moretti', "No, sir. And it's not on file. Whoever swung that hammer has never been charged with anything."],
  ['Miller', "The needle was wiped. So was the photo frame. The hammer wasn't."],
  ['Moretti', 'Maybe he ran out of time.'],
  ['Miller', "Or there were two of them. One was careful and one wasn't."],
  ['Moretti', 'Sterling strikes me as careful.'],
  ['Miller', "He does. Let's see how careful he's been with her money. The bank's open."],
])

export const MORETTI_BANK_NEXT = run('chapter3.moretti.bankNext', [['Moretti', "Southern Savings, on Fitzroy Street. That's where he kept her trust."]])
export const MORETTI_BARROW_NEXT = run('chapter3.moretti.barrowNext', [['Moretti', "The manager's at the end of the counter, sir. Mr Barrow."]])

// === The bank ===

export const BANK_INTRO = run('chapter3.bank.intro', [
  ['Moretti', 'One teller on. He says he remembers her.'],
  ['Moretti', "The manager's behind the counter too. Mr Barrow."],
])

export const TELLER_TALK: DialogueGraph = {
  id: 'chapter3.bank.teller.talk',
  start: 'hello',
  nodes: {
    ...strand('hello', [
      ['Neville', "You're here about Crystal. I saw the paper on Sunday. I've not stopped thinking about it."],
      ['Miller', 'When was she last in?'],
      ['Neville', "Tuesday. Ten past three. She came in fast and she'd been running. She wanted to take the lot out."],
      ['Miller', 'How much was the lot?'],
      ['Neville', 'She thought about five thousand. There was four hundred and ten.'],
    ]),
    hello5: {
      id: 'hello5',
      speaker: 'Neville',
      line: 'She thought about five thousand. There was four hundred and ten.',
      choices: [
        { id: 'who', label: 'Who had been taking it?', next: 'who' },
        { id: 'how', label: 'How did she take that?', next: 'how' },
      ],
    },
    ...strand('who', [
      ['Neville', "Three withdrawals since January, fifteen hundred each. Signed 'S. Sterling'. Her solicitor's office sent the card over after New Year. It was all in order."],
      ['Miller', 'Did she see the card?'],
    ], 'card'),
    ...strand('how', [
      ['Neville', "She didn't yell. She went quiet. She asked who, and I told her. 'S. Sterling', three times since January, fifteen hundred a go."],
      ['Miller', 'Her solicitor.'],
      ['Neville', "That's what I said. She said, show me the card."],
    ], 'card'),
    ...strand('card', [
      ['Neville', "She looked at that signature for a good minute. Then she said, 'I know that writing.' And she walked out."],
      ['Miller', 'Not the name. The writing.'],
      ['Neville', "That's what she said. I'd have thought she'd know her own solicitor's hand."],
      ['Miller', 'Anything else go out of that account?'],
      ['Neville', "Only what she took herself. Eighty-five dollars every Friday, in cash. For her rent, she said."],
      ['Neville', "I'll put the card and the statement on the counter for you."],
      ['Neville', "Mr Barrow's the manager, at the end of the counter. He keeps the bank's own record."],
    ]),
  },
}

export const TELLER_AGAIN = run('chapter3.bank.teller.again', [['Neville', "Take your time with them. 'I know that writing.' That's all she said."]])
export const TELLER_DONE = run('chapter3.bank.teller.done', [['Neville', "She always had the right money ready. She was good like that. I hope you get him."]])

// === Mr Barrow, branch manager ===

/** Before Neville has talked: the manager sends Miller back to the counter. */
export const BARROW_WAIT = run('chapter3.bank.barrow.wait', [
  ['Barrow', 'Good morning. Mr Barrow, branch manager. Speak to Neville first. He served her on the Tuesday.'],
])

/** The bank's own record: the numbered slips, the closing and the card. */
export const BARROW_TALK: DialogueGraph = {
  id: 'chapter3.bank.barrow.talk',
  start: 'open',
  nodes: strand('open', [
    ['Barrow', 'Good morning. Mr Barrow, branch manager. What can I do for you?'],
    ['Moretti', "Police. Detective Miller and Constable Moretti. We're here about a trust account."],
    ['Miller', "Crystal. Her late mother's trust. The trustee is Edward Sterling, of Sterling and Company."],
    ['Barrow', 'Yes. We heard the news. A shocking thing. The account is one of ours.'],
    ['Miller', "We have Mr Sterling's trust ledger. The February statements are missing from his file."],
    ['Barrow', 'Missing? The bank keeps its own record. Every withdrawal is on a numbered slip.'],
    ['Barrow', "Three drawings since January. Fifteen hundred dollars each. Cash, over the counter, signed 'S. Sterling'."],
    ['Miller', 'Is that the last of them?'],
    ['Barrow', 'No. Here is one more. Tuesday the twenty-second. The slip is timed ten past three.'],
    ['Moretti', 'What was taken?'],
    ['Barrow', 'The balance. Four hundred and ten dollars, in cash. It left nil. The account was closed the next morning.'],
    ['Miller', 'Who signed for that one?'],
    ['Barrow', 'The account holder. That was Crystal herself. The other three were drawn on the card.'],
    ['Miller', "'S. Sterling'. Mr Sterling's name is Edward."],
    ['Barrow', "I couldn't say as to that. The card says 'S. Sterling', and the card is what we go by."],
    ['Miller', 'And his ledger stops at the fifteenth. Three drawings, nothing more.'],
    ['Barrow', 'Then his ledger is one entry short. Ours has the twenty-second.'],
    ['Miller', "We'll need copies of the slips and the account record, Mr Barrow."],
    ['Barrow', "I'll have them ready for you. Ten minutes, with my name on them."],
  ]),
}

export const BARROW_WRAP = run('chapter3.bank.barrow.wrap', [['Barrow', "The copies are nearly done. I'll put my name to them."]])

export const MORETTI_BANK_WAIT = run('chapter3.moretti.bankWait', [['Moretti', "Go ahead, sir. I'll keep the queue back."]])
export const MORETTI_PAPERS = run('chapter3.moretti.papers', [['Moretti', "The card and the statement are on the counter, sir. Neville put them out for us."]])
export const MORETTI_COMPARE = run('chapter3.moretti.compare', [
  ['Moretti', "She knew the writing. So she'd seen it somewhere else."],
  ['Miller', "So have I. It'll be in the notebook."],
])

/** The card against the register. */
export const HAND = run('chapter3.moretti.hand', [
  ['Miller', "Look at the card. Now the lodge's register, Room 4."],
  ['Moretti', "That's the same hand. That's Mark."],
  ['Miller', "He signed 'S. Sterling' for her money and 'M.' for his bed. She was going to fly out with him."],
  ['Moretti', "And she worked it out standing at that counter. I've had a car outside the lodge since yesterday, sir. He hasn't come out the front."],
  ['Miller', "Leave him there. I want to know where she went when she walked out of here. She had three days left."],
  ['Moretti', "The desk rang through. Rakov's been seen fishing off St Kilda Pier. Most evenings."],
  ['Miller', "Then that's where we'll be."],
])

export const MORETTI_PIER_NEXT = run('chapter3.moretti.pierNext', [['Moretti', "St Kilda Pier, sir. He'll be there when the sun goes down."]])

// === Around the lodge and the bar by day ===

export const ROSIE_DAY = run('chapter3.lodge.rosie.day', [["Rosie", "Mark's upstairs, Detective. He's not been down. There's been a police car out the front since yesterday, and I've had two rooms cancel."]])
export const BARMAN_DAY = run('chapter3.bar.barman.day', [["Barman", "I've told you all I know, mate. I'd have said more to her, if I'd known."]])

// === St Kilda Pier, dusk ===

export const PIER_INTRO = run('chapter3.pier.intro', [
  ['Moretti', "That's him. Down the end, with the rod."],
  ['Miller', "Hang back a bit. He's had enough uniforms in his life."],
])

export const RAKOV_TALK: DialogueGraph = {
  id: 'chapter3.pier.rakov.talk',
  start: 'hello',
  nodes: {
    ...strand('hello', [
      ['Rakov', "You're the one from the lodge. Took you long enough."],
      ['Miller', "You knew we'd come."],
      ['Rakov', "I've got a record and she had my photo by the bed. Where would you have looked second?"],
    ]),
    hello3: {
      id: 'hello3',
      speaker: 'Rakov',
      line: "I've got a record and she had my photo by the bed. Where would you have looked second?",
      choices: [
        { id: 'hammer', label: "That isn't your thumb on the hammer.", next: 'hammer' },
        { id: 'arm', label: 'You twisted her arm last August.', next: 'arm' },
      ],
    },
    ...strand('hammer', [
      ['Rakov', "No. It isn't. You're the first copper who ever checked before he asked."],
    ], 'when'),
    ...strand('arm', [
      ['Rakov', "I did. I was drunk, and I've been sorry every day since. I stopped the drink. She came down here in November and told me she'd noticed."],
    ], 'when'),
    ...strand('when', [
      ['Miller', 'When did you see her last?'],
      ['Rakov', "She turned up Tuesday night with a handbag and nothing else. I've got a room over the boatshed. She had the bed and I had the floor. Three nights."],
      ['Miller', 'Who was she hiding from?'],
      ['Rakov', "She wouldn't say. She said it was better I didn't know. She said she'd been stupid about somebody."],
      ['Rakov', "Friday she wanted to go back. She owed Rosie for the week, and she wouldn't leave owing. Then her things, then a bus. I was to wait in the back lane at two."],
      ['Miller', 'And you waited.'],
      ['Rakov', "I waited. I heard a bang. Then another one. Then nothing for a while. Then the bolt on the gate."],
      ['Miller', 'Who opened it?'],
      ['Rakov', "Young bloke. Hair tied back. He let an older man in from the lane. Good coat, little case, like a doctor's. He walked in like he'd been rung up."],
      ['Miller', "You didn't go in."],
      ['Rakov', "No. A man with my record, over that fence, at two in the morning. I went home. I'll have that for the rest of my life."],
      ['Miller', 'Would you know them again?'],
      ['Rakov', "The young one I've seen buying her lunch. The older one, you put me in a room with him and I'll tell you."],
      ['Rakov', "That's her coat there. She left it so she'd have to come back for it."],
    ]),
  },
}

export const RAKOV_AGAIN = run('chapter3.pier.rakov.again', [['Rakov', "I'm here every night. I'm not going anywhere. You come and get me when you want it signed."]])

export const MORETTI_PIER_WAIT = run('chapter3.moretti.pierWait', [['Moretti', "He hasn't run, sir. I'd have put money on him running."]])

export const PIER_WRAP = run('chapter3.moretti.pierWrap', [
  ['Moretti', 'Two bangs, then the bolt. Rosie said two bangs as well.'],
  ['Miller', "She did. She never said Crystal had come back on Friday to pay her."],
  ['Moretti', "She said Crystal paid every Friday. And the rent book says Sterling paid by the month."],
  ['Miller', "So somebody's rent was paid twice. Let's go and ask her."],
])

// === The lodge, night ===

export const LODGE_INTRO = run('chapter3.lodge.intro', [['Moretti', "The lad in the car says nobody's come out the front all day, sir."]])

export const ROSIE_NIGHT = run('chapter3.lodge.rosie.night', [
  ['Miller', "Where's Mark, Rosie?"],
  ['Rosie', "Gone out. Six o'clock, with his bag. Not past your car. Out the back, by the bins."],
  ['Miller', 'Is his room paid up?'],
  ['Rosie', "Till Friday. He took his key with him."],
  ['Miller', 'Did Crystal come back here on Friday night?'],
  ['Rosie', "No. I told you. I hadn't laid eyes on her since the Tuesday."],
  ['Miller', 'So who paid her rent last week?'],
  ['Rosie', "Mr Sterling did. It comes from his account every month. It's in the book."],
])

export const ROSIE_WRONG_BOOK = run('chapter3.lodge.rosie.wrongBook', [['Rosie', "That's my own book, Detective. I know what's in it."]])
export const ROSIE_WRONG = run('chapter3.lodge.rosie.wrong', [['Rosie', "I don't see what that's got to do with me."]])

export const ROSIE_RIGHT = run('chapter3.lodge.rosie.right', [
  ['Miller', "Eighty-five dollars, in cash, every Friday. She told the bank it was for her rent."],
  ['Rosie', "She told them that, did she."],
  ['Miller', "And Sterling paid you for the same room. Every month, regular as clockwork."],
  ['Rosie', "She didn't know he was paying. I should've told her. It was the roof one month and the hot water the next, and then it was just what I did."],
  ['Miller', 'Friday, Rosie.'],
  ['Rosie', "She came in the back way. Ten at night. She put the eighty-five on the desk, same as ever, and said she'd be gone by morning. She thanked me. I took it."],
  ['Miller', "You heard two bangs over your head and you didn't say she was up there."],
  ['Rosie', "If I'd said she was here, I'd have had to say why. I've thought of nothing else."],
  ['Miller', 'I need to see Room 4.'],
  ['Rosie', "Spare's on the hook. Take it. Top of the stairs, down the back."],
])

export const ROSIE_AFTER = run('chapter3.lodge.rosie.after', [['Rosie', "I'll sign whatever you need me to sign. I've got her eighty-five dollars in an envelope. I can't spend it."]])
export const BARMAN_NIGHT = run('chapter3.bar.barman.night', [["Barman", "Your bloke with the ponytail? Not tonight. He still owes me for Tuesday."]])

export const MORETTI_ROSIE_FIRST = run('chapter3.moretti.rosieFirst', [['Moretti', "She's at the desk, sir."]])
export const MORETTI_CONFRONT = run('chapter3.moretti.confront', [['Moretti', "She's holding on to something. I'd show her a piece of paper and see what she does."]])
export const MORETTI_ROOM_NEXT = run('chapter3.moretti.roomNext', [['Moretti', "Room 4's upstairs, down the back. After you, sir."]])

export const ROOM_INTRO = run('chapter3.room.intro', [
  ['Moretti', "Cleaned out. He's not coming back for the soap."],
  ['Miller', "He left in a hurry. Look for what he forgot."],
])

export const MORETTI_SEARCH = run('chapter3.moretti.search', [['Moretti', "I'll take the drawers, sir. You take the rest."]])
export const MORETTI_GLASS = run('chapter3.moretti.glass', [['Moretti', "It's a good clear thumb, sir. You've got the lab's one in your notebook."]])

/** The glass against the hammer. The end of the chapter. */
export const WRAP = run('chapter3.moretti.wrap', [
  ['Moretti', "Same thumb. Same cut across it."],
  ['Miller', 'Mark swung the hammer.'],
  ['Moretti', "And the ticket's for one. S. M. Sterling. He's not a client, is he, sir."],
  ['Miller', "Stephen, or Simon, and M for Mark. The old bloke at the gate had a good coat and a little case. He walked in like he'd been rung up."],
  ['Moretti', "Because he had been. You'd ring your father."],
  ['Miller', "One of them hit her and one of them tidied up. Put the call out for Mark. Airport, trains, everything."],
  ['Moretti', 'And Sterling?'],
  ['Miller', "Acland Street, first thing. I want to see what's in that safe."],
])

export const MORETTI_DONE = run('chapter3.moretti.done', [['Moretti', "Call's gone out, sir. Every car in the city's got his description."]])
