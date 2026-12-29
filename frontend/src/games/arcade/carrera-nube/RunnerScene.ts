import Phaser from 'phaser';
import type { InstantGameProgress, InstantGameResult } from '../../instant';

export interface RunnerCallbacks {
  onProgress: (progress: InstantGameProgress) => void;
  onFinish: (result: InstantGameResult) => void;
  reducedMotion: boolean;
  onJump: () => void;
  onStar: () => void;
  onHit: () => void;
}

const W = 960;
const H = 540;
const GROUND_Y = 448;
const PLAYER_X = 182;
const START_SPEED = 320;
const MAX_SPEED = 610;
const JUMP_VELOCITY = -690;
const AIR_JUMP_VELOCITY = -620;
const GLIDE_FALL_SPEED = 128;

type ObstacleKind = 'spike' | 'pillar';

export class RunnerScene extends Phaser.Scene {
  private callbacks: RunnerCallbacks;
  private player!: Phaser.Physics.Arcade.Sprite;
  private ground!: Phaser.GameObjects.Rectangle;
  private obstacles!: Phaser.Physics.Arcade.Group;
  private starsGroup!: Phaser.Physics.Arcade.Group;
  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private farHills!: Phaser.GameObjects.TileSprite;
  private nearHills!: Phaser.GameObjects.TileSprite;
  private cloudLayer!: Phaser.GameObjects.TileSprite;
  private groundStrip!: Phaser.GameObjects.TileSprite;
  private keyDown = false;
  private keyShift = false;
  private jumpQueued = false;

  private speed = START_SPEED;
  private distance = 0;
  private elapsed = 0;
  private starCount = 0;
  private jumps = 0;
  private wasOnFloor = false;
  private nextObstacleDistance = 360;
  private nextStarDistance = 520;
  private progressTimer = 0;
  private glideTrailTimer = 0;
  private paused = false;
  private finished = false;

  constructor(callbacks: RunnerCallbacks) {
    super('CarreraNube');
    this.callbacks = callbacks;
  }

  create(): void {
    this.speed = START_SPEED;
    this.distance = 0;
    this.elapsed = 0;
    this.starCount = 0;
    this.jumps = 0;
    this.wasOnFloor = false;
    this.nextObstacleDistance = 360;
    this.nextStarDistance = 520;
    this.progressTimer = 0;
    this.glideTrailTimer = 0;
    this.keyDown = false;
    this.keyShift = false;
    this.jumpQueued = false;
    this.paused = false;
    this.finished = false;

    this.createTextures();
    this.buildBackdrop();
    this.buildWorld();
    this.buildPlayer();
    this.buildCollectibles();
    this.buildInput();
    this.buildParticles();

    const onPause = (value: boolean) => this.setPaused(value);
    this.game.events.on('app-pause', onPause);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off('app-pause', onPause);
    });

    this.callbacks.onProgress({ score: 0, detail: '0 estrellas · 0 m' });
    if (this.game.registry.get('app-paused') === true) {
      this.setPaused(true);
    }
  }

  update(_time: number, delta: number): void {
    if (this.finished || this.paused) return;
    const dt = Math.min(delta, 50) / 1000;
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const onFloor = body.blocked.down;
    const glideHeld = this.game.registry.get('glide-held') === true;

    if (this.game.registry.get('jump-requested') === true) {
      this.game.registry.set('jump-requested', false);
      this.tryJump();
    }
    if (this.jumpQueued) {
      this.jumpQueued = false;
      this.tryJump();
    }

    if (onFloor && !this.wasOnFloor) {
      this.jumps = 0;
      this.sparkEmitter.explode(4, this.player.x - 10, GROUND_Y - 2);
    }
    this.wasOnFloor = onFloor;

    if (!onFloor && (glideHeld || this.keyDown || this.keyShift) && body.velocity.y > GLIDE_FALL_SPEED) {
      body.setVelocityY(GLIDE_FALL_SPEED);
      this.player.setRotation(0.07);
      this.glideTrailTimer += delta;
      if (this.glideTrailTimer > 85) {
        this.glideTrailTimer = 0;
        this.sparkEmitter.emitParticleAt(this.player.x - 18, this.player.y + 8, 1);
      }
    } else {
      this.player.setRotation(Phaser.Math.Linear(this.player.rotation, body.velocity.y < -60 ? -0.06 : 0, 0.12));
    }

    this.elapsed += dt;
    this.speed = Math.min(MAX_SPEED, START_SPEED + this.elapsed * 9);
    const travelled = this.speed * dt;
    this.distance += travelled;

    this.farHills.tilePositionX += travelled * 0.055;
    this.nearHills.tilePositionX += travelled * 0.13;
    this.cloudLayer.tilePositionX += travelled * 0.025;
    this.groundStrip.tilePositionX += travelled * 0.85;

    for (const child of this.obstacles.getChildren()) {
      const obstacle = child as Phaser.Physics.Arcade.Sprite;
      if (obstacle.active) obstacle.setVelocityX(-this.speed);
    }
    for (const child of this.starsGroup.getChildren()) {
      const star = child as Phaser.Physics.Arcade.Sprite;
      if (star.active) star.setVelocityX(-this.speed);
    }

    for (const obstacle of [...this.obstacles.getChildren()]) {
      const sprite = obstacle as Phaser.Physics.Arcade.Sprite;
      if (sprite.x < -90) sprite.destroy();
    }
    for (const star of [...this.starsGroup.getChildren()]) {
      const sprite = star as Phaser.Physics.Arcade.Sprite;
      if (sprite.x < -60) sprite.destroy();
    }

    this.nextObstacleDistance -= travelled;
    if (this.nextObstacleDistance <= 0) {
      this.spawnObstacle();
      this.nextObstacleDistance = Phaser.Math.Between(350, 490) + this.speed * 0.36;
    }
    this.nextStarDistance -= travelled;
    if (this.nextStarDistance <= 0) {
      this.spawnStars();
      this.nextStarDistance = Phaser.Math.Between(520, 820);
    }

    this.progressTimer += delta;
    if (this.progressTimer >= 100) {
      this.progressTimer = 0;
      this.reportProgress();
    }
  }

  private get scoreValue(): number {
    return Math.floor(this.distance / 10) + this.starCount * 25;
  }

  private reportProgress(): void {
    this.callbacks.onProgress({
      score: this.scoreValue,
      detail: `${this.starCount} ${this.starCount === 1 ? 'estrella' : 'estrellas'} · ${Math.floor(this.distance / 32)} m`,
    });
  }

  private setPaused(value: boolean): void {
    if (this.finished || value === this.paused) return;
    this.paused = value;
    if (value) {
      this.keyDown = false;
      this.keyShift = false;
      this.jumpQueued = false;
      this.physics.pause();
      this.tweens.pauseAll();
    } else {
      this.physics.resume();
      this.tweens.resumeAll();
    }
  }

  private tryJump(): void {
    if (this.finished || this.paused) return;
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (body.blocked.down) {
      body.setVelocityY(JUMP_VELOCITY);
      this.jumps = 1;
      this.player.setScale(0.92, 1.12);
      this.tweens.add({ targets: this.player, scaleX: 1, scaleY: 1, duration: 150, ease: 'Back.easeOut' });
      this.sparkEmitter.explode(7, this.player.x, GROUND_Y - 6);
      this.callbacks.onJump();
    } else if (this.jumps < 2) {
      body.setVelocityY(AIR_JUMP_VELOCITY);
      this.jumps = 2;
      this.player.setScale(1.1, 0.9);
      this.tweens.add({ targets: this.player, scaleX: 1, scaleY: 1, duration: 140, ease: 'Back.easeOut' });
      this.sparkEmitter.explode(9, this.player.x, this.player.y + 22);
      this.callbacks.onJump();
    }
  }

  private buildInput(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', this.onKeyDown);
      window.removeEventListener('keyup', this.onKeyUp);
      window.removeEventListener('blur', this.onWindowBlur);
    });
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (this.finished || this.paused || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest('input, textarea, select, button, a, [contenteditable="true"], [role="dialog"]')
    ) {
      return;
    }
    if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW') {
      event.preventDefault();
      if (!event.repeat) this.jumpQueued = true;
    } else if (event.code === 'ArrowDown' || event.code === 'KeyS') {
      event.preventDefault();
      this.keyDown = true;
    } else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      this.keyShift = true;
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (event.code === 'ArrowDown' || event.code === 'KeyS') this.keyDown = false;
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') this.keyShift = false;
  };

  private onWindowBlur = (): void => {
    this.keyDown = false;
    this.keyShift = false;
    this.jumpQueued = false;
  };

  private buildBackdrop(): void {
    const sky = this.add.graphics().setDepth(-30);
    sky.fillLinearGradient(0, 0, 0, GROUND_Y, [
      0x070d24,
      0x122156,
      0x3a2a78,
      0x7b3d86,
      0xc25a8b,
    ]);
    sky.fillRect(0, 0, W, H);

    const horizon = this.add.graphics().setDepth(-29);
    horizon.fillStyle(0xf9a8d4, 0.12);
    horizon.fillCircle(720, 392, 190);
    horizon.fillStyle(0xfde68a, 0.12);
    horizon.fillCircle(720, 392, 120);

    const stars = this.add.graphics().setDepth(-28);
    let seed = 1337;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 85; i++) {
      const x = random() * W;
      const y = random() * 300;
      const radius = 0.7 + random() * 1.5;
      stars.fillStyle(i % 9 === 0 ? 0xfde68a : 0xffffff, 0.25 + random() * 0.65);
      stars.fillCircle(x, y, radius);
    }

    this.add.circle(788, 104, 46, 0xfef3c7, 0.96).setDepth(-27);
    this.add.circle(772, 92, 11, 0xfde68a, 0.45).setDepth(-26);
    this.add.circle(804, 118, 15, 0xfde68a, 0.35).setDepth(-26);

    this.cloudLayer = this.add
      .tileSprite(0, 0, W, 250, 'clouds')
      .setOrigin(0, 0)
      .setDepth(-24);

    this.farHills = this.add
      .tileSprite(0, GROUND_Y - 158, W, 160, 'farHills')
      .setOrigin(0, 0)
      .setDepth(-20);

    this.nearHills = this.add
      .tileSprite(0, GROUND_Y - 112, W, 120, 'nearHills')
      .setOrigin(0, 0)
      .setDepth(-18);

    this.groundStrip = this.add
      .tileSprite(0, GROUND_Y, W, H - GROUND_Y, 'ground')
      .setOrigin(0, 0)
      .setDepth(4);
  }

  private buildWorld(): void {
    this.ground = this.add.rectangle(W / 2, GROUND_Y + 36, W, 72, 0x000000, 0);
    this.physics.add.existing(this.ground, true);
    this.physics.world.setBounds(0, 0, W, H);
  }

  private buildPlayer(): void {
    this.player = this.physics.add.sprite(PLAYER_X, GROUND_Y - 54, 'runner');
    this.player.setDepth(12);
    this.player.setCollideWorldBounds(true);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(42, 56, true);
    body.setMaxVelocity(0, 980);
    this.physics.add.collider(this.player, this.ground);
  }

  private buildCollectibles(): void {
    this.obstacles = this.physics.add.group({ allowGravity: false, immovable: true });
    this.starsGroup = this.physics.add.group({ allowGravity: false });

    this.physics.add.overlap(this.player, this.obstacles, (_player, obstacle) => {
      this.handleHit(obstacle as Phaser.Physics.Arcade.Sprite);
    });
    this.physics.add.overlap(this.player, this.starsGroup, (_player, star) => {
      this.collectStar(star as Phaser.Physics.Arcade.Sprite);
    });
  }

  private buildParticles(): void {
    this.sparkEmitter = this.add.particles(0, 0, 'spark', {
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

  private spawnObstacle(): void {
    const kind: ObstacleKind = this.elapsed > 12 && Math.random() < 0.52 ? 'pillar' : 'spike';
    const texture = kind === 'pillar' ? 'pillar' : 'spike';
    const sprite = this.obstacles.create(W + 70, GROUND_Y, texture) as Phaser.Physics.Arcade.Sprite;
    sprite.setOrigin(0.5, 1);
    sprite.setDepth(9);
    sprite.setVelocityX(-this.speed);
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.setSize(kind === 'pillar' ? 34 : 44, kind === 'pillar' ? 88 : 42, true);
    if (kind === 'pillar') {
      // Una estrella incrustada en un pilar sería imposible de recoger sin chocar.
      for (const child of [...this.starsGroup.getChildren()]) {
        const star = child as Phaser.Physics.Arcade.Sprite;
        if (star.active && Math.abs(star.x - (W + 70)) < 58 && star.y > GROUND_Y - 88 - 22) {
          star.destroy();
        }
      }
    }
  }

  private spawnStars(): void {
    const pattern = Math.random();
    if (pattern < 0.45) {
      const y = Phaser.Math.Between(338, 382);
      this.createStar(W + 50, y);
      return;
    }
    const startX = W + 50;
    const points = [
      { dx: 0, y: 366 },
      { dx: 46, y: 326 },
      { dx: 92, y: 366 },
    ];
    if (pattern > 0.8) {
      points.push({ dx: 138, y: 280 });
    }
    for (const point of points) {
      this.createStar(startX + point.dx, point.y);
    }
  }

  private createStar(x: number, y: number): void {
    // No crear una estrella dentro de un pilar que ya viene en camino.
    for (const child of this.obstacles.getChildren()) {
      const obstacle = child as Phaser.Physics.Arcade.Sprite;
      if (
        obstacle.active &&
        obstacle.texture.key === 'pillar' &&
        Math.abs(obstacle.x - x) < 70 &&
        y + 25 > GROUND_Y - 88
      ) {
        return;
      }
    }
    const star = this.starsGroup.create(x, y, 'star') as Phaser.Physics.Arcade.Sprite;
    star.setDepth(11);
    star.setVelocityX(-this.speed);
    const body = star.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setSize(30, 30, true);
    this.tweens.add({
      targets: star,
      scaleX: 1.12,
      scaleY: 1.12,
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private collectStar(star: Phaser.Physics.Arcade.Sprite): void {
    if (this.finished || !star.active) return;
    const starX = star.x;
    const starY = star.y;
    this.tweens.killTweensOf(star);
    star.disableBody(true, true);
    this.starCount++;
    this.sparkEmitter.explode(14, starX, starY);
    this.callbacks.onStar();

    const label = this.add
      .text(starX, starY - 10, '+25', {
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

  private handleHit(obstacle: Phaser.Physics.Arcade.Sprite): void {
    if (this.finished) return;
    this.finished = true;
    obstacle.setTint(0xffffff);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(0, 0);
    this.player.setTint(0xff8599);
    this.physics.pause();
    this.callbacks.onHit();
    this.sparkEmitter.explode(32, this.player.x, this.player.y);
    if (!this.callbacks.reducedMotion) {
      this.cameras.main.shake(180, 0.008);
    }
    this.tweens.add({
      targets: this.player,
      angle: 22,
      y: this.player.y - 16,
      alpha: 0.72,
      duration: 230,
      ease: 'Quad.easeOut',
    });
    const result: InstantGameResult = {
      score: this.scoreValue,
      metricLabel: 'puntos',
      title: '¡Buen recorrido!',
      details: {
        Estrellas: this.starCount,
        Metros: Math.floor(this.distance / 32),
        Velocidad: Math.round(this.speed),
      },
    };
    this.time.delayedCall(340, () => this.callbacks.onFinish(result));
  }

  private createTextures(): void {
    if (this.textures.exists('runner')) return;
    const g = this.add.graphics();

    // Chispa para partículas y destellos.
    g.clear();
    g.fillStyle(0xffffff, 1);
    g.fillCircle(6, 6, 5.5);
    g.generateTexture('spark', 12, 12);

    // Nube lejana.
    g.clear();
    g.fillStyle(0xffffff, 0.08);
    g.fillCircle(92, 142, 34);
    g.fillCircle(126, 128, 42);
    g.fillCircle(166, 145, 32);
    g.fillRoundedRect(66, 140, 150, 32, 16);
    g.fillStyle(0xffffff, 0.05);
    g.fillCircle(344, 70, 24);
    g.fillCircle(372, 62, 30);
    g.fillRoundedRect(322, 70, 88, 24, 12);
    g.generateTexture('clouds', 512, 230);

    // Colinas lejanas.
    g.clear();
    g.fillStyle(0x1b2b64, 0.96);
    g.fillEllipse(0, 170, 360, 190);
    g.fillEllipse(168, 174, 310, 174);
    g.fillEllipse(338, 170, 328, 186);
    g.fillEllipse(512, 170, 360, 190);
    g.generateTexture('farHills', 512, 170);

    // Colinas cercanas.
    g.clear();
    g.fillStyle(0x1a2352, 1);
    g.fillEllipse(40, 128, 290, 130);
    g.fillEllipse(230, 132, 260, 118);
    g.fillEllipse(430, 126, 280, 124);
    g.fillEllipse(560, 130, 240, 120);
    g.generateTexture('nearHills', 512, 130);

    // Pista de nubes.
    g.clear();
    g.fillStyle(0x121b3d, 1);
    g.fillRect(0, 0, 128, 92);
    g.fillStyle(0x26376b, 1);
    g.fillRoundedRect(-12, 2, 82, 25, 12);
    g.fillRoundedRect(46, 2, 96, 25, 12);
    g.fillStyle(0x22d3ee, 0.9);
    g.fillRect(0, 0, 128, 4);
    g.fillStyle(0x3b4d8c, 0.8);
    g.fillCircle(22, 54, 3);
    g.fillCircle(86, 48, 2.2);
    g.fillCircle(64, 72, 2.5);
    g.fillStyle(0x0d1530, 0.8);
    g.fillCircle(108, 68, 4);
    g.fillCircle(38, 30, 3);
    g.generateTexture('ground', 128, 92);

    // Personaje: Nubito.
    g.clear();
    g.fillStyle(0x67e8f9, 0.16);
    g.fillCircle(32, 36, 31);
    g.fillStyle(0x67e8f9, 1);
    g.fillCircle(18, 35, 14);
    g.fillCircle(31, 27, 18);
    g.fillCircle(47, 35, 13);
    g.fillCircle(32, 41, 18);
    g.fillStyle(0xe0f2fe, 1);
    g.fillEllipse(32, 44, 30, 18);
    g.fillStyle(0xfbbf24, 1);
    g.fillRoundedRect(18, 57, 11, 8, 4);
    g.fillRoundedRect(36, 57, 11, 8, 4);
    g.fillStyle(0x0b1230, 1);
    g.fillCircle(25, 33, 3.4);
    g.fillCircle(39, 33, 3.4);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(24, 32, 1.2);
    g.fillCircle(38, 32, 1.2);
    g.fillStyle(0xfb7185, 0.65);
    g.fillCircle(19, 40, 3.2);
    g.fillCircle(45, 40, 3.2);
    g.lineStyle(2.3, 0x0b1230, 0.9);
    g.beginPath();
    g.moveTo(28, 41);
    g.lineTo(32, 44);
    g.lineTo(36, 41);
    g.strokePath();
    g.generateTexture('runner', 64, 68);

    // Cristales bajos.
    g.clear();
    g.fillStyle(0xfb7185, 1);
    g.fillTriangle(4, 50, 20, 13, 34, 50);
    g.fillTriangle(24, 50, 39, 4, 54, 50);
    g.fillStyle(0xfecdd3, 0.8);
    g.fillTriangle(20, 13, 25, 30, 14, 44);
    g.fillTriangle(39, 4, 43, 24, 34, 44);
    g.fillStyle(0x7f1d3a, 0.6);
    g.fillTriangle(4, 50, 34, 50, 28, 44);
    g.fillTriangle(24, 50, 54, 50, 46, 44);
    g.generateTexture('spike', 58, 52);

    // Cristal alto.
    g.clear();
    g.fillStyle(0xf472b6, 1);
    g.fillTriangle(8, 96, 23, 30, 36, 96);
    g.fillTriangle(20, 96, 39, 4, 58, 96);
    g.fillStyle(0xfbcfe8, 0.75);
    g.fillTriangle(39, 4, 44, 38, 32, 78);
    g.fillTriangle(23, 30, 27, 56, 16, 84);
    g.fillStyle(0x831843, 0.58);
    g.fillTriangle(8, 96, 36, 96, 29, 82);
    g.fillTriangle(20, 96, 58, 96, 48, 80);
    g.generateTexture('pillar', 60, 98);

    // Estrella coleccionable.
    g.clear();
    g.fillStyle(0xfde68a, 0.22);
    g.fillCircle(25, 25, 23);
    const points: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const radius = i % 2 === 0 ? 17 : 7.5;
      points.push(new Phaser.Math.Vector2(25 + Math.cos(angle) * radius, 25 + Math.sin(angle) * radius));
    }
    g.fillStyle(0xfbbf24, 1);
    g.fillPoints(points, true);
    g.fillStyle(0xfef3c7, 0.9);
    g.fillCircle(22, 20, 4.2);
    g.generateTexture('star', 50, 50);

    g.destroy();
  }
}
