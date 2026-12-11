import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Camera, RotateCcw, Save, Trash2, ZoomIn } from "lucide-react";
import { buildCharacterModel, type CharacterModel } from "../game/character";
import {
  ACCESSORY_OPTIONS,
  BODY_OPTIONS,
  CLOTH_COLORS,
  FACE_OPTIONS,
  HAIR_COLORS,
  HAIR_OPTIONS,
  HEAD_OPTIONS,
  SHIRT_OPTIONS,
  SHOE_COLORS,
  SKIN_COLORS
} from "../game/defaults";
import { deleteAppearancePreset, loadAppearancePresets, saveAppearancePreset } from "../game/storage";
import type { PlayerAppearance } from "../game/types";

type Category = "body" | "head" | "hair" | "clothes" | "shoes" | "accessory" | "presets";

const CATEGORIES: { id: Category; label: string }[] = [
  { id: "body", label: "Тело" },
  { id: "head", label: "Голова" },
  { id: "hair", label: "Волосы" },
  { id: "clothes", label: "Одежда" },
  { id: "shoes", label: "Обувь" },
  { id: "accessory", label: "Аксессуары" },
  { id: "presets", label: "Пресеты" }
];

function OptionGrid<T extends string>({
  options,
  value,
  onChange
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="option-grid">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={value === option.value ? "option-chip active" : "option-chip"}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ColorRow({
  colors,
  value,
  onChange
}: {
  colors: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="color-row">
      {colors.map((color) => (
        <button
          key={color}
          type="button"
          className={value.toLowerCase() === color.toLowerCase() ? "color-swatch active" : "color-swatch"}
          style={{ background: color }}
          onClick={() => onChange(color)}
          aria-label={color}
        />
      ))}
      <label className="custom-color" title="Свой цвет">
        <span>+</span>
        <input type="color" value={value} onChange={(event) => onChange(event.target.value)} />
      </label>
    </div>
  );
}

export function CharacterEditor({
  appearance,
  onChange,
  height = 360
}: {
  appearance: PlayerAppearance;
  onChange: (appearance: PlayerAppearance) => void;
  height?: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<CharacterModel | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const [category, setCategory] = useState<Category>("body");
  const [presets, setPresets] = useState<Record<string, PlayerAppearance>>({});
  const [presetName, setPresetName] = useState("");

  useEffect(() => {
    setPresets(loadAppearancePresets());
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#11151c");
    sceneRef.current = scene;
    const camera = new THREE.PerspectiveCamera(38, host.clientWidth / Math.max(host.clientHeight, 1), 0.1, 50);
    camera.position.set(2.1, 1.6, 3.1);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x2a2a2a, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(3, 6, 4);
    scene.add(sun);
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 0.08, 48),
      new THREE.MeshStandardMaterial({ color: "#1b2029", roughness: 0.9 })
    );
    floor.position.y = -0.04;
    scene.add(floor);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.9, 0.012, 8, 64),
      new THREE.MeshStandardMaterial({ color: "#8a7346" })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1, 0);
    controls.enablePan = false;
    controls.minDistance = 1.8;
    controls.maxDistance = 6;
    controls.maxPolarAngle = Math.PI / 2 + 0.15;
    controls.enableDamping = true;
    controls.update();

    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const observer = new ResizeObserver(() => {
      camera.aspect = host.clientWidth / Math.max(host.clientHeight, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
    });
    observer.observe(host);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      modelRef.current?.dispose();
      modelRef.current = null;
      scene.clear();
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (modelRef.current) {
      scene.remove(modelRef.current.group);
      modelRef.current.dispose();
    }
    const model = buildCharacterModel(appearance);
    modelRef.current = model;
    scene.add(model.group);
    model.update({ moving: false, running: false, onGround: true, speed: 0, dt: 0.016 });
    return () => {
      model.update({ moving: false, running: false, onGround: true, speed: 0, dt: 0 });
    };
  }, [appearance]);

  const patch = (values: Partial<PlayerAppearance>) => onChange({ ...appearance, ...values });

  return (
    <div className="char-editor">
      <div className="char-preview" ref={hostRef} style={{ height }}>
        <div className="char-preview-hint"><Camera size={12} /> Вращай мышью · колесо — масштаб</div>
        <div className="char-preview-zoom"><ZoomIn size={12} /> Перетаскивай для поворота</div>
      </div>
      <div className="char-controls">
        <div className="char-cats">
          {CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={category === item.id ? "char-cat active" : "char-cat"}
              onClick={() => setCategory(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="char-panel">
          {category === "body" && (
            <>
              <div className="prop-caption">ТИП ТЕЛА</div>
              <OptionGrid options={BODY_OPTIONS} value={appearance.bodyType} onChange={(value) => patch({ bodyType: value })} />
              <div className="prop-caption">ЦВЕТ КОЖИ</div>
              <ColorRow colors={SKIN_COLORS} value={appearance.skinColor} onChange={(value) => patch({ skinColor: value })} />
              <div className="prop-caption">МАСШТАБ · {appearance.scale.toFixed(2)}</div>
              <input
                type="range"
                min="0.7"
                max="1.5"
                step="0.01"
                value={appearance.scale}
                onChange={(event) => patch({ scale: Number(event.target.value) })}
              />
            </>
          )}
          {category === "head" && (
            <>
              <div className="prop-caption">ФОРМА ГОЛОВЫ</div>
              <OptionGrid options={HEAD_OPTIONS} value={appearance.headShape} onChange={(value) => patch({ headShape: value })} />
              <div className="prop-caption">ЛИЦО</div>
              <OptionGrid options={FACE_OPTIONS} value={appearance.face} onChange={(value) => patch({ face: value })} />
            </>
          )}
          {category === "hair" && (
            <>
              <div className="prop-caption">ПРИЧЁСКА</div>
              <OptionGrid options={HAIR_OPTIONS} value={appearance.hairStyle} onChange={(value) => patch({ hairStyle: value })} />
              <div className="prop-caption">ЦВЕТ ВОЛОС</div>
              <ColorRow colors={HAIR_COLORS} value={appearance.hairColor} onChange={(value) => patch({ hairColor: value })} />
            </>
          )}
          {category === "clothes" && (
            <>
              <div className="prop-caption">СТИЛЬ ОДЕЖДЫ</div>
              <OptionGrid options={SHIRT_OPTIONS} value={appearance.shirtStyle} onChange={(value) => patch({ shirtStyle: value })} />
              <div className="prop-caption">ЦВЕТ ОДЕЖДЫ</div>
              <ColorRow colors={CLOTH_COLORS} value={appearance.shirtColor} onChange={(value) => patch({ shirtColor: value })} />
              <div className="prop-caption">ЦВЕТ БРЮК</div>
              <ColorRow colors={CLOTH_COLORS} value={appearance.pantsColor} onChange={(value) => patch({ pantsColor: value })} />
            </>
          )}
          {category === "shoes" && (
            <>
              <div className="prop-caption">ЦВЕТ ОБУВИ</div>
              <ColorRow colors={SHOE_COLORS} value={appearance.shoeColor} onChange={(value) => patch({ shoeColor: value })} />
            </>
          )}
          {category === "accessory" && (
            <>
              <div className="prop-caption">АКСЕССУАР</div>
              <OptionGrid options={ACCESSORY_OPTIONS} value={appearance.accessory} onChange={(value) => patch({ accessory: value })} />
              <div className="prop-caption">ЦВЕТ АКСЕССУАРА</div>
              <ColorRow colors={CLOTH_COLORS} value={appearance.accessoryColor} onChange={(value) => patch({ accessoryColor: value })} />
            </>
          )}
          {category === "presets" && (
            <>
              <div className="prop-caption">СОХРАНИТЬ ВНЕШНОСТЬ</div>
              <div className="preset-save">
                <input
                  value={presetName}
                  placeholder="Название пресета"
                  onChange={(event) => setPresetName(event.target.value)}
                />
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={!presetName.trim()}
                  onClick={() => {
                    saveAppearancePreset(presetName.trim(), appearance);
                    setPresets(loadAppearancePresets());
                    setPresetName("");
                  }}
                >
                  <Save size={13} /> Сохранить
                </button>
              </div>
              <div className="prop-caption">ЗАГРУЗИТЬ ПРЕСЕТ</div>
              {Object.keys(presets).length === 0 && <p className="empty-note">Пока нет сохранённых пресетов.</p>}
              <div className="preset-list">
                {Object.entries(presets).map(([name, preset]) => (
                  <div className="preset-row" key={name}>
                    <button type="button" className="preset-apply" onClick={() => onChange({ ...preset })}>
                      <RotateCcw size={12} /> {name}
                    </button>
                    <button
                      type="button"
                      className="mini-icon"
                      title="Удалить пресет"
                      onClick={() => {
                        deleteAppearancePreset(name);
                        setPresets(loadAppearancePresets());
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
