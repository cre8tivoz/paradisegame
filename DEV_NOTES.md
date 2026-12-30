# The Paradise Lodge: development notes

**Status, 25 December 2026: complete and playable, start to finish. Parked for now.**
Everything is on `main`. The game is not live on a public site. Contains spoilers.

## What the game is

A browser detective game set in St Kilda, February to March 1994. Detective Graham Miller and Constable Joey Moretti investigate a death at the Paradise Lodge. It runs on phones and computers. Made with three.js, GSAP, TypeScript and Vite.

| Part | Where | State |
|---|---|---|
| Opening words | Two cards, then the title card | Done |
| Chapter 1 | The lodge: Room 1A, reception, parlour, yard | Approved |
| Chapter 2 | Police station, Mahoney's Bar, lodge, Sterling & Co. | Approved |
| Chapter 3 | Station, bank, St Kilda Pier, Room 4 | Built |
| Chapter 4 | Sterling's safe, interview room, Room 1A at night, dawn | Approved |
| Closing credits | "Credits" button on the ending | Done |

The full story and solution are in `STORY_PLAN.md`.

## What was done, 22 to 24 December 2026

- **Camera:** follows Miller. The dollhouse view is still there as the wide view.
- **Movement:** free walking in every chapter, with keys, clicks or taps.
- **People:** flat pictures replaced with 12 sculpted 3D people. Phones load lighter versions.
- **Chapter 1:** Room 1A and the scenery rebuilt, talking to Rosie fixed, police tape across the stairs fixed, phone controls improved.
- **Chapter 2:** bar, station and office rebuilt. Miller drives between places in any order. Progress is saved.
- **Chapters 3 and 4:** written and built, with comparing evidence and confronting people.
- **Opening and credits:** added, timed by the clock so a slow phone can't stretch them.
- **Phones:** the chapter list folds behind one "Chapters" button.

## What was done, 27 December 2026

- **Chapter 3 bank:** Mr Barrow, the branch manager, stands behind an ENQUIRIES bay in the Southern Savings Bank on Fitzroy Street. After the teller, he opens the bank's own trust ledger: three $1,500 drawings signed "S. Sterling", then $410 in cash on the 22nd that closed the account. The ledger, a tray of numbered slips and a desk calendar sit on the counter. Mr Barrow is the 12th sculpted 3D person.
- **Save:** `barrowTalked` is a new Chapter 3 progress field. Chapter 3 saves made before it are dropped.

## What was done, 28 and 29 December 2026

- **Dollhouse view:** walls between the camera and Miller now glide down to a knee-high stub with a solid cut top, and glide back up when they're out of the way. Doors, windows, stairs and wall hangings are cut with the wall they belong to. The house is sliced level at the ceiling of the floor he's on. Lamp shades that hang in front of his face fade.
- **More of the lodge:** the rooms you could only see into as empty boxes are now furnished.
- **All 12 people rebuilt:** each has their own bone structure, real eyes with lids and lashes, hair combed lock by lock, pores, stubble and age lines. Clothes have proper collars, folds and weave. Necks, shoulders, hands and shoes are in better proportion.
- **Eyes:** people blink, glance about, and look at whoever they're with before their head turns.
- **How the detail works:** the models carry shape and colour. The fine detail is drawn by `src/characters/surface.ts`, so it stays sharp up close and isn't downloaded. Phones load lighter `-lite` models.

## Decisions to keep

- **Streets:** the lodge and Mahoney's Bar are on **Grey Street**. The bank (Southern Savings) is on **Fitzroy Street**.
- **Writing:** Australian English, contractions, no em dashes in dialogue, nothing explained to the player.
- **Wrong answers** get a pushback, never a dead end.
- **Sound** is made in code. There are no recordings.
- **3D people and places** are made in code. No outside 3D tools or models.
- **Pictures** in `public/textures/` are Envato assets and images generated in Nano Banana (confirmed by the owner). Which picture came from which was not recorded.
- **Credits order:** pictures, sound, built with, 3D design (Claudia & Camillo & Claude), designed by Slopicelli Andronis at Witchdaddy Labs for Bad Character Books.

## Where things are

| Looking for | File or folder |
|---|---|
| Opening and credits words | `src/ui/credits.ts` (shown by `src/ui/cards.ts`) |
| The game itself | `src/game/Game.ts` |
| Chapters 2, 3, 4 | `src/chapter2/`, `src/chapter3/`, `src/chapter4/` |
| Conversations | `src/dialogue/graphs/` |
| Places | `src/world/` |
| Camera | `src/systems/iso-camera.ts` |
| Sound | `src/audio/` |
| Saved progress | `src/core/save.ts` (kept in the player's browser) |
| How the people are sculpted | `scripts/characters/`, output in `public/models/` |
| What skin, hair, eyes and cloth look like | `src/characters/surface.ts` |
| How the house is cut away | `src/systems/cutaway.ts`, `src/systems/section.ts` |
| Old flat pictures | `superseded/` |

## Commands

| To | Run |
|---|---|
| Play it locally | `npm run dev` |
| Build it | `npm run build` |
| Rebuild the 3D people | `npm run build:characters` |
| Check everything | `npm run test:local` |

Add `?start=chapter2`, `chapter3` or `chapter4` to the address to jump to a chapter.

## Tests

Checks run at desktop and phone sizes. The first full run after the 28 and 29 December work found three faults at both sizes: feet hovering slightly mid-step, the police tape hanging a millimetre low over Miller, and lights that stopped flickering when the wall they're on was cut. All three were in the new work and are fixed. The final full run passed: 108 of 108. The phone checks are simulated, so they don't replace a real phone.

## Still to do

1. Play start to finish on a real phone and note anything that feels off.
2. Decide if and where it goes live.
3. Optional tidy-up: `public/env/balcony_2k.hdr` (6.8 MB) and the `lil-gui` package aren't used by the game.

## Older documents

`RESCUE_PLAN.md` and `PHASE_0_BASELINE.md` are history from the first Chapter 1 rescue.
