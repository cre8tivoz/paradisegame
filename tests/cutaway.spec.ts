import { expect, test } from '@playwright/test'

interface WindowWithExtras extends Window {
  __lodge?: { project: (x: number, y: number, z: number) => { x: number; y: number } }
  __GAME__?: any
  __GAME_SCENE__?: any
  __GAME_CAMERA__?: any
  __THREE_GAME_DIAGNOSTICS__?: any
}

async function getCeilingVisibility(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const ceilings: any[] = []
    const win = window as WindowWithExtras
    if (!win.__GAME__) return { total: 0, visible: 0 }
    win.__GAME__.scene.traverse((obj: any) => {
      if (obj.isMesh && obj.userData?.kind === 'ceiling') {
        ceilings.push(obj)
      }
    })
    const visible = ceilings.filter(c => c.visible)
    return { total: ceilings.length, visible: visible.length, visibleNames: visible.map(c => c.name) }
  })
}

async function getWallVisibility(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const walls: any[] = []
    const win = window as WindowWithExtras
    if (!win.__GAME__) return { total: 0, visible: 0, hidden: 0, visibleIds: [] as string[], hiddenIds: [] as string[] }
    win.__GAME__.scene.traverse((obj: any) => {
      if (obj.isMesh && obj.userData?.kind === 'wall') {
        walls.push(obj)
      }
    })
    const visible = walls.filter(w => w.visible)
    const hidden = walls.filter(w => !w.visible)
    return {
      total: walls.length,
      visible: visible.length,
      hidden: hidden.length,
      visibleIds: visible.map(w => w.uuid as string).sort(),
      hiddenIds: hidden.map(w => w.uuid as string).sort(),
    }
  })
}

async function getDiagnostics(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const win = window as WindowWithExtras
    const diag = win.__THREE_GAME_DIAGNOSTICS__
    if (!diag) throw new Error('diagnostics not ready')
    return diag
  })
}

async function getStoreyState(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    const diag = win.__THREE_GAME_DIAGNOSTICS__
    const floors: Record<string, { total: number; visible: number }> = {}
    g.scene.traverse((obj: any) => {
      if (!obj.isMesh || obj.userData?.kind !== 'floor') return
      const key = `storey${obj.userData.storey ?? '?'}`
      floors[key] ??= { total: 0, visible: 0 }
      floors[key].total += 1
      if (obj.visible) floors[key].visible += 1
    })
    return {
      playerY: g.player.position.y,
      playerX: g.player.position.x,
      playerZ: g.player.position.z,
      storey: diag.storey,
      floors,
      roofVisible: g.verandahRoof.visible,
    }
  })
}

async function getRoom1AVisibility(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    const root = g.scene.getObjectByName('room1a')
    const counts: Record<string, { total: number; visible: number }> = {}
    root?.traverse((obj: any) => {
      if (!obj.isMesh) return
      const kind = obj.userData?.kind ?? 'prop'
      counts[kind] ??= { total: 0, visible: 0 }
      counts[kind].total += 1
      if (obj.visible) counts[kind].visible += 1
    })
    return counts
  })
}

const FLOOR_SCAN_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0, 18], [0, -18], [18, 0], [-18, 0],
  [24, 24], [-24, 24], [24, -24], [-24, -24],
  [0, 40], [0, -40], [40, 0], [-40, 0],
  [48, 48], [-48, 48], [48, -48], [-48, -48],
  [0, 70], [0, -70], [70, 0], [-70, 0],
]

/**
 * Walk with real pointer clicks and deterministic game steps.
 *
 * The sandbox renders about 2 frames per second, so a 10 metre walk takes
 * about 40 wall-clock seconds under requestAnimationFrame. These tests drive
 * the same click handler, Player and Cutaway.update code at a fixed 50 ms
 * step. That keeps the gameplay logic identical and removes renderer timing.
 *
 * A floor click must not hit an object proxy. Scan near the projected floor
 * point for a pixel where the game's own picker returns no proxy and returns
 * floor near the requested point.
 */
async function walkTo(page: import('@playwright/test').Page, x: number, z: number) {
  return page.evaluate(({ x, z, offsets }) => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    if (!g || !win.__lodge) return { ok: false, reason: 'missing-game' }
    g.loop.stop()
    g.renderer.render = () => {}

    const playerY = g.player.position.y
    let top: number | null = null
    for (const region of g.floors as Array<{ box: any }>) {
      const box = region.box
      if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) continue
      const floorY = box.max.y
      if (floorY < playerY - 2 || floorY > playerY + 2) continue
      if (top === null || floorY > top) top = floorY
    }
    if (top === null) {
      return { ok: false, reason: 'no-floor-in-band', playerY, x, z }
    }

    const p = win.__lodge.project(x, top, z)
    let click: { x: number; y: number; floorX: number; floorZ: number } | null = null
    for (const [ox, oy] of offsets) {
      const cx = p.x + ox
      const cy = p.y + oy
      if (cx < 1 || cy < 1 || cx > window.innerWidth - 1 || cy > window.innerHeight - 1) continue
      if (g.pickEntryAt(cx, cy) !== undefined) continue
      const floor = g.pickFloorAt(cx, cy)
      if (floor === null) continue
      if (Math.abs(floor.y - top) > 0.1) continue
      if (Math.hypot(floor.x - x, floor.z - z) > 0.9) continue
      click = { x: cx, y: cy, floorX: floor.x, floorZ: floor.z }
      break
    }
    if (click === null) {
      return { ok: false, reason: 'no-clear-floor-click', playerY, x, z, screenX: p.x, screenY: p.y }
    }

    const canvas = document.querySelector('#game-canvas') as HTMLCanvasElement
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', {
        clientX: click.x,
        clientY: click.y,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        buttons: 1,
        bubbles: true,
      }),
    )
    window.dispatchEvent(
      new PointerEvent('pointerup', {
        clientX: click.x,
        clientY: click.y,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        bubbles: true,
      }),
    )
    if (g.selected !== null || g.interactionState !== 'walking') {
      return {
        ok: false,
        reason: 'floor-click-did-not-walk',
        selected: g.selected?.id ?? null,
        state: g.interactionState,
        screenX: click.x,
        screenY: click.y,
      }
    }

    let elapsed = typeof g.__testElapsed === 'number' ? g.__testElapsed : 0
    let steps = 0
    while (steps < 6000 && g.interactionState === 'walking') {
      elapsed += 0.05
      g.update(0.05, elapsed)
      steps += 1
    }
    g.__testElapsed = elapsed
    return {
      ok: true,
      steps,
      state: g.interactionState,
      x: g.player.position.x,
      y: g.player.position.y,
      z: g.player.position.z,
      floorX: click.floorX,
      floorZ: click.floorZ,
      targetX: x,
      targetZ: z,
      screenX: click.x,
      screenY: click.y,
    }
  }, { x, z, offsets: [...FLOOR_SCAN_OFFSETS] })
}

async function stepFrames(page: import('@playwright/test').Page, count = 2) {
  await page.evaluate((count) => {
    const win = window as WindowWithExtras
    const g = win.__GAME__
    if (!g) return
    g.loop.stop()
    g.renderer.render = () => {}
    let elapsed = typeof g.__testElapsed === 'number' ? g.__testElapsed : 0
    for (let i = 0; i < count; i += 1) {
      elapsed += 0.05
      g.update(0.05, elapsed)
    }
    g.__testElapsed = elapsed
  }, count)
}

async function dragCamera(page: import('@playwright/test').Page, deltaX: number, deltaY: number) {
  const viewport = page.viewportSize()
  if (viewport === null) throw new Error('missing viewport size')
  const startX = viewport.width / 2 - deltaX / 2
  const endX = viewport.width / 2 + deltaX / 2
  const startY = viewport.height / 2 - deltaY / 2
  const endY = viewport.height / 2 + deltaY / 2
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(endX, endY, { steps: 10 })
  await page.mouse.up()
  await stepFrames(page, 2)
}

function expectArrived(walk: any, targetX: number, targetZ: number) {
  expect(walk.ok, JSON.stringify(walk)).toBe(true)
  expect(walk.state, JSON.stringify(walk)).toBe('idle')
  expect(Math.hypot(walk.x - walk.floorX, walk.z - walk.floorZ), JSON.stringify(walk)).toBeLessThan(0.3)
  expect(Math.hypot(walk.x - targetX, walk.z - targetZ), JSON.stringify(walk)).toBeLessThan(1.1)
}

test.describe('Cutaway system', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    // The loading screen goes once the game is running.
    await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
    // Past the opening words, which cover everything until then.
    await page.keyboard.press('Escape')
    await expect(page.locator('.cards:not(.is-leaving)')).toHaveCount(0)
    await expect(page.locator('#game-canvas')).toBeVisible()
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10)
    // The dollhouse rules below belong to the wide view. freeroam.spec.ts covers the follow camera.
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__?.setCameraView('overview'))
  })

  test('ceilings always hidden at start', async ({ page }) => {
    test.setTimeout(60_000)
    const ceilings = await getCeilingVisibility(page)
    expect(ceilings.total).toBeGreaterThan(0)
    expect(ceilings.visible).toBe(0)

    const state = await getStoreyState(page)
    expect(state.storey).toBe(0)
    // The verandah roof is hidden in play so it never covers the rooms.
    expect(state.roofVisible).toBe(false)
    expect(state.floors.storey0?.total ?? 0).toBeGreaterThan(0)
    expect(state.floors.storey0?.visible ?? 0).toBeGreaterThan(0)
    expect(state.floors.storey1?.visible ?? 0).toBe(0)
    expect((await getDiagnostics(page)).storey).toBe(0)

    // First-floor floors, walls and props are all culled from the street view.
    const room1a = await getRoom1AVisibility(page)
    expect(room1a.floor?.total ?? 0).toBeGreaterThan(0)
    expect(room1a.floor?.visible ?? 0).toBe(0)
    expect(room1a.wall?.total ?? 0).toBeGreaterThan(0)
    expect(room1a.wall?.visible ?? 0).toBe(0)
    expect(room1a.prop?.total ?? 0).toBeGreaterThan(0)
    expect(room1a.prop?.visible ?? 0).toBe(0)
  })

  test('ground floor visible, ceilings hidden after walking inside', async ({ page }) => {
    test.setTimeout(60_000)
    const walk = await walkTo(page, 0, 3)
    expectArrived(walk, 0, 3)
    expect(walk.z).toBeGreaterThan(2.5)
    expect(Math.abs(walk.y)).toBeLessThan(0.2)

    await expect.poll(async () => (await getDiagnostics(page)).storey).toBe(0)
    await expect.poll(async () => (await getDiagnostics(page)).player.position.y).toBeLessThan(0.2)
    const state = await getStoreyState(page)
    expect(state.storey).toBe(0)
    expect(Math.abs(state.playerY)).toBeLessThan(0.2)
    expect(state.roofVisible).toBe(false)
    expect(state.floors.storey0?.total ?? 0).toBeGreaterThan(0)
    expect(state.floors.storey0?.visible ?? 0).toBeGreaterThan(0)
    expect(state.floors.storey1?.visible ?? 0).toBe(0)

    const room1a = await getRoom1AVisibility(page)
    expect(room1a.floor?.total ?? 0).toBeGreaterThan(0)
    expect(room1a.floor?.visible ?? 0).toBe(0)
    expect(room1a.wall?.total ?? 0).toBeGreaterThan(0)
    expect(room1a.wall?.visible ?? 0).toBe(0)
    expect(room1a.prop?.total ?? 0).toBeGreaterThan(0)
    expect(room1a.prop?.visible ?? 0).toBe(0)

    const ceilings = await getCeilingVisibility(page)
    expect(ceilings.visible).toBe(0)

    const walls = await getWallVisibility(page)
    expect(walls.total).toBeGreaterThan(0)
    expect(walls.hidden).toBeGreaterThan(0)
  })

  test('different walls culled at different azimuths and drag does not move Miller', async ({ page }) => {
    test.setTimeout(60_000)
    const walk = await walkTo(page, 0, 3)
    expectArrived(walk, 0, 3)
    expect(walk.z).toBeGreaterThan(2.5)

    const viewport = page.viewportSize()
    expect(viewport).not.toBeNull()
    const dragX = Math.min(300, (viewport?.width ?? 0) * 0.35)
    const before = await page.evaluate(() => {
      const win = window as WindowWithExtras
      const g = win.__GAME__
      return {
        x: g.player.position.x as number,
        y: g.player.position.y as number,
        z: g.player.position.z as number,
        selected: (g.selected?.id ?? null) as string | null,
        state: g.interactionState as string,
        camera: g.iso.camera.position.toArray() as number[],
        lookId: (g.lookId ?? null) as string | null,
        evidence: [...g.caseFile.listIds()] as string[],
        gates: [...g.gateTracker.unlocked] as string[],
      }
    })
    const walls1 = await getWallVisibility(page)
    await dragCamera(page, -dragX, 0)
    const walls2 = await getWallVisibility(page)
    const afterFirstDrag = await page.evaluate(() => {
      const g = (window as WindowWithExtras).__GAME__
      return {
        x: g.player.position.x as number,
        y: g.player.position.y as number,
        z: g.player.position.z as number,
        selected: (g.selected?.id ?? null) as string | null,
        state: g.interactionState as string,
        camera: g.iso.camera.position.toArray() as number[],
      }
    })
    await dragCamera(page, dragX * 2, 0)
    const walls3 = await getWallVisibility(page)
    const after = await page.evaluate(() => {
      const win = window as WindowWithExtras
      const g = win.__GAME__
      return {
        x: g.player.position.x as number,
        y: g.player.position.y as number,
        z: g.player.position.z as number,
        selected: (g.selected?.id ?? null) as string | null,
        state: g.interactionState as string,
        camera: g.iso.camera.position.toArray() as number[],
        lookId: (g.lookId ?? null) as string | null,
        evidence: [...g.caseFile.listIds()] as string[],
        gates: [...g.gateTracker.unlocked] as string[],
        diag: win.__THREE_GAME_DIAGNOSTICS__,
      }
    })

    expect(walls1.total).toBeGreaterThan(0)
    expect(walls1.visible).toBeGreaterThan(0)
    expect(afterFirstDrag.camera).not.toEqual(before.camera)
    expect(after.camera).not.toEqual(before.camera)
    expect(new Set([walls1.hiddenIds.join(','), walls2.hiddenIds.join(','), walls3.hiddenIds.join(',')]).size).toBeGreaterThan(1)
    expect(walls2.hiddenIds).not.toEqual(walls1.hiddenIds)
    expect(walls3.hiddenIds).not.toEqual(walls2.hiddenIds)

    // The same drags must not move Miller, select anything, or fire actions.
    for (const point of [afterFirstDrag, after]) {
      expect(point.x).toBeCloseTo(before.x, 5)
      expect(point.y).toBeCloseTo(before.y, 5)
      expect(point.z).toBeCloseTo(before.z, 5)
      expect(point.state).toBe('idle')
    }
    expect(after.selected).toBeNull()
    expect(after.lookId).toBeNull()
    expect(after.evidence).toEqual(before.evidence)
    expect(after.gates).toEqual(before.gates)
    expect(after.diag.focusedId).toBeNull()
    expect(after.diag.inRange).toBe(false)
    expect(after.diag.interactionState).toBe('idle')
  })

  test('first floor - no ceiling above Miller, upper floor and Room 1A shown', async ({ page }) => {
    test.setTimeout(60_000)

    // Street to the hall.
    let walk = await walkTo(page, 0, 3)
    expectArrived(walk, 0, 3)
    expect(walk.z).toBeGreaterThan(2.5)
    expect(Math.abs(walk.y)).toBeLessThan(0.2)

    // Hall to the stair foot, then up the main stairs in two floor clicks.
    walk = await walkTo(page, -1, 4.8)
    expectArrived(walk, -1, 4.8)
    walk = await walkTo(page, -1, 7.5)
    expectArrived(walk, -1, 7.5)
    expect(walk.y).toBeGreaterThan(0.8)
    walk = await walkTo(page, -1, 10.0)
    expectArrived(walk, -1, 10.0)
    expect(walk.y).toBeGreaterThan(3.1)

    // Landing, through the hall doorway, into Room 1A.
    walk = await walkTo(page, 0.4, 10.0)
    expectArrived(walk, 0.4, 10.0)
    walk = await walkTo(page, 1.2, 3.97)
    expectArrived(walk, 1.2, 3.97)
    walk = await walkTo(page, 4.5, 3.5)
    expectArrived(walk, 4.5, 3.5)
    expect(walk.x).toBeGreaterThan(1.75)
    expect(walk.z).toBeGreaterThan(3.0)

    await expect.poll(async () => (await getDiagnostics(page)).storey).toBe(1)
    await expect.poll(async () => (await getDiagnostics(page)).player.position.y).toBeGreaterThan(3.2)
    const diagnosed = await getDiagnostics(page)
    expect(diagnosed.storey).toBe(1)
    expect(Math.abs(diagnosed.player.position.y - 3.45)).toBeLessThan(0.2)
    expect(diagnosed.player.position.x).toBeCloseTo(walk.x, 5)
    expect(diagnosed.player.position.z).toBeCloseTo(walk.z, 5)

    const state = await getStoreyState(page)
    expect(state.storey).toBe(1)
    expect(Math.abs(state.playerY - 3.45)).toBeLessThan(0.2)
    expect(state.roofVisible).toBe(false)
    expect(state.floors.storey0?.visible ?? 0).toBeGreaterThan(0)
    expect(state.floors.storey1?.total ?? 0).toBeGreaterThan(0)
    expect(state.floors.storey1?.visible).toBe(state.floors.storey1?.total)

    const room1a = await getRoom1AVisibility(page)
    expect(room1a.floor?.total ?? 0).toBeGreaterThan(0)
    expect(room1a.floor?.visible).toBe(room1a.floor?.total)
    expect(room1a.wall?.total ?? 0).toBeGreaterThan(0)
    expect(room1a.wall?.visible ?? 0).toBeGreaterThan(0)
    expect(room1a.prop?.total ?? 0).toBeGreaterThan(0)
    expect(room1a.prop?.visible).toBe(room1a.prop?.total)

    const ceilings = await getCeilingVisibility(page)
    expect(ceilings.total).toBeGreaterThan(0)
    expect(ceilings.visible).toBe(0)

    const walls = await getWallVisibility(page)
    expect(walls.total).toBeGreaterThan(0)
    expect(walls.hidden).toBeGreaterThan(0)
  })
})
