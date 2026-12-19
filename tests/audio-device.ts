import type { Page } from '@playwright/test'

/**
 * Read the result of the game's own audio unlock attempt after a real gesture.
 *
 * The mixer records the last resume() rejection. On a headless browser with no
 * sound card that rejection is an InvalidStateError or "Failed to start the
 * audio device" error. Tests can skip their audio checks in that case while
 * still failing if a device exists and the game itself never unlocked.
 */
export type AudioUnlockState = 'running' | 'unavailable' | 'blocked'

export interface AudioUnlockResult {
  state: AudioUnlockState
  error: string | null
}

const NO_AUDIO_DEVICE = /Failed to start the audio device|InvalidStateError|NotSupportedError/i

export async function waitForAudioUnlock(page: Page, timeoutMs = 2000): Promise<AudioUnlockResult> {
  const read = () =>
    page.evaluate(() => {
      const g = (window as Window & { __GAME__?: any }).__GAME__
      const mixer = g?.audio?.mixer
      return {
        running: Boolean(mixer?.isRunning),
        error: (mixer?.unlockError ?? null) as string | null,
      }
    })
  const deadline = Date.now() + timeoutMs
  let last = await read()
  while (!last.running && !(last.error !== null && NO_AUDIO_DEVICE.test(last.error)) && Date.now() < deadline) {
    await page.waitForTimeout(100)
    last = await read()
  }
  if (last.running) return { state: 'running', error: null }
  if (last.error !== null && NO_AUDIO_DEVICE.test(last.error)) {
    return { state: 'unavailable', error: last.error }
  }
  return { state: 'blocked', error: last.error }
}
