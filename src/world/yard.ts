import { Box3, Group, Object3D, Vector3 } from 'three'
import { EXTERIOR, INTERIOR } from '../materials/palette.ts'
import type { WalkableRegion } from './collision.ts'
import { aabb, chamfered, mat, raked, slab, walk, wall } from './kit.ts'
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

  const grass = mat(EXTERIOR.grassDry, 1)
  const weed = mat(EXTERIOR.weed, 1)
  const paling = mat(EXTERIOR.paling, 0.95)
  const corrugate = mat(EXTERIOR.corrugate, 0.62, 0.35)
  const rust = mat(EXTERIOR.rust, 0.85, 0.2)
  const timber = mat(INTERIOR.timberDark, 0.85)
  const galv = mat(0xa8aca6, 0.5, 0.6)

  // === Ground ===

  slab(group, grass, WEST, EAST, GRASS - 0.3, GRASS, 10.75, BACK)
  slab(group, grass, 6.65, EAST, GRASS - 0.3, GRASS, GATE_Z, 10.75)
  walk(floors, 'verandah', WEST + 0.2, EAST - 0.2, 10.75, BACK - 0.2, GRASS)
  walk(floors, 'verandah', 6.7, EAST - 0.2, GATE_Z + 0.2, 10.9, GRASS)

  // Down the west side of the house too, so the yard reads as wrapping it.
  slab(group, grass, WEST, -6.75, GRASS - 0.3, GRASS, GATE_Z, 10.75)
  walk(floors, 'verandah', WEST + 0.2, -6.8, GATE_Z + 0.2, 10.9, GRASS)

  /*
   * Tufts. Overgrown is a texture and a grass card job, and neither exists yet,
   * so this is a handful of darker clumps against the dry ground to stop it
   * reading as a mown lawn.
   */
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
  for (const [x, z, r] of tufts) {
    slab(group, weed, x - r, x + r, GRASS - 0.02, GRASS + 0.22, z - r, z + r)
  }

  // === Fences ===

  const fence = new Group()
  fence.name = 'fence'
  group.add(fence)

  const palingRun = (x0: number, x1: number, z0: number, z1: number): void => {
    slab(fence, paling, x0, x1, GRASS, GRASS + FENCE_H, z0, z1)
    // Rails, a shade darker, so a long run has something in it.
    slab(fence, timber, x0 - 0.03, x1 + 0.03, GRASS + 0.55, GRASS + 0.63, z0 - 0.02, z1 + 0.02)
    slab(fence, timber, x0 - 0.03, x1 + 0.03, GRASS + 1.35, GRASS + 1.43, z0 - 0.02, z1 + 0.02)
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
  slab(group, mat(EXTERIOR.bitumen, 0.9), -2.5, 5.5, GRASS - 0.3, GRASS - 0.02, BACK, BACK + 2.6)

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
  slab(gateLeaf, paling, 0.0, leafW, 0.12, FENCE_H - 0.1, -0.025, 0.025)
  slab(gateLeaf, timber, 0.0, leafW, 0.32, 0.42, -0.045, 0.045)
  slab(gateLeaf, timber, 0.0, leafW, FENCE_H - 0.42, FENCE_H - 0.32, -0.045, 0.045)
  const brace = raked(gateLeaf, timber, Math.hypot(leafW, FENCE_H - 0.84), 0.07, 0.05)
  brace.position.set(leafW / 2, (0.42 + FENCE_H - 0.42) / 2, 0.0)
  brace.rotation.z = Math.atan2(FENCE_H - 0.84, leafW)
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
  // Lean-to roof, falling toward the stairs.
  const shedRoof = raked(shed, rust, shedX1 - shedX0 + 0.3, 0.08, shedZ1 - shedZ0 + 0.3)
  shedRoof.position.set(
    (shedX0 + shedX1) / 2,
    (shedFront + shedBack) / 2 + 0.06,
    (shedZ0 + shedZ1) / 2,
  )
  shedRoof.rotation.z = -Math.atan2(shedBack - shedFront, shedX1 - shedX0)
  // Door, shut, on the face looking at the stairs.
  slab(shed, timber, shedX1, shedX1 + 0.03, GRASS, GRASS + 1.95, shedZ0 + 0.55, shedZ0 + 1.6)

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
  slab(hammer, timber, -0.025, 0.025, 0, 0.36, -0.025, 0.025)
  slab(hammer, galv, -0.045, 0.045, 0.36, 0.45, -0.09, 0.09)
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
  const wire = mat(0x8f948f, 0.6, 0.4)

  for (const [px, pz] of [
    [runX0, runZ0],
    [runX1, runZ0],
    [runX0, runZ1],
    [runX1, runZ1],
    [(runX0 + runX1) / 2, runZ1],
  ] as const) {
    slab(run, timber, px - 0.035, px + 0.035, GRASS, GRASS + runH + 0.05, pz - 0.035, pz + 0.035)
  }
  for (const h of [0.22, 0.52, 0.82, runH]) {
    slab(run, wire, runX0, runX1, GRASS + h, GRASS + h + 0.025, runZ1 - 0.015, runZ1 + 0.015)
    slab(run, wire, runX0 - 0.015, runX0 + 0.015, GRASS + h, GRASS + h + 0.025, runZ0, runZ1)
    slab(run, wire, runX1 - 0.015, runX1 + 0.015, GRASS + h, GRASS + h + 0.025, runZ0, runZ1)
  }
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
  const henBody = mat(0x8a5a32, 0.9)
  const henDark = mat(0x5c3a20, 0.9)
  const henRed = mat(0xa8322a, 0.8)
  const hen = (x: number, z: number, turn: number, peck = 0): void => {
    const bird = new Group()
    bird.position.set(x, GRASS, z)
    bird.rotation.y = turn
    chickens.add(bird)
    const body = chamfered(bird, henBody, 0.2, 0.2, 0.3, 0.05)
    body.position.set(0, 0.2, 0)
    const tail = raked(bird, henDark, 0.12, 0.16, 0.06)
    tail.position.set(0, 0.3, -0.17)
    tail.rotation.x = -0.6
    const head = new Group()
    head.position.set(0, 0.3, 0.13)
    head.rotation.x = peck
    bird.add(head)
    const neck = chamfered(head, henBody, 0.09, 0.14, 0.09, 0.03)
    neck.position.set(0, 0.06, 0.02)
    const skull = chamfered(head, henBody, 0.11, 0.11, 0.13, 0.03)
    skull.position.set(0, 0.15, 0.06)
    const comb = chamfered(head, henRed, 0.03, 0.06, 0.08, 0.01)
    comb.position.set(0, 0.22, 0.05)
    const beak = chamfered(head, mat(0xc9a24a, 0.7), 0.04, 0.04, 0.07, 0.01)
    beak.position.set(0, 0.14, 0.15)
    for (const lx of [-0.05, 0.05]) {
      slab(bird, mat(0xc9a24a, 0.7), lx - 0.012, lx + 0.012, 0, 0.11, -0.012, 0.012)
    }
  }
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
  slab(hoist, galv, -0.05, 0.05, 0, 1.85, -0.05, 0.05)
  slab(hoist, galv, -0.09, 0.09, 1.85, 1.97, -0.09, 0.09)
  for (const turn of [0, Math.PI / 2]) {
    const arm = raked(hoist, galv, turn === 0 ? 3.4 : 0.05, 0.05, turn === 0 ? 0.05 : 3.4)
    arm.position.set(0, 1.9, 0)
  }
  // Lines between the arm ends. Four squares, tightest first.
  for (const inset of [0.55, 1.05, 1.55]) {
    const r = 1.7 - inset
    slab(hoist, galv, -r, r, 1.86, 1.88, -0.012, 0.012)
    slab(hoist, galv, -0.012, 0.012, 1.86, 1.88, -r, r)
    slab(hoist, galv, -r, r, 1.86, 1.88, r - 0.024, r)
    slab(hoist, galv, -r, r, 1.86, 1.88, -r, -r + 0.024)
    slab(hoist, galv, r - 0.024, r, 1.86, 1.88, -r, r)
    slab(hoist, galv, -r, -r + 0.024, 1.86, 1.88, -r, r)
  }
  solids.push(aabb(-1.5, -1.3, GRASS, GRASS + 1.97, 15.3, 15.5))

  return {
    group,
    solids,
    floors,
    props: { hoist, shed, hammer, fence, gate, gateLeaf, chickens, run },
  }
}
