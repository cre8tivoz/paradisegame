# Phase 0 Baseline

- **Date:** 15 December 2026
- **Repo state:** `main` at commit `df73af9` (`RESCUE_PLAN.md` only)
- **Environment:** Ubuntu 24.04.5, Node v24.22.1, npm 11.19.1, Playwright 1.62.1
- **Renderer:** ANGLE over Vulkan 1.3 with SwiftShader (software rendering, no GPU)
- **Raw logs:** `artifacts/phase0/` (ignored by Git)
- **Boot screenshot:** `artifacts/phase0-boot.png` (ignored by Git)

No game source, test, or config file was changed in Phase 0.

## Summary

| Check | Command | Result |
| --- | --- | --- |
| Install | `npm ci` | Pass. 34 packages added. 4 high severity audit findings in dev dependencies. Production audit reports 0. |
| Build | `npm run build` | Pass. `tsc` and Vite build both succeed. |
| Test, first run | `npm test` | Fail before page load. All 10 tests fail at browser launch because the sandbox has no browser system libraries. |
| Test, after Chromium libraries | `npm test` | 4 passed, 6 failed in 2.8 minutes. All 4 passes are desktop cutaway tests. |
| Visual retest | `npx playwright test tests/visual.spec.ts --project=desktop-chrome --timeout=120000` | Pass in 33.8 seconds. The default run fails only because its 30 second test limit is too short for software rendering here. |
| Boot check | Vite preview and Chromium at 1280 x 720 | App loads. 0 page errors, 0 failed requests, 0 responses of 400 or more. 10 WebGL texture warnings. |
| Game code changed | `git status` | None. |

## Install

`npm ci` completed in 5 seconds and installed 34 packages.

- `npm ci` audit summary: 4 high severity findings.
- `npm audit --omit=dev`: 0 vulnerabilities.
- `npm audit fix` was not run.

`npx playwright install chromium webkit` downloaded Chromium 151, headless shell, FFmpeg, and WebKit 26.5. It warned that the host was missing many shared libraries.

The sandbox user has no root access and `sudo` is blocked. To run the tests, the missing libraries were downloaded with `apt-get download` and unpacked into `/tmp/phase0/root`. Chromium then ran with `LD_LIBRARY_PATH` pointing at that folder. No system files were changed. `/tmp/phase0` is temporary and may not survive the session.

A real CI runner should install the browser libraries with root access:

```bash
npx playwright install --with-deps chromium webkit
```

## Build

`npm run build` passed with exit code 0.

```text
tsc && vite build
vite v8.0.13 building client environment for production...
28 modules transformed.
dist/index.html                   0.51 kB | gzip: 0.31 kB
dist/assets/index-D_0iluAL.css    3.51 kB | gzip: 1.20 kB
dist/assets/index-y2maTxa_.js   554.73 kB | gzip: 143.79 kB | map: 2,857.48 kB
built in 442ms
```

There are no TypeScript errors and no Vite build warnings.

## Tests

The suite has 10 tests: 5 on `desktop-chrome` and 5 on `mobile-safari`. Each project has 4 cutaway tests and 1 visual test.

### First run in the raw sandbox

`npm test` failed all 10 tests in 2 to 3 ms each, before the app loaded.

- Chromium error: `libglib-2.0.so.0: cannot open shared object file`.
- WebKit error: host system is missing browser libraries.

These are environment failures, not game failures. Full log: `artifacts/phase0/test-first-run-no-browser-libs.log`.

### After adding Chromium libraries in `/tmp`

Command:

```bash
export LD_LIBRARY_PATH=/tmp/phase0/root/usr/lib/x86_64-linux-gnu:/tmp/phase0/root/lib/x86_64-linux-gnu
export PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1
npm test
```

Result: **4 passed, 6 failed (2.8 minutes)**.

| Project | Test | Result | Time |
| --- | --- | --- | --- |
| `desktop-chrome` | Cutaway: ceilings always hidden at start | Pass | 12.5s |
| `desktop-chrome` | Cutaway: ground floor visible, ceilings hidden after walking inside | Pass | 23.9s |
| `desktop-chrome` | Cutaway: different walls culled at different azimuths | Pass | 57.9s |
| `desktop-chrome` | Cutaway: first floor, ground floor hidden, no ceiling above Miller | Pass | 33.4s |
| `desktop-chrome` | Visual: renders a nonblank interactive game canvas | Fail | 36.5s, 30s timeout |
| `mobile-safari` | All 5 tests | Fail | 0.1 to 0.2s each |

Full log: `artifacts/phase0/test-full.log`.

### Desktop visual test failure

Error: `Test timeout of 30000ms exceeded` in `tests/visual.spec.ts:78`.

The debug log shows the test reached its final full-page screenshot and browser close before the 30 second limit expired. A rerun with `--timeout=120000` passed in 33.8 seconds. The failure is caused by the slow software renderer plus the default 30 second test limit. It is still a real failure of the default `npm test` command in this sandbox.

Logs: `artifacts/phase0/test-desktop.log` and `artifacts/phase0/test-visual-120s.log`.

### Mobile Safari failure

All 5 `mobile-safari` tests fail at `browserContext.newPage`. Playwright's browser log shows:

```text
Could not create WPE EGL display: EGL_SUCCESS. Aborting...
```

WebKit needs an EGL display, and this sandbox has none. The mobile suite has not tested the game yet. Mobile browser behavior stays unverified until it runs on a host with EGL or a real WebKit browser.

Logs: `artifacts/phase0/mobile-browser-debug.log`.

### Passing tests that hide known bugs

The first-floor cutaway test passes, but it never checks `storey`, Miller's height, or the first-floor visibility state. Miller is still stuck at `y = 0`. This passing result does not contradict findings R8 and R10 in `RESCUE_PLAN.md`.

## Boot check

The production build was served with Vite preview on port 4188 and opened in Chromium at 1280 x 720.

### What loaded

- Page title: `The Paradise Lodge`.
- Canvas: 1280 x 720, DPR 1.
- 15 resources loaded: JS, CSS, 6 character sprite images, 6 world textures, and the favicon.
- 0 page errors.
- 0 console errors.
- 0 failed requests.
- 0 HTTP responses of 400 or more.
- `window.__GAME__` and `window.__lodge` exist.
- `window.__THREE_GAME_TEST_HOOKS__` is missing.
- DOM contains the canvas, an empty `#look-line`, `#hint`, and `#dialogue-host` with the closed notebook. There is no title card and no open dialogue.

### Diagnostics at about 9 seconds

```json
{
  "frame": 549,
  "score": 0,
  "targetScore": 0,
  "complete": false,
  "player": { "position": { "x": 0.6, "y": 0, "z": -7.4 }, "speed": 0 },
  "renderer": { "calls": 262, "triangles": 3100, "geometries": 261, "textures": 11 }
}
```

- `player.y` is 0. The lodge spawn on the road is at `y = -0.85`. This matches R3.
- `score` and `targetScore` are both 0. They are hard-coded, not real gate counts. This matches R10.
- Test hooks are missing. This matches R10.

### Console warnings

- 10 x `THREE.WebGLRenderer: Texture marked for update but no image data found.`
- 4 x `GPU stall due to ReadPixels` from the software renderer, caused by the screenshot readback.

The texture warning is a new baseline observation. It is not in the R1 to R10 list. Check texture cloning and `needsUpdate` calls before image load during Phase 1 and Phase 5. Do not add a discovery sound for it or change game behavior for it.

### Visual state

See `artifacts/phase0-boot.png`.

- A large brown `Stage` floor covers almost the whole view and hides the road.
- The lodge rooms and props look small inside that floor.
- Room 1A, the verandah, and the yard are not visible. They do not exist in the active scene.
- The scene matches findings R1 and R2 in `RESCUE_PLAN.md`.
- No title card is shown. The active game has no title card path.

## Failure map

| Baseline failure or warning | Type | Plan link | Next action |
| --- | --- | --- | --- |
| 10 tests fail at launch with missing browser libraries | Environment | Phase 0, Phase 5 | Run `npx playwright install --with-deps chromium webkit` on CI with root access. |
| Desktop visual test hits the 30s timeout | Environment and test limit | R10, Phase 5 | It passes at 120s. Make waits and timeouts stable in Phase 5. |
| 5 mobile-safari tests fail with no WPE EGL display | Environment blocker | Phase 5 | Run on a host with EGL or a real browser. Mobile stays unverified for now. |
| First-floor cutaway test passes without checking the first floor | Test gap | R8, R10 | Add real storey and height assertions in Phase 5. |
| 10 WebGL texture update warnings | Runtime warning, new observation | Phase 1, Phase 5 console-clean check | Find the texture or clone that marks an image before it loads. Fix in the phase that owns the mesh or material. |
| Hard-coded diagnostics and missing test hooks | Runtime and test gap | R10, Phase 5 | Implement live diagnostics and hooks in Phase 5. |
| Duplicate Stage floor covers the world | Visual and world bug | R1, R2, Phase 1 | Remove the Stage floor from the active world in Phase 1. |
| Miller at `y = 0` on a road at `y = -0.85` | Movement bug | R3, Phase 1 | Use the collision solver and real floor height in Phase 1. |

## Rerun commands for this session

```bash
export LD_LIBRARY_PATH=/tmp/phase0/root/usr/lib/x86_64-linux-gnu:/tmp/phase0/root/lib/x86_64-linux-gnu
export PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1

npm run build
npm test
npx playwright test tests/visual.spec.ts --project=desktop-chrome --timeout=120000
```
