import { Group, type Mesh, MeshStandardMaterial, type Object3D } from 'three'
import type { LodgeMaterials } from '../chapter1/groundFloor.ts'
import { Piece } from '../detail.ts'
import { mat } from '../kit.ts'
import { FIRST_FLOOR, HALL_X1, ROOM_1A_DOOR, VERANDAH_DOOR, WALL_THICKNESS } from '../layout.ts'
import { wallClock } from './fittings.ts'

/** What changes at the lodge between Chapter 1 and Chapter 2. */

const INNER = HALL_X1 - WALL_THICKNESS

/** A clock on the hall wall. The hall wall faces -X, so the clock is turned to match. */
export function hallClock(parent: Object3D, m: LodgeMaterials): { group: Group; set(hours: number, minutes: number): void } {
  const group = new Group()
  group.name = 'hall.clock'
  parent.add(group)
  const clock = wallClock(group, 'hall.clock.face', m, m.timberWarm, 0, 0, 0, -1, 0.19)
  group.traverse((object) => {
    // It hangs on whichever wall is behind it, not on the one it was made for.
    if ((object as Mesh).isMesh) object.userData = { kind: 'prop', storey: 0 }
  })
  group.position.set(INNER - 0.006, 2.12, 3.72)
  group.rotation.y = -Math.PI / 2
  return { group, set: clock.set }
}

export interface NextDay {
  readonly group: Group
  readonly register: Object3D
  /** Mark's packed bag. It comes and goes with him. */
  readonly suitcase: Object3D
  /** The tape on the door from the verandah into 1A. */
  readonly verandahTape: Object3D
}

/** Things that are only here the day after: tape on 1A, the guest register, Mark's bag. */
export function nextDay(parent: Object3D, m: LodgeMaterials, strip: (from: readonly [number, number, number], to: readonly [number, number, number], sag: number) => Mesh): NextDay {
  const group = new Group()
  group.name = 'next-day'
  parent.add(group)

  const F = FIRST_FLOOR
  const tape = (x: number, z0: number, z1: number): Group => {
    const across = new Group()
    group.add(across)
    for (const [a, b] of [[0.55, 1.5], [1.5, 0.55], [1.02, 1.02]] as const) {
      const mesh = strip([x, F + a, z0], [x, F + b, z1], 0.02)
      mesh.userData = { kind: 'prop', storey: 1 }
      across.add(mesh)
    }
    return across
  }
  tape(INNER - 0.02, ROOM_1A_DOOR.z0 - 0.08, ROOM_1A_DOOR.z1 + 0.08)
  const verandahTape = tape(VERANDAH_DOOR.x + 0.12, VERANDAH_DOOR.z0 - 0.08, VERANDAH_DOOR.z1 + 0.08)

  // The guest register, open on the desk where the ashtray was.
  const register = new Piece('guest-register', group)
  const board = mat(0x5c2a22, 0.7)
  register.box(board, 3.42, 3.92, 1.14, 1.152, 2.12, 2.5, 0.004)
  const ink = mat(0x2a2f45, 0.9)
  for (const side of [-1, 1]) {
    register.box(m.paper, 3.67 + (side < 0 ? -0.236 : 0.004), 3.67 + (side < 0 ? -0.004 : 0.236), 1.152, 1.168, 2.13, 2.49, 0.004, 2)
    for (let i = 0; i < 9; i += 1) {
      const z = 2.17 + i * 0.034
      const x = 3.67 + side * 0.12
      register.box(ink, x - 0.09, x - 0.09 + 0.07 + ((i * 7) % 5) * 0.018, 1.168, 1.1692, z, z + 0.005, 0, 1)
    }
  }
  register.bake({ castShadow: false })

  // A brown case with straps, stood on its edge by the stairs.
  const suitcase = new Piece('suitcase', group)
  const leather = new MeshStandardMaterial({ color: 0x6d452a, roughness: 0.55 })
  const strap = mat(0x2c1b11, 0.6)
  const [x0, x1, z0, z1] = [1.1, 1.52, 4.72, 5.0]
  suitcase.box(leather, x0 - 0.1, x1 - 0.02, 0.012, 0.44, z0 + 0.03, z1 - 0.05, 0.035, 5)
  for (const x of [x0, x1 - 0.16]) {
    suitcase.box(strap, x, x + 0.035, 0.004, 0.449, z0 + 0.022, z1 - 0.042, 0.008, 2)
    suitcase.box(m.brass, x - 0.004, x + 0.039, 0.3, 0.35, z0 + 0.014, z0 + 0.024, 0.003, 1)
  }
  for (const x of [x0 - 0.1, x1 - 0.055]) for (const y of [0.012, 0.4]) suitcase.box(strap, x, x + 0.036, y, y + 0.04, z0 + 0.024, z1 - 0.044, 0.01, 2)
  suitcase.tube(strap, [[1.2, 0.44, 4.85], [1.22, 0.49, 4.85], [1.33, 0.49, 4.85], [1.35, 0.44, 4.85]], 0.012, 14)
  suitcase.box(m.paper, 1.24, 1.32, 0.2, 0.3, z0 + 0.024, z0 + 0.031, 0.001, 1)
  suitcase.bake()

  return { group, register: register.group, suitcase: suitcase.group, verandahTape }
}
