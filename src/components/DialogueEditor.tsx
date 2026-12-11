import { useMemo, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { DialogueAction, DialogueNode, DialogueTree } from "../game/types";
import { newDialogue, uid } from "../game/defaults";

const ACTION_LABELS: Record<DialogueAction["type"], string> = {
  message: "Сообщение",
  counter: "Счётчик",
  setVariable: "Переменная",
  startDialogue: "Начать диалог",
  close: "Закрыть диалог",
  sound: "Звук",
  endGame: "Завершить игру"
};

export function DialogueEditor({
  dialogue,
  npcName,
  onSave,
  onClose
}: {
  dialogue: DialogueTree | null;
  npcName: string;
  onSave: (dialogue: DialogueTree) => void;
  onClose: () => void;
}) {
  const [tree, setTree] = useState<DialogueTree>(() => {
    const base = dialogue ? JSON.parse(JSON.stringify(dialogue)) as DialogueTree : newDialogue(npcName);
    if (!base.nodes[base.start]) base.start = Object.keys(base.nodes)[0] ?? "start";
    return base;
  });
  const nodeIds = useMemo(() => Object.keys(tree.nodes), [tree]);
  const [selectedId, setSelectedId] = useState(tree.start);
  const node = tree.nodes[selectedId] ?? tree.nodes[tree.start];

  const updateNode = (patch: Partial<DialogueNode>) => {
    setTree((current) => ({
      ...current,
      nodes: {
        ...current.nodes,
        [selectedId]: { ...current.nodes[selectedId], ...patch }
      }
    }));
  };

  const addNode = () => {
    const id = `node-${nodeIds.length + 1}-${uid().slice(0, 4)}`;
    const created: DialogueNode = {
      id,
      speaker: npcName,
      text: "Новая реплика",
      options: [{ id: uid(), label: "Далее", next: null, actions: [{ type: "close" }] }]
    };
    setTree((current) => ({ ...current, nodes: { ...current.nodes, [id]: created } }));
    setSelectedId(id);
  };

  const removeNode = (id: string) => {
    if (nodeIds.length <= 1) return;
    setTree((current) => {
      const nodes = { ...current.nodes };
      delete nodes[id];
      const nextIds = Object.keys(nodes);
      const nextStart = current.start === id ? nextIds[0] : current.start;
      return { ...current, nodes, start: nextStart };
    });
    setSelectedId((current) => (current === id ? Object.keys(tree.nodes).find((key) => key !== id) ?? "start" : current));
  };

  const updateOption = (optionId: string, patch: Partial<DialogueNode["options"][number]>) => {
    if (!node) return;
    updateNode({ options: node.options.map((option) => (option.id === optionId ? { ...option, ...patch } : option)) });
  };

  const updateAction = (optionId: string, index: number, patch: Partial<DialogueAction>) => {
    if (!node) return;
    const option = node.options.find((item) => item.id === optionId);
    if (!option) return;
    const actions = option.actions.map((action, actionIndex) => (actionIndex === index ? { ...action, ...patch } : action));
    updateOption(optionId, { actions });
  };

  const addAction = (optionId: string) => {
    if (!node) return;
    const option = node.options.find((item) => item.id === optionId);
    if (!option) return;
    updateOption(optionId, { actions: [...option.actions, { type: "message", value: "Сообщение" }] });
  };

  const removeAction = (optionId: string, index: number) => {
    if (!node) return;
    const option = node.options.find((item) => item.id === optionId);
    if (!option) return;
    updateOption(optionId, { actions: option.actions.filter((_, actionIndex) => actionIndex !== index) });
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="dialogue-editor" onMouseDown={(event) => event.stopPropagation()}>
        <button className="icon-btn close-modal" onClick={onClose}><X size={18} /></button>
        <span className="eyebrow">GOLDBOX DIALOGUE</span>
        <h2>Диалог · {npcName}</h2>
        <div className="dialogue-layout">
          <aside className="dialogue-nodes">
            <div className="dialogue-nodes-head">
              <span>Реплики</span>
              <button type="button" className="mini-icon" onClick={addNode} title="Добавить реплику"><Plus size={13} /></button>
            </div>
            {nodeIds.map((id) => (
              <div key={id} className={id === selectedId ? "dialogue-node active" : "dialogue-node"}>
                <button type="button" onClick={() => setSelectedId(id)}>
                  <b>{tree.nodes[id].text.slice(0, 26) || "Без текста"}</b>
                  <span>{tree.nodes[id].options.length} ответ(ов){tree.start === id ? " · старт" : ""}</span>
                </button>
                <button
                  type="button"
                  className="mini-icon"
                  title="Сделать стартовой"
                  onClick={() => setTree((current) => ({ ...current, start: id }))}
                >
                  ★
                </button>
                <button type="button" className="mini-icon" title="Удалить" onClick={() => removeNode(id)} disabled={nodeIds.length <= 1}>
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </aside>
          <div className="dialogue-main">
            {node ? (
              <>
                <label>Имя NPC
                  <input value={node.speaker ?? npcName} onChange={(event) => updateNode({ speaker: event.target.value })} />
                </label>
                <label>Текст реплики
                  <textarea rows={3} value={node.text} onChange={(event) => updateNode({ text: event.target.value })} />
                </label>
                <div className="dialogue-options-head">
                  <span>Варианты ответа</span>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() =>
                      updateNode({
                        options: [...node.options, { id: uid(), label: "Новый ответ", next: null, actions: [{ type: "close" }] }]
                      })
                    }
                  >
                    <Plus size={12} /> Ответ
                  </button>
                </div>
                {node.options.map((option) => (
                  <div className="dialogue-option" key={option.id}>
                    <div className="dialogue-option-row">
                      <input value={option.label} onChange={(event) => updateOption(option.id, { label: event.target.value })} />
                      <select value={option.next ?? ""} onChange={(event) => updateOption(option.id, { next: event.target.value || null })}>
                        <option value="">Закрыть после ответа</option>
                        {nodeIds.map((id) => (
                          <option key={id} value={id}>{tree.nodes[id].text.slice(0, 30) || id}</option>
                        ))}
                      </select>
                      <button type="button" className="mini-icon" onClick={() => updateNode({ options: node.options.filter((item) => item.id !== option.id) })}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                    {option.actions.map((action, index) => (
                      <div className="dialogue-action" key={index}>
                        <select
                          value={action.type}
                          onChange={(event) => updateAction(option.id, index, { type: event.target.value as DialogueAction["type"] })}
                        >
                          {Object.entries(ACTION_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </select>
                        {(action.type === "message" || action.type === "setVariable") && (
                          <input
                            placeholder={action.type === "message" ? "Текст сообщения" : "Значение"}
                            value={String(action.value ?? "")}
                            onChange={(event) => updateAction(option.id, index, { value: event.target.value })}
                          />
                        )}
                        {(action.type === "counter" || action.type === "setVariable" || action.type === "startDialogue") && (
                          <input
                            placeholder={action.type === "startDialogue" ? "id диалога" : "Имя"}
                            value={action.name ?? ""}
                            onChange={(event) => updateAction(option.id, index, { name: event.target.value })}
                          />
                        )}
                        {action.type === "counter" && (
                          <input
                            type="number"
                            value={action.delta ?? 1}
                            onChange={(event) => updateAction(option.id, index, { delta: Number(event.target.value) })}
                          />
                        )}
                        {action.type === "sound" && (
                          <select value={action.sound ?? "coin"} onChange={(event) => updateAction(option.id, index, { sound: event.target.value })}>
                            {["beep", "coin", "jump", "hit", "click", "win", "door", "step"].map((sound) => (
                              <option key={sound} value={sound}>{sound}</option>
                            ))}
                          </select>
                        )}
                        <button type="button" className="mini-icon" onClick={() => removeAction(option.id, index)}><Trash2 size={11} /></button>
                      </div>
                    ))}
                    <button type="button" className="text-btn" onClick={() => addAction(option.id)}>+ действие</button>
                  </div>
                ))}
              </>
            ) : (
              <p className="empty-note">Выбери реплику.</p>
            )}
          </div>
        </div>
        <div className="dialogue-footer">
          <button type="button" className="secondary-btn" onClick={onClose}>Отмена</button>
          <button type="button" className="primary-btn" onClick={() => onSave(tree)}>Сохранить диалог</button>
        </div>
      </section>
    </div>
  );
}
