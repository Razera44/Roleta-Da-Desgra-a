import raw from "./catalog.json";
import { eligible, pick, type Movie, type Filters } from "./rules";
export const catalog: Movie[] = raw;
export const genres: Record<string, number> = {
  Action: 28,
  Adventure: 12,
  Animation: 16,
  Comedy: 35,
  Crime: 80,
  Documentary: 99,
  Drama: 18,
  Family: 10751,
  Fantasy: 14,
  History: 36,
  Horror: 27,
  Music: 10402,
  Mystery: 9648,
  Romance: 10749,
  "Science Fiction": 878,
  Thriller: 53,
  War: 10752,
  Western: 37,
};
export const countries: Record<string, string> = {
  "United States of America": "US",
  India: "IN",
  Brazil: "BR",
  Japan: "JP",
  "United Kingdom": "GB",
  France: "FR",
  Germany: "DE",
  Italy: "IT",
  Spain: "ES",
  "South Korea": "KR",
  Canada: "CA",
  Australia: "AU",
  China: "CN",
  Turkey: "TR",
  Mexico: "MX",
};
export const region = new Intl.DisplayNames("pt-BR", { type: "region" });
export const language = new Intl.DisplayNames("pt-BR", { type: "language" });
export const countryName = (c: string) =>
  countries[c] ? region.of(countries[c]) : c;
const curated = [
  205321, 17473, 22293, 116977, 496320, 180680, 273505, 396643, 14164, 10214,
  5491, 13805,
];
export function initial(bad: boolean) {
  return (
    bad
      ? [415, 10214, 14164, 205321, 17473, 536869, 71880]
      : [603, 680, 155, 157336, 550, 76341, 27205]
  ).map((id) => catalog.find((m) => m.id === id)!);
}
async function request(params: Filters) {
  const response = await fetch("/api/movies?" + new URLSearchParams(params), {
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok || response.status === 204) throw Error();
  return response.json();
}
function parse(x: any): Movie {
  const br = x["watch/providers"]?.results?.BR;
  return {
    id: x.id,
    title: x.title,
    poster: x.poster_path,
    year: Number(x.release_date?.slice(0, 4)),
    score: x.vote_average,
    votes: x.vote_count,
    minutes: x.runtime,
    country:
      x.production_countries?.map((c: any) => c.name).join(", ") ||
      x.origin_country?.map((s: string) => region.of(s)).join(", ") ||
      "",
    lang: x.original_language,
    genres: x.genres?.map((g: any) => g.name).join(", ") || "",
    plot: x.overview,
    video: x.videos?.results.find(
      (v: any) => v.site === "YouTube" && v.type === "Trailer",
    )?.key,
    providers: br?.flatrate?.map((v: any) => v.provider_name),
    url: br?.link,
  };
}
export async function detail(id: number) {
  try {
    return parse(await request({ id: String(id) }));
  } catch {
    return catalog.find((m) => m.id === id);
  }
}
export async function pool(bad: boolean, f: Filters, skip: Set<number>) {
  const local = catalog.filter((m) => eligible(m, bad, f) && !skip.has(m.id));
  let live: Movie[] = [];
  try {
    const params = {
      ...f,
      level: bad ? f.level || "" : "",
      bad: bad ? "1" : "0",
      genre: String(genres[f.genre] || ""),
      country: countries[f.country] || "",
    };
    let data = await request(params);
    const pages = Math.min(500, data.total_pages);
    // Reuse a discovery page for several draws before requesting another.
    const available = data.results.filter(
      (m: { poster_path: string; id: number }) => m.poster_path && !skip.has(m.id),
    );
    if (pages > 1 && available.length < 5) {
      const more = await request({
        ...params,
        page: String(2 + Math.floor(Math.random() * (pages - 1))),
      });
      data.results.push(...more.results);
    }
    live = data.results
      .map(parse)
      .filter(
        (m: Movie) =>
          m.poster && !skip.has(m.id) && eligible(m, bad, { level: f.level }),
      );
  } catch {}
  const extra = local.filter((m) => curated.includes(m.id));
  const list = live.length ? [...live, ...extra] : local;
  return {
    list,
    choice: pick(extra.length && Math.random() < 0.18 ? extra : list),
    online: !!live.length,
  };
}
