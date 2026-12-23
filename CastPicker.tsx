import { useRef, useState, useEffect } from "react";
import { gsap } from "gsap";
import { Crown, Dices, Plus, Minus, Star, UserPlus } from "lucide-react";
import { activeIds, nameOf, drawPlan, type Cast } from "./cast";
import "./cast.css";

export function CastPicker({
  cast,
  save,
  play,
  vibrate,
}: {
  cast: Cast;
  save: (patch: Partial<Cast>) => void;
  play: (frequency: number, duration?: number) => void;
  vibrate: boolean;
}) {
  const ids = activeIds(cast);
  const [running, spin] = useState(false);
  const [progress, status] = useState("");
  const [slots, fill] = useState<number[]>([]);
  const rail = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const selected = cast.director;
  const ready = selected !== null && !running;
  const invalid = ids.some((i) => !cast.names[i].trim());
  const display = (id: number) => nameOf(cast, id);
  const number = (i: number) => String(i + 1).padStart(2, "0");
  useEffect(
    () => () => {
      timeline.current?.kill();
    },
    [],
  );
  function edit(patch: Partial<Cast>) {
    fill([]);
    save({ ...patch, director: null });
  }
  function add() {
    const id = cast.names.length;
    edit({ names: [...cast.names, ""] });
    requestAnimationFrame(() =>
      document.getElementById("person-" + id)?.focus(),
    );
  }
  function draw() {
    if (running || invalid) return;
    const plan = drawPlan(ids);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finish = () => {
      save({ director: plan.winner });
      spin(false);
      fill([]);
      play(784, 0.45);
      play(988, 0.6);
      if (vibrate && !reduced) navigator.vibrate?.([24, 55, 70]);
    };
    board.current?.scrollIntoView({ block: "nearest" });
    if (reduced) {
      finish();
      return;
    }
    play(330, 0.12);
    spin(true);
    fill(plan.slots);
    status("Luzes…");
    const progress = { offset: 0 };
    let previous = 0;
    const render = () => {
      const el = rail.current;
      if (!el) return;
      el.style.transform = "translate3d(0," + -progress.offset * 60 + "px,0)";
      const index = Math.round(progress.offset);
      if (previous !== index) {
        play(360 + (index % 4) * 65, 0.045);
        previous = index;
      }
    };
    const suspense = Math.random() < 0.45;
    timeline.current = gsap
      .timeline({ onComplete: finish })
      .to(progress, {
        offset: 3,
        duration: 0.65,
        ease: "power1.in",
        onUpdate: render,
      })
      .call(() => status("Câmera…"))
      .to(progress, {
        offset: plan.steps - 10,
        duration: (plan.steps - 13) / 10,
        ease: "none",
        onUpdate: render,
      })
      .call(() => status("Quem vai escolher?"))
      .to(progress, {
        offset: plan.steps - (suspense ? 0.22 : 0),
        duration: 1.85,
        ease: "power1.out",
        onUpdate: render,
      });
    if (suspense)
      timeline.current.to(progress, {
        offset: plan.steps,
        duration: 0.72,
        delay: 0.13,
        ease: "sine.inOut",
        onUpdate: render,
      });
  }
  return (
    <>
      <div ref={board} className="picker">
        <div className={"marquee" + (ready ? " winner" : "")}>
          <div className="cue" role="status">
            {running
              ? progress
              : ready
                ? "Escolhe o filme de hoje"
                : "Quem comanda a sessão?"}
          </div>
          <div className="window" aria-hidden="true">
            {running ? (
              <div key="drum" className="drum" ref={rail}>
                {slots.map((id, k) => (
                  <div key={k}>
                    <small>{number(id)}</small>
                    <b>{display(id)}</b>
                  </div>
                ))}
              </div>
            ) : ready ? (
              <div key="director" className="director">
                <Crown />
                <b>{display(selected)}</b>
                <small>{number(selected)}</small>
              </div>
            ) : (
              <div key="count" className="cast-count">
                <Star />
                {ids.length} participantes
                <Star />
              </div>
            )}
          </div>
          <span className="sr-only" role="status">
            {ready ? display(selected) + " escolhe hoje!" : ""}
          </span>
        </div>
        <button
          className="primary"
          disabled={running || invalid}
          onClick={draw}
        >
          <Dices />
          {running
            ? "Sorteando…"
            : ready
              ? "Sortear novamente"
              : "Sortear quem escolhe"}
        </button>
      </div>
      <div className="cast-title">
        Participantes <span>Mesma chance para todos</span>
      </div>
      <div className="roster">
        {ids.map((i) => (
          <div key={i}>
            <span>{number(i)}</span>
            <input
              id={"person-" + i}
              aria-label={"Participante " + (i + 1)}
              placeholder={"Amigo " + (i + 1)}
              disabled={running}
              maxLength={22}
              value={cast.names[i]}
              onChange={(e) =>
                edit({
                  names: cast.names.map((n, j) =>
                    i === j ? e.target.value : n,
                  ),
                })
              }
              onBlur={() => {
                if (!cast.names[i].trim())
                  edit({
                    names: cast.names.map((n, j) => (i === j ? display(i) : n)),
                  });
              }}
            />
            <button
              aria-label={"Retirar " + display(i)}
              disabled={running || ids.length <= 2}
              onClick={() => edit({ inactive: [...cast.inactive, i] })}
            >
              <Minus />
            </button>
          </div>
        ))}
      </div>
      <button className="add-person" disabled={running} onClick={add}>
        <UserPlus />
        Adicionar participante
      </button>
      {cast.inactive.length > 0 && (
        <details className="absent">
          <summary>Fora do sorteio ({cast.inactive.length})</summary>
          {cast.inactive.map((i) => (
            <button
              key={i}
              disabled={running}
              onClick={() =>
                edit({ inactive: cast.inactive.filter((j) => j !== i) })
              }
            >
              <Plus />
              {display(i)}
            </button>
          ))}
        </details>
      )}
    </>
  );
}
