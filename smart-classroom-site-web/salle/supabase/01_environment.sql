-- À exécuter manuellement dans le SQL Editor de Supabase.
-- Stocke les valeurs reçues du DHT22 (l'envoi ESP32/Bridge/Edge Function sera ajouté séparément).
create table if not exists public.classroom_environment (
  id bigint generated always as identity primary key,
  classroom_id uuid not null references public.classrooms(id),
  temperature numeric(5,2) not null check (temperature between -40 and 80),
  humidity numeric(5,2) not null check (humidity between 0 and 100),
  measured_at timestamptz not null default now()
);
create index if not exists classroom_environment_room_time_idx
  on public.classroom_environment (classroom_id, measured_at desc);
alter table public.classroom_environment enable row level security;
-- Ne pas activer de politique INSERT côté navigateur : seul le serveur doit enregistrer les mesures.
-- Si classrooms.id n'est pas de type uuid, adapter classroom_id avant exécution.
