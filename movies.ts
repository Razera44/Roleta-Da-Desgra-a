import { cleanList, normalize } from "./suggestions.ts";
import { offers } from "./watch.ts";
import { spectacle } from "./casino.ts";
import raw from "./catalog.json" with { type: "json" };
import { eligible, pick, type Movie, type Filters } from "./rules.ts";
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
function shuffle<T>(items: T[], random = Math.random) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export function isAnime(movie: Movie) {
  return (
    movie.lang === "ja" &&
    movie.genres.split(", ").some((g) => g === "Animation" || g === "Animação")
  );
}
export const animeCovers = catalog.filter(isAnime);

export function preview(
  list: Movie[],
  previous?: number,
  random = Math.random,
) {
  if (!list.length) return [];
  const order = shuffle([...list], random);
  if (order.length > 1 && order[0].id === previous) {
    const i = 1 + Math.floor(random() * (order.length - 1));
    [order[0], order[i]] = [order[i], order[0]];
  }
  return Array.from(
    { length: 7 },
    (_, i) => order[(i + order.length * 3 - 3) % order.length],
  );
}

export function initial(bad: boolean, surprise = false, country = "") {
  const sample = (mode: boolean) =>
    shuffle(catalog.filter((m) => eligible(m, mode, { country }))).slice(0, 7);
  const first = sample(bad);
  if (!surprise) return first;
  const other = sample(!bad);
  return first.map((m, i) => (i % 2 ? other[i] : m));
}
// Apenas a animação é reproduzível. O vencedor vem do banco.
export function roundRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function reel(list: Movie[], winner: Movie, random = Math.random) {
  const size = 22 + Math.floor(random() * 19);
  const others = shuffle(
    list.filter((m) => m.id !== winner.id),
    random,
  );
  if (!others.length) return Array<Movie>(size).fill(winner);
  // Reserve the six neighbors first so the final frame has no duplicates when possible.
  const neighbors = Array.from(
    { length: 6 },
    (_, i) => others[i % others.length],
  );
  const lead: Movie[] = [];
  let bag = others.slice(6);
  while (lead.length < size - 7) {
    if (!bag.length) bag = shuffle(others, random);
    const previous = lead.at(-1) ?? neighbors[0];
    if (bag.length > 1 && bag.at(-1)?.id === previous.id)
      bag.unshift(bag.pop()!);
    lead.push(bag.pop()!);
  }
  return [
    ...lead.reverse(),
    ...neighbors.slice(0, 3),
    winner,
    ...neighbors.slice(3),
  ];
}

export function spinPlan(distance: number, random = Math.random) {
  const reverse = random() < 0.35;
  const start = reverse ? distance : 0;
  const end = distance - start;
  const direction = reverse ? -1 : 1;
  const roll = random();
  // Keep the winner centered throughout the final settling motion.
  const offset =
    roll < 0.32
      ? 0.15 + random() * 0.18
      : roll < 0.6
        ? -0.12 - random() * 0.21
        : 0;
  const duration = 3.8 + random() * 1.7;
  const acceleration = 0.12 + random() * 0.15;
  const braking = 0.48 + random() * 0.17;
  const cruise = 1 - acceleration - braking;
  // Integrate a linear ramp, constant velocity and a quadratic deceleration.
  const speed = (distance - offset) / (acceleration / 2 + cruise + braking / 3);
  const ramp = start + (direction * speed * acceleration) / 2;
  const phases = [
    { steps: ramp, duration: duration * acceleration, ease: "power1.in" },
    {
      steps: ramp + direction * speed * cruise,
      duration: duration * cruise,
      ease: "none",
    },
    {
      steps: end - direction * offset,
      duration: duration * braking,
      ease: "power2.out",
    },
  ];
  if (offset)
    phases.push({
      steps: end,
      duration: offset > 0 ? 0.65 + random() * 0.45 : 0.32 + random() * 0.2,
      ease: "sine.inOut",
    });
  return { reverse, start, end, phases };
}
async function request(params: Filters, signal?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, 6500);
  try {
    const response = await fetch("/api/movies?" + new URLSearchParams(params), {
      signal: controller.signal,
    });
    if (!response.ok || response.status === 204) throw Error();
    return await response.json();
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
export async function searchFilms(
  search: string,
  page = 1,
  signal?: AbortSignal,
) {
  const term = search.trim().replace(/\s+/g, " ");
  const data = await request({ search: term, page: String(page) }, signal);
  if (!Array.isArray(data?.results)) throw Error("Resposta inválida");
  const hits = cleanList(
    data.results.map((x: any) => ({
      id: x?.id,
      title: x?.title,
      poster: x?.poster_path,
      adult: x?.adult,
      video: x?.video,
      year: Number(String(x?.release_date ?? "").slice(0, 4)),
    })),
  );
  const exact = (m: { title: string }) =>
    Number(normalize(m.title) === normalize(term));
  return {
    hits: hits.sort((a, b) => exact(b) - exact(a)),
    more: page < Math.min(500, data.total_pages),
  };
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
    genres:
      x.genres?.map((g: any) => g.name).join(", ") ||
      Object.keys(genres)
        .filter((k) => x.genre_ids?.includes(genres[k]))
        .join(", "),
    plot: x.overview,
    video: x.videos?.results.find(
      (v: any) => v.site === "YouTube" && v.type === "Trailer",
    )?.key,
    offers: x["watch/providers"]?.results ? offers(br) : undefined,
    providers: br?.flatrate?.map((v: any) => v.provider_name),
    url: br?.link,
  };
}
let recent:
  { id: number; until: number; value: Promise<Movie | undefined> } | undefined;
export function detail(id: number) {
  if (recent?.id === id && recent.until > Date.now()) return recent.value;
  const value = fetchDetail(id);
  recent = { id, until: Date.now() + 3600000, value };
  value.then((movie) => {
    if (!movie?.offers && recent?.value === value) recent = undefined;
  });
  return value;
}
async function fetchDetail(id: number) {
  try {
    const data = await request({ id: String(id) });
    if (data?.id !== id || typeof data.title !== "string" || !data.title.trim())
      throw Error("Filme inválido");
    return parse(data);
  } catch {
    return catalog.find((m) => m.id === id);
  }
}

// Keep page counts and a shuffled queue per filter set. HTTP caching handles individual pages.
type Discovery = {
  expires: number;
  first: Movie[];
  count: number;
  remaining: number[];
  last: number;
};
const searches = new Map<string, Discovery>();
export function trashReason(m: Movie) {
  if (curated.includes(m.id)) return "seleção manual de filmes trash";
  const text = (m.title + " " + (m.plot || ""))
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  if (/\b(parodia[s]?|spoof[s]?|parody|parodies)\b/.test(text))
    return "paródia na descrição";
  const creature =
    /\b(tubarao|tubaroes|sharks?|polvos?|octopus|aranhas?|spiders?|cobras?|snakes?|piranhas?|jacares?|alligators?|crocodilos?|crocodiles?|dinosaurs?|dinossauros?|insetos?|insects?)\b/;
  const twist =
    /\b(gigantes?|giants?|gigantic|mutantes?|mutants?|mutated|genetically|geneticamente|tornado[s]?|zumbis?|zombies?|robotic[oa]s?|robotic|voadores?|flying)\b/;
  if (creature.test(text) && twist.test(text))
    return "criaturas e fenômenos improváveis";
  if (
    /\b(killer (tomatoes|sofa|clowns?|klowns?|dolls?|tire)|pneu assassino|bonec[ao]s? assassin[ao]s?|tomates assassinos|palhacos assassinos)\b/.test(
      text,
    )
  )
    return "assassinos inusitados";
  if (
    /Comedy|Comédia/.test(m.genres) &&
    /Horror|Terror|Science Fiction|Ficção científica/i.test(m.genres)
  )
    return "comédia com terror ou ficção científica";
  return "";
}
export function chooseMovie(rows: Movie[], boost: boolean, casino = false) {
  if (casino)
    return pick(rows.flatMap((m) => (spectacle(m) ? [m, m, m, m] : [m])));
  if (!boost) return pick(rows);
  const tickets = rows.flatMap((m) => (trashReason(m) ? [m, m, m, m] : [m]));
  return pick(tickets);
}

async function discover(
  bad: boolean,
  f: Filters,
  skip: Set<number>,
  boost: boolean,
) {
  const params: Filters = { bad: bad ? "1" : "0" };
  for (const [k, v] of Object.entries({
    casino: f.casino,
    level: bad ? f.level : "",
    genre: genres[f.genre],
    country: countries[f.country],
    lang: f.lang,
    decade: f.decade,
    time: f.time,
  })) {
    if (v) params[k] = String(v);
  }
  const key = JSON.stringify(params);
  const parsePage = (rows: any[]): Movie[] =>
    rows
      .filter(
        (x) =>
          (!f.casino ||
            !x.origin_country?.length ||
            x.origin_country.includes("IN")) &&
          x.poster_path &&
          !x.adult &&
          !x.video,
      )
      .map(parse)
      .filter((m) => f.genre !== "Animation" || f.lang !== "ja" || isAnime(m))
      .filter((m) => eligible(m, bad, { level: f.level, casino: f.casino }));
  let search = searches.get(key);
  if (!search || search.expires < Date.now()) {
    const data = await request(params);
    search = {
      expires: Date.now() + 3600000,
      first: parsePage(data.results),
      count: Math.min(500, data.total_pages),
      remaining: [],
      last: 0,
    };
    if (searches.size >= 32) searches.delete(searches.keys().next().value!);
    searches.set(key, search);
  }
  const available = (rows: Movie[]) => rows.filter((m) => !skip.has(m.id));
  const popular = available(search.first);
  // Limit extra lookups for narrow filters or exhausted pages.
  for (let attempt = 0; attempt < Math.min(search.count, 2); attempt++) {
    if (!search.remaining.length) {
      search.remaining = shuffle(
        Array.from({ length: search.count }, (_, i) => i + 1),
      );
      if (search.count > 1 && search.remaining.at(-1) === search.last)
        search.remaining.unshift(search.remaining.pop()!);
    }
    const page = search.remaining.pop()!;
    search.last = page;
    const batch =
      page === 1
        ? popular
        : available(
            parsePage(
              (await request({ ...params, page: String(page) })).results,
            ),
          );
    if (batch.length) {
      const choice = chooseMovie(
        page !== 1 && popular.length && Math.random() < 0.15 ? popular : batch,
        boost,
        f.casino === "1",
      );
      return { choice, list: [...batch, ...popular] };
    }
  }
  return {
    choice: chooseMovie(popular, boost, f.casino === "1"),
    list: popular,
  };
}
export async function pool(
  bad: boolean,
  f: Filters,
  skip: Set<number>,
  preferTrash = true,
) {
  if (f.genre === "Anime") f = { ...f, genre: "Animation", lang: "ja" };
  const boost = bad && preferTrash;
  const local = catalog.filter((m) => eligible(m, bad, f) && !skip.has(m.id));
  const extra = f.casino ? [] : local.filter((m) => curated.includes(m.id));
  try {
    const india = bad && !f.country && !f.lang && Math.random() < 0.2;
    let group = await discover(
      bad,
      india ? { ...f, country: "India" } : f,
      skip,
      boost,
    );
    if (india && !group.choice) group = await discover(bad, f, skip, boost);
    if (group.choice) {
      const unique = new Map(
        [...group.list, ...shuffle(extra).slice(0, 3)].map((m) => [m.id, m]),
      );
      return {
        list: [...unique.values()],
        choice:
          !india && extra.length && Math.random() < (boost ? 0.2 : 0.08)
            ? pick(extra)
            : group.choice,
        online: true,
      };
    }
  } catch {
    /* Falha da API ou token ausente. */
  }
  return {
    list: local,
    choice: chooseMovie(local, boost, f.casino === "1"),
    online: false,
  };
}

// Each position carries exactly one sixth of the probability.
export function russianRound(good: Movie[], bad: Movie[]) {
  const films = shuffle([
    ...new Map(good.map((m) => [m.id, m])).values(),
  ]).slice(0, 5);
  const terrible = bad.find((m) => !films.some((g) => g.id === m.id));
  if (films.length < 5 || !terrible) return;
  const list = shuffle([...films, terrible]);
  return { list, choice: pick(list) };
}
export async function russianPool(
  f: Filters,
  skip: Set<number>,
  preferTrash: boolean,
) {
  const [good, bad] = await Promise.all([
    pool(false, f, skip),
    pool(true, f, skip, preferTrash),
  ]);
  const valid = (mode: boolean) =>
    catalog.filter((m) => eligible(m, mode, f) && !skip.has(m.id));
  const candidates = [...good.list];
  if (new Set(candidates.map((m) => m.id)).size < 5)
    candidates.push(...valid(false));
  const round = russianRound(
    candidates,
    bad.choice ? [bad.choice] : valid(true),
  );
  if (!round) return;
  return {
    ...round,
    online: round.choice.score <= 4.5 ? bad.online : good.online,
  };
}

// Short lists cycle through every entry instead of repeating one poster until the end.
export function listReel(list: Movie[], winner: Movie, random = Math.random) {
  const cycle = [
    winner,
    ...shuffle(
      list.filter((m) => m.id !== winner.id),
      random,
    ),
  ];
  const size = 24 + Math.floor(random() * 12);
  return Array.from(
    { length: size },
    (_, i) => cycle[(i + 4 + size * cycle.length - size) % cycle.length],
  );
}
