import { Box3, type Camera, type Object3D, Vector3 } from 'three'
import { Character, loadCharacter } from '../characters/character.ts'
import type { DialogueEndReason } from '../dialogue/runner.ts'
import type { DialogueGraph } from '../dialogue/graph.ts'
import * as talk from '../dialogue/graphs/chapter2.ts'
import { InteractableRegistry, type Interactable } from '../game/interactables.ts'
import { type Place, roomPlace } from '../game/place.ts'
import type { MorettiNpc } from '../npc/moretti-npc.ts'
import type { RosieNpc } from '../npc/rosie-npc.ts'
import type { Player } from '../player/player.ts'
import { LODGE_INSIDE } from '../systems/cutaway.ts'
import type { ActionLabel } from '../ui/controls.ts'
import { lodgeMaterials } from '../world/chapter1/groundFloor.ts'
import { BAR_AT, BAR_INSIDE, BARMAN_AT } from '../world/chapter2/bar.ts'
import { buildOffice } from '../world/chapter2/office.ts'
import { buildStation, type Station } from '../world/chapter2/station.ts'
import { MOODS } from '../world/daylight.ts'
import type { Lodge } from '../world/lodge.ts'
import * as lines from './lines.ts'
import { Overlays, type Trip } from './overlays.ts'
import { type Chapter2Place, type Chapter2Save, destinations, newProgress, objective, type Progress } from './story.ts'
import { BARMAN_STAND, officeThings, person, stationThings, streetThings } from './things.ts'

/**
 * Chapter 2: the night at the station, then a day of driving about. This runs
 * the story: who is where, what they say, what opens up next. Walking, looking
 * and the camera belong to Game, the same as in Chapter 1.
 */

type Spot = readonly [x: number, y: number, z: number, yaw: number]

/** Turning up somewhere: Miller, then Moretti. */
interface Arrival {
  readonly place: Chapter2Place
  readonly miller: Spot
  readonly moretti: Spot
}

const PATH = -0.72
const ARRIVALS = {
  desk: { place: 'station', miller: [0.55, 0, 0.7, 0.9], moretti: [3.12, 0, 1.3, -1.9] },
  station: { place: 'station', miller: [4.35, 0, 0.35, -1.35], moretti: [3.12, 0, 1.3, 2.58] },
  bar: { place: 'street', miller: [BAR_AT.x + 3.0, PATH, -2.5, 0.05], moretti: [BAR_AT.x + 4.2, PATH, -2.9, -0.2] },
  lodge: { place: 'street', miller: [0, PATH, -3.3, 0], moretti: [1.25, PATH, -3.6, -0.3] },
  car: { place: 'street', miller: [-0.9, PATH, -3.3, 0.25], moretti: [-2.3, PATH, -3.35, 0.4] },
  office: { place: 'office', miller: [3.35, 0, 0.75, -0.75], moretti: [4.25, 0, 0.45, -0.7] },
} as const satisfies Record<string, Arrival>

/** Where Moretti waits indoors, out of the doorway. */
const POSTS = {
  bar: [BAR_AT.x + 4.35, BAR_AT.z + 1.75, -0.7],
  lodge: [1.1, 1.75, -0.6],
} as const

const TRIPS: Readonly<Record<Chapter2Place, Trip>> = {
  street: { id: 'street', name: 'Fitzroy Street', detail: "Mahoney's Bar and the Paradise Lodge" },
  station: { id: 'station', name: 'St Kilda Police Station', detail: 'Your desk' },
  office: { id: 'office', name: 'Sterling & Co.', detail: 'Solicitors, Acland Street' },
}

const MARK_AT = [0.9, 0, 4.35] as const
const STERLING_AT = [1.35, 0, 3.0] as const

type Indoors = 'bar' | 'lodge' | null

/** What a chapter needs from Game. */
export interface StoryHost {
  readonly hud: HTMLElement
  readonly camera: Camera
  readonly player: Player
  readonly moretti: MorettiNpc
  readonly rosie: RosieNpc
  readonly lodge: Lodge
  /** Fitzroy Street as Chapter 1 had it. */
  readonly street: Place
  /** What was taken away yesterday: the evidence, and Crystal. */
  readonly gone: readonly Object3D[]
  /** What is there instead. */
  readonly left: readonly Object3D[]
  /** Put Miller somewhere. */
  enter(place: Place, spot: Spot): void
  talk(graph: DialogueGraph): void
  /** The line at the bottom says something new, or can be seen again. */
  refreshLook(): void
  /** Forget whoever or whatever Miller was standing at. */
  letGo(): void
  /** Something is over the picture, or has gone from it. */
  setCovered(covered: boolean): void
}

export interface Chapter2Host extends StoryHost {
  save(progress: Chapter2Save): void
  /** The chapter is over, and the screen is black. Go on to the next. */
  finish(): Promise<void>
}

/** Fetch the people who are only in this chapter. */
export async function loadChapter2Cast(): Promise<void> {
  await Promise.all([loadCharacter('mark'), loadCharacter('barman'), loadCharacter('sterling')])
}

export class Chapter2 {
  readonly hasNotebook = false
  readonly progress: Progress
  private readonly host: Chapter2Host
  private readonly overlays: Overlays
  private readonly street: Place
  private readonly station: Station
  private readonly stationPlace: Place
  private officePlace: Place | null = null
  private readonly barman: Character
  private readonly mark: Character
  private sterling: Character | null = null
  /** Keep Miller from walking through people. Empty when they are out. */
  private readonly markSolid = new Box3()
  private readonly caseSolid = new Box3()
  private readonly barmanSolid = new Box3()
  private here: Chapter2Place = 'station'
  private indoors: Indoors = null
  private travelling = false
  private readonly talkers = new Map<string, Vector3>()

  /** The cast must be loaded first. */
  constructor(host: Chapter2Host, saved?: Chapter2Save) {
    this.host = host
    this.progress = { ...(saved?.progress ?? newProgress()) }
    this.overlays = new Overlays(host.hud, () => {
      host.setCovered(false)
      host.refreshLook()
    })

    const { lodge, rosie, moretti } = host

    // Fitzroy Street, the day after.
    lodge.setNextDay(true)
    this.putAwayYesterday(true)
    rosie.setStation('reception')
    this.barman = Character.from('barman', 1)
    this.barman.facing = Math.PI
    this.barman.setPosition(BARMAN_AT.x, BARMAN_AT.y, BARMAN_AT.z)
    this.mark = Character.from('mark', 1)
    this.mark.facing = Math.PI
    this.mark.setPosition(...MARK_AT)
    host.street.root.add(this.barman.root, this.mark.root)
    this.barmanSolid.copy(around(BARMAN_AT.x, BARMAN_AT.y, BARMAN_AT.z))
    host.street.solver.solids.push(this.markSolid, this.caseSolid, this.barmanSolid)

    const streetRegistry = new InteractableRegistry()
    streetThings(streetRegistry, host.street.registry, lodge, lodge.bar)
    person(streetRegistry, 'rosie', rosie.body.root, rosie.hitProxy, [3.5, 0, 1.5], 1.8)
    person(streetRegistry, 'pl.mark', this.mark.root, null, [0.6, 0, 3.2], 1.8)
    person(streetRegistry, 'mb.barman', this.barman.root, null, BARMAN_STAND, 1.9)
    person(streetRegistry, 'moretti', moretti.body.root, moretti.hitProxy, [0, PATH, -3], 1.8).dynamicStand = true
    this.street = {
      ...host.street,
      registry: streetRegistry,
      people: [
        { body: rosie.body, reach: 9 },
        { body: moretti.body, reach: 20 },
        { body: this.mark, reach: 9 },
        { body: this.barman, reach: 12 },
      ],
    }

    // The squad room.
    this.station = buildStation(lodgeMaterials())
    this.stationPlace = roomPlace('station', host.camera, { ...this.station, solids: [...this.station.solids, ...moretti.solids] }, MOODS.night)
    this.stationPlace.people.push({ body: moretti.body, reach: 20 })
    stationThings(this.stationPlace.registry, this.station)
    person(this.stationPlace.registry, 'moretti', moretti.body.root, moretti.hitProxy, [2.48, 0, 0.62], 2)

    this.talkers.set('rosie', rosie.position)
    this.talkers.set('mark', this.mark.root.position)
    this.talkers.set('barman', this.barman.root.position)
  }

  /** Put everyone in place, from the top or from wherever the save left off. */
  begin(saved?: Chapter2Save): void {
    const first = this.arrive(saved === undefined ? ARRIVALS.desk : this.arrivalFor(saved.place))
    if (!this.progress.introDone) this.host.talk(talk.CHAPTER2_INTRO)
    else if (first !== null) this.host.talk(first)
  }

  /** Nobody can walk or act: papers are open, or the screen is dark. */
  get blocked(): boolean {
    return this.travelling || this.overlays.open !== null
  }

  // === Hooks for Game ===

  update(delta: number, elapsed: number): void {
    const { player, moretti } = this.host
    const at = player.position
    if (this.here === 'street') {
      for (const someone of [this.barman, this.mark]) {
        if (!someone.root.visible) continue
        someone.lookAt = at.distanceTo(someone.root.position) < 5 ? at : null
        someone.animate(delta, 0)
      }
      this.setIndoors(BAR_INSIDE.containsPoint(at) ? 'bar' : LODGE_INSIDE.containsPoint(at) ? 'lodge' : null)
      this.arriveIndoors(at.z)
      // Moretti takes up a spot by the door once he is through it himself.
      if (this.indoors === null) moretti.relieve()
      else {
        const inside = this.indoors === 'bar' ? BAR_INSIDE : LODGE_INSIDE
        const [x, z, yaw] = POSTS[this.indoors]
        if (moretti.state === 'following' && inside.containsPoint(moretti.position) && moretti.position.z > 0.45 && moretti.position.y < 1 && (this.indoors === 'bar' || (moretti.position.z < 4.8 && Math.abs(moretti.position.x) < 1.7))) moretti.post(x, z, yaw)
      }
    } else if (this.here === 'station') {
      this.station.update(elapsed)
    } else if (this.sterling !== null) {
      this.sterling.lookAt = at.distanceTo(this.sterling.root.position) < 6 ? at : null
      this.sterling.animate(delta, 0)
    }
  }

  /** True when the key was for something open over the picture. */
  handleKeyDown(event: KeyboardEvent): boolean {
    const { open } = this.overlays
    if (open === null) return this.travelling
    const keys = open === 'map' ? ['Escape'] : ['Escape', 'KeyE', 'Enter', 'Space']
    if (keys.includes(event.code)) {
      event.preventDefault()
      this.overlays.close()
    }
    return true
  }

  labelFor(entry: Interactable): ActionLabel {
    if (entry.npc !== undefined) return 'Talk'
    const canDrive = destinations(this.progress, this.here).length > 0
    switch (entry.id) {
      case 'ps.terminal':
        return this.progress.phase === 'opening' && this.progress.stage < 2 ? 'Search' : 'Look'
      case 'ps.complaint':
        return 'Read'
      case 'lodge.commodore':
        return canDrive ? 'Get in' : 'Look'
      case 'ps.door':
      case 'so.door':
        return canDrive ? 'Leave' : 'Look'
      default:
        return 'Look'
    }
  }

  act(entry: Interactable, label: ActionLabel): void {
    if (this.blocked) return
    if (label === 'Talk') this.host.talk(this.graphFor(entry.id))
    else if (label === 'Search') this.host.talk(this.progress.stage === 0 ? talk.CHAPTER2_SEARCH_CRYSTAL : talk.CHAPTER2_SEARCH_RAKOV)
    else if (label === 'Read') {
      this.show('complaint')
      if (!this.progress.complaintRead) {
        this.progress.complaintRead = true
        this.changed()
      }
    } else if (label === 'Get in' || label === 'Leave') {
      this.host.setCovered(true)
      this.overlays.showTrips(
        destinations(this.progress, this.here).map((id) => TRIPS[id]),
        (id) => this.travel(this.arrivalFor(id as Chapter2Place)),
      )
    }
  }

  /** Who the camera should look at while this plays. */
  partner(graphId: string): Vector3 | null {
    if (graphId.startsWith('chapter2.search')) return null
    for (const [name, position] of this.talkers) if (graphId.includes(`.${name}.`)) return position
    return this.host.moretti.position
  }

  handleDialogueEnd(graphId: string, reason: DialogueEndReason | undefined): void {
    const p = this.progress
    // Arriving somewhere only needs hearing once, even if it was cut short.
    switch (graphId) {
      case talk.CHAPTER2_INTRO.id:
        p.introDone = true
        this.refresh()
        return
      case talk.CHAPTER2_MORNING_INTRO.id:
        p.morningIntroDone = true
        this.changed()
        return
      case talk.CHAPTER2_BAR_INTRO.id:
        p.barIntroDone = true
        this.changed()
        return
      case talk.CHAPTER2_LODGE_INTRO.id:
        p.lodgeIntroDone = true
        this.changed()
        return
      case talk.CHAPTER2_OFFICE_INTRO.id:
        p.officeIntroDone = true
        this.changed()
        return
    }
    if (reason !== 'advance') return
    switch (graphId) {
      case talk.CHAPTER2_SEARCH_CRYSTAL.id:
        p.stage = 1
        break
      case talk.CHAPTER2_SEARCH_RAKOV.id:
        p.stage = 2
        p.openingDone = true
        this.show('record')
        break
      case talk.CHAPTER2_MORETTI_WRAP.id:
        this.travel(ARRIVALS.desk, 'morning')
        return
      case talk.CHAPTER2_MORETTI_LEAD.id:
        p.leadDone = true
        break
      case talk.CHAPTER2_MORETTI_MORNING_WRAP.id:
        this.travel(ARRIVALS.bar)
        return
      case talk.CHAPTER2_BAR_BARMAN_TALK.id:
        p.barmanTalked = true
        break
      case talk.CHAPTER2_BAR_MORETTI_WRAP.id:
        this.travel(ARRIVALS.lodge, 'lodge')
        return
      case talk.CHAPTER2_LODGE_ROSIE_TALK.id:
        p.rosieTalked = true
        break
      case talk.CHAPTER2_LODGE_MARK_TALK.id:
        p.markTalked = true
        break
      case talk.CHAPTER2_LODGE_MORETTI_WRAP.id:
      case talk.CHAPTER2_MORETTI_OFFICE_NEXT.id:
        p.officeKnown = true
        this.travel(ARRIVALS.office)
        return
      case talk.CHAPTER2_OFFICE_STERLING_TALK.id:
        p.sterlingTalked = true
        break
      case talk.CHAPTER2_OFFICE_MORETTI_WRAP.id:
        p.caseMade = true
        this.changed()
        this.finish()
        return
      default:
        return
    }
    this.changed()
  }

  debugState(): Omit<Progress, 'phase'> & { active: boolean; phase: Progress['phase']; place: Chapter2Place; indoors: Indoors; transitioning: boolean; recordOpen: boolean; complaintOpen: boolean; mapOpen: boolean } {
    return {
      active: true,
      ...this.progress,
      place: this.here,
      indoors: this.indoors,
      transitioning: this.travelling,
      recordOpen: this.overlays.open === 'record',
      complaintOpen: this.overlays.open === 'complaint',
      mapOpen: this.overlays.open === 'map',
    }
  }

  dispose(): void {
    const { street, lodge } = this.host
    this.overlays.dispose()
    lodge.setNextDay(false)
    this.putAwayYesterday(false)
    this.barman.root.removeFromParent()
    this.mark.root.removeFromParent()
    for (const box of [this.markSolid, this.caseSolid, this.barmanSolid]) {
      const index = street.solver.solids.indexOf(box)
      if (index >= 0) street.solver.solids.splice(index, 1)
    }
    this.stationPlace.root.removeFromParent()
    this.officePlace?.root.removeFromParent()
  }

  // === Story ===

  /** What somebody has to say just now. */
  private graphFor(id: string): DialogueGraph {
    const p = this.progress
    switch (id) {
      case 'mb.barman':
        return p.barmanTalked ? talk.CHAPTER2_BAR_BARMAN_WRAP : talk.CHAPTER2_BAR_BARMAN_TALK
      case 'rosie':
        if (!p.barmanTalked) return talk.CHAPTER2_LODGE_ROSIE_EARLY
        return p.rosieTalked ? talk.CHAPTER2_LODGE_ROSIE_WRAP : talk.CHAPTER2_LODGE_ROSIE_TALK
      case 'pl.mark':
        return p.markTalked ? talk.CHAPTER2_LODGE_MARK_WRAP : talk.CHAPTER2_LODGE_MARK_TALK
      case 'so.sterling':
        return p.sterlingTalked ? talk.CHAPTER2_OFFICE_STERLING_WRAP : talk.CHAPTER2_OFFICE_STERLING_TALK
      default:
        return this.morettiGraph()
    }
  }

  private morettiGraph(): DialogueGraph {
    const p = this.progress
    if (p.phase === 'opening') return p.stage === 2 ? talk.CHAPTER2_MORETTI_WRAP : talk.CHAPTER2_MORETTI_WAIT
    if (!p.complaintRead) return talk.CHAPTER2_MORETTI_MORNING_WAIT
    if (!p.leadDone) return talk.CHAPTER2_MORETTI_LEAD
    if (p.sterlingTalked) return talk.CHAPTER2_OFFICE_MORETTI_WRAP
    if (p.officeKnown) return this.here === 'office' ? talk.CHAPTER2_OFFICE_MORETTI_WAIT : talk.CHAPTER2_MORETTI_OFFICE_NEXT
    if (p.markTalked) return talk.CHAPTER2_LODGE_MORETTI_WRAP
    if (p.barmanTalked) {
      if (this.indoors === 'lodge') return talk.CHAPTER2_LODGE_MORETTI_WAIT
      return p.phase === 'bar' && this.here === 'street' ? talk.CHAPTER2_BAR_MORETTI_WRAP : talk.CHAPTER2_MORETTI_LODGE_NEXT
    }
    if (this.here === 'station') return talk.CHAPTER2_MORETTI_MORNING_WRAP
    return this.indoors === 'bar' ? talk.CHAPTER2_BAR_MORETTI_WAIT : talk.CHAPTER2_MORETTI_BAR_FIRST
  }

  /** Something worth keeping has happened. */
  private changed(): void {
    this.refresh()
    this.host.save({ place: this.here, progress: { ...this.progress } })
  }

  private show(paper: 'record' | 'complaint'): void {
    this.host.setCovered(true)
    this.overlays.show(paper)
  }

  /** Where a drive ends up, depending on what is next there. */
  private arrivalFor(place: Chapter2Place): Arrival {
    const p = this.progress
    if (place === 'station') return p.leadDone ? ARRIVALS.station : ARRIVALS.desk
    if (place === 'office') return ARRIVALS.office
    if (!p.barmanTalked) return ARRIVALS.bar
    return p.markTalked ? ARRIVALS.car : ARRIVALS.lodge
  }

  private finish(): void {
    this.travelling = true
    this.host.letGo()
    this.host.setCovered(true)
    this.overlays.through(
      () => this.host.finish(),
      () => {
        // Still here, so Chapter 3 did not start. Let him carry on.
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
    const arrivalTalk: DialogueGraph[] = []
    this.overlays.through(
      () => {
        this.progress.phase = phase
        const first = this.arrive(arrival)
        if (first !== null) arrivalTalk.push(first)
        this.changed()
      },
      () => {
        this.travelling = false
        this.host.setCovered(false)
        for (const graph of arrivalTalk) this.host.talk(graph)
      },
    )
  }

  /** Put everyone in place. Returns what Moretti says on the way in, if anything. */
  private arrive(arrival: Arrival): DialogueGraph | null {
    const p = this.progress
    const place = arrival.place === 'street' ? this.street : arrival.place === 'station' ? this.stationPlace : this.office()
    this.here = arrival.place
    this.indoors = null
    if (place === this.stationPlace) this.station.setMorning(p.phase !== 'opening')
    if (place === this.stationPlace) place.mood = p.phase === 'opening' ? MOODS.night : MOODS.morning
    if (place === this.street && p.phase === 'morning') p.phase = 'bar'
    if (place.id === 'office') p.phase = 'office'
    this.host.enter(place, arrival.miller)
    const [x, y, z, yaw] = arrival.moretti
    this.host.moretti.place(place.solver, x, y, z, yaw)
    if (place !== this.street) this.host.moretti.post(x, z, yaw)
    this.refresh()
    if (place.id === 'station' && p.phase === 'morning' && !p.morningIntroDone) return talk.CHAPTER2_MORNING_INTRO
    if (place.id === 'office' && !p.officeIntroDone) return talk.CHAPTER2_OFFICE_INTRO
    return null
  }

  private office(): Place {
    if (this.officePlace !== null) return this.officePlace
    const { camera, moretti } = this.host
    const office = buildOffice(lodgeMaterials())
    const place = roomPlace('office', camera, { ...office, solids: [...office.solids, ...moretti.solids, around(...STERLING_AT)] }, MOODS.gold)
    this.sterling = Character.from('sterling', 1)
    this.sterling.facing = Math.PI
    this.sterling.setPosition(...STERLING_AT)
    place.root.add(this.sterling.root)
    place.people.push({ body: this.sterling, reach: 20 }, { body: moretti.body, reach: 20 })
    officeThings(place.registry, office)
    person(place.registry, 'so.sterling', this.sterling.root, null, [1.3, 0, 1.3], 2.3)
    person(place.registry, 'moretti', moretti.body.root, moretti.hitProxy, [3.4, 0, 0.1], 1.9)
    this.talkers.set('sterling', this.sterling.root.position)
    this.officePlace = place
    return place
  }

  /** A word from Moretti once Miller is properly in the room. */
  private arriveIndoors(depth: number): void {
    const p = this.progress
    if (this.blocked || this.indoors === null || depth < 1) return
    if (this.indoors === 'bar' && !p.barIntroDone) this.host.talk(talk.CHAPTER2_BAR_INTRO)
    if (this.indoors === 'lodge' && p.barmanTalked && !p.lodgeIntroDone) this.host.talk(talk.CHAPTER2_LODGE_INTRO)
  }

  private setIndoors(indoors: Indoors): void {
    if (indoors === this.indoors) return
    const p = this.progress
    if (indoors === 'lodge' && p.barmanTalked && p.phase === 'bar') p.phase = 'lodge'
    this.indoors = indoors
    this.refresh()
  }

  /** Bring everything that depends on the story into line with it. */
  private refresh(): void {
    const p = this.progress
    const night = p.phase === 'opening'
    this.overlays.setGoal(objective(p, this.here, this.indoors))
    this.overlays.setCaption(
      this.here === 'station'
        ? night ? lines.OPENING_CAPTION : lines.MORNING_CAPTION
        : this.here === 'office'
          ? lines.OFFICE_CAPTION
          : this.indoors === 'bar'
            ? lines.BAR_CAPTION
            : this.indoors === 'lodge'
              ? lines.LODGE_CAPTION
              : lines.STREET_CAPTION,
    )

    // Mark is only about once Miller knows to look for him.
    const markIn = p.barmanTalked
    this.mark.root.visible = markIn
    this.host.street.details?.putAway(this.host.lodge.props.suitcase, !markIn)
    if (markIn) {
      this.markSolid.copy(around(...MARK_AT))
      this.caseSolid.set(new Vector3(1.0, 0, 4.72), new Vector3(1.52, 0.5, 5.0))
    } else {
      this.markSolid.makeEmpty()
      this.caseSolid.makeEmpty()
    }

    this.station.setTerminalStage(night ? p.stage : 3)
    const complaint = this.stationPlace.registry.get('ps.complaint')
    if (complaint !== undefined) complaint.active = !night

    const say = (place: Place | null, looks: Readonly<Record<string, string>>): void => {
      for (const [id, text] of Object.entries(looks)) {
        const entry = place?.registry.get(id)
        if (entry !== undefined) entry.description = text
      }
    }
    say(this.stationPlace, {
      moretti: lines.STATION_LOOK.moretti,
      'ps.terminal': !night ? lines.TERMINAL_LOOK_MORNING : p.stage === 0 ? lines.TERMINAL_LOOK_OPENING : p.stage === 1 ? lines.TERMINAL_LOOK_PULLING : lines.TERMINAL_LOOK_RECORD,
      'ps.complaint': p.complaintRead ? lines.COMPLAINT_LOOK_READ : lines.COMPLAINT_LOOK,
      'ps.window': night ? lines.STATION_LOOK.window : lines.STATION_LOOK.windowMorning,
      'ps.printer': night ? lines.STATION_LOOK.printer : lines.STATION_LOOK.printerMorning,
      'ps.clock': night ? lines.STATION_LOOK.clock : lines.STATION_LOOK.clockMorning,
      'ps.door': p.leadDone ? lines.STATION_LOOK.doorOpen : lines.STATION_LOOK.door,
    })
    const sterlingKnown = p.rosieTalked || p.markTalked
    say(this.street, {
      moretti: this.indoors === null ? lines.MORETTI_LOOK : lines.BAR_MORETTI_LOOK,
      'mb.barman': p.barmanTalked ? lines.BARMAN_LOOK_TALKED : lines.BARMAN_LOOK,
      'mb.booth': p.barmanTalked ? lines.BAR_BOOTH_LOOK_TALKED : lines.BAR_BOOTH_LOOK,
      'mb.till': p.barmanTalked ? lines.BAR_TILL_LOOK_TALKED : lines.BAR_TILL_LOOK,
      rosie: p.rosieTalked ? lines.LODGE_ROSIE_LOOK_TALKED : lines.LODGE_ROSIE_LOOK,
      'pl.mark': p.markTalked ? lines.LODGE_MARK_LOOK_TALKED : lines.LODGE_MARK_LOOK,
      'pl.register': p.rosieTalked ? lines.LODGE_REGISTER_LOOK_TALKED : lines.LODGE_REGISTER_LOOK,
      'pl.ledger': sterlingKnown ? lines.LODGE_LEDGER_LOOK_TALKED : lines.LODGE_LEDGER_LOOK,
      'pl.case': p.markTalked ? lines.LODGE_CASE_LOOK_TALKED : lines.LODGE_CASE_LOOK,
      'pl.stairs': p.markTalked ? lines.LODGE_STAIRS_LOOK_TALKED : lines.LODGE_STAIRS_LOOK,
    })
    say(this.officePlace, {
      moretti: lines.OFFICE_MORETTI_LOOK,
      'so.sterling': p.sterlingTalked ? lines.OFFICE_STERLING_LOOK_TALKED : lines.OFFICE_STERLING_LOOK,
      'so.ledger': p.sterlingTalked ? lines.OFFICE_LEDGER_LOOK_TALKED : lines.OFFICE_LEDGER_LOOK,
      'so.diary': p.sterlingTalked ? lines.OFFICE_DIARY_LOOK_TALKED : lines.OFFICE_DIARY_LOOK,
      'so.files': p.sterlingTalked ? lines.OFFICE_FILES_LOOK_TALKED : lines.OFFICE_FILES_LOOK,
      'so.safe': p.sterlingTalked ? lines.OFFICE_SAFE_LOOK_TALKED : lines.OFFICE_SAFE_LOOK,
      'so.door': lines.OFFICE_DOOR_LOOK,
    })
    this.host.refreshLook()
  }

  private putAwayYesterday(away: boolean): void {
    const { gone, left, street } = this.host
    for (const object of gone) street.details?.putAway(object, away)
    for (const object of left) street.details?.putAway(object, !away)
  }
}

/** The room a standing person takes up. */
function around(x: number, y: number, z: number): Box3 {
  return new Box3(new Vector3(x - 0.29, y, z - 0.29), new Vector3(x + 0.29, y + 1.85, z + 0.29))
}
