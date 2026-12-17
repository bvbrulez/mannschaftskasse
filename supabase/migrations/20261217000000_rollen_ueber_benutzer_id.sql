-- Mannschaftskasse: Rolle hängt an der Benutzer-ID statt an der E-Mail-Adresse
--
-- Teil 3. Setzt Teil 1 und 2 voraus. Lässt sich gefahrlos erneut ausführen.
--
-- Warum: Ein angemeldetes Konto kann seine eigene E-Mail-Adresse ändern. Hing die Rolle an der Adresse,
-- war das gemeinsame Lesekonto danach ohne Rolle (alle Prinzen ausgesperrt). Die Benutzer-ID ändert sich nie.
--
-- Neu
--   roles.user_id  Konto aus auth.users; wird beim Eintragen über die E-Mail-Adresse gefunden
--   my_role() und die Leseregel für roles fragen nur noch auth.uid(), nicht die Adresse im Token
-- Hinweis
--   Eine Rolle wirkt erst, wenn es das Konto gibt. Wird ein Konto nach konten.sql angelegt,
--   konten.sql einfach noch einmal ausführen.

begin;

alter table public.roles
  add column if not exists user_id uuid unique references auth.users (id) on delete set null;

-- Konto zur Adresse heraussuchen; bei geänderter Adresse neu suchen
create or replace function public.roles_link_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.email <> old.email and new.user_id is not distinct from old.user_id then
    new.user_id := null;
  end if;
  if new.user_id is null then
    select u.id into new.user_id from auth.users u where lower(u.email) = new.email;
  end if;
  return new;
end $$;
revoke all on function public.roles_link_user() from public, anon, authenticated;

drop trigger if exists roles_link_user on public.roles;
create trigger roles_link_user before insert or update on public.roles
  for each row execute function public.roles_link_user();

-- Bestehende Einträge verknüpfen
update public.roles r set user_id = u.id
from auth.users u
where r.user_id is null and lower(u.email) = r.email;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.roles where user_id = (select auth.uid())
$$;
revoke all on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;

drop policy if exists roles_select on public.roles;
create policy roles_select on public.roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.my_role()) = 'kassenwart');

commit;
