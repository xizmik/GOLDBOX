import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null =
  url && key && !url.includes("YOUR_PROJECT")
    ? createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      })
    : null;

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
    options: { emailRedirectTo: undefined }
  });
  if (error) throw error;
  return { ...data, email: normalizedEmail };
}

export async function verifySignupCode(email: string, token: string) {
  if (!supabase) throw new Error("Сначала подключи Supabase в файле .env");
  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: token.trim(),
    type: "signup"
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