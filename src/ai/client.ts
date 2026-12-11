import { supabase } from "../backend";
import { BLOCK_CATALOG } from "../blocks";
import { projectForPrompt, type AiAction } from "./actions";
import type { GameProject } from "../game/types";

export interface AiStatus {
  configured: boolean;
  provider?: string;
  model?: string;
  message?: string;
}

export class AiError extends Error {
  constructor(message: string, public status = 0) {
    super(message);
  }
}

export async function getAiStatus(): Promise<AiStatus> {
  try {
    const response = await fetch("/api/health", { headers: { Accept: "application/json" } });
    if (!response.ok) {
      return { configured: false, message: `Сервер AI ответил ошибкой ${response.status}` };
    }
    const data = (await response.json()) as { aiConfigured?: boolean; provider?: string; model?: string; message?: string };
    return {
      configured: Boolean(data.aiConfigured),
      provider: data.provider,
      model: data.model,
      message: data.message
    };
  } catch {
    return { configured: false, message: "Сервер AI не запущен. Запусти `npm run server` или укажи API-ключ." };
  }
}

export interface GenerateRequest {
  prompt: string;
  mode: "create" | "modify";
  project?: GameProject | null;
  signal?: AbortSignal;
  onStage?: (stage: string) => void;
}

export interface GenerateResponse {
  actions: AiAction[];
  notes: string;
  provider: string;
  model?: string;
}

export async function requestAiActions({ prompt, mode, project, signal, onStage }: GenerateRequest): Promise<GenerateResponse> {
  const trimmed = prompt.trim();
  if (trimmed.length < 6) throw new AiError("Опиши игру подробнее — минимум 6 символов", 400);
  if (trimmed.length > 4000) throw new AiError("Описание слишком длинное (максимум 4000 символов)", 400);

  onStage?.("Анализ запроса");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;
  }

  onStage?.("Генерация структуры игры");
  const response = await fetch("/api/ai/generate", {
    method: "POST",
    headers,
    signal,
    body: JSON.stringify({
      prompt: trimmed,
      mode,
      project: project ? projectForPrompt(project) : null,
      blockCatalog: BLOCK_CATALOG.map((entry) => ({
        type: entry.type,
        category: entry.category,
        kind: entry.kind,
        summary: entry.summary,
        fields: entry.fields ?? []
      }))
    })
  });

  if (!response.ok) {
    let message = `Сервер AI вернул ошибку ${response.status}`;
    try {
      const body = (await response.json()) as { error?: string; details?: string };
      if (body.error) message = body.details ? `${body.error}: ${body.details}` : body.error;
    } catch {
      /* ignore */
    }
    throw new AiError(message, response.status);
  }

  onStage?.("Проверка результата");
  const body = (await response.json()) as {
    actions?: unknown;
    notes?: string;
    provider?: string;
    model?: string;
  };
  if (!Array.isArray(body.actions) || !body.actions.length) {
    throw new AiError("Нейросеть не вернула ни одного действия. Попробуй переформулировать запрос.", 422);
  }
  return {
    actions: body.actions as AiAction[],
    notes: body.notes ?? "",
    provider: body.provider ?? "ai",
    model: body.model
  };
}
