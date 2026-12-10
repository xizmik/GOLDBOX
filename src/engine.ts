import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";

export type SceneObject = {
  id: string;
  type: "box" | "sphere" | "cylinder" | "cone" | "torus" | "floor";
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

export function createScene(host: HTMLDivElement, objects: SceneObject[], selectedId: string, transformMode: "translate" | "rotate" | "scale", onSelect: (id: string) => void, onTransform: (id: string, patch: Partial<SceneObject>) => void) {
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
  light.position.set(5, 10, 7); light.castShadow = true; scene.add(light);
  const grid = new THREE.GridHelper(30, 30, 0x8d713d, 0x393939);
  grid.position.y = -0.54; scene.add(grid);
  const meshes = new Map<string, THREE.Mesh>();
  for (const item of objects) {
    let geometry: THREE.BufferGeometry;
    switch (item.type) {
      case "sphere": geometry = new THREE.SphereGeometry(0.5, 32, 24); break;
      case "cylinder": geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 32); break;
      case "cone": geometry = new THREE.ConeGeometry(0.55, 1, 32); break;
      case "torus": geometry = new THREE.TorusGeometry(0.42, 0.16, 16, 48); break;
      case "floor": geometry = new THREE.BoxGeometry(12, 0.2, 12); break;
      default: geometry = new THREE.BoxGeometry(1, 1, 1);
    }
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: item.color, roughness: 0.72, metalness: 0.12 }));
    mesh.position.set(...item.position); mesh.rotation.set(...item.rotation); mesh.scale.set(...item.scale);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.objectId = item.id;
    scene.add(mesh); meshes.set(item.id, mesh);
  }
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.target.set(0, 0, 0); orbit.enableDamping = true; orbit.dampingFactor = 0.07; orbit.update();
  const transform = new TransformControls(camera, renderer.domElement);
  transform.setMode(transformMode); transform.setSize(0.85); scene.add(transform.getHelper());
  const selectedMesh = meshes.get(selectedId);
  if (selectedMesh && selectedId !== "floor") transform.attach(selectedMesh);
  transform.addEventListener("dragging-changed", event => { orbit.enabled = !event.value; });
  transform.addEventListener("mouseUp", () => {
    const obj = transform.object; const id = obj?.userData.objectId as string | undefined;
    if (!id || !obj) return;
    onTransform(id, { position: [obj.position.x,obj.position.y,obj.position.z], rotation: [obj.rotation.x,obj.rotation.y,obj.rotation.z], scale: [obj.scale.x,obj.scale.y,obj.scale.z] });
  });
  const raycaster = new THREE.Raycaster(); const pointer = new THREE.Vector2();
  const onPointerDown = (event: PointerEvent) => {
    if (transform.dragging) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX-rect.left)/rect.width)*2-1; pointer.y = -((event.clientY-rect.top)/rect.height)*2+1;
    raycaster.setFromCamera(pointer,camera);
    const hits = raycaster.intersectObjects([...meshes.values()],false);
    if (hits.length) onSelect(hits[0].object.userData.objectId as string);
  };
  renderer.domElement.addEventListener("pointerdown",onPointerDown);
  let frame=0, running=true;
  const animate=()=>{ if(!running)return; frame=requestAnimationFrame(animate); orbit.update(); renderer.render(scene,camera); }; animate();
  const observer=new ResizeObserver(()=>{ const w=host.clientWidth,h=Math.max(host.clientHeight,1); camera.aspect=w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h); });
  observer.observe(host);
  return { scene,camera,renderer,meshes,dispose(){ running=false; cancelAnimationFrame(frame); observer.disconnect(); renderer.domElement.removeEventListener("pointerdown",onPointerDown); transform.dispose(); orbit.dispose(); renderer.dispose(); renderer.domElement.remove(); scene.traverse(node=>{ if(node instanceof THREE.Mesh){node.geometry.dispose(); const m=node.material; if(Array.isArray(m))m.forEach(x=>x.dispose()); else m.dispose();} }); } };
}