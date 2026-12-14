-- Gestionale Ralph Lauren: preparazione del database Supabase.
-- Incolla tutto in SQL Editor > New query e premi Run (una volta sola).

-- Dati del gestionale
create table if not exists public.docs (
  path text primary key,
  coll text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists docs_coll_idx on public.docs (coll);
alter table public.docs enable row level security;
create policy "leggi" on public.docs for select to authenticated using (true);
create policy "crea" on public.docs for insert to authenticated with check (true);
create policy "modifica" on public.docs for update to authenticated using (true) with check (true);
create policy "elimina" on public.docs for delete to authenticated using (true);
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.docs to authenticated;
alter publication supabase_realtime add table public.docs;

-- Foto
insert into storage.buckets (id, name, public) values ('foto', 'foto', true) on conflict (id) do nothing;
create policy "foto leggi" on storage.objects for select to authenticated using (bucket_id = 'foto');
create policy "foto carica" on storage.objects for insert to authenticated with check (bucket_id = 'foto');
create policy "foto aggiorna" on storage.objects for update to authenticated using (bucket_id = 'foto');

-- Contatore delle richieste all'AI (limite giornaliero)
create table if not exists public.ai_uso (giorno date primary key, n int not null default 0);
alter table public.ai_uso enable row level security;
create or replace function public.ai_conta() returns int
language sql security definer set search_path = public as $$
  insert into ai_uso (giorno, n) values ((now() at time zone 'Europe/Rome')::date, 1)
  on conflict (giorno) do update set n = ai_uso.n + 1
  returning n;
$$;
revoke execute on function public.ai_conta() from public, anon, authenticated;

-- Codici segreti generati qui dentro: non escono mai dal database
create table if not exists public.segreti (k text primary key, valore text not null);
alter table public.segreti enable row level security;
insert into public.segreti values
  ('telegram', replace(gen_random_uuid()::text, '-', '')),
  ('cron', replace(gen_random_uuid()::text, '-', ''))
on conflict (k) do nothing;

-- Servizi per il riepilogo serale
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
