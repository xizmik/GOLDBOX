import type { SceneObject, SceneObjectType } from "./engine";

export interface GoldboxTarget {
  readonly id: string;
  readonly name: string;
  readonly position: [number, number, number];
  readonly color: string;
  move(dx?: number, dy?: number, dz?: number): void;
  rotate(axis?: 0 | 1 | 2 | "x" | "y" | "z", degrees?: number): void;
  scale(factor?: number): void;
  setColor(color?: string): void;
  remove(): void;
}

export interface GoldboxCreateOptions {
  name?: string;
  position?: [number, number, number];
  color?: string;
  scale?: [number, number, number];
}

export interface GoldboxApi {
  readonly selected: GoldboxTarget | null;
  readonly objects: GoldboxTarget[];
  find(name: string): GoldboxTarget | null;
  create(type?: SceneObjectType, options?: GoldboxCreateOptions): GoldboxTarget | null;
  log(message: string): void;
}

export const GOLDBOX_API_SNIPPET = `
// GOLDBOX API
// goldbox.find(name)          — найти объект по имени/id
// goldbox.create(type, opts)  — создать объект (box, sphere, cylinder, cone, torus)
// goldbox.selected            — текущий выделенный объект
// goldbox.objects             — все объекты сцены
// goldbox.log(message)        — вывести сообщение
// target.move(dx, dy, dz)     — сдвинуть объект
// target.rotate(axis, deg)    — повернуть (axis: 'x'|'y'|'z' или 0|1|2)
// target.scale(factor)        — изменить размер
// target.setColor(color)      — изменить цвет
// target.remove()             — удалить объект
`;

export function isSceneObjectType(value: unknown): value is SceneObjectType {
  return value === "box" || value === "sphere" || value === "cylinder" || value === "cone" || value === "torus" || value === "floor";
}

export function summarizeObjects(objects: SceneObject[]): string {
  return objects.map((o) => `${o.name} (${o.type})`).join(", ");
}
