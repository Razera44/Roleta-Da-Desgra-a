alter table public.cine_rooms add column tie_draw jsonb;

create or replace function public.cine_check_rejection()
returns trigger language plpgsql set search_path = '' as $$
declare
  total integer;
  rejected integer;
  accepted integer;
  chosen text;
begin
  if new.round_no is distinct from old.round_no then
    new.tie_accepted := null;
    new.tie_draw := null;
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
    -- One entry per active voter. Keep the roster even if someone leaves.
    select uid into chosen from jsonb_object_keys(new.players) uid
      order by random() limit 1;
    new.tie_accepted := (new.votes ->> chosen)::boolean;
    new.tie_draw := jsonb_build_object(
      'winner',chosen,'names',new.players,'at',clock_timestamp()
    );
  end if;
  if rejected * 2 > total or new.tie_accepted is false then
    new.movie_id := null;
  end if;
  return new;
end $$;
