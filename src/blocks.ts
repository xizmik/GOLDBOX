import * as Blockly from "blockly";
import { SOUND_OPTIONS, MUSIC_OPTIONS } from "./game/audio";

export type Option = [string, string];
type OptionsProvider = () => Option[];

const fallbackTargets: OptionsProvider = () => [
  ["Выбранный объект", "selected"],
  ["Все объекты", "all"]
];
const fallbackNpcs: OptionsProvider = () => [["Любой NPC", "any"]];
const fallbackZones: OptionsProvider = () => [["Любая область", "any"]];

let objectOptionsProvider: OptionsProvider = fallbackTargets;
let npcOptionsProvider: OptionsProvider = fallbackNpcs;
let zoneOptionsProvider: OptionsProvider = fallbackZones;
let dialogueOptionsProvider: OptionsProvider = () => [["Не выбран", ""]];

export function setBlockOptionsProviders(providers: {
  objects?: OptionsProvider;
  npcs?: OptionsProvider;
  zones?: OptionsProvider;
  dialogues?: OptionsProvider;
}) {
  if (providers.objects) objectOptionsProvider = providers.objects;
  if (providers.npcs) npcOptionsProvider = providers.npcs;
  if (providers.zones) zoneOptionsProvider = providers.zones;
  if (providers.dialogues) dialogueOptionsProvider = providers.dialogues;
}

export function resetBlockOptionsProviders() {
  objectOptionsProvider = fallbackTargets;
  npcOptionsProvider = fallbackNpcs;
  zoneOptionsProvider = fallbackZones;
  dialogueOptionsProvider = () => [["Не выбран", ""]];
}

const DROPDOWN_FIELD_NAMES = new Set(["TARGET", "TARGET_A", "TARGET_B", "NPC", "ZONE", "DIALOGUE"]);

function withExtraOptions(provider: OptionsProvider, extras: string[]): OptionsProvider {
  return () => {
    const options = provider();
    for (const value of extras) {
      if (value && !options.some((option) => option[1] === value)) options.push([value, value]);
    }
    return options;
  };
}

/** Allows loading XML that references entities which are not known yet (AI/template import). */
export function withTemporaryDropdownValues<T>(values: string[], fn: () => T): T {
  const previous = {
    objects: objectOptionsProvider,
    npcs: npcOptionsProvider,
    zones: zoneOptionsProvider,
    dialogues: dialogueOptionsProvider
  };
  objectOptionsProvider = withExtraOptions(previous.objects, values);
  npcOptionsProvider = withExtraOptions(previous.npcs, values);
  zoneOptionsProvider = withExtraOptions(previous.zones, values);
  dialogueOptionsProvider = withExtraOptions(previous.dialogues, values);
  try {
    return fn();
  } finally {
    objectOptionsProvider = previous.objects;
    npcOptionsProvider = previous.npcs;
    zoneOptionsProvider = previous.zones;
    dialogueOptionsProvider = previous.dialogues;
  }
}

export function extractDropdownValuesFromXml(xml: string): string[] {
  const values = new Set<string>();
  const pattern = /<field\s+name="([A-Z_]+)"[^>]*>([^<]*)<\/field>/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(xml))) {
    if (DROPDOWN_FIELD_NAMES.has(match[1])) {
      const value = match[2].trim();
      if (value) values.add(value);
    }
  }
  return Array.from(values);
}

export function collectSerializedDropdownValues(state: unknown): string[] {
  const values = new Set<string>();
  const walk = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    const record = value as Record<string, unknown>;
    const fields = record.fields;
    if (fields && typeof fields === "object") {
      for (const [name, fieldValue] of Object.entries(fields as Record<string, unknown>)) {
        if (DROPDOWN_FIELD_NAMES.has(name) && typeof fieldValue === "string" && fieldValue) values.add(fieldValue);
      }
    }
    Object.values(record).forEach(walk);
  };
  walk(state);
  return Array.from(values);
}

export function loadBlocksXml(xml: string, workspace: Blockly.Workspace) {
  const extras = extractDropdownValuesFromXml(xml);
  withTemporaryDropdownValues(extras, () => {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(xml), workspace);
  });
}

const KEY_OPTIONS: Option[] = [
  ["W", "w"], ["A", "a"], ["S", "s"], ["D", "d"],
  ["←", "ArrowLeft"], ["→", "ArrowRight"], ["↑", "ArrowUp"], ["↓", "ArrowDown"],
  ["Пробел", " "], ["E", "e"], ["Q", "q"], ["F", "f"], ["Shift", "Shift"], ["Enter", "Enter"]
];
const AXIS_OPTIONS: Option[] = [["X", "0"], ["Y", "1"], ["Z", "2"]];
const COLOR_OPTIONS: Option[] = [
  ["Золото", "#b58b3c"], ["Светлое золото", "#d5b56b"], ["Серый", "#858b96"], ["Белый", "#e5e7eb"],
  ["Красный", "#df6262"], ["Синий", "#5d91d6"], ["Зелёный", "#59b889"], ["Фиолетовый", "#9b76d1"],
  ["Чёрный", "#252932"], ["Коричневый", "#8a765b"]
];
const SHAPE_OPTIONS: Option[] = [
  ["Куб", "box"], ["Сфера", "sphere"], ["Цилиндр", "cylinder"], ["Конус", "cone"], ["Тор", "torus"]
];
const PHYSICS_OPTIONS: Option[] = [["Статичный", "static"], ["С физикой", "dynamic"], ["Без физики", "none"]];
const BEHAVIOR_OPTIONS: Option[] = [
  ["Стоять", "idle"], ["Патрулировать", "patrol"], ["Следовать за игроком", "follow"], ["Охранять", "guard"]
];
const ANIM_OPTIONS: Option[] = [["Покой", "idle"], ["Ходьба", "walk"], ["Прыжок", "jump"], ["Взмах", "wave"]];
const STATE_OPTIONS: Option[] = [
  ["На земле", "on_ground"], ["Двигается", "moving"], ["Бежит", "running"],
  ["Здоровье", "health"], ["X", "x"], ["Y", "y"], ["Z", "z"], ["Скорость", "speed"]
];
const MODE_OPTIONS: Option[] = [["Установить", "set"], ["Добавить", "add"]];
const ON_OFF_OPTIONS: Option[] = [["Включить", "on"], ["Выключить", "off"]];
const VISIBLE_OPTIONS: Option[] = [["Показать", "show"], ["Скрыть", "hide"]];
const SOUND_FIELD_OPTIONS: Option[] = SOUND_OPTIONS.map((option) => [option.label, option.value]);
const MUSIC_FIELD_OPTIONS: Option[] = MUSIC_OPTIONS.map((option) => [option.label, option.value]);

export const BLOCK_TYPES = {
  onStart: "goldbox_on_start",
  onKey: "goldbox_on_key",
  onCollision: "goldbox_on_collision",
  onInteract: "goldbox_on_interact",
  onSpawn: "goldbox_on_spawn",
  onVariableChange: "goldbox_on_variable_change",
  onAreaEnter: "goldbox_on_area_enter",
  onAreaExit: "goldbox_on_area_exit",
  onMessage: "goldbox_on_message",
  onButton: "goldbox_on_button",

  repeatN: "goldbox_repeat_n",
  whileLoop: "goldbox_while",
  breakLoop: "goldbox_break",
  wait: "goldbox_wait",
  stop: "goldbox_stop",
  log: "goldbox_log",
  emitMessage: "goldbox_emit_message",

  playerMove: "goldbox_player_move",
  playerSpeed: "goldbox_player_set_speed",
  playerJump: "goldbox_player_jump",
  playerFace: "goldbox_player_face",
  playerPosition: "goldbox_player_set_position",
  playerHealth: "goldbox_player_health",
  playerSpawn: "goldbox_player_spawn",
  playerState: "goldbox_player_state",
  playerHealthValue: "goldbox_player_get_health",

  npcMove: "goldbox_npc_move",
  npcRoute: "goldbox_npc_route",
  npcBehavior: "goldbox_npc_behavior",
  npcTalk: "goldbox_npc_talk",
  npcAnswer: "goldbox_npc_answer",
  npcAnimate: "goldbox_npc_animate",
  npcLook: "goldbox_npc_look",
  npcSpeed: "goldbox_npc_speed",

  create: "goldbox_create",
  remove: "goldbox_remove",
  move: "goldbox_move",
  rotate: "goldbox_rotate",
  scale: "goldbox_scale",
  setColor: "goldbox_set_color",
  setProperty: "goldbox_set_property",
  getPosition: "goldbox_get_position",
  isTouching: "goldbox_is_touching",
  setPhysics: "goldbox_set_physics",
  setVisible: "goldbox_set_visible",
  applyForce: "goldbox_apply_force",
  setMass: "goldbox_set_mass",
  getVelocity: "goldbox_get_velocity",
  setGravity: "goldbox_set_gravity",

  uiText: "goldbox_ui_text",
  uiButton: "goldbox_ui_button",
  uiShow: "goldbox_ui_show",
  uiHide: "goldbox_ui_hide",
  uiSet: "goldbox_ui_set",
  uiRemove: "goldbox_ui_remove",

  soundPlay: "goldbox_sound_play",
  soundStop: "goldbox_sound_stop",
  soundVolume: "goldbox_sound_volume",
  musicPlay: "goldbox_music_play",

  listCreate: "goldbox_list_create",
  listAdd: "goldbox_list_add",
  listRemove: "goldbox_list_remove",
  listGet: "goldbox_list_get",
  listLength: "goldbox_list_length",
  counter: "goldbox_counter",
  counterGet: "goldbox_get_counter",

  random: "goldbox_random",
  distance: "goldbox_distance",
  directionTo: "goldbox_direction_to",
  clamp: "goldbox_clamp",
  vector: "goldbox_vector"
} as const;

const COLOURS = {
  event: "#8a7346",
  action: "#5f6b7a",
  player: "#4f6b63",
  npc: "#6b5f7a",
  ui: "#5b6b86",
  sound: "#7a6a58",
  data: "#6b6b5a",
  math: "#6f6f6f",
  control: "#5c5f70"
};

const statement = (block: Blockly.Block) => {
  block.setPreviousStatement(true, null);
  block.setNextStatement(true, null);
};
const valueOutput = (block: Blockly.Block, check?: string | null) => block.setOutput(true, check ?? null);
const event = (block: Blockly.Block) => block.setNextStatement(true, null);

const targetField = () => new Blockly.FieldDropdown(() => objectOptionsProvider());
const npcField = () => new Blockly.FieldDropdown(() => npcOptionsProvider());
const zoneField = () => new Blockly.FieldDropdown(() => zoneOptionsProvider());
const dialogueField = () => new Blockly.FieldDropdown(() => dialogueOptionsProvider());
const number = (value: number, min = -1000, max = 1000, precision = 0.1) =>
  new Blockly.FieldNumber(value, min, max, precision);

export interface BlockCatalogEntry {
  type: string;
  category: string;
  summary: string;
  kind: "event" | "statement" | "value";
  fields?: string[];
}

export const BLOCK_CATALOG: BlockCatalogEntry[] = [
  { type: "goldbox_on_start", category: "События", kind: "event", summary: "Запускается один раз при старте игры" },
  { type: "goldbox_on_key", category: "События", kind: "event", summary: "При нажатии клавиши", fields: ["KEY"] },
  { type: "goldbox_on_collision", category: "События", kind: "event", summary: "При столкновении игрока с объектом", fields: ["TARGET"] },
  { type: "goldbox_on_interact", category: "События", kind: "event", summary: "При взаимодействии с NPC", fields: ["NPC"] },
  { type: "goldbox_on_spawn", category: "События", kind: "event", summary: "При появлении объекта", fields: ["TARGET"] },
  { type: "goldbox_on_variable_change", category: "События", kind: "event", summary: "При изменении переменной", fields: ["VAR"] },
  { type: "goldbox_on_area_enter", category: "События", kind: "event", summary: "Когда игрок входит в область", fields: ["ZONE"] },
  { type: "goldbox_on_area_exit", category: "События", kind: "event", summary: "Когда игрок выходит из области", fields: ["ZONE"] },
  { type: "goldbox_on_message", category: "События", kind: "event", summary: "При получении сообщения", fields: ["NAME"] },
  { type: "goldbox_on_button", category: "События", kind: "event", summary: "При нажатии игровой кнопки", fields: ["BUTTON"] },

  { type: "goldbox_repeat_n", category: "Управление", kind: "statement", summary: "Повторить блок N раз", fields: ["TIMES"] },
  { type: "goldbox_while", category: "Управление", kind: "statement", summary: "Повторять, пока условие истинно" },
  { type: "goldbox_break", category: "Управление", kind: "statement", summary: "Остановить текущий цикл" },
  { type: "goldbox_wait", category: "Управление", kind: "statement", summary: "Пауза в секундах", fields: ["SECONDS"] },
  { type: "goldbox_stop", category: "Управление", kind: "statement", summary: "Остановить выполнение скрипта" },

  { type: "goldbox_player_move", category: "Игрок", kind: "statement", summary: "Сдвинуть игрока", fields: ["DX", "DY", "DZ"] },
  { type: "goldbox_player_set_speed", category: "Игрок", kind: "statement", summary: "Изменить скорость игрока", fields: ["SPEED"] },
  { type: "goldbox_player_jump", category: "Игрок", kind: "statement", summary: "Заставить игрока прыгнуть" },
  { type: "goldbox_player_face", category: "Игрок", kind: "statement", summary: "Повернуть игрока", fields: ["ANGLE"] },
  { type: "goldbox_player_set_position", category: "Игрок", kind: "statement", summary: "Переместить игрока в точку", fields: ["X", "Y", "Z"] },
  { type: "goldbox_player_health", category: "Игрок", kind: "statement", summary: "Изменить здоровье игрока", fields: ["MODE", "VALUE"] },
  { type: "goldbox_player_spawn", category: "Игрок", kind: "statement", summary: "Вернуть игрока в точку появления" },
  { type: "goldbox_player_state", category: "Игрок", kind: "value", summary: "Состояние игрока", fields: ["STATE"] },
  { type: "goldbox_player_get_health", category: "Игрок", kind: "value", summary: "Здоровье игрока" },

  { type: "goldbox_npc_move", category: "NPC", kind: "statement", summary: "Переместить NPC", fields: ["NPC", "X", "Y", "Z"] },
  { type: "goldbox_npc_route", category: "NPC", kind: "statement", summary: "Задать маршрут NPC", fields: ["NPC", "ROUTE"] },
  { type: "goldbox_npc_behavior", category: "NPC", kind: "statement", summary: "Изменить поведение NPC", fields: ["NPC", "BEHAVIOR"] },
  { type: "goldbox_npc_talk", category: "NPC", kind: "statement", summary: "Начать диалог с NPC", fields: ["NPC", "DIALOGUE"] },
  { type: "goldbox_npc_answer", category: "NPC", kind: "value", summary: "Последний ответ игрока" },
  { type: "goldbox_npc_animate", category: "NPC", kind: "statement", summary: "Запустить анимацию NPC", fields: ["NPC", "ANIM"] },
  { type: "goldbox_npc_look", category: "NPC", kind: "statement", summary: "Повернуть NPC к игроку", fields: ["NPC"] },
  { type: "goldbox_npc_speed", category: "NPC", kind: "statement", summary: "Скорость NPC", fields: ["NPC", "SPEED"] },

  { type: "goldbox_create", category: "Объекты", kind: "statement", summary: "Создать объект", fields: ["SHAPE", "NAME", "X", "Y", "Z", "PHYSICS"] },
  { type: "goldbox_remove", category: "Объекты", kind: "statement", summary: "Удалить объект", fields: ["TARGET"] },
  { type: "goldbox_move", category: "Объекты", kind: "statement", summary: "Сдвинуть объект", fields: ["TARGET", "DX", "DY", "DZ"] },
  { type: "goldbox_rotate", category: "Объекты", kind: "statement", summary: "Повернуть объект", fields: ["TARGET", "AXIS", "DEG"] },
  { type: "goldbox_scale", category: "Объекты", kind: "statement", summary: "Изменить размер объекта", fields: ["TARGET", "FACTOR"] },
  { type: "goldbox_set_color", category: "Объекты", kind: "statement", summary: "Изменить цвет объекта", fields: ["TARGET", "COLOR"] },
  { type: "goldbox_set_property", category: "Объекты", kind: "statement", summary: "Изменить имя или позицию", fields: ["TARGET", "PROPERTY", "VALUE"] },
  { type: "goldbox_get_position", category: "Объекты", kind: "value", summary: "Координата объекта", fields: ["TARGET", "AXIS"] },
  { type: "goldbox_is_touching", category: "Объекты", kind: "value", summary: "Проверить столкновение", fields: ["TARGET_A", "TARGET_B"] },
  { type: "goldbox_set_physics", category: "Объекты", kind: "statement", summary: "Включить или отключить физику", fields: ["TARGET", "STATE"] },
  { type: "goldbox_set_visible", category: "Объекты", kind: "statement", summary: "Показать или скрыть объект", fields: ["TARGET", "STATE"] },
  { type: "goldbox_apply_force", category: "Физика", kind: "statement", summary: "Применить силу", fields: ["TARGET", "FX", "FY", "FZ"] },
  { type: "goldbox_set_mass", category: "Физика", kind: "statement", summary: "Изменить массу", fields: ["TARGET", "MASS"] },
  { type: "goldbox_get_velocity", category: "Физика", kind: "value", summary: "Скорость объекта", fields: ["TARGET", "AXIS"] },
  { type: "goldbox_set_gravity", category: "Физика", kind: "statement", summary: "Изменить гравитацию", fields: ["GRAVITY"] },

  { type: "goldbox_ui_text", category: "Интерфейс", kind: "statement", summary: "Создать или изменить текст", fields: ["ID", "TEXT", "X", "Y"] },
  { type: "goldbox_ui_button", category: "Интерфейс", kind: "statement", summary: "Создать кнопку", fields: ["ID", "TEXT", "X", "Y"] },
  { type: "goldbox_ui_show", category: "Интерфейс", kind: "statement", summary: "Показать элемент", fields: ["ID"] },
  { type: "goldbox_ui_hide", category: "Интерфейс", kind: "statement", summary: "Скрыть элемент", fields: ["ID"] },
  { type: "goldbox_ui_set", category: "Интерфейс", kind: "statement", summary: "Изменить текст элемента", fields: ["ID", "TEXT"] },
  { type: "goldbox_ui_remove", category: "Интерфейс", kind: "statement", summary: "Удалить элемент", fields: ["ID"] },

  { type: "goldbox_sound_play", category: "Звук", kind: "statement", summary: "Воспроизвести звук", fields: ["SOUND", "VOLUME"] },
  { type: "goldbox_sound_stop", category: "Звук", kind: "statement", summary: "Остановить музыку" },
  { type: "goldbox_sound_volume", category: "Звук", kind: "statement", summary: "Изменить громкость", fields: ["VOLUME"] },
  { type: "goldbox_music_play", category: "Звук", kind: "statement", summary: "Включить фоновую музыку", fields: ["MUSIC"] },

  { type: "goldbox_list_create", category: "Данные", kind: "statement", summary: "Создать список", fields: ["NAME"] },
  { type: "goldbox_list_add", category: "Данные", kind: "statement", summary: "Добавить элемент в список", fields: ["NAME"] },
  { type: "goldbox_list_remove", category: "Данные", kind: "statement", summary: "Удалить элемент списка", fields: ["NAME", "INDEX"] },
  { type: "goldbox_list_get", category: "Данные", kind: "value", summary: "Получить элемент списка", fields: ["NAME", "INDEX"] },
  { type: "goldbox_list_length", category: "Данные", kind: "value", summary: "Длина списка", fields: ["NAME"] },
  { type: "goldbox_counter", category: "Данные", kind: "statement", summary: "Изменить счётчик", fields: ["NAME", "DELTA"] },
  { type: "goldbox_get_counter", category: "Данные", kind: "value", summary: "Значение счётчика", fields: ["NAME"] },
  { type: "goldbox_log", category: "Данные", kind: "statement", summary: "Вывести сообщение", fields: ["TEXT"] },
  { type: "goldbox_emit_message", category: "Данные", kind: "statement", summary: "Отправить игровое сообщение", fields: ["NAME"] },

  { type: "goldbox_random", category: "Математика", kind: "value", summary: "Случайное число", fields: ["MIN", "MAX"] },
  { type: "goldbox_distance", category: "Математика", kind: "value", summary: "Расстояние между объектами", fields: ["TARGET_A", "TARGET_B"] },
  { type: "goldbox_direction_to", category: "Математика", kind: "value", summary: "Направление от A к B", fields: ["TARGET_A", "TARGET_B"] },
  { type: "goldbox_clamp", category: "Математика", kind: "value", summary: "Ограничить значение" },
  { type: "goldbox_vector", category: "Математика", kind: "value", summary: "Вектор из трёх чисел" }
];

export function registerGoldboxBlocks() {
  if (Blockly.Blocks[BLOCK_TYPES.onStart]) return;

  // ── Events ────────────────────────────────────────────────────────────────
  Blockly.Blocks[BLOCK_TYPES.onStart] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Когда игра запущена");
      event(this);
      this.setColour(COLOURS.event);
      this.setTooltip("Выполняется один раз при старте игры");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.onKey] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Когда нажата клавиша").appendField(new Blockly.FieldDropdown(KEY_OPTIONS), "KEY");
      event(this);
      this.setColour(COLOURS.event);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.onCollision] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Когда игрок касается").appendField(targetField(), "TARGET");
      event(this);
      this.setColour(COLOURS.event);
      this.setTooltip("Срабатывает, когда игрок сталкивается с объектом");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.onInteract] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Когда игрок взаимодействует с").appendField(npcField(), "NPC");
      event(this);
      this.setColour(COLOURS.event);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.onSpawn] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Когда появляется объект").appendField(targetField(), "TARGET");
      event(this);
      this.setColour(COLOURS.event);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.onVariableChange] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Когда переменная").appendField(new Blockly.FieldTextInput("score"), "VAR").appendField("меняется");
      event(this);
      this.setColour(COLOURS.event);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.onAreaEnter] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Когда игрок входит в область").appendField(zoneField(), "ZONE");
      event(this);
      this.setColour(COLOURS.event);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.onAreaExit] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Когда игрок выходит из области").appendField(zoneField(), "ZONE");
      event(this);
      this.setColour(COLOURS.event);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.onMessage] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Когда получено сообщение").appendField(new Blockly.FieldTextInput("message"), "NAME");
      event(this);
      this.setColour(COLOURS.event);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.onButton] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Когда нажата кнопка").appendField(new Blockly.FieldTextInput("button1"), "BUTTON");
      event(this);
      this.setColour(COLOURS.event);
    }
  };

  // ── Control ───────────────────────────────────────────────────────────────
  Blockly.Blocks[BLOCK_TYPES.repeatN] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Повторить").appendField(number(3, 1, 10000, 1), "TIMES").appendField("раз");
      this.appendStatementInput("DO").setCheck(null);
      statement(this);
      this.setColour(COLOURS.control);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.whileLoop] = {
    init(this: Blockly.Block) {
      this.appendValueInput("CONDITION").setCheck("Boolean").appendField("Повторять, пока");
      this.appendStatementInput("DO").setCheck(null).appendField("выполнять");
      statement(this);
      this.setColour(COLOURS.control);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.breakLoop] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Остановить цикл");
      statement(this);
      this.setColour(COLOURS.control);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.wait] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Подождать").appendField(number(1, 0, 120, 0.1), "SECONDS").appendField("сек");
      statement(this);
      this.setColour(COLOURS.control);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.stop] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Остановить выполнение");
      statement(this);
      this.setColour(COLOURS.control);
    }
  };

  // ── Player ────────────────────────────────────────────────────────────────
  Blockly.Blocks[BLOCK_TYPES.playerMove] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Сдвинуть игрока");
      this.appendDummyInput()
        .appendField("X").appendField(number(0), "DX")
        .appendField("Y").appendField(number(0), "DY")
        .appendField("Z").appendField(number(0), "DZ");
      statement(this);
      this.setColour(COLOURS.player);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.playerSpeed] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Скорость игрока").appendField(number(4, 0.1, 40, 0.1), "SPEED");
      statement(this);
      this.setColour(COLOURS.player);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.playerJump] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Заставить игрока прыгнуть");
      statement(this);
      this.setColour(COLOURS.player);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.playerFace] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Повернуть игрока на").appendField(number(90, -360, 360, 1), "ANGLE").appendField("°");
      statement(this);
      this.setColour(COLOURS.player);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.playerPosition] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Переместить игрока в");
      this.appendDummyInput()
        .appendField("X").appendField(number(0), "X")
        .appendField("Y").appendField(number(1), "Y")
        .appendField("Z").appendField(number(0), "Z");
      statement(this);
      this.setColour(COLOURS.player);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.playerHealth] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Здоровье игрока")
        .appendField(new Blockly.FieldDropdown(MODE_OPTIONS), "MODE")
        .appendField(number(10), "VALUE");
      statement(this);
      this.setColour(COLOURS.player);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.playerSpawn] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Вернуть игрока в точку появления");
      statement(this);
      this.setColour(COLOURS.player);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.playerState] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Состояние игрока").appendField(new Blockly.FieldDropdown(STATE_OPTIONS), "STATE");
      valueOutput(this, "Number");
      this.setColour(COLOURS.player);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.playerHealthValue] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Здоровье игрока");
      valueOutput(this, "Number");
      this.setColour(COLOURS.player);
    }
  };

  // ── NPC ───────────────────────────────────────────────────────────────────
  Blockly.Blocks[BLOCK_TYPES.npcMove] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Переместить").appendField(npcField(), "NPC").appendField("в");
      this.appendDummyInput()
        .appendField("X").appendField(number(0), "X")
        .appendField("Y").appendField(number(0), "Y")
        .appendField("Z").appendField(number(0), "Z");
      statement(this);
      this.setColour(COLOURS.npc);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.npcRoute] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Задать маршрут").appendField(npcField(), "NPC");
      this.appendDummyInput().appendField("точки").appendField(new Blockly.FieldTextInput("0,0,0; 3,0,0; 3,0,3"), "ROUTE");
      statement(this);
      this.setColour(COLOURS.npc);
      this.setTooltip("Формат точек: x,y,z; x,y,z");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.npcBehavior] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Поведение").appendField(npcField(), "NPC")
        .appendField(new Blockly.FieldDropdown(BEHAVIOR_OPTIONS), "BEHAVIOR");
      statement(this);
      this.setColour(COLOURS.npc);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.npcTalk] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Начать диалог").appendField(npcField(), "NPC").appendField("диалог").appendField(dialogueField(), "DIALOGUE");
      statement(this);
      this.setColour(COLOURS.npc);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.npcAnswer] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Последний ответ игрока");
      valueOutput(this, "String");
      this.setColour(COLOURS.npc);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.npcAnimate] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Анимация").appendField(npcField(), "NPC")
        .appendField(new Blockly.FieldDropdown(ANIM_OPTIONS), "ANIM");
      statement(this);
      this.setColour(COLOURS.npc);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.npcLook] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Повернуть к игроку").appendField(npcField(), "NPC");
      statement(this);
      this.setColour(COLOURS.npc);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.npcSpeed] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Скорость").appendField(npcField(), "NPC").appendField(number(2, 0.1, 20, 0.1), "SPEED");
      statement(this);
      this.setColour(COLOURS.npc);
    }
  };

  // ── Objects ───────────────────────────────────────────────────────────────
  Blockly.Blocks[BLOCK_TYPES.create] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Создать").appendField(new Blockly.FieldDropdown(SHAPE_OPTIONS), "SHAPE").appendField("с именем").appendField(new Blockly.FieldTextInput("Объект"), "NAME");
      this.appendDummyInput()
        .appendField("в X").appendField(number(0), "X")
        .appendField("Y").appendField(number(1), "Y")
        .appendField("Z").appendField(number(0), "Z");
      this.appendDummyInput().appendField("физика").appendField(new Blockly.FieldDropdown(PHYSICS_OPTIONS), "PHYSICS");
      statement(this);
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.remove] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Удалить объект").appendField(targetField(), "TARGET");
      statement(this);
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.move] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Сдвинуть").appendField(targetField(), "TARGET");
      this.appendDummyInput()
        .appendField("X").appendField(number(0), "DX")
        .appendField("Y").appendField(number(0), "DY")
        .appendField("Z").appendField(number(0), "DZ");
      statement(this);
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.rotate] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Повернуть").appendField(targetField(), "TARGET")
        .appendField("по").appendField(new Blockly.FieldDropdown(AXIS_OPTIONS), "AXIS")
        .appendField("на").appendField(number(15, -3600, 3600, 1), "DEG").appendField("°");
      statement(this);
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.scale] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Изменить размер").appendField(targetField(), "TARGET")
        .appendField("в").appendField(number(1.2, 0.1, 20, 0.1), "FACTOR").appendField("раза");
      statement(this);
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.setColor] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Покрасить").appendField(targetField(), "TARGET")
        .appendField("в").appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), "COLOR");
      statement(this);
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.setProperty] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Изменить").appendField(targetField(), "TARGET");
      this.appendDummyInput()
        .appendField("свойство")
        .appendField(new Blockly.FieldDropdown([["Имя", "name"], ["Цвет", "color"], ["X", "px"], ["Y", "py"], ["Z", "pz"]]), "PROPERTY")
        .appendField("на").appendField(new Blockly.FieldTextInput(""), "VALUE");
      statement(this);
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.getPosition] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Координата").appendField(targetField(), "TARGET")
        .appendField(new Blockly.FieldDropdown(AXIS_OPTIONS), "AXIS");
      valueOutput(this, "Number");
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.isTouching] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Столкновение").appendField(targetField(), "TARGET_A")
        .appendField("и").appendField(targetField(), "TARGET_B");
      valueOutput(this, "Boolean");
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.setPhysics] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Физика").appendField(targetField(), "TARGET")
        .appendField(new Blockly.FieldDropdown(ON_OFF_OPTIONS), "STATE");
      statement(this);
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.setVisible] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Объект").appendField(targetField(), "TARGET")
        .appendField(new Blockly.FieldDropdown(VISIBLE_OPTIONS), "STATE");
      statement(this);
      this.setColour(COLOURS.action);
    }
  };

  // ── Physics ───────────────────────────────────────────────────────────────
  Blockly.Blocks[BLOCK_TYPES.applyForce] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Применить силу к").appendField(targetField(), "TARGET");
      this.appendDummyInput()
        .appendField("X").appendField(number(0), "FX")
        .appendField("Y").appendField(number(5), "FY")
        .appendField("Z").appendField(number(0), "FZ");
      statement(this);
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.setMass] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Масса").appendField(targetField(), "TARGET").appendField(number(1, 0.05, 500, 0.05), "MASS");
      statement(this);
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.getVelocity] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Скорость").appendField(targetField(), "TARGET")
        .appendField(new Blockly.FieldDropdown(AXIS_OPTIONS), "AXIS");
      valueOutput(this, "Number");
      this.setColour(COLOURS.action);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.setGravity] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Гравитация").appendField(number(-20, -60, 20, 0.5), "GRAVITY");
      statement(this);
      this.setColour(COLOURS.action);
    }
  };

  // ── UI ────────────────────────────────────────────────────────────────────
  Blockly.Blocks[BLOCK_TYPES.uiText] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Текст").appendField(new Blockly.FieldTextInput("text1"), "ID").appendField("=").appendField(new Blockly.FieldTextInput("Привет"), "TEXT");
      this.appendDummyInput().appendField("позиция").appendField(number(4, 0, 100, 1), "X").appendField(number(8, 0, 100, 1), "Y").appendField("%");
      statement(this);
      this.setColour(COLOURS.ui);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.uiButton] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Кнопка").appendField(new Blockly.FieldTextInput("button1"), "ID").appendField("=").appendField(new Blockly.FieldTextInput("Нажми"), "TEXT");
      this.appendDummyInput().appendField("позиция").appendField(number(4, 0, 100, 1), "X").appendField(number(20, 0, 100, 1), "Y").appendField("%");
      statement(this);
      this.setColour(COLOURS.ui);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.uiShow] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Показать элемент").appendField(new Blockly.FieldTextInput("text1"), "ID");
      statement(this);
      this.setColour(COLOURS.ui);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.uiHide] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Скрыть элемент").appendField(new Blockly.FieldTextInput("text1"), "ID");
      statement(this);
      this.setColour(COLOURS.ui);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.uiSet] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Изменить текст").appendField(new Blockly.FieldTextInput("text1"), "ID").appendField("на").appendField(new Blockly.FieldTextInput(""), "TEXT");
      statement(this);
      this.setColour(COLOURS.ui);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.uiRemove] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Удалить элемент").appendField(new Blockly.FieldTextInput("text1"), "ID");
      statement(this);
      this.setColour(COLOURS.ui);
    }
  };

  // ── Sound ─────────────────────────────────────────────────────────────────
  Blockly.Blocks[BLOCK_TYPES.soundPlay] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Воспроизвести звук").appendField(new Blockly.FieldDropdown(SOUND_FIELD_OPTIONS), "SOUND")
        .appendField("громкость").appendField(number(0.8, 0, 1, 0.05), "VOLUME");
      statement(this);
      this.setColour(COLOURS.sound);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.soundStop] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Остановить музыку");
      statement(this);
      this.setColour(COLOURS.sound);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.soundVolume] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Громкость").appendField(number(0.8, 0, 1, 0.05), "VOLUME");
      statement(this);
      this.setColour(COLOURS.sound);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.musicPlay] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Фоновая музыка").appendField(new Blockly.FieldDropdown(MUSIC_FIELD_OPTIONS), "MUSIC");
      statement(this);
      this.setColour(COLOURS.sound);
    }
  };

  // ── Data ──────────────────────────────────────────────────────────────────
  Blockly.Blocks[BLOCK_TYPES.listCreate] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Создать список").appendField(new Blockly.FieldTextInput("items"), "NAME");
      statement(this);
      this.setColour(COLOURS.data);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.listAdd] = {
    init(this: Blockly.Block) {
      this.appendValueInput("VALUE").appendField("Добавить в список").appendField(new Blockly.FieldTextInput("items"), "NAME");
      statement(this);
      this.setColour(COLOURS.data);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.listRemove] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Удалить из списка").appendField(new Blockly.FieldTextInput("items"), "NAME").appendField("№").appendField(number(0, 0, 1000, 1), "INDEX");
      statement(this);
      this.setColour(COLOURS.data);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.listGet] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Элемент списка").appendField(new Blockly.FieldTextInput("items"), "NAME").appendField("№").appendField(number(0, 0, 1000, 1), "INDEX");
      valueOutput(this);
      this.setColour(COLOURS.data);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.listLength] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Длина списка").appendField(new Blockly.FieldTextInput("items"), "NAME");
      valueOutput(this, "Number");
      this.setColour(COLOURS.data);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.counter] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Изменить счётчик").appendField(new Blockly.FieldTextInput("score"), "NAME")
        .appendField("на").appendField(number(1, -100000, 100000, 1), "DELTA");
      statement(this);
      this.setColour(COLOURS.data);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.counterGet] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Счётчик").appendField(new Blockly.FieldTextInput("score"), "NAME");
      valueOutput(this, "Number");
      this.setColour(COLOURS.data);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.log] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Вывести сообщение").appendField(new Blockly.FieldTextInput("Сообщение"), "TEXT");
      statement(this);
      this.setColour(COLOURS.data);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.emitMessage] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Отправить сообщение").appendField(new Blockly.FieldTextInput("message"), "NAME");
      statement(this);
      this.setColour(COLOURS.data);
      this.setTooltip("Запускает событие «Когда получено сообщение» с таким именем");
    }
  };

  // ── Math / vectors ────────────────────────────────────────────────────────
  Blockly.Blocks[BLOCK_TYPES.random] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Случайное число от").appendField(number(1, -100000, 100000, 1), "MIN").appendField("до").appendField(number(10, -100000, 100000, 1), "MAX");
      valueOutput(this, "Number");
      this.setColour(COLOURS.math);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.distance] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Расстояние между").appendField(targetField(), "TARGET_A").appendField("и").appendField(targetField(), "TARGET_B");
      valueOutput(this, "Number");
      this.setColour(COLOURS.math);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.directionTo] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Направление от").appendField(targetField(), "TARGET_A").appendField("к").appendField(targetField(), "TARGET_B");
      valueOutput(this, "String");
      this.setColour(COLOURS.math);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.clamp] = {
    init(this: Blockly.Block) {
      this.appendValueInput("VALUE").setCheck("Number").appendField("Ограничить");
      this.appendDummyInput().appendField("от").appendField(number(0), "MIN").appendField("до").appendField(number(100), "MAX");
      valueOutput(this, "Number");
      this.setColour(COLOURS.math);
    }
  };

  Blockly.Blocks[BLOCK_TYPES.vector] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Вектор");
      this.appendDummyInput()
        .appendField("X").appendField(number(0), "X")
        .appendField("Y").appendField(number(0), "Y")
        .appendField("Z").appendField(number(0), "Z");
      valueOutput(this, "String");
      this.setColour(COLOURS.math);
    }
  };
}

export function buildToolbox() {
  return {
    kind: "categoryToolbox",
    contents: [
      {
        kind: "category", name: "События", categorystyle: "goldbox_event_category", contents: [
          { kind: "block", type: BLOCK_TYPES.onStart },
          { kind: "block", type: BLOCK_TYPES.onKey },
          { kind: "block", type: BLOCK_TYPES.onCollision },
          { kind: "block", type: BLOCK_TYPES.onInteract },
          { kind: "block", type: BLOCK_TYPES.onSpawn },
          { kind: "block", type: BLOCK_TYPES.onVariableChange },
          { kind: "block", type: BLOCK_TYPES.onAreaEnter },
          { kind: "block", type: BLOCK_TYPES.onAreaExit },
          { kind: "block", type: BLOCK_TYPES.onMessage },
          { kind: "block", type: BLOCK_TYPES.onButton }
        ]
      },
      {
        kind: "category", name: "Управление", categorystyle: "loop_category", contents: [
          { kind: "block", type: "controls_if" },
          { kind: "block", type: BLOCK_TYPES.repeatN },
          { kind: "block", type: BLOCK_TYPES.whileLoop },
          { kind: "block", type: BLOCK_TYPES.breakLoop },
          { kind: "block", type: BLOCK_TYPES.wait },
          { kind: "block", type: BLOCK_TYPES.stop }
        ]
      },
      {
        kind: "category", name: "Игрок", categorystyle: "goldbox_action_category", contents: [
          { kind: "block", type: BLOCK_TYPES.playerMove },
          { kind: "block", type: BLOCK_TYPES.playerSpeed },
          { kind: "block", type: BLOCK_TYPES.playerJump },
          { kind: "block", type: BLOCK_TYPES.playerFace },
          { kind: "block", type: BLOCK_TYPES.playerPosition },
          { kind: "block", type: BLOCK_TYPES.playerHealth },
          { kind: "block", type: BLOCK_TYPES.playerSpawn },
          { kind: "block", type: BLOCK_TYPES.playerState },
          { kind: "block", type: BLOCK_TYPES.playerHealthValue }
        ]
      },
      {
        kind: "category", name: "NPC", categorystyle: "goldbox_action_category", contents: [
          { kind: "block", type: BLOCK_TYPES.npcMove },
          { kind: "block", type: BLOCK_TYPES.npcRoute },
          { kind: "block", type: BLOCK_TYPES.npcBehavior },
          { kind: "block", type: BLOCK_TYPES.npcTalk },
          { kind: "block", type: BLOCK_TYPES.npcAnswer },
          { kind: "block", type: BLOCK_TYPES.npcAnimate },
          { kind: "block", type: BLOCK_TYPES.npcLook },
          { kind: "block", type: BLOCK_TYPES.npcSpeed }
        ]
      },
      {
        kind: "category", name: "Объекты", categorystyle: "goldbox_action_category", contents: [
          { kind: "block", type: BLOCK_TYPES.create },
          { kind: "block", type: BLOCK_TYPES.remove },
          { kind: "block", type: BLOCK_TYPES.move },
          { kind: "block", type: BLOCK_TYPES.rotate },
          { kind: "block", type: BLOCK_TYPES.scale },
          { kind: "block", type: BLOCK_TYPES.setColor },
          { kind: "block", type: BLOCK_TYPES.setProperty },
          { kind: "block", type: BLOCK_TYPES.getPosition },
          { kind: "block", type: BLOCK_TYPES.isTouching },
          { kind: "block", type: BLOCK_TYPES.setPhysics },
          { kind: "block", type: BLOCK_TYPES.setVisible }
        ]
      },
      {
        kind: "category", name: "Физика", categorystyle: "goldbox_action_category", contents: [
          { kind: "block", type: BLOCK_TYPES.applyForce },
          { kind: "block", type: BLOCK_TYPES.setMass },
          { kind: "block", type: BLOCK_TYPES.getVelocity },
          { kind: "block", type: BLOCK_TYPES.setGravity }
        ]
      },
      {
        kind: "category", name: "Интерфейс", categorystyle: "goldbox_action_category", contents: [
          { kind: "block", type: BLOCK_TYPES.uiText },
          { kind: "block", type: BLOCK_TYPES.uiButton },
          { kind: "block", type: BLOCK_TYPES.uiShow },
          { kind: "block", type: BLOCK_TYPES.uiHide },
          { kind: "block", type: BLOCK_TYPES.uiSet },
          { kind: "block", type: BLOCK_TYPES.uiRemove }
        ]
      },
      {
        kind: "category", name: "Звук", categorystyle: "goldbox_action_category", contents: [
          { kind: "block", type: BLOCK_TYPES.soundPlay },
          { kind: "block", type: BLOCK_TYPES.musicPlay },
          { kind: "block", type: BLOCK_TYPES.soundStop },
          { kind: "block", type: BLOCK_TYPES.soundVolume }
        ]
      },
      {
        kind: "category", name: "Данные", categorystyle: "variable_category", contents: [
          { kind: "block", type: BLOCK_TYPES.listCreate },
          { kind: "block", type: BLOCK_TYPES.listAdd },
          { kind: "block", type: BLOCK_TYPES.listRemove },
          { kind: "block", type: BLOCK_TYPES.listGet },
          { kind: "block", type: BLOCK_TYPES.listLength },
          { kind: "block", type: BLOCK_TYPES.counter },
          { kind: "block", type: BLOCK_TYPES.counterGet },
          { kind: "block", type: BLOCK_TYPES.log },
          { kind: "block", type: BLOCK_TYPES.emitMessage },
          { kind: "block", type: "variables_get" },
          { kind: "block", type: "variables_set" }
        ]
      },
      {
        kind: "category", name: "Математика", categorystyle: "math_category", contents: [
          { kind: "block", type: "math_number" },
          { kind: "block", type: "math_arithmetic" },
          { kind: "block", type: "math_modulo" },
          { kind: "block", type: "math_random_int" },
          { kind: "block", type: BLOCK_TYPES.random },
          { kind: "block", type: BLOCK_TYPES.distance },
          { kind: "block", type: BLOCK_TYPES.directionTo },
          { kind: "block", type: BLOCK_TYPES.clamp },
          { kind: "block", type: BLOCK_TYPES.vector }
        ]
      },
      {
        kind: "category", name: "Логика", categorystyle: "logic_category", contents: [
          { kind: "block", type: "logic_compare" },
          { kind: "block", type: "logic_operation" },
          { kind: "block", type: "logic_negate" },
          { kind: "block", type: "logic_boolean" }
        ]
      },
      {
        kind: "category", name: "Текст", categorystyle: "text_category", contents: [
          { kind: "block", type: "text" },
          { kind: "block", type: "text_join" }
        ]
      },
      { kind: "category", name: "Переменные", custom: "VARIABLE", categorystyle: "variable_category" },
      { kind: "category", name: "Функции", custom: "PROCEDURE", categorystyle: "procedure_category" }
    ]
  };
}
