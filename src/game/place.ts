import { type Box3, type Camera, Group, type Object3D } from 'three'
import type { Character } from '../characters/character.ts'
import { Cutaway } from '../systems/cutaway.ts'
import type { DetailCulling } from '../systems/detailCulling.ts'
import { BoxCollisionSolver, type WalkableRegion } from '../world/collision.ts'
import type { Mood } from '../world/daylight.ts'
import { InteractableRegistry } from './interactables.ts'

export type PlaceId = 'street' | 'station' | 'office' | 'bank' | 'pier' | 'interview'

/**
 * Somewhere Miller can be. Only one is up at a time: its own floors, walls,
 * light and things to look at. He, Moretti, the camera and the controls carry
 * over from one to the next.
 */
export interface Place {
  readonly id: PlaceId
  /** Everything that is only seen here. Hidden while he is somewhere else. */
  readonly root: Object3D
  readonly floors: WalkableRegion[]
  readonly solver: BoxCollisionSolver
  readonly cutaway: Cutaway
  readonly details: DetailCulling | null
  readonly registry: InteractableRegistry
  /** Whoever is about, Moretti included, and how close Miller has to be to see them. */
  readonly people: { readonly body: Character; readonly reach: number }[]
  mood: Mood
  /** Behind everything, where there is no sky. */
  readonly backdrop: number
  /** Rooms are too small to back out of. */
  readonly furthest: number
}

/** A single room built round its own origin. `furthest` is how far back the camera can go. */
export function roomPlace(
  id: PlaceId,
  camera: Camera,
  room: { group: Object3D; solids: Box3[]; floors: WalkableRegion[]; inside: Box3 },
  mood: Mood,
  furthest = 7,
): Place {
  const root = new Group()
  root.name = `place.${id}`
  root.add(room.group)
  const cutaway = new Cutaway(camera, room.group, { interiors: [room.inside] })
  root.add(cutaway.shadowCasters, cutaway.cutFaces)
  return {
    id,
    root,
    floors: room.floors,
    solver: new BoxCollisionSolver(room.solids, room.floors),
    cutaway,
    details: null,
    registry: new InteractableRegistry(),
    people: [],
    mood,
    backdrop: 0x05070a,
    furthest,
  }
}
