import { roomNow, pickDuration, startDelay } from "./roomClock";
import { nameSlots } from "./cast";
import { Crown, Dices } from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import type { RoomUI } from "./Online";

export function useTurn(session?: RoomUI) {
  const room = session?.room;
  const picked = room?.picked_at;
  const [now, set] = useState(roomNow);
  useEffect(() => {
    if (!room) return;
    const timers = [
      [picked, pickDuration],
      [picked, 90500],
      [room.drawn_at, 7100],
      [room.drawn_at, 10100],
    ].map(([date, ms]) => {
      const delta = Date.parse(String(date)) + Number(ms) - roomNow();
      if (delta > 0) return setTimeout(() => set(roomNow()), delta + 50);
    });
    set(roomNow());
    const refresh = () => set(roomNow());
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      timers.forEach((t) => clearTimeout(t));
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [picked, room?.drawn_at]);
  const enabled =
    !!room && "spinner" in room && Object.keys(room.players).length > 1;
  const elapsed = picked ? Math.max(0, now - Date.parse(picked)) : Infinity;
  const sinceMovie = room?.drawn_at
    ? now - Date.parse(room.drawn_at)
    : Infinity;
  const picking = enabled && !!room.spinner && elapsed < pickDuration;
  const mine = enabled && room.spinner === session?.user;
  const waiting = enabled && !room.spinner;
  return {
    enabled,
    picking,
    mine,
    waiting,
    canPass: elapsed >= 90500,
    canPick: sinceMovie >= 7100,
    canRoll: sinceMovie >= 10100,
  };
}

export function Turn({
  session,
  turn,
  close,
}: {
  session: RoomUI;
  turn: ReturnType<typeof useTurn>;
  close: () => void;
}) {
  const { room, host } = session;
  const ids = Object.keys(room.players).sort();
  const winner = room.spinner;
  const pool = ids.filter((id) => !room.played?.includes(id));
  const names = pool.length ? pool : ids;
  const delay = useMemo(
    () =>
      room.picked_at ? Date.parse(room.picked_at) + startDelay - roomNow() : 0,
    [room.picked_at],
  );
  const steps = 27;
  const slots = winner ? nameSlots(ids, winner, steps) : [];
  return (
    <div className="picker">
      {!winner &&
        room.tie_accepted !== false &&
        room.round_no > 0 &&
        room.movie_id === null && (
          <p role="status" className="turn-names">
            Filme rejeitado pela maioria. Hora de sortear a próxima vez!
          </p>
        )}
      <div className={"marquee" + (winner && !turn.picking ? " winner" : "")}>
        <div className="cue">
          {turn.picking
            ? "Quem vai girar?"
            : winner
              ? "No comando da roleta"
              : "Na disputa"}
        </div>
        <div className="window">
          {turn.picking ? (
            <div
              key={room.picked_at}
              className="drum turn-drum"
              aria-hidden
              style={{
                ...{ "--turn-end": -steps * 60 + "px" },
                animationDelay: delay + "ms",
              }}
            >
              {slots.map((id, i) => (
                <div key={i}>
                  <b translate="no">{room.players[id]}</b>
                </div>
              ))}
            </div>
          ) : winner ? (
            <div key="winner" className="director" role="status">
              <Crown />
              <b translate="no">{room.players[winner]}</b>
            </div>
          ) : (
            <div className="cast-count">
              {names.length}{" "}
              {names.length === 1 ? "participante" : "participantes"}
            </div>
          )}
        </div>
      </div>
      {!turn.picking && (
        <>
          {winner ? (
            <button className="primary" onClick={close}>
              {turn.mine ? "É minha vez!" : "Voltar à roleta"}
            </button>
          ) : (
            <p className="turn-names">
              {names.map((k) => room.players[k]).join(" · ")}
            </p>
          )}
          {host && (!winner || turn.canPass) && (
            <button
              className="primary"
              disabled={session.busy || !turn.canPick}
              onClick={session.pick}
            >
              <Dices />
              {!turn.canPick
                ? "Aguarde o fim da rodada"
                : winner
                  ? "Pular vez e sortear"
                  : "Sortear quem gira"}
            </button>
          )}
          <p>
            {winner
              ? "Só quem foi sorteado pode girar. Após 90 segundos, o anfitrião pode passar a vez."
              : "O anfitrião sorteia a vez. Todos giram uma vez por ciclo."}
          </p>
          {session.error && <p role="alert">{session.error}</p>}
        </>
      )}
    </div>
  );
}
