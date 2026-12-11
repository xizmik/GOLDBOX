import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildCharacterModel } from "../src/game/character";
import { DEFAULT_APPEARANCE } from "../src/game/defaults";
import type { PlayerAppearance } from "../src/game/types";

const variants: Partial<PlayerAppearance>[] = [
  { bodyType: "slim", headShape: "round", hairStyle: "short", face: "smile", shirtStyle: "t-shirt", accessory: "none" },
  { bodyType: "normal", headShape: "square", hairStyle: "long", face: "serious", shirtStyle: "jacket", accessory: "hat" },
  { bodyType: "broad", headShape: "oval", hairStyle: "mohawk", face: "surprised", shirtStyle: "armor", accessory: "glasses" },
  { bodyType: "normal", headShape: "round", hairStyle: "ponytail", face: "neutral", shirtStyle: "hoodie", accessory: "backpack" },
  { bodyType: "slim", headShape: "oval", hairStyle: "bun", face: "smile", shirtStyle: "t-shirt", accessory: "crown" }
];

describe("character model", () => {
  it("builds a real 3D model for every appearance option", () => {
    for (const variant of variants) {
      const model = buildCharacterModel({ ...DEFAULT_APPEARANCE, ...variant });
      let meshes = 0;
      model.group.traverse((node) => {
        if (node instanceof THREE.Mesh) meshes++;
      });
      expect(meshes).toBeGreaterThan(8);
      expect(model.headHeight).toBeGreaterThan(1);
      model.update({ moving: true, running: true, onGround: true, speed: 7, dt: 0.016 });
      model.update({ moving: false, running: false, onGround: false, speed: 0, dt: 0.016 });
      model.setManualAnimation?.("wave");
      model.update({ moving: false, running: false, onGround: true, speed: 0, dt: 0.016 });
      model.dispose();
    }
  });

  it("applies the appearance scale to the whole model", () => {
    const model = buildCharacterModel({ ...DEFAULT_APPEARANCE, scale: 1.4 });
    expect(model.group.scale.x).toBeCloseTo(1.4);
    expect(model.height).toBeGreaterThan(2.4);
    model.dispose();
  });
});
