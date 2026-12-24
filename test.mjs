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
  for (const page of ["0", "501", "1.5", "x"]) assert.equal((await call(endpoint + "?search=teste&page=" + page)).status,400);
  await call(endpoint + "?search=Matrix&page=2");
  assert.equal(url.searchParams.get("page"), "2");
  assert.equal(url.searchParams.get("include_adult"), "false");
  const res = await call(endpoint + "?bad=1&level=Inassistível");
  assert.equal(res.status, 200);
  assert.equal(auth, "Bearer dummy-test");
  assert.equal(url.searchParams.get("vote_average.lte"), "1.999");
  assert.match(res.headers.get("vercel-cdn-cache-control"), /s-maxage=21600/);
  assert.ok(!(await res.text()).includes("dummy-test"));
  await call(endpoint + "?casino=1&country=US&level=Inassistível");
  assert.equal(url.searchParams.get("vote_average.lte"), "6.5");
  assert.equal(url.searchParams.get("with_origin_country"), "IN");
  assert.equal(url.searchParams.get("vote_count.gte"), "25");
  await call(endpoint + "?id=550");
  assert.equal(url.pathname, "/3/movie/550");
  assert.equal(
    url.searchParams.get("append_to_response"),
    "videos,watch/providers",
  );
});
import { initial, pool, reel } from "./movies.ts";
test("Pôsteres únicos e vencedor centralizado", () => {
  for (const bad of [false, true]) {
    const list = initial(bad);
    assert.equal(new Set(list.map((m) => m.id)).size, 7);
    assert.ok(list.every((m) => eligible(m, bad, {})));
    const strip = reel(list, list[0]);
    assert.equal(strip.at(-4), list[0]);
    assert.equal(new Set(strip.slice(-7)).size, 7);
  }
});
test("Percorre páginas sem repetição e preserva filtros e histórico", async (t) => {
  const pages = [];
  t.mock.method(Math, "random", () => 0.55);
  t.mock.method(globalThis, "fetch", async (url) => {
    const q = new URL(url, "http://local").searchParams;
    const page = Number(q.get("page") || 1);
    pages.push(page);
    assert.equal(q.get("country"), "IN");
    return Response.json({
      total_pages: 4,
      results: [0, 1].map((i) => ({
        id: page * 10 + i,
        poster_path: "/a.jpg",
        vote_average: 8,
        vote_count: 800,
      })),
    });
  });
  const skip = new Set([10, 20, 30, 40]);
  const winners = new Set();
  for (let i = 0; i < 4; i++) {
    const group = await pool(false, { country: "India" }, skip);
    assert.ok(group.online);
    assert.ok(group.list.every((m) => !skip.has(m.id)));
    winners.add(group.choice.id);
    skip.add(group.choice.id);
  }
  assert.deepEqual(pages.sort(), [1, 2, 3, 4]);
  assert.equal(winners.size, 4);
});
test("Mantém nível e país quando a API cai", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 502 }),
  );
  const filters = { country: "India", level: "Ruim" };
  const group = await pool(true, filters, new Set());
  assert.ok(
    !group.online &&
      group.list.length &&
      group.list.every((m) => eligible(m, true, filters)),
  );
});
import { trashReason, chooseMovie } from "./movies.ts";
test("Prioridade trash usa indícios de humor, sem depender do país ou da nota", (t) => {
  const plain = {
    ...catalog[0],
    id: 1,
    score: 1,
    country: "India",
    genres: "Drama",
    title: "Drama",
    plot: "Uma família muda de cidade.",
  };
  const monster = {
    ...plain,
    id: 2,
    plot: "Tubarões mutantes atacam a cidade.",
  };
  assert.equal(trashReason(plain), "");
  assert.ok(trashReason(monster));
  assert.ok(trashReason({ ...plain, genres: "Comedy, Horror" }));
  assert.ok(trashReason({ ...plain, id: 205321 }));
  assert.ok(trashReason({ ...plain, plot: "A giant spider attacks." }));
  t.mock.method(Math, "random", () => 0.3);
  assert.equal(chooseMovie([plain, monster], false), plain);
  assert.equal(chooseMovie([plain, monster], true), monster);
});
import { spinPlan } from "./movies.ts";
test("A roleta termina no vencedor em ambas as direções e em cada tipo de parada", (t) => {
  const random = t.mock.method(Math, "random", () => 0);
  const current = initial(true);
  for (const direction of [0.1, 0.9])
    for (const stop of [0.1, 0.45, 0.9]) {
      const slots = reel(current, current[2]);
      const rolls = [direction, stop];
      random.mock.mockImplementation(() => rolls.shift() ?? 0.5);
      const plan = spinPlan(slots.length);
      assert.equal(plan.reverse, direction < 0.35);
      assert.equal(plan.phases.length, stop < 0.6 ? 4 : 3);
      const sequence = plan.reverse
        ? [...slots.reverse(), ...current]
        : [...current, ...slots];
      assert.deepEqual(sequence.slice(plan.start, plan.start + 7), current);
      assert.equal(plan.phases.at(-1).steps, plan.end);
      assert.ok(Math.abs(plan.phases[2].steps - plan.end) < 0.5);
      assert.equal(sequence[plan.end + 3], current[2]);
      assert.ok(plan.phases.every((p) => p.duration > 0));
    }
});
import { stats, rarity, tiers } from "./progress.ts";
import { russianRound } from "./movies.ts";
test("Seis raridades respeitam os limites do TMDB", () => {
  assert.deepEqual([8.5, 8, 7.5, 4.5, 3.49, 1.99].map(rarity), tiers);
  assert.equal(rarity(6), undefined);
});
test("Roleta Russa exige cinco bons diferentes e um ruim", () => {
  const good = initial(false).slice(0, 5),
    bad = initial(true);
  assert.equal(russianRound([...good.slice(1), good[1]], bad), undefined);
  assert.equal(russianRound(good, []), undefined);
  const round = russianRound(good, bad);
  assert.equal(round.list.filter((m) => m.score <= 4.5).length, 1);
  assert.equal(round.list.length, 6);
  assert.ok(round.list.includes(round.choice));
});
test("Placar reconhece notas zero e preserva conquistas", () => {
  const m = { ...catalog[0], id: 1, score: 1.9, minutes: 91, russian: true };
  const d = {
    seen: [m],
    history: [m],
    ratings: { "1-0": "0", "1-1": "10" },
    unlocked: [],
  };
  const s = stats(d);
  assert.equal(s.split.gap, 10);
  assert.equal(s.minutes, 91);
  assert.equal(s.unlocked.length, 5);
  assert.deepEqual(
    stats({ ...d, seen: [], unlocked: s.unlocked }).unlocked,
    s.unlocked,
  );
});
import { completed, newSession, pain } from "./session.ts";
test("Bingo identifica linhas, colunas e diagonais sem repetir casas", () => {
  assert.equal(new Set(newSession().cells).size, 9);
  assert.equal(completed([0, 1]).length, 0);
  assert.equal(completed([0, 1, 2, 3, 6, 4, 8]).length, 4);
  assert.equal(completed([0, 1, 2, 3, 4, 5, 6, 7, 8]).length, 8);
});
test("Cassino Indiano e medidor de sofrimento", () => {
  const cards = initial(true, false, "India");
  assert.equal(cards.length, 7);
  assert.ok(cards.every((m) => eligible(m, true, { country: "India" })));
  assert.deepEqual([4.5, 3.2, 1.8].map(pain), [5.5, 6.8, 8.2]);
});
import { casinoTier, spectacle, indianEvents } from "./casino.ts";
import { events } from "./session.ts";
test("Cassino mantém a faixa exclusiva e o bingo independente", () => {
  const m = {
    ...catalog[0],
    country: "India",
    score: 6.5,
    votes: 25,
    genres: "Action",
  };
  const f = { casino: "1", country: "India" };
  assert.ok(eligible(m, true, f));
  assert.ok(!eligible(m, true, {}));
  assert.ok(!eligible({ ...m, score: 6.51 }, true, f));
  assert.ok(!eligible({ ...m, country: "Japan" }, true, f));
  assert.ok(!eligible({ ...m, votes: 24 }, true, f));
  assert.ok(spectacle(m));
  assert.equal(new Set([1, 2, 4, 6].map((n) => casinoTier(n).label)).size, 4);
  assert.equal(new Set(indianEvents).size, events.length);
});
import { activeIds, drawPlan, nameSlots } from "./cast.ts";
test("Sorteio mantém as posições das pessoas e centraliza cada vencedor", (t) => {
  const ids = activeIds({
    names: ["A", "B", "C", "D"],
    inactive: [1],
    director: null,
  });
  assert.deepEqual(ids, [0, 2, 3]);
  const random = t.mock.method(Math, "random", () => 0.5);
  for (const [index, id] of ids.entries()) {
    random.mock.mockImplementationOnce(() => (index + 0.5) / ids.length);
    const plan = drawPlan(ids);
    assert.equal(plan.winner, id);
    assert.equal(plan.slots[plan.steps + 1], id);
    assert.ok(!plan.slots.includes(1));
  }
});
test("Maior discordância inclui os novos participantes", () => {
  const d = {
    seen: [{ id: 7, title: "Teste" }],
    history: [],
    unlocked: [],
    ratings: { "7-0": "4", "7-1": "", "7-2": "0", "7-5": "10" },
  };
  assert.equal(stats(d).split.gap, 10);
});

import {roundRandom} from "./movies.ts";
test("Salas reproduzem a mesma roleta, com o filme do banco no centro",()=>{
  function play(seed) {
    const random=roundRandom(seed)
    const cards=reel(catalog,catalog[0],random)
    const plan=spinPlan(cards.length,random)
    return {cards,plan}
  }
  for(let seed=1;seed<=20;seed++){
    const {cards,plan}=play(seed)
    assert.deepEqual(play(seed),{cards,plan})
    assert.equal(cards.at(-4).id,catalog[0].id)
  }
})

test("O último nome centralizado coincide com o vencedor em salas de 2 a 12", () => {
  for (let n = 2; n <= 12; n++) {
    const ids = Array.from({ length: n }, (_, i) => String(i));
    for (const winner of ids) {
      const slots = nameSlots(ids, winner, 27);
      assert.equal(slots[28], winner);
      assert.equal(slots.length, 30);
    }
  }
});

import { calibrate, roomNow } from "./roomClock.ts";
test("Relógio da sala usa a amostra de menor latência e corrige o desvio", async (t) => {
  const times = [1450, 1470, 1470, 1670, 1700];
  t.mock.method(Date, "now", () => times.shift());
  const server = [1010, 1190];
  await calibrate(async () => server.shift());
  assert.equal(roomNow(), 1250);
});

import {offers,unanimous} from "./watch.ts";
test("Aprovação exige todos os participantes atuais",()=>{
  for(let n=1;n<=12;n++){
    const players={},votes={old:false};
    for(let i=0;i<n;i++) {players[i]="Pessoa "+i;votes[i]=true}
    assert.equal(unanimous(players,votes),true);
    votes[0]=false;
    assert.equal(unanimous(players,votes),false);
    delete votes[0];
    assert.equal(unanimous(players,votes),false);
  }
  assert.equal(unanimous({},{}),false);
});
test("Plataformas brasileiras sem duplicatas por categoria",()=>{
  const item={provider_name:"Teste"};
  assert.deepEqual(offers(),[]);
  const list=offers({flatrate:[item,item],ads:[item],free:[item],rent:[item],buy:[item]});
  assert.equal(list.length,5);
  assert.ok(list.every(group=>group.services.length===1));
});

import {listReel} from './movies.ts';
test("Lista personalizada mantém o vencedor no centro, sem incluir filmes externos",()=>{
 for(const n of [1,2,3,7,50]){
 const items=catalog.slice(0,n);
 for(const winner of items){
 const slots=listReel(items,winner);
 assert.equal(slots.at(-4).id,winner.id);
 assert.ok(slots.every(item=>items.includes(item)));
 if(n>1)assert.ok(slots.every((m,i)=>!i||slots[i-1].id!==m.id));
 }
 }
});
test("Anime pede animação japonesa e mantém o filtro sem API", async (t) => {
  let params;
  t.mock.method(globalThis, "fetch", async (url) => {
    params = new URL(url, "https://example.org").searchParams;
    return new Response(null, { status: 204 });
  });
  const group = await pool(false, { genre: "Anime", lang: "en" }, new Set());
  assert.equal(params.get("genre"), "16");
  assert.equal(params.get("lang"), "ja");
  assert.ok(group.choice);
  assert.ok(group.list.every(m => m.lang === "ja" && m.genres.includes("Animation")));
});
test("Anime exclui live-action japonês e animação de outro idioma na API", async t => {
  const row = {poster_path:"/a.jpg", vote_average:8, vote_count:1000, original_language:"ja", genre_ids:[16]};
  t.mock.method(globalThis,"fetch",async()=>Response.json({total_pages:1,results:[
    {...row,id:11,genre_ids:[28]}, {...row,id:12,original_language:"en"}, {...row,id:13}
  ]}));
  const group = await pool(false,{genre:"Anime", decade:"2010"}, new Set());
  assert.deepEqual(group.list.map(m=>m.id),[13]);
  assert.equal(group.choice.id,13);
});
import { preview, animeCovers } from "./movies.ts";
test("Prévia varia o centro sem alterar o catálogo nem sair do filtro", () => {
  const original = [...animeCovers];
  let previous = original[0].id;
  for (let i = 0; i < 100; i++) {
    const cards = preview(animeCovers, previous, roundRandom(i));
    assert.equal(cards.length, 7);
    assert.notEqual(cards[3].id, previous);
    assert.ok(cards.every(m => original.includes(m)));
    previous = cards[3].id;
  }
  assert.deepEqual(original, animeCovers);
  assert.deepEqual(preview([]), []);
  assert.equal(preview([original[0]])[3], original[0]);
  assert.deepEqual(preview(original, undefined, roundRandom(8)), preview(original, undefined, roundRandom(8)));
});

import { cleanList, changeList } from "./suggestions.ts";
import { searchFilms } from "./movies.ts";

test("Indicações inválidas, duplicadas e sem pôster", () => {
  const m = {id:1, title:"  Filme\n  teste  ", year:NaN, poster:"https://example.org"};
  assert.deepEqual(cleanList([null, {}, m, m, {...m,id:2,title:" "}, {...m,id:-1}, {...m,id:1.5}]), [
    {id:1,title:"Filme teste",year:0,poster:""}
  ]);
  assert.deepEqual(cleanList({}), []);
});

test("Indicações preservam homônimos, impedem clique duplo e limitam a 50", () => {
  const source = Array.from({length:51}, (_,i)=>({id:i+1,title:"Mesmo nome",year:2000+i}));
  const list = cleanList(source);
  assert.equal(list.length,50);
  assert.deepEqual(changeList(list,source[50],false),list);
  const reduced = changeList(list,source[0],true);
  assert.deepEqual(changeList(reduced,source[1],false),reduced);
  assert.equal(changeList(reduced,source[50],false).at(-1).id,51);
});

test("Busca prioriza o título exato e exclui vídeos e resultados impróprios", async t => {
  t.mock.method(globalThis,"fetch", async url=>{
    assert.equal(new URL(url,"https://example.org").searchParams.get("page"),"2");
    return Response.json({total_pages:3,results:[null,{id:1,title:"Duna 2"},{id:2,title:"Duna"},{id:2,title:"Duna"},{id:3,title:"Duna",adult:true},{id:4,title:"Duna",video:true}]});
  });
  const {hits,more}=await searchFilms(" duna ",2);
  assert.deepEqual(hits.map(x=>x.id),[2,1]);
  assert.ok(more);
});

import { approved } from "./watch.ts";
import { restore } from "./restore.ts";
import { detail } from "./movies.ts";
test("Votos parciais, maiorias, empates e votos de ex-participantes", () => {
  for (let size = 1; size <= 12; size++) {
    const players = Object.fromEntries(Array.from({ length: size }, (_, i) => [i, "P"+i]));
    for (let count = 0; count <= size; count++) {
      for (let yes = 0; yes <= count; yes++) {
        const votes = Object.fromEntries(Array.from({ length: count }, (_, i) => [i, i < yes]));
        votes.saiu = true;
        assert.equal(approved(players, votes, null), count === size && yes * 2 > size);
        if (count === size && yes * 2 === size) {
          for (const decision of [true, false]) assert.equal(approved(players, votes, decision), decision);
        }
      }
    }
  }
});
test("Recupera dados locais sem apagar filmes válidos", () => {
  const data = restore({ names: [null, 2], seen: null, history: [null, catalog[0], {}],
    favorites: {}, inactive:[0,1,1], ratings:null, sessions: {7:{}}, director:99 });
  assert.deepEqual(data.names, ["Amigo 1","Amigo 2"]);
  assert.deepEqual(data.history,[catalog[0]]);
  assert.deepEqual(data.sessions,{});
  assert.deepEqual(data.inactive,[]);
  assert.equal(data.director,null);
  assert.deepEqual(restore(data),data);
});
test("Detalhes de outro filme não substituem o vencedor", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({id:99999999,title:"Outro"}));
  assert.equal((await detail(catalog[0].id)).id,catalog[0].id);
});

test("100 sorteios offline sem repetição, com o vencedor no centro", async t => {
  t.mock.method(globalThis, "fetch", async () => { throw Error("offline"); });
  const previous = new Set();
  for (let i = 0; i < 100; i++) {
    const { choice, list } = await pool(false, {}, previous);
    assert.ok(choice && !previous.has(choice.id));
    assert.ok(list.every(movie => !previous.has(movie.id)));
    const cards = reel(list, choice);
    assert.equal(cards.at(-4).id, choice.id);
    previous.add(choice.id);
  }
  const exhausted = await pool(false, {}, new Set(catalog.map(m => m.id)));
  assert.equal(exhausted.list.length, 0);
  assert.ok(!exhausted.choice);
});
