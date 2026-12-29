import { gsap } from 'gsap'
import * as THREE from 'three'
import { Loop } from '../core/loop.ts'
import { type CameraFocus, IsoCamera, LODGE_OVERVIEW } from '../systems/iso-camera.ts'
import { Cutaway, LODGE_INSIDE } from '../systems/cutaway.ts'
import { BAR_INSIDE } from '../world/chapter2/bar.ts'
import { DetailCulling } from '../systems/detailCulling.ts'
import { buildLodge, type Lodge } from '../world/lodge.ts'
import { buildRoom1A } from '../world/room1a.ts'
import { buildVerandah, STAIR_FOOT } from '../world/verandah.ts'
import { buildYard } from '../world/yard.ts'
import { createHitProxy } from '../world/hitProxy.ts'
import { BoxCollisionSolver } from '../world/collision.ts'
import type { WalkableRegion } from '../world/collision.ts'
import { gridRoute, type Step } from './gridRoute.ts'
import type { Place } from './place.ts'
import { Player } from '../player/player.ts'
import { Chapter2, loadChapter2Cast } from '../chapter2/Chapter2.ts'
import type { Chapter2Save } from '../chapter2/story.ts'
import type { StoryHost } from '../chapter2/Chapter2.ts'
import { Chapter3, loadChapter3Cast } from '../chapter3/Chapter3.ts'
import type { Chapter3Save } from '../chapter3/story.ts'
import { Chapter4, loadChapter4Cast } from '../chapter4/Chapter4.ts'
import type { Chapter4Save } from '../chapter4/story.ts'
import { CARRIED, CHAPTER3_EVIDENCE } from '../case/casework.ts'
import { type EvidenceDef, SCENE1_EVIDENCE } from '../case/evidence.ts'
import { EXTERIOR } from '../materials/palette.ts'
import { PLAYER } from '../core/config.ts'
import { emit, on } from '../core/events.ts'
import { MoveInput } from '../core/MoveInput.ts'
import { Daylight, MOODS } from '../world/daylight.ts'
import { Character } from '../characters/character.ts'
import { SceneManager } from '../core/scene.ts'
import { CaseFile } from '../case/casefile.ts'
import { GateTracker } from '../case/gates.ts'
import { getEvidence } from '../case/evidence.ts'
import { Notebook } from '../case/notebook.ts'
import { DialogueRunner } from '../dialogue/runner.ts'
import { DialoguePanel } from '../dialogue/panel.ts'
import type { DialogueGraph } from '../dialogue/graph.ts'
import { ROSIE_RECEPTION } from '../dialogue/graphs/rosie-reception.ts'
import { ROSIE_PARLOUR } from '../dialogue/graphs/rosie-parlour.ts'
import { MORETTI_BAG } from '../dialogue/graphs/moretti-bag.ts'
import {
  MORETTI_STANDBY,
  MORETTI_THEORISE,
  MORETTI_WRAP,
  THEORISE_LAST_NODE,
} from '../dialogue/graphs/moretti-exit.ts'
import { Audio } from '../audio/audio.ts'
import { Hud } from '../ui/hud.ts'
import { TitleCard } from '../ui/title-card.ts'
import { Cards } from '../ui/cards.ts'
import { OPENING } from '../ui/credits.ts'
import { type ChapterChoice, ChapterPicker } from '../ui/chapter-picker.ts'
import { ActionControls, type ActionLabel } from '../ui/controls.ts'
import { SoundControls } from '../ui/sound-controls.ts'
import { PointerControl } from './pointer.ts'
import {
  InteractableRegistry,
  distanceToProxy, nameOf,
  type Interactable,
} from './interactables.ts'
import { RosieNpc, ROSIE_STATIONS } from '../npc/rosie-npc.ts'
import { MorettiNpc } from '../npc/moretti-npc.ts'
import {
  FIRST_FLOOR,
  ROOM_1A_X0,
  ROOM_1A_X1,
  ROOM_1A_Z0,
  ROOM_1A_Z1,
  VERANDAH_DECK,
} from '../world/layout.ts'
import type { Yard } from '../world/yard.ts'
import type { Room1A } from '../world/room1a.ts'
import type { Verandah } from '../world/verandah.ts'
import { createSeededRandom } from '../utils/random.ts'

/**
 * Paradise Lodge — Scene 1.
 *
 * One world group holds the lodge, Room 1A, the verandah and the yard. The
 * collision solver uses their merged solids and floors. Picking uses only
 * invisible hit proxies from the interactable registry.
 *
 * All of that is one Place, Grey Street. Chapter 2 swaps in others.
 */

type InteractionState = 'idle' | 'walking' | 'inRange' | 'acting' | 'blocked'

interface RoutePoint {
  readonly x: number
  readonly z: number
}

type RouteLayer = 'street' | 'ground' | 'upper' | 'yard'

interface RouteNode extends RoutePoint {
  readonly y: number
  readonly layer: RouteLayer
}

/*
 * Small fixed hub graph for object walks. The nodes are doorways, landings,
 * stair feet and a few clear floor points where furniture needs a waypoint.
 * Walking still uses the collision solver; this only chooses the next floor
 * point. No grid, no navmesh.
 */
const ROUTE_NODES: Readonly<Record<string, RouteNode>> = {
  streetOut: { x: 0, z: -2.0, y: -0.72, layer: 'street' },
  streetKerb: { x: 0, z: -3.5, y: -0.72, layer: 'street' },
  streetCar: { x: -3.8, z: -3.45, y: -0.72, layer: 'street' },
  frontIn: { x: 0, z: 0.8, y: 0, layer: 'ground' },
  parlourHall: { x: -1.15, z: 2.48, y: 0, layer: 'ground' },
  parlourDoor: { x: -2.18, z: 2.48, y: 0, layer: 'ground' },
  parlourNorth: { x: -2.15, z: 3.38, y: 0, layer: 'ground' },
  parlourGap: { x: -3.5, z: 3.38, y: 0, layer: 'ground' },
  parlourMid: { x: -3.5, z: 4.6, y: 0, layer: 'ground' },
  parlourBack: { x: -5.75, z: 4.6, y: 0, layer: 'ground' },
  parlourWest: { x: -5.75, z: 3.4, y: 0, layer: 'ground' },
  receptionHall: { x: 1.15, z: 2.48, y: 0, layer: 'ground' },
  receptionDoor: { x: 2.35, z: 2.48, y: 0, layer: 'ground' },
  stairFoot: { x: -1.0, z: 4.85, y: 0, layer: 'ground' },
  stairTop: { x: -1.0, z: 10.05, y: FIRST_FLOOR, layer: 'upper' },
  landing: { x: 0.4, z: 10.1, y: FIRST_FLOOR, layer: 'upper' },
  room4Hall: { x: 0.95, z: 8.55, y: FIRST_FLOOR, layer: 'upper' },
  room4Door: { x: 3.0, z: 8.75, y: FIRST_FLOOR, layer: 'upper' },
  hall1ADoor: { x: 1.2, z: 3.97, y: FIRST_FLOOR, layer: 'upper' },
  room1ADoor: { x: 2.4, z: 3.97, y: FIRST_FLOOR, layer: 'upper' },
  roomNorth: { x: 4.5, z: 3.5, y: FIRST_FLOOR, layer: 'upper' },
  roomSouth: { x: 4.5, z: 1.4, y: FIRST_FLOOR, layer: 'upper' },
  roomEast: { x: 5.75, z: 1.05, y: FIRST_FLOOR, layer: 'upper' },
  verandahDoor: { x: 6.85, z: 1.05, y: FIRST_FLOOR, layer: 'upper' },
  deckTop: { x: 7.325, z: 6.55, y: FIRST_FLOOR, layer: 'upper' },
  stairsBottom: { x: STAIR_FOOT.x + 0.58, z: STAIR_FOOT.z, y: -0.15, layer: 'yard' },
  kitchenDoor: { x: 1.0, z: 6.95, y: 0, layer: 'ground' },
  kitchenDoorIn: { x: 2.4, z: 6.95, y: 0, layer: 'ground' },
  kitchenFront: { x: 4.7, z: 6.95, y: 0, layer: 'ground' },
  kitchenBack: { x: 4.9, z: 9.6, y: 0, layer: 'ground' },
  backThreshold: { x: 5.05, z: 10.55, y: 0, layer: 'ground' },
  backDoorOut: { x: 5.05, z: 11.6, y: -0.15, layer: 'yard' },
  yardBack: { x: 5.05, z: 11.9, y: -0.15, layer: 'yard' },
  yardMid: { x: 3.2, z: 15.0, y: -0.15, layer: 'yard' },
  yardGate: { x: 1.45, z: 19.0, y: -0.15, layer: 'yard' },
  yardShedSouth: { x: 11.7, z: 11.9, y: -0.15, layer: 'yard' },
  yardShedEast: { x: 11.85, z: 8.05, y: -0.15, layer: 'yard' },
}

const ROUTE_EDGES: ReadonlyArray<readonly [string, string]> = [
  ['streetOut', 'streetKerb'],
  ['streetKerb', 'streetCar'],
  ['streetOut', 'frontIn'],
  ['frontIn', 'parlourHall'],
  ['frontIn', 'receptionHall'],
  ['frontIn', 'stairFoot'],
  ['frontIn', 'kitchenDoor'],
  ['kitchenDoor', 'kitchenDoorIn'],
  ['kitchenDoorIn', 'kitchenFront'],
  ['kitchenFront', 'kitchenBack'],
  ['kitchenBack', 'backThreshold'],
  ['backThreshold', 'backDoorOut'],
  ['backDoorOut', 'yardBack'],
  ['yardBack', 'yardMid'],
  ['yardMid', 'yardGate'],
  ['yardBack', 'yardShedSouth'],
  ['yardShedSouth', 'yardShedEast'],
  ['yardShedEast', 'stairsBottom'],
  ['parlourHall', 'parlourDoor'],
  ['parlourHall', 'receptionHall'],
  ['parlourDoor', 'parlourNorth'],
  ['parlourNorth', 'parlourGap'],
  ['parlourGap', 'parlourMid'],
  ['parlourMid', 'parlourBack'],
  ['parlourBack', 'parlourWest'],
  ['receptionHall', 'receptionDoor'],
  ['stairFoot', 'stairTop'],
  ['landing', 'room4Hall'],
  ['room4Hall', 'hall1ADoor'],
  ['room4Hall', 'room4Door'],
  ['stairTop', 'landing'],
  ['landing', 'hall1ADoor'],
  ['hall1ADoor', 'room1ADoor'],
  ['room1ADoor', 'roomNorth'],
  ['roomNorth', 'roomSouth'],
  ['roomSouth', 'roomEast'],
  ['roomEast', 'verandahDoor'],
  ['verandahDoor', 'deckTop'],
  ['deckTop', 'stairsBottom'],
]

interface RegisterOptions {
  readonly object: THREE.Object3D
  readonly proxy: THREE.Mesh
  readonly description: string
  readonly examine?: string
  readonly evidenceId?: string
  readonly taggable?: boolean
  readonly dialogueId?: string
  readonly stand: THREE.Vector3
  readonly range: number
  readonly storey: 0 | 1
  readonly npc?: Interactable['npc']
  readonly dynamicStand?: boolean
  readonly isSelectable?: () => boolean
}

/** Any quiet room, as far as the sound is concerned. */
const INDOORS = new THREE.Vector3(0, 0, 2)
/** Out on the pier: as far from the traffic as the lodge's back yard. */
const OUT_THE_BACK = new THREE.Vector3(0, 0, 13)

export class Game {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly iso: IsoCamera
  private readonly player: Player
  private readonly lodge: Lodge
  private readonly verandahRoof: THREE.Object3D
  /** Grey Street as Chapter 1 has it. */
  private readonly street: Place
  /** Where Miller is. */
  private place: Place
  private readonly caseFile = new CaseFile()
  private readonly gateTracker: GateTracker
  private readonly sceneManager: SceneManager
  private readonly audio = new Audio()
  /** The words before the title card, while they are up. */
  private opening: Cards | null = null
  private titleCard: TitleCard | null = null
  private readonly picker: ChapterPicker
  private readonly runner = new DialogueRunner()
  private readonly notebook: Notebook
  private readonly panel: DialoguePanel
  private readonly hud: Hud
  private readonly soundControls: SoundControls
  private readonly controls: ActionControls
  private readonly hudRoot: HTMLDivElement
  private readonly rosie: RosieNpc
  private readonly moretti: MorettiNpc
  private readonly loop: Loop
  private readonly pointer: PointerControl
  private readonly move: MoveInput
  private readonly daylight: Daylight
  private readonly room1a: Room1A
  private readonly raycaster = new THREE.Raycaster()
  private readonly unsubscribes: Array<() => void> = []
  private readonly tmpVec = new THREE.Vector3()
  private readonly tmpVec2 = new THREE.Vector3()
  private readonly tmpPlane = new THREE.Plane()
  private readonly tmpBox = new THREE.Box3()

  private selected: Interactable | null = null
  /** What the camera is held on after Miller examines something. */
  private closeUp: Interactable | null = null
  private readonly overviewTarget = new THREE.Vector3()
  private readonly moveDir = new THREE.Vector2()
  private lookId: string | null = null
  private interactionState: InteractionState = 'idle'
  private routeQueue: RoutePoint[] = []
  private examineEntry: Interactable | null = null
  private examineTimer = 0
  private tagInProgressId: string | null = null
  private readonly bagged = new Set<string>()
  /** Non-evidence props Miller has examined. Files nothing; just seen. */
  private readonly examinedProps = new Set<string>()
  private pendingBagDialogue: DialogueGraph | null = null
  private activeDialogueGraph: DialogueGraph | null = null
  /** True once the theory has played to its last line. Unlocks the car exit. */
  private theoryDone = false
  private sceneEnded = false
  /** The Chapter 2 story, once it has begun. */
  private chapter2: Chapter2 | null = null
  private chapter3: Chapter3 | null = null
  private chapter4: Chapter4 | null = null
  /** Times this walk has had to find another way. */
  private retries = 0
  /** What Chapter 1 had in the case file, for when Chapter 3 is over. */
  private filedBefore: string[] = []
  /** What to come back to after talking, in Chapter 2. */
  private talkingTo: Interactable | null = null
  private storyStarting = false
  private rosieMoved = false
  private frameCount = 0
  /** Seconds spent walking freely. The controls hint goes away after a few. */
  private walkedFor = 0
  private disposed = false
  private audioGestureSeen = false
  private lastFootX = 0
  private lastFootZ = 0
  private footstepDistance = 0
  private elapsedTime = 0
  private pausedForScreenshot = false
  private ambientMotionFrozen = false
  private rng: () => number = createSeededRandom(1)

  private get registry(): InteractableRegistry {
    return this.place.registry
  }

  private get solver(): BoxCollisionSolver {
    return this.place.solver
  }

  private get floors(): WalkableRegion[] {
    return this.place.floors
  }

  private get cutaway(): Cutaway {
    return this.place.cutaway
  }

  private readonly handleAudioGesture = (): void => {
    this.unlockAudio()
  }

  private readonly handleResize = (): void => {
    this.iso.resize(window.innerWidth / window.innerHeight)
    this.renderer.setSize(window.innerWidth, window.innerHeight)
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return
    }
    // DialoguePanel handles its own keys first and prevents their default. Do
    // not let the same keydown close a record or fire an action on the frame a
    // conversation ends.
    if (event.defaultPrevented) {
      return
    }
    if (this.sceneEnded) {
      return
    }
    // DialoguePanel owns keys while a conversation is open.
    if (this.runner.isActive) {
      return
    }
    if (this.story?.handleKeyDown(event) === true) {
      return
    }
    if (this.notebook.isOpen) {
      if (event.code === 'Escape' || event.code === 'KeyN') {
        event.preventDefault()
        this.closeNotebook()
        return
      }
      if (event.code === 'ArrowUp') {
        event.preventDefault()
        this.notebook.moveSelection(-1)
        return
      }
      if (event.code === 'ArrowDown') {
        event.preventDefault()
        this.notebook.moveSelection(1)
        return
      }
      if (event.code === 'Enter' || event.code === 'NumpadEnter') {
        event.preventDefault()
        const target = event.target
        const onItem = target instanceof HTMLElement && target.closest('.notebook-item') !== null
        if (!onItem) {
          this.notebook.activateSelection()
        }
      }
      return
    }
    if (event.code === 'KeyN') {
      event.preventDefault()
      this.openNotebook()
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
      this.interactionState = 'idle'
      this.updateAction()
    }
  }

  constructor(player: Player, rosie: Character, moretti: Character) {
    // The page ships with the canvas in place, behind the loading screen.
    const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas') ?? undefined
    this.renderer = new THREE.WebGLRenderer({ antialias: true, canvas })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.domElement.id = 'game-canvas'
    this.renderer.domElement.tabIndex = -1
    if (canvas === undefined) document.body.appendChild(this.renderer.domElement)

    this.daylight = new Daylight(this.renderer, this.scene)
    this.daylight.setMood(MOODS.street, EXTERIOR.sky)

    const aspect = window.innerWidth / window.innerHeight
    // Stand a little further back on narrow portrait screens.
    const distance = 4.4 * Math.min(1.35, Math.max(1, 0.72 / aspect))
    this.iso = new IsoCamera(aspect, { distance })

    // === World ===

    const lodge = buildLodge()
    const room1a = buildRoom1A()
    const verandah = buildVerandah()
    const yard = buildYard()
    this.lodge = lodge
    this.room1a = room1a
    this.verandahRoof = verandah.props.roof
    // In the overview the verandah roof would cover Room 1A and the deck from the dollhouse
    // camera, and the upper-floor verandah covers the ground floor from the
    // street side. Cutaway handles the rest of the first floor.
    this.verandahRoof.visible = false

    const worldGroup = new THREE.Group()
    worldGroup.name = 'world'
    worldGroup.add(lodge.group, room1a.group, verandah.group, yard.group)
    const streetRoot = new THREE.Group()
    streetRoot.name = 'place.street'
    streetRoot.add(worldGroup)
    this.scene.add(streetRoot)

    const solids = [...lodge.solids, ...room1a.solids, ...verandah.solids, ...yard.solids]
    const floors = [...lodge.floors, ...room1a.floors, ...verandah.floors, ...yard.floors]
    const solver = new BoxCollisionSolver(solids, floors)

    // NPCs live beside the cutaway root, not inside it.
    this.rosie = new RosieNpc(rosie)
    solids.push(this.rosie.solid)
    this.moretti = new MorettiNpc(moretti, solver)
    solids.push(...this.moretti.solids)
    streetRoot.add(this.rosie.body.root)
    this.scene.add(this.moretti.body.root)

    const registry = new InteractableRegistry()
    this.registerInteractables(registry, lodge, room1a, verandah, yard)

    // Cutaway applies initial storey culling and wall visibility here, after
    // every world group and hit proxy is attached.
    const cutaway = new Cutaway(this.iso.camera, worldGroup, { interiors: [LODGE_INSIDE, BAR_INSIDE] })
    streetRoot.add(cutaway.shadowCasters, cutaway.cutFaces)
    this.street = {
      id: 'street',
      root: streetRoot,
      floors,
      solver,
      cutaway,
      details: new DetailCulling([lodge.group, room1a.group, yard.props.chickens], [room1a.props.body]),
      registry,
      people: [
        // Rosie stands in a back office: from the road the walls hide her.
        { body: this.rosie.body, reach: 9 },
        { body: this.moretti.body, reach: 20 },
        ...lodge.constables.map((body) => ({ body, reach: 20 })),
      ],
      mood: MOODS.street,
      backdrop: EXTERIOR.sky,
      furthest: this.iso.furthest,
    }
    this.street.details?.putAway(room1a.props.spreadFlat, true)
    this.place = this.street

    this.player = player
    this.player.setSolver(this.solver)
    this.player.spawn(lodge.spawn.x, lodge.spawn.y, lodge.spawn.z, lodge.spawnYaw)
    this.lastFootX = this.player.position.x
    this.lastFootZ = this.player.position.z
    this.scene.add(this.player.root)

    // === UI ===

    this.hudRoot = document.createElement('div')
    this.hudRoot.id = 'hud'
    this.hudRoot.className = 'hud'
    document.body.appendChild(this.hudRoot)

    this.hud = new Hud(this.hudRoot, (objectId) => this.registry.get(objectId)?.description)
    this.panel = new DialoguePanel(this.hudRoot, this.runner)
    this.notebook = new Notebook(this.hudRoot, this.caseFile)
    this.notebook.onPair = (pair) => (this.chapter3 ?? this.chapter4)?.handlePair(pair)
    this.notebook.onDone = () => {
      this.closeNotebook()
    }
    this.soundControls = new SoundControls(this.hudRoot, {
      onChange: ({ volume, muted }) => {
        this.audio.setSound(volume, muted)
      },
    })
    this.controls = new ActionControls(this.hudRoot, {
      onAction: () => {
        this.runAction()
      },
      onReach: (id) => {
        this.runReach(id)
      },
      onNotebook: () => {
        this.toggleNotebook()
      },
      onZoomIn: () => {
        if (!this.isWorldBlocked()) this.iso.zoomIn()
      },
      onZoomOut: () => {
        if (!this.isWorldBlocked()) this.iso.zoomOut()
      },
    })

    this.move = new MoveInput(this.hudRoot, (x, y) => {
      this.unlockAudio()
      this.handleClick(x, y)
    })

    this.caseFile.clear()
    this.gateTracker = new GateTracker(this.caseFile)
    this.sceneManager = new SceneManager(
      this.hudRoot,
      { listIds: () => this.caseFile.listIds() },
      () => {
        void this.enterChapter2()
      },
    )
    this.mountOpening()
    const stored = this.sceneManager.stored
    this.picker = new ChapterPicker(this.hudRoot, this.chapterChoices(stored))

    this.unsubscribes.push(
      on('dialogue:end', ({ nodeId }) => {
        this.handleDialogueEnd(nodeId)
      }),
    )

    this.moretti.onBagged = (objectId) => {
      this.handleBagged(objectId)
    }

    this.pointer = new PointerControl(this.renderer.domElement, this.iso, {
      onClick: (clientX, clientY) => {
        this.handleClick(clientX, clientY)
      },
      onHover: (clientX, clientY) => {
        this.handleHover(clientX, clientY)
      },
      onHoverEnd: () => {
        this.setCursor(false)
      },
      onPrimaryDown: () => {
        this.unlockAudio()
      },
      isBlocked: () => this.isWorldBlocked(),
    })

    window.addEventListener('resize', this.handleResize)
    window.addEventListener('keydown', this.handleKeyDown)
    window.addEventListener('pointerdown', this.handleAudioGesture, { capture: true, passive: true })
    window.addEventListener('keydown', this.handleAudioGesture, { capture: true })

    this.sceneManager.start()
    this.loop = new Loop((delta, elapsed) => {
      this.update(delta, elapsed)
    })
    this.prepareCuts()
    this.loop.start()
  }

  private unlockAudio(): void {
    if (this.audioGestureSeen) {
      return
    }
    this.audioGestureSeen = true
    this.audio.unlock()
  }

  // === Registry ===

  private registerInteractables(
    registry: InteractableRegistry,
    lodge: Lodge,
    room1a: Room1A,
    verandah: Verandah,
    yard: Yard,
  ): void {
    const add = (id: string, options: RegisterOptions): Interactable => {
      const entry: Interactable = {
        id,
        object: options.object,
        proxy: options.proxy,
        description: options.description,
        examine: options.examine,
        evidenceId: options.evidenceId,
        taggable: options.taggable,
        dialogueId: options.dialogueId,
        standPoint: options.stand.clone(),
        range: options.range,
        storey: options.storey,
        active: true,
        npc: options.npc,
        dynamicStand: options.dynamicStand,
        isSelectable: options.isSelectable,
      }
      registry.add(entry)
      return entry
    }

    const evidence = (
      objectId: string,
      evidenceId: string,
      proxy: THREE.Mesh,
      object: THREE.Object3D,
      stand: [number, number, number],
      range: number,
      storey: 0 | 1,
      taggable = false,
    ): Interactable => {
      const def = getEvidence(evidenceId)
      if (def === undefined) {
        throw new Error(`Unknown evidence id "${evidenceId}"`)
      }
      return add(objectId, {
        object,
        proxy,
        description: def.look,
        examine: def.examine,
        evidenceId,
        taggable,
        stand: new THREE.Vector3(stand[0], stand[1], stand[2]),
        range,
        storey,
      })
    }

    const F = FIRST_FLOOR

    // Room 1A: seven evidence objects, the body, and five look-only props.
    evidence('1a.needle', 'needle', room1a.hits['1a.needle']!, room1a.props.needle, [3.85, F, 1.7], 1.2, 1)
    evidence('1a.temple', 'temple', room1a.hits['1a.temple']!, room1a.props.temple, [3.88, F, 1.3], 1.3, 1)
    evidence('1a.sling', 'sling', room1a.hits['1a.sling']!, room1a.props.sling, [3.85, F, 1.36], 1.2, 1)
    evidence('1a.frame', 'frame', room1a.hits['1a.frame']!, room1a.props.frame, [5.15, F, 2.35], 1.1, 1)
    evidence('1a.sill', 'sill', room1a.hits['1a.sill']!, room1a.props.sill, [4.5, F, 0.55], 1.2, 1)
    evidence('1a.note', 'note', room1a.hits['1a.note']!, room1a.props.note, [5.15, F, 3.65], 1.1, 1)
    evidence('1a.lighter', 'lighter', room1a.hits['1a.lighter']!, room1a.props.lighter, [4.5, F, 1.05], 1.2, 1)

    // Crystal herself. Examine only: it files no evidence.
    add('1a.body', {
      object: room1a.props.needle,
      proxy: room1a.hits['1a.body']!,
      description: 'Crystal, on the bed.',
      examine: 'Crystal. On her back, left arm out, head turned to the window.',
      stand: new THREE.Vector3(3.85, F, 2.0),
      range: 1.25,
      storey: 1,
    })

    add('1a.sash', {
      object: room1a.props.sash,
      proxy: room1a.hits['1a.sash']!,
      description: 'The sash window over the bed. Open a hand’s width.',
      stand: new THREE.Vector3(4.5, F, 0.6),
      range: 1.5,
      storey: 1,
    })
    add('1a.wardrobe', {
      object: room1a.props.wardrobe,
      proxy: room1a.hits['1a.wardrobe']!,
      description: 'A tall wardrobe against the back wall, doors shut.',
      stand: new THREE.Vector3(3.72, F, 4.02),
      range: 1.2,
      storey: 1,
    })
    add('1a.drawer', {
      object: room1a.props.drawer,
      proxy: room1a.hits['1a.drawer']!,
      description: 'A dresser, drawers shut. Dust lies thick on the top.',
      stand: new THREE.Vector3(5.15, F, 2.85),
      range: 1.1,
      storey: 1,
    })
    add('1a.magazines', {
      object: room1a.props.magazines,
      proxy: room1a.hits['1a.magazines']!,
      description: 'A stack of magazines on the dresser.',
      stand: new THREE.Vector3(5.15, F, 3.05),
      range: 1.1,
      storey: 1,
    })
    add('1a.map', {
      object: room1a.props.map,
      proxy: room1a.hits['1a.map']!,
      description: 'A street map pinned over the bed.',
      stand: new THREE.Vector3(3.88, F, 1.75),
      range: 2.2,
      storey: 1,
    })

    // Lodge ground floor. Look-only scenery keeps its existing look lines.
    const lodgeProxy = (
      id: string,
      size: [number, number, number],
      position: [number, number, number],
    ): THREE.Mesh => createHitProxy(id, size, position, 0, lodge.group)

    add('lodge.desk', {
      object: lodge.props.desk,
      proxy: lodgeProxy('lodge.desk', [2.34, 1.03, 0.8], [4.5, 0.515, 2.28]),
      description: 'The reception desk.',
      stand: new THREE.Vector3(4.4, 0, 1.45),
      range: 1.0,
      storey: 0,
    })
    add('lodge.ashtray', {
      object: lodge.props.ashtray,
      proxy: lodgeProxy('lodge.ashtray', [0.46, 0.3, 0.46], [3.66, 1.17, 2.32]),
      description: 'A glass ashtray on the reception desk.',
      stand: new THREE.Vector3(3.66, 0, 1.5),
      range: 1.2,
      storey: 0,
    })
    add('lodge.phone', {
      object: lodge.props.phone,
      proxy: lodgeProxy('lodge.phone', [0.76, 0.55, 0.76], [5.22, 1.325, 2.28]),
      description: 'The pay phone. The handset smells of stale smoke.',
      stand: new THREE.Vector3(5.2, 0, 1.45),
      range: 1.1,
      storey: 0,
    })
    add('lodge.parlour-table', {
      object: lodge.props.parlourTable,
      proxy: lodgeProxy('lodge.parlour-table', [0.95, 0.45, 0.84], [-3.4, 0.225, 2.5]),
      description: 'A table in the parlour.',
      stand: new THREE.Vector3(-2.15, 0, 1.8),
      range: 1.2,
      storey: 0,
    })
    add('lodge.tv', {
      object: lodge.props.television,
      proxy: lodgeProxy('lodge.tv', [0.95, 0.8, 0.8], [-5.85, 0.71, 2.6]),
      description: 'An old CRT television.',
      stand: new THREE.Vector3(-4.9, 0, 2.6),
      range: 1.1,
      storey: 0,
    })
    add('lodge.lamp', {
      object: lodge.props.standardLamp,
      proxy: lodgeProxy('lodge.lamp', [0.65, 1.9, 0.65], [-5.3, 1.0, 4.0]),
      description: 'A standard lamp.',
      stand: new THREE.Vector3(-5.4, 0, 3.4),
      range: 1.1,
      storey: 0,
    })
    add('lodge.commodore', {
      object: lodge.props.commodore,
      proxy: lodgeProxy('lodge.commodore', [4.4, 1.35, 1.7], [-3.8, -0.175, -5.2]),
      description: 'A beige 1993 Holden Commodore, unmarked.',
      stand: new THREE.Vector3(-3.8, -0.72, -3.45),
      range: 1.2,
      storey: 0,
    })
    add('kitchen.sink', {
      object: lodge.props.kitchenSink,
      proxy: lodgeProxy('kitchen.sink', [0.64, 0.5, 0.8], [6.07, 1.1, 7.25]),
      description: 'A chipped enamel sink. The tap drips.',
      stand: new THREE.Vector3(4.9, 0, 7.25),
      range: 1.5,
      storey: 0,
    })
    add('kitchen.stove', {
      object: lodge.props.kitchenStove,
      proxy: lodgeProxy('kitchen.stove', [0.64, 0.4, 0.9], [6.05, 1.12, 8.8]),
      description: 'An old electric stove, cold.',
      stand: new THREE.Vector3(4.9, 0, 8.8),
      range: 1.5,
      storey: 0,
    })
    add('kitchen.table', {
      object: lodge.props.kitchenTable,
      proxy: lodgeProxy('kitchen.table', [1.3, 0.8, 1.1], [3.6, 0.4, 7.9]),
      description: 'A kitchen table, wiped clean.',
      stand: new THREE.Vector3(4.8, 0, 7.9),
      range: 1.2,
      storey: 0,
    })
    add('kitchen.fridge', {
      object: lodge.props.kitchenFridge,
      proxy: lodgeProxy('kitchen.fridge', [0.64, 1.55, 0.52], [6.07, 0.78, 10.2]),
      description: 'A small fridge, humming.',
      stand: new THREE.Vector3(4.9, 0, 9.9),
      range: 1.3,
      storey: 0,
    })
    evidence(
      'lodge.diary',
      'diary',
      lodgeProxy('lodge.diary', [0.72, 0.34, 0.62], [-3.4, 0.63, 2.5]),
      lodge.props.diary,
      [-2.15, 0, 2.5],
      1.4,
      0,
      true,
    )

    // Verandah external stairs. Storey 1, so they are selected from the deck.
    // The proxy sits over the middle of the flight, within reach of a stand
    // at the deck opening, so a click there clocks the stairs without blocking
    // the walkable treads.
    add('verandah.stairs', {
      object: verandah.props.stairs,
      proxy: createHitProxy('verandah.stairs', [1.2, 1.6, 1.0], [9.4, 2.6, 6.6], 1, verandah.group),
      description: 'External stairs down to the yard.',
      stand: new THREE.Vector3(7.75, VERANDAH_DECK, 6.6),
      range: 1.4,
      storey: 1,
    })

    // Yard.
    const yardProxy = (
      id: string,
      size: [number, number, number],
      position: [number, number, number],
    ): THREE.Mesh => createHitProxy(id, size, position, 0, yard.group)

    evidence(
      'yard.hammer',
      'hammer',
      yardProxy('yard.hammer', [0.9, 0.9, 0.9], [11.08, 0.15, 8.05]),
      yard.props.hammer,
      [11.75, -0.15, 8.05],
      1.3,
      0,
      true,
    )
    add('yard.shed', {
      object: yard.props.shed,
      proxy: yardProxy('yard.shed', [2.42, 2.2, 2.3], [9.585, 1.0, 8.8]),
      description: 'A chicken shed at the foot of the stairs.',
      stand: new THREE.Vector3(11.75, -0.15, 9.2),
      range: 1.3,
      storey: 0,
    })
    evidence(
      'yard.gate',
      'gate',
      yardProxy('yard.gate', [1.3, 1.7, 0.6], [1.45, 0.75, 20.35]),
      yard.props.gate,
      [1.45, -0.15, 19.0],
      1.4,
      0,
    )
    add('yard.hoist', {
      object: yard.props.hoist,
      proxy: yardProxy('yard.hoist', [2.8, 2.1, 2.8], [-1.4, 0.9, 15.4]),
      description: 'A Hills hoist, arms bare.',
      stand: new THREE.Vector3(-1.4, -0.15, 13.35),
      range: 1.2,
      storey: 0,
    })

    // NPCs.
    const reception = ROSIE_STATIONS.reception
    add('rosie', {
      object: this.rosie.body.root,
      proxy: this.rosie.hitProxy,
      description: reception.description,
      dialogueId: reception.dialogueId,
      stand: reception.standPoint,
      range: 1.8,
      storey: 0,
      npc: 'rosie',
    })
    add('moretti', {
      object: this.moretti.body.root,
      proxy: this.moretti.hitProxy,
      description: 'Constable Moretti, your offsider.',
      stand: new THREE.Vector3(2.2, -0.72, -2.85),
      range: 1.8,
      storey: 0,
      npc: 'moretti',
      dynamicStand: true,
      isSelectable: () => !this.moretti.isBusy,
    })
  }

  // === Picking and input ===

  private setRay(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.iso.camera)
  }

  private pickEntryAt(clientX: number, clientY: number): Interactable | undefined {
    this.setRay(clientX, clientY)
    const proxies = this.registry.activeProxies(this.cutaway.currentStorey)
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
    const ray = this.raycaster.ray
    const playerY = this.player.position.y
    // Look down as far as the yard from the upper floor/deck so a click on the
    // floor below can route down the stairs. Upward stays tight so the hidden
    // upper storey is never picked from below.
    const minY = playerY - 4.2
    const maxY = playerY + 2.0
    let best: THREE.Vector3 | null = null
    let bestDistance = Infinity

    // Walk the same floors the collision solver uses, restricted to the band
    // around Miller's current height, so the upper storey is not picked from
    // below and the ground floor is not picked above.
    for (const region of this.floors) {
      const top = region.box.max.y
      if (top < minY || top > maxY) {
        continue
      }
      this.tmpPlane.set(new THREE.Vector3(0, 1, 0), -top)
      const hit = ray.intersectPlane(this.tmpPlane, this.tmpVec)
      if (hit === null) {
        continue
      }
      const box = region.box
      if (
        hit.x < box.min.x - 0.01 ||
        hit.x > box.max.x + 0.01 ||
        hit.z < box.min.z - 0.01 ||
        hit.z > box.max.z + 0.01
      ) {
        continue
      }
      const distance = hit.distanceToSquared(ray.origin)
      if (distance < bestDistance) {
        bestDistance = distance
        best = hit.clone()
      }
    }
    return best
  }

  private handleClick(clientX: number, clientY: number): void {
    if (this.isWorldBlocked()) {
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
    this.cancelSelection()
    // Walk there through the doorway/stair hub graph instead of straight into
    // the nearest wall.
    this.routeQueue = this.buildRoute(floorPoint)
    const first = this.routeQueue.shift()
    if (first === undefined) {
      this.interactionState = 'idle'
      this.updateAction()
      return
    }
    this.player.moveTo(first.x, first.z)
    this.interactionState = 'walking'
    this.updateAction()
  }

  private handleHover(clientX: number, clientY: number): void {
    if (this.isWorldBlocked()) {
      this.setCursor(false)
      return
    }
    const entry = this.pickEntryAt(clientX, clientY)
    this.setCursor(entry !== undefined)
  }

  private setCursor(selectable: boolean): void {
    this.renderer.domElement.style.cursor = selectable ? 'pointer' : 'default'
  }

  private isWorldBlocked(): boolean {
    return (
      this.sceneEnded ||
      this.opening !== null ||
      this.story?.blocked === true ||
      this.runner.isActive ||
      this.notebook.isOpen ||
      this.examineEntry !== null ||
      this.interactionState === 'acting'
    )
  }

  // === Free movement ===

  /** Read the keyboard and thumbstick, and steer Miller relative to the camera. */
  private updateMovement(): number {
    const blocked = this.isWorldBlocked()
    const input = this.move.read()
    this.move.setHidden(this.sceneEnded || this.story?.blocked === true || this.runner.isActive || this.notebook.isOpen)
    if (blocked || input.lengthSq() === 0) {
      this.player.drive(0, 0, 0)
      if (this.player.isDriven) this.selectNearest()
      return 0
    }
    if (!this.player.isDriven && this.interactionState !== 'idle') {
      // Taking the controls drops any walk or selection made by clicking.
      this.cancelSelection()
      this.interactionState = 'idle'
    }
    this.closeUp = null
    const yaw = this.iso.yaw
    // The camera sits at `yaw` from Miller, so forward is directly away from it.
    this.moveDir.set(
      -Math.sin(yaw) * input.y + Math.cos(yaw) * input.x,
      -Math.cos(yaw) * input.y - Math.sin(yaw) * input.x,
    )
    const run = this.cutaway.outdoors ? PLAYER.runSpeed : PLAYER.runIndoors
    this.moveDir.normalize()
    this.player.drive(this.moveDir.x, this.moveDir.y, this.move.pace(PLAYER.walkSpeed, run))
    this.selectNearest()
    return input.x
  }

  /** Everything within reach, best first. `ahead` runs from -1 behind Miller to 1 straight in front. */
  private inReach(minAhead: number): Interactable[] {
    const p = this.player.position
    const found: { entry: Interactable; score: number }[] = []
    for (const proxy of this.registry.activeProxies(this.cutaway.currentStorey)) {
      const entry = this.registry.fromProxy(proxy)
      if (entry === undefined) continue
      const distance = distanceToProxy(p, proxy)
      if (distance > entry.range) continue
      this.updateDynamicStand(entry)
      if (Math.abs(p.y - entry.standPoint.y) >= 1) continue
      this.tmpBox.setFromObject(proxy).getCenter(this.tmpVec2)
      const dx = this.tmpVec2.x - p.x
      const dz = this.tmpVec2.z - p.z
      const away = Math.hypot(dx, dz)
      const ahead = away < 0.05 ? 1 : (dx * Math.sin(this.player.facing) + dz * Math.cos(this.player.facing)) / away
      if (ahead < minAhead) continue
      // Stick with the current one unless another is clearly better.
      let score = away * 0.6 + distance + (1 - ahead) * 1.6 - (entry === this.selected ? 0.25 : 0)
      // Facing Rosie means wanting Rosie, whatever is on the desk between them.
      if (entry.npc !== undefined && entry.npc !== 'moretti' && ahead > 0.6) score -= 2.5
      found.push({ entry, score })
    }
    return found.sort((a, b) => a.score - b.score).map(({ entry }) => entry)
  }

  /** While walking freely, offer whatever is in reach and in front of Miller. */
  private selectNearest(): void {
    const best = this.inReach(0.35)[0]
    if (best === undefined) {
      if (this.selected !== null) this.cancelSelection()
      return
    }
    if (best !== this.selected || this.interactionState !== 'inRange') {
      this.selected = best
      this.routeQueue = []
      this.interactionState = 'inRange'
      this.enterLook(best)
      this.updateAction()
    }
  }

  // === Camera ===

  /** Only draw people who could be on screen: this floor, or in the open. */
  private showCast(): void {
    const p = this.player.position
    const all = this.iso.overviewAmount > 0 || this.cutaway.outdoors
    for (const { body, reach } of this.place.people) {
      const at = body.root.position
      const shown = (all || Math.abs(at.y - p.y) < 2.2) && (this.iso.overviewAmount > 0 || at.distanceTo(p) < reach)
      body.setShown(shown, shown && at.distanceTo(p) < 8)
    }
  }

  private updateCamera(delta: number, steer: number): void {
    // Dragging the view lets go of a close-up.
    if (this.iso.isDragging) this.closeUp = null
    this.iso.setFocus(this.cameraFocus())
    const p = this.player.position
    // In the overview the lodge is the orbit pivot while Miller is on the
    // street or in the front rooms, and it follows him up the stairs, out to
    // the deck and yard. Narrow portrait screens hold the pivot closer to the
    // house, so the hall stays on screen while he is beside the stairs.
    const narrow = window.innerWidth / window.innerHeight < 0.8
    this.overviewTarget.set(
      // Down at Mahoney's he takes the picture with him.
      p.x < -9 ? p.x : Math.min(narrow ? 7 : 9, Math.max(-4, p.x)),
      p.y * 0.5,
      p.z < -12 ? p.z + 16 : Math.min(16, Math.max(4, p.z)),
    )
    this.iso.follow(p, this.overviewTarget, delta, steer)
    this.iso.camera.updateMatrixWorld()

    const overview = this.iso.overviewAmount > 0.5
    this.cutaway.setMode(overview ? 'overview' : 'follow')
    this.daylight.update(p, overview, this.cutaway.outdoors, delta)
    this.place.details?.update(p, this.cutaway.outdoors, overview)
    if (this.place.id !== 'street') {
      this.cutaway.follow(p, this.iso.isFocused ? this.iso.lookPoint : null, delta)
      return
    }
    this.lodge.street.around.visible = !overview
    this.lodge.street.beside.visible = !BAR_INSIDE.containsPoint(this.player.position)
    if (overview) {
      this.verandahRoof.visible = false
      this.cutaway.update(p, delta)
    } else {
      const upstairs = this.cutaway.currentStorey === 1
      this.cutaway.follow(p, this.iso.isFocused ? this.iso.lookPoint : null, delta)
      this.verandahRoof.visible = !upstairs || this.iso.camera.position.y < 6.2
    }
  }

  /** What the camera should move in on, if anything. */
  private cameraFocus(): CameraFocus | null {
    const p = this.player.position
    const view = this.chapter4?.view ?? null
    if (view !== null) return view
    const speaker = this.activeDialogueGraph === null ? null : this.dialoguePartner()
    if (speaker !== null) {
      const dx = speaker.x - p.x
      const dz = speaker.z - p.z
      const gap = Math.hypot(dx, dz)
      if (gap < 4) {
        return {
          point: new THREE.Vector3(p.x + dx * 0.55, p.y + 1.18, p.z + dz * 0.55),
          heading: Math.atan2(dx, dz),
          distance: 2.3 + gap * 0.55,
        }
      }
      return null
    }
    const entry = this.examineEntry ?? this.closeUp
    if (entry === null || entry.npc !== undefined) return null
    const box = new THREE.Box3().setFromObject(entry.proxy)
    const point = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3()).length()
    return {
      point,
      heading: Math.atan2(point.x - p.x, point.z - p.z),
      distance: THREE.MathUtils.clamp(size * 1.5, 1.5, 3.4),
    }
  }

  private dialoguePartner(): THREE.Vector3 | null {
    const id = this.activeDialogueGraph?.id ?? ''
    if (this.story !== null) return this.story.partner(id)
    if (id.startsWith('rosie')) return this.rosie.body.root.position
    if (id.startsWith('moretti')) return this.moretti.position
    return null
  }

  private poseMiller(): void {
    const miller = this.player.billboard
    if (!(miller instanceof Character)) return
    const entry = this.examineEntry ?? this.closeUp
    if (entry === null || entry.npc !== undefined) {
      miller.crouch = 0
      miller.reach = 0
      return
    }
    // Get down to low things, lean in to high ones.
    const height = this.tmpBox.setFromObject(entry.proxy).getCenter(this.tmpVec2).y - this.player.position.y
    miller.crouch = THREE.MathUtils.clamp((1.15 - height) * 1.1, 0, 0.8)
    miller.reach = 1
  }

  // === Selection and walking ===

  private updateDynamicStand(entry: Interactable): void {
    if (entry.npc === 'rosie') {
      const station = this.rosie.current
      entry.standPoint.copy(station.standPoint)
      entry.description = station.description
      entry.dialogueId = station.dialogueId
      return
    }
    if (entry.npc === 'moretti' && entry.dynamicStand === true) {
      const near = this.findClearStandNear(this.moretti.position, 0.95)
      if (near !== null) {
        entry.standPoint.copy(near)
      } else {
        entry.standPoint.copy(this.moretti.position)
      }
    }
  }

  private findClearStandNear(center: THREE.Vector3, radius: number): THREE.Vector3 | null {
    for (let i = 0; i < 12; i += 1) {
      const angle = -Math.PI / 2 + (i * Math.PI * 2) / 12
      const x = center.x + Math.cos(angle) * radius
      const z = center.z + Math.sin(angle) * radius
      const ground = this.solver.groundAt(x, z, center.y)
      if (ground === undefined || Math.abs(ground.y - center.y) > 0.35) {
        continue
      }
      const point = new THREE.Vector3(x, ground.y, z)
      if (this.solver.isClear(point, PLAYER.radius)) {
        return point
      }
    }
    return null
  }

  private resolveStand(entry: Interactable): THREE.Vector3 | null {
    const base = entry.standPoint
    const tryPoint = (x: number, z: number): THREE.Vector3 | null => {
      const ground = this.solver.groundAt(x, z, base.y)
      if (ground === undefined || Math.abs(ground.y - base.y) > 0.5) {
        return null
      }
      const point = new THREE.Vector3(x, ground.y, z)
      if (!this.solver.isClear(point, PLAYER.radius)) {
        return null
      }
      if (distanceToProxy(point, entry.proxy) > entry.range) {
        return null
      }
      return point
    }

    const direct = tryPoint(base.x, base.z)
    if (direct !== null) {
      return direct
    }
    // Nearby fallback around a blocked stand point.
    for (const radius of [0.35, 0.7]) {
      for (let i = 0; i < 8; i += 1) {
        const angle = (i * Math.PI * 2) / 8
        const candidate = tryPoint(base.x + Math.cos(angle) * radius, base.z + Math.sin(angle) * radius)
        if (candidate !== null) {
          return candidate
        }
      }
    }
    return null
  }

  private routeLayerForPoint(x: number, z: number, y: number): RouteLayer {
    if (y > FIRST_FLOOR - 0.75) {
      return 'upper'
    }
    if (z < -0.38 && y < 0.35) {
      return 'street'
    }
    if (y < -0.05) {
      return 'yard'
    }
    void x
    return 'ground'
  }

  private onExternalStairs(x: number, y: number, z: number): boolean {
    return (
      x > 8.0 &&
      x < 11.25 &&
      z > 5.95 &&
      z < 7.25 &&
      y > -0.1 &&
      y < FIRST_FLOOR - 0.05
    )
  }

  private onMainStairs(x: number, y: number, z: number): boolean {
    return x > -1.75 && x < -0.2 && z > 5.1 && z < 10.0 && y > 0.1 && y < FIRST_FLOOR - 0.05
  }

  private straightReachable(
    fromX: number,
    fromZ: number,
    fromY: number,
    toX: number,
    toZ: number,
    toY: number,
  ): boolean {
    const dx = toX - fromX
    const dz = toZ - fromZ
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1))
    let y = fromY
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps
      const x = fromX + dx * t
      const z = fromZ + dz * t
      const ground = this.solver.groundAt(x, z, y)
      if (ground === undefined) {
        return false
      }
      this.tmpVec.set(x, ground.y, z)
      if (!this.solver.isClear(this.tmpVec, PLAYER.radius)) {
        return false
      }
      y = ground.y
    }
    return Math.abs(y - toY) <= 0.3
  }

  private findStartNode(p: Step): string | null {
    if (this.onExternalStairs(p.x, p.y, p.z)) {
      return p.y < 1.65 ? 'stairsBottom' : 'deckTop'
    }
    if (this.onMainStairs(p.x, p.y, p.z)) {
      return p.y < FIRST_FLOOR / 2 ? 'stairFoot' : 'stairTop'
    }
    const layer = this.routeLayerForPoint(p.x, p.z, p.y)
    const candidates = Object.entries(ROUTE_NODES)
      .filter(([, node]) => node.layer === layer)
      .sort(
        ([, a], [, b]) =>
          Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z),
      )
    for (const [id, node] of candidates) {
      if (this.straightReachable(p.x, p.z, p.y, node.x, node.z, node.y)) {
        return id
      }
    }
    for (const [id, node] of Object.entries(ROUTE_NODES)) {
      if (this.straightReachable(p.x, p.z, p.y, node.x, node.z, node.y)) {
        return id
      }
    }
    return candidates[0]?.[0] ?? null
  }

  private findTargetNode(stand: Step): string | null {
    if (this.onExternalStairs(stand.x, stand.y, stand.z)) {
      return stand.y < 1.65 ? 'stairsBottom' : 'deckTop'
    }
    if (this.onMainStairs(stand.x, stand.y, stand.z)) {
      return stand.y < FIRST_FLOOR / 2 ? 'stairFoot' : 'stairTop'
    }
    const layer = this.routeLayerForPoint(stand.x, stand.z, stand.y)
    let best: string | null = null
    let bestDistance = Infinity
    for (const [id, node] of Object.entries(ROUTE_NODES)) {
      if (node.layer !== layer) {
        continue
      }
      const distance = Math.hypot(node.x - stand.x, node.z - stand.z)
      if (distance < bestDistance) {
        bestDistance = distance
        best = id
      }
    }
    return best
  }

  private routeNodePath(fromId: string, toId: string): string[] {
    if (fromId === toId) {
      return [fromId]
    }
    const previous = new Map<string, string | null>([[fromId, null]])
    const queue: string[] = [fromId]
    while (queue.length > 0) {
      const id = queue.shift()!
      for (const [a, b] of ROUTE_EDGES) {
        // Room 1A is taped off once Chapter 1 is done, so go round by the yard.
        // Chapter 4 has him inside already, or the tape is off it again.
        if (this.story !== null && this.chapter4 === null && b === 'room1ADoor') continue
        const next = a === id ? b : b === id ? a : null
        if (next === null || previous.has(next)) {
          continue
        }
        previous.set(next, id)
        if (next === toId) {
          const path: string[] = [toId]
          let cursor: string | null = id
          while (cursor !== null) {
            path.push(cursor)
            cursor = previous.get(cursor) ?? null
          }
          path.reverse()
          return path
        }
        queue.push(next)
      }
    }
    return []
  }

  /**
   * The way to somewhere. The lodge has its own hubs, which know the stairs
   * and both ways round the yard; everywhere else is one level and a grid does.
   */
  private buildRoute(stand: THREE.Vector3): RoutePoint[] {
    const { x, y, z } = this.player.position
    const from: Step = { x, y, z }
    if (this.place.id !== 'street') return gridRoute(this.solver, from, stand)
    // Along the footpath, past the lodge, as far as Mahoney's.
    const along = (q: Step): boolean => q.x < -7 && q.z < 9 && q.y < 1
    if (!along(from) && !along(stand)) return this.hubRoute(from, stand)
    const outside = (q: Step): boolean => along(q) || this.routeLayerForPoint(q.x, q.z, q.y) === 'street'
    if (outside(from) && outside(stand)) return gridRoute(this.solver, from, stand)
    const kerb = ROUTE_NODES.streetKerb!
    return along(from)
      ? [...gridRoute(this.solver, from, kerb), ...this.hubRoute(kerb, stand)]
      : [...this.hubRoute(from, kerb), ...gridRoute(this.solver, kerb, stand)]
  }

  private hubRoute(p: Step, stand: Step): RoutePoint[] {
    const raw: Array<RoutePoint & { y: number }> = []
    const startId = this.findStartNode(p)
    const targetId = this.findTargetNode(stand)
    if (startId !== null && targetId !== null) {
      for (const id of this.routeNodePath(startId, targetId)) {
        const node = ROUTE_NODES[id]
        if (node !== undefined) {
          raw.push({ x: node.x, z: node.z, y: node.y })
        }
      }
    }
    raw.push({ x: stand.x, z: stand.z, y: stand.y })

    // Drop hub points that a straight walk can skip, while keeping the real
    // elevation target so a route never walks under the upper floor for free.
    const points: RoutePoint[] = []
    let fromX = p.x
    let fromZ = p.z
    let fromY = p.y
    while (raw.length > 0) {
      let chosen = -1
      for (let i = raw.length - 1; i >= 0; i -= 1) {
        const point = raw[i]!
        if (this.straightReachable(fromX, fromZ, fromY, point.x, point.z, point.y)) {
          chosen = i
          break
        }
      }
      if (chosen === -1) {
        // The final stand can sit in a furniture pocket that is in range but
        // not walkable. Let the walker step toward it and stop in range.
        chosen = 0
      }
      const next = raw[chosen]!
      // Somebody or something new in the way, the day after: go round.
      if (this.story !== null) points.push(...gridRoute(this.solver, { x: fromX, y: fromY, z: fromZ }, next))
      else points.push({ x: next.x, z: next.z })
      raw.splice(0, chosen + 1)
      fromX = next.x
      fromZ = next.z
      fromY = next.y
    }
    return points
  }

  private selectEntry(entry: Interactable): void {
    if (!entry.active) {
      return
    }
    this.retries = 0
    this.clearLook()
    this.closeUp = null
    this.player.stop()
    this.cancelPendingAction()
    this.selected = entry
    this.updateDynamicStand(entry)
    const stand = this.resolveStand(entry)
    if (stand === null) {
      this.routeQueue = []
      this.interactionState = 'blocked'
      this.updateAction()
      return
    }
    this.routeQueue = this.buildRoute(stand)
    const first = this.routeQueue.shift()
    if (first === undefined) {
      this.interactionState = 'idle'
      this.updateAction()
      return
    }
    this.player.moveTo(first.x, first.z)
    this.interactionState = 'walking'
    this.updateAction()
  }

  private clearLook(): void {
    if (this.lookId !== null) {
      emit('look:exit', { objectId: this.lookId })
      this.lookId = null
    }
  }

  private cancelSelection(): void {
    this.clearLook()
    this.closeUp = null
    this.selected = null
    this.routeQueue = []
    if (this.interactionState !== 'acting') {
      this.interactionState = 'idle'
    }
    this.updateAction()
  }

  private cancelPendingAction(): void {
    if (this.examineEntry !== null) {
      this.examineEntry = null
      this.examineTimer = 0
      if (this.interactionState === 'acting') {
        this.interactionState = 'idle'
      }
      this.updateAction()
    }
  }

  private enterLook(entry: Interactable): void {
    if (this.lookId === entry.id) {
      this.hud.refresh()
      return
    }
    if (this.lookId !== null) {
      emit('look:exit', { objectId: this.lookId })
    }
    this.lookId = entry.id
    emit('look:enter', { objectId: entry.id })
  }

  private arriveAtSelected(): void {
    const entry = this.selected
    if (entry === null) {
      this.interactionState = 'idle'
      this.updateAction()
      return
    }
    const heightDiff = Math.abs(this.player.position.y - entry.standPoint.y)
    const inRange =
      heightDiff < 1.0 && distanceToProxy(this.player.position, entry.proxy) <= entry.range
    // Somebody stepped in the way, or Moretti has moved off. Look for another
    // way from here, but don't chase him.
    if (!inRange && this.story !== null && this.retries < 2) {
      const retries = this.retries + 1
      this.selectEntry(entry)
      this.retries = retries
      return
    }
    if (!inRange) {
      this.player.stop()
      this.interactionState = 'blocked'
      this.updateAction()
      return
    }
    this.player.stop()
    this.faceProxy(entry)
    this.interactionState = 'inRange'
    this.enterLook(entry)
    this.updateAction()
  }

  /** Turn Miller toward a thing or a person. */
  private faceProxy(entry: Interactable): void {
    this.tmpBox.setFromObject(entry.proxy)
    this.tmpBox.getCenter(this.tmpVec2)
    const dx = this.tmpVec2.x - this.player.position.x
    const dz = this.tmpVec2.z - this.player.position.z
    if (Math.hypot(dx, dz) > 1e-3) {
      this.player.facing = Math.atan2(dx, dz)
      this.player.billboard.facing = this.player.facing
    }
  }

  // === Actions ===

  private currentActionLabel(): ActionLabel | null {
    if (this.selected === null || this.interactionState !== 'inRange') return null
    return this.actionLabelFor(this.selected)
  }

  /** Use one of the other things in reach. */
  private runReach(id: string): void {
    const entry = this.registry.get(id)
    if (entry === undefined || this.isWorldBlocked()) return
    this.cancelSelection()
    this.player.stop()
    this.selected = entry
    this.interactionState = 'inRange'
    this.faceProxy(entry)
    this.enterLook(entry)
    this.runAction()
    this.updateAction()
  }

  private actionLabelFor(entry: Interactable): ActionLabel | null {
    if (this.sceneEnded) {
      return null
    }
    if (this.runner.isActive || this.notebook.isOpen) {
      return null
    }
    if (this.story !== null) {
      return this.story.blocked ? null : this.story.labelFor(entry)
    }
    if (entry.npc !== undefined) {
      if (entry.npc === 'moretti' && this.moretti.isBusy) {
        return null
      }
      return 'Talk'
    }
    // The Commodore is scenery until Moretti has said his piece. After the
    // theory it is the way out of the chapter.
    if (entry.id === 'lodge.commodore' && this.theoryDone) {
      return 'Get in'
    }
    if (entry.evidenceId !== undefined && !this.caseFile.has(entry.evidenceId)) {
      return 'Examine'
    }
    if (
      entry.evidenceId === undefined &&
      entry.examine !== undefined &&
      !this.examinedProps.has(entry.id)
    ) {
      return 'Examine'
    }
    if (entry.taggable === true && entry.evidenceId !== undefined) {
      const examined = this.caseFile.has(entry.evidenceId)
      if (examined) {
        if (this.tagInProgressId === entry.id) {
          return null
        }
        if (this.bagged.has(entry.id)) {
          return null
        }
        if (this.tagInProgressId === null && !this.moretti.isBusy && this.moretti.hasJoined) {
          return 'Tag'
        }
        return 'Look'
      }
    }
    return 'Look'
  }

  private updateAction(): void {
    const label = this.currentActionLabel()
    this.controls.setAction(label, label === null ? '' : nameOf(this.selected!.id))
    const settled = this.interactionState === 'idle' || this.interactionState === 'inRange'
    const quiet = this.isWorldBlocked() || !settled
    // A few times a second is plenty.
    if (!quiet && this.frameCount % 5 !== 0) return
    const others = quiet ? [] : this.inReach(-0.2).filter((entry) => entry !== this.selected)
    this.controls.setReach(
      others.flatMap((entry) => {
        const reachLabel = this.actionLabelFor(entry)
        return reachLabel === null ? [] : [{ id: entry.id, label: reachLabel, name: nameOf(entry.id) }]
      }).slice(0, 2),
    )
  }

  private runAction(): void {
    if (this.isWorldBlocked() || this.selected === null || this.interactionState !== 'inRange') {
      return
    }
    const entry = this.selected
    const label = this.currentActionLabel()
    if (label === null) {
      return
    }
    if (this.story !== null && label !== 'Look') {
      this.faceProxy(entry)
      this.story.act(entry, label)
      return
    }
    switch (label) {
      case 'Talk':
        this.startTalk(entry)
        break
      case 'Examine':
        this.startExamine(entry)
        break
      case 'Tag':
        this.startTag(entry)
        break
      case 'Look':
        this.enterLook(entry)
        this.hud.refresh()
        break
      case 'Get in':
        this.completeScene()
        break
    }
  }

  private startTalk(entry: Interactable): void {
    this.faceProxy(entry)
    let graph: DialogueGraph | undefined = undefined
    if (entry.npc === 'rosie') {
      graph = entry.dialogueId === 'rosie.parlour' ? ROSIE_PARLOUR : ROSIE_RECEPTION
    } else if (entry.npc === 'moretti') {
      graph = !this.gateTracker.allUnlocked
        ? MORETTI_STANDBY
        : this.theoryDone
          ? MORETTI_WRAP
          : MORETTI_THEORISE
    }
    if (graph === undefined) {
      return
    }
    this.startDialogue(graph)
  }

  private startDialogue(graph: DialogueGraph): void {
    if (this.runner.isActive) {
      return
    }
    this.talkingTo = this.interactionState === 'inRange' ? this.selected : null
    this.player.stop()
    this.cancelPendingAction()
    this.cancelSelection()
    this.picker.dismiss()
    this.interactionState = 'blocked'
    this.controls.setWorldHidden(true)
    this.controls.setAction(null)
    this.activeDialogueGraph = graph
    this.runner.start(graph)
    if (!this.runner.isActive) {
      this.activeDialogueGraph = null
      this.controls.setWorldHidden(false)
    }
    this.updateAction()
  }

  private handleDialogueEnd(nodeId: string): void {
    const ended = this.activeDialogueGraph
    this.activeDialogueGraph = null
    if (this.story !== null) {
      this.interactionState = 'idle'
      this.controls.setWorldHidden(false)
      // Still standing with whoever it was, or whatever he was at.
      const back = this.talkingTo
      this.talkingTo = null
      if (back !== null && this.registry.get(back.id) === back && back.active) {
        this.selected = back
        this.interactionState = 'inRange'
      }
      if (ended !== null) this.story.handleDialogueEnd(ended.id, this.runner.lastEndReason)
      if (this.selected !== null && this.story?.blocked === false) this.enterLook(this.selected)
      this.focusCanvas()
      this.updateAction()
      this.publishDiagnostics()
      return
    }
    if (
      ended?.id === MORETTI_THEORISE.id &&
      nodeId === THEORISE_LAST_NODE &&
      this.runner.lastEndReason === 'advance'
    ) {
      // The theory is done, not the chapter. Play returns and the car becomes
      // the exit. Cancelling on the last line leaves the theory open to retry.
      this.theoryDone = true
      // Have the next chapter's people ready before he reaches the car.
      loadChapter2Cast().catch(() => undefined)
    }
    this.controls.setWorldHidden(false)
    if (this.notebook.isOpen) {
      this.interactionState = 'blocked'
    } else {
      this.interactionState = 'idle'
    }
    this.focusCanvas()
    this.flushBagDialogue()
    this.updateAction()
  }

  private completeScene(): void {
    if (this.sceneEnded) {
      return
    }
    this.sceneEnded = true
    this.player.stop()
    this.cancelPendingAction()
    this.cancelSelection()
    this.routeQueue = []
    this.pendingBagDialogue = null
    this.interactionState = 'blocked'
    this.controls.setAction(null)
    this.controls.setWorldHidden(true)
    this.soundControls.setHidden(true)
    this.setCursor(false)
    this.updateAction()
    emit('scene:complete', { id: 'scene1' })
  }

  private startExamine(entry: Interactable): void {
    if (entry.evidenceId !== undefined) {
      const def = getEvidence(entry.evidenceId)
      if (def === undefined || this.caseFile.has(def.id)) {
        return
      }
    } else if (entry.examine === undefined || this.examinedProps.has(entry.id)) {
      return
    }
    this.player.stop()
    this.interactionState = 'acting'
    this.examineEntry = entry
    this.closeUp = entry
    this.faceProxy(entry)
    this.examineTimer = 0.45
    this.controls.setAction(null)
    emit('examine:start', { objectId: entry.id })
  }

  private finishExamine(): void {
    const entry = this.examineEntry
    this.examineEntry = null
    this.examineTimer = 0
    if (entry === null) {
      if (this.interactionState === 'acting') {
        this.interactionState = 'idle'
      }
      return
    }
    if (entry.evidenceId !== undefined) {
      const def = getEvidence(entry.evidenceId)
      if (def !== undefined) {
        // file is idempotent, and the acting state makes a double click impossible.
        this.caseFile.file(def.id, entry.id)
        this.hud.showExamine(entry.id, def.examine)
        emit('examine:complete', { objectId: entry.id })
      }
    } else if (entry.examine !== undefined) {
      // A seen prop: show its line and remember it, but file no evidence.
      this.examinedProps.add(entry.id)
      this.hud.showExamine(entry.id, entry.examine)
      emit('examine:complete', { objectId: entry.id })
    }
    if (this.interactionState === 'acting') {
      this.interactionState = this.selected === entry ? 'inRange' : 'idle'
    }
    this.flushBagDialogue()
    this.updateAction()
  }

  private startTag(entry: Interactable): void {
    if (
      entry.taggable !== true ||
      entry.evidenceId === undefined ||
      !this.caseFile.has(entry.evidenceId) ||
      !this.moretti.hasJoined ||
      this.moretti.isBusy ||
      this.tagInProgressId !== null ||
      this.bagged.has(entry.id)
    ) {
      return
    }
    this.player.stop()
    this.controls.setAction(null)
    this.tagInProgressId = entry.id
    emit('tag:requested', { objectId: entry.id })
    this.tmpBox.setFromObject(entry.proxy)
    this.tmpBox.getCenter(this.tmpVec)
    this.moretti.sendTo(this.tmpVec.clone(), this.player.position.clone(), entry.id)
    this.updateAction()
  }

  private handleBagged(objectId: string): void {
    if (this.bagged.has(objectId)) {
      return
    }
    this.bagged.add(objectId)
    if (this.tagInProgressId === objectId) {
      this.tagInProgressId = null
    }
    const entry = this.registry.get(objectId)
    if (entry !== undefined) {
      entry.active = false
      entry.object.visible = false
      entry.proxy.visible = false
      if (this.selected === entry) {
        this.cancelSelection()
      }
    }
    emit('tag:bagged', { objectId })
    const graph = MORETTI_BAG[objectId]
    if (graph !== undefined) {
      if (
        this.runner.isActive ||
        this.notebook.isOpen ||
        this.examineEntry !== null ||
        this.interactionState === 'acting'
      ) {
        this.pendingBagDialogue = graph
      } else {
        this.startDialogue(graph)
      }
    }
    this.updateAction()
  }

  private flushBagDialogue(): void {
    const graph = this.pendingBagDialogue
    if (graph === null) {
      return
    }
    if (
      this.runner.isActive ||
      this.notebook.isOpen ||
      this.examineEntry !== null ||
      this.interactionState === 'acting'
    ) {
      return
    }
    this.pendingBagDialogue = null
    this.startDialogue(graph)
  }

  // === Notebook ===

  private toggleNotebook(): void {
    if (this.notebook.isOpen) {
      this.closeNotebook()
      return
    }
    this.openNotebook()
  }

  private openNotebook(): void {
    if (this.sceneEnded || this.story?.hasNotebook === false || this.story?.blocked === true || this.runner.isActive || this.notebook.isOpen) {
      return
    }
    this.player.stop()
    this.cancelPendingAction()
    this.cancelSelection()
    this.interactionState = 'blocked'
    this.controls.setAction(null)
    this.soundControls.setHidden(true)
    this.notebook.show()
    this.controls.setNotebookOpen(true)
  }

  private closeNotebook(): void {
    if (!this.notebook.isOpen) {
      return
    }
    this.notebook.close()
    this.controls.setNotebookOpen(false)
    this.soundControls.setHidden(this.sceneEnded)
    this.interactionState = 'idle'
    this.focusCanvas()
    this.flushBagDialogue()
    this.updateAction()
    this.chapter3?.handleNotebookClosed()
    this.chapter4?.handleNotebookClosed()
  }

  private focusCanvas(): void {
    this.renderer.domElement.focus({ preventScroll: true })
  }

  // === Chapters 2 to 4 ===

  /** Whichever later chapter is being played. */
  private get story(): Chapter2 | Chapter3 | Chapter4 | null {
    return this.chapter2 ?? this.chapter3 ?? this.chapter4
  }

  /** What to offer on the opening card. */
  private chapterChoices(stored: SceneManager['stored']): ChapterChoice[] {
    const second = stored?.chapter2
    const third = stored?.chapter3
    const fourth = stored?.chapter4
    const choices: ChapterChoice[] = []
    if (fourth !== undefined && !fourth.progress.done) choices.push({ text: 'Continue Chapter 4', open: () => this.openChapter4(fourth) })
    else if (third !== undefined && !third.progress.done) choices.push({ text: 'Continue Chapter 3', open: () => this.openChapter3(third) })
    else if (second !== undefined && !second.progress.caseMade) choices.push({ text: 'Continue Chapter 2', open: () => this.openChapter2(second) })
    const finished = stored?.completed.includes('scene1') === true
    choices.push({ text: second !== undefined ? 'Restart Chapter 2' : finished ? 'Start Chapter 2' : 'Skip to Chapter 2', open: () => this.openChapter2() })
    choices.push({ text: third !== undefined ? 'Restart Chapter 3' : second?.progress.caseMade === true ? 'Start Chapter 3' : 'Skip to Chapter 3', open: () => this.openChapter3() })
    choices.push({ text: fourth !== undefined ? 'Restart Chapter 4' : third?.progress.done === true ? 'Start Chapter 4' : 'Skip to Chapter 4', open: () => this.openChapter4() })
    return choices
  }

  /** Straight to Chapter 2 from the title: from the top, or where the save left off. */
  openChapter2(saved?: Chapter2Save): void {
    if (this.leaveForLater()) void this.enterChapter2(saved)
  }

  /** The same for Chapter 3. */
  openChapter3(saved?: Chapter3Save): void {
    if (this.leaveForLater()) void this.enterChapter3(saved)
  }

  /** And for Chapter 4. */
  openChapter4(saved?: Chapter4Save): void {
    if (this.leaveForLater()) void this.enterChapter4(saved)
  }

  /** Clear Chapter 1 off the screen. False if a later chapter is already up. */
  private leaveForLater(): boolean {
    if (this.story !== null || this.storyStarting) return false
    this.endOpening()
    this.titleCard?.skip()
    this.player.stop()
    this.cancelPendingAction()
    this.cancelSelection()
    this.controls.setWorldHidden(true)
    this.sceneManager.settleFade()
    return true
  }

  /** What every later chapter needs from the game. */
  private storyHost(): StoryHost {
    return {
      hud: this.hudRoot,
      camera: this.iso.camera,
      player: this.player,
      moretti: this.moretti,
      rosie: this.rosie,
      lodge: this.lodge,
      street: this.street,
      gone: [this.room1a.props.body, this.room1a.props.spread, ...['lodge.diary', 'yard.hammer', 'lodge.ashtray'].map((id) => this.street.registry.get(id)!.object)],
      left: [this.room1a.props.spreadFlat],
      enter: (place, [x, y, z, yaw]) => {
        this.enterPlace(place, x, y, z, yaw)
      },
      talk: (graph) => {
        this.startDialogue(graph)
      },
      refreshLook: () => {
        if (this.selected !== null && this.interactionState === 'inRange' && !this.isWorldBlocked()) this.enterLook(this.selected)
      },
      letGo: () => {
        this.cancelSelection()
      },
      setCovered: (covered) => {
        this.player.stop()
        if (covered) this.clearLook()
        this.controls.setWorldHidden(covered)
        if (!covered) this.focusCanvas()
        this.updateAction()
      },
    }
  }

  /** Bring the controls back for a chapter that is about to begin. */
  private readyForStory(notebook: boolean): void {
    this.sceneEnded = false
    this.theoryDone = false
    this.interactionState = 'idle'
    this.hudRoot.classList.add('is-chapter2')
    this.controls.setChapterMode(!notebook)
    this.controls.setNotebookOpen(false)
    this.controls.setWorldHidden(false)
    this.soundControls.setHidden(false)
  }

  /** Set Chapter 2 up behind the black, then lift it. */
  private async enterChapter2(saved?: Chapter2Save): Promise<void> {
    if (this.story !== null || this.storyStarting || this.disposed) {
      return
    }
    this.storyStarting = true
    this.picker.dismiss()
    try {
      await loadChapter2Cast()
      // Something may have sent him back to Chapter 1 while that loaded.
      if (this.disposed || this.story !== null || !this.storyStarting) {
        return
      }
      this.readyForStory(false)
      this.chapter2 = new Chapter2(
        {
          ...this.storyHost(),
          save: (progress) => {
            this.sceneManager.saveChapter2(progress)
          },
          finish: () => this.enterChapter3(),
        },
        saved,
      )
      this.chapter2.begin(saved)
      this.sceneManager.revealNextScene()
      this.updateAction()
      this.publishDiagnostics()
    } catch (err) {
      console.error('Chapter 2 failed to start', err)
    } finally {
      this.storyStarting = false
    }
  }

  /** Set Chapter 3 up, after Chapter 2 or from the title. The screen is black by now. */
  private async enterChapter3(saved?: Chapter3Save): Promise<void> {
    if (this.chapter3 !== null || this.storyStarting || this.disposed) {
      return
    }
    this.storyStarting = true
    this.picker.dismiss()
    try {
      await loadChapter3Cast()
      if (this.disposed || !this.storyStarting) {
        return
      }
      this.teardownStory()
      this.readyForStory(true)
      const setEvidence = this.keepFile([...SCENE1_EVIDENCE, ...CARRIED])
      this.chapter3 = new Chapter3(
        {
          ...this.storyHost(),
          save: (progress) => {
            this.sceneManager.saveChapter3(progress)
          },
          setEvidence,
          finish: () => this.enterChapter4(),
        },
        saved,
      )
      this.chapter3.begin(saved)
      this.sceneManager.revealNextScene()
      this.updateAction()
      this.publishDiagnostics()
    } catch (err) {
      console.error('Chapter 3 failed to start', err)
    } finally {
      this.storyStarting = false
    }
  }

  /** Set Chapter 4 up, after Chapter 3 or from the title. The screen is black by now. */
  private async enterChapter4(saved?: Chapter4Save): Promise<void> {
    if (this.chapter4 !== null || this.storyStarting || this.disposed) {
      return
    }
    this.storyStarting = true
    this.picker.dismiss()
    try {
      await loadChapter4Cast()
      if (this.disposed || !this.storyStarting) {
        return
      }
      this.teardownStory()
      this.readyForStory(true)
      const setEvidence = this.keepFile([...SCENE1_EVIDENCE, ...CARRIED, ...CHAPTER3_EVIDENCE])
      this.chapter4 = new Chapter4(
        {
          ...this.storyHost(),
          room: this.room1a,
          save: (progress) => {
            this.sceneManager.saveChapter4(progress)
          },
          setEvidence,
          restart: () => {
            history.replaceState(null, '', window.location.pathname)
            window.location.reload()
          },
        },
        saved,
      )
      this.chapter4.begin(saved)
      this.sceneManager.revealNextScene()
      this.updateAction()
      this.publishDiagnostics()
    } catch (err) {
      console.error('Chapter 4 failed to start', err)
    } finally {
      this.storyStarting = false
    }
  }

  /** The notebook holds what a chapter starts with, and whatever has been found since. */
  private keepFile(start: readonly EvidenceDef[]): (found: readonly string[]) => void {
    this.filedBefore = this.caseFile.listIds()
    const carried = start.map(({ id }) => id)
    this.notebook.setComparing(true)
    return (found) => {
      if (this.caseFile.size === carried.length + found.length) return
      this.caseFile.restore([...carried, ...found])
      this.notebook.refresh()
    }
  }

  /** Change what is on the screen and under his feet. Meant for behind a black fade. */
  private enterPlace(place: Place, x: number, y: number, z: number, yaw: number): void {
    this.cancelSelection()
    this.talkingTo = null
    if (place.root.parent === null) this.scene.add(place.root)
    this.place.root.visible = false
    place.root.visible = true
    this.place = place
    this.daylight.setMood(place.mood, place.backdrop)
    this.player.stop()
    this.player.setSolver(place.solver)
    this.player.spawn(x, y, z, yaw)
    this.lastFootX = this.player.position.x
    this.lastFootZ = this.player.position.z
    this.iso.limit(place.furthest)
    this.setCameraView('follow')
    this.prepareCuts()
  }

  /** While the screen is still covered. */
  private prepareCuts(): void {
    this.cutaway.prepare(() => this.renderer.compile(this.scene, this.iso.camera))
  }

  private teardownStory(): void {
    this.storyStarting = false
    if (this.story === null) {
      return
    }
    this.talkingTo = null
    if (this.story.hasNotebook) {
      this.notebook.setComparing(false)
      this.caseFile.restore(this.filedBefore)
      this.notebook.refresh()
    }
    this.story.dispose()
    this.chapter2 = null
    this.chapter3 = null
    this.chapter4 = null
    this.enterPlace(this.street, this.lodge.spawn.x, this.lodge.spawn.y, this.lodge.spawn.z, this.lodge.spawnYaw)
    this.moretti.reset(this.street.solver)
    this.rosie.setStation(this.rosieMoved ? 'parlour' : 'reception')
    for (const id of this.bagged) {
      const entry = this.street.registry.get(id)
      if (entry !== undefined) entry.object.visible = false
    }
    this.hudRoot.classList.remove('is-chapter2')
    this.controls.setChapterMode(false)
  }

  /** Test hook: skip the ending fade and mount the Chapter 2 opening now. */
  startChapter2ForTest(): void {
    if (this.story !== null) {
      return
    }
    this.endOpening()
    this.titleCard?.skip()
    if (!this.sceneEnded) {
      this.completeScene()
    }
    this.sceneManager.settleFade()
    void this.enterChapter2()
  }

  // === Frame ===

  private update(delta: number, elapsed: number): void {
    if (this.pausedForScreenshot) {
      this.render()
      return
    }
    this.frameCount += 1
    this.elapsedTime = elapsed
    this.player.cameraYaw = this.iso.yaw
    const steer = this.updateMovement()
    this.walkedFor += this.player.isDriven ? delta : 0
    if (this.walkedFor > 2) this.picker.dismiss()
    if (this.walkedFor > 6) this.controls.retireHint()
    this.poseMiller()
    this.player.update(delta)
    this.updateFootsteps()
    this.audio.update(this.place.id === 'street' ? this.player.position : this.place.id === 'pier' ? OUT_THE_BACK : INDOORS)

    if (this.examineEntry !== null) {
      this.examineTimer -= delta
      if (this.examineTimer <= 0) {
        this.finishExamine()
      }
    }

    // Resolve the current walk: advance through route legs, or finish.
    if (this.interactionState === 'walking' && !this.player.isMoving) {
      const reached =
        Math.hypot(
          this.player.position.x - this.player.targetX,
          this.player.position.z - this.player.targetZ,
        ) < 0.15
      const next = reached ? this.routeQueue.shift() : undefined
      if (next !== undefined) {
        this.player.moveTo(next.x, next.z)
      } else if (this.selected !== null) {
        this.arriveAtSelected()
      } else {
        this.interactionState = 'idle'
        this.updateAction()
      }
    }

    if (this.story === null) this.checkRosieStation()

    // NPCs keep simulating while the notebook is open, so a tag already sent
    // to Moretti finishes and its dialogue can wait for the notebook to close.
    this.moretti.update(delta, this.player.position)
    const morettiEntry = this.registry.get('moretti')
    if (morettiEntry !== undefined) {
      morettiEntry.storey = this.moretti.position.y >= FIRST_FLOOR - 0.2 ? 1 : 0
    }
    if (this.place.id === 'street') this.rosie.update(delta, this.player.position)
    this.story?.update(delta, elapsed)
    this.showCast()

    if (this.story === null) this.gateTracker.update(this.player.position)
    if (!this.ambientMotionFrozen && this.place.id === 'street') {
      this.lodge.update(elapsed, delta, this.player.position)
      this.room1a.update(elapsed)
    }

    this.updateCamera(delta, steer)

    this.updateAction()
    this.render()
  }

  private updateFootsteps(): void {
    const p = this.player.position
    const moved = Math.hypot(p.x - this.lastFootX, p.z - this.lastFootZ)
    this.lastFootX = p.x
    this.lastFootZ = p.z
    if (moved <= 1e-5 || this.player.speed < 0.1) {
      return
    }
    this.footstepDistance += moved
    const stride =
      this.player.speed > PLAYER.walkSpeed * 1.3
        ? PLAYER.runStrideLength
        : PLAYER.strideLength
    while (this.footstepDistance >= stride) {
      this.footstepDistance -= stride
      emit('player:footstep', {
        position: p.clone(),
        surface: this.player.surface,
        speed: this.player.speed,
      })
    }
  }

  private checkRosieStation(): void {
    if (this.rosieMoved) {
      return
    }
    const p = this.player.position
    if (
      p.y >= FIRST_FLOOR - 0.2 &&
      p.x > ROOM_1A_X0 &&
      p.x < ROOM_1A_X1 &&
      p.z > ROOM_1A_Z0 &&
      p.z < ROOM_1A_Z1
    ) {
      this.rosieMoved = true
      this.rosie.setStation('parlour')
      const entry = this.registry.get('rosie')
      if (entry !== undefined) {
        const station = ROSIE_STATIONS.parlour
        entry.description = station.description
        entry.dialogueId = station.dialogueId
        entry.standPoint.copy(station.standPoint)
      }
    }
  }

  private render(): void {
    this.renderer.render(this.scene, this.iso.camera)
    this.publishDiagnostics()
  }

  private dialogueState(): { active: boolean; graphId: string | null; nodeId: string | null } {
    return {
      active: this.runner.isActive,
      graphId: this.runner.graphId ?? null,
      nodeId: this.runner.current?.id ?? null,
    }
  }

  private publishDiagnostics(): void {
    const gates = [...this.gateTracker.unlocked]
    const evidence = this.caseFile.listIds()
    const canvas = this.renderer.domElement
    const targetGates = this.gateTracker.total
    window.__THREE_GAME_DIAGNOSTICS__ = {
      frame: this.frameCount,
      elapsed: this.elapsedTime,
      complete: this.sceneManager.isComplete,
      completedSceneId: this.sceneManager.isComplete ? this.sceneManager.currentId : null,
      chapter: this.chapter4 !== null ? 'chapter4' : this.chapter3 !== null ? 'chapter3' : this.chapter2 !== null ? 'chapter2' : 'scene1',
      chapter3: this.chapter3?.debugState() ?? null,
      chapter4: this.chapter4?.debugState() ?? null,
      chapter2: this.chapter2 === null ? null : {
        ...this.chapter2.debugState(),
        selectedId: this.selected?.id ?? null,
        interactionState: this.interactionState,
        dialogue: this.dialogueState(),
      },
      score: gates.length,
      targetScore: targetGates,
      player: {
        position: {
          x: this.player.position.x,
          y: this.player.position.y,
          z: this.player.position.z,
        },
        speed: this.player.speed,
        surface: this.player.surface,
      },
      storey: this.cutaway.currentStorey,
      focusedId: this.selected?.id ?? null,
      interactionState: this.interactionState,
      inRange: this.interactionState === 'inRange',
      evidence,
      filedCount: evidence.length,
      gates,
      gateCount: gates.length,
      targetGateCount: targetGates,
      bagged: [...this.bagged],
      rosieStation: this.rosie.station,
      morettiState: this.moretti.state,
      dialogue: this.dialogueState(),
      notebookOpen: this.notebook.isOpen,
      audioUnlocked: this.audio.unlocked,
      renderer: {
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
      },
      canvas: {
        clientWidth: canvas.clientWidth,
        clientHeight: canvas.clientHeight,
        width: canvas.width,
        height: canvas.height,
        dpr: window.devicePixelRatio,
      },
    }
  }

  /** The loading screen has gone, so the opening can be seen. */
  startOpening(): void {
    this.opening?.start()
  }

  /** The opening words, then the title card coming up on the same black. */
  private mountOpening(): void {
    document.body.classList.add('is-opening')
    const opening = new Cards(document.body, 'Opening', OPENING, () => {
      this.opening = null
      document.body.classList.remove('is-opening')
      this.titleCard = new TitleCard(document.body)
      opening.el.classList.add('is-leaving')
      // The title card is solid black by now, and takes over from here.
      gsap.delayedCall(0.45, () => opening.el.remove())
    })
    this.opening = opening
  }

  /** Straight past the opening words, with no title card after them. */
  private endOpening(): void {
    document.body.classList.remove('is-opening')
    this.opening?.dispose()
    this.opening = null
    document.querySelector('.cards.is-leaving')?.remove()
  }

  /** Test hook: skip the opening title card immediately. */
  skipTitleCard(): void {
    this.endOpening()
    this.titleCard?.skip()
    this.picker.dismiss()
  }

  /** Test hook: settle the opening title card immediately. */
  settleTitleCard(): void {
    this.endOpening()
    this.titleCard?.settle()
  }

  /** Re-seed deterministic visual randomness. */
  seed(value: number): void {
    this.rng = createSeededRandom(value)
    this.lodge.setFlickerPhase(this.rng() * 10)
  }

  /** Jump to the wide dollhouse view, or back to following Miller. */
  setCameraView(view: 'overview' | 'follow'): void {
    const aspect = window.innerWidth / window.innerHeight
    this.closeUp = null
    this.iso.setView(
      view === 'overview'
        ? { ...LODGE_OVERVIEW, distance: Math.min(42, LODGE_OVERVIEW.distance * Math.max(1, 0.72 / aspect)) }
        : {
            azimuth: this.player.facing + Math.PI,
            polar: Math.PI * 0.4,
            distance: 4.4 * Math.min(1.35, Math.max(1, 0.72 / aspect)),
          },
    )
    this.updateCamera(1, 0)
  }

  /** `?start=1a` opens the game inside Room 1A. */
  startInRoom1A(): void {
    this.skipTitleCard()
    this.player.spawn(4.55, FIRST_FLOOR, 3.6, Math.PI)
    this.lastFootX = this.player.position.x
    this.lastFootZ = this.player.position.z
    this.setCameraView('follow')
  }

  /** Put the game into a deterministic state for a baseline capture. */
  setState(name: string): void {
    if (name !== 'active-play' && name !== 'complete') {
      return
    }
    this.pendingBagDialogue = null
    this.endOpening()
    this.titleCard?.skip()
    this.player.stop()
    this.cancelPendingAction()
    this.cancelSelection()
    this.routeQueue = []
    if (this.notebook.isOpen) {
      this.closeNotebook()
    }
    this.teardownStory()
    if (this.runner.isActive) {
      this.runner.cancel()
    }
    if (name === 'complete') {
      this.completeScene()
      this.sceneManager.settleFade()
      this.publishDiagnostics()
      return
    }
    const spawn = this.lodge.spawn
    this.player.spawn(spawn.x, spawn.y, spawn.z, this.lodge.spawnYaw)
    this.lastFootX = this.player.position.x
    this.lastFootZ = this.player.position.z
    this.footstepDistance = 0
    this.sceneEnded = false
    this.theoryDone = false
    this.examinedProps.clear()
    this.sceneManager.resetBaseline()
    this.interactionState = 'idle'
    this.controls.setWorldHidden(false)
    this.controls.setNotebookOpen(false)
    this.soundControls.setHidden(false)
    this.updateAction()
    this.publishDiagnostics()
  }

  /** Freeze simulation updates while the loop keeps rendering the current frame. */
  setPausedForScreenshot(paused: boolean): void {
    this.pausedForScreenshot = paused
    if (paused) {
      this.render()
    }
  }

  /** Freeze ambient and idle visual motion for a stable capture. */
  setReducedMotion(enabled: boolean): void {
    this.ambientMotionFrozen = enabled
  }

  /** Hide any debug UI (for example lil-gui) before a capture. */
  hideDebugUi(hidden: boolean): void {
    document.documentElement.classList.toggle('debug-ui-hidden', hidden)
    const nodes = document.querySelectorAll<HTMLElement>('.lil-gui, [data-debug-ui], #debug-ui')
    for (const node of nodes) {
      if (hidden) {
        if (node.dataset.debugUiPreviousDisplay === undefined) {
          node.dataset.debugUiPreviousDisplay = node.style.display
        }
        node.style.display = 'none'
      } else {
        node.style.display = node.dataset.debugUiPreviousDisplay ?? ''
        delete node.dataset.debugUiPreviousDisplay
      }
    }
  }

  /** Install the deterministic hook set used by templates and baselines. */
  installTestHooks(): void {
    window.__THREE_GAME_TEST_HOOKS__ = {
      seed: (value) => {
        this.seed(value)
      },
      setState: (name) => {
        this.setState(name)
      },
      setPausedForScreenshot: (paused) => {
        this.setPausedForScreenshot(paused)
      },
      setReducedMotion: (enabled) => {
        this.setReducedMotion(enabled)
      },
      hideDebugUi: (hidden) => {
        this.hideDebugUi(hidden)
      },
      skipTitleCard: () => {
        this.skipTitleCard()
      },
      settleTitleCard: () => {
        this.settleTitleCard()
      },
      setCameraView: (view) => {
        this.setCameraView(view)
      },
      startChapter2: () => {
        this.startChapter2ForTest()
      },
    }
  }

  /** Dev hook: project a world point to screen coords for click testing. */
  debugProject(x: number, y: number, z: number): { x: number; y: number } {
    this.iso.camera.updateMatrixWorld()
    const v = new THREE.Vector3(x, y, z).project(this.iso.camera)
    const rect = this.renderer.domElement.getBoundingClientRect()
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
    }
  }

  /** Tear down UI, input and audio. Used on reload in tests. */
  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    this.loop.stop()
    window.removeEventListener('resize', this.handleResize)
    window.removeEventListener('keydown', this.handleKeyDown)
    window.removeEventListener('pointerdown', this.handleAudioGesture, true)
    window.removeEventListener('keydown', this.handleAudioGesture, true)
    this.pointer.dispose()
    this.move.dispose()
    this.daylight.dispose()
    this.teardownStory()
    for (const off of this.unsubscribes) {
      off()
    }
    this.unsubscribes.length = 0
    this.gateTracker.dispose()
    this.panel.dispose()
    this.notebook.dispose()
    this.hud.dispose()
    this.soundControls.dispose()
    this.controls.dispose()
    this.sceneManager.dispose()
    this.opening?.dispose()
    this.titleCard?.dispose()
    this.picker.dispose()
    this.moretti.onBagged = undefined
    this.audio.dispose()
    document.documentElement.classList.remove('debug-ui-hidden')
    this.hudRoot.remove()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
