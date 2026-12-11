import { describe, expect, it } from "vitest";
import * as Blockly from "blockly";
import { createBlankProject, createEmptyProject, createStarterBlocks, normalizeProject } from "../src/game/defaults";
import { registerGoldboxBlocks } from "../src/blocks";
import { applyAiActions, validateAiActions, xmlToSerializedBlocks } from "../src/ai/actions";
import { generateTemplateProject } from "../src/ai/templates";

describe("project normalization", () => {
  it("migrates a legacy project without losing its objects", () => {
    const legacy = {
      id: "legacy-1",
      title: "Старый проект",
      objects: [
        { id: "floor", type: "floor", name: "Ground", position: [0, -0.55, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: "#303030" },
        { id: "crate", type: "box", name: "Ящик", position: [1, 1, 2], rotation: [0, 0, 0], scale: [1, 1, 1], color: "#8a765b" }
      ]
    };
    const project = normalizeProject(legacy);
    expect(project.version).toBe(3);
    expect(project.id).toBe("legacy-1");
    expect(project.title).toBe("Старый проект");
    expect(project.objects).toHaveLength(2);
    expect(project.player.enabled).toBe(true);
    expect(project.npcs).toEqual([]);
    expect(project.aiGenerated).toBe(false);
  });

  it("clamps invalid values and repairs colors", () => {
    const project = normalizeProject({
      objects: [{ id: "x", type: "sphere", name: "", position: ["a", 2, null], scale: [0, -1, 1], color: "red" }],
      player: { walkSpeed: 9999, runSpeed: -5, jumpHeight: 100, health: 0 },
      settings: { gravity: -999, background: "nope" }
    });
    const sphere = project.objects.find((object) => object.id === "x");
    expect(sphere?.position).toEqual([0, 2, 0]);
    expect(sphere?.scale[0]).toBeGreaterThan(0);
    expect(sphere?.color).toMatch(/^#/);
    expect(project.player.walkSpeed).toBeLessThanOrEqual(30);
    expect(project.player.runSpeed).toBeGreaterThan(0);
    expect(project.settings.gravity).toBeGreaterThanOrEqual(-60);
  });

  it("keeps the AI flag after edits and reloads", () => {
    const project = createEmptyProject("AI");
    project.aiGenerated = true;
    project.aiPrompts.push({ prompt: "город", at: new Date().toISOString(), provider: "openai-compatible" });
    const restored = normalizeProject(project);
    expect(restored.aiGenerated).toBe(true);
    expect(restored.aiPrompts[0].prompt).toBe("город");
  });

  it("creates a blank project with only a floor", () => {
    const project = createBlankProject("Пусто");
    expect(project.objects).toHaveLength(1);
    expect(project.objects[0].type).toBe("floor");
    expect(project.npcs).toHaveLength(0);
    expect(project.blocks).toBeNull();
    expect(project.ui).toHaveLength(0);
  });
});

describe("AI actions", () => {
  const base = createEmptyProject("База");
  base.objects = base.objects.filter((object) => object.type === "floor");
  base.npcs = [];
  base.dialogues = {};
  base.ui = [];
  base.triggers = [];
  base.blocks = null;

  it("applies actions without deleting existing content", () => {
    const result = applyAiActions(base, [
      { op: "addObject", object: { type: "box", name: "Дом", position: [2, 1, 0], scale: [2, 2, 2], color: "#444444" } },
      { op: "addObject", object: { type: "sphere", name: "Шар", position: [-2, 1, 0] } },
      { op: "updateObject", name: "Шар", patch: { position: [0, 3, 0], color: "#d5b56b" } },
      { op: "addNpc", npc: { name: "Торговец", position: [1, 0, 2], behavior: "guard" } },
      { op: "addDialogue", dialogue: { id: "dlg", start: "a", nodes: { a: { id: "a", text: "Привет", options: [] } } }, npcName: "Торговец" },
      { op: "addUi", element: { id: "score", type: "text", text: "Счёт" } },
      { op: "addTrigger", trigger: { id: "zone", name: "Зона", position: [0, 1, 0], size: [2, 2, 2] } },
      { op: "setPlayer", patch: { walkSpeed: 6 } },
      { op: "setProject", title: "Игра AI", description: "Описание" }
    ], { aiGenerated: true, provider: "test", prompt: "сделай игру" });

    expect(result.project.objects.find((object) => object.name === "Шар")?.position).toEqual([0, 3, 0]);
    expect(result.project.objects.find((object) => object.name === "Дом")).toBeTruthy();
    expect(result.project.npcs[0].name).toBe("Торговец");
    expect(result.project.npcs[0].dialogueId).toBe("dlg");
    expect(result.project.ui[0].id).toBe("score");
    expect(result.project.triggers[0].id).toBe("zone");
    expect(result.project.player.walkSpeed).toBe(6);
    expect(result.project.title).toBe("Игра AI");
    expect(result.project.aiGenerated).toBe(true);
    expect(result.project.aiPrompts[0].provider).toBe("test");
  });

  it("protects the floor and skips unknown operations", () => {
    const result = applyAiActions(base, [
      { op: "removeObject", name: "Ground" },
      { op: "removeObject", name: "Несуществующий" },
      { op: "dropDatabase" },
      { op: "addObject", object: { type: "cone", name: "Конус" } }
    ], { aiGenerated: false, provider: "test", prompt: "" });
    expect(result.project.objects.some((object) => object.type === "floor")).toBe(true);
    expect(result.project.objects.some((object) => object.name === "Конус")).toBe(true);
    expect(result.skipped.length).toBeGreaterThan(0);
    expect(result.project.aiGenerated).toBe(false);
  });

  it("validates action lists", () => {
    expect(validateAiActions("nope")).toEqual([]);
    expect(validateAiActions([{ op: "addObject" }, { op: "unknown" }])).toHaveLength(1);
  });

  it("imports Blockly XML into real serialized blocks", () => {
    const blocks = xmlToSerializedBlocks(`
      <xml xmlns="https://developers.google.com/blockly/xml">
        <block type="goldbox_on_start" x="20" y="20">
          <next><block type="goldbox_log"><field name="TEXT">Привет</field></block></next>
        </block>
      </xml>`);
    expect(JSON.stringify(blocks)).toContain("goldbox_on_start");
    expect(JSON.stringify(blocks)).toContain("Привет");
  });

  it("adds blocks to an existing project", () => {
    const result = applyAiActions(base, [
      {
        op: "addBlocksXml",
        xml: `<xml xmlns="https://developers.google.com/blockly/xml"><block type="goldbox_on_start" x="10" y="10"><next><block type="goldbox_log"><field name="TEXT">Старт</field></block></next></block></xml>`
      }
    ], { aiGenerated: true, provider: "test", prompt: "старт" });
    expect(JSON.stringify(result.project.blocks)).toContain("Старт");
  });
});

describe("template generator", () => {
  it("builds a playable city project with collectibles, NPC and real blocks", () => {
    const project = generateTemplateProject("Создай 3D-игру про заброшенный город, где игрок собирает кристаллы и открывает дверь");
    expect(project.objects.length).toBeGreaterThan(10);
    expect(project.objects.some((object) => object.name === "Дверь")).toBe(true);
    expect(project.objects.some((object) => object.name.startsWith("Кристалл"))).toBe(true);
    expect(project.npcs.length).toBeGreaterThan(0);
    expect(project.npcs[0].dialogueId).toBe("dialogue-quest");
    expect(Object.keys(project.dialogues)).toContain("dialogue-quest");
    expect(project.triggers.length).toBeGreaterThan(3);
    expect(project.blocks).not.toBeNull();
    expect(JSON.stringify(project.blocks)).toContain("goldbox_on_area_enter");
    expect(project.aiGenerated).toBe(false);
  });

  it("supports an obby request", () => {
    const project = generateTemplateProject("Сделай паркур с платформами");
    expect(project.objects.some((object) => object.name.startsWith("Платформа"))).toBe(true);
  });
});

describe("starter blocks", () => {
  it("migrates legacy flat block state", () => {
    const starter = createStarterBlocks() as { blocks: { languageVersion: number; blocks: unknown[] } };
    const legacy = { ...createEmptyProject(), blocks: starter.blocks };
    const normalized = normalizeProject(legacy);
    const state = normalized.blocks as { blocks?: { blocks?: unknown[] } };
    expect(state.blocks?.blocks).toHaveLength(2);
    const workspace = new Blockly.Workspace();
    expect(() => Blockly.serialization.workspaces.load(state as Record<string, unknown>, workspace)).not.toThrow();
    workspace.dispose();
  });

  it("loads into a Blockly workspace without errors", () => {
    registerGoldboxBlocks();
    const workspace = new Blockly.Workspace();
    expect(() => Blockly.serialization.workspaces.load(createStarterBlocks() as Record<string, unknown>, workspace)).not.toThrow();
    expect(workspace.getTopBlocks(false).length).toBeGreaterThan(0);
    workspace.dispose();
  });
});
