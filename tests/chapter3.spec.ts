import { expect, test, type Page } from '@playwright/test'

/*
 * Chapter 3, "The Money". Driven through the game's own buttons and picking.
 * The clock is stepped by hand, so nothing here depends on the frame rate.
 */

type WindowWithExtras = Window & { __GAME__?: any; __testElapsed?: number }

const SAVE_KEY = 'paradise-lodge.save'

const START = {
  phase: 'morning', introDone: true, reportRead: false, leadDone: false, bankIntroDone: false, tellerTalked: false, barrowTalked: false,
  cardSeen: false, statementSeen: false, handMatched: false, pierKnown: false, pierIntroDone: false, rakovTalked: false,
  lodgeIntroDone: false, rosieTalked: false, rosieConfronted: false, roomOpen: false, roomIntroDone: false,
  glassFound: false, ticketFound: false, printMatched: false, done: false,
}
const BY_NIGHT = {
  ...START, phase: 'night', reportRead: true, leadDone: true, bankIntroDone: true, tellerTalked: true, barrowTalked: true, cardSeen: true,
  statementSeen: true, handMatched: true, pierKnown: true, pierIntroDone: true, rakovTalked: true,
}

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
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.chapter === 'chapter3', null, { timeout: 60_000 })
  await settled(page)
}

const withProgress = (place: string, progress: object): object => ({
  version: 1, current: 'scene1', completed: ['scene1'], evidence: ['needle'], chapter3: { place, progress },
})

/** The black has lifted and he can be moved about. */
async function settled(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const state = (window as WindowWithExtras).__GAME__?.chapter3?.debugState()
    return state !== undefined && !state.transitioning && !document.querySelector('.c2-fade')?.classList.contains('is-out')
  }, null, { timeout: 30_000 })
  await expect(page.locator('.scene-fade')).not.toHaveClass(/is-out/, { timeout: 15_000 })
  await tick(page)
}

const state = (page: Page): Promise<any> => page.evaluate(() => (window as WindowWithExtras).__GAME__.chapter3?.debugState())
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

test('Chapter 3: from the lab report to the thumb on the glass', async ({ page, isMobile }) => {
  test.setTimeout(300_000)
  const errors = watchErrors(page)
  await boot(page, null, 'Skip to Chapter 3')
  const pick = isMobile ? 1 : 0

  // Monday morning. The notebook is back, with the first two days in it.
  await hear(page, 'chapter3.intro')
  await expect(goal(page)).toHaveText('Read the lab report on your desk')
  await expect(page.locator('#notebook-button')).toBeVisible()
  expect(await evidence(page)).toHaveLength(16)
  await use(page, 'moretti', 'Talk')
  await hear(page, 'chapter3.moretti.wait')
  await use(page, 'ps.report', 'Read')
  await expect(page.locator('.c2-page-sheet')).toContainText("It isn't Rakov's")
  expect(await evidence(page)).toContain('print')
  await putAway(page)
  await use(page, 'moretti', 'Talk')
  await hear(page, 'chapter3.moretti.lead')

  // The bank.
  await settled(page)
  await hear(page, 'chapter3.bank.intro')
  expect(await state(page)).toMatchObject({ place: 'bank', phase: 'morning', tellerTalked: false, barrowTalked: false })

  // Before anyone talks, the manager's bay reads as ordinary counter clutter.
  await use(page, 'bk.barrow', 'Talk')
  await hear(page, 'chapter3.bank.barrow.wait')
  for (const [id, text] of [
    ['bk.barrow', 'Mr Barrow, behind the counter.'],
    ['bk.account', 'A trust ledger, open at this month.'],
    ['bk.slips', 'A tray of withdrawal slips, each one numbered and timed.'],
    ['bk.calendar', 'A desk calendar. Monday, 28 February.'],
  ] as const) {
    await goTo(page, id)
    await expect(page.locator('#look-line'), id).toHaveText(text)
  }

  await use(page, 'bk.teller', 'Talk')
  await hear(page, 'chapter3.bank.teller.talk', pick)
  await expect(goal(page)).toHaveText('Talk to Mr Barrow, the manager')
  await use(page, 'moretti', 'Talk')
  await hear(page, 'chapter3.moretti.barrowNext')

  // Mr Barrow's own record: three drawings, the closing slip and the closed account.
  await use(page, 'bk.barrow', 'Talk')
  await hear(page, 'chapter3.bank.barrow.talk')
  expect(await state(page)).toMatchObject({ barrowTalked: true })
  await expect(goal(page)).toHaveText('Examine the papers on the counter')
  await goTo(page, 'bk.account')
  await expect(page.locator('#look-line')).toHaveText(
    "Crystal's trust account. Three drawings of $1,500 to 'S. Sterling'. The balance of $410 went out on the 22nd, and the account was closed.",
  )
  await goTo(page, 'bk.slips')
  await expect(page.locator('#look-line')).toHaveText(
    "Crystal's last slip: $410 in cash, timed 3.10 p.m. on the 22nd, signed by Crystal. The three before are 'S. Sterling'.",
  )
  await goTo(page, 'bk.barrow')
  await expect(page.locator('#look-line')).toHaveText('Mr Barrow, writing up copies of the slips.')
  await use(page, 'bk.barrow', 'Talk')
  await hear(page, 'chapter3.bank.barrow.wrap')
  await use(page, 'bk.card', 'Examine')
  await putAway(page)
  await use(page, 'bk.statement', 'Examine')
  await expect(page.locator('.c2-page-sheet svg')).toContainText('S. STERLING')
  await putAway(page)
  await expect(goal(page)).toContainText('Who else writes like that card?')

  // A wrong pair says so. The right one goes to Moretti.
  await compare(page, 'Signature card', 'Syringe')
  await expect(page.locator('.notebook-verdict')).toHaveText('Nothing there that ties one to the other.')
  expect((await state(page)).handMatched).toBe(false)
  await page.getByRole('button', { name: 'Put them back' }).click()
  await compare(page, 'Guest register', 'Signature card')
  await expect(page.locator('.notebook-verdict')).toContainText('One man wrote both.')
  await page.getByRole('button', { name: 'Show Moretti' }).click()
  await expect(page.locator('.notebook')).toBeHidden()
  await hear(page, 'chapter3.moretti.hand')

  // The pier.
  await settled(page)
  await hear(page, 'chapter3.pier.intro')
  expect(await state(page)).toMatchObject({ place: 'pier', phase: 'dusk' })
  await use(page, 'sk.rakov', 'Talk')
  await hear(page, 'chapter3.pier.rakov.talk', pick)
  expect(await evidence(page)).toContain('rakov-statement')
  await use(page, 'moretti', 'Talk')
  await hear(page, 'chapter3.moretti.pierWrap')

  // The lodge, after dark.
  await settled(page)
  expect(await state(page)).toMatchObject({ place: 'street', phase: 'night', indoors: null })
  await goTo(page, 'pl.clock').catch(() => undefined)
  await tick(page, 4)
  if ((await page.evaluate(() => (window as WindowWithExtras).__GAME__.runner.graphId)) === 'chapter3.lodge.intro') await hear(page, 'chapter3.lodge.intro')
  await goTo(page, 'pl.room4')
  await expect(page.locator('#look-line')).toHaveText('Room 4. Locked.')
  await use(page, 'rosie', 'Talk')
  await hear(page, 'chapter3.lodge.rosie.night')
  await use(page, 'rosie', 'Confront')

  // Her own book gets him nowhere, and he can think about it.
  await page.getByRole('button', { name: "Rosie's rent book" }).click()
  await hear(page, 'chapter3.lodge.rosie.wrongBook')
  await expect(page.locator('.c2-map')).toBeVisible()
  await page.getByRole('button', { name: 'Not yet' }).click()
  await expect(page.locator('.c2-map')).toBeHidden()
  await use(page, 'rosie', 'Confront')
  await page.getByRole('button', { name: 'Bank statement' }).click()
  await hear(page, 'chapter3.lodge.rosie.right')
  await expect(goal(page)).toHaveText('Unlock Room 4, upstairs at the back')

  // Room 4.
  await use(page, 'pl.room4', 'Unlock')
  expect(await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.selectEntry(g.registry.get('r4.glass'))
    for (let i = 0; i < 400 && g.interactionState === 'walking'; i += 1) g.update(0.05, (g.__testElapsed += 0.05))
    return g.runner.graphId
  })).toBe('chapter3.room.intro')
  await hear(page, 'chapter3.room.intro')
  await use(page, 'r4.glass', 'Examine')
  await putAway(page)
  await use(page, 'r4.bin', 'Search')
  await expect(page.locator('.c2-page-sheet')).toContainText('S. M. Sterling')
  await putAway(page)
  await compare(page, 'Print from the hammer', 'Glass from Room 4')
  await expect(page.locator('.notebook-pair figure')).toHaveCount(2)
  await page.getByRole('button', { name: 'Show Moretti' }).click()
  await hear(page, 'chapter3.moretti.wrap')

  // On to Chapter 4, with everything he has found.
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.chapter === 'chapter4', null, { timeout: 60_000 })
  await expect(goal(page)).toHaveText('Serve the warrant on Sterling')
  expect(await evidence(page)).toEqual(expect.arrayContaining(['print', 'glass', 'ticket']))
  expect(errors).toEqual([])
})

test('Chapter 3: everything can be looked at, place by place', async ({ page }) => {
  test.setTimeout(300_000)
  const errors = watchErrors(page)
  await boot(page, withProgress('bank', { ...START, reportRead: true, leadDone: true, bankIntroDone: true }), 'Continue Chapter 3')
  const lookRound = async (): Promise<string[]> => {
    const ids: string[] = await page.evaluate(() => (window as WindowWithExtras).__GAME__.registry.all().filter((e: any) => e.active && e.npc === undefined).map((e: any) => e.id))
    for (const id of ids) {
      await goTo(page, id)
      await expect(page.locator('#look-line'), id).toHaveText(/\w.*[.']$/)
    }
    return ids
  }
  expect((await lookRound()).sort()).toEqual([
    'bk.account', 'bk.bench', 'bk.calendar', 'bk.camera', 'bk.clock', 'bk.door', 'bk.rates', 'bk.seats', 'bk.slips', 'bk.vault',
  ])

  // By day the car goes round the usual places, and the lodge is quiet.
  await use(page, 'bk.door', 'Leave')
  await expect(page.locator('.c2-trip')).toHaveCount(2)
  await page.getByRole('button', { name: 'Grey Street' }).click()
  await settled(page)
  expect(await state(page)).toMatchObject({ place: 'street', phase: 'morning' })
  await use(page, 'rosie', 'Talk')
  await hear(page, 'chapter3.lodge.rosie.day')
  await goTo(page, 'pl.room4')
  await expect(page.locator('#action-button')).toContainText('Look')

  // Out of the parlour with Moretti in the doorway, then round by the yard: 1A is still sealed.
  await goTo(page, 'lodge.tv')
  await goTo(page, 'kitchen.sink')
  await goTo(page, 'lodge.tv')
  await goTo(page, 'verandah.stairs')
  expect(errors).toEqual([])
})

test('Chapter 3: closing the game keeps the place, and Chapter 1 gets its notebook back', async ({ page }) => {
  test.setTimeout(240_000)
  await boot(page, withProgress('street', { ...BY_NIGHT, rosieTalked: true, rosieConfronted: true, lodgeIntroDone: true, roomOpen: true, roomIntroDone: true, glassFound: true }), 'Continue Chapter 3')
  expect(await state(page)).toMatchObject({ place: 'street', phase: 'night', roomOpen: true })
  await goTo(page, 'r4.window')
  await expect(page.locator('#look-line')).toHaveText('Straight down on the shed and the back gate.')
  expect((await page.evaluate(() => (window as WindowWithExtras).__GAME__.player.position.x))).toBeGreaterThan(2)

  // With the match made first, the bin is all that is left.
  await compare(page, 'Glass from Room 4', 'Print from the hammer')
  await page.getByRole('button', { name: 'Show Moretti' }).click()
  await expect(goal(page)).toHaveText('Search Room 4')
  await page.reload()
  await carryOn(page, 'Continue Chapter 3')
  expect(await state(page)).toMatchObject({ printMatched: true, ticketFound: false })
  await use(page, 'r4.bin', 'Search')
  await putAway(page)
  await hear(page, 'chapter3.moretti.wrap')

  // Chapter 4 has begun. Back to the start from there: the lodge is as it was in Chapter 1.
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.chapter === 'chapter4', null, { timeout: 60_000 })
  const before = await page.evaluate(() => {
    const g = (window as WindowWithExtras).__GAME__
    g.teardownStory()
    return { evidence: g.caseFile.listIds(), room: g.lodge.room4.group.visible, chapters: [g.chapter3, g.chapter4] }
  })
  expect(before).toEqual({ evidence: [], room: false, chapters: [null, null] })
})
