import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import catalog from "./catalog.json" with { type: "json" };
import { eligible, level } from "./rules.ts";
test("Limites de notas e votos", () => {
  for (const [score, votes, bad, expected] of [
    [7.5, 500, false, true],
    [7.5, 499, false, false],
    [7.49, 500, false, false],
    [4.5, 25, true, true],
    [4.51, 100, true, false],
    [2, 24, true, false],
    [0, 50, true, false],
  ]) {
    assert.equal(eligible({ score, votes }, bad, {}), expected);
  }
  assert.deepEqual([1.99, 2, 3.5].map(level), [
    "Inassistível",
    "Horrível",
    "Ruim",
  ]);
});
test("Catálogo e pôsteres", () => {
  for (const m of catalog) {
    assert.ok(eligible(m, m.score <= 4.5, {}));
    assert.ok(existsSync("public/" + m.id + ".jpg"));
  }
  for (const l of ["Inassistível", "Horrível", "Ruim"])
    assert.ok(catalog.some((m) => eligible(m, true, { level: l })));
  for (const bad of [true, false])
    assert.ok(catalog.some((m) => eligible(m, bad, { country: "India" })));
});
import handler from "./api/movies.ts";
import { createServer } from "node:http";
test("Function limita métodos, protege o token e habilita cache", async (t) => {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const endpoint = "http://127.0.0.1:" + server.address().port + "/";
  const call = globalThis.fetch;
  const old = process.env.TMDB_ACCESS_TOKEN;
  t.after(() => {
    server.close();
    if (old === undefined) delete process.env.TMDB_ACCESS_TOKEN;
    else process.env.TMDB_ACCESS_TOKEN = old;
  });
  delete process.env.TMDB_ACCESS_TOKEN;
  assert.equal((await call(endpoint)).status, 204);
  assert.equal((await call(endpoint, { method: "POST" })).status, 405);
  process.env.TMDB_ACCESS_TOKEN = "dummy-test";
  let url, auth;
  t.mock.method(globalThis, "fetch", async (target, options) => {
    url = new URL(target);
    auth = options.headers.Authorization;
    return Response.json({ results: [] });
  });
  const res = await call(endpoint + "?bad=1&level=Inassistível");
  assert.equal(res.status, 200);
  assert.equal(auth, "Bearer dummy-test");
  assert.equal(url.searchParams.get("vote_average.lte"), "1.999");
  assert.match(res.headers.get("vercel-cdn-cache-control"), /s-maxage=21600/);
  assert.ok(!(await res.text()).includes("dummy-test"));
  await call(endpoint + "?id=550");
  assert.equal(url.pathname, "/3/movie/550");
  assert.equal(
    url.searchParams.get("append_to_response"),
    "videos,watch/providers",
  );
});
