import { GOLDBOX_API_SNIPPET } from "./goldbox-api";

export const starterJavaScript = `${GOLDBOX_API_SNIPPET}
// Добро пожаловать в GOLDBOX!
// Скрипт выполняется в песочнице: доступен только объект goldbox.

goldbox.log("Моя первая игра!");

const cube = goldbox.find("Cube");
if (cube) {
  cube.rotate("y", 45);
  cube.setColor("#39d6a5");
}

goldbox.create("sphere", { name: "Мяч", position: [0, 2, 0], color: "#d5b56b" });

const ball = goldbox.find("Мяч");
if (ball) {
  ball.move(0, 0.5, 0);
}
`;

export const starterTypeScript = `${GOLDBOX_API_SNIPPET}
// TypeScript — JavaScript с проверкой типов.
// При запуске код исполняется как JavaScript в песочнице.

goldbox.log("Привет, GOLDBOX!");

const player = goldbox.find("Cube");
if (player) {
  player.setColor("#39d6a5");
  player.scale(1.5);
}
`;

export const starterLua = `-- Скрипты на Lua в GOLDBOX
-- print и goldbox доступны из песочницы.

print("Привет, GOLDBOX!")

local cube = goldbox.find("Cube")
if cube then
  cube.rotate(2, 45)  -- ось Z = 2 (0=X, 1=Y, 2=Z)
  cube.setColor("#d5b56b")
end

local ball = goldbox.create("sphere")
goldbox.log("Создали сферу!")
`;

export const starterBlocks = [
  { kind: "event", label: "Когда игра запущена" },
  { kind: "action", label: "Повернуть объект Cube" },
  { kind: "value", label: "На 15 градусов" }
];
