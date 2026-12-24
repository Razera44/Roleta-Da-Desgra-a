import type { Movie } from "./rules.ts";
export type Suggestion = Pick<Movie, "id" | "title" | "year" | "poster"> & {
  owner?: string;
};
export const limit = 50;

// Mirror the room RPC constraints for search results and saved local lists.
export function cleanList(raw: unknown, max = limit): Suggestion[] {
  const unique = new Map<number, Suggestion>();
  if (!Array.isArray(raw)) return [];
  for (const item of raw) {
    if (
      !item ||
      !Number.isInteger(item.id) ||
      item.id < 1 ||
      item.id > 999999999 ||
      unique.has(item.id) ||
      typeof item.title !== "string" ||
      item.adult ||
      item.video === true
    )
      continue;
    const title = Array.from(item.title.replace(/[\p{Cc}\s]+/gu, " ").trim())
      .slice(0, 160)
      .join("");
    if (!title) continue;
    const year =
      Number.isInteger(item.year) && item.year > 0 && item.year <= 9999
        ? item.year
        : 0;
    const poster =
      typeof item.poster === "string" &&
      /^\/[a-zA-Z0-9_-]{1,80}\.jpg$/.test(item.poster)
        ? item.poster
        : "";
    unique.set(item.id, { id: item.id, title, year, poster });
    if (unique.size === max) break;
  }
  return [...unique.values()];
}
export function changeList(
  list: Suggestion[],
  item: Suggestion,
  remove: boolean,
) {
  if (remove) return list.filter((m) => m.id !== item.id);
  return cleanList([...list, item]);
}
export function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}
