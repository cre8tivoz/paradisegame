import {
  AdditiveBlending,
  Box3,
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
  PointLight,
} from 'three'
import { Character } from '../characters/character.ts'
import { EXTERIOR } from '../materials/palette.ts'
import { neonPlate } from '../materials/textures.ts'
import { buildCommodore } from './chapter1/car.ts'
import type { WalkableRegion } from './collision.ts'
import { dressFacade } from './chapter1/facade.ts'
import { armchairPiece, coffeeTable, curtains, dressRooms, glassAshtray, hallClutter, keyRackPiece, kitchenFittings, lodgeMaterials, openDiary, openLedger, parlourClutter, payPhone, pendant, receptionClutter, receptionDesk, stairFlight, standardLampPiece, televisionSet } from './chapter1/groundFloor.ts'
import { asScenery } from './chapter1/outdoors.ts'
import { panelDoor } from './chapter1/joinery.ts'
import { spareRooms, underStairs } from './chapter1/spareRooms.ts'
import { buildRoom4, ROOM_4_WINDOW, type Room4 } from './chapter3/room4.ts'
import { buildStreet, type Street } from './chapter1/street.ts'
import { BAR_ROW, buildBar, type Bar } from './chapter2/bar.ts'
import { hallClock, nextDay } from './chapter2/next-day.ts'
import { Piece, surface } from './detail.ts'
import { aabb, ceiling, elevation, floor, mat, slab, tagStorey, walk, wall } from './kit.ts'
import {
  FIRST_CEILING,
  FIRST_FLOOR,
  FIRST_WINDOW,
  HALL_X0,
  HALL_X1,
  PARAPET_LEVEL,
  ROOM_1A_DOOR,
  VERANDAH_DOOR,
} from './layout.ts'

export { FIRST_WINDOW } from './layout.ts'

/**
 * The Paradise Lodge: the approach and the ground floor, plus the staircase and
 * the first-floor hall that room 1A opens off.
 *
 * BRIEF.md cold open: marble steps, neon sign, in through the front door,
 * parlour to the left, reception to the right, central staircase, turn right
 * at the top to 1A. This is the route in and the route back down, so it is
 * built as one piece of geometry rather than a room at a time.
 *
 * Kit primitives against the locked palette, like room 1A. Everything here is
 * scaffolding until modelled pieces land.
 *
 * ## Plan
 *
 * -Z is the street. +X is the side the verandah wraps onto, which is where 1A's
 * sash looks and where the 3pm sun comes from.
 *
 * ```
 *              x -6.5          -1.7   0   1.7          +6.4
 *   z = -1.75   .. footpath, marble steps, police tape ..
 *   z =  0      +---------------+------+---------------+
 *               |               |      |               |
 *               |    PARLOUR    | HALL |   RECEPTION   |
 *   z =  5.0    +---------------+      +---------------+
 *                               | STAIR| passage
 *   z = 10.5                    +------+
 * ```
 *
 * The flight climbs the -X half of the hall toward the back, so the passage
 * runs beside it rather than under it, and the stairwell above is open on that
 * side. At the top you turn around, walk back toward the street, and 1A is the
 * first door on the right.
 */

export interface Lodge {
  readonly group: Group
  /** Temporary kit interior, detached once the Blender-authored Unit A loads. */
  /** The two on the tape. */
  readonly constables: readonly Character[]
  readonly interiorVisuals: Group
  readonly solids: Box3[]
  readonly floors: WalkableRegion[]
  /** On the footpath, facing the steps. Where the cold open will start. */
  readonly spawn: Vector3
  readonly spawnYaw: number
  readonly street: Street
  readonly bar: Bar
  readonly room4: Room4
  readonly props: {
    readonly frontDoor: Object3D
    readonly neon: Object3D
    readonly tape: Object3D
    readonly steps: Object3D
    readonly stairs: Object3D
    readonly desk: Object3D
    readonly keyRack: Object3D
    readonly ledger: Object3D
    readonly phone: Object3D
    readonly ashtray: Object3D
    readonly armchair: Object3D
    readonly parlourTable: Object3D
    readonly diary: Object3D
    readonly television: Object3D
    readonly standardLamp: Object3D
    readonly commodore: Object3D
    readonly uniforms: Object3D
    readonly kitchenSink: Object3D
    readonly kitchenStove: Object3D
    readonly kitchenTable: Object3D
    readonly kitchenFridge: Object3D
    readonly backDoor: Object3D
    readonly hallClock: Object3D
    readonly register: Object3D
    readonly suitcase: Object3D
  }
  /** Chapter 2: the tape and the constables have gone from the street, and 1A is sealed. */
  setNextDay(on: boolean): void
  /** Chapter 3, after dark: lamps lit, the street in shadow, Room 4 ready to be let into. */
  setNight(on: boolean): void
  /** Chapter 4, waiting in 1A with the lamp off. `lamp` puts it on; `entered` is the verandah tape torn through. */
  setVigil(on: boolean, lamp?: boolean, entered?: boolean): void
  /** Chapter 4, dawn: the constables go and the tape comes down off the steps. */
  setTapeDown(down: boolean): void
  /** Somebody turns the sign off at the switch. It stutters first. */
  setSign(on: boolean): void
  /** What the hall clock says. */
  setClock(hours: number, minutes: number): void
  /** One tube in the sign is crook. Called once a frame with elapsed and delta seconds. */
  update(elapsed: number, delta: number, playerPos: Vector3): void
  /** Offset the neon flicker clock for deterministic seeded captures. */
  setFlickerPhase(phase: number): void
}

// --- Plan ---

/**
 * The flight, and the stairwell open above it, sit in x < STAIR_EDGE. The
 * passage runs beside it in the rest of the hall, which is what stops the route
 * to the foot of the stairs going underneath them.
 */
const STAIR_EDGE = -0.3
const STAIR_X0 = -1.7

const FRONT = -0.1
const BACK = 10.5
/** Back of the parlour and reception. The stair hall carries on past it. */
const ROOM_BACK = 5.05

const LEFT = -6.5
const RIGHT = 6.4

// --- Section ---

const GROUND = 0
const CEIL_GROUND = 3.2
const FIRST = FIRST_FLOOR
const CEIL_FIRST = FIRST_CEILING
const PARAPET = PARAPET_LEVEL

/** Footpath. The marble steps are the difference between this and the floor. */
const PATH = -0.72
const ROAD = -0.85

const INT = 0.14

const DOOR_H = 2.15
const OPENING_W = 1.15

/** Outward normals for facade-mounted pieces, so they cull with their wall. */
const FRONT_NORMAL = new Vector3(0, 0, -1)
const BACK_NORMAL = new Vector3(0, 0, 1)

// --- Staircase ---

/**
 * Eighteen risers to the first floor, seventeen of them treads. The last riser
 * steps onto the landing.
 *
 * `RISE` has to stay under `PLAYER.stepUp` or the flight becomes a wall, and
 * over half of `PLAYER.stepDown` or coming down skips a tread.
 */
const TREADS = 17
const RISE = FIRST / 18
const GOING = 0.28
const STAIR_Z0 = 5.2
const STAIR_Z1 = STAIR_Z0 + TREADS * GOING

// --- Kitchen ---

/**
 * The kitchen fills the back of the ground floor behind reception, from the
 * hall passage wall to the right-hand exterior wall. The back door opens onto
 * the yard, so Miller can come in from the shed after the back gate.
 */
const KITCHEN_X0 = HALL_X1
const KITCHEN_X1 = RIGHT
const KITCHEN_Z0 = ROOM_BACK
const KITCHEN_Z1 = BACK
/** Doorway from the hall passage into the kitchen. */
const KITCHEN_DOOR = { z0: 6.55, z1: 7.7 } as const
/** Doorway in the rear wall, out to the yard. */
const BACK_DOOR = { x0: 4.55, x1: 5.55 } as const

export function buildLodge(): Lodge {
  const group = new Group()
  group.name = 'lodge'
  const solids: Box3[] = []
  const floors: WalkableRegion[] = []

  const m = lodgeMaterials()
  const { timber } = m
  const render = surface('render-cream', 3.2, { roughness: 0.94, relief: 0.8 })
  const stain = mat(EXTERIOR.renderStain, 0.96)
  const marble = surface('marble-step', 1.7, { roughness: 0.5, relief: 0.2, color: 0xe6e2da })
  const iron = mat(EXTERIOR.ironLace, 0.55, 0.4)
  const nicotine = m.hallPaper
  const carpet = surface('carpet-brown', 1.2, { roughness: 1, relief: 2.5 })
  const boards = surface('floorboards-oak', [1.9, 1.9], { roughness: 0.46, relief: 0.6, color: 0xa58a6a })

  // === The street ===

  const street = buildStreet(group, solids)
  walk(floors, 'bitumen', -30, 20, -24, -1.45, ROAD)

  walk(floors, 'bitumen', -27.5, 13.8, -3.95, -1.4, PATH)
  // Right up to the front of the bar.
  walk(floors, 'bitumen', ...BAR_ROW, -1.5, -0.45, PATH)

  const bar = buildBar(group, solids, floors, m)

  // === Marble steps ===
  // Four risers from the footpath to the threshold.

  const steps = new Group()
  steps.name = 'steps'
  group.add(steps)
  const treads = new Piece('treads', steps)
  for (let i = 0; i < 4; i += 1) {
    // Highest against the wall, stepping down toward the footpath.
    const top = GROUND - i * ((GROUND - PATH) / 4)
    const z1 = FRONT - 0.35 - i * 0.35
    const z0 = z1 - 0.35
    treads.box(marble, -1.7, 1.7, top - 0.4, top - 0.045, z0 + 0.02, z1, 0.004, 1)
    treads.box(marble, -1.7, 1.7, top - 0.05, top, z0 - 0.015, z1, 0.018, 4)
    walk(floors, 'marble', -1.65, 1.65, z0, z1, top)
  }
  treads.bake()
  // Cheek walls either side, so the flight reads as a flight.
  wall(group, solids, marble, -2.05, -1.68, PATH - 0.1, GROUND + 0.55, -1.75, FRONT - 0.35, new Vector3(1, 0, 0), 0)
  wall(group, solids, marble, 1.68, 2.05, PATH - 0.1, GROUND + 0.55, -1.75, FRONT - 0.35, new Vector3(-1, 0, 0), 0)

  // === Police tape ===
  // Strung post to post along the footpath, and across the foot of the steps
  // until the constables lift that length over Miller's head.

  const tape = new Group()
  tape.name = 'tape'
  group.add(tape)

  const tapeMat = policeTape()
  const TAPE_Y = PATH + 0.98
  const TAPE_Z = -2.41
  const spans = [
    [-4.6, -0.95],
    [0.95, 4.6],
  ] as const
  for (const [x0, x1] of spans) {
    const span = new Mesh(new PlaneGeometry(1, 1, 24, 1), tapeMat)
    hangTape(span.geometry, new Vector3(x0, TAPE_Y, TAPE_Z), new Vector3(x1, TAPE_Y, TAPE_Z), 0.07)
    span.castShadow = true
    tape.add(span)
  }
  const gate = new Mesh(new PlaneGeometry(1, 1, 24, 1), tapeMat)
  gate.name = 'tape-gate'
  gate.castShadow = true
  gate.frustumCulled = false
  tape.add(gate)
  const gateEnds = [new Vector3(-0.95, TAPE_Y, TAPE_Z), new Vector3(0.95, TAPE_Y, TAPE_Z)] as const
  hangTape(gate.geometry, gateEnds[0], gateEnds[1], 0.05)

  const posts = new Piece('tape-posts', tape)
  for (const px of [-4.6, -0.95, 0.95, 4.6]) {
    posts.turned(iron, px, PATH, -2.365, [[0, 0], [0.15, 0], [0.15, 0.02], [0.04, 0.045], [0.022, 0.07], [0.022, 1.08], [0.034, 1.09], [0.034, 1.13], [0, 1.15]], 16)
  }
  posts.bake()

  // === Exterior shell ===
  // Rendered Victorian, sun-bleached, damp rising up the front.

  /*
   * Front elevation. Built as piers between openings rather than as three
   * boxes, because a facade with only a door in it reads as a wall with a hole,
   * not a house.
   *
   * The ground-floor windows are real openings: the sun comes from the front
   * right, so they are the only daylight the parlour and reception get, and
   * without them both rooms are lit by fill alone and go flat.
   */
  const frontZ0 = FRONT - 0.35
  const frontZ1 = FRONT - 0.1
  const SILL = 0.95
  const HEAD = 2.75

  /*
   * The first-floor opening is room 1A's street window. It sits inside the
   * head over the reception window, which is why the elevation is built by
   * scanline and not as piers: openings here stack as well as sit side by side.
   *
   * FIRST_WINDOW lives in layout.ts so lodge.ts, room1a.ts and verandah.ts use
   * the same hole. This is the hole in the outside wall; Room 1A lines it.
   */

  /*
   * Three bays and a centred entrance. The upstairs windows sit directly over
   * the downstairs ones, because they are meant to be the same house twice and
   * a facade where they do not line up reads as a mistake before it reads as
   * anything else.
   */
  const BAYS = [-5.9, -3.6, 2.55] as const
  const BAY_WIDTH = 1.1

  const openings = [
    { x0: BAYS[0], x1: BAYS[0] + BAY_WIDTH, y0: SILL, y1: HEAD, glazed: true },
    { x0: BAYS[1], x1: BAYS[1] + BAY_WIDTH, y0: SILL, y1: HEAD, glazed: true },
    { x0: -0.62, x1: 0.62, y0: PATH - 0.4, y1: DOOR_H, glazed: false },
    { x0: BAYS[2], x1: BAYS[2] + BAY_WIDTH, y0: SILL, y1: HEAD, glazed: true },
  ] as const

  // Ground storey: door and three windows. First storey: 1A's sash only.
  elevation(group, solids, render, LEFT - 0.25, RIGHT + 0.25, PATH - 0.4, FIRST, frontZ0, frontZ1, openings, 0, new Vector3(0, 0, -1))
  elevation(group, solids, render, LEFT - 0.25, RIGHT + 0.25, FIRST, PARAPET, frontZ0, frontZ1, [FIRST_WINDOW], 1, new Vector3(0, 0, -1))

  // Rising damp. Unlit-flat would be wrong; it is a stain on render.
  tagStorey(
    slab(group, stain, LEFT - 0.25, RIGHT + 0.25, PATH - 0.4, PATH + 0.72, frontZ0 - 0.01, frontZ0),
    0,
    'wall',
    FRONT_NORMAL,
  )

  /*
   * Glass, not board. Same trap as room 1A's sash: a solid pane makes the
   * window an opaque black rectangle and, worse, a shadow caster, so the room
   * behind it gets nothing.
   */
  const glass = new MeshBasicMaterial({
    color: 0xf6efe0,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  })

  for (const o of openings) {
    if (!o.glazed) {
      continue
    }
    const mid = (o.y0 + o.y1) / 2
    const pane = new Mesh(new BoxGeometry(o.x1 - o.x0 - 0.1, o.y1 - o.y0 - 0.08, 0.012), glass)
    pane.position.set((o.x0 + o.x1) / 2, mid, frontZ1 - 0.06)
    group.add(pane)
    tagStorey(pane, 0, 'wall', FRONT_NORMAL)
    // Meeting rail and stiles, so the joinery still reads through clear glass.
    tagStorey(slab(group, timber, o.x0 + 0.05, o.x1 - 0.05, mid - 0.03, mid + 0.03, frontZ1 - 0.09, frontZ1 - 0.03), 0, 'wall', FRONT_NORMAL)
    tagStorey(slab(group, timber, o.x0, o.x0 + 0.06, o.y0, o.y1, frontZ1 - 0.09, frontZ1 - 0.03), 0, 'wall', FRONT_NORMAL)
    tagStorey(slab(group, timber, o.x1 - 0.06, o.x1, o.y0, o.y1, frontZ1 - 0.09, frontZ1 - 0.03), 0, 'wall', FRONT_NORMAL)
    // Sill, proud of the render.
    tagStorey(slab(group, marble, o.x0 - 0.12, o.x1 + 0.12, o.y0 - 0.09, o.y0, frontZ0 - 0.08, frontZ1), 0, 'wall', FRONT_NORMAL)
    curtains(group, m, o.x0, o.x1, o.y0, o.y1, FRONT + 0.02, FRONT_NORMAL)
  }

  /*
   * The other two first-floor windows are applied, not cut. At 3pm an unlit
   * upstairs room photographs as a black rectangle from the street, which is
   * exactly what these are, so there is nothing behind them worth a hole.
   *
   * 1A's is the real one, and it only gets a surround here.
   */
  for (const x0 of BAYS) {
    const x1 = x0 + BAY_WIDTH
    const cut = x0 === FIRST_WINDOW.x0
    tagStorey(slab(group, marble, x0 - 0.12, x1 + 0.12, FIRST_WINDOW.y0 - 0.1, FIRST_WINDOW.y0, frontZ0 - 0.16, frontZ0), 1, 'wall', FRONT_NORMAL)
    tagStorey(slab(group, timber, x0 - 0.09, x0, FIRST_WINDOW.y0, FIRST_WINDOW.y1, frontZ0 - 0.08, frontZ0), 1, 'wall', FRONT_NORMAL)
    tagStorey(slab(group, timber, x1, x1 + 0.09, FIRST_WINDOW.y0, FIRST_WINDOW.y1, frontZ0 - 0.08, frontZ0), 1, 'wall', FRONT_NORMAL)
    tagStorey(slab(group, timber, x0 - 0.09, x1 + 0.09, FIRST_WINDOW.y1, FIRST_WINDOW.y1 + 0.1, frontZ0 - 0.08, frontZ0), 1, 'wall', FRONT_NORMAL)
    if (!cut) {
      tagStorey(slab(group, mat(0x2a2620, 0.35, 0.1), x0, x1, FIRST_WINDOW.y0, FIRST_WINDOW.y1, frontZ0 - 0.02, frontZ0), 1, 'wall', FRONT_NORMAL)
    }
  }

  dressFacade(group, m.timber, { left: LEFT - 0.25, right: RIGHT + 0.25, first: FIRST, parapet: PARAPET, bays: BAYS, bayWidth: BAY_WIDTH, sill: SILL, head: HEAD })

  // Sides and back. The right side stops short of 1A's sash: that opening is in
  // room 1A's own wall, and doubling it here would brick the window up.
  // LEFT wall: split into ground (0) and first (1) storeys
  wall(group, solids, render, LEFT - 0.25, LEFT, PATH - 0.4, FIRST, frontZ0, BACK + 0.25, new Vector3(-1, 0, 0), 0)
  wall(group, solids, render, LEFT - 0.25, LEFT, FIRST, PARAPET, frontZ0, BACK + 0.25, new Vector3(-1, 0, 0), 1)
  // RIGHT wall lower: ground storey
  wall(group, solids, render, RIGHT, RIGHT + 0.25, PATH - 0.4, FIRST, frontZ0, BACK + 0.25, new Vector3(1, 0, 0), 0)
  // RIGHT wall stair side: first storey
  wall(group, solids, render, RIGHT, RIGHT + 0.25, FIRST, PARAPET, STAIR_Z0, BACK + 0.25, new Vector3(1, 0, 0), 1)
  // RIGHT wall front side: first storey
  wall(group, solids, render, RIGHT, RIGHT + 0.25, CEIL_FIRST, PARAPET, frontZ0, STAIR_Z0, new Vector3(1, 0, 0), 1)
  // BACK wall: split into ground (0) and first (1). The ground storey has the
  // kitchen's back door cut through it at BACK_DOOR.
  wall(group, solids, render, LEFT - 0.25, BACK_DOOR.x0, PATH - 0.4, FIRST, BACK, BACK + 0.25, BACK_NORMAL, 0)
  wall(group, solids, render, BACK_DOOR.x1, RIGHT + 0.25, PATH - 0.4, FIRST, BACK, BACK + 0.25, BACK_NORMAL, 0)
  wall(group, solids, render, BACK_DOOR.x0, BACK_DOOR.x1, PATH - 0.4, GROUND, BACK, BACK + 0.25, BACK_NORMAL, 0)
  wall(group, solids, render, BACK_DOOR.x0, BACK_DOOR.x1, GROUND + DOOR_H, FIRST, BACK, BACK + 0.25, BACK_NORMAL, 0)
  // The first storey has Room 4's window in it.
  const back = ROOM_4_WINDOW
  wall(group, solids, render, LEFT - 0.25, back.x0, FIRST, PARAPET, BACK, BACK + 0.25, BACK_NORMAL, 1)
  wall(group, solids, render, back.x1, RIGHT + 0.25, FIRST, PARAPET, BACK, BACK + 0.25, BACK_NORMAL, 1)
  wall(group, solids, render, back.x0, back.x1, FIRST, back.y0, BACK, BACK + 0.25, BACK_NORMAL, 1)
  wall(group, solids, render, back.x0, back.x1, back.y1, PARAPET, BACK, BACK + 0.25, BACK_NORMAL, 1)

  /*
   * Rear elevation. Applied windows, not cut.
   *
   * The yard looks straight at this wall and a blank thirteen metre slab is the
   * biggest thing in it. The one real opening is the kitchen back door, which
   * is how Miller comes back inside from the yard. The windows stay applied.
   */
  for (const x0 of [-5.0, -1.6, 3.2]) {
    const x1 = x0 + BAY_WIDTH
    const rows: ReadonlyArray<readonly [number, number, 0 | 1]> = [
      [SILL, HEAD, 0],
      [FIRST_WINDOW.y0, FIRST_WINDOW.y1, 1],
    ]
    for (const [y0, y1, storey] of rows) {
      tagStorey(slab(group, timber, x0 - 0.09, x1 + 0.09, y0 - 0.09, y1 + 0.1, BACK + 0.25, BACK + 0.33), storey, 'wall', BACK_NORMAL)
      tagStorey(slab(group, mat(0x2a2620, 0.35, 0.1), x0, x1, y0, y1, BACK + 0.33, BACK + 0.35), storey, 'wall', BACK_NORMAL)
      tagStorey(slab(group, marble, x0 - 0.14, x1 + 0.14, y0 - 0.18, y0 - 0.09, BACK + 0.25, BACK + 0.39), storey, 'wall', BACK_NORMAL)
    }
  }

  // Roof lid. Has to cast, or the sun comes straight through it and lights the
  // first-floor hall from above in a slab that reads as a render fault.
  ceiling(group, render, LEFT - 0.25, RIGHT + 0.25, PARAPET - 0.2, PARAPET, frontZ0, BACK + 0.25, 1)

  // Footings, so there is no gap under the walls when one fades.
  const footing = mat(0x3a332b, 1)
  const base = new Group()
  base.name = 'footings'
  group.add(base)
  slab(base, footing, LEFT - 0.24, RIGHT + 0.24, PATH - 0.1, -0.005, FRONT - 0.34, FRONT + 0.01)
  slab(base, footing, LEFT - 0.24, RIGHT + 0.24, PATH - 0.1, -0.005, BACK - 0.01, BACK + 0.24)
  slab(base, footing, LEFT - 0.24, LEFT + 0.01, PATH - 0.1, -0.005, FRONT, BACK)
  slab(base, footing, RIGHT - 0.01, RIGHT + 0.24, PATH - 0.1, -0.005, FRONT, BACK)
  asScenery(base)

  // === Neon ===
  // Two lines over the entrance. Unlit, because a tube is a light source, not a
  // lit surface, and at 3pm it is barely winning against the sun anyway.
  // Letterforms want a texture; these are the tubes they will be bent into.

  const neon = new Group()
  neon.name = 'neon'
  group.add(neon)
  // 3:2 plate from the authored PNGs. Board is tall enough to carry it.
  tagStorey(
    slab(neon, mat(EXTERIOR.signBoard, 0.85), -2.15, 2.15, 3.35, 5.15, frontZ0 - 0.16, frontZ0 - 0.02),
    1,
    'wall',
    FRONT_NORMAL,
  )
  const neonTexA = neonPlate('neon-sign')
  const neonTexB = neonPlate('neon-sign-2')
  const neonMat = new MeshBasicMaterial({
    map: neonTexA,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
  })
  const neonPlateMesh = new Mesh(new PlaneGeometry(4.05, 2.7), neonMat)
  neonPlateMesh.position.set(0, 4.25, frontZ0 - 0.2)
  // Turned to face the street.
  neonPlateMesh.rotation.y = Math.PI
  neon.add(neonPlateMesh)
  tagStorey(neonPlateMesh, 1, 'wall', FRONT_NORMAL)

  // === Front door ===

  const frontDoor = new Group()
  frontDoor.name = 'frontDoor'
  frontDoor.position.set(-0.58, GROUND, frontZ1)
  frontDoor.rotation.y = -1.85
  const leaf = new Piece('front-door-leaf', frontDoor)
  panelDoor(leaf, m.timberWarm, m.brass, 1.14, DOOR_H, m.glass)
  leaf.bake({ storey: 0, wall: FRONT_NORMAL })
  group.add(frontDoor)
  // Threshold, so the doorway is not a hole in the floor plan.
  walk(floors, 'marble', -0.6, 0.6, frontZ0, FRONT + 0.1, GROUND)

  // === Ground floor ===

  const interiorStart = group.children.length

  floor(group, carpet, LEFT, RIGHT, GROUND - 0.1, GROUND, FRONT, BACK, 0).receiveShadow = true
  walk(floors, 'carpet', HALL_X0, HALL_X1, FRONT - 0.2, STAIR_Z0 + 0.05, GROUND)
  walk(floors, 'carpet', STAIR_EDGE - 0.05, HALL_X1, STAIR_Z0 + 0.05, BACK, GROUND)
  walk(floors, 'carpet', LEFT, HALL_X0 + 0.15, FRONT, ROOM_BACK, GROUND)
  walk(floors, 'floorboard', HALL_X1 - 0.15, RIGHT, FRONT, ROOM_BACK, GROUND)

  // Reception is boards, not runner.
  floor(group, boards, HALL_X1, RIGHT, GROUND - 0.09, GROUND + 0.005, FRONT, ROOM_BACK, 0)

  // Hall walls, one opening each into the parlour and reception.
  for (const side of [-1, 1] as const) {
    const x1 = side < 0 ? HALL_X0 + INT : HALL_X1
    const x0 = x1 - INT
    // Outward from the hall: left wall faces -X, right wall faces +X, so the
    // near hall wall culls when the camera is on the reception side.
    const normal = new Vector3(side, 0, 0)
    // Ground storey hall walls
    wall(group, solids, nicotine, x0, x1, GROUND, CEIL_GROUND, FRONT - 0.2, 1.9, normal, 0)
    wall(group, solids, nicotine, x0, x1, GROUND, CEIL_GROUND, 1.9 + OPENING_W, ROOM_BACK + INT, normal, 0)
    wall(group, solids, nicotine, x0, x1, DOOR_H, CEIL_GROUND, 1.9, 1.9 + OPENING_W, normal, 0)
  }

  // Backs of the parlour and reception.
  wall(group, solids, nicotine, LEFT, HALL_X0 + INT, GROUND, CEIL_GROUND, ROOM_BACK, ROOM_BACK + INT, new Vector3(0, 0, 1), 0)
  wall(group, solids, nicotine, HALL_X1 - INT, RIGHT, GROUND, CEIL_GROUND, ROOM_BACK, ROOM_BACK + INT, BACK_NORMAL, 0)

  // Ground-floor ceiling over the rooms and the front of the hall. Casts, for
  // the same reason the roof does.
  ceiling(group, nicotine, LEFT, RIGHT, CEIL_GROUND, CEIL_GROUND + 0.09, FRONT, ROOM_BACK + INT, 0)

  dressRooms(group, m, openings)

  // === Kitchen ===
  // Back of the ground floor, behind reception. The back door opens onto the
  // yard, so Miller can come in from the shed after the back gate.

  const kitchenFloorMat = surface('floorboards-oak', [1.9, 1.9], { roughness: 0.5, relief: 0.6, color: 0xc9b79c })
  const kitchenWall = m.painted

  floor(group, kitchenFloorMat, KITCHEN_X0, KITCHEN_X1, GROUND - 0.09, GROUND + 0.005, KITCHEN_Z0, KITCHEN_Z1, 0).receiveShadow = true
  walk(floors, 'floorboard', KITCHEN_X0, KITCHEN_X1, KITCHEN_Z0, KITCHEN_Z1, GROUND)
  ceiling(group, nicotine, KITCHEN_X0 - INT, KITCHEN_X1, CEIL_GROUND, CEIL_GROUND + 0.09, KITCHEN_Z0, KITCHEN_Z1, 0)

  // Hall-side wall, with the doorway from the passage.
  wall(group, solids, kitchenWall, HALL_X1 - INT, HALL_X1, GROUND, CEIL_GROUND, KITCHEN_Z0 + INT, KITCHEN_DOOR.z0, new Vector3(1, 0, 0), 0)
  wall(group, solids, kitchenWall, HALL_X1 - INT, HALL_X1, GROUND, CEIL_GROUND, KITCHEN_DOOR.z1, KITCHEN_Z1, new Vector3(1, 0, 0), 0)
  wall(group, solids, kitchenWall, HALL_X1 - INT, HALL_X1, GROUND + DOOR_H, CEIL_GROUND, KITCHEN_DOOR.z0, KITCHEN_DOOR.z1, new Vector3(1, 0, 0), 0)

  // Back door frame, threshold and the leaf standing open into the yard.
  slab(group, timber, BACK_DOOR.x0 - 0.07, BACK_DOOR.x0, GROUND, GROUND + DOOR_H + 0.08, BACK - 0.03, BACK + 0.02)
  slab(group, timber, BACK_DOOR.x1, BACK_DOOR.x1 + 0.07, GROUND, GROUND + DOOR_H + 0.08, BACK - 0.03, BACK + 0.02)
  slab(group, timber, BACK_DOOR.x0, BACK_DOOR.x1, GROUND + DOOR_H, GROUND + DOOR_H + 0.08, BACK - 0.03, BACK + 0.02)
  slab(group, timber, BACK_DOOR.x0, BACK_DOOR.x1, GROUND - 0.06, GROUND + 0.006, BACK - 0.02, BACK + 0.35)
  walk(floors, 'floorboard', BACK_DOOR.x0, BACK_DOOR.x1, BACK - 0.05, BACK + 0.45, GROUND)

  const backDoor = new Group()
  backDoor.name = 'backDoor'
  backDoor.position.set(BACK_DOOR.x0, GROUND, BACK + 0.06)
  backDoor.rotation.y = -1.85
  const backLeaf = new Piece('back-door-leaf', backDoor)
  panelDoor(backLeaf, m.timber, m.brass, 1.0, DOOR_H, m.glass)
  backLeaf.bake()
  group.add(backDoor)

  // Counter along the right-hand wall, with the sink and stove set into it.
  const kitchen = kitchenFittings(group, m)
  const { sink: kitchenSink, stove: kitchenStove, fridge: kitchenFridge, table: kitchenTable } = kitchen
  solids.push(aabb(5.74, 6.4, GROUND, GROUND + 0.92, 5.4, 9.9))
  solids.push(aabb(5.74, 6.4, GROUND, GROUND + 1.55, 9.93, 10.47))
  // Table and two chairs on the far side, clear of the door-to-door path.
  solids.push(aabb(2.95, 4.25, GROUND, GROUND + 0.78, 7.35, 8.45))
  for (const cx of [3.3, 3.95]) solids.push(aabb(cx - 0.24, cx + 0.24, GROUND, GROUND + 0.95, 8.56, 9.04))

  // Pantry cupboard against the reception wall.
  solids.push(aabb(1.96, 3.14, GROUND, GROUND + 1.9, KITCHEN_Z0 + INT, KITCHEN_Z0 + INT + 0.6))

  // === Staircase ===

  const stairs = new Group()
  stairs.name = 'stairs'
  group.add(stairs)

  for (let n = 1; n <= TREADS; n += 1) {
    const top = n * RISE
    const z0 = STAIR_Z0 + (n - 1) * GOING
    const z1 = z0 + GOING
    walk(floors, 'carpet', STAIR_X0, STAIR_EDGE, z0, z1, top)
  }

  /*
   * Closed string and handrail down the open side. Both rake, so they are
   * rotated meshes and carry no collision of their own. The upright box below
   * is what actually keeps Miller off the edge.
   *
   * Stop short of the top landing. A rail that ran to STAIR_Z1 left less than a
   * player radius between its end and the back wall, so the landing was a dead
   * end. The last few treads are open on this side; the top newel marks where
   * the rail stops and the turn onto the landing begins.
   */
  const RAIL_TREADS = TREADS - 3
  const railEndZ = STAIR_Z0 + RAIL_TREADS * GOING

  stairFlight(stairs, m, { treads: TREADS, rise: RISE, going: GOING, x0: STAIR_X0, edge: STAIR_EDGE, z0: STAIR_Z0, railTreads: RAIL_TREADS })
  underStairs(stairs, m, { treads: TREADS, rise: RISE, going: GOING, x0: STAIR_X0, edge: STAIR_EDGE, z0: STAIR_Z0 })

  // Solid stops with the rail. Landing clearance past this is what lets Miller
  // turn onto the first-floor hall; do not push it back to STAIR_Z1.
  solids.push(
    aabb(STAIR_EDGE - 0.02, STAIR_EDGE + 0.14, GROUND, CEIL_FIRST, STAIR_Z0 + 0.58, railEndZ),
  )

  // === First floor ===

  // Slab under the hall and landing. This is also the ceiling over the passage.
  const upperSlabA = slab(group, nicotine, STAIR_EDGE - 0.16, HALL_X1, FIRST - 0.16, FIRST, FRONT, BACK)
  const upperSlabB = slab(group, nicotine, STAIR_X0 - 0.05, HALL_X1, FIRST - 0.16, FIRST, STAIR_Z1 - 0.06, BACK)
  const upperCarpetA = slab(group, carpet, STAIR_EDGE - 0.16, HALL_X1, FIRST, FIRST + 0.008, FRONT, BACK)
  const upperCarpetB = slab(group, carpet, STAIR_X0 - 0.05, HALL_X1, FIRST, FIRST + 0.008, STAIR_Z1 - 0.06, BACK)
  for (const slabMesh of [upperSlabA, upperSlabB, upperCarpetA, upperCarpetB]) {
    slabMesh.userData = { kind: 'floor', normal: new Vector3(0, 1, 0), storey: 1 }
  }

  walk(floors, 'carpet', STAIR_EDGE - 0.02, HALL_X1, FRONT, BACK, FIRST)
  walk(floors, 'carpet', STAIR_X0, HALL_X1, STAIR_Z1 - 0.06, BACK, FIRST)

  // Hall walls. The right-hand one only runs behind 1A; 1A's own wall carries
  // the doorway in front of it.
  wall(group, solids, nicotine, STAIR_EDGE - 0.16, STAIR_EDGE - 0.02, FIRST, CEIL_FIRST, FRONT, STAIR_Z0, new Vector3(-1, 0, 0), 1)
  wall(group, solids, nicotine, STAIR_X0 - 0.05, STAIR_X0 + 0.09, FIRST, CEIL_FIRST, STAIR_Z1 - 0.06, BACK, new Vector3(-1, 0, 0), 1)

  /*
   * Banister along the open stairwell on the first-floor hall. Waist height,
   * not a wall: the void is what you look down into as you walk back toward
   * the street. Stops at the same z as the flight rail so the landing stays clear.
   */
  const hallRailZ0 = STAIR_Z0
  const hallRailZ1 = railEndZ
  solids.push(
    aabb(STAIR_EDGE - 0.02, STAIR_EDGE + 0.1, FIRST, FIRST + 1.05, hallRailZ0, hallRailZ1),
  )

  // Numbered doors. 1A is the first on the right. Its neighbour stays shut for
  // the whole game; Room 4, behind that, opens in Chapter 3.
  const room4 = buildRoom4(group, m, nicotine, solids, floors)
  spareRooms(group, m)
  for (const z of [6.0]) {
    const shut = new Piece('door-upstairs', group)
    panelDoor(shut, m.timberWarm, m.brass, 0.9, DOOR_H)
    shut.bake({ storey: 1, wall: new Vector3(1, 0, 0) })
    shut.group.position.set(HALL_X1 - INT - 0.022, FIRST, z)
    shut.group.rotation.y = -Math.PI / 2
    const frame = new Piece('door-upstairs-frame', group)
    for (const at of [z - 0.1, z + 0.9]) frame.box(m.timber, HALL_X1 - INT - 0.03, HALL_X1 - INT + 0.01, FIRST, FIRST + DOOR_H + 0.1, at, at + 0.1, 0.01)
    frame.box(m.timber, HALL_X1 - INT - 0.036, HALL_X1 - INT + 0.01, FIRST + DOOR_H, FIRST + DOOR_H + 0.13, z - 0.12, z + 1.02, 0.012)
    frame.bake({ storey: 1, wall: new Vector3(1, 0, 0) })
  }

  // First-floor ceiling.
  ceiling(group, nicotine, STAIR_X0 - 0.05, HALL_X1, CEIL_FIRST, CEIL_FIRST + 0.09, FRONT, BACK, 1)

  // === Reception ===
  // Desk sits clear of the hall opening. A previous span started at x 2.32,
  // which left 0.57m against the hall wall — less than a player diameter — so
  // the doorway dumped Miller into a dead end. Gap from HALL_X1 to the desk
  // end is the circulation path; Rosie stays behind it at z 3.15.

  const desk = receptionDesk(group, m)
  const keyRack = keyRackPiece(group, m)
  const ledger = openLedger(group, m)
  const phone = payPhone(group, m)
  const ashtray = glassAshtray(group, m)
  receptionClutter(group, m)

  solids.push(aabb(3.32, 5.68, GROUND, 1.14, 1.92, 2.72))
  solids.push(aabb(2.6, 5.2, GROUND, 2.5, ROOM_BACK - 0.22, ROOM_BACK))
  solids.push(aabb(5.55, 6.1, GROUND, 1.02, 4.43, 5.0))
  solids.push(aabb(4.14, 5.32, GROUND, 0.9, 0.16, 0.64))

  // === Parlour ===

  const armchair = new Group()
  armchair.name = 'armchair'
  group.add(armchair)
  // The last chair sits back near the wall so Miller can pass between the
  // table and the chair to reach the television and standard lamp.
  for (const [cx, cz, turn] of [
    [-4.6, 1.6, 0.5],
    [-4.5, 3.6, -0.4],
    [-2.5, 4.36, -1.5],
  ] as const) {
    armchairPiece(armchair, m, cx, cz, turn)
    solids.push(aabb(cx - 0.55, cx + 0.55, GROUND, 1.02, cz - 0.55, cz + 0.55))
  }

  const parlourTable = coffeeTable(group, m)
  parlourClutter(group, m)
  solids.push(aabb(LEFT, LEFT + 0.4, GROUND, 0.9, 0.5, 1.7))
  solids.push(aabb(-3.95, -2.85, GROUND, 0.48, 2.05, 2.95))

  /*
   * The diary. Gate 6.
   *
   * BRIEF.md puts it on the parlour table, which is the table Rosie is standing
   * next to, and the player walks past it on the way in without a reason to
   * care. It is not hidden and it is not signposted.
   */
  const diary = openDiary(group)

  const television = televisionSet(group, m)
  solids.push(aabb(-6.25, -5.45, GROUND, 1.02, 2.25, 2.95))

  const standardLamp = standardLampPiece(group, m)

  hallClutter(group, m)
  const clock = hallClock(group, m)
  clock.set(15, 0)
  solids.push(aabb(HALL_X1 - INT - 0.25, HALL_X1 - INT, GROUND, 2.05, 0.55, 1.45))
  pendant(group, m, 0, 2.5, CEIL_GROUND, 0.7, 0)
  pendant(group, m, -4.0, 2.5, CEIL_GROUND, 0.75, 0)
  pendant(group, m, 4.4, 1.6, CEIL_GROUND, 0.75, 0)
  pendant(group, m, 4.2, 7.9, CEIL_GROUND, 0.85, 0)
  pendant(group, m, 0.6, 8.2, CEIL_FIRST, 0.6, 1)

  const dayAfter = nextDay(group, m, (from, to, sag) => {
    const strip = new Mesh(new PlaneGeometry(1, 1, 24, 1), tapeMat)
    hangTape(strip.geometry, new Vector3(...from), new Vector3(...to), sag)
    return strip
  })
  dayAfter.group.visible = false
  const sealed = [
    aabb(HALL_X1 - INT, HALL_X1, FIRST, FIRST + DOOR_H, ROOM_1A_DOOR.z0, ROOM_1A_DOOR.z1),
    aabb(VERANDAH_DOOR.x, VERANDAH_DOOR.x + 0.14, FIRST, FIRST + DOOR_H, VERANDAH_DOOR.z0, VERANDAH_DOOR.z1),
  ].map((shut) => ({ shut, solid: new Box3() }))
  solids.push(...sealed.map(({ solid }) => solid))

  /*
   * Keep the collision and walk regions above, but make the old visual kit one
   * detachable unit. Unit A replaces this group after its GLB and lightmaps
   * have loaded; the street, facade and front door remain authored here.
   */
  const interiorVisuals = new Group()
  interiorVisuals.name = 'lodge-interior-kit'
  group.children.slice(interiorStart).forEach((child) => interiorVisuals.add(child))
  group.add(interiorVisuals)

  // === Commodore ===
  // Beige 1993 VP Holden, unmarked, fleet spec. Parked parallel to the kerb,
  // off to the left so it does not block the approach. No personality, per
  // ASSETS.md.

  const CX = -3.8
  const CZ = -5.2
  const CY = ROAD
  const commodore = new Group()
  commodore.name = 'commodore'
  group.add(commodore)
  buildCommodore(commodore, CX, CY, CZ)
  solids.push(aabb(CX - 2.3, CX + 2.3, CY, CY + 1.35, CZ - 0.9, CZ + 0.9))

  // === Uniforms ===
  // Two constables at the inner tape posts, facing the street. Never examined.
  // Between them they lift the tape across the steps when Miller walks up,
  // and lower it again once he is well clear.

  const uniforms = new Group()
  uniforms.name = 'uniforms'
  group.add(uniforms)

  const constables = [Character.from('constable-a', 0.985), Character.from('constable-b', 0.97)] as const
  const posted: { shut: Box3; solid: Box3 }[] = []
  constables.forEach((constable, i) => {
    const ux = i === 0 ? -0.95 : 0.95
    constable.facing = Math.PI
    constable.setPosition(ux, PATH, -2.55)
    uniforms.add(constable.root)
    const shut = aabb(ux - 0.25, ux + 0.25, PATH, PATH + 1.7, -2.7, -2.4)
    const solid = shut.clone()
    posted.push({ shut, solid })
    solids.push(solid)
  })
  const tapeHands = [new Vector3(), new Vector3()] as const

  let tapeLiftT = 0
  let tapeLifting = false
  let tapeMoving = false
  let flickerPhase = 0
  const TAPE_LIFT_SPEED = 1.5
  let dayAfterNow = false

  // === After dark ===
  const night = new Group()
  night.name = 'lodge.night'
  night.visible = false
  for (const [color, power, reach, x, y, z] of [
    [0xffc78a, 13, 10, 1.2, 2.4, 2.6],
    [0xffc78a, 7, 7.5, 0.7, FIRST + 2.3, 7.4],
    [0xff6a86, 13, 9, 0, 3.7, -3.4],
  ] as const) {
    const lamp = new PointLight(color, power, reach, 1.7)
    lamp.position.set(x, y, z)
    night.add(lamp)
  }
  group.add(night)

  // The neon through Crystal's window, and the lamp in the ceiling.
  const vigil = new Group()
  vigil.name = 'lodge.vigil'
  vigil.visible = false
  const glow = new PointLight(0xff5f82, 5, 6, 1.4)
  glow.position.set(3.1, FIRST + 1.75, 0.25)
  const moon = new PointLight(0x8fb0e8, 2.6, 7, 1.3)
  moon.position.set(5.7, FIRST + 1.9, 1.1)
  const ceilingLamp = new PointLight(0xffd29a, 0, 9, 1.5)
  ceilingLamp.position.set(4.2, FIRST + 2.2, 2.5)
  vigil.add(glow, moon, ceilingLamp)
  group.add(vigil)

  /** 1 is lit. Below nothing means it is still stuttering out. */
  let sign = 1
  let signGoal = 1
  let down = false
  const post = (on: boolean): void => {
    uniforms.visible = on
    tape.visible = on
    for (const { shut, solid } of posted) { if (on) solid.copy(shut); else solid.makeEmpty() }
  }

  return {
    group,
    constables,
    interiorVisuals,
    solids,
    floors,
    spawn: new Vector3(0.6, ROAD, -7.4),
    spawnYaw: Math.PI,
    street,
    bar,
    room4,
    props: {
      frontDoor,
      neon,
      tape,
      steps,
      stairs,
      desk,
      keyRack,
      ledger,
      phone,
      ashtray,
      armchair,
      parlourTable,
      diary,
      television,
      standardLamp,
      commodore,
      uniforms,
      kitchenSink,
      kitchenStove,
      kitchenTable,
      kitchenFridge,
      backDoor,
      hallClock: clock.group,
      register: dayAfter.register,
      suitcase: dayAfter.suitcase,
    },
    setNextDay(on: boolean): void {
      dayAfterNow = on
      dayAfter.group.visible = on
      down = false
      post(!on)
      for (const { shut, solid } of sealed) { if (on) solid.copy(shut); else solid.makeEmpty() }
      clock.set(on ? 13 : 15, on ? 50 : 0)
      bar.setOpen(on)
    },
    setNight(on: boolean): void {
      night.visible = on
      m.shade.emissiveIntensity = on ? 2.2 : 0.35
      street.setNight(on)
      room4.setUsed(on)
    },
    setVigil(on: boolean, lamp = false, entered = false): void {
      vigil.visible = on
      if (on) night.visible = false
      ceilingLamp.intensity = on && lamp ? 15 : 0
      dayAfter.verandahTape.visible = !entered
    },
    setTapeDown(on: boolean): void {
      down = on
      post(!on && !dayAfterNow)
    },
    setSign(on: boolean): void {
      if (on) sign = 1
      signGoal = on ? 1 : 0
    },
    setClock: clock.set,
    update(elapsed: number, delta: number, playerPos: Vector3): void {
      if (bar.group.visible) bar.update(elapsed)
      if (!dayAfterNow && !down) constables.forEach((constable) => {
        constable.lookAt = playerPos.distanceTo(constable.root.position) < 9 ? playerPos : null
        constable.animate(delta, 0)
      })
      const dz = Math.abs(playerPos.z - TAPE_Z)
      const dx = Math.abs(playerPos.x)
      if (!dayAfterNow && !down && dz < 3.6 && dx < 3 && playerPos.y < 1) tapeLifting = true
      else if (dz > 4.8 || dx > 4.2 || playerPos.y > 1.5) tapeLifting = false
      const goal = tapeLifting ? 1 : 0
      if (tapeLiftT !== goal) {
        const change = TAPE_LIFT_SPEED * delta
        tapeLiftT = tapeLifting ? Math.min(1, tapeLiftT + change) : Math.max(0, tapeLiftT - change)
        // They face the street, so the arms nearest the steps are his right and his left.
        const ease = tapeLiftT * tapeLiftT * (3 - 2 * tapeLiftT)
        constables[0].raise.R = ease
        constables[1].raise.L = ease
        tapeMoving = true
      }
      if (tapeMoving) {
        const ease = constables[0].raise.R
        constables[0].handPosition('R', tapeHands[0])
        constables[1].handPosition('L', tapeHands[1])
        // The hand takes hold of the tape early in the lift, then carries it up.
        const held = MathUtils.smoothstep(ease, 0, 0.45)
        hangTape(gate.geometry, tapeHands[0].lerp(gateEnds[0], 1 - held), tapeHands[1].lerp(gateEnds[1], 1 - held), 0.05 - 0.02 * held)
        if (tapeLiftT === 0) tapeMoving = false
      }
      const t = elapsed + flickerPhase
      const beat = Math.sin(t * 11.3) + Math.sin(t * 4.1)
      const failing = beat < -1.72
      neonMat.map = failing ? neonTexB : neonTexA
      neonMat.opacity = failing ? 0.35 : 1
      if (signGoal === 0) {
        sign = Math.max(0, sign - delta / 1.6)
        neonMat.opacity = sign === 0 ? 0.07 : Math.sin(sign * 47) + Math.sin(sign * 23) > 0.2 ? 0.9 * sign + 0.1 : 0.1
        neonMat.map = neonTexB
      }
      neonMat.needsUpdate = true
    },
    setFlickerPhase(phase: number): void {
      flickerPhase = phase
    },
  }
}

/** Blue and white check, both sides, repeating along its length. */
function policeTape(): MeshStandardMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 64
  const c = canvas.getContext('2d')!
  c.fillStyle = '#f2f3ee'
  c.fillRect(0, 0, 1024, 64)
  c.fillStyle = '#1f4fa3'
  for (let i = 0; i < 64; i += 1) {
    c.fillRect(i * 16, i % 2 === 0 ? 0 : 6, 16, 6)
    c.fillRect(i * 16, i % 2 === 0 ? 52 : 58, 16, 6)
  }
  c.font = '700 34px Arial, sans-serif'
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.fillText('POLICE LINE', 256, 33)
  c.fillText('DO NOT CROSS', 768, 33)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.wrapS = RepeatWrapping
  map.anisotropy = 8
  return new MeshStandardMaterial({ map, roughness: 0.5, side: DoubleSide })
}

const TAPE_WIDTH = 0.075

/** Hang a ribbon between two points, with a little sag and a lazy twist. */
function hangTape(geometry: BufferGeometry, from: Vector3, to: Vector3, sag: number): void {
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  const columns = position.count / 2
  const length = from.distanceTo(to)
  for (let i = 0; i < columns; i += 1) {
    const u = i / (columns - 1)
    const x = MathUtils.lerp(from.x, to.x, u)
    const y = MathUtils.lerp(from.y, to.y, u) - sag * 4 * u * (1 - u)
    const z = MathUtils.lerp(from.z, to.z, u)
    const twist = Math.sin(u * Math.PI * 2) * 0.35
    for (const row of [0, 1]) {
      const side = (row === 0 ? 0.5 : -0.5) * TAPE_WIDTH
      const at = row * columns + i
      position.setXYZ(at, x, y + side * Math.cos(twist), z + side * Math.sin(twist))
      // Reads left to right from the street.
      uv.setXY(at, ((1 - u) * length) / 1.2, 1 - row)
    }
  }
  position.needsUpdate = true
  uv.needsUpdate = true
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
}
