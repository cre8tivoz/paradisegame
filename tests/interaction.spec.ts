import { expect, test, type Page } from '@playwright/test'

interface Diagnostics {
  frame: number
  elapsed: number
  complete: boolean
  completedSceneId: string | null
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
  renderer: { calls: number; triangles: number; geometries: number; textures: number }
  canvas: { clientWidth: number; clientHeight: number; width: number; height: number; dpr: number }
}

interface WindowWithExtras extends Window {
  __lodge?: { project: (x: number, y: number, z: number) => { x: number; y: number } }
  __GAME__?: any
  __events?: Array<{ name: string; payload: any }>
}

async function boot(page: Page): Promise<void> {
  await page.goto('/')
  // The loading screen goes once the game is running.
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  await expect(page.locator('#game-canvas')).toBeVisible()
  await page.waitForFunction(
    () => ((window as WindowWithExtras).__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10,
  )
  await page.evaluate(() => (window as WindowWithExtras).__THREE_GAME_TEST_HOOKS__?.skipTitleCard?.())
  // These tests click projected world points, so they run in the wide view.
  await page.evaluate(() => (window as WindowWithExtras).__THREE_GAME_TEST_HOOKS__?.setCameraView?.('overview'))
  await expect(page.locator('.title-card')).toHaveCount(0)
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

async function getDiagnostics(page: Page): Promise<Diagnostics> {
  return page.evaluate(() => {
    const win = window as WindowWithExtras
    if (!win.__THREE_GAME_DIAGNOSTICS__) throw new Error('diagnostics not ready')
    return win.__THREE_GAME_DIAGNOSTICS__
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

async function installEventLog(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const url = '/src/core/events.ts'
    const events = (await import(/* @vite-ignore */ url)) as {
      on: (name: string, handler: (payload: any) => void) => () => void
    }
    const win = window as WindowWithExtras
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
      'gate:unlocked',
      'dialogue:start',
      'dialogue:choice',
      'dialogue:end',
      'scene:complete',
    ] as const
    for (const name of names) {
      events.on(name, (payload: any) => log.push({ name, payload }))
    }
  })
}

async function eventPayloads(page: Page, name: string): Promise<any[]> {
  return page.evaluate((name) => {
    const win = window as WindowWithExtras
    return (win.__events ?? []).filter((entry) => entry.name === name).map((entry) => entry.payload)
  }, name)
}

type StepMode = 'notWalking' | 'examineDone'

async function stepUntil(page: Page, mode: StepMode, maxSteps = 12000) {
  return page.evaluate(
    ({ mode, maxSteps }) => {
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
    },
    { mode, maxSteps },
  )
}

interface ClickPoint {
  ok: true
  x: number
  y: number
  usedNestedVisual: boolean
  nestedName: string | null
}

async function findClickPoint(page: Page, id: string, fromNestedVisual = false): Promise<ClickPoint> {
  const point = await page.evaluate(
    ({ id, fromNestedVisual }) => {
      const win = window as WindowWithExtras
      const g = win.__GAME__
      if (!g) return { ok: false as const, reason: 'missing-game' }
      if (!win.__lodge) return { ok: false as const, reason: 'missing-project' }
      const entry = g.registry.get(id)
      if (!entry) return { ok: false as const, reason: 'missing-entry' }
      if (!entry.active || !g.registry.isVisibleChain(entry.proxy)) {
        return { ok: false as const, reason: 'entry-inactive-or-hidden' }
      }
      let targetObject: any = entry.proxy
      let usedNestedVisual = false
      let nestedName: string | null = null
      if (fromNestedVisual) {
        let nestedMesh: any = null
        entry.object.traverse((obj: any) => {
          if (nestedMesh === null && obj.isMesh) nestedMesh = obj
        })
        if (nestedMesh !== null) {
          targetObject = nestedMesh
          usedNestedVisual = true
          nestedName = (nestedMesh.name || nestedMesh.uuid) as string
        }
      }
      targetObject.updateWorldMatrix(true, false)
      g.tmpBox.setFromObject(targetObject)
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
        if (document.elementFromPoint(cx, cy)?.id !== 'game-canvas') continue
        return { ok: true as const, x: cx, y: cy, usedNestedVisual, nestedName }
      }
      return {
        ok: false as const,
        reason: 'no-pixel',
        screenX: p.x,
        screenY: p.y,
        state: g.interactionState,
        focusedId: g.selected?.id ?? null,
      }
    },
    { id, fromNestedVisual },
  )
  expect(point.ok, `click point for ${id}: ${JSON.stringify(point)}`).toBe(true)
  if (!point.ok) throw new Error(`No click point for ${id}`)
  return point
}

async function clickTarget(page: Page, id: string) {
  const point = await findClickPoint(page, id)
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

test('drag orbits the camera without walking, selecting, or firing an action', async ({ page }) => {
  test.setTimeout(60_000)
  await boot(page)
  await stopAndPrepare(page)
  await installEventLog(page)
  const viewport = page.viewportSize()
  if (viewport === null) throw new Error('missing viewport')
  const before = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    return {
      position: {
        x: g.player.position.x as number,
        y: g.player.position.y as number,
        z: g.player.position.z as number,
      },
      selected: (g.selected?.id ?? null) as string | null,
      state: g.interactionState as string,
      camera: g.iso.camera.position.toArray() as number[],
      evidence: [...g.caseFile.listIds()] as string[],
      gates: [...g.gateTracker.unlocked] as string[],
    }
  })

  const startX = viewport.width / 2
  const startY = viewport.height * 0.35
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + Math.min(220, viewport.width * 0.3), startY + 20, { steps: 10 })
  await page.mouse.up()
  await tick(page, 2)

  const after = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    return {
      position: {
        x: g.player.position.x as number,
        y: g.player.position.y as number,
        z: g.player.position.z as number,
      },
      selected: (g.selected?.id ?? null) as string | null,
      state: g.interactionState as string,
      camera: g.iso.camera.position.toArray() as number[],
      lookId: (g.lookId ?? null) as string | null,
      evidence: [...g.caseFile.listIds()] as string[],
      gates: [...g.gateTracker.unlocked] as string[],
    }
  })
  expect(after.camera).not.toEqual(before.camera)
  expect(after.position).toEqual(before.position)
  expect(after.selected).toBeNull()
  expect(after.state).toBe('idle')
  expect(after.lookId).toBeNull()
  expect(after.evidence).toEqual(before.evidence)
  expect(after.gates).toEqual(before.gates)

  const d = await getDiagnostics(page)
  expect(d.focusedId).toBeNull()
  expect(d.inRange).toBe(false)
  expect(d.interactionState).toBe('idle')
  const fired = await page.evaluate(() => {
    const log = (window as WindowWithExtras).__events ?? []
    const names = ['look:enter', 'look:exit', 'examine:start', 'examine:complete', 'tag:requested', 'evidence:filed', 'gate:unlocked']
    return log.map((entry) => entry.name).filter((name) => names.includes(name))
  })
  expect(fired).toEqual([])
})

test('pinch and phone zoom buttons zoom the camera without walking or clicking', async ({ page }) => {
  test.setTimeout(60_000)
  await boot(page)
  await stopAndPrepare(page)
  await installEventLog(page)
  const viewport = page.viewportSize()
  if (viewport === null) throw new Error('missing viewport')
  const touch = await page.evaluate(
    () => window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0,
  )
  const snapshot = () =>
    page.evaluate(() => {
      const g = (window as WindowWithExtras).__GAME__
      return {
        distance: g.iso.distance as number,
        player: {
          x: g.player.position.x as number,
          y: g.player.position.y as number,
          z: g.player.position.z as number,
        },
        selected: (g.selected?.id ?? null) as string | null,
        state: g.interactionState as string,
        evidence: [...g.caseFile.listIds()] as string[],
      }
    })
  const before = await snapshot()
  const cx = viewport.width / 2
  const cy = viewport.height / 2

  const pinch = (from: number, to: number) =>
    page.evaluate(
      ({ cx, cy, from, to }) => {
        const g = (window as WindowWithExtras).__GAME__
        const canvas = document.querySelector('#game-canvas') as HTMLCanvasElement
        const fire = (type: string, id: number, x: number, y: number): void => {
          canvas.dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              cancelable: true,
              pointerId: id,
              pointerType: 'touch',
              isPrimary: id === 1,
              clientX: x,
              clientY: y,
              button: 0,
              buttons: 1,
            }),
          )
        }
        fire('pointerdown', 1, cx - from, cy)
        fire('pointerdown', 2, cx + from, cy)
        const start = g.iso.distance as number
        for (let step = 1; step <= 4; step += 1) {
          const half = from + ((to - from) * step) / 4
          fire('pointermove', 1, cx - half, cy)
          fire('pointermove', 2, cx + half, cy)
        }
        const end = g.iso.distance as number
        fire('pointerup', 1, cx - to, cy)
        fire('pointerup', 2, cx + to, cy)
        return { start, end }
      },
      { cx, cy, from, to },
    )

  // Spreading two fingers zooms in; pinching them together zooms out.
  const zoomIn = await pinch(50, 110)
  expect(zoomIn.end).toBeLessThan(zoomIn.start * 0.7)
  expect(zoomIn.end).toBeGreaterThanOrEqual(8)
  const zoomOut = await pinch(110, 55)
  expect(zoomOut.end).toBeGreaterThan(zoomOut.start * 1.4)
  expect(zoomOut.end).toBeLessThanOrEqual(60)

  const after = await snapshot()
  expect(after.player).toEqual(before.player)
  expect(after.selected).toBeNull()
  expect(after.state).toBe('idle')
  expect(after.evidence).toEqual(before.evidence)
  const fired = await page.evaluate(() => {
    const log = (window as WindowWithExtras).__events ?? []
    const names = ['look:enter', 'examine:start', 'tag:requested', 'evidence:filed', 'gate:unlocked']
    return log.map((entry) => entry.name).filter((name) => names.includes(name))
  })
  expect(fired).toEqual([])

  if (touch) {
    await expect(page.locator('#hint')).toContainText('Pinch to zoom')
    const zoomInButton = page.locator('#zoom-in')
    const zoomOutButton = page.locator('#zoom-out')
    await expect(zoomInButton).toBeVisible()
    await expect(zoomOutButton).toBeVisible()
    await expect(zoomInButton).toHaveAttribute('aria-label', 'Zoom in')
    await expect(zoomOutButton).toHaveAttribute('aria-label', 'Zoom out')
    const inBox = await zoomInButton.boundingBox()
    const outBox = await zoomOutButton.boundingBox()
    expect(inBox).not.toBeNull()
    expect(outBox).not.toBeNull()
    expect(inBox!.width).toBeGreaterThanOrEqual(44)
    expect(inBox!.height).toBeGreaterThanOrEqual(44)
    expect(outBox!.width).toBeGreaterThanOrEqual(44)
    expect(outBox!.height).toBeGreaterThanOrEqual(44)
    expect(inBox!.x).toBeGreaterThanOrEqual(0)
    expect(inBox!.y).toBeGreaterThanOrEqual(0)
    expect(outBox!.y + outBox!.height).toBeLessThanOrEqual(viewport.height)
    const soundBox = await page.locator('#sound-controls').boundingBox()
    expect(soundBox).not.toBeNull()
    expect(inBox!.x + inBox!.width).toBeLessThan(soundBox!.x)

    const beforeButton = await snapshot()
    await zoomInButton.tap()
    const afterIn = await snapshot()
    expect(afterIn.distance).toBeLessThan(beforeButton.distance)
    await zoomOutButton.tap()
    const afterOut = await snapshot()
    expect(afterOut.distance).toBeGreaterThan(afterIn.distance)
    expect(afterOut.player).toEqual(beforeButton.player)
    expect(afterOut.state).toBe('idle')
  } else {
    await expect(page.locator('#zoom-in')).toBeHidden()
    await expect(page.locator('#zoom-out')).toBeHidden()
    await expect(page.locator('#hint')).toContainText('Scroll to zoom')
  }
})

test('a click on a nested visual object resolves through its hit proxy', async ({ page }) => {
  test.setTimeout(60_000)
  await boot(page)
  await stopAndPrepare(page)
  const meta = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    const entry = g.registry.get('lodge.commodore')
    let childMeshes = 0
    entry.object.traverse((obj: any) => {
      if (obj.isMesh) childMeshes += 1
    })
    return {
      objectIsGroup: entry.object.isGroup === true,
      childMeshes,
      proxyId: entry.proxy.userData.interactableId as string,
    }
  })
  expect(meta.objectIsGroup).toBe(true)
  expect(meta.childMeshes).toBeGreaterThan(1)
  expect(meta.proxyId).toBe('lodge.commodore')

  const point = await findClickPoint(page, 'lodge.commodore', true)
  expect(point.usedNestedVisual).toBe(true)
  expect(point.nestedName).not.toBeNull()
  await page.mouse.click(point.x, point.y)
  const clicked = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    return { selected: (g.selected?.id ?? null) as string | null, state: g.interactionState as string }
  })
  expect(clicked.selected).toBe('lodge.commodore')
  expect(clicked.state).toBe('walking')
  const walk = await stepUntil(page, 'notWalking')
  expect(walk.state, JSON.stringify(walk)).toBe('inRange')
  const d = await getDiagnostics(page)
  expect(d.focusedId).toBe('lodge.commodore')
  expect(d.interactionState).toBe('inRange')
  await expect(page.locator('#action-button')).toHaveText('Look')
})

test('an object click walks to a valid stand point before showing the action', async ({ page }) => {
  test.setTimeout(60_000)
  await boot(page)
  await stopAndPrepare(page)
  await installEventLog(page)
  const targetId = 'lodge.commodore'
  const point = await findClickPoint(page, targetId)
  const before = await getDiagnostics(page)
  await page.mouse.click(point.x, point.y)
  const clicked = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    return {
      selected: (g.selected?.id ?? null) as string | null,
      state: g.interactionState as string,
      actionHidden: (document.querySelector('#action-button') as HTMLButtonElement).hidden,
      lookVisible: document.querySelector('#look-line')?.classList.contains('is-visible') ?? false,
      evidence: [...g.caseFile.listIds()] as string[],
      x: g.player.position.x as number,
      z: g.player.position.z as number,
    }
  })
  expect(clicked.selected).toBe(targetId)
  expect(clicked.state).toBe('walking')
  expect(clicked.actionHidden).toBe(true)
  expect(clicked.lookVisible).toBe(false)
  expect(clicked.evidence).toEqual([])
  expect(Math.hypot(clicked.x - before.player.position.x, clicked.z - before.player.position.z)).toBeLessThan(0.05)
  await tick(page, 1)
  let d = await getDiagnostics(page)
  expect(d.interactionState).toBe('walking')
  expect(d.inRange).toBe(false)
  expect(d.focusedId).toBe(targetId)

  const walk = await stepUntil(page, 'notWalking')
  expect(walk.ok, JSON.stringify(walk)).toBe(true)
  expect(walk.state, JSON.stringify(walk)).toBe('inRange')
  const arrived = await page.evaluate((id) => {
    const g = (window as WindowWithExtras).__GAME__
    const entry = g.registry.get(id)
    const player = g.player.position
    const ground = g.solver.groundAt(player.x, player.z, player.y)
    const clear = g.solver.isClear(player, 0.32)
    g.tmpBox.setFromObject(entry.proxy)
    const box = g.tmpBox
    const nx = Math.min(Math.max(player.x, box.min.x), box.max.x)
    const nz = Math.min(Math.max(player.z, box.min.z), box.max.z)
    const range = Math.hypot(player.x - nx, player.z - nz)
    const stand = entry.standPoint
    return {
      x: player.x as number,
      y: player.y as number,
      z: player.z as number,
      groundY: (ground?.y ?? null) as number | null,
      clear: clear as boolean,
      range: range as number,
      allowedRange: entry.range as number,
      standDistance: Math.hypot(player.x - stand.x, player.z - stand.z) as number,
      focused: (g.selected?.id ?? null) as string | null,
      state: g.interactionState as string,
    }
  }, targetId)
  expect(arrived.clear).toBe(true)
  expect(arrived.groundY).not.toBeNull()
  expect(arrived.y).toBeCloseTo(arrived.groundY as number, 2)
  expect(arrived.range).toBeLessThanOrEqual(arrived.allowedRange + 0.05)
  expect(arrived.standDistance).toBeLessThan(1.3)
  expect(arrived.focused).toBe(targetId)
  expect(arrived.state).toBe('inRange')
  expect(Math.hypot(arrived.x - before.player.position.x, arrived.z - before.player.position.z)).toBeGreaterThan(0.5)

  d = await getDiagnostics(page)
  expect(d.inRange).toBe(true)
  expect(d.interactionState).toBe('inRange')
  expect(d.focusedId).toBe(targetId)
  expect(d.evidence).toEqual([])
  expect(d.gates).toEqual([])
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Look')
  const description = await page.evaluate(
    (id) => (window as WindowWithExtras).__GAME__.registry.get(id).description as string,
    targetId,
  )
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText(description)
  expect(
    (await eventPayloads(page, 'look:enter')).filter((payload) => payload.objectId === targetId),
  ).toEqual([{ objectId: targetId }])
})

test('examine is unavailable out of range and files evidence only once', async ({ page }) => {
  test.setTimeout(60_000)
  await boot(page)
  await stopAndPrepare(page)
  await installEventLog(page)
  await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.player.spawn(4.5, 3.45, 3.5, 0)
  })
  await tick(page, 1)
  let d = await getDiagnostics(page)
  expect(d.storey).toBe(1)

  const point = await findClickPoint(page, '1a.lighter')
  await page.mouse.click(point.x, point.y)
  await tick(page, 1)
  d = await getDiagnostics(page)
  expect(d.focusedId).toBe('1a.lighter')
  expect(d.interactionState).toBe('walking')
  expect(d.inRange).toBe(false)
  await expect(page.locator('#action-button')).toBeHidden()

  // E out of range (still walking) does nothing.
  await page.keyboard.press('e')
  await tick(page, 1)
  d = await getDiagnostics(page)
  expect(d.interactionState).toBe('walking')
  expect(d.evidence).toEqual([])
  expect(await eventPayloads(page, 'examine:start')).toEqual([])
  expect(await eventPayloads(page, 'examine:complete')).toEqual([])

  const walk = await stepUntil(page, 'notWalking')
  expect(walk.state, JSON.stringify(walk)).toBe('inRange')
  d = await getDiagnostics(page)
  expect(d.inRange).toBe(true)
  expect(d.evidence).toEqual([])
  await expect(page.locator('#action-button')).toBeVisible()
  await expect(page.locator('#action-button')).toHaveText('Examine')

  // First E starts the held examine beat. A second E cannot file twice.
  await page.keyboard.press('e')
  await tick(page, 1)
  d = await getDiagnostics(page)
  expect(d.interactionState).toBe('acting')
  expect(d.evidence).toEqual([])
  await expect(page.locator('#action-button')).toBeHidden()
  await page.keyboard.press('e')
  await tick(page, 1)
  expect((await eventPayloads(page, 'examine:start')).length).toBe(1)
  expect(await eventPayloads(page, 'evidence:filed')).toEqual([])

  const examined = await stepUntil(page, 'examineDone')
  expect(examined.ok, JSON.stringify(examined)).toBe(true)
  d = await getDiagnostics(page)
  expect(d.interactionState).toBe('inRange')
  expect(d.inRange).toBe(true)
  expect(d.evidence).toEqual(['lighter'])
  expect(d.filedCount).toBe(1)
  expect(await eventPayloads(page, 'examine:complete')).toEqual([{ objectId: '1a.lighter' }])
  expect(await eventPayloads(page, 'evidence:filed')).toEqual([
    { evidenceId: 'lighter', sourceObject: '1a.lighter' },
  ])
  await expect(page.locator('#look-line')).toHaveClass(/is-examine/)
  await expect(page.locator('#action-button')).toHaveText('Look')

  // Look after examining does not file again.
  await page.keyboard.press('e')
  await tick(page, 2)
  d = await getDiagnostics(page)
  expect(d.evidence).toEqual(['lighter'])
  expect(d.filedCount).toBe(1)
  expect((await eventPayloads(page, 'examine:start')).length).toBe(1)
  expect((await eventPayloads(page, 'evidence:filed')).length).toBe(1)
})

test('look does not file evidence or open a gate', async ({ page }) => {
  test.setTimeout(60_000)
  await boot(page)
  await stopAndPrepare(page)
  await installEventLog(page)
  const walk = await clickTarget(page, 'lodge.commodore')
  expect(walk.state).toBe('inRange')
  await expect(page.locator('#action-button')).toHaveText('Look')

  await page.keyboard.press('e')
  await tick(page, 2)
  const d = await getDiagnostics(page)
  expect(d.focusedId).toBe('lodge.commodore')
  expect(d.interactionState).toBe('inRange')
  expect(d.evidence).toEqual([])
  expect(d.filedCount).toBe(0)
  expect(d.gates).toEqual([])
  expect(d.bagged).toEqual([])
  expect(await eventPayloads(page, 'examine:start')).toEqual([])
  expect(await eventPayloads(page, 'evidence:filed')).toEqual([])
  const lookEnters = (await eventPayloads(page, 'look:enter')).filter(
    (payload) => payload.objectId === 'lodge.commodore',
  )
  expect(lookEnters).toEqual([{ objectId: 'lodge.commodore' }])
  await expect(page.locator('#look-line')).toHaveClass(/is-visible/)
  await expect(page.locator('#look-line')).toHaveText('A beige 1993 Holden Commodore, unmarked.')
})

test('tag is unavailable before examine and before Moretti has joined', async ({ page }) => {
  test.setTimeout(60_000)
  await boot(page)
  await stopAndPrepare(page)
  await installEventLog(page)
  await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.player.spawn(-2.15, 0, 1.8, 0)
  })
  await tick(page, 1)
  const waiting = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    return {
      hasJoined: g.moretti.hasJoined as boolean,
      state: g.moretti.state as string,
    }
  })
  expect(waiting).toEqual({ hasJoined: false, state: 'waiting' })

  await clickTarget(page, 'lodge.diary')
  let d = await getDiagnostics(page)
  expect(d.morettiState).toBe('waiting')
  expect(d.evidence).toEqual([])
  await expect(page.locator('#action-button')).toHaveText('Examine')
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.currentActionLabel())).toBe('Examine')

  // Examine the diary. Moretti has still not joined, so Tag stays unavailable.
  await page.keyboard.press('e')
  await tick(page, 1)
  const examined = await stepUntil(page, 'examineDone')
  expect(examined.ok, JSON.stringify(examined)).toBe(true)
  d = await getDiagnostics(page)
  expect(d.evidence).toEqual(['diary'])
  expect(d.morettiState).toBe('waiting')
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.moretti.hasJoined as boolean)).toBe(false)
  await expect(page.locator('#action-button')).toHaveText('Look')
  await page.keyboard.press('e')
  await tick(page, 2)
  d = await getDiagnostics(page)
  expect(await eventPayloads(page, 'tag:requested')).toEqual([])
  expect(d.bagged).toEqual([])
  expect(
    await page.evaluate(() => {
      const g = (window as WindowWithExtras).__GAME__
      return {
        tagInProgressId: (g.tagInProgressId ?? null) as string | null,
        morettiState: g.moretti.state as string,
      }
    }),
  ).toEqual({ tagInProgressId: null, morettiState: 'waiting' })

  // Bring Miller near Moretti so he joins, then return to the table.
  await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.player.spawn(2.2, -0.72, -2.9, 0)
  })
  await tick(page, 3)
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.moretti.hasJoined as boolean)).toBe(true)
  await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.player.spawn(-2.15, 0, 1.8, 0)
  })
  await tick(page, 1)
  await clickTarget(page, 'lodge.diary')
  d = await getDiagnostics(page)
  expect(d.morettiState).toBe('following')
  await expect(page.locator('#action-button')).toHaveText('Tag')

  await page.keyboard.press('e')
  await tick(page, 1)
  d = await getDiagnostics(page)
  expect(d.morettiState).toBe('approaching')
  expect(await eventPayloads(page, 'tag:requested')).toEqual([{ objectId: 'lodge.diary' }])
  await expect(page.locator('#action-button')).toBeHidden()

  // A second E while Moretti is on the way does not queue another tag.
  await page.keyboard.press('e')
  await tick(page, 2)
  expect(await eventPayloads(page, 'tag:requested')).toEqual([{ objectId: 'lodge.diary' }])
})

test('keyboard controls drive actions, dialogue, and the notebook', async ({ page }) => {
  test.setTimeout(90_000)
  await boot(page)
  await stopAndPrepare(page)

  // Dialogue at reception: E to talk, 1/F/Space to advance, Esc to leave.
  await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.player.spawn(0, 0, 3, 0)
  })
  await tick(page, 1)
  await clickTarget(page, 'rosie')
  await expect(page.locator('#action-button')).toHaveText('Talk')
  await page.keyboard.press('e')
  await tick(page, 1)
  let d = await getDiagnostics(page)
  expect(d.dialogue).toEqual({ active: true, graphId: 'rosie.reception', nodeId: 'found' })
  await page.keyboard.press('1')
  await tick(page, 1)
  expect((await getDiagnostics(page)).dialogue.nodeId).toBe('what')
  await page.keyboard.press('f')
  await tick(page, 1)
  expect((await getDiagnostics(page)).dialogue.nodeId).toBe('parlour')
  await page.keyboard.press('Space')
  await tick(page, 1)
  expect((await getDiagnostics(page)).dialogue.nodeId).toBe('done')
  await page.keyboard.press('Escape')
  await tick(page, 1)
  d = await getDiagnostics(page)
  expect(d.dialogue).toEqual({ active: false, graphId: null, nodeId: null })
  expect(d.interactionState).toBe('idle')

  // File two clues in Room 1A with E, then use notebook keys.
  await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.player.spawn(4.5, 3.45, 1.4, 0)
  })
  await tick(page, 1)
  for (const id of ['1a.lighter', '1a.needle'] as const) {
    await clickTarget(page, id)
    await expect(page.locator('#action-button')).toHaveText('Examine')
    await page.keyboard.press('e')
    await tick(page, 1)
    const done = await stepUntil(page, 'examineDone')
    expect(done.ok, `examine ${id}: ${JSON.stringify(done)}`).toBe(true)
  }
  d = await getDiagnostics(page)
  expect(d.evidence).toEqual(['needle', 'lighter'])

  await page.keyboard.press('n')
  await tick(page, 1)
  expect((await getDiagnostics(page)).notebookOpen).toBe(true)
  await expect(page.locator('.notebook')).toHaveClass(/is-open/)
  const readNotebook = () =>
    page.evaluate(() => {
      const selected = document.querySelector('.notebook-item.is-selected') as HTMLElement | null
      const items = Array.from(document.querySelectorAll('.notebook-item')).map((el) => el.textContent ?? '')
      const active = document.activeElement as HTMLElement | null
      return {
        selected: selected?.textContent ?? null,
        active: active?.textContent ?? null,
        items,
      }
    })
  let notebook = await readNotebook()
  expect(notebook.items).toEqual(['Syringe', 'Cigarette lighter'])
  // The notebook keeps the first clue filed in this run selected: the lighter.
  expect(notebook.selected).toBe('Cigarette lighter')
  expect(notebook.active).toBe('Cigarette lighter')
  await page.keyboard.press('ArrowDown')
  notebook = await readNotebook()
  expect(notebook.selected).toBe('Syringe')
  expect(notebook.active).toBe('Syringe')
  await page.keyboard.press('ArrowDown')
  expect((await readNotebook()).selected).toBe('Cigarette lighter')
  await page.keyboard.press('ArrowUp')
  expect((await readNotebook()).selected).toBe('Syringe')
  await page.keyboard.press('Enter')
  notebook = await readNotebook()
  expect(notebook.selected).toBe('Syringe')
  await expect(page.locator('.notebook-detail h2')).toHaveText('Syringe')

  await page.keyboard.press('n')
  await tick(page, 1)
  d = await getDiagnostics(page)
  expect(d.notebookOpen).toBe(false)
  expect(await page.evaluate(() => document.activeElement?.id ?? '')).toBe('game-canvas')
  await page.keyboard.press('n')
  await tick(page, 1)
  expect((await getDiagnostics(page)).notebookOpen).toBe(true)
  await page.keyboard.press('Escape')
  await tick(page, 1)
  d = await getDiagnostics(page)
  expect(d.notebookOpen).toBe(false)
  expect(d.interactionState).toBe('idle')
})

test('touch or tap shows and uses the action button', async ({ page }) => {
  test.setTimeout(60_000)
  await boot(page)
  await stopAndPrepare(page)
  const touch = await page.evaluate(
    () => window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0,
  )
  await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.player.spawn(4.5, 3.45, 1.4, 0)
  })
  await tick(page, 1)

  const point = await findClickPoint(page, '1a.lighter')
  if (touch) {
    await page.touchscreen.tap(point.x, point.y)
  } else {
    await page.mouse.click(point.x, point.y)
  }
  await tick(page, 1)
  let d = await getDiagnostics(page)
  expect(d.focusedId).toBe('1a.lighter')
  expect(d.interactionState).toBe('walking')
  const walk = await stepUntil(page, 'notWalking')
  expect(walk.state, JSON.stringify(walk)).toBe('inRange')

  const button = page.locator('#action-button')
  await expect(button).toBeVisible()
  await expect(button).toHaveText('Examine')
  const box = await button.boundingBox()
  expect(box).not.toBeNull()
  if (touch) {
    expect(box!.width).toBeGreaterThanOrEqual(44)
    expect(box!.height).toBeGreaterThanOrEqual(44)
    expect(await page.locator('#hint').textContent()).toContain('Tap')
    await button.tap()
  } else {
    await button.click()
  }
  await tick(page, 1)
  d = await getDiagnostics(page)
  expect(d.interactionState).toBe('acting')
  expect(d.evidence).toEqual([])
  const done = await stepUntil(page, 'examineDone')
  expect(done.ok, JSON.stringify(done)).toBe(true)
  d = await getDiagnostics(page)
  expect(d.evidence).toEqual(['lighter'])
  expect(d.filedCount).toBe(1)
  await expect(page.locator('#look-line')).toHaveClass(/is-examine/)
  await expect(page.locator('#look-line')).toHaveText("Mahoney's Bar on the base.")
})
