import './styles.css'
import { Game } from './game/Game.ts'
import { Character, loadCharacter } from './characters/character.ts'
import { Player } from './player/player.ts'

const loading = document.querySelector('#loading')

/** Move the loading bar on one step as each person arrives. */
async function counted<T>(work: Promise<T>): Promise<T> {
  const result = await work
  const bar = loading?.querySelector('progress')
  if (bar) bar.value += 1
  return result
}

async function boot(): Promise<void> {
  const [miller, rosie, moretti] = await Promise.all([
    counted(Character.create('miller')),
    counted(Character.create('rosie')),
    counted(Character.create('moretti', 0.98)),
    counted(loadCharacter('crystal')),
    counted(loadCharacter('constable-a')),
    counted(loadCharacter('constable-b')),
  ])
  const player = new Player(miller)
  const game = new Game(player, rosie, moretti)
  // The game starts drawing on the next frame. Uncover it once that has shown.
  requestAnimationFrame(() => requestAnimationFrame(() => loading?.remove()))
  // Dev hook for click-target testing in the browser console.
  ;(window as unknown as { __lodge?: unknown }).__lodge = {
    project: (x: number, y: number, z: number) => game.debugProject(x, y, z),
  }
  // Full deterministic hook set for templates, baselines and focus tests.
  game.installTestHooks()
  // ?start=1a, or #room-1a where the page cannot take a query.
  if (new URLSearchParams(window.location.search).get('start') === '1a' || window.location.hash === '#room-1a') game.startInRoom1A()
  // Expose for Playwright test inspection
  ;(window as unknown as { __GAME__?: any }).__GAME__ = game
  ;(window as unknown as { __GAME_SCENE__?: any }).__GAME_SCENE__ = game['scene']
  ;(window as unknown as { __GAME_CAMERA__?: any }).__GAME_CAMERA__ = game['iso'].camera
}

void boot().catch((err) => {
  console.error('Boot failed', err)
  loading?.remove()
  const msg = document.createElement('div')
  msg.id = 'boot-error'
  msg.textContent = 'Failed to start: ' + (err instanceof Error ? err.message : String(err))
  document.body.appendChild(msg)
})
