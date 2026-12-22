import { Box3, Vector3 } from 'three'
import { createHitProxy } from '../world/hitProxy.ts'
import type { Character } from '../characters/character.ts'

/**
 * Rosie at her two stations.
 */

export type RosieStationId = 'reception' | 'parlour' | 'footpath'

export interface RosieStationDef {
  readonly position: Vector3
  /** World facing (0 = +Z). */
  readonly facing: number
  readonly dialogueId: string
  readonly description: string
  readonly standPoint: Vector3
}

export const ROSIE_STATIONS: Readonly<Record<RosieStationId, RosieStationDef>> = {
  reception: {
    position: new Vector3(3.5, 0, 3.15),
    // Behind the desk, facing the entrance (-Z).
    facing: Math.PI,
    dialogueId: 'rosie.reception',
    description: 'Rosie in her infamous cardigan, glasses pushed up.',
    standPoint: new Vector3(3.5, 0, 1.5),
  },
  parlour: {
    position: new Vector3(-3.05, 0, 0.75),
    // Near the street window, facing into the parlour (+Z).
    facing: 0,
    dialogueId: 'rosie.parlour',
    description: "She's at the window now. Cigarette going.",
    standPoint: new Vector3(-2.35, 0, 1.05),
  },
  /** Chapter 4: out the front at first light, watching the car go. */
  footpath: {
    position: new Vector3(-1.05, -0.72, -3.15),
    facing: Math.PI - 0.35,
    dialogueId: '',
    description: 'Rosie, out on the footpath in her cardigan.',
    standPoint: new Vector3(-0.55, -0.72, -4.0),
  },
}

const GIRTH = 0.25
const STAND_HEIGHT = 1.7

export class RosieNpc {
  readonly body: Character
  readonly hitProxy: ReturnType<typeof createHitProxy>
  /** Dynamic collision box; rewritten in place when she moves station. */
  readonly solid = new Box3()
  private stationId: RosieStationId = 'reception'

  constructor(body: Character) {
    this.body = body
    body.root.name = 'rosie'
    // Generous proxy parented to the root, so it follows her station change.
    this.hitProxy = createHitProxy('rosie', [0.9, 2.0, 0.9], [0, 1.0, 0], 0, body.root)
    this.place('reception')
  }

  get station(): RosieStationId {
    return this.stationId
  }

  get current(): RosieStationDef {
    return ROSIE_STATIONS[this.stationId]
  }

  get position(): Vector3 {
    return this.body.root.position
  }

  setStation(id: RosieStationId): void {
    if (id === this.stationId) {
      return
    }
    this.place(id)
  }

  /** She stays where she is, but keeps an eye on Miller when he is near. */
  update(delta: number, miller: Vector3): void {
    this.body.lookAt = miller.distanceTo(this.position) < 6 ? miller : null
    this.body.animate(delta, 0)
  }

  private place(id: RosieStationId): void {
    this.stationId = id
    const station = ROSIE_STATIONS[id]
    this.body.facing = station.facing
    this.body.setPosition(station.position.x, station.position.y, station.position.z)
    this.solid.min.set(
      station.position.x - GIRTH,
      station.position.y,
      station.position.z - GIRTH,
    )
    this.solid.max.set(
      station.position.x + GIRTH,
      station.position.y + STAND_HEIGHT,
      station.position.z + GIRTH,
    )
  }
}
