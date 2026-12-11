import * as Blockly from "blockly";
import "blockly/blocks";
import { loadBlocksXml, registerGoldboxBlocks } from "../blocks";
import {
  cloneProject,
  createBlankProject,
  normalizeDialogue,
  normalizeNpc,
  normalizeObject,
  normalizeProject,
  normalizeTrigger,
  normalizeUiElement,
  uid
} from "../game/defaults";
import type { DialogueTree, GameProject, NpcConfig, PlayerAppearance, SceneObject, UiElement } from "../game/types";

export type AiAction = Record<string, unknown> & { op: string };

export interface AiApplyResult {
  project: GameProject;
  applied: string[];
  skipped: string[];
}

const ALLOWED_OPS = new Set([
  "setProject",
  "addObject",
  "updateObject",
  "removeObject",
  "addNpc",
  "updateNpc",
  "removeNpc",
  "addDialogue",
  "addUi",
  "addTrigger",
  "addBlocksXml",
  "setCode",
  "setPlayer",
  "setSettings"
]);

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};

const asString = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);

const uniqueName = (existing: string[], requested: string, fallback: string) => {
  const base = requested.trim() || fallback;
  if (!existing.includes(base)) return base;
  let index = 2;
  while (existing.includes(`${base} ${index}`)) index++;
  return `${base} ${index}`;
};

export function validateAiActions(raw: unknown): AiAction[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 200)
    .map((entry) => asRecord(entry))
    .filter((entry) => typeof entry.op === "string" && ALLOWED_OPS.has(entry.op))
    .map((entry) => entry as AiAction);
}

function mergeObject(existing: SceneObject, patch: Record<string, unknown>): SceneObject {
  const merged = normalizeObject({ ...existing, ...patch, id: existing.id }, 0);
  return merged ? { ...merged, id: existing.id } : existing;
}

export function xmlToSerializedBlocks(xml: string): unknown {
  registerGoldboxBlocks();
  const workspace = new Blockly.Workspace();
  try {
    loadBlocksXml(xml, workspace);
    return Blockly.serialization.workspaces.save(workspace);
  } finally {
    workspace.dispose();
  }
}

function appendBlocksXml(existing: unknown, xml: string): { blocks: unknown; error?: string } {
  if (!xml.trim()) return { blocks: existing, error: "Пустая XML-схема" };
  registerGoldboxBlocks();
  const workspace = new Blockly.Workspace();
  try {
    if (existing) Blockly.serialization.workspaces.load(existing as { [key: string]: unknown }, workspace);
    loadBlocksXml(xml, workspace);
    return { blocks: Blockly.serialization.workspaces.save(workspace) };
  } catch (error) {
    return { blocks: existing, error: error instanceof Error ? error.message : String(error) };
  } finally {
    workspace.dispose();
  }
}

export function applyAiActions(
  base: GameProject | null,
  actions: AiAction[],
  meta: { aiGenerated: boolean; provider: string; prompt: string }
): AiApplyResult {
  const project = base ? cloneProject(base) : createBlankProject("Игра от GoldBox AI");
  const applied: string[] = [];
  const skipped: string[] = [];

  for (const action of validateAiActions(actions)) {
    const op = action.op;
    try {
      switch (op) {
        case "setProject": {
          if (typeof action.title === "string" && action.title.trim()) project.title = action.title.trim().slice(0, 80);
          if (typeof action.description === "string") project.description = action.description.slice(0, 500);
          applied.push(`Название и описание проекта`);
          break;
        }
        case "setSettings": {
          const settings = asRecord(action.settings);
          project.settings = { ...project.settings, ...settings } as GameProject["settings"];
          applied.push("Настройки сцены");
          break;
        }
        case "addObject": {
          const raw = asRecord(action.object);
          const normalized = normalizeObject(raw, project.objects.length);
          if (!normalized) {
            skipped.push("addObject: некорректный объект");
            break;
          }
          normalized.name = uniqueName(project.objects.map((object) => object.name), normalized.name, "Объект");
          normalized.id = uid();
          project.objects.push(normalized);
          applied.push(`Объект «${normalized.name}»`);
          break;
        }
        case "updateObject": {
          const name = asString(action.name);
          const target = project.objects.find((object) => object.id === name || object.name === name);
          if (!target) {
            skipped.push(`updateObject: объект «${name}» не найден`);
            break;
          }
          const patch = asRecord(action.patch);
          const updated = mergeObject(target, patch);
          if (patch.name && typeof patch.name === "string") updated.name = patch.name.slice(0, 60);
          const index = project.objects.indexOf(target);
          project.objects[index] = updated;
          applied.push(`Обновлён объект «${updated.name}»`);
          break;
        }
        case "removeObject": {
          const name = asString(action.name);
          const target = project.objects.find((object) => object.id === name || object.name === name);
          if (!target || target.type === "floor") {
            skipped.push(`removeObject: объект «${name}» не найден или защищён`);
            break;
          }
          project.objects = project.objects.filter((object) => object !== target);
          applied.push(`Удалён объект «${target.name}»`);
          break;
        }
        case "addNpc": {
          const raw = asRecord(action.npc);
          const normalized = normalizeNpc(raw, project.npcs.length);
          if (!normalized) {
            skipped.push("addNpc: некорректный NPC");
            break;
          }
          normalized.name = uniqueName(project.npcs.map((npc) => npc.name), normalized.name, "NPC");
          normalized.id = uid();
          project.npcs.push(normalized);
          applied.push(`NPC «${normalized.name}»`);
          break;
        }
        case "updateNpc": {
          const name = asString(action.name);
          const target = project.npcs.find((npc) => npc.id === name || npc.name === name);
          if (!target) {
            skipped.push(`updateNpc: NPC «${name}» не найден`);
            break;
          }
          const patch = asRecord(action.patch);
          const merged = normalizeNpc({ ...target, ...patch, id: target.id }, 0) as NpcConfig;
          project.npcs = project.npcs.map((npc) => (npc === target ? { ...merged, id: target.id } : npc));
          applied.push(`Обновлён NPC «${merged.name}»`);
          break;
        }
        case "removeNpc": {
          const name = asString(action.name);
          const target = project.npcs.find((npc) => npc.id === name || npc.name === name);
          if (!target) {
            skipped.push(`removeNpc: NPC «${name}» не найден`);
            break;
          }
          project.npcs = project.npcs.filter((npc) => npc !== target);
          applied.push(`Удалён NPC «${target.name}»`);
          break;
        }
        case "addDialogue": {
          const raw = asRecord(action.dialogue);
          const id = asString(raw.id) || uid();
          const dialogue = normalizeDialogue({ ...raw, id }, id);
          if (!dialogue) {
            skipped.push("addDialogue: некорректный диалог");
            break;
          }
          project.dialogues[dialogue.id] = dialogue;
          const npcName = asString(action.npcName);
          if (npcName) {
            const npc = project.npcs.find((item) => item.name === npcName || item.id === npcName);
            if (npc) npc.dialogueId = dialogue.id;
          }
          applied.push(`Диалог «${dialogue.id}»`);
          break;
        }
        case "addUi": {
          const element = normalizeUiElement(action.element, project.ui.length);
          project.ui.push(element);
          applied.push(`Элемент интерфейса «${element.id}»`);
          break;
        }
        case "addTrigger": {
          const trigger = normalizeTrigger(action.trigger, project.triggers.length);
          project.triggers.push(trigger);
          applied.push(`Область «${trigger.name}»`);
          break;
        }
        case "addBlocksXml": {
          const xml = asString(action.xml);
          const result = appendBlocksXml(project.blocks, xml);
          if (result.error) {
            skipped.push(`addBlocksXml: ${result.error}`);
            break;
          }
          project.blocks = result.blocks;
          applied.push("Визуальные блоки");
          break;
        }
        case "setCode": {
          const language = asString(action.language);
          const code = asString(action.code);
          if (language === "javascript" || language === "typescript" || language === "lua") {
            project.code[language] = code.slice(0, 20000);
            applied.push(`Код ${language}`);
          } else {
            skipped.push(`setCode: неизвестный язык «${language}»`);
          }
          break;
        }
        case "setPlayer": {
          const patch = asRecord(action.patch);
          project.player = {
            ...project.player,
            ...patch,
            appearance: {
              ...project.player.appearance,
              ...asRecord(patch.appearance)
            }
          } as GameProject["player"];
          applied.push("Настройки игрока");
          break;
        }
        default:
          skipped.push(`Неизвестная операция «${op}»`);
      }
    } catch (error) {
      skipped.push(`${op}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  for (const npc of project.npcs) {
    if (npc.dialogueId && !project.dialogues[npc.dialogueId]) {
      npc.dialogueId = null;
      skipped.push(`NPC «${npc.name}»: диалог не найден, связь снята`);
    }
  }
  if (!Number.isFinite(project.player.spawn[1]) || project.player.spawn[1] < 0.5) {
    project.player.spawn = [project.player.spawn[0] || 0, 1, project.player.spawn[2] || 0];
    applied.push("Исправлена точка появления игрока");
  }
  if (project.blocks) {
    registerGoldboxBlocks();
    const check = new Blockly.Workspace();
    try {
      Blockly.serialization.workspaces.load(project.blocks as Record<string, unknown>, check);
    } catch {
      project.blocks = null;
      skipped.push("Блоки не прошли проверку и были отключены");
    } finally {
      check.dispose();
    }
  }

  if (meta.aiGenerated) project.aiGenerated = true;
  if (meta.prompt) {
    project.aiPrompts = [...project.aiPrompts, { prompt: meta.prompt.slice(0, 2000), at: new Date().toISOString(), provider: meta.provider }].slice(-50);
  }
  project.updatedAt = new Date().toISOString();

  const normalized = normalizeProject(project, project.title);
  normalized.aiGenerated = project.aiGenerated;
  normalized.aiPrompts = project.aiPrompts;
  return { project: normalized, applied, skipped };
}

export function collectBlockTypes(blocks: unknown): string[] {
  const types = new Set<string>();
  const walk = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    const record = value as Record<string, unknown>;
    if (typeof record.type === "string") types.add(record.type);
    Object.values(record).forEach(walk);
  };
  walk(blocks);
  return Array.from(types);
}

export function projectForPrompt(project: GameProject) {
  return {
    title: project.title,
    description: project.description,
    settings: project.settings,
    player: {
      enabled: project.player.enabled,
      walkSpeed: project.player.walkSpeed,
      runSpeed: project.player.runSpeed,
      jumpHeight: project.player.jumpHeight,
      health: project.player.health,
      spawn: project.player.spawn,
      appearance: project.player.appearance
    },
    objects: project.objects.map((object) => ({
      name: object.name,
      type: object.type,
      position: object.position,
      rotation: object.rotation,
      scale: object.scale,
      color: object.color,
      physics: object.physics
    })),
    npcs: project.npcs.map((npc) => ({
      name: npc.name,
      position: npc.position,
      behavior: npc.behavior,
      speed: npc.speed,
      waypoints: npc.waypoints,
      dialogueId: npc.dialogueId,
      lookAtPlayer: npc.lookAtPlayer,
      interactionRange: npc.interactionRange
    })),
    dialogues: Object.values(project.dialogues).map((dialogue) => ({
      id: dialogue.id,
      start: dialogue.start,
      nodes: Object.values(dialogue.nodes).map((node) => ({
        id: node.id,
        text: node.text,
        speaker: node.speaker,
        options: node.options.map((option) => ({ label: option.label, next: option.next }))
      }))
    })),
    triggers: project.triggers.map((trigger) => ({ id: trigger.id, name: trigger.name, position: trigger.position, size: trigger.size })),
    ui: project.ui.map((element) => ({ id: element.id, type: element.type, text: element.text })),
    blockTypes: collectBlockTypes(project.blocks)
  };
}

export type { DialogueTree, PlayerAppearance, UiElement };
