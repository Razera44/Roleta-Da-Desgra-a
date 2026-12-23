import { useState } from "react";
import { Search, Plus, Trash2, Film, Check } from "lucide-react";
import { catalog, searchFilms } from "./movies";
import type { Movie } from "./rules";
import type { RoomUI } from "./Online";

export type Suggestion = Pick<Movie, "id" | "title" | "year" | "poster"> & {
  owner?: string;
};
export function asMovie(s: Suggestion): Movie {
  return (
    catalog.find((m) => m.id === s.id) ?? {
      ...s,
      poster: s.poster || "",
      score: 0,
      votes: 0,
      minutes: 0,
      country: "",
      genres: "",
      lang: "",
      plot: "",
    }
  );
}
export function Custom({
  items,
  session,
  edit,
  close,
}: {
  items: Suggestion[];
  session?: RoomUI;
  edit: (s: Suggestion, remove: boolean) => void;
  close: () => void;
}) {
  const [query, type] = useState(""),
    [found, results] = useState<Suggestion[]>([]),
    [notice, notify] = useState(""),
    [loading, wait] = useState(false);
  async function search() {
    if (!query.trim() || loading) return;
    wait(true);
    notify("");
    results([]);
    try {
      const hits = await searchFilms(query.trim());
      results(hits);
      if (!hits.length) notify("Nenhum filme encontrado. Tente outro título.");
    } catch {
      const clean = (s: string) =>
        s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      results(
        catalog
          .filter((m) => clean(m.title).includes(clean(query.trim())))
          .slice(0, 16),
      );
      notify("Busca online indisponível. Consultando o catálogo local.");
    } finally {
      wait(false);
    }
  }
  function row(s: Suggestion, remove: boolean) {
    const added = items.some((m) => m.id === s.id);
    const owner = s.owner && session?.room.players[s.owner];
    const mayRemove = !session || session.host || s.owner === session.user;
    return (
      <li key={s.id}>
        {s.poster ? (
          <img
            loading="lazy"
            src={"https://image.tmdb.org/t/p/w92" + s.poster}
            alt=""
            onError={(e) => (e.currentTarget.hidden = true)}
          />
        ) : (
          <Film />
        )}
        <div>
          <b>{s.title}</b>
          <small>{[s.year, remove && owner].filter(Boolean).join(" · ")}</small>
        </div>
        {(!remove || mayRemove) && (
          <button
            disabled={
              session?.busy || (!remove && (added || items.length >= 50))
            }
            aria-label={
              (remove ? "Remover " : added ? "Adicionado " : "Adicionar ") +
              s.title
            }
            onClick={() => edit(s, remove)}
          >
            {remove ? <Trash2 /> : added ? <Check /> : <Plus />}
          </button>
        )}
      </li>
    );
  }
  return (
    <div className="custom">
      <p>
        {session
          ? "Todos podem indicar filmes. Quem estiver na vez escolhe se usa a lista."
          : "Sua lista fica salva neste navegador."}{" "}
        Adicione pelo menos dois filmes.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <input
          aria-label="Nome do filme"
          placeholder="Buscar filme pelo título"
          maxLength={80}
          value={query}
          disabled={loading}
          onChange={(e) => type(e.target.value)}
        />
        <button disabled={loading || !query.trim()} aria-label="Buscar">
          <Search />
        </button>
      </form>
      <div role="status">
        {loading ? "Buscando…" : session?.error || notice}
      </div>
      {!!found.length && (
        <>
          <button
            className="clear-search"
            onClick={() => {
              results([]);
              type("");
              notify("");
            }}
          >
            Fechar resultados
          </button>
          <ul>{found.map((s) => row(s, false))}</ul>
        </>
      )}
      <h3>Indicações · {items.length}/50</h3>
      {!!items.length && <ul>{items.map((s) => row(s, true))}</ul>}
      <button className="primary" onClick={close}>
        {items.length < 2
          ? "Voltar à roleta"
          : session
            ? "Voltar à sala"
            : "Usar esta lista"}
      </button>
    </div>
  );
}
