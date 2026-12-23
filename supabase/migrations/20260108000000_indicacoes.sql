alter table public.cine_rooms
  add column suggestions jsonb not null default '{}',
  add column drawn_list jsonb not null default '{}',
  add column list_seen integer[] not null default '{}',
  drop constraint cine_rooms_mode_check,
  add constraint cine_rooms_mode_check check (mode between 0 and 5);

create function public.cine_suggest(room_id uuid, film_id integer, film_title text, film_year integer, poster_path text, removing boolean)
returns void language plpgsql security definer set search_path='' as $$
declare
  u uuid := auth.uid();
  r public.cine_rooms;
  k text := film_id::text;
begin
  select * into r from public.cine_rooms where id=room_id and players ? u::text and expires_at>now() for update;
  if not found then raise exception 'Sala indisponível'; end if;
  if removing then
    if not (r.suggestions ? k) or (r.host<>u and r.suggestions->k->>'owner' is distinct from u::text)
      then raise exception 'Só o autor ou o anfitrião pode remover a indicação'; end if;
    update public.cine_rooms set suggestions=suggestions-k,list_seen=array_remove(list_seen,film_id) where id=r.id;
    return;
  end if;
  if coalesce(film_id,0) not between 1 and 999999999 or coalesce(length(trim(film_title)),0) not between 1 and 160
    or film_title ~ '[[:cntrl:]]' or coalesce(film_year,0) not between 0 and 9999
    or (poster_path is not null and poster_path !~ '^/[a-zA-Z0-9_-]{1,80}[.]jpg$')
    then raise exception 'Filme inválido'; end if;
  if r.suggestions ? k then raise exception 'Filme já indicado'; end if;
  if (select count(*) from jsonb_object_keys(r.suggestions))>=50 then raise exception 'Limite de 50 filmes'; end if;
  update public.cine_rooms set suggestions=suggestions||jsonb_build_object(k,jsonb_build_object(
    'id',film_id,'title',trim(film_title),'year',film_year,'poster',poster_path,'owner',u)) where id=r.id;
end $$;

create function public.cine_draw_list(room_id uuid, avoid boolean)
returns integer language plpgsql security definer set search_path='' as $$
declare
  r public.cine_rooms;
  u uuid := auth.uid();
  winner integer;
  pool jsonb;
begin
  select * into r from public.cine_rooms where id=room_id and players ? u::text and expires_at>now() for update;
  if not found or not coalesce((r.spinner=u and r.picked_at<=now()-interval '3 seconds')
    or (r.spinner is null and r.players-u::text='{}'::jsonb),false)
    or r.drawn_at>=now()-interval '10 seconds' then raise exception 'Aguarde sua vez e o intervalo entre filmes.'; end if;
  if (select count(*) from jsonb_object_keys(r.suggestions))<2 then raise exception 'Indique pelo menos dois filmes.'; end if;
  select jsonb_object_agg(key,value) into pool from jsonb_each(r.suggestions)
    where not avoid or not (key::integer=any(r.list_seen));
  if pool is null then raise exception 'Todos já saíram. Adicione filmes ou desative Evitar repetidos.'; end if;
  select key::integer into winner from jsonb_object_keys(pool) as t(key) order by random() limit 1;
  update public.cine_rooms set
    played=case when u=any(played) then played else array_append(played,u) end,
    last_spinner=u, spinner=null,picked_at=null, movie_id=winner,mode=5,
    drawn_list=pool,list_seen=case when winner=any(list_seen) then list_seen else array_append(list_seen,winner) end,
    round_no=round_no+1,drawn_at=now(),votes='{}',expires_at=now()+interval '6 hours' where id=r.id;
  return winner;
end $$;
revoke execute on function public.cine_suggest(uuid,integer,text,integer,text,boolean),public.cine_draw_list(uuid,boolean) from public,anon;
grant execute on function public.cine_suggest(uuid,integer,text,integer,text,boolean),public.cine_draw_list(uuid,boolean) to authenticated;
