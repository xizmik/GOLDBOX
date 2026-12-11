import { beforeEach, describe, expect, it } from "vitest";
import { createEmptyProject } from "../src/game/defaults";
import {
  backupProject,
  deleteLocalProject,
  getActiveProjectId,
  listBackups,
  listLocalProjects,
  loadLocalProject,
  loadDraft,
  saveDraft,
  saveLocalProject,
  saveLocalPublished,
  listLocalPublished,
  loadAppearancePresets,
  saveAppearancePreset
} from "../src/game/storage";

describe("local storage", () => {
  beforeEach(() => localStorage.clear());

  it("saves, lists and loads projects", () => {
    const project = createEmptyProject("Тест");
    expect(saveLocalProject(project)).toBe(true);
    expect(getActiveProjectId()).toBe(project.id);
    const list = listLocalProjects();
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe("Тест");
    const loaded = loadLocalProject(project.id);
    expect(loaded?.objects.length).toBe(project.objects.length);
    deleteLocalProject(project.id);
    expect(listLocalProjects()).toHaveLength(0);
  });

  it("keeps draft and backups", () => {
    const project = createEmptyProject("Черновик");
    expect(saveDraft(project)).toBe(true);
    expect(loadDraft()?.title).toBe("Черновик");
    backupProject(project);
    backupProject(project);
    expect(listBackups(project.id)).toHaveLength(2);
  });

  it("stores local published games and appearance presets", () => {
    const project = createEmptyProject("Опубликованная");
    saveLocalPublished({
      id: project.id,
      title: project.title,
      description: "",
      author: "Тест",
      aiGenerated: true,
      updatedAt: new Date().toISOString(),
      project,
      source: "local"
    });
    const published = listLocalPublished();
    expect(published).toHaveLength(1);
    expect(published[0].aiGenerated).toBe(true);

    saveAppearancePreset("Мой герой", project.player.appearance);
    expect(loadAppearancePresets()["Мой герой"]).toBeTruthy();
  });
});
