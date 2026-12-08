import Phaser from 'phaser';
import { DEPTH, GAME, viewport } from '@/config/game';
import { input } from '@/systems/InputManager';

type TouchAction = 'left' | 'right' | 'jump' | 'dash';

interface ControlItem {
  circle: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
  pos: (w: number, h: number) => { x: number; y: number };
}

/**
 * On-screen controls for touch devices.
 * Adapts to `Phaser.Scale.EXPAND` viewports on creation and resize.
 */
export class TouchControls {
  private items: ControlItem[] = [];

  constructor(private scene: Phaser.Scene) {
    scene.input.addPointer(3);

    this.makeButton(38, '◀', 'left', (_w, h) => ({ x: 76, y: h - 76 }));
    this.makeButton(38, '▶', 'right', (_w, h) => ({ x: 168, y: h - 76 }));
    this.makeButton(34, '⚡', 'dash', (w, h) => ({ x: w - 172, y: h - 64 }));
    this.makeButton(46, '⤒', 'jump', (w, h) => ({ x: w - 84, y: h - 92 }));
  }

  layout(): void {
    const { w, h } = viewport(this.scene);
    for (const item of this.items) {
      const { x, y } = item.pos(w, h);
      item.circle.setPosition(x, y);
      item.label.setPosition(x, y);
    }
  }

  private makeButton(
    radius: number,
    glyph: string,
    action: TouchAction,
    pos: (w: number, h: number) => { x: number; y: number },
  ): void {
    const { w, h } = viewport(this.scene);
    const { x, y } = pos(w, h);

    const circle = this.scene.add
      .circle(x, y, radius, 0xffffff, 0.16)
      .setStrokeStyle(2, 0xffffff, 0.35)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: false });

    const label = this.scene.add
      .text(x, y, glyph, {
        fontFamily: GAME.FONT,
        fontSize: `${Math.round(radius * 0.8)}px`,
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    const press = (down: boolean) => {
      input.setTouch(action, down);
      circle.setFillStyle(0xffffff, down ? 0.34 : 0.16);
    };

    circle.on('pointerdown', () => press(true));
    circle.on('pointerup', () => press(false));
    circle.on('pointerout', () => press(false));
    circle.on('pointerupoutside', () => press(false));

    this.items.push({ circle, label, pos });
  }

  destroy(): void {
    input.setTouch('left', false);
    input.setTouch('right', false);
    input.setTouch('jump', false);
    input.setTouch('dash', false);
    this.items.forEach(({ circle, label }) => {
      circle.destroy();
      label.destroy();
    });
    this.items = [];
  }
}
