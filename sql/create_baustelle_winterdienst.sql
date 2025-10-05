-- Schema für Winterdienst-Baustellen
-- Spalten passend zur UI baustellen_winterdienst.tsx
create table if not exists public.baustelle_winterdienst (
  id           uuid primary key default gen_random_uuid(),
  projektnr    text,
  name         text not null,
  adresse      text,
  plz          text,
  ort          text,
  kolonne      int,
  reihenfolge  int,
  aktiv        boolean default true,
  hinweis      text,
  created_at   timestamp with time zone default now()
);

-- Einfache Indizes für Sortierung/Filter
create index if not exists idx_bw_kolonne on public.baustelle_winterdienst (kolonne);
create index if not exists idx_bw_reihenfolge on public.baustelle_winterdienst (reihenfolge);
create index if not exists idx_bw_aktiv on public.baustelle_winterdienst (aktiv);
