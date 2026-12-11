import * as THREE from "three";
import type { PlayerAppearance } from "./types";

export interface CharacterAnimationState {
  moving: boolean;
  running: boolean;
  onGround: boolean;
  speed: number;
  dt: number;
}

export interface CharacterModel {
  group: THREE.Group;
  headHeight: number;
  height: number;
  update: (state: CharacterAnimationState) => void;
  setManualAnimation?: (name: string | null) => void;
  dispose: () => void;
}

const BODY_METRICS: Record<PlayerAppearance["bodyType"], { torsoWidth: number; torsoDepth: number; limb: number }> = {
  slim: { torsoWidth: 0.42, torsoDepth: 0.24, limb: 0.115 },
  normal: { torsoWidth: 0.52, torsoDepth: 0.28, limb: 0.14 },
  broad: { torsoWidth: 0.62, torsoDepth: 0.32, limb: 0.17 }
};

function material(color: string, roughness = 0.75, metalness = 0.05): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function mesh(geometry: THREE.BufferGeometry, mat: THREE.Material, position?: [number, number, number]): THREE.Mesh {
  const m = new THREE.Mesh(geometry, mat);
  if (position) m.position.set(...position);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildHead(appearance: PlayerAppearance, skin: THREE.Material, hair: THREE.Material) {
  const head = new THREE.Group();
  head.position.y = 0.58;
  const shape = appearance.headShape;
  const headMesh =
    shape === "square"
      ? mesh(new THREE.BoxGeometry(0.34, 0.36, 0.32), skin)
      : shape === "oval"
        ? mesh(new THREE.SphereGeometry(0.2, 20, 16), skin)
        : mesh(new THREE.SphereGeometry(0.21, 20, 16), skin);
  if (shape === "oval") headMesh.scale.set(0.92, 1.16, 0.98);
  head.add(headMesh);

  const faceZ = shape === "square" ? 0.17 : 0.2;
  const eyeMat = new THREE.MeshStandardMaterial({ color: "#1a1c22", roughness: 0.35 });
  const eyeY = 0.03;
  const eyeX = 0.072;
  const eyeSize = appearance.face === "surprised" ? 0.045 : 0.032;
  const eyeGeo = new THREE.SphereGeometry(eyeSize, 10, 8);
  const leftEye = mesh(eyeGeo, eyeMat, [-eyeX, eyeY, faceZ]);
  const rightEye = mesh(eyeGeo, eyeMat, [eyeX, eyeY, faceZ]);
  head.add(leftEye, rightEye);

  const mouthMat = new THREE.MeshStandardMaterial({ color: "#5b2f2f", roughness: 0.6 });
  if (appearance.face === "smile") {
    const mouth = mesh(new THREE.TorusGeometry(0.045, 0.011, 6, 12, Math.PI), mouthMat, [0, -0.065, faceZ]);
    mouth.rotation.z = Math.PI;
    head.add(mouth);
  } else if (appearance.face === "surprised") {
    head.add(mesh(new THREE.SphereGeometry(0.028, 10, 8), mouthMat, [0, -0.075, faceZ]));
  } else if (appearance.face === "serious") {
    head.add(mesh(new THREE.BoxGeometry(0.085, 0.014, 0.02), mouthMat, [0, -0.065, faceZ]));
  } else {
    head.add(mesh(new THREE.BoxGeometry(0.06, 0.014, 0.02), mouthMat, [0, -0.07, faceZ]));
  }

  if (appearance.face === "serious") {
    const browMat = new THREE.MeshStandardMaterial({ color: appearance.hairColor, roughness: 0.8 });
    head.add(mesh(new THREE.BoxGeometry(0.06, 0.012, 0.02), browMat, [-eyeX, 0.09, faceZ]));
    head.add(mesh(new THREE.BoxGeometry(0.06, 0.012, 0.02), browMat, [eyeX, 0.09, faceZ]));
  }

  const hairGroup = new THREE.Group();
  switch (appearance.hairStyle) {
    case "short": {
      const cap = mesh(new THREE.SphereGeometry(0.218, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), hair, [0, 0.015, 0]);
      cap.scale.set(1.03, 0.86, 1.03);
      hairGroup.add(cap);
      break;
    }
    case "long": {
      const cap = mesh(new THREE.SphereGeometry(0.222, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), hair, [0, 0.015, 0]);
      cap.scale.set(1.04, 0.9, 1.04);
      hairGroup.add(cap);
      hairGroup.add(mesh(new THREE.BoxGeometry(0.34, 0.42, 0.1), hair, [0, -0.12, -0.15]));
      break;
    }
    case "ponytail": {
      const cap = mesh(new THREE.SphereGeometry(0.22, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), hair, [0, 0.015, 0]);
      cap.scale.set(1.03, 0.9, 1.03);
      hairGroup.add(cap);
      const tail = mesh(new THREE.CapsuleGeometry(0.06, 0.24, 6, 10), hair, [0, -0.06, -0.24]);
      tail.rotation.x = 0.35;
      hairGroup.add(tail);
      break;
    }
    case "mohawk": {
      const crest = mesh(new THREE.BoxGeometry(0.07, 0.16, 0.36), hair, [0, 0.22, 0]);
      crest.rotation.x = 0.05;
      hairGroup.add(crest);
      break;
    }
    case "bun": {
      const cap = mesh(new THREE.SphereGeometry(0.218, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), hair, [0, 0.015, 0]);
      cap.scale.set(1.03, 0.88, 1.03);
      hairGroup.add(cap);
      hairGroup.add(mesh(new THREE.SphereGeometry(0.09, 14, 12), hair, [0, 0.2, -0.12]));
      break;
    }
    default:
      break;
  }
  head.add(hairGroup);
  return head;
}

function buildAccessory(appearance: PlayerAppearance, head: THREE.Group, torso: THREE.Group) {
  const accent = material(appearance.accessoryColor, 0.45, 0.25);
  const dark = new THREE.MeshStandardMaterial({ color: "#22252c", roughness: 0.35, metalness: 0.3 });
  switch (appearance.accessory) {
    case "hat": {
      const brim = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.028, 24), accent, [0, 0.17, 0]);
      const crown = mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.18, 20), accent, [0, 0.26, 0]);
      head.add(brim, crown);
      break;
    }
    case "glasses": {
      const lensGeo = new THREE.TorusGeometry(0.07, 0.012, 8, 16);
      const left = mesh(lensGeo, dark, [-0.072, 0.03, 0.2]);
      const right = mesh(lensGeo, dark, [0.072, 0.03, 0.2]);
      const bridge = mesh(new THREE.BoxGeometry(0.06, 0.012, 0.012), dark, [0, 0.03, 0.2]);
      head.add(left, right, bridge);
      break;
    }
    case "backpack": {
      torso.add(mesh(new THREE.BoxGeometry(0.34, 0.42, 0.16), accent, [0, -0.06, -0.24]));
      torso.add(mesh(new THREE.BoxGeometry(0.06, 0.34, 0.02), dark, [-0.11, -0.04, -0.32]));
      torso.add(mesh(new THREE.BoxGeometry(0.06, 0.34, 0.02), dark, [0.11, -0.04, -0.32]));
      break;
    }
    case "scarf": {
      torso.add(mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 20), accent, [0, 0.36, 0]));
      torso.add(mesh(new THREE.BoxGeometry(0.1, 0.28, 0.05), accent, [0.1, 0.2, 0.12]));
      break;
    }
    case "crown": {
      const band = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 18, 1, true), accent, [0, 0.24, 0]);
      head.add(band);
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        head.add(mesh(new THREE.ConeGeometry(0.03, 0.1, 8), accent, [Math.cos(angle) * 0.13, 0.3, Math.sin(angle) * 0.13]));
      }
      break;
    }
    default:
      break;
  }
}

export function buildCharacterModel(appearance: PlayerAppearance): CharacterModel {
  const metrics = BODY_METRICS[appearance.bodyType] ?? BODY_METRICS.normal;
  const group = new THREE.Group();
  const skin = material(appearance.skinColor, 0.7);
  const hair = material(appearance.hairColor, 0.85);
  const shirt = material(appearance.shirtColor, appearance.shirtStyle === "armor" ? 0.35 : 0.8, appearance.shirtStyle === "armor" ? 0.55 : 0.05);
  const pants = material(appearance.pantsColor, 0.85);
  const shoes = material(appearance.shoeColor, 0.5, 0.2);
  const armMaterial = appearance.shirtStyle === "t-shirt" ? skin : shirt;

  const hips = new THREE.Group();
  hips.position.y = 0.86;
  group.add(hips);

  const torso = new THREE.Group();
  torso.position.y = 0.3;
  hips.add(torso);
  torso.add(mesh(new THREE.BoxGeometry(metrics.torsoWidth, 0.66, metrics.torsoDepth), shirt, [0, 0.05, 0]));
  if (appearance.shirtStyle === "jacket") {
    torso.add(mesh(new THREE.BoxGeometry(metrics.torsoWidth + 0.03, 0.2, metrics.torsoDepth + 0.02), shirt, [0, -0.28, 0]));
  }
  if (appearance.shirtStyle === "hoodie") {
    torso.add(mesh(new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), shirt, [0, 0.32, -0.13]));
  }
  if (appearance.shirtStyle === "armor") {
    torso.add(mesh(new THREE.SphereGeometry(0.14, 12, 10), shirt, [-metrics.torsoWidth / 2, 0.26, 0]));
    torso.add(mesh(new THREE.SphereGeometry(0.14, 12, 10), shirt, [metrics.torsoWidth / 2, 0.26, 0]));
  }

  const head = buildHead(appearance, skin, hair);
  torso.add(head);
  buildAccessory(appearance, head, torso);

  const armLength = 0.62;
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (metrics.torsoWidth / 2 + metrics.limb * 0.9), 0.28, 0);
    torso.add(pivot);
    pivot.add(mesh(new THREE.BoxGeometry(metrics.limb, armLength, metrics.limb), armMaterial, [0, -armLength / 2, 0]));
    pivot.add(mesh(new THREE.SphereGeometry(metrics.limb * 0.62, 10, 8), skin, [0, -armLength - 0.01, 0]));
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const legLength = 0.82;
  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (metrics.torsoWidth * 0.24), -0.02, 0);
    hips.add(pivot);
    pivot.add(mesh(new THREE.BoxGeometry(metrics.limb * 1.12, legLength, metrics.limb * 1.12), pants, [0, -legLength / 2, 0]));
    pivot.add(mesh(new THREE.BoxGeometry(metrics.limb * 1.2, 0.1, metrics.limb * 1.6), shoes, [0, -legLength + 0.02, 0.04]));
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const height = 1.9;
  group.scale.setScalar(appearance.scale);
  let phase = 0;
  const disposables: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  group.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      disposables.push(node.geometry);
      const mat = node.material;
      if (Array.isArray(mat)) materials.push(...mat);
      else materials.push(mat);
    }
  });

  let manualAnimation: string | null = null;

  const update = ({ moving, running, onGround, speed, dt }: CharacterAnimationState) => {
    if (manualAnimation === "wave") {
      phase += dt * 10;
      rightArm.rotation.x = -2.4;
      rightArm.rotation.z = Math.sin(phase) * 0.5;
      leftArm.rotation.x = 0;
      leftLeg.rotation.x *= 0.9;
      rightLeg.rotation.x *= 0.9;
      return;
    }
    if (manualAnimation === "jump") {
      leftLeg.rotation.x = -0.5;
      rightLeg.rotation.x = 0.3;
      leftArm.rotation.x = -1.6;
      rightArm.rotation.x = -1.6;
      return;
    }
    rightArm.rotation.z = 0;
    if (moving && onGround) {
      phase += dt * (running ? 12 : 8) * Math.min(1.5, Math.max(0.4, speed / 4));
      const swing = Math.sin(phase) * (running ? 0.85 : 0.6);
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.8;
      rightArm.rotation.x = swing * 0.8;
      torso.position.y = 0.3 + Math.abs(Math.cos(phase)) * 0.03;
      torso.rotation.z = Math.sin(phase) * 0.02;
    } else if (!onGround) {
      leftLeg.rotation.x = -0.5;
      rightLeg.rotation.x = 0.3;
      leftArm.rotation.x = -1.4;
      rightArm.rotation.x = -1.4;
      torso.rotation.z = 0;
    } else {
      phase += dt * 2;
      const breathe = Math.sin(phase) * 0.012;
      leftLeg.rotation.x *= 0.85;
      rightLeg.rotation.x *= 0.85;
      leftArm.rotation.x = breathe;
      rightArm.rotation.x = -breathe;
      torso.position.y = 0.3 + breathe;
      torso.rotation.z *= 0.9;
    }
  };

  return {
    group,
    headHeight: 1.78 * appearance.scale,
    height: height * appearance.scale,
    update,
    setManualAnimation: (name) => {
      manualAnimation = name;
    },
    dispose: () => {
      disposables.forEach((geometry) => geometry.dispose());
      materials.forEach((mat) => mat.dispose());
    }
  };
}
