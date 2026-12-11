import http from "node:http";
import { promises as fs, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { aiConfig, generateActions } from "./ai.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const PORT = Number(process.env.PORT || 8787);

function loadEnvFile(file) {
  if (!existsSync(file)) return;
  const content = readFileSync(file, "utf8");
  for (const rawLine of content.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const index = line.indexOf("=");
    if (index === -1) continue;
    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile(path.join(rootDir, ".env"));
loadEnvFile(path.join(rootDir, ".env.local"));

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8"
};

const rateBuckets = new Map();
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;

function rateLimit(ip) {
  const now = Date.now();
  const bucket = rateBuckets.get(ip) ?? [];
  const fresh = bucket.filter((timestamp) => now - timestamp < RATE_WINDOW_MS);
  if (fresh.length >= RATE_LIMIT) {
    rateBuckets.set(ip, fresh);
    return false;
  }
  fresh.push(now);
  rateBuckets.set(ip, fresh);
  if (rateBuckets.size > 5000) {
    for (const [key, value] of rateBuckets) {
      if (!value.some((timestamp) => now - timestamp < RATE_WINDOW_MS)) rateBuckets.delete(key);
    }
  }
  return true;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
  });
  res.end(body);
}

function readBody(req, limit = 512 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error("Слишком большой запрос"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function verifyAuth(req) {
  if (process.env.REQUIRE_AI_AUTH !== "true") return { required: false, ok: true };
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return { required: false, ok: true };
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return { required: true, ok: false };
  try {
    const response = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/user`, {
      headers: { apikey: key, Authorization: `Bearer ${token}` }
    });
    return { required: true, ok: response.ok };
  } catch {
    return { required: true, ok: false };
  }
}

async function serveStatic(req, res, pathname) {
  if (!existsSync(distDir)) {
    sendJson(res, 404, { error: "Сборка не найдена. Выполни `npm run build`." });
    return;
  }
  const safePath = path.normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  let filePath = path.join(distDir, safePath);
  if (!filePath.startsWith(distDir)) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }
  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) filePath = path.join(filePath, "index.html");
  } catch {
    filePath = path.join(distDir, "index.html");
  }
  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=31536000, immutable"
    });
    res.end(data);
  } catch {
    sendJson(res, 404, { error: "Not found" });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
    });
    res.end();
    return;
  }

  if (pathname === "/api/health") {
    const config = aiConfig();
    sendJson(res, 200, {
      ok: true,
      aiConfigured: config.configured,
      provider: "openai-compatible",
      model: config.model,
      message: config.configured ? undefined : "Добавь OPENAI_API_KEY (или AI_API_KEY) в .env на сервере"
    });
    return;
  }

  if (pathname === "/api/ai/generate") {
    if (req.method !== "POST") {
      sendJson(res, 405, { error: "Метод не поддерживается" });
      return;
    }
    const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown").toString().split(",")[0].trim();
    if (!rateLimit(ip)) {
      sendJson(res, 429, { error: "Слишком много запросов к AI. Подожди минуту." });
      return;
    }
    const auth = await verifyAuth(req);
    if (auth.required && !auth.ok) {
      sendJson(res, 401, { error: "Нужна авторизация GoldBox для использования AI" });
      return;
    }
    try {
      const raw = await readBody(req);
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        sendJson(res, 400, { error: "Некорректный JSON" });
        return;
      }
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (prompt.length < 6 || prompt.length > 4000) {
        sendJson(res, 400, { error: "Описание должно быть от 6 до 4000 символов" });
        return;
      }
      const mode = body.mode === "modify" ? "modify" : "create";
      const project = body.project && typeof body.project === "object" ? body.project : null;
      if (mode === "modify" && !project) {
        sendJson(res, 400, { error: "Для изменения нужен текущий проект" });
        return;
      }
      const blockCatalog = Array.isArray(body.blockCatalog) ? body.blockCatalog : [];
      const result = await generateActions({ prompt, mode, project, blockCatalog });
      sendJson(res, 200, result);
    } catch (error) {
      const status = error.status || 500;
      sendJson(res, status, {
        error: error.message || "Ошибка генерации",
        details: error.details
      });
    }
    return;
  }

  if (pathname.startsWith("/api/")) {
    sendJson(res, 404, { error: "API не найден" });
    return;
  }

  if (req.method === "GET" || req.method === "HEAD") {
    await serveStatic(req, res, pathname);
    return;
  }

  sendJson(res, 405, { error: "Метод не поддерживается" });
});

server.listen(PORT, "0.0.0.0", () => {
  const config = aiConfig();
  console.log(`GoldBox server: http://localhost:${PORT}`);
  console.log(`AI provider: ${config.configured ? `настроен (${config.model})` : "не настроен (добавь OPENAI_API_KEY в .env)"}`);
});
