-- À exécuter manuellement après vérification du schéma et des politiques RLS existantes.
-- Ce script accorde SELECT aux comptes préalablement autorisés dans dashboard_viewers.
-- Il NE supprime PAS les autres politiques existantes ; vérifier aussi leurs permissions.
create table if not exists public.dashboard_viewers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.dashboard_viewers enable row level security;
grant select on public.dashboard_viewers to authenticated;
drop policy if exists dashboard_viewers_self_select on public.dashboard_viewers;
create policy dashboard_viewers_self_select on public.dashboard_viewers
  for select to authenticated using (user_id = (select auth.uid()));

-- Les politiques SELECT peuvent être restreintes davantage par salle et par colonne.
-- Ici l'accès est limité à des comptes authentifiés répertoriés dans dashboard_viewers.
do $$
declare t text;
begin
  foreach t in array array['classrooms','students','teachers','subjects','class_sessions','attendance','classroom_environment'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists display_viewer_select on public.%I',t);
    execute format('create policy display_viewer_select on public.%I for select to authenticated using (exists (select 1 from public.dashboard_viewers dv where dv.user_id = (select auth.uid())))',t);
  end loop;
end $$;
-- Une fois le compte "viewer" créé dans Authentication > Users,
-- copier son UUID et lancer séparément :
-- INSERT INTO public.dashboard_viewers (user_id) VALUES ('UUID_DU_COMPTE_VIEWER');
-- Le rôle viewer ne reçoit ici AUCUNE politique de modification.
-- Attention : d'autres politiques existantes pourraient toutefois autoriser des modifications.
