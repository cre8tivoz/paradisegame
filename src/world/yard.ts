import { Box3, DoubleSide, Group, Object3D, Vector3 } from 'three'
import { bitumen, dryGrass, weatheredTimber } from '../materials/painted.ts'
import { EXTERIOR } from '../materials/palette.ts'
import { buildHen, corrugated, hammerPiece, hillsHoist, longGrass, palings, wireRun } from './chapter1/outdoors.ts'
import type { WalkableRegion } from './collision.ts'
import { Piece } from './detail.ts'
import { aabb, mat, raked, slab, walk, wall } from './kit.ts'
import { STAIR_FOOT, YARD_LEVEL } from './verandah.ts'

/**
 * The back yard. Overgrown, a Hills hoist, a chicken shed, the hammer, and the
 * back gate standing open.
 *
 * BRIEF.md: "The hammer went down at the shed, five feet from the bottom of the
 * stairs." That distance is the clue. Gate 4 has Miller clocking the stairs
 * from the verandah, and gate 7 is the hammer, and the player is meant to have
 * worked out how it got there before Miller says so. So the shed sits at the
 * foot of the stairs, and the hammer sits against the shed, and nothing else in
 * the yard competes for the eye.
 *
 * The side passage is fenced off at the street. The way in is down the external
 * stairs, and the way out is the back gate, which stands open. The kitchen back
 * door brings Miller inside again.
 */

export interface Yard {
  readonly group: Group
  readonly solids: Box3[]
  readonly floors: WalkableRegion[]
  readonly props: {
    readonly hoist: Object3D
    readonly shed: Object3D
    readonly hammer: Object3D
    readonly fence: Object3D
    readonly gate: Object3D
    readonly gateLeaf: Object3D
    readonly chickens: Object3D
    readonly run: Object3D
  }
}

const GRASS = YARD_LEVEL

/** Boundary. The lodge sits at x -6.75 to 6.65, z -0.45 to 10.75. */
const WEST = -9.4
const EAST = 12.6
const BACK = 20.5
/** The side passage runs down the +X flank, gated at the street end. */
const GATE_Z = -1.2

const FENCE_H = 1.85

/** Gap in the rear fence for the back gate, and where its leaf is hinged. */
const GATE_X0 = 0.8
const GATE_X1 = 2.1

export function buildYard(): Yard {
  const group = new Group()
  group.name = 'yard'
  const solids: Box3[] = []
  const floors: WalkableRegion[] = []

  const grass = dryGrass()
  const paling = weatheredTimber()
  const greyer = paling.clone()
  greyer.color.set(0xb9b6ae)
  const browner = paling.clone()
  browner.color.set(0xc9a988)
  const palingSet = [paling, greyer, browner]
  const corrugate = mat(EXTERIOR.corrugate, 0.6, 0.35)
  corrugate.side = DoubleSide
  const rust = mat(EXTERIOR.rust, 0.85, 0.2)
  rust.side = DoubleSide
  const timber = weatheredTimber()
  timber.color.set(0x8f7258)
  const galv = mat(0xa8aca6, 0.45, 0.7)

  // === Ground ===

  slab(group, grass, WEST, EAST, GRASS - 0.75, GRASS, 10.75, BACK)
  slab(group, grass, 6.65, EAST, GRASS - 0.75, GRASS, GATE_Z, 10.75)
  walk(floors, 'verandah', WEST + 0.2, EAST - 0.2, 10.75, BACK - 0.2, GRASS)
  walk(floors, 'verandah', 6.7, EAST - 0.2, GATE_Z + 0.2, 10.9, GRASS)

  // Down the west side of the house too, so the yard reads as wrapping it.
  slab(group, grass, WEST, -6.75, GRASS - 0.75, GRASS, GATE_Z, 10.75)
  walk(floors, 'verandah', WEST + 0.2, -6.8, GATE_Z + 0.2, 10.9, GRASS)

  const tufts: readonly (readonly [number, number, number])[] = [
    [-7.4, 13.2, 0.5],
    [-5.1, 17.8, 0.42],
    [-2.2, 12.4, 0.55],
    [0.9, 18.6, 0.38],
    [3.6, 14.1, 0.46],
    [5.2, 19.4, 0.5],
    [9.8, 17.2, 0.44],
    [11.5, 15.2, 0.4],
    [-8.2, 6.5, 0.42],
    [10.9, 4.2, 0.36],
  ]
  longGrass(
    group,
    [
      { x0: WEST, x1: EAST, z0: 10.8, z1: BACK },
      { x0: 6.7, x1: EAST, z0: GATE_Z, z1: 10.8 },
      { x0: WEST, x1: -6.8, z0: GATE_Z, z1: 10.8 },
    ],
    tufts,
    // Trodden bare at the back door, the foot of the stairs, the hammer and the gate.
    [[5.05, 11.4, 0.9], [STAIR_FOOT.x + 0.3, STAIR_FOOT.z, 0.9], [STAIR_FOOT.x - 0.1, STAIR_FOOT.z + 1.45, 0.55], [1.45, 19.8, 0.8], [9.5, 10.6, 1.5]],
    GRASS,
  )

  // === Fences ===

  const fence = new Group()
  fence.name = 'fence'
  group.add(fence)

  const palingRun = (x0: number, x1: number, z0: number, z1: number): void => {
    palings(fence, palingSet, timber, x0, x1, z0, z1, GRASS, FENCE_H)
    solids.push(aabb(x0 - 0.05, x1 + 0.05, GRASS, GRASS + FENCE_H, z0 - 0.05, z1 + 0.05))
  }

  palingRun(WEST, WEST + 0.06, GATE_Z, BACK)
  palingRun(EAST - 0.06, EAST, GATE_Z, BACK)
  // Rear fence, split for the back gate. The gate stands open into the yard.
  palingRun(WEST, GATE_X0, BACK - 0.06, BACK)
  palingRun(GATE_X1, EAST, BACK - 0.06, BACK)
  // Gated off at the street, both sides. The stairs are the way in.
  palingRun(6.65, EAST, GATE_Z, GATE_Z + 0.06)
  palingRun(WEST, -6.75, GATE_Z, GATE_Z + 0.06)

  // A strip of lane beyond the open gate, so the gap reads as a way out.
  slab(group, bitumen(), -30, 34, GRASS - 0.3, GRASS - 0.02, BACK, 27.5)

  // === Back gate ===

  const gate = new Group()
  gate.name = 'gate'
  group.add(gate)
  for (const x of [GATE_X0, GATE_X1]) {
    slab(gate, timber, x - 0.07, x + 0.07, GRASS, GRASS + FENCE_H + 0.12, BACK - 0.1, BACK + 0.04)
    solids.push(aabb(x - 0.07, x + 0.07, GRASS, GRASS + FENCE_H + 0.12, BACK - 0.1, BACK + 0.04))
  }

  const gateLeaf = new Group()
  gateLeaf.name = 'gateLeaf'
  gateLeaf.position.set(GATE_X0 + 0.07, GRASS, BACK - 0.03)
  gateLeaf.rotation.y = 1.95
  gate.add(gateLeaf)
  const leafW = GATE_X1 - GATE_X0 - 0.14
  const leaf = new Piece('gate.palings', gateLeaf)
  for (let i = 0; i < 10; i += 1) leaf.box(palingSet[(i * 5) % 3]!, (leafW * i) / 10 + 0.003, (leafW * (i + 1)) / 10 - 0.003, 0.1, FENCE_H - 0.1 + ((i * 7) % 5) * 0.01, -0.02, 0.0, 0)
  leaf.box(timber, 0, leafW, 0.32, 0.41, 0.0, 0.04, 0.004, 1)
  leaf.box(timber, 0, leafW, FENCE_H - 0.42, FENCE_H - 0.33, 0.0, 0.04, 0.004, 1)
  leaf.rod(timber, [0.06, 0.4, 0.02], [leafW - 0.06, FENCE_H - 0.42, 0.02], 0.03)
  leaf.bake()
  // Hasp on the free edge, drawn back.
  slab(gateLeaf, mat(0x8a8f8c, 0.4, 0.5), leafW - 0.12, leafW + 0.02, 0.92, 1.0, -0.05, 0.05)

  // === Shed ===
  // Five feet from the bottom of the stairs, per BRIEF.md. The stairs now run
  // out sideways from the back of the deck and land beside the shed's east
  // side, so the shed sits just north of the flight.

  const shed = new Group()
  shed.name = 'shed'
  group.add(shed)

  const shedX1 = STAIR_FOOT.x - 0.37
  const shedX0 = shedX1 - 2.6
  const shedZ0 = STAIR_FOOT.z + 0.95
  const shedZ1 = shedZ0 + 2.5
  const shedFront = GRASS + 2.15
  const shedBack = GRASS + 2.45

  wall(shed, solids, corrugate, shedX0, shedX0 + 0.06, GRASS, shedFront, shedZ0, shedZ1, new Vector3(1, 0, 0), 0)
  wall(shed, solids, corrugate, shedX1 - 0.06, shedX1, GRASS, shedBack, shedZ0, shedZ1, new Vector3(-1, 0, 0), 0)
  wall(shed, solids, corrugate, shedX0, shedX1, GRASS, shedFront, shedZ0, shedZ0 + 0.06, new Vector3(0, 0, 1), 0)
  wall(shed, solids, corrugate, shedX0, shedX1, GRASS, shedBack, shedZ1 - 0.06, shedZ1, new Vector3(0, 0, -1), 0)
  // Iron sheets over the frame, and a lean-to roof falling toward the stairs.
  const sheet = (width: number, height: number, x: number, z: number, turn: number, normal: Vector3): void => {
    const p = new Piece('shed.iron', shed)
    p.add(corrugate, corrugated(width, height, 0.1, 0.013).rotateX(Math.PI / 2).translate(0, height / 2, 0).rotateY(turn).translate(x, GRASS, z))
    p.bake({ storey: 0, wall: normal })
  }
  const midShedX = (shedX0 + shedX1) / 2
  const midShedZ = (shedZ0 + shedZ1) / 2
  sheet(shedZ1 - shedZ0, shedFront - GRASS, shedX0 - 0.016, midShedZ, -Math.PI / 2, new Vector3(1, 0, 0))
  sheet(shedZ1 - shedZ0, shedBack - GRASS, shedX1 + 0.016, midShedZ, Math.PI / 2, new Vector3(-1, 0, 0))
  sheet(shedX1 - shedX0, shedFront - GRASS, midShedX, shedZ0 - 0.016, Math.PI, new Vector3(0, 0, 1))
  sheet(shedX1 - shedX0, shedBack - GRASS, midShedX, shedZ1 + 0.016, 0, new Vector3(0, 0, -1))
  const roofing = new Piece('shed.roof', shed)
  roofing.add(rust, corrugated(shedZ1 - shedZ0 + 0.36, shedX1 - shedX0 + 0.36, 0.1, 0.014).rotateY(Math.PI / 2))
  for (const z of [-1.1, 0, 1.1]) roofing.box(timber, -(shedX1 - shedX0) / 2 - 0.1, (shedX1 - shedX0) / 2 + 0.1, -0.07, -0.016, z - 0.03, z + 0.03, 0)
  roofing.bake()
  roofing.group.position.set(midShedX, (shedFront + shedBack) / 2 + 0.07, midShedZ)
  roofing.group.rotation.z = Math.atan2(shedBack - shedFront, shedX1 - shedX0)
  // Ledged door, shut, on the face looking at the stairs.
  const shut = new Piece('shed.door', shed)
  for (let i = 0; i < 7; i += 1) shut.box(palingSet[(i * 2) % 3]!, shedX1 + 0.03, shedX1 + 0.055, GRASS + 0.03, GRASS + 1.95, shedZ0 + 0.553 + i * 0.15, shedZ0 + 0.697 + i * 0.15, 0)
  for (const y of [0.3, 1.0, 1.62]) shut.box(timber, shedX1 + 0.055, shedX1 + 0.085, GRASS + y, GRASS + y + 0.11, shedZ0 + 0.57, shedZ0 + 1.58, 0.004, 1)
  shut.box(rust, shedX1 + 0.085, shedX1 + 0.1, GRASS + 1.08, GRASS + 1.13, shedZ0 + 1.42, shedZ0 + 1.66, 0.004, 1)
  shut.bake({ storey: 0, wall: new Vector3(-1, 0, 0) })

  /*
   * The hammer. Leaning against the shed, near the corner closest to the foot
   * of the stairs.
   *
   * Not tagged: `tag` is Moretti's verb and he arrives at step 12. Until then
   * it examines like everything else and files the same evidence.
   */
  const hammer = new Group()
  hammer.name = 'hammer'
  hammer.position.set(shedX1 + 0.28, GRASS, shedZ0 + 0.5)
  hammer.rotation.z = -0.34
  const haft = mat(0xa9824f, 0.6)
  hammerPiece(hammer, haft, mat(0x8e9290, 0.35, 0.8))
  group.add(hammer)

  // === Chicken run ===
  // Wire run off the south side of the shed, with the pop-hole and a ramp.

  const run = new Group()
  run.name = 'run'
  group.add(run)
  const runX0 = 8.4
  const runX1 = 10.6
  const runZ0 = shedZ1
  const runZ1 = shedZ1 + 1.35
  const runH = 1.1
  wireRun(run, timber, runX0, runX1, runZ0, runZ1, GRASS, runH)
  solids.push(aabb(runX0 - 0.04, runX1 + 0.04, GRASS, GRASS + runH, runZ0, runZ1 + 0.04))

  // Pop-hole in the shed wall, and a ramp down into the run.
  slab(run, mat(0x14110f, 0.9), 9.2, 9.7, GRASS, GRASS + 0.36, runZ0 - 0.04, runZ0 + 0.02)
  const ramp = raked(run, timber, 0.5, 0.04, 0.72)
  ramp.position.set(9.45, GRASS + 0.17, runZ0 + 0.36)
  ramp.rotation.x = 0.42
  // Trough.
  slab(run, timber, 9.0, 9.9, GRASS, GRASS + 0.16, runZ1 - 0.28, runZ1 - 0.08)
  slab(run, mat(0x2a2622, 0.9), 9.06, 9.84, GRASS + 0.14, GRASS + 0.17, runZ1 - 0.24, runZ1 - 0.12)

  // Hens. Five in the run and one scratching by the hammer.
  const chickens = new Group()
  chickens.name = 'chickens'
  group.add(chickens)
  const feathers = {
    body: mat(0x8a5228, 0.9),
    dark: mat(0x4a2c18, 0.85),
    red: mat(0xa8322a, 0.7),
    horn: mat(0xc9a24a, 0.6),
  }
  const hen = (x: number, z: number, turn: number, peck = 0): void => buildHen(chickens, feathers, x, GRASS, z, turn, peck)
  hen(8.85, 10.55, 0.6)
  hen(9.6, 10.85, -1.9, 0.9)
  hen(10.2, 10.5, 2.4)
  hen(9.25, 11.05, 1.2, 0.7)
  hen(10.15, 11.1, -0.5)
  hen(11.35, 8.75, -0.7, 0.8)

  // === Hills hoist ===

  const hoist = new Group()
  hoist.name = 'hoist'
  hoist.position.set(-1.4, GRASS, 15.4)
  group.add(hoist)
  hillsHoist(hoist, galv)
  solids.push(aabb(-1.5, -1.3, GRASS, GRASS + 1.97, 15.3, 15.5))

  return {
    group,
    solids,
    floors,
    props: { hoist, shed, hammer, fence, gate, gateLeaf, chickens, run },
  }
}
