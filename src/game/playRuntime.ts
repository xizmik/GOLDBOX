import * as THREE from "three";
import * as Blockly from "blockly";
import "blockly/blocks";
import RAPIER from "@dimforge/rapier3d-compat";
import type {
  Collider,
  ColliderDesc,
  EventQueue,
  KinematicCharacterController,
  RigidBody,
  Vector,
  World
} from "@dimforge/rapier3d-compat";
import { createGeometry, createMaterial } from "../engine";
import { buildCharacterModel, type CharacterModel } from "./character";
import { BlockProgram, type GameHost, type NpcRuntimeApi, type PlayerRuntimeApi, type RuntimeObjectInfo } from "./blockInterpreter";
import { GameAudio } from "./audio";
import { collectSerializedDropdownValues, registerGoldboxBlocks, resetBlockOptionsProviders, setBlockOptionsProviders } from "../blocks";
import type {
  DialogueTree,
  GameProject,
  NpcConfig,
  SceneObject,
  SceneObjectType,
  UiElement,
  Vec3
} from "./types";
import { uid } from "./defaults";

export interface HudState {
  health: number;
  maxHealth: number;
  counters: Record<string, number>;
  prompt: string | null;
  cameraMode: "third" | "first";
}

export interface DialogueState {
  npcName: string;
  nodeId: string;
  text: string;
  options: { id: string; label: string }[];
}

export interface PlayCallbacks {
  onHud: (hud: HudState) => void;
  onUi: (elements: UiElement[]) => void;
  onDialogue: (dialogue: DialogueState | null) => void;
  onToast: (message: string) => void;
  onError: (message: string) => void;
  onFinished: (reason: string) => void;
}

interface ObjectRuntime {
  data: SceneObject;
  mesh: THREE.Mesh;
  body: RigidBody | null;
  collider: Collider | null;
}

interface ZoneRuntime {
  id: string;
  name: string;
  position: Vec3;
  size: Vec3;
  once: boolean;
  inside: boolean;
  used: boolean;
}

const PLAYER_RADIUS = 0.35;
const PLAYER_HALF = 0.5;
const PLAYER_CENTER = PLAYER_HALF + PLAYER_RADIUS;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerpAngle = (from: number, to: number, t: number) => {
  let delta = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return from + delta * t;
};
const vec = (value: Vec3): Vector => ({ x: value[0], y: value[1], z: value[2] });
const parseVec = (value: unknown): Vec3 => {
  if (Array.isArray(value) && value.length >= 3) return [Number(value[0]) || 0, Number(value[1]) || 0, Number(value[2]) || 0];
  if (typeof value === "string") {
    const parts = value.split(/[,;\s]+/).filter(Boolean).map(Number);
    if (parts.length >= 3) return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
  }
  return [0, 0, 0];
};

class NpcInstance implements NpcRuntimeApi {
  group: THREE.Group;
  model: CharacterModel;
  config: NpcConfig;
  position: Vec3;
  facing: number;
  routeIndex = 0;
  moving = false;
  manualAnimation: string | null = null;
  manualTimer = 0;
  private runtime: PlayRuntime;

  constructor(runtime: PlayRuntime, config: NpcConfig) {
    this.runtime = runtime;
    this.config = config;
    this.position = [...config.position] as Vec3;
    this.facing = config.rotationY;
    this.model = buildCharacterModel(config.appearance);
    this.group = this.model.group;
    this.group.scale.setScalar(config.scale);
    this.group.position.set(...this.position);
    this.group.rotation.y = this.facing;
  }

  get id() { return this.config.id; }
  get name() { return this.config.name; }

  update(dt: number, playerPosition: Vec3 | null) {
    const behavior = this.config.behavior;
    let target: Vec3 | null = null;
    let moving = false;

    if (this.manualTimer > 0) this.manualTimer -= dt;
    else this.manualAnimation = null;

    if (behavior === "patrol" && this.config.waypoints.length) {
      const waypoint = this.config.waypoints[this.routeIndex % this.config.waypoints.length];
      target = waypoint;
      const dx = waypoint[0] - this.position[0];
      const dz = waypoint[2] - this.position[2];
      if (Math.hypot(dx, dz) < 0.25) this.routeIndex = (this.routeIndex + 1) % this.config.waypoints.length;
    } else if (behavior === "follow" && playerPosition) {
      const dx = playerPosition[0] - this.position[0];
      const dz = playerPosition[2] - this.position[2];
      if (Math.hypot(dx, dz) > 2.4) target = playerPosition;
    }

    if (target) {
      const dx = target[0] - this.position[0];
      const dz = target[2] - this.position[2];
      const length = Math.hypot(dx, dz);
      if (length > 0.05) {
        const step = Math.min(length, this.config.speed * dt);
        this.position[0] += (dx / length) * step;
        this.position[2] += (dz / length) * step;
        this.facing = lerpAngle(this.facing, Math.atan2(dx, dz), Math.min(1, dt * 8));
        moving = true;
      }
    }

    if (this.config.lookAtPlayer && playerPosition) {
      const dx = playerPosition[0] - this.position[0];
      const dz = playerPosition[2] - this.position[2];
      const distance = Math.hypot(dx, dz);
      if (distance < 8 && (behavior === "idle" || behavior === "guard" || !moving)) {
        this.facing = lerpAngle(this.facing, Math.atan2(dx, dz), Math.min(1, dt * 6));
      }
    }

    this.moving = moving;
    this.group.position.set(this.position[0], this.position[1], this.position[2]);
    this.group.rotation.y = this.facing;
    this.model.update({
      moving: this.manualAnimation === "walk" || moving,
      running: false,
      onGround: this.manualAnimation !== "jump",
      speed: this.config.speed,
      dt
    });
    this.model.setManualAnimation?.(this.manualAnimation);
  }

  moveTo(position: Vec3) {
    this.position = [...position] as Vec3;
    this.config.position = [...position] as Vec3;
    this.group.position.set(...this.position);
  }

  setRoute(points: Vec3[]) {
    this.config.waypoints = points.map((point) => [...point] as Vec3);
    this.routeIndex = 0;
    this.config.behavior = points.length ? "patrol" : "idle";
  }

  setBehavior(behavior: string) {
    if (behavior === "idle" || behavior === "patrol" || behavior === "follow" || behavior === "guard") {
      this.config.behavior = behavior;
    }
  }

  talk(dialogueId?: string) {
    this.runtime.startDialogue(this.name, dialogueId ?? this.config.dialogueId ?? undefined);
  }

  animate(animation: string) {
    this.manualAnimation = animation === "idle" ? null : animation;
    this.manualTimer = animation === "idle" ? 0 : 1.6;
  }

  lookAtPlayer() {
    const player = this.runtime.getPlayerPosition();
    if (!player) return;
    this.facing = Math.atan2(player[0] - this.position[0], player[2] - this.position[2]);
    this.group.rotation.y = this.facing;
  }

  setSpeed(speed: number) {
    this.config.speed = clamp(speed, 0.1, 20);
  }

  dispose() {
    this.model.dispose();
  }
}

export class PlayRuntime implements GameHost {
  workspace: Blockly.Workspace;
  program: BlockProgram;
  private project: GameProject;
  private container: HTMLElement;
  private callbacks: PlayCallbacks;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private clock = new THREE.Clock();
  private world: World | null = null;
  private eventQueue: EventQueue | null = null;
  private controller: KinematicCharacterController | null = null;
  private playerBody: RigidBody | null = null;
  private playerCollider: Collider | null = null;
  private objects = new Map<string, ObjectRuntime>();
  private colliderOwners = new Map<number, string>();
  private npcs = new Map<string, NpcInstance>();
  private zones: ZoneRuntime[] = [];
  private ui = new Map<string, UiElement>();
  private counters: Record<string, number> = {};
  private audio = new GameAudio();
  private playerModel: CharacterModel | null = null;
  private playerPosition: Vec3 = [0, 1, 4];
  private playerVelocityY = 0;
  private playerOnGround = false;
  private playerFacing = 0;
  private playerHealth = 100;
  private playerMaxHealth = 100;
  private walkSpeed = 4;
  private runSpeed = 7.5;
  private jumpHeight = 1.6;
  private gravity = -20;
  private cameraMode: "third" | "first" = "third";
  private yaw = 0;
  private pitch = 0.32;
  private distance = 6;
  private keys = new Set<string>();
  private jumpBuffer = 0;
  private coyoteTime = 0;
  private paused = false;
  private disposed = false;
  private focusedObjectId: string | null = null;
  private playerTouching = new Set<string>();
  private promptNpc: NpcInstance | null = null;
  private hudTimer = 0;
  private dialogue: { tree: DialogueTree; nodeId: string; npcName: string } | null = null;
  private frame = 0;
  private resizeObserver: ResizeObserver | null = null;
  private dragging = false;
  private lastPointer = { x: 0, y: 0 };
  private sun: THREE.DirectionalLight | null = null;
  private hemi: THREE.HemisphereLight | null = null;
  private grid: THREE.GridHelper | null = null;
  private ready = false;

  constructor(project: GameProject, container: HTMLElement, callbacks: PlayCallbacks) {
    this.project = project;
    this.container = container;
    this.callbacks = callbacks;
    this.camera = new THREE.PerspectiveCamera(62, container.clientWidth / Math.max(container.clientHeight, 1), 0.1, 400);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.workspace = new Blockly.Workspace();
    this.program = new BlockProgram(this, this.workspace);
  }

  async start() {
    await RAPIER.init();
    if (this.disposed) return;

    const settings = this.project.settings;
    this.gravity = settings.gravity;
    this.walkSpeed = this.project.player.walkSpeed;
    this.runSpeed = this.project.player.runSpeed;
    this.jumpHeight = this.project.player.jumpHeight;
    this.playerHealth = this.project.player.health;
    this.playerMaxHealth = this.project.player.health;
    this.cameraMode = settings.cameraMode;
    this.distance = settings.cameraDistance;
    this.playerPosition = [...(this.project.player.spawn ?? settings.spawnPoint)] as Vec3;
    this.yaw = Math.atan2(this.playerPosition[0] - 0, this.playerPosition[2] - 0);
    this.pitch = 0.32;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.container.clientWidth, Math.max(this.container.clientHeight, 1));
    this.renderer.shadowMap.enabled = settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(settings.background);
    this.scene.fog = new THREE.Fog(settings.background, 30, 90);
    this.hemi = new THREE.HemisphereLight(0xdfe6f0, 0x2c2a26, settings.ambientIntensity);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, settings.sunIntensity);
    this.sun.position.set(8, 16, 10);
    this.sun.castShadow = settings.shadows;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -40;
    this.sun.shadow.camera.right = 40;
    this.sun.shadow.camera.top = 40;
    this.sun.shadow.camera.bottom = -40;
    this.scene.add(this.sun);
    if (settings.showGrid) {
      this.grid = new THREE.GridHelper(80, 80, 0x6f5c33, 0x2a2a2a);
      this.grid.position.y = -0.53;
      this.scene.add(this.grid);
    }

    this.world = new RAPIER.World(vec([0, this.gravity, 0]));
    this.world.timestep = 1 / 60;
    this.eventQueue = new RAPIER.EventQueue(true);

    for (const object of this.project.objects) {
      this.addObjectRuntime(object);
    }

    if (this.project.player.enabled) {
      this.playerModel = buildCharacterModel(this.project.player.appearance);
      this.playerModel.group.position.set(...this.playerPosition);
      this.scene.add(this.playerModel.group);

      const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        this.playerPosition[0],
        this.playerPosition[1] + PLAYER_CENTER,
        this.playerPosition[2]
      );
      this.playerBody = this.world.createRigidBody(bodyDesc);
      const colliderDesc = RAPIER.ColliderDesc.capsule(PLAYER_HALF, PLAYER_RADIUS)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setFriction(0.2);
      this.playerCollider = this.world.createCollider(colliderDesc, this.playerBody);
      this.colliderOwners.set(this.playerCollider.handle, "player");

      this.controller = this.world.createCharacterController(0.02);
      this.controller.enableAutostep(0.4, 0.2, true);
      this.controller.enableSnapToGround(0.5);
      this.controller.setApplyImpulsesToDynamicBodies(true);
      this.controller.setCharacterMass(80);
    }

    for (const npc of this.project.npcs) {
      this.npcs.set(npc.id, new NpcInstance(this, npc));
      this.scene.add(this.npcs.get(npc.id)!.group);
    }

    for (const trigger of this.project.triggers) {
      this.zones.push({
        id: trigger.id,
        name: trigger.name,
        position: [...trigger.position] as Vec3,
        size: [...trigger.size] as Vec3,
        once: trigger.once,
        inside: false,
        used: false
      });
    }

    for (const element of this.project.ui) {
      this.ui.set(element.id, { ...element });
    }
    this.emitUi();

    registerGoldboxBlocks();
    const blockExtras = collectSerializedDropdownValues(this.project.blocks);
    const withExtras = (options: [string, string][]) => {
      for (const value of blockExtras) {
        if (!options.some((option) => option[1] === value)) options.push([value, value]);
      }
      return options;
    };
    setBlockOptionsProviders({
      objects: () => withExtras([
        ["Выбранный объект", "selected"],
        ["Все объекты", "all"],
        ...Array.from(this.objects.values()).map((object) => [object.data.name, object.data.id] as [string, string])
      ]),
      npcs: () => withExtras([
        ["Любой NPC", "any"],
        ...Array.from(this.npcs.values()).map((npc) => [npc.name, npc.id] as [string, string])
      ]),
      zones: () => withExtras([
        ["Любая область", "any"],
        ...this.zones.map((zone) => [zone.name, zone.id] as [string, string])
      ]),
      dialogues: () => withExtras([
        ["Не выбран", ""],
        ...Object.values(this.project.dialogues).map((tree) => [tree.id, tree.id] as [string, string])
      ])
    });

    if (this.project.blocks) {
      try {
        Blockly.serialization.workspaces.load(this.project.blocks as { [key: string]: unknown }, this.workspace);
      } catch (error) {
        this.callbacks.onError(`Не удалось загрузить визуальные блоки: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    this.attachEvents();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
    this.emitHud(true);

    this.ready = true;
    this.loop();
    void this.program.start();
    this.callbacks.onToast("Игра запущена. WASD — движение, Space — прыжок, E — взаимодействие.");

    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug")) {
      (window as unknown as Record<string, unknown>).__goldbox = {
        teleport: (x: number, y: number, z: number) => this.teleportPlayer([x, y, z]),
        state: () => ({
          player: [...this.playerPosition],
          npcs: Array.from(this.npcs.values()).map((npc) => ({ name: npc.name, x: npc.position[0], z: npc.position[2] })),
          counters: { ...this.counters },
          ui: Array.from(this.ui.keys()),
          objects: this.project.objects.map((object) => ({ name: object.name, position: [...object.position] })),
          zones: this.zones.map((zone) => ({ name: zone.name, position: [...zone.position], size: [...zone.size] })),
          dialogue: this.dialogue?.tree.id ?? null,
          prompt: this.promptNpc?.name ?? null
        }),
        startDialogue: (npc: string, dialogue?: string) => this.startDialogue(npc, dialogue),
        press: (key: string) => window.dispatchEvent(new KeyboardEvent("keydown", { key })),
        dispose: () => this.dispose()
      };
    }
  }

  private resize() {
    const width = this.container.clientWidth;
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private attachEvents() {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (this.paused || this.disposed) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) event.preventDefault();
    if (!this.keys.has(key)) {
      if (key === "v") {
        this.cameraMode = this.cameraMode === "third" ? "first" : "third";
        this.emitHud(true);
      }
      if (key === "e" && !this.dialogue) void this.interact();
      if (key === " ") this.jumpBuffer = 0.16;
      void this.program.triggerKey(key);
    }
    this.keys.add(key);
  };

  private onKeyUp = (event: KeyboardEvent) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    this.keys.delete(key);
  };

  private onBlur = () => this.keys.clear();

  private onPointerDown = (event: PointerEvent) => {
    this.dragging = true;
    this.lastPointer = { x: event.clientX, y: event.clientY };
  };

  private onPointerMove = (event: PointerEvent) => {
    if (!this.dragging || this.paused) return;
    const dx = event.clientX - this.lastPointer.x;
    const dy = event.clientY - this.lastPointer.y;
    this.lastPointer = { x: event.clientX, y: event.clientY };
    this.yaw -= dx * 0.005;
    this.pitch = clamp(this.pitch + dy * 0.004, -0.25, 1.15);
  };

  private onPointerUp = () => {
    this.dragging = false;
  };

  private onWheel = (event: WheelEvent) => {
    if (this.paused) return;
    event.preventDefault();
    this.distance = clamp(this.distance + event.deltaY * 0.01, 2.2, 16);
  };

  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) this.keys.clear();
  }

  private loop = () => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (!this.paused) this.update(dt);
    this.render();
  };

  private update(dt: number) {
    if (!this.world) return;
    this.updatePlayer(dt);
    for (const npc of this.npcs.values()) npc.update(dt, this.playerPosition);
    this.world.step(this.eventQueue ?? undefined);
    this.processCollisions();
    this.syncDynamicObjects();
    this.updateZones();
    this.updateFocus();
    this.updatePrompt();
    this.updateCamera();
    this.hudTimer += dt;
    if (this.hudTimer > 0.12) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updatePlayer(dt: number) {
    if (!this.playerBody || !this.controller || !this.playerCollider) return;
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    const inputZ = (this.keys.has("w") || this.keys.has("ArrowUp") ? 1 : 0) - (this.keys.has("s") || this.keys.has("ArrowDown") ? 1 : 0);
    const inputX = (this.keys.has("d") || this.keys.has("ArrowRight") ? 1 : 0) - (this.keys.has("a") || this.keys.has("ArrowLeft") ? 1 : 0);
    const direction = new THREE.Vector3().addScaledVector(forward, inputZ).addScaledVector(right, inputX);
    const moving = direction.lengthSq() > 0.001;
    if (moving) direction.normalize();

    const running = this.keys.has("Shift") && moving;
    const speed = running ? this.runSpeed : this.walkSpeed;

    this.playerVelocityY += this.gravity * dt;
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.coyoteTime = this.playerOnGround ? 0.1 : Math.max(0, this.coyoteTime - dt);
    if (this.jumpBuffer > 0 && (this.playerOnGround || this.coyoteTime > 0)) {
      this.playerVelocityY = Math.sqrt(2 * Math.abs(this.gravity) * this.jumpHeight);
      this.playerOnGround = false;
      this.jumpBuffer = 0;
      this.coyoteTime = 0;
      this.audio.play("jump", 0.5);
    }
    this.playerVelocityY = Math.max(this.playerVelocityY, -45);

    const desired = {
      x: direction.x * speed * dt,
      y: this.playerVelocityY * dt,
      z: direction.z * speed * dt
    };

    this.controller.computeColliderMovement(this.playerCollider, desired);
    const corrected = this.controller.computedMovement();
    const translation = this.playerBody.translation();
    const next = {
      x: translation.x + corrected.x,
      y: translation.y + corrected.y,
      z: translation.z + corrected.z
    };
    this.playerBody.setNextKinematicTranslation(next);
    this.playerOnGround = this.controller.computedGrounded();
    if (this.playerOnGround && this.playerVelocityY < 0) this.playerVelocityY = 0;

    const feet: Vec3 = [next.x, next.y - PLAYER_CENTER, next.z];
    this.playerPosition = feet;

    if (moving) {
      const targetFacing = Math.atan2(direction.x, direction.z);
      this.playerFacing = lerpAngle(this.playerFacing, targetFacing, Math.min(1, dt * 12));
    }

    if (this.playerModel) {
      this.playerModel.group.position.set(feet[0], feet[1], feet[2]);
      this.playerModel.group.rotation.y = this.playerFacing;
      this.playerModel.group.visible = this.cameraMode === "third";
      this.playerModel.update({
        moving,
        running,
        onGround: this.playerOnGround,
        speed,
        dt
      });
    }

    if (feet[1] < -25) this.respawn();
  }

  private updateCamera() {
    const feet = this.playerPosition;
    if (this.cameraMode === "first") {
      const eye = new THREE.Vector3(feet[0], feet[1] + (this.playerModel?.headHeight ?? 1.7), feet[2]);
      const direction = new THREE.Vector3(
        -Math.sin(this.yaw) * Math.cos(this.pitch),
        -Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch)
      );
      this.camera.position.copy(eye);
      this.camera.lookAt(eye.clone().add(direction));
      return;
    }
    const target = new THREE.Vector3(feet[0], feet[1] + 1.35, feet[2]);
    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch) + 0.35,
      Math.cos(this.yaw) * Math.cos(this.pitch)
    ).multiplyScalar(this.distance);
    const position = target.clone().add(offset);
    if (position.y < feet[1] + 0.4) position.y = feet[1] + 0.4;
    this.camera.position.copy(position);
    this.camera.lookAt(target);
  }

  private render() {
    this.renderer.render(this.scene, this.camera);
  }

  private processCollisions() {
    if (!this.eventQueue) return;
    this.eventQueue.drainCollisionEvents((h1, h2, started) => {
      const ownerA = this.colliderOwners.get(h1);
      const ownerB = this.colliderOwners.get(h2);
      const pair = (player: string | undefined, other: string | undefined) => {
        if (player !== "player" || !other || other === "player") return;
        if (started) {
          this.playerTouching.add(other);
          void this.program.triggerCollision(other);
        } else {
          this.playerTouching.delete(other);
        }
      };
      pair(ownerA, ownerB);
      pair(ownerB, ownerA);
    });
  }

  private syncDynamicObjects() {
    for (const object of this.objects.values()) {
      if (!object.body || object.data.physics !== "dynamic") continue;
      const translation = object.body.translation();
      const rotation = object.body.rotation();
      object.data.position = [translation.x, translation.y, translation.z];
      object.mesh.position.set(translation.x, translation.y, translation.z);
      object.mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
      const euler = new THREE.Euler().setFromQuaternion(object.mesh.quaternion, "XYZ");
      object.data.rotation = [euler.x, euler.y, euler.z];
      if (translation.y < -40) {
        object.body.setTranslation({ x: object.data.position[0], y: 8, z: object.data.position[2] }, true);
        object.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
    }
  }

  private updateZones() {
    const player = this.playerPosition;
    for (const zone of this.zones) {
      const [x, y, z] = zone.position;
      const [sx, sy, sz] = zone.size;
      const inside =
        player[0] >= x - sx / 2 && player[0] <= x + sx / 2 &&
        player[2] >= z - sz / 2 && player[2] <= z + sz / 2 &&
        player[1] + 1.8 >= y - sy / 2 && player[1] <= y + sy / 2;
      if (inside && !zone.inside) {
        zone.inside = true;
        if (!(zone.once && zone.used)) {
          zone.used = true;
          void this.program.triggerArea(zone.id, true);
        }
      } else if (!inside && zone.inside) {
        zone.inside = false;
        if (!zone.once) void this.program.triggerArea(zone.id, false);
      }
    }
  }

  private updateFocus() {
    let nearest: { id: string; distance: number } | null = null;
    for (const object of this.objects.values()) {
      if (object.data.type === "floor") continue;
      const distance = Math.hypot(
        object.data.position[0] - this.playerPosition[0],
        object.data.position[1] - this.playerPosition[1],
        object.data.position[2] - this.playerPosition[2]
      );
      if (distance < 4 && (!nearest || distance < nearest.distance)) nearest = { id: object.data.id, distance };
    }
    this.focusedObjectId = nearest?.id ?? null;
  }

  private updatePrompt() {
    let nearest: NpcInstance | null = null;
    let nearestDistance = Infinity;
    for (const npc of this.npcs.values()) {
      const distance = Math.hypot(npc.position[0] - this.playerPosition[0], npc.position[2] - this.playerPosition[2]);
      if (distance <= npc.config.interactionRange && distance < nearestDistance) {
        nearest = npc;
        nearestDistance = distance;
      }
    }
    if (nearest !== this.promptNpc) {
      this.promptNpc = nearest;
      this.emitHud(true);
    }
  }

  private async interact() {
    const npc = this.promptNpc;
    if (!npc) return;
    if (npc.config.dialogueId && !this.dialogue) this.startDialogue(npc.name, npc.config.dialogueId);
    await this.program.triggerInteract(npc.name);
  }

  private emitHud(force = false) {
    if (!force && !this.ready) return;
    this.callbacks.onHud({
      health: Math.round(this.playerHealth),
      maxHealth: this.playerMaxHealth,
      counters: { ...this.counters },
      prompt: this.dialogue ? null : this.promptNpc ? `E — ${this.promptNpc.config.dialogueId ? "поговорить" : "взаимодействовать"}: ${this.promptNpc.name}` : null,
      cameraMode: this.cameraMode
    });
  }

  private emitUi() {
    this.callbacks.onUi(Array.from(this.ui.values()).map((element) => ({ ...element })));
  }

  getPlayerPosition(): Vec3 | null {
    return this.project.player.enabled ? [...this.playerPosition] as Vec3 : null;
  }

  respawn() {
    this.playerHealth = this.playerMaxHealth;
    this.teleportPlayer(this.project.player.spawn);
    this.emitHud(true);
    this.callbacks.onToast("Возврат в точку появления");
  }

  teleportPlayer(position: Vec3) {
    this.playerPosition = [...position] as Vec3;
    this.playerVelocityY = 0;
    this.playerBody?.setTranslation(
      { x: this.playerPosition[0], y: this.playerPosition[1] + PLAYER_CENTER, z: this.playerPosition[2] },
      true
    );
    this.playerBody?.setNextKinematicTranslation({
      x: this.playerPosition[0],
      y: this.playerPosition[1] + PLAYER_CENTER,
      z: this.playerPosition[2]
    });
  }

  // ── Dialogue ────────────────────────────────────────────────────────────
  startDialogue(npcName: string, dialogueId?: string) {
    const npc = Array.from(this.npcs.values()).find((item) => item.name === npcName || item.id === npcName);
    const id = dialogueId || npc?.config.dialogueId || undefined;
    const tree = id ? this.project.dialogues[id] : undefined;
    if (!tree) {
      this.callbacks.onToast(`Диалог не найден${id ? `: ${id}` : ""}`);
      return;
    }
    const startNode = tree.nodes[tree.start];
    if (!startNode) return;
    this.dialogue = { tree, nodeId: tree.start, npcName: npc?.name ?? npcName };
    this.emitDialogue();
    this.emitHud(true);
  }

  chooseDialogueOption(optionId: string) {
    if (!this.dialogue) return;
    if (optionId === "__close") {
      this.closeDialogue();
      return;
    }
    const node = this.dialogue.tree.nodes[this.dialogue.nodeId];
    const option = node?.options.find((item) => item.id === optionId);
    if (!option) return;
    this.program.setAnswer(option.label);
    for (const action of option.actions) {
      switch (action.type) {
        case "message":
          if (action.value !== undefined) this.callbacks.onToast(String(action.value));
          break;
        case "counter": {
          const name = action.name || "score";
          const delta = action.delta ?? (typeof action.value === "number" ? action.value : 1);
          this.program.addCounter(name, delta);
          break;
        }
        case "setVariable":
          if (action.name) this.program.setVariableValue(action.name, action.value ?? "");
          break;
        case "sound":
          this.audio.play(action.sound || "beep", 0.7);
          break;
        case "startDialogue":
          if (action.name) this.startDialogue(action.name);
          return;
        case "close":
          this.closeDialogue();
          return;
        case "endGame":
          this.callbacks.onFinished("Игра завершена");
          return;
        default:
          break;
      }
    }
    if (option.next && this.dialogue?.tree.nodes[option.next]) {
      this.dialogue.nodeId = option.next;
      this.emitDialogue();
    } else {
      this.closeDialogue();
    }
  }

  closeDialogue() {
    this.dialogue = null;
    this.callbacks.onDialogue(null);
    this.emitHud(true);
  }

  private emitDialogue() {
    if (!this.dialogue) {
      this.callbacks.onDialogue(null);
      return;
    }
    const node = this.dialogue.tree.nodes[this.dialogue.nodeId];
    if (!node) {
      this.closeDialogue();
      return;
    }
    this.callbacks.onDialogue({
      npcName: node.speaker || this.dialogue.npcName,
      nodeId: node.id,
      text: node.text,
      options: node.options.length ? node.options.map((option) => ({ id: option.id, label: option.label })) : [{ id: "__close", label: "Закрыть" }]
    });
  }

  // ── GameHost: objects ───────────────────────────────────────────────────
  getObjects(): RuntimeObjectInfo[] {
    return Array.from(this.objects.values()).map((object) => ({
      id: object.data.id,
      name: object.data.name,
      type: object.data.type,
      position: [...object.data.position] as Vec3,
      rotation: [...object.data.rotation] as Vec3,
      scale: [...object.data.scale] as Vec3,
      color: object.data.color
    }));
  }

  getSelectedId(): string | null {
    return this.focusedObjectId;
  }

  resolveTargets(target: string): RuntimeObjectInfo[] {
    const all = this.getObjects();
    if (target === "all") return all.filter((object) => object.type !== "floor");
    if (target === "selected" || !target) {
      const focused = this.focusedObjectId ? all.find((object) => object.id === this.focusedObjectId) : null;
      return focused ? [focused] : [];
    }
    const byId = all.find((object) => object.id === target);
    if (byId) return [byId];
    return all.filter((object) => object.name === target);
  }

  private addObjectRuntime(object: SceneObject) {
    const mesh = new THREE.Mesh(createGeometry(object.type), createMaterial(object.color));
    mesh.position.set(...object.position);
    mesh.rotation.set(...object.rotation);
    mesh.scale.set(...object.scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = object.visible !== false;
    this.scene.add(mesh);
    const runtime: ObjectRuntime = { data: object, mesh, body: null, collider: null };
    this.objects.set(object.id, runtime);
    this.ensureBody(runtime);
  }

  private colliderDescFor(object: SceneObject): ColliderDesc {
    const [sx, sy, sz] = object.scale;
    switch (object.type) {
      case "sphere":
        return RAPIER.ColliderDesc.ball(0.5 * Math.max(sx, sy, sz));
      case "cylinder":
        return RAPIER.ColliderDesc.cylinder(0.5 * sy, 0.5 * Math.max(sx, sz));
      case "cone":
        return RAPIER.ColliderDesc.cone(0.5 * sy, 0.55 * Math.max(sx, sz));
      case "torus":
        return RAPIER.ColliderDesc.cuboid(0.58 * sx, 0.16 * sy, 0.58 * sz);
      case "floor":
        return RAPIER.ColliderDesc.cuboid(6 * sx, 0.1 * sy, 6 * sz);
      default:
        return RAPIER.ColliderDesc.cuboid(0.5 * sx, 0.5 * sy, 0.5 * sz);
    }
  }

  private ensureBody(runtime: ObjectRuntime) {
    if (!this.world) return;
    if (runtime.body) {
      this.world.removeRigidBody(runtime.body);
      runtime.body = null;
      runtime.collider = null;
    }
    const mode = runtime.data.physics ?? "static";
    if (mode === "none") return;
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(...runtime.data.rotation));
    const desc = (mode === "dynamic" ? RAPIER.RigidBodyDesc.dynamic() : RAPIER.RigidBodyDesc.fixed())
      .setTranslation(...runtime.data.position)
      .setRotation({ x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w });
    const body = this.world.createRigidBody(desc);
    const colliderDesc = this.colliderDescFor(runtime.data).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    if (mode === "dynamic") {
      colliderDesc.setMass(clamp(runtime.data.mass ?? 1, 0.05, 500)).setFriction(0.6).setRestitution(0.15);
    }
    const collider = this.world.createCollider(colliderDesc, body);
    runtime.body = body;
    runtime.collider = collider;
    this.colliderOwners.set(collider.handle, runtime.data.id);
  }

  moveObject(id: string, delta: Vec3) {
    const runtime = this.objects.get(id);
    if (!runtime) return;
    runtime.data.position = [
      runtime.data.position[0] + delta[0],
      runtime.data.position[1] + delta[1],
      runtime.data.position[2] + delta[2]
    ];
    runtime.mesh.position.set(...runtime.data.position);
    runtime.body?.setTranslation(vec(runtime.data.position), true);
  }

  rotateObject(id: string, axis: number, radians: number) {
    const runtime = this.objects.get(id);
    if (!runtime) return;
    const rotation = [...runtime.data.rotation] as Vec3;
    rotation[axis] += radians;
    runtime.data.rotation = rotation;
    runtime.mesh.rotation.set(...rotation);
    if (runtime.body) {
      const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation));
      runtime.body.setRotation({ x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w }, true);
    }
  }

  scaleObject(id: string, factor: number) {
    const runtime = this.objects.get(id);
    if (!runtime) return;
    runtime.data.scale = runtime.data.scale.map((value) => clamp(value * factor, 0.05, 100)) as Vec3;
    runtime.mesh.scale.set(...runtime.data.scale);
    this.ensureBody(runtime);
  }

  setObjectColor(id: string, color: string) {
    const runtime = this.objects.get(id);
    if (!runtime) return;
    runtime.data.color = color;
    (runtime.mesh.material as THREE.MeshStandardMaterial).color.set(color);
  }

  setObjectProperty(id: string, property: string, value: string) {
    const runtime = this.objects.get(id);
    if (!runtime) return;
    if (property === "name") {
      runtime.data.name = value || runtime.data.name;
      return;
    }
    if (property === "color") {
      this.setObjectColor(id, value);
      return;
    }
    const axis = property === "px" ? 0 : property === "py" ? 1 : property === "pz" ? 2 : -1;
    const parsed = Number(value);
    if (axis < 0 || Number.isNaN(parsed)) return;
    const position = [...runtime.data.position] as Vec3;
    (position as number[])[axis] = parsed;
    runtime.data.position = position;
    runtime.mesh.position.set(...position);
    runtime.body?.setTranslation(vec(position), true);
  }

  createObject(options: {
    type: SceneObjectType;
    name: string;
    position: Vec3;
    color?: string;
    physics?: "static" | "dynamic" | "none";
  }): string | null {
    if (this.objects.size > 400) {
      this.callbacks.onToast("Лимит объектов в игре: 400");
      return null;
    }
    const object: SceneObject = {
      id: uid(),
      type: options.type,
      name: options.name,
      position: [...options.position] as Vec3,
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      color: options.color || "#b58b3c",
      physics: options.physics || "static"
    };
    this.addObjectRuntime(object);
    return object.id;
  }

  removeObject(id: string) {
    const runtime = this.objects.get(id);
    if (!runtime || runtime.data.type === "floor") return;
    if (runtime.body) this.world?.removeRigidBody(runtime.body);
    this.scene.remove(runtime.mesh);
    runtime.mesh.geometry.dispose();
    (runtime.mesh.material as THREE.Material).dispose();
    this.objects.delete(id);
    if (this.focusedObjectId === id) this.focusedObjectId = null;
  }

  setObjectPhysics(id: string, enabled: boolean) {
    const runtime = this.objects.get(id);
    if (!runtime) return;
    runtime.data.physics = enabled ? "dynamic" : "none";
    this.ensureBody(runtime);
  }

  setObjectVisible(id: string, visible: boolean) {
    const runtime = this.objects.get(id);
    if (!runtime) return;
    runtime.data.visible = visible;
    runtime.mesh.visible = visible;
  }

  applyForce(id: string, force: Vec3) {
    const runtime = this.objects.get(id);
    if (!runtime?.body) return;
    runtime.body.applyImpulse(vec(force), true);
  }

  setObjectMass(id: string, mass: number) {
    const runtime = this.objects.get(id);
    if (!runtime?.collider) return;
    runtime.data.mass = clamp(mass, 0.05, 500);
    runtime.collider.setMass(runtime.data.mass);
  }

  getObjectVelocity(id: string): Vec3 {
    const runtime = this.objects.get(id);
    if (!runtime?.body) return [0, 0, 0];
    const velocity = runtime.body.linvel();
    return [velocity.x, velocity.y, velocity.z];
  }

  setGravity(gravity: number) {
    this.gravity = clamp(gravity, -60, 20);
    if (this.world) this.world.gravity = vec([0, this.gravity, 0]);
  }

  isTouching(a: string, b: string): boolean {
    const resolve = (value: string) => {
      if (value === "player") return "player";
      return this.resolveTargets(value)[0]?.id ?? null;
    };
    const first = resolve(a);
    const second = resolve(b);
    if (!first || !second) return false;
    if (first === "player" && second !== "player") return this.playerTouching.has(second) || this.nearPlayer(second);
    if (second === "player" && first !== "player") return this.playerTouching.has(first) || this.nearPlayer(first);
    const objectA = this.objects.get(first);
    const objectB = this.objects.get(second);
    if (!objectA || !objectB) return false;
    const radius = Math.max(...objectA.data.scale) * 0.55 + Math.max(...objectB.data.scale) * 0.55;
    return Math.hypot(
      objectA.data.position[0] - objectB.data.position[0],
      objectA.data.position[1] - objectB.data.position[1],
      objectA.data.position[2] - objectB.data.position[2]
    ) < radius;
  }

  private nearPlayer(id: string): boolean {
    const object = this.objects.get(id);
    if (!object) return false;
    const radius = Math.max(...object.data.scale) * 0.6 + 0.6;
    return Math.hypot(
      object.data.position[0] - this.playerPosition[0],
      object.data.position[1] - (this.playerPosition[1] + 0.9),
      object.data.position[2] - this.playerPosition[2]
    ) < radius;
  }

  // ── GameHost: player / npc ──────────────────────────────────────────────
  getPlayer(): PlayerRuntimeApi | null {
    if (!this.project.player.enabled) return null;
    return {
      getPosition: () => [...this.playerPosition] as Vec3,
      setPosition: (position) => {
        this.playerPosition = [...position] as Vec3;
        this.playerBody?.setTranslation(
          { x: position[0], y: position[1] + PLAYER_CENTER, z: position[2] },
          true
        );
      },
      move: (delta) => {
        this.playerPosition = [
          this.playerPosition[0] + delta[0],
          this.playerPosition[1] + delta[1],
          this.playerPosition[2] + delta[2]
        ];
        this.playerBody?.setTranslation(
          {
            x: this.playerPosition[0],
            y: this.playerPosition[1] + PLAYER_CENTER,
            z: this.playerPosition[2]
          },
          true
        );
      },
      jump: () => {
        if (this.playerOnGround) {
          this.playerVelocityY = Math.sqrt(2 * Math.abs(this.gravity) * this.jumpHeight);
          this.playerOnGround = false;
        }
      },
      setSpeed: (speed) => {
        this.walkSpeed = clamp(speed, 0.1, 40);
        this.runSpeed = Math.max(this.runSpeed, this.walkSpeed * 1.75);
      },
      face: (angle) => {
        this.playerFacing = angle;
      },
      getHealth: () => this.playerHealth,
      setHealth: (value) => {
        this.playerHealth = clamp(value, 0, this.playerMaxHealth);
        if (this.playerHealth <= 0) this.respawn();
        this.emitHud(true);
      },
      addHealth: (value) => {
        this.playerHealth = clamp(this.playerHealth + value, 0, this.playerMaxHealth);
        if (this.playerHealth <= 0) this.respawn();
        this.emitHud(true);
      },
      getState: () => ({
        onGround: this.playerOnGround,
        moving: this.keys.has("w") || this.keys.has("a") || this.keys.has("s") || this.keys.has("d"),
        running: this.keys.has("Shift"),
        speed: this.walkSpeed
      }),
      respawn: () => this.respawn()
    };
  }

  getNpc(name: string): NpcRuntimeApi | null {
    if (!name || name === "any") {
      const first = Array.from(this.npcs.values())[0];
      return first ?? null;
    }
    const byId = this.npcs.get(name);
    if (byId) return byId;
    return Array.from(this.npcs.values()).find((npc) => npc.name === name) ?? null;
  }

  getNpcs(): NpcRuntimeApi[] {
    return Array.from(this.npcs.values());
  }

  getLastAnswer(): string {
    return this.program.getAnswer();
  }

  // ── GameHost: ui / sound / misc ─────────────────────────────────────────
  uiSetText(id: string, text: string, x?: number, y?: number) {
    const resolved = text.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, name: string) => String(this.counters[name] ?? 0));
    const existing = this.ui.get(id);
    if (existing) {
      existing.text = resolved;
      if (x !== undefined && Number.isFinite(x)) existing.x = clamp(x, 0, 100);
      if (y !== undefined && Number.isFinite(y)) existing.y = clamp(y, 0, 100);
      existing.visible = true;
    } else {
      this.ui.set(id, {
        id,
        type: "text",
        text: resolved,
        x: x ?? 4,
        y: y ?? 8,
        color: "#eef0f7",
        background: "#111620cc",
        fontSize: 14,
        visible: true
      });
    }
    this.emitUi();
  }

  uiCreateButton(id: string, text: string, x?: number, y?: number) {
    const existing = this.ui.get(id);
    if (existing) {
      existing.type = "button";
      existing.text = text;
      existing.visible = true;
      if (x !== undefined) existing.x = clamp(x, 0, 100);
      if (y !== undefined) existing.y = clamp(y, 0, 100);
    } else {
      this.ui.set(id, {
        id,
        type: "button",
        text,
        x: x ?? 4,
        y: y ?? 20,
        color: "#17130b",
        background: "#b58b3c",
        fontSize: 14,
        visible: true
      });
    }
    this.emitUi();
  }

  uiSetVisible(id: string, visible: boolean) {
    const element = this.ui.get(id);
    if (!element) return;
    element.visible = visible;
    this.emitUi();
  }

  uiRemove(id: string) {
    if (this.ui.delete(id)) this.emitUi();
  }

  updateCounter(name: string, value: number) {
    this.counters[name] = value;
    this.emitHud(true);
  }

  playSound(name: string, volume: number) {
    this.audio.play(name, volume);
  }

  playMusic(name: string) {
    this.audio.playMusic(name);
  }

  stopMusic() {
    this.audio.stopMusic();
  }

  setVolume(volume: number) {
    this.audio.setVolume(volume);
  }

  log(message: string) {
    this.callbacks.onToast(message);
  }

  emitMessage(name: string) {
    void this.program.triggerMessage(name);
  }

  emitVariableChange(name: string, _value: unknown) {
    void this.program.triggerVariableChange(name);
  }

  pressButton(id: string) {
    this.audio.play("click", 0.4);
    void this.program.triggerButton(id);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.program.stop();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.removeEventListener("wheel", this.onWheel);
    this.resizeObserver?.disconnect();
    this.audio.dispose();
    this.workspace.dispose();
    resetBlockOptionsProviders();
    for (const npc of this.npcs.values()) npc.dispose();
    this.npcs.clear();
    for (const object of this.objects.values()) {
      object.mesh.geometry.dispose();
      (object.mesh.material as THREE.Material).dispose();
    }
    this.objects.clear();
    this.world?.free();
    this.world = null;
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.scene.clear();
  }
}
