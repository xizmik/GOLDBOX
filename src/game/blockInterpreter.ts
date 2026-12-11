import * as Blockly from "blockly";
import { BLOCK_TYPES } from "../blocks";
import type { SceneObjectType, Vec3 } from "./types";

export interface RuntimeObjectInfo {
  id: string;
  name: string;
  type: SceneObjectType;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  color: string;
}

export interface PlayerRuntimeApi {
  getPosition(): Vec3;
  setPosition(position: Vec3): void;
  move(delta: Vec3): void;
  jump(): void;
  setSpeed(speed: number): void;
  face(angleDeg: number): void;
  getHealth(): number;
  setHealth(value: number): void;
  addHealth(value: number): void;
  getState(): { onGround: boolean; moving: boolean; running: boolean; speed: number };
  respawn(): void;
}

export interface NpcRuntimeApi {
  id: string;
  name: string;
  moveTo(position: Vec3): void;
  setRoute(points: Vec3[]): void;
  setBehavior(behavior: string): void;
  talk(dialogueId?: string): void;
  animate(animation: string): void;
  lookAtPlayer(): void;
  setSpeed(speed: number): void;
}

export interface GameHost {
  workspace: Blockly.Workspace;
  getObjects(): RuntimeObjectInfo[];
  getSelectedId(): string | null;
  resolveTargets(target: string): RuntimeObjectInfo[];
  getPlayer(): PlayerRuntimeApi | null;
  getNpc(name: string): NpcRuntimeApi | null;
  getNpcs(): NpcRuntimeApi[];
  startDialogue(npcName: string, dialogueId?: string): void;
  getLastAnswer(): string;
  isTouching(a: string, b: string): boolean;
  moveObject(id: string, delta: Vec3): void;
  rotateObject(id: string, axis: number, radians: number): void;
  scaleObject(id: string, factor: number): void;
  setObjectColor(id: string, color: string): void;
  setObjectProperty(id: string, property: string, value: string): void;
  createObject(options: {
    type: SceneObjectType;
    name: string;
    position: Vec3;
    color?: string;
    physics?: "static" | "dynamic" | "none";
  }): string | null;
  removeObject(id: string): void;
  setObjectPhysics(id: string, enabled: boolean): void;
  setObjectVisible(id: string, visible: boolean): void;
  applyForce(id: string, force: Vec3): void;
  setObjectMass(id: string, mass: number): void;
  getObjectVelocity(id: string): Vec3;
  setGravity(gravity: number): void;
  uiSetText(id: string, text: string, x?: number, y?: number): void;
  uiCreateButton(id: string, text: string, x?: number, y?: number): void;
  uiSetVisible(id: string, visible: boolean): void;
  uiRemove(id: string): void;
  updateCounter(name: string, value: number): void;
  playSound(name: string, volume: number): void;
  playMusic(name: string): void;
  stopMusic(): void;
  setVolume(volume: number): void;
  log(message: string): void;
  emitVariableChange?(name: string, value: unknown): void;
  emitMessage?(name: string): void;
}

class StopSignal extends Error {}
class BreakSignal extends Error {}
class ReturnSignal extends Error {
  constructor(public value: unknown) {
    super("return");
  }
}

interface ExecContext {
  steps: number;
  loopDepth: number;
}

const asNumber = (value: unknown): number => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const asString = (value: unknown): string => (value === null || value === undefined ? "" : String(value));
const asBool = (value: unknown): boolean => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") return value.length > 0 && value !== "false";
  return Boolean(value);
};
const parseVec = (value: unknown): Vec3 => {
  if (Array.isArray(value) && value.length >= 3) {
    return [asNumber(value[0]), asNumber(value[1]), asNumber(value[2])];
  }
  if (typeof value === "string") {
    const parts = value.split(/[,;\s]+/).filter(Boolean).map(Number);
    if (parts.length >= 3) return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
  }
  return [0, 0, 0];
};

const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export class BlockProgram {
  private stopped = false;
  private runningThreads = new Set<Promise<void>>();
  private variables = new Map<string, unknown>();
  private lists = new Map<string, unknown[]>();
  private counters = new Map<string, number>();
  private scopes: Map<string, unknown>[] = [];
  private lastAnswer = "";

  constructor(private host: GameHost, private workspace: Blockly.Workspace) {}

  getVariables(): Record<string, unknown> {
    return Object.fromEntries(this.variables);
  }

  getCounters(): Record<string, number> {
    return Object.fromEntries(this.counters);
  }

  addCounter(name: string, delta: number) {
    const next = (this.counters.get(name) ?? 0) + delta;
    this.counters.set(name, next);
    this.host.updateCounter(name, next);
    this.host.emitVariableChange?.(name, next);
    void this.triggerVariableChange(name);
  }

  stop() {
    this.stopped = true;
  }

  async start(): Promise<void> {
    await this.runEvents(BLOCK_TYPES.onStart, () => true);
  }

  async triggerKey(key: string) {
    const normalized = key.length === 1 ? key.toLowerCase() : key;
    await this.runEvents(BLOCK_TYPES.onKey, (block) => asString(block.getFieldValue("KEY")).toLowerCase() === normalized);
  }

  async triggerCollision(objectId: string) {
    await this.runEvents(BLOCK_TYPES.onCollision, (block) => {
      const target = asString(block.getFieldValue("TARGET"));
      if (target === "all") return true;
      const ids = this.host.resolveTargets(target).map((o) => o.id);
      return ids.includes(objectId);
    });
  }

  async triggerInteract(npcName: string) {
    await this.runEvents(BLOCK_TYPES.onInteract, (block) => {
      const target = asString(block.getFieldValue("NPC"));
      return target === "any" || target === "" || target === npcName;
    });
  }

  async triggerArea(zoneId: string, entered: boolean) {
    await this.runEvents(entered ? BLOCK_TYPES.onAreaEnter : BLOCK_TYPES.onAreaExit, (block) => {
      const target = asString(block.getFieldValue("ZONE"));
      return target === "any" || target === "" || target === zoneId;
    });
  }

  async triggerSpawn(objectId: string) {
    await this.runEvents(BLOCK_TYPES.onSpawn, (block) => {
      const target = asString(block.getFieldValue("TARGET"));
      if (target === "all") return true;
      const ids = this.host.resolveTargets(target).map((o) => o.id);
      return ids.includes(objectId);
    });
  }

  async triggerMessage(name: string) {
    await this.runEvents(BLOCK_TYPES.onMessage, (block) => asString(block.getFieldValue("NAME")) === name);
  }

  async triggerVariableChange(name: string) {
    await this.runEvents(BLOCK_TYPES.onVariableChange, (block) => asString(block.getFieldValue("VAR")) === name);
  }

  async triggerButton(id: string) {
    await this.runEvents(BLOCK_TYPES.onButton, (block) => asString(block.getFieldValue("BUTTON")) === id);
  }

  private runEvents(type: string, matcher: (block: Blockly.Block) => boolean): Promise<void> {
    const blocks = this.workspace.getBlocksByType(type, false).filter(matcher);
    const tasks = blocks.map((block) => this.track(this.runChain(block.getNextBlock(), { steps: 0, loopDepth: 0 })));
    return Promise.all(tasks).then(() => undefined);
  }

  private track(task: Promise<void>): Promise<void> {
    const wrapped = task.catch((error) => {
      if (error instanceof StopSignal || error instanceof BreakSignal || error instanceof ReturnSignal) return;
      this.host.log(`Ошибка блока: ${error instanceof Error ? error.message : String(error)}`);
    }).finally(() => {
      this.runningThreads.delete(wrapped);
    });
    this.runningThreads.add(wrapped);
    return wrapped;
  }

  private async runChain(first: Blockly.Block | null, ctx: ExecContext): Promise<void> {
    let block = first;
    while (block && !this.stopped) {
      if (++ctx.steps > 200000) {
        this.host.log("Скрипт остановлен: слишком много шагов выполнения");
        return;
      }
      await this.execStatement(block, ctx);
      block = block.getNextBlock();
    }
  }

  private async execStatement(block: Blockly.Block, ctx: ExecContext): Promise<void> {
    const field = (name: string) => asString(block.getFieldValue(name));
    const targetIds = (name: string) => this.host.resolveTargets(field(name)).map((o) => o.id);

    switch (block.type) {
      case BLOCK_TYPES.wait: {
        const seconds = Math.max(0, Math.min(120, asNumber(field("SECONDS"))));
        if (seconds > 0) await this.delay(seconds * 1000);
        return;
      }
      case BLOCK_TYPES.repeatN: {
        const times = Math.max(0, Math.min(100000, Math.floor(asNumber(field("TIMES")))));
        const body = block.getInputTargetBlock("DO");
        ctx.loopDepth++;
        try {
          for (let i = 0; i < times && !this.stopped; i++) {
            try {
              await this.runChain(body, ctx);
            } catch (error) {
              if (error instanceof BreakSignal) break;
              throw error;
            }
            await this.delay(0);
          }
        } finally {
          ctx.loopDepth--;
        }
        return;
      }
      case BLOCK_TYPES.whileLoop: {
        const body = block.getInputTargetBlock("DO");
        ctx.loopDepth++;
        let iterations = 0;
        try {
          while (!this.stopped && asBool(this.evalValue(block.getInputTargetBlock("CONDITION")))) {
            if (++iterations > 100000) {
              this.host.log("Цикл остановлен: превышен лимит итераций");
              break;
            }
            try {
              await this.runChain(body, ctx);
            } catch (error) {
              if (error instanceof BreakSignal) break;
              throw error;
            }
            await this.delay(0);
          }
        } finally {
          ctx.loopDepth--;
        }
        return;
      }
      case BLOCK_TYPES.breakLoop: {
        if (ctx.loopDepth <= 0) return;
        throw new BreakSignal();
      }
      case BLOCK_TYPES.stop: {
        this.stopped = true;
        throw new StopSignal();
      }
      case BLOCK_TYPES.log: {
        this.host.log(field("TEXT"));
        return;
      }
      case "controls_if": {
        for (let index = 0; block.getInput(`IF${index}`); index++) {
          if (asBool(this.evalValue(block.getInputTargetBlock(`IF${index}`)))) {
            await this.runChain(block.getInputTargetBlock(`DO${index}`), ctx);
            return;
          }
        }
        if (block.getInput("ELSE")) await this.runChain(block.getInputTargetBlock("ELSE"), ctx);
        return;
      }
      case "procedures_defnoreturn":
      case "procedures_defreturn":
        return;
      case "procedures_callnoreturn":
      case "procedures_callreturn": {
        const value = await this.callProcedure(block, ctx);
        if (block.type === "procedures_callnoreturn") return;
        void value;
        return;
      }
      case "procedures_ifreturn": {
        if (asBool(this.evalValue(block.getInputTargetBlock("CONDITION")))) {
          const value = block.getInput("VALUE") ? this.evalValue(block.getInputTargetBlock("VALUE")) : undefined;
          throw new ReturnSignal(value);
        }
        return;
      }
      case "variables_set": {
        const variable = this.workspace.getVariableById(field("VAR"));
        const name = variable?.getName() ?? field("VAR");
        const value = this.evalValue(block.getInputTargetBlock("VALUE"));
        this.setVariable(name, value);
        return;
      }

      // ── Player ───────────────────────────────────────────────────────────
      case BLOCK_TYPES.playerMove:
        this.host.getPlayer()?.move([asNumber(field("DX")), asNumber(field("DY")), asNumber(field("DZ"))]);
        return;
      case BLOCK_TYPES.playerSpeed:
        this.host.getPlayer()?.setSpeed(asNumber(field("SPEED")));
        return;
      case BLOCK_TYPES.playerJump:
        this.host.getPlayer()?.jump();
        return;
      case BLOCK_TYPES.playerFace:
        this.host.getPlayer()?.face((asNumber(field("ANGLE")) * Math.PI) / 180);
        return;
      case BLOCK_TYPES.playerPosition:
        this.host.getPlayer()?.setPosition([asNumber(field("X")), asNumber(field("Y")), asNumber(field("Z"))]);
        return;
      case BLOCK_TYPES.playerHealth: {
        const player = this.host.getPlayer();
        if (!player) return;
        if (field("MODE") === "add") player.addHealth(asNumber(field("VALUE")));
        else player.setHealth(asNumber(field("VALUE")));
        return;
      }
      case BLOCK_TYPES.playerSpawn:
        this.host.getPlayer()?.respawn();
        return;

      // ── NPC ──────────────────────────────────────────────────────────────
      case BLOCK_TYPES.npcMove: {
        const npc = this.host.getNpc(field("NPC"));
        npc?.moveTo([asNumber(field("X")), asNumber(field("Y")), asNumber(field("Z"))]);
        return;
      }
      case BLOCK_TYPES.npcRoute: {
        const npc = this.host.getNpc(field("NPC"));
        const points = field("ROUTE")
          .split(";")
          .map((part) => part.trim())
          .filter(Boolean)
          .map((part) => parseVec(part));
        npc?.setRoute(points);
        return;
      }
      case BLOCK_TYPES.npcBehavior:
        this.host.getNpc(field("NPC"))?.setBehavior(field("BEHAVIOR"));
        return;
      case BLOCK_TYPES.npcTalk: {
        const npc = this.host.getNpc(field("NPC"));
        if (npc) this.host.startDialogue(npc.name, field("DIALOGUE") || undefined);
        return;
      }
      case BLOCK_TYPES.npcAnimate:
        this.host.getNpc(field("NPC"))?.animate(field("ANIM"));
        return;
      case BLOCK_TYPES.npcLook:
        this.host.getNpc(field("NPC"))?.lookAtPlayer();
        return;
      case BLOCK_TYPES.npcSpeed:
        this.host.getNpc(field("NPC"))?.setSpeed(asNumber(field("SPEED")));
        return;

      // ── Objects ──────────────────────────────────────────────────────────
      case BLOCK_TYPES.create: {
        const id = this.host.createObject({
          type: field("SHAPE") as SceneObjectType,
          name: field("NAME") || "Объект",
          position: [asNumber(field("X")), asNumber(field("Y")), asNumber(field("Z"))],
          physics: field("PHYSICS") as "static" | "dynamic" | "none"
        });
        if (id) void this.triggerSpawn(id);
        return;
      }
      case BLOCK_TYPES.remove:
        targetIds("TARGET").forEach((id) => this.host.removeObject(id));
        return;
      case BLOCK_TYPES.move: {
        const delta: Vec3 = [asNumber(field("DX")), asNumber(field("DY")), asNumber(field("DZ"))];
        targetIds("TARGET").forEach((id) => this.host.moveObject(id, delta));
        return;
      }
      case BLOCK_TYPES.rotate: {
        const axis = asNumber(field("AXIS"));
        const radians = (asNumber(field("DEG")) * Math.PI) / 180;
        targetIds("TARGET").forEach((id) => this.host.rotateObject(id, axis, radians));
        return;
      }
      case BLOCK_TYPES.scale: {
        const factor = asNumber(field("FACTOR"));
        targetIds("TARGET").forEach((id) => this.host.scaleObject(id, factor));
        return;
      }
      case BLOCK_TYPES.setColor: {
        const color = field("COLOR");
        targetIds("TARGET").forEach((id) => this.host.setObjectColor(id, color));
        return;
      }
      case BLOCK_TYPES.setProperty: {
        const property = field("PROPERTY");
        const value = field("VALUE");
        targetIds("TARGET").forEach((id) => this.host.setObjectProperty(id, property, value));
        return;
      }
      case BLOCK_TYPES.setPhysics: {
        const enabled = field("STATE") === "on";
        targetIds("TARGET").forEach((id) => this.host.setObjectPhysics(id, enabled));
        return;
      }
      case BLOCK_TYPES.setVisible: {
        const visible = field("STATE") === "show";
        targetIds("TARGET").forEach((id) => this.host.setObjectVisible(id, visible));
        return;
      }
      case BLOCK_TYPES.applyForce: {
        const force: Vec3 = [asNumber(field("FX")), asNumber(field("FY")), asNumber(field("FZ"))];
        targetIds("TARGET").forEach((id) => this.host.applyForce(id, force));
        return;
      }
      case BLOCK_TYPES.setMass: {
        const mass = asNumber(field("MASS"));
        targetIds("TARGET").forEach((id) => this.host.setObjectMass(id, mass));
        return;
      }
      case BLOCK_TYPES.setGravity:
        this.host.setGravity(asNumber(field("GRAVITY")));
        return;

      // ── UI ───────────────────────────────────────────────────────────────
      case BLOCK_TYPES.uiText:
        this.host.uiSetText(field("ID"), field("TEXT"), asNumber(field("X")), asNumber(field("Y")));
        return;
      case BLOCK_TYPES.uiButton:
        this.host.uiCreateButton(field("ID"), field("TEXT"), asNumber(field("X")), asNumber(field("Y")));
        return;
      case BLOCK_TYPES.uiShow:
        this.host.uiSetVisible(field("ID"), true);
        return;
      case BLOCK_TYPES.uiHide:
        this.host.uiSetVisible(field("ID"), false);
        return;
      case BLOCK_TYPES.uiSet:
        this.host.uiSetText(field("ID"), field("TEXT"));
        return;
      case BLOCK_TYPES.uiRemove:
        this.host.uiRemove(field("ID"));
        return;

      // ── Sound ────────────────────────────────────────────────────────────
      case BLOCK_TYPES.soundPlay:
        this.host.playSound(field("SOUND"), Math.max(0, Math.min(1, asNumber(field("VOLUME")))));
        return;
      case BLOCK_TYPES.soundStop:
        this.host.stopMusic();
        return;
      case BLOCK_TYPES.soundVolume:
        this.host.setVolume(Math.max(0, Math.min(1, asNumber(field("VOLUME")))));
        return;
      case BLOCK_TYPES.musicPlay:
        this.host.playMusic(field("MUSIC"));
        return;

      // ── Data ─────────────────────────────────────────────────────────────
      case BLOCK_TYPES.listCreate:
        this.lists.set(field("NAME") || "items", []);
        return;
      case BLOCK_TYPES.listAdd: {
        const name = field("NAME") || "items";
        const list = this.lists.get(name) ?? [];
        list.push(this.evalValue(block.getInputTargetBlock("VALUE")));
        this.lists.set(name, list);
        return;
      }
      case BLOCK_TYPES.listRemove: {
        const list = this.lists.get(field("NAME") || "items");
        if (list) list.splice(Math.max(0, Math.floor(asNumber(field("INDEX")))), 1);
        return;
      }
      case BLOCK_TYPES.counter: {
        const name = field("NAME") || "score";
        const next = (this.counters.get(name) ?? 0) + asNumber(field("DELTA"));
        this.counters.set(name, next);
        this.host.updateCounter(name, next);
        this.host.emitVariableChange?.(name, next);
        void this.triggerVariableChange(name);
        return;
      }
      case BLOCK_TYPES.emitMessage: {
        const name = field("NAME");
        this.host.emitMessage?.(name);
        return;
      }
      default:
        return;
    }
  }

  private evalValue(block: Blockly.Block | null): unknown {
    if (!block) return undefined;
    const field = (name: string) => block.getFieldValue(name);
    const input = (name: string) => this.evalValue(block.getInputTargetBlock(name));
    switch (block.type) {
      case "math_number":
        return asNumber(field("NUM"));
      case "text":
        return asString(field("TEXT"));
      case "logic_boolean":
        return field("BOOL") === "TRUE";
      case "logic_negate":
        return !asBool(input("BOOL"));
      case "logic_compare": {
        const a = input("A");
        const b = input("B");
        switch (field("OP")) {
          case "EQ": return a === b || asString(a) === asString(b);
          case "NEQ": return !(a === b || asString(a) === asString(b));
          case "LT": return asNumber(a) < asNumber(b);
          case "LTE": return asNumber(a) <= asNumber(b);
          case "GT": return asNumber(a) > asNumber(b);
          case "GTE": return asNumber(a) >= asNumber(b);
          default: return false;
        }
      }
      case "logic_operation": {
        const a = asBool(input("A"));
        const b = asBool(input("B"));
        return field("OP") === "AND" ? a && b : a || b;
      }
      case "math_arithmetic": {
        const a = asNumber(input("A"));
        const b = asNumber(input("B"));
        switch (field("OP")) {
          case "ADD": return a + b;
          case "MINUS": return a - b;
          case "MULTIPLY": return a * b;
          case "DIVIDE": return b === 0 ? 0 : a / b;
          case "POWER": return a ** b;
          default: return 0;
        }
      }
      case "math_modulo": {
        const dividend = asNumber(input("DIVIDEND"));
        const divisor = asNumber(input("DIVISOR"));
        return divisor === 0 ? 0 : dividend % divisor;
      }
      case "math_random_int": {
        const from = Math.ceil(asNumber(input("FROM")));
        const to = Math.floor(asNumber(input("TO")));
        return Math.floor(Math.random() * (Math.max(from, to) - Math.min(from, to) + 1)) + Math.min(from, to);
      }
      case "math_random_float":
        return Math.random();
      case "text_join": {
        let result = "";
        for (let index = 0; block.getInput(`ADD${index}`); index++) result += asString(input(`ADD${index}`));
        return result;
      }
      case "variables_get": {
        const variable = this.workspace.getVariableById(asString(field("VAR")));
        const name = variable?.getName() ?? asString(field("VAR"));
        return this.getVariable(name);
      }
      case "procedures_callreturn":
        return this.callProcedureSync(block);
      case BLOCK_TYPES.playerState: {
        const player = this.host.getPlayer();
        if (!player) return 0;
        const state = player.getState();
        switch (field("STATE")) {
          case "on_ground": return state.onGround;
          case "moving": return state.moving;
          case "running": return state.running;
          case "health": return player.getHealth();
          case "x": return player.getPosition()[0];
          case "y": return player.getPosition()[1];
          case "z": return player.getPosition()[2];
          case "speed": return state.speed;
          default: return 0;
        }
      }
      case BLOCK_TYPES.playerHealthValue:
        return this.host.getPlayer()?.getHealth() ?? 0;
      case BLOCK_TYPES.npcAnswer:
        return this.lastAnswer || this.host.getLastAnswer();
      case BLOCK_TYPES.getPosition: {
        const point = this.resolvePoint(asString(field("TARGET")));
        if (!point) return 0;
        return point[asNumber(field("AXIS"))] ?? 0;
      }
      case BLOCK_TYPES.getVelocity: {
        const object = this.host.resolveTargets(asString(field("TARGET")))[0];
        if (!object) return 0;
        return this.host.getObjectVelocity(object.id)[asNumber(field("AXIS"))] ?? 0;
      }
      case BLOCK_TYPES.isTouching: {
        const a = asString(field("TARGET_A"));
        const b = asString(field("TARGET_B"));
        return this.host.isTouching(a, b);
      }
      case BLOCK_TYPES.distance: {
        const a = this.resolvePoint(asString(field("TARGET_A")));
        const b = this.resolvePoint(asString(field("TARGET_B")));
        return a && b ? distance(a, b) : 0;
      }
      case BLOCK_TYPES.directionTo: {
        const a = this.resolvePoint(asString(field("TARGET_A")));
        const b = this.resolvePoint(asString(field("TARGET_B")));
        if (!a || !b) return "0,0,0";
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const dz = b[2] - a[2];
        const length = Math.hypot(dx, dy, dz) || 1;
        return `${dx / length},${dy / length},${dz / length}`;
      }
      case BLOCK_TYPES.random: {
        const min = Math.ceil(asNumber(field("MIN")));
        const max = Math.floor(asNumber(field("MAX")));
        return Math.floor(Math.random() * (Math.max(min, max) - Math.min(min, max) + 1)) + Math.min(min, max);
      }
      case BLOCK_TYPES.clamp: {
        const value = asNumber(input("VALUE"));
        const min = asNumber(field("MIN"));
        const max = asNumber(field("MAX"));
        return Math.min(Math.max(value, Math.min(min, max)), Math.max(min, max));
      }
      case BLOCK_TYPES.vector:
        return `${asNumber(field("X"))},${asNumber(field("Y"))},${asNumber(field("Z"))}`;
      case BLOCK_TYPES.listGet: {
        const list = this.lists.get(asString(field("NAME")) || "items") ?? [];
        return list[Math.max(0, Math.floor(asNumber(field("INDEX"))))];
      }
      case BLOCK_TYPES.listLength:
        return (this.lists.get(asString(field("NAME")) || "items") ?? []).length;
      case BLOCK_TYPES.counterGet:
        return this.counters.get(asString(field("NAME")) || "score") ?? 0;
      default:
        return undefined;
    }
  }

  private resolvePoint(target: string): Vec3 | null {
    if (target === "player") return this.host.getPlayer()?.getPosition() ?? null;
    const object = this.host.resolveTargets(target)[0];
    return object ? object.position : null;
  }

  private getVariable(name: string): unknown {
    for (let index = this.scopes.length - 1; index >= 0; index--) {
      if (this.scopes[index].has(name)) return this.scopes[index].get(name);
    }
    return this.variables.get(name);
  }

  private setVariable(name: string, value: unknown) {
    if (this.scopes.length) this.scopes[this.scopes.length - 1].set(name, value);
    else this.variables.set(name, value);
    this.host.emitVariableChange?.(name, value);
    void this.triggerVariableChange(name);
  }

  private findProcedure(name: string): Blockly.Block | null {
    return (
      this.workspace
        .getBlocksByType("procedures_defnoreturn", false)
        .concat(this.workspace.getBlocksByType("procedures_defreturn", false))
        .find((block) => {
          const callable = block as unknown as { getProcedureDef?: () => [string, string[], boolean] };
          return (callable.getProcedureDef?.()[0] ?? block.getFieldValue("NAME")) === name;
        }) ?? null
    );
  }

  private async callProcedure(call: Blockly.Block, ctx: ExecContext): Promise<unknown> {
    const callable = call as unknown as { getProcedureCall?: () => string };
    const name = callable.getProcedureCall?.() ?? asString(call.getFieldValue("NAME"));
    const definition = this.findProcedure(name);
    if (!definition) {
      this.host.log(`Функция «${name}» не найдена`);
      return undefined;
    }
    const params = (definition as unknown as { getVars?: () => string[] }).getVars?.() ?? [];
    const scope = new Map<string, unknown>();
    params.forEach((param, index) => {
      scope.set(param, this.evalValue(call.getInputTargetBlock(`ARG${index}`)));
    });
    this.scopes.push(scope);
    try {
      await this.runChain(definition.getInputTargetBlock("STACK"), ctx);
      if (definition.type === "procedures_defreturn") {
        return this.evalValue(definition.getInputTargetBlock("RETURN"));
      }
      return undefined;
    } catch (error) {
      if (error instanceof ReturnSignal) return error.value;
      throw error;
    } finally {
      this.scopes.pop();
    }
  }

  private callProcedureSync(call: Blockly.Block): unknown {
    const callable = call as unknown as { getProcedureCall?: () => string };
    const name = callable.getProcedureCall?.() ?? asString(call.getFieldValue("NAME"));
    const definition = this.findProcedure(name);
    if (!definition) return undefined;
    const params = (definition as unknown as { getVars?: () => string[] }).getVars?.() ?? [];
    const scope = new Map<string, unknown>();
    params.forEach((param, index) => scope.set(param, this.evalValue(call.getInputTargetBlock(`ARG${index}`))));
    this.scopes.push(scope);
    try {
      const stack = definition.getInputTargetBlock("STACK");
      let block = stack;
      while (block) {
        this.execStatementSync(block);
        block = block.getNextBlock();
      }
      return definition.type === "procedures_defreturn"
        ? this.evalValue(definition.getInputTargetBlock("RETURN"))
        : undefined;
    } finally {
      this.scopes.pop();
    }
  }

  private execStatementSync(block: Blockly.Block) {
    // Only side-effect free statements need synchronous execution for return-value
    // procedures; reuse the async path semantics for the common cases.
    switch (block.type) {
      case "variables_set": {
        const variable = this.workspace.getVariableById(asString(block.getFieldValue("VAR")));
        this.setVariable(variable?.getName() ?? asString(block.getFieldValue("VAR")), this.evalValue(block.getInputTargetBlock("VALUE")));
        return;
      }
      case BLOCK_TYPES.counter: {
        const name = asString(block.getFieldValue("NAME")) || "score";
        const next = (this.counters.get(name) ?? 0) + asNumber(block.getFieldValue("DELTA"));
        this.counters.set(name, next);
        this.host.updateCounter(name, next);
        return;
      }
      case BLOCK_TYPES.listAdd: {
        const name = asString(block.getFieldValue("NAME")) || "items";
        const list = this.lists.get(name) ?? [];
        list.push(this.evalValue(block.getInputTargetBlock("VALUE")));
        this.lists.set(name, list);
        return;
      }
      default:
        return;
    }
  }

  private delay(ms: number): Promise<void> {
    if (this.stopped) return Promise.resolve();
    return new Promise((resolve) => {
      const started = Date.now();
      const tick = () => {
        if (this.stopped || Date.now() - started >= ms) resolve();
        else globalThis.setTimeout(tick, Math.min(50, Math.max(0, ms - (Date.now() - started))));
      };
      if (ms <= 0) globalThis.setTimeout(tick, 0);
      else tick();
    });
  }

  setAnswer(answer: string) {
    this.lastAnswer = answer;
  }

  getAnswer(): string {
    return this.lastAnswer;
  }

  setVariableValue(name: string, value: unknown) {
    this.variables.set(name, value);
    this.host.emitVariableChange?.(name, value);
    void this.triggerVariableChange(name);
  }
}
