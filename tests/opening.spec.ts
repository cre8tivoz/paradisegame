import { expect, test, type Page } from '@playwright/test'

/** The words before the game: they play by themselves, and can be hurried along. */

const CARD_ONE = 'A death has occurred at the Paradise Lodge'
const CARD_TWO = 'Detective Graham Miller and Constable Joey Moretti'

/** One recorded look at what the opening shows. */
interface OpeningState {
  /** The words of the card that is up, or null when none is. */
  card: string | null
  /** Title cards in the page. */
  titleCards: number
  /** True when the chapter picker is not hidden under the opening. */
  chapterShown: boolean
}

interface OpeningWindow extends Window {
  __openingLog?: OpeningState[]
}

/**
 * Log every state the opening goes through as it changes in the page. The
 * opening runs on the clock, so a slow boot can carry card 1 past before the
 * test gets its first look; the log still holds it, in order.
 */
async function recordOpening(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const win = window as OpeningWindow
    const log: OpeningState[] = []
    win.__openingLog = log
    const state = (): OpeningState => {
      const words = document.querySelector('.cards:not(.is-leaving) .cards-body')?.textContent?.trim() ?? ''
      const picker = document.querySelector('.chapter-picker')
      return {
        card: words === '' ? null : words,
        titleCards: document.querySelectorAll('.title-card').length,
        chapterShown: picker !== null && getComputedStyle(picker).visibility === 'visible',
      }
    }
    const record = (): void => {
      const next = state()
      const last = log[log.length - 1]
      if (
        last === undefined ||
        last.card !== next.card ||
        last.titleCards !== next.titleCards ||
        last.chapterShown !== next.chapterShown
      ) {
        log.push(next)
      }
    }
    new MutationObserver(record).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class'],
      characterData: true,
    })
  })
}

/** The opening states logged so far, oldest first. */
async function openingLog(page: Page): Promise<OpeningState[]> {
  return page.evaluate((): OpeningState[] => (window as OpeningWindow).__openingLog ?? [])
}

/**
 * Without drawing: software drawing can take seconds a frame, slow enough to
 * carry the opening past while the page is busy. Drawing stops as soon as the
 * game exists, before its first frame.
 */
async function boot(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let game: any
    Object.defineProperty(window, '__GAME__', {
      configurable: true,
      get: () => game,
      set: (value: any) => {
        game = value
        if (value?.renderer !== undefined) value.renderer.render = () => {}
      },
    })
  })
  await page.goto('/')
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  // In case the game was built without the setter above, stop drawing now.
  await page.evaluate(() => {
    ;(window as any).__GAME__.renderer.render = () => {}
  })
}

test('the opening plays through to the title card by itself, then the game', async ({ page }) => {
  test.setTimeout(120_000)
  await recordOpening(page)
  await boot(page)
  const cards = page.locator('.cards')
  // The chapter picker shows when the words have run out and the title card is
  // up. The title card then goes by itself and leaves the game ready.
  await expect(page.locator('.chapter-picker')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('.title-card')).toHaveCount(0, { timeout: 30_000 })
  await expect(cards).toHaveCount(0, { timeout: 30_000 })

  const seen = await openingLog(page)
  const shown = seen.flatMap((state) => (state.card === null ? [] : [state]))
  expect(shown).toHaveLength(2)
  expect(shown[0].card).toContain(CARD_ONE)
  expect(shown[1].card).toContain(CARD_TWO)
  // No chapter button shows while a card is up.
  expect(shown.every((state) => !state.chapterShown)).toBe(true)
  // The title card comes up after the last card, with the cards gone.
  const lastCard = seen.map((state) => state.card !== null).lastIndexOf(true)
  expect(seen.findIndex((state) => state.titleCards > 0)).toBeGreaterThan(lastCard)
  // At the end the title card has gone and the chapter picker is there to use.
  expect(seen[seen.length - 1]).toEqual({ card: null, titleCards: 0, chapterShown: true })
})

test('a tap goes on, and nothing behind the opening hears it', async ({ page }) => {
  test.setTimeout(120_000)
  await recordOpening(page)
  await boot(page)
  const cards = page.locator('.cards:not(.is-leaving)')
  const at = () => page.evaluate(() => (window as any).__GAME__.player.position.toArray())
  const lastState = async (): Promise<OpeningState | undefined> => (await openingLog(page)).at(-1)

  // A very slow boot can carry the whole opening past before the test gets
  // control. Load again: the assets are warm and the opening starts over.
  const start = await lastState()
  if (start?.card === null && start.chapterShown) {
    await page.reload()
    await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  }

  const before = await at()

  // A movement key while the opening is up must not reach the game behind it.
  await page.keyboard.press('KeyW')

  // Tap each card that is up. The opening runs on the clock, so a slow boot
  // can carry card 1 past before the first tap; the tap then lands on card 2.
  // Each tap must move the opening on to its next state.
  const nextIs = async (state: OpeningState): Promise<boolean> => {
    const now = await lastState()
    if (state.card?.includes(CARD_ONE) === true) {
      return now?.card?.includes(CARD_TWO) === true
    }
    return now?.card === null && (now?.titleCards ?? 0) > 0
  }
  let taps = 0
  for (;;) {
    const state = await lastState()
    if (state === undefined || state.card === null) break
    const from = state.card
    expect(from.includes(CARD_ONE) || from.includes(CARD_TWO), `unexpected card: ${from}`).toBe(true)
    await cards.click({ timeout: 5_000 })
    taps += 1
    await expect.poll(() => nextIs(state), { timeout: 4_000 }).toBe(true)
  }
  expect(taps, 'the opening had ended before the test could tap a card').toBeGreaterThan(0)
  // The last tap brings up the title card, with the cards gone.
  await expect(page.locator('.title-card')).toHaveCount(1, { timeout: 5_000 })
  expect(await at()).toEqual(before)
  expect(await page.evaluate(() => (window as any).__GAME__.interactionState)).toBe('idle')
})
