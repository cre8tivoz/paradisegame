import { Box3, type Object3D, type Vector3 } from 'three'

/**
 * Plain registry of things Miller can select. It adds no geometry: each entry
 * points at an existing prop or NPC, an invisible hit proxy, and the data the
 * interaction flow needs.
 */

export interface Interactable {
  readonly id: string
  /** Visual object, used when a bagged prop must be hidden. */
  readonly object: Object3D
  /** The only mesh picked for this entry. */
  readonly proxy: Object3D
  description: string
  examine?: string
  evidenceId?: string
  taggable?: boolean
  /** Dialogue graph id for a talkable NPC, or the current station graph. */
  dialogueId?: string
  standPoint: Vector3
  range: number
  storey: 0 | 1
  active: boolean
  /** `person` is anyone else to talk to. */
  npc?: 'rosie' | 'moretti' | 'person'
  /** NPCs need their stand point found near their current position. */
  dynamicStand?: boolean
  /** Optional dynamic availability, for an NPC busy with a task. */
  isSelectable?: () => boolean
}

export class InteractableRegistry {
  private readonly entries = new Map<string, Interactable>()

  add(entry: Interactable): void {
    entry.proxy.userData.interactableId = entry.id
    this.entries.set(entry.id, entry)
  }

  get(id: string): Interactable | undefined {
    return this.entries.get(id)
  }

  all(): Interactable[] {
    return [...this.entries.values()]
  }

  get size(): number {
    return this.entries.size
  }

  /** Drop every entry, e.g. when the story moves to a new room. */
  clear(): void {
    this.entries.clear()
  }

  fromProxy(proxy: Object3D): Interactable | undefined {
    const id: unknown = proxy.userData?.interactableId
    return typeof id === 'string' ? this.entries.get(id) : undefined
  }

  /** True when the object and every parent are visible. */
  isVisibleChain(object: Object3D): boolean {
    let current: Object3D | null = object
    while (current !== null) {
      if (!current.visible) {
        return false
      }
      current = current.parent
    }
    return true
  }

  /** Proxies that can be picked on the current storey. */
  activeProxies(storey: number): Object3D[] {
    const out: Object3D[] = []
    for (const entry of this.entries.values()) {
      if (!entry.active) {
        continue
      }
      if (entry.storey !== storey) {
        continue
      }
      if (entry.isSelectable !== undefined && !entry.isSelectable()) {
        continue
      }
      if (!this.isVisibleChain(entry.proxy)) {
        continue
      }
      out.push(entry.proxy)
    }
    return out
  }
}

const scratchBox = new Box3()

/** World-space bounds of a hit proxy. */
export function proxyWorldBox(proxy: Object3D, target: Box3 = scratchBox): Box3 {
  proxy.updateWorldMatrix(true, false)
  return target.setFromObject(proxy)
}

/**
 * Horizontal distance from Miller's feet to the proxy's world bounds.
 * Range is a floor-plane measurement, so a high windowsill or a long flight of
 * stairs is judged by the nearest part of the proxy, not its centre.
 */
export function distanceToProxy(playerFeet: Vector3, proxy: Object3D): number {
  const box = proxyWorldBox(proxy, scratchBox)
  const x = Math.min(Math.max(playerFeet.x, box.min.x), box.max.x)
  const z = Math.min(Math.max(playerFeet.z, box.min.z), box.max.z)
  return Math.hypot(playerFeet.x - x, playerFeet.z - z)
}

/** What the action buttons call each thing. Plain names; none of them says it matters. */
const NAMES: Readonly<Record<string, string>> = {
  '1a.needle': 'needle',
  '1a.temple': 'her temple',
  '1a.sling': 'the tie',
  '1a.frame': 'photo',
  '1a.sill': 'window sill',
  '1a.note': 'note',
  '1a.lighter': 'lighter',
  '1a.body': 'Crystal',
  '1a.sash': 'window',
  '1a.wardrobe': 'wardrobe',
  '1a.drawer': 'dresser',
  '1a.magazines': 'magazines',
  '1a.map': 'map',
  'lodge.desk': 'desk',
  'lodge.ashtray': 'ashtray',
  'lodge.phone': 'phone',
  'lodge.parlour-table': 'table',
  'lodge.tv': 'television',
  'lodge.lamp': 'lamp',
  'lodge.commodore': 'car',
  'lodge.diary': 'diary',
  'kitchen.sink': 'sink',
  'kitchen.stove': 'stove',
  'kitchen.table': 'table',
  'kitchen.fridge': 'fridge',
  'verandah.stairs': 'stairs',
  'yard.hammer': 'hammer',
  'yard.shed': 'shed',
  'yard.gate': 'gate',
  'yard.hoist': 'clothes line',
  rosie: 'Rosie',
  moretti: 'Moretti',
  'ps.terminal': 'terminal',
  'ps.complaint': 'printout',
  'ps.files': 'filing cabinets',
  'ps.board': 'noticeboard',
  'ps.window': 'window',
  'ps.printer': 'printer',
  'ps.clock': 'clock',
  'ps.door': 'door',
  'mb.barman': 'barman',
  'mb.counter': 'beer taps',
  'mb.shelves': 'bottles',
  'mb.till': 'till',
  'mb.window': 'window',
  'mb.booth': 'booth',
  'mb.jukebox': 'jukebox',
  'mb.photos': 'photos',
  'mb.dartboard': 'dartboard',
  'mb.pool': 'pool table',
  'pl.mark': 'Mark',
  'pl.register': 'guest register',
  'pl.ledger': 'rent book',
  'pl.keys': 'keys',
  'pl.window': 'window',
  'pl.stairs': 'stairs',
  'pl.parlour': 'parlour door',
  'pl.clock': 'clock',
  'pl.case': 'suitcase',
  'pl.tape': 'police tape',
  'so.sterling': 'Sterling',
  'so.ledger': 'ledger',
  'so.diary': 'desk diary',
  'so.files': 'filing cabinets',
  'so.safe': 'safe',
  'so.books': 'law reports',
  'so.certificates': 'certificates',
  'so.window': 'window',
  'so.coats': 'coat stand',
  'so.clock': 'clock',
  'so.door': 'door',
  'so.deed': 'trust papers',
  'so.birth': 'birth certificate',
  '1a.mark': 'Mark',
  'ir.sterling': 'Sterling',
  'ir.recorder': 'tape recorder',
  'ir.mirror': 'mirror',
  'ir.clock': 'clock',
  'ir.notice': 'signs',
  'ir.chair': 'spare chair',
  'ir.radiator': 'radiator',
  'ir.door': 'door',
  'ir.cup': 'tea',
  'ps.report': 'lab report',
  'bk.teller': 'the teller',
  'bk.barrow': 'Mr Barrow',
  'bk.account': 'trust ledger',
  'bk.slips': 'withdrawal slips',
  'bk.calendar': 'desk calendar',
  'bk.card': 'signature card',
  'bk.statement': 'bank statement',
  'bk.bench': 'writing bench',
  'bk.rates': 'interest rates',
  'bk.vault': 'vault',
  'bk.camera': 'security camera',
  'bk.clock': 'clock',
  'bk.seats': 'seats',
  'bk.door': 'door',
  'sk.rakov': 'Rakov',
  'sk.rod': 'fishing rod',
  'sk.tackle': 'tackle box',
  'sk.coat': 'coat',
  'sk.kiosk': 'kiosk',
  'sk.yachts': 'yachts',
  'sk.city': 'city',
  'sk.steps': 'pier gate',
  'pl.room4': 'Room 4',
  'r4.glass': 'glass',
  'r4.bin': 'bin',
  'r4.wardrobe': 'wardrobe',
  'r4.bed': 'bed',
  'r4.table': 'table',
  'r4.window': 'window',
}

export function nameOf(id: string): string {
  return NAMES[id] ?? ''
}
