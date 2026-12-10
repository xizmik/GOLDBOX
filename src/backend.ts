import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null =
  url && key && !url.includes("YOUR_PROJECT")
    ? createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      })
    : null;

export function usernameEmail(username: string) {
  // Supabase Auth uses email/password. We map usernames to an internal alias.
  // Disable email confirmation in Supabase for this MVP.
  const normalized = username.trim().toLowerCase();
  return `${normalized}@users.mavora.app`;
}

export async function register(username: string, password: string) {
  if (!supabase) throw new Error("Сначала подключи Supabase в файле .env");
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    throw new Error("Имя: 3–20 символов, только латиница, цифры и _");
  }
  if (password.length < 8) throw new Error("Пароль должен быть не короче 8 символов");
  const { data, error } = await supabase.auth.signUp({
    email: usernameEmail(username),
    password,
    options: { data: { username: username.trim() } }
  });
  if (error) throw error;
  if (!data.session) {
    throw new Error("Аккаунт создан. Если вход не выполнен автоматически, отключи Email confirmations в Supabase → Authentication → Providers → Email.");
  }
  return data;
}

export async function login(username: string, password: string) {
  if (!supabase) throw new Error("Сначала подключи Supabase в файле .env");
  const { data, error } = await supabase.auth.signInWithPassword({
    email: usernameEmail(username),
    password
  });
  if (error) throw error;
  return data;
}

export async function saveProject(project: any, userId: string) {
  if (!supabase) {
    localStorage.setItem("mavora-project", JSON.stringify(project));
    return;
  }
  const { error } = await supabase.from("projects").upsert({
    id: project.id,
    owner_id: userId,
    title: project.title,
    data: project,
    updated_at: new Date().toISOString()
  });
  if (error) throw error;
}

export async function loadProjects(userId: string) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("projects")
    .select("id,title,data,updated_at")
    .eq("owner_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function publishProject(project: any, userId: string) {
  if (!supabase) throw new Error("Для публикации подключи Supabase");
  const { error } = await supabase.from("projects").upsert({
    id: project.id,
    owner_id: userId,
    title: project.title,
    data: project,
    is_published: true,
    updated_at: new Date().toISOString()
  });
  if (error) throw error;
}