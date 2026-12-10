import { useEffect, useMemo, useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import * as Blockly from "blockly";
import "blockly/blocks";
import { createScene, starterObjects, type SceneObject } from "./engine";
import { starterJavaScript, starterLua, starterTypeScript } from "./scripting";
import { login, publishProject, register, resendSignupCode, saveProject, supabase, verifySignupCode } from "./backend";
import {
  Box, Code2, Blocks, Play, Square, Save, Upload, Package, Compass, BookOpen,
  Plus, Search, User, ChevronDown, Layers3, Settings2, MousePointer2, Cuboid,
  LogOut, X, Check, Globe2, Move, RotateCw, Maximize2, Circle, Gem, TreePine, Table2
} from "lucide-react";

type Tab = "studio" | "discover" | "learn" | "assets";
type Language = "javascript" | "typescript" | "lua" | "blocks";
type Project = { id: string; title: string; objects: SceneObject[] };

Blockly.Blocks["goldbox_on_start"] = { init() { this.appendDummyInput().appendField("Когда игра запущена"); this.setNextStatement(true); this.setColour("#b58b3c"); } };
const blockKeys: [string, string][] = [["←","ArrowLeft"],["→","ArrowRight"],["↑","ArrowUp"],["↓","ArrowDown"],["Пробел"," "],["W","w"],["A","a"],["S","s"],["D","d"]];
const blockAxes: [string, string][] = [["X","0"],["Y","1"],["Z","2"]];
Blockly.Blocks["goldbox_on_key"] = { init() { this.appendDummyInput().appendField("Когда нажата клавиша").appendField(new Blockly.FieldDropdown(blockKeys), "KEY"); this.setNextStatement(true); this.setColour("#b58b3c"); } };
const blockTargets: [string, string][] = [["Выбранный объект", "selected"], ["Все объекты", "all"]];
const blockColors: [string, string][] = [["Золото", "#b58b3c"], ["Серый", "#858b96"], ["Белый", "#e5e7eb"], ["Красный", "#df6262"], ["Синий", "#5d91d6"], ["Зелёный", "#59b889"], ["Фиолетовый", "#9b76d1"], ["Чёрный", "#252932"]];
Blockly.Blocks["goldbox_move"] = { init() { this.appendDummyInput().appendField("Сдвинуть").appendField(new Blockly.FieldDropdown(blockTargets), "TARGET"); this.appendDummyInput().appendField("X").appendField(new Blockly.FieldNumber(0, -1000, 1000, 0.1), "DX").appendField("Y").appendField(new Blockly.FieldNumber(0, -1000, 1000, 0.1), "DY").appendField("Z").appendField(new Blockly.FieldNumber(0, -1000, 1000, 0.1), "DZ"); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#73839a"); } };
Blockly.Blocks["goldbox_rotate"] = { init() { this.appendDummyInput().appendField("Повернуть").appendField(new Blockly.FieldDropdown(blockTargets), "TARGET").appendField("по").appendField(new Blockly.FieldDropdown(blockAxes), "AXIS").appendField("на").appendField(new Blockly.FieldNumber(15, -360, 360, 1), "DEG").appendField("°"); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#73839a"); } };
Blockly.Blocks["goldbox_set_color"] = { init() { this.appendDummyInput().appendField("Покрасить").appendField(new Blockly.FieldDropdown(blockTargets), "TARGET").appendField("в").appendField(new Blockly.FieldDropdown(blockColors), "COLOR"); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#b58b3c"); } };
Blockly.Blocks["goldbox_scale"] = { init() { this.appendDummyInput().appendField("Изменить размер").appendField(new Blockly.FieldDropdown(blockTargets), "TARGET").appendField("в").appendField(new Blockly.FieldNumber(1.2, 0.1, 10, 0.1), "FACTOR").appendField("раза"); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour("#73839a"); } };

const goldboxBlocklyTheme = Blockly.Theme.defineTheme("goldbox-dark", {
  name: "goldbox-dark",
  base: Blockly.Themes.Classic,
  categoryStyles: {
    goldbox_event_category: { colour: "#777777" },
    goldbox_action_category: { colour: "#929292" },
    logic_category: { colour: "#858585" },
    math_category: { colour: "#a0a0a0" },
    text_category: { colour: "#8b8b8b" },
    loop_category: { colour: "#777777" },
    variable_category: { colour: "#929292" },
    procedure_category: { colour: "#777777" }
  },
  blockStyles: {
    logic_blocks: { colourPrimary: "#858585", colourSecondary: "#777777", colourTertiary: "#666666" },
    math_blocks: { colourPrimary: "#929292", colourSecondary: "#818181", colourTertiary: "#707070" },
    text_blocks: { colourPrimary: "#858585", colourSecondary: "#777777", colourTertiary: "#666666" },
    loop_blocks: { colourPrimary: "#777777", colourSecondary: "#696969", colourTertiary: "#5b5b5b" },
    variable_blocks: { colourPrimary: "#929292", colourSecondary: "#818181", colourTertiary: "#707070" },
    procedure_blocks: { colourPrimary: "#777777", colourSecondary: "#696969", colourTertiary: "#5b5b5b" }
  },
  componentStyles: {
    workspaceBackgroundColour: "#15191f",
    toolboxBackgroundColour: "#191e26",
    toolboxForegroundColour: "#d8dce3",
    flyoutBackgroundColour: "#202630",
    flyoutForegroundColour: "#e2e5eb",
    flyoutOpacity: 1,
    scrollbarColour: "#59616e",
    scrollbarOpacity: 0.55,
    insertionMarkerColour: "#c5c9d0",
    insertionMarkerOpacity: 0.25,
    cursorColour: "#e0e3e8"
  }
});

const uid = () => crypto.randomUUID();
const snippets: Record<Exclude<Language, "blocks">, string> = {
  javascript: starterJavaScript,
  typescript: starterTypeScript,
  lua: starterLua
};

function AuthModal({ onClose, onAuth }: { onClose: () => void; onAuth: (user: any) => void }) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsVerification, setNeedsVerification] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "register") {
        const result = await register(email, password);
        if (result.session) {
          onAuth(result.user); onClose();
        } else {
          setEmail(result.email);
          setNeedsVerification(true);
          setNotice("Код подтверждения отправлен на почту. Проверь входящие и папку «Спам».");
        }
      } else {
        const result = await login(email, password);
        onAuth(result.user); onClose();
      }
    } catch (err: any) { setError(err.message || "Не удалось выполнить запрос"); }
    finally { setBusy(false); }
  }

  async function confirmCode(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const result = await verifySignupCode(email, code);
      onAuth(result.user); onClose();
    } catch (err: any) { setError(err.message || "Не удалось подтвердить почту"); }
    finally { setBusy(false); }
  }

  async function resendCode() {
    setBusy(true); setError(""); setNotice("");
    try {
      await resendSignupCode(email);
      setNotice("Новый код отправлен. Проверь почту.");
    } catch (err: any) { setError(err.message || "Не удалось отправить код"); }
    finally { setBusy(false); }
  }

  function chooseDomain(domain: string) {
    const localPart = email.trim().split("@")[0];
    setEmail(localPart ? `${localPart}@${domain}` : `@${domain}`);
  }

  return <div className="modal-backdrop" onMouseDown={onClose}>
    <form className="auth-modal" onSubmit={needsVerification ? confirmCode : submit} onMouseDown={e => e.stopPropagation()}>
      <button type="button" className="icon-btn close-modal" onClick={onClose}><X size={18}/></button>
      <div className="brand-mark large"><Box size={22}/></div>
      <h2>{needsVerification ? "Подтверди почту" : mode === "register" ? "Создать аккаунт" : "С возвращением"}</h2>
      <p>{needsVerification ? `Мы отправили код на ${email}` : "Твой мир начинается здесь."}</p>
      {needsVerification ? <>
        <label>Код из письма<input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="Введи код подтверждения" inputMode="numeric" autoComplete="one-time-code" required/></label>
        <button className="primary-btn full" disabled={busy || code.length < 6}>{busy ? "Проверяем..." : "Подтвердить почту"}</button>
        <button type="button" className="text-btn" disabled={busy} onClick={resendCode}>Отправить код ещё раз</button>
      </> : <>
        <label>Электронная почта<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" autoComplete="email" required/></label>
        {mode === "register" && <div className="email-domains"><span>Быстрый выбор домена</span><div>{["gmail.com","outlook.com","hotmail.com","icloud.com","yahoo.com"].map(domain => <button type="button" key={domain} disabled={!email.trim()} onClick={() => chooseDomain(domain)}>@{domain}</button>)}</div></div>}
        <label>Пароль<input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Минимум 8 символов" autoComplete={mode === "register" ? "new-password" : "current-password"} required/></label>
        <button className="primary-btn full" disabled={busy}>{busy ? "Подожди..." : mode === "register" ? "Зарегистрироваться" : "Войти"}</button>
        <button type="button" className="text-btn" onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); setNotice(""); }}>
          {mode === "register" ? "Уже есть аккаунт? Войти" : "Нет аккаунта? Создать"}
        </button>
      </>}
      {error && <div className="error">{error}</div>}
      {notice && <div className="auth-notice">{notice}</div>}
      {!supabase && <small className="warning">Supabase пока не подключён. Добавь ключи в .env.</small>}
    </form>
  </div>;
}

function applyBlockActions(objects: SceneObject[], eventBlock: Blockly.Block, selectedId: string): SceneObject[] {
  let scene = objects.map(object => ({ ...object, position: [...object.position] as [number,number,number], rotation: [...object.rotation] as [number,number,number], scale: [...object.scale] as [number,number,number] }));
  const targetsFor = (target: string) => target === "all" ? scene.filter(object => object.type !== "floor").map(object => object.id) : [selectedId];
  let action = eventBlock.getNextBlock();
  let steps = 0;
  while (action && steps++ < 500) {
    const ids = targetsFor(action.getFieldValue("TARGET") || "selected");
    if (action.type === "goldbox_move") {
      const delta = ["DX","DY","DZ"].map(field => Number(action!.getFieldValue(field) || 0));
      scene = scene.map(object => ids.includes(object.id) ? { ...object, position: object.position.map((value, i) => value + delta[i]) as [number,number,number] } : object);
    } else if (action.type === "goldbox_rotate") {
      const axis = Number(action.getFieldValue("AXIS") || 1);
      const radians = Number(action.getFieldValue("DEG") || 0) * Math.PI / 180;
      scene = scene.map(object => {
        if (!ids.includes(object.id)) return object;
        const rotation = [...object.rotation] as [number,number,number]; rotation[axis] += radians;
        return { ...object, rotation };
      });
    } else if (action.type === "goldbox_scale") {
      const factor = Number(action.getFieldValue("FACTOR") || 1);
      scene = scene.map(object => ids.includes(object.id) ? { ...object, scale: object.scale.map(value => Math.max(0.1, value * factor)) as [number,number,number] } : object);
    } else if (action.type === "goldbox_set_color") {
      const color = action.getFieldValue("COLOR") || "#b58b3c";
      scene = scene.map(object => ids.includes(object.id) ? { ...object, color } : object);
    }
    action = action.getNextBlock();
  }
  return scene;
}

export default function App() {
  const [tab, setTab] = useState<Tab>("studio");
  const [language, setLanguage] = useState<Language>("blocks");
  const [code, setCode] = useState(starterJavaScript);
  const [objects, setObjects] = useState<SceneObject[]>(starterObjects);
  const [selected, setSelected] = useState("cube-1");
  const [project, setProject] = useState<Project>({ id: uid(), title: "Моя первая игра", objects: starterObjects });
  const [user, setUser] = useState<any>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [running, setRunning] = useState(false);
  const [toast, setToast] = useState("");
  const [assetSearch, setAssetSearch] = useState("");
  const [showCode, setShowCode] = useState(true);
  const [transformMode, setTransformMode] = useState<"translate" | "rotate" | "scale">("translate");
  const blocksHostRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const [published, setPublished] = useState(false);
  const [selectedLesson, setSelectedLesson] = useState<string | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ReturnType<typeof createScene> | null>(null);

  useEffect(() => {
    if (!viewportRef.current) return;
    sceneRef.current?.dispose();
    sceneRef.current = createScene(viewportRef.current, objects, selected, transformMode, setSelected, (id, patch) => setObjects(prev => prev.map(o => o.id === id ? { ...o, ...patch } : o)));
    return () => sceneRef.current?.dispose();
  }, [objects, tab, selected, transformMode]);

  useEffect(() => {
    if (language !== "blocks" || !showCode || tab !== "studio" || !blocksHostRef.current) return;
    const workspace = Blockly.inject(blocksHostRef.current, {
      theme: goldboxBlocklyTheme,
      toolbox: { kind: "categoryToolbox", contents: [
        { kind: "category", name: "События", categorystyle: "goldbox_event_category", contents: [{ kind: "block", type: "goldbox_on_start" }, { kind: "block", type: "goldbox_on_key" }] },
        { kind: "category", name: "Действия", categorystyle: "goldbox_action_category", contents: [{ kind: "block", type: "goldbox_move" }, { kind: "block", type: "goldbox_rotate" }, { kind: "block", type: "goldbox_scale" }, { kind: "block", type: "goldbox_set_color" }] },
        { kind: "category", name: "Логика", categorystyle: "logic_category", contents: [{ kind: "block", type: "controls_if" }, { kind: "block", type: "logic_compare" }, { kind: "block", type: "logic_boolean" }] },
        { kind: "category", name: "Числа и текст", categorystyle: "math_category", contents: [{ kind: "block", type: "math_number" }, { kind: "block", type: "text" }] }
      ] },
      grid: { spacing: 24, length: 3, colour: "#3b424d", snap: true },
      zoom: { controls: true, wheel: true, startScale: 1, maxScale: 1.5, minScale: 0.6 },
      trashcan: true,
      move: { scrollbars: true, drag: true, wheel: true }
    });
    workspaceRef.current = workspace;
    Blockly.svgResize(workspace);
    return () => { workspaceRef.current = null; workspace.dispose(); };
  }, [language, showCode, tab]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setProject(p => ({ ...p, objects }));
  }, [objects]);

  useEffect(() => {
    if (language !== "blocks") setCode(snippets[language]);
  }, [language]);

  const selectedObject = useMemo(() => objects.find(o => o.id === selected), [objects, selected]);
  function notify(message: string) { setToast(message); window.setTimeout(() => setToast(""), 2600); }
  function addObject(type: "box" | "sphere" | "cylinder" | "cone" | "torus") {
    const id = uid();
    const item: SceneObject = {
      id, type, name: `${type[0].toUpperCase() + type.slice(1)} ${objects.length}`,
      position: [Math.random() * 2 - 1, 0.5, Math.random() * 2 - 1], rotation: [0, 0, 0], scale: [1, 1, 1],
      color: type === "box" ? "#b58b3c" : "#858585"
    };
    setObjects(prev => [...prev, item]); setSelected(id);
  }
  function updateSelected(patch: Partial<SceneObject>) {
    setObjects(prev => prev.map(o => o.id === selected ? { ...o, ...patch } : o));
  }
  function addAsset(name: string) {
    const presets: Record<string, { type: SceneObject["type"]; scale: [number, number, number]; color: string }> = {
      "Куб": { type: "box", scale: [1, 1, 1], color: "#b58b3c" },
      "Сфера": { type: "sphere", scale: [1, 1, 1], color: "#8b929b" },
      "Платформа": { type: "box", scale: [3, 0.25, 3], color: "#626a75" },
      "Кристалл": { type: "cone", scale: [0.8, 1.5, 0.8], color: "#9b9b9b" },
      "Стол": { type: "box", scale: [1.8, 0.25, 1.2], color: "#8a765b" },
      "Дерево": { type: "cone", scale: [1.1, 2.2, 1.1], color: "#687b69" }
    };
    const preset = presets[name];
    if (!preset) return;
    const id = uid();
    const item: SceneObject = {
      id, type: preset.type, name,
      position: [0, preset.scale[1] / 2, 0], rotation: [0, 0, 0],
      scale: preset.scale, color: preset.color
    };
    setObjects(prev => [...prev, item]);
    setSelected(id);
    setTab("studio");
    notify(`${name} добавлен в сцену`);
  }

  async function doSave() {
    try {
      await saveProject(project, user?.id);
      notify(user ? "Проект сохранён в аккаунт" : "Проект сохранён локально");
    } catch (e: any) { notify(e.message); }
  }
  async function doPublish() {
    if (!user) { setShowAuth(true); notify("Войди в аккаунт, чтобы опубликовать игру"); return; }
    try {
      await publishProject(project, user.id); setPublished(true); notify("Игра опубликована!");
    } catch (e: any) { notify(e.message); }
  }
  async function signOut() { await supabase?.auth.signOut(); setUser(null); }
  function runBlocks() {
    const workspace = workspaceRef.current;
    if (!workspace) { notify("Открой редактор блоков перед запуском"); return; }
    const starts = workspace.getBlocksByType("goldbox_on_start", false);
    const keyboardEvents = workspace.getBlocksByType("goldbox_on_key", false);
    if (!starts.length && !keyboardEvents.length) { notify("Добавь событие запуска или нажатия клавиши"); return; }
    setObjects(previous => starts.reduce((scene, start) => applyBlockActions(scene, start, selected), previous));
    setRunning(true);
    notify(keyboardEvents.length ? "Игра запущена — управляй клавишами из блоков" : "Блоки выполнены — сцена обновлена");
  }

  function runCode() {
    if (language === "lua") { notify("Выполнение Lua пока не подключено"); return; }
    if (language === "blocks") { runBlocks(); return; }
    // User code is intentionally not evaluated in the editor's main page.
    notify("Песочница выполнения кода будет подключена отдельно для безопасности");
    setRunning(true);
  }

  useEffect(() => {
    if (!running || language !== "blocks") return;
    const onKeyDown = (event: KeyboardEvent) => {
      const workspace = workspaceRef.current;
      if (!workspace) return;
      const pressed = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const handlers = workspace.getBlocksByType("goldbox_on_key", false)
        .filter(block => (block.getFieldValue("KEY") || "").toLowerCase() === pressed);
      if (!handlers.length) return;
      if (event.key.startsWith("Arrow") || event.key === " ") event.preventDefault();
      setObjects(previous => handlers.reduce((scene, handler) => applyBlockActions(scene, handler, selected), previous));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [running, language, selected]);

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><Box size={18}/></div><span>GOLDBOX</span><i>STUDIO</i></div>
      <div className="topbar-center"><span className="saved-dot"/>{project.title}<ChevronDown size={14}/></div>
      <div className="top-actions">
        {tab === "studio" && <button className="secondary-btn" onClick={doSave}><Save size={15}/> Сохранить</button>}
        {tab === "studio" && <button className="primary-btn" onClick={doPublish}><Upload size={15}/> Опубликовать</button>}
        {user ? <button className="user-pill" onClick={signOut}><User size={15}/>{user.user_metadata?.username || "Аккаунт"}<LogOut size={13}/></button> : <button className="user-pill" onClick={() => setShowAuth(true)}><User size={15}/> Войти</button>}
      </div>
    </header>

    <div className="workspace">
      <aside className="left-rail">
        <button className={tab === "studio" ? "rail-item active" : "rail-item"} onClick={() => setTab("studio")}><Cuboid/><span>Studio</span></button>
        <button className={tab === "discover" ? "rail-item active" : "rail-item"} onClick={() => setTab("discover")}><Compass/><span>Игры</span></button>
        <button className={tab === "assets" ? "rail-item active" : "rail-item"} onClick={() => setTab("assets")}><Package/><span>Ассеты</span></button>
        <button className={tab === "learn" ? "rail-item active" : "rail-item"} onClick={() => setTab("learn")}><BookOpen/><span>Обучение</span></button>
        <div className="rail-bottom"><button className="rail-item" onClick={() => notify("Настройки появятся позже")}><Settings2/><span>Настройки</span></button></div>
      </aside>

      {tab === "studio" ? <main className="studio">
        <div className="studio-toolbar">
          <div className="toolbar-group">
            <button className={transformMode === "translate" ? "tool-btn selected-tool" : "tool-btn"} onClick={() => setTransformMode("translate")}><Move size={15}/> Двигать</button>
            <button className={transformMode === "rotate" ? "tool-btn selected-tool" : "tool-btn"} onClick={() => setTransformMode("rotate")}><RotateCw size={15}/> Вращать</button>
            <button className={transformMode === "scale" ? "tool-btn selected-tool" : "tool-btn"} onClick={() => setTransformMode("scale")}><Maximize2 size={15}/> Размер</button>
            <button className="tool-btn" onClick={() => addObject("box")}><Plus size={15}/> Куб</button>
            <button className="tool-btn" onClick={() => addObject("sphere")}><Plus size={15}/> Сфера</button>
            <button className="tool-btn" onClick={() => addObject("cylinder")}><Plus size={15}/> Цилиндр</button>
            <button className="tool-btn" onClick={() => addObject("cone")}><Plus size={15}/> Конус</button>
            <button className="tool-btn" onClick={() => addObject("torus")}><Plus size={15}/> Тор</button>
            <button className="tool-btn" onClick={() => notify("Импорт моделей добавим вместе с Asset Store")}><Package size={15}/> Импорт</button>
          </div>
          <div className="toolbar-group">
            <button className={running ? "run-btn is-running" : "run-btn"} onClick={() => { if (running) { setRunning(false); notify("Режим игры остановлен"); } else runCode(); }}><Play size={14}/>{running ? "Остановить игру" : "Запустить"}</button>
            <button className="icon-btn" onClick={() => setShowCode(!showCode)} title="Показать/скрыть код"><Code2 size={16}/></button>
          </div>
        </div>
        <div className="editor-layout">
          <section className="viewport-panel">
            <div className="panel-heading"><span><Globe2 size={14}/> СЦЕНА</span><span className="live-label">3D VIEWPORT</span></div>
            <div className="viewport" ref={viewportRef}>
              <div className="viewport-hint">Выбери объект · Перетаскивай оси · Колесо — масштаб камеры</div>
              <div className="axis-label">X&nbsp; Y&nbsp; Z</div>
            </div>
            <div className="viewport-footer"><span><span className="green-dot"/> Автосохранение включено</span><span>{objects.length} объекта</span></div>
          </section>
          <aside className="inspector">
            <div className="panel-heading"><span><Layers3 size={14}/> ИЕРАРХИЯ</span><button className="mini-icon" onClick={() => addObject("box")}><Plus size={14}/></button></div>
            <div className="object-list">
              {objects.map(o => <button key={o.id} className={selected === o.id ? "object-row selected" : "object-row"} onClick={() => setSelected(o.id)}><Box size={14}/><span>{o.name}</span></button>)}
            </div>
            <div className="panel-heading properties-heading"><span><Settings2 size={14}/> СВОЙСТВА</span></div>
            {selectedObject ? <div className="properties">
              <label>Имя<input value={selectedObject.name} onChange={e => updateSelected({ name: e.target.value })}/></label>
              {selectedObject.type !== "floor" && <label>Форма<select value={selectedObject.type} onChange={e => updateSelected({ type: e.target.value as SceneObject["type"] })}><option value="box">Куб</option><option value="sphere">Сфера</option><option value="cylinder">Цилиндр</option><option value="cone">Конус</option><option value="torus">Тор</option></select></label>}
              <div className="color-property">
                <span>ЦВЕТ ОБЪЕКТА</span>
                <div className="color-palette">
                  {["#b58b3c", "#d5b56b", "#8b929b", "#555b66", "#d7d7d7", "#777777", "#687b69", "#7d91a8", "#8c7474", "#282828"].map(color =>
                    <button key={color} type="button" className={selectedObject.color.toLowerCase() === color ? "color-swatch active" : "color-swatch"} style={{ background: color }} aria-label={`Выбрать цвет ${color}`} onClick={() => updateSelected({ color })}/>
                  )}
                  <label className="custom-color" title="Свой цвет"><span>+</span><input aria-label="Выбрать свой цвет" type="color" value={selectedObject.color} onChange={e => updateSelected({ color: e.target.value })}/></label>
                </div>
                <small className="color-hex">{selectedObject.color.toUpperCase()}</small>
              </div>
              <div className="prop-caption">ПОЗИЦИЯ</div>
              {(["X","Y","Z"] as const).map((axis, i) => <label className="axis-input" key={axis}><span>{axis}</span><input type="number" step="0.1" value={selectedObject.position[i]} onChange={e => {
                const pos = [...selectedObject.position] as [number,number,number]; pos[i] = Number(e.target.value); updateSelected({ position: pos });
              }}/></label>)}
              <div className="prop-caption">МАСШТАБ</div>
              {(["X","Y","Z"] as const).map((axis, i) => <label className="axis-input" key={"s"+axis}><span>{axis}</span><input type="number" min="0.1" step="0.1" value={selectedObject.scale[i]} onChange={e => { const v=[...selectedObject.scale] as [number,number,number]; v[i]=Math.max(0.1,Number(e.target.value)); updateSelected({scale:v}); }}/></label>)}
              <div className="prop-caption">ВРАЩЕНИЕ (РАДИАНЫ)</div>
              {(["X","Y","Z"] as const).map((axis, i) => <label className="axis-input" key={"r"+axis}><span>{axis}</span><input type="number" step="0.1" value={selectedObject.rotation[i]} onChange={e => { const v=[...selectedObject.rotation] as [number,number,number]; v[i]=Number(e.target.value); updateSelected({rotation:v}); }}/></label>)}
              {selectedObject.type !== "floor" && <button className="danger-btn" onClick={() => { setObjects(prev => prev.filter(o => o.id !== selected)); setSelected("floor"); }}>Удалить объект</button>}
            </div> : <p className="empty-note">Выбери объект в иерархии.</p>}
          </aside>
        </div>
        {showCode && <section className="code-panel">
          <div className="code-toolbar">
            <div className="language-tabs">
              {(["blocks","javascript","typescript","lua"] as Language[]).map(l => <button key={l} className={language === l ? "lang-tab active" : "lang-tab"} onClick={() => setLanguage(l)}>{l === "blocks" ? <><Blocks size={13}/> Blocks</> : l === "javascript" ? "JavaScript" : l === "typescript" ? "TypeScript" : "Lua"}</button>)}
            </div>
            <button className="run-code" onClick={runCode}><Play size={13}/> Запустить код</button>
          </div>
          {language === "blocks" ? <div className="blockly-host" ref={blocksHostRef} /> : <Editor height="220px" language={language === "javascript" ? "javascript" : language === "typescript" ? "typescript" : "lua"} theme="vs-dark" value={code} onChange={v => setCode(v || "")} options={{ minimap: { enabled: false }, fontSize: 13, padding: { top: 14 }, scrollBeyondLastLine: false, automaticLayout: true }} />}
        </section>}
      </main> : tab === "assets" ? <main className="content-page">
        <div className="page-title"><div><span className="eyebrow">GOLDBOX ASSET LIBRARY</span><h1>Магазин ассетов</h1><p>Готовые модели для твоих миров.</p></div></div>
        <div className="search-box"><Search size={17}/><input value={assetSearch} onChange={e => setAssetSearch(e.target.value)} placeholder="Поиск моделей..."/></div>
        <div className="asset-grid">
          {["Куб","Сфера","Платформа","Кристалл","Стол","Дерево"].filter(n => n.toLowerCase().includes(assetSearch.toLowerCase())).map((name,i) => <div className="asset-card" key={name}><div className={`asset-preview asset-${i}`}><div className="asset-model">{i === 0 ? <Box size={54}/> : i === 1 ? <Circle size={54}/> : i === 2 ? <Layers3 size={54}/> : i === 3 ? <Gem size={54}/> : i === 4 ? <Table2 size={54}/> : <TreePine size={54}/>}</div><span className="preview-tag">3D PREVIEW</span></div><b>{name}</b><span>Базовый ассет · Бесплатно</span><button className="secondary-btn full" onClick={() => addAsset(name)}>Добавить в сцену</button></div>)}
        </div>
      </main> : tab === "discover" ? <main className="content-page">
        <div className="page-title"><div><span className="eyebrow">COMMUNITY</span><h1>Открывай игры</h1><p>Игры, созданные сообществом GOLDBOX.</p></div></div>
        <div className="empty-state"><div className="empty-icon"><Globe2 size={30}/></div><h2>Первые миры скоро появятся</h2><p>Создай свою игру и опубликуй её — она появится здесь.</p><button className="primary-btn" onClick={() => setTab("studio")}>Создать первую игру</button></div>
      </main> : <main className="content-page">
        <div className="page-title"><div><span className="eyebrow">LEARN BY CREATING</span><h1>Обучение</h1><p>Осваивай программирование через создание настоящих проектов.</p></div></div>
        <div className="lesson-grid">
          <button className="lesson-card" onClick={() => setSelectedLesson("blocks")}><span className="lesson-icon purple"><Blocks/></span><h3>Первые шаги в Blocks</h3><p>Собери свою первую игровую логику из блоков.</p><span>Начальный · 10 минут</span><strong>Открыть урок →</strong></button>
          <button className="lesson-card" onClick={() => setSelectedLesson("javascript")}><span className="lesson-icon green"><Code2/></span><h3>Основы JavaScript</h3><p>Переменные, условия и события на примере игры.</p><span>Начальный · 20 минут</span><strong>Открыть урок →</strong></button>
          <button className="lesson-card" onClick={() => setSelectedLesson("scene")}><span className="lesson-icon blue"><Cuboid/></span><h3>Твоя первая 3D-сцена</h3><p>Создай объекты и научись управлять ими.</p><span>Начальный · 15 минут</span><strong>Открыть урок →</strong></button>
        </div>
      </main>}
    </div>
    {selectedLesson && <div className="modal-backdrop" onMouseDown={() => setSelectedLesson(null)}>
      <section className="lesson-modal" onMouseDown={e => e.stopPropagation()}>
        <button className="icon-btn close-modal" onClick={() => setSelectedLesson(null)}><X size={18}/></button>
        <span className="eyebrow">GOLDBOX LEARNING</span>
        <h2>{selectedLesson === "blocks" ? "Первые шаги в Blocks" : selectedLesson === "javascript" ? "Основы JavaScript" : "Твоя первая 3D-сцена"}</h2>
        <p>{selectedLesson === "blocks" ? "Визуальные блоки позволяют собирать логику игры без ручного написания кода." : selectedLesson === "javascript" ? "JavaScript помогает описывать поведение объектов и правила игры." : "В 3D-редакторе можно добавлять объекты, менять их свойства и собирать собственный мир."}</p>
        <div className="lesson-steps">
          <b>Что ты изучишь</b>
          <ol>
            { (selectedLesson === "blocks" ? ["Как устроена рабочая область блоков","Как соединять события и действия","Как менять параметры блоков"] : selectedLesson === "javascript" ? ["Что такое переменные","Как работают условия","Как описывать действия объектов"] : ["Как добавить объект на сцену","Как двигать и масштабировать его","Как менять цвет и форму"]) .map(step => <li key={step}>{step}</li>) }
          </ol>
        </div>
        <button className="primary-btn full" onClick={() => { const lesson = selectedLesson; setSelectedLesson(null); setTab("studio"); if (lesson === "blocks") setLanguage("blocks"); if (lesson === "javascript") setLanguage("javascript"); }}>Перейти к практике</button>
      </section>
    </div>}
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
    {showAuth && <AuthModal onClose={() => setShowAuth(false)} onAuth={setUser}/>}
  </div>;
}