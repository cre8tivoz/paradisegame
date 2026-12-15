/**
 * Layout numbers shared by the lodge, Room 1A, the verandah and the yard.
 *
 * One owner stops the facade, the first-floor room and the deck drifting
 * apart. Import these instead of copying the numbers.
 */

export const GROUND_LEVEL = 0
export const FIRST_FLOOR = 3.45
export const FIRST_CEILING = 6.5
export const PARAPET_LEVEL = 6.9

export const LODGE_LEFT = -6.5
export const LODGE_RIGHT = 6.4

export const HALL_X0 = -1.75
export const HALL_X1 = 1.75

/** Room 1A sits on the first floor, +X of the hall. */
export const ROOM_1A_X0 = HALL_X1
export const ROOM_1A_X1 = 6.3
export const ROOM_1A_Z0 = -0.1
export const ROOM_1A_Z1 = 5.05

export const WALL_THICKNESS = 0.14
export const DOOR_HEIGHT = 2.15

/**
 * The sash opening in the street elevation (z -0.45 to -0.1).
 * The lodge cuts this hole in the outside wall; Room 1A lines it.
 */
export const FIRST_WINDOW = { x0: 2.55, x1: 3.65, y0: 4.32, y1: 6.08 } as const

/** Doorway from the first-floor hall into Room 1A, west wall. */
export const ROOM_1A_DOOR = { z0: 3.55, z1: 4.7 } as const

/** Door from Room 1A out onto the verandah side run, east wall. */
export const VERANDAH_DOOR = {
  x: ROOM_1A_X1,
  z0: 0.6,
  z1: 1.5,
  height: DOOR_HEIGHT,
} as const

/** The verandah deck is flush with the first floor. */
export const VERANDAH_DECK = FIRST_FLOOR
