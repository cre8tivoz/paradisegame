import type { Object3D } from 'three'
import { officeThings, person, things } from '../chapter2/things.ts'
import type { InteractableRegistry } from '../game/interactables.ts'
import type { Office } from '../world/chapter2/office.ts'
import type { Interview } from '../world/chapter4/interview.ts'

/** What Miller can look at, use or talk to in Chapter 4. */

export function searchThings(registry: InteractableRegistry, office: Office): void {
  officeThings(registry, office)
  const { group, props } = office
  things(registry, group, {
    'so.deed': { object: props.deed, size: [0.3, 0.34, 0.5], at: [3.67, 0.9, 3.3], stand: [3.5, 0, 2.35], range: 1.5 },
    'so.birth': { object: props.birth, size: [0.3, 0.34, 0.5], at: [3.99, 0.9, 3.3], stand: [3.6, 0, 2.35], range: 1.5 },
  })
}

export function interviewThings(registry: InteractableRegistry, { group, props }: Interview, sterling: Object3D): void {
  things(registry, group, {
    'ir.recorder': { object: props.recorder, size: [0.52, 0.3, 0.36], at: [-0.56, 0.86, 0.42], stand: [-1.35, 0, 0.35], range: 1.0 },
    'ir.mirror': { object: props.mirror, size: [0.2, 1.1, 2.1], at: [-3.0, 1.62, 0.1], stand: [-2.3, 0, 0.1], range: 1.1 },
    'ir.clock': { object: props.clock, size: [0.42, 0.42, 0.2], at: [-0.95, 2.12, 2.6], stand: [-0.95, 0, 1.95], range: 1.1 },
    'ir.notice': { object: props.notice, size: [0.95, 0.65, 0.2], at: [1.35, 1.78, 2.6], stand: [1.6, 0, 2.05], range: 1.0 },
    'ir.chair': { object: props.chair, size: [0.5, 0.9, 0.5], at: [1.02, 0.45, 1.42], stand: [1.75, 0, 1.4], range: 1.0 },
    'ir.radiator': { object: props.radiator, size: [1.3, 0.8, 0.25], at: [-2.05, 0.5, 2.55], stand: [-2.05, 0, 1.95], range: 1.0 },
    'ir.door': { object: props.door, size: [0.24, 2.1, 1.0], at: [3.06, 1.05, -1.45], stand: [2.45, 0, -1.45], range: 1.0 },
    'ir.cup': { object: props.cup, size: [0.16, 0.2, 0.16], at: [0.36, 0.84, 0.72], stand: [1.3, 0, 0.5], range: 1.1 },
  })
  person(registry, 'ir.sterling', sterling, null, [0.42, 0, -0.42], 1.95)
  registry.get('ir.sterling')!.proxy.scale.y = 0.72
  registry.get('ir.sterling')!.proxy.position.y = 0.74
}

/** Things in Room 1A worth another look, off the first day's list. */
const ROOM_1A = ['1a.map', '1a.wardrobe', '1a.drawer', '1a.magazines', '1a.sash']

export function roomThings(registry: InteractableRegistry, before: InteractableRegistry): void {
  copy(registry, before, ROOM_1A)
}

/** What there is to look at on the way out. */
const STREET = ['lodge.phone', 'lodge.desk', 'lodge.parlour-table', 'lodge.tv', 'lodge.lamp', 'lodge.commodore', 'kitchen.sink', 'kitchen.stove', 'kitchen.table', 'kitchen.fridge', 'verandah.stairs', 'yard.shed', 'yard.hoist']

export function dawnThings(registry: InteractableRegistry, before: InteractableRegistry): void {
  copy(registry, before, STREET)
}

function copy(registry: InteractableRegistry, before: InteractableRegistry, ids: readonly string[]): void {
  for (const id of ids) {
    const entry = before.get(id)
    if (entry !== undefined) registry.add({ ...entry, evidenceId: undefined, examine: undefined, standPoint: entry.standPoint.clone(), active: true })
  }
}
