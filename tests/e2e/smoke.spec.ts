import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end smoke tests.
 *
 * They prove the built game boots, reaches a level, survives input, completes
 * a level, unlocks the next one, and starts it — all without a runtime error.
 *
 *   npx playwright install chromium
 *   npm run test:e2e
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return (game?.scene.getScenes(true) ?? []).map((scene: any) => scene.scene.key as string);
  });
}

async function bootToTitle(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      return Boolean(game?.isBooted && game.scene.isActive('Title'));
    },
    null,
    { timeout: 15_000 },
  );
}

async function bootToLevel(page: Page): Promise<void> {
  await bootToTitle(page);

  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__?.scene.isActive('LevelSelect'),
    null,
    { timeout: 10_000 },
  );

  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const gameScene = game?.scene.getScene('Game');
      const hudScene = game?.scene.getScene('Hud');
      return Boolean(
        game?.scene.isActive('Game') &&
          game.scene.isActive('Hud') &&
          gameScene?.player?.body &&
          gameScene?.levelDef?.id === '1-1' &&
          hudScene?.children?.list?.length > 0,
      );
    },
    null,
    { timeout: 10_000 },
  );
}

test('boots, starts 1-1, and survives movement input', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  const startX = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return game.scene.getScene('Game').player.x as number;
  });

  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true })));
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
          return game.scene.getScene('Game').player.x as number;
        }),
      { timeout: 5_000 },
    )
    .toBeGreaterThan(startX + 10);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true })));
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
          return game.scene.getScene('Game').player.body.velocity.y as number;
        }),
      { timeout: 5_000 },
    )
    .toBeLessThan(0);
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight', bubbles: true }));
  });

  expect(errors, errors.join('\n')).toEqual([]);
});

test('completing 1-1 unlocks 1-2 and Enter starts the next level', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  // Move the player onto the goal instead of playing the whole level. This
  // tests the completion -> save -> next-level path without a long input
  // sequence that would be brittle.
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });

  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__?.scene.isActive('Result'),
    null,
    { timeout: 10_000 },
  );

  const result = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Result');
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    return {
      outcome: scene?.result?.outcome ?? null,
      unlocked: save?.unlocked ?? [],
      best: save?.best ?? {},
    };
  });

  expect(result.outcome).toBe('complete');
  expect(result.unlocked).toContain('1-2');
  expect(result.best['1-1']).toBeTruthy();

  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game?.scene.getScene('Game');
      const hud = game?.scene.getScene('Hud');
      return Boolean(
        game?.scene.isActive('Game') &&
          game.scene.isActive('Hud') &&
          scene?.levelDef?.id === '1-2' &&
          scene?.player?.body &&
          hud?.children?.list?.length > 0,
      );
    },
    null,
    { timeout: 10_000 },
  );

  expect(await activeScenes(page)).toContain('Hud');
  expect(errors, errors.join('\n')).toEqual([]);
});
