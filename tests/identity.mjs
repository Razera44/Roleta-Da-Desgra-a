// Com @electric-sql/pglite instalado, rode node tests/identity.mjs supabase/migrations/*.sql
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
const { id } = await q("select cine_join('Osvald') id");
const { code } = await q("select code from cine_rooms");
async function denied(s) {
  try {
    await q(s);
  } catch {
    return;
  }
  throw Error("allowed " + s);
}
await login(2);
await denied("select cine_rename('" + id + "','bad')");
await denied("select cine_join(' OSVALD ','" + code + "')");
await q("select cine_join('Ana','" + code + "')");
await denied("select cine_rename('" + id + "','osvald')");
await q("select cine_rename('" + id + "','Maria')");
await login(1);
await q("select cine_join('Osvald  Silva','" + code + "')");
const r = await q("select * from cine_rooms");
if (
  r.players[r.host] !== "Osvald Silva" ||
  !Object.values(r.players).includes("Maria") ||
  Number(r.revision) !== 3
)
  throw Error("identity");
await q("select cine_leave('" + id + "')");
await login(2);
const t = await q("select * from cine_rooms");
if (t.players[t.host] !== "Maria") throw Error("host");
console.log("identity PASS");
