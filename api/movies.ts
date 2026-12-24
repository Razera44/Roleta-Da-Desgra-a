import type { IncomingMessage, ServerResponse } from "node:http";
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  if (req.method !== "GET") {
    res.writeHead(405, { Allow: "GET" }).end();
    return;
  }
  const token = process.env.TMDB_ACCESS_TOKEN;
  if (!token) {
    res.writeHead(204).end();
    return;
  }
  const q = new URL(req.url!, "http://localhost").searchParams;
  const id = q.get("id"),
    casino = q.get("casino") === "1",
    bad = casino || q.get("bad") === "1";
  const p = new URLSearchParams({ language: "pt-BR" });
  let path = "discover/movie";
  if (q.has("search")) {
    const term = q.get("search")!.trim();
    if (!term || term.length > 80) {
      res.writeHead(400).end();
      return;
    }
    const page = Number(q.get("page") ?? 1);
    if (!Number.isInteger(page) || page < 1 || page > 500) {
      res.writeHead(400).end();
      return;
    }
    p.set("page", String(page));
    path = "search/movie";
    p.set("query", term);
    p.set("include_adult", "false");
  } else if (id && /^\d{1,9}$/.test(id)) {
    path = "movie/" + id;
    p.set("append_to_response", "videos,watch/providers");
  } else {
    p.set("vote_count.gte", bad ? "25" : "500");
    p.set(
      "vote_average." + (bad ? "lte" : "gte"),
      casino ? "6.5" : bad ? "4.5" : "7.5",
    );
    const page = Number(q.get("page"));
    p.set(
      "page",
      String(page > 0 && page <= 500 && Number.isInteger(page) ? page : 1),
    );
    for (const [key, param] of Object.entries({
      genre: "with_genres",
      country: "with_origin_country",
      lang: "with_original_language",
    })) {
      const value = q.get(key);
      if (value && /^(\d{1,6}|[a-zA-Z]{2})$/.test(value)) p.set(param, value);
    }
    const y = Number(q.get("decade"));
    if (y >= 1900 && y <= 2030) {
      p.set("primary_release_date.gte", y + "-01-01");
      p.set("primary_release_date.lte", y + 9 + "-12-31");
    }
    const t = q.get("time");
    p.set("with_runtime.gte", t === "120" ? "91" : t === "long" ? "121" : "1");
    if (t === "90" || t === "120") p.set("with_runtime.lte", t);
    if (bad) {
      if (casino) p.set("with_origin_country", "IN");
      const l = casino ? null : q.get("level");
      p.set(
        "vote_average.gte",
        l === "Ruim" ? "3.5" : l === "Horrível" ? "2" : "0.001",
      );
      if (l === "Horrível" || l === "Inassistível")
        p.set("vote_average.lte", l === "Horrível" ? "3.499" : "1.999");
    }
  }
  try {
    const r = await fetch("https://api.themoviedb.org/3/" + path + "?" + p, {
      headers: { Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) throw Error();
    const body = await r.json();
    res
      .writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600",
        "Vercel-CDN-Cache-Control":
          "public, s-maxage=21600, stale-while-revalidate=86400",
      })
      .end(JSON.stringify(body));
  } catch {
    res.writeHead(502).end();
  }
}
