import './styles.css'
import { Game } from './game/Game.ts'
import { Billboard } from './sprites/billboard.ts'
import { Player } from './player/player.ts'

async function boot(): Promise<void> {
  const [miller, rosie, moretti] = await Promise.all([
    Billboard.create('miller', { height: 1.85, scale: 1 }),
    Billboard.create('rosie', { height: 1.75, scale: 1 }),
    Billboard.create('moretti', { height: 1.82, scale: 1 }),
  ])
  const player = new Player(miller)
  const game = new Game(player, rosie, moretti)
  // Dev hook for click-target testing in the browser console.
  ;(window as unknown as { __lodge?: unknown }).__lodge = {
    project: (x: number, y: number, z: number) => game.debugProject(x, y, z),
  }
  // Phase 4 title-card hook; Phase 5 fills the full deterministic hook set.
  ;(window as unknown as { __THREE_GAME_TEST_HOOKS__?: unknown }).__THREE_GAME_TEST_HOOKS__ = {
    skipTitleCard: () => game.skipTitleCard(),
    settleTitleCard: () => game.settleTitleCard(),
  }
  // Expose for Playwright test inspection
  ;(window as unknown as { __GAME__?: any }).__GAME__ = game
  ;(window as unknown as { __GAME_SCENE__?: any }).__GAME_SCENE__ = game['scene']
  ;(window as unknown as { __GAME_CAMERA__?: any }).__GAME_CAMERA__ = game['iso'].camera
}

void boot().catch((err) => {
  console.error('Boot failed', err)
  const msg = document.createElement('div')
  msg.id = 'boot-error'
  msg.textContent = 'Failed to start: ' + (err instanceof Error ? err.message : String(err))
  document.body.appendChild(msg)
})
