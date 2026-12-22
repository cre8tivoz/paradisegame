import type { Group } from 'three'

/**
 * Anything that can stand in for a person: the 3D characters, and the flat
 * sprites that have not been replaced yet. Movement code only needs this much.
 */
export interface Actor {
  readonly root: Group
  /** World heading in radians. 0 faces +Z. */
  facing: number
  setPosition(x: number, y: number, z: number): void
  /** Called once a frame with the camera heading. Sprites turn to it. */
  update(cameraYaw: number): void
  /** Called once a frame with the ground speed, for actors that animate. */
  animate?(delta: number, speed: number): void
}
