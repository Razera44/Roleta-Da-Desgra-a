-- Execute uma vez no SQL Editor após a migração de salas.
begin;
alter table public.cine_rooms
  add column if not exists spinner uuid,
  add column if not exists picked_at timestamptz,
  add column if not exists last_spinner uuid,
  add column if not exists played uuid[] not null default '{}';

create or replace function public.cine_pick(room_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
 r public.cine_rooms;
 ids uuid[];
 eligible uuid[];
 chosen uuid;
begin
 select * into r from public.cine_rooms where id=room_id
   and host=auth.uid() and expires_at>now() for update;
 if not found then raise exception 'Só o anfitrião pode sortear a vez.'; end if;
 if r.spinner is not null and r.picked_at>now()-interval '90 seconds'
   then raise exception 'Esta vez já foi sorteada.'; end if;
 if r.drawn_at>now()-interval '7 seconds'
   then raise exception 'Aguarde o fim da roleta.'; end if;
 ids:=array(select k::uuid from jsonb_object_keys(r.players) k);
 if cardinality(ids)<2 then raise exception 'Convide mais alguém para sortear.'; end if;
 -- Em caso de ausência, a pessoa perde esta vez, mas continua no grupo.
 if r.spinner is not null then r.played:=array_append(r.played,r.spinner); end if;
 eligible:=array(select x from unnest(ids) x where x<>all(r.played));
 if cardinality(eligible)=0 then
   r.played:='{}';
   eligible:=ids;
 end if;
 if r.spinner is not null then eligible:=array_remove(eligible,r.spinner); end if;
 if cardinality(eligible)>1 then eligible:=array_remove(eligible,r.last_spinner); end if;
 chosen:=eligible[1+floor(random()*cardinality(eligible))::int];
 update public.cine_rooms set spinner=chosen,picked_at=now(),played=r.played,
   expires_at=now()+interval '6 hours' where id=room_id;
 return chosen;
end $$;
revoke execute on function public.cine_pick(uuid) from public,anon;
grant execute on function public.cine_pick(uuid) to authenticated;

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
  update public.cine_rooms set
    played=case when auth.uid()=any(played) then played else array_append(played,auth.uid()) end,
    last_spinner=auth.uid(),spinner=null,picked_at=null,
    movie_id=winner,mode=game_mode,round_no=round_no+1,
    drawn_at=now(),votes='{}',expires_at=now()+interval '6 hours'
    where id=room_id and players ? auth.uid()::text
    and ((spinner=auth.uid() and picked_at<=now()-interval '3 seconds')
      or (spinner is null and players - auth.uid()::text = '{}'::jsonb)) and expires_at>now()
    and (drawn_at is null or drawn_at<now()-interval '10 seconds');
  if not found then raise exception 'Aguarde sua vez e o intervalo de 10 segundos entre filmes.'; end if;
  return winner;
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
      spinner=case when spinner=u then null else spinner end,
      picked_at=case when spinner=u then null else picked_at end,
      host=case when host=u then (select key::uuid from jsonb_each(r.players) limit 1) else host end
      where id=room_id;
  end if;
end $$;

commit;
select 'Rodízio ativado' as resultado;
