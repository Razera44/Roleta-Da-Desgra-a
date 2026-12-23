export type Movie = {
  casino?: boolean;
  russian?: boolean;
  reason?: string;
  id: number;
  title: string;
  score: number;
  votes: number;
  year: number;
  minutes: number;
  poster: string;
  country: string;
  lang: string;
  genres: string;
  plot: string;
  video?: string;
  offers?: ReturnType<typeof import("./watch").offers>;
  providers?: string[];
  url?: string;
};
export type Filters = Record<string, string>;
export function eligible(m: Movie, bad: boolean, f: Filters) {
  return (
    (bad
      ? m.votes >= 25 &&
        m.score > 0 &&
        m.score <= (f.casino === "1" ? 6.5 : 4.5) &&
        (!f.level || f.level === level(m.score))
      : m.votes >= 500 && m.score >= 7.5) &&
    (!f.genre || m.genres.split(", ").includes(f.genre)) &&
    (!f.country || m.country.split(", ").includes(f.country)) &&
    (!f.lang || m.lang === f.lang) &&
    (!f.decade || Math.floor(m.year / 10) * 10 === Number(f.decade)) &&
    (!f.time ||
      (m.minutes > 0 &&
        (f.time === "90"
          ? m.minutes <= 90
          : f.time === "120"
            ? m.minutes > 90 && m.minutes <= 120
            : m.minutes > 120)))
  );
}
export function level(n: number) {
  return n < 2 ? "Inassistível" : n < 3.5 ? "Horrível" : "Ruim";
}
export function pick<T>(list: T[]) {
  return list[Math.floor(Math.random() * list.length)];
}
