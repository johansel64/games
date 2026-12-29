import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { InstantGameProgress, InstantGameResult } from '../../instant';

export interface DianaControls {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  firePressed: boolean;
}

export interface DianaCallbacks {
  onProgress: (progress: InstantGameProgress) => void;
  onFinish: (result: InstantGameResult) => void;
  onShot: () => void;
  onHit: () => void;
  onWin: () => void;
  onLose: () => void;
  reducedMotion: boolean;
}

export interface DianaGame {
  dispose(): void;
}

interface CreateOptions {
  host: HTMLElement;
  controls: DianaControls;
  pausedRef: { current: boolean };
  callbacks: DianaCallbacks;
  isCancelled: () => boolean;
}

interface TargetEntity {
  group: THREE.Group;
  body: RAPIER.RigidBody;
  colliderHandle: number;
  colorIndex: number;
  baseX: number;
  baseY: number;
  ampX: number;
  ampY: number;
  speedX: number;
  speedY: number;
  phaseX: number;
  phaseY: number;
  spin: number;
  pop: number;
}

interface ProjectileEntity {
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  colliderHandle: number;
  life: number;
}

interface Shard {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  spinX: number;
  spinY: number;
}

interface FieldBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

let rapierReady: Promise<void> | null = null;

function ensureRapier(): Promise<void> {
  rapierReady ??= RAPIER.init();
  return rapierReady;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const DURATION = 45;
const FOV = 54;
const TARGET_Z = -1;
const TARGET_RADIUS = 0.5;
const BALL_RADIUS = 0.15;
const SHOT_SPEED = 34;
const SHOT_COOLDOWN = 0.26;
const SHOT_LIFETIME = 2.2;
const TARGET_COUNT = 4;
const CAMERA_X = 0;
const CAMERA_Y = 2.4;
const CAMERA_Z = 8.4;
const LOOK_Y = 2.4;
const SPAWN_POINT = new THREE.Vector3(0, 1.12, 5.2);
const TARGET_COLORS = [0x22d3ee, 0xf472b6, 0xfde047, 0x34d399, 0xa78bfa];

class DianaCosmicaEngine implements DianaGame {
  private readonly host: HTMLElement;
  private readonly controls: DianaControls;
  private readonly pausedRef: { current: boolean };
  private readonly callbacks: DianaCallbacks;
  private readonly rng = mulberry32(0xd1a4a);

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private resizeObserver: ResizeObserver | null = null;
  private textures: THREE.Texture[] = [];

  private world: RAPIER.World;
  private eventQueue: RAPIER.EventQueue;

  private skyPoints!: THREE.Points;
  private planetGroup!: THREE.Group;
  private portalRing!: THREE.Mesh;

  private targetRingGeometry!: THREE.TorusGeometry;
  private targetInnerGeometry!: THREE.TorusGeometry;
  private targetCoreGeometry!: THREE.SphereGeometry;
  private targetRingMaterials: THREE.MeshStandardMaterial[] = [];
  private targetInnerMaterial!: THREE.MeshBasicMaterial;
  private targetCoreMaterial!: THREE.MeshBasicMaterial;
  private projectileGeometry!: THREE.SphereGeometry;
  private projectileMaterial!: THREE.MeshBasicMaterial;
  private shardGeometry!: THREE.OctahedronGeometry;
  private shardMaterials: THREE.MeshBasicMaterial[] = [];

  private reticle!: THREE.Group;
  private emitter!: THREE.Group;

  private targets: TargetEntity[] = [];
  private targetByCollider = new Map<number, TargetEntity>();
  private projectiles: ProjectileEntity[] = [];
  private projectileByCollider = new Map<number, ProjectileEntity>();
  private shards: Shard[] = [];
  private respawnTimers: number[] = [];

  private bounds: FieldBounds = { minX: -3.5, maxX: 3.5, minY: 1.25, maxY: 3.55 };
  private aimX = 0;
  private aimY = LOOK_Y;
  private aimPulse = 0;
  private cooldown = 0;

  private hits = 0;
  private shots = 0;
  private combo = 0;
  private maxCombo = 0;
  private score = 0;
  private elapsed = 0;
  private timeLeft = DURATION;
  private progressTimer = 0;

  private paused = false;
  private finished = false;
  private finishCountdown = 0;
  private result: InstantGameResult | null = null;
  private shakeTime = 0;
  private disposed = false;
  private rafId = 0;
  private lastFrame = 0;
  private touchStart: { pointerId: number; x: number; y: number; time: number; dragged: boolean } | null = null;

  constructor(options: CreateOptions) {
    this.host = options.host;
    this.controls = options.controls;
    this.pausedRef = options.pausedRef;
    this.callbacks = options.callbacks;

    const width = Math.max(1, this.host.clientWidth || 960);
    const height = Math.max(1, this.host.clientHeight || 540);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 700 ? 1.5 : 2));
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Diana Cósmica 3D: toca una diana para lanzar, desliza el dedo para apuntar o pulsa Lanzar para derribar las dianas espaciales.',
    );
    this.host.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(FOV, width / height, 0.1, 120);
    this.camera.position.set(CAMERA_X, CAMERA_Y, CAMERA_Z);
    this.camera.lookAt(0, LOOK_Y, TARGET_Z);
    this.camera.updateMatrixWorld();

    this.buildLights();
    this.buildBackdrop();
    this.buildSharedAssets();
    this.buildReticle();
    this.buildEmitter();

    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.eventQueue = new RAPIER.EventQueue(true);
    this.world.timestep = 1 / 60;

    this.updateBounds();
    this.aimX = clamp(0, this.bounds.minX, this.bounds.maxX);
    this.aimY = clamp(LOOK_Y, this.bounds.minY, this.bounds.maxY);
    this.syncReticle();
    for (let i = 0; i < TARGET_COUNT; i++) {
      this.spawnTarget();
    }
    this.reportProgress();

    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.onPointerCancel);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.host);
    this.lastFrame = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private buildLights(): void {
    this.scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e1b4b, 2.3));
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(5, 9, 9);
    this.scene.add(key);
  }

  private buildBackdrop(): void {
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4;
    skyCanvas.height = 512;
    const skyCtx = skyCanvas.getContext('2d');
    if (skyCtx) {
      const gradient = skyCtx.createLinearGradient(0, 0, 0, 512);
      gradient.addColorStop(0, '#040615');
      gradient.addColorStop(0.42, '#0b1238');
      gradient.addColorStop(0.76, '#2a155a');
      gradient.addColorStop(1, '#511c67');
      skyCtx.fillStyle = gradient;
      skyCtx.fillRect(0, 0, 4, 512);
    }
    const skyTexture = new THREE.CanvasTexture(skyCanvas);
    skyTexture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(skyTexture);
    this.scene.background = skyTexture;

    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 512;
    glowCanvas.height = 512;
    const glowCtx = glowCanvas.getContext('2d');
    if (glowCtx) {
      const gradient = glowCtx.createRadialGradient(256, 256, 8, 256, 256, 250);
      gradient.addColorStop(0, 'rgba(244, 114, 182, 0.42)');
      gradient.addColorStop(0.38, 'rgba(139, 92, 246, 0.24)');
      gradient.addColorStop(0.72, 'rgba(34, 211, 238, 0.09)');
      gradient.addColorStop(1, 'rgba(4, 6, 21, 0)');
      glowCtx.fillStyle = gradient;
      glowCtx.fillRect(0, 0, 512, 512);
    }
    const glowTexture = new THREE.CanvasTexture(glowCanvas);
    glowTexture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(glowTexture);
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 20),
      new THREE.MeshBasicMaterial({
        map: glowTexture,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    glow.position.set(0, 2.8, -15);
    this.scene.add(glow);

    const starPositions: number[] = [];
    const starRng = mulberry32(0x57a25);
    for (let i = 0; i < 480; i++) {
      starPositions.push(
        (starRng() - 0.5) * 76,
        -10 + starRng() * 38,
        -48 + starRng() * 40,
      );
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.skyPoints = new THREE.Points(
      starGeometry,
      new THREE.PointsMaterial({
        color: 0xe0e7ff,
        size: 0.32,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        fog: false,
      }),
    );
    this.scene.add(this.skyPoints);

    this.planetGroup = new THREE.Group();
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(2.5, 36, 24),
      new THREE.MeshStandardMaterial({
        color: 0x7c3aed,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.75,
        roughness: 0.72,
        metalness: 0.12,
      }),
    );
    const planetRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.8, 0.14, 12, 64),
      new THREE.MeshBasicMaterial({
        color: 0xf9a8d4,
        transparent: true,
        opacity: 0.62,
        fog: false,
      }),
    );
    planetRing.rotation.x = 1.16;
    planetRing.rotation.y = 0.28;
    this.planetGroup.add(planet, planetRing);
    this.planetGroup.position.set(-5.6, 5.35, -17);
    this.scene.add(this.planetGroup);

    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 24, 16),
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0e7490,
        emissiveIntensity: 0.9,
        roughness: 0.45,
      }),
    );
    moon.position.set(5.9, 4.9, -13);
    this.scene.add(moon);

    this.portalRing = new THREE.Mesh(
      new THREE.TorusGeometry(5.7, 0.045, 8, 88),
      new THREE.MeshBasicMaterial({
        color: 0x8b5cf6,
        transparent: true,
        opacity: 0.42,
        fog: false,
      }),
    );
    this.portalRing.position.set(0, LOOK_Y, -11.5);
    this.scene.add(this.portalRing);

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.7, 0.03, 6, 96),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.22,
        fog: false,
      }),
    );
    outerRing.position.set(0, LOOK_Y, -12.5);
    this.scene.add(outerRing);
  }

  private buildSharedAssets(): void {
    this.targetRingGeometry = new THREE.TorusGeometry(0.45, 0.075, 10, 36);
    this.targetInnerGeometry = new THREE.TorusGeometry(0.24, 0.04, 8, 28);
    this.targetCoreGeometry = new THREE.SphereGeometry(0.115, 16, 12);
    this.targetRingMaterials = TARGET_COLORS.map(
      (color) =>
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 1.15,
          roughness: 0.25,
          metalness: 0.25,
        }),
    );
    this.targetInnerMaterial = new THREE.MeshBasicMaterial({ color: 0xfff7ed, fog: false });
    this.targetCoreMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });

    this.projectileGeometry = new THREE.SphereGeometry(BALL_RADIUS, 16, 12);
    this.projectileMaterial = new THREE.MeshBasicMaterial({ color: 0xa5f3fc, fog: false });

    this.shardGeometry = new THREE.OctahedronGeometry(0.1, 0);
    this.shardMaterials = TARGET_COLORS.map((color) => new THREE.MeshBasicMaterial({ color, fog: false }));
  }

  private buildReticle(): void {
    this.reticle = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.23, 0.29, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthTest: false,
        fog: false,
      }),
    );
    const dot = new THREE.Mesh(
      new THREE.CircleGeometry(0.045, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, fog: false }),
    );
    const tickGeometry = new THREE.PlaneGeometry(0.16, 0.035);
    const tickMaterial = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      fog: false,
    });
    for (const [x, y, rz] of [
      [0.42, 0, 0],
      [-0.42, 0, 0],
      [0, 0.42, Math.PI / 2],
      [0, -0.42, Math.PI / 2],
    ] as const) {
      const tick = new THREE.Mesh(tickGeometry, tickMaterial);
      tick.position.set(x, y, 0);
      tick.rotation.z = rz;
      this.reticle.add(tick);
    }
    ring.renderOrder = 20;
    dot.renderOrder = 21;
    this.reticle.add(ring, dot);
    this.reticle.position.set(0, LOOK_Y, TARGET_Z + 0.18);
    this.scene.add(this.reticle);
  }

  private buildEmitter(): void {
    this.emitter = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.038, 8, 30),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, fog: false }),
    );
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7, fog: false }),
    );
    core.position.z = 0.06;
    this.emitter.add(ring, core);
    this.emitter.position.copy(SPAWN_POINT);
    this.scene.add(this.emitter);
  }

  private updateBounds(): void {
    const distance = CAMERA_Z - TARGET_Z;
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * distance;
    const halfWidth = halfHeight * this.camera.aspect;
    const maxX = clamp(halfWidth - 0.65, 1.2, 3.5);
    this.bounds = { minX: -maxX, maxX, minY: 1.25, maxY: 3.55 };
  }

  private clampTargetsToBounds(): void {
    const width = this.bounds.maxX - this.bounds.minX;
    const height = this.bounds.maxY - this.bounds.minY;
    for (const target of this.targets) {
      target.ampX = Math.min(target.ampX, width * 0.2);
      target.ampY = Math.min(target.ampY, height * 0.2);
      const marginX = target.ampX + 0.1;
      const marginY = target.ampY + 0.1;
      target.baseX = clamp(target.baseX, this.bounds.minX + marginX, this.bounds.maxX - marginX);
      target.baseY = clamp(target.baseY, this.bounds.minY + marginY, this.bounds.maxY - marginY);
    }
  }

  private resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 700 ? 1.5 : 2));
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.updateBounds();
    this.clampTargetsToBounds();
    this.aimX = clamp(this.aimX, this.bounds.minX, this.bounds.maxX);
    this.aimY = clamp(this.aimY, this.bounds.minY, this.bounds.maxY);
    this.syncReticle();
  }

  private get progressDetail(): string {
    const seconds = Math.ceil(this.timeLeft);
    const dianas = `${this.hits} ${this.hits === 1 ? 'diana' : 'dianas'}`;
    if (this.shots === 0) return `${dianas} · ${seconds} s`;
    return `${dianas} · ${this.shots} ${this.shots === 1 ? 'tiro' : 'tiros'} · ${seconds} s`;
  }

  private reportProgress(): void {
    this.callbacks.onProgress({ score: this.score, detail: this.progressDetail });
  }

  private spawnTarget(): void {
    const bounds = this.bounds;
    const width = bounds.maxX - bounds.minX;
    const height = bounds.maxY - bounds.minY;
    const ampX = Math.min(0.4 + this.rng() * 0.4, width * 0.2);
    const ampY = Math.min(0.18 + this.rng() * 0.26, height * 0.2);
    const rangeX = Math.max(0.02, width - ampX * 2 - 0.24);
    const rangeY = Math.max(0.02, height - ampY * 2 - 0.24);
    let baseX = bounds.minX + ampX + 0.12 + this.rng() * rangeX;
    let baseY = bounds.minY + ampY + 0.12 + this.rng() * rangeY;
    for (let attempt = 0; attempt < 18; attempt++) {
      const candidateX = bounds.minX + ampX + 0.12 + this.rng() * rangeX;
      const candidateY = bounds.minY + ampY + 0.12 + this.rng() * rangeY;
      const clear = this.targets.every((target) => {
        const dx = target.baseX - candidateX;
        const dy = target.baseY - candidateY;
        return dx * dx + dy * dy > 1.1;
      });
      baseX = candidateX;
      baseY = candidateY;
      if (clear) break;
    }

    const colorIndex = Math.floor(this.rng() * TARGET_COLORS.length);
    const group = new THREE.Group();
    const outer = new THREE.Mesh(this.targetRingGeometry, this.targetRingMaterials[colorIndex]);
    const inner = new THREE.Mesh(this.targetInnerGeometry, this.targetInnerMaterial);
    inner.position.z = 0.02;
    const core = new THREE.Mesh(this.targetCoreGeometry, this.targetCoreMaterial);
    core.position.z = 0.04;
    group.add(outer, inner, core);
    group.position.set(baseX, baseY, TARGET_Z);
    group.scale.setScalar(0.25);
    this.scene.add(group);

    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(baseX, baseY, TARGET_Z),
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.ball(TARGET_RADIUS)
        .setSensor(true)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL),
      body,
    );
    const target: TargetEntity = {
      group,
      body,
      colliderHandle: collider.handle,
      colorIndex,
      baseX,
      baseY,
      ampX,
      ampY,
      speedX: 0.5 + this.rng() * 0.55,
      speedY: 0.45 + this.rng() * 0.5,
      phaseX: this.rng() * Math.PI * 2,
      phaseY: this.rng() * Math.PI * 2,
      spin: (this.rng() < 0.5 ? -1 : 1) * (0.5 + this.rng() * 0.7),
      pop: 0,
    };
    this.targets.push(target);
    this.targetByCollider.set(collider.handle, target);
  }

  private removeTarget(target: TargetEntity): void {
    this.targetByCollider.delete(target.colliderHandle);
    this.scene.remove(target.group);
    this.world.removeRigidBody(target.body);
    const index = this.targets.indexOf(target);
    if (index >= 0) this.targets.splice(index, 1);
  }

  private removeProjectile(projectile: ProjectileEntity, missed: boolean): void {
    this.projectileByCollider.delete(projectile.colliderHandle);
    this.scene.remove(projectile.mesh);
    this.world.removeRigidBody(projectile.body);
    const index = this.projectiles.indexOf(projectile);
    if (index >= 0) this.projectiles.splice(index, 1);
    if (missed && !this.finished) {
      this.combo = 0;
    }
  }

  private tryFire(): void {
    if (this.finished || this.cooldown > 0) return;
    this.cooldown = SHOT_COOLDOWN;
    const direction = new THREE.Vector3(this.aimX, this.aimY, TARGET_Z).sub(SPAWN_POINT).normalize();
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(SPAWN_POINT.x, SPAWN_POINT.y, SPAWN_POINT.z)
        .setLinearDamping(0)
        .setGravityScale(0)
        .setCcdEnabled(true)
        .lockRotations(),
    );
    body.setLinvel(
      {
        x: direction.x * SHOT_SPEED,
        y: direction.y * SHOT_SPEED,
        z: direction.z * SHOT_SPEED,
      },
      true,
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.ball(BALL_RADIUS)
        .setRestitution(0)
        .setFriction(0)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL),
      body,
    );
    const mesh = new THREE.Mesh(this.projectileGeometry, this.projectileMaterial);
    mesh.position.copy(SPAWN_POINT);
    this.scene.add(mesh);
    const projectile: ProjectileEntity = {
      mesh,
      body,
      colliderHandle: collider.handle,
      life: SHOT_LIFETIME,
    };
    this.projectiles.push(projectile);
    this.projectileByCollider.set(collider.handle, projectile);
    this.shots += 1;
    this.aimPulse = 1;
    this.callbacks.onShot();
    this.reportProgress();
  }

  private spawnBurst(x: number, y: number, z: number, colorIndex: number): void {
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(
        this.shardGeometry,
        this.shardMaterials[(colorIndex + (i % 3)) % this.shardMaterials.length],
      );
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      const angle = this.rng() * Math.PI * 2;
      const speed = 2.6 + this.rng() * 5;
      this.shards.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: 1.2 + this.rng() * 4.2,
        vz: 0.8 + this.rng() * 2.5,
        life: 0.5 + this.rng() * 0.3,
        maxLife: 0.8,
        spinX: (this.rng() - 0.5) * 11,
        spinY: (this.rng() - 0.5) * 11,
      });
    }
  }

  private updateShards(dt: number): void {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const shard = this.shards[i];
      shard.life -= dt;
      if (shard.life <= 0) {
        this.scene.remove(shard.mesh);
        this.shards.splice(i, 1);
        continue;
      }
      shard.vy -= 5.5 * dt;
      shard.mesh.position.x += shard.vx * dt;
      shard.mesh.position.y += shard.vy * dt;
      shard.mesh.position.z += shard.vz * dt;
      shard.mesh.rotation.x += shard.spinX * dt;
      shard.mesh.rotation.y += shard.spinY * dt;
      shard.mesh.scale.setScalar(clamp(shard.life / shard.maxLife, 0, 1));
    }
  }

  private syncTargets(dt: number): void {
    const bounds = this.bounds;
    for (const target of this.targets) {
      const x = clamp(
        target.baseX + Math.sin(this.elapsed * target.speedX + target.phaseX) * target.ampX,
        bounds.minX,
        bounds.maxX,
      );
      const y = clamp(
        target.baseY + Math.sin(this.elapsed * target.speedY + target.phaseY) * target.ampY,
        bounds.minY,
        bounds.maxY,
      );
      target.body.setNextKinematicTranslation({ x, y, z: TARGET_Z });
      target.group.position.set(x, y, TARGET_Z);
      target.group.rotation.y = Math.sin(this.elapsed * 1.1 + target.phaseX) * 0.26;
      target.group.rotation.x = Math.cos(this.elapsed * 0.9 + target.phaseY) * 0.14;
      target.group.rotation.z = Math.sin(this.elapsed * target.spin + target.phaseY) * 0.22;
      target.pop = Math.min(1, target.pop + dt * 4.5);
      const ease = 1 - Math.pow(1 - target.pop, 3);
      const pulse = 1 + Math.sin(this.elapsed * 3.4 + target.phaseX) * 0.035;
      target.group.scale.setScalar((0.25 + 0.75 * ease) * pulse);
    }

    for (let i = this.respawnTimers.length - 1; i >= 0; i--) {
      this.respawnTimers[i] -= dt;
      if (this.respawnTimers[i] <= 0) {
        this.respawnTimers.splice(i, 1);
        if (!this.finished) this.spawnTarget();
      }
    }
  }

  private drainHits(): void {
    if (this.finished) return;
    const pending: Array<{ projectile: ProjectileEntity; target: TargetEntity }> = [];
    this.eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const p1 = this.projectileByCollider.get(h1);
      const p2 = this.projectileByCollider.get(h2);
      const t1 = this.targetByCollider.get(h1);
      const t2 = this.targetByCollider.get(h2);
      const projectile = p1 ?? p2;
      const target = t2 ?? t1;
      if (projectile && target) {
        pending.push({ projectile, target });
      }
    });
    for (const hit of pending) {
      this.registerHit(hit.projectile, hit.target);
    }
  }

  private registerHit(projectile: ProjectileEntity, target: TargetEntity): void {
    if (this.finished) return;
    if (!this.projectileByCollider.has(projectile.colliderHandle)) return;
    if (!this.targetByCollider.has(target.colliderHandle)) return;
    const { x, y, z } = target.group.position;
    const colorIndex = target.colorIndex;
    this.removeProjectile(projectile, false);
    this.removeTarget(target);
    this.hits += 1;
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.score += 100 + Math.min(100, (this.combo - 1) * 20);
    this.spawnBurst(x, y, z, colorIndex);
    this.callbacks.onHit();
    this.shakeTime = this.callbacks.reducedMotion ? 0 : 0.16;
    this.reportProgress();
    this.respawnTimers.push(0.32);
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const projectile = this.projectiles[i];
      projectile.life -= dt;
      const position = projectile.body.translation();
      projectile.mesh.position.set(position.x, position.y, position.z);
      if (
        projectile.life <= 0 ||
        position.z < TARGET_Z - 1.5 ||
        position.z > 12 ||
        Math.abs(position.x) > 14 ||
        Math.abs(position.y) > 14
      ) {
        this.removeProjectile(projectile, true);
      }
    }
  }

  private syncReticle(): void {
    this.reticle.position.set(this.aimX, this.aimY, TARGET_Z + 0.18);
    this.reticle.scale.setScalar(1 + this.aimPulse * 0.42);
  }

  private updateBackdropAnimation(dt: number): void {
    this.skyPoints.position.x = Math.sin(this.elapsed * 0.03) * 1.2;
    this.planetGroup.rotation.y += dt * 0.045;
    this.portalRing.rotation.z += dt * 0.055;
    this.emitter.rotation.z += dt * 1.2;
    const pulse = 1 + Math.sin(this.elapsed * 4.6) * 0.06;
    this.emitter.scale.setScalar(pulse);
  }

  private updateCamera(dt: number): void {
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const strength = (this.shakeTime / 0.16) * 0.055;
      shakeX = (this.rng() - 0.5) * strength;
      shakeY = (this.rng() - 0.5) * strength;
    }
    this.camera.position.set(CAMERA_X + shakeX, CAMERA_Y + shakeY, CAMERA_Z);
    this.camera.lookAt(0, LOOK_Y, TARGET_Z);
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.respawnTimers = [];
    const accuracy = this.shots > 0 ? Math.round((this.hits / this.shots) * 100) : 0;
    this.result = {
      score: this.score,
      metricLabel: 'puntos',
      title:
        this.hits === 0
          ? '¡Se acabó el tiempo!'
          : accuracy >= 70
            ? '¡Puntería estelar!'
            : '¡Buen lanzamiento!',
      details: {
        Dianas: this.hits,
        Precisión: `${accuracy} %`,
        'Mejor racha': `x${this.maxCombo}`,
      },
    };
    this.finishCountdown = 0.45;
    this.callbacks.onProgress({ score: this.score, detail: this.progressDetail });
    if (this.hits === 0) this.callbacks.onLose();
    else this.callbacks.onWin();
  }

  private updateSimulation(dt: number): void {
    this.elapsed += dt;
    this.timeLeft = Math.max(0, DURATION - this.elapsed);
    if (this.timeLeft <= 0) {
      this.finish();
      return;
    }

    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    const controls = this.controls;
    let moveX = 0;
    let moveY = 0;
    if (controls.left) moveX -= 1;
    if (controls.right) moveX += 1;
    if (controls.up) moveY += 1;
    if (controls.down) moveY -= 1;
    if (moveX !== 0 || moveY !== 0) {
      const length = Math.hypot(moveX, moveY);
      const speed = 5.2;
      this.aimX = clamp(this.aimX + (moveX / length) * speed * dt, this.bounds.minX, this.bounds.maxX);
      this.aimY = clamp(this.aimY + (moveY / length) * speed * dt, this.bounds.minY, this.bounds.maxY);
      this.syncReticle();
    }
    if (controls.firePressed) {
      controls.firePressed = false;
      this.tryFire();
    }
    this.aimPulse = Math.max(0, this.aimPulse - dt * 4.5);
    this.syncReticle();

    this.syncTargets(dt);
    this.world.timestep = Math.max(dt, 1 / 240);
    this.world.step(this.eventQueue);
    this.drainHits();
    this.updateProjectiles(dt);
    this.updateShards(dt);
    this.updateBackdropAnimation(dt);
    this.updateCamera(dt);

    this.progressTimer += dt;
    if (this.progressTimer >= 0.1) {
      this.progressTimer = 0;
      this.reportProgress();
    }
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min((now - this.lastFrame) / 1000, 0.05);
    this.lastFrame = now;
    const paused = this.pausedRef.current;
    if (paused !== this.paused) {
      this.paused = paused;
    }
    if (this.paused) {
      this.controls.firePressed = false;
      return;
    }

    if (this.finished) {
      const step = Math.max(0, dt);
      this.finishCountdown -= step;
      this.updateShards(step);
      this.updateCamera(step);
      if (this.finishCountdown <= 0 && this.result) {
        const result = this.result;
        this.result = null;
        this.callbacks.onFinish(result);
      }
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.updateSimulation(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private setAimFromClient(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const projected = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(this.camera);
    const ray = projected.sub(this.camera.position).normalize();
    if (Math.abs(ray.z) < 1e-5) return;
    const t = (TARGET_Z - this.camera.position.z) / ray.z;
    const x = this.camera.position.x + ray.x * t;
    const y = this.camera.position.y + ray.y * t;
    this.aimX = clamp(x, this.bounds.minX, this.bounds.maxX);
    this.aimY = clamp(y, this.bounds.minY, this.bounds.maxY);
    this.syncReticle();
  }

  private onPointerMove = (event: PointerEvent): void => {
    if (this.disposed || this.pausedRef.current || this.finished) return;
    this.setAimFromClient(event.clientX, event.clientY);
    const start = this.touchStart;
    if (event.pointerType === 'touch' && start && start.pointerId === event.pointerId) {
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 14) {
        start.dragged = true;
      }
    }
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (this.disposed) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.setAimFromClient(event.clientX, event.clientY);
    if (this.pausedRef.current || this.finished) return;
    if (event.pointerType === 'touch') {
      // En táctil, un toque rápido dispara; arrastrar solo apunta.
      this.touchStart = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        time: performance.now(),
        dragged: false,
      };
    } else {
      this.controls.firePressed = true;
    }
    event.preventDefault();
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch') return;
    const start = this.touchStart;
    if (!start || start.pointerId !== event.pointerId) return;
    this.touchStart = null;
    const quickTap = !start.dragged && performance.now() - start.time < 450;
    if (quickTap && !this.pausedRef.current && !this.finished && !this.disposed) {
      this.setAimFromClient(event.clientX, event.clientY);
      this.controls.firePressed = true;
    }
  };

  private onPointerCancel = (event: PointerEvent): void => {
    if (this.touchStart?.pointerId === event.pointerId) this.touchStart = null;
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.onPointerCancel);
    this.touchStart = null;

    try {
      this.world.free();
      this.eventQueue.free();
    } catch {
      // Si Rapier ya fue liberado no hay nada que hacer.
    }

    this.scene.traverse((object) => {
      const disposable = object as THREE.Mesh;
      if (disposable.geometry) disposable.geometry.dispose();
      const material = disposable.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) {
        for (const item of material) item.dispose();
      } else if (material) {
        material.dispose();
      }
    });
    for (const texture of this.textures) {
      texture.dispose();
    }
    this.textures = [];
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

export async function createDianaCosmica(options: CreateOptions): Promise<DianaGame | null> {
  await ensureRapier();
  if (options.isCancelled()) return null;
  return new DianaCosmicaEngine(options);
}
