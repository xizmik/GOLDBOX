import { describe, expect, it } from "vitest";
import * as Blockly from "blockly";
import "blockly/blocks";
import { loadBlocksXml, registerGoldboxBlocks } from "../src/blocks";
import { BlockProgram, type GameHost, type PlayerRuntimeApi, type RuntimeObjectInfo } from "../src/game/blockInterpreter";
import type { SceneObjectType, Vec3 } from "../src/game/types";

interface FakeState {
  moves: { id: string; delta: Vec3 }[];
  counters: Record<string, number>;
  ui: Record<string, string>;
  sounds: string[];
  playerMoves: Vec3[];
  jumps: number;
  npcTalks: { npc: string; dialogue?: string }[];
  created: string[];
  logs: string[];
}

function makeHost(state: FakeState, workspace: Blockly.Workspace, objects: RuntimeObjectInfo[]): GameHost {
  const player: PlayerRuntimeApi = {
    getPosition: () => [0, 0, 0],
    setPosition: () => undefined,
    move: (delta) => state.playerMoves.push(delta),
    jump: () => { state.jumps += 1; },
    setSpeed: () => undefined,
    face: () => undefined,
    getHealth: () => 100,
    setHealth: () => undefined,
    addHealth: () => undefined,
    getState: () => ({ onGround: true, moving: false, running: false, speed: 4 }),
    respawn: () => undefined
  };
  return {
    workspace,
    getObjects: () => objects,
    getSelectedId: () => objects[0]?.id ?? null,
    resolveTargets: (target) => target === "all" ? objects : objects.filter((object) => object.id === target || object.name === target),
    getPlayer: () => player,
    getNpc: (name) => ({
      id: "npc1",
      name,
      moveTo: () => undefined,
      setRoute: () => undefined,
      setBehavior: () => undefined,
      talk: (dialogueId) => state.npcTalks.push({ npc: name, dialogue: dialogueId }),
      animate: () => undefined,
      lookAtPlayer: () => undefined,
      setSpeed: () => undefined
    }),
    getNpcs: () => [],
    startDialogue: (npc, dialogueId) => state.npcTalks.push({ npc, dialogue: dialogueId }),
    getLastAnswer: () => "да",
    isTouching: () => true,
    moveObject: (id, delta) => state.moves.push({ id, delta }),
    rotateObject: () => undefined,
    scaleObject: () => undefined,
    setObjectColor: () => undefined,
    setObjectProperty: () => undefined,
    createObject: (options) => { state.created.push(options.name); return "new-id"; },
    removeObject: () => undefined,
    setObjectPhysics: () => undefined,
    setObjectVisible: () => undefined,
    applyForce: () => undefined,
    setObjectMass: () => undefined,
    getObjectVelocity: () => [0, 0, 0],
    setGravity: () => undefined,
    uiSetText: (id, text) => { state.ui[id] = text; },
    uiCreateButton: (id, text) => { state.ui[id] = text; },
    uiSetVisible: () => undefined,
    uiRemove: () => undefined,
    updateCounter: (name, value) => { state.counters[name] = value; },
    playSound: (name) => state.sounds.push(name),
    playMusic: () => undefined,
    stopMusic: () => undefined,
    setVolume: () => undefined,
    log: (message) => state.logs.push(message),
    emitMessage: () => undefined,
    emitVariableChange: () => undefined
  };
}

function buildWorkspace(xml: string) {
  registerGoldboxBlocks();
  const workspace = new Blockly.Workspace();
  loadBlocksXml(xml, workspace);
  return workspace;
}

const object = (id: string, name: string, type: SceneObjectType = "box"): RuntimeObjectInfo => ({
  id,
  name,
  type,
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  color: "#b58b3c"
});

describe("BlockProgram", () => {
  it("executes on_start actions against the real host", async () => {
    const state: FakeState = { moves: [], counters: {}, ui: {}, sounds: [], playerMoves: [], jumps: 0, npcTalks: [], created: [], logs: [] };
    const workspace = buildWorkspace(`
      <xml xmlns="https://developers.google.com/blockly/xml">
        <block type="goldbox_on_start" x="20" y="20">
          <next>
            <block type="goldbox_move">
              <field name="TARGET">obj1</field>
              <field name="DX">2</field><field name="DY">0</field><field name="DZ">-1</field>
              <next><block type="goldbox_counter"><field name="NAME">score</field><field name="DELTA">5</field>
                <next><block type="goldbox_ui_text"><field name="ID">hud</field><field name="TEXT">Привет</field><field name="X">4</field><field name="Y">8</field>
                  <next><block type="goldbox_sound_play"><field name="SOUND">coin</field><field name="VOLUME">0.5</field></block></next>
                </block></next>
              </block></next>
            </block>
          </next>
        </block>
      </xml>`);
    const host = makeHost(state, workspace, [object("obj1", "Cube")]);
    const program = new BlockProgram(host, workspace);
    await program.start();
    expect(state.moves).toEqual([{ id: "obj1", delta: [2, 0, -1] }]);
    expect(state.counters.score).toBe(5);
    expect(state.ui.hud).toBe("Привет");
    expect(state.sounds).toEqual(["coin"]);
    workspace.dispose();
  });

  it("runs if/else and repeat/break loops", async () => {
    const state: FakeState = { moves: [], counters: {}, ui: {}, sounds: [], playerMoves: [], jumps: 0, npcTalks: [], created: [], logs: [] };
    const workspace = buildWorkspace(`
      <xml xmlns="https://developers.google.com/blockly/xml">
        <block type="goldbox_on_start" x="20" y="20">
          <next>
            <block type="controls_if">
              <mutation else="1"></mutation>
              <value name="IF0">
                <block type="logic_compare">
                  <field name="OP">EQ</field>
                  <value name="A"><block type="math_number"><field name="NUM">3</field></block></value>
                  <value name="B"><block type="math_number"><field name="NUM">3</field></block></value>
                </block>
              </value>
              <statement name="DO0">
                <block type="goldbox_counter"><field name="NAME">yes</field><field name="DELTA">1</field></block>
              </statement>
              <statement name="ELSE">
                <block type="goldbox_counter"><field name="NAME">no</field><field name="DELTA">1</field></block>
              </statement>
              <next>
                <block type="goldbox_repeat_n">
                  <field name="TIMES">5</field>
                  <statement name="DO">
                    <block type="goldbox_counter"><field name="NAME">loop</field><field name="DELTA">1</field>
                      <next><block type="goldbox_break"></block></next>
                    </block>
                  </statement>
                </block>
              </next>
            </block>
          </next>
        </block>
      </xml>`);
    const host = makeHost(state, workspace, [object("obj1", "Cube")]);
    const program = new BlockProgram(host, workspace);
    await program.start();
    expect(state.counters.yes).toBe(1);
    expect(state.counters.no).toBeUndefined();
    expect(state.counters.loop).toBe(1);
    workspace.dispose();
  });

  it("controls player, NPC and creates objects", async () => {
    const state: FakeState = { moves: [], counters: {}, ui: {}, sounds: [], playerMoves: [], jumps: 0, npcTalks: [], created: [], logs: [] };
    const workspace = buildWorkspace(`
      <xml xmlns="https://developers.google.com/blockly/xml">
        <block type="goldbox_on_start" x="20" y="20">
          <next>
            <block type="goldbox_player_move"><field name="DX">1</field><field name="DY">0</field><field name="DZ">0</field>
              <next><block type="goldbox_player_jump">
                <next><block type="goldbox_npc_talk"><field name="NPC">npc1</field><field name="DIALOGUE">dlg</field>
                  <next><block type="goldbox_create"><field name="SHAPE">sphere</field><field name="NAME">Мяч</field><field name="X">0</field><field name="Y">2</field><field name="Z">0</field><field name="PHYSICS">dynamic</field></block></next>
                </block></next>
              </block></next>
            </block>
          </next>
        </block>
      </xml>`);
    const host = makeHost(state, workspace, [object("obj1", "Cube")]);
    const program = new BlockProgram(host, workspace);
    await program.start();
    expect(state.playerMoves).toEqual([[1, 0, 0]]);
    expect(state.jumps).toBe(1);
    expect(state.npcTalks[0]).toEqual({ npc: "npc1", dialogue: "dlg" });
    expect(state.created).toEqual(["Мяч"]);
    workspace.dispose();
  });

  it("waits between actions and reacts to key events", async () => {
    const state: FakeState = { moves: [], counters: {}, ui: {}, sounds: [], playerMoves: [], jumps: 0, npcTalks: [], created: [], logs: [] };
    const workspace = buildWorkspace(`
      <xml xmlns="https://developers.google.com/blockly/xml">
        <block type="goldbox_on_key" x="20" y="20">
          <field name="KEY">w</field>
          <next><block type="goldbox_wait"><field name="SECONDS">0.2</field>
            <next><block type="goldbox_counter"><field name="NAME">pressed</field><field name="DELTA">1</field></block></next>
          </block></next>
        </block>
      </xml>`);
    const host = makeHost(state, workspace, [object("obj1", "Cube")]);
    const program = new BlockProgram(host, workspace);
    const started = Date.now();
    await program.triggerKey("w");
    expect(Date.now() - started).toBeGreaterThanOrEqual(100);
    expect(state.counters.pressed).toBe(1);
    await program.triggerKey("q");
    expect(state.counters.pressed).toBe(1);
    workspace.dispose();
  });

  it("dispatches area, message, button and collision events", async () => {
    const state: FakeState = { moves: [], counters: {}, ui: {}, sounds: [], playerMoves: [], jumps: 0, npcTalks: [], created: [], logs: [] };
    const workspace = buildWorkspace(`
      <xml xmlns="https://developers.google.com/blockly/xml">
        <block type="goldbox_on_area_enter" x="20" y="20">
          <field name="ZONE">zone-1</field>
          <next><block type="goldbox_counter"><field name="NAME">area</field><field name="DELTA">1</field></block></next>
        </block>
        <block type="goldbox_on_message" x="20" y="140">
          <field name="NAME">open</field>
          <next><block type="goldbox_counter"><field name="NAME">message</field><field name="DELTA">1</field></block></next>
        </block>
        <block type="goldbox_on_button" x="20" y="260">
          <field name="BUTTON">start</field>
          <next><block type="goldbox_counter"><field name="NAME">button</field><field name="DELTA">1</field></block></next>
        </block>
        <block type="goldbox_on_collision" x="20" y="380">
          <field name="TARGET">obj1</field>
          <next><block type="goldbox_counter"><field name="NAME">collision</field><field name="DELTA">1</field></block></next>
        </block>
      </xml>`);
    const host = makeHost(state, workspace, [object("obj1", "Cube")]);
    const program = new BlockProgram(host, workspace);
    await program.triggerArea("zone-1", true);
    await program.triggerMessage("open");
    await program.triggerButton("start");
    await program.triggerCollision("obj1");
    expect(state.counters).toMatchObject({ area: 1, message: 1, button: 1, collision: 1 });
    await program.triggerArea("other", true);
    await program.triggerMessage("other");
    await program.triggerButton("other");
    await program.triggerCollision("other");
    expect(state.counters).toMatchObject({ area: 1, message: 1, button: 1, collision: 1 });
    workspace.dispose();
  });

  it("fires variable change events when a counter changes", async () => {
    const state: FakeState = { moves: [], counters: {}, ui: {}, sounds: [], playerMoves: [], jumps: 0, npcTalks: [], created: [], logs: [] };
    const workspace = buildWorkspace(`
      <xml xmlns="https://developers.google.com/blockly/xml">
        <block type="goldbox_on_variable_change" x="20" y="20">
          <field name="VAR">score</field>
          <next><block type="goldbox_counter"><field name="NAME">changes</field><field name="DELTA">1</field></block></next>
        </block>
      </xml>`);
    const host = makeHost(state, workspace, [object("obj1", "Cube")]);
    const program = new BlockProgram(host, workspace);
    program.addCounter("score", 2);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(program.getCounters().score).toBe(2);
    expect(state.counters.score).toBe(2);
    expect(state.counters.changes).toBe(1);
    workspace.dispose();
  });
});
