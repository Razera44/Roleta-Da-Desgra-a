import type { Movie } from "./rules.ts";
import type { Session } from "./session.ts";

const record = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const strings = (x: unknown): x is string[] =>
  Array.isArray(x) && x.every((s) => typeof s === "string");
const movies = (x: unknown): Movie[] =>
  Array.isArray(x)
    ? x.filter(
        (m) =>
          m &&
          Number.isInteger(m.id) &&
          m.id > 0 &&
          typeof m.title === "string" &&
          typeof m.country === "string" &&
          typeof m.genres === "string" &&
          Number.isFinite(m.score) &&
          (!m.providers || strings(m.providers)) &&
          (!m.plot || typeof m.plot === "string") &&
          (!m.reason || typeof m.reason === "string"),
      )
    : [];

// Recover independent fields so a broken preference cannot erase valid lists.
export function restore(raw: unknown) {
  const d = record(raw) ? raw : {};
  const names =
    Array.isArray(d.names) && d.names.length >= 2
      ? d.names.map((n, i) => (typeof n === "string" ? n : "Amigo " + (i + 1)))
      : ["Amigo 1", "Amigo 2"];
  const valid = (n: unknown): n is number =>
    typeof n === "number" && Number.isInteger(n) && n >= 0 && n < names.length;
  const inactive = Array.isArray(d.inactive)
    ? [...new Set<number>(d.inactive.filter(valid))].slice(0, names.length - 2)
    : [];
  const ratings: Record<string, string> = {};
  if (record(d.ratings))
    for (const [key, v] of Object.entries(d.ratings))
      if (
        /^\d+-\d+$/.test(key) &&
        typeof v === "string" &&
        Number.isFinite(Number(v))
      )
        ratings[key] = v;
  const sessions: Record<number, Session> = {};
  if (record(d.sessions))
    for (const [key, s] of Object.entries(d.sessions))
      if (
        /^-?\d+$/.test(key) &&
        record(s) &&
        Array.isArray(s.cells) &&
        s.cells.length === 9 &&
        s.cells.every(Number.isInteger) &&
        Array.isArray(s.marks) &&
        s.marks.every(Number.isInteger) &&
        Number.isInteger(s.task) &&
        (s.loser === undefined || Number.isInteger(s.loser))
      )
        sessions[Number(key)] = s as Session;
  return {
    names,
    inactive,
    director:
      valid(d.director) && !inactive.includes(d.director) ? d.director : null,
    unlocked: strings(d.unlocked) ? d.unlocked : [],
    preferTrash: d.preferTrash !== false,
    sound: d.sound === true,
    vibration: d.vibration === true,
    avoid: d.avoid !== false,
    history: movies(d.history),
    favorites: movies(d.favorites),
    seen: movies(d.seen),
    ratings,
    sessions,
    refused:
      typeof d.refused === "number" &&
      Number.isSafeInteger(d.refused) &&
      d.refused >= 0
        ? d.refused
        : 0,
  };
}
