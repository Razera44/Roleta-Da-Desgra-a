import { useState, useEffect, useRef, type ComponentType } from "react";
import { createClient } from "@supabase/supabase-js";
import { QRCodeSVG } from "qrcode.react";
import {
  Star,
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
  id: string;
  code: string;
  host: string;
  spinner?: string | null;
  played?: string[];
  picked_at?: string | null;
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

export type RoomUI = {
  room: Room;
  host: boolean;
  user: string;
  pick: () => void;
  busy: boolean;
  live: boolean;
  error: string;
  draw: (mode: number, candidates: number[]) => Promise<void>;
  lobby: React.ReactNode;
  ballot: React.ReactNode;
};
export default function Online({
  Game,
}: {
  Game: ComponentType<{ online: RoomUI }>;
}) {
  const [nick, name] = useState(localStorage.cineNick || ""),
    [code, enter] = useState(invite),
    [room, setRoom] = useState<Room>(),
    [user, identify] = useState("");
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [qr, toggle] = useState(false),
    [copied, copy] = useState(false),
    [live, connect] = useState(false);
  const [joining, setJoining] = useState(!!invite);
  const [activeRooms, listRooms] = useState<
    Pick<Room, "host" | "code" | "id">[]
  >([]);
  const owned = activeRooms.find((r) => r.host === user);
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
  async function findRooms() {
    const {
      data: { session },
    } = await db!.auth.getSession();
    if (!session) {
      listRooms([]);
      return;
    }
    identify(session.user.id);
    // A política cine_members só retorna salas ativas desta sessão.
    const { data, error } = await db!
      .from("cine_rooms")
      .select("id,code,host")
      .order("expires_at", { ascending: false });
    if (error) throw error;
    listRooms(data);
    return data;
  }
  async function resume(id: string, uid: string) {
    const { data, error } = await db!
      .from("cine_rooms")
      .select()
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      await findRooms();
      throw Error(
        "Essa sala expirou ou você saiu dela. Use um convite válido ou crie outra.",
      );
    }
    localStorage.cineRoom = data.id;
    localStorage.cineCode = data.code;
    localStorage.cineNick = data.players[uid];
    history.replaceState(null, "", link(data.code));
    setRoom(data);
  }
  async function join(create: boolean) {
    let session = (await db!.auth.getSession()).data.session;
    if (!session) {
      const auth = await db!.auth.signInAnonymously();
      if (auth.error) throw auth.error;
      session = auth.data.session;
    }
    if (!session)
      throw Error("Não foi possível entrar. Confira o acesso anônimo.");
    identify(session.user.id);
    const { data, error } = await db!.rpc("cine_join", {
      nickname: nick.trim(),
      invite: create ? null : code.trim().toUpperCase(),
    });
    if (error) {
      await findRooms();
      throw error;
    }
    await resume(data, session.user.id);
  }
  useEffect(() => {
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
        listRooms([]);
        enter("");
        setJoining(false);
        history.replaceState(null, "", "/?online");
        warn("A sala expirou.");
        void run(async () => {
          await findRooms();
        });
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
  async function rpc(fn: string, args: object = {}) {
    const { error } = await db!.rpc(fn, { room_id: id, ...args });
    if (error) throw error;
    if (fn === "cine_leave") {
      delete localStorage.cineRoom;
      delete localStorage.cineCode;
      location.assign("/?online");
      return;
    }
    const result = await db!.from("cine_rooms").select().eq("id", id).single();
    if (result.data)
      setRoom((prev) =>
        prev && prev.round_no > result.data.round_no ? prev : result.data,
      );
  }
  const votes = Object.values(room?.votes || {}),
    yes = votes.filter(Boolean).length;
  const entry = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!id) entry.current?.showModal();
  }, [id]);
  if (room) {
    const lobby = (
      <div className="online">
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
        <a href="/">Modo local</a>
        <button disabled={busy} onClick={() => run(() => rpc("cine_leave"))}>
          <LogOut /> Sair da sala
        </button>
        <p role="alert">{error}</p>
      </div>
    );
    const ballot = (
      <div className="online">
        <div className="box" aria-live="polite">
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
                {v ? "Aceito" : "Rejeito"} · {v ? yes : votes.length - yes}
              </button>
            ))}
          </div>
          <p>
            {user in room.votes ? "Voto registrado" : "Você aceita este filme?"}
          </p>
          {error && <p role="alert">{error}</p>}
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
          busy,
          live,
          error,
          lobby,
          ballot,
          draw: (mode, candidates) =>
            run(() => rpc("cine_draw", { game_mode: mode, candidates })),
        }}
      />
    );
  }
  const returning = !joining && owned;
  const ready = !!nick.trim() && (!joining || code.length === 6);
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
              {error && <p role="alert">{error}</p>}
              {activeRooms.map((r) => (
                <button
                  key={r.id}
                  className={returning && r.host === user ? "primary" : "row"}
                  disabled={busy}
                  onClick={() => run(() => resume(r.id, user))}
                >
                  {r.host === user ? <Crown /> : <Users />}Voltar à sala{" "}
                  {r.code}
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
