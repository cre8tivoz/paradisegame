import { expect, test, type Page } from '@playwright/test'

/** The words before the game: they play by themselves, and can be hurried along. */

/** Without drawing: in software that is slow enough to hold the clock back. */
async function boot(page: Page): Promise<void> {
  await page.goto('/')
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  await page.evaluate(() => {
    ;(window as any).__GAME__.renderer.render = () => {}
  })
}

test('the opening plays through to the title card by itself, then the game', async ({ page }) => {
  test.setTimeout(120_000)
  await boot(page)
  const cards = page.locator('.cards')
  await expect(cards).toContainText('A death has occurred at the Paradise Lodge')
  await expect(page.getByRole('button', { name: /Chapter/ }).first()).toBeHidden()
  await expect(cards).toContainText('Detective Graham Miller and Constable Joey Moretti', { timeout: 30_000 })
  await expect(page.locator('.title-card')).toHaveCount(1, { timeout: 30_000 })
  await expect(cards).toHaveCount(0)
  await expect(page.locator('.title-card')).toHaveCount(0, { timeout: 30_000 })
  await expect(page.locator('.chapter-picker')).toBeVisible()
})

test('a tap goes on, and nothing behind the opening hears it', async ({ page }) => {
  test.setTimeout(120_000)
  await boot(page)
  const cards = page.locator('.cards')
  const at = () => page.evaluate(() => (window as any).__GAME__.player.position.toArray())
  const before = await at()
  await page.keyboard.press('KeyW')
  await cards.click()
  await expect(cards).toContainText('Detective Graham Miller', { timeout: 5_000 })
  await cards.click()
  await expect(page.locator('.title-card')).toHaveCount(1, { timeout: 5_000 })
  expect(await at()).toEqual(before)
  expect(await page.evaluate(() => (window as any).__GAME__.interactionState)).toBe('idle')
})
