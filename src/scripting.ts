export const starterJavaScript = `// Добро пожаловать в MAVORA!
// Объекты сцены будут доступны через API mavora.

mavora.log("Моя первая игра!");

const cube = mavora.find("Cube");
if (cube) {
  cube.rotate(0, 0.02, 0);
}
`;

export const starterTypeScript = `// TypeScript — JavaScript с проверкой типов.
// API MAVORA будет иметь типизированные подсказки.

mavora.log("Привет, MAVORA!");

const player = mavora.find("Cube");
player?.setColor("#39d6a5");
`;

export const starterLua = `-- Скрипты на Lua в MAVORA
print("Привет, MAVORA!")

-- Пример игровой логики:
-- local score = 0
-- score = score + 1
`;

export const starterBlocks = [
  { kind: "event", label: "Когда игра запущена" },
  { kind: "action", label: "Повернуть объект Cube" },
  { kind: "value", label: "На 15 градусов" }
];