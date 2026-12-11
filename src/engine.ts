import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";

export type SceneObjectType = "box" | "sphere" | "cylinder" | "cone" | "torus" | "floor";

export type SceneObject = {
  id: string;
  type: SceneObjectType;
  name: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
};

export const starterObjects: SceneObject[] = [
  { id: "floor", type: "floor", name: "Ground", position: [0, -0.55, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: "#303030" },
  { id: "cube-1", type: "box", name: "Cube", position: [0, 0.25, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: "#b58b3c" }
];

export type TransformMode = "translate" | "rotate" | "scale";

export interface SceneHandle {
  sync: (objects: SceneObject[]) => void;
  select: (id: string) => void;
  setMode: (mode: TransformMode) => void;
  setObjectTransform: (id: string, patch: Partial<Pick<SceneObject, "position" | "rotation" | "scale" | "color">>) => void;
  refresh: (objects: SceneObject[]) => void;
  dispose: () => void;
}

function createGeometry(type: SceneObjectType): THREE.BufferGeometry {
  switch (type) {
    case "sphere": return new THREE.SphereGeometry(0.5, 32, 24);
    case "cylinder": return new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
    case "cone": return new THREE.ConeGeometry(0.55, 1, 32);
    case "torus": return new THREE.TorusGeometry(0.42, 0.16, 16, 48);
    case "floor": return new THREE.BoxGeometry(12, 0.2, 12);
    default: return new THREE.BoxGeometry(1, 1, 1);
  }
}

function createMaterial(color: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.12 });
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

export function createScene(
  host: HTMLDivElement,
  initialObjects: SceneObject[],
  selectedId: string,
  transformMode: TransformMode,
  onSelect: (id: string) => void,
  onTransform: (id: string, patch: Partial<SceneObject>) => void
): SceneHandle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#171717");
  scene.fog = new THREE.Fog("#171717", 18, 48);

  const camera = new THREE.PerspectiveCamera(50, host.clientWidth / Math.max(host.clientHeight, 1), 0.1, 150);
  camera.position.set(7, 6, 9);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xd8d8d8, 0x34302a, 2));
  const light = new THREE.DirectionalLight(0xffffff, 2.2);
  light.position.set(5, 10, 7);
  light.castShadow = true;
  scene.add(light);

  const grid = new THREE.GridHelper(30, 30, 0x8d713d, 0x393939);
  grid.position.y = -0.54;
  scene.add(grid);

  const meshes = new Map<string, THREE.Mesh>();
  const materials = new Map<string, THREE.MeshStandardMaterial>();

  for (const item of initialObjects) {
    const mesh = new THREE.Mesh(createGeometry(item.type), createMaterial(item.color));
    mesh.position.set(...item.position);
    mesh.rotation.set(...item.rotation);
    mesh.scale.set(...item.scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.objectId = item.id;
    scene.add(mesh);
    meshes.set(item.id, mesh);
    materials.set(item.id, mesh.material as THREE.MeshStandardMaterial);
  }

  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.target.set(0, 0, 0);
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
    const obj = transform.object as THREE.Mesh | undefined;
    const id = obj?.userData.objectId as string | undefined;
    if (!id || !obj) return;
    onTransform(id, {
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
    const hits = raycaster.intersectObjects([...meshes.values()], false);
    if (hits.length) onSelect(hits[0].object.userData.objectId as string);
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
    }

    const selected = meshes.get(currentSelected);
    if (selected && currentSelected !== "floor") {
      if (transform.object !== selected) transform.attach(selected);
    } else if (transform.object) {
      transform.detach();
    }
  }

  function select(id: string) {
    currentSelected = id;
    const mesh = meshes.get(id);
    if (mesh && id !== "floor") transform.attach(mesh);
    else transform.detach();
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

  function refresh(next: SceneObject[]) {
    sync(next);
  }

  function dispose() {
    running = false;
    cancelAnimationFrame(frame);
    observer.disconnect();
    renderer.domElement.removeEventListener("pointerdown", onPointerDown);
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

  return { sync, select, setMode, setObjectTransform, refresh, dispose };
}
