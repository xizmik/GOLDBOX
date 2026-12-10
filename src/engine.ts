import * as THREE from "three";

export type SceneObject = {
  id: string;
  type: "box" | "sphere" | "floor";
  name: string;
  position: [number, number, number];
  color: string;
};

export const starterObjects: SceneObject[] = [
  { id: "floor", type: "floor", name: "Ground", position: [0, -0.55, 0], color: "#252b38" },
  { id: "cube-1", type: "box", name: "Cube", position: [0, 0.25, 0], color: "#8b7cff" }
];

export function createScene(host: HTMLDivElement, objects: SceneObject[]) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0d111b");
  scene.fog = new THREE.Fog("#0d111b", 12, 32);

  const camera = new THREE.PerspectiveCamera(50, host.clientWidth / Math.max(host.clientHeight, 1), 0.1, 100);
  camera.position.set(5, 4, 7);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xbac8ff, 0x22202e, 2.1));
  const light = new THREE.DirectionalLight(0xffffff, 2.5);
  light.position.set(4, 8, 5);
  light.castShadow = true;
  scene.add(light);

  const grid = new THREE.GridHelper(24, 24, 0x414b62, 0x242b3a);
  grid.position.y = -0.54;
  scene.add(grid);

  const meshes = new Map<string, THREE.Mesh>();
  for (const item of objects) {
    const geometry = item.type === "sphere"
      ? new THREE.SphereGeometry(0.55, 32, 24)
      : item.type === "floor"
        ? new THREE.BoxGeometry(12, 0.2, 12)
        : new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({
      color: item.color,
      roughness: 0.58,
      metalness: 0.08
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...item.position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.objectId = item.id;
    scene.add(mesh);
    meshes.set(item.id, mesh);
  }

  let frame = 0;
  let running = true;
  const animate = () => {
    if (!running) return;
    frame = requestAnimationFrame(animate);
    renderer.render(scene, camera);
  };
  animate();

  const resize = () => {
    const width = host.clientWidth;
    const height = Math.max(host.clientHeight, 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  return {
    scene,
    camera,
    renderer,
    meshes,
    dispose() {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.dispose();
      renderer.domElement.remove();
      scene.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          const mat = node.material;
          if (Array.isArray(mat)) mat.forEach(m => m.dispose());
          else mat.dispose();
        }
      });
    }
  };
}