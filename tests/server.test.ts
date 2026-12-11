// @ts-expect-error server modules are plain ESM JavaScript
import { aiConfig, buildMessages, sanitizeActions } from "../server/ai.mjs";
import { describe, expect, it } from "vitest";

describe("AI server helpers", () => {
  it("filters unknown actions and clamps payloads", () => {
    const actions = sanitizeActions([
      { op: "addObject", object: { name: "Куб" } },
      { op: "hack" },
      { op: "setCode", language: "javascript", code: "x".repeat(30000) },
      "nope"
    ]);
    expect(actions).toHaveLength(2);
    expect(actions[1].code.length).toBe(20000);
  });

  it("builds a prompt with the project, catalog and request", () => {
    const messages = buildMessages({
      prompt: "Создай город",
      mode: "create",
      project: { title: "Проект", objects: [] },
      blockCatalog: [{ type: "goldbox_on_start", category: "События", kind: "event", summary: "Старт", fields: [] }]
    });
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe("system");
    expect(messages[1].content).toContain("Создай город");
    expect(messages[1].content).toContain("goldbox_on_start");
    expect(messages[1].content).toContain("CURRENT PROJECT");
  });

  it("reports missing provider configuration instead of faking it", () => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.AI_API_KEY;
    const config = aiConfig();
    expect(config.configured).toBe(false);
  });
});
