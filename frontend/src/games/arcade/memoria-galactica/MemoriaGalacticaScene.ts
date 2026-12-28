import Phaser from 'phaser';
import type { InstantGameProgress, InstantGameResult } from '../../instant';

export interface MemoryCallbacks {
  onProgress: (progress: InstantGameProgress) => void;
  onFinish: (result: InstantGameResult) => void;
  onFlip: () => void;
  onMatch: () => void;
  onMiss: () => void;
  onWin: () => void;
  onLose: () => void;
  reducedMotion: boolean;
}

interface CardEntity {
  pair: number;
  sprite: Phaser.GameObjects.Image;
  faceKey: string;
  revealed: boolean;
  matched: boolean;
}

const W = 960;
const H = 600;
const CARD_W = 92;
const CARD_H = 122;
const GAP = 16;
const COLS = 4;
const PAIRS = 8;
const START_SECONDS = 60;
const GRID_X = (W - (COLS * CARD_W + (COLS - 1) * GAP)) / 2;
const GRID_Y = 58;

export class MemoriaGalacticaScene extends Phaser.Scene {
  private callbacks: MemoryCallbacks;
  private cards: CardEntity[] = [];
  private firstPick: CardEntity | null = null;
  private locked = false;
  private mismatchTimer = 0;
  private pendingHide: CardEntity[] = [];
  private paused = false;
  private finished = false;
  private finishTimer = 0;
  private result: InstantGameResult | null = null;
  private timeLeft = START_SECONDS;
  private matches = 0;
  private mistakes = 0;
  private progressTimer = 0;
  private hudText!: Phaser.GameObjects.Text;
  private hudGraphics!: Phaser.GameObjects.Graphics;
  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(callbacks: MemoryCallbacks) {
    super('MemoriaGalactica');
    this.callbacks = callbacks;
  }

  create(): void {
    this.cards = [];
    this.firstPick = null;
    this.locked = false;
    this.mismatchTimer = 0;
    this.pendingHide = [];
    this.paused = false;
    this.finished = false;
    this.finishTimer = 0;
    this.result = null;
    this.timeLeft = START_SECONDS;
    this.matches = 0;
    this.mistakes = 0;
    this.progressTimer = 0;

    this.createTextures();
    this.buildBackdrop();
    this.buildHud();
    this.buildCards();

    this.sparkEmitter = this.add.particles(0, 0, 'spark', {
      emitting: false,
      speed: { min: 70, max: 230 },
      angle: { min: 0, max: 360 },
      lifespan: { min: 280, max: 560 },
      scale: { start: 0.85, end: 0 },
      alpha: { start: 1, end: 0 },
      gravityY: 60,
    });
    this.sparkEmitter.setDepth(20);

    const onPause = (value: boolean) => this.setPaused(value);
    this.game.events.on('app-pause', onPause);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off('app-pause', onPause);
    });

    this.callbacks.onProgress({ score: 0, detail: `0/${PAIRS} parejas · ${START_SECONDS} s` });
    if (this.game.registry.get('app-paused') === true) {
      this.setPaused(true);
    }
  }

  update(_time: number, delta: number): void {
    if (this.paused) return;
    const dt = Math.min(delta, 60) / 1000;

    if (this.finished) {
      this.finishTimer -= dt;
      if (this.finishTimer <= 0 && this.result) {
        const result = this.result;
        this.result = null;
        this.callbacks.onFinish(result);
      }
      return;
    }

    if (this.mismatchTimer > 0) {
      this.mismatchTimer -= dt;
      if (this.mismatchTimer <= 0) {
        this.hidePendingCards();
      }
    }

    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.updateHud();
    if (this.timeLeft <= 0) {
      this.finish(false);
      return;
    }

    this.progressTimer += delta;
    if (this.progressTimer >= 150) {
      this.progressTimer = 0;
      this.reportProgress();
    }
  }

  private setPaused(value: boolean): void {
    if (this.finished || value === this.paused) return;
    this.paused = value;
    if (value) this.tweens.pauseAll();
    else this.tweens.resumeAll();
  }

  private get liveScore(): number {
    return Math.max(0, this.matches * 100 - this.mistakes * 20);
  }

  private reportProgress(): void {
    this.callbacks.onProgress({
      score: this.liveScore,
      detail: `${this.matches}/${PAIRS} parejas · ${this.mistakes} ${this.mistakes === 1 ? 'fallo' : 'fallos'} · ${Math.ceil(this.timeLeft)} s`,
    });
  }

  private buildBackdrop(): void {
    const bg = this.add.graphics().setDepth(-20);
    bg.fillLinearGradient(0, 0, 0, H, [0x050716, 0x11113a, 0x291754, 0x3b1d5f]);
    bg.fillRect(0, 0, W, H);
    bg.fillStyle(0x22d3ee, 0.08);
    bg.fillCircle(120, 90, 180);
    bg.fillStyle(0xf472b6, 0.08);
    bg.fillCircle(850, 470, 220);

    const stars = this.add.graphics().setDepth(-19);
    let seed = 907;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 150; i++) {
      stars.fillStyle(i % 11 === 0 ? 0xfde68a : 0xffffff, 0.2 + random() * 0.65);
      stars.fillCircle(random() * W, random() * H, 0.6 + random() * 1.7);
    }
  }

  private buildHud(): void {
    this.hudText = this.add
      .text(W / 2, 24, '', {
        fontFamily: '"Nunito Variable", "Nunito", sans-serif',
        fontSize: '22px',
        fontStyle: '900',
        color: '#f3f5ff',
        stroke: '#070b24',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(10);
    this.hudGraphics = this.add.graphics().setDepth(10);
  }

  private updateHud(): void {
    this.hudText.setText(`Parejas ${this.matches}/${PAIRS}   ·   ${Math.ceil(this.timeLeft)} s`);
    const ratio = Math.max(0, this.timeLeft / START_SECONDS);
    const barWidth = 300;
    const x = W / 2 - barWidth / 2;
    this.hudGraphics.clear();
    this.hudGraphics.fillStyle(0xffffff, 0.12);
    this.hudGraphics.fillRoundedRect(x, 43, barWidth, 8, 4);
    this.hudGraphics.fillStyle(ratio > 0.25 ? 0x22d3ee : 0xfb7185, 1);
    this.hudGraphics.fillRoundedRect(x, 43, Math.max(4, barWidth * ratio), 8, 4);
  }

  private buildCards(): void {
    const pairs: number[] = [];
    for (let i = 0; i < PAIRS; i++) {
      pairs.push(i, i);
    }
    for (let i = pairs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
    }

    pairs.forEach((pair, index) => {
      const col = index % COLS;
      const row = Math.floor(index / COLS);
      const x = GRID_X + col * (CARD_W + GAP) + CARD_W / 2;
      const y = GRID_Y + row * (CARD_H + GAP) + CARD_H / 2;
      const sprite = this.add.image(x, y, 'card-back').setDepth(2).setInteractive({ useHandCursor: true });
      const entity: CardEntity = {
        pair,
        sprite,
        faceKey: `face-${pair}`,
        revealed: false,
        matched: false,
      };
      this.cards.push(entity);

      sprite.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.pickCard(entity));
      sprite.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => {
        if (!this.locked && !entity.revealed && !entity.matched && !this.paused && !this.finished) {
          sprite.setScale(1.045);
        }
      });
      sprite.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
        if (!entity.matched) sprite.setScale(1);
      });
    });
  }

  private pickCard(entity: CardEntity): void {
    if (this.paused || this.finished || this.locked || entity.revealed || entity.matched) return;
    this.locked = true;
    entity.revealed = true;
    this.callbacks.onFlip();
    const sprite = entity.sprite;
    sprite.setScale(1);
    this.tweens.add({
      targets: sprite,
      scaleX: 0,
      duration: 80,
      ease: 'Quad.easeIn',
      onComplete: () => {
        sprite.setTexture(entity.faceKey);
        this.tweens.add({
          targets: sprite,
          scaleX: 1,
          duration: 120,
          ease: 'Back.easeOut',
        });
        this.afterReveal(entity);
      },
    });
  }

  private afterReveal(entity: CardEntity): void {
    if (!this.firstPick) {
      this.firstPick = entity;
      this.locked = false;
      return;
    }
    const first = this.firstPick;
    if (first.pair === entity.pair) {
      first.matched = true;
      entity.matched = true;
      this.firstPick = null;
      this.matches++;
      this.callbacks.onMatch();
      this.reportProgress();
      this.sparkEmitter.explode(12, entity.sprite.x, entity.sprite.y);
      if (!this.callbacks.reducedMotion) {
        this.tweens.add({
          targets: [first.sprite, entity.sprite],
          scale: 1.08,
          duration: 120,
          yoyo: true,
          ease: 'Quad.easeOut',
        });
      }
      this.locked = false;
      if (this.matches >= PAIRS) {
        this.finish(true);
      }
      return;
    }

    this.mistakes++;
    this.callbacks.onMiss();
    this.reportProgress();
    this.pendingHide = [first, entity];
    this.mismatchTimer = 0.72;
    this.locked = true;
  }

  private hidePendingCards(): void {
    for (const entity of this.pendingHide) {
      entity.revealed = false;
      entity.sprite.setTexture('card-back');
      entity.sprite.setScale(1);
    }
    this.pendingHide = [];
    this.firstPick = null;
    this.locked = false;
  }

  private finish(won: boolean): void {
    if (this.finished) return;
    this.finished = true;
    this.locked = true;
    const timeLeftWhole = Math.max(0, Math.ceil(this.timeLeft));
    const score = Math.max(
      0,
      this.matches * 100 - this.mistakes * 20 + (won ? Math.round(this.timeLeft * 10) : 0),
    );
    this.result = {
      score,
      metricLabel: 'puntos',
      title: won ? '¡Memoria completada!' : '¡Se acabó el tiempo!',
      details: {
        Parejas: `${this.matches}/${PAIRS}`,
        Fallos: this.mistakes,
        Tiempo: `${timeLeftWhole} s`,
      },
    };
    this.finishTimer = 0.45;
    this.callbacks.onProgress({
      score,
      detail: `${this.matches}/${PAIRS} parejas · ${this.mistakes} fallos · ${timeLeftWhole} s`,
    });
    if (won) this.callbacks.onWin();
    else this.callbacks.onLose();
  }

  private createTextures(): void {
    if (this.textures.exists('card-back')) return;
    const g = this.add.graphics();

    g.clear();
    g.fillStyle(0xffffff, 1);
    g.fillCircle(6, 6, 5.5);
    g.generateTexture('spark', 12, 12);

    g.clear();
    g.fillStyle(0x1d1a4f, 1);
    g.fillRoundedRect(0, 0, CARD_W, CARD_H, 14);
    g.lineStyle(4, 0x8b5cf6, 1);
    g.strokeRoundedRect(2, 2, CARD_W - 4, CARD_H - 4, 12);
    g.lineStyle(2, 0x22d3ee, 0.55);
    g.strokeRoundedRect(10, 10, CARD_W - 20, CARD_H - 20, 9);
    const starPoints: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const radius = i % 2 === 0 ? 20 : 9;
      starPoints.push(new Phaser.Math.Vector2(46 + Math.cos(angle) * radius, 61 + Math.sin(angle) * radius));
    }
    g.fillStyle(0x67e8f9, 0.92);
    g.fillPoints(starPoints, true);
    g.fillStyle(0xffffff, 0.65);
    g.fillCircle(20, 22, 2);
    g.fillCircle(72, 30, 1.6);
    g.fillCircle(24, 98, 1.6);
    g.fillCircle(70, 100, 2);
    g.generateTexture('card-back', CARD_W, CARD_H);

    for (let pair = 0; pair < PAIRS; pair++) {
      g.clear();
      g.fillStyle(0xf8fafc, 1);
      g.fillRoundedRect(0, 0, CARD_W, CARD_H, 14);
      g.lineStyle(3, 0xcbd5e1, 1);
      g.strokeRoundedRect(1.5, 1.5, CARD_W - 3, CARD_H - 3, 13);
      g.fillStyle(0xe2e8f0, 0.6);
      g.fillRoundedRect(9, 9, CARD_W - 18, 5, 2.5);
      this.drawIcon(g, pair);
      g.generateTexture(`face-${pair}`, CARD_W, CARD_H);
    }
    g.destroy();
  }

  private drawIcon(g: Phaser.GameObjects.Graphics, pair: number): void {
    const cx = 46;
    const cy = 64;
    if (pair === 0) {
      g.fillStyle(0x38bdf8, 1);
      g.fillCircle(cx, cy, 24);
      g.fillStyle(0x7dd3fc, 0.7);
      g.fillCircle(cx - 7, cy - 8, 8);
      g.lineStyle(4, 0xf472b6, 1);
      g.strokeEllipse(cx, cy, 68, 22);
      return;
    }
    if (pair === 1) {
      g.fillStyle(0xfb7185, 1);
      g.fillTriangle(cx, 29, cx - 13, 52, cx + 13, 52);
      g.fillRoundedRect(cx - 10, 50, 20, 38, 8);
      g.fillTriangle(cx - 10, 66, cx - 23, 90, cx - 9, 80);
      g.fillTriangle(cx + 10, 66, cx + 23, 90, cx + 9, 80);
      g.fillStyle(0xfde68a, 1);
      g.fillTriangle(cx - 6, 88, cx, 103, cx + 6, 88);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(cx, 60, 5.5);
      return;
    }
    if (pair === 2) {
      const points: Phaser.Math.Vector2[] = [];
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const radius = i % 2 === 0 ? 27 : 12;
        points.push(new Phaser.Math.Vector2(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius));
      }
      g.fillStyle(0xf59e0b, 1);
      g.fillPoints(points, true);
      g.fillStyle(0xfef3c7, 0.85);
      g.fillCircle(cx - 6, cy - 6, 4);
      return;
    }
    if (pair === 3) {
      g.fillStyle(0x8b5cf6, 1);
      g.fillCircle(cx, cy, 25);
      g.fillStyle(0xf8fafc, 1);
      g.fillCircle(cx + 10, cy - 8, 21);
      g.fillStyle(0xfde68a, 1);
      g.fillCircle(cx - 12, cy - 16, 3);
      return;
    }
    if (pair === 4) {
      g.fillStyle(0x34d399, 0.7);
      g.fillTriangle(cx - 6, cy - 2, cx - 30, cy + 34, cx + 2, cy + 14);
      g.fillTriangle(cx - 2, cy - 10, cx - 16, cy + 30, cx + 12, cy + 6);
      g.fillStyle(0x6ee7b7, 1);
      g.fillCircle(cx + 9, cy - 11, 15);
      return;
    }
    if (pair === 5) {
      g.fillStyle(0x22d3ee, 1);
      g.fillRoundedRect(cx - 10, cy - 12, 20, 24, 5);
      g.fillStyle(0x0ea5e9, 1);
      g.fillRect(cx - 34, cy - 10, 18, 20);
      g.fillRect(cx + 16, cy - 10, 18, 20);
      g.lineStyle(3, 0x67e8f9, 1);
      g.lineBetween(cx - 16, cy, cx - 10, cy);
      g.lineBetween(cx + 10, cy, cx + 16, cy);
      g.lineBetween(cx, cy - 12, cx, cy - 28);
      g.fillStyle(0xfde68a, 1);
      g.fillCircle(cx, cy - 30, 4);
      return;
    }
    if (pair === 6) {
      g.fillStyle(0x84cc16, 1);
      g.fillEllipse(cx, cy - 3, 46, 38);
      g.lineStyle(3, 0x65a30d, 1);
      g.lineBetween(cx - 12, cy - 20, cx - 18, cy - 32);
      g.lineBetween(cx + 12, cy - 20, cx + 18, cy - 32);
      g.fillStyle(0x84cc16, 1);
      g.fillCircle(cx - 18, cy - 33, 4);
      g.fillCircle(cx + 18, cy - 33, 4);
      g.fillStyle(0x0f172a, 1);
      g.fillEllipse(cx - 10, cy - 5, 8, 12);
      g.fillEllipse(cx + 10, cy - 5, 8, 12);
      g.lineStyle(2.5, 0x365314, 1);
      g.lineBetween(cx - 7, cy + 11, cx + 7, cy + 11);
      return;
    }
    g.fillStyle(0xf472b6, 1);
    g.beginPath();
    g.moveTo(cx, cy - 34);
    g.lineTo(cx + 22, cy - 10);
    g.lineTo(cx, cy + 34);
    g.lineTo(cx - 22, cy - 10);
    g.closePath();
    g.fillPath();
    g.fillStyle(0xfbcfe8, 0.8);
    g.fillTriangle(cx, cy - 34, cx + 8, cy - 10, cx - 8, cy - 10);
    g.fillTriangle(cx, cy + 34, cx + 8, cy - 10, cx - 8, cy - 10);
  }
}
