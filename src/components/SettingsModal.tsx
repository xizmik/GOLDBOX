import { useEffect, useState } from "react";
import { Bot, Check, Cloud, Database, Download, HardDrive, Keyboard, LogOut, RotateCcw, X } from "lucide-react";
import type { AppSettings } from "../game/storage";
import { getAiStatus, type AiStatus } from "../ai/client";
import { isSupabaseConfigured } from "../backend";
import { exportProjectFile } from "../game/storage";
import type { GameProject } from "../game/types";

export function SettingsModal({
  settings,
  onChange,
  user,
  onSignOut,
  onClose,
  project,
  onResetProject
}: {
  settings: AppSettings;
  onChange: (settings: AppSettings) => void;
  user: { email?: string; user_metadata?: { username?: string } } | null;
  onSignOut: () => void;
  onClose: () => void;
  project: GameProject;
  onResetProject: () => void;
}) {
  const [ai, setAi] = useState<AiStatus | null>(null);

  useEffect(() => {
    getAiStatus().then(setAi);
  }, []);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="settings-modal" onMouseDown={(event) => event.stopPropagation()}>
        <button className="icon-btn close-modal" onClick={onClose}><X size={18} /></button>
        <span className="eyebrow">GOLDBOX SETTINGS</span>
        <h2>Настройки</h2>

        <div className="settings-group">
          <h3><HardDrive size={14} /> Сохранение</h3>
          <label className="checkbox-row">
            <input type="checkbox" checked={settings.autosave} onChange={(event) => onChange({ ...settings, autosave: event.target.checked })} />
            Автосохранение черновика в браузере
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={settings.cloudAutosave} onChange={(event) => onChange({ ...settings, cloudAutosave: event.target.checked })} />
            Автосохранение в аккаунт (если выполнен вход)
          </label>
          <button className="secondary-btn" onClick={() => exportProjectFile(project)}><Download size={13} /> Экспортировать проект</button>
        </div>

        <div className="settings-group">
          <h3><Database size={14} /> Подключения</h3>
          <div className="settings-status">
            <span className={isSupabaseConfigured ? "status-pill ok" : "status-pill warn"}><Cloud size={12} /> Supabase: {isSupabaseConfigured ? "подключён" : "не настроен"}</span>
            <span className={ai?.configured ? "status-pill ok" : "status-pill warn"}><Bot size={12} /> AI: {ai?.configured ? ai.model : "не настроен"}</span>
          </div>
          <p className="muted-note">
            {isSupabaseConfigured
              ? "Аккаунты, облачные проекты и публикация работают через Supabase."
              : "Добавь VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY в .env и выполни supabase/schema.sql."}
          </p>
          <p className="muted-note">
            {ai?.configured
              ? `AI-провайдер: ${ai.provider}. Ключ хранится только на сервере.`
              : "Для AI Game Creator задай OPENAI_API_KEY на сервере и запусти npm run server."}
          </p>
        </div>

        <div className="settings-group">
          <h3><Keyboard size={14} /> Управление в игре</h3>
          <ul className="shortcut-list">
            <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> движение</li>
            <li><kbd>Shift</kbd> бег</li>
            <li><kbd>Space</kbd> прыжок</li>
            <li><kbd>E</kbd> взаимодействие</li>
            <li><kbd>V</kbd> камера от 1-го / 3-го лица</li>
            <li><kbd>Esc</kbd> пауза</li>
          </ul>
        </div>

        <div className="settings-group">
          <h3><Check size={14} /> Аккаунт</h3>
          {user ? (
            <div className="account-row">
              <span>{user.user_metadata?.username || user.email}</span>
              <button className="secondary-btn" onClick={() => { onSignOut(); onClose(); }}><LogOut size={13} /> Выйти</button>
            </div>
          ) : <p className="muted-note">Вход не выполнен. Проекты сохраняются локально.</p>}
        </div>

        <div className="settings-group danger-zone">
          <h3><RotateCcw size={14} /> Сброс</h3>
          <button className="danger-btn" onClick={() => {
            if (window.confirm("Сбросить текущий проект к стартовому? Несохранённые изменения будут потеряны.")) {
              onResetProject();
              onClose();
            }
          }}>Сбросить проект к стартовому</button>
        </div>
      </section>
    </div>
  );
}

export default SettingsModal;
