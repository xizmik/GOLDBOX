import type {
  DialogueTree,
  GameProject,
  NpcConfig,
  PlayerAppearance,
  SceneObject,
  SceneObjectType,
  SceneSettings,
  TriggerZone,
  UiElement,
  Vec3
} from "./types";
import { starterJavaScript, starterLua, starterTypeScript } from "../scripting";

export const uid = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const nowIso = () => new Date().toISOString();

export const OBJECT_TYPES: { value: SceneObjectType; label: string }[] = [
  { value: "box", label: "Куб" },
  { value: "sphere", label: "Сфера" },
  { value: "cylinder", label: "Цилиндр" },
  { value: "cone", label: "Конус" },
  { value: "torus", label: "Тор" }
];

export const DEFAULT_APPEARANCE: PlayerAppearance = {
  bodyType: "normal",
  skinColor: "#d8a97f",
  headShape: "round",
  face: "smile",
  hairStyle: "short",
  hairColor: "#3b2b1f",
  shirtStyle: "t-shirt",
  shirtColor: "#b58b3c",
  pantsColor: "#2f3b4a",
  shoeColor: "#23262d",
  accessory: "none",
  accessoryColor: "#c7a65e",
  scale: 1
};

export const BODY_OPTIONS: { value: PlayerAppearance["bodyType"]; label: string }[] = [
  { value: "slim", label: "Худое" },
  { value: "normal", label: "Обычное" },
  { value: "broad", label: "Крепкое" }
];
export const HEAD_OPTIONS: { value: PlayerAppearance["headShape"]; label: string }[] = [
  { value: "round", label: "Круглая" },
  { value: "square", label: "Квадратная" },
  { value: "oval", label: "Овальная" }
];
export const FACE_OPTIONS: { value: PlayerAppearance["face"]; label: string }[] = [
  { value: "neutral", label: "Нейтральное" },
  { value: "smile", label: "Улыбка" },
  { value: "serious", label: "Серьёзное" },
  { value: "surprised", label: "Удивление" }
];
export const HAIR_OPTIONS: { value: PlayerAppearance["hairStyle"]; label: string }[] = [
  { value: "none", label: "Без волос" },
  { value: "short", label: "Короткие" },
  { value: "long", label: "Длинные" },
  { value: "ponytail", label: "Хвост" },
  { value: "mohawk", label: "Ирокез" },
  { value: "bun", label: "Пучок" }
];
export const SHIRT_OPTIONS: { value: PlayerAppearance["shirtStyle"]; label: string }[] = [
  { value: "t-shirt", label: "Футболка" },
  { value: "jacket", label: "Куртка" },
  { value: "hoodie", label: "Худи" },
  { value: "armor", label: "Броня" }
];
export const ACCESSORY_OPTIONS: { value: PlayerAppearance["accessory"]; label: string }[] = [
  { value: "none", label: "Нет" },
  { value: "hat", label: "Шляпа" },
  { value: "glasses", label: "Очки" },
  { value: "backpack", label: "Рюкзак" },
  { value: "scarf", label: "Шарф" },
  { value: "crown", label: "Корона" }
];
export const SKIN_COLORS = ["#f2d3b3", "#e6bc97", "#d8a97f", "#c08655", "#8f5f3c", "#5f3f2a", "#b8c4a8"];
export const HAIR_COLORS = ["#3b2b1f", "#151515", "#6b4a2f", "#b0793f", "#d9c48a", "#a13d3d", "#5a5f6b", "#c7c7c7"];
export const CLOTH_COLORS = ["#b58b3c", "#d5b56b", "#8b929b", "#2f3b4a", "#a13d3d", "#3f6b4f", "#5d5f8a", "#e5e7eb", "#23262d"];
export const SHOE_COLORS = ["#23262d", "#4a3427", "#e5e7eb", "#6b2f2f", "#2f3b4a"];

export const DEFAULT_SETTINGS: SceneSettings = {
  background: "#171717",
  ambientIntensity: 1.1,
  sunIntensity: 2.1,
  gravity: -20,
  showGrid: true,
  shadows: true,
  cameraMode: "third",
  cameraDistance: 6,
  spawnPoint: [0, 1, 4]
};

export const starterObjects = (): SceneObject[] => [
  { id: "floor", type: "floor", name: "Ground", position: [0, -0.55, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: "#303030", physics: "static" },
  { id: "cube-1", type: "box", name: "Cube", position: [0, 0.25, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: "#b58b3c", physics: "static" },
  { id: "cube-2", type: "box", name: "Platform", position: [-3, 0.1, -2], rotation: [0, 0, 0], scale: [3, 0.25, 3], color: "#626a75", physics: "static" },
  { id: "sphere-1", type: "sphere", name: "Ball", position: [2.4, 0.4, 1.2], rotation: [0, 0, 0], scale: [1, 1, 1], color: "#8b929b", physics: "dynamic", mass: 1 }
];

export function createStarterDialogue(): DialogueTree {
  return {
    id: "dialogue-guide",
    start: "hello",
    nodes: {
      hello: {
        id: "hello",
        speaker: "Проводник",
        text: "Добро пожаловать в GoldBox! Хочешь узнать, как устроен этот мир?",
        options: [
          { id: "yes", label: "Да, расскажи", next: "about", actions: [] },
          { id: "no", label: "Просто осматриваюсь", next: null, actions: [{ type: "close" }] }
        ]
      },
      about: {
        id: "about",
        speaker: "Проводник",
        text: "Сцена собрана из объектов. Их можно двигать, программировать блоками и оживлять NPC.",
        options: [
          { id: "task", label: "Дай задание", next: "task", actions: [{ type: "counter", name: "quest", delta: 1 }] },
          { id: "bye", label: "Спасибо", next: null, actions: [{ type: "close" }] }
        ]
      },
      task: {
        id: "task",
        speaker: "Проводник",
        text: "Задание получено: собери три кристалла. Начни с площадки слева.",
        options: [{ id: "ok", label: "Принято", next: null, actions: [{ type: "message", value: "Задание добавлено в счётчик" }, { type: "close" }] }]
      }
    }
  };
}

export function createStarterNpc(): NpcConfig {
  return {
    id: "npc-guide",
    name: "Проводник",
    position: [2.5, 0, -2.5],
    rotationY: Math.PI,
    scale: 1,
    appearance: {
      ...DEFAULT_APPEARANCE,
      shirtColor: "#3f6b4f",
      hairStyle: "short",
      hairColor: "#151515",
      accessory: "scarf",
      accessoryColor: "#a13d3d"
    },
    behavior: "guard",
    speed: 2,
    waypoints: [],
    lookAtPlayer: true,
    interactionRange: 2.6,
    dialogueId: "dialogue-guide",
    health: 100
  };
}

export function createStarterBlocks(): unknown {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          type: "goldbox_on_start",
          x: 24,
          y: 24,
          next: {
            block: {
              type: "goldbox_log",
              fields: { TEXT: "Добро пожаловать в GoldBox!" }
            }
          }
        },
        {
          type: "goldbox_on_area_enter",
          x: 24,
          y: 160,
          fields: { ZONE: "zone-start" },
          next: {
            block: {
              type: "goldbox_ui_text",
              fields: { ID: "hint", TEXT: "Область пройдена", X: 4, Y: 16 },
              next: { block: { type: "goldbox_sound_play", fields: { SOUND: "coin", VOLUME: 0.6 } } }
            }
          }
        }
      ]
    }
  };
}

export function createStarterTriggers(): TriggerZone[] {
  return [
    {
      id: "zone-start",
      name: "Стартовая зона",
      position: [0, 1, 2.5],
      size: [3, 2, 2],
      color: "#b58b3c",
      once: true
    }
  ];
}

export function createBlankProject(title = "Новый проект"): GameProject {
  const project = createEmptyProject(title);
  return {
    ...project,
    objects: project.objects.filter((object) => object.type === "floor"),
    triggers: [],
    npcs: [],
    dialogues: {},
    blocks: null,
    ui: []
  };
}

export function createEmptyProject(title = "Новый проект"): GameProject {
  const stamp = nowIso();
  return {
    version: 3,
    id: uid(),
    title,
    description: "",
    aiGenerated: false,
    aiPrompts: [],
    objects: starterObjects(),
    triggers: createStarterTriggers(),
    settings: { ...DEFAULT_SETTINGS, spawnPoint: [...DEFAULT_SETTINGS.spawnPoint] as Vec3 },
    player: {
      enabled: true,
      appearance: { ...DEFAULT_APPEARANCE },
      walkSpeed: 4,
      runSpeed: 7.5,
      jumpHeight: 1.6,
      health: 100,
      spawn: [0, 1, 4]
    },
    npcs: [createStarterNpc()],
    dialogues: { "dialogue-guide": createStarterDialogue() },
    blocks: createStarterBlocks(),
    code: { javascript: starterJavaScript, typescript: starterTypeScript, lua: starterLua },
    ui: [
      {
        id: "hud-hint",
        type: "text",
        text: "WASD — движение · Shift — бег · Space — прыжок · E — взаимодействие",
        x: 2,
        y: 92,
        color: "#e7e2d4",
        background: "#0d1017cc",
        fontSize: 13,
        visible: true
      }
    ],
    createdAt: stamp,
    updatedAt: stamp
  };
}

export function newObject(type: SceneObjectType, index: number, position?: Vec3): SceneObject {
  const names: Record<SceneObjectType, string> = {
    box: "Куб",
    sphere: "Сфера",
    cylinder: "Цилиндр",
    cone: "Конус",
    torus: "Тор",
    floor: "Платформа"
  };
  return {
    id: uid(),
    type,
    name: `${names[type]} ${index}`,
    position: position ?? [Math.round((Math.random() * 4 - 2) * 10) / 10, 0.5, Math.round((Math.random() * 4 - 2) * 10) / 10],
    rotation: [0, 0, 0],
    scale: type === "floor" ? [3, 0.25, 3] : [1, 1, 1],
    color: type === "box" ? "#b58b3c" : "#858585",
    physics: "static"
  };
}

export function newNpc(index: number): NpcConfig {
  return {
    id: uid(),
    name: `NPC ${index}`,
    position: [0, 0, 0],
    rotationY: 0,
    scale: 1,
    appearance: { ...DEFAULT_APPEARANCE, shirtColor: CLOTH_COLORS[index % CLOTH_COLORS.length] },
    behavior: "idle",
    speed: 2,
    waypoints: [],
    lookAtPlayer: true,
    interactionRange: 2.5,
    dialogueId: null,
    health: 100
  };
}

export function newDialogue(name = "Новый диалог"): DialogueTree {
  return {
    id: uid(),
    start: "start",
    nodes: {
      start: {
        id: "start",
        speaker: name,
        text: "Привет! Я новый NPC.",
        options: [
          { id: uid(), label: "Здравствуй", next: null, actions: [{ type: "close" }] },
          { id: uid(), label: "Пока", next: null, actions: [{ type: "close" }] }
        ]
      }
    }
  };
}

export function newUiElement(type: UiElement["type"]): UiElement {
  return {
    id: uid(),
    type,
    text: type === "button" ? "Кнопка" : "Текст",
    x: 4,
    y: 8,
    color: "#eef0f7",
    background: "#111620cc",
    fontSize: 14,
    visible: true
  };
}

export function newTrigger(index: number): TriggerZone {
  return {
    id: uid(),
    name: `Область ${index}`,
    position: [0, 1, 0],
    size: [3, 2, 3],
    color: "#b58b3c",
    once: false
  };
}

const num = (value: unknown, fallback: number): number => {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const vec3 = (value: unknown, fallback: Vec3): Vec3 => {
  if (Array.isArray(value) && value.length >= 3) {
    return [num(value[0], fallback[0]), num(value[1], fallback[1]), num(value[2], fallback[2])];
  }
  return [...fallback] as Vec3;
};

const str = (value: unknown, fallback: string): string =>
  typeof value === "string" && value.trim() ? value : fallback;

const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

const isColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-f]{3,8}$/i.test(value);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function normalizeAppearance(raw: unknown, fallback: PlayerAppearance): PlayerAppearance {
  const source = (raw ?? {}) as Partial<PlayerAppearance>;
  const pick = <T extends string>(value: unknown, allowed: readonly T[], def: T): T =>
    typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : def;
  return {
    bodyType: pick(source.bodyType, ["slim", "normal", "broad"], fallback.bodyType),
    skinColor: isColor(source.skinColor) ? source.skinColor : fallback.skinColor,
    headShape: pick(source.headShape, ["round", "square", "oval"], fallback.headShape),
    face: pick(source.face, ["neutral", "smile", "serious", "surprised"], fallback.face),
    hairStyle: pick(source.hairStyle, ["none", "short", "long", "ponytail", "mohawk", "bun"], fallback.hairStyle),
    hairColor: isColor(source.hairColor) ? source.hairColor : fallback.hairColor,
    shirtStyle: pick(source.shirtStyle, ["t-shirt", "jacket", "hoodie", "armor"], fallback.shirtStyle),
    shirtColor: isColor(source.shirtColor) ? source.shirtColor : fallback.shirtColor,
    pantsColor: isColor(source.pantsColor) ? source.pantsColor : fallback.pantsColor,
    shoeColor: isColor(source.shoeColor) ? source.shoeColor : fallback.shoeColor,
    accessory: pick(source.accessory, ["none", "hat", "glasses", "backpack", "scarf", "crown"], fallback.accessory),
    accessoryColor: isColor(source.accessoryColor) ? source.accessoryColor : fallback.accessoryColor,
    scale: clamp(num(source.scale, fallback.scale), 0.6, 1.8)
  };
}

export function normalizeObject(raw: unknown, index: number): SceneObject | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Partial<SceneObject>;
  const type = (["box", "sphere", "cylinder", "cone", "torus", "floor"] as const).includes(source.type as SceneObjectType)
    ? (source.type as SceneObjectType)
    : "box";
  return {
    id: str(source.id, `obj-${index}-${uid()}`),
    type,
    name: str(source.name, `Объект ${index + 1}`),
    position: vec3(source.position, [0, 0.5, 0]),
    rotation: vec3(source.rotation, [0, 0, 0]),
    scale: vec3(source.scale, [1, 1, 1]).map((v) => Math.max(0.01, v)) as Vec3,
    color: isColor(source.color) ? source.color : "#858585",
    physics: source.physics === "dynamic" || source.physics === "none" ? source.physics : "static",
    mass: clamp(num(source.mass, 1), 0.05, 500),
    visible: bool(source.visible, true)
  };
}

export function normalizeNpc(raw: unknown, index: number): NpcConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Partial<NpcConfig>;
  const base = newNpc(index + 1);
  return {
    id: str(source.id, `npc-${index}-${uid()}`),
    name: str(source.name, `NPC ${index + 1}`),
    position: vec3(source.position, [0, 0, 0]),
    rotationY: num(source.rotationY, 0),
    scale: clamp(num(source.scale, 1), 0.4, 3),
    appearance: normalizeAppearance(source.appearance, base.appearance),
    behavior: (["idle", "patrol", "follow", "guard"] as const).includes(source.behavior as NpcConfig["behavior"])
      ? (source.behavior as NpcConfig["behavior"])
      : "idle",
    speed: clamp(num(source.speed, 2), 0.1, 12),
    waypoints: Array.isArray(source.waypoints) ? source.waypoints.map((w) => vec3(w, [0, 0, 0])) : [],
    lookAtPlayer: bool(source.lookAtPlayer, true),
    interactionRange: clamp(num(source.interactionRange, 2.5), 0.5, 12),
    dialogueId: typeof source.dialogueId === "string" && source.dialogueId ? source.dialogueId : null,
    health: clamp(num(source.health, 100), 1, 10000)
  };
}

export function normalizeDialogue(raw: unknown, id: string): DialogueTree | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Partial<DialogueTree>;
  const nodes: DialogueTree["nodes"] = {};
  const rawNodes = (source.nodes ?? {}) as Record<string, unknown>;
  for (const [key, value] of Object.entries(rawNodes)) {
    if (!value || typeof value !== "object") continue;
    const node = value as Partial<DialogueTree["nodes"][string]>;
    nodes[key] = {
      id: key,
      text: str(node.text, "…"),
      speaker: typeof node.speaker === "string" ? node.speaker : undefined,
      options: Array.isArray(node.options)
        ? node.options.slice(0, 12).map((option, index) => {
            const o = (option ?? {}) as unknown as Record<string, unknown>;
            return {
              id: str(o.id, `${key}-opt-${index}`),
              label: str(o.label, "Ответ"),
              next: typeof o.next === "string" && o.next ? o.next : null,
              actions: Array.isArray(o.actions)
                ? o.actions.slice(0, 12).map((action) => {
                    const a = (action ?? {}) as Record<string, unknown>;
                    const allowed = ["message", "counter", "setVariable", "startDialogue", "close", "sound", "endGame"];
                    return {
                      type: (allowed.includes(String(a.type)) ? a.type : "message") as DialogueTree["nodes"][string]["options"][number]["actions"][number]["type"],
                      name: typeof a.name === "string" ? a.name : undefined,
                      value: typeof a.value === "string" || typeof a.value === "number" ? a.value : undefined,
                      delta: typeof a.delta === "number" ? a.delta : undefined,
                      sound: typeof a.sound === "string" ? a.sound : undefined
                    };
                  })
                : []
            };
          })
        : []
    };
  }
  const start = typeof source.start === "string" && nodes[source.start] ? source.start : Object.keys(nodes)[0];
  if (!start) return null;
  return { id: str(source.id, id), start, nodes };
}

export function normalizeUiElement(raw: unknown, index: number): UiElement {
  const e = (raw ?? {}) as Partial<UiElement>;
  const type: UiElement["type"] = e.type === "button" || e.type === "panel" ? e.type : "text";
  return {
    id: str(e.id, `ui-${index}-${uid()}`),
    type,
    text: typeof e.text === "string" ? e.text : "",
    x: clamp(num(e.x, 4), 0, 100),
    y: clamp(num(e.y, 8), 0, 100),
    color: isColor(e.color) ? e.color : "#eef0f7",
    background: isColor(e.background) ? e.background : "#111620cc",
    fontSize: clamp(num(e.fontSize, 14), 8, 72),
    visible: bool(e.visible, true)
  };
}

export function normalizeTrigger(raw: unknown, index: number): TriggerZone {
  const t = (raw ?? {}) as Partial<TriggerZone>;
  return {
    id: str(t.id, `zone-${index}-${uid()}`),
    name: str(t.name, `Область ${index + 1}`),
    position: vec3(t.position, [0, 1, 0]),
    size: vec3(t.size, [3, 2, 3]).map((v) => Math.max(0.1, v)) as Vec3,
    color: isColor(t.color) ? t.color : "#b58b3c",
    once: bool(t.once, false)
  };
}

function normalizeBlocks(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const inner = record.blocks;
  if (inner && typeof inner === "object" && !Array.isArray(inner)) {
    const innerRecord = inner as Record<string, unknown>;
    return Array.isArray(innerRecord.blocks)
      ? record
      : { ...record, blocks: { languageVersion: 0, blocks: [] } };
  }
  if (Array.isArray(inner)) {
    const languageVersion = typeof record.languageVersion === "number" ? record.languageVersion : 0;
    return { blocks: { languageVersion, blocks: inner } };
  }
  return record;
}

export function normalizeProject(raw: unknown, fallbackTitle = "Импортированный проект"): GameProject {
  const base = createEmptyProject(fallbackTitle);
  if (!raw || typeof raw !== "object") return base;
  const source = raw as Record<string, unknown>;
  const settingsRaw = (source.settings ?? {}) as Partial<SceneSettings>;
  const playerRaw = (source.player ?? {}) as Partial<GameProject["player"]>;
  const codeRaw = (source.code ?? {}) as Partial<GameProject["code"]>;

  const objects = Array.isArray(source.objects)
    ? source.objects.map(normalizeObject).filter((o): o is SceneObject => Boolean(o))
    : base.objects;
  const objectsSafe = objects.length ? objects : base.objects;
  if (!objectsSafe.some((o) => o.type === "floor")) {
    objectsSafe.unshift(base.objects[0]);
  }

  const npcs = Array.isArray(source.npcs)
    ? source.npcs.map(normalizeNpc).filter((n): n is NpcConfig => Boolean(n))
    : [];
  const dialogues: Record<string, DialogueTree> = {};
  if (source.dialogues && typeof source.dialogues === "object") {
    for (const [key, value] of Object.entries(source.dialogues as Record<string, unknown>)) {
      const dialogue = normalizeDialogue(value, key);
      if (dialogue) dialogues[key] = dialogue;
    }
  }

  const triggers = Array.isArray(source.triggers)
    ? source.triggers.slice(0, 100).map((rawTrigger, index) => normalizeTrigger(rawTrigger, index))
    : [];

  const ui = Array.isArray(source.ui)
    ? source.ui.slice(0, 100).map((rawElement, index) => normalizeUiElement(rawElement, index))
    : [];

  const spawn = vec3(playerRaw.spawn ?? settingsRaw.spawnPoint, base.player.spawn);

  return {
    version: 3,
    id: str(source.id, base.id),
    title: str(source.title, fallbackTitle),
    description: typeof source.description === "string" ? source.description : "",
    aiGenerated: bool(source.aiGenerated, false),
    aiPrompts: Array.isArray(source.aiPrompts)
      ? source.aiPrompts.slice(0, 50).map((rawPrompt) => {
          const p = (rawPrompt ?? {}) as Record<string, unknown>;
          return { prompt: str(p.prompt, ""), at: str(p.at, nowIso()), provider: str(p.provider, "unknown") };
        })
      : [],
    objects: objectsSafe,
    triggers,
    settings: {
      background: isColor(settingsRaw.background) ? settingsRaw.background : base.settings.background,
      ambientIntensity: clamp(num(settingsRaw.ambientIntensity, base.settings.ambientIntensity), 0, 6),
      sunIntensity: clamp(num(settingsRaw.sunIntensity, base.settings.sunIntensity), 0, 8),
      gravity: clamp(num(settingsRaw.gravity, base.settings.gravity), -60, 20),
      showGrid: bool(settingsRaw.showGrid, base.settings.showGrid),
      shadows: bool(settingsRaw.shadows, base.settings.shadows),
      cameraMode: settingsRaw.cameraMode === "first" ? "first" : "third",
      cameraDistance: clamp(num(settingsRaw.cameraDistance, base.settings.cameraDistance), 2, 20),
      spawnPoint: spawn
    },
    player: {
      enabled: bool(playerRaw.enabled, true),
      appearance: normalizeAppearance(playerRaw.appearance, base.player.appearance),
      walkSpeed: clamp(num(playerRaw.walkSpeed, base.player.walkSpeed), 0.5, 30),
      runSpeed: clamp(num(playerRaw.runSpeed, base.player.runSpeed), 0.5, 40),
      jumpHeight: clamp(num(playerRaw.jumpHeight, base.player.jumpHeight), 0.2, 12),
      health: clamp(num(playerRaw.health, base.player.health), 1, 10000),
      spawn
    },
    npcs,
    dialogues,
    blocks: normalizeBlocks(source.blocks),
    code: {
      javascript: typeof codeRaw.javascript === "string" ? codeRaw.javascript : base.code.javascript,
      typescript: typeof codeRaw.typescript === "string" ? codeRaw.typescript : base.code.typescript,
      lua: typeof codeRaw.lua === "string" ? codeRaw.lua : base.code.lua
    },
    ui,
    createdAt: str(source.createdAt, base.createdAt),
    updatedAt: str(source.updatedAt, base.updatedAt)
  };
}

export function cloneProject(project: GameProject): GameProject {
  return JSON.parse(JSON.stringify(project)) as GameProject;
}

export function projectSummary(project: GameProject) {
  return {
    id: project.id,
    title: project.title,
    description: project.description,
    aiGenerated: project.aiGenerated,
    updatedAt: project.updatedAt,
    objects: project.objects.length,
    npcs: project.npcs.length
  };
}
