-- Cinema ou Sofrimento | Execute o arquivo inteiro no SQL Editor do Supabase.
-- Uma linha por sala mantém participantes, sorteio e votos sincronizados.
begin;
create table if not exists public.cine_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host uuid not null,
  players jsonb not null,
  round_no integer not null default 0,
  movie_id integer,
  mode integer check (mode between 0 and 4),
  drawn_at timestamptz,
  votes jsonb not null default '{}',
  expires_at timestamptz not null default (now() + interval '6 hours')
);
alter table public.cine_rooms enable row level security;
revoke all on public.cine_rooms from public, anon, authenticated;
grant select on public.cine_rooms to authenticated;
do $$
begin
  if not exists (select from pg_policies where schemaname='public'
      and tablename='cine_rooms' and policyname='cine_members') then
    create policy cine_members on public.cine_rooms for select to authenticated
      using (expires_at > now() and players ? (select auth.uid())::text);
  end if;
  if not exists (select from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='cine_rooms') then
    alter publication supabase_realtime add table public.cine_rooms;
  end if;
end $$;

-- Sem código cria uma sala. Com código entra ou recupera a sessão.
create or replace function public.cine_join(nickname text, invite text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  n text := trim(nickname);
  r public.cine_rooms;
begin
  if u is null or coalesce(length(n),0) not between 1 and 22 or n ~ '[[:cntrl:]]'
    then raise exception 'Informe um apelido válido'; end if;
  if invite is null then
    perform pg_advisory_xact_lock(hashtext(u::text));
    if exists(select from public.cine_rooms where host=u and expires_at>now())
      then raise exception 'Você já tem uma sala ativa'; end if;
    insert into public.cine_rooms(code,host,players)
      values(upper(left(gen_random_uuid()::text,6)),u,jsonb_build_object(u::text,n))
      returning id into r.id;
    return r.id;
  end if;
  select * into r from public.cine_rooms
    where code=upper(trim(invite)) and expires_at>now() for update;
  if not found then raise exception 'Sala indisponível'; end if;
  if r.players ? u::text then return r.id; end if;
  if (select count(*) from jsonb_object_keys(r.players)) >= 12
    then raise exception 'Sala cheia'; end if;
  if exists(select from jsonb_each_text(r.players) where lower(value)=lower(n))
    then raise exception 'Apelido em uso'; end if;
  update public.cine_rooms set players=players||jsonb_build_object(u::text,n),
    expires_at=now()+interval '6 hours' where id=r.id;
  return r.id;
end $$;

-- O anfitrião envia os IDs elegíveis do catálogo. O banco sorteia um deles.
create or replace function public.cine_draw(room_id uuid, candidates integer[], game_mode integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  pool integer[];
  winner integer;
begin
  if coalesce(cardinality(candidates),0) not between 1 and 500
    or game_mode is null or game_mode not between 0 and 4
    then raise exception 'Sorteio inválido'; end if;
  select array_agg(distinct v) into pool from unnest(candidates) v where v>0;
  if pool is null then raise exception 'Sem filmes'; end if;
  winner := pool[1+floor(random()*cardinality(pool))::int];
  update public.cine_rooms set movie_id=winner,mode=game_mode,round_no=round_no+1,
    drawn_at=now(),votes='{}',expires_at=now()+interval '6 hours'
    where id=room_id and host=auth.uid() and expires_at>now()
    and (drawn_at is null or drawn_at<now()-interval '10 seconds');
  if not found then raise exception 'Sorteio indisponível'; end if;
  return winner;
end $$;

create or replace function public.cine_vote(room_id uuid, turn_number integer, accept_movie boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare u text := auth.uid()::text;
begin
  update public.cine_rooms set votes=votes||jsonb_build_object(u,accept_movie),
    expires_at=now()+interval '6 hours'
    where id=room_id and expires_at>now() and players ? u and not (votes ? u)
    and round_no=turn_number and movie_id is not null and accept_movie is not null;
  if not found then raise exception 'Voto indisponível'; end if;
end $$;

create or replace function public.cine_leave(room_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.cine_rooms;
  u uuid := auth.uid();
begin
  select * into r from public.cine_rooms where id=room_id and players ? u::text for update;
  if not found then return; end if;
  r.players := r.players - u::text;
  if r.players='{}' then
    delete from public.cine_rooms where id=room_id;
  else
    update public.cine_rooms set players=r.players,
      host=case when host=u then (select key::uuid from jsonb_each(r.players) limit 1) else host end
      where id=room_id;
  end if;
end $$;

revoke execute on function public.cine_join(text,text), public.cine_draw(uuid,integer[],integer),
  public.cine_vote(uuid,integer,boolean), public.cine_leave(uuid) from public,anon;
grant execute on function public.cine_join(text,text), public.cine_draw(uuid,integer[],integer),
  public.cine_vote(uuid,integer,boolean), public.cine_leave(uuid) to authenticated;

-- O acesso expira mesmo sem Cron. Com Cron ativo, apaga as salas vencidas a cada hora.
do $$
begin
  if exists(select from pg_extension where extname='pg_cron') then
    perform cron.schedule('cine-expirar-salas','17 * * * *',
      'delete from public.cine_rooms where expires_at <= now()');
  end if;
end $$;
commit;
select 'Salas configuradas' as resultado,
  exists(select from pg_extension where extname='pg_cron') as limpeza_automatica;
