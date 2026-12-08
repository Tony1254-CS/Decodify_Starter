import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import type { GameScene } from '../../src/scenes/GameScene';
import type { Sentinel } from '../../src/entities/enemies/Sentinel';
import type { Checkpoint } from '../../src/entities/Checkpoint';

declare global {
  interface Window {
    __DECODIFY__?: Phaser.Game;
  }
}

async function selectScreen(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(
    () => Boolean(window.__DECODIFY__?.isBooted && window.__DECODIFY__.scene.isActive('Title')),
    null,
    { timeout: 15_000 },
  );
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => {
      const game = window.__DECODIFY__;
      const scene = game?.scene.getScene('LevelSelect');
      return Boolean(
        game?.scene.isActive('LevelSelect') &&
          scene &&
          scene.children.list.filter((c) => c.type === 'Container').length === 6,
      );
    },
    null,
    { timeout: 10_000 },
  );
}

async function waitForGameAndHud(page: Page, expectedLevelId?: string): Promise<void> {
  await page.waitForFunction(
    (levelId) => {
      const game = window.__DECODIFY__;
      if (!game?.scene.isActive('Game') || !game.scene.isActive('Hud')) return false;
      const gameScene = game.scene.getScene('Game') as GameScene;
      const hudScene = game.scene.getScene('Hud');
      if (!gameScene?.player?.body || !hudScene?.children?.list?.length) return false;
      return levelId ? gameScene.levelDef?.id === levelId : true;
    },
    expectedLevelId,
    { timeout: 10_000 },
  );
}

async function openRelayLabWithG(page: Page): Promise<void> {
  await page.keyboard.press('g');
  await page.waitForFunction(
    () => {
      const scene = window.__DECODIFY__?.scene.getScene('LevelSelect');
      return Boolean(
        scene?.children.list.some(
          (c) =>
            c.type === 'Container' &&
            (c as Phaser.GameObjects.Container).list.some(
              (child) =>
                child.type === 'Text' &&
                (child as Phaser.GameObjects.Text).text.includes('AI BONUS'),
            ),
        ),
      );
    },
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.press('1');
}

test('level select re-entry keeps six cards inside the canvas and G composes offline', async ({
  page,
}) => {
  await selectScreen(page);
  await expect
    .poll(() => page.evaluate(() => window.__DECODIFY__!.sound.get('music-menu')?.isPlaying))
    .toBe(true);
  await page.keyboard.press('u');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const scene = window.__DECODIFY__!.scene.getScene('LevelSelect');
        return (
          window.__DECODIFY__!.scene.isActive('LevelSelect') &&
          scene.children.list.filter(
            (c) => c.type === 'Container' && (c as Phaser.GameObjects.Container).list.some(
              (child) => child.type === 'Text' && (child as Phaser.GameObjects.Text).text === 'PLAY',
            ),
          ).length
        );
      }),
    )
    .toBe(5);
  await page.keyboard.press('u');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const scene = window.__DECODIFY__!.scene.getScene('LevelSelect');
        return scene.children.list.filter((child) => child.type === 'Container').length;
      }),
    )
    .toBe(6);
  const cards = await page.evaluate(() => {
    const scene = window.__DECODIFY__!.scene.getScene('LevelSelect');
    return scene.children.list
      .filter((child) => child.type === 'Container')
      .map((child) => {
        const bounds = (child as Phaser.GameObjects.Container).getBounds();
        return { left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom };
      });
  });
  expect(cards).toHaveLength(6);
  expect(cards.every((c) => c.left >= 0 && c.right <= 960 && c.top > 110 && c.bottom < 460)).toBe(
    true,
  );
  await page.screenshot({ path: 'test-results/observatory-level-select.png' });
  await openRelayLabWithG(page);
  await waitForGameAndHud(page, 'ai-architect');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const hud = window.__DECODIFY__!.scene.getScene('Hud');
        return hud.children.list.some(
          (c) =>
            c.type === 'Text' && (c as Phaser.GameObjects.Text).text.includes('AI · OFFLINE'),
        );
      }),
    )
    .toBe(true);
  await page.screenshot({ path: 'test-results/observatory-offline-stage.png' });
});

test('the hovering drone freezes and can only be stomped during STUN', async ({ page }) => {
  await selectScreen(page);
  await page.keyboard.press('u');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
        return Array.isArray(save?.unlocked) && save.unlocked.includes('2-1');
      }),
    )
    .toBe(true);
  await page.keyboard.press('4');
  await waitForGameAndHud(page, '2-1');

  const result = await page.evaluate(() => {
    const scene = window.__DECODIFY__!.scene.getScene('Game') as GameScene;
    const drone = scene.groups.enemies.getChildren().find((enemy) =>
      enemy.getData('enemyType') === 'enemy.drone',
    ) as { onStomp: (time: number) => string; alive: boolean } | undefined;
    if (!drone) throw new Error('Sentinel Foundry has no signal drone');
    const blocked = drone.onStomp(scene.time.now + 10000);
    const stunAt = scene.time.now + 20000;
    scene.player.onSignalEvent?.('land', stunAt);
    const defeated = drone.onStomp(stunAt);
    return { blocked, defeated, alive: drone.alive };
  });
  expect(result).toEqual({ blocked: 'blocked', defeated: 'defeated', alive: false });
});

test('rewiring changes live outputs, checkpoint rollback consumes banked coins, and mute persists', async ({
  page,
}) => {
  await selectScreen(page);
  await page.keyboard.press('Enter');
  await waitForGameAndHud(page, '1-1');
  await page.keyboard.press('e');
  await expect
    .poll(() =>
      page.evaluate(() =>
        window
          .__DECODIFY__!.scene.getScene('Hud')
          .children.list.some(
            (c) => c.type === 'Text' && (c as Phaser.GameObjects.Text).text.includes('WIRE B'),
          ),
      ),
    )
    .toBe(true);
  await page.evaluate(() => {
    const scene = window.__DECODIFY__!.scene.getScene('Game') as GameScene;
    const sentinel = scene.groups.enemies
      .getChildren()
      .find(
        (c) => (c as Phaser.Physics.Arcade.Sprite).texture.key === 'sentinel',
      ) as Sentinel;
    const original = scene.player.onSignalEvent;
    scene.player.onSignalEvent = (source, time) => {
      original?.(source, time);
      if (source === 'takeoff') scene.registry.set('test:jumpStunned', sentinel.isStunned(time));
    };
  });
  await page.keyboard.down('Space');
  await expect.poll(() => page.evaluate(() => window.__DECODIFY__!.registry.get('test:jumpStunned'))).toBe(true);
  await page.keyboard.up('Space');
  await page.evaluate(() => {
    const scene = window.__DECODIFY__!.scene.getScene('Game') as GameScene;
    const signalAt = scene.time.now + 2500;
    scene.player.onSignalEvent?.('land', signalAt);
    const bridge = scene.groups.platforms.getChildren()[0] as Phaser.Physics.Arcade.Image;
    (bridge as Phaser.Physics.Arcade.Image & { syncSignal?: (time: number, body: Phaser.Physics.Arcade.Body) => void })
      .syncSignal?.(signalAt, scene.player.body);
    scene.registry.set('test:landBridged', !bridge.body!.checkCollision.none);
  });
  await expect.poll(() => page.evaluate(() => window.__DECODIFY__!.registry.get('test:landBridged'))).toBe(true);
  await page.evaluate(() => {
    const scene = window.__DECODIFY__!.scene.getScene('Game') as GameScene;
    const coin = scene.groups.coins
      .getChildren()
      .find((c) => c.getData('rewardId') === '1-1:coin:8:14') as Phaser.Physics.Arcade.Image;
    scene.player.body.reset(coin.x, coin.y);
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const scene = window.__DECODIFY__!.scene.getScene('Game') as GameScene;
        const hud = window.__DECODIFY__!.scene.getScene('Hud');
        const targetCoin = scene.groups.coins
          .getChildren()
          .find((c) => c.getData('rewardId') === '1-1:coin:8:14') as
          | (Phaser.Physics.Arcade.Image & { collected?: boolean })
          | undefined;
        const coinGoneOrCollected = !targetCoin || Boolean(targetCoin.collected);
        const hudTexts = hud.children.list.filter(
          (c): c is Phaser.GameObjects.Text => c.type === 'Text',
        );
        const coinCounter = hudTexts.find((t) => t.x === 44 && t.y === 27)?.text;
        const scoreCounter = hudTexts.find((t) => t.x === 104 && t.y === 27)?.text;
        return {
          collected: coinGoneOrCollected,
          coinCounter,
          scoreCounter,
        };
      }),
    )
    .toEqual({ collected: true, coinCounter: '1', scoreCounter: 'SCORE 10' });
  await page.evaluate(() => {
    const scene = window.__DECODIFY__!.scene.getScene('Game') as GameScene;
    scene.player.body.reset(35 * 32 + 16, 14 * 32 + 16);
  });
  await expect.poll(() => page.evaluate(() => {
    const scene = window.__DECODIFY__!.scene.getScene('Game') as GameScene;
    return (scene.children.list.find((c) => c.type === 'Image' && (c as Phaser.GameObjects.Image).texture.key === 'checkpoint') as Checkpoint).activated;
  })).toBe(true);
  await page.evaluate(() => {
    const scene = window.__DECODIFY__!.scene.getScene('Game') as GameScene;
    scene.player.body.reset(scene.player.x, scene.level.heightPx + 160);
  });
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const scene = window.__DECODIFY__!.scene.getScene('Game') as GameScene;
          return {
            x: Math.round(scene.player.x / 32),
            coinRespawned: scene.groups.coins
              .getChildren()
              .some((c) => c.getData('rewardId') === '1-1:coin:8:14'),
          };
        }),
      { timeout: 10000 },
    )
    .toEqual({ x: 36, coinRespawned: false });
  await page.keyboard.press('m');
  expect(await page.evaluate(() => localStorage.getItem('decodify.muted.v1'))).toBe('1');
  await page.reload();
  await page.waitForFunction(() => window.__DECODIFY__?.scene.isActive('Title'));
  expect(await page.evaluate(() => localStorage.getItem('decodify.muted.v1'))).toBe('1');
});

test('real Groq request composes a truthful live or offline AI bonus result', async ({ page }) => {
  const aiRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/llm/v1/chat/completions')) aiRequests.push(request.url());
  });
  await selectScreen(page);
  await openRelayLabWithG(page);
  await waitForGameAndHud(page, 'ai-architect');
  await expect
    .poll(() =>
      page.evaluate(() =>
        window
          .__DECODIFY__!.scene.getScene('Hud')
          .children.list.some(
            (c) =>
              c.type === 'Text' &&
              ((c as Phaser.GameObjects.Text).text.includes('AI · LIVE') ||
                (c as Phaser.GameObjects.Text).text.includes('AI · OFFLINE')),
          ),
      ),
    )
    .toBe(true);
  expect(aiRequests.length).toBeGreaterThan(0);
});

test('the final Relay Warden requires three STUN windows before the beacon opens', async ({
  page,
}) => {
  await selectScreen(page);
  await page.keyboard.press('u');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
        return Array.isArray(save?.unlocked) && save.unlocked.includes('2-2');
      }),
    )
    .toBe(true);
  await page.keyboard.press('5');
  await waitForGameAndHud(page, '2-2');
  await page.waitForFunction(() => {
    const hud = window.__DECODIFY__?.scene.getScene('Hud');
    return hud?.children.list.some(
      (child) => child.type === 'Text' && (child as Phaser.GameObjects.Text).text.includes('Wire B: jump'),
    );
  });
  const hintTop = await page.evaluate(() => {
    const hud = window.__DECODIFY__!.scene.getScene('Hud');
    const hint = hud.children.list.find(
      (child) => child.type === 'Text' && (child as Phaser.GameObjects.Text).text.includes('Wire B: jump'),
    ) as Phaser.GameObjects.Text;
    return hint.getBounds().top;
  });
  expect(hintTop).toBeGreaterThanOrEqual(54);
  expect(hintTop).toBeLessThan(140);

  const before = await page.evaluate(() => {
    const scene = window.__DECODIFY__!.scene.getScene('Game') as GameScene;
    const warden = scene.groups.enemies.getChildren().find((enemy) =>
      enemy.getData('enemyType') === 'enemy.warden',
    ) as { onStomp: (time: number) => string; remainingHealth: number } | undefined;
    if (!warden) throw new Error('Final level has no Relay Warden');
    // Let the spawn landing's default-Wire-A stun window expire before checking
    // that the Warden rejects an unpowered stomp.
    const afterSpawnSignal = scene.time.now + 5000;
    return { result: warden.onStomp(afterSpawnSignal), health: warden.remainingHealth };
  });
  expect(before).toEqual({ result: 'blocked', health: 3 });

  const hits = await page.evaluate(() => {
    const scene = window.__DECODIFY__!.scene.getScene('Game') as GameScene;
    const warden = scene.groups.enemies.getChildren().find((enemy) =>
      enemy.getData('enemyType') === 'enemy.warden',
    ) as unknown as {
      onStomp: (time: number) => string;
      remainingHealth: number;
      alive: boolean;
    };
    scene.player.onSwapRequested?.(scene.time.now);
    const start = scene.time.now + 5000;
    scene.player.onSignalEvent?.('takeoff', start);
    const results = [
      warden.onStomp(start),
      warden.onStomp(start + 600),
      warden.onStomp(start + 1200),
    ];
    return { results, health: warden.remainingHealth, alive: warden.alive };
  });
  expect(hits).toEqual({ results: ['damaged', 'damaged', 'defeated'], health: 0, alive: false });

  await page.evaluate(() => {
    const scene = window.__DECODIFY__!.scene.getScene('Game') as GameScene;
    scene.player.body.reset(scene.level.goal!.x, scene.level.goal!.y - 30);
  });
  await page.waitForFunction(() => window.__DECODIFY__?.scene.isActive('Result'));
  const resultBounds = await page.evaluate(() => {
    const scene = window.__DECODIFY__!.scene.getScene('Result');
    const text = scene.children.list.filter(
      (child): child is Phaser.GameObjects.Text => child.type === 'Text',
    );
    const metrics = text.find((child) => child.text.includes('Wire swaps'));
    const mastery = text.find((child) => child.text.includes('SIGNAL MASTERY'));
    if (!metrics || !mastery) throw new Error('Result metrics or mastery rank is missing');
    return { metricsBottom: metrics.getBounds().bottom, masteryTop: mastery.getBounds().top };
  });
  expect(resultBounds.metricsBottom).toBeLessThan(resultBounds.masteryTop);
});
