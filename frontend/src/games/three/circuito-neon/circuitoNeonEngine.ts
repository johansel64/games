import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { InstantGameProgress, InstantGameResult } from '../../instant';

export interface CircuitoControls {
  left: boolean;
  right: boolean;
  jumpPressed: boolean;
}

export interface CircuitoCallbacks {
  onProgress: (progress: InstantGameProgress) => void;
  onFinish: (result: InstantGameResult) => void;
  onJump: () => void;
  onOrb: () => void;
  onHit: () => void;
  reducedMotion: boolean;
}

export interface CircuitoGame {
  dispose(): void;
}

interface CreateOptions {
  host: HTMLElement;
  controls: CircuitoControls;
  pausedRef: { current: boolean };
  callbacks: CircuitoCallbacks;
  isCancelled: () => boolean;
}

interface ObstacleEntity {
  lane: number;
  kind: 'low' | 'tall';
  z: number;
  bodyY: number;
  group: THREE.Group;
  body: RAPIER.RigidBody;
  colliderHandle: number;
}

interface OrbEntity {
  lane: number;
  z: number;
  baseY: number;
  phase: number;
  group: THREE.Group;
  body: RAPIER.RigidBody;
  colliderHandle: number;
}

interface TowerEntity {
  group: THREE.Group;
  z: number;
}

interface Shard {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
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

const LANES = [-2.65, 0, 2.65];
const START_SPEED = 17;
const MAX_SPEED = 31;
const GRAVITY = -25;
const PLAYER_RADIUS = 0.5;
const SPAWN_Z = -74;
const OBSTACLE_WIDTH = 1.75;
const OBSTACLE_DEPTH = 0.7;
const LOW_HEIGHT = 0.8;
const TALL_HEIGHT = 2.35;
const ROAD_LENGTH = 270;
const ROAD_CENTER_Z = -116;
const SKY_TOP = 0x02040f;

class CircuitoNeonEngine implements CircuitoGame {
  private readonly host: HTMLElement;
  private readonly controls: CircuitoControls;
  private readonly pausedRef: { current: boolean };
  private readonly callbacks: CircuitoCallbacks;
  private readonly rng = mulberry32(0xc1c10);

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private resizeObserver: ResizeObserver | null = null;

  private world: RAPIER.World;
  private eventQueue: RAPIER.EventQueue;
  private playerBody: RAPIER.RigidBody;
  private playerColliderHandle: number;

  private playerGroup!: THREE.Group;
  private playerCore!: THREE.Mesh;
  private playerRings: THREE.Mesh[] = [];
  private playerTrail!: THREE.Mesh;
  private playerShadow!: THREE.Mesh;
  private playerLight!: THREE.PointLight;

  private roadTexture!: THREE.CanvasTexture;
  private skyTexture!: THREE.CanvasTexture;
  private horizonTexture!: THREE.CanvasTexture;
  private skyPoints!: THREE.Points;
  private sunGroup!: THREE.Group;
  private scenery: TowerEntity[] = [];
  private scenerySpan = 168;

  private obstacles: ObstacleEntity[] = [];
  private obstacleByCollider = new Map<number, ObstacleEntity>();
  private orbs: OrbEntity[] = [];
  private orbsByCollider = new Map<number, OrbEntity>();
  private shards: Shard[] = [];

  private lowGeometry!: THREE.BoxGeometry;
  private tallGeometry!: THREE.BoxGeometry;
  private lowEdges!: THREE.EdgesGeometry;
  private tallEdges!: THREE.EdgesGeometry;
  private capGeometry!: THREE.BoxGeometry;
  private obstacleMaterials!: Record<'low' | 'tall', THREE.MeshStandardMaterial>;
  private capMaterials!: Record<'low' | 'tall', THREE.MeshBasicMaterial>;
  private edgeMaterials!: Record<'low' | 'tall', THREE.LineBasicMaterial>;
  private orbGroupGeometry!: THREE.IcosahedronGeometry;
  private orbRingGeometry!: THREE.TorusGeometry;
  private orbMaterial!: THREE.MeshStandardMaterial;
  private orbRingMaterial!: THREE.MeshBasicMaterial;
  private shardGeometry!: THREE.OctahedronGeometry;
  private shardMaterials!: THREE.MeshBasicMaterial[];

  private keysPrev = { left: false, right: false };
  private lane = 1;
  private targetX = 0;
  private speed = START_SPEED;
  private distance = 0;
  private orbsCollected = 0;
  private elapsed = 0;
  private progressTimer = 0;
  private nextObstacleDistance = 0;
  private nextOrbDistance = 7;
  private firstRowDone = false;
  private lastSafeLane = 0;

  private paused = false;
  private finished = false;
  private finishCountdown = 0;
  private result: InstantGameResult | null = null;
  private shakeTime = 0;
  private disposed = false;
  private rafId = 0;
  private lastFrame = 0;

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
      'Circuito Neón 3D: muévete entre carriles, salta los muros bajos y recoge orbes de energía.',
    );
    this.host.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 220);
    this.camera.position.set(0, 4.7, 8.7);
    this.camera.lookAt(0, 1.25, -9);

    this.scene.background = new THREE.Color(SKY_TOP);
    this.scene.fog = new THREE.Fog(0x0a1030, 40, 124);

    this.buildLights();
    this.buildSky();
    this.buildTrack();
    this.buildScenery();
    this.buildPlayerVisuals();
    this.buildSharedAssets();

    this.world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
    this.eventQueue = new RAPIER.EventQueue(true);
    this.world.timestep = 1 / 60;

    // Suelo físico continuo bajo la pista.
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, ROAD_CENTER_Z),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(7, 0.5, ROAD_LENGTH / 2).setFriction(0),
      groundBody,
    );

    const playerBodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, PLAYER_RADIUS + 0.06, 0)
      .lockRotations()
      .setCcdEnabled(true)
      .setLinearDamping(0);
    this.playerBody = this.world.createRigidBody(playerBodyDesc);
    const playerColliderDesc = RAPIER.ColliderDesc.ball(PLAYER_RADIUS)
      .setFriction(0)
      .setRestitution(0)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
      .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL);
    this.playerColliderHandle = this.world.createCollider(playerColliderDesc, this.playerBody).handle;

    this.spawnObstacleRow();
    this.nextObstacleDistance = 16 + this.rng() * 5 + this.speed * 0.2;
    this.syncPlayerVisuals();
    this.callbacks.onProgress({ score: 0, detail: '0 orbes · 0 m' });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.host);
    this.lastFrame = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private buildLights(): void {
    this.scene.add(new THREE.HemisphereLight(0xa5b4fc, 0x1e1b4b, 2.4));
    const directional = new THREE.DirectionalLight(0xffffff, 2.2);
    directional.position.set(6, 14, 8);
    this.scene.add(directional);
  }

  private buildSky(): void {
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4;
    skyCanvas.height = 512;
    const ctx = skyCanvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createLinearGradient(0, 0, 0, 512);
      gradient.addColorStop(0, '#02040f');
      gradient.addColorStop(0.45, '#080d2b');
      gradient.addColorStop(0.78, '#241653');
      gradient.addColorStop(1, '#431a5d');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 4, 512);
    }
    this.skyTexture = new THREE.CanvasTexture(skyCanvas);
    this.skyTexture.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = this.skyTexture;

    const starPositions: number[] = [];
    const starRng = mulberry32(0x51a7);
    for (let i = 0; i < 420; i++) {
      starPositions.push(
        (starRng() - 0.5) * 170,
        7 + starRng() * 58,
        -150 + starRng() * 65,
      );
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.skyPoints = new THREE.Points(
      starGeometry,
      new THREE.PointsMaterial({
        color: 0xdbeafe,
        size: 0.55,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        fog: false,
      }),
    );
    this.scene.add(this.skyPoints);

    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 512;
    glowCanvas.height = 256;
    const glowCtx = glowCanvas.getContext('2d');
    if (glowCtx) {
      const gradient = glowCtx.createRadialGradient(256, 154, 4, 256, 154, 250);
      gradient.addColorStop(0, 'rgba(251, 113, 133, 0.58)');
      gradient.addColorStop(0.35, 'rgba(168, 85, 247, 0.28)');
      gradient.addColorStop(0.72, 'rgba(34, 211, 238, 0.08)');
      gradient.addColorStop(1, 'rgba(8, 13, 43, 0)');
      glowCtx.fillStyle = gradient;
      glowCtx.fillRect(0, 0, 512, 256);
    }
    this.horizonTexture = new THREE.CanvasTexture(glowCanvas);
    this.horizonTexture.colorSpace = THREE.SRGBColorSpace;
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 86),
      new THREE.MeshBasicMaterial({
        map: this.horizonTexture,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    glow.position.set(0, 22, -128);
    this.scene.add(glow);

    this.sunGroup = new THREE.Group();
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(8.8, 48),
      new THREE.MeshBasicMaterial({
        color: 0xf472b6,
        transparent: true,
        opacity: 0.28,
        fog: false,
        depthWrite: false,
      }),
    );
    const sunRing = new THREE.Mesh(
      new THREE.RingGeometry(8.8, 9.7, 64),
      new THREE.MeshBasicMaterial({
        color: 0xfda4af,
        transparent: true,
        opacity: 0.68,
        side: THREE.DoubleSide,
        fog: false,
        depthWrite: false,
      }),
    );
    this.sunGroup.add(sunDisc, sunRing);
    this.sunGroup.position.set(0, 18.5, -122);
    this.scene.add(this.sunGroup);
  }

  private buildRoadTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0a1128';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(139, 92, 246, 0.40)';
      ctx.lineWidth = 2;
      for (let y = 0; y <= 512; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
      ctx.lineWidth = 3;
      for (const x of [171, 341]) {
        for (let y = 0; y < 512; y += 64) {
          ctx.beginPath();
          ctx.moveTo(x, y + 10);
          ctx.lineTo(x, y + 40);
          ctx.stroke();
        }
      }
      ctx.shadowBlur = 14;
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#22d3ee';
      ctx.shadowColor = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(8, 512);
      ctx.stroke();
      ctx.strokeStyle = '#f472b6';
      ctx.shadowColor = '#f472b6';
      ctx.beginPath();
      ctx.moveTo(504, 0);
      ctx.lineTo(504, 512);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 18);
    texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  private buildTrack(): void {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(150, 310),
      new THREE.MeshBasicMaterial({ color: 0x05081c }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -0.06, ROAD_CENTER_Z);
    this.scene.add(floor);

    this.roadTexture = this.buildRoadTexture();
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(8.4, ROAD_LENGTH),
      new THREE.MeshBasicMaterial({ map: this.roadTexture }),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, ROAD_CENTER_Z);
    this.scene.add(road);

    const railGeometry = new THREE.BoxGeometry(0.075, 0.12, ROAD_LENGTH);
    const leftRail = new THREE.Mesh(
      railGeometry,
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, fog: false }),
    );
    leftRail.position.set(-4.16, 0.07, ROAD_CENTER_Z);
    const rightRail = new THREE.Mesh(
      railGeometry.clone(),
      new THREE.MeshBasicMaterial({ color: 0xf472b6, fog: false }),
    );
    rightRail.position.set(4.16, 0.07, ROAD_CENTER_Z);
    this.scene.add(leftRail, rightRail);
  }

  private buildScenery(): void {
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const unitEdges = new THREE.EdgesGeometry(unitBox);
    const fillMaterial = new THREE.MeshBasicMaterial({
      color: 0x0f1736,
      transparent: true,
      opacity: 0.92,
    });
    const lineMaterials = [
      new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.62 }),
      new THREE.LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.62 }),
      new THREE.LineBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.55 }),
    ];
    const count = 28;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const width = 1.2 + this.rng() * 2.0;
      const height = 3.5 + this.rng() * 16;
      const depth = 1.2 + this.rng() * 2.0;
      const x = side * (5.3 + this.rng() * 5.2);
      const z = -154 + (i / count) * this.scenerySpan + this.rng() * 2.2;
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(unitBox, fillMaterial);
      const edges = new THREE.LineSegments(unitEdges, lineMaterials[i % lineMaterials.length]);
      group.add(mesh, edges);
      group.scale.set(width, height, depth);
      group.position.set(x, height / 2, z);
      this.scene.add(group);
      this.scenery.push({ group, z });
    }
  }

  private buildPlayerVisuals(): void {
    this.playerGroup = new THREE.Group();
    const coreGeometry = new THREE.IcosahedronGeometry(0.46, 2);
    this.playerCore = new THREE.Mesh(
      coreGeometry,
      new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x0891b2,
        emissiveIntensity: 2.1,
        roughness: 0.22,
        metalness: 0.35,
      }),
    );
    this.playerGroup.add(this.playerCore);

    const ringGeometry = new THREE.TorusGeometry(0.7, 0.045, 8, 36);
    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xf472b6, fog: false });
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.rotation.x = Math.PI / 2;
    const ringTwo = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.025, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0xfde68a, fog: false, transparent: true, opacity: 0.8 }),
    );
    ringTwo.rotation.set(Math.PI / 2, 0, Math.PI / 5);
    this.playerRings = [ring, ringTwo];
    this.playerGroup.add(ring, ringTwo);

    const trailGeometry = new THREE.ConeGeometry(0.24, 1.55, 12, 1, true);
    this.playerTrail = new THREE.Mesh(
      trailGeometry,
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.playerTrail.rotation.x = Math.PI / 2;
    this.playerTrail.position.z = 0.95;
    this.playerGroup.add(this.playerTrail);

    this.playerLight = new THREE.PointLight(0x22d3ee, 22, 12, 2);
    this.playerLight.position.set(0, 0.25, 0.35);
    this.playerGroup.add(this.playerLight);

    this.scene.add(this.playerGroup);

    this.playerShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 28),
      new THREE.MeshBasicMaterial({
        color: 0x02040f,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.playerShadow.position.set(0, 0.025, 0);
    this.scene.add(this.playerShadow);
  }

  private buildSharedAssets(): void {
    this.lowGeometry = new THREE.BoxGeometry(OBSTACLE_WIDTH, LOW_HEIGHT, OBSTACLE_DEPTH);
    this.tallGeometry = new THREE.BoxGeometry(OBSTACLE_WIDTH, TALL_HEIGHT, OBSTACLE_DEPTH);
    this.lowEdges = new THREE.EdgesGeometry(this.lowGeometry);
    this.tallEdges = new THREE.EdgesGeometry(this.tallGeometry);
    this.capGeometry = new THREE.BoxGeometry(OBSTACLE_WIDTH + 0.12, 0.08, OBSTACLE_DEPTH + 0.12);

    this.obstacleMaterials = {
      low: new THREE.MeshStandardMaterial({
        color: 0x3b1233,
        emissive: 0xfb7185,
        emissiveIntensity: 1.5,
        roughness: 0.35,
        metalness: 0.3,
      }),
      tall: new THREE.MeshStandardMaterial({
        color: 0x251447,
        emissive: 0xa855f7,
        emissiveIntensity: 1.6,
        roughness: 0.35,
        metalness: 0.35,
      }),
    };
    this.capMaterials = {
      low: new THREE.MeshBasicMaterial({ color: 0xffc2cc, fog: false }),
      tall: new THREE.MeshBasicMaterial({ color: 0xf1deff, fog: false }),
    };
    this.edgeMaterials = {
      low: new THREE.LineBasicMaterial({ color: 0xffd1d9, transparent: true, opacity: 0.95, fog: false }),
      tall: new THREE.LineBasicMaterial({ color: 0xf3e8ff, transparent: true, opacity: 0.9, fog: false }),
    };

    this.orbGroupGeometry = new THREE.IcosahedronGeometry(0.28, 1);
    this.orbRingGeometry = new THREE.TorusGeometry(0.43, 0.035, 8, 28);
    this.orbMaterial = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.3,
      roughness: 0.22,
      metalness: 0.2,
    });
    this.orbRingMaterial = new THREE.MeshBasicMaterial({ color: 0xfef3c7, fog: false });

    this.shardGeometry = new THREE.OctahedronGeometry(0.12, 0);
    this.shardMaterials = [
      new THREE.MeshBasicMaterial({ color: 0xfde047 }),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9 }),
      new THREE.MeshBasicMaterial({ color: 0xf472b6 }),
    ];
  }

  private resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 700 ? 1.5 : 2));
    this.renderer.setSize(width, height);
    const aspect = width / height;
    // En pantallas verticales (p. ej. pantalla completa en un móvil) ampliamos
    // el FOV vertical lo justo para que sigan viéndose los tres carriles.
    const neededFov = THREE.MathUtils.radToDeg(2 * Math.atan(0.46 / Math.max(0.1, aspect)));
    this.camera.fov = Math.min(88, Math.max(58, neededFov));
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  private get score(): number {
    return Math.floor(this.distance * 2) + this.orbsCollected * 50;
  }

  private get progressDetail(): string {
    return `${this.orbsCollected} ${this.orbsCollected === 1 ? 'orbe' : 'orbes'} · ${Math.floor(this.distance)} m`;
  }

  private addObstacle(lane: number, kind: 'low' | 'tall', z: number): void {
    const height = kind === 'low' ? LOW_HEIGHT : TALL_HEIGHT;
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(
      kind === 'low' ? this.lowGeometry : this.tallGeometry,
      this.obstacleMaterials[kind],
    );
    mesh.position.y = height / 2;
    const edges = new THREE.LineSegments(
      kind === 'low' ? this.lowEdges : this.tallEdges,
      this.edgeMaterials[kind],
    );
    edges.position.y = height / 2;
    const cap = new THREE.Mesh(this.capGeometry, this.capMaterials[kind]);
    cap.position.y = height + 0.015;
    group.add(mesh, edges, cap);
    group.position.set(LANES[lane], 0, z);
    this.scene.add(group);

    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(LANES[lane], height / 2, z),
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(OBSTACLE_WIDTH / 2, height / 2, OBSTACLE_DEPTH / 2)
        .setFriction(0)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL),
      body,
    );
    const entity: ObstacleEntity = {
      lane,
      kind,
      z,
      bodyY: height / 2,
      group,
      body,
      colliderHandle: collider.handle,
    };
    this.obstacles.push(entity);
    this.obstacleByCollider.set(collider.handle, entity);
  }

  private addOrb(lane: number, z: number): void {
    const baseY = 1.12;
    const group = new THREE.Group();
    const core = new THREE.Mesh(this.orbGroupGeometry, this.orbMaterial);
    const ring = new THREE.Mesh(this.orbRingGeometry, this.orbRingMaterial);
    ring.rotation.x = Math.PI / 2;
    group.add(core, ring);
    group.position.set(LANES[lane], baseY, z);
    this.scene.add(group);

    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(LANES[lane], baseY, z),
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.48)
        .setSensor(true)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL),
      body,
    );
    const orb: OrbEntity = {
      lane,
      z,
      baseY,
      phase: this.rng() * Math.PI * 2,
      group,
      body,
      colliderHandle: collider.handle,
    };
    this.orbs.push(orb);
    this.orbsByCollider.set(collider.handle, orb);
  }

  private spawnObstacleRow(): void {
    const lanes: number[] = [];
    if (!this.firstRowDone) {
      this.firstRowDone = true;
      this.addObstacle(1, 'low', SPAWN_Z);
      lanes.push(1);
      this.lastSafeLane = this.rng() < 0.5 ? 0 : 2;
    } else if (this.rng() < 0.5) {
      const lane = Math.floor(this.rng() * 3);
      const kind = this.rng() < 0.55 ? 'low' : 'tall';
      this.addObstacle(lane, kind, SPAWN_Z);
      lanes.push(lane);
      const free = [0, 1, 2].filter((item) => item !== lane);
      this.lastSafeLane = free[Math.floor(this.rng() * free.length)];
    } else {
      const safe = Math.floor(this.rng() * 3);
      for (let lane = 0; lane < 3; lane++) {
        if (lane === safe) continue;
        this.addObstacle(lane, this.rng() < 0.55 ? 'low' : 'tall', SPAWN_Z);
        lanes.push(lane);
      }
      this.lastSafeLane = safe;
    }
    // Si una línea de orbes quedó justo en el carril/z de esta fila de muros,
    // se retira para no dejar coleccionables incrustados en un muro alto.
    for (const orb of [...this.orbs]) {
      if (lanes.includes(orb.lane) && Math.abs(orb.z - SPAWN_Z) < 1.25) {
        this.removeOrb(orb);
      }
    }
  }

  private spawnOrbLine(): void {
    const lane = this.rng() < 0.68 ? this.lastSafeLane : Math.floor(this.rng() * 3);
    const count = 1 + Math.floor(this.rng() * 3);
    for (let i = 0; i < count; i++) {
      this.addOrb(lane, SPAWN_Z - i * 2.15);
    }
  }

  private removeObstacle(entity: ObstacleEntity): void {
    this.obstacleByCollider.delete(entity.colliderHandle);
    this.scene.remove(entity.group);
    this.world.removeRigidBody(entity.body);
    const index = this.obstacles.indexOf(entity);
    if (index >= 0) this.obstacles.splice(index, 1);
  }

  private removeOrb(entity: OrbEntity): void {
    this.orbsByCollider.delete(entity.colliderHandle);
    this.scene.remove(entity.group);
    this.world.removeRigidBody(entity.body);
    const index = this.orbs.indexOf(entity);
    if (index >= 0) this.orbs.splice(index, 1);
  }

  private collectOrb(orb: OrbEntity): void {
    if (this.finished) return;
    const x = orb.group.position.x;
    const y = orb.group.position.y;
    const z = orb.group.position.z;
    this.removeOrb(orb);
    this.orbsCollected++;
    this.spawnShards(x, y, z, 7, 0);
    this.callbacks.onOrb();
    this.reportProgress();
  }

  private spawnShards(x: number, y: number, z: number, count: number, colorOffset: number): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        this.shardGeometry,
        this.shardMaterials[(i + colorOffset) % this.shardMaterials.length],
      );
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      const angle = this.rng() * Math.PI * 2;
      const speed = 2.2 + this.rng() * 4.2;
      this.shards.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: 1.8 + this.rng() * 4.4,
        vz: Math.sin(angle) * speed - 2,
        life: 0.55 + this.rng() * 0.25,
        maxLife: 0.8,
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
      shard.vy -= 9 * dt;
      shard.mesh.position.x += shard.vx * dt;
      shard.mesh.position.y = Math.max(0.06, shard.mesh.position.y + shard.vy * dt);
      shard.mesh.position.z += shard.vz * dt;
      shard.mesh.rotation.x += dt * 6;
      shard.mesh.rotation.y += dt * 4;
      const scale = clamp(shard.life / shard.maxLife, 0, 1);
      shard.mesh.scale.setScalar(scale);
    }
  }

  private reportProgress(): void {
    this.callbacks.onProgress({ score: this.score, detail: this.progressDetail });
  }

  private syncPlayerVisuals(): void {
    const pos = this.playerBody.translation();
    this.playerGroup.position.set(pos.x, pos.y, pos.z);
    const jumpHeight = Math.max(0, pos.y - PLAYER_RADIUS);
    this.playerShadow.position.x = pos.x;
    this.playerShadow.position.z = 0;
    const shadowScale = clamp(1 - jumpHeight * 0.18, 0.45, 1);
    this.playerShadow.scale.setScalar(shadowScale);
    const material = this.playerShadow.material as THREE.MeshBasicMaterial;
    material.opacity = 0.42 * shadowScale;
    if (this.playerTrail.material instanceof THREE.MeshBasicMaterial) {
      this.playerTrail.material.opacity = 0.36 + Math.min(0.3, jumpHeight * 0.16);
    }
  }

  private handleHit(): void {
    if (this.finished) return;
    this.finished = true;
    this.shakeTime = this.callbacks.reducedMotion ? 0 : 0.28;
    const pos = this.playerBody.translation();
    this.spawnShards(pos.x, pos.y, pos.z, 18, 1);
    this.playerGroup.visible = false;
    this.playerShadow.visible = false;
    this.callbacks.onHit();
    this.result = {
      score: this.score,
      metricLabel: 'puntos',
      title: '¡Buen circuito!',
      details: {
        Orbes: this.orbsCollected,
        Metros: Math.floor(this.distance),
        Velocidad: `${Math.round(this.speed)} u/s`,
      },
    };
    this.finishCountdown = 0.5;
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

  private updateSimulation(dt: number): void {
    this.elapsed += dt;
    this.speed = Math.min(MAX_SPEED, START_SPEED + this.elapsed * 0.44);
    this.world.timestep = dt;

    const body = this.playerBody;
    const pos = body.translation();
    const vel = body.linvel();
    const grounded = pos.y <= PLAYER_RADIUS + 0.065 && vel.y <= 0.6;

    const leftNow = this.controls.left;
    const rightNow = this.controls.right;
    if (leftNow && !this.keysPrev.left) {
      this.lane = Math.max(0, this.lane - 1);
    }
    if (rightNow && !this.keysPrev.right) {
      this.lane = Math.min(2, this.lane + 1);
    }
    this.keysPrev.left = leftNow;
    this.keysPrev.right = rightNow;
    this.targetX = LANES[this.lane];

    let verticalVelocity = grounded ? 0 : vel.y;
    if (this.controls.jumpPressed) {
      this.controls.jumpPressed = false;
      if (grounded) {
        verticalVelocity = 8.8;
        this.callbacks.onJump();
      }
    }
    const vx = clamp((this.targetX - pos.x) * 14, -11, 11);
    body.setLinvel({ x: vx, y: verticalVelocity, z: 0 }, true);

    const travelled = this.speed * dt;
    this.distance += travelled;

    this.roadTexture.offset.y += travelled / (ROAD_LENGTH / 18);
    this.sunGroup.rotation.z += dt * 0.03;
    this.skyPoints.position.x = Math.sin(this.elapsed * 0.02) * 2;

    for (const tower of this.scenery) {
      tower.z += travelled;
      if (tower.z > 13) {
        tower.z -= this.scenerySpan;
      }
      tower.group.position.z = tower.z;
    }

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obstacle = this.obstacles[i];
      obstacle.z += travelled;
      obstacle.group.position.z = obstacle.z;
      obstacle.body.setNextKinematicTranslation({
        x: LANES[obstacle.lane],
        y: obstacle.bodyY,
        z: obstacle.z,
      });
      if (obstacle.z > 11) {
        this.removeObstacle(obstacle);
      }
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.z += travelled;
      orb.body.setNextKinematicTranslation({
        x: LANES[orb.lane],
        y: orb.baseY,
        z: orb.z,
      });
      orb.group.position.z = orb.z;
      orb.group.position.y = orb.baseY + Math.sin(this.elapsed * 4 + orb.phase) * 0.09;
      orb.group.rotation.y += dt * 3.2;
      if (orb.z > 10) {
        this.removeOrb(orb);
      }
    }

    this.world.step(this.eventQueue);

    const collectedHandles = new Set<number>();
    let hitDetected = false;
    this.eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      let other: number | null = null;
      if (h1 === this.playerColliderHandle) other = h2;
      else if (h2 === this.playerColliderHandle) other = h1;
      if (other === null) return;
      if (this.orbsByCollider.has(other)) {
        collectedHandles.add(other);
      } else if (this.obstacleByCollider.has(other)) {
        hitDetected = true;
      }
    });

    if (collectedHandles.size > 0) {
      for (const handle of collectedHandles) {
        const orb = this.orbsByCollider.get(handle);
        if (orb) this.collectOrb(orb);
      }
    }
    if (hitDetected) {
      this.handleHit();
      return;
    }

    if (this.distance >= this.nextObstacleDistance) {
      this.spawnObstacleRow();
      this.nextObstacleDistance =
        this.distance + 15 + this.rng() * 6 + this.speed * 0.2;
    }
    if (this.distance >= this.nextOrbDistance) {
      this.spawnOrbLine();
      this.nextOrbDistance = this.distance + 9 + this.rng() * 7;
    }

    this.syncPlayerVisuals();
    this.updatePlayerAnimation(dt);
    this.updateCamera(dt);
    this.updateShards(dt);

    this.progressTimer += dt;
    if (this.progressTimer >= 0.1) {
      this.progressTimer = 0;
      this.reportProgress();
    }
  }

  private updatePlayerAnimation(dt: number): void {
    this.playerCore.rotation.y += dt * 1.4;
    this.playerCore.rotation.x += dt * 0.6;
    for (let i = 0; i < this.playerRings.length; i++) {
      const ring = this.playerRings[i];
      ring.rotation.z += dt * (i === 0 ? 2.7 : -1.9);
    }
    const pulse = 1 + Math.sin(this.elapsed * 7) * 0.045;
    this.playerTrail.scale.set(pulse, 1, pulse);
  }

  private updateCamera(dt: number): void {
    const pos = this.playerBody.translation();
    const targetX = pos.x * 0.34;
    const targetY = 4.75 + Math.max(0, pos.y - PLAYER_RADIUS) * 0.12;
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const strength = (this.shakeTime / 0.28) * 0.18;
      shakeX = (this.rng() - 0.5) * strength;
      shakeY = (this.rng() - 0.5) * strength;
    }
    const lerp = 1 - Math.exp(-dt * 5.4);
    this.camera.position.x += (targetX - this.camera.position.x) * lerp + shakeX;
    this.camera.position.y += (targetY - this.camera.position.y) * lerp + shakeY;
    this.camera.position.z = 8.7;
    this.camera.lookAt(pos.x * 0.18, 1.25, -10);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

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
    this.roadTexture?.dispose();
    this.skyTexture?.dispose();
    this.horizonTexture?.dispose();
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

export async function createCircuitoNeon(options: CreateOptions): Promise<CircuitoGame | null> {
  await ensureRapier();
  if (options.isCancelled()) return null;
  return new CircuitoNeonEngine(options);
}
