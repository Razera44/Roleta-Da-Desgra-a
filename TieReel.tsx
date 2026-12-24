import { useEffect, useRef, useState } from "react";
import { roomNow } from "./roomClock";

export type TieDraw = {
  at: string;
  names: Record<string, string>;
  winner: string;
};
const duration = 3800;
const start = (draw: TieDraw) => Date.parse(draw.at) + 350;

export function useTie(draw?: TieDraw | null) {
  const [done, finish] = useState("");
  const until = draw ? start(draw) + duration + 2200 : 0;
  useEffect(() => {
    if (!draw) return;
    const timer = setTimeout(
      () => finish(draw.at),
      Math.max(0, until - roomNow()),
    );
    return () => clearTimeout(timer);
  }, [draw?.at]);
  return draw && done !== draw.at && roomNow() < until ? draw : null;
}

export function TieReel({
  draw,
  votes,
}: {
  draw: TieDraw;
  votes: Record<string, boolean>;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [settled, reveal] = useState(false);
  const ids = Object.keys(draw.names).sort();
  const yes = ids.filter((id) => votes[id]),
    no = ids.filter((id) => !votes[id]);
  const order = yes.flatMap((id, i) => [id, no[i]]);
  const steps =
    Math.ceil(22 / order.length) * order.length + order.indexOf(draw.winner);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    let frame = 0;
    function move() {
      const t = Math.max(0, Math.min(1, (roomNow() - start(draw)) / duration));
      const position = steps * (1 - Math.pow(1 - t, 3));
      if (track.current)
        track.current.style.transform = "translateY(" + -position * 72 + "px)";
      if (t < 1) frame = requestAnimationFrame(move);
      else reveal(true);
    }
    move();
    return () => cancelAnimationFrame(frame);
  }, [draw.at, steps]);
  const accept = votes[draw.winner];
  return (
    <article className="tie-reel">
      <small>
        EMPATE · {yes.length} × {no.length}
      </small>
      <h2>Voto de desempate</h2>
      {reduced ? (
        <p>
          {settled ? draw.names[draw.winner] : "Sorteando entre os votantes…"}
        </p>
      ) : (
        <div className="tie-window" aria-hidden="true">
          <div ref={track}>
            {Array.from({ length: steps + 3 }, (_, i) => {
              const id = order[(i + order.length - 1) % order.length];
              return (
                <div className="tie-entry" key={i} data-yes={votes[id]}>
                  <strong translate="no">{draw.names[id]}</strong>
                  <span>{votes[id] ? "A favor" : "Contra"}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <p role="status">
        {settled ? (
          <>
            <b translate="no">{draw.names[draw.winner]}</b>{" "}
            {accept
              ? "votou a favor. Filme aprovado!"
              : "votou contra. Filme rejeitado."}
          </>
        ) : (
          "Cada pessoa tem uma chance. O voto sorteado decide."
        )}
      </p>
    </article>
  );
}
