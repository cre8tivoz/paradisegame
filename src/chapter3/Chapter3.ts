import { Box3, MathUtils, type Object3D, Vector3 } from 'three'
import { getEvidence } from '../case/evidence.ts'
import type { Pair } from '../case/casework.ts'
import type { StoryHost } from '../chapter2/Chapter2.ts'
import { LODGE_LEDGER_LOOK_TALKED, LODGE_REGISTER_LOOK_TALKED, LODGE_STAIRS_LOOK_TALKED, BAR_BOOTH_LOOK_TALKED, BAR_TILL_LOOK_TALKED } from '../chapter2/lines.ts'
import { Overlays, type Trip } from '../chapter2/overlays.ts'
import { BARMAN_STAND, person, stationThings, streetThings } from '../chapter2/things.ts'
import { Character, loadCharacter } from '../characters/character.ts'
import type { DialogueGraph } from '../dialogue/graph.ts'
import * as talk from '../dialogue/graphs/chapter3.ts'
import type { DialogueEndReason } from '../dialogue/runner.ts'
import { InteractableRegistry, type Interactable } from '../game/interactables.ts'
import { type Place, roomPlace } from '../game/place.ts'
import { LODGE_INSIDE } from '../systems/cutaway.ts'
import type { ActionLabel } from '../ui/controls.ts'
import { lodgeMaterials } from '../world/chapter1/groundFloor.ts'
import { BAR_AT, BAR_INSIDE, BARMAN_AT } from '../world/chapter2/bar.ts'
import { buildStation, type Station } from '../world/chapter2/station.ts'
import { BARROW_AT, type Bank, buildBank, TELLER_AT } from '../world/chapter3/bank.ts'
import { buildPier, type Pier, RAKOV_AT } from '../world/chapter3/pier.ts'
import { MOODS } from '../world/daylight.ts'
import { FIRST_FLOOR, HALL_X1, LODGE_RIGHT } from '../world/layout.ts'
import * as lines from './lines.ts'
import { type Chapter3Phase, type Chapter3Place, type Chapter3Save, destinations, evidenceSoFar, handSettled, newProgress, objective, type Progress, type Whereabouts } from './story.ts'
import { bankThings, pierThings, reportThing, room4Things } from './things.ts'

/**
 * Chapter 3, "The Money": the bank, the pier, and Mark's room after dark.
 * Built the way Chapter 2 is. New here: the notebook is back, and two things in
 * it can be held side by side; and Rosie has to be shown something.
 */

type Spot = readonly [x: number, y: number, z: number, yaw: number]

interface Arrival {
  readonly place: Chapter3Place
  readonly miller: Spot
  readonly moretti: Spot
}

const PATH = -0.72
const ARRIVALS = {
  desk: { place: 'station', miller: [0.55, 0, 0.7, 0.9], moretti: [3.12, 0, 1.3, -1.9] },
  station: { place: 'station', miller: [4.35, 0, 0.35, -1.35], moretti: [3.12, 0, 1.3, 2.58] },
  bank: { place: 'bank', miller: [2.1, 0, -2.2, -0.5], moretti: [3.6, 0, -2.3, -0.7] },
  lodge: { place: 'street', miller: [0, PATH, -3.3, 0], moretti: [1.25, PATH, -3.6, -0.3] },
  pier: { place: 'pier', miller: [0, 0, -8.5, 0], moretti: [1.1, 0, -9.6, 0] },
} as const satisfies Record<string, Arrival>

const POSTS = {
  bar: [BAR_AT.x + 4.35, BAR_AT.z + 1.75, -0.7],
  lodge: [1.1, 1.75, -0.6],
  room4: [3.45, 7.8, 0.3],
} as const

const TRIPS: Readonly<Record<Chapter3Place, Trip>> = {
  bank: { id: 'bank', name: 'Southern Savings Bank', detail: 'Fitzroy Street' },
  pier: { id: 'pier', name: 'St Kilda Pier', detail: 'Rakov fishes there at sundown' },
  street: { id: 'street', name: 'Grey Street', detail: "Mahoney's Bar and the Paradise Lodge" },
  station: { id: 'station', name: 'St Kilda Police Station', detail: 'Your desk' },
}

/** What Miller could put in front of Rosie. */
const SHOWN = ['register', 'rentbook', 'statement', 'complaint', 'trust', 'frame'] as const

const ROOM_4_INSIDE = new Box3(new Vector3(HALL_X1, FIRST_FLOOR - 0.5, 7.3), new Vector3(LODGE_RIGHT, FIRST_FLOOR + 3, 10.6))

export interface Chapter3Host extends StoryHost {
  save(progress: Chapter3Save): void
  /** Make the notebook hold what he has. */
  setEvidence(found: readonly string[]): void
  /** Chapter 4 takes over. Called on black. */
  finish(): Promise<void>
}

/** Fetch the people who are only in this chapter. */
export async function loadChapter3Cast(): Promise<void> {
  await Promise.all([loadCharacter('barman'), loadCharacter('teller'), loadCharacter('barrow'), loadCharacter('rakov')])
}

export class Chapter3 {
  readonly hasNotebook = true
  readonly progress: Progress
  private readonly host: Chapter3Host
  private readonly overlays: Overlays
  private readonly street: Place
  private readonly station: Station
  private readonly stationPlace: Place
  private bank: { place: Place; built: Bank; teller: Character; barrow: Character } | null = null
  private pier: { place: Place; built: Pier; rakov: Character } | null = null
  private readonly barman: Character
  private readonly barmanSolid = new Box3()
  private here: Chapter3Place = 'station'
  private indoors: Whereabouts = null
  private travelling = false
  /** A match has just been made, and Moretti should be shown it. */
  private matched = false
  private readonly talkers = new Map<string, Vector3>()

  /** The cast must be loaded first. */
  constructor(host: Chapter3Host, saved?: Chapter3Save) {
    this.host = host
    this.progress = { ...(saved?.progress ?? newProgress()) }
    this.overlays = new Overlays(host.hud, () => {
      host.setCovered(false)
      host.refreshLook()
      this.paperDown()
    })
    const { lodge, rosie, moretti } = host

    lodge.setNextDay(true)
    this.putAwayYesterday(true)
    rosie.setStation('reception')
    this.barman = Character.from('barman', 1)
    this.barman.facing = Math.PI
    this.barman.setPosition(BARMAN_AT.x, BARMAN_AT.y, BARMAN_AT.z)
    host.street.root.add(this.barman.root)
    this.barmanSolid.copy(around(BARMAN_AT.x, BARMAN_AT.y, BARMAN_AT.z))
    host.street.solver.solids.push(this.barmanSolid)

    const registry = new InteractableRegistry()
    streetThings(registry, host.street.registry, lodge, lodge.bar)
    registry.get('pl.case')!.active = false
    room4Things(registry, lodge)
    person(registry, 'rosie', rosie.body.root, rosie.hitProxy, [3.5, 0, 1.5], 1.8)
    person(registry, 'mb.barman', this.barman.root, null, BARMAN_STAND, 1.9)
    person(registry, 'moretti', moretti.body.root, moretti.hitProxy, [0, PATH, -3], 1.8).dynamicStand = true
    this.street = {
      ...host.street,
      registry,
      people: [
        { body: rosie.body, reach: 9 },
        { body: moretti.body, reach: 20 },
        { body: this.barman, reach: 12 },
      ],
    }

    this.station = buildStation(lodgeMaterials())
    this.station.setMorning(true)
    this.station.setTerminalStage(3)
    this.stationPlace = roomPlace('station', host.camera, { ...this.station, solids: [...this.station.solids, ...moretti.solids] }, MOODS.morning)
    this.stationPlace.people.push({ body: moretti.body, reach: 20 })
    stationThings(this.stationPlace.registry, this.station)
    reportThing(this.stationPlace.registry, this.station)
    person(this.stationPlace.registry, 'moretti', moretti.body.root, moretti.hitProxy, [2.48, 0, 0.62], 2)

    this.talkers.set('rosie', rosie.position)
    this.talkers.set('barman', this.barman.root.position)
  }

  begin(saved?: Chapter3Save): void {
    const first = this.arrive(saved === undefined ? ARRIVALS.desk : this.arrivalFor(saved.place))
    this.overlays.fromBlack()
    // Written down straight away, so Chapter 3 can be picked from the start.
    this.changed()
    if (first !== null) this.host.talk(first)
  }

  get blocked(): boolean {
    return this.travelling || this.overlays.open !== null
  }

  // === Hooks for Game ===

  update(delta: number, elapsed: number): void {
    const { player, moretti, camera } = this.host
    const at = player.position
    if (this.here === 'street') {
      this.barman.lookAt = at.distanceTo(this.barman.root.position) < 5 ? at : null
      this.barman.animate(delta, 0)
      this.setIndoors(BAR_INSIDE.containsPoint(at) ? 'bar' : ROOM_4_INSIDE.containsPoint(at) ? 'room4' : LODGE_INSIDE.containsPoint(at) ? 'lodge' : null)
      this.arriveIndoors(at.z)
      this.postMoretti()
    } else if (this.here === 'station') {
      this.station.update(elapsed)
    } else if (this.here === 'bank' && this.bank !== null) {
      const { teller, barrow, built } = this.bank
      built.update(camera.position)
      for (const someone of [teller, barrow]) {
        someone.lookAt = at.distanceTo(someone.root.position) < 6 ? at : null
        someone.animate(delta, 0)
      }
    } else if (this.here === 'pier' && this.pier !== null) {
      const { rakov, built } = this.pier
      built.update(elapsed)
      const near = at.distanceTo(rakov.root.position) < 3.2
      // He watches the water until somebody comes close, then he turns round.
      const toMiller = Math.atan2(at.x - rakov.root.position.x, at.z - rakov.root.position.z)
      const want = near ? toMiller : Math.PI / 2
      const turn = MathUtils.euclideanModulo(want - rakov.facing + Math.PI, Math.PI * 2) - Math.PI
      rakov.facing += turn * Math.min(1, delta * 3)
      rakov.lookAt = near ? at : null
      rakov.animate(delta, 0)
      // He keeps out of it, close enough to hear.
      if (moretti.position.z > 1.5) moretti.post(-1.5, 3.6, 0.35)
    }
  }

  handleKeyDown(event: KeyboardEvent): boolean {
    const { open } = this.overlays
    if (open === null) return this.travelling
    const keys = open === 'map' || open === 'confront' ? ['Escape'] : ['Escape', 'KeyE', 'Enter', 'Space']
    if (keys.includes(event.code)) {
      event.preventDefault()
      this.overlays.close()
    }
    return true
  }

  labelFor(entry: Interactable): ActionLabel {
    const p = this.progress
    switch (entry.id) {
      case 'rosie':
        return p.phase === 'night' && p.rosieTalked && !p.rosieConfronted ? 'Confront' : 'Talk'
      case 'ps.report':
        return 'Read'
      case 'bk.card':
      case 'bk.statement':
        return 'Examine'
      case 'r4.glass':
        return p.glassFound ? 'Look' : 'Examine'
      case 'r4.bin':
        return p.ticketFound ? 'Look' : 'Search'
      case 'pl.room4':
        return p.rosieConfronted ? 'Unlock' : 'Look'
      case 'lodge.commodore':
        return this.canDrive ? 'Get in' : 'Look'
      case 'ps.door':
      case 'bk.door':
      case 'sk.steps':
        return this.canDrive ? 'Leave' : 'Look'
      default:
        return entry.npc === undefined ? 'Look' : 'Talk'
    }
  }

  act(entry: Interactable, label: ActionLabel): void {
    if (this.blocked) return
    const p = this.progress
    switch (label) {
      case 'Talk':
        this.host.talk(this.graphFor(entry.id))
        return
      case 'Confront':
        this.confront()
        return
      case 'Unlock':
        p.roomOpen = true
        this.host.letGo()
        this.changed()
        return
      case 'Get in':
      case 'Leave':
        this.host.setCovered(true)
        this.overlays.showTrips(
          destinations(p, this.here).map((id) => TRIPS[id]),
          (id) => this.travel(this.arrivalFor(id as Chapter3Place), this.phaseAt(id as Chapter3Place)),
        )
        return
      case 'Read':
        p.reportRead = true
        this.changed()
        this.showEvidence('print')
        return
      default:
    }
    if (entry.id === 'bk.card') p.cardSeen = true
    else if (entry.id === 'bk.statement') p.statementSeen = true
    else if (entry.id === 'r4.glass') p.glassFound = true
    else if (entry.id === 'r4.bin') p.ticketFound = true
    else return
    this.changed()
    this.showEvidence({ 'bk.card': 'card', 'bk.statement': 'statement', 'r4.glass': 'glass', 'r4.bin': 'ticket' }[entry.id])
  }

  /** Two things in the notebook have been put side by side, and they agree. */
  handlePair(pair: Pair): void {
    const p = this.progress
    if (pair.id === 'hand' && !p.handMatched) p.handMatched = true
    else if (pair.id === 'thumb' && !p.printMatched) p.printMatched = true
    else return
    this.matched = true
    this.changed()
  }

  handleNotebookClosed(): void {
    if (this.matched) this.paperDown()
  }

  partner(graphId: string): Vector3 | null {
    for (const [name, position] of this.talkers) if (graphId.includes(`.${name}.`)) return position
    return this.host.moretti.position
  }

  handleDialogueEnd(graphId: string, reason: DialogueEndReason | undefined): void {
    const p = this.progress
    switch (graphId) {
      case talk.INTRO.id:
        p.introDone = true
        this.changed()
        return
      case talk.BANK_INTRO.id:
        p.bankIntroDone = true
        this.changed()
        return
      case talk.PIER_INTRO.id:
        p.pierIntroDone = true
        this.changed()
        return
      case talk.LODGE_INTRO.id:
        p.lodgeIntroDone = true
        this.changed()
        return
      case talk.ROOM_INTRO.id:
        p.roomIntroDone = true
        this.changed()
        return
    }
    if (reason !== 'advance') return
    switch (graphId) {
      case talk.MORETTI_LEAD.id:
        this.progress.leadDone = true
        this.changed()
        this.travel(ARRIVALS.bank)
        return
      case talk.TELLER_TALK.id:
        p.tellerTalked = true
        break
      case talk.BARROW_TALK.id:
        p.barrowTalked = true
        break
      case talk.HAND.id:
        p.pierKnown = true
        this.changed()
        this.travel(ARRIVALS.pier, 'dusk')
        return
      case talk.RAKOV_TALK.id:
        p.rakovTalked = true
        break
      case talk.PIER_WRAP.id:
        this.travel(ARRIVALS.lodge, 'night')
        return
      case talk.ROSIE_NIGHT.id:
        p.rosieTalked = true
        break
      case talk.ROSIE_WRONG.id:
      case talk.ROSIE_WRONG_BOOK.id:
        this.confront()
        return
      case talk.ROSIE_RIGHT.id:
        p.rosieConfronted = true
        break
      case talk.WRAP.id:
        p.done = true
        this.changed()
        this.finish()
        return
      default:
        return
    }
    this.changed()
  }

  debugState(): Progress & { active: boolean; place: Chapter3Place; indoors: Whereabouts; transitioning: boolean; open: string | null } {
    return { active: true, ...this.progress, place: this.here, indoors: this.indoors, transitioning: this.travelling, open: this.overlays.open }
  }

  dispose(): void {
    const { street, lodge } = this.host
    this.overlays.dispose()
    lodge.setNight(false)
    lodge.setNextDay(false)
    this.putAwayYesterday(false)
    this.barman.root.removeFromParent()
    const index = street.solver.solids.indexOf(this.barmanSolid)
    if (index >= 0) street.solver.solids.splice(index, 1)
    this.stationPlace.root.removeFromParent()
    this.bank?.place.root.removeFromParent()
    this.pier?.place.root.removeFromParent()
  }

  // === Story ===

  private get canDrive(): boolean {
    return destinations(this.progress, this.here).length > 0
  }

  private graphFor(id: string): DialogueGraph {
    const p = this.progress
    switch (id) {
      case 'bk.teller':
        if (!p.tellerTalked) return talk.TELLER_TALK
        return handSettled(p) ? talk.TELLER_DONE : talk.TELLER_AGAIN
      case 'bk.barrow':
        if (!p.barrowTalked) return p.tellerTalked ? talk.BARROW_TALK : talk.BARROW_WAIT
        return talk.BARROW_WRAP
      case 'sk.rakov':
        return p.rakovTalked ? talk.RAKOV_AGAIN : talk.RAKOV_TALK
      case 'rosie':
        if (p.phase !== 'night') return talk.ROSIE_DAY
        return p.rosieConfronted ? talk.ROSIE_AFTER : talk.ROSIE_NIGHT
      case 'mb.barman':
        return p.phase === 'night' ? talk.BARMAN_NIGHT : talk.BARMAN_DAY
      default:
        return this.morettiGraph()
    }
  }

  private morettiGraph(): DialogueGraph {
    const p = this.progress
    if (p.phase === 'morning') {
      if (!p.reportRead) return talk.MORETTI_WAIT
      if (!p.leadDone) return talk.MORETTI_LEAD
      if (p.pierKnown) return talk.MORETTI_PIER_NEXT
      if (handSettled(p)) return talk.HAND
      if (!p.tellerTalked) return this.here === 'bank' ? talk.MORETTI_BANK_WAIT : talk.MORETTI_BANK_NEXT
      if (!p.barrowTalked) return talk.MORETTI_BARROW_NEXT
      return p.cardSeen && p.statementSeen ? talk.MORETTI_COMPARE : talk.MORETTI_PAPERS
    }
    if (p.phase === 'dusk') return p.rakovTalked ? talk.PIER_WRAP : talk.MORETTI_PIER_WAIT
    if (p.done) return talk.MORETTI_DONE
    if (!p.rosieTalked) return talk.MORETTI_ROSIE_FIRST
    if (!p.rosieConfronted) return talk.MORETTI_CONFRONT
    if (!p.roomOpen) return talk.MORETTI_ROOM_NEXT
    if (p.printMatched && p.ticketFound) return talk.WRAP
    return p.glassFound && !p.printMatched ? talk.MORETTI_GLASS : talk.MORETTI_SEARCH
  }

  /** A paper or the notebook has been put down. Moretti may have something to say about it. */
  private paperDown(): void {
    const p = this.progress
    this.matched = false
    if (p.phase === 'morning' && handSettled(p) && !p.pierKnown) this.host.talk(talk.HAND)
    else if (p.phase === 'night' && p.printMatched && p.ticketFound && !p.done) this.host.talk(talk.WRAP)
  }

  private confront(): void {
    this.host.setCovered(true)
    this.overlays.showConfront(
      "What shows Rosie's holding something back?",
      SHOWN.map((id) => {
        const { label, look } = getEvidence(id)!
        return { id, name: label, detail: look }
      }),
      (id) => {
        this.host.setCovered(false)
        this.host.talk(id === 'statement' ? talk.ROSIE_RIGHT : id === 'rentbook' ? talk.ROSIE_WRONG_BOOK : talk.ROSIE_WRONG)
      },
    )
  }

  private showEvidence(id: string): void {
    const { label, art = '', examine } = getEvidence(id)!
    this.host.setCovered(true)
    this.overlays.showPage({ title: label, art, text: examine })
  }

  private changed(): void {
    this.refresh()
    this.host.save({ place: this.here, progress: { ...this.progress } })
  }

  private phaseAt(place: Chapter3Place): Chapter3Phase {
    if (place === 'pier') return 'dusk'
    return this.progress.phase === 'dusk' ? 'night' : this.progress.phase
  }

  private arrivalFor(place: Chapter3Place): Arrival {
    if (place === 'station') return this.progress.leadDone ? ARRIVALS.station : ARRIVALS.desk
    return place === 'street' ? ARRIVALS.lodge : ARRIVALS[place]
  }

  private finish(): void {
    this.travelling = true
    this.host.letGo()
    this.host.setCovered(true)
    this.overlays.through(
      () => this.host.finish(),
      () => {
        // Still here, so Chapter 4 did not start. Let him carry on.
        this.travelling = false
        this.host.setCovered(false)
      },
    )
  }

  private travel(arrival: Arrival, phase = this.progress.phase): void {
    if (this.travelling) return
    this.travelling = true
    this.host.letGo()
    this.host.setCovered(true)
    let first: DialogueGraph | null = null
    this.overlays.through(
      () => {
        this.progress.phase = phase
        first = this.arrive(arrival)
        this.changed()
      },
      () => {
        this.travelling = false
        this.host.setCovered(false)
        if (first !== null) this.host.talk(first)
      },
    )
  }

  /** Put everyone in place. Returns what is said on the way in, if anything. */
  private arrive(arrival: Arrival): DialogueGraph | null {
    const p = this.progress
    const { host } = this
    this.here = arrival.place
    this.indoors = null
    const night = p.phase === 'night'
    host.lodge.setNight(night)
    host.lodge.setClock(9, night ? 20 : 50)
    this.street.mood = night ? MOODS.late : host.street.mood
    const place = { station: () => this.stationPlace, street: () => this.street, bank: () => this.bankPlace(), pier: () => this.pierPlace() }[arrival.place]()
    host.enter(place, arrival.miller)
    const [x, y, z, yaw] = arrival.moretti
    host.moretti.place(place.solver, x, y, z, yaw)
    if (place.id === 'station' || place.id === 'bank') host.moretti.post(x, z, yaw)
    this.refresh()
    if (place.id === 'station' && !p.introDone) return talk.INTRO
    if (place.id === 'bank' && !p.bankIntroDone) return talk.BANK_INTRO
    if (place.id === 'pier' && !p.pierIntroDone) return talk.PIER_INTRO
    return null
  }

  private bankPlace(): Place {
    if (this.bank !== null) return this.bank.place
    const { camera, moretti } = this.host
    const built = buildBank(lodgeMaterials())
    const place = roomPlace('bank', camera, { ...built, solids: [...built.solids, ...moretti.solids] }, MOODS.bank)
    const teller = standing('teller', TELLER_AT, Math.PI)
    const barrow = standing('barrow', BARROW_AT, Math.PI)
    place.root.add(teller.root, barrow.root)
    place.people.push({ body: teller, reach: 20 }, { body: barrow, reach: 20 }, { body: moretti.body, reach: 20 })
    bankThings(place.registry, built, teller.root, barrow.root)
    person(place.registry, 'moretti', moretti.body.root, moretti.hitProxy, [2.9, 0, -1.7], 1.9)
    this.talkers.set('teller', teller.root.position)
    this.talkers.set('barrow', barrow.root.position)
    this.bank = { place, built, teller, barrow }
    return place
  }

  private pierPlace(): Place {
    if (this.pier !== null) return this.pier.place
    const { camera, moretti } = this.host
    const built = buildPier(lodgeMaterials())
    const place = roomPlace('pier', camera, { ...built, solids: [...built.solids, ...moretti.solids, around(...RAKOV_AT)] }, MOODS.dusk, 10)
    const rakov = standing('rakov', RAKOV_AT, Math.PI / 2)
    place.root.add(rakov.root)
    place.people.push({ body: rakov, reach: 30 }, { body: moretti.body, reach: 20 })
    pierThings(place.registry, built, rakov.root)
    person(place.registry, 'moretti', moretti.body.root, moretti.hitProxy, [0, 0, -8], 1.9).dynamicStand = true
    this.talkers.set('rakov', rakov.root.position)
    this.pier = { place, built, rakov }
    return place
  }

  /** Indoors he keeps out of the doorway, until there is a room upstairs to search. */
  private postMoretti(): void {
    const { moretti } = this.host
    const { x, y, z } = moretti.position
    if (this.indoors === 'room4') {
      if (moretti.state === 'following' && ROOM_4_INSIDE.containsPoint(moretti.position) && x > 2.75) this.postAt(POSTS.room4)
      return
    }
    // From the hall only: he goes straight there, and there are walls round the kitchen.
    if (this.indoors === null || (this.indoors === 'lodge' && this.progress.rosieConfronted)) {
      moretti.relieve()
      return
    }
    const inside = this.indoors === 'bar' ? BAR_INSIDE : LODGE_INSIDE
    if (moretti.state === 'following' && inside.containsPoint(moretti.position) && z > 0.45 && y < 1 && (this.indoors === 'bar' || (z < 4.8 && Math.abs(x) < 1.7))) this.postAt(POSTS[this.indoors])
  }

  private postAt([x, z, yaw]: readonly [number, number, number]): void {
    this.host.moretti.post(x, z, yaw)
  }

  private arriveIndoors(depth: number): void {
    const p = this.progress
    if (this.blocked || p.phase !== 'night') return
    if (this.indoors === 'lodge' && depth > 1 && !p.lodgeIntroDone) this.host.talk(talk.LODGE_INTRO)
    if (this.indoors === 'room4' && !p.roomIntroDone && this.host.player.position.x > 2.6) this.host.talk(talk.ROOM_INTRO)
  }

  private setIndoors(indoors: Whereabouts): void {
    if (indoors === this.indoors) return
    this.indoors = indoors
    this.refresh()
  }

  /** Bring everything that depends on the story into line with it. */
  private refresh(): void {
    const p = this.progress
    const night = p.phase === 'night'
    const when = night ? 'night' : 'morning'
    this.overlays.setGoal(objective(p, this.here, this.indoors))
    this.overlays.setCaption(lines.CAPTIONS[this.here === 'street' ? (this.indoors ?? 'street') : this.here])
    this.host.setEvidence(evidenceSoFar(p))

    this.host.lodge.room4.setOpen(night && p.roomOpen)
    const active = (place: Place | undefined, ids: readonly string[], on: boolean): void => {
      for (const id of ids) {
        const entry = place?.registry.get(id)
        if (entry !== undefined) entry.active = on
      }
    }
    active(this.street, ['pl.room4'], !p.roomOpen)
    active(this.street, ['r4.glass', 'r4.bin', 'r4.wardrobe', 'r4.bed', 'r4.table', 'r4.window'], night && p.roomOpen)
    this.host.lodge.room4.props.glass.visible = !p.glassFound
    if (this.bank !== null) {
      const { props } = this.bank.built
      props.card.visible = props.statement.visible = p.tellerTalked
      active(this.bank.place, ['bk.card', 'bk.statement'], p.tellerTalked)
    }

    const say = (place: Place | undefined, looks: Readonly<Record<string, string>>): void => {
      for (const [id, text] of Object.entries(looks)) {
        const entry = place?.registry.get(id)
        if (entry !== undefined) entry.description = text
      }
    }
    say(this.stationPlace, { ...lines.LOOK.station, 'ps.door': p.leadDone ? lines.DOORS.stationOpen : lines.DOORS.station })
    say(this.bank?.place, {
      ...lines.LOOK.bank,
      ...lines.PAPERS,
      'bk.door': lines.DOORS.bank,
      'bk.teller': p.tellerTalked ? lines.TELLER.after : lines.TELLER.before,
      'bk.barrow': p.barrowTalked ? lines.RECORD.barrow : lines.LOOK.bank['bk.barrow'],
      'bk.account': p.barrowTalked ? lines.RECORD.account : lines.LOOK.bank['bk.account'],
      'bk.slips': p.barrowTalked ? lines.RECORD.slips : lines.LOOK.bank['bk.slips'],
    })
    say(this.pier?.place, { ...lines.LOOK.pier, 'sk.steps': lines.DOORS.pier, 'sk.coat': p.rakovTalked ? lines.COAT.after : lines.COAT.before, 'sk.rakov': p.rakovTalked ? lines.RAKOV.after : lines.RAKOV.before })
    const room = lines.ROOM_4
    say(this.street, {
      moretti: lines.STREET_MORETTI,
      'mb.barman': lines.BARMAN,
      'mb.booth': BAR_BOOTH_LOOK_TALKED,
      'mb.till': BAR_TILL_LOOK_TALKED,
      'pl.register': LODGE_REGISTER_LOOK_TALKED,
      'pl.ledger': LODGE_LEDGER_LOOK_TALKED,
      'pl.stairs': LODGE_STAIRS_LOOK_TALKED,
      'pl.clock': lines.CLOCK[when],
      'pl.window': lines.FRONT_WINDOW[when],
      'pl.keys': p.rosieConfronted ? lines.KEYS.after : lines.KEYS.before,
      'lodge.commodore': lines.CAR[when],
      rosie: p.rosieConfronted ? lines.ROSIE.after : lines.ROSIE[when],
      'pl.room4': p.rosieConfronted ? room.doorKey : room.door,
      'r4.glass': p.glassFound ? room['r4.glass.done'] : room['r4.glass'],
      'r4.bin': p.ticketFound ? room['r4.bin.done'] : room['r4.bin'],
      'r4.wardrobe': room['r4.wardrobe'],
      'r4.bed': room['r4.bed'],
      'r4.table': room['r4.table'],
      'r4.window': room['r4.window'],
    })
    this.host.refreshLook()
  }

  private putAwayYesterday(away: boolean): void {
    const { gone, left, street, lodge } = this.host
    const objects: Object3D[] = [...gone, lodge.props.suitcase]
    for (const object of objects) street.details?.putAway(object, away)
    for (const object of left) street.details?.putAway(object, !away)
  }
}

function standing(id: 'teller' | 'barrow' | 'rakov', at: readonly [number, number, number], facing: number): Character {
  const someone = Character.from(id, 1)
  someone.facing = facing
  someone.setPosition(...at)
  return someone
}

/** The room a standing person takes up. */
function around(x: number, y: number, z: number): Box3 {
  return new Box3(new Vector3(x - 0.29, y, z - 0.29), new Vector3(x + 0.29, y + 1.85, z + 0.29))
}
