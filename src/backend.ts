import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { GameProject, PublishedGame } from "./game/types";
import { normalizeProject } from "./game/defaults";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null =
  url && key && !url.includes("YOUR_PROJECT")
    ? createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      })
    : null;

export const isSupabaseConfigured = Boolean(supabase);

export async function register(email: string, password: string) {
  if (!supabase) throw new Error("Сначала подключи Supabase в файле .env");
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Введи корректный адрес электронной почты");
  }
  if (password.length < 8) throw new Error("Пароль должен быть не короче 8 символов");
  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password,
    options: { data: { username: normalizedEmail.split("@")[0] } }
  });
  if (error) throw error;
  return { ...data, email: normalizedEmail };
}

export async function verifySignupCode(email: string, token: string) {
  if (!supabase) throw new Error("Сначала подключи Supabase в файле .env");
  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: token.trim(),
    type: "email"
  });
  if (error) throw error;
  return data;
}

export async function resendSignupCode(email: string) {
  if (!supabase) throw new Error("Сначала подключи Supabase в файле .env");
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: email.trim().toLowerCase()
  });
  if (error) throw error;
}

export async function login(email: string, password: string) {
  if (!supabase) throw new Error("Сначала подключи Supabase в файле .env");
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password
  });
  if (error) throw error;
  return data;
}

interface ProjectRow {
  id: string;
  title: string;
  data: unknown;
  is_published?: boolean;
  ai_generated?: boolean;
  updated_at?: string;
  owner_id?: string;
}

const isMissingColumn = (error: { message?: string } | null) =>
  Boolean(error?.message && /column .* does not exist|Could not find the .* column/i.test(error.message));

type QueryLike = {
  eq: (column: string, value: unknown) => QueryLike;
  in: (column: string, values: unknown[]) => QueryLike;
  order: (column: string, options?: { ascending?: boolean }) => QueryLike;
  limit: (value: number) => QueryLike;
  maybeSingle: () => Promise<{ data: unknown; error: { message?: string } | null }>;
  then: (resolve: (value: { data: unknown; error: { message?: string } | null }) => void) => void;
};

async function selectProjects(columns: string, apply: (query: QueryLike) => QueryLike): Promise<ProjectRow[]> {
  if (!supabase) return [];
  let query = supabase.from("projects").select(columns) as unknown as QueryLike;
  query = apply(query);
  const result = await (query as unknown as Promise<{ data: unknown; error: { message?: string } | null }>);
  if (!result.error) return (result.data ?? []) as ProjectRow[];
  if (isMissingColumn(result.error)) {
    const fallbackColumns = columns.replace(/,?\s*ai_generated/g, "");
    let fallbackQuery = supabase.from("projects").select(fallbackColumns) as unknown as QueryLike;
    fallbackQuery = apply(fallbackQuery);
    const fallback = await (fallbackQuery as unknown as Promise<{ data: unknown; error: { message?: string } | null }>);
    if (fallback.error) throw fallback.error;
    return (fallback.data ?? []) as ProjectRow[];
  }
  throw result.error;
}

export async function saveProject(project: GameProject, userId: string): Promise<void> {
  if (!supabase) throw new Error("Supabase не подключён");
  const { error } = await supabase.from("projects").upsert({
    id: project.id,
    owner_id: userId,
    title: project.title,
    data: project,
    updated_at: new Date().toISOString()
  });
  if (error) throw error;
}

export async function loadCloudProjects(userId: string): Promise<GameProject[]> {
  const rows = await selectProjects("id,title,data,ai_generated,updated_at,owner_id", (query) =>
    query.eq("owner_id", userId).order("updated_at", { ascending: false })
  );
  return rows.map((row) => {
    const project = normalizeProject(row.data, row.title || "Проект");
    project.id = row.id;
    if (typeof row.ai_generated === "boolean") project.aiGenerated = row.ai_generated;
    if (row.updated_at) project.updatedAt = row.updated_at;
    return project;
  });
}

export async function publishProject(project: GameProject, userId: string): Promise<void> {
  if (!supabase) throw new Error("Для публикации подключи Supabase");
  const row: Record<string, unknown> = {
    id: project.id,
    owner_id: userId,
    title: project.title,
    data: project,
    is_published: true,
    ai_generated: project.aiGenerated,
    updated_at: new Date().toISOString()
  };
  const { error } = await supabase.from("projects").upsert(row);
  if (!error) return;
  if (isMissingColumn(error)) {
    delete row.ai_generated;
    const { error: retryError } = await supabase.from("projects").upsert(row);
    if (retryError) throw retryError;
    return;
  }
  throw error;
}

export async function unpublishProject(projectId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("projects").update({ is_published: false }).eq("id", projectId);
  if (error) throw error;
}

export async function deleteCloudProject(projectId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("projects").delete().eq("id", projectId);
  if (error) throw error;
}

export async function listPublishedGames(): Promise<PublishedGame[]> {
  if (!supabase) return [];
  const rows = await selectProjects("id,title,data,ai_generated,updated_at,owner_id", (query) =>
    query.eq("is_published", true).order("updated_at", { ascending: false }).limit(60)
  );
  const ownerIds = Array.from(new Set(rows.map((row) => row.owner_id).filter(Boolean))) as string[];
  const authors = new Map<string, string>();
  if (ownerIds.length) {
    const { data: profiles } = await supabase.from("profiles").select("id,username").in("id", ownerIds);
    for (const profile of (profiles ?? []) as { id: string; username: string }[]) authors.set(profile.id, profile.username);
  }
  return rows.map((row) => {
    const project = normalizeProject(row.data, row.title || "Игра");
    project.id = row.id;
    if (typeof row.ai_generated === "boolean") project.aiGenerated = row.ai_generated;
    return {
      id: row.id,
      title: project.title,
      description: project.description,
      author: (row.owner_id && authors.get(row.owner_id)) || "Игрок GoldBox",
      aiGenerated: project.aiGenerated,
      updatedAt: row.updated_at ?? project.updatedAt,
      project,
      source: "cloud" as const
    };
  });
}

export async function loadPublishedGame(id: string): Promise<PublishedGame | null> {
  if (!supabase) return null;
  const rows = await selectProjects("id,title,data,ai_generated,updated_at,owner_id", (query) =>
    query.eq("id", id).eq("is_published", true).limit(1)
  );
  const row = rows[0];
  if (!row) return null;
  const project = normalizeProject(row.data, row.title || "Игра");
  project.id = row.id;
  if (typeof row.ai_generated === "boolean") project.aiGenerated = row.ai_generated;
  let author = "Игрок GoldBox";
  if (row.owner_id) {
    const { data: profile } = await supabase.from("profiles").select("username").eq("id", row.owner_id).maybeSingle();
    if (profile?.username) author = profile.username;
  }
  return {
    id: row.id,
    title: project.title,
    description: project.description,
    author,
    aiGenerated: project.aiGenerated,
    updatedAt: row.updated_at ?? project.updatedAt,
    project,
    source: "cloud"
  };
}
