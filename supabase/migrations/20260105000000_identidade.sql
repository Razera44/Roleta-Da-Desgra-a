alter table public.cine_rooms add column if not exists revision bigint not null default 0;

create or replace function public.cine_revision()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  return new;
end $$;
revoke execute on function public.cine_revision() from public, anon, authenticated;
create or replace trigger cine_revision before update on public.cine_rooms
for each row execute function public.cine_revision();

create or replace function public.cine_rename(room_id uuid, nickname text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  u text := auth.uid()::text;
  n text := trim(regexp_replace(nickname,'[[:space:]]+', ' ', 'g'));
  r public.cine_rooms;
begin
  if coalesce(length(n),0) not between 1 and 22 or nickname ~ '[[:cntrl:]]'
    then raise exception 'Informe um apelido válido'; end if;
  select * into r from public.cine_rooms
    where id=room_id and players ? u and expires_at>now() for update;
  if not found then raise exception 'Sala indisponível'; end if;
  if exists(select from jsonb_each_text(r.players) where key<>u and lower(trim(regexp_replace(value,'[[:space:]]+', ' ', 'g')))=lower(n))
    then raise exception 'Apelido em uso. Para retomar uma sessão, use o navegador original.'; end if;
  update public.cine_rooms set players=players||jsonb_build_object(u,n) where id=r.id;
end $$;
revoke execute on function public.cine_rename(uuid,text) from public, anon;
grant execute on function public.cine_rename(uuid,text) to authenticated;

create or replace function public.cine_join(nickname text, invite text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  n text := trim(regexp_replace(nickname,'[[:space:]]+', ' ', 'g'));
  r public.cine_rooms;
begin
  if u is null or coalesce(length(n),0) not between 1 and 22 or nickname ~ '[[:cntrl:]]'
    then raise exception 'Informe um apelido válido'; end if;
  if invite is null then
    perform pg_advisory_xact_lock(hashtext(u::text));
    -- Uma tentativa repetida recupera a sala do próprio anfitrião.
    select * into r from public.cine_rooms
      where host=u and players ? u::text and expires_at>now()
      order by expires_at desc, id limit 1 for update;
    if found then perform public.cine_rename(r.id,n); return r.id; end if;
    insert into public.cine_rooms(code,host,players)
      values(upper(left(gen_random_uuid()::text,6)),u,jsonb_build_object(u::text,n))
      returning id into r.id;
    return r.id;
  end if;
  select * into r from public.cine_rooms
    where code=upper(trim(invite)) and expires_at>now() for update;
  if not found then raise exception 'Código não encontrado ou sala expirada. Confira o convite com o anfitrião.'; end if;
  if r.players ? u::text then perform public.cine_rename(r.id,n); return r.id; end if;
  if (select count(*) from jsonb_object_keys(r.players)) >= 12
    then raise exception 'Sala cheia'; end if;
  if exists(select from jsonb_each_text(r.players) where lower(trim(regexp_replace(value,'[[:space:]]+', ' ', 'g')))=lower(n))
    then raise exception 'Apelido em uso. Para retomar uma sessão, use o navegador original.'; end if;
  update public.cine_rooms set players=players||jsonb_build_object(u::text,n),
    expires_at=now()+interval '6 hours' where id=r.id;
  return r.id;
end $$;
create or replace function public.cine_vote(room_id uuid, turn_number integer, accept_movie boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare u text := auth.uid()::text;
begin
  update public.cine_rooms set votes=votes||jsonb_build_object(u,accept_movie),
    expires_at=now()+interval '6 hours'
    where id=room_id and expires_at>now() and players ? u and not (votes ? u)
    and spinner is null and round_no=turn_number and movie_id is not null and accept_movie is not null;
  if not found then raise exception 'Voto indisponível'; end if;
end $$;
