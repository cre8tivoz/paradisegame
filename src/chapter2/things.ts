import { type Object3D, Vector3 } from 'three'
import type { Interactable, InteractableRegistry } from '../game/interactables.ts'
import type { Bar } from '../world/chapter2/bar.ts'
import { BAR_AT } from '../world/chapter2/bar.ts'
import type { Office } from '../world/chapter2/office.ts'
import type { Station } from '../world/chapter2/station.ts'
import { createHitProxy } from '../world/hitProxy.ts'
import { FIRST_FLOOR } from '../world/layout.ts'
import type { Lodge } from '../world/lodge.ts'
import { BAR_LOOK, CAR_LOOK, COMPLAINT_LOOK, OFFICE_BOOKS_LOOK, OFFICE_CERTIFICATES_LOOK, OFFICE_CLOCK_LOOK, OFFICE_COATS_LOOK, OFFICE_WINDOW_LOOK, LODGE_CLOCK_LOOK, LODGE_KEYS_LOOK, LODGE_PARLOUR_LOOK, LODGE_WINDOW_LOOK, STATION_LOOK, TAPE_LOOK } from './lines.ts'

/** What Miller can look at, use or talk to in Chapter 2, place by place. */

type Triple = readonly [number, number, number]

interface Thing {
  readonly object: Object3D
  readonly size: Triple
  readonly at: Triple
  readonly stand: Triple
  readonly range: number
  readonly look?: string
  readonly storey?: 0 | 1
}

export function things(registry: InteractableRegistry, parent: Object3D, list: Readonly<Record<string, Thing>>): void {
  for (const [id, thing] of Object.entries(list)) {
    const storey = thing.storey ?? 0
    registry.add({
      id,
      object: thing.object,
      proxy: createHitProxy(id, [...thing.size], [...thing.at], storey, parent),
      description: thing.look ?? '',
      standPoint: parent.localToWorld(new Vector3(...thing.stand)),
      range: thing.range,
      storey,
      active: true,
    })
  }
}

/** Somebody to talk to. Their proxy goes wherever they go. */
export function person(registry: InteractableRegistry, id: string, root: Object3D, proxy: Object3D | null, stand: Triple, range: number): Interactable {
  const entry: Interactable = {
    id,
    object: root,
    proxy: proxy ?? createHitProxy(id, [0.95, 2.05, 0.85], [0, 1.02, 0], 0, root),
    description: '',
    standPoint: new Vector3(...stand),
    range,
    storey: 0,
    active: true,
    npc: id === 'moretti' ? 'moretti' : 'person',
  }
  registry.add(entry)
  return entry
}

export function stationThings(registry: InteractableRegistry, { group, props }: Station): void {
  things(registry, group, {
    'ps.terminal': { object: props.terminal, size: [0.98, 0.95, 0.66], at: [1.12, 1.15, 2.18], stand: [0.55, 0, 1.26], range: 1.45 },
    'ps.complaint': { object: props.complaint, size: [0.6, 0.62, 0.36], at: [1.95, 1.08, 1.93], stand: [1.2, 0, 1.3], range: 1.4, look: COMPLAINT_LOOK },
    'ps.files': { object: props.files, size: [0.62, 1.46, 1.9], at: [-4.86, 0.7, 1.35], stand: [-4.12, 0, 1.35], range: 1.35, look: STATION_LOOK.files },
    'ps.board': { object: props.board, size: [1.74, 1.08, 0.24], at: [-1.35, 1.98, 3.67], stand: [-1.35, 0, 3.02], range: 1.25, look: STATION_LOOK.board },
    'ps.window': { object: props.window, size: [1.72, 1.42, 0.24], at: [-3.55, 1.87, 3.67], stand: [-3.55, 0, 3.02], range: 1.35 },
    'ps.printer': { object: props.printer, size: [0.96, 0.76, 0.62], at: [4.0, 1.0, 3.25], stand: [3.98, 0, 2.38], range: 1.4 },
    'ps.clock': { object: props.clock, size: [0.66, 0.66, 0.24], at: [0.42, 2.38, 3.65], stand: [0.42, 0, 3.12], range: 1.3 },
    'ps.door': { object: props.door, size: [0.24, 2.1, 1.1], at: [5.36, 1.05, 1.1], stand: [4.7, 0, 1.1], range: 1.1 },
  })
}

export function officeThings(registry: InteractableRegistry, { group, props }: Office): void {
  things(registry, group, {
    'so.ledger': { object: props.ledger, size: [0.62, 0.24, 0.48], at: [0.66, 0.99, 2.18], stand: [1.18, 0, 1.4], range: 1.65 },
    'so.diary': { object: props.diary, size: [0.46, 0.2, 0.34], at: [2.02, 0.99, 2.22], stand: [1.42, 0, 1.4], range: 1.65 },
    'so.files': { object: props.files, size: [0.55, 1.1, 1.6], at: [-5, 0.7, 1.35], stand: [-4.05, 0, 1.35], range: 1.75 },
    'so.safe': { object: props.safe, size: [1.1, 1.42, 0.6], at: [3.83, 0.72, 3.36], stand: [3.55, 0, 2.15], range: 1.85 },
    'so.books': { object: props.books, size: [1.0, 2.4, 0.4], at: [-4.51, 1.35, 3.48], stand: [-4.45, 0, 2.55], range: 1.95, look: OFFICE_BOOKS_LOOK },
    'so.certificates': { object: props.certificates, size: [1.2, 1.25, 0.22], at: [-1.15, 2.05, 3.58], stand: [-1.15, 0, 2.7], range: 2, look: OFFICE_CERTIFICATES_LOOK },
    'so.window': { object: props.window, size: [1.95, 1.55, 0.26], at: [-2.85, 1.88, 3.6], stand: [-2.9, 0, 2.75], range: 1.9, look: OFFICE_WINDOW_LOOK },
    'so.coats': { object: props.coats, size: [0.8, 1.9, 0.6], at: [4.3, 1.0, -2.35], stand: [3.55, 0, -2.0], range: 1.65, look: OFFICE_COATS_LOOK },
    'so.clock': { object: props.clock, size: [0.44, 0.44, 0.22], at: [-0.05, 2.4, 3.6], stand: [-0.65, 0, 2.6], range: 1.8, look: OFFICE_CLOCK_LOOK },
    'so.door': { object: props.door, size: [0.24, 2.1, 1.1], at: [5.36, 1.05, 1.1], stand: [4.7, 0, 1.1], range: 1.1 },
  })
}

/** Things from Chapter 1 that read the same the day after. */
const UNCHANGED = ['lodge.phone', 'lodge.parlour-table', 'lodge.tv', 'lodge.lamp', 'lodge.commodore', 'kitchen.sink', 'kitchen.stove', 'kitchen.table', 'kitchen.fridge', 'verandah.stairs', 'yard.shed', 'yard.hoist']

export function streetThings(registry: InteractableRegistry, before: InteractableRegistry, lodge: Lodge, bar: Bar): void {
  for (const id of UNCHANGED) {
    const entry = before.get(id)
    if (entry !== undefined) registry.add({ ...entry, standPoint: entry.standPoint.clone(), ...(id === 'lodge.commodore' ? { description: CAR_LOOK } : {}) })
  }
  bar.group.updateWorldMatrix(true, false)
  things(registry, bar.group, {
    'mb.counter': { object: bar.props.counter, size: [1.0, 0.6, 0.5], at: [1.02, 1.35, 5.06], stand: [1.25, 0, 4.25], range: 1.1, look: BAR_LOOK.counter },
    'mb.shelves': { object: bar.props.shelves, size: [5.2, 1.4, 0.5], at: [1.8, 1.75, 6.95], stand: [1.6, 0, 4.25], range: 2.7, look: BAR_LOOK.shelves },
    'mb.till': { object: bar.props.till, size: [0.6, 0.6, 0.5], at: [3.75, 1.4, 5.08], stand: [3.9, 0, 4.2], range: 1.2 },
    'mb.window': { object: bar.props.window, size: [2.8, 1.7, 0.25], at: [-2.85, 1.67, 0.05], stand: [-1.9, 0, 0.75], range: 1.4, look: BAR_LOOK.window },
    'mb.booth': { object: bar.props.booth, size: [2.4, 1.0, 1.4], at: [-4.0, 0.55, 1.0], stand: [-2.25, 0, 1.3], range: 1.2 },
    'mb.jukebox': { object: bar.props.jukebox, size: [0.62, 1.6, 0.9], at: [5.09, 0.8, 2.6], stand: [4.2, 0, 2.6], range: 1.2, look: BAR_LOOK.jukebox },
    'mb.photos': { object: bar.props.photos, size: [2.4, 0.8, 0.2], at: [-3.65, 1.9, 7.1], stand: [-3.4, 0, 6.4], range: 1.2, look: BAR_LOOK.photos },
    'mb.dartboard': { object: bar.props.dartboard, size: [0.24, 0.7, 0.7], at: [-5.28, 1.73, 6.22], stand: [-4.6, 0, 6.3], range: 1.2, look: BAR_LOOK.dartboard },
    'mb.pool': { object: bar.props.pool, size: [1.4, 0.9, 2.3], at: [-3.55, 0.5, 4.5], stand: [-2.25, 0, 4.9], range: 1.2, look: BAR_LOOK.pool },
  })
  const F = FIRST_FLOOR
  const { props } = lodge
  things(registry, lodge.group, {
    'pl.register': { object: props.register, size: [0.6, 0.35, 0.5], at: [3.66, 1.22, 2.31], stand: [3.66, 0, 1.5], range: 1.2 },
    'pl.ledger': { object: props.ledger, size: [0.8, 0.35, 0.5], at: [4.36, 1.22, 2.31], stand: [4.36, 0, 1.5], range: 1.2 },
    'pl.keys': { object: props.keyRack, size: [2.6, 1.2, 0.25], at: [3.9, 1.92, 4.94], stand: [2.75, 0, 3.95], range: 1.4, look: LODGE_KEYS_LOOK },
    'pl.window': { object: props.desk, size: [1.2, 1.5, 0.25], at: [3.1, 1.6, 0.12], stand: [3.1, 0, 0.85], range: 1.2, look: LODGE_WINDOW_LOOK },
    'pl.stairs': { object: props.stairs, size: [0.5, 1.5, 0.6], at: [-0.36, 0.8, 5.4], stand: [-0.6, 0, 4.7], range: 1.0 },
    'pl.parlour': { object: props.parlourTable, size: [0.3, 2.0, 0.3], at: [-1.72, 1.0, 1.78], stand: [-1.05, 0, 1.75], range: 1.0, look: LODGE_PARLOUR_LOOK },
    'pl.clock': { object: props.hallClock, size: [0.2, 0.48, 0.48], at: [1.54, 2.12, 3.72], stand: [0.85, 0, 3.45], range: 1.2, look: LODGE_CLOCK_LOOK },
    'pl.case': { object: props.suitcase, size: [0.56, 0.55, 0.42], at: [1.24, 0.26, 4.86], stand: [0.3, 0, 4.8], range: 1.0 },
    'pl.tape': { object: props.tape, size: [0.24, 2.0, 1.25], at: [1.62, F + 1.0, 4.12], stand: [1.0, F, 4.12], range: 1.2, look: TAPE_LOOK, storey: 1 },
  })
}

/** Where to talk to the barman from. */
export const BARMAN_STAND: Triple = [BAR_AT.x + 1.25, BAR_AT.y, BAR_AT.z + 4.2]
