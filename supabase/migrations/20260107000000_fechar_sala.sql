create or replace function public.cine_close(room_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.cine_rooms
  where id=room_id and host=auth.uid() and players ? auth.uid()::text and expires_at>now();
  if not found then raise exception 'Só o anfitrião pode fechar uma sala ativa.'; end if;
end $$;
revoke execute on function public.cine_close(uuid) from public, anon;
grant execute on function public.cine_close(uuid) to authenticated;
