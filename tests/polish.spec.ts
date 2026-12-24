import { expect, test, type Page } from '@playwright/test'
import { waitForAudioUnlock } from './audio-device.ts'

type Win = Window & {
  __GAME__?: any
  __THREE_GAME_DIAGNOSTICS__?: any
  __THREE_GAME_TEST_HOOKS__?: {
    seed?: (value: number) => void
    setState?: (name: string) => void
    setPausedForScreenshot?: (paused: boolean) => void
    setReducedMotion?: (enabled: boolean) => void
    hideDebugUi?: (hidden: boolean) => void
    skipTitleCard?: () => void
    setCameraView?: (view: 'overview' | 'follow') => void
    settleTitleCard?: () => void
  }
  __audioContextCount?: number
  __events?: any
  __audioLog?: any
  [key: string]: any
}

const CLOCK_START = new Date('2026-01-01T00:00:00Z')

async function skipTitleCard(page: Page): Promise<void> {
  await page.evaluate(() => (window as Win).__THREE_GAME_TEST_HOOKS__?.skipTitleCard?.())
  // These tests click projected world points, so they run in the wide view.
  await page.evaluate(() => (window as Win).__THREE_GAME_TEST_HOOKS__?.setCameraView?.('overview'))
  await expect(page.locator('.title-card')).toHaveCount(0)
}

async function boot(page: Page): Promise<void> {
  await page.goto('/')
  // The loading screen goes once the game is running.
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  await expect(page.locator('#game-canvas')).toBeVisible()
  await page.waitForFunction(() => ((window as Win).__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10)
  await skipTitleCard(page)
}

async function stopGame(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = (window as Win).__GAME__
    g.loop.stop()
    g.renderer.render = () => {}
    if (typeof g.__testElapsed !== 'number') g.__testElapsed = 0
  })
}

async function bootClock(page: Page, reducedMotion: 'reduce' | 'no-preference'): Promise<void> {
  await page.clock.install({ time: CLOCK_START })
  await page.emulateMedia({ reducedMotion })
  await page.goto('/')
  // The loading screen goes once the game is running.
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  await page.waitForFunction(() => Boolean((window as Win).__GAME__))
  await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    g.loop.stop()
    g.renderer.render = () => {}
    win.__THREE_GAME_TEST_HOOKS__?.skipTitleCard?.()
    // These tests click projected world points, so they run in the wide view.
    win.__THREE_GAME_TEST_HOOKS__?.setCameraView?.('overview')
    document.querySelectorAll('.title-card').forEach((el) => el.remove())
  })
  // Pause just ahead of the current fake time; a large jump would distort
  // the first GSAP ticker delta after the clock resumes for the probe.
  // On a busy machine the clock can pass that moment first, so read it again.
  await expect(async () => {
    const now = await page.evaluate(() => Date.now())
    await page.clock.pauseAt(new Date(now + 250))
  }).toPass({ timeout: 20_000 })
}

function getRect(page: Page, selector: string) {
  return page.evaluate((selector) => {
    const el = document.querySelector(selector) as HTMLElement | null
    if (el === null) return null
    const r = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    return {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
      display: style.display,
      visibility: style.visibility,
    }
  }, selector)
}

function overlaps(
  a: { left: number; right: number; top: number; bottom: number },
  b: { left: number; right: number; top: number; bottom: number },
): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

test('audio unlocks once, follows zones, emits footsteps, plays foley, no discovery sting', async ({ page }) => {
  test.setTimeout(90_000)
  await page.addInitScript(() => {
    const win = window as Win & { AudioContext: typeof AudioContext }
    win.__audioContextCount = 0
    const Original = win.AudioContext
    if (Original !== undefined) {
      win.AudioContext = new Proxy(Original, {
        construct(target, args) {
          win.__audioContextCount = (win.__audioContextCount ?? 0) + 1
          return new target(...(args as []))
        },
      })
    }
  })
  await boot(page)

  await page.evaluate(async () => {
    const win = window as Win
    const g = win.__GAME__
    const url = '/src/core/events.ts'
    const events = (await import(/* @vite-ignore */ url)) as {
      on: (name: string, handler: (payload: any) => void) => () => void
      emit: (name: string, payload: any) => void
    }
    win.__events = events
    win.__audioLog = { footsteps: [] as any[], foleyCalls: [] as number[] }
    events.on('player:footstep', (payload: any) => {
      win.__audioLog.footsteps.push({
        surface: payload.surface,
        speed: payload.speed,
        x: payload.position.x,
        y: payload.position.y,
        z: payload.position.z,
      })
    })
    const foley = g.audio.foley
    const originalPlay = foley.play.bind(foley)
    foley.play = (voice: any) => {
      win.__audioLog.foleyCalls.push(win.__audioLog.foleyCalls.length + 1)
      originalPlay(voice)
    }

    g.__audioUpdateArgs = []
    const originalUpdate = g.audio.update.bind(g.audio)
    g.audio.update = (position: any) => {
      g.__audioUpdateArgs.push({ x: position.x, y: position.y, z: position.z })
      originalUpdate(position)
    }

    g.__unlockCalls = 0
    const originalUnlock = g.audio.unlock.bind(g.audio)
    g.audio.unlock = () => {
      g.__unlockCalls += 1
      originalUnlock()
    }
  })

  // No gesture yet: still one context, suspended, unlock not called.
  const before = await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    return {
      contexts: win.__audioContextCount ?? 0,
      running: g.audio.mixer.isRunning as boolean,
      unlockCalls: g.__unlockCalls as number,
    }
  })
  expect(before.contexts).toBe(1)
  expect(before.running).toBe(false)
  expect(before.unlockCalls).toBe(0)

  await stopGame(page)
  // First real pointer gesture unlocks audio. A second gesture does nothing.
  await page.mouse.click(8, 8)
  const unlock = await waitForAudioUnlock(page)
  if (unlock.state === 'unavailable') {
    test.skip(
      true,
      `No audio output device in this browser (${unlock.error ?? 'unavailable'}); sound checks skipped.`,
    )
    return
  }
  expect(unlock.state, `AudioContext did not start (${unlock.error ?? 'no error'})`).toBe('running')
  await expect
    .poll(() =>
      page.evaluate(() => {
        const win = window as Win
        const g = win.__GAME__
        return {
          contexts: win.__audioContextCount ?? 0,
          running: g.audio.mixer.isRunning as boolean,
          unlockCalls: g.__unlockCalls as number,
        }
      }),
    )
    .toEqual({ contexts: 1, running: true, unlockCalls: 1 })
  await page.keyboard.press('Shift')
  await page.mouse.click(8, 8)
  expect(
    await page.evaluate(() => {
      const win = window as Win
      const g = win.__GAME__
      return { contexts: win.__audioContextCount ?? 0, unlockCalls: g.__unlockCalls as number }
    }),
  ).toEqual({ contexts: 1, unlockCalls: 1 })

  // audio.update(player.position) runs once per frame and tracks each zone.
  const zones = await page.evaluate(async () => {
    const win = window as Win
    const g = win.__GAME__
    const steps: Array<{ label: string; x: number; y: number; z: number; zone: string; updates: number }> = []
    const samples: Array<[number, number, number, string, string]> = [
      [0, -0.72, -2, 'street', 'street'],
      [0, 0, 3, 'lodge', 'lodge'],
      [4.5, 3.45, 2, 'room1a', 'room1a'],
      [8, -0.15, 13, 'yard', 'yard'],
      [6.85, 3.45, 1.05, 'yard', 'verandah'],
    ]
    let elapsed = g.__testElapsed as number
    for (const [x, y, z, expected, label] of samples) {
      g.player.spawn(x, y, z, 0)
      const beforeCount = g.__audioUpdateArgs.length as number
      elapsed += 0.05
      g.update(0.05, elapsed)
      const updates = g.__audioUpdateArgs.length - beforeCount
      const last = g.__audioUpdateArgs[g.__audioUpdateArgs.length - 1]
      const position = g.player.position
      const zone = g.audio.ambience.current as string
      steps.push({ label, x: last.x, y: last.y, z: last.z, zone, updates })
      if (zone !== expected) throw new Error(`zone ${zone} != ${expected} at ${x},${y},${z}`)
      if (updates !== 1) throw new Error(`audio.update ran ${updates} times in one frame`)
      if (Math.hypot(last.x - position.x, last.y - position.y, last.z - position.z) > 1e-6) {
        throw new Error('audio.update got the wrong player position')
      }
    }
    g.__testElapsed = elapsed
    return steps
  })
  expect(zones.map((step) => [step.label, step.zone])).toEqual([
    ['street', 'street'],
    ['lodge', 'lodge'],
    ['room1a', 'room1a'],
    ['yard', 'yard'],
    ['verandah', 'yard'],
  ])
  expect(zones.every((step) => step.updates === 1)).toBe(true)

  // Footsteps use the walking distance, the floor surface and the current speed.
  const footsteps = await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    const log = win.__audioLog
    const runWalk = (x0: number, y0: number, z0: number, x1: number, z1: number) => {
      log.footsteps.length = 0
      g.player.spawn(x0, y0, z0, 0)
      let elapsed = g.__testElapsed as number
      elapsed += 0.05
      g.update(0.05, elapsed)
      // Drop any teleport displacement and start from rest with a clean stride.
      g.footstepDistance = 0
      g.lastFootX = g.player.position.x
      g.lastFootZ = g.player.position.z
      log.footsteps.length = 0
      for (let i = 0; i < 6; i += 1) {
        elapsed += 0.05
        g.update(0.05, elapsed)
      }
      const stationary = log.footsteps.length as number
      log.footsteps.length = 0
      g.player.moveTo(x1, z1)
      let frames = 0
      for (let i = 0; i < 200 && g.player.isMoving; i += 1) {
        elapsed += 0.05
        g.update(0.05, elapsed)
        frames += 1
      }
      g.__testElapsed = elapsed
      return { stationary, frames, events: log.footsteps.map((step: any) => ({ ...step })) }
    }
    // 0.4m is shorter than one 0.78m walk stride. 1.75m is two strides.
    const short = runWalk(4.5, 3.45, 1.5, 4.5, 1.9)
    const floorboard = runWalk(4.5, 3.45, 1.5, 4.5, 3.25)
    const bitumen = runWalk(3, -0.72, -2.8, 3, -1.6)
    return { short, floorboard, bitumen }
  })
  expect(footsteps.short.stationary).toBe(0)
  expect(footsteps.short.events, JSON.stringify(footsteps)).toEqual([])
  expect(footsteps.floorboard.stationary).toBe(0)
  expect(footsteps.floorboard.events.length, JSON.stringify(footsteps)).toBe(2)
  expect(footsteps.bitumen.events.length, JSON.stringify(footsteps)).toBe(1)
  for (const step of footsteps.floorboard.events) {
    expect(step.surface).toBe('floorboard')
    expect(Math.abs(step.y - 3.45)).toBeLessThan(0.05)
    expect(step.speed).toBeGreaterThan(1.8)
  }
  for (const step of footsteps.bitumen.events) {
    expect(step.surface).toBe('bitumen')
    expect(Math.abs(step.y + 0.72)).toBeLessThan(0.05)
    expect(step.speed).toBeGreaterThan(1.8)
  }

  // Foley listeners fire for examine, bagging, and notebook open/close.
  const foley = await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    const log = win.__audioLog
    const events = win.__events
    log.foleyCalls.length = 0
    events.emit('examine:start', { objectId: '1a.lighter' })
    events.emit('tag:bagged', { objectId: 'lodge.diary' })
    events.emit('casefile:open', {})
    events.emit('casefile:close', {})
    const afterActions = log.foleyCalls.length as number
    // Filing evidence and opening a gate must not trigger a discovery sting.
    const noiseBefore = g.audio.mixer.noiseBuffer
    let noiseCalls = 0
    const original = noiseBefore.bind(g.audio.mixer)
    g.audio.mixer.noiseBuffer = () => {
      noiseCalls += 1
      return original()
    }
    events.emit('evidence:filed', { evidenceId: 'lighter', sourceObject: '1a.lighter' })
    events.emit('gate:unlocked', { gateId: 'lighter' })
    const afterDiscoveries = log.foleyCalls.length as number
    const extraNoise = noiseCalls
    g.audio.mixer.noiseBuffer = original
    return { afterActions, afterDiscoveries, extraNoise }
  })
  expect(foley.afterActions).toBe(4)
  expect(foley.afterDiscoveries).toBe(4)
  expect(foley.extraNoise).toBe(0)
  expect(
    await page.evaluate(() => (window as Win).__audioContextCount ?? 0),
  ).toBe(1)
})

test('sound control works from the keyboard and remembers mute and volume', async ({ page }) => {
  test.setTimeout(60_000)
  await boot(page)
  await stopGame(page)

  const read = () =>
    page.evaluate(() => {
      const win = window as Win
      const g = win.__GAME__
      const mute = document.querySelector('#sound-mute') as HTMLButtonElement
      const slider = document.querySelector('#sound-volume') as HTMLInputElement
      const value = document.querySelector('#sound-volume-value') as HTMLElement
      return {
        muteText: mute.textContent,
        pressed: mute.getAttribute('aria-pressed'),
        muteLabel: mute.getAttribute('aria-label'),
        sliderValue: slider.value,
        volumeText: value.textContent,
        gain: g.audio.mixer.outputGain as number,
        activeId: document.activeElement?.id ?? '',
        stored: localStorage.getItem('paradise-lodge.sound'),
      }
    })

  const initial = await read()
  expect(initial).toMatchObject({
    muteText: 'Mute',
    pressed: 'false',
    muteLabel: 'Mute sound',
    sliderValue: '100',
    volumeText: '100%',
    stored: null,
  })
  expect(initial.gain).toBeCloseTo(0.9, 5)

  // Tab reaches the controls, Space mutes, and arrow keys change volume.
  await page.locator('#game-canvas').focus()
  await page.keyboard.press('Tab')
  expect((await read()).activeId).toBe('sound-mute')
  await page.keyboard.press('Space')
  const muted = await read()
  expect(muted).toMatchObject({
    muteText: 'Unmute',
    pressed: 'true',
    muteLabel: 'Unmute sound',
    stored: JSON.stringify({ version: 1, muted: true, volume: 100 }),
  })
  expect(muted.gain).toBe(0)

  await page.keyboard.press('Tab')
  expect((await read()).activeId).toBe('sound-volume')
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('ArrowLeft')
  }
  const lowered = await read()
  expect(lowered).toMatchObject({
    sliderValue: '80',
    volumeText: '80%',
    stored: JSON.stringify({ version: 1, muted: true, volume: 80 }),
  })
  expect(lowered.gain).toBe(0)

  // Both choices survive a reload, before any new gesture.
  await page.reload()
  await expect(page.locator('#game-canvas')).toBeVisible()
  await page.waitForFunction(() => ((window as Win).__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10)
  await page.evaluate(() => (window as Win).__THREE_GAME_TEST_HOOKS__?.skipTitleCard?.())
  // These tests click projected world points, so they run in the wide view.
  await page.evaluate(() => (window as Win).__THREE_GAME_TEST_HOOKS__?.setCameraView?.('overview'))
  await stopGame(page)
  const restored = await read()
  expect(restored).toMatchObject({
    muteText: 'Unmute',
    pressed: 'true',
    sliderValue: '80',
    volumeText: '80%',
    stored: JSON.stringify({ version: 1, muted: true, volume: 80 }),
  })
  expect(restored.gain).toBe(0)

  await page.locator('#sound-mute').focus()
  await page.keyboard.press('Enter')
  const unmuted = await read()
  expect(unmuted).toMatchObject({
    muteText: 'Mute',
    pressed: 'false',
    stored: JSON.stringify({ version: 1, muted: false, volume: 80 }),
  })
  expect(unmuted.gain).toBeCloseTo(0.72, 5)

  // Keys on the sound control do not advance an open dialogue.
  await page.evaluate(async () => {
    const win = window as Win
    const url = '/src/dialogue/graphs/moretti-exit.ts'
    const mod = (await import(/* @vite-ignore */ url)) as any
    win.__GAME__.startDialogue(mod.MORETTI_STANDBY)
    ;(document.querySelector('#sound-mute') as HTMLButtonElement).focus()
  })
  await page.keyboard.press('Space')
  const duringDialogue = await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    return {
      dialogueActive: g.runner.isActive as boolean,
      nodeId: g.runner.current?.id ?? null,
      pressed: document.querySelector('#sound-mute')?.getAttribute('aria-pressed'),
    }
  })
  expect(duringDialogue).toEqual({ dialogueActive: true, nodeId: 'wait', pressed: 'true' })
  await page.keyboard.press('Escape')
  await expect(page.locator('.dialogue')).toHaveAttribute('aria-hidden', 'true')

  // Fits at 320px, uses touch-sized targets, and hides while the notebook is open.
  await page.setViewportSize({ width: 320, height: 568 })
  const layout = await page.evaluate(() => {
    const box = (selector: string) => {
      const el = document.querySelector(selector) as HTMLElement | null
      if (el === null) return null
      const r = el.getBoundingClientRect()
      return {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      }
    }
    return {
      sound: box('#sound-controls'),
      mute: box('#sound-mute'),
      slider: box('#sound-volume'),
      hint: box('#hint'),
      notebook: box('#notebook-button'),
    }
  })
  expect(layout.sound).not.toBeNull()
  expect(layout.mute).not.toBeNull()
  expect(layout.slider).not.toBeNull()
  expect(layout.sound!.left).toBeGreaterThanOrEqual(0)
  expect(layout.sound!.top).toBeGreaterThanOrEqual(0)
  expect(layout.sound!.right).toBeLessThanOrEqual(320)
  expect(layout.sound!.bottom).toBeLessThanOrEqual(568)
  expect(layout.mute!.width).toBeGreaterThanOrEqual(44)
  expect(layout.mute!.height).toBeGreaterThanOrEqual(44)
  expect(layout.slider!.height).toBeGreaterThanOrEqual(44)
  expect(overlaps(layout.sound!, layout.hint!)).toBe(false)
  expect(overlaps(layout.sound!, layout.notebook!)).toBe(false)

  await page.locator('#notebook-button').click()
  await expect(page.locator('#sound-controls')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('#sound-controls')).toBeVisible()
})

test('normal motion follows the CSS table and focus flow', async ({ page }) => {
  test.setTimeout(60_000)
  await boot(page)
  await stopGame(page)

  const tokens = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement)
    return {
      easeOut: style.getPropertyValue('--ease-out').trim(),
      easeInOut: style.getPropertyValue('--ease-in-out').trim(),
      fast: style.getPropertyValue('--motion-fast').trim(),
      base: style.getPropertyValue('--motion-base').trim(),
    }
  })
  expect(tokens).toEqual({
    easeOut: 'cubic-bezier(0.23, 1, 0.32, 1)',
    easeInOut: 'cubic-bezier(0.77, 0, 0.175, 1)',
    fast: '160ms',
    base: '200ms',
  })

  const css = await page.evaluate(() => {
    const dialogue = document.querySelector('.dialogue') as HTMLElement
    const look = document.querySelector('#look-line') as HTMLElement
    const notebook = document.querySelector('.notebook') as HTMLElement
    const dialogueStyle = getComputedStyle(dialogue)
    const lookStyle = getComputedStyle(look)
    const notebookStyle = getComputedStyle(notebook)
    const actionStyle = getComputedStyle(document.querySelector('#action-button') as HTMLElement)
    const closedTransform = new DOMMatrix(dialogueStyle.transform)
    return {
      dialogue: {
        display: dialogueStyle.display,
        visibility: dialogueStyle.visibility,
        opacity: dialogueStyle.opacity,
        pointerEvents: dialogueStyle.pointerEvents,
        inert: dialogue.inert,
        ariaHidden: dialogue.getAttribute('aria-hidden'),
        transformY: closedTransform.m42,
        transitionProperty: dialogueStyle.transitionProperty,
        transitionDuration: dialogueStyle.transitionDuration,
        transitionTimingFunction: dialogueStyle.transitionTimingFunction,
      },
      look: {
        transitionProperty: lookStyle.transitionProperty,
        transitionDuration: lookStyle.transitionDuration,
        transitionTimingFunction: lookStyle.transitionTimingFunction,
      },
      notebook: {
        display: notebookStyle.display,
        transitionDuration: notebookStyle.transitionDuration,
      },
      action: {
        transitionProperty: actionStyle.transitionProperty,
        transitionDuration: actionStyle.transitionDuration,
        transitionTimingFunction: actionStyle.transitionTimingFunction,
      },
    }
  })
  expect(css.dialogue.display).toBe('flex')
  expect(css.dialogue.visibility).toBe('hidden')
  expect(css.dialogue.opacity).toBe('0')
  expect(css.dialogue.pointerEvents).toBe('none')
  expect(css.dialogue.inert).toBe(true)
  expect(css.dialogue.ariaHidden).toBe('true')
  expect(css.dialogue.transformY).toBeCloseTo(8, 1)
  expect(css.dialogue.transitionProperty).toContain('opacity')
  expect(css.dialogue.transitionProperty).toContain('transform')
  expect(css.dialogue.transitionDuration).toContain('0.2s')
  expect(css.dialogue.transitionTimingFunction).toContain('cubic-bezier(0.23, 1, 0.32, 1)')
  expect(css.look.transitionProperty).toBe('opacity')
  expect(css.look.transitionDuration).toBe('0.15s')
  expect(css.look.transitionTimingFunction).toContain('cubic-bezier(0.23, 1, 0.32, 1)')
  expect(css.notebook.display).toBe('none')
  expect(css.notebook.transitionDuration).toBe('0s')
  expect(css.action.transitionProperty).toContain('scale')
  expect(css.action.transitionProperty).toContain('background-color')
  expect(css.action.transitionDuration).toContain('0.16s')
  expect(css.action.transitionTimingFunction).toContain('cubic-bezier(0.23, 1, 0.32, 1)')

  // Closed dialogue cannot take focus. Opening with choices focuses the first one.
  const focus = await page.evaluate(async () => {
    const win = window as Win
    const g = win.__GAME__
    const panel = document.querySelector('.dialogue') as HTMLElement
    panel.focus()
    const focusAfterClosedAttempt = document.activeElement?.className ?? ''
    const url = '/src/dialogue/graphs/rosie-reception.ts'
    const mod = (await import(/* @vite-ignore */ url)) as any
    g.startDialogue(mod.ROSIE_RECEPTION)
    const firstChoice = document.querySelector('.dialogue-choices button') as HTMLButtonElement | null
    const styleOpen = getComputedStyle(panel)
    panel.getAnimations().forEach((animation) => animation.finish())
    const openTransform = new DOMMatrix(getComputedStyle(panel).transform)
    return {
      focusAfterClosedAttempt,
      firstChoiceText: firstChoice?.textContent ?? null,
      activeIsFirstChoice: firstChoice !== null && document.activeElement === firstChoice,
      openAriaHidden: panel.getAttribute('aria-hidden'),
      openInert: panel.inert,
      openOpacity: styleOpen.opacity,
      openVisibility: styleOpen.visibility,
      openTransformY: openTransform.m42,
    }
  })
  expect(focus.focusAfterClosedAttempt).not.toContain('dialogue')
  expect(focus.firstChoiceText).not.toBeNull()
  expect(focus.activeIsFirstChoice).toBe(true)
  expect(focus.openAriaHidden).toBe('false')
  expect(focus.openInert).toBe(false)
  expect(focus.openVisibility).toBe('visible')
  expect(focus.openOpacity).toBe('1')
  expect(focus.openTransformY).toBeCloseTo(0, 1)

  await page.keyboard.press('Escape')
  await expect(page.locator('.dialogue')).toHaveAttribute('aria-hidden', 'true')
  expect(
    await page.evaluate(() => ({
      activeId: document.activeElement?.id ?? '',
      inert: (document.querySelector('.dialogue') as HTMLElement).inert,
      display: getComputedStyle(document.querySelector('.dialogue') as HTMLElement).display,
    })),
  ).toEqual({ activeId: 'game-canvas', inert: true, display: 'flex' })

  // Notebook opens and closes instantly, with focus moved back to the canvas.
  await page.locator('#notebook-button').click()
  const notebookOpen = await page.evaluate(() => {
    const el = document.querySelector('.notebook') as HTMLElement
    return {
      open: el.classList.contains('is-open'),
      display: getComputedStyle(el).display,
      transition: getComputedStyle(el).transitionDuration,
    }
  })
  expect(notebookOpen).toEqual({ open: true, display: 'flex', transition: '0s' })
  await page.keyboard.press('Escape')
  expect(
    await page.evaluate(() => ({
      open: (document.querySelector('.notebook') as HTMLElement).classList.contains('is-open'),
      activeId: document.activeElement?.id ?? '',
    })),
  ).toEqual({ open: false, activeId: 'game-canvas' })

  // Press scale and fine-pointer hover tint.
  const button = page.locator('#notebook-button')
  // The notebook click left the pointer over the button. Move away and settle
  // the background transition before taking the unhovered baseline.
  await page.mouse.move(2, 2)
  await button.evaluate((el) => {
    el.getAnimations().forEach((animation) => animation.finish())
  })
  const baseBackground = await button.evaluate((el) => getComputedStyle(el).backgroundColor)
  const box = await button.boundingBox()
  if (box === null) throw new Error('missing notebook button box')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const hover = await page.evaluate(() => {
    const matches = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    const el = document.querySelector('#notebook-button') as HTMLElement
    el.getAnimations().forEach((animation) => animation.finish())
    return {
      matches,
      background: getComputedStyle(el).backgroundColor,
    }
  })
  if (hover.matches) {
    expect(hover.background).not.toBe(baseBackground)
  } else {
    expect(hover.background).toBe(baseBackground)
  }
  await page.mouse.down()
  const pressed = await page.evaluate(() => {
    const el = document.querySelector('#notebook-button') as HTMLElement
    void getComputedStyle(el).scale
    el.getAnimations().forEach((animation) => animation.finish())
    const style = getComputedStyle(el)
    return { scale: style.scale, background: style.backgroundColor }
  })
  expect(pressed.scale).toBe('0.97')
  expect(pressed.background).not.toBe(baseBackground)
  await page.mouse.move(2, 2)
  await page.mouse.up()
})

test('reduced motion removes translation and scaling, and shortens title + ending fades', async ({ page }) => {
  test.setTimeout(90_000)
  await bootClock(page, 'reduce')

  const reducedCss = await page.evaluate(() => {
    const dialogue = document.querySelector('.dialogue') as HTMLElement
    const dialogueStyle = getComputedStyle(dialogue)
    const lookStyle = getComputedStyle(document.querySelector('#look-line') as HTMLElement)
    const closedTransform = new DOMMatrix(dialogueStyle.transform)
    return {
      dialogueTransformY: closedTransform.m42,
      dialogueTransitionProperty: dialogueStyle.transitionProperty,
      dialogueTransitionDuration: dialogueStyle.transitionDuration,
      dialogueTiming: dialogueStyle.transitionTimingFunction,
      lookTransitionProperty: lookStyle.transitionProperty,
      lookTransitionDuration: lookStyle.transitionDuration,
    }
  })
  expect(reducedCss.dialogueTransformY).toBeCloseTo(0, 1)
  expect(reducedCss.dialogueTransitionProperty).toContain('opacity')
  expect(reducedCss.dialogueTransitionProperty).not.toContain('transform')
  expect(reducedCss.dialogueTransitionDuration).toContain('0.12s')
  expect(reducedCss.dialogueTiming).toContain('cubic-bezier(0.23, 1, 0.32, 1)')
  expect(reducedCss.lookTransitionProperty).toBe('opacity')
  expect(reducedCss.lookTransitionDuration).toBe('0.12s')

  // Buttons keep the color change but remove the press scale.
  const button = page.locator('#notebook-button')
  const box = await button.boundingBox()
  if (box === null) throw new Error('missing notebook button box')
  const baseBackground = await button.evaluate((el) => getComputedStyle(el).backgroundColor)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  const pressed = await page.evaluate(() => {
    const el = document.querySelector('#notebook-button') as HTMLElement
    void getComputedStyle(el).scale
    void getComputedStyle(el).backgroundColor
    el.getAnimations().forEach((animation) => animation.finish())
    const style = getComputedStyle(el)
    return { scale: style.scale, background: style.backgroundColor }
  })
  expect(pressed.scale).toBe('none')
  expect(pressed.background).not.toBe(baseBackground)
  await page.mouse.move(2, 2)
  await page.mouse.up()

  // Reduced title card: 0.2s in, 1.2s hold, 0.2s out, autoAlpha.
  await page.evaluate(async () => {
    const host = document.createElement('div')
    host.id = 'polish-title-host'
    document.body.appendChild(host)
    const url = '/src/ui/title-card.ts'
    const mod = (await import(/* @vite-ignore */ url)) as {
      TitleCard: new (parent: HTMLElement) => { skip(): void; settle(): void }
    }
    const win = window as Win & { __polishTitle?: any }
    win.__polishTitle = new mod.TitleCard(host)
  })
  const titleState = () =>
    page.evaluate(() => {
      const el = document.querySelector('#polish-title-host .title-card') as HTMLElement | null
      if (el === null) return null
      const style = getComputedStyle(el)
      return {
        opacity: Number(style.opacity),
        visibility: style.visibility,
        pointerEvents: style.pointerEvents,
      }
    })
  await page.clock.runFor(100)
  const reducedIn = await titleState()
  expect(reducedIn).not.toBeNull()
  expect(reducedIn!.opacity).toBeGreaterThan(0.3)
  expect(reducedIn!.opacity).toBeLessThan(0.99)
  expect(reducedIn!.visibility).toBe('visible')
  expect(reducedIn!.pointerEvents).toBe('none')
  await page.clock.runFor(150)
  const reducedHold = await titleState()
  expect(reducedHold!.opacity).toBeGreaterThan(0.95)
  await page.clock.runFor(1250)
  const reducedOut = await titleState()
  expect(reducedOut).not.toBeNull()
  expect(reducedOut!.opacity).toBeGreaterThan(0)
  expect(reducedOut!.opacity).toBeLessThan(0.95)
  await page.clock.runFor(250)
  expect(await titleState()).toBeNull()

  // Game hooks skip and settle the active title card cleanly.
  const hookResult = await page.evaluate(async () => {
    const win = window as Win
    const g = win.__GAME__
    const host = document.querySelector('#polish-title-host') as HTMLElement
    const url = '/src/ui/title-card.ts'
    const mod = (await import(/* @vite-ignore */ url)) as {
      TitleCard: new (parent: HTMLElement) => { skip(): void; settle(): void }
    }
    g.titleCard = new mod.TitleCard(host)
    const beforeSettle = document.querySelectorAll('#polish-title-host .title-card').length
    win.__THREE_GAME_TEST_HOOKS__?.settleTitleCard?.()
    const afterSettle = document.querySelectorAll('#polish-title-host .title-card').length
    g.titleCard = new mod.TitleCard(host)
    const beforeSkip = document.querySelectorAll('#polish-title-host .title-card').length
    win.__THREE_GAME_TEST_HOOKS__?.skipTitleCard?.()
    // These tests click projected world points, so they run in the wide view.
    win.__THREE_GAME_TEST_HOOKS__?.setCameraView?.('overview')
    const afterSkip = document.querySelectorAll('#polish-title-host .title-card').length
    return { beforeSettle, afterSettle, beforeSkip, afterSkip }
  })
  expect(hookResult).toEqual({ beforeSettle: 1, afterSettle: 0, beforeSkip: 1, afterSkip: 0 })

  // Reduced ending fade: 0.15s autoAlpha, input blocked as soon as it starts.
  await page.evaluate(() => {
    ;(window as Win).__GAME__.completeScene()
  })
  const fadeState = () =>
    page.evaluate(() => {
      const el = document.querySelector('.scene-fade') as HTMLElement
      const style = getComputedStyle(el)
      return {
        isOut: el.classList.contains('is-out'),
        opacity: Number(style.opacity),
        visibility: style.visibility,
        pointerEvents: style.pointerEvents,
        sceneEnded: (window as Win).__GAME__.sceneEnded as boolean,
      }
    })
  const started = await fadeState()
  expect(started.isOut).toBe(true)
  expect(started.pointerEvents).toBe('auto')
  expect(started.sceneEnded).toBe(true)
  await page.clock.runFor(60)
  const reducedFadeMid = await fadeState()
  expect(reducedFadeMid.visibility).toBe('visible')
  expect(reducedFadeMid.opacity).toBeGreaterThan(0.05)
  expect(reducedFadeMid.opacity).toBeLessThan(0.99)
  await page.clock.runFor(160)
  const reducedFadeDone = await fadeState()
  expect(reducedFadeDone.visibility).toBe('visible')
  expect(reducedFadeDone.opacity).toBeCloseTo(1, 1)
  await page.keyboard.press('n')
  expect(await page.evaluate(() => (window as Win).__GAME__.notebook.isOpen)).toBe(false)
})

test('normal title card is 0.4s in, 2.2s hold, 0.6s out with autoAlpha', async ({ page }) => {
  test.setTimeout(60_000)
  await bootClock(page, 'no-preference')
  await page.evaluate(async () => {
    const host = document.createElement('div')
    host.id = 'polish-title-host'
    document.body.appendChild(host)
    const url = '/src/ui/title-card.ts'
    const mod = (await import(/* @vite-ignore */ url)) as {
      TitleCard: new (parent: HTMLElement) => { skip(): void }
    }
    const win = window as Win & { __polishTitle?: any }
    win.__polishTitle = new mod.TitleCard(host)
  })
  const titleState = () =>
    page.evaluate(() => {
      const el = document.querySelector('#polish-title-host .title-card') as HTMLElement | null
      if (el === null) return null
      const style = getComputedStyle(el)
      return {
        opacity: Number(style.opacity),
        visibility: style.visibility,
        pointerEvents: style.pointerEvents,
      }
    })
  expect(await titleState()).toEqual({ opacity: 0, visibility: 'hidden', pointerEvents: 'none' })
  // power2.out is cubic: at 160/400 the opacity is about 0.78.
  await page.clock.runFor(160)
  const early = await titleState()
  expect(early).not.toBeNull()
  expect(early!.opacity).toBeGreaterThan(0.72)
  expect(early!.opacity).toBeLessThan(0.88)
  expect(early!.visibility).toBe('visible')
  expect(
    await page.evaluate(() => document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)?.id ?? ''),
  ).toBe('game-canvas')
  // At the 0.4s fade midpoint the cubic opacity is 0.875.
  await page.clock.runFor(40)
  const fadeMid = await titleState()
  expect(fadeMid).not.toBeNull()
  expect(fadeMid!.opacity).toBeGreaterThan(0.82)
  expect(fadeMid!.opacity).toBeLessThan(0.93)
  await page.clock.runFor(260)
  const afterIn = await titleState()
  expect(afterIn).not.toBeNull()
  expect(afterIn!.opacity).toBeGreaterThan(0.95)
  // Hold runs to 0.4 + 2.2 = 2.6s.
  await page.clock.runFor(2080)
  const inHold = await titleState()
  expect(inHold).not.toBeNull()
  expect(inHold!.opacity).toBeGreaterThan(0.95)
  // 300ms into the 0.6s fade out the remaining alpha is 0.125.
  await page.clock.runFor(360)
  const fadeOutMid = await titleState()
  expect(fadeOutMid).not.toBeNull()
  expect(fadeOutMid!.opacity).toBeGreaterThan(0.05)
  expect(fadeOutMid!.opacity).toBeLessThan(0.3)
  expect(fadeOutMid!.visibility).toBe('visible')
  await page.clock.runFor(350)
  expect(await titleState()).toBeNull()
})

test('normal ending fade is 0.6s, blocks input, and saves completion', async ({ page }) => {
  test.setTimeout(60_000)
  await bootClock(page, 'no-preference')
  await page.evaluate(() => {
    ;(window as Win).__GAME__.completeScene()
  })
  const fadeState = () =>
    page.evaluate(() => {
      const el = document.querySelector('.scene-fade') as HTMLElement
      const style = getComputedStyle(el)
      return {
        isOut: el.classList.contains('is-out'),
        opacity: Number(style.opacity),
        visibility: style.visibility,
        pointerEvents: style.pointerEvents,
        sceneEnded: (window as Win).__GAME__.sceneEnded as boolean,
        save: localStorage.getItem('paradise-lodge.save'),
      }
    })
  const started = await fadeState()
  expect(started.isOut).toBe(true)
  expect(started.pointerEvents).toBe('auto')
  expect(started.sceneEnded).toBe(true)
  expect(JSON.parse(started.save ?? '{}')).toMatchObject({
    version: 1,
    current: 'scene1',
    completed: ['scene1'],
  })
  // power2.out is cubic: at 200/600 the opacity is 0.704.
  await page.clock.runFor(200)
  const mid = await fadeState()
  expect(mid.visibility).toBe('visible')
  expect(mid.opacity).toBeGreaterThan(0.62)
  expect(mid.opacity).toBeLessThan(0.78)
  // At 480/600 the opacity is 0.992.
  await page.clock.runFor(280)
  const late = await fadeState()
  expect(late.opacity).toBeGreaterThan(0.95)
  expect(late.opacity).toBeLessThan(0.999)
  await page.clock.runFor(80)
  const nearlyDone = await fadeState()
  expect(nearlyDone.opacity).toBeGreaterThan(0.99)
  await page.clock.runFor(200)
  const done = await fadeState()
  expect(done.visibility).toBe('visible')
  expect(done.opacity).toBeCloseTo(1, 1)
  const centerIsOverlay = await page.evaluate(() => {
    const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)
    return el?.classList.contains('scene-fade') ?? false
  })
  expect(centerIsOverlay).toBe(true)
  await page.keyboard.press('n')
  expect(await page.evaluate(() => (window as Win).__GAME__.notebook.isOpen)).toBe(false)
})

test('narrow 320px and desktop layouts keep overlays inside the viewport without overlap', async ({ page }) => {
  test.setTimeout(60_000)
  await boot(page)
  await stopGame(page)

  await page.evaluate(async () => {
    const win = window as Win
    const g = win.__GAME__
    const url = '/src/core/events.ts'
    const events = (await import(/* @vite-ignore */ url)) as {
      emit: (name: string, payload: any) => void
    }
    g.controls.setAction('Look')
    g.controls.setWorldHidden(false)
    g.hud.showExamine('1a.sling', "The tie's neat. Even tension, tucked under itself. Nobody does that one-handed with their teeth, and nobody leaves it tight after they've found the vein.")
    events.emit('casefile:close', {})
  })

  const checkLayout = async (label: string) => {
    const rects = {
      hint: await getRect(page, '#hint'),
      action: await getRect(page, '#action-button'),
      notebook: await getRect(page, '#notebook-button'),
      look: await getRect(page, '#look-line'),
      dialogue: await getRect(page, '.dialogue'),
    }
    const viewport = await page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }))
    for (const [name, rect] of Object.entries(rects)) {
      expect(rect, `${label}: missing ${name}`).not.toBeNull()
      if (rect === null) continue
      expect(rect.left, `${label}: ${name} left`).toBeGreaterThanOrEqual(0)
      expect(rect.top, `${label}: ${name} top`).toBeGreaterThanOrEqual(0)
      expect(rect.right, `${label}: ${name} right`).toBeLessThanOrEqual(viewport.w + 0.5)
      expect(rect.bottom, `${label}: ${name} bottom`).toBeLessThanOrEqual(viewport.h + 0.5)
    }
    const hint = rects.hint!
    const action = rects.action!
    const notebook = rects.notebook!
    const look = rects.look!
    expect(overlaps(hint, action), `${label}: hint/action overlap`).toBe(false)
    expect(overlaps(hint, notebook), `${label}: hint/notebook overlap`).toBe(false)
    expect(overlaps(action, notebook), `${label}: action/notebook overlap`).toBe(false)
    expect(overlaps(hint, look), `${label}: hint/look overlap`).toBe(false)
    expect(overlaps(action, look), `${label}: action/look overlap`).toBe(false)
    expect(overlaps(notebook, look), `${label}: notebook/look overlap`).toBe(false)
  }

  await page.setViewportSize({ width: 320, height: 568 })
  await checkLayout('320x568 closed')
  await page.evaluate(async () => {
    const win = window as Win
    const g = win.__GAME__
    const url = '/src/dialogue/graphs/rosie-reception.ts'
    const mod = (await import(/* @vite-ignore */ url)) as any
    g.startDialogue(mod.ROSIE_RECEPTION)
  })
  const dialogueOpen = await page.evaluate(() => {
    const rect = document.querySelector('.dialogue')!.getBoundingClientRect()
    const hint = document.querySelector('#hint')!.getBoundingClientRect()
    const actionHidden = (document.querySelector('#action-button') as HTMLButtonElement).hidden
    const notebookHidden = (document.querySelector('#notebook-button') as HTMLButtonElement).hidden
    return {
      dialogue: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom },
      hint: { left: hint.left, top: hint.top, right: hint.right, bottom: hint.bottom },
      actionHidden,
      notebookHidden,
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
    }
  })
  expect(dialogueOpen.dialogue.left).toBeGreaterThanOrEqual(0)
  expect(dialogueOpen.dialogue.right).toBeLessThanOrEqual(dialogueOpen.viewportW + 0.5)
  expect(dialogueOpen.dialogue.bottom).toBeLessThanOrEqual(dialogueOpen.viewportH + 0.5)
  expect(overlaps(dialogueOpen.dialogue, dialogueOpen.hint), '320x568 dialogue/hint overlap').toBe(false)
  expect(dialogueOpen.actionHidden).toBe(true)
  expect(dialogueOpen.notebookHidden).toBe(true)
  await page.keyboard.press('Escape')

  // Safe-area insets are used by the phone HUD rules.
  const cssText = await page.evaluate(() =>
    Array.from(document.styleSheets)
      .flatMap((sheet) => {
        try {
          return Array.from(sheet.cssRules).map((rule) => rule.cssText)
        } catch {
          return []
        }
      })
      .join('\n'),
  )
  expect(cssText).toContain('env(safe-area-inset-bottom)')
  expect(cssText).toContain('env(safe-area-inset-left)')
  expect(cssText).toContain('env(safe-area-inset-right)')
  expect(cssText).toContain('env(safe-area-inset-top)')

  await page.setViewportSize({ width: 1280, height: 720 })
  await checkLayout('1280x720 closed')
  await page.evaluate(async () => {
    const win = window as Win
    const g = win.__GAME__
    const url = '/src/dialogue/graphs/rosie-reception.ts'
    const mod = (await import(/* @vite-ignore */ url)) as any
    g.startDialogue(mod.ROSIE_RECEPTION)
  })
  const desktopDialogue = await page.evaluate(() => {
    const rect = document.querySelector('.dialogue')!.getBoundingClientRect()
    const hint = document.querySelector('#hint')!.getBoundingClientRect()
    return {
      dialogue: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom },
      hint: { left: hint.left, top: hint.top, right: hint.right, bottom: hint.bottom },
      actionHidden: (document.querySelector('#action-button') as HTMLButtonElement).hidden,
      notebookHidden: (document.querySelector('#notebook-button') as HTMLButtonElement).hidden,
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
    }
  })
  expect(desktopDialogue.dialogue.left).toBeGreaterThanOrEqual(0)
  expect(desktopDialogue.dialogue.top).toBeGreaterThanOrEqual(0)
  expect(desktopDialogue.dialogue.right).toBeLessThanOrEqual(desktopDialogue.viewportW + 0.5)
  expect(desktopDialogue.dialogue.bottom).toBeLessThanOrEqual(desktopDialogue.viewportH + 0.5)
  expect(overlaps(desktopDialogue.dialogue, desktopDialogue.hint), '1280x720 dialogue/hint overlap').toBe(false)
  expect(desktopDialogue.actionHidden).toBe(true)
  expect(desktopDialogue.notebookHidden).toBe(true)
})

test('live diagnostics and deterministic test hooks', async ({ page }) => {
  test.setTimeout(90_000)
  await boot(page)
  await stopGame(page)

  const hookTypes = await page.evaluate(() => {
    const hooks = (window as Win).__THREE_GAME_TEST_HOOKS__
    if (!hooks) return null
    return Object.fromEntries(Object.entries(hooks).map(([key, value]) => [key, typeof value]))
  })
  expect(hookTypes).toEqual({
    seed: 'function',
    setState: 'function',
    setPausedForScreenshot: 'function',
    setReducedMotion: 'function',
    hideDebugUi: 'function',
    skipTitleCard: 'function',
    settleTitleCard: 'function',
    setCameraView: 'function',
    startChapter2: 'function',
  })

  const initial = await page.evaluate(() => (window as Win).__THREE_GAME_DIAGNOSTICS__)
  expect(initial).toMatchObject({
    complete: false,
    completedSceneId: null,
    score: 0,
    targetScore: 9,
    storey: 0,
    focusedId: null,
    inRange: false,
    interactionState: 'idle',
    evidence: [],
    filedCount: 0,
    gates: [],
    gateCount: 0,
    targetGateCount: 9,
    bagged: [],
    rosieStation: 'reception',
    morettiState: 'waiting',
    dialogue: { active: false, graphId: null, nodeId: null },
    notebookOpen: false,
    audioUnlocked: false,
  })
  expect(typeof initial.frame).toBe('number')
  expect(typeof initial.elapsed).toBe('number')
  expect(initial.player.position.y).toBeLessThan(-0.5)
  expect(initial.player.surface).toBe('bitumen')
  expect(initial.renderer.geometries).toBeGreaterThan(0)
  expect(initial.renderer.textures).toBeGreaterThan(0)
  expect(initial.canvas.width).toBeGreaterThan(0)
  expect(initial.canvas.clientWidth).toBeGreaterThan(0)
  expect(initial.canvas.dpr).toBeGreaterThan(0)

  // frame and elapsed follow the simulation, not wall-clock time.
  const stepped = await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    let elapsed = g.__testElapsed as number
    for (let i = 0; i < 3; i += 1) {
      elapsed += 0.05
      g.update(0.05, elapsed)
    }
    g.__testElapsed = elapsed
    return {
      frame: win.__THREE_GAME_DIAGNOSTICS__!.frame,
      elapsed: win.__THREE_GAME_DIAGNOSTICS__!.elapsed,
      expected: elapsed,
    }
  })
  expect(stepped.frame).toBe(initial.frame + 3)
  expect(stepped.elapsed).toBeCloseTo(stepped.expected, 6)

  // score/targetScore are live gate aliases, not constants.
  const gated = await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    g.player.spawn(0, 0, 3, 0)
    let elapsed = g.__testElapsed as number
    elapsed += 0.05
    g.update(0.05, elapsed)
    g.__testElapsed = elapsed
    const d = win.__THREE_GAME_DIAGNOSTICS__!
    return {
      gates: d.gates,
      score: d.score,
      gateCount: d.gateCount,
      targetScore: d.targetScore,
      targetGateCount: d.targetGateCount,
      total: g.gateTracker.total as number,
    }
  })
  expect(gated.gates).toEqual(['entry'])
  expect(gated.score).toBe(1)
  expect(gated.gateCount).toBe(1)
  expect(gated.total).toBe(9)
  expect(gated.targetScore).toBe(gated.total)
  expect(gated.targetGateCount).toBe(gated.total)

  // seed() resets seeded visual randomness (neon flicker phase).
  const seeded = await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    const hooks = win.__THREE_GAME_TEST_HOOKS__
    let neonMat: any = null
    g.lodge.props.neon.traverse((obj: any) => {
      if (neonMat === null && obj.isMesh && obj.material?.isMeshBasicMaterial) {
        neonMat = obj.material
      }
    })
    if (neonMat === null) return null
    const sample = () => {
      const out: number[] = []
      for (let i = 0; i < 40; i += 1) {
        g.lodge.update(i * 0.13, 0, g.player.position)
        out.push(Number(neonMat.opacity.toFixed(3)))
      }
      return out
    }
    hooks?.seed?.(12345)
    const a = sample()
    hooks?.seed?.(999)
    const b = sample()
    hooks?.seed?.(12345)
    const c = sample()
    return { a, b, c }
  })
  expect(seeded).not.toBeNull()
  expect(seeded!.c).toEqual(seeded!.a)
  expect(seeded!.b).not.toEqual(seeded!.a)

  // setReducedMotion(true) freezes ambient lodge motion (neon and tape).
  const ambient = await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    const hooks = win.__THREE_GAME_TEST_HOOKS__
    const raw = g.lodge.update
    let calls = 0
    g.lodge.update = (...args: any[]) => {
      calls += 1
      return raw.apply(g.lodge, args)
    }
    let elapsed = g.__testElapsed as number
    hooks?.setReducedMotion?.(true)
    for (let i = 0; i < 3; i += 1) {
      elapsed += 0.05
      g.update(0.05, elapsed)
    }
    const frozen = calls as number
    hooks?.setReducedMotion?.(false)
    elapsed += 0.05
    g.update(0.05, elapsed)
    g.__testElapsed = elapsed
    g.lodge.update = raw
    return { frozen, thawed: calls as number }
  })
  expect(ambient.frozen).toBe(0)
  expect(ambient.thawed).toBe(1)

  // setPausedForScreenshot freezes simulation but keeps rendering the frame.
  const paused = await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    const hooks = win.__THREE_GAME_TEST_HOOKS__
    const rawRender = g.renderer.render
    let renders = 0
    g.renderer.render = () => {
      renders += 1
    }
    const before = win.__THREE_GAME_DIAGNOSTICS__!
    hooks?.setPausedForScreenshot?.(true)
    const rendersAfterPause = renders as number
    let elapsed = g.__testElapsed as number
    g.player.moveTo(0, 0)
    for (let i = 0; i < 3; i += 1) {
      elapsed += 0.05
      g.update(0.05, elapsed)
    }
    const during = win.__THREE_GAME_DIAGNOSTICS__!
    const rendersDuring = renders as number
    const duringSnapshot = {
      frame: during.frame,
      elapsed: during.elapsed,
      position: during.player.position,
    }
    hooks?.setPausedForScreenshot?.(false)
    elapsed += 0.05
    g.update(0.05, elapsed)
    g.__testElapsed = elapsed
    const after = win.__THREE_GAME_DIAGNOSTICS__!
    g.renderer.render = rawRender
    g.player.stop()
    return {
      beforeFrame: before.frame,
      beforeElapsed: before.elapsed,
      beforePosition: before.player.position,
      rendersAfterPause,
      rendersDuring,
      duringSnapshot,
      afterFrame: after.frame,
      afterElapsed: after.elapsed,
    }
  })
  expect(paused.rendersAfterPause).toBeGreaterThanOrEqual(1)
  expect(paused.rendersDuring).toBeGreaterThanOrEqual(4)
  expect(paused.duringSnapshot.frame).toBe(paused.beforeFrame)
  expect(paused.duringSnapshot.elapsed).toBeCloseTo(paused.beforeElapsed, 6)
  expect(paused.duringSnapshot.position).toEqual(paused.beforePosition)
  expect(paused.afterFrame).toBe(paused.beforeFrame + 1)
  expect(paused.afterElapsed).toBeGreaterThan(paused.beforeElapsed)

  // hideDebugUi hides and restores debug UI nodes.
  const debugUi = await page.evaluate(() => {
    const win = window as Win
    const hooks = win.__THREE_GAME_TEST_HOOKS__
    const el = document.createElement('div')
    el.className = 'lil-gui'
    el.style.display = 'block'
    el.textContent = 'debug'
    document.body.appendChild(el)
    hooks?.hideDebugUi?.(true)
    const hidden = {
      display: getComputedStyle(el).display,
      classOnHtml: document.documentElement.classList.contains('debug-ui-hidden'),
    }
    hooks?.hideDebugUi?.(false)
    const shown = {
      display: getComputedStyle(el).display,
      classOnHtml: document.documentElement.classList.contains('debug-ui-hidden'),
    }
    el.remove()
    return { hidden, shown }
  })
  expect(debugUi).toEqual({
    hidden: { display: 'none', classOnHtml: true },
    shown: { display: 'block', classOnHtml: false },
  })

  // audioUnlocked reflects the real running audio context when a device exists.
  await page.mouse.click(8, 8)
  const unlock = await waitForAudioUnlock(page)
  if (unlock.state === 'running') {
    await expect
      .poll(() => page.evaluate(() => (window as Win).__GAME__.audio.mixer.isRunning as boolean))
      .toBe(true)
    const audioUnlocked = await page.evaluate(() => {
      const win = window as Win
      const g = win.__GAME__
      let elapsed = g.__testElapsed as number
      elapsed += 0.05
      g.update(0.05, elapsed)
      g.__testElapsed = elapsed
      return win.__THREE_GAME_DIAGNOSTICS__!.audioUnlocked
    })
    expect(audioUnlocked).toBe(true)
  } else {
    expect(
      unlock.state,
      `Audio device exists but AudioContext did not start (${unlock.error ?? 'no error'})`,
    ).toBe('unavailable')
    test.info().annotations.push({
      type: 'note',
      description: `Audio unlock check skipped: ${unlock.error ?? 'no audio device'}`,
    })
  }

  // setState('complete') and setState('active-play') are deterministic baselines.
  const states = await page.evaluate(() => {
    const win = window as Win
    const g = win.__GAME__
    const hooks = win.__THREE_GAME_TEST_HOOKS__
    const read = () => {
      const fade = document.querySelector('.scene-fade') as HTMLElement
      const style = getComputedStyle(fade)
      const d = win.__THREE_GAME_DIAGNOSTICS__!
      return {
        complete: d.complete,
        completedSceneId: d.completedSceneId,
        interactionState: d.interactionState,
        notebookOpen: d.notebookOpen,
        dialogueActive: d.dialogue.active,
        fadeOut: fade.classList.contains('is-out'),
        fadeOpacity: Number(style.opacity),
        fadeVisibility: style.visibility,
        fadePointerEvents: style.pointerEvents,
        sceneEnded: g.sceneEnded as boolean,
        titleCards: document.querySelectorAll('.title-card').length,
        notebookVisible: !(document.querySelector('#notebook-button') as HTMLButtonElement).hidden,
      }
    }
    hooks?.setState?.('complete')
    const complete = read()
    hooks?.setState?.('active-play')
    const active = read()
    return { complete, active }
  })
  expect(states.complete).toMatchObject({
    complete: true,
    completedSceneId: 'scene1',
    interactionState: 'blocked',
    notebookOpen: false,
    dialogueActive: false,
    fadeOut: true,
    fadeVisibility: 'visible',
    fadePointerEvents: 'auto',
    sceneEnded: true,
    titleCards: 0,
    notebookVisible: false,
  })
  expect(states.complete.fadeOpacity).toBeGreaterThan(0.99)
  expect(states.active).toMatchObject({
    complete: false,
    completedSceneId: null,
    interactionState: 'idle',
    notebookOpen: false,
    dialogueActive: false,
    fadeOut: false,
    fadeVisibility: 'hidden',
    fadePointerEvents: 'none',
    sceneEnded: false,
    titleCards: 0,
    notebookVisible: true,
  })
  expect(states.active.fadeOpacity).toBeLessThan(0.01)
})
