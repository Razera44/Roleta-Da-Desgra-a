-- NULL sem desempate, true aprovado, false rejeitado. Preserva os votos reais.
alter table public.cine_rooms add column tie_accepted boolean;

create or replace function public.cine_check_rejection()
returns trigger language plpgsql set search_path = '' as $$
declare
  total integer;
  rejected integer;
  accepted integer;
begin
  if new.round_no is distinct from old.round_no then
    new.tie_accepted := null;
  elsif old.tie_accepted is not null then
    if new.votes is distinct from old.votes then
      raise exception 'Votação encerrada';
    end if;
    return new;
  end if;
  if new.movie_id is null or new.spinner is not null or new.votes = '{}'::jsonb then
    return new;
  end if;
  select count(*), count(*) filter (where new.votes -> uid = 'false'::jsonb),
         count(*) filter (where new.votes -> uid = 'true'::jsonb)
    into total, rejected, accepted from jsonb_object_keys(new.players) uid;
  if total > 0 and accepted = rejected and accepted + rejected = total then
    new.tie_accepted := random() < 0.5;
  end if;
  if rejected * 2 > total or new.tie_accepted is false then
    new.movie_id := null;
  end if;
  return new;
end $$;

create or replace trigger cine_check_rejection
before update of votes, players, round_no on public.cine_rooms
for each row execute function public.cine_check_rejection();
