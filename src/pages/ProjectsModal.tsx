import { useEffect, useState } from "react";
import { Cloud, Download, FolderOpen, HardDrive, Plus, RotateCcw, Sparkles, Trash2, Upload, X } from "lucide-react";
import {
  deleteLocalProject,
  exportProjectFile,
  importProjectFile,
  listBackups,
  listLocalProjects,
  loadLocalProject,
  saveLocalProject,
  type ProjectBackup
} from "../game/storage";
import { loadCloudProjects, deleteCloudProject, isSupabaseConfigured } from "../backend";
import { cloneProject, projectSummary, uid } from "../game/defaults";
import type { GameProject, ProjectSummary } from "../game/types";

export function ProjectsModal({
  currentProject,
  user,
  onOpen,
  onNew,
  onClose,
  notify
}: {
  currentProject: GameProject;
  user: { id: string } | null;
  onOpen: (project: GameProject) => void;
  onNew: () => void;
  onClose: () => void;
  notify: (message: string) => void;
}) {
  const [local, setLocal] = useState<ProjectSummary[]>([]);
  const [cloud, setCloud] = useState<GameProject[]>([]);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [backups, setBackups] = useState<ProjectBackup[]>([]);
  const [tab, setTab] = useState<"local" | "cloud" | "backups">("local");

  const refreshLocal = () => setLocal(listLocalProjects());

  useEffect(() => {
    refreshLocal();
    setBackups(listBackups(currentProject.id));
    if (user && isSupabaseConfigured) {
      setLoadingCloud(true);
      loadCloudProjects(user.id)
        .then(setCloud)
        .catch((error) => notify(error instanceof Error ? error.message : "Не удалось загрузить облачные проекты"))
        .finally(() => setLoadingCloud(false));
    }
  }, [currentProject.id, user]);

  const openLocal = (id: string) => {
    const project = loadLocalProject(id);
    if (!project) {
      notify("Проект не найден");
      return;
    }
    onOpen(project);
    onClose();
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="projects-modal" onMouseDown={(event) => event.stopPropagation()}>
        <button className="icon-btn close-modal" onClick={onClose}><X size={18} /></button>
        <span className="eyebrow">GOLDBOX PROJECTS</span>
        <h2>Проекты</h2>
        <div className="projects-actions">
          <button className="primary-btn" onClick={() => { onNew(); onClose(); }}><Plus size={14} /> Новый проект</button>
          <button className="secondary-btn" onClick={() => {
            const copy = cloneProject(currentProject);
            copy.id = uid();
            copy.title = `${currentProject.title} копия`;
            saveLocalProject(copy);
            refreshLocal();
            notify("Создана копия проекта");
          }}>Сохранить копию</button>
          <button className="secondary-btn" onClick={() => exportProjectFile(currentProject)}><Download size={14} /> Экспорт</button>
          <label className="secondary-btn file-button">
            <Upload size={14} /> Импорт
            <input
              type="file"
              accept=".json,.goldbox.json,application/json"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                try {
                  const project = await importProjectFile(file);
                  project.id = uid();
                  onOpen(project);
                  onClose();
                  notify("Проект импортирован");
                } catch (error) {
                  notify(error instanceof Error ? error.message : "Не удалось импортировать проект");
                }
                event.target.value = "";
              }}
            />
          </label>
        </div>

        <div className="projects-tabs">
          <button className={tab === "local" ? "active" : ""} onClick={() => setTab("local")}><HardDrive size={13} /> Локальные ({local.length})</button>
          <button className={tab === "cloud" ? "active" : ""} onClick={() => setTab("cloud")}><Cloud size={13} /> Облако ({cloud.length})</button>
          <button className={tab === "backups" ? "active" : ""} onClick={() => { setTab("backups"); setBackups(listBackups(currentProject.id)); }}>
            <RotateCcw size={13} /> Копии ({backups.length})
          </button>
        </div>

        <div className="projects-list">
          {tab === "local" && (
            local.length === 0 ? <p className="empty-note">Локальных проектов пока нет.</p> :
            local.map((project) => (
              <div key={project.id} className={project.id === currentProject.id ? "project-row current" : "project-row"}>
                <div className="project-info">
                  <b>{project.title}{project.aiGenerated && <span className="ai-dot" title="Создано нейросетью"><Sparkles size={11} /></span>}</b>
                  <span>{new Date(project.updatedAt).toLocaleString("ru-RU")} · {project.objects} объектов · {project.npcs} NPC</span>
                </div>
                <button className="secondary-btn" onClick={() => openLocal(project.id)}><FolderOpen size={13} /> Открыть</button>
                <button className="mini-icon" title="Удалить" onClick={() => {
                  if (!window.confirm(`Удалить проект «${project.title}»?`)) return;
                  deleteLocalProject(project.id);
                  refreshLocal();
                  notify("Проект удалён");
                }}><Trash2 size={13} /></button>
              </div>
            ))
          )}

          {tab === "cloud" && (
            !user ? <p className="empty-note">Войди в аккаунт, чтобы видеть облачные проекты.</p> :
            !isSupabaseConfigured ? <p className="empty-note">Supabase не подключён.</p> :
            loadingCloud ? <p className="empty-note">Загрузка…</p> :
            cloud.length === 0 ? <p className="empty-note">В облаке пока нет проектов. Нажми «Сохранить» в Studio.</p> :
            cloud.map((project) => {
              const summary = projectSummary(project);
              return (
                <div key={project.id} className={project.id === currentProject.id ? "project-row current" : "project-row"}>
                  <div className="project-info">
                    <b>{summary.title}{project.aiGenerated && <span className="ai-dot"><Sparkles size={11} /></span>}</b>
                    <span>{new Date(summary.updatedAt).toLocaleString("ru-RU")} · {summary.objects} объектов · {summary.npcs} NPC</span>
                  </div>
                  <button className="secondary-btn" onClick={() => { onOpen(project); onClose(); }}><FolderOpen size={13} /> Открыть</button>
                  <button className="mini-icon" title="Удалить из облака" onClick={async () => {
                    if (!window.confirm(`Удалить облачный проект «${summary.title}»?`)) return;
                    try {
                      await deleteCloudProject(project.id);
                      setCloud((current) => current.filter((item) => item.id !== project.id));
                      notify("Облачный проект удалён");
                    } catch (error) {
                      notify(error instanceof Error ? error.message : "Не удалось удалить проект");
                    }
                  }}><Trash2 size={13} /></button>
                </div>
              );
            })
          )}

          {tab === "backups" && (
            backups.length === 0 ? <p className="empty-note">Резервных копий пока нет. Они создаются перед изменениями через нейросеть.</p> :
            backups.map((backup, index) => (
              <div key={`${backup.at}-${index}`} className="project-row">
                <div className="project-info">
                  <b>{backup.title}</b>
                  <span>{new Date(backup.at).toLocaleString("ru-RU")} · {backup.project.objects.length} объектов</span>
                </div>
                <button className="secondary-btn" onClick={() => { onOpen(backup.project); onClose(); notify("Резервная копия восстановлена"); }}>
                  <RotateCcw size={13} /> Восстановить
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export default ProjectsModal;
