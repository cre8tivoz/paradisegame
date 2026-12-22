import { expect, test, type Page } from '@playwright/test'
import { waitForAudioUnlock } from './audio-device.ts'

interface Diagnostics {
  frame: number
  elapsed: number
  complete: boolean
  completedSceneId: string | null
  chapter: 'scene1' | 'chapter2'
  chapter2: {
    active: boolean
    stage: 0 | 1 | 2
    introDone: boolean
    openingDone: boolean
    recordOpen: boolean
    selectedId: string | null
    interactionState: string
    dialogue: { active: boolean; graphId: string | null; nodeId: string | null }
  } | null
  score: number
  targetScore: number
  player: { position: { x: number; y: number; z: number }; speed: number; surface: string }
  storey: number
  focusedId: string | null
  interactionState: string
  inRange: boolean
  evidence: string[]
  filedCount: number
  gates: string[]
  gateCount: number
  targetGateCount: number
  bagged: string[]
  rosieStation: string
  morettiState: string
  dialogue: { active: boolean; graphId: string | null; nodeId: string | null }
  notebookOpen: boolean
  audioUnlocked: boolean
}

interface WindowWithExtras extends Window {
  __lodge?: { project: (x: number, y: number, z: number) => { x: number; y: number } }
  __GAME__?: any
  __saveWrites?: string[]
}

const CATALOGUE = [
  'needle',
  'temple',
  'sling',
  'frame',
  'sill',
  'note',
  'lighter',
  'diary',
  'gate',
  'hammer',
] as const

const EVIDENCE = [
  {
    id: 'needle',
    objectId: '1a.needle',
    look: 'Syringe in the crook of her arm.',
    examine: 'One puncture. Nothing under it. No history.',
  },
  {
    id: 'temple',
    objectId: '1a.temple',
    look: 'Her head, turned toward the window.',
    examine: 'Blunt trauma, left temple, under the hair.',
  },
  {
    id: 'sling',
    objectId: '1a.sling',
    look: 'Rubber tie around her upper arm.',
    examine:
      "The tie's neat. Even tension, tucked under itself. Nobody does that one-handed with their teeth, and nobody leaves it tight after they've found the vein.",
  },
  {
    id: 'frame',
    objectId: '1a.frame',
    look: 'Photo frame angled at the bed.',
    examine:
      'Crystal and a man, black shirt, ponytail. Dust ring shows it lay face down for weeks.',
  },
  {
    id: 'sill',
    objectId: '1a.sill',
    look: "Sash window, open a hand's width.",
    examine: 'Faint partial, toe pointing out.',
  },
  {
    id: 'note',
    objectId: '1a.note',
    look: 'A torn note on the dresser.',
    examine: "A torn note. Fly out April 6th! Can't wait!",
  },
  {
    id: 'lighter',
    objectId: '1a.lighter',
    look: 'Cigarette lighter, crystals in the case.',
    examine: "Mahoney's Bar on the base.",
  },
  {
    id: 'diary',
    objectId: 'lodge.diary',
    look: 'Notebook on the parlour table.',
    examine: 'meeting M for lunch - mahoneys 3pm Tuesday',
  },
  {
    id: 'gate',
    objectId: 'yard.gate',
    look: 'The back gate, standing open.',
    examine: 'The bolt is drawn back. It was opened from the inside.',
  },
  {
    id: 'hammer',
    objectId: 'yard.hammer',
    look: 'Hammer leaning by the shed.',
    examine: 'Blood on the handle. More on the head.',
  },
] as const

const ROSIE_RECEPTION_LOOK = 'Rosie in her infamous cardigan, glasses pushed up.'
const ROSIE_PARLOUR_LOOK = "She's at the window now. Cigarette going."
const ASHTRAY_LOOK = 'A glass ashtray on the reception desk.'
const STAIRS_LOOK = 'External stairs down to the yard.'
const MORETTI_LOOK = 'Constable Moretti, your offsider.'

const SCENERY_LOOK = {
  'lodge.commodore': 'A beige 1993 Holden Commodore, unmarked.',
  'lodge.desk': 'The reception desk.',
  'lodge.phone': 'The pay phone. The handset smells of stale smoke.',
  'lodge.parlour-table': 'A table in the parlour.',
  'lodge.tv': 'An old CRT television.',
  'lodge.lamp': 'A standard lamp.',
  'kitchen.sink': 'A chipped enamel sink. The tap drips.',
  'kitchen.stove': 'An old electric stove, cold.',
  'kitchen.table': 'A kitchen table, wiped clean.',
  'kitchen.fridge': 'A small fridge, humming.',
  'yard.shed': 'A chicken shed at the foot of the stairs.',
  'yard.hoist': 'A Hills hoist, arms bare.',
} as const

const FOLEY_IDS = [
  '1a.sash',
  '1a.sill',
  '1a.wardrobe',
  '1a.drawer',
  '1a.magazines',
  '1a.note',
  '1a.map',
  '1a.frame',
  '1a.lighter',
  'lodge.diary',
  'lodge.ashtray',
] as const

const LOOK_ONLY_IDS = [
  '1a.sash',
  '1a.wardrobe',
  '1a.drawer',
  '1a.magazines',
  '1a.map',
  'lodge.desk',
  'lodge.ashtray',
  'lodge.phone',
  'lodge.parlour-table',
  'lodge.tv',
  'lodge.lamp',
  'lodge.commodore',
  'kitchen.sink',
  'kitchen.stove',
  'kitchen.table',
  'kitchen.fridge',
  'yard.shed',
  'yard.hoist',
] as const

const SAVE_KEY = 'paradise-lodge.save'
const EXPECTED_SAVE = {
  version: 1,
  current: 'scene1',
  completed: ['scene1'],
  evidence: [...CATALOGUE],
} as const
const EXPECTED_SAVE_JSON = JSON.stringify(EXPECTED_SAVE)

const THEORISE_CHAIN = [
  'cause',
  'temple',
  'hands',
  'two',
  'tidy',
  'staged',
  'window',
  'sill',
  'route',
  'hammer',
  'clever',
  'forensics',
  'sir',
] as const

// Gates unlock in walk order: the yard comes before Rosie's diary nudge.
const ALL_GATES = [
  'entry',
  'body',
  'room',
  'lighter',
  'stairs',
  'gate',
  'hammer',
  'rosie',
  'diary',
] as const

// Evidence is examined in walk order, which is not catalogue order: the gate
// and the hammer are examined in the yard before the diary in the parlour.
const FILED_ORDER = [
  'needle',
  'temple',
  'sling',
  'frame',
  'sill',
  'note',
  'lighter',
  'gate',
  'hammer',
  'diary',
] as const

function expectArrived(walk: any, targetX: number, targetZ: number) {
  expect(walk.ok, JSON.stringify(walk)).toBe(true)
  expect(walk.state, JSON.stringify(walk)).toBe('idle')
  expect(Math.hypot(walk.x - walk.floorX, walk.z - walk.floorZ), JSON.stringify(walk)).toBeLessThan(0.4)
  expect(Math.hypot(walk.x - targetX, walk.z - targetZ), JSON.stringify(walk)).toBeLessThan(1.1)
}

async function getDiagnostics(page: Page): Promise<Diagnostics> {
  return page.evaluate(() => {
    const win = window as unknown as { __THREE_GAME_DIAGNOSTICS__?: Diagnostics }
    if (!win.__THREE_GAME_DIAGNOSTICS__) throw new Error('diagnostics not ready')
    return win.__THREE_GAME_DIAGNOSTICS__
  })
}

async function stopAndPrepare(page: Page): Promise<void> {
  await page.evaluate(() => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    if (!g) throw new Error('missing game')
    g.loop.stop()
    g.renderer.render = () => {}
    if (typeof g.__testElapsed !== 'number') g.__testElapsed = 0
  })
}

async function tick(page: Page, count = 1): Promise<void> {
  await page.evaluate((count) => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    if (!g) throw new Error('missing game')
    let elapsed = typeof g.__testElapsed === 'number' ? g.__testElapsed : 0
    for (let i = 0; i < count; i += 1) {
      elapsed += 0.05
      g.update(0.05, elapsed)
    }
    g.__testElapsed = elapsed
  }, count)
}

async function pressKey(page: Page, key: string): Promise<void> {
  await page.keyboard.press(key)
  await tick(page, 1)
}

type StepMode = 'notWalking' | 'examineDone' | 'baggedDialogue' | 'closed'

async function stepUntil(page: Page, mode: StepMode, arg: string | null = null, maxSteps = 12000) {
  return page.evaluate(({ mode, arg, maxSteps }) => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    if (!g) throw new Error('missing game')
    let elapsed = typeof g.__testElapsed === 'number' ? g.__testElapsed : 0
    const done = (): boolean => {
      switch (mode) {
        case 'notWalking':
          return g.interactionState !== 'walking'
        case 'examineDone':
          return g.interactionState !== 'acting'
        case 'baggedDialogue':
          return typeof arg === 'string' && g.bagged.has(arg) && g.runner.isActive
        case 'closed':
          return !g.runner.isActive
        default:
          throw new Error(`unknown step mode ${mode}`)
      }
    }
    let steps = 0
    while (steps < maxSteps && !done()) {
      elapsed += 0.05
      g.update(0.05, elapsed)
      steps += 1
    }
    g.__testElapsed = elapsed
    return {
      ok: steps < maxSteps,
      steps,
      state: g.interactionState as string,
      focusedId: (g.selected?.id ?? null) as string | null,
      x: g.player.position.x as number,
      y: g.player.position.y as number,
      z: g.player.position.z as number,
    }
  }, { mode, arg, maxSteps })
}

async function findClickPoint(page: Page, id: string) {
  return page.evaluate((id) => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    if (!g) return { ok: false as const, reason: 'missing-game' }
    if (!win.__lodge) return { ok: false as const, reason: 'missing-project' }
    const entry = g.registry.get(id)
    if (!entry) return { ok: false as const, reason: 'missing-entry' }
    if (!entry.active || !g.registry.isVisibleChain(entry.proxy)) {
      return { ok: false as const, reason: 'entry-inactive-or-hidden' }
    }
    entry.proxy.updateWorldMatrix(true, false)
    g.tmpBox.setFromObject(entry.proxy)
    const wx = (g.tmpBox.min.x + g.tmpBox.max.x) / 2
    const wy = (g.tmpBox.min.y + g.tmpBox.max.y) / 2
    const wz = (g.tmpBox.min.z + g.tmpBox.max.z) / 2
    const p = win.__lodge.project(wx, wy, wz)
    const offsets: Array<[number, number]> = [[0, 0]]
    for (let r = 4; r <= 180; r += 4) {
      for (let i = 0; i < 16; i += 1) {
        const angle = (i * Math.PI * 2) / 16
        offsets.push([Math.cos(angle) * r, Math.sin(angle) * r])
      }
    }
    for (const [ox, oy] of offsets) {
      const cx = Math.round(p.x + ox)
      const cy = Math.round(p.y + oy)
      if (cx < 1 || cy < 1 || cx > window.innerWidth - 1 || cy > window.innerHeight - 1) continue
      if (g.pickEntryAt(cx, cy)?.id !== id) continue
      // The walking zone hands quick taps on to the scene, so a thing under it
      // can still be tapped. The click below has to select it either way.
      const top = document.elementFromPoint(cx, cy)
      if (top?.id !== 'game-canvas' && !top?.classList.contains('move-zone')) continue
      return { ok: true as const, x: cx, y: cy }
    }
    return {
      ok: false as const,
      reason: 'no-pixel',
      screenX: p.x,
      screenY: p.y,
      state: g.interactionState,
      focusedId: g.selected?.id ?? null,
    }
  }, id)
}

async function clickTarget(page: Page, id: string) {
  let point = await findClickPoint(page, id)
  // Narrow portrait screens crop the far side of the yard. Tap the touch
  // zoom-out button (a real control a phone player uses) until the target is
  // on screen and pickable.
  for (let attempt = 0; !point.ok && attempt < 4; attempt += 1) {
    const zoomOut = page.locator('#zoom-out')
    if (!(await zoomOut.isVisible().catch(() => false))) break
    await zoomOut.click()
    point = await findClickPoint(page, id)
  }
  expect(point.ok, `click point for ${id}: ${JSON.stringify(point)}`).toBe(true)
  if (!point.ok) throw new Error(`No click point for ${id}`)

  await page.mouse.click(point.x, point.y)
  const clicked = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    return {
      selected: (g.selected?.id ?? null) as string | null,
      state: g.interactionState as string,
    }
  })
  expect(clicked.selected, `click selected ${id}: ${JSON.stringify(clicked)}`).toBe(id)

  const walk = await stepUntil(page, 'notWalking')
  expect(walk.ok, `walk to ${id}: ${JSON.stringify(walk)}`).toBe(true)
  expect(walk.state, `arrive at ${id}: ${JSON.stringify(walk)}`).toBe('inRange')
  expect(walk.focusedId, `focused after arriving at ${id}`).toBe(id)
  return walk
}

async function floorClick(page: Page, x: number, z: number) {
  const point = await page.evaluate(({ x, z }) => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    if (!g) return { ok: false as const, reason: 'missing-game' }
    if (!win.__lodge) return { ok: false as const, reason: 'missing-project' }
    const playerY = g.player.position.y as number
    let top: number | null = null
    for (const region of g.floors as Array<{ box: any }>) {
      const box = region.box
      if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) continue
      const floorY = box.max.y as number
      // Mirror pickFloorAt: the lower floor and yard are clickable from the
      // upper floor and deck so a click can route down the stairs.
      if (floorY < playerY - 4.2 || floorY > playerY + 2) continue
      if (top === null || floorY > top) top = floorY
    }
    if (top === null) {
      return { ok: false as const, reason: 'no-floor-in-band', playerY, x, z }
    }
    const p = win.__lodge.project(x, top, z)
    const offsets: Array<[number, number]> = [[0, 0]]
    for (let r = 2; r <= 120; r += 2) {
      for (let i = 0; i < 16; i += 1) {
        const angle = (i * Math.PI * 2) / 16
        offsets.push([Math.cos(angle) * r, Math.sin(angle) * r])
      }
    }
    for (const [ox, oy] of offsets) {
      const cx = Math.round(p.x + ox)
      const cy = Math.round(p.y + oy)
      if (cx < 1 || cy < 1 || cx > window.innerWidth - 1 || cy > window.innerHeight - 1) continue
      if (g.pickEntryAt(cx, cy) !== undefined) continue
      const floor = g.pickFloorAt(cx, cy)
      if (floor === null) continue
      if (Math.abs(floor.y - top) > 0.1) continue
      if (Math.hypot(floor.x - x, floor.z - z) > 1.0) continue
      return {
        ok: true as const,
        x: cx,
        y: cy,
        floorX: floor.x as number,
        floorZ: floor.z as number,
        floorY: floor.y as number,
      }
    }
    return {
      ok: false as const,
      reason: 'no-clear-floor-click',
      screenX: p.x,
      screenY: p.y,
      playerY,
      x,
      z,
    }
  }, { x, z })
  expect(point.ok, `floor click (${x}, ${z}): ${JSON.stringify(point)}`).toBe(true)
  if (!point.ok) throw new Error(`No floor click point for (${x}, ${z})`)

  await page.mouse.click(point.x, point.y)
  const clicked = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    return {
      selected: (g.selected?.id ?? null) as string | null,
      state: g.interactionState as string,
    }
  })
  expect(clicked.state, `floor click starts walk (${x}, ${z}): ${JSON.stringify(clicked)}`).toBe('walking')
  expect(clicked.selected, `floor click clears selection (${x}, ${z})`).toBeNull()

  const walk = await stepUntil(page, 'notWalking')
  return {
    ...walk,
    floorX: point.floorX,
    floorZ: point.floorZ,
    floorY: point.floorY,
    targetX: x,
    targetZ: z,
    screenX: point.x,
    screenY: point.y,
  }
}

async function expectLookLine(page: Page, text: string, examine = false) {
  const line = page.locator('#look-line')
  await expect(line).toHaveClass(/is-visible/)
  await expect(line).toHaveText(text)
  if (examine) {
    await expect(line).toHaveClass(/is-examine/)
  } else {
    await expect(line).not.toHaveClass(/is-examine/)
  }
}

async function expectActionLabel(page: Page, label: string) {
  const button = page.locator('#action-button')
  await expect(button).toBeVisible()
  await expect(button).toHaveText(label)
}

async function expectDialogueOpen(page: Page, graphId: string, nodeId: string) {
  const d = await getDiagnostics(page)
  expect(d.dialogue).toEqual({ active: true, graphId, nodeId })
  const panel = page.locator('.dialogue')
  await expect(panel).toHaveClass(/is-open/)
  await expect(panel).toHaveAttribute('aria-hidden', 'false')
  await expect(page.locator('#notebook-button')).toBeHidden()
  await expect(page.locator('#action-button')).toBeHidden()
}

async function expectDialogueNode(page: Page, nodeId: string) {
  const d = await getDiagnostics(page)
  expect(d.dialogue.active).toBe(true)
  expect(d.dialogue.nodeId).toBe(nodeId)
  await expect(page.locator('.dialogue')).toHaveClass(/is-open/)
  await expect(page.locator('.dialogue')).toHaveAttribute('aria-hidden', 'false')
}

async function expectDialogueClosed(page: Page) {
  const d = await getDiagnostics(page)
  expect(d.dialogue).toEqual({ active: false, graphId: null, nodeId: null })
  const panel = page.locator('.dialogue')
  await expect(panel).not.toHaveClass(/is-open/)
  await expect(panel).toHaveAttribute('aria-hidden', 'true')
  await expect(page.locator('#notebook-button')).toBeVisible()
}

async function expectPrimaryGates(page: Page) {
  const gates = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    return [...g.gateTracker.unlocked] as string[]
  })
  expect(gates).toEqual(['entry', 'body', 'room', 'lighter'])
}

async function expectAllGates(page: Page) {
  const gates = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    return [...g.gateTracker.unlocked] as string[]
  })
  expect(gates).toEqual([...ALL_GATES])
}

async function installEventLog(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const url = '/src/core/events.ts'
    const events = (await import(/* @vite-ignore */ url)) as {
      on: (name: string, handler: (payload: any) => void) => () => void
    }
    const win = window as WindowWithExtras & { __events?: Array<{ name: string; payload: any }> }
    const log: Array<{ name: string; payload: any }> = []
    win.__events = log
    const names = [
      'look:enter',
      'look:exit',
      'examine:start',
      'examine:complete',
      'tag:requested',
      'tag:bagged',
      'evidence:filed',
      'dialogue:start',
      'dialogue:choice',
      'dialogue:end',
      'gate:unlocked',
      'scene:complete',
    ] as const
    for (const name of names) {
      events.on(name, (payload: any) => log.push({ name, payload }))
    }
  })
}

async function eventPayloads(page: Page, name: string): Promise<any[]> {
  return page.evaluate((name) => {
    const win = window as WindowWithExtras & { __events?: Array<{ name: string; payload: any }> }
    return (win.__events ?? []).filter((entry) => entry.name === name).map((entry) => entry.payload)
  }, name)
}

async function expectLookOnlyScenery(
  page: Page,
  id: string,
  look: string,
  expected: { evidence: readonly string[]; gates: readonly string[]; bagged: readonly string[] },
) {
  await clickTarget(page, id)
  await expectLookLine(page, look)
  await expectActionLabel(page, 'Look')
  expect((await eventPayloads(page, 'look:enter')).filter((payload) => payload.objectId === id)).toEqual([
    { objectId: id },
  ])
  await pressKey(page, 'e')
  const d = await getDiagnostics(page)
  expect(d.focusedId).toBe(id)
  expect(d.evidence).toEqual([...expected.evidence])
  expect(d.gates).toEqual([...expected.gates])
  expect(d.bagged).toEqual([...expected.bagged])
  await expectLookLine(page, look)
  expect((await eventPayloads(page, 'look:enter')).filter((payload) => payload.objectId === id)).toHaveLength(1)
}

test('Scene 1: real-input case flow, ending, save and reload', async ({ page }) => {
  test.setTimeout(240_000)

  const errors: string[] = []
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`)
  })
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return
    const text = msg.text()
    if (text.includes('favicon.ico')) return
    errors.push(`console: ${text}`)
  })

  // Clean save at start. Reload once so the app boots with no stored save.
  await page.goto('/')
  // The loading screen goes once the game is running.
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  await expect(page.locator('#game-canvas')).toBeVisible()
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10)
  await page.evaluate((key) => localStorage.removeItem(key), SAVE_KEY)
  await page.reload()
  await expect(page.locator('#game-canvas')).toBeVisible()
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10)
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__?.skipTitleCard?.())
  // These tests click projected world points, so they run in the wide view.
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__?.setCameraView?.('overview'))
  await expect(page.locator('.title-card')).toHaveCount(0)
  await stopAndPrepare(page)
  await installEventLog(page)

  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()
  const initial = await getDiagnostics(page)
  expect(initial.frame).toBeGreaterThan(10)
  expect(initial.complete).toBe(false)
  expect(initial.completedSceneId).toBeNull()
  expect(initial.evidence).toEqual([])
  expect(initial.filedCount).toBe(0)
  expect(initial.gates).toEqual([])
  expect(initial.gateCount).toBe(0)
  expect(initial.targetGateCount).toBe(9)
  expect(initial.score).toBe(0)
  expect(initial.targetScore).toBe(9)
  expect(initial.bagged).toEqual([])
  expect(initial.inRange).toBe(false)
  expect(initial.focusedId).toBeNull()
  expect(initial.morettiState).toBe('waiting')
  expect(initial.rosieStation).toBe('reception')
  expect(typeof initial.elapsed).toBe('number')
  expect(initial.player.surface.length).toBeGreaterThan(0)
  expect(initial.audioUnlocked).toBe(false)
  expect(initial.dialogue).toEqual({ active: false, graphId: null, nodeId: null })
  expect(initial.notebookOpen).toBe(false)
  await expect(page.locator('#notebook-button')).toBeVisible()
  await expect(page.locator('.scene-fade')).not.toHaveClass(/is-out/)

  // Every Phase 3 look-only object is registered with a plain look line and
  // has no evidence, examine text, or tag flag. Foley object names exist too.
  const registryAudit = await page.evaluate(({ foleyIds, lookOnlyIds, sceneryLook }) => {
    const g = (window as WindowWithExtras).__GAME__
    const wrongScenery = Object.entries(sceneryLook as Record<string, string>)
      .filter(([id, description]) => g.registry.get(id)?.description !== description)
      .map(([id]) => id)
    return {
      missingFoley: (foleyIds as string[]).filter((id) => g.registry.get(id) === undefined),
      badLookOnly: (lookOnlyIds as string[]).filter((id) => {
        const entry = g.registry.get(id)
        return (
          entry === undefined ||
          typeof entry.description !== 'string' ||
          entry.description.trim().length === 0 ||
          entry.evidenceId !== undefined ||
          entry.examine !== undefined ||
          entry.taggable === true
        )
      }),
      wrongScenery,
    }
  }, {
    foleyIds: [...FOLEY_IDS],
    lookOnlyIds: [...LOOK_ONLY_IDS],
    sceneryLook: { ...SCENERY_LOOK, 'lodge.ashtray': ASHTRAY_LOOK },
  })
  expect(registryAudit.missingFoley).toEqual([])
  expect(registryAudit.badLookOnly).toEqual([])
  expect(registryAudit.wrongScenery).toEqual([])

  // Look-only street scenery: files nothing and opens no gate.
  await expectLookOnlyScenery(page, 'lodge.commodore', SCENERY_LOOK['lodge.commodore'], {
    evidence: [],
    gates: [],
    bagged: [],
  })
  let walk = await floorClick(page, 0, -2)
  expectArrived(walk, 0, -2)

  // Step 0: enter the hall and open gate entry.
  walk = await floorClick(page, 0, 3)
  expectArrived(walk, 0, 3)
  expect(Math.abs(walk.y)).toBeLessThan(0.2)
  let d = await getDiagnostics(page)
  expect(d.evidence).toEqual([])
  expect(d.gates).toEqual(['entry'])
  expect(d.gateCount).toBe(1)
  expect(d.score).toBe(1)
  expect(d.score).toBe(d.gateCount)
  expect(d.targetScore).toBe(9)
  expect(d.targetGateCount).toBe(9)
  expect(d.storey).toBe(0)
  expect(d.completedSceneId).toBeNull()

  // Step 1: Rosie at reception starts rosie.reception. It closes cleanly with
  // Esc, F, and Space.
  await clickTarget(page, 'rosie')
  expect(d = await getDiagnostics(page)).toMatchObject({
    focusedId: 'rosie',
    interactionState: 'inRange',
    rosieStation: 'reception',
  })
  await expectLookLine(page, ROSIE_RECEPTION_LOOK)
  await expectActionLabel(page, 'Talk')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'rosie.reception', 'found')
  await expect(page.locator('.dialogue-speaker')).toHaveText('Rosie')
  await expect(page.locator('.dialogue-line')).toHaveText(
    "I found her, Detective. She was one of my long termers. Come find me when you're done.",
  )
  await pressKey(page, 'Escape')
  await expectDialogueClosed(page)
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.runner.lastEndReason)).toBe('cancel')
  d = await getDiagnostics(page)
  expect(d.interactionState).toBe('idle')
  expect(d.evidence).toEqual([])
  expect(d.gates).toEqual(['entry'])
  expect(d.rosieStation).toBe('reception')

  await clickTarget(page, 'rosie')
  await expectActionLabel(page, 'Talk')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'rosie.reception', 'found')
  await pressKey(page, '1')
  await expectDialogueNode(page, 'what')
  await expect(page.locator('.dialogue-line')).toHaveText(
    "She's upstairs. 1A. I haven't touched anything.",
  )
  await pressKey(page, 'f')
  await expectDialogueNode(page, 'parlour')
  await pressKey(page, 'f')
  await expectDialogueNode(page, 'done')
  await pressKey(page, 'f')
  await expectDialogueClosed(page)
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.runner.lastEndReason)).toBe('advance')
  d = await getDiagnostics(page)
  expect(d.evidence).toEqual([])
  expect(d.gates).toEqual(['entry'])
  expect(d.rosieStation).toBe('reception')

  await clickTarget(page, 'rosie')
  await expectActionLabel(page, 'Talk')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'rosie.reception', 'found')
  await pressKey(page, '1')
  await expectDialogueNode(page, 'what')
  await pressKey(page, 'Space')
  await expectDialogueNode(page, 'parlour')
  await pressKey(page, 'Space')
  await expectDialogueNode(page, 'done')
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)
  d = await getDiagnostics(page)
  expect(d.evidence).toEqual([])
  expect(d.gates).toEqual(['entry'])
  expect(d.rosieStation).toBe('reception')

  // Look-only reception scenery: ashtray, desk, and phone file nothing and
  // open no gate.
  const entryState = { evidence: [], gates: ['entry'], bagged: [] }
  await expectLookOnlyScenery(page, 'lodge.ashtray', ASHTRAY_LOOK, entryState)
  await expectLookOnlyScenery(page, 'lodge.desk', SCENERY_LOOK['lodge.desk'], entryState)
  await expectLookOnlyScenery(page, 'lodge.phone', SCENERY_LOOK['lodge.phone'], entryState)

  // Walk back to the hall, up the main stairs and into Room 1A.
  walk = await floorClick(page, 0, 3)
  expectArrived(walk, 0, 3)
  for (const [x, z] of [
    [-1, 4.8],
    [-1, 7.5],
    [-1, 10],
    [0.4, 10],
    [1.2, 3.97],
    [4.5, 3.5],
  ] as const) {
    walk = await floorClick(page, x, z)
    expectArrived(walk, x, z)
    if (x === -1 && z === 7.5) expect(walk.y).toBeGreaterThan(0.8)
    if (x === -1 && z === 10) expect(walk.y).toBeGreaterThan(3.1)
  }
  d = await getDiagnostics(page)
  expect(d.storey).toBe(1)
  expect(d.player.position.y).toBeGreaterThan(3.2)
  expect(d.rosieStation).toBe('parlour')
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.rosieMoved)).toBe(true)

  // Crystal herself: an examine beat that files no evidence.
  await clickTarget(page, '1a.body')
  await expectLookLine(page, 'Crystal, on the bed.')
  await expectActionLabel(page, 'Examine')
  await pressKey(page, 'e')
  d = await getDiagnostics(page)
  expect(d.interactionState).toBe('acting')
  await pressKey(page, 'e')
  const bodyExamine = await stepUntil(page, 'examineDone')
  expect(bodyExamine.ok, `examine body: ${JSON.stringify(bodyExamine)}`).toBe(true)
  expect(bodyExamine.state).toBe('inRange')
  d = await getDiagnostics(page)
  expect(d.evidence).toEqual([])
  expect(d.filedCount).toBe(0)
  expect(d.gates).toEqual(['entry'])
  await expectLookLine(page, 'Crystal. On her back, left arm out, head turned to the window.', true)
  await expectActionLabel(page, 'Look')

  // Step 3: Room 1A clues in catalogue order. Each clue files once.
  const expectedGatesByIndex = [
    ['entry'],
    ['entry', 'body'],
    ['entry', 'body'],
    ['entry', 'body'],
    ['entry', 'body'],
    ['entry', 'body', 'room'],
    ['entry', 'body', 'room', 'lighter'],
  ]
  for (let i = 0; i < 7; i += 1) {
    const clue = EVIDENCE[i]!
    await clickTarget(page, clue.objectId)
    await expectLookLine(page, clue.look)
    await expectActionLabel(page, 'Examine')
    await expect(page.locator('#notebook-button')).toBeVisible()
    expect(
      (await eventPayloads(page, 'look:enter')).filter((payload) => payload.objectId === clue.objectId),
    ).toEqual([{ objectId: clue.objectId }])

    await pressKey(page, 'e')
    d = await getDiagnostics(page)
    expect(d.interactionState).toBe('acting')
    expect(d.evidence).not.toContain(clue.id)
    await pressKey(page, 'e')
    const examine = await stepUntil(page, 'examineDone')
    expect(examine.ok, `examine ${clue.id}: ${JSON.stringify(examine)}`).toBe(true)
    expect(examine.state).toBe('inRange')
    expect(examine.focusedId).toBe(clue.objectId)

    const expectedEvidence = EVIDENCE.slice(0, i + 1).map((entry) => entry.id)
    d = await getDiagnostics(page)
    expect(d.evidence).toEqual(expectedEvidence)
    expect(d.filedCount).toBe(i + 1)
    expect(d.gates).toEqual(expectedGatesByIndex[i])
    expect(d.gateCount).toBe(expectedGatesByIndex[i]!.length)
    expect(d.bagged).toEqual([])
    expect(d.complete).toBe(false)
    await expectLookLine(page, clue.examine, true)
    await expectActionLabel(page, 'Look')
    expect(
      (await eventPayloads(page, 'look:enter')).filter((payload) => payload.objectId === clue.objectId),
    ).toHaveLength(1)
  }
  await expectPrimaryGates(page)

  // Step 4: verandah and the external stairs look line.
  for (const [x, z] of [
    [5.75, 1.05],
    [6.85, 1.05],
    [7.325, 6.55],
  ] as const) {
    walk = await floorClick(page, x, z)
    expectArrived(walk, x, z)
  }
  expect((await getDiagnostics(page)).storey).toBe(1)
  await clickTarget(page, 'verandah.stairs')
  await expectLookLine(page, STAIRS_LOOK)
  await expectActionLabel(page, 'Look')
  expect(
    (await eventPayloads(page, 'look:enter')).filter((payload) => payload.objectId === 'verandah.stairs'),
  ).toEqual([{ objectId: 'verandah.stairs' }])
  d = await getDiagnostics(page)
  expect(d.gates).toEqual(['entry', 'body', 'room', 'lighter', 'stairs'])
  expect(d.gateCount).toBe(5)
  await pressKey(page, 'e')
  d = await getDiagnostics(page)
  expect(d.evidence).toHaveLength(7)
  expect(d.gates).toEqual(['entry', 'body', 'room', 'lighter', 'stairs'])
  expect((await eventPayloads(page, 'look:enter')).filter((payload) => payload.objectId === 'verandah.stairs')).toHaveLength(1)

  // Step 5: down the external stairs to the yard.
  walk = await floorClick(page, 11.75, 13.6)
  expectArrived(walk, 11.75, 13.6)
  d = await getDiagnostics(page)
  expect(d.storey).toBe(0)
  expect(Math.abs(d.player.position.y + 0.15)).toBeLessThan(0.2)

  // Step 6: the back gate, standing open. It files evidence, not a bag.
  for (const [x, z] of [
    [5.0, 13.0],
    [2.0, 17.0],
    [1.45, 19.0],
  ] as const) {
    walk = await floorClick(page, x, z)
    expectArrived(walk, x, z)
  }
  await clickTarget(page, 'yard.gate')
  await expectLookLine(page, EVIDENCE[8].look)
  await expectActionLabel(page, 'Examine')
  await pressKey(page, 'e')
  await pressKey(page, 'e')
  let result = await stepUntil(page, 'examineDone')
  expect(result.ok, `examine gate: ${JSON.stringify(result)}`).toBe(true)
  d = await getDiagnostics(page)
  expect(d.evidence).toEqual([...CATALOGUE.slice(0, 7), 'gate'])
  expect(d.filedCount).toBe(8)
  expect(d.gates).toEqual(['entry', 'body', 'room', 'lighter', 'stairs', 'gate'])
  expect(d.gateCount).toBe(6)
  expect(d.bagged).toEqual([])
  expect(d.complete).toBe(false)
  await expectLookLine(page, EVIDENCE[8].examine, true)
  await expectActionLabel(page, 'Look')

  // Step 7: the hammer by the chicken shed. Examined, then tagged. In this
  // run the hammer is the first thing Moretti bags.
  await clickTarget(page, 'yard.hammer')
  await expectLookLine(page, EVIDENCE[9].look)
  await expectActionLabel(page, 'Examine')
  await pressKey(page, 'e')
  await pressKey(page, 'e')
  result = await stepUntil(page, 'examineDone')
  expect(result.ok, `examine hammer: ${JSON.stringify(result)}`).toBe(true)
  d = await getDiagnostics(page)
  expect(d.evidence).toEqual([...CATALOGUE.slice(0, 7), 'gate', 'hammer'])
  expect(d.filedCount).toBe(9)
  expect(d.gates).toEqual(['entry', 'body', 'room', 'lighter', 'stairs', 'gate'])
  expect(d.gateCount).toBe(6)
  expect(d.bagged).toEqual([])
  expect(d.complete).toBe(false)
  await expectLookLine(page, EVIDENCE[9].examine, true)
  await expectActionLabel(page, 'Tag')
  expect(await page.evaluate(() => {
    const entry = (window as WindowWithExtras).__GAME__.registry.get('yard.hammer')
    return {
      active: entry.active as boolean,
      objectVisible: entry.object.visible as boolean,
      proxyVisible: entry.proxy.visible as boolean,
    }
  })).toEqual({ active: true, objectVisible: true, proxyVisible: true })

  // Spy on sendTo to prove a second E during the tag does not send twice.
  await page.evaluate(() => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    g.__tagSendCount = 0
    const moretti = g.moretti
    const original = moretti.sendTo.bind(moretti)
    moretti.sendTo = (...args: any[]) => {
      g.__tagSendCount += 1
      return original(...args)
    }
  })

  await pressKey(page, 'e')
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.__tagSendCount)).toBe(1)
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.tagInProgressId)).toBe('yard.hammer')
  await expect(page.locator('#action-button')).toBeHidden()
  await pressKey(page, 'e')
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.__tagSendCount)).toBe(1)

  // The bag event waits for Moretti's motion. Nothing is bagged yet mid-walk.
  await tick(page, 4)
  d = await getDiagnostics(page)
  expect(d.bagged).toEqual([])
  expect(d.gates).toHaveLength(6)
  expect(d.dialogue.active).toBe(false)
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.tagInProgressId)).toBe('yard.hammer')
  expect(await eventPayloads(page, 'tag:requested')).toEqual([{ objectId: 'yard.hammer' }])
  expect(await eventPayloads(page, 'tag:bagged')).toEqual([])
  expect(await page.evaluate(() => {
    const entry = (window as WindowWithExtras).__GAME__.registry.get('yard.hammer')
    return {
      active: entry.active as boolean,
      objectVisible: entry.object.visible as boolean,
      proxyVisible: entry.proxy.visible as boolean,
    }
  })).toEqual({ active: true, objectVisible: true, proxyVisible: true })

  result = await stepUntil(page, 'baggedDialogue', 'yard.hammer')
  expect(result.ok, `bag hammer: ${JSON.stringify(result)}`).toBe(true)
  d = await getDiagnostics(page)
  expect(d.bagged).toEqual(['yard.hammer'])
  expect(d.gates).toEqual(['entry', 'body', 'room', 'lighter', 'stairs', 'gate', 'hammer'])
  expect(d.gateCount).toBe(7)
  expect(await eventPayloads(page, 'tag:bagged')).toEqual([{ objectId: 'yard.hammer' }])
  expect(d.evidence).toEqual([...CATALOGUE.slice(0, 7), 'gate', 'hammer'])
  expect(d.complete).toBe(false)
  expect(d.dialogue).toEqual({ active: true, graphId: 'moretti.bag.hammer', nodeId: 'bagged' })
  await expectDialogueOpen(page, 'moretti.bag.hammer', 'bagged')
  await expect(page.locator('.dialogue-line')).toHaveText(
    "Hammer, against the shed. That's five feet from the bottom of those stairs.",
  )
  const hammerBagged = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    const entry = g.registry.get('yard.hammer')
    return {
      active: entry.active as boolean,
      objectVisible: entry.object.visible as boolean,
      proxyVisible: entry.proxy.visible as boolean,
      inActiveProxies: (g.registry.activeProxies(0) as any[]).some(
        (proxy) => proxy.userData.interactableId === 'yard.hammer',
      ),
      allUnlocked: g.gateTracker.allUnlocked as boolean,
    }
  })
  expect(hammerBagged).toEqual({
    active: false,
    objectVisible: false,
    proxyVisible: false,
    inActiveProxies: false,
    allUnlocked: false,
  })
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)
  d = await getDiagnostics(page)
  expect(d.bagged).toEqual(['yard.hammer'])
  expect(d.gates).toHaveLength(7)
  expect(d.complete).toBe(false)

  // Moretti still has gates to wait on, so he gives his standby line.
  await clickTarget(page, 'moretti')
  await expectLookLine(page, MORETTI_LOOK)
  await expectActionLabel(page, 'Talk')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'moretti.standby', 'wait')
  await expect(page.locator('.dialogue-line')).toHaveText("I'll be here when you're right to go.")
  d = await getDiagnostics(page)
  expect(d.complete).toBe(false)
  expect(d.gates).toHaveLength(7)
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)
  d = await getDiagnostics(page)
  expect(d.complete).toBe(false)
  expect(d.dialogue.active).toBe(false)
  expect(d.gates).toHaveLength(7)
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()

  // Step 8: back inside through the back door and the kitchen.
  for (const [x, z] of [
    [11.7, 11.9],
    [5.05, 11.9],
    [5.05, 10.55],
    [4.9, 9.6],
    [4.7, 6.95],
    [2.4, 6.95],
    [1.0, 6.95],
    [0, 3],
  ] as const) {
    walk = await floorClick(page, x, z)
    expectArrived(walk, x, z)
  }
  d = await getDiagnostics(page)
  expect(d.storey).toBe(0)
  expect(Math.abs(d.player.position.y)).toBeLessThan(0.2)
  expect(d.rosieStation).toBe('parlour')

  // Look-only parlour scenery files nothing and opens no gate.
  const parlourSceneryState = {
    evidence: [...CATALOGUE.slice(0, 7), 'gate', 'hammer'],
    gates: ['entry', 'body', 'room', 'lighter', 'stairs', 'gate', 'hammer'],
    bagged: ['yard.hammer'],
  }
  await expectLookOnlyScenery(page, 'lodge.parlour-table', SCENERY_LOOK['lodge.parlour-table'], parlourSceneryState)

  // Step 9: Rosie in the parlour. She leads with the bang, then tells Miller
  // to read the notebook on the table. Esc after bang still counts. Both
  // graphs also close cleanly with F and Space.
  await clickTarget(page, 'rosie')
  expect(d = await getDiagnostics(page)).toMatchObject({
    focusedId: 'rosie',
    interactionState: 'inRange',
    rosieStation: 'parlour',
  })
  await expectLookLine(page, ROSIE_PARLOUR_LOOK)
  await expectActionLabel(page, 'Talk')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'rosie.parlour', 'bang')
  await expect(page.locator('.dialogue-line')).toHaveText(
    'I heard it, you know. Two o clock, near enough. A bang, and then another one.',
  )
  d = await getDiagnostics(page)
  expect(d.gates).toEqual(['entry', 'body', 'room', 'lighter', 'stairs', 'gate', 'hammer', 'rosie'])
  expect(d.gateCount).toBe(8)
  expect(d.evidence).toHaveLength(9)
  await pressKey(page, 'Escape')
  await expectDialogueClosed(page)
  d = await getDiagnostics(page)
  expect(d.gates).toEqual(['entry', 'body', 'room', 'lighter', 'stairs', 'gate', 'hammer', 'rosie'])
  expect(d.interactionState).toBe('idle')
  expect((await page.evaluate(() => (window as WindowWithExtras).__GAME__.runner.lastEndReason))).toBe('cancel')

  // Reopen parlour dialogue and close cleanly with Space after choosing leave.
  await clickTarget(page, 'rosie')
  await expectActionLabel(page, 'Talk')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'rosie.parlour', 'bang')
  await pressKey(page, 'Space')
  await expectDialogueNode(page, 'street')
  await pressKey(page, 'Space')
  await expectDialogueNode(page, 'diary')
  await expect(page.locator('.dialogue-line')).toHaveText(
    'She kept a notebook. Wrote in it most nights at that table. If you want to know what she was up to, Detective, you read it.',
  )
  await pressKey(page, 'Space')
  await expectDialogueNode(page, 'ask')
  await expect(page.locator('.dialogue-choices button')).toHaveCount(4)
  await pressKey(page, '4')
  await expectDialogueNode(page, 'leave')
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)
  await expect(page.locator('.dialogue-choices button')).toHaveCount(0)
  d = await getDiagnostics(page)
  expect(d.gates).toEqual(['entry', 'body', 'room', 'lighter', 'stairs', 'gate', 'hammer', 'rosie'])
  expect(d.interactionState).toBe('idle')

  // Reopen parlour dialogue and close cleanly with F after choosing leave.
  await clickTarget(page, 'rosie')
  await expectActionLabel(page, 'Talk')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'rosie.parlour', 'bang')
  await pressKey(page, 'f')
  await expectDialogueNode(page, 'street')
  await pressKey(page, 'f')
  await expectDialogueNode(page, 'diary')
  await pressKey(page, 'f')
  await expectDialogueNode(page, 'ask')
  await expect(page.locator('.dialogue-choices button')).toHaveCount(4)
  await pressKey(page, '4')
  await expectDialogueNode(page, 'leave')
  await pressKey(page, 'f')
  await expectDialogueClosed(page)
  await expect(page.locator('.dialogue-choices button')).toHaveCount(0)
  d = await getDiagnostics(page)
  expect(d.gates).toEqual(['entry', 'body', 'room', 'lighter', 'stairs', 'gate', 'hammer', 'rosie'])
  expect(d.interactionState).toBe('idle')

  // Step 10: diary. Rosie has pointed Miller at it. Examine first; Tag appears
  // only after examine.
  await clickTarget(page, 'lodge.diary')
  await expectLookLine(page, EVIDENCE[7].look)
  await expectActionLabel(page, 'Examine')
  await pressKey(page, 'e')
  await pressKey(page, 'e')
  result = await stepUntil(page, 'examineDone')
  expect(result.ok, `examine diary: ${JSON.stringify(result)}`).toBe(true)
  d = await getDiagnostics(page)
  expect(d.evidence).toEqual([...CATALOGUE])
  expect(d.filedCount).toBe(10)
  expect(d.gates).toEqual(['entry', 'body', 'room', 'lighter', 'stairs', 'gate', 'hammer', 'rosie'])
  expect(d.gateCount).toBe(8)
  expect(d.bagged).toEqual(['yard.hammer'])
  expect(d.complete).toBe(false)
  await expectLookLine(page, EVIDENCE[7].examine, true)
  await expectActionLabel(page, 'Tag')
  expect(await page.evaluate(() => typeof (window as WindowWithExtras).__GAME__.moretti.sendTo)).toBe('function')
  const diaryBeforeTag = await page.evaluate(() => {
    const entry = (window as WindowWithExtras).__GAME__.registry.get('lodge.diary')
    return {
      active: entry.active as boolean,
      objectVisible: entry.object.visible as boolean,
      proxyVisible: entry.proxy.visible as boolean,
    }
  })
  expect(diaryBeforeTag).toEqual({ active: true, objectVisible: true, proxyVisible: true })

  await pressKey(page, 'e')
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.__tagSendCount)).toBe(2)
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.tagInProgressId)).toBe('lodge.diary')
  await expect(page.locator('#action-button')).toBeHidden()
  await pressKey(page, 'e')
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.__tagSendCount)).toBe(2)

  // The diary bag waits for Moretti's motion too. Nothing is bagged mid-walk.
  await tick(page, 4)
  d = await getDiagnostics(page)
  expect(d.bagged).toEqual(['yard.hammer'])
  expect(d.gates).toHaveLength(8)
  expect(d.dialogue.active).toBe(false)
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.tagInProgressId)).toBe('lodge.diary')
  expect(await eventPayloads(page, 'tag:requested')).toEqual([
    { objectId: 'yard.hammer' },
    { objectId: 'lodge.diary' },
  ])
  expect(await eventPayloads(page, 'tag:bagged')).toEqual([{ objectId: 'yard.hammer' }])
  expect(await page.evaluate(() => {
    const entry = (window as WindowWithExtras).__GAME__.registry.get('lodge.diary')
    return {
      active: entry.active as boolean,
      objectVisible: entry.object.visible as boolean,
      proxyVisible: entry.proxy.visible as boolean,
    }
  })).toEqual({ active: true, objectVisible: true, proxyVisible: true })

  result = await stepUntil(page, 'baggedDialogue', 'lodge.diary')
  expect(result.ok, `bag diary: ${JSON.stringify(result)}`).toBe(true)
  d = await getDiagnostics(page)
  expect(d.bagged).toEqual(['yard.hammer', 'lodge.diary'])
  expect(await eventPayloads(page, 'tag:bagged')).toEqual([
    { objectId: 'yard.hammer' },
    { objectId: 'lodge.diary' },
  ])
  await expectAllGates(page)
  expect(d.gates).toEqual([...ALL_GATES])
  expect(d.gateCount).toBe(9)
  expect(d.evidence).toEqual([...CATALOGUE])
  expect(d.filedCount).toBe(10)
  expect(d.complete).toBe(false)
  expect(d.dialogue).toEqual({ active: true, graphId: 'moretti.bag.diary', nodeId: 'bagged' })
  await expectDialogueOpen(page, 'moretti.bag.diary', 'bagged')
  await expect(page.locator('.dialogue-line')).toHaveText(
    "Notebook, parlour table. I'll get it listed with the rest.",
  )
  const diaryBagged = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    const entry = g.registry.get('lodge.diary')
    return {
      active: entry.active as boolean,
      objectVisible: entry.object.visible as boolean,
      proxyVisible: entry.proxy.visible as boolean,
      inActiveProxies: (g.registry.activeProxies(0) as any[]).some(
        (proxy) => proxy.userData.interactableId === 'lodge.diary',
      ),
    }
  })
  expect(diaryBagged).toEqual({
    active: false,
    objectVisible: false,
    proxyVisible: false,
    inActiveProxies: false,
  })
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)
  d = await getDiagnostics(page)
  expect(d.bagged).toEqual(['yard.hammer', 'lodge.diary'])
  expect(d.gates).toHaveLength(9)
  expect(d.complete).toBe(false)

  // Step 11: all gates open. Theory wait branch returns to play without ending.
  await clickTarget(page, 'moretti')
  await expectLookLine(page, MORETTI_LOOK)
  await expectActionLabel(page, 'Talk')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'moretti.theorise', 'ready')
  await expect(page.locator('.dialogue-line')).toHaveText("That's the lot, Detective. Are we right to go?")
  await expect(page.locator('.dialogue-choices button')).toHaveCount(2)
  await expect(page.locator('.dialogue-choices button').nth(0)).toContainText('Run it back to me first.')
  await expect(page.locator('.dialogue-choices button').nth(1)).toContainText('Give me another minute.')
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.runner.current?.choices?.map((c: any) => c.id))).toEqual(['run', 'wait'])

  await pressKey(page, '2')
  await expectDialogueNode(page, 'hold')
  await expect(page.locator('.dialogue-line')).toHaveText('Righto.')
  d = await getDiagnostics(page)
  expect(d.complete).toBe(false)
  expect(d.completedSceneId).toBeNull()
  await expect(page.locator('.scene-fade')).not.toHaveClass(/is-out/)
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)
  d = await getDiagnostics(page)
  expect(d.complete).toBe(false)
  expect(d.completedSceneId).toBeNull()
  expect(d.interactionState).toBe('idle')
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()
  expect((await page.evaluate(() => (window as WindowWithExtras).__GAME__.runner.lastEndReason))).toBe('advance')
  // Play is restored: notebook opens and closes.
  await pressKey(page, 'n')
  expect((await getDiagnostics(page)).notebookOpen).toBe(true)
  await expect(page.locator('.notebook')).toHaveClass(/is-open/)
  await pressKey(page, 'n')
  d = await getDiagnostics(page)
  expect(d.notebookOpen).toBe(false)
  expect(d.interactionState).toBe('idle')

  // Theory run branch: visit the full chain to sir. Esc on sir cancels, no ending.
  await clickTarget(page, 'moretti')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'moretti.theorise', 'ready')
  await pressKey(page, '1')
  await expectDialogueNode(page, 'cause')
  const visited: string[] = ['cause']
  for (const expectedNode of THEORISE_CHAIN.slice(1)) {
    await pressKey(page, 'Space')
    await expectDialogueNode(page, expectedNode)
    visited.push(expectedNode)
  }
  expect(visited).toEqual([...THEORISE_CHAIN])
  await expect(page.locator('.dialogue-line')).toHaveText('Sir.')

  // The final line stays readable on screen before any advance.
  const sirPanel = page.locator('.dialogue.is-open')
  await expect(sirPanel).toBeVisible()
  await expect.poll(async () => {
    return page.evaluate(() => {
      const panel = document.querySelector('.dialogue.is-open')
      if (!(panel instanceof HTMLElement)) return null
      const style = getComputedStyle(panel)
      const rect = panel.getBoundingClientRect()
      return {
        opacity: Number(style.opacity),
        readable: Number(style.opacity) > 0.9,
        visibility: style.visibility,
        displayVisible: style.display !== 'none' && style.display !== '',
        inViewport:
          rect.width > 0 &&
          rect.height > 0 &&
          rect.top >= 0 &&
          rect.left >= 0 &&
          rect.bottom <= window.innerHeight &&
          rect.right <= window.innerWidth,
      }
    })
  }).toMatchObject({ visibility: 'visible', displayVisible: true, inViewport: true, readable: true })
  const sirReadability = await page.evaluate(() => {
    const panel = document.querySelector('.dialogue.is-open')
    if (!(panel instanceof HTMLElement)) return 0
    return Number(getComputedStyle(panel).opacity)
  })
  expect(sirReadability).toBeGreaterThan(0.9)
  d = await getDiagnostics(page)
  expect(d.dialogue).toEqual({ active: true, graphId: 'moretti.theorise', nodeId: 'sir' })
  expect(d.complete).toBe(false)
  expect(d.completedSceneId).toBeNull()
  await expect(page.locator('.scene-fade')).not.toHaveClass(/is-out/)
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()

  await pressKey(page, 'Escape')
  await expectDialogueClosed(page)
  d = await getDiagnostics(page)
  expect(d.dialogue).toEqual({ active: false, graphId: null, nodeId: null })
  expect(d.complete).toBe(false)
  expect(d.completedSceneId).toBeNull()
  expect(d.interactionState).toBe('idle')
  expect(d.evidence).toEqual([...CATALOGUE])
  expect(d.gates).toHaveLength(9)
  expect((await page.evaluate(() => (window as WindowWithExtras).__GAME__.runner.lastEndReason))).toBe('cancel')
  await expect(page.locator('.scene-fade')).not.toHaveClass(/is-out/)
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()

  // Reopen theory and run to sir again.
  await clickTarget(page, 'moretti')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'moretti.theorise', 'ready')
  await pressKey(page, '1')
  await expectDialogueNode(page, 'cause')
  for (let i = 1; i < THEORISE_CHAIN.length; i += 1) {
    await pressKey(page, 'Space')
    await expectDialogueNode(page, THEORISE_CHAIN[i]!)
  }
  await expect(page.locator('.dialogue-line')).toHaveText('Sir.')
  d = await getDiagnostics(page)
  expect(d.complete).toBe(false)
  expect(d.completedSceneId).toBeNull()
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()

  // Spy on save writes before advancing past sir.
  await page.evaluate(() => {
    const win = window as WindowWithExtras
    win.__saveWrites = []
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function setItem(key: string, value: string) {
      if (key === 'paradise-lodge.save') {
        win.__saveWrites!.push(value)
      }
      return original.call(this, key, value)
    }
  })

  // Advance past sir. The theory ends, not the chapter: play returns, no save
  // is written and the Commodore becomes the exit.
  await pressKey(page, 'Space')
  await pressKey(page, 'Space')
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)
  d = await getDiagnostics(page)
  expect(d.dialogue).toEqual({ active: false, graphId: null, nodeId: null })
  expect(d.complete).toBe(false)
  expect(d.completedSceneId).toBeNull()
  expect(d.interactionState).toBe('idle')
  expect(d.score).toBe(9)
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.theoryDone)).toBe(true)
  expect(await page.evaluate(() => (window as WindowWithExtras).__saveWrites ?? [])).toEqual([])
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()
  await expect(page.locator('.scene-fade')).not.toHaveClass(/is-out/)

  // Moretti does not run the theory again. He points Miller at the car.
  await clickTarget(page, 'moretti')
  await expectLookLine(page, MORETTI_LOOK)
  await expectActionLabel(page, 'Talk')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'moretti.wrap', 'car')
  await expect(page.locator('.dialogue-line')).toHaveText(
    "I'll get the tape down and lock up. I'll see you at the car, sir.",
  )
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)
  d = await getDiagnostics(page)
  expect(d.complete).toBe(false)
  expect(d.completedSceneId).toBeNull()
  expect(await page.evaluate(() => (window as WindowWithExtras).__saveWrites ?? [])).toEqual([])
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()

  // Out the front doors to the Commodore. Before the theory it was look-only;
  // now it offers the way out.
  await clickTarget(page, 'lodge.commodore')
  await expectLookLine(page, SCENERY_LOOK['lodge.commodore'])
  await expectActionLabel(page, 'Get in')
  d = await getDiagnostics(page)
  expect(d.complete).toBe(false)
  expect(d.completedSceneId).toBeNull()
  expect(d.player.position.z).toBeLessThan(-3.0)
  expect(Math.abs(d.player.position.y + 0.72)).toBeLessThan(0.2)
  await expect(page.locator('.scene-fade')).not.toHaveClass(/is-out/)
  expect(await page.evaluate(() => (window as WindowWithExtras).__saveWrites ?? [])).toEqual([])
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()

  // Get in. Extra presses must not duplicate the ending or the save.
  await pressKey(page, 'e')
  await pressKey(page, 'e')
  await pressKey(page, 'e')
  await pressKey(page, 'Space')

  // Snapshot the ending immediately: the fade runs on real time and mounts the
  // Chapter 2 opening about a second after the Get in.
  type EventEntry = { name: string; payload: any }
  const endingState = await page.evaluate((saveKey) => {
    const win = window as WindowWithExtras & { __events?: EventEntry[] }
    const g = win.__GAME__
    const log = win.__events ?? []
    const events: Record<string, any[]> = {}
    for (const entry of log) {
      ;(events[entry.name] ??= []).push(entry.payload)
    }
    const fade = document.querySelector('.scene-fade')
    const style = fade instanceof HTMLElement ? getComputedStyle(fade) : null
    return {
      writes: [...(win.__saveWrites ?? [])],
      stored: localStorage.getItem(saveKey),
      events,
      diag: JSON.parse(JSON.stringify(win.__THREE_GAME_DIAGNOSTICS__)),
      gateTotal: g.gateTracker.total,
      scene: {
        currentId: g.sceneManager.currentId,
        isComplete: g.sceneManager.isComplete,
        stored: g.sceneManager.stored ?? null,
        sceneEnded: g.sceneEnded,
      },
      fadeIsOut: fade?.classList.contains('is-out') ?? false,
      fadeOpacity: style === null ? null : Number(style.opacity),
      titleCards: document.querySelectorAll('.title-card').length,
      chapter2Canvas: document.querySelectorAll('#chapter2-canvas').length,
    }
  }, SAVE_KEY)
  expect(endingState.fadeIsOut).toBe(true)
  expect(endingState.chapter2Canvas).toBe(0)

  // Input lock while the ending fade rises: real keys and real mouse clicks do
  // nothing, and no save write or title card appears.
  const beforeLock = endingState.diag.player.position
  for (const key of ['n', 'e', 'Escape', 'Space']) {
    await pressKey(page, key)
  }
  await page.mouse.click(640, 360)
  await page.mouse.click(320, 480)
  await tick(page, 3)
  const lockedState = await page.evaluate((saveKey) => {
    const win = window as WindowWithExtras & { __events?: EventEntry[] }
    const g = win.__GAME__
    return {
      writes: [...(win.__saveWrites ?? [])],
      stored: localStorage.getItem(saveKey),
      diag: JSON.parse(JSON.stringify(win.__THREE_GAME_DIAGNOSTICS__)),
      chapter2Canvas: document.querySelectorAll('#chapter2-canvas').length,
      titleCards: document.querySelectorAll('.title-card').length,
      fadeIsOut: document.querySelector('.scene-fade')?.classList.contains('is-out') ?? false,
      currentId: g.sceneManager.currentId,
    }
  }, SAVE_KEY)
  expect(lockedState.chapter2Canvas).toBe(0)
  expect(lockedState.titleCards).toBe(0)
  expect(lockedState.currentId).toBe('scene1')
  expect(lockedState.fadeIsOut).toBe(true)
  expect(lockedState.diag.chapter).toBe('scene1')
  expect(lockedState.diag.chapter2).toBeNull()
  expect(lockedState.diag.complete).toBe(true)
  expect(lockedState.diag.completedSceneId).toBe('scene1')
  expect(lockedState.diag.dialogue.active).toBe(false)
  expect(lockedState.diag.notebookOpen).toBe(false)
  expect(lockedState.diag.focusedId).toBeNull()
  expect(lockedState.diag.interactionState).toBe('blocked')
  expect(lockedState.diag.evidence).toEqual([...CATALOGUE])
  expect(lockedState.diag.gates).toHaveLength(9)
  expect(lockedState.diag.player.position.x).toBeCloseTo(beforeLock.x, 5)
  expect(lockedState.diag.player.position.y).toBeCloseTo(beforeLock.y, 5)
  expect(lockedState.diag.player.position.z).toBeCloseTo(beforeLock.z, 5)
  expect(lockedState.writes).toEqual([EXPECTED_SAVE_JSON])
  expect(lockedState.stored).toBe(EXPECTED_SAVE_JSON)

  // Ending fade reaches black and holds before the next scene mounts.
  await page.waitForFunction(() => {
    const el = document.querySelector('.scene-fade')
    if (!(el instanceof HTMLElement)) return false
    const style = getComputedStyle(el)
    return (
      el.classList.contains('is-out') &&
      Number(style.opacity) > 0.95 &&
      style.visibility === 'visible' &&
      style.pointerEvents === 'auto'
    )
  }, null, { timeout: 5_000 })
  const finalFade = await page.evaluate(() => {
    const el = document.querySelector('.scene-fade')
    if (!(el instanceof HTMLElement)) return null
    const style = getComputedStyle(el)
    return {
      opacity: Number(style.opacity),
      visibility: style.visibility,
      pointerEvents: style.pointerEvents,
      isOut: el.classList.contains('is-out'),
    }
  })
  expect(finalFade).not.toBeNull()
  expect(finalFade!.opacity).toBeGreaterThan(0.95)
  expect(finalFade!.visibility).toBe('visible')
  expect(finalFade!.pointerEvents).toBe('auto')
  expect(finalFade!.isOut).toBe(true)

  // The ending fades into the Chapter 2 opening at St Kilda Police Station.
  await page.waitForFunction(() => {
    const win = window as WindowWithExtras & { __CHAPTER2__?: unknown }
    return (
      win.__THREE_GAME_DIAGNOSTICS__?.chapter === 'chapter2' &&
      win.__CHAPTER2__ !== undefined &&
      document.querySelector('#chapter2-canvas') !== null
    )
  }, null, { timeout: 10_000 })
  await page.waitForFunction(() => {
    const el = document.querySelector('.scene-fade')
    if (!(el instanceof HTMLElement)) return false
    return !el.classList.contains('is-out') && Number(getComputedStyle(el).opacity) < 0.05
  }, null, { timeout: 5_000 })
  const chapterTwo = await page.evaluate(() => JSON.parse(JSON.stringify((window as WindowWithExtras).__THREE_GAME_DIAGNOSTICS__)))
  expect(chapterTwo.chapter).toBe('chapter2')
  expect(chapterTwo.complete).toBe(true)
  expect(chapterTwo.completedSceneId).toBe('scene1')
  expect(chapterTwo.chapter2).toMatchObject({
    active: true,
    stage: 0,
    introDone: false,
    openingDone: false,
    recordOpen: false,
    selectedId: null,
    interactionState: 'idle',
    dialogue: { active: true, graphId: 'chapter2.intro', nodeId: 'terminal' },
  })
  await expect(page.locator('#game-canvas')).toBeHidden()
  await expect(page.locator('#chapter2-canvas')).toBeVisible()
  const c2Box = await page.locator('#chapter2-canvas').boundingBox()
  const viewport = page.viewportSize()
  expect(c2Box).not.toBeNull()
  expect(viewport).not.toBeNull()
  expect(Math.abs(c2Box!.width - viewport!.width)).toBeLessThanOrEqual(2)
  expect(Math.abs(c2Box!.height - viewport!.height)).toBeLessThanOrEqual(2)
  await expect(page.locator('.scene-fade')).not.toHaveClass(/is-out/)
  await expect(page.locator('.dialogue')).toHaveClass(/is-open/)
  await expect(page.locator('.dialogue-speaker')).toHaveText('Moretti')
  await expect(page.locator('.dialogue-line')).toHaveText(
    "Forensics won't have the hammer till morning. I got the station terminal up and pulled what we had on her.",
  )
  await expect(page.locator('#notebook-button')).toBeHidden()
  await expect(page.locator('#action-button')).toBeHidden()
  await expect(page.locator('.c2-location')).toBeVisible()
  await expect(page.locator('.c2-location')).toContainText('St Kilda Police Station')
  await expect(page.locator('.c2-location')).toContainText('26 February 1994')
  expect(await page.locator('.title-card').count()).toBe(0)
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBe(EXPECTED_SAVE_JSON)

  // The Chapter 2 opening uses the same HUD: the intro can be dismissed and
  // the terminal becomes the first thing to search.
  await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.chapter2.renderer.render = () => {}
    g.chapter2.iso.apply = () => {}
  })
  for (let i = 0; i < 4; i += 1) {
    await pressKey(page, 'Space')
  }
  const afterIntro = await page.evaluate(() => JSON.parse(JSON.stringify((window as WindowWithExtras).__THREE_GAME_DIAGNOSTICS__)))
  expect(afterIntro.chapter2).toMatchObject({
    active: true,
    stage: 0,
    introDone: true,
    openingDone: false,
    dialogue: { active: false, graphId: null, nodeId: null },
  })
  await expect(page.locator('.dialogue')).not.toHaveClass(/is-open/)
  await expect(page.locator('#notebook-button')).toBeHidden()
  await expect(page.locator('#action-button')).toBeHidden()

  const writes = endingState.writes
  expect(writes).toHaveLength(1)
  expect(writes[0]).toBe(EXPECTED_SAVE_JSON)
  expect(JSON.parse(writes[0]!)).toEqual(EXPECTED_SAVE)
  expect(endingState.stored).toBe(EXPECTED_SAVE_JSON)

  // Event wiring: one exact event per filed clue, examine, tag, gate and ending.
  const ev = (name: string): any[] => endingState.events[name] ?? []
  expect(ev('scene:complete')).toEqual([{ id: 'scene1' }])
  expect(ev('gate:unlocked')).toEqual([
    { gateId: 'entry' },
    { gateId: 'body' },
    { gateId: 'room' },
    { gateId: 'lighter' },
    { gateId: 'stairs' },
    { gateId: 'gate' },
    { gateId: 'hammer' },
    { gateId: 'rosie' },
    { gateId: 'diary' },
  ])
  const evidenceObjectId = (id: string): string => {
    const entry = EVIDENCE.find((item) => item.id === id)
    if (entry === undefined) throw new Error(`missing evidence ${id}`)
    return entry.objectId
  }
  expect(ev('evidence:filed')).toEqual(
    FILED_ORDER.map((id) => ({ evidenceId: id, sourceObject: evidenceObjectId(id) })),
  )
  expect(ev('examine:start')).toEqual([
    { objectId: '1a.body' },
    ...FILED_ORDER.map((id) => ({ objectId: evidenceObjectId(id) })),
  ])
  expect(ev('examine:complete')).toEqual([
    { objectId: '1a.body' },
    ...FILED_ORDER.map((id) => ({ objectId: evidenceObjectId(id) })),
  ])
  expect(ev('tag:requested')).toEqual([
    { objectId: 'yard.hammer' },
    { objectId: 'lodge.diary' },
  ])
  expect(ev('tag:bagged')).toEqual([
    { objectId: 'yard.hammer' },
    { objectId: 'lodge.diary' },
  ])
  const dialogueStarts = ev('dialogue:start')
  expect(dialogueStarts.filter((payload) => payload.nodeId === 'found')).toHaveLength(3)
  expect(dialogueStarts.filter((payload) => payload.nodeId === 'bang')).toEqual([
    { nodeId: 'bang', speaker: 'Rosie' },
    { nodeId: 'bang', speaker: 'Rosie' },
    { nodeId: 'bang', speaker: 'Rosie' },
  ])
  expect(dialogueStarts.filter((payload) => payload.nodeId === 'wait')).toEqual([
    { nodeId: 'wait', speaker: 'Moretti' },
  ])
  expect(dialogueStarts.filter((payload) => payload.nodeId === 'bagged')).toHaveLength(2)
  expect(dialogueStarts.filter((payload) => payload.nodeId === 'ready')).toHaveLength(3)
  expect(dialogueStarts.filter((payload) => payload.nodeId === 'car')).toEqual([
    { nodeId: 'car', speaker: 'Moretti' },
  ])
  const dialogueEnds = ev('dialogue:end')
  expect(dialogueEnds.filter((payload) => payload.nodeId === 'sir')).toHaveLength(2)
  expect(dialogueEnds.at(-1)).toEqual({ nodeId: 'car' })
  const lookExits = ev('look:exit')
  for (const id of [
    'lodge.commodore',
    'lodge.ashtray',
    'lodge.desk',
    'lodge.phone',
    'lodge.parlour-table',
    'verandah.stairs',
    'lodge.diary',
    'yard.gate',
    'yard.hammer',
    '1a.body',
  ]) {
    expect(lookExits).toContainEqual({ objectId: id })
  }

  d = endingState.diag
  expect(d.complete).toBe(true)
  expect(d.completedSceneId).toBe('scene1')
  expect(d.chapter).toBe('scene1')
  expect(d.chapter2).toBeNull()
  expect(d.score).toBe(9)
  expect(d.score).toBe(d.gateCount)
  expect(d.targetScore).toBe(9)
  expect(d.targetScore).toBe(d.targetGateCount)
  expect(d.gateCount).toBe(9)
  expect(d.targetGateCount).toBe(9)
  expect(d.filedCount).toBe(10)
  expect(d.inRange).toBe(false)
  expect(endingState.gateTotal).toBe(9)
  expect(d.evidence).toEqual([...CATALOGUE])
  expect(d.gates).toEqual([...ALL_GATES])
  expect(d.bagged).toEqual(['yard.hammer', 'lodge.diary'])
  expect(d.dialogue).toEqual({ active: false, graphId: null, nodeId: null })
  expect(d.notebookOpen).toBe(false)
  expect(d.focusedId).toBeNull()
  expect(d.interactionState).toBe('blocked')
  expect(d.rosieStation).toBe('parlour')
  expect(endingState.scene).toEqual({
    currentId: 'scene1',
    isComplete: true,
    stored: EXPECTED_SAVE,
    sceneEnded: true,
  })
  const unlock = await waitForAudioUnlock(page)
  if (unlock.state === 'unavailable') {
    test.info().annotations.push({
      type: 'note',
      description: `Audio unlock check skipped: ${unlock.error ?? 'no audio device'}`,
    })
  } else {
    expect(unlock.state, `AudioContext did not start (${unlock.error ?? 'no error'})`).toBe('running')
    expect(await page.evaluate(() => (window as WindowWithExtras).__THREE_GAME_DIAGNOSTICS__?.audioUnlocked)).toBe(true)
  }

  // Reload keeps the save and boots Scene 1 fresh, ready for replay.
  await page.reload()
  await expect(page.locator('#game-canvas')).toBeVisible()
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10)
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBe(EXPECTED_SAVE_JSON)

  d = await getDiagnostics(page)
  expect(d.complete).toBe(false)
  expect(d.completedSceneId).toBeNull()
  expect(d.chapter).toBe('scene1')
  expect(d.chapter2).toBeNull()
  expect(await page.locator('#chapter2-canvas').count()).toBe(0)
  expect(await page.locator('.c2-location').count()).toBe(0)
  expect(await page.evaluate(() => (window as WindowWithExtras & { __CHAPTER2__?: unknown }).__CHAPTER2__)).toBeUndefined()
  await expect(page.locator('#game-canvas')).toBeVisible()
  expect(d.score).toBe(0)
  expect(d.gateCount).toBe(0)
  expect(d.filedCount).toBe(0)
  expect(d.evidence).toEqual([])
  expect(d.gates).toEqual([])
  expect(d.bagged).toEqual([])
  expect(d.dialogue).toEqual({ active: false, graphId: null, nodeId: null })
  expect(d.notebookOpen).toBe(false)
  expect(d.interactionState).toBe('idle')
  expect(d.rosieStation).toBe('reception')
  expect(d.player.position.y).toBeLessThan(-0.5)
  expect(await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    return {
      currentId: g.sceneManager.currentId,
      isComplete: g.sceneManager.isComplete,
      stored: g.sceneManager.stored,
      sceneEnded: g.sceneEnded,
      rosieMoved: g.rosieMoved,
    }
  })).toEqual({
    currentId: 'scene1',
    isComplete: false,
    stored: EXPECTED_SAVE,
    sceneEnded: false,
    rosieMoved: false,
  })
  await expect(page.locator('.scene-fade')).not.toHaveClass(/is-out/)
  await expect(page.locator('#notebook-button')).toBeVisible()

  // Replay is not blocked: walk into the hall, gate entry opens on the fresh scene.
  await stopAndPrepare(page)
  walk = await floorClick(page, 0, 3)
  expectArrived(walk, 0, 3)
  d = await getDiagnostics(page)
  expect(d.complete).toBe(false)
  expect(d.evidence).toEqual([])
  expect(d.gates).toEqual(['entry'])
  expect(d.gateCount).toBe(1)
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBe(EXPECTED_SAVE_JSON)

  expect(errors).toEqual([])
})

async function playScene1ToEnding(page: Page): Promise<void> {
  // Assumes the app is booted at the start of Scene 1 with the loop prepared.
  let walk = await floorClick(page, 0, 3)
  expectArrived(walk, 0, 3)

  await clickTarget(page, 'rosie')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'rosie.reception', 'found')
  await pressKey(page, '1')
  await pressKey(page, 'Space')
  await pressKey(page, 'Space')
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)

  for (const [x, z] of [
    [0, 3],
    [-1, 4.8],
    [-1, 7.5],
    [-1, 10],
    [0.4, 10],
    [1.2, 3.97],
    [4.5, 3.5],
  ] as const) {
    walk = await floorClick(page, x, z)
    expectArrived(walk, x, z)
  }
  // Exercise a different Room 1A clue order: the gates must not lock the room.
  const clues = [...EVIDENCE.slice(0, 7)].reverse()
  for (const clue of clues) {
    await clickTarget(page, clue.objectId)
    await pressKey(page, 'e')
    const examine = await stepUntil(page, 'examineDone')
    expect(examine.ok, `examine ${clue.id}: ${JSON.stringify(examine)}`).toBe(true)
  }
  for (const [x, z] of [
    [5.75, 1.05],
    [6.85, 1.05],
    [7.325, 6.55],
  ] as const) {
    walk = await floorClick(page, x, z)
    expectArrived(walk, x, z)
  }
  await clickTarget(page, 'verandah.stairs')
  await pressKey(page, 'e')

  // Down the external stairs to the yard. Gate first, then the hammer.
  walk = await floorClick(page, 11.75, 13.6)
  expectArrived(walk, 11.75, 13.6)
  for (const [x, z] of [
    [5.0, 13.0],
    [2.0, 17.0],
    [1.45, 19.0],
  ] as const) {
    walk = await floorClick(page, x, z)
    expectArrived(walk, x, z)
  }
  await clickTarget(page, 'yard.gate')
  await pressKey(page, 'e')
  let result = await stepUntil(page, 'examineDone')
  expect(result.ok, `examine gate: ${JSON.stringify(result)}`).toBe(true)

  await clickTarget(page, 'yard.hammer')
  await pressKey(page, 'e')
  result = await stepUntil(page, 'examineDone')
  expect(result.ok, `examine hammer: ${JSON.stringify(result)}`).toBe(true)
  await pressKey(page, 'e')
  result = await stepUntil(page, 'baggedDialogue', 'yard.hammer')
  expect(result.ok, `bag hammer: ${JSON.stringify(result)}`).toBe(true)
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)

  // Back inside through the kitchen back door, out to the parlour.
  walk = await floorClick(page, 0, 3)
  expectArrived(walk, 0, 3)

  await clickTarget(page, 'rosie')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'rosie.parlour', 'bang')
  await pressKey(page, 'Space')
  await expectDialogueNode(page, 'street')
  await pressKey(page, 'Space')
  await expectDialogueNode(page, 'diary')
  await pressKey(page, 'Space')
  await expectDialogueNode(page, 'ask')
  await pressKey(page, '4')
  await expectDialogueNode(page, 'leave')
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)

  await clickTarget(page, 'lodge.diary')
  await pressKey(page, 'e')
  result = await stepUntil(page, 'examineDone')
  expect(result.ok, `examine diary: ${JSON.stringify(result)}`).toBe(true)
  await pressKey(page, 'e')
  result = await stepUntil(page, 'baggedDialogue', 'lodge.diary')
  expect(result.ok, `bag diary: ${JSON.stringify(result)}`).toBe(true)
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)

  await clickTarget(page, 'moretti')
  await pressKey(page, 'e')
  await expectDialogueOpen(page, 'moretti.theorise', 'ready')
  await pressKey(page, '1')
  await expectDialogueNode(page, 'cause')
  for (let i = 1; i < THEORISE_CHAIN.length; i += 1) {
    await pressKey(page, 'Space')
    await expectDialogueNode(page, THEORISE_CHAIN[i]!)
  }
  await expect(page.locator('.dialogue-line')).toHaveText('Sir.')
  await pressKey(page, 'Space')
  await expectDialogueClosed(page)

  // Out the front doors and into the car. The chapter ends on the Get in.
  await clickTarget(page, 'lodge.commodore')
  await pressKey(page, 'e')
}

test('Scene 1: blocked storage still finishes the scene', async ({ page }) => {
  test.setTimeout(240_000)

  const errors: string[] = []
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`)
  })
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return
    const text = msg.text()
    if (text.includes('favicon.ico')) return
    errors.push(`console: ${text}`)
  })

  await page.goto('/')
  // The loading screen goes once the game is running.
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  await expect(page.locator('#game-canvas')).toBeVisible()
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10)
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__?.skipTitleCard?.())
  // These tests click projected world points, so they run in the wide view.
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__?.setCameraView?.('overview'))
  await expect(page.locator('.title-card')).toHaveCount(0)
  await stopAndPrepare(page)
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()

  // Make every save write fail. The scene must still finish and fade out.
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function setItem(key: string, value: string) {
      if (key === 'paradise-lodge.save') {
        throw new DOMException('Storage blocked', 'QuotaExceededError')
      }
      return original.call(this, key, value)
    }
  })

  await playScene1ToEnding(page)
  await page.waitForFunction(() => {
    const el = document.querySelector('.scene-fade')
    if (!(el instanceof HTMLElement)) return false
    const style = getComputedStyle(el)
    return (
      el.classList.contains('is-out') &&
      Number(style.opacity) > 0.95 &&
      style.visibility === 'visible' &&
      style.pointerEvents === 'auto'
    )
  }, null, { timeout: 5_000 })

  const d = await getDiagnostics(page)
  expect(d.complete).toBe(true)
  expect(d.completedSceneId).toBe('scene1')
  expect(d.score).toBe(9)
  expect(d.gateCount).toBe(9)
  expect(d.filedCount).toBe(10)
  expect(d.evidence).toEqual([...CATALOGUE])
  expect([...d.gates].sort()).toEqual([
    'body',
    'diary',
    'entry',
    'gate',
    'hammer',
    'lighter',
    'room',
    'rosie',
    'stairs',
  ])
  expect(d.bagged).toEqual(['yard.hammer', 'lodge.diary'])
  expect(await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    return {
      currentId: g.sceneManager.currentId,
      isComplete: g.sceneManager.isComplete,
      stored: g.sceneManager.stored ?? null,
      sceneEnded: g.sceneEnded,
    }
  })).toEqual({
    currentId: 'scene1',
    isComplete: true,
    stored: null,
    sceneEnded: true,
  })
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()
  expect(await page.locator('.title-card').count()).toBe(0)
  expect(errors).toEqual([])
})
