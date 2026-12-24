// Use a disposable local Postgres cluster with pg installed. Each run creates a fresh database.
import pg from "pg";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
assert.ok(
  process.env.PGHOST?.startsWith("/tmp/"),
  "Use an isolated Unix socket",
);
const connections = [];
async function connect(database) {
  const client = new pg.Client({ database });
  await client.connect();
  connections.push(client);
  return async (sql, values) => (await client.query(sql, values)).rows?.[0];
}
try {
  const admin = await connect("postgres");
  const db = "cine_test_" + randomUUID().replaceAll("-", "");
  await admin("create database " + db);
  const root = await connect(db);
  for (const role of ["anon", "authenticated"])
    if (!(await root("select 1 from pg_roles where rolname=$1", [role])))
      await root("create role " + role);
  await root(
    "create schema auth; create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$; grant usage on schema auth to authenticated;create publication supabase_realtime;",
  );
  const path = "supabase/migrations/";
  for (const f of readdirSync(path)
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await root(readFileSync(path + f, "utf8"));
  const users = Array.from({ length: 13 }, () => randomUUID());
  async function login(id) {
    const q = await connect(db);
    await q("set role authenticated");
    await q("select set_config('app.uid',$1,false)", [id]);
    return q;
  }
  const clients = await Promise.all(users.map(login));
  const host = clients[0],
    copy = await login(users[0]);
  const { id } = await host("select cine_join('Host') id");
  const state = () => root("select * from cine_rooms where id=$1", [id]);
  const { code } = await state();
  const join = (i) => clients[i]("select cine_join($1,$2)", ["P" + i, code]);
  await Promise.all(clients.slice(1, 11).map((_, i) => join(i + 1)));
  async function onlyOne(tasks, pattern) {
    const results = await Promise.allSettled(tasks);
    assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
    for (const x of results)
      if (x.status === "rejected") assert.match(x.reason.message, pattern);
  }
  await onlyOne([join(11), join(12)], /Sala cheia/);
  const members = Object.keys((await state()).players).map(
    (uid) => clients[users.indexOf(uid)],
  );
  assert.equal(members.length, 12);
  console.log("12/13 OK");
  const suggest = (q, remove = false) =>
    q("select cine_suggest($1,1,'A',2000,null,$2)", [id, remove]);
  await onlyOne(
    members.map((q) => suggest(q)),
    /já indicado/,
  );
  const owner = clients[users.indexOf((await state()).suggestions[1].owner)];
  await onlyOne([suggest(owner, true), suggest(copy, true)], /remover/);
  const pick = (q) => q("select cine_pick($1)", [id]);
  await onlyOne([pick(host), pick(copy)], /já foi sorteada/);
  const spinner = (await state()).spinner;
  await root("update cine_rooms set picked_at=now()-interval '4 seconds'");
  const draw = (q) => q("select cine_draw($1,array[11,12,13],0)", [id]);
  await onlyOne(
    [draw(clients[users.indexOf(spinner)]), draw(await login(spinner))],
    /Aguarde/,
  );
  assert.equal((await state()).round_no, 1);
  console.log("concurrent edits and spins OK");
  const vote = (q, yes) => q("select cine_vote($1,1,$2)", [id, yes]);
  await Promise.all(members.map((q, i) => vote(q, i % 2 === 0)));
  const tied = await state();
  assert.equal(Object.keys(tied.votes).length, 12);
  assert.equal(tied.tie_accepted, tied.votes[tied.tie_draw.winner]);
  await assert.rejects(vote(copy, true), /indisponível/);
  await host("select cine_leave($1)", [id]);
  const after = await state();
  assert.notEqual(after.host, users[0]);
  assert.deepEqual(tied.tie_draw, after.tie_draw);
  console.log("12 votes, tie, host transfer OK");
  await root("update cine_rooms set round_no=2,votes='{}',movie_id=12");
  const remaining = Object.keys(after.players).filter((k) => k !== after.host);
  await Promise.all(
    remaining.map((k, i) =>
      clients[users.indexOf(k)]("select cine_vote($1,2,$2)", [id, i % 2 === 0]),
    ),
  );
  assert.equal((await state()).tie_draw, null);
  await clients[users.indexOf(after.host)]("select cine_leave($1)", [id]);
  const final = await state();
  assert.equal(Object.keys(final.tie_draw.names).length, 10);
  assert.equal(final.votes[final.tie_draw.winner], final.tie_accepted);
  console.log("host exit during partial vote OK");
} finally {
  await Promise.all(connections.map((c) => c.end()));
}
