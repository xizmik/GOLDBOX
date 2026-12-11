import { useEffect, useMemo, useState } from "react";
import { Compass, Edit3, Play, RefreshCw, Search, Sparkles, User } from "lucide-react";
import { listPublishedGames, isSupabaseConfigured } from "../backend";
import { listLocalPublished } from "../game/storage";
import type { GameProject, PublishedGame } from "../game/types";

export function DiscoverPage({
  onPlay,
  onEdit,
  notify
}: {
  onPlay: (game: PublishedGame) => void;
  onEdit: (project: GameProject) => void;
  notify: (message: string) => void;
}) {
  const [games, setGames] = useState<PublishedGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    const local = listLocalPublished();
    let cloud: PublishedGame[] = [];
    if (isSupabaseConfigured) {
      try {
        cloud = await listPublishedGames();
      } catch (cloudError) {
        setError(cloudError instanceof Error ? cloudError.message : "Не удалось загрузить игры");
      }
    }
    const merged = [...cloud, ...local].filter(
      (game, index, array) => array.findIndex((item) => item.id === game.id) === index
    );
    setGames(merged);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return games;
    return games.filter((game) => `${game.title} ${game.description} ${game.author}`.toLowerCase().includes(query));
  }, [games, search]);

  return (
    <main className="content-page">
      <div className="page-title">
        <div>
          <span className="eyebrow">COMMUNITY</span>
          <h1>Открывай игры</h1>
          <p>Игры, созданные сообществом GoldBox. Нажми «Играть», чтобы запустить прямо в браузере.</p>
        </div>
        <button className="secondary-btn" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} className={loading ? "spin" : ""} /> Обновить
        </button>
      </div>

      <div className="search-box">
        <Search size={17} />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск игр и авторов..." />
      </div>

      {error && <div className="ai-error"><span>{error}</span></div>}

      {!isSupabaseConfigured && (
        <div className="ai-note">
          Supabase не подключён: показываются только игры, опубликованные локально в этом браузере. Для общей библиотеки добавь
          <code> VITE_SUPABASE_URL</code> и <code> VITE_SUPABASE_ANON_KEY</code>.
        </div>
      )}

      {loading ? (
        <div className="empty-state"><div className="loading-spinner" /><h2>Загружаем игры</h2></div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><Compass size={30} /></div>
          <h2>Пока нет опубликованных игр</h2>
          <p>Создай игру в Studio и нажми «Опубликовать» — она появится здесь.</p>
        </div>
      ) : (
        <div className="game-grid">
          {filtered.map((game) => (
            <article className="game-card" key={`${game.source}-${game.id}`}>
              <div className="game-cover">
                <span className="game-cover-letter">{game.title.slice(0, 1).toUpperCase()}</span>
                <span className="game-source">{game.source === "cloud" ? "Опубликовано" : "Локально"}</span>
                {game.aiGenerated && <span className="ai-badge small"><Sparkles size={11} /> Сделано с помощью нейросети</span>}
              </div>
              <div className="game-card-body">
                <b>{game.title}</b>
                <p>{game.description || "Игра без описания"}</p>
                <span className="game-meta"><User size={11} /> {game.author} · {new Date(game.updatedAt).toLocaleDateString("ru-RU")}</span>
                <div className="game-card-actions">
                  <button className="primary-btn" onClick={() => onPlay(game)}><Play size={13} /> Играть</button>
                  <button className="secondary-btn" onClick={() => { onEdit(game.project); notify("Проект открыт в редакторе как копия"); }}>
                    <Edit3 size={13} /> Редактировать
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default DiscoverPage;
