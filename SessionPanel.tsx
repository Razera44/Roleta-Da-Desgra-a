import { indianEvents } from "./casino";
import { Check, Shuffle } from "lucide-react";
import { events, tasks, completed, type Session } from "./session";
export function SessionPanel({
  casino,
  session: s,
  names,
  active,
  title,
  save,
  back,
}: {
  casino?: boolean;
  session: Session;
  names: string[];
  active: number[];
  title: string;
  save: (next: Session) => void;
  back: () => void;
}) {
  const lines = completed(s.marks);
  return (
    <>
      <h3>{title}</h3>
      <p role="status">
        {lines.length
          ? "Bingo! " +
            lines.length +
            (lines.length === 1 ? " linha completa" : " linhas completas")
          : "Marquem o que acontecer no filme. Vale linha, coluna ou diagonal."}
      </p>
      <div className="bingo">
        {s.cells.map((cell, i) => {
          const hit = s.marks.includes(i);
          return (
            <button
              key={cell}
              className={lines.some((l) => l.includes(i)) ? "won" : ""}
              aria-pressed={hit}
              onClick={() =>
                save({
                  ...s,
                  marks: hit ? s.marks.filter((n) => n !== i) : [...s.marks, i],
                })
              }
            >
              {hit && <Check size={14} />}
              {(casino ? indianEvents : events)[cell]}
            </button>
          );
        })}
      </div>
      <button
        className="reset-marks"
        disabled={!s.marks.length}
        onClick={() => save({ ...s, marks: [] })}
      >
        Limpar marcações
      </button>
      <h3>Desafio do grupo</h3>
      <p>
        {s.loser === undefined ? "Quem desistir primeiro" : names[s.loser]}{" "}
        {tasks[s.task]}.
      </p>
      {s.loser === undefined ? (
        <>
          <button
            className="row"
            onClick={() =>
              save({
                ...s,
                task:
                  (s.task +
                    1 +
                    Math.floor(Math.random() * (tasks.length - 1))) %
                  tasks.length,
              })
            }
          >
            <Shuffle /> Trocar desafio
          </button>
          <p>Quem desistiu primeiro?</p>
          <div className="players">
            {active.map((i) => (
              <button key={i} onClick={() => save({ ...s, loser: i })}>
                {names[i]}
              </button>
            ))}
          </div>
        </>
      ) : (
        <button onClick={() => save({ ...s, loser: undefined })}>
          Desfazer desistência
        </button>
      )}
      <button className="primary" onClick={back}>
        Voltar ao filme
      </button>
    </>
  );
}
