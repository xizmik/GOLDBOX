import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Edit3, Pause, Play, RotateCcw, Sparkles, X } from "lucide-react";
import { PlayRuntime, type DialogueState, type HudState } from "../game/playRuntime";
import type { GameProject, UiElement } from "../game/types";

export function PlayPage({
  project,
  title,
  author,
  aiGenerated,
  onExit,
  onEdit
}: {
  project: GameProject;
  title: string;
  author?: string;
  aiGenerated: boolean;
  onExit: () => void;
  onEdit?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const runtimeRef = useRef<PlayRuntime | null>(null);
  const [session, setSession] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paused, setPaused] = useState(false);
  const [finished, setFinished] = useState<string | null>(null);
  const [hud, setHud] = useState<HudState>({ health: 100, maxHealth: 100, counters: {}, prompt: null, cameraMode: "third" });
  const [uiElements, setUiElements] = useState<UiElement[]>([]);
  const [dialogue, setDialogue] = useState<DialogueState | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    setLoading(true);
    setError("");
    setFinished(null);
    setPaused(false);
    setDialogue(null);
    const runtime = new PlayRuntime(project, container, {
      onHud: setHud,
      onUi: setUiElements,
      onDialogue: setDialogue,
      onToast: (message) => {
        setToast(message);
        window.setTimeout(() => setToast(""), 2800);
      },
      onError: (message) => setError(message),
      onFinished: (reason) => setFinished(reason)
    });
    runtimeRef.current = runtime;
    runtime.start().then(() => {
      if (runtimeRef.current === runtime) setLoading(false);
    }).catch((startError: unknown) => {
      setError(startError instanceof Error ? startError.message : String(startError));
      setLoading(false);
    });
    return () => {
      runtime.dispose();
      if (runtimeRef.current === runtime) runtimeRef.current = null;
    };
  }, [project, session]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPaused((current) => {
          const next = !current;
          runtimeRef.current?.setPaused(next);
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const resume = () => {
    setPaused(false);
    runtimeRef.current?.setPaused(false);
  };

  const restart = () => {
    setFinished(null);
    setPaused(false);
    setSession((value) => value + 1);
  };

  return (
    <div className="play-shell">
      <div className="play-stage" ref={containerRef} />

      <div className="play-topbar">
        <div className="play-title">
          <button className="icon-btn" onClick={onExit} title="Выйти из игры"><ArrowLeft size={16} /></button>
          <div>
            <b>{title}</b>
            <span>{author ? `Автор: ${author}` : "GoldBox"}{aiGenerated ? " · сделано с помощью нейросети" : ""}</span>
          </div>
          {aiGenerated && <span className="ai-badge"><Sparkles size={12} /> Сделано с помощью нейросети</span>}
        </div>
        <div className="play-actions">
          <button className="icon-btn" onClick={() => { const next = !paused; setPaused(next); runtimeRef.current?.setPaused(next); }} title="Пауза">
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
          {onEdit && <button className="icon-btn" onClick={onEdit} title="Открыть в редакторе"><Edit3 size={15} /></button>}
          <button className="icon-btn" onClick={onExit} title="Выйти"><X size={15} /></button>
        </div>
      </div>

      <div className="play-hud">
        <div className="health">
          <span className="health-label">HP</span>
          <div className="health-bar"><i style={{ width: `${Math.max(0, Math.min(100, (hud.health / Math.max(1, hud.maxHealth)) * 100))}%` }} /></div>
          <b>{hud.health}</b>
        </div>
        {Object.entries(hud.counters).length > 0 && (
          <div className="counters">
            {Object.entries(hud.counters).map(([name, value]) => (
              <span key={name} className="counter-chip"><i>{name}</i>{value}</span>
            ))}
          </div>
        )}
        <div className="hud-right">
          <span className="camera-chip">{hud.cameraMode === "third" ? "3-е лицо" : "1-е лицо"} · V</span>
        </div>
      </div>

      {hud.prompt && !dialogue && <div className="interaction-prompt">{hud.prompt}</div>}

      <div className="game-ui-layer">
        {uiElements.filter((element) => element.visible).map((element) => (
          <div
            key={element.id}
            className={`game-ui-element ${element.type}`}
            style={{
              left: `${element.x}%`,
              top: `${element.y}%`,
              color: element.color,
              background: element.type === "text" ? element.background : element.background,
              fontSize: `${element.fontSize}px`
            }}
            onClick={element.type === "button" ? () => runtimeRef.current?.pressButton(element.id) : undefined}
          >
            {element.text}
          </div>
        ))}
      </div>

      {dialogue && (
        <div className="dialogue-overlay">
          <div className="dialogue-box">
            <div className="dialogue-speaker">{dialogue.npcName}</div>
            <p>{dialogue.text}</p>
            <div className="dialogue-answers">
              {dialogue.options.map((option) => (
                <button key={option.id} onClick={() => runtimeRef.current?.chooseDialogueOption(option.id)}>
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {toast && <div className="game-toast">{toast}</div>}

      {loading && (
        <div className="play-overlay">
          <div className="overlay-card">
            <div className="loading-spinner" />
            <h2>Загрузка игры</h2>
            <p>Инициализируем 3D-движок и физику…</p>
          </div>
        </div>
      )}

      {!loading && error && (
        <div className="play-overlay">
          <div className="overlay-card error-card">
            <h2>Не удалось запустить игру</h2>
            <p>{error}</p>
            <div className="overlay-actions">
              <button className="secondary-btn" onClick={onExit}>Вернуться в редактор</button>
              <button className="primary-btn" onClick={restart}>Попробовать снова</button>
            </div>
          </div>
        </div>
      )}

      {paused && !finished && (
        <div className="play-overlay">
          <div className="overlay-card">
            <h2>Пауза</h2>
            <p>WASD — движение · Shift — бег · Space — прыжок · E — взаимодействие · V — камера</p>
            <div className="overlay-actions">
              <button className="primary-btn" onClick={resume}><Play size={14} /> Продолжить</button>
              <button className="secondary-btn" onClick={restart}><RotateCcw size={14} /> Заново</button>
              {onEdit && <button className="secondary-btn" onClick={onEdit}><Edit3 size={14} /> В редактор</button>}
              <button className="secondary-btn" onClick={onExit}><ArrowLeft size={14} /> Выйти</button>
            </div>
          </div>
        </div>
      )}

      {finished && (
        <div className="play-overlay">
          <div className="overlay-card">
            <h2>{finished}</h2>
            <p>Хочешь пройти игру ещё раз или вернуться к редактированию?</p>
            <div className="overlay-actions">
              <button className="primary-btn" onClick={restart}><RotateCcw size={14} /> Играть снова</button>
              {onEdit && <button className="secondary-btn" onClick={onEdit}><Edit3 size={14} /> В редактор</button>}
              <button className="secondary-btn" onClick={onExit}><ArrowLeft size={14} /> Выйти</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PlayPage;
