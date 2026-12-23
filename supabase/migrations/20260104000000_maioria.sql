-- A decisão e o voto que completou a maioria chegam juntos pelo Realtime.
create or replace function public.cine_check_rejection()
returns trigger language plpgsql set search_path = '' as $$
declare
  total integer;
  rejected integer;
begin
  if new.movie_id is null or new.spinner is not null or new.votes = '{}'::jsonb then
    return new;
  end if;
  select count(*), count(*) filter (where new.votes -> uid = 'false'::jsonb)
    into total, rejected from jsonb_object_keys(new.players) uid;
  if rejected * 2 > total then
    -- Sem filme ativo, cine_vote recusa votos atrasados. O rodízio continua.
    new.movie_id := null;
  end if;
  return new;
end $$;
revoke execute on function public.cine_check_rejection() from public, anon, authenticated;
create or replace trigger cine_check_rejection
before update of votes, players on public.cine_rooms
for each row execute function public.cine_check_rejection();
