import { Box3, Group, Object3D } from 'three'
import { EXTERIOR, INTERIOR } from '../materials/palette.ts'
import type { WalkableRegion } from './collision.ts'
import { aabb, mat, raked, slab, tagStorey, walk } from './kit.ts'
import { VERANDAH_DECK, VERANDAH_DOOR } from './layout.ts'

/**
 * The verandah off room 1A, and the external stairs down to the yard.
 *
 * BRIEF.md: "A verandah runs off 1A with external stairs straight down to the
 * back yard." That sentence is the whole of scene 1's second half. Sterling and
 * Victor came up these stairs and in through the sash at 2am, and gate 4 is
 * Miller standing out here and clocking that they exist.
 *
 * ASSETS.md has the iron lace wrapping the corner, so the deck turns and runs a
 * few metres along the street front past 1A's other window before it stops.
 *
 * ## Where it sits
 *
 * The lodge's +X side, hard against room 1A's verandah wall at x = 6.3. The
 * deck is at first-floor level, so it is flush with 1A's floor and you walk
 * straight out. At the back end the outer balustrade opens and the flight runs
 * straight out sideways down to the yard, landing beside the shed.
 *
 * The sideways drop is what keeps the whole flight in view from the deck at
 * the default front-left camera: a flight running off the back of the deck
 * (or behind a deck-level landing) is hidden by the deck edge, the landing
 * and the east wall, while this run stands clear in the open yard strip on
 * screen-left.
 *
 * **The 3pm sun comes from this side, through this verandah, into 1A.** The
 * roof and the lace both stand between the sun and the sash, and neither may
 * take the beam off the bed. See CLAUDE.md before moving either.
 */

export interface Verandah {
  readonly group: Group
  readonly solids: Box3[]
  readonly floors: WalkableRegion[]
  readonly props: {
    readonly deck: Object3D
    readonly lace: Object3D
    readonly stairs: Object3D
    readonly roof: Object3D
  }
}

/** Deck level. Flush with the first floor, so 1A opens straight onto it. */
const DECK = VERANDAH_DECK

/**
 * Hard against 1A's outer wall face, and only 1.7 deep.
 *
 * Depth is a light budget, not a taste decision. Every metre out from the wall
 * costs 0.43 off the height the sun can still reach on that wall, so a generous
 * three metre verandah puts room 1A's sash almost entirely in shade. Measured
 * on the bed: 2.3 deep took the beam from 172 down to 98.
 */
const INNER = VERANDAH_DOOR.x + 0.07
const OUTER = 8.05

/** The side run, along the lodge's +X flank. */
const SIDE_Z0 = -2.2
const SIDE_Z1 = 7.2

/** The return round the corner. Stops clear of the neon board at x = 2.1. */
const RETURN_X0 = 2.35
const RETURN_Z0 = -2.2
const RETURN_Z1 = -0.45

/*
 * Balustrade height. Tops out below 1A's sill at 4.40, so its shadow lands on
 * the wall under the window and never inside the room.
 */
const RAIL = 1.02

/*
 * The roof, and the whole reason these numbers are fussed over.
 *
 * The sun runs at about 21 degrees, so it reaches the wall behind this roof at
 * whatever height the outer edge leaves it, less 0.43 for every metre of depth.
 * High eave, shallow verandah, minimal fall: the shade line then lands around
 * y = 5.5 on 1A's wall, and the sash is lit from its sill at 4.40 up to there.
 *
 * Drop the eave, deepen the verandah, or steepen the fall and you take the beam
 * off Crystal. Check it in the room, not on paper.
 */
const EAVE = 6.4
const ROOF = 6.6
const FALL = 0.12

/** Yard level. The stairs are the difference between this and the deck. */
const YARD = -0.15

/**
 * Fourteen risers down to the yard, thirteen of them treads. RISE stays under
 * `PLAYER.stepUp` (0.28) and GOING is tight enough that the sideways run from
 * the deck edge stops well inside the east fence at x = 12.54.
 */
const TREADS = 13
const RISE = (DECK - YARD) / (TREADS + 1)
const GOING = 0.24
const STAIR_X0 = OUTER
const STAIR_X1 = STAIR_X0 + TREADS * GOING
const STAIR_Z0 = 6.0
const STAIR_Z1 = SIDE_Z1

export function buildVerandah(): Verandah {
  const group = new Group()
  group.name = 'verandah'
  const solids: Box3[] = []
  const floors: WalkableRegion[] = []

  const timber = mat(INTERIOR.timberDark, 0.82)
  const boards = mat(EXTERIOR.renderStain, 0.9)
  const iron = mat(EXTERIOR.ironLace, 0.55, 0.4)
  const corrugate = mat(EXTERIOR.corrugate, 0.62, 0.35)

  // === Deck ===

  // First-floor structure: hidden while Miller is on the ground storey so it
  // does not cover the rooms below, shown when he is upstairs.
  tagStorey(slab(group, boards, INNER, OUTER, DECK - 0.12, DECK, SIDE_Z0, SIDE_Z1), 1)
  tagStorey(slab(group, boards, RETURN_X0, INNER, DECK - 0.12, DECK, RETURN_Z0, RETURN_Z1), 1)
  walk(floors, 'verandah', INNER, OUTER, SIDE_Z0, SIDE_Z1, DECK)
  walk(floors, 'verandah', RETURN_X0, INNER, RETURN_Z0, RETURN_Z1, DECK)

  /*
   * The threshold of 1A's verandah door, so the walkable set is continuous
   * through the doorway. VERANDAH_DOOR in layout.ts owns x = 6.3 and
   * z 0.6 to 1.5; room1a.ts cuts the same hole.
   */
  walk(floors, 'verandah', 6.2, INNER + 0.05, VERANDAH_DOOR.z0 - 0.05, VERANDAH_DOOR.z1 + 0.05, DECK)

  // Bearer under the deck edge, so it does not read as a floating slab.
  tagStorey(slab(group, timber, OUTER - 0.14, OUTER, DECK - 0.34, DECK - 0.12, SIDE_Z0, SIDE_Z1), 1)
  tagStorey(slab(group, timber, RETURN_X0, OUTER, DECK - 0.34, DECK - 0.12, RETURN_Z0, RETURN_Z0 + 0.14), 1)

  // === Posts ===
  // One run of posts carries the roof and, below the deck, the deck itself.

  const postAt = (x: number, z: number): void => {
    tagStorey(slab(group, timber, x - 0.07, x + 0.07, DECK, EAVE, z - 0.07, z + 0.07), 1)
    tagStorey(slab(group, timber, x - 0.08, x + 0.08, YARD, DECK - 0.12, z - 0.08, z + 0.08), 1)
    solids.push(aabb(x - 0.09, x + 0.09, YARD, EAVE, z - 0.09, z + 0.09))
  }

  /*
   * Set out so the gap between the posts at 0.2 and 2.7 is the one the beam
   * comes through. The sun runs 0.47 across for every 1 in, so a post throws
   * its shadow about 0.8 further along the wall than it stands, and 1A's sash
   * spans z 1.93 to 3.28. That rules out a post anywhere in z 1.05 to 2.6.
   * Moving one of these means checking where its shadow lands.
   */
  const sidePosts = [-2.1, 0.2, 2.7, 5.0, 7.05]
  for (const z of sidePosts) {
    postAt(OUTER - 0.12, z)
  }
  for (const x of [2.5, 4.4]) {
    postAt(x, RETURN_Z0 + 0.12)
  }

  // === Iron lace ===
  /*
   * Balustrade and frieze. Both are boxes standing in for cast lace, and both
   * cast shadow, which is the point of them: at 21 degrees the sun rakes
   * through here and lays the pattern out across the deck.
   *
   * The balustrade tops out at DECK + RAIL, which is below 1A's sill at 4.40,
   * so its shadow lands on the wall under the window and never in the room.
   * Raise it past the sill and it will start cutting the beam.
   */
  const lace = new Group()
  lace.name = 'lace'
  group.add(lace)

  const balustrade = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    alongZ: boolean,
  ): void => {
    tagStorey(slab(lace, iron, x0, x1, DECK + RAIL - 0.06, DECK + RAIL, z0, z1), 1)
    tagStorey(slab(lace, iron, x0, x1, DECK + 0.08, DECK + 0.14, z0, z1), 1)
    const from = alongZ ? z0 : x0
    const to = alongZ ? z1 : x1
    for (let at = from + 0.09; at < to - 0.05; at += 0.13) {
      if (alongZ) {
        tagStorey(slab(lace, iron, x0 + 0.01, x1 - 0.01, DECK + 0.14, DECK + RAIL - 0.06, at, at + 0.035), 1)
      } else {
        tagStorey(slab(lace, iron, at, at + 0.035, DECK + 0.14, DECK + RAIL - 0.06, z0 + 0.01, z1 - 0.01), 1)
      }
    }
    solids.push(aabb(x0 - 0.02, x1 + 0.02, DECK, DECK + RAIL, z0 - 0.02, z1 + 0.02))
  }

  // Outer edge of the side run, open at the back for the external stairs.
  balustrade(OUTER - 0.06, OUTER, SIDE_Z0, STAIR_Z0, true)
  // Outer edge of the return, and the end of it.
  balustrade(RETURN_X0, OUTER - 0.06, RETURN_Z0, RETURN_Z0 + 0.06, false)
  balustrade(RETURN_X0, RETURN_X0 + 0.06, RETURN_Z0, RETURN_Z1, true)
  // Back end of the side run, closing the far side of the stair opening.
  balustrade(INNER, OUTER, SIDE_Z1 - 0.06, SIDE_Z1, false)

  // Frieze under the eave, between the posts. Shallow, and tight up under the
  // roof: it hangs into the sun's path and every centimetre of it costs beam.
  for (const z of sidePosts) {
    tagStorey(slab(lace, iron, OUTER - 0.16, OUTER - 0.08, EAVE - 0.22, EAVE - 0.02, z + 0.08, z + 2.2), 1)
  }
  tagStorey(slab(lace, iron, RETURN_X0, OUTER - 0.16, EAVE - 0.22, EAVE - 0.02, RETURN_Z0 + 0.08, RETURN_Z0 + 0.16), 1)

  // === Roof ===
  /*
   * A skillion, falling away from the wall. It has to cast: a lid built without
   * it lets the sun straight through and lights whatever is under it from
   * above, in a slab that reads as a render fault.
   *
   * It also has to stay high. At 21 degrees the sun reaches about seven metres
   * in under this eave, so the sash still gets direct light; drop the eave and
   * the top of the window goes into shade first, then the beam.
   */
  // Negative, so the outer edge is the low one. Positive rotates it up into the
  // parapet and the verandah drains into the building.
  //
  // The two roof sheets sit in their own group so the game can hide them while
  // Miller is on the first floor: from the default camera the verandah roof
  // would otherwise cover Room 1A and the deck itself.
  const roof = new Group()
  roof.name = 'verandahRoof'
  group.add(roof)
  const sideRoof = raked(roof, corrugate, OUTER - INNER + 0.5, 0.14, SIDE_Z1 - SIDE_Z0 + 0.3)
  sideRoof.position.set((INNER + OUTER) / 2, ROOF - FALL / 2, (SIDE_Z0 + SIDE_Z1) / 2)
  sideRoof.rotation.z = -Math.atan2(FALL, OUTER - INNER)
  tagStorey(sideRoof, 1)

  const returnRoof = raked(roof, corrugate, OUTER - RETURN_X0, 0.14, RETURN_Z1 - RETURN_Z0 + 0.3)
  returnRoof.position.set((RETURN_X0 + OUTER) / 2, ROOF - FALL / 2 - 0.02, (RETURN_Z0 + RETURN_Z1) / 2)
  returnRoof.rotation.x = -Math.atan2(FALL, RETURN_Z1 - RETURN_Z0)
  tagStorey(returnRoof, 1)

  // === External stairs ===
  // Untagged, like the main stair: the external flight stays visible on the
  // ground storey cutaway too, so the yard reads as having a way up.

  const stairs = new Group()
  stairs.name = 'stairs'
  group.add(stairs)

  for (let n = 1; n <= TREADS; n += 1) {
    const top = DECK - n * RISE
    const x0 = STAIR_X0 + (n - 1) * GOING
    const x1 = x0 + GOING
    slab(stairs, timber, x0, x1, top - 0.06, top, STAIR_Z0, STAIR_Z1)
    // Riser, so the flight is not a run of floating boards.
    slab(stairs, timber, x0, x0 + 0.04, top - RISE, top - 0.06, STAIR_Z0, STAIR_Z1)
    walk(floors, 'verandah', x0, x1, STAIR_Z0, STAIR_Z1, top)
  }

  // Stringers and handrails down the open sides. Raked along X, so rotation
  // is about Z. The tall solids under the rails keep Miller on the flight.
  const run = (TREADS - 1) * GOING
  const drop = (TREADS - 1) * RISE
  const rake = Math.atan2(drop, run)
  const rakeLength = Math.hypot(run, drop)
  const midY = DECK - RISE - drop / 2
  const midX = STAIR_X0 + GOING / 2 + run / 2

  for (const z of [STAIR_Z0 + 0.04, STAIR_Z1 - 0.04]) {
    const stringer = raked(stairs, timber, rakeLength, 0.34, 0.08)
    stringer.position.set(midX, midY - 0.2, z)
    stringer.rotation.z = -rake

    const rail = raked(stairs, iron, rakeLength, 0.06, 0.06)
    rail.position.set(midX, midY + 0.94, z)
    rail.rotation.z = -rake

    solids.push(aabb(STAIR_X0, STAIR_X1, YARD, DECK + RAIL, z - 0.04, z + 0.04))
  }

  // Support posts under the flight, so it does not read as cantilevered.
  const undersideAt = (x: number): number => midY - 0.37 - (x - midX) * (drop / run)
  for (const x of [9.4, 10.6]) {
    const topY = undersideAt(x)
    for (const z of [STAIR_Z0 + 0.14, STAIR_Z1 - 0.14]) {
      slab(stairs, timber, x - 0.07, x + 0.07, YARD, topY, z - 0.07, z + 0.07)
      solids.push(aabb(x - 0.08, x + 0.08, YARD, topY, z - 0.08, z + 0.08))
    }
  }

  return {
    group,
    solids,
    floors,
    props: {
      deck: group,
      lace,
      stairs,
      roof,
    },
  }
}

/** Footprint of the external flight, shared with the interaction registry. */
export const VERANDAH_STAIRS = {
  x0: STAIR_X0,
  x1: STAIR_X1,
  z0: STAIR_Z0,
  z1: STAIR_Z1,
  topY: DECK,
  footY: YARD,
} as const

/** Where the stairs land, so the yard knows where to put the shed. */
export const STAIR_FOOT = {
  x: VERANDAH_STAIRS.x1,
  z: (VERANDAH_STAIRS.z0 + VERANDAH_STAIRS.z1) / 2,
  y: VERANDAH_STAIRS.footY,
} as const

/** Yard level, shared with the yard module. */
export const YARD_LEVEL = YARD
