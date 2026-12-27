import * as THREE from 'three'
import { gsap } from 'gsap'
import { PLAYER } from '../core/config.ts'
import { emit } from '../core/events.ts'
import type { DialogueEndReason, DialogueRunner } from '../dialogue/runner.ts'
import type { DialogueGraph } from '../dialogue/graph.ts'
import {
  CHAPTER2_BANK_BARROW_TALK,
  CHAPTER2_BANK_BARROW_WRAP,
  CHAPTER2_BANK_INTRO,
  CHAPTER2_BANK_MORETTI_WAIT,
  CHAPTER2_BANK_MORETTI_WRAP,
  CHAPTER2_BAR_BARMAN_TALK,
  CHAPTER2_BAR_BARMAN_WRAP,
  CHAPTER2_BAR_INTRO,
  CHAPTER2_BAR_MORETTI_WAIT,
  CHAPTER2_BAR_MORETTI_WRAP,
  CHAPTER2_INTRO,
  CHAPTER2_LODGE_INTRO,
  CHAPTER2_LODGE_MARK_TALK,
  CHAPTER2_LODGE_MARK_WRAP,
  CHAPTER2_LODGE_MORETTI_WAIT,
  CHAPTER2_LODGE_MORETTI_WRAP,
  CHAPTER2_LODGE_ROSIE_TALK,
  CHAPTER2_LODGE_ROSIE_WRAP,
  CHAPTER2_MORETTI_LEAD,
  CHAPTER2_MORETTI_MORNING_WAIT,
  CHAPTER2_MORETTI_MORNING_WRAP,
  CHAPTER2_MORETTI_WAIT,
  CHAPTER2_MORETTI_WRAP,
  CHAPTER2_MORNING_INTRO,
  CHAPTER2_OFFICE_INTRO,
  CHAPTER2_OFFICE_MORETTI_WAIT,
  CHAPTER2_OFFICE_MORETTI_WRAP,
  CHAPTER2_OFFICE_STERLING_TALK,
  CHAPTER2_OFFICE_STERLING_WRAP,
  CHAPTER2_SEARCH_CRYSTAL,
  CHAPTER2_SEARCH_RAKOV,
} from '../dialogue/graphs/chapter2.ts'
import type { ActionControls, ActionLabel } from '../ui/controls.ts'
import { InteractableRegistry, distanceToProxy, type Interactable } from '../game/interactables.ts'
import { PointerControl } from '../game/pointer.ts'
import { Player } from '../player/player.ts'
import type { Billboard } from '../sprites/billboard.ts'
import { IsoCamera } from '../systems/iso-camera.ts'
import { BoxCollisionSolver } from '../world/collision.ts'
import { createHitProxy } from '../world/hitProxy.ts'
import {
  BAR_BARMAN_FACING,
  BAR_BARMAN_POSITION,
  BAR_MORETTI_FACING,
  BAR_MORETTI_POSITION,
  buildMahoneysBar,
  type MahoneysBar,
} from '../world/mahoneys-bar.ts'
import {
  LODGE_MARK_FACING,
  LODGE_MARK_POSITION,
  LODGE_MORETTI_FACING,
  LODGE_MORETTI_POSITION,
  LODGE_ROSIE_FACING,
  LODGE_ROSIE_POSITION,
  buildParadiseLodge,
  type ParadiseLodge,
} from '../world/paradise-lodge.ts'
import { buildPoliceStation, type PoliceStation } from '../world/police-station.ts'
import {
  OFFICE_MORETTI_FACING,
  OFFICE_MORETTI_POSITION,
  OFFICE_STERLING_FACING,
  OFFICE_STERLING_POSITION,
  buildSterlingOffice,
  type SterlingOffice,
} from '../world/sterling-office.ts'
import {
  BANK_BARROW_FACING,
  BANK_BARROW_POSITION,
  BANK_MORETTI_FACING,
  BANK_MORETTI_POSITION,
  buildFitzroyBank,
  type FitzroyBank,
} from '../world/fitzroy-bank.ts'

/**
 * Chapter 2, at St Kilda Police Station, Mahoney's Bar, the Paradise Lodge,
 * Sterling & Co. and the National Bank. Six scenes:
 *
 * 1. Opening, after hours. Search the records terminal for Crystal, then pull
 *    V. Rakov's record and read the printout.
 * 2. The next morning. Moretti's overnight file is on the desk. Read Crystal's
 *    1993 complaint, then work out the next lead with Moretti.
 * 3. Mahoney's Bar, before the lunch crowd. Question the barman about Crystal,
 *    Rakov and the M in her diary.
 * 4. The Paradise Lodge, the same afternoon. Question Rosie and Mark, who
 *    names Sterling and puts him on the side stairs.
 * 5. Sterling & Co., Acland Street. Question Sterling about Crystal's trust,
 *    and catch him out with his own ledger and desk diary.
 * 6. The National Bank, Fitzroy Street, the next morning. Check the bank's own
 *    record of the trust account with the branch manager, Mr Barrow.
 *
 * The rooms are small dioramas with their own collision, props and hit
 * registry. The chapter shares one WebGL renderer, camera and HUD, and borrows
 * the running game's action button, dialogue panel and dialogue runner so the
 * controls, focus flow and text styling stay identical across scenes.
 */

export interface Chapter2Deps {
  readonly hudRoot: HTMLElement
  readonly controls: ActionControls
  readonly runner: DialogueRunner
  readonly startDialogue: (graph: DialogueGraph) => void
}

type InteractionState = 'idle' | 'walking' | 'inRange'
type ScenePhase = 'opening' | 'morning' | 'bar' | 'lodge' | 'office' | 'bank'
type DialogueKind =
  | 'intro'
  | 'crystal'
  | 'rakov'
  | 'morettiWait'
  | 'morettiWrap'
  | 'morningIntro'
  | 'morningWait'
  | 'morningLead'
  | 'morningWrap'
  | 'barIntro'
  | 'barMorettiWait'
  | 'barMorettiWrap'
  | 'barmanTalk'
  | 'barmanWrap'
  | 'lodgeIntro'
  | 'lodgeRosieTalk'
  | 'lodgeRosieWrap'
  | 'lodgeMarkTalk'
  | 'lodgeMarkWrap'
  | 'lodgeMorettiWait'
  | 'lodgeMorettiWrap'
  | 'officeIntro'
  | 'officeSterlingTalk'
  | 'officeSterlingWrap'
  | 'officeMorettiWait'
  | 'officeMorettiWrap'
  | 'bankIntro'
  | 'bankBarrowTalk'
  | 'bankBarrowWrap'
  | 'bankMorettiWait'
  | 'bankMorettiWrap'

const DIALOGUE_KIND_BY_GRAPH: Readonly<Record<string, DialogueKind>> = {
  [CHAPTER2_INTRO.id]: 'intro',
  [CHAPTER2_SEARCH_CRYSTAL.id]: 'crystal',
  [CHAPTER2_SEARCH_RAKOV.id]: 'rakov',
  [CHAPTER2_MORETTI_WAIT.id]: 'morettiWait',
  [CHAPTER2_MORETTI_WRAP.id]: 'morettiWrap',
  [CHAPTER2_MORNING_INTRO.id]: 'morningIntro',
  [CHAPTER2_MORETTI_MORNING_WAIT.id]: 'morningWait',
  [CHAPTER2_MORETTI_LEAD.id]: 'morningLead',
  [CHAPTER2_MORETTI_MORNING_WRAP.id]: 'morningWrap',
  [CHAPTER2_BAR_INTRO.id]: 'barIntro',
  [CHAPTER2_BAR_MORETTI_WAIT.id]: 'barMorettiWait',
  [CHAPTER2_BAR_MORETTI_WRAP.id]: 'barMorettiWrap',
  [CHAPTER2_BAR_BARMAN_TALK.id]: 'barmanTalk',
  [CHAPTER2_BAR_BARMAN_WRAP.id]: 'barmanWrap',
  [CHAPTER2_LODGE_INTRO.id]: 'lodgeIntro',
  [CHAPTER2_LODGE_ROSIE_TALK.id]: 'lodgeRosieTalk',
  [CHAPTER2_LODGE_ROSIE_WRAP.id]: 'lodgeRosieWrap',
  [CHAPTER2_LODGE_MARK_TALK.id]: 'lodgeMarkTalk',
  [CHAPTER2_LODGE_MARK_WRAP.id]: 'lodgeMarkWrap',
  [CHAPTER2_LODGE_MORETTI_WAIT.id]: 'lodgeMorettiWait',
  [CHAPTER2_LODGE_MORETTI_WRAP.id]: 'lodgeMorettiWrap',
  [CHAPTER2_OFFICE_INTRO.id]: 'officeIntro',
  [CHAPTER2_OFFICE_STERLING_TALK.id]: 'officeSterlingTalk',
  [CHAPTER2_OFFICE_STERLING_WRAP.id]: 'officeSterlingWrap',
  [CHAPTER2_OFFICE_MORETTI_WAIT.id]: 'officeMorettiWait',
  [CHAPTER2_OFFICE_MORETTI_WRAP.id]: 'officeMorettiWrap',
  [CHAPTER2_BANK_INTRO.id]: 'bankIntro',
  [CHAPTER2_BANK_BARROW_TALK.id]: 'bankBarrowTalk',
  [CHAPTER2_BANK_BARROW_WRAP.id]: 'bankBarrowWrap',
  [CHAPTER2_BANK_MORETTI_WAIT.id]: 'bankMorettiWait',
  [CHAPTER2_BANK_MORETTI_WRAP.id]: 'bankMorettiWrap',
}

const MORETTI_POSITION = new THREE.Vector3(3.12, 0, 1.3)
const MORETTI_FACING = 2.58
const OPENING_CAPTION = '<span>St Kilda Police Station</span><span>26 February 1994</span>'
const MORNING_CAPTION = '<span>St Kilda Police Station</span><span>27 February 1994</span>'
const BAR_CAPTION = "<span>Mahoney's Bar</span><span>Fitzroy Street &middot; 27 February 1994</span>"
const TERMINAL_LOOK_OPENING = 'A police terminal, green text on a black screen.'
const TERMINAL_LOOK_PULLING = 'The terminal is pulling V. Rakov’s record.'
const TERMINAL_LOOK_RECORD = 'V. Rakov’s record is on the screen. A 1993 charge sheet and a photograph.'
const TERMINAL_LOOK_MORNING = 'The terminal is quiet. The Rakov file has gone to print.'
const COMPLAINT_LOOK = "A printout on the desk. Crystal's 1993 complaint."
const COMPLAINT_LOOK_READ = "Crystal's 1993 complaint, open on the desk."
const BAR_MORETTI_LOOK = 'Constable Moretti, by the door.'
const BARMAN_LOOK = 'The barman, wiping a glass.'
const BARMAN_LOOK_TALKED = 'The barman, back at his glasses.'
const BAR_BOOTH_LOOK = 'A red vinyl booth by the window.'
const BAR_BOOTH_LOOK_TALKED = "Crystal's booth. From it she could watch the door."
const BAR_TILL_LOOK = 'A brass till. Bar tabs are clipped to the side.'
const BAR_TILL_LOOK_TALKED = "Mark's open tab. 'M. — Tuesdays.' He never came back to settle it."
const LODGE_CAPTION = '<span>Paradise Lodge</span><span>Fitzroy Street &middot; 27 February 1994</span>'
const LODGE_ROSIE_LOOK = 'Rosie, behind the reception desk.'
const LODGE_ROSIE_LOOK_TALKED = 'Rosie, watching the stairs.'
const LODGE_MARK_LOOK = 'Mark, by the stairs with a packed bag.'
const LODGE_MARK_LOOK_TALKED = 'Mark, waiting by his bag.'
const LODGE_MORETTI_LOOK = 'Constable Moretti, by the door.'
const LODGE_REGISTER_LOOK = "The guest register. Room 4 is signed 'M.' in a hard hand."
const LODGE_REGISTER_LOOK_TALKED =
  "The guest register. Room 4: 'M.', paid by the week in cash. Room 1A: Crystal, four years."
const LODGE_LEDGER_LOOK = "Rosie's rent book. Every room has a line and a date."
const LODGE_LEDGER_LOOK_TALKED = "Crystal's rent came from a solicitor's account: Sterling & Co."
const LODGE_KEYS_LOOK = "Pigeonholes for nine rooms. Room 1A's key is gone; Room 4's is still on its hook."
const LODGE_WINDOW_LOOK = 'Lace curtains over the front window. Fitzroy Street on a quiet afternoon.'
const LODGE_STAIRS_LOOK = 'The main stairs. Room 1A is up on the first floor.'
const LODGE_STAIRS_LOOK_TALKED = 'The main stairs. Room 1A is sealed off with police tape.'
const LODGE_PARLOUR_LOOK = 'The parlour door. Crystal wrote in her notebook at the table inside.'
const LODGE_CLOCK_LOOK = 'The hall clock. Ten to two.'
const LODGE_CASE_LOOK = "Mark's suitcase, packed."
const LODGE_CASE_LOOK_TALKED = "Mark's suitcase, still packed. He's staying put for now."
const OFFICE_CAPTION = '<span>Sterling &amp; Co.</span><span>Acland Street &middot; 27 February 1994</span>'
const OFFICE_STERLING_LOOK = 'Mr Sterling, behind his desk.'
const OFFICE_STERLING_LOOK_TALKED = 'Mr Sterling, watching the door.'
const OFFICE_MORETTI_LOOK = 'Constable Moretti, by the door.'
const OFFICE_LEDGER_LOOK = 'An open trust ledger. Columns of figures in a neat hand.'
const OFFICE_LEDGER_LOOK_TALKED =
  "Crystal's trust account. Three payments to 'S. Sterling — drawings', $4,500 since January."
const OFFICE_DIARY_LOOK = 'A leather desk diary, open at this week.'
const OFFICE_DIARY_LOOK_TALKED = "Tuesday the 22nd: 'Lodge, 1A — 3 p.m.' In Sterling's own hand."
const OFFICE_FILES_LOOK = 'Filing cabinets. Drawers labelled by client.'
const OFFICE_FILES_LOOK_TALKED = 'The Crystal file. The February bank statements have been torn out.'
const OFFICE_SAFE_LOOK = 'A steel safe in the corner, dial and brass handle.'
const OFFICE_SAFE_LOOK_TALKED = "The safe. A deed box inside is marked 'Crystal — trust'."
const OFFICE_BOOKS_LOOK = 'Law reports along the wall. Sterling & Co., established 1968.'
const OFFICE_CERTIFICATES_LOOK = 'Framed admissions on the wall. Edward Sterling, admitted 1971.'
const OFFICE_WINDOW_LOOK = 'A sash window over Acland Street, late afternoon.'
const OFFICE_COATS_LOOK = 'A coat stand by the door. Overcoat, hat and umbrella.'
const OFFICE_CLOCK_LOOK = 'A wall clock. Quarter past four.'
const BANK_CAPTION = '<span>The National Bank</span><span>Fitzroy Street &middot; 28 February 1994</span>'
const BANK_BARROW_LOOK = 'Mr Barrow, behind the counter.'
const BANK_BARROW_LOOK_TALKED = 'Mr Barrow, writing up copies of the slips.'
const BANK_MORETTI_LOOK = 'Constable Moretti, by the door.'
const BANK_COUNTER_LOOK = 'The teller counter. Brass grille, marble top and two shut tills.'
const BANK_ACCOUNT_LOOK = 'A trust ledger, open at this month.'
const BANK_ACCOUNT_LOOK_TALKED =
  "Crystal's trust account. Four withdrawals of $1,500; the last one emptied it on Tuesday the 22nd."
const BANK_SLIPS_LOOK = 'A tray of withdrawal slips, each one numbered and timed.'
const BANK_SLIPS_LOOK_TALKED =
  "Crystal's last slip: $1,500 in cash, timed 3.10 p.m. on Tuesday the 22nd, signed E. Sterling."
const BANK_CALENDAR_LOOK = 'A desk calendar. Monday, 28 February.'
const BANK_VAULT_LOOK = 'The branch vault. A steel door with a brass wheel.'
const BANK_WINDOW_LOOK = 'A sash window. Fitzroy Street just after nine.'
const BANK_CLOCK_LOOK = 'The bank clock. Ten past nine.'
const BANK_POSTER_LOOK = "A savings poster: 'A secure future starts with a deposit.'"
const BANK_LEDGE_LOOK = 'A customer writing ledge. Pens on chains and a pad of deposit slips.'

export class Chapter2Opening {
  readonly isActive = true
  readonly registry = new InteractableRegistry()
  readonly station: PoliceStation
  readonly player: Player
  readonly iso: IsoCamera
  readonly renderer: THREE.WebGLRenderer
  readonly moretti: Billboard
  readonly barman: Billboard
  readonly rosie: Billboard
  readonly mark: Billboard
  readonly sterling: Billboard
  readonly barrow: Billboard

  private readonly scene = new THREE.Scene()
  private readonly deps: Chapter2Deps
  private solver: BoxCollisionSolver
  private bar: MahoneysBar | null = null
  private lodge: ParadiseLodge | null = null
  private office: SterlingOffice | null = null
  private bank: FitzroyBank | null = null
  private readonly pointer: PointerControl
  private readonly canvas: HTMLCanvasElement
  private readonly locationEl: HTMLDivElement
  private readonly recordEl: HTMLDivElement
  private readonly recordClose: HTMLButtonElement
  private readonly complaintEl: HTMLDivElement
  private readonly complaintClose: HTMLButtonElement
  private readonly fadeEl: HTMLDivElement
  private readonly keyLight: THREE.DirectionalLight
  private readonly fillLight: THREE.DirectionalLight
  private readonly ambientLight: THREE.AmbientLight
  private readonly hemiLight: THREE.HemisphereLight
  private readonly background = new THREE.Color(0x0a1015)
  private fadeTimeline: ReturnType<typeof gsap.timeline> | undefined
  private readonly raycaster = new THREE.Raycaster()
  private readonly tmpPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private readonly tmpHit = new THREE.Vector3()
  private readonly tmpBox = new THREE.Box3()
  private readonly tmpCenter = new THREE.Vector3()
  private readonly tmpRoutePoint = new THREE.Vector3()
  private route: Array<{ x: number; z: number }> = []

  private selected: Interactable | null = null
  private lookId: string | null = null
  private state: InteractionState = 'idle'
  private stageValue: 0 | 1 | 2 = 0
  private phase: ScenePhase = 'opening'
  private introDone = false
  private openingDone = false
  private recordOpen = false
  private transitioning = false
  private morningIntroDone = false
  private complaintOpen = false
  private complaintRead = false
  private leadDone = false
  private barIntroDone = false
  private barmanTalked = false
  private lodgeIntroDone = false
  private rosieTalked = false
  private markTalked = false
  private officeIntroDone = false
  private sterlingTalked = false
  private bankIntroDone = false
  private barrowTalked = false
  private pendingDialogue: DialogueKind | null = null
  private lastActionLabel: ActionLabel | null = null
  private frameCount = 0
  private disposed = false

  constructor(
    miller: Billboard,
    moretti: Billboard,
    barman: Billboard,
    rosie: Billboard,
    mark: Billboard,
    sterling: Billboard,
    barrow: Billboard,
    deps: Chapter2Deps,
  ) {
    this.deps = deps
    this.moretti = moretti
    this.barman = barman
    this.rosie = rosie
    this.mark = mark
    this.sterling = sterling
    this.barrow = barrow

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.domElement.id = 'chapter2-canvas'
    renderer.domElement.tabIndex = -1
    document.body.appendChild(renderer.domElement)
    this.renderer = renderer
    this.canvas = renderer.domElement
    this.scene.background = this.background

    // Lights: cool overhead fluorescent key, soft fill, a green wash from the
    // tube that is the only thing lighting the desk from the front. The refs
    // are kept so the next-morning scene can warm the room up.
    this.keyLight = new THREE.DirectionalLight(0xdbe8f2, 2.25)
    this.keyLight.position.set(3.5, 7.5, -3)
    this.keyLight.castShadow = true
    this.keyLight.shadow.mapSize.set(1024, 1024)
    this.keyLight.shadow.camera.left = -8
    this.keyLight.shadow.camera.right = 8
    this.keyLight.shadow.camera.top = 8
    this.keyLight.shadow.camera.bottom = -8
    this.keyLight.shadow.bias = -0.0006
    this.scene.add(this.keyLight)
    this.fillLight = new THREE.DirectionalLight(0xffe4bc, 0.55)
    this.fillLight.position.set(-4, 3, 5)
    this.scene.add(this.fillLight)
    this.ambientLight = new THREE.AmbientLight(0xb8c9d2, 0.72)
    this.scene.add(this.ambientLight)
    this.hemiLight = new THREE.HemisphereLight(0xd4e0ea, 0x4c4a3e, 0.8)
    this.scene.add(this.hemiLight)

    const aspect = window.innerWidth / window.innerHeight
    const distance = Math.min(34, 13.5 * Math.max(1, 0.72 / aspect))
    this.iso = new IsoCamera(aspect, {
      azimuth: Math.PI,
      polar: Math.PI * 0.3,
      distance,
      target: new THREE.Vector3(0, 0.85, 0.45),
      minDistance: 7,
      maxDistance: 34,
      azimuthClamp: [Math.PI * 0.72, Math.PI * 1.28],
      polarClamp: [Math.PI * 0.14, Math.PI * 0.42],
    })
    this.iso.apply()

    this.station = buildPoliceStation()
    this.scene.add(this.station.group)

    this.player = new Player(miller)
    this.scene.add(this.player.root)
    moretti.facing = MORETTI_FACING
    moretti.setPosition(MORETTI_POSITION.x, MORETTI_POSITION.y, MORETTI_POSITION.z)
    this.scene.add(moretti.root)
    // The barman waits out of sight until the bar scene. Same cut for every
    // view: he stays behind the counter looking out at the room.
    barman.facing = BAR_BARMAN_FACING
    barman.setPosition(BAR_BARMAN_POSITION.x, BAR_BARMAN_POSITION.y, BAR_BARMAN_POSITION.z)
    barman.root.name = 'barman'
    barman.root.visible = false
    this.scene.add(barman.root)

    // Rosie and Mark wait out of sight until the Paradise Lodge. Rosie stays
    // behind reception and Mark stands by the stairs with his suitcase.
    rosie.facing = LODGE_ROSIE_FACING
    rosie.setPosition(LODGE_ROSIE_POSITION.x, LODGE_ROSIE_POSITION.y, LODGE_ROSIE_POSITION.z)
    rosie.root.name = 'rosie'
    rosie.root.visible = false
    this.scene.add(rosie.root)
    mark.facing = LODGE_MARK_FACING
    mark.setPosition(LODGE_MARK_POSITION.x, LODGE_MARK_POSITION.y, LODGE_MARK_POSITION.z)
    mark.root.name = 'mark'
    mark.root.visible = false
    this.scene.add(mark.root)

    // Sterling waits out of sight until his office on Acland Street. He stands
    // behind his desk looking out at the room.
    sterling.facing = OFFICE_STERLING_FACING
    sterling.setPosition(OFFICE_STERLING_POSITION.x, OFFICE_STERLING_POSITION.y, OFFICE_STERLING_POSITION.z)
    sterling.root.name = 'sterling'
    sterling.root.visible = false
    this.scene.add(sterling.root)

    // Mr Barrow waits out of sight until the National Bank on Fitzroy Street.
    // He stands behind the counter looking out at the banking chamber.
    barrow.facing = BANK_BARROW_FACING
    barrow.setPosition(BANK_BARROW_POSITION.x, BANK_BARROW_POSITION.y, BANK_BARROW_POSITION.z)
    barrow.root.name = 'barrow'
    barrow.root.visible = false
    this.scene.add(barrow.root)

    const solids = [...this.station.solids, new THREE.Box3(
      new THREE.Vector3(MORETTI_POSITION.x - 0.28, 0, MORETTI_POSITION.z - 0.28),
      new THREE.Vector3(MORETTI_POSITION.x + 0.28, 1.82, MORETTI_POSITION.z + 0.28),
    )]
    this.solver = new BoxCollisionSolver(solids, this.station.floors)
    this.player.setSolver(this.solver)
    this.player.spawn(this.station.spawn.x, this.station.spawn.y, this.station.spawn.z, this.station.spawnYaw)

    this.registerInteractables()

    this.pointer = new PointerControl(this.canvas, this.iso, {
      onClick: (clientX, clientY) => {
        this.handleClick(clientX, clientY)
      },
      onHover: (clientX, clientY) => {
        this.handleHover(clientX, clientY)
      },
      onHoverEnd: () => {
        this.canvas.style.cursor = 'default'
      },
      onPrimaryDown: () => {},
      isBlocked: () => this.isBlocked(),
    })

    // Location caption, quiet and out of the way.
    this.locationEl = document.createElement('div')
    this.locationEl.className = 'c2-location'
    this.locationEl.innerHTML = OPENING_CAPTION
    deps.hudRoot.appendChild(this.locationEl)

    // Record printout overlay: the payoff of the opening.
    this.recordEl = document.createElement('div')
    this.recordEl.className = 'c2-record'
    this.recordEl.setAttribute('role', 'dialog')
    this.recordEl.setAttribute('aria-label', 'V. Rakov criminal record')
    this.recordEl.setAttribute('aria-hidden', 'true')
    this.recordEl.inert = true
    this.recordEl.innerHTML = `
      <div class="c2-record-sheet">
        <p class="c2-record-kicker">Victoria Police &mdash; Criminal Record</p>
        <div class="c2-record-body">
          <figure class="c2-record-photo">
            <img src="/textures/victor-record.jpg" alt="V. Rakov, 1993" width="1024" height="1024" />
            <figcaption>V. Rakov &middot; 1993</figcaption>
          </figure>
          <dl class="c2-record-fields">
            <div><dt>Name</dt><dd>Victor Rakov</dd></div>
            <div><dt>Born</dt><dd>1946</dd></div>
            <div><dt>Record</dt><dd>Assault. Armed robbery.</dd></div>
            <div><dt>Released</dt><dd>1993</dd></div>
            <div><dt>Associate</dt><dd>Crystal. Complaint withdrawn, 1993.</dd></div>
          </dl>
        </div>
        <button type="button" class="c2-record-close" id="c2-record-close">Close record</button>
      </div>
    `
    deps.hudRoot.appendChild(this.recordEl)
    const closeButton = this.recordEl.querySelector<HTMLButtonElement>('#c2-record-close')
    if (closeButton === null) {
      throw new Error('Chapter 2 record overlay is missing its close button')
    }
    this.recordClose = closeButton
    this.recordClose.addEventListener('click', this.handleRecordClose)

    // Complaint printout overlay: the payoff of the next morning.
    this.complaintEl = document.createElement('div')
    this.complaintEl.className = 'c2-complaint'
    this.complaintEl.setAttribute('role', 'dialog')
    this.complaintEl.setAttribute('aria-label', 'Crystal 1993 complaint')
    this.complaintEl.setAttribute('aria-hidden', 'true')
    this.complaintEl.inert = true
    this.complaintEl.innerHTML = `
      <div class="c2-complaint-sheet">
        <p class="c2-complaint-kicker">Victoria Police &mdash; Statement of Complaint</p>
        <dl class="c2-complaint-fields">
          <div><dt>Complainant</dt><dd>Crystal</dd></div>
          <div><dt>Other party</dt><dd>Victor Rakov</dd></div>
          <div><dt>Date</dt><dd>14 August 1993</dd></div>
          <div><dt>Place</dt><dd>Mahoney's Bar, Fitzroy Street</dd></div>
          <div><dt>Witness</dt><dd>Barman on duty</dd></div>
          <div><dt>Outcome</dt><dd>Withdrawn 16 August 1993. No charges.</dd></div>
        </dl>
        <blockquote class="c2-complaint-statement">&ldquo;He'd been drinking at the bar. He said I owed him. He took my arm and twisted it behind my back. The barman pulled him off me. I don't want to take it further.&rdquo;</blockquote>
        <button type="button" class="c2-complaint-close" id="c2-complaint-close">Close statement</button>
      </div>
    `
    deps.hudRoot.appendChild(this.complaintEl)
    const complaintClose = this.complaintEl.querySelector<HTMLButtonElement>('#c2-complaint-close')
    if (complaintClose === null) {
      throw new Error('Chapter 2 complaint overlay is missing its close button')
    }
    this.complaintClose = complaintClose
    this.complaintClose.addEventListener('click', this.handleComplaintClose)

    // Fade between the night opening and the next-morning scene.
    this.fadeEl = document.createElement('div')
    this.fadeEl.className = 'c2-fade'
    this.fadeEl.setAttribute('aria-hidden', 'true')
    deps.hudRoot.appendChild(this.fadeEl)

    window.addEventListener('resize', this.handleResize)

    // The opening starts with Moretti bringing Miller up to speed.
    this.stageValue = 0
    this.station.setTerminalStage(0)
    this.startPending(CHAPTER2_INTRO, 'intro')
    this.syncAction()
  }

  get isRecordOpen(): boolean {
    return this.recordOpen
  }

  get currentStage(): 0 | 1 | 2 {
    return this.stageValue
  }

  describe(objectId: string): string | undefined {
    return this.registry.get(objectId)?.description
  }

  handleKeyDown(event: KeyboardEvent): void {
    if (this.deps.runner.isActive) {
      return
    }
    if (this.recordOpen) {
      if (event.code === 'Escape' || event.code === 'KeyE' || event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault()
        this.closeRecord()
      }
      return
    }
    if (this.complaintOpen) {
      if (event.code === 'Escape' || event.code === 'KeyE' || event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault()
        this.closeComplaint()
      }
      return
    }
    if (event.code === 'KeyE') {
      event.preventDefault()
      this.runAction()
      return
    }
    if (event.code === 'Escape' && this.selected !== null) {
      event.preventDefault()
      this.player.stop()
      this.cancelSelection()
    }
  }

  handleDialogueEnd(graphId: string | null, _nodeId: string, reason: DialogueEndReason | undefined): void {
    const kind = graphId === null ? undefined : DIALOGUE_KIND_BY_GRAPH[graphId]
    if (kind === undefined || kind !== this.pendingDialogue) {
      this.pendingDialogue = null
      this.syncAction()
      return
    }
    this.pendingDialogue = null
    const finished = reason === 'advance'
    if (kind === 'intro') {
      this.introDone = true
    } else if (kind === 'crystal' && finished) {
      this.setStage(1)
    } else if (kind === 'rakov' && finished) {
      this.setStage(2)
      this.openingDone = true
      this.openRecord()
    } else if (kind === 'morettiWrap' && finished) {
      this.beginMorningTransition()
    } else if (kind === 'morningIntro') {
      this.morningIntroDone = true
    } else if (kind === 'morningLead' && finished) {
      this.leadDone = true
    } else if (kind === 'morningWrap' && finished) {
      this.beginBarTransition()
    } else if (kind === 'barIntro') {
      this.barIntroDone = true
    } else if (kind === 'barmanTalk' && finished) {
      this.finishBarmanTalk()
    } else if (kind === 'barMorettiWrap' && finished) {
      this.beginLodgeTransition()
    } else if (kind === 'lodgeIntro') {
      this.lodgeIntroDone = true
    } else if (kind === 'lodgeRosieTalk' && finished) {
      this.finishRosieTalk()
    } else if (kind === 'lodgeMarkTalk' && finished) {
      this.finishMarkTalk()
    } else if (kind === 'lodgeMorettiWrap' && finished) {
      this.beginOfficeTransition()
    } else if (kind === 'officeIntro') {
      this.officeIntroDone = true
    } else if (kind === 'officeSterlingTalk' && finished) {
      this.finishSterlingTalk()
    } else if (kind === 'officeMorettiWrap' && finished) {
      this.beginBankTransition()
    } else if (kind === 'bankIntro') {
      this.bankIntroDone = true
    } else if (kind === 'bankBarrowTalk' && finished) {
      this.finishBarrowTalk()
    }
    this.syncAction()
  }

  refreshAction(): void {
    const label = this.currentActionLabel()
    this.lastActionLabel = label
    this.deps.controls.setAction(label)
  }

  zoomIn(): void {
    if (this.recordOpen || this.complaintOpen) return
    this.iso.zoomIn()
  }

  zoomOut(): void {
    if (this.recordOpen || this.complaintOpen) return
    this.iso.zoomOut()
  }

  project(x: number, y: number, z: number): { x: number; y: number } {
    this.iso.camera.updateMatrixWorld()
    const v = new THREE.Vector3(x, y, z).project(this.iso.camera)
    const rect = this.canvas.getBoundingClientRect()
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
    }
  }

  debugState(): Chapter2Diagnostics {
    return {
      active: true,
      phase: this.phase,
      transitioning: this.transitioning,
      stage: this.stageValue,
      introDone: this.introDone,
      openingDone: this.openingDone,
      morningIntroDone: this.morningIntroDone,
      recordOpen: this.recordOpen,
      complaintOpen: this.complaintOpen,
      complaintRead: this.complaintRead,
      leadDone: this.leadDone,
      barIntroDone: this.barIntroDone,
      barmanTalked: this.barmanTalked,
      lodgeIntroDone: this.lodgeIntroDone,
      rosieTalked: this.rosieTalked,
      markTalked: this.markTalked,
      officeIntroDone: this.officeIntroDone,
      sterlingTalked: this.sterlingTalked,
      bankIntroDone: this.bankIntroDone,
      barrowTalked: this.barrowTalked,
      selectedId: this.selected?.id ?? null,
      interactionState: this.state,
      frame: this.frameCount,
      player: {
        x: this.player.position.x,
        y: this.player.position.y,
        z: this.player.position.z,
      },
      dialogue: {
        active: this.deps.runner.isActive,
        graphId: this.deps.runner.graphId ?? null,
        nodeId: this.deps.runner.current?.id ?? null,
      },
    }
  }

  update(delta: number, elapsed: number): void {
    if (this.disposed) {
      return
    }
    this.frameCount += 1
    this.player.cameraYaw = this.iso.yaw
    this.station.update(elapsed)
    this.bar?.update(elapsed)
    this.lodge?.update(elapsed)
    this.office?.update(elapsed)
    this.bank?.update(elapsed)
    this.player.update(delta)
    this.updateWalk()
    this.moretti.update(this.iso.yaw)
    this.rosie.update(this.iso.yaw)
    this.mark.update(this.iso.yaw)
    this.sterling.update(this.iso.yaw)
    this.barrow.update(this.iso.yaw)
    this.iso.setTarget(0, 0.85, 0.45)
    this.iso.apply()
    this.renderer.render(this.scene, this.iso.camera)
    this.syncAction()
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    window.removeEventListener('resize', this.handleResize)
    this.pointer.dispose()
    gsap.killTweensOf(this.fadeEl)
    this.fadeTimeline?.kill()
    this.fadeTimeline = undefined
    this.recordClose.removeEventListener('click', this.handleRecordClose)
    this.complaintClose.removeEventListener('click', this.handleComplaintClose)
    this.locationEl.remove()
    this.recordEl.remove()
    this.complaintEl.remove()
    this.fadeEl.remove()
    this.renderer.dispose()
    this.canvas.remove()
  }

  // --- Interactables ---

  private registerInteractables(): void {
    const add = (
      id: string,
      object: THREE.Object3D,
      proxy: THREE.Object3D,
      description: string,
      stand: readonly [number, number, number],
      range: number,
    ): Interactable => {
      const entry: Interactable = {
        id,
        object,
        proxy,
        description,
        standPoint: new THREE.Vector3(stand[0], stand[1], stand[2]),
        range,
        storey: 0,
        active: true,
        npc: id === 'ps.moretti' ? 'moretti' : undefined,
        dynamicStand: true,
      }
      this.registry.add(entry)
      return entry
    }

    const proxy = (
      id: string,
      size: readonly [number, number, number],
      position: readonly [number, number, number],
      parent: THREE.Object3D = this.station.group,
    ): THREE.Mesh => createHitProxy(id, size, position, 0, parent)

    add(
      'ps.terminal',
      this.station.props.terminal,
      proxy('ps.terminal', [0.98, 0.95, 0.66], [1.12, 1.15, 2.18]),
      TERMINAL_LOOK_OPENING,
      [0.55, 0, 1.26],
      1.45,
    )
    const complaint = add(
      'ps.complaint',
      this.station.props.complaint,
      proxy('ps.complaint', [0.6, 0.62, 0.36], [1.95, 1.08, 1.93]),
      COMPLAINT_LOOK,
      [1.2, 0, 1.3],
      1.4,
    )
    complaint.active = false
    add(
      'ps.moretti',
      this.moretti.root,
      createHitProxy('ps.moretti', [0.95, 2.05, 0.95], [0, 1.02, 0], 0, this.moretti.root),
      'Constable Moretti, at the next desk.',
      [2.48, 0, 0.62],
      2.0,
    )
    add(
      'ps.files',
      this.station.props.files,
      proxy('ps.files', [0.62, 1.46, 1.9], [-4.86, 0.7, 1.35]),
      'Filing cabinets along the wall, drawers shut.',
      [-4.12, 0, 1.35],
      1.35,
    )
    add(
      'ps.board',
      this.station.props.board,
      proxy('ps.board', [1.74, 1.08, 0.24], [-1.35, 1.98, 3.67]),
      'A noticeboard, mostly memos.',
      [-1.35, 0, 3.02],
      1.25,
    )
    add(
      'ps.window',
      this.station.props.window,
      proxy('ps.window', [1.72, 1.42, 0.24], [-3.55, 1.97, 3.67]),
      'A sash window. The blinds are shut against the night.',
      [-3.55, 0, 3.02],
      1.35,
    )
    add(
      'ps.printer',
      this.station.props.printer,
      proxy('ps.printer', [0.96, 0.76, 0.62], [4.0, 1.0, 3.25]),
      'A dot matrix printer, idle.',
      [3.98, 0, 2.38],
      1.4,
    )
    add(
      'ps.clock',
      this.station.props.clock,
      proxy('ps.clock', [0.66, 0.66, 0.24], [0.42, 2.58, 3.65]),
      'A station clock. Nearly ten.',
      [0.42, 0, 3.02],
      1.3,
    )
  }

  private registerBarInteractables(): void {
    const bar = this.bar
    if (bar === null) {
      throw new Error('Mahoney\'s Bar is not built')
    }
    const add = (
      id: string,
      object: THREE.Object3D,
      proxy: THREE.Object3D,
      description: string,
      stand: readonly [number, number, number],
      range: number,
    ): Interactable => {
      const entry: Interactable = {
        id,
        object,
        proxy,
        description,
        standPoint: new THREE.Vector3(stand[0], stand[1], stand[2]),
        range,
        storey: 0,
        active: true,
        dynamicStand: false,
      }
      this.registry.add(entry)
      return entry
    }
    const proxy = (
      id: string,
      size: readonly [number, number, number],
      position: readonly [number, number, number],
    ): THREE.Mesh => createHitProxy(id, size, position, 0, bar.group)

    // The two people to talk to. The barman works behind the counter, so his
    // hit proxy rides on his billboard root like Moretti's.
    add(
      'mb.barman',
      this.barman.root,
      createHitProxy('mb.barman', [0.9, 2.0, 0.62], [0, 1.0, 0], 0, this.barman.root),
      BARMAN_LOOK,
      [1.35, 0, 1.36],
      1.6,
    )
    add(
      'mb.moretti',
      this.moretti.root,
      createHitProxy('mb.moretti', [0.95, 2.05, 0.95], [0, 1.02, 0], 0, this.moretti.root),
      BAR_MORETTI_LOOK,
      [3.55, 0, 0.35],
      1.8,
    )
    add(
      'mb.counter',
      bar.props.counter,
      proxy('mb.counter', [1.0, 0.72, 0.7], [0.45, 1.2, 2.05]),
      'Beer taps and a worn timber counter. One tap drips into the tray.',
      [0.45, 0, 1.36],
      1.45,
    )
    add(
      'mb.shelves',
      bar.props.shelves,
      proxy('mb.shelves', [1.3, 1.3, 0.36], [2.15, 2.0, 3.54]),
      'Bottles along the back bar, most of them half full.',
      [2.65, 0, 1.38],
      2.3,
    )
    add(
      'mb.till',
      bar.props.till,
      proxy('mb.till', [0.72, 0.5, 0.5], [2.86, 1.36, 2.18]),
      BAR_TILL_LOOK,
      [2.65, 0, 1.38],
      1.5,
    )
    add(
      'mb.window',
      bar.props.window,
      proxy('mb.window', [2.2, 1.44, 0.26], [-3.7, 1.95, 3.6]),
      'The front window. Fitzroy Street is quiet before lunch.',
      [-3.65, 0, 1.45],
      2.35,
    )
    add(
      'mb.booth',
      bar.props.booth,
      proxy('mb.booth', [2.1, 1.3, 1.76], [-3.7, 1.0, 2.74]),
      BAR_BOOTH_LOOK,
      [-3.65, 0, 1.4],
      1.75,
    )
    add(
      'mb.jukebox',
      bar.props.jukebox,
      proxy('mb.jukebox', [0.9, 1.56, 0.62], [4.38, 0.8, 3.08]),
      'A Wurlitzer jukebox, lit up and humming to itself.',
      [4.55, 0, 2.3],
      1.45,
    )
    add(
      'mb.photos',
      bar.props.photos,
      proxy('mb.photos', [1.1, 1.05, 0.24], [-1.82, 2.0, 3.6]),
      "Framed photos of Mahoney's football teams, 1974 to 1989.",
      [-1.85, 0, 1.45],
      2.3,
    )
    add(
      'mb.dartboard',
      bar.props.dartboard,
      proxy('mb.dartboard', [0.26, 0.95, 1.0], [-5.24, 1.88, 0.7]),
      'A dartboard on the side wall. The chalk score is half rubbed out.',
      [-4.5, 0, 0.7],
      1.35,
    )
  }

  private registerLodgeInteractables(): void {
    const lodge = this.lodge
    if (lodge === null) {
      throw new Error('The Paradise Lodge is not built')
    }
    const add = (
      id: string,
      object: THREE.Object3D,
      proxy: THREE.Object3D,
      description: string,
      stand: readonly [number, number, number],
      range: number,
    ): Interactable => {
      const entry: Interactable = {
        id,
        object,
        proxy,
        description,
        standPoint: new THREE.Vector3(stand[0], stand[1], stand[2]),
        range,
        storey: 0,
        active: true,
        dynamicStand: false,
      }
      this.registry.add(entry)
      return entry
    }
    const proxy = (
      id: string,
      size: readonly [number, number, number],
      position: readonly [number, number, number],
    ): THREE.Mesh => createHitProxy(id, size, position, 0, lodge.group)

    // The three people to talk to. Rosie is behind the desk and Mark stands by
    // the stairs, so their hit proxies ride on their billboard roots.
    add(
      'pl.rosie',
      this.rosie.root,
      createHitProxy('pl.rosie', [0.95, 2.0, 0.62], [0, 1.0, 0], 0, this.rosie.root),
      LODGE_ROSIE_LOOK,
      [-0.35, 0, 1.55],
      2.0,
    )
    add(
      'pl.mark',
      this.mark.root,
      createHitProxy('pl.mark', [1.0, 2.05, 0.8], [0, 1.02, 0], 0, this.mark.root),
      LODGE_MARK_LOOK,
      [2.45, 0, 0.95],
      2.0,
    )
    add(
      'pl.moretti',
      this.moretti.root,
      createHitProxy('pl.moretti', [0.95, 2.05, 0.95], [0, 1.02, 0], 0, this.moretti.root),
      LODGE_MORETTI_LOOK,
      [3.5, 0, 0.15],
      1.8,
    )
    add(
      'pl.register',
      lodge.props.register,
      proxy('pl.register', [0.68, 0.2, 0.5], [-1.05, 1.14, 2.61]),
      LODGE_REGISTER_LOOK,
      [-1.05, 0, 1.68],
      1.5,
    )
    add(
      'pl.ledger',
      lodge.props.ledger,
      proxy('pl.ledger', [0.52, 0.2, 0.44], [-0.35, 1.14, 2.61]),
      LODGE_LEDGER_LOOK,
      [0.15, 0, 1.68],
      1.55,
    )
    add(
      'pl.keys',
      lodge.props.keys,
      proxy('pl.keys', [2.34, 1.3, 0.24], [-0.2, 2.11, 3.58]),
      LODGE_KEYS_LOOK,
      [-0.2, 0, 1.55],
      2.5,
    )
    add(
      'pl.window',
      lodge.props.window,
      proxy('pl.window', [1.95, 1.56, 0.26], [-3.02, 1.97, 3.58]),
      LODGE_WINDOW_LOOK,
      [-3.0, 0, 2.7],
      1.85,
    )
    add(
      'pl.stairs',
      lodge.props.stairs,
      proxy('pl.stairs', [3.5, 1.95, 1.05], [3.15, 1.1, 3.0]),
      LODGE_STAIRS_LOOK,
      [3.55, 0, 1.85],
      2.0,
    )
    add(
      'pl.parlour',
      lodge.props.parlour,
      proxy('pl.parlour', [1.0, 2.24, 0.24], [-4.58, 1.12, 3.58]),
      LODGE_PARLOUR_LOOK,
      [-4.55, 0, 2.78],
      1.55,
    )
    add(
      'pl.clock',
      lodge.props.clock,
      proxy('pl.clock', [0.42, 0.42, 0.22], [-0.2, 2.97, 3.6]),
      LODGE_CLOCK_LOOK,
      [-0.2, 0, 1.55],
      2.65,
    )
    add(
      'pl.case',
      lodge.props.case,
      proxy('pl.case', [0.64, 0.5, 0.42], [1.84, 0.26, 1.48]),
      LODGE_CASE_LOOK,
      [1.85, 0, 0.9],
      1.4,
    )
  }

  private registerOfficeInteractables(): void {
    const office = this.office
    if (office === null) {
      throw new Error('Sterling & Co. is not built')
    }
    const add = (
      id: string,
      object: THREE.Object3D,
      proxy: THREE.Object3D,
      description: string,
      stand: readonly [number, number, number],
      range: number,
    ): Interactable => {
      const entry: Interactable = {
        id,
        object,
        proxy,
        description,
        standPoint: new THREE.Vector3(stand[0], stand[1], stand[2]),
        range,
        storey: 0,
        active: true,
        dynamicStand: false,
      }
      this.registry.add(entry)
      return entry
    }
    const proxy = (
      id: string,
      size: readonly [number, number, number],
      position: readonly [number, number, number],
    ): THREE.Mesh => createHitProxy(id, size, position, 0, office.group)

    // The two people to talk to. Sterling is behind his desk, so his hit proxy
    // rides on his billboard root like Moretti's.
    add(
      'so.sterling',
      this.sterling.root,
      createHitProxy('so.sterling', [0.95, 2.05, 0.75], [0, 1.02, 0], 0, this.sterling.root),
      OFFICE_STERLING_LOOK,
      [1.35, 0, 1.25],
      2.3,
    )
    add(
      'so.moretti',
      this.moretti.root,
      createHitProxy('so.moretti', [0.95, 2.05, 0.95], [0, 1.02, 0], 0, this.moretti.root),
      OFFICE_MORETTI_LOOK,
      [3.55, 0, 0.1],
      1.9,
    )
    add(
      'so.ledger',
      office.props.ledger,
      proxy('so.ledger', [0.62, 0.24, 0.48], [0.66, 0.99, 2.18]),
      OFFICE_LEDGER_LOOK,
      [0.66, 0, 1.25],
      1.65,
    )
    add(
      'so.diary',
      office.props.diary,
      proxy('so.diary', [0.46, 0.2, 0.34], [2.02, 0.99, 2.22]),
      OFFICE_DIARY_LOOK,
      [2.02, 0, 1.25],
      1.65,
    )
    add(
      'so.files',
      office.props.files,
      proxy('so.files', [0.55, 1.1, 1.6], [-5.0, 0.7, 1.35]),
      OFFICE_FILES_LOOK,
      [-4.05, 0, 1.35],
      1.75,
    )
    add(
      'so.safe',
      office.props.safe,
      proxy('so.safe', [1.1, 1.42, 0.6], [3.83, 0.72, 3.36]),
      OFFICE_SAFE_LOOK,
      [3.55, 0, 2.15],
      1.85,
    )
    add(
      'so.books',
      office.props.books,
      proxy('so.books', [1.0, 2.4, 0.4], [-4.51, 1.35, 3.48]),
      OFFICE_BOOKS_LOOK,
      [-4.45, 0, 2.35],
      1.95,
    )
    add(
      'so.certificates',
      office.props.certificates,
      proxy('so.certificates', [1.2, 1.25, 0.22], [-1.15, 2.05, 3.58]),
      OFFICE_CERTIFICATES_LOOK,
      [-1.15, 0, 1.5],
      2.5,
    )
    add(
      'so.window',
      office.props.window,
      proxy('so.window', [1.95, 1.55, 0.26], [-2.95, 1.98, 3.6]),
      OFFICE_WINDOW_LOOK,
      [-2.9, 0, 2.35],
      1.9,
    )
    add(
      'so.coats',
      office.props.coats,
      proxy('so.coats', [0.8, 1.9, 0.6], [4.3, 1.0, -2.35]),
      OFFICE_COATS_LOOK,
      [3.55, 0, -2.0],
      1.65,
    )
    add(
      'so.clock',
      office.props.clock,
      proxy('so.clock', [0.4, 0.4, 0.22], [-0.18, 2.56, 3.6]),
      OFFICE_CLOCK_LOOK,
      [-0.15, 0, 1.35],
      2.7,
    )
  }

  private registerBankInteractables(): void {
    const bank = this.bank
    if (bank === null) {
      throw new Error('The National Bank is not built')
    }
    const add = (
      id: string,
      object: THREE.Object3D,
      proxy: THREE.Object3D,
      description: string,
      stand: readonly [number, number, number],
      range: number,
    ): Interactable => {
      const entry: Interactable = {
        id,
        object,
        proxy,
        description,
        standPoint: new THREE.Vector3(stand[0], stand[1], stand[2]),
        range,
        storey: 0,
        active: true,
        dynamicStand: false,
      }
      this.registry.add(entry)
      return entry
    }
    const proxy = (
      id: string,
      size: readonly [number, number, number],
      position: readonly [number, number, number],
    ): THREE.Mesh => createHitProxy(id, size, position, 0, bank.group)

    // The two people to talk to. Mr Barrow works behind the counter, so his
    // hit proxy rides on his billboard root like Moretti's.
    add(
      'bk.barrow',
      this.barrow.root,
      createHitProxy('bk.barrow', [0.95, 1.25, 0.62], [0, 1.45, 0], 0, this.barrow.root),
      BANK_BARROW_LOOK,
      [2.4, 0, 1.56],
      2.2,
    )
    add(
      'bk.moretti',
      this.moretti.root,
      createHitProxy('bk.moretti', [0.95, 2.05, 0.95], [0, 1.02, 0], 0, this.moretti.root),
      BANK_MORETTI_LOOK,
      [3.55, 0, 0.05],
      1.9,
    )
    add(
      'bk.counter',
      bank.props.counter,
      proxy('bk.counter', [1.26, 1.8, 0.56], [0.87, 1.12, 2.56]),
      BANK_COUNTER_LOOK,
      [0.9, 0, 1.55],
      1.85,
    )
    add(
      'bk.account',
      bank.props.account,
      proxy('bk.account', [0.64, 0.26, 0.46], [2.36, 1.12, 2.56]),
      BANK_ACCOUNT_LOOK,
      [2.36, 0, 1.56],
      1.75,
    )
    add(
      'bk.slips',
      bank.props.slips,
      proxy('bk.slips', [0.42, 0.26, 0.4], [2.94, 1.12, 2.56]),
      BANK_SLIPS_LOOK,
      [2.94, 0, 1.56],
      1.75,
    )
    add(
      'bk.calendar',
      bank.props.calendar,
      proxy('bk.calendar', [0.36, 0.34, 0.3], [1.86, 1.17, 2.66]),
      BANK_CALENDAR_LOOK,
      [1.86, 0, 1.56],
      1.85,
    )
    add(
      'bk.vault',
      bank.props.vault,
      proxy('bk.vault', [1.85, 1.8, 0.36], [-3.9, 1.4, 3.42]),
      BANK_VAULT_LOOK,
      [-3.55, 0, 2.25],
      2.2,
    )
    add(
      'bk.window',
      bank.props.window,
      proxy('bk.window', [1.85, 1.42, 0.28], [-1.35, 1.88, 3.6]),
      BANK_WINDOW_LOOK,
      [-1.35, 0, 2.35],
      1.95,
    )
    add(
      'bk.clock',
      bank.props.clock,
      proxy('bk.clock', [0.4, 0.4, 0.24], [-1.35, 2.84, 3.58]),
      BANK_CLOCK_LOOK,
      [-1.35, 0, 2.35],
      2.75,
    )
    add(
      'bk.poster',
      bank.props.poster,
      proxy('bk.poster', [0.24, 1.0, 0.8], [-5.15, 1.98, 2.32]),
      BANK_POSTER_LOOK,
      [-4.15, 0, 2.25],
      1.75,
    )
    add(
      'bk.ledge',
      bank.props.ledge,
      proxy('bk.ledge', [0.46, 0.58, 1.15], [-4.96, 1.03, 1.1]),
      BANK_LEDGE_LOOK,
      [-4.15, 0, 1.1],
      1.65,
    )
  }

  private setDescription(id: string, text: string): void {
    const entry = this.registry.get(id)
    if (entry !== undefined) {
      entry.description = text
    }
  }

  private setStage(stage: 0 | 1 | 2): void {
    this.stageValue = stage
    this.station.setTerminalStage(stage)
    const terminal = this.registry.get('ps.terminal')
    if (terminal !== undefined) {
      terminal.description =
        stage === 0 ? TERMINAL_LOOK_OPENING : stage === 1 ? TERMINAL_LOOK_PULLING : TERMINAL_LOOK_RECORD
    }
    if (this.lookId === 'ps.terminal') {
      emit('look:enter', { objectId: 'ps.terminal' })
    }
  }

  // --- Selection and walking ---

  private isBlocked(): boolean {
    return (
      this.recordOpen ||
      this.complaintOpen ||
      this.transitioning ||
      this.deps.runner.isActive ||
      !this.introDone
    )
  }

  private setRay(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect()
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.iso.camera)
  }

  private pickEntryAt(clientX: number, clientY: number): Interactable | undefined {
    this.setRay(clientX, clientY)
    const proxies = this.registry.activeProxies(0)
    if (proxies.length === 0) {
      return undefined
    }
    const hits = this.raycaster.intersectObjects(proxies, false)
    if (hits.length === 0) {
      return undefined
    }
    return this.registry.fromProxy(hits[0]!.object)
  }

  private pickFloorAt(clientX: number, clientY: number): THREE.Vector3 | null {
    this.setRay(clientX, clientY)
    const hit = this.raycaster.ray.intersectPlane(this.tmpPlane, this.tmpHit)
    if (hit === null) {
      return null
    }
    if (hit.x < -4.95 || hit.x > 4.95 || hit.z < -3.0 || hit.z > 3.25) {
      return null
    }
    const point = hit.clone()
    if (!this.solver.isClear(point, PLAYER.radius)) {
      return null
    }
    return point
  }

  private handleClick(clientX: number, clientY: number): void {
    if (this.isBlocked()) {
      return
    }
    const entry = this.pickEntryAt(clientX, clientY)
    if (entry !== undefined) {
      this.selectEntry(entry)
      return
    }
    const floorPoint = this.pickFloorAt(clientX, clientY)
    if (floorPoint === null) {
      return
    }
    this.player.stop()
    this.cancelSelection()
    const route = this.buildRoute(floorPoint.x, floorPoint.z)
    if (route.length === 0) {
      this.state = 'idle'
      this.syncAction()
      return
    }
    this.route = route.slice(1)
    this.player.moveTo(route[0]!.x, route[0]!.z)
    this.state = 'walking'
    this.syncAction()
  }

  private handleHover(clientX: number, clientY: number): void {
    if (this.isBlocked()) {
      this.canvas.style.cursor = 'default'
      return
    }
    this.canvas.style.cursor = this.pickEntryAt(clientX, clientY) !== undefined ? 'pointer' : 'default'
  }

  private clearLook(): void {
    if (this.lookId !== null) {
      emit('look:exit', { objectId: this.lookId })
      this.lookId = null
    }
  }

  private cancelSelection(): void {
    this.clearLook()
    this.selected = null
    this.route = []
    if (this.state === 'inRange') {
      this.state = 'idle'
    }
    this.syncAction()
  }

  private selectEntry(entry: Interactable): void {
    if (!entry.active) {
      return
    }
    this.player.stop()
    this.clearLook()
    this.selected = entry
    this.route = []
    const stand = entry.standPoint
    const gap = Math.hypot(this.player.position.x - stand.x, this.player.position.z - stand.z)
    if (gap < 0.12) {
      this.arriveAtSelected()
      return
    }
    const route = this.buildRoute(stand.x, stand.z)
    if (route.length === 0) {
      this.player.moveTo(stand.x, stand.z)
    } else {
      this.route = route.slice(1)
      this.player.moveTo(route[0]!.x, route[0]!.z)
    }
    this.state = 'walking'
    this.syncAction()
  }

  private updateWalk(): void {
    if (this.state !== 'walking' || this.player.isMoving) {
      return
    }
    const next = this.route.shift()
    if (next !== undefined) {
      this.player.moveTo(next.x, next.z)
      return
    }
    if (this.selected !== null) {
      this.arriveAtSelected()
    } else {
      this.state = 'idle'
      this.syncAction()
    }
  }

  // --- Routing ---

  /** Straight walk with body radius, staying on the squad-room floor. */
  private straightReachable(fromX: number, fromZ: number, toX: number, toZ: number): boolean {
    const dx = toX - fromX
    const dz = toZ - fromZ
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08))
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps
      const x = fromX + dx * t
      const z = fromZ + dz * t
      this.tmpRoutePoint.set(x, 0, z)
      if (this.solver.groundAt(x, z, 0) === undefined) {
        return false
      }
      if (!this.solver.isClear(this.tmpRoutePoint, PLAYER.radius)) {
        return false
      }
    }
    return true
  }

  /**
   * Shortest walkable polyline across the room, simplified to waypoints. A
   * straight line is used when clear; otherwise a small grid search routes
   * around the desk, chairs and cabinets like the lodge's hub route.
   */
  private buildRoute(targetX: number, targetZ: number): Array<{ x: number; z: number }> {
    const startX = this.player.position.x
    const startZ = this.player.position.z
    if (Math.hypot(targetX - startX, targetZ - startZ) < 0.05) {
      return []
    }
    if (this.straightReachable(startX, startZ, targetX, targetZ)) {
      return [{ x: targetX, z: targetZ }]
    }

    const step = 0.2
    const minX = -4.9
    const minZ = -3.0
    const cols = Math.round((4.9 - minX) / step) + 1
    const rows = Math.round((3.32 - minZ) / step) + 1
    const total = cols * rows
    const cells = new Uint8Array(total)
    const clearance = PLAYER.radius + 0.04
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = minX + c * step
        const z = minZ + r * step
        this.tmpRoutePoint.set(x, 0, z)
        if (this.solver.groundAt(x, z, 0) === undefined) continue
        if (this.solver.isClear(this.tmpRoutePoint, clearance)) {
          cells[r * cols + c] = 1
        }
      }
    }
    const nearestCell = (x: number, z: number): number => {
      let best = -1
      let bestDist = Infinity
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (cells[r * cols + c] === 0) continue
          const dx = minX + c * step - x
          const dz = minZ + r * step - z
          const dist = dx * dx + dz * dz
          if (dist < bestDist) {
            bestDist = dist
            best = r * cols + c
          }
        }
      }
      return best
    }
    const startCell = nearestCell(startX, startZ)
    const targetCell = nearestCell(targetX, targetZ)
    if (startCell === -1 || targetCell === -1) {
      return [{ x: targetX, z: targetZ }]
    }

    const parent = new Int32Array(total).fill(-1)
    const queue = new Int32Array(total)
    let head = 0
    let tail = 0
    queue[tail++] = startCell
    parent[startCell] = startCell
    while (head < tail && parent[targetCell] === -1) {
      const current = queue[head++]!
      const cr = Math.floor(current / cols)
      const cc = current % cols
      const neighbours: Array<[number, number]> = [
        [cr + 1, cc],
        [cr - 1, cc],
        [cr, cc + 1],
        [cr, cc - 1],
      ]
      for (const [nr, nc] of neighbours) {
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue
        const ni = nr * cols + nc
        if (cells[ni] === 0 || parent[ni] !== -1) continue
        parent[ni] = current
        queue[tail++] = ni
      }
    }
    if (parent[targetCell] === -1) {
      return [{ x: targetX, z: targetZ }]
    }

    const raw: Array<{ x: number; z: number }> = [{ x: targetX, z: targetZ }]
    let cursor = targetCell
    while (cursor !== startCell) {
      const r = Math.floor(cursor / cols)
      const c = cursor % cols
      raw.push({ x: minX + c * step, z: minZ + r * step })
      cursor = parent[cursor]!
    }
    raw.reverse()

    const points: Array<{ x: number; z: number }> = []
    let fromX = startX
    let fromZ = startZ
    while (raw.length > 0) {
      let chosen = 0
      for (let i = raw.length - 1; i >= 0; i -= 1) {
        if (this.straightReachable(fromX, fromZ, raw[i]!.x, raw[i]!.z)) {
          chosen = i
          break
        }
      }
      const next = raw[chosen]!
      raw.splice(0, chosen + 1)
      points.push(next)
      fromX = next.x
      fromZ = next.z
    }
    return points
  }

  private arriveAtSelected(): void {
    const entry = this.selected
    if (entry === null) {
      this.state = 'idle'
      this.syncAction()
      return
    }
    this.player.stop()
    const inRange =
      Math.abs(this.player.position.y - entry.standPoint.y) < 1.0 &&
      distanceToProxy(this.player.position, entry.proxy) <= entry.range
    if (!inRange) {
      this.cancelSelection()
      return
    }
    this.tmpBox.setFromObject(entry.proxy)
    this.tmpBox.getCenter(this.tmpCenter)
    const dx = this.tmpCenter.x - this.player.position.x
    const dz = this.tmpCenter.z - this.player.position.z
    if (Math.hypot(dx, dz) > 1e-3) {
      this.player.facing = Math.atan2(dx, dz)
      this.player.billboard.facing = this.player.facing
    }
    this.state = 'inRange'
    this.lookId = entry.id
    emit('look:enter', { objectId: entry.id })
    this.syncAction()
  }

  // --- Actions ---

  private currentActionLabel(): ActionLabel | null {
    if (this.recordOpen || this.complaintOpen || this.transitioning || this.deps.runner.isActive) {
      return null
    }
    const entry = this.selected
    if (entry === null || this.state !== 'inRange') {
      return null
    }
    if (
      entry.id === 'ps.moretti' ||
      entry.id === 'mb.moretti' ||
      entry.id === 'mb.barman' ||
      entry.id === 'pl.moretti' ||
      entry.id === 'pl.rosie' ||
      entry.id === 'pl.mark' ||
      entry.id === 'so.moretti' ||
      entry.id === 'so.sterling' ||
      entry.id === 'bk.moretti' ||
      entry.id === 'bk.barrow'
    ) {
      return 'Talk'
    }
    if (this.phase === 'opening' && entry.id === 'ps.terminal' && this.stageValue < 2) {
      return 'Search'
    }
    if (this.phase === 'morning' && entry.id === 'ps.complaint') {
      return 'Read'
    }
    return 'Look'
  }

  private syncAction(): void {
    const label = this.currentActionLabel()
    if (label !== this.lastActionLabel) {
      this.lastActionLabel = label
      this.deps.controls.setAction(label)
    }
  }

  runAction(): void {
    if (this.isBlocked()) {
      return
    }
    const entry = this.selected
    const label = this.currentActionLabel()
    if (entry === null || this.state !== 'inRange' || label === null) {
      return
    }
    if (entry.id === 'mb.barman' && label === 'Talk') {
      this.startPending(
        this.barmanTalked ? CHAPTER2_BAR_BARMAN_WRAP : CHAPTER2_BAR_BARMAN_TALK,
        this.barmanTalked ? 'barmanWrap' : 'barmanTalk',
      )
      return
    }
    if (entry.id === 'mb.moretti' && label === 'Talk') {
      this.startPending(
        this.barmanTalked ? CHAPTER2_BAR_MORETTI_WRAP : CHAPTER2_BAR_MORETTI_WAIT,
        this.barmanTalked ? 'barMorettiWrap' : 'barMorettiWait',
      )
      return
    }
    if (entry.id === 'pl.moretti' && label === 'Talk') {
      this.startPending(
        this.markTalked ? CHAPTER2_LODGE_MORETTI_WRAP : CHAPTER2_LODGE_MORETTI_WAIT,
        this.markTalked ? 'lodgeMorettiWrap' : 'lodgeMorettiWait',
      )
      return
    }
    if (entry.id === 'pl.rosie' && label === 'Talk') {
      this.startPending(
        this.rosieTalked ? CHAPTER2_LODGE_ROSIE_WRAP : CHAPTER2_LODGE_ROSIE_TALK,
        this.rosieTalked ? 'lodgeRosieWrap' : 'lodgeRosieTalk',
      )
      return
    }
    if (entry.id === 'pl.mark' && label === 'Talk') {
      this.startPending(
        this.markTalked ? CHAPTER2_LODGE_MARK_WRAP : CHAPTER2_LODGE_MARK_TALK,
        this.markTalked ? 'lodgeMarkWrap' : 'lodgeMarkTalk',
      )
      return
    }
    if (entry.id === 'so.moretti' && label === 'Talk') {
      this.startPending(
        this.sterlingTalked ? CHAPTER2_OFFICE_MORETTI_WRAP : CHAPTER2_OFFICE_MORETTI_WAIT,
        this.sterlingTalked ? 'officeMorettiWrap' : 'officeMorettiWait',
      )
      return
    }
    if (entry.id === 'so.sterling' && label === 'Talk') {
      this.startPending(
        this.sterlingTalked ? CHAPTER2_OFFICE_STERLING_WRAP : CHAPTER2_OFFICE_STERLING_TALK,
        this.sterlingTalked ? 'officeSterlingWrap' : 'officeSterlingTalk',
      )
      return
    }
    if (entry.id === 'bk.moretti' && label === 'Talk') {
      this.startPending(
        this.barrowTalked ? CHAPTER2_BANK_MORETTI_WRAP : CHAPTER2_BANK_MORETTI_WAIT,
        this.barrowTalked ? 'bankMorettiWrap' : 'bankMorettiWait',
      )
      return
    }
    if (entry.id === 'bk.barrow' && label === 'Talk') {
      this.startPending(
        this.barrowTalked ? CHAPTER2_BANK_BARROW_WRAP : CHAPTER2_BANK_BARROW_TALK,
        this.barrowTalked ? 'bankBarrowWrap' : 'bankBarrowTalk',
      )
      return
    }
    if (entry.id === 'ps.moretti' && label === 'Talk') {
      if (this.phase === 'morning') {
        if (!this.complaintRead) {
          this.startPending(CHAPTER2_MORETTI_MORNING_WAIT, 'morningWait')
        } else if (!this.leadDone) {
          this.startPending(CHAPTER2_MORETTI_LEAD, 'morningLead')
        } else {
          this.startPending(CHAPTER2_MORETTI_MORNING_WRAP, 'morningWrap')
        }
      } else {
        this.startPending(
          this.stageValue === 2 ? CHAPTER2_MORETTI_WRAP : CHAPTER2_MORETTI_WAIT,
          this.stageValue === 2 ? 'morettiWrap' : 'morettiWait',
        )
      }
      return
    }
    if (entry.id === 'ps.terminal' && label === 'Search') {
      if (this.stageValue === 0) {
        this.startPending(CHAPTER2_SEARCH_CRYSTAL, 'crystal')
      } else {
        this.startPending(CHAPTER2_SEARCH_RAKOV, 'rakov')
      }
      return
    }
    if (entry.id === 'ps.complaint' && label === 'Read') {
      this.openComplaint()
      return
    }
    if (label === 'Look') {
      emit('look:enter', { objectId: entry.id })
    }
  }

  private startPending(graph: DialogueGraph, kind: DialogueKind): void {
    this.pendingDialogue = kind
    this.deps.startDialogue(graph)
  }

  // --- Record overlay ---

  private readonly handleRecordClose = (): void => {
    this.closeRecord()
  }

  private openRecord(): void {
    if (this.recordOpen) {
      return
    }
    this.recordOpen = true
    this.recordEl.classList.add('is-open')
    this.recordEl.setAttribute('aria-hidden', 'false')
    this.recordEl.inert = false
    this.deps.controls.setWorldHidden(true)
    this.clearLook()
    this.syncAction()
    // Do not focus the Close button here: this runs on the same Space keydown
    // that closed the last dialogue line, and focus would let the keyup press
    // the button and dismiss the record straight away.
  }

  private closeRecord(): void {
    if (!this.recordOpen) {
      return
    }
    this.recordOpen = false
    this.recordEl.classList.remove('is-open')
    this.recordEl.setAttribute('aria-hidden', 'true')
    this.recordEl.inert = true
    this.deps.controls.setWorldHidden(false)
    if (this.selected !== null && this.state === 'inRange') {
      this.lookId = this.selected.id
      emit('look:enter', { objectId: this.selected.id })
    }
    this.syncAction()
    this.canvas.focus({ preventScroll: true })
  }

  // --- Complaint overlay ---

  private readonly handleComplaintClose = (): void => {
    this.closeComplaint()
  }

  private openComplaint(): void {
    if (this.complaintOpen || this.phase !== 'morning') {
      return
    }
    this.complaintOpen = true
    if (!this.complaintRead) {
      this.complaintRead = true
      const entry = this.registry.get('ps.complaint')
      if (entry !== undefined) {
        entry.description = COMPLAINT_LOOK_READ
      }
    }
    this.complaintEl.classList.add('is-open')
    this.complaintEl.setAttribute('aria-hidden', 'false')
    this.complaintEl.inert = false
    this.deps.controls.setWorldHidden(true)
    this.clearLook()
    this.syncAction()
    // Do not focus Close here: a Space keyup from the action button must not
    // press it and dismiss the statement straight away.
  }

  private closeComplaint(): void {
    if (!this.complaintOpen) {
      return
    }
    this.complaintOpen = false
    this.complaintEl.classList.remove('is-open')
    this.complaintEl.setAttribute('aria-hidden', 'true')
    this.complaintEl.inert = true
    this.deps.controls.setWorldHidden(false)
    if (this.selected !== null && this.state === 'inRange') {
      this.lookId = this.selected.id
      emit('look:enter', { objectId: this.selected.id })
    }
    this.syncAction()
    this.canvas.focus({ preventScroll: true })
  }

  // --- Next morning ---

  private playFadeThrough(apply: () => void): void {
    this.fadeTimeline?.kill()
    gsap.killTweensOf(this.fadeEl)
    this.fadeEl.classList.add('is-out')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const fade = reduced ? 0.12 : 0.45
    const hold = reduced ? 0.1 : 0.3
    const reveal = reduced ? 0.15 : 0.5
    const timeline = gsap.timeline()
    this.fadeTimeline = timeline
    timeline
      .fromTo(this.fadeEl, { autoAlpha: 0 }, { autoAlpha: 1, duration: fade, ease: 'power2.out' })
      .to(this.fadeEl, {
        autoAlpha: 1,
        duration: hold,
        ease: 'none',
        onComplete: apply,
      })
      .to(this.fadeEl, {
        autoAlpha: 0,
        duration: reveal,
        ease: 'power2.out',
        onComplete: () => {
          this.fadeEl.classList.remove('is-out')
          gsap.set(this.fadeEl, { autoAlpha: 0 })
          this.fadeTimeline = undefined
        },
      })
  }

  private beginMorningTransition(): void {
    if (this.phase !== 'opening' || this.transitioning) {
      return
    }
    this.transitioning = true
    this.player.stop()
    this.cancelSelection()
    this.deps.controls.setWorldHidden(true)
    this.syncAction()
    this.playFadeThrough(() => this.applyMorningScene())
  }

  private beginBarTransition(): void {
    if (this.phase !== 'morning' || this.transitioning) {
      return
    }
    this.transitioning = true
    this.player.stop()
    this.cancelSelection()
    this.deps.controls.setWorldHidden(true)
    this.syncAction()
    this.playFadeThrough(() => this.applyBarScene())
  }

  private beginLodgeTransition(): void {
    if (this.phase !== 'bar' || this.transitioning) {
      return
    }
    this.transitioning = true
    this.player.stop()
    this.cancelSelection()
    this.deps.controls.setWorldHidden(true)
    this.syncAction()
    this.playFadeThrough(() => this.applyLodgeScene())
  }

  private beginOfficeTransition(): void {
    if (this.phase !== 'lodge' || this.transitioning) {
      return
    }
    this.transitioning = true
    this.player.stop()
    this.cancelSelection()
    this.deps.controls.setWorldHidden(true)
    this.syncAction()
    this.playFadeThrough(() => this.applyOfficeScene())
  }

  private beginBankTransition(): void {
    if (this.phase !== 'office' || this.transitioning) {
      return
    }
    this.transitioning = true
    this.player.stop()
    this.cancelSelection()
    this.deps.controls.setWorldHidden(true)
    this.syncAction()
    this.playFadeThrough(() => this.applyBankScene())
  }

  /** Swap the squad room to the next morning and open on Moretti's file. */
  private applyMorningScene(): void {
    this.phase = 'morning'
    this.transitioning = false
    this.station.setMorning(true)
    this.station.setTerminalStage(3)
    this.locationEl.innerHTML = MORNING_CAPTION
    this.applyMorningLights()
    this.background.setHex(0x7b8d9c)
    this.renderer.toneMappingExposure = 1.02
    this.player.stop()
    this.player.spawn(this.station.spawn.x, this.station.spawn.y, this.station.spawn.z, this.station.spawnYaw)
    this.selected = null
    this.lookId = null
    this.route = []
    this.state = 'idle'
    this.setDescription('ps.terminal', TERMINAL_LOOK_MORNING)
    this.setDescription('ps.complaint', COMPLAINT_LOOK)
    this.setDescription('ps.printer', 'A dot matrix printer, warm from the overnight run.')
    this.setDescription('ps.window', 'A sash window. Grey morning over Fitzroy Street.')
    this.setDescription('ps.clock', 'A station clock. Ten past seven.')
    const complaint = this.registry.get('ps.complaint')
    if (complaint !== undefined) {
      complaint.active = true
    }
    this.startPending(CHAPTER2_MORNING_INTRO, 'morningIntro')
    this.syncAction()
  }

  private applyMorningLights(): void {
    this.keyLight.color.setHex(0xfff2dc)
    this.keyLight.intensity = 2.85
    this.fillLight.color.setHex(0xd6e6f2)
    this.fillLight.intensity = 1.0
    this.ambientLight.color.setHex(0xdadfe2)
    this.ambientLight.intensity = 0.98
    this.hemiLight.color.setHex(0xedf4f8)
    this.hemiLight.groundColor.setHex(0x736e5c)
    this.hemiLight.intensity = 0.98
  }

  /** Swap the squad room for Mahoney's Bar and open on the arrival talk. */
  private applyBarScene(): void {
    this.phase = 'bar'
    this.transitioning = false
    if (this.bar === null) {
      this.bar = buildMahoneysBar()
    }
    const bar = this.bar
    this.scene.remove(this.station.group)
    this.scene.add(bar.group)
    const morettiSolid = new THREE.Box3(
      new THREE.Vector3(BAR_MORETTI_POSITION.x - 0.28, 0, BAR_MORETTI_POSITION.z - 0.28),
      new THREE.Vector3(BAR_MORETTI_POSITION.x + 0.28, 1.82, BAR_MORETTI_POSITION.z + 0.28),
    )
    this.solver = new BoxCollisionSolver([...bar.solids, morettiSolid], bar.floors)
    this.player.setSolver(this.solver)
    this.locationEl.innerHTML = BAR_CAPTION
    this.applyBarLights()
    this.background.setHex(0x2b1d15)
    this.renderer.toneMappingExposure = 1.04
    // On portrait screens the bar needs a wider shot than the squad room so
    // the door, jukebox, booths and dartboard all stay in frame.
    if (window.innerWidth / window.innerHeight < 1) {
      this.iso.zoomBy(1 / 1.28)
    }
    this.player.stop()
    this.player.spawn(bar.spawn.x, bar.spawn.y, bar.spawn.z, bar.spawnYaw)
    this.moretti.facing = BAR_MORETTI_FACING
    this.moretti.setPosition(BAR_MORETTI_POSITION.x, BAR_MORETTI_POSITION.y, BAR_MORETTI_POSITION.z)
    this.barman.facing = BAR_BARMAN_FACING
    this.barman.setPosition(BAR_BARMAN_POSITION.x, BAR_BARMAN_POSITION.y, BAR_BARMAN_POSITION.z)
    this.barman.root.visible = true
    this.selected = null
    this.lookId = null
    this.route = []
    this.state = 'idle'
    this.registry.clear()
    this.registerBarInteractables()
    this.startPending(CHAPTER2_BAR_INTRO, 'barIntro')
    this.syncAction()
  }

  private applyBarLights(): void {
    this.keyLight.color.setHex(0xffe8c4)
    this.keyLight.intensity = 2.9
    this.keyLight.position.set(-4.5, 7.6, -4.0)
    this.fillLight.color.setHex(0xffc890)
    this.fillLight.intensity = 0.85
    this.fillLight.position.set(4.5, 3.2, -4.5)
    this.ambientLight.color.setHex(0xd8b088)
    this.ambientLight.intensity = 0.78
    this.hemiLight.color.setHex(0xffe6c0)
    this.hemiLight.groundColor.setHex(0x3d2a1c)
    this.hemiLight.intensity = 0.72
  }

  /** Swap Mahoney's Bar for the Paradise Lodge and open on the arrival talk. */
  private applyLodgeScene(): void {
    this.phase = 'lodge'
    this.transitioning = false
    if (this.lodge === null) {
      this.lodge = buildParadiseLodge()
    }
    const lodge = this.lodge
    if (this.bar !== null) {
      this.scene.remove(this.bar.group)
    }
    this.scene.add(lodge.group)
    this.barman.root.visible = false
    const morettiSolid = new THREE.Box3(
      new THREE.Vector3(LODGE_MORETTI_POSITION.x - 0.28, 0, LODGE_MORETTI_POSITION.z - 0.28),
      new THREE.Vector3(LODGE_MORETTI_POSITION.x + 0.28, 1.82, LODGE_MORETTI_POSITION.z + 0.28),
    )
    const markSolid = new THREE.Box3(
      new THREE.Vector3(LODGE_MARK_POSITION.x - 0.3, 0, LODGE_MARK_POSITION.z - 0.3),
      new THREE.Vector3(LODGE_MARK_POSITION.x + 0.3, 1.9, LODGE_MARK_POSITION.z + 0.3),
    )
    this.solver = new BoxCollisionSolver([...lodge.solids, morettiSolid, markSolid], lodge.floors)
    this.player.setSolver(this.solver)
    this.locationEl.innerHTML = LODGE_CAPTION
    this.applyLodgeLights()
    this.background.setHex(0x2c231c)
    this.renderer.toneMappingExposure = 1.03
    this.player.stop()
    this.player.spawn(lodge.spawn.x, lodge.spawn.y, lodge.spawn.z, lodge.spawnYaw)
    this.moretti.facing = LODGE_MORETTI_FACING
    this.moretti.setPosition(LODGE_MORETTI_POSITION.x, LODGE_MORETTI_POSITION.y, LODGE_MORETTI_POSITION.z)
    this.rosie.facing = LODGE_ROSIE_FACING
    this.rosie.setPosition(LODGE_ROSIE_POSITION.x, LODGE_ROSIE_POSITION.y, LODGE_ROSIE_POSITION.z)
    this.rosie.root.visible = true
    this.mark.facing = LODGE_MARK_FACING
    this.mark.setPosition(LODGE_MARK_POSITION.x, LODGE_MARK_POSITION.y, LODGE_MARK_POSITION.z)
    this.mark.root.visible = true
    this.selected = null
    this.lookId = null
    this.route = []
    this.state = 'idle'
    this.registry.clear()
    this.registerLodgeInteractables()
    this.startPending(CHAPTER2_LODGE_INTRO, 'lodgeIntro')
    this.syncAction()
  }

  private applyLodgeLights(): void {
    this.keyLight.color.setHex(0xfff0d8)
    this.keyLight.intensity = 2.75
    this.keyLight.position.set(-4.2, 7.4, -3.6)
    this.fillLight.color.setHex(0xffd9ac)
    this.fillLight.intensity = 0.85
    this.fillLight.position.set(4.2, 3.4, -4.2)
    this.ambientLight.color.setHex(0xdcc6a2)
    this.ambientLight.intensity = 0.86
    this.hemiLight.color.setHex(0xfff0d6)
    this.hemiLight.groundColor.setHex(0x3d2c1c)
    this.hemiLight.intensity = 0.78
  }

  /** The barman has named Mark and the Paradise Lodge. Update the props. */
  private finishBarmanTalk(): void {
    if (this.barmanTalked) {
      return
    }
    this.barmanTalked = true
    this.setDescription('mb.barman', BARMAN_LOOK_TALKED)
    this.setDescription('mb.booth', BAR_BOOTH_LOOK_TALKED)
    this.setDescription('mb.till', BAR_TILL_LOOK_TALKED)
    if (this.lookId !== null) {
      emit('look:enter', { objectId: this.lookId })
    }
  }

  /** Rosie has talked: the rent book and register now give up Sterling. */
  private finishRosieTalk(): void {
    if (this.rosieTalked) {
      return
    }
    this.rosieTalked = true
    this.refreshLodgeClues()
  }

  /** Mark has talked: he is M, and the suitcase and stairs read differently. */
  private finishMarkTalk(): void {
    if (this.markTalked) {
      return
    }
    this.markTalked = true
    this.refreshLodgeClues()
  }

  private refreshLodgeClues(): void {
    const sterlingKnown = this.rosieTalked || this.markTalked
    this.setDescription('pl.rosie', this.rosieTalked ? LODGE_ROSIE_LOOK_TALKED : LODGE_ROSIE_LOOK)
    this.setDescription('pl.mark', this.markTalked ? LODGE_MARK_LOOK_TALKED : LODGE_MARK_LOOK)
    this.setDescription('pl.register', this.rosieTalked ? LODGE_REGISTER_LOOK_TALKED : LODGE_REGISTER_LOOK)
    this.setDescription('pl.ledger', sterlingKnown ? LODGE_LEDGER_LOOK_TALKED : LODGE_LEDGER_LOOK)
    this.setDescription('pl.case', this.markTalked ? LODGE_CASE_LOOK_TALKED : LODGE_CASE_LOOK)
    this.setDescription('pl.stairs', this.markTalked ? LODGE_STAIRS_LOOK_TALKED : LODGE_STAIRS_LOOK)
    if (this.lookId !== null) {
      emit('look:enter', { objectId: this.lookId })
    }
  }

  /** Swap the Paradise Lodge for Sterling & Co. and open on the arrival talk. */
  private applyOfficeScene(): void {
    this.phase = 'office'
    this.transitioning = false
    if (this.office === null) {
      this.office = buildSterlingOffice()
    }
    const office = this.office
    if (this.lodge !== null) {
      this.scene.remove(this.lodge.group)
    }
    this.scene.add(office.group)
    if (this.bar !== null) {
      this.scene.remove(this.bar.group)
    }
    this.rosie.root.visible = false
    this.mark.root.visible = false
    const morettiSolid = new THREE.Box3(
      new THREE.Vector3(OFFICE_MORETTI_POSITION.x - 0.28, 0, OFFICE_MORETTI_POSITION.z - 0.28),
      new THREE.Vector3(OFFICE_MORETTI_POSITION.x + 0.28, 1.82, OFFICE_MORETTI_POSITION.z + 0.28),
    )
    this.solver = new BoxCollisionSolver([...office.solids, morettiSolid], office.floors)
    this.player.setSolver(this.solver)
    this.locationEl.innerHTML = OFFICE_CAPTION
    this.applyOfficeLights()
    this.background.setHex(0x241d16)
    this.renderer.toneMappingExposure = 1.04
    this.player.stop()
    this.player.spawn(office.spawn.x, office.spawn.y, office.spawn.z, office.spawnYaw)
    this.moretti.facing = OFFICE_MORETTI_FACING
    this.moretti.setPosition(OFFICE_MORETTI_POSITION.x, OFFICE_MORETTI_POSITION.y, OFFICE_MORETTI_POSITION.z)
    this.sterling.facing = OFFICE_STERLING_FACING
    this.sterling.setPosition(OFFICE_STERLING_POSITION.x, OFFICE_STERLING_POSITION.y, OFFICE_STERLING_POSITION.z)
    this.sterling.root.visible = true
    this.selected = null
    this.lookId = null
    this.route = []
    this.state = 'idle'
    this.registry.clear()
    this.registerOfficeInteractables()
    this.startPending(CHAPTER2_OFFICE_INTRO, 'officeIntro')
    this.syncAction()
  }

  private applyOfficeLights(): void {
    this.keyLight.color.setHex(0xffe2b2)
    this.keyLight.intensity = 2.55
    this.keyLight.position.set(-4.6, 7.2, -3.8)
    this.fillLight.color.setHex(0xffc890)
    this.fillLight.intensity = 0.7
    this.fillLight.position.set(4.4, 3.2, -4.2)
    this.ambientLight.color.setHex(0xd8c4a2)
    this.ambientLight.intensity = 0.78
    this.hemiLight.color.setHex(0xfff0d2)
    this.hemiLight.groundColor.setHex(0x38291c)
    this.hemiLight.intensity = 0.74
  }

  /** Sterling has talked: the ledger, diary, file and safe give him up. */
  private finishSterlingTalk(): void {
    if (this.sterlingTalked) {
      return
    }
    this.sterlingTalked = true
    this.refreshOfficeClues()
  }

  private refreshOfficeClues(): void {
    this.setDescription('so.sterling', this.sterlingTalked ? OFFICE_STERLING_LOOK_TALKED : OFFICE_STERLING_LOOK)
    this.setDescription('so.ledger', this.sterlingTalked ? OFFICE_LEDGER_LOOK_TALKED : OFFICE_LEDGER_LOOK)
    this.setDescription('so.diary', this.sterlingTalked ? OFFICE_DIARY_LOOK_TALKED : OFFICE_DIARY_LOOK)
    this.setDescription('so.files', this.sterlingTalked ? OFFICE_FILES_LOOK_TALKED : OFFICE_FILES_LOOK)
    this.setDescription('so.safe', this.sterlingTalked ? OFFICE_SAFE_LOOK_TALKED : OFFICE_SAFE_LOOK)
    if (this.lookId !== null) {
      emit('look:enter', { objectId: this.lookId })
    }
  }

  /** Swap Sterling & Co. for the National Bank and open on the arrival talk. */
  private applyBankScene(): void {
    this.phase = 'bank'
    this.transitioning = false
    if (this.bank === null) {
      this.bank = buildFitzroyBank()
    }
    const bank = this.bank
    if (this.office !== null) {
      this.scene.remove(this.office.group)
    }
    this.scene.add(bank.group)
    this.sterling.root.visible = false
    this.rosie.root.visible = false
    this.mark.root.visible = false
    this.barman.root.visible = false
    const morettiSolid = new THREE.Box3(
      new THREE.Vector3(BANK_MORETTI_POSITION.x - 0.28, 0, BANK_MORETTI_POSITION.z - 0.28),
      new THREE.Vector3(BANK_MORETTI_POSITION.x + 0.28, 1.82, BANK_MORETTI_POSITION.z + 0.28),
    )
    this.solver = new BoxCollisionSolver([...bank.solids, morettiSolid], bank.floors)
    this.player.setSolver(this.solver)
    this.locationEl.innerHTML = BANK_CAPTION
    this.applyBankLights()
    this.background.setHex(0x1e2622)
    this.renderer.toneMappingExposure = 1.03
    this.player.stop()
    this.player.spawn(bank.spawn.x, bank.spawn.y, bank.spawn.z, bank.spawnYaw)
    this.moretti.facing = BANK_MORETTI_FACING
    this.moretti.setPosition(BANK_MORETTI_POSITION.x, BANK_MORETTI_POSITION.y, BANK_MORETTI_POSITION.z)
    this.barrow.facing = BANK_BARROW_FACING
    this.barrow.setPosition(BANK_BARROW_POSITION.x, BANK_BARROW_POSITION.y, BANK_BARROW_POSITION.z)
    this.barrow.root.visible = true
    this.selected = null
    this.lookId = null
    this.route = []
    this.state = 'idle'
    this.registry.clear()
    this.registerBankInteractables()
    this.startPending(CHAPTER2_BANK_INTRO, 'bankIntro')
    this.syncAction()
  }

  private applyBankLights(): void {
    this.keyLight.color.setHex(0xfff0d8)
    this.keyLight.intensity = 2.8
    this.keyLight.position.set(-4.4, 7.4, -3.8)
    this.fillLight.color.setHex(0xd6e6f2)
    this.fillLight.intensity = 0.95
    this.fillLight.position.set(4.4, 3.4, -4.2)
    this.ambientLight.color.setHex(0xdcded4)
    this.ambientLight.intensity = 0.92
    this.hemiLight.color.setHex(0xf0f4ea)
    this.hemiLight.groundColor.setHex(0x4c4a3e)
    this.hemiLight.intensity = 0.9
  }

  /** Mr Barrow has talked: the account and the slips give Sterling up. */
  private finishBarrowTalk(): void {
    if (this.barrowTalked) {
      return
    }
    this.barrowTalked = true
    this.refreshBankClues()
  }

  private refreshBankClues(): void {
    this.setDescription('bk.barrow', this.barrowTalked ? BANK_BARROW_LOOK_TALKED : BANK_BARROW_LOOK)
    this.setDescription('bk.account', this.barrowTalked ? BANK_ACCOUNT_LOOK_TALKED : BANK_ACCOUNT_LOOK)
    this.setDescription('bk.slips', this.barrowTalked ? BANK_SLIPS_LOOK_TALKED : BANK_SLIPS_LOOK)
    if (this.lookId !== null) {
      emit('look:enter', { objectId: this.lookId })
    }
  }

  private readonly handleResize = (): void => {
    const aspect = window.innerWidth / window.innerHeight
    this.iso.resize(aspect)
    this.renderer.setSize(window.innerWidth, window.innerHeight)
  }

  // Test hook: close the record overlay without a click.
  closeRecordForTest(): void {
    this.closeRecord()
  }
}
