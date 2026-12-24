import { TieReel, useTie } from "./TieReel";
import { changeList, cleanList, type Suggestion } from "./suggestions";
import { Custom, asMovie } from "./Custom";
import { illuminate } from "./ambient";
import { ListPlus } from "lucide-react";
import { Watch } from "./Watch";
import { restore } from "./restore";
import { unanimous, approved } from "./watch";
import { roomNow, pickDuration, startDelay } from "./roomClock";
import { Turn, useTurn } from "./Turn";
import type { RoomUI } from "./Online";
import { roundRandom, listReel } from "./movies";
import { lazy, Suspense } from "react";
import { Radio, Settings, Vibrate, Hourglass } from "lucide-react";
import { CastPicker } from "./CastPicker";
import { activeIds, nameOf } from "./cast";
import { lines, casinoTier, spectacle } from "./casino";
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
  Sparkles,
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
  Film,
} from "lucide-react";
import "@fontsource/bebas-neue/latin-400.css";
import "@fontsource-variable/manrope/index.css";
import "./style.css";
import {
  catalog,
  animeCovers,
  preview,
  isAnime,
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
  if (!m.poster && !ids.has(m.id)) return null;
  return (
    <img
      alt={m.title}
      src={
        ids.has(m.id)
          ? "/" + m.id + ".jpg"
          : "https://image.tmdb.org/t/p/w342" + m.poster
      }
      onLoad={(e) => {
        e.currentTarget.dataset.loaded = "true";
        e.currentTarget.style.opacity = "1";
      }}
      onError={(e) => {
        e.currentTarget.dataset.loaded = "error";
        e.currentTarget.style.opacity = "0";
      }}
    />
  );
}
const defaults = restore(null);
function load() {
  try {
    return restore(JSON.parse(localStorage.duo));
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
const modes = [
  "Cinema",
  "Sofrimento",
  "Surpresa",
  "Roleta Russa",
  "Cassino Indiano",
  "Personalizada",
];
const collections = {
  history: "Histórico",
  favorites: "Favoritos",
  seen: "Assistidos",
};
function App({ online: session }: { online?: RoomUI }) {
  const groupKey =
    session && "cineGroup:" + session.user + ":" + session.room.id;
  const [data, save] = useState(() => {
      const base = load();
      if (!groupKey) return base;
      let group;
      try {
        group = JSON.parse(sessionStorage.getItem(groupKey) || "null");
      } catch {}
      const restored = restore(group);
      const validGroup =
        Array.isArray(group?.ids) &&
        group.ids.every((id: unknown) => typeof id === "string") &&
        group.ids.length === group.names?.length &&
        Array.isArray(group.names) &&
        group.names.every((n: unknown) => typeof n === "string");
      return {
        ...base,
        names: validGroup ? group.names : [],
        inactive: [],
        director: null,
        sessions: restored.sessions,
        ratings: restored.ratings,
        ids: validGroup ? group.ids : [],
      } as typeof defaults & { ids?: string[] };
    }),
    [mode, setMode] = useState(0),
    [bad, setBad] = useState(false),
    [drawing, spin] = useState(false),
    [playingRound, setPlayingRound] = useState(false),
    [strip, setStrip] = useState(() => initial(false)),
    [message, msg] = useState(""),
    [panel, open] = useState(""),
    [movie, show] = useState<Movie>(),
    [filters, filter] = useState<Filters>({}),
    [copied, copy] = useState(false);
  const rail = useRef<HTMLDivElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const [reveal, setReveal] = useState(false);
  useEffect(() => {
    if (!session) return;
    const players = session.room.players;
    save((prev) => {
      const old = (prev as typeof defaults & { ids?: string[] }).ids ?? [];
      const ids = Array.from(new Set([...old, ...Object.keys(players)]));
      const names = ids.map((id, i) => players[id] ?? prev.names[i]);
      const inactive = ids.flatMap((id, i) => (players[id] ? [] : [i]));
      return { ...prev, ids, names, inactive };
    });
  }, [JSON.stringify(session?.room.players)]);
  const prefs = useRef(data);
  prefs.current = data;

  const busy = drawing || playingRound;
  const [localList, setLocalList] = useState<Suggestion[]>(() => {
    try {
      const items = JSON.parse(localStorage.cineList);
      return cleanList(items);
    } catch {
      return [];
    }
  });
  const currentList = useRef(localList);
  const [temporary, setTemporary] = useState(false);
  useEffect(() => {
    if (session) return;
    function sync(e: StorageEvent) {
      if (e.storageArea !== localStorage || e.key !== "cineList") return;
      try {
        currentList.current = cleanList(JSON.parse(e.newValue ?? "[]"));
        setLocalList(currentList.current);
        setTemporary(false);
      } catch {
        setTemporary(true);
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [!!session]);
  const suggestions = session
    ? Object.values(session.room.suggestions ?? {})
    : localList;
  const customFilms = suggestions.map(asMovie);
  function excludedFromList() {
    if (!data.avoid) return new Set<number>();
    return new Set(
      session
        ? (session.room.list_seen ?? [])
        : [...data.history, ...data.seen].map((m) => m.id),
    );
  }
  function editList({ id, title, year, poster }: Suggestion, remove: boolean) {
    const item = { id, title, year, poster };
    if (session) {
      void session.suggest(item, remove);
      return;
    }
    const next = changeList(currentList.current, item, remove);
    currentList.current = next;
    setLocalList(next);
    try {
      localStorage.cineList = JSON.stringify(next);
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
  }
  useEffect(() => {
    if (mode === 5 && !busy) setStrip(preview(customFilms, strip[3]?.id));
  }, [mode, suggestions.map((s) => s.id).join(",")]);
  useEffect(() => {
    if (rail.current && strip.length <= 7) illuminate(rail.current, 3, true);
  }, [strip]);
  const casino = mode === 4;
  const activeFilters = casino
    ? { ...filters, country: "India", casino: "1", level: "" }
    : filters;
  const roster = activeIds(data);
  const groupLabel =
    data.director !== null
      ? nameOf(data, data.director) + " escolhe"
      : roster.length === 2
        ? roster.map((i) => nameOf(data, i)).join(" & ")
        : roster.length + " participantes";
  const summary = stats(data);
  const patch = (p: Partial<typeof defaults>) => save((d) => ({ ...d, ...p }));
  useEffect(() => {
    try {
      if (summary.unlocked.length > data.unlocked.length)
        patch({ unlocked: summary.unlocked });
      if (groupKey) {
        const { names, inactive, director, sessions, ratings, ids, ...shared } =
          data as typeof defaults & { ids?: string[] };
        sessionStorage.setItem(
          groupKey,
          JSON.stringify({ names, sessions, ratings, ids }),
        );
        localStorage.duo = JSON.stringify({ ...load(), ...shared });
      } else localStorage.duo = JSON.stringify(data);
    } catch {
      msg("Armazenamento local indisponível.");
    }
  }, [data]);
  const tie = useTie(session?.room.spinner ? null : session?.room.tie_draw);
  useEffect(() => {
    if (panel || tie) {
      dialog.current?.showModal();
      if (dialog.current) dialog.current.scrollTop = 0;
      if (!reduced())
        gsap.fromTo(
          dialog.current,
          { opacity: 0, y: 20, scale: 0.96 },
          { opacity: 1, y: 0, scale: 1, duration: 0.32 },
        );
    } else dialog.current?.close();
  }, [panel, tie?.at]);
  useEffect(() => {
    const id = Number(new URLSearchParams(location.search).get("filme"));
    if (id)
      detail(id).then((m) =>
        m
          ? result(
              new URLSearchParams(location.search).get("modo") === "cassino" &&
                m.country
                  .split(", ")
                  .some((c) => c === "India" || c === "Índia") &&
                eligible(m, true, { casino: "1" })
                ? { ...m, casino: true, reason: spectacle(m) }
                : m,
            )
          : msg("Filme indisponível no catálogo local."),
      );
  }, []);
  function result(m: Movie, fresh = false) {
    setReveal(fresh);
    show(m);
    copy(false);
    open("Filme");
  }
  function resetPreview(i: number, genre: string) {
    setStrip(
      genre === "Anime"
        ? preview(animeCovers, strip[3]?.id)
        : i === 4
          ? initial(true, false, "India")
          : initial(i === 1, i >= 2),
    );
  }
  function change(i: number) {
    setMode(i);
    setBad(i === 1);
    msg("");
    if (i === 5) setStrip(preview(customFilms, strip[3]?.id));
    else resetPreview(i, filters.genre);
    if (!reduced())
      gsap.fromTo(
        ".stage",
        {
          opacity: 0.35,
          y: i === 1 ? -14 : 10,
          x: [0, 0, 32, -24, 0, 0][i],
          scale: i === 4 ? 0.89 : 1,
        },
        { opacity: 1, y: 0, x: 0, scale: 1, duration: 0.45, overwrite: true },
      );
  }
  async function draw() {
    spin(true);
    msg("Preparando a sessão…");
    if (data.sound && window.AudioContext) {
      audio ??= new AudioContext();
      void audio.resume();
    }
    let suffering = mode === 2 ? Math.random() < 0.5 : mode === 1 || casino;
    const skip = new Set(
      data.avoid ? [...data.history, ...data.seen].map((m) => m.id) : [],
    );
    if (mode === 5) {
      msg("");
      if (customFilms.length < 2) {
        spin(false);
        open("Personalizada");
        return;
      }
      if (session) {
        await session.draw(5, [], data.avoid);
        spin(false);
        return;
      }
      const excluded = excludedFromList();
      const pool = customFilms.filter((m) => !excluded.has(m.id));
      if (!pool.length) {
        msg("Todos já saíram. Adicione filmes ou desative Evitar repetidos.");
        spin(false);
        return;
      }
      await animate(pick(pool), pool, 5, false, true);
      return;
    }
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
    if (mode === 3 && group.choice) suffering = group.choice.score <= 4.5;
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
    if (session) {
      msg("");
      await session.draw(
        mode,
        list.slice(0, 500).map((m) => m.id),
      );
      spin(false);
      return;
    }
    await animate(choice, list, mode, suffering, online);
  }
  const room = session?.room;
  const turn = useTurn(session);
  const guest = turn.enabled
    ? !turn.mine || turn.picking
    : !!session && !session.host;
  useEffect(() => {
    if (
      turn.enabled &&
      room?.picked_at &&
      roomNow() - Date.parse(room.picked_at) < pickDuration
    )
      open("Quem gira?");
    else if (!turn.enabled && panel === "Quem gira?") open("");
  }, [room?.picked_at, turn.enabled]);
  const pickTurn = turn.waiting && session?.host;

  const [lastRound, remember] = useState<Movie>();
  const frame = useRef(0);
  const accepted =
    room?.movie_id &&
    !room.spinner &&
    approved(room.players, room.votes, room.tie_accepted)
      ? room.movie_id
      : null;
  const announced = useRef("");
  useEffect(() => {
    if (!accepted) {
      announced.current = "";
      if (panel === "Onde assistir") open("");
      return;
    }
    const key = room?.id + ":" + room?.round_no;
    if (!busy && announced.current !== key) {
      announced.current = key;
      setReveal(false);
      open("Onde assistir");
    }
  }, [accepted, room?.round_no, busy, panel]);
  const [missingMovie, setMissingMovie] = useState(false);
  const [retryMovie, retry] = useState(0);
  useEffect(() => {
    if (!missingMovie) return;
    const retryOnline = () => retry((n) => n + 1);
    window.addEventListener("online", retryOnline);
    return () => window.removeEventListener("online", retryOnline);
  }, [missingMovie]);
  const running = useRef<gsap.core.Timeline | null>(null);
  useEffect(() => {
    if (!room) return;
    setMissingMovie(false);
    if (room.spinner) {
      msg("");
      setPlayingRound(false);
      setReveal(false);
      rail.current?.style.removeProperty("--step");
      return;
    }
    if (!room.movie_id) {
      if (room.round_no > 0) {
        rail.current?.style.removeProperty("--step");
        setPlayingRound(false);
        setReveal(false);
        remember(undefined);
        change(room.mode);
        if (turn.enabled) open("Quem gira?");
        else {
          open("");
          msg("Filme rejeitado. Gire novamente.");
        }
      }
      return;
    }
    let cancelled = false;
    const id = room.movie_id;
    if (approved(room.players, room.votes, room.tie_accepted)) {
      setPlayingRound(false);
      const indicated = room.mode === 5 && room.drawn_list?.[id];
      remember(
        indicated ? asMovie(indicated) : catalog.find((m) => m.id === id),
      );
      return;
    }
    open("");
    setMode(room.mode);
    setBad(room.mode === 1);
    setPlayingRound(true);
    msg("Preparando a sessão…");
    const snapshot = Object.values(room.drawn_list ?? {}).map(asMovie);
    const local =
      room.mode === 5
        ? snapshot.find((m) => m.id === id)
        : catalog.find((m) => m.id === id);
    Promise.resolve(local ?? detail(id)).then((choice) => {
      if (cancelled) return;
      if (!choice) {
        setPlayingRound(false);
        setMissingMovie(true);
        msg("Não foi possível carregar o filme.");
        return;
      }
      const suffering =
        room.mode !== 5 &&
        (room.mode === 1 || room.mode === 4 || choice.score <= 4.5);
      const covers = catalog.filter((m) =>
        room.mode === 4
          ? m.country.includes("India")
          : room.mode >= 2 || eligible(m, suffering, {}),
      );
      void animate(
        choice,
        room.mode === 5
          ? snapshot
          : isAnime(choice)
            ? animeCovers
            : covers.length >= 7
              ? covers
              : catalog,
        room.mode,
        suffering,
        room.mode === 5,
        room,
        () => cancelled,
      );
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame.current);
      running.current?.kill();
    };
  }, [room?.id, room?.round_no, room?.movie_id, room?.spinner, retryMovie]);
  async function animate(
    choice: Movie,
    list: Movie[],
    mode: number,
    suffering: boolean,
    online: boolean,
    round?: RoomUI["room"],
    cancelled = () => false,
  ) {
    const casino = mode === 4;
    const startTime = round ? Date.parse(round.drawn_at) + startDelay : 0;
    const elapsed = round ? (roomNow() - startTime) / 1000 : 0;
    const fresh = !round || elapsed < 6;
    const random = round
      ? roundRandom(choice.id + round.round_no * 7919)
      : Math.random;
    const details = online ? detail(choice.id) : Promise.resolve(choice);
    const slots =
      mode === 5 ? listReel(list, choice, random) : reel(list, choice, random);
    const { reverse, start, end, phases } = spinPlan(slots.length, random);
    const seedStrip =
      round && (mode === 5 || isAnime(choice))
        ? preview(list, undefined, random)
        : strip;
    const sequence = reverse
      ? [...slots.reverse(), ...seedStrip]
      : [...seedStrip, ...slots];
    const finalFrame = sequence.slice(end, end + 7);
    const el = rail.current!;
    const progress = { steps: start };
    let previous = start,
      lastPulse = 0;
    function renderStep() {
      const step = Math.round(progress.steps);
      el.style.setProperty("--step", String(progress.steps));
      illuminate(el, step + 3);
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
        tone(
          casino
            ? [294, 370, 440, 494, 587][step % 5]
            : mode >= 2
              ? 330
              : suffering
                ? 155
                : 540,
        );
      previous = step;
    }
    if (fresh && !reduced()) {
      flushSync(() => {
        setBad(mode === 1);
        setStrip(sequence);
        msg(
          casino
            ? pick(lines)
            : mode === 5
              ? "Entre as indicações…"
              : mode >= 2
                ? "Cinema ou sofrimento?"
                : suffering
                  ? pick(jokes)
                  : "A sorte está lançada…",
        );
      });
      renderStep();
      const timeline = gsap.timeline({ paused: true, onUpdate: renderStep });
      for (const phase of phases) timeline.to(progress, phase);
      running.current = timeline;
      if (round) {
        // Skip missed frames instead of extending the spin on slower devices.
        await new Promise<void>((done) => {
          const tick = () => {
            const seconds = Math.max(0, (roomNow() - startTime) / 1000);
            timeline.time(Math.min(seconds, timeline.duration()), false);
            if (seconds >= timeline.duration()) done();
            else frame.current = requestAnimationFrame(tick);
          };
          tick();
        });
      } else await timeline.play();
    }
    if (cancelled()) return;
    flushSync(() => {
      setStrip(finalFrame);
      setBad(suffering);
    });
    el.style.removeProperty("--step");
    const full = await details;
    if (cancelled()) return;
    const winner =
      full &&
      full.id === choice.id &&
      (mode === 5 ||
        eligible(full, suffering, {
          level: activeFilters.level,
          casino: activeFilters.casino,
        }))
        ? { ...full, plot: full.plot || choice.plot }
        : { ...choice };
    if (casino) {
      winner.casino = true;
      winner.reason = spectacle(choice) || undefined;
    }
    if (mode === 3) winner.russian = true;
    if (fresh && prefs.current.vibration && !reduced())
      navigator.vibrate?.(suffering ? [42, 65, 42] : [20, 45, 65]);
    if (!casino && suffering && data.preferTrash)
      winner.reason = trashReason(choice) || undefined;
    if (round) remember(winner);
    let recordRound = fresh;
    if (round && fresh) {
      const key = round.id + ":" + round.round_no;
      try {
        recordRound = localStorage.lastCineRound !== key;
        if (recordRound) localStorage.lastCineRound = key;
      } catch {
        /* Keep playing if storage is unavailable. */
      }
    }
    if (recordRound) {
      patch({ history: [winner, ...prefs.current.history].slice(0, 1000) });
    }
    msg(round || online || mode === 5 ? "" : "Catálogo local · TMDB");
    result(winner, fresh);
    if (round) setPlayingRound(false);
    else spin(false);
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
  const tier =
    panel === "Filme" && m
      ? m.casino
        ? casinoTier(m.score)
        : rarity(m.score)
      : undefined;
  const sessionKey = m?.casino ? -m.id : (m?.id ?? 0);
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
    const key = movie.casino ? -movie.id : movie.id;
    if (!data.sessions[key]) saveSession(key, newSession());
    setReveal(false);
    open(movie.casino ? "Bingo Indiano" : "Bingo Trash");
  }
  const count = Object.entries(activeFilters).filter(
    ([k, v]) =>
      v &&
      !(k === "lang" && filters.genre === "Anime") &&
      !(casino && ["country", "casino"].includes(k)) &&
      (k !== "level" || mode !== 0),
  ).length;
  const [expanded, expand] = useState("");
  useEffect(() => {
    expand("");
  }, [panel]);
  function select(
    key: string,
    label: string,
    options: Record<string, string | undefined>,
  ) {
    const animeLanguage = key === "lang" && filters.genre === "Anime";
    const value = animeLanguage ? "ja" : activeFilters[key] || "";
    const choices: Record<string, string | undefined> = {
      "": "Qualquer",
      ...options,
    };
    const shown = expanded === key;
    return (
      <div
        className="filter-field"
        onKeyDown={(e) => {
          if (shown && e.key === "Escape") {
            e.preventDefault();
            expand("");
            e.currentTarget.querySelector("button")?.focus();
          }
        }}
      >
        {label}
        <button
          className="filter-value"
          aria-label={label + ", " + choices[value]}
          disabled={animeLanguage || (casino && key === "country")}
          aria-expanded={shown}
          onClick={() => expand(shown ? "" : key)}
        >
          <span>{choices[value]}</span>
          <span aria-hidden="true">{shown ? "▴" : "▾"}</span>
        </button>
        {shown && (
          <div
            className="filter-list"
            role="group"
            aria-label={label}
            ref={(el) => {
              if (el) el.scrollIntoView({ block: "nearest" });
            }}
          >
            {["", ...Object.keys(options)].map((k) => (
              <button
                key={k}
                aria-pressed={value === k}
                onClick={(e) => {
                  e.currentTarget.parentElement?.parentElement
                    ?.querySelector("button")
                    ?.focus();
                  if (
                    key === "genre" &&
                    (k === "Anime" || filters.genre === "Anime")
                  )
                    resetPreview(mode, k);
                  filter({ ...filters, [key]: k });
                  expand("");
                }}
              >
                {choices[k]}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  async function toggleFullscreen() {
    try {
      await (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen());
    } catch {
      open("");
      msg("Tela cheia indisponível neste navegador.");
    }
  }
  const peoplePanel = room ? "Sala" : "Jogar";
  const pairs = (arr: string[], fn = (x: string) => x) =>
    Object.fromEntries(arr.map((x) => [x, fn(x)]));
  return (
    <main
      data-local={!session}
      data-mode={mode}
      data-spinning={busy}
      className={casino ? "masala" : bad ? "bad" : mode >= 2 ? "surprise" : ""}
    >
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
      <header inert={busy}>
        {room ? (
          <button className="play-online" onClick={() => open("Sala")}>
            <Radio />
            {room.code}
          </button>
        ) : (
          configured && (
            <a href="?online" className="play-online">
              <Radio /> Online
            </a>
          )
        )}
        <button
          aria-label={
            room ? "Participantes da sala" : "Participantes · " + groupLabel
          }
          className="duo"
          onClick={() => open(room ? "Sala" : "Quem escolhe?")}
        >
          <Users />
          <span>
            {room ? Object.keys(room.players).length + " na sala" : groupLabel}
          </span>
          <ChevronDown size={15} />
        </button>

        <nav aria-label="Navegação principal">
          <button
            className="mobile-only"
            aria-pressed={panel === peoplePanel || panel === "Quem escolhe?"}
            aria-label={
              session
                ? session.live
                  ? "Sala, ao vivo"
                  : "Sala, sincronizando"
                : configured
                  ? "Jogar local ou online"
                  : "Jogar"
            }
            onClick={() => open(peoplePanel)}
          >
            <span className="play-icon" data-live={session?.live}>
              {!room && configured ? <Radio /> : <Users />}
            </span>
            <span>{room ? "Sala" : "Jogar"}</span>
          </button>
          {[History, Heart, Eye].map((Icon, i) => {
            const k = Object.keys(collections)[i] as keyof typeof collections;
            return (
              <button
                key={k}
                aria-pressed={panel === k}
                title={collections[k]}
                onClick={() => open(k)}
              >
                <Icon />
                <span>{collections[k]}</span>
              </button>
            );
          })}
          <button
            className="mobile-only"
            aria-pressed={panel === "Ajustes"}
            onClick={() => open("Ajustes")}
          >
            <Settings />
            <span>Ajustes</span>
          </button>
        </nav>
        <div className="flex gap-2">
          <button
            title="Estatísticas"
            aria-label="Estatísticas"
            onClick={() => open("Estatísticas")}
          >
            <Trophy />
          </button>
          <button
            title={data.sound ? "Desativar som" : "Ativar som"}
            onClick={() => patch({ sound: !data.sound })}
          >
            {data.sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            title="Ajustes"
            aria-label="Ajustes"
            onClick={() => open("Ajustes")}
          >
            <Settings />
          </button>
          <button title="Tela cheia" onClick={toggleFullscreen}>
            <Maximize />
          </button>
        </div>
      </header>
      <section className="hero">
        <div className="eyebrow">
          <Clapperboard size={17} /> ROLETA DE FILMES
        </div>
        <h1>
          <span>Cinema</span> <em>ou</em> <b>Sofrimento</b>
        </h1>
        <div className="tabs">
          {[Popcorn, Skull, Shuffle, Dice6, Sparkles, ListPlus].map(
            (Icon, i) => (
              <button
                key={i}
                aria-pressed={i === mode}
                disabled={busy || (guest && i !== 5)}
                onClick={() => {
                  if (i === 5) {
                    if (!guest) change(i);
                    open("Personalizada");
                  } else change(i);
                }}
              >
                <Icon />
                {modes[i]}
              </button>
            ),
          )}
        </div>
        {casino && (
          <div className="odds">Índia · até 6,5 no TMDB · ação em destaque</div>
        )}
        {mode === 3 && (
          <div className="odds">
            5 de Cinema · 1 de Sofrimento · chances iguais
          </div>
        )}
      </section>
      <div className="stage">
        <div className="ambient" aria-hidden="true" />
        {mode === 5 && !strip.length && (
          <button className="add-first" onClick={() => open("Personalizada")}>
            <ListPlus />
            Indicar filmes
          </button>
        )}
        <div className="reel-window">
          <div
            ref={rail}
            className="rail"
            onLoad={(e) => {
              if (
                !busy &&
                rail.current?.children[3]?.contains(e.target as Node)
              )
                illuminate(rail.current!, 3, true);
            }}
          >
            {strip.map((film, i) => (
              <div
                className="poster"
                style={{ "--slot": i - 3 } as React.CSSProperties}
                key={film.id + "-" + i}
              >
                <strong>{film.title}</strong>
                <Poster m={film} />
              </div>
            ))}
          </div>
        </div>
        <div className="focus"></div>
      </div>
      <div className={room && !busy ? "controls round-panel" : "controls"}>
        {guest && !pickTurn && room && !busy ? (
          <div className="round-wait" role="status">
            <Hourglass aria-hidden="true" />
            <div>
              <strong>
                {turn.picking
                  ? "Sorteando a vez…"
                  : room.spinner
                    ? "Aguardando o giro"
                    : "Aguardando sorteio"}
              </strong>
              <span>
                {turn.picking ? (
                  "Quem vai girar?"
                ) : room.spinner ? (
                  <>
                    É a vez de{" "}
                    <b translate="no">{room.players[room.spinner]}</b>
                  </>
                ) : (
                  "O anfitrião vai sortear quem gira."
                )}
              </span>
            </div>
          </div>
        ) : (
          <button
            disabled={
              busy ||
              session?.busy ||
              (pickTurn ? !turn.canPick : guest || (!!room && !turn.canRoll))
            }
            className="spin"
            onClick={pickTurn ? session.pick : draw}
          >
            <Dices />
            {busy
              ? "Sorteando…"
              : pickTurn
                ? "Sortear quem gira"
                : "Sortear filme"}
          </button>
        )}
        {!guest && (
          <div className="options">
            {mode === 5 ? (
              <button disabled={busy} onClick={() => open("Personalizada")}>
                <ListPlus />
                Lista ({suggestions.length})
              </button>
            ) : (
              <button disabled={busy} onClick={() => open("Filtros")}>
                <SlidersHorizontal />
                Filtros {count || ""}
              </button>
            )}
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
        )}
        <p role="status">{session?.error || message}</p>
        {missingMovie && !accepted && !busy && (
          <button disabled={session?.busy} onClick={() => retry((n) => n + 1)}>
            Carregar filme novamente
          </button>
        )}
        {session && room && !busy && (
          <div className="round-links">
            <button
              className="room-signal"
              data-live={session.live}
              onClick={() => open("Sala")}
              title="Sala e convite"
            >
              <i aria-hidden="true" />
              {session.live
                ? "Ao vivo · " + Object.keys(room.players).length + "/12"
                : "Conectando…"}
            </button>
            {room.movie_id && !room.spinner && (
              <button
                onClick={() =>
                  accepted
                    ? open("Onde assistir")
                    : lastRound?.id === room.movie_id
                      ? result(lastRound)
                      : open("Votação")
                }
              >
                <Film /> {accepted ? "Onde assistir" : "Votação"}
              </button>
            )}
            {!turn.enabled && !room.movie_id && (
              <button onClick={() => open("Sala")}>
                <Users /> Convidar
              </button>
            )}
            {turn.enabled && (
              <button onClick={() => open("Quem gira?")}>
                <Dices />{" "}
                {room.spinner && !turn.picking
                  ? session.host && turn.canPass
                    ? "Passar vez"
                    : turn.mine
                      ? "Sua vez de girar"
                      : "Quem gira?"
                  : "Quem gira?"}
              </button>
            )}
          </div>
        )}
      </div>
      <dialog
        data-premiere={panel === "Filme" && reveal}
        ref={dialog}
        style={
          tier
            ? {
                borderColor: tier.color,
                boxShadow: "0 0 50px " + tier.color + "40",
              }
            : undefined
        }
        onCancel={(e) => (tie ? e.preventDefault() : open(""))}
        onClick={(e) => {
          if (!tie && e.target === dialog.current) open("");
        }}
      >
        {tie && room && <TieReel key={tie.at} draw={tie} votes={room.votes} />}
        {!tie && panel === "Filme" && reveal && m && (
          <Reveal
            casino={m.casino}
            score={m.score}
            sound={data.sound ? audio : undefined}
          />
        )}
        <article hidden={!!tie}>
          <button
            className="close"
            aria-label="Fechar"
            onClick={() => open("")}
          >
            <X />
          </button>
          <h2>
            {panel === "Sala"
              ? "Sala e convite"
              : collections[panel as keyof typeof collections] ||
                (panel === "Filme" ? m?.title : panel)}
          </h2>
          {panel === "Quem gira?" && session && (
            <>
              {room?.tie_accepted === false && !room.spinner && (
                <p role="status">
                  {room.tie_draw
                    ? room.tie_draw.names[room.tie_draw.winner] +
                      " votou contra no desempate. Filme rejeitado."
                    : "Filme rejeitado no desempate."}
                </p>
              )}
              <Turn session={session} turn={turn} close={() => open("")} />
            </>
          )}
          {panel === "Personalizada" && (
            <Custom
              items={suggestions}
              excluded={excludedFromList()}
              temporary={temporary}
              session={session}
              edit={editList}
              close={() => open("")}
            />
          )}
          {panel === "Jogar" && (
            <div className="play-menu">
              <button onClick={() => open("Quem escolhe?")}>
                <Users />
                <span>
                  Jogar localmente<small>Sortear quem escolhe o filme</small>
                </span>
                <ChevronDown />
              </button>
              {configured && (
                <a href="?online">
                  <Radio />
                  <span>
                    Jogar online<small>Criar ou entrar em uma sala</small>
                  </span>
                  <ChevronDown />
                </a>
              )}
            </div>
          )}
          {panel === "Sala" && session?.lobby()}
          {panel === "Onde assistir" && accepted && (
            <Watch
              key={accepted}
              majority={!!room && !unanimous(room.players, room.votes)}
              tie={room?.tie_accepted === true}
              voter={room?.tie_draw?.names[room.tie_draw.winner]}
              id={accepted}
              film={lastRound?.id === accepted ? lastRound : undefined}
              back={result}
            />
          )}
          {panel === "Votação" && session?.ballot}
          {(panel === "Bingo Trash" || panel === "Bingo Indiano") &&
            m &&
            data.sessions[sessionKey] && (
              <SessionPanel
                casino={m.casino}
                title={m.title}
                session={data.sessions[sessionKey]}
                names={data.names}
                active={roster}
                save={(next) => saveSession(sessionKey, next)}
                back={() => result(m)}
              />
            )}
          {panel === "Ajustes" && (
            <div className="preferences">
              <button
                className="row"
                role="switch"
                aria-label="Som"
                aria-checked={data.sound}
                onClick={() => patch({ sound: !data.sound })}
              >
                {data.sound ? <Volume2 /> : <VolumeX />} Som{" "}
                <span>{data.sound ? "Ligado" : "Desligado"}</span>
              </button>
              <button
                className="row"
                role="switch"
                aria-label="Vibração"
                aria-checked={data.vibration}
                onClick={() => patch({ vibration: !data.vibration })}
              >
                <Vibrate /> Vibração{" "}
                <span>{data.vibration ? "Ligada" : "Desligada"}</span>
              </button>
              <button className="row" onClick={toggleFullscreen}>
                <Maximize /> Tela cheia
              </button>
              <button className="row" onClick={() => open("Estatísticas")}>
                <Trophy /> Estatísticas
              </button>
              <button className="row" onClick={() => open("Créditos")}>
                <Film /> Créditos
              </button>
            </div>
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
                      nameOf(data, i) +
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
          {panel === "Quem escolhe?" && (
            <>
              <CastPicker
                cast={data}
                save={patch}
                vibrate={data.vibration}
                play={(hz, duration) => {
                  if (!prefs.current.sound || !window.AudioContext) return;
                  audio ??= new AudioContext();
                  if (audio.state === "suspended") void audio.resume();
                  tone(hz, duration);
                }}
              />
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
              <p>Desistências do grupo · {data.refused}</p>
            </>
          )}
          {panel === "Filtros" && (
            <>
              <div className="grid grid-cols-2 gap-x-4">
                {select(
                  "genre",
                  "Gênero",
                  Object.fromEntries(
                    Object.keys(genres).flatMap((k, i) => [
                      [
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
                      ],
                      ...(k === "Animation" ? [["Anime", "Anime"]] : []),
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
                {!casino &&
                  mode !== 0 &&
                  select(
                    "level",
                    "Sofrimento",
                    pairs(["Ruim", "Horrível", "Inassistível"]),
                  )}
              </div>
              {!casino && (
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
              )}
              {!casino && mode !== 0 && (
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
                    expand("");
                    if (filters.genre === "Anime") resetPreview(mode, "");
                    filter({});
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
              {room?.movie_id === m.id &&
                !room.spinner &&
                (accepted ? (
                  <button
                    className="primary"
                    onClick={() => open("Onde assistir")}
                  >
                    Onde assistir
                  </button>
                ) : (
                  session?.ballot
                ))}
              <div className="info">
                <Poster m={m} />
                <div>
                  <h3>
                    <Star size={16} fill="currentColor" />{" "}
                    {m.score ? m.score.toLocaleString("pt-BR") : "Sem nota"} ·
                    TMDB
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
                  {!m.casino && m.score > 0 && m.score <= 4.5 && (
                    <h3>
                      {level(m.score)} ·{" "}
                      {m.score < 2
                        ? "Fujam enquanto podem"
                        : m.score < 3.5
                          ? "Teste de amizade"
                          : "Dá pra rir"}
                    </h3>
                  )}
                  {m.casino && (
                    <h3>Cassino Indiano{m.reason ? " · " + m.reason : ""}</h3>
                  )}
                  {!m.casino && m.score <= 4.5 && m.reason && (
                    <p className="trash-hint">
                      Potencial de risada · {m.reason}
                    </p>
                  )}
                  <p>{m.plot || "Sinopse indisponível."}</p>
                </div>
              </div>
              {m.score > 0 && (m.casino || m.score <= 4.5) && (
                <div className="pain">
                  {!m.casino && (
                    <>
                      <div>
                        Sofrimento{" "}
                        <strong>
                          {pain(m.score).toLocaleString("pt-BR")}/10
                        </strong>
                      </div>
                      <meter
                        min="0"
                        max="10"
                        value={pain(m.score)}
                        aria-label="Sofrimento"
                      />
                      <small>10 menos a nota do TMDB</small>
                    </>
                  )}
                  <button className="primary" onClick={() => bingo(m)}>
                    <Grid3X3 />
                    {data.sessions[sessionKey]
                      ? "Continuar bingo"
                      : m.casino
                        ? "Bingo Indiano"
                        : "Bingo Trash"}{" "}
                    e desafio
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
                <button
                  aria-pressed={fav}
                  className="favorite-action"
                  onClick={() => toggle("favorites", m)}
                >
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
                      location.origin +
                      location.pathname +
                      "?filme=" +
                      m.id +
                      (m.casino ? "&modo=cassino" : "");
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
                    if (data.inactive.includes(i)) return null;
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
              {!room && (
                <button
                  className="refuse"
                  onClick={() => {
                    if (
                      (m.casino || m.score <= 4.5) &&
                      data.sessions[sessionKey]
                    ) {
                      bingo(m);
                      return;
                    }
                    patch({ refused: data.refused + 1 });
                    msg("Desistências do grupo · " + (data.refused + 1));
                    open("");
                  }}
                >
                  <Skull />
                  {(m.casino || m.score <= 4.5) &&
                  data.sessions[sessionKey]?.loser !== undefined
                    ? "Ver desistência do desafio"
                    : "Me recuso a assistir isso"}
                </button>
              )}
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
const configured = !!(
  import.meta.env.VITE_SUPABASE_URL &&
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
);
const query = new URLSearchParams(location.search);
const Online = lazy(() => import("./Online"));
createRoot(document.getElementById("root")!).render(
  query.has("online") || query.has("sala") ? (
    <Suspense fallback={<main>Preparando a sala…</main>}>
      <Online Game={App} />
    </Suspense>
  ) : (
    <App />
  ),
);
