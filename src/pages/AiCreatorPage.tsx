import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, ArrowRight, Check, CircleDot, Cpu, Edit3, Loader2, Sparkles, Square, Wand2, X
} from "lucide-react";
import { AiError, getAiStatus, requestAiActions, type AiStatus } from "../ai/client";
import { applyAiActions } from "../ai/actions";
import { generateTemplateProject } from "../ai/templates";
import { backupProject, saveDraft } from "../game/storage";
import { projectSummary } from "../game/defaults";
import type { GameProject } from "../game/types";

const STAGES = ["Анализ запроса", "Генерация структуры игры", "Проверка результата", "Применение к проекту"];

const EXAMPLES = [
  "Создай 3D-игру, где игрок исследует заброшенный город, собирает кристаллы и открывает дверь",
  "Сделай паркур-игру с платформами и NPC-проводником, который даёт задание",
  "Создай ночную локацию с хранителем, диалогами и тремя предметами для сбора",
  "Добавь в текущий проект NPC-торговца с диалогом и новую площадку для прыжков"
];

interface AiResult {
  project: GameProject;
  applied: string[];
  skipped: string[];
  notes: string;
  provider: string;
  model?: string;
  template: boolean;
}

export function AiCreatorPage({
  project,
  onApply,
  notify
}: {
  project: GameProject;
  onApply: (project: GameProject) => void;
  notify: (message: string) => void;
}) {
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<"create" | "modify">("create");
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AiResult | null>(null);
  const [controller, setController] = useState<AbortController | null>(null);
  const [showSetup, setShowSetup] = useState(false);

  useEffect(() => {
    let alive = true;
    getAiStatus().then((value) => {
      if (alive) setStatus(value);
    });
    return () => {
      alive = false;
    };
  }, []);

  const context = result?.project ?? project;
  const stageIndex = useMemo(() => (stage ? STAGES.indexOf(stage) : -1), [stage]);
  const summary = useMemo(() => (result ? projectSummary(result.project) : null), [result]);

  const run = async () => {
    if (running) return;
    if (prompt.trim().length < 6) {
      setError("Опиши игру подробнее — минимум 6 символов.");
      return;
    }
    setError("");
    setResult(null);
    setStage(STAGES[0]);
    setRunning(true);

    if (demoMode) {
      try {
        setStage(STAGES[1]);
        const generated = generateTemplateProject(prompt);
        setStage(STAGES[2]);
        setStage(STAGES[3]);
        setResult({
          project: generated,
          applied: ["Демо-проект собран по шаблону", `${generated.objects.length} объектов`, `${generated.npcs.length} NPC`],
          skipped: [],
          notes: "Это демонстрационный шаблон без нейросети. Проект не помечается как созданный нейросетью.",
          provider: "template",
          template: true
        });
        saveDraft(generated);
        notify("Демо-проект собран");
      } catch (templateError) {
        setError(templateError instanceof Error ? templateError.message : "Не удалось собрать шаблон");
      } finally {
        setRunning(false);
        setStage(null);
      }
      return;
    }

    if (!status?.configured) {
      setError(status?.message || "AI-провайдер не настроен. Добавь OPENAI_API_KEY на сервере и перезапусти `npm run server`.");
      setShowSetup(true);
      setRunning(false);
      setStage(null);
      return;
    }

    const abort = new AbortController();
    setController(abort);
    try {
      if (mode === "modify") backupProject(context);
      setStage(STAGES[0]);
      const response = await requestAiActions({
        prompt,
        mode,
        project: mode === "modify" ? context : null,
        signal: abort.signal,
        onStage: (next) => setStage(next)
      });
      setStage(STAGES[3]);
      const applied = applyAiActions(mode === "modify" ? context : null, response.actions, {
        aiGenerated: true,
        provider: response.provider,
        prompt
      });
      saveDraft(applied.project);
      setResult({
        project: applied.project,
        applied: applied.applied,
        skipped: applied.skipped,
        notes: response.notes,
        provider: response.provider,
        model: response.model,
        template: false
      });
      setStage(STAGES[3]);
      notify("Игра создана. Открой её в редакторе.");
    } catch (generationError) {
      if (abort.signal.aborted) {
        setError("Генерация отменена.");
      } else if (generationError instanceof AiError) {
        setError(generationError.message);
        if (generationError.status === 503 || generationError.status === 0) setShowSetup(true);
      } else {
        setError(generationError instanceof Error ? generationError.message : "Ошибка генерации");
      }
    } finally {
      setRunning(false);
      setController(null);
      setStage(null);
    }
  };

  const cancel = () => {
    controller?.abort();
    setController(null);
    setRunning(false);
    setStage(null);
  };

  return (
    <main className="content-page ai-page">
      <div className="page-title">
        <div>
          <span className="eyebrow">GOLDBOX AI GAME CREATOR</span>
          <h1>Сделать через нейросеть</h1>
          <p>Опиши игру словами — GoldBox соберёт настоящий редактируемый проект: сцену, игрока, NPC, блоки и интерфейс.</p>
        </div>
        <span className={status?.configured ? "status-pill ok" : "status-pill warn"}>
          <CircleDot size={12} /> {status?.configured ? `AI: ${status.model}` : "AI не настроен"}
        </span>
      </div>

      <div className="ai-layout">
        <section className="ai-form">
          <div className="ai-mode-row">
            <button className={mode === "create" ? "mode-card active" : "mode-card"} onClick={() => setMode("create")}>
              <Sparkles size={16} /><b>Новая игра</b><span>Создать проект с нуля</span>
            </button>
            <button className={mode === "modify" ? "mode-card active" : "mode-card"} onClick={() => setMode("modify")}>
              <Edit3 size={16} /><b>Изменить проект</b><span>{context.title}</span>
            </button>
          </div>

          <label className="ai-prompt-label">
            Описание игры
            <textarea
              rows={6}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Например: создай 3D-игру, в которой игрок исследует заброшенный город, собирает предметы, открывает двери и выполняет задания"
              maxLength={4000}
            />
          </label>
          <div className="ai-prompt-meta">
            <span>{prompt.length} / 4000</span>
            <span>Нейросеть вернёт объекты, NPC, диалоги, блоки и интерфейс</span>
          </div>

          <div className="ai-examples">
            {EXAMPLES.map((example) => (
              <button key={example} onClick={() => setPrompt(example)}>{example}</button>
            ))}
          </div>

          <label className="checkbox-row ai-demo-toggle">
            <input type="checkbox" checked={demoMode} onChange={(event) => setDemoMode(event.target.checked)} />
            Демо-режим без нейросети (шаблонный генератор)
          </label>
          {demoMode && (
            <div className="ai-note">
              Демо-режим собирает проект по шаблонам и <b>не</b> использует нейросеть. Такой проект не получает отметку «Сделано с помощью нейросети».
            </div>
          )}

          <div className="ai-actions">
            {running ? (
              <button className="secondary-btn" onClick={cancel}><Square size={14} /> Отменить генерацию</button>
            ) : (
              <button className="primary-btn" onClick={() => void run()} disabled={!prompt.trim()}>
                <Wand2 size={15} /> {mode === "create" ? "Создать игру" : "Изменить проект"}
              </button>
            )}
            {!status?.configured && !demoMode && (
              <button className="text-btn" onClick={() => setShowSetup((value) => !value)}>Как подключить нейросеть</button>
            )}
          </div>

          {running && (
            <div className="ai-progress">
              {STAGES.map((item, index) => {
                const state = stageIndex > index ? "done" : stageIndex === index ? "active" : "pending";
                return (
                  <div key={item} className={`ai-step ${state}`}>
                    <span className="ai-step-icon">
                      {state === "done" ? <Check size={12} /> : state === "active" ? <Loader2 size={12} className="spin" /> : index + 1}
                    </span>
                    {item}
                  </div>
                );
              })}
              <p className="ai-progress-note">Генерация может занимать до минуты. Прогресс сохраняется в черновик после завершения.</p>
            </div>
          )}

          {error && (
            <div className="ai-error">
              <AlertTriangle size={15} />
              <div>
                <b>{error}</b>
                {showSetup && (
                  <div className="ai-setup">
                    <p>Нейросеть подключается через серверную часть, ключ не попадает во frontend:</p>
                    <pre>{`# .env на сервере
OPENAI_API_KEY=sk-...
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini

npm run server   # http://localhost:8787
npm run dev      # Vite проксирует /api`}</pre>
                    <p>Поддерживается любой OpenAI-совместимый провайдер. Без ключа доступен демо-режим шаблонов.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {showSetup && !error && (
            <div className="ai-setup">
              <p>Нейросеть подключается через серверную часть, ключ не попадает во frontend:</p>
              <pre>{`OPENAI_API_KEY=sk-...
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
npm run server`}</pre>
            </div>
          )}
        </section>

        <section className="ai-result">
          {!result ? (
            <div className="ai-result-empty">
              <div className="empty-icon"><Cpu size={26} /></div>
              <h2>Результат появится здесь</h2>
              <p>Нейросеть создаёт реальный проект GoldBox: его можно открыть в редакторе, менять объекты, NPC и блоки.</p>
              <ul>
                <li>Сцены и объекты с физикой</li>
                <li>Игровой персонаж и камера</li>
                <li>NPC, маршруты и диалоги</li>
                <li>Визуальные блоки и интерфейс</li>
              </ul>
            </div>
          ) : (
            <>
              <div className="ai-result-head">
                <div>
                  <span className="eyebrow">{result.template ? "ДЕМО-ШАБЛОН" : "СОЗДАНО НЕЙРОСЕТЬЮ"}</span>
                  <h2>{result.project.title}</h2>
                  <p>{result.notes || result.project.description}</p>
                </div>
                {!result.template && <span className="ai-badge"><Sparkles size={12} /> Сделано с помощью нейросети</span>}
              </div>
              {summary && (
                <div className="ai-stats">
                  <span><b>{summary.objects}</b> объектов</span>
                  <span><b>{summary.npcs}</b> NPC</span>
                  <span><b>{Object.keys(result.project.dialogues).length}</b> диалогов</span>
                  <span><b>{result.project.triggers.length}</b> областей</span>
                  <span><b>{result.project.ui.length}</b> UI</span>
                  <span><b>{result.project.blocks ? "да" : "нет"}</b> блоки</span>
                </div>
              )}
              <div className="ai-applied">
                <b>Применено</b>
                <ul>{result.applied.slice(0, 12).map((item, index) => <li key={index}><Check size={11} /> {item}</li>)}</ul>
                {result.skipped.length > 0 && (
                  <>
                    <b>Пропущено</b>
                    <ul>{result.skipped.slice(0, 8).map((item, index) => <li key={index}><X size={11} /> {item}</li>)}</ul>
                  </>
                )}
              </div>
              <div className="ai-result-actions">
                <button className="primary-btn" onClick={() => onApply(result.project)}><Edit3 size={14} /> Открыть в редакторе</button>
                <button className="secondary-btn" onClick={() => {
                  setMode("modify");
                  setPrompt("");
                  notify("Опиши, что изменить в созданной игре");
                }}><ArrowRight size={14} /> Изменить ещё</button>
              </div>
              <p className="ai-result-note">
                Проект сохранён как черновик. Перед изменениями создаётся резервная копия (5 последних версий).
              </p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export default AiCreatorPage;
