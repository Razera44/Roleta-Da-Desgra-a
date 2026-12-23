-- Relógio da mesma base que registra picked_at e drawn_at.
create or replace function public.cine_clock() returns bigint
language sql volatile security invoker set search_path = '' as $$
  select floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
$$;
revoke execute on function public.cine_clock() from public, anon;
grant execute on function public.cine_clock() to authenticated;
