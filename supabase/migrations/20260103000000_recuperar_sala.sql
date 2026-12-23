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
    -- Uma tentativa repetida recupera a sala do próprio anfitrião.
    select * into r from public.cine_rooms
      where host=u and players ? u::text and expires_at>now()
      order by expires_at desc, id limit 1 for update;
    if found then return r.id; end if;
    insert into public.cine_rooms(code,host,players)
      values(upper(left(gen_random_uuid()::text,6)),u,jsonb_build_object(u::text,n))
      returning id into r.id;
    return r.id;
  end if;
  select * into r from public.cine_rooms
    where code=upper(trim(invite)) and expires_at>now() for update;
  if not found then raise exception 'Código não encontrado ou sala expirada. Confira o convite com o anfitrião.'; end if;
  if r.players ? u::text then return r.id; end if;
  if (select count(*) from jsonb_object_keys(r.players)) >= 12
    then raise exception 'Sala cheia'; end if;
  if exists(select from jsonb_each_text(r.players) where lower(value)=lower(n))
    then raise exception 'Apelido em uso'; end if;
  update public.cine_rooms set players=players||jsonb_build_object(u::text,n),
    expires_at=now()+interval '6 hours' where id=r.id;
  return r.id;
end $$;
