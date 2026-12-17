-- Mannschaftskasse: Kassenwart nur mit Code aus der Authenticator-App (zweiter Faktor, TOTP)
--
-- Teil 4. Setzt Teil 1 bis 3 voraus. Lässt sich gefahrlos erneut ausführen.
--
-- Warum: Die Seite ist öffentlich erreichbar. Wer nur das Passwort des Kassenwarts kennt (erraten,
-- mitgelesen, anderswo geleakt), soll damit nichts lesen und nichts ändern können.
--
-- Neu
--   is_kassenwart()  true nur für das Kassenwart-Konto UND eine Anmeldung der Stufe aal2 (Passwort + Code)
--   Alle Regeln, die bisher my_role() = 'kassenwart' prüften, verlangen jetzt is_kassenwart().
--   Mit Passwort allein sieht das Kassenwart-Konto nichts; die App führt es zuerst durch Code bzw. Einrichtung.
--   my_role() bleibt unverändert: Die App erfährt darüber, dass sie den Code-Schritt zeigen muss.
-- Reihenfolge
--   Erst die App-Version mit Code-Anmeldung veröffentlichen, dann diese Datei ausführen.
--   Sonst kann der Kassenwart in der alten App nichts mehr ändern.

begin;

create or replace function public.is_kassenwart() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal' = 'aal2', false)
     and exists (select 1 from public.roles where user_id = (select auth.uid()) and role = 'kassenwart')
$$;
revoke all on function public.is_kassenwart() from public, anon;
grant execute on function public.is_kassenwart() to authenticated;

drop policy if exists roles_select on public.roles;
drop policy if exists roles_insert on public.roles;
drop policy if exists roles_update on public.roles;
drop policy if exists roles_delete on public.roles;
create policy roles_select on public.roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_kassenwart()));
create policy roles_insert on public.roles for insert to authenticated
  with check ((select public.is_kassenwart()));
create policy roles_update on public.roles for update to authenticated
  using ((select public.is_kassenwart())) with check ((select public.is_kassenwart()));
create policy roles_delete on public.roles for delete to authenticated
  using ((select public.is_kassenwart()));

drop policy if exists docs_select on public.docs;
drop policy if exists docs_insert on public.docs;
drop policy if exists docs_update on public.docs;
drop policy if exists docs_delete on public.docs;
create policy docs_select on public.docs for select to authenticated
  using ((select public.is_kassenwart()) or ((select public.my_role()) = 'prinz' and collection <> 'private'));
create policy docs_insert on public.docs for insert to authenticated
  with check ((select public.is_kassenwart()));
create policy docs_update on public.docs for update to authenticated
  using ((select public.is_kassenwart())) with check ((select public.is_kassenwart()));
create policy docs_delete on public.docs for delete to authenticated
  using ((select public.is_kassenwart()));

drop policy if exists docs_history_select on public.docs_history;
create policy docs_history_select on public.docs_history for select to authenticated
  using ((select public.is_kassenwart()));

drop policy if exists belege_select on storage.objects;
drop policy if exists belege_insert on storage.objects;
drop policy if exists belege_delete on storage.objects;
create policy belege_select on storage.objects for select to authenticated
  using (bucket_id = 'belege' and ((select public.is_kassenwart()) or (select public.my_role()) = 'prinz'));
create policy belege_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'belege' and (select public.is_kassenwart()));
create policy belege_delete on storage.objects for delete to authenticated
  using (bucket_id = 'belege' and (select public.is_kassenwart()));

commit;
