-- Mannschaftskasse Wesselbleker Prinzen: Datenbank für die GitHub-Pages-Version
--
-- Einmal im Supabase-Dashboard ausführen: SQL Editor → New query → diesen Inhalt einfügen →
-- in den letzten Zeilen KASSENWART-EMAIL ersetzen → Run.
-- Das Skript lässt sich gefahrlos erneut ausführen; vorhandene Daten bleiben erhalten.
--
-- Aufbau
--   roles  E-Mail-Adresse → Rolle ('kassenwart' oder 'prinz')
--   docs   alle Kassendaten als Dokumente (collection + id + JSON), wie in der claude.ai-Version:
--          settings/main, members/<id>, tx/<id>, private/<mitgliedId>
--   Speicher-Bucket "belege" für Fotos und PDFs (nicht öffentlich)
--
-- Regeln (Row Level Security)
--   Kassenwart: liest und schreibt alles.
--   Prinz:      liest alles außer der Sammlung "private" (Geburtsdatum, Telefon), schreibt nichts.
--   Alle anderen, auch angemeldete Fremde: sehen nichts.

create table if not exists public.roles (
  email text primary key check (email = lower(email)),
  role  text not null check (role in ('kassenwart', 'prinz'))
);

create table if not exists public.docs (
  collection text not null,
  id         text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);

-- Rolle der angemeldeten Person (null = kein Zugriff)
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.roles where email = lower(auth.jwt() ->> 'email')
$$;
revoke all on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;

alter table public.roles enable row level security;
alter table public.docs  enable row level security;

-- Tabellenrechte: Anonyme bekommen nichts, Angemeldete nur über die Regeln unten
revoke all on public.roles, public.docs from anon;
grant select, insert, update, delete on public.roles, public.docs to authenticated;

drop policy if exists roles_select on public.roles;
drop policy if exists roles_write  on public.roles;
drop policy if exists docs_select  on public.docs;
drop policy if exists docs_write   on public.docs;

create policy roles_select on public.roles for select to authenticated
  using (email = lower(auth.jwt() ->> 'email') or public.my_role() = 'kassenwart');
create policy roles_write on public.roles for all to authenticated
  using (public.my_role() = 'kassenwart') with check (public.my_role() = 'kassenwart');

create policy docs_select on public.docs for select to authenticated
  using (public.my_role() = 'kassenwart' or (public.my_role() = 'prinz' and collection <> 'private'));
create policy docs_write on public.docs for all to authenticated
  using (public.my_role() = 'kassenwart') with check (public.my_role() = 'kassenwart');

-- Wachhalten: GitHub-Workflow keepalive.yml ruft diese Funktion zweimal pro Woche auf,
-- damit das kostenlose Projekt nicht pausiert. Sie liest keine Daten.
create or replace function public.keepalive() returns integer language sql stable as $$ select 1 $$;
grant execute on function public.keepalive() to anon, authenticated;

-- Live-Aktualisierung: Änderungen erscheinen sofort bei allen (Regeln gelten auch hier)
alter table public.docs replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null;
end $$;

-- Belege
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('belege', 'belege', false, 33554432, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists belege_select on storage.objects;
drop policy if exists belege_insert on storage.objects;
drop policy if exists belege_delete on storage.objects;
create policy belege_select on storage.objects for select to authenticated
  using (bucket_id = 'belege' and public.my_role() in ('kassenwart', 'prinz'));
create policy belege_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'belege' and public.my_role() = 'kassenwart');
create policy belege_delete on storage.objects for delete to authenticated
  using (bucket_id = 'belege' and public.my_role() = 'kassenwart');

-- Die beiden Konten und ihre Rollen. Die Konten selbst legst du unter
-- Authentication → Users → Add user → Create new user an (mit „Auto Confirm User“).
-- VOR DEM AUSFÜHREN: KASSENWART-EMAIL durch die E-Mail-Adresse des Kassenwarts ersetzen
-- (klein geschrieben). Bleibt der Platzhalter stehen, bricht das Skript ab und ändert nichts.
insert into public.roles (email, role) values
  ('KASSENWART-EMAIL', 'kassenwart'),
  ('reader@uhc-prinzen.de', 'prinz')
on conflict (email) do update set role = excluded.role;

-- Kassenwart später wechseln (alte Adresse entfernen, neue eintragen):
--   delete from public.roles where role = 'kassenwart';
--   insert into public.roles (email, role) values ('neue@adresse.de', 'kassenwart');
