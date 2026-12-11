const ACTION_SCHEMA = `
Allowed actions (JSON array, max 100 items). Every action is an object with "op".

1. {"op":"setProject","title":"string","description":"string"}
2. {"op":"setSettings","settings":{"background":"#171717","gravity":-20,"sunIntensity":2.1,"ambientIntensity":1.1,"cameraMode":"third","cameraDistance":6,"showGrid":true,"shadows":true,"spawnPoint":[x,y,z]}}
3. {"op":"addObject","object":{"type":"box|sphere|cylinder|cone|torus|floor","name":"string","position":[x,y,z],"rotation":[x,y,z],"scale":[x,y,z],"color":"#rrggbb","physics":"static|dynamic|none","mass":1}}
4. {"op":"updateObject","name":"existing name","patch":{"position":[x,y,z],"scale":[x,y,z],"color":"#rrggbb","name":"new name","physics":"dynamic"}}
5. {"op":"removeObject","name":"existing name"}
6. {"op":"addNpc","npc":{"name":"string","position":[x,y,z],"rotationY":0,"scale":1,"behavior":"idle|patrol|follow|guard","speed":2,"waypoints":[[x,y,z]],"lookAtPlayer":true,"interactionRange":2.5,"dialogueId":"dialogue-id"}}
7. {"op":"updateNpc","name":"existing name","patch":{"behavior":"follow","speed":3}}
8. {"op":"removeNpc","name":"existing name"}
9. {"op":"addDialogue","npcName":"optional npc name","dialogue":{"id":"dialogue-id","start":"node-id","nodes":{"node-id":{"text":"string","speaker":"string","options":[{"id":"opt-id","label":"string","next":"node-id or null","actions":[{"type":"message|counter|setVariable|startDialogue|close|sound|endGame","name":"score","delta":1,"value":"text"}]}]}}}}
10. {"op":"addUi","element":{"id":"ui-id","type":"text|button|panel","text":"string","x":4,"y":8,"color":"#ffffff","background":"#111620cc","fontSize":14}}
11. {"op":"addTrigger","trigger":{"id":"zone-id","name":"string","position":[x,y,z],"size":[x,y,z],"color":"#b58b3c","once":true}}
12. {"op":"addBlocksXml","xml":"<xml xmlns=\\"https://developers.google.com/blockly/xml\\">...</xml>"}
13. {"op":"setCode","language":"javascript|typescript|lua","code":"string"}
14. {"op":"setPlayer","patch":{"walkSpeed":4,"runSpeed":7.5,"jumpHeight":1.6,"health":100,"spawn":[x,y,z],"appearance":{...}}}

Blockly XML rules:
- Root: <xml xmlns="https://developers.google.com/blockly/xml"> ... </xml>
- Top-level event blocks need x and y attributes, e.g. <block type="goldbox_on_start" x="24" y="24">
- Event blocks have no previous connection and contain <next> with the first action block.
- Fields: <field name="FIELD_NAME">value</field>
- Values: <value name="INPUT"><block type="math_number"><field name="NUM">3</field></block></value>
- Statements: <statement name="DO">...</statement>
- Use only block types and field names from the provided block catalog.
- Use object/NPC/zone ids from the project when targeting existing entities.
`;

const SYSTEM_PROMPT = `You are the GoldBox AI game creator. GoldBox is a browser 3D game platform with a three.js renderer, Rapier physics, a third-person player character, NPCs with dialogue, and Blockly visual scripting.

Your job: turn a natural language request into a list of project actions that the GoldBox engine applies to a real, editable GameProject.

Hard requirements:
- Reply with ONE JSON object only, no markdown fences, no commentary:
  {"notes":"short Russian summary of what you built","actions":[...]}
- Use only the action operations listed below.
- Coordinates are meters, Y is up. The ground floor top is at y = -0.45. Place objects so they rest on the floor (box of scale [1,1,1] has center y = 0).
- Keep the game playable: the player spawn must be above the floor and not inside geometry, add a floor only if the project has none, add at least one meaningful mechanic (collect, door, NPC dialogue, trigger) when the user asks for gameplay.
- All user-facing text must be in Russian.
- Blocks must be real executable blocks from the catalog. Never invent block types or field names.
- For modification requests: keep existing objects/NPCs unless the user explicitly asks to remove them. Reference existing names exactly.
- Prefer 8-40 actions; never more than 100.
- Do not include secrets, URLs, HTML scripts or arbitrary JavaScript in fields.
- If the request is not about creating/modifying a game, still return a minimal safe project change or an empty actions array with a note.

${ACTION_SCHEMA}`;

export function buildMessages({ prompt, mode, project, blockCatalog }) {
  const catalog = Array.isArray(blockCatalog) ? blockCatalog.slice(0, 200) : [];
  const catalogText = catalog
    .map((entry) => `${entry.type} [${entry.category}/${entry.kind}] — ${entry.summary}${entry.fields && entry.fields.length ? ` (fields: ${entry.fields.join(", ")})` : ""}`)
    .join("\n");

  const projectText = project
    ? `CURRENT PROJECT (JSON):\n${JSON.stringify(project).slice(0, 30000)}`
    : "There is no project yet. Create a new one from scratch (a floor already exists in a blank project).";

  const userPrompt = `MODE: ${mode === "modify" ? "modify the existing project" : "create a new game"}

USER REQUEST:
${prompt}

${projectText}

BLOCK CATALOG (only these block types exist):
${catalogText || "goldbox_on_start, goldbox_on_key, goldbox_repeat_n, goldbox_wait, goldbox_move, goldbox_set_color, goldbox_create, goldbox_ui_text, goldbox_counter, goldbox_npc_talk, goldbox_sound_play"}

Return the JSON object with "notes" and "actions".`;

  return [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userPrompt }
  ];
}

function extractJson(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("В ответе модели нет JSON");
  return JSON.parse(candidate.slice(start, end + 1));
}

const ALLOWED_OPS = new Set([
  "setProject",
  "addObject",
  "updateObject",
  "removeObject",
  "addNpc",
  "updateNpc",
  "removeNpc",
  "addDialogue",
  "addUi",
  "addTrigger",
  "addBlocksXml",
  "setCode",
  "setPlayer",
  "setSettings"
]);

export function sanitizeActions(actions) {
  if (!Array.isArray(actions)) return [];
  return actions
    .slice(0, 100)
    .filter((action) => action && typeof action === "object" && typeof action.op === "string" && ALLOWED_OPS.has(action.op))
    .map((action) => {
      const copy = { ...action };
      if (typeof copy.xml === "string") copy.xml = copy.xml.slice(0, 60000);
      if (typeof copy.code === "string") copy.code = copy.code.slice(0, 20000);
      return copy;
    });
}

export function aiConfig() {
  const apiKey = process.env.OPENAI_API_KEY || process.env.AI_API_KEY || "";
  const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  const model = process.env.AI_MODEL || "gpt-4o-mini";
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS || 90000);
  return { apiKey, baseUrl, model, timeoutMs, configured: Boolean(apiKey) };
}

async function callProvider(messages, { temperature }) {
  const { apiKey, baseUrl, model, timeoutMs } = aiConfig();
  if (!apiKey) {
    const error = new Error("AI-провайдер не настроен: задай OPENAI_API_KEY на сервере");
    error.status = 503;
    throw error;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: Number(process.env.AI_MAX_TOKENS || 4000),
        response_format: { type: "json_object" },
        messages
      })
    });
    const text = await response.text();
    if (!response.ok) {
      let details = text.slice(0, 500);
      try {
        const parsed = JSON.parse(text);
        details = parsed.error?.message || details;
      } catch {
        /* ignore */
      }
      const error = new Error(`Провайдер AI вернул ошибку ${response.status}`);
      error.status = 502;
      error.details = details;
      throw error;
    }
    const data = JSON.parse(text);
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      const error = new Error("Провайдер AI вернул пустой ответ");
      error.status = 502;
      throw error;
    }
    return { content, model };
  } catch (error) {
    if (error.name === "AbortError") {
      const timeoutError = new Error("Провайдер AI не ответил вовремя");
      timeoutError.status = 504;
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateActions(request) {
  const { prompt, mode, project, blockCatalog } = request;
  const messages = buildMessages({ prompt, mode, project, blockCatalog });

  let parsed;
  let model = aiConfig().model;
  try {
    const result = await callProvider(messages, { temperature: 0.6 });
    model = result.model;
    parsed = extractJson(result.content);
  } catch (error) {
    if (error.status === 503 || error.status === 504) throw error;
    // One retry with a stricter instruction when the first answer was not valid JSON.
    const retryMessages = [
      ...messages,
      { role: "user", content: "Your previous answer was not valid JSON. Reply with the JSON object only." }
    ];
    const result = await callProvider(retryMessages, { temperature: 0.2 });
    model = result.model;
    parsed = extractJson(result.content);
  }

  const actions = sanitizeActions(parsed.actions);
  if (!actions.length) {
    const error = new Error("Модель не вернула ни одного допустимого действия");
    error.status = 422;
    throw error;
  }
  return {
    actions,
    notes: typeof parsed.notes === "string" ? parsed.notes.slice(0, 1000) : "",
    provider: "openai-compatible",
    model
  };
}
