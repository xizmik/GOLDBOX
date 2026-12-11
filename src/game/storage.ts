import type { GameProject, PlayerAppearance, ProjectSummary, PublishedGame } from "./types";
import { normalizeProject, projectSummary } from "./defaults";

const PROJECTS_KEY = "goldbox.projects.v3";
const ACTIVE_KEY = "goldbox.activeProjectId";
const DRAFT_KEY = "goldbox.draft.v3";
const BACKUP_PREFIX = "goldbox.backups.";
const PRESETS_KEY = "goldbox.appearancePresets";
const SETTINGS_KEY = "goldbox.appSettings";
const LOCAL_PUBLISHED_KEY = "goldbox.published.local";

export interface AppSettings {
  autosave: boolean;
  cloudAutosave: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = { autosave: true, cloudAutosave: true };

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function readProjects(): Record<string, unknown> {
  return readJson<Record<string, unknown>>(PROJECTS_KEY, {});
}

export function listLocalProjects(): ProjectSummary[] {
  const projects = readProjects();
  return Object.values(projects)
    .map((raw) => projectSummary(normalizeProject(raw)))
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export function saveLocalProject(project: GameProject): boolean {
  const projects = readProjects();
  projects[project.id] = project;
  const ok = writeJson(PROJECTS_KEY, projects);
  if (ok) setActiveProjectId(project.id);
  return ok;
}

export function loadLocalProject(id: string): GameProject | null {
  const projects = readProjects();
  const raw = projects[id];
  return raw ? normalizeProject(raw) : null;
}

export function deleteLocalProject(id: string): void {
  const projects = readProjects();
  delete projects[id];
  writeJson(PROJECTS_KEY, projects);
  try {
    localStorage.removeItem(BACKUP_PREFIX + id);
  } catch {
    /* ignore */
  }
}

export function setActiveProjectId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    /* ignore */
  }
}

export function getActiveProjectId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function saveDraft(project: GameProject): boolean {
  return writeJson(DRAFT_KEY, project);
}

export function loadDraft(): GameProject | null {
  const raw = readJson<unknown>(DRAFT_KEY, null);
  return raw ? normalizeProject(raw) : null;
}

export interface ProjectBackup {
  at: string;
  title: string;
  project: GameProject;
}

export function backupProject(project: GameProject): void {
  const key = BACKUP_PREFIX + project.id;
  const existing = readJson<ProjectBackup[]>(key, []);
  const entry: ProjectBackup = { at: new Date().toISOString(), title: project.title, project };
  const next = [entry, ...existing].slice(0, 5);
  writeJson(key, next);
}

export function listBackups(projectId: string): ProjectBackup[] {
  return readJson<ProjectBackup[]>(BACKUP_PREFIX + projectId, []);
}

export function loadAppearancePresets(): Record<string, PlayerAppearance> {
  return readJson<Record<string, PlayerAppearance>>(PRESETS_KEY, {});
}

export function saveAppearancePreset(name: string, appearance: PlayerAppearance): void {
  const presets = loadAppearancePresets();
  presets[name] = appearance;
  writeJson(PRESETS_KEY, presets);
}

export function deleteAppearancePreset(name: string): void {
  const presets = loadAppearancePresets();
  delete presets[name];
  writeJson(PRESETS_KEY, presets);
}

export function loadAppSettings(): AppSettings {
  return { ...DEFAULT_APP_SETTINGS, ...readJson<Partial<AppSettings>>(SETTINGS_KEY, {}) };
}

export function saveAppSettings(settings: AppSettings): void {
  writeJson(SETTINGS_KEY, settings);
}

export function listLocalPublished(): PublishedGame[] {
  return readJson<PublishedGame[]>(LOCAL_PUBLISHED_KEY, []);
}

export function saveLocalPublished(game: PublishedGame): void {
  const games = listLocalPublished().filter((g) => g.id !== game.id);
  games.unshift(game);
  writeJson(LOCAL_PUBLISHED_KEY, games.slice(0, 100));
}

export function removeLocalPublished(id: string): void {
  writeJson(LOCAL_PUBLISHED_KEY, listLocalPublished().filter((g) => g.id !== id));
}

export function exportProjectFile(project: GameProject): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${project.title.replace(/[^\wа-яА-ЯёЁ -]/g, "").trim() || "goldbox-project"}.goldbox.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export async function importProjectFile(file: File): Promise<GameProject> {
  const text = await file.text();
  const parsed = JSON.parse(text) as unknown;
  return normalizeProject(parsed, file.name.replace(/\.(goldbox\.)?json$/i, "") || "Импортированный проект");
}
