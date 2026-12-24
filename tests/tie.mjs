import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
const d = new PGlite();
await d.exec(
  "create role anon; create role authenticated; create schema auth;create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$; grant usage on schema auth to authenticated;create publication supabase_realtime;",
);
const q = async (s) => (await d.query(s)).rows[0];
const login = async (n) =>
  d.exec(
    "set role authenticated; set app.uid='11111111-1111-1111-1111-11111111111" +
      n +
      "'",
  );
for (const f of process.argv.slice(2)) await d.exec(fs.readFileSync(f, "utf8"));
for (const size of [2, 4, 6, 8, 10, 12]) {
  await d.exec("reset role;truncate cine_rooms");
  await login(1);
  const { id } = await q("select cine_join('host') id");
  const { code } = await q("select code from cine_rooms");
  for (let i = 2; i <= size; i++) {
    await login(i.toString(16));
    await q("select cine_join('P" + i + "','" + code + "')");
  }
  for (let r = 1; r <= 10; r++) {
    await d.exec(
      "reset role;update cine_rooms set movie_id=100,votes='{}',round_no=" + r,
    );
    for (let i = 1; i <= size; i++) {
      await login(i.toString(16));
      await q("select cine_vote('" + id + "'," + r + "," + (i % 2 === 1) + ")");
      const row = await q(
        "select votes,tie_draw,movie_id,tie_accepted from cine_rooms",
      );
      if (
        i === size &&
        (Object.keys(row.tie_draw.names).length !== size ||
          row.votes[row.tie_draw.winner] !== row.tie_accepted ||
          !row.tie_draw.names[row.tie_draw.winner])
      )
        throw Error("invalid winner");
      if (
        i < size &&
        (row.tie_draw || row.tie_accepted !== null || !row.movie_id)
      )
        throw Error("early");
      if (i === size && row.tie_accepted !== !!row.movie_id)
        throw Error("result");
    }
    const before = await q(
      "select tie_draw::text as tie_accepted from cine_rooms",
    );
    await d.exec("reset role;update cine_rooms set players=players");
    if (
      (await q("select tie_draw::text as tie_accepted from cine_rooms"))
        .tie_accepted !== before.tie_accepted
    )
      throw Error("reroll");
  }
  console.log(size, "ok");
}
