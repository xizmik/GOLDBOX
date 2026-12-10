export const starterJavaScript = `// Добро пожаловать в GOLDBOX!
// Объекты сцены будут доступны через API goldbox.

goldbox.log("Моя первая игра!");

const cube = goldbox.find("Cube");
if (cube) {
  cube.rotate(0, 0.02, 0);
}
`;

export const starterTypeScript = `// TypeScript — JavaScript с проверкой типов.
// API GOLDBOX будет иметь типизированные подсказки.

goldbox.log("Привет, GOLDBOX!");

const player = goldbox.find("Cube");
player?.setColor("#39d6a5");
`;

export const starterLua = `-- Скрипты на Lua в GOLDBOX
print("Привет, GOLDBOX!")

-- Пример игровой логики:
-- local score = 0
-- score = score + 1
`;

export const starterBlocks = [
  { kind: "event", label: "Когда игра запущена" },
  { kind: "action", label: "Повернуть объект Cube" },
  { kind: "value", label: "На 15 градусов" }
];