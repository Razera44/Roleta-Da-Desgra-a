import { useState, useEffect } from "react";
import { Check, ExternalLink } from "lucide-react";
import { detail } from "./movies";
import type { Movie } from "./rules";

export function Watch({
  id,
  film,
  tie,
  voter,
  majority,
  back,
}: {
  id: number;
  film?: Movie;
  tie: boolean;
  voter?: string;
  majority: boolean;
  back: (movie: Movie) => void;
}) {
  const [movie, set] = useState<Movie | null>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    set(undefined);
    detail(id).then((value) => {
      if (active) set(value ?? null);
    });
    return () => {
      active = false;
    };
  }, [id, attempt]);
  const current = movie ?? film;
  return (
    <section className="watch">
      <div className="approved">
        <Check />{" "}
        {voter
          ? voter + " votou a favor no desempate"
          : tie
            ? "Filme aprovado no desempate"
            : majority
              ? "Aprovado por maioria"
              : "Todos aceitaram"}
      </div>
      <strong>{current?.title || "Filme da rodada"}</strong>
      {movie === undefined ? (
        <p role="status">Buscando plataformas no Brasil…</p>
      ) : !movie?.offers ? (
        <div role="alert">
          Não foi possível consultar as plataformas agora.
          <button className="row" onClick={() => retry(attempt + 1)}>
            Tentar novamente
          </button>
        </div>
      ) : movie.offers.length ? (
        movie.offers.map((group) => (
          <section key={group.label}>
            <h3>{group.label}</h3>
            <ul>
              {group.services.map(({ provider_name, logo_path }) => (
                <li key={provider_name}>
                  {logo_path && (
                    <img
                      alt=""
                      src={"https://image.tmdb.org/t/p/w92" + logo_path}
                      onError={(e) => (e.currentTarget.hidden = true)}
                    />
                  )}
                  {provider_name}
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p>Nenhuma plataforma informada para o Brasil.</p>
      )}
      <small>Disponibilidade no Brasil · Dados do JustWatch via TMDB</small>
      <a
        href={
          movie?.url ||
          "https://www.themoviedb.org/movie/" + id + "/watch?locale=BR"
        }
        target="_blank"
        rel="noopener noreferrer"
      >
        Ver opções no TMDB <ExternalLink />
      </a>
      {current && (
        <button className="row" onClick={() => back(film ?? current)}>
          Ver detalhes do filme
        </button>
      )}
    </section>
  );
}
