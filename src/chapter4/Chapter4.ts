import { Box3, type Object3D, Vector3 } from 'three'
import type { Pair } from '../case/casework.ts'
import { getEvidence } from '../case/evidence.ts'
import type { StoryHost } from '../chapter2/Chapter2.ts'
import { Overlays } from '../chapter2/overlays.ts'
import { person } from '../chapter2/things.ts'
import { Character, loadCharacter } from '../characters/character.ts'
import type { DialogueGraph } from '../dialogue/graph.ts'
import * as talk from '../dialogue/graphs/chapter4.ts'
import type { DialogueEndReason } from '../dialogue/runner.ts'
import { InteractableRegistry, type Interactable } from '../game/interactables.ts'
import { type Place, roomPlace } from '../game/place.ts'
import { LODGE_INSIDE } from '../systems/cutaway.ts'
import type { CameraFocus } from '../systems/iso-camera.ts'
import type { ActionLabel } from '../ui/controls.ts'
import { lodgeMaterials } from '../world/chapter1/groundFloor.ts'
import { buildOffice, type Office } from '../world/chapter2/office.ts'
import { buildInterview, type Interview, SEAT_AT } from '../world/chapter4/interview.ts'
import { MOODS } from '../world/daylight.ts'
import { FIRST_FLOOR } from '../world/layout.ts'
import type { Room1A } from '../world/room1a.ts'
import * as lines from './lines.ts'
import { type Chapter4Place, type Chapter4Save, evidenceSoFar, MARK_QUESTIONS, newProgress, objective, papersRead, type Progress, type Question, STERLING_QUESTIONS } from './story.ts'
import { dawnThings, interviewThings, roomThings, searchThings } from './things.ts'

/**
 * Chapter 4, "Two Pairs of Hands": Sterling's safe, the interview room, Room 1A
 * in the small hours and Fitzroy Street at first light. The way through is
 * straight, so there is no map this time. What is new is putting one piece of
 * evidence after another in front of somebody until they run out of answers.
 */

type Spot = readonly [x: number, y: number, z: number, yaw: number]

interface Arrival {
  readonly place: Chapter4Place
  readonly miller: Spot
  readonly moretti: Spot
}

const F = FIRST_FLOOR
const PATH = -0.72
const ROAD = -0.85
const ARRIVALS = {
  office: { place: 'office', miller: [3.35, 0, 0.75, -0.75], moretti: [4.25, 0, 0.45, -0.7] },
  interview: { place: 'interview', miller: [1.2, 0, -1.35, -0.45], moretti: [2.45, 0, -0.2, -1.2] },
  room1a: { place: 'room1a', miller: [4.35, F, 3.1, Math.PI], moretti: [4.55, F, 4.45, Math.PI - 0.2] },
  street: { place: 'street', miller: [0.7, ROAD, -7.2, 0], moretti: [1.9, PATH, -3.7, Math.PI] },
} as const satisfies Record<Chapter4Place, Arrival>

const STERLING_AT = [1.35, 0, 3.0] as const
const MARK_AT = [5.12, F, 1.3] as const

/** The neon over the door, and the front of the lodge. */
const SIGN = new Vector3(0, 3.75, -1)
const FRONT = new Vector3(0.4, 1.7, -3)

const ENDING = [
  'Stephen Mark Sterling was charged with murder. His father was charged with helping him hide it, and with stealing from a client.',
  "Crystal's service was held at the end of March. Rosie paid. Victor Rakov came in by the front.",
] as const

export interface Chapter4Host extends StoryHost {
  readonly room: Room1A
  save(progress: Chapter4Save): void
  /** Make the notebook hold what he has. */
  setEvidence(found: readonly string[]): void
  /** Back to the opening of the game. */
  restart(): void
}

/** Fetch the people who are only in this chapter. */
export async function loadChapter4Cast(): Promise<void> {
  await Promise.all([loadCharacter('sterling'), loadCharacter('mark')])
}

export class Chapter4 {
  readonly hasNotebook = true
  readonly progress: Progress
  private readonly host: Chapter4Host
  private readonly overlays: Overlays
  private readonly room: Place
  private readonly street: Place
  private readonly mark: Character
  private readonly markSolid = new Box3()
  private office: { place: Place; built: Office; sterling: Character } | null = null
  private interview: { place: Place; built: Interview; sterling: Character } | null = null
  private here: Chapter4Place = 'office'
  private indoors = false
  private travelling = false
  private matched = false
  /** Counts down to the last card. */
  private ending = Infinity
  /** Counts down while he watches the sign go off. */
  private watching = 0
  private readonly talkers = new Map<string, Vector3>()

  /** The cast must be loaded first. */
  constructor(host: Chapter4Host, saved?: Chapter4Save) {
    this.host = host
    this.progress = { ...(saved?.progress ?? newProgress()) }
    this.overlays = new Overlays(host.hud, () => {
      host.setCovered(false)
      host.refreshLook()
      this.paperDown()
    })
    const { rosie, moretti, street } = host
    this.putAway(true)

    this.mark = Character.from('mark', 1)
    this.mark.facing = -0.4
    this.mark.setPosition(...MARK_AT)
    this.mark.root.visible = false
    street.root.add(this.mark.root)
    street.solver.solids.push(this.markSolid)

    const room = new InteractableRegistry()
    roomThings(room, street.registry)
    person(room, '1a.mark', this.mark.root, null, [4.45, F, 2.6], 2.1).storey = 1
    const watching = person(room, 'moretti', moretti.body.root, moretti.hitProxy, [4.4, F, 3.5], 1.9)
    watching.storey = 1
    this.room = { ...street, registry: room, mood: MOODS.vigil, people: [{ body: this.mark, reach: 20 }, { body: moretti.body, reach: 20 }] }

    const dawn = new InteractableRegistry()
    dawnThings(dawn, street.registry)
    person(dawn, 'rosie', rosie.body.root, rosie.hitProxy, [-0.55, PATH, -4.0], 1.9)
    person(dawn, 'moretti', moretti.body.root, moretti.hitProxy, [0, PATH, -3], 1.9).dynamicStand = true
    this.street = { ...street, registry: dawn, mood: MOODS.dawn, people: [{ body: rosie.body, reach: 30 }, { body: moretti.body, reach: 30 }] }

    this.talkers.set('mark', this.mark.root.position)
    this.talkers.set('rosie', rosie.position)
  }

  begin(saved?: Chapter4Save): void {
    const first = this.arrive(ARRIVALS[saved?.place ?? 'office'])
    this.overlays.fromBlack()
    // Written down straight away, so Chapter 4 can be picked from the start.
    this.changed()
    if (first !== null) this.host.talk(first)
  }

  get blocked(): boolean {
    return this.travelling || this.overlays.open !== null || this.ending !== Infinity || this.watching > 0
  }

  /** What the camera should look at instead of whatever is nearest. */
  get view(): CameraFocus | null {
    const aspect = window.innerWidth / window.innerHeight
    const back = Math.min(1.5, Math.max(1, 0.85 / aspect))
    if (this.watching > 0) return { point: SIGN, heading: 0, distance: 7.4 * back, polar: Math.PI * 0.53, swing: 0.3 }
    if (this.ending !== Infinity || this.overlays.open === 'end') return { point: FRONT, heading: 0, distance: 11.5 * back, polar: Math.PI * 0.485, swing: 0.16 }
    return null
  }

  // === Hooks for Game ===

  update(delta: number, _elapsed: number): void {
    const at = this.host.player.position
    const watch = (who: Character, reach: number): void => {
      who.lookAt = at.distanceTo(who.root.position) < reach ? at : null
      who.animate(delta, 0)
    }
    if (this.here === 'office' && this.office !== null) {
      watch(this.office.sterling, 6)
      this.office.built.update(delta)
    } else if (this.here === 'interview' && this.interview !== null) {
      watch(this.interview.sterling, 6)
      this.interview.built.update(delta)
    } else if (this.here === 'room1a') {
      if (this.mark.root.visible) watch(this.mark, 6)
    } else {
      const indoors = LODGE_INSIDE.containsPoint(at)
      if (indoors !== this.indoors) {
        this.indoors = indoors
        this.refresh()
      }
    }
    if (this.watching > 0 && (this.watching -= delta) <= 0) {
      this.watching = 0
      this.host.setCovered(false)
    }
    // The camera gets there first.
    if (this.watching < 2.9 && this.progress.rosieTold && this.here === 'street') this.host.lodge.setSign(false)
    if (this.ending !== Infinity && (this.ending -= delta) <= 0) {
      this.ending = Infinity
      this.overlays.showEnding('Paradise Lodge', ENDING, () => this.host.restart())
    }
  }

  handleKeyDown(event: KeyboardEvent): boolean {
    const { open } = this.overlays
    if (open === null) return this.blocked
    const keys = open === 'page' ? ['Escape', 'KeyE', 'Enter', 'Space'] : ['Escape']
    if (keys.includes(event.code)) {
      event.preventDefault()
      this.overlays.close()
    }
    return true
  }

  labelFor(entry: Interactable): ActionLabel {
    const p = this.progress
    switch (entry.id) {
      case 'so.safe':
        return p.warrantServed && !p.safeOpen ? 'Open' : 'Look'
      case 'so.coats':
        return p.nameMatched && !p.coatSearched ? 'Search' : 'Look'
      case 'so.deed':
      case 'so.birth':
        return 'Examine'
      case '1a.map':
        return p.pageFound ? 'Look' : 'Search'
      case 'ir.sterling':
        return p.interviewBegun && p.sterlingStep < STERLING_QUESTIONS.length ? 'Confront' : 'Talk'
      case '1a.mark':
        return p.markBegun && p.markStep < MARK_QUESTIONS.length ? 'Confront' : 'Talk'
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
      case 'Open':
        p.safeOpen = true
        this.host.letGo()
        this.changed()
        return
      default:
    }
    if (entry.id === 'so.deed') {
      p.deedSeen = true
      this.file('trust-deed')
    } else if (entry.id === 'so.birth') {
      p.birthSeen = true
      this.file('birth')
    } else if (entry.id === 'so.coats' && label === 'Search') {
      p.coatSearched = true
      this.file('insulin')
    } else if (entry.id === '1a.map' && label === 'Search') {
      p.pageFound = true
      this.file('page')
    }
  }

  /** Two things in the notebook have been put side by side, and they agree. */
  handlePair(pair: Pair): void {
    if (pair.id !== 'name' || this.progress.nameMatched) return
    this.progress.nameMatched = true
    this.matched = true
    this.changed()
  }

  handleNotebookClosed(): void {
    if (!this.matched) return
    this.matched = false
    this.host.talk(talk.NAMED)
  }

  partner(graphId: string): Vector3 | null {
    for (const [name, position] of this.talkers) if (graphId.includes(`.${name}.`)) return position
    return this.host.moretti.position
  }

  handleDialogueEnd(graphId: string, reason: DialogueEndReason | undefined): void {
    const p = this.progress
    // Arriving somewhere only needs hearing once, even if it was cut short.
    switch (graphId) {
      case talk.OFFICE_INTRO.id:
        p.officeIntroDone = true
        break
      case talk.INTERVIEW_INTRO.id:
        p.interviewIntroDone = true
        break
      case talk.ROOM_INTRO.id:
        p.roomIntroDone = true
        break
      case talk.DAWN_INTRO.id:
        p.dawnIntroDone = true
        break
      default:
        if (reason === 'advance') this.heard(graphId)
        return
    }
    this.changed()
  }

  debugState(): Progress & { active: boolean; place: Chapter4Place; transitioning: boolean; open: string | null } {
    return { active: true, ...this.progress, place: this.here, transitioning: this.travelling, open: this.overlays.open }
  }

  dispose(): void {
    const { street, lodge } = this.host
    this.overlays.dispose()
    lodge.setVigil(false)
    lodge.setNight(false)
    lodge.setSign(true)
    lodge.setNextDay(false)
    this.putAway(false)
    this.mark.root.removeFromParent()
    const index = street.solver.solids.indexOf(this.markSolid)
    if (index >= 0) street.solver.solids.splice(index, 1)
    this.office?.place.root.removeFromParent()
    this.interview?.place.root.removeFromParent()
  }

  // === Story ===

  /** Something has been said right through to the end. */
  private heard(graphId: string): void {
    const p = this.progress
    const question = this.question()
    switch (graphId) {
      case talk.STERLING_WARRANT.id:
        p.warrantServed = true
        break
      case talk.OFFICE_WRAP.id:
        this.travel(ARRIVALS.interview)
        return
      case talk.INTERVIEW_OPEN.id:
        p.interviewBegun = true
        break
      case talk.INTERVIEW_WRAP.id:
        this.travel(ARRIVALS.room1a)
        return
      case talk.MARK_OPEN.id:
        p.markBegun = true
        break
      case talk.ROOM_WRAP.id:
        this.travel(ARRIVALS.street)
        return
      case talk.ROSIE_DAWN.id:
        p.rosieTold = true
        this.changed()
        this.watching = 5
        this.host.setCovered(true)
        return
      case talk.LAST.id:
        p.done = true
        this.changed()
        this.finish()
        return
      default:
        if (question === null) return
        if (graphId === talk.STERLING_RIGHT[p.sterlingStep]?.id) p.sterlingStep += 1
        else if (graphId === talk.MARK_RIGHT[p.markStep]?.id) p.markStep += 1
        else if (!graphId.endsWith('.wrong')) return
    }
    this.changed()
    // One question leads to the next, until there are none left.
    if (this.question() !== null) this.confront()
  }

  /** What Miller is trying to show whoever is in front of him. */
  private question(): Question | null {
    const p = this.progress
    if (this.here === 'interview' && p.interviewBegun) return STERLING_QUESTIONS[p.sterlingStep] ?? null
    if (this.here === 'room1a' && p.markBegun) return MARK_QUESTIONS[p.markStep] ?? null
    return null
  }

  private confront(): void {
    const question = this.question()
    if (question === null) return
    const p = this.progress
    const sterling = this.here === 'interview'
    this.host.setCovered(true)
    this.overlays.showConfront(
      question.ask,
      question.offer.map((id) => {
        const { label, look } = getEvidence(id)!
        return { id, name: label, detail: look }
      }),
      (id) => {
        this.host.setCovered(false)
        if (question.right.includes(id)) this.host.talk(sterling ? talk.STERLING_RIGHT[p.sterlingStep]! : talk.MARK_RIGHT[p.markStep]!)
        else this.host.talk(talk.pushback(sterling ? 'Sterling' : 'Mark', question.wrong[id]!))
      },
    )
  }

  private graphFor(id: string): DialogueGraph {
    const p = this.progress
    switch (id) {
      case 'so.sterling':
        if (!p.warrantServed) return talk.STERLING_WARRANT
        return papersRead(p) ? talk.STERLING_FOUND : talk.STERLING_AFTER
      case 'ir.sterling':
        return p.interviewBegun ? talk.INTERVIEW_AGAIN : talk.INTERVIEW_OPEN
      case '1a.mark':
        return p.markBegun ? talk.MARK_AGAIN : talk.MARK_OPEN
      case 'rosie':
        return p.rosieTold ? talk.ROSIE_LAST : talk.ROSIE_DAWN
      default:
        return this.morettiGraph()
    }
  }

  private morettiGraph(): DialogueGraph {
    const p = this.progress
    if (this.here === 'office') {
      if (!p.warrantServed) return talk.MORETTI_WARRANT
      if (!p.safeOpen) return talk.MORETTI_SAFE
      if (!papersRead(p)) return talk.MORETTI_PAPERS
      if (!p.nameMatched) return talk.MORETTI_NAME
      return p.coatSearched ? talk.OFFICE_WRAP : talk.MORETTI_COAT
    }
    if (this.here === 'interview') {
      if (!p.interviewBegun) return talk.MORETTI_INTERVIEW
      return p.sterlingStep < STERLING_QUESTIONS.length ? talk.MORETTI_PRESS : talk.INTERVIEW_WRAP
    }
    if (this.here === 'room1a') {
      if (!p.markArrived) return talk.MORETTI_SEARCH
      if (!p.markBegun) return talk.MORETTI_MARK
      return p.markStep < MARK_QUESTIONS.length ? talk.MORETTI_STEPS : talk.ROOM_WRAP
    }
    if (p.done) return talk.MORETTI_DONE
    return p.rosieTold ? talk.LAST : talk.MORETTI_DAWN
  }

  /** A paper has been put down, and what it said has sunk in. */
  private paperDown(): void {
    const p = this.progress
    if (this.here === 'office' && p.coatSearched) this.host.talk(talk.OFFICE_WRAP)
    else if (this.here === 'room1a' && p.pageFound && !p.markArrived) this.letMarkIn()
  }

  /** The lamp was off. Then it is on, and Mark is standing there. */
  private letMarkIn(): void {
    this.cut(
      () => {
        this.progress.markArrived = true
        const [x, y, z, yaw] = ARRIVALS.room1a.miller
        this.host.player.spawn(x, y, z, yaw)
        this.setRoom()
        this.changed()
      },
      () => this.host.talk(talk.MARK_ENTERS),
    )
  }

  /** Room 1A as it is now: dark and empty, or lit with Mark in it. */
  private setRoom(): void {
    const { markArrived } = this.progress
    this.host.lodge.setVigil(true, markArrived, markArrived)
    this.mark.root.visible = markArrived
    if (markArrived) this.markSolid.copy(around(...MARK_AT))
    else this.markSolid.makeEmpty()
  }

  /** The tape comes down, and that is the last of it. */
  private finish(): void {
    this.cut(
      () => {
        const { host } = this
        host.lodge.setTapeDown(true)
        host.moretti.place(this.street.solver, 3.4, PATH, -3.3, -1.9)
        host.moretti.post(3.4, -3.3, -1.9)
        host.player.spawn(0.2, ROAD, -8.4, 0)
        host.setCovered(true)
        this.ending = 3.2
      },
      () => this.host.setCovered(true),
    )
  }

  private file(id: string): void {
    this.changed()
    const { label, art = '', examine } = getEvidence(id)!
    this.host.setCovered(true)
    this.overlays.showPage({ title: label, art, text: examine })
  }

  private changed(): void {
    this.refresh()
    this.host.save({ place: this.here, progress: { ...this.progress } })
  }

  /** Go to black, change something, come back. */
  private cut(change: () => void, after: () => void): void {
    if (this.travelling) return
    this.travelling = true
    this.host.letGo()
    this.host.setCovered(true)
    this.overlays.through(change, () => {
      this.travelling = false
      this.host.setCovered(false)
      after()
    })
  }

  private travel(arrival: Arrival): void {
    let first: DialogueGraph | null = null
    this.cut(
      () => {
        first = this.arrive(arrival)
        this.changed()
      },
      () => {
        if (first !== null) this.host.talk(first)
      },
    )
  }

  /** Put everyone in place. Returns what is said on the way in, if anything. */
  private arrive(arrival: Arrival): DialogueGraph | null {
    const p = this.progress
    const { host } = this
    this.here = arrival.place
    this.indoors = false
    const { lodge, rosie, moretti } = host
    const dawn = this.here === 'street'
    // At dawn it is a crime scene again: tape across the steps, a constable either side.
    lodge.setNextDay(!dawn)
    if (dawn && p.done) lodge.setTapeDown(true)
    lodge.setClock(dawn ? 6 : 1, dawn ? 25 : 50)
    this.mark.root.visible = false
    this.markSolid.makeEmpty()
    lodge.setVigil(false)
    lodge.setNight(this.here === 'room1a')
    if (this.here === 'room1a') this.setRoom()
    rosie.setStation(dawn ? 'footpath' : 'reception')
    const place = { office: () => this.officePlace(), interview: () => this.interviewPlace(), room1a: () => this.room, street: () => this.street }[this.here]()
    host.enter(place, arrival.miller)
    const [x, y, z, yaw] = arrival.moretti
    moretti.place(place.solver, x, y, z, yaw)
    moretti.post(x, z, yaw)
    this.refresh()
    if (this.here === 'office') {
      this.office!.built.setSafeOpen(p.safeOpen, true)
      return p.officeIntroDone ? null : talk.OFFICE_INTRO
    }
    if (this.here === 'interview') return p.interviewIntroDone ? null : talk.INTERVIEW_INTRO
    if (this.here === 'room1a') return p.roomIntroDone ? null : talk.ROOM_INTRO
    return p.dawnIntroDone ? null : talk.DAWN_INTRO
  }

  private officePlace(): Place {
    if (this.office !== null) return this.office.place
    const { camera, moretti } = this.host
    const built = buildOffice(lodgeMaterials())
    built.setClock(7, 55)
    const place = roomPlace('office', camera, { ...built, solids: [...built.solids, ...moretti.solids, around(...STERLING_AT)] }, MOODS.early)
    const sterling = standing('sterling', STERLING_AT, Math.PI)
    place.root.add(sterling.root)
    place.people.push({ body: sterling, reach: 20 }, { body: moretti.body, reach: 20 })
    searchThings(place.registry, built)
    person(place.registry, 'so.sterling', sterling.root, null, [1.3, 0, 1.3], 2.3)
    person(place.registry, 'moretti', moretti.body.root, moretti.hitProxy, [3.4, 0, 0.1], 1.9)
    this.office = { place, built, sterling }
    this.talkers.set('office.sterling', sterling.root.position)
    return place
  }

  private interviewPlace(): Place {
    if (this.interview !== null) return this.interview.place
    const { camera, moretti } = this.host
    const built = buildInterview(lodgeMaterials())
    const place = roomPlace('interview', camera, { ...built, solids: [...built.solids, ...moretti.solids] }, MOODS.tube, 5)
    const sterling = standing('sterling', SEAT_AT, Math.PI)
    sterling.seated = true
    place.root.add(sterling.root)
    place.people.push({ body: sterling, reach: 20 }, { body: moretti.body, reach: 20 })
    interviewThings(place.registry, built, sterling.root)
    person(place.registry, 'moretti', moretti.body.root, moretti.hitProxy, [1.6, 0, -0.65], 1.8)
    this.interview = { place, built, sterling }
    this.talkers.set('interview.sterling', sterling.root.position)
    return place
  }

  /** Bring everything that depends on the story into line with it. */
  private refresh(): void {
    const p = this.progress
    this.overlays.setGoal(objective(p, this.here))
    this.overlays.setCaption(lines.CAPTIONS[this.here === 'street' && this.indoors ? 'lodge' : this.here])
    this.host.setEvidence(evidenceSoFar(p))

    const say = (place: Place | undefined, looks: Readonly<Record<string, string>>): void => {
      for (const [id, text] of Object.entries(looks)) {
        const entry = place?.registry.get(id)
        if (entry !== undefined) entry.description = text
      }
    }
    if (this.office !== null) {
      const { place, built } = this.office
      built.setSafeOpen(p.safeOpen)
      built.setCoat(!p.coatSearched)
      for (const id of ['so.deed', 'so.birth']) place.registry.get(id)!.active = p.safeOpen
      say(place, {
        ...lines.OFFICE,
        'so.sterling': papersRead(p) ? lines.STERLING.after : lines.STERLING.before,
        'so.safe': p.safeOpen ? lines.SAFE.open : lines.SAFE.shut,
        'so.coats': p.coatSearched ? lines.COATS.after : p.nameMatched ? lines.COATS.wanted : lines.COATS.before,
      })
    }
    say(this.interview?.place, lines.INTERVIEW)
    this.room.registry.get('1a.mark')!.active = p.markArrived
    say(this.room, { ...lines.ROOM_1A, '1a.map': p.pageFound ? lines.MAP.after : lines.MAP.before, '1a.mark': p.markStep < MARK_QUESTIONS.length ? lines.MARK.before : lines.MARK.after })
    say(this.street, lines.DAWN)
    if (this.here === 'street' && !p.rosieTold) this.host.lodge.setSign(true)
    this.host.refreshLook()
  }

  /** What went to the lab or the morgue, and Mark's bag. */
  private putAway(away: boolean): void {
    const { gone, left, street, lodge, room } = this.host
    const { needle, temple, sling, frame, lighter, note } = room.props
    const objects: Object3D[] = [...gone, lodge.props.suitcase, needle, temple, sling, frame, lighter, note]
    for (const object of objects) street.details?.putAway(object, away)
    for (const object of left) street.details?.putAway(object, !away)
  }
}

function standing(id: 'sterling', at: readonly [number, number, number], facing: number): Character {
  const someone = Character.from(id, 1)
  someone.facing = facing
  someone.setPosition(...at)
  return someone
}

/** The room a standing person takes up. */
function around(x: number, y: number, z: number): Box3 {
  return new Box3(new Vector3(x - 0.29, y, z - 0.29), new Vector3(x + 0.29, y + 1.85, z + 0.29))
}
