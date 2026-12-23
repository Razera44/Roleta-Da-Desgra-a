import { useState, useEffect, useRef, type ComponentType } from "react";
import { createClient } from "@supabase/supabase-js";
import { QRCodeSVG } from "qrcode.react";
import {
  Radio,
  Copy,
  Dices,
  Crown,
  ArrowLeft,
  LogOut,
  QrCode,
} from "lucide-react";
import { catalog, pool, russianPool, detail } from "./movies";
import type { Movie } from "./rules";
import "./online.css";

type Room = {
  id: string;
  code: string;
  host: string;
  players: Record<string, string>;
  votes: Record<string, boolean>;
  round_no: number;
  movie_id: number | null;
  mode: number;
  drawn_at: string;
  expires_at: string;
};
const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
const db =
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) &&
  key?.startsWith("sb_publishable_")
    ? createClient(url, key)
    : null;
const invite =
  new URLSearchParams(location.search).get("sala")?.toUpperCase() || "";
const link = (code: string) => location.origin + "/?sala=" + code;

export default function Online({
  modes,
  Poster,
}: {
  modes: string[];
  Poster: ComponentType<{ m: Movie }>;
}) {
  const [nick, name] = useState(localStorage.cineNick || ""),
    [code, enter] = useState(invite),
    [room, setRoom] = useState<Room>(),
    [user, identify] = useState(""),
    [mode, select] = useState(0);
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [qr, toggle] = useState(false),
    [copied, copy] = useState(false),
    [live, connect] = useState(false);
  const [movie, show] = useState<Movie>(),
    [rolling, spin] = useState(false);
  const lock = useRef(false);
  const host = room?.host === user;
  async function run(action: () => Promise<void>) {
    if (lock.current || !db) return;
    lock.current = true;
    wait(true);
    warn("");
    try {
      await action();
    } catch (e) {
      warn((e as Error)?.message || "Falha de conexão. Tente novamente.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  async function join(create: boolean, restore = false) {
    let session = (await db!.auth.getSession()).data.session;
    if (!session && restore) return;
    if (!session) {
      const auth = await db!.auth.signInAnonymously();
      if (auth.error) throw auth.error;
      session = auth.data.session;
    }
    if (!session)
      throw Error("Não foi possível entrar. Confira o acesso anônimo.");
    identify(session.user.id);
    let id = localStorage.cineRoom;
    if (!restore) {
      const result = await db!.rpc("cine_join", {
        nickname: nick.trim(),
        invite: create ? null : code.trim().toUpperCase(),
      });
      if (result.error) throw result.error;
      id = result.data;
    }
    const { data, error } = await db!
      .from("cine_rooms")
      .select()
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      delete localStorage.cineRoom;
      delete localStorage.cineCode;
      throw Error("Sala encerrada ou expirada.");
    }
    localStorage.cineRoom = data.id;
    localStorage.cineCode = data.code;
    localStorage.cineNick = data.players[session.user.id];
    history.replaceState(null, "", link(data.code));
    setRoom(data);
  }
  useEffect(() => {
    if (localStorage.cineRoom && (!invite || invite === localStorage.cineCode))
      void run(() => join(false, true));
  }, []);
  const id = room?.id;
  useEffect(() => {
    if (!id || !db) return;
    const client = db;
    let active = true,
      version = 0,
      connected = false;
    const sync = async () => {
      const token = ++version;
      const { data, error } = await client
        .from("cine_rooms")
        .select()
        .eq("id", id)
        .maybeSingle();
      if (!active || token !== version) return;
      if (error) {
        connected = false;
        connect(false);
        return;
      }
      if (!data) {
        delete localStorage.cineRoom;
        delete localStorage.cineCode;
        setRoom(undefined);
        warn("A sala expirou.");
        return;
      }
      setRoom(data);
    };
    const channel = client
      .channel("cine-" + id)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "cine_rooms",
          filter: "id=eq." + id,
        },
        (event) => {
          if (active) {
            version++;
            setRoom(event.new as Room);
          }
        },
      )
      .subscribe((status) => {
        if (!active) return;
        connected = status === "SUBSCRIBED";
        connect(connected);
        if (connected) void sync();
      });
    const timer = setInterval(() => {
      if (!connected && !document.hidden) void sync();
    }, 5000);
    window.addEventListener("focus", sync);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", sync);
      void client.removeChannel(channel);
    };
  }, [id]);
  useEffect(() => {
    if (!room) return;
    const timer = setTimeout(
      () => location.reload(),
      Math.max(30000, Date.parse(room.expires_at) - Date.now() + 1500),
    );
    return () => clearTimeout(timer);
  }, [room?.expires_at]);
  useEffect(() => {
    show(undefined);
    spin(false);
    if (!room?.movie_id) return;
    const movieId = room.movie_id;
    let active = true;
    const remaining = Math.min(
      4500,
      Date.parse(room.drawn_at) + 4500 - Date.now(),
    );
    const animate =
      remaining > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    spin(animate);
    const timer = setTimeout(() => spin(false), animate ? remaining : 0);
    const local = catalog.find((m) => m.id === movieId);
    if (local) show(local);
    else
      detail(movieId).then((m) => {
        if (active) show(m);
      });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, room?.round_no]);
  async function rpc(fn: string, args: object = {}) {
    const { error } = await db!.rpc(fn, { room_id: id, ...args });
    if (error) throw error;
    if (fn === "cine_leave") {
      delete localStorage.cineRoom;
      delete localStorage.cineCode;
      location.assign("/");
      return;
    }
    const result = await db!.from("cine_rooms").select().eq("id", id).single();
    if (result.data)
      setRoom((prev) =>
        prev && prev.round_no > result.data.round_no ? prev : result.data,
      );
  }
  async function draw() {
    const skip = new Set<number>(room?.movie_id ? [room.movie_id] : []);
    const group =
      mode === 3
        ? await russianPool({}, skip, true)
        : await pool(
            mode === 2 ? Math.random() < 0.5 : mode !== 0,
            mode === 4 ? { country: "India", casino: "1" } : {},
            skip,
            true,
          );
    if (!group?.list.length)
      throw Error("Sem filmes disponíveis. Tente outro modo.");
    await rpc("cine_draw", {
      candidates: group.list.slice(0, 500).map((m) => m.id),
      game_mode: mode,
    });
  }
  const votes = Object.values(room?.votes || {}),
    yes = votes.filter(Boolean).length;
  return (
    <main className="online">
      <section>
        <a href="/">
          <ArrowLeft /> Modo local
        </a>
        <div className="eyebrow">
          <Radio /> Cinema ou Sofrimento
        </div>
        <h2>{room ? "Sala " + room.code : "Jogar online"}</h2>
        {!db ? (
          <p>Confira a URL e a chave pública do Supabase na Vercel.</p>
        ) : !room ? (
          <div className="box">
            <label>
              Seu apelido
              <input
                maxLength={22}
                value={nick}
                placeholder="Como te chamam?"
                onChange={(e) => name(e.target.value)}
              />
            </label>
            <label>
              Código da sala
              <input
                value={code}
                maxLength={6}
                placeholder="Código de 6 caracteres"
                onChange={(e) => enter(e.target.value.toUpperCase().trim())}
              />
            </label>
            <button
              className="primary"
              disabled={busy || !nick.trim() || !/^[A-F0-9]{6}$/.test(code)}
              onClick={() => run(() => join(false))}
            >
              Entrar na sala
            </button>
            <button
              disabled={busy || !nick.trim()}
              onClick={() => run(() => join(true))}
            >
              Criar nova sala
            </button>
            <p>Até 12 pessoas · Sem cadastro</p>
          </div>
        ) : (
          <>
            <div className="box">
              <div className="pair">
                <button
                  onClick={() =>
                    run(async () => {
                      await navigator.clipboard.writeText(link(room.code));
                      copy(true);
                      setTimeout(() => copy(false), 2500);
                    })
                  }
                >
                  <Copy />
                  {copied ? "Copiado!" : "Copiar link"}
                </button>
                <button onClick={() => toggle(!qr)}>
                  <QrCode /> QR Code
                </button>
              </div>
              {qr && (
                <QRCodeSVG value={link(room.code)} marginSize={3} size={170} />
              )}
              <p>
                {live ? "Ao vivo" : "Sincronizando…"} ·{" "}
                {Object.keys(room.players).length}/12
              </p>
              <div className="members">
                {Object.entries(room.players).map(([uid, n]) => (
                  <span key={uid}>
                    {uid === room.host && <Crown aria-label="Anfitrião" />}
                    {n}
                    {uid === user ? " (você)" : ""}
                  </span>
                ))}
              </div>
            </div>
            {room.movie_id && (
              <div className="box" aria-live="polite">
                <p>
                  Rodada {room.round_no} · {modes[room.mode]}
                </p>
                {rolling ? (
                  <div className="rolling">
                    <div
                      key={room.round_no}
                      style={{
                        animationDelay:
                          Math.min(0, Date.parse(room.drawn_at) - Date.now()) +
                          "ms",
                      }}
                    >
                      {Array.from({ length: 24 }, (_, i) => (
                        <Poster
                          key={i}
                          m={catalog[(room.movie_id! + i) % catalog.length]}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    {movie ? (
                      <>
                        <Poster m={movie} />
                        <h3>{movie.title}</h3>
                        <p>
                          {movie.year} · ★{" "}
                          {movie.score.toLocaleString("pt-BR", {
                            maximumFractionDigits: 1,
                          })}{" "}
                          TMDB
                        </p>
                      </>
                    ) : (
                      <a
                        href={
                          "https://www.themoviedb.org/movie/" + room.movie_id
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        Ver filme #{room.movie_id} no TMDB
                      </a>
                    )}
                    <div className="pair">
                      {[true, false].map((v) => (
                        <button
                          key={String(v)}
                          className={room.votes[user] === v ? "primary" : ""}
                          disabled={busy || user in room.votes}
                          onClick={() =>
                            run(() =>
                              rpc("cine_vote", {
                                turn_number: room.round_no,
                                accept_movie: v,
                              }),
                            )
                          }
                        >
                          {v ? "Aceito" : "Rejeito"} ·{" "}
                          {v ? yes : votes.length - yes}
                        </button>
                      ))}
                    </div>
                    <p>
                      {user in room.votes
                        ? "Voto registrado"
                        : "Você aceita este filme?"}
                    </p>
                  </>
                )}
              </div>
            )}
            {host ? (
              <div className="box">
                <label>
                  Modo de sorteio
                  <select
                    value={mode}
                    onChange={(e) => select(+e.target.value)}
                  >
                    {modes.map((m, i) => (
                      <option key={m} value={i}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="primary"
                  disabled={busy || rolling}
                  onClick={() => run(draw)}
                >
                  <Dices />
                  Sortear filme
                </button>
                <small>Intervalo mínimo de 10 segundos entre sorteios</small>
              </div>
            ) : (
              <p>{room.players[room.host]} comanda o sorteio.</p>
            )}
            <button
              disabled={busy}
              onClick={() => run(() => rpc("cine_leave"))}
            >
              <LogOut /> Sair da sala
            </button>
          </>
        )}
        <p role="alert">{error}</p>
      </section>
    </main>
  );
}
