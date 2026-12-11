import { createBlankProject, DEFAULT_APPEARANCE, uid } from "../game/defaults";
import { xmlToSerializedBlocks } from "./actions";
import type { DialogueTree, GameProject, NpcConfig, SceneObject, TriggerZone, Vec3 } from "../game/types";

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const field = (name: string, value: string | number) => `<field name="${name}">${escapeXml(String(value))}</field>`;

interface BlockSpec {
  type: string;
  fields?: Record<string, string | number>;
  inputs?: Record<string, string>;
  statements?: Record<string, string>;
  mutation?: string;
  x?: number;
  y?: number;
  next?: string;
}

const block = (spec: BlockSpec): string => {
  const attributes = spec.x !== undefined && spec.y !== undefined ? ` x="${spec.x}" y="${spec.y}"` : "";
  const fields = Object.entries(spec.fields ?? {}).map(([name, value]) => field(name, value)).join("");
  const inputs = Object.entries(spec.inputs ?? {})
    .map(([name, value]) => `<value name="${name}">${value}</value>`)
    .join("");
  const statements = Object.entries(spec.statements ?? {})
    .map(([name, value]) => `<statement name="${name}">${value}</statement>`)
    .join("");
  const next = spec.next ? `<next>${spec.next}</next>` : "";
  return `<block type="${spec.type}"${attributes}>${spec.mutation ?? ""}${fields}${inputs}${statements}${next}</block>`;
};

const chain = (blocks: BlockSpec[]): string => {
  if (!blocks.length) return "";
  let result = "";
  for (let index = blocks.length - 1; index >= 0; index--) {
    result = block({ ...blocks[index], next: result || undefined });
  }
  return result;
};

const valueBlock = (type: string, fields: Record<string, string | number>) =>
  block({ type, fields });

const numberValue = (value: number) => valueBlock("math_number", { NUM: value });
const counterValue = (name: string) => valueBlock("goldbox_get_counter", { NAME: name });

const compare = (a: string, op: string, b: string) =>
  block({ type: "logic_compare", fields: { OP: op }, inputs: { A: a, B: b } });

const ifBlock = (condition: string, thenChain: BlockSpec[], elseChain: BlockSpec[] = []) =>
  block({
    type: "controls_if",
    mutation: elseChain.length ? '<mutation else="1"></mutation>' : undefined,
    inputs: { IF0: condition },
    statements: { DO0: chain(thenChain), ...(elseChain.length ? { ELSE: chain(elseChain) } : {}) }
  });

interface TemplateOptions {
  city: boolean;
  collect: boolean;
  door: boolean;
  quest: boolean;
  obby: boolean;
  night: boolean;
  enemies: boolean;
}

function detect(prompt: string): TemplateOptions {
  const text = prompt.toLowerCase();
  return {
    city: /город|city|улиц|здани|заброш|район|квартал/.test(text),
    collect: /собер|собира|коллекц|предмет|монет|кристалл|артефакт/.test(text),
    door: /двер|ключ|откры|проход|выход/.test(text),
    quest: /квест|задани|npc|диалог|поговор|жител|торговец/.test(text),
    obby: /паркур|прыж|платформ|obstacle|полос|препятств/.test(text),
    night: /ноч|тёмн|темн|хоррор|закат|сумерк/.test(text),
    enemies: /враг|зомби|монстр|бой|сражен|опасн/.test(text)
  };
}

function buildDialogue(npcName: string): DialogueTree {
  return {
    id: "dialogue-quest",
    start: "hello",
    nodes: {
      hello: {
        id: "hello",
        speaker: npcName,
        text: "Ты попал в этот мир не случайно. Здесь спрятаны кристаллы — они откроют путь дальше.",
        options: [
          { id: "ask", label: "Что нужно сделать?", next: "task", actions: [] },
          { id: "bye", label: "Я просто осмотрюсь", next: null, actions: [{ type: "close" }] }
        ]
      },
      task: {
        id: "task",
        speaker: npcName,
        text: "Собери три кристалла и подойди к двери на севере. Счётчик покажет прогресс.",
        options: [
          {
            id: "accept",
            label: "Принято",
            next: null,
            actions: [
              { type: "counter", name: "quest", delta: 1 },
              { type: "message", value: "Задание принято: собери 3 кристалла" },
              { type: "sound", sound: "coin" },
              { type: "close" }
            ]
          },
          { id: "later", label: "Позже", next: null, actions: [{ type: "close" }] }
        ]
      }
    }
  };
}

export function generateTemplateProject(prompt: string): GameProject {
  const options = detect(prompt);
  const project = createBlankProject(prompt.trim().slice(0, 60) || "Игра по шаблону");
  project.description = prompt.trim().slice(0, 300);
  project.title = options.city ? "Заброшенный город" : options.obby ? "Паркур" : options.night ? "Ночная локация" : "Игра по описанию";
  project.settings.background = options.night ? "#0d1117" : "#1c2027";
  project.settings.sunIntensity = options.night ? 0.9 : 2.1;
  project.settings.ambientIntensity = options.night ? 0.7 : 1.1;
  project.player.spawn = options.city ? [0, 1, 0] : [0, 1, 6];
  project.settings.spawnPoint = options.city ? [0, 1, 0] : [0, 1, 6];
  project.player.appearance = {
    ...DEFAULT_APPEARANCE,
    shirtColor: options.night ? "#3f4b5a" : "#b58b3c",
    pantsColor: options.night ? "#1f2630" : "#2f3b4a"
  };

  const objects: SceneObject[] = project.objects.slice();
  const triggers: TriggerZone[] = [];
  const events: BlockSpec[] = [];
  const addObject = (object: Omit<SceneObject, "id">) => {
    const created = { ...object, id: uid() };
    objects.push(created);
    return created;
  };

  if (options.city) {
    const colors = ["#3a3f47", "#464b54", "#2f343b", "#525862"];
    for (let index = 0; index < 12; index++) {
      const angle = (index / 12) * Math.PI * 2;
      const radius = 8 + (index % 3) * 2.5;
      const height = 3 + ((index * 7) % 5);
      addObject({
        type: "box",
        name: `Здание ${index + 1}`,
        position: [Math.cos(angle) * radius, height / 2 - 0.4, Math.sin(angle) * radius],
        rotation: [0, angle, 0],
        scale: [2.4, height, 2.4],
        color: colors[index % colors.length],
        physics: "static"
      });
    }
    addObject({
      type: "box",
      name: "Дорога",
      position: [0, -0.42, 0],
      rotation: [0, 0, 0],
      scale: [7, 0.06, 7],
      color: "#2b2e33",
      physics: "static"
    });
  }

  if (options.obby) {
    for (let index = 0; index < 5; index++) {
      addObject({
        type: "box",
        name: `Платформа ${index + 1}`,
        position: [-4 + index * 2, 0.2 + index * 0.7, -2 - index * 1.6],
        rotation: [0, 0, 0],
        scale: [1.8, 0.3, 1.8],
        color: index % 2 ? "#5b6472" : "#7a6a4a",
        physics: "static"
      });
    }
  }

  if (options.enemies) {
    const enemy = addObject({
      type: "cone",
      name: "Страж",
      position: [4, 0.6, -3],
      rotation: [0, 0, 0],
      scale: [1.1, 1.6, 1.1],
      color: "#7d3d3d",
      physics: "dynamic",
      mass: 2
    });
    triggers.push({
      id: uid(),
      name: "Зона стража",
      position: [4, 1, -3],
      size: [3, 2.5, 3],
      color: "#a13d3d",
      once: false
    });
    const zoneId = triggers[triggers.length - 1].id;
    events.push({
      type: "goldbox_on_area_enter",
      x: 420,
      y: 24,
      fields: { ZONE: zoneId },
      next: chain([
        { type: "goldbox_apply_force", fields: { TARGET: enemy.id, FX: 0, FY: 8, FZ: 0 } },
        { type: "goldbox_sound_play", fields: { SOUND: "hit", VOLUME: 0.5 } }
      ])
    });
  }

  if (options.collect) {
    for (let index = 0; index < 5; index++) {
      const crystal = addObject({
        type: "torus",
        name: `Кристалл ${index + 1}`,
        position: [-3 + index * 1.5, 0.9, 2 - (index % 2) * 2.5],
        rotation: [Math.PI / 2, 0, 0],
        scale: [0.7, 0.7, 0.7],
        color: "#d5b56b",
        physics: "static"
      });
      const zone: TriggerZone = {
        id: uid(),
        name: `Зона кристалла ${index + 1}`,
        position: [crystal.position[0], 1, crystal.position[2]],
        size: [1.8, 2.4, 1.8],
        color: "#b58b3c",
        once: true
      };
      triggers.push(zone);
      events.push({
        type: "goldbox_on_area_enter",
        x: 24,
        y: 120 + index * 150,
        fields: { ZONE: zone.id },
        next: chain([
          { type: "goldbox_counter", fields: { NAME: "score", DELTA: 1 } },
          { type: "goldbox_remove", fields: { TARGET: crystal.id } },
          { type: "goldbox_sound_play", fields: { SOUND: "coin", VOLUME: 0.7 } },
          { type: "goldbox_ui_set", fields: { ID: "quest-text", TEXT: "Кристалл собран: {score}/3" } },
          { type: "goldbox_ui_set", fields: { ID: "score-label", TEXT: "Счёт: {score}" } }
        ])
      });
    }

    events.push({
      type: "goldbox_on_start",
      x: 24,
      y: 24,
      next: chain([
        { type: "goldbox_ui_text", fields: { ID: "quest-text", TEXT: "Собери 3 кристалла", X: 4, Y: 8 } },
        { type: "goldbox_ui_text", fields: { ID: "score-label", TEXT: "Счёт: 0", X: 4, Y: 14 } },
        { type: "goldbox_log", fields: { TEXT: "Найди кристаллы и открой дверь" } }
      ])
    });
  }

  if (options.door) {
    const door = addObject({
      type: "box",
      name: "Дверь",
      position: [0, 1.4, -7],
      rotation: [0, 0, 0],
      scale: [2.2, 2.8, 0.3],
      color: "#6b5432",
      physics: "static"
    });
    const zone: TriggerZone = {
      id: uid(),
      name: "Зона двери",
      position: [0, 1, -5.4],
      size: [3, 2.5, 2],
      color: "#c7a65e",
      once: false
    };
    triggers.push(zone);
    events.push({
      type: "goldbox_on_area_enter",
      x: 420,
      y: 220,
      fields: { ZONE: zone.id },
      next: ifBlock(
        compare(counterValue("score"), "GTE", numberValue(3)),
        [
          { type: "goldbox_move", fields: { TARGET: door.id, DX: 0, DY: 3.2, DZ: 0 } },
          { type: "goldbox_sound_play", fields: { SOUND: "door", VOLUME: 0.7 } },
          { type: "goldbox_ui_set", fields: { ID: "quest-text", TEXT: "Дверь открыта. Ты победил!" } }
        ],
        [{ type: "goldbox_ui_set", fields: { ID: "quest-text", TEXT: "Нужно 3 кристалла" } }]
      )
    });
  }

  if (options.quest || options.city || options.door) {
    const npc: NpcConfig = {
      id: uid(),
      name: "Хранитель",
      position: [2.5, 0, 3.5],
      rotationY: Math.PI,
      scale: 1,
      appearance: {
        ...DEFAULT_APPEARANCE,
        shirtColor: options.night ? "#4a5a6b" : "#3f6b4f",
        hairColor: "#1a1a1a",
        accessory: "hat",
        accessoryColor: "#8a765b"
      },
      behavior: "guard",
      speed: 2,
      waypoints: [],
      lookAtPlayer: true,
      interactionRange: 2.8,
      dialogueId: "dialogue-quest",
      health: 100
    };
    project.npcs.push(npc);
    project.dialogues["dialogue-quest"] = buildDialogue("Хранитель");
    events.push({
      type: "goldbox_on_interact",
      x: 420,
      y: 420,
      fields: { NPC: npc.id },
      next: chain([{ type: "goldbox_sound_play", fields: { SOUND: "click", VOLUME: 0.4 } }])
    });
  }

  project.objects = objects;
  project.triggers = triggers;
  project.ui = [
    {
      id: "quest-text",
      type: "text",
      text: options.collect ? "Собери 3 кристалла" : "Исследуй мир",
      x: 3,
      y: 6,
      color: "#e7e2d4",
      background: "#0d1017b3",
      fontSize: 15,
      visible: true
    },
    {
      id: "hint",
      type: "text",
      text: "WASD — движение · Shift — бег · Space — прыжок · E — взаимодействие · V — камера",
      x: 2,
      y: 92,
      color: "#c8c2b4",
      background: "#0d1017cc",
      fontSize: 12,
      visible: true
    }
  ];
  const xml = `<xml xmlns="https://developers.google.com/blockly/xml">${events.map((event) => block(event)).join("")}</xml>`;
  project.blocks = xmlToSerializedBlocks(xml);

  return project;
}

export const TEMPLATE_PROVIDER = "template";
