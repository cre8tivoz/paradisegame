import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';

type CanvasSample = {
  ok: boolean;
  reason: string;
  variance?: number;
  colorBuckets?: number;
};

async function sampleCanvas(page: import('@playwright/test').Page): Promise<CanvasSample> {
  const canvas = page.locator('#game-canvas');
  const box = await canvas.boundingBox();
  if (!box || box.width < 32 || box.height < 32) {
    return { ok: false, reason: 'canvas-too-small' };
  }

  const buffer = await canvas.screenshot();
  const png = PNG.sync.read(buffer);
  let min = 255;
  let max = 0;
  let alphaPixels = 0;
  const buckets = new Set<string>();
  const stride = Math.max(1, Math.floor((png.width * png.height) / 4096));

  for (let pixel = 0; pixel < png.width * png.height; pixel += stride) {
    const offset = pixel * 4;
    const r = png.data[offset];
    const g = png.data[offset + 1];
    const b = png.data[offset + 2];
    const a = png.data[offset + 3];
    min = Math.min(min, r, g, b);
    max = Math.max(max, r, g, b);
    if (a > 0) alphaPixels += 1;
    buckets.add(`${r >> 4},${g >> 4},${b >> 4},${a >> 6}`);
  }

  const variance = max - min;
  return {
    ok: alphaPixels > 256 && (variance > 8 || buckets.size > 3),
    reason: 'sampled',
    variance,
    colorBuckets: buckets.size,
  };
}

type WindowWithLodge = Window & {
  __lodge?: { project: (x: number, y: number, z: number) => { x: number; y: number } };
  __GAME__?: any;
  __THREE_GAME_TEST_HOOKS__?: { skipTitleCard?: () => void; setCameraView?: (view: 'overview' | 'follow') => void };
};

/** Project a floor target and find a clear canvas pixel the game picks as floor. */
async function findFloorClick(
  page: import('@playwright/test').Page,
  x: number,
  y: number,
  z: number,
): Promise<{ x: number; y: number }> {
  const point = await page.evaluate(
    ({ x, y, z }) => {
      const win = window as WindowWithLodge;
      const g = win.__GAME__;
      if (!g || !win.__lodge) {
        throw new Error('findFloorClick: game is not ready');
      }
      const base = win.__lodge.project(x, y, z);
      const offsets: Array<[number, number]> = [[0, 0]];
      for (let r = 3; r <= 90; r += 3) {
        for (let i = 0; i < 16; i += 1) {
          const angle = (i * Math.PI * 2) / 16;
          offsets.push([Math.cos(angle) * r, Math.sin(angle) * r]);
        }
      }
      for (const [ox, oy] of offsets) {
        const cx = Math.round(base.x + ox);
        const cy = Math.round(base.y + oy);
        if (cx < 1 || cy < 1 || cx > window.innerWidth - 1 || cy > window.innerHeight - 1) continue;
        if (document.elementFromPoint(cx, cy)?.id !== 'game-canvas') continue;
        if (g.pickEntryAt(cx, cy) !== undefined) continue;
        const floor = g.pickFloorAt(cx, cy);
        if (floor === null) continue;
        if (Math.abs(floor.y - y) > 0.1) continue;
        if (Math.hypot(floor.x - x, floor.z - z) > 1.0) continue;
        return { ok: true as const, x: cx, y: cy };
      }
      return { ok: false as const, screenX: base.x, screenY: base.y };
    },
    { x, y, z },
  );
  if (!point.ok) {
    throw new Error(`findFloorClick: no clear floor pixel near ${x},${y},${z} (screen ${point.screenX},${point.screenY})`);
  }
  return { x: point.x, y: point.y };
}

test('renders a nonblank interactive game canvas', async ({ page }, testInfo) => {
  // Software rendering in CI takes about 35 seconds for the click, the
  // full-page screenshot and the attachment. The movement poll below still
  // fails in 30 seconds if the click does nothing.
  test.setTimeout(90_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // Browsers auto-request /favicon.ico; we ship favicon.svg instead.
    if (text.includes('favicon.ico')) return;
    consoleErrors.push(text);
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/');
  // The loading screen goes once the game is running.
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60_000 })
  await expect(page.locator('#game-canvas')).toBeVisible();
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.waitForFunction(() => Boolean((window as WindowWithLodge).__lodge));
  // The opening title card is removed before a screenshot sample is taken.
  await page.evaluate(() => (window as WindowWithLodge).__THREE_GAME_TEST_HOOKS__?.skipTitleCard?.());
  // These tests click projected world points, so they run in the wide view.
  await page.evaluate(() => (window as WindowWithLodge).__THREE_GAME_TEST_HOOKS__?.setCameraView?.('overview'));
  await expect(page.locator('.title-card')).toHaveCount(0);

  const sample = await sampleCanvas(page);
  expect(sample, JSON.stringify(sample)).toMatchObject({ ok: true });

  const before = await page.evaluate(
    () => window.__THREE_GAME_DIAGNOSTICS__?.player.position ?? { x: 0, y: 0, z: 0 },
  );

  // Walk toward lodge interior (increasing z) — same path cutaway tests use.
  const clickPoint = await findFloorClick(page, before.x, before.y, before.z + 2.5);
  const coarse = await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches);
  if (coarse) {
    await page.touchscreen.tap(clickPoint.x, clickPoint.y);
  } else {
    await page.mouse.click(clickPoint.x, clickPoint.y);
  }

  await expect
    .poll(
      async () => {
        const pos = await page.evaluate(
          () => window.__THREE_GAME_DIAGNOSTICS__?.player.position ?? { x: 0, y: 0, z: 0 },
        );
        return Math.hypot(pos.x - before.x, pos.z - before.z);
      },
      { timeout: 30_000 },
    )
    .toBeGreaterThan(0.3);

  const screenshot = await page.screenshot({ fullPage: true });
  await testInfo.attach(`${testInfo.project.name}-game`, {
    body: screenshot,
    contentType: 'image/png',
  });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
