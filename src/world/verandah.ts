import { Box3, DoubleSide, Group, Object3D } from 'three'
import { weatheredTimber } from '../materials/painted.ts'
import { EXTERIOR } from '../materials/palette.ts'
import { column, corrugated, laceMaterials, laceStrip } from './chapter1/outdoors.ts'
import type { WalkableRegion } from './collision.ts'
import { Piece, surface } from './detail.ts'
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

  const timber = surface('timber-dark', 1.1, { roughness: 0.7, relief: 0.6 })
  timber.color.setRGB(2.1, 1.8, 1.55)
  const boards = weatheredTimber()
  const cream = mat(0xd9cdb4, 0.8)
  const iron = mat(EXTERIOR.ironLace, 0.55, 0.4)
  const corrugate = mat(EXTERIOR.corrugate, 0.62, 0.35)
  corrugate.side = DoubleSide

  // === Deck ===

  // First-floor structure: hidden while Miller is on the ground storey so it
  // does not cover the rooms below, shown when he is upstairs.
  // Hardwood boards run out from the wall, over a solid soffit.
  tagStorey(slab(group, cream, INNER, OUTER, DECK - 0.12, DECK - 0.03, SIDE_Z0, SIDE_Z1), 1)
  tagStorey(slab(group, cream, RETURN_X0, INNER, DECK - 0.12, DECK - 0.03, RETURN_Z0, RETURN_Z1), 1)
  const decking = new Piece('verandah.boards', group)
  for (let z = SIDE_Z0; z < SIDE_Z1 - 0.02; z += 0.14) decking.box(boards, INNER, OUTER + 0.03, DECK - 0.03, DECK + 0.004, z + 0.004, Math.min(SIDE_Z1, z + 0.136), 0)
  for (let x = RETURN_X0; x < INNER - 0.02; x += 0.14) decking.box(boards, x + 0.004, Math.min(INNER, x + 0.136), DECK - 0.03, DECK + 0.004, RETURN_Z0 - 0.03, RETURN_Z1, 0)
  decking.bake({ storey: 1 })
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
    column(group, iron, x, z, DECK, EAVE, 1)
    column(group, iron, x, z, YARD, DECK - 0.12, 1)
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
   * Balustrade and frieze, cut out of a drawn pattern. Both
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

  const cast = laceMaterials(EXTERIOR.ironLace)
  const balustrade = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    alongZ: boolean,
  ): void => {
    const p = new Piece('lace.panel', lace)
    const mx = (x0 + x1) / 2
    const mz = (z0 + z1) / 2
    const a = alongZ ? ([mx, DECK + 0.1, z0] as const) : ([x0, DECK + 0.1, mz] as const)
    const b = alongZ ? ([mx, DECK + 0.1, z1] as const) : ([x1, DECK + 0.1, mz] as const)
    laceStrip(p, cast.panel, a, b, RAIL - 0.14, 0.42)
    const up = (at: readonly [number, number, number], y: number): readonly [number, number, number] => [at[0], y, at[2]]
    p.rod(iron, up(a, DECK + 0.09), up(b, DECK + 0.09), 0.018)
    p.box(timber, x0 - 0.012, x1 + 0.012, DECK + RAIL - 0.05, DECK + RAIL, z0 - 0.012, z1 + 0.012, 0.014, 3)
    p.bake({ storey: 1 })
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
  const frieze = (a: readonly [number, number, number], b: readonly [number, number, number]): void => {
    const p = new Piece('lace.frieze', lace)
    laceStrip(p, cast.frieze, a, b, 0.2, 0.4)
    p.rod(iron, [a[0], a[1] + 0.2, a[2]], [b[0], b[1] + 0.2, b[2]], 0.016)
    p.bake({ storey: 1 })
  }
  frieze([OUTER - 0.12, EAVE - 0.22, SIDE_Z0], [OUTER - 0.12, EAVE - 0.22, SIDE_Z1])
  frieze([RETURN_X0, EAVE - 0.22, RETURN_Z0 + 0.12], [OUTER - 0.12, EAVE - 0.22, RETURN_Z0 + 0.12])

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
  // Iron sheets on a boarded ceiling. The boards are what casts.
  const lid = (width: number, length: number, name: string): Object3D => {
    const p = new Piece(name, roof)
    p.box(cream, -width / 2, width / 2, -0.07, -0.02, -length / 2, length / 2, 0)
    p.add(corrugate, name === 'side-roof' ? corrugated(length, width).rotateY(Math.PI / 2) : corrugated(width, length))
    p.bake({ storey: 1 })
    return p.group
  }
  const sideRoof = lid(OUTER - INNER + 0.5, SIDE_Z1 - SIDE_Z0 + 0.3, 'side-roof')
  sideRoof.position.set((INNER + OUTER) / 2, ROOF - FALL / 2 + 0.05, (SIDE_Z0 + SIDE_Z1) / 2)
  sideRoof.rotation.z = -Math.atan2(FALL, OUTER - INNER)

  const returnRoof = lid(OUTER - RETURN_X0, RETURN_Z1 - RETURN_Z0 + 0.3, 'return-roof')
  returnRoof.position.set((RETURN_X0 + OUTER) / 2, ROOF - FALL / 2 + 0.03, (RETURN_Z0 + RETURN_Z1) / 2)
  returnRoof.rotation.x = -Math.atan2(FALL, RETURN_Z1 - RETURN_Z0)

  // === External stairs ===
  // Untagged, like the main stair: the external flight stays visible on the
  // ground storey cutaway too, so the yard reads as having a way up.

  const stairs = new Group()
  stairs.name = 'stairs'
  group.add(stairs)

  let flight = new Piece('stairs.treads', stairs)
  for (let n = 1; n <= TREADS; n += 1) {
    if (n % 3 === 0) {
      flight.bake()
      flight = new Piece('stairs.treads', stairs)
    }
    const top = DECK - n * RISE
    const x0 = STAIR_X0 + (n - 1) * GOING
    const x1 = x0 + GOING
    for (let i = 0; i < 2; i += 1) flight.box(boards, x0 - 0.015 + (i * (GOING + 0.02)) / 2, x0 - 0.019 + ((i + 1) * (GOING + 0.02)) / 2, top - 0.045, top, STAIR_Z0, STAIR_Z1, 0.008)
    // Riser, so the flight is not a run of floating boards.
    flight.box(timber, x0, x0 + 0.03, top - RISE, top - 0.045, STAIR_Z0 + 0.06, STAIR_Z1 - 0.06, 0)
    walk(floors, 'verandah', x0, x1, STAIR_Z0, STAIR_Z1, top)
  }

  flight.bake()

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

    const rail = new Piece('stairs.rail', stairs)
    const at = (t: number, lift: number): readonly [number, number, number] => [midX - run / 2 + run * t, midY + drop / 2 - drop * t + lift, z]
    rail.rod(timber, at(0, 0.94), at(1, 0.94), 0.034)
    rail.rod(iron, at(0, 0.12), at(1, 0.12), 0.012)
    for (let i = 0; i <= 24; i += 1) rail.rod(iron, at(i / 24, 0), at(i / 24, 0.93), 0.009)
    for (const t of [0, 1]) rail.turned(iron, at(t, 0)[0], at(t, -0.1)[1], z, [[0, 0], [0.045, 0], [0.045, 0.1], [0.032, 0.14], [0.032, 0.98], [0.05, 1.02], [0.05, 1.06], [0.03, 1.1], [0.044, 1.15], [0, 1.2]], 16)
    rail.bake()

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
