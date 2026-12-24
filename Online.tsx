import type { Suggestion } from "./suggestions";
import { calibrate, roomNow } from "./roomClock";
import { useState, useEffect, useRef, type ComponentType } from "react";
import { createClient } from "@supabase/supabase-js";
import { QRCodeSVG } from "qrcode.react";
import {
  Star,
  Check,
  Power,
  Link2,
  Monitor,
  Copy,
  Crown,
  X,
  LogOut,
  QrCode,
  UserPlus,
  LogIn,
  Ticket,
  Users,
  UserRound,
} from "lucide-react";

import { catalog } from "./movies";
import "./online.css";

type Room = {
  suggestions: Record<string, Suggestion>;
  drawn_list: Record<string, Suggestion>;
  list_seen?: number[];
  revision: number;
  id: string;
  code: string;
  host: string;
  spinner?: string | null;
  played?: string[];
  picked_at?: string | null;
  players: Record<string, string>;
  votes: Record<string, boolean>;
  tie_draw?: import("./TieReel").TieDraw | null;
  tie_accepted: boolean | null;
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

export type RoomUI = {
  room: Room;
  host: boolean;
  user: string;
  pick: () => void;
  busy: boolean;
  live: boolean;
  error: string;
  suggest: (movie: Suggestion, remove: boolean) => Promise<void>;
  draw: (mode: number, candidates: number[], avoid?: boolean) => Promise<void>;
  lobby: () => React.ReactNode;
  ballot: React.ReactNode;
};
export default function Online({
  Game,
}: {
  Game: ComponentType<{ online: RoomUI }>;
}) {
  const [ended, markEnded] = useState(false);
  function endRoom() {
    setRoom(undefined);
    listRooms([]);
    enter("");
    setJoining(false);
    history.replaceState(null, "", "/?online");
    markEnded(true);
  }
  const [nick, name] = useState(""),
    [code, enter] = useState(invite),
    [room, setRoom] = useState<Room>(),
    [user, identify] = useState("");
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [live, connect] = useState(false);
  const [joining, setJoining] = useState(!!invite);
  const [activeRooms, listRooms] = useState<
    Pick<Room, "host" | "code" | "id" | "players">[]
  >([]);
  const owned = activeRooms.find((r) => r.host === user);
  const lock = useRef(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [recovering, recover] = useState(false);
  const refresh = useRef<(() => void) | null>(null);
  const blocked = offline || recovering;
  const status = offline
    ? "Sem conexão. A sala será atualizada quando a internet voltar."
    : recovering
      ? "Sincronizando a sala…"
      : error;
  const host = room?.host === user;
  async function run(action: () => Promise<void>) {
    if (lock.current || !db || !navigator.onLine || (room && recovering))
      return;
    lock.current = true;
    wait(true);
    warn("");
    try {
      await action();
    } catch (e) {
      const reason = (e as Error)?.message || "";
      if (/fetch|network|timeout|abort|load failed/i.test(reason)) {
        warn(
          "Falha na conexão. Confira se a ação foi registrada antes de tentar de novo.",
        );
        refresh.current?.();
      } else warn(reason || "Falha de conexão. Tente novamente.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  function updateRoom(next: Room) {
    setRoom((prev) =>
      prev &&
      prev.id === next.id &&
      next.revision > prev.revision &&
      next.players[user]
        ? next
        : prev,
    );
  }
  useEffect(() => {
    if (!db || !user) return;
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event, current) => {
      if (current?.user.id !== user) {
        setRoom(undefined);
        identify("");
        listRooms([]);
        name("");
        location.reload();
      }
    });
    return () => subscription.unsubscribe();
  }, [user]);
  useEffect(() => {
    try {
      if (user && room?.players[user])
        localStorage.setItem("cineNick:" + user, room.players[user]);
    } catch {
      /* Optional nickname cache. */
    }
  }, [user, room?.players[user]]);
  async function findRooms() {
    const {
      data: { session },
    } = await db!.auth.getSession();
    if (!session) {
      listRooms([]);
      return;
    }
    identify(session.user.id);
    try {
      const cached = localStorage.getItem("cineNick:" + session.user.id);
      if (cached) name((current) => current || cached);
    } catch {
      /* Nicknames can be entered manually. */
    }
    // A política cine_members só retorna salas ativas desta sessão.
    const { data, error } = await db!
      .from("cine_rooms")
      .select("id,code,host,players")
      .order("expires_at", { ascending: false })
      .abortSignal(AbortSignal.timeout(12000));
    if (error) throw error;
    listRooms(data);
    return data;
  }
  async function resume(id: string, uid: string) {
    const clock = calibrate(async () => {
      const result = await db!
        .rpc("cine_clock")
        .abortSignal(AbortSignal.timeout(1500));
      return result.data;
    });
    const { data, error } = await db!
      .from("cine_rooms")
      .select()
      .eq("id", id)
      .abortSignal(AbortSignal.timeout(12000))
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      await findRooms();
      throw Error(
        "Essa sala expirou ou você saiu dela. Use um convite válido ou crie outra.",
      );
    }
    if (
      !data.players[uid] ||
      (await db!.auth.getSession()).data.session?.user.id !== uid
    )
      throw Error("Sua sessão mudou. Reabra o convite neste navegador.");
    await clock;
    name(data.players[uid]);
    history.replaceState(null, "", link(data.code));
    markEnded(false);
    setRoom(data);
  }
  async function join(create: boolean) {
    const authenticate = async () => {
      const current = await db!.auth.getSession();
      if (current.error) throw current.error;
      if (current.data.session) return current.data.session;
      const auth = await db!.auth.signInAnonymously();
      if (auth.error) throw auth.error;
      return auth.data.session;
    };
    const session = await (navigator.locks
      ? navigator.locks.request("cine-signin", authenticate)
      : authenticate());
    if (!session)
      throw Error("Não foi possível entrar. Confira o acesso anônimo.");
    identify(session.user.id);
    const { data, error } = await db!
      .rpc("cine_join", {
        nickname: nick.trim(),
        invite: create ? null : code.trim().toUpperCase(),
      })
      .abortSignal(AbortSignal.timeout(12000));
    if (error) {
      await findRooms();
      throw error;
    }
    await resume(data, session.user.id);
  }
  useEffect(() => {
    const lost = () => {
      setOffline(true);
      connect(false);
    };
    const restored = () => {
      setOffline(false);
      warn("");
    };
    window.addEventListener("offline", lost);
    window.addEventListener("online", restored);
    return () => {
      window.removeEventListener("offline", lost);
      window.removeEventListener("online", restored);
    };
  }, []);
  useEffect(() => {
    if (offline || room) return;
    void run(async () => {
      const rooms = await findRooms();
      const current = rooms?.find((r) => r.code === invite);
      if (current) {
        const {
          data: { session },
        } = await db!.auth.getSession();
        if (session) await resume(current.id, session.user.id);
      }
    });
  }, [offline]);
  const id = room?.id;
  useEffect(() => {
    if (!id || !db) {
      recover(false);
      return;
    }
    const client = db;
    let active = true,
      version = 0,
      connected = false,
      needsRefresh = false,
      pending = false;
    const sync = async () => {
      if (document.hidden || !navigator.onLine) return;
      const token = ++version;
      pending = true;
      try {
        const current = await client.auth.getSession();
        if (!active || token !== version) return;
        if (!current.error && current.data.session?.user.id !== user) {
          location.reload();
          return;
        }
        const { data, error } = await client
          .from("cine_rooms")
          .select()
          .eq("id", id)
          .abortSignal(AbortSignal.timeout(15000))
          .maybeSingle();
        if (!active || token !== version) return;
        if (error) throw error;
        needsRefresh = false;
        recover(false);
        connect(connected);
        if (!data?.players[user]) {
          setRoom(undefined);
          listRooms([]);
          enter("");
          setJoining(false);
          history.replaceState(null, "", "/?online");
          warn("A sala foi encerrada, expirou ou você saiu dela.");
          void run(async () => {
            await findRooms();
          });
          return;
        }
        updateRoom(data);
      } catch {
        if (active && token === version) {
          needsRefresh = true;
          connect(false);
        }
      } finally {
        if (token === version) pending = false;
      }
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
          if (active && navigator.onLine) {
            version++;
            pending = false;
            needsRefresh = false;
            recover(false);
            connect(connected);
            updateRoom(event.new as Room);
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "cine_rooms",
          filter: "id=eq." + id,
        },
        (event) => {
          if (active && event.old.id === id) {
            version++;
            endRoom();
            void findRooms().catch(() =>
              warn("Não foi possível atualizar as salas."),
            );
          }
        },
      )
      .subscribe((status) => {
        if (!active) return;
        connected = status === "SUBSCRIBED";
        connect(connected);
        if (connected) void sync();
      });
    const reconcile = () => {
      recover(true);
      needsRefresh = true;
      void sync();
    };
    refresh.current = reconcile;
    window.addEventListener("online", reconcile);
    let ticks = 0;
    const timer = setInterval(() => {
      if (!pending && (!connected || needsRefresh || ++ticks % 6 === 0))
        void sync();
    }, 5000);
    window.addEventListener("focus", sync);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      refresh.current = null;
      window.removeEventListener("online", reconcile);
      clearInterval(timer);
      window.removeEventListener("focus", sync);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", sync);
      void client.removeChannel(channel);
    };
  }, [id, user]);
  useEffect(() => {
    if (!room) return;
    const timer = setTimeout(
      () => refresh.current?.(),
      Math.max(30000, Date.parse(room.expires_at) - roomNow() + 1500),
    );
    return () => clearTimeout(timer);
  }, [room?.expires_at]);
  async function rpc(fn: string, args: object = {}) {
    if ((await db!.auth.getSession()).data.session?.user.id !== user)
      throw Error("Sessão alterada. Reabra a sala.");
    const { error } = await db!
      .rpc(fn, { room_id: id, ...args })
      .abortSignal(AbortSignal.timeout(12000));
    if (error) throw error;
    if (fn === "cine_close") {
      endRoom();
      await findRooms();
      return;
    }
    if (fn === "cine_leave") {
      try {
        delete localStorage.cineRoom;
        delete localStorage.cineCode;
      } catch {
        /* Already left the room. */
      }
      location.assign("/?online");
      return;
    }
    const result = await db!
      .from("cine_rooms")
      .select()
      .eq("id", id)
      .abortSignal(AbortSignal.timeout(12000))
      .single();
    if (result.data) updateRoom(result.data);
    else refresh.current?.();
  }
  const votes = room
      ? Object.keys(room.players)
          .map((id) => room.votes[id])
          .filter((v) => typeof v === "boolean")
      : [],
    yes = votes.filter(Boolean).length;
  const entry = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!id) entry.current?.showModal();
  }, [id]);
  if (room) {
    const lobby = () => (
      <Lobby
        room={room}
        user={user}
        live={live && !blocked}
        busy={busy || blocked}
        error={status}
        rename={(nickname) => run(() => rpc("cine_rename", { nickname }))}
        closeRoom={() => run(() => rpc("cine_close"))}
        leave={() => run(() => rpc("cine_leave"))}
      />
    );
    const ballot = (
      <div className="online">
        <div className="box" aria-live="polite">
          <div className="pair">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                className={room.votes[user] === v ? "primary" : ""}
                disabled={busy || blocked || user in room.votes}
                onClick={() =>
                  run(() =>
                    rpc("cine_vote", {
                      turn_number: room.round_no,
                      accept_movie: v,
                    }),
                  )
                }
              >
                {v ? "Aceito" : "Rejeito"} · {v ? yes : votes.length - yes}
              </button>
            ))}
          </div>
          <p>
            {user in room.votes ? "Voto registrado" : "Você aceita este filme?"}
          </p>
          <small>
            Se a maioria aceitar, as plataformas aparecem após o último voto.
          </small>
          {Object.keys(room.players).length % 2 === 0 && (
            <p>
              Se empatar, a roleta sorteia uma pessoa. O voto dela decide o
              filme.
            </p>
          )}
          <br />
          <small>
            {Math.floor(Object.keys(room.players).length / 2) + 1}{" "}
            {Object.keys(room.players).length === 1 ? "rejeição" : "rejeições"}{" "}
            para voltar à roleta
          </small>
          {status && <p role="alert">{status}</p>}
        </div>
      </div>
    );
    return (
      <Game
        online={{
          room,
          host,
          user,
          pick: () => run(() => rpc("cine_pick")),
          busy: busy || blocked,
          live: live && !blocked,
          error: status,
          lobby,
          ballot,
          suggest: (m, remove) =>
            run(() =>
              rpc("cine_suggest", {
                film_id: m.id,
                film_title: Array.from(m.title).slice(0, 160).join(""),
                film_year: m.year || 0,
                poster_path: m.poster || null,
                removing: remove,
              }),
            ),
          draw: (mode, candidates, avoid = true) =>
            mode === 5
              ? run(() => rpc("cine_draw_list", { avoid }))
              : run(() => rpc("cine_draw", { game_mode: mode, candidates })),
        }}
      />
    );
  }
  const returning = !joining && owned;
  const ready = !offline && !!nick.trim() && (!joining || code.length === 6);
  return (
    <main className="entry">
      <div className="entry-posters" aria-hidden="true">
        {catalog.slice(0, 7).map((m) => (
          <img key={m.id} src={"/" + m.id + ".jpg"} alt="" />
        ))}
      </div>
      <dialog
        ref={entry}
        aria-labelledby="entry-title"
        onCancel={() => location.assign("/")}
      >
        <article className="picker">
          <a
            className="close"
            href="/"
            aria-label="Voltar ao modo local"
            title="Modo local"
          >
            <X size={19} />
          </a>
          <h2 id="entry-title">Jogar online</h2>
          {ended && <p role="status">A sala foi encerrada.</p>}
          {!db ? (
            <p>Confira a URL e a chave pública do Supabase na Vercel.</p>
          ) : (
            <>
              <div
                className="marquee"
                key={joining ? "join" : returning ? "resume" : "create"}
              >
                <div className="cue">
                  {returning
                    ? "Sua sala está ativa"
                    : joining
                      ? "Convidado da sessão"
                      : "Anfitrião da sessão"}
                </div>
                <div className="window">
                  <div className="cast-count">
                    {returning ? <Crown /> : <Star />}
                    <b>
                      {returning
                        ? "Sala " + owned.code
                        : nick.trim() || "Até 12 participantes"}
                    </b>
                    <Star />
                  </div>
                </div>
              </div>
              <div
                className="entry-modes"
                role="group"
                aria-label="Acesso à sala"
              >
                {[false, true].map((join) => (
                  <button
                    key={String(join)}
                    aria-pressed={joining === join}
                    disabled={busy}
                    onClick={() => {
                      setJoining(join);
                      warn("");
                    }}
                  >
                    {join ? (
                      <>
                        <LogIn /> Entrar
                      </>
                    ) : (
                      <>
                        <UserPlus /> Criar sala
                      </>
                    )}
                  </button>
                ))}
              </div>
              {returning ? (
                <p>
                  Para criar outra sala, volte à atual e escolha “Sair da sala”
                  em “Sala e convite”.
                </p>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (ready && !busy) void run(() => join(!joining));
                  }}
                >
                  <label>
                    <span className="cast-title">
                      Seu apelido<span>{nick.length}/22</span>
                    </span>
                    <span className="entry-field">
                      <UserRound />
                      <input
                        autoComplete="nickname"
                        maxLength={22}
                        value={nick}
                        placeholder="Como te chamam?"
                        onChange={(e) => {
                          name(e.target.value);
                          warn("");
                        }}
                      />
                    </span>
                  </label>
                  {joining && (
                    <label>
                      <span className="cast-title">
                        Código do convite<span>6 caracteres</span>
                      </span>
                      <span className="entry-field">
                        <Ticket />
                        <input
                          autoCapitalize="characters"
                          spellCheck={false}
                          value={code}
                          maxLength={6}
                          placeholder="Ex. A3B7C9"
                          onChange={(e) => {
                            enter(e.target.value.trim().toUpperCase());
                            warn("");
                          }}
                        />
                      </span>
                    </label>
                  )}
                  <button className="primary" disabled={busy || !ready}>
                    {joining ? (
                      <>
                        <LogIn /> Entrar na sala
                      </>
                    ) : (
                      <>
                        <UserPlus /> Criar nova sala
                      </>
                    )}
                  </button>
                </form>
              )}
              {status && <p role="alert">{status}</p>}
              {activeRooms.map((r) => (
                <button
                  key={r.id}
                  className={returning && r.host === user ? "primary" : "row"}
                  disabled={busy}
                  onClick={() => run(() => resume(r.id, user))}
                >
                  {r.host === user ? <Crown /> : <Users />}Voltar à sala{" "}
                  {r.code} · {r.players[user]}
                </button>
              ))}
              <div className="entry-note">
                <Users /> Até 12 pessoas · Sem cadastro
              </div>
            </>
          )}
        </article>
      </dialog>
    </main>
  );
}

function Lobby({
  room,
  user,
  live,
  busy,
  error,
  leave,
  closeRoom,
  rename,
}: Pick<RoomUI, "room" | "user" | "live" | "busy" | "error"> & {
  rename: (nickname: string) => void;
  closeRoom: () => void;
  leave: () => void;
}) {
  const [confirmClose, confirm] = useState(false);
  const [draft, edit] = useState<string>();
  useEffect(() => edit(undefined), [room.players[user]]);
  const [qr, toggle] = useState(false);
  const [copied, setCopied] = useState("");
  const people = Object.entries(room.players).sort(
    ([a], [b]) => Number(b === room.host) - Number(a === room.host),
  );
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(""), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  async function copy(kind: "code" | "link") {
    try {
      await navigator.clipboard.writeText(
        kind === "code" ? room.code : link(room.code),
      );
      setCopied(kind);
    } catch {
      setCopied("failed");
    }
  }
  return (
    <div className="room-panel">
      <div className="marquee room-ticket">
        <div className="cue" aria-live="polite">
          {copied === "code" ? "Código copiado" : "Código da sala"}
        </div>
        <button
          className="room-code"
          aria-label={"Copiar código " + room.code}
          onClick={() => copy("code")}
        >
          {room.code}
          {copied === "code" ? <Check /> : <Copy />}
        </button>
        <div className="room-invite">
          <button
            className="primary"
            onClick={() => copy("link")}
            aria-live="polite"
          >
            {copied === "link" ? (
              <>
                <Check />
                Copiado!
              </>
            ) : (
              <>
                <Link2 />
                Copiar link
              </>
            )}
          </button>
          <button aria-expanded={qr} onClick={() => toggle(!qr)}>
            <QrCode />
            QR Code
          </button>
        </div>
        {qr && (
          <figure>
            <QRCodeSVG
              title="Convite para a sala"
              value={link(room.code)}
              size={176}
              marginSize={4}
            />
            <figcaption>Escaneie para entrar na sala</figcaption>
          </figure>
        )}
        {copied === "failed" && (
          <p role="alert">
            Copie o convite manualmente <br />
            <a href={link(room.code)}>{link(room.code)}</a>
          </p>
        )}
      </div>
      {draft === undefined ? (
        <div className="my-name">
          <span>
            Você é <strong translate="no">{room.players[user]}</strong>
          </span>
          <button onClick={() => edit(room.players[user])}>
            Editar apelido
          </button>
        </div>
      ) : (
        <form
          className="my-name"
          onSubmit={(e) => {
            e.preventDefault();
            rename(draft.trim());
          }}
        >
          <input
            aria-label="Novo apelido"
            autoFocus
            maxLength={22}
            value={draft}
            onChange={(e) => edit(e.target.value)}
          />
          <button
            disabled={
              busy ||
              !draft.trim() ||
              draft.trim().replace(/\s+/g, " ") === room.players[user]
            }
          >
            Salvar
          </button>
          <button type="button" onClick={() => edit(undefined)}>
            Cancelar
          </button>
        </form>
      )}
      <div className="room-roster">
        <h3>
          <Users /> Participantes <small>{people.length}/12</small>
        </h3>
        <span data-live={live}>{live ? "Ao vivo" : "Sincronizando…"}</span>
      </div>
      <ul className="members">
        {people.map(([uid, n]) => (
          <li key={uid}>
            <span className="avatar" aria-hidden>
              {Array.from(n)[0].toUpperCase()}
            </span>
            <div>
              <strong translate="no">{n}</strong>
              {uid === user && <small> (você)</small>}
            </div>
            {uid === room.host && (
              <span className="room-host">
                <Crown />
                Anfitrião
              </span>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert">{error}</p>}
      {room.host === user && confirmClose ? (
        <div
          className="close-room"
          role="group"
          aria-label="Confirmar encerramento"
        >
          <strong>Fechar a sala para todos?</strong>
          <p>Todos serão desconectados e o convite deixará de funcionar.</p>
          <div>
            <button autoFocus disabled={busy} onClick={() => confirm(false)}>
              Cancelar
            </button>
            <button disabled={busy} onClick={closeRoom}>
              Fechar para todos
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="room-actions">
            <a href="/">
              <Monitor />
              Modo local
            </a>
            <button disabled={busy} onClick={leave}>
              <LogOut />
              Sair da sala
            </button>
            {room.host === user && (
              <button
                className="end-room"
                disabled={busy}
                onClick={() => confirm(true)}
              >
                <Power />
                Fechar sala
              </button>
            )}
          </div>
          {room.host === user && people.length > 1 && (
            <p className="host-hint">
              Se você apenas sair, outra pessoa assume como anfitriã.
            </p>
          )}
        </>
      )}
    </div>
  );
}
