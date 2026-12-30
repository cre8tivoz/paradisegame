import { expect, test, type Page } from '@playwright/test'

/**
 * The follow camera, free walking, and what fades out of the way.
 * Everything here steps the game by hand, so nothing depends on frame rate.
 */

type Win = Window & { __GAME__?: any; __freeroam?: any }

async function boot(page: Page, query = ''): Promise<string[]> {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`/${query}`)
  // The loading screen goes once the game is running.
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 1)
  await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    window.__THREE_GAME_TEST_HOOKS__?.skipTitleCard()
    g.loop.stop()
    g.renderer.render = () => {}
    let elapsed = 10
    win.__freeroam = {
      step(seconds: number) {
        for (let t = 0; t < seconds; t += 1 / 30) {
          elapsed += 1 / 30
          g.update(1 / 30, elapsed)
        }
      },
      place(x: number, y: number, z: number, facing: number) {
        g.player.spawn(x, y, z, facing)
        window.__THREE_GAME_TEST_HOOKS__?.setCameraView('follow')
      },
      state() {
        const p = g.player.position
        const c = g.iso.camera.position
        return {
          x: p.x as number,
          y: p.y as number,
          z: p.z as number,
          speed: g.player.speed as number,
          camera: [c.x, c.y, c.z] as number[],
          gap: Math.hypot(c.x - p.x, c.z - p.z) as number,
          selected: (g.selected?.id ?? null) as string | null,
          state: g.interactionState as string,
        }
      },
    }
  })
  return errors
}

const step = (page: Page, seconds: number) => page.evaluate((s) => (window as Win).__freeroam.step(s), seconds)
const place = (page: Page, x: number, y: number, z: number, facing: number) =>
  page.evaluate((a) => (window as Win).__freeroam.place(...a), [x, y, z, facing])
const state = (page: Page) => page.evaluate(() => (window as Win).__freeroam.state())

test('WASD walks relative to the camera, Shift runs, and letting go stops', async ({ page }) => {
  const errors = await boot(page)
  await place(page, 0, 0, 1.2, 0)
  const start = await state(page)
  await page.keyboard.down('KeyW')
  await step(page, 0.8)
  const walked = await state(page)
  // Camera is behind him, so forward is the way he faces: +Z.
  expect(walked.z - start.z).toBeGreaterThan(1)
  expect(Math.abs(walked.x - start.x)).toBeLessThan(0.1)
  expect(walked.speed).toBeGreaterThan(1.9)
  expect(walked.speed).toBeLessThan(2.4)

  await place(page, -8, -0.72, -3.3, Math.PI / 2)
  await page.keyboard.down('ShiftLeft')
  await step(page, 0.8)
  expect((await state(page)).speed).toBeGreaterThan(3.8)
  await page.keyboard.up('ShiftLeft')
  await page.keyboard.up('KeyW')
  await step(page, 0.8)
  const stopped = await state(page)
  expect(stopped.speed).toBe(0)
  await step(page, 0.4)
  expect((await state(page)).x).toBeCloseTo(stopped.x, 5)
  expect(errors).toEqual([])
})

test('walls and furniture stop free walking', async ({ page }) => {
  await boot(page, '?start=1a')
  for (const facing of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    await place(page, 4.5, 3.45, 2.6, facing)
    await page.keyboard.down('KeyW')
    await step(page, 3)
    await page.keyboard.up('KeyW')
    const end = await state(page)
    expect(end.y).toBeCloseTo(3.45, 2)
    expect(end.x).toBeGreaterThan(1.7)
    expect(end.x).toBeLessThan(6.31)
    expect(end.z).toBeGreaterThan(-0.1)
    expect(end.z).toBeLessThan(5.05)
  }
})

test('stairs carry a free walk from the hall to the first floor', async ({ page }) => {
  await boot(page)
  await place(page, -1, 0, 4.7, 0)
  await page.keyboard.down('KeyW')
  await step(page, 3.2)
  await page.keyboard.up('KeyW')
  expect((await state(page)).y).toBeCloseTo(3.45, 2)
})

test('camera stays close behind and turns all the way round', async ({ page }) => {
  await boot(page, '?start=1a')
  await place(page, 4.5, 3.45, 2.6, 0)
  await step(page, 0.5)
  const before = await state(page)
  expect(before.gap).toBeLessThan(6.5)
  expect(before.camera[2]).toBeLessThan(before.z)
  const turned = await page.evaluate(() => {
    const g = (window as Win).__GAME__
    const from = g.iso.yaw as number
    g.iso.onPointerDown(0, 0)
    g.iso.onPointerMove(-1800, 0)
    g.iso.onPointerUp()
    return (g.iso.yaw as number) - from
  })
  expect(turned).toBeGreaterThan(Math.PI * 2)
})

test('things in reach are offered while walking, and dropped on leaving', async ({ page }) => {
  await boot(page, '?start=1a')
  await place(page, 5.0, 3.45, 3.05, Math.PI / 2)
  await page.keyboard.down('KeyW')
  await step(page, 0.4)
  await page.keyboard.up('KeyW')
  await step(page, 0.4)
  const near = await state(page)
  expect(near.selected).toMatch(/^1a\.(magazines|drawer|note|frame)$/)
  expect(near.state).toBe('inRange')
  await expect(page.locator('#action-button')).toBeVisible()

  await page.keyboard.down('KeyS')
  await step(page, 0.9)
  await page.keyboard.up('KeyS')
  await step(page, 0.4)
  expect((await state(page)).selected).not.toBe(near.selected)
})

test('examining moves the camera in, and walking away lets go', async ({ page }) => {
  await boot(page, '?start=1a')
  await page.evaluate(() => {
    const g = (window as Win).__GAME__
    g.selectEntry(g.registry.get('1a.lighter'))
  })
  await step(page, 5)
  expect((await state(page)).state).toBe('inRange')
  await page.keyboard.press('KeyE')
  await step(page, 2)
  const close = await page.evaluate(() => {
    const g = (window as Win).__GAME__
    return {
      focused: g.iso.isFocused as boolean,
      distance: g.iso.camera.position.distanceTo(g.registry.get('1a.lighter').proxy.position) as number,
      filed: g.caseFile.listIds() as string[],
    }
  })
  expect(close.focused).toBe(true)
  expect(close.distance).toBeLessThan(2.2)
  expect(close.filed.length).toBe(1)
  await page.keyboard.down('KeyS')
  await step(page, 0.3)
  await page.keyboard.up('KeyS')
  expect(await page.evaluate(() => (window as Win).__GAME__.iso.isFocused)).toBe(false)
})

test('the wall between camera and Miller comes down, the others stay', async ({ page }) => {
  await boot(page, '?start=1a')
  // Camera out in the hall, looking in through 1A's west wall.
  await place(page, 3.9, 3.45, 3.6, Math.PI / 2)
  await step(page, 1.5)
  const inside = await page.evaluate(() => {
    const g = (window as Win).__GAME__
    const walls = { west: [] as boolean[], east: [] as boolean[] }
    for (const line of g.cutaway.wallLines) {
      if (line.storey !== 1 || line.axis !== 'x') continue
      if (line.solids.length === 0) continue
      const { box } = line.solids[0]
      const x = (box.min.x + box.max.x) / 2
      if (Math.abs(x - 1.68) < 0.1) walls.west.push(line.lowered && line.cut < 3.9)
      if (Math.abs(x - 6.35) < 0.2) walls.east.push(!line.lowered && line.cut > 6.4)
    }
    return { walls, casters: g.cutaway.shadowCasters.visible as boolean }
  })
  expect(inside.walls.west).toContain(true)
  expect(inside.walls.east).toContain(true)
  // Unseen walls must still keep the sun out.
  expect(inside.casters).toBe(true)

  // Zooming right out is the dollhouse: the lid is off, and the walls still throw shadows.
  const overview = await page.evaluate(() => {
    const g = (window as Win).__GAME__
    window.__THREE_GAME_TEST_HOOKS__?.setCameraView('overview')
    g.update(0.05, 60)
    return {
      // One shadow for the walls, one for the ceilings.
      walls: g.cutaway.stand.visible as boolean,
      ceilings: g.cutaway.lids.visible as boolean,
      faded: g.cutaway.furniture.filter((item: any) => item.opacity !== 1).length as number,
    }
  })
  expect(overview).toEqual({ walls: true, ceilings: false, faded: 0 })
})

test('planted feet do not slide', async ({ page }) => {
  await boot(page)
  await place(page, 0, 0, 0.9, 0)
  await page.keyboard.down('KeyW')
  await step(page, 0.7)
  const slide = await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    const root = g.player.billboard.root
    const foot = root.getObjectByName('footL')
    const at = foot.position.clone()
    const runs: number[] = []
    let last: { y: number; z: number } | null = null
    for (let i = 0; i < 45; i += 1) {
      win.__freeroam.step(1 / 60)
      root.updateMatrixWorld(true)
      foot.getWorldPosition(at)
      // Flat on the floor: the ankle is at its lowest.
      if (last !== null && at.y < 0.1 && last.y < 0.1) runs.push(Math.abs(at.z - last.z))
      last = { y: at.y, z: at.z }
    }
    return { samples: runs.length, worst: Math.max(...runs) }
  })
  await page.keyboard.up('KeyW')
  expect(slide.samples).toBeGreaterThan(3)
  // He covers about 7 cm a step here. A planted foot should hardly move.
  expect(slide.worst).toBeLessThan(0.02)
})

test('the thumbstick walks on a touch screen', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const page = await context.newPage()
  await boot(page)
  await place(page, 0, 0, 1.2, 0)
  const stick = page.locator('.move-stick')
  await expect(stick).toBeVisible()
  const box = (await stick.boundingBox())!
  const fire = (type: string, x: number, y: number) =>
    stick.dispatchEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  await fire('pointerdown', cx, cy)
  await fire('pointermove', cx, cy - 34)
  await step(page, 0.8)
  const walked = await state(page)
  expect(walked.z).toBeGreaterThan(2)
  await fire('pointerup', cx, cy - 34)
  await step(page, 0.8)
  expect((await state(page)).speed).toBe(0)
  await context.close()
})

test('the whole Chapter 1 cast is 3D, and phones load the lighter models', async ({ browser }) => {
  for (const phone of [false, true]) {
    const context = await browser.newContext(
      phone ? { viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 }, hasTouch: false, isMobile: false },
    )
    const page = await context.newPage()
    const models: string[] = []
    page.on('response', (r) => {
      if (r.url().endsWith('.glb')) models.push(`${r.status()} ${r.url().split('/').pop()}`)
    })
    const errors = await boot(page)
    const lite = phone ? '-lite' : ''
    expect(models.sort()).toEqual(
      ['constable-a', 'constable-b', 'crystal', 'miller', 'moretti', 'rosie'].map((name) => `200 ${name}${lite}.glb`).sort(),
    )
    const skinned = await page.evaluate(() => {
      const g = (window as Win).__GAME__
      const people = [g.player.billboard, g.rosie.body, g.moretti.body, ...g.lodge.constables]
      return people.map((person: any) => {
        let parts = 0
        person.root.traverse((o: any) => (parts += o.isSkinnedMesh ? 1 : 0))
        return parts
      })
    })
    expect(skinned).toHaveLength(5)
    for (const parts of skinned) expect(parts).toBeGreaterThan(10)
    expect(errors).toEqual([])
    await context.close()
  }
})

test('tape crosses the steps, and the constables lift it over Miller and lower it behind him', async ({ page }) => {
  await boot(page)
  const tape = () =>
    page.evaluate(() => {
      const g = (window as Win).__GAME__
      g.lodge.group.updateMatrixWorld(true)
      const gate = g.lodge.props.tape.getObjectByName('tape-gate')
      const at = gate.geometry.attributes.position
      const v = g.player.position.clone()
      const columns = at.count / 2
      const point = (i: number) => [at.getX(i), (at.getY(i) + at.getY(i + columns)) / 2, at.getZ(i)]
      const [a, b] = g.lodge.constables
      return {
        ends: [point(0), point(columns - 1)],
        middle: point((columns - 1) / 2),
        hands: [a.handPosition('R', v).toArray(), b.handPosition('L', v).toArray()],
      }
    })
  const footpath = -0.72
  const before = await tape()
  // Waist high, from one side of the steps to the other.
  expect(before.ends[0]![0]).toBeLessThan(-0.9)
  expect(before.ends[1]![0]).toBeGreaterThan(0.9)
  expect(before.middle[1]! - footpath).toBeGreaterThan(0.8)
  expect(before.middle[1]! - footpath).toBeLessThan(1.1)

  await place(page, 0, footpath, -4.4, 0)
  await step(page, 2)
  const lifted = await tape()
  lifted.ends.forEach((end, i) => {
    const hand = lifted.hands[i]!
    expect(Math.hypot(end[0]! - hand[0]!, end[1]! - hand[1]!, end[2]! - hand[2]!)).toBeLessThan(0.03)
  })
  // Miller is 1.8 m tall.
  expect(lifted.middle[1]! - footpath).toBeGreaterThan(1.82)

  await place(page, 0, 0, 4, 0)
  await step(page, 2)
  expect((await tape()).middle[1]).toBeCloseTo(before.middle[1]!, 2)
})

test('walking up to the desk with the thumbstick offers Rosie, and the button starts the conversation', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const page = await context.newPage()
  await boot(page)
  const zone = (await page.locator('.move-zone').boundingBox())!
  const fire = (type: string, x: number, y: number) =>
    page.locator('.move-zone').dispatchEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })
  // Wherever he ends up along the desk, and with the ashtray right in front of her.
  for (const x of [3.0, 3.5, 3.9]) {
    await place(page, x, 0, 0.6, Math.atan2(3.5 - x, 2.55))
    // The stick comes to the thumb, not the other way round.
    const tx = zone.x + 60
    const ty = zone.y + 70
    await fire('pointerdown', tx, ty)
    await fire('pointermove', tx, ty - 34)
    await step(page, 1.2)
    await fire('pointerup', tx, ty - 34)
    await step(page, 0.6)
    expect((await state(page)).selected).toBe('rosie')
    const button = page.locator('#action-button')
    await expect(button).toHaveText('Talk')
    await expect(button).toHaveAttribute('data-name', 'to Rosie')
  }
  // The ashtray is still there to look at, on its own button.
  await expect(page.locator('.reach-button[data-id="lodge.ashtray"]')).toBeVisible()
  await page.locator('#action-button').tap()
  await expect(page.locator('.dialogue')).toBeVisible()
  expect(await page.evaluate(() => (window as Win).__GAME__.activeDialogueGraph.id)).toBe('rosie.reception')
  await context.close()
})

test('a quick tap in the thumbstick area still taps the scene', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const page = await context.newPage()
  await boot(page)
  await place(page, 0, 0, 1.2, 0)
  const zone = (await page.locator('.move-zone').boundingBox())!
  await page.touchscreen.tap(zone.x + zone.width - 20, zone.y + 30)
  await step(page, 0.1)
  expect((await state(page)).state).toBe('walking')
  await context.close()
})

test('Moretti walks after Miller and gets down to bag evidence', async ({ page }) => {
  await boot(page)
  await place(page, 0, -0.72, -3.2, 0)
  await step(page, 0.3)
  await place(page, -3.5, -0.72, -6.4, 0)
  await step(page, 0.8)
  const walking = await page.evaluate(() => {
    const g = (window as Win).__GAME__
    return { state: g.moretti.state as string, move: g.moretti.body.move as number }
  })
  expect(walking.state).toBe('following')
  expect(walking.move).toBeGreaterThan(0.8)

  const down = await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    const at = g.moretti.position.clone()
    g.moretti.sendTo(at.clone().add({ x: 0.4, y: 0, z: 0 }), at.clone(), 'test')
    let deepest = 0
    let bagged = ''
    g.moretti.onBagged = (id: string) => (bagged = id)
    for (let i = 0; i < 60 && bagged === ''; i += 1) {
      win.__freeroam.step(0.1)
      deepest = Math.max(deepest, g.moretti.body.crouchNow)
    }
    win.__freeroam.step(1)
    return { deepest, bagged, after: g.moretti.body.crouchNow as number }
  })
  expect(down.deepest).toBeGreaterThan(0.6)
  expect(down.bagged).toBe('test')
  expect(down.after).toBeLessThan(0.1)
})

test('people on another floor are not drawn', async ({ page }) => {
  await boot(page, '?start=1a')
  await place(page, 4.5, 3.45, 2.6, 0)
  await step(page, 0.2)
  const shown = () =>
    page.evaluate(() => {
      const g = (window as Win).__GAME__
      return [g.rosie.body, ...g.lodge.constables].map((person: any) => person.body.visible as boolean)
    })
  expect(await shown()).toEqual([false, false, false])
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__?.setCameraView('overview'))
  await step(page, 0.1)
  expect(await shown()).toEqual([true, true, true])
})
