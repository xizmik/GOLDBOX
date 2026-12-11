import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { NpcConfig, SceneObject, SceneObjectType, SceneSettings, TriggerZone, Vec3 } from "./game/types";
import { buildCharacterModel, type CharacterModel } from "./game/character";

export type { SceneObject, SceneObjectType };

export const starterObjects: SceneObject[] = [
  { id: "floor", type: "floor", name: "Ground", position: [0, -0.55, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: "#303030", physics: "static" },
  { id: "cube-1", type: "box", name: "Cube", position: [0, 0.25, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: "#b58b3c", physics: "static" }
];

export type TransformMode = "translate" | "rotate" | "scale";

export interface EditorExtras {
  settings: SceneSettings;
  npcs: NpcConfig[];
  triggers: TriggerZone[];
  spawnPoint: Vec3;
  selectedNpcId: string | null;
  selectedTriggerId: string | null;
}

export interface EditorCallbacks {
  onSelect: (id: string) => void;
  onTransform: (id: string, patch: Partial<SceneObject>) => void;
  onSelectNpc?: (id: string) => void;
  onTransformNpc?: (id: string, position: Vec3) => void;
  onSelectTrigger?: (id: string) => void;
}

export interface SceneHandle {
  sync: (objects: SceneObject[]) => void;
  syncExtras: (extras: EditorExtras) => void;
  select: (id: string) => void;
  setMode: (mode: TransformMode) => void;
  setObjectTransform: (id: string, patch: Partial<Pick<SceneObject, "position" | "rotation" | "scale" | "color">>) => void;
  refresh: (objects: SceneObject[]) => void;
  dispose: () => void;
}

export function createGeometry(type: SceneObjectType): THREE.BufferGeometry {
  switch (type) {
    case "sphere": return new THREE.SphereGeometry(0.5, 32, 24);
    case "cylinder": return new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
    case "cone": return new THREE.ConeGeometry(0.55, 1, 32);
    case "torus": return new THREE.TorusGeometry(0.42, 0.16, 16, 48);
    case "floor": return new THREE.BoxGeometry(12, 0.2, 12);
    default: return new THREE.BoxGeometry(1, 1, 1);
  }
}

export function createMaterial(color: string, opacity = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.72,
    metalness: 0.12,
    transparent: opacity < 1,
    opacity
  });
}

function sameTypeGeometry(mesh: THREE.Mesh, type: SceneObjectType): boolean {
  const expected: Record<SceneObjectType, string> = {
    box: "BoxGeometry",
    sphere: "SphereGeometry",
    cylinder: "CylinderGeometry",
    cone: "ConeGeometry",
    torus: "TorusGeometry",
    floor: "BoxGeometry"
  };
  return mesh.geometry.type === expected[type];
}

interface NpcMarker {
  group: THREE.Group;
  model: CharacterModel;
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  data: NpcConfig;
}

interface TriggerMarker {
  mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  data: TriggerZone;
}

export function createScene(
  host: HTMLDivElement,
  initialObjects: SceneObject[],
  selectedId: string,
  transformMode: TransformMode,
  callbacks: EditorCallbacks,
  initialExtras: EditorExtras
): SceneHandle {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(50, host.clientWidth / Math.max(host.clientHeight, 1), 0.1, 200);
  camera.position.set(7, 6, 9);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const hemi = new THREE.HemisphereLight(0xd8d8d8, 0x34302a, 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.position.set(5, 10, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -20;
  sun.shadow.camera.right = 20;
  sun.shadow.camera.top = 20;
  sun.shadow.camera.bottom = -20;
  scene.add(sun);

  const grid = new THREE.GridHelper(30, 30, 0x8d713d, 0x393939);
  grid.position.y = -0.54;
  scene.add(grid);

  const meshes = new Map<string, THREE.Mesh>();
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const npcMarkers = new Map<string, NpcMarker>();
  const triggerMarkers = new Map<string, TriggerMarker>();

  const spawnGroup = new THREE.Group();
  const spawnRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.045, 8, 32),
    new THREE.MeshStandardMaterial({ color: "#d5b56b", emissive: "#4a3a12", emissiveIntensity: 0.6 })
  );
  spawnRing.rotation.x = Math.PI / 2;
  spawnGroup.add(spawnRing);
  const spawnArrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.36, 12),
    new THREE.MeshStandardMaterial({ color: "#d5b56b" })
  );
  spawnArrow.position.y = 0.28;
  spawnGroup.add(spawnArrow);
  scene.add(spawnGroup);

  for (const item of initialObjects) {
    const mesh = new THREE.Mesh(createGeometry(item.type), createMaterial(item.color));
    mesh.position.set(...item.position);
    mesh.rotation.set(...item.rotation);
    mesh.scale.set(...item.scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = item.visible !== false;
    mesh.userData.objectId = item.id;
    mesh.userData.kind = "object";
    scene.add(mesh);
    meshes.set(item.id, mesh);
    materials.set(item.id, mesh.material as THREE.MeshStandardMaterial);
  }

  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.target.set(0, 0.5, 0);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.07;
  orbit.update();

  const transform = new TransformControls(camera, renderer.domElement);
  transform.setMode(transformMode);
  transform.setSize(0.85);
  scene.add(transform.getHelper());

  const initialSelected = meshes.get(selectedId);
  if (initialSelected && selectedId !== "floor") transform.attach(initialSelected);

  transform.addEventListener("dragging-changed", (event) => {
    orbit.enabled = !(event as unknown as { value: boolean }).value;
  });
  transform.addEventListener("mouseUp", () => {
    const obj = transform.object as THREE.Object3D | undefined;
    if (!obj) return;
    if (obj.userData.kind === "npc") {
      const npcId = obj.userData.npcId as string;
      callbacks.onTransformNpc?.(npcId, [obj.position.x, obj.position.y, obj.position.z]);
      return;
    }
    const id = obj.userData.objectId as string | undefined;
    if (!id) return;
    callbacks.onTransform(id, {
      position: [obj.position.x, obj.position.y, obj.position.z],
      rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
      scale: [obj.scale.x, obj.scale.y, obj.scale.z]
    });
  });

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const onPointerDown = (event: PointerEvent) => {
    if (transform.dragging) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const targets: THREE.Object3D[] = [
      ...meshes.values(),
      ...Array.from(npcMarkers.values()).map((n) => n.group),
      ...Array.from(triggerMarkers.values()).map((t) => t.mesh)
    ];
    const hits = raycaster.intersectObjects(targets, true);
    if (!hits.length) return;
    let node: THREE.Object3D | null = hits[0].object;
    while (node && !node.userData.kind) node = node.parent;
    if (!node) return;
    if (node.userData.kind === "npc") callbacks.onSelectNpc?.(node.userData.npcId as string);
    else if (node.userData.kind === "trigger") callbacks.onSelectTrigger?.(node.userData.triggerId as string);
    else if (node.userData.objectId) callbacks.onSelect(node.userData.objectId as string);
  };
  renderer.domElement.addEventListener("pointerdown", onPointerDown);

  let frame = 0;
  let running = true;
  const animate = () => {
    if (!running) return;
    frame = requestAnimationFrame(animate);
    orbit.update();
    renderer.render(scene, camera);
  };
  animate();

  const observer = new ResizeObserver(() => {
    const w = host.clientWidth;
    const h = Math.max(host.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  observer.observe(host);

  let currentSelected = selectedId;
  let currentExtras = initialExtras;

  const applySettings = (settings: SceneSettings) => {
    scene.background = new THREE.Color(settings.background);
    scene.fog = new THREE.Fog(settings.background, 18, 48);
    renderer.shadowMap.enabled = settings.shadows;
    grid.visible = settings.showGrid;
    hemi.intensity = settings.ambientIntensity;
    sun.intensity = settings.sunIntensity;
  };

  function buildNpcMarker(npc: NpcConfig): NpcMarker {
    const model = buildCharacterModel(npc.appearance);
    model.group.userData.kind = "npc";
    model.group.userData.npcId = npc.id;
    const ring = new THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>(
      new THREE.RingGeometry(0.45, 0.55, 32),
      new THREE.MeshBasicMaterial({ color: "#d5b56b", transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    model.group.add(ring);
    scene.add(model.group);
    return { group: model.group, model, ring, data: npc };
  }

  function disposeNpcMarker(marker: NpcMarker) {
    if (transform.object === marker.group) transform.detach();
    scene.remove(marker.group);
    marker.model.dispose();
    marker.ring.geometry.dispose();
    marker.ring.material.dispose();
  }

  function buildTriggerMarker(trigger: TriggerZone): TriggerMarker {
    const mesh = new THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: trigger.color, transparent: true, opacity: 0.12, depthWrite: false })
    );
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: trigger.color, transparent: true, opacity: 0.85 })
    );
    mesh.add(edges);
    mesh.userData.kind = "trigger";
    mesh.userData.triggerId = trigger.id;
    scene.add(mesh);
    return { mesh, data: trigger };
  }

  function syncExtras(extras: EditorExtras) {
    currentExtras = extras;
    applySettings(extras.settings);
    spawnGroup.position.set(extras.spawnPoint[0], extras.spawnPoint[1] + 0.02, extras.spawnPoint[2]);

    const npcIds = new Set(extras.npcs.map((npc) => npc.id));
    for (const [id, marker] of npcMarkers) {
      if (!npcIds.has(id)) {
        disposeNpcMarker(marker);
        npcMarkers.delete(id);
      }
    }
    for (const npc of extras.npcs) {
      let marker = npcMarkers.get(npc.id);
      if (!marker) {
        marker = buildNpcMarker(npc);
        npcMarkers.set(npc.id, marker);
      } else if (JSON.stringify(marker.data.appearance) !== JSON.stringify(npc.appearance)) {
        disposeNpcMarker(marker);
        marker = buildNpcMarker(npc);
        npcMarkers.set(npc.id, marker);
      }
      marker.data = npc;
      marker.group.position.set(npc.position[0], npc.position[1], npc.position[2]);
      marker.group.rotation.y = npc.rotationY;
      marker.group.scale.setScalar(npc.scale);
      const selected = extras.selectedNpcId === npc.id;
      marker.ring.material.color.set(selected ? "#f0d79a" : "#8a7346");
      marker.ring.material.opacity = selected ? 0.95 : 0.4;
      marker.model.update({ moving: false, running: false, onGround: true, speed: 0, dt: 0.016 });
    }

    const triggerIds = new Set(extras.triggers.map((trigger) => trigger.id));
    for (const [id, marker] of triggerMarkers) {
      if (!triggerIds.has(id)) {
        scene.remove(marker.mesh);
        marker.mesh.geometry.dispose();
        marker.mesh.material.dispose();
        triggerMarkers.delete(id);
      }
    }
    for (const trigger of extras.triggers) {
      let marker = triggerMarkers.get(trigger.id);
      if (!marker) {
        marker = buildTriggerMarker(trigger);
        triggerMarkers.set(trigger.id, marker);
      }
      marker.data = trigger;
      marker.mesh.position.set(...trigger.position);
      marker.mesh.scale.set(...trigger.size);
      marker.mesh.material.color.set(trigger.color);
      marker.mesh.material.opacity = extras.selectedTriggerId === trigger.id ? 0.26 : 0.1;
    }

    if (extras.selectedNpcId) {
      const marker = npcMarkers.get(extras.selectedNpcId);
      if (marker && transform.object !== marker.group) transform.attach(marker.group);
    } else if (transform.object && (transform.object as THREE.Object3D).userData.kind === "npc") {
      transform.detach();
    }
  }

  function sync(next: SceneObject[]) {
    const nextIds = new Set(next.map((o) => o.id));

    for (const [id, mesh] of meshes) {
      if (!nextIds.has(id)) {
        if (transform.object === mesh) transform.detach();
        scene.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        meshes.delete(id);
        materials.delete(id);
      }
    }

    for (const item of next) {
      let mesh = meshes.get(item.id);
      if (!mesh) {
        mesh = new THREE.Mesh(createGeometry(item.type), createMaterial(item.color));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.objectId = item.id;
        mesh.userData.kind = "object";
        scene.add(mesh);
        meshes.set(item.id, mesh);
        materials.set(item.id, mesh.material as THREE.MeshStandardMaterial);
      } else if (!sameTypeGeometry(mesh, item.type)) {
        mesh.geometry.dispose();
        mesh.geometry = createGeometry(item.type);
      }

      const material = materials.get(item.id)!;
      if (material.color.getHexString() !== item.color.replace("#", "").toLowerCase()) {
        material.color.set(item.color);
      }

      mesh.position.set(...item.position);
      mesh.rotation.set(...item.rotation);
      mesh.scale.set(...item.scale);
      mesh.visible = item.visible !== false;
    }

    const selected = meshes.get(currentSelected);
    if (selected && currentSelected !== "floor" && !currentExtras.selectedNpcId) {
      if (transform.object !== selected) transform.attach(selected);
    } else if (!currentExtras.selectedNpcId && transform.object && (transform.object as THREE.Object3D).userData.kind === "object") {
      transform.detach();
    }
  }

  function select(id: string) {
    currentSelected = id;
    const mesh = meshes.get(id);
    if (mesh && id !== "floor" && !currentExtras.selectedNpcId) transform.attach(mesh);
    else if (!currentExtras.selectedNpcId) transform.detach();
  }

  function setMode(mode: TransformMode) {
    transform.setMode(mode);
  }

  function setObjectTransform(id: string, patch: Partial<Pick<SceneObject, "position" | "rotation" | "scale" | "color">>) {
    const mesh = meshes.get(id);
    if (!mesh) return;
    if (patch.position) mesh.position.set(...patch.position);
    if (patch.rotation) mesh.rotation.set(...patch.rotation);
    if (patch.scale) mesh.scale.set(...patch.scale);
    if (patch.color) (mesh.material as THREE.MeshStandardMaterial).color.set(patch.color);
  }

  function dispose() {
    running = false;
    cancelAnimationFrame(frame);
    observer.disconnect();
    renderer.domElement.removeEventListener("pointerdown", onPointerDown);
    for (const marker of npcMarkers.values()) disposeNpcMarker(marker);
    npcMarkers.clear();
    transform.dispose();
    orbit.dispose();
    renderer.dispose();
    renderer.domElement.remove();
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        const m = node.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
  }

  syncExtras(initialExtras);
  sync(initialObjects);
  select(selectedId);

  return { sync, syncExtras, select, setMode, setObjectTransform, refresh: sync, dispose };
}
