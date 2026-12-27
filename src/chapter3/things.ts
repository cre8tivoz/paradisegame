import { person, things } from '../chapter2/things.ts'
import type { InteractableRegistry } from '../game/interactables.ts'
import type { Station } from '../world/chapter2/station.ts'
import { BARROW_STAND, type Bank, COUNTER_AT } from '../world/chapter3/bank.ts'
import { type Pier, RAKOV_AT } from '../world/chapter3/pier.ts'
import { FIRST_FLOOR } from '../world/layout.ts'
import type { Lodge } from '../world/lodge.ts'
import type { Object3D } from 'three'

/** What Miller can look at, use or talk to that is new in Chapter 3. */

/** On his desk, where the complaint was. */
export function reportThing(registry: InteractableRegistry, { group, props }: Station): void {
  things(registry, group, {
    'ps.report': { object: props.complaint, size: [0.6, 0.62, 0.36], at: [1.95, 1.08, 1.93], stand: [1.2, 0, 1.3], range: 1.4 },
  })
  registry.get('ps.complaint')!.active = false
}

export function bankThings(registry: InteractableRegistry, { group, props }: Bank, teller: Object3D, barrow: Object3D): void {
  things(registry, group, {
    'bk.card': { object: props.card, size: [0.34, 0.2, 0.3], at: [0.29, 1.13, 1.28], stand: [0.22, 0, 0.62], range: 1.1 },
    'bk.statement': { object: props.statement, size: [0.34, 0.2, 0.36], at: [-0.32, 1.13, 1.28], stand: [-0.25, 0, 0.62], range: 1.1 },
    'bk.account': { object: props.ledger, size: [0.44, 0.16, 0.32], at: [2.62, 1.1, 1.3], stand: [2.62, 0, 0.72], range: 1.5 },
    'bk.slips': { object: props.slips, size: [0.34, 0.24, 0.24], at: [3.12, 1.14, 1.31], stand: [3.12, 0, 0.72], range: 1.5 },
    'bk.calendar': { object: props.calendar, size: [0.24, 0.22, 0.14], at: [2.12, 1.14, 1.32], stand: [2.12, 0, 0.72], range: 1.5 },
    'bk.bench': { object: props.bench, size: [0.6, 1.3, 2.1], at: [-5.1, 0.65, -0.7], stand: [-4.4, 0, -0.7], range: 1.1 },
    'bk.rates': { object: props.rates, size: [0.2, 1.4, 1.1], at: [5.3, 1.88, -1.0], stand: [4.5, 0, -1.0], range: 1.2 },
    'bk.vault': { object: props.vault, size: [1.9, 2.1, 0.5], at: [3.35, 1.1, 3.5], stand: [3.2, 0, 0.72], range: 2.9 },
    'bk.camera': { object: props.camera, size: [0.7, 0.5, 0.6], at: [5.05, 2.85, 0.42], stand: [4.3, 0, 0.3], range: 1.2 },
    'bk.clock': { object: props.clock, size: [0.5, 0.5, 0.2], at: [-0.55, 2.3, 3.7], stand: [-1.2, 0, 0.72], range: 3.1 },
    'bk.seats': { object: props.seats, size: [1.9, 1.0, 0.7], at: [-3.1, 0.5, -3.1], stand: [-3.1, 0, -2.3], range: 1.0 },
    'bk.door': { object: props.door, size: [1.8, 2.3, 0.24], at: [2.4, 1.15, -3.62], stand: [2.4, 0, -2.85], range: 1.1 },
  })
  person(registry, 'bk.teller', teller, null, COUNTER_AT, 2.1)
  person(registry, 'bk.barrow', barrow, null, BARROW_STAND, 2.1)
}

export function pierThings(registry: InteractableRegistry, { group, props }: Pier, rakov: Object3D): void {
  things(registry, group, {
    'sk.rod': { object: props.rod, size: [0.5, 1.3, 0.5], at: [2.3, 0.65, 8.38], stand: [1.5, 0, 8.05], range: 1.1 },
    'sk.tackle': { object: props.tackle, size: [0.95, 0.5, 0.45], at: [1.78, 0.25, 8.88], stand: [1.2, 0, 8.3], range: 1.0 },
    'sk.coat': { object: props.coat, size: [0.6, 0.65, 0.6], at: [0.98, 0.33, 9.35], stand: [0.25, 0, 9.35], range: 1.0 },
    'sk.kiosk': { object: props.kiosk, size: [3.4, 1.6, 0.4], at: [0, 1.6, 13.5], stand: [0, 0, 11.7], range: 2.0 },
    'sk.yachts': { object: props.yachts, size: [0.3, 1.2, 2.6], at: [-2.7, 1.3, 4.5], stand: [-1.9, 0, 4.5], range: 1.1 },
    'sk.city': { object: props.city, size: [0.3, 1.2, 2.6], at: [2.7, 1.3, -2.8], stand: [1.9, 0, -2.8], range: 1.1 },
    'sk.steps': { object: props.steps, size: [5.2, 2.4, 0.5], at: [0, 1.2, -15], stand: [0, 0, -14.1], range: 1.4 },
  })
  person(registry, 'sk.rakov', rakov, null, [0.6, 0, RAKOV_AT[2] - 0.3], 1.9)
}

export function room4Things(registry: InteractableRegistry, lodge: Lodge): void {
  const F = FIRST_FLOOR
  const { props } = lodge.room4
  things(registry, lodge.group, {
    'pl.room4': { object: props.door, size: [0.3, 2.1, 1.0], at: [1.6, F + 1.05, 8.55], stand: [0.95, F, 8.55], range: 1.2, storey: 1 },
    'r4.glass': { object: props.glass, size: [0.45, 0.5, 0.75], at: [6.2, F + 1.3, 9.5], stand: [5.5, F, 9.45], range: 1.2, storey: 1 },
    'r4.bin': { object: props.bin, size: [0.4, 0.45, 0.4], at: [4.92, F + 0.2, 10.18], stand: [4.95, F, 9.5], range: 1.1, storey: 1 },
    'r4.wardrobe': { object: props.wardrobe, size: [1.1, 2.0, 0.6], at: [2.47, F + 1.0, 10.15], stand: [2.5, F, 9.15], range: 1.3, storey: 1 },
    'r4.bed': { object: props.bed, size: [2.0, 0.75, 0.95], at: [5.3, F + 0.38, 7.9], stand: [5.1, F, 8.85], range: 1.2, storey: 1 },
    'r4.table': { object: props.table, size: [1.1, 0.3, 0.5], at: [3.95, F + 0.82, 10.1], stand: [4.15, F, 9.45], range: 1.0, storey: 1 },
    'r4.window': { object: props.window, size: [1.2, 1.3, 0.25], at: [3.95, F + 1.65, 10.5], stand: [3.95, F, 9.4], range: 1.3, storey: 1 },
  })
}
