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
  requestAnimationFrame(() => requestAnimationFrame(() => {
    loading?.remove()
    game.startOpening()
  }))
  // Dev hook for click-target testing in the browser console.
  ;(window as unknown as { __lodge?: unknown }).__lodge = {
    project: (x: number, y: number, z: number) => game.debugProject(x, y, z),
  }
  // Full deterministic hook set for templates, baselines and focus tests.
  game.installTestHooks()
  // ?start=1a, chapter2, chapter3 or chapter4, or #room-1a, #chapter-2, #chapter-3 and #chapter-4 where the page cannot take a query.
  const start = new URLSearchParams(window.location.search).get('start')
  if (start === '1a' || window.location.hash === '#room-1a') game.startInRoom1A()
  if (start === 'chapter2' || window.location.hash === '#chapter-2') game.openChapter2()
  if (start === 'chapter3' || window.location.hash === '#chapter-3') game.openChapter3()
  if (start === 'chapter4' || window.location.hash === '#chapter-4') game.openChapter4()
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
