import { useEffect, useMemo, useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import * as Blockly from "blockly";
import "blockly/blocks";
import {
  Box, Blocks, Code2, Play, Square, Save, Upload, Plus, Layers3, Settings2, Cuboid, Globe2,
  Move, RotateCw, Maximize2, Trash2, Copy, User, MessageSquare, Monitor, MapPin, Search,
  FolderOpen, Download, SlidersHorizontal, Sparkles, Circle, Undo2, Redo2
} from "lucide-react";
import { createScene, type EditorExtras, type SceneHandle, type TransformMode } from "../engine";
import {
  ACCESSORY_OPTIONS,
  BODY_OPTIONS,
  CLOTH_COLORS,
  DEFAULT_APPEARANCE,
  newDialogue,
  newNpc,
  newObject,
  newTrigger,
  newUiElement,
  OBJECT_TYPES,
  uid
} from "../game/defaults";
import type { GameProject, NpcConfig, SceneObject, TriggerZone, UiElement, Vec3 } from "../game/types";
import { BLOCK_CATALOG, buildToolbox, collectSerializedDropdownValues, registerGoldboxBlocks, resetBlockOptionsProviders, setBlockOptionsProviders } from "../blocks";
import { runJavaScript, runLua, type RunHandle, type RuntimeCommand } from "../runtime";
import { CharacterEditor } from "../components/CharacterEditor";
import { DialogueEditor } from "../components/DialogueEditor";

export type StudioLanguage = "blocks" | "javascript" | "typescript" | "lua";
type InspectorTab = "object" | "scene" | "player" | "npc" | "ui";

const goldboxBlocklyTheme = Blockly.Theme.defineTheme("goldbox-dark-studio", {
  name: "goldbox-dark-studio",
  base: Blockly.Themes.Classic,
  categoryStyles: {
    goldbox_event_category: { colour: "#8a7346" },
    goldbox_action_category: { colour: "#5f6b7a" },
    logic_category: { colour: "#6f6f6f" },
    math_category: { colour: "#6f6f6f" },
    text_category: { colour: "#6b6b5a" },
    loop_category: { colour: "#5c5f70" },
    variable_category: { colour: "#6b6b5a" },
    procedure_category: { colour: "#5c5f70" }
  },
  blockStyles: {
    logic_blocks: { colourPrimary: "#6f6f6f", colourSecondary: "#606060", colourTertiary: "#515151" },
    math_blocks: { colourPrimary: "#6f6f6f", colourSecondary: "#606060", colourTertiary: "#515151" },
    text_blocks: { colourPrimary: "#6b6b5a", colourSecondary: "#5c5c4d", colourTertiary: "#4d4d40" },
    loop_blocks: { colourPrimary: "#5c5f70", colourSecondary: "#4e5161", colourTertiary: "#414452" },
    variable_blocks: { colourPrimary: "#6b6b5a", colourSecondary: "#5c5c4d", colourTertiary: "#4d4d40" },
    procedure_blocks: { colourPrimary: "#5c5f70", colourSecondary: "#4e5161", colourTertiary: "#414452" }
  },
  componentStyles: {
    workspaceBackgroundColour: "#131820",
    toolboxBackgroundColour: "#171e28",
    toolboxForegroundColour: "#d8dce3",
    flyoutBackgroundColour: "#1b222d",
    flyoutForegroundColour: "#e2e5eb",
    flyoutOpacity: 1,
    scrollbarColour: "#59616e",
    scrollbarOpacity: 0.55,
    insertionMarkerColour: "#c5c9d0",
    insertionMarkerOpacity: 0.25,
    cursorColour: "#e0e3e8"
  }
});

const OBJECT_PALETTE = ["#b58b3c", "#d5b56b", "#8b929b", "#555b66", "#d7d7d7", "#687b69", "#7d91a8", "#8c7474", "#282828"];

function NumberInput({
  value,
  onChange,
  step = 0.1,
  min,
  max
}: {
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  return (
    <input
      type="number"
      step={step}
      min={min}
      max={max}
      value={Number.isFinite(value) ? value : 0}
      onChange={(event) => onChange(Number(event.target.value))}
    />
  );
}

export function StudioPage({
  project,
  onChange,
  onPlay,
  notify,
  onExport,
  onImport,
  onOpenSettings,
  onOpenProjects,
  language,
  onLanguageChange
}: {
  project: GameProject;
  onChange: (updater: (project: GameProject) => GameProject) => void;
  onPlay: (project?: GameProject) => void;
  notify: (message: string) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onOpenSettings: () => void;
  onOpenProjects: () => void;
  language: StudioLanguage;
  onLanguageChange: (language: StudioLanguage) => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SceneHandle | null>(null);
  const blocksHostRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const blockSaveTimer = useRef<number | null>(null);
  const blockSearchOffset = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const runtimeHandleRef = useRef<RunHandle | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const projectRef = useRef(project);
  projectRef.current = project;

  const [selectedObjectId, setSelectedObjectId] = useState<string>(() => project.objects.find((object) => object.type !== "floor")?.id ?? "floor");
  const [selectedNpcId, setSelectedNpcId] = useState<string | null>(null);
  const [selectedTriggerId, setSelectedTriggerId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("object");
  const [transformMode, setTransformMode] = useState<TransformMode>("translate");
  const [showCode, setShowCode] = useState(true);
  const [appearanceModal, setAppearanceModal] = useState<{ type: "player" } | { type: "npc"; npcId: string } | null>(null);
  const [dialogueNpcId, setDialogueNpcId] = useState<string | null>(null);
  const [blockSearch, setBlockSearch] = useState("");
  const [runningCode, setRunningCode] = useState(false);
  const [blockHistory, setBlockHistory] = useState({ undo: 0, redo: 0 });

  const selectedObject = useMemo(() => project.objects.find((object) => object.id === selectedObjectId) ?? null, [project.objects, selectedObjectId]);
  const selectedNpc = useMemo(() => project.npcs.find((npc) => npc.id === selectedNpcId) ?? null, [project.npcs, selectedNpcId]);
  const selectedTrigger = useMemo(() => project.triggers.find((trigger) => trigger.id === selectedTriggerId) ?? null, [project.triggers, selectedTriggerId]);
  const dialogueNpc = useMemo(() => project.npcs.find((npc) => npc.id === dialogueNpcId) ?? null, [project.npcs, dialogueNpcId]);

  const extras: EditorExtras = useMemo(
    () => ({
      settings: project.settings,
      npcs: project.npcs,
      triggers: project.triggers,
      spawnPoint: project.player.spawn,
      selectedNpcId,
      selectedTriggerId
    }),
    [project.settings, project.npcs, project.triggers, project.player.spawn, selectedNpcId, selectedTriggerId]
  );
  const extrasRef = useRef(extras);
  extrasRef.current = extras;

  useEffect(() => {
    const host = viewportRef.current;
    if (!host) return;
    const handle = createScene(
      host,
      project.objects,
      selectedObjectId,
      transformMode,
      {
        onSelect: (id) => {
          setSelectedObjectId(id);
          setSelectedNpcId(null);
          setSelectedTriggerId(null);
          setInspectorTab("object");
        },
        onTransform: (id, patch) => {
          onChangeRef.current((current) => ({
            ...current,
            objects: current.objects.map((object) => (object.id === id ? { ...object, ...patch } : object))
          }));
        },
        onSelectNpc: (id) => {
          setSelectedNpcId(id);
          setSelectedTriggerId(null);
          setInspectorTab("npc");
        },
        onTransformNpc: (id, position) => {
          onChangeRef.current((current) => ({
            ...current,
            npcs: current.npcs.map((npc) => (npc.id === id ? { ...npc, position } : npc))
          }));
        },
        onSelectTrigger: (id) => {
          setSelectedTriggerId(id);
          setSelectedNpcId(null);
          setInspectorTab("scene");
        }
      },
      extrasRef.current
    );
    sceneRef.current = handle;
    return () => {
      handle.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneRef.current?.sync(project.objects);
  }, [project.objects]);

  useEffect(() => {
    sceneRef.current?.syncExtras(extras);
  }, [extras]);

  useEffect(() => {
    sceneRef.current?.setMode(transformMode);
  }, [transformMode]);

  useEffect(() => {
    if (language !== "blocks" || !showCode || !blocksHostRef.current) return;
    registerGoldboxBlocks();
    const withExtras = (options: [string, string][]) => {
      const extras = collectSerializedDropdownValues(projectRef.current.blocks);
      for (const value of extras) {
        if (!options.some((option) => option[1] === value)) options.push([value, value]);
      }
      return options;
    };
    setBlockOptionsProviders({
      objects: () => {
        const current = projectRef.current;
        return withExtras([
          ["Выбранный объект", "selected"],
          ["Все объекты", "all"],
          ...current.objects.map((object) => [object.name, object.id] as [string, string])
        ]);
      },
      npcs: () => {
        const current = projectRef.current;
        return withExtras([
          ["Любой NPC", "any"],
          ...current.npcs.map((npc) => [npc.name, npc.id] as [string, string])
        ]);
      },
      zones: () => {
        const current = projectRef.current;
        return withExtras([
          ["Любая область", "any"],
          ...current.triggers.map((trigger) => [trigger.name, trigger.id] as [string, string])
        ]);
      },
      dialogues: () => {
        const current = projectRef.current;
        return withExtras([
          ["Не выбран", ""],
          ...Object.keys(current.dialogues).map((id) => [id, id] as [string, string])
        ]);
      }
    });
    const workspace = Blockly.inject(blocksHostRef.current, {
      theme: goldboxBlocklyTheme,
      toolbox: buildToolbox(),
      grid: { spacing: 24, length: 3, colour: "#343b46", snap: true },
      zoom: { controls: true, wheel: true, startScale: 0.9, maxScale: 1.6, minScale: 0.5 },
      trashcan: true,
      move: { scrollbars: true, drag: true, wheel: true }
    });
    workspaceRef.current = workspace;
    if (project.blocks) {
      try {
        Blockly.serialization.workspaces.load(project.blocks as { [key: string]: unknown }, workspace);
      } catch (error) {
        notify(`Не удалось загрузить блоки: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    setBlockHistory({ undo: workspace.getUndoStack().length, redo: workspace.getRedoStack().length });
    const listener = (event: Blockly.Events.Abstract) => {
      refreshBlockHistory();
      if (event.isUiEvent) return;
      if (blockSaveTimer.current) window.clearTimeout(blockSaveTimer.current);
      blockSaveTimer.current = window.setTimeout(() => {
        const current = workspaceRef.current;
        if (!current) return;
        const serialized = Blockly.serialization.workspaces.save(current);
        onChangeRef.current((value) => ({ ...value, blocks: serialized }));
      }, 500);
    };
    workspace.addChangeListener(listener);
    Blockly.svgResize(workspace);
    return () => {
      if (blockSaveTimer.current) window.clearTimeout(blockSaveTimer.current);
      const serialized = Blockly.serialization.workspaces.save(workspace);
      onChangeRef.current((value) => ({ ...value, blocks: serialized }));
      workspaceRef.current = null;
      workspace.dispose();
      resetBlockOptionsProviders();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, showCode, project.id]);

  useEffect(() => {
    if (language === "blocks") return;
    if (runtimeHandleRef.current) {
      runtimeHandleRef.current.stop();
      runtimeHandleRef.current = null;
      setRunningCode(false);
    }
  }, [language]);

  useEffect(
    () => () => {
      runtimeHandleRef.current?.stop();
    },
    []
  );

  const update = (updater: (project: GameProject) => GameProject) => onChange(updater);

  const updateObject = (id: string, patch: Partial<SceneObject>) => {
    update((current) => ({ ...current, objects: current.objects.map((object) => (object.id === id ? { ...object, ...patch } : object)) }));
  };

  const updateNpc = (id: string, patch: Partial<NpcConfig>) => {
    update((current) => ({ ...current, npcs: current.npcs.map((npc) => (npc.id === id ? { ...npc, ...patch } : npc)) }));
  };

  const updateTrigger = (id: string, patch: Partial<TriggerZone>) => {
    update((current) => ({ ...current, triggers: current.triggers.map((trigger) => (trigger.id === id ? { ...trigger, ...patch } : trigger)) }));
  };

  const updateUi = (id: string, patch: Partial<UiElement>) => {
    update((current) => ({ ...current, ui: current.ui.map((element) => (element.id === id ? { ...element, ...patch } : element)) }));
  };

  const addObject = (type: SceneObject["type"]) => {
    const created = newObject(type, project.objects.length + 1);
    update((current) => ({ ...current, objects: [...current.objects, created] }));
    setSelectedObjectId(created.id);
    setSelectedNpcId(null);
    setSelectedTriggerId(null);
    setInspectorTab("object");
  };

  const addNpc = () => {
    const created = newNpc(project.npcs.length + 1);
    created.position = [project.player.spawn[0] + 1.5, 0, project.player.spawn[2]];
    update((current) => ({ ...current, npcs: [...current.npcs, created] }));
    setSelectedNpcId(created.id);
    setSelectedObjectId("");
    setInspectorTab("npc");
  };

  const duplicateNpc = (npc: NpcConfig) => {
    const copy: NpcConfig = {
      ...JSON.parse(JSON.stringify(npc)),
      id: uid(),
      name: `${npc.name} копия`,
      position: [npc.position[0] + 1, npc.position[1], npc.position[2] + 1]
    };
    update((current) => ({ ...current, npcs: [...current.npcs, copy] }));
    setSelectedNpcId(copy.id);
  };

  const handleRuntimeCommand = (command: RuntimeCommand) => {
    if (command.type === "log") {
      notify(command.message);
      return;
    }
    update((current) => {
      if (command.type === "create") {
        const created: SceneObject = {
          id: command.id,
          type: command.objectType,
          name: command.name || `${command.objectType} ${current.objects.length}`,
          position: command.position || [0, 0.5, 0],
          rotation: [0, 0, 0],
          scale: command.scale || [1, 1, 1],
          color: command.color || "#b58b3c",
          physics: "static"
        };
        return { ...current, objects: [...current.objects, created] };
      }
      if (command.type === "remove") {
        return { ...current, objects: current.objects.filter((object) => object.id !== command.id || object.type === "floor") };
      }
      if (command.type === "move") {
        return {
          ...current,
          objects: current.objects.map((object) =>
            object.id === command.id
              ? {
                  ...object,
                  position: [
                    object.position[0] + command.dx,
                    object.position[1] + command.dy,
                    object.position[2] + command.dz
                  ] as Vec3
                }
              : object
          )
        };
      }
      if (command.type === "rotate") {
        return {
          ...current,
          objects: current.objects.map((object) => {
            if (object.id !== command.id) return object;
            const rotation = [...object.rotation] as Vec3;
            rotation[command.axis] += command.radians;
            return { ...object, rotation };
          })
        };
      }
      if (command.type === "scale") {
        return {
          ...current,
          objects: current.objects.map((object) =>
            object.id === command.id
              ? { ...object, scale: object.scale.map((value) => Math.max(0.05, value * command.factor)) as Vec3 }
              : object
          )
        };
      }
      if (command.type === "setColor") {
        return { ...current, objects: current.objects.map((object) => (object.id === command.id ? { ...object, color: command.color } : object)) };
      }
      return current;
    });
  };

  const stopCode = () => {
    runtimeHandleRef.current?.stop();
    runtimeHandleRef.current = null;
    setRunningCode(false);
  };

  const refreshBlockHistory = () => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    setBlockHistory({ undo: workspace.getUndoStack().length, redo: workspace.getRedoStack().length });
  };

  const undoBlocks = () => {
    workspaceRef.current?.undo(false);
    refreshBlockHistory();
  };

  const redoBlocks = () => {
    workspaceRef.current?.undo(true);
    refreshBlockHistory();
  };

  const playGame = () => {
    let snapshot = project;
    const workspace = workspaceRef.current;
    if (workspace) {
      try {
        snapshot = { ...project, blocks: Blockly.serialization.workspaces.save(workspace) };
        onChangeRef.current(() => snapshot);
      } catch {
        snapshot = project;
      }
    }
    onPlay(snapshot);
  };

  const runCode = async () => {
    if (language === "blocks") {
      playGame();
      return;
    }
    stopCode();
    setRunningCode(true);
    const code = project.code[language];
    const callbacks = {
      onCommand: handleRuntimeCommand,
      onFinish: (error?: string) => {
        setRunningCode(false);
        runtimeHandleRef.current = null;
        if (error) notify(error);
        else notify("Скрипт завершён");
      }
    };
    try {
      if (language === "lua") {
        runtimeHandleRef.current = await runLua({
          language: "lua",
          code,
          objects: project.objects,
          selectedId: selectedObjectId,
          callbacks
        });
      } else {
        runtimeHandleRef.current = runJavaScript({
          language: "javascript",
          code,
          objects: project.objects,
          selectedId: selectedObjectId,
          callbacks
        });
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "Не удалось запустить скрипт");
      setRunningCode(false);
    }
  };

  const createBlockFromSearch = (type: string) => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    try {
      const created = workspace.newBlock(type);
      created.initSvg();
      created.render();
      const offset = blockSearchOffset.current++ % 8;
      created.moveBy(60 + offset * 24, 60 + offset * 24);
      Blockly.Events.fire(new Blockly.Events.BlockCreate(created));
      created.select();
      setBlockSearch("");
    } catch (error) {
      notify(`Не удалось создать блок: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const blockResults = blockSearch.trim()
    ? BLOCK_CATALOG.filter((entry) => `${entry.summary} ${entry.type} ${entry.category}`.toLowerCase().includes(blockSearch.trim().toLowerCase())).slice(0, 8)
    : [];

  return (
    <main className="studio">
      <div className="studio-toolbar">
        <div className="toolbar-group">
          <button className={transformMode === "translate" ? "tool-btn selected-tool" : "tool-btn"} onClick={() => setTransformMode("translate")}><Move size={15} /> Двигать</button>
          <button className={transformMode === "rotate" ? "tool-btn selected-tool" : "tool-btn"} onClick={() => setTransformMode("rotate")}><RotateCw size={15} /> Вращать</button>
          <button className={transformMode === "scale" ? "tool-btn selected-tool" : "tool-btn"} onClick={() => setTransformMode("scale")}><Maximize2 size={15} /> Размер</button>
          {OBJECT_TYPES.map((type) => (
            <button key={type.value} className="tool-btn" onClick={() => addObject(type.value)}><Plus size={15} /> {type.label}</button>
          ))}
          <button className="tool-btn" onClick={() => fileInputRef.current?.click()}><Upload size={15} /> Импорт</button>
          <button className="tool-btn" onClick={onExport}><Download size={15} /> Экспорт</button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.goldbox.json,application/json"
            style={{ display: "none" }}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onImport(file);
              event.target.value = "";
            }}
          />
        </div>
        <div className="toolbar-group">
          <button className="tool-btn" onClick={onOpenProjects}><FolderOpen size={15} /> Проекты</button>
          <button className="run-btn" onClick={playGame}><Play size={14} /> Запустить игру</button>
          <button className="icon-btn" onClick={() => setShowCode(!showCode)} title="Показать/скрыть редактор кода"><Code2 size={16} /></button>
        </div>
      </div>

      <div className="editor-layout">
        <section className="viewport-panel">
          <div className="panel-heading"><span><Globe2 size={14} /> СЦЕНА</span><span className="live-label">3D VIEWPORT · {project.objects.length} объектов</span></div>
          <div className="viewport" ref={viewportRef}>
            <div className="viewport-hint">Клик — выбрать · Перетаскивай оси · Колесо — масштаб</div>
            <div className="axis-label">X&nbsp; Y&nbsp; Z</div>
          </div>
          <div className="viewport-footer">
            <span><span className="green-dot" /> {project.player.enabled ? "Игрок активен" : "Игрок выключен"}</span>
            <span>NPC: {project.npcs.length} · Области: {project.triggers.length}</span>
          </div>
        </section>

        <aside className="inspector">
          <div className="inspector-tabs">
            {([
              ["object", "Объект", Cuboid],
              ["scene", "Сцена", SlidersHorizontal],
              ["player", "Игрок", User],
              ["npc", "NPC", MessageSquare],
              ["ui", "UI", Monitor]
            ] as [InspectorTab, string, typeof Cuboid][]).map(([id, label, Icon]) => (
              <button key={id} className={inspectorTab === id ? "inspector-tab active" : "inspector-tab"} onClick={() => setInspectorTab(id)}>
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>

          {inspectorTab === "object" && (
            <>
              <div className="panel-heading"><span><Layers3 size={14} /> ИЕРАРХИЯ</span><button className="mini-icon" onClick={() => addObject("box")}><Plus size={14} /></button></div>
              <div className="object-list hierarchy">
                {project.objects.map((object) => (
                  <button
                    key={object.id}
                    className={selectedObjectId === object.id && !selectedNpcId ? "object-row selected" : "object-row"}
                    onClick={() => { setSelectedObjectId(object.id); setSelectedNpcId(null); setSelectedTriggerId(null); }}
                  >
                    <Box size={14} /><span>{object.name}</span>
                  </button>
                ))}
                {project.npcs.map((npc) => (
                  <button
                    key={npc.id}
                    className={selectedNpcId === npc.id ? "object-row selected" : "object-row"}
                    onClick={() => { setSelectedNpcId(npc.id); setInspectorTab("npc"); }}
                  >
                    <User size={14} /><span>{npc.name}</span>
                  </button>
                ))}
                {project.triggers.map((trigger) => (
                  <button
                    key={trigger.id}
                    className={selectedTriggerId === trigger.id ? "object-row selected" : "object-row"}
                    onClick={() => { setSelectedTriggerId(trigger.id); setInspectorTab("scene"); }}
                  >
                    <MapPin size={14} /><span>{trigger.name}</span>
                  </button>
                ))}
              </div>
              <div className="panel-heading properties-heading"><span><Settings2 size={14} /> СВОЙСТВА</span></div>
              {selectedObject ? (
                <div className="properties">
                  <label>Имя<input value={selectedObject.name} onChange={(event) => updateObject(selectedObject.id, { name: event.target.value })} /></label>
                  {selectedObject.type !== "floor" && (
                    <label>Форма
                      <select value={selectedObject.type} onChange={(event) => updateObject(selectedObject.id, { type: event.target.value as SceneObject["type"] })}>
                        {OBJECT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                      </select>
                    </label>
                  )}
                  <label>Физика
                    <select value={selectedObject.physics ?? "static"} onChange={(event) => updateObject(selectedObject.id, { physics: event.target.value as SceneObject["physics"] })}>
                      <option value="static">Статичная</option>
                      <option value="dynamic">Динамическая</option>
                      <option value="none">Без физики</option>
                    </select>
                  </label>
                  {selectedObject.physics === "dynamic" && (
                    <label>Масса<NumberInput value={selectedObject.mass ?? 1} min={0.05} onChange={(value) => updateObject(selectedObject.id, { mass: value })} /></label>
                  )}
                  <label className="checkbox-row">
                    <input type="checkbox" checked={selectedObject.visible !== false} onChange={(event) => updateObject(selectedObject.id, { visible: event.target.checked })} />
                    Видимый
                  </label>
                  <div className="color-property">
                    <span>ЦВЕТ ОБЪЕКТА</span>
                    <div className="color-palette">
                      {OBJECT_PALETTE.map((color) => (
                        <button key={color} type="button" className={selectedObject.color.toLowerCase() === color ? "color-swatch active" : "color-swatch"} style={{ background: color }} onClick={() => updateObject(selectedObject.id, { color })} />
                      ))}
                      <label className="custom-color" title="Свой цвет"><span>+</span>
                        <input type="color" value={selectedObject.color} onChange={(event) => updateObject(selectedObject.id, { color: event.target.value })} />
                      </label>
                    </div>
                    <small className="color-hex">{selectedObject.color.toUpperCase()}</small>
                  </div>
                  <div className="prop-caption">ПОЗИЦИЯ</div>
                  {(["X", "Y", "Z"] as const).map((axis, index) => (
                    <label className="axis-input" key={axis}><span>{axis}</span>
                      <NumberInput value={selectedObject.position[index]} onChange={(value) => {
                        const position = [...selectedObject.position] as Vec3;
                        position[index] = value;
                        updateObject(selectedObject.id, { position });
                      }} />
                    </label>
                  ))}
                  <div className="prop-caption">МАСШТАБ</div>
                  {(["X", "Y", "Z"] as const).map((axis, index) => (
                    <label className="axis-input" key={"s" + axis}><span>{axis}</span>
                      <NumberInput min={0.01} value={selectedObject.scale[index]} onChange={(value) => {
                        const scale = [...selectedObject.scale] as Vec3;
                        scale[index] = Math.max(0.01, value);
                        updateObject(selectedObject.id, { scale });
                      }} />
                    </label>
                  ))}
                  <div className="prop-caption">ВРАЩЕНИЕ (РАДИАНЫ)</div>
                  {(["X", "Y", "Z"] as const).map((axis, index) => (
                    <label className="axis-input" key={"r" + axis}><span>{axis}</span>
                      <NumberInput value={selectedObject.rotation[index]} onChange={(value) => {
                        const rotation = [...selectedObject.rotation] as Vec3;
                        rotation[index] = value;
                        updateObject(selectedObject.id, { rotation });
                      }} />
                    </label>
                  ))}
                  {selectedObject.type !== "floor" && (
                    <button className="danger-btn" onClick={() => {
                      update((current) => ({ ...current, objects: current.objects.filter((object) => object.id !== selectedObject.id) }));
                      setSelectedObjectId("floor");
                    }}>Удалить объект</button>
                  )}
                </div>
              ) : <p className="empty-note">Выбери объект в иерархии.</p>}
            </>
          )}

          {inspectorTab === "scene" && (
            <div className="properties scene-properties">
              <div className="prop-caption">ПРОЕКТ</div>
              <label>Название<input value={project.title} onChange={(event) => update((current) => ({ ...current, title: event.target.value }))} /></label>
              <label>Описание<textarea rows={2} value={project.description} onChange={(event) => update((current) => ({ ...current, description: event.target.value }))} /></label>
              <div className="prop-caption">СЦЕНА</div>
              <label>Цвет фона
                <input type="color" value={project.settings.background} onChange={(event) => update((current) => ({ ...current, settings: { ...current.settings, background: event.target.value } }))} />
              </label>
              <label>Гравитация<NumberInput value={project.settings.gravity} step={0.5} min={-60} max={20} onChange={(value) => update((current) => ({ ...current, settings: { ...current.settings, gravity: value } }))} /></label>
              <label>Свет<NumberInput value={project.settings.sunIntensity} step={0.1} min={0} max={8} onChange={(value) => update((current) => ({ ...current, settings: { ...current.settings, sunIntensity: value } }))} /></label>
              <label>Ambient<NumberInput value={project.settings.ambientIntensity} step={0.1} min={0} max={6} onChange={(value) => update((current) => ({ ...current, settings: { ...current.settings, ambientIntensity: value } }))} /></label>
              <label className="checkbox-row">
                <input type="checkbox" checked={project.settings.showGrid} onChange={(event) => update((current) => ({ ...current, settings: { ...current.settings, showGrid: event.target.checked } }))} />
                Показывать сетку
              </label>
              <label className="checkbox-row">
                <input type="checkbox" checked={project.settings.shadows} onChange={(event) => update((current) => ({ ...current, settings: { ...current.settings, shadows: event.target.checked } }))} />
                Тени
              </label>
              <label>Камера
                <select value={project.settings.cameraMode} onChange={(event) => update((current) => ({ ...current, settings: { ...current.settings, cameraMode: event.target.value as "third" | "first" } }))}>
                  <option value="third">От третьего лица</option>
                  <option value="first">От первого лица</option>
                </select>
              </label>
              <label>Дистанция камеры<NumberInput value={project.settings.cameraDistance} step={0.5} min={2} max={20} onChange={(value) => update((current) => ({ ...current, settings: { ...current.settings, cameraDistance: value } }))} /></label>

              <div className="prop-caption">ТОЧКА ПОЯВЛЕНИЯ</div>
              {(["X", "Y", "Z"] as const).map((axis, index) => (
                <label className="axis-input" key={"spawn" + axis}><span>{axis}</span>
                  <NumberInput value={project.player.spawn[index]} onChange={(value) => {
                    const spawn = [...project.player.spawn] as Vec3;
                    spawn[index] = value;
                    update((current) => ({ ...current, player: { ...current.player, spawn }, settings: { ...current.settings, spawnPoint: spawn } }));
                  }} />
                </label>
              ))}

              <div className="prop-caption">ОБЛАСТИ</div>
              <button className="secondary-btn" onClick={() => {
                const created = newTrigger(project.triggers.length + 1);
                update((current) => ({ ...current, triggers: [...current.triggers, created] }));
                setSelectedTriggerId(created.id);
              }}><Plus size={12} /> Добавить область</button>
              {project.triggers.map((trigger) => (
                <div key={trigger.id} className={selectedTriggerId === trigger.id ? "trigger-card active" : "trigger-card"}>
                  <div className="trigger-card-head">
                    <input value={trigger.name} onChange={(event) => updateTrigger(trigger.id, { name: event.target.value })} />
                    <button className="mini-icon" onClick={() => {
                      update((current) => ({ ...current, triggers: current.triggers.filter((item) => item.id !== trigger.id) }));
                      if (selectedTriggerId === trigger.id) setSelectedTriggerId(null);
                    }}><Trash2 size={12} /></button>
                  </div>
                  <div className="triple-row">
                    {trigger.position.map((value, index) => (
                      <NumberInput key={index} value={value} onChange={(next) => {
                        const position = [...trigger.position] as Vec3;
                        position[index] = next;
                        updateTrigger(trigger.id, { position });
                      }} />
                    ))}
                  </div>
                  <div className="triple-row">
                    {trigger.size.map((value, index) => (
                      <NumberInput key={index} min={0.1} value={value} onChange={(next) => {
                        const size = [...trigger.size] as Vec3;
                        size[index] = Math.max(0.1, next);
                        updateTrigger(trigger.id, { size });
                      }} />
                    ))}
                  </div>
                  <label className="checkbox-row">
                    <input type="checkbox" checked={trigger.once} onChange={(event) => updateTrigger(trigger.id, { once: event.target.checked })} />
                    Срабатывает один раз
                  </label>
                  <small className="muted-note">ID: {trigger.id}</small>
                </div>
              ))}
            </div>
          )}

          {inspectorTab === "player" && (
            <div className="properties">
              <label className="checkbox-row">
                <input type="checkbox" checked={project.player.enabled} onChange={(event) => update((current) => ({ ...current, player: { ...current.player, enabled: event.target.checked } }))} />
                Игровой персонаж активен
              </label>
              <label>Скорость ходьбы<NumberInput value={project.player.walkSpeed} step={0.1} min={0.5} max={30} onChange={(value) => update((current) => ({ ...current, player: { ...current.player, walkSpeed: value } }))} /></label>
              <label>Скорость бега<NumberInput value={project.player.runSpeed} step={0.1} min={0.5} max={40} onChange={(value) => update((current) => ({ ...current, player: { ...current.player, runSpeed: value } }))} /></label>
              <label>Высота прыжка<NumberInput value={project.player.jumpHeight} step={0.1} min={0.2} max={12} onChange={(value) => update((current) => ({ ...current, player: { ...current.player, jumpHeight: value } }))} /></label>
              <label>Здоровье<NumberInput value={project.player.health} step={1} min={1} max={10000} onChange={(value) => update((current) => ({ ...current, player: { ...current.player, health: value } }))} /></label>
              <div className="prop-caption">ТОЧКА ПОЯВЛЕНИЯ</div>
              {(["X", "Y", "Z"] as const).map((axis, index) => (
                <label className="axis-input" key={"player-spawn" + axis}><span>{axis}</span>
                  <NumberInput value={project.player.spawn[index]} onChange={(value) => {
                    const spawn = [...project.player.spawn] as Vec3;
                    spawn[index] = value;
                    update((current) => ({ ...current, player: { ...current.player, spawn }, settings: { ...current.settings, spawnPoint: spawn } }));
                  }} />
                </label>
              ))}
              <button className="primary-btn full" onClick={() => setAppearanceModal({ type: "player" })}><User size={14} /> Настроить внешность</button>
              <div className="appearance-summary">
                <span>Тип: {BODY_OPTIONS.find((option) => option.value === project.player.appearance.bodyType)?.label}</span>
                <span>Одежда: {CLOTH_COLORS.includes(project.player.appearance.shirtColor) ? "из палитры" : project.player.appearance.shirtColor}</span>
                <span>Аксессуар: {ACCESSORY_OPTIONS.find((option) => option.value === project.player.appearance.accessory)?.label}</span>
              </div>
            </div>
          )}

          {inspectorTab === "npc" && (
            <div className="properties">
              <div className="npc-list">
                {project.npcs.map((npc) => (
                  <button key={npc.id} className={selectedNpcId === npc.id ? "object-row selected" : "object-row"} onClick={() => setSelectedNpcId(npc.id)}>
                    <User size={13} /><span>{npc.name}</span>
                  </button>
                ))}
              </div>
              <button className="secondary-btn full" onClick={addNpc}><Plus size={12} /> Добавить NPC</button>
              {selectedNpc ? (
                <>
                  <label>Имя<input value={selectedNpc.name} onChange={(event) => updateNpc(selectedNpc.id, { name: event.target.value })} /></label>
                  <div className="prop-caption">ПОЗИЦИЯ</div>
                  {(["X", "Y", "Z"] as const).map((axis, index) => (
                    <label className="axis-input" key={"npc" + axis}><span>{axis}</span>
                      <NumberInput value={selectedNpc.position[index]} onChange={(value) => {
                        const position = [...selectedNpc.position] as Vec3;
                        position[index] = value;
                        updateNpc(selectedNpc.id, { position });
                      }} />
                    </label>
                  ))}
                  <label>Поворот (°)<NumberInput value={(selectedNpc.rotationY * 180) / Math.PI} step={1} onChange={(value) => updateNpc(selectedNpc.id, { rotationY: (value * Math.PI) / 180 })} /></label>
                  <label>Масштаб<NumberInput value={selectedNpc.scale} step={0.05} min={0.4} max={3} onChange={(value) => updateNpc(selectedNpc.id, { scale: value })} /></label>
                  <label>Поведение
                    <select value={selectedNpc.behavior} onChange={(event) => updateNpc(selectedNpc.id, { behavior: event.target.value as NpcConfig["behavior"] })}>
                      <option value="idle">Стоять на месте</option>
                      <option value="patrol">Ходить по маршруту</option>
                      <option value="follow">Следовать за игроком</option>
                      <option value="guard">Охранять и поворачиваться</option>
                    </select>
                  </label>
                  <label>Скорость<NumberInput value={selectedNpc.speed} step={0.1} min={0.1} max={12} onChange={(value) => updateNpc(selectedNpc.id, { speed: value })} /></label>
                  <label className="checkbox-row">
                    <input type="checkbox" checked={selectedNpc.lookAtPlayer} onChange={(event) => updateNpc(selectedNpc.id, { lookAtPlayer: event.target.checked })} />
                    Смотреть на игрока
                  </label>
                  <label>Дистанция взаимодействия<NumberInput value={selectedNpc.interactionRange} step={0.1} min={0.5} max={12} onChange={(value) => updateNpc(selectedNpc.id, { interactionRange: value })} /></label>
                  <label>Маршрут (x,y,z; x,y,z)
                    <textarea
                      rows={2}
                      value={selectedNpc.waypoints.map((point) => point.join(",")).join("; ")}
                      onChange={(event) => {
                        const waypoints = event.target.value
                          .split(";")
                          .map((part) => part.split(",").map((value) => Number(value.trim())))
                          .filter((point) => point.length >= 3 && point.every((value) => Number.isFinite(value)))
                          .map((point) => [point[0], point[1], point[2]] as Vec3);
                        updateNpc(selectedNpc.id, { waypoints });
                      }}
                    />
                  </label>
                  <label>Диалог
                    <select value={selectedNpc.dialogueId ?? ""} onChange={(event) => updateNpc(selectedNpc.id, { dialogueId: event.target.value || null })}>
                      <option value="">Без диалога</option>
                      {Object.keys(project.dialogues).map((id) => <option key={id} value={id}>{id}</option>)}
                    </select>
                  </label>
                  <div className="button-row">
                    <button className="secondary-btn" onClick={() => setDialogueNpcId(selectedNpc.id)}><MessageSquare size={13} /> Диалог</button>
                    <button className="secondary-btn" onClick={() => setAppearanceModal({ type: "npc", npcId: selectedNpc.id })}><User size={13} /> Внешность</button>
                  </div>
                  <div className="button-row">
                    <button className="secondary-btn" onClick={() => duplicateNpc(selectedNpc)}><Copy size={13} /> Копировать</button>
                    <button className="danger-btn" onClick={() => {
                      update((current) => ({ ...current, npcs: current.npcs.filter((npc) => npc.id !== selectedNpc.id) }));
                      setSelectedNpcId(null);
                    }}><Trash2 size={13} /> Удалить</button>
                  </div>
                </>
              ) : <p className="empty-note">Выбери NPC или добавь нового.</p>}
            </div>
          )}

          {inspectorTab === "ui" && (
            <div className="properties">
              <div className="button-row">
                <button className="secondary-btn" onClick={() => update((current) => ({ ...current, ui: [...current.ui, newUiElement("text")] }))}><Plus size={12} /> Текст</button>
                <button className="secondary-btn" onClick={() => update((current) => ({ ...current, ui: [...current.ui, newUiElement("button")] }))}><Plus size={12} /> Кнопка</button>
              </div>
              {project.ui.map((element) => (
                <div className="ui-card" key={element.id}>
                  <div className="trigger-card-head">
                    <input value={element.id} onChange={(event) => updateUi(element.id, { id: event.target.value })} />
                    <button className="mini-icon" onClick={() => update((current) => ({ ...current, ui: current.ui.filter((item) => item.id !== element.id) }))}><Trash2 size={12} /></button>
                  </div>
                  <label>Текст<input value={element.text} onChange={(event) => updateUi(element.id, { text: event.target.value })} /></label>
                  <div className="triple-row">
                    <label className="axis-input"><span>X%</span><NumberInput value={element.x} step={1} min={0} max={100} onChange={(value) => updateUi(element.id, { x: value })} /></label>
                    <label className="axis-input"><span>Y%</span><NumberInput value={element.y} step={1} min={0} max={100} onChange={(value) => updateUi(element.id, { y: value })} /></label>
                    <label className="axis-input"><span>Шр</span><NumberInput value={element.fontSize} step={1} min={8} max={72} onChange={(value) => updateUi(element.id, { fontSize: value })} /></label>
                  </div>
                  <label className="checkbox-row">
                    <input type="checkbox" checked={element.visible} onChange={(event) => updateUi(element.id, { visible: event.target.checked })} />
                    Видимый
                  </label>
                </div>
              ))}
              {!project.ui.length && <p className="empty-note">Добавь элементы интерфейса или используй блоки «Интерфейс».</p>}
            </div>
          )}
        </aside>
      </div>

      {showCode && (
        <section className="code-panel">
          <div className="code-toolbar">
            <div className="language-tabs">
              {(["blocks", "javascript", "typescript", "lua"] as StudioLanguage[]).map((item) => (
                <button key={item} className={language === item ? "lang-tab active" : "lang-tab"} onClick={() => onLanguageChange(item)}>
                  {item === "blocks" ? <><Blocks size={13} /> Blocks</> : item === "javascript" ? "JavaScript" : item === "typescript" ? "TypeScript" : "Lua"}
                </button>
              ))}
            </div>
            <div className="code-actions">
              {language === "blocks" && (
                <>
                  <button className="icon-btn block-history-btn" title="Отменить изменение блоков" onClick={undoBlocks} disabled={blockHistory.undo === 0}><Undo2 size={15} /></button>
                  <button className="icon-btn block-history-btn" title="Повторить изменение блоков" onClick={redoBlocks} disabled={blockHistory.redo === 0}><Redo2 size={15} /></button>
                </>
              )}
              {language === "blocks" && (
                <div className="block-search">
                  <Search size={13} />
                  <input placeholder="Поиск блоков..." value={blockSearch} onChange={(event) => setBlockSearch(event.target.value)} />
                  {blockResults.length > 0 && (
                    <div className="block-search-results">
                      {blockResults.map((entry) => (
                        <button key={entry.type} onClick={() => createBlockFromSearch(entry.type)}>
                          <b>{entry.summary}</b>
                          <span>{entry.category} · {entry.type}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <button className={runningCode ? "run-code stop" : "run-code"} onClick={() => (runningCode ? stopCode() : void runCode())}>
                {runningCode ? <Square size={13} /> : <Play size={13} />}
                {language === "blocks" ? "Запустить игру" : runningCode ? "Остановить" : "Запустить код"}
              </button>
            </div>
          </div>
          {language === "blocks" ? (
            <div className="blockly-host" ref={blocksHostRef} />
          ) : (
            <Editor
              height="260px"
              language={language === "typescript" ? "typescript" : language === "lua" ? "lua" : "javascript"}
              theme="vs-dark"
              value={project.code[language]}
              onChange={(value) => update((current) => ({ ...current, code: { ...current.code, [language]: value ?? "" } }))}
              options={{ minimap: { enabled: false }, fontSize: 13, padding: { top: 14 }, scrollBeyondLastLine: false, automaticLayout: true }}
            />
          )}
        </section>
      )}

      {appearanceModal && (
        <div className="modal-backdrop" onMouseDown={() => setAppearanceModal(null)}>
          <section className="appearance-modal" onMouseDown={(event) => event.stopPropagation()}>
            <button className="icon-btn close-modal" onClick={() => setAppearanceModal(null)}>✕</button>
            <span className="eyebrow">CHARACTER CUSTOMIZATION</span>
            <h2>{appearanceModal.type === "player" ? "Внешность игрока" : "Внешность NPC"}</h2>
            <CharacterEditor
              appearance={appearanceModal.type === "player"
                ? project.player.appearance
                : project.npcs.find((npc) => npc.id === appearanceModal.npcId)?.appearance ?? DEFAULT_APPEARANCE}
              onChange={(appearance) => {
                if (appearanceModal.type === "player") {
                  update((current) => ({ ...current, player: { ...current.player, appearance } }));
                } else {
                  const npcId = appearanceModal.npcId;
                  update((current) => ({ ...current, npcs: current.npcs.map((npc) => (npc.id === npcId ? { ...npc, appearance } : npc)) }));
                }
              }}
            />
            <button className="primary-btn full" onClick={() => setAppearanceModal(null)}>Готово</button>
          </section>
        </div>
      )}

      {dialogueNpc && (
        <DialogueEditor
          dialogue={dialogueNpc.dialogueId ? project.dialogues[dialogueNpc.dialogueId] ?? null : null}
          npcName={dialogueNpc.name}
          onClose={() => setDialogueNpcId(null)}
          onSave={(dialogue) => {
            const dialogueId = dialogueNpc.dialogueId ?? dialogue.id;
            const saved = { ...dialogue, id: dialogueId };
            update((current) => ({
              ...current,
              dialogues: { ...current.dialogues, [dialogueId]: saved },
              npcs: current.npcs.map((npc) => (npc.id === dialogueNpc.id ? { ...npc, dialogueId } : npc))
            }));
            setDialogueNpcId(null);
            notify("Диалог сохранён");
          }}
        />
      )}
    </main>
  );
}

export default StudioPage;
