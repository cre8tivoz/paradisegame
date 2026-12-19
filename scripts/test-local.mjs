#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// One free local check: type check, then both Playwright projects.
//
// Browser library paths and the software EGL fallback are filled by
// playwright.config.ts through ensurePlaywrightEnv(), so this script needs no
// hand-set /tmp paths or environment variables. Extra arguments go to
// Playwright, for example:
//   npm run test:local -- --project=mobile-safari tests/interaction.spec.ts

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const isWindows = process.platform === 'win32'
const npx = isWindows ? 'npx.cmd' : 'npx'

function run(label, args) {
  console.log(`\n[test:local] ${label}`)
  const result = spawnSync(npx, args, {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
    shell: isWindows,
  })
  if (result.error) {
    console.error(`[test:local] Could not start ${npx}: ${result.error.message}`)
    process.exit(1)
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

run('Type check', ['tsc', '--noEmit'])
run('Playwright (both projects by default)', ['playwright', 'test', ...process.argv.slice(2)])
