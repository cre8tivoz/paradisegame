import { Box3, Vector3 } from 'three'
import { createHitProxy } from '../world/hitProxy.ts'
import type { Billboard } from '../sprites/billboard.ts'

/**
 * Rosie as a sprite at her two stations.
 *
 * Positions, dialogue IDs and look lines mirror STATIONS in src/npc/rosie.ts.
 * That module loads the missing rosie.glb and stays unused; this controller
 * drives the existing sprite sheet instead.
 */

export type RosieStationId = 'reception' | 'parlour'

export interface RosieStationDef {
  readonly position: Vector3
  /** World facing for the billboard view picker (0 = +Z). */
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
}

const GIRTH = 0.25
const STAND_HEIGHT = 1.7

export class RosieSprite {
  readonly billboard: Billboard
  readonly hitProxy: ReturnType<typeof createHitProxy>
  /** Dynamic collision box; rewritten in place when she moves station. */
  readonly solid = new Box3()
  private stationId: RosieStationId = 'reception'

  constructor(billboard: Billboard) {
    this.billboard = billboard
    billboard.root.name = 'rosie'
    // Generous proxy parented to the root, so it follows her station change.
    this.hitProxy = createHitProxy('rosie', [0.9, 2.0, 0.9], [0, 1.0, 0], 0, billboard.root)
    this.place('reception')
  }

  get station(): RosieStationId {
    return this.stationId
  }

  get current(): RosieStationDef {
    return ROSIE_STATIONS[this.stationId]
  }

  get position(): Vector3 {
    return this.billboard.root.position
  }

  setStation(id: RosieStationId): void {
    if (id === this.stationId) {
      return
    }
    this.place(id)
  }

  update(cameraYaw: number): void {
    this.billboard.update(cameraYaw)
  }

  private place(id: RosieStationId): void {
    this.stationId = id
    const station = ROSIE_STATIONS[id]
    this.billboard.setPosition(station.position.x, station.position.y, station.position.z)
    this.billboard.facing = station.facing
    this.billboard.root.rotation.y = 0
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
