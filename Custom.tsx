import { useState, useRef, useEffect } from "react";
import { Search, Plus, Trash2, Film, Check } from "lucide-react";
import { catalog, searchFilms } from "./movies";
import type { Movie } from "./rules";
import type { RoomUI } from "./Online";

import { cleanList, limit, normalize, type Suggestion } from "./suggestions";
export function asMovie(s: Suggestion): Movie {
  const local = catalog.find((m) => m.id === s.id);
  return {
    score: 0,
    votes: 0,
    minutes: 0,
    country: "",
    genres: "",
    lang: "",
    plot: "",
    ...local,
    ...s,
    year: s.year || local?.year || 0,
    poster: s.poster || local?.poster || "",
  };
}
export function Custom({
  items,
  temporary,
  excluded,
  session,
  edit,
  close,
}: {
  items: Suggestion[];
  temporary: boolean;
  excluded: Set<number>;
  session?: RoomUI;
  edit: (s: Suggestion, remove: boolean) => void;
  close: () => void;
}) {
  const available = items.filter((m) => !excluded.has(m.id)).length;
  const [query, type] = useState(""),
    [found, results] = useState<Suggestion[]>([]),
    [notice, notify] = useState(""),
    [loading, wait] = useState(false);
  const [more, setMore] = useState(0);
  const active = useRef<AbortController | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const field = useRef<HTMLInputElement>(null);
  function cancel() {
    window.clearTimeout(timer.current);
    active.current?.abort();
  }
  useEffect(() => cancel, []);
  function change(value: string) {
    cancel();
    type(value);
    wait(false);
    results([]);
    setMore(0);
    notify("");
    if (value.trim().length >= 2)
      timer.current = window.setTimeout(() => void search(value), 500);
  }
  async function search(value: string, page = 1) {
    if (!value.trim()) return;
    cancel();
    const controller = new AbortController();
    active.current = controller;
    wait(true);
    notify("");
    try {
      const { hits, more } = await searchFilms(value, page, controller.signal);
      if (controller.signal.aborted) return;
      const next = page === 1 ? hits : cleanList([...found, ...hits], 10000);
      results(next);
      setMore(more ? page + 1 : 0);
      if (!next.length) notify("Nenhum filme encontrado. Tente outro título.");
    } catch {
      if (controller.signal.aborted) return;
      if (page > 1) {
        notify("Falha ao carregar mais filmes. Tente novamente.");
        return;
      }
      const local = cleanList(
        catalog.filter((m) => normalize(m.title).includes(normalize(value))),
      );
      results(local);
      setMore(0);
      notify(
        local.length
          ? "Sem conexão com o TMDB. Exibindo o catálogo local."
          : "Busca online indisponível e nenhum resultado local. Tente novamente.",
      );
    } finally {
      if (!controller.signal.aborted) wait(false);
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
          <small>
            {[
              s.year,
              remove && owner,
              excluded.has(s.id) && "Fora do giro · Evitar repetidos",
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </div>
        {(!remove || mayRemove) && (
          <button
            disabled={
              session?.busy || (!remove && (added || items.length >= limit))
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
          : temporary
            ? ""
            : "Sua lista fica salva neste navegador."}{" "}
        {items.length === 0
          ? "Adicione pelo menos dois filmes."
          : items.length === 1
            ? "Falta um filme para sortear."
            : items.length === limit
              ? "Lista cheia. Remova um filme para adicionar outro."
              : available
                ? "Lista pronta para o sorteio."
                : ""}
        {items.length >= 2 && !available && (
          <strong>
            {" "}
            Todos já saíram. Adicione outro filme ou desative “Evitar
            repetidos”.
          </strong>
        )}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search(query);
        }}
      >
        <input
          aria-label="Nome do filme"
          placeholder="Buscar filme pelo título"
          maxLength={80}
          value={query}
          ref={field}
          type="search"
          enterKeyHint="search"
          onChange={(e) => change(e.target.value)}
        />
        <button disabled={loading || !query.trim()} aria-label="Buscar">
          <Search />
        </button>
      </form>
      <div role="status">
        {temporary && !session && (
          <p role="alert">
            Não foi possível salvar. A lista só está disponível nesta aba.
          </p>
        )}
        {session?.error && <p role="alert">{session.error}</p>}
        {session?.busy ? "Atualizando a sala…" : loading ? "Buscando…" : notice}
      </div>
      {(found.length > 0 || more > 0) && (
        <>
          <button
            className="clear-search"
            onClick={() => {
              change("");
              field.current?.focus();
            }}
          >
            Fechar resultados
          </button>
          <ul>{found.map((s) => row(s, false))}</ul>
          {more > 0 && (
            <button
              className="clear-search"
              disabled={loading}
              onClick={() => void search(query, more)}
            >
              Ver mais resultados
            </button>
          )}
        </>
      )}
      <h3>
        Indicações · {items.length}/{limit}
      </h3>
      {available > 0 && available < items.length && (
        <p>
          {available} de {items.length} com chance de sair neste giro.
        </p>
      )}
      {!!items.length && <ul>{items.map((s) => row(s, true))}</ul>}
      <button className="primary" disabled={session?.busy} onClick={close}>
        {items.length < 2 || !available
          ? "Voltar à roleta"
          : session
            ? "Voltar à sala"
            : "Usar esta lista"}
      </button>
    </div>
  );
}
