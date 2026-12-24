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
await login(1);
const { id } = await q("select cine_join('A') id");
const { code } = await q("select code from cine_rooms");
const suggest = (n, remove = false) =>
  q(
    "select cine_suggest('" +
      id +
      "'," +
      n +
      ",'Movie',2000,'/abc.jpg'," +
      remove +
      ")",
  );
const draw = () => q("select cine_draw_list('" + id + "',true) as id");
async function deny(f) {
  try {
    await f();
  } catch {
    return;
  }
  throw Error("unexpected success");
}
await suggest(1);
await deny(draw);
await login(2);
await deny(() => suggest(2));
await q("select cine_join('B','" + code + "')");
await deny(() => suggest(1, true));
await deny(() => suggest(1));
await suggest(2);
await deny(draw);
await login(1);
await suggest(2, true);
await suggest(2);
await d.exec(
  "reset role;update cine_rooms set spinner=host,picked_at=now()-interval '6 seconds'",
);
await login(1);
const a = await draw();
await deny(draw);
await d.exec(
  "reset role;update cine_rooms set drawn_at=null,spinner=host,picked_at=now()-interval '6 seconds'",
);
await login(1);
const b = await draw();
if (a.id === b.id || ![1, 2].includes(a.id) || ![1, 2].includes(b.id))
  throw Error("draw");
await deny(draw);
await deny(() => suggest(0));
await deny(() => suggest(1000000000));
for (let n = 3; n <= 50; n++) await suggest(n);
await deny(() => suggest(51));
await suggest(50, true);
await suggest(51);
const snapshot = await q("select drawn_list, suggestions from cine_rooms");
if (
  Object.keys(snapshot.suggestions).length !== 50 ||
  Object.keys(snapshot.drawn_list).length !== 1
)
  throw Error("snapshot or limit");
console.log("PASS");
