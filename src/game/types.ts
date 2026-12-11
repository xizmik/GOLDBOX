export type SceneObjectType = "box" | "sphere" | "cylinder" | "cone" | "torus" | "floor";

export type Vec3 = [number, number, number];

export interface SceneObject {
  id: string;
  type: SceneObjectType;
  name: string;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  color: string;
  /** "dynamic" objects are simulated by the physics world during play. */
  physics?: "static" | "dynamic" | "none";
  mass?: number;
  visible?: boolean;
}

export type BodyType = "slim" | "normal" | "broad";
export type HeadShape = "round" | "square" | "oval";
export type FaceStyle = "neutral" | "smile" | "serious" | "surprised";
export type HairStyle = "none" | "short" | "long" | "ponytail" | "mohawk" | "bun";
export type ShirtStyle = "t-shirt" | "jacket" | "hoodie" | "armor";
export type AccessoryStyle = "none" | "hat" | "glasses" | "backpack" | "scarf" | "crown";

export interface PlayerAppearance {
  bodyType: BodyType;
  skinColor: string;
  headShape: HeadShape;
  face: FaceStyle;
  hairStyle: HairStyle;
  hairColor: string;
  shirtStyle: ShirtStyle;
  shirtColor: string;
  pantsColor: string;
  shoeColor: string;
  accessory: AccessoryStyle;
  accessoryColor: string;
  scale: number;
}

export type NpcBehavior = "idle" | "patrol" | "follow" | "guard";

export interface NpcConfig {
  id: string;
  name: string;
  position: Vec3;
  rotationY: number;
  scale: number;
  appearance: PlayerAppearance;
  behavior: NpcBehavior;
  speed: number;
  waypoints: Vec3[];
  lookAtPlayer: boolean;
  interactionRange: number;
  dialogueId: string | null;
  health: number;
}

export type DialogueActionType =
  | "message"
  | "counter"
  | "setVariable"
  | "startDialogue"
  | "close"
  | "sound"
  | "endGame";

export interface DialogueAction {
  type: DialogueActionType;
  name?: string;
  value?: string | number;
  delta?: number;
  sound?: string;
}

export interface DialogueOption {
  id: string;
  label: string;
  next: string | null;
  actions: DialogueAction[];
}

export interface DialogueNode {
  id: string;
  text: string;
  speaker?: string;
  options: DialogueOption[];
}

export interface DialogueTree {
  id: string;
  start: string;
  nodes: Record<string, DialogueNode>;
}

export type UiElementType = "text" | "button" | "panel";

export interface UiElement {
  id: string;
  type: UiElementType;
  text: string;
  /** Position in percent of the game viewport. */
  x: number;
  y: number;
  color: string;
  background: string;
  fontSize: number;
  visible: boolean;
}

export interface TriggerZone {
  id: string;
  name: string;
  position: Vec3;
  size: Vec3;
  color: string;
  once: boolean;
}

export interface SceneSettings {
  background: string;
  ambientIntensity: number;
  sunIntensity: number;
  gravity: number;
  showGrid: boolean;
  shadows: boolean;
  cameraMode: "third" | "first";
  cameraDistance: number;
  spawnPoint: Vec3;
}

export interface PlayerConfig {
  enabled: boolean;
  appearance: PlayerAppearance;
  walkSpeed: number;
  runSpeed: number;
  jumpHeight: number;
  health: number;
  spawn: Vec3;
}

export interface ScriptCode {
  javascript: string;
  typescript: string;
  lua: string;
}

export interface AiPromptRecord {
  prompt: string;
  at: string;
  provider: string;
}

export interface GameProject {
  version: 3;
  id: string;
  title: string;
  description: string;
  aiGenerated: boolean;
  aiPrompts: AiPromptRecord[];
  objects: SceneObject[];
  triggers: TriggerZone[];
  settings: SceneSettings;
  player: PlayerConfig;
  npcs: NpcConfig[];
  dialogues: Record<string, DialogueTree>;
  blocks: unknown | null;
  code: ScriptCode;
  ui: UiElement[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  description: string;
  aiGenerated: boolean;
  updatedAt: string;
  objects: number;
  npcs: number;
}

export interface PublishedGame {
  id: string;
  title: string;
  description: string;
  author: string;
  aiGenerated: boolean;
  updatedAt: string;
  project: GameProject;
  source: "cloud" | "local";
}
