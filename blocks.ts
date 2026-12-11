import * as Blockly from "blockly";

const KEY_OPTIONS: [string, string][] = [
  ["←", "ArrowLeft"], ["→", "ArrowRight"], ["↑", "ArrowUp"], ["↓", "ArrowDown"],
  ["Пробел", " "], ["W", "w"], ["A", "a"], ["S", "s"], ["D", "d"]
];
const AXIS_OPTIONS: [string, string][] = [["X", "0"], ["Y", "1"], ["Z", "2"]];
const COLOR_OPTIONS: [string, string][] = [
  ["Золото", "#b58b3c"], ["Серый", "#858b96"], ["Белый", "#e5e7eb"], ["Красный", "#df6262"],
  ["Синий", "#5d91d6"], ["Зелёный", "#59b889"], ["Фиолетовый", "#9b76d1"], ["Чёрный", "#252932"]
];
const SHAPE_OPTIONS: [string, string][] = [
  ["Куб", "box"], ["Сфера", "sphere"], ["Цилиндр", "cylinder"], ["Конус", "cone"], ["Тор", "torus"]
];

export const BLOCK_TYPES = {
  onStart: "goldbox_on_start",
  onKey: "goldbox_on_key",
  move: "goldbox_move",
  rotate: "goldbox_rotate",
  scale: "goldbox_scale",
  setColor: "goldbox_set_color",
  createObject: "goldbox_create",
  removeObject: "goldbox_remove",
  setProperty: "goldbox_set_property",
  repeatN: "goldbox_repeat_n",
  forever: "goldbox_forever",
  wait: "goldbox_wait",
  counter: "goldbox_counter"
} as const;

export function registerGoldboxBlocks() {
  if (Blockly.Blocks[BLOCK_TYPES.onStart]) return;

  Blockly.Blocks[BLOCK_TYPES.onStart] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Когда игра запущена");
      this.setNextStatement(true);
      this.setColour("#b58b3c");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.onKey] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Когда нажата клавиша").appendField(new Blockly.FieldDropdown(KEY_OPTIONS), "KEY");
      this.setNextStatement(true);
      this.setColour("#b58b3c");
    }
  };

  // Универсальный хелпер: поле "Объект" с именем + опция "Все объекты"
  function objectNameField(defaultName = "Cube") {
    return new Blockly.FieldTextInput(defaultName, (value) => value || "Cube");
  }

  Blockly.Blocks[BLOCK_TYPES.move] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Сдвинуть объект")
        .appendField(objectNameField(), "TARGET_NAME");
      this.appendDummyInput()
        .appendField("X").appendField(new Blockly.FieldNumber(0, -1000, 1000, 0.1), "DX")
        .appendField("Y").appendField(new Blockly.FieldNumber(0, -1000, 1000, 0.1), "DY")
        .appendField("Z").appendField(new Blockly.FieldNumber(0, -1000, 1000, 0.1), "DZ");
      this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#73839a");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.rotate] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Повернуть объект")
        .appendField(objectNameField(), "TARGET_NAME")
        .appendField("по").appendField(new Blockly.FieldDropdown(AXIS_OPTIONS), "AXIS")
        .appendField("на").appendField(new Blockly.FieldNumber(15, -360, 360, 1), "DEG").appendField("°");
      this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#73839a");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.setColor] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Покрасить объект")
        .appendField(objectNameField(), "TARGET_NAME")
        .appendField("в").appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), "COLOR");
      this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#b58b3c");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.scale] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Изменить размер объекта")
        .appendField(objectNameField(), "TARGET_NAME")
        .appendField("в").appendField(new Blockly.FieldNumber(1.2, 0.1, 10, 0.1), "FACTOR").appendField("раза");
      this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#73839a");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.createObject] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Создать").appendField(new Blockly.FieldDropdown(SHAPE_OPTIONS), "SHAPE")
        .appendField("и назвать").appendField(new Blockly.FieldTextInput("Новый"), "NAME");
      this.appendDummyInput()
        .appendField("в позиции X").appendField(new Blockly.FieldNumber(0, -50, 50, 0.5), "PX")
        .appendField("Y").appendField(new Blockly.FieldNumber(1, -50, 50, 0.5), "PY")
        .appendField("Z").appendField(new Blockly.FieldNumber(0, -50, 50, 0.5), "PZ");
      this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#8c6f3e");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.removeObject] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Удалить объект").appendField(objectNameField(), "TARGET_NAME");
      this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#8c4e3e");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.setProperty] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Изменить у объекта").appendField(objectNameField(), "TARGET_NAME");
      this.appendDummyInput()
        .appendField("свойство")
        .appendField(new Blockly.FieldDropdown([
          ["Имя", "name"], ["Цвет", "color"], ["X позиция", "px"], ["Y позиция", "py"], ["Z позиция", "pz"]
        ]), "PROPERTY")
        .appendField("на").appendField(new Blockly.FieldTextInput(""), "VALUE");
      this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#73839a");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.repeatN] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Повторить").appendField(new Blockly.FieldNumber(3, 1, 1000, 1), "TIMES").appendField("раз");
      this.appendStatementInput("DO").setCheck(null);
      this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#6f6f8f");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.forever] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField("Всегда повторять");
      this.appendStatementInput("DO").setCheck(null);
      this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#6f6f8f");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.wait] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Подождать").appendField(new Blockly.FieldNumber(1, 0, 60, 0.1), "SECONDS").appendField("сек");
      this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#8a7a5c");
    }
  };

  Blockly.Blocks[BLOCK_TYPES.counter] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField("Изменить счётчик").appendField(new Blockly.FieldTextInput("score"), "NAME")
        .appendField("на").appendField(new Blockly.FieldNumber(1, -1000, 1000, 1), "DELTA");
      this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#8a6f5c");
    }
  };
}

export function buildToolbox() {
  return {
    kind: "categoryToolbox",
    contents: [
      { kind: "category", name: "События", categorystyle: "goldbox_event_category", contents: [
        { kind: "block", type: BLOCK_TYPES.onStart },
        { kind: "block", type: BLOCK_TYPES.onKey }
      ]},
      { kind: "category", name: "Действия", categorystyle: "goldbox_action_category", contents: [
        { kind: "block", type: BLOCK_TYPES.move },
        { kind: "block", type: BLOCK_TYPES.rotate },
        { kind: "block", type: BLOCK_TYPES.scale },
        { kind: "block", type: BLOCK_TYPES.setColor },
        { kind: "block", type: BLOCK_TYPES.setProperty }
      ]},
      { kind: "category", name: "Объекты", categorystyle: "goldbox_action_category", contents: [
        { kind: "block", type: BLOCK_TYPES.createObject },
        { kind: "block", type: BLOCK_TYPES.removeObject }
      ]},
      { kind: "category", name: "Управление", categorystyle: "loop_category", contents: [
        { kind: "block", type: BLOCK_TYPES.repeatN },
        { kind: "block", type: BLOCK_TYPES.forever },
        { kind: "block", type: BLOCK_TYPES.wait },
        { kind: "block", type: BLOCK_TYPES.counter }
      ]},
      { kind: "category", name: "Логика", categorystyle: "logic_category", contents: [
        { kind: "block", type: "controls_if" },
        { kind: "block", type: "logic_compare" },
        { kind: "block", type: "logic_boolean" }
      ]},
      { kind: "category", name: "Числа и текст", categorystyle: "math_category", contents: [
        { kind: "block", type: "math_number" },
        { kind: "block", type: "text" }
      ]}
    ]
  };
}
