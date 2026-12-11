import { useEffect, useMemo, useRef, useState } from "react";
import {
  Box, BookOpen, Check, ChevronDown, Circle, Compass, Cuboid, Gem, Layers3, LogOut, Package, Play,
  Plus, Save, Search, Settings2, Sparkles, Table2, TreePine, Upload, User, X
} from "lucide-react";
import StudioPage, { type StudioLanguage } from "./pages/StudioPage";
import PlayPage from "./pages/PlayPage";
import AiCreatorPage from "./pages/AiCreatorPage";
import DiscoverPage from "./pages/DiscoverPage";
import ProjectsModal from "./pages/ProjectsModal";
import SettingsModal from "./components/SettingsModal";
import AuthModal from "./components/AuthModal";
import { isSupabaseConfigured, publishProject, saveProject, supabase } from "./backend";
import { cloneProject, createEmptyProject, nowIso, uid } from "./game/defaults";
import {
  exportProjectFile,
  importProjectFile,
  loadAppSettings,
  loadDraft,
  saveAppSettings,
  saveDraft,
  saveLocalProject,
  saveLocalPublished,
  type AppSettings
} from "./game/storage";
import type { GameProject, PublishedGame, SceneObject } from "./game/types";

type Tab = "studio" | "discover" | "assets" | "learn" | "ai";

interface PlayState {
  project: GameProject;
  title: string;
  author?: string;
  aiGenerated: boolean;
  from: "studio" | "discover";
}

const ASSET_PRESETS: Record<string, { type: SceneObject["type"]; scale: [number, number, number]; color: string }> = {
  "Куб": { type: "box", scale: [1, 1, 1], color: "#b58b3c" },
  "Сфера": { type: "sphere", scale: [1, 1, 1], color: "#8b929b" },
  "Платформа": { type: "box", scale: [3, 0.25, 3], color: "#626a75" },
  "Кристалл": { type: "cone", scale: [0.8, 1.5, 0.8], color: "#9b9b9b" },
  "Стол": { type: "box", scale: [1.8, 0.25, 1.2], color: "#8a765b" },
  "Дерево": { type: "cone", scale: [1.1, 2.2, 1.1], color: "#687b69" }
};

export default function App() {
  const [tab, setTab] = useState<Tab>("studio");
  const [project, setProject] = useState<GameProject>(() => loadDraft() ?? createEmptyProject("Моя первая игра"));
  const [user, setUser] = useState<any>(null);
  const [language, setLanguage] = useState<StudioLanguage>("blocks");
  const [showAuth, setShowAuth] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(() => loadAppSettings());
  const [toast, setToast] = useState("");
  const [play, setPlay] = useState<PlayState | null>(null);
  const [selectedLesson, setSelectedLesson] = useState<string | null>(null);
  const [assetSearch, setAssetSearch] = useState("");
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const draftTimer = useRef<number | null>(null);
  const cloudTimer = useRef<number | null>(null);
  const cloudErrorShown = useRef(false);
  const projectRef = useRef(project);
  projectRef.current = project;

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    saveAppSettings(settings);
  }, [settings]);

  useEffect(() => {
    setDirty(true);
    if (draftTimer.current) window.clearTimeout(draftTimer.current);
    if (!settings.autosave) return;
    draftTimer.current = window.setTimeout(() => {
      if (saveDraft(projectRef.current)) {
        setSavedAt(new Date().toISOString());
        setDirty(false);
      }
    }, 700);
    return () => {
      if (draftTimer.current) window.clearTimeout(draftTimer.current);
    };
  }, [project, settings.autosave]);

  useEffect(() => {
    if (!settings.cloudAutosave || !user || !isSupabaseConfigured) return;
    if (cloudTimer.current) window.clearTimeout(cloudTimer.current);
    cloudTimer.current = window.setTimeout(() => {
      saveProject(projectRef.current, user.id)
        .then(() => {
          setSavedAt(new Date().toISOString());
          setDirty(false);
          cloudErrorShown.current = false;
        })
        .catch((error) => {
          if (!cloudErrorShown.current) {
            cloudErrorShown.current = true;
            notify(error instanceof Error ? error.message : "Не удалось сохранить в облако");
          }
        });
    }, 3000);
    return () => {
      if (cloudTimer.current) window.clearTimeout(cloudTimer.current);
    };
  }, [project, user, settings.cloudAutosave]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3200);
  }

  const updateProject = (updater: (current: GameProject) => GameProject) => {
    setProject((current) => ({ ...updater(current), updatedAt: nowIso() }));
  };

  async function handleSave() {
    const saved = saveLocalProject(project);
    if (!saved) {
      notify("Не удалось сохранить локально: закончилось место в браузере");
      return;
    }
    if (user && isSupabaseConfigured) {
      try {
        await saveProject(project, user.id);
        notify("Проект сохранён в аккаунт и локально");
      } catch (error) {
        notify(error instanceof Error ? error.message : "Локально сохранено, в облако — нет");
      }
    } else {
      notify("Проект сохранён локально");
    }
    setSavedAt(new Date().toISOString());
    setDirty(false);
  }

  async function handlePublish() {
    if (!project.objects.some((object) => object.type === "floor")) {
      notify("Добавь пол перед публикацией");
      return;
    }
    if (isSupabaseConfigured && !user) {
      setShowAuth(true);
      notify("Войди в аккаунт, чтобы опубликовать игру");
      return;
    }
    const published: PublishedGame = {
      id: project.id,
      title: project.title,
      description: project.description,
      author: user?.user_metadata?.username || user?.email || "Локальный автор",
      aiGenerated: project.aiGenerated,
      updatedAt: nowIso(),
      project,
      source: "cloud"
    };
    if (isSupabaseConfigured) {
      try {
        saveLocalProject(project);
        await publishProject(project, user.id);
        setDraftClean();
        notify("Игра опубликована! Она появилась в разделе «Игры»");
        setTab("discover");
        return;
      } catch (error) {
        notify(error instanceof Error ? error.message : "Не удалось опубликовать игру");
        return;
      }
    }
    saveLocalProject(project);
    saveLocalPublished({ ...published, source: "local" });
    setDraftClean();
    notify("Игра опубликована локально (Supabase не подключён)");
    setTab("discover");
  }

  function setDraftClean() {
    setSavedAt(new Date().toISOString());
    setDirty(false);
  }

  async function handleImport(file: File) {
    try {
      const imported = await importProjectFile(file);
      setProject(imported);
      setTab("studio");
      notify("Проект импортирован");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Не удалось импортировать проект");
    }
  }

  function handleOpenProject(next: GameProject) {
    setProject(next);
    setLanguage("blocks");
    setTab("studio");
  }

  function handleNewProject() {
    const created = createEmptyProject("Новый проект");
    created.updatedAt = nowIso();
    setProject(created);
    saveLocalProject(created);
    setLanguage("blocks");
    setTab("studio");
    notify("Создан новый проект");
  }

  function handlePlayStudio(override?: GameProject) {
    const snapshot = override ?? projectRef.current;
    setPlay({
      project: cloneProject(snapshot),
      title: snapshot.title,
      aiGenerated: snapshot.aiGenerated,
      from: "studio"
    });
  }

  function handlePlayPublished(game: PublishedGame) {
    setPlay({
      project: cloneProject(game.project),
      title: game.title,
      author: game.author,
      aiGenerated: game.aiGenerated,
      from: "discover"
    });
  }

  function handleEditPublished(publishedProject: GameProject) {
    const copy = cloneProject(publishedProject);
    copy.id = uid();
    copy.title = `${publishedProject.title} копия`;
    copy.updatedAt = nowIso();
    setProject(copy);
    setLanguage("blocks");
    setTab("studio");
    notify("Создана редактируемая копия игры");
  }

  function handleApplyAi(generated: GameProject) {
    const next = { ...generated, updatedAt: nowIso() };
    setProject(next);
    saveLocalProject(next);
    setLanguage("blocks");
    setTab("studio");
    notify("Проект нейросети открыт в редакторе");
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setUser(null);
    notify("Вы вышли из аккаунта");
  }

  const addAsset = (name: string) => {
    const preset = ASSET_PRESETS[name];
    if (!preset) return;
    const created: SceneObject = {
      id: uid(),
      type: preset.type,
      name,
      position: [0, preset.scale[1] / 2, 0],
      rotation: [0, 0, 0],
      scale: preset.scale,
      color: preset.color,
      physics: "static"
    };
    updateProject((current) => ({ ...current, objects: [...current.objects, created] }));
    setTab("studio");
    notify(`${name} добавлен в сцену`);
  };

  const assets = useMemo(
    () => Object.keys(ASSET_PRESETS).filter((name) => name.toLowerCase().includes(assetSearch.toLowerCase())),
    [assetSearch]
  );

  const lessons = [
    { id: "blocks", title: "Первые шаги в Blocks", icon: Sparkles, className: "purple", description: "Собери игровую логику из блоков: события, действия и условия.", minutes: 10 },
    { id: "javascript", title: "Основы JavaScript", icon: Circle, className: "green", description: "Переменные, условия и управление объектами через код.", minutes: 20 },
    { id: "scene", title: "Твоя первая 3D-сцена", icon: Cuboid, className: "blue", description: "Добавляй объекты, настраивай свет и собирай мир.", minutes: 15 }
  ];

  function startLesson(id: string) {
    const lessonProject = createEmptyProject(
      id === "blocks" ? "Урок: первые блоки" : id === "javascript" ? "Урок: JavaScript" : "Урок: 3D-сцена"
    );
    if (id === "javascript") {
      setLanguage("javascript");
    } else {
      setLanguage("blocks");
    }
    setProject(lessonProject);
    saveLocalProject(lessonProject);
    setSelectedLesson(null);
    setTab("studio");
    notify("Урок загружен в редактор");
  }

  if (play) {
    return (
      <PlayPage
        project={play.project}
        title={play.title}
        author={play.author}
        aiGenerated={play.aiGenerated}
        onExit={() => {
          const from = play.from;
          setPlay(null);
          setTab(from === "discover" ? "discover" : "studio");
        }}
        onEdit={() => {
          if (play.from === "discover") {
            handleEditPublished(play.project);
          } else {
            setTab("studio");
          }
          setPlay(null);
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><div className="brand-mark"><Box size={18} /></div><span>GOLDBOX</span><i>STUDIO</i></div>
        <button className="topbar-center" onClick={() => setShowProjects(true)} title="Открыть проекты">
          <span className={dirty ? "saved-dot pending" : "saved-dot"} />
          {project.title}
          {project.aiGenerated && <span className="ai-dot"><Sparkles size={11} /></span>}
          <ChevronDown size={14} />
        </button>
        <div className="top-actions">
          {tab === "studio" && <button className="secondary-btn" onClick={() => void handleSave()}><Save size={15} /> Сохранить</button>}
          {tab === "studio" && <button className="primary-btn" onClick={() => void handlePublish()}><Upload size={15} /> Опубликовать</button>}
          {user ? (
            <button className="user-pill" onClick={() => setShowSettings(true)} title="Настройки аккаунта">
              <User size={15} />{user.user_metadata?.username || "Аккаунт"}
              <LogOut size={13} onClick={(event) => { event.stopPropagation(); void signOut(); }} />
            </button>
          ) : (
            <button className="user-pill" onClick={() => setShowAuth(true)}><User size={15} /> Войти</button>
          )}
        </div>
      </header>

      <div className="workspace">
        <aside className="left-rail">
          <button className={tab === "studio" ? "rail-item active" : "rail-item"} onClick={() => setTab("studio")}><Cuboid /><span>Studio</span></button>
          <button className={tab === "ai" ? "rail-item active" : "rail-item"} onClick={() => setTab("ai")}><Sparkles /><span>AI</span></button>
          <button className={tab === "discover" ? "rail-item active" : "rail-item"} onClick={() => setTab("discover")}><Compass /><span>Игры</span></button>
          <button className={tab === "assets" ? "rail-item active" : "rail-item"} onClick={() => setTab("assets")}><Package /><span>Ассеты</span></button>
          <button className={tab === "learn" ? "rail-item active" : "rail-item"} onClick={() => setTab("learn")}><BookOpen /><span>Обучение</span></button>
          <div className="rail-bottom">
            <button className="rail-item" onClick={() => setShowSettings(true)}><Settings2 /><span>Настройки</span></button>
          </div>
        </aside>

        {tab === "studio" && (
          <StudioPage
            key={project.id}
            project={project}
            onChange={updateProject}
            onPlay={handlePlayStudio}
            notify={notify}
            onExport={() => exportProjectFile(project)}
            onImport={(file) => void handleImport(file)}
            onOpenSettings={() => setShowSettings(true)}
            onOpenProjects={() => setShowProjects(true)}
            language={language}
            onLanguageChange={setLanguage}
          />
        )}

        {tab === "ai" && (
          <AiCreatorPage project={project} onApply={handleApplyAi} notify={notify} />
        )}

        {tab === "discover" && (
          <DiscoverPage onPlay={handlePlayPublished} onEdit={handleEditPublished} notify={notify} />
        )}

        {tab === "assets" && (
          <main className="content-page">
            <div className="page-title">
              <div>
                <span className="eyebrow">GOLDBOX ASSET LIBRARY</span>
                <h1>Магазин ассетов</h1>
                <p>Готовые объекты для твоих миров. Нажми «Добавить», чтобы разместить в сцене.</p>
              </div>
            </div>
            <div className="search-box"><Search size={17} /><input value={assetSearch} onChange={(event) => setAssetSearch(event.target.value)} placeholder="Поиск моделей..." /></div>
            <div className="asset-grid">
              {assets.map((name, index) => (
                <div className="asset-card" key={name}>
                  <div className={`asset-preview asset-${index}`}>
                    <div className="asset-model">
                      {index === 0 ? <Box size={54} /> : index === 1 ? <Circle size={54} /> : index === 2 ? <Layers3 size={54} /> : index === 3 ? <Gem size={54} /> : index === 4 ? <Table2 size={54} /> : <TreePine size={54} />}
                    </div>
                    <span className="preview-tag">3D ASSET</span>
                  </div>
                  <b>{name}</b>
                  <span>Базовый ассет · Бесплатно</span>
                  <button className="secondary-btn full" onClick={() => addAsset(name)}><Plus size={13} /> Добавить в сцену</button>
                </div>
              ))}
            </div>
            {assets.length === 0 && <div className="empty-state"><h2>Ничего не найдено</h2><p>Попробуй другой запрос.</p></div>}
          </main>
        )}

        {tab === "learn" && (
          <main className="content-page">
            <div className="page-title">
              <div>
                <span className="eyebrow">LEARN BY CREATING</span>
                <h1>Обучение</h1>
                <p>Осваивай создание игр через практику в настоящем редакторе.</p>
              </div>
            </div>
            <div className="lesson-grid">
              {lessons.map((lesson) => (
                <button className="lesson-card" key={lesson.id} onClick={() => setSelectedLesson(lesson.id)}>
                  <span className={`lesson-icon ${lesson.className}`}><lesson.icon /></span>
                  <h3>{lesson.title}</h3>
                  <p>{lesson.description}</p>
                  <span>Начальный · {lesson.minutes} минут</span>
                  <strong>Открыть урок →</strong>
                </button>
              ))}
            </div>
          </main>
        )}
      </div>

      {selectedLesson && (
        <div className="modal-backdrop" onMouseDown={() => setSelectedLesson(null)}>
          <section className="lesson-modal" onMouseDown={(event) => event.stopPropagation()}>
            <button className="icon-btn close-modal" onClick={() => setSelectedLesson(null)}><X size={18} /></button>
            <span className="eyebrow">GOLDBOX LEARNING</span>
            <h2>{lessons.find((lesson) => lesson.id === selectedLesson)?.title}</h2>
            <p>{lessons.find((lesson) => lesson.id === selectedLesson)?.description}</p>
            <div className="lesson-steps">
              <b>Что ты сделаешь</b>
              <ol>
                {(selectedLesson === "blocks"
                  ? ["Откроешь готовый проект с блоками", "Изменишь событие и действие", "Запустишь игру и проверишь результат"]
                  : selectedLesson === "javascript"
                    ? ["Откроешь проект с примером кода", "Изменишь цвет и позицию объекта", "Запустишь скрипт в песочнице"]
                    : ["Осмотришь стартовую сцену", "Добавишь объекты и настроишь свет", "Запустишь игру от третьего лица"]
                ).map((step) => <li key={step}>{step}</li>)}
              </ol>
            </div>
            <button className="primary-btn full" onClick={() => startLesson(selectedLesson)}>Перейти к практике</button>
          </section>
        </div>
      )}

      {showProjects && (
        <ProjectsModal
          currentProject={project}
          user={user}
          onOpen={handleOpenProject}
          onNew={handleNewProject}
          onClose={() => setShowProjects(false)}
          notify={notify}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          user={user}
          onSignOut={() => void signOut()}
          onClose={() => setShowSettings(false)}
          project={project}
          onResetProject={() => {
            const fresh = createEmptyProject("Новый проект");
            setProject(fresh);
            setLanguage("blocks");
            notify("Проект сброшен к стартовому");
          }}
        />
      )}

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} onAuth={setUser} />}

      {toast && <div className="toast"><Check size={16} />{toast}</div>}
      {savedAt && dirty && <div className="autosave-hint">Есть несохранённые изменения</div>}
    </div>
  );
}
