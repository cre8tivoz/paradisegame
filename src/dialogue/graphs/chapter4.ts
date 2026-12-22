import type { DialogueGraph } from '../graph.ts'
import { type Line, run } from './run.ts'

/**
 * Chapter 4, "Two Pairs of Hands", Tuesday 1 March 1994 and the morning after.
 *
 * What comes out, in order: Mark is Sterling's son; Sterling carries his own
 * needles, and staged the room after his son rang him; and Mark, taken through
 * the night one step at a time, says why.
 */

// === Sterling & Co. ===

export const OFFICE_INTRO = run('chapter4.office.intro', [
  ['Moretti', "Magistrate signed it at seven, sir. She read it twice."],
  ['Miller', "Nobody's seen Mark?"],
  ['Moretti', 'Nobody. Trains, airport, nothing. He could be a hundred miles off.'],
  ['Miller', "He's got a ticket and five weeks to wait for it. He's close by."],
])

export const STERLING_WARRANT = run('chapter4.office.sterling.warrant', [
  ['Miller', 'Good morning, Mr Sterling. This is for you.'],
  ['Sterling', "I can see what it is. It covers client papers. You'll be sorry you asked for that."],
  ['Miller', 'It covers the safe.'],
  ['Sterling', 'And if I say I have forgotten the numbers?'],
  ['Moretti', "Then there's a bloke downstairs with a drill, sir. You'd be paying for the safe."],
  ['Sterling', 'Eleven, six, sixty-five.'],
])

export const STERLING_AFTER = run('chapter4.office.sterling.after', [['Sterling', "I'd like it noted that I have cooperated."]])
export const STERLING_FOUND = run('chapter4.office.sterling.found', [
  ['Sterling', "That box is a client's. The other paper is private."],
  ['Miller', "Then you shouldn't have kept them together."],
])
export const MORETTI_WARRANT = run('chapter4.moretti.warrant', [['Moretti', "You give it to him, sir. I want to watch."]])
export const MORETTI_SAFE = run('chapter4.moretti.safe', [['Moretti', "Eleven, six, sixty-five. Sounds like a birthday."]])
export const MORETTI_PAPERS = run('chapter4.moretti.papers', [['Moretti', "Her name's on the box. There's two things in it."]])
export const MORETTI_NAME = run('chapter4.moretti.name', [['Moretti', "S. M. Sterling. We've seen that somewhere, sir. It's in your notebook."]])

/** The birth certificate and the ticket have been put side by side. */
export const NAMED = run('chapter4.moretti.named', [
  ['Miller', 'Stephen Mark Sterling. Eleventh of June, 1965.'],
  ['Moretti', "He's got his own son's birthday on the safe."],
  ['Miller', "Mr Sterling, I'd like you to come down to the station. You'll want your coat."],
  ['Sterling', "I'll fetch it myself."],
  ['Miller', "No. I'll get it."],
])
export const MORETTI_COAT = run('chapter4.moretti.coat', [['Moretti', "Coat's on the stand, sir. He doesn't like you going near it."]])

export const OFFICE_WRAP = run('chapter4.moretti.officeWrap', [
  ['Moretti', "Good coat, little case. That's what Rakov said."],
  ['Miller', 'Count the loops.'],
  ['Moretti', 'Six. And five in it.'],
  ['Miller', "Bring him in. And bring Mark's statement, the one he gave us on Sunday. I want his father to see it."],
])

// === The interview room ===

export const INTERVIEW_INTRO = run('chapter4.interview.intro', [
  ['Moretti', 'Interview with Edward Sterling, Tuesday the first of March, ten thirty-six in the morning. Miller and Moretti present.'],
  ['Sterling', "I've sat on the other side of this table, Detective. I know what I have to answer and what I don't."],
])

export const INTERVIEW_OPEN = run('chapter4.interview.sterling.open', [
  ['Miller', 'Where were you at two on Saturday morning?'],
  ['Sterling', 'At home, in bed. Most men my age are.'],
  ['Miller', 'Anyone with you?'],
  ['Sterling', "I've lived alone since my wife died. I saw Crystal on the Tuesday, and I didn't see her again."],
])

/** What he says to each of the right papers. */
export const STERLING_RIGHT: readonly DialogueGraph[] = [
  run('chapter4.interview.sterling.right1', [
    ['Miller', "Two o'clock, the lane behind the lodge. A young man with his hair tied back opens the gate to an older one. Good coat, little case."],
    ['Sterling', 'And who saw that? Rakov? He has a record as long as this table.'],
    ['Miller', "He was waiting for her. He'd kept her safe since Tuesday."],
    ['Sterling', "A coat and a case, in the dark. You'd have to arrest half of Collins Street."],
  ]),
  run('chapter4.interview.sterling.right2', [
    ['Miller', "You're diabetic."],
    ['Sterling', "Since I was thirty. It isn't a crime."],
    ['Miller', 'Six loops and five syringes. The sixth was in her arm.'],
    ['Moretti', 'Lab says same maker, same size. And that tie was done up like a brief, with the ends tucked under.'],
    ['Sterling', '...'],
    ['Sterling', "She was already dead. I want that understood. I never laid a hand on that girl while she was alive."],
    ['Miller', 'So you were there.'],
    ['Sterling', "I was there. I went alone. I found her as she was, and I was frightened for the firm. There was nobody else in that room."],
    ['Miller', 'Who opened the gate for you?'],
    ['Sterling', 'It was open.'],
  ]),
  run('chapter4.interview.sterling.right3', [
    ['Miller', 'On Sunday we told you two people put you on the side stairs. Rosie was one.'],
    ['Sterling', 'I remember.'],
    ['Miller', "This is the other. 'An older bloke, blue shirt. Sterling. Her solicitor.' He gave us your name. We hadn't asked for it."],
    ['Sterling', 'Who did?'],
    ['Moretti', "He told us she was frightened of you. He said if you found out she was leaving, you'd make her pay."],
    ['Sterling', 'Show me who signed it.'],
    ['Miller', 'You know the writing.'],
    ['Sterling', '...'],
    ['Sterling', "I got out of bed for him. He rang at ten past two and said, Dad, I've hit her and she won't get up. I told him to go down and unbolt the gate."],
    ['Miller', 'And you brought the case.'],
    ['Sterling', "It's always in my coat. I thought if there was a needle, nobody would look any further. There was a photograph lying on its face. I saw it was Rakov, and I stood him up."],
    ['Miller', 'And the money?'],
    ['Sterling', "He owed people. I put him on the card and I looked the other way. I was going to make it good before her birthday."],
    ['Miller', 'Where is he, Mr Sterling?'],
    ['Sterling', "I don't know. He rang last night from a phone box. She told him she'd written it all down and hidden it in that room, and he can't find it in himself to leave without it."],
    ['Miller', 'When?'],
    ['Sterling', "Tonight. When your people have gone home. He's always called himself Mark, you know. His mother chose Mark."],
  ]),
]

export const INTERVIEW_AGAIN = run('chapter4.interview.sterling.again', [['Sterling', "I'll sign it. I'd like to read it first."]])
export const MORETTI_INTERVIEW = run('chapter4.moretti.interview', [['Moretti', "Tape's running, sir."]])
export const MORETTI_PRESS = run('chapter4.moretti.press', [['Moretti', "He's got an answer for everything. Show him something he can't talk round."]])
export const INTERVIEW_WRAP = run('chapter4.moretti.interviewWrap', [
  ['Moretti', "I'll get a car on every corner of that block."],
  ['Miller', "No. No cars. Put the tape back across her door and turn the lights off."],
  ['Moretti', "So he thinks it's empty."],
  ['Miller', "We'll wait inside."],
])

// === Room 1A ===

export const ROOM_INTRO = run('chapter4.room.intro', [
  ['Moretti', "Tape's back up on both doors. From the street there's nobody home."],
  ['Miller', "We've had this room apart once. We were looking for what he did. This time look for what she did."],
])
export const MORETTI_SEARCH = run('chapter4.moretti.search', [['Moretti', "If I wanted to hide something from him, I'd put it somewhere he looked at every day."]])

export const MARK_ENTERS = run('chapter4.room.mark.enters', [
  ['Miller', 'Morning, Mark. Or is it Stephen?'],
  ['Mark', 'The door was open.'],
  ['Moretti', 'It had tape across it.'],
  ['Mark', "She had a jacket of mine. I just came for my jacket."],
])

export const MARK_OPEN = run('chapter4.room.mark.open', [
  ['Miller', "Ten to two in the morning, up the back stairs. That's how you came in on Friday."],
  ['Mark', "I was in my room on Friday. Asleep. Ask Rosie."],
  ['Miller', "I'll tell you about Friday. You stop me when I get it wrong."],
])

export const MARK_RIGHT: readonly DialogueGraph[] = [
  run('chapter4.room.mark.right1', [
    ['Miller', "She was meant to meet you at three. She was at the bank instead. The teller put a card in front of her, and she knew the writing."],
    ['Mark', 'Lots of people write like that.'],
    ['Miller', "She'd watched you sign for your drinks at Mahoney's. She'd seen your page in the register. It was never her solicitor's hand. It was yours."],
  ]),
  run('chapter4.room.mark.right2', [
    ['Miller', "Three nights in a room over the boatshed. She had the bed and Victor Rakov had the floor."],
    ['Mark', 'She went to him?'],
    ['Miller', "She came back on Friday at ten, by the back way. She paid her rent and she packed a bag. She'd have been gone by the morning."],
    ['Mark', "She should've just talked to me."],
    ['Miller', 'She did, though. Didn\'t she.'],
  ]),
  run('chapter4.room.mark.right3', [
    ['Miller', "That's your thumb on the hammer. It's on the glass you left in Room 4 as well, with the same cut across it."],
    ['Mark', "I've used that hammer. I fixed a shelf for Rosie."],
    ['Miller', "Not that night you didn't. Your thumb's in the blood, Mark."],
    ['Mark', '...'],
  ]),
  run('chapter4.room.mark.right4', [
    ['Miller', "You rang your father. Then you went down and drew the bolt, and you held the gate for him."],
    ['Mark', "He told you that?"],
    ['Moretti', 'He told us most of it. He was all right until he heard what you said about him.'],
    ['Mark', "I had to say something. You were asking."],
    ['Miller', "He got out of bed for you, and you gave us his name before we'd asked for one."],
  ]),
  run('chapter4.room.mark.right5', [
    ['Miller', "She thought she was flying out with you on the sixth. She wrote it down. She couldn't wait."],
    ['Mark', 'We were. I loved her.'],
    ['Miller', 'One seat. One way.'],
    ['Mark', 'I was going to get hers.'],
    ['Miller', 'With what? You had it all.'],
    ['Mark', '...'],
    ['Mark', "She had her bag on the bed. She said she'd put it on a page, all of it, and she was taking it to you lot in the morning. I said we'd pay it back. She just kept folding things."],
    ['Mark', 'I only wanted her to stop.'],
    ['Miller', "The hammer lives at the shed. You went down the back stairs to get it. You had the whole way down and the whole way back up."],
    ['Mark', '...'],
    ['Moretti', "Stephen Mark Sterling, I'm arresting you for the murder of Crystal. Turn round for me."],
    ['Mark', 'What did it say? The page.'],
    ['Miller', "It said to ask you to write your name."],
  ]),
]

export const MARK_AGAIN = run('chapter4.room.mark.again', [['Mark', "I want to talk to my dad."]])
export const MORETTI_MARK = run('chapter4.moretti.mark', [['Moretti', "He's not going anywhere, sir. I've got the door."]])
export const MORETTI_STEPS = run('chapter4.moretti.steps', [['Moretti', "Take it in order. He's got a story for the whole night, but not for each bit of it."]])
export const ROOM_WRAP = run('chapter4.moretti.roomWrap', [
  ['Moretti', "I'll take him down the front way. There's a car coming."],
  ['Miller', 'Mind the third stair.'],
  ['Moretti', "And you, sir?"],
  ['Miller', "I'll shut the window."],
])

// === Fitzroy Street, first light ===

export const DAWN_INTRO = run('chapter4.dawn.intro', [['Moretti', "They're both in the cells, sir. I put them at opposite ends."]])

export const ROSIE_DAWN = run('chapter4.dawn.rosie.told', [
  ['Rosie', "I saw them bring him down. He used to carry my shopping in."],
  ['Miller', 'It was him and his father.'],
  ['Rosie', 'And that Rakov never did a thing.'],
  ['Miller', "He gave her his bed. He's still got her coat. He wants to know if there'll be a service."],
  ['Rosie', "There'll be a service. I've got eighty-five dollars towards it. You tell him he can come in by the front."],
  ['Miller', "I'll tell him."],
  ['Rosie', "It's light. I'll go and turn that sign off."],
])
export const ROSIE_LAST = run('chapter4.dawn.rosie.last', [['Rosie', "She always said she'd send me a postcard."]])
export const MORETTI_DAWN = run('chapter4.moretti.dawn', [['Moretti', "Somebody ought to tell Rosie, sir. I think it should be you."]])

export const LAST = run('chapter4.moretti.last', [
  ['Moretti', "Two pairs of hands. You said that on the Saturday."],
  ['Miller', "I didn't know whose."],
  ['Moretti', "That page of hers. She'd worked it out on her own, in three days, with nothing."],
  ['Miller', "She had. All we had to do was read it."],
  ['Moretti', 'Lift home?'],
  ['Miller', "I'll walk. Get that tape down, Constable. People live here."],
])

export const MORETTI_DONE = run('chapter4.moretti.done', [['Moretti', "I'll sit with Rosie a bit, sir. You go."]])

/** A single line back, for something that was not the right thing to show. */
export function pushback(who: 'Sterling' | 'Mark', line: string): DialogueGraph {
  return run(who === 'Sterling' ? 'chapter4.interview.sterling.wrong' : 'chapter4.room.mark.wrong', [[who, line]] satisfies readonly Line[])
}
