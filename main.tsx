import { SessionPanel } from "./SessionPanel";
import { newSession, pain, completed, type Session } from "./session";
import { Reveal } from "./Reveal";
import { rarity, stats } from "./progress";
import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { gsap } from "gsap";
import {
  Clapperboard,
  Grid3X3,
  History,
  Heart,
  Eye,
  Volume2,
  VolumeX,
  Maximize,
  Popcorn,
  Dice6,
  Trophy,
  Skull,
  Shuffle,
  SlidersHorizontal,
  ChevronDown,
  Dices,
  Users,
  X,
  Star,
  Share2,
  Play,
  Check,
  Ticket,
  Film,
} from "lucide-react";
import "@fontsource/bebas-neue/latin-400.css";
import "@fontsource-variable/manrope/index.css";
import "./style.css";
import {
  catalog,
  initial,
  trashReason,
  reel,
  russianPool,
  spinPlan,
  pool,
  detail,
  countries,
  genres,
  countryName,
  language,
} from "./movies";
import { eligible, level, pick, type Movie, type Filters } from "./rules";
const jokes = [
  "A amizade de vocês será testada.",
  "Ainda dá tempo de desistir.",
  "O diretor provavelmente também se arrependeu.",
  "Duas horas da sua vida que nunca voltarão.",
  "A crítica tentou avisar.",
  "Nem de graça vale a pena.",
  "O verdadeiro terror é a atuação.",
  "Parabéns, vocês escolheram sofrer.",
  "O orçamento foi um pastel e uma Coca-Cola.",
];
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ids = new Set(catalog.map((m) => m.id));
function Poster({ m }: { m: Movie }) {
  return (
    <img
      alt={m.title}
      src={
        ids.has(m.id)
          ? "/" + m.id + ".jpg"
          : "https://image.tmdb.org/t/p/w342" + m.poster
      }
      onError={(e) => {
        e.currentTarget.style.opacity = "0";
      }}
    />
  );
}
const defaults = {
  unlocked: [] as string[],
  preferTrash: true,
  names: ["Amigo 1", "Amigo 2"],
  sound: false,
  vibration: false,
  avoid: true,
  history: [] as Movie[],
  favorites: [] as Movie[],
  seen: [] as Movie[],
  ratings: {} as Record<string, string>,
  refused: 0,
  sessions: {} as Record<number, Session>,
};
function load() {
  try {
    return { ...defaults, ...JSON.parse(localStorage.duo) } as typeof defaults;
  } catch {
    return defaults;
  }
}
let audio: AudioContext | undefined;
function tone(freq: number, time = 0.05) {
  if (!audio) return;
  const osc = audio.createOscillator(),
    gain = audio.createGain();
  osc.frequency.value = freq;
  osc.connect(gain).connect(audio.destination);
  gain.gain.value = 0.08;
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + time);
  osc.start();
  osc.stop(audio.currentTime + time);
}
const modes = ["Cinema", "Sofrimento", "Surpresa", "Roleta Russa"];
const collections = {
  history: "Histórico",
  favorites: "Favoritos",
  seen: "Assistidos",
};
function App() {
  const [data, save] = useState(load),
    [mode, setMode] = useState(0),
    [bad, setBad] = useState(false),
    [busy, spin] = useState(false),
    [strip, setStrip] = useState(() => initial(false)),
    [message, msg] = useState(""),
    [panel, open] = useState(""),
    [movie, show] = useState<Movie>(),
    [filters, filter] = useState<Filters>({}),
    [who, choose] = useState(""),
    [copied, copy] = useState(false);
  const rail = useRef<HTMLDivElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const [reveal, setReveal] = useState(false);
  const prefs = useRef(data);
  prefs.current = data;
  const [indiaOnly, setIndiaOnly] = useState(false);
  const casino = mode === 1 && indiaOnly;
  const activeFilters = casino ? { ...filters, country: "India" } : filters;
  const summary = stats(data);
  const patch = (p: Partial<typeof defaults>) => save((d) => ({ ...d, ...p }));
  useEffect(() => {
    try {
      if (summary.unlocked.length > data.unlocked.length)
        patch({ unlocked: summary.unlocked });
      localStorage.duo = JSON.stringify(data);
    } catch {
      msg("Armazenamento local indisponível.");
    }
  }, [data]);
  useEffect(() => {
    if (panel) {
      dialog.current?.showModal();
      if (dialog.current) dialog.current.scrollTop = 0;
      if (!reduced())
        gsap.fromTo(
          dialog.current,
          { opacity: 0, y: 20, scale: 0.96 },
          { opacity: 1, y: 0, scale: 1, duration: 0.32 },
        );
    } else dialog.current?.close();
  }, [panel]);
  useEffect(() => {
    const id = Number(new URLSearchParams(location.search).get("filme"));
    if (id)
      detail(id).then((m) =>
        m ? result(m) : msg("Filme indisponível no catálogo local."),
      );
  }, []);
  function result(m: Movie, fresh = false) {
    setReveal(fresh);
    show(m);
    copy(false);
    open("Filme");
  }
  function change(i: number) {
    setMode(i);
    setBad(i === 1);
    msg("");
    setStrip(initial(i === 1, i >= 2, i === 1 && indiaOnly ? "India" : ""));
    if (!reduced())
      gsap.fromTo(
        ".stage",
        { opacity: 0.35, y: 10 },
        { opacity: 1, y: 0, duration: 0.45 },
      );
  }
  async function draw() {
    spin(true);
    msg("Preparando a sessão…");
    if (data.sound && window.AudioContext) {
      audio ??= new AudioContext();
      void audio.resume();
    }
    let suffering = mode === 2 ? Math.random() < 0.5 : mode === 1;
    const skip = new Set(
      data.avoid ? [...data.history, ...data.seen].map((m) => m.id) : [],
    );
    let group =
      mode === 3
        ? await russianPool(filters, skip, data.preferTrash)
        : await pool(suffering, activeFilters, skip, data.preferTrash);
    if (!group) {
      msg(
        "Faltam filmes para formar o grupo de 5 + 1. Ajuste os filtros ou permita repetições.",
      );
      spin(false);
      return;
    }
    if (mode === 3) suffering = group.choice.score <= 4.5;
    if (!group.choice && mode === 2) {
      suffering = !suffering;
      group = await pool(suffering, filters, skip, data.preferTrash);
    }
    const { list, choice, online } = group;
    if (!choice) {
      msg("Nenhum filme disponível. Ajuste os filtros ou permita repetições.");
      spin(false);
      return;
    }
    const details = online ? detail(choice.id) : Promise.resolve(choice);
    const slots = reel(list, choice);
    const { reverse, start, end, phases } = spinPlan(slots.length);
    const sequence = reverse
      ? [...slots.reverse(), ...strip]
      : [...strip, ...slots];
    const finalFrame = sequence.slice(end, end + 7);
    const el = rail.current!;
    const progress = { steps: start };
    let previous = start,
      lastPulse = 0;
    function renderStep() {
      const step = Math.round(progress.steps);
      el.style.transform =
        "translateX(calc(var(--pitch) * " + -progress.steps + "))";
      if (
        step !== previous &&
        prefs.current.vibration &&
        !reduced() &&
        performance.now() - lastPulse > 160
      ) {
        navigator.vibrate?.(9);
        lastPulse = performance.now();
      }
      if (step !== previous && prefs.current.sound)
        tone(mode >= 2 ? 330 : suffering ? 155 : 540);
      previous = step;
    }
    if (!reduced()) {
      flushSync(() => {
        setBad(mode === 1);
        setStrip(sequence);
        msg(
          mode >= 2
            ? "Cinema ou sofrimento?"
            : suffering
              ? pick(jokes)
              : "A sorte está lançada…",
        );
      });
      renderStep();
      const timeline = gsap.timeline({ paused: true, onUpdate: renderStep });
      for (const phase of phases) timeline.to(progress, phase);
      await timeline.play();
    }
    flushSync(() => {
      setStrip(finalFrame);
      setBad(suffering);
    });
    el.style.transform = "";
    const full = await details;
    const winner =
      full &&
      full.id === choice.id &&
      eligible(full, suffering, { level: filters.level })
        ? { ...full, plot: full.plot || choice.plot }
        : { ...choice };
    if (mode === 3) winner.russian = true;
    if (prefs.current.vibration && !reduced())
      navigator.vibrate?.(suffering ? [42, 65, 42] : [20, 45, 65]);
    if (suffering && data.preferTrash)
      winner.reason = trashReason(choice) || undefined;
    patch({ history: [winner, ...data.history].slice(0, 1000) });
    msg(online ? "" : "Catálogo local · TMDB");
    result(winner, true);
    spin(false);
  }
  function toggle(k: "favorites" | "seen", m: Movie) {
    const arr = data[k];
    patch({
      [k]: arr.some((x) => x.id === m.id)
        ? arr.filter((x) => x.id !== m.id)
        : [m, ...arr],
    });
  }
  const m = movie,
    seen = data.seen.some((x) => x.id === m?.id),
    fav = data.favorites.some((x) => x.id === m?.id);
  const tier = panel === "Filme" && m ? rarity(m.score) : undefined;
  function saveSession(id: number, next: Session) {
    const old = data.sessions[id];
    const delta =
      Number(next.loser !== undefined) - Number(old?.loser !== undefined);
    patch({
      sessions: { ...data.sessions, [id]: next },
      refused: Math.max(0, data.refused + delta),
    });
  }
  function bingo(movie: Movie) {
    if (!data.sessions[movie.id]) saveSession(movie.id, newSession());
    setReveal(false);
    open("Bingo Trash");
  }
  const count = Object.entries(activeFilters).filter(
    ([k, v]) => v && (k !== "level" || mode !== 0),
  ).length;
  function select(
    key: string,
    label: string,
    options: Record<string, string | undefined>,
  ) {
    return (
      <label>
        {label}
        <select
          disabled={casino && key === "country"}
          value={activeFilters[key] || ""}
          onChange={(e) => filter({ ...filters, [key]: e.target.value })}
        >
          <option value="">Qualquer</option>
          {Object.entries(options).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const pairs = (arr: string[], fn = (x: string) => x) =>
    Object.fromEntries(arr.map((x) => [x, fn(x)]));
  return (
    <main className={bad ? "bad" : mode >= 2 ? "surprise" : ""}>
      <div className="dust" aria-hidden>
        {Array.from({ length: 110 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 73) % 101) + "%",
              top: ((i * i * 13) % 97) + "%",
              animationDelay: -i * 0.31 + "s",
              width: 1 + (i % 3),
            }}
          />
        ))}
      </div>
      <header>
        <button
          aria-label={"A dupla " + data.names.join(" e ")}
          className="duo"
          onClick={() => open("A dupla")}
        >
          <Users />
          <span>{data.names.join(" & ")}</span>
          <ChevronDown size={15} />
        </button>
        <nav>
          {[History, Heart, Eye].map((Icon, i) => {
            const k = Object.keys(collections)[i] as keyof typeof collections;
            return (
              <button key={k} title={collections[k]} onClick={() => open(k)}>
                <Icon />
                <span>{collections[k]}</span>
              </button>
            );
          })}
        </nav>
        <div className="flex gap-2">
          <button
            title={data.sound ? "Desativar som" : "Ativar som"}
            onClick={() => patch({ sound: !data.sound })}
          >
            {data.sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            title="Tela cheia"
            onClick={async () => {
              try {
                await (document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen());
              } catch {
                msg("Tela cheia indisponível neste navegador.");
              }
            }}
          >
            <Maximize />
          </button>
        </div>
      </header>
      <section className="hero">
        <div className="eyebrow">
          <Clapperboard size={17} /> ROLETA DE FILMES
        </div>
        <h1>
          Cinema <em>ou</em> <b>Sofrimento</b>
        </h1>
        <div className="tabs">
          {[Popcorn, Skull, Shuffle, Dice6].map((Icon, i) => (
            <button
              key={i}
              aria-pressed={i === mode}
              disabled={busy}
              onClick={() => change(i)}
            >
              <Icon />
              {modes[i]}
            </button>
          ))}
        </div>
        {mode === 1 && (
          <button
            className="casino"
            disabled={busy}
            aria-pressed={casino}
            onClick={() => {
              setIndiaOnly(!casino);
              msg("");
              setStrip(casino ? initial(true) : initial(true, false, "India"));
            }}
          >
            <Dice6 />
            Cassino Indiano <span>{casino ? "Só Índia" : "Ativar"}</span>
          </button>
        )}
        {mode === 3 && (
          <div className="odds">
            5 de Cinema · 1 de Sofrimento · chances iguais
          </div>
        )}
      </section>
      <div className="stage">
        <div ref={rail} className="rail">
          {strip.map((film, i) => (
            <div className="poster" key={film.id + "-" + i}>
              <strong>{film.title}</strong>
              <Poster m={film} />
            </div>
          ))}
        </div>
        <div className="focus"></div>
      </div>
      <div className="controls">
        <button disabled={busy} className="spin" onClick={draw}>
          <Dices />
          {busy ? "Sorteando…" : "Sortear filme"}
        </button>
        <div className="options">
          <button disabled={busy} onClick={() => open("Filtros")}>
            <SlidersHorizontal />
            Filtros {count || ""}
          </button>
          <button
            role="switch"
            aria-checked={data.avoid}
            disabled={busy}
            onClick={() => patch({ avoid: !data.avoid })}
          >
            <i />
            Evitar repetidos
          </button>
        </div>
        <p role="status">{message}</p>
      </div>
      <footer>
        <button onClick={() => open("A dupla")}>
          <Ticket /> Quem escolhe?
        </button>
        <button onClick={() => open("Estatísticas")}>
          <Trophy />
          Estatísticas
        </button>
        <button onClick={() => open("Créditos")}>
          <Film /> Créditos
        </button>
      </footer>
      <dialog
        ref={dialog}
        style={
          tier
            ? {
                borderColor: tier.color,
                boxShadow: "0 0 50px " + tier.color + "40",
              }
            : undefined
        }
        onCancel={() => open("")}
        onClick={(e) => {
          if (e.target === dialog.current) open("");
        }}
      >
        {panel === "Filme" && reveal && m && (
          <Reveal score={m.score} sound={data.sound ? audio : undefined} />
        )}
        <article>
          <button
            className="close"
            aria-label="Fechar"
            onClick={() => open("")}
          >
            <X />
          </button>
          <h2>
            {collections[panel as keyof typeof collections] ||
              (panel === "Filme" ? m?.title : panel)}
          </h2>
          {panel === "Bingo Trash" && m && data.sessions[m.id] && (
            <SessionPanel
              title={m.title}
              session={data.sessions[m.id]}
              names={data.names}
              save={(next) => saveSession(m.id, next)}
              back={() => result(m)}
            />
          )}
          {panel === "Estatísticas" && (
            <>
              <div className="metrics">
                {[
                  [data.history.length, "Sorteios"],
                  [data.seen.length, "Assistidos"],
                  [summary.bad, "Sofrimentos"],
                  [data.refused, "Desistências"],
                  [
                    Object.values(data.sessions).filter(
                      (s) => completed(s.marks).length,
                    ).length,
                    "Filmes com bingo",
                  ],
                ].map(([n, l]) => (
                  <div key={l}>
                    <strong>{n}</strong>
                    {l}
                  </div>
                ))}
              </div>
              <p>
                Desistências em desafios ·{" "}
                {data.names
                  .map(
                    (n, i) =>
                      n +
                      " (" +
                      Object.values(data.sessions).filter((s) => s.loser === i)
                        .length +
                      ")",
                  )
                  .join(" · ")}
              </p>
              <p>
                Tempo em Sofrimento · {Math.floor(summary.minutes / 60)}h{" "}
                {summary.minutes % 60}min
              </p>
              {summary.split && (
                <p>
                  Maior diferença de notas · {summary.split.title} (
                  {summary.split.gap} pts)
                </p>
              )}
              <h3>
                <Trophy size={18} /> Conquistas · {summary.unlocked.length}/
                {summary.badges.length}
              </h3>
              {summary.badges.map(([name, desc]) => (
                <div className="badge" key={name}>
                  {summary.unlocked.includes(name) ? (
                    <Check color="var(--gold)" />
                  ) : (
                    <span>○</span>
                  )}
                  <div>
                    <strong>{name}</strong>
                    <small>{desc}</small>
                  </div>
                </div>
              ))}
              <p>
                Dados deste navegador. Sorteios incluem os últimos mil
                registros. O tempo soma as durações conhecidas.
              </p>
            </>
          )}
          {panel === "A dupla" && (
            <>
              {data.names.map((name, i) => (
                <label key={i}>
                  Participante {i + 1}
                  <input
                    value={name}
                    maxLength={12}
                    onChange={(e) => {
                      choose("");
                      patch({
                        names: data.names.map((n, j) =>
                          i === j ? e.target.value : n,
                        ),
                      });
                    }}
                    onBlur={() => {
                      if (!name.trim())
                        patch({
                          names: data.names.map((n, j) =>
                            i === j ? defaults.names[j] : n,
                          ),
                        });
                    }}
                  />
                </label>
              ))}
              <button
                className="primary"
                onClick={() => choose(pick(data.names))}
              >
                <Dices /> Sortear quem escolhe
              </button>
              {who && <h3>{who} escolhe hoje!</h3>}
              {typeof navigator.vibrate === "function" && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={data.vibration}
                    onChange={(e) => patch({ vibration: e.target.checked })}
                  />
                  Vibrar durante o sorteio
                </label>
              )}
              <p>Desistências da dupla · {data.refused}</p>
            </>
          )}
          {panel === "Filtros" && (
            <>
              <div className="grid grid-cols-2 gap-x-4">
                {select(
                  "genre",
                  "Gênero",
                  Object.fromEntries(
                    Object.keys(genres).map((k, i) => [
                      k,
                      [
                        "Ação",
                        "Aventura",
                        "Animação",
                        "Comédia",
                        "Crime",
                        "Documentário",
                        "Drama",
                        "Família",
                        "Fantasia",
                        "História",
                        "Terror",
                        "Música",
                        "Mistério",
                        "Romance",
                        "Ficção científica",
                        "Suspense",
                        "Guerra",
                        "Faroeste",
                      ][i],
                    ]),
                  ),
                )}
                {select(
                  "country",
                  "País",
                  pairs(Object.keys(countries), (x) => countryName(x)!),
                )}
                {select(
                  "decade",
                  "Década",
                  pairs(
                    Array.from({ length: 11 }, (_, i) => String(2020 - i * 10)),
                  ),
                )}
                {select("time", "Duração", {
                  "90": "Até 90 min",
                  "120": "91 a 120 min",
                  long: "Mais de 120 min",
                })}
                {select(
                  "lang",
                  "Idioma",
                  pairs(
                    [
                      "pt",
                      "en",
                      "hi",
                      "ta",
                      "te",
                      "ja",
                      "ko",
                      "fr",
                      "it",
                      "es",
                      "de",
                      "zh",
                      "tr",
                    ],
                    (x) => language.of(x)!,
                  ),
                )}
                {mode !== 0 &&
                  select(
                    "level",
                    "Sofrimento",
                    pairs(["Ruim", "Horrível", "Inassistível"]),
                  )}
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={casino}
                  checked={activeFilters.country === "India"}
                  onChange={(e) =>
                    filter({
                      ...filters,
                      country: e.target.checked ? "India" : "",
                    })
                  }
                />{" "}
                Apenas filmes indianos
              </label>
              {mode !== 0 && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={data.preferTrash}
                    onChange={(e) => patch({ preferTrash: e.target.checked })}
                  />
                  Priorizar filmes tão ruins que fazem rir
                </label>
              )}
              <div className="flex gap-4">
                <button
                  className="shrink-0 whitespace-nowrap px-2"
                  onClick={() => {
                    filter({});
                    if (casino) {
                      setIndiaOnly(false);
                      setStrip(initial(true));
                    }
                  }}
                >
                  Limpar
                </button>
                <button className="primary" onClick={() => open("")}>
                  Concluir
                </button>
              </div>
            </>
          )}
          {(panel === "history" || panel === "favorites" || panel === "seen") &&
            (data[panel].length ? (
              data[panel].map((x, i) => (
                <button className="row" key={i} onClick={() => result(x)}>
                  <Poster m={x} />
                  {x.title} ({x.year})
                </button>
              ))
            ) : (
              <p>Nenhum filme por aqui ainda.</p>
            ))}
          {panel === "Filme" && m && (
            <>
              {tier && (
                <div
                  className="rarity"
                  style={{
                    color: tier.color,
                    animationName: "award-" + tier.motion,
                  }}
                >
                  <Star size={17} fill="currentColor" />
                  {tier.label}
                </div>
              )}
              {m.russian && (
                <p>
                  Roleta Russa ·{" "}
                  {m.score <= 4.5
                    ? "Caiu o único de Sofrimento!"
                    : "Vocês escaparam!"}
                </p>
              )}
              <div className="info">
                <Poster m={m} />
                <div>
                  <h3>
                    <Star size={16} fill="currentColor" />{" "}
                    {m.score.toLocaleString("pt-BR")} · TMDB
                  </h3>
                  <p>
                    {[
                      m.year,
                      m.minutes && m.minutes + " min",
                      m.country.split(", ").map(countryName).join(", "),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {m.score <= 4.5 && (
                    <h3>
                      {level(m.score)} ·{" "}
                      {m.score < 2
                        ? "Fujam enquanto podem"
                        : m.score < 3.5
                          ? "Teste de amizade"
                          : "Dá pra rir"}
                    </h3>
                  )}
                  {m.score <= 4.5 && m.reason && (
                    <p className="trash-hint">
                      Potencial de risada · {m.reason}
                    </p>
                  )}
                  <p>{m.plot || "Sinopse indisponível."}</p>
                </div>
              </div>
              {m.score > 0 && m.score <= 4.5 && (
                <div className="pain">
                  <div>
                    Sofrimento{" "}
                    <strong>{pain(m.score).toLocaleString("pt-BR")}/10</strong>
                  </div>
                  <meter
                    min="0"
                    max="10"
                    value={pain(m.score)}
                    aria-label="Sofrimento"
                  />
                  <small>10 menos a nota do TMDB</small>
                  <button className="primary" onClick={() => bingo(m)}>
                    <Grid3X3 />
                    {data.sessions[m.id] ? "Continuar bingo" : "Bingo Trash"} e
                    desafio
                  </button>
                </div>
              )}
              <div className="actions">
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={
                    m.video
                      ? "https://www.youtube.com/watch?v=" + m.video
                      : "https://www.youtube.com/results?search_query=" +
                        encodeURIComponent(
                          m.title + " " + m.year + " trailer oficial",
                        )
                  }
                >
                  <Play />
                  {m.video ? "Trailer" : "Buscar trailer"}
                </a>
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={
                    m.url ||
                    "https://www.themoviedb.org/movie/" +
                      m.id +
                      "/watch?locale=BR"
                  }
                >
                  Onde assistir no Brasil ↗
                </a>
                <button onClick={() => toggle("favorites", m)}>
                  <Heart fill={fav ? "currentColor" : "none"} />
                  {fav ? "Favorito" : "Favoritar"}
                </button>
                <button onClick={() => toggle("seen", m)}>
                  {seen ? <Check /> : <Eye />}
                  {seen ? "Assistido" : "Já assisti"}
                </button>
                <button
                  onClick={async () => {
                    const url =
                      location.origin + location.pathname + "?filme=" + m.id;
                    try {
                      await navigator.clipboard.writeText(url);
                      copy(true);
                    } catch {
                      prompt("Copie o link", url);
                    }
                  }}
                >
                  <Share2 />
                  {copied ? "Link copiado" : "Compartilhar"}
                </button>
              </div>
              {m.providers?.length ? (
                <p>Streaming · {m.providers.join(", ")} (JustWatch)</p>
              ) : null}
              {seen && (
                <div className="grid grid-cols-2 gap-3">
                  {data.names.map((name, i) => {
                    const k = m.id + "-" + i;
                    return (
                      <label key={k}>
                        Nota de {name}
                        <select
                          value={data.ratings[k] ?? ""}
                          onChange={(e) =>
                            patch({
                              ratings: { ...data.ratings, [k]: e.target.value },
                            })
                          }
                        >
                          <option value="">Sem nota</option>
                          {Array.from({ length: 11 }, (_, i) => (
                            <option key={i}>{i}</option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
              )}
              <button
                className="refuse"
                onClick={() => {
                  if (m.score <= 4.5 && data.sessions[m.id]) {
                    bingo(m);
                    return;
                  }
                  patch({ refused: data.refused + 1 });
                  msg("Desistências da dupla · " + (data.refused + 1));
                  open("");
                }}
              >
                <Skull />
                {m.score <= 4.5 && data.sessions[m.id]?.loser !== undefined
                  ? "Ver desistência do desafio"
                  : "Me recuso a assistir isso"}
              </button>
            </>
          )}
          {panel === "Créditos" && (
            <>
              <a href="https://www.themoviedb.org">
                <img width="112" alt="TMDB" src="/tmdb.svg" />
              </a>
              <p>
                This product uses the TMDB API but is not endorsed or certified
                by TMDB.
              </p>
              <p>
                Disponibilidade de streaming por JustWatch. O catálogo local
                contém dados históricos e sinopses em inglês. Notas e ofertas
                podem mudar.
              </p>
            </>
          )}
        </article>
      </dialog>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
