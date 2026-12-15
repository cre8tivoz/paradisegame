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
    if (!win.__GAME__) return { total: 0, visible: 0, hidden: 0 }
    win.__GAME__.scene.traverse((obj: any) => {
      if (obj.isMesh && obj.userData?.kind === 'wall') {
        walls.push(obj)
      }
    })
    const visible = walls.filter(w => w.visible)
    return { total: walls.length, visible: visible.length, hidden: walls.length - visible.length }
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

/**
 * Walk with real pointer clicks and deterministic game steps.
 *
 * The sandbox renders about 2 frames per second, so a 10 metre walk takes
 * about 40 wall-clock seconds under requestAnimationFrame. These tests drive
 * the same click handler, Player and Cutaway.update code at a fixed 50 ms
 * step. That keeps the gameplay logic identical and removes renderer timing.
 */
async function walkTo(page: import('@playwright/test').Page, x: number, z: number) {
  return page.evaluate(({ x, z }) => {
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
    const canvas = document.querySelector('#game-canvas') as HTMLCanvasElement
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', {
        clientX: p.x,
        clientY: p.y,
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
        clientX: p.x,
        clientY: p.y,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        bubbles: true,
      }),
    )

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
      targetX: g.player.targetX,
      targetZ: g.player.targetZ,
    }
  }, { x, z })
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
  await page.mouse.move(400, 300)
  await page.mouse.down()
  await page.mouse.move(400 + deltaX, 300 + deltaY, { steps: 10 })
  await page.mouse.up()
  await stepFrames(page, 2)
}

test.describe('Cutaway system', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('#game-canvas')).toBeVisible()
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10)
  })

  test('ceilings always hidden at start', async ({ page }) => {
    const ceilings = await getCeilingVisibility(page)
    expect(ceilings.total).toBeGreaterThan(0)
    expect(ceilings.visible).toBe(0)
  })

  test('ground floor visible, ceilings hidden after walking inside', async ({ page }) => {
    test.setTimeout(120_000)
    const walk = await walkTo(page, 0, 3)
    expect(walk.ok, JSON.stringify(walk)).toBe(true)
    expect(walk.z).toBeGreaterThan(1.5)
    expect(Math.abs(walk.y)).toBeLessThan(0.2)

    const state = await getStoreyState(page)
    expect(state.storey).toBe(0)
    expect(Math.abs(state.playerY)).toBeLessThan(0.2)
    expect(state.floors.storey1?.visible ?? 0).toBe(0)

    const ceilings = await getCeilingVisibility(page)
    expect(ceilings.visible).toBe(0)

    const walls = await getWallVisibility(page)
    expect(walls.total).toBeGreaterThan(0)
    expect(walls.hidden).toBeGreaterThan(0)
  })

  test('different walls culled at different azimuths', async ({ page }) => {
    test.setTimeout(120_000)
    const walk = await walkTo(page, 0, 3)
    expect(walk.ok, JSON.stringify(walk)).toBe(true)
    expect(walk.z).toBeGreaterThan(1.5)

    const walls1 = await getWallVisibility(page)
    await dragCamera(page, -300, 0)
    const walls2 = await getWallVisibility(page)
    await dragCamera(page, 600, 0)
    const walls3 = await getWallVisibility(page)
    const counts = [walls1.hidden, walls2.hidden, walls3.hidden]
    expect(walls1.total).toBeGreaterThan(0)
    expect(new Set(counts).size).toBeGreaterThan(1)
  })

  test('first floor - no ceiling above Miller, upper floor and Room 1A shown', async ({ page }) => {
    test.setTimeout(120_000)

    // Street to the hall.
    let walk = await walkTo(page, 0, 3)
    expect(walk.ok, JSON.stringify(walk)).toBe(true)
    expect(Math.abs(walk.y)).toBeLessThan(0.2)

    // Hall to the stair foot, then up the main stairs in two floor clicks.
    walk = await walkTo(page, -1, 4.8)
    expect(walk.ok, JSON.stringify(walk)).toBe(true)
    walk = await walkTo(page, -1, 7.5)
    expect(walk.ok, JSON.stringify(walk)).toBe(true)
    expect(walk.y).toBeGreaterThan(0.8)
    walk = await walkTo(page, -1, 10.0)
    expect(walk.ok, JSON.stringify(walk)).toBe(true)
    expect(walk.y).toBeGreaterThan(3.1)

    // Landing to Room 1A.
    walk = await walkTo(page, 0.4, 10.0)
    expect(walk.ok, JSON.stringify(walk)).toBe(true)
    walk = await walkTo(page, 1.2, 3.97)
    expect(walk.ok, JSON.stringify(walk)).toBe(true)
    walk = await walkTo(page, 2.4, 3.97)
    expect(walk.ok, JSON.stringify(walk)).toBe(true)
    walk = await walkTo(page, 4.5, 3.5)
    expect(walk.ok, JSON.stringify(walk)).toBe(true)
    expect(walk.x).toBeGreaterThan(1.75)
    expect(walk.z).toBeGreaterThan(3.0)

    const state = await getStoreyState(page)
    expect(state.storey).toBe(1)
    expect(Math.abs(state.playerY - 3.45)).toBeLessThan(0.2)
    expect(state.roofVisible).toBe(false)
    expect(state.floors.storey1?.total ?? 0).toBeGreaterThan(0)
    expect(state.floors.storey1?.visible ?? 0).toBeGreaterThan(0)

    const ceilings = await getCeilingVisibility(page)
    expect(ceilings.total).toBeGreaterThan(0)
    expect(ceilings.visible).toBe(0)

    const walls = await getWallVisibility(page)
    expect(walls.total).toBeGreaterThan(0)
    expect(walls.hidden).toBeGreaterThan(0)
  })
})
