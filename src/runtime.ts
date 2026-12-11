import type { SceneObject, SceneObjectType } from "./game/types";

export type RuntimeLanguage = "javascript" | "lua";

export type RuntimeCommand =
  | { type: "move"; id: string; dx: number; dy: number; dz: number }
  | { type: "rotate"; id: string; axis: 0 | 1 | 2; radians: number }
  | { type: "scale"; id: string; factor: number }
  | { type: "setColor"; id: string; color: string }
  | {
      type: "create";
      id: string;
      objectType: SceneObjectType;
      name?: string;
      position?: [number, number, number];
      color?: string;
      scale?: [number, number, number];
      requestId: number;
    }
  | { type: "remove"; id: string }
  | { type: "log"; message: string };

export interface RuntimeCallbacks {
  onCommand: (command: RuntimeCommand) => void;
  onFinish?: (error?: string) => void;
}

export interface RunOptions {
  language: RuntimeLanguage;
  code: string;
  objects: SceneObject[];
  selectedId: string;
  callbacks: RuntimeCallbacks;
}

export interface RunHandle {
  stop: () => void;
}

const WORKER_TIMEOUT_MS = 5000;

function buildWorkerSource(): string {
  return `
    let requestCounter = 0;
    let objects = [];
    let selectedId = "";

    function respond(command) { self.postMessage({ kind: "command", command }); }
    function findObject(name) {
      return objects.find(function (o) { return o.name === name || o.id === name; }) || null;
    }

    function makeTarget(obj) {
      if (!obj) return null;
      return {
        id: obj.id,
        get name() { return obj.name; },
        get position() { return [obj.position[0], obj.position[1], obj.position[2]]; },
        get color() { return obj.color; },
        move: function (dx, dy, dz) {
          dx = Number(dx) || 0; dy = Number(dy) || 0; dz = Number(dz) || 0;
          obj.position = [obj.position[0] + dx, obj.position[1] + dy, obj.position[2] + dz];
          respond({ type: "move", id: obj.id, dx: dx, dy: dy, dz: dz });
        },
        rotate: function (axis, degrees) {
          var idx = (axis === "x" || axis === 0) ? 0 : (axis === "z" || axis === 2) ? 2 : 1;
          var rad = (Number(degrees) || 0) * Math.PI / 180;
          respond({ type: "rotate", id: obj.id, axis: idx, radians: rad });
        },
        scale: function (factor) { respond({ type: "scale", id: obj.id, factor: Number(factor) || 1 }); },
        setColor: function (color) { obj.color = String(color); respond({ type: "setColor", id: obj.id, color: String(color) }); },
        remove: function () {
          objects = objects.filter(function (o) { return o.id !== obj.id; });
          respond({ type: "remove", id: obj.id });
        }
      };
    }

    var goldbox = {
      get selected() { return makeTarget(findObject(selectedId)); },
      get objects() { return objects.map(makeTarget); },
      find: function (name) { return makeTarget(findObject(name)); },
      log: function (message) { respond({ type: "log", message: String(message) }); },
      create: function (type, options) {
        type = type || "box"; options = options || {};
        var id = "obj-" + (++requestCounter) + "-" + Date.now().toString(36);
        var obj = {
          id: id,
          type: type,
          name: options.name || (type + " " + requestCounter),
          position: options.position || [0, 0.5, 0],
          rotation: [0, 0, 0],
          scale: options.scale || [1, 1, 1],
          color: options.color || "#b58b3c"
        };
        objects.push(obj);
        respond({
          type: "create", id: id, objectType: type, name: obj.name,
          position: obj.position, color: obj.color, scale: obj.scale, requestId: requestCounter
        });
        return makeTarget(obj);
      }
    };

    self.onmessage = function (event) {
      var data = event.data;
      if (data.kind === "init") { objects = data.objects; selectedId = data.selectedId; return; }
      if (data.kind === "run") {
        try {
          var sandbox = {
            goldbox: goldbox,
            console: { log: function () { respond({ type: "log", message: Array.prototype.map.call(arguments, String).join(" ") }); } }
          };
          var keys = Object.keys(sandbox);
          var values = keys.map(function (k) { return sandbox[k]; });
          var fn = new Function.apply(null, keys.concat(['"use strict";\\n' + data.code]));
          var result = fn.apply(null, values);
          if (result && typeof result.then === "function") {
            result.then(function () { self.postMessage({ kind: "finish" }); }, function (err) { self.postMessage({ kind: "finish", error: String(err && err.message || err) }); });
          } else { self.postMessage({ kind: "finish" }); }
        } catch (err) { self.postMessage({ kind: "finish", error: String(err && err.message || err) }); }
      }
    };
  `;
}

function createWorker(): Worker {
  const blob = new Blob([buildWorkerSource()], { type: "application/javascript" });
  const url = URL.createObjectURL(blob);
  const worker = new Worker(url);
  worker.addEventListener("message", () => URL.revokeObjectURL(url), { once: true });
  return worker;
}

export function runJavaScript(options: RunOptions): RunHandle {
  const { code, objects, selectedId, callbacks } = options;
  const worker = createWorker();
  let finished = false;
  let timeoutId: number | undefined;

  const finish = (error?: string) => {
    if (finished) return;
    finished = true;
    if (timeoutId) window.clearTimeout(timeoutId);
    callbacks.onFinish?.(error);
    worker.terminate();
  };

  worker.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.kind === "command") callbacks.onCommand(data.command as RuntimeCommand);
    else if (data.kind === "finish") finish(data.error);
  });
  worker.addEventListener("error", (event) => finish(event.message || "Worker error"));

  worker.postMessage({ kind: "init", objects, selectedId });
  worker.postMessage({ kind: "run", code });

  timeoutId = window.setTimeout(() => finish("Скрипт выполнялся слишком долго и был остановлен"), WORKER_TIMEOUT_MS);

  return { stop: () => finish("Скрипт остановлен пользователем") };
}

export async function runLua(options: RunOptions): Promise<RunHandle> {
  const { code, objects, selectedId, callbacks } = options;
  const fengari = (await import("fengari")) as typeof import("fengari");
  const { lua, lauxlib, lualib, to_luastring, to_jsstring } = fengari;

  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);

  const runtimeObjects: SceneObject[] = objects.map((object) => ({ ...object }));
  const emit = (command: RuntimeCommand) => callbacks.onCommand(command);
  let requestCounter = 0;

  lua.lua_pushcfunction(L, (state: any) => {
    const count = lua.lua_gettop(state);
    const parts: string[] = [];
    for (let index = 1; index <= count; index++) {
      const str = lua.lua_tostring(state, index);
      parts.push(str ? to_jsstring(str) : "");
    }
    emit({ type: "log", message: parts.join(" ") });
    return 0;
  });
  lua.lua_setglobal(L, to_luastring("print"));

  const pushTarget = (state: any, target: SceneObject) => {
    lua.lua_newtable(state);
    lua.lua_pushstring(state, to_luastring(target.id)); lua.lua_setfield(state, -2, to_luastring("id"));
    lua.lua_pushstring(state, to_luastring(target.name)); lua.lua_setfield(state, -2, to_luastring("name"));
    lua.lua_pushstring(state, to_luastring(target.color)); lua.lua_setfield(state, -2, to_luastring("color"));
    lua.lua_pushcfunction(state, (s: any) => {
      const dx = lua.lua_tonumber(s, 1) || 0;
      const dy = lua.lua_tonumber(s, 2) || 0;
      const dz = lua.lua_tonumber(s, 3) || 0;
      target.position = [target.position[0] + dx, target.position[1] + dy, target.position[2] + dz];
      emit({ type: "move", id: target.id, dx, dy, dz });
      return 0;
    });
    lua.lua_setfield(state, -2, to_luastring("move"));
    lua.lua_pushcfunction(state, (s: any) => {
      const axis = Math.max(0, Math.min(2, Math.round(lua.lua_tonumber(s, 1) || 0))) as 0 | 1 | 2;
      emit({ type: "rotate", id: target.id, axis, radians: ((lua.lua_tonumber(s, 2) || 0) * Math.PI) / 180 });
      return 0;
    });
    lua.lua_setfield(state, -2, to_luastring("rotate"));
    lua.lua_pushcfunction(state, (s: any) => {
      const factor = lua.lua_tonumber(s, 1) || 1;
      target.scale = target.scale.map((value) => value * factor) as [number, number, number];
      emit({ type: "scale", id: target.id, factor });
      return 0;
    });
    lua.lua_setfield(state, -2, to_luastring("scale"));
    lua.lua_pushcfunction(state, (s: any) => {
      const color = lua.lua_tostring(s, 1);
      if (color) {
        target.color = to_jsstring(color);
        emit({ type: "setColor", id: target.id, color: target.color });
      }
      return 0;
    });
    lua.lua_setfield(state, -2, to_luastring("setColor"));
    lua.lua_pushcfunction(state, () => {
      const index = runtimeObjects.findIndex((object) => object.id === target.id);
      if (index >= 0) runtimeObjects.splice(index, 1);
      emit({ type: "remove", id: target.id });
      return 0;
    });
    lua.lua_setfield(state, -2, to_luastring("remove"));
  };

  lua.lua_newtable(L);

  lua.lua_pushcfunction(L, (state: any) => {
    const name = lua.lua_tostring(state, 1);
    const target = name ? runtimeObjects.find((object) => object.name === to_jsstring(name) || object.id === to_jsstring(name)) : null;
    if (!target) { lua.lua_pushnil(state); return 1; }
    pushTarget(state, target);
    return 1;
  });
  lua.lua_setfield(L, -2, to_luastring("find"));

  lua.lua_pushcfunction(L, (state: any) => {
    const message = lua.lua_tostring(state, 1);
    if (message) emit({ type: "log", message: to_jsstring(message) });
    return 0;
  });
  lua.lua_setfield(L, -2, to_luastring("log"));

  lua.lua_pushcfunction(L, (state: any) => {
    const typeRaw = lua.lua_tostring(state, 1);
    const nameRaw = lua.lua_tostring(state, 2);
    const type = (typeRaw ? to_jsstring(typeRaw) : "box") as SceneObjectType;
    const id = `obj-lua-${++requestCounter}`;
    const name = nameRaw ? to_jsstring(nameRaw) : `${type} ${requestCounter}`;
    const target: SceneObject = {
      id,
      type,
      name,
      position: [lua.lua_tonumber(state, 3) || 0, lua.lua_tonumber(state, 4) || 0.5, lua.lua_tonumber(state, 5) || 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      color: "#b58b3c"
    };
    runtimeObjects.push(target);
    emit({
      type: "create",
      id,
      objectType: type,
      name,
      position: target.position,
      color: target.color,
      scale: target.scale,
      requestId: requestCounter
    });
    pushTarget(state, target);
    return 1;
  });
  lua.lua_setfield(L, -2, to_luastring("create"));

  lua.lua_setglobal(L, to_luastring("goldbox"));

  for (const name of ["os", "io", "dofile", "loadfile", "require", "package"]) {
    lua.lua_pushnil(L);
    lua.lua_setglobal(L, to_luastring(name));
  }

  const status = lauxlib.luaL_loadstring(L, to_luastring(code));
  let finishError: string | undefined;
  if (status !== lua.LUA_OK) {
    finishError = to_jsstring(lua.lua_tostring(L, -1) || "Syntax error");
  } else {
    const callStatus = lua.lua_pcall(L, 0, 0, 0);
    if (callStatus !== lua.LUA_OK) {
      finishError = to_jsstring(lua.lua_tostring(L, -1) || "Runtime error");
    }
  }
  callbacks.onFinish?.(finishError);
  return { stop: () => {} };
}
