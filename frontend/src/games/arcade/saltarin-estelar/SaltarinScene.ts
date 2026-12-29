import Phaser from 'phaser';
import type { InstantGameProgress, InstantGameResult } from '../../instant';

export const SALTARIN_KEYS = {
  left: 'saltarin-left',
  right: 'saltarin-right',
  jumpPressed: 'saltarin-jump-pressed',
  jumpHeld: 'saltarin-jump-held',
} as const;

export interface SaltarinCallbacks {
  onProgress: (progress: InstantGameProgress) => void;
  onFinish: (result: InstantGameResult) => void;
  reducedMotion: boolean;
  onJump: () => void;
  onStar: () => void;
  onWin: () => void;
  onLose: () => void;
}

const W = 960;
const H = 600;
const FLOOR_Y = 572;
const PLAYER_START_X = 480;
const PLAYER_START_Y = 536;
const MOVE_SPEED = 270;
const JUMP_VELOCITY = -650;
const SHORT_JUMP_CUT = -240;
const START_SECONDS = 60;
const COYOTE_TIME = 0.1;
const JUMP_BUFFER = 0.13;

export class SaltarinScene extends Phaser.Scene {
  private callbacks: SaltarinCallbacks;
  private player!: Phaser.Physics.Arcade.Sprite;
  private platforms!: Phaser.Physics.Arcade.StaticGroup;
  private starsGroup!: Phaser.Physics.Arcade.StaticGroup;
  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private starFar!: Phaser.GameObjects.TileSprite;
  private starNear!: Phaser.GameObjects.TileSprite;

  private paused = false;
  private finished = false;
  private elapsed = 0;
  private starCount = 0;
  private bestY = PLAYER_START_Y;
  private heightMeters = 0;
  private progressTimer = 0;
  private coyoteTimer = 0;
  private jumpBuffer = 0;
  private jumpRiseGuard = 0;
  private wasOnFloor = true;

  private lastPlatformX = PLAYER_START_X;
  private nextPlatformY = 0;

  constructor(callbacks: SaltarinCallbacks) {
    super('SaltarinEstelar');
    this.callbacks = callbacks;
  }

  create(): void {
    this.paused = false;
    this.finished = false;
    this.elapsed = 0;
    this.starCount = 0;
    this.bestY = PLAYER_START_Y;
    this.heightMeters = 0;
    this.progressTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBuffer = 0;
    this.jumpRiseGuard = 0;
    this.wasOnFloor = true;
    this.lastPlatformX = PLAYER_START_X;

    this.createTextures();
    this.buildBackdrop();
    this.buildWorld();
    this.buildPlayer();
    this.buildParticles();

    const onPause = (value: boolean) => this.setPaused(value);
    this.game.events.on('app-pause', onPause);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off('app-pause', onPause);
    });

    this.callbacks.onProgress({ score: 0, detail: `0 m · 0 estrellas · ${START_SECONDS} s` });
    if (this.game.registry.get('app-paused') === true) {
      this.setPaused(true);
    }
  }

  update(_time: number, delta: number): void {
    if (this.finished || this.paused) return;
    const dt = Math.min(delta, 50) / 1000;
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const registry = this.game.registry;
    const onFloor = body.blocked.down || body.touching.down;
    this.jumpRiseGuard = Math.max(0, this.jumpRiseGuard - dt);

    const left = registry.get(SALTARIN_KEYS.left) === true;
    const right = registry.get(SALTARIN_KEYS.right) === true;
    const move = (right ? 1 : 0) - (left ? 1 : 0);
    body.setVelocityX(move * MOVE_SPEED);
    if (move !== 0) this.player.setFlipX(move < 0);

    if (registry.get(SALTARIN_KEYS.jumpPressed) === true) {
      registry.set(SALTARIN_KEYS.jumpPressed, false);
      this.jumpBuffer = JUMP_BUFFER;
    }
    if (onFloor) {
      this.coyoteTimer = COYOTE_TIME;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    if (this.jumpBuffer > 0 && this.coyoteTimer > 0) {
      body.setVelocityY(JUMP_VELOCITY);
      this.jumpBuffer = 0;
      this.coyoteTimer = 0;
      // Evita que un salto "en buffer" (pulsado y soltado antes de aterrizar)
      // se recorte en el mismo instante en que nace y quede en un salto enano.
      this.jumpRiseGuard = 0.09;
      this.squash(0.86, 1.15);
      this.sparkEmitter.explode(6, this.player.x, this.player.y + 20);
      this.callbacks.onJump();
    }

    const jumpHeld = registry.get(SALTARIN_KEYS.jumpHeld) === true;
    if (this.jumpRiseGuard <= 0 && !jumpHeld && body.velocity.y < SHORT_JUMP_CUT) {
      body.setVelocityY(SHORT_JUMP_CUT);
    }

    if (onFloor && !this.wasOnFloor) {
      this.squash(1.12, 0.88);
      this.sparkEmitter.explode(4, this.player.x, this.player.y + 22);
    }
    this.wasOnFloor = onFloor;

    if (this.player.x < 26) {
      this.player.x = 26;
      if (body.velocity.x < 0) body.setVelocityX(0);
    } else if (this.player.x > W - 26) {
      this.player.x = W - 26;
      if (body.velocity.x > 0) body.setVelocityX(0);
    }

    this.player.setRotation(
      Phaser.Math.Linear(
        this.player.rotation,
        body.velocity.y < -40 ? -0.08 : body.velocity.y > 250 ? 0.06 : 0,
        0.12,
      ),
    );

    this.elapsed += dt;
    this.bestY = Math.min(this.bestY, this.player.y);
    this.heightMeters = Math.max(0, Math.floor((PLAYER_START_Y - this.bestY) / 10));

    const timeLeft = Math.max(0, START_SECONDS - this.elapsed);
    if (timeLeft <= 0) {
      this.finish();
      return;
    }

    const camera = this.cameras.main;
    const targetScroll = Math.min(0, this.player.y - H * 0.58);
    const scroll = Phaser.Math.Linear(camera.scrollY, targetScroll, 1 - Math.exp(-dt * 7.5));
    camera.setScroll(0, scroll);
    this.starFar.tilePositionY = -camera.scrollY * 0.07;
    this.starNear.tilePositionY = -camera.scrollY * 0.18;

    this.generatePlatformsUntil(camera.scrollY - 900);

    this.progressTimer += delta;
    if (this.progressTimer >= 100) {
      this.progressTimer = 0;
      this.reportProgress();
    }
  }

  private get scoreValue(): number {
    return this.heightMeters * 3 + this.starCount * 100;
  }

  private get progressDetail(): string {
    const seconds = Math.max(0, Math.ceil(START_SECONDS - this.elapsed));
    return `${this.heightMeters} m · ${this.starCount} ${this.starCount === 1 ? 'estrella' : 'estrellas'} · ${seconds} s`;
  }

  private reportProgress(): void {
    this.callbacks.onProgress({ score: this.scoreValue, detail: this.progressDetail });
  }

  private setPaused(value: boolean): void {
    if (this.finished || value === this.paused) return;
    this.paused = value;
    if (value) {
      this.physics.pause();
      this.tweens.pauseAll();
    } else {
      this.physics.resume();
      this.tweens.resumeAll();
    }
  }

  private squash(scaleX: number, scaleY: number): void {
    if (this.callbacks.reducedMotion) return;
    this.tweens.killTweensOf(this.player);
    this.player.setScale(scaleX, scaleY);
    this.tweens.add({
      targets: this.player,
      scaleX: 1,
      scaleY: 1,
      duration: 140,
      ease: 'Back.easeOut',
    });
  }

  private buildBackdrop(): void {
    const sky = this.add.graphics().setScrollFactor(0).setDepth(-40);
    sky.fillLinearGradient(0, 0, 0, H, [0x040716, 0x0a1238, 0x26165f, 0x4a1b68]);
    sky.fillRect(0, 0, W, H);
    sky.fillStyle(0x22d3ee, 0.08);
    sky.fillCircle(140, 450, 200);
    sky.fillStyle(0xf472b6, 0.09);
    sky.fillCircle(800, 180, 190);

    this.starFar = this.add
      .tileSprite(0, 0, W, H, 'saltarin-stars-far')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-39);
    this.starNear = this.add
      .tileSprite(0, 0, W, H, 'saltarin-stars-near')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-38);

    const planet = this.add.graphics().setScrollFactor(0).setDepth(-36);
    planet.fillStyle(0x6d28d9, 0.72);
    planet.fillCircle(792, 162, 46);
    planet.fillStyle(0xa78bfa, 0.35);
    planet.fillCircle(778, 148, 18);
    planet.lineStyle(5, 0xf9a8d4, 0.55);
    planet.strokeEllipse(792, 164, 152, 40);
    planet.fillStyle(0x22d3ee, 0.55);
    planet.fillCircle(884, 92, 9);
    planet.fillStyle(0xfde68a, 0.45);
    planet.fillCircle(98, 156, 6);
  }

  private buildWorld(): void {
    this.platforms = this.physics.add.staticGroup();
    this.starsGroup = this.physics.add.staticGroup();

    this.addPlatform(W / 2, FLOOR_Y, W);
    const firstY = FLOOR_Y - 112;
    this.addPlatform(PLAYER_START_X, firstY, 300);
    this.addStar(PLAYER_START_X, firstY - 62);
    this.lastPlatformX = PLAYER_START_X;
    this.nextPlatformY = firstY - 110;
    this.generatePlatformsUntil(-900);
  }

  private buildPlayer(): void {
    this.player = this.physics.add.sprite(PLAYER_START_X, PLAYER_START_Y, 'saltarin');
    this.player.setDepth(12);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(34, 44, true);
    body.setMaxVelocity(MOVE_SPEED * 1.05, 980);
    this.physics.add.collider(this.player, this.platforms);
    this.physics.add.overlap(this.player, this.starsGroup, (_player, star) => {
      this.collectStar(star as Phaser.Physics.Arcade.Sprite);
    });
  }

  private buildParticles(): void {
    this.sparkEmitter = this.add.particles(0, 0, 'saltarin-spark', {
      emitting: false,
      speed: { min: 70, max: 240 },
      angle: { min: 0, max: 360 },
      lifespan: { min: 260, max: 560 },
      scale: { start: 0.8, end: 0 },
      alpha: { start: 0.95, end: 0 },
      gravityY: 140,
      tint: [0x67e8f9, 0xfde68a, 0xf9a8d4, 0xffffff],
    });
    this.sparkEmitter.setDepth(16);
  }

  private addPlatform(x: number, y: number, width: number): void {
    const platform = this.platforms.create(x, y, 'saltarin-platform') as Phaser.Physics.Arcade.Sprite;
    platform.setDepth(5);
    platform.setDisplaySize(width, 28);
    platform.refreshBody();
    const body = platform.body as Phaser.Physics.Arcade.StaticBody;
    body.checkCollision.down = false;
    body.checkCollision.left = false;
    body.checkCollision.right = false;
  }

  private addStar(x: number, y: number): void {
    const star = this.starsGroup.create(x, y, 'saltarin-star') as Phaser.Physics.Arcade.Sprite;
    star.setDepth(8);
    this.tweens.add({
      targets: star,
      scaleX: 1.12,
      scaleY: 1.12,
      duration: 560,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.tweens.add({
      targets: star,
      angle: 360,
      duration: 7000,
      repeat: -1,
    });
  }

  private generatePlatformsUntil(minY: number): void {
    while (this.nextPlatformY >= minY) {
      const width = Phaser.Math.Between(140, 230);
      const half = width / 2;
      const minX = half + 36;
      const maxX = W - half - 36;
      const targetX = Phaser.Math.Clamp(
        this.lastPlatformX + Phaser.Math.Between(-168, 168),
        minX,
        maxX,
      );
      this.addPlatform(targetX, this.nextPlatformY, width);
      if (Math.random() < 0.82) {
        this.addStar(
          targetX + Phaser.Math.Between(-Math.floor(width * 0.22), Math.floor(width * 0.22)),
          this.nextPlatformY - 62,
        );
      }
      this.lastPlatformX = targetX;
      this.nextPlatformY -= Phaser.Math.Between(104, 118);
    }
  }

  private collectStar(star: Phaser.Physics.Arcade.Sprite): void {
    if (this.finished || !star.active) return;
    const starX = star.x;
    const starY = star.y;
    this.tweens.killTweensOf(star);
    star.disableBody(true, true);
    this.starCount += 1;
    this.sparkEmitter.explode(14, starX, starY);
    this.callbacks.onStar();

    const label = this.add
      .text(starX, starY - 10, '+100', {
        fontFamily: '"Nunito Variable", "Nunito", sans-serif',
        fontSize: '22px',
        fontStyle: '900',
        color: '#fde68a',
        stroke: '#201233',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(20);
    this.tweens.add({
      targets: label,
      y: label.y - 42,
      alpha: 0,
      duration: 620,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
    this.reportProgress();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(0, 0);
    this.physics.pause();
    const result: InstantGameResult = {
      score: this.scoreValue,
      metricLabel: 'puntos',
      title: this.heightMeters > 0 ? '¡Gran escalada!' : '¡Se acabó el tiempo!',
      details: {
        Altura: `${this.heightMeters} m`,
        Estrellas: this.starCount,
      },
    };
    this.callbacks.onProgress({ score: this.scoreValue, detail: this.progressDetail });
    if (this.heightMeters > 0 || this.starCount > 0) {
      this.callbacks.onWin();
    } else {
      this.callbacks.onLose();
    }
    this.time.delayedCall(450, () => {
      this.callbacks.onFinish(result);
    });
  }

  private createTextures(): void {
    if (this.textures.exists('saltarin')) return;
    const g = this.add.graphics();

    g.clear();
    g.fillStyle(0xffffff, 1);
    g.fillCircle(6, 6, 5.5);
    g.generateTexture('saltarin-spark', 12, 12);

    // Plataforma flotante.
    g.clear();
    g.fillStyle(0x24154d, 0.96);
    g.fillRoundedRect(0, 6, 160, 21, 10);
    g.fillStyle(0x22d3ee, 0.96);
    g.fillRoundedRect(0, 2, 160, 14, 7);
    g.fillStyle(0xa5f3fc, 0.9);
    g.fillRoundedRect(10, 3, 140, 4, 2);
    g.fillStyle(0xf472b6, 0.55);
    g.fillCircle(26, 18, 2.4);
    g.fillCircle(68, 20, 1.8);
    g.fillCircle(108, 17, 2.3);
    g.fillCircle(138, 20, 1.7);
    g.generateTexture('saltarin-platform', 160, 28);

    // Personaje: estrella saltarina.
    g.clear();
    g.fillStyle(0xfde047, 0.14);
    g.fillCircle(32, 34, 30);
    g.fillStyle(0xfde047, 1);
    g.fillPoints(this.starPoints(32, 35, 23, 12, 5), true);
    g.fillStyle(0xfef08a, 0.85);
    g.fillPoints(this.starPoints(32, 35, 16, 8.5, 5), true);
    g.fillStyle(0x1e1b4b, 1);
    g.fillCircle(25, 33, 3.1);
    g.fillCircle(39, 33, 3.1);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(24, 32, 1.1);
    g.fillCircle(38, 32, 1.1);
    g.fillStyle(0xfb7185, 0.65);
    g.fillCircle(18, 40, 3);
    g.fillCircle(46, 40, 3);
    g.lineStyle(2.2, 0x5b2a0a, 0.9);
    g.beginPath();
    g.moveTo(28, 41);
    g.lineTo(32, 44);
    g.lineTo(36, 41);
    g.strokePath();
    g.generateTexture('saltarin', 64, 64);

    // Estrella coleccionable.
    g.clear();
    g.fillStyle(0xfde047, 0.22);
    g.fillCircle(20, 20, 19);
    g.fillStyle(0xfde68a, 1);
    g.fillPoints(this.starPoints(20, 21, 13.5, 6.4, 5), true);
    g.fillStyle(0xffffff, 0.85);
    g.fillPoints(this.starPoints(19, 20, 6, 3, 5), true);
    g.generateTexture('saltarin-star', 40, 40);

    // Campos de estrellas tileables.
    let seed = 4242;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    g.clear();
    for (let i = 0; i < 58; i++) {
      const x = random() * 256;
      const y = random() * 256;
      const radius = 0.6 + random() * 1.2;
      g.fillStyle(i % 11 === 0 ? 0xfde68a : 0xffffff, 0.18 + random() * 0.55);
      g.fillCircle(x, y, radius);
    }
    g.generateTexture('saltarin-stars-far', 256, 256);

    g.clear();
    for (let i = 0; i < 34; i++) {
      const x = random() * 256;
      const y = random() * 256;
      const radius = 1 + random() * 1.8;
      const color = i % 9 === 0 ? 0x67e8f9 : i % 13 === 0 ? 0xf9a8d4 : 0xffffff;
      g.fillStyle(color, 0.25 + random() * 0.6);
      g.fillCircle(x, y, radius);
    }
    g.generateTexture('saltarin-stars-near', 256, 256);

    g.destroy();
  }

  private starPoints(
    cx: number,
    cy: number,
    outer: number,
    inner: number,
    points: number,
  ): Phaser.Math.Vector2[] {
    const result: Phaser.Math.Vector2[] = [];
    const total = points * 2;
    for (let i = 0; i < total; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / points;
      const radius = i % 2 === 0 ? outer : inner;
      result.push(new Phaser.Math.Vector2(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius));
    }
    return result;
  }
}
