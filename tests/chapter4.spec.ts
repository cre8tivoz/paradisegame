import { expect, test, type Page } from '@playwright/test'

/*
 * Chapter 4, "Two Pairs of Hands". Driven through the game's own buttons and
 * picking, with the clock stepped by hand.
 */

type WindowWithExtras = Window & { __GAME__?: any; __testElapsed?: number }

const SAVE_KEY = 'paradise-lodge.save'

const START = {
  officeIntroDone: false, warrantServed: false, safeOpen: false, deedSeen: false, birthSeen: false, nameMatched: false,
  coatSearched: false, interviewIntroDone: false, interviewBegun: false, sterlingStep: 0, roomIntroDone: false,
  pageFound: false, markArrived: false, markBegun: false, markStep: 0, dawnIntroDone: false, rosieTold: false, done: false,
}
const OFFICE_DONE = {
  ...START, officeIntroDone: true, warrantServed: true, safeOpen: true, deedSeen: true, birthSeen: true, nameMatched: true, coatSearched: true,
}
const CONFESSED = { ...OFFICE_DONE, interviewIntroDone: true, interviewBegun: true, sterlingStep: 3 }

function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  return errors
}

async function tick(page: Page, count = 1): Promise<void> {
  await page.evaluate((count) => {
    const g = (window as WindowWithExtras).__GAME__
    for (let i = 0; i < count; i += 1) g.update(0.05, (g.__testElapsed = (g.__testElapsed ?? 0) + 0.05))
  }, count)
}

async function boot(page: Page, save: object | null, button: string): Promise<void> {
  await page.addInitScript(([key, value]) => {
    if (value !== 'null' && localStorage.getItem(key!) === null) localStorage.setItem(key!, value!)
  }, [SAVE_KEY, JSON.stringify(save)])
  await page.goto('/')
  await carryOn(page, button)
}

async function carryOn(page: Page, button: string): Promise<void> {
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 2)
  await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.loop.stop()
    g.renderer.render = () => {}
  })
  // Past the opening words.
  await page.keyboard.press('Escape')
  await expect(page.locator('.cards:not(.is-leaving)')).toHaveCount(0, { timeout: 20_000 })
  await expect(page.locator('.title-card')).toHaveCount(0, { timeout: 20_000 })
  // On a phone the list is folded away.
  const more = page.getByRole('button', { name: 'Chapters', exact: true })
  if (!button.startsWith('Continue') && (await more.isVisible())) await more.click()
  await page.getByRole('button', { name: button }).click()
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.chapter === 'chapter4', null, { timeout: 60_000 })
  await settled(page)
}

const withProgress = (place: string, progress: object): object => ({
  version: 1, current: 'scene1', completed: ['scene1'], evidence: ['needle'], chapter4: { place, progress },
})

/** The black has lifted and he can be moved about. */
async function settled(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const state = (window as WindowWithExtras).__GAME__?.chapter4?.debugState()
    return state !== undefined && !state.transitioning && !document.querySelector('.c2-fade')?.classList.contains('is-out')
  }, null, { timeout: 30_000 })
  await expect(page.locator('.scene-fade')).not.toHaveClass(/is-out/, { timeout: 15_000 })
  await tick(page)
}

const state = (page: Page): Promise<any> => page.evaluate(() => (window as WindowWithExtras).__GAME__.chapter4?.debugState())
const evidence = (page: Page): Promise<string[]> => page.evaluate(() => (window as WindowWithExtras).__GAME__.caseFile.listIds())
const goal = (page: Page) => page.locator('.c2-goal')

/** Walk up to something the way a tap does, and check he gets there. */
async function goTo(page: Page, id: string): Promise<void> {
  const result = await page.evaluate((id) => {
    const g = (window as WindowWithExtras).__GAME__
    const entry = g.registry.get(id)
    if (entry === undefined || !entry.active) return 'not there'
    g.selectEntry(entry)
    for (let i = 0; i < 1200 && g.interactionState === 'walking'; i += 1) g.update(0.05, (g.__testElapsed += 0.05))
    return `${g.interactionState} ${g.selected?.id}`
  }, id)
  expect(result, `walk to ${id}`).toBe(`inRange ${id}`)
}

async function use(page: Page, id: string, label: string): Promise<void> {
  await goTo(page, id)
  await expect(page.locator('#action-button')).toContainText(label)
  await page.locator('#action-button').click()
  await tick(page)
}

/** Hear a conversation out, taking the `pick`th answer wherever there is a choice. */
async function hear(page: Page, graphId: string, pick = 0): Promise<void> {
  await expect(page.locator('.dialogue')).toHaveClass(/is-open/)
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.runner.graphId)).toBe(graphId)
  for (let i = 0; i < 60; i += 1) {
    const now = await page.evaluate(() => {
      const { runner } = (window as WindowWithExtras).__GAME__
      return { id: runner.graphId ?? null, choices: runner.current?.choices?.length ?? 0 }
    })
    if (now.id !== graphId) return
    if (now.choices > 0) await page.locator('.dialogue-choices button').nth(pick).click()
    else await page.keyboard.press('Space')
  }
  throw new Error(`${graphId} never ended`)
}

async function putAway(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Put it away' }).click()
  await tick(page)
}

async function compare(page: Page, first: string, second: string): Promise<void> {
  if (!(await page.locator('.notebook').evaluate((el) => el.classList.contains('is-open')))) await page.locator('#notebook-button').click()
  await page.locator('.notebook-item', { hasText: first }).click()
  await page.getByRole('button', { name: 'Compare with' }).click()
  await page.locator('.notebook-item', { hasText: second }).click()
}

/** Put one thing in front of somebody. The wrong one gets an answer and the question again. */
async function show(page: Page, thing: string, graphId: string): Promise<void> {
  await expect(page.locator('.c2-map')).toBeVisible()
  await page.locator('.c2-map').getByRole('button', { name: thing }).click()
  await hear(page, graphId)
  await tick(page)
}

test('Chapter 4: from the safe to the footpath', async ({ page }) => {
  test.setTimeout(300_000)
  const errors = watchErrors(page)
  await boot(page, null, 'Skip to Chapter 4')

  // Sterling's office, with a warrant.
  await hear(page, 'chapter4.office.intro')
  await expect(goal(page)).toHaveText('Serve the warrant on Sterling')
  await goTo(page, 'so.safe')
  await expect(page.locator('#action-button')).toContainText('Look')
  await use(page, 'so.sterling', 'Talk')
  await hear(page, 'chapter4.office.sterling.warrant')
  await use(page, 'so.safe', 'Open')
  await use(page, 'so.deed', 'Examine')
  await expect(page.locator('.c2-page-sheet svg')).toContainText('5 April 1994')
  await putAway(page)
  await use(page, 'so.birth', 'Examine')
  await putAway(page)
  await compare(page, 'Birth certificate', "Travel agent's folder")
  await expect(page.locator('.notebook-verdict')).toContainText("Mark is Edward Sterling's son")
  await page.getByRole('button', { name: 'Show Moretti' }).click()
  await hear(page, 'chapter4.moretti.named')
  await use(page, 'so.coats', 'Search')
  await expect(page.locator('.c2-page-sheet')).toContainText('five syringes')
  await putAway(page)
  await hear(page, 'chapter4.moretti.officeWrap')

  // The interview.
  await settled(page)
  expect(await state(page)).toMatchObject({ place: 'interview', coatSearched: true })
  await hear(page, 'chapter4.interview.intro')
  await use(page, 'ir.sterling', 'Talk')
  await hear(page, 'chapter4.interview.sterling.open')
  await show(page, "Sterling's diary", 'chapter4.interview.sterling.wrong')
  expect((await state(page)).sterlingStep).toBe(0)
  await page.getByRole('button', { name: 'Not yet' }).click()
  await expect(page.locator('.c2-map')).toBeHidden()
  await use(page, 'ir.sterling', 'Confront')
  await show(page, "Rakov's statement", 'chapter4.interview.sterling.right1')
  await show(page, 'Little leather case', 'chapter4.interview.sterling.right2')
  await show(page, "Mark's statement", 'chapter4.interview.sterling.right3')
  await expect(page.locator('.c2-map')).toBeHidden()
  expect(await evidence(page)).toContain('confession')
  await use(page, 'moretti', 'Talk')
  await hear(page, 'chapter4.moretti.interviewWrap')

  // Room 1A, with the lights off and then on.
  await settled(page)
  await hear(page, 'chapter4.room.intro')
  expect(await page.evaluate(() => (window as WindowWithExtras).__GAME__.chapter4.mark.root.visible)).toBe(false)
  await use(page, '1a.map', 'Search')
  await expect(page.locator('.c2-page-sheet')).toContainText('ask Mark to')
  await putAway(page)
  await settled(page)
  await hear(page, 'chapter4.room.mark.enters')
  await use(page, '1a.mark', 'Talk')
  await hear(page, 'chapter4.room.mark.open')
  await show(page, 'Bank statement', 'chapter4.room.mark.wrong')
  const steps = ['Signature card', "Rakov's statement", 'Print from the hammer', 'Back gate', "Travel agent's folder"]
  for (const [i, thing] of steps.entries()) await show(page, thing, `chapter4.room.mark.right${i + 1}`)
  await expect(goal(page)).toHaveText('Talk to Moretti')
  await use(page, 'moretti', 'Talk')
  await hear(page, 'chapter4.moretti.roomWrap')

  // First light. The sign goes off, and the tape comes down.
  await settled(page)
  expect(await state(page)).toMatchObject({ place: 'street' })
  await hear(page, 'chapter4.dawn.intro')
  await use(page, 'moretti', 'Talk')
  await hear(page, 'chapter4.moretti.dawn')
  await use(page, 'rosie', 'Talk')
  await hear(page, 'chapter4.dawn.rosie.told')
  await expect(page.locator('#action-button')).toBeHidden()
  await tick(page, 110)
  await use(page, 'moretti', 'Talk')
  await hear(page, 'chapter4.moretti.last')
  await settled(page)
  await tick(page, 80)
  const end = page.locator('.c4-end')
  await expect(end).toContainText('Stephen Mark Sterling was charged with murder')
  await expect(page.locator('.hint')).toHaveCSS('opacity', '0')
  // The credits, one card at a time, to the last one, which waits.
  await page.getByRole('button', { name: 'Credits' }).click()
  const credits = page.locator('.cards')
  await expect(credits).toContainText('Assets from Envato')
  await credits.click()
  await expect(credits).toContainText('Made from scratch for this game')
  await credits.click()
  await expect(credits).toContainText('three.js')
  await page.keyboard.press('Space')
  await expect(credits).toContainText('Claudia & Camillo & Claude')
  await credits.click()
  await expect(credits).toContainText('Slopicelli Andronis')
  await expect(credits).toContainText('for Bad Character Books')
  await expect(page.getByRole('button', { name: 'Back to the start' })).toBeVisible()
  await page.getByRole('button', { name: 'Stay a while' }).click()
  await expect(credits).toHaveCount(0)
  await expect(end).toBeHidden()
  await use(page, 'moretti', 'Talk')
  await hear(page, 'chapter4.moretti.done')
  await expect(goal(page)).toHaveText('Case closed')
  expect(await state(page)).toMatchObject({ done: true, open: null })
  expect(errors).toEqual([])
})

const PLACES = [
  ['office', OFFICE_DONE, 12],
  ['interview', { ...CONFESSED }, 8],
  ['room1a', { ...CONFESSED, roomIntroDone: true }, 4],
  ['street', { ...CONFESSED, roomIntroDone: true, pageFound: true, markArrived: true, markBegun: true, markStep: 5, dawnIntroDone: true }, 8],
] as const

for (const [place, progress, atLeast] of PLACES) {
  test(`Chapter 4: everything can be looked at, ${place}`, async ({ page }) => {
    test.setTimeout(240_000)
    const errors = watchErrors(page)
    await boot(page, withProgress(place, progress), 'Continue Chapter 4')
    expect(await state(page)).toMatchObject({ place, ...progress })
    const ids: string[] = await page.evaluate(() => (window as WindowWithExtras).__GAME__.registry.all().filter((e: any) => e.active && e.npc === undefined).map((e: any) => e.id))
    expect(ids.length).toBeGreaterThanOrEqual(atLeast)
    for (const id of ids) {
      await goTo(page, id)
      await expect(page.locator('#look-line'), id).toHaveText(/\w.*[.']$/)
    }
    expect(errors).toEqual([])
  })
}

test('Chapter 4: closing the game mid-question keeps the place, and Chapter 1 gets the lodge back', async ({ page }) => {
  test.setTimeout(240_000)
  const before = { ...CONFESSED, roomIntroDone: true, pageFound: true, markArrived: true, markBegun: true, markStep: 2 }
  await boot(page, withProgress('room1a', before), 'Continue Chapter 4')
  await use(page, '1a.mark', 'Confront')
  await show(page, 'Print from the hammer', 'chapter4.room.mark.right3')
  await page.reload()
  await carryOn(page, 'Continue Chapter 4')
  expect(await state(page)).toMatchObject({ place: 'room1a', markStep: 3 })
  await use(page, '1a.mark', 'Confront')
  await expect(page.locator('.c2-map')).toContainText('Back gate')

  const after = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.teardownStory()
    // What is far from Miller is left out, and that is worked out frame by frame.
    g.player.spawn(4.35, 3.45, 3.1, Math.PI)
    g.update(0.05, (g.__testElapsed += 0.05))
    const { body, spread, spreadFlat, needle, note } = g.room1a.props
    return { evidence: g.caseFile.listIds(), chapter: g.chapter4, seen: [body, spread, needle, note].map((o: any) => o.visible), flat: spreadFlat.visible }
  })
  expect(after).toEqual({ evidence: [], chapter: null, seen: [true, true, true, true], flat: false })
})
