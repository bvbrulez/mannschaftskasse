-- Mannschaftskasse: die beiden Konten und ihre Rollen
--
-- Nach den Migrationen einmal im SQL Editor ausführen (siehe README.md, Abschnitt 19).
-- Die Konten selbst legst du vorher unter Authentication → Users → Add user → Create new user an
-- (mit „Auto Confirm User“).
-- VOR DEM AUSFÜHREN: KASSENWART-EMAIL durch die E-Mail-Adresse des Kassenwarts ersetzen
-- (klein geschrieben). Bleibt der Platzhalter stehen, bricht das Skript ab und ändert nichts.
-- Die Adresse steht bewusst nicht im Repository, weil es öffentlich ist.
-- Die Rolle hängt am Konto, nicht an der Adresse: Das Skript sucht das Konto zur Adresse heraus.
-- Steht unten „verknuepft = false“, gibt es das Konto noch nicht: anlegen und das Skript noch einmal ausführen.

insert into public.roles (email, role) values
  ('KASSENWART-EMAIL', 'kassenwart'),
  ('reader@uhc-prinzen.de', 'prinz')
on conflict (email) do update set role = excluded.role;

select email, role, user_id is not null as verknuepft from public.roles order by role;

-- Kassenwart später wechseln (alte Adresse entfernen, neue eintragen):
--   delete from public.roles where role = 'kassenwart';
--   insert into public.roles (email, role) values ('neue@adresse.de', 'kassenwart');
